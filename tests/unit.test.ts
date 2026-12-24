// npm test: theme validation, HTML/CSS injection (C5, C6), watermark (C8),
// template variables (C11), image paths (C12, L12), title scan (L1), CSP,
// heading numbering (C2). Pure Node, no browser: every check prints PASS/FAIL
// and the process exits 1 on any failure.
//
// The rendering bugs (long callouts, pagination, page totals) need paged.js in
// a real browser: see tests/render/.
import "./dom-setup.mjs";
import { buildHtml, buildMergedHtml, makeDocVars, NO_ASSETS, resolveImagePaths, firstH1, applyPageBreaks, stripTitleHeading, headingPlainText, STYLED_CALLOUTS, isCalloutColor } from "../src/render";
import { validateDocConfig, resolveTheme, resolveBaseTheme, sanitizeTheme, isFontStack, isLangTag } from "../src/frontmatter";
import { customCssProblem } from "../src/css-guard";
import { BUILTIN_THEMES, createBlankTheme } from "../src/themes";
import type { PdfTheme } from "../src/types";
import { fieldDef, THEME_KEYS } from "../src/schema";
import PRINT_CSS from "../src/print.css";
import { pagedJsUrl, removeSessionDir, sessionFile } from "../src/session";
import { fitSvg, fitSvgs } from "../src/fit-svg";
import { ExportCancelled, isCancelled, progressLabel, raceCancel, waitForLayout, type PagedState } from "../src/layout";
import { waitForQuiet } from "../src/settle";
import { shapeBlocks, severityLevel } from "../src/blocks";
import { offValue } from "./off-values";
import { buildTile, galleries, hasGallery, hasSample } from "../src/tiles";
import { applyThemeStyle, applyThemeStyleScript, canPaint, changeEffect, paintStyle, themeStyle } from "../src/theme-style";
import { groupOf, parsePick, pickRuleOf, pickScript, pickTarget, PICK_PREFIX, PICK_RULES, type Pick } from "../src/pick";
import { EDITOR_GROUPS } from "../src/schema";
import { MERGE_MS, ThemeDraft } from "../src/theme-draft";
import { contrast, generatePalette, imageColors, isGrey, PALETTE_KEYS, parseHex, type Palette } from "../src/palette";
import { applyPatchInPlace, noteBlock, noteKeys, noteTheme, setByNote, themePatch } from "../src/doc-session";
import { storedTheme } from "../src/schema";
import { MAX_FILE_BYTES, PACKAGE_FOLDER, PACKAGE_KEY, packTheme, planImport, themeFiles, unpackFiles } from "../src/theme-package";
import { DEFAULT_FILE_NAME, expandFileName, fileNamePart, hasFolder, uniqueFileName } from "../src/file-name";
import { compressImages, compressibleSources, flatShare, hasTransparency, PHOTO_FLAT_SHARE, IMAGE_PRESETS, isCompressibleFile, outputType, pageBoxPx, replaceImageSrc, sourceKind, targetSize } from "../src/image-compress";
import { JSDOM } from "jsdom";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { fileURLToPath } from "url";

// The renderer warns about every poisoned value it resets: expected here, and
// hundreds of lines of noise.
console.warn = () => {};

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
};
const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x
  );

const PAYLOAD = "x</style><script>window.__pwn='pwned'</script><style>";
const vars = makeDocVars("T", "f", {});
const body = "<p>contenu confidentiel</p>";
const styleEnds = (html: string) => (html.match(/<\/style/gi) ?? []).length;
// Outside the <style> element (raw text up to the first `</style`), the only
// <script> tags must be the plugin's own two. Escaped text (&lt;script, \u003c)
// does not count: it never becomes an element.
const scriptTags = (html: string) => {
  const open = html.indexOf("<style>");
  const close = html.search(/<\/style/i);
  const outside = html.slice(0, open) + html.slice(close);
  return (outside.match(/<script/gi) ?? []).length;
};
const pwned = (html: string) => scriptTags(html) !== 2;
const safe = (html: string) => styleEnds(html) === 1 && !pwned(html);

// 1. Idempotence: valid themes come back unchanged.
for (const t of [...BUILTIN_THEMES, createBlankTheme()]) {
  const { theme, reset } = sanitizeTheme(t, createBlankTheme());
  check(`idempotent: ${t.name}`, stable(theme) === stable(t) && reset.length === 0, stable(reset));
}
const custom: PdfTheme = {
  ...createBlankTheme(),
  bodyFont: `"Segoe UI", -apple-system, BlinkMacSystemFont, 'Inter', ui-sans-serif, sans-serif`,
  margins: { top: "1in", right: "15.5mm", bottom: "0", left: "2cm" },
  primaryColor: "rgb(10 20 30 / 50%)",
  coverInfoFields: ["author", "date"],
  customFonts: [{ family: "Marianne", path: "fonts/M.woff2", weight: "100 900", style: "italic" }],
  watermarkText: "BROUILLON",
  watermarkOpacity: 0.2,
};
check("idempotent: realistic custom theme", stable(sanitizeTheme(custom, createBlankTheme()).theme) === stable(custom));

// 2. Font stacks.
for (const ok of ["Georgia, serif", "'Inter', sans-serif", `"IBM Plex Sans", system-ui`, "ديوان ثلث, serif", "-apple-system"]) {
  check(`font accepted: ${ok}`, isFontStack(ok));
}
for (const bad of [PAYLOAD, "Inter; color: red", "a\\3c /style", "Inter /* x", "url(x)", `"Inter`, "Inter, ", "x<y"]) {
  check(`font rejected: ${JSON.stringify(bad)}`, !isFontStack(bad));
}

// 3. The payload in every theme key, through every entry point.
const blank = createBlankTheme();
const poisoned: { label: string; raw: Record<string, unknown> }[] = [];
for (const key of Object.keys(blank)) {
  if (key === "margins" || key === "customFonts" || key === "coverInfoFields") continue;
  poisoned.push({ label: key, raw: { [key]: PAYLOAD } });
}
for (const side of ["top", "right", "bottom", "left"]) {
  poisoned.push({ label: `margins.${side}`, raw: { margins: { [side]: PAYLOAD } } });
}
for (const field of ["family", "path", "weight", "style"]) {
  poisoned.push({
    label: `customFonts.${field}`,
    raw: { customFonts: [{ family: "F", path: "f.woff2", weight: "400", style: "normal", [field]: PAYLOAD }] },
  });
}
poisoned.push({ label: "coverInfoFields", raw: { coverInfoFields: [PAYLOAD] } });

const base = { ...createBlankTheme(), showToc: true, showCover: true, watermarkText: "W", classificationText: "C" };
const sections = [{ title: "A", bodyHtml: body }, { title: "B", bodyHtml: body }];
// Once per cover template: band and minimal have markup of their own.
for (const tpl of ["classic", "band", "minimal"] as const)
for (const { label: key, raw: rawKey } of poisoned) {
  const label = `${key} (${tpl} cover)`;
  const raw = { coverTemplate: tpl, coverEyebrow: "{title}", coverHeader: "{fm.x}", coverFooter: "{author}", ...rawKey };
  // Raw object handed to the renderer, as from a hand-edited themes file in memory.
  const direct = { ...base, ...raw, margins: { ...base.margins, ...((raw.margins as object) ?? {}) } } as PdfTheme;
  // Import / load path.
  const imported = sanitizeTheme({ ...base, ...raw }, createBlankTheme()).theme;
  // Frontmatter path.
  const fromNote = resolveTheme(base, validateDocConfig(raw));
  const outputs: [string, string][] = [
    ["direct", buildHtml(body, "T", direct, NO_ASSETS, vars, [{ label: "L", value: "V" }])],
    ["merged", buildMergedHtml(sections, "M", direct, NO_ASSETS, vars)],
    ["import", buildHtml(body, "T", imported, NO_ASSETS, vars)],
    ["frontmatter", buildHtml(body, "T", fromNote, NO_ASSETS, vars)],
  ];
  const bad = outputs.filter(([, html]) => !safe(html)).map(([n, html]) => `${n}(</style x${styleEnds(html)}, <script x${scriptTags(html)})`);
  check(`payload in ${label}`, bad.length === 0, bad.join(" "));
}

// 3a. The payload through the cover's own inputs, checked to land in the
// band and minimal markup (escaped), not only to leave the document safe.
for (const tpl of ["band", "minimal"] as const) {
  const t = { ...base, coverTemplate: tpl, coverEyebrow: "{title}", coverHeader: "{fm.x}", coverFooter: "{fm.x}" } as PdfTheme;
  const fmVars = makeDocVars(PAYLOAD, "f", { x: PAYLOAD });
  const html = buildHtml(body, PAYLOAD, t, NO_ASSETS, fmVars, [{ label: PAYLOAD, value: PAYLOAD }]);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const landed = [".cover-eyebrow", ".cover-title", ".cover-header", ".cover-foot", ".cover-meta-label", ".cover-meta-value"]
    .every((sel) => doc.querySelector(sel)?.textContent === PAYLOAD);
  check(`cover payload (${tpl}): safe, and lands escaped in every cover slot`, safe(html) && landed, `safe=${safe(html)} landed=${landed}`);
}

// 3a'. A multi-line cover header (YAML `|`) survives the frontmatter validator
// and renders one line per line.
{
  const cfg = validateDocConfig({ coverHeader: "République\nDirection" });
  const t = resolveTheme({ ...base, coverTemplate: "band" } as PdfTheme, cfg);
  const html = buildHtml(body, "T", t, NO_ASSETS, vars);
  const header = new DOMParser().parseFromString(html, "text/html").querySelector(".cover-header")?.textContent;
  check("cover header: line breaks kept from frontmatter to markup", t.coverHeader === "République\nDirection" && header === "République\nDirection", JSON.stringify(header));
}

// 3b. CSS-level injection without `</`: the guard never sees it, only the
// validator can stop it. Text fields legitimately land (escaped) in the body,
// so only the stylesheet is inspected.
const CSS_PAYLOAD = "red;}@import url(http://127.0.0.1:9/MARK);body{color:red";
const styleBlock = (html: string) => html.slice(html.indexOf("<style>"), html.search(/<\/style/i));
for (const { label, raw: p } of poisoned) {
  const raw = JSON.parse(JSON.stringify(p).split(JSON.stringify(PAYLOAD).slice(1, -1)).join(CSS_PAYLOAD)) as Record<string, unknown>;
  const direct = { ...base, ...raw, margins: { ...base.margins, ...((raw.margins as object) ?? {}) } } as PdfTheme;
  const outputs: [string, string][] = [
    ["direct", buildHtml(body, "T", direct, NO_ASSETS, vars, [{ label: "L", value: "V" }])],
    ["merged", buildMergedHtml(sections, "M", direct, NO_ASSETS, vars)],
    ["import", buildHtml(body, "T", sanitizeTheme({ ...base, ...raw }, createBlankTheme()).theme, NO_ASSETS, vars)],
    ["frontmatter", buildHtml(body, "T", resolveTheme(base, validateDocConfig(raw)), NO_ASSETS, vars)],
  ];
  const bad = outputs.filter(([, html]) => styleBlock(html).includes("MARK")).map(([n]) => n);
  check(`css payload in ${label}`, bad.length === 0, bad.join(" "));
}

// 1b. Idempotence with every field away from its default, so a field missing
// from the validator shows up as a reset instead of passing by coincidence.
const blankT = createBlankTheme();
const everyField: PdfTheme = {
  id: "custom-1", name: "Everything", primaryColor: "#123456", accentColor: "teal", logoPath: "a/logo.png",
  showCover: !blankT.showCover, showToc: !blankT.showToc, tocTitle: "Sommaire", subtitle: "Sous-titre",
  coverInfoFields: ["author"], showHeaderLogo: !blankT.showHeaderLogo, headerLogoHeight: "9mm", headerText: "{title}",
  showPagination: !blankT.showPagination, paginationFormat: "Page {page}", footerText: "pied", urlDisplay: "footnote", footnotes: "page",
  numberHeadings: !blankT.numberHeadings, showLegal: !blankT.showLegal, legalTitle: "Légal", legalText: "texte",
  bodyFont: "Georgia, serif", codeFont: "Menlo, monospace", bodyFontSize: "12pt", language: "fr-CH", hyphenation: "auto",
  customFonts: [{ family: "Marianne", path: "f/M.woff2", weight: "700", style: "italic" }],
  pageSize: "Letter", orientation: "landscape", margins: { top: "1mm", right: "2mm", bottom: "3mm", left: "4mm" },
  pageBreakBeforeH1: !blankT.pageBreakBeforeH1, pageBreakBeforeH2: !blankT.pageBreakBeforeH2,
  pageBreakBeforeH3: !blankT.pageBreakBeforeH3, includeMetadata: !blankT.includeMetadata, imageCompression: "screen",
  classificationText: "DR", classificationColor: "#ff0000", watermarkText: "COPIE", watermarkColor: "#00ff00",
  watermarkOpacity: 0.5, watermarkFontSize: "40pt", watermarkRotation: 30,
  titleHeadingInBody: true, bareFirstPage: true,
  headerLeft: "{title}", headerCenter: "{classification}", headerRight: "{logo}", footerLeft: "{section}", footerCenter: "x",
  footerRight: "{page} / {pages}", sectionLevel: "h3", runningFontSize: "7pt", runningColor: "#777777", runningCase: "uppercase",
  runningLetterSpacing: "0.1em", headerRule: true, footerRule: true,
  coverTemplate: "band", coverEyebrow: "Opération", coverHeader: "A\nB", coverFooter: "Diffusion", coverBackground: "#f4eadd",
  coverImagePath: "img/c.jpg",
  listNumberStyle: "circled", bulletStyle: "dash", tableStyle: "boxed", tableHeader: "rule", tableHeaderCase: "uppercase",
  quoteStyle: "plain", calloutStyle: "bordered", codeStyle: "light", ruleStyle: "dots", tocDepth: "h2", tocStyle: "leaders", imageCaptions: "below",
  customCss: "h2 { color: red }", pageBackground: "#f4eadd",
  severityCritical: "#600000", severityHigh: "#a04000", severityModerate: "#304060", severityLow: "#306030",
  cardColors: "custom", cardColor1: "#102030", cardColor2: "#405060", cardColor3: "#706050",
  linkColor: "#205020", internalLinks: "appendix", appendixTitle: "Annexes", appendixHiddenProperties: ["case_id"],
  textColor: "#101010", mutedColor: "#808080", surfaceColor: "#fafafa", ruleColor: "#cccccc", headingFont: "Archivo, sans-serif",
  ...Object.fromEntries(([1, 2, 3, 4] as const).flatMap((n) => [
    [`h${n}Size`, `${10 + n}pt`], [`h${n}Weight`, 300 + n * 100], [`h${n}Color`, n === 1 ? "accent" : "muted"],
    [`h${n}Case`, "uppercase"], [`h${n}LetterSpacing`, "0.1em"], [`h${n}Decoration`, n === 1 ? "bar" : "none"],
  ])) as Pick<PdfTheme, `h${1 | 2 | 3 | 4}${"Size" | "Weight" | "Color" | "Case" | "LetterSpacing" | "Decoration"}`>,
};
const missing = Object.keys(blankT).filter((k) => !(k in everyField));
check("every-field theme covers PdfTheme", missing.length === 0, missing.join(","));
const ef = sanitizeTheme(everyField, createBlankTheme());
check("idempotent: every field non-default", stable(ef.theme) === stable(everyField) && ef.reset.length === 0,
  Object.keys(everyField).filter((k) => stable((ef.theme as any)[k]) !== stable((everyField as any)[k])).join(","));

// 3c. Language (1.5): a tag written into lang attributes, on <html> and on a
// merged note's section. The section's comes from the note, not the theme.
for (const ok of ["en", "fr", "de-CH", "zh-Hant-TW", "de-CH-1996", "FR", " fr "]) check(`language accepted: ${ok}`, isLangTag(ok));
for (const bad of ["", "f", "french", "fr_FR", "fr-", 'fr" onload="x', "fr ch", "-fr"]) check(`language rejected: ${JSON.stringify(bad)}`, !isLangTag(bad));
{
  const lang = (html: string) => /<html lang="([^"]*)"/.exec(html)?.[1];
  check("language: written on <html>", lang(buildHtml(body, "T", { ...base, language: "fr" }, NO_ASSETS, vars)) === "fr");
  check("language: an invalid one falls back to en", lang(buildHtml(body, "T", { ...base, language: "fr_FR" }, NO_ASSETS, vars)) === "en");
  check("language: from the frontmatter", resolveTheme(base, validateDocConfig({ language: "de", hyphenation: "auto" })).language === "de");
  const merged = buildMergedHtml([{ title: "A", bodyHtml: body, language: "de", hyphenation: "off" }, { title: "B", bodyHtml: body, language: PAYLOAD, hyphenation: PAYLOAD }],
    "M", { ...base, language: "fr", hyphenation: "auto" }, NO_ASSETS, vars);
  const secs = [...new DOMParser().parseFromString(merged, "text/html").querySelectorAll(".merged-section")];
  check("language: a merged note's own, on its section", secs[0]?.getAttribute("lang") === "de" && secs[0]?.getAttribute("data-rh-hyphens") === "off",
    secs[0]?.outerHTML.slice(0, 80));
  check("language: a merged note's invalid one is dropped", safe(merged) && !secs[1]?.hasAttribute("lang") && !secs[1]?.hasAttribute("data-rh-hyphens"),
    secs[1]?.outerHTML.slice(0, 80));
}

// 4. The guard alone: font-face CSS is not part of the theme, so validation
// never sees it. Only assembleDocument() stands between it and the document.
const viaAssets = buildHtml(body, "T", base, { logoDataUri: "", fontFaceCss: PAYLOAD }, vars);
check("guard alone: payload in fontFaceCss", safe(viaAssets), `</style x${styleEnds(viaAssets)}`);

