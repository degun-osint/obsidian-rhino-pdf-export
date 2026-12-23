/**
 * The theme field registry: the single source for every PdfTheme field.
 *
 * Each entry declares the field's kind, its default (the one of a new theme),
 * whether a note can override it from its `rhino-pdf` frontmatter block, and
 * how the theme editor and the export modals present it. From it derive the
 * PdfTheme type, createBlankTheme() and the built-in themes, the validator
 * shared by the themes file, JSON import and frontmatter (frontmatter.ts), the
 * theme editor (settings.ts) and the "This document" section (doc-config-ui.ts).
 *
 * Adding a field: an entry in FIELDS, its place in EDITOR_GROUPS, and the rule
 * that uses it in print.css (through its `css.var`). Nothing else, unless the
 * field changes the markup (render.ts) or the @page rule (buildCss).
 *
 * Key order matters and is that of the stored data: it is the order of the
 * themes file, of an exported theme, and of the YAML written back into a note.
 * A new field goes where it belongs in the document, not necessarily last.
 */

/**
 * One font file from the vault, embedded as an @font-face rule.
 *
 * A family needs one entry per weight/style it ships: without a real bold file,
 * the renderer synthesizes one and it shows in print.
 */
export interface CustomFont {
  /** CSS family name to use in bodyFont/codeFont, e.g. "Marianne". */
  family: string;
  /** Vault-relative path, e.g. "assets/fonts/Marianne-Regular.woff2". */
  path: string;
  /** A single weight ("400") or a variable-font range ("400 700"). */
  weight: string;
  style: "normal" | "italic";
}

export interface Margins {
  top: string;
  right: string;
  bottom: string;
  left: string;
}

export const MARGIN_SIDES = ["top", "right", "bottom", "left"] as const;

/**
 * Page dimensions for the sizes `@page size` accepts, portrait. They also size
 * the off-screen host notes are rendered into (render.ts); the PDF geometry
 * itself comes from the `@page` rule.
 */
export const PAGE_DIMS = {
  A3: { w: "297mm", h: "420mm" },
  A4: { w: "210mm", h: "297mm" },
  A5: { w: "148mm", h: "210mm" },
  Letter: { w: "8.5in", h: "11in" },
  Legal: { w: "8.5in", h: "14in" },
  Tabloid: { w: "11in", h: "17in" },
} as const;

export type PageSize = keyof typeof PAGE_DIMS;
const PAGE_SIZES = Object.keys(PAGE_DIMS) as PageSize[];

/** Placeholders accepted by the header, footer and classification texts. */
const TEXT_VARIABLES = "{title}, {filename}, {author}, {date}, {time}, {fm.key}";
/** Also accepted by the header and footer, which are drawn on every page. */
const RUNNING_VARIABLES = `${TEXT_VARIABLES}, {page}, {pages}, {section}, {logo}, {classification}`;
const zoneUi = (label: string, classic: string) => ({
  label,
  desc: `Empty: ${classic}. Variables: ${RUNNING_VARIABLES}`,
});

/** Palette roles a heading can take its color from. */
const COLOR_ROLES = ["primary", "accent", "text", "muted"] as const;
const COLOR_ROLE_MAP = {
  primary: "var(--rh-primary)",
  accent: "var(--rh-accent)",
  text: "var(--rh-text)",
  muted: "var(--rh-text-muted)",
} as const;
const COLOR_ROLE_OPTIONS = [["primary", "Primary"], ["accent", "Accent"], ["text", "Text"], ["muted", "Muted text"]] as const;
const CASES = ["none", "uppercase"] as const;
const CASE_MAP = { none: "none", uppercase: "uppercase" } as const;
const CASE_OPTIONS = [["none", "As written"], ["uppercase", "Uppercase"]] as const;
/** Heading decorations: none, a full-width rule under it, a short accent bar under it. */
const DECORATIONS = ["none", "rule", "bar"] as const;
const DECORATION_OPTIONS = [["none", "None"], ["rule", "Full-width rule"], ["bar", "Short bar"]] as const;
const WEIGHT_SLIDER = { min: 100, max: 900, step: 100 };

/** How the theme editor shows a field. Without it, the kind decides. */
interface EditorUi {
  label: string;
  desc?: string;
  placeholder?: string;
  /** A multi-line text area instead of a one-line input. */
  textarea?: boolean;
  /** Store the value trimmed. */
  trim?: boolean;
  /** Choices of an enum: [value, label]. Defaults to the values themselves. */
  options?: readonly (readonly [string, string])[];
  /** Range of a number's slider (narrower than what validation accepts). */
  slider?: { min: number; max: number; step: number };
}

/** How the export modals' "This document" section shows a field. */
interface ExportUi {
  label: string;
  desc?: string;
}

/**
 * What a change of the field does to a rendered document:
 * - paint: only a CSS custom property changes; no repagination needed.
 * - layout: the same HTML, but it has to be paginated again.
 * - structure: the HTML itself changes.
 * - export: nothing on the page (PDF properties).
 */
export type Effect = "paint" | "layout" | "structure" | "export";

/**
 * Custom property carrying the value into the static stylesheet (print.css),
 * declared on :root by buildCss(). `unit` is appended to a number. Only kinds
 * whose values are whitelisted can have one (see FieldDef): a free text in the
 * stylesheet could carry a url() and make the export touch the network.
 */
interface CssVar {
  css?: { var: `--rh-${string}`; unit?: string };
}

