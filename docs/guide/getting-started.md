# Getting started

Rhino PDF Export turns an Obsidian note, or a folder of notes, into a PDF laid out by a theme: cover, table of contents, headers and footers, page numbers, styled tables, callouts and code. The note is rendered by Obsidian itself, so what other plugins draw in it (diagrams, Dataview tables) comes along.

## Install

Rhino PDF Export needs Obsidian 1.13 or later, on desktop. On an older Obsidian, the community plugin browser offers 1.5.0, the last version that runs there.

**From Obsidian**: Settings → Community plugins → Browse, search for "Rhino PDF Export", then Install and Enable. The plugin page is also at <https://community.obsidian.md/plugins/rhino-pdf-export>.

**By hand**: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/latest), and copy them to `.obsidian/plugins/rhino-pdf-export/` in your vault.

## Your first export

1. Open a note.
2. Run **Export note as PDF** from the command palette, or right-click the note in the file explorer.
3. The note opens in a tab, laid out as the PDF will be, with the settings of its theme on the left. Pick another theme at the top if you like.
4. Click **Export** and choose where to save the PDF.

Any setting changed on the left applies to this export only. **Save to note** keeps the changes in the note for the next time; **Save to theme** keeps them in the theme, for every note. See [Exporting](./exporting).

## The built-in themes

| Theme | Look |
| --- | --- |
| Minimal | Serif text, no cover, sober. The default. |
| Dossier | Investigation report: band cover, contents with dot leaders, three zones at the top and bottom of each page, numbered headings, Archivo and Spectral. |
| Report | Business report: Inter, classic cover, contents, title and author in the header and footer, a rule under the header. |
| Academic | Spectral, minimal cover, numbered headings, image captions, lined tables. |
| Memo | No cover, compact, dashes for bullets, uppercase headings 2. |

A built-in theme cannot be edited, but it can be copied: Settings → Rhino PDF Export → **Customize** opens a copy in the [theme editor](./theme-editor). See [Managing themes](./themes).

<div class="pages">

![Dossier](/pages/dossier-cover.webp)
![Report, minimal cover](/pages/cover-minimal.webp)
![Academic, A5, hyphenated](/pages/hyphenation.webp)

</div>

## Where to go next

- The [demo folder](./demo) holds a note for each feature, ready to export.
- [Where settings live](./configuration) explains how a theme, a note and the export share the work.
- [All settings](../reference/settings) lists every setting with its frontmatter key.
