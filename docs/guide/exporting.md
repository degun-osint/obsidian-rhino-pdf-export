# Exporting

## A note

- **Command palette**: Export note as PDF.
- **File explorer**: right-click a note, Export note as PDF.

The note opens in the [theme editor](./theme-editor), in a tab of its own: the note laid out page by page as the PDF will be, and every setting of its theme on the left. The theme is the one the note pins with `theme:`, or else the last one you used; pick another at the top.

Change what you like, as in the theme editor: colors show at once, layout changes after a short pause, and a click on the page opens the setting that styles it. **This document** comes first: subtitle, cover, table of contents, links to other notes, watermark, classification, and the frontmatter fields listed on the cover. A setting the note's own `rhino-pdf` block sets is marked *set by this note*.

![Exporting a note: its theme and the three buttons at the top, This document below, the note laid out on the right](/pages/export-tab.webp)

Then one of three buttons:

| Button | What it does |
| --- | --- |
| **Export** | Writes the PDF with your changes. Nothing else is saved: the next export starts from the note and its theme again. |
| **Save to note** | Writes your changes into the note's `rhino-pdf` frontmatter, so that every export of this note has them. Its other keys stay as they are. |
| **Save to theme** | Writes your changes into the theme, for every note that uses it. A built-in theme is copied first. Only what you changed goes into the theme, never a value the note sets. |

Embedded fonts and custom CSS belong to the theme only: **Save to note** leaves them out and says so. If you change a setting the note sets itself and save it to the theme, the note keeps its own value at the next export; the notice names those settings, and **Save to note** applies them to the note too.

While an export runs, its button shows the current step and the number of pages laid out so far. **Cancel** stops it: nothing is written. Unsaved changes are lost when you close the tab.

### Long documents

