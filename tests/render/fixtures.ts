// Fixtures for npm run test:render: HTML documents built by the plugin's real
// buildHtml()/buildMergedHtml(), written to tests/out/render/. run.mjs renders
// them in headless Chrome the way pdf.ts does and checks the result.
//
// Georgia and Menlo on purpose: the page counts asserted in run.mjs were
// measured with them on macOS, so they hold on macOS only. Each fixture
// reproduces a bug fixed in 1.3.4 (see CHANGELOG.md); the letter names are
// those of the original audit.
import "../dom-setup.mjs";
import { buildHtml, buildMergedHtml, coverInfoRows, makeDocVars, NO_ASSETS, type MergedSection } from "../../src/render";
import { resolveTheme, validateDocConfig } from "../../src/frontmatter";
import PAGED_JS from "../../src/vendor/paged.polyfill.txt";
import { BUILTIN_THEMES, createBlankTheme } from "../../src/themes";
import type { PdfTheme } from "../../src/types";
import { offPaint } from "../off-values";
import * as fs from "fs";
import { pathToFileURL } from "url";

// x2 carries invalid fonts on purpose: the renderer's warning is expected.
console.warn = () => {};

const dir = `${__dirname}/render`;
fs.mkdirSync(dir, { recursive: true });
const write = (name: string, html: string) => fs.writeFileSync(`${dir}/${name}.html`, html);

// paged.js next to the documents, as session.ts does in Obsidian. Builds from
// a 1.3 src/ (--against) ignore pagedJsUrl and inline it themselves.
fs.writeFileSync(`${dir}/paged.polyfill.js`, PAGED_JS);
const A = { ...NO_ASSETS, pagedJsUrl: pathToFileURL(`${dir}/paged.polyfill.js`).href };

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
write("a", buildHtml(`<h2>Tableau long</h2><p>AVANT-TABLEAU</p>${table}<p>APRES-TABLEAU-MARKER</p><h2>Code long</h2>${pre}<p>APRES-PRE-MARKER</p><h2>Callout long</h2>${callout(60, "Long callout")}<p>END-MARKER</p>`, "Doc", base, A, vars));

// c. C2 in a merge, C9: numbered merge with a table of contents and no cover.
write("c", buildMergedHtml(
  [{ title: "Note A", bodyHtml: "<h2>Intro</h2><p>x</p><h3>Sub</h3><p>x</p>" }, { title: "Note B", bodyHtml: "<h2>Suite</h2><p>y</p>" }],
  "Dossier", { ...base, showToc: true, numberHeadings: true }, A, vars));

// d. C2/C3: one note, cover, table of contents, numbering. d2: same, unnumbered.
write("d", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${filler}<h3>Alpha un</h3>${filler}<h2>Beta</h2>${filler}<h3>Beta un</h3>${para}`, "Doc",
  { ...base, showCover: true, showToc: true, numberHeadings: true }, A, vars));
write("d2", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${filler}<h2>Beta</h2>${filler}`, "Doc",
  { ...base, showCover: true, showToc: true, numberHeadings: false }, A, vars));

// e0. C1: a callout taller than a page. e4: one that fits in just under two.
write("e0", buildHtml(`<h2>Callout long</h2>${callout(60, "Long callout")}<p>END-MARKER</p>`, "Doc", base, A, vars));
write("e4", buildHtml(`<h2>Callout moyen</h2>${callout(30, "Long callout")}<p>END-MARKER</p>`, "Doc", base, A, vars));

// f. C4: every merged note starts a page.
write("f", buildMergedHtml(
  [{ title: "Note A", bodyHtml: `<h2>Intro</h2>${para}` }, { title: "Note B", bodyHtml: `<h2>Suite</h2>${para}` }, { title: "Note C", bodyHtml: "<p>fin</p>" }],
  "Dossier", { ...base, showToc: false }, A, vars));

// x2, x3, w. C5/C6/C8: the injection payload, executed for real. It must stay
// inert and the render must finish.
const PAYLOAD = "x</style><script>window.__pwn='pwned'</script><style>";
const sec = { ...base, showToc: true, showCover: true, watermarkText: "W", classificationText: "C" };
const body = "<p>contenu confidentiel</p>";
write("x2", buildHtml(body, "T", { ...sec, bodyFont: PAYLOAD, codeFont: PAYLOAD }, A, vars));
write("x3", buildHtml(body, "T", sec, { ...A, fontFaceCss: PAYLOAD }, vars));
write("w", buildHtml(body, "T", { ...sec, watermarkText: "Ligne 1\nLigne 2 l'été \"x\" C:\\temp </script><script>window.__pwn=1</script>" }, A, vars));

// csp. L4: a script and an inline handler in the note body are blocked by the
// CSP. The blocked external script must not pass for paged.js failing to load.
// The remote image points at a closed local port: nothing leaves the machine.
const dot = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
write("csp", buildHtml(`
<p>remote: <img id="remote" src="http://127.0.0.1:9/leak.png"></p>
<p>local: <img id="local" src="${dot}"></p>
<p><img id="handler" src="nope.png" onerror="window.__pwn2='handler'"></p>
<script>window.__pwn='body script'</script>
<script src="http://127.0.0.1:9/x.js"></script>
<p>END-MARKER</p>`, "T", { ...createBlankTheme(), showCover: false }, A, vars));

// cc: the theme's own stylesheet (1.5, lot 6). Last in the document: its
// break rule beats the one between merged notes (paged.js applies breaks in
// sheet order), so the three notes share one page. A margin box of its own, a
// data: image, and the injection payload at the very end: a stray token there
// has nothing left to swallow, and the </ guard holds.
write("cc", buildMergedHtml(
  [{ title: "Note A", bodyHtml: '<h2 data-probe="cc-h2">Intro</h2><p>x</p><p class="cc-img" data-probe="cc-img"></p>' },
    { title: "Note B", bodyHtml: "<p>y</p>" }, { title: "Note C", bodyHtml: "<p>END-MARKER</p>" }],
  "Dossier", { ...base, showToc: false, customCss: [
    ".merged-section + .merged-section { break-before: auto; }",
    '[data-probe="cc-h2"] { color: rgb(1, 2, 3); }',
    '[data-probe="cc-h2"]::after { content: " \\2014 CC"; }',
    `.cc-img { width: 10px; height: 10px; background-image: url("${dot}"); }`,
    '@page { @bottom-right { content: "CUSTOMBOX"; } }',
    PAYLOAD,
  ].join("\n") }, A, vars));

