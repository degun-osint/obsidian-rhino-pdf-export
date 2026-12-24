import type { PdfTheme, DocVars, PdfMetadata, InfoRow } from "./types";
import { isLangTag, sanitizeTheme } from "./frontmatter";
import { createBlankTheme } from "./themes";
import { PAGE_DIMS } from "./schema";
import PRINT_CSS from "./print.css";
import { shapeBlocks } from "./blocks";
import { rewireLinks, type LinkPart } from "./links";
import { themeStyle } from "./theme-style";

/**
 * Fonts vendored at build time as @font-face rules with the woff2 inlined.
 * Exports must not touch the network: a request to Google Fonts would leak the
 * fact that a document is being exported, and would fail offline.
 */
const BUNDLED_FONTS: { pattern: RegExp; css: string }[] = [
  { pattern: /\bInter\b/i, css: process.env.INTER_CSS },
  { pattern: /\bJetBrains\s+Mono\b/i, css: process.env.JETBRAINS_MONO_CSS },
  { pattern: /\bArchivo\b/i, css: process.env.ARCHIVO_CSS },
  { pattern: /\bSpectral\b/i, css: process.env.SPECTRAL_CSS },
];

/** Embed a bundled family only when the theme actually asks for it. */
function bundledFontFaces(theme: PdfTheme): string {
  const requested = `${theme.bodyFont} ${theme.headingFont} ${theme.codeFont}`;
  return BUNDLED_FONTS.filter((f) => f.pattern.test(requested))
    .map((f) => f.css)
    .join("\n");
}

/**
 * Binary assets resolved from the vault before rendering, since building the
 * HTML is synchronous while reading the vault is not.
 */
export interface RenderAssets {
  logoDataUri: string;
  /** @font-face rules for the theme's vault fonts, from buildCustomFontCss(). */
  fontFaceCss: string;
  /**
   * file:// URL of paged.js (session.ts), loaded by the document with the CSP
   * nonce. Empty: the document reports an error instead of paginating.
   */
  pagedJsUrl: string;
  /** The cover image (coverImagePath) as a data URI; absent or empty: none. */
  coverImageDataUri?: string;
}

/** No logo, no vault font, no paged.js: for building HTML that is not rendered. */
export const NO_ASSETS: RenderAssets = { logoDataUri: "", fontFaceCss: "", pagedJsUrl: "" };

/**
 * The printable width of a page, as a CSS expression.
 *
 * Obsidian lays a mermaid diagram out against the width of the element it is
 * rendered into, falling back to `window.innerWidth`. Giving it the width the
 * PDF will actually offer keeps a diagram identical whatever the size of the
 * Obsidian window at export time.
 */
export function printableWidthCss(theme: PdfTheme): string {
  const dims = PAGE_DIMS[theme.pageSize] ?? PAGE_DIMS.A4;
  const page = theme.orientation === "landscape" ? dims.h : dims.w;
  const m = theme.margins ?? {};
  return `calc(${page} - ${m.left || "0mm"} - ${m.right || "0mm"})`;
}

/**
 * The page size for paged.js, as two lengths. Its own names are A4, A5,
 * letter, legal…: "Letter", "Legal" and "Tabloid" matched none, so paged.js
 * fell back to its default, Letter portrait, and dropped "landscape" with
 * them (it only turns a size it recognised).
 */
/** The full page height, orientation applied. */
function pageHeightCss(theme: PdfTheme): string {
  const dims = PAGE_DIMS[theme.pageSize] ?? PAGE_DIMS.A4;
  return theme.orientation === "landscape" ? dims.w : dims.h;
}

function pageSizeCss(theme: PdfTheme): string {
  const dims = PAGE_DIMS[theme.pageSize] ?? PAGE_DIMS.A4;
  return theme.orientation === "landscape" ? `${dims.h} ${dims.w}` : `${dims.w} ${dims.h}`;
}

/**
 * The printable height of a page, as a CSS expression, minus a few millimetres
 * of slack so a rounding error cannot push an element one pixel past the break.
 */
export function printableHeightCss(theme: PdfTheme): string {
  const dims = PAGE_DIMS[theme.pageSize] ?? PAGE_DIMS.A4;
  const page = theme.orientation === "landscape" ? dims.w : dims.h;
  const m = theme.margins ?? {};
  return `calc(${page} - ${m.top || "0mm"} - ${m.bottom || "0mm"} - 10mm)`;
}

/**
 * The theme's custom properties as a :root block (themeStyle(), shared with
 * the live preview). Every value went through sanitizeTheme() (validTheme),
 * whose whitelists keep it inside its declaration.
 */
function themeVariables(theme: PdfTheme): string {
  const decls = Object.entries(themeStyle(theme).vars).map(([name, value]) => `  ${name}: ${value};`);
  return `:root {\n${decls.join("\n")}\n}`;
}

/**
 * The theme's variant attributes for <html>, `data-rh-<variant>="<value>"`.
 * The value is one of the enum's own values (validTheme), never theme text.
 */
function variantAttributes(theme: PdfTheme): string {
  return Object.entries(themeStyle(theme).attrs).map(([name, value]) => ` ${name}="${value}"`).join("");
}

/**
 * The foot of the page under notes at the bottom (footnotes: page): a short
 * rule above them. paged.js counts the area's own height, padding and
 * border, and hides it on a page without notes.
 */
const FOOTNOTE_AREA_CSS = `
/* --- Footnotes at the bottom of the page --- */
.pagedjs_footnote_content { padding-top: 2mm; }
.pagedjs_footnote_content::before {
  content: "";
  display: block;
  width: 25%;
  margin-bottom: 1.5mm;
  border-top: 0.5pt solid var(--rh-rule);
}
/* A web address in a note, as large as the other notes. */
.rhino-footnote { font-size: calc(var(--rh-font-size) * 0.8); }
`;

/**
 * Build the CSS for PDF rendering from a theme: the static stylesheet
 * (print.css) fed with the theme's custom properties, plus what cannot be a
 * custom property: @page, which paged.js reads itself, and the rules a theme
 * option adds or removes.
 */
function buildCss(theme: PdfTheme, fontFaceCss = ""): string {
  const m = theme.margins;
  const bareFirst = theme.showCover || theme.bareFirstPage;
  const coverPage = hasCoverPage(theme);
  const boxes = ZONE_ORDER.map((zone) => [zone, zoneElement(theme, zone)] as const).filter(([, el]) => el);

  return `
${bundledFontFaces(theme)}
${fontFaceCss}

@page {
  size: ${pageSizeCss(theme)};
  margin: ${m.top} ${m.right} ${m.bottom} ${m.left};${boxes.map(([zone, el]) => `
  @${zone.box} {
    content: element(${el});
  }`).join("")}
}

${coverPage ? `
/* Band and minimal covers: a full page, no margin, no header or footer (the
   cover shows the classification itself). */
@page cover {
  margin: 0;${["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"].map((b) => `
  @${b} { content: none; }`).join("")}
}
.rh-cover-page { page: cover; height: ${pageHeightCss(theme)}; }
` : ""}
${bareFirst && !coverPage ? `
/* The box with content goes first: paged.js 0.4.3 (addMarginaliaContent)
   never resets its displayNone flag, so every box after a "content: none"
   in the same @page block is hidden too. This hid the classification on
   the cover until 1.5. */
@page :first {
  margin-top: 15mm;${theme.classificationText ? `
  @top-center { content: element(classification); }` : boxes.some(([zone]) => zone.box === "top-center") ? `
  @top-center { content: none; }` : ""}${boxes.filter(([zone]) => zone.box !== "top-center").map(([zone]) => `
  @${zone.box} { content: none; }`).join("")}
}` : ""}

${themeVariables(theme)}

${PRINT_CSS}
${theme.footnotes === "page" ? FOOTNOTE_AREA_CSS : ""}${usesSection(theme) ? `
/* --- {section} in the header or footer: body headings only, not the cover
   title nor the TOC's (paged.js runs this selector through querySelectorAll) --- */
${theme.sectionLevel}:not(.cover ${theme.sectionLevel}):not(.toc ${theme.sectionLevel}):not(.rh-appendix-body ${theme.sectionLevel}) { string-set: section content(text); }
` : ""}${runningRules(theme, bareFirst)}${theme.pageBreakBeforeH1 || theme.pageBreakBeforeH2 || theme.pageBreakBeforeH3 ? `
/* --- Automatic page breaks before headings --- */
${theme.pageBreakBeforeH1 ? "h1 { break-before: page; page-break-before: always; }" : ""}
${theme.pageBreakBeforeH2 ? "h2 { break-before: page; page-break-before: always; }" : ""}
${theme.pageBreakBeforeH3 ? "h3 { break-before: page; page-break-before: always; }" : ""}
/* never break before cover/TOC headings (avoids a blank first page) */
.cover h1, .cover h2, .cover h3,
.toc h1, .toc h2, .toc h3 { break-before: avoid; page-break-before: avoid; }
` : ""}`;
}

/**
 * The six header and footer zones. A zone with a template of its own gets a
 * running element of its own; an empty one keeps what 1.4 put in that margin
 * box (`classic`), so a theme that sets none renders as before.
 */
interface Zone {
  key: "headerLeft" | "headerCenter" | "headerRight" | "footerLeft" | "footerCenter" | "footerRight";
  box: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
  /** paged.js running element name (lower case: CSS identifiers here are case-folded). */
  running: string;
  classic: (theme: PdfTheme) => string | null;
}

/** In the order the 1.4 @page rule declared its boxes. */
const ZONE_ORDER: readonly Zone[] = [
  { key: "headerLeft", box: "top-left", running: "rhtopleft", classic: () => "headertext" },
  { key: "headerRight", box: "top-right", running: "rhtopright", classic: () => "headerlogo" },
  { key: "headerCenter", box: "top-center", running: "rhtopcenter", classic: (t) => (t.classificationText ? "classification" : null) },
  { key: "footerCenter", box: "bottom-center", running: "rhbottomcenter", classic: () => "footerblock" },
  { key: "footerLeft", box: "bottom-left", running: "rhbottomleft", classic: () => null },
  { key: "footerRight", box: "bottom-right", running: "rhbottomright", classic: () => null },
];

/** The running element a margin box shows, or null for none. */
function zoneElement(theme: PdfTheme, zone: Zone): string | null {
  return theme[zone.key] ? zone.running : zone.classic(theme);
}

/** Tokens a header or footer text can hold besides the text variables. */
const RUNNING_TOKEN = /(\{(?:page|pages|section|logo|classification)\})/i;
const SECTION_TOKEN = /\{section\}/i;

const PAGE_TOKEN = /\{pages?\}/i;

/** Whether a zone of its own shows the page number: the 1.4 footer then drops it. */
function zonesShowPage(theme: PdfTheme): boolean {
  return ZONE_ORDER.some((z) => PAGE_TOKEN.test(theme[z.key]));
}

/** Whether some header or footer text shows {section}: only then is it tracked. */
function usesSection(theme: PdfTheme): boolean {
  return [theme.headerText, theme.footerText, ...ZONE_ORDER.map((z) => theme[z.key])].some((t) => SECTION_TOKEN.test(t));
}

/**
 * A header or footer text as markup: the text variables resolved and escaped,
 * the running tokens turned into the plugin's own elements (counters, the
 * current section, the logo, the classification). Splitting first keeps a
 * token that a variable's value happens to contain as plain text.
 */
function runningText(text: string, theme: PdfTheme, vars: DocVars, logoDataUri: string): string {
  return text
    .split(RUNNING_TOKEN)
    .map((part, i) => {
      if (i % 2 === 0) return escapeHtml(resolveTextVariables(part, vars));
      switch (part.toLowerCase()) {
        case "{page}": return '<span class="page-num"></span>';
        case "{pages}": return '<span class="page-total"></span>';
        case "{section}": return '<span class="rh-section"></span>';
        case "{logo}": return logoDataUri ? `<img class="rh-logo" src="${logoDataUri}" alt="Logo">` : "";
        default:
          return theme.classificationText
            ? `<span class="rh-classification">${escapeHtml(resolveTextVariables(theme.classificationText, vars))}</span>`
            : "";
      }
    })
    .join("");
}

/**
 * Every running element of the document: those of the 1.4 layout still in
 * use, then one per zone with a template of its own. The classification's is
 * always there when set: a cover page shows it whatever the zones say.
 */
