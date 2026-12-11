---
title: Links, footnotes and breaks
author: Northwind Analysis Unit
subject: Demo of links, footnotes, page breaks and document properties
keywords: [demo, links, footnotes]
rhino-pdf:
  theme: Report
  showCover: false
  showToc: false
  urlDisplay: footnote
  footnotes: page
  includeMetadata: true
  fileName: "{title} - {date}"
  showLegal: true
  legalTitle: Legal notice
  legalText: "This document is a demonstration. Every name, company and event in it is invented. Reproduction is free."
---

# Links, footnotes and breaks

This note shows what happens to links in a PDF, how footnotes are printed, how to force a page break, and what ends up in the document's properties and file name.

## Links

A link printed on paper loses its address. **External links** (`urlDisplay`) chooses what to do with it:

- `off`: the link stays clickable in the PDF, its address hidden;
- `inline`: the address is written after the link text, in parentheses;
- `footnote`: the address goes to a numbered note at the bottom of the page, as in this note.

The registers used for the report are the [Westmere register of beneficial owners](https://example.org/westmere-register) and the [patent database of the Harbour Institute](https://example.org/harbour-patents).

## Footnotes

**Footnotes** (`footnotes`) chooses where Markdown footnotes go. This note sets `page`: each note is printed at the foot of the page where it is called.[^rating] The default, `end`, prints them as a numbered list at the end of the note, as Obsidian shows them.[^order]

At the bottom of the page, notes and web addresses share one numbering, in order of appearance. A note can be written in line, too.^[Like this one, written `^[…]` where it is called.]

[^rating]: The rating grid combines the reliability of the source (A to E) with the credibility of the information (1 to 5).
[^order]: Whatever the label written in the note: `[^rating]` prints with the number of its place, not its label.

## Page breaks

Write this line alone in a note and the text after it starts on a new page:

```markdown
<!-- pagebreak -->
```

The next heading of this note comes after one.

<!-- pagebreak -->

## Breaks before headings

A theme can also start a new page before every heading of a level: **Before heading 1**, **2** or **3** in the theme settings, or per note:

```yaml
rhino-pdf:
  pageBreakBeforeH2: true
```

The cover and the table of contents are never affected. In a merged export, the setting of each note applies to that note only.

## Document properties

With **PDF metadata** (`includeMetadata: true`), the properties of the PDF are filled from the frontmatter: the title of the note, `author`, `subject`, and `keywords` (or `tags`). Open the properties of this PDF in your reader to see them.

The PDF's file name comes from `fileName` in the frontmatter: `{title} - {date}` gives `Links, footnotes and breaks - ` followed by the date of the export. Without it, the **File name** setting of the plugin applies, the note's name by default.

## Legal notice

A theme can end every document with a legal notice: **Legal notice** (`showLegal`), its title and its text. This note sets them in its frontmatter; the notice is printed at the end, after this paragraph.
