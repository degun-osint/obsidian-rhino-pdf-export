// Fixtures for npm run test:render: HTML documents built by the plugin's real
// buildHtml()/buildMergedHtml(), written to tests/out/render/. run.mjs renders
// them in headless Chrome the way pdf.ts does and checks the result.
//
// Georgia and Menlo on purpose: the page counts asserted in run.mjs were
// measured with them on macOS, so they hold on macOS only. Each fixture
// reproduces a bug fixed in 1.3.4 (see CHANGELOG.md); the letter names are
// those of the original audit.
import { buildHtml, buildMergedHtml, makeDocVars, NO_ASSETS } from "../../src/render";
import { createBlankTheme } from "../../src/themes";
import type { PdfTheme } from "../../src/types";
import * as fs from "fs";

// x2 carries invalid fonts on purpose: the renderer's warning is expected.
console.warn = () => {};

const dir = `${__dirname}/render`;
fs.mkdirSync(dir, { recursive: true });
const write = (name: string, html: string) => fs.writeFileSync(`${dir}/${name}.html`, html);

const base: PdfTheme = { ...createBlankTheme(), bodyFont: "Georgia, serif", codeFont: "Menlo, monospace", showCover: false };
const vars = makeDocVars("Doc", "doc", {});
const para = "<p>" + "Texte de remplissage pour occuper de la place dans la page. ".repeat(12) + "</p>";
const filler = para.repeat(6);
const callout = (n: number, title: string) =>
  `<div class="callout" data-callout="note"><div class="callout-title"><div class="callout-icon"></div><div class="callout-title-inner">${title}</div></div><div class="callout-content">${Array.from({ length: n }, (_, i) => `<p>Paragraphe ${i + 1} du callout, avec assez de texte pour occuper une ligne complète et un peu plus dans la page.</p>`).join("")}</div></div>`;

// a. C10: long table, long code block, long callout, each after a heading.
const rows = Array.from({ length: 80 }, (_, i) => `<tr><td>${i + 1}/03/2026</td><td>Evénement numéro ${i + 1} avec un texte assez long pour passer sur deux lignes dans la colonne centrale du tableau, comme une chronologie détaillée.</td><td>[SRC]</td></tr>`).join("");
const table = `<table><thead><tr><th>Date</th><th>Evénement</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>`;
const pre = `<pre><code>${Array.from({ length: 140 }, (_, i) => `line ${i + 1}: some_function_call(argument_${i})`).join("\n")}</code></pre>`;
write("a", buildHtml(`<h2>Tableau long</h2><p>AVANT-TABLEAU</p>${table}<p>APRES-TABLEAU-MARKER</p><h2>Code long</h2>${pre}<p>APRES-PRE-MARKER</p><h2>Callout long</h2>${callout(60, "Long callout")}<p>END-MARKER</p>`, "Doc", base, NO_ASSETS, vars));

// c. C2 in a merge, C9: numbered merge with a table of contents and no cover.
write("c", buildMergedHtml(
  [{ title: "Note A", bodyHtml: "<h2>Intro</h2><p>x</p><h3>Sub</h3><p>x</p>" }, { title: "Note B", bodyHtml: "<h2>Suite</h2><p>y</p>" }],
  "Dossier", { ...base, showToc: true, numberHeadings: true }, NO_ASSETS, vars));

// d. C2/C3: one note, cover, table of contents, numbering. d2: same, unnumbered.
write("d", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${filler}<h3>Alpha un</h3>${filler}<h2>Beta</h2>${filler}<h3>Beta un</h3>${para}`, "Doc",
  { ...base, showCover: true, showToc: true, numberHeadings: true }, NO_ASSETS, vars));
write("d2", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${filler}<h2>Beta</h2>${filler}`, "Doc",
  { ...base, showCover: true, showToc: true, numberHeadings: false }, NO_ASSETS, vars));

// e0. C1: a callout taller than a page. e4: one that fits in just under two.
write("e0", buildHtml(`<h2>Callout long</h2>${callout(60, "Long callout")}<p>END-MARKER</p>`, "Doc", base, NO_ASSETS, vars));
write("e4", buildHtml(`<h2>Callout moyen</h2>${callout(30, "Long callout")}<p>END-MARKER</p>`, "Doc", base, NO_ASSETS, vars));

// f. C4: every merged note starts a page.
write("f", buildMergedHtml(
  [{ title: "Note A", bodyHtml: `<h2>Intro</h2>${para}` }, { title: "Note B", bodyHtml: `<h2>Suite</h2>${para}` }, { title: "Note C", bodyHtml: "<p>fin</p>" }],
  "Dossier", { ...base, showToc: false }, NO_ASSETS, vars));

// x2, x3, w. C5/C6/C8: the injection payload, executed for real. It must stay
// inert and the render must finish.
const PAYLOAD = "x</style><script>window.__pwn='pwned'</script><style>";
const sec = { ...base, showToc: true, showCover: true, watermarkText: "W", classificationText: "C" };
const body = "<p>contenu confidentiel</p>";
write("x2", buildHtml(body, "T", { ...sec, bodyFont: PAYLOAD, codeFont: PAYLOAD }, NO_ASSETS, vars));
write("x3", buildHtml(body, "T", sec, { logoDataUri: "", fontFaceCss: PAYLOAD }, vars));
write("w", buildHtml(body, "T", { ...sec, watermarkText: "Ligne 1\nLigne 2 l'été \"x\" C:\\temp </script><script>window.__pwn=1</script>" }, NO_ASSETS, vars));

// csp. L4: a script and an inline handler in the note body are blocked by the
// CSP. The remote image points at a closed local port: nothing leaves the machine.
const dot = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
write("csp", buildHtml(`
<p>remote: <img id="remote" src="http://127.0.0.1:9/leak.png"></p>
<p>local: <img id="local" src="${dot}"></p>
<p><img id="handler" src="nope.png" onerror="window.__pwn2='handler'"></p>
<script>window.__pwn='body script'</script>
<p>END-MARKER</p>`, "T", { ...createBlankTheme(), showCover: false }, NO_ASSETS, vars));