// pb, pb2: page background (1.5). The color covers the whole sheet, margins
// and header and footer included, on every page: body's background is the
// canvas's. pb: classic cover (it takes the page color too), table of
// contents, a table, a callout and text over several pages. pb2: a band cover
// keeps its own background, the pages after it take the page color.
{
  const bodyPb = `<h1>Doc</h1><h2>Alpha</h2>${filler}<table><thead><tr><th>Date</th><th>Evénement</th><th>Source</th></tr></thead><tbody>${rows.split("</tr>").slice(0, 12).join("</tr>")}</tr></tbody></table>${callout(4, "Note")}<h2>Beta</h2>${filler}`;
  const bg = { pageBackground: "#f4eadd", headerText: "{title}", headerRule: true, footerRule: true };
  write("pb", buildHtml(bodyPb, "Doc", { ...base, ...bg, showCover: true, showToc: true }, A, vars));
  write("pb2", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${filler}`, "Doc", { ...base, ...bg, showCover: true, coverTemplate: "band", coverBackground: "#dde8f4" }, A, vars));
}

// Demonstration notes (rhino-pdf-demo/*.md), read from the files themselves, with the
// built-in theme as shipped and their rhino-pdf block resolved as an export
// does. The markdown is turned into Obsidian-like HTML by a converter that
// knows only what the notes use (extend it if they change); Obsidian itself
// renders them in the app check.

/** Front matter and body of a note of rhino-pdf-demo/, from the repository root (npm runs there). */
function readNote(file: string): { fm: Record<string, unknown>; body: string } {
  const md = fs.readFileSync(`${process.cwd()}/rhino-pdf-demo/${file}`, "utf8");
  const [, yaml, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(md) ?? [];
  // YAML: scalars, quoted strings, booleans, [a, b] lists, one nested map, |- blocks.
  const scalar = (v: string): unknown => {
    v = v.trim();
    if (/^".*"$/.test(v)) return JSON.parse(v);
    if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(",").map((x) => x.trim());
    if (v === "true" || v === "false") return v === "true";
    return v;
  };
  const fm: Record<string, unknown> = {};
  const lines = yaml.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const top = /^([\w-]+):\s*(.*)$/.exec(lines[i]);
    if (!top) continue;
    if (top[2]) { fm[top[1]] = scalar(top[2]); continue; }
    const map: Record<string, unknown> = {};
    while (i + 1 < lines.length && lines[i + 1].startsWith("  ")) {
      const kv = /^  ([\w-]+):\s*(.*)$/.exec(lines[++i]);
      if (!kv) continue;
      if (kv[2] !== "|-") { map[kv[1]] = scalar(kv[2]); continue; }
      const block: string[] = [];
      while (i + 1 < lines.length && lines[i + 1].startsWith("    ")) block.push(lines[++i].slice(4));
      map[kv[1]] = block.join("\n");
    }
    fm[top[1]] = map;
  }
  return { fm, body };
}

function markdownToHtml(body: string): string {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const notes: string[] = [];
  const inline = (t: string) => esc(t)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a class="external-link" href="$2" target="_blank" rel="noopener nofollow">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/==(.+?)==/g, "<mark>$1</mark>")
    .replace(/~~(.+?)~~/g, "<del>$1</del>")
    .replace(/\[\^([\w-]+)\]/g, (_, id: string) => {
      const n = notes.indexOf(id) + 1 || notes.push(id);
      return `<sup class="footnote-ref" data-footnote-id="fnref-${n}" id="fnref-${n}"><a class="footnote-link" href="#fn-${n}">[${n}]</a></sup>`;
    });
  /** Blocks: fenced code first (it may hold blank lines), then blank-line separated. */
  const split = (src: string[]): string[] => {
    const blocks: string[] = [];
    let cur: string[] = [];
    const flush = () => { if (cur.length) blocks.push(cur.join("\n")); cur = []; };
    for (let k = 0; k < src.length; k++) {
      if (!src[k].startsWith("```")) { if (src[k].trim()) cur.push(src[k]); else flush(); continue; }
      flush();
      const fence = [src[k]];
      while (++k < src.length && !src[k].startsWith("```")) fence.push(src[k]);
      blocks.push(fence.join("\n"));
    }
    flush();
    return blocks;
  };
  const list = (ls: string[]): string => {
    const items: string[] = [];
    for (let k = 0; k < ls.length; k++) {
      const sub: string[] = [];
      while (k + 1 < ls.length && ls[k + 1].startsWith("  ")) sub.push(ls[++k].slice(2));
      const task = /^- \[([ x])\] (.*)$/.exec(ls[k]);
      items.push(task
        ? `<li data-task="${task[1].trim()}" class="task-list-item${task[1] === "x" ? " is-checked" : ""}" dir="auto"><input type="checkbox" class="task-list-item-checkbox"${task[1] === "x" ? " checked" : ""}>${inline(task[2])}</li>`
        : `<li dir="auto">${inline(ls[k].slice(2))}${sub.length ? list(sub) : ""}</li>`);
    }
    return `<ul${ls.some((l) => l.startsWith("- [")) ? ' class="contains-task-list"' : ""}>${items.join("")}</ul>`;
  };
  const defs: Record<string, string> = {};
  const convert = (block: string): string => {
    const ls = block.split("\n");
    if (ls[0].startsWith("```")) {
      const lang = ls[0].slice(3).trim();
      // Diagrams are drawn by Obsidian in the app check; here a stand-in of
      // the same kind of size, followed by the zoom buttons of Obsidian 1.15.
      if (lang === "mermaid") {
        const h = 24 * ls.length;
        return `<div class="mermaid" style="position: relative;"><svg xmlns="http://www.w3.org/2000/svg" class="pele" viewBox="0 0 640 ${h}" width="640" height="${h}"><rect x="1" y="1" width="638" height="${h - 2}" fill="#f3f3f3" stroke="#999"/><text x="20" y="40">${esc(ls[1])}</text></svg><div class="pele pele-zoom" style="position:absolute;top:8px;right:8px;display:flex;border:1px solid #8a8a8a"><button type="button" class="pele-zoom-in">ZOOM-CONTROL</button></div></div>`;
      }
      return `<pre class="language-${lang}"><code class="language-${lang} is-loaded">${esc(ls.slice(1).join("\n"))}</code><button class="copy-code-button">Copy</button></pre>`;
    }
    if (ls.every((l) => /^\[\^[\w-]+\]: /.test(l))) {
      for (const l of ls) { const d = /^\[\^([\w-]+)\]: (.*)$/.exec(l)!; defs[d[1]] = d[2]; }
      return "";
    }
    if (ls[0] === "<!-- pagebreak -->") return '<div class="rhino-pagebreak"></div>';
    if (ls[0] === "---") return "<hr>";
    const h = /^(#{1,4}) (.*)$/.exec(ls[0]);
    if (h) return `<h${h[1].length} data-heading="${esc(h[2])}" dir="auto">${inline(h[2])}</h${h[1].length}>`;
    // A callout: type, metadata after "|", a title or Obsidian's default (the
    // type, capitalized), and its content converted like a note of its own.
    const co = /^> \[!([\w-]+)(?:\|([^\]]*))?\](?: (.*))?$/.exec(ls[0]);
    if (co) {
      const inner = split(ls.slice(1).map((l) => l.replace(/^> ?/, ""))).map(convert).join("\n");
      return `<div data-callout-metadata="${esc(co[2] ?? "")}" data-callout-fold="" data-callout="${co[1]}" class="callout"><div class="callout-title" dir="auto"><div class="callout-icon"></div><div class="callout-title-inner">${co[3] ? inline(co[3]) : co[1][0].toUpperCase() + co[1].slice(1)}</div></div><div class="callout-content">${inner}</div></div>`;
    }
    if (ls[0].startsWith("> ")) return `<blockquote><p>${inline(ls.map((l) => l.slice(2)).join(" "))}</p></blockquote>`;
    if (/^\d+\. /.test(ls[0])) return `<ol>${ls.map((l) => `<li>${inline(l.replace(/^\d+\. /, ""))}</li>`).join("")}</ol>`;
    if (ls[0].startsWith("- ")) return list(ls);
    if (ls[0].startsWith("|")) {
      const cells = (l: string) => l.slice(1, -1).split("|").map((c) => inline(c.trim()));
      return `<table><thead><tr>${cells(ls[0]).map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${
        ls.slice(2).map((l) => `<tr>${cells(l).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    }
    return `<p dir="auto">${inline(ls.join(" "))}</p>`;
  };
  const html = split(body.trim().split("\n")).map(convert).filter(Boolean).join("\n");
  return notes.length === 0 ? html : html
    + `\n<section class="footnotes"><hr><ol>${notes.map((id, n) => `<li data-footnote-id="fn-${n + 1}" id="fn-${n + 1}" dir="auto"><p>${inline(defs[id] ?? "")}<a class="footnote-backref footnote-link" href="#fnref-${n + 1}">↩︎</a></p></li>`).join("")}</ol></section>`;
}

// dos: the demonstration note of the Dossier theme (rhino-pdf-demo/Dossier report.md).
// Phase 2 acceptance: band cover, contents with dot leaders, big numbers, a
// filled table header repeated when the table changes page, three-zone header
// and footer with the section. Built against a src/ without the theme
// (--against an older commit): skipped.
const dossierTheme = BUILTIN_THEMES.find((t) => t.id === "dossier");
if (dossierTheme) {
  const { fm, body } = readNote("Dossier report.md");
  const html = markdownToHtml(body);
  // Test markers only, on the first numbered list and the timeline's header.
  const marked = html.replace("<ol>", '<ol data-probe="ol">').replace("<thead><tr><th>Date</th>", '<thead data-probe="th"><tr><th>Date</th>');
  const config = validateDocConfig(fm["rhino-pdf"]);
  const title = String(fm.title);
  // dtr: the same note with Report, whose date column is narrow enough for
  // Chromium to break a date at its hyphens ("2026-03-" / "02").
  const report = BUILTIN_THEMES.find((t) => t.id === "report");
  if (report) write("dtr", buildHtml(marked, title, resolveTheme(report, config), A, makeDocVars(title, "demo-dossier", fm),
    coverInfoRows(fm, config.coverInfo ?? report.coverInfoFields)));
  write("dos", buildHtml(marked, title, resolveTheme(dossierTheme, config), A, makeDocVars(title, "demo-dossier", fm),
    coverInfoRows(fm, config.coverInfo ?? dossierTheme.coverInfoFields)));
}

// Specimens for the phase 1 refactor ("same render"): every component the
// stylesheet styles, in markup shaped like Obsidian's, under themes that turn
// on everything and move every value off its default. Text baselines miss
// colours, borders and backgrounds; `npm run test:render -- --against <ref>`
// compares these pages pixel by pixel with a reference commit.
const logo = "data:image/svg+xml;base64," + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="#0b6e4f"/><circle cx="20" cy="20" r="12" fill="#f2c14e"/></svg>').toString("base64");
const icon = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle></svg>';
const callout2 = (type: string, title: string, inner: string, extra = "") =>
  `<div data-callout-metadata="" data-callout-fold="" data-callout="${type}" class="callout"${extra}><div class="callout-title" dir="auto"><div class="callout-icon">${icon}</div><div class="callout-title-inner">${title}</div></div><div class="callout-content"><p dir="auto">${inner}</p></div></div>`;
