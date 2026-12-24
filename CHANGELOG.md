# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- **Long documents were cut**: the layout was stopped after 150 seconds even
  when pages were still coming, and the PDF lost its end (a notice said so).
  The limit now counts from the last new page, so a report of several hundred
  pages has the time it needs on a slow computer.
- **Faster layout with a table of contents**: each entry's page number is
  looked up once instead of at every page. A document of 930 pages with 690
  entries is laid out in 17 seconds instead of 26, page for page the same.
- **Faster last step**: adding the bookmarks and the properties to a long PDF
  no longer pauses thousands of times (5 seconds down to 2 on 930 pages).

## [2.3.0] - 2026-12-23

### Added
- **Image compression** (`imageCompression`, new theme group Images, off
  by default): at export, each image of the vault in the note and its
  appendices, and the cover image, is scaled down to the width of the page
  at 300 dpi (`print`) or 150 dpi (`screen`), never enlarged, for a
  smaller PDF; it prints at the same size. Photos are saved again as
  JPEG, including a photo saved as PNG; a screenshot (a PNG mostly made
  of a few flat colors) stays a lossless PNG, so its text stays sharp. An image keeps its file when the copy would not be clearly
  smaller; the logo, web images, images outside the vault, SVG and GIF are
  left as they are. A note can set its own in its `rhino-pdf` block; a
  merged export uses the folder's theme. The copies live in the private
  temporary folder until the PDF is written.

## [2.2.1] - 2026-12-16

### Added
- **A skill for AI assistants**, `skills/rhino-pdf-notes`, attached to each
  release as `rhino-pdf-notes.zip`: it teaches Claude Code, Claude or any
  assistant given its text to write notes for the plugin (the `rhino-pdf`
  frontmatter and its YAML pitfalls, the six content blocks, page breaks,
  footnotes, links, what does not print), with every key a note can set in
  `keys.md`, generated from the plugin's settings. The tests check both
  files against the plugin. New guide page: Writing with an AI assistant.

### Fixed
- The settings reference listed three frontmatter-only keys and left out
  `fileName`.

## [2.2.0] - 2026-12-11

### Added
- **File name** of the exported PDF, in the plugin's settings (new group
  Exported files): a template with the variables of the header texts, such
  as `{title} - {date}`. `{date}` and `{time}` are written 2026-12-31 and
  14-05, whatever the system's format. A note can set its own with
  `fileName` in its `rhino-pdf` block. The default, `{filename}`, keeps
  today's names. A value never makes a subfolder: `/`, `\` and the
  characters a file name refuses become dashes. In a batch, two notes given
  the same name no longer replace each other: the second gets ` (2)`.
- **Themes carry their files**: Export writes the logo, the cover image and
  the embedded fonts into the theme's JSON file, and Import a theme puts
  them in the vault, so a shared theme prints the same elsewhere. A file
  already in the vault at the same path with the same content is used as
  it is; the others go to `Rhino PDF themes/<theme name>/`. No file of the
  vault is ever replaced, and only images and fonts are written. Theme
  files of earlier versions import as before; earlier versions import a
  2.2 file without its files.
- **Open after export**, off by default: the PDF opens in the system's
  viewer once written; after a batch of separate PDFs, their folder.

## [2.1.2] - 2026-12-10

### Fixed
- Code prints as typed: the ligatures of JetBrains Mono (the bundled code
  font) are turned off in code blocks and inline code. `<!-- pagebreak -->`
  printed with arrows in place of `<!--` and `-->`, `==` as one sign.

## [2.1.1] - 2026-12-10

### Fixed
- Code flagged by the review of Obsidian's community plugins: the content
  of a footnote printed at the bottom of the page was gathered in a
  `createDocumentFragment()` fragment, which the review asks to replace
  with Obsidian's helpers. It is now passed on as it is. No change to
  exports.

## [2.1.0] - 2026-12-10

A theme's colors can be generated from one color or from the logo, in two
harmonies, readable in print. Footnotes can print at the bottom of the page
where they are called, and long tables keep all their text: a row taller
than a page fills every column on each page it crosses, and a row too tall
to sit under the header is split there instead of leaving the header alone.
Spaces and code indentation are kept where a cut paragraph, cell or code
block continues. Themes and rhino-pdf blocks of earlier versions load
unchanged, and exports that use none of this look the same.

