import { buildHtml, coverInfoRows, makeDocVars, type RenderAssets } from "./render";
import type { PdfTheme } from "./schema";

/**
 * The theme editor's sample document: every component the stylesheet styles,
 * in a few pages, so that a theme can be judged and a layout change
 * repaginates quickly. The same document in the plugin and on the site.
 *
 * Written as Obsidian 1.15 renders Markdown (MarkdownRenderer.render), not as
 * Markdown: rendering it through Obsidian would let the user's own plugins
 * and snippets change it, and the site has no Obsidian. The content blocks
 * are callouts, shaped by blocks.ts like a note's; the callout icons are
 * empty, as print.css hides them. Fictitious organisations and people.
 *
 * Self-contained: the figure and the diagram are inline, nothing is loaded.
 */

export const SPECIMEN_TITLE = "Harbour logistics review";

/** As a note's frontmatter: the cover's info block and the {fm.…} variables read it. */
export const SPECIMEN_FRONTMATTER: Readonly<Record<string, string>> = {
  author: "J. Marlow",
  date: "2026-03-02",
  client: "Northwind Shipping",
  reference: "NW-0412",
  version: "1.2",
  status: "Final",
  classification: "Internal",
};

const callout = (type: string, title: string, inner: string, metadata = ""): string =>
  `<div class="callout" data-callout="${type}" data-callout-fold="" data-callout-metadata="${metadata}"><div class="callout-title" dir="auto"><div class="callout-icon"><svg></svg></div><div class="callout-title-inner">${title}</div></div><div class="callout-content">
${inner}
</div></div>`;

const list = (items: string[]): string => `<ul>\n${items.map((i) => `<li dir="auto">${i}</li>`).join("\n")}\n</ul>`;

/** A bar chart, as an image: what an embedded picture looks like, caption included. */
// URL-encoded rather than base64: the review of community plugins flags any
// `btoa`/`atob` call, and the markup is plain ASCII anyway.
const FIGURE = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="180" viewBox="0 0 480 180">' +
  '<rect width="480" height="180" fill="#f4f6f8"/>' +
  [42, 58, 51, 77, 96, 88, 120, 104].map((h, i) =>
    `<rect x="${30 + i * 55}" y="${150 - h}" width="34" height="${h}" fill="${i === 6 ? "#b5541c" : "#4f6d8a"}"/>`).join("") +
  '<line x1="20" y1="150" x2="460" y2="150" stroke="#555" stroke-width="1"/></svg>'
);

/** A diagram as Obsidian 1.15 draws one (svg.pele, labels in <text>). */
const DIAGRAM = `<div class="mermaid"><svg class="pele" xmlns="http://www.w3.org/2000/svg" width="440" height="110" viewBox="0 0 440 110">
<g font-family="sans-serif" font-size="13" text-anchor="middle">
<rect x="5" y="35" width="120" height="40" rx="6" fill="#eef2f7" stroke="#4f6d8a"/><text x="65" y="60">Collection</text>
<path d="M125 55 H160" stroke="#555" marker-end="url(#rh-arrow)"/>
<rect x="160" y="35" width="120" height="40" rx="6" fill="#eef2f7" stroke="#4f6d8a"/><text x="220" y="60">Analysis</text>
<path d="M280 55 H315" stroke="#555" marker-end="url(#rh-arrow)"/>
<rect x="315" y="35" width="120" height="40" rx="6" fill="#fbeee6" stroke="#b5541c"/><text x="375" y="60">Report</text>
</g>
<defs><marker id="rh-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#555"/></marker></defs>
</svg></div>`;

const TABLE_ROWS: [string, string, string, string][] = [
  ["Berth 4", "2026-01-12", "312", "On schedule"],
  ["Berth 7", "2026-01-19", "287", "Delayed"],
  ["North yard", "2026-02-03", "1 054", "On schedule"],
  ["Rail spur", "2026-02-10", "96", "Suspended"],
  ["Customs gate", "2026-02-24", "641", "On schedule"],
];

