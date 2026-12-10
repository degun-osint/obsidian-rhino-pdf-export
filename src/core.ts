/**
 * The renderer without Obsidian: what the theme editor shares between the
 * plugin and the documentation site. A browser page imports this, installs
 * the DOM helpers (installDomHelpers), and gets the same document the plugin
 * prints, from the same registry, validators and stylesheet.
 *
 * Nothing here may load obsidian, electron or a Node module at runtime:
 * tests/portable.test.mjs bundles this entry for the browser and fails if
 * anything does. paged.js (src/vendor/paged.polyfill.txt) is left out on
 * purpose: 1.2 MB, imported by the page that runs it.
 */
export { buildHtml, buildMergedHtml, makeDocVars, makePdfMetadata, coverInfoRows, printableWidthCss, printableHeightCss, NO_ASSETS } from "./render";
export type { MergedSection, RenderAssets } from "./render";
export { FIELDS, EDITOR_GROUPS, THEME_KEYS, PAGE_DIMS, fieldDef, themeDefaults, migrateTheme, storedTheme } from "./schema";
export type { Effect, FieldDef, PdfTheme, ThemeKey } from "./schema";
export { BUILTIN_THEMES, createBlankTheme, duplicateTheme } from "./themes";
export { sanitizeTheme, validateDocConfig, resolveBaseTheme, resolveTheme, diffFromTheme } from "./frontmatter";
export { customCssProblem } from "./css-guard";
export { themeStyle, changeEffect, canPaint, paintStyle, applyThemeStyle, applyThemeStyleScript } from "./theme-style";
export type { ThemeStyle } from "./theme-style";
export { installDomHelpers } from "./dom-helpers";
export { buildTile, galleries, hasGallery } from "./tiles";
export type { Gallery } from "./tiles";
export { buildSpecimen, specimenBody, SPECIMEN_TITLE, SPECIMEN_FRONTMATTER } from "./specimen";
export { pickTarget, pickScript, parsePick, groupOf, PICK_PREFIX } from "./pick";
export type { Pick } from "./pick";
export { generatePalette, imageColors, contrast, isGrey, isDarkPage, PALETTE_KEYS } from "./palette";
export type { Harmony, Palette, PaletteInput, PaletteResult } from "./palette";
