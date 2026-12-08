import {
  App,
  DropdownComponent,
  Notice,
  PluginSettingTab,
  Setting,
  TextComponent,
  TFile,
  TFolder,
  type SettingControl,
  type SettingDefinitionItem,
  type SettingDefinitionPage,
  type SettingGroupItem,
} from "obsidian";
import type RhinoPdfExport from "./main";
import type { CustomFont, PdfTheme } from "./types";
import { EDITOR_GROUPS, fieldDef, MARGIN_SIDES, migrateTheme, storedTheme, type ThemeKey } from "./schema";
import { BUILTIN_THEMES, createBlankTheme, duplicateTheme } from "./themes";
import { isCssLength, isFontFamily, isFontStack, isFontWeight, isLangTag, sanitizeTheme } from "./frontmatter";
import { readFontMetadata } from "./font-meta";
import { customCssProblem } from "./css-guard";
import { FontFileSuggest, FontFolderModal, fontFilesIn, readFontFiles } from "./font-picker";

/** A theme value the editor can write: every registry field, and the name. */
type EditorKey = ThemeKey | "name";

/** What an input becomes once stored, or why it is not stored. */
type Parsed = { value: unknown } | { error: string };

/**
 * One place for what the editor accepts: `validate` refuses what this
 * refuses, `setControlValue` stores what it returns. A refused value is not
 * stored: it would be reset to its default at the next load.
 */
export function parseFieldInput(key: EditorKey, raw: unknown): Parsed {
  if (key === "name") return { value: raw };
  const def = fieldDef(key);
  const text = typeof raw === "string" ? raw : "";
  switch (def.kind) {
    case "text":
      return { value: !def.ui.textarea && def.ui.trim ? text.trim() : text };
    case "length":
      return isCssLength(text) ? { value: text.trim() } : { error: "Not saved: not a CSS length, such as 20mm or 1.2em." };
    case "font":
      return isFontStack(text) ? { value: text.trim() } : { error: "Not saved: not a list of font names, such as Inter, sans-serif." };
    case "lang":
      return isLangTag(text) ? { value: text.trim() } : { error: "Not saved: not a language tag, such as en or fr-FR." };
    case "css": {
      const problem = customCssProblem(text);
      return problem ? { error: `Not saved: ${problem}.` } : { value: text };
    }
    case "keyList":
      return { value: text.split(",").map((s) => s.trim()).filter(Boolean) };
    default:
      return { value: raw };
  }
}

/** The theme a control key belongs to, and the field: `${theme.id}:${field}`. */
function splitKey(key: string): { id: string; field: EditorKey } {
  const at = key.lastIndexOf(":");
  return { id: key.slice(0, at), field: key.slice(at + 1) as EditorKey };
}

/**
 * The name of each theme's page, unique. Obsidian 1.13 identifies a page by its
 * name (an explicit `id` came with 1.14): of two themes named alike, the second
 * page opened and edited the first theme (checked in 1.15.1). A page without a
 * name is not shown at all. The themes keep their own names.
 */