### Added
- **Generate colors**, in the theme editor and on a theme's settings page:
  the theme's colors from one main color, typed or read from an image of the
  vault such as the logo (its main colors, greys left out). Two palettes,
  monochrome and complementary, each shown with a sample. Applying one sets
  16 colors, from primary and accent to the card and severity colors; the
  page background, watermark and classification colors are kept. Every text
  color meets a contrast of 4.5:1 with what it is printed on, so a light
  main color is darkened, and the dialog says so. In the editor one Undo
  takes the palette back; the settings page asks first.
- **Footnotes at the bottom of the page**: the new **Footnotes** setting
  (`footnotes`, Components group, per note too) prints each note of `[^1]`
  or `^[…]` at the foot of the page where it is called, under a short rule,
  numbered with the web addresses of **External links** set to footnotes. A
  note longer than the room left continues on the next page. The default
  stays the list at the end of the note: existing exports do not change.

### Changed
- Footnotes listed at the end of the note: the return arrows (↩︎), links
  that lead back on screen, are no longer printed, and a note called twice
  shows its own number at the second call instead of Obsidian's `[1-1]`.

### Fixed
- Theme editor: the margins row no longer squeezes its name into a column
  of single letters in the narrow settings column. Name and description sit
  above, the four inputs below at equal widths.
- A table row taller than a page fills each of its columns on every page it
  crosses. The cells after the one the page cut started on the next page,
  leaving their columns empty: a row of giant cards printed its second card
  twelve pages after the first.
- A table row that fits a page alone but not under the header is split under
  the header instead of taking a page without it. As the first row of its
  table, it left the header alone at the bottom of a page, and its text could
  be missing from the PDF. A row that cannot split (an image nearly a page
  tall) still takes a page without the header; as the first row, the header
  now starts on the next page.
- Spaces between two pieces of formatting (`**a** *b*`, a link next to inline
  code) are kept on the page where a cut paragraph or table cell continues,
  and so are the line breaks and indents of a highlighted code block cut by a
  page. They were dropped there: words printed glued together (`ab`) and code
  lines run into one.
- A heading with a footnote no longer shows the note's label in the table of
  contents, the PDF bookmarks and the running header's `{section}`
  (`Context[1]`).
- Notices of the review of Obsidian's community plugins: the bundle no longer
  carries the ES5 helpers of pdf-lib's npm build (pdf-lib is now compiled from
  its sources, with an identical result), nor any `atob`/`btoa` call. No
  change to exports.

### Documentation
- The README and the privacy page say what the plugin does with files outside
  the vault: it writes the PDF where you choose and uses a private temporary
  folder, and reads such a file only when you point to it.

## [2.0.1] - 2026-12-10

### Fixed
- Code flagged by the review of Obsidian's community plugins: an element
  created with `document.createElement` instead of Obsidian's helpers, and
  two needless type assertions. No change to exports.

## [2.0.0] - 2026-12-10

The theme editor: a theme's settings next to a sample document laid out as
the PDF will be, colors changing as you pick them. Export note as PDF now
opens the note itself in this editor, in place of the export dialog, with
Export, Save to note and Save to theme. Links between notes lead somewhere
inside the PDF, and the notes a document links to can follow it as
appendices. Themes and rhino-pdf blocks of earlier versions load unchanged.

### Added
- **Theme editor**: a tab that shows a theme's settings next to a sample
  document laid out as the PDF will be. Colors and other appearance
  settings show at once; layout settings lay the sample out again after a
  short pause. Settings with a fixed list of choices show each choice as a
  small tile. A click on an element of the sample opens the settings that
  style it. Changes are saved only with Save, with Undo, Redo and Revert.
  Open it with the command "Edit a theme", or from the settings: "Visual
  edit" next to a custom theme, "Customize" next to a built-in one, "+" for a
  new theme.
