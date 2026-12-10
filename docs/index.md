---
layout: home

hero:
  name: Rhino PDF Export
  text: Obsidian notes, printed like reports
  tagline: Covers, contents, running headers, tables that hold across pages. Five themes to start from, an editor that shows every change on the page, and links that still lead somewhere on paper.
  image:
    src: /home/hero-pages.webp
    alt: Three pages exported with the Dossier theme
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Install from Obsidian
      link: https://community.obsidian.md/plugins/rhino-pdf-export
    - theme: alt
      text: Try the demo folder
      link: /guide/demo
---

<div class="rh-home">

<section class="rh-section">
<div class="rh-head">
<p class="rh-kicker">Themes</p>
<h2>Five looks, one click apart</h2>
<p>A theme holds everything a document looks like: the cover, the contents, the zones at the top and bottom of each page, colors and fonts, the style of lists, tables, callouts and code. Below, the same note under each built-in theme.</p>
</div>

<ThemeGallery />

<div class="rh-points">
<div><strong>Make it yours.</strong> Copy a built-in theme and change what you like; it stays in the vault and survives updates.</div>
<div><strong>Share it.</strong> A theme exports to one JSON file and imports in another vault.</div>
<div><strong>Bend it per note.</strong> A <code>rhino-pdf</code> block in a note's frontmatter overrides any setting of its theme, for that note only.</div>
</div>
</section>

<section class="rh-section rh-split">
<div class="rh-text">
<p class="rh-kicker">Theme editor</p>
<h2>Edit a theme by looking at it</h2>
<p>The editor lays out a sample document, page by page, next to the settings. A color changes as you drag the picker; a margin or a font size relays the pages within a second.</p>
<ul>
<li><strong>Click the page</strong>: a heading, a table, the footer, and the setting that styles it opens.</li>
<li><strong>Pick from galleries</strong>: each style of list, table, callout or contents shown as a small sample.</li>
<li><strong>Generate colors</strong> from one color or from your logo: a whole palette, readable in print, in two harmonies.</li>
<li><strong>Undo, redo, revert</strong>, and nothing is saved until you say so.</li>
</ul>
<p><a href="./guide/theme-editor">The theme editor →</a></p>
</div>
<div class="rh-shot">
<a href="./pages/theme-editor.webp" target="_blank" title="Open full size"><img src="/pages/theme-editor.webp" alt="The theme editor: galleries of list and table styles on the left, the sample document on the right" width="1280" height="1202" loading="lazy" /></a>
</div>
</section>

<section class="rh-section rh-split rh-flip">
<div class="rh-text">
<p class="rh-kicker">Exporting a note</p>
<h2>See the PDF before it exists</h2>
<p><strong>Export note as PDF</strong> opens the note in a tab, laid out as it will print, with its theme's settings on the left. <em>This document</em> comes first: cover, contents, watermark, classification, the properties listed on the cover.</p>
<ul>
<li><strong>Export</strong> writes the PDF with your changes, and nothing else.</li>
<li><strong>Save to note</strong> keeps them in the note's frontmatter.</li>
<li><strong>Save to theme</strong> keeps them in the theme, for every note.</li>
</ul>
<p><a href="./guide/exporting">Exporting →</a></p>
</div>
<div class="rh-shot">
<a href="./pages/export-tab.webp" target="_blank" title="Open full size"><img src="/pages/export-tab.webp" alt="Exporting a note: the theme and three buttons at the top, This document below, the note laid out on the right" width="1277" height="1240" loading="lazy" /></a>
</div>
</section>

<section class="rh-section">
<div class="rh-head">
<p class="rh-kicker">Links between notes</p>
<h2>Links that still lead somewhere</h2>
<p>A reader of the PDF has no vault to open. Set <strong>Links to other notes</strong> to add the notes as appendices: every note the document links to is added at the end, then the notes those link to, each once, sorted by folder. Their properties become a table, the links of the PDF jump to them, and the contents and bookmarks list them.</p>
</div>

