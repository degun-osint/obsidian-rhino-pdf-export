import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { pathToFileURL } from "url";
import PAGED_JS from "./vendor/paged.polyfill.txt";

/**
 * A private temporary folder for this Obsidian session: the paged.js script,
 * written once, and the HTML documents being previewed or exported.
 *
 * mkdtemp creates it readable by the user only (0700). On Linux, `/tmp` is
 * shared between accounts: a file written there directly could be read by
 * anyone (the document being exported) or, for the script, swapped for another
 * one before the export window loads it.
 *
 * Checked on every use: the system may empty the temporary folder while
 * Obsidian is running.
 */
let dir: string | null = null;

const PREFIX = "rhino-pdf-";
const STALE_MS = 24 * 60 * 60 * 1000;

function sessionDir(): string {
  if (dir === null || !fs.existsSync(dir)) {
    sweepStaleDirs();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), PREFIX));
  }
  return dir;
}

/**
 * Remove the folders of past sessions. onunload() does not run after a crash,
 * and Windows never empties its temporary folder: each session would leave
 * about 1 MB behind. A day old is long past any export, and a live window
 * whose folder goes anyway recreates it on its next use. Folders of other
 * accounts (shared /tmp) cannot be removed: errors are ignored.
 */
function sweepStaleDirs(): void {
  const tmp = os.tmpdir();
  let names: string[];
  try {
    names = fs.readdirSync(tmp);
  } catch {
    return;
  }
  const now = Date.now();
  for (const name of names) {
    if (!name.startsWith(PREFIX)) continue;
    const full = path.join(tmp, name);
    try {
      if (now - fs.statSync(full).mtimeMs > STALE_MS) fs.rmSync(full, { recursive: true, force: true });
    } catch {
      /* someone else's, or already gone */
    }
  }
}

/** Path for a temporary file of this session. */
export function sessionFile(name: string): string {
  return path.join(sessionDir(), name);
}

/**
 * file:// URL of paged.js, (re)written if missing. Referenced by the document
 * with the CSP nonce (render.ts), instead of 1.25 MB of base64 handed to eval().
 */
export function pagedJsUrl(): string {
  const file = sessionFile("paged.polyfill.js");
  if (!fs.existsSync(file)) fs.writeFileSync(file, PAGED_JS, { encoding: "utf-8", mode: 0o600 });
  return pathToFileURL(file).href;
}

/** Remove the folder and everything in it (plugin unload). */
export function removeSessionDir(): void {
  if (dir === null) return;
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* cleanup non-critical */
  }
  dir = null;
}