- **Linked notes as appendices** (`internalLinks: appendix`): every note the
  document links to, then the notes those link to, is added at the end of
  the PDF, sorted by folder then title, each on its own page with its
  properties in a table; the links lead to them, and the table of contents
  and the bookmarks list them, without their headings. A note linked from
  several notes of a folder export is rendered once. "Appendices title" and
  "Properties left out of appendices" set the title and the keys the table
  leaves out. The default prints such links as text.
- **Link color** (`linkColor`): the color of links, until now the
  browser's blue, which stays the default. Dossier, Report, Academic and
  Memo use a color of their palette. A click on a link in the theme editor
  opens it.
- Demo folder: "Linked notes", a note exported with its linked notes as
  appendices.

### Changed
- **Export note as PDF opens the theme editor on the note**, in place of
  the export dialog: the note laid out as the PDF, every theme setting next
  to it, "This document" first. Three ways out: Export (the changes for
  this export only), Save to note (into its rhino-pdf frontmatter) and Save
  to theme (only what was changed, never a value the note sets; a built-in
  theme is copied first). A setting the note sets is marked. "Save as theme
  default" is now Save to theme. The folder export keeps its dialog.
- Settings: each custom theme has two buttons, "Edit" for its settings
  page, as before, and "Visual edit" for the theme editor. Deleting a theme
  from the list asks first.
- "External links" moves from "Header and footer" to a new "Links" group of
  the theme settings, with the link color and the settings of appendices.

### Fixed
- Links to other notes pointed at the export's temporary folder, whose path
  was written into the PDF, and opened nothing. A link to a heading of the
  note (even one with formatting in its text, or numbered by the theme), or
  in a merged export to another note of the folder, now leads to it inside
  the PDF; a link to a note outside the PDF, to a block, to a missing
  note, and a tag print as text. Web and email links are unchanged.
- A bulleted task item printed a bullet before its checkbox. The checkbox
  now stands where the bullet was, and its text lines up with the other
  items of the list; a numbered task item keeps its number, the checkbox
  after it. Both as in Obsidian's reading view.

## [1.6.0] - 2026-12-09

Content blocks: six callout types laid out in the PDF as key-value rows,
columns, cards and severity rows, after an investigation report. A
documentation site and a demo folder. Blocks that a plugin fills in just
after the note is rendered are no longer exported empty.

