---
title: Headings and colors
author: Northwind Analysis Unit
rhino-pdf:
  theme: Minimal
  primaryColor: "#2f3e46"
  accentColor: "#bc6c25"
  textColor: "#283618"
  mutedColor: "#6c757d"
  surfaceColor: "#efe6d8"
  ruleColor: "#d8cbb6"
  pageBackground: "#fbf7f0"
  headingFont: "'Archivo', sans-serif"
  h1Size: 26pt
  h1Weight: 800
  h1Case: uppercase
  h1LetterSpacing: 0.04em
  h1Decoration: bar
  h2Size: 15pt
  h2Color: accent
  h2Decoration: rule
  h3Size: 11pt
  h3Color: primary
  h3Case: uppercase
  h3LetterSpacing: 0.1em
  h4Color: muted
  h4Weight: 600
---

# Headings and colors

This note keeps the **Minimal** theme and changes its palette and its headings from the frontmatter. Compare it with the same note exported with Minimal as it is: delete the `rhino-pdf` block, or pick another theme at the top of the export.

## The palette

Seven colors make the palette of a theme:

| Setting | Key | Used for |
| --- | --- | --- |
| Primary | `primaryColor` | Headings, table headers, cover bands |
| Accent | `accentColor` | Heading 3 by default, heading bars, numbers of big lists, content blocks |
| Text | `textColor` | Running text |
| Muted text | `mutedColor` | Lower entries of the contents, the legal notice title |
| Surface | `surfaceColor` | Inline code, callouts without a color of their own |
| Rule | `ruleColor` | Lines between table rows, header and footer rules |
| Page background | `pageBackground` | The whole sheet, margins included |

This page is printed on `#fbf7f0`, edge to edge: the margins and the header take the background too. Striped table rows are tinted from it, so they stay visible on any background.

> [!tip] Hex in quotes
> A color starts with `#`, which YAML reads as the start of a comment. Quote it: `primaryColor: "#2f3e46"`.

## Headings

### Four levels, six settings each

Headings 1 to 4 each have a size, a weight, a color taken from the palette (`primary`, `accent`, `text` or `muted`), a case, a letter spacing and a decoration.

| Setting | Key for heading 2 | Values |
| --- | --- | --- |
| Size | `h2Size` | A CSS length: `15pt`, `1.2em` |
| Weight | `h2Weight` | 100 to 900 |
| Color | `h2Color` | `primary`, `accent`, `text`, `muted` |
| Case | `h2Case` | `none`, `uppercase` |
| Letter spacing | `h2LetterSpacing` | `0.05em` |
| Decoration | `h2Decoration` | `none`, `rule`, `bar` |

### Decorations

`rule` draws a line across the full width under the heading. `bar` draws a short bar in the accent color, as under the title of this note. Heading 1 here is uppercase, spaced, with a bar; heading 2 is in the accent color over a rule; heading 3, the one just above, is small capitals in the primary color.

#### A heading 4

Heading 4 takes the size of the text by default, here in the muted color.

### The heading font

**Heading font** (`headingFont`) is a font stack like the body font. `inherit`, the default, keeps the body font. This note sets its headings in Archivo, bundled with the plugin with Inter, JetBrains Mono and Spectral: these four print the same on every machine, installed or not.

## Fonts of your own

A font named in a theme must be installed on the machine that exports, or another one takes its place without warning. To make a theme portable, put the font files in the vault and add them under **Embedded fonts** in the theme settings: they are copied into the PDF. Family, weight and style are read from the files themselves.

Embedded fonts are a theme setting only: a note cannot point at a file of the vault.
