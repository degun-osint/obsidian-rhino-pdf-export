// npm run test:render: render the fixtures with paged.js in headless Chrome,
// as pdf.ts does in Obsidian, and check the result.
//
//   npm run test:render                 # all fixtures
//   npm run test:render -- d e0         # some of them
//   npm run test:render -- --update     # rewrite baseline.json after an intended change
//   npm run test:render -- --against 9ebaf94   # also compare every page, pixel by pixel,
//                                              # with the same fixtures built from that src/
//
// Two kinds of checks:
// - assertions written from the bugs fixed in 1.3.4 (content kept, page counts,
//   numbering, page totals, injection inert);
// - baseline.json: the body text of every page. Any change in layout shows up
//   here; review it, then --update if it is intended.
//
// --against <ref> renders each fixture twice in the same Chrome, once with the
// current src/ and once with the src/ of <ref> (any git revision), and compares
// the pages pixel by pixel (pdftoppm at 60 dpi). It is the check for "same
// render": colours, borders and backgrounds are invisible to the baseline. Both
// sides run on the same machine and the same Chrome, so the result does not
// depend on either. Differing pages land in tests/out/render/diff/ as
// reference | current | difference. The generated HTML is compared too, nonce
// aside, and reported without failing (paged.js moving out of the HTML is
// expected to change it); --same-html makes it a failure. The reference needs
// scripts/defines.mjs, so 9ebaf94 or later: tag 1.3.4 predates it, and 9ebaf94
// has the same src/.
//
// macOS only for the page counts and the baseline (Georgia, Menlo). Needs
// Chrome (or CHROME_PATH), Node 22+, and pdftotext (poppler) for page totals.
// PDFs land in tests/out/render/ for a look.
import { spawnSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { pathToFileURL } from "url";
import { bundle, outDir, testsDir } from "../bundle.mjs";
import { withChrome } from "./chrome.mjs";
import { diffPage, hasPdftoppm, rasterize, writeDiffPng } from "./pixels.mjs";

const args = process.argv.slice(2);
const update = args.includes("--update");
const sameHtml = args.includes("--same-html");
let against = null;
const only = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--against") against = args[++i];
  else if (a.startsWith("--against=")) against = a.slice("--against=".length);
  else if (!a.startsWith("--")) only.push(a);
}
const baselineFile = `${testsDir}render/baseline.json`;
const dir = `${outDir}render`;

if (typeof WebSocket === "undefined") {
  console.error("test:render needs Node 22 or later (global WebSocket).");
  process.exit(1);
}

// Build the fixtures.
const fixturesBundle = await bundle("render/fixtures.ts");
const built = spawnSync(process.execPath, [fixturesBundle], { stdio: "inherit" });
if (built.status !== 0) process.exit(1);
// Fixtures from the current src/ only: the live preview's in-place scripts
// (pa, pd) and the theme editor's specimen (sp*).
const currentBuilt = spawnSync(process.execPath, [await bundle("render/current.ts")], { stdio: "inherit" });
if (currentBuilt.status !== 0) process.exit(1);
/** The script a fixture runs once laid out (the live preview), or null. */
const afterLayoutOf = (name) => (existsSync(`${dir}/${name}.paint.js`) ? readFileSync(`${dir}/${name}.paint.js`, "utf8") : null);

// Click to select (src/pick.ts): each probe is clicked with the mouse in the
// laid-out document, after printing, and must log the field (or "group:…").
const BODY = ".pagedjs_page_content";
const PICKS = {
  "sp-full": [
    [".cover h1", "coverTemplate"],
    [".cover-info td", "coverInfoFields"],
    [".toc > h2", "tocTitle"],
    [".toc li a", "tocStyle"],
    [".running-header-text", "headerText"],
    [".running-footer", "showPagination"],
    [".running-classification", "classificationText"],
    [`${BODY} h2:not(.toc h2)`, "group:Heading 2"],
    [`${BODY} h2:not(.toc h2) .rhino-heading-num`, "numberHeadings"],
    [`${BODY} h3:not(.toc h3)`, "group:Heading 3"],
    ['.rh-severity[data-level="high"]', "severityHigh"],
    ['.rh-severity[data-level="low"]', "severityLow"],
    [".rh-cards .rh-card-text", "cardColors"],
    [".rh-kv", "group:Blocks"],
    ["pre", "codeStyle"],
    ["p > code", "codeFont"],
    ["blockquote", "quoteStyle"],
    [".callout-title", "calloutStyle"],
    ["hr:not(.footnotes hr)", "ruleStyle"],
    ["table:not(.rh-block-table):not(.cover-info) th", "tableHeader"],
    ["table:not(.rh-block-table):not(.cover-info) td", "tableStyle"],
    ["ol:not(.footnotes ol) > li", "listNumberStyle"],
    ["ul:not(.toc ul) > li:not(.task-list-item)", "bulletStyle"],
    [".rh-caption", "imageCaptions"],
    [`${BODY} p a`, "linkColor"],
    [".rh-unlinked", "internalLinks"],
    [".footnotes li", "footnotes"],
    [`${BODY} p:not(.rh-block p, .callout p, li p, blockquote p, .footnotes p)`, "bodyFont"],
    [".pagedjs_margin-left", "margins"],
  ],
  "sp-dossier": [
    [".cover-title", "coverTemplate"],
    [".cover-header", "coverHeader"],
    [".cover-foot", "coverFooter"],
    [".rh-zone-top-left", "headerLeft"],
    [".rh-zone-bottom-left", "footerLeft"],
    [".rh-zone-bottom-right", "footerRight"],
    [".toc li a", "tocStyle"],
    ["thead th", "tableHeader"],
    [`${BODY} h2:not(.toc h2)`, "group:Heading 2"],
  ],
};
const pickOf = (name) => (name in PICKS && existsSync(`${dir}/${name}.pick.js`)
  ? { script: readFileSync(`${dir}/${name}.pick.js`, "utf8"), probes: PICKS[name].map(([sel]) => sel) }
  : null);

/** Each probe of PICKS[name] logged its field, and no click navigated. */
function checkPicks(name, picks) {
  const wrong = [];
  for (const [i, [sel, want]] of PICKS[name].entries()) {
    const p = picks.probes[i];
    const pick = p.line ? JSON.parse(p.line.slice("rhino-pick:".length)) : null;
    const got = pick ? (pick.field ?? `group:${pick.group}`) : p.missing ? "(no such element)" : "(nothing logged)";
    if (got !== want) wrong.push(`${sel} → ${got} (hit ${p.hit}), want ${want}`);
  }
  check(`${name}: a click selects the field it shows (${PICKS[name].length} probes)`, wrong.length === 0, wrong.join("; "));
  check(`${name}: a click never navigates`, picks.href.endsWith(`/${name}.html`), picks.href);
}

// --against: the same fixtures, built from the reference commit's src/.
let refDir = null;
if (against) {
  if (!hasPdftoppm()) {
    console.error("--against needs pdftoppm (poppler).");
    process.exit(1);
  }
  const rev = spawnSync("git", ["rev-parse", "--verify", "--short", `${against}^{commit}`], { encoding: "utf8" });
  if (rev.status !== 0) {
    console.error(`--against: unknown revision ${against}`);
    process.exit(1);
  }
  const sha = rev.stdout.trim();
  const root = `${outDir}ref-${sha}/`;
  const tree = `${root}tree/`;
  if (!existsSync(`${tree}scripts/defines.mjs`)) {
    rmSync(root, { recursive: true, force: true });
    mkdirSync(tree, { recursive: true });
    const archive = spawnSync("git", ["archive", sha, "src", "scripts"], { maxBuffer: 1 << 28 });
    if (archive.status !== 0) {
      console.error(`--against: git archive failed (${sha} needs src/ and scripts/defines.mjs)\n${archive.stderr}`);
      process.exit(1);
    }
    spawnSync("tar", ["-x", "-C", tree], { input: archive.stdout });
  }
  const { bundleDefines } = await import(pathToFileURL(`${tree}scripts/defines.mjs`).href);
  const refBundle = await bundle("render/fixtures.ts", { outdir: root, srcRoot: `${tree}src`, defines: bundleDefines("test") });
  const refBuilt = spawnSync(process.execPath, [refBundle], { stdio: "inherit" });
  if (refBuilt.status !== 0) {
    console.error(`--against: the fixtures do not build against ${sha}'s src/`);
    process.exit(1);
  }
  refDir = `${root}render`;
  rmSync(`${dir}/diff`, { recursive: true, force: true });
  console.log(`Comparing against ${against} (${sha})\n`);
}

const hasPdftotext = spawnSync("pdftotext", ["-v"]).error === undefined;

let failures = 0;
let skipped = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
};
const skip = (name, why) => {
  skipped++;
  console.log(`SKIP  ${name}  (${why})`);
};

