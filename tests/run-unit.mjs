// npm test: bundle tests/unit.test.ts and run it. No browser needed.
import { spawnSync } from "child_process";
import { bundle } from "./bundle.mjs";

const file = await bundle("unit.test.ts");
const { status } = spawnSync(process.execPath, [file], { stdio: "inherit" });
process.exit(status ?? 1);
