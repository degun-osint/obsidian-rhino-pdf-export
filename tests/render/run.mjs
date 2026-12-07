// npm run test:render: render the fixtures with paged.js in headless Chrome,
// as pdf.ts does in Obsidian, and check the result.
//
//   npm run test:render                 # all fixtures
//   npm run test:render -- d e0         # some of them
//   npm run test:render -- --update     # rewrite baseline.json after an intended change
//
// Two kinds of checks:
// - assertions written from the bugs fixed in 1.3.4 (content kept, page counts,
//   numbering, page totals, injection inert);
// - baseline.json: the body text of every page. Any change in layout shows up
//   here; review it, then --update if it is intended.
//
// macOS only for the page counts and the baseline (Georgia, Menlo). Needs
// Chrome (or CHROME_PATH), Node 22+, and pdftotext (poppler) for page totals.
// PDFs land in tests/out/render/ for a look.
import { spawnSync } from "child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { bundle, outDir, testsDir } from "../bundle.mjs";
import { withChrome } from "./chrome.mjs";

const args = process.argv.slice(2);
const update = args.includes("--update");
const only = args.filter((a) => !a.startsWith("--"));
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
      text: norm(c && c.innerText),
      heads: [...(c ? c.querySelectorAll("h1,h2,h3,h4,h5,h6") : [])].map((h) => norm(h.innerText)),
    };
  });
  const toc = [...document.querySelectorAll(".toc li")].map((li) => norm(li.innerText));
  return { pages, toc, body: norm(document.body && document.body.innerText), pwn: window.__pwn ?? null, pwn2: window.__pwn2 ?? null };
})()`;

const all = (pages) => pages.map((p) => p.text).join(" ");
const distinct = (text, re) => new Set([...text.matchAll(re)].map((m) => m[1])).size;
const bodyHeads = (pages) => pages.flatMap((p) => p.heads).filter((h) => !/^Table of Contents$/.test(h));

/** Fixture name -> its own checks, beyond the common ones. */
const SPECS = {
  a: (r) => {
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
};

/** C3: every page past the cover reads "k / N" in its footer, N the real total. */
function footerTotals(name, r) {
  if (!hasPdftotext) return skip(`${name}: footer page totals`, "pdftotext not found, install poppler");
  const out = spawnSync("pdftotext", ["-layout", `${dir}/${name}.pdf`, "-"], { encoding: "utf8" });
  const pdfPages = out.stdout.split("\f").filter((_, i, a) => i < a.length - 1 || a[i].trim());
  const n = r.pages.length;
  check(`${name}: PDF has ${n} pages`, pdfPages.length === n, `${pdfPages.length}`);
  const wrong = [];
  // pdftotext drops the spaces of the small footer font: "2/6".
  for (let k = 2; k <= n; k++) if (!new RegExp(`\\b${k}\\s*/\\s*${n}\\b`).test(pdfPages[k - 1] ?? "")) wrong.push(k);
  check(`${name}: footer reads "k / ${n}" on pages 2 to ${n}`, wrong.length === 0, `wrong on pages ${wrong.join(",")}`);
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

const names = only.length ? only : ["a", "c", "d", "d2", "e0", "e4", "f", "x2", "x3", "w", "csp"];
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
    const r = await browser.render(`${dir}/${name}.html`, { inspect: INSPECT, timeoutMs: STALLS[name] });
    if (r.pdf) writeFileSync(`${dir}/${name}.pdf`, r.pdf);
    const pages = r.data?.pages ?? [];
    const res = { ...r.data, pages };
    if (stalls) {
      // A page that failed to load would also leave __pwn unset: prove it loaded.
      check(`${name}: document loaded`, (res.body ?? "").includes("contenu confidentiel"), (res.body ?? "").slice(0, 80));
      check(`${name}: no injected script ran (render not expected to finish)`, res.pwn === null && res.pwn2 === null, `__pwn=${res.pwn} __pwn2=${res.pwn2}`);
      continue;
    }
    const failuresBefore = failures;

    // Common checks: the render finishes cleanly, nothing is lost or blank,
    // and nothing from the document runs.
    check(`${name}: paged.js done (${r.ms} ms)`, r.state?.status === "done", JSON.stringify(r.state));
    check(`${name}: no render error`, r.errors.length === 0, JSON.stringify(r.errors));
    check(`${name}: PDF printed`, !!r.pdf);
    const blank = pages.flatMap((p, i) => (p.text ? [] : [i + 1]));
    check(`${name}: no blank page`, blank.length === 0, `pages ${blank.join(",")}`);
    const titleOnly = pages.flatMap((p, i) => (!p.cover && p.heads.length && p.text === p.heads.join(" ") ? [i + 1] : []));
    check(`${name}: no page holding a heading alone`, titleOnly.length === 0, `pages ${titleOnly.join(",")}`);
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
});

if (update) {
  const sorted = Object.fromEntries(Object.keys(baseline).sort().map((k) => [k, baseline[k]]));
  writeFileSync(baselineFile, JSON.stringify(sorted, null, 1) + "\n");
  console.log(`\nbaseline.json updated (${updated.join(", ") || "nothing"})`);
}
console.log(failures === 0 ? `\nALL PASS${skipped ? ` (${skipped} skipped)` : ""}` : `\n${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