// Evaluated in the page once paged.js is done.
const INSPECT = `(() => {
  const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const pages = [...document.querySelectorAll(".pagedjs_page")].map((p) => {
    const c = p.querySelector(".pagedjs_page_content");
    return {
      cover: !!(c && c.querySelector(".cover")),
      sheet: [Math.round(p.getBoundingClientRect().width), Math.round(p.getBoundingClientRect().height)],
      text: norm(c && c.innerText),
      heads: [...(c ? c.querySelectorAll("h1,h2,h3,h4,h5,h6") : [])].map((h) => norm(h.innerText)),
      imgs: [...(c ? c.querySelectorAll("img[alt]") : [])].map((i) => i.alt),
      // Margin boxes with content, by position, and the header/footer rules.
      margins: Object.fromEntries([...p.querySelectorAll(".pagedjs_margin.hasContent")].map((m) =>
        [m.className.match(/pagedjs_margin-([a-z-]+)/)[1], norm(m.innerText)])),
      rules: [getComputedStyle(p.querySelector(".pagedjs_margin-top")).borderBottomWidth,
        getComputedStyle(p.querySelector(".pagedjs_margin-bottom")).borderTopWidth],
    };
  });
  const toc = [...document.querySelectorAll(".toc li")].map((li) => norm(li.innerText));
  // Components in the laid-out document (fragments of a split one each count).
  const components = Object.fromEntries([".rh-lead", ".rh-memo", ".rh-kv", ".rh-kv-code", ".rh-cards", ".rh-cols", ".rh-severity",
    ".mermaid svg", "img", ".footnotes li", "table:not(.rh-block-table)", "pre", ".callout", ".task-list-item", "blockquote", "h4", "hr"]
    .map((sel) => [sel, document.querySelectorAll(".pagedjs_page_content " + sel).length]));
  // What pixels and page text cannot see: anchors, bookmarks, link and image targets.
  const content = [...document.querySelectorAll(".pagedjs_page_content")];
  const all = (sel) => content.flatMap((c) => [...c.querySelectorAll(sel)]);
  const structure = {
    headings: all("h1,h2,h3,h4,h5,h6").map((h) => [h.tagName, h.id, norm(h.textContent)]),
    tocLinks: all(".toc a").map((a) => [a.getAttribute("href"), norm(a.textContent)]),
    outline: window.__rhinoOutline ?? null,
    urls: all(".rhino-url, .rhino-footnote").map((e) => [e.className, e.textContent]),
    // paged.js draws a random UUID for each footnote anchor.
    links: all("a[href]").map((a) => a.getAttribute("href").replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, "<uuid>")),
    images: all("img").map((i) => i.getAttribute("src")),
  };
  // Computed styles of the elements a fixture marks with data-probe.
  const probes = Object.fromEntries(all("[data-probe]").map((e) => {
    const cs = getComputedStyle(e), after = getComputedStyle(e, "::after");
    const before = getComputedStyle(e, "::before");
    return [e.dataset.probe, { family: cs.fontFamily, size: cs.fontSize, weight: cs.fontWeight, color: cs.color, transform: cs.textTransform,
      spacing: cs.letterSpacing, border: cs.borderBottomWidth, after: after.content, afterWidth: after.width,
      bg: cs.backgroundColor, bgImage: cs.backgroundImage, borderLeft: cs.borderLeftWidth, borderTop: cs.borderTopWidth, shadow: cs.boxShadow,
      fontStyle: cs.fontStyle, list: cs.listStyleType, marker: getComputedStyle(e, "::marker").color,
      hyphens: cs.hyphens, lang: e.closest("[lang]")?.lang ?? null, width: Math.round(e.getBoundingClientRect().width),
      before: before.content, beforeBg: before.backgroundColor, beforeSize: before.fontSize,
      // Inside a list item: horizontal offset from the item's left edge.
      inLi: e.tagName !== "LI" && e.closest("li") ? Math.round(e.getBoundingClientRect().left - e.closest("li").getBoundingClientRect().left) : null }];
  }));
  // Items of the list marked data-probe="ol", in page order: number, split
  // continuation or not, ::before content.
  const olItems = all('[data-probe="ol"] > li').map((li) => [li.dataset.itemNum, !!li.dataset.splitFrom, getComputedStyle(li, "::before").content]);
  for (const e of document.querySelectorAll(".toc h2")) {
    const after = getComputedStyle(e, "::after");
    probes.tocTitle = { border: getComputedStyle(e).borderBottomWidth, after: after.content };
  }
  // A heading, a callout title or a table header with nothing after it on its page: left
  // alone at the bottom.
  const stranded = all("h1,h2,h3,h4,h5,h6,.callout-title,thead,.rh-block-title").filter((h) => !h.closest(".cover")).filter((h) => {
    for (let e = h; e && !e.classList.contains("pagedjs_page_content"); e = e.parentElement) if (e.nextElementSibling) return false;
    return true;
  }).map((h) => norm(h.innerText));
  // A table continued from the previous page without a header (its own, when
  // paged.js cut right before it, or the copy), unless its first row fits the
  // page only without one and cannot break (data-rhino-headless: an image).
  // Block tables (kv, cols, cards, severity) have no header to repeat.
  const headless = all("table[data-split-from]:not([data-rhino-headless]):not(.rh-block-table)").filter((t) => !t.querySelector(":scope > thead"))
    .map((t) => norm(t.innerText).slice(0, 60));
  // A table row outside the text box: the repeated header's height was not
  // counted, and the row is clipped from the PDF. What overflows the box goes
  // to a CSS column to its right, not below it.
  const clipped = content.flatMap((c) => {
    const box = c.getBoundingClientRect();
    return [...c.querySelectorAll("tr")].filter((tr) => {
      const r = tr.getBoundingClientRect();
      return r.bottom > box.bottom + 1 || r.left >= box.right - 1;
    }).map((tr) => norm(tr.innerText).slice(0, 60));
  });
  // Text laid out past the bottom of the text box or in a CSS column beyond
  // it: in the DOM, clipped from the PDF. Not the cover: a fixed height,
  // whose middle is cut by design when too much is put in it (c4).
  const offPage = content.flatMap((c) => {
    const box = c.getBoundingClientRect(), out = [];
    const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim() || n.parentElement.closest(".cover, .rh-cover-page")) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      if ([...range.getClientRects()].some((r) => r.width > 0 && (r.left >= box.right - 1 || r.top >= box.bottom - 1))) out.push(norm(n.data).slice(0, 40));
    }
    return out;
  });
  // A table cell running past the right edge of the text box, on its own
  // page (not in a column beyond it): the table is wider than the page and
  // the end of the cell is clipped from the PDF.
  const wide = content.flatMap((c) => {
    const box = c.getBoundingClientRect();
    return [...c.querySelectorAll("td, th")].filter((cell) =>
      [...cell.getClientRects()].some((r) => r.left < box.right - 1 && r.right > box.right + 1))
      .map((cell) => norm(cell.innerText).slice(0, 40));
  });
  // The column widths of each piece of a table cut by pages: all pieces of a
  // table should share them. Widths that follow the rows each page holds make
  // the rows left on a page grow when paged.js takes the overflow away.
  // Not a table with a cell over several columns: its widths are not fixed.
  const pieces = {};
  const spans = new Set(all("table").filter((t) => t.querySelector("[colspan]:not([colspan='1']), [rowspan]:not([rowspan='1'])")).map((t) => t.dataset.splitFrom || t.dataset.ref));
  for (const t of all("table")) {
    const ref = t.dataset.splitFrom || t.dataset.ref;
    if (spans.has(ref)) continue;
    // The first row shown: a header that waits for the next page has no box.
    const row = [...t.querySelectorAll(":scope > thead > tr, :scope > tbody > tr")].find((r) => r.getClientRects().length);
    if (!ref || !row) continue;
    (pieces[ref] = pieces[ref] || []).push([...row.cells].map((cell) => Math.round(cell.getBoundingClientRect().width)).join(","));
  }
  const columns = Object.values(pieces).filter((w) => new Set(w).size > 1).map((w) => w.join(" | "));
  const repeated = all("thead[data-rhino-repeated]").map((h) => norm(h.innerText));
  // Paragraphs cut by a page inside a word: the end of the piece before, the
  // start of the piece after.
  const wordCuts = all("p[data-split-from]").flatMap((cont) => {
    const pieces = all('p[data-ref="' + cont.dataset.splitFrom + '"]');
    const prev = pieces[pieces.indexOf(cont) - 1];
    if (!prev || /\\s$/.test(prev.textContent) || /^\\s/.test(cont.textContent)) return [];
    return [[prev.textContent.slice(-12), cont.textContent.slice(0, 12)]];
  });
  // Every link reaches something: a place in the document, or a web or mail
  // address. Until 1.7 a link to a note pointed into the temporary folder.
  const deadLinks = [...document.querySelectorAll(".pagedjs_pages a[href]")]
    .map((a) => a.getAttribute("href"))
    .filter((h) => !/^(https?:|mailto:)/i.test(h) && !(h.startsWith("#") && document.getElementById(decodeURIComponent(h.slice(1)))));
  // Footnotes at the foot of the page: the page of each call and of its note,
  // and how far the call sits above the bottom of the text box.
  const sheets = [...document.querySelectorAll(".pagedjs_page")];
  const pageOf = (e) => (e ? sheets.indexOf(e.closest(".pagedjs_page")) : -1);
  const notes = all("[data-footnote-call]").map((c) => ({ ref: c.dataset.ref, call: pageOf(c), note: pageOf(document.getElementById("note-" + c.dataset.ref)),
    gap: Math.round(c.closest(".pagedjs_page_content").getBoundingClientRect().bottom - c.getBoundingClientRect().bottom), url: c.classList.contains("rhino-footnote") }));
  const noteSplits = document.querySelectorAll(".pagedjs_footnote_area [data-split-from]").length;
  // Text straight in a footnote area, out of any note (the blanks put back
  // after an inline element must stay in the text, never follow a note there).
  const noteBlanks = [...document.querySelectorAll(".pagedjs_footnote_inner_content")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3)).length;
  // Calls of notes moved to the foot right against the next element: the
  // blank between them was lost (ws2 has one after each call).
  const gluedCalls = all("a[data-footnote-call]").filter((c) => c.nextSibling && c.nextSibling.nodeType === 1).length;
  // Table rows moved to the next page by the reflow after the overflow is removed.
  const reflowed = all("tr[data-rhino-reflowed]").map((tr) => norm(tr.innerText).slice(0, 12));
  const repeatedNotes = all("thead[data-rhino-repeated] :is([data-footnote-call], .rh-fn)").length;
  // paged.js marks each forced break; none inside an appendix.
  const appendixBreaks = [...document.querySelectorAll(".rh-appendix-body :is([data-break-before='page'], [data-break-before='always'])")].map((e) => norm(e.textContent).slice(0, 40));
  return { notes, noteSplits, noteBlanks, gluedCalls, reflowed, repeatedNotes, deadLinks, appendixBreaks, pages, toc, components, structure, probes, olItems, stranded, headless, clipped, offPage, wide, columns, repeated, wordCuts, body: norm(document.body && document.body.innerText), pwn: window.__pwn ?? null, pwn2: window.__pwn2 ?? null };
})()`;

const all = (pages) => pages.map((p) => p.text).join(" ");
const distinct = (text, re) => new Set([...text.matchAll(re)].map((m) => m[1])).size;
const bodyHeads = (pages) => pages.flatMap((p) => p.heads).filter((h) => !/^Table of Contents$/.test(h));

