import * as fs from "fs";
import { pathToFileURL } from "url";
import { PAGE_DIMS, type PdfTheme } from "./schema";
import { sessionFile } from "./session";
import { throwIfCancelled } from "./layout";

/**
 * Image compression at export (theme field `imageCompression`).
 *
 * Electron's printToPDF has no quality setting: Chromium embeds each image at
 * the size it was decoded, so a 12-megapixel photo shown a few centimeters
 * wide weighs as much in the PDF as on disk. Before the export window loads
 * the document, each image of the vault and the cover image are scaled down to
 * what the page can show at the preset's resolution (never enlarged) and saved
 * again: a photo as JPEG, even a PNG one, a screenshot as PNG (see outputType).
 *
 * Done in Obsidian's window, from the bytes read through the vault: in the
 * export window, file:// images would taint the canvas. The copies go to the
 * session's private folder and are removed once the PDF is written. Nothing is
 * fetched: web images, SVG, GIF and data: images of the note stay as they are.
 *
 * Export only, never imported by core.ts: it writes files.
 */

export type ImageCompression = PdfTheme["imageCompression"];

/** Resolution of the page box an image is fitted into, and the JPEG quality. */
export const IMAGE_PRESETS: Readonly<Record<Exclude<ImageCompression, "off">, { dpi: number; quality: number }>> = {
  print: { dpi: 300, quality: 0.85 },
  screen: { dpi: 150, quality: 0.75 },
};

/**
 * A copy replaces its image only when clearly smaller: re-encoding an image
 * already small or compressed gains little and loses quality.
 */
export const KEEP_RATIO = 0.9;

export interface Box {
  w: number;
  h: number;
}

const inches = (length: string): number => parseFloat(length) / (length.endsWith("mm") ? 25.4 : 1);

/** The whole page in pixels at `dpi`, orientation applied. */
export function pageBoxPx(theme: Pick<PdfTheme, "pageSize" | "orientation">, dpi: number): Box {
  const dims = PAGE_DIMS[theme.pageSize] ?? PAGE_DIMS.A4;
  const w = Math.round(inches(dims.w) * dpi);
  const h = Math.round(inches(dims.h) * dpi);
  return theme.orientation === "landscape" ? { w: h, h: w } : { w, h };
}

/**
 * The size an image is scaled to, proportions kept, never enlarged, without
 * changing its printed size:
 * - in the body, print.css caps an image's width only (max-width: 100%), and
 *   its natural width in CSS pixels (96 per inch) decides when it is smaller
 *   than the column. Scaled to the page's width at 96 dpi or more, it stays at
 *   least as wide as the page in CSS pixels, so as wide as before on paper. A
 *   cap on the height would shrink a long screenshot on the page.
 * - the cover image fills the page (object-fit: cover): it must still cover
 *   both sides.
 */
