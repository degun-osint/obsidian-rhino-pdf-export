/**
 * The name of an exported PDF, from a template (2.2). No Obsidian import:
 * tested in Node.
 *
 * The template takes the variables of the header and footer texts, but each
 * value becomes one file name: no folder, nothing a file system refuses.
 */
import type { DocVars } from "./types";
import { frontmatterToString } from "./render";

/** Today's name: the note's. */
export const DEFAULT_FILE_NAME = "{filename}";
export const FILE_NAME_VARIABLES = "{title}, {filename}, {author}, {date}, {time}, {fm.key}";
const MAX_LENGTH = 200;
/** File systems count a name in bytes (255); room is kept for " (2).pdf". */
const MAX_BYTES = 240;

/**
 * What the system refuses in a file name, so what Obsidian refuses in a
 * note's name (checked on macOS: \\ / :). Only those: a note named
 * "Pourquoi ?" keeps its "?" on macOS and Linux, where it is a valid name.
 */
const RESERVED = {
  win32: new Set(["/", "\\", ":", "*", "?", '"', "<", ">", "|"]),
  other: new Set(["/", "\\", ":"]),
};
const currentPlatform = (): string => (typeof process !== "undefined" ? process.platform : "");

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A value as part of a file name: separators, characters the system refuses
 * and control characters become a dash. A name Obsidian accepts for a note on
 * this system comes out unchanged.
 */
export function fileNamePart(value: string, platform: string = currentPlatform()): string {
  const reserved = platform === "win32" ? RESERVED.win32 : RESERVED.other;
  let out = "";
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    out += code < 0x20 || code === 0x7f || reserved.has(ch) ? "-" : ch;
  }
  // Windows drops them from a name, and the path would no longer match.
  return platform === "win32" ? out.replace(/[. ]+$/, "") : out;
}

/** At most MAX_LENGTH characters and MAX_BYTES bytes, never inside a character. */
function capName(name: string): string {
  const encoder = new TextEncoder();
  const chars = Array.from(name).slice(0, MAX_LENGTH);
  while (chars.length > 0 && encoder.encode(chars.join("")).length > MAX_BYTES) chars.pop();
  return chars.join("").trim();
}

/** Whether a template asks for a folder: refused by the settings field. */
export function hasFolder(template: string): boolean {
  return /[/\\]/.test(template);
}

/**
 * The file name, without `.pdf`, for `template` (the default when empty).
 * `{date}` is 2026-12-11 and `{time}` 14-05: the forms of the header texts
 * (locale dates, colons) are not file names everywhere.
 */
export function expandFileName(template: string, vars: DocVars, now: Date = new Date(), platform: string = currentPlatform()): string {
  const part = (v: string) => fileNamePart(v, platform);
  const fm = (key: string) => frontmatterToString(vars.frontmatter[key]);
  const expanded = (template.trim() || DEFAULT_FILE_NAME).replace(
    /\{(title|filename|author|date|time|fm\.([a-zA-Z0-9_-]+))\}/gi,
    (_m, name: string, fmKey: string | undefined) => {
      if (fmKey !== undefined) return part(fm(fmKey));
      switch (name.toLowerCase()) {
        case "title": return part(vars.title);
        case "filename": return part(vars.filename);
        case "author": return part(fm("author"));
        case "date": return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        default: return `${pad(now.getHours())}-${pad(now.getMinutes())}`;
      }
    }
  );
  // The template's own text too: "{fm.client}/{title}" makes one file.
  let name = part(expanded).trim().replace(/\.pdf$/i, "").trim();
  // No hidden file, no ".." as a whole name.
  name = part(capName(name.replace(/^\.+/, "").trim()));
  return name || part(vars.filename) || "export";
}

/**
 * A name not yet taken in this run: "Report (2).pdf" after "Report.pdf".
 * Compared without case, as on the file systems of macOS and Windows.
 */
export function uniqueFileName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}
