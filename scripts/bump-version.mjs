// Moves the plugin to its next version: node scripts/bump-version.mjs patch|minor|major
// Writes manifest.json, package.json, package-lock.json and versions.json, and
// dates the Unreleased section of the changelog. With nothing under Unreleased,
// the CHANGELOG_LINE variable gives the entry. Prints the new version.
// Run by .github/workflows/new-version.yml.
import { readFileSync, writeFileSync } from "fs";

const REPO = "https://github.com/degun-osint/obsidian-rhino-pdf-export";

function fail(message) {
  console.error(message);
  process.exit(1);
}

const file = (name) => new URL(`../${name}`, import.meta.url);
const read = (name) => readFileSync(file(name), "utf8");
const json = (name) => JSON.parse(read(name));

const manifest = json("manifest.json");
const pkg = json("package.json");
const lock = json("package-lock.json");
const versions = json("versions.json");
const old = manifest.version;

const numbers = /^(\d+)\.(\d+)\.(\d+)$/.exec(old)?.slice(1).map(Number);
if (!numbers) fail(`manifest.json: unexpected version ${old}`);
if (pkg.version !== old) fail(`package.json is at ${pkg.version}, manifest.json at ${old}`);
const [major, minor, patch] = numbers;
const next = {
  patch: `${major}.${minor}.${patch + 1}`,
  minor: `${major}.${minor + 1}.0`,
  major: `${major + 1}.0.0`,
}[process.argv[2]];
if (!next) fail("Usage: node scripts/bump-version.mjs patch|minor|major");

// The changelog, checked before any file is written.
const changelog = read("CHANGELOG.md");
const oldHeading = `## [${old}]`;
const oldLink = `[${old}]: ${REPO}/releases/tag/${old}`;
const at = changelog.indexOf(oldHeading);
if (at < 0 || !changelog.includes(oldLink)) fail(`CHANGELOG.md: no section or link for ${old}`);
const [intro, unreleased = ""] = changelog.slice(0, at).split("## [Unreleased]");
let entry = unreleased.trim();
if (!entry) {
  const line = (process.env.CHANGELOG_LINE ?? "").trim();
  if (!line) fail("CHANGELOG.md: nothing under Unreleased. Fill the changelog field, or add the entry to the file.");
  entry = `### Changed\n- ${line}`;
}
const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
const rest = changelog
  .slice(at)
  .replace(oldLink, () => `[${next}]: ${REPO}/releases/tag/${next}\n${oldLink}`);

manifest.version = next;
pkg.version = next;
lock.version = next;
lock.packages[""].version = next;
versions[next] = manifest.minAppVersion;

const write = (name, value) => writeFileSync(file(name), JSON.stringify(value, null, 2) + "\n");
write("manifest.json", manifest);
write("package.json", pkg);
write("package-lock.json", lock);
write("versions.json", versions);
writeFileSync(file("CHANGELOG.md"), `${intro.trimEnd()}\n\n## [${next}] - ${day}\n\n${entry}\n\n${rest}`);

console.log(next);
