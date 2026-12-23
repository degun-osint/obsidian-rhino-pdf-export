# Development

```bash
git clone https://github.com/degun-osint/obsidian-rhino-pdf-export.git
cd obsidian-rhino-pdf-export
npm install
npm run dev     # rebuilds main.js on every change
npm run build   # production build
cp main.js manifest.json styles.css /path/to/vault/.obsidian/plugins/rhino-pdf-export/
```

## Tests

```bash
npm test                 # unit, settings UI, 1.3 compatibility and AI skill tests (Node, about 1 s, run in CI)
npm run typecheck
npx eslint src/
npm run test:render      # renders the test documents in headless Chrome (macOS, needs Chrome and poppler)
npm run test:render -- --against <commit>   # page by page pixel comparison with another version
```

The AI skill test checks [`skills/rhino-pdf-notes`](./ai-assistants) against the plugin: every `rhino-pdf` block and block callout of its examples is accepted, and `keys.md` matches the list of settings. After adding or renaming a setting, regenerate `keys.md` with `UPDATE_SKILL=1 npm test`.

`test:render` checks that every test document finishes laying out with nothing missing (table rows, code lines, callouts, page numbers), then compares the text of each page to a stored baseline. `--against` builds the same documents with the sources of another commit and compares the pages pixel by pixel.

## How an export works

1. Obsidian renders the note into an element kept off screen, as it would in reading view, plugins included.
2. The plugin turns that HTML into a complete document: cover, table of contents, content blocks, the appendices of linked notes, links pointed at their target inside the PDF, the theme's stylesheet (CSS variables over a static print stylesheet), the paged.js script.
3. A hidden window loads the document; paged.js splits it into pages, with the header, footer and page numbers.
4. Electron prints the window to PDF, and the plugin adds the bookmarks and properties with pdf-lib.

## Source layout

```
src/
├── main.ts           # Entry point, commands and context menus
├── schema.ts         # Theme field registry: types, defaults, editor groups, migrations
├── types.ts          # DocConfig, PluginSettings
├── themes.ts         # Built-in themes, blank theme, duplication
├── settings.ts       # Settings tab
├── editor-view.ts    # Theme editor tab, also the export tab of a note
├── theme-draft.ts    # The editor's unsaved theme, undo and redo
├── doc-session.ts    # What Export, Save to note and Save to theme write
├── specimen.ts       # Sample document of the theme editor
├── tiles.ts          # One tile per choice of a list setting
├── pick.ts           # Click on the preview to find the setting
├── theme-style.ts    # Theme to CSS variables, changes painted in place
├── core.ts           # The renderer without Obsidian, for the editor and the site
├── font-rows.ts      # Embedded font rows, settings page and editor
├── confirm.ts        # Yes/no dialog
├── batch.ts          # Folder export, separate or merged
├── preview.ts        # Live preview of the editor and the batch dialog
├── doc-config-ui.ts  # "This document" section of the batch dialog
├── frontmatter.ts    # rhino-pdf validation and theme resolution
├── css-guard.ts      # Checks a theme's custom CSS
├── export.ts         # Note to PDF pipeline, asset cache
├── image-compress.ts # Images scaled down and saved again at export
├── settle.ts         # Waits for renders that finish late
├── font-meta.ts      # Reads family, weight and style from font files
├── font-picker.ts    # Font file suggestions, folder import
├── fit-svg.ts        # Scales diagrams to the page
├── render.ts         # HTML of the document, generated part of the stylesheet
├── blocks.ts         # Content blocks
├── links.ts          # Links pointed inside the PDF, or turned into text
├── print.css         # Static print stylesheet, driven by CSS variables
├── session.ts        # Private temporary folder
├── layout.ts         # Waiting for paged.js, progress, cancellation
├── pdf.ts            # Hidden window and printToPDF
├── remote.ts         # Electron remote access
├── dom-helpers.ts    # Obsidian's DOM helpers, for tests and the site
└── vendor/           # paged.js 0.4.3 and the bundled fonts
```

Fonts are vendored, not fetched at run time. `node scripts/vendor-fonts.mjs` downloads Inter, JetBrains Mono, Archivo and Spectral again (or only the stylesheets named as arguments), keeps the latin and latin-ext subsets, and inlines each woff2 as a data URI.

Adding a theme setting means one entry in `FIELDS` (`schema.ts`), its place in `EDITOR_GROUPS`, and its rule in `render.ts` or `print.css`. The settings tab, the frontmatter validation, the theme editor, the batch dialog and the [settings reference](../reference/settings) of this site follow from the entry.

## Releasing

On GitHub, **Actions > New version > Run workflow** publishes what is on `main`: choose `patch`, `minor` or `major`. The workflow writes the version everywhere it appears, dates the Unreleased section of the changelog, runs the tests on that commit, then pushes it to `main` with its tag and starts the release. If a test fails, nothing is published.

With nothing under Unreleased, fill the changelog field: its text becomes the entry. The "New in" section of the README stays written by hand, before the release. The render suite does not run in CI: run it before a release that touches the layout.

Pushing a tag by hand still publishes a release.

## This site

The documentation is a [VitePress](https://vitepress.dev) site in `docs/`, with its own dependencies:

```bash
cd docs
npm install
npm run dev      # local preview
npm run build    # static site in docs/.vitepress/dist
```

It is published to GitHub Pages from the `main` branch. The settings reference is generated at build time from `src/schema.ts`. The page pictures in `docs/public/pages/` are pages of the PDFs of the [demo folder](./demo), exported in Obsidian.