/** Fixture name -> its own checks, beyond the common ones. */
const SPECS = {
  a: (r) => {
    footerTotals("a", r, 1); // no cover: page 1 has its footer (D2)
    const t = all(r.pages);
    check("a: 11 pages", r.pages.length === 11, `${r.pages.length}`);
    check("a: 80 of 80 table rows", distinct(t, /Evénement numéro (\d+) /g) === 80, `${distinct(t, /Evénement numéro (\d+) /g)}`);
    check("a: 140 of 140 code lines", distinct(t, /line (\d+):/g) === 140, `${distinct(t, /line (\d+):/g)}`);
    check("a: 60 of 60 callout paragraphs", distinct(t, /Paragraphe (\d+) du callout/g) === 60);
    for (const m of ["AVANT-TABLEAU", "APRES-TABLEAU-MARKER", "APRES-PRE-MARKER", "END-MARKER"]) check(`a: ${m}`, t.includes(m));
  },
  c: (r) => {
    check("c: 3 pages", r.pages.length === 3, `${r.pages.length}`);
    const want = ["1. Note A", "1.1 Intro", "1.1.1 Sub", "2. Note B", "2.1 Suite"];
    check("c: body numbered 1. 1.1 1.1.1 2. 2.1", JSON.stringify(bodyHeads(r.pages)) === JSON.stringify(want), JSON.stringify(bodyHeads(r.pages)));
    check("c: table of contents matches the body", JSON.stringify(r.toc) === JSON.stringify(want), JSON.stringify(r.toc));
  },
  d: (r) => {
    check("d: 6 pages", r.pages.length === 6, `${r.pages.length}`);
    const numbered = bodyHeads(r.pages).filter((h) => /^\d/.test(h));
    const want = ["1. Alpha", "1.1 Alpha un", "2. Beta", "2.1 Beta un"];
    check("d: body numbered 1. 1.1 2. 2.1", JSON.stringify(numbered) === JSON.stringify(want), JSON.stringify(bodyHeads(r.pages)));
    check("d: table of contents matches the body", JSON.stringify(r.toc) === JSON.stringify(want), JSON.stringify(r.toc));
    footerTotals("d", r);
  },
  d2: (r) => footerTotals("d2", r),
  // The theme restarts the page counter before entry 46: the contents follow it.
  tp: (r) => {
    const tocLast = r.pages.findIndex((p) => /Entree 90\b/.test(p.text) && /Entree 89\b/.test(p.text));
    check("tp: contents over several pages", r.toc.length === 90 && tocLast >= 2, `${r.toc.length} entries, last on page ${tocLast + 1}`);
    if (!hasPdftotext) return skip("tp: page numbers", "no pdftotext");
    const text = spawnSync("pdftotext", ["-layout", "-l", String(tocLast + 1), `${dir}/tp.pdf`, "-"], { encoding: "utf8" }).stdout;
    const shown = [...text.matchAll(/Entree (\d+) +(\d+)$/gm)].map((m) => [Number(m[1]), Number(m[2])]);
    const pageOf = (n) => r.pages.findIndex((p) => p.heads.some((h) => h === `Entree ${n}`)) + 1;
    const before = shown.filter(([n, p]) => n < 45 && p !== pageOf(n));
    check("tp: each entry its page", shown.length === 90 && before.length === 0, JSON.stringify(before.slice(0, 5)));
    const shift = shown.filter(([n]) => n > 47).map(([n, p]) => p - pageOf(n));
    check("tp: after the restart, the restarted counter", shift.length > 0 && shift[0] > 100 && shift.every((s) => s === shift[0]), JSON.stringify(shift.slice(0, 5)));
  },
  t: (r) => {
    check("t: the cover alone on page 1", r.pages[0]?.cover && r.pages[0]?.text === "Doc", r.pages[0]?.text);
    check("t: the body starts page 2, without the title heading", (r.pages[1]?.text ?? "").startsWith("INTRO-MARKER"), r.pages[1]?.text.slice(0, 40));
    check("t: the other heading 1 keeps its break", (r.pages[2]?.text ?? "").startsWith("Annexe"), r.pages[2]?.text.slice(0, 40));
    footerTotals("t", r);
  },
  m: (r) => {
    check("m: 3 pages", r.pages.length === 3, `${r.pages.length}`);
    check("m: table of contents without the repeated titles", JSON.stringify(r.toc) === JSON.stringify(["Note A", "Note B"]), JSON.stringify(r.toc));
    check("m: each note: its title, then its text", ["Note A TEXTE-A", "Note B TEXTE-B"].every((t, i) => (r.pages[i + 1]?.text ?? "").startsWith(t)),
      JSON.stringify(r.pages.map((p) => p.text.slice(0, 25))));
    check("m: a heading 1 not repeating the title stays", all(r.pages).includes("Partie B2"));
  },
  z: (r) => {
    if (!hasPdftotext) return skip("z: header and footer zones", "pdftotext not found, install poppler");
    const n = r.pages.length;
    const top = r.pages.map((_, i) => band("z", i + 1, "top"));
    const bottom = r.pages.map((_, i) => band("z", i + 1, "bottom"));
    check("z: cover page shows the classification only", top[0] === "SECRET" && bottom[0] === "", `${top[0]} | ${bottom[0]}`);
    check("z: header zones, in order", top.slice(1).every((t) => t === "DOC · RAPPORT SECRET DGA / DID"), JSON.stringify(top));
    // The section is the first h2 starting on the page, else the last one met before it.
    let last = "";
    const sections = r.pages.map((p) => {
      const hs = p.heads.filter((x) => /^\d\./.test(x)).map((x) => x.toUpperCase());
      const shown = hs[0] ?? last;
      last = hs.at(-1) ?? last;
      return shown;
    });
    const want = sections.map((s, i) => `${s} SECRET ${i + 1} / ${n}`).slice(1);
    check("z: footer: current section, classification, page count", JSON.stringify(bottom.slice(1)) === JSON.stringify(want), `${JSON.stringify(bottom)} vs ${JSON.stringify(want)}`);
    check("z: rules on every page but the cover", r.pages.every((p, i) => (i === 0) === (p.rules[0] === "0px" && p.rules[1] === "0px")), JSON.stringify(r.pages.map((p) => p.rules)));
  },
  z2: (r) => {
    if (!hasPdftotext) return skip("z2: tokens in the classic texts", "pdftotext not found, install poppler");
    const n = r.pages.length;
    const top = r.pages.map((_, i) => band("z2", i + 1, "top"));
    const bottom = r.pages.map((_, i) => band("z2", i + 1, "bottom"));
    check("z2: {section} in the classic header text", top[0] === "Doc — Alpha" && top.at(-1) === "Doc — Beta", JSON.stringify(top));
    check("z2: {page} in the classic footer text", bottom.every((b, i) => b === `${i + 1} / ${n} — page ${i + 1}`), JSON.stringify(bottom));
  },
  // {section} never shows the TOC title nor the cover title.
  z3: (r) => sectionTops("z3", r, "Alpha"),
  z4: (r) => sectionTops("z4", r, "Un"),
  z5: (r) => {
    if (!hasPdftotext) return skip("z5: zones in a merge", "pdftotext not found, install poppler");
    const top = r.pages.map((_, i) => band("z5", i + 1, "top"));
    const bottom = r.pages.map((_, i) => band("z5", i + 1, "bottom"));
    const n = r.pages.length;
    const b = r.pages.findIndex((p) => p.text.includes("TEXTE-B"));
    const want = top.map((_, i) => (i === 0 ? "" : i === 1 ? "Dossier ·" : i < b ? "Dossier · Note A" : "Dossier · Note B"));
    check("z5: {title} is the dossier's, {section} the note's", b > 2 && JSON.stringify(top) === JSON.stringify(want), `${JSON.stringify(top)} want ${JSON.stringify(want)}`);
    // pdftotext drops the spaces around the slash at this size.
    check("z5: one page number per page", bottom.every((t, i) => t.replace(/\s/g, "") === (i === 0 ? "" : `${i + 1}/${n}`)), JSON.stringify(bottom));
  },
  c1: (r) => coverPage("c1", r, "Doc", ["Table of Contents", "Alpha", "de la place"], ["OPÉRATION", "Doc", "Sous-titre", "COMMANDITAIRE", "DGA", "FOOT-MARK", "SECRET", "RÉPUBLIQUE"]),
  c2: (r) => {
    coverPage("c2", r, "Doc", ["Partie 1", "Partie 2"], ["OPÉRATION", "Doc", "FOOT-MARK"]);
    check("c2: landscape cover page", r.pages[0]?.sheet?.[0] > r.pages[0]?.sheet?.[1], JSON.stringify(r.pages[0]?.sheet));
  },
  c3: (r) => coverPage("c3", r, "Doc", ["Alpha", "Beta"], ["Doc", "FOOT-MARK"]),
  c4: (r) => coverPage("c4", r, "Doc très long titre", ["Alpha"], ["FOOT-MARK"]),
  c5: (r) => coverPage("c5", r, "Dossier", ["Table of Contents", "Note A", "Note B"], ["Dossier", "FOOT-MARK"]),
  // Next to another forced break, no page is left blank between cover and body.
  t2: (r) => coverThenBody("t2", r, ["Alpha", "Beta"]),
  t3: (r) => coverThenBody("t3", r, ["Partie 1", "Partie 2"]),
  t4: (r) => coverThenBody("t4", r, ["Table of Contents", "Alpha", "Partie 2"]),
  e0: (r) => {
    const t = all(r.pages);
    check("e0: 60 of 60 callout paragraphs", distinct(t, /Paragraphe (\d+) du callout/g) === 60, `${distinct(t, /Paragraphe (\d+) du callout/g)}`);
    check("e0: callout title kept", t.includes("Long callout"));
    check("e0: END-MARKER", t.includes("END-MARKER"));
  },
  e4: (r) => {
    const t = all(r.pages);
    check("e4: 2 pages", r.pages.length === 2, `${r.pages.length}`);
    check("e4: 30 of 30 callout paragraphs", distinct(t, /Paragraphe (\d+) du callout/g) === 30);
    check("e4: END-MARKER", t.includes("END-MARKER"));
  },
  f: (r) => {
    check("f: 3 pages", r.pages.length === 3, `${r.pages.length}`);
    ["Note A", "Note B", "Note C"].forEach((n, i) =>
      check(`f: page ${i + 1} starts with ${n}`, (r.pages[i]?.text ?? "").startsWith(n), r.pages[i]?.text.slice(0, 40)));
  },
  csp: (r) => check("csp: END-MARKER", all(r.pages).includes("END-MARKER")),
  dtr: () => {
    if (!hasPdftotext) return skip("dtr: dates never broken at their hyphens", "pdftotext not found, install poppler");
    const text = spawnSync("pdftotext", ["-layout", `${dir}/dtr.pdf`, "-"], { encoding: "utf8" }).stdout;
    const cut = text.match(/\b\d{4}-(\d{2}-?)?\s*$/gm) ?? [];
    const whole = new Set(text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? []);
    check("dtr: dates never broken at their hyphens", cut.length === 0 && whole.size >= 28, `${whole.size} dates, cut: ${JSON.stringify(cut.slice(0, 5))}`);
  },
  ks: (r) => {
    check("ks: every diagram and the end", Array.from({ length: 16 }, (_, i) => `DIAGRAM-${i + 1}`).every((d) => all(r.pages).includes(d)) && all(r.pages).includes("END-MARKER"));
    // The guard is the common check on headings left at a page bottom: 12 of
    // the 16 headings without RhinoShown.
  },
  // Phase 2 acceptance: the demonstration note with the Dossier theme.
  dos: (r) => {
    const p1 = r.pages[0] ?? { text: "", margins: {} };
    check("dos: band cover alone on page 1, no header or footer", p1.cover && p1.text.includes("Operation Lighthouse")
      && Object.values(p1.margins ?? {}).every((t) => t === ""), p1.text.slice(0, 80));
    if (hasPdftoppm()) {
      const [img] = rasterize(`${dir}/dos.pdf`);
      const px = (x, y) => [...img.rgb.subarray((y * img.w + x) * 3, (y * img.w + x) * 3 + 3)].join(",");
      check("dos: cover band in the primary color over the cover background", px(4, 4) === "11,60,93" && px(4, img.h >> 1) === "243,233,220",
        `${px(4, 4)} / ${px(4, img.h >> 1)}`);
    }
    check("dos: contents down to headings 3", r.toc.length === 17 && r.toc[0] === "1. Executive summary" && r.toc[2].startsWith("2.1"), JSON.stringify(r.toc));
    tocPages("dos", r, ["Executive summary", "What happened?", "Timeline", "Actors", "Conclusion", "Annex: sources"]);
    check("dos: no zoom button of Obsidian's diagrams printed", !all(r.pages).includes("ZOOM-CONTROL") && all(r.pages).includes("Corvane Marine"));
    check("dos: big numbers", JSON.stringify(r.olItems) === JSON.stringify([["1", false, '"1"'], ["2", false, '"2"'], ["3", false, '"3"']]), JSON.stringify(r.olItems));
    check("dos: filled table header", r.probes.th?.bg === "rgb(11, 60, 93)" && r.probes.th?.color === "rgb(255, 255, 255)", JSON.stringify(r.probes.th));
    const first = r.pages.findIndex((p) => p.text.includes("2026-03-02")), last = r.pages.findIndex((p) => p.text.includes("2026-11-13"));
    const heads = r.pages.flatMap((p, i) => (p.text.includes("DATE EVENT SOURCE RATING") ? [i] : []));
    check("dos: the table changes page and its header repeats", first >= 0 && last > first && heads.includes(first) && heads.includes(last), `${first} ${last} ${heads}`);
    const zones = (i) => r.pages[i]?.margins ?? {};
    const z = zones(2), n = r.pages.length;
    check("dos: three-zone header", (z["top-left"] ?? "").startsWith("OPERATION LIGHTHOUSE") && z["top-center"] === "EXERCISE · FICTIONAL DOCUMENT"
      && z["top-right"] === "NORTHWIND ANALYSIS UNIT", JSON.stringify(z));
    // The section and the page number are generated content: read in the PDF.
    if (!hasPdftotext) return skip("dos: three-zone footer with the section", "pdftotext not found, install poppler");
    // Letter spacing makes pdftotext split the words: compared without spaces.
    const bare = (t) => t.replace(/\s+/g, "");
    const foot = [band("dos", 3, "bottom"), band("dos", n, "bottom")].map(bare);
    const want = [`1. EXECUTIVE SUMMARY EXERCISE · FICTIONAL DOCUMENT 3 / ${n}`, `8. ANNEX: SOURCES EXERCISE · FICTIONAL DOCUMENT ${n} / ${n}`].map(bare);
    check("dos: three-zone footer with the section", JSON.stringify(foot) === JSON.stringify(want), JSON.stringify(foot));
    const fonts = spawnSync("pdffonts", [`${dir}/dos.pdf`], { encoding: "utf8" });
    if (fonts.error) return skip("dos: Archivo and Spectral embedded", "pdffonts not found, install poppler");
    check("dos: Archivo and Spectral embedded", /\+Archivo/.test(fonts.stdout) && /\+Spectral/.test(fonts.stdout), fonts.stdout);
  },
  pb: (r) => sheetColors("pb", r, () => [244, 234, 221]),
  // The band cover's head and foot bands reach the edges: on it, only the
  // left edge at mid-height, which is the cover's own background.
  pb2: (r) => sheetColors("pb2", r, (i) => (i === 0 ? { rgb: [221, 232, 244], edges: false } : [244, 234, 221])),
  cc: (r) => {
    check("cc: custom CSS last, its break rule wins: 1 page", r.pages.length === 1, `${r.pages.length}`);
    check("cc: every note there", ["Note A", "Note B", "END-MARKER"].every((t) => all(r.pages).includes(t)), all(r.pages).slice(0, 80));
    const h2 = r.probes["cc-h2"], img = r.probes["cc-img"];
    check("cc: custom rules applied", h2?.color === "rgb(1, 2, 3)" && h2?.after === '" —CC"', JSON.stringify(h2));
    check("cc: data: image", (img?.bgImage ?? "").startsWith('url("data:image/png'), img?.bgImage?.slice(0, 40));
    if (!hasPdftotext) return skip("cc: margin box of its own", "pdftotext not found, install poppler");
    check("cc: margin box of its own", band("cc", 1, "bottom").includes("CUSTOMBOX"), band("cc", 1, "bottom"));
  },
  h: (r) => {
    const p = r.probes;
    check("h: END-MARKER", all(r.pages).includes("END-MARKER"));
    check("h: heading font on every level", ["h1", "h2", "h3", "h4"].every((k) => /Helvetica/.test(p[k]?.family)), JSON.stringify(p));
    check("h: h1 uppercase, tracked, 24pt", p.h1?.transform === "uppercase" && p.h1?.spacing === "3.2px" && p.h1?.size === "32px", JSON.stringify(p.h1));
    check("h: h1 short bar", p.h1?.after === '""' && p.h1?.border === "0px", JSON.stringify(p.h1));
    check("h: h2 without decoration", p.h2?.after === "none" && p.h2?.border === "0px", JSON.stringify(p.h2));
    check("h: h3 full rule, weight 400", p.h3?.border === "2px" && p.h3?.weight === "400", JSON.stringify(p.h3));
    check("h: h4 short bar", p.h4?.after === '""', JSON.stringify(p.h4));
    check("h: table of contents title undecorated", p.tocTitle?.border === "0px" && p.tocTitle?.after === "none", JSON.stringify(p.tocTitle));
  },
  v1: (r) => variants("v1", r, {
    th: (p) => p.transform === "uppercase" && p.bg === TRANSPARENT && p.border === "2px",
    "td-even": (p) => p.bg === TRANSPARENT && p.borderLeft === "0px",
    quote: (p) => p.bgImage === "none" && p.borderLeft === "4px" && p.fontStyle === "normal",
    callout: (p) => p.borderLeft === "0px",
    "callout-title": (p) => p.bg === TRANSPARENT,
    pre: (p) => p.bg === "rgb(238, 238, 238)" && p.color === "rgb(44, 44, 44)",
    hr: (p) => p.after.includes("·"),
    "ol-li": (p) => p.list === "none" && p.before !== "none" && p.beforeSize === "24px",
    "ul-li": (p) => p.list.startsWith('"–') && p.marker === ACCENT,
  }),
  v2: (r) => variants("v2", r, {
    th: (p) => p.transform === "none" && p.color === "rgb(255, 255, 255)",
    "td-even": (p) => p.bg === TRANSPARENT && p.borderLeft === "1px" && p.borderTop === "1px",
    quote: (p) => p.bgImage === "none" && p.borderLeft === "0px" && p.fontStyle === "italic",
    callout: (p) => p.borderTop === "1px" && p.borderLeft === "1px",
    pre: (p) => p.bg === "rgb(30, 36, 51)",
    hr: (p) => p.bg === "rgb(187, 187, 187)" && !p.after.includes("·"),
    "ol-li": (p) => p.list === "none" && p.beforeBg === ACCENT,
    "ul-li": (p) => p.list === "square" && p.marker === ACCENT,
  }),
  k1: (r) => {
    check("k1: TOC down to headings 3", r.toc.length === 5 && r.toc[1].startsWith("1.1"), JSON.stringify(r.toc));
    tocPages("k1", r, ["Alpha", "Alpha un", "Un titre de section", "Long un", "Gamma"]);
  },
  k2: (r) => {
    check("k2: TOC down to the notes", JSON.stringify(r.toc) === JSON.stringify(["1. Note A", "2. Note B"]), JSON.stringify(r.toc));
    check("k2: the notes' headings keep their ids", (r.structure?.headings ?? []).filter(([, id]) => /^toc-/.test(id)).length === 2,
      JSON.stringify(r.structure?.headings));
    tocPages("k2", r, ["Note A", "Note B"]);
  },
  cap: (r) => {
    const t = all(r.pages);
    check("cap: END-MARKER, 16 captions, none from a file name or a size", t.includes("END-MARKER") && distinct(t, /CAP-(\d+) légende/g) === 16
      && (t.match(/CAP-/g) ?? []).length === 16 && !/\bx\.png\b|\b300\b/.test(t), t.slice(-200));
    const apart = [];
    r.pages.forEach((p) => {
      for (const m of p.text.matchAll(/CAP-(\d+) légende/g)) if (!p.imgs.includes(`CAP-${m[1]} légende`)) apart.push(m[1]);
    });
    check("cap: each caption on the page of its image", apart.length === 0, apart.join(","));
    // The fixture reaches the case: an image pushed to the next page with its
    // caption, its try's text left alone above.
    check("cap: an image and its caption pushed to the next page together", r.pages.some((p) => p.imgs.length > 0 && p.text.startsWith("CAP-")),
      r.pages.map((p) => `${p.imgs.length}:${p.text.slice(0, 20)}`).join(" | "));
  },
  th: (r) => {
    const t = all(r.pages);
    check("th: END-MARKER, all 96 rows", t.includes("END-MARKER") && distinct(t, /ROW-(\d+-\d)/g) === 96);
    // The fixture reaches the case: a header pushed to the next page with its rows.
    check("th: a table pushed whole to the next page", r.pages.some((p) => p.text.startsWith("HEAD-")), r.pages.map((p) => p.text.slice(0, 14)).join(" | "));
    check("th: a heading pushed to the next page with its table", r.pages.some((p) => p.text.startsWith("TITRE-")), r.pages.map((p) => p.text.slice(0, 14)).join(" | "));
  },
  hy: (r) => {
    const p = r.probes;
    check("hy: running text hyphenated, in the theme's language", p["hy-p"]?.hyphens === "auto" && p["hy-p"]?.lang === "fr", JSON.stringify(p["hy-p"]));
    check("hy: headings, code and links never hyphenated", ["hy-h2", "hy-pre", "hy-a"].every((k) => p[k]?.hyphens === "manual"),
      JSON.stringify(["hy-h2", "hy-pre", "hy-a"].map((k) => p[k]?.hyphens)));
    check("hy: a merged note keeps its own language and hyphenation", p["hy-en"]?.lang === "en" && p["hy-off"]?.hyphens === "manual",
      JSON.stringify([p["hy-en"]?.lang, p["hy-off"]?.hyphens]));
    const zones = r.pages.flatMap((pg) => Object.values(pg.margins)).filter((t) => t.startsWith("Caract"));
    check("hy: header zones never hyphenated", zones.length > 0 && zones.every((t) => t.startsWith("Caractéristiquement extraordinaire")), zones[0]);
    const cuts = r.wordCuts ?? [];
    check("hy: a word cut by a page ends with a hyphen", cuts.length > 0 && cuts.every(([a]) => a.endsWith("\u2011")), JSON.stringify(cuts));
    // Where Chromium hyphenated the line: these French words always leave a
    // consonant at the start of the next part (res-ponsabilité). paged.js 0.4.3
    // alone cuts one letter later (resp-onsabilité): it measures the letter
    // after the hyphen on the line of the hyphen.
    const words = cuts.filter(([a]) => !a.endsWith("éé\u2011"));
    check("hy: the page cuts a word where the line did", words.length > 0 && words.every(([, b]) => /^[^aeiouyàâéèêëîïôûù]/i.test(b)), JSON.stringify(words));
    check("hy: cut between two accented letters too", cuts.some(([a, b]) => a.endsWith("é\u2011") && b.startsWith("é")), JSON.stringify(cuts));
  },
  rh: () => {
    if (!hasPdftotext) return skip("rh: every row in the PDF, under its header", "pdftotext not found, install poppler");
    const pages = spawnSync("pdftotext", ["-raw", `${dir}/rh.pdf`, "-"], { encoding: "utf8" }).stdout.split("\f");
    const on = (w) => pages.filter((pg) => new RegExp(`\\b${w}\\b`).test(pg));
    const lines = [15, 16].flatMap((n) => Array.from({ length: 8 }, (_, i) => `LIGNE-${n}-${i + 1}`));
    const rows = [[13, 3], [14, 2], [15, 3], [16, 2]].flatMap(([n, k]) => Array.from({ length: k }, (_, i) => `R-${n}-${i + 1}`));
    const missing = [...lines, ...rows].filter((w) => on(w).length !== 1);
    check("rh: every row and line of the tall rows in the PDF, once", missing.length === 0, missing.join(" "));
    // Rows that break: every page of their table has its header. Rows that
    // cannot (a drawing): the page of the tall row goes without, and a first
    // one has the table's header on the next page, not alone before it.
    const bare = [...lines, ...rows].filter((w) => {
      const n = w.split("-")[1];
      return !["R-13-2", "R-14-1"].includes(w) && on(w).some((pg) => !pg.includes(`HEAD-${n}`));
    });
    check("rh: a row that breaks under the header keeps it on each page", bare.length === 0, bare.join(" "));
    check("rh: a first row that cannot break goes without the header, alone on its page", on("R-14-1").every((pg) => !pg.includes("HEAD-14")) && on("HEAD-14").length === 1, JSON.stringify(on("HEAD-14").map((pg) => pg.slice(0, 60))));
  },
  ws: () => {
    if (!hasPdftotext) return skip("ws: every word apart, every code line on its own", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/ws.pdf`, "-"], { encoding: "utf8" }).stdout;
    const num = (n) => String(n).padStart(3, "0");
    const want = [...Array.from({ length: 600 }, (_, i) => `s${num(i + 1)}`), ...Array.from({ length: 120 }, (_, i) => `c${num(i + 1)}`), ...Array.from({ length: 100 }, (_, i) => `d${num(i + 1)}`)];
    // Three tries: each word three times, apart from its neighbours.
    const wrong = want.filter((w) => (t.match(new RegExp(`\\b${w}\\b`, "g")) ?? []).length !== 3);
    check("ws: every word apart from the next, on every page", wrong.length === 0 && t.includes("END-MARKER"), `${wrong.length}: ${wrong.slice(0, 10).join(" ")}`);
    const joined = t.split("\n").filter((l) => /const\s*c\d{3}.*const/.test(l));
    check("ws: every code line on its own", joined.length === 0, joined.slice(0, 3).join(" | "));
  },
  ws2: (r) => {
    check("ws2: a blank after each call of a note, where it was in the text", r.gluedCalls === 0 && r.notes.length === 240, `${r.gluedCalls} glued of ${r.notes.length}`);
    if (!hasPdftotext) return skip("ws2: every word apart from the next", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/ws2.pdf`, "-"], { encoding: "utf8" }).stdout;
    const num = (n) => String(n).padStart(3, "0");
    const want = [...Array.from({ length: 240 }, (_, i) => `n${num(i + 1)}`), ...Array.from({ length: 80 }, (_, i) => `NWS${num(i + 1)}`)];
    const wrong = want.filter((w) => (t.match(new RegExp(`\\b${w}\\b`, "g")) ?? []).length !== 3);
    check("ws2: every word apart from the next, and every note, with notes at the foot of the page", wrong.length === 0 && t.includes("END-MARKER"), `${wrong.length}: ${wrong.slice(0, 10).join(" ")}`);
  },
  tl: () => {
    if (!hasPdftotext) return skip("tl: every word of the tall rows in the PDF, once", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/tl.pdf`, "-"], { encoding: "utf8" }).stdout;
    const want = Array.from({ length: 10 }, (_, i) => ["E", "F"].flatMap((p) => Array.from({ length: 400 }, (_, w) => `${p}${i + 1}x${String(w + 1).padStart(3, "0")}`))).flat();
    const wrong = want.filter((w) => (t.match(new RegExp(`\\b${w}\\b`, "g")) ?? []).length !== 1);
    check("tl: every word of the tall rows in the PDF, once", wrong.length === 0 && t.includes("END-MARKER"), `${wrong.length}: ${wrong.slice(0, 10).join(" ")}`);
  },
  tf: (r) => {
    // 240 px wide, it shrinks with its column (max-width: 100 %): 121 px, as
    // in an auto table. Measured before it loaded, its column would collapse
    // to the cell padding.
    check("tf: an image in a table keeps its column", r.probes["tf-img"]?.width >= 100, JSON.stringify(r.probes["tf-img"]?.width));
    // Read from the PDF: text clipped off a page is still in the DOM.
    if (!hasPdftotext) return skip("tf: every word of the tables in the PDF", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/tf.pdf`, "-"], { encoding: "utf8" }).stdout;
    const count = (re) => (t.match(re) ?? []).length;
    const missing = [["B", 700], ["C", 700], ["E", 700], ["F", 700], ["G", 400]].flatMap(([p, n]) => Array.from({ length: n }, (_, i) => `${p}${String(i + 1).padStart(3, "0")}`))
      .filter((w) => count(new RegExp(`\\b${w}\\b`, "g")) !== 1);
    // Each long cell starts on the first page of the row: paged.js alone
    // sent every cell after the cut one whole to the next page.
    const first = t.split("\f").find((pg) => pg.includes("B001")) ?? "";
    const first2 = t.split("\f").find((pg) => /\bE001\b/.test(pg)) ?? "";
    check("tf: a row taller than a page fills each of its columns on each page", first.includes("C001") && /\bF001\b/.test(first2) && /\bG001\b/.test(first2), first.slice(0, 80) + " / " + first2.slice(0, 80));
    check("tf: every word of a row taller than a page, once", missing.length === 0, `${missing.length} missing or repeated: ${missing.slice(0, 12).join(" ")}`);
    check("tf: the last column of a table wider than the page", distinct(t, /WIDE-(\d)/g) === 6, t.match(/WIDE-\d/g)?.join(" "));
    check("tf: all rows of a long table, and what follows the tables", distinct(t, /COL-(\d+)/g) === 60 && ["DFIN", "APRES-HAUTE", "AVANT-HAUTE", "APRES-HAUTE-2", "APRES-PLIE", "END-MARKER"].every((w) => t.includes(w)));
  },
  tc: () => {
    if (!hasPdftotext) return skip("tc: every word of the cut cells in the PDF", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/tc.pdf`, "-"], { encoding: "utf8" }).stdout;
    const seen = new Map();
    for (const m of t.matchAll(/\bt(\d+)x(\d{3})\b/g)) seen.set(m[0], (seen.get(m[0]) ?? 0) + 1);
    const missing = Array.from({ length: 16 }, (_, i) => Array.from({ length: 600 }, (_, w) => `t${i + 1}x${String(w + 1).padStart(3, "0")}`)).flat()
      .filter((w) => seen.get(w) !== 1);
    check("tc: every word of the cut cells, once", missing.length === 0, `${missing.length} missing or repeated: ${missing.slice(0, 12).join(" ")}`);
    const lines = new Map();
    for (const m of t.matchAll(/\bq(\d+)l(\d{3})\b/g)) lines.set(m[0], (lines.get(m[0]) ?? 0) + 1);
    const lost = Array.from({ length: 16 }, (_, i) => Array.from({ length: 90 }, (_, l) => `q${i + 1}l${String(l + 1).padStart(3, "0")}`)).flat()
      .filter((w) => lines.get(w) !== 1);
    check("tc: every line of the cut code blocks, once", lost.length === 0, `${lost.length} missing or repeated: ${lost.slice(0, 12).join(" ")}`);
    check("tc: END-MARKER", t.includes("END-MARKER"));
  },
  rf: (r) => {
    // The fixture reaches the case: until 2.1 this branch never ran in a test.
    check("rf: a row moved to the next page after the overflow was removed", r.reflowed.length > 0, JSON.stringify(r.reflowed));
    const away = r.notes.filter((n) => n.call !== n.note);
    check("rf: each note at the foot of its call's page", r.notes.length === 162 && away.length === 0, `${r.notes.length} calls, away: ${JSON.stringify(away)}`);
    if (!hasPdftotext) return skip("rf: every row and note in the PDF, once", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/rf.pdf`, "-"], { encoding: "utf8" }).stdout;
    const want = [...Array.from({ length: 20 }, (_, i) => Array.from({ length: 8 }, (_, k) => [`RF-${i + 1}-${k + 1}`, `NRF-${i + 1}-${k + 1}`])).flat(2),
      ...[["P", 500], ["Q", 300], ["S", 400]].flatMap(([p, n]) => Array.from({ length: n }, (_, i) => `${p}${String(i + 1).padStart(3, "0")}`)),
      "NOTE-HAUTE-1", "NOTE-HAUTE-2", "APRES-HAUTE"];
    const wrong = want.filter((w) => (t.match(new RegExp(`(?<![\\w-])${w}(?![\\w-])`, "g")) ?? []).length !== 1);
    check("rf: every row and note in the PDF, once", wrong.length === 0 && t.includes("END-MARKER"), `${wrong.length}: ${wrong.slice(0, 12).join(" ")}`);
    // Haute: the long cell without a call starts with the row; the one with
    // calls, whole on the next page.
    const pages = t.split("\f"), first = pages.find((pg) => /\bP001\b/.test(pg)) ?? "";
    check("rf: a tall row's cell without a call is cut with the row, one with a call goes whole", /\bS001\b/.test(first) && !/\bQ001\b/.test(first), first.slice(0, 60));
  },
  fn: (r) => {
    const away = r.notes.filter((n) => n.call !== n.note);
    check("fn: each note at the foot of its call's page", r.notes.length === 29 && away.length === 0, `${r.notes.length} calls, away: ${JSON.stringify(away)}`);
    // The fixture reaches the cases: a call on the last line of its page, a note cut by a page.
    check("fn: a call on the last line of a page", r.notes.some((n) => n.gap < 16), JSON.stringify(r.notes.map((n) => n.gap)));
    check("fn: a note continued on the next page", r.noteSplits > 0);
    check("fn: no list of notes left", r.components[".footnotes li"] === 0);
    check("fn: a long note in a cell does not widen its column", r.probes["fn-td"]?.width < 120, JSON.stringify(r.probes["fn-td"]?.width));
    if (!hasPdftotext) return skip("fn: every word of every note in the PDF", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/fn.pdf`, "-"], { encoding: "utf8" }).stdout;
    const seen = new Map();
    for (const m of t.matchAll(/\b[fghk](?:\d+|t|l)w\d{2}\b/g)) seen.set(m[0], (seen.get(m[0]) ?? 0) + 1);
    const want = Array.from({ length: 24 }, (_, i) => Array.from({ length: 12 }, (_, w) => `f${i + 1}w${String(w + 1).padStart(2, "0")}`)).flat()
      .concat([["fl", 40], ["gl", 30], ["hl", 8], ["kl", 8], ["ft", 50], ["gt", 40]].flatMap(([p, n]) => Array.from({ length: n }, (_, w) => `${p}w${String(w + 1).padStart(2, "0")}`)));
    for (const m of t.matchAll(/\bfg\d{4}\b/g)) seen.set(m[0], (seen.get(m[0]) ?? 0) + 1);
    want.push(...Array.from({ length: 1200 }, (_, w) => `fg${String(w + 1).padStart(4, "0")}`));
    const missing = want.filter((w) => seen.get(w) !== 1);
    check("fn: every word of every note, once", missing.length === 0 && seen.size === want.length, `${missing.length} missing or repeated: ${missing.slice(0, 12).join(" ")}`);
    check("fn: END-MARKER, the last note, what follows a note taller than a page", ["END-MARKER", "FN-FIN", "APRES-GEANTE"].every((w) => t.includes(w)));
    check("fn: no return arrow", !t.includes("\u21a9"));
    check("fn: a note called in a table header printed once, the repeated header without it",
      (t.match(/FN-TH/g) ?? []).length === 1 && r.repeated.some((h) => h.startsWith("COLH")) && r.repeatedNotes === 0,
      `${(t.match(/FN-TH/g) ?? []).length} ${r.repeatedNotes} ${JSON.stringify(r.repeated)}`);
  },
  fe: (r) => {
    check("fe: contents without the call", JSON.stringify(r.toc) === JSON.stringify(["Contexte", "Suite"]), JSON.stringify(r.toc));
    const titles = (r.structure?.outline ?? []).map((o) => o.title);
    check("fe: bookmarks without the call", titles.includes("Contexte") && !titles.some((t) => t.includes("[")), JSON.stringify(titles));
    if (!hasPdftotext) return skip("fe: labels and running header in the PDF", "pdftotext not found, install poppler");
    const zones = r.pages.map((_, i) => band("fe", i + 1, "top"));
    check("fe: {section} without the call", zones.includes("Contexte") && !zones.some((z) => z.includes("[")), JSON.stringify(zones));
    const t = spawnSync("pdftotext", ["-raw", `${dir}/fe.pdf`, "-"], { encoding: "utf8" }).stdout;
    check("fe: calls labelled by their note's number, no return arrow",
      t.includes("Contexte[1]") && (t.match(/appel\[2\]/g) ?? []).length === 2 && !t.includes("[2-1]") && !t.includes("\u21a9"), t.slice(0, 300));
  },
  fn2: (r) => {
    const away = r.notes.filter((n) => n.call !== n.note);
    check("fn2: six notes, the URL one among them, each on its call's page",
      r.notes.length === 6 && r.notes.filter((n) => n.url).length === 1 && away.length === 0, JSON.stringify(r.notes));
    check("fn2: contents without the note", JSON.stringify(r.toc) === JSON.stringify(["Contexte", "Suite"]), JSON.stringify(r.toc));
    const titles = (r.structure?.outline ?? []).map((o) => o.title);
    check("fn2: bookmarks without the note", titles.includes("Contexte") && !titles.some((t) => t.includes("NOTE")), JSON.stringify(titles));
    if (!hasPdftotext) return skip("fn2: the notes in the PDF", "pdftotext not found, install poppler");
    // string-set: in the margin box's generated content, read in the PDF.
    const zones = r.pages.map((_, i) => band("fn2", i + 1, "top"));
    check("fn2: {section} without the note", zones.includes("Contexte") && !zones.some((z) => z.includes("NOTE")), JSON.stringify(zones));
    const t = spawnSync("pdftotext", ["-raw", `${dir}/fn2.pdf`, "-"], { encoding: "utf8" }).stdout;
    const marks = [...t.matchAll(/^(\d+)\. ?(NOTE-[A-Z]+|https:\/\/example\.org\/source)/gm)].map((m) => `${m[1]} ${m[2]}`);
    check("fn2: one counter, the URL note among the others, a note called twice printed twice",
      JSON.stringify(marks) === JSON.stringify(["1 NOTE-TITRE", "2 NOTE-DEUX", "3 https://example.org/source", "4 NOTE-DEUX", "5 NOTE-LIGNE", "6 NOTE-FIN"]), JSON.stringify(marks));
    check("fn2: a web address in a note written in it", t.includes("(https://example.org/dans-la-note)"));
  },
  bk: (r) => {
    const p = r.probes;
    const clear = "rgba(0, 0, 0, 0)";
    check("bk: no table dress on a block (boxed borders, header rule)", p["bk-kv"]?.borderLeft === "0px" && p["bk-kv"]?.bg === clear
      && p["bk-card"]?.borderTop === "0px", JSON.stringify([p["bk-kv"], p["bk-card"]?.borderTop]));
    check("bk: a severity level takes its color", p["bk-sev"]?.bg === "rgb(122, 31, 31)", p["bk-sev"]?.bg);
    // The fixture reaches the cases, at the top of a page: a kv table and a
    // chip grid continued (rows whole, no title); a severity row, a cards row
    // and a cols row moved whole, the last with its title; a lead and a memo
    // cut in their text; a card taller than a page cut in its text.
    const starts = r.pages.map((pg) => pg.text);
    const reached = {
      kv: /^LIBELLÉ [2-8] b\d+r/, codes: /^C\d+ b\d+x/, severity: /^(CRITIQUE|ÉLEVÉE|MODERATE) \d/, cols: /^COLONNES ÉLEVÉ/,
      cards: /^E LABEL/, lead: /^b\d+lw/, memo: /^b\d+mw/, giantCard: /^g1c1w/,
    };
    const missed = Object.entries(reached).filter(([, re]) => !starts.some((t) => re.test(t))).map(([k]) => k);
    check("bk: every kind of block continued at the top of a page", missed.length === 0, missed.join(","));
    if (!hasPdftotext) return skip("bk: every word of the blocks in the PDF", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/bk.pdf`, "-"], { encoding: "utf8" }).stdout;
    const seen = new Map();
    for (const m of t.matchAll(/\b([bg]\d+[a-z]?\d*[a-z]?\d*w\d{3,4})\b/g)) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
    const tag = (pre, n) => Array.from({ length: n }, (_, w) => `${pre}w${String(w + 1).padStart(3, "0")}`);
    const expected = Array.from({ length: 35 }, (_, k) => {
      const i = k + 1, b = `b${i}`;
      return [
        () => [1, 2, 3, 4, 5, 6, 7, 8].flatMap((row) => tag(`${b}r${row}`, 12)),
        () => Array.from({ length: 16 }, (_, c) => tag(`${b}x${c + 1}`, 4)).flat(),
        () => [...tag(`${b}c1`, 40), ...tag(`${b}c2`, 20), ...tag(`${b}c3`, 20)],
        () => [1, 2, 3].flatMap((row) => tag(`${b}s${row}`, 40)),
        () => [...tag(`${b}k1`, 60), ...tag(`${b}k2`, 60)],
        () => tag(`${b}l`, 150),
        () => tag(`${b}m`, 150),
      ][k % 7]();
    }).flat().concat(tag("g1c1", 1400), tag("g1c2", 20), tag("g1c3", 20), tag("g2", 1400), tag("g3", 10), tag("g4", 1400));
    const missing = expected.filter((w) => seen.get(w) !== 1);
    check("bk: every word of every block, once", missing.length === 0, `${missing.length} missing or repeated: ${missing.slice(0, 12).join(" ")}`);
    check("bk: what follows the giant rows", ["GEANTS", "APRES-CARTE", "APRES-KV", "APRES-SEV", "END-MARKER"].every((w) => t.includes(w)));
  },
  bk2: (r) => {
    check("bk2: a kv row is never striped", r.probes["bk2-tr"]?.bg === "rgba(0, 0, 0, 0)", r.probes["bk2-tr"]?.bg);
    const p = r.probes;
    check("bk2: a kv row without a label keeps its rule under the label", p["bk2-nolabel"]?.border === "1px", JSON.stringify(p["bk2-nolabel"]?.border));
    check("bk2: a cards grid on two rows, the padding cell bare, the third card apart from the first row",
      p["bk2-pad"]?.shadow === "none" && /^rgb\(51, 51, 51\) 0px 3px 0px 0px inset/.test(p["bk2-card3"]?.shadow ?? "") && p["bk2-card3"]?.borderTop !== "0px",
      JSON.stringify([p["bk2-pad"]?.shadow, p["bk2-card3"]?.shadow, p["bk2-card3"]?.borderTop]));
  },
  bk3: (r) => {
    // Minimal's card colors, not its grey palette (#222222, #555555).
    const top = (n) => (r.probes[`bk3-card${n}`]?.shadow ?? "").match(/^(rgb\([^)]*\)) 0px 3px/)?.[1];
    check("bk3: Minimal's cards take its own three colors", top(1) === "rgb(34, 34, 34)" && top(2) === "rgb(79, 109, 138)" && top(3) === "rgb(181, 84, 28)",
      JSON.stringify([1, 2, 3].map(top)));
  },
  blk: (r) => {
    const p = r.probes;
    check("blk: kv label in the accent color, small caps", p["blk-label"]?.color === "rgb(181, 84, 28)" && p["blk-label"]?.transform === "uppercase",
      JSON.stringify(p["blk-label"]));
    // A color-mix() is reported in color(srgb r g b), fractions of 1.
    const rule = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)\) 0px 3px 0px 0px inset/.exec(p["blk-card2"]?.shadow ?? "");
    check("blk: the middle card's rule in the primary color lightened (#608096)",
      !!rule && [96, 128, 150].every((v, k) => Math.abs(Number(rule[k + 1]) * 255 - v) < 1), p["blk-card2"]?.shadow);
    check("blk: moderate severity color", p["blk-moderate"]?.bg === "rgb(79, 109, 138)", p["blk-moderate"]?.bg);
    // The reference (page 7): the code's whole cell in the surface color, the code itself bare.
    check("blk: a source code fills its cell, tinted", p["blk-code-cell"]?.beforeBg === "rgb(243, 233, 220)"
      && p["blk-chip"]?.bg === "rgba(0, 0, 0, 0)", JSON.stringify([p["blk-code-cell"]?.beforeBg, p["blk-chip"]?.bg]));
    const t = all(r.pages);
    check("blk: every block of the note", ["Brightwater Yards did not suffer", "CONFIDENCE LEVEL", "CLIENT FILES", "No intrusive action",
      "ESTABLISHED", "IPO", "CRITICAL 01", "MODERATE 06", "PRIORITY 1: IMMEDIATE", "REDUCE THE OPEN-SOURCE EXPOSURE"].every((w) => t.includes(w)), t.slice(0, 300));
  },
  ap: (r) => {
    const titles = ["Harbour Logistics Ltd", "Østerhavn Shipping AS", "Clara Voss", "Ines Morel", "Tomas Brandt"];
    const opening = r.pages.find((p) => p.heads.includes("Annexes"));
    check("ap: the first appendix under the appendices' title", opening?.heads[1] === titles[0], JSON.stringify(opening?.heads));
    const starts = r.pages.filter((p) => p.heads.some((h) => titles.includes(h)));
    check("ap: each appendix starts a page, title first",
      titles.every((t) => starts.some((p) => p.heads[0] === t || (p.heads[0] === "Annexes" && p.heads[1] === t))), JSON.stringify(starts.map((p) => p.heads)));
    check("ap: no forced break inside an appendix", (r.appendixBreaks ?? ["?"]).length === 0, JSON.stringify(r.appendixBreaks));
    // {section} is drawn by the margin box's content: read in the PDF.
    const clara = r.pages.findIndex((p) => p.heads.includes("Clara Voss"));
    check("ap: the header shows the appendix, not its headings",
      r.pages[clara + 1]?.heads[0] === "Events" && band("ap", clara + 2, "top") === "Clara Voss", `${r.pages[clara + 1]?.heads} / ${band("ap", clara + 2, "top")}`);
    const outline = (r.structure.outline ?? []).map((e) => `${e.level}:${e.title}`);
    check("ap: bookmarks: the appendices under their title, not their headings",
      outline.includes("1:Annexes") && titles.every((t) => outline.includes(`2:${t}`)) && !outline.some((e) => /Relations|Events/.test(e)), JSON.stringify(outline));
    check("ap: contents list the appendices, not their headings",
      r.toc.join("|").includes(["Annexes", ...titles].join("|")) && !r.toc.some((t) => /Relations|Events/.test(t)), r.toc.join(" | "));
    check("ap: links to appendices and headings, others text",
      r.structure.links.filter((h) => h.startsWith("#rh-appendix-")).length >= 10 && !all(r.pages).includes("Nowhere.md"), JSON.stringify(r.structure.links));
  },
  s1: (r) => specimenComplete("s1", r),
  sp: (r) => specimenProduct("sp", r),
  "sp-full": (r) => {
    specimenProduct("sp-full", r);
    check("sp-full: cover, then contents", r.pages[0]?.cover && r.toc.length >= 4, `${r.toc.length} entries`);
    check("sp-full: figure captioned", r.pages.some((p) => p.text.includes("Figure 1. Crane moves per week")));
  },
  "sp-fn": (r) => {
    specimenProduct("sp-fn", r, true);
    check("sp-fn: no list of notes left", r.components[".footnotes li"] === 0);
    const away = r.notes.filter((n) => n.call !== n.note);
    check("sp-fn: its note and its web addresses each at the foot of their call's page",
      r.notes.length >= 2 && r.notes.some((n) => !n.url) && away.length === 0, JSON.stringify(r.notes));
    if (!hasPdftotext) return skip("sp-fn: the note in the PDF", "pdftotext not found, install poppler");
    const t = spawnSync("pdftotext", ["-raw", `${dir}/sp-fn.pdf`, "-"], { encoding: "utf8" }).stdout;
    check("sp-fn: the note in the PDF, without its return arrow", t.includes("Port performance indicators") && !t.includes("\u21a9"));
  },
  "sp-minimal": (r) => specimenProduct("sp-minimal", r),
  "sp-dossier": (r) => specimenProduct("sp-dossier", r),
  "sp-report": (r) => specimenProduct("sp-report", r),
  "sp-academic": (r) => specimenProduct("sp-academic", r),
  "sp-memo": (r) => specimenProduct("sp-memo", r),
  pa: () => samePagesAs("pa", "pa-b"),
  pd: () => samePagesAs("pd", "pd-b"),
  s2: (r) => specimenComplete("s2", r),
  s3: (r) => specimenComplete("s3", r),
  ...Object.fromEntries(["minimal", "dossier", "report", "academic", "memo"].map((id) => [`b-${id}`, (r) => specimenComplete(`b-${id}`, r)])),
};