const CALLOUT_TYPES = ["note", "abstract", "tldr", "info", "todo", "tip", "important", "success", "done", "question", "faq", "warning", "attention", "failure", "missing", "danger", "error", "bug", "example", "quote", "cite"];
const mermaidSvg = `<div class="mermaid"><svg xmlns="http://www.w3.org/2000/svg" width="300" height="120" viewBox="0 0 300 120"><rect x="5" y="40" width="110" height="40" fill="#ececff" stroke="#9370db"/><foreignObject x="5" y="48" width="110" height="24"><div xmlns="http://www.w3.org/1999/xhtml" style="display: table-cell; text-align: center; width: 110px;"><span class="nodeLabel"><p>Collecte <em>OSINT</em></p></span></div></foreignObject><path d="M115 60 L185 60" stroke="#333"/><rect x="185" y="40" width="110" height="40" fill="#ececff" stroke="#9370db"/><foreignObject x="185" y="48" width="110" height="24"><div xmlns="http://www.w3.org/1999/xhtml" style="display: table-cell; text-align: center; width: 110px;"><span class="nodeLabel"><p>Analyse</p></span></div></foreignObject></svg></div>`;
const specimen = (n: string) => `
<h1 data-heading="Specimen ${n}" dir="auto">Specimen ${n}</h1>
<p dir="auto">Un paragraphe avec du <strong>gras</strong>, de l'<em>italique</em>, du <mark>surligné</mark>, du <del>barré</del>, du <code>code en ligne</code>, un <a data-href="Autre note" href="Autre note" class="internal-link" target="_blank" rel="noopener nofollow">lien interne</a>, un <a rel="noopener nofollow" class="external-link" href="https://example.org/rapport/${n}" target="_blank">lien externe</a>, une URL nue <a rel="noopener nofollow" class="external-link" href="https://example.com/x" target="_blank">https://example.com/x</a> et un tag <a href="#osint" class="tag" target="_blank" rel="noopener nofollow">#osint</a>.<sup data-footnote-id="fnref-1-${n}" class="footnote-ref" id="fnref-1-${n}"><a href="#fn-1-${n}" class="footnote-link">[1]</a></sup></p>
${para}
<h2 data-heading="Listes" dir="auto">Listes</h2>
<ul><li dir="auto">Premier point<ul><li dir="auto">Sous-point A</li><li dir="auto">Sous-point B</li></ul></li><li dir="auto">Deuxième point</li></ul>
<ol><li dir="auto">Étape un</li><li dir="auto">Étape deux<ol><li dir="auto">Détail</li></ol></li><li dir="auto">Étape trois</li></ol>
<ul class="contains-task-list"><li data-task="" class="task-list-item" dir="auto"><input type="checkbox" class="task-list-item-checkbox">À faire</li><li data-task="x" class="task-list-item is-checked" dir="auto"><input type="checkbox" class="task-list-item-checkbox" checked="">Fait</li></ul>
<h3 data-heading="Citation" dir="auto">Citation</h3>
<blockquote dir="auto"><p dir="auto">Une citation avec un passage <strong>important</strong> et assez de texte pour tenir sur deux lignes dans la colonne de texte.</p></blockquote>
<h2 data-heading="Tableau et code" dir="auto">Tableau et code</h2>
<table><thead><tr><th dir="auto">Indicateur</th><th dir="auto" style="text-align: center;">Valeur</th><th dir="auto" style="text-align: right;">Source</th></tr></thead><tbody>${Array.from({ length: 6 }, (_, i) => `<tr><td dir="auto">Ligne ${i + 1}</td><td dir="auto" style="text-align: center;">${(i + 1) * 17}</td><td dir="auto" style="text-align: right;">[S${i + 1}]</td></tr>`).join("")}</tbody></table>
<pre class="language-python"><code class="language-python is-loaded"><span class="token keyword">def</span> <span class="token function">collect</span><span class="token punctuation">(</span>target<span class="token punctuation">)</span><span class="token punctuation">:</span>
    <span class="token keyword">return</span> <span class="token string">"ok"</span>  <span class="token comment"># commentaire</span></code><button class="copy-code-button">Copy</button></pre>
<hr>
<h3 data-heading="Image et diagramme" dir="auto">Image et diagramme</h3>
<p dir="auto"><img alt="logo" src="${logo}" width="120"></p>
${mermaidSvg}
<div class="rhino-pagebreak"></div>
<h2 data-heading="Callouts" dir="auto">Callouts</h2>
${CALLOUT_TYPES.map((t) => callout2(t, t[0].toUpperCase() + t.slice(1), `Contenu du callout ${t}.`)).join("\n")}
${callout2("custom", "Couleur personnalisée", "Callout coloré par style.", ' style="--callout-color: 120, 40, 200;"')}
${callout2("custom", "Couleur hex", "Callout coloré en hex.", ' style="--callout-color: #7828c8;"')}
<div data-callout-metadata="" data-callout-fold="-" data-callout="note" class="callout is-collapsible"><div class="callout-title" dir="auto"><div class="callout-icon">${icon}</div><div class="callout-title-inner">Imbriqué</div><div class="callout-fold">${icon}</div></div><div class="callout-content">${callout2("warning", "Intérieur", "Callout dans un callout.")}</div></div>
<h4 data-heading="Niveau quatre" dir="auto">Niveau quatre</h4>
<p dir="auto">Texte sous un titre de niveau quatre.</p>
<section class="footnotes"><hr><ol><li id="fn-1-${n}" dir="auto"><p dir="auto">Une note de bas de page. <a href="#fnref-1-${n}" class="footnote-backref footnote-link">↩︎</a></p></li></ol></section>`;

const loud: PdfTheme = {
  ...createBlankTheme(),
  bodyFont: "Georgia, serif", codeFont: "Menlo, monospace", bodyFontSize: "10pt",
  primaryColor: "#0b6e4f", accentColor: "#c45c26",
  showCover: true, showToc: true, numberHeadings: true, tocTitle: "Sommaire",
  subtitle: "Sous-titre du rapport", coverInfoFields: ["author", "date"],
  showHeaderLogo: true, headerLogoHeight: "8mm", headerText: "{title} · {fm.client}",
  showPagination: true, paginationFormat: "Page {page} sur {pages}", footerText: "Réf. {fm.ref}",
  urlDisplay: "footnote",
  showLegal: true, legalTitle: "Mentions", legalText: "Document de test.\nDeuxième ligne.",
  classificationText: "DIFFUSION RESTREINTE", classificationColor: "#8e44ad",
  watermarkText: "BROUILLON", watermarkColor: "#1f3a93", watermarkOpacity: 0.12, watermarkFontSize: "60pt", watermarkRotation: -30,
  pageBreakBeforeH2: true,
};
const loudVars = makeDocVars("Rapport spécimen", "specimen", { client: "ACME", ref: "R-42", author: "Analyste", date: "2026-12-07" });
const loudAssets = { ...A, logoDataUri: logo };
write("s1", buildHtml(specimen("s1"), "Rapport spécimen", loud, loudAssets, loudVars,
  [{ label: "Author", value: "Analyste" }, { label: "Date", value: "2026-12-07" }]));

// s2: the other branches. Landscape Letter, uneven margins, no cover, inline URLs,
// unnumbered, break before H3 only, header logo off.
write("s2", buildHtml(specimen("s2"), "Spécimen paysage", {
  ...loud, pageSize: "Letter", orientation: "landscape", margins: { top: "25mm", right: "15mm", bottom: "18mm", left: "30mm" },
  showCover: false, numberHeadings: false, urlDisplay: "inline", showHeaderLogo: false,
  pageBreakBeforeH2: false, pageBreakBeforeH3: true, classificationText: "", watermarkText: "",
  primaryColor: "#7a1f3d", accentColor: "#2e86ab", paginationFormat: "{page}",
}, loudAssets, loudVars));

// s3: a merge with per-note page breaks (scoped rules) under the loud theme.
write("s3", buildMergedHtml(
  [{ title: "Note A", bodyHtml: specimen("s3a"), pageBreaks: { h1: false, h2: true, h3: false } },
    { title: "Note B", bodyHtml: `<h2>Suite</h2>${para}<h3>Fin</h3>${para}` }],
  "Dossier spécimen", { ...loud, urlDisplay: "inline" }, loudAssets, loudVars));

// h: heading settings (1.5). Every decoration, uppercase, tracking, a heading
// font, and the table of contents title, which must not take its level's
// decoration. Headings land at varying heights so that some fall near a page
// bottom. data-probe marks what run.mjs reads computed styles from.
const sentence = "Texte de remplissage pour occuper de la place dans la page. ";
write("h", buildHtml(`
<h1 data-probe="h1">Titre un</h1>${para}
<h2 data-probe="h2">Titre deux</h2>${para}
<h3 data-probe="h3">Titre trois</h3>${para}
<h4 data-probe="h4">Titre quatre</h4>${para}
${Array.from({ length: 12 }, (_, i) => `<p>${sentence.repeat(3 + i * 4)}</p><h4>Quatre ${i + 1}</h4><p>${sentence.repeat(4)}</p><h2>Deux ${i + 1}</h2><p>${sentence.repeat(4)}</p>`).join("")}
<p>END-MARKER</p>`, "Titres", {
  ...base, showToc: true, headingFont: "Helvetica, sans-serif",
  h1Size: "24pt", h1Color: "accent", h1Case: "uppercase", h1LetterSpacing: "0.1em", h1Decoration: "bar",
  h2Decoration: "none", h2Color: "muted", h3Decoration: "rule", h3Weight: 400, h4Decoration: "bar", h4Size: "12pt",
}, A, vars));

// t. D1 with page breaks before headings 1 and no table of contents: the title
// heading leaves the body, the break it carried stays, so the cover keeps a
// page of its own.
write("t", buildHtml(`<h1 data-heading="Doc" dir="auto">Doc</h1><p>INTRO-MARKER</p>${para}<h1>Annexe</h1>${para}`, "Doc",
  { ...base, showCover: true, showToc: false, pageBreakBeforeH1: true }, A, vars));

// t2, t3, t4: the same, next to another forced break: a break before h2 too,
// a second h1 right after the title one, a table of contents.
const titled = { ...base, showCover: true, showToc: false, pageBreakBeforeH1: true };
write("t2", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${para}<h2>Beta</h2>${para}`, "Doc", { ...titled, pageBreakBeforeH2: true }, A, vars));
write("t3", buildHtml(`<h1>Doc</h1><h1>Partie 1</h1>${para}<h1>Partie 2</h1>${para}`, "Doc", titled, A, vars));
write("t4", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${para}<h1>Partie 2</h1>${para}`, "Doc", { ...titled, showToc: true }, A, vars));

// m. D1 in a merge: each note starts with a heading 1 repeating its title,
// with page breaks before headings 1 in one of them (the 1.4 render left that
// note's section title alone on its page).
write("m", buildMergedHtml(
  [{ title: "Note A", bodyHtml: `<h1 data-heading="Note A" dir="auto">Note A</h1><p>TEXTE-A</p>${para}`, pageBreaks: { h1: true, h2: false, h3: false } },
    { title: "Note B", bodyHtml: `<h1>Note B</h1><p>TEXTE-B</p>${para}<h1>Partie B2</h1>${para}` }],
  "Dossier", { ...base, showToc: true }, A, vars));

