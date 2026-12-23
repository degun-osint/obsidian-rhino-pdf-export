# Rhino PDF Export for Obsidian

Export Markdown notes to styled PDFs with configurable themes: covers, table of contents, header and footer zones, page numbers, styled tables and callouts, content blocks, watermark, classification, PDF bookmarks.

**Documentation: <https://degun-osint.github.io/obsidian-rhino-pdf-export/>** · **Install: [Obsidian community plugins](https://community.obsidian.md/plugins/rhino-pdf-export)**

<p>
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/dossier-cover.webp" width="23%" alt="Band cover of the Dossier theme">
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/dossier-contents.webp" width="23%" alt="Contents with dot leaders">
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/dossier-summary.webp" width="23%" alt="A page of the Dossier report">
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/blocks-severity.webp" width="23%" alt="Severity rows">
</p>

## New in 2.3

- **Image compression** (`imageCompression`): at export, the images of the note are scaled down to the width of the page, at 300 dpi (`print`) or 150 dpi (`screen`), for a smaller PDF. They print at the same size, and screenshots stay lossless so their text stays sharp. In a theme's Images settings, or for one note in its `rhino-pdf` block. Off by default.

## New in 2.2

- **File name of the PDF**: a template with the variables of the header texts, such as `{title} - {date}`, in the settings (Exported files), or for one note with `fileName` in its `rhino-pdf` block. In a batch, two notes given the same name no longer replace each other.
- **Themes carry their files**: exporting a theme writes its logo, cover image and fonts into the JSON file, and importing it puts them in the vault, so a shared theme prints the same elsewhere. No file of the vault is ever replaced.
- **Open after export**: the PDF opens once written, or its folder after a batch. Off by default.

## New in 2.1

<p>
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/generate-colors.webp" width="48%" alt="Generate colors: the colors read from a logo, a monochrome and a complementary palette, each with a sample">
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/footnotes-page.webp" width="40%" alt="Footnotes at the bottom of the page">
</p>

- **Generate colors**: pick a main color, or let the plugin read the main colors of your logo, and get the theme's whole palette in two harmonies (monochrome or complementary), shown on a sample before you apply it. Text stays readable in print: a light color such as a yellow is darkened where text is printed on it. In the theme editor and on a theme's settings page.
- **Footnotes at the bottom of the page** (`footnotes: page`): each note prints at the foot of the page that calls it, under a short rule, and continues on the next page if it is long. The default stays the list at the end of the note, now without its return arrows.
- **Long tables keep all their text**: a row taller than a page fills every column on each page it crosses, a row too tall to fit under the repeated header is split under it, and spaces and code indentation survive where a paragraph, cell or code block continues on the next page.

## New in 2.0

<p>
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/theme-editor.webp" width="48%" alt="The theme editor: settings on the left, a sample document laid out as the PDF on the right">
<img src="https://raw.githubusercontent.com/degun-osint/obsidian-rhino-pdf-export/main/docs/public/pages/export-tab.webp" width="48%" alt="Exporting a note: its theme, Export, Save to note and Save to theme, the note laid out on the right">
</p>

- **Theme editor**: a tab with a theme's settings next to a sample document laid out page by page as the PDF will be. Colors change as you pick them, layout settings repaginate after a short pause, each choice of a list is drawn as a tile, and a click on the page opens the setting that styles it. Save, Undo, Redo, Revert. Command "Edit a theme", or "Visual edit" in the settings.
- **Exporting a note happens in the editor**: Export note as PDF opens the note itself in place of the old dialog, with every setting of its theme. **Export** uses the changes once, **Save to note** writes them into the note's frontmatter, **Save to theme** into the theme (a built-in one is copied first). Settings the note sets are marked.
- **Links between notes work in the PDF**: they used to point into a temporary folder. A link to a heading now leads to it, and in a merged export a link to another note of the folder leads to that note.
- **Linked notes as appendices** (`internalLinks: appendix`): every note the document links to, and the notes those link to, follows it at the end of the PDF, sorted by folder, one page each with its properties in a table. The links lead there, and the table of contents and bookmarks list them.
- **Link color** (`linkColor`), set by each built-in theme.

The full list is in the [changelog](CHANGELOG.md).

## Features

- **Themes**: five built in (Minimal, Dossier, Report, Academic, Memo), duplicate one or create your own; shared as JSON files that carry their logo, cover image and fonts
- **Theme editor**: every setting of a theme next to a sample document laid out as the PDF will be; colors change as you pick them, each choice of a list drawn as a small tile, a click on the sample opens the setting that styles it
- **Per-note settings**: a `rhino-pdf` block in the frontmatter overrides any theme setting for one note; the export opens the note itself in the theme editor, where any setting can change for one export, or be saved to the note or the theme
- **Links between notes**: a link to a heading leads to it in the PDF; the notes a document links to can be added at the end as appendices, with their properties in a table, so that the links still lead somewhere
- **Covers**: classic, or a full page (band or minimal) with logo, eyebrow, info grid and background picture
- **Table of contents** with page numbers, dot leaders and numbered headings; **PDF bookmarks**
- **Header and footer**: six zones with the title, author, current section, page numbers, logo, any frontmatter field
- **Palette and headings**: colors generated from one color or the logo, seven colors, page background edge to edge, size, weight, color, case, spacing and decoration of each heading level
- **Components**: several styles for lists, bullets, tables, table headers, quotes, callouts, code blocks and rules; image captions
- **Content blocks**: callouts laid out as key-value rows, columns, cards or severity rows in the PDF
- **Tables across pages**: header row repeated, column widths kept, wide tables fitted to the page, rows taller than a page split column by column
- **Footnotes** listed at the end of the note, or at the bottom of the page that calls them
- **Folders**: one PDF per note, or merged into one document with one cover and one table of contents, in the order you choose
- **Language and hyphenation**, per theme or per note
- **Fonts**: Inter, JetBrains Mono, Archivo and Spectral bundled; your own font files embedded in the PDF
- **Watermark, classification banner, legal notice, PDF properties**
- **Custom CSS** per theme, for what the settings do not cover
- **Offline**: the export fetches nothing on its own. The only network requests are the web images a note links to, which Obsidian already loads to display it