/**
 * The text printed in the top or bottom margin of a page, read from the PDF:
 * counters and string() are pseudo-element content, which innerText never
 * sees. The fixtures using it are A4 portrait with 25 mm top and bottom
 * margins (71 pt).
 */
function band(name, page, where) {
  const y = where === "top" ? 0 : 842 - 71;
  const out = spawnSync("pdftotext", ["-f", `${page}`, "-l", `${page}`, "-x", "0", "-y", `${y}`, "-W", "595", "-H", "71", "-layout", `${dir}/${name}.pdf`, "-"], { encoding: "utf8" });
  return out.stdout.replace(/\s+/g, " ").trim();
}

/**
 * Every pixel along the edges of each page, and one in the left margin at
 * mid-height, has the color `want(pageIndex)` gives: a page background must
 * reach the edges of the sheet. `{ rgb, edges: false }`: that pixel alone.
 */
function sheetColors(name, r, want) {
  if (!hasPdftoppm()) return skip(`${name}: page color up to the edges`, "pdftoppm not found, install poppler");
  const imgs = rasterize(`${dir}/${name}.pdf`);
  check(`${name}: ${r.pages.length} pages rasterized`, imgs.length === r.pages.length, `${imgs.length}`);
  const wrong = imgs.flatMap(({ w, h, rgb }, i) => {
    const spec = want(i);
    const [R, G, B] = Array.isArray(spec) ? spec : spec.rgb;
    const edges = Array.isArray(spec) || spec.edges !== false;
    const px = (x, y) => rgb.subarray((y * w + x) * 3, (y * w + x) * 3 + 3);
    const off = (x, y) => { const p = px(x, y); return Math.abs(p[0] - R) > 2 || Math.abs(p[1] - G) > 2 || Math.abs(p[2] - B) > 2; };
    const edge = [];
    if (edges) {
      for (let x = 0; x < w; x++) edge.push([x, 0], [x, h - 1]);
      for (let y = 0; y < h; y++) edge.push([0, y], [w - 1, y]);
    }
    edge.push([4, h >> 1]);
    const bad = edge.filter(([x, y]) => off(x, y));
    return bad.length ? [`p${i + 1}: ${bad.length} px, e.g. ${bad[0]} = ${[...px(...bad[0])]}`] : [];
  });
  check(`${name}: page color up to the edges of every page`, wrong.length === 0, wrong.join("; "));
}

