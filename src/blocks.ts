/**
 * Content blocks (1.6): callouts of a reserved type, laid out as blocks in the
 * PDF. In Obsidian they stay ordinary callouts, readable as they are.
 *
 *   > [!lead]                     an opening paragraph, set apart
 *   > [!memo]                     a tinted box
 *   > [!kv] Group title           one row per list item: label | text
 *   > - **Label** : text          (the label is the item's first bold, or
 *   > - `CODE` text                its first inline code, shown as a chip)
 *   > [!kv|3]                     the same, three pairs per row (a code
 *                                 label fills its cell, tinted)
 *   > [!cols|2] Title             one column per list item, label above
 *   > [!cards|3]                  one card per item: **E** *Label* text
 *   > [!severity|critical] 01     one row: level and number | text
 *
 * The rows, columns and cards are table cells: the table handlers of the
 * page script (render.ts) already keep a row whole on its page, cut a row
 * taller than a page, and keep column widths from page to page. A grid or a
 * flex row would be cut badly by paged.js 0.4.3.
 *
 * A typed title becomes the group's title; without one, Obsidian writes the
 * type itself ("Kv"), which is dropped. No Obsidian import: run on parsed
 * documents, in the unit tests too.
 */

export const BLOCK_TYPES: readonly string[] = ["lead", "memo", "kv", "cols", "cards", "severity"];

export type SeverityLevel = "critical" | "high" | "moderate" | "low";

/** Level words, accents and case aside. Any other word takes the accent color. */
export const LEVEL_WORDS: Record<SeverityLevel, readonly string[]> = {
  critical: ["critique", "critical", "critica", "critico", "kritisch"],
  high: ["elevee", "eleve", "haute", "haut", "high", "major", "majeure", "majeur", "alta", "alto", "hoch"],
  moderate: ["moderee", "modere", "moyenne", "moyen", "moderate", "medium", "media", "medio", "mittel"],
  low: ["faible", "basse", "bas", "low", "minor", "mineure", "mineur", "baja", "bajo", "niedrig"],
};

