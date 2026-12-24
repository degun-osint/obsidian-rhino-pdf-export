import { Notice } from "obsidian";
import * as fs from "fs";
import * as path from "path";
import type { WebContents } from "electron";
import { PDFDocument, PDFDict, PDFName, PDFHexString, PDFArray, PDFNumber } from "pdf-lib";
import type { PdfMetadata } from "./types";
import { sessionFile } from "./session";
import { getElectronRemote } from "./remote";
import { raceCancel, throwIfCancelled, waitForLayout, type ExportProgress } from "./layout";

interface OutlineEntry {
  title: string;
  level: number;
  page: number;
}

/** An entry of `window.__rhinoErrors`, filled by the page's onerror handler. */
interface RenderError {
  msg: unknown;
  src?: string;
  line?: number;
  err?: string;
}

/**
 * Objects pdf-lib reads or writes between two pauses. Its defaults (100 and
 * 50) pause thousands of times on a long PDF, 4 ms each at best: 4.1 s to read
 * back 959 pages instead of 0.8. Not Infinity: a huge PDF must not freeze
 * Obsidian. The bytes are the same.
 */
const OBJECTS_PER_TICK = 5000;

// pdf-lib internal types not fully exported
type PDFRef = ReturnType<PDFDocument["context"]["nextRef"]>;

export interface GenerateOptions {
  meta?: PdfMetadata;
  /** Aborting stops the export at its next step: no file is written. */
  signal?: AbortSignal;
  onProgress?: (p: ExportProgress) => void;
}

/**
 * Generate a PDF from HTML using an Electron BrowserWindow + paged.js.
 * The HTML must include paged.js and publish its state on window.__rhinoState.
 */
export async function generatePdf(
  html: string,
  outputPath: string,
  opts: GenerateOptions = {}
): Promise<void> {
  const { meta, signal, onProgress } = opts;
  throwIfCancelled(signal);
  // Next to paged.js, in the session's private folder.
  const tempFile = sessionFile(`export-${Date.now()}.html`);
  fs.writeFileSync(tempFile, html, "utf-8");

  const remote = getElectronRemote();
  const win = new remote.BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    webPreferences: {
      javascript: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  const js = <T>(code: string) => raceCancel(win.webContents.executeJavaScript<T>(code), signal);

  try {
    await raceCancel(win.loadFile(tempFile), signal);

    // Wait for paged.js to finish and report its state (status + page count).
    onProgress?.({ phase: "layout", pages: 0 });
    const state = await waitForLayout({
      exec: (code) => win.webContents.executeJavaScript(code),
      signal,
      onPages: (pages) => onProgress?.({ phase: "layout", pages }),
    });
    const errors = await js<RenderError[]>("window.__rhinoErrors || []");
    if (errors.length > 0) console.warn("[Rhino PDF] Errors during layout:", errors);
    if (state.status !== "done") {
      const cause = errors.length > 0 ? ` First error: ${String(errors[0].msg)}.` : "";
      new Notice(
        `Rhino PDF: layout did not finish cleanly (${state.status}). The PDF may be incomplete.${cause} ` +
          `Details in the developer console.`,
        0
      );
    }

    // Short safety margin only — the heavy paint wait (fonts + two animation
    // frames) already happened in-page before PAGED_READY was signalled.
    await raceCancel(sleep(150), signal);

    // Collect outline data from the DOM
    const outline = await js<OutlineEntry[]>("window.__rhinoOutline || []");

    const expectedPages = state.pages || 0;
    onProgress?.({ phase: "print" });

    // Render to PDF. If the captured page count comes back short of what
    // paged.js laid out, the paint wasn't complete — retry once with a longer
    // wait before giving up (truncation guard).
    let pdfBytes = await raceCancel(printPdf(win.webContents), signal);
    let pdfDoc = await PDFDocument.load(pdfBytes, { parseSpeed: OBJECTS_PER_TICK });
    if (expectedPages > 0 && pdfDoc.getPageCount() < expectedPages) {
      await raceCancel(sleep(1500), signal);
      pdfBytes = await raceCancel(printPdf(win.webContents), signal);
      pdfDoc = await PDFDocument.load(pdfBytes, { parseSpeed: OBJECTS_PER_TICK });
    }

    const actualPages = pdfDoc.getPageCount();
    if (expectedPages > 0 && actualPages < expectedPages) {
      new Notice(
        `Rhino PDF: only ${actualPages} of ${expectedPages} pages were exported. The document looks truncated.`,
        0
      );
    }

    // Add bookmarks and/or document metadata (re-serializes the doc).
    let modified = false;
    if (outline.length > 0) {
      applyPdfBookmarks(pdfDoc, outline);
      modified = true;
    }
    if (meta) {
      applyPdfMetadata(pdfDoc, meta);
      modified = true;
    }
    if (modified) {
      pdfBytes = Buffer.from(await pdfDoc.save({ objectsPerTick: OBJECTS_PER_TICK }));
    }

    // Last chance: from here on the file is written in one synchronous go.
    throwIfCancelled(signal);
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(outputPath, pdfBytes);
  } finally {
    win.destroy();
    try { fs.unlinkSync(tempFile); } catch { /* cleanup non-critical */ }
  }
}

/**
 * Render the current page to a PDF buffer via Electron's printToPDF.
 */
async function printPdf(webContents: WebContents): Promise<Buffer> {
  const data = await webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true,
  });
  return Buffer.from(data);
}

