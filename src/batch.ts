import {
  App,
  Modal,
  Setting,
  TFile,
  TFolder,
  Notice,
} from "obsidian";
import type { DocConfig, PdfTheme, PluginSettings } from "./types";
import { BUILTIN_THEMES } from "./themes";
import {
  buildHtml,
  buildMergedHtml,
  makeDocVars,
  makePdfMetadata,
  coverInfoRows,
  type MergedSection,
} from "./render";
import { generatePdf } from "./pdf";
import { readDocConfig, resolveBaseTheme, resolveCoverInfoKeys, resolveTheme } from "./frontmatter";
import {
  AssetCache,
  collectAppendices,
  exportNoteToPdf,
  extractTitle,
  getVaultBasePath,
  openExported,
  pdfFileName,
  renderNoteHtml,
  type AppendixCache,
} from "./export";
import { expandFileName, uniqueFileName } from "./file-name";
import { createDocConfigState, renderDocConfigSection, type DocConfigState } from "./doc-config-ui";
import { BATCH_FIELDS } from "./schema";
import { PreviewController } from "./preview";
import { isCancelled, progressLabel, throwIfCancelled, type ExportProgress } from "./layout";
import { getElectronRemote } from "./remote";
import * as path from "path";

const EMPTY_DOC_CONFIG: DocConfig = { overrides: {}, ignoredKeys: [] };

/** The progress widgets of the modal, and the run's cancel signal. */
interface BatchRun {
  signal: AbortSignal;
  bar: HTMLProgressElement;
  /** "3/12 — note name", then what that note is at. */
  step: (i: number, total: number, name: string) => void;
  detail: (p: ExportProgress) => void;
  text: (t: string) => void;
}

export class BatchExportModal extends Modal {
  private settings: PluginSettings;
  private folder: TFolder;
  private saveSettings: () => Promise<void>;
  private selectedTheme: PdfTheme;
  private state: DocConfigState = createDocConfigState();
  private mergeMode = false;
  private recursive = false;
  private docConfigEl: HTMLElement | null = null;
  private docConfigOpen = false;
  private preview: PreviewController | null = null;
  private assetCache: AssetCache;
  private appendixCache: AppendixCache = new Map();

  constructor(
    app: App,
    folder: TFolder,
    settings: PluginSettings,
    saveSettings: () => Promise<void>
  ) {
    super(app);
    this.folder = folder;
    this.settings = settings;
    this.saveSettings = saveSettings;
    this.assetCache = new AssetCache(app);

    const allThemes = this.allThemes();
    this.selectedTheme =
      allThemes.find((t) => t.id === this.settings.lastUsedThemeId) || allThemes[0];
  }

