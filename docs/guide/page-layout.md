# Pages, cover and contents

## Page size and margins

**Page size** (`pageSize`) is one of A3, A4, A5, Letter, Legal and Tabloid; **Orientation** (`orientation`) portrait or landscape. **Margins** are four CSS lengths:

```yaml
rhino-pdf:
  pageSize: A5
  margins:
    top: 18mm
    right: 15mm
    bottom: 18mm
    left: 15mm
```

The whole document takes one size and one orientation: a single landscape page in a portrait document is not possible yet.

## Covers

**Cover page** (`showCover`) turns the cover on. **Cover template** (`coverTemplate`) chooses its layout:

- `classic`: the title block at the top of page 1, the body starting under it.
- `band`: a full page of its own. The top block and the footer sit on bands of the primary color.
- `minimal`: a full page of its own, without the bands.

<div class="pages">

![Band cover (Dossier)](/pages/dossier-cover.webp)
![Minimal cover with a background picture](/pages/cover-minimal.webp)

</div>

A full-page cover holds, from top to bottom:

1. the logo (`logoPath`) and the **cover header** (`coverHeader`), one line per line of the text, with the classification beside them as a stamp;
2. the **eyebrow** (`coverEyebrow`), a short line above the title;
3. the title: the note's first heading 1, or its file name; four lines at most;
4. the subtitle (`subtitle`);
5. the cover info block, as a two-column grid;
6. the **cover footer** (`coverFooter`).

**Cover background** (`coverBackground`) colors the page, and **Cover image** (`coverImagePath`, a path from the vault root) lays a picture over it, full page. If the cover holds too much, its middle part is clipped and the header and footer keep their place.

The cover template is not offered in the export dialog: set it in the theme, or in a note with `coverTemplate: band`.

### The cover info block

In the export dialog, under **This document → Cover info block**, each frontmatter field of the note is offered as a checkbox. The ticked ones are listed on the cover as label and value. **Save to note** keeps the choice in the note as `coverInfo: [author, case_id]`; **Save as theme default** keeps it in the theme, for every note exported with it.

### The title, printed once

With a cover, the note's first heading 1 is left out of the body when it repeats the title already on the cover. In a merged export, the same goes for each note's first heading 1 that repeats its title. **Keep the title heading in the body** (`titleHeadingInBody: true`) keeps it.

Page 1 has no header, footer or page number only when it is a cover. **Bare first page** (`bareFirstPage: true`) makes page 1 bare whatever it holds.

## Table of contents

**Table of contents** (`showToc`) adds a contents page after the cover, titled by **Table of contents title** (`tocTitle`). Each entry links to its heading and shows its page number.

- **Table of contents depth** (`tocDepth`): headings 2 only (`h2`), or headings 2 and 3 (`h3`, the default).
- **Table of contents style** (`tocStyle`): a dotted rule under each entry (`rule`), or dots up to the page number, with the top entries in bold and the numbers in the accent color (`leaders`).
- **Number headings** (`numberHeadings`): `1`, `1.1`, `1.2`… before headings 2 and 3, the same in the body, the contents and the PDF bookmarks.

<div class="pages">

![Contents with dot leaders](/pages/contents-leaders.webp)
![Dossier contents](/pages/dossier-contents.webp)

</div>

## Legal notice

**Legal notice** (`showLegal`) ends the document with a notice: **Legal notice title** and **Legal notice text**, set in the theme or in the note.
