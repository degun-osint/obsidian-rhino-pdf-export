// Bundle a test entry against the plugin's real sources, with the same
// `define`s as the production build, into tests/out/. Returns the bundle path.
import esbuild from "esbuild";
import { mkdirSync } from "fs";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { bundleDefines } from "../scripts/defines.mjs";
import { pdfLibSource } from "../scripts/pdf-lib-source.mjs";

export const testsDir = fileURLToPath(new URL(".", import.meta.url));
export const outDir = testsDir + "out/";
const repoSrc = resolve(testsDir, "../src") + "/";

/**
 * `opts.srcRoot` swaps the plugin sources for another copy (a checkout of a
 * reference commit, see `--against` in render/run.mjs): the test entry stays
 * the current one, only `src/` is replaced. `opts.defines` goes with it, since
 * the build constants are those of that commit.
 */
export async function bundle(entry, { outdir = outDir, srcRoot, defines, mockObsidian = false } = {}) {
  mkdirSync(outdir, { recursive: true });
  const name = entry.replace(/^.*\//, "").replace(/\.ts$/, "");
  const outfile = `${outdir}${name}.cjs`;
  const swapSrc = {
    name: "swap-src",
    setup(build) {
      build.onResolve({ filter: /\/src\// }, (args) => {
        const abs = resolve(args.resolveDir, args.path);
        if (!abs.startsWith(repoSrc)) return undefined;
        // The test host's setup (tests/dom-setup.mjs), not the code under
        // test: always the current one, which a reference may not have.
        if (abs.replace(/\.ts$/, "") === `${repoSrc}dom-helpers`) return undefined;
        return build.resolve("./" + abs.slice(repoSrc.length), { resolveDir: srcRoot, kind: args.kind });
      });
    },
  };
  await esbuild.build({
    entryPoints: [testsDir + entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile,
    logLevel: "error",
    // The tested modules only use `obsidian` for types; nothing loads at runtime.
    // `mockObsidian` swaps in tests/mocks/obsidian.ts, for tests that drive UI code.
    // jsdom (tests/dom-setup.mjs) is loaded from node_modules, not bundled.
    external: mockObsidian ? ["electron", "jsdom"] : ["obsidian", "electron", "jsdom"],
    alias: mockObsidian ? { obsidian: testsDir + "mocks/obsidian.ts" } : {},
    define: defines ?? bundleDefines("test"),
    loader: { ".css": "text", ".txt": "text" },
    plugins: srcRoot ? [pdfLibSource, swapSrc] : [pdfLibSource],
  });
  return outfile;
}
