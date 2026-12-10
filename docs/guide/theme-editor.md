# Theme editor

The theme editor shows a theme's settings next to a sample document that uses them. Each change shows up in the sample as you make it.

![The theme editor: settings on the left, the sample document on the right](/pages/theme-editor.webp)

## Opening it

- From the command palette: **Edit a theme**, then pick a theme.
- From the settings: **Visual edit** next to a custom theme, **Customize** next to a built-in one, or the **+** button for a new theme. A theme's settings page also has **Edit visually**. The settings window closes, and the editor opens in its tab.

Built-in themes cannot be edited. Picking one makes a copy, named after it with "(copy)", and the editor opens on the copy.

The editor opens in a tab of its own. It reopens on the same theme when Obsidian restarts.

On a note, **Export note as PDF** opens the same editor, with the note in place of the sample. That tab has its own buttons, Export, Save to note and Save to theme, described in [Exporting](./exporting#a-note).

## The sample document

On the right is a sample document, laid out page by page as the PDF will be. It has every heading level, lists, tasks, tables, quotes, callouts, code, footnotes, a figure, a diagram and every [content block](./content-blocks). The cover, the table of contents, the heading numbers and the watermark show when the theme has them turned on, as in a PDF; the choices a theme does not use are in the tiles described below.

- **Zoom**: the **−** and **+** buttons step the zoom. **Fit width** fits a page to the width of the pane, and keeps fitting it when the pane is resized.
- **Clicking an element** opens the group of settings that styles it and highlights the setting, for example the table header, a heading or a severity row. An element styled by a whole group, such as a level 2 heading, opens that group.

The sample is in English, with made-up people and companies.

## Changing settings

The settings are grouped as in [All settings](../reference/settings). Click a group's title to open or close it.

A setting that only changes colors or other appearance shows in the sample at once. A setting that changes the layout, such as margins, page size or fonts, lays the sample out again after a short pause.

Below a setting with a fixed list of choices, such as table style or bullet style, each choice is drawn as a small tile. The tile shows that choice with the rest of your theme. Click a tile to choose it.

A value that is refused, such as a length without a unit, is not taken. The reason shows under the setting until the value is valid.

## Generating the colors

**Generate colors**, in the first group under the logo, makes the theme's colors from a single one. Pick a main color, or read the main colors of an image of the vault: the theme's logo is read when the dialog opens. White, black and greys are left out, so a black and white logo gives none. Click one of the colors found to use it as the main color.

Two palettes are proposed, each with a short sample:

![Generate colors: the two colors read from the demo logo, a monochrome and a complementary palette, each with a sample](/pages/generate-colors.webp)

- **Monochrome**: one hue. The accent is a lighter or darker shade of the main color.
- **Complementary**: the accent comes from the opposite side of the color wheel. A grey has no complementary color.

**Apply** sets 16 colors: primary, accent, text, muted text, surface, rules, links, header and footer, cover background, the three card colors and the four severity colors. The page background and the watermark and classification colors are not changed. One **Undo** takes the whole palette back.

The palettes are made to be read in print. Every color that text is printed in meets a contrast of at least 4.5:1 with what it is printed on (7:1 for body text). The primary color, the accent and the severity colors also carry white text, in table headers, band covers and severity labels. A light main color such as a yellow is therefore darkened, and the dialog says so. The severity colors keep their hue (critical stays red, low stays green) and take the lightness and saturation of the palette. The palettes assume a light page background: with a dark one, the dialog warns that text would be hard to read.

## Saving

Your changes stay in the editor until you click **Save**. Until then, the tab's title ends with a dot and the theme file is not touched.

| Action | Effect |
| --- | --- |
| **Save** (<kbd>Mod</kbd>+<kbd>S</kbd>) | Writes the theme. |
| **Undo** (<kbd>Mod</kbd>+<kbd>Z</kbd>) | Takes back the last change. Typing in one field counts as a single change. |
| **Redo** (<kbd>Mod</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>) | Puts a change back. |
| **Revert** | Goes back to the last saved theme. **Undo** brings your changes back. |

While the cursor is in a text field, <kbd>Mod</kbd>+<kbd>Z</kbd> undoes your typing in that field.

Closing the tab without saving discards your changes, and a notice says so.

If the same theme is changed on its settings page while the editor is open, **Save** asks before writing over those changes.
