// The settings tab and the "This document" section, driven in Node against the
// recording mock of `obsidian` (tests/mocks/obsidian.ts).
//
// The tab is declarative since 1.5.1 (Obsidian 1.13): its definitions are
// recorded as they are, render rows through the mock. Every control of a theme
// page is fed probe values the way Obsidian does it, `validate` first and
// `setControlValue` only if it accepts; what each one wrote into the theme,
// saved or refused is recorded too. Those effects are the ones 1.3.4 had,
// except the colors: a native color control only gives a hex value.
//
//   UPDATE_UI=1 npm test    # regenerate tests/ui/expected.json after an intended UI change
import { log, controls, buttons, Setting } from "obsidian";
import type { SettingControl, SettingDefinitionItem } from "obsidian";
import { ThemedPdfSettingTab, pageNames } from "../src/settings";
import { renderDocConfigSection, createDocConfigState } from "../src/doc-config-ui";
import { BATCH_FIELDS, type DocField } from "../src/schema";
import { sanitizeTheme, OVERRIDABLE_KEYS } from "../src/frontmatter";
import { BUILTIN_THEMES, createBlankTheme } from "../src/themes";
import type { PdfTheme } from "../src/types";
import * as fs from "fs";

console.warn = () => {};
const input = JSON.parse(fs.readFileSync(`${__dirname}/../compat/input-1.3.json`, "utf8")) as { themes: unknown[] };
const theme = sanitizeTheme(input.themes[0], createBlankTheme()).theme;

let saves = 0;
const plugin = {
  settings: { themes: [theme], lastUsedThemeId: "loud", lastOutputDir: "" },
  saveSettings: async () => { saves++; },
  manifest: { id: "rhino-pdf-export" },
};
// The settings window: what the tab calls on it, not in the typings.
const opened: unknown[] = [];
const app = { setting: { openPagePath: (tab: string, path: string[]) => opened.push([tab, path]), close: () => {} } };
const tab = new ThemedPdfSettingTab(app as never, plugin as never);

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const diff = (before: Record<string, unknown>, after: Record<string, unknown>) =>
  Object.fromEntries(Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map((k) => [k, clone(after[k])]));

/** Put `snap` back into `target` without replacing nested objects: handlers hold them. */
function restoreInPlace(target: Record<string, unknown>, snap: Record<string, unknown>) {
  for (const k of Object.keys(target)) if (!(k in snap)) delete target[k];
  for (const [k, v] of Object.entries(snap)) {
    const cur = target[k];
    if (v && typeof v === "object" && cur && typeof cur === "object" && Array.isArray(v) === Array.isArray(cur)) {
      if (Array.isArray(cur)) (cur as unknown[]).length = (v as unknown[]).length;
      restoreInPlace(cur as Record<string, unknown>, v as Record<string, unknown>);
    } else {
      target[k] = clone(v);
    }
  }
}

/** Feed every recorded control its probe values; return what each one did. */
function exercise(target: Record<string, unknown>) {
  const probes: Record<string, unknown[]> = {
    text: [" 7mm ", "red}", ""],
    textarea: [" a\nb "],
    toggle: [true, false],
    slider: [0.25, -30],
    dropdown: ["__last__"],
  };
  // The custom CSS refuses what could load something: one such value too,
  // without touching the other text areas' records.
  const cssProbes = [" a\nb ", ".a { background: url(https://x) }"];
  return controls.map((c) => {
    const values = (c.label === "Custom CSS" ? cssProbes : probes[c.kind] ?? []).map((p) =>
      p === "__last__" ? ((c.component.state.options as [string, string][]) ?? []).at(-1)?.[0] : p);
    return {
      control: `${c.kind} ${c.label}`,
      effects: values.map((v) => {
        const before = clone(target);
        const savesBefore = saves;
        c.onChange?.(v);
        const effect = { value: v, wrote: diff(before, target), saved: saves - savesBefore, invalid: c.component.inputEl.cls.set.has("rhino-invalid") };
        restoreInPlace(target, before);
        c.component.inputEl.cls.set.delete("rhino-invalid");
        return effect;
      }),
    };
  });
}

const out: Record<string, unknown> = {};
let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
}

// --- The tab's definitions ---------------------------------------------------

type Item = SettingDefinitionItem & Record<string, unknown>;
type RenderRow = (setting: Setting, group: unknown) => void | (() => void);
(globalThis as unknown as { window?: unknown }).window ??= globalThis;

