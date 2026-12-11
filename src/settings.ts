import {
  App,
  Notice,
  TFile,
  normalizePath,
  PluginSettingTab,
  Setting,
  type SettingControl,
  type SettingDefinitionItem,
  type SettingDefinitionPage,
  type SettingGroupItem,
} from "obsidian";
import type RhinoPdfExport from "./main";
import type { PdfTheme } from "./types";
import { EDITOR_GROUPS, fieldDef, MARGIN_SIDES, migrateTheme, type ThemeKey } from "./schema";
import { BUILTIN_THEMES, createBlankTheme, duplicateTheme } from "./themes";
import { isCssLength, isFontStack, isLangTag, sanitizeTheme } from "./frontmatter";
import { customCssProblem } from "./css-guard";
import { renderFontSetting } from "./font-rows";
import { confirm } from "./confirm";
import { PaletteModal } from "./palette-ui";
import { DEFAULT_FILE_NAME, FILE_NAME_VARIABLES, hasFolder } from "./file-name";
import { packTheme, planImport, unpackFiles, type ReadFile } from "./theme-package";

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
/** Keys of the plugin's own settings, apart from the themes' `id:field`. */
const GENERAL = "rhino-general:";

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

/**
 * The settings window, as far as opening one of the tab's pages goes. Not in
 * the 1.13 typings: `openPagePath(tabId, names)` is what the settings search
 * uses to open a result's page (checked in 1.15.1). Without it, the theme
 * pages are listed where the user can click them.
 */
type SettingsWindow = { openPagePath?: (tabId: string, path: string[]) => unknown; close?: () => void };

function settingsWindow(app: App): SettingsWindow | undefined {
  return (app as unknown as { setting?: SettingsWindow }).setting;
}

function canOpenPages(app: App): boolean {
  return typeof settingsWindow(app)?.openPagePath === "function";
}

function openSettingsPage(app: App, tabId: string, page: string): void {
  settingsWindow(app)?.openPagePath?.(tabId, [page]);
}

function themeSummary(theme: PdfTheme): string {
  return `${theme.primaryColor} / ${theme.accentColor}` +
    (theme.showCover ? " · cover" : "") +
    (theme.showLegal ? " · legal notice" : "");
}

/**
 * The settings tab, declarative (Obsidian 1.13): built-in themes, custom
 * themes, each opened in the theme editor (editor-view.ts), and under "Edit
 * themes by hand" one page per custom theme, its fields generated from the
 * registry (schema.ts), quicker for a small change.
 *
 * Never `update()` while a theme page is open. Obsidian finds the open page
 * again by its name: a renamed theme left an empty page (checked in 1.15). A
 * change made on a page only marks the list stale; the page's first row
 * refreshes it when the page is left (its cleanup runs then).
 */
