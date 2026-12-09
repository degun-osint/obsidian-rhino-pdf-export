// Minimal headless-Chrome driver over the DevTools protocol, mirroring pdf.ts:
// load the file, poll window.__rhinoState, then printToPDF with
// preferCSSPageSize and printBackground. Needs Node 22+ (global WebSocket).
import { spawn } from "child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

export function findChrome() {
  if (process.env.CHROME_PATH) return existsSync(process.env.CHROME_PATH) ? process.env.CHROME_PATH : null;
  return CANDIDATES.find((p) => existsSync(p)) ?? null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Start Chrome, run `fn(browser)`, always kill Chrome and drop its profile. */
export async function withChrome(fn) {
  const bin = findChrome();
  if (!bin) throw new Error("Chrome not found. Install Google Chrome or set CHROME_PATH.");
  const profile = mkdtempSync(join(tmpdir(), "rhino-test-chrome-"));
  const chrome = spawn(bin, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-extensions",
    `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
  ], { stdio: "ignore" });
  try {
    // Port 0 lets Chrome pick a free port; it writes it to DevToolsActivePort.
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      try { port = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]); } catch { await sleep(100); }
    }
    if (!port) throw new Error("Chrome did not open its DevTools port.");
    return await fn({ render: (file, opts) => render(port, file, opts), screenshot: (file, opts) => screenshot(port, file, opts) });
  } finally {
    chrome.kill();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true });
  }
}

/**
 * Load `file`, wait for paged.js, evaluate `afterLayout` then `inspect`
 * (expressions) in the page, print it. `afterLayout` stands for the live
 * preview, which changes a document already laid out. Returns { state, errors, data, pdf (Buffer), ms }.
 */
async function render(port, file, { inspect = "null", timeoutMs = 45000, afterLayout = null, clicks = null } = {}) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const consoleLines = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === "Runtime.consoleAPICalled") consoleLines.push(String(d.params.args?.[0]?.value ?? ""));
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async (expression) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  try {
    await send("Page.enable");
    await send("Page.navigate", { url: `file://${file}` });
    const start = Date.now();
    let state = null;
    while (Date.now() - start < timeoutMs) {
      state = await evaluate("window.__rhinoState || null");
      if (state) break;
      await sleep(250);
    }
    const ms = Date.now() - start;
    const errors = (await evaluate("window.__rhinoErrors || []")) ?? [];
    if (afterLayout && state) await evaluate(afterLayout);
    const data = await evaluate(inspect);
    await sleep(300);
    const printed = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
    const pdf = printed.result?.data ? Buffer.from(printed.result.data, "base64") : null;
    // After printing: the clicks leave the PDF as it would be without them.
    const picks = clicks && state ? await click(send, evaluate, consoleLines, clicks) : null;
    return { state, errors, data, pdf, ms, picks };
  } finally {
    await send("Page.close");
    ws.close();
  }
}

/**
 * The editor's click to select (src/pick.ts), with real mouse clicks: run
 * `script`, then click the middle of the first rectangle of the first visible
 * element of each probe and read what the page logs. Returns, per probe, the
 * logged line (null if none), the element the click hit, and the URL after
 * the clicks (a link must not navigate).
 */
async function click(send, evaluate, consoleLines, { script, probes }) {
  await send("Runtime.enable");
  await evaluate(script);
  const out = [];
  for (const sel of probes) {
    const at = await evaluate(`(() => {
      const el = Array.from(document.querySelectorAll(${JSON.stringify(sel)})).find((e) => { const r = e.getClientRects()[0]; return r && r.width > 0 && r.height > 0; });
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getClientRects()[0], x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, hit: hit ? hit.nodeName.toLowerCase() + (hit.className && typeof hit.className === "string" ? "." + hit.className.trim().split(/\\s+/).join(".") : "") : null };
    })()`);
    if (!at) { out.push({ sel, line: null, hit: null, missing: true }); continue; }
    const before = consoleLines.length;
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
    }
    await sleep(30);
    out.push({ sel, line: consoleLines.slice(before).find((l) => l.startsWith("rhino-pick:")) ?? null, hit: at.hit });
  }
  await sleep(100);
  return { probes: out, href: await evaluate("location.href") };
}

/**
 * Load `file` at `width` CSS pixels, wait for its fonts, and capture the whole
 * page as PNG (Buffer). For the editor's gallery tiles: no paged.js, shown on
 * screen, not printed.
 */
async function screenshot(port, file, { width = 480 } = {}) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params }));
  });
  try {
    await send("Page.enable");
    // Height of the content, not of the window: the document is never shorter than the window.
    await send("Emulation.setDeviceMetricsOverride", { width, height: 600, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `file://${file}` });
    let height = 0;
    for (let i = 0; i < 100 && !height; i++) {
      const r = await send("Runtime.evaluate", {
        expression: `document.readyState === "complete" ? document.fonts.ready.then(() => Math.ceil(document.body.getBoundingClientRect().bottom)) : 0`,
        awaitPromise: true, returnByValue: true,
      });
      height = r.result?.result?.value ?? 0;
      if (!height) await sleep(50);
    }
    const shot = await send("Page.captureScreenshot", {
      format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.max(height, 1), scale: 1 },
    });
    return { png: Buffer.from(shot.result.data, "base64"), height };
  } finally {
    await send("Page.close");
    ws.close();
  }
}
