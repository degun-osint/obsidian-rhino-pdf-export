import { App, FuzzySuggestModal, Plugin, TFile, TFolder, Notice, FileSystemAdapter, type WorkspaceLeaf } from "obsidian";
import type { PdfTheme, PluginSettings } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { ThemedPdfSettingTab } from "./settings";
import { BatchExportModal } from "./batch";
import { BUILTIN_THEMES, createBlankTheme, duplicateTheme } from "./themes";
import { THEME_EDITOR_VIEW, ThemeEditorView } from "./editor-view";
import { readDocConfig, resolveBaseTheme, resolveCoverInfoKeys, resolveTheme, sanitizeTheme } from "./frontmatter";
import { migrateTheme, storedTheme } from "./schema";
import { removeSessionDir } from "./session";
import { AssetCache, exportNoteToPdf, getVaultBasePath, openExported, pdfFileName } from "./export";
import { isCancelled, progressLabel } from "./layout";
import * as path from "path";

export default class RhinoPdfExport extends Plugin {
  settings: PluginSettings = DEFAULT_SETTINGS;
  private settingTab: ThemedPdfSettingTab | null = null;
  /** Told after each save: an export tab follows its theme (editor-view.ts). */
  private savedListeners = new Set<() => void>();

  /** Call `listener` after each save of the settings; returns how to stop. */
  onSettingsSaved(listener: () => void): () => void {
    this.savedListeners.add(listener);
    return () => this.savedListeners.delete(listener);
  }

  onunload() {
    removeSessionDir();
  }

  async onload() {
    await this.loadSettings();

    this.registerView(THEME_EDITOR_VIEW, (leaf) => new ThemeEditorView(leaf, this));
    this.addCommand({
      id: "edit-theme",
      name: "Edit a theme",
      callback: () => {
        new ThemePickModal(this.app, [...this.settings.themes, ...BUILTIN_THEMES], (theme) => void this.editTheme(theme)).open();
      },
    });

    this.addCommand({
      id: "export-themed-pdf",
      name: "Export note as PDF",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md") return false;
        if (!checking) void this.exportNote(file);
        return true;
      },
    });