export class ThemedPdfSettingTab extends PluginSettingTab {
  plugin: RhinoPdfExport;
  private listStale = false;
  /**
   * The first row of each theme page drawn. A page is on screen while its row
   * is in the document: a count kept by render and cleanup would stick if a
   * cleanup were missed (not guaranteed when a window closes).
   */
  private pageRows = new Set<HTMLElement>();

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
    if (key === `${GENERAL}fileNameTemplate`) return this.plugin.settings.fileNameTemplate;
    if (key === `${GENERAL}openAfterExport`) return this.plugin.settings.openAfterExport;
    const { id, field } = splitKey(key);
    const theme = this.customTheme(id);
    if (!theme) return undefined;
    const value = (theme as unknown as Record<string, unknown>)[field];
    return Array.isArray(value) ? value.join(", ") : value;
  }

  setControlValue(key: string, value: unknown): void {
    if (key === `${GENERAL}fileNameTemplate`) {
      if (typeof value !== "string" || hasFolder(value)) return;
      this.plugin.settings.fileNameTemplate = value.trim() || DEFAULT_FILE_NAME;
      this.save();
      return;
    }
    if (key === `${GENERAL}openAfterExport`) {
      this.plugin.settings.openAfterExport = value === true;
      this.save();
      return;
    }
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
        heading: "Exported files",
        items: [
          {
            name: "File name",
            desc: `Name of the PDF, without .pdf. Variables: ${FILE_NAME_VARIABLES}; {date} is 2026-12-31, {time} 14-05. ` +
              "A note can set its own with fileName in its rhino-pdf block.",
            control: {
              type: "text",
              key: `${GENERAL}fileNameTemplate`,
              placeholder: DEFAULT_FILE_NAME,
              validate: (v: string) => (hasFolder(v) ? "One file name: no / or \\." : undefined),
            },
          },
          {
            name: "Open after export",
            desc: "Open the PDF in the system's viewer once it is written; after a batch of separate PDFs, their folder.",
            control: { type: "toggle", key: `${GENERAL}openAfterExport` },
          },
        ],
      },
      {
        type: "group",
        heading: "Built-in themes",
        items: BUILTIN_THEMES.map((theme) => ({
          name: theme.name,
          desc: themeSummary(theme),
          render: (setting: Setting) => {
            this.renderSwatches(setting, theme);
            setting.addButton((btn) => {
              // editTheme() makes the copy: built-in themes are not edited.
              btn.setButtonText("Customize").setTooltip("Edit a copy in the theme editor").onClick(() => this.openEditor(theme));
            });
            this.addExportButton(setting, theme);
            setting.addButton((btn) => {
              btn.setIcon("copy").setTooltip("Duplicate").onClick(() => this.duplicate(theme));
            });
          },
        })),
      },
      {
        type: "list",
        heading: "Custom themes",
        emptyState: "No custom themes yet. Customize a built-in theme, or start from the defaults with +.",
        addItem: {
          name: "New theme",
          action: () => {
            const theme = createBlankTheme();
            this.plugin.settings.themes.push(theme);
            void this.plugin.saveSettings().then(() => {
              // On the root, no page open: the list can be redrawn.
              this.update();
              this.openEditor(theme);
            });
          },
        },
        // No onDelete: Delete and Backspace would remove the focused theme
        // without confirmation. The row's own button asks first.
        // Unique names, as for the pages: Obsidian keys a row by its name,
        // and two "New theme" rows collide ("duplicate setting key").
        items: pageNames(this.plugin.settings.themes).map((name, i) => {
          const theme = this.plugin.settings.themes[i];
          return { name, desc: themeSummary(theme), render: (setting: Setting) => this.renderCustomRow(setting, theme, name) };
        }),
      },
      {
        // The theme pages, opened by each row's Edit button and by the
        // settings search. Their entries would list the themes a second time:
        // hidden, as long as the button can open a page.
        type: "group",
        heading: canOpenPages(this.app) ? undefined : "Edit by hand",
        cls: canOpenPages(this.app) ? "rhino-theme-pages" : undefined,
        items: pageNames(this.plugin.settings.themes).map((name, i) => this.themePage(this.plugin.settings.themes[i], name)),
      },
      {
        type: "group",
        items: [
          {
            name: "Import a theme",
            desc: "A JSON file exported from this plugin. Every value is checked; an invalid one takes its default. " +
              "The logo, cover image and fonts it carries are added to the vault, in Rhino PDF themes.",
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

  /** Close the settings window, so the editor's tab shows, and open it. */
  private openEditor(theme: PdfTheme): void {
    settingsWindow(this.app)?.close?.();
    void this.plugin.editTheme(theme);
  }

  private async duplicate(theme: PdfTheme): Promise<void> {
    const copy = duplicateTheme(theme);
    this.plugin.settings.themes.push(copy);
    await this.plugin.saveSettings();
    new Notice(`Theme duplicated as "${copy.name}".`);
    this.update();
  }

  /** A custom theme in the list: its page, its editor, export, copy, removal. No page is open here. */
  private renderCustomRow(setting: Setting, theme: PdfTheme, page: string): void {
    this.renderSwatches(setting, theme);
    if (canOpenPages(this.app)) {
      setting.addButton((btn) => {
        btn.setButtonText("Edit").setTooltip("Every setting in a form").onClick(() => openSettingsPage(this.app, this.plugin.manifest.id, page));
      });
    }
    setting.addButton((btn) => {
      btn.setButtonText("Visual edit").setCta().setTooltip("Open in the theme editor").onClick(() => this.openEditor(theme));
    });
    this.addExportButton(setting, theme);
    setting.addButton((btn) => {
      btn.setIcon("copy").setTooltip("Duplicate").onClick(() => this.duplicate(theme));
    });
    setting.addButton((btn) => {
      btn.setIcon("trash").setTooltip("Delete").onClick(async () => {
        const name = theme.name.trim() || "Untitled theme";
        if (!(await confirm(this.app, `Delete the theme "${name}"? It cannot be brought back, unless it was exported.`, "Delete"))) return;
        this.plugin.settings.themes = this.plugin.settings.themes.filter((t) => t.id !== theme.id);
        await this.plugin.saveSettings();
        this.update();
      });
    });
  }

  private addExportButton(setting: Setting, theme: PdfTheme): void {
    setting.addButton((btn) => {
      btn.setIcon("download").setTooltip("Export as JSON, with its logo, cover image and fonts").onClick(() => {
        void this.exportThemeToJson(theme);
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
            {
              name: "Generate colors",
              desc: "From a main color or an image such as the logo: the theme's colors, in two harmonies.",
              searchable: false,
              visible: exists,
              render: (setting: Setting) => this.renderPaletteRow(setting, theme, name),
            },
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

  /**
   * Generate colors on a theme page: no Undo here, so a confirmation first.
   * The page's color pickers do not read their value again on their own
   * (refreshDomState() only redoes visible and disabled): the tab is redrawn,
   * which brings the same page back, unless the theme was renamed on this
   * page. Obsidian finds the page by its name, and update() would then leave
   * an empty page: the pickers show the new colors once the page is opened
   * again.
   */
  private renderPaletteRow(setting: Setting, theme: PdfTheme, page: string): void {
    setting.addButton((btn) => btn.setButtonText("Generate…").onClick(() => {
      new PaletteModal(this.app, theme, async (colors) => {
        if (!(await confirm(this.app, `Replace the colors of "${theme.name}" with this palette? The settings have no undo: the theme editor ("Edit visually") does.`, "Replace"))) {
          return false;
        }
        Object.assign(theme, colors);
        await this.plugin.saveSettings();
        const index = this.plugin.settings.themes.indexOf(theme);
        if (index >= 0 && pageNames(this.plugin.settings.themes)[index] === page) {
          this.listStale = false;
          this.update();
        } else {
          this.listStale = true;
          new Notice("Colors saved. Leave this page and open it again to see them.");
        }
        return true;
      }).open();
    }));
  }

  /**
   * The themes changed outside the tab (theme editor, export window). Redrawn
   * now, unless a theme page is on screen: then once it is left.
   */
  themesChanged(): void {
    for (const el of this.pageRows) if (!el.isConnected) this.pageRows.delete(el);
    if (this.pageRows.size > 0) this.listStale = true;
    else this.update();
  }

  /** Export, duplicate, delete. Its cleanup refreshes the list once the page is left. */
  private renderThemeActions(setting: Setting, theme: PdfTheme): () => void {
    this.pageRows.add(setting.settingEl);
    setting.addButton((btn) => {
      btn.setButtonText("Edit visually").setCta().onClick(() => this.openEditor(theme));
    });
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
      this.pageRows.delete(setting.settingEl);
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
        return { ...base, desc: FONTS_DESC, render: (setting: Setting) => renderFontSetting(this.app, setting, theme.customFonts, () => this.plugin.saveSettings()) };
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

  // --- Import / export ------------------------------------------------------

  /** A vault file's bytes, null when there is none (or the path is not a vault file). */
  private readonly readVaultFile: ReadFile = async (path) => {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    return file instanceof TFile ? new Uint8Array(await this.app.vault.readBinary(file)) : null;
  };

  /** The theme and the files it reads, in one JSON file. */
  private async exportThemeToJson(theme: PdfTheme): Promise<void> {
    const { data, files, missing } = await packTheme(theme, this.readVaultFile);
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = createEl("a");
    a.href = url;
    a.download = `${theme.name.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (missing.length > 0) {
      new Notice(`Theme exported without these files, not found in the vault: ${missing.join(", ")}.`, 10000);
    } else if (files > 0) {
      new Notice(`Theme exported with its ${files} file${files > 1 ? "s" : ""}.`);
    }
  }

  private importThemeFromJson() {
    const input = createEl("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then((text) => this.importTheme(text)).catch((err: unknown) => {
        new Notice(`Import error: ${err instanceof Error ? err.message : String(err)}`);
      });
    });
    input.click();
  }

  private async importTheme(text: string): Promise<void> {
    const data = JSON.parse(text) as Record<string, unknown>;
    if (typeof data !== "object" || data === null || !data.name || !data.primaryColor) {
      new Notice("Invalid theme JSON: missing name or primary color.");
      return;
    }

    // A shared theme file is untrusted: every value is validated, and an
    // invalid one falls back to its default rather than failing the whole
    // import. Its files are taken out first: the check drops their key.
    const { files, refused: unreadable } = unpackFiles(data);
    const migrated = migrateTheme(data);
    const { theme: checked, reset } = sanitizeTheme(migrated.theme, createBlankTheme());
    const plan = await planImport(checked, files, this.readVaultFile);
    for (const w of plan.writes) await this.writeVaultFile(w.path, w.bytes);

    const imported = plan.theme;
    imported.id = "custom-" + Date.now();
    delete imported.builtin;
    this.plugin.settings.themes.push(imported);
    await this.plugin.saveSettings();
    this.update();

    const notes: string[] = [`Theme "${imported.name}" imported.`];
    if (reset.length > 0) notes.push(`Invalid values reset to default: ${reset.join(", ")}.`);
    if (plan.writes.length > 0) {
      const folder = plan.writes[0].path.slice(0, plan.writes[0].path.lastIndexOf("/"));
      notes.push(`${plan.writes.length} file${plan.writes.length > 1 ? "s" : ""} added to ${folder}.`);
    }
    if (unreadable.length > 0) notes.push(`Files left out, unreadable or too large: ${unreadable.join(", ")}.`);
    if (plan.refused.length > 0) notes.push(`Files left out, not an image or a font where the theme uses them: ${plan.refused.join(", ")}.`);
    const left = [...unreadable, ...plan.refused];
    if (plan.missing.length > 0) notes.push(`Not in the file nor in this vault: ${plan.missing.join(", ")}.`);
    if (migrated.newer) notes.push("It was exported by a newer version of the plugin: settings this version does not know were ignored.");
    new Notice(notes.join(" "), left.length + plan.missing.length > 0 ? 15000 : 8000);
  }

  /** Create a file, and its folders. The plan never names one that exists. */
  private async writeVaultFile(path: string, bytes: Uint8Array): Promise<void> {
    const { vault } = this.app;
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join("/");
      if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir);
    }
    await vault.createBinary(path, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  }
}

const FONTS_DESC =
  "Embed font files stored in your vault (woff2, woff, ttf, otf), so exports look the " +
  "same everywhere and work offline. Pick a file and its family, weight and style are " +
  "read from it. Add one row per weight: without a real bold file, the renderer fakes " +
  "one. Then use the family name in the font fields above.";
