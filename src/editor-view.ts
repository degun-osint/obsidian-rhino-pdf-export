/**
 * The visual theme editor: an inspector generated from the registry on the
 * left, the paginated specimen on the right. It works on a draft
 * (theme-draft.ts): nothing reaches the themes file before Save.
 *
 * It is also the export screen of a note (state `notePath`): the preview is
 * the note, the draft starts from its theme and its `rhino-pdf` block, and
 * the ways out are Export, Save to note and Save to theme (doc-session.ts).
 * The theme may then be a built-in one: it is copied only on Save to theme.
 *
 * A change the stylesheet alone can show (a `paint` field) is set in the laid
 * out document, without paged.js; any other change rebuilds the preview after
 * the usual delay. Paint is always computed against the theme the document
 * was built with, never against the previous edit: canPaint(built, draft).
 */
import { ItemView, Notice, Scope, Setting, TFile, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import * as path from "path";
import { confirm } from "./confirm";
import type RhinoPdfExport from "./main";
import type { CustomFont, DocConfig, PdfTheme } from "./types";
import { EDITOR_GROUPS, fieldDef, MARGIN_SIDES, MODAL_FIELDS, PAGE_DIMS, type ThemeKey } from "./schema";
import { DOC_CONFIG_KEY, isCssLength, readDocConfig, resolveBaseTheme, validateDocConfig } from "./frontmatter";
import { BUILTIN_THEMES, duplicateTheme } from "./themes";
import { buildHtml, coverInfoRows, frontmatterToString, makeDocVars, type NoteExtras } from "./render";
import { AssetCache, collectAppendices, exportNoteToPdf, extractTitle, getVaultBasePath, openExported, pdfFileName, renderNoteHtml, type AppendixCache } from "./export";
import { infoBlockCandidates } from "./doc-config-ui";
import { applyPatchInPlace, changedKeys, noteBlock, noteKeys, noteTheme, setByNote, themePatch } from "./doc-session";
import { ExportCancelled, isCancelled, progressLabel } from "./layout";
import { getElectronRemote } from "./remote";
import { parseFieldInput } from "./settings";
import { ThemeDraft, type DraftKey } from "./theme-draft";
import { PreviewController } from "./preview";
import { buildSpecimen } from "./specimen";
import { applyThemeStyleScript, canPaint, changeEffect, paintStyle } from "./theme-style";
import { renderFontSetting } from "./font-rows";
import type { Pick } from "./pick";
import { buildTile, hasGallery } from "./tiles";
import { PaletteModal } from "./palette-ui";

export const THEME_EDITOR_VIEW = "rhino-pdf-theme-editor";

/** Width a tile is laid out at, then shown scaled down (tests/render: same width). */
const TILE_WIDTH = 480;
/** Delay before the galleries in view follow an edit. */
const GALLERY_DELAY_MS = 400;

/** The gallery of an enum field: one tile per value, drawn when in view. */
interface GalleryRow {
  key: ThemeKey;
  el: HTMLElement;
  visible: boolean;
  stale: boolean;
  tiles: Map<string, HTMLElement>;
}

/** A control of the inspector: its row, and how to show the draft's value again (Undo). */
interface FieldRow {
  settingEl: HTMLElement;
  group: HTMLDetailsElement;
  refresh: () => void;
}

/** Zoom steps of the preview; "fit" follows the width of the pane. */
const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2];

/** A page's width in CSS pixels, orientation applied. */
function pageWidthPx(theme: PdfTheme): number {
  const dims = PAGE_DIMS[theme.pageSize] ?? PAGE_DIMS.A4;
  const len = theme.orientation === "landscape" ? dims.h : dims.w;
  const n = parseFloat(len);
  return len.endsWith("in") ? n * 96 : (n * 96) / 25.4;
}

/**
 * The preview on screen only: pages apart on a grey desk. Added to the laid
 * out document (the export prints another window, never this one). The page
 * background moves from body to each page: the theme's own rule puts it on
 * body, which spans the gaps.
 */
const DESK_SCRIPT = `(() => {
  if (document.getElementById("rhino-desk")) return true;
  const style = document.createElement("style");
  style.id = "rhino-desk";
  style.textContent = "@media screen { html, body { background: #7d7d7d; } .pagedjs_pages { padding: 16px 0; } .pagedjs_page { background: var(--rh-background, #fff); margin: 0 auto 16px; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35); } }";
  document.head.appendChild(style);
  return true;
})()`;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A note's body as Obsidian renders it, for the page geometry it was fitted to. */
interface NoteBody {
  html: string;
  title: string;
  frontmatter: Record<string, unknown>;
  page: string;
}

/** The editor's buttons; the ones of the other mode are absent. */
interface Toolbar {
  title: HTMLElement;
  undo: HTMLButtonElement;
  redo: HTMLButtonElement;
  revert: HTMLButtonElement;
  save?: HTMLButtonElement;
  toNote?: HTMLButtonElement;
  toTheme?: HTMLButtonElement;
  exportBtn?: HTMLButtonElement;
  cancel?: HTMLButtonElement;
  themes?: HTMLSelectElement;
}

/** The labels of some fields, for a notice. */
const labels = (keys: readonly ThemeKey[]) => keys.map((k) => fieldDef(k).ui.label).join(", ");