export function targetSize(w: number, h: number, box: Box, cover: boolean): Box {
  const scale = Math.min(1, cover ? Math.max(box.w / w, box.h / h) : box.w / w);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** An image of the vault (or embedded by absolute path) in a format a canvas re-encodes. */
export function isCompressibleFile(src: string): boolean {
  if (!src.startsWith("file://")) return false;
  return /\.(jpe?g|png|webp)$/i.test(src.split(/[?#]/)[0]);
}

const COVER_DATA = /^data:image\/(jpeg|png|webp);base64,/i;

/**
 * The image sources of a built document to compress, each once: files of the
 * note's images, and the cover image (a data: URI, see AssetCache). The logo
 * keeps its file: small, and often drawn with sharp edges.
 */
export function compressibleSources(html: string): { src: string; cover: boolean }[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = new Map<string, boolean>();
  for (const img of Array.from(doc.querySelectorAll("img[src]"))) {
    const src = img.getAttribute("src") ?? "";
    const cover = img.classList.contains("cover-image");
    if (cover ? COVER_DATA.test(src) : isCompressibleFile(src)) out.set(src, cover || (out.get(src) ?? false));
  }
  return [...out].map(([src, cover]) => ({ src, cover }));
}

/** An attribute value as an HTML serializer writes it between double quotes. */
const escapeAttr = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/\u00a0/g, "&nbsp;").replace(/"/g, "&quot;");

/**
 * Point every `src` attribute holding `from` at `to`, in the serialized
 * document. render.ts writes the cover's data URI as is, and the body comes
 * out of innerHTML, which escapes `&`, `"` and no-break spaces, and in recent
 * Chromium also `<` and `>`: every form is replaced.
 */
export function replaceImageSrc(html: string, from: string, to: string): string {
  const escaped = escapeAttr(from);
  const forms = new Set([from, escaped, escaped.replace(/</g, "&lt;").replace(/>/g, "&gt;")]);
  const target = `src="${escapeAttr(to)}"`;
  for (const form of forms) html = html.split(`src="${form}"`).join(target);
  return html;
}

/** Whether an RGBA buffer has a pixel that is not fully opaque. */
export function hasTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true;
  return false;
}

/** Pixels looked at to tell a photo from a screenshot: enough for a share, cheap on a large image. */
const COLOR_SAMPLES = 65536;
/** The colors whose share is measured: a screenshot's background, panels and text. */
const FLAT_COLORS = 16;
/**
 * Below this share of its 16 most frequent colors, an image is a photo. A
 * screenshot is mostly flat colors (page, panels, text) even with a photo in
 * it; a photo has none. Set low: a photo with a white sky stays a PNG, which
 * only loses the gain, where a capture taken for a photo would lose its text.
 */
export const PHOTO_FLAT_SHARE = 0.25;

/**
 * The share of the pixels taken by the 16 most frequent colors, from a sample
 * of an RGBA buffer: near 1 for a screenshot, near 0 for a photo.
 */
export function flatShare(rgba: Uint8ClampedArray): number {
  const pixels = rgba.length / 4;
  if (pixels === 0) return 1;
  const step = Math.max(1, Math.floor(pixels / COLOR_SAMPLES));
  const counts = new Map<number, number>();
  let seen = 0;
  for (let p = 0; p < pixels; p += step) {
    const i = p * 4;
    const color = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    counts.set(color, (counts.get(color) ?? 0) + 1);
    seen++;
  }
  const top = [...counts.values()].sort((a, b) => b - a).slice(0, FLAT_COLORS);
  return top.reduce((sum, n) => sum + n, 0) / seen;
}

export type SourceKind = "jpeg" | "png" | "other";

/** The format of an image file, from its first bytes (its name may lie). */
export function sourceKind(bytes: Uint8Array): SourceKind {
  if (bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (bytes.length > 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  return "other";
}

/**
 * What a scaled image is saved as; null to keep its file.
 * - A JPEG, or an opaque WebP, as JPEG.
 * - With transparency, which JPEG cannot carry: PNG, so only when scaled.
 * - A PNG that is a photo (see PHOTO_FLAT_SHARE) as JPEG, even at its own
 *   size: Chromium stores a PNG's pixels without loss in the PDF, often larger
 *   than the file, and a photo loses nothing visible to JPEG.
 * - Any other PNG, a screenshot, stays a PNG: text and thin lines, which JPEG
 *   smears, often kept as evidence. Only scaled down, so at its own size there
 *   is nothing to gain.
 */
export function outputType(kind: SourceKind, transparent: boolean, scaled: boolean, photo: boolean): "image/jpeg" | "image/png" | null {
  if (kind === "jpeg") return "image/jpeg";
  if (transparent) return scaled ? "image/png" : null;
  if (kind === "png" && !photo) return scaled ? "image/png" : null;
  return "image/jpeg";
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** One image scaled into the box and re-encoded; null when it cannot be, or is better kept. */
async function encode(bytes: Uint8Array, box: Box, cover: boolean, quality: number): Promise<{ bytes: Uint8Array; ext: "jpg" | "png" } | null> {
  const kind = sourceKind(bytes);
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
  try {
    const size = targetSize(bitmap.width, bitmap.height, box, cover);
    const scaled = size.w < bitmap.width || size.h < bitmap.height;
    const canvas = createEl("canvas");
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext("2d", { willReadFrequently: kind !== "jpeg" });
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, size.w, size.h);
    // A JPEG has no alpha and is saved as JPEG: nothing to look at.
    const pixels = kind === "jpeg" ? null : ctx.getImageData(0, 0, size.w, size.h).data;
    const transparent = pixels !== null && hasTransparency(pixels);
    const photo = pixels !== null && !transparent && flatShare(pixels) < PHOTO_FLAT_SHARE;
    const type = outputType(kind, transparent, scaled, photo);
    if (!type) return null;
    const blob = await canvasBlob(canvas, type, quality);
    if (!blob) return null;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: type === "image/png" ? "png" : "jpg" };
  } finally {
    bitmap.close();
  }
}

/** Bytes of an image source of the document; null if it cannot be read. */
export type ReadImage = (src: string) => Promise<Uint8Array | null>;

export interface CompressedDocument {
  html: string;
  /** Copies written to the session folder: removeFiles() once the PDF is written. */
  files: string[];
}

/** Remove the copies of a compressed document. */
export function removeFiles(files: readonly string[]): void {
  for (const file of files) {
    try {
      fs.unlinkSync(file);
    } catch {
      /* already gone: the session folder can be emptied */
    }
  }
}

/**
 * The document with its images compressed as the theme says. An image that
 * cannot be read or decoded, or that would not get clearly smaller, stays as
 * it was: compression never fails an export.
 */
export async function compressImages(
  html: string,
  theme: Pick<PdfTheme, "imageCompression" | "pageSize" | "orientation">,
  read: ReadImage,
  signal?: AbortSignal
): Promise<CompressedDocument> {
  if (theme.imageCompression === "off" || !IMAGE_PRESETS[theme.imageCompression]) return { html, files: [] };
  const preset = IMAGE_PRESETS[theme.imageCompression];
  const box = pageBoxPx(theme, preset.dpi);
  const files: string[] = [];
  const stamp = Date.now();
  try {
    for (const { src, cover } of compressibleSources(html)) {
      throwIfCancelled(signal);
      let out: Awaited<ReturnType<typeof encode>> = null;
      let original = 0;
      try {
        const bytes = await read(src);
        if (!bytes) continue;
        original = bytes.byteLength;
        out = await encode(bytes, box, cover, preset.quality);
      } catch (err: unknown) {
        console.warn(`[Rhino PDF] Image not compressed: ${src.slice(0, 120)}`, err);
        continue;
      }
      if (!out || out.bytes.byteLength >= original * KEEP_RATIO) continue;
      const file = sessionFile(`image-${stamp}-${files.length}.${out.ext}`);
      fs.writeFileSync(file, out.bytes, { mode: 0o600 });
      files.push(file);
      html = replaceImageSrc(html, src, pathToFileURL(file).href);
    }
  } catch (err: unknown) {
    removeFiles(files);
    throw err;
  }
  return { html, files };
}
