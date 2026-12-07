import type { PdfTheme, DocVars, PdfMetadata, InfoRow } from "./types";
import { sanitizeTheme } from "./frontmatter";
import { createBlankTheme } from "./themes";

/**
 * Fonts vendored at build time as @font-face rules with the woff2 inlined.
 * Exports must not touch the network: a request to Google Fonts would leak the
 * fact that a document is being exported, and would fail offline.
 */
const BUNDLED_FONTS: { pattern: RegExp; css: string }[] = [
  { pattern: /\bInter\b/i, css: process.env.INTER_CSS },
  { pattern: /\bJetBrains\s+Mono\b/i, css: process.env.JETBRAINS_MONO_CSS },
];

/** Embed a bundled family only when the theme actually asks for it. */
function bundledFontFaces(theme: PdfTheme): string {
  const requested = `${theme.bodyFont} ${theme.codeFont}`;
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
}

export const NO_ASSETS: RenderAssets = { logoDataUri: "", fontFaceCss: "" };

/**
 * Page dimensions for the sizes `@page size` accepts, portrait.
 * Only used to size the off-screen host notes are rendered into; the PDF
 * geometry itself comes from the `@page` rule.
 */
const PAGE_DIMS: Record<string, { w: string; h: string }> = {
  A3: { w: "297mm", h: "420mm" },
  A4: { w: "210mm", h: "297mm" },
  A5: { w: "148mm", h: "210mm" },
  Letter: { w: "8.5in", h: "11in" },
  Legal: { w: "8.5in", h: "14in" },
  Tabloid: { w: "11in", h: "17in" },
};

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
 * Build the CSS for PDF rendering from a theme.
 */