/**
 * An enum reaches the stylesheet in one of two ways, both closed: the value
 * picks a CSS value from `css.map` (written by code, never by the theme), or it
 * is written as an attribute on <html>, `data-rh-<variant>="<value>"`, that
 * print.css selects on. Attributes on <html> reach the body and the margin
 * boxes alike, and survive paged.js (body is split, <html> is not).
 */
interface EnumCss {
  css?: { var: `--rh-${string}`; map: Readonly<Record<string, string>> };
  variant?: string;
}

interface Common {
  effect: Effect;
  /** A note can override it from its `rhino-pdf` block. */
  doc?: boolean;
  ui: EditorUi;
  /** Offered in the export modals, see MODAL_FIELDS and BATCH_FIELDS. */
  exportUi?: ExportUi;
}

/**
 * - text: any string. color, length, font: a string that is written into the
 *   stylesheet, hence whitelisted (frontmatter.ts). lang: a language tag,
 *   written into lang attributes, whitelisted too.
 * - margins: four lengths. keyList: frontmatter keys. fonts: CustomFont[].
 * - css: the theme's own stylesheet, checked by css-guard.ts and written last.
 */
export type FieldDef = Common &
  (
    | { kind: "text"; default: string }
    | ({ kind: "color" | "length" | "font"; default: string } & CssVar)
    | { kind: "lang"; default: string }
    | { kind: "css"; default: string }
    | { kind: "boolean"; default: boolean }
    | ({ kind: "number"; default: number; min: number; max: number } & CssVar)
    | ({ kind: "enum"; default: string; values: readonly string[] } & EnumCss)
    | { kind: "margins"; default: Margins }
    | { kind: "keyList"; default: readonly string[] }
    | { kind: "fonts"; default: readonly CustomFont[] }
  );

