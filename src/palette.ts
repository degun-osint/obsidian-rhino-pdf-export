/**
 * Theme colors from one color (2.1): a palette derived in OKLCH, where equal
 * lightness looks equally light whatever the hue (HSL calls a yellow and a
 * blue "50 %" when one is far lighter than the other), then checked against
 * the contrast ratios of WCAG where the stylesheet prints text. Also the main
 * colors of an image, read from its pixels (a logo). No Obsidian import:
 * tested in Node, usable by the site.
 *
 * What prints white on a color: `--rh-on-primary` is a fixed white, over the
 * primary (table header, band cover), the accent (round list numbers) and the
 * severities. Those must contrast with white as well as with the page, so a
 * light seed (a yellow) cannot stay the primary as it is: it is darkened, and
 * the dialog says so.
 */
import { FIELDS, type ThemeKey } from "./schema";

export type Harmony = "mono" | "complementary";

/** The fields a generated palette writes. Page background, watermark and classification are left alone. */
export const PALETTE_KEYS = [
  "primaryColor", "accentColor", "textColor", "mutedColor", "surfaceColor", "ruleColor",
  "linkColor", "runningColor", "coverBackground", "cardColor1", "cardColor2", "cardColor3",
  "severityCritical", "severityHigh", "severityModerate", "severityLow",
] as const satisfies readonly ThemeKey[];

export type PaletteKey = (typeof PALETTE_KEYS)[number];
export type Palette = Record<PaletteKey, string>;

/** What a palette is made from: the seed, and what it keeps of the theme. */
export interface PaletteInput {
  seed: string;
  /** The page color, white when not a hex color. */
  pageBackground?: string;
  /** The theme's severity colors: their hues are kept. */
  severities?: Partial<Record<"severityCritical" | "severityHigh" | "severityModerate" | "severityLow", string>>;
}

export interface PaletteResult {
  colors: Palette;
  /** The seed had to be darkened to carry white text and read on the page. */
  darkened: boolean;
}

/** Text on the page; text on a color, and the color on the page. */
const TEXT_RATIO = 4.5;
/** Body text asks for more. */
const BODY_RATIO = 7;
/** Below this chroma a color is a grey: its hue means nothing. */
const GREY_CHROMA = 0.025;

// --- Conversions -------------------------------------------------------------