function buildCss(theme: PdfTheme, fontFaceCss = ""): string {
  const p = theme.primaryColor;
  const a = theme.accentColor;
  const m = theme.margins;

  return `
${bundledFontFaces(theme)}
${fontFaceCss}

@page {
  size: ${theme.pageSize}${theme.orientation === "landscape" ? " landscape" : ""};
  margin: ${m.top} ${m.right} ${m.bottom} ${m.left};
  @top-left {
    content: element(headertext);
  }
  @top-right {
    content: element(headerlogo);
  }${theme.classificationText ? `
  @top-center {
    content: element(classification);
  }` : ""}
  @bottom-center {
    content: element(footerblock);
  }
}

@page :first {
  margin-top: 15mm;
  @top-left { content: none; }
  @top-right { content: none; }
  @bottom-center { content: none; }${theme.classificationText ? `
  @top-center { content: element(classification); }` : ""}
}

* { box-sizing: border-box; }

body {
  font-family: ${theme.bodyFont};
  font-size: ${theme.bodyFontSize};
  line-height: 1.6;
  color: #2c2c2c;
  background: #ffffff;
}

/* --- Running header: text (left) --- */
.running-header-text {
  position: running(headertext);
  font-family: ${theme.bodyFont};
  font-size: 9px;
  color: #999;
}

/* --- Running header: logo (right) --- */
.running-header-logo {
  position: running(headerlogo);
}
.running-header-logo img {
  height: ${theme.headerLogoHeight};
  opacity: 0.8;
}

/* --- Running footer: pagination --- */
.running-footer {
  position: running(footerblock);
  font-family: ${theme.bodyFont};
  font-size: 9px;
  color: #999;
  text-align: center;
}
.running-footer .page-num::after {
  content: counter(page);
}
.running-footer .page-total::after {
  content: counter(pages);
}

/* --- Classification banner (centered, every page) --- */
.running-classification {
  position: running(classification);
  font-family: ${theme.bodyFont};
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 1.5px;
  text-transform: uppercase;
  text-align: center;
  color: ${theme.classificationColor};
}

/* --- Manual page break (<!-- pagebreak --> in the note) --- */
.rhino-pagebreak {
  break-after: page;
  page-break-after: always;
}

/* --- External link rendering --- */
.rhino-url {
  color: #666;
  font-size: 0.85em;
  word-break: break-all;
}
.rhino-footnote {
  float: footnote;
  font-size: 8px;
  color: #555;
  word-break: break-all;
}
/* in-text call marker: small superscript with a little space before */
.rhino-footnote[data-footnote-call] {
  font-size: 0.7em;
  vertical-align: super;
  line-height: 0;
  margin-left: 1.5px;
  word-break: normal;
  color: inherit;
  text-decoration: none;
}

/* --- Cover page --- */
.cover {
  text-align: center;
  padding: 20mm 0 10mm 0;
  margin-bottom: 8mm;
  border-bottom: 3px solid ${p};
}
.cover img {
  width: 60mm;
  margin-bottom: 8mm;
}
.cover h1 {
  font-size: 22pt;
  font-weight: 700;
  color: ${p};
  margin: 0;
  padding: 0;
}
.cover .subtitle {
  font-size: 11pt;
  color: ${a};
  font-weight: 600;
  margin-top: 3mm;
}
.cover-info {
  margin: 10mm auto 0 auto;
  border-collapse: collapse;
  font-size: 10pt;
  text-align: left;
}
.cover-info th, .cover-info td {
  padding: 1.5mm 5mm;
  border-bottom: 1px solid #e0e0e0;
  vertical-align: top;
}
.cover-info th {
  color: ${p};
  font-weight: 600;
  white-space: nowrap;
}
.cover-info td {
  color: #333;
}

/* --- Images --- */
img {
  max-width: 100%;
  height: auto;
}

/* --- Mermaid diagrams --- */
/* Obsidian sizes most diagram types in absolute px, against a window far larger
   than a page. The height is capped in the markup by fitMermaidDiagrams(), not
   here: a CSS max-height confuses paged.js as badly as no cap at all. */
.mermaid {
  margin: 4mm 0;
  text-align: center;
  page-break-inside: avoid;
  break-inside: avoid;
}
.mermaid svg {
  max-width: 100%;
  height: auto;
}
/* Fallback only: renderNoteHtml() pins the family Obsidian measured with on
   each diagram, and that inline value wins over this one. */
:root { --font-mermaid: ${theme.bodyFont}; }
/* A diagram carries its own stylesheet, and its labels are HTML inside
   <foreignObject> boxes whose size mermaid already baked into the SVG. The
   rules below are the document's own element styles, reaching into them:
   "p { text-align: justify }" alone is enough to stretch every label into
   nonsense. Neutralise them without touching what mermaid itself declares. */
.mermaid foreignObject p,
.mermaid foreignObject ul,
.mermaid foreignObject ol,
.mermaid foreignObject li {
  margin: 0;
  padding: 0;
  text-align: inherit;
}
.mermaid foreignObject code,
.mermaid foreignObject strong,
.mermaid foreignObject em {
  font-family: inherit;
  font-size: inherit;
  color: inherit;
  background: none;
  padding: 0;
}

/* --- Headings --- */
h2 {
  font-size: 14pt;
  font-weight: 700;
  color: ${p};
  border-bottom: 2px solid ${a};
  padding-bottom: 3mm;
  margin-top: 10mm;
  margin-bottom: 5mm;
  page-break-after: avoid;
}
h3 {
  font-size: 11pt;
  font-weight: 600;
  color: ${a};
  margin-top: 7mm;
  margin-bottom: 3mm;
  page-break-after: avoid;
}
${theme.pageBreakBeforeH1 || theme.pageBreakBeforeH2 || theme.pageBreakBeforeH3 ? `
/* --- Automatic page breaks before headings --- */
${theme.pageBreakBeforeH1 ? "h1 { break-before: page; page-break-before: always; }" : ""}
${theme.pageBreakBeforeH2 ? "h2 { break-before: page; page-break-before: always; }" : ""}
${theme.pageBreakBeforeH3 ? "h3 { break-before: page; page-break-before: always; }" : ""}
/* never break before cover/TOC headings (avoids a blank first page) */
.cover h1, .cover h2, .cover h3,
.toc h1, .toc h2, .toc h3 { break-before: avoid; page-break-before: avoid; }
` : ""}

p { margin: 2mm 0; text-align: justify; }
ul, ol { margin: 2mm 0 2mm 5mm; padding-left: 5mm; }
li { margin-bottom: 1.5mm; }

blockquote {
  background: linear-gradient(135deg, #f0f4fa 0%, #e8f4f0 100%);
  border-left: 4px solid ${a};
  margin: 4mm 0;
  padding: 3mm 5mm;
  border-radius: 0 4px 4px 0;
  font-size: 9.5pt;
  color: #333;
}
blockquote strong { color: ${p}; }

code {
  font-family: ${theme.codeFont};
  background: #f0f4fa;
  color: ${p};
  padding: 0.5mm 1.5mm;
  border-radius: 3px;
  font-size: 8.5pt;
  font-weight: 500;
}

.copy-code-button, .code-block-flair {
  display: none !important;
}
pre {
  background: #1e2433;
  color: #e0e6f0;
  padding: 4mm 5mm;
  border-radius: 5px;
  font-size: 8.5pt;
  line-height: 1.7;
  margin: 3mm 0 5mm 0;
  overflow-wrap: break-word;
  white-space: pre-wrap;
  border-left: 4px solid ${a};
}
pre code {
  background: none;
  color: #e0e6f0;
  padding: 0;
  font-size: 8.5pt;
}

table {
  width: 100%;
  border-collapse: collapse;
  margin: 4mm 0;
  font-size: 9pt;
}
/* Tables and code blocks may split: kept whole, a long one is pushed to the
   next page and leaves its heading alone on a near-empty one. Rows stay whole. */
tr { page-break-inside: avoid; break-inside: avoid; }
thead { background: ${p}; color: white; }
th { padding: 2.5mm 3mm; text-align: left; font-weight: 600; font-size: 9pt; }
td { padding: 2mm 3mm; border-bottom: 1px solid #e0e0e0; }
tr:nth-child(even) { background: #f7f9fc; }

hr {
  border: none;
  height: 1px;
  background: linear-gradient(to right, ${p}, ${a});
  margin: 8mm 0;
  opacity: 0.4;
}

strong { font-weight: 700; color: #1a1a1a; }

/* --- Callouts (Obsidian built-in + Callout Manager) --- */
.callout {
  margin: 4mm 0;
  padding: 0;
  border-radius: 4px;
  border: none;
  border-left: 4px solid var(--callout-color, ${a});
  background: var(--callout-bg, #f0f4fa);
  font-size: 9.5pt;
}
.callout-title {
  display: flex;
  align-items: center;
  gap: 2mm;
  padding: 2.5mm 4mm;
  font-weight: 600;
  font-size: 9.5pt;
  color: var(--callout-color, ${p});
  background: var(--callout-title-bg, rgba(0,0,0,0.03));
}
.callout-title-inner { flex: 1; }
.callout-icon { display: flex; align-items: center; width: 16px; height: 16px; flex-shrink: 0; }
.callout-icon svg { display: none; }
.callout-icon::before {
  content: "";
  display: block;
  width: 16px;
  height: 16px;
  background-size: 16px 16px;
  background-repeat: no-repeat;
  background-position: center;
  flex-shrink: 0;
}

/* Callout icons (Lucide SVG inlined) */
.callout[data-callout="note"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23448aff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 20h9'/%3E%3Cpath d='M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z'/%3E%3C/svg%3E");
}
.callout[data-callout="abstract"] .callout-icon::before,
.callout[data-callout="summary"] .callout-icon::before,
.callout[data-callout="tldr"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2300b8d4' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='8' y='2' width='8' height='4' rx='1' ry='1'/%3E%3Cpath d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/%3E%3Cpath d='M12 11h4'/%3E%3Cpath d='M12 16h4'/%3E%3Cpath d='M8 11h.01'/%3E%3Cpath d='M8 16h.01'/%3E%3C/svg%3E");
}
.callout[data-callout="info"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23448aff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M12 16v-4'/%3E%3Cpath d='M12 8h.01'/%3E%3C/svg%3E");
}
.callout[data-callout="tip"] .callout-icon::before,
.callout[data-callout="hint"] .callout-icon::before,
.callout[data-callout="important"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2300bfa5' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z'/%3E%3C/svg%3E");
}
.callout[data-callout="success"] .callout-icon::before,
.callout[data-callout="check"] .callout-icon::before,
.callout[data-callout="done"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2300c853' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M22 11.08V12a10 10 0 1 1-5.93-9.14'/%3E%3Cpath d='m9 11 3 3L22 4'/%3E%3C/svg%3E");
}
.callout[data-callout="question"] .callout-icon::before,
.callout[data-callout="help"] .callout-icon::before,
.callout[data-callout="faq"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23ff9100' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'/%3E%3Cpath d='M12 17h.01'/%3E%3C/svg%3E");
}
.callout[data-callout="warning"] .callout-icon::before,
.callout[data-callout="caution"] .callout-icon::before,
.callout[data-callout="attention"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23ff9100' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'/%3E%3Cpath d='M12 9v4'/%3E%3Cpath d='M12 17h.01'/%3E%3C/svg%3E");
}
.callout[data-callout="failure"] .callout-icon::before,
.callout[data-callout="fail"] .callout-icon::before,
.callout[data-callout="missing"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23ff5252' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18 6 6 18'/%3E%3Cpath d='m6 6 12 12'/%3E%3C/svg%3E");
}
.callout[data-callout="danger"] .callout-icon::before,
.callout[data-callout="error"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23ff1744' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'/%3E%3C/svg%3E");
}
.callout[data-callout="bug"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23ff6d00' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m8 2 1.88 1.88'/%3E%3Cpath d='M14.12 3.88 16 2'/%3E%3Cpath d='M9 7.13v-1a3.003 3.003 0 1 1 6 0v1'/%3E%3Cpath d='M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6'/%3E%3Cpath d='M12 20v-9'/%3E%3Cpath d='M6.53 9C4.6 8.8 3 7.1 3 5'/%3E%3Cpath d='M6 13H2'/%3E%3Cpath d='M3 21c0-2.1 1.7-3.9 3.8-4'/%3E%3Cpath d='M20.97 5c0 2.1-1.6 3.8-3.5 4'/%3E%3Cpath d='M22 13h-4'/%3E%3Cpath d='M17.2 17c2.1.1 3.8 1.9 3.8 4'/%3E%3C/svg%3E");
}
.callout[data-callout="example"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%237c4dff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cline x1='8' x2='21' y1='6' y2='6'/%3E%3Cline x1='8' x2='21' y1='12' y2='12'/%3E%3Cline x1='8' x2='21' y1='18' y2='18'/%3E%3Cline x1='3' x2='3.01' y1='6' y2='6'/%3E%3Cline x1='3' x2='3.01' y1='12' y2='12'/%3E%3Cline x1='3' x2='3.01' y1='18' y2='18'/%3E%3C/svg%3E");
}
.callout[data-callout="quote"] .callout-icon::before,
.callout[data-callout="cite"] .callout-icon::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239e9e9e' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z'/%3E%3Cpath d='M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z'/%3E%3C/svg%3E");
}
.callout-fold { display: none; }
.callout-content {
  padding: 2mm 4mm 3mm 4mm;
  color: #333;
}
.callout-content p:first-child { margin-top: 0; }
.callout-content p:last-child { margin-bottom: 0; }

/* Standard callout types */
.callout[data-callout="note"] { --callout-color: #448aff; --callout-bg: #f0f4ff; --callout-title-bg: rgba(68,138,255,0.08); }
.callout[data-callout="abstract"],
.callout[data-callout="summary"],
.callout[data-callout="tldr"] { --callout-color: #00b8d4; --callout-bg: #f0fbff; --callout-title-bg: rgba(0,184,212,0.08); }
.callout[data-callout="info"] { --callout-color: #448aff; --callout-bg: #f0f4ff; --callout-title-bg: rgba(68,138,255,0.08); }
.callout[data-callout="tip"],
.callout[data-callout="hint"],
.callout[data-callout="important"] { --callout-color: #00bfa5; --callout-bg: #f0faf8; --callout-title-bg: rgba(0,191,165,0.08); }
.callout[data-callout="success"],
.callout[data-callout="check"],
.callout[data-callout="done"] { --callout-color: #00c853; --callout-bg: #f0faf0; --callout-title-bg: rgba(0,200,83,0.08); }
.callout[data-callout="question"],
.callout[data-callout="help"],
.callout[data-callout="faq"] { --callout-color: #ff9100; --callout-bg: #fff8f0; --callout-title-bg: rgba(255,145,0,0.08); }
.callout[data-callout="warning"],
.callout[data-callout="caution"],
.callout[data-callout="attention"] { --callout-color: #ff9100; --callout-bg: #fff8f0; --callout-title-bg: rgba(255,145,0,0.08); }
.callout[data-callout="failure"],
.callout[data-callout="fail"],
.callout[data-callout="missing"] { --callout-color: #ff5252; --callout-bg: #fff0f0; --callout-title-bg: rgba(255,82,82,0.08); }
.callout[data-callout="danger"],
.callout[data-callout="error"] { --callout-color: #ff1744; --callout-bg: #fff0f0; --callout-title-bg: rgba(255,23,68,0.08); }
.callout[data-callout="bug"] { --callout-color: #ff6d00; --callout-bg: #fff5f0; --callout-title-bg: rgba(255,109,0,0.08); }
.callout[data-callout="example"] { --callout-color: #7c4dff; --callout-bg: #f5f0ff; --callout-title-bg: rgba(124,77,255,0.08); }
.callout[data-callout="quote"],
.callout[data-callout="cite"] { --callout-color: #9e9e9e; --callout-bg: #f5f5f5; --callout-title-bg: rgba(158,158,158,0.08); }

/* Callout Manager custom callouts: pick up inline styles from data attributes */
.callout[style*="--callout-color"] {
  border-left-color: var(--callout-color);
}

/* Nested callouts */
.callout .callout {
  margin: 2mm 0;
}

/* --- Table of contents --- */
.toc {
  page-break-after: always;
}
/* Only a cover pushes the TOC to its own page: as the first element of the
   document, a break before it would leave page 1 blank. */
.cover + .toc {
  page-break-before: always;
}
.toc h2 {
  border-bottom: none;
  margin-bottom: 8mm;
}
.toc ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
.toc li {
  margin: 0;
  padding: 2mm 0;
  border-bottom: 1px dotted #ddd;
  font-size: 10pt;
  color: #333;
}
.toc li.toc-h3 {
  padding-left: 8mm;
  font-size: 9pt;
  color: #666;
}
.toc li a {
  color: inherit;
  text-decoration: none;
}
.toc li a::after {
  content: target-counter(attr(href), page);
  float: right;
  color: ${a};
  font-weight: 600;
}

/* --- Legal notice --- */
.legal-footer {
  margin-top: 15mm;
  padding-top: 5mm;
  border-top: 1px solid #ccc;
  font-size: 7pt;
  color: #888;
  text-align: justify;
  line-height: 1.5;
}
.legal-footer .legal-title {
  font-weight: 700;
  color: #666;
  text-align: center;
  margin-bottom: 2mm;
}
${theme.watermarkText ? `
/* --- Watermark --- */
.rhino-watermark {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(${theme.watermarkRotation}deg);
  font-size: ${theme.watermarkFontSize};
  color: ${theme.watermarkColor};
  opacity: ${theme.watermarkOpacity};
  pointer-events: none;
  z-index: 1000;
  white-space: nowrap;
  font-weight: 700;
  letter-spacing: 2px;
  text-transform: uppercase;
}
` : ""}
`;
}

