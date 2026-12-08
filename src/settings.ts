import { App, DropdownComponent, Notice, PluginSettingTab, Setting, TextComponent, TFile, TFolder } from "obsidian";
import type RhinoPdfExport from "./main";
import type { CustomFont, PdfTheme } from "./types";
import { EDITOR_GROUPS, FIELDS, fieldDef, MARGIN_SIDES, migrateTheme, storedTheme, type ThemeKey } from "./schema";
import { BUILTIN_THEMES, createBlankTheme, duplicateTheme } from "./themes";
import { isCssLength, isFontFamily, isFontStack, isFontWeight, isLangTag, sanitizeTheme } from "./frontmatter";
import { readFontMetadata } from "./font-meta";
import { customCssProblem } from "./css-guard";
import { FontFileSuggest, FontFolderModal, fontFilesIn, readFontFiles } from "./font-picker";


type Getter<T> = () => T;
type Setter<T> = (value: T) => void;

export class ThemedPdfSettingTab extends PluginSettingTab {
  plugin: RhinoPdfExport;

  constructor(app: App, plugin: RhinoPdfExport) {
    super(app, plugin);
    this.plugin = plugin;
  }

  // --- Setting builders -----------------------------------------------------
  // The editor holds ~30 fields; without these each one is an eight-line block.

  private save(): void {
    void this.plugin.saveSettings();
  }

  private addText(
    c: HTMLElement,
    name: string,
    get: Getter<string>,
    set: Setter<string>,
    opts: { desc?: string; placeholder?: string; cls?: string } = {}
  ): Setting {
    const setting = new Setting(c).setName(name);
    if (opts.desc) setting.setDesc(opts.desc);
    if (opts.cls) setting.setClass(opts.cls);
    setting.addText((t) => {
      if (opts.placeholder) t.setPlaceholder(opts.placeholder);
      t.setValue(get()).onChange((v) => {
        set(v);
        this.save();
      });
    });
    return setting;
  }

  /** A CSS length input that flags an unusable value instead of dropping it. */
  private addLength(
    c: HTMLElement,
    name: string,
    get: Getter<string>,
    set: Setter<string>,
    opts: { desc?: string } = {}
  ): Setting {
    return this.addValidated(c, name, get, set, isCssLength, { ...opts, placeholder: "CSS length" });
  }

  /**
   * A text input whose value is written into the stylesheet. An invalid value is
   * flagged and not saved: it would be reset to the default at the next load.
   */
  private addValidated(
    c: HTMLElement,
    name: string,
    get: Getter<string>,
    set: Setter<string>,
    isValid: (value: string) => boolean,
    opts: { desc?: string; placeholder?: string } = {}
  ): Setting {
    const setting = new Setting(c).setName(name);
    if (opts.desc) setting.setDesc(opts.desc);
    setting.addText((t) => {
      if (opts.placeholder) t.setPlaceholder(opts.placeholder);
      t.setValue(get()).onChange((v) => {
        const valid = isValid(v);
        t.inputEl.toggleClass("rhino-invalid", !valid);
        if (!valid) return;
        set(v.trim());
        this.save();
      });
    });
    return setting;
  }

  /**
   * A multi-line text. With `problem`, a value it objects to is flagged with
   * the reason and not saved, like addValidated().
   */
  private addTextArea(
    c: HTMLElement,
    name: string,
    get: Getter<string>,
    set: Setter<string>,
    opts: { desc?: string; rows?: number; code?: boolean; problem?: (value: string) => string | null } = {}
  ): Setting {
    const setting = new Setting(c).setName(name).setClass("rhino-textarea-wide");
    if (opts.desc) setting.setDesc(opts.desc);
    const error = opts.problem ? setting.descEl.createDiv({ cls: "rhino-field-error" }) : null;
    setting.addTextArea((t) => {
      t.setValue(get()).onChange((v) => {
        const problem = opts.problem?.(v) ?? null;
        t.inputEl.toggleClass("rhino-invalid", problem !== null);
        error?.setText(problem ? `Not saved: ${problem}.` : "");
        if (problem) return;
        set(v);
        this.save();
      });
      t.inputEl.rows = opts.rows ?? 6;
      if (opts.code) {
        t.inputEl.addClass("rhino-code-input");
        t.inputEl.spellcheck = false;
      }
    });
    return setting;
  }

  private addColor(
    c: HTMLElement,
    name: string,
    get: Getter<string>,
    set: Setter<string>,
    opts: { desc?: string } = {}
  ): Setting {
    const setting = new Setting(c).setName(name);
    if (opts.desc) setting.setDesc(opts.desc);
    setting.addText((t: TextComponent) => {
      t.inputEl.type = "color";
      t.setValue(get()).onChange((v) => {
        set(v);
        this.save();
      });
    });
    return setting;
  }