### Added
- **Content blocks**: six callout types laid out as blocks in the PDF, and
  left as ordinary callouts in Obsidian: `lead` (an opening paragraph),
  `memo` (a tinted box), `kv` (label and text rows, or a grid of codes on
  tinted cells with `kv|3`), `cols` (columns), `cards` (cards with a large
  mark and a label) and `severity` (rows with a colored level and
  number). They take the theme's colors. New settings, under **Blocks**:
  the colors of the four severity levels, and **Card colors**, the theme's
  palette or three colors of its own (Minimal has its own: its grey
  palette gave three grey cards). A row, a card row or a severity row stays
  whole on its page. See the
  [guide](https://degun-osint.github.io/obsidian-rhino-pdf-export/guide/content-blocks)
  and `rhino-pdf-demo/Content blocks.md`.
- **Documentation site**, <https://degun-osint.github.io/obsidian-rhino-pdf-export/>:
  a guide organised by task, and a reference of every setting generated from
  the plugin's own list. The README is shorter and points there.
- **Demo folder**, `rhino-pdf-demo`: a note for each feature, set up by its
  own frontmatter, to copy into a vault and export. Attached to each release
  as `rhino-pdf-demo.zip`.

### Changed
- The callout types `lead`, `memo`, `kv`, `cols`, `cards` and `severity` are
  now laid out as blocks. A note that already used one of them as a callout
  of its own (with Callout Manager or a snippet) prints it as a block.

### Fixed
- Blocks that a plugin fills in after the note is rendered, the way Dataview
  renders its queries, could be exported empty. The export now waits until the note has
  stopped changing for a moment, three seconds at most. A block that starts
  rendering later than that pause still comes out as it stood.
- An embedded base (`![[name.base]]`) no longer prints its toolbar (view
  menu, result count, Sort, Filter, New). Its rows are still not printed:
  Obsidian only fills the rows that are on screen.
- A `<!-- pagebreak -->` line inside a fenced code block, written there to
  show the syntax, no longer breaks the page and no longer prints as
  `<div class="rhino-pagebreak"></div>`.

## [1.5.1] - 2026-12-08

Requires Obsidian 1.13 or later: older versions of Obsidian keep 1.5.0.
The settings tab moves to Obsidian's declarative settings, and the warnings
of Obsidian's review are gone.

### Changed
- **Settings**: the tab uses Obsidian's declarative settings, so the settings
  search finds every theme setting, listed under the theme's name. Each
  custom theme opens on a page of its own, with its export, duplicate and
  delete buttons at the top; **+** next to "Custom themes" creates one. A
  value the theme cannot use (a length, a font list, a language tag, a custom
  CSS that would load something) is refused with the reason under the
  setting, and not saved.
- Exports started from a popout window render the note in that window.

### Fixed
- Two warnings of Obsidian's CSS review: the print stylesheet no longer uses
  `!important` (the diagram zoom buttons of Obsidian 1.15 are removed from
  the document instead of hidden) nor the `break-*` properties next to their
  `page-break-*` twins. PDFs are unchanged, pixel for pixel.

## [1.5.0] - 2026-12-08

Theme customization: palette, headings, header and footer zones, cover
templates, component styles, language and hyphenation, custom CSS, and four
new built-in themes. Every new setting defaults to the 1.4 look, but existing
exports still change in places: see **Changed**, which says how to get the
old behavior back where there is a way.

### Added
- **Palette**: text, muted text, surface and rule colors, in a new "Colors"
  group of the theme editor. A page background that covers the whole sheet,
  margins included; striped table rows are tinted from it.
- **Headings**: a heading font, and for headings 1 to 4 their size, weight,
  color (primary, accent, text or muted), case, letter spacing and decoration
  (none, a full-width rule, a short bar).
- **Header and footer zones**: three zones at the top of each page, three at
  the bottom, each with its own text. Besides the usual variables they accept
  `{page}`, `{pages}`, `{section}` (the last heading of a chosen level met on
  the page or before it), `{logo}` and `{classification}`; so do the header
  and footer texts. Size, color, case and letter spacing of that text, and
  optional rules under the header and above the footer. A zone left empty
  shows what 1.4 put there; a zone holds two lines at most.
- **Cover templates**: besides the classic cover, "Band" and "Minimal" are a
  full page of their own, with an eyebrow line, a multi-line header, the
  classification as a stamp, an info grid, a footer, a background color and an
  optional full-page image. Set per theme or in the frontmatter.
- **Component styles**: numbered lists (plain, big or circled numbers),
  bullets (discs, dashes, squares), tables (striped, lined, boxed), table
  header (filled or a rule, uppercase or not), quotes, callouts, code blocks
  (dark or light) and horizontal rules.
- **Table of contents**: depth (headings 2, or 2 and 3; in a merge, notes
  alone or notes and their headings) and dot leaders.
- **Image captions**: the text of an image link (`![[image.png|Caption]]`,
  `![Caption](image.png)`) printed under the image. A size or a file name is
  never taken for a caption.
- **Language and hyphenation**: the document language (a tag such as `en`,
  `fr` or `de-CH`) and automatic hyphenation of the running text, both
  overridable per note, and kept per note in a merged export. Hyphenation
  uses the system's dictionary for the language: checked on macOS, not yet
  on Windows or Linux, and without a dictionary nothing is hyphenated.
- **Custom CSS** per theme, added after every other rule. `url()` takes
  `data:` URLs only, and `@import`, `image-set()` and escapes outside strings
  are refused, so a shared theme cannot make the export load anything. Not
  settable from a note.
- **Built-in themes**: Dossier (an investigation report: band cover, contents
  with dot leaders, big list numbers, filled table header, header and footer
  in three zones with the current section), Report, Academic and Memo, next
  to Minimal. `rhino-pdf-demo/Dossier report.md` is a note made to be exported with
  Dossier.
- **Archivo and Spectral** are bundled, like Inter and JetBrains Mono. A PDF
  only embeds the bundled fonts its theme names.
- SVG drawings written in a note are scaled to fit the page, like diagrams.
- Callout types colored by a CSS snippet, your Obsidian theme or Callout
  Manager keep that color in the PDF.

### Changed
- **The title is no longer printed twice.** With a cover page, the first
  heading 1 that repeats the title is left out of the body. In a merged
  export, the same goes for a note's first heading 1 that repeats its title.
  "Keep the title heading in the body" brings the heading back.
- **Page 1 keeps its header and footer** when it is not a cover. "Bare first
  page" restores the 1.4 behavior.
- Heading 1 now has a style of its own (20 pt, primary color), adjustable like
  the other levels.
- The classification banner now shows on the cover page too, as the
  documentation always said.
- A table header, a callout title, a heading 1 or 4 to 6, or a heading
  followed by a table, is never left alone at the bottom of a page. Documents
  that had one get one page break moved.
- **Repeated table header**: a table cut by a page repeats its header row on
  each page it continues on. There is no setting for it, and long tables can
  take an extra page or two.
- Tables keep the same column widths on every page. A table wider than the
  page is fitted to it: long links and code first become breakable anywhere,
  then the text shrinks (down to 70 %), then any word may break.
- In a table row taller than a page, the cells after the one the page cuts
  start on the next page, leaving the rest of their column empty on the first.
- A theme or note that names Archivo or Spectral now gets the bundled fonts,
  even where they are installed on the system. A font file embedded by the
  theme under the same family name still wins.
- Custom callout colors come from the Obsidian setup of whoever exports the
  note, so the same note can come out with other colors on another machine.

### Fixed
- **Text lost from tables and code blocks.** Lines or whole rows could be cut
  off at the bottom of a page and missing from the PDF, without a warning: in
  tables wider than the page, rows that grew after a page break, rows taller
  than a page, cells with blank lines, and code blocks whose cut fell on an
  indented line (one code line lost per cut).
- **Page sizes.** Letter landscape, Legal and Tabloid came out as Letter
  portrait.
- With Obsidian 1.15, diagrams were printed with their zoom buttons.
- A diagram ending just above the bottom of a page could be missing from the
  PDF, its space left blank, without a warning.
- Dates written as `2026-03-02` were broken at a hyphen in narrow table
  columns ("2026-03-" over "02"). They now stay on one line.
- A heading followed by a diagram or a colored callout could be left alone
  at the bottom of a page, and a page break set on such an element (by the
  theme's custom CSS) was ignored.
- A note whose content paged.js cannot lay out (an SVG with text, taller than
  a page) lost everything after it in silence. The export now warns that the
  PDF may be incomplete.
- The title taken from a note's first heading kept its markdown (`**`,
  `[[…]]`) on the cover, in the header and in the PDF properties.
- After changing the page size, orientation or margins in the export dialog,
  the preview laid out diagrams sized for the previous page. The exported PDF
  was right.

## [1.4.0] - 2026-12-07

Groundwork for theme customization. PDFs come out identical to 1.3.4: every
test document was compared page by page, pixel for pixel.

### Added
- **Export progress.** Each export shows where it is: rendering the note,
  laying out (with the number of pages so far), writing the PDF. In the export
  button, the batch progress line and the quick-export notice.
- **Cancel button** in the export dialog, the batch dialog and the
  quick-export notice. A cancelled export writes no file; a cancelled batch
  reports how many PDFs were generated.
- **Preview status line** under the preview: page count once laid out, or why
  the preview failed (note that could not be rendered, layout that did not
  finish).

### Changed
- The batch dialog stays open after you dismiss the folder dialog, cancel, or
  hit an error, so you can adjust and retry.
- Generated documents are much smaller (about 37 KB instead of 1.3 MB):
  paged.js is written once per session instead of being embedded in each one.
- Each saved theme now records the version of its format. 1.3.4 ignores this
  key, so going back to it is safe; a theme saved by a newer version is
  reported when loaded.

### Fixed
- A `&` in a link URL showed as `&amp;` when URLs are displayed inline or as
  footnotes.
- With older Obsidian versions, a heading containing `>` broke its table of
  contents entry, and an image whose alt text contained `>` did not load.
- An error during a merged batch export left the export button disabled
  without any message.
- In the batch dialog, a folder with no notes at its top level showed no
  preview after turning on "Include subfolders".
- If paged.js fails to load, the export says so at once instead of waiting
  150 seconds.

### Security
- The export page no longer allows `eval`: paged.js is loaded as a file
  carrying the page's nonce.
- Temporary documents (preview and export) go to a private folder readable by
  your account only, removed when the plugin unloads, instead of the shared
  system temporary folder.

## [1.3.4] - 2026-12-07

Fixes only. Every item below was reproduced, then checked after the fix, in
Obsidian.

### Fixed
- **Long callouts were dropped.** A callout taller than a page vanished from
  the PDF, title included, without a warning. Callouts now flow across pages.
- **Heading numbering was wrong past page 1** (`1.`, `0.1`, `1.`, `0.1`), and
  with numbering on, the footer read "2 / 0". Numbers are now written into the
  document itself: body, table of contents and page total stay correct.
- **Merged export put several notes on one page.** Each note starts a new page
  again.
- **PDF bookmarks were garbled** for typographic apostrophes, `€`, dashes and
  any non-Latin script, and a title with an unbalanced `)` produced a broken
  bookmark. Titles are now stored as Unicode.
- **A multi-line watermark hung the export** for 150 seconds.
- **A table of contents without a cover left page 1 blank.**
- **Long tables and code blocks** were pushed whole to the next page, leaving
  their heading alone on a near-empty one. They now split across pages; table
  rows stay whole. (The table header is not repeated yet.)
- `{title}` and the other header/footer variables now insert values literally:
  a title containing `$&` or `$'` came out mangled.
- Images whose file name contains `#` now load, and a raw `%` in an image path
  no longer fails the export.
- The document title could be taken from a `# comment` in the frontmatter or
  in a code block. It now comes from Obsidian's own heading index.
- Recursive batch export mirrors the folder tree: two notes with the same name
  in different folders no longer overwrite each other.
- Deleting every custom theme no longer brings old ones back from a past
  migration at the next start. An unreadable themes file is copied aside
  (`rhino-pdf-themes.json.broken`) before anything overwrites it.
- Layout errors and notes left out of a merged export are now reported instead
  of only logged to the console. Notices are in English throughout.

### Security
- Hardening of theme handling and of the export page. Theme values are
  validated wherever they come from (themes file, JSON import, settings, note
  frontmatter); an invalid value falls back to its default and an imported
  theme reports which ones were reset. Updating is recommended.

### Changed
- **Document title:** a `title` key in the frontmatter now takes precedence
  over the first H1, then the file name.
- **Font stacks** (body and code font) must be plain family lists such as
  `'Inter', sans-serif`. Anything else falls back to the default, and the
  settings field is flagged as invalid.
- Heading numbers now also appear in PDF bookmarks, and numbering works
  without a table of contents. In a merged export, notes are numbered `1.`,
  `2.` and their headings `1.1`, `1.1.1`.
- README: exporting fetches nothing on its own; the only network requests are
  web images the note links to, which Obsidian already loads to display it.

## [1.3.3] - 2026-09-15

### Fixed
- Mermaid diagrams are rendered in exports instead of appearing as raw source.
- A diagram taller than a page no longer truncates everything after it: it is
  scaled down to fit.
- Diagram labels keep the font they were measured with and stay inside their
  shapes.

## [1.3.2] - 2026-07-10

### Changed
- Cleared the community-plugin review warnings (257 down to 1). The review lints
  with `types: []`, which drops `@types/node`, so `Buffer`, `fs`, `path`, `os`
  and `zlib` resolved to `any` and tripped every `no-unsafe-*` rule.
  - `font-meta.ts` now parses on `Uint8Array`/`DataView` with manual big-endian
    reads and string decoding, touching a Node module only for the two zlib
    calls. No behaviour change — verified against 211 system fonts and the woff2
    the plugin bundles.
  - A local `src/node.d.ts` declares the minimal `fs`/`path`/`os`/`zlib`/`Buffer`
    surface actually used, mirroring the existing `electron.d.ts`, so the code
    type-checks with or without `@types/node`. `@types/node` was dropped and the
    project's own tsconfig now sets `types: []`, so a local `npx eslint src/`
    matches the reviewers' result exactly.
  - Injected `process.env.*` constants are typed, dropping three redundant
    assertions; the JSON download link, file input and preview webview use
    Obsidian's `createEl`; two CSS-length descriptions were reworded around a
    sentence-case rule that miscapitalises units.
- The one remaining warning is `prefer-setting-definitions` (the 1.13 declarative
  settings API), deferred on purpose — see the migration note in CLAUDE.md.

## [1.3.1] - 2026-07-10

### Fixed
- **`minAppVersion` corrected to 1.4.10.** 1.3.0 declared 1.4.0 but uses
  `AbstractInputSuggest` and `processFrontMatter`, added in 1.4.10 and 1.4.4.
  On older apps the font path autocomplete or "Save to note" would have thrown.
- Removed the three `eslint-disable` comments the community-plugin review
  rejects: the deprecations they silenced only exist in Obsidian's pre-release
  typings, so pinning the `obsidian` dev dependency to the stable 1.12.x line
  makes them unnecessary. The lint config now matches the reviewers' (typed
  rules enabled), so `npx eslint src/` catches what the review catches.
