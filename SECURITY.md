# Security policy

## Supported versions

Fixes go into the latest release only. Update the plugin before reporting a problem.

## Reporting a vulnerability

Do not open a public issue. Use [Report a vulnerability](https://github.com/degun-osint/obsidian-rhino-pdf-export/security/advisories/new) on GitHub (a GitHub account is needed): the report stays private between you and the maintainer until a fix is published.

Please include:

- the versions of the plugin and of Obsidian, and your operating system;
- a note, theme file or `rhino-pdf` block that reproduces the problem, without confidential data;
- what an attacker could do with it.

There is no guaranteed response time.

## What counts as a vulnerability

The plugin handles notes and theme files that may come from someone else. Reports are especially useful when such a file can:

- run a script during a preview or an export;
- make an export send a network request, other than loading the web images the note links to;
- read a file the user did not point to, or write one outside the places listed below;
- expose the temporary files of an export to another account on the machine.

The plugin writes the PDF where the user chooses, its temporary files in a private folder, and in the vault its settings, its themes, the files of imported themes and, when the user saves to a note, the `rhino-pdf` block of that note. [Privacy and network](https://degun-osint.github.io/obsidian-rhino-pdf-export/guide/privacy) describes the expected behavior in detail.

Problems in Obsidian itself or in another plugin should be reported to their authors.