  private addToggle(
    c: HTMLElement,
    name: string,
    get: Getter<boolean>,
    set: Setter<boolean>,
    opts: { desc?: string } = {}
  ): Setting {
    const setting = new Setting(c).setName(name);
    if (opts.desc) setting.setDesc(opts.desc);
    setting.addToggle((t) => {
      t.setValue(get()).onChange((v) => {
        set(v);
        this.save();
      });
    });
    return setting;
  }

  private addSlider(
    c: HTMLElement,
    name: string,
    get: Getter<number>,
    set: Setter<number>,
    limits: { min: number; max: number; step: number },
    opts: { desc?: string } = {}
  ): Setting {
    const setting = new Setting(c).setName(name);
    if (opts.desc) setting.setDesc(opts.desc);
    setting.addSlider((s) => {
      s.setLimits(limits.min, limits.max, limits.step)
        .setValue(get())
        .setDynamicTooltip()
        .onChange((v) => {
          set(v);
          this.save();
        });
    });
    return setting;
  }

  private addDropdown(
    c: HTMLElement,
    name: string,
    choices: [string, string][],
    get: Getter<string>,
    set: Setter<string>,
    opts: { desc?: string } = {}
  ): Setting {
    const setting = new Setting(c).setName(name);
    if (opts.desc) setting.setDesc(opts.desc);
    setting.addDropdown((dd) => {
      for (const [value, label] of choices) dd.addOption(value, label);
      dd.setValue(get()).onChange((v) => {
        set(v);
        this.save();
      });
    });
    return setting;
  }

  // --- Theme list -----------------------------------------------------------

  /** Re-render the tab after a theme is added, duplicated, deleted or imported. */
  private refresh(): void {
    this.display();
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("PDF export").setHeading();

    new Setting(containerEl).setName("Built-in themes").setHeading();
    for (const theme of BUILTIN_THEMES) {
      this.renderThemeRow(containerEl, theme, true);
    }

    new Setting(containerEl).setName("Custom themes").setHeading();

    if (this.plugin.settings.themes.length === 0) {
      containerEl.createEl("p", {
        text: "No custom themes yet. Duplicate a built-in theme to start from it.",
        cls: "setting-item-description",
      });
    }

    for (const theme of this.plugin.settings.themes) {
      this.renderThemeRow(containerEl, theme, false);
    }

    new Setting(containerEl)
      .addButton((btn) => {
        btn.setButtonText("New theme").onClick(async () => {
          const newTheme = createBlankTheme();
          this.plugin.settings.themes.push(newTheme);
          await this.plugin.saveSettings();
          this.refresh();
        });
      })
      .addButton((btn) => {
        btn.setButtonText("Import JSON").onClick(() => {
          this.importThemeFromJson();
        });
      });
  }

  private renderThemeRow(containerEl: HTMLElement, theme: PdfTheme, isBuiltin: boolean) {
    const row = new Setting(containerEl)
      .setName(theme.name)
      .setDesc(
        `${theme.primaryColor} / ${theme.accentColor}` +
          (theme.showCover ? " · cover" : "") +
          (theme.showLegal ? " · legal notice" : "")
      );

    const colorPreview = createSpan({ cls: "theme-colors-preview" });
    const swatch1 = colorPreview.createSpan({ cls: "rhino-color-swatch" });
    swatch1.setCssStyles({ backgroundColor: theme.primaryColor });
    const swatch2 = colorPreview.createSpan({ cls: "rhino-color-swatch" });
    swatch2.setCssStyles({ backgroundColor: theme.accentColor });
    row.nameEl.prepend(colorPreview);

    row.addButton((btn) => {
      btn.setIcon("download").setTooltip("Export as JSON").onClick(() => {
        this.exportThemeToJson(theme);
      });
    });

    // Available on built-ins too: starting from one used to mean retyping it.
    row.addButton((btn) => {
      btn.setIcon("copy").setTooltip("Duplicate").onClick(async () => {
        const copy = duplicateTheme(theme);
        this.plugin.settings.themes.push(copy);
        await this.plugin.saveSettings();
        new Notice(`Theme duplicated as "${copy.name}".`);
        this.refresh();
      });
    });

    if (!isBuiltin) {
      row.addButton((btn) => {
        btn.setButtonText("Edit").onClick(() => {
          this.openThemeEditor(theme);
        });
      });
      row.addButton((btn) => {
        btn.setIcon("trash").setWarning().onClick(async () => {
          this.plugin.settings.themes = this.plugin.settings.themes.filter(
            (t) => t.id !== theme.id
          );
          await this.plugin.saveSettings();
          this.refresh();
        });
      });
    }
  }

