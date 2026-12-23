import { App, Component, FileSystemAdapter, MarkdownRenderer, Notice, TFile, parseLinktext, resolveSubpath } from "obsidian";
import type { PdfTheme } from "./types";
import {
  applyPageBreaks,
  buildHtml,
  type AppendixNote,
  type PropertyPiece,
  type PropertyRow,
  firstH1,
  coverInfoRows,
  frontmatterToString,
  headingPlainText,
  isCalloutColor,
  makeDocVars,
  makePdfMetadata,
  printableHeightCss,
  printableWidthCss,
  resolveImagePaths,
  STYLED_CALLOUTS,
  type RenderAssets,
} from "./render";
import { DOC_CONFIG_KEY, isFontFamily, isFontWeight, sanitizeTheme } from "./frontmatter";
import { expandFileName } from "./file-name";
import { getElectronRemote } from "./remote";
import type { DocConfig } from "./types";
import { createBlankTheme } from "./themes";
import { generatePdf, type GenerateOptions } from "./pdf";
import { compressImages, removeFiles } from "./image-compress";
import * as path from "path";
import { fileURLToPath } from "url";
import { throwIfCancelled, type ExportProgress } from "./layout";
import { pagedJsUrl } from "./session";
import { fitSvgs } from "./fit-svg";
import { waitForQuiet } from "./settle";

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  gif: "image/gif",
  webp: "image/webp",
};

export function getVaultBasePath(app: App): string {
  const adapter = app.vault.adapter;
  if (adapter instanceof FileSystemAdapter) return adapter.getBasePath();
  return "";
}

/**
 * The document title: the frontmatter `title`, else the first H1, else the
 * file name.
 *
 * The H1 comes from Obsidian's metadata cache, which knows a `# comment` in
 * the YAML or in a code block is not a heading. A note the cache has not
 * indexed yet falls back to a scan that skips both. Either gives the heading
 * as written: its inline markup (`**A** [[b|c]]`) is reduced to the text it
 * displays, since the title is printed as plain text.
 */
export function extractTitle(app: App, file: TFile, mdContent: string): string {
  const cache = app.metadataCache.getFileCache(file);
  const fmTitle: unknown = cache?.frontmatter?.title;
  if ((typeof fmTitle === "string" || typeof fmTitle === "number") && String(fmTitle).trim()) {
    return String(fmTitle).trim();
  }
  if (cache) {
    const h1 = cache.headings?.find((h) => h.level === 1);
    return h1 ? headingPlainText(h1.heading) || file.basename : file.basename;
  }
  const h1 = firstH1(mdContent);
  return h1 ? headingPlainText(h1) || file.basename : file.basename;
}

/**
 * An attached but off-screen host for Obsidian's renderer.
 *
 * Obsidian renders a mermaid block only once its element `isShown()` — that is,
 * has an `offsetParent`. A detached container never has one, so the render is
 * deferred to an `onNodeInserted` callback that never fires and the diagram
 * stays a raw ```mermaid code block in the PDF. Rendering into a host that is
 * in the document, just parked outside the viewport, gets the diagrams back and
 * hands them the width the page will offer instead of the window's.
 */
function createRenderHost(widthCss: string, heightCss: string): HTMLElement {
  // .rhino-render-host parks it off-screen without display:none, which would
  // zero offsetParent again — the whole point of attaching it.
  // In the window the export was started from: a popout window's document is
  // not the main one.
  const host = activeDocument.body.createDiv("rhino-render-host");
  host.setCssProps({ "--rhino-render-width": widthCss, "--rhino-render-height": heightCss });
  return host;
}

/**
 * The printable box in px, measured rather than computed: the theme states its
 * page size and margins in whatever CSS unit it likes, and the browser is the
 * only thing that reliably resolves those.
 */
function measurePrintableBox(host: HTMLElement): { w: number; h: number } {
  const probe = host.createDiv("rhino-render-probe");
  const box = { w: host.clientWidth, h: probe.offsetHeight };
  probe.detach();
  return box;
}

