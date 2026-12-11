---
title: Rhino PDF Export, demo folder
author: Rhino PDF Export
rhino-pdf:
  theme: Memo
---

# Rhino PDF Export, demo folder

This folder holds a set of notes, each made to show one part of Rhino PDF Export. Export any of them and the PDF shows the feature the note talks about: every note sets what it needs in its own `rhino-pdf` frontmatter, so nothing has to be configured first.

Everything in these notes is invented: the companies, the people and the documents.

## Before you start

- Copy the whole `rhino-pdf-demo` folder **to the root of your vault**. A few notes point at the pictures of `rhino-pdf-demo/assets/` by their path from the vault root: put the folder elsewhere and the logo and the cover picture are missing from those PDFs (the rest exports normally).
- To export a note: right-click it, then **Export note as PDF**, or run the command of the same name. The note opens in the theme editor, laid out as the PDF will be, before you save anything.
- To export a folder: right-click it, then **Export folder as PDF**. The `Merged report` folder is made for that.

## The notes

| Note | What it shows | Theme |
| --- | --- | --- |
| Dossier report | A complete investigation report: band cover, contents with dot leaders, header and footer zones, diagrams, tables, footnotes | Dossier |
| Content blocks | The six content blocks: lead, memo, key-value rows, columns, cards, severity rows | Dossier |
| Covers and contents | The minimal cover with a logo, a background picture and an info grid; a numbered table of contents | Report |
| Header and footer zones | The six zones, `{section}`, rules, a watermark and a classification banner | Minimal |
| Headings and colors | A palette of its own, a page background, the four heading levels restyled | Minimal |
| Components | Every component in a non-default style, image captions | Minimal |
| Tables across pages | Long tables, a repeated header row, a table too wide for the page | Report |
| Language and hyphenation | A French text, hyphenated, on A5 pages | Academic |
| Links, footnotes and breaks | Link addresses and footnotes at the bottom of the page, manual page breaks, a legal notice, PDF properties, the file name | Report |
| Linked notes | The notes a note links to, added as appendices; links to headings | Report |
| Merged report | A folder exported as one PDF, notes ordered by their `order` key | your choice |

## Three layers

What a PDF looks like comes from three places, in this order of priority:

1. **The export**, in the theme editor: a change made just before exporting.
2. **The note**, the `rhino-pdf` key of its frontmatter: what belongs to this document.
3. **The theme**: the look shared by every document that uses it.

This note pins the Memo theme with `theme: Memo` and changes nothing else. Open the frontmatter of the other notes to see what each one overrides, then change a value and export again.

```yaml
rhino-pdf:
  theme: Memo
```

## Going further

The documentation explains every setting, with the reasons behind the defaults: <https://degun-osint.github.io/obsidian-rhino-pdf-export/>.
