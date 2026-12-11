/**
 * A theme file that carries its own files (2.2): the logo, the cover image and
 * the embedded fonts travel in the exported JSON, under one key the theme
 * fields never use. No Obsidian import: the vault is reached through the
 * functions the caller passes, and the whole is tested in Node.
 *
 * An imported file is untrusted. Nothing is ever written at a path it names:
 * that path is only read, to reuse a file already there with the same bytes.
 * Files go to `PACKAGE_FOLDER/<theme name>/<file name>`, each part made a
 * single safe segment, with the extensions the export reads, and never over
 * a file with other bytes.
 *
 * Versions before 2.2 drop the key at import (an unknown key is removed by
 * sanitizeTheme): the theme loads as before, its paths unresolved.
 */
import type { PdfTheme } from "./types";
import { storedTheme } from "./schema";
import { fileNamePart } from "./file-name";

export const PACKAGE_KEY = "rhinoFiles";
export const PACKAGE_FOLDER = "Rhino PDF themes";
/** A font or a logo is far below; a cover photo can weigh a few megabytes. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PACKAGE_BYTES = 60 * 1024 * 1024;

const EXTENSIONS = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "svg"],
  font: ["woff2", "woff", "ttf", "otf"],
} as const;
type FileKind = keyof typeof EXTENSIONS;

/** Bytes of a vault file, null when there is none. */
export type ReadFile = (path: string) => Promise<Uint8Array | null>;

const extension = (p: string) => (/\.([a-z0-9]+)$/i.exec(p)?.[1] ?? "").toLowerCase();
const basename = (p: string) => p.split(/[/\\]/).pop() ?? "";

/** The vault files a theme reads, each once. */
export function themeFiles(theme: PdfTheme): { path: string; kind: FileKind }[] {
  const out: { path: string; kind: FileKind }[] = [];
  const add = (raw: string | undefined, kind: FileKind) => {
    const path = raw?.trim() ?? "";
    if (path && !out.some((f) => f.path === path)) out.push({ path, kind });
  };
  add(theme.logoPath, "image");
  add(theme.coverImagePath, "image");
  for (const font of theme.customFonts ?? []) add(font.path, "font");
  return out;
}

/**
 * The theme as an exported file: the stored form, without `builtin`, and the
 * files it reads that exist. `missing` names the others.
 */
export async function packTheme(theme: PdfTheme, read: ReadFile): Promise<{ data: Record<string, unknown>; files: number; missing: string[] }> {
  const data = storedTheme(theme) as Record<string, unknown>;
  delete data.builtin;
  const files: Record<string, string> = {};
  const missing: string[] = [];
  for (const { path } of themeFiles(theme)) {
    const bytes = await read(path);
    if (bytes) files[path] = Buffer.from(bytes).toString("base64");
    else missing.push(path);
  }
  const count = Object.keys(files).length;
  if (count > 0) data[PACKAGE_KEY] = files;
  return { data, files: count, missing };
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * Take the files out of an imported object, before the theme is checked (the
 * check drops the key). A value that is not plain base64, or too large, is
 * left out and named in `refused`.
 */
export function unpackFiles(raw: Record<string, unknown>): { files: Map<string, Uint8Array>; refused: string[] } {
  const files = new Map<string, Uint8Array>();
  const refused: string[] = [];
  const packed = raw[PACKAGE_KEY];
  delete raw[PACKAGE_KEY];
  if (typeof packed !== "object" || packed === null || Array.isArray(packed)) return { files, refused };
  let total = 0;
  for (const [path, value] of Object.entries(packed as Record<string, unknown>)) {
    const text = typeof value === "string" ? value.replace(/\s+/g, "") : "";
    // Decoded size, checked before decoding.
    const size = Math.floor((text.length * 3) / 4);
    if (!text || text.length % 4 !== 0 || !BASE64.test(text) || size > MAX_FILE_BYTES || total + size > MAX_PACKAGE_BYTES) {
      refused.push(path);
      continue;
    }
    total += size;
    files.set(path, new Uint8Array(Buffer.from(text, "base64")));
  }
  return { files, refused };
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * One path segment, never hidden, never empty. Windows rules on every system:
 * the vault may be synced to one.
 */
function segment(text: string, fallback: string): string {
  const s = fileNamePart(text, "win32").trim().replace(/^\.+/, "").trim();
  return fileNamePart(Array.from(s).slice(0, 100).join("").trim(), "win32") || fallback;
}

export interface ImportPlan {
  /** Files to create, in the vault. */
  writes: { path: string; bytes: Uint8Array }[];
  /** The theme, its paths pointing to the files kept or written. */
  theme: PdfTheme;
  /** Paths read by the theme that neither the file nor the vault has. */
  missing: string[];
  /** Files left out: an extension the export does not read for its use. */
  refused: string[];
}

/**
 * Where each file of an imported theme goes. `theme` is the checked theme
 * (sanitizeTheme), `files` what unpackFiles took out, `read` the vault.
 */
export async function planImport(theme: PdfTheme, files: Map<string, Uint8Array>, read: ReadFile): Promise<ImportPlan> {
  const writes: { path: string; bytes: Uint8Array }[] = [];
  const missing: string[] = [];
  const refused: string[] = [];
  const moved = new Map<string, string>();
  const folder = `${PACKAGE_FOLDER}/${segment(theme.name, "Theme")}`;
  // The bytes at a path: those this import writes there, else the vault's.
  const at = async (path: string) => writes.find((w) => w.path === path)?.bytes ?? (await read(path));

  for (const { path, kind } of themeFiles(theme)) {
    const bytes = files.get(path);
    if (!bytes) {
      if (!(await read(path))) missing.push(path);
      continue;
    }
    const ext = extension(path);
    if (!(EXTENSIONS[kind] as readonly string[]).includes(ext)) {
      refused.push(path);
      continue;
    }
    const here = await read(path);
    if (here && same(here, bytes)) continue;

    const name = basename(path);
    const stem = segment(name.slice(0, name.length - ext.length - 1), "file");
    for (let n = 1; ; n++) {
      const target = `${folder}/${n === 1 ? stem : `${stem} (${n})`}.${ext}`;
      const there = await at(target);
      if (there && !same(there, bytes)) continue;
      if (!there) writes.push({ path: target, bytes });
      moved.set(path, target);
      break;
    }
  }

  const to = (p: string) => moved.get(p.trim()) ?? p;
  const out: PdfTheme = {
    ...theme,
    logoPath: to(theme.logoPath),
    coverImagePath: to(theme.coverImagePath),
    customFonts: (theme.customFonts ?? []).map((f) => ({ ...f, path: to(f.path) })),
  };
  return { writes, theme: out, missing, refused };
}
