// The HTML transforms of render.ts parse with DOMParser, which Obsidian (a
// browser) provides and Node does not. jsdom's parser follows the same HTML
// specification as Chromium. Imported first by every test entry that renders.
import { JSDOM } from "jsdom";
import { installDomHelpers } from "../src/dom-helpers";

const { window } = new JSDOM("");
globalThis.DOMParser = window.DOMParser;

// Obsidian adds createEl(), createDiv() and createSpan() to Node.prototype of
// its window, which parsed documents share: the same helpers as the theme
// editor's site installs.
installDomHelpers(window.Node.prototype);
