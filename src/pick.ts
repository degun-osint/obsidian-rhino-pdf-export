/**
 * Click to select: what a click on the paginated preview should open in the
 * theme editor. A pick names a field of the registry, or only an editor group
 * when no single field is the answer (a heading level, the lead and kv
 * blocks). No Obsidian import: the site's editor uses it too.
 *
 * Two passes, both read from the clicked element up:
 * - contexts, in list order, the first one the element sits in wins: the
 *   cover, the contents, the margin boxes and the legal notice style their
 *   headings, tables and paragraphs themselves;
 * - elements, innermost first: a link in a table cell is the link, a table in
 *   a callout is the table.
 * test:render clicks about half the rules with the mouse in the laid-out
 * specimen (PICKS in run.mjs: body components, classic cover, running
 * elements, zones); unit.test.ts picks every one of them in jsdom.
 * The watermark has `pointer-events: none`: a click goes through it to the
 * page, which is what a reader wants (pickTarget still names it).
 */
import { EDITOR_GROUPS, THEME_KEYS, type ThemeKey } from "./schema";

export interface Pick {
  /** The field to show, null when the whole group is the answer. */
  field: ThemeKey | null;
  /** The editor group's heading; null for the untitled first group. */
  group: string | null;
}

type Rule = readonly [selector: string, target: ThemeKey | { group: string }];

const CONTEXTS: readonly Rule[] = [
  // Zones with a template of their own, then what the 1.4 layout put there.
  [".rh-zone-top-left", "headerLeft"],
  [".rh-zone-top-center", "headerCenter"],
  [".rh-zone-top-right", "headerRight"],
  [".rh-zone-bottom-left", "footerLeft"],
  [".rh-zone-bottom-center", "footerCenter"],
  [".rh-zone-bottom-right", "footerRight"],
  [".running-header-text", "headerText"],
  [".running-header-logo", "showHeaderLogo"],
  [".running-footer", "showPagination"],
  [".running-classification", "classificationText"],
  // An empty box still names its zone; the rows carry the rules.
  [".pagedjs_margin-top-left", "headerLeft"],
  [".pagedjs_margin-top-center", "headerCenter"],
  [".pagedjs_margin-top-right", "headerRight"],
  [".pagedjs_margin-bottom-left", "footerLeft"],
  [".pagedjs_margin-bottom-center", "footerCenter"],
  [".pagedjs_margin-bottom-right", "footerRight"],
  [".pagedjs_margin-top", "headerRule"],
  [".pagedjs_margin-bottom", "footerRule"],
  [".pagedjs_margin", "margins"],
  [".rhino-watermark", "watermarkText"],
  // Covers: band and minimal (buildCoverPage), then classic (buildCover).
  [".cover-stamp", "classificationText"],
  [".cover-eyebrow", "coverEyebrow"],
  [".cover-subtitle", "subtitle"],
  [".cover .subtitle", "subtitle"],
  [".cover-header", "coverHeader"],
  [".cover-foot", "coverFooter"],
  [".cover-meta", "coverInfoFields"],
  [".cover-info", "coverInfoFields"],
  [".cover-image", "coverImagePath"],
  [".cover-logo", "logoPath"],
  [".cover > img", "logoPath"],
  [".cover", "coverTemplate"],
  [".toc > h2", "tocTitle"],
  [".toc", "tocStyle"],
  [".legal-title", "legalTitle"],
  [".legal-footer", "legalText"],
  // Footnotes: a URL one (call and note), then the others, at the end of the
  // note or at the foot of the page, and their calls.
  [".rhino-footnote", "urlDisplay"],
  [".rh-fn", "footnotes"],
  [".pagedjs_footnote_area", "footnotes"],
  [".footnote-ref", "footnotes"],
  [".footnotes", "footnotes"],
  // Its highlighted tokens are the code block, not inline code.
  ["pre", "codeStyle"],
];