export const FIELDS = {
  primaryColor: { kind: "color", effect: "paint", css: { var: "--rh-primary" }, default: "#333333", doc: true, ui: { label: "Primary color" } },
  accentColor: { kind: "color", effect: "paint", css: { var: "--rh-accent" }, default: "#666666", doc: true, ui: { label: "Accent color" } },
  textColor: { kind: "color", effect: "paint", css: { var: "--rh-text" }, default: "#2c2c2c", doc: true, ui: { label: "Text color" } },
  mutedColor: {
    kind: "color", effect: "paint", css: { var: "--rh-text-muted" }, default: "#666", doc: true,
    ui: { label: "Muted text color", desc: "Secondary text: lower table of contents entries, legal notice title" },
  },
  surfaceColor: {
    kind: "color", effect: "paint", css: { var: "--rh-surface" }, default: "#f0f4fa", doc: true,
    ui: { label: "Surface color", desc: "Background of inline code and of callouts without a color of their own" },
  },
  ruleColor: {
    kind: "color", effect: "paint", css: { var: "--rh-rule" }, default: "#e0e0e0", doc: true,
    ui: { label: "Rule color", desc: "Lines between table rows and in the cover info block" },
  },
  pageBackground: {
    kind: "color", effect: "paint", css: { var: "--rh-background" }, default: "#ffffff", doc: true,
    ui: { label: "Page background", desc: "Color of the whole sheet, margins included. Band and minimal covers keep their own (Cover background)" },
  },
  severityCritical: {
    kind: "color", effect: "paint", css: { var: "--rh-sev-critical" }, default: "#7a1f1f", doc: true,
    ui: { label: "Critical", desc: "Severity blocks (> [!severity|critical]): critique, critical" },
  },
  severityHigh: {
    kind: "color", effect: "paint", css: { var: "--rh-sev-high" }, default: "#b5541c", doc: true,
    ui: { label: "High", desc: "élevée, haute, high, major" },
  },
  severityModerate: {
    kind: "color", effect: "paint", css: { var: "--rh-sev-moderate" }, default: "#4f6d8a", doc: true,
    ui: { label: "Moderate", desc: "modérée, moyenne, moderate, medium" },
  },
  severityLow: {
    kind: "color", effect: "paint", css: { var: "--rh-sev-low" }, default: "#4d7a4f", doc: true,
    ui: { label: "Low", desc: "faible, basse, low, minor. Any other level takes the accent color" },
  },
  // 1.6: the cards of a cards block take the palette (primary, primary
  // lightened, accent) unless the theme gives them their own colors: a
  // monochrome palette, Minimal's, gives three grey cards.
  cardColors: {
    kind: "enum", effect: "paint", variant: "cards", default: "palette", values: ["palette", "custom"], doc: true,
    ui: {
      label: "Card colors",
      desc: "Cards blocks (> [!cards|3]), first, second and third card of a row",
      options: [["palette", "Theme palette: primary, primary lightened, accent"], ["custom", "The three colors below"]],
    },
  },
  cardColor1: { kind: "color", effect: "paint", css: { var: "--rh-card-1" }, default: "#0b3c5d", doc: true, ui: { label: "First card" } },
  cardColor2: { kind: "color", effect: "paint", css: { var: "--rh-card-2" }, default: "#608096", doc: true, ui: { label: "Second card" } },
  cardColor3: { kind: "color", effect: "paint", css: { var: "--rh-card-3" }, default: "#b5541c", doc: true, ui: { label: "Third card" } },
  logoPath: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Logo", desc: "Relative path in vault (e.g. assets/logo.png)", placeholder: "assets/logo.png", trim: true },
  },

  showCover: {
    kind: "boolean", effect: "structure", default: true, doc: true,
    ui: { label: "Cover page" },
    exportUi: { label: "Cover page" },
  },
  // 1.5 (D1): with a cover, the first heading 1 that repeats the title is
  // removed from the body; in a merge, the one repeating its note's title. On:
  // the 1.4 behavior, the title printed twice.
  titleHeadingInBody: {
    kind: "boolean", effect: "structure", default: false, doc: true,
    ui: {
      label: "Keep the title heading in the body",
      desc: "With a cover page, the first heading 1 repeating the title is left out of the body; in a merge, the one repeating a note's title. Turn on to keep it.",
    },
  },
  showToc: {
    kind: "boolean", effect: "structure", default: false, doc: true,
    ui: { label: "Table of contents", desc: "Auto-generated from h2/h3 headings, after the cover page" },
    exportUi: { label: "Table of contents" },
  },
  tocTitle: { kind: "text", effect: "structure", default: "Table of Contents", doc: true, ui: { label: "Table of contents title" } },
  tocDepth: {
    kind: "enum", effect: "structure", default: "h3", values: ["h2", "h3"], doc: true,
    ui: {
      label: "Table of contents depth",
      desc: "In a merge, the notes alone or the notes and their headings",
      options: [["h2", "Headings 2"], ["h3", "Headings 2 and 3"]],
    },
  },
  tocStyle: {
    kind: "enum", effect: "structure", variant: "toc", default: "rule", values: ["rule", "leaders"], doc: true,
    ui: {
      label: "Table of contents style",
      desc: "Leaders: dots up to the page number, top entries in bold, numbers in the accent color",
      options: [["rule", "Dotted line under each entry"], ["leaders", "Dot leaders"]],
    },
  },
  subtitle: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Subtitle" },
    exportUi: { label: "Subtitle", desc: "Shown under the title on the cover" },
  },
  // Not overridable: the document-level `coverInfo` key supersedes it.
  coverInfoFields: {
    kind: "keyList", effect: "structure", default: [],
    ui: {
      label: "Cover info block",
      desc: "Frontmatter keys listed on the cover by default, comma-separated (e.g. author, date)",
      placeholder: "author, date",
    },
  },

  showHeaderLogo: { kind: "boolean", effect: "structure", default: false, doc: true, ui: { label: "Header logo" } },
  headerLogoHeight: { kind: "length", effect: "paint", css: { var: "--rh-header-logo-height" }, default: "12mm", doc: true, ui: { label: "Header logo height" } },
  headerText: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Header text", desc: `Variables: ${TEXT_VARIABLES}`, placeholder: "{title}" },
    exportUi: { label: "Header text", desc: `Variables: ${TEXT_VARIABLES}` },
  },

  showPagination: { kind: "boolean", effect: "structure", default: true, doc: true, ui: { label: "Pagination" } },
  paginationFormat: {
    kind: "text", effect: "structure", default: "{page} / {pages}", doc: true,
    ui: { label: "Pagination format", desc: 'Use {page} and {pages}, e.g. "{page} / {pages}" or "Page {page} of {pages}"' },
  },
  footerText: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Footer text", desc: `Variables: ${TEXT_VARIABLES}` },
    exportUi: { label: "Footer text", desc: `Variables: ${TEXT_VARIABLES}` },
  },
  // 1.5 (D2): page 1 is bare only when it is a cover. On: the 1.4 behavior,
  // page 1 bare whatever it holds.
  bareFirstPage: {
    kind: "boolean", effect: "layout", default: false, doc: true,
    ui: { label: "Bare first page", desc: "No header, footer or page number on page 1, even without a cover page. A cover page is always bare." },
  },
  // 1.5: six zones. An empty one shows what 1.4 put there, so a theme or a
  // note that sets none renders as before.
  headerLeft: { kind: "text", effect: "structure", default: "", doc: true, ui: zoneUi("Header left", "the header text") },
  headerCenter: { kind: "text", effect: "structure", default: "", doc: true, ui: zoneUi("Header center", "the classification") },
  headerRight: { kind: "text", effect: "structure", default: "", doc: true, ui: zoneUi("Header right", "the header logo") },
  footerLeft: { kind: "text", effect: "structure", default: "", doc: true, ui: zoneUi("Footer left", "nothing") },
  footerCenter: { kind: "text", effect: "structure", default: "", doc: true, ui: zoneUi("Footer center", "the page number (unless another zone shows {page}) and the footer text") },
  footerRight: { kind: "text", effect: "structure", default: "", doc: true, ui: zoneUi("Footer right", "nothing") },
  sectionLevel: {
    kind: "enum", effect: "layout", default: "h2", values: ["h1", "h2", "h3"], doc: true,
    ui: { label: "Section heading", desc: "The heading level {section} shows: the last one met on the page or before it", options: [["h1", "Heading 1"], ["h2", "Heading 2"], ["h3", "Heading 3"]] },
  },
  runningFontSize: { kind: "length", effect: "paint", css: { var: "--rh-running-size" }, default: "9px", doc: true, ui: { label: "Header and footer size" } },
  runningColor: { kind: "color", effect: "paint", css: { var: "--rh-running" }, default: "#999", doc: true, ui: { label: "Header and footer color" } },
  runningCase: {
    kind: "enum", effect: "paint", css: { var: "--rh-running-case", map: CASE_MAP }, default: "none", values: CASES, doc: true,
    ui: { label: "Header and footer case", options: CASE_OPTIONS },
  },
  runningLetterSpacing: {
    kind: "length", effect: "paint", css: { var: "--rh-running-tracking" }, default: "0", doc: true,
    ui: { label: "Header and footer letter spacing", desc: "e.g. 0.1em" },
  },
  headerRule: {
    kind: "boolean", effect: "layout", default: false, doc: true,
    ui: { label: "Rule under the header", desc: "A line across the page under the header, in the rule color. The header sits on it." },
  },
  footerRule: {
    kind: "boolean", effect: "layout", default: false, doc: true,
    ui: { label: "Rule above the footer", desc: "A line across the page above the footer, in the rule color. The footer hangs from it." },
  },

  // 1.5: cover templates. classic is the 1.4 cover, unchanged. band and
  // minimal are full pages of their own (paged.js named page "cover").
  coverTemplate: {
    kind: "enum", effect: "structure", default: "classic", values: ["classic", "band", "minimal"], doc: true,
    ui: {
      label: "Cover template",
      desc: "Classic: title block at the top of page 1. Band and minimal: a full page, with the eyebrow, header, info grid and footer below.",
      options: [["classic", "Classic"], ["band", "Band"], ["minimal", "Minimal"]],
    },
  },
  coverEyebrow: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Cover eyebrow", desc: `Small line above the title (band and minimal). Variables: ${TEXT_VARIABLES}` },
  },
  coverHeader: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Cover header", desc: `Top of the cover, one line per line (band and minimal). Variables: ${TEXT_VARIABLES}`, textarea: true },
  },
  coverFooter: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Cover footer", desc: `Bottom of the cover (band and minimal). Variables: ${TEXT_VARIABLES}` },
  },
  coverBackground: {
    kind: "color", effect: "paint", css: { var: "--rh-cover-bg" }, default: "#ffffff", doc: true,
    ui: { label: "Cover background", desc: "Page color of the band and minimal covers" },
  },
  coverImagePath: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Cover image", desc: "Relative path in vault, shown full page behind the band and minimal covers", placeholder: "assets/cover.jpg", trim: true },
  },

  urlDisplay: {
    kind: "enum", effect: "structure", default: "off", values: ["off", "inline", "footnote"], doc: true,
    ui: {
      label: "External links",
      desc: "How to display the address of external links in the PDF",
      options: [["off", "Keep as links"], ["inline", "Show inline"], ["footnote", "As footnote"]],
    },
  },
  // 1.7: until then links printed in the browser's blue, which is the default:
  // a theme from before 1.7 prints as it did.
  linkColor: {
    kind: "color", effect: "paint", css: { var: "--rh-link" }, default: "#0000ee", doc: true,
    ui: { label: "Link color", desc: "Links that lead somewhere: web pages, headings, other notes printed in the PDF. A link that leads nowhere prints as text." },
  },
  // 1.7: a link to a note outside the PDF prints as text, or the note is added
  // after the document and the link leads to it.
  internalLinks: {
    kind: "enum", effect: "structure", default: "text", values: ["text", "appendix"], doc: true,
    ui: {
      label: "Links to other notes",
      desc: "A note that is not in the PDF: its links print as text, or the note is added at the end as an appendix and its links lead there. Notes linked from an appendix are added too.",
      options: [["text", "Print as text"], ["appendix", "Add the notes as appendices"]],
    },
    exportUi: { label: "Linked notes as appendices" },
  },
  appendixTitle: { kind: "text", effect: "structure", default: "Appendices", doc: true, ui: { label: "Appendices title" } },
  appendixHiddenProperties: {
    kind: "keyList", effect: "structure", default: ["aliases", "cssclasses", "tags"],
    ui: {
      label: "Properties left out of appendices",
      desc: "Each appendix starts with a table of its note's properties, without these keys (comma-separated). An identifier (id, or a key ending in _id) and rhino-pdf are never shown.",
      placeholder: "aliases, cssclasses, tags",
    },
  },

  numberHeadings: {
    kind: "boolean", effect: "structure", default: false, doc: true,
    ui: { label: "Number headings", desc: "Automatically number H2/H3 headings (1, 1.1, …), synced with the table of contents" },
  },

  showLegal: { kind: "boolean", effect: "structure", default: false, doc: true, ui: { label: "Legal notice" } },
  legalTitle: { kind: "text", effect: "structure", default: "", doc: true, ui: { label: "Legal notice title" } },
  legalText: { kind: "text", effect: "structure", default: "", doc: true, ui: { label: "Legal notice text", textarea: true } },

  bodyFont: {
    kind: "font", effect: "layout", css: { var: "--rh-font-body" }, default: "'Inter', sans-serif", doc: true,
    ui: { label: "Body font", desc: "CSS font stack, e.g. 'Inter', sans-serif. Inter and JetBrains Mono are bundled." },
  },
  headingFont: {
    kind: "font", effect: "layout", css: { var: "--rh-font-heading" }, default: "inherit", doc: true,
    ui: { label: "Heading font", desc: "CSS font stack for headings and the cover title. inherit: the body font." },
  },
  codeFont: { kind: "font", effect: "layout", css: { var: "--rh-font-code" }, default: "'JetBrains Mono', monospace", doc: true, ui: { label: "Code font" } },
  bodyFontSize: { kind: "length", effect: "layout", css: { var: "--rh-font-size" }, default: "10pt", doc: true, ui: { label: "Font size" } },
  language: {
    kind: "lang", effect: "layout", default: "en", doc: true,
    ui: { label: "Language", desc: "Language of the text, as a tag such as en, fr or de-CH. Hyphenation follows its rules.", placeholder: "en" },
  },
  hyphenation: {
    kind: "enum", effect: "layout", variant: "hyphens", default: "off", values: ["off", "auto"], doc: true,
    ui: {
      label: "Hyphenation",
      desc: "Break long words at line ends, in the running text. Needs the system's dictionary for the language: without one, nothing is hyphenated.",
      options: [["off", "Off"], ["auto", "Automatic"]],
    },
  },
  // Not overridable: a note could point it at any file of the vault.
  customFonts: { kind: "fonts", effect: "layout", default: [], ui: { label: "Embedded fonts" } },

  // Headings. h4 had no rule before 1.5: its defaults are the browser's own
  // (1em, bold, text color). h1 neither, and was given a style in 1.5 (D1).
  h1Size: { kind: "length", effect: "layout", css: { var: "--rh-h1-size" }, default: "20pt", doc: true, ui: { label: "Size" } },
  h1Weight: { kind: "number", effect: "layout", css: { var: "--rh-h1-weight" }, default: 700, min: 100, max: 900, doc: true, ui: { label: "Weight", slider: WEIGHT_SLIDER } },
  h1Color: { kind: "enum", effect: "paint", css: { var: "--rh-h1-color", map: COLOR_ROLE_MAP }, default: "primary", values: COLOR_ROLES, doc: true, ui: { label: "Color", options: COLOR_ROLE_OPTIONS } },
  h1Case: { kind: "enum", effect: "layout", css: { var: "--rh-h1-case", map: CASE_MAP }, default: "none", values: CASES, doc: true, ui: { label: "Case", options: CASE_OPTIONS } },
  h1LetterSpacing: { kind: "length", effect: "layout", css: { var: "--rh-h1-tracking" }, default: "0", doc: true, ui: { label: "Letter spacing", desc: "e.g. 0.05em" } },
  h1Decoration: { kind: "enum", effect: "layout", variant: "h1-deco", default: "none", values: DECORATIONS, doc: true, ui: { label: "Decoration", options: DECORATION_OPTIONS } },
  h2Size: { kind: "length", effect: "layout", css: { var: "--rh-h2-size" }, default: "14pt", doc: true, ui: { label: "Size" } },
  h2Weight: { kind: "number", effect: "layout", css: { var: "--rh-h2-weight" }, default: 700, min: 100, max: 900, doc: true, ui: { label: "Weight", slider: WEIGHT_SLIDER } },
  h2Color: { kind: "enum", effect: "paint", css: { var: "--rh-h2-color", map: COLOR_ROLE_MAP }, default: "primary", values: COLOR_ROLES, doc: true, ui: { label: "Color", options: COLOR_ROLE_OPTIONS } },
  h2Case: { kind: "enum", effect: "layout", css: { var: "--rh-h2-case", map: CASE_MAP }, default: "none", values: CASES, doc: true, ui: { label: "Case", options: CASE_OPTIONS } },
  h2LetterSpacing: { kind: "length", effect: "layout", css: { var: "--rh-h2-tracking" }, default: "0", doc: true, ui: { label: "Letter spacing", desc: "e.g. 0.05em" } },
  h2Decoration: { kind: "enum", effect: "layout", variant: "h2-deco", default: "rule", values: DECORATIONS, doc: true, ui: { label: "Decoration", options: DECORATION_OPTIONS } },
  h3Size: { kind: "length", effect: "layout", css: { var: "--rh-h3-size" }, default: "11pt", doc: true, ui: { label: "Size" } },
  h3Weight: { kind: "number", effect: "layout", css: { var: "--rh-h3-weight" }, default: 600, min: 100, max: 900, doc: true, ui: { label: "Weight", slider: WEIGHT_SLIDER } },
  h3Color: { kind: "enum", effect: "paint", css: { var: "--rh-h3-color", map: COLOR_ROLE_MAP }, default: "accent", values: COLOR_ROLES, doc: true, ui: { label: "Color", options: COLOR_ROLE_OPTIONS } },
  h3Case: { kind: "enum", effect: "layout", css: { var: "--rh-h3-case", map: CASE_MAP }, default: "none", values: CASES, doc: true, ui: { label: "Case", options: CASE_OPTIONS } },
  h3LetterSpacing: { kind: "length", effect: "layout", css: { var: "--rh-h3-tracking" }, default: "0", doc: true, ui: { label: "Letter spacing", desc: "e.g. 0.05em" } },
  h3Decoration: { kind: "enum", effect: "layout", variant: "h3-deco", default: "none", values: DECORATIONS, doc: true, ui: { label: "Decoration", options: DECORATION_OPTIONS } },
  h4Size: { kind: "length", effect: "layout", css: { var: "--rh-h4-size" }, default: "1em", doc: true, ui: { label: "Size" } },
  h4Weight: { kind: "number", effect: "layout", css: { var: "--rh-h4-weight" }, default: 700, min: 100, max: 900, doc: true, ui: { label: "Weight", slider: WEIGHT_SLIDER } },
  h4Color: { kind: "enum", effect: "paint", css: { var: "--rh-h4-color", map: COLOR_ROLE_MAP }, default: "text", values: COLOR_ROLES, doc: true, ui: { label: "Color", options: COLOR_ROLE_OPTIONS } },
  h4Case: { kind: "enum", effect: "layout", css: { var: "--rh-h4-case", map: CASE_MAP }, default: "none", values: CASES, doc: true, ui: { label: "Case", options: CASE_OPTIONS } },
  h4LetterSpacing: { kind: "length", effect: "layout", css: { var: "--rh-h4-tracking" }, default: "0", doc: true, ui: { label: "Letter spacing", desc: "e.g. 0.05em" } },
  h4Decoration: { kind: "enum", effect: "layout", variant: "h4-deco", default: "none", values: DECORATIONS, doc: true, ui: { label: "Decoration", options: DECORATION_OPTIONS } },

  // Components (1.5). Each default is the 1.4 look.
  listNumberStyle: {
    kind: "enum", effect: "layout", variant: "ol", default: "default", values: ["default", "big", "circled"], doc: true,
    ui: { label: "Numbered lists", desc: "Big and circled numbers, in the accent color, apply to top-level lists", options: [["default", "Plain numbers"], ["big", "Big numbers"], ["circled", "Circled numbers"]] },
  },
  bulletStyle: {
    kind: "enum", effect: "layout", variant: "ul", default: "default", values: ["default", "dash", "square"], doc: true,
    ui: { label: "Bullet lists", desc: "Dashes and squares are drawn in the accent color", options: [["default", "Discs"], ["dash", "Dashes"], ["square", "Squares"]] },
  },
  tableStyle: {
    kind: "enum", effect: "layout", variant: "table", default: "zebra", values: ["zebra", "lined", "boxed"], doc: true,
    ui: { label: "Tables", options: [["zebra", "Striped rows"], ["lined", "Lines between rows"], ["boxed", "Boxed cells"]] },
  },
  tableHeader: {
    kind: "enum", effect: "layout", variant: "th", default: "filled", values: ["filled", "rule"], doc: true,
    ui: { label: "Table header", options: [["filled", "Filled with the primary color"], ["rule", "Primary text over a rule"]] },
  },
  tableHeaderCase: {
    kind: "enum", effect: "layout", variant: "th-case", default: "none", values: CASES, doc: true,
    ui: { label: "Table header case", desc: "Uppercase is also set smaller and letter-spaced", options: CASE_OPTIONS },
  },
  quoteStyle: {
    kind: "enum", effect: "layout", variant: "quote", default: "tinted", values: ["tinted", "bar", "plain"], doc: true,
    ui: { label: "Quotes", options: [["tinted", "Tinted, with a bar"], ["bar", "Bar only"], ["plain", "Italic, indented"]] },
  },
  calloutStyle: {
    kind: "enum", effect: "layout", variant: "callout", default: "obsidian", values: ["obsidian", "flat", "bordered"], doc: true,
    ui: { label: "Callouts", options: [["obsidian", "Tinted, with a bar"], ["flat", "Tinted only"], ["bordered", "Outlined"]] },
  },
  codeStyle: {
    kind: "enum", effect: "paint", variant: "code", default: "dark", values: ["dark", "light"], doc: true,
    ui: { label: "Code blocks", desc: "Light takes the surface and text colors", options: [["dark", "Dark"], ["light", "Light"]] },
  },
  ruleStyle: {
    kind: "enum", effect: "layout", variant: "hr", default: "gradient", values: ["gradient", "line", "dots"], doc: true,
    ui: { label: "Horizontal rules", options: [["gradient", "Gradient"], ["line", "Line in the rule color"], ["dots", "Three dots"]] },
  },
  imageCaptions: {
    kind: "enum", effect: "structure", default: "off", values: ["off", "below"], doc: true,
    ui: {
      label: "Image captions",
      desc: "Under each image whose link gives a text, centered with it: ![[image.png|Caption]] or ![Caption](image.png). A size or a file name is no caption.",
      options: [["off", "None"], ["below", "Below the image"]],
    },
  },
  // 2.1: until then the notes were the list Obsidian writes at the end of the
  // note, which stays the default.
  footnotes: {
    kind: "enum", effect: "structure", default: "end", values: ["end", "page"], doc: true,
    ui: {
      label: "Footnotes",
      desc: "Where the notes of [^1] and ^[…] go. At the bottom of the page, each note sits on the page of its call; a note called twice prints twice.",
      options: [["end", "List at the end of the note"], ["page", "At the bottom of the page"]],
    },
  },

  pageSize: {
    kind: "enum", effect: "layout", default: "A4", values: PAGE_SIZES, doc: true,
    ui: { label: "Page size" },
  },
  orientation: {
    kind: "enum", effect: "layout", default: "portrait", values: ["portrait", "landscape"], doc: true,
    ui: { label: "Orientation", options: [["portrait", "Portrait"], ["landscape", "Landscape"]] },
  },
  margins: {
    kind: "margins", effect: "layout", default: { top: "25mm", right: "20mm", bottom: "25mm", left: "20mm" }, doc: true,
    ui: { label: "Margins", desc: "Top, right, bottom, left, in CSS length units" },
  },

  pageBreakBeforeH1: { kind: "boolean", effect: "layout", default: false, doc: true, ui: { label: "Before heading 1" } },
  pageBreakBeforeH2: { kind: "boolean", effect: "layout", default: false, doc: true, ui: { label: "Before heading 2" } },
  pageBreakBeforeH3: { kind: "boolean", effect: "layout", default: false, doc: true, ui: { label: "Before heading 3" } },

  includeMetadata: {
    kind: "boolean", effect: "export", default: false, doc: true,
    ui: { label: "PDF metadata", desc: "Write title/author/subject/keywords into the PDF properties (from frontmatter)" },
  },
  // 2.3: until then images were printed as the note embeds them, which stays
  // the default. Applied at export only (image-compress.ts): the preview
  // shows the originals.
  imageCompression: {
    kind: "enum", effect: "export", default: "off", values: ["off", "print", "screen"], doc: true,
    ui: {
      label: "Image compression",
      desc: "A smaller PDF: images are scaled down, same printed size. Photos become JPEG, even PNG ones; screenshots stay lossless.",
      options: [["off", "Off: images as they are"], ["print", "For print: 300 dpi"], ["screen", "For screen: 150 dpi, smallest file"]],
    },
  },

  classificationText: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: {
      label: "Classification text",
      desc: `Centered on every page (incl. cover). Leave empty to disable. Variables: ${TEXT_VARIABLES}.`,
      placeholder: "RESTRICTED",
    },
    exportUi: { label: "Classification banner", desc: "Centered on every page. Leave empty to disable." },
  },
  classificationColor: { kind: "color", effect: "paint", css: { var: "--rh-classification" }, default: "#c0392b", doc: true, ui: { label: "Classification color" } },

  watermarkText: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Watermark text", desc: "Leave empty to disable", placeholder: "DRAFT" },
    exportUi: { label: "Watermark", desc: "Leave empty to disable" },
  },
  watermarkColor: { kind: "color", effect: "paint", css: { var: "--rh-watermark-color" }, default: "#000000", doc: true, ui: { label: "Watermark color" } },
  watermarkOpacity: {
    kind: "number", effect: "paint", css: { var: "--rh-watermark-opacity" }, default: 0.08, min: 0, max: 1, doc: true,
    ui: { label: "Watermark opacity", slider: { min: 0, max: 1, step: 0.01 } },
  },
  watermarkFontSize: { kind: "length", effect: "paint", css: { var: "--rh-watermark-size" }, default: "80pt", doc: true, ui: { label: "Watermark font size" } },
  watermarkRotation: {
    kind: "number", effect: "paint", css: { var: "--rh-watermark-rotation", unit: "deg" }, default: -45, min: -360, max: 360, doc: true,
    ui: { label: "Watermark rotation", desc: "In degrees", slider: { min: -90, max: 90, step: 1 } },
  },

  // Not overridable: a note received from someone else would carry its own.
  customCss: {
    kind: "css", effect: "layout", default: "",
    ui: {
      label: "Custom CSS",
      desc:
        "Added after every other rule, so it wins over the theme. url() takes data: URLs only; " +
        "@import, image-set() and backslash escapes outside strings are refused: the export loads nothing from outside.",
    },
  },
} as const satisfies Record<string, FieldDef>;

