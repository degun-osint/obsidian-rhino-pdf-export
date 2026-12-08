/**
 * Shrink SVGs that would not fit the page, in the markup. No Obsidian import:
 * attribute arithmetic only, tested in Node.
 *
 * An SVG is atomic: paged.js cannot split one. A diagram taller than the text
 * box is cut, and everything after it flows into a CSS column off the sheet:
 * missing from the PDF, while paged.js still reports the end of the layout.
 * Capping it in CSS instead (`max-height` next to `height: auto`) leaves
 * paged.js resolving the same constraint over and over and hangs it just as
 * thoroughly, so the fitted size is resolved once, here, and written into the
 * width/height attributes. The viewBox does the rest.
 */

/** The printable box, in CSS px. */
export interface Box {
  w: number;
  h: number;
}

/** A length in px: a bare number or `Npx`. A percentage or another unit is not one. */
function px(value: string | null): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)(px)?\s*$/.exec(value ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * Fit one SVG into `box`. Too tall: scaled down to the box's height. Wider than
 * the box, with `clampWidth`: scaled down to its width, for an SVG that no CSS
 * `max-width` holds (a raw one from the note; mermaid's carry their own).
 * Returns whether the attributes changed.
 */
export function fitSvg(svg: Element, box: Box, { clampWidth }: { clampWidth: boolean }): boolean {
  if (!(box.w > 0 && box.h > 0)) return false;
  // A size in another unit (MathJax's SVG output is in ex, its viewBox in
  // thousandths of an em): its real size is unknown here, leave it alone.
  const known = (v: string | null) => v === null || px(v) !== null || /^\s*\d+(?:\.\d+)?%\s*$/.test(v);
  if (!known(svg.getAttribute("width")) || !known(svg.getAttribute("height"))) return false;
  let vb = svg.getAttribute("viewBox")?.split(/[\s,]+/).map(Number);
  const attrW = px(svg.getAttribute("width"));
  const attrH = px(svg.getAttribute("height"));
  if (!vb) {
    // Without a viewBox, new width/height attributes would crop the drawing
    // instead of scaling it: give it the one its own size implies.
    if (attrW === null || attrH === null || !(attrW > 0) || !(attrH > 0)) return false;
    vb = [0, 0, attrW, attrH];
    svg.setAttribute("viewBox", `0 0 ${attrW} ${attrH}`);
  }
  if (vb.length !== 4 || !(vb[2] > 0) || !(vb[3] > 0)) return false;

  // A percentage width (the diagram types Obsidian lets fill their container)
  // means the natural size is the viewBox's.
  const naturalW = attrW ?? vb[2];
  const w = Math.min(naturalW, box.w);
  const h = (w * vb[3]) / vb[2];
  const scale = h > box.h ? box.h / h : 1;
  if (scale === 1 && !(clampWidth && naturalW > box.w)) return false;

  svg.setAttribute("width", String(Math.floor(w * scale)));
  svg.setAttribute("height", String(Math.floor(h * scale)));
  return true;
}

/**
 * Every SVG of a rendered note: the diagrams (`.mermaid`, height only, as
 * before) and the raw ones the note holds (height and width). Nested SVGs
 * scale with their outer one.
 */
export function fitSvgs(root: Element, box: Box): void {
  for (const svg of Array.from(root.querySelectorAll("svg"))) {
    if (svg.parentElement?.closest("svg")) continue;
    fitSvg(svg, box, { clampWidth: !svg.closest(".mermaid") });
  }
}