function buildRunningElements(theme: PdfTheme, vars: DocVars, logoDataUri: string): string {
  const own = (key: Zone["key"]) => theme[key] !== "";
  const out: string[] = [];
  if (!own("headerLeft") && theme.headerText) {
    out.push(`<div class="running-header-text">${runningText(theme.headerText, theme, vars, logoDataUri)}</div>`);
  }
  if (!own("headerRight") && theme.showHeaderLogo && logoDataUri) {
    out.push(`<div class="running-header-logo"><img src="${logoDataUri}" alt="Logo"></div>`);
  }
  if (!own("footerCenter")) out.push(buildRunningFooter(theme, vars, logoDataUri));
  if (theme.classificationText) {
    out.push(`<div class="running-classification">${escapeHtml(resolveTextVariables(theme.classificationText, vars))}</div>`);
  }
  for (const zone of ZONE_ORDER) {
    if (own(zone.key)) out.push(`<div class="rh-zone rh-zone-${zone.box}"><span class="rh-zone-text">${runningText(theme[zone.key], theme, vars, logoDataUri)}</span></div>`);
  }
  return out.filter(Boolean).join("\n  ");
}

/**
 * The rules under the header and over the footer: on paged.js's margin row,
 * which spans the text width even when a box is empty (empty boxes are
 * hidden, a border on them would have gaps). The text then sits on the rule.
 */
function runningRules(theme: PdfTheme, bareFirst: boolean): string {
  if (!theme.headerRule && !theme.footerRule) return "";
  const page = `.pagedjs_page${bareFirst ? ":not(.pagedjs_first_page)" : ""}`;
  return `
/* --- Header and footer rules --- */${theme.headerRule ? `
${page} .pagedjs_margin-top { border-bottom: 0.5pt solid var(--rh-rule); }
${page} .pagedjs_margin-top > .pagedjs_margin { align-items: flex-end; padding-bottom: 1.5mm; }` : ""}${theme.footerRule ? `
${page} .pagedjs_margin-bottom { border-top: 0.5pt solid var(--rh-rule); }
${page} .pagedjs_margin-bottom > .pagedjs_margin { align-items: flex-start; padding-top: 1.5mm; }` : ""}
`;
}

/**
 * Build the running footer markup (pagination counters + optional text). The
 * counters stay out when a zone already shows {page} or {pages}: a footer
 * center left empty would otherwise print the page number twice.
 */
function buildRunningFooter(theme: PdfTheme, vars: DocVars, logoDataUri: string): string {
  let footerContent = "";
  if (theme.showPagination && !zonesShowPage(theme)) {
    footerContent = buildPagination(theme.paginationFormat);
  }
  if (theme.footerText) {
    const resolvedFooter = runningText(theme.footerText, theme, vars, logoDataUri);
    footerContent += footerContent ? ` — ${resolvedFooter}` : resolvedFooter;
  }
  return footerContent ? `<div class="running-footer">${footerContent}</div>` : "";
}

/**
 * Build the pagination string from a format template. `{page}`/`{pages}` become
 * paged.js CSS counters; any other text is shown literally.
 */
function buildPagination(format: string): string {
  const tpl = format && format.trim() ? format : "{page} / {pages}";
  return escapeHtml(tpl)
    .replace(/\{page\}/gi, '<span class="page-num"></span>')
    .replace(/\{pages\}/gi, '<span class="page-total"></span>');
}

/**
 * Parse an HTML fragment into the body of an inert document: DOMParser loads
 * no image and runs no handler, unlike `innerHTML` on an element of Obsidian's
 * own window. The transforms below work on that DOM and serialize it back.
 *
 * They used to be regular expressions over the string, which broke on any `>`
 * inside an attribute: Chromium serialized `data-heading="A > B"` unescaped
 * until the HTML specification changed in 2025, and the heading id landed
 * inside that attribute. The DOM does not depend on either serialization.
 */