type Fields = typeof FIELDS;
export type ThemeKey = keyof Fields;

type FieldValue<F> = F extends { kind: "boolean" }
  ? boolean
  : F extends { kind: "number" }
    ? number
    : F extends { kind: "enum"; values: readonly (infer V)[] }
      ? V
      : F extends { kind: "margins" }
        ? Margins
        : F extends { kind: "keyList" }
          ? string[]
          : F extends { kind: "fonts" }
            ? CustomFont[]
            : string;

/** The registry's fields with their value types. */
export type ThemeFields = { -readonly [K in ThemeKey]: FieldValue<Fields[K]> };

export interface PdfTheme extends ThemeFields {
  id: string;
  name: string;
  builtin?: boolean;
}

/** Every field, in data order. */
export const THEME_KEYS = Object.keys(FIELDS) as ThemeKey[];

/** Lookup without the literal types, for code that walks the registry. */
export function fieldDef(key: ThemeKey): FieldDef {
  return FIELDS[key];
}

/** A fresh copy of every default: nested values are never shared between themes. */
export function themeDefaults(): ThemeFields {
  const out: Record<string, unknown> = {};
  for (const key of THEME_KEYS) out[key] = JSON.parse(JSON.stringify(FIELDS[key].default)) as unknown;
  return out as ThemeFields;
}

