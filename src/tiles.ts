import { buildTileHtml, buildTocHtml } from "./render";
import { fieldDef, THEME_KEYS, type PdfTheme, type ThemeKey } from "./schema";

/**
 * The theme editor's galleries: for a field whose values are a closed list
 * read by the stylesheet (a variant attribute or a map of CSS values), one
 * tile per value, each a small document showing what that value does to a
 * sample. See buildTileHtml() for what a tile is.
 *
 * The samples are written as Obsidian renders Markdown, like the specimen.
 * A field of this kind without a sample is caught by unit.test.ts: add one.
 */

export interface Gallery {
  key: ThemeKey;
  values: readonly string[];
}

const p = (text: string): string => `<p dir="auto">${text}</p>`;
const heading = (level: number, text: string): string =>
  `<h${level} data-heading="${text}" dir="auto">${text}</h${level}>`;
const callout = (type: string, title: string, inner: string, metadata = ""): string =>
  `<div class="callout" data-callout="${type}" data-callout-fold="" data-callout-metadata="${metadata}"><div class="callout-title" dir="auto"><div class="callout-icon"><svg></svg></div><div class="callout-title-inner">${title}</div></div><div class="callout-content">\n${inner}\n</div></div>`;

const HEADING_SAMPLE = (level: number): string =>
  heading(level, ["", "Harbour review", "Findings", "What changed", "A note on the figures"][level]) +
  p("Throughput fell by a fifth over the winter.");

const TABLE = `<table>
<thead><tr><th dir="auto">Site</th><th dir="auto" style="text-align: right;">Moves</th><th dir="auto">Status</th></tr></thead>
<tbody>
<tr><td dir="auto">Berth 4</td><td dir="auto" style="text-align: right;">312</td><td dir="auto">On schedule</td></tr>
<tr><td dir="auto">Berth 7</td><td dir="auto" style="text-align: right;">287</td><td dir="auto">Delayed</td></tr>
<tr><td dir="auto">Rail spur</td><td dir="auto" style="text-align: right;">96</td><td dir="auto">Suspended</td></tr>
</tbody>
</table>`;

const SAMPLES: Partial<Record<ThemeKey, (theme: PdfTheme) => string>> = {
  cardColors: () => callout("cards", "Confidence", `<ul>
<li dir="auto"><strong>E</strong> <em>Established</em> Confirmed twice.</li>
<li dir="auto"><strong>P</strong> <em>Probable</em> One source.</li>
<li dir="auto"><strong>H</strong> <em>Hypothesis</em> To be tested.</li>
</ul>`, "3"),
  // The list as buildHtml() writes it, numbers included; page numbers drawn
  // from data-page (no target-counter without paged.js).
  tocStyle: (theme) => buildTocHtml([
    { level: 2, text: "Summary", id: "t1", num: theme.numberHeadings ? "1. " : "" },
    { level: 2, text: "Findings", id: "t2", num: theme.numberHeadings ? "2. " : "" },
    { level: 3, text: "What changed", id: "t3", num: theme.numberHeadings ? "2.1 " : "" },
  ], { ...theme, tocDepth: "h3" }).replace(/<a href="#t(\d)">/g, (_m, n: string) => `<a href="#t${n}" data-page="${Number(n) + 2}">`),
  runningCase: () => `<div class="running-header-text">Harbour logistics review · Northwind Shipping</div>`,
  hyphenation: () => `<div style="width: 42mm;">${p("Interoperability of telecommunications infrastructure requires internationalisation of responsibilities.")}</div>`,
  listNumberStyle: () => `<ol>
<li data-item-num="1" dir="auto">Collect the gate logs.</li>
<li data-item-num="2" dir="auto">Match each truck to its vessel.</li>
<li data-item-num="3" dir="auto">Compare waiting times.</li>
</ol>`,
  bulletStyle: () => `<ul class="contains-task-list">
<li dir="auto">Fewer crane moves per hour
<ul>
<li dir="auto">two cranes out of service</li>
</ul>
</li>
<li dir="auto">More trucks waiting at the gate</li>
<li data-task="x" class="task-list-item is-checked" dir="auto"><input type="checkbox" class="task-list-item-checkbox" checked="">Interviews transcribed</li>
</ul>`,
  tableStyle: () => TABLE,
  tableHeader: () => TABLE,
  tableHeaderCase: () => TABLE,
  quoteStyle: () => `<blockquote dir="auto">\n${p("We stopped sending trains on Fridays because nobody was there to clear them.")}\n</blockquote>`,
  calloutStyle: () => callout("note", "Note", p("Weeks 3 and 4 include the storm closure.")),
  codeStyle: () => `<pre class="language-python"><code class="language-python is-loaded"><span class="token keyword">def</span> <span class="token function">waiting_time</span><span class="token punctuation">(</span>truck<span class="token punctuation">)</span><span class="token punctuation">:</span>
    <span class="token comment"># minutes at the gate</span>
    <span class="token keyword">return</span> truck<span class="token punctuation">.</span>wait</code><button class="copy-code-button">Copy</button></pre>`,
  ruleStyle: () => `${p("Three findings stand out.")}\n<hr>\n${p("Each can be fixed within the quarter.")}`,
};
for (const level of [1, 2, 3, 4]) {
  for (const field of ["Color", "Case", "Decoration"]) {
    SAMPLES[`h${level}${field}` as ThemeKey] = () => HEADING_SAMPLE(level);
  }
}

/** A field with a gallery: an enum the stylesheet reads, through a variant or a map. */
export function hasGallery(key: ThemeKey): boolean {
  const def = fieldDef(key);
  return def.kind === "enum" && (!!def.variant || !!def.css);
}

/** Every gallery, in registry order. */
export function galleries(): Gallery[] {
  return THEME_KEYS.filter(hasGallery).map((key) => {
    const def = fieldDef(key);
    return { key, values: def.kind === "enum" ? def.values : [] };
  });
}

/** Whether a sample is written for this field (unit.test.ts: every gallery has one). */
export function hasSample(key: ThemeKey): boolean {
  return key in SAMPLES;
}

/**
 * The tile of one value of a gallery field, under a theme: the theme with
 * that value, on the field's sample. `fontFaceCss` carries the vault's fonts,
 * as for an export. Empty for a field without a gallery.
 */
export function buildTile(theme: PdfTheme, key: ThemeKey, value: string, fontFaceCss = ""): string {
  const sample = SAMPLES[key];
  if (!sample || !hasGallery(key)) return "";
  const withValue: PdfTheme = { ...theme, [key]: value };
  return buildTileHtml(withValue, sample(withValue), { fontFaceCss, numbered: key !== "tocStyle" });
}