- Dropped an unnecessary type assertion and the last `!important` (styled by
  specificity instead).

## [1.3.0] - 2026-07-10

Configuration is now layered: the theme carries the defaults, the note overrides
them, the export modal has the last word.

### Added
- **"This document" section** in both export modals: change the subtitle, cover,
  table of contents, watermark and classification banner right before exporting,
  without touching the theme.
- **"Save to note"**: writes the modal's overrides into the note's `rhino-pdf`
  frontmatter, so any last-minute tweak becomes reproducible. It merges onto the
  existing block, preserving keys the modal does not expose.
- **"Save as theme default"**: promotes the modal's overrides to the theme,
  duplicating it first when it is built-in.
- **`theme:` frontmatter key**: pin a base theme per note, by id or by name.
- **`order:` frontmatter key**: sort notes in a merged batch export. Chapters no
  longer need `01-` filename prefixes.
- **`coverInfo:` frontmatter key**: the cover info block selection is finally
  persisted. The checkboxes used to reset on every open.
- **Cover info block in the theme** (`coverInfoFields`) as the default selection,
  and in batch export, where it was missing entirely.
- **Override badge** in the export modal, reporting how many settings the note's
  frontmatter changes, plus a second badge listing keys rejected by validation.
- **"Export note as PDF with last settings"** command: no dialog, uses the pinned
  theme and writes next to the note (or to the last folder used). Overwrites an
  existing PDF of the same name.