/** The theme editor, top to bottom. `null` heading: no heading. */
export const EDITOR_GROUPS: readonly { heading: string | null; desc?: string; fields: readonly ThemeKey[] }[] = [
  { heading: null, fields: ["primaryColor", "accentColor", "logoPath"] },
  { heading: "Colors", fields: ["textColor", "mutedColor", "surfaceColor", "ruleColor", "pageBackground"] },
  { heading: "Page layout", fields: ["pageSize", "orientation", "margins"] },
  {
    heading: "Page breaks",
    desc: "Start a new page before each heading of the selected level(s). The cover and table of contents are never affected.",
    fields: ["pageBreakBeforeH1", "pageBreakBeforeH2", "pageBreakBeforeH3"],
  },
  { heading: "Typography", fields: ["bodyFont", "headingFont", "codeFont", "bodyFontSize", "language", "hyphenation", "customFonts"] },
  { heading: "Heading 1", fields: ["h1Size", "h1Weight", "h1Color", "h1Case", "h1LetterSpacing", "h1Decoration"] },
  { heading: "Heading 2", fields: ["h2Size", "h2Weight", "h2Color", "h2Case", "h2LetterSpacing", "h2Decoration"] },
  { heading: "Heading 3", fields: ["h3Size", "h3Weight", "h3Color", "h3Case", "h3LetterSpacing", "h3Decoration"] },
  { heading: "Heading 4", fields: ["h4Size", "h4Weight", "h4Color", "h4Case", "h4LetterSpacing", "h4Decoration"] },
  {
    heading: "Components",
    fields: ["listNumberStyle", "bulletStyle", "tableStyle", "tableHeader", "tableHeaderCase", "quoteStyle", "calloutStyle", "codeStyle", "ruleStyle", "imageCaptions", "footnotes"],
  },
  {
    heading: "Blocks",
    desc: "Callouts of the types lead, memo, kv, cols, cards and severity are laid out as blocks in the PDF. Colors of the severity levels, then of the cards:",
    fields: ["severityCritical", "severityHigh", "severityModerate", "severityLow", "cardColors", "cardColor1", "cardColor2", "cardColor3"],
  },
  {
    heading: "Cover and contents",
    fields: ["showCover", "coverTemplate", "titleHeadingInBody", "subtitle", "coverEyebrow", "coverHeader", "coverFooter", "coverInfoFields",
      "coverBackground", "coverImagePath", "showToc", "tocTitle", "tocDepth", "tocStyle", "numberHeadings"],
  },
  {
    heading: "Header and footer",
    fields: ["showHeaderLogo", "headerLogoHeight", "headerText", "showPagination", "paginationFormat", "footerText", "bareFirstPage"],
  },
  { heading: "Links", fields: ["linkColor", "urlDisplay", "internalLinks", "appendixTitle", "appendixHiddenProperties"] },
  {
    heading: "Header and footer zones",
    desc: "Three zones at the top of each page, three at the bottom. A zone left empty shows what the settings above put there.",
    fields: [
      "headerLeft", "headerCenter", "headerRight", "footerLeft", "footerCenter", "footerRight", "sectionLevel",
      "runningFontSize", "runningColor", "runningCase", "runningLetterSpacing", "headerRule", "footerRule",
    ],
  },
  { heading: "Watermark", fields: ["watermarkText", "watermarkColor", "watermarkOpacity", "watermarkFontSize", "watermarkRotation"] },
  { heading: "Classification banner", fields: ["classificationText", "classificationColor"] },
  { heading: "Legal notice", fields: ["showLegal", "legalTitle", "legalText"] },
  { heading: "Document properties", fields: ["includeMetadata"] },
  { heading: "Images", fields: ["imageCompression"] },
  { heading: "Custom CSS", fields: ["customCss"] },
];