/**
 * Build the running header markup (text on the left, logo on the right).
 */
function buildRunningHeader(theme: PdfTheme, vars: DocVars, logoDataUri: string): string {
  const logoImg = logoDataUri ? `<img src="${logoDataUri}" alt="Logo">` : "";
  const headerLogo =
    theme.showHeaderLogo && logoDataUri
      ? `<div class="running-header-logo">${logoImg}</div>`
      : "";
  const headerText = theme.headerText
    ? `<div class="running-header-text">${escapeHtml(resolveTextVariables(theme.headerText, vars))}</div>`
    : "";
  return `${headerText}\n  ${headerLogo}`;
}

/**
 * Build the running footer markup (pagination counters + optional text).
 */
function buildRunningFooter(theme: PdfTheme, vars: DocVars): string {
  let footerContent = "";
  if (theme.showPagination) {
    footerContent = buildPagination(theme.paginationFormat);
  }
  if (theme.footerText) {
    const resolvedFooter = escapeHtml(resolveTextVariables(theme.footerText, vars));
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
 * Render external links according to the theme's urlDisplay mode:
 * - "inline": append the URL in parentheses after the link
 * - "footnote": move the URL into a paged.js footnote at the bottom of the page
 * - "off": leave links unchanged
 */
function applyUrlDisplay(html: string, mode: PdfTheme["urlDisplay"]): string {
  if (mode === "off") return html;
  return html.replace(
    /<a\s([^>]*?)href="(https?:\/\/[^"]+)"([^>]*?)>([\s\S]*?)<\/a>/gi,
    (_m, pre: string, href: string, post: string, inner: string) => {
      const anchor = `<a ${pre}href="${href}"${post}>${inner}</a>`;
      if (mode === "inline") {
        return `${anchor} <span class="rhino-url">(${escapeHtml(href)})</span>`;
      }
      // footnote
      return `${anchor}<span class="rhino-footnote">${escapeHtml(href)}</span>`;
    }
  );
}