There is no limit on the number of pages, nor on the total time as long as pages keep coming: the layout is given up only after 150 seconds without a new page, or after an hour, and a notice then says that the PDF may be incomplete. For a report of several hundred pages, [quick export](#quick-export) skips the preview, which lays out the whole document too.

## Quick export

**Export note as PDF with last settings** exports without opening the editor. It takes the theme pinned by the note's `theme:` key, or else the last theme you used, and writes the PDF to the folder of your last export, or next to the note, under the [file name](#file-names) of your settings.

::: warning
Quick export overwrites a PDF of the same name without asking. The notice shows where the file goes, the progress, and a **Cancel** button.
:::

## File names

The PDF takes the note's name, as `Report.pdf`. **File name**, in the plugin's settings under **Exported files**, names it from the same variables as the header texts:

| Template | Gives |
| --- | --- |
| `{filename}` (the default) | `Report.pdf` |
| `{title} - {date}` | `Quarterly audit - 2026-12-31.pdf` |
| `{fm.client} {filename} {date} {time}` | `ACME Report 2026-12-31 14-05.pdf` |

`{date}` and `{time}` take the forms shown here, not those of your system: a date written `31/12/2026` cannot be a file name. A value that holds `/`, `\`, `:` or another character a file name refuses gets a dash in its place, so a template always gives one file in the chosen folder, never a subfolder. An empty result takes the note's name. See [Text variables](../reference/variables) for each variable.

A note can have its own, with `fileName` in its `rhino-pdf` block:

```yaml
rhino-pdf:
  fileName: "Dossier {fm.case_id} {date}"
```

The export dialog of the editor suggests that name; Quick export and a batch use it as it is. A merged export has no note of its own: `{title}` and `{filename}` are the folder's name there.

**Open after export**, in the same place, opens the PDF in your system's viewer once it is written. After a batch of separate PDFs, it opens their folder.

## A folder

Right-click a folder, then **Export folder as PDF**. The batch dialog exports every note of the folder, one PDF per note, into a folder you choose. **Include subfolders** takes the notes of its subfolders too, and their PDFs go into the same subfolders of the chosen folder. If the file name template gives two notes of one folder the same name (`{date}` alone, say), the second becomes `name (2).pdf`: no PDF of the batch replaces another.

If you cancel a batch, the PDFs already written stay, and the notice says how many. The note being exported when you cancel is not counted as an error.

## Merged export

With **Merge into single PDF** on, the notes of the folder make one document: one cover, one table of contents for all of them, each note starting on a new page.

Notes are sorted by the `order` key of their frontmatter, then by name; notes without one come last.

```yaml
---
rhino-pdf:
  order: 1
---
```

**Table of contents depth** set to `h2` lists the notes alone, `h3` the notes and their headings. Each note keeps what its own frontmatter says about its text: its language, its hyphenation, its page breaks before headings. The theme chosen in the batch dialog applies to all of them.

<div class="pages">

![Contents of a merged export](/pages/merged-contents.webp)

</div>

## Links between notes

A link to a heading of the note (`[[#Heading]]`, `[[Note#Heading]]` in the note itself) is a link inside the PDF, like the entries of the table of contents. In a merged export, a link to another note of the folder leads to its first page, or to its heading.

A reader of the PDF has no vault to open a note in. **Links to other notes** (`internalLinks`) chooses what becomes of a link to a note that is not in the PDF:

- `text`, the default: the link prints as its text;
- `appendix`: the note is added at the end of the PDF, and the link leads to it.

```yaml
rhino-pdf:
  internalLinks: appendix
  appendixTitle: Annexes
```

With appendices, every note the document links to is added after it, then every note those link to, each note once. They are sorted by folder, then by title, under the title of **Appendices title**. Each starts a page, with its folder's name above its title, then its properties in a table and its text. The table leaves out identifiers (`id`, keys ending in `_id`), the note's `rhino-pdf` block and the keys of **Properties left out of appendices** (a theme setting: `aliases`, `cssclasses` and `tags` by default). A wikilink in a property leads to its appendix too. The table of contents lists the appendices whatever its depth, and so do the PDF bookmarks, without their headings; the headings of an appendix never start a page and are not numbered.

The appendices take the theme of the document: their own `rhino-pdf` block is not read. A canvas, an image or a PDF is never added. The export stops at 200 notes and says so: a note linking to the whole vault would otherwise put it in the PDF.

<div class="pages">

![An appendix: folder, title, properties, text](/pages/appendix.webp)

</div>

Either way, a link to a block (`[[Note#^block]]`), to a note that does not exist, and a tag print as text. Links to web pages and email addresses stay links. A merged export adds no appendices: a link to a note outside the folder prints as text.

## Page breaks

Write this line alone in a note to start a new page after it:

```markdown
<!-- pagebreak -->
```

A theme can also start a new page before every heading 1, 2 or 3 (Page breaks, in its settings), or a note for itself:

```yaml
rhino-pdf:
  pageBreakBeforeH2: true
```

The cover and the table of contents are never affected. In a merged export, the setting of a note applies to that note only.

## Image compression

The PDF carries each image with all the pixels of its file: a 12-megapixel photo shown a few centimeters wide weighs about as much in the PDF as on disk. **Image compression** (`imageCompression`, in the Images group of a theme, off by default) makes the PDF smaller:

| Value | Images scaled down to | JPEG quality |
| --- | --- | --- |
| `off` | images as they are | |
| `print` | the width of the page at 300 dpi | 85 % |
| `screen` | the width of the page at 150 dpi, smallest file | 75 % |

- Photos are saved again as JPEG, including a photo saved as PNG (a picture from a phone or a profile): the PDF keeps a PNG's pixels without loss, often larger than the file, and that is where most of the gain is.
- A screenshot stays a PNG, without loss, so its text stays sharp: it is only scaled down. A PNG counts as a screenshot when a few colors cover a large part of it (a page, a panel, the background of a window), and as a photo otherwise; when in doubt it stays a PNG. Scaled down, the text of a screenshot often compresses less well than at its own size: such a PNG usually keeps its file.
- An image is never enlarged, prints at the same size as before, and keeps its file when the copy would not be clearly smaller.
- The images of the note and of its appendices that are in the vault, and the cover image, are compressed; the cover image still covers the whole page. The logo, web images, images outside the vault, SVG and GIF are left as they are.
- It applies to the PDF only: the preview of the theme editor shows the originals.

A note can set its own:

```yaml
rhino-pdf:
  imageCompression: screen
```

A merged folder export uses the value of the folder's theme for every note.

## PDF properties and bookmarks

Every PDF gets bookmarks from its headings 1, 2 and 3, shown in the sidebar of PDF readers, and its table of contents is clickable.

With **PDF metadata** on (`includeMetadata`, off by default), the properties of the PDF are filled from the note's frontmatter:

| PDF property | From |
| --- | --- |
| Title | the note's title |
| Author | `author` |
| Subject | `subject` |
| Keywords | `keywords`, or `tags` |
