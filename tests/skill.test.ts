// npm test: the skill for LLMs (skills/rhino-pdf-notes) against the plugin.
// - keys.md is generated from the field registry: UPDATE_SKILL=1 npm test
//   rewrites it after a field is added or renamed.
// - Every `rhino-pdf` block of SKILL.md passes validateDocConfig with no
//   ignored key, every callout type exists, every severity word is one the
//   plugin knows and the lists are complete.
import { EDITOR_GROUPS, FIELDS, type FieldDef } from "../src/schema";
import { OVERRIDABLE_KEYS, validateDocConfig } from "../src/frontmatter";
import { BLOCK_TYPES, LEVEL_WORDS, severityLevel } from "../src/blocks";
import { STYLED_CALLOUTS } from "../src/render";
import * as fs from "fs";
import * as path from "path";

let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
};

const dir = path.join(process.cwd(), "skills/rhino-pdf-notes");
const skill = fs.readFileSync(path.join(dir, "SKILL.md"), "utf8");

// --- keys.md, generated ---------------------------------------------------

function kindOf(f: FieldDef): string {
  switch (f.kind) {
    case "enum": return f.values.join(", ");
    case "number": return `number, ${f.min} to ${f.max}`;
    case "boolean": return "true or false";
    case "length": return "CSS length";
    case "font": return "CSS font stack";
    case "lang": return "language tag";
    case "margins": return "top, right, bottom, left: CSS lengths";
    case "keyList": return "list of frontmatter keys";
    default: return f.kind;
  }
}

function defaultOf(f: FieldDef): string {
  const d = f.default as unknown;
  if (f.kind === "margins") {
    const m = d as Record<string, string>;
    return `${m.top} ${m.right} ${m.bottom} ${m.left}`;
  }
  if (d === "") return "none";
  return `\`${String(d)}\``;
}

function keysMd(): string {
  const out = [
    "# Keys of the `rhino-pdf` block",
    "",
    "Every key a note can set under `rhino-pdf`, by settings group. Any other key is ignored. Generated from the plugin's own list of settings: do not edit by hand.",
    "",
    "Defaults are those of a blank theme; the theme in use (built-in or the user's) sets most of them otherwise. Set a key only to change what the theme does.",
    "",
    "Quote every value holding `{`, `:` or `#`. A CSS length has a unit (`12pt`, `20mm`, `0.05em`); a color is a CSS color (`\"#1f4e79\"`).",
    "",
    "## Note only",
    "",
    "- `theme`: the theme to start from, by name (`Minimal`, `Dossier`, `Report`, `Academic`, `Memo`, or one of the user's)",
    "- `coverInfo`: list of frontmatter fields printed on the cover",
    "- `order`: number, position in a merged folder export",
    "- `fileName`: name of the PDF without `.pdf`, with variables",
  ];
  for (const g of EDITOR_GROUPS) {
    const rows = g.fields.filter((k) => OVERRIDABLE_KEYS.includes(k));
    if (!rows.length) continue;
    out.push("", `## ${g.heading ?? "General"}`, "");
    if (g.desc) out.push(g.desc, "");
    for (const key of rows) {
      const f = FIELDS[key] as FieldDef;
      const label = f.ui.desc ? `${f.ui.label}. ${f.ui.desc}` : f.ui.label;
      out.push(`- \`${key}\` (${kindOf(f)}; default ${defaultOf(f)}): ${label}`);
    }
  }
  return out.join("\n") + "\n";
}

const keysFile = path.join(dir, "keys.md");
const expected = keysMd();
if (process.env.UPDATE_SKILL) fs.writeFileSync(keysFile, expected);
const actual = fs.existsSync(keysFile) ? fs.readFileSync(keysFile, "utf8") : "";
check("skill: keys.md matches the field registry (UPDATE_SKILL=1 npm test)", actual === expected);
for (const key of OVERRIDABLE_KEYS) {
  if (!actual.includes(`\`${key}\``)) check(`skill: keys.md lists ${key}`, false);
}

// --- rhino-pdf blocks of SKILL.md -------------------------------------------

function scalar(raw: string): unknown {
  // Strip a trailing comment outside quotes.
  let v = raw;
  const q = v.trimStart()[0];
  if (q === '"' || q === "'") {
    const end = v.indexOf(q, v.indexOf(q) + 1);
    return v.slice(v.indexOf(q) + 1, end);
  }
  v = v.replace(/\s+#.*$/, "").trim();
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (v.startsWith("[") && v.endsWith("]")) return v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean);
  return v;
}