    this.addCommand({
      id: "export-themed-pdf-quick",
      name: "Export note as PDF with last settings",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md") return false;
        if (!checking) void this.quickExport(file);
        return true;
      },
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (file instanceof TFile && file.extension === "md") {
          menu.addItem((item) => {
            item
              .setTitle("Export note as PDF")
              .setIcon("file-down")
              .onClick(() => void this.exportNote(file));
          });
        }
        if (file instanceof TFolder) {
          menu.addItem((item) => {
            item
              .setTitle("Export folder as PDF")
              .setIcon("folder-down")
              .onClick(() => {
                new BatchExportModal(
                  this.app,
                  file,
                  this.settings,
                  () => this.saveSettings()
                ).open();
              });
          });
        }
      })
    );

    this.settingTab = new ThemedPdfSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
  }

  /**
   * Open the theme editor on `theme`. A built-in theme is not edited: it is
   * duplicated first, and the copy opened.
   */
  async editTheme(theme: PdfTheme): Promise<void> {
    let target = this.settings.themes.find((t) => t.id === theme.id);
    if (!target) {
      target = duplicateTheme(theme);
      this.settings.themes.push(target);
      await this.saveThemes();
      new Notice(`Built-in themes are not edited: "${target.name}" is a copy to edit.`);
    }
    // Not an export tab that happens to use this theme.
    const open = this.editorLeaf((s) => s.themeId === target.id && !s.notePath);
    const leaf = open ?? this.app.workspace.getLeaf("tab");
    if (!open) await leaf.setViewState({ type: THEME_EDITOR_VIEW, active: true, state: { themeId: target.id } });
    await this.app.workspace.revealLeaf(leaf);
  }

  /** Export a note: the theme editor, on the note, with its export buttons. */
  async exportNote(file: TFile): Promise<void> {
    const open = this.editorLeaf((s) => s.notePath === file.path);
    const leaf = open ?? this.app.workspace.getLeaf("tab");
    if (!open) await leaf.setViewState({ type: THEME_EDITOR_VIEW, active: true, state: { notePath: file.path } });
    await this.app.workspace.revealLeaf(leaf);
  }

  private editorLeaf(match: (state: { themeId?: unknown; notePath?: unknown }) => boolean): WorkspaceLeaf | undefined {
    return this.app.workspace.getLeavesOfType(THEME_EDITOR_VIEW).find((l) => match(l.view.getState()));
  }

  /**
   * Export without opening the modal: the theme pinned by the note's
   * `rhino-pdf.theme`, else the last one used. Writes next to the note, or to
   * the last folder an export was sent to, overwriting any file of that name.
   */
  private async quickExport(file: TFile) {
    const allThemes: PdfTheme[] = [...BUILTIN_THEMES, ...this.settings.themes];
    const docConfig = readDocConfig(this.app, file);
    const fallback =
      allThemes.find((t) => t.id === this.settings.lastUsedThemeId) || allThemes[0];
    const base = resolveBaseTheme(allThemes, docConfig, fallback);

    const outputDir =
      this.settings.lastOutputDir ||
      path.join(getVaultBasePath(this.app), file.parent?.path ?? "");
    const outputPath = path.join(outputDir, await pdfFileName(this.app, file, docConfig, this.settings.fileNameTemplate));

    const run = new AbortController();
    const label = `Exporting ${file.basename}…`;
    let textEl: HTMLElement | null = null;
    const notice = new Notice(
      createFragment((f) => {
        textEl = f.createDiv({ text: label });
        const btn = f.createEl("button", { text: "Cancel", cls: "rhino-notice-cancel" });
        btn.addEventListener("click", (e) => {
          // A click on the notice itself dismisses it; the export would go on.
          e.stopPropagation();
          run.abort();
        });
      }),
      0
    );
    try {
      const theme = resolveTheme(base, docConfig);
      await exportNoteToPdf({
        app: this.app,
        file,
        theme,
        coverInfoKeys: resolveCoverInfoKeys(base, docConfig),
        outputPath,
        assets: await new AssetCache(this.app).get(theme),
        signal: run.signal,
        onProgress: (p) => textEl?.setText(`${label} ${progressLabel(p)}`),
      });
      new Notice(`PDF exported → ${outputPath}`);
      if (this.settings.openAfterExport) await openExported(outputPath);
    } catch (err: unknown) {
      if (isCancelled(err)) new Notice("Export cancelled, no file written.");
      else new Notice(`Export error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      notice.hide();
    }
  }

  private get themesFilePath(): string {
    return `${this.app.vault.configDir}/rhino-pdf-themes.json`;
  }

  getVaultBasePath(): string {
    const adapter = this.app.vault.adapter;
    if (adapter instanceof FileSystemAdapter) {
      return adapter.getBasePath();
    }
    return "";
  }

  async loadSettings() {
    const saved = (await this.loadData()) as Partial<PluginSettings> | undefined;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved ?? {});
    if (!Array.isArray(this.settings.themes)) this.settings.themes = [];
    if (typeof this.settings.fileNameTemplate !== "string") this.settings.fileNameTemplate = DEFAULT_SETTINGS.fileNameTemplate;
    if (typeof this.settings.openAfterExport !== "boolean") this.settings.openAfterExport = DEFAULT_SETTINGS.openAfterExport;

    // Load custom themes from separate file (survives plugin updates).
    // An existing file is authoritative even when empty: "[]" means the user
    // deleted every theme, and migrating again would bring old ones back.
    const themes = await this.loadThemesFile();
    if (themes !== null) {
      this.settings.themes = themes;
    } else if (this.settings.themes.length > 0) {
      // Migrate: themes were in data.json, move them to separate file
      await this.saveThemesFile(this.settings.themes);
    } else {
      // Try migrating from old plugin ID
      await this.migrateFromOldPlugin();
    }

    // Validate each custom theme. The file is hand-editable and themes get
    // shared, so nothing in it is trusted: an invalid value falls back to its
    // default. Missing fields (added in a later version) get theirs too.
    // Older formats are migrated first (schema.ts).
    const newer: string[] = [];
    this.settings.themes = this.settings.themes.map((t) => {
      const migrated = migrateTheme(t);
      const { theme, reset } = sanitizeTheme(migrated.theme, createBlankTheme());
      if (migrated.newer) newer.push(theme.name);
      if (reset.length > 0) {
        console.warn(`[Rhino PDF] Theme "${theme.name}": invalid values reset to default:`, reset);
      }
      return theme;
    });
    if (newer.length > 0) {
      new Notice(
        `Rhino PDF: ${newer.length} theme(s) were saved by a newer version of the plugin (${newer.join(", ")}). ` +
          `Settings this version does not know are ignored, and lost the next time the plugin saves (an export or a theme edit). Update the plugin.`,
        0
      );
    }
  }

  /**
   * The themes file, or null when there is none yet (migration may run).
   *
   * An unreadable file is copied aside before anything else happens: the next
   * save rewrites the file, and a hand-edit with one stray comma must not cost
   * the user every theme in it.
   */
  private async loadThemesFile(): Promise<PdfTheme[] | null> {
    const adapter = this.app.vault.adapter;
    const filePath = this.themesFilePath;
    let raw: string;
    try {
      if (!(await adapter.exists(filePath))) return null;
      raw = await adapter.read(filePath);
    } catch (err: unknown) {
      console.error("[Rhino PDF] Failed to read themes file:", err);
      return [];
    }
    try {
      const data = JSON.parse(raw) as unknown;
      if (Array.isArray(data)) return data as PdfTheme[];
      throw new Error("not a JSON array");
    } catch (err: unknown) {
      // One fixed name, written once: until something saves, every launch
      // lands here again, and must not pile up copies or overwrite the first.
      const backup = `${filePath}.broken`;
      try {
        if (!(await adapter.exists(backup))) await adapter.write(backup, raw);
        new Notice(
          `Rhino PDF: the themes file is not valid JSON. It was copied to ${backup}; ` +
            `custom themes are off until you fix that copy and rename it back.`,
          0
        );
      } catch (writeErr: unknown) {
        console.error("[Rhino PDF] Failed to back up themes file:", writeErr);
      }
      console.error("[Rhino PDF] Invalid themes file:", err);
      return [];
    }
  }

  private async saveThemesFile(themes: PdfTheme[]): Promise<void> {
    try {
      const adapter = this.app.vault.adapter;
      await adapter.write(this.themesFilePath, JSON.stringify(themes.map(storedTheme), null, 2));
    } catch (err: unknown) {
      console.error("[Rhino PDF] Failed to save themes file:", err);
    }
  }

  private async migrateFromOldPlugin() {
    const OLD_PLUGIN_IDS = ["themed-pdf-export"];
    for (const oldId of OLD_PLUGIN_IDS) {
      try {
        const adapter = this.app.vault.adapter;
        const oldDataPath = `${this.app.vault.configDir}/plugins/${oldId}/data.json`;
        if (await adapter.exists(oldDataPath)) {
          const raw = await adapter.read(oldDataPath);
          const oldData = JSON.parse(raw) as Record<string, unknown>;
          const oldThemes = oldData.themes as PdfTheme[] | undefined;
          if (oldThemes && oldThemes.length > 0) {
            this.settings.themes = oldThemes;
            if (oldData.lastUsedThemeId) {
              this.settings.lastUsedThemeId = oldData.lastUsedThemeId as string;
            }
            await this.saveThemesFile(oldThemes);
            await this.saveData(this.settings);
            new Notice(`Rhino PDF: migrated ${oldThemes.length} theme(s) from previous plugin version.`);
            break;
          }
        }
      } catch (err: unknown) {
        console.error(`[Rhino PDF] Migration error for plugin "${oldId}":`, err);
      }
    }
  }

  /**
   * Save after a change to the themes made outside the settings tab (theme
   * editor, export modal). The tab draws its list from definitions it keeps:
   * opening the settings does not ask for them again, so a theme added or
   * renamed elsewhere was missing until the plugin reloaded. The tab waits
   * for an open theme page to be left before it redraws (settings.ts).
   */
  async saveThemes(): Promise<void> {
    await this.saveSettings();
    this.settingTab?.themesChanged();
  }

  async saveSettings() {
    // Themes live in their own file; data.json keeps only the light preferences.
    await this.saveThemesFile(this.settings.themes);
    await this.saveData({
      lastUsedThemeId: this.settings.lastUsedThemeId,
      lastOutputDir: this.settings.lastOutputDir,
      fileNameTemplate: this.settings.fileNameTemplate,
      openAfterExport: this.settings.openAfterExport,
    });
    for (const listener of this.savedListeners) listener();
  }
}

/** Pick a theme to edit: custom themes first, then the built-ins. */
class ThemePickModal extends FuzzySuggestModal<PdfTheme> {
  constructor(app: App, private themes: PdfTheme[], private onPick: (theme: PdfTheme) => void) {
    super(app);
    this.setPlaceholder("Theme to edit (a built-in one is duplicated first)");
  }

  getItems(): PdfTheme[] {
    return this.themes;
  }

  getItemText(theme: PdfTheme): string {
    return theme.builtin ? `${theme.name} (built-in)` : theme.name;
  }

  onChooseItem(theme: PdfTheme): void {
    this.onPick(theme);
  }
}