/** Fields that carry an `exportUi`, i.e. can be offered in the export modals. */
export type DocField = {
  [K in ThemeKey]: Fields[K] extends { exportUi: ExportUi } ? K : never;
}[ThemeKey];

/** Overrides worth changing right before a single-note export. */
export const MODAL_FIELDS: readonly DocField[] = ["subtitle", "showCover", "showToc", "internalLinks", "watermarkText", "classificationText"];

/**
 * Same overrides in the batch modal, minus the cover info block (there is no
 * single note to read frontmatter keys from), plus header and footer.
 */
export const BATCH_FIELDS: readonly DocField[] = [
  "subtitle",
  "showCover",
  "showToc",
  "headerText",
  "footerText",
  "watermarkText",
  "classificationText",
];

// --- Stored format ----------------------------------------------------------

/**
 * Version of the stored theme format, written into each theme of the themes
 * file and of an exported theme. A theme without one is a 1.3 theme: version 1.
 *
 * Adding a field needs no new version: a missing field takes its default. A
 * version is for changes an old theme cannot survive as is (a renamed field, a
 * new meaning), with its step in MIGRATIONS.
 *
 * Per theme rather than around the file: 1.3.4 reads a file that is not an
 * array as broken, but drops a theme key it does not know. A downgrade keeps
 * working.
 */