- **Embedded fonts**: point a theme at font files in your vault (woff2, woff, ttf,
  otf) and they are inlined into the PDF. A document then renders identically on
  any machine, whether or not the font is installed — which is what a client's
  charter usually requires. One row per weight, so bold is a real bold rather
  than a synthesized one.
- **Font metadata is read from the file**, not guessed from its name: pick a font
  and its family, weight and style fill themselves in. Variable fonts report
  their real range (Inter is `100 900`). "Import from folder" turns a folder of
  font files into ready-to-use rows in one click.
- **Duplicate** button on every theme, built-ins included.

### Changed
- **BREAKING — `rhino-pdf` frontmatter must be valid YAML.** The hand-rolled
  parser was replaced by Obsidian's own. It was lenient and accepted values that
  YAML rejects, typically `paginationFormat: {page}/{pages}`, where `{` opens a
  flow mapping. Quote such values: `paginationFormat: "{page}/{pages}"`.
  Unknown or invalid keys are now ignored and reported instead of applied.
- Overrides resolve consistently everywhere: modal > frontmatter > theme. Batch
  export used to let the frontmatter win over the dialog.
- Merged batch exports honour each note's page-break settings.
- **Fonts are bundled.** Inter and JetBrains Mono ship as `@font-face` rules with
  the woff2 embedded (latin + latin-ext subsets, 173 KB), injected only when a
  theme uses them. Exports are fully offline and make no network request.