// z. Header and footer zones, laid out like the reference report: title and
// classification at the top, current section, classification and page count
// at the bottom, rules, uppercase tracked text. The cover shows the
// classification only. z2: the tokens in the classic header and footer texts.
write("z", buildHtml(`<h2>Alpha</h2>${filler}<h2>Beta</h2>${para}<h2>Gamma</h2>${filler}`, "Doc", {
  ...base, showCover: true, showToc: false, numberHeadings: true, classificationText: "Secret",
  headerLeft: "{title} · Rapport", headerCenter: "{classification}", headerRight: "DGA / DID",
  footerLeft: "{section}", footerCenter: "{classification}", footerRight: "{page} / {pages}",
  runningCase: "uppercase", runningLetterSpacing: "0.1em", runningFontSize: "7pt", runningColor: "#0c3b5c",
  headerRule: true, footerRule: true, ruleColor: "#bbbbbb",
}, A, vars));
write("z2", buildHtml(`<h2>Alpha</h2>${filler}<h2>Beta</h2>${para}`, "Doc",
  { ...base, headerText: "{title} — {section}", footerText: "page {page}" }, A, vars));

// z3: {section} ignores the plugin's own headings: the TOC title (an h2) and
// the cover title (an h1). Intro text before the first section heading.
write("z3", buildHtml(`${filler}<h2>Alpha</h2>${para}`, "Doc",
  { ...base, showCover: true, showToc: true, headerLeft: "[{section}]" }, A, vars));
write("z4", buildHtml(`<h1>Un</h1>${filler}<h2>Sous</h2>${para}`, "Doc",
  { ...base, showCover: true, showToc: true, sectionLevel: "h1", headerLeft: "[{section}]" }, A, vars));

// z5: zones in a merge. {title} is the dossier's, {section} the note title
// (the merged section titles are h2), one page number only.
write("z5", buildMergedHtml(
  [{ title: "Note A", bodyHtml: `<p>TEXTE-A</p>${filler}` }, { title: "Note B", bodyHtml: `<p>TEXTE-B</p>${para}` }],
  "Dossier", { ...base, showCover: true, showToc: true, headerLeft: "{title} · {section}", footerRight: "{page} / {pages}" }, A,
  makeDocVars("Dossier", "Dossier", {}))); // as batch.ts builds them

// tr: a diagram taller than the text box, as fitMermaidDiagrams() would have
// left it had it measured the wrong page. paged.js cannot place it, drops it
// and everything after, and still reports the end: the guard must say so.
write("tr", buildHtml(`<p>AVANT</p><h3>Chaine</h3><p><strong>Suivi.</strong></p><div class="mermaid"><svg xmlns="http://www.w3.org/2000/svg" width="200" height="1200" viewBox="0 0 200 1200" style="max-width:100%;height:auto"><g><text x="20" y="100">un</text></g><g><text x="20" y="600">deux</text></g><g><text x="20" y="1100">trois</text></g></svg></div><p>APRES-MARK</p>`, "T", base, A, vars));

// td: a document ending in a closed <details>. Its content has no layout box:
// the truncation guard must not take it for lost.
write("td", buildHtml(`<p>AVANT</p><details><summary>Plus</summary><p>CACHE</p></details>`, "T", base, A, vars));

// c1 to c5: cover templates. Band and minimal are a page of their own (named
// page "cover"), the running elements inside it so that no default page opens
// before it. c1: band, TOC, zones. c2: minimal, Letter landscape, a cover
// image, h1 breaks right after the cover (t3's shape). c3: band, h2 breaks
// (t2's shape). c4: band overflowing (long title, long grid): one page still,
// footer kept. c5: band in a merge.
{
  const bits = {
    ...base, showCover: true, showToc: false, coverEyebrow: "Opération", coverHeader: "République\nDirection",
    coverFooter: "FOOT-MARK", classificationText: "Secret", headerLeft: "RUN-HEAD", footerRight: "{page} / {pages}",
    headerRule: true, footerRule: true, subtitle: "Sous-titre", coverBackground: "#f4eadd",
  };
  const info = [{ label: "Commanditaire", value: "DGA" }, { label: "Date", value: "14 septembre" }];
  const image = "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#9ab"/></svg>').toString("base64");
  write("c1", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${filler}<h2>Beta</h2>${para}`, "Doc", { ...bits, coverTemplate: "band", showToc: true, watermarkText: "BROUILLON" }, A, vars, info));
  write("c2", buildHtml(`<h1>Doc</h1><h1>Partie 1</h1>${para}<h1>Partie 2</h1>${para}`, "Doc",
    { ...bits, coverTemplate: "minimal", pageSize: "Letter", orientation: "landscape", pageBreakBeforeH1: true }, { ...A, coverImageDataUri: image }, vars, info));
  write("c3", buildHtml(`<h1>Doc</h1><h2>Alpha</h2>${para}<h2>Beta</h2>${para}`, "Doc", { ...bits, coverTemplate: "band", pageBreakBeforeH2: true }, A, vars, info));
  const many = Array.from({ length: 30 }, (_, i) => ({ label: `Champ ${i}`, value: "valeur ".repeat(12) }));
  write("c4", buildHtml(`<h2>Alpha</h2>${para}`, "Doc " + "très long titre ".repeat(20), { ...bits, coverTemplate: "band" }, A, vars, many));
  write("c5", buildMergedHtml([{ title: "Note A", bodyHtml: `<p>TEXTE-A</p>${para}` }, { title: "Note B", bodyHtml: `<p>TEXTE-B</p>${para}` }],
    "Dossier", { ...bits, coverTemplate: "band", showToc: true }, A, makeDocVars("Dossier", "Dossier", {})));
}

// nopaged: paged.js missing (temporary folder emptied between writing the
// document and loading it). The page must report it at once, not hang until
// the in-page fallback.
write("nopaged", buildHtml("<p>x</p>", "T", base, { ...A, pagedJsUrl: pathToFileURL(`${dir}/missing/paged.polyfill.js`).href }, vars));

// v1, v2: component variants (1.5), every one away from its default, each
// component long enough to be cut by a page. The numbered list is long, so
// that items are split across pages and a list continues on the next page;
// a list starting at 5, one nested inside an item, footnotes and the table of
// contents must keep their own markers. data-probe: computed styles.
{
  const words = (n: number) => "mot ".repeat(n).trim();
  const items = Array.from({ length: 30 }, (_, i) => `<li${i === 0 ? ' data-probe="ol-li"' : ""}>ITEM-${i + 1} ${words(20 + (i % 4) * 45)}${i === 2 ? `<ol><li data-probe="nested-li">Imbriqué</li></ol>` : ""}</li>`).join("");
  const rows = Array.from({ length: 40 }, (_, i) => `<tr><td${i === 1 ? ' data-probe="td-even"' : ""}>Ligne ${i + 1}</td><td>${words(8)}</td></tr>`).join("");
  const body = `
<h2>Listes</h2>${para}
<ol data-probe="ol">${items}</ol>
<ol start="5"><li>START-5 ${words(5)}</li><li>START-6 ${words(5)}</li></ol>
<ul class="contains-task-list"><li data-probe="ul-li">Puce<ul><li>Sous-puce</li></ul></li><li>Puce deux</li><li data-task="" class="task-list-item" data-probe="task-li"><input type="checkbox" class="task-list-item-checkbox" data-probe="utask-box">Tâche</li></ul>
<h2>Tableau</h2>
<table><thead><tr><th data-probe="th">Colonne</th><th>Texte</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Citation et callouts</h2>
<blockquote data-probe="quote"><p>${words(60)}</p></blockquote>
<div data-callout="note" class="callout" data-probe="callout"><div class="callout-title" data-probe="callout-title"><div class="callout-icon"></div><div class="callout-title-inner">Note</div></div><div class="callout-content"><p>${words(40)}</p></div></div>
<div data-callout="osint" class="callout" style="--callout-color: 120, 40, 200;" data-probe="callout-custom"><div class="callout-title"><div class="callout-icon"></div><div class="callout-title-inner">Perso</div></div><div class="callout-content"><p>${words(10)}</p></div></div>
<pre data-probe="pre"><code>${Array.from({ length: 50 }, (_, i) => `ligne ${i + 1}`).join("\n")}</code></pre>
<hr data-probe="hr">
<p>Note<sup class="footnote-ref"><a href="#fn-1">[1]</a></sup>.</p>
<section class="footnotes"><hr><ol><li id="fn-1" data-probe="fn-li"><p>Pied.</p></li></ol></section>
<p>END-MARKER</p>
<ol class="contains-task-list"><li data-task="" class="task-list-item" dir="auto" data-probe="otask-li"><input type="checkbox" class="task-list-item-checkbox" data-probe="otask-box">Tâche numérotée</li><li data-task="x" class="task-list-item is-checked" dir="auto"><input type="checkbox" class="task-list-item-checkbox" checked="">Faite</li></ol>`;
  write("v1", buildHtml(body, "Variantes", {
    ...base, showToc: true, listNumberStyle: "big", bulletStyle: "dash", tableStyle: "lined", tableHeader: "rule",
    tableHeaderCase: "uppercase", quoteStyle: "bar", calloutStyle: "flat", codeStyle: "light", ruleStyle: "dots",
    primaryColor: "#0c3b5c", accentColor: "#c45c26", surfaceColor: "#eeeeee",
  }, A, vars));
  write("v2", buildHtml(body, "Variantes", {
    ...base, showToc: true, listNumberStyle: "circled", bulletStyle: "square", tableStyle: "boxed", quoteStyle: "plain",
    calloutStyle: "bordered", ruleStyle: "line", primaryColor: "#0c3b5c", accentColor: "#c45c26", ruleColor: "#bbbbbb",
  }, A, vars));
}

// k1, k2: table of contents (1.5). k1: dot leaders, numbered, a title long
// enough to wrap, headings spread over several pages. k2: a merge down to
// the notes only (tocDepth h2), leaders: the notes' headings keep their ids.
{
  const long = "Un titre de section assez long pour passer sur deux lignes dans le sommaire, avec des mots en plus";
  write("k1", buildHtml(`<h2>Alpha</h2>${filler}<h3>Alpha un</h3>${para}<h2>${long}</h2>${filler}<h3>Long un</h3>${para}<h2>Gamma</h2>${para}`, "Doc",
    { ...base, showToc: true, numberHeadings: true, tocStyle: "leaders", tocTitle: "Sommaire" }, A, vars));
  write("k2", buildMergedHtml(
    [{ title: "Note A", bodyHtml: `<h2>Sous A</h2>${filler}` }, { title: "Note B", bodyHtml: `<h2>Sous B</h2>${para}` }],
    "Dossier", { ...base, showToc: true, numberHeadings: true, tocStyle: "leaders", tocDepth: "h2" }, A, makeDocVars("Dossier", "Dossier", {})));
}

// ks: a heading above a diagram that does not fit under it goes with it (1.5).
// Obsidian styles a diagram in line (its font), and paged.js 0.4.3 took any
// element styled in line for a hidden one: the heading's break-after: avoid
// skipped the diagram and the heading stayed alone at the page bottom. One
// try per merged note, a spacer growing by 5 mm (see cap).
{
  const tries = Array.from({ length: 16 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<p>KS-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((130 + 5 * i) * 3.7795)}"></svg></div>`
      + `<h2>Schéma ${i + 1}</h2><div class="mermaid" style="--font-mermaid: Georgia;"><svg xmlns="http://www.w3.org/2000/svg" width="400" height="227" viewBox="0 0 400 227"><rect width="400" height="227" fill="#ececff"/><text x="20" y="40">DIAGRAM-${i + 1}</text></svg></div>` }));
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  write("ks", buildMergedHtml(tries, "Schémas", base, A, makeDocVars("Schémas", "Schémas", {})));
}