export const THEME_SCHEMA_VERSION = 1;

/** MIGRATIONS[n] turns a version n theme into a version n + 1 one. */
const MIGRATIONS: Record<number, (theme: Record<string, unknown>) => Record<string, unknown>> = {};

/**
 * Bring a stored theme to the current version, before sanitizeTheme(). Returns
 * the theme without its `schemaVersion`, and whether it came from a newer
 * version of the plugin (its unknown fields will be dropped).
 */
export function migrateTheme(raw: unknown): { theme: unknown; newer: boolean } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { theme: raw, newer: false };
  const { schemaVersion, ...rest } = raw as Record<string, unknown>;
  let version = typeof schemaVersion === "number" && Number.isInteger(schemaVersion) && schemaVersion > 0 ? schemaVersion : 1;
  if (version > THEME_SCHEMA_VERSION) return { theme: rest, newer: true };
  let theme = rest;
  for (; version < THEME_SCHEMA_VERSION; version++) theme = MIGRATIONS[version](theme);
  return { theme, newer: false };
}

/**
 * A theme as it is stored: the current version first, then the theme as is.
 * Anything that is not an object passes through: the migration branches of
 * loadSettings() save themes before they are validated.
 */
export function storedTheme(theme: unknown): unknown {
  if (typeof theme !== "object" || theme === null || Array.isArray(theme)) return theme;
  const { schemaVersion: _old, ...rest } = theme as Record<string, unknown>;
  return { schemaVersion: THEME_SCHEMA_VERSION, ...rest };
}