// 4b. Lot 6: the theme's own stylesheet (css-guard.ts). Every rejected form
// below was seen fetching, or stalling paged.js, in Chrome under the export's
// CSP; the accepted ones are what a theme needs.
const CSS_OK = [
  "",
  "h2 { color: red }",
  '@page { @bottom-right { content: "X" } }',
  '@page :first { @top-left { content: element(foo) } }',
  'h2::after { content: "\\2014" }',
  'h2::after { content: "a \\" url(https://x) @import b" }',
  "/* url(https://x) @import image-set( */ h2 {}",
  '@font-face { font-family: X; src: url(data:font/woff2;base64,AAAA) format("woff2"), local("X"); }',
  '.a { background: url("data:image/png;base64,AA") }',
  ".a { background: URL( 'data:image/svg+xml,<svg/>' ) }",
  ".a { background: url(DATA:image/png;base64,AA) }",
  "@media print { h2 { color: red } }",
  ".merged-section { & h2 { color: red } }",
  "h2 { --x: 1px; margin: var(--x, 2px) calc(1px + 2px) }",
  // SVG loaded as an image loads nothing (probed: no request in Chrome).
  `.a { background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><image href='http://127.0.0.1:9/a'/></svg>") }`,
  `.a { filter: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><filter id='f'><feImage href='http://127.0.0.1:9/b'/></filter></svg>#f") }`,
  PAYLOAD,
];
const CSS_BAD: [string, string][] = [
  [".a { background: url(https://x) }", "data: URL"],
  [".a { background: url( http://x ) }", "data: URL"],
  ['.a { background: URL("https://x") }', "data: URL"],
  [".a { background: url('//host/x') }", "data: URL"],
  [".a { background: url(file:///etc/passwd) }", "data: URL"],
  [".a { background: url(x.png) }", "data: URL"],
  ['.a { background: url("ht\\74 p://x") }', "data: URL"],
  [".a { margin: var(--x, url(https://x)) }", "data: URL"],
  ['.a { background: src("https://x") }', "data: URL"],
  [".a { background: src(x) }", "quoted string"],
  [".a { background: url(data:x\\)https://y) }", "malformed url()"],
  [".a { background: url(data: x) }", "malformed url()"],
  [".a { background: u\\72l(https://x) }", "backslash"],
  ['@\\69mport "x.css";', "backslash"],
  ['@import "x.css";', "@import"],
  ["@IMPORT url(data:text/css,);", "@import"],
  ['.a { background: image-set("https://x" 1x) }', "image-set()"],
  ['.a { background: -webkit-image-set("https://x" 1x) }', "-webkit-image-set()"],
  ['.a { --u: "https://x"; background: image-set(var(--u) 1x) }', "image-set()"],
  [".a { background: cross-fade(url(data:,) 50%, white) }", "cross-fade()"],
  ['.a { background: image("https://x") }', "image()"],
  ['h2::before { content: "unterminated }\n', "line break inside a string"],
  ['h2::before { content: "a\nb" }', "line break inside a string"],
  ['h2::before { content: "open', "unterminated string"],
  ["/* open", "unterminated comment"],
  ["h2 { color: red", 'unclosed "{"'],
  ["} h2 {}", 'unbalanced "}"'],
  ["h2 { color: red )}", 'unbalanced ")"'],
];
for (const css of CSS_OK) check(`custom CSS accepted: ${JSON.stringify(css).slice(0, 70)}`, customCssProblem(css) === null, String(customCssProblem(css)));
for (const [css, why] of CSS_BAD) {
  const problem = customCssProblem(css);
  check(`custom CSS refused (${why}): ${JSON.stringify(css).slice(0, 60)}`, problem !== null && problem.includes(why), String(problem));
}
{
  const MARK = "Theme's custom CSS";
  const own = "h2 { color: rgb(1, 2, 3) }";
  const one = styleBlock(buildHtml(body, "T", { ...base, customCss: own }, NO_ASSETS, vars));
  check("custom CSS: last in the stylesheet", one.trimEnd().endsWith(own), one.slice(-80));
  const merged = styleBlock(buildMergedHtml(sections, "M", { ...base, customCss: own }, NO_ASSETS, vars));
  check("custom CSS: after the merged-note rules", merged.trimEnd().endsWith(own) && merged.indexOf(MARK) > merged.indexOf(".merged-section + .merged-section"));
  check("custom CSS: none, nothing added", !styleBlock(buildHtml(body, "T", base, NO_ASSETS, vars)).includes(MARK));
  check("custom CSS: a refused one never reaches the document",
    !buildHtml(body, "T", { ...base, customCss: ".a { background: url(https://x) }" }, NO_ASSETS, vars).includes("https://x"));
  check("custom CSS: </ in it is neutralised", safe(buildHtml(body, "T", { ...base, customCss: PAYLOAD }, NO_ASSETS, vars)));
  const imported = sanitizeTheme({ ...createBlankTheme(), customCss: '@import "https://x";' }, createBlankTheme());
  check("custom CSS: refused in an imported theme", imported.theme.customCss === "" && imported.reset.includes("customCss"), JSON.stringify(imported.reset));
  check("custom CSS: not a string, refused", sanitizeTheme({ ...createBlankTheme(), customCss: 5 } as unknown as PdfTheme, createBlankTheme()).theme.customCss === "");
  const fm = validateDocConfig({ customCss: "h2 { color: red }" });
  check("custom CSS: not overridable from a note", !("customCss" in fm.overrides) && fm.ignoredKeys.includes("customCss"));
}

// 4c. Lot 7: built-in themes. Minimal stays first (the fallback of every
// export), ids and names are unique, and a custom theme named like a built-in
// keeps the notes pinned to it: a built-in added by an update must not take
// them over.
{
  const ids = BUILTIN_THEMES.map((t) => t.id), names = BUILTIN_THEMES.map((t) => t.name.toLowerCase());
  check("built-ins: Minimal first", ids[0] === "minimal");
  check("built-ins: ids and names unique", new Set(ids).size === ids.length && new Set(names).size === names.length, ids.join(","));
  check("built-ins: Minimal, Dossier, Report, Academic, Memo", ids.join(",") === "minimal,dossier,report,academic,memo", ids.join(","));
  const mine = { ...createBlankTheme(), id: "custom-1", name: "Report", primaryColor: "#123456" };
  const all = [...BUILTIN_THEMES, mine];
  const pick = (theme: string) => resolveBaseTheme(all, validateDocConfig({ theme }), BUILTIN_THEMES[0]);
  check("built-ins: a custom theme of the same name wins", pick("report").id === "custom-1" && pick("Report").id === "custom-1" && pick("custom-1").id === "custom-1",
    `${pick("report").id} ${pick("Report").id}`);
  check("built-ins: by name otherwise", pick("Dossier").id === "dossier" && pick("academic").id === "academic");
  check("built-ins: unknown theme falls back", pick("nope").id === "minimal");
  const css = (t: PdfTheme) => buildHtml(body, "T", t, NO_ASSETS, vars);
  const dossier = css(BUILTIN_THEMES.find((t) => t.id === "dossier")!);
  check("built-ins: Dossier embeds Archivo and Spectral", /font-family:\s*'Archivo'/.test(dossier) && /font-family:\s*'Spectral'/.test(dossier));
  check("built-ins: a Georgia theme embeds neither", !/'Archivo'|'Spectral'|font-family:\s*'Inter'/.test(css(BUILTIN_THEMES[0])));
}

// 5. Watermark: multi-line, quotes, backslashes, </script> all stay in a string.
const wmText = "Ligne 1\nLigne 2 l'été \"x\" C:\\temp </script><script>window.__pwn=1</script>";
const wmHtml = buildHtml(body, "T", { ...base, watermarkText: wmText }, NO_ASSETS, vars);
const firstScript = wmHtml.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? "";
let parses = true;
try {
  new Function(firstScript);
} catch {
  parses = false;
}
check("watermark: script parses", parses);
check("watermark: no breakout", !pwned(wmHtml));
const literal = firstScript.match(/wm\.textContent = (".*");/)?.[1];
check("watermark: text round-trips", literal !== undefined && JSON.parse(literal) === wmText);

