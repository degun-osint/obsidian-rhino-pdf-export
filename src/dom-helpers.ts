/**
 * Obsidian adds createEl(), createDiv() and createSpan() to Node.prototype of
 * its window, which the documents render.ts and blocks.ts parse share. Outside
 * Obsidian (the tests on jsdom, the theme editor on the documentation site),
 * install these on the host's Node.prototype first. Only the options the
 * renderer passes are reproduced: cls, text, prepend.
 *
 * Never called by the plugin: Obsidian's own helpers are already there, and
 * this leaves them alone.
 */
interface ElOptions {
  cls?: string | string[];
  text?: string;
  prepend?: boolean;
}

type Helpers = {
  createEl(this: Node, tag: string, o?: ElOptions): HTMLElement;
  createDiv(this: Node, o?: ElOptions): HTMLElement;
  createSpan(this: Node, o?: ElOptions): HTMLElement;
};

export function installDomHelpers(nodePrototype: object): void {
  const proto = nodePrototype as Partial<Helpers>;
  if (typeof proto.createEl === "function") return;
  const createEl = function (this: Node, tag: string, o: ElOptions = {}): HTMLElement {
    const doc = this.ownerDocument ?? (this as Document);
    const el = doc.createElement(tag);
    if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(" ") : o.cls;
    if (o.text !== undefined) el.textContent = o.text;
    const parent = this as ParentNode & Node;
    if (o.prepend) parent.prepend(el);
    else parent.appendChild(el);
    return el;
  };
  proto.createEl = createEl;
  proto.createDiv = function (this: Node, o: ElOptions = {}): HTMLElement {
    return createEl.call(this, "div", o) as HTMLElement;
  };
  proto.createSpan = function (this: Node, o: ElOptions = {}): HTMLElement {
    return createEl.call(this, "span", o) as HTMLElement;
  };
}
