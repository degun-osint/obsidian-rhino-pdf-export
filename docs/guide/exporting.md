# Exporting

## A note

- **Command palette**: Export note as PDF.
- **File explorer**: right-click a note, Export note as PDF.

The note opens in the [theme editor](./theme-editor), in a tab of its own: the note laid out page by page as the PDF will be, and every setting of its theme on the left. The theme is the one the note pins with `theme:`, or else the last one you used; pick another at the top.

Change what you like, as in the theme editor: colors show at once, layout changes after a short pause, and a click on the page opens the setting that styles it. **This document** comes first: subtitle, cover, table of contents, watermark, classification, and the frontmatter fields listed on the cover. A setting the note's own `rhino-pdf` block sets is marked *set by this note*.

Then one of three buttons:

| Button | What it does |
| --- | --- |
| **Export** | Writes the PDF with your changes. Nothing else is saved: the next export starts from the note and its theme again. |
| **Save to note** | Writes your changes into the note's `rhino-pdf` frontmatter, so that every export of this note has them. Its other keys stay as they are. |
| **Save to theme** | Writes your changes into the theme, for every note that uses it. A built-in theme is copied first. Only what you changed goes into the theme, never a value the note sets. |

Embedded fonts and custom CSS belong to the theme only: **Save to note** leaves them out and says so. If you change a setting the note sets itself and save it to the theme, the note keeps its own value at the next export; the notice names those settings, and **Save to note** applies them to the note too.

While an export runs, its button shows the current step and the number of pages laid out so far. **Cancel** stops it: nothing is written. Unsaved changes are lost when you close the tab.

## Quick export

**Export note as PDF with last settings** exports without opening the editor. It takes the theme pinned by the note's `theme:` key, or else the last theme you used, and writes the PDF to the folder of your last export, or next to the note.

::: warning
Quick export overwrites a PDF of the same name without asking. The notice shows where the file goes, the progress, and a **Cancel** button.
:::

## A folder

Right-click a folder, then **Export folder as PDF**. The batch dialog exports every note of the folder, one PDF per note, into a folder you choose. **Include subfolders** takes the notes of its subfolders too.

If you cancel a batch, the PDFs already written stay, and the notice says how many. The note being exported when you cancel is not counted as an error.

## Merged export

With **Merge into single PDF** on, the notes of the folder make one document: one cover, one table of contents for all of them, each note starting on a new page.

Notes are sorted by the `order` key of their frontmatter, then by name; notes without one come last.

```yaml
---
rhino-pdf:
  order: 1
---
```

**Table of contents depth** set to `h2` lists the notes alone, `h3` the notes and their headings. Each note keeps what its own frontmatter says about its text: its language, its hyphenation, its page breaks before headings. The theme chosen in the batch dialog applies to all of them.

<div class="pages">

![Contents of a merged export](/pages/merged-contents.webp)

</div>

## Links between notes

A link to a heading of the note (`[[#Heading]]`, `[[Note#Heading]]` in the note itself) is a link inside the PDF, like the entries of the table of contents. In a merged export, a link to another note of the folder leads to its first page, or to its heading.

A link to a note that is not in the PDF prints as its text: a reader of the PDF has no vault to open it in. So do a link to a block (`[[Note#^block]]`), a note that does not exist and a tag. Links to web pages and email addresses stay links.

## Page breaks

Write this line alone in a note to start a new page after it:

```markdown
<!-- pagebreak -->
```

A theme can also start a new page before every heading 1, 2 or 3 (Page breaks, in its settings), or a note for itself:

```yaml
rhino-pdf:
  pageBreakBeforeH2: true
```

The cover and the table of contents are never affected. In a merged export, the setting of a note applies to that note only.

## PDF properties and bookmarks

Every PDF gets bookmarks from its headings 1, 2 and 3, shown in the sidebar of PDF readers, and its table of contents is clickable.

With **PDF metadata** on (`includeMetadata`, off by default), the properties of the PDF are filled from the note's frontmatter:

| PDF property | From |
| --- | --- |
| Title | the note's title |
| Author | `author` |
| Subject | `subject` |
| Keywords | `keywords`, or `tags` |