  private allThemes(): PdfTheme[] {
    return [...BUILTIN_THEMES, ...this.settings.themes];
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("rhino-pdf-export-modal");

    const mdFiles = this.getMdFiles();

    new Setting(contentEl).setName("Batch export").setHeading();

    const descEl = contentEl.createEl("p", {
      text: this.fileCountLabel(mdFiles.length),
      cls: "setting-item-description",
    });

    const allThemes = this.allThemes();

    new Setting(contentEl)
      .setName("Theme")
      .addDropdown((dd) => {
        for (const t of allThemes) dd.addOption(t.id, t.name);
        dd.setValue(this.selectedTheme.id);
        dd.onChange((val) => {
          this.selectedTheme = allThemes.find((t) => t.id === val) || allThemes[0];
          this.renderDocConfig();
          this.preview?.schedule();
        });
      });

    new Setting(contentEl)
      .setName("Merge into single PDF")
      .setDesc("Combine all notes into one PDF instead of one per note")
      .addToggle((toggle) => {
        toggle.setValue(this.mergeMode).onChange((val) => {
          this.mergeMode = val;
        });
      });

    new Setting(contentEl)
      .setName("Include subfolders")
      .setDesc("Recursively include notes from subfolders")
      .addToggle((toggle) => {
        toggle.setValue(this.recursive).onChange((val) => {
          this.recursive = val;
          descEl.textContent = this.fileCountLabel(this.getMdFiles().length);
          this.preview?.schedule();
        });
      });

    this.docConfigEl = contentEl.createDiv();
    this.renderDocConfig();

    const previewContainer = contentEl.createDiv("pdf-preview-container");
    previewContainer.addClass("is-short");

    const progressEl = contentEl.createDiv("batch-progress");
    const progressBar = progressEl.createEl("progress");
    const progressText = progressEl.createDiv("batch-progress-text");

    let cancelRun: AbortController | null = null;
    let cancelBtn: HTMLElement | null = null;

    new Setting(contentEl)
      .addButton((btn) => {
        btn.setButtonText(`Export ${mdFiles.length} notes`).setCta().onClick(async () => {
          const currentFiles = this.getMdFiles();
          if (currentFiles.length === 0) {
            new Notice("No .md files in this folder.");
            return;
          }

          const ctrl = new AbortController();
          cancelRun = ctrl;
          btn.setDisabled(true);
          cancelBtn?.show();
          this.settings.lastUsedThemeId = this.selectedTheme.id;

          let stepLabel = "";
          const run: BatchRun = {
            signal: ctrl.signal,
            bar: progressBar,
            step: (i, total, name) => {
              progressBar.value = i;
              stepLabel = `${i + 1}/${total} — ${name}`;
              progressText.textContent = stepLabel;
            },
            detail: (p) => { progressText.textContent = `${stepLabel} · ${progressLabel(p)}`; },
            text: (t) => { progressText.textContent = t; },
          };

          let done = false;
          try {
            await this.saveSettings();
            done = this.mergeMode
              ? await this.exportMerged(currentFiles, progressEl, run)
              : await this.exportSeparate(currentFiles, progressEl, run);
          } catch (err: unknown) {
            console.error("Rhino PDF: batch export error:", err);
            new Notice(`Export error: ${err instanceof Error ? err.message : String(err)}`, 0);
          } finally {
            cancelRun = null;
            cancelBtn?.hide();
          }
          // Stay open after a cancelled dialog or run, to adjust and retry.
          if (done) this.close();
          else {
            btn.setDisabled(false);
            progressEl.removeClass("is-active");
          }
        });
      })
      .addButton((btn) => {
        btn.setButtonText("Cancel").onClick(() => cancelRun?.abort());
        cancelBtn = btn.buttonEl;
        cancelBtn.hide();
      });

    this.preview = new PreviewController({
      container: previewContainer,
      build: () => this.buildPreview(),
      prefix: "batch-preview",
      placeholder: "Loading preview (1st note)…",
      empty: "No note to preview.",
    });
    void this.preview.refresh();
  }

  onClose() {
    this.preview?.destroy();
    this.preview = null;
    this.contentEl.empty();
  }

  private fileCountLabel(count: number): string {
    return `${count} note${count > 1 ? "s" : ""} in "${this.folder.path || "/"}"`;
  }

  private renderDocConfig() {
    if (!this.docConfigEl) return;
    this.docConfigEl.empty();
    renderDocConfigSection({
      container: this.docConfigEl,
      baseTheme: this.selectedTheme,
      docConfig: EMPTY_DOC_CONFIG,
      state: this.state,
      fields: BATCH_FIELDS,
      open: this.docConfigOpen,
      onToggle: (open) => { this.docConfigOpen = open; },
      onChange: () => this.preview?.schedule(),
    });
  }

  /** Theme used for the shared stylesheet and for notes without frontmatter. */
  private getEffectiveTheme(): PdfTheme {
    return resolveTheme(this.selectedTheme, EMPTY_DOC_CONFIG, this.state.edits);
  }

  /**
   * Resolve one note against the batch overrides. Precedence matches the
   * single-note modal: what you typed in this dialog wins over the note's
   * frontmatter, which wins over the theme.
   */
  private resolveForFile(file: TFile): { theme: PdfTheme; docConfig: DocConfig } {
    const docConfig = readDocConfig(this.app, file);
    const base = resolveBaseTheme(this.allThemes(), docConfig, this.selectedTheme);
    return { theme: resolveTheme(base, docConfig, this.state.edits), docConfig };
  }

