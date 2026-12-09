---
title: Covers and contents
author: Northwind Analysis Unit
date: 2026-11-20
client: Westmere Harbour Board
reference: NAU-2026-117
rhino-pdf:
  theme: Report
  coverTemplate: minimal
  subtitle: How the first pages of a PDF are built
  coverEyebrow: Demo note
  coverHeader: |-
    Northwind Analysis Unit
    Westmere office
  coverFooter: "Reference {fm.reference}"
  coverImagePath: rhino-pdf-demo/assets/cover.svg
  logoPath: rhino-pdf-demo/assets/logo.svg
  coverInfo: [client, reference, date]
  classificationText: INTERNAL
  showToc: true
  tocTitle: Contents
  tocStyle: leaders
  tocDepth: h3
  numberHeadings: true
---

# Covers and contents

This note is exported with the **Report** theme, its cover switched to the **minimal** template. Everything on the first two pages comes from the frontmatter of this note.

## The cover

### Three templates

A cover is turned on by **Cover page** (`showCover`). **Cover template** (`coverTemplate`) picks its layout:

- `classic`: the title block at the top of page 1, the body starting right under it.
- `band`: a page of its own, the top block and the footer on bands of the primary color. The Dossier report of this folder uses it.
- `minimal`: a page of its own, without bands. This note uses it.

Change `coverTemplate: minimal` to `band` or `classic` in the frontmatter and export again to compare.

### What a full-page cover holds

From top to bottom:

1. The logo (`logoPath`) and the **cover header** (`coverHeader`), one line per line of the text. The classification, if any, sits beside them as a stamp.
2. The **eyebrow** (`coverEyebrow`), a short line above the title.
3. The title: the note's first heading 1, or its file name.
4. The subtitle (`subtitle`).
5. The cover info block, here `client`, `reference` and `date`, read from the frontmatter.
6. The **cover footer** (`coverFooter`), which takes the text variables: here `{fm.reference}`.

**Cover background** (`coverBackground`) colors the page, and **Cover image** (`coverImagePath`) lays a picture over it, full page. Both paths are relative to the vault root.

### The title is printed once

With a cover, the first heading 1 of the note is not printed again at the top of the body when it repeats the title. Turn on `titleHeadingInBody: true` to keep it.

## The table of contents

### Depth and style

**Table of contents depth** (`tocDepth`) lists headings 2 only (`h2`) or headings 2 and 3 (`h3`). **Table of contents style** (`tocStyle`) draws a dotted rule under each entry (`rule`), or dots up to the page number (`leaders`), as here.

Every entry is a link to its heading. The same headings make the bookmarks of the PDF, shown in the sidebar of any PDF reader.

### Numbered headings

**Number headings** (`numberHeadings`) writes `1`, `1.1`, `1.2`… before headings 2 and 3, in the body and in the contents alike.

## The cover info block

### Picking the fields

In the export dialog, under **This document**, each frontmatter field of the note is offered as a checkbox. The ticked ones are listed on the cover. **Save to note** keeps the choice in the note, as `coverInfo` in this one:

```yaml
rhino-pdf:
  coverInfo: [client, reference, date]
```

**Save as theme default** keeps it in the theme instead, for every note exported with it.

### Dates

A date written as `2026-11-20` is never cut at a hyphen at the end of a line, on the cover or anywhere else.
