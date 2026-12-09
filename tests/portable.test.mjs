// npm test: the renderer runs outside Obsidian. src/core.ts is bundled for the
// browser, as the theme editor's site will; any module it reaches that only
// Obsidian, Electron or Node provide fails the build, and the bundle must not
// read `process` or call `require` at runtime (the defines replace
// process.env.* at build time, as in the plugin).
import esbuild from "esbuild";
import { bundleDefines } from "../scripts/defines.mjs";
import { testsDir } from "./bundle.mjs";

const HOST_ONLY = /^(obsidian|electron|fs|path|os|url|zlib|crypto|child_process|node:.*|@codemirror\/.*|@lezer\/.*)$/;
let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  -> ${detail}`}`);
};

const reached = [];
const result = await esbuild.build({
  entryPoints: [`${testsDir}../src/core.ts`],
  bundle: true,
  platform: "browser",
  format: "esm",
  write: false,
  logLevel: "silent",
  define: bundleDefines("test"),
  loader: { ".css": "text", ".txt": "text" },
  plugins: [{
    name: "host-only",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (!HOST_ONLY.test(args.path)) return undefined;
        reached.push(`${args.path} (from ${args.importer.replace(/^.*\/src\//, "src/")})`);
        return { path: args.path, external: true };
      });
    },
  }],
}).catch((e) => ({ errors: e.errors ?? [e], outputFiles: [] }));

check("portable: src/core.ts bundles for the browser", result.errors.length === 0, JSON.stringify(result.errors?.map((e) => e.text ?? String(e))));
check("portable: no Obsidian, Electron or Node module reached", reached.length === 0, reached.join(", "));
const code = result.outputFiles[0]?.text ?? "";
const runtime = [...code.matchAll(/\b(process\.[\w.]+|require\s*\(|Buffer\.|__dirname|__filename|global\.)/g)].map((m) => m[1]);
check("portable: no Node global at runtime (process, require, Buffer, __dirname, global)", code.length > 0 && runtime.length === 0, [...new Set(runtime)].join(", "));
check("portable: no paged.js in the core bundle", code.length > 0 && !code.includes("Paged.js"), `${Math.round(code.length / 1024)} KB`);
console.log(`      core bundle: ${Math.round(code.length / 1024)} KB`);

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exitCode = failures === 0 ? 0 : 1;
