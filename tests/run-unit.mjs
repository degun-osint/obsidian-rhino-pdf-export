// npm test: bundle the Node test files and run them. No browser needed.
import { spawnSync } from "child_process";
import { bundle } from "./bundle.mjs";

let status = 0;
for (const entry of ["unit.test.ts", "compat.test.ts"]) {
  const file = await bundle(entry);
  const r = spawnSync(process.execPath, [file], { stdio: "inherit" });
  if (r.status !== 0) status = r.status ?? 1;
}
process.exit(status);
