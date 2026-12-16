---
name: rhino-pdf-notes
description: Write or format Obsidian notes meant to be exported to PDF with the Rhino PDF Export plugin. Use when a note will become a PDF report, dossier, memo or brief exported from Obsidian; when it has (or should have) a `rhino-pdf` frontmatter block; or when it uses the content-block callouts `lead`, `memo`, `kv`, `cols`, `cards` or `severity`. Covers the frontmatter settings, the block syntax, page breaks, footnotes, links between notes and what does not print.
---

# Writing notes for Rhino PDF Export

Rhino PDF Export is an Obsidian plugin that turns a Markdown note into a styled PDF: cover page, table of contents, running header and footer, watermark, classification marking, and six layout blocks written as callouts. The user exports with the **Export note as PDF** command; you only write the note.

A note must read well in two places: in Obsidian, where blocks are ordinary callouts, and in the PDF. Write normal Obsidian Markdown first, then add the plugin's settings and blocks.

## Structure of the note

- Start the body with **one heading 1**, the document's title. The title printed on the cover and in `{title}` is the frontmatter `title` field if there is one, else the first heading 1, else the file name. With a cover, a first heading 1 that repeats the title is dropped from the body; if you set `title`, give the heading 1 the same text, or both print.
- Use headings 2 and 3 for the sections: they feed the table of contents, the PDF bookmarks, the heading numbers and the `{section}` variable of the header and footer. Do not skip levels.
- A page break is this line, alone on its line, with blank lines around it:

  ```markdown
  <!-- pagebreak -->
  ```

  For a break before every heading of a level, use `pageBreakBeforeH2: true` (or `H1`, `H3`) in the frontmatter instead.

## The `rhino-pdf` frontmatter block

Settings go under one key, `rhino-pdf`, in the note's YAML frontmatter. They override the theme for this note only. Other frontmatter fields (`author`, `date`, `client`…) stay at the top level, where the plugin reads them for variables and the cover.

```yaml
---
title: Quarterly security review
author: Northwind Analysis Unit
date: 2026-11-14
client: Harbour Board
rhino-pdf:
  theme: Dossier
  language: en
  subtitle: Findings and recommendations
  coverTemplate: band
  coverInfo: [client, author, date]
  showToc: true
  numberHeadings: true
  classificationText: RESTRICTED
  footerLeft: "{section}"
  footerRight: "{page} / {pages}"
---
```

Rules:

- **Never invent a key.** A key the plugin does not know, or a value it refuses (a color that is not a color, a length without a unit), is ignored and the theme's value stays. Every key a note may set is listed in [keys.md](keys.md); check it before using a key you are unsure of.
- **Quote** any value holding `{`, `:` or `#`: `footerLeft: "{section}"`, `primaryColor: "#1f4e79"`. Unquoted, YAML reads `{` as a mapping and `#` as a comment.
- Colors are CSS colors (`"#1f4e79"`, `navy`). Lengths need a unit: `12pt`, `20mm`, `0.05em`. Booleans are `true`/`false`.
- Multi-line text (the cover header) uses a literal block:

  ```yaml
  rhino-pdf:
    coverHeader: |-
      Westmere Harbour Board
      Northwind Analysis Unit
  ```

Four keys exist only in a note:

| Key | Value |
| --- | --- |
| `theme` | The theme to start from, by name: `Minimal`, `Dossier`, `Report`, `Academic`, `Memo` are built in; the user may have their own. Leave it out to use the theme the user picks at export. |
| `coverInfo` | A list of frontmatter fields printed on the cover as label and value: `[client, author, date]`. The fields must exist at the top level of the frontmatter. |
| `order` | A number: the note's position in a merged export of a folder. |
| `fileName` | The PDF's name without `.pdf`, with variables: `"Audit {date}"`. |

