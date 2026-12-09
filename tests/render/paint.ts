// The live preview's in-place script for the pa/pd fixtures (see fixtures.ts),
// from the current src/ only: --against builds fixtures.ts from an older src/,
// which may have no theme-style.ts.
import { applyThemeStyleScript, paintStyle } from "../../src/theme-style";
import type { PdfTheme } from "../../src/types";
import * as fs from "fs";

const dir = `${__dirname}/render`;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".paint-theme.json"))) {
  const theme = JSON.parse(fs.readFileSync(`${dir}/${file}`, "utf8")) as PdfTheme;
  fs.writeFileSync(`${dir}/${file.replace(".paint-theme.json", ".paint.js")}`, applyThemeStyleScript(paintStyle(theme)));
}
