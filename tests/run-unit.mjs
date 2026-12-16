// npm test: bundle the Node test files and run them. No browser needed.
import { spawnSync } from "child_process";
import { bundle } from "./bundle.mjs";

let status = 0;
for (const entry of ["unit.test.ts", "compat.test.ts", "ui.test.ts", "skill.test.ts"]) {
  const file = await bundle(entry, { mockObsidian: entry === "ui.test.ts" });
  const r = spawnSync(process.execPath, [file], { stdio: "inherit" });
  if (r.status !== 0) status = r.status ?? 1;
}
// The renderer outside Obsidian (src/core.ts), bundled for the browser.
const portable = spawnSync(process.execPath, [new URL("./portable.test.mjs", import.meta.url).pathname], { stdio: "inherit" });
if (portable.status !== 0) status = portable.status ?? 1;
process.exit(status);
