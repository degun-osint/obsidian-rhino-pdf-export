import { themeDefaults, type PdfTheme } from "./schema";

/**
 * Built-in themes: the registry defaults (schema.ts) and what each one changes.
 * Spreading the changes after the defaults keeps the registry's key order.
 */
export const BUILTIN_THEMES: PdfTheme[] = [
  {
    id: "minimal",
    name: "Minimal",
    builtin: true,
    ...themeDefaults(),
    primaryColor: "#222222",
    accentColor: "#555555",
    showCover: false,
    headerLogoHeight: "10mm",
    bodyFont: "'Georgia', 'Times New Roman', serif",
    codeFont: "'SF Mono', 'Fira Code', monospace",
    bodyFontSize: "11pt",
    margins: { top: "20mm", right: "20mm", bottom: "20mm", left: "20mm" },
  },
];

/**
 * Deep-copy a theme into a new custom one. Deep, because `margins` and
 * `coverInfoFields` would otherwise be shared with the source theme and mutate
 * it from the editor.
 */
export function duplicateTheme(theme: PdfTheme): PdfTheme {
  const copy = JSON.parse(JSON.stringify(theme)) as PdfTheme;
  copy.id = "custom-" + Date.now();
  copy.name = `${theme.name} (copy)`;
  delete copy.builtin;
  return copy;
}

/** A new custom theme: the registry defaults, every nested value its own copy. */
export function createBlankTheme(): PdfTheme {
  return {
    id: "custom-" + Date.now(),
    name: "New theme",
    ...themeDefaults(),
  };
}
