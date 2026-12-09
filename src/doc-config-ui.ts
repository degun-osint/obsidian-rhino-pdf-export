import { App, Setting, TFile } from "obsidian";
import type { DocConfig, PdfTheme } from "./types";
import { FIELDS, type DocField } from "./schema";
import { DOC_CONFIG_KEY, resolveTheme } from "./frontmatter";
import { frontmatterToString } from "./render";

export type { DocField } from "./schema";
/**
 * Per-export overrides being edited in the batch modal (a single note's
 * export is the theme editor: editor-view.ts).
 *
 * `edits` uses key presence, not truthiness: `{subtitle: ""}` deliberately
 * clears a subtitle the theme defines. `coverInfo` left undefined means
 * "inherit from frontmatter, then from the theme".
 */
export interface DocConfigState {
  edits: Partial<PdfTheme>;
  coverInfo?: string[];
}

export function createDocConfigState(): DocConfigState {
  return { edits: {} };
}

/** Frontmatter keys a note can offer to the cover info block. */
export function infoBlockCandidates(app: App, file: TFile): string[] {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter ?? {};
  return Object.keys(fm).filter(
    (k) => k !== DOC_CONFIG_KEY && frontmatterToString(fm[k]) !== ""
  );
}

interface RenderOpts {
  container: HTMLElement;
  baseTheme: PdfTheme;
  docConfig: DocConfig;
  state: DocConfigState;
  fields: readonly DocField[];
  onChange: () => void;
  /** Initial expanded state, so a re-render does not collapse the section. */
  open?: boolean;
  onToggle?: (open: boolean) => void;
}

/**
 * Render the collapsible "This document" section: the settings you want to
 * change right before exporting, without touching the theme.
 *
 * Each control displays the *resolved* value (theme, then frontmatter) and
 * writes into `state.edits` on change.
 */
export function renderDocConfigSection(opts: RenderOpts): void {
  const { container, baseTheme, docConfig, state, fields, onChange } = opts;

  const details = container.createEl("details", { cls: "rhino-doc-config" });
  details.open = opts.open ?? false;
  details.createEl("summary", { text: "This document" });
  const body = details.createDiv("rhino-doc-config-body");
  if (opts.onToggle) {
    details.addEventListener("toggle", () => opts.onToggle?.(details.open));
  }

  const resolved = resolveTheme(baseTheme, docConfig, state.edits);

  for (const field of fields) {
    const def = FIELDS[field];
    const ui: { label: string; desc?: string } = def.exportUi;
    const setting = new Setting(body).setName(ui.label);
    if (ui.desc) setting.setDesc(ui.desc);

    if (def.kind === "boolean") {
      setting.addToggle((t) => {
        t.setValue(resolved[field] as boolean).onChange((v) => {
          (state.edits as Record<string, unknown>)[field] = v;
          onChange();
        });
      });
    } else {
      setting.addText((t) => {
        t.setValue((resolved[field] as string) ?? "").onChange((v) => {
          // Assign unconditionally: an empty string is a valid override that
          // clears a value inherited from the theme.
          (state.edits as Record<string, unknown>)[field] = v;
          onChange();
        });
      });
    }
  }

}
