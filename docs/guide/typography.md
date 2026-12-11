# Colors, headings and fonts

## The palette

| Setting | Key | Used for |
| --- | --- | --- |
| Primary color | `primaryColor` | Headings, table headers, cover bands |
| Accent color | `accentColor` | Heading 3 by default, heading bars, numbers of big lists, content blocks |
| Text color | `textColor` | Running text |
| Muted text color | `mutedColor` | Lower entries of the contents, the legal notice title |
| Surface color | `surfaceColor` | Inline code, callouts without a color of their own |
| Rule color | `ruleColor` | Lines between table rows, the cover info block, header and footer rules |
| Page background | `pageBackground` | The whole sheet, margins, header and footer included |

**Page background** colors the sheet edge to edge, with no white border. The classic cover takes it too; the band and minimal covers keep their own **Cover background**. Striped table rows and callout backgrounds are tinted from it, so they stay visible on any background; code blocks and quotes keep their own fill.

In YAML, quote a color written with `#`: `primaryColor: "#1f4e79"`.

Rather than setting each color, **Generate colors** makes the whole palette from one color or from your logo, readable in print. See [Generating the colors](./theme-editor#generating-the-colors).

<div class="pages">

![A palette and headings of its own, on a tinted page](/pages/headings.webp)

</div>

## Headings

Headings 1 to 4 each have six settings. For heading 2:

| Setting | Key | Values |
| --- | --- | --- |
| Size | `h2Size` | a CSS length: `14pt`, `1.2em` |
| Weight | `h2Weight` | 100 to 900 |
| Color | `h2Color` | `primary`, `accent`, `text`, `muted` |
| Case | `h2Case` | `none`, `uppercase` |
| Letter spacing | `h2LetterSpacing` | a CSS length: `0.05em` |
| Decoration | `h2Decoration` | `none`, `rule` (full width), `bar` (short, in the accent color) |

By default, heading 1 is 20 pt in the primary color; heading 2 is 14 pt with a rule; heading 3 is 11 pt in the accent color; heading 4 is the size of the text. A heading is never left alone at the bottom of a page.

## Fonts

**Body font**, **Heading font** and **Code font** (`bodyFont`, `headingFont`, `codeFont`) are CSS font stacks: `'Spectral', Georgia, serif`. **Heading font** set to `inherit`, the default, uses the body font. **Font size** (`bodyFontSize`) is the size of the running text.

Inter, JetBrains Mono, Archivo and Spectral are bundled with the plugin: a theme that names one of them gets the bundled version, installed on the machine or not, and a PDF only carries the fonts its theme uses.

### Embedded fonts

Any other font must be installed on the machine that exports, or another one takes its place without warning. To make a theme print the same everywhere, put the font files in the vault and add them under **Embedded fonts** in the theme's settings: they are copied into the PDF, and into the theme's file when you [export it](./themes#sharing-a-theme).

- **Import from folder**: every font file of a folder becomes a row, ready to use.
- **Add font file**: type the start of a path and pick from the suggestions.

The family, weight and style are read from the font file itself, not guessed from its name. A variable font gets its real weight range (`100 900` for Inter). Correct any field afterwards if needed.

| Field | Example |
| --- | --- |
| Family | `Marianne` |
| File | `assets/fonts/Marianne-Regular.woff2` |
| Weight | `400`, or `100 900` for a variable font |
| Style | Normal or Italic |

Add a row for each weight and style you use: with only a regular file, bold is drawn by the renderer from the regular, and it shows. Then name the family in a font setting: `'Marianne', sans-serif`.

Supported formats are woff2 (recommended), woff, ttf and otf. Font collections (`.ttc`) are not. An embedded family takes precedence over an installed font of the same name, bundled ones included. If a file is missing or unreadable, the export says so rather than falling back.

Embedded fonts belong to the theme: a note cannot set them from its frontmatter.

## Language and hyphenation

**Language** (`language`) is the language of the text, as a BCP 47 tag: `en` (the default), `fr`, `de-CH`, `pt-BR`. It becomes the language of the PDF, and words break by its rules.

**Hyphenation** (`hyphenation`: `off` by default, or `auto`) breaks long words at the end of a line, in running text only. Headings, table headers, code, links, diagrams, the cover, the table of contents and the header and footer are never hyphenated.

```yaml
rhino-pdf:
  language: fr
  hyphenation: auto
```

Both can be set per note; in a merged export, each note keeps its own. Hyphenation uses the dictionary of the system for the language. It is checked on macOS; Windows and Linux are not checked yet. Without a dictionary for the language, nothing is hyphenated and the PDF is otherwise the same.

<div class="pages">

![French text on A5, hyphenated](/pages/hyphenation.webp)

</div>