/** Run the note through Obsidian's renderer, then absolutize image paths. */
export async function renderNoteHtml(
  app: App,
  mdContent: string,
  sourcePath: string,
  theme?: PdfTheme
): Promise<string> {
  // The page the diagrams are fitted to must be the one buildHtml() lays out,
  // which revalidates the theme: an invalid or missing margin falls back to its
  // default there, so it does here. Fitted against the bare page instead, a
  // diagram ends up taller than the text box and paged.js drops the rest of
  // the document.
  const page = theme ? sanitizeTheme(theme, createBlankTheme()).theme : undefined;
  const host = createRenderHost(
    page ? printableWidthCss(page) : "170mm",
    page ? printableHeightCss(page) : "247mm"
  );
  const component = new Component();
  component.load();
  try {
    await MarkdownRenderer.render(app, applyPageBreaks(mdContent), host, sourcePath, component);
    // Before unloading the component: a render child still at work is
    // unloaded with it.
    await waitForQuiet(host);
    const diagrams = host.querySelectorAll<HTMLElement>(".mermaid");
    if (diagrams.length > 0) pinMermaidFont(diagrams);
    const callouts = host.querySelectorAll<HTMLElement>(".callout");
    if (callouts.length > 0) pinCalloutColors(host, callouts);
    if (host.querySelector("svg")) fitSvgs(host, measurePrintableBox(host));
    annotateLinks(app, host, sourcePath);
    return resolveImagePaths(host.innerHTML, getVaultBasePath(app));
  } finally {
    component.unload();
    host.detach();
  }
}

/**
 * Write on each link to a note what it resolves to, while Obsidian is at hand
 * (links.ts reads it when the document is assembled): the target's vault
 * path, whether it is the note itself, and the heading a `#subpath` names.
 * A link Obsidian cannot resolve is left bare: it becomes text.
 */
function annotateLinks(app: App, host: HTMLElement, sourcePath: string): void {
  for (const a of Array.from(host.querySelectorAll("a.internal-link"))) {
    const { path, subpath } = parseLinktext(a.getAttribute("data-href") ?? a.getAttribute("href") ?? "");
    const file = path ? app.metadataCache.getFirstLinkpathDest(path, sourcePath) : app.vault.getFileByPath(sourcePath);
    if (!file) continue;
    if (file.path === sourcePath) a.setAttribute("data-rh-self", "");
    else a.setAttribute("data-rh-path", file.path);
    const cache = subpath ? app.metadataCache.getFileCache(file) : null;
    const target = cache ? resolveSubpath(cache, subpath) : null;
    if (target?.type === "heading") a.setAttribute("data-rh-heading", target.current.heading);
    // A heading Obsidian does not resolve (written as it displays, a link in
    // it): links.ts looks for it by its text.
    else if (subpath && !subpath.startsWith("#^")) a.setAttribute("data-rh-heading", subpath.split("#").filter(Boolean).pop() ?? "");
  }
}

/**
 * Pin the font each diagram was measured with onto the diagram itself.
 *
 * mermaid lays a label out at render time and bakes the result into the SVG as
 * fixed <foreignObject> boxes. Obsidian measures with `--font-mermaid`, which
 * resolves to the reader's editor font; rendering the PDF with the theme's body
 * font instead reflows that text inside boxes sized for another family, and the
 * labels spill out of their shapes. Carrying the measured family along keeps
 * the geometry the SVG was built for.
 */
function pinMermaidFont(diagrams: NodeListOf<HTMLElement>): void {
  const family = getComputedStyle(activeDocument.body).getPropertyValue("--font-mermaid").trim();
  if (!family) return;
  // Set through the DOM, never string-concatenated: the value comes from the
  // reader's Obsidian theme and is serialized into a style attribute.
  for (const el of Array.from(diagrams)) el.setCssProps({ "--font-mermaid": family });
}

/**
 * Pin onto each callout the color Obsidian gives its type, when print.css has
 * none for it: a type defined by a CSS snippet, the reader's theme or Callout
 * Manager lives only in Obsidian's stylesheets, which the PDF does not carry,
 * and came out in the theme's accent. Only a color of its own: a type
 * Obsidian does not know either takes its default color, and keeps the
 * accent. The built-in types keep print.css's palette, and a color already
 * inline (raw HTML) stays.
 */
function pinCalloutColors(host: HTMLElement, callouts: NodeListOf<HTMLElement>): void {
  const probe = host.createDiv({ cls: "callout", attr: { "data-callout": "rhino-unknown-type" } });
  const fallback = getComputedStyle(probe).getPropertyValue("--callout-color").trim();
  probe.detach();
  for (const el of Array.from(callouts)) {
    if (STYLED_CALLOUTS.includes(el.dataset.callout ?? "") || el.style.getPropertyValue("--callout-color")) continue;
    const color = getComputedStyle(el).getPropertyValue("--callout-color").trim();
    // Set through the DOM, never string-concatenated, and whitelisted:
    // render.ts rewrites a triplet as rgb().
    if (color && color !== fallback && isCalloutColor(color)) el.setCssProps({ "--callout-color": color });
  }
}

