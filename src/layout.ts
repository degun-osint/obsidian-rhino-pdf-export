/**
 * Waiting for paged.js, reporting its progress, and cancelling: shared by the
 * export window (pdf.ts) and the preview webview (preview.ts). No Obsidian or
 * Electron import, so the unit tests run it with a fake `exec`.
 */

export interface PagedState {
  /** truncated: paged.js finished but the end of the document is missing from the pages. */
  status: "done" | "timeout" | "error" | "timeout-node" | "truncated";
  pages: number;
}

/** Where an export is, for a progress line. */
export type ExportProgress =
  | { phase: "render" }
  | { phase: "appendix"; notes: number }
  | { phase: "layout"; pages: number }
  | { phase: "print" };

/** Thrown by every step of an export once its signal is aborted. */
export class ExportCancelled extends Error {
  constructor() {
    super("Export cancelled");
    this.name = "ExportCancelled";
  }
}

export function isCancelled(err: unknown): boolean {
  return err instanceof ExportCancelled;
}

export function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ExportCancelled();
}

/**
 * `p`, or an ExportCancelled rejection as soon as the signal aborts. Destroying
 * the export window is not relied upon to settle a pending executeJavaScript
 * or printToPDF: the caller stops waiting, then cleans up.
 */
export function raceCancel<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p;
  if (signal.aborted) {
    p.catch(() => { /* abandoned */ });
    return Promise.reject(new ExportCancelled());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new ExportCancelled());
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    );
  });
}

export function pagesLabel(n: number): string {
  return `${n} page${n > 1 ? "s" : ""}`;
}

export function progressLabel(p: ExportProgress): string {
  switch (p.phase) {
    case "render":
      return "Rendering note…";
    case "appendix":
      return `Rendering appendices… ${p.notes}`;
    case "layout":
      return p.pages > 0 ? `Laying out… ${pagesLabel(p.pages)}` : "Laying out…";
    case "print":
      return "Writing PDF…";
  }
}

/**
 * Evaluated in the document: its URL, the state render.ts publishes when
 * paged.js is done, and the pages laid out so far. Read from outside, so the
 * document itself is the one 1.3 produced.
 */
export const LAYOUT_PROBE =
  '({ href: location.href, state: window.__rhinoState || null, pages: document.querySelectorAll(".pagedjs_page").length })';

interface Probe {
  href: string;
  state: PagedState | null;
  pages: number;
}

export interface WaitOptions {
  /** Evaluates code in the document being laid out. */
  exec: (code: string) => Promise<unknown>;
  /**
   * Only a document at this URL counts. A webview whose src just changed can
   * still answer for the previous document, already "done".
   */
  href?: string;
  signal?: AbortSignal;
  /** Called when the number of laid-out pages changes. */
  onPages?: (pages: number) => void;
  /**
   * Treat a failing `exec` as "not ready yet". A <webview> refuses
   * executeJavaScript until dom-ready; the export window, loaded before the
   * first call, has no such excuse and its errors propagate.
   */
  tolerateErrors?: boolean;
  intervalMs?: number;
  /**
   * Give up after this long without a new page, not after this long in all: a
   * report of several hundred pages takes minutes and is not stuck. Above the
   * page's own limit (STALL_MS in render.ts), so that one fires first and
   * still counts pages.
   */
  maxMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Poll the document until paged.js reports its state on window.__rhinoState.
 * The state tells a clean finish ("done") from a fallback timeout, so the
 * caller can warn instead of silently shipping a truncated PDF.
 */
export async function waitForLayout(opts: WaitOptions): Promise<PagedState> {
  const {
    exec,
    href,
    signal,
    onPages,
    tolerateErrors = false,
    intervalMs = 150,
    maxMs = 180000,
    sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms)),
  } = opts;
  let progressAt = Date.now();
  let lastPages = -1;
  while (Date.now() - progressAt < maxMs) {
    throwIfCancelled(signal);
    let probe: Probe | null = null;
    try {
      probe = (await raceCancel(exec(LAYOUT_PROBE), signal)) as Probe | null;
    } catch (err) {
      if (isCancelled(err) || !tolerateErrors) throw err;
    }
    if (probe && (href === undefined || probe.href === href)) {
      if (probe.pages !== lastPages) {
        lastPages = probe.pages;
        progressAt = Date.now();
        onPages?.(probe.pages);
      }
      if (probe.state) return probe.state;
    }
    await raceCancel(sleep(intervalMs), signal);
  }
  return { status: "timeout-node", pages: 0 };
}
