/**
 * The visual theme editor: an inspector generated from the registry on the
 * left, the paginated specimen on the right. It works on a draft
 * (theme-draft.ts): nothing reaches the themes file before Save.
 *
 * A change the stylesheet alone can show (a `paint` field) is set in the laid
 * out document, without paged.js; any other change rebuilds the preview after
 * the usual delay. Paint is always computed against the theme the document
 * was built with, never against the previous edit: canPaint(built, draft).
 */
import { App, ItemView, Modal, Notice, Scope, Setting, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import type RhinoPdfExport from "./main";
import type { CustomFont, PdfTheme } from "./types";
import { EDITOR_GROUPS, fieldDef, MARGIN_SIDES, PAGE_DIMS, type ThemeKey } from "./schema";
import { isCssLength } from "./frontmatter";
import { parseFieldInput } from "./settings";
import { ThemeDraft, type DraftKey } from "./theme-draft";
import { PreviewController } from "./preview";
import { AssetCache } from "./export";
import { buildSpecimen } from "./specimen";
import { applyThemeStyleScript, canPaint, changeEffect, paintStyle } from "./theme-style";
import { renderFontSetting } from "./font-rows";
import type { Pick } from "./pick";
import { buildTile, hasGallery } from "./tiles";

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

export class ThemeEditorView extends ItemView {
  private themeId = "";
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
  private rows = new Map<DraftKey, FieldRow>();
  private groups = new Map<string | null, HTMLDetailsElement>();
  private galleryRows: GalleryRow[] = [];
  private galleryTimer: number | null = null;
  private observer: IntersectionObserver | null = null;
  private zoom: "fit" | number = "fit";
  private zoomLabel: HTMLElement | null = null;
  private webviewBox: HTMLElement | null = null;
  private toolbar: { save: HTMLButtonElement; revert: HTMLButtonElement; undo: HTMLButtonElement; redo: HTMLButtonElement; title: HTMLElement } | null = null;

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
      void this.save();
      return false;
    });
  }

  getViewType(): string {
    return THEME_EDITOR_VIEW;
  }

  getDisplayText(): string {
    const theme = this.draft?.theme;
    if (!theme) return "Theme editor";
    return `${theme.name || "Untitled theme"}${this.draft?.dirty ? " •" : ""}`;
  }

  getIcon(): string {
    return "palette";
  }

  getState(): Record<string, unknown> {
    return { ...super.getState(), themeId: this.themeId };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const id = typeof state === "object" && state !== null ? (state as Record<string, unknown>).themeId : undefined;
    if (typeof id === "string" && id !== this.themeId) {
      this.themeId = id;
      this.openTheme();
    }
    await super.setState(state, result);
  }

  async onOpen(): Promise<void> {
    this.openTheme();
    await Promise.resolve();
  }

  async onClose(): Promise<void> {
    this.observer?.disconnect();
    if (this.galleryTimer !== null) window.clearTimeout(this.galleryTimer);
    if (this.draft?.dirty) new Notice(`Unsaved changes to "${this.draft.theme.name}" discarded.`);
    this.preview?.destroy();
    this.preview = null;
    await Promise.resolve();
  }

  /** The stored theme of this view, or undefined (deleted, or not yet set). */
  private stored(): PdfTheme | undefined {
    return this.plugin.settings.themes.find((t) => t.id === this.themeId);
  }

  // --- Layout ----------------------------------------------------------------

  private openTheme(): void {
    this.preview?.destroy();
    this.preview = null;
    this.rows.clear();
    this.groups.clear();
    this.observer?.disconnect();
    this.galleryRows = [];
    this.built = this.building = null;
    const root = this.contentEl;
    root.empty();
    root.addClass("rhino-theme-editor");
    const theme = this.stored();
    if (!theme) {
      this.draft = null;
      root.createDiv({
        cls: "rhino-editor-empty",
        text: this.themeId ? "This theme no longer exists." : "No theme open. Use the command \"Edit a theme\".",
      });
      this.refreshHeader();
      return;
    }
    this.draft = new ThemeDraft(theme);

    const side = root.createDiv({ cls: "rhino-editor-side" });
    this.buildToolbar(side);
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
      placeholder: "Building the specimen…",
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
    if (this.toolbar && d) {
      this.toolbar.title.setText(d.dirty ? `${d.theme.name} (unsaved)` : d.theme.name);
      this.toolbar.save.disabled = !d.dirty;
      this.toolbar.revert.disabled = !d.dirty;
      this.toolbar.undo.disabled = !d.canUndo;
      this.toolbar.redo.disabled = !d.canRedo;
    }
    // Not in the 1.13 typings: the tab's title follows getDisplayText().
    (this.leaf as unknown as { updateHeader?: () => void }).updateHeader?.();
  }

  private buildInspector(parent: HTMLElement): void {
    EDITOR_GROUPS.forEach((group, i) => {
      const details = parent.createEl("details", { cls: "rhino-editor-group" });
      if (i === 0) details.open = true;
      details.createEl("summary", { text: group.heading ?? "Theme" });
      this.groups.set(group.heading, details);
      const body = details.createDiv({ cls: "rhino-editor-group-body" });
      if (group.desc) body.createEl("p", { cls: "setting-item-description", text: group.desc });
      if (i === 0) this.textRow(body, details, "name", "Theme name");
      for (const key of group.fields) this.fieldRow(body, details, key);
    });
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
    const parsed = parseFieldInput(key, raw);
    errorEl?.setText("error" in parsed ? parsed.error : "");
    if ("error" in parsed || !this.draft) return false;
    if (this.draft.set(key, parsed.value)) this.changed();
    return true;
  }

  private track(key: DraftKey, setting: Setting, group: HTMLDetailsElement, refresh: () => void): void {
    this.rows.set(key, { settingEl: setting.settingEl, group, refresh });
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
        if (this.commit(key, value)) this.rows.get(key)?.refresh();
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
    const assets = await this.assets.get(theme, false);
    return buildSpecimen(theme, assets);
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

  private refreshRows(keys: DraftKey[]): void {
    for (const key of keys) this.rows.get(key)?.refresh();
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
    if (draft.changedElsewhere(stored) && !(await confirm(this.app, `"${stored.name}" was changed in the settings since the editor opened it. Save the editor's version over it?`))) {
      return;
    }
    if (!draft.saveInto(this.plugin.settings.themes)) return;
    await this.plugin.saveSettings();
    this.refreshHeader();
    new Notice(`Theme "${draft.theme.name}" saved.`);
  }

  /** Click to select: open the group, bring the field into view. */
  private reveal(pick: Pick): void {
    const row = pick.field ? this.rows.get(pick.field) : undefined;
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

/** Yes or no, in a modal. */
function confirm(app: App, text: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answered = false;
    const modal = new Modal(app);
    modal.contentEl.createEl("p", { text });
    new Setting(modal.contentEl)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => modal.close()))
      .addButton((b) => b.setButtonText("Save").setDestructive().setCta().onClick(() => {
        answered = true;
        modal.close();
      }));
    modal.onClose = () => resolve(answered);
    modal.open();
  });
}
