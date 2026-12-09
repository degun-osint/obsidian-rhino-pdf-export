import * as fs from "fs";
import { pathToFileURL } from "url";
import { sessionFile } from "./session";
import { isCancelled, pagesLabel, waitForLayout } from "./layout";
import { parsePick, pickScript, type Pick } from "./pick";

const DEBOUNCE_MS = 250;

/** Electron's <webview>: an HTMLElement with a few methods of its own. */
type WebviewElement = HTMLElement & { executeJavaScript(code: string): Promise<unknown>; setZoomFactor(factor: number): void };

/** The webview's `console-message` event. */
type ConsoleMessageEvent = Event & { message: string };

export interface PreviewOptions {
  /** The box the webview fills. A status line is added right after it. */
  container: HTMLElement;
  /**
   * The document to show, or null when there is nothing to preview. A
   * rejection is shown in the status line.
   */
  build: () => Promise<string | null>;
  /** Temporary file name prefix, to tell the modals' files apart. */
  prefix: string;
  /** Shown while the first document is built, and when `build` returns null. */
  placeholder: string;
  empty: string;
  /**
   * Called once the current document is laid out (whatever its status): from
   * then on exec() reaches it, until the next refresh().
   */
  onLaidOut?: () => void;
  /** Click to select: the preview reports what a click picked (src/pick.ts). */
  onPick?: (pick: Pick) => void;
  /** Zoom factor of the preview, read at each document load and by applyZoom(). */
  zoom?: () => number;
}

/**
 * The live preview of the export and batch modals: debounced rebuilds, one
 * temporary file at a time, and a status line with the layout progress.
 *
 * Each run gets a generation number and an AbortController. A newer run aborts
 * the older one's wait and makes it drop its result, so a slow rebuild never
 * overwrites a newer preview or deletes its file.
 */
export class PreviewController {
  private webview: WebviewElement | null = null;
  private statusEl: HTMLElement;
  private timer: number | null = null;
  private gen = 0;
  private run: AbortController | null = null;
  private tempFile: string | null = null;
  private destroyed = false;
  private laidOut = false;
  /** setZoomFactor throws before the webview's first dom-ready. */
  private domReady = false;

  constructor(private opts: PreviewOptions) {
    this.statusEl = createDiv("rhino-preview-status");
    opts.container.after(this.statusEl);
    this.showPlaceholder(opts.placeholder);
  }

  /** Coalesce keystrokes: each one used to rerun paged.js on a fresh webview. */
  schedule(): void {
    if (this.destroyed) return;
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      void this.refresh();
    }, DEBOUNCE_MS);
  }

  async refresh(): Promise<void> {
    if (this.destroyed) return;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    const gen = ++this.gen;
    this.laidOut = false;
    this.run?.abort();
    const run = new AbortController();
    this.run = run;

    let html: string | null;
    try {
      html = await this.opts.build();
    } catch (err: unknown) {
      if (gen !== this.gen) return;
      console.error("[Rhino PDF] Preview failed:", err);
      this.setStatus(`Preview failed: ${err instanceof Error ? err.message : String(err)}`, "is-error");
      return;
    }
    if (gen !== this.gen) return;
    if (html === null) {
      this.showPlaceholder(this.opts.empty);
      this.removeTempFile();
      this.setStatus("");
      return;
    }

    const file = sessionFile(`${this.opts.prefix}-${gen}-${Date.now()}.html`);
    fs.writeFileSync(file, html, "utf-8");
    this.removeTempFile();
    this.tempFile = file;

    const href = pathToFileURL(file).href;
    const webview = this.ensureWebview();
    webview.setAttribute("src", href);
    this.setStatus("Laying out…");

    try {
      const state = await waitForLayout({
        // async: a webview throws synchronously before dom-ready.
        exec: async (code) => webview.executeJavaScript(code),
        href,
        signal: run.signal,
        tolerateErrors: true,
        intervalMs: 200,
        onPages: (n) => this.setStatus(n > 0 ? `Laying out… ${pagesLabel(n)}` : "Laying out…"),
      });
      if (state.status === "done") this.setStatus(pagesLabel(state.pages));
      else this.setStatus(`Layout did not finish (${state.status}): the PDF may be incomplete.`, "is-error");
      if (gen !== this.gen) return;
      // Each refresh is a new document: the click listener goes in again.
      if (this.opts.onPick) await webview.executeJavaScript(pickScript());
      if (gen !== this.gen) return;
      this.laidOut = true;
      this.opts.onLaidOut?.();
    } catch (err: unknown) {
      if (isCancelled(err)) return;
      console.error("[Rhino PDF] Preview layout:", err);
    }
  }

  /** The current document is laid out, and no refresh is under way. */
  get ready(): boolean {
    return this.laidOut && this.timer === null;
  }

  /**
   * Run `code` in the laid-out document (the theme editor's in-place paint).
   * False when there is none to run it in: the next refresh() will show the
   * change anyway.
   */
  async exec(code: string): Promise<boolean> {
    if (!this.ready || !this.webview) return false;
    const gen = this.gen;
    try {
      await this.webview.executeJavaScript(code);
      return gen === this.gen;
    } catch (err: unknown) {
      console.error("[Rhino PDF] Preview script:", err);
      return false;
    }
  }

  /** Set the zoom factor the `zoom` option gives now. */
  applyZoom(): void {
    if (!this.webview || !this.opts.zoom || !this.domReady) return;
    this.webview.setZoomFactor(this.opts.zoom());
  }

  /** From the modal's onClose, and before it rebuilds itself. */
  destroy(): void {
    this.destroyed = true;
    this.laidOut = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.gen++;
    this.run?.abort();
    this.run = null;
    this.removeTempFile();
    this.webview = null;
  }

  private ensureWebview(): WebviewElement {
    if (this.webview) return this.webview;
    // createEl has no key for Electron's <webview>; it is an HTMLElement at runtime.
    const webview = createEl("webview" as "div") as unknown as WebviewElement;
    webview.addClass("rhino-webview");
    webview.setAttribute("webpreferences", "javascript=yes");
    if (this.opts.zoom) {
      // Each document starts at the factor of the last one: no jump on rebuild.
      webview.addEventListener("dom-ready", () => {
        this.domReady = true;
        this.applyZoom();
      });
    }
    const onPick = this.opts.onPick;
    if (onPick) {
      // The page also runs the note's content: parsePick trusts no line as it is.
      webview.addEventListener("console-message", (e) => {
        const pick = parsePick((e as ConsoleMessageEvent).message);
        if (pick) onPick(pick);
      });
    }
    this.opts.container.empty();
    this.opts.container.appendChild(webview);
    this.webview = webview;
    return webview;
  }

  private showPlaceholder(text: string): void {
    this.webview = null;
    this.domReady = false;
    this.laidOut = false;
    this.opts.container.empty();
    this.opts.container.createDiv({ cls: "pdf-preview-loading", text });
  }

  private setStatus(text: string, cls?: "is-error"): void {
    this.statusEl.setText(text);
    this.statusEl.toggleClass("is-error", cls === "is-error");
  }

  private removeTempFile(): void {
    if (this.tempFile) {
      try { fs.unlinkSync(this.tempFile); } catch { /* cleanup non-critical */ }
      this.tempFile = null;
    }
  }
}