/** The `rhino-pdf` mapping of a YAML block, read for the shapes the skill writes. */
function rhinoBlock(yaml: string): Record<string, unknown> | null {
  const lines = yaml.split("\n");
  const start = lines.findIndex((l) => /^rhino-pdf:\s*$/.test(l));
  if (start < 0) return null;
  const block: Record<string, unknown> = {};
  let i = start + 1;
  while (i < lines.length) {
    const line = lines[i];
    if (!/^ {2}\S/.test(line)) {
      if (/^\s*(#.*)?$/.test(line)) { i++; continue; }
      break;
    }
    i++;
    if (/^ {2}#/.test(line)) continue;
    const m = /^ {2}([A-Za-z0-9_]+):\s?(.*)$/.exec(line);
    if (!m) { check("skill: YAML line understood", false, line); continue; }
    const [, key, rest] = m;
    if (rest.trim() === "|-") {
      const text: string[] = [];
      while (i < lines.length && /^ {4}/.test(lines[i])) text.push(lines[i++].slice(4));
      block[key] = text.join("\n");
    } else if (rest.trim() === "") {
      const nested: Record<string, unknown> = {};
      while (i < lines.length && /^ {4}\S/.test(lines[i])) {
        const n = /^ {4}([A-Za-z0-9_]+):\s?(.*)$/.exec(lines[i++]);
        if (n) nested[n[1]] = scalar(n[2]);
      }
      block[key] = nested;
    } else {
      block[key] = scalar(rest);
    }
  }
  return block;
}

const fences = [...skill.matchAll(/^([ \t]*)```(\w*)\n([\s\S]*?)^\1```/gm)].map((m) => ({
  lang: m[2],
  body: m[3].split("\n").map((l) => l.slice(m[1].length)).join("\n"),
}));
let blocks = 0;
for (const f of fences.filter((x) => x.lang === "yaml")) {
  const block = rhinoBlock(f.body);
  if (!block) continue;
  blocks++;
  const config = validateDocConfig(block);
  const keys = Object.keys(block).join(", ");
  check(`skill: rhino-pdf block accepted whole (${keys.slice(0, 60)}${keys.length > 60 ? "…" : ""})`, config.ignoredKeys.length === 0, config.ignoredKeys.join(", "));
}
check("skill: rhino-pdf blocks found", blocks >= 3, String(blocks));

// Keys named in backticks in the prose are keys of the plugin (or of the note).
const extras = ["theme", "coverInfo", "order", "fileName"];
const themeOnly = ["coverInfoFields"];
const named = [...skill.matchAll(/`([a-z][A-Za-z0-9]+)(?::[^`]*)?`/g)].map((m) => m[1]);
const camel = named.filter((k) => /[A-Z]/.test(k));
const unknown = camel.filter((k) => !OVERRIDABLE_KEYS.includes(k as never) && !extras.includes(k) && !themeOnly.includes(k));
check("skill: every camelCase key in the text exists", unknown.length === 0, [...new Set(unknown)].join(", "));

// --- callouts and severity words -------------------------------------------

const known = new Set([...BLOCK_TYPES, ...STYLED_CALLOUTS]);
const md = fences.filter((x) => x.lang === "markdown").map((x) => x.body).join("\n");
const types = [...md.matchAll(/^> \[!([a-z-]+)(?:\|([^\]]*))?\]/gm)];
const badTypes = types.filter((m) => !known.has(m[1])).map((m) => m[1]);
check("skill: every callout type of the examples is printed by the plugin", types.length > 0 && badTypes.length === 0, badTypes.join(", "));
for (const type of BLOCK_TYPES) check(`skill: example of the ${type} block`, types.some((m) => m[1] === type));
const sevWords = types.filter((m) => m[1] === "severity").map((m) => m[2] ?? "");
check("skill: severity examples use known levels", sevWords.every((w) => severityLevel(w) !== null), sevWords.join(", "));

const fold = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
for (const level of Object.keys(LEVEL_WORDS) as (keyof typeof LEVEL_WORDS)[]) {
  const line = new RegExp(`^- ${level}: (.+)$`, "m").exec(skill);
  const listed = line ? [...line[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]) : [];
  const wrong = listed.filter((w) => severityLevel(w) !== level);
  const missing = LEVEL_WORDS[level].filter((w) => !listed.some((l) => fold(l) === w));
  check(`skill: severity words for ${level} are the plugin's`, !!line && wrong.length === 0 && missing.length === 0, `wrong: ${wrong.join(", ")}; missing: ${missing.join(", ")}`);
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
