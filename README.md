# Rhino PDF Export for Obsidian

Export Markdown notes to beautifully styled PDFs with configurable themes: colors, logo, header/footer, watermark, PDF bookmarks, legal notice.

## What's new in 1.5.0

Theme customization. Every new setting defaults to the 1.4 look.

- **Palette and headings**: text, muted, surface and rule colors, page background up to the edges of the sheet; a heading font; size, weight, color, case, letter spacing and decoration for headings 1 to 4
- **Header and footer zones**: six zones with their own text, `{page}`, `{section}`, `{logo}`, `{classification}`, and optional rules
- **Cover templates**: "Band" and "Minimal", full-page covers with an eyebrow, a header, a classification stamp, an info grid, a background color or image
- **Component styles**: numbered lists, bullets, tables, table header, quotes, callouts, code blocks, horizontal rules
- **Table of contents** depth and dot leaders, **image captions**
- **Language and hyphenation**, per theme or per note
- **Custom CSS** per theme, for what the settings do not cover
- **Four new built-in themes**: Dossier, Report, Academic and Memo, with the Archivo and Spectral fonts bundled; [`rhino-pdf-demo/Dossier report.md`](rhino-pdf-demo/Dossier%20report.md) is a note to try Dossier on
- **Tables across pages**: the header row repeats on each page, columns keep their widths, a table wider than the page is fitted to it
- **Text no longer lost in tables and code blocks**: rows and code lines cut off at the bottom of a page are now carried to the next one
- **Changes to existing exports**: the title is no longer printed twice with a cover, page 1 keeps its header and footer without one, Letter landscape, Legal and Tabloid sizes are applied, the classification shows on the cover

See [CHANGELOG.md](CHANGELOG.md) for the full list, and how to get the 1.4 behavior back.

## What's new in 1.4.0

Groundwork for theme customization, with PDFs identical to 1.3.4. Visible changes:

- **Progress**: every export shows where it is (rendering, laying out with the page count, writing the PDF)
- **Cancel**: a Cancel button in the export modal, the batch modal and the quick-export notice; a cancelled export writes no file
- **Preview status**: the page count under the preview, or why the preview failed
- **Lighter and more private**: paged.js is no longer embedded in each generated document (about 37 KB instead of 1.3 MB), and temporary documents go to a private folder readable by your account only
- **Fixes**: a `&` in a displayed URL no longer shows as `&amp;`; a failed merged export is reported instead of leaving the button disabled

See [CHANGELOG.md](CHANGELOG.md) for the full list.

## What's new in 1.3.0

Configuration is now layered: **the theme carries the defaults, the note overrides them, the export modal has the last word.**

- **"This document" section** in the export modal: subtitle, cover, table of contents, watermark and classification, changeable right before exporting
- **"Save to note"**: writes those overrides into the note's frontmatter, so a one-off tweak becomes reproducible
- **`theme:` frontmatter key**: pin a base theme per note
- **`order:` frontmatter key**: sort chapters in a merged export, without `01-` filename prefixes
- **Embedded fonts**: point a theme at font files in your vault and they are inlined into the PDF. Family, weight and style are read from the file itself; "Import from folder" configures a whole family in one click
- **Offline**: fonts are bundled; the only network requests are web images the note itself links to
- **Quick export command**: no dialog, straight to a PDF next to the note
- **Duplicate** any theme, built-ins included

⚠️ **Breaking**: `rhino-pdf` frontmatter must now be valid YAML — quote values containing `{`, `:` or `#`. See the [changelog](CHANGELOG.md).

## Features

