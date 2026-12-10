# Managing themes

Settings → Rhino PDF Export lists the themes.

- **Built-in themes**: Minimal, Dossier, Report, Academic and Memo. They cannot be edited. **Customize** makes a copy and opens it in the [theme editor](./theme-editor); **Duplicate** makes the copy without opening it; **Export** saves the theme as a JSON file.
- **Custom themes**: your own, each with two ways to change it.
  - **Edit** opens a page with all its settings in a form, grouped as in [All settings](../reference/settings). Quicker for a small change; each change is saved at once.
  - **Visual edit** opens the [theme editor](./theme-editor), which shows the settings next to a sample document, and closes the settings window.

  **Export**, **Duplicate** and **Delete** sit next to them; Delete asks first. The **+** button creates a theme from the defaults and opens it in the editor.
- **Import a theme**: reads a theme from a JSON file exported by the plugin.

Obsidian's settings search finds every theme setting, listed under the name of its theme.

A theme's page also has **Generate colors**, the same dialog as in the [theme editor](./theme-editor#generating-the-colors). The settings have no undo, so applying a palette asks first.

A value that is refused (a color that is not a color, a length without a unit) is not saved: the reason shows under the setting until the value is valid.

## Where themes are stored

Your themes are stored in `.obsidian/rhino-pdf-themes.json`, outside the plugin's own folder, so they survive updates and reinstalls of the plugin. Sync that file to have the same themes on every machine.

Each stored theme carries the version of its format. A theme saved by a newer version of the plugin still loads in an older one, which warns that the settings it does not know will be lost at the next save.

## Sharing a theme

**Export** writes the theme as a JSON file; **Import a theme** reads it back, in any vault.

The logo, the cover image and the embedded fonts are stored in the file as paths of the vault, not as the files themselves: copy those files along, at the same paths.

A theme file is checked at import like any setting typed in the editor. A value the plugin refuses, such as a custom CSS that could load something from the network, is replaced by its default, and the import notice lists the settings concerned.

## Settings a theme holds that a note cannot change

Embedded fonts, the cover info fields listed by default and custom CSS are theme settings only. A note's frontmatter cannot point the export at a file of the vault or at a stylesheet.