function parseBody(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${html}</body></html>`, "text/html").body;
}


/**
 * Links between notes (links.ts): to their target in the document, or text.
 * A body without a link is returned as it is, not serialized again.
 */
function rewire(html: string, parts: (root: HTMLElement) => LinkPart[]): string {
  if (!/<a[\s>]/i.test(html)) return html;
  const root = parseBody(html);
  rewireLinks(root, parts(root));
  return root.innerHTML;
}

/**
 * The elements a paragraph cannot hold once written out and parsed again:
 * their start tag closes the paragraph a footnote is called from, or, for
 * the parts of a table, is dropped outside one. Everything else (inline
 * markup, MathJax's mjx-* elements, a code block's copy button) stays.
 */
const CLOSES_P = new Set(["address", "article", "aside", "blockquote", "center", "details", "dialog", "dir", "div", "dl",
  "dd", "dt", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup",
  "hr", "li", "listing", "main", "menu", "nav", "ol", "p", "plaintext", "pre", "search", "section", "summary", "ul", "xmp",
  "table", "caption", "colgroup", "col", "thead", "tbody", "tfoot", "tr", "td", "th"]);

/**
 * A note's content made fit to stand where it is called (in a paragraph, a
 * heading, a cell): each element of CLOSES_P becomes a span that keeps its
 * attributes, its tag in a first class (`rh-fn-p`, `rh-fn-pre`...) that the
 * sheet displays as what it was. The first paragraph is unwrapped: the
 * note's number goes on its first line.
 */
function noteContent(li: Element): ChildNode[] {
  const copy = li.cloneNode(true) as Element;
  for (const el of Array.from(copy.querySelectorAll(".footnote-backref, hr"))) el.remove();
  for (const el of Array.from(copy.querySelectorAll("[id]"))) el.removeAttribute("id");
  const first = copy.firstElementChild;
  const before = first ? Array.from(copy.childNodes).slice(0, Array.from(copy.childNodes).indexOf(first)) : [];
  if (first?.tagName === "P" && before.every((n) => !n.textContent?.trim())) first.replaceWith(...Array.from(first.childNodes));
  // Deepest first: a span made of an outer element keeps converted children.
  for (const el of Array.from(copy.querySelectorAll("*")).reverse()) {
    const tag = el.tagName.toLowerCase();
    if (!CLOSES_P.has(tag) || el.closest("svg, math")) continue;
    const span = copy.createSpan();
    for (const attr of Array.from(el.attributes)) span.setAttribute(attr.name, attr.value);
    span.className = `rh-fn-${tag}${el.getAttribute("class") ? ` ${el.getAttribute("class")}` : ""}`;
    span.append(...Array.from(el.childNodes));
    el.replaceWith(span);
  }
  // The nodes themselves, not a fragment: the review of Obsidian's plugins
  // flags document.createDocumentFragment (prefer-create-el).
  return Array.from(copy.childNodes);
}

/**
 * The list at the end of the note (footnotes: end), made for paper. The
 * return arrows go. A call's label is drawn by the sheet from data-rh-fn,
 * the note's number: Obsidian labels a second call of note 1 "[1-1]", and
 * as text the label went into whatever reads a heading's text ({section}).
 */
function tidyEndNotes(html: string): string {
  if (!html.includes("footnote-ref") && !html.includes("footnote-backref")) return html;
  const root = parseBody(html);
  for (const el of Array.from(root.querySelectorAll(".footnote-backref"))) el.remove();
  for (const a of Array.from(root.querySelectorAll("sup.footnote-ref > a"))) {
    const label = /^\[(\d+)(?:-\d+)?\]$/.exec((a.textContent ?? "").trim());
    if (!label) continue;
    a.textContent = "";
    a.setAttribute("data-rh-fn", label[1]);
  }
  return root.innerHTML;
}

/**
 * Footnotes at the bottom of the page (footnotes: page). Obsidian writes each
 * call as a sup linking to an item of the list at the end of the note; the
 * call becomes the note itself, a span that paged.js floats to the foot of
 * the page it lands on and numbers there, with the URL footnotes (one
 * counter). A note called twice is written twice. The list goes once every
 * item of it has moved.
 *
 * Each note's items are looked for after its call: a merged document holds
 * the lists of several notes, Obsidian names their items apart.
 */
function applyFootnotes(html: string, mode: PdfTheme["footnotes"]): string {
  if (mode === "end") return tidyEndNotes(html);
  if (!html.includes("footnote-ref")) return html;
  const root = parseBody(html);
  const used = new Set<Element>();
  for (const sup of Array.from(root.querySelectorAll("sup.footnote-ref"))) {
    const href = sup.querySelector("a")?.getAttribute("href") ?? "";
    if (!href.startsWith("#")) continue;
    const id = href.slice(1);
    const li = Array.from(root.querySelectorAll("section.footnotes li")).find(
      (el) => el.id === id && (sup.compareDocumentPosition(el) & 4) !== 0
    );
    if (!li) continue;
    used.add(li);
    const note = root.createSpan({ cls: "rh-fn" });
    // Moved out of its merged note to the foot of the page: it keeps that
    // note's language and hyphenation.
    const lang = sup.closest(".merged-section[lang]")?.getAttribute("lang");
    const hyphens = sup.closest(".merged-section[data-rh-hyphens]")?.getAttribute("data-rh-hyphens");
    if (lang) note.setAttribute("lang", lang);
    if (hyphens) note.setAttribute("data-rh-hyphens", hyphens);
    note.append(...noteContent(li));
    sup.replaceWith(note);
  }
  for (const li of used) li.remove();
  for (const section of Array.from(root.querySelectorAll("section.footnotes"))) {
    if (!section.querySelector("li")) section.remove();
  }
  return root.innerHTML;
}

/**
 * Render external links according to the theme's urlDisplay mode:
 * - "inline": append the URL in parentheses after the link
 * - "footnote": move the URL into a paged.js footnote at the bottom of the page
 * - "off": leave links unchanged
 */
function applyUrlDisplay(html: string, mode: PdfTheme["urlDisplay"]): string {
  if (mode === "off") return html;
  const root = parseBody(html);
  for (const a of Array.from(root.querySelectorAll("a[href]"))) {
    // The attribute value, decoded: a "&" in the URL shows as "&".
    const href = a.getAttribute("href") ?? "";
    if (!/^https?:\/\/./i.test(href)) continue;
    // Created at the end of the body, then moved after the link. In a
    // footnote at the bottom of the page, inline: no note in a note.
    if (mode === "inline" || a.closest(".rh-fn")) a.after(" ", root.createSpan({ cls: "rhino-url", text: `(${href})` }));
    else a.after(root.createSpan({ cls: "rhino-footnote", text: href }));
  }
  return root.innerHTML;
}

/**
 * Keep ISO dates (2026-03-02) on one line. Chromium may break after any
 * hyphen, and a narrow table column printed "2026-03-" over "02". Not in
 * code, links, drawings or the URLs applyUrlDisplay wrote out.
 */
const ISO_DATE = /\b(\d{4}-\d{2}-\d{2})\b/;
function keepDatesWhole(html: string): string {
  if (!ISO_DATE.test(html)) return html;
  const root = parseBody(html);
  const skip = "pre, code, a, svg, script, style, .rhino-url, .rhino-footnote, .rh-date";
  const texts: Text[] = [];
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        if (ISO_DATE.test((child as Text).data)) texts.push(child as Text);
      } else if (child.nodeType === 1 && !(child as Element).matches(skip)) {
        walk(child);
      }
    }
  };
  walk(root);
  for (const text of texts) {
    // The captured dates are the odd parts.
    const parts = text.data.split(new RegExp(ISO_DATE.source, "g"));
    text.replaceWith(...parts.map((p, i) => (i % 2 ? root.createSpan({ cls: "rh-date", text: p }) : p)).filter((p) => p !== ""));
  }
  return root.innerHTML;
}

/**
 * Only a diagram's drawing is printed. Obsidian 1.15 draws diagrams itself
 * (svg.pele) and puts zoom buttons next to them (.pele-zoom) with an inline
 * `display: flex`, which no stylesheet rule beats without `!important`: they
 * are removed here. A body without a diagram is returned as is.
 */
/** Block callouts (lead, kv, cards…) laid out as blocks: blocks.ts. */
function applyBlocks(html: string): string {
  if (!html.includes("data-callout=")) return html;
  const root = parseBody(html);
  return shapeBlocks(root) ? root.innerHTML : html;
}

function dropDiagramControls(html: string): string {
  if (!html.includes("mermaid") && !html.includes("pele-zoom")) return html;
  const root = parseBody(html);
  const controls = Array.from(root.querySelectorAll(".mermaid > :not(svg), .pele-zoom"));
  if (controls.length === 0) return html;
  for (const el of controls) el.remove();
  return root.innerHTML;
}

/**
 * The text an image link gives, as a caption: `![[image.png|Caption]]` and
 * `![Caption](image.png)` both reach the img as its alt. Not a size
 * (`|300`, `|300x200`, which Obsidian may leave in alt) nor the file name,
 * which some renderers write there when the link gives no text.
 */
function captionOf(img: Element): string {
  const alt = (img.getAttribute("alt") ?? "").replace(/\s+/g, " ").trim();
  if (!alt || /^\d+(x\d+)?$/i.test(alt)) return "";
  const embed = img.parentElement?.closest(".internal-embed");
  const names = [embed?.getAttribute("src"), img.getAttribute("src")].flatMap((src) => {
    if (!src) return [];
    let file = src.split(/[?#]/)[0].split("/").pop() ?? "";
    try {
      file = decodeURIComponent(file);
    } catch {
      // A raw "%" in the name: compared as is.
    }
    return [file, file.replace(/\.[^.]+$/, "")];
  });
  return names.includes(alt) ? "" : alt;
}

/**
 * Captions under images (imageCaptions). The image, or the embed holding it,
 * becomes a centered block followed by the caption, a block span: inside a
 * <p> a block element would close the paragraph when the document is parsed
 * again. Not wrapped together: a block kept whole and taller than a page
 * vanishes from the PDF (paged.js); the caption avoids a break before it.
 */
function applyImageCaptions(html: string): string {
  if (!html.includes("<img")) return html;
  const root = parseBody(html);
  for (const img of Array.from(root.querySelectorAll("img[alt]"))) {
    const caption = captionOf(img);
    if (!caption) continue;
    const figure = img.parentElement?.closest(".internal-embed") ?? img;
    figure.classList.add("rh-figure");
    figure.after(root.createSpan({ cls: "rh-caption", text: caption }));
  }
  return root.innerHTML;
}

/**
 * Callout types print.css colors itself (`.callout[data-callout="…"]`). Any
 * other type takes the color Obsidian gives it, when it has one of its own
 * (renderNoteHtml pins it), or the theme's accent. A unit test keeps this
 * list and the stylesheet in step.
 */
export const STYLED_CALLOUTS: readonly string[] = [
  "note", "abstract", "summary", "tldr", "info", "tip", "hint", "important", "success", "check", "done",
  "question", "help", "faq", "warning", "caution", "attention", "failure", "fail", "missing",
  "danger", "error", "bug", "example", "quote", "cite",
];

/** `r, g, b`: the format Obsidian themes and Callout Manager give --callout-color. */
const RGB_TRIPLET = /^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*$/;

/**
 * A callout color worth carrying into the PDF: a triplet, a hex color, or
 * rgb()/rgba() with plain numbers. Anything else (a var(), a keyword of the
 * reader's theme) would mean nothing in the exported document.
 */
export function isCalloutColor(value: string): boolean {
  return RGB_TRIPLET.test(value) || /^#[0-9a-f]{3,8}$/i.test(value) || /^rgba?\(\s*[\d.,%\s/]+\)$/i.test(value);
}

/**
 * Write a callout's inline `--callout-color: r, g, b` as `rgb(r, g, b)`.
 * Obsidian's stylesheet reads the triplet with rgb(var(--callout-color)),
 * print.css uses the variable as a color: a bare triplet is invalid there and
 * the callout came out grey.
 */
function normalizeCalloutColors(html: string): string {
  if (!html.includes("--callout-color")) return html;
  const root = parseBody(html);
  for (const el of Array.from(root.querySelectorAll(".callout[style]"))) {
    const style = el.getAttribute("style") ?? "";
    const next = style.replace(/(--callout-color\s*:)([^;]*)/, (whole, prop: string, value: string) => {
      const rgb = RGB_TRIPLET.exec(value);
      return rgb ? `${prop} rgb(${rgb[1]}, ${rgb[2]}, ${rgb[3]})` : whole;
    });
    if (next !== style) el.setAttribute("style", next);
  }
  return root.innerHTML;
}


/**
 * Build the cover page markup (logo + title + subtitle + optional info block).
 */
/** A cover on a page of its own: paged.js named page "cover" (band, minimal). */
function hasCoverPage(theme: PdfTheme): boolean {
  return theme.showCover && theme.coverTemplate !== "classic";
}

/**
 * The running elements and the cover, in flow order. With a cover page, the
 * running elements go inside it: ahead of it, they would open a default page
 * before the named one, blank. They still reach the margins of page 2 on:
 * paged.js takes a running element from the page it is laid out on.
 */
function coverAndRunning(
  theme: PdfTheme,
  title: string,
  assets: RenderAssets,
  vars: DocVars,
  coverInfo: InfoRow[] = [],
  breakAfter = false
): string[] {
  const running = buildRunningElements(theme, vars, assets.logoDataUri);
  if (hasCoverPage(theme)) return [buildCoverPage(theme, title, assets, vars, coverInfo, running)];
  return [running, buildCover(theme, title, assets.logoDataUri, coverInfo, breakAfter)];
}

/**
 * The band and minimal covers: a full page. Its title is not a heading (the h1
 * rules, their breaks among them, stay out of it); the outline script picks it
 * up by its class.
 */
function buildCoverPage(
  theme: PdfTheme,
  title: string,
  assets: RenderAssets,
  vars: DocVars,
  coverInfo: InfoRow[],
  running: string
): string {
  const text = (value: string) => escapeHtml(resolveTextVariables(value, vars));
  const image = assets.coverImageDataUri ? `<img class="cover-image" src="${assets.coverImageDataUri}" alt="">` : "";
  const logo = assets.logoDataUri ? `<img class="cover-logo" src="${assets.logoDataUri}" alt="Logo">` : "";
  const header = theme.coverHeader ? `<div class="cover-header">${text(theme.coverHeader)}</div>` : "";
  const stamp = theme.classificationText ? `<div class="cover-stamp">${text(theme.classificationText)}</div>` : "";
  const eyebrow = theme.coverEyebrow ? `<div class="cover-eyebrow">${text(theme.coverEyebrow)}</div>` : "";
  const subtitle = theme.subtitle ? `<div class="cover-subtitle">${escapeHtml(theme.subtitle)}</div>` : "";
  const meta = coverInfo.length
    ? `<div class="cover-meta">${coverInfo
        .map((r) => `<div><span class="cover-meta-label">${escapeHtml(r.label)}</span><span class="cover-meta-value">${escapeHtml(r.value)}</span></div>`)
        .join("")}</div>`
    : "";
  const footer = theme.coverFooter ? `<div class="cover-foot">${text(theme.coverFooter)}</div>` : "";
  return `
    <div class="cover rh-cover-page cover-${theme.coverTemplate}">
      ${running}
      ${image}
      <div class="cover-head">
        <div class="cover-top"><div>${logo}${header}</div>${stamp}</div>
        ${eyebrow}
        <div class="cover-title">${escapeHtml(title)}</div>
      </div>
      <div class="cover-main">${subtitle}<div class="cover-rule"></div>${meta}</div>
      ${footer}
    </div>`;
}

function buildCover(
  theme: PdfTheme,
  title: string,
  logoDataUri: string,
  coverInfo: InfoRow[] = [],
  breakAfter = false
): string {
  if (!theme.showCover) return "";
  const coverLogo = logoDataUri ? `<img src="${logoDataUri}" alt="Logo">` : "";
  const subtitle = theme.subtitle ? `<div class="subtitle">${escapeHtml(theme.subtitle)}</div>` : "";
  let infoTable = "";
  if (coverInfo.length > 0) {
    const rows = coverInfo
      .map((r) => `<tr><th>${escapeHtml(r.label)}</th><td>${escapeHtml(r.value)}</td></tr>`)
      .join("\n        ");
    infoTable = `
      <table class="cover-info">
        ${rows}
      </table>`;
  }
  return `
    <div class="cover${breakAfter ? " rhino-cover-break" : ""}">
      ${coverLogo}
      <h1>${escapeHtml(title)}</h1>
      ${subtitle}
      ${infoTable}
    </div>`;
}

/**
 * Build the legal notice markup, shown once at the end of the document.
 */
function buildLegal(theme: PdfTheme): string {
  if (!(theme.showLegal && theme.legalText)) return "";
  const legalTitle = theme.legalTitle
    ? `<div class="legal-title">${escapeHtml(theme.legalTitle)}</div>`
    : "";
  return `<div class="legal-footer">${legalTitle}${escapeHtml(theme.legalText)}</div>`;
}

/**
 * paged.js handlers, registered before the layout starts.
 *
 * A table is laid out whole once, where it is first placed (RhinoTableFit): a
 * copy with all its rows, measured and taken away. Wider than the page (eight
 * columns, a long URL), its links and code may break anywhere, then its type
 * shrinks down to 70 % (--rh-table-scale), then any word may break: what ran
 * past the right edge was clipped from the PDF. Its column widths are then
 * kept for every page (a colgroup, table-layout: fixed), so that the pieces
 * of a long table line up, and so that the rows left on a page cannot grow
 * when paged.js takes the overflowing ones away: an auto table shares its
 * width by the content it holds, a row that grew past the bottom was clipped
 * (a real report lost its first row so). A row taller than a page may break
 * (data-rhino-tall): kept whole, Chromium pushes it to the next CSS column,
 * paged.js moves it to the next page, and so on, under the header, until it
 * gives up on the rest of the document. A page opening inside such a row gets
 * the cells before the cut back, empty, to keep each column in its place.
 *
 * A table cut by a page continues in a copy of the table that paged.js
 * rebuilds at the top of the next page (`data-split-from`), without its
 * header. The header is copied into it as soon as the first row (or a piece
 * of it) is placed there, from the renderNode hook: before paged.js looks for
 * an overflow, so the header's height counts and the page holds one row less.
 * The copy keeps its data-ref, so that should an overflow ever fall inside it,
 * paged.js maps it back to the real header rather than to nothing.
 *
 * A row that fits a page alone may not fit under the header, and rows are
 * never split (print.css): paged.js would then place neither and drop the
 * rest of the document. When a whole row opens the page, a copy of it is
 * measured under the header first; if it fits only without, that page goes
 * without the header. A page opening inside a row (a cell's text split by
 * paged.js) is not measured: that row is being split anyway.
 *
 * Rows that still grow off the page once the overflow is removed (a table
 * whose widths are not kept: spans, uneven rows) go to the next page as well:
 * the break token moves back to the first of them, never the table's first.
 *
 * Cuts (RhinoCut). A word hyphenated at the last line of a page: Chromium
 * hangs the hyphen on the letter after the break, whose box then spans the
 * hyphen at the line end and the letter itself on the next page. paged.js
 * measures that union, keeps the letter and cuts one too late
 * (resp-onsabilité): the cut moves back before any letter with a box past the
 * page. paged.js then adds a hyphen only after an ASCII letter (\w); the one
 * after an accented letter is added here, where the text is hyphenated
 * (hyphens: auto) only. A hyphen with no room on its line (a word broken
 * anywhere) would wrap off the page: the cut moves back a letter. A table
 * cell cut after a line break would end on an empty line, which takes the
 * last line of text off the page with it: the page's copy drops the breaks.
 * paged.js removes the overflow once and never looks again; each of these
 * left text in the DOM, clipped from the PDF.
 */
function buildHandlersScript(): string {
  return `
        // A cut in a word hyphenated at the last line of a page: back before
        // the letters whose box lies past the page (see above).
        function backOff(overflow, bounds) {
          var text = overflow && overflow.startContainer, at = overflow && overflow.startOffset;
          if (!text || text.nodeType !== 3 || !at) return null;
          var beyond = function(i) {
            var r = document.createRange();
            r.setStart(text, i);
            r.setEnd(text, i + 1);
            return Array.prototype.some.call(r.getClientRects(), function(b) {
              return b.left >= Math.floor(bounds.right) || b.top >= Math.floor(bounds.bottom);
            });
          };
          var cut = at;
          while (cut > 0 && /[\\p{L}\\p{N}]/u.test(text.data.charAt(cut - 1)) && beyond(cut - 1)) cut--;
          if (cut === at) return null;
          var fixed = overflow.cloneRange();
          fixed.setStart(text, cut);
          return fixed;
        }
        // A cut in a code block after the indentation of a line: back to the
        // start of that line. The page's copy would end on a line of blanks,
        // which takes the last line of code off the page with it; the next
        // page keeps the indentation.
        function preCut(overflow) {
          var at = overflow && overflow.startContainer;
          var pre = at && (at.nodeType === 1 ? at : at.parentElement).closest("pre");
          if (!pre) return null;
          var before = document.createRange();
          before.setStart(pre, 0);
          before.setEnd(at, overflow.startOffset);
          var texts = [], walk = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
          for (var n = walk.nextNode(); n; n = walk.nextNode()) if (before.intersectsNode(n)) texts.push(n);
          for (var k = texts.length - 1; k >= 0; k--) {
            var t = texts[k];
            for (var i = (t === at ? overflow.startOffset : t.data.length) - 1; i >= 0; i--) {
              var c = t.data.charAt(i);
              if (c === "\\n") {
                if (t === at && i + 1 === overflow.startOffset) return null;
                var fixed = overflow.cloneRange();
                fixed.setStart(t, i + 1);
                return fixed;
              }
              if (c !== " " && c !== "\\t") return null;
            }
          }
          return null;
        }
        // The hyphen paged.js adds only after an ASCII letter. Only where the
        // text is hyphenated: a word wrapped anywhere (code) shows no hyphen at
        // its line ends either.
        function hyphenAtCut(text, removed) {
          if (!text || !text.parentNode || getComputedStyle(text.parentNode).hyphens !== "auto") return;
          var letter = /[\\p{L}\\p{N}]/u;
          if (letter.test(text.data.slice(-1)) && letter.test(removed.textContent.charAt(0))) {
            text.parentNode.classList.add("pagedjs_hyphen");
            text.data += "\\u2011";
          }
        }
        // As paged.js does with the overflow: a footnote whose call left the
        // page leaves it too (it comes back with its call).
        function dropNotes(rendered, gone) {
          var area = rendered.closest(".pagedjs_area");
          if (!area) return;
          Array.prototype.forEach.call(area.querySelectorAll(".pagedjs_footnote_area [data-note='footnote']"), function(note) {
            if (gone.querySelector('[data-footnote-call="' + note.dataset.ref + '"]')) note.remove();
          });
          var notes = area.querySelector(".pagedjs_footnote_inner_content");
          if (notes && notes.childNodes.length === 0) notes.parentElement.classList.add("pagedjs_footnote_empty");
        }
        // A copy laid out by hand, outside paged.js: its footnotes would stay
        // in the text (float: footnote means nothing to the browser).
        function withoutNotes(copy) {
          Array.prototype.forEach.call(copy.querySelectorAll("[data-note='footnote']"), function(n) { n.remove(); });
          return copy;
        }
        class RhinoTableFit extends Paged.Handler {
          renderNode(clone, node) {
            if (clone.nodeName === "TABLE" && !node.hasAttribute("data-rhino-fit")) this.fit(clone, node);
            var el = clone.nodeType === 1 ? clone : clone.parentElement;
            var table = el && el.closest("table");
            var cols = table && table.getAttribute("data-rhino-cols");
            if (!cols) return;
            if (!table.querySelector(":scope > colgroup")) {
              var group = document.createElement("colgroup");
              cols.split(",").forEach(function(w) {
                var col = document.createElement("col");
                col.setAttribute("width", w + "%");
                group.appendChild(col);
              });
              table.insertBefore(group, table.firstChild);
            }
            // A page opening inside a row: paged.js rebuilds the row from the
            // cell it was cut in. The cells before it come back empty, so that
            // each column keeps its place.
            var cell = el.closest("td, th"), src = (node.nodeType === 1 ? node : node.parentElement).closest("td, th");
            if (!cell || !src || !table.hasAttribute("data-split-from") || cell.parentElement.firstElementChild !== cell) return;
            if (src.getAttribute("data-ref") !== cell.getAttribute("data-ref")) return;
            for (var prev = src.previousElementSibling; prev; prev = prev.previousElementSibling) {
              cell.parentElement.insertBefore(prev.cloneNode(false), cell.parentElement.firstChild);
            }
          }
          // Laid out whole once, where it is first placed: a copy of the table
          // with all its rows. Too wide for the page, links and code in it may
          // break anywhere, then its type shrinks down to 70 %, then any word
          // may break. Its column widths are then kept for every page.
          fit(clone, node) {
            node.setAttribute("data-rhino-fit", "");
            clone.setAttribute("data-rhino-fit", "");
            if (!clone.parentNode || (node.parentElement && node.parentElement.closest("table"))) return;
            var m = withoutNotes(node.cloneNode(true));
            clone.parentNode.insertBefore(m, clone.nextSibling);
            // The first box of each: a long table runs on into the CSS columns
            // of the page box, and its bounding box spans them all.
            var first = function(e) { var r = e.getClientRects()[0]; return r ? r.width : 0; };
            var room = first(clone);
            var width = function() { return first(m); };
            // Not laid out (a closed <details>, display: none): nothing to measure.
            if (!room || !width()) { m.remove(); return; }
            if (width() > room + 0.5) {
              m.setAttribute("data-rhino-wrap", "links");
              for (var i = 0, scale = 1; i < 8 && scale > 0.7 && width() > room + 0.5; i++) {
                scale = Math.max(0.7, scale * room / width() * 0.99);
                m.style.setProperty("--rh-table-scale", scale.toFixed(3));
              }
              if (width() > room + 0.5) m.setAttribute("data-rhino-wrap", "all");
            }
            var rows = m.rows, n = rows.length ? rows[0].cells.length : 0, total = width();
            var even = n > 0 && Array.prototype.every.call(rows, function(r) { return r.cells.length === n; });
            if (even && !m.querySelector(":scope > colgroup, [colspan]:not([colspan='1']), [rowspan]:not([rowspan='1'])")) {
              m.setAttribute("data-rhino-cols", Array.prototype.map.call(rows[0].cells, function(c) {
                return (first(c) / total * 100).toFixed(3);
              }).join(","));
            }
            // A row taller than a page under the header may break: kept whole,
            // Chromium pushes it to the next column of the page box, paged.js
            // then moves it to the next page, where the same happens again
            // under the header. Under the header: every page of the table has
            // one, and a row that fits a page only without it left the
            // table's own header alone at a page bottom, the row off the sheet.
            // Unless a piece of it that cannot break (an image, a drawing) is
            // too tall to go under the header: such a row prints without the
            // header repeated (RhinoTableHeader), and as the first row, the
            // table's header waits for the next page.
            var box = clone.closest(".pagedjs_page_content");
            var height = function(e) { return Array.prototype.reduce.call(e.getClientRects(), function(sum, b) { return sum + b.height; }, 0); };
            var page = box ? box.getBoundingClientRect().height : Infinity, head = m.tHead ? height(m.tHead) : 0;
            var solid = function(r) {
              return Array.prototype.reduce.call(r.cells, function(top, c) {
                var s = getComputedStyle(c), pad = parseFloat(s.paddingTop) + parseFloat(s.paddingBottom);
                return Array.prototype.reduce.call(c.querySelectorAll("img, svg, video, canvas, iframe, object, embed"), function(t, e) {
                  return e.parentElement.closest("svg") ? t : Math.max(t, height(e) + pad);
                }, top);
              }, 0);
            };
            var firstRow = true;
            Array.prototype.forEach.call(rows, function(r, i) {
              if (r.parentElement === m.tHead || !node.rows[i]) return;
              var h = height(r);
              if (h > page || (h > page - head && solid(r) <= page - head)) node.rows[i].setAttribute("data-rhino-tall", "");
              else if (h > page - head && firstRow && node.tHead) node.tHead.setAttribute("data-rhino-later", "");
              firstRow = false;
            });
            ["data-rhino-wrap", "data-rhino-cols", "style"].forEach(function(a) {
              if (!m.hasAttribute(a)) return;
              node.setAttribute(a, m.getAttribute(a));
              clone.setAttribute(a, m.getAttribute(a));
            });
            m.remove();
          }
        }
        // The first place in a cell that lies below the page, laid out
        // without the page's columns: a range from there to the cell's end.
        function cutIn(cell, bounds) {
          var beyond = function(e) {
            return Array.prototype.some.call(e.getClientRects(), function(r) {
              return r.width + r.height > 0 && r.bottom > bounds.bottom;
            });
          };
          var cut = document.createRange();
          cut.setEnd(cell, cell.childNodes.length);
          var walk = document.createTreeWalker(cell, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
          for (var n = walk.nextNode(); n; n = walk.nextNode()) {
            if (n.nodeType === 3) {
              var all = document.createRange();
              all.selectNodeContents(n);
              if (!n.data.trim() || !beyond(all)) continue;
              // The characters past the page are the end of the text: the
              // first of them starts a line.
              var lo = 0, hi = n.data.length - 1, one = document.createRange();
              while (lo < hi) {
                var mid = (lo + hi) >> 1;
                one.setStart(n, mid);
                one.setEnd(n, mid + 1);
                if (beyond(one)) hi = mid; else lo = mid + 1;
              }
              cut.setStart(n, lo);
              return cut;
            }
            // Atomic: an image, a drawing, an empty element.
            if (n.nodeName === "IMG" || n.nodeName.toLowerCase() === "svg" || !n.firstChild) {
              if (beyond(n)) {
                cut.setStartBefore(n);
                return cut;
              }
              if (n.nodeName.toLowerCase() === "svg") walk.currentNode = n.lastChild || n;
            }
          }
          return null;
        }
        // The lowest point of what a cell lays out: its text, and the boxes
        // of the elements in it, each with the half-leading of its line (a
        // line box reaches below its letters by half of what the line height
        // adds to them: 2.6 px at 19.2 px).
        function inkBottom(cell) {
          var all = document.createRange(), style = getComputedStyle(cell);
          var line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
          all.selectNodeContents(cell);
          return Array.prototype.reduce.call(all.getClientRects(), function(m, b) {
            return b.width + b.height > 0 ? Math.max(m, b.bottom + Math.max(0, (line - b.height) / 2)) : m;
          }, -Infinity);
        }
        // The page's copy ends on its last line, not on breaks or blanks.
        function trimEnd(from, stop) {
          for (var e = from; e && e !== stop.parentElement; e = e.parentElement) {
            while (e.lastChild && (e.lastChild.nodeName === "BR" || (e.lastChild.nodeType === 3 && !e.lastChild.data.trim()))) {
              e.removeChild(e.lastChild);
            }
          }
        }
        // A row taller than a page (data-rhino-tall), cut in one of its cells:
        // paged.js resumes at the cut, and sends every cell after it whole to
        // the next page, which left those columns empty on this one. Those
        // cells are cut too: the page holds what fits of each, the source
        // keeps only the rest. paged.js still resumes at its own cut (a break
        // token equal to the previous one is skipped as a loop), the cells
        // before it come back empty (RhinoTableFit), the later ones with
        // their rest.
        class RhinoTallRow extends Paged.Handler {
          // A cell continued on the next page, as paged.js marks what it
          // splits: no top padding there, and the copy on this page loses its
          // bottom padding (paged.js's Splits).
          renderNode(clone, node) {
            if (clone.nodeType !== 1 || !/^T[DH]$/.test(clone.nodeName) || !node.hasAttribute("data-rhino-resume")) return;
            clone.setAttribute("data-split-from", node.getAttribute("data-ref"));
            clone.removeAttribute("data-rhino-resume");
            node.removeAttribute("data-rhino-resume");
          }
          onBreakToken(token, overflow) {
            this.token = overflow ? token : null;
            this.done = null;
          }
          afterOverflowRemoved(removed, rendered) {
            var token = this.token;
            this.token = null;
            var at = token && token.node && (token.node.nodeType === 1 ? token.node : token.node.parentElement);
            var cell = at && at.closest("td, th");
            var source = cell && cell.parentElement;
            if (!source || !source.hasAttribute("data-rhino-tall") || source.closest("table") !== at.closest("table")) return;
            var row = rendered.querySelector('tr[data-ref="' + source.getAttribute("data-ref") + '"]');
            var box = row && row.closest(".pagedjs_page_content");
            if (!row || !box) return;
            // Cut without the page's columns: what does not fit goes below the
            // page, not into a column to its right. The row then stays where
            // it prints; with them, it moves away whole for its bottom
            // padding, which paged.js removes from a split row only later.
            // The page's bounds first: without columns, the page box moves.
            var bounds = box.getBoundingClientRect(), cells = Array.prototype.slice.call(source.cells), resume = [];
            var columns = box.style.columnWidth;
            box.style.columnWidth = "auto";
            cells.slice(cells.indexOf(cell) + 1).forEach(function(c) {
              // A footnote call in it: whole on the next page, as paged.js
              // does (a copy laid out here would not place the note).
              if (c.querySelector("[data-note='footnote']")) {
                row.appendChild(c.cloneNode(false));
                return;
              }
              // Cut by the letters, then checked by all that is drawn: the
              // box of an inline element (code) reaches below its letters,
              // and the bottom borders of the cell and row stay (paged.js
              // takes away only the padding of a split element). Past the
              // page by a single pixel, Chromium breaks the row again and
              // sends its last lines (two at least: widows) to the next
              // column, off the sheet; Chromium also rounds the page's
              // height, hence 2 pixels to spare. Then cut higher by as much.
              var copy, rest, limit = bounds.bottom;
              for (var i = 0; i < 4; i++) {
                if (copy) copy.remove();
                copy = c.cloneNode(true);
                row.appendChild(copy);
                copy.setAttribute("data-split-to", copy.getAttribute("data-ref"));
                var cut = cutIn(copy, { bottom: limit });
                rest = cut ? cut.extractContents() : null;
                if (cut && cut.startContainer.nodeType === 3) hyphenAtCut(cut.startContainer, rest);
                if (cut) trimEnd(cut.startContainer.nodeType === 1 ? cut.startContainer : cut.startContainer.parentElement, copy);
                var over = inkBottom(copy) + parseFloat(getComputedStyle(copy).borderBottomWidth)
                  + parseFloat(getComputedStyle(row).borderBottomWidth) + 2 - bounds.bottom;
                if (over <= 0) break;
                limit -= over;
              }
              while (c.firstChild) c.removeChild(c.firstChild);
              if (rest) c.appendChild(rest);
              resume.push(c);
            });
            box.style.columnWidth = columns;
            this.done = { row: row, resume: resume };
          }
          // paged.js then completes the row with empty copies of the cells
          // after the cut (rebuildTableFromBreakToken): the cut ones are
          // there already. Marked only now: those copies would take the mark.
          beforeRenderResult() {
            var done = this.done;
            this.done = null;
            if (!done) return;
            var seen = {};
            Array.prototype.slice.call(done.row.cells).forEach(function(e) {
              var ref = e.getAttribute("data-ref");
              if (seen[ref]) e.remove();
              seen[ref] = true;
            });
            done.resume.forEach(function(c) { c.setAttribute("data-rhino-resume", ""); });
          }
        }
        class RhinoTableHeader extends Paged.Handler {
          renderNode(clone, node) {
            var el = clone.nodeType === 1 ? clone : clone.parentElement;
            var table = el && el.closest("table[data-split-from]");
            // Once per page: the first row (or piece of one) placed in the table.
            if (!table || table.hasAttribute("data-rhino-headless") || table.querySelector(":scope > thead")) return;
            if (table.querySelectorAll("tr").length > (clone.nodeName === "TBODY" ? 0 : 1)) return;
            var src = (node.nodeType === 1 ? node : node.parentElement).closest("table");
            var head = src && src.querySelector(":scope > thead");
            if (!head || src.getAttribute("data-ref") !== table.getAttribute("data-split-from")) return;
            // Its notes were printed with the header's first place.
            var copy = withoutNotes(head.cloneNode(true));
            copy.setAttribute("data-rhino-repeated", "");
            copy.removeAttribute("data-rhino-later");
            var group = table.querySelector(":scope > colgroup");
            table.insertBefore(copy, group ? group.nextSibling : table.firstChild);
            // The page opens on a whole row, or on the body of the table when
            // paged.js cut right after the header (which it keeps with what follows).
            var first = clone.nodeName === "TR" ? node : clone.nodeName === "TBODY" ? node.querySelector(":scope > tr") : null;
            var box = table.closest(".pagedjs_page_content");
            if (!first || !box || first.hasAttribute("data-rhino-tall")) return;
            var row = withoutNotes(first.cloneNode(true));
            if (clone.nodeName === "TR") clone.parentNode.insertBefore(row, clone); else clone.appendChild(row);
            // By height: a row that does not fit moves to the next CSS column of
            // the page box, to the right, and its own position says nothing.
            var top = copy.getBoundingClientRect();
            var over = top.bottom + row.getBoundingClientRect().height - box.getBoundingClientRect().bottom;
            row.remove();
            // Fits only without the header (and cannot break, RhinoTableFit):
            // this page goes without it.
            if (over > 0 && over <= top.height) {
              copy.remove();
              table.setAttribute("data-rhino-headless", "");
            }
          }
          onBreakToken(token, overflow) {
            this.token = overflow ? token : null;
          }
          // Rows that grew off the page once the overflow was removed: they go
          // to the next page too, from the first one. Never the page's first
          // row: it would come back to the same place every page.
          afterOverflowRemoved(removed, rendered) {
            var token = this.token, box = rendered.closest(".pagedjs_page_content");
            this.token = null;
            if (!token || !box) return;
            var bounds = box.getBoundingClientRect(), moved = null;
            // Not the row paged.js cut in (a row taller than a page): it
            // still has its bottom padding, which paged.js removes from a
            // split row only later, and may sit past the page for it.
            var at = token.node && (token.node.nodeType === 1 ? token.node : token.node.parentElement);
            var split = at && at.closest("td, th") ? at.closest("tr").getAttribute("data-ref") : null;
            var outside = function(tr) {
              if (split && tr.getAttribute("data-ref") === split) return false;
              var r = tr.getBoundingClientRect();
              return r.left >= bounds.right - 1 || r.bottom > bounds.bottom + 1;
            };
            for (;;) {
              var rows = Array.prototype.filter.call(rendered.querySelectorAll("tbody > tr"), outside);
              var first = rows[0];
              if (!first || !first.previousElementSibling) break;
              var src = this.chunker.source.querySelector('[data-ref="' + first.getAttribute("data-ref") + '"]');
              if (!src) break;
              // The row and all that follows it on the page; the table and its
              // ancestors keep what comes before.
              var rest = document.createRange();
              rest.setStartBefore(first);
              rest.setEndAfter(rendered.lastChild);
              var gone = rest.extractContents();
              dropNotes(rendered, gone);
              moved = src;
              // For the test bench: the reflow ran.
              src.setAttribute("data-rhino-reflowed", "");
            }
            if (!moved) return;
            token.node = moved;
            token.offset = 0;
          }
        }
        // paged.js 0.4.3 clones an inline element whole, then goes on at
        // the next node that is not blank (nodeAfter, up through the parents
        // when the element ends its own): the blanks between two inline
        // elements were lost wherever it walks the children of a block (the
        // page a paragraph or a cell resumes on, a div of inline elements),
        // and so were the spaces, line breaks and indents between the tokens
        // of a highlighted code block cut by a page. Put back as they were.
        var INLINE = /^(A|ABBR|ACRONYM|B|BDO|BIG|BUTTON|CITE|CODE|DFN|EM|I|IMG|INPUT|KBD|LABEL|MAP|OBJECT|Q|SAMP|SELECT|SMALL|SPAN|STRONG|SUB|SUP|TEXTAREA|TIME|TT|VAR)$/;
        // Once the blanks are back, paged.js finds the source of a cut in a
        // text node by the first text of the parent that contains it
        // (indexOfTextNode): a cut in a blank went back to the first blank
        // of the paragraph or of the code block, and the page started over.
        // Found instead by the nearest element before it, step for step.
        class RhinoSpace extends Paged.Handler {
          onBreakToken(token, overflow) {
            if (!token || !overflow || !this.root) return;
            var at = overflow.startContainer, text = null, offset = 0;
            if (at.nodeType === 3) { text = at; offset = overflow.startOffset; }
            else if (at.childNodes[overflow.startOffset] && at.childNodes[overflow.startOffset].nodeType === 3) text = at.childNodes[overflow.startOffset];
            if (!text) return;
            var steps = 0, prev = text.previousSibling;
            while (prev && !(prev.nodeType === 1 && prev.dataset.ref)) { steps++; prev = prev.previousSibling; }
            if (!prev) return;
            var src = this.root.querySelector('[data-ref="' + prev.dataset.ref + '"]');
            for (var k = 0; src && k <= steps; k++) src = src.nextSibling;
            if (!src || src.nodeType !== 3 || src.data !== text.data) return;
            token.node = src;
            token.offset = offset;
          }
          renderNode(clone, node, layout) {
            if (!this.root) this.root = node.getRootNode();
            if (clone.nodeType !== 1 || !INLINE.test(node.nodeName) || (node.style && node.style.display === "none")) return;
            var at = clone, box = layout && layout.element;
            // A note paged.js has just moved to the foot of the page, or
            // dropped as already there (its handler runs first): its call
            // took its place in the text, the blanks go after the call.
            if (clone.dataset.note === "footnote" && box && !box.contains(clone)) {
              var calls = box.querySelectorAll('[data-footnote-call="' + clone.dataset.ref + '"]');
              at = calls[calls.length - 1];
            }
            for (var n = node; n && at; n = n.parentNode, at = at.parentElement) {
              var sib = n.nextSibling, blanks = "";
              while (sib && (sib.nodeType === 8 || (sib.nodeType === 3 && !/[^\\t\\n\\r ]/.test(sib.data)))) {
                if (sib.nodeType === 3) blanks += sib.data;
                sib = sib.nextSibling;
              }
              if (sib) {
                if (blanks && at.parentNode) at.parentNode.insertBefore(document.createTextNode(blanks), at.nextSibling);
                return;
              }
              if (!n.parentNode || n.parentNode.nodeType !== 1 || !INLINE.test(n.parentNode.nodeName)) return;
            }
          }
        }
        // paged.js 0.4.3 (UndisplayedFilter) takes every element with a style
        // attribute for a hidden one, display set or not: a break-after: avoid
        // then skips it (a heading left at a page bottom above a diagram or a
        // colored callout), and a forced break on it is ignored. Elements the
        // browser does show were marked before paged.js read the body.
        class RhinoShown extends Paged.Handler {
          filter(content) {
            Array.prototype.forEach.call(content.querySelectorAll("[data-rhino-shown]"), function(e) {
              e.removeAttribute("data-undisplayed");
            });
          }
        }
        class RhinoCut extends Paged.Handler {
          onOverflow(overflow, rendered, bounds) {
            this.bounds = bounds;
            var fixed = backOff(overflow, bounds) || overflow;
            fixed = preCut(fixed) || fixed;
            var at = fixed && fixed.startContainer;
            this.cut = at && at.nodeType === 3 ? at : null;
            this.at = at ? (at.nodeType === 1 ? at : at.parentElement) : null;
            return fixed === overflow ? undefined : fixed;
          }
          onBreakToken(token, overflow) {
            this.token = overflow ? token : null;
          }
          afterOverflowRemoved(removed, rendered) {
            var text = this.cut, at = this.at, token = this.token, bounds = this.bounds;
            this.cut = this.at = this.token = null;
            hyphenAtCut(text, removed);
            // A word broken anywhere, with no hyphen of Chromium's at the line
            // end, may have no room for the one added at the cut (by paged.js
            // or above): it wraps onto a line past the page, with the letter
            // before it. The cut moves back a letter at a time.
            var lastOnPage = function() {
              var r = document.createRange();
              r.setStart(text, text.data.length - 1);
              r.setEnd(text, text.data.length);
              return Array.prototype.every.call(r.getClientRects(), function(b) {
                return b.left < bounds.right && b.bottom <= bounds.bottom + 1;
              });
            };
            if (text && token && bounds && text.parentNode && text.data.slice(-1) === "\\u2011" && token.node.nodeType === 3) {
              for (var i = 0; i < 4 && text.data.length > 2 && !lastOnPage(); i++) {
                if (token.node.data.charAt(token.offset - 1) !== text.data.charAt(text.data.length - 2)) break;
                text.data = text.data.slice(0, -2) + "\\u2011";
                token.offset--;
              }
            }
            // Cut right after line breaks (the paragraphs of a table cell are
            // lines ended by <br>), a block ends on an empty line once the rest
            // is taken away. That line, past the page, takes the last line of
            // text with it into the next CSS column, off the sheet. Only the
            // page's copy loses the breaks and blanks; the next page starts
            // after them.
            for (var e = at; e && e !== rendered && rendered.contains(e); e = e.parentElement) {
              while (e.lastChild && (e.lastChild.nodeName === "BR" || (e.lastChild.nodeType === 3 && !e.lastChild.data.trim()))) {
                e.removeChild(e.lastChild);
              }
            }
          }
        }
        // Page numbers of the contents, written as each page is done. An entry
        // is looked up once, on the page that holds its heading. The number is
        // the CSS page counter, as target-counter(…, page) read it: a theme's
        // own stylesheet may reset it.
        class RhinoTocPages extends Paged.Handler {
          constructor(chunker, polisher, caller) {
            super(chunker, polisher, caller);
            this.pending = new Map();
            this.counted = null;
            this.pageNumber = 0;
          }
          count(page) {
            // Blank pages come without this hook: walk up to the current one.
            for (var p = this.counted ? this.counted.nextElementSibling : page.parentElement.firstElementChild; p; p = p.nextElementSibling) {
              if (p.classList.contains("pagedjs_page")) {
                var s = getComputedStyle(p);
                var reset = /(?:^|\\s)page\\s+(-?\\d+)/.exec(s.counterReset), step = /(?:^|\\s)page\\s+(-?\\d+)/.exec(s.counterIncrement);
                if (reset) this.pageNumber = parseInt(reset[1]);
                if (step) this.pageNumber += parseInt(step[1]);
              }
              this.counted = p;
              if (p === page) break;
            }
          }
          afterPageLayout(page) {
            var pending = this.pending;
            this.count(page);
            Array.prototype.forEach.call(page.querySelectorAll(".toc li a[href^='#']"), function(a) {
              var id = a.getAttribute("href").slice(1);
              if (!pending.has(id)) pending.set(id, []);
              pending.get(id).push(a);
            });
            if (!pending.size) return;
            var n = String(this.pageNumber);
            Array.prototype.forEach.call(page.querySelectorAll("[id]"), function(e) {
              var links = pending.get(e.id);
              if (!links) return;
              links.forEach(function(a) { a.setAttribute("data-rh-page", n); });
              pending.delete(e.id);
            });
          }
        }
        Paged.registerHandlers(RhinoShown, RhinoSpace, RhinoTableFit, RhinoCut, RhinoTableHeader, RhinoTallRow, RhinoTocPages);`;
}

/** Limits of the page's own watch on paged.js, see the completion protocol below. */
const STALL_MS = 150000;
const LAYOUT_CAP_MS = 3600000;

/**
 * Build the <script> blocks that run paged.js and signal render completion.
 *
 * Completion protocol (read by pdf.ts):
 * - paged.js fires PagedConfig.after(flow) once pagination is done. We then wait
 *   for fonts + two paint frames so every page is fully laid out before capture,
 *   record window.__rhinoState = {status: "done", pages: N}, and set
 *   document.title = "PAGED_READY".
 * - A fallback only fires if paged.js never completes (hang/crash): no new
 *   page for STALL_MS, or LAYOUT_CAP_MS in all, for a layout that would add
 *   pages forever. It marks the state as "timeout" so the export side knows
 *   the PDF may be incomplete instead of silently truncating it.
 */
function buildHeadScripts(theme: PdfTheme, nonce: string, pagedJsUrl: string): string {
  // paged.js is a separate file (session.ts). If it cannot load, the page must
  // still say so, or the export waits for the fallback. A script's load
  // error does not bubble, but a capturing listener on window sees it; an
  // `onerror` attribute would be blocked by the CSP. Only our own tag counts,
  // recognised by the nonce: a note's script blocked by the CSP fires the same
  // event, and must stay as harmless as it was.
  const pagedJs = pagedJsUrl
    ? `  <script nonce="${nonce}" src="${escapeHtml(pagedJsUrl)}"></script>`
    : `  <script nonce="${nonce}">
    fail("paged.js not provided");
  </script>`;
  return `  <script nonce="${nonce}">
    window.__rhinoErrors = [];
    window.onerror = function(msg, src, line, col, err) {
      window.__rhinoErrors.push({msg: msg, src: src, line: line, err: String(err)});
    };
    function fail(msg) {
      window.__rhinoErrors.push({msg: msg});
      window.__rhinoState = { status: "error", pages: 0 };
      document.title = "PAGED_READY";
    }
    window.addEventListener("error", function(e) {
      var t = e.target;
      if (t && t.tagName === "SCRIPT" && t.nonce === "${nonce}") fail("paged.js failed to load: " + t.src);
    }, true);
    // Truncation guard. paged.js gives up on an element it can never place (an
    // SVG taller than the text box) and still reports the end of the layout,
    // with everything after it missing (in the DOM, clipped off the page).
    // Mark the deepest last shown element before paged.js reads the body (it
    // starts on this same event, its listener comes later), and check it made
    // it onto a page.
    function lastShown(el) {
      for (var c = el.lastElementChild; c; c = c.previousElementSibling) {
        // A box of its own, or there is nothing to find on a page afterwards.
        // Not a footnote: paged.js moves it to the foot of the page, where it
        // would say nothing of the text it was called from.
        if (c.tagName !== "SCRIPT" && c.tagName !== "STYLE" && !c.matches(".rh-fn, .rhino-footnote") && c.getClientRects().length > 0) return c;
      }
      return null;
    }
    document.addEventListener("readystatechange", function() {
      if (document.readyState !== "interactive") return;
      var el = document.body, next;
      while (el && el.tagName.toLowerCase() !== "svg" && (next = lastShown(el))) el = next;
      if (el && el !== document.body) el.setAttribute("data-rhino-last", "");
      // Styled in line but shown (see RhinoShown).
      Array.prototype.forEach.call(document.body.querySelectorAll("[style]"), function(e) {
        if (!e.style.display && getComputedStyle(e).display !== "none") e.setAttribute("data-rhino-shown", "");
      });
    });
    window.PagedConfig = {
      auto: true,
      // Handlers are read when the layout starts, after this; paged.js is
      // loaded by then (it calls this), and nothing runs if it never loads.
      before: function() {${buildHandlersScript()}
      },
      after: function(flow) {${buildOutlineScript()}${buildWatermarkScript(theme)}
        var pageCount = (flow && flow.total) || document.querySelectorAll(".pagedjs_page").length;
        // Present is not enough: what a page cannot hold flows into a CSS
        // column to its right, off the sheet, and is clipped from the PDF.
        var truncated = !Array.prototype.some.call(document.querySelectorAll(".pagedjs_pages [data-rhino-last]"), function(e) {
          var area = e.closest(".pagedjs_page_content");
          if (!area) return true;
          var r = e.getBoundingClientRect(), a = area.getBoundingClientRect();
          return r.left < a.right && r.right >= a.left;
        });
        if (truncated) window.__rhinoErrors.push({msg: "the layout stopped before the end of the document, an element taller than a page could not be placed"});
        var signalReady = function() {
          window.__rhinoState = { status: truncated ? "truncated" : "done", pages: pageCount };
          document.title = "PAGED_READY";
        };
        var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        fontsReady.then(function() {
          requestAnimationFrame(function() { requestAnimationFrame(signalReady); });
        });
      }
    };
    var layoutStart = Date.now(), progressAt = layoutStart, pagesSeen = 0;
    var watch = setInterval(function() {
      if (window.__rhinoState) return clearInterval(watch);
      var n = document.querySelectorAll(".pagedjs_page").length, now = Date.now();
      if (n !== pagesSeen) { pagesSeen = n; progressAt = now; }
      if (now - progressAt >= ${STALL_MS} || now - layoutStart >= ${LAYOUT_CAP_MS}) {
        clearInterval(watch);
        window.__rhinoErrors.push({msg: "paged.js timeout fallback triggered"});
        window.__rhinoState = { status: "timeout", pages: document.querySelectorAll(".pagedjs_page").length };
        document.title = "PAGED_READY";
      }
    }, 1000);
  </script>
${pagedJs}`;
}

/**
 * Revalidate the theme right before it is written into a stylesheet, whatever
 * its source: themes file, import, settings, modal edits or frontmatter. A
 * valid theme passes through unchanged.
 */
function validTheme(theme: PdfTheme): PdfTheme {
  const { theme: valid, reset } = sanitizeTheme(theme, createBlankTheme());
  if (reset.length > 0) {
    console.warn(`[Rhino PDF] Theme "${valid.name}": invalid values ignored:`, reset);
  }
  return valid;
}

/**
 * The export window's policy: no script but the plugin's own, and nothing
 * loaded from the network except images.
 *
 * Web images stay allowed on purpose: Obsidian has already fetched them while
 * rendering the note, so blocking them here would only drop them from the PDF.
 * Fonts are always inlined, and paged.js injects <style> elements. paged.js
 * itself is a file:// script carrying the nonce; it does not use eval(), so
 * 'unsafe-eval' is gone (1.3 handed it base64 to eval).
 */
function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'none'",
    "img-src file: data: https: http:",
    "font-src data:",
    "style-src 'unsafe-inline'",
    `script-src 'nonce-${nonce}'`,
  ].join("; ");
}

function randomNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Assemble the final HTML document from CSS, paged.js scripts and a body.
 *
 * `</` is rewritten to `<\/` in the stylesheet: that is the only sequence that
 * can end a <style> element early, and `\/` is a valid CSS escape for `/`, so
 * a legitimate value reads the same. This holds even if a future theme field
 * forgets its validation.
 *
 * The theme's own stylesheet (customCss, checked by css-guard.ts) goes last,
 * here rather than in buildCss(): buildMergedHtml() appends its rules after
 * buildCss(), and it must win over them too. Last, a stray token in it has
 * nothing left to swallow (one before @page stalls paged.js). An empty one
 * adds nothing, so a theme without it renders as before.
 */
function assembleDocument(css: string, theme: PdfTheme, body: string, pagedJsUrl: string): string {
  const custom = theme.customCss ? `\n/* --- Theme's custom CSS --- */\n${theme.customCss}\n` : "";
  const safeCss = (css + custom).replace(/<\//g, "<\\/");
  const nonce = randomNonce();
  return `<!DOCTYPE html>
<html lang="${escapeHtml(theme.language)}"${variantAttributes(theme)}>
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(nonce)}">
  <style>${safeCss}</style>
${buildHeadScripts(theme, nonce, pagedJsUrl)}
</head>
<body>
${body}
</body>
</html>`;
}

/**
 * Tiles of the theme editor's galleries: a fragment of a document laid out
 * under a theme, to compare the values of one field side by side. Not paged:
 * no paged.js, no script at all (the policy has no script-src; the editor
 * also shows it in a sandboxed iframe). What paged.js would have written is
 * in the fragment itself (data-item-num on numbered items) or drawn here (a
 * contents entry's page number, from data-page: RhinoTocPages needs paged.js).
 *
 * The variants select on <html>: a tile showing another value than the page
 * is its own document. Same stylesheet and body transforms as buildHtml(),
 * the theme's own sheet last.
 */
const TILE_CSS = `
/* --- Gallery tile --- */
html, body.rh-tile { margin: 0; }
body.rh-tile { padding: 4mm 5mm; overflow: hidden; }
body.rh-tile > :first-child, body.rh-tile > .toc > h2 { margin-top: 0; }
.toc li a[data-page]::after { content: attr(data-page); }
`;

export function buildTileHtml(
  rawTheme: PdfTheme,
  fragmentHtml: string,
  { fontFaceCss = "", numbered = true }: { fontFaceCss?: string; numbered?: boolean } = {}
): string {
  const theme = validTheme(rawTheme);
  let body = fragmentHtml;
  // Not a contents list: built apart in a document, its entries carry their numbers.
  if (theme.numberHeadings && numbered) body = extractHeadings(body, { numbered: true }).html;
  body = keepDatesWhole(normalizeCalloutColors(dropDiagramControls(applyBlocks(body))));
  const custom = theme.customCss ? `\n/* --- Theme's custom CSS --- */\n${theme.customCss}\n` : "";
  const css = (buildCss(theme, fontFaceCss) + TILE_CSS + custom).replace(/<\//g, "<\\/");
  const policy = "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'";
  return `<!DOCTYPE html>
<html lang="${escapeHtml(theme.language)}"${variantAttributes(theme)}>
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${policy}">
  <style>${css}</style>
</head>
<body class="rh-tile">
${body}
</body>
</html>`;
}

/** A piece of a property value: text, or a link to a note (its vault path). */
export interface PropertyPiece {
  text: string;
  path?: string;
}

/** A row of an appendix's property table: one value, or several. */
export interface PropertyRow {
  label: string;
  items: PropertyPiece[][];
}

/** A note added after the document (internalLinks: appendix). */
export interface AppendixNote {
  path: string;
  title: string;
  /** The name of its folder, printed above its title; "" at the vault's root. */
  group: string;
  bodyHtml: string;
  properties: PropertyRow[];
}

/** What the export of a note adds to buildHtml(): its path, its appendices. */
export interface NoteExtras {
  /** The note's vault path: a link to it from an appendix leads to its start. */
  path?: string;
  appendices?: AppendixNote[];
}

/**
 * Each appendix starts a page, the first one under the appendices' title
 * (a title followed by a forced break would get a page of its own). The
 * headings of an appendix never start a page: a theme breaking before every
 * heading 2 would give "Relations" a page in each. After the theme's rules,
 * as the table of contents' (paged.js applies the last one it reads).
 */
const APPENDIX_CSS = `
/* --- Appendices --- */
.rh-appendices { break-before: page; page-break-before: always; }
.rh-appendix:not([data-first]) { break-before: page; page-break-before: always; }
.rh-appendices h1, .rh-appendices h2, .rh-appendices h3 { break-before: avoid; page-break-before: avoid; }
`;

/** The id of the first element of a part, given one if it has none: where a link to the note leads. */
function firstAnchor(el: Element): string | undefined {
  const first = el.firstElementChild;
  if (!first) return undefined;
  if (!first.id) first.id = "rh-note-start";
  return first.id;
}

/** A property value's pieces: text, and links annotated as renderNoteHtml annotates the body's. */
function appendPieces(cell: HTMLElement, items: PropertyPiece[][]): void {
  items.forEach((pieces, i) => {
    if (i > 0) cell.append(", ");
    for (const piece of pieces) {
      if (!piece.path) {
        cell.append(piece.text);
        continue;
      }
      const a = cell.createEl("a", { cls: "internal-link", text: piece.text });
      a.setAttribute("href", "");
      a.setAttribute("data-rh-path", piece.path);
    }
  });
}

/**
 * The appendices, sorted by the caller: the title, then each note with its
 * folder's name, its title (the anchor its links lead to), its properties in
 * a kv block and its body. Built with the DOM: titles, folder names, keys and
 * values are the vault's text.
 */
function buildAppendices(notes: AppendixNote[], theme: PdfTheme): { html: string; headings: Heading[] } {
  const root = parseBody("");
  const holder = root.createDiv({ cls: "rh-appendices" });
  holder.createEl("h1", { cls: "rh-appendices-title", text: theme.appendixTitle }).id = "rh-appendices";
  const headings: Heading[] = [{ level: 2, text: theme.appendixTitle, id: "rh-appendices", num: "", always: true }];
  notes.forEach((note, i) => {
    const part = holder.createDiv({ cls: "rh-appendix" });
    if (i === 0) part.setAttribute("data-first", "");
    if (note.group) part.createEl("p", { cls: "rh-appendix-group", text: note.group });
    const id = `rh-appendix-${i}`;
    part.createEl("h2", { cls: "rh-appendix-title", text: note.title }).id = id;
    headings.push({ level: 3, text: note.title, id, num: "", always: true });
    if (note.properties.length > 0) {
      const block = part.createDiv({ cls: "rh-block rh-kv rh-appendix-props" });
      block.setAttribute("data-cols", "1");
      const tbody = block.createEl("table", { cls: "rh-block-table" }).createEl("tbody");
      for (const row of note.properties) {
        const tr = tbody.createEl("tr");
        tr.createEl("td", { cls: "rh-kv-label", text: row.label });
        appendPieces(tr.createEl("td", { cls: "rh-kv-text" }), row.items);
      }
    }
    const body = part.createDiv({ cls: "rh-appendix-body" });
    const html = theme.titleHeadingInBody ? note.bodyHtml : stripTitleHeading(note.bodyHtml, note.title);
    body.append(...Array.from(parseBody(html).childNodes));
  });
  return { html: root.innerHTML, headings };
}

/**
 * Build the complete HTML document for PDF generation.
 */
export function buildHtml(
  bodyHtml: string,
  title: string,
  rawTheme: PdfTheme,
  assets: RenderAssets,
  vars: DocVars,
  coverInfo: InfoRow[] = [],
  extra: NoteExtras = {}
): string {
  const theme = validTheme(rawTheme);
  const appendices = extra.appendices?.length ? extra.appendices : null;
  const css = buildCss(theme, assets.fontFaceCss) + (appendices ? APPENDIX_CSS : "");

  // Table of contents and numbering (anchor IDs and numbers written into the body)
  let toc = "";
  let processedBody = theme.showCover && !theme.titleHeadingInBody ? stripTitleHeading(bodyHtml, title) : bodyHtml;
  // The dropped heading carried the break before headings 1: the cover takes
  // it over, so the body still starts a page. Not on an empty marker left in
  // its place: next to another forced break (an h2 or h1 right after), paged.js
  // gives the marker a page of its own, blank. A table of contents already
  // starts its own page.
  const coverBreak = processedBody !== bodyHtml && theme.pageBreakBeforeH1 && !theme.showToc && !hasCoverPage(theme);
  let headings: Heading[] = [];
  if (theme.showToc || theme.numberHeadings) {
    const extracted = extractHeadings(processedBody, { numbered: theme.numberHeadings });
    processedBody = extracted.html;
    headings = extracted.headings;
  }
  // The appendices after the body: a link from an appendix to the note
  // leads to its start, a heading is looked for in the note it names only.
  const added = appendices ? buildAppendices(appendices, theme) : null;
  if (added) {
    // Not wrapped: a body in a div of its own after the table of contents
    // gets a blank page (the contents' break, then its first heading's).
    processedBody = `${processedBody}\n${added.html}`;
    headings = headings.concat(added.headings);
  }
  if (theme.showToc) toc = buildTocHtml(headings, theme);
  processedBody = keepDatesWhole(normalizeCalloutColors(applyUrlDisplay(applyFootnotes(dropDiagramControls(applyBlocks(processedBody)), theme.footnotes), theme.urlDisplay)));
  if (theme.imageCaptions === "below") processedBody = applyImageCaptions(processedBody);
  // Last: the blocks and captions above move elements, never links.
  processedBody = rewire(processedBody, (root) => {
    if (!added) return [{ el: root }];
    // The body holds the appendices: each of them is a part nested in it.
    const parts: LinkPart[] = [{ el: root, path: extra.path, anchor: firstAnchor(root) }];
    for (const [i, el] of Array.from(root.querySelectorAll(":scope > .rh-appendices > .rh-appendix")).entries()) {
      parts.push({ el, path: appendices?.[i]?.path, anchor: el.querySelector(":scope > .rh-appendix-title")?.id });
    }
    return parts;
  });

  const body = [
    ...coverAndRunning(theme, title, assets, vars, coverInfo, coverBreak),
    toc,
    processedBody,
    buildLegal(theme),
  ].join("\n  ");

  return assembleDocument(css, theme, body, assets.pagedJsUrl);
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * The text a heading's markdown displays: Obsidian's metadata cache gives a
 * heading as written (`**A** [[b|c]]`), the rendered h1 reads `A c`. Used for
 * the document title, which the cover, the running header and the PDF
 * properties print as plain text.
 *
 * Inline syntax only, and only when paired: `snake_case_name` and `2 * 3`
 * keep their characters. An underscore marks emphasis only at a word edge,
 * as in markdown itself.
 */
export function headingPlainText(md: string): string {
  return squash(
    md
      .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
      // Obsidian shows [[note#heading]] as "note > heading".
      .replace(/\[\[([^\]]*)\]\]/g, (_m, target: string) => target.replace(/#/g, " > "))
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/(\*\*|~~|==)(?=\S)(.+?)(?<=\S)\1/g, "$2")
      .replace(/(?<![\p{L}\p{N}])__(?=\S)(.+?)(?<=\S)__(?![\p{L}\p{N}])/gu, "$1")
      .replace(/\*(?=\S)(.+?)(?<=\S)\*/g, "$1")
      .replace(/(?<![\p{L}\p{N}])_(?=\S)(.+?)(?<=\S)_(?![\p{L}\p{N}])/gu, "$1")
  );
}

/**
 * D1: with a cover, the note's title would print twice, on the cover and as
 * the first heading 1 of the body. Drop that heading when it repeats the
 * title; a heading 1 that says something else (a frontmatter `title` set
 * apart from it) stays.
 *
 * Returns the body untouched when there is nothing to drop.
 */
export function stripTitleHeading(bodyHtml: string, title: string): string {
  const body = parseBody(bodyHtml);
  const h1 = body.querySelector("h1");
  if (!h1) return bodyHtml;
  const wanted = new Set([squash(title), headingPlainText(title)]);
  const shown = [squash(h1.textContent ?? ""), squash(h1.getAttribute("data-heading") ?? "")];
  if (!shown.some((t) => t && wanted.has(t))) return bodyHtml;
  h1.remove();
  return body.innerHTML;
}

/**
 * Per-section page-break settings, resolved from each note's own frontmatter.
 */
export interface MergedSection {
  title: string;
  bodyHtml: string;
  pageBreaks?: { h1: boolean; h2: boolean; h3: boolean };
  /** Its vault path: a link to it from another merged note leads here. */
  path?: string;
  /** The note's language and hyphenation, when they may differ from the batch theme's. */
  language?: string;
  hyphenation?: string;
}

/**
 * A merged document has a single stylesheet, so the theme's global
 * `h2 { break-before: page }` cannot vary per note. Emit one scoped rule per
 * section instead. The section's own title is excluded: it already starts a
 * page, and breaking before it would leave a blank one.
 */
/**
 * A merged note's own language and hyphenation, on its section: hyphenation
 * follows the nearest lang attribute, and print.css's hyphens rule is
 * inherited from the nearest element carrying the variant.
 */
function sectionLanguage(s: MergedSection): string {
  const lang = s.language && isLangTag(s.language) ? ` lang="${s.language.trim()}"` : "";
  const hyphens = s.hyphenation === "auto" || s.hyphenation === "off" ? ` data-rh-hyphens="${s.hyphenation}"` : "";
  return lang + hyphens;
}

function buildSectionPageBreakCss(sections: MergedSection[]): string {
  const rules: string[] = [];
  sections.forEach((s, i) => {
    if (!s.pageBreaks) return;
    const scope = `.merged-section[data-sec="${i}"]`;
    const decl = "{ break-before: page; page-break-before: always; }";
    if (s.pageBreaks.h1) rules.push(`${scope} h1 ${decl}`);
    if (s.pageBreaks.h2) rules.push(`${scope} h2:not(.merged-section-title) ${decl}`);
    if (s.pageBreaks.h3) rules.push(`${scope} h3 ${decl}`);
  });
  if (rules.length === 0) return "";
  return `\n/* --- Per-note page breaks --- */\n${rules.join("\n")}\n`;
}

/**
 * Build a merged HTML document containing multiple notes, each starting on a new page.
 */
export function buildMergedHtml(
  sections: MergedSection[],
  mergedTitle: string,
  rawTheme: PdfTheme,
  assets: RenderAssets,
  vars: DocVars
): string {
  const theme = validTheme(rawTheme);
  // Neutralize the global break rules; each section carries its own below.
  const cssTheme: PdfTheme = {
    ...theme,
    pageBreakBeforeH1: false,
    pageBreakBeforeH2: false,
    pageBreakBeforeH3: false,
  };
  // Each note starts a page. This must be a stylesheet rule: paged.js ignores
  // inline styles.
  const css =
    buildCss(cssTheme, assets.fontFaceCss) +
    "\n.merged-section + .merged-section { break-before: page; }\n" +
    buildSectionPageBreakCss(sections);

  // Build sections with page breaks between each note
  // Extract all H2/H3 headings from each section for a full TOC
  let globalCounter = 0;
  let headingCounter = 0;
  const allHeadings: Heading[] = [];
  const processedSections = sections.map((s, i) => {
    const sectionId = `merged-${globalCounter++}`;
    // Notes are numbered 1., 2.; their own headings 1.1, 1.1.1 under them.
    const num = theme.numberHeadings ? `${i + 1}. ` : "";
    // Section title as H2 in TOC
    allHeadings.push({ level: 2, text: s.title, id: sectionId, num });

    // D1: the section title already prints the note's title. The note's own
    // heading 1 repeating it goes, break included: the section starts a page.
    let sectionBody = theme.titleHeadingInBody ? s.bodyHtml : stripTitleHeading(s.bodyHtml, s.title);
    // Extract sub-headings (H2/H3) from the section body
    if (theme.showToc || theme.numberHeadings) {
      const extracted = extractHeadings(sectionBody, {
        counterStart: headingCounter,
        numbered: theme.numberHeadings,
        prefix: `${i + 1}.`,
      });
      headingCounter = extracted.counterEnd;
      sectionBody = extracted.html;
      for (const h of extracted.headings) {
        // Bump everything to H3 since section title is already H2
        allHeadings.push({ ...h, level: 3 });
      }
    }

    return `<div class="merged-section" data-sec="${i}"${sectionLanguage(s)}>
      <h2 id="${sectionId}" class="merged-section-title">${numberSpan(num)}${escapeHtml(s.title)}</h2>
      ${sectionBody}
    </div>`;
  }).join("\n");
  let sectionsHtml = keepDatesWhole(normalizeCalloutColors(applyUrlDisplay(applyFootnotes(dropDiagramControls(applyBlocks(processedSections)), theme.footnotes), theme.urlDisplay)));
  if (theme.imageCaptions === "below") sectionsHtml = applyImageCaptions(sectionsHtml);
  // A link to another merged note leads to its section.
  sectionsHtml = rewire(sectionsHtml, (root) =>
    Array.from(root.querySelectorAll(":scope > .merged-section")).map((el, i) => ({
      el,
      path: sections[i]?.path,
      anchor: el.querySelector(":scope > .merged-section-title")?.id,
    }))
  );

  // Table of contents for merged document
  let toc = "";
  if (theme.showToc) {
    toc = buildTocHtml(allHeadings, theme);
  }

  const body = [
    ...coverAndRunning(theme, mergedTitle, assets, vars),
    toc,
    sectionsHtml,
    buildLegal(theme),
  ].join("\n  ");

  return assembleDocument(css, theme, body, assets.pagedJsUrl);
}

export interface Heading {
  level: number;
  text: string;
  id: string;
  /** Number label with its trailing space ("1. ", "1.2 "), or "". */
  num: string;
  /** Listed whatever the depth: the appendices. */
  always?: boolean;
}

function numberSpan(num: string): string {
  return num ? `<span class="rhino-heading-num">${num}</span>` : "";
}

/**
 * Extract H2/H3 headings from body HTML and add IDs for TOC linking.
 * Returns the modified HTML and the list of headings.
 *
 * With `numbered`, the number is written into the heading itself. CSS counters
 * cannot do it: paged.js splits the body into one box per page, and a counter
 * reset on `body` restarts on every page (1., 0.1, 1., 0.1), while also
 * overriding the `pages` counter paged.js sets up (footer "2 / 0").
 */
function extractHeadings(
  bodyHtml: string,
  opts: { counterStart?: number; numbered?: boolean; prefix?: string } = {}
): {
  html: string;
  headings: Heading[];
  counterEnd: number;
} {
  const headings: Heading[] = [];
  let counter = opts.counterStart ?? 0;
  let h2 = 0;
  let h3 = 0;
  const root = parseBody(bodyHtml);
  for (const h of Array.from(root.querySelectorAll("h2, h3"))) {
    const level = h.tagName === "H2" ? 2 : 3;
    // Without its footnote calls: "Context[1]" in the contents otherwise.
    const bare = h.cloneNode(true) as Element;
    for (const call of Array.from(bare.querySelectorAll("sup.footnote-ref"))) call.remove();
    const text = (bare.textContent ?? "").replace(/\u00a0/g, " ").trim();
    // Reuse an existing id if the heading already has one (avoids a duplicate id
    // attribute, which would break the TOC anchor and its page number).
    const id = h.getAttribute("id") || `toc-${counter++}`;
    h.setAttribute("id", id);
    let num = "";
    if (opts.numbered) {
      const prefix = opts.prefix ?? "";
      if (level === 2) {
        h2++;
        h3 = 0;
        num = prefix ? `${prefix}${h2} ` : `${h2}. `;
      } else {
        h3++;
        num = `${prefix}${h2}.${h3} `;
      }
      h.createSpan({ cls: "rhino-heading-num", text: num, prepend: true });
    }
    headings.push({ level, text, id, num });
  }
  return { html: root.innerHTML, headings, counterEnd: counter };
}

/**
 * Build a table of contents HTML block from headings, down to the theme's
 * depth: the list only, the headings keep their ids and numbers. With dot
 * leaders, the text and an empty filler before the page number (a::after)
 * are flex items of the link.
 */
export function buildTocHtml(allHeadings: Heading[], theme: PdfTheme): string {
  const headings = allHeadings.filter((h) => h.always || theme.tocDepth === "h3" || h.level === 2);
  if (headings.length === 0) return "";
  const leaders = theme.tocStyle === "leaders";
  const items = headings.map((h) => {
    const cls = h.level === 3 ? ' class="toc-h3"' : "";
    const text = leaders ? `<span class="toc-text">${escapeHtml(h.text)}</span><span class="toc-leader"></span>` : escapeHtml(h.text);
    return `<li${cls}><a href="#${h.id}">${numberSpan(h.num)}${text}</a></li>`;
  }).join("\n      ");
  return `
    <div class="toc">
      <h2>${escapeHtml(theme.tocTitle || "Table of Contents")}</h2>
      <ul>
      ${items}
      </ul>
    </div>`;
}

/**
 * Resolve relative/internal image paths in rendered HTML to absolute file:// URLs.
 * This is needed because the HTML is loaded from a temp file outside the vault.
 */
export function resolveImagePaths(html: string, vaultBasePath: string): string {
  const root = parseBody(html);
  for (const img of Array.from(root.querySelectorAll("img[src]"))) {
    const resolved = resolveImageSrc(img.getAttribute("src") ?? "", vaultBasePath);
    if (resolved !== null) img.setAttribute("src", resolved);
  }
  return root.innerHTML;
}

/** The file:// URL for one image source, or null to leave it as is. */
function resolveImageSrc(src: string, vaultBasePath: string): string | null {
  // Skip data URIs and absolute URLs
  if (src === "" || src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://") || src.startsWith("file://")) {
    return null;
  }

  // Strip Obsidian's app:// protocol
  if (src.startsWith("app://")) {
    // app://local/<absolute-path> or app://obsidian.md/<absolute-path>
    const appMatch = src.match(/^app:\/\/[^/]+(\/.+)$/);
    // Already percent-encoded, as a file:// URL needs to be: decoding it
    // would turn a "#" in a file name into a URL fragment.
    if (appMatch) return `file://${appMatch[1]}`;
  }

  // Relative path — resolve from vault root
  // Decode percent-encoded characters. A raw "%" (src="100%.png" written in
  // HTML) is not an escape: keep the path as is rather than fail the export.
  let resolvedPath = src;
  try {
    resolvedPath = decodeURIComponent(resolvedPath);
  } catch {
    // malformed escape: the path is literal
  }
  // Remove leading ./
  if (resolvedPath.startsWith("./")) {
    resolvedPath = resolvedPath.substring(2);
  }
  const absolutePath = vaultBasePath + "/" + resolvedPath;
  return `file://${encodeURI(absolutePath).replace(/#/g, "%23")}`;
}