A note cannot set the theme's embedded fonts, its custom CSS, the default cover fields (`coverInfoFields`, use `coverInfo`) or the properties hidden from appendices. Styling belongs to the theme: do not restyle the PDF with HTML or CSS written in the note.

### Settings worth knowing

```yaml
rhino-pdf:
  # Cover and contents
  showCover: true            # cover page on or off
  coverTemplate: classic     # classic (top of page 1), band, minimal (full page)
  subtitle: A subtitle
  coverEyebrow: Operation    # short line above the title
  showToc: true
  tocDepth: h3               # h2, h3
  tocStyle: leaders          # rule, leaders
  numberHeadings: true       # 1, 1.1, 1.2 on headings 2 and 3
  # Page
  pageSize: A4               # A3, A4, A5, Letter, Legal, Tabloid
  orientation: portrait      # portrait, landscape (whole document)
  margins:
    top: 25mm
    right: 20mm
    bottom: 25mm
    left: 20mm
  # Markings
  classificationText: RESTRICTED
  watermarkText: DRAFT
  # Header and footer: six zones, two lines at most each
  headerLeft: "{title}"
  headerRight: "{author}"
  footerLeft: "{section}"
  footerRight: "Page {page} of {pages}"
  # Text
  language: fr               # BCP 47 tag, drives hyphenation
  hyphenation: auto          # off, auto
  # Links and notes
  urlDisplay: footnote       # off (clickable), inline, footnote
  footnotes: page            # end (list after the text), page (foot of the page)
  internalLinks: appendix    # text, appendix (linked notes added at the end)
  # End of document
  showLegal: true
  legalTitle: Legal notice
  legalText: Reproduction is free.
```

Components have styles too (`tableStyle: boxed`, `listNumberStyle: big`, `calloutStyle: bordered`, `imageCaptions: below`…): see [keys.md](keys.md). Set them only when the user asks for a look; otherwise the theme decides.

### Text variables

Usable in the header and footer zones, `headerText`, `footerText`, `classificationText`, `coverEyebrow`, `coverHeader`, `coverFooter`:

`{title}`, `{filename}`, `{author}`, `{date}` (export date), `{time}`, `{fm.KEY}` (any top-level frontmatter field: `{fm.case_id}`).

The header and footer zones also take `{page}`, `{pages}`, `{section}` (last heading 2 met, by default), `{logo}` and `{classification}`. `fileName` takes the first list only.

## Content blocks

Six callout types are laid out as blocks in the PDF and stay ordinary callouts in Obsidian. They take the theme's colors. Leave a **blank line between two callouts**, or Obsidian merges them. These six names are reserved: do not use them for anything else.

### lead: an opening paragraph

Larger text with an accent bar. Start with a bold sentence.

```markdown
> [!lead]
> **The opening sentence of the report.** The rest of the paragraph.
```

### memo: a remark in a tinted box

```markdown
> [!memo]
> No intrusive action was taken. Every source used is open.
```

### kv: label and text rows

One row per list item. The label is the **first bold** at the start of the item, followed by ` : ` (space, colon, space), which is dropped; or its **first inline code**, with no colon, shown as a chip. An item without a label keeps all its text. A title after the type heads the group; italics in it print in a muted color.

```markdown
> [!kv] Priority 1: immediate *0–72 h*
> - **Protect the people** : Place the engineer under a security protocol.
> - **Go to court** : Refer to the prosecutor.
```

`kv|2` to `kv|4` put two to four pairs on a row. They suit short codes as labels:

```markdown
> [!kv|3] Source codes
> - `JC` chat Jansen–Carel
> - `CK` chat Carel–Kemp
> - `REG` registries and deeds
```

### cols: columns

One column per item, its bold printed above it as a label. The number after `|` (1 to 4) sets the columns per row; always give it.

```markdown
> [!cols|2] Confidence level
> - **High** : Coordinated conduct and state attribution.
> - **Moderate** : Named attribution of the email.
```

### cards: cards

