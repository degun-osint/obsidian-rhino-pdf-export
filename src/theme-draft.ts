/**
 * The theme editor's working copy: what the controls change, what Undo and
 * Redo walk through, what Save hands back. No Obsidian import: tested in Node.
 *
 * The draft is a deep copy. The settings tab's margin and font rows change
 * objects in place; on a shallow copy they would reach the stored theme, and
 * the next saveSettings() (an export saving the last theme used) would write
 * an edit the user never saved.
 */
import type { PdfTheme } from "./types";
import type { ThemeKey } from "./schema";

/** A theme value the editor writes: every registry field, and the name. */
export type DraftKey = ThemeKey | "name";

interface Step {
  /** Values before and after, per key, deep copies. */
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  /** When the step was last extended: keystrokes of one field merge. */
  at: number;
  /** A sealed step never takes another edit (Revert, Undo, a blur). */
  sealed: boolean;
}

/** Edits of one field closer than this make one undo step. */
export const MERGE_MS = 1000;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class ThemeDraft {
  private base: PdfTheme;
  private draft: PdfTheme;
  private done: Step[] = [];
  private undone: Step[] = [];

  /** `now` for the tests; Date.now otherwise. */
  constructor(stored: PdfTheme, private now: () => number = Date.now) {
    this.base = clone(stored);
    this.draft = clone(stored);
  }

  /** The draft as it stands. Read only: change it through set(). */
  get theme(): Readonly<PdfTheme> {
    return this.draft;
  }

  get id(): string {
    return this.draft.id;
  }

  /** The draft differs from what was opened or last saved. */
  get dirty(): boolean {
    return !same(this.draft, this.base);
  }

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  private read(key: DraftKey): unknown {
    return (this.draft as unknown as Record<string, unknown>)[key];
  }

  private write(values: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(values)) (this.draft as unknown as Record<string, unknown>)[key] = clone(value);
  }

  /**
   * Set one value (already parsed: parseFieldInput). Returns false when it
   * changes nothing. A new edit drops the redo branch.
   */
  set(key: DraftKey, value: unknown): boolean {
    const before = this.read(key);
    if (same(before, value)) return false;
    const top = this.done[this.done.length - 1];
    const t = this.now();
    const keys = top ? Object.keys(top.after) : [];
    if (top && !top.sealed && keys.length === 1 && keys[0] === key && t - top.at < MERGE_MS) {
      top.after[key] = clone(value);
      top.at = t;
      // Typed back to where it started: the step is gone.
      if (same(top.before[key], value)) this.done.pop();
    } else {
      this.done.push({ before: { [key]: clone(before) }, after: { [key]: clone(value) }, at: t, sealed: false });
    }
    this.undone = [];
    this.write({ [key]: value });
    return true;
  }

  /**
   * Set several values as one sealed step (a generated palette): one Undo
   * takes them all back. Returns the keys that changed.
   */
  setMany(values: Partial<Record<DraftKey, unknown>>): DraftKey[] {
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values)) {
      if (same(this.read(key as DraftKey), value)) continue;
      before[key] = clone(this.read(key as DraftKey));
      after[key] = clone(value);
    }
    if (Object.keys(after).length === 0) return [];
    this.done.push({ before, after, at: this.now(), sealed: true });
    this.undone = [];
    this.write(after);
    return Object.keys(after) as DraftKey[];
  }

  /** The next edit starts a step of its own (a control lost focus). */
  seal(): void {
    const top = this.done[this.done.length - 1];
    if (top) top.sealed = true;
  }

  /** Undo the last step; the keys it changed, or [] when there is none. */
  undo(): DraftKey[] {
    const step = this.done.pop();
    if (!step) return [];
    step.sealed = true;
    this.write(step.before);
    this.undone.push(step);
    return Object.keys(step.before) as DraftKey[];
  }

  redo(): DraftKey[] {
    const step = this.undone.pop();
    if (!step) return [];
    this.write(step.after);
    this.done.push(step);
    return Object.keys(step.after) as DraftKey[];
  }

  /** Back to what was opened or last saved, as one step: Undo brings the edits back. */
  revert(): DraftKey[] {
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const key of Object.keys(this.base) as DraftKey[]) {
      const value = (this.base as unknown as Record<string, unknown>)[key];
      if (!same(this.read(key), value)) {
        before[key] = clone(this.read(key));
        after[key] = clone(value);
      }
    }
    if (Object.keys(after).length === 0) return [];
    this.done.push({ before, after, at: this.now(), sealed: true });
    this.undone = [];
    this.write(after);
    return Object.keys(after) as DraftKey[];
  }

  /** What was opened or last saved: what Revert goes back to. */
  get saved(): Readonly<PdfTheme> {
    return this.base;
  }

  /**
   * The draft was saved elsewhere than by saveInto (exporting a note: to the
   * note, or a part of it to the theme): it becomes what Revert goes back to.
   * Undo keeps its steps.
   */
  markSaved(): void {
    this.base = clone(this.draft);
  }

  /**
   * The stored theme changed since the draft was opened or saved (the
   * settings tab writes in place). Save would overwrite that change.
   */
  changedElsewhere(stored: PdfTheme): boolean {
    return !same(stored, this.base);
  }

  /**
   * Write the draft into the stored theme of its id, and make it the new
   * base. In place: a settings page still open on that theme holds the
   * object, and its font rows the list of fonts; a new object would leave
   * them writing to one nobody saves. False when no theme has that id any
   * more (deleted meanwhile): nothing is written.
   */
  saveInto(themes: PdfTheme[]): boolean {
    const stored = themes.find((t) => t.id === this.draft.id) as unknown as Record<string, unknown> | undefined;
    if (!stored) return false;
    for (const [key, value] of Object.entries(clone(this.draft))) {
      const old = stored[key];
      if (Array.isArray(old) && Array.isArray(value)) old.splice(0, old.length, ...(value as unknown[]));
      else stored[key] = value;
    }
    this.base = clone(this.draft);
    return true;
  }
}