/**
 * Build JS snippet that injects watermark divs into each paged.js page.
 * Returns empty string if no watermark is configured.
 */
/**
 * Build JS snippet that collects heading positions for PDF bookmarks.
 * Stores [{title, level, page}] in window.__rhinoOutline.
 */
function buildOutlineScript(): string {
  return `
        window.__rhinoOutline = [];
        // Without the footnote calls of the list at the end ("Context[1]").
        var headingText = function(h) {
          var bare = h.cloneNode(true);
          Array.prototype.forEach.call(bare.querySelectorAll(".footnote-ref"), function(e) { e.remove(); });
          return bare.textContent || "";
        };
        var headings = document.querySelectorAll("h1, h2, h3, .cover-title");
        for (var i = 0; i < headings.length; i++) {
          var h = headings[i];
          // An appendix is bookmarked by its title, as in the contents: its
          // own headings ("Relations" in each) would sit beside the titles.
          if (h.closest(".rh-appendix-body")) continue;
          var page = h.closest(".pagedjs_page");
          if (page) {
            var pageNum = parseInt(page.getAttribute("data-page-number") || "0");
            window.__rhinoOutline.push({
              title: headingText(h),
              level: h.classList.contains("cover-title") ? 1 : parseInt(h.tagName[1]),
              page: pageNum
            });
          }
        }`;
}

