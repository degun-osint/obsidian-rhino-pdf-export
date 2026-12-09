/**
 * Exporting one note in the theme editor: the theme the note exports with,
 * and what each way out writes. No Obsidian import: tested in Node.
 *
 * Three layers, as for any export: the theme, the note's `rhino-pdf` block,
 * then what the user changes in the editor. The editor's draft starts from
 * the first two resolved together, so that the preview is the PDF the note
 * gives today. Each way out must then take only its own share:
 * - Save to note writes what differs from the theme (as the export modal did);
 * - Save to theme writes only what the user changed in the editor: a value the
 *   note sets and the user left alone never reaches the theme.
 */
import type { DocConfig } from "./types";
import { THEME_KEYS, type PdfTheme, type ThemeKey } from "./schema";
import { diffFromTheme, mergeDocConfigBlock, OVERRIDABLE_KEYS, resolveCoverInfoKeys, resolveTheme } from "./frontmatter";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Never part of a patch: who the theme is, not how it looks. */
const IDENTITY = new Set<string>(["id", "name", "builtin"]);

/**
 * The theme a note exports with: its theme, its overrides, and its list of
 * cover info fields in `coverInfoFields` (where the editor shows and changes it).
 */
export function noteTheme(base: PdfTheme, config: DocConfig): PdfTheme {
  const theme = clone(resolveTheme(base, config));
  theme.coverInfoFields = [...resolveCoverInfoKeys(base, config)];
  return theme;
}

/** The fields whose values differ between two themes, in registry order. */
export function changedKeys(a: PdfTheme, b: PdfTheme): ThemeKey[] {
  const ra = a as unknown as Record<string, unknown>;
  const rb = b as unknown as Record<string, unknown>;
  return THEME_KEYS.filter((k) => !same(ra[k], rb[k]));
}

/**
 * Save to note: the new `rhino-pdf` block, or null when there is nothing to
 * write (no change since the note was read or last saved, no theme picked):
 * the block is then left as it is, unknown keys and key order included.
 *
 * `themeOnly` lists the changed fields a note cannot hold (embedded fonts,
 * custom CSS): they stay out of the block, and the user is told.
 */
export function noteBlock(opts: {
  prev: Record<string, unknown>;
  draft: PdfTheme;
  /** The note's theme as it was read or last saved: the reference for "no change". */
  saved: PdfTheme;
  base: PdfTheme;
  config: DocConfig;
  pinThemeId?: string;
}): { block: Record<string, unknown> | null; themeOnly: ThemeKey[] } {
  const { prev, draft, saved, base, config, pinThemeId } = opts;
  const themeOnly = changedKeys(draft, saved).filter((k) => !OVERRIDABLE_KEYS.includes(k) && k !== "coverInfoFields");
  if (!pinThemeId && changedKeys(draft, saved).every((k) => themeOnly.includes(k))) return { block: null, themeOnly };
  // The cover info list replaces the theme's: written only when it differs,
  // even empty (a note can ask for no cover info at all). Given to the merge,
  // it keeps its place in the block.
  const ownList = !same(draft.coverInfoFields, base.coverInfoFields);
  const block = mergeDocConfigBlock({
    prev,
    diff: diffFromTheme(draft, base),
    previousOverrides: config.overrides,
    coverInfo: ownList ? [...draft.coverInfoFields] : [],
    pinThemeId,
  });
  if (ownList && draft.coverInfoFields.length === 0) block.coverInfo = [];
  return { block, themeOnly };
}

/**
 * Save to theme: the values changed in the editor since `saved` (the note's
 * theme as read, or as last saved to the theme), as a patch for the stored
 * theme. Identity fields never.
 */
export function themePatch(draft: PdfTheme, saved: PdfTheme): Partial<PdfTheme> {
  const patch: Record<string, unknown> = {};
  const rd = draft as unknown as Record<string, unknown>;
  for (const key of changedKeys(draft, saved)) if (!IDENTITY.has(key)) patch[key] = clone(rd[key]);
  return patch;
}

/**
 * The fields of a patch the note sets itself: saved to the theme, they still
 * lose to the note at the next export.
 */
export function setByNote(patch: Partial<PdfTheme>, config: DocConfig): ThemeKey[] {
  return (Object.keys(patch) as ThemeKey[]).filter((k) =>
    k === "coverInfoFields" ? config.coverInfo !== undefined : k in config.overrides);
}

/**
 * Write a patch into a stored theme, in place: a settings page open on that
 * theme holds the object, and its font rows the list (as ThemeDraft.saveInto).
 */
export function applyPatchInPlace(target: PdfTheme, patch: Partial<PdfTheme>): void {
  const dst = target as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(clone(patch))) {
    const old = dst[key];
    if (Array.isArray(old) && Array.isArray(value)) old.splice(0, old.length, ...(value as unknown[]));
    else dst[key] = value;
  }
}

/** The fields the note's block sets, as the editor marks them. */
export function noteKeys(config: DocConfig): ThemeKey[] {
  const keys = Object.keys(config.overrides) as ThemeKey[];
  return config.coverInfo !== undefined ? [...keys, "coverInfoFields"] : keys;
}
