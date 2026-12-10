// Fails the production build if main.js carries what the review of Obsidian's
// community plugins flags in a built file: ES5 transpilation helpers (they came
// from pdf-lib's npm build, see scripts/pdf-lib-source.mjs) and base64 calls.
import { readFileSync } from "fs";

const FLAGGED = ["__awaiter", "__generator", "__spreadArray", "tslib", "atob(", "btoa("];

const bundle = readFileSync(new URL("../main.js", import.meta.url), "utf8");
const found = FLAGGED.filter((s) => bundle.includes(s));
if (found.length > 0) {
  console.error(`main.js contains what the plugin review flags: ${found.join(", ")}`);
  process.exit(1);
}