// 5b. C11: values are inserted literally, in a single pass.
const header = (title: string, tpl: string, fm: Record<string, unknown> = {}) =>
  buildHtml("<p>x</p>", "T", { ...base, headerText: tpl }, NO_ASSETS, makeDocVars(title, "f", fm))
    .match(/running-header-text">([^<]*)</)?.[1];
check("C11: $& and $' stay literal", header("Prix: $& et $'", "[{title}]") === "[Prix: $&amp; et $']");
check("C11: no re-expansion of a title", header("{author}", "{title}/{author}", { author: "A" }) === "{author}/A");
check("C11: {FM.key} case-insensitive", header("t", "{FM.client}", { client: "ACME" }) === "ACME");

// 5c. C12 / L12: image paths.
check("C12: # in an app:// file name stays encoded",
  resolveImagePaths('<img src="app://local/Users/x/v/img%20%231.png?1700">', "/v") === '<img src="file:///Users/x/v/img%20%231.png?1700">');
let l12 = "";
try {
  l12 = resolveImagePaths('<img src="100%.png">', "/v");
} catch (e) {
  l12 = `threw ${String(e)}`;
}
check("L12: raw % in a src does not throw", l12 === '<img src="file:///v/100%25.png">', l12);
check("relative path with %20 still decoded once",
  resolveImagePaths('<img src="a%20b.png">', "/v") === '<img src="file:///v/a%20b.png">');

// 5d. L1: title fallback scan.
const h1Cases: [string, string | null][] = [
  ["---\n# yaml comment\ntags: [a]\n---\n# Vrai titre\n", "Vrai titre"],
  ["```sh\n# shell comment\n```\n# Titre\n", "Titre"],
  ["~~~~\n# a\n~~~\n# b\n~~~~\n# C\n", "C"],
  ["#tag\n## H2\n# Titre fermé ##\n", "Titre fermé"],
  ["pas de titre\n", null],
];
for (const [md, want] of h1Cases) check(`L1: firstH1 -> ${want}`, firstH1(md) === want, String(firstH1(md)));

// 5d'. Page break marker: obeyed on its own line, shown inside fenced code.
const PB = '<div class="rhino-pagebreak"></div>';
const pbCases: [string, string][] = [
  ["a\n<!-- pagebreak -->\nb", `a\n${PB}\nb`],
  ["  <!--PAGEBREAK-->  ", PB],
  ["```markdown\n<!-- pagebreak -->\n```\n<!-- pagebreak -->", `\`\`\`markdown\n<!-- pagebreak -->\n\`\`\`\n${PB}`],
  ["~~~~\n<!-- pagebreak -->\n~~~\n<!-- pagebreak -->\n~~~~", "~~~~\n<!-- pagebreak -->\n~~~\n<!-- pagebreak -->\n~~~~"],
  ["text <!-- pagebreak -->", "text <!-- pagebreak -->"],
  ["a\r\n<!-- pagebreak -->\r\nb", `a\r\n${PB}\r\nb`],
];
for (const [md, want] of pbCases) check(`page break marker: ${JSON.stringify(md)}`, applyPageBreaks(md) === want, JSON.stringify(applyPageBreaks(md)));

// 5e. CSP: nothing but the plugin's scripts; web images allowed on purpose.
const csp = buildHtml(body, "T", base, NO_ASSETS, vars).match(/Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";
check("CSP: default-src 'none'", csp.includes("default-src 'none'"));
check("CSP: scripts by nonce only, no eval", /script-src 'nonce-[0-9a-f]{32}'(;|$)/.test(csp) && !/script-src[^;]*'unsafe-/.test(csp), csp);
// Georgia: no bundled font, so the size is that of the document alone.
const withPaged = buildHtml(body, "T", { ...base, bodyFont: "Georgia, serif", codeFont: "Menlo, monospace" }, { ...NO_ASSETS, pagedJsUrl: "file:///tmp/x%20y/paged.polyfill.js" }, vars);
const nonce = /'nonce-([0-9a-f]{32})'/.exec(withPaged)?.[1];
check("paged.js loaded by src, with the nonce", withPaged.includes(`<script nonce="${nonce}" src="file:///tmp/x%20y/paged.polyfill.js"></script>`));
// paged.js alone is 1.26 MB: the document itself stays far under.
check("paged.js not inlined", withPaged.length < 200000 && !withPaged.includes("atob("), `${withPaged.length} bytes`);
check("no paged.js URL: the document reports an error", buildHtml(body, "T", base, NO_ASSETS, vars).includes('fail("paged.js not provided")'));
check("CSP: web images allowed", csp.includes("img-src file: data: https: http:"));
const nonces = new Set([0, 1, 2].map(() => buildHtml(body, "T", base, NO_ASSETS, vars).match(/nonce="([0-9a-f]+)"/)?.[1]));
check("CSP: fresh nonce per document", nonces.size === 3);

// 6. C2: heading numbers are written into the HTML, and the table of contents
// carries the same number as the heading its link points to.
const numbersById = (html: string) => {
  const body = html.slice(html.indexOf("<body"));
  const heads = [...body.matchAll(/<h[1-6] id="([^"]+)"[^>]*><span class="rhino-heading-num">([^<]+)<\/span>/g)];
  const toc = [...body.matchAll(/<a href="#([^"]+)"><span class="rhino-heading-num">([^<]+)<\/span>/g)];
  return { heads: heads.map((m) => [m[1], m[2].trim()]), toc: new Map(toc.map((m) => [m[1], m[2].trim()])) };
};
const numbered = { ...base, showCover: false, showToc: true, numberHeadings: true };
const single = numbersById(buildHtml("<h2>Alpha</h2><h3>Alpha un</h3><h2>Beta</h2><h3>Beta un</h3>", "T", numbered, NO_ASSETS, vars));
check("C2: single note numbered 1. 1.1 2. 2.1", stable(single.heads.map(([, n]) => n)) === stable(["1.", "1.1", "2.", "2.1"]), stable(single.heads));
check("C2: single note TOC matches the body", single.heads.every(([id, n]) => single.toc.get(id) === n), stable([...single.toc]));
const merged = numbersById(buildMergedHtml(
  [{ title: "Note A", bodyHtml: "<h2>Intro</h2><h3>Sub</h3>" }, { title: "Note B", bodyHtml: "<h2>Suite</h2>" }],
  "Dossier", numbered, NO_ASSETS, vars));
check("C2: merged numbered 1. 1.1 1.1.1 2. 2.1", stable(merged.heads.map(([, n]) => n)) === stable(["1.", "1.1", "1.1.1", "2.", "2.1"]), stable(merged.heads));
check("C2: merged TOC matches the body", merged.heads.every(([id, n]) => merged.toc.get(id) === n), stable([...merged.toc]));
const plain = buildHtml("<h2>Alpha</h2>", "T", { ...numbered, numberHeadings: false }, NO_ASSETS, vars);
check("C2: no numbers when numbering is off", !plain.includes("rhino-heading-num\">"));

// 6a. ISO dates are kept on one line, except in code, links and URLs.
{
  const src = '<table><tr><td>2026-03-02</td><td>du 2026-03-02 au 2026-04-01.</td></tr></table>'
    + '<p><code>2026-05-05</code> <a href="https://x.org/2026-06-06">2026-06-06</a> 12026-07-07 2026-08-08T10 v2026-09-09</p><pre>2026-10-10</pre>';
  const dated = (html: string) => [...html.matchAll(/<span class="rh-date">([^<]*)<\/span>/g)].map((m) => m[1]);
  const want = ["2026-03-02", "2026-03-02", "2026-04-01"];
  const one = buildHtml(src, "T", { ...base, showCover: false, showToc: false, urlDisplay: "inline" }, NO_ASSETS, vars);
  check("dates: wrapped in text and cells, not in code, links, URLs or longer tokens", stable(dated(one)) === stable(want), stable(dated(one)));
  check("dates: the text around them is kept", one.includes("du <span class=\"rh-date\">2026-03-02</span> au <span class=\"rh-date\">2026-04-01</span>."));
  const many = buildMergedHtml([{ title: "A", bodyHtml: src }], "M", { ...base, showCover: false, showToc: false }, NO_ASSETS, vars);
  check("dates: also in a merged export", stable(dated(many)) === stable(want), stable(dated(many)));
  const noDate = buildHtml("<p>a &amp; b</p>", "T", { ...base, showCover: false, showToc: false }, NO_ASSETS, vars);
  check("dates: a note without one is left as it was", !noDate.slice(noDate.indexOf("<body")).includes("rh-date"));
}

// 6a'. A diagram prints its drawing only: Obsidian 1.15's zoom buttons carry
// an inline display no stylesheet rule beats, they leave the body.
{
  const diagram = '<div class="mermaid" style="position: relative;"><svg class="pele" viewBox="0 0 10 10"><text>DRAWING</text></svg>'
    + '<div class="pele pele-zoom" style="display:flex"><button>ZOOM</button></div></div><p>after</p>';
  const opts = { ...base, showCover: false, showToc: false };
  for (const [name, html] of [["note", buildHtml(diagram, "T", opts, NO_ASSETS, vars)], ["merged", buildMergedHtml([{ title: "A", bodyHtml: diagram }], "M", opts, NO_ASSETS, vars)]]) {
    const body = html.slice(html.indexOf("<body"));
    check(`diagram controls: removed, drawing kept (${name})`, !body.includes("pele-zoom") && !body.includes("ZOOM") && body.includes("DRAWING") && body.includes("after"));
  }
}

// 6b. Lot 4: the transforms work on a parsed DOM, not on the string. The
// regular expressions of 1.3 stopped at the first ">" of an attribute.
const arrow = buildHtml('<h2 data-heading="A > B" dir="auto">A &gt; B</h2><p>x</p>', "T", { ...base, showCover: false }, NO_ASSETS, vars);
// Serializers differ on ">" in attributes (escaped since the 2025 HTML spec,
// bare before, and in jsdom 26): accept both.
const gt = (html: string) => html.replace(/&gt;/g, ">");
check("lot 4: '>' in a heading attribute keeps it intact", gt(arrow).includes('<h2 data-heading="A > B" dir="auto" id="toc-0">'), arrow.match(/<h2[^\n]*?<\/h2>/)?.[0]);
check("lot 4: TOC entry of that heading is its text", arrow.includes('<a href="#toc-0">A &gt; B</a>'), arrow.match(/<a href="#toc-0">.*?<\/a>/)?.[0]);
const ownId = buildHtml('<h2 id="mine">Titre</h2>', "T", { ...base, showCover: false }, NO_ASSETS, vars);
check("lot 4: an existing heading id is reused", ownId.includes('<h2 id="mine">') && ownId.includes('href="#mine"') && !ownId.includes("toc-0"));
const amp = '<p><a href="https://ex.com/?a=1&amp;b=2" class="external-link">lien</a></p>';
const ampInline = buildHtml(amp, "T", { ...base, urlDisplay: "inline" }, NO_ASSETS, vars);
check("lot 4: '&' of an inline URL shown once escaped", ampInline.includes('</a> <span class="rhino-url">(https://ex.com/?a=1&amp;b=2)</span>'), ampInline.match(/rhino-url">[^<]*/)?.[0]);
const ampNote = buildHtml(amp, "T", { ...base, urlDisplay: "footnote" }, NO_ASSETS, vars);
check("lot 4: '&' of a footnote URL shown once escaped", ampNote.includes('</a><span class="rhino-footnote">https://ex.com/?a=1&amp;b=2</span>'), ampNote.match(/rhino-footnote">[^<]*/)?.[0]);
const injected = buildHtml('<p><a href="https://ex.com/&quot;&gt;&lt;img src=x&gt;">l</a></p>', "T", { ...base, urlDisplay: "inline" }, NO_ASSETS, vars);
// The href attribute may keep "<" and ">" bare, depending on the serializer;
// harmless inside quotes. Only the copy shown as text matters here.
check("lot 4: markup in a URL stays text", injected.includes('<span class="rhino-url">(https://ex.com/"&gt;&lt;img src=x&gt;)</span>'), injected.match(/rhino-url">[^<]*/)?.[0]);
check("lot 4: internal links get no URL", !buildHtml('<p><a href="#x">l</a><a href="Note">n</a></p>', "T", { ...base, urlDisplay: "inline" }, NO_ASSETS, vars).includes('class="rhino-url"'));
check("lot 4: '>' in an image alt does not hide its src",
  gt(resolveImagePaths('<img alt="a > b" src="img/x.png">', "/v")) === '<img alt="a > b" src="file:///v/img/x.png">');

// 7. C4: paged.js ignores inline styles, so the page break between merged notes
// must be a stylesheet rule.
const mergedPlain = buildMergedHtml(sections, "M", { ...base, showToc: false }, NO_ASSETS, vars);
check("C4: break between merged notes is a stylesheet rule", /\.merged-section \+ \.merged-section\s*\{[^}]*break-before:\s*page/.test(styleBlock(mergedPlain)));
check("C4: no inline break on merged sections", !/class="merged-section"[^>]*style=/.test(mergedPlain));

// 8. Field registry (schema.ts): defaults are fresh copies, and valid.
const blank1 = createBlankTheme();
blank1.margins.top = "1mm";
blank1.coverInfoFields.push("x");
blank1.customFonts.push({ family: "F", path: "f.ttf", weight: "400", style: "normal" });
const blank2 = createBlankTheme();
check("schema: a blank theme shares no nested value with the next one",
  blank2.margins.top === "25mm" && blank2.coverInfoFields.length === 0 && blank2.customFonts.length === 0);
check("schema: nor with the built-ins", BUILTIN_THEMES[0].margins.top === "20mm" && BUILTIN_THEMES[0].coverInfoFields.length === 0);
const blankCheck = sanitizeTheme(createBlankTheme(), createBlankTheme());
check("schema: every default passes its own validation", blankCheck.reset.length === 0, stable(blankCheck.reset));
const builtinCheck = BUILTIN_THEMES.map((t) => sanitizeTheme(t, createBlankTheme()));
// sanitizeTheme() re-adds `builtin` last, hence the order-free comparison.
check("schema: every built-in passes validation unchanged",
  builtinCheck.every((r, i) => r.reset.length === 0 && stable(r.theme) === stable(BUILTIN_THEMES[i])), stable(builtinCheck.map((r) => r.reset)));

// 9. Print stylesheet (print.css): a misspelled custom property falls back in
// silence, so every one used is declared, by the palette or by a theme field,
// and every theme field's property is used.
const declaredInSheet = new Set([...PRINT_CSS.matchAll(/(--rh-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
const fromTheme = new Set(THEME_KEYS.flatMap((k) => { const d = fieldDef(k); return "css" in d && d.css ? [d.css.var] : []; }));
const used = new Set([...PRINT_CSS.matchAll(/var\((--rh-[a-z0-9-]+)/g)].map((m) => m[1]));
const undeclared = [...used].filter((v) => !declaredInSheet.has(v) && !fromTheme.has(v));
check("print.css: every --rh-* it uses is declared", undeclared.length === 0, undeclared.join(", "));
const unused = [...fromTheme].filter((v) => !used.has(v));
check("print.css: every theme field's property is used", unused.length === 0, unused.join(", "));
const overlap = [...fromTheme].filter((v) => declaredInSheet.has(v));
check("print.css: no theme property also declared in the sheet", overlap.length === 0, overlap.join(", "));
// A diagram on a line of text could vanish from Obsidian's PDF at a page
// bottom (see the rule); the render tests' Chrome does not show it.
check("print.css: a diagram's SVG is a block", /\.mermaid svg \{[^}]*display: block;/.test(PRINT_CSS));
// JetBrains Mono drew <!-- as an arrow in a code block meant to be copied.
check("print.css: code prints without ligatures",
  /\ncode \{[^}]*font-variant-ligatures: none;/.test(PRINT_CSS) && /\npre \{[^}]*font-variant-ligatures: none;/.test(PRINT_CSS) &&
    /\.rh-fn-pre \{[^}]*font-variant-ligatures: none;/.test(PRINT_CSS));
check("print.css: no closing-tag sequence", !PRINT_CSS.includes("</"));
// Obsidian's review lints the plugin's CSS: `!important` is flagged, and so is
// every `break-*` property (caniuse "multicolumn", partial in every Chrome).
// paged.js reads page-break-before/after as break-*, Chromium page-break-inside.
check("print.css: no !important", !PRINT_CSS.includes("!important"));
// paged.js 0.4.3 drops a whole rule whose :nth-child() or :nth-of-type() has
// an offset (3n+2), in silence (the middle card of a cards block lost its tone).
// The same for a rule whose selector has the "+" combinator, unless it holds
// only page-break-* declarations, which paged.js takes out of the sheet first.
const plusRules = [...PRINT_CSS.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel]) => /\+\s*[.#\w*:[]/.test(sel.replace(/\([^)]*\)/g, "")))
  .filter(([, , body]) => body.split(";").map((d) => d.trim()).filter(Boolean).some((d) => !d.startsWith("page-break-")))
  .map(([, sel]) => sel.trim());
check("print.css: no + combinator outside break rules (paged.js drops the rule)", plusRules.length === 0, plusRules.join(" | "));
check("print.css: no An+B with an offset (paged.js drops the rule)", !/:nth-(?:last-)?(?:child|of-type)\(\s*-?\d*n\s*[+-]/.test(PRINT_CSS));
check("print.css: no target-counter (a search of the whole document per entry and page)", !/content:[^;]*target-counter/.test(PRINT_CSS));
check("print.css: page-break-* only", !/(^|[^-])break-(before|after|inside)\s*:/m.test(PRINT_CSS),
  (/.*(^|[^-])break-(before|after|inside)\s*:.*/m.exec(PRINT_CSS) ?? [""])[0]);
const rootBlock = /:root \{([^}]*)\}/.exec(styleBlock(buildHtml("<p>x</p>", "T", { ...base, primaryColor: "#123456", watermarkRotation: -30 }, NO_ASSETS, vars)))?.[1] ?? "";
check("theme variables on :root", rootBlock.includes("--rh-primary: #123456;") && rootBlock.includes("--rh-watermark-rotation: -30deg;"), rootBlock);

// 9a. 1.5 callout colors: an inline r, g, b triplet becomes rgb(), the list of
// types print.css colors is the stylesheet's own, pinned colors whitelisted.
{
  const inSheet = new Set([...PRINT_CSS.matchAll(/\.callout\[data-callout="([a-z-]+)"\]\s*[,{]/g)].map((m) => m[1]));
  const listed = new Set(STYLED_CALLOUTS);
  check("callouts: STYLED_CALLOUTS is the list print.css colors",
    [...inSheet].every((t) => listed.has(t)) && [...listed].every((t) => inSheet.has(t)),
    `sheet only: ${[...inSheet].filter((t) => !listed.has(t))} list only: ${[...listed].filter((t) => !inSheet.has(t))}`);
  const co = (style: string) => `<div class="callout" data-callout="x" style="${style}"><div class="callout-title">T</div></div>`;
  const out = buildHtml(co("--callout-color: 120, 40, 200;"), "T", base, NO_ASSETS, vars);
  check("callouts: inline triplet written as rgb()", out.includes('style="--callout-color: rgb(120, 40, 200);"'), out.match(/style="--callout[^"]*"/)?.[0]);
  const merged = buildMergedHtml([{ title: "A", bodyHtml: co("--callout-color:1,2,3") }], "M", base, NO_ASSETS, vars);
  check("callouts: same in a merge", merged.includes('style="--callout-color: rgb(1, 2, 3)"'), merged.match(/style="--callout[^"]*"/)?.[0]);
  for (const kept of ["--callout-color: #7828c8;", "color: red; --callout-color: var(--x);"]) {
    const html = buildHtml(co(kept), "T", base, NO_ASSETS, vars);
    check(`callouts: ${kept} left as is`, html.includes(`style="${kept}"`), html.match(/style="[^"]*callout[^"]*"/)?.[0]);
  }
  for (const ok of ["68, 138, 255", "#027aff", "rgb(1, 2, 3)", "rgba(1, 2, 3, 0.5)"]) check(`callouts: pinned color accepted: ${ok}`, isCalloutColor(ok));
  for (const bad of ["var(--x)", "red", "1, 2", "rgb(1,2,3);background:url(x)", "url(https://x)", ""]) check(`callouts: pinned color refused: ${bad}`, !isCalloutColor(bad));
}

// 9a'. 1.5 image captions: the text the image link gives, never a size or a
// file name; markup in it stays text; off by default.
{
  const cap = { ...base, imageCaptions: "below" as const };
  const embed = (alt: string | null, src = "photo.png") =>
    `<p><span class="internal-embed media-embed image-embed is-loaded" src="${src}"${alt === null ? "" : ` alt="${alt}"`}><img${alt === null ? "" : ` alt="${alt}"`} src="file:///v/a/${encodeURI(src)}"></span></p>`;
  const captions = (html: string) => [...html.matchAll(/<span class="rh-caption">(.*?)<\/span>/g)].map((m) => m[1]);
  const one = buildHtml(embed("Vue aérienne"), "T", cap, NO_ASSETS, vars);
  check("captions: wiki embed caption under its embed",
    one.includes('<span class="internal-embed media-embed image-embed is-loaded rh-figure" src="photo.png" alt="Vue aérienne"><img alt="Vue aérienne" src="file:///v/a/photo.png"></span><span class="rh-caption">Vue aérienne</span></p>'),
    one.match(/<p><span class="internal-embed.*?<\/p>/)?.[0]);
  const bare = buildHtml('<p><img alt="Légende md" src="https://ex.com/i.png"></p>', "T", cap, NO_ASSETS, vars);
  check("captions: bare image caption", bare.includes('<img alt="Légende md" src="https://ex.com/i.png" class="rh-figure"><span class="rh-caption">Légende md</span>'),
    bare.match(/<p><img.*?<\/p>/)?.[0]);
  for (const [label, html] of [
    ["no alt", embed(null)], ["empty alt", embed("")], ["size", embed("300")], ["size WxH", embed("300x200")],
    ["file name", embed("photo.png")], ["file name without extension", embed("photo")], ["file name with a space", embed("ma photo.png", "ma photo.png")],
  ] as const) check(`captions: ${label} gives none`, captions(buildHtml(html, "T", cap, NO_ASSETS, vars)).length === 0);
  const evil = buildHtml(embed("&lt;img src=x onerror=alert(1)&gt;"), "T", cap, NO_ASSETS, vars);
  check("captions: markup in a caption stays text", captions(evil)[0] === "&lt;img src=x onerror=alert(1)&gt;" && !pwned(evil), captions(evil)[0]);
  check("captions: off by default", captions(buildHtml(embed("Vue"), "T", base, NO_ASSETS, vars)).length === 0 && !buildHtml(embed("Vue"), "T", base, NO_ASSETS, vars).includes("rh-figure\""));
  check("captions: in a merge", captions(buildMergedHtml([{ title: "A", bodyHtml: embed("Vue") }], "M", cap, NO_ASSETS, vars))[0] === "Vue");
}

// 9b. 1.5, D1: with a cover, the body's first heading 1 is dropped when it
// repeats the title. D2: page 1 is bare only when it is a cover.
{
  const h1s = (html: string) => [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((m) => m[1]);
  const bodyOf = (html: string) => html.slice(html.indexOf("<body>"));
  const cover = { ...base, showCover: true, showToc: false };
  const doc = '<h1 data-heading="Rapport" dir="auto">Rapport</h1><p>x</p><h1>Annexe</h1>';
  check("D1: the title heading leaves the body, the cover keeps the title",
    JSON.stringify(h1s(bodyOf(buildHtml(doc, "Rapport", cover, NO_ASSETS, vars)))) === JSON.stringify(["Rapport", "Annexe"]),
    JSON.stringify(h1s(bodyOf(buildHtml(doc, "Rapport", cover, NO_ASSETS, vars)))));
  check("D1: only the first heading 1, the others stay",
    stripTitleHeading('<h1>Rapport</h1><h1>Rapport</h1>', "Rapport") === "<h1>Rapport</h1>");
  check("D1: a heading 1 after some text still repeats the title",
    stripTitleHeading('<p>intro</p><h1>Rapport</h1>', "Rapport") === "<p>intro</p>");
  check("D1: a frontmatter title set apart from the heading keeps it",
    stripTitleHeading('<h1>Rapport</h1>', "Titre du frontmatter") === "<h1>Rapport</h1>");
  check("D1: the first heading 1 differs, nothing dropped",
    stripTitleHeading('<h1>Autre</h1><h1>Rapport</h1>', "Rapport") === "<h1>Autre</h1><h1>Rapport</h1>");
  check("D1: no heading 1, body untouched", stripTitleHeading('<h2>Rapport</h2>', "Rapport") === "<h2>Rapport</h2>");
  check("D1: title from the metadata cache, markup in the heading",
    stripTitleHeading('<h1><strong>Opération</strong> Deepthreats <a class="internal-link">fiche</a></h1><p>x</p>', "**Opération** Deepthreats [[Fiches/F|fiche]]") === "<p>x</p>");
  const plain: [string, string][] = [
    ["**Opération** Deepthreats [[Fiches/F|fiche]]", "Opération Deepthreats fiche"],
    ["snake_case_name", "snake_case_name"], ["2 * 3 * 4", "2 * 3 * 4"], ["_it_ et __gras__", "it et gras"],
    ["*a* `code` ~~b~~ ==c==", "a code b c"], ["[[Note#Section]]", "Note > Section"], ["[lien](https://x.org/a_b)", "lien"],
  ];
  const plainBad = plain.filter(([md, want]) => headingPlainText(md) !== want).map(([md]) => `${md} -> ${headingPlainText(md)}`);
  check("title: heading markup reduced to the text it displays", plainBad.length === 0, plainBad.join(" | "));
  check("D1: whitespace does not matter", stripTitleHeading('<h1> Mon\n  titre </h1>', "Mon titre") === "");
  const coverDiv = (t: PdfTheme, b = doc) => /<div class="cover[^"]*"/.exec(buildHtml(b, "Rapport", t, NO_ASSETS, vars))?.[0];
  check("D1: with page breaks before headings 1, the cover takes over the dropped heading's break",
    coverDiv({ ...cover, pageBreakBeforeH1: true }) === '<div class="cover rhino-cover-break"');
  check("D1: no cover break without breaks before h1, with a table of contents, or with nothing dropped",
    [coverDiv(cover), coverDiv({ ...cover, pageBreakBeforeH1: true, showToc: true }), coverDiv({ ...cover, pageBreakBeforeH1: true }, "<p>x</p>")]
      .every((d) => d === '<div class="cover"'));
  check("D1: without a cover, the heading stays",
    h1s(bodyOf(buildHtml(doc, "Rapport", { ...cover, showCover: false }, NO_ASSETS, vars))).length === 2);
  check("D1: titleHeadingInBody keeps it (1.4 behavior)",
    h1s(bodyOf(buildHtml(doc, "Rapport", { ...cover, titleHeadingInBody: true }, NO_ASSETS, vars))).length === 3);
  const merged = (t: PdfTheme) => buildMergedHtml(
    [{ title: "Rapport", bodyHtml: doc }, { title: "Note B", bodyHtml: "<h1>Note B</h1><p>y</p>" }, { title: "Note C", bodyHtml: "<h1>Autre</h1>" }],
    "Dossier", t, NO_ASSETS, vars);
  check("D1 merge: each note's heading 1 repeating its title goes, the others stay",
    JSON.stringify(h1s(bodyOf(merged({ ...cover, showCover: false })))) === JSON.stringify(["Annexe", "Autre"]), JSON.stringify(h1s(bodyOf(merged({ ...cover, showCover: false })))));
  check("D1 merge: titleHeadingInBody keeps them",
    h1s(bodyOf(merged({ ...cover, showCover: false, titleHeadingInBody: true }))).length === 4);
  const first = (t: PdfTheme) => styleBlock(buildHtml("<p>x</p>", "T", t, NO_ASSETS, vars)).includes("@page :first");
  check("D2: no bare first page without a cover", !first({ ...base, showCover: false }));
  check("D2: a cover page stays bare", first({ ...base, showCover: true }));
  check("D2: bareFirstPage keeps page 1 bare (1.4 behavior)", first({ ...base, showCover: false, bareFirstPage: true }));
  // paged.js hides every box that follows a "content: none" in the same @page
  // block: the cover's classification must come before the boxes it clears.
  const firstBlock = (styleBlock(buildHtml("<p>x</p>", "T", { ...base, showCover: true, classificationText: "C",
    headerLeft: "a", footerRight: "{page}" }, NO_ASSETS, vars)).split("@page :first")[1] ?? "").split(/\n}/)[0];
  const boxes = [...firstBlock.matchAll(/@([a-z-]+) \{ content: ([^;]+);/g)].map((m) => `${m[1]}=${m[2]}`);
  const footerOf = (t: PdfTheme) => buildHtml("<p>x</p>", "T", { ...base, showPagination: true, ...t }, NO_ASSETS, vars);
  check("zones: the 1.4 footer drops its page number when a zone shows {page}",
    (footerOf({ ...base, footerRight: "{page} / {pages}" }).match(/class="page-num"/g) ?? []).length === 1
    && (footerOf({ ...base, footerLeft: "{pages}" }).match(/class="page-num"/g) ?? []).length === 0
    && (footerOf({ ...base, footerLeft: "x" }).match(/class="page-num"/g) ?? []).length === 1);
  check("cover classification: its box comes before any box set to none",
    boxes[0] === "top-center=element(classification)" && boxes.slice(1).every((b) => b.endsWith("=none")) && boxes.length > 2, boxes.join(" "));
}

// 9d. Page size: two lengths, which paged.js reads whatever the format's name
// ("Letter landscape" was not one of its names: Letter portrait came out).
{
  const sizeOf = (t: Partial<PdfTheme>) => /@page \{\s*size: ([^;]+);/.exec(styleBlock(buildHtml("<p>x</p>", "T", { ...createBlankTheme(), ...t }, NO_ASSETS, vars)))?.[1];
  check("page size: A4 portrait", sizeOf({ pageSize: "A4" }) === "210mm 297mm", sizeOf({ pageSize: "A4" }));
  check("page size: Letter landscape, swapped", sizeOf({ pageSize: "Letter", orientation: "landscape" }) === "11in 8.5in", sizeOf({ pageSize: "Letter", orientation: "landscape" }));
  check("page size: Tabloid", sizeOf({ pageSize: "Tabloid" }) === "11in 17in");
}

// 9c. SVGs fitted to the page (fit-svg.ts): attribute arithmetic only.
{
  const box = { w: 600, h: 900 };
  const parse = (html: string) => new DOMParser().parseFromString(`<body>${html}</body>`, "text/html").body;
  const size = (e: Element | null) => `${e?.getAttribute("width")}x${e?.getAttribute("height")}`;
  const one = (attrs: string, clampWidth: boolean) => {
    const svg = parse(`<svg ${attrs}></svg>`).querySelector("svg")!;
    fitSvg(svg, box, { clampWidth });
    return svg;
  };
  check("fit: too tall, scaled to the box height", size(one('viewBox="0 0 252 1379" width="198" height="1085"', false)) === "164x900");
  check("fit: fits, untouched", size(one('viewBox="0 0 200 400" width="200" height="400"', false)) === "200x400");
  check("fit: percentage width means the viewBox's size", size(one('viewBox="0 0 1000 3000" width="100%"', false)) === "300x900",
    size(one('viewBox="0 0 1000 3000" width="100%"', false)));
  check("fit: a diagram only wider than the box is left to its CSS", size(one('viewBox="0 0 1200 300" width="1200" height="300"', false)) === "1200x300");
  check("fit: a raw SVG wider than the box is narrowed", size(one('viewBox="0 0 1200 300" width="1200" height="300"', true)) === "600x150");
  const noVb = one('width="200" height="1800"', true);
  check("fit: no viewBox, one is given before scaling", noVb.getAttribute("viewBox") === "0 0 200 1800" && size(noVb) === "100x900", `${noVb.getAttribute("viewBox")} ${size(noVb)}`);
  check("fit: no viewBox and no px size, untouched", size(one('width="10cm" height="80cm"', true)) === "10cmx80cm");
  check("fit: a size in ex (MathJax), untouched", size(one('viewBox="0 -750 9000 1000" width="20.4ex" height="2.3ex"', true)) === "20.4exx2.3ex");
  const body = parse(`<p><svg width="24" height="24" viewBox="0 0 24 24"></svg></p>
    <div class="mermaid"><svg viewBox="0 0 1200 300" width="1200" height="300"></svg></div>
    <svg viewBox="0 0 100 2000" width="100" height="2000"><svg width="5000" height="5000"></svg></svg>`);
  fitSvgs(body, box);
  const all = Array.from(body.querySelectorAll("svg")).map(size);
  check("fitSvgs: icons and diagram widths untouched, raw SVG fitted, nested one left alone",
    JSON.stringify(all) === JSON.stringify(["24x24", "1200x300", "45x900", "5000x5000"]), JSON.stringify(all));
}

// 10. Session folder (session.ts): private, self-healing, removed on unload.
{
  const url1 = pagedJsUrl();
  const file = fileURLToPath(url1);
  const folder = path.dirname(file);
  check("session: folder readable by the user only", (fs.statSync(folder).mode & 0o777) === 0o700, (fs.statSync(folder).mode & 0o777).toString(8));
  check("session: paged.js written once, user only", (fs.statSync(file).mode & 0o777) === 0o600 && fs.readFileSync(file, "utf8").includes("Paged.js v0.4.3"));
  check("session: HTML files go in the same folder", path.dirname(sessionFile("x.html")) === folder);
  fs.rmSync(folder, { recursive: true, force: true });
  const url2 = pagedJsUrl();
  check("session: a purged folder is recreated with paged.js", url2 !== url1 && fs.existsSync(fileURLToPath(url2)));
  removeSessionDir();
  check("session: removed on unload", !fs.existsSync(path.dirname(fileURLToPath(url2))));
  // Past sessions: a stale folder goes, a recent one stays.
  const stale = fs.mkdtempSync(path.join(os.tmpdir(), "rhino-pdf-"));
  const recent = fs.mkdtempSync(path.join(os.tmpdir(), "rhino-pdf-"));
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
  fs.utimesSync(stale, old, old);
  const url3 = pagedJsUrl();
  check("session: folders of past sessions older than a day are swept", !fs.existsSync(stale) && fs.existsSync(recent));
  fs.rmSync(recent, { recursive: true, force: true });
  removeSessionDir();
  check("session: sweep leaves the new folder alone", !fs.existsSync(path.dirname(fileURLToPath(url3))));
}

// 11. Lot 5: waiting for paged.js, progress, cancel (layout.ts), with a fake
// document instead of Electron.
async function layoutTests() {
  const tick = () => new Promise<void>((r) => setTimeout(r, 0));
  const done: PagedState = { status: "done", pages: 3 };
  /** A document that lays out one page per poll and is done at `total`. */
  const fakeDoc = (total: number, href = "file:///a.html") => {
    let pages = 0;
    return async () => {
      pages = Math.min(pages + 1, total);
      return { href, state: pages === total ? { status: "done", pages } : null, pages };
    };
  };

  const seen: number[] = [];
  const st = await waitForLayout({ exec: fakeDoc(3), sleep: tick, onPages: (n) => seen.push(n) });
  check("lot 5: wait returns paged.js's state", st.status === "done" && st.pages === 3, JSON.stringify(st));
  check("lot 5: progress reported on each new page count", seen.join(",") === "1,2,3", seen.join(","));

  const other = await waitForLayout({ exec: fakeDoc(3, "file:///old.html"), href: "file:///a.html", sleep: tick, maxMs: 30 });
  check("lot 5: a previous document's state does not count", other.status === "timeout-node", JSON.stringify(other));

  // A long report is not a stuck one: each new page restarts the wait.
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const long = await waitForLayout({ exec: fakeDoc(12), sleep: () => wait(20), maxMs: 100 });
  check("long documents: pages coming in keep the wait alive", long.status === "done" && long.pages === 12, JSON.stringify(long));
  const stuckDoc = async () => ({ href: "x", state: null, pages: 4 });
  const stuck = await waitForLayout({ exec: stuckDoc, sleep: () => wait(5), maxMs: 40 });
  check("long documents: no new page ends the wait", stuck.status === "timeout-node", JSON.stringify(stuck));

  let calls = 0;
  const flaky = async () => {
    if (++calls < 3) throw new Error("not ready (dom-ready)");
    return { href: "x", state: done, pages: 3 };
  };
  const tolerated = await waitForLayout({ exec: flaky, sleep: tick, tolerateErrors: true });
  check("lot 5: errors before dom-ready tolerated when asked", tolerated.status === "done" && calls === 3);
  calls = 0;
  let thrown = "";
  try {
    await waitForLayout({ exec: flaky, sleep: tick });
  } catch (e) {
    thrown = String(e);
  }
  check("lot 5: errors propagate by default (export window)", thrown.includes("not ready"), thrown);

  // Cancel while the document never answers: must not wait for it.
  const never = () => new Promise<unknown>(() => { /* hung renderer */ });
  const ctrl = new AbortController();
  const pending = waitForLayout({ exec: never, signal: ctrl.signal, sleep: tick });
  setTimeout(() => ctrl.abort(), 5);
  const t0 = Date.now();
  let cancelled: unknown = null;
  try {
    await pending;
  } catch (e) {
    cancelled = e;
  }
  check("lot 5: abort rejects a pending wait with ExportCancelled", isCancelled(cancelled) && Date.now() - t0 < 1000, String(cancelled));

  const pre = new AbortController();
  pre.abort();
  let early: unknown = null;
  try {
    await waitForLayout({ exec: fakeDoc(1), signal: pre.signal, sleep: tick });
  } catch (e) {
    early = e;
  }
  check("lot 5: an already aborted signal stops before the first poll", isCancelled(early));

  let raced: unknown = null;
  const c2 = new AbortController();
  const r = raceCancel(new Promise((res) => setTimeout(() => res("late"), 50)), c2.signal).catch((e: unknown) => (raced = e));
  c2.abort();
  await r;
  check("lot 5: raceCancel rejects on abort", raced instanceof ExportCancelled);
  check("lot 5: raceCancel passes values through", (await raceCancel(Promise.resolve(7), new AbortController().signal)) === 7);
  check("lot 5: raceCancel keeps the original error",
    await raceCancel(Promise.reject(new Error("boom")), new AbortController().signal).then(() => "", (e: unknown) => String(e)) === "Error: boom");
  check("lot 5: other errors are not cancellations", !isCancelled(new Error("cancelled")));

  check("lot 5: progress labels",
    progressLabel({ phase: "layout", pages: 0 }) === "Laying out…" &&
      progressLabel({ phase: "layout", pages: 1 }) === "Laying out… 1 page" &&
      progressLabel({ phase: "layout", pages: 12 }) === "Laying out… 12 pages");
}

// 13. Blocks (1.6): block callouts rebuilt as blocks, from the HTML Obsidian
// 1.15 gives for each syntax (tests/blocks/obsidian-1.15.html).
{
  const sample = fs.readFileSync(path.join(process.cwd(), "tests/blocks/obsidian-1.15.html"), "utf8");
  const root = new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${sample}</body></html>`, "text/html").body;
  check("blocks: found in the sample", shapeBlocks(root));
  const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  const cells = (t: Element | null | undefined, sel: string) => Array.from(t?.querySelectorAll(sel) ?? []).map((c) => norm(c.textContent));
  check("blocks: no block callout left, the others untouched",
    root.querySelectorAll(".callout").length === 0 && !root.innerHTML.includes("data-callout"), root.innerHTML.slice(0, 200));
  const blocks = Array.from(root.querySelectorAll(":scope > .rh-block"));
  check("blocks: one block per callout, in order",
    blocks.map((b) => b.className).join(",") === "rh-block rh-lead,rh-block rh-memo,rh-block rh-kv,rh-block rh-kv,rh-block rh-kv,rh-block rh-cards,rh-block rh-cols,rh-block rh-severity rh-block-table,rh-block rh-severity rh-block-table,rh-block rh-severity rh-block-table,rh-block rh-kv",
    blocks.map((b) => b.className).join(","));
  const [lead, memo, kv1, kv2, kv3, cards, cols, sev1, sev2, sev3, kv4] = blocks;
  check("blocks: lead and memo keep their paragraph, no default title",
    !lead.querySelector(".rh-block-title") && lead.querySelector("p strong")?.textContent === "Marinatech Industries n'a pas subi une série d'incidents."
      && norm(memo.textContent) === "Aucune action intrusive n'a été menée.");
  check("blocks: a typed title becomes the group title, with its emphasis",
    kv1.querySelector(".rh-block-title")?.innerHTML === "Priorité 1 : immédiat <em>0–72 h</em>", kv1.querySelector(".rh-block-title")?.innerHTML);
  check("blocks: kv label from the first bold, separator dropped",
    JSON.stringify(cells(kv1, "td.rh-kv-label")) === JSON.stringify(["Protéger les personnes", "Témoin protégé", ""])
      && cells(kv1, "td.rh-kv-text")[0] === "Placer Enzo Riesmeyer et sa famille sous protocole.", JSON.stringify(cells(kv1, "td")));
  check("blocks: a second bold right after the label stays in the text",
    kv1.querySelectorAll("td.rh-kv-text")[1]?.innerHTML === "<strong>Traiter Wuan Xijiang</strong> comme témoin protégé.", kv1.querySelectorAll("td.rh-kv-text")[1]?.innerHTML);
  check("blocks: an item without a label keeps all its text", cells(kv1, "td.rh-kv-text")[2] === "Ligne sans libellé.");
  check("blocks: a loose list loses the paragraph its label emptied",
    cells(kv2, "td.rh-kv-label").join("|") === "Pièces DGA|Sources ouvertes" && kv2.querySelectorAll("td.rh-kv-text > p").length === 2
      && norm(kv2.querySelector("td.rh-kv-text > p")?.textContent) === "texte", kv2.innerHTML);
  const rows3 = Array.from(kv3.querySelectorAll("tr"));
  check("blocks: kv|3, three pairs per row, the last row padded",
    kv3.getAttribute("data-cols") === "3" && rows3.length === 2 && rows3.every((r) => r.cells.length === 6)
      && kv3.querySelector("td.rh-kv-label > code")?.textContent === "JC" && cells(kv3, "td.rh-kv-text")[3] === "conv. Zhou–Chen–Cheryl"
      && kv3.querySelectorAll("td.rh-pad").length === 4 && kv1.querySelectorAll("td.rh-pad").length === 0,
    rows3.map((r) => r.cells.length).join(","));
  check("blocks: cards, mark from the bold, label from the italic",
    cells(cards, ".rh-card-mark").join("") === "EPH" && cells(cards, ".rh-card-label").join("|") === "Établi|Probable|Hypothèse"
      && cells(cards, ".rh-card-text")[0] === "Fait attesté par une source primaire." && cards.getAttribute("data-cols") === "3");
  check("blocks: cols, one column per item, label above",
    cols.querySelectorAll("tr").length === 1 && cells(cols, ".rh-col-label").join("|") === "Élevé|Moyen"
      && cells(cols, ".rh-col-text")[1] === "Attribution nominative de l'envoi." && norm(cols.querySelector(".rh-block-title")?.textContent) === "Niveau de confiance");
  check("blocks: severity, level and number beside the text",
    sev1.getAttribute("data-level") === "critical" && cells(sev1, ".rh-sev-level")[0] === "critique" && cells(sev1, ".rh-sev-num")[0] === "01"
      && norm(sev1.querySelector(".rh-sev-text")?.textContent) === "Capitalistique. Ouverture de 20 % du capital.");
  check("blocks: severity, accented level word", sev2.getAttribute("data-level") === "high" && cells(sev2, ".rh-sev-num")[0] === "04");
  check("blocks: severity without level nor number",
    !sev3.hasAttribute("data-level") && !sev3.querySelector(".rh-sev-level, .rh-sev-num") && cells(sev3, ".rh-sev-text")[0] === "Sans niveau ni numéro.");
  check("blocks: a title equal to the type is Obsidian's default, dropped", !kv4.querySelector(".rh-block-title"));
  check("blocks: severity words", severityLevel("Élevée") === "high" && severityLevel("CRITICAL") === "critical" && severityLevel("modérée") === "moderate"
    && severityLevel("faible") === "low" && severityLevel("urgent") === null && severityLevel("") === null);

  const rhNested = new DOMParser().parseFromString(`<!DOCTYPE html><html><body><div class="callout" data-callout="cards" data-callout-metadata=""><div class="callout-title"><div class="callout-title-inner">Cards</div></div><div class="callout-content"><p>Intro</p><ul><li><strong>A</strong> <em>Un</em> x</li><li><strong>B</strong> y</li></ul><div class="callout" data-callout="memo" data-callout-metadata=""><div class="callout-title"><div class="callout-title-inner">Memo</div></div><div class="callout-content"><p>Dedans</p></div></div></div></div></body></html>`, "text/html").body;
  shapeBlocks(rhNested);
  const nc = rhNested.querySelector(".rh-cards");
  check("blocks: cards without a count take one column per item, text before the list kept, a block inside a block",
    nc?.getAttribute("data-cols") === "2" && nc.firstElementChild?.nodeName === "P" && nc.querySelector(":scope > .rh-memo")?.textContent === "Dedans"
      && cells(nc, ".rh-card-label").join("|") === "Un" && cells(nc, ".rh-card-text")[1] === "y", rhNested.innerHTML);

  const plain = "<p>Rien</p>";
  const merged = buildMergedHtml([{ title: "A", bodyHtml: sample }], "M", base, NO_ASSETS, vars);
  check("blocks: built in a single note and in a merge",
    buildHtml(sample, "T", base, NO_ASSETS, vars).includes('class="rh-block rh-kv"') && merged.includes('class="rh-block rh-kv"') && !merged.includes('data-callout="kv"'));
  check("blocks: a body without callouts is left as it is", buildHtml(plain, "T", base, NO_ASSETS, vars).includes("<p>Rien</p>"));
  check("blocks: severity colors reach the stylesheet",
    ["critical", "high", "moderate", "low"].every((l) => PRINT_CSS.includes(`table.rh-severity[data-level="${l}"] { --rh-sev: var(--rh-sev-${l}); }`)));
}

// 12. L11: late renders. MarkdownRenderer.render() resolves before a code block
// processor that fills its element later; the host is serialized once its DOM
// has been still for a while (settle.ts).
async function settleTests() {
  const { window: w } = new JSDOM("<div id=h><p>x</p></div>");
  const host = w.document.getElementById("h")!;
  const later = (ms: number, f: () => void) => w.setTimeout(f, ms);
  const timed = async (p: Promise<string>) => {
    const t0 = Date.now();
    const how = await p;
    return { how, ms: Date.now() - t0 };
  };

  const still = await timed(waitForQuiet(host, { quietMs: 40, capMs: 1000 }));
  check("L11: a still host settles after the quiet time", still.how === "quiet" && still.ms >= 35 && still.ms < 300, JSON.stringify(still));

  const p0 = host.appendChild(w.document.createElement("p"));
  p0.textContent = "pending";
  later(0, () => { p0.textContent = "LATE-0"; });
  const zero = await timed(waitForQuiet(host, { quietMs: 40, capMs: 1000 }));
  check("L11: a 0 ms render is waited for", zero.how === "quiet" && host.textContent!.includes("LATE-0"), JSON.stringify(zero));

  let n = 0;
  const chain = () => { host.setAttribute("data-step", String(++n)); if (n < 5) later(25, chain); };
  later(0, chain);
  const chained = await timed(waitForQuiet(host, { quietMs: 40, capMs: 1000 }));
  check("L11: a render that keeps changing the DOM is waited for to its end", chained.how === "quiet" && n === 5, `n=${n} ${JSON.stringify(chained)}`);

  const span = host.appendChild(w.document.createElement("span"));
  const ticker = w.setInterval(() => { span.textContent = String(Date.now()); }, 10);
  const endless = await timed(waitForQuiet(host, { quietMs: 40, capMs: 150 }));
  w.clearInterval(ticker);
  check("L11: a DOM that never stops changing stops at the cap", endless.how === "cap" && endless.ms >= 140 && endless.ms < 500, JSON.stringify(endless));

  // The limit, stated: a render that starts after the quiet time is lost.
  const p1 = host.appendChild(w.document.createElement("p"));
  later(150, () => { p1.textContent = "TOO-LATE"; });
  const missed = await timed(waitForQuiet(host, { quietMs: 40, capMs: 1000 }));
  check("L11: a render that starts after the quiet time is not waited for", missed.how === "quiet" && !host.textContent!.includes("TOO-LATE"), JSON.stringify(missed));
  await new Promise((r) => setTimeout(r, 150));
  w.close();

  // Obsidian's reading view (1.15): bulleted task, no bullet, the box in its
  // place; numbered task, the number kept, the box after it.
  check("tasks: a bulleted task item prints its checkbox in place of the bullet, a numbered one keeps its number",
    /(^|\n)ul > li\.task-list-item\s*\{\s*list-style:\s*none;\s*\}/.test(PRINT_CSS) && !/(^|[\s,}])li\.task-list-item\s*\{/.test(PRINT_CSS.replace(/ul > li\.task-list-item/g, "")));
  check("L11: the toolbar of an embedded base is not printed",
    /\.bases-header\s*,\s*\.bases-search-row\s*\{\s*display:\s*none;/.test(PRINT_CSS));
}

// Gallery tiles of the theme editor (src/tiles.ts): one small document per
// value of a field the stylesheet reads through a closed list. No script, and
// the value really set; tests/render checks that each one shows.
{
  const all = galleries();
  check("tiles: a gallery for every variant and mapped enum", all.length >= 25 && all.every((g) => g.values.length >= 2), String(all.length));
  const unsampled = all.filter((g) => !hasSample(g.key)).map((g) => g.key);
  check("tiles: every gallery has a sample", unsampled.length === 0, unsampled.join(", "));
  check("tiles: no tile for a field without a gallery", !hasGallery("pageSize") && buildTile(createBlankTheme(), "pageSize", "A4") === "");
  const problems: string[] = [];
  for (const theme of [createBlankTheme(), ...BUILTIN_THEMES]) {
    for (const g of all) {
      for (const v of g.values) {
        const html = buildTile(theme, g.key, v);
        const def = fieldDef(g.key);
        const where = `${theme.id} ${g.key}=${v}`;
        if (scriptTags(html) !== 0) problems.push(`${where}: script`);
        if (/script-src/.test(html) || !html.includes("default-src 'none'")) problems.push(`${where}: policy`);
        if ((html.match(/<\/style/gi) ?? []).length !== 1) problems.push(`${where}: style`);
        if (def.kind === "enum" && def.variant && !html.includes(` data-rh-${def.variant}="${v}"`)) problems.push(`${where}: attribute`);
        if (def.kind === "enum" && def.css && !html.includes(`  ${def.css.var}: ${def.css.map[v]};`)) problems.push(`${where}: property`);
      }
    }
  }
  check("tiles: no script, no script-src, one stylesheet, the value set", problems.length === 0, problems.slice(0, 5).join("; "));
  const trapped = buildTile({ ...createBlankTheme(), customCss: PAYLOAD, name: PAYLOAD }, "codeStyle", "light");
  // The trap stays text inside the stylesheet (`</` rewritten): no element outside it.
  check("tiles: a trapped theme stays inert", scriptTags(trapped) === 0 && styleEnds(trapped) === 1 && trapped.includes("<\\/style><script>"));
  const numbered = { ...createBlankTheme(), numberHeadings: true };
  check("tiles: headings numbered as in a document, not the contents title",
    buildTile(numbered, "h2Color", "accent").includes('class="rhino-heading-num">1. </span>Findings')
      && !/rhino-heading-num">[^<]*<\/span>Contents/.test(buildTile(numbered, "tocStyle", "leaders")));
}

// Live preview (core of the theme editor): a field declared `paint` must only
// change the theme's :root block or the attributes of <html>, which the
// preview sets in place on a laid-out document. Checked field by field on
// themes with every part of the page turned on, so a value baked into the
// cover, the watermark script or a margin box would show.
{
  const fieldsOf = (t: PdfTheme) => t as unknown as Record<string, unknown>;
  /** A theme with every boolean on and every text set: every part rendered. */
  const allOn = (base: PdfTheme): PdfTheme => {
    const t = fieldsOf(JSON.parse(JSON.stringify(base)) as PdfTheme);
    for (const key of THEME_KEYS) {
      const def = fieldDef(key);
      if (def.kind === "boolean") t[key] = true;
      if (def.kind === "text") t[key] = `${key} {page} / {pages} {section}`;
    }
    t.watermarkText = "DRAFT";
    return t as unknown as PdfTheme;
  };
  const noNonce = (html: string) => html.replace(/[0-9a-f]{32}/g, "N");
  const rootBlock = (t: PdfTheme) =>
    `:root {\n${Object.entries(themeStyle(sanitizeTheme(t, createBlankTheme()).theme).vars).map(([n, v]) => `  ${n}: ${v};`).join("\n")}\n}`;
  /** The document without the parts the preview may set in place. */
  const rest = (t: PdfTheme): string | null => {
    const html = noNonce(buildHtml(body, "T", t, NO_ASSETS, vars, [{ label: "Author", value: "A" }]));
    const block = rootBlock(t);
    if (!html.includes(block)) return null;
    return html.replace(block, "ROOT").replace(/<html[^>]*>/, "<html>");
  };

  const paintKeys = THEME_KEYS.filter((k) => fieldDef(k).effect === "paint");
  check("paint: the registry declares paint fields", paintKeys.length > 20, String(paintKeys.length));
  // applyThemeStyle() sets, never removes: an enum value with no entry in its
  // map would leave the previous value in place on the document.
  const unmapped = paintKeys.flatMap((k) => {
    const def = fieldDef(k);
    return def.kind === "enum" && def.css ? def.values.filter((v) => !(v in def.css!.map)).map((v) => `${k}=${v}`) : [];
  });
  check("paint: every value of a mapped paint enum has a CSS value", unmapped.length === 0, unmapped.join(", "));
  const seen = new Map<string, string>();
  const shared: string[] = [];
  for (const key of THEME_KEYS) {
    for (const name of Object.keys(themeStyle(createBlankTheme(), [key]).vars)) {
      if (seen.has(name)) shared.push(`${name}: ${seen.get(name)} and ${key}`);
      seen.set(name, key);
    }
  }
  check("paint: no two fields write the same custom property", shared.length === 0, shared.join(", "));

  for (const base of [allOn(createBlankTheme()), allOn(BUILTIN_THEMES.find((t) => t.id === "dossier")!)]) {
    const before = rest(base);
    check(`paint (${base.name}): the :root block is found in the document`, before !== null);
    const leaks: string[] = [];
    const unchanged: string[] = [];
    for (const key of paintKeys) {
      const next = { ...base, [key]: offValue(key, fieldsOf(base)[key]) } as PdfTheme;
      if (changeEffect(base, next) !== "paint") { unchanged.push(key); continue; }
      if (rest(next) !== before) leaks.push(key);
    }
    check(`paint (${base.name}): every paint field takes an off-default value`, unchanged.length === 0, unchanged.join(", "));
    check(`paint (${base.name}): a paint field changes only :root and <html> attributes`, leaks.length === 0, leaks.join(", "));
  }

  const blank = createBlankTheme();
  check("changeEffect: the same theme is no change", changeEffect(blank, createBlankTheme()) === null);
  check("changeEffect: a color is paint", changeEffect(blank, { ...blank, primaryColor: "#123456" }) === "paint");
  check("changeEffect: a margin is layout", changeEffect(blank, { ...blank, margins: { ...blank.margins, top: "31mm" } }) === "layout");
  check("changeEffect: the cover is structure", changeEffect(blank, { ...blank, showCover: !blank.showCover }) === "structure");
  check("changeEffect: the strongest effect wins", changeEffect(blank, { ...blank, primaryColor: "#123456", showCover: !blank.showCover }) === "structure");
  check("changeEffect: a value the renderer resets is no change",
    changeEffect(blank, { ...blank, primaryColor: "red;} body{display:none" }) === null);
  check("canPaint: a color on the same layout", canPaint(blank, { ...blank, accentColor: "#123456" }));
  check("canPaint: not a margin", !canPaint(blank, { ...blank, margins: { ...blank.margins, top: "31mm" } }));
  const ownVar = { ...blank, customCss: ":root { --rh-primary: #ff0000; }" };
  check("canPaint: not when the theme's stylesheet declares a theme property",
    !canPaint(ownVar, { ...ownVar, primaryColor: "#123456" }));
  check("canPaint: a stylesheet that only reads theme properties is fine",
    canPaint({ ...blank, customCss: "h1 { color: var(--rh-accent); }" }, { ...blank, customCss: "h1 { color: var(--rh-accent); }", primaryColor: "#123456" }));

  const style = paintStyle({ ...blank, primaryColor: "#123456", codeStyle: "light" } as PdfTheme);
  check("paintStyle: paint fields only", style.vars["--rh-primary"] === "#123456" && !Object.keys(style.vars).some((n) => /margin|size$/.test(n) && n !== "--rh-watermark-size" && n !== "--rh-running-size"),
    Object.keys(style.vars).join(" "));
  check("paintStyle: paint variants as attributes", style.attrs["data-rh-code"] === "light" && !("data-rh-table" in style.attrs), JSON.stringify(style.attrs));

  const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>", { runScripts: "outside-only" });
  applyThemeStyle(dom.window.document.documentElement, style);
  const root = dom.window.document.documentElement;
  check("applyThemeStyle: sets properties and attributes",
    root.style.getPropertyValue("--rh-primary") === "#123456" && root.getAttribute("data-rh-code") === "light");
  const dom2 = new JSDOM("<!DOCTYPE html><html><body></body></html>", { runScripts: "outside-only" });
  const hostile = { vars: { "--rh-primary": "\"</script><script>window.__pwn=1</script>" }, attrs: { "data-rh-code": "\"); window.__pwn = 2; (\"" } };
  const ran = dom2.window.eval(applyThemeStyleScript(hostile)) as unknown;
  const w2 = dom2.window as unknown as { __pwn?: unknown };
  check("applyThemeStyleScript: values are data, never code",
    ran === true && w2.__pwn === undefined && dom2.window.document.documentElement.getAttribute("data-rh-code") === hostile.attrs["data-rh-code"]
      && !applyThemeStyleScript(hostile).includes("</script"));
}

// Click to select (src/pick.ts). The document mimics a laid-out one: paged.js's
// margin boxes, both covers, contents, legal notice, footnotes and every
// component. data-want: the field a click must select, or "group:<heading>".
{
  const W = (want: string) => `data-want="${want}"`;
  const PICK_DOC = `<!DOCTYPE html><html><body>
<div class="pagedjs_page">
  <div class="pagedjs_margin-top" ${W("headerRule")}>
    <div class="pagedjs_margin pagedjs_margin-top-left" ${W("headerLeft")}><div class="rh-zone rh-zone-top-left"><span class="rh-zone-text" ${W("headerLeft")}>T</span></div></div>
    <div class="pagedjs_margin pagedjs_margin-top-center" ${W("headerCenter")}><div class="rh-zone rh-zone-top-center" ${W("headerCenter")}></div></div>
    <div class="pagedjs_margin pagedjs_margin-top-right" ${W("headerRight")}><div class="rh-zone rh-zone-top-right" ${W("headerRight")}></div></div>
  </div>
  <div class="pagedjs_margin-bottom" ${W("footerRule")}>
    <div class="pagedjs_margin pagedjs_margin-bottom-left" ${W("footerLeft")}><div class="rh-zone rh-zone-bottom-left" ${W("footerLeft")}></div></div>
    <div class="pagedjs_margin pagedjs_margin-bottom-center" ${W("footerCenter")}><div class="rh-zone rh-zone-bottom-center" ${W("footerCenter")}></div></div>
    <div class="pagedjs_margin pagedjs_margin-bottom-right" ${W("footerRight")}><div class="rh-zone rh-zone-bottom-right" ${W("footerRight")}></div></div>
  </div>
  <div class="pagedjs_margin pagedjs_margin-top-left"><div class="running-header-text" ${W("headerText")}>T</div></div>
  <div class="pagedjs_margin pagedjs_margin-top-right"><div class="running-header-logo"><img ${W("showHeaderLogo")}></div></div>
  <div class="pagedjs_margin pagedjs_margin-top-center"><div class="running-classification" ${W("classificationText")}>C</div></div>
  <div class="pagedjs_margin pagedjs_margin-bottom-center"><div class="running-footer"><span class="page-num" ${W("showPagination")}></span></div></div>
  <div class="pagedjs_margin pagedjs_margin-left" ${W("margins")}></div>
  <div class="pagedjs_area" ${W("margins")}>
    <div class="rhino-watermark" ${W("watermarkText")}>DRAFT</div>
    <div class="pagedjs_page_content" ${W("bodyFont")}>
      <div class="cover rh-cover-page cover-band" ${W("coverTemplate")}>
        <img class="cover-image" ${W("coverImagePath")}>
        <div class="cover-head"><div class="cover-top"><div><img class="cover-logo" ${W("logoPath")}><div class="cover-header" ${W("coverHeader")}>H</div></div><div class="cover-stamp" ${W("classificationText")}>S</div></div>
          <div class="cover-eyebrow" ${W("coverEyebrow")}>E</div><div class="cover-title" ${W("coverTemplate")}>Title</div></div>
        <div class="cover-main"><div class="cover-subtitle" ${W("subtitle")}>S</div><div class="cover-meta"><span class="cover-meta-label" ${W("coverInfoFields")}>A</span></div></div>
        <div class="cover-foot" ${W("coverFooter")}>F</div>
      </div>
      <div class="cover"><img ${W("logoPath")}><h1 ${W("coverTemplate")}>Title</h1><div class="subtitle" ${W("subtitle")}>S</div>
        <table class="cover-info"><tr><th ${W("coverInfoFields")}>A</th><td ${W("coverInfoFields")}>B</td></tr></table></div>
      <div class="toc"><h2 ${W("tocTitle")}>Contents</h2><ul><li class="toc-h3"><a href="#a" ${W("tocStyle")}><span class="rhino-heading-num" ${W("tocStyle")}>1.</span> A</a></li></ul></div>
      <div>
        <h1 ${W("group:Heading 1")}>A</h1>
        <h2 ${W("group:Heading 2")}><span class="rhino-heading-num" ${W("numberHeadings")}>1.1</span> B</h2>
        <h3 ${W("group:Heading 3")}>C</h3><h4 ${W("group:Heading 4")}>D</h4><h5 ${W("headingFont")}>E</h5><h6 ${W("headingFont")}>F</h6>
        <p ${W("bodyFont")}>Text <code ${W("codeFont")}>x</code> <a href="https://example.com" ${W("linkColor")}>link <code ${W("codeFont")}>y</code></a> <span class="rh-date" ${W("bodyFont")}>2026-12-09</span> <span class="internal-link rh-unlinked" ${W("internalLinks")}>note</span></p>
        <p><img ${W("imageCaptions")}><span class="rh-caption" ${W("imageCaptions")}>Figure</span></p>
        <pre ${W("codeStyle")}><code ${W("codeStyle")}><span class="token comment" ${W("codeStyle")}>// c</span></code></pre>
        <blockquote ${W("quoteStyle")}><p ${W("quoteStyle")}>Q</p></blockquote>
        <div class="callout" data-callout="note" ${W("calloutStyle")}><div class="callout-title" ${W("calloutStyle")}>N</div><div class="callout-content"><p ${W("calloutStyle")}>c</p>
          <table><tbody><tr><td ${W("tableStyle")}>t</td></tr></tbody></table></div></div>
        <hr ${W("ruleStyle")}>
        <table ${W("tableStyle")}><thead ${W("tableHeader")}><tr><th ${W("tableHeader")}>H</th></tr></thead><tbody><tr><td ${W("tableStyle")}><a href="#b" ${W("linkColor")}>l</a></td></tr></tbody></table>
        <ol ${W("listNumberStyle")}><li ${W("listNumberStyle")}><p ${W("listNumberStyle")}>one</p><ul><li ${W("bulletStyle")}>a</li></ul></li></ol>
        <ul class="contains-task-list"><li class="task-list-item" ${W("bulletStyle")}><input type="checkbox" class="task-list-item-checkbox" ${W("bulletStyle")}>t</li></ul>
        ${["critical", "high", "moderate", "low"].map((l) => `<table class="rh-block rh-severity rh-block-table" data-level="${l}"><tbody><tr><td class="rh-sev-label"><span class="rh-sev-num" ${W(`severity${l[0].toUpperCase()}${l.slice(1)}`)}>01</span></td><td class="rh-sev-text"><p ${W(`severity${l[0].toUpperCase()}${l.slice(1)}`)}>x</p></td></tr></tbody></table>`).join("")}
        <table class="rh-block rh-severity rh-block-table"><tbody><tr><td ${W("group:Blocks")}>no level</td></tr></tbody></table>
        <div class="rh-block rh-cards" ${W("cardColors")}><table class="rh-block-table"><tbody><tr><td data-tone="2" ${W("cardColors")}><div class="rh-card-text" ${W("cardColors")}>c</div></td></tr></tbody></table></div>
        <div class="rh-block rh-kv" ${W("group:Blocks")}><div class="rh-block-title" ${W("group:Blocks")}>K</div><table class="rh-block-table"><tbody><tr><td class="rh-kv-code" ${W("group:Blocks")}><code ${W("codeFont")}>ID</code></td><td class="rh-kv-text" ${W("group:Blocks")}>v <a href="#c" ${W("linkColor")}>l</a></td></tr></tbody></table></div>
        <div class="rh-block rh-lead"><p ${W("group:Blocks")}>Lead</p></div>
        <div class="legal-footer" ${W("legalText")}><div class="legal-title" ${W("legalTitle")}>L</div>text</div>
        <p>Call<sup class="footnote-ref" ${W("footnotes")}><a href="#fn-1" ${W("footnotes")}>[1]</a></sup>, at the foot<a class="rh-fn" data-footnote-call="r1" ${W("footnotes")}></a>, a URL<a class="rhino-footnote" data-footnote-call="r2" ${W("urlDisplay")}></a></p>
        <section class="footnotes" ${W("footnotes")}><hr ${W("footnotes")}><ol><li ${W("footnotes")}><p>n <a href="#r" ${W("footnotes")}>↩</a></p></li></ol></section>
      </div>
      <div class="pagedjs_footnote_area" ${W("footnotes")}><div class="pagedjs_footnote_content" ${W("footnotes")}><div class="pagedjs_footnote_inner_content">
        <span class="rh-fn" data-note="footnote" ${W("footnotes")}>Note <a href="#x" ${W("footnotes")}>l</a></span><span class="rhino-footnote" data-note="footnote" ${W("urlDisplay")}>https://x</span>
      </div></div></div>
    </div>
  </div>
</div>
<div class="pagedjs_pages"><p ${W("null")}>Between two pages.</p></div>
</body></html>`;
  const dom = new JSDOM(PICK_DOC, { runScripts: "outside-only" });
  const doc = dom.window.document;
  const name = (p: Pick | null) => (p ? (p.field ?? `group:${p.group}`) : "null");
  const wanted = Array.from(doc.querySelectorAll("[data-want]"));
  const wrong = wanted.filter((el) => name(pickTarget(el)) !== el.getAttribute("data-want"))
    .map((el) => `<${el.nodeName.toLowerCase()} ${el.getAttribute("class") ?? ""}> → ${name(pickTarget(el))}, want ${el.getAttribute("data-want")}`);
  check(`pick: each element selects its field (${wanted.length} elements)`, wrong.length === 0, wrong.join("; "));
  check("pick: nothing outside the body", pickTarget(doc.documentElement) === null);

  const all = Array.from(doc.querySelectorAll("*"));
  const used = new Set(all.map((el) => pickRuleOf(el)));
  const rules = [...PICK_RULES.contexts, ...PICK_RULES.elements];
  const unused = rules.filter((r) => !used.has(r)).map((r) => r[0]);
  check("pick: every rule selects something (none shadowed)", unused.length === 0, unused.join(", "));

  const headings = new Set(EDITOR_GROUPS.map((g) => g.heading));
  const lost = rules.filter(([, to]) => (typeof to === "string" ? !EDITOR_GROUPS.some((g) => g.fields.includes(to)) : !headings.has(to.group)));
  check("pick: every target is in the editor", lost.length === 0, lost.map((r) => r[0]).join(", "));
  check("pick: a field's group comes from EDITOR_GROUPS", groupOf("tableStyle") === "Components" && groupOf("primaryColor") === null);

  // The script that runs in the preview picks exactly what pickTarget picks.
  const logged: string[] = [];
  const win = dom.window as unknown as { console: { debug: (s: string) => void }; eval: (s: string) => unknown };
  win.console.debug = (line: string) => logged.push(line);
  const installed = win.eval(pickScript());
  win.eval(pickScript());
  const differ: string[] = [];
  let navigable = 0;
  for (const el of all) {
    const before = logged.length;
    const kept = el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true }));
    if (kept) navigable++;
    const want = pickTarget(el);
    const got = logged.slice(before);
    const expected = want ? [PICK_PREFIX + JSON.stringify(want)] : [];
    if (JSON.stringify(got) !== JSON.stringify(expected)) differ.push(`<${el.nodeName.toLowerCase()}>: ${got.join(" ")} vs ${expected.join(" ")}`);
  }
  check("pickScript: picks what pickTarget picks, once per click", installed === true && differ.length === 0, differ.slice(0, 5).join("; "));
  check("pickScript: no click keeps its default action (a link never navigates)", navigable === 0, String(navigable));
  check("pickScript: no markup in the script", !pickScript().includes("</"));
  const back = logged.map(parsePick);
  check("parsePick: reads back every line the script logged", logged.length > 0 && back.every((p, i) => p && PICK_PREFIX + JSON.stringify(p) === logged[i]));
  const forged = [
    "hello", PICK_PREFIX, PICK_PREFIX + "{", PICK_PREFIX + "null", PICK_PREFIX + "[]",
    PICK_PREFIX + JSON.stringify({ field: "__proto__", group: null }),
    PICK_PREFIX + JSON.stringify({ field: "notAField", group: "Components" }),
    PICK_PREFIX + JSON.stringify({ field: "tableStyle", group: "Watermark" }),
    PICK_PREFIX + JSON.stringify({ field: null, group: "No such group" }),
    PICK_PREFIX + JSON.stringify({ field: null, group: null }),
  ];
  check("parsePick: a forged or broken line is ignored", forged.every((l) => parsePick(l) === null), forged.filter((l) => parsePick(l) !== null).join(" | "));
}

// The theme editor's draft (src/theme-draft.ts).
{
  const stored = [{ ...createBlankTheme(), id: "t1", name: "Mine", customFonts: [{ family: "Inter", path: "f/Inter.woff2", weight: "400", style: "normal" as const }] }];
  const file = () => JSON.stringify(stored.map(storedTheme));
  const before = file();
  let clock = 0;
  const d = new ThemeDraft(stored[0], () => clock);
  // What the settings tab's rows do to the theme they are given, on the draft's values.
  const m = d.theme.margins as Record<string, string>;
  m.top = "99mm";
  (d.theme.customFonts[0] as { family: string }).family = "Leaked";
  check("draft: a deep copy, an in-place change never reaches the stored theme", file() === before);
  // Undo the leak above through set(), as the editor would never do it in place.
  d.set("margins", { ...stored[0].margins });
  d.set("customFonts", stored[0].customFonts);

  const d2 = new ThemeDraft(stored[0], () => clock);
  check("draft: clean when opened", !d2.dirty && !d2.canUndo);
  check("draft: setting the same value changes nothing", d2.set("primaryColor", stored[0].primaryColor) === false && !d2.canUndo);
  d2.set("primaryColor", "#a11111"); clock += 100;
  d2.set("primaryColor", "#a22222"); clock += 100;
  d2.set("primaryColor", "#a33333"); clock += MERGE_MS + 1;
  d2.set("primaryColor", "#444444"); clock += 100;
  d2.set("margins", { ...stored[0].margins, top: "30mm" }); clock += 100;
  d2.set("name", "Renamed");
  check("draft: keystrokes of one field merge, another field or a pause starts a step",
    JSON.stringify(d2.undo()) === '["name"]' && JSON.stringify(d2.undo()) === '["margins"]' && d2.theme.primaryColor === "#444444"
      && JSON.stringify(d2.undo()) === '["primaryColor"]' && d2.theme.primaryColor === "#a33333"
      && JSON.stringify(d2.undo()) === '["primaryColor"]' && d2.theme.primaryColor === stored[0].primaryColor && !d2.canUndo);
  check("draft: undo all = the stored theme to the byte", !d2.dirty && JSON.stringify(storedTheme(d2.theme)) === JSON.stringify(storedTheme(stored[0])));
  d2.redo(); d2.redo(); d2.redo();
  check("draft: redo, oldest undone step first", d2.theme.primaryColor === "#444444" && d2.theme.margins.top === "30mm" && d2.theme.name === "Mine" && d2.canRedo);
  d2.set("bodyFontSize", 13);
  check("draft: a new edit drops the redo branch", !d2.canRedo);
  clock += 100;
  d2.set("primaryColor", "#555555");
  d2.seal();
  d2.set("primaryColor", "#666666");
  d2.undo();
  check("draft: a sealed step takes no more keystrokes", d2.theme.primaryColor === "#555555");
  d2.set("primaryColor", "#777777"); clock += 10;
  d2.set("primaryColor", "#555555");
  check("draft: typed back to the start, the step is gone", d2.theme.primaryColor === "#555555" && d2.undo().length === 1 && d2.theme.primaryColor === "#444444");

  const keys = d2.revert();
  check("draft: revert = the stored theme, as one step", !d2.dirty && keys.length >= 2 && JSON.stringify(storedTheme(d2.theme)) === JSON.stringify(storedTheme(stored[0])));
  d2.undo();
  check("draft: revert can be undone", d2.dirty && d2.theme.margins.top === "30mm");
  check("draft: nothing written before save", file() === before && !d2.changedElsewhere(stored[0]));

  const order = Object.keys(stored[0]).join();
  const held = stored[0], heldFonts = stored[0].customFonts;
  d2.set("customFonts", [{ family: "Spectral", path: "f/S.woff2", weight: "700", style: "italic" }]);
  check("draft: save writes by id, keys in the stored order, clean after", d2.saveInto(stored) && Object.keys(stored[0]).join() === order
    && stored[0].margins.top === "30mm" && !d2.dirty && file() !== before);
  check("draft: save writes in place (an open settings page keeps its objects)",
    stored[0] === held && stored[0].customFonts === heldFonts && heldFonts.length === 1 && heldFonts[0].family === "Spectral");
  d2.set("primaryColor", "#888888");
  stored[0].primaryColor = "#999999"; // the settings tab, meanwhile
  check("draft: a change made elsewhere is seen", d2.changedElsewhere(stored[0]));
  check("draft: no theme of that id, nothing saved", !d2.saveInto([]) && d2.dirty);
  d2.markSaved();
  check("draft: marked saved, clean, undo kept, revert goes back to it", !d2.dirty && d2.canUndo && d2.revert().length === 0);
}

// --- Exporting a note in the editor: the three ways out ----------------------
{
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const base = { ...createBlankTheme(), id: "custom-base", name: "Base", coverInfoFields: ["author"] } as PdfTheme;
  const baseBefore = JSON.stringify(base);
  const prev = { primaryColor: "#aa0000", coverInfo: ["case"], zzUnknown: 1, theme: "custom-base", showToc: true };
  const config = validateDocConfig(prev);
  const start = noteTheme(base, config);
  check("note: the draft starts from theme + note", start.primaryColor === "#aa0000" && start.showToc === true
    && JSON.stringify(start.coverInfoFields) === '["case"]' && JSON.stringify(base) === baseBefore);
  check("note: the keys the note sets, its cover info list included", JSON.stringify(noteKeys(config)) === JSON.stringify([...Object.keys(config.overrides), "coverInfoFields"]));

  // No edit: nothing written to the note, nothing to the theme.
  check("note: save to note with no edit writes nothing",
    noteBlock({ prev, draft: start, saved: start, base, config }).block === null);
  check("note: save to theme with no edit writes nothing", Object.keys(themePatch(start, start)).length === 0);

  // An edit: the note keeps its keys, unknown and in order; the theme gets only the edit.
  const draft = { ...clone(start), accentColor: "#00bb00", margins: { ...start.margins, top: "31mm" } };
  const { block, themeOnly } = noteBlock({ prev, draft, saved: start, base, config });
  check("note: save to note keeps the block's keys and order, adds the edit",
    JSON.stringify(Object.keys(block ?? {})) === JSON.stringify(["primaryColor", "coverInfo", "zzUnknown", "theme", "showToc", "accentColor", "margins"])
      && block?.accentColor === "#00bb00" && JSON.stringify(block?.margins) === '{"top":"31mm"}' && themeOnly.length === 0, JSON.stringify(block));
  const patch = themePatch(draft, start);
  check("note: save to theme takes the edit only, never a value the note sets",
    JSON.stringify(Object.keys(patch)) === JSON.stringify(["accentColor", "margins"]) && !("primaryColor" in patch), JSON.stringify(patch));

  // An edit of a value the note sets: saved to the theme, the note still wins.
  const recolored = { ...clone(start), primaryColor: "#0000cc" };
  check("note: a theme value the note overrides is named", JSON.stringify(setByNote(themePatch(recolored, start), config)) === '["primaryColor"]');

  // Theme-only fields: not in the block, named.
  const css = { ...clone(start), customCss: ".x { color: red }" };
  const cssOnly = noteBlock({ prev, draft: css, saved: start, base, config });
  check("note: custom CSS is named, not written to the note", cssOnly.block === null && JSON.stringify(cssOnly.themeOnly) === '["customCss"]');

  // A theme picked by hand is pinned, even without another change.
  const pinned = noteBlock({ prev: {}, draft: noteTheme(base, validateDocConfig({})), saved: noteTheme(base, validateDocConfig({})), base, config: validateDocConfig({}), pinThemeId: "custom-base" });
  check("note: a theme picked by hand is pinned", JSON.stringify(pinned.block) === '{"theme":"custom-base"}', JSON.stringify(pinned.block));

  // The cover info list: written when it differs from the theme's, even empty; dropped when equal.
  const none = noteBlock({ prev: {}, draft: { ...clone(start), coverInfoFields: [] }, saved: start, base, config: validateDocConfig({}) });
  check("note: an empty cover info list is written", JSON.stringify(none.block?.coverInfo) === "[]", JSON.stringify(none.block));
  const back = noteBlock({ prev: { coverInfo: ["case"] }, draft: { ...clone(start), coverInfoFields: ["author"] },
    saved: { ...clone(start), coverInfoFields: ["case"] }, base, config: validateDocConfig({ coverInfo: ["case"] }) });
  check("note: a cover info list back to the theme's is dropped", back.block !== null && !("coverInfo" in back.block), JSON.stringify(back.block));

  // In place, lists spliced.
  const held = base.coverInfoFields;
  applyPatchInPlace(base, { coverInfoFields: ["case"], accentColor: "#123456" });
  check("note: a patch is written in place", base.coverInfoFields === held && held[0] === "case" && base.accentColor === "#123456");
}

// Links between notes (2.0): until then every one pointed into the export's
// temporary folder. Obsidian 1.15's markup, as renderNoteHtml annotates it.
{
  const A = (href: string, text: string, attrs = "") =>
    `<a class="internal-link" href="${href}" data-href="${href}" target="_blank" rel="noopener nofollow"${attrs}>${text}</a>`;
  const note =
    `<h2 data-heading="Phase 1 : test">Phase 1 : test</h2>` +
    `<p>${A("#Phase 1 : test", "same", ` data-rh-self="" data-rh-heading="Phase 1 : test"`)} ` +
    `${A("#Phase 1 : test", "bare")} ` +
    `${A("links-probe#^blk1", "block", ` data-rh-self=""`)} ` +
    `${A("Start here", "other", ` data-rh-path="Start here.md"`)} ` +
    `<a class="internal-link is-unresolved" href="Nowhere">nowhere</a> ` +
    `<a href="Start here.md" class="internal-link">md</a> <a href="notes/x.html">raw</a> ` +
    `<a href="#person" class="tag">#person</a> <a href="https://example.org" class="external-link">web</a> ` +
    `<a href="mailto:a@b.c">mail</a> <sup class="footnote-ref"><a href="#fn-1" class="footnote-link">1</a></sup></p>` +
    `<section class="footnotes"><ol><li id="fn-1">note</li></ol></section>`;
  const theme = { ...createBlankTheme(), showToc: false, numberHeadings: false };
  const html = buildHtml(note, "T", theme, NO_ASSETS, vars);
  const doc = new JSDOM(html).window.document;
  const hrefs = Array.from(doc.querySelectorAll("body a[href]")).map((a) => a.getAttribute("href") ?? "");
  const h2 = doc.querySelector("h2");
  check("links: [[#heading]] leads to the heading, annotated or bare",
    !!h2?.id && hrefs.filter((h) => h === `#${h2.id}`).length === 2, hrefs.join(" "));
  const bad = hrefs.filter((h) => !/^(https?:|mailto:)/.test(h) && !(h.startsWith("#") && doc.getElementById(h.slice(1))));
  check("links: every link left in the body reaches something", bad.length === 0, bad.join(" "));
  check("links: no link into the temporary folder", !/href="(?!#|https?:|mailto:)/.test(html.slice(html.indexOf("<body"))));
  const unlinked = Array.from(doc.querySelectorAll(".rh-unlinked")).map((s) => s.textContent).join(",");
  check("links: a note outside the document, unresolved, a block, a raw path, a tag become text",
    unlinked === "block,other,nowhere,md,raw,#person", unlinked);
  check("links: a tag keeps its class as text", !!doc.querySelector("span.tag.rh-unlinked"));
  check("links: the annotations are gone from the document", !/data-rh-(path|self|heading)/.test(html));
  check("links: footnotes, web and mail links stay", hrefs.includes("#fn-1") && hrefs.includes("https://example.org") && hrefs.includes("mailto:a@b.c"));
  // A heading with markup: Obsidian resolves the link written as the heading
  // is (data-heading); one written as it displays, or loosely, is found by
  // its text.
  const marked = `<h2 data-heading="Avec [[Start here|un lien]] et *italique*">Avec <span>un lien</span> et <em>italique</em></h2><p>` +
    `${A("#x", "shown", ` data-rh-self="" data-rh-heading="Avec un lien et italique"`)} ${A("#x", "loose", ` data-rh-self="" data-rh-heading="avec un LIEN, et italique"`)} ` +
    `${A("#x", "raw", ` data-rh-self="" data-rh-heading="Avec [[Start here|un lien]] et *italique*"`)} ${A("#x", "none", ` data-rh-self="" data-rh-heading="Autre chose"`)}</p>`;
  // Numbered: the heading's text starts with its number.
  const hdoc = new JSDOM(buildHtml(marked, "T", { ...theme, numberHeadings: true }, NO_ASSETS, vars)).window.document;
  const hid = hdoc.querySelector("h2")?.id;
  const hhref = (t: string) => Array.from(hdoc.querySelectorAll("body a")).find((a) => a.textContent === t)?.getAttribute("href");
  check("links: a heading with markup, as written, as displayed, loosely",
    !!hid && ["shown", "loose", "raw"].every((t) => hhref(t) === `#${hid}`), ["shown", "loose", "raw"].map(hhref).join(" "));
  check("links: a heading the note does not have, in the note itself: text", hhref("none") === undefined);
  const noLinks = "<p>a</p><h2>b</h2>";
  check("links: a body without a link is not serialized again",
    buildHtml(noLinks, "T", theme, NO_ASSETS, vars).includes(noLinks));

  // Merged: a link to another merged note leads to its section, its heading.
  const merged = buildMergedHtml([
    { title: "One", path: "a/One.md", bodyHtml: `<p>${A("Two", "to two", ` data-rh-path="b/Two.md"`)} ${A("Two#Sub", "to sub", ` data-rh-path="b/Two.md" data-rh-heading="Sub"`)} ${A("Gone#Sub", "gone", ` data-rh-path="Gone.md" data-rh-heading="Sub"`)} ${A("Two#Missing", "missing", ` data-rh-path="b/Two.md" data-rh-heading="Missing"`)}</p>` },
    { title: "Two", path: "b/Two.md", bodyHtml: `<h3 data-heading="Sub">Sub</h3><p>${A("One", "back", ` data-rh-path="a/One.md"`)}</p>` },
  ], "M", theme, NO_ASSETS, vars);
  const mdoc = new JSDOM(merged).window.document;
  const link = (text: string) => Array.from(mdoc.querySelectorAll("body a")).find((a) => a.textContent === text)?.getAttribute("href") ?? "";
  const titles = Array.from(mdoc.querySelectorAll(".merged-section-title")).map((h) => h.id);
  const sub = mdoc.querySelector(".merged-section h3")?.id ?? "?";
  check("links: merged, a note leads to its section", link("to two") === `#${titles[1]}` && link("back") === `#${titles[0]}`, `${link("to two")} ${link("back")}`);
  check("links: merged, a heading of another note leads to it", link("to sub") === `#${sub}`, link("to sub"));
  check("links: merged, a heading the note lost leads to the note", link("missing") === `#${titles[1]}`, link("missing"));
  check("links: merged, a note outside the merge is text", link("gone") === "" && mdoc.querySelector(".rh-unlinked")?.textContent === "gone");
}

// Appendices (2.0): the notes the document links to, after it.
{
  const A = (path: string, text: string, heading?: string) =>
    `<a class="internal-link" href="x" data-href="x" data-rh-path="${path}"${heading ? ` data-rh-heading="${heading}"` : ""}>${text}</a>`;
  const appendices = [
    { path: "Entities/People/Clara Voss.md", title: "Clara Voss", group: "People",
      bodyHtml: `<h1>Clara Voss</h1><p>Mandated by ${A("Entities/People/Ines Morel.md", "ines")}, back to ${A("Rapport/R.md", "the report")}, ${A("Rapport/R.md", "phase", "Phase 1")}, ${A("Elsewhere.md", "far")}.</p><h2 data-heading="Relations">Relations</h2>`,
      properties: [{ label: "country", items: [[{ text: "FR" }]] }, { label: "mandate", items: [[{ text: "by " }, { text: "Ines Morel", path: "Entities/People/Ines Morel.md" }], [{ text: "Gone", path: "Gone.md" }]] }] },
    { path: "Entities/People/Ines Morel.md", title: "Ines Morel", group: "People",
      bodyHtml: `<p>${A("Entities/People/Clara Voss.md", "clara", "Relations")}</p>`, properties: [] },
    { path: "Note.md", title: PAYLOAD, group: PAYLOAD,
      bodyHtml: "<p>root</p>", properties: [{ label: PAYLOAD, items: [[{ text: PAYLOAD, path: "Note.md" }]] }] },
  ];
  const main = `<h2 data-heading="Phase 1">Phase 1</h2><p>${A("Entities/People/Clara Voss.md", "clara")} ${A("Entities/People/Clara Voss.md", "relations of clara", "Relations")}</p>`;
  const theme = { ...createBlankTheme(), showToc: true, tocDepth: "h2" as const, numberHeadings: true, pageBreakBeforeH2: true, appendixTitle: "Annexes" };
  const html = buildHtml(main, "R", theme, NO_ASSETS, vars, [], { path: "Rapport/R.md", appendices });
  const doc = new JSDOM(html).window.document;
  const href = (text: string) => Array.from(doc.querySelectorAll("body a")).find((a) => a.textContent === text)?.getAttribute("href") ?? "";
  const titles = Array.from(doc.querySelectorAll(".rh-appendix-title")).map((h) => h.id);
  const relations = doc.querySelector(".rh-appendix-body h2")?.id ?? "?";
  check("appendix: a link to an appended note leads to its title", href("clara") === `#${titles[0]}` && href("ines") === `#${titles[1]}`, `${href("clara")} ${href("ines")}`);
  check("appendix: a heading of an appended note", href("relations of clara") === `#${relations}` && href("clara") !== href("relations of clara"), href("relations of clara"));
  check("appendix: back to the note's start, to its heading",
    href("the report") !== "" && doc.getElementById(href("the report").slice(1))?.closest(".rh-appendices") === null && href("phase") === `#${doc.querySelector("body > h2")?.id}`,
    `${href("the report")} ${href("phase")}`);
  check("appendix: a note not appended is text", href("far") === "" && Array.from(doc.querySelectorAll(".rh-unlinked")).some((s) => s.textContent === "far"));
  const props = Array.from(doc.querySelectorAll(".rh-appendix-props tr")).map((tr) => tr.textContent).join(" | ");
  check("appendix: properties in a kv block, values joined", props.startsWith("countryFR | mandateby Ines Morel, Gone"), props);
  const propLink = doc.querySelector(".rh-appendix-props a")?.getAttribute("href");
  check("appendix: a property's link leads to its appendix", propLink === `#${titles[1]}`, String(propLink));
  check("appendix: the note's own title heading is left out", !Array.from(doc.querySelectorAll(".rh-appendix-body h1")).some((h) => h.textContent === "Clara Voss"));
  check("appendix: the folder above the title", doc.querySelector(".rh-appendix-group")?.textContent === "People");
  const toc = Array.from(doc.querySelectorAll(".toc li")).map((li) => li.textContent?.trim()).join(" | ");
  check("appendix: listed in the contents whatever the depth, not their headings",
    toc === `1. Phase 1 | Annexes | Clara Voss | Ines Morel | ${PAYLOAD}`, toc);
  check("appendix: headings of an appendix are not numbered", !doc.querySelector(".rh-appendices .rhino-heading-num"));
  check("appendix: values from the vault stay text", safe(html) && !html.includes("window.__pwn='pwned'</script>"));
  const css = doc.querySelector("style")?.textContent ?? "";
  check("appendix: each starts a page, the first under the title, their headings never",
    css.includes(".rh-appendix:not([data-first]) { break-before: page") &&
    css.indexOf(".rh-appendices h1, .rh-appendices h2, .rh-appendices h3 { break-before: avoid") > css.lastIndexOf("h2 { break-before: page;"));
  check("appendix: the appendices' title stays text",
    safe(buildHtml(main, "R", { ...theme, appendixTitle: PAYLOAD }, NO_ASSETS, vars, [], { path: "Rapport/R.md", appendices })));
  const bad = Array.from(doc.querySelectorAll("body a[href]")).map((a) => a.getAttribute("href") ?? "")
    .filter((h) => !(h.startsWith("#") && doc.getElementById(h.slice(1))));
  check("appendix: every link reaches something", bad.length === 0, bad.join(" "));
  const none = buildHtml(main, "R", theme, NO_ASSETS, vars, [], { path: "Rapport/R.md", appendices: [] });
  check("appendix: none, no rules", !none.includes("rh-appendices"));
}

// 15. Footnotes at the bottom of the page (2.1), from the HTML Obsidian 1.15
// gives for each syntax (tests/footnotes/obsidian-1.15.html).
{
  const sample = fs.readFileSync(path.join(process.cwd(), "tests/footnotes/obsidian-1.15.html"), "utf8");
  const theme = { ...createBlankTheme(), showToc: false, showCover: false };
  const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
  const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  const end = parse(buildHtml(sample, "T", theme, NO_ASSETS, vars));
  check("footnotes: by default the list at the end, as Obsidian writes it",
    end.querySelectorAll("section.footnotes > ol > li").length === 5 && end.querySelectorAll("sup.footnote-ref").length === 7 &&
    !end.querySelector(".rh-fn") && !buildHtml(sample, "T", theme, NO_ASSETS, vars).includes(".pagedjs_footnote_content::before"));
  const labels = Array.from(end.querySelectorAll("sup.footnote-ref > a")).map((a) => `${a.getAttribute("data-rh-fn")}:${a.textContent}`);
  check("footnotes: at the end, a call labelled by its note's number, drawn by the sheet; no return arrow",
    labels.join(",") === "1:,2:,1:,3:,4:,5:,1:" && !end.querySelector(".footnote-backref") && !end.body.textContent?.includes("\u21a9") &&
      PRINT_CSS.includes('.footnote-ref > a[data-rh-fn]::after { content: "[" attr(data-rh-fn) "]"; }'), labels.join(","));
  const html = buildHtml(sample, "T", { ...theme, footnotes: "page" }, NO_ASSETS, vars);
  // Written out and parsed again, as the export's window does.
  const doc = parse(html);
  const notes = Array.from(doc.querySelectorAll(".rh-fn"));
  check("footnotes: each call becomes its note, the list and the calls go",
    notes.length === 7 && !doc.querySelector("section.footnotes, sup.footnote-ref, .footnote-backref") && !doc.body.textContent?.includes("\u21a9"),
    `${notes.length} ${doc.querySelector("section.footnotes, sup.footnote-ref, .footnote-backref")?.outerHTML ?? ""}`);
  check("footnotes: in the order of the calls, a note called three times thrice",
    notes.map((n) => norm(n.textContent).slice(0, 12)).join("|") ===
      ["Première not", "Note nommée ", "Première not", "Texte de la ", "Note appelée", "Note en plus", "Première not"].join("|"),
    notes.map((n) => norm(n.textContent).slice(0, 12)).join("|"));
  check("footnotes: each note stays where it is called once parsed again",
    notes.map((n) => n.parentElement?.tagName).join(",") === "P,P,P,P,TD,P,LI" &&
      norm(doc.querySelector("blockquote")?.textContent).includes("Deuxième paragraphe indenté de la note. une liste dans la note"),
    notes.map((n) => n.parentElement?.tagName).join(","));
  const phrasing = /^(A|ABBR|B|BR|CODE|DEL|EM|I|IMG|INPUT|MARK|S|SPAN|STRONG|SUB|SUP|U|SVG)$/;
  const blocky = notes.flatMap((n) => Array.from(n.querySelectorAll("*"))).filter((e) => !phrasing.test(e.tagName));
  check("footnotes: nothing but phrasing in a note", blocky.length === 0, blocky.map((e) => e.tagName).join(","));
  // Math (MathJax CHTML), a code block and a callout in a note, a call in a
  // table header: only what would close the paragraph becomes a span.
  const rich = parse(buildHtml(fs.readFileSync(path.join(process.cwd(), "tests/footnotes/obsidian-1.15-rich.html"), "utf8"),
    "T", { ...theme, footnotes: "page" }, NO_ASSETS, vars));
  const [math, code, head] = Array.from(rich.querySelectorAll(".rh-fn"));
  const closing = /^(P|DIV|UL|OL|LI|PRE|BLOCKQUOTE|TABLE|THEAD|TBODY|TR|TD|TH|H[1-6]|HR|SECTION|DETAILS|FIGURE|DL|DD|DT)$/;
  const left = Array.from(rich.querySelectorAll(".rh-fn *")).filter((e) => closing.test(e.tagName)).map((e) => e.tagName);
  check("footnotes: nothing that closes a paragraph in a note, once parsed again", left.length === 0, left.join(","));
  check("footnotes: math kept as MathJax wrote it",
    math?.querySelectorAll("mjx-container mjx-msup").length === 1 && norm(math.textContent).replace(/ /g, "").startsWith("Avec𝑥2+𝑦1"), norm(math?.textContent));
  check("footnotes: a code block and a callout keep their classes",
    !!code?.querySelector(".rh-fn-pre.language-js > code.language-js") && !!code.querySelector("button.copy-code-button") &&
      !!code.querySelector('.rh-fn-div.callout[data-callout="note"] .callout-title-inner'), code?.innerHTML.slice(0, 200));
  check("footnotes: a call in a table header", head?.parentElement?.tagName === "TH" && norm(head.textContent) === "Note d'en-tête de tableau.");
  const cit = notes[5];
  check("footnotes: first paragraph unwrapped, the others and the list as spans",
    cit.firstChild?.nodeType === 3 && cit.querySelectorAll(":scope > .rh-fn-p").length === 1 &&
      cit.querySelectorAll(":scope > .rh-fn-ul > .rh-fn-li").length === 2, cit.innerHTML);
  check("footnotes: inline note keeps its markup", notes[3].querySelector("strong")?.textContent === "gras");
  const ids = Array.from(doc.querySelectorAll("[id]")).map((e) => e.id);
  check("footnotes: no id written twice", new Set(ids).size === ids.length, ids.join(","));
  const bad = Array.from(doc.querySelectorAll("body a[href]")).map((a) => a.getAttribute("href") ?? "")
    .filter((h) => h.startsWith("#") && !doc.getElementById(h.slice(1)));
  check("footnotes: no link to the list left", bad.length === 0, bad.join(" "));
  check("footnotes: the area's rule only with notes at the bottom", html.includes(".pagedjs_footnote_content::before") &&
    PRINT_CSS.includes(".rh-fn {\n  float: footnote;"));
  const url = parse(buildHtml(sample, "T", { ...theme, footnotes: "page", urlDisplay: "footnote" }, NO_ASSETS, vars));
  check("footnotes: a web address in a note is written inline, never a note in a note",
    !url.querySelector(".rh-fn .rhino-footnote") && url.querySelector(".rh-fn .rhino-url")?.textContent === "(https://example.org)" &&
      url.querySelectorAll(".rhino-footnote").length === 0);
  // Two notes merged, their lists named alike: each call finds the list after it.
  const one = (t: string) => `<p>Call<sup class="footnote-ref"><a class="footnote-link" href="#fn-1-x">[1]</a></sup></p>` +
    `<section class="footnotes"><hr><ol><li id="fn-1-x"><p>${t}<a class="footnote-backref footnote-link" href="#fnref-1-x">↩︎</a></p></li></ol></section>`;
  const merged = parse(buildMergedHtml([{ title: "A", bodyHtml: one("Note of A") }, { title: "B", bodyHtml: one("Note of B") }],
    "M", { ...theme, footnotes: "page" }, NO_ASSETS, vars));
  const fr = parse(buildMergedHtml([{ title: "A", bodyHtml: one("Note of A"), language: "fr", hyphenation: "auto" }, { title: "B", bodyHtml: one("Note of B") }],
    "M", { ...theme, footnotes: "page" }, NO_ASSETS, vars)).querySelectorAll(".rh-fn");
  check("footnotes: a merged note's notes keep its language and hyphenation",
    fr[0]?.getAttribute("lang") === "fr" && fr[0]?.getAttribute("data-rh-hyphens") === "auto" && !fr[1]?.hasAttribute("lang"));
  check("footnotes: merged notes keep their own notes",
    Array.from(merged.querySelectorAll(".rh-fn")).map((n) => n.textContent).join("|") === "Note of A|Note of B");
  const withAppendix = parse(buildHtml(one("Note of the report"), "R", { ...theme, footnotes: "page", internalLinks: "appendix" }, NO_ASSETS, vars, [],
    { path: "R.md", appendices: [{ path: "E.md", title: "E", group: "", properties: [], bodyHtml: one("Note of the appendix") }] }));
  check("footnotes: an appendix keeps its own notes",
    Array.from(withAppendix.querySelectorAll(".rh-fn")).map((n) => n.textContent).join("|") === "Note of the report|Note of the appendix" &&
      !withAppendix.querySelector("section.footnotes"));
  // The contents and the bookmarks read a heading without its calls.
  const titled = `<h2 data-heading="Context">Context<sup class="footnote-ref"><a class="footnote-link" href="#fn-1-y">[1]</a></sup></h2>` +
    `<section class="footnotes"><ol><li id="fn-1-y"><p>Why.</p></li></ol></section>`;
  for (const footnotes of ["end", "page"] as const) {
    const toc = parse(buildHtml(titled, "T", { ...theme, showToc: true, footnotes }, NO_ASSETS, vars)).querySelector(".toc li");
    check(`footnotes: contents entry without its call (${footnotes})`, norm(toc?.textContent) === "Context", toc?.textContent ?? "");
  }
  check("footnotes: bookmarks without the calls", html.includes('bare.querySelectorAll(".footnote-ref")'));
}

// Generate colors (2.1): every palette readable where the stylesheet prints
// text, written as colors the validator keeps, one Undo step in the editor.
{
  const seeds = ["#0b3c5d", "#ffd400", "#ffee00", "#e63946", "#2a9d8f", "#7b2cbf", "#3361aa", "#0000ff", "#00ff00", "#ff00ff",
    "#808080", "#000000", "#ffffff", "#f3e9dc", "#663300", "#abc"];
  // Text and the color it is printed on: [text, background, ratio].
  const pairs = (c: Palette, bg: string): [string, string, string, number][] => [
    ["text on page", c.textColor, bg, 7], ["text on surface", c.textColor, c.surfaceColor, 7],
    ["primary on page", c.primaryColor, bg, 4.5], ["primary on surface (minimal cover)", c.primaryColor, c.surfaceColor, 4.5],
    ["white on primary", "#ffffff", c.primaryColor, 4.5], ["accent on page", c.accentColor, bg, 4.5],
    ["white on accent", "#ffffff", c.accentColor, 4.5], ["muted on page", c.mutedColor, bg, 4.5],
    ["running on page", c.runningColor, bg, 4.5], ["link on page", c.linkColor, bg, 4.5],
    ...(["severityCritical", "severityHigh", "severityModerate", "severityLow"] as const)
      .map((k): [string, string, string, number] => [`white on ${k}`, "#ffffff", c[k], 4.5]),
  ];
  const bad: string[] = [];
  const invalid: string[] = [];
  let made = 0;
  for (const pageBackground of ["#ffffff", "#fbf7ef"]) {
    for (const seed of seeds) {
      for (const harmony of ["mono", "complementary"] as const) {
        const r = generatePalette({ seed, pageBackground }, harmony);
        if (!r) {
          if (harmony !== "complementary" || !isGrey(seed)) bad.push(`${seed} ${harmony}: no palette`);
          continue;
        }
        made++;
        for (const [what, fg, bg, ratio] of pairs(r.colors, pageBackground)) {
          if (contrast(fg, bg) < ratio) bad.push(`${seed} ${harmony} on ${pageBackground}: ${what} ${contrast(fg, bg).toFixed(2)}`);
        }
        const kept = sanitizeTheme({ ...createBlankTheme(), ...r.colors }, createBlankTheme()).theme as unknown as Record<string, string>;
        for (const key of PALETTE_KEYS) {
          if (!/^#[0-9a-f]{6}$/.test(r.colors[key]) || kept[key] !== r.colors[key]) invalid.push(`${seed} ${key}=${r.colors[key]}`);
        }
      }
    }
  }
  check("palette: a palette for every seed, no complement for a grey", made === 2 * (seeds.length * 2 - 4), String(made));
  check("palette: every text readable on what it is printed on", bad.length === 0, bad.slice(0, 6).join("; "));
  check("palette: every color a #rrggbb the validator keeps", invalid.length === 0, invalid.slice(0, 6).join("; "));
  check("palette: the page background, watermark and classification are not written",
    !(PALETTE_KEYS as readonly string[]).some((k) => ["pageBackground", "watermarkColor", "classificationColor"].includes(k)));
  check("palette: the cover background is never the primary (band and minimal covers print the primary on it)",
    seeds.every((seed) => { const r = generatePalette({ seed }, "mono"); return !r || r.colors.coverBackground !== r.colors.primaryColor; }));

  const dossier = generatePalette({ seed: "#0b3c5d" }, "mono");
  check("palette: a dark seed is kept as it is", dossier?.colors.primaryColor === "#0b3c5d" && dossier.darkened === false, JSON.stringify(dossier));
  check("palette: second card as the stylesheet mixes it (Dossier's #608096)", dossier?.colors.cardColor2 === "#608096", dossier?.colors.cardColor2);
  const yellow = generatePalette({ seed: "#ffd400" }, "mono");
  check("palette: a light seed is darkened, and says so", yellow?.darkened === true && yellow.colors.primaryColor !== "#ffd400");
  const hue = (hex: string) => {
    const [r, g, b] = parseHex(hex) ?? [0, 0, 0];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === min) return -1;
    const d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const sev = generatePalette({ seed: "#2a9d8f" }, "complementary");
  check("palette: severity colors keep their hue (critical red, low green)",
    !!sev && (hue(sev.colors.severityCritical) < 20 || hue(sev.colors.severityCritical) > 340) && hue(sev.colors.severityLow) > 90 && hue(sev.colors.severityLow) < 160,
    sev ? `${sev.colors.severityCritical} ${sev.colors.severityLow}` : "");
  const blue = generatePalette({ seed: "#3361aa" }, "complementary");
  check("palette: the complementary accent is across the wheel",
    !!blue && (() => { const d = (hue(blue.colors.accentColor) - hue(blue.colors.primaryColor) + 360) % 360; return Math.min(d, 360 - d) > 140; })(),
    blue ? `${blue.colors.primaryColor} ${blue.colors.accentColor}` : "");
  const again = (["#3361aa", "#ffd400", "#000000", "#2a9d8f"] as const).filter((seed) => {
    const first = generatePalette({ seed }, "mono");
    if (!first) return true;
    const { severityCritical, severityHigh, severityModerate, severityLow } = first.colors;
    const second = generatePalette({ seed, severities: { severityCritical, severityHigh, severityModerate, severityLow } }, "mono");
    return JSON.stringify(second?.colors) !== JSON.stringify(first.colors);
  });
  check("palette: applying the same color again gives the same palette (no drift of the severities)", again.length === 0, again.join(" "));
  check("palette: same input, same palette", JSON.stringify(generatePalette({ seed: "#e63946" }, "mono")) === JSON.stringify(generatePalette({ seed: "#e63946" }, "mono")));
  check("palette: no palette for a color that is not hex", generatePalette({ seed: "navy" }, "mono") === null);

  // An image as RGBA pixels: a white background, a red shape with a lighter
  // anti-aliased edge, a smaller blue mark, black lettering, transparency.
  const px: number[] = [];
  const add = (rgba: [number, number, number, number], n: number) => { for (let i = 0; i < n; i++) px.push(...rgba); };
  add([255, 255, 255, 255], 2000);
  add([200, 30, 45, 255], 900);
  add([214, 70, 82, 255], 120);
  add([20, 60, 160, 255], 300);
  add([10, 10, 10, 255], 400);
  add([0, 200, 0, 0], 500);
  const found = imageColors(px);
  check("image colors: the main colors, most present first, edge and greys left out",
    found.length === 2 && (hue(found[0]) < 15 || hue(found[0]) > 345) && hue(found[1]) > 200 && hue(found[1]) < 240, JSON.stringify(found));
  const bw: number[] = [];
  for (let i = 0; i < 500; i++) bw.push(...(i % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]), 128, 128, 128, 255);
  check("image colors: a black and white logo has none", imageColors(bw).length === 0);
  check("image colors: a transparent image has none", imageColors([255, 0, 0, 0, 0, 0, 255, 10]).length === 0);

  // One Undo step for the whole palette, and redo brings it back.
  let clock = 0;
  const start = createBlankTheme();
  const d = new ThemeDraft(start, () => clock);
  d.set("primaryColor", "#111111");
  clock += 10;
  const colors = (generatePalette({ seed: "#3361aa" }, "mono") as { colors: Palette }).colors;
  const keys = d.setMany(colors);
  check("draft: setMany changes the palette's keys", keys.length > 10 && d.theme.accentColor === colors.accentColor);
  clock += 10;
  d.set("accentColor", "#222222");
  d.undo();
  const undone = d.undo();
  check("draft: one Undo takes the whole palette back", d.theme.primaryColor === "#111111" && d.theme.accentColor === start.accentColor && undone.length === keys.length, JSON.stringify(undone));
  d.redo();
  check("draft: Redo brings it back", d.theme.primaryColor === colors.primaryColor && d.theme.surfaceColor === colors.surfaceColor);
  check("draft: setMany with nothing new is no step", d.setMany({ primaryColor: colors.primaryColor }).length === 0);
}

// --- 2.2: name of the exported PDF ------------------------------------------
{
  const at = new Date(2026, 11, 3, 9, 5);
  const vars = (filename: string, title = filename, fm: Record<string, unknown> = {}) => makeDocVars(title, filename, fm);
  // Names Obsidian accepts for a note: today's PDF names, unchanged.
  // macOS names from a real vault: Obsidian refuses only \\ / : there.
  const names = ["Rapport", "Réunion du 3 déc. (v2)", "notes.final", "#tag [draft] & co", "日本語 ノート", "Emoji 🦏 report", "  spaced  ", "a.pdf",
    "C'est vrai ça, c'est de gauche ?", "Éthique, légal, ou les 2 ?", "a|b", "a*b", "a<b>", 'a"b'];
  const changed = names.filter((n) => expandFileName(DEFAULT_FILE_NAME, vars(n), at, "darwin") !== n.trim().replace(/\.pdf$/i, "").trim());
  check("file name: the default keeps every note's name (macOS)", changed.length === 0, changed.join(" | "));
  const winNames = ["Rapport", "Réunion du 3 déc. (v2)", "notes.final", "#tag [draft] & co", "Emoji 🦏 report"];
  check("file name: the default keeps every note's name (Windows)", winNames.every((n) => expandFileName(DEFAULT_FILE_NAME, vars(n), at, "win32") === n));
  check("file name: Windows refuses more", expandFileName("{title}", vars("n", 'Pourquoi ? a|b "c"'), at, "win32") === "Pourquoi - a-b -c-" && expandFileName("{title}", vars("n", "Inc. "), at, "win32") === "Inc");
  check("file name: an empty template is the default", expandFileName("  ", vars("Rapport"), at) === "Rapport");
  check("file name: date and time are file names", expandFileName("{filename} {date} {time}", vars("R"), at) === "R 2026-12-03 09-05");
  check("file name: title and frontmatter", expandFileName("{fm.client} - {title} ({author})", vars("note", "Q4 audit", { client: "ACME", author: ["Ann", "Bo"] }), at) === "ACME - Q4 audit (Ann, Bo)");
  check("file name: separators in a value make no folder", expandFileName("{title}", vars("n", "../../etc/passwd"), at) === "-..-etc-passwd");
  check("file name: separators in the template make no folder", !/[/\\]/.test(expandFileName("{fm.a}/{title}\\x", vars("n", "t", { a: "b" }), at)));
  check("file name: reserved and control characters", fileNamePart('a:b*c?d"e<f>g|h\u0001i', "win32") === "a-b-c-d-e-f-g-h-i" && fileNamePart('a:b/c\\d?e\u0001f', "darwin") === "a-b-c-d?e-f");
  check("file name: no hidden file, no '..'", expandFileName("{title}", vars("Note", ".."), at) === "Note" && expandFileName(".{filename}", vars("x"), at) === "x");
  check("file name: a typed .pdf is not doubled", expandFileName("{filename}.pdf", vars("R"), at) === "R");
  check("file name: an empty result falls back to the note's name", expandFileName("{fm.missing}", vars("Rapport"), at) === "Rapport");
  check("file name: unknown variables stay as typed", expandFileName("{nope} {filename}", vars("R"), at) === "{nope} R");
  const long = expandFileName("{title}", vars("n", "🦏".repeat(300)), at);
  check("file name: capped in bytes, not inside an emoji", new TextEncoder().encode(long).length <= 240 && /^(🦏)+$/u.test(long), String(long.length));
  check("file name: capped at 200 characters", Array.from(expandFileName("{title}", vars("n", "a".repeat(300)), at)).length === 200);
  check("file name: a template with a folder is refused", hasFolder("a/b") && hasFolder("a\\b") && !hasFolder("{title} {date}"));
  const taken = new Set<string>();
  const runNames = ["R.pdf", "r.pdf", "R.pdf", "sub/R.pdf"].map((n) => uniqueFileName(n, taken));
  check("file name: one name per file in a batch", runNames.join(",") === "R.pdf,r (2).pdf,R (3).pdf,sub/R.pdf", runNames.join(","));
  const cfg = validateDocConfig({ fileName: " {title} {date} ", order: 2 });
  check("file name: a note's fileName is kept out of the theme", cfg.fileName === "{title} {date}" && !("fileName" in cfg.overrides) && cfg.ignoredKeys.length === 0);
  check("file name: an empty fileName is ignored", validateDocConfig({ fileName: "" }).ignoredKeys.join() === "fileName");
  // Save to note rewrites the block: the note's file name stays.
  const fnBase = BUILTIN_THEMES[0];
  const fnPrev = { fileName: "Audit {date}", subtitle: "x" };
  const fnConfig = validateDocConfig(fnPrev);
  const fnStart = noteTheme(fnBase, fnConfig);
  const fnDraft = { ...fnStart, primaryColor: "#123456" };
  const saved = noteBlock({ prev: fnPrev, draft: fnDraft, saved: fnStart, base: fnBase, config: fnConfig }).block;
  check("file name: Save to note keeps the note's fileName", saved?.fileName === "Audit {date}" && saved?.primaryColor === "#123456", JSON.stringify(saved));
}

// --- 2.2: a theme file carries its files ------------------------------------
async function packageTests(): Promise<void> {
  const bytes = (...b: number[]) => new Uint8Array(b);
  const vaultOf = (files: Record<string, Uint8Array>) => async (p: string) => files[p] ?? null;
  const theme = createBlankTheme();
  theme.name = "Client ACME";
  theme.logoPath = "assets/logo.png";
  theme.showCover = true;
  theme.coverImagePath = "assets/cover.jpg";
  theme.customFonts = [
    { family: "Marianne", path: "fonts/Marianne-Regular.woff2", weight: "400", style: "normal" },
    { family: "Marianne", path: "fonts/Marianne-Regular.woff2", weight: "400", style: "italic" },
    { family: "Marianne", path: "fonts/Marianne-Bold.woff2", weight: "700", style: "normal" },
  ];
  check("package: each file read once", themeFiles(theme).map((f) => f.path).join() === "assets/logo.png,assets/cover.jpg,fonts/Marianne-Regular.woff2,fonts/Marianne-Bold.woff2");

  const sender = vaultOf({ "assets/logo.png": bytes(1, 2, 3), "fonts/Marianne-Regular.woff2": bytes(4, 5), "fonts/Marianne-Bold.woff2": bytes(6) });
  const packed = await packTheme(theme, sender);
  check("package: the files found go in, the others are named", packed.files === 3 && packed.missing.join() === "assets/cover.jpg");
  check("package: no builtin key, version first", !("builtin" in packed.data) && Object.keys(packed.data)[0] === "schemaVersion");
  const none = await packTheme(createBlankTheme(), sender);
  check("package: a theme without files has no files key", !(PACKAGE_KEY in none.data) && none.files === 0);

  // Through JSON, as a shared file.
  const raw = JSON.parse(JSON.stringify(packed.data)) as Record<string, unknown>;
  const { files, refused } = unpackFiles(raw);
  check("package: unpacking takes the key out", !(PACKAGE_KEY in raw) && files.size === 3 && refused.length === 0);
  const checked = sanitizeTheme(raw, createBlankTheme()).theme;
  check("package: the theme fields survive the check", checked.logoPath === "assets/logo.png" && checked.customFonts.length === 3);

  // An empty vault: every file goes to the theme's own folder.
  const empty = await planImport(checked, files, vaultOf({}));
  const dir = `${PACKAGE_FOLDER}/Client ACME/`;
  check("package: files written under the theme's folder", empty.writes.map((w) => w.path).join() === [dir + "logo.png", dir + "Marianne-Regular.woff2", dir + "Marianne-Bold.woff2"].join(), empty.writes.map((w) => w.path).join());
  check("package: the theme points at them", empty.theme.logoPath === dir + "logo.png" && empty.theme.customFonts.every((f) => f.path.startsWith(dir)) && empty.theme.customFonts[0].path === empty.theme.customFonts[1].path);
  check("package: a file in neither is named missing", empty.missing.join() === "assets/cover.jpg" && empty.theme.coverImagePath === "assets/cover.jpg");

  // The same file already at its path: kept, nothing written.
  const home = await planImport(checked, files, vaultOf({ "assets/logo.png": bytes(1, 2, 3), "assets/cover.jpg": bytes(9) }));
  check("package: an identical file in the vault is used as it is", home.theme.logoPath === "assets/logo.png" && !home.writes.some((w) => w.path.endsWith("logo.png")) && home.missing.length === 0);
  // Another file at its path: never replaced.
  const other = await planImport(checked, files, vaultOf({ "assets/logo.png": bytes(7) }));
  check("package: another file at the path is not replaced", other.theme.logoPath === dir + "logo.png" && other.writes.every((w) => !w.path.startsWith("assets/")));
  // Imported twice: the second import reuses the first one's files.
  const first: Record<string, Uint8Array> = {};
  for (const w of empty.writes) first[w.path] = w.bytes;
  const again = await planImport(checked, files, vaultOf(first));
  check("package: a second import reuses the files", again.writes.length === 0 && again.theme.logoPath === dir + "logo.png");
  // Another theme of the same name, other bytes: a new name, nothing replaced.
  const changed = new Map(files);
  changed.set("assets/logo.png", bytes(8, 8));
  const clash = await planImport(checked, changed, vaultOf(first));
  check("package: a different file of the same name gets its own", clash.theme.logoPath === dir + "logo (2).png" && clash.writes.map((w) => w.path).join() === dir + "logo (2).png");
  // Two fonts of one name from two folders.
  const twins = createBlankTheme();
  twins.customFonts = [
    { family: "A", path: "a/Regular.woff2", weight: "400", style: "normal" },
    { family: "B", path: "b/Regular.woff2", weight: "400", style: "normal" },
  ];
  const tw = await planImport(twins, new Map([["a/Regular.woff2", bytes(1)], ["b/Regular.woff2", bytes(2)]]), vaultOf({}));
  check("package: two files of one name in one import both kept", tw.writes.length === 2 && tw.theme.customFonts[0].path !== tw.theme.customFonts[1].path);

  // A hostile file.
  const evil = createBlankTheme();
  evil.name = "../../.obsidian/plugins";
  evil.logoPath = "../../.obsidian/plugins/x/main.js";
  evil.customFonts = [{ family: "X", path: "/etc/evil.md", weight: "400", style: "normal" }];
  const ev = await planImport(evil, new Map([["../../.obsidian/plugins/x/main.js", bytes(1)], ["/etc/evil.md", bytes(2)]]), vaultOf({}));
  check("package: no file of a kind the export does not read", ev.writes.length === 0 && ev.refused.length === 2);
  const name = createBlankTheme();
  name.name = "../../.obsidian/plugins";
  name.logoPath = "../../x/..logo.svg";
  const nm = await planImport(name, new Map([["../../x/..logo.svg", bytes(1)]]), vaultOf({}));
  const target = nm.writes[0]?.path ?? "";
  check("package: a name or path from the file never leaves the folder", target.startsWith(PACKAGE_FOLDER + "/") && target.split("/").length === 3 && !target.split("/").some((part) => part.startsWith(".") || part === ""), target);
  const bad = unpackFiles({ [PACKAGE_KEY]: { "a.png": "not base64!", "b.png": 42, "c.png": "AAAA", "d.png": "A".repeat(Math.ceil((MAX_FILE_BYTES * 4) / 3) + 8) } });
  check("package: only plain base64 under the size limit", bad.files.size === 1 && bad.files.has("c.png") && bad.refused.join() === "a.png,b.png,d.png", bad.refused.join());
  check("package: a files key that is not an object is ignored", unpackFiles({ [PACKAGE_KEY]: ["x"] }).files.size === 0);
}

// 2.3: image compression at export (image-compress.ts). The canvas part needs
// a browser; what decides which images, at which size, and how the document
// is rewritten runs here.
async function imageTests(): Promise<void> {
  const a4 = pageBoxPx({ pageSize: "A4", orientation: "portrait" }, 150);
  check("images: A4 at 150 dpi is 1240 x 1754 px", a4.w === 1240 && a4.h === 1754, JSON.stringify(a4));
  const letter = pageBoxPx({ pageSize: "Letter", orientation: "landscape" }, 300);
  check("images: landscape swaps the sides (Letter, 300 dpi)", letter.w === 3300 && letter.h === 2550, JSON.stringify(letter));
  check("images: presets are 300 and 150 dpi", IMAGE_PRESETS.print.dpi === 300 && IMAGE_PRESETS.screen.dpi === 150);
  const fit = targetSize(4000, 3000, a4, false);
  check("images: scaled to the page's width, proportions kept", fit.w === 1240 && fit.h === 930, JSON.stringify(fit));
  const small = targetSize(300, 200, a4, false);
  check("images: never enlarged", small.w === 300 && small.h === 200, JSON.stringify(small));
  const tall = targetSize(2000, 14000, a4, false);
  check("images: a long screenshot keeps the page's width (printed size unchanged)", tall.w === 1240 && tall.h === 8680, JSON.stringify(tall));
  // At 96 dpi or more, the page's width in pixels is at least its width in CSS
  // pixels: a scaled image still fills the column it filled.
  check("images: a scaled image is still wider than the page in CSS pixels", fit.w >= Math.round((210 / 25.4) * 96));
  const wideCover = targetSize(6000, 2000, a4, true);
  check("images: the cover image still covers the page", wideCover.h === 1754 && wideCover.w === 5262, JSON.stringify(wideCover));
  const tallCover = targetSize(3000, 6000, a4, true);
  check("images: a tall cover image covers it by its width", tallCover.w === 1240 && tallCover.h === 2480, JSON.stringify(tallCover));

  check("images: vault JPEG, PNG and WebP are compressed",
    ["file:///v/a.jpg", "file:///v/b.JPEG", "file:///v/c.png?1", "file:///v/d.webp"].every(isCompressibleFile));
  check("images: SVG, GIF, web and data: images are left as they are",
    !["file:///v/a.svg", "file:///v/b.gif", "https://x.org/a.jpg", "http://x.org/a.png", "data:image/png;base64,AAAA", "app://local/v/a.png", "file:///v/a.png.svg"].some(isCompressibleFile));

  const cover = "data:image/jpeg;base64,/9j/AAAA";
  const logo = "data:image/png;base64,iVBORw0KGgo=";
  const t = createBlankTheme();
  t.showCover = true;
  t.coverTemplate = "band";
  t.logoPath = "logo.png";
  t.showHeaderLogo = true;
  const body =
    `<p><img src="file:///v/A%20B&amp;C.png"><img src="file:///v/A%20B&amp;C.png"><img src="https://x.org/w.jpg">` +
    `<img src="file:///v/d.svg"><img src="data:image/png;base64,AAAA"><img src="file:///v/e.jpg"></p>`;
  const doc = buildHtml(body, "T", t, { ...NO_ASSETS, logoDataUri: logo, coverImageDataUri: cover }, vars, []);
  const sources = compressibleSources(doc);
  const srcs = sources.map((s) => s.src).sort();
  check("images: the note's files and the cover image, each once, not the logo",
    stable(srcs) === stable([cover, "file:///v/A%20B&C.png", "file:///v/e.jpg"].sort()), srcs.join(" | "));
  check("images: only the cover image is fitted as a cover", sources.filter((s) => s.cover).map((s) => s.src).join() === cover);
  let swapped = doc;
  for (const [i, { src }] of sources.entries()) swapped = replaceImageSrc(swapped, src, `file:///tmp/s/image-${i}.jpg`);
  const after = compressibleSources(swapped).filter((s) => !s.src.startsWith("file:///tmp/s/"));
  check("images: every occurrence is pointed at its copy, & escaped or not", after.length === 0, after.map((s) => s.src).join(" | "));
  check("images: the logo and the web image stay", swapped.includes(logo) && swapped.includes("https://x.org/w.jpg"));
  check("images: a replaced source with & is written escaped", replaceImageSrc(`<img src="a">`, "a", "file:///x&y.jpg") === `<img src="file:///x&amp;y.jpg">`);

  check("images: alpha detected", hasTransparency(new Uint8ClampedArray([0, 0, 0, 255, 9, 9, 9, 254])));
  check("images: opaque detected", !hasTransparency(new Uint8ClampedArray([0, 0, 0, 255, 9, 9, 9, 255])));
  check("images: format read from the bytes",
    sourceKind(new Uint8Array([0xff, 0xd8, 0xff])) === "jpeg" && sourceKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d])) === "png" &&
    sourceKind(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0])) === "other");
  check("images: a screenshot PNG stays a PNG (text stays sharp)",
    outputType("png", false, true, false) === "image/png" && outputType("png", true, true, false) === "image/png");
  check("images: a screenshot PNG at its own size keeps its file", outputType("png", false, false, false) === null);
  check("images: a photo PNG becomes JPEG, even at its own size",
    outputType("png", false, true, true) === "image/jpeg" && outputType("png", false, false, true) === "image/jpeg");
  check("images: transparency is never flattened into a JPEG",
    outputType("png", true, true, true) === "image/png" && outputType("png", true, false, true) === null);
  check("images: a JPEG is saved as JPEG", outputType("jpeg", false, true, true) === "image/jpeg" && outputType("jpeg", false, false, false) === "image/jpeg");
  check("images: a WebP as JPEG, or PNG with transparency",
    outputType("other", false, false, false) === "image/jpeg" && outputType("other", true, true, false) === "image/png" && outputType("other", true, false, false) === null);

  // A screenshot: a page background, text in two greys, and a photo over a
  // fifth of it. A photo: no two neighbours alike.
  const rgba = (w: number, h: number, px: (x: number, y: number) => [number, number, number]) => {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [r, g, b] = px(x, y);
      out.set([r, g, b, 255], (y * w + x) * 4);
    }
    return out;
  };
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const noise = (): [number, number, number] => [Math.floor(rand() * 256), Math.floor(rand() * 256), Math.floor(rand() * 256)];
  const shot = rgba(400, 300, (x, y) => (x > 300 && y > 150 ? noise() : y % 12 < 3 && x % 7 < 5 ? (x % 2 ? [20, 20, 20] : [90, 90, 90]) : [250, 250, 250]));
  const photo = rgba(400, 300, noise);
  check("images: a screenshot with a photo in it is no photo", flatShare(shot) >= PHOTO_FLAT_SHARE, String(flatShare(shot)));
  check("images: a photo is one", flatShare(photo) < PHOTO_FLAT_SHARE, String(flatShare(photo)));
  check("images: an empty image is no photo", flatShare(new Uint8ClampedArray(0)) === 1);

  let reads = 0;
  const off = await compressImages(doc, { ...t, imageCompression: "off" }, async () => { reads++; return null; });
  check("images: off leaves the document as it is and reads nothing", off.html === doc && off.files.length === 0 && reads === 0);
  const unread = await compressImages(doc, { ...t, imageCompression: "screen" }, async () => { reads++; return null; });
  check("images: an image that cannot be read stays", unread.html === doc && unread.files.length === 0 && reads === 3, String(reads));
  const failing = await compressImages(doc, { ...t, imageCompression: "print" }, () => Promise.reject(new Error("EACCES")));
  check("images: a read error never fails the export", failing.html === doc && failing.files.length === 0);
  const aborted = new AbortController();
  aborted.abort();
  let cancelled = false;
  try {
    await compressImages(doc, { ...t, imageCompression: "print" }, async () => null, aborted.signal);
  } catch (e: unknown) {
    cancelled = isCancelled(e);
  }
  check("images: a cancelled export stops before the images", cancelled);

  const note = validateDocConfig({ imageCompression: "print" });
  check("images: a note can set imageCompression", note.overrides.imageCompression === "print" && note.ignoredKeys.length === 0, JSON.stringify(note));
  const bad = validateDocConfig({ imageCompression: "max" });
  check("images: an unknown value is refused", bad.overrides.imageCompression === undefined);
}

void layoutTests()
  .then(settleTests)
  .then(packageTests)
  .then(imageTests)
  .catch((e: unknown) => check("lot 5 and L11: async tests ran", false, String(e)))
  .then(() => {
    console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
