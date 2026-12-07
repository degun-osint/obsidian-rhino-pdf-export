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
 *   stylesheet, hence whitelisted (frontmatter.ts).
 * - margins: four lengths. keyList: frontmatter keys. fonts: CustomFont[].
 */
export type FieldDef = Common &
  (
    | { kind: "text"; default: string }
    | ({ kind: "color" | "length" | "font"; default: string } & CssVar)
    | { kind: "boolean"; default: boolean }
    | ({ kind: "number"; default: number; min: number; max: number } & CssVar)
    | { kind: "enum"; default: string; values: readonly string[] }
    | { kind: "margins"; default: Margins }
    | { kind: "keyList"; default: readonly string[] }
    | { kind: "fonts"; default: readonly CustomFont[] }
  );

export const FIELDS = {
  primaryColor: { kind: "color", effect: "paint", css: { var: "--rh-primary" }, default: "#333333", doc: true, ui: { label: "Primary color" } },
  accentColor: { kind: "color", effect: "paint", css: { var: "--rh-accent" }, default: "#666666", doc: true, ui: { label: "Accent color" } },
  logoPath: {
    kind: "text", effect: "structure", default: "", doc: true,
    ui: { label: "Logo", desc: "Relative path in vault (e.g. assets/logo.png)", placeholder: "assets/logo.png", trim: true },
  },

  showCover: {
    kind: "boolean", effect: "structure", default: true, doc: true,
    ui: { label: "Cover page" },
    exportUi: { label: "Cover page" },
  },
  showToc: {
    kind: "boolean", effect: "structure", default: false, doc: true,
    ui: { label: "Table of contents", desc: "Auto-generated from h2/h3 headings, after the cover page" },
    exportUi: { label: "Table of contents" },
  },
  tocTitle: { kind: "text", effect: "structure", default: "Table of Contents", doc: true, ui: { label: "Table of contents title" } },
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

  showHeaderLogo: { kind: "boolean", effect: "structure", default: false, doc: true, ui: { label: "Header logo (page 2+)" } },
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

  urlDisplay: {
    kind: "enum", effect: "structure", default: "off", values: ["off", "inline", "footnote"], doc: true,
    ui: {
      label: "External links",
      desc: "How to display the address of external links in the PDF",
      options: [["off", "Keep as links"], ["inline", "Show inline"], ["footnote", "As footnote"]],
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
  codeFont: { kind: "font", effect: "layout", css: { var: "--rh-font-code" }, default: "'JetBrains Mono', monospace", doc: true, ui: { label: "Code font" } },
  bodyFontSize: { kind: "length", effect: "layout", css: { var: "--rh-font-size" }, default: "10pt", doc: true, ui: { label: "Font size" } },
  // Not overridable: a note could point it at any file of the vault.
  customFonts: { kind: "fonts", effect: "layout", default: [], ui: { label: "Embedded fonts" } },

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
  { heading: "Page layout", fields: ["pageSize", "orientation", "margins"] },
  {
    heading: "Page breaks",
    desc: "Start a new page before each heading of the selected level(s). The cover and table of contents are never affected.",
    fields: ["pageBreakBeforeH1", "pageBreakBeforeH2", "pageBreakBeforeH3"],
  },
  { heading: "Typography", fields: ["bodyFont", "codeFont", "bodyFontSize", "customFonts"] },
  { heading: "Cover and contents", fields: ["showCover", "subtitle", "coverInfoFields", "showToc", "tocTitle", "numberHeadings"] },
  {
    heading: "Header and footer",
    fields: ["showHeaderLogo", "headerLogoHeight", "headerText", "showPagination", "paginationFormat", "footerText", "urlDisplay"],
  },
  { heading: "Watermark", fields: ["watermarkText", "watermarkColor", "watermarkOpacity", "watermarkFontSize", "watermarkRotation"] },
  { heading: "Classification banner", fields: ["classificationText", "classificationColor"] },
  { heading: "Legal notice", fields: ["showLegal", "legalTitle", "legalText"] },
  { heading: "Document properties", fields: ["includeMetadata"] },
];

/** Fields that carry an `exportUi`, i.e. can be offered in the export modals. */
export type DocField = {
  [K in ThemeKey]: Fields[K] extends { exportUi: ExportUi } ? K : never;
}[ThemeKey];

/** Overrides worth changing right before a single-note export. */
export const MODAL_FIELDS: readonly DocField[] = ["subtitle", "showCover", "showToc", "watermarkText", "classificationText"];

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
