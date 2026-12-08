// The theme editor and the "This document" section, driven in Node against the
// recording mock of `obsidian` (tests/mocks/obsidian.ts). Records every setting
// (name, description, class, controls and their state) and what each control
// writes into the theme when fed probe values: trimmed or not, rejected or not,
// saved or not. tests/ui/expected.json is that record as 1.3.4 produced it.
// Generating the editor from the field registry must leave it unchanged.
//
//   UPDATE_UI=1 npm test    # regenerate tests/ui/expected.json after an intended UI change
import { log, controls, buttons } from "obsidian";
import { ThemedPdfSettingTab } from "../src/settings";
import { renderDocConfigSection, createDocConfigState } from "../src/doc-config-ui";
import { MODAL_FIELDS, BATCH_FIELDS, type DocField } from "../src/schema";
import { sanitizeTheme, OVERRIDABLE_KEYS } from "../src/frontmatter";
import { BUILTIN_THEMES, createBlankTheme } from "../src/themes";
import type { PdfTheme } from "../src/types";
import * as fs from "fs";

console.warn = () => {};
const input = JSON.parse(fs.readFileSync(`${__dirname}/../compat/input-1.3.json`, "utf8")) as { themes: unknown[] };
const theme = sanitizeTheme(input.themes[0], createBlankTheme()).theme;

let saves = 0;
const plugin = { settings: { themes: [theme], lastUsedThemeId: "loud", lastOutputDir: "" }, saveSettings: async () => { saves++; } };
const tab = new ThemedPdfSettingTab({} as never, plugin as never);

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

// Theme list.
tab.display();
out.list = clone(log);

// Theme editor, opened the way a user does: the "Edit" button of the theme row.
log.length = 0;
controls.length = 0;
const edit = buttons.find((b) => b.label === "Edit");
void edit?.onClick?.();
out.editor = clone(log);
out.editorEffects = exercise(theme as unknown as Record<string, unknown>);

// "This document" section, with the single-note and the batch field lists.
const docLists: Record<string, readonly DocField[]> = { modal: MODAL_FIELDS, batch: BATCH_FIELDS };
for (const [name, fields] of Object.entries(docLists)) {
  log.length = 0;
  controls.length = 0;
  const state = createDocConfigState();
  const container = (globalThis as unknown as { createDiv: () => HTMLElement }).createDiv();
  renderDocConfigSection({
    container, app: {} as never, file: null, baseTheme: theme,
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

const actual = JSON.stringify(out, null, 1) + "\n";
const expectedFile = `${__dirname}/../ui/expected.json`;
let failures = 0;
if (process.env.UPDATE_UI) {
  fs.writeFileSync(expectedFile, actual);
  console.log("UPDATED  ui: expected.json");
} else {
  const expected = fs.readFileSync(expectedFile, "utf8");
  const a = actual.split("\n"), e = expected.split("\n");
  const at = e.findIndex((line, i) => line !== a[i]);
  const ok = at < 0 && a.length === e.length;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ui: theme editor and "This document" section unchanged` +
    (ok ? "" : `  -> line ${at + 1}:\n        expected: ${e[at]}\n        actual:   ${a[at]}`));
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
