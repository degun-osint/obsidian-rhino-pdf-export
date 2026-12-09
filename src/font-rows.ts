/**
 * The embedded fonts of a theme: one row per font file, filled in from the
 * file's own metadata. Shared by the settings tab, which hands it the stored
 * theme's list, and the theme editor, which hands it a copy of its draft's.
 * `save` is called after each change of the list or of a row.
 */
import { App, DropdownComponent, Notice, Setting, TextComponent, TFile, TFolder } from "obsidian";
import type { CustomFont } from "./types";
import { isFontFamily, isFontWeight } from "./frontmatter";
import { readFontMetadata } from "./font-meta";
import { FontFileSuggest, FontFolderModal, fontFilesIn, readFontFiles } from "./font-picker";

/**
 * Font files embedded from the vault. Without them a font must be installed on
 * whichever machine runs the export, and a missing one falls back silently.
 * The rows live in the setting itself and redraw themselves: a change of the
 * definitions would mean update(), which a page cannot call (see the settings tab).
 */
export function renderFontSetting(app: App, setting: Setting, fonts: CustomFont[], save: () => Promise<void>): void {
  setting.setClass("rhino-fonts-setting");
  const list = setting.settingEl.createDiv({ cls: "rhino-font-list" });
  const redraw = () => {
    list.empty();
    fonts.forEach((font, index) => renderFontRow(app, list, fonts, font, index, redraw, save));
  };
  setting
    .addButton((btn) => {
      btn.setButtonText("Add font file").onClick(async () => {
        fonts.push({ family: "", path: "", weight: "400", style: "normal" });
        await save();
        redraw();
      });
    })
    .addButton((btn) => {
      btn.setButtonText("Import from folder").onClick(() => {
        new FontFolderModal(app, (folder) => {
          void importFontsFromFolder(app, folder, fonts, save).then(redraw);
        }).open();
      });
    });
  redraw();
}

function renderFontRow(app: App, c: HTMLElement, fonts: CustomFont[], font: CustomFont, index: number, redraw: () => void, save: () => Promise<void>): void {
  const row = new Setting(c).setClass("rhino-font-row");

  let familyInput: TextComponent;
  let weightInput: TextComponent;
  let styleDropdown: DropdownComponent;

  row.addText((t) => {
    familyInput = t;
    t.setPlaceholder("Family").setValue(font.family).onChange((v) => {
      t.inputEl.toggleClass("rhino-invalid", v.trim() !== "" && !isFontFamily(v));
      font.family = v.trim();
      void save();
    });
  });

  row.addText((t) => {
    t.setPlaceholder("Font file path")
      .setValue(font.path)
      .onChange((v) => {
        font.path = v.trim();
        void save();
      });
    t.inputEl.addClass("rhino-font-path");

    new FontFileSuggest(app, t.inputEl, (file) => {
      void fillFromFontFile(app, save, file, font, familyInput, weightInput, styleDropdown);
    });
  });

  row.addText((t) => {
    weightInput = t;
    t.setPlaceholder("400").setValue(font.weight).onChange((v) => {
      t.inputEl.toggleClass("rhino-invalid", v.trim() !== "" && !isFontWeight(v));
      font.weight = v.trim();
      void save();
    });
    t.inputEl.addClass("rhino-font-weight");
  });

  row.addDropdown((dd) => {
    styleDropdown = dd;
    dd.addOption("normal", "Normal");
    dd.addOption("italic", "Italic");
    dd.setValue(font.style).onChange((v) => {
      font.style = v as CustomFont["style"];
      void save();
    });
  });

  row.addExtraButton((btn) => {
    btn.setIcon("trash").setTooltip("Remove").onClick(async () => {
      fonts.splice(index, 1);
      await save();
      redraw();
    });
  });
}

/** Fill in family/weight/style from the chosen file's own metadata. */
async function fillFromFontFile(
  app: App,
  save: () => Promise<void>,
  file: TFile,
  font: CustomFont,
  familyInput: TextComponent,
  weightInput: TextComponent,
  styleDropdown: DropdownComponent
) {
  font.path = file.path;
  const metadata = readFontMetadata(await app.vault.readBinary(file));
  if (!metadata) {
    new Notice(`Could not read font metadata from ${file.name}. Fill the fields manually.`);
    await save();
    return;
  }

  font.family = metadata.family;
  font.weight = metadata.weight;
  font.style = metadata.style;

  familyInput.setValue(metadata.family);
  familyInput.inputEl.toggleClass("rhino-invalid", !isFontFamily(metadata.family));
  weightInput.setValue(metadata.weight);
  weightInput.inputEl.toggleClass("rhino-invalid", !isFontWeight(metadata.weight));
  styleDropdown.setValue(metadata.style);

  await save();
}

/** Add one row per readable font file in the folder, skipping known paths. */
async function importFontsFromFolder(app: App, folder: TFolder, fonts: CustomFont[], save: () => Promise<void>) {
  const files = fontFilesIn(folder);
  const known = new Set(fonts.map((f) => f.path));
  const results = await readFontFiles(app, files.filter((f) => !known.has(f.path)));

  const added: CustomFont[] = [];
  const skipped: string[] = [];
  for (const { file, metadata } of results) {
    if (!metadata || !isFontFamily(metadata.family) || !isFontWeight(metadata.weight)) {
      skipped.push(file.name);
      continue;
    }
    added.push({
      family: metadata.family,
      path: file.path,
      weight: metadata.weight,
      style: metadata.style,
    });
  }

  if (added.length === 0 && skipped.length === 0) {
    new Notice("No new font files in that folder.");
    return;
  }

  added.sort(
    (a, b) =>
      a.family.localeCompare(b.family) ||
      parseInt(a.weight) - parseInt(b.weight) ||
      a.style.localeCompare(b.style)
  );
  fonts.push(...added);
  await save();

  const parts = [`${added.length} font${added.length > 1 ? "s" : ""} added`];
  if (skipped.length > 0) parts.push(`${skipped.length} skipped: ${skipped.join(", ")}`);
  new Notice(parts.join(" — "));
}