  // --- Theme editor ---------------------------------------------------------
  // Sections follow the order things appear in the document.

  private openThemeEditor(theme: PdfTheme) {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName(`Edit: ${theme.name}`).setHeading();
    new Setting(containerEl).addButton((btn) => {
      btn.setButtonText("Back").onClick(() => this.refresh());
    });

    this.addText(containerEl, "Theme name", () => theme.name, (v) => { theme.name = v; });

    // Everything else comes from the field registry (schema.ts).
    for (const group of EDITOR_GROUPS) {
      if (group.heading) new Setting(containerEl).setName(group.heading).setHeading();
      if (group.desc) containerEl.createEl("p", { text: group.desc, cls: "setting-item-description" });
      for (const key of group.fields) this.renderField(containerEl, theme, key);
    }
  }

  /** One theme field, with the control its kind calls for. */
  private renderField(c: HTMLElement, theme: PdfTheme, key: ThemeKey) {
    const def = fieldDef(key);
    const { label, desc, placeholder } = def.ui;
    const values = theme as unknown as Record<string, unknown>;
    const get = <T>() => values[key] as T;
    const set = (v: unknown) => { values[key] = v; };

    switch (def.kind) {
      case "text":
        if (def.ui.textarea) {
          this.addTextArea(c, label, get, set, { desc });
        } else {
          const trim = def.ui.trim === true;
          this.addText(c, label, get, (v) => set(trim ? v.trim() : v), { desc, placeholder });
        }
        return;
      case "color":
        this.addColor(c, label, get, set, { desc });
        return;
      case "length":
        this.addLength(c, label, get, set, { desc });
        return;
      case "font":
        this.addValidated(c, label, get, set, isFontStack, { desc, placeholder });
        return;
      case "lang":
        this.addValidated(c, label, get, set, isLangTag, { desc, placeholder });
        return;
      case "css":
        this.addTextArea(c, label, get, set, { desc, rows: 12, code: true, problem: customCssProblem });
        return;
      case "boolean":
        this.addToggle(c, label, get, set, { desc });
        return;
      case "number":
        this.addSlider(c, label, get, set, def.ui.slider ?? { min: def.min, max: def.max, step: 1 }, { desc });
        return;
      case "enum": {
        const choices = (def.ui.options ?? def.values.map((v) => [v, v] as const)).map(([v, l]) => [v, l] as [string, string]);
        this.addDropdown(c, label, choices, get, set, { desc });
        return;
      }
      case "keyList":
        this.addText(
          c,
          label,
          () => get<string[]>().join(", "),
          (v) => set(v.split(",").map((s) => s.trim()).filter(Boolean)),
          { desc, placeholder }
        );
        return;
      case "margins":
        this.renderMargins(c, theme, label, desc);
        return;
      case "fonts":
        this.renderCustomFonts(c, theme);
        return;
    }
  }

  /**
   * One input per side: a single comma-separated field silently discarded
   * anything that did not split into exactly four parts.
   */
  private renderMargins(c: HTMLElement, theme: PdfTheme, label: string, desc?: string) {
    const margins = new Setting(c).setName(label);
    if (desc) margins.setDesc(desc);
    margins.setClass("rhino-margins-row");
    for (const side of MARGIN_SIDES) {
      margins.addText((t) => {
        t.setPlaceholder(side);
        t.setValue(theme.margins[side]).onChange((v) => {
          const valid = isCssLength(v);
          t.inputEl.toggleClass("rhino-invalid", !valid);
          if (!valid) return;
          theme.margins[side] = v.trim();
          this.save();
        });
      });
    }
  }

