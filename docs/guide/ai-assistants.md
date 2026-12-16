# Writing with an AI assistant

An AI assistant that writes your notes does not know the plugin: it invents settings that are then ignored, or writes the content blocks in a way the PDF cannot lay out. The repository holds instructions written for it, in the [Agent Skills](https://agentskills.io) format:

- [`SKILL.md`](https://github.com/degun-osint/obsidian-rhino-pdf-export/blob/main/skills/rhino-pdf-notes/SKILL.md): how to structure a note, the `rhino-pdf` frontmatter and its YAML pitfalls, the six content blocks, footnotes, links and page breaks, and what does not print;
- [`keys.md`](https://github.com/degun-osint/obsidian-rhino-pdf-export/blob/main/skills/rhino-pdf-notes/keys.md): every key a note can set, with its values and default. It is generated from the plugin's own list of settings, like [All settings](../reference/settings).

The tests of the plugin check both files: every key and every block written in them is one the plugin accepts.

## Installing it

Each [release](https://github.com/degun-osint/obsidian-rhino-pdf-export/releases/latest) holds the skill as `rhino-pdf-notes.zip`: unzipped, it gives the `rhino-pdf-notes` folder.

**Claude Code**: put the `rhino-pdf-notes` folder into `~/.claude/skills/` (for every project) or into a `.claude/skills/` folder at the root of your vault (when Claude Code runs in the vault). Claude reads it when a note is meant for a PDF export.

**Claude (web and desktop apps)**: upload `rhino-pdf-notes.zip` as a skill, in the Skills section of the app's settings.

**Other assistants**: paste the content of `SKILL.md` into the assistant's instructions or project knowledge, and `keys.md` with it if there is room.

## What to ask

The skill does not export: it writes the note, and you export it with **Export note as PDF**. Ask for the document, the theme and the blocks you want:

> Turn these findings into a report for the Dossier theme, with a band cover listing the client and the date, a table of contents, the vulnerabilities as severity rows and the recommendations as key-value rows.

See [Content blocks](./content-blocks) and [Where settings live](./configuration) for what the assistant writes.
