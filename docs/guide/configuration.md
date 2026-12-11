# Where settings live

A PDF takes its settings from three places. When two of them set the same thing, the one higher in this list wins:

| Layer | Holds | Edited in |
| --- | --- | --- |
| **Export** | A one-off change, made just before exporting | The [theme editor](./theme-editor) opened by **Export note as PDF** |
| **Note** | What is specific to this document: subtitle, watermark, classification, the fields listed on the cover | The `rhino-pdf` key of the note's frontmatter |
| **Theme** | The look shared by every document: colors, fonts, headings, components, header and footer, cover template, logo, margins, page size, legal notice | Settings → Rhino PDF Export |

Two buttons of the export move a change down a layer, to keep it. **Save to note** writes the changes into the note's frontmatter: a one-off tweak becomes part of the document. **Save to theme** writes them into the theme instead, after copying it if it is a built-in theme. See [Exporting](./exporting).

## The `rhino-pdf` frontmatter

A `rhino-pdf` block in a note's frontmatter overrides the settings of the theme for that note:

```yaml
---
rhino-pdf:
  theme: Dossier                 # the theme to start from, by name or id
  primaryColor: "#e63946"
  showCover: false
  subtitle: My subtitle
  watermarkText: DRAFT
  classificationText: RESTRICTED
  pageBreakBeforeH2: true
  language: fr
  hyphenation: auto
  footerLeft: "{section}"        # quoted, like every value holding {
  coverInfo: [author, case_id]   # frontmatter fields listed on the cover
  order: 2                       # position in a merged folder export
  fileName: "Audit {date}"       # name of the PDF, without .pdf
  margins:
    top: 30mm
    bottom: 30mm
---
```

Every theme setting can be set there, except the theme's name and id, its embedded fonts, the fields listed on the cover by default (`coverInfo` replaces them for the note) and its custom CSS. [All settings](../reference/settings) gives each key, and whether a note can set it.

Four keys exist only in the frontmatter:

- `theme`: the theme the note starts from, by name or id. Your own themes are looked up first: a theme of yours named "Report" is the one `theme: Report` gets, not the built-in one.
- `coverInfo`: the frontmatter fields listed on the cover, as a list.
- `order`: the position of the note in a merged folder export. See [Exporting](./exporting#merged-export).
- `fileName`: the name of the note's PDF, in place of the template of your settings. See [Exporting](./exporting#file-names).

## YAML rules

The frontmatter is YAML, read by Obsidian. Quote any value that holds `{`, `:` or `#`, or YAML reads it as something else:

```yaml
rhino-pdf:
  paginationFormat: "{page} / {pages}"   # unquoted, { opens a mapping
  primaryColor: "#e63946"                # unquoted, # starts a comment
  footerLeft: "{section}"
```

A key the plugin does not know, or a value it refuses (a color that is not a color, a margin without a unit), is ignored rather than applied: the theme's value stays. The export lists the ignored keys at the top of **This document**, so a typo does not go unnoticed.

## Text variables

The header, the footer, the zones, the classification, and the cover's eyebrow, header and footer accept variables such as `{title}`, `{author}`, `{date}` or `{fm.case_id}`, replaced at export. See [Text variables](../reference/variables).
