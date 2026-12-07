// Bundle a test entry against the plugin's real sources, with the same
// `define`s as the production build, into tests/out/. Returns the bundle path.
import esbuild from "esbuild";
import { mkdirSync } from "fs";
import { fileURLToPath } from "url";
import { bundleDefines } from "../scripts/defines.mjs";

export const testsDir = fileURLToPath(new URL(".", import.meta.url));
export const outDir = testsDir + "out/";

export async function bundle(entry) {
  mkdirSync(outDir, { recursive: true });
  const name = entry.replace(/^.*\//, "").replace(/\.ts$/, "");
  const outfile = `${outDir}${name}.cjs`;
  await esbuild.build({
    entryPoints: [testsDir + entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile,
    logLevel: "error",
    // The tested modules only use `obsidian` for types; nothing loads at runtime.
    external: ["obsidian", "electron"],
    define: bundleDefines("test"),
  });
  return outfile;
}