const ELEMENTS: readonly Rule[] = [
  [".rhino-heading-num", "numberHeadings"],
  ['.rh-severity[data-level="critical"]', "severityCritical"],
  ['.rh-severity[data-level="high"]', "severityHigh"],
  ['.rh-severity[data-level="moderate"]', "severityModerate"],
  ['.rh-severity[data-level="low"]', "severityLow"],
  [".rh-cards", "cardColors"],
  [".rh-block", { group: "Blocks" }],
  [".rh-caption", "imageCaptions"],
  ["img", "imageCaptions"],
  ["h1", { group: "Heading 1" }],
  ["h2", { group: "Heading 2" }],
  ["h3", { group: "Heading 3" }],
  ["h4", { group: "Heading 4" }],
  ["h5, h6", "headingFont"],
  ["code", "codeFont"],
  ["blockquote", "quoteStyle"],
  [".callout", "calloutStyle"],
  ["hr", "ruleStyle"],
  // The tables of the kv, cols and cards blocks are their block's.
  ["table:not(.rh-block-table) thead, table:not(.rh-block-table) th", "tableHeader"],
  ["table:not(.rh-block-table)", "tableStyle"],
  ["ol", "listNumberStyle"],
  ["ul", "bulletStyle"],
  ["a", "linkColor"],
  // A link to a note that is not in the PDF, printed as text.
  [".rh-unlinked", "internalLinks"],
  // Anything else: the text of the page, then the page around it. Between
  // two pages, nothing.
  [".pagedjs_page_content", "bodyFont"],
  [".pagedjs_page", "margins"],
];

/** The rules, for the tests. */
export const PICK_RULES = { contexts: CONTEXTS, elements: ELEMENTS } as const;

/** The editor group of each field, from EDITOR_GROUPS. */
export function groupOf(field: ThemeKey): string | null {
  return EDITOR_GROUPS.find((g) => g.fields.includes(field))?.heading ?? null;
}

function resolve(target: Rule[1]): Pick {
  return typeof target === "string" ? { field: target, group: groupOf(target) } : { field: null, group: target.group };
}

/** The rule a click on `target` follows, or null outside the document. */
export function pickRuleOf(target: Element): Rule | null {
  for (const rule of CONTEXTS) if (target.closest(rule[0])) return rule;
  for (let el: Element | null = target; el; el = el.parentElement) {
    for (const rule of ELEMENTS) if (el.matches(rule[0])) return rule;
  }
  return null;
}

/** What a click on `target` selects, or null outside the document. */
export function pickTarget(target: Element): Pick | null {
  const rule = pickRuleOf(target);
  return rule ? resolve(rule[1]) : null;
}

/** Console messages from the preview that carry a pick start with this. */
export const PICK_PREFIX = "rhino-pick:";

/**
 * pickTarget() as a script for a webview's executeJavaScript(), run once the
 * document is laid out. It listens to clicks in the capture phase, so a link
 * never navigates the preview and no handler of the note sees them, and
 * reports each pick as a console message (PICK_PREFIX, then the Pick as
 * JSON), which the host reads from the webview's `console-message` event.
 * Running it twice installs one listener.
 */
export function pickScript(): string {
  const table = (rules: readonly Rule[]) => rules.map(([sel, to]) => [sel, resolve(to)]);
  const json = JSON.stringify({ c: table(CONTEXTS), e: table(ELEMENTS), p: PICK_PREFIX }).replace(/</g, "\\u003c");
  return `(() => {
  if (window.__rhinoPick) return true;
  const R = ${json};
  const pick = (t) => {
    for (const [s, p] of R.c) if (t.closest(s)) return p;
    for (let el = t; el; el = el.parentElement) for (const [s, p] of R.e) if (el.matches(s)) return p;
    return null;
  };
  window.__rhinoPick = (ev) => {
    const t = ev.target instanceof Element ? ev.target : ev.target && ev.target.parentElement;
    if (!t) return;
    ev.preventDefault();
    ev.stopPropagation();
    const p = pick(t);
    if (p) console.debug(R.p + JSON.stringify(p));
  };
  document.addEventListener("click", window.__rhinoPick, true);
  return true;
})()`;
}

/**
 * A console line of the preview back to a Pick, for the host. Null unless it
 * carries PICK_PREFIX, then a field of the registry in its own group or a
 * group of the editor alone: the line comes from a page that also runs the
 * note's content, never trusted as it is.
 */
export function parsePick(line: string): Pick | null {
  if (!line.startsWith(PICK_PREFIX)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(line.slice(PICK_PREFIX.length));
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const { field, group } = raw as Record<string, unknown>;
  if (field === null) {
    return typeof group === "string" && EDITOR_GROUPS.some((g) => g.heading === group) ? { field: null, group } : null;
  }
  if (typeof field !== "string" || !(THEME_KEYS as readonly string[]).includes(field)) return null;
  const key = field as ThemeKey;
  return group === groupOf(key) ? { field: key, group: groupOf(key) } : null;
}