  /** The preview document: the first note, rendered again on each change. */
  private async buildPreview(): Promise<string | null> {
    const files = this.getMdFiles();
    if (files.length === 0) return null;

    const firstFile = files[0];
    const { theme, docConfig } = this.resolveForFile(firstFile);
    const mdContent = await this.app.vault.cachedRead(firstFile);
    const title = extractTitle(this.app, firstFile, mdContent);
    const bodyHtml = await renderNoteHtml(this.app, mdContent, firstFile.path, theme);
    const assets = await this.assetCache.get(theme, false);

    const fm = this.app.metadataCache.getFileCache(firstFile)?.frontmatter ?? {};
    const vars = makeDocVars(title, firstFile.basename, fm);
    const coverInfo = coverInfoRows(fm, resolveCoverInfoKeys(theme, docConfig));
    // As each note's own PDF will be (exportNoteToPdf). Not in a merged
    // export: there a link to a note outside the folder prints as text.
    const appendices = theme.internalLinks === "appendix"
      ? (await collectAppendices(this.app, firstFile, bodyHtml, theme, { cache: this.appendixCache })).notes
      : undefined;
    return buildHtml(bodyHtml, title, theme, assets, vars, coverInfo, { path: firstFile.path, appendices });
  }

  /** False when nothing was exported: dialog dismissed or run cancelled. */
  private async exportSeparate(mdFiles: TFile[], progressEl: HTMLElement, run: BatchRun): Promise<boolean> {
    const result = await getElectronRemote().dialog.showOpenDialog({
      defaultPath: this.settings.lastOutputDir || getVaultBasePath(this.app),
      properties: ["openDirectory", "createDirectory"],
      title: "Choose output folder for PDFs",
    });
    if (result.canceled || !result.filePaths.length) return false;
    const outputDir = result.filePaths[0];

    this.settings.lastOutputDir = outputDir;
    await this.saveSettings();

    progressEl.addClass("is-active");
    run.bar.max = mdFiles.length;

    let success = 0;
    let errors = 0;
    // A template such as {date} gives several notes one name: each keeps its file.
    const taken = new Set<string>();

    for (let i = 0; i < mdFiles.length; i++) {
      if (run.signal.aborted) break;
      const file = mdFiles[i];
      run.step(i, mdFiles.length, file.basename);

      try {
        await this.exportFile(file, outputDir, run, taken);
        success++;
      } catch (err: unknown) {
        // The note being exported when Cancel was hit is not an error.
        if (isCancelled(err)) break;
        errors++;
        console.error(`Rhino PDF: export error ${file.path}:`, err);
      }
    }

    const errorPart = errors > 0 ? `, ${errors} error${errors > 1 ? "s" : ""}` : "";
    if (run.signal.aborted) {
      new Notice(`Batch export cancelled: ${success} of ${mdFiles.length} PDFs generated${errorPart}.`, 0);
      return false;
    }
    run.bar.value = mdFiles.length;
    new Notice(`Batch export done: ${success} PDF${success > 1 ? "s" : ""} generated${errorPart}`);
    if (success > 0 && this.settings.openAfterExport) await openExported(outputDir);
    return true;
  }