export function pageNames(themes: readonly PdfTheme[]): string[] {
  const taken = new Set<string>();
  return themes.map((theme) => {
    const base = theme.name.trim() || "Untitled theme";
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} (${n})`;
    taken.add(name);
    return name;
  });
}

function themeSummary(theme: PdfTheme): string {
  return `${theme.primaryColor} / ${theme.accentColor}` +
    (theme.showCover ? " · cover" : "") +
    (theme.showLegal ? " · legal notice" : "");
}

/**
 * The settings tab, declarative (Obsidian 1.13): built-in themes, then one
 * page per custom theme, its fields generated from the registry (schema.ts).
 *
 * Never `update()` while a theme page is open. Obsidian finds the open page
 * again by its name: a renamed theme left an empty page (checked in 1.15). A
 * change made on a page only marks the list stale; the page's first row
 * refreshes it when the page is left (its cleanup runs then).
 */
export class ThemedPdfSettingTab extends PluginSettingTab {
  plugin: RhinoPdfExport;
  private listStale = false;

  constructor(app: App, plugin: RhinoPdfExport) {
    super(app, plugin);
    this.plugin = plugin;
  }

  private save(): void {
    void this.plugin.saveSettings();
  }

  private customTheme(id: string): PdfTheme | undefined {
    return this.plugin.settings.themes.find((t) => t.id === id);
  }

  // --- Values ---------------------------------------------------------------

  getControlValue(key: string): unknown {
    const { id, field } = splitKey(key);
    const theme = this.customTheme(id);
    if (!theme) return undefined;
    const value = (theme as unknown as Record<string, unknown>)[field];
    return Array.isArray(value) ? value.join(", ") : value;
  }

  setControlValue(key: string, value: unknown): void {
    const { id, field } = splitKey(key);
    const theme = this.customTheme(id);
    if (!theme) return;
    const parsed = parseFieldInput(field, value);
    if ("error" in parsed) return;
    (theme as unknown as Record<string, unknown>)[field] = parsed.value;
    this.listStale = true;
    this.save();
  }

  // --- Definitions ----------------------------------------------------------

  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        type: "group",
        heading: "Built-in themes",
        items: BUILTIN_THEMES.map((theme) => ({
          name: theme.name,
          desc: themeSummary(theme),
          render: (setting: Setting) => {
            this.renderSwatches(setting, theme);
            this.addExportButton(setting, theme);
            // Available on built-ins too: starting from one used to mean retyping it.
            setting.addButton((btn) => {
              btn.setIcon("copy").setTooltip("Duplicate").onClick(async () => {
                const copy = duplicateTheme(theme);
                this.plugin.settings.themes.push(copy);
                await this.plugin.saveSettings();
                new Notice(`Theme duplicated as "${copy.name}".`);
                this.update();
              });
            });
          },
        })),
      },
      {
        type: "list",
        heading: "Custom themes",
        emptyState: "No custom themes yet. Duplicate a built-in theme to start from it.",
        addItem: {
          name: "New theme",
          action: () => {
            this.plugin.settings.themes.push(createBlankTheme());
            void this.plugin.saveSettings().then(() => this.update());
          },
        },
        // No onDelete: on a page entry it shows no button, but Delete and
        // Backspace remove the focused theme, without confirmation or undo.
        items: pageNames(this.plugin.settings.themes).map((name, i) => this.themePage(this.plugin.settings.themes[i], name)),
      },
      {
        type: "group",
        items: [
          {
            name: "Import a theme",
            desc: "A JSON file exported from this plugin. Every value is checked; an invalid one takes its default.",
            action: () => this.importThemeFromJson(),
          },
        ],
      },
    ];
  }

  private renderSwatches(setting: Setting, theme: PdfTheme): void {
    const preview = setting.nameEl.createSpan({ cls: "theme-colors-preview" });
    for (const color of [theme.primaryColor, theme.accentColor]) {
      preview.createSpan({ cls: "rhino-color-swatch" }).setCssStyles({ backgroundColor: color });
    }
    setting.nameEl.prepend(preview);
  }

  private addExportButton(setting: Setting, theme: PdfTheme): void {
    setting.addButton((btn) => {
      btn.setIcon("download").setTooltip("Export as JSON").onClick(() => {
        this.exportThemeToJson(theme);
      });
    });
  }

  // --- Theme page -----------------------------------------------------------
  // Groups follow the order things appear in the document.

  private themePage(theme: PdfTheme, name: string): SettingDefinitionPage {
    const exists = () => this.customTheme(theme.id) !== undefined;
    const [first, ...rest] = EDITOR_GROUPS;
    return {
      type: "page",
      name,
      desc: themeSummary(theme),
      items: [
        {
          type: "group",
          items: [
            {
              name: "Theme",
              desc: "Export it to share it, duplicate it to try changes on a copy.",
              searchable: false,
              render: (setting: Setting) => this.renderThemeActions(setting, theme),
            },
            { name: "Theme name", visible: exists, control: { type: "text", key: `${theme.id}:name` } },
            ...this.groupItems(theme, first, exists),
          ],
        },
        ...rest.map((group) => ({
          type: "group" as const,
          heading: group.heading ?? undefined,
          cls: group.fields.includes("customCss") ? "rhino-editor rhino-css-group" : "rhino-editor",
          visible: exists,
          items: this.groupItems(theme, group, exists),
        })),
      ],
    };
  }

  /** Export, duplicate, delete. Its cleanup refreshes the list once the page is left. */
  private renderThemeActions(setting: Setting, theme: PdfTheme): () => void {
    this.addExportButton(setting, theme);
    setting.addButton((btn) => {
      btn.setIcon("copy").setTooltip("Duplicate").onClick(async () => {
        const copy = duplicateTheme(theme);
        this.plugin.settings.themes.push(copy);
        await this.plugin.saveSettings();
        this.listStale = true;
        new Notice(`Theme duplicated as "${copy.name}". It is in the list of custom themes.`);
      });
    });
    setting.addButton((btn) => {
      btn.setIcon("trash").setTooltip("Delete").setDestructive().onClick(async () => {
        this.plugin.settings.themes = this.plugin.settings.themes.filter((t) => t.id !== theme.id);
        await this.plugin.saveSettings();
        this.listStale = true;
        setting.setDesc(`Deleted. "Duplicate" brings it back as a copy.`);
        this.refreshDomState();
      });
    });
    return () => {
      if (!this.listStale) return;
      this.listStale = false;
      // After the page is gone: the list is what update() redraws.
      window.setTimeout(() => this.update(), 0);
    };
  }

  private groupItems(
    theme: PdfTheme,
    group: (typeof EDITOR_GROUPS)[number],
    visible: () => boolean
  ): SettingGroupItem[] {
    const items: SettingGroupItem[] = [];
    // A group has no description of its own: a row without a control carries
    // it. Not a row without a name: Obsidian leaves that one out.
    const desc = group.desc;
    if (desc) {
      items.push({
        name: desc,
        searchable: false,
        visible,
        render: (setting: Setting) => {
          setting.setName("").setDesc(desc);
        },
      });
    }
    for (const key of group.fields) items.push(this.fieldItem(theme, key, visible));
    return items;
  }

  /** One theme field, with the control its kind calls for. */
  private fieldItem(theme: PdfTheme, key: ThemeKey, visible: () => boolean): SettingGroupItem {
    const def = fieldDef(key);
    const { label, desc, placeholder } = def.ui;
    const base = { name: label, desc, visible };
    const k = `${theme.id}:${key}`;
    const validate = (v: string) => {
      const parsed = parseFieldInput(key, v);
      return "error" in parsed ? parsed.error : undefined;
    };

    let control: SettingControl;
    switch (def.kind) {
      case "margins":
        return { ...base, render: (setting: Setting) => this.renderMargins(setting, theme) };
      case "fonts":
        return { ...base, desc: FONTS_DESC, render: (setting: Setting) => this.renderCustomFonts(setting, theme) };
      case "text":
        control = def.ui.textarea ? { type: "textarea", key: k, rows: 6 } : { type: "text", key: k, placeholder };
        break;
      case "color":
        control = { type: "color", key: k };
        break;
      case "length":
        control = { type: "text", key: k, placeholder: "CSS length", validate };
        break;
      case "font":
      case "lang":
        control = { type: "text", key: k, placeholder, validate };
        break;
      case "css":
        control = { type: "textarea", key: k, rows: 12, validate };
        break;
      case "boolean":
        control = { type: "toggle", key: k };
        break;
      case "number":
        control = { type: "slider", key: k, ...(def.ui.slider ?? { min: def.min, max: def.max, step: 1 }) };
        break;
      case "enum": {
        const choices = def.ui.options ?? def.values.map((v) => [v, v] as const);
        control = { type: "dropdown", key: k, options: Object.fromEntries(choices) };
        break;
      }
      case "keyList":
        control = { type: "text", key: k, placeholder };
        break;
    }
    return { ...base, control };
  }

  /**
   * One input per side: a single comma-separated field silently discarded
   * anything that did not split into exactly four parts.
   */
  private renderMargins(setting: Setting, theme: PdfTheme): void {
    setting.setClass("rhino-margins-row");
    for (const side of MARGIN_SIDES) {
      setting.addText((t) => {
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
   * The rows live in the setting itself and redraw themselves: a change of the
   * definitions would mean update(), which a page cannot call (see the class).
   */
  private renderCustomFonts(setting: Setting, theme: PdfTheme): void {
    setting.setClass("rhino-fonts-setting");
    const list = setting.settingEl.createDiv({ cls: "rhino-font-list" });
    const redraw = () => {
      list.empty();
      theme.customFonts.forEach((font, index) => this.renderFontRow(list, theme, font, index, redraw));
    };
    setting
      .addButton((btn) => {
        btn.setButtonText("Add font file").onClick(async () => {
          theme.customFonts.push({ family: "", path: "", weight: "400", style: "normal" });
          await this.plugin.saveSettings();
          redraw();
        });
      })
      .addButton((btn) => {
        btn.setButtonText("Import from folder").onClick(() => {
          new FontFolderModal(this.app, (folder) => {
            void this.importFontsFromFolder(folder, theme).then(redraw);
          }).open();
        });
      });
    redraw();
  }

  private renderFontRow(c: HTMLElement, theme: PdfTheme, font: CustomFont, index: number, redraw: () => void): void {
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
        redraw();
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
            this.update();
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

const FONTS_DESC =
  "Embed font files stored in your vault (woff2, woff, ttf, otf), so exports look the " +
  "same everywhere and work offline. Pick a file and its family, weight and style are " +
  "read from it. Add one row per weight: without a real bold file, the renderer fakes " +
  "one. Then use the family name in the font fields above.";