  /**
   * Font files embedded from the vault. Without them a font must be installed on
   * whichever machine runs the export, and a missing one falls back silently.
   */
  private renderCustomFonts(c: HTMLElement, theme: PdfTheme) {
    new Setting(c).setName(FIELDS.customFonts.ui.label).setHeading();
    c.createEl("p", {
      text:
        "Embed font files stored in your vault (woff2, woff, ttf, otf), so exports look the " +
        "same everywhere and work offline. Pick a file and its family, weight and style are " +
        "read from it. Add one row per weight: without a real bold file, the renderer fakes " +
        "one. Then use the family name in the font fields above.",
      cls: "setting-item-description",
    });

    theme.customFonts.forEach((font, index) => {
      const row = new Setting(c).setClass("rhino-font-row");

      let familyInput: TextComponent;
      let weightInput: TextComponent;
      let styleDropdown: DropdownComponent;

      row.addText((t) => {
        familyInput = t;
        t.setPlaceholder("Family").setValue(font.family).onChange((v) => {
          t.inputEl.toggleClass("rhino-invalid", v.trim() !== "" && !isFontFamily(v));
          font.family = v.trim();
          this.save();
        });
      });

      row.addText((t) => {
        t.setPlaceholder("Font file path")
          .setValue(font.path)
          .onChange((v) => {
            font.path = v.trim();
            this.save();
          });
        t.inputEl.addClass("rhino-font-path");

        new FontFileSuggest(this.app, t.inputEl, (file) => {
          void this.fillFromFontFile(file, font, familyInput, weightInput, styleDropdown);
        });
      });

      row.addText((t) => {
        weightInput = t;
        t.setPlaceholder("400").setValue(font.weight).onChange((v) => {
          t.inputEl.toggleClass("rhino-invalid", v.trim() !== "" && !isFontWeight(v));
          font.weight = v.trim();
          this.save();
        });
        t.inputEl.addClass("rhino-font-weight");
      });

      row.addDropdown((dd) => {
        styleDropdown = dd;
        dd.addOption("normal", "Normal");
        dd.addOption("italic", "Italic");
        dd.setValue(font.style).onChange((v) => {
          font.style = v as CustomFont["style"];
          this.save();
        });
      });

      row.addExtraButton((btn) => {
        btn.setIcon("trash").setTooltip("Remove").onClick(async () => {
          theme.customFonts.splice(index, 1);
          await this.plugin.saveSettings();
          this.openThemeEditor(theme);
        });
      });
    });

    new Setting(c)
      .addButton((btn) => {
        btn.setButtonText("Add font file").onClick(async () => {
          theme.customFonts.push({ family: "", path: "", weight: "400", style: "normal" });
          await this.plugin.saveSettings();
          this.openThemeEditor(theme);
        });
      })
      .addButton((btn) => {
        btn.setButtonText("Import from folder").onClick(() => {
          new FontFolderModal(this.app, (folder) => {
            void this.importFontsFromFolder(folder, theme);
          }).open();
        });
      });
  }

  /** Fill in family/weight/style from the chosen file's own metadata. */
  private async fillFromFontFile(
    file: TFile,
    font: CustomFont,
    familyInput: TextComponent,
    weightInput: TextComponent,
    styleDropdown: DropdownComponent
  ) {
    font.path = file.path;
    const metadata = readFontMetadata(await this.app.vault.readBinary(file));
    if (!metadata) {
      new Notice(`Could not read font metadata from ${file.name}. Fill the fields manually.`);
      await this.plugin.saveSettings();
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

    await this.plugin.saveSettings();
  }

  /** Add one row per readable font file in the folder, skipping known paths. */
  private async importFontsFromFolder(folder: TFolder, theme: PdfTheme) {
    const files = fontFilesIn(folder);
    const known = new Set(theme.customFonts.map((f) => f.path));
    const results = await readFontFiles(this.app, files.filter((f) => !known.has(f.path)));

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
    theme.customFonts.push(...added);
    await this.plugin.saveSettings();

    const parts = [`${added.length} font${added.length > 1 ? "s" : ""} added`];
    if (skipped.length > 0) parts.push(`${skipped.length} skipped: ${skipped.join(", ")}`);
    new Notice(parts.join(" — "));
    this.openThemeEditor(theme);
  }

  // --- Import / export ------------------------------------------------------

  private exportThemeToJson(theme: PdfTheme) {
    const exportData = storedTheme(theme) as Record<string, unknown>;
    delete exportData.builtin;

    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = createEl("a");
    a.href = url;
    a.download = `${theme.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private importThemeFromJson() {
    const input = createEl("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;

      void file.text().then((text) => {
        try {
          const data = JSON.parse(text) as Record<string, unknown>;

          if (!data.name || !data.primaryColor) {
            new Notice("Invalid theme JSON: missing name or primary color.");
            return;
          }

          // A shared theme file is untrusted: every value is validated, and
          // an invalid one falls back to its default rather than failing the
          // whole import.
          const migrated = migrateTheme(data);
          const { theme: imported, reset } = sanitizeTheme(migrated.theme, createBlankTheme());
          imported.id = "custom-" + Date.now();
          delete imported.builtin;

          this.plugin.settings.themes.push(imported);
          void this.plugin.saveSettings().then(() => {
            this.refresh();
            new Notice(
              (reset.length > 0
                ? `Theme "${imported.name}" imported. Invalid values reset to default: ${reset.join(", ")}.`
                : `Theme "${imported.name}" imported.`) +
                (migrated.newer ? " It was exported by a newer version of the plugin: settings this version does not know were ignored." : "")
            );
          });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          new Notice(`Import error: ${message}`);
        }
      });
    });
    input.click();
  }
}