function fold(word: string): string {
  return word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function severityLevel(word: string): SeverityLevel | null {
  const w = fold(word);
  for (const level of Object.keys(LEVEL_WORDS) as SeverityLevel[]) if (LEVEL_WORDS[level].includes(w)) return level;
  return null;
}

/** Columns from the metadata (`cards|3` gives "3"), 1 to 4. */
function columnCount(meta: string, fallback: number): number {
  const n = parseInt(meta.split("|")[0], 10);
  return Math.min(4, Math.max(1, Number.isFinite(n) ? n : fallback));
}

/** The title the note gives, moved out of the callout; null for Obsidian's default (the type). */
function takeTitle(callout: Element, type: string): Node[] | null {
  const inner = callout.querySelector(":scope > .callout-title .callout-title-inner");
  const text = (inner?.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!inner || !text || text.toLowerCase() === type) return null;
  return Array.from(inner.childNodes);
}

function isBlank(n: Node): boolean {
  return n.nodeType === 3 && !(n.textContent ?? "").trim();
}

/**
 * Take the element of one of `tags` that opens `container`, and the separator
 * after it (" : ", " — ", " · "). The label of `**Label** : text`.
 */
function takeLead(container: Element, tags: readonly string[]): Element | null {
  let n = container.firstChild;
  while (n && isBlank(n)) n = n.nextSibling;
  if (!n || n.nodeType !== 1 || !tags.includes(n.nodeName)) return null;
  const lead = n as Element;
  lead.remove();
  const next = container.firstChild;
  if (next && next.nodeType === 3) {
    next.textContent = (next.textContent ?? "").replace(/^\s*(?:[:：–—·-](?=\s|$))?\s*/, "");
    if (!next.textContent) next.remove();
  }
  return lead;
}

/** The element an item's text starts in: the item, or its first paragraph in a loose list. */
function itemStart(li: Element): Element {
  let n = li.firstChild;
  while (n && isBlank(n)) n = n.nextSibling;
  return n && n.nodeName === "P" ? (n as Element) : li;
}

/** Remove an emptied paragraph (its label taken) from a loose list item. */
function dropIfEmpty(start: Element, li: Element): void {
  if (start !== li && !start.textContent?.trim() && !start.querySelector("img, svg")) start.remove();
}

function moveChildren(from: Node, to: Element): void {
  while (from.firstChild) to.appendChild(from.firstChild);
}

function listItems(list: Element): Element[] {
  return Array.from(list.children).filter((c) => c.nodeName === "LI");
}

/** Rows of `n` items; `fill` writes one item's cells, `pad` the cells of a missing one. */
function grid(table: HTMLElement, items: Element[], n: number, fill: (tr: HTMLElement, li: Element) => void, pad: (tr: HTMLElement) => void): void {
  const tbody = table.createEl("tbody");
  for (let i = 0; i < items.length; i += n) {
    const tr = tbody.createEl("tr");
    for (let j = i; j < i + n; j++) {
      if (j < items.length) fill(tr, items[j]);
      // Every row the same number of cells: the table handler keeps the
      // column widths of a table only then.
      else pad(tr);
    }
  }
}

function kvCells(tr: HTMLElement, li: Element): void {
  const start = itemStart(li);
  const label = takeLead(start, ["STRONG", "B", "CODE"]);
  dropIfEmpty(start, li);
  const head = tr.createEl("td", { cls: label?.nodeName === "CODE" ? "rh-kv-label rh-kv-code" : "rh-kv-label" });
  if (label?.nodeName === "CODE") head.appendChild(label);
  else if (label) moveChildren(label, head);
  moveChildren(li, tr.createEl("td", { cls: "rh-kv-text" }));
}

function colCell(tr: HTMLElement, li: Element): void {
  const td = tr.createEl("td", { cls: "rh-col" });
  const start = itemStart(li);
  const label = takeLead(start, ["STRONG", "B"]);
  dropIfEmpty(start, li);
  if (label) moveChildren(label, td.createDiv({ cls: "rh-col-label" }));
  moveChildren(li, td.createDiv({ cls: "rh-col-text" }));
}

function cardCell(tr: HTMLElement, li: Element): void {
  const td = tr.createEl("td", { cls: "rh-card" });
  // Primary, primary lightened, accent, by column. Not :nth-child(3n+2) in
  // print.css: paged.js 0.4.3 drops any rule whose An+B has an offset.
  td.setAttribute("data-tone", String((tr.children.length - 1) % 3 + 1));
  const start = itemStart(li);
  const mark = takeLead(start, ["STRONG", "B"]);
  const label = takeLead(start, ["EM", "I"]);
  dropIfEmpty(start, li);
  if (mark) moveChildren(mark, td.createDiv({ cls: "rh-card-mark" }));
  if (label) moveChildren(label, td.createDiv({ cls: "rh-card-label" }));
  moveChildren(li, td.createDiv({ cls: "rh-card-text" }));
}

/**
 * kv, cols, cards: the title, then the callout's content in order, each list
 * turned into a table of `n` items per row. Anything else (a paragraph before
 * the list) stays as it is.
 */
function shapeGrid(block: HTMLElement, content: Element | null, type: string, meta: string): void {
  if (!content) return;
  const lists = Array.from(content.children).filter((c) => c.nodeName === "UL" || c.nodeName === "OL");
  const most = Math.max(1, ...lists.map((l) => listItems(l).length));
  const n = columnCount(meta, type === "kv" ? 1 : most);
  block.setAttribute("data-cols", String(n));
  for (const node of Array.from(content.childNodes)) {
    if (node.nodeName !== "UL" && node.nodeName !== "OL") {
      block.appendChild(node);
      continue;
    }
    const table = block.createEl("table", { cls: "rh-block-table" });
    const items = listItems(node as Element);
    // Padding cells: no rule, no outline (an item's empty label cell keeps its rule).
    if (type === "kv") grid(table, items, n, kvCells, (tr) => { tr.createEl("td", { cls: "rh-pad" }); tr.createEl("td", { cls: "rh-pad" }); });
    else grid(table, items, n, type === "cols" ? colCell : cardCell, (tr) => { tr.createEl("td", { cls: "rh-pad" }); });
  }
}

function shapeSeverity(holder: HTMLElement, title: Node[] | null, content: Element | null, meta: string): HTMLElement {
  const table = holder.createEl("table", { cls: "rh-block rh-severity rh-block-table" });
  const level = severityLevel(meta);
  if (level) table.setAttribute("data-level", level);
  const tr = table.createEl("tbody").createEl("tr");
  const head = tr.createEl("td", { cls: "rh-sev-label" });
  if (meta) head.createSpan({ cls: "rh-sev-level", text: meta });
  if (title) {
    const num = head.createSpan({ cls: "rh-sev-num" });
    for (const t of title) num.appendChild(t);
  }
  const text = tr.createEl("td", { cls: "rh-sev-text" });
  if (content) moveChildren(content, text);
  return table;
}

function shape(callout: HTMLElement): void {
  const holder = callout.parentElement;
  if (!holder) return;
  const type = (callout.getAttribute("data-callout") ?? "").toLowerCase();
  const meta = (callout.getAttribute("data-callout-metadata") ?? "").trim();
  const title = takeTitle(callout, type);
  const content = callout.querySelector(":scope > .callout-content");
  let block: HTMLElement;
  if (type === "severity") {
    block = shapeSeverity(holder, title, content, meta);
  } else {
    block = holder.createDiv({ cls: `rh-block rh-${type}` });
    if (title) {
      const head = block.createDiv({ cls: "rh-block-title" });
      for (const t of title) head.appendChild(t);
    }
    if (type === "lead" || type === "memo") {
      if (content) moveChildren(content, block);
    } else {
      shapeGrid(block, content, type, meta);
    }
  }
  // Created at the end of the holder, then put in the callout's place.
  callout.replaceWith(block);
}

/** Replace every block callout under `root` by its block. True when any was found. */
export function shapeBlocks(root: HTMLElement): boolean {
  const callouts = Array.from(root.querySelectorAll<HTMLElement>(".callout[data-callout]"))
    .filter((c) => BLOCK_TYPES.includes((c.getAttribute("data-callout") ?? "").toLowerCase()));
  // Innermost first: a block inside a block is shaped before its holder moves it.
  for (const c of callouts.reverse()) shape(c);
  return callouts.length > 0;
}
