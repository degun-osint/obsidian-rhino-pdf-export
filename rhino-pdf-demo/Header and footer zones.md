---
title: Header and footer zones
author: Northwind Analysis Unit
case_id: NAU-2026-117
rhino-pdf:
  theme: Minimal
  headerLeft: "{title}"
  headerCenter: "{classification}"
  headerRight: "{author}"
  footerLeft: "{section}"
  footerCenter: "Case {fm.case_id}"
  footerRight: "Page {page} of {pages}"
  headerRule: true
  footerRule: true
  runningCase: uppercase
  runningLetterSpacing: 0.08em
  runningFontSize: 7.5pt
  sectionLevel: h2
  classificationText: "EXERCISE · {fm.case_id}"
  watermarkText: DEMO
  watermarkOpacity: 0.06
  pageBreakBeforeH2: true
---

# Header and footer zones

Every page of this PDF carries six zones: three at the top, three at the bottom. Each one is a short text set in the theme or, as here, in the note's frontmatter. Each heading 2 of this note starts a new page (`pageBreakBeforeH2: true`), so that the bottom-left zone, which shows the current section, changes from page to page.

## The six zones

The zones are `headerLeft`, `headerCenter`, `headerRight`, `footerLeft`, `footerCenter` and `footerRight`. This note sets all six:

```yaml
rhino-pdf:
  headerLeft: "{title}"
  headerCenter: "{classification}"
  headerRight: "{author}"
  footerLeft: "{section}"
  footerCenter: "Case {fm.case_id}"
  footerRight: "Page {page} of {pages}"
```

In the frontmatter, quote every value that holds a `{`. Unquoted, `footerLeft: {section}` is read by YAML as a structure, refused, and the zone stays empty.

A zone holds two lines at most; a longer text ends with an ellipsis.

## Variables

A zone takes the variables of every text of the plugin:

| Variable | Value |
| --- | --- |
| `{title}` | The note's title: its first heading 1, or its file name |
| `{filename}` | The file name, without extension |
| `{author}` | The `author` field of the frontmatter |
| `{date}`, `{time}` | The date and time of the export |
| `{fm.case_id}` | Any frontmatter field, here `case_id` |

And, because a zone is drawn on every page:

| Variable | Value |
| --- | --- |
| `{page}`, `{pages}` | The page number, the page count |
| `{section}` | The last heading of the section level met so far |
| `{logo}` | The theme's logo |
| `{classification}` | The classification text |

## Sections

`{section}` shows the last heading of the **section level** (`sectionLevel`) met on the page or before it: heading 2 by default, heading 1 or 3 on request. The cover and the table of contents are never taken.

This page shows "Sections" at the bottom left; the previous one showed "Variables".

## Rules and typography

**Rule under the header** (`headerRule`) and **Rule above the footer** (`footerRule`) draw a line across the width of the text, in the rule color. The size, color, case and letter spacing of all six zones are settings of their own: here `7.5pt`, uppercase, spaced by `0.08em`.

```yaml
rhino-pdf:
  headerRule: true
  footerRule: true
  runningCase: uppercase
  runningLetterSpacing: 0.08em
  runningFontSize: 7.5pt
```

## Empty zones

A zone left empty shows what the older settings put there, so a theme that sets no zone keeps the look it had:

| Zone | When empty |
| --- | --- |
| Header left | the header text (`headerText`) |
| Header center | the classification |
| Header right | the header logo (`showHeaderLogo`) |
| Footer center | the page number and the footer text |
| Footer left, footer right | nothing |

A zone that shows `{page}` or `{pages}` takes the page number away from the footer center, so it is never printed twice.

## Classification and watermark

The **classification** (`classificationText`) is a marking such as "RESTRICTED", in its own color (`classificationColor`). It takes the variables too: here `EXERCISE · {fm.case_id}`. Without zones, it is centered at the top of every page, cover included.

The **watermark** (`watermarkText`) is a large text across every page: color, opacity, size and angle are settings of their own. This note prints "DEMO" at 6 % opacity.

```yaml
rhino-pdf:
  classificationText: "EXERCISE · {fm.case_id}"
  watermarkText: DEMO
  watermarkOpacity: 0.06
```
