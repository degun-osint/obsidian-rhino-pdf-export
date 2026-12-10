import esbuild from "esbuild";
import { readFileSync } from "fs";
import { bundleDefines } from "./scripts/defines.mjs";
import { pdfLibSource } from "./scripts/pdf-lib-source.mjs";

const prod = process.argv[2] === "production";
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));

// Legal notice kept at the top of the distributed bundle (MIT and the OFL both
// require the copyright notices of redistributed works to travel with them).
const banner = `/*!
 * Rhino PDF Export for Obsidian — GPL-3.0-only
 *
 * Bundled third-party libraries (MIT):
 *   paged.js v0.4.3 — Copyright (c) 2018 Adam Hyde — https://pagedjs.org
 *   pdf-lib v1.17.1 — Copyright (c) 2019 Andrew Dillon — https://github.com/Hopding/pdf-lib
 *
 * Bundled fonts (SIL Open Font License 1.1):
 *   Inter — Copyright (c) 2016 The Inter Project Authors — https://github.com/rsms/inter
 *   JetBrains Mono — Copyright 2020 The JetBrains Mono Project Authors — https://github.com/JetBrains/JetBrainsMono
 *   Archivo — Copyright 2020 The Archivo Project Authors — https://github.com/Omnibus-Type/Archivo
 *   Spectral — Copyright 2017 The Spectral Project Authors — https://github.com/productiontype/Spectral
 *
 * Full license texts: THIRD_PARTY_NOTICES.md
 */`;

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@electron/remote", "@codemirror/*", "@lezer/*", "fs", "path", "os", "url", "zlib"],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  banner: { js: banner },
  define: bundleDefines(manifest.version),
  // The print stylesheet (src/print.css) and paged.js (src/vendor/*.txt) are
  // strings in the bundle.
  loader: { ".css": "text", ".txt": "text" },
  // pdf-lib from its TypeScript sources: no ES5 helpers in the bundle.
  plugins: [pdfLibSource],
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}
