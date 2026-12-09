# Custom CSS

**Custom CSS**, at the bottom of a theme's settings, is a stylesheet of the theme's own, for what the settings do not offer. It comes after every other rule of the PDF, so it wins over them.

```css
h2 { border-left: 3pt solid var(--rh-accent); padding-left: 6pt; }
@page { @bottom-left { content: "Internal use"; font-size: 8pt; } }
@page :first { @bottom-left { content: none; } }
```

## What you can use

- The theme's colors, as `var(--rh-primary)`, `var(--rh-accent)`, `var(--rh-text)`, `var(--rh-text-muted)`, `var(--rh-surface)`, `var(--rh-rule)` and `var(--rh-background)`.
- The margin boxes of `@page` (`@top-left`, `@bottom-center`…), read by the pagination engine. A box the theme does not use also prints on the classic cover; `@page :first` takes it off, as above.
- The body is the note's HTML as Obsidian renders it. The cover, the table of contents and each note of a merged export are in `.cover`, `.toc` and `.merged-section`. These class names, and anything else the plugin adds, may change between versions.

Page size and margins belong to the theme settings, not to custom CSS: diagrams and covers are sized from the settings, and a `size` or `margin` set here would no longer match them.

## Page breaks

`break-before` and `break-after` rules apply in the order of the stylesheet, not by specificity: being last, yours win over the theme's breaks before headings and over the break between merged notes.

## What is refused

The export loads nothing from outside, and a theme can be shared, so a stylesheet that could load something is refused whole:

- `url()` takes `data:` URLs only;
- `@import`, `image-set()`, `image()` and `cross-fade()` are not accepted;
- nor are backslash escapes outside quoted strings (`u\72l(…)` is a `url(`);
- an unterminated string or comment, or unbalanced brackets, are refused too, as they would stop the pagination.

The editor shows the reason and does not save until it is fixed. Custom CSS cannot be set from a note's frontmatter.

## Two rules the pagination engine ignores

The pages are laid out by [paged.js](https://pagedjs.org), which drops two kinds of rules without a word:

- a selector with the `+` combinator: `h2 + p`. `~` and `>` work.
- an `:nth-child()` with an offset: `:nth-child(3n+2)`. `3n`, `odd` and `even` work.

Rules made only of page breaks (`break-before`, `break-after`) are the exception: paged.js reads them before it drops the others, so `+` works there.