- **Built-in themes**: Minimal (clean, serif), Dossier (investigation report: band cover, dotted contents, three-zone header and footer, Archivo and Spectral), Report (Inter, classic cover), Academic (Spectral, numbered headings, captions), Memo (no cover, compact). Duplicate one to make it yours
- **Custom themes**: create and configure your own themes (colors, logo, fonts, margins, legal notice)
- **Theme import/export**: share themes as JSON files
- **Theme persistence**: custom themes are stored in `.obsidian/rhino-pdf-themes.json`, outside the plugin folder (survives plugin updates)
- **Live preview**: PDF preview in the export and batch modals before generating, with the page count
- **Progress and cancel**: each export shows its progress and can be cancelled without leaving a file behind
- **Batch export**: export all notes in a folder with one click (right-click on folder)
- **Merge mode**: combine all notes in a folder into a single PDF with a full table of contents
- **Table of contents**: auto-generated from H2 and H3 headings (or H2 only), clickable, with page numbers, customizable title and optional dot leaders
- **Heading numbering**: optional automatic numbering of H2/H3 (1, 1.1, …), synced with the table of contents
- **External links**: optionally show link URLs inline or as page footnotes
- **YAML frontmatter**: override theme settings per note via the `rhino-pdf` key, including which theme to use
- **Export overrides**: change subtitle, cover, TOC, watermark and classification in the export modal, then save them to the note or to the theme
- **Obsidian callouts**: full callout rendering with colors and icons (all standard types + [Callout Manager](https://github.com/eth-p/obsidian-callout-manager) compatibility)
- **Watermark**: optional text watermark on every page (configurable text, color, opacity, font size, rotation)
- **Dynamic headers/footers**: header, footer and classification text support `{title}`, `{filename}`, `{author}`, `{date}`, `{time}` and `{fm.key}` (any frontmatter field), resolved at export time
- **Header and footer zones**: left, center and right, top and bottom, each with its own text; page number, current section, logo and classification can go in any of them
- **Palette and headings**: text, muted, surface and rule colors; heading font; size, weight, color, case, letter spacing and decoration per heading level
- **Cover templates**: classic, or a full-page "Band" or "Minimal" cover with an optional background image
- **Component styles**: numbered lists, bullets, tables, table header, quotes, callouts, code blocks and horizontal rules each come in a few styles
- **Image captions**: the text of an image link printed under the image
- **Language and hyphenation**: document language and automatic hyphenation, per theme or per note
- **Tables across pages**: header row repeated, column widths kept, wide tables fitted to the page
- **PDF bookmarks**: clickable outline (H1/H2/H3) generated automatically in the PDF, visible in any PDF reader's sidebar
- **PDF metadata** (optional, per theme): title/author/subject/keywords written into the document properties, read from the note frontmatter
- **Classification banner**: optional text (e.g. "RESTRICTED") centered on every page, including the cover
- **Manual page breaks**: insert `<!-- pagebreak -->` in a note to force a new page
- **Automatic page breaks**: optionally start a new page before every H1/H2/H3 (per theme)
- **Cover info block**: pick frontmatter fields (author, date, …) to list in a table on the cover, via checkboxes in the export modal; persisted per note (`coverInfo`) or per theme
- **Merge ordering**: sort notes of a merged export with the `order` frontmatter key
- **Quick export**: "Export note as PDF with last settings" skips the modal entirely
- **Edit theme shortcut**: "Edit theme" button in the export modal opens the theme editor without losing your overrides
- **Logo**: displayed on cover page + small version in the top-right corner of subsequent pages
- **Pagination**: configurable footer format (`{page}` / `{pages}`, via paged.js CSS counters)
- **Legal notice**: optional block at the end of the document
- **CSS Paged Media**: rendered via paged.js (running headers, margin boxes, page counters)
- **Embedded fonts**: reference font files from your vault (woff2, woff, ttf, otf) and they are inlined into the PDF — same rendering on every machine, even if the font is not installed
- **Offline**: paged.js and the Inter, JetBrains Mono, Archivo and Spectral fonts are bundled locally, and a PDF only carries the ones its theme uses. The export itself fetches nothing: the only network requests are images the note links to on the web (`![](https://…)`), which Obsidian already loads to display the note. A note without web images exports air-gapped
- **Private temporary files**: the documents being previewed or exported are written to a temporary folder readable by your account only, removed when the plugin unloads

## Installation

Requires Obsidian 1.13 or later, desktop only. On an older Obsidian, the community plugin browser offers 1.5.0, the last version that runs there.

### From Obsidian

Settings → Community plugins → Browse → search "Rhino PDF Export" → Install → Enable. Or get it there : https://community.obsidian.md/plugins/rhino-pdf-export

### Manual

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/latest), then copy them into your vault at `.obsidian/plugins/rhino-pdf-export/`.

### From source

```bash
git clone https://github.com/degun-osint/obsidian-rhino-pdf-export.git
cd obsidian-rhino-pdf-export
npm install && npm run build
cp main.js manifest.json styles.css /path/to/vault/.obsidian/plugins/rhino-pdf-export/
```

## Usage

- **Command palette**: `Export note as PDF`, or `Export note as PDF with last settings` to skip the modal
- **Right-click** on a `.md` file → `Export note as PDF`
- **Right-click** on a folder → `Export folder as PDF`

The export modal shows a live PDF preview (with its page count underneath), lets you pick the theme, and opens a **"This document"** section for the settings you want to change just this once.

For folder export, a toggle lets you merge all notes into a single PDF with a global table of contents.

While an export runs, its button (or the batch progress line) shows the current step and the number of pages laid out so far. **Cancel** stops it; nothing is written. In a batch, the PDFs already generated stay, and the notice says how many.

## Where settings live

Three layers, resolved in this order — **the export modal wins, then the note, then the theme**:

| Layer | Holds | Edited in |
|---|---|---|
| **Theme** | The charter: colors, fonts, headings, components, header and footer zones, cover template, logo, margins, page size, legal notice | Settings → theme editor |
| **Note** | What is specific to this document: subtitle, watermark, classification, cover info | The `rhino-pdf` frontmatter key |
| **Export** | A one-off change, before hitting Export | The "This document" section |

Two buttons bridge the layers. **Save to note** writes the modal's overrides into the note's frontmatter — that is how a one-off tweak becomes reproducible. **Save as theme default** promotes them to the theme instead, duplicating it first if it is built-in.

## YAML frontmatter

Add a `rhino-pdf` block in a note's frontmatter to override theme settings:

```yaml
---
rhino-pdf:
  theme: "Corporate Report"      # pin a theme, by name or id
  primaryColor: "#e63946"
  showCover: false
  subtitle: "My subtitle"
  watermarkText: "DRAFT"
  headerText: "{title} — {date}"
  classificationText: "RESTRICTED"
  pageBreakBeforeH2: true
  language: fr                   # hyphenation follows the French rules
  hyphenation: auto
  footerLeft: "{section}"        # quoted, like every value holding `{`
  coverInfo: [author, case_id]   # cover info block for this note
  order: 2                       # position in a merged folder export
  margins:
    top: 30mm
    bottom: 30mm
---
```

Every theme field is supported except `id`, `name` and `builtin` — a note must not be able to rename the theme it resolves against.

`theme:` looks for your own themes first: a theme of yours named "Report" is the one a note asking for `theme: Report` gets, not the built-in one.

Values must be **valid YAML**. Quote anything containing `{`, `:` or `#`, or YAML will read it as structure:

```yaml
rhino-pdf:
  paginationFormat: "{page} / {pages}"   # quoted — `{` would open a flow mapping
  primaryColor: "#e63946"                # quoted — `#` would start a comment
```

Unknown or invalid keys are ignored rather than applied, and the export modal shows a badge listing them.

## Help & reference

### Text variables

Header, footer, header and footer zones, classification, and the cover's eyebrow, header and footer resolve these placeholders at export time:

| Variable | Value |
|---|---|
| `{title}` | Note title (first `# H1`, or filename) |
| `{filename}` | Note file name (without extension) |
| `{author}` | Frontmatter `author` field |
| `{date}` | Export date (locale format) |
| `{time}` | Export time (locale format) |
| `{fm.KEY}` | Any frontmatter field, e.g. `{fm.case_id}` |

Header text, footer text and the six zones, drawn on every page, also accept:

| Variable | Value |
|---|---|
| `{page}` | Page number |
| `{pages}` | Total page count |
| `{section}` | The last heading of the "Section heading" level met on the page or before it (heading 2 by default) |
| `{logo}` | The theme's logo |
| `{classification}` | The classification text |

### Manual page break

Put this on its own line anywhere in a note to force a new page:

```markdown
<!-- pagebreak -->
```

### Automatic page breaks

In the theme editor (Page layout → "Page breaks"), toggle **Before heading 1/2/3** to start a new page before every heading of that level. Cover and table-of-contents headings are never affected.

Set `pageBreakBeforeH2: true` in a note's frontmatter and it applies to that note only, including inside a merged folder export.

### Merge order

In a merged folder export, notes are sorted by their `rhino-pdf.order` frontmatter key, then alphabetically. Notes without one come last.

```yaml
---
rhino-pdf:
  order: 1
---
```

### Quick export

`Export note as PDF with last settings` exports without opening the modal. It uses the theme pinned by the note's `rhino-pdf.theme`, falling back to the last theme you used, and writes to the folder of your last export (or next to the note). **It overwrites an existing PDF of the same name without asking** — the destination is shown in the notice. The notice also shows the progress, and has a **Cancel** button.

### Classification banner

Set **Classification text** in the theme editor (or `classificationText` in frontmatter) to print a centered banner on every page, cover included (a stamp on the band and minimal covers). It supports the text variables above, so `DIFFUSION RESTREINTE — {fm.case_id}` works. Color is configurable.

### PDF metadata

Enable **PDF metadata** in the theme editor to fill the generated PDF's document properties from the note frontmatter (off by default):

| PDF property | Frontmatter field |
|---|---|
| Title | note title |
| Author | `author` |
| Subject | `subject` |
| Keywords | `keywords` or `tags` |

### Cover info block

In the export modal, under **This document → Cover info block**, each frontmatter field of the note appears as a checkbox. Tick the ones you want and they are listed as a label/value table on the cover page (requires a theme with a cover). Example frontmatter:

```yaml
---
author: Degun
subject: OSINT report
case_id: AFFAIRE-2026-0042
tags: [osint, report]
---
```

The selection is remembered where you save it: **Save to note** writes `coverInfo: [author, case_id]` into the note, and **Save as theme default** stores it as the theme's `coverInfoFields`, applied to every note exported with it.

### Embedded fonts

A font named in **Body font** / **Heading font** / **Code font** must be installed on the machine running the export, or it falls back silently. To avoid that, drop the font files in your vault and reference them under **Settings → theme → Embedded fonts**: they get inlined into the PDF, so the document renders identically everywhere.

Drop your font files in the vault, then either:

- **Import from folder** — pick the folder and every font in it becomes a row, ready to use;
- **Add font file** — start typing a path, pick from the suggestions.

Either way the family, weight and style are **read from the font file itself**, not guessed from its name. Variable fonts are detected and get their real range (`100 900` for Inter). Correct any field afterwards if you want to.

| Field | Example |
|---|---|
| Family | `Marianne` |
| File | `assets/fonts/Marianne-Regular.woff2` |
| Weight | `400`, or `100 900` for a variable font |
| Style | Normal / Italic |

Add one row per weight and style you actually use — with only a regular file, the bold is synthesized by the renderer and it shows in print. Then use the family in the font fields: `'Marianne', sans-serif`.

Supported formats are woff2 (recommended), woff, ttf and otf. Font collections (`.ttc`) are not supported — `@font-face` cannot use them. An embedded family takes precedence over a system font of the same name. If a file is missing or invalid, the export tells you rather than quietly falling back.

Inter, JetBrains Mono, Archivo and Spectral are already bundled with the plugin — no need to add them. A theme that names one of them gets the bundled version, even where the font is installed on the system; an embedded family of the same name still takes precedence.

### External links

The **External links** theme option controls how external (`http`/`https`) link
addresses are rendered:

- **Keep as links** — unchanged (clickable, address hidden)
- **Show inline** — appends ` (https://…)` after the link text
- **As footnote** — moves the address to a numbered footnote at the bottom of the page

### Pagination format

The footer page number uses a template with `{page}` and `{pages}`, so you can set
e.g. `{page} / {pages}`, `Page {page} of {pages}` or `- {page} -`.

### Heading numbering

Enable **Number headings** in the theme editor to automatically prefix H2/H3 with
`1`, `1.1`, … The numbering is computed at print time and stays in sync with the
table of contents.

### Clickable table of contents

Table-of-contents entries link to their heading and are clickable in the exported
PDF (in addition to the PDF bookmarks/outline shown in a reader's sidebar).

### Table of contents depth and style

**Table of contents depth** (`tocDepth`) lists headings 2 (`h2`) or headings 2 and 3 (`h3`, the default). In a merged export, `h2` lists the notes alone and `h3` the notes and their headings.

**Table of contents style** (`tocStyle`): `rule` puts a dotted line under each entry (the 1.4 look); `leaders` draws dots up to the page number, sets top entries in bold and page numbers in the accent color.

### Title heading and first page

With a cover page, the note's first heading 1 is left out of the body when it repeats the title already printed on the cover; in a merged export, a note's first heading 1 that repeats its title. Turn on **Keep the title heading in the body** (`titleHeadingInBody: true`) to keep it, as in 1.4.

Page 1 has no header, footer or page number only when it is a cover. **Bare first page** (`bareFirstPage: true`) makes page 1 bare whatever it holds, as in 1.4.

### Header and footer zones

Theme editor → **Header and footer zones**: three zones at the top of each page (`headerLeft`, `headerCenter`, `headerRight`), three at the bottom (`footerLeft`, `footerCenter`, `footerRight`). Each takes a text with the [variables](#text-variables), page number and current section included.

A zone left empty shows what the settings above it put there, so a theme that sets none looks like 1.4:

| Zone | When empty |
|---|---|
| Header left | the header text |
| Header center | the classification |
| Header right | the header logo |
| Footer center | the page number and the footer text |
| Footer left, footer right | nothing |

- `{page}` or `{pages}` in any zone removes the page number from the footer center, so it is not printed twice.
- A zone holds two lines at most; longer text ends with an ellipsis.
- **Section heading** (`sectionLevel`: `h1`, `h2` or `h3`) picks the heading `{section}` shows. Cover and table-of-contents titles are never taken.
- **Rule under the header** and **Rule above the footer** draw a line across the text width, in the rule color. Size, color, case and letter spacing of the header and footer text have their own settings.

In the frontmatter, quote zone values: unquoted, `footerLeft: {page}` is read by YAML as a mapping, rejected, and the zone stays empty.

```yaml
rhino-pdf:
  headerLeft: "{title}"
  headerRight: "{classification}"
  footerLeft: "{section}"
  footerRight: "{page} / {pages}"
```

### Cover templates

**Cover template** (`coverTemplate`), under Cover and contents:

- `classic`: the title block at the top of page 1, as before.
- `band` and `minimal`: a full page of its own, without header or footer. Top to bottom: the logo and **Cover header** (one line per line), with the classification as a stamp in its color beside them, **Cover eyebrow** (a small line above the title), the title, the subtitle, the cover info block as a two-column grid, **Cover footer**. "Band" sets the top block and the footer on bands of the primary color.

**Cover background** sets the page color of these two templates, and **Cover image** (a vault path) a picture shown full page behind them. The title holds four lines at most; if the cover is too full, the middle part is clipped and the header and footer keep their place.

The template is not offered in the export dialog: set it in the theme, or per note with `coverTemplate: band`.

### Headings and colors

The **Colors** group sets the **Text color** (running text), **Muted text color** (lower table-of-contents entries, legal notice title), **Surface color** (inline code, callouts without a color of their own) and **Rule color** (lines between table rows, the cover info block, header and footer rules).

**Page background** (`pageBackground`, white by default) colors the whole sheet, margins, header and footer included, with no white border. The classic cover takes it too; the band and minimal covers keep their own **Cover background**. Striped table rows and callout backgrounds are tinted from it; code blocks and quotes keep their own fill. It can be set per note:

```yaml
rhino-pdf:
  pageBackground: "#f4eadd"
```

**Heading font** takes a CSS font stack like the body font; `inherit` (the default) uses the body font. Headings 1 to 4 each have their group:

| Setting | Key (heading 2) | Values |
|---|---|---|
| Size | `h2Size` | a CSS length, e.g. `14pt` |
| Weight | `h2Weight` | 100 to 900 |
| Color | `h2Color` | `primary`, `accent`, `text`, `muted` |
| Case | `h2Case` | `none`, `uppercase` |
| Letter spacing | `h2LetterSpacing` | e.g. `0.05em` |
| Decoration | `h2Decoration` | `none`, `rule` (full width), `bar` (short, in the accent color) |

Defaults reproduce 1.4: heading 2 in 14 pt with a rule, heading 3 in 11 pt in the accent color, heading 4 at the body size. Heading 1 has its own style since 1.5: 20 pt, primary color.

### Component styles

Theme editor → **Components**. The first value is the default, the 1.4 look.

| Setting | Key | Values |
|---|---|---|
| Numbered lists | `listNumberStyle` | `default`, `big`, `circled` |
| Bullet lists | `bulletStyle` | `default` (discs), `dash`, `square` |
| Tables | `tableStyle` | `zebra` (striped rows), `lined`, `boxed` |
| Table header | `tableHeader` | `filled` (primary color), `rule` (primary text over a rule) |
| Table header case | `tableHeaderCase` | `none`, `uppercase` (also smaller and letter-spaced) |
| Quotes | `quoteStyle` | `tinted`, `bar`, `plain` (italic, indented) |
| Callouts | `calloutStyle` | `obsidian` (tinted, with a bar), `flat`, `bordered` |
| Code blocks | `codeStyle` | `dark`, `light` (surface and text colors) |
| Horizontal rules | `ruleStyle` | `gradient`, `line`, `dots` |
| Image captions | `imageCaptions` | `off`, `below` |

Big and circled numbers, in the accent color, apply to top-level lists, and keep counting across pages. Dashes and squares leave task checkboxes alone.

### Image captions

With **Image captions** set to `below`, the text of an image link is printed under the image, centered with it: `![[image.png|Caption]]` or `![Caption](image.png)`. A size (`![[image.png|300]]`) or a file name is never taken for a caption. A caption never starts a page without its image.

### Language and hyphenation

**Language** (`language`) is the language of the text, as a BCP 47 tag: `en` (the default), `fr`, `de-CH`, `pt-BR`… It becomes the document's language, and hyphenation follows its rules.

**Hyphenation** (`hyphenation`: `off` by default, or `auto`) breaks long words at line ends, in the running text only: headings, table headers, code, links, diagrams, the cover, the table of contents and the header and footer are never hyphenated.

Both can be set per note. In a merged export, each note keeps its own language and hyphenation.

Hyphenation uses your system's dictionary for the language. It is checked on macOS; Windows and Linux are not checked yet. Without a dictionary for the language, nothing is hyphenated and the export is otherwise unchanged.

```yaml
rhino-pdf:
  language: fr
  hyphenation: auto
```

### Tables across pages

- A table cut by a page repeats its header row on each page it continues on. The only exception: a row that fits on a page alone but not under the header takes that page without it.
- Column widths are measured once on the whole table and kept on every page.
- A table wider than the page is fitted to it: long links and inline code first become breakable anywhere, then the table text shrinks, down to 70 %, then any word may break.
- A row taller than a page is split across pages. The cells after the one the page cuts start on the next page, leaving the rest of their column empty on the first.
- A table header, or a heading right before a table, is never left alone at the bottom of a page.

Tables with merged cells (`colspan`, `rowspan`, HTML only) keep their widths free from page to page.

### Custom CSS

**Custom CSS**, at the bottom of the theme editor, is a stylesheet of the theme's own, for what the settings do not offer. It comes after every other rule of the PDF, so it wins over them. The theme's colors are there as `var(--rh-primary)` and `var(--rh-accent)`. Margin boxes of `@page` work, as paged.js reads them. A box the theme does not use also prints on the classic cover; `@page :first` takes it off:

```css
h2 { border-left: 3pt solid var(--rh-accent); padding-left: 6pt; }
@page { @bottom-left { content: "Internal use"; font-size: 8pt; } }
@page :first { @bottom-left { content: none; } }
```

Page size and margins belong to the theme settings, not to custom CSS: diagrams and covers are sized from the settings, and a `size` or `margin` set here would no longer match them.

The body is the note's HTML as Obsidian renders it. The cover, the table of contents and each note of a merged export are in `.cover`, `.toc` and `.merged-section`: these class names, and anything else the plugin adds, may change between versions.

The export loads nothing from outside, and a theme can be shared, so a stylesheet that could load something is refused: `url()` takes `data:` URLs only, and `@import`, `image-set()` and backslash escapes outside quoted strings (`u\72l(…)`) are not accepted. An unterminated string or comment, or unbalanced brackets, are refused too. The editor shows why and does not save until it is fixed; an imported theme comes without it, and the import notice says so.

Page break rules (`break-before`, `break-after`) apply in the order of the stylesheet, not by specificity: being last, yours win over the theme's breaks before headings and over the break between merged notes. Custom CSS cannot be set from a note's frontmatter.

paged.js, which lays out the pages, ignores two kinds of rules without saying so: a selector with the `+` combinator (`h2 + p`; `~` and `>` work), and an `:nth-child()` with an offset (`3n+2`; `3n` and `even` work). Break rules are the exception for `+`.

## Callouts

All standard Obsidian callout types are supported with their colors and icons:

`note`, `abstract`/`summary`/`tldr`, `info`, `tip`/`hint`/`important`, `success`/`check`/`done`, `question`/`help`/`faq`, `warning`/`caution`/`attention`, `failure`/`fail`/`missing`, `danger`/`error`, `bug`, `example`, `quote`/`cite`

Nested callouts are supported. Custom callouts from the [Callout Manager](https://github.com/eth-p/obsidian-callout-manager) plugin are also supported (colors via CSS custom properties) — custom icons are not carried over, but styling (color, background) is preserved.

A callout type colored by a CSS snippet, your Obsidian theme or Callout Manager keeps that color in the PDF. The color is read from the Obsidian of whoever exports the note: on a machine set up differently, the same note can come out in other colors. The standard types keep the plugin's own palette. A callout title is never left alone at the bottom of a page. The **Callouts** setting offers three looks (see [Component styles](#component-styles)).

## Content blocks

Six callout types are laid out as blocks in the PDF: an opening paragraph, a tinted box, label and text rows, columns, cards, and severity rows. In Obsidian they stay ordinary callouts, so the note reads as it is. [`rhino-pdf-demo/Content blocks.md`](rhino-pdf-demo/Content%20blocks.md) shows them all; export it with the Dossier theme, or any other: the blocks take the theme's colors.

````markdown
> [!lead]
> **The opening sentence of the report.** The rest of the paragraph.

> [!memo]
> A remark set apart in a tinted box.

> [!kv] Priority 1: immediate *0–72 h*
> - **Protect the people** : Place the engineer under a security protocol.
> - **Go to court** : Refer to the prosecutor.

> [!kv|3] Source codes
> - `JC` chat Jansen–Carel
> - `CK` chat Carel–Kemp
> - `REG` registries and deeds

> [!cols|2] Confidence level
> - **High** : Coordinated conduct and state attribution.
> - **Moderate** : Named attribution of the email.

> [!cards|3]
> - **E** *Established* Fact backed by a primary source.
> - **P** *Probable* Several converging clues.
> - **H** *Hypothesis* Inference from a single clue.

> [!severity|critical] 01
> **Capital.** A stake opened to an investor that was not vetted.
````

- **kv**: one row per list item. The item's first bold is its label, or its first inline code, shown as a chip; the colon after it is dropped. `kv|2` to `kv|4` put two to four pairs on a row. An item without a label keeps all its text.
- **cols**: one column per item, its bold above it. **cards**: one card per item, the bold as a large mark, the italic as its label; the cards take the primary color, the primary lightened and the accent, in turn. The number after `|` (1 to 4) sets how many per row; without it, one per item.
- **severity**: one callout per row. The word after `|` is the level, printed as typed; `critical`, `high`, `moderate` and `low` (and `critique`, `élevée`, `haute`, `modérée`, `moyenne`, `faible`…) take the colors of the **Blocks** settings, any other word the accent color. The callout's title is the row's number.
- **Titles**: a title typed after the type becomes the group's title, in small capitals above a rule (*italics* in it are muted). Without one, nothing is printed.
- **Page breaks**: a row, a card row or a severity row is never cut by a page unless it is taller than a page; a lead or a memo breaks like a paragraph; a group title is never left alone at the bottom of a page.

## Theme Configuration

Settings → Rhino PDF Export:

- Browse built-in themes
- Duplicate any theme, built-ins included, to start from it
- Create custom themes with **+**; each opens on a page of its own, to edit, export, duplicate or delete it
- Import / export themes as JSON
- Search: Obsidian's settings search finds every theme setting, listed under the theme's name
- Per theme: colors, logo (vault path), cover page, subtitle, cover info block, table of contents (+ custom title), heading numbering, header logo, header text, pagination format, footer text, external link display, classification banner (text + color), watermark (text, color, opacity, size, rotation), legal notice, PDF metadata, fonts, embedded font files, font size, page size, orientation, margins, page break before headings (H1/H2/H3); since 1.5, palette, heading font and per-level heading settings, language and hyphenation, component styles, image captions, cover template, table of contents depth and style, header and footer zones, custom CSS; since 1.6, the colors of the severity levels of [content blocks](#content-blocks)
- Header/footer/classification text support variables (see [Help & reference](#help--reference))

## Development

```bash
npm install
npm run dev     # watch mode
npm run build   # production
```

### Tests

```bash
npm test                 # unit, settings UI and 1.3 compatibility tests (Node, ~1 s, run in CI)
npm run typecheck
npx eslint src/
npm run test:render      # renders the test documents in headless Chrome (macOS, needs Chrome and poppler)
npm run test:render -- --against <commit>   # page-by-page pixel comparison with another version
```

`test:render` checks that every test document finishes laying out with nothing missing (table rows, code lines, callouts, page numbers), then compares the text of each page to a stored baseline. `--against` builds the same documents with the sources of another commit and compares the pages pixel by pixel, plus heading anchors, table of contents, bookmarks, displayed URLs and images.

### Structure

```
src/
├── main.ts           # Entry point, commands and context menus
├── schema.ts         # Theme field registry: types, defaults, editor groups, migrations
├── types.ts          # DocConfig, PluginSettings (re-exports PdfTheme, CustomFont)
├── themes.ts         # Built-in themes + factory + duplication
├── settings.ts       # Settings tab (theme editor, JSON import/export)
├── modal.ts          # Export modal
├── batch.ts          # Batch export (full folder)
├── preview.ts        # Live preview shared by both modals
├── doc-config-ui.ts  # "This document" overrides section, shared by both modals
├── frontmatter.ts    # rhino-pdf validation + theme resolution
├── css-guard.ts      # Checks a theme's custom CSS: nothing that loads a resource
├── export.ts         # Shared note → PDF pipeline + asset cache
├── settle.ts         # Waits for renders that finish after the note is rendered
├── font-meta.ts      # sfnt/woff/woff2 parser: family, weight, style
├── font-picker.ts    # Vault font autocomplete + folder import
├── fit-svg.ts        # Scales diagrams and SVG drawings to the printable page
├── render.ts         # HTML generation + generated part of the stylesheet
├── blocks.ts         # Content blocks: lead, memo, kv, cols, cards, severity callouts
├── print.css         # Static print stylesheet, driven by CSS variables
├── session.ts        # Private per-session temporary folder (paged.js, documents)
├── layout.ts         # Waiting for paged.js, progress, cancellation
├── pdf.ts            # Electron BrowserWindow + printToPDF
├── remote.ts         # Electron remote access
└── vendor/
    ├── paged.polyfill.txt   # paged.js v0.4.3 bundled
    ├── inter.css            # Inter, woff2 inlined as data URIs
    ├── jetbrains-mono.css   # JetBrains Mono, same
    ├── archivo.css          # Archivo, same
    └── spectral.css         # Spectral, same

scripts/
├── defines.mjs       # Build-time constants, shared by the build and the tests
└── vendor-fonts.mjs  # Regenerates the vendored font stylesheets

rhino-pdf-demo/
├── Dossier report.md   # Demonstration note for the Dossier theme
└── Content blocks.md   # Demonstration note for the content blocks
```

Fonts are vendored, not fetched. `node scripts/vendor-fonts.mjs` re-downloads Inter, JetBrains Mono, Archivo and Spectral from Google Fonts (or only the stylesheets named as arguments), keeps the latin and latin-ext subsets, and inlines each woff2 as a data URI. Inter, JetBrains Mono and Archivo are variable fonts: one `@font-face` per subset carries a `font-weight` range. Spectral is static: one rule per subset, style and weight.

### Tech Stack

- TypeScript + esbuild
- Obsidian API (MarkdownRenderer, Plugin, Modal, SettingTab)
- paged.js v0.4.3 (CSS Paged Media polyfill, bundled locally)
- pdf-lib (PDF bookmarks/outline generation)
- Electron BrowserWindow + printToPDF

## Acknowledgments

Inspired by [Better Export PDF](https://github.com/l1xnan/obsidian-better-export-pdf).

This plugin bundles and redistributes the following MIT-licensed libraries:

- [paged.js](https://pagedjs.org) v0.4.3 — CSS Paged Media polyfill © 2018 Adam Hyde
- [pdf-lib](https://github.com/Hopding/pdf-lib) v1.17.1 — PDF generation © 2019 Andrew Dillon

And the following typefaces, under the SIL Open Font License 1.1:

- [Inter](https://github.com/rsms/inter) © 2016 The Inter Project Authors
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) © 2020 The JetBrains Mono Project Authors

Their full license texts are reproduced in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

GPLv3
