// The HTML transforms of render.ts parse with DOMParser, which Obsidian (a
// browser) provides and Node does not. jsdom's parser follows the same HTML
// specification as Chromium. Imported first by every test entry that renders.
import { JSDOM } from "jsdom";

const { window } = new JSDOM("");
globalThis.DOMParser = window.DOMParser;

// Obsidian adds createSpan() to Node.prototype of its window, which parsed
// documents share. Only the options render.ts passes are reproduced.
window.Node.prototype.createSpan = function (o = {}) {
  const el = (this.ownerDocument ?? this).createElement("span");
  if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(" ") : o.cls;
  if (o.text !== undefined) el.textContent = o.text;
  if (o.prepend) this.prepend(el);
  else this.appendChild(el);
  return el;
};
