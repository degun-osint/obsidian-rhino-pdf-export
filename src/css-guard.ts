/**
 * The guard on a theme's own stylesheet (`customCss`). The text is written
 * into the generated document as is, so it is checked, never rewritten: a
 * sheet that fails is refused whole, with the reason.
 *
 * What it keeps out, each case seen fetching under the export's CSP (which
 * lets images through: img-src https: http: file:), in Chrome:
 * - url() and src() whose argument does not start with `data:`. A positive
 *   check: relative, `file:` and protocol-relative URLs fail too (`//host/x`
 *   also stalls paged.js).
 * - image-set() and the other functions that take a bare string as an image,
 *   anywhere: `--u: "https://…"; background: image-set(var(--u) 1x)` fetches,
 *   and nothing at the string tells it is a URL.
 * - @import in any form: `@import "…"` has no url(), and stalls paged.js.
 * - A backslash outside a quoted string: `u\72l(https://…)` is a url() to the
 *   browser. Escapes inside strings stay allowed (`content: "\2014"`).
 * - An unterminated string, a line break inside a string: paged.js then never
 *   finishes. Unterminated comments and unbalanced brackets too, so the user
 *   gets a reason rather than rules silently lost.
 *
 * `</` is not refused: assembleDocument() rewrites it for every stylesheet.
 * The sheet goes last in the document, so stray tokens cannot swallow the
 * plugin's own rules (a token before @page stalls paged.js, see x3).
 */

/** Functions that turn a bare string into an image. Compared without a vendor prefix. */
const IMAGE_FUNCTIONS = new Set(["image-set", "image", "cross-fade"]);

const isNameChar = (c: string) => /[A-Za-z0-9_-]/.test(c) || c.charCodeAt(0) >= 0x80;
const isSpace = (c: string) => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f";
const isDataUrl = (v: string) => /^data:/i.test(v.trim());
const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/** Why a theme's stylesheet is refused, or null when it is accepted. */
export function customCssProblem(css: string): string | null {
  const n = css.length;
  const stack: string[] = [];
  let i = 0;

  /** The end of the quoted string opening at `at` (index after the closing quote), or an error. */
  const stringEnd = (at: number): number | string => {
    const quote = css[at];
    let j = at + 1;
    while (j < n) {
      const c = css[j];
      if (c === quote) return j + 1;
      if (c === "\\") {
        j += 2;
        continue;
      }
      if (c === "\n" || c === "\r" || c === "\f") return "line break inside a string";
      j++;
    }
    return "unterminated string";
  };

  /** url( or src( opened at `at` (index after the parenthesis): checks its argument, returns the index after `)`. */
  const urlArgument = (name: string, at: number): number | string => {
    let j = at;
    while (j < n && isSpace(css[j])) j++;
    let value: string;
    if (css[j] === '"' || css[j] === "'") {
      const end = stringEnd(j);
      if (typeof end === "string") return end;
      value = css.slice(j + 1, end - 1);
      j = end;
      while (j < n && isSpace(css[j])) j++;
      if (css[j] !== ")") return `malformed ${name}()`;
    } else {
      if (name !== "url") return "src() takes a quoted string";
      const end = css.indexOf(")", j);
      if (end < 0) return "unterminated url()";
      value = css.slice(j, end).trim();
      if (/[\s"'(\\]/.test(value)) return "malformed url()";
      j = end;
    }
    if (!isDataUrl(value)) return `${name}() may only hold a data: URL (the export loads nothing else)`;
    return j + 1;
  };

  while (i < n) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end < 0) return "unterminated comment";
      i = end + 2;
    } else if (c === '"' || c === "'") {
      const end = stringEnd(i);
      if (typeof end === "string") return end;
      i = end;
    } else if (c === "\\") {
      return "backslash escape outside a string";
    } else if (c === "@") {
      let j = i + 1;
      while (j < n && isNameChar(css[j])) j++;
      if (css.slice(i + 1, j).toLowerCase() === "import") return "@import is not allowed";
      i = j;
    } else if (isNameChar(c)) {
      let j = i;
      while (j < n && isNameChar(css[j])) j++;
      const name = css.slice(i, j).toLowerCase();
      i = j;
      if (css[j] !== "(") continue;
      if (name === "url" || name === "src") {
        const end = urlArgument(name, j + 1);
        if (typeof end === "string") return end;
        i = end;
        continue;
      }
      if (IMAGE_FUNCTIONS.has(name.replace(/^-[a-z]+-/, ""))) return `${name}() is not allowed`;
      stack.push("(");
      i = j + 1;
    } else if (c in CLOSE) {
      stack.push(c);
      i++;
    } else if (c === ")" || c === "]" || c === "}") {
      const open = stack.pop();
      if (open === undefined || CLOSE[open] !== c) return `unbalanced "${c}"`;
      i++;
    } else {
      i++;
    }
  }
  if (stack.length) return `unclosed "${stack[stack.length - 1]}"`;
  return null;
}

export function isCustomCss(css: string): boolean {
  return customCssProblem(css) === null;
}
