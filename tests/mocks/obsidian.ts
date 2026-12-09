// A recording stand-in for the `obsidian` module, enough to drive the settings
// tab and the "This document" section in Node (tests/ui.test.ts). Every element,
// setting and control logs what it was given into `log`; controls keep their
// change handler in `controls` so the test can feed them values.

type Handler = (v: unknown) => unknown;

export const log: unknown[] = [];
export const controls: { kind: string; label: string; onChange?: Handler; component: MockComponent }[] = [];
export const buttons: { label: string; onClick?: () => unknown }[] = [];

class MockClassList {
  set = new Set<string>();
  toJSON() { return [...this.set].sort(); }
}

export class MockElement {
  tag: string;
  cls = new MockClassList();
  text?: string;
  open = false;
  /** Off screen unless a test says otherwise: rows are drawn and dropped. */
  isConnected = false;
  children: MockElement[] = [];
  type = "text";
  rows?: number;
  constructor(tag: string, opts: { text?: string; cls?: string } = {}) {
    this.tag = tag;
    if (opts.text) this.text = opts.text;
    if (opts.cls) opts.cls.split(" ").forEach((c) => this.cls.set.add(c));
  }
  createEl(tag: string, opts: { text?: string; cls?: string } = {}): MockElement {
    const el = new MockElement(tag, opts);
    this.children.push(el);
    log.push({ el: tag, ...opts });
    return el;
  }
  createDiv(o?: string | { cls?: string; text?: string }) { return this.createEl("div", typeof o === "string" ? { cls: o } : o); }
  setText(text: string) { this.text = text; log.push({ setText: text }); }
  createSpan(opts: { cls?: string } = {}) { return this.createEl("span", opts); }
  empty() { this.children = []; log.push({ empty: true }); }
  prepend(el: MockElement) { this.children.unshift(el); }
  addEventListener() {}
  dispatchEvent() { return true; }
  setCssStyles(s: Record<string, string>) { log.push({ css: s }); }
  addClass(c: string) { this.cls.set.add(c); }
  toggleClass(c: string, on: boolean) { if (on) this.cls.set.add(c); else this.cls.set.delete(c); }
}

const g = globalThis as unknown as Record<string, unknown>;
g.createEl = (tag: string, opts?: { text?: string; cls?: string }) => new MockElement(tag, opts);
g.createSpan = (opts?: { cls?: string }) => new MockElement("span", opts);
g.createDiv = (cls?: string) => new MockElement("div", { cls });

class MockComponent {
  state: Record<string, unknown> = {};
  inputEl = new MockElement("input");
  handler?: Handler;
  constructor(public kind: string) {}
  private set(k: string, v: unknown) { this.state[k] = v; return this; }
  setPlaceholder(v: string) { return this.set("placeholder", v); }
  setValue(v: unknown) { return this.set("value", v); }
  getValue() { return this.state.value; }
  setLimits(min: number, max: number, step: number) { return this.set("limits", [min, max, step]); }
  setDynamicTooltip() { return this.set("dynamicTooltip", true); }
  addOption(value: string, label: string) {
    ((this.state.options ??= []) as unknown[]).push([value, label]);
    return this;
  }
  setButtonText(v: string) { return this.set("text", v); }
  setIcon(v: string) { return this.set("icon", v); }
  setTooltip(v: string) { return this.set("tooltip", v); }
  setWarning() { return this.set("warning", true); }
  setDestructive() { return this.set("destructive", true); }
  setCta() { return this.set("cta", true); }
  setDisabled(v: boolean) { return this.set("disabled", v); }
  onChange(fn: Handler) { this.handler = fn; return this; }
  onClick(fn: Handler) { this.handler = fn; return this; }
  toJSON() {
    return { kind: this.kind, ...this.state, inputType: this.inputEl.type, rows: this.inputEl.rows, cls: this.inputEl.cls };
  }
}
export type { MockComponent };
export class TextComponent extends MockComponent {}
export class DropdownComponent extends MockComponent {}

export class Setting {
  settingEl = new MockElement("div");
  nameEl = new MockElement("div");
  descEl = new MockElement("div");
  controlEl = new MockElement("div");
  private entry: Record<string, unknown> = { setting: [] as unknown[] };
  private label = "";
  constructor(_container: MockElement) { log.push(this.entry); }
  private rec(op: string, v?: unknown) { (this.entry.setting as unknown[]).push(v === undefined ? op : [op, v]); return this; }
  setName(v: string) { this.label = v; return this.rec("name", v); }
  setDesc(v: string) { return this.rec("desc", v); }
  setClass(v: string) { return this.rec("class", v); }
  setHeading() { return this.rec("heading"); }
  private add(kind: string, cb: (c: MockComponent) => void) {
    const c = new MockComponent(kind);
    cb(c);
    (this.entry.setting as unknown[]).push(c);
    if (kind === "button" || kind === "extraButton") {
      buttons.push({ label: String(c.state.text ?? c.state.icon), onClick: c.handler as () => unknown });
    } else {
      controls.push({ kind, label: this.label, onChange: c.handler, component: c });
    }
    return this;
  }
  addText(cb: (c: MockComponent) => void) { return this.add("text", cb); }
  addTextArea(cb: (c: MockComponent) => void) { return this.add("textarea", cb); }
  addToggle(cb: (c: MockComponent) => void) { return this.add("toggle", cb); }
  addSlider(cb: (c: MockComponent) => void) { return this.add("slider", cb); }
  addDropdown(cb: (c: MockComponent) => void) { return this.add("dropdown", cb); }
  addButton(cb: (c: MockComponent) => void) { return this.add("button", cb); }
  addExtraButton(cb: (c: MockComponent) => void) { return this.add("extraButton", cb); }
}

export class PluginSettingTab {
  containerEl = new MockElement("div");
  /** Calls of update() and refreshDomState(), for the test to read. */
  calls = { update: 0, refreshDomState: 0 };
  constructor(public app: unknown, public plugin: unknown) {}
  update() { this.calls.update++; }
  refreshDomState() { this.calls.refreshDomState++; }
}

export class Notice {
  constructor(message: string) { log.push({ notice: message }); }
  hide() {}
}

export class App {}
export class TFile {}
export class TFolder {}
export class TAbstractFile {}
export class Modal { constructor(public app: unknown) {} open() {} close() {} }
export class AbstractInputSuggest<T> { constructor(_app: unknown, _el: unknown) { void (null as T | null); } }
export class FuzzySuggestModal<T> extends Modal { void?: T }
export class FileSystemAdapter {}
export class Plugin {}
export class MarkdownRenderer {}
export class Component {}
export function normalizePath(p: string) { return p; }