/** woff2 first: it is the only format worth shipping in a vault. */
const FONT_FORMATS: Record<string, { mime: string; format: string }> = {
  woff2: { mime: "font/woff2", format: "woff2" },
  woff: { mime: "font/woff", format: "woff" },
  ttf: { mime: "font/ttf", format: "truetype" },
  otf: { mime: "font/otf", format: "opentype" },
};

export interface CustomFontCss {
  css: string;
  /** Entries that could not be embedded, for a single grouped warning. */
  skipped: string[];
}

/**
 * Embed the theme's vault font files as @font-face rules.
 *
 * Emitted after the bundled families, so a custom font declared with the same
 * name deliberately wins. A bad entry is skipped rather than allowed to corrupt
 * the stylesheet: family and weight are whitelisted, never escaped.
 */
export async function buildCustomFontCss(app: App, theme: PdfTheme): Promise<CustomFontCss> {
  const rules: string[] = [];
  const skipped: string[] = [];

  for (const font of theme.customFonts ?? []) {
    const family = font.family?.trim() ?? "";
    const path = font.path?.trim() ?? "";
    if (!family && !path) continue;

    const weight = font.weight?.trim() || "400";
    const style = font.style === "italic" ? "italic" : "normal";
    const ext = path.split(".").pop()?.toLowerCase() ?? "";
    const spec = FONT_FORMATS[ext];
    const file = app.vault.getAbstractFileByPath(path);

    if (!isFontFamily(family)) skipped.push(`${path || family}: invalid family name`);
    else if (!isFontWeight(weight)) skipped.push(`${family}: invalid weight "${weight}"`);
    else if (!spec) skipped.push(`${path}: unsupported format (use woff2, woff, ttf or otf)`);
    else if (!(file instanceof TFile)) skipped.push(`${path}: file not found in vault`);
    else {
      const b64 = Buffer.from(await app.vault.readBinary(file)).toString("base64");
      rules.push(
        `@font-face {\n` +
          `  font-family: '${family}';\n` +
          `  font-style: ${style};\n` +
          `  font-weight: ${weight};\n` +
          `  font-display: swap;\n` +
          `  src: url(data:${spec.mime};base64,${b64}) format('${spec.format}');\n}`
      );
    }
  }

  return { css: rules.join("\n"), skipped };
}

/** A vault image as a data URI (the logo, the cover image); "" if absent. */
export async function loadLogoDataUri(app: App, logoPath: string): Promise<string> {
  if (!logoPath) return "";
  const file = app.vault.getAbstractFileByPath(logoPath);
  if (!file || !(file instanceof TFile)) return "";

  const data = await app.vault.readBinary(file);
  const ext = logoPath.split(".").pop()?.toLowerCase() || "png";
  const b64 = Buffer.from(data).toString("base64");
  return `data:${MIME_BY_EXT[ext] || "image/png"};base64,${b64}`;
}

/**
 * Loads a theme's vault assets once per distinct logo + font configuration.
 *
 * Both the preview (on every keystroke) and a batch export (once per note) would
 * otherwise re-read and re-encode the same font files, and warn about the same
 * missing one over and over.
 */
export class AssetCache {
  private cache = new Map<string, RenderAssets>();

  constructor(private app: App) {}

  async get(theme: PdfTheme, notify = true): Promise<RenderAssets> {
    // The cover image is read only for a cover that shows it (band, minimal):
    // it can weigh megabytes.
    const coverImagePath = theme.showCover && theme.coverTemplate !== "classic" ? theme.coverImagePath : "";
    // One key for every input, with no separator to collide with a path.
    const key = JSON.stringify([theme.logoPath, theme.customFonts ?? [], coverImagePath]);
    // Checked on every call, not cached: the temporary folder can be emptied
    // while Obsidian runs, and session.ts writes the file back.
    const hit = this.cache.get(key);
    if (hit) return { ...hit, pagedJsUrl: pagedJsUrl() };

    const [logoDataUri, fonts, coverImageDataUri] = await Promise.all([
      loadLogoDataUri(this.app, theme.logoPath),
      buildCustomFontCss(this.app, theme),
      loadLogoDataUri(this.app, coverImagePath),
    ]);
    // Only on a cache miss: a silently missing font falls back to a system one,
    // and that is easy to miss in a 40-page PDF.
    if (notify && fonts.skipped.length > 0) {
      new Notice(`Rhino PDF — font not embedded:\n${fonts.skipped.join("\n")}`, 8000);
    }

    const assets: RenderAssets = { logoDataUri, fontFaceCss: fonts.css, pagedJsUrl: "", coverImageDataUri };
    this.cache.set(key, assets);
    return { ...assets, pagedJsUrl: pagedJsUrl() };
  }
}