/** Run a render row against a mock Setting; return what it logged and its cleanup. */
function renderRow(item: Item) {
  const from = log.length;
  const setting = new Setting((globalThis as unknown as { createDiv: () => never }).createDiv());
  // Obsidian names and describes the row from its definition before render().
  setting.setName(item.name as string);
  if (typeof item.desc === "string") setting.setDesc(item.desc);
  const cleanup = (item.render as RenderRow)(setting, null);
  return { logged: clone(log.slice(from)), cleanup, setting };
}

/** The definitions as data: functions become what they are, render rows what they draw. */
function describe(item: Item): unknown {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (k === "items") out.items = (v as Item[]).map(describe);
    else if (k === "render") out.render = renderRow(item).logged;
    else if (k === "control") {
      const { validate, ...rest } = v as SettingControl & { validate?: unknown };
      out.control = validate ? { ...rest, validate: true } : rest;
    } else if (k === "addItem") out.addItem = (v as { name: string }).name;
    else out[k] = typeof v === "function" ? "fn" : v;
  }
  return out;
}

const defs = tab.getSettingDefinitions() as Item[];
log.length = 0;
controls.length = 0;
buttons.length = 0;
out.list = defs.map(describe);

/** Every item of a page, flattened out of its groups. */
const pageItems = (page: Item) => (page.items as Item[]).flatMap((g) => ("type" in g && g.type === "group" ? (g.items as Item[]) : [g]));
// The theme pages sit in a hidden group; each list row's Edit opens its page.
const page = defs.flatMap((d) => ("type" in d && d.type === "group" ? (d.items as Item[]) : [d]))
  .find((i) => "type" in i && i.type === "page") as Item;
{
  const list = defs.find((d) => "type" in d && d.type === "list") as Item;
  buttons.length = 0;
  renderRow((list.items as Item[])[0]);
  void buttons.find((b) => b.label === "Edit")?.onClick?.();
  check("settings: a theme's Edit opens its page", JSON.stringify(opened) === JSON.stringify([["rhino-pdf-export", [page.name]]]), JSON.stringify(opened));
}

// Feed each control of the theme page its probes, the way Obsidian does.
const target = theme as unknown as Record<string, unknown>;
const probes: Record<string, unknown[]> = {
  text: [" 7mm ", "red}", ""],
  textarea: [" a\nb "],
  toggle: [true, false],
  slider: [0.25, -30],
  color: ["#123456"],
};
const cssProbes = [" a\nb ", ".a { background: url(https://x) }"];
const editorEffects: unknown[] = [];
for (const item of pageItems(page)) {
  if (item.render) {
    // Render rows draw their own inputs (margins, embedded fonts): fed through
    // their change handlers, as before.
    controls.length = 0;
    renderRow(item);
    if (item.name !== "Theme") editorEffects.push(...exercise(target));
    continue;
  }
  const control = item.control as (SettingControl & { validate?: (v: unknown) => string | void; options?: Record<string, string> }) | undefined;
  if (!control) continue;
  const values = item.name === "Custom CSS" ? cssProbes
    : control.type === "dropdown" ? [Object.keys(control.options ?? {}).at(-1)]
    : probes[control.type] ?? [];
  editorEffects.push({
    control: `${control.type} ${item.name}`,
    effects: values.map((v) => {
      const before = clone(target);
      const savesBefore = saves;
      const error = control.validate?.(v as never);
      if (!error) tab.setControlValue(control.key, v);
      const effect = { value: v, wrote: diff(before, target), saved: saves - savesBefore, invalid: !!error };
      restoreInPlace(target, before);
      return effect;
    }),
  });
}
out.editorEffects = editorEffects;

// Never update() while a page is open: Obsidian finds the open page again by
// its name, and a renamed theme left an empty page. A change on the page marks
// the list stale; the first row's cleanup, run when the page is left, updates.
// Run last: it renames and deletes the theme the records above are about.
// Obsidian 1.13 identifies a page by its name: two themes named alike shared
// one, and the second page edited the first theme. A page without a name is
// not shown.
{
  const named = (...names: string[]) => names.map((name) => ({ ...theme, name }));
  const got = pageNames(named("A", "A", "", " ", "A (2)", "Untitled theme"));
  check("settings: page names are unique, never empty",
    JSON.stringify(got) === JSON.stringify(["A", "A (2)", "Untitled theme", "Untitled theme (2)", "A (2) (2)", "Untitled theme (3)"]), JSON.stringify(got));
}

