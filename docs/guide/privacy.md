# Privacy and network

An export fetches nothing on its own.

- The pagination engine ([paged.js](https://pagedjs.org) 0.4.3) and the Inter, JetBrains Mono, Archivo and Spectral fonts are bundled with the plugin. A PDF only carries the fonts its theme uses.
- The generated document carries a content security policy that blocks any other resource: a script, a stylesheet or a font from the web would not load.
- The only network requests are the web images the note links to (`![](https://…)`), which Obsidian already loads to display the note. A note without web images exports air-gapped.
- A theme's custom CSS cannot load anything either: see [Custom CSS](./custom-css#what-is-refused).

## Temporary files

The documents being previewed or exported are written to a temporary folder readable by your account only, created for the session and removed when the plugin unloads. With [image compression](./exporting#image-compression) on, the compressed copies of the images are written there too, and removed once the PDF is written. Folders left behind by a crash are removed after a day.

## Files outside the vault

The plugin uses Node's file system module, which the review of community plugins reports, for two things only: writing the PDF where you choose (save dialog, or folder dialog of a folder export), which can be outside the vault, and the temporary folder above. Notes, logos and fonts are read through the vault. The logo, cover image and fonts an imported theme file brings are written through it too, into `Rhino PDF themes/`. A file outside the vault is read only when you point to it: a theme file you import, or an image a note embeds by its absolute path.

## Scripts in notes

A script written in a note is not run in the document that becomes the PDF.