/**
 * Bodies of appended notes, rendered once per page geometry and version of
 * the note, shared while in flight: the editor lays the note out again on
 * every change, and two builds may overlap.
 */
export type AppendixCache = Map<string, { key: string; body: Promise<string> }>;

/** More notes than this is a hub pulling in the vault: the export stops there and says so. */
export const MAX_APPENDICES = 200;

/** Vault paths of the notes a rendered body links to, as renderNoteHtml annotated them. */
function linkedPaths(html: string): string[] {
  if (!html.includes("data-rh-path")) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Array.from(doc.querySelectorAll("[data-rh-path]")).map((a) => a.getAttribute("data-rh-path") ?? "");
}

const WIKILINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

/** A property value written as text, its wikilinks resolved: what the note shows in Obsidian. */
function propertyPieces(app: App, value: string, sourcePath: string): PropertyPiece[] {
  const pieces: PropertyPiece[] = [];
  let last = 0;
  for (const m of value.matchAll(WIKILINK)) {
    if (m.index > last) pieces.push({ text: value.slice(last, m.index) });
    const { path, subpath } = parseLinktext(m[1]);
    const file = app.metadataCache.getFirstLinkpathDest(path, sourcePath);
    const text = m[2] ?? (subpath ? `${path} > ${subpath.replace(/^#/, "")}` : path);
    pieces.push(file ? { text, path: file.path } : { text });
    last = m.index + m[0].length;
  }
  if (last < value.length) pieces.push({ text: value.slice(last) });
  return pieces;
}

/** An identifier is for tools, not readers: id, case_id, note-id. */
const ID_KEY = /^id$|[_-]id$/i;

/** The rows of an appendix's property table, in the note's order. */
function propertyRows(app: App, file: TFile, hidden: readonly string[]): PropertyRow[] {
  const fm = (app.metadataCache.getFileCache(file)?.frontmatter ?? {}) as Record<string, unknown>;
  const skip = new Set([DOC_CONFIG_KEY, "position", ...hidden].map((k) => k.toLowerCase()));
  const rows: PropertyRow[] = [];
  for (const [key, raw] of Object.entries(fm)) {
    if (skip.has(key.toLowerCase()) || ID_KEY.test(key)) continue;
    const items = (Array.isArray(raw) ? raw : [raw])
      .map((v) => frontmatterToString(v))
      .filter((v) => v !== "")
      .map((v) => propertyPieces(app, v, file.path));
    if (items.length > 0) rows.push({ label: key, items });
  }
  return rows;
}

/**
 * The notes to add after a note's body (internalLinks: appendix): every note
 * its body links to, then every note those link to, from their bodies and
 * their properties, each once. Markdown notes only (a canvas, an image, a PDF
 * have no body to print); the note itself is never added. Sorted by folder,
 * then by title. `capped`: MAX_APPENDICES were reached, the rest left out.
 */
export async function collectAppendices(
  app: App,
  file: TFile,
  bodyHtml: string,
  theme: PdfTheme,
  opts: { signal?: AbortSignal; onProgress?: (p: ExportProgress) => void; cache?: AppendixCache } = {}
): Promise<{ notes: AppendixNote[]; capped: boolean }> {
  const seen = new Set([file.path]);
  const queue: TFile[] = [];
  const add = (paths: string[]) => {
    for (const p of paths) {
      if (seen.has(p)) continue;
      seen.add(p);
      const target = app.vault.getFileByPath(p);
      if (target?.extension === "md") queue.push(target);
    }
  };
  add(linkedPaths(bodyHtml));
  const page = JSON.stringify([theme.pageSize, theme.orientation, theme.margins]);
  const found: (AppendixNote & { folder: string })[] = [];
  let capped = false;
  for (let next = queue.shift(); next; next = queue.shift()) {
    if (found.length >= MAX_APPENDICES) {
      capped = true;
      break;
    }
    throwIfCancelled(opts.signal);
    opts.onProgress?.({ phase: "appendix", notes: found.length + 1 });
    const note = next;
    const md = await app.vault.cachedRead(note);
    const key = JSON.stringify([page, note.stat.mtime, md.length]);
    let entry = opts.cache?.get(note.path);
    if (!entry || entry.key !== key) {
      entry = { key, body: renderNoteHtml(app, md, note.path, theme) };
      opts.cache?.set(note.path, entry);
      const failed = entry;
      failed.body.catch(() => { if (opts.cache?.get(note.path) === failed) opts.cache.delete(note.path); });
    }
    const body = await entry.body;
    throwIfCancelled(opts.signal);
    const properties = propertyRows(app, note, theme.appendixHiddenProperties);
    add(linkedPaths(body));
    add(properties.flatMap((r) => r.items.flat().flatMap((piece) => (piece.path ? [piece.path] : []))));
    const folder = note.parent && !note.parent.isRoot() ? note.parent.path : "";
    found.push({ path: note.path, title: extractTitle(app, note, md), group: note.parent?.isRoot() === false ? note.parent.name : "", folder, bodyHtml: body, properties });
  }
  const order = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  found.sort((a, b) => order(a.folder, b.folder) || order(a.title, b.title));
  return { notes: found.map(({ folder: _folder, ...note }) => note), capped };
}

