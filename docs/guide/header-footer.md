# Header and footer

## Six zones

Every page has three zones at the top and three at the bottom: **Header left**, **Header center**, **Header right**, **Footer left**, **Footer center** and **Footer right** (`headerLeft` … `footerRight`). Each takes a short text with [variables](../reference/variables): the title, the author, any frontmatter field, and, since a zone is drawn on every page, the page number, the page count, the current section, the logo and the classification.

```yaml
rhino-pdf:
  headerLeft: "{title}"
  headerCenter: "{classification}"
  headerRight: "{author}"
  footerLeft: "{section}"
  footerCenter: "Case {fm.case_id}"
  footerRight: "Page {page} of {pages}"
```

<div class="pages">

![Six zones, rules, watermark and classification](/pages/zones.webp)
![Dossier: title, author, section, classification, page](/pages/dossier-summary.webp)

</div>

- Quote every value that holds a `{`. Unquoted, `footerLeft: {page}` is read by YAML as a structure, refused, and the zone stays empty.
- A zone holds two lines at most; a longer text ends with an ellipsis.
- A zone that shows `{page}` or `{pages}` removes the page number from the footer center, so it is not printed twice.

## The current section

`{section}` shows the last heading of the **Section heading** level (`sectionLevel`: `h1`, `h2` by default, or `h3`) met on the page or before it. The titles of the cover and of the table of contents are never taken.

## Look

**Header and footer size**, **color**, **case** and **letter spacing** (`runningFontSize`, `runningColor`, `runningCase`, `runningLetterSpacing`) apply to all six zones. **Rule under the header** (`headerRule`) and **Rule above the footer** (`footerRule`) draw a line across the width of the text, in the rule color.

## Empty zones and the older settings

Before the zones, a theme had a header text, a header logo and a footer with the page number. They are still there, and an empty zone shows what they put in its place, so a theme that sets no zone keeps its look:

| Zone | When empty |
| --- | --- |
| Header left | **Header text** (`headerText`) |
| Header center | the classification |
| Header right | **Header logo** (`showHeaderLogo`, `headerLogoHeight`) |
| Footer center | the page number (**Pagination**, **Pagination format**) and **Footer text** |
| Footer left, footer right | nothing |

**Pagination format** (`paginationFormat`) is a template with `{page}` and `{pages}`: `{page} / {pages}`, `Page {page} of {pages}`, `- {page} -`.

## Classification

**Classification text** (`classificationText`) prints a marking such as "RESTRICTED" in its own color (`classificationColor`), centered at the top of every page when no zone takes it, and on the cover (as a stamp on the band and minimal covers). It takes the variables: `RESTRICTED · {fm.case_id}`.

## Watermark

**Watermark text** (`watermarkText`) prints a large text across every page. Its color, opacity, size and rotation are settings of their own (`watermarkColor`, `watermarkOpacity`, `watermarkFontSize`, `watermarkRotation`).

```yaml
rhino-pdf:
  watermarkText: DRAFT
  watermarkOpacity: 0.06
```