## File access

The plugin is desktop only and uses Node's file system module, outside Obsidian's vault API, for two things:

- **Writing the PDF** where you choose, which can be outside the vault: the save dialog, or the folder dialog of a folder export. Export note as PDF with last settings writes to the folder of the previous export, or next to the note if there is none.
- **A private temporary folder** (`rhino-pdf-…` in the system's temporary folder, readable by your account only), holding paged.js, the page being laid out for an export or a preview, and the compressed copies of its images when image compression is on. It is deleted when the plugin unloads; a folder left behind by a crash is removed after a day.

Notes, logos and fonts are read through the vault. The logo, cover image and fonts an imported theme file brings are written through it too, into `Rhino PDF themes/`. A file outside the vault is read only when you point to it: a theme file you import, or an image a note embeds by its absolute path.

## Installation

Requires Obsidian 1.13 or later, desktop only. On an older Obsidian, the community plugin browser offers 1.5.0, the last version that runs there.

- **From Obsidian**: Settings → Community plugins → Browse, search for "Rhino PDF Export", then Install and Enable. Or on the [plugin page](https://community.obsidian.md/plugins/rhino-pdf-export).
- **By hand**: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/latest), and copy them to `.obsidian/plugins/rhino-pdf-export/` in your vault.

## Usage

- **Command palette**: Export note as PDF, or Export note as PDF with last settings to skip the editor (it overwrites a PDF of the same name without asking).
- **Right-click a note**: Export note as PDF.
- **Right-click a folder**: Export folder as PDF, one PDF per note or merged into one.

Settings come from three places, and the higher one wins:

1. **The export**, in the theme editor: a change for this export only. **Save to note** keeps it in the note, **Save to theme** in the theme.
2. **The note**, the `rhino-pdf` key of its frontmatter.
3. **The theme**, in Settings → Rhino PDF Export.

```yaml
---
rhino-pdf:
  theme: Dossier
  subtitle: Quarterly review
  watermarkText: DRAFT
  primaryColor: "#1f4e79"     # quoted: # starts a YAML comment
  footerLeft: "{section}"     # quoted: { opens a YAML mapping
  pageBreakBeforeH2: true
---
```

Values must be valid YAML: quote anything that holds `{`, `:` or `#`. Unknown or invalid keys are ignored, and the export lists them. Every setting, with its key, is in the [settings reference](https://degun-osint.github.io/obsidian-rhino-pdf-export/reference/settings).

## Demo folder

[`rhino-pdf-demo`](rhino-pdf-demo) holds a note for each feature, each one set up by its own frontmatter: copy the folder to the root of your vault and export any note. It is also attached to each release as `rhino-pdf-demo.zip`.

## Writing with an AI assistant

[`skills/rhino-pdf-notes`](skills/rhino-pdf-notes) teaches an AI assistant (Claude Code, Claude, or any LLM given the text) to write notes for this plugin: the `rhino-pdf` frontmatter, the content blocks, page breaks and footnotes. It is attached to each release as `rhino-pdf-notes.zip`. See [Writing with an AI assistant](https://degun-osint.github.io/obsidian-rhino-pdf-export/guide/ai-assistants).

## Development

```bash
npm install
npm run dev      # watch mode
npm run build    # production build
npm test         # unit, settings UI, compatibility and AI skill tests
npm run test:render   # renders the test documents in headless Chrome (macOS)
```

See [Development](https://degun-osint.github.io/obsidian-rhino-pdf-export/guide/development) for the tests, the source layout and how an export works. The documentation site lives in [`docs/`](docs), and the changes of each version in [CHANGELOG.md](CHANGELOG.md).

## Acknowledgments

Inspired by [Better Export PDF](https://github.com/l1xnan/obsidian-better-export-pdf).

This plugin bundles and redistributes the following MIT-licensed libraries:

- [paged.js](https://pagedjs.org) v0.4.3, CSS Paged Media polyfill, © 2018 Adam Hyde
- [pdf-lib](https://github.com/Hopding/pdf-lib) v1.17.1, PDF generation, © 2019 Andrew Dillon

And the following typefaces, under the SIL Open Font License 1.1:

- [Inter](https://github.com/rsms/inter) © 2016 The Inter Project Authors
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) © 2020 The JetBrains Mono Project Authors
- [Archivo](https://github.com/Omnibus-Type/Archivo) © 2020 The Archivo Project Authors
- [Spectral](https://github.com/productiontype/Spectral) © 2017 The Spectral Project Authors

Their full license texts are reproduced in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Author

Made by [Oscar Zulu](https://oscarzulu.org) and [La Manufacture Française d'OSINT](https://manufacture-osint.fr).

## License

GPL-3.0-only