  /** False when nothing was exported: dialog dismissed or run cancelled. */
  private async exportMerged(mdFiles: TFile[], progressEl: HTMLElement, run: BatchRun): Promise<boolean> {
    const folderName = this.folder.name || "vault";
    const defaultPath = path.join(
      this.settings.lastOutputDir || getVaultBasePath(this.app),
      // No note of its own: {title} and {filename} are the folder's name.
      expandFileName(this.settings.fileNameTemplate, makeDocVars(folderName, folderName, {})) + ".pdf"
    );
    const result = await getElectronRemote().dialog.showSaveDialog({
      defaultPath,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (result.canceled || !result.filePath) return false;

    this.settings.lastOutputDir = path.dirname(result.filePath);
    await this.saveSettings();

    progressEl.addClass("is-active");
    run.bar.max = mdFiles.length;

    const theme = this.getEffectiveTheme();
    const assets = await this.assetCache.get(theme);

    const sections: MergedSection[] = [];
    const failed: string[] = [];

    for (let i = 0; i < mdFiles.length; i++) {
      if (run.signal.aborted) break;
      const file = mdFiles[i];
      run.step(i, mdFiles.length, file.basename);

      try {
        const mdContent = await this.app.vault.cachedRead(file);
        const title = extractTitle(this.app, file, mdContent);
        const bodyHtml = await renderNoteHtml(this.app, mdContent, file.path, theme);

        // A merged PDF has one stylesheet, so only the per-note page breaks,
        // language and hyphenation can vary; colors, fonts and margins come
        // from the batch theme.
        const noteTheme = resolveTheme(theme, readDocConfig(this.app, file));
        sections.push({
          title,
          bodyHtml,
          path: file.path,
          pageBreaks: {
            h1: noteTheme.pageBreakBeforeH1,
            h2: noteTheme.pageBreakBeforeH2,
            h3: noteTheme.pageBreakBeforeH3,
          },
          language: noteTheme.language,
          hyphenation: noteTheme.hyphenation,
        });
      } catch (err: unknown) {
        failed.push(file.basename);
        console.error(`Rhino PDF: render error ${file.path}:`, err);
      }
    }

    if (run.signal.aborted) {
      new Notice("Merged export cancelled, no file written.");
      return false;
    }
    if (sections.length === 0) {
      new Notice(`Merged export cancelled: none of the ${mdFiles.length} notes could be rendered. Details in the developer console.`, 0);
      return false;
    }

    run.bar.value = mdFiles.length;
    run.text("Generating merged PDF…");

    const mergedTitle = folderName;
    const vars = makeDocVars(mergedTitle, folderName, {});
    const html = buildMergedHtml(sections, mergedTitle, theme, assets, vars);
    const meta = theme.includeMetadata ? makePdfMetadata(mergedTitle, {}) : undefined;
    try {
      await generatePdf(html, result.filePath, {
        meta,
        signal: run.signal,
        onProgress: (p) => run.text(`Generating merged PDF… ${progressLabel(p)}`),
      });
    } catch (err: unknown) {
      if (!isCancelled(err)) throw err;
      new Notice("Merged export cancelled, no file written.");
      return false;
    }

    if (failed.length > 0) {
      // A merged PDF missing a note looks complete: say which ones, and keep
      // the notice until it is dismissed.
      new Notice(
        `Merged PDF exported → ${path.basename(result.filePath)} (${sections.length} of ${mdFiles.length} notes). ` +
          `Left out, render failed: ${failed.join(", ")}. Details in the developer console.`,
        0
      );
    } else {
      new Notice(`Merged PDF exported → ${path.basename(result.filePath)} (${sections.length} notes)`);
    }
    if (this.settings.openAfterExport) await openExported(result.filePath);
    return true;
  }

  /**
   * Notes sort by their `rhino-pdf.order` frontmatter key, then alphabetically.
   * Without one they come last, preserving the previous behaviour.
   */
  private getMdFiles(): TFile[] {
    const files: TFile[] = [];
    const collect = (folder: TFolder) => {
      for (const child of folder.children) {
        if (child instanceof TFile && child.extension === "md") {
          files.push(child);
        } else if (this.recursive && child instanceof TFolder) {
          collect(child);
        }
      }
    };
    collect(this.folder);

    const orders = new Map<string, number>();
    for (const f of files) {
      orders.set(f.path, readDocConfig(this.app, f).order ?? Number.POSITIVE_INFINITY);
    }

    return files.sort((a, b) => {
      const oa = orders.get(a.path)!;
      const ob = orders.get(b.path)!;
      if (oa !== ob) return oa < ob ? -1 : 1;
      return a.basename.localeCompare(b.basename);
    });
  }

  /** The note's folder relative to the exported one ("." at its top level). */
  private relativeDir(file: TFile): string {
    const root = this.folder.isRoot() ? "" : `${this.folder.path}/`;
    const rel = file.path.startsWith(root) ? file.path.slice(root.length) : file.name;
    return path.dirname(rel);
  }

  private async exportFile(file: TFile, outputDir: string, run: BatchRun, taken: Set<string>) {
    throwIfCancelled(run.signal);
    const { theme, docConfig } = this.resolveForFile(file);
    const name = await pdfFileName(this.app, file, docConfig, this.settings.fileNameTemplate);
    await exportNoteToPdf({
      app: this.app,
      file,
      theme,
      coverInfoKeys: resolveCoverInfoKeys(theme, docConfig),
      // Mirror the folder tree: in a recursive export, two notes with the same
      // name in different subfolders would otherwise overwrite each other.
      outputPath: path.join(outputDir, uniqueFileName(path.join(this.relativeDir(file), name), taken)),
      // Cached per logo+font configuration, so a folder of notes sharing a
      // theme reads each font file once and warns at most once.
      assets: await this.assetCache.get(theme),
      signal: run.signal,
      onProgress: run.detail,
      appendixCache: this.appendixCache,
    });
  }
}
