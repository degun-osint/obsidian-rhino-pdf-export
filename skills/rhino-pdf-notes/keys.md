# Keys of the `rhino-pdf` block

Every key a note can set under `rhino-pdf`, by settings group. Any other key is ignored. Generated from the plugin's own list of settings: do not edit by hand.

Defaults are those of a blank theme; the theme in use (built-in or the user's) sets most of them otherwise. Set a key only to change what the theme does.

Quote every value holding `{`, `:` or `#`. A CSS length has a unit (`12pt`, `20mm`, `0.05em`); a color is a CSS color (`"#1f4e79"`).

## Note only

- `theme`: the theme to start from, by name (`Minimal`, `Dossier`, `Report`, `Academic`, `Memo`, or one of the user's)
- `coverInfo`: list of frontmatter fields printed on the cover
- `order`: number, position in a merged folder export
- `fileName`: name of the PDF without `.pdf`, with variables

## General

- `primaryColor` (color; default `#333333`): Primary color
- `accentColor` (color; default `#666666`): Accent color
- `logoPath` (text; default none): Logo. Relative path in vault (e.g. assets/logo.png)

## Colors

- `textColor` (color; default `#2c2c2c`): Text color
- `mutedColor` (color; default `#666`): Muted text color. Secondary text: lower table of contents entries, legal notice title
- `surfaceColor` (color; default `#f0f4fa`): Surface color. Background of inline code and of callouts without a color of their own
- `ruleColor` (color; default `#e0e0e0`): Rule color. Lines between table rows and in the cover info block
- `pageBackground` (color; default `#ffffff`): Page background. Color of the whole sheet, margins included. Band and minimal covers keep their own (Cover background)

## Page layout

- `pageSize` (A3, A4, A5, Letter, Legal, Tabloid; default `A4`): Page size
- `orientation` (portrait, landscape; default `portrait`): Orientation
- `margins` (top, right, bottom, left: CSS lengths; default 25mm 20mm 25mm 20mm): Margins. Top, right, bottom, left, in CSS length units

## Page breaks

Start a new page before each heading of the selected level(s). The cover and table of contents are never affected.

- `pageBreakBeforeH1` (true or false; default `false`): Before heading 1
- `pageBreakBeforeH2` (true or false; default `false`): Before heading 2
- `pageBreakBeforeH3` (true or false; default `false`): Before heading 3

## Typography

- `bodyFont` (CSS font stack; default `'Inter', sans-serif`): Body font. CSS font stack, e.g. 'Inter', sans-serif. Inter and JetBrains Mono are bundled.
- `headingFont` (CSS font stack; default `inherit`): Heading font. CSS font stack for headings and the cover title. inherit: the body font.
- `codeFont` (CSS font stack; default `'JetBrains Mono', monospace`): Code font
- `bodyFontSize` (CSS length; default `10pt`): Font size
- `language` (language tag; default `en`): Language. Language of the text, as a tag such as en, fr or de-CH. Hyphenation follows its rules.
- `hyphenation` (off, auto; default `off`): Hyphenation. Break long words at line ends, in the running text. Needs the system's dictionary for the language: without one, nothing is hyphenated.

## Heading 1

- `h1Size` (CSS length; default `20pt`): Size
- `h1Weight` (number, 100 to 900; default `700`): Weight
- `h1Color` (primary, accent, text, muted; default `primary`): Color
- `h1Case` (none, uppercase; default `none`): Case
- `h1LetterSpacing` (CSS length; default `0`): Letter spacing. e.g. 0.05em
- `h1Decoration` (none, rule, bar; default `none`): Decoration

## Heading 2

- `h2Size` (CSS length; default `14pt`): Size
- `h2Weight` (number, 100 to 900; default `700`): Weight
- `h2Color` (primary, accent, text, muted; default `primary`): Color
- `h2Case` (none, uppercase; default `none`): Case
- `h2LetterSpacing` (CSS length; default `0`): Letter spacing. e.g. 0.05em
- `h2Decoration` (none, rule, bar; default `rule`): Decoration

## Heading 3

- `h3Size` (CSS length; default `11pt`): Size
- `h3Weight` (number, 100 to 900; default `600`): Weight
- `h3Color` (primary, accent, text, muted; default `accent`): Color
- `h3Case` (none, uppercase; default `none`): Case
- `h3LetterSpacing` (CSS length; default `0`): Letter spacing. e.g. 0.05em
- `h3Decoration` (none, rule, bar; default `none`): Decoration

## Heading 4

- `h4Size` (CSS length; default `1em`): Size
- `h4Weight` (number, 100 to 900; default `700`): Weight
- `h4Color` (primary, accent, text, muted; default `text`): Color
- `h4Case` (none, uppercase; default `none`): Case
- `h4LetterSpacing` (CSS length; default `0`): Letter spacing. e.g. 0.05em
- `h4Decoration` (none, rule, bar; default `none`): Decoration

## Components

- `listNumberStyle` (default, big, circled; default `default`): Numbered lists. Big and circled numbers, in the accent color, apply to top-level lists
- `bulletStyle` (default, dash, square; default `default`): Bullet lists. Dashes and squares are drawn in the accent color
- `tableStyle` (zebra, lined, boxed; default `zebra`): Tables
- `tableHeader` (filled, rule; default `filled`): Table header
- `tableHeaderCase` (none, uppercase; default `none`): Table header case. Uppercase is also set smaller and letter-spaced
- `quoteStyle` (tinted, bar, plain; default `tinted`): Quotes
- `calloutStyle` (obsidian, flat, bordered; default `obsidian`): Callouts
- `codeStyle` (dark, light; default `dark`): Code blocks. Light takes the surface and text colors
- `ruleStyle` (gradient, line, dots; default `gradient`): Horizontal rules
- `imageCaptions` (off, below; default `off`): Image captions. Under each image whose link gives a text, centered with it: ![[image.png|Caption]] or ![Caption](image.png). A size or a file name is no caption.
- `footnotes` (end, page; default `end`): Footnotes. Where the notes of [^1] and ^[…] go. At the bottom of the page, each note sits on the page of its call; a note called twice prints twice.

## Blocks

Callouts of the types lead, memo, kv, cols, cards and severity are laid out as blocks in the PDF. Colors of the severity levels, then of the cards:

- `severityCritical` (color; default `#7a1f1f`): Critical. Severity blocks (> [!severity|critical]): critique, critical
- `severityHigh` (color; default `#b5541c`): High. élevée, haute, high, major
- `severityModerate` (color; default `#4f6d8a`): Moderate. modérée, moyenne, moderate, medium
- `severityLow` (color; default `#4d7a4f`): Low. faible, basse, low, minor. Any other level takes the accent color
- `cardColors` (palette, custom; default `palette`): Card colors. Cards blocks (> [!cards|3]), first, second and third card of a row
- `cardColor1` (color; default `#0b3c5d`): First card
- `cardColor2` (color; default `#608096`): Second card
- `cardColor3` (color; default `#b5541c`): Third card

## Cover and contents

- `showCover` (true or false; default `true`): Cover page
- `coverTemplate` (classic, band, minimal; default `classic`): Cover template. Classic: title block at the top of page 1. Band and minimal: a full page, with the eyebrow, header, info grid and footer below.
- `titleHeadingInBody` (true or false; default `false`): Keep the title heading in the body. With a cover page, the first heading 1 repeating the title is left out of the body; in a merge, the one repeating a note's title. Turn on to keep it.
- `subtitle` (text; default none): Subtitle
- `coverEyebrow` (text; default none): Cover eyebrow. Small line above the title (band and minimal). Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}
- `coverHeader` (text; default none): Cover header. Top of the cover, one line per line (band and minimal). Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}
- `coverFooter` (text; default none): Cover footer. Bottom of the cover (band and minimal). Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}
- `coverBackground` (color; default `#ffffff`): Cover background. Page color of the band and minimal covers
- `coverImagePath` (text; default none): Cover image. Relative path in vault, shown full page behind the band and minimal covers
- `showToc` (true or false; default `false`): Table of contents. Auto-generated from h2/h3 headings, after the cover page
- `tocTitle` (text; default `Table of Contents`): Table of contents title
- `tocDepth` (h2, h3; default `h3`): Table of contents depth. In a merge, the notes alone or the notes and their headings
- `tocStyle` (rule, leaders; default `rule`): Table of contents style. Leaders: dots up to the page number, top entries in bold, numbers in the accent color
- `numberHeadings` (true or false; default `false`): Number headings. Automatically number H2/H3 headings (1, 1.1, …), synced with the table of contents

