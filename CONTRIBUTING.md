# Contributing

Bug reports, ideas and pull requests are welcome, in English or in French.

## Reporting a bug

Look at the [known limitations](https://degun-osint.github.io/obsidian-rhino-pdf-export/guide/limitations) first, then [open a bug report](https://github.com/degun-osint/obsidian-rhino-pdf-export/issues/new/choose). A short note that reproduces the problem helps more than anything else. Issues are public: remove anything confidential from the note, the theme and the PDF you attach.

For a security problem, do not open an issue: see the [security policy](SECURITY.md).

## Proposing a change

For a new feature or a change to the layout, open an issue before writing the code. A small fix can go straight to a pull request.

The [development guide](https://degun-osint.github.io/obsidian-rhino-pdf-export/guide/development) covers the setup, the source layout, how an export works and how to add a theme setting.

Before opening a pull request, run:

```bash
npm run typecheck
npx eslint src/
npm run build
npm test
```

If the change touches the HTML, the stylesheet or the pagination, also run `npm run test:render`. It needs macOS, Chrome and poppler, and does not run in CI. If you cannot run it, say so in the pull request.

## What a pull request should contain

- One subject, starting from `main`.
- A test for a fixed bug or a new behavior, when it can be tested.
- For a change users can see, the matching page of the site in `docs/` and a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) (add the heading if it is missing). Leave the version number alone: the release workflow sets it.

Two rules hold for every change:

- An export makes no network request of its own. The only exception is the web images a note links to.
- Themes and `rhino-pdf` blocks written for earlier versions keep working.

## License

The project is under [GPL-3.0-only](LICENSE), and contributions are accepted under the same license. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
