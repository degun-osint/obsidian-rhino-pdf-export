import * as fs from "fs";
import { pathToFileURL } from "url";
import { sessionFile } from "./session";
import { isCancelled, pagesLabel, waitForLayout } from "./layout";

const DEBOUNCE_MS = 250;

/** Electron's <webview>: an HTMLElement with a few methods of its own. */
type WebviewElement = HTMLElement & { executeJavaScript(code: string): Promise<unknown> };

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
    } catch (err: unknown) {
      if (isCancelled(err)) return;
      console.error("[Rhino PDF] Preview layout:", err);
    }
  }

  /** From the modal's onClose, and before it rebuilds itself. */
  destroy(): void {
    this.destroyed = true;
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
    this.opts.container.empty();
    this.opts.container.appendChild(webview);
    this.webview = webview;
    return webview;
  }

  private showPlaceholder(text: string): void {
    this.webview = null;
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