export interface ExportRequest {
  app: App;
  file: TFile;
  /** Already resolved against the note's frontmatter and any modal edits. */
  theme: PdfTheme;
  coverInfoKeys: string[];
  outputPath: string;
  assets: RenderAssets;
  /** Aborting stops the export at its next step: no file is written. */
  signal?: AbortSignal;
  onProgress?: (p: ExportProgress) => void;
  /** Shared by the exports of a folder: a note linked from several is rendered once. */
  appendixCache?: AppendixCache;
}

/**
 * The PDF's file name for a note: its own `fileName`, else the settings'
 * template. `{title}` is the document's title, as on its cover.
 */
export async function pdfFileName(app: App, file: TFile, config: DocConfig, template: string): Promise<string> {
  const title = extractTitle(app, file, await app.vault.cachedRead(file));
  const fm = app.metadataCache.getFileCache(file)?.frontmatter ?? {};
  return expandFileName(config.fileName ?? template, makeDocVars(title, file.basename, fm)) + ".pdf";
}

/** Open a written PDF, or a folder, with the system's application. */
export async function openExported(target: string): Promise<void> {
  try {
    const error = await getElectronRemote().shell.openPath(target);
    if (error) new Notice(`Rhino PDF — could not open ${target}: ${error}`);
  } catch (err: unknown) {
    new Notice(`Rhino PDF — could not open ${target}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Render one note to a PDF file. Shared by the export modal and the
 * dialog-less quick-export command, so both produce identical output.
 */
export async function exportNoteToPdf(req: ExportRequest): Promise<void> {
  const { app, file, theme, coverInfoKeys, outputPath, assets, signal, onProgress, appendixCache } = req;

  throwIfCancelled(signal);
  onProgress?.({ phase: "render" });
  const mdContent = await app.vault.cachedRead(file);
  const title = extractTitle(app, file, mdContent);
  const bodyHtml = await renderNoteHtml(app, mdContent, file.path, theme);
  throwIfCancelled(signal);

  let appendices: AppendixNote[] | undefined;
  if (theme.internalLinks === "appendix") {
    const found = await collectAppendices(app, file, bodyHtml, theme, { signal, onProgress, cache: appendixCache });
    if (found.capped) new Notice(`Rhino PDF — only the first ${MAX_APPENDICES} linked notes were added as appendices.`, 8000);
    appendices = found.notes;
  }

  const fm = app.metadataCache.getFileCache(file)?.frontmatter ?? {};
  const vars = makeDocVars(title, file.basename, fm);
  const coverInfo = coverInfoRows(fm, coverInfoKeys);
  const html = buildHtml(bodyHtml, title, theme, assets, vars, coverInfo, { path: file.path, appendices });

  const meta = theme.includeMetadata ? makePdfMetadata(title, fm) : undefined;
  await printDocument(app, html, theme, outputPath, { meta, signal, onProgress });
}

/**
 * Bytes of an image the document shows: the cover's data URI, or a file of
 * the vault, read through it. An image a note embeds by its absolute path,
 * outside the vault, is not read: it prints as it is, and Node's file system
 * keeps to writing the PDF and the temporary folder.
 */
async function readImage(app: App, src: string): Promise<Uint8Array | null> {
  if (src.startsWith("data:")) return Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
  const base = getVaultBasePath(app);
  if (!base) return null;
  const rel = path.relative(base, fileURLToPath(src));
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  const file = app.vault.getFileByPath(rel.split(path.sep).join("/"));
  return file ? new Uint8Array(await app.vault.readBinary(file)) : null;
}

/**
 * Lay out and print a built document, its images compressed first as the
 * theme says (image-compress.ts). Shared by the note and merged exports.
 */
export async function printDocument(app: App, html: string, theme: PdfTheme, outputPath: string, opts: GenerateOptions): Promise<void> {
  const doc = await compressImages(html, theme, (src) => readImage(app, src), opts.signal);
  try {
    await generatePdf(doc.html, outputPath, opts);
  } finally {
    removeFiles(doc.files);
  }
}
