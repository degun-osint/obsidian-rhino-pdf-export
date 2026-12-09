// Fixtures that need the current src/: --against builds fixtures.ts from an
// older src/, which may have neither theme-style.ts nor specimen.ts. Run by
// run.mjs after fixtures.ts, into the same directory; a reference never has
// these, so --against skips them ("not built by the reference").
import "../dom-setup.mjs";
import { applyThemeStyleScript, paintStyle } from "../../src/theme-style";
import { buildSpecimen } from "../../src/specimen";
import { pickScript } from "../../src/pick";
import { buildTileHtml, NO_ASSETS } from "../../src/render";
import { buildTile, galleries } from "../../src/tiles";
import { BUILTIN_THEMES, createBlankTheme } from "../../src/themes";
import type { PdfTheme } from "../../src/types";
import { offPaint } from "../off-values";
import * as fs from "fs";
import { pathToFileURL } from "url";

const dir = `${__dirname}/render`;
const A = { ...NO_ASSETS, pagedJsUrl: pathToFileURL(`${dir}/paged.polyfill.js`).href };

// pa, pd (fixtures.ts): the live preview's in-place script, from the theme B
// that fixtures.ts wrote next to them.
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".paint-theme.json"))) {
  const theme = JSON.parse(fs.readFileSync(`${dir}/${file}`, "utf8")) as PdfTheme;
  fs.writeFileSync(`${dir}/${file.replace(".paint-theme.json", ".paint.js")}`, applyThemeStyleScript(paintStyle(theme)));
}

// sp: the theme editor's specimen (src/specimen.ts), as the editor shows it.
// sp: a new theme as created, fonts of the bench (Georgia, Menlo: the page
// counts depend on them). sp-full: cover, contents, numbered headings, every
// header and footer part, captions. sp-<id>: each built-in theme as shipped.
const bench = { bodyFont: "Georgia, serif", headingFont: "Georgia, serif", codeFont: "Menlo, monospace" };
const write = (name: string, html: string) => fs.writeFileSync(`${dir}/${name}.html`, html);
write("sp", buildSpecimen({ ...createBlankTheme(), ...bench }, A));
write("sp-full", buildSpecimen({
  ...createBlankTheme(), ...bench,
  showCover: true, showToc: true, numberHeadings: true, coverInfoFields: ["author", "date", "client", "reference"],
  headerText: "{title} · {fm.client}", showPagination: true, footerText: "Ref. {fm.reference}",
  classificationText: "{fm.classification}", watermarkText: "DRAFT", imageCaptions: "below", urlDisplay: "footnote",
} as PdfTheme, A));
for (const t of BUILTIN_THEMES) write(`sp-${t.id}`, buildSpecimen(t, A));
// Click to select (src/pick.ts): run.mjs clicks the laid-out specimen with the
// classic cover and running elements (sp-full) and with Dossier's band cover
// and zones (sp-dossier).
for (const name of ["sp-full", "sp-dossier"]) fs.writeFileSync(`${dir}/${name}.pick.js`, pickScript());

// tiles: the theme editor's gallery tiles (src/tiles.ts), every value of every
// gallery, under a new theme with the bench's fonts and under Dossier as
// shipped. run.mjs captures them on screen (no paged.js, as the editor shows
// them) and checks that each value shows: tiles of one gallery all differ,
// and none is the empty tile.
fs.rmSync(`${dir}/tiles`, { recursive: true, force: true });
// "distinct": every color its own (offPaint), so that two values of a gallery
// can only look alike if the tile ignores the field. The new theme and
// Dossier show what users get, where values may coincide by design (the
// new theme's accent is its muted grey; Dossier's own card colors are its
// palette).
const tileThemes: [string, PdfTheme][] = [
  ["distinct", offPaint({ ...createBlankTheme(), ...bench })],
  ["new", { ...createBlankTheme(), ...bench }],
];
const dossier = BUILTIN_THEMES.find((t) => t.id === "dossier");
if (dossier) tileThemes.push(["dossier", dossier]);
const index: Record<string, Record<string, string[]>> = {};
for (const [name, theme] of tileThemes) {
  fs.mkdirSync(`${dir}/tiles/${name}`, { recursive: true });
  fs.writeFileSync(`${dir}/tiles/${name}/empty.html`, buildTileHtml(theme, ""));
  index[name] = {};
  for (const g of galleries()) {
    index[name][g.key] = [...g.values];
    for (const v of g.values) fs.writeFileSync(`${dir}/tiles/${name}/${g.key}=${v}.html`, buildTile(theme, g.key, v));
  }
}
fs.writeFileSync(`${dir}/tiles/index.json`, JSON.stringify(index));
