/**
 * Waiting for the late part of a note's rendering. MarkdownRenderer.render()
 * resolves before every renderer is done: a code block processor that fills
 * its element after a timer or an index lookup (Dataview, through a render
 * child) is still empty when it resolves, and stayed so in the PDF (L11: even
 * a 0 ms timer was lost). Nothing signals the end of those renders, so the
 * host is serialized once its DOM has been still for a while, or at a cap.
 * No Obsidian import: the unit tests run it on a jsdom document.
 */

/** Time the DOM must stay unchanged before the note counts as rendered. */
export const SETTLE_QUIET_MS = 150;
/** Longest wait, for a note that never stops changing. */
export const SETTLE_CAP_MS = 3000;

export interface SettleOptions {
  quietMs?: number;
  capMs?: number;
}

/**
 * Resolves once `target` has had no mutation (children, text, attributes,
 * anywhere below it) for `quietMs`, or after `capMs` in any case: "quiet" or
 * "cap". The observer and the timers come from the target's own window, so a
 * render in a popout window, or in jsdom, waits on the right clock.
 */
export function waitForQuiet(target: Node, opts: SettleOptions = {}): Promise<"quiet" | "cap"> {
  const quietMs = opts.quietMs ?? SETTLE_QUIET_MS;
  const capMs = opts.capMs ?? SETTLE_CAP_MS;
  const view = (target.ownerDocument ?? (target as Document)).defaultView;
  if (!view) return Promise.resolve("quiet");
  return new Promise((resolve) => {
    let quiet = 0;
    const finish = (how: "quiet" | "cap") => {
      observer.disconnect();
      view.clearTimeout(quiet);
      view.clearTimeout(cap);
      resolve(how);
    };
    const observer = new view.MutationObserver(() => {
      view.clearTimeout(quiet);
      quiet = view.setTimeout(() => finish("quiet"), quietMs);
    });
    observer.observe(target, { childList: true, subtree: true, characterData: true, attributes: true });
    quiet = view.setTimeout(() => finish("quiet"), quietMs);
    const cap = view.setTimeout(() => finish("cap"), capMs);
  });
}