- Theme editor sections follow the order things appear in the document, margins
  are four inputs, and watermark opacity/rotation are sliders. All three used to
  discard invalid input without a word.
- The export modal's preview is debounced; every keystroke used to rerun paged.js.
- "Edit theme" no longer closes the modal and discards your overrides.

### Fixed
- An empty value in the modal now clears a value set by the theme. Truthiness
  checks made it impossible to remove a theme's subtitle.
- A watermark containing `</script>` no longer breaks the whole render.
- `lastOutputDir` and any future plugin setting are actually persisted;
  `saveSettings()` only ever wrote `lastUsedThemeId`.
- Duplicating a theme deep-copies its margins instead of sharing them.

## [1.2.0] - 2026-06-14

### Added
- **External link display**: per-theme option to keep links as-is, show the URL
  inline `(https://…)`, or move it to a real footnote at the bottom of the page
  (via paged.js footnotes).
- **Configurable pagination format**: footer page number uses a `{page}`/`{pages}`
  template, e.g. "Page {page} of {pages}".
- **Automatic heading numbering**: optional H2/H3 numbering (1, 1.1, …), kept in
  sync with the table of contents.

### Fixed
- Table of contents links are now reliably clickable: headings that already carry
  an `id` reuse it instead of getting a duplicate `id` attribute.

