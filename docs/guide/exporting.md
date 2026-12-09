# Exporting

## A note

- **Command palette**: Export note as PDF.
- **File explorer**: right-click a note, Export note as PDF.

The export dialog has the theme picker, a live preview of the PDF with its page count, and the **This document** section for one-off changes. **Edit theme** opens the theme's settings without losing what you changed in the dialog.

While an export runs, its button shows the current step and the number of pages laid out so far. **Cancel** stops it: nothing is written.

## Quick export

**Export note as PDF with last settings** exports without opening the dialog. It takes the theme pinned by the note's `theme:` key, or else the last theme you used, and writes the PDF to the folder of your last export, or next to the note.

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

**Table of contents depth** set to `h2` lists the notes alone, `h3` the notes and their headings. Each note keeps what its own frontmatter says about its text: its language, its hyphenation, its page breaks before headings. The theme chosen in the dialog applies to all of them.

<div class="pages">

![Contents of a merged export](/pages/merged-contents.webp)

</div>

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