// cap: image captions (1.5). A caption never starts a page without its
// image. One image gives a file name, one a size: no caption.
{
  const img = (alt: string) => "data:image/svg+xml;base64," + Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220"><rect width="400" height="220" fill="#9ab"/><text x="20" y="40">${alt}</text></svg>`).toString("base64");
  const fig = (n: number) => `<p><span class="internal-embed media-embed image-embed is-loaded" src="i${n}.png" alt="CAP-${n} légende"><img alt="CAP-${n} légende" width="200" src="${img(`IMG-${n}`)}"></span></p>`;
  // One try per page, each a note of a merge (a merged note starts a page,
  // by a stylesheet break: a break marker at a full page bottom would leave
  // a blank page). A spacer growing by 1 mm, so that in some try the image
  // ends right at the page bottom with no room left for its caption. An SVG:
  // paged.js lays out an empty div with an inline height as nothing.
  const tries = Array.from({ length: 16 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<p>ESSAI-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((164 + i) * 3.7795)}"></svg></div>${fig(i + 1)}` }));
  tries.push({ title: "Fin", bodyHtml: `<p><span class="internal-embed image-embed" src="x.png" alt="x.png"><img alt="x.png" src="${img("X")}"></span></p><p><img alt="300" src="${img("Y")}"></p><p>END-MARKER</p>` });
  write("cap", buildMergedHtml(tries, "Légendes", { ...base, imageCaptions: "below" }, A, makeDocVars("Légendes", "Légendes", {})));
}

// th: a table header never alone at a page bottom (1.4 left it there, rows on
// the next page), nor a heading right before it with the header (odd tries).
// Built like cap: a spacer growing by 1 mm per merged note.
{
  const table = (n: number) => `<table><thead><tr><th>HEAD-${n}</th><th>Valeur</th></tr></thead><tbody>${
    Array.from({ length: 4 }, (_, i) => `<tr><td>ROW-${n}-${i + 1}</td><td>x</td></tr>`).join("")}</tbody></table>`;
  const tries = Array.from({ length: 24 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<p>ESSAI-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((180 + i) * 3.7795)}"></svg></div>${i % 2 ? `<h4>TITRE-${i + 1}</h4>` : ""}${table(i + 1)}` }));
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  write("th", buildMergedHtml(tries, "Tableaux", base, A, makeDocVars("Tableaux", "Tableaux", {})));
}

// rh: a table's header repeated on each page it continues on (1.5). The
// header's height must count when the page is filled: rows of a fixed height,
// growing by 1 mm per merged note, so that on some page the room left under
// the last row is less than a header (a header added after the layout pushes
// that row off the page). Then rows that fit a page alone, not under a header:
// - Haute, Tête: a drawing nearly as tall as the text box, which cannot break.
//   In the middle of a table, that page goes without the repeated header; as
//   the first row, the table's header waits for the next page (until 2.1 it
//   was left alone at a page bottom, the row off the sheet).
// - Mixte, Mixte tête: a shorter drawing, then lines of text. The row breaks
//   under the header, between its lines (until 2.1 it took a page without the
//   header, and the first one left the header alone as above).
{
  const svg = (mm: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round(mm * 3.7795)}"></svg>`;
  const table = (n: number, cells: (number | string)[]) => `<table><thead><tr><th>HEAD-${n}</th><th>Valeur</th></tr></thead><tbody>${
    cells.map((c, i) => `<tr><td>R-${n}-${i + 1}</td><td>${typeof c === "number" ? svg(c) : c}</td></tr>`).join("")}</tbody></table>`;
  const tries = Array.from({ length: 12 }, (_, i) => ({ title: `Essai ${i + 1}`, bodyHtml: table(i + 1, Array<number>(Math.ceil(600 / (20 + i))).fill(20 + i)) }));
  tries.push({ title: "Haute", bodyHtml: `<p>HAUTE</p>${table(13, [20, 236, 20])}` });
  tries.push({ title: "Tête", bodyHtml: `<p>TETE</p>${table(14, [236, 20])}` });
  const mixed = (n: number) => `${svg(200)}<br>${Array.from({ length: 8 }, (_, i) => `LIGNE-${n}-${i + 1}`).join("<br>")}`;
  tries.push({ title: "Mixte", bodyHtml: `<p>MIXTE</p>${table(15, [20, mixed(15), 20])}` });
  tries.push({ title: "Mixte tête", bodyHtml: `<p>MIXTE-TETE</p>${table(16, [mixed(16), 20])}` });
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  write("rh", buildMergedHtml(tries, "En-têtes", base, A, makeDocVars("En-têtes", "En-têtes", {})));
}

// tf: table widths (1.5). Each merged note starts a page.
// - Large: eight columns and a long URL, wider than the page; the last
//   column's markers were clipped from the PDF.
// - Colonnes: a long table whose first rows are long in column A and last
//   rows in column B: widths set by the rows of each page change from page to
//   page, and grow the rows left on a page once paged.js takes the overflow
//   away (seen on a real report: its first row then ran off the page).
// - Haute: a row taller than a page, two long cells of numbered words, every
//   one of which must reach the PDF.
{
  const nums = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${String(i + 1).padStart(3, "0")}`).join(" ");
  const large = `<table><thead><tr>${["Identifiant", "Catégories", "Dépendance", "Énoncé", "Drapeau", "Points", "Solution", "Référence"].map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
    Array.from({ length: 6 }, (_, i) => `<tr><td>${i + 1}</td><td>Identification</td><td>Messages</td><td>Retrouver le pseudonyme du suspect</td><td>Robinson</td><td>50</td><td>chercher le pseudo sur <a href="https://exemple.org/">https://exemple.org/un/chemin/assez/long/pour/sortir/de/la/page/${i + 1}</a></td><td>WIDE-${i + 1}</td></tr>`).join("")}</tbody></table>`;
  const phrase = "une phrase assez longue pour occuper la colonne sur plusieurs lignes";
  const colonnes = `<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody>${
    Array.from({ length: 60 }, (_, i) => i < 30 ? `<tr><td>COL-${i + 1} ${phrase}</td><td>court</td></tr>` : `<tr><td>COL-${i + 1}</td><td>${phrase} ${phrase}</td></tr>`).join("")}</tbody></table>`;
  const haute = `<table><thead><tr><th>N</th><th>Premier</th><th>Second</th><th>Fin</th></tr></thead><tbody><tr><td>H</td><td>${nums("B", 700)}</td><td>${nums("C", 700)}</td><td>DFIN</td></tr><tr><td>2</td><td>APRES-HAUTE</td><td>x</td><td>x</td></tr></tbody></table>`;
  // Haute 2: a row before the tall one (the reflow after the overflow is
  // removed stops at a table's first row only), and later cells of inline
  // runs and lines, cut by hand then by paged.js. Inline elements side by
  // side, a lone space between them: paged.js 0.4.3 dropped it on the page it
  // resumes a block on (RhinoSpace, fixture ws).
  const runs = (p: string, n: number) => Array.from({ length: n / 10 }, (_, k) => {
    const w = Array.from({ length: 10 }, (_, i) => `${p}${String(k * 10 + i + 1).padStart(3, "0")}`);
    return `${w[0]} <strong>${w[1]} ${w[2]}</strong> <em>${w[3]}</em> <a href="https://exemple.org/${k}">${w[4]} ${w[5]}</a> <em>${w[6]}</em> <code>${w[7]} ${w[8]}</code> <strong>${w[9]}</strong>${k % 3 === 2 ? "<br>" : " "}`;
  }).join("");
  const haute2 = `<table><thead><tr><th>N</th><th>Premier</th><th>Second</th><th>Fin</th></tr></thead><tbody><tr><td>1</td><td>AVANT-HAUTE</td><td>x</td><td>x</td></tr><tr><td>H2</td><td>${nums("E", 700)}</td><td>${runs("F", 700)}</td><td>${runs("G", 400)}</td></tr><tr><td>3</td><td>APRES-HAUTE-2</td><td>x</td><td>x</td></tr></tbody></table>`;
  // An image in a cell, without a width attribute: the copy is measured
  // before paged.js waits for images, its size must still count. A table in a
  // closed <details> has no box to measure.
  const pic = "data:image/svg+xml;base64," + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60"><rect width="240" height="60" fill="#9ab"/></svg>`).toString("base64");
  const image = `<table><thead><tr><th>Image</th><th>Texte</th></tr></thead><tbody><tr><td><img data-probe="tf-img" alt="IMG-TF" src="${pic}"></td><td>${phrase} ${phrase} ${phrase}</td></tr></tbody></table>`
    + `<details><summary>Plié</summary><table><thead><tr><th>A</th></tr></thead><tbody><tr><td>PLIE</td></tr></tbody></table></details><p>APRES-PLIE</p>`;
  // tl: the same row under lined tables, each cell with a bottom border
  // that paged.js keeps on a split cell. A hand cut ending within a pixel of
  // the page bottom let the border push the row past it: Chromium broke the
  // row again and sent its last lines off the sheet (seen in Obsidian). A
  // spacer growing by 1 mm per merged note moves the lines over the bottom.
  write("tl", buildMergedHtml([...Array.from({ length: 10 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((20 + i) * 3.7795)}"></svg></div>`
      + `<table><thead><tr><th>N</th><th>Premier</th><th>Second</th></tr></thead><tbody><tr><td>T${i + 1}</td><td>${nums(`E${i + 1}x`, 400)}</td><td>${runs(`F${i + 1}x`, 400)}</td></tr></tbody></table>` })),
    { title: "Fin", bodyHtml: "<p>END-MARKER</p>" }], "Filets", { ...base, tableStyle: "lined" }, A, makeDocVars("Filets", "Filets", {})));
  write("tf", buildMergedHtml([
    { title: "Image", bodyHtml: image },
    { title: "Large", bodyHtml: large },
    { title: "Colonnes", bodyHtml: colonnes },
    { title: "Haute", bodyHtml: haute },
    { title: "Haute 2", bodyHtml: haute2 },
    { title: "Fin", bodyHtml: "<p>END-MARKER</p>" },
  ], "Largeurs", base, A, makeDocVars("Largeurs", "Largeurs", {})));
}

