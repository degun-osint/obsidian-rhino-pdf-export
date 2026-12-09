---
title: Context
author: Northwind Analysis Unit
rhino-pdf:
  order: 1
---

# Context

This folder is made to be exported as a single PDF. Right-click the `Merged report` folder, choose **Export folder as PDF**, turn on **Merge into single PDF**, pick a theme (Dossier or Report show it best), and export.

## Order of the notes

The notes of a merged export are sorted by the `order` key of their frontmatter, then by name; notes without one come last. In this folder, `Annex` comes first by name, but its `order: 3` puts it at the end:

| Note | `order` |
| --- | --- |
| Context | 1 |
| Findings | 2 |
| Annex | 3 |

## One document

The merged PDF has one cover and one table of contents for all the notes. Each note starts on a new page; its first heading 1 is the title of its chapter, listed in the contents. **Table of contents depth** set to `h2` lists the notes alone; `h3` lists the notes and their headings.

Each note keeps what its own frontmatter says about its text: `Findings` starts a page before each heading 2, `Annex` is in French and hyphenated, and nothing of it leaks into the other notes.