/** Page 1 is the cover alone, then each page starts with the given text. */
function coverThenBody(name, r, starts) {
  check(`${name}: ${starts.length + 1} pages`, r.pages.length === starts.length + 1, `${r.pages.length}`);
  check(`${name}: the cover alone on page 1`, r.pages[0]?.cover && r.pages[0]?.text === "Doc", r.pages[0]?.text.slice(0, 40));
  starts.forEach((s, i) => check(`${name}: page ${i + 2} starts with ${s}`, (r.pages[i + 1]?.text ?? "").startsWith(s), r.pages[i + 1]?.text.slice(0, 40)));
}

/**
 * A band or minimal cover: page 1 holds the cover alone, with `has` in it and
 * no header or footer; each next page starts with the next of `starts`; the
 * cover title is the first bookmark; the header is back from page 2.
 */
function coverPage(name, r, title, starts, has) {
  const p1 = r.pages[0] ?? { text: "" };
  check(`${name}: ${starts.length + 1} pages`, r.pages.length === starts.length + 1, `${r.pages.length}`);
  check(`${name}: page 1 is the cover`, p1.cover && has.every((h) => p1.text.includes(h)), `${has.filter((h) => !p1.text.includes(h)).join(",")} | ${p1.text.slice(0, 80)}`);
  check(`${name}: no header or footer on the cover`, Object.values(p1.margins ?? {}).every((t) => t === ""), JSON.stringify(p1.margins));
  starts.forEach((s, i) => check(`${name}: page ${i + 2} starts with ${s}`, (r.pages[i + 1]?.text ?? "").startsWith(s), r.pages[i + 1]?.text.slice(0, 40)));
  const o = r.structure?.outline?.[0];
  check(`${name}: the cover title is the first bookmark`, o?.level === 1 && o?.page === 1 && o?.title.startsWith(title), JSON.stringify(o));
  if (hasPdftotext) check(`${name}: header from page 2`, band(name, 2, "top").includes("RUN-HEAD"), band(name, 2, "top"));
}