// tc: a cell cut by a page, then checked again (1.5). Once paged.js has taken
// the overflow away, the cell ends on the page with its bottom padding, which
// can push its last line into the next CSS column, off the sheet (seen on a
// real report). A row taller than a page, paragraphs of numbered words; a
// spacer growing by 1 mm per merged note moves the cut over the lines.
{
  const cell = (t: number) => Array.from({ length: 20 }, (_, p) =>
    Array.from({ length: 30 }, (_, w) => `t${t}x${String(p * 30 + w + 1).padStart(3, "0")}`).join(" ")).join("<br><br>");
  const tries = Array.from({ length: 16 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((40 + i) * 3.7795)}"></svg></div><table><thead><tr><th>N</th><th>Texte</th><th>Fin</th></tr></thead><tbody><tr><td>${i + 1}</td><td>${cell(i + 1)}</td><td>fin</td></tr></tbody></table>` }));
  // The same in a code block: cut after the indentation of a line, its copy
  // on the page ends on a line of blanks. Indented lines, numbered.
  const code = (t: number) => `<pre><code>{\n${Array.from({ length: 90 }, (_, l) => `    "k": "q${t}l${String(l + 1).padStart(3, "0")}",`).join("\n")}\n}</code></pre>`;
  for (let i = 0; i < 16; i++) tries.push({ title: `Code ${i + 1}`,
    bodyHtml: `<div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((140 + i) * 3.7795)}"></svg></div>${code(i + 1)}` });
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  write("tc", buildMergedHtml(tries, "Cellules", base, A, makeDocVars("Cellules", "Cellules", {})));
}

// ws: blanks between inline elements (2.1). paged.js 0.4.3 clones an inline
// element whole, then goes on at the next node that is not blank (nodeAfter):
// a lone space between two inline elements was lost wherever paged.js walks
// the children of a block, on the page a paragraph or a cell resumes on, and
// in a div holding inline elements. In a highlighted code block cut by a page,
// the spaces, line breaks and indents between its tokens. A paragraph over
// pages, a code block of tokens as Obsidian marks them up, a div; each try
// moves them by 30 mm.
{
  const num = (n: number) => String(n).padStart(3, "0");
  const para = Array.from({ length: 150 }, (_, k) => [`<strong>s${num(4 * k + 1)}</strong>`, `<em>s${num(4 * k + 2)}</em>`, `<code>s${num(4 * k + 3)}</code>`, `<a href="https://exemple.org/">s${num(4 * k + 4)}</a>`].join(" ")).join(" ");
  const code = `<pre class="language-js"><code class="language-js is-loaded">${Array.from({ length: 120 }, (_, l) =>
    `${l % 2 ? "  " : ""}<span class="token keyword">const</span> <span class="token constant">c${num(l + 1)}</span> <span class="token operator">=</span> <span class="token number">${l + 1}</span><span class="token punctuation">;</span>`).join("\n")}</code></pre>`;
  const div = `<div>${Array.from({ length: 50 }, (_, k) => `<strong>d${num(2 * k + 1)}</strong> <em>d${num(2 * k + 2)}</em>`).join(" ")}</div>`;
  write("ws", buildMergedHtml([...Array.from({ length: 3 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((60 + 30 * i) * 3.7795)}"></svg></div><p>${para}</p>${code}${div}` })),
    { title: "Fin", bodyHtml: "<p>END-MARKER</p>" }], "Blancs", base, A, makeDocVars("Blancs", "Blancs", {})));
}

// fn, fn2: footnotes at the bottom of the page (2.1), in the markup of
// Obsidian 1.15 (tests/footnotes/obsidian-1.15.html). fn: a call in a
// paragraph after a spacer growing by 1 mm per merged note, so that the call
// sweeps the bottom lines of a page; long notes of two paragraphs and a list,
// which the foot of a page cuts; a call in a table cell to a long note (the
// table's widths are measured on a copy, where the note stays in the text).
// The last paragraph ends on a call. Every word of every note is read in the PDF.
const fnCall = (id: string, n: number, k = "") =>
  `<sup class="footnote-ref" data-footnote-id="fnref-${n}${k}-${id}" id="fnref-${n}${k}-${id}"><a class="footnote-link" href="#fn-${n}-${id}" data-footref="${n}" target="_blank" rel="noopener nofollow">[${n}${k}]</a></sup>`;
const fnList = (id: string, notes: string[]) => `<section class="footnotes"><hr><ol>${notes.map((t, i) =>
  `<li data-footnote-id="fn-${i + 1}-${id}" id="fn-${i + 1}-${id}" dir="auto">${t.replace(/<\/p>$/, `<a class="footnote-backref footnote-link" href="#fnref-${i + 1}-${id}" target="_blank" rel="noopener nofollow">↩︎</a></p>`)}</li>`).join("")}</ol></section>`;
const fnWords = (p: string, n: number) => Array.from({ length: n }, (_, w) => `${p}w${String(w + 1).padStart(2, "0")}`).join(" ");
{
  const tries = Array.from({ length: 24 }, (_, i) => {
    const id = `t${i + 1}`;
    return { title: `Essai ${i + 1}`, bodyHtml: `<p>ESSAI-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((150 + i) * 3.7795)}"></svg></div>`
      + `<p>${sentence.repeat(4)}APPEL-${i + 1}${fnCall(id, 1)} ${sentence.repeat(2)}</p>${fnList(id, [`<p>FN-${i + 1} ${fnWords(`f${i + 1}`, 12)}</p>`])}` };
  });
  // Two paragraphs and a list; then a note taller than a page.
  tries.push({ title: "Longue", bodyHtml: `<p>${sentence.repeat(30)}APPEL-L${fnCall("lg", 1)} ${sentence.repeat(2)}</p>`
    + fnList("lg", [`<p>FN-L ${fnWords("fl", 40)}</p><p>${fnWords("gl", 30)}</p><ul><li>${fnWords("hl", 8)}</li><li>${fnWords("kl", 8)}</li></ul>`]) });
  const giant = Array.from({ length: 12 }, (_, p) => `<p>${Array.from({ length: 100 }, (_, w) => `fg${String(p * 100 + w + 1).padStart(4, "0")}`).join(" ")}</p>`).join("");
  tries.push({ title: "Géante", bodyHtml: `<p>${sentence.repeat(8)}APPEL-G${fnCall("gt", 1)} ${sentence.repeat(8)}</p><p>APRES-GEANTE</p>${fnList("gt", [giant])}` });
  const long = `<p>FN-T ${fnWords("ft", 50)}</p><p>${fnWords("gt", 40)}</p>`;
  tries.push({ title: "Tableau", bodyHtml: `<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td data-probe="fn-td">A${fnCall("tab", 1)}</td><td>${sentence.repeat(3)}</td></tr>${
    Array.from({ length: 6 }, (_, r) => `<tr><td>R${r}</td><td>${sentence.repeat(2)}</td></tr>`).join("")}</tbody></table>${fnList("tab", [long])}` });
  // A call in the header of a table that runs over pages: the note once,
  // the header repeated without it.
  tries.push({ title: "En-tête", bodyHtml: `<table><thead><tr><th>COLH${fnCall("th", 1)}</th><th>B</th></tr></thead><tbody>${
    Array.from({ length: 70 }, (_, r) => `<tr><td>H${r}</td><td>${sentence}</td></tr>`).join("")}</tbody></table>${fnList("th", ["<p>FN-TH note d'en-tête.</p>"])}` });
  tries.push({ title: "Fin", bodyHtml: `<p>END-MARKER${fnCall("fin", 1)}</p>${fnList("fin", ["<p>FN-FIN dernière note.</p>"])}` });
  write("fn", buildMergedHtml(tries, "Notes", { ...base, footnotes: "page" }, A, makeDocVars("Notes", "Notes", {})));
}
// ws2: as ws, with notes at the foot of the page. paged.js moves a note to
// the foot as it is laid out (its call stays in the text): the blanks after
// it go after the call. A word before each call (pdftotext glues its number
// to the word); each try moves the paragraph by 30 mm.
{
  const num = (n: number) => String(n).padStart(3, "0");
  const tries = Array.from({ length: 3 }, (_, i) => {
    const id = `w${i + 1}`;
    const para = Array.from({ length: 80 }, (_, k) => `<strong>n${num(3 * k + 1)}</strong> appel${fnCall(id, k + 1)} <em>n${num(3 * k + 2)}</em> <code>n${num(3 * k + 3)}</code>`).join(" ");
    return { title: `Essai ${i + 1}`, bodyHtml: `<div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((60 + 30 * i) * 3.7795)}"></svg></div><p>${para}</p>`
      + fnList(id, Array.from({ length: 80 }, (_, k) => `<p>NWS${num(k + 1)}</p>`)) };
  });
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  write("ws2", buildMergedHtml(tries, "Blancs et notes", { ...base, footnotes: "page" }, A, makeDocVars("Blancs et notes", "Blancs et notes", {})));
}
// rf: the reflow after the overflow is taken away (RhinoTableHeader). A
// row left on the page may grow once the rows after it are gone: here the
// theme's sheet adds a block to the last row of a table body, which the
// page's last row becomes. It goes to the next page (try 1 only: paged.js
// most often checks the page before the next row is laid out). A cell over
// two columns: no fixed widths, the case the reflow is kept for. A spacer
// growing by 1 mm per merged note moves the page bottom over a row.
// Not reached: dropNotes. The moved row's note was never placed, since
// paged.js places a note only if its call shows, and that row did not show
// when laid out either. Sweeps of note lengths, row heights and spacers
// (2.1) never put one there.
// Haute: a row taller than a page whose third cell calls two notes. Cells
// after the cut are cut by hand (RhinoTallRow), except one with a call: on a
// copy laid out by hand, paged.js would not place its note. It goes whole to
// the next page, its notes with it.
const rfWords = (p: string, n: number, calls: Record<number, string> = {}) =>
  Array.from({ length: n }, (_, i) => `${p}${String(i + 1).padStart(3, "0")}${calls[i + 1] ? ` appel${calls[i + 1]}` : ""}`).join(" ");
{
  const tries = Array.from({ length: 20 }, (_, i) => {
    const id = `r${i + 1}`;
    const rows = Array.from({ length: 8 }, (_, r) => `<tr><td>RF-${i + 1}-${r + 1} ligne${fnCall(id, r + 1)}</td><td>${sentence.repeat(2)}</td></tr>`).join("");
    return { title: `Essai ${i + 1}`, bodyHtml: `<p>RF-ESSAI-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((110 + i) * 3.7795)}"></svg></div>`
      + `<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td colspan="2">FUSION-${i + 1}</td></tr>${rows}</tbody></table>`
      + fnList(id, Array.from({ length: 8 }, (_, r) => `<p>NRF-${i + 1}-${r + 1} note.</p>`)) };
  });
  tries.push({ title: "Haute", bodyHtml: `<table><thead><tr><th>N</th><th>Premier</th><th>Notes</th><th>Fin</th></tr></thead><tbody><tr><td>H</td><td>${rfWords("P", 500)}</td><td>${
    rfWords("Q", 300, { 20: fnCall("haute", 1), 250: fnCall("haute", 2) })}</td><td>${rfWords("S", 400)}</td></tr><tr><td>2</td><td>APRES-HAUTE</td><td>x</td><td>x</td></tr></tbody></table>`
    + fnList("haute", ["<p>NOTE-HAUTE-1 première.</p>", "<p>NOTE-HAUTE-2 seconde.</p>"]) });
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  const customCss = "tbody > tr:last-child > td::after { content: \"\"; display: block; height: 8mm; }";
  write("rf", buildMergedHtml(tries, "Reflux", { ...base, footnotes: "page", customCss }, A, makeDocVars("Reflux", "Reflux", {})));
}
// fn2: a heading with a call (contents, bookmarks and {section} without the
// note), a note called twice, a note in line, URL footnotes on the same
// counter, the document ending on a call.
{
  const id = "d2";
  const body = `<h2 data-heading="Contexte" data-probe="fn-h2">Contexte${fnCall(id, 1)}</h2>`
    + `<p>Un appel${fnCall(id, 2)} puis un <a rel="noopener nofollow" class="external-link" href="https://example.org/source" target="_blank">lien</a> et le même appel${fnCall(id, 2, "-1")}.</p>`
    + `<p>Une note en ligne${fnCall(id, 3)}.</p><h2 data-heading="Suite">Suite</h2><p>${sentence.repeat(6)}</p>`
    + `<p>Fin du document END-MARKER${fnCall(id, 4)}</p>`
    + fnList(id, ["<p>NOTE-TITRE sur le titre.</p>", "<p>NOTE-DEUX appelée deux fois.</p>",
      "NOTE-LIGNE avec <strong>gras</strong> et un <a href=\"https://example.org/dans-la-note\" class=\"external-link\" rel=\"noopener nofollow\" target=\"_blank\">lien</a>.", "<p>NOTE-FIN.</p>"]);
  write("fn2", buildHtml(body, "Notes 2", { ...base, footnotes: "page", urlDisplay: "footnote", showToc: true, headerLeft: "{section}", sectionLevel: "h2" },
    A, makeDocVars("Notes 2", "Notes 2", {})));
  // fe: the same, the notes listed at the end (2.1: labels drawn by the
  // sheet, out of the heading's text; no return arrow).
  write("fe", buildHtml(body, "Notes 2", { ...base, showToc: true, headerLeft: "{section}", sectionLevel: "h2" }, A, makeDocVars("Notes 2", "Notes 2", {})));
}

// fu: a document ending on a web address sent to a footnote. The truncation
// guard checks the last element of the text; the note, moved by paged.js to
// the foot of the page, is not that element (2.1).
write("fu", buildHtml(`<p>${sentence.repeat(3)}</p><p>END-MARKER <a rel="noopener nofollow" class="external-link" href="https://example.org/fin" target="_blank">lien</a></p>`,
  "Fin", { ...base, urlDisplay: "footnote" }, A, makeDocVars("Fin", "Fin", {})));

// hy: language and hyphenation (1.5). French running text, hyphenated by the
// French rules; one merged note in English, one with hyphenation off. Built
// like cap, a spacer growing by 1 mm per note, so that some page ends in the
// middle of a hyphenated word, some of them after an accented letter. Headings,
// code, links, table headers and the header zones stay whole (probes).
{
  const sentence = "Le développement extraordinairement déséquilibré des établissements préférés réévalue indépendamment la responsabilité caractéristique.".split(" ");
  // Turned by one word per try, so that other words end a page.
  const turned = (n: number) => "<p>" + Array.from({ length: 8 * sentence.length }, (_, i) => sentence[(i + n) % sentence.length]).join(" ") + "</p>";
  const fr = turned(0);
  const en = "<p>" + "The internationalization of extraordinarily unbalanced establishments independently reevaluates characteristic responsibilities. ".repeat(8) + "</p>";
  const probes = `<h2 data-probe="hy-h2">Caractéristiquement</h2><p data-probe="hy-p">x</p><pre data-probe="hy-pre"><code>x</code></pre><p><a data-probe="hy-a" href="https://example.org">lien</a></p>`;
  const tries: MergedSection[] = Array.from({ length: 14 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<p>HY-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((170 + i) * 3.7795)}"></svg></div>${turned(i)}` }));
  tries.unshift({ title: "Sondes", bodyHtml: probes });
  // A page cut between two accented letters of a hyphenated paragraph: paged.js
  // only adds its hyphen after an ASCII letter. No dictionary word does it
  // reliably here, so a run of letters wrapped anywhere.
  tries.push({ title: "Accents", bodyHtml: `<p data-probe="hy-run" style="overflow-wrap: anywhere">${"é".repeat(9000)}</p>` });
  tries.push({ title: "English", bodyHtml: en.replace("<p>", '<p data-probe="hy-en">'), language: "en" });
  tries.push({ title: "Sans césure", bodyHtml: fr.replace("<p>", '<p data-probe="hy-off">'), hyphenation: "off" });
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  write("hy", buildMergedHtml(tries, "Césure", { ...base, language: "fr", hyphenation: "auto", headerLeft: "Caractéristiquement extraordinaire {section}" }, A,
    makeDocVars("Césure", "Césure", {})));
}

// b-<id>: every built-in theme on the specimen, as shipped, for the common
// checks and the specimen's completeness.
for (const t of BUILTIN_THEMES) {
  write(`b-${t.id}`, buildHtml(specimen(`b-${t.id}`), "Rapport spécimen", t, loudAssets, loudVars,
    [{ label: "Author", value: "Analyste" }, { label: "Date", value: "2026-12-07" }]));
}


// bk: content blocks (1.6), each cut by a page. Callouts shaped like
// Obsidian's (tests/blocks/obsidian-1.15.html), rebuilt by blocks.ts. One
// merged note per try, a spacer growing by 7 mm per round, so that each block
// meets the page bottom at several heights. Every word is tagged, read back
// from the PDF: a cell clipped off the page stays in the DOM. Then a card, a
// kv row and a severity row taller than a page. The table variants are on
// (boxed, rule header): none of the data table's dress reaches a block.
{
  const co = (type: string, meta: string, title: string, inner: string) =>
    `<div class="callout" data-callout="${type}" data-callout-fold="" data-callout-metadata="${meta}"><div class="callout-title" dir="auto"><div class="callout-icon"></div><div class="callout-title-inner">${title}</div></div><div class="callout-content">${inner}</div></div>`;
  const words = (n: number, tag: string) => Array.from({ length: n }, (_, w) => `${tag}w${String(w + 1).padStart(3, "0")}`).join(" ");
  const ul = (items: string[]) => `<ul>${items.map((t) => `<li dir="auto">${t}</li>`).join("")}</ul>`;
  const shapes: ((i: number) => string)[] = [
    (i) => co("kv", "", `GROUPE-${i} <em>0–72 h</em>`, ul(Array.from({ length: 8 }, (_, r) => `<strong>Libellé ${r + 1}</strong> : ${words(12, `b${i}r${r + 1}`)}`))),
    (i) => co("kv", "3", "Codes", ul(Array.from({ length: 16 }, (_, c) => `<code>C${c + 1}</code> ${words(4, `b${i}x${c + 1}`)}`))),
    (i) => co("cards", "3", "Cards", ul(["E", "P", "H"].map((m, c) => `<strong>${m}</strong> <em>Label</em> ${words(c === 0 ? 40 : 20, `b${i}c${c + 1}`)}`))),
    (i) => Array.from({ length: 3 }, (_, r) => co("severity", ["critique", "élevée", "moderate"][r], `0${r + 1}`, `<p dir="auto"><strong>Titre.</strong> ${words(40, `b${i}s${r + 1}`)}</p>`)).join(""),
    (i) => co("cols", "2", "Colonnes", ul([`<strong>Élevé</strong> : ${words(60, `b${i}k1`)}`, `<strong>Moyen</strong> : ${words(60, `b${i}k2`)}`])),
    (i) => co("lead", "", "Lead", `<p dir="auto"><strong>Accroche.</strong> ${words(150, `b${i}l`)}</p>`),
    (i) => co("memo", "", "Memo", `<p dir="auto">${words(150, `b${i}m`)}</p>`),
  ];
  const tries = Array.from({ length: 35 }, (_, i) => ({ title: `Essai ${i + 1}`,
    bodyHtml: `<p>ESSAI-${i + 1}</p><div><svg xmlns="http://www.w3.org/2000/svg" width="10" height="${Math.round((176 + Math.floor(i / 7) * 7) * 3.7795)}"></svg></div>${shapes[i % 7](i + 1)}` }));
  tries.push({ title: "Géants", bodyHtml: `<p>GEANTS</p>${co("cards", "3", "Cards", ul([`<strong>G</strong> <em>Géante</em> ${words(1400, "g1c1")}`, `<strong>B</strong> ${words(20, "g1c2")}`, `<strong>C</strong> ${words(20, "g1c3")}`]))}`
    + `<p>APRES-CARTE</p>${co("kv", "", "Kv", ul([`<strong>Haute</strong> : ${words(1400, "g2")}`, `<strong>Suite</strong> : ${words(10, "g3")}`]))}`
    + `<p>APRES-KV</p>${co("severity", "critical", "99", `<p dir="auto">${words(1400, "g4")}</p>`)}<p>APRES-SEV</p>` });
  tries.push({ title: "Fin", bodyHtml: "<p>END-MARKER</p>" });
  const html = buildMergedHtml(tries, "Blocs", { ...base, tableStyle: "boxed", tableHeader: "rule" }, A, makeDocVars("Blocs", "Blocs", {}))
    .replace('<td class="rh-kv-text">', '<td class="rh-kv-text" data-probe="bk-kv">')
    .replace('<tr><td class="rh-kv-label">', '<tr data-probe="bk-tr"><td class="rh-kv-label">')
    .replace('<td class="rh-card" data-tone="1">', '<td class="rh-card" data-tone="1" data-probe="bk-card">')
    .replace('<td class="rh-sev-label">', '<td class="rh-sev-label" data-probe="bk-sev">');
  write("bk", html);
  // bk2: the default table variant (zebra), for the rows of a kv block.
  // The probe on the second row of the kv table: an even row, striped in a data table.
  // Then a kv row without a label (its label cell keeps the rule), and a
  // cards grid of two rows, the second padded.
  const bk2 = buildHtml(shapes[0](1) + shapes[2](2)
    + co("kv", "", "Kv", ul(["<strong>Avec</strong> : texte", "SANS-LIBELLE texte"]))
    + co("cards", "2", "Cards", ul(["<strong>A</strong> <em>Un</em> CARTE-1", "<strong>B</strong> <em>Deux</em> CARTE-2", "<strong>C</strong> <em>Trois</em> CARTE-3"])),
  "Blocs", base, A, vars)
    .replace('<td class="rh-kv-label"></td>', '<td class="rh-kv-label" data-probe="bk2-nolabel"></td>')
    .replace('<td class="rh-pad"></td></tr></tbody></table></div>', '<td class="rh-pad" data-probe="bk2-pad"></td></tr></tbody></table></div>')
    .replace('<td class="rh-card" data-tone="1"><div class="rh-card-mark">C</div>', '<td class="rh-card" data-tone="1" data-probe="bk2-card3"><div class="rh-card-mark">C</div>');
  const row2 = bk2.indexOf('<tr><td class="rh-kv-label">', bk2.indexOf('<tr><td class="rh-kv-label">') + 1);
  write("bk2", `${bk2.slice(0, row2)}<tr data-probe="bk2-tr">${bk2.slice(row2 + 4)}`);
  // bk3: a row of cards with Minimal as shipped, whose grey palette would
  // give three grey cards: it sets its own card colors (cardColors "custom").
  const minimal = BUILTIN_THEMES.find((t) => t.id === "minimal");
  if (minimal) {
    let bk3 = buildHtml(co("cards", "3", "Cards", ul(["<strong>E</strong> <em>Un</em> CARTE-1", "<strong>P</strong> <em>Deux</em> CARTE-2", "<strong>H</strong> <em>Trois</em> CARTE-3"])),
      "Cartes", minimal, A, vars);
    for (const n of [1, 2, 3]) bk3 = bk3.replace(`<td class="rh-card" data-tone="${n}">`, `<td class="rh-card" data-tone="${n}" data-probe="bk3-card${n}">`);
    write("bk3", bk3);
  }
}

// blk: the demonstration note of the blocks (rhino-pdf-demo/Content blocks.md), with
// Dossier. Phase 3 acceptance: pages 6, 7, 28 and 30 of the reference PDF
// (sources in kv rows and a memo, the grading cards and the source codes,
// vulnerabilities by severity, recommendations in titled kv groups).
if (dossierTheme && fs.existsSync(`${process.cwd()}/rhino-pdf-demo/Content blocks.md`)) {
  const { fm, body } = readNote("Content blocks.md");
  const config = validateDocConfig(fm["rhino-pdf"]);
  const title = String(fm.title);
  // Probes only: a kv label, the middle card, a moderate severity label, a code cell of the grid.
  write("blk", buildHtml(markdownToHtml(body), title, resolveTheme(dossierTheme, config), A, makeDocVars(title, "demo-blocks", fm))
    .replace('<td class="rh-kv-label">', '<td class="rh-kv-label" data-probe="blk-label">')
    .replace('<td class="rh-card" data-tone="2">', '<td class="rh-card" data-tone="2" data-probe="blk-card2">')
    .replace('data-level="moderate"><tbody><tr><td class="rh-sev-label">', 'data-level="moderate"><tbody><tr><td class="rh-sev-label" data-probe="blk-moderate">')
    .replace('<td class="rh-kv-label rh-kv-code"><code>JC</code>', '<td class="rh-kv-label rh-kv-code" data-probe="blk-code-cell"><code data-probe="blk-chip">JC</code>'));
}

// pa, pd: the live preview's paint path (theme editor). Each is laid out under
// theme A, then run.mjs sets every paint field of B in place (pa.paint.js,
// written by paint.ts from pa.paint-theme.json) and prints: the pages must
// equal pa-b, B built and laid out from scratch, pixel for pixel. Every paint
// field moves (offPaint), on the specimen plus the content blocks (card and
// severity colors). pa: classic cover, cards from the palette; pd: Dossier,
// band cover, the other card mode.
{
  // The demo note has no low severity: one more line, so its color shows.
  const blocks = fs.existsSync(`${process.cwd()}/rhino-pdf-demo/Content blocks.md`)
    ? markdownToHtml(`${readNote("Content blocks.md").body}\n\n> [!severity|low] 09\n> **Residual.** A low risk, so that its color is on a page.\n`)
    : "";
  const live = (name: string, a: PdfTheme | undefined) => {
    if (!a) return;
    const b = offPaint(a);
    const body = specimen(name) + blocks;
    const rows = [{ label: "Author", value: "Analyste" }, { label: "Date", value: "2026-12-07" }];
    write(name, buildHtml(body, "Rapport spécimen", a, loudAssets, loudVars, rows));
    write(`${name}-b`, buildHtml(body, "Rapport spécimen", b, loudAssets, loudVars, rows));
    fs.writeFileSync(`${dir}/${name}.paint-theme.json`, JSON.stringify(b));
  };
  live("pa", { ...loud, cardColors: "palette" });
  live("pd", dossierTheme && {
    ...dossierTheme, cardColors: "custom", watermarkText: "BROUILLON", classificationText: "DIFFUSION RESTREINTE",
    showHeaderLogo: true, headerText: "{title} · {fm.client}",
  });
}

// tp. Contents over several pages, and a theme stylesheet that restarts the
// page counter: each entry shows the CSS page counter of its heading's page
// (RhinoTocPages), as target-counter did.
write("tp", buildHtml(Array.from({ length: 90 }, (_, i) =>
  `${i === 45 ? '<div class="restart">Reprise</div>' : ""}<h2>Entree ${i + 1}</h2>${para.repeat(2)}`).join("") + "<p>END-MARKER</p>", "Doc",
  { ...base, showCover: true, showToc: true, tocStyle: "leaders", customCss: ".restart { counter-reset: page 200; }" }, A, vars));
