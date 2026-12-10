# The demo folder

The repository holds a folder of notes made to be exported, [`rhino-pdf-demo`](https://github.com/degun-osint/obsidian-rhino-pdf-export/tree/main/rhino-pdf-demo). Each note shows one part of the plugin and explains it in its own text; its `rhino-pdf` frontmatter turns on what it shows, so nothing needs to be set up first. Everything in it is invented: the companies, the people and the documents.

## Install it

1. Download the folder: from a release, `rhino-pdf-demo.zip`; or from the repository (Code → Download ZIP, then take the `rhino-pdf-demo` folder out of the archive).
2. Copy the `rhino-pdf-demo` folder **to the root of your vault**. A few notes point at the pictures of `rhino-pdf-demo/assets/` by their path from the vault root: elsewhere, the logo and the cover picture are missing from those PDFs, and the rest exports normally.
3. Open `Start here`.

## The notes

| Note | What it shows | Theme |
| --- | --- | --- |
| Start here | The list of notes, the three layers of settings | Memo |
| Dossier report | A complete investigation report: band cover, contents with dot leaders, header and footer zones, diagrams, tables, footnotes | Dossier |
| Content blocks | The six [content blocks](./content-blocks) | Dossier |
| Covers and contents | The minimal cover with a logo, a background picture and an info grid; a numbered table of contents | Report |
| Header and footer zones | The six zones, `{section}`, rules, a watermark and a classification | Minimal |
| Headings and colors | A palette of its own, a page background, the four heading levels restyled | Minimal |
| Components | Every component in a non-default style, image captions, a diagram | Minimal |
| Tables across pages | A long table, a repeated header row, a table too wide for the page | Report |
| Language and hyphenation | A French text, hyphenated, on A5 pages | Academic |
| Linked notes | The notes it links to, added as [appendices](./exporting#links-between-notes); links to headings | Report |
| Links, footnotes and breaks | Link addresses and footnotes at the bottom of the page, manual page breaks, a legal notice, PDF properties | Report |
| Merged report | A folder exported as one PDF, notes ordered by their `order` key | your choice |

Open the frontmatter of a note, change a value, and export again: it is the quickest way to see what a setting does.

<div class="pages">

![Covers and contents](/pages/cover-minimal.webp)
![Header and footer zones](/pages/zones.webp)
![Headings and colors](/pages/headings.webp)
![Components](/pages/components-lists.webp)

</div>