interface Lab { L: number; a: number; b: number }
interface Lch { l: number; c: number; h: number }
type Rgb = [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/** #rgb, #rgba, #rrggbb or #rrggbbaa to sRGB in 0..1, alpha dropped; null otherwise. */
export function parseHex(value: string | undefined): Rgb | null {
  const m = /^#([0-9a-f]{3,8})$/i.exec((value ?? "").trim());
  if (!m) return null;
  let hex = m[1];
  if (hex.length === 3 || hex.length === 4) hex = [...hex.slice(0, 3)].map((c) => c + c).join("");
  else if (hex.length === 8) hex = hex.slice(0, 6);
  else if (hex.length !== 6) return null;
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
}

function toHex(rgb: Rgb): string {
  return "#" + rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0")).join("");
}

function rgbToLab([r, g, b]: Rgb): Lab {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Linear sRGB, possibly out of 0..1. */
function labToLinear({ L, a, b }: Lab): Rgb {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const labToLch = ({ L, a, b }: Lab): Lch => ({ l: L, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 });
const lchToLab = ({ l, c, h }: Lch): Lab => ({ L: l, a: c * Math.cos((h * Math.PI) / 180), b: c * Math.sin((h * Math.PI) / 180) });

const hueDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

const inGamut = (rgb: Rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

/**
 * An OKLCH color as sRGB hex. Out of gamut, the chroma comes down until it
 * fits (lightness and hue kept): clipping each channel would shift the hue.
 */
function lchToHex(lch: Lch): string {
  const l = Math.min(1, Math.max(0, lch.l));
  let lin = labToLinear(lchToLab({ ...lch, l }));
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = lch.c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(labToLinear(lchToLab({ l, c: mid, h: lch.h })))) lo = mid;
      else hi = mid;
    }
    lin = labToLinear(lchToLab({ l, c: lo, h: lch.h }));
  }
  return toHex(lin.map(toGamma) as Rgb);
}

const hexToLch = (rgb: Rgb): Lch => labToLch(rgbToLab(rgb));

// --- Contrast ----------------------------------------------------------------

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two hex colors (1 to 21). */
export function contrast(a: string, b: string): number {
  const la = luminance(parseHex(a) ?? [0, 0, 0]);
  const lb = luminance(parseHex(b) ?? [0, 0, 0]);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** A page color dark enough that dark text cannot be read on it. */
export function isDarkPage(background: string | undefined): boolean {
  return luminance(parseHex(background) ?? [1, 1, 1]) < 0.18;
}

/**
 * The color, darkened (hue kept, chroma fitted to the gamut) until it has at
 * least `ratio` against every color of `against`. On a light page that is
 * always reached: black has 21 against white.
 */
function darkenTo(lch: Lch, against: readonly string[], ratio: number): string {
  let l = lch.l;
  let hex = lchToHex({ ...lch, l });
  while (l > 0 && against.some((bg) => contrast(hex, bg) < ratio)) {
    l = Math.max(0, l - 0.005);
    hex = lchToHex({ ...lch, l });
  }
  return hex;
}

/** sRGB mix of two hex colors, as color-mix(in srgb) does: `weight` of a. */
function mix(a: string, b: string, weight: number): string {
  const x = parseHex(a) ?? [0, 0, 0];
  const y = parseHex(b) ?? [1, 1, 1];
  return toHex(x.map((v, i) => v * weight + y[i] * (1 - weight)) as Rgb);
}

// --- Palette -----------------------------------------------------------------

/** The seed has no hue worth a complement (a grey, black, white). */
export function isGrey(seed: string): boolean {
  const rgb = parseHex(seed);
  return !rgb || hexToLch(rgb).c < GREY_CHROMA;
}

/**
 * The palette of a seed. Null for the complementary harmony of a grey, which
 * has none. The seed must be a hex color (the color picker's value).
 */
export function generatePalette(input: PaletteInput, harmony: Harmony): PaletteResult | null {
  const rgb = parseHex(input.seed);
  if (!rgb) return null;
  const seed = hexToLch(rgb);
  const grey = seed.c < GREY_CHROMA;
  if (grey && harmony === "complementary") return null;

  const bg = parseHex(input.pageBackground) ? toHex(parseHex(input.pageBackground) as Rgb) : "#ffffff";
  // Colors printed on the page, and under white text.
  const page = [bg, "#ffffff"];
  // Neutrals carry a trace of the seed's hue, none for a grey seed.
  const tint = grey ? 0 : Math.min(1, seed.c / 0.08);
  const h = seed.h;

  const surface = lchToHex({ l: 0.965, c: 0.014 * tint, h });
  const primary = darkenTo(seed, [...page, surface], TEXT_RATIO);
  const p = hexToLch(parseHex(primary) as Rgb);

  let accent: string;
  if (harmony === "complementary") {
    accent = darkenTo({ l: 0.56, c: Math.max(seed.c, 0.1), h: (h + 180) % 360 }, [...page, surface], TEXT_RATIO);
  } else {
    // Same hue, a step away in lightness: lighter under a dark primary,
    // darker under a light one; more chroma, which a print shows best.
    // A near-black primary: a step up is still black, the accent goes to a mid tone.
    const l = p.l < 0.42 ? Math.max(p.l + 0.16, 0.45) : p.l - 0.16;
    accent = darkenTo({ l, c: grey ? 0 : Math.max(p.c, seed.c) * 1.15, h }, [...page, surface], TEXT_RATIO);
  }

  const neutral = (l: number, c: number, ratio: number, extra: string[] = []) =>
    darkenTo({ l, c: c * tint, h }, [bg, ...extra], ratio);
  const text = neutral(0.27, 0.015, BODY_RATIO, [surface]);
  const muted = neutral(0.52, 0.02, TEXT_RATIO, [surface]);
  const running = neutral(0.56, 0.03, TEXT_RATIO);
  const rule = lchToHex({ l: 0.89, c: 0.016 * tint, h });

  // Severity colors keep the theme's hue (red stays red), but lightness and
  // chroma start from the registry's default of the level, not from the
  // theme's: those are what the last Apply wrote, and applying the same seed
  // again would drift toward the primary. Lightness drawn toward the
  // primary's, chroma toward the seed's, then dark enough for white text.
  const severity = (key: keyof NonNullable<PaletteInput["severities"]>) => {
    const ref = hexToLch(parseHex(FIELDS[key].default) ?? [0.5, 0.5, 0.5]);
    const own = parseHex(input.severities?.[key]);
    const ownLch = own ? hexToLch(own) : ref;
    // A hue read back from a hex color moves by rounding: one close to the
    // default's is the default's, so applying again gives the same colors.
    const h = ownLch.c < GREY_CHROMA || hueDistance(ownLch.h, ref.h) < 12 ? ref.h : ownLch.h;
    const c = Math.min(0.16, Math.max(0.06, (ref.c + Math.max(seed.c, 0.06)) / 2));
    // Kept in a band: a black primary would make every level black.
    const l = Math.min(0.6, Math.max(0.4, (ref.l + p.l) / 2));
    return darkenTo({ l, c, h }, page, TEXT_RATIO);
  };

  const colors: Palette = {
    primaryColor: primary,
    accentColor: accent,
    textColor: text,
    mutedColor: muted,
    surfaceColor: surface,
    ruleColor: rule,
    linkColor: primary,
    runningColor: running,
    // The band and minimal covers print the primary on it: never the primary.
    coverBackground: surface,
    // What the "palette" card colors print, written out: a theme set to its
    // own card colors (Minimal) would keep its old ones.
    cardColor1: primary,
    cardColor2: mix(primary, bg, 0.65),
    cardColor3: accent,
    severityCritical: severity("severityCritical"),
    severityHigh: severity("severityHigh"),
    severityModerate: severity("severityModerate"),
    severityLow: severity("severityLow"),
  };
  return { colors, darkened: primary !== toHex(rgb) };
}

// --- Colors of an image ------------------------------------------------------

/**
 * The main colors of an image, most present first, from its RGBA pixels (a
 * canvas's getImageData). Transparent pixels and greys (white background,
 * black lettering) are left out: a logo in black and white has none. Pixels
 * close to each other form one color, so the anti-aliased edge of a shape
 * does not come out as a color of its own.
 */
export function imageColors(pixels: ArrayLike<number>, max = 5): string[] {
  // Bins of OKLab, then bins merged around the fullest.
  const bins = new Map<string, { n: number; L: number; a: number; b: number }>();
  let total = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const lab = rgbToLab([pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255]);
    if (Math.hypot(lab.a, lab.b) < 0.04) continue;
    const key = `${Math.round(lab.L / 0.05)},${Math.round(lab.a / 0.025)},${Math.round(lab.b / 0.025)}`;
    const bin = bins.get(key) ?? { n: 0, L: 0, a: 0, b: 0 };
    bin.n++;
    bin.L += lab.L;
    bin.a += lab.a;
    bin.b += lab.b;
    bins.set(key, bin);
    total++;
  }
  if (total === 0) return [];
  const pool = [...bins.values()].map((x) => ({ n: x.n, L: x.L / x.n, a: x.a / x.n, b: x.b / x.n }));
  pool.sort((x, y) => y.n - x.n || x.L - y.L);
  const clusters: { n: number; L: number; a: number; b: number }[] = [];
  const used = new Set<number>();
  for (let i = 0; i < pool.length; i++) {
    if (used.has(i)) continue;
    const c = { ...pool[i] };
    let { L, a, b } = c;
    L *= c.n;
    a *= c.n;
    b *= c.n;
    let n = c.n;
    for (let j = i + 1; j < pool.length; j++) {
      if (used.has(j)) continue;
      const o = pool[j];
      if (Math.hypot(o.L - c.L, o.a - c.a, o.b - c.b) < 0.09) {
        used.add(j);
        L += o.L * o.n;
        a += o.a * o.n;
        b += o.b * o.n;
        n += o.n;
      }
    }
    clusters.push({ n, L: L / n, a: a / n, b: b / n });
  }
  clusters.sort((x, y) => y.n - x.n);
  const top = clusters[0].n;
  const kept: Lch[] = [];
  const counts: number[] = [];
  for (const c of clusters) {
    if (c.n < top * 0.03 || c.n < total * 0.005) continue;
    const lch = labToLch(c);
    // The anti-aliased edge of a shape: the same hue, toward the background,
    // far less present than the shape itself. A logo drawn at 64 px has a lot.
    const shade = kept.findIndex((k, i) => hueDistance(k.h, lch.h) < 20 && c.n < counts[i] * 0.35);
    if (shade >= 0) continue;
    kept.push(lch);
    counts.push(c.n);
  }
  return kept.slice(0, max).map(lchToHex);
}
