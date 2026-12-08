// Build-time constants, shared by esbuild.config.mjs and the test bundler so
// that tests run against exactly what the plugin ships.
import { readFileSync } from "fs";
import { fileURLToPath } from "url";

const root = fileURLToPath(new URL("../", import.meta.url));

/**
 * Read a vendored stylesheet, dropping its comments: the attribution header
 * carries the Google Fonts URL it was generated from, and that string has no
 * business appearing in a bundle that must not touch the network. Attribution
 * lives in the banner and in THIRD_PARTY_NOTICES.md.
 *
 * Safe against the embedded base64: its alphabet has no `*`, so no data URI can
 * contain a comment delimiter.
 */
function readVendoredCss(path) {
  return readFileSync(root + path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim();
}

/** The `define` block of the bundle, for a given plugin version string. */
export function bundleDefines(version) {
  return {
    "process.env.PLUGIN_VERSION": JSON.stringify(version),
    // Vendored @font-face rules with the woff2 embedded as data: URIs. Injected
    // verbatim into a <style> block, so no base64 wrapper is needed — unlike
    // paged.js, they contain no `</` sequence that would break HTML parsing.
    "process.env.INTER_CSS": JSON.stringify(readVendoredCss("src/vendor/inter.css")),
    "process.env.JETBRAINS_MONO_CSS": JSON.stringify(readVendoredCss("src/vendor/jetbrains-mono.css")),
    "process.env.ARCHIVO_CSS": JSON.stringify(readVendoredCss("src/vendor/archivo.css")),
    "process.env.SPECTRAL_CSS": JSON.stringify(readVendoredCss("src/vendor/spectral.css")),
  };
}
