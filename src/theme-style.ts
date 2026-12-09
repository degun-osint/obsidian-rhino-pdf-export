import { fieldDef, THEME_KEYS, type Effect, type PdfTheme, type ThemeKey } from "./schema";
import { sanitizeTheme } from "./frontmatter";
import { createBlankTheme } from "./themes";

/**
 * What a theme puts on the document outside the stylesheet's own rules: its
 * custom properties (`--rh-…`, declared on :root) and its variant attributes
 * (`data-rh-<variant>`, on <html>). The one place that turns field values into
 * them: buildCss() writes the first as a :root block, assembleDocument() the
 * second as attributes, and the live preview sets both on a document that is
 * already laid out (see paintStyle()).
 *
 * Every value comes from a sanitized theme: the whitelists keep a color, a
 * length or a font inside its declaration, and an enum gives only one of its
 * own values or a CSS value written by code (`css.map`).
 */
export interface ThemeStyle {
  /** Custom property name → value, in registry order. */
  vars: Record<string, string>;
  /** Attribute name (`data-rh-…`) → value, in registry order. */
  attrs: Record<string, string>;
}

export function themeStyle(theme: PdfTheme, keys: readonly ThemeKey[] = THEME_KEYS): ThemeStyle {
  const values = theme as unknown as Record<string, unknown>;
  const vars: Record<string, string> = {};
  const attrs: Record<string, string> = {};
  for (const key of keys) {
    const def = fieldDef(key);
    if (def.kind === "enum") {
      const value = String(values[key]);
      // A value outside the enum writes nothing: the stylesheet's default holds.
      if (def.variant && def.values.includes(value)) attrs[`data-rh-${def.variant}`] = value;
      if (def.css) {
        const mapped = def.css.map[value];
        if (mapped !== undefined) vars[def.css.var] = mapped;
      }
      continue;
    }
    if (!("css" in def) || !def.css) continue;
    vars[def.css.var] = `${String(values[key])}${def.css.unit ?? ""}`;
  }
  return { vars, attrs };
}

const RANK: Record<Effect, number> = { export: 0, paint: 1, layout: 2, structure: 3 };

/**
 * The strongest effect among the fields that differ between two themes, or
 * null when none does. Both are sanitized first, as the renderer does: a value
 * the renderer would reset is no change at all.
 */
export function changeEffect(prev: PdfTheme, next: PdfTheme): Effect | null {
  const a = sanitized(prev) as unknown as Record<string, unknown>;
  const b = sanitized(next) as unknown as Record<string, unknown>;
  let worst: Effect | null = null;
  for (const key of THEME_KEYS) {
    if (JSON.stringify(a[key]) === JSON.stringify(b[key])) continue;
    const effect = fieldDef(key).effect;
    if (worst === null || RANK[effect] > RANK[worst]) worst = effect;
  }
  return worst;
}

const PAINT_KEYS = THEME_KEYS.filter((key) => fieldDef(key).effect === "paint");

/**
 * Whether a document built from `built` can show `next` by setting its paint
 * fields in place (paintStyle()), without rebuilding or paginating again.
 *
 * Not when the theme's own stylesheet declares a theme property: set on <html>
 * in place, the value would beat the sheet's declaration, which the exported
 * PDF keeps. Rare enough that a full rebuild is the simple answer.
 */
export function canPaint(built: PdfTheme, next: PdfTheme): boolean {
  const effect = changeEffect(built, next);
  if (effect === "layout" || effect === "structure") return false;
  return !/--rh-[\w-]*\s*:/.test(sanitized(next).customCss);
}

/** The values of every paint field of a theme, to set on a laid-out document. */
export function paintStyle(theme: PdfTheme): ThemeStyle {
  return themeStyle(sanitized(theme), PAINT_KEYS);
}

/**
 * Set a style on a document's root element: properties inline, attributes
 * as such. Inline properties on <html> win over the :root block of the
 * built stylesheet, and the values that derive from them on :root (a
 * color-mix of the primary color) follow.
 */
export function applyThemeStyle(root: HTMLElement, style: ThemeStyle): void {
  for (const [name, value] of Object.entries(style.vars)) root.style.setProperty(name, value);
  for (const [name, value] of Object.entries(style.attrs)) root.setAttribute(name, value);
}

/**
 * applyThemeStyle() as a script for a webview's executeJavaScript(). The
 * style is passed as JSON, so no value is ever read as code.
 */
export function applyThemeStyleScript(style: ThemeStyle): string {
  const json = JSON.stringify(style).replace(/</g, "\\u003c");
  return `(() => {
  const s = ${json}, r = document.documentElement;
  for (const [n, v] of Object.entries(s.vars)) r.style.setProperty(n, v);
  for (const [n, v] of Object.entries(s.attrs)) r.setAttribute(n, v);
  return true;
})()`;
}

function sanitized(theme: PdfTheme): PdfTheme {
  return sanitizeTheme(theme, createBlankTheme()).theme;
}
