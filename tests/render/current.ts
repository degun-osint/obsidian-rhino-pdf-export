// Fixtures that need the current src/: --against builds fixtures.ts from an
// older src/, which may have neither theme-style.ts nor specimen.ts. Run by
// run.mjs after fixtures.ts, into the same directory; a reference never has
// these, so --against skips them ("not built by the reference").
import "../dom-setup.mjs";
import { applyThemeStyleScript, paintStyle } from "../../src/theme-style";
import { buildSpecimen } from "../../src/specimen";
import { NO_ASSETS } from "../../src/render";
import { BUILTIN_THEMES, createBlankTheme } from "../../src/themes";
import type { PdfTheme } from "../../src/types";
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
