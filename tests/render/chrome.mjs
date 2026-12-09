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
    return await fn({ render: (file, opts) => render(port, file, opts) });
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
async function render(port, file, { inspect = "null", timeoutMs = 45000, afterLayout = null } = {}) {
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
    return { state, errors, data, pdf, ms };
  } finally {
    await send("Page.close");
    ws.close();
  }
}
