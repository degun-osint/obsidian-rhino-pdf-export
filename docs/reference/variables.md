# Text variables

Variables are replaced when the PDF is made. They work in the header text, the footer text, the six header and footer zones, the classification, and the cover's eyebrow, header and footer.

| Variable | Value |
| --- | --- |
| `{title}` | The note's title: its first heading 1, or its file name |
| `{filename}` | The note's file name, without extension |
| `{author}` | The `author` field of the frontmatter |
| `{date}` | The date of the export, in the format of your system |
| `{time}` | The time of the export, in the format of your system |
| `{fm.KEY}` | Any field of the frontmatter, such as `{fm.case_id}` |

The header text, the footer text and the six zones, drawn on every page, also take:

| Variable | Value |
| --- | --- |
| `{page}` | The page number |
| `{pages}` | The page count |
| `{section}` | The last heading of the **Section heading** level met on the page or before it (heading 2 by default) |
| `{logo}` | The theme's logo |
| `{classification}` | The classification text |

**Pagination format** takes `{page}` and `{pages}` only.

The [file name](../guide/exporting#file-names) of the PDF takes the variables of the first table, with `{date}` written `2026-12-31` and `{time}` `14-05` whatever your system's format.

In the frontmatter, quote any value that holds a variable: `footerLeft: "{section}"`. Unquoted, YAML reads `{` as the start of a structure.