<div class="rh-links">
<figure class="rh-links-note">
<a href="./home/linked-note.webp" target="_blank" title="Open full size"><img src="/home/linked-note.webp" alt="The Linked notes demo note in Obsidian, with links to Clara Voss, Harbour Logistics Ltd and Tomas Brandt" width="2080" height="1060" loading="lazy" /></a>
<figcaption>In Obsidian: a note with links to people and a company.</figcaption>
</figure>
<div class="rh-arrow" aria-hidden="true">→</div>
<figure class="rh-links-pdf">
<div class="rh-links-pages">
<img src="/home/linked-pdf-2.webp" alt="PDF page: the note, its links underlined" width="579" height="819" loading="lazy" />
<img src="/home/linked-pdf-3.webp" alt="PDF page: Appendices, Harbour Logistics Ltd with its properties" width="579" height="819" loading="lazy" />
<img src="/home/linked-pdf-4.webp" alt="PDF page: appendix for Clara Voss" width="579" height="819" loading="lazy" />
</div>
<figcaption>In the PDF: each link leads to its appendix.</figcaption>
</figure>
</div>

<p class="rh-more">Without appendices, a link to a note left out prints as plain text, and links between merged notes or to headings work either way. <a href="./guide/exporting#links-between-notes">Links between notes →</a></p>
</section>

<section class="rh-section">
<div class="rh-head">
<p class="rh-kicker">And the rest</p>
<h2>What a long document needs</h2>
</div>

<div class="rh-grid">
<a class="rh-card" href="./guide/content-blocks">
<img src="/pages/blocks-cards.webp" alt="" loading="lazy" />
<h3>Content blocks</h3>
<p>Six callout types become key-value rows, columns, cards or severity rows in the PDF, and stay ordinary callouts in Obsidian.</p>
</a>
<a class="rh-card" href="./guide/tables">
<img src="/pages/tables-continued.webp" alt="" loading="lazy" />
<h3>Tables across pages</h3>
<p>The header row repeats on every page, columns keep their width, a table too wide for the page is fitted to it, a row taller than a page runs on in every column.</p>
</a>
<a class="rh-card" href="./guide/header-footer">
<img src="/pages/zones.webp" alt="" loading="lazy" />
<h3>Header and footer</h3>
<p>Six zones with the title, the current section, page numbers, any property of the note; a classification on every page.</p>
</a>
<a class="rh-card" href="./guide/exporting#merged-export">
<img src="/pages/merged-contents.webp" alt="" loading="lazy" />
<h3>Folders as one document</h3>
<p>A folder exported note by note, or merged into one PDF with one cover and one table of contents, in the order you choose.</p>
</a>
<a class="rh-card" href="./guide/page-layout">
<img src="/pages/contents-leaders.webp" alt="" loading="lazy" />
<h3>Covers and contents</h3>
<p>Three cover templates, contents with page numbers, numbered headings, PDF bookmarks.</p>
</a>
<a class="rh-card" href="./guide/typography">
<img src="/pages/hyphenation.webp" alt="" loading="lazy" />
<h3>Fonts and languages</h3>
<p>Four bundled families, your own font files, hyphenation in the note's language.</p>
</a>
<a class="rh-card" href="./guide/components#footnotes">
<img class="rh-card-foot" src="/pages/footnotes-page.webp" alt="" loading="lazy" />
<h3>Footnotes</h3>
<p>Notes at the bottom of the page where they are called, numbered with the web addresses of the links, or as a list at the end.</p>
</a>
<a class="rh-card" href="./guide/typography">
<img src="/pages/headings.webp" alt="" loading="lazy" />
<h3>Colors and headings</h3>
<p>A palette set color by color or generated from your logo; size, weight, case and decoration of each heading level.</p>
</a>
<a class="rh-card" href="./guide/components">
<img src="/pages/components-lists.webp" alt="" loading="lazy" />
<h3>Lists, code and quotes</h3>
<p>Several styles for lists, bullets, tables, quotes, callouts, code blocks and rules; image captions.</p>
</a>
</div>

<div class="rh-strip">
<div><strong>Nothing leaves your machine.</strong> Fonts and the pagination engine are bundled; an export fetches nothing on its own. <a href="./guide/privacy">Privacy →</a></div>
<div><strong>Rendered by Obsidian.</strong> What your other plugins draw in a note, diagrams or Dataview tables, comes along.</div>
<div><strong>Custom CSS</strong> for what the settings do not cover, checked so it cannot load anything. <a href="./guide/custom-css">Custom CSS →</a></div>
</div>
</section>

<section class="rh-section rh-end">
<h2>Try it on the demo folder</h2>
<p>A note per feature, each set up by its own frontmatter: copy the folder into a vault and export.</p>
<p class="rh-end-actions"><a class="rh-btn brand" href="./guide/demo">The demo folder</a><a class="rh-btn" href="./guide/getting-started">Getting started</a></p>
</section>

</div>