const TRANSPARENT = "rgba(0, 0, 0, 0)";
const ACCENT = "rgb(196, 92, 38)";

/**
 * v1, v2: component variants. Each probed element matches its variant; the
 * markers the variants leave alone are left alone; the long numbered list is
 * split across pages, numbered right (read from the PDF: ::before content is
 * not in innerText) and never numbered twice.
 */
function variants(name, r, expect) {
  const p = r.probes;
  const t = all(r.pages);
  check(`${name}: END-MARKER and all 30 items`, t.includes("END-MARKER") && distinct(t, /ITEM-(\d+)/g) === 30);
  for (const [probe, ok] of Object.entries(expect)) check(`${name}: ${probe} variant`, !!p[probe] && ok(p[probe]), JSON.stringify(p[probe]));
  check(`${name}: nested list, footnotes and task list keep their markers`,
    p["nested-li"]?.list === "decimal" && p["nested-li"]?.before === "none" && p["fn-li"]?.list === "decimal" && p["fn-li"]?.before === "none"
    // A bulleted task item has no bullet (its checkbox stands in for it, 2.0), whatever the variant.
    && p["task-li"]?.list === "none", JSON.stringify([p["nested-li"], p["fn-li"], p["task-li"]].map((x) => x && [x.list, x.before])));
  // As in Obsidian's reading view: a bulleted task's box in the bullet's place,
  // a numbered task keeps its number (here the variant's) and its box after it.
  check(`${name}: task boxes, bulleted in the bullet's place, numbered after the number`,
    p["utask-box"]?.inLi < 0 && p["otask-box"]?.inLi >= 0 && p["otask-li"]?.before !== "none" && p["otask-li"]?.list === "none",
    JSON.stringify({ utask: p["utask-box"]?.inLi, otask: p["otask-box"]?.inLi, num: p["otask-li"]?.before }));
  const items = r.olItems ?? [];
  const cont = items.filter(([, split]) => split);
  check(`${name}: the list is split inside an item`, cont.length > 0, JSON.stringify(items.map(([n, s]) => `${n}${s ? "+" : ""}`)));
  check(`${name}: a split item's continuation has no number`, cont.every(([, , before]) => before === "none" || before === "normal"), JSON.stringify(cont));
  check(`${name}: every other item has one`, items.filter(([, split]) => !split).every(([, , before]) => before !== "none" && before !== "normal"));
  if (!hasPdftotext) return skip(`${name}: list numbers`, "no pdftotext");
  const lines = spawnSync("pdftotext", ["-layout", `${dir}/${name}.pdf`, "-"], { encoding: "utf8" }).stdout.split("\n");
  const numbered = (label, n) => lines.some((l) => new RegExp(`^\\s*${n}\\s+${label}-${n}\\b`).test(l));
  const wrong = [...Array.from({ length: 30 }, (_, i) => ["ITEM", i + 1]), ["START", 5], ["START", 6]].filter(([l, n]) => !numbered(l, n));
  check(`${name}: list numbers continue across pages, start="5" kept`, wrong.length === 0, JSON.stringify(wrong));
}