/**
 * Write document properties (title/author/subject/keywords + producer) into the PDF.
 */
function applyPdfMetadata(pdfDoc: PDFDocument, meta: PdfMetadata): void {
  if (meta.title) pdfDoc.setTitle(meta.title);
  if (meta.author) pdfDoc.setAuthor(meta.author);
  if (meta.subject) pdfDoc.setSubject(meta.subject);
  if (meta.keywords && meta.keywords.length > 0) pdfDoc.setKeywords(meta.keywords);
  pdfDoc.setProducer("Rhino PDF Export for Obsidian");
  pdfDoc.setCreator("Rhino PDF Export for Obsidian");
}

/**
 * Add bookmarks (outline) to an already-loaded PDF document in place using pdf-lib.
 */
function applyPdfBookmarks(
  pdfDoc: PDFDocument,
  outline: OutlineEntry[]
): void {
  const pageCount = pdfDoc.getPageCount();
  const context = pdfDoc.context;

  // Build a tree structure from flat heading list
  type BookmarkNode = { entry: OutlineEntry; children: BookmarkNode[] };
  const roots: BookmarkNode[] = [];
  const stack: BookmarkNode[] = [];

  for (const e of outline) {
    const node: BookmarkNode = { entry: e, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].entry.level >= e.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  function countAll(nodes: BookmarkNode[]): number {
    let n = 0;
    for (const node of nodes) {
      n += 1 + countAll(node.children);
    }
    return n;
  }

  type OutlineResult = { ref: PDFRef; dict: PDFDict };

  function createOutlineItem(node: BookmarkNode, parentRef: PDFRef): OutlineResult {
    const ref = context.nextRef();
    const dict = context.obj({});

    // A hex string encoded as UTF-16BE: PDFString.of() keeps one byte per
    // character and escapes nothing, so "’", "€" or CJK came out garbled and an
    // unbalanced ")" produced an object pdf-lib could not read back.
    dict.set(PDFName.of("Title"), PDFHexString.fromText(node.entry.title));
    dict.set(PDFName.of("Parent"), parentRef);

    // Destination: page + fit
    const pageIndex = Math.max(0, Math.min(node.entry.page - 1, pageCount - 1));
    const page = pdfDoc.getPage(pageIndex);
    const destArray = PDFArray.withContext(context);
    destArray.push(page.ref);
    destArray.push(PDFName.of("Fit"));
    dict.set(PDFName.of("Dest"), destArray);

    if (node.children.length > 0) {
      const childResults: OutlineResult[] = [];
      for (const child of node.children) {
        childResults.push(createOutlineItem(child, ref));
      }

      for (let i = 0; i < childResults.length; i++) {
        if (i > 0) childResults[i].dict.set(PDFName.of("Prev"), childResults[i - 1].ref);
        if (i < childResults.length - 1) childResults[i].dict.set(PDFName.of("Next"), childResults[i + 1].ref);
      }

      dict.set(PDFName.of("First"), childResults[0].ref);
      dict.set(PDFName.of("Last"), childResults[childResults.length - 1].ref);
      dict.set(PDFName.of("Count"), PDFNumber.of(countAll(node.children)));

      for (const cr of childResults) {
        context.assign(cr.ref, cr.dict);
      }
    }

    return { ref, dict };
  }

  // Create root outline dictionary
  const outlineRef = context.nextRef();
  const outlineDict = context.obj({});

  const rootItems: OutlineResult[] = [];
  for (const root of roots) {
    rootItems.push(createOutlineItem(root, outlineRef));
  }

  for (let i = 0; i < rootItems.length; i++) {
    if (i > 0) rootItems[i].dict.set(PDFName.of("Prev"), rootItems[i - 1].ref);
    if (i < rootItems.length - 1) rootItems[i].dict.set(PDFName.of("Next"), rootItems[i + 1].ref);
  }

  outlineDict.set(PDFName.of("Type"), PDFName.of("Outlines"));
  outlineDict.set(PDFName.of("First"), rootItems[0].ref);
  outlineDict.set(PDFName.of("Last"), rootItems[rootItems.length - 1].ref);
  outlineDict.set(PDFName.of("Count"), PDFNumber.of(countAll(roots)));

  context.assign(outlineRef, outlineDict);
  for (const ri of rootItems) {
    context.assign(ri.ref, ri.dict);
  }

  // Set outline on catalog
  pdfDoc.catalog.set(PDFName.of("Outlines"), outlineRef);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}
