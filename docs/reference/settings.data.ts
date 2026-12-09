// Builds the settings reference from the plugin's own field registry, so the
// page cannot drift from what the plugin accepts.
import { EDITOR_GROUPS, FIELDS, type FieldDef } from "../../src/schema";

export interface SettingRow {
  key: string;
  label: string;
  desc: string;
  kind: string;
  values: string;
  default: string;
  note: boolean;
}

export interface SettingGroup {
  heading: string;
  desc: string;
  rows: SettingRow[];
}

const KIND: Record<FieldDef["kind"], string> = {
  text: "text",
  color: "color",
  length: "CSS length",
  font: "font stack",
  lang: "language tag",
  css: "stylesheet",
  boolean: "on / off",
  number: "number",
  enum: "choice",
  margins: "four lengths",
  keyList: "frontmatter keys",
  fonts: "font files",
};

function showDefault(f: FieldDef): string {
  const d = f.default as unknown;
  if (f.kind === "margins") {
    const m = d as Record<string, string>;
    return `top ${m.top}, right ${m.right}, bottom ${m.bottom}, left ${m.left}`;
  }
  if (Array.isArray(d)) return d.length ? d.join(", ") : "none";
  if (typeof d === "boolean") return d ? "on" : "off";
  if (d === "") return "empty";
  return String(d);
}

function showValues(f: FieldDef): string {
  if (f.kind === "enum") return f.values.join(", ");
  if (f.kind === "number") return `${f.min} to ${f.max}`;
  return "";
}

export default {
  watch: ["../../src/schema.ts"],
  load(): SettingGroup[] {
    return EDITOR_GROUPS.map((g) => ({
      heading: g.heading ?? "General",
      desc: g.desc ?? "",
      rows: g.fields.map((key) => {
        const f = FIELDS[key] as FieldDef;
        return {
          key,
          label: f.ui.label,
          desc: f.ui.desc ?? "",
          kind: KIND[f.kind],
          values: showValues(f),
          default: showDefault(f),
          note: !!f.doc,
        };
      }),
    }));
  },
};