async function staleListChecks() {
  const calls = (tab as unknown as { calls: { update: number; refreshDomState: number } }).calls;
  calls.update = 0;
  const themes = plugin.settings.themes;
  const named = { ...theme };
  tab.setControlValue(`${theme.id}:name`, "Renamed");
  const actions = pageItems(page).find((i) => i.name === "Theme") as Item;
  buttons.length = 0;
  const { cleanup } = renderRow(actions);
  const del = buttons.find((b) => b.label === "trash");
  await del?.onClick?.();
  const noUpdateOnPage = calls.update === 0 && plugin.settings.themes.length === themes.length - 1 && calls.refreshDomState === 1;
  check("settings: a page changes and deletes without update()", noUpdateOnPage, JSON.stringify(calls));
  (cleanup as () => void)();
  await new Promise((r) => setTimeout(r, 0));
  check("settings: leaving the page updates the list once", calls.update === 1, JSON.stringify(calls));
  (cleanup as () => void)();
  await new Promise((r) => setTimeout(r, 0));
  check("settings: and not again", calls.update === 1, JSON.stringify(calls));

  // A change made outside the tab (theme editor, export window) redraws the
  // list, but never over an open theme page: once it is left.
  calls.update = 0;
  tab.themesChanged();
  check("settings: a change made elsewhere redraws the list", calls.update === 1, JSON.stringify(calls));
  const open = renderRow(actions);
  (open.setting.settingEl as unknown as { isConnected: boolean }).isConnected = true;
  tab.themesChanged();
  check("settings: not over an open theme page", calls.update === 1, JSON.stringify(calls));
  (open.cleanup as () => void)();
  await new Promise((r) => setTimeout(r, 0));
  check("settings: once the page is left", calls.update === 2, JSON.stringify(calls));

  // Obsidian keys a row by its name: the list's rows are unique too.
  plugin.settings.themes = [theme, { ...theme, id: "custom-twin" }];
  const list = (tab.getSettingDefinitions() as Item[]).find((d) => "type" in d && d.type === "list") as Item;
  const rowNames = (list.items as Item[]).map((i) => i.name);
  check("settings: custom theme rows have unique names", new Set(rowNames).size === 2, JSON.stringify(rowNames));
  plugin.settings.themes = themes;
  Object.assign(theme, named);
}

// "This document" section, with the single-note and the batch field lists.
// The single note's export is the theme editor now: the batch modal only.
const docLists: Record<string, readonly DocField[]> = { batch: BATCH_FIELDS };
for (const [name, fields] of Object.entries(docLists)) {
  log.length = 0;
  controls.length = 0;
  const state = createDocConfigState();
  const container = (globalThis as unknown as { createDiv: () => HTMLElement }).createDiv();
  renderDocConfigSection({
    container, baseTheme: theme,
    docConfig: { overrides: { subtitle: "Du frontmatter" }, ignoredKeys: [] },
    state, fields, onChange: () => { saves++; },
  });
  out[`doc-${name}`] = clone(log);
  out[`doc-${name}-effects`] = exercise(state.edits as Record<string, unknown>);
}

// Key order of the shipped themes and of a blank one: it is the order of the
// JSON export and of the themes file.
out.builtins = BUILTIN_THEMES;
out.blank = { ...createBlankTheme(), id: "custom-<time>" } satisfies PdfTheme;
out.overridableKeys = OVERRIDABLE_KEYS;

function report() {
  const actual = JSON.stringify(out, null, 1) + "\n";
  const expectedFile = `${__dirname}/../ui/expected.json`;
  if (process.env.UPDATE_UI) {
    fs.writeFileSync(expectedFile, actual);
    console.log("UPDATED  ui: expected.json");
  } else {
    const expected = fs.readFileSync(expectedFile, "utf8");
    const a = actual.split("\n"), e = expected.split("\n");
    const at = e.findIndex((line, i) => line !== a[i]);
    const ok = at < 0 && a.length === e.length;
    if (!ok) failures++;
    console.log(`${ok ? "PASS" : "FAIL"}  ui: settings tab and "This document" section unchanged` +
      (ok ? "" : `  -> line ${at + 1}:\n        expected: ${e[at]}\n        actual:   ${a[at]}`));
  }
  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exitCode = failures === 0 ? 0 : 1;
}

void staleListChecks().then(report);