/**
 * Dot leaders: each TOC entry ends its last line with the page of its
 * heading, read from the PDF (the number is pseudo-element content). A
 * wrapped entry has its number on its last line.
 */
function tocPages(name, r, entries) {
  if (!hasPdftotext) return skip(`${name}: TOC page numbers`, "no pdftotext");
  const pages = spawnSync("pdftotext", ["-layout", `${dir}/${name}.pdf`, "-"], { encoding: "utf8" }).stdout.split("\f");
  const tocPage = r.pages.findIndex((p) => p.text.startsWith("Sommaire") || p.text.startsWith("Table of Contents") || p.text.startsWith("Contents"));
  const lines = (pages[tocPage] ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const wrong = entries.filter((e) => {
    const page = r.pages.findIndex((p, i) => i !== tocPage && p.heads.some((h) => h.includes(e))) + 1;
    const at = lines.findIndex((l) => l.includes(e.slice(0, 20)));
    const end = lines.slice(at, at + 3).find((l) => /\s\d+$/.test(l));
    return at < 0 || !end || !new RegExp(`[^\\d]${page}$`).test(end);
  });
  check(`${name}: each TOC entry ends with its page`, wrong.length === 0, `${wrong.join(" | ")}\n${lines.join("\n")}`);
}

/** Every component of the specimen reached the PDF. */
function specimenComplete(name, r) {
  const t = all(r.pages);
  const types = ["note", "abstract", "tldr", "info", "todo", "tip", "important", "success", "done", "question", "faq", "warning", "attention", "failure", "missing", "danger", "error", "bug", "example", "quote", "cite"];
  const missing = types.filter((x) => !t.includes(`Contenu du callout ${x}.`));
  check(`${name}: all ${types.length} callout types`, missing.length === 0, missing.join(","));
  for (const m of ["Ligne 6", "commentaire", "Callout dans un callout.", "Texte sous un titre de niveau quatre.", "Une note de bas de page."]) check(`${name}: ${m}`, t.includes(m));
}

/**
 * The theme editor's specimen (src/specimen.ts): every component it carries is
 * in the laid-out document, shaped (the blocks are tables or boxes, not
 * callouts), and it stays a few pages long, so a layout change repaginates fast.
 */
function specimenProduct(name, r, foot = false) {
  // Footnotes at the foot of the page: no list at the end, nor its rule.
  const want = { ".rh-lead": 1, ".rh-memo": 1, ".rh-kv": 2, ".rh-kv-code": 6, ".rh-cards": 1, ".rh-cols": 1, ".rh-severity": 4,
    ".mermaid svg": 1, "img": 1, ".footnotes li": foot ? 0 : 1, "table:not(.rh-block-table)": 1, "pre": 1, ".callout": 3, ".task-list-item": 2, "blockquote": 1, "h4": 1, "hr": 1 };
  const missing = Object.entries(want).filter(([sel, n]) => (r.components?.[sel] ?? 0) < n).map(([sel, n]) => `${sel} ${r.components?.[sel] ?? 0}/${n}`);
  check(`${name}: every component of the specimen laid out`, missing.length === 0, missing.join(", "));
  const text = r.pages.map((p) => p.text).join(" ");
  const words = ["Throughput at the harbour", "Period", "Established", "Hypothesis", "rail operator", "Structural", "Rail spur.", "Records.",
    "waiting_time", "Customs gate", "Rail operator's figures confirmed", "nobody was there", ...(foot ? [] : ["Port performance indicators"])];
  // Labels may be in capitals (text-transform shows in innerText).
  const lost = words.filter((w) => !text.toLowerCase().includes(w.toLowerCase()));
  check(`${name}: specimen text complete`, lost.length === 0, lost.join(", "));
  check(`${name}: no Obsidian default block title, no copy button`, !/\b(Kv|Cards|Cols|Severity|Lead|Memo|Copy)\b/.test(text),
    (text.match(/\b(Kv|Cards|Cols|Severity|Lead|Memo|Copy)\b/g) ?? []).join(" "));
  // From the page the body starts on (the lead), after any cover and contents.
  const body = r.pages.length - r.pages.findIndex((p) => p.text.includes("Throughput at the harbour"));
  check(`${name}: a few pages (${r.pages.length}, ${body} of body)`, body >= 2 && body <= 5);
}

/**
 * The live preview's paint path: `name`, laid out under one theme and painted
 * in place with another, prints the same pages as `twin`, built from scratch
 * with the other theme.
 */
function samePagesAs(name, twin) {
  if (!hasPdftoppm()) return skip(`${name}: pages identical to ${twin}`, "no pdftoppm");
  if (!existsSync(`${dir}/${twin}.pdf`)) return check(`${name}: ${twin} rendered`, false);
  const a = rasterize(`${dir}/${twin}.pdf`);
  const b = rasterize(`${dir}/${name}.pdf`);
  const bad = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = diffPage(a[i], b[i]);
    if (!d) continue;
    bad.push(d.size ? `p${i + 1} size/missing` : `p${i + 1} ${d.count}px in [${d.box.join(",")}]`);
    mkdirSync(`${dir}/diff`, { recursive: true });
    writeDiffPng(`${dir}/diff/${name}-vs-${twin}-p${i + 1}.png`, a[i], b[i]);
  }
  check(`${name}: painted in place, pages identical to ${twin} built from scratch (${b.length} pages)`, bad.length === 0, bad.join("; "));
}