const BODY = `<h1 data-heading="${SPECIMEN_TITLE}" dir="auto">${SPECIMEN_TITLE}</h1>
${callout("lead", "Lead", `<p dir="auto"><strong>Throughput at the harbour fell by a fifth over the winter.</strong> The causes are known, two of them can be fixed within the quarter, and none of them is the weather.</p>`)}
<h2 data-heading="Summary" dir="auto">Summary</h2>
<p dir="auto">This review covers the eight weeks from 2026-01-05 to 2026-02-27. It draws on the terminal operating system, the gate logs and <strong>fourteen interviews</strong> with shift supervisors. Figures are <em>weekly averages</em> unless stated otherwise; the full data set is in the <a data-href="Annex A" href="Annex A" class="internal-link" target="_blank" rel="noopener nofollow">annex</a>, and the method follows the <a rel="noopener nofollow" class="external-link" href="https://example.org/port-method" target="_blank">published guidance</a>.<sup data-footnote-id="fnref-1-sp" class="footnote-ref" id="fnref-1-sp"><a href="#fn-1-sp" class="footnote-link">[1]</a></sup></p>
<p dir="auto">Three findings stand out. The rail spur was idle for <mark>nineteen days</mark>, the customs gate closed early on most Fridays, and the berth schedule still assumes the <del>2019</del> crane fleet. Each is tagged <a href="#logistics" class="tag" target="_blank" rel="noopener nofollow">#logistics</a> in the tracker, with the field <code>gate_close_time</code> as the main indicator.</p>
${callout("kv", "Scope", list([
  "<strong>Period</strong>: 2026-01-05 to 2026-02-27, eight weeks.",
  "<strong>Sites</strong>: berths 4 and 7, north yard, rail spur, customs gate.",
  "<strong>Sources</strong>: operating system exports, gate logs, interviews.",
]))}
<h2 data-heading="Findings" dir="auto">Findings</h2>
<h3 data-heading="What changed" dir="auto">What changed</h3>
<ul>
<li dir="auto">Fewer crane moves per hour
<ul>
<li dir="auto">two cranes out of service in January</li>
<li dir="auto">longer shift changes</li>
</ul>
</li>
<li dir="auto">More trucks waiting at the gate after 15:00</li>
<li dir="auto">No change in vessel arrivals</li>
</ul>
<ol>
<li dir="auto">Collect the gate logs for the period.</li>
<li dir="auto">Match each truck to its vessel call.
<ol>
<li dir="auto">Drop the duplicate entries.</li>
</ol>
</li>
<li dir="auto">Compare waiting times week by week.</li>
</ol>
<ul class="contains-task-list">
<li data-task="x" class="task-list-item is-checked" dir="auto"><input type="checkbox" class="task-list-item-checkbox" checked="">Interviews transcribed</li>
<li data-task="" class="task-list-item" dir="auto"><input type="checkbox" class="task-list-item-checkbox">Rail operator's figures confirmed</li>
</ul>
<h3 data-heading="In their words" dir="auto">In their words</h3>
<blockquote dir="auto">
<p dir="auto">We stopped sending trains on Fridays because nobody was there to clear them. It was never written down; everyone just knew.</p>
</blockquote>
<h4 data-heading="A note on the figures" dir="auto">A note on the figures</h4>
<p dir="auto">Moves are counted when the container leaves the crane, not when it is booked, which explains small gaps with the monthly report.</p>
${callout("note", "Note", `<p dir="auto">Weeks 3 and 4 include the storm closure of 2026-01-21; they are kept, and flagged.</p>`)}
<h2 data-heading="Evidence" dir="auto">Evidence</h2>
<table>
<thead><tr><th dir="auto">Site</th><th dir="auto">Week of</th><th dir="auto" style="text-align: right;">Moves</th><th dir="auto">Status</th></tr></thead>
<tbody>
${TABLE_ROWS.map(([a, b, c, d]) => `<tr><td dir="auto">${a}</td><td dir="auto">${b}</td><td dir="auto" style="text-align: right;">${c}</td><td dir="auto">${d}</td></tr>`).join("\n")}
</tbody>
</table>
<p dir="auto"><img alt="Figure 1. Crane moves per week" src="${FIGURE}"></p>
${DIAGRAM}
<pre class="language-python"><code class="language-python is-loaded"><span class="token keyword">def</span> <span class="token function">waiting_time</span><span class="token punctuation">(</span>truck<span class="token punctuation">)</span><span class="token punctuation">:</span>
    <span class="token comment"># minutes between arrival and gate clearance</span>
    <span class="token keyword">return</span> <span class="token punctuation">(</span>truck<span class="token punctuation">.</span>cleared <span class="token operator">-</span> truck<span class="token punctuation">.</span>arrived<span class="token punctuation">)</span><span class="token punctuation">.</span>minutes</code><button class="copy-code-button">Copy</button></pre>
${callout("tip", "Tip", `<p dir="auto">The gate logs export as CSV from the operating system's reporting menu.</p>`)}
<hr>
<h2 data-heading="Assessment" dir="auto">Assessment</h2>
${callout("cards", "Confidence", list([
  "<strong>E</strong> <em>Established</em> Confirmed by the logs and by interviews.",
  "<strong>P</strong> <em>Probable</em> Consistent indications, one source.",
  "<strong>H</strong> <em>Hypothesis</em> An inference, to be tested.",
]), "3")}
${callout("kv", "Sources", list([
  "<code>GL</code> gate logs",
  "<code>OS</code> operating system",
  "<code>IV</code> interviews",
  "<code>RO</code> rail operator",
  "<code>CM</code> crane maintenance",
  "<code>WX</code> weather service",
]), "3")}
${callout("cols", "Options", list([
  "<strong>Quick</strong>: Keep the customs gate open until 18:00 on Fridays.",
  "<strong>Structural</strong>: Rebuild the berth schedule around the current crane fleet.",
]), "2")}
${callout("severity", "01", `<p dir="auto"><strong>Rail spur.</strong> Idle for nineteen days with no record of why; containers diverted to trucks.</p>`, "critical")}
${callout("severity", "02", `<p dir="auto"><strong>Customs gate.</strong> Early Friday closures add four hours of waiting on average.</p>`, "high")}
${callout("severity", "03", `<p dir="auto"><strong>Berth schedule.</strong> Built for six cranes, run with four.</p>`, "moderate")}
${callout("severity", "04", `<p dir="auto"><strong>Records.</strong> Shift handovers are not logged.</p>`, "low")}
${callout("warning", "Warning", `<p dir="auto">The rail operator has not confirmed its own figures yet.</p>`)}
${callout("memo", "Memo", `<p dir="auto">No staff member is named in this review. Quotes are reproduced with permission.</p>`)}
<section class="footnotes"><hr><ol><li id="fn-1-sp" dir="auto"><p dir="auto">Port performance indicators, third edition, chapter 4. <a href="#fnref-1-sp" class="footnote-backref footnote-link">↩︎</a></p></li></ol></section>`;

/** The specimen's body, as MarkdownRenderer would have rendered the note. */
export function specimenBody(): string {
  return BODY;
}

/**
 * The specimen as a full document under a theme: what the editor previews.
 * The logo and the vault's fonts come with `assets`, as for a note.
 */
export function buildSpecimen(theme: PdfTheme, assets: RenderAssets): string {
  return buildHtml(
    BODY,
    SPECIMEN_TITLE,
    theme,
    assets,
    makeDocVars(SPECIMEN_TITLE, "Harbour logistics review", { ...SPECIMEN_FRONTMATTER }),
    coverInfoRows(SPECIMEN_FRONTMATTER, theme.coverInfoFields)
  );
}