## [1.1.1] - 2026-06-14

### Changed
- **PDF metadata** is now opt-in per theme (toggle in the theme editor, off by
  default). Previously it was always written, including the producer signature.

## [1.1.0] - 2026-06-14

### Added
- **PDF metadata**: title/author/subject/keywords are written into the PDF document
  properties, read from the note frontmatter (`author`, `subject`, `keywords`/`tags`).
- **Classification banner**: optional text (e.g. "RESTRICTED") centered on every page,
  cover included, with a configurable color. Supports text variables.
- **Manual page break**: insert `<!-- pagebreak -->` on its own line to force a new page.
- **Automatic page breaks**: per-theme toggles to start a new page before every
  H1/H2/H3 (cover and table-of-contents headings are never broken).
- **Extended text variables**: header/footer/classification text now resolve
  `{filename}`, `{author}`, `{time}` and `{fm.KEY}` (any frontmatter field), on top of
  `{title}` and `{date}`.
- **Cover info block**: pick frontmatter fields (author, date, …) via checkboxes in the
  export modal to list them as a table on the cover page.
- Third-party attribution: `THIRD_PARTY_NOTICES.md` and a legal banner at the top of
  `main.js` for the bundled MIT libraries (paged.js, pdf-lib).

### Changed
- Theme editor: field descriptions now list all available text variables; new
  "Classification banner" and "Page break before headings" sections.

## [1.0.2] - 2026-06-13

### Changed
- Addressed Obsidian review feedback: use `activeDocument` instead of `document`
  (popout-window compatibility) and `window.setTimeout` instead of `setTimeout`.

### CI
- Release workflow now attaches build provenance attestations to release assets and
  runs on Node 24 (`actions/checkout` and `setup-node` bumped to v6).

## [1.0.1] - 2026-06-13

### Fixed
- Truncated PDFs on large documents: paged.js completion is now detected via a rich
  state signal (done/timeout) with a generous timeout, the layout waits for fonts and
  two paint frames before capture, and the exported page count is verified against
  paged.js (with one retry on mismatch).

### Changed
- Refactored `render.ts` to share head/header/footer/cover/legal helpers between single
  and merged HTML builders; minor export-pipeline performance improvements.

## [1.0.0] - 2026-03-10

### Added
- Initial release: themed Markdown-to-PDF export with cover page, table of contents,
  running headers/footers, pagination, watermark, legal notice, logo, Obsidian callouts,
  PDF bookmarks, custom themes (JSON import/export), batch and merge export, and
  per-note `rhino-pdf` frontmatter overrides.

[2.3.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.3.0
[2.2.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.2.1
[2.2.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.2.0
[2.1.2]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.1.2
[2.1.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.1.1
[2.1.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.1.0
[2.0.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.0.1
[2.0.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/2.0.0
[1.6.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.6.0
[1.5.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.5.1
[1.5.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.5.0
[1.4.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.4.0
[1.3.4]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.3.4
[1.3.3]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.3.3
[1.3.2]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.3.2
[1.3.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.3.1
[1.3.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.3.0
[1.2.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.2.0
[1.1.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.1.1
[1.1.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.1.0
[1.0.2]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.0.2
[1.0.1]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.0.1
[1.0.0]: https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/tag/1.0.0