function buildWatermarkScript(theme: PdfTheme): string {
  if (!theme.watermarkText) return "";
  // JSON.stringify escapes quotes, backslashes and line breaks (a multi-line
  // YAML watermark used to be a syntax error that hung the export). `<` is
  // escaped too: "</script>" in the text would otherwise end the inline script.
  const text = JSON.stringify(theme.watermarkText).replace(/</g, "\\u003c");
  return `
        var boxes = document.querySelectorAll(".pagedjs_pagebox");
        for (var i = 0; i < boxes.length; i++) {
          boxes[i].style.position = "relative";
          var wm = document.createElement("div");
          wm.className = "rhino-watermark";
          wm.textContent = ${text};
          boxes[i].appendChild(wm);
        }`;
}

/**
 * Safely stringify an unknown frontmatter value: primitives as-is, arrays joined,
 * objects/dates ignored (they have no meaningful inline representation).
 */
export function frontmatterToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(frontmatterToString).filter((s) => s !== "").join(", ");
  return "";
}

/**
 * Turn a frontmatter key into a human label (e.g. "case_id" -> "Case id").
 */
function prettifyKey(key: string): string {
  const s = key.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Build cover info-block rows from selected frontmatter keys (order preserved).
 * Keys whose value stringifies to empty are skipped.
 */
export function coverInfoRows(
  frontmatter: Record<string, unknown> | undefined | null,
  keys: string[]
): InfoRow[] {
  const fm = frontmatter ?? {};
  const rows: InfoRow[] = [];
  for (const key of keys) {
    const value = frontmatterToString(fm[key]);
    if (value !== "") rows.push({ label: prettifyKey(key), value });
  }
  return rows;
}

function fmValue(vars: DocVars, key: string): string {
  return frontmatterToString(vars.frontmatter[key]);
}

/**
 * Replace placeholders in header/footer/classification text:
 * {title} {filename} {author} {date} {time} and {fm.KEY} for any frontmatter key.
 */
/**
 * One pass with a replacer function: a value is inserted literally. Chained
 * `.replace(re, string)` calls read `$&` or `$'` in a title as replacement
 * patterns, and re-expanded a `{author}` that came from the title itself.
 */
function resolveTextVariables(text: string, vars: DocVars): string {
  const now = new Date();
  return text.replace(
    /\{(title|filename|author|date|time|fm\.([a-zA-Z0-9_-]+))\}/gi,
    (_m, name: string, fmKey: string | undefined) => {
      if (fmKey !== undefined) return fmValue(vars, fmKey);
      switch (name.toLowerCase()) {
        case "title": return vars.title;
        case "filename": return vars.filename;
        case "author": return fmValue(vars, "author");
        case "date": return now.toLocaleDateString();
        default: return now.toLocaleTimeString();
      }
    }
  );
}

/**
 * Build a DocVars context from a title, filename and raw frontmatter object.
 */
export function makeDocVars(
  title: string,
  filename: string,
  frontmatter: Record<string, unknown> | undefined | null
): DocVars {
  return { title, filename, frontmatter: frontmatter ?? {} };
}

/**
 * Derive PDF document metadata from the title and the note frontmatter.
 * Reads `author`, `subject`, and `keywords`/`tags` when present.
 */
export function makePdfMetadata(
  title: string,
  frontmatter: Record<string, unknown> | undefined | null
): PdfMetadata {
  const fm = frontmatter ?? {};
  const meta: PdfMetadata = { title };

  const author = frontmatterToString(fm.author);
  if (author) meta.author = author;
  const subject = frontmatterToString(fm.subject);
  if (subject) meta.subject = subject;

  const kw = fm.keywords ?? fm.tags;
  if (Array.isArray(kw)) {
    meta.keywords = kw.map(frontmatterToString).filter((s) => s !== "");
  } else if (typeof kw === "string" && kw.trim()) {
    meta.keywords = kw.split(",").map((s) => s.trim()).filter(Boolean);
  }

  return meta;
}

/** First `# heading` outside the frontmatter and fenced code blocks. */
export function firstH1(mdContent: string): string | null {
  const lines = mdContent.split("\n");
  let i = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((l, j) => j > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end > 0) i = end + 1;
  }
  let fence: string | null = null;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
    if (marker) {
      if (fence === null) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      continue;
    }
    if (fence === null && /^#\s+\S/.test(line)) return line.replace(/^#\s+/, "").replace(/\s+#+\s*$/, "").trim();
  }
  return null;
}

/**
 * Replace standalone `<!-- pagebreak -->` lines in raw markdown with a page-break
 * element that survives MarkdownRenderer and is honored by the print CSS.
 * A line inside a fenced code block is left alone: it is shown, not obeyed
 * (until 1.6 it printed as `<div class="rhino-pagebreak"></div>`).
 */
export function applyPageBreaks(md: string): string {
  let fence: string | null = null;
  return md
    .split("\n")
    .map((line) => {
      const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
      if (marker) {
        if (fence === null) fence = marker;
        else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null;
        return line;
      }
      // `m`: `$` also matches before the `\r` of a CRLF note, which is kept.
      return fence === null
        ? line.replace(/^[ \t]*<!--\s*pagebreak\s*-->[ \t]*$/im, '<div class="rhino-pagebreak"></div>')
        : line;
    })
    .join("\n");
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
