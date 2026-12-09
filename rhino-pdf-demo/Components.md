---
title: Components
author: Northwind Analysis Unit
rhino-pdf:
  theme: Minimal
  primaryColor: "#1f4e79"
  accentColor: "#c0392b"
  listNumberStyle: big
  bulletStyle: dash
  tableStyle: boxed
  tableHeader: rule
  tableHeaderCase: uppercase
  quoteStyle: bar
  calloutStyle: bordered
  codeStyle: light
  ruleStyle: dots
  imageCaptions: below
---

# Components

Each kind of block of a note (lists, tables, quotes, callouts, code, rules, images) comes in a few styles. This note switches every one of them away from its default, from the frontmatter:

```yaml
rhino-pdf:
  listNumberStyle: big       # default, big, circled
  bulletStyle: dash          # default, dash, square
  tableStyle: boxed          # zebra, lined, boxed
  tableHeader: rule          # filled, rule
  tableHeaderCase: uppercase # none, uppercase
  quoteStyle: bar            # tinted, bar, plain
  calloutStyle: bordered     # obsidian, flat, bordered
  codeStyle: light           # dark, light
  ruleStyle: dots            # gradient, line, dots
  imageCaptions: below       # off, below
```

The first value of each line is the default. Change one, export again, and only that component changes.

## Lists

Big numbers, in the accent color, apply to the top level of a numbered list and keep counting when the list continues on the next page:

1. Collect the company registers of the three countries.
2. Match the directors against the staff network.
3. Date every document, then sort them on one timeline.
4. Rate each source and each piece of information.

Dashes replace the bullets; task checkboxes keep their own look:

- Registers of beneficial owners
- Court decisions
  - First instance
  - Appeal
- [x] Headers of the threatening email checked
- [ ] Patent family of the foreign filing

## Tables

| Source | Country | Rating | Collected |
| --- | --- | --- | --- |
| Company register | Westmere | A1 | 2026-11-03 |
| Board minutes | Westmere | A1 | 2026-11-04 |
| Trade newsletter | Corvane | B2 | 2026-11-06 |
| Social networks | n/a | B3 | 2026-11-09 |

`boxed` draws every cell; `lined` keeps the lines between rows only; `zebra`, the default, stripes the rows. The header is a filled band of the primary color by default; `rule` writes it in the primary color over a line.

## Quotes

> The fund's representative still sits on the board, and a renewed offer for 49 % of the capital is on the table.

`bar` keeps a bar in the accent color without a background; `plain` sets the quote in italics, indented.

## Callouts

> [!warning] The operation is still running
> The board's answer is expected on 1 December 2026.

> [!info]
> A callout keeps its color in every style: `obsidian` tints its background, `flat` drops the bar, `bordered` draws a frame around it.

## Code

```python
def rate(reliability: str, credibility: int) -> str:
    """Return the rating of a piece of information, e.g. A1."""
    return f"{reliability}{credibility}"
```

`light` sets code on the surface color in the text color; `dark`, the default, on a dark background.

## Rules

A horizontal rule separates two parts of a text:

---

`dots` prints three dots, `line` a thin line, `gradient` a line fading from the primary to the accent color.

## Images and captions

With `imageCaptions: below`, the text of an image link is printed under the image:

![[harbour-plan.svg|Plan of the Brightwater yard, quay 3]]

The caption comes from `![[image.svg|Caption]]` or `![Caption](image.svg)`. A size (`![[image.svg|300]]`) or a file name is never taken for a caption, and a caption never starts a page without its image.

## Diagrams

Diagrams are scaled to fit the page, whatever their size:

```mermaid
flowchart LR
  F[Fund] -->|20 % stake| B[Brightwater Yards]
  D[Doctoral student] -->|copies results| C[Corvane Marine]
  C -->|patent filed abroad| P[Patent office]
  F -.->|controlled by| C
```