/**
 * Build the classification banner markup (running element, every page).
 */
function buildClassification(theme: PdfTheme, vars: DocVars): string {
  if (!theme.classificationText) return "";
  return `<div class="running-classification">${escapeHtml(resolveTextVariables(theme.classificationText, vars))}</div>`;
}

/**
 * Build the cover page markup (logo + title + subtitle + optional info block).
 */
function buildCover(
  theme: PdfTheme,
  title: string,
  logoDataUri: string,
  coverInfo: InfoRow[] = []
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
    <div class="cover">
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
 * Build the <script> blocks that run paged.js and signal render completion.
 *
 * Completion protocol (read by pdf.ts):
 * - paged.js fires PagedConfig.after(flow) once pagination is done. We then wait
 *   for fonts + two paint frames so every page is fully laid out before capture,
 *   record window.__rhinoState = {status: "done", pages: N}, and set
 *   document.title = "PAGED_READY".
 * - A long fallback (150s) only fires if paged.js never completes (hang/crash);
 *   it marks the state as "timeout" so the export side knows the PDF may be
 *   incomplete instead of silently truncating it.
 */
function buildHeadScripts(theme: PdfTheme, nonce: string): string {
  const pagedJsB64 = process.env.PAGED_JS_B64;
  return `  <script nonce="${nonce}">
    window.__rhinoErrors = [];
    window.onerror = function(msg, src, line, col, err) {
      window.__rhinoErrors.push({msg: msg, src: src, line: line, err: String(err)});
    };
    window.PagedConfig = {
      auto: true,
      after: function(flow) {${buildOutlineScript()}${buildWatermarkScript(theme)}
        var pageCount = (flow && flow.total) || document.querySelectorAll(".pagedjs_page").length;
        var signalReady = function() {
          window.__rhinoState = { status: "done", pages: pageCount };
          document.title = "PAGED_READY";
        };
        var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        fontsReady.then(function() {
          requestAnimationFrame(function() { requestAnimationFrame(signalReady); });
        });
      }
    };
  </script>
  <script nonce="${nonce}">
    try {
      eval(atob("${pagedJsB64}"));
    } catch(e) {
      window.__rhinoErrors.push({msg: "eval failed", err: String(e)});
      window.__rhinoState = { status: "error", pages: 0 };
      document.title = "PAGED_READY";
    }
    setTimeout(function() {
      if (!window.__rhinoState) {
        window.__rhinoErrors.push({msg: "paged.js timeout fallback triggered"});
        window.__rhinoState = { status: "timeout", pages: document.querySelectorAll(".pagedjs_page").length };
        document.title = "PAGED_READY";
      }
    }, 150000);
  </script>`;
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
 * Fonts are always inlined, paged.js injects <style> elements and is started
 * by eval().
 */
function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'none'",
    "img-src file: data: https: http:",
    "font-src data:",
    "style-src 'unsafe-inline'",
    `script-src 'nonce-${nonce}' 'unsafe-eval'`,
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
 */
function assembleDocument(css: string, theme: PdfTheme, body: string): string {
  const safeCss = css.replace(/<\//g, "<\\/");
  const nonce = randomNonce();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(nonce)}">
  <style>${safeCss}</style>
${buildHeadScripts(theme, nonce)}
</head>
<body>
${body}
</body>
</html>`;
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
  coverInfo: InfoRow[] = []
): string {
  const theme = validTheme(rawTheme);
  const { logoDataUri } = assets;
  const css = buildCss(theme, assets.fontFaceCss);

  // Table of contents and numbering (anchor IDs and numbers written into the body)
  let toc = "";
  let processedBody = bodyHtml;
  if (theme.showToc || theme.numberHeadings) {
    const extracted = extractHeadings(bodyHtml, { numbered: theme.numberHeadings });
    processedBody = extracted.html;
    if (theme.showToc) toc = buildTocHtml(extracted.headings, theme.tocTitle || "Table of Contents");
  }
  processedBody = applyUrlDisplay(processedBody, theme.urlDisplay);

  const body = [
    buildRunningHeader(theme, vars, logoDataUri),
    buildRunningFooter(theme, vars),
    buildClassification(theme, vars),
    buildCover(theme, title, logoDataUri, coverInfo),
    toc,
    processedBody,
    buildLegal(theme),
  ].join("\n  ");

  return assembleDocument(css, theme, body);
}

/**
 * Per-section page-break settings, resolved from each note's own frontmatter.
 */
export interface MergedSection {
  title: string;
  bodyHtml: string;
  pageBreaks?: { h1: boolean; h2: boolean; h3: boolean };
}

/**
 * A merged document has a single stylesheet, so the theme's global
 * `h2 { break-before: page }` cannot vary per note. Emit one scoped rule per
 * section instead. The section's own title is excluded: it already starts a
 * page, and breaking before it would leave a blank one.
 */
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
  const { logoDataUri } = assets;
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

    // Extract sub-headings (H2/H3) from the section body
    let sectionBody = s.bodyHtml;
    if (theme.showToc || theme.numberHeadings) {
      const extracted = extractHeadings(s.bodyHtml, {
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

    return `<div class="merged-section" data-sec="${i}">
      <h2 id="${sectionId}" class="merged-section-title">${numberSpan(num)}${escapeHtml(s.title)}</h2>
      ${sectionBody}
    </div>`;
  }).join("\n");
  const sectionsHtml = applyUrlDisplay(processedSections, theme.urlDisplay);

  // Table of contents for merged document
  let toc = "";
  if (theme.showToc) {
    toc = buildTocHtml(allHeadings, theme.tocTitle || "Table of Contents");
  }

  const body = [
    buildRunningHeader(theme, vars, logoDataUri),
    buildRunningFooter(theme, vars),
    buildClassification(theme, vars),
    buildCover(theme, mergedTitle, logoDataUri),
    toc,
    sectionsHtml,
    buildLegal(theme),
  ].join("\n  ");

  return assembleDocument(css, theme, body);
}

interface Heading {
  level: number;
  text: string;
  id: string;
  /** Number label with its trailing space ("1. ", "1.2 "), or "". */
  num: string;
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
  const html = bodyHtml.replace(/<(h[23])([^>]*)>([\s\S]*?)<\/\1>/gi, (_match: string, tag: string, attrs: string, content: string) => {
    const level = parseInt(tag[1]);
    const text = content.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").trim();
    // Reuse an existing id if the heading already has one (avoids a duplicate id
    // attribute, which would break the TOC anchor and target-counter).
    const existing = attrs.match(/\sid="([^"]+)"/i);
    const id = existing ? existing[1] : `toc-${counter++}`;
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
    }
    headings.push({ level, text, id, num });
    const newAttrs = existing ? attrs : `${attrs} id="${id}"`;
    return `<${tag}${newAttrs}>${numberSpan(num)}${content}</${tag}>`;
  });
  return { html, headings, counterEnd: counter };
}

/**
 * Build a table of contents HTML block from headings.
 */
function buildTocHtml(headings: Heading[], tocTitle = "Table of Contents"): string {
  if (headings.length === 0) return "";
  const items = headings.map((h) => {
    const cls = h.level === 3 ? ' class="toc-h3"' : "";
    return `<li${cls}><a href="#${h.id}">${numberSpan(h.num)}${escapeHtml(h.text)}</a></li>`;
  }).join("\n      ");
  return `
    <div class="toc">
      <h2>${escapeHtml(tocTitle)}</h2>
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
  return html.replace(/<img([^>]*)\ssrc="([^"]+)"([^>]*)>/gi, (match: string, before: string, src: string, after: string) => {
    // Skip data URIs and absolute URLs
    if (src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://") || src.startsWith("file://")) {
      return match;
    }

    // Strip Obsidian's app:// protocol
    let resolvedPath: string = src;
    if (src.startsWith("app://")) {
      // app://local/<absolute-path> or app://obsidian.md/<absolute-path>
      const appMatch = src.match(/^app:\/\/[^/]+(\/.+)$/);
      // Already percent-encoded, as a file:// URL needs to be: decoding it
      // would turn a "#" in a file name into a URL fragment.
      if (appMatch) return `<img${before} src="file://${appMatch[1]}"${after}>`;
    }

    // Relative path — resolve from vault root
    // Decode percent-encoded characters. A raw "%" (src="100%.png" written in
    // HTML) is not an escape: keep the path as is rather than fail the export.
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
    return `<img${before} src="file://${encodeURI(absolutePath).replace(/#/g, "%23")}"${after}>`;
  });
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
        var headings = document.querySelectorAll("h1, h2, h3");
        for (var i = 0; i < headings.length; i++) {
          var h = headings[i];
          var page = h.closest(".pagedjs_page");
          if (page) {
            var pageNum = parseInt(page.getAttribute("data-page-number") || "0");
            window.__rhinoOutline.push({
              title: h.textContent || "",
              level: parseInt(h.tagName[1]),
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
 */
export function applyPageBreaks(md: string): string {
  return md.replace(
    /^[ \t]*<!--\s*pagebreak\s*-->[ \t]*$/gim,
    '<div class="rhino-pagebreak"></div>'
  );
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
