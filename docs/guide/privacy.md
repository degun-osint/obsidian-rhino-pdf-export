# Privacy and network

An export fetches nothing on its own.

- The pagination engine ([paged.js](https://pagedjs.org) 0.4.3) and the Inter, JetBrains Mono, Archivo and Spectral fonts are bundled with the plugin. A PDF only carries the fonts its theme uses.
- The generated document carries a content security policy that blocks any other resource: a script, a stylesheet or a font from the web would not load.
- The only network requests are the web images the note links to (`![](https://…)`), which Obsidian already loads to display the note. A note without web images exports air-gapped.
- A theme's custom CSS cannot load anything either: see [Custom CSS](./custom-css#what-is-refused).

## Temporary files

The documents being previewed or exported are written to a temporary folder readable by your account only, created for the session and removed when the plugin unloads. Folders left behind by a crash are removed after a day.

## Scripts in notes

A script written in a note is not run in the document that becomes the PDF.