## Header and footer

- `showHeaderLogo` (true or false; default `false`): Header logo
- `headerLogoHeight` (CSS length; default `12mm`): Header logo height
- `headerText` (text; default none): Header text. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}
- `showPagination` (true or false; default `true`): Pagination
- `paginationFormat` (text; default `{page} / {pages}`): Pagination format. Use {page} and {pages}, e.g. "{page} / {pages}" or "Page {page} of {pages}"
- `footerText` (text; default none): Footer text. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}
- `bareFirstPage` (true or false; default `false`): Bare first page. No header, footer or page number on page 1, even without a cover page. A cover page is always bare.

## Links

- `linkColor` (color; default `#0000ee`): Link color. Links that lead somewhere: web pages, headings, other notes printed in the PDF. A link that leads nowhere prints as text.
- `urlDisplay` (off, inline, footnote; default `off`): External links. How to display the address of external links in the PDF
- `internalLinks` (text, appendix; default `text`): Links to other notes. A note that is not in the PDF: its links print as text, or the note is added at the end as an appendix and its links lead there. Notes linked from an appendix are added too.
- `appendixTitle` (text; default `Appendices`): Appendices title

## Header and footer zones

Three zones at the top of each page, three at the bottom. A zone left empty shows what the settings above put there.

- `headerLeft` (text; default none): Header left. Empty: the header text. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}, {page}, {pages}, {section}, {logo}, {classification}
- `headerCenter` (text; default none): Header center. Empty: the classification. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}, {page}, {pages}, {section}, {logo}, {classification}
- `headerRight` (text; default none): Header right. Empty: the header logo. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}, {page}, {pages}, {section}, {logo}, {classification}
- `footerLeft` (text; default none): Footer left. Empty: nothing. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}, {page}, {pages}, {section}, {logo}, {classification}
- `footerCenter` (text; default none): Footer center. Empty: the page number (unless another zone shows {page}) and the footer text. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}, {page}, {pages}, {section}, {logo}, {classification}
- `footerRight` (text; default none): Footer right. Empty: nothing. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}, {page}, {pages}, {section}, {logo}, {classification}
- `sectionLevel` (h1, h2, h3; default `h2`): Section heading. The heading level {section} shows: the last one met on the page or before it
- `runningFontSize` (CSS length; default `9px`): Header and footer size
- `runningColor` (color; default `#999`): Header and footer color
- `runningCase` (none, uppercase; default `none`): Header and footer case
- `runningLetterSpacing` (CSS length; default `0`): Header and footer letter spacing. e.g. 0.1em
- `headerRule` (true or false; default `false`): Rule under the header. A line across the page under the header, in the rule color. The header sits on it.
- `footerRule` (true or false; default `false`): Rule above the footer. A line across the page above the footer, in the rule color. The footer hangs from it.

## Watermark

- `watermarkText` (text; default none): Watermark text. Leave empty to disable
- `watermarkColor` (color; default `#000000`): Watermark color
- `watermarkOpacity` (number, 0 to 1; default `0.08`): Watermark opacity
- `watermarkFontSize` (CSS length; default `80pt`): Watermark font size
- `watermarkRotation` (number, -360 to 360; default `-45`): Watermark rotation. In degrees

## Classification banner

- `classificationText` (text; default none): Classification text. Centered on every page (incl. cover). Leave empty to disable. Variables: {title}, {filename}, {author}, {date}, {time}, {fm.key}.
- `classificationColor` (color; default `#c0392b`): Classification color

## Legal notice

- `showLegal` (true or false; default `false`): Legal notice
- `legalTitle` (text; default none): Legal notice title
- `legalText` (text; default none): Legal notice text

## Document properties

- `includeMetadata` (true or false; default `false`): PDF metadata. Write title/author/subject/keywords into the PDF properties (from frontmatter)

## Images

- `imageCompression` (off, print, screen; default `off`): Image compression. A smaller PDF: images are scaled down, same printed size. Photos become JPEG, even PNG ones; screenshots stay lossless.