export class ThemeEditorView extends ItemView {
  /** The theme edited; exporting a note, the theme picked by hand ("" = the note's). */
  private themeId = "";
  /** Set: the export screen of this note. */
  private notePath = "";
  private file: TFile | null = null;
  /** The note's `rhino-pdf` block as read, or as last written. */
  private config: DocConfig | null = null;
  /** The note's theme, custom or built-in. */
  private base: PdfTheme | null = null;
  /** The draft as last saved to the note, and to the theme (or as opened). */
  private noteSaved: PdfTheme | null = null;
  private themeSaved: PdfTheme | null = null;
  /** The stored theme as the editor last saw it: a change made elsewhere asks first. */
  private storedSeen: PdfTheme | null = null;
  /** A theme picked by hand: Save to note writes it into the block. */
  private pinTheme = false;
  private body: NoteBody | null = null;
  /** The body being rendered: overlapping builds share it. */
  private bodyTask: { page: string; promise: Promise<NoteBody> } | null = null;
  /** Bodies of the notes added as appendices, by path (see AppendixCache). */
  private appendixCache: AppendixCache = new Map();
  private bodyRequest = 0;
  private exportRun: AbortController | null = null;
  private docGroup: HTMLDetailsElement | null = null;
  private warnedChange = false;
  /** Rows are being set from the draft: what they report is not an edit. */
  private refreshing = false;
  private draft: ThemeDraft | null = null;
  private preview: PreviewController | null = null;
  private assets: AssetCache;
  /** The theme of the document in the preview, and of the one being built. */
  private built: PdfTheme | null = null;
  private building: PdfTheme | null = null;
  /**
   * Values were set in the page since it was laid out: the page then shows
   * the draft, not `built`, and going back to `built` must be painted too.
   */
  private painted = false;
  /** A field may have two rows: in "This document" and in its own group. */
  private rows = new Map<DraftKey, FieldRow[]>();
  private groups = new Map<string | null, HTMLDetailsElement>();
  private galleryRows: GalleryRow[] = [];
  private galleryTimer: number | null = null;
  private observer: IntersectionObserver | null = null;
  private zoom: "fit" | number = "fit";
  private zoomLabel: HTMLElement | null = null;
  private webviewBox: HTMLElement | null = null;
  private toolbar: Toolbar | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: RhinoPdfExport) {
    super(leaf);
    // Opening a note never takes this tab: the draft would go with it.
    this.navigation = false;
    this.assets = new AssetCache(this.app);
    // Undo and Redo of the draft, unless a text field has the focus: there
    // they undo the typing, as everywhere else.
    this.scope = new Scope(this.app.scope);
    const unlessTyping = (run: () => void) => () => {
      const el = activeDocument.activeElement;
      // A color picker or a slider keeps the focus after use: not typing.
      const typing = el?.instanceOf(HTMLTextAreaElement)
        || (el?.instanceOf(HTMLInputElement) && !["color", "range", "checkbox", "radio", "button"].includes(el.type));
      if (typing) return true;
      run();
      return false;
    };
    this.scope.register(["Mod"], "z", unlessTyping(() => this.undo()));
    this.scope.register(["Mod", "Shift"], "z", unlessTyping(() => this.redo()));
    this.scope.register(["Mod"], "s", () => {
      // Exporting a note: which save would be a guess.
      if (!this.notePath) void this.save();
      return false;
    });
  }

  getViewType(): string {
    return THEME_EDITOR_VIEW;
  }

  getDisplayText(): string {
    const dot = this.draft?.dirty ? " •" : "";
    if (this.notePath) return `${this.file?.basename ?? path.basename(this.notePath, ".md")} (PDF)${dot}`;
    const theme = this.draft?.theme;
    if (!theme) return "Theme editor";
    return `${theme.name || "Untitled theme"}${dot}`;
  }

  getIcon(): string {
    return this.notePath ? "file-down" : "palette";
  }

  getState(): Record<string, unknown> {
    return { ...super.getState(), themeId: this.themeId, notePath: this.notePath };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const s = typeof state === "object" && state !== null ? (state as Record<string, unknown>) : {};
    const id = typeof s.themeId === "string" ? s.themeId : "";
    const note = typeof s.notePath === "string" ? s.notePath : "";
    if (id !== this.themeId || note !== this.notePath) {
      this.themeId = id;
      this.notePath = note;
      this.openTheme();
    }
    await super.setState(state, result);
  }

  async onOpen(): Promise<void> {
    // The note edited meanwhile: its body again, and its block if nothing is unsaved.
    this.registerEvent(this.app.metadataCache.on("changed", (file) => {
      if (this.notePath && file.path === this.notePath) this.noteChanged();
    }));
    this.registerEvent(this.app.vault.on("rename", (file, old) => {
      if (!this.notePath || old !== this.notePath) return;
      this.notePath = file.path;
      this.refreshHeader();
      this.app.workspace.requestSaveLayout();
    }));
    // A settings page saves at each keystroke: the draft follows once it settles.
    let sync: number | null = null;
    this.register(this.plugin.onSettingsSaved(() => {
      if (sync !== null) window.clearTimeout(sync);
      sync = window.setTimeout(() => { sync = null; this.syncBase(); }, 300);
    }));
    this.register(() => { if (sync !== null) window.clearTimeout(sync); });
    this.openTheme();
    await Promise.resolve();
  }

  async onClose(): Promise<void> {
    this.observer?.disconnect();
    if (this.galleryTimer !== null) window.clearTimeout(this.galleryTimer);
    this.exportRun?.abort();
    if (this.draft?.dirty) {
      new Notice(this.notePath
        ? `Unsaved changes to the export of "${this.file?.basename ?? this.notePath}" discarded.`
        : `Unsaved changes to "${this.draft.theme.name}" discarded.`);
    }
    this.preview?.destroy();
    this.preview = null;
    await Promise.resolve();
  }

  /** The stored theme of this view, or undefined (deleted, or not yet set). */
  private stored(): PdfTheme | undefined {
    return this.plugin.settings.themes.find((t) => t.id === this.themeId);
  }

  // --- Layout ----------------------------------------------------------------

  private allThemes(): PdfTheme[] {
    return [...BUILTIN_THEMES, ...this.plugin.settings.themes];
  }

  /**
   * The theme the editor opens: the stored theme, or for a note, the theme
   * it exports with and the draft of it with the note's block applied.
   */
  private openDraft(): PdfTheme | null {
    this.file = this.config = this.base = this.noteSaved = this.themeSaved = this.storedSeen = null;
    this.body = null;
    this.bodyTask = null;
    this.pinTheme = false;
    this.warnedChange = false;
    if (!this.notePath) return this.stored() ?? null;
    const file = this.app.vault.getAbstractFileByPath(this.notePath);
    if (!(file instanceof TFile)) return null;
    this.file = file;
    this.config = readDocConfig(this.app, file);
    const all = this.allThemes();
    const last = all.find((t) => t.id === this.plugin.settings.lastUsedThemeId) ?? all[0];
    // A theme picked in this tab stays picked (reopened, restored); otherwise
    // the note's, resolved again each time: its `theme:` may have changed.
    const resolved = resolveBaseTheme(all, this.config, last);
    const picked = this.themeId ? all.find((t) => t.id === this.themeId) : undefined;
    this.base = picked ?? resolved;
    this.pinTheme = picked !== undefined && picked.id !== resolved.id;
    const start = noteTheme(this.base, this.config);
    this.noteSaved = clone(start);
    this.themeSaved = clone(start);
    this.storedSeen = clone(this.base);
    return start;
  }

  private openTheme(): void {
    // At startup, before the metadata cache is ready, a note's block would
    // read as empty: its export would silently lose its settings.
    if (this.notePath && !this.app.workspace.layoutReady) {
      this.app.workspace.onLayoutReady(() => this.openTheme());
      return;
    }
    this.preview?.destroy();
    this.preview = null;
    this.rows.clear();
    this.groups.clear();
    this.docGroup = null;
    this.observer?.disconnect();
    this.galleryRows = [];
    this.built = this.building = null;
    const root = this.contentEl;
    root.empty();
    root.addClass("rhino-theme-editor");
    const theme = this.openDraft();
    if (!theme) {
      this.draft = null;
      root.createDiv({
        cls: "rhino-editor-empty",
        text: this.notePath ? "This note no longer exists."
          : this.themeId ? "This theme no longer exists." : "No theme open. Use the command \"Edit a theme\".",
      });
      this.refreshHeader();
      return;
    }
    this.draft = new ThemeDraft(theme);

    const side = root.createDiv({ cls: "rhino-editor-side" });
    if (this.notePath) this.buildDocToolbar(side);
    else this.buildToolbar(side);
    const inspector = side.createDiv({ cls: "rhino-editor-inspector" });
    // A gallery is drawn when it comes into view: a closed group draws none.
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const row = this.galleryRows.find((g) => g.el === entry.target);
        if (!row) continue;
        row.visible = entry.isIntersecting;
        if (row.visible && row.stale) void this.drawGallery(row);
      }
    }, { root: inspector, rootMargin: "200px 0px" });
    this.buildInspector(inspector);

    const right = root.createDiv({ cls: "rhino-editor-preview" });
    this.buildZoomBar(right);
    const box = right.createDiv({ cls: "rhino-editor-webview" });
    this.webviewBox = box;
    this.preview = new PreviewController({
      container: box,
      prefix: "editor",
      placeholder: this.notePath ? "Rendering the note…" : "Building the specimen…",
      empty: "Nothing to preview.",
      build: () => this.buildPreview(),
      onLaidOut: () => this.laidOut(),
      onPick: (pick) => this.reveal(pick),
      zoom: () => this.zoomFactor(),
    });
    void this.preview.refresh();
    this.refreshHeader();
  }

  private buildToolbar(parent: HTMLElement): void {
    const bar = parent.createDiv({ cls: "rhino-editor-toolbar" });
    const title = bar.createDiv({ cls: "rhino-editor-title" });
    const button = (text: string, onClick: () => void, cta = false) => {
      const b = bar.createEl("button", { text });
      if (cta) b.addClass("mod-cta");
      b.addEventListener("click", onClick);
      return b;
    };
    const undo = button("Undo", () => this.undo());
    const redo = button("Redo", () => this.redo());
    const revert = button("Revert", () => this.revert());
    const save = button("Save", () => void this.save(), true);
    this.toolbar = { save, revert, undo, redo, title };
  }

  /** Exporting a note: its theme, then the three ways out. */
  private buildDocToolbar(parent: HTMLElement): void {
    const bar = parent.createDiv({ cls: "rhino-editor-toolbar is-doc" });
    const title = bar.createDiv({ cls: "rhino-editor-title" });
    const themes = bar.createEl("select", { cls: "dropdown rhino-editor-themes", attr: { "aria-label": "Theme" } });
    this.fillThemes(themes);
    themes.addEventListener("change", () => this.switchTheme(themes.value));
    const row = (cls: string) => bar.createDiv({ cls });
    const edits = row("rhino-editor-buttons");
    const outs = row("rhino-editor-buttons");
    const button = (parentEl: HTMLElement, text: string, onClick: () => void, tip: string, cta = false) => {
      const b = parentEl.createEl("button", { text, attr: { "aria-label": tip } });
      if (cta) b.addClass("mod-cta");
      b.addEventListener("click", onClick);
      return b;
    };
    const undo = button(edits, "Undo", () => this.undo(), "Undo");
    const redo = button(edits, "Redo", () => this.redo(), "Redo");
    const revert = button(edits, "Revert", () => this.revert(), "Back to the last save");
    const toNote = button(outs, "Save to note", () => void this.saveToNote(), "Write the changes into the note's frontmatter");
    const toTheme = button(outs, "Save to theme", () => void this.saveToTheme(), "Write the changes into the theme, for every note");
    const exportBtn = button(outs, "Export", () => void this.exportPdf(), "Export this note as PDF, with the changes", true);
    const cancel = button(outs, "Cancel", () => this.exportRun?.abort(), "Stop the export");
    cancel.hide();
    this.toolbar = { title, undo, redo, revert, toNote, toTheme, exportBtn, cancel, themes };
  }

  private fillThemes(select: HTMLSelectElement): void {
    select.empty();
    for (const t of this.allThemes()) select.createEl("option", { text: t.name, value: t.id });
    select.value = this.base?.id ?? "";
  }

  private buildZoomBar(parent: HTMLElement): void {
    const bar = parent.createDiv({ cls: "rhino-editor-zoombar" });
    const step = (dir: 1 | -1) => {
      const now = this.zoomFactor();
      const next = dir > 0 ? ZOOMS.find((z) => z > now + 0.001) : [...ZOOMS].reverse().find((z) => z < now - 0.001);
      this.setZoom(next ?? now);
    };
    bar.createEl("button", { text: "−", attr: { "aria-label": "Zoom out" } }).addEventListener("click", () => step(-1));
    this.zoomLabel = bar.createSpan({ cls: "rhino-editor-zoom" });
    bar.createEl("button", { text: "+", attr: { "aria-label": "Zoom in" } }).addEventListener("click", () => step(1));
    bar.createEl("button", { text: "Fit width" }).addEventListener("click", () => this.setZoom("fit"));
  }

  private zoomFactor(): number {
    if (this.zoom !== "fit") return this.zoom;
    const width = this.webviewBox?.clientWidth ?? 0;
    const theme = this.draft?.theme;
    if (!width || !theme) return 1;
    // Room for the scroll bar and the desk on each side.
    return Math.min(2, Math.max(0.25, (width - 56) / pageWidthPx(theme)));
  }

  private setZoom(zoom: "fit" | number): void {
    this.zoom = zoom;
    this.preview?.applyZoom();
    this.zoomLabel?.setText(`${Math.round(this.zoomFactor() * 100)} %${zoom === "fit" ? " (fit)" : ""}`);
  }

  onResize(): void {
    if (this.zoom === "fit") this.setZoom("fit");
  }

  private refreshHeader(): void {
    const d = this.draft;
    const bar = this.toolbar;
    if (bar && d) {
      const name = this.notePath ? (this.file?.basename ?? this.notePath) : d.theme.name;
      bar.title.setText(d.dirty ? `${name} (unsaved)` : name);
      if (bar.save) bar.save.disabled = !d.dirty;
      bar.revert.disabled = !d.dirty;
      bar.undo.disabled = !d.canUndo;
      bar.redo.disabled = !d.canRedo;
      if (bar.toNote && this.noteSaved) bar.toNote.disabled = !this.pinTheme && same(d.theme, this.noteSaved);
      if (bar.toTheme && this.themeSaved) bar.toTheme.disabled = Object.keys(themePatch(d.theme, this.themeSaved)).length === 0;
    }
    // Not in the 1.13 typings: the tab's title follows getDisplayText(), and
    // the title bar of the view, which updateHeader() leaves as it was set
    // when the view opened ("Theme editor", before the draft existed).
    (this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
    (this as unknown as { titleEl?: HTMLElement }).titleEl?.setText(this.getDisplayText());
  }

  private buildInspector(parent: HTMLElement): void {
    if (this.notePath) this.buildDocGroup(parent);
    EDITOR_GROUPS.forEach((group, i) => {
      const details = parent.createEl("details", { cls: "rhino-editor-group" });
      if (i === 0 && !this.notePath) details.open = true;
      details.createEl("summary", { text: group.heading ?? "Theme" });
      this.groups.set(group.heading, details);
      const body = details.createDiv({ cls: "rhino-editor-group-body" });
      if (group.desc) body.createEl("p", { cls: "setting-item-description", text: group.desc });
      // Exporting a note: the theme is not renamed here, and the cover info
      // list is the note's, ticked in "This document".
      if (i === 0 && !this.notePath) this.textRow(body, details, "name", "Theme name");
      for (const key of group.fields) {
        if (this.notePath && key === "coverInfoFields") continue;
        this.fieldRow(body, details, key);
      }
      if (i === 0) this.paletteRow(body);
    });
    this.markNoteKeys();
  }

  /** Generate colors: one Undo step takes the whole palette back. */
  private paletteRow(parent: HTMLElement): void {
    new Setting(parent)
      .setName("Generate colors")
      .setDesc("From a main color or an image such as the logo: the theme's colors, in two harmonies.")
      .addButton((b) => b.setButtonText("Generate…").onClick(() => {
        const draft = this.draft;
        if (!draft) return;
        new PaletteModal(this.app, draft.theme, (colors) => {
          if (this.draft !== draft) return false;
          this.refreshRows(draft.setMany(colors));
          return true;
        }).open();
      }));
  }

  /**
   * Exporting a note: what the export modal offered, first. A field marked
   * "set by this note" is one the note's block sets.
   */
  private buildDocGroup(parent: HTMLElement): void {
    const details = parent.createEl("details", { cls: "rhino-editor-group is-doc" });
    details.open = true;
    details.createEl("summary", { text: "This document" });
    this.docGroup = details;
    const body = details.createDiv({ cls: "rhino-editor-group-body" });
    body.createEl("p", {
      cls: "setting-item-description",
      text: "Export uses every change made here. Save to note keeps them in this note's frontmatter; Save to theme keeps them in the theme, for every note.",
    });
    const ignored = this.config?.ignoredKeys ?? [];
    if (ignored.length) {
      body.createEl("p", { cls: "rhino-field-error", text: `Ignored in the frontmatter (unknown or invalid): ${ignored.join(", ")}` });
    }
    for (const key of MODAL_FIELDS) this.fieldRow(body, details, key);
    this.coverInfoRow(body, details);
  }

  /** One toggle per frontmatter field of the note that the cover can list. */
  private coverInfoRow(parent: HTMLElement, group: HTMLDetailsElement): void {
    const file = this.file;
    if (!file) return;
    const candidates = infoBlockCandidates(this.app, file);
    const head = new Setting(parent).setName("Cover info block").setDesc(candidates.length
      ? "Frontmatter fields listed in a table on the cover."
      : "This note has no frontmatter field to list on the cover.");
    head.setClass("rhino-cover-info-head");
    // The fields under their title, set in: one setting, not as many.
    const list = candidates.length ? parent.createDiv("rhino-cover-info-list") : parent;
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
    const toggles = new Map<string, (on: boolean) => void>();
    for (const key of candidates) {
      new Setting(list).setName(key).setDesc(frontmatterToString(fm[key])).setClass("rhino-cover-info-item").addToggle((t) => {
        t.setValue(this.draft?.theme.coverInfoFields.includes(key) ?? false).onChange((on) => {
          const draft = this.draft;
          if (!draft || this.refreshing) return;
          const chosen = new Set(draft.theme.coverInfoFields);
          if (on) chosen.add(key);
          else chosen.delete(key);
          // In the order of the frontmatter, as the modal did.
          if (draft.set("coverInfoFields", candidates.filter((k) => chosen.has(k)))) this.changed();
          draft.seal();
        });
        toggles.set(key, (v) => { t.setValue(v); });
      });
    }
    this.track("coverInfoFields", head, group, () => {
      for (const [key, set] of toggles) set(this.draft?.theme.coverInfoFields.includes(key) ?? false);
    });
  }

  /** Mark the rows of the fields the note's block sets. */
  private markNoteKeys(): void {
    const keys = new Set<DraftKey>(this.config ? noteKeys(this.config) : []);
    for (const [key, list] of this.rows) {
      for (const row of list) row.settingEl.toggleClass("rhino-from-note", keys.has(key));
    }
  }

  // --- Controls --------------------------------------------------------------

  private value(key: DraftKey): unknown {
    return (this.draft?.theme as unknown as Record<string, unknown>)[key];
  }

  /** A text, number or list value as its input shows it. */
  private text(key: DraftKey): string {
    const v = this.value(key);
    if (Array.isArray(v)) return v.join(", ");
    return typeof v === "string" || typeof v === "number" ? String(v) : "";
  }

  /** A parsed value into the draft, then the preview. False when refused. */
  private commit(key: DraftKey, raw: unknown, errorEl?: HTMLElement): boolean {
    if (this.refreshing) return false;
    const parsed = parseFieldInput(key, raw);
    errorEl?.setText("error" in parsed ? parsed.error : "");
    if ("error" in parsed || !this.draft) return false;
    if (this.draft.set(key, parsed.value)) {
      this.refreshTwin(key);
      this.changed();
    }
    return true;
  }

  /** A field shown twice: the row not being used shows the new value. */
  private refreshTwin(key: DraftKey): void {
    const list = this.rows.get(key) ?? [];
    if (list.length < 2) return;
    const active = activeDocument.activeElement;
    this.refreshing = true;
    try {
      for (const row of list) if (!active || !row.settingEl.contains(active)) row.refresh();
    } finally {
      this.refreshing = false;
    }
  }

  private track(key: DraftKey, setting: Setting, group: HTMLDetailsElement, refresh: () => void): void {
    const list = this.rows.get(key) ?? [];
    list.push({ settingEl: setting.settingEl, group, refresh });
    this.rows.set(key, list);
    // Leaving a control ends its undo step.
    setting.settingEl.addEventListener("focusout", () => this.draft?.seal());
  }

  private textRow(parent: HTMLElement, group: HTMLDetailsElement, key: DraftKey, label: string): void {
    const setting = new Setting(parent).setName(label);
    setting.addText((t) => {
      t.setValue(this.text(key)).onChange((v) => this.commit(key, v));
      this.track(key, setting, group, () => { t.setValue(this.text(key)); });
    });
  }

  private fieldRow(parent: HTMLElement, group: HTMLDetailsElement, key: ThemeKey): void {
    const def = fieldDef(key);
    const setting = new Setting(parent).setName(def.ui.label);
    if (def.ui.desc) setting.setDesc(def.ui.desc);
    const errorEl = setting.descEl.createDiv({ cls: "rhino-field-error" });
    const text = () => this.text(key);
    const reg = (refresh: () => void) => this.track(key, setting, group, refresh);

    switch (def.kind) {
      case "text":
      case "length":
      case "font":
      case "lang":
      case "keyList":
      case "css": {
        const area = def.kind === "css" || (def.kind === "text" && def.ui.textarea);
        if (area) {
          setting.setClass("rhino-editor-area");
          setting.addTextArea((t) => {
            t.inputEl.rows = def.kind === "css" ? 12 : 5;
            t.setValue(text()).onChange((v) => this.commit(key, v, errorEl));
            reg(() => { t.setValue(text()); errorEl.setText(""); });
          });
        } else {
          setting.addText((t) => {
            if (def.ui.placeholder) t.setPlaceholder(def.ui.placeholder);
            t.setValue(text()).onChange((v) => this.commit(key, v, errorEl));
            reg(() => { t.setValue(text()); errorEl.setText(""); });
          });
        }
        break;
      }
      case "color":
        setting.addColorPicker((c) => {
          c.setValue(this.text(key)).onChange((v) => this.commit(key, v));
          reg(() => { c.setValue(this.text(key)); });
        });
        break;
      case "boolean":
        setting.addToggle((t) => {
          t.setValue(Boolean(this.value(key))).onChange((v) => this.commit(key, v));
          reg(() => { t.setValue(Boolean(this.value(key))); });
        });
        break;
      case "number": {
        const range = def.ui.slider ?? { min: def.min, max: def.max, step: 1 };
        setting.addSlider((s) => {
          s.setLimits(range.min, range.max, range.step).setDynamicTooltip()
            .setValue(Number(this.value(key))).onChange((v) => this.commit(key, v));
          reg(() => { s.setValue(Number(this.value(key))); });
        });
        break;
      }
      case "enum": {
        const choices = def.ui.options ?? def.values.map((v) => [v, v] as const);
        setting.addDropdown((d) => {
          for (const [value, label] of choices) d.addOption(value, label);
          d.setValue(this.text(key)).onChange((v) => this.commit(key, v));
          reg(() => { d.setValue(this.text(key)); });
        });
        if (hasGallery(key)) this.galleryRow(parent, key, choices);
        break;
      }
      case "margins":
        this.marginsRow(setting, group);
        break;
      case "fonts":
        this.fontsRow(setting, group);
        break;
    }
  }

  /**
   * The tiles of an enum field, under its dropdown: the draft with each
   * value. A tile is a document without script in a sandboxed frame; a click
   * on its frame never reaches the editor, so the frame lets clicks through
   * to its holder.
   */
  private galleryRow(parent: HTMLElement, key: ThemeKey, choices: readonly (readonly [string, string])[]): void {
    const el = parent.createDiv({ cls: "rhino-gallery" });
    const row: GalleryRow = { key, el, visible: false, stale: true, tiles: new Map() };
    for (const [value, label] of choices) {
      const tile = el.createDiv({ cls: "rhino-tile", attr: { role: "button", tabindex: "0", "aria-label": label } });
      tile.createDiv({ cls: "rhino-tile-frame" });
      tile.createDiv({ cls: "rhino-tile-label", text: label });
      const choose = () => {
        if (this.commit(key, value)) this.refreshKey(key);
        this.draft?.seal();
      };
      tile.addEventListener("click", choose);
      tile.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose();
        }
      });
      row.tiles.set(value, tile);
    }
    this.galleryRows.push(row);
    this.markChosen(row);
    this.observer?.observe(el);
  }

  private markChosen(row: GalleryRow): void {
    const now = this.text(row.key);
    for (const [value, tile] of row.tiles) tile.toggleClass("is-chosen", value === now);
  }

  private async drawGallery(row: GalleryRow): Promise<void> {
    const theme = this.draft?.theme;
    if (!theme) return;
    row.stale = false;
    const snapshot = clone(theme) as PdfTheme;
    const assets = await this.assets.get(snapshot, false);
    // An edit meanwhile: the next pass draws it.
    if (row.stale) return;
    for (const [value, tile] of row.tiles) {
      const holder = tile.querySelector<HTMLElement>(".rhino-tile-frame");
      if (!holder) continue;
      const frame = createEl("iframe", { attr: { sandbox: "allow-same-origin", tabindex: "-1", "aria-hidden": "true" } });
      frame.setCssStyles({ width: `${TILE_WIDTH}px` });
      frame.srcdoc = buildTile(snapshot, row.key, value, assets.fontFaceCss);
      // Sized to its content once loaded, then once its fonts are in.
      const fit = () => {
        const body = frame.contentDocument?.body;
        if (!body) return;
        const scale = holder.clientWidth / TILE_WIDTH;
        const height = Math.ceil(body.getBoundingClientRect().bottom);
        frame.setCssStyles({ height: `${height}px`, transform: `scale(${scale})` });
        holder.setCssStyles({ height: `${Math.ceil(height * scale)}px` });
      };
      frame.addEventListener("load", () => {
        fit();
        void frame.contentDocument?.fonts.ready.then(fit);
      });
      holder.empty();
      holder.appendChild(frame);
    }
  }

  /** After an edit: every gallery is out of date, those in view are drawn again. */
  private galleriesChanged(): void {
    for (const row of this.galleryRows) {
      row.stale = true;
      this.markChosen(row);
    }
    if (this.galleryTimer !== null) window.clearTimeout(this.galleryTimer);
    this.galleryTimer = window.setTimeout(() => {
      this.galleryTimer = null;
      for (const row of this.galleryRows) if (row.visible && row.stale) void this.drawGallery(row);
    }, GALLERY_DELAY_MS);
  }

  /** One input per side; a side that is not a length stays out of the draft. */
  private marginsRow(setting: Setting, group: HTMLDetailsElement): void {
    setting.setClass("rhino-margins-row");
    const inputs: Partial<Record<(typeof MARGIN_SIDES)[number], (v: string) => void>> = {};
    for (const side of MARGIN_SIDES) {
      setting.addText((t) => {
        t.setPlaceholder(side).setValue(this.draft?.theme.margins[side] ?? "").onChange((v) => {
          if (this.refreshing) return;
          const valid = isCssLength(v);
          t.inputEl.toggleClass("rhino-invalid", !valid);
          if (!valid || !this.draft) return;
          if (this.draft.set("margins", { ...this.draft.theme.margins, [side]: v.trim() })) this.changed();
        });
        inputs[side] = (v) => { t.setValue(v); t.inputEl.removeClass("rhino-invalid"); };
      });
    }
    this.track("margins", setting, group, () => {
      for (const side of MARGIN_SIDES) inputs[side]?.(this.draft?.theme.margins[side] ?? "");
    });
  }

  /**
   * The settings tab's font rows, on a copy of the draft's list: they change
   * it in place, the draft takes a copy at each change. Undo draws them again
   * from the draft.
   */
  private fontsRow(setting: Setting, group: HTMLDetailsElement): void {
    const holder = setting.settingEl;
    let inner: HTMLElement | null = null;
    const draw = () => {
      inner?.remove();
      inner = holder.createDiv({ cls: "rhino-editor-fonts" });
      const fonts: CustomFont[] = clone(this.draft?.theme.customFonts ?? []);
      renderFontSetting(this.app, new Setting(inner), fonts, async () => {
        if (this.draft?.set("customFonts", clone(fonts))) this.changed();
        await Promise.resolve();
      });
    };
    setting.setClass("rhino-editor-fonts-row");
    draw();
    this.track("customFonts", setting, group, draw);
  }

  // --- Draft and preview -----------------------------------------------------

  private async buildPreview(): Promise<string | null> {
    if (!this.draft) return null;
    const theme = clone(this.draft.theme) as PdfTheme;
    this.building = theme;
    if (this.notePath) return this.buildNote(theme);
    const assets = await this.assets.get(theme, false);
    return buildSpecimen(theme, assets);
  }

  /**
   * The note under the draft, as the export modal built it: the body is
   * rendered once per page geometry (diagrams are fitted to the page), then
   * laid out again under each theme.
   */
  private async buildNote(theme: PdfTheme): Promise<string | null> {
    const file = this.file;
    if (!file) return null;
    const page = JSON.stringify([theme.pageSize, theme.orientation, theme.margins]);
    const body = await this.noteBody(file, theme, page);
    const extra: NoteExtras = { path: file.path };
    // An appended note changed elsewhere is rendered again at the next build.
    if (theme.internalLinks === "appendix") extra.appendices = (await collectAppendices(this.app, file, body.html, theme, { cache: this.appendixCache })).notes;
    const assets = await this.assets.get(theme, false);
    const vars = makeDocVars(body.title, file.basename, body.frontmatter);
    return buildHtml(body.html, body.title, theme, assets, vars, coverInfoRows(body.frontmatter, theme.coverInfoFields), extra);
  }

  /**
   * The body for a page geometry: the one filed, the one being rendered, or a
   * new render. Filed only if the note did not change meanwhile; returned
   * either way (the change scheduled a build of its own).
   */
  private noteBody(file: TFile, theme: PdfTheme, page: string): Promise<NoteBody> {
    if (this.body?.page === page) return Promise.resolve(this.body);
    if (this.bodyTask?.page === page) return this.bodyTask.promise;
    const request = ++this.bodyRequest;
    const task = { page, promise: this.renderBody(file, theme, page, request) };
    this.bodyTask = task;
    // Done: the next build asks again (and finds the filed body).
    void task.promise.finally(() => { if (this.bodyTask === task) this.bodyTask = null; }).catch(() => {});
    return task.promise;
  }

  private async renderBody(file: TFile, theme: PdfTheme, page: string, request: number): Promise<NoteBody> {
    const md = await this.app.vault.cachedRead(file);
    const frontmatter = (this.app.metadataCache.getFileCache(file)?.frontmatter ?? {}) as Record<string, unknown>;
    const title = extractTitle(this.app, file, md);
    const html = await renderNoteHtml(this.app, md, file.path, theme);
    const body = { html, title, frontmatter, page };
    if (request === this.bodyRequest) this.body = body;
    return body;
  }

  /** The note changed (an edit elsewhere, or Save to note). */
  private noteChanged(): void {
    const file = this.file;
    if (!file || !this.config) return;
    this.body = null;
    this.bodyTask = null;
    this.bodyRequest++;
    const config = readDocConfig(this.app, file);
    const key = (c: DocConfig) => JSON.stringify([c.overrides, c.theme, c.coverInfo]);
    if (key(config) !== key(this.config)) {
      if (!this.draft?.dirty) {
        // Nothing unsaved: start again from the note as it is now.
        this.openTheme();
        return;
      }
      if (!this.warnedChange) {
        this.warnedChange = true;
        new Notice(`The export settings of "${file.basename}" changed in the note. Your changes here are kept; close and reopen the export to start from the note.`, 8000);
      }
    }
    this.preview?.schedule();
  }

  private laidOut(): void {
    this.built = this.building;
    this.painted = false;
    // The page size may have changed.
    this.setZoom(this.zoom);
    void this.preview?.exec(DESK_SCRIPT);
    // Edits made while it was being laid out.
    if (this.draft && !same(this.draft.theme, this.built)) this.changed();
  }

  /** After any change of the draft: paint it in place, or rebuild. */
  private changed(): void {
    this.refreshHeader();
    this.galleriesChanged();
    const preview = this.preview;
    const draft = this.draft?.theme;
    if (!preview || !draft) return;
    const ref = preview.ready ? this.built : this.building;
    if (ref) {
      const effect = changeEffect(ref, draft);
      // Back to what was laid out: only a painted page needs it set again.
      const back = effect === null || effect === "export";
      if (back || canPaint(ref, draft)) {
        // Not laid out yet: laidOut() catches up.
        if (preview.ready && (!back || this.painted)) {
          this.painted = true;
          void preview.exec(applyThemeStyleScript(paintStyle(draft)));
        }
        return;
      }
    }
    preview.schedule();
  }

  /**
   * Every row of a field shows the draft's value again. A control may answer
   * with a change of its own (the color picker writes #666 as #666666, a
   * toggle fires): not the user's, it never reaches the draft.
   */
  private refreshKey(key: DraftKey): void {
    this.refreshing = true;
    try {
      for (const row of this.rows.get(key) ?? []) row.refresh();
    } finally {
      this.refreshing = false;
    }
  }

  private refreshRows(keys: DraftKey[]): void {
    for (const key of keys) this.refreshKey(key);
    if (keys.length) this.changed();
    else this.refreshHeader();
  }

  undo(): void {
    if (this.draft) this.refreshRows(this.draft.undo());
  }

  redo(): void {
    if (this.draft) this.refreshRows(this.draft.redo());
  }

  revert(): void {
    if (this.draft) this.refreshRows(this.draft.revert());
  }

  async save(): Promise<void> {
    const draft = this.draft;
    if (!draft?.dirty) return;
    const stored = this.stored();
    if (!stored) {
      new Notice("This theme no longer exists: nothing saved.");
      return;
    }
    if (draft.changedElsewhere(stored) && !(await confirm(this.app, `"${stored.name}" was changed in the settings since the editor opened it. Save the editor's version over it?`, "Save"))) {
      return;
    }
    if (!draft.saveInto(this.plugin.settings.themes)) return;
    await this.plugin.saveThemes();
    this.refreshHeader();
    new Notice(`Theme "${draft.theme.name}" saved.`);
  }

  // --- Exporting a note -----------------------------------------------------

  /**
   * Another theme for the note. The changes made here so far go over it, as
   * the modal kept its overrides; Save to note will write the theme's id.
   */
  private switchTheme(id: string): void {
    const next = this.allThemes().find((t) => t.id === id);
    if (!next || next.id === this.base?.id) return;
    this.themeId = next.id;
    this.pinTheme = true;
    this.rebase(next);
  }

  /**
   * The stored theme changed elsewhere (a settings page): the draft starts
   * again from it, with the changes made here since the last save on top.
   * Without it, Save to note would write the theme's old values as overrides.
   */
  private syncBase(): void {
    const base = this.base;
    if (!this.notePath || !base || !this.storedSeen) return;
    const stored = this.plugin.settings.themes.find((t) => t.id === base.id);
    if (!stored || same(stored, this.storedSeen)) return;
    this.rebase(stored);
  }

  /** A new draft over `next`, carrying the changes made since the last save. */
  private rebase(next: PdfTheme): void {
    const draft = this.draft;
    if (!draft || !this.config) return;
    const edits = changedKeys(draft.theme as PdfTheme, draft.saved as PdfTheme)
      .map((k) => [k, clone((draft.theme as unknown as Record<string, unknown>)[k])] as const);
    const start = noteTheme(next, this.config);
    this.base = next;
    this.noteSaved = clone(start);
    this.themeSaved = clone(start);
    this.storedSeen = clone(next);
    this.draft = new ThemeDraft(start);
    for (const [key, value] of edits) this.draft.set(key, value);
    this.draft.seal();
    for (const key of this.rows.keys()) this.refreshKey(key);
    this.changed();
    this.app.workspace.requestSaveLayout();
  }

  /** Write the changes into the note's `rhino-pdf` block. */
  private async saveToNote(): Promise<void> {
    this.syncBase();
    const { file, draft, config, base, noteSaved } = this;
    if (!file || !draft || !config || !base || !noteSaved) return;
    const pinThemeId = this.pinTheme ? base.id : undefined;
    // Nothing to write: the note is not touched at all (no YAML rewrite).
    const first = noteBlock({ prev: {}, draft: draft.theme, saved: noteSaved, base, config, pinThemeId });
    if (!first.block) {
      const left = first.themeOnly.length ? ` Not in the note, a theme's only: ${labels(first.themeOnly)}. Save to theme keeps them.` : "";
      new Notice(`Nothing to save to the note.${left}`, first.themeOnly.length ? 8000 : undefined);
      return;
    }
    let result: ReturnType<typeof noteBlock> = { block: null, themeOnly: [] };
    try {
      await this.app.fileManager.processFrontMatter(file, (frontmatter: unknown) => {
        const fm = frontmatter as Record<string, unknown>;
        const raw = fm[DOC_CONFIG_KEY];
        const prev = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
        result = noteBlock({ prev, draft: draft.theme, saved: noteSaved, base, config, pinThemeId });
        if (!result.block) return;
        if (Object.keys(result.block).length > 0) fm[DOC_CONFIG_KEY] = result.block;
        else delete fm[DOC_CONFIG_KEY];
      });
    } catch (err: unknown) {
      new Notice(`Could not write the frontmatter: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    const { block, themeOnly } = result;
    const left = themeOnly.length ? ` Not in the note, a theme's only: ${labels(themeOnly)}. Save to theme keeps them.` : "";
    if (!block) {
      new Notice(`Nothing to save to the note.${left}`, themeOnly.length ? 8000 : undefined);
      return;
    }
    // The metadata cache follows later: the block as written.
    this.config = validateDocConfig(block);
    this.noteSaved = clone(draft.theme);
    this.pinTheme = false;
    draft.markSaved();
    this.markNoteKeys();
    this.refreshHeader();
    new Notice(`Saved to the note "${file.basename}".${left}`, themeOnly.length ? 8000 : undefined);
  }

  /**
   * Write the changes made here into the theme: only those, never a value the
   * note sets and the user left alone. A built-in theme is copied first.
   */
  private async saveToTheme(): Promise<void> {
    const { draft, base, config, themeSaved } = this;
    if (!draft || !base || !config || !themeSaved) return;
    const patch = themePatch(draft.theme, themeSaved);
    if (Object.keys(patch).length === 0) {
      new Notice("Nothing to save to the theme.");
      return;
    }
    let target = this.plugin.settings.themes.find((t) => t.id === base.id);
    let copied = false;
    if (!target) {
      target = duplicateTheme(base);
      applyPatchInPlace(target, patch);
      this.plugin.settings.themes.push(target);
      copied = true;
    } else {
      if (this.storedSeen && !same(target, this.storedSeen)
        && !(await confirm(this.app, `"${target.name}" was changed in the settings since this export opened. Save these changes over it?`, "Save"))) {
        return;
      }
      applyPatchInPlace(target, patch);
    }
    this.plugin.settings.lastUsedThemeId = target.id;
    // Seen before the save tells the views (syncBase): this change is ours.
    this.storedSeen = clone(target);
    await this.plugin.saveThemes();
    if (copied) {
      // The note now exports with the copy: Save to note writes its id.
      this.base = target;
      this.themeId = target.id;
      this.pinTheme = true;
      if (this.toolbar?.themes) this.fillThemes(this.toolbar.themes);
      this.app.workspace.requestSaveLayout();
    }
    this.themeSaved = clone(draft.theme);
    draft.markSaved();
    this.refreshHeader();
    const still = setByNote(patch, config);
    new Notice((copied ? `Built-in themes are not changed: saved as "${target.name}". Save to note to export this note with it.` : `Saved to the theme "${target.name}".`)
      + (still.length ? ` This note sets ${labels(still)} itself: Save to note too, or the note keeps its own values.` : ""), 10000);
  }

  /** Export the note with the draft as it is now: nothing is saved but the folder. */
  private async exportPdf(): Promise<void> {
    this.syncBase();
    const { file, draft, base } = this;
    const bar = this.toolbar;
    if (!file || !draft || !base || !bar?.exportBtn || this.exportRun) return;
    const theme = clone(draft.theme) as PdfTheme;
    const run = new AbortController();
    this.exportRun = run;
    const btn = bar.exportBtn;
    btn.disabled = true;
    try {
      const name = await pdfFileName(this.app, file, readDocConfig(this.app, file), this.plugin.settings.fileNameTemplate);
      const defaultPath = path.join(getVaultBasePath(this.app), file.parent?.path ?? "", name);
      const result = await getElectronRemote().dialog.showSaveDialog({ defaultPath, filters: [{ name: "PDF", extensions: ["pdf"] }] });
      if (result.canceled || !result.filePath) throw new ExportCancelled();
      this.plugin.settings.lastUsedThemeId = base.id;
      this.plugin.settings.lastOutputDir = path.dirname(result.filePath);
      await this.plugin.saveSettings();
      bar.cancel?.show();
      await exportNoteToPdf({
        app: this.app,
        file,
        theme,
        coverInfoKeys: theme.coverInfoFields,
        outputPath: result.filePath,
        assets: await this.assets.get(theme),
        signal: run.signal,
        onProgress: (p) => btn.setText(progressLabel(p)),
      });
      new Notice(`PDF exported → ${path.basename(result.filePath)}`);
      if (this.plugin.settings.openAfterExport) await openExported(result.filePath);
    } catch (err: unknown) {
      // The save dialog's Cancel says nothing; the Cancel button confirms.
      if (run.signal.aborted) new Notice("Export cancelled, no file written.");
      else if (!isCancelled(err)) new Notice(`Export error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.exportRun = null;
      btn.disabled = false;
      btn.setText("Export");
      bar.cancel?.hide();
    }
  }

  /** Click to select: open the group, bring the field into view. */
  private reveal(pick: Pick): void {
    // A field shown in "This document" too: its own group, where its neighbours are.
    const list = pick.field ? this.rows.get(pick.field) ?? [] : [];
    const row = list.find((r) => r.group !== this.docGroup) ?? list[0];
    const group = row?.group ?? this.groups.get(pick.group);
    if (!group) return;
    for (const other of this.groups.values()) if (other !== group) other.open = false;
    group.open = true;
    const target = row?.settingEl ?? group;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.addClass("rhino-picked");
    window.setTimeout(() => target.removeClass("rhino-picked"), 1500);
  }
}
