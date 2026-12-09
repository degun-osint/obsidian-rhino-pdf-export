// node tests/render/paint-coverage.mjs [pa pd]   (after npm run test:render -- pa pd)
//
// Does the in-place check of pa and pd see every paint field? For each one,
// pa-b with that field alone put back to its value in pa, rendered without
// patch, is compared with pa-b.pdf: the number of pages that differ. A field
// at zero in every fixture (BLIND) is not on any page in the B state, so a
// patch that failed to set it would pass unnoticed. Run it after adding a
// paint field; ~1 min.
import { readFileSync, writeFileSync, rmSync } from "fs";
import { withChrome } from "./chrome.mjs";
import { rasterize, diffPage } from "./pixels.mjs";
import { outDir } from "../bundle.mjs";

const dir = `${outDir}render`;
const names = process.argv.slice(2).length ? process.argv.slice(2) : ["pa", "pd"];
const result = {};
for (const name of names) {
  const a = readFileSync(`${dir}/${name}.html`, "utf8");
  const b = readFileSync(`${dir}/${name}-b.html`, "utf8");
  const style = JSON.parse(readFileSync(`${dir}/${name}.paint.js`, "utf8").match(/const s = (\{.*\}), r =/)[1]);
  const base = rasterize(`${dir}/${name}-b.pdf`);
  result[name] = {};
  await withChrome(async (browser) => {
    for (const k of [...Object.keys(style.vars), ...Object.keys(style.attrs)]) {
      let out;
      if (k.startsWith("--")) {
        const re = new RegExp(`(\\n  ${k}: )([^;]*);`);
        const av = a.match(re)?.[2], bv = b.match(re)?.[2];
        if (av === undefined || bv === undefined) { result[name][k] = "absent"; continue; }
        if (av === bv) { result[name][k] = "same value"; continue; }
        out = b.replace(re, `$1${av};`);
      } else {
        const re = new RegExp(` ${k}="([^"]*)"`);
        const av = a.match(re)?.[1];
        out = b.replace(re, ` ${k}="${av}"`);
      }
      const f = `${dir}/probe-${name}.html`;
      writeFileSync(f, out);
      const r = await browser.render(f, {});
      writeFileSync(`${dir}/probe-${name}.pdf`, r.pdf);
      const p = rasterize(`${dir}/probe-${name}.pdf`);
      let n = 0;
      for (let i = 0; i < Math.max(p.length, base.length); i++) if (diffPage(base[i], p[i])) n++;
      result[name][k] = n;
    }
  });
}
for (const name of names) rmSync(`${dir}/probe-${name}.html`, { force: true }), rmSync(`${dir}/probe-${name}.pdf`, { force: true });
let blinds = 0;
for (const k of Object.keys(result[names[0]])) {
  const row = names.map((n) => `${n}=${result[n][k]}`).join("  ");
  const blind = names.every((n) => typeof result[n][k] !== "number" || result[n][k] === 0);
  if (blind) blinds++;
  console.log(`${blind ? "BLIND " : "      "}${k.padEnd(28)} ${row}`);
}
console.log(blinds ? `\n${blinds} paint field(s) not guarded by the in-place check` : "\nEvery paint field shows in the B state");
process.exitCode = blinds ? 1 : 0;
