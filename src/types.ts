// PdfTheme and CustomFont are derived from the field registry (schema.ts).
export type { CustomFont, PdfTheme } from "./schema";
import type { PdfTheme } from "./schema";

/**
 * Document-level configuration, read from the `rhino-pdf` frontmatter key.
 *
 * `overrides` is kept separate from `theme`/`coverInfo`/`order`/`fileName` so
 * those can never leak into a resolved PdfTheme.
 */
export interface DocConfig {
  /** Validated PdfTheme fields to override for this document. */
  overrides: Partial<PdfTheme>;
  /** Pin a base theme by id, falling back to name (case-insensitive). */
  theme?: string;
  /** Frontmatter keys to list in the cover info block (replaces the theme's). */
  coverInfo?: string[];
  /** Sort key for merged batch export; documents without one come last. */
  order?: number;
  /** Name of the exported PDF, a template like the settings' one (2.2). */
  fileName?: string;
  /** Keys rejected by validation. Diagnostic only, never written back. */
  ignoredKeys: string[];
}

/**
 * Per-document variables available to header/footer/classification text
 * placeholders ({title}, {filename}, {author}, {date}, {time}, {fm.KEY}).
 */
export interface DocVars {
  title: string;
  filename: string;
  frontmatter: Record<string, unknown>;
}

/**
 * Metadata written into the generated PDF document properties.
 */
export interface PdfMetadata {
  title: string;
  author?: string;
  subject?: string;
  keywords?: string[];
}

/**
 * A single label/value row of the cover info block.
 */
export interface InfoRow {
  label: string;
  value: string;
}

export interface PluginSettings {
  themes: PdfTheme[];
  lastUsedThemeId: string;
  /** Last folder a PDF was written to, reused by the quick-export command. */
  lastOutputDir: string;
  /** Name of an exported PDF, without .pdf (file-name.ts); a note can set its own. */
  fileNameTemplate: string;
  /** Open the PDF (or a batch's folder) once it is written. */
  openAfterExport: boolean;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  themes: [],
  lastUsedThemeId: "minimal",
  lastOutputDir: "",
  fileNameTemplate: "{filename}",
  openAfterExport: false,
};
