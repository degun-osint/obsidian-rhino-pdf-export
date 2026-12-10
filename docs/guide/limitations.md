# Limitations

What the plugin cannot do yet, or cannot do at all, and why.

## Content that does not print

- **Embedded bases** (`![[name.base]]`) print without their rows. Obsidian only fills the rows of a base that are on screen, and the note is rendered off screen for the export. The toolbar of the base is left out.
- **Search queries** (` ```query ` blocks) are not rendered by Obsidian when a note is rendered for export, and print as nothing.
- **Content filled in late**: the export waits until the note has stopped changing for 150 milliseconds, three seconds at most, which covers plugins such as Dataview. A block that starts rendering after a longer pause comes out as it stood.
- **Custom callout icons** (Callout Manager, snippets) are not printed; their colors are.

## Layout

- One page size and one orientation for the whole document: a landscape page inside a portrait document is not possible yet.
- Pages are not mirrored: no different margins or headers for left and right pages.
- A row of a table that fits on a page alone but not under the header, because of an image or a drawing too tall to go under it, takes that page without the header.
- Tables with merged cells may change column widths from page to page.
- At the bottom of the page, a note called twice prints twice; a note called from a table header prints with the header's first place only, not under the header repeated on the next pages.
- A link to a block prints as text, and so does a link to a note that is not in the PDF unless the note is added as an appendix (see [Links between notes](./exporting#links-between-notes)). A merged export adds no appendices.

## Fonts and languages

- A font that is neither bundled nor embedded must be installed on the machine that exports.
- Hyphenation relies on the system's dictionaries. It is checked on macOS only.

## The PDF itself

- No PDF/A and no encryption: neither the renderer nor the PDF library used offer them.
- Desktop only: the export uses Electron, which Obsidian mobile does not have.