One card per item: the **bold** is a large mark (a letter, a number, a short figure), the *italic* is the card's label, the rest is its text. `cards|1` to `cards|4` set the cards per row. The cards take three theme colors in turn.

```markdown
> [!cards|3]
> - **E** *Established* Fact backed by a primary source.
> - **P** *Probable* Several converging clues.
> - **H** *Hypothesis* Inference from a single clue.
```

### severity: ranked rows

**One callout per row.** The word after `|` is the level, printed as typed; the callout's title is the row's number; the body is the text, usually starting with a bold name.

```markdown
> [!severity|critical] 01
> **Capital.** A stake opened to an investor that was not vetted.

> [!severity|high] 02
> **Compliance.** A banned substance went unnoticed in the R&D chain.

> [!severity|low] 03
> **Partnerships.** Research agreements with no IP clause.
```

Levels with their own color (case and accents ignored):

- critical: `critical`, `critique`, `critica`, `critico`, `kritisch`
- high: `high`, `major`, `élevée`, `élevé`, `haute`, `haut`, `majeure`, `majeur`, `alta`, `alto`, `hoch`
- moderate: `moderate`, `medium`, `modérée`, `modéré`, `moyenne`, `moyen`, `media`, `medio`, `mittel`
- low: `low`, `minor`, `faible`, `basse`, `bas`, `mineure`, `mineur`, `baja`, `bajo`, `niedrig`

Any other word prints in the accent color.

### Titles and page breaks of blocks

A title typed after the type becomes the group's title, in small capitals over a rule. Without one, nothing is printed (Obsidian's default title, the type's name, is dropped). A row of pairs, cards or columns and a severity row stay whole on their page; a lead or memo breaks like a paragraph.

## Other elements

- **Callouts**: every standard type prints with its color (`note`, `info`, `tip`, `warning`, `danger`, `question`, `example`, `quote`…), nested ones too.
- **Footnotes**: `[^id]` with `[^id]: text` anywhere in the note, or inline `^[text]`. Labels do not matter, notes are numbered in order. `footnotes: page` puts them at the foot of the page.
- **Links to headings** (`[[#Heading]]`) are clickable in the PDF. A link to another note prints as plain text, unless `internalLinks: appendix`, which adds every linked note (and the notes they link to, 200 at most) at the end of the PDF. Links to blocks (`[[Note#^id]]`) always print as text.
- **Web links** stay clickable; `urlDisplay` writes their address inline or as a footnote for paper.
- **Images**: `![[plan.png|Caption]]` prints the caption under the image when the theme has `imageCaptions: below`. A size (`|300`) is never a caption.
- **Tables** repeat their header row on each page they continue on and keep their column widths. A table too wide for the page is fitted: long links and code break, then the text shrinks (down to 70 %), then any word breaks. Keep tables narrow rather than relying on this. Markdown tables cannot merge cells; do not write HTML tables with `colspan`/`rowspan`.
- **Mermaid diagrams** are scaled to fit the page; a very tall one comes out small. Split it rather than make it tall.
- **Dates** written `2026-11-20` are never cut at a hyphen.

## What does not print

- Embedded bases (`![[x.base]]`): no rows. Search blocks (` ```query `): nothing.
- Custom callout icons (their colors print).
- A single landscape page in a portrait document, or different left and right pages.
- Scripts written in the note: the PDF blocks them.

If the user needs one of these in the PDF, say so instead of writing it.

## Before handing the note back

1. One heading 1, then headings 2 and 3 in order.
2. Every key under `rhino-pdf` is in [keys.md](keys.md), every value holding `{`, `:` or `#` is quoted.
3. Every field named in `coverInfo` or `{fm.KEY}` exists in the frontmatter.
4. Blocks follow the syntax above exactly: kv labels in bold followed by ` : `, or in inline code; cards as bold, italic, text; one callout per severity row; a blank line between callouts.