/** Pixel and structure comparison of `name` with its reference build (--against). */
async function compareWithRef(browser, name, current) {
  const refHtml = `${refDir}/${name}.html`;
  // A fixture of something the reference does not have (a built-in theme).
  if (!existsSync(refHtml)) return console.log(`INFO  ${name}: not built by the reference`);
  // The nonce is also quoted in the page script's load-error filter (1.4), and
  // each build writes paged.js next to its own HTML.
  const strip = (f) => readFileSync(f, "utf8")
    .replace(/nonce-[A-Za-z0-9+/=_-]+|nonce="[^"]*"|nonce === "[^"]*"/g, "nonce")
    .replace(/file:\/\/[^"]*\/paged\.polyfill\.js/g, "paged.js");
  const htmlSame = strip(refHtml) === strip(`${dir}/${name}.html`);
  if (sameHtml) check(`${name}: HTML identical to ref`, htmlSame);
  else if (!htmlSame) console.log(`INFO  ${name}: HTML differs from ref`);

  const ref = await browser.render(refHtml, { inspect: INSPECT, timeoutMs: STALLS[name], afterLayout: afterLayoutOf(name) });
  if (!ref.pdf) return check(`${name}: ref rendered`, false);
  // Anchors, TOC targets, bookmarks, displayed URLs, link and image targets.
  const a0 = ref.data?.structure ?? {}, b0 = current?.structure ?? {};
  const keys = [...new Set([...Object.keys(a0), ...Object.keys(b0)])];
  const changed = keys.filter((k) => JSON.stringify(a0[k]) !== JSON.stringify(b0[k]));
  check(`${name}: anchors, TOC, bookmarks, URLs, images identical to ref`, changed.length === 0,
    changed.map((k) => {
      const x = a0[k] ?? [], y = b0[k] ?? [];
      const i = Array.isArray(x) ? x.findIndex((v, j) => JSON.stringify(v) !== JSON.stringify(y[j])) : -1;
      return `${k}${i >= 0 ? `[${i}]: ${JSON.stringify(x[i])} -> ${JSON.stringify(y?.[i])}` : ""}`;
    }).join("; "));
  writeFileSync(`${refDir}/${name}.pdf`, ref.pdf);
  const a = rasterize(`${refDir}/${name}.pdf`);
  const b = rasterize(`${dir}/${name}.pdf`);
  const bad = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = diffPage(a[i], b[i]);
    if (!d) continue;
    bad.push(d.size ? `p${i + 1} size/missing` : `p${i + 1} ${d.count}px in [${d.box.join(",")}]`);
    mkdirSync(`${dir}/diff`, { recursive: true });
    writeDiffPng(`${dir}/diff/${name}-p${i + 1}.png`, a[i], b[i]);
  }
  check(`${name}: pixels identical to ref (${a.length} -> ${b.length} pages)`, bad.length === 0, bad.join("; "));
}

/** C3: every page past the cover reads "k / N" in its footer, N the real total. */
function footerTotals(name, r, from = 2) {
  if (!hasPdftotext) return skip(`${name}: footer page totals`, "pdftotext not found, install poppler");
  const out = spawnSync("pdftotext", ["-layout", `${dir}/${name}.pdf`, "-"], { encoding: "utf8" });
  const pdfPages = out.stdout.split("\f").filter((_, i, a) => i < a.length - 1 || a[i].trim());
  const n = r.pages.length;
  check(`${name}: PDF has ${n} pages`, pdfPages.length === n, `${pdfPages.length}`);
  const wrong = [];
  // pdftotext drops the spaces of the small footer font: "2/6".
  for (let k = from; k <= n; k++) if (!new RegExp(`\\b${k}\\s*/\\s*${n}\\b`).test(pdfPages[k - 1] ?? "")) wrong.push(k);
  check(`${name}: footer reads "k / ${n}" on pages ${from} to ${n}`, wrong.length === 0, `wrong on pages ${wrong.join(",")}`);
}

/**
 * Fixtures that are not expected to finish. x3 puts the payload where only the
 * `</` guard of assembleDocument() can stop it (fontFaceCss is generated by the
 * plugin, never validated). The guard holds, but what is left is a stray token
 * right before `@page`, which swallows that rule, and paged.js then never
 * signals the end. Any bare token there does it (`x` alone), `x{}` does not.
 * Unreachable from a theme or a note, so only the injection is checked.
 */
const STALLS = { x3: 8000 };

/** Fixtures expected to fail fast, with this status and first error. Not compared with --against. */
const FAILS = {
  nopaged: ["error", "paged.js failed to load"],
  tr: ["truncated", "the layout stopped before the end of the document"],
};

/** Pages 2+ of a cover + TOC document: "[]" until the page holding `heading`, "[heading]" from there. */
function sectionTops(name, r, heading) {
  if (!hasPdftotext) return skip(`${name}: {section} ignores cover and TOC titles`, "pdftotext not found, install poppler");
  const top = r.pages.map((_, i) => band(name, i + 1, "top"));
  const from = r.pages.findIndex((p, i) => i > 1 && p.text.includes(heading));
  const want = top.map((_, i) => (i === 0 ? "" : i < from ? "[]" : `[${heading}]`));
  check(`${name}: {section} ignores cover and TOC titles`, from > 1 && JSON.stringify(top) === JSON.stringify(want), `${JSON.stringify(top)} want ${JSON.stringify(want)}`);
}

const names = only.length ? only : ["a", "c", "d", "d2", "e0", "e4", "f", "x2", "x3", "w", "csp", "s1", "s2", "s3", "h", "t", "t2", "t3", "t4", "m", "z", "z2", "z3", "z4", "z5", "c1", "c2", "c3", "c4", "c5", "v1", "v2", "k1", "k2", "cap", "ks", "th", "rh", "tf", "tl", "tc", "ws", "ws2", "fn", "fn2", "rf", "fe", "fu", "hy", "td", "tr", "cc", "pb", "pb2", "dos", "dtr", "bk", "bk2", "blk", "b-minimal", "b-dossier", "b-report", "b-academic", "b-memo", "pa-b", "pa", "pd-b", "pd", "sp", "sp-full", "sp-fn", "sp-minimal", "sp-dossier", "sp-report", "sp-academic", "sp-memo", "nopaged"];
// A live-preview fixture is compared with its "-b" twin: render that first.
for (const n of ["pa", "pd"]) {
  const i = names.indexOf(n);
  if (i >= 0 && !names.includes(`${n}-b`)) names.splice(i, 0, `${n}-b`);
}
// "tiles": the editor's gallery tiles, captured on screen after the fixtures.
const withTiles = !only.length || names.includes("tiles");
if (names.includes("tiles")) names.splice(names.indexOf("tiles"), 1);
const unknown = names.filter((n) => !existsSync(`${dir}/${n}.html`));
if (unknown.length) {
  console.error(`Unknown fixture(s): ${unknown.join(", ")}`);
  process.exit(1);
}

const updated = [];
const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : {};

await withChrome(async (browser) => {
  for (const name of names) {
    const stalls = name in STALLS;
    const r = await browser.render(`${dir}/${name}.html`, { inspect: INSPECT, timeoutMs: STALLS[name], afterLayout: afterLayoutOf(name), clicks: pickOf(name) });
    if (name in PICKS) {
      // A missing script or a page never laid out must not skip the clicks in silence.
      if (r.picks) checkPicks(name, r.picks);
      else check(`${name}: clicks ran`, false, existsSync(`${dir}/${name}.pick.js`) ? `state ${JSON.stringify(r.state)}` : `no ${name}.pick.js`);
    }
    if (r.pdf) writeFileSync(`${dir}/${name}.pdf`, r.pdf);
    const pages = r.data?.pages ?? [];
    const res = { ...r.data, pages };
    if (name in FAILS) {
      const [status, msg] = FAILS[name];
      const first = String(r.errors[0]?.msg ?? "");
      check(`${name}: reports ${status}, "${msg}" (${r.ms} ms)`, r.state?.status === status && first.startsWith(msg) && r.ms < 5000,
        `${JSON.stringify(r.state)} ${first}`);
      continue;
    }
    if (stalls) {
      // A page that failed to load would also leave __pwn unset: prove it loaded.
      check(`${name}: document loaded`, (res.body ?? "").includes("contenu confidentiel"), (res.body ?? "").slice(0, 80));
      check(`${name}: no injected script ran (render not expected to finish)`, res.pwn === null && res.pwn2 === null, `__pwn=${res.pwn} __pwn2=${res.pwn2}`);
      continue;
    }
    const failuresBefore = failures;
    if (refDir && r.pdf && !(name in FAILS)) await compareWithRef(browser, name, r.data);

    // Common checks: the render finishes cleanly, nothing is lost or blank,
    // and nothing from the document runs.
    check(`${name}: paged.js done (${r.ms} ms)`, r.state?.status === "done", JSON.stringify(r.state));
    check(`${name}: no render error`, r.errors.length === 0, JSON.stringify(r.errors));
    check(`${name}: PDF printed`, !!r.pdf);
    const blank = pages.flatMap((p, i) => (p.text ? [] : [i + 1]));
    check(`${name}: no blank page`, blank.length === 0, `pages ${blank.join(",")}`);
    const titleOnly = pages.flatMap((p, i) => (!p.cover && p.heads.length && p.text === p.heads.join(" ") ? [i + 1] : []));
    check(`${name}: no page holding a heading alone`, titleOnly.length === 0, `pages ${titleOnly.join(",")}`);
    check(`${name}: no heading, callout or block title, or table header left at the bottom of a page`, (res.stranded ?? []).length === 0, JSON.stringify(res.stranded));
    check(`${name}: a table continued on a page repeats its header`, (res.headless ?? []).length === 0, JSON.stringify(res.headless));
    check(`${name}: no table row crosses the bottom of its page`, (res.clipped ?? []).length === 0, JSON.stringify(res.clipped));
    check(`${name}: no bare text in a footnote area`, !res.noteBlanks, String(res.noteBlanks));
    check(`${name}: no text off the page`, (res.offPage ?? []).length === 0, JSON.stringify(res.offPage));
    check(`${name}: every link reaches something`, (res.deadLinks ?? []).length === 0, JSON.stringify(res.deadLinks));
    check(`${name}: no table wider than its page`, (res.wide ?? []).length === 0, JSON.stringify(res.wide));
    check(`${name}: a table keeps its column widths from page to page`, (res.columns ?? []).length === 0, JSON.stringify(res.columns));
    check(`${name}: no injected script ran`, res.pwn === null && res.pwn2 === null, `__pwn=${res.pwn} __pwn2=${res.pwn2}`);

    SPECS[name]?.(res);

    // Baseline: the body text of every page.
    const texts = pages.map((p) => p.text);
    if (update) {
      // Never record a render that fails its own checks.
      if (failures === failuresBefore) {
        baseline[name] = texts;
        updated.push(name);
      } else {
        console.log(`      ${name}: baseline NOT updated, fix the failures first`);
      }
    } else if (!baseline[name]) {
      check(`${name}: baseline`, false, "no baseline yet, run with --update");
    } else {
      const before = baseline[name];
      const diff = Math.max(before.length, texts.length);
      let first = -1;
      for (let i = 0; i < diff && first < 0; i++) if (before[i] !== texts[i]) first = i;
      check(`${name}: page text identical to baseline`, first < 0,
        first < 0 ? "" : `${before.length} -> ${texts.length} pages, first change on page ${first + 1}:\n        was: ${(before[first] ?? "(none)").slice(0, 160)}\n        now: ${(texts[first] ?? "(none)").slice(0, 160)}`);
    }
  }
  if (withTiles) await checkTiles(browser);
});

/**
 * The theme editor's gallery tiles (tests/render/current.ts), captured on
 * screen at the width the editor gives them. Each value of a gallery must
 * show: its tile differs from every other value's and from the empty tile.
 * index.html in tests/out/render/tiles/ lays them all out for review.
 */
async function checkTiles(browser) {
  const root = `${dir}/tiles`;
  if (!existsSync(`${root}/index.json`)) return check("tiles: built", false);
  const index = JSON.parse(readFileSync(`${root}/index.json`, "utf8"));
  const rows = [];
  for (const [theme, gals] of Object.entries(index)) {
    const empty = (await browser.screenshot(`${root}/${theme}/empty.html`)).png;
    const same = [], blank = [];
    let count = 0;
    for (const [key, values] of Object.entries(gals)) {
      const shots = [];
      for (const v of values) {
        const { png } = await browser.screenshot(`${root}/${theme}/${key}=${v}.html`);
        writeFileSync(`${root}/${theme}/${key}=${v}.png`, png);
        shots.push(png);
        count++;
        if (png.equals(empty)) blank.push(`${key}=${v}`);
      }
      for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) {
        if (shots[i].equals(shots[j])) same.push(`${key}: ${values[i]} = ${values[j]}`);
      }
      rows.push(`<tr><th>${theme}<br>${key}</th>${values.map((v) => `<td><img src="${theme}/${key}=${v}.png"><br>${v}</td>`).join("")}</tr>`);
    }
    check(`tiles (${theme}): ${count} tiles, none empty`, blank.length === 0, blank.join(", "));
    if (theme === "distinct") check(`tiles (${theme}): every value of a gallery looks different`, same.length === 0, same.join("; "));
    else if (same.length) console.log(`INFO  tiles (${theme}): alike by the theme's own values: ${same.join("; ")}`);
  }
  writeFileSync(`${root}/index.html`, `<!DOCTYPE html><meta charset="utf-8"><style>body{font:12px sans-serif}td,th{vertical-align:top;padding:4px;border:1px solid #ccc}img{width:240px}</style><table>${rows.join("\n")}</table>`);
}

if (update) {
  const sorted = Object.fromEntries(Object.keys(baseline).sort().map((k) => [k, baseline[k]]));
  writeFileSync(baselineFile, JSON.stringify(sorted, null, 1) + "\n");
  console.log(`\nbaseline.json updated (${updated.join(", ") || "nothing"})`);
}
console.log(failures === 0 ? `\nALL PASS${skipped ? ` (${skipped} skipped)` : ""}` : `\n${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
