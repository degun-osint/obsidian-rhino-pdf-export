// Page-by-page pixel comparison of two PDFs, for `npm run test:render -- --against`.
// pdftoppm (poppler) rasterizes each page to PPM; the comparison is exact.
import { spawnSync } from "child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { crc32, deflateSync } from "zlib";

export const hasPdftoppm = () => spawnSync("pdftoppm", ["-v"]).error === undefined;

/** Rasterize every page of `pdf` at `dpi`. Returns [{ w, h, rgb }]. */
export function rasterize(pdf, dpi = 60) {
  const dir = mkdtempSync(join(tmpdir(), "rhino-px-"));
  try {
    const r = spawnSync("pdftoppm", ["-r", String(dpi), pdf, join(dir, "p")]);
    if (r.status !== 0) throw new Error(`pdftoppm failed on ${pdf}: ${r.stderr}`);
    // p-1.ppm or p-01.ppm, depending on the page count.
    const files = readdirSync(dir).sort((a, b) => Number(a.match(/(\d+)\.ppm$/)[1]) - Number(b.match(/(\d+)\.ppm$/)[1]));
    return files.map((f) => readPpm(readFileSync(join(dir, f))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function readPpm(buf) {
  // P6 <ws> width <ws> height <ws> maxval <single ws> data
  const header = [];
  let i = 0;
  while (header.length < 4) {
    while (/\s/.test(String.fromCharCode(buf[i]))) i++;
    let tok = "";
    while (!/\s/.test(String.fromCharCode(buf[i]))) tok += String.fromCharCode(buf[i++]);
    header.push(tok);
  }
  i++;
  const [magic, w, h] = header;
  if (magic !== "P6") throw new Error(`unexpected PPM ${magic}`);
  return { w: Number(w), h: Number(h), rgb: buf.subarray(i) };
}

/** Number of differing pixels and their bounding box, or null if identical. */
export function diffPage(a, b) {
  if (!a || !b) return { size: true, count: Infinity };
  if (a.w !== b.w || a.h !== b.h) return { size: true, count: Infinity };
  if (a.rgb.equals(b.rgb)) return null;
  let count = 0, x0 = a.w, y0 = a.h, x1 = -1, y1 = -1;
  for (let p = 0, n = a.w * a.h; p < n; p++) {
    const o = p * 3;
    if (a.rgb[o] !== b.rgb[o] || a.rgb[o + 1] !== b.rgb[o + 1] || a.rgb[o + 2] !== b.rgb[o + 2]) {
      count++;
      const x = p % a.w, y = (p / a.w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { count, box: [x0, y0, x1, y1] };
}

/**
 * Side by side: reference, current, and their difference (the current page
 * faded, differing pixels in red). Pages of different sizes are padded.
 */
export function writeDiffPng(file, a, b) {
  const blank = { w: 1, h: 1, rgb: Buffer.from([255, 255, 255]) };
  a ??= blank; b ??= blank;
  const w = Math.max(a.w, b.w), h = Math.max(a.h, b.h), gap = 8, W = w * 3 + gap * 2;
  const out = Buffer.alloc(W * h * 3, 0x80);
  const px = (img, x, y) => (x < img.w && y < img.h ? img.rgb.subarray((y * img.w + x) * 3, (y * img.w + x) * 3 + 3) : null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pa = px(a, x, y), pb = px(b, x, y);
      const put = (col, c) => c && c.copy(out, (y * W + col * (w + gap) + x) * 3);
      put(0, pa); put(1, pb);
      const same = pa && pb && pa[0] === pb[0] && pa[1] === pb[1] && pa[2] === pb[2];
      const fade = pb ? Buffer.from([...pb].map((v) => 200 + (v * 55) / 255)) : Buffer.from([255, 255, 255]);
      put(2, same ? fade : Buffer.from([230, 0, 0]));
    }
  }
  writeFileSync(file, encodePng(W, h, out));
}

function encodePng(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}
