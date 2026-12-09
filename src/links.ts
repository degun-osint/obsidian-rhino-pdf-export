/**
 * Links between notes in the PDF.
 *
 * Obsidian writes a wikilink as `<a class="internal-link" href="Note">`. In
 * the exported document the browser reads that href against the temporary
 * HTML file: until 1.7 every link to another note pointed into the export's
 * temporary folder (its path printed in the PDF) and led nowhere.
 *
 * renderNoteHtml() (export.ts) resolves each link while Obsidian is at hand
 * and writes the answer on it: `data-rh-path` (the target note, vault path),
 * `data-rh-self` (the note being rendered), `data-rh-heading` (the heading a
 * `#subpath` names, as the metadata cache writes it). Here, without Obsidian,
 * a link whose target is part of the document becomes an internal link (to the
 * heading, else to the part's anchor); any other becomes text. The body
 * Obsidian rendered keeps those attributes, so the editor can lay it out
 * again under any setting; they are gone from the document.
 *
 * No Obsidian import: run on parsed documents, in the unit tests too.
 */

/**
 * A note printed in the document: the body, a merged note, an appendix. A
 * part may hold others (the body, its appendices): an element belongs to the
 * innermost.
 */
export interface LinkPart {
  /** The element holding the note's content. */
  el: Element;
  /** Its vault path; absent for a body rendered without one (tests). */
  path?: string;
  /** The id a link to the note itself leads to; absent: such a link is text. */
  anchor?: string;
}

const ANNOTATIONS = ["data-rh-path", "data-rh-self", "data-rh-heading"];

/** A scheme the PDF viewer can open, or a fragment: anything else is relative to the temporary file. */
const KEPT_HREF = /^(#|[a-z][a-z0-9+.-]*:)/i;

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function fragment(href: string): string {
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1);
  }
}

/** A heading's text as displayed, without the number numberHeadings writes into it. */
function displayed(h: Element): string {
  const copy = h.cloneNode(true) as Element;
  for (const num of Array.from(copy.querySelectorAll(".rhino-heading-num"))) num.remove();
  return copy.textContent ?? "";
}

/** Case, accents aside, punctuation and markup as spaces: how a heading may be written in a link. */
const loose = (s: string) => squash(s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " "));

/**
 * The first heading of a part that matches, given an id if it has none: as
 * written (the metadata cache's text, `data-heading`), as displayed, then
 * loosely (a link Obsidian did not resolve itself).
 */
function headingAnchor(part: LinkPart, heading: string, ids: { n: number }, partOf: (el: Element) => LinkPart | undefined): string | null {
  // Not a heading of a part nested in this one.
  const own = Array.from(part.el.querySelectorAll("h1, h2, h3, h4, h5, h6")).filter((h) => partOf(h) === part);
  const texts = (h: Element) => [h.getAttribute("data-heading") ?? "", displayed(h)];
  const h =
    own.find((h) => texts(h).map(squash).includes(squash(heading))) ??
    own.find((h) => loose(heading) !== "" && texts(h).map(loose).includes(loose(heading)));
  if (!h) return null;
  if (!h.id) h.id = `rh-link-${ids.n++}`;
  return h.id;
}

/** The link's text, without the link: a span, a hook for styling later. */
function unlink(a: Element): void {
  const parent = a.parentElement;
  if (!parent) return;
  // Its classes kept (tag, internal-link, is-unresolved): a theme sheet may
  // style them. Made at the end of the parent, then put in the link's place.
  const span = parent.createSpan({ cls: [...Array.from(a.classList), "rh-unlinked"] });
  span.append(...Array.from(a.childNodes));
  a.replaceWith(span);
}

/**
 * Point every link between notes at its place in the document, or make it
 * text. `parts` lists the notes printed, in document order; a link written
 * outside every part (none today) only ever reaches another part.
 */
export function rewireLinks(root: Element, parts: LinkPart[]): void {
  const ids = { n: 0 };
  const byPath = new Map<string, LinkPart>();
  for (const p of parts) if (p.path && !byPath.has(p.path)) byPath.set(p.path, p);
  // The innermost part: one may hold others (the body holds the appendices).
  const partOf = (el: Element) => {
    let found: LinkPart | undefined;
    for (const p of parts) if (p.el.contains(el) && (!found || found.el.contains(p.el))) found = p;
    return found;
  };

  for (const a of Array.from(root.querySelectorAll("a"))) {
    const href = a.getAttribute("href") ?? "";
    if (a.classList.contains("internal-link")) {
      const self = a.hasAttribute("data-rh-self");
      const path = a.getAttribute("data-rh-path");
      // Not resolved by renderNoteHtml (a body from elsewhere): only
      // [[#heading]], written as such, can be read without Obsidian.
      const bare = !path && !self && href.startsWith("#") && !href.startsWith("#^");
      const part = self || bare ? partOf(a) : path ? byPath.get(path) : undefined;
      const heading = a.getAttribute("data-rh-heading") ?? (bare ? fragment(href) : null);
      // A heading the note no longer has: the note itself, as Obsidian does.
      const target = part ? (heading && headingAnchor(part, heading, ids, partOf)) || part.anchor : undefined;
      if (target) {
        a.setAttribute("href", `#${target}`);
        for (const attr of ["target", "rel", "data-href", ...ANNOTATIONS]) a.removeAttribute(attr);
      } else unlink(a);
    } else if (a.hasAttribute("href") && !KEPT_HREF.test(href)) {
      // A relative address (raw HTML, a markdown link Obsidian did not mark):
      // it can only resolve into the temporary folder.
      unlink(a);
    } else if (href.startsWith("#") && !a.ownerDocument.getElementById(fragment(href))) {
      // A fragment with nothing to reach: a tag (#tag searches the vault in
      // Obsidian), a footnote whose note was not rendered.
      unlink(a);
    }
  }
}
