# Components

## Styles

Each kind of block comes in a few styles, under **Components** in the theme's settings. The first value is the default.

| Setting | Key | Values |
| --- | --- | --- |
| Numbered lists | `listNumberStyle` | `default`, `big`, `circled` |
| Bullet lists | `bulletStyle` | `default` (discs), `dash`, `square` |
| Tables | `tableStyle` | `zebra` (striped rows), `lined`, `boxed` |
| Table header | `tableHeader` | `filled` (a band of the primary color), `rule` (primary text over a line) |
| Table header case | `tableHeaderCase` | `none`, `uppercase` (also smaller and spaced) |
| Quotes | `quoteStyle` | `tinted`, `bar`, `plain` (italic, indented) |
| Callouts | `calloutStyle` | `obsidian` (tinted, with a bar), `flat`, `bordered` |
| Code blocks | `codeStyle` | `dark`, `light` (surface and text colors) |
| Horizontal rules | `ruleStyle` | `gradient`, `line`, `dots` |
| Image captions | `imageCaptions` | `off`, `below` |

Big and circled numbers, in the accent color, apply to the top level of a list and keep counting when the list continues on the next page. Dashes and squares leave task checkboxes alone.

<div class="pages">

![Big numbers, dashes](/pages/components-lists.webp)
![Boxed table, bar quote, bordered callouts](/pages/components-tables.webp)
![Light code, dots, caption](/pages/components-code.webp)

</div>

## Image captions

With **Image captions** set to `below`, the text of an image link is printed under the image: `![[plan.png|Plan of the yard]]` or `![Plan of the yard](plan.png)`. A size (`![[plan.png|300]]`) or a file name is never taken for a caption, and a caption never starts a page without its image.

## Footnotes

**Footnotes** (`footnotes`) chooses where the notes of `[^1]` and `^[…]` are printed:

- `end` (**List at the end of the note**): the list Obsidian writes, after the text, numbered in order of appearance, without its return arrows. A note called twice shows its number at each call (Obsidian labels the second one `[1-1]`). The default, and the only choice before 2.1;
- `page` (**At the bottom of the page**): each note at the foot of the page where it is called, under a short rule. A note longer than the room left continues at the foot of the next page.

![Footnotes at the bottom of the page, numbered with the web addresses of the links](/pages/footnotes-page.webp)

At the bottom of the page, the notes and the web addresses sent to notes by **External links** share one numbering. A note called twice prints twice, with two numbers. A web address inside a note is written after its link, in parentheses. In both modes, a note called from a heading stays out of the table of contents, the bookmarks and the running header.

## Callouts

Every standard Obsidian callout type prints with its color and icon: `note`, `abstract` (`summary`, `tldr`), `info`, `tip` (`hint`, `important`), `success` (`check`, `done`), `question` (`help`, `faq`), `warning` (`caution`, `attention`), `failure` (`fail`, `missing`), `danger` (`error`), `bug`, `example`, `quote` (`cite`). Nested callouts work, and a callout title is never left alone at the bottom of a page.

A callout type colored by a CSS snippet, your Obsidian theme or the [Callout Manager](https://github.com/eth-p/obsidian-callout-manager) plugin keeps that color in the PDF, but not its custom icon. The color is read from the Obsidian that exports: on a machine set up differently, the same note can come out in other colors. The standard types keep the plugin's palette.

Six callout types are taken by the plugin for [content blocks](./content-blocks): `lead`, `memo`, `kv`, `cols`, `cards` and `severity`.

## Links

**External links** (`urlDisplay`) chooses what happens to the address of a web link, which a printed page cannot follow:

- `off` (**Keep as links**): the link stays clickable in the PDF, its address hidden;
- `inline` (**Show inline**): the address is written after the link text, in parentheses;
- `footnote` (**As footnote**): the address goes to a numbered note at the bottom of the page.

**Link color** (`linkColor`) colors every link that leads somewhere: a web page, a heading, another note printed in the PDF. It is the browser's blue by default, as before 1.7; the built-in themes other than Minimal use a color of their palette. A link to a note that is not in the PDF prints as text, in the text color: see [Links between notes](./exporting#links-between-notes).

## Diagrams

Mermaid diagrams, and the diagrams Obsidian draws itself since 1.15, are scaled to fit the page, whatever their size: a very tall flowchart comes out small, but whole. Their zoom buttons are not printed. SVG drawings written in the note are fitted the same way.

## Dates

A date written as `2026-11-20` is never cut at a hyphen at the end of a line.
