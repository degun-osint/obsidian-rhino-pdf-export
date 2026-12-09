// A valid value other than the current one, for each kind of field that has a
// paint effect: what the live-preview tests move, in unit.test.ts (generated
// HTML) and in tests/render (pixels). Shared so both move the same values.
import { fieldDef, THEME_KEYS, type ThemeKey } from "../src/schema";
import type { PdfTheme } from "../src/types";

/** A distinct color per field: a property applied to the wrong element shows. */
function colorFor(key: string, current: unknown): string {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const hex = `#${((h >>> 0) & 0xffffff).toString(16).padStart(6, "0")}`;
  return hex === current ? "#123456" : hex;
}

/** One and a half times the length, in its own unit; a zero becomes 1px. */
function lengthFrom(current: unknown): string {
  const m = /^(-?[\d.]+)([a-z%]*)$/.exec(String(current));
  if (!m || Number(m[1]) === 0) return "1px";
  return `${Math.round(Number(m[1]) * 150) / 100}${m[2]}`;
}

export function offValue(key: ThemeKey, current: unknown): unknown {
  const def = fieldDef(key);
  switch (def.kind) {
    case "color": return colorFor(key, current);
    case "length": return lengthFrom(current);
    case "number": {
      const v = Math.round((def.min + (def.max - def.min) * 0.37) * 100) / 100;
      return v === current ? def.min : v;
    }
    case "enum": return def.values.find((v) => v !== current);
    default: return undefined;
  }
}

/** The theme with every paint field moved off its value. */
export function offPaint(theme: PdfTheme): PdfTheme {
  const out = { ...theme } as unknown as Record<string, unknown>;
  for (const key of THEME_KEYS) {
    if (fieldDef(key).effect === "paint") out[key] = offValue(key, out[key]);
  }
  return out as unknown as PdfTheme;
}
