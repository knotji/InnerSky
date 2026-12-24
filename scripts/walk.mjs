// Walks the real screens in Chrome and fails on anything a visitor would trip over.
// Usage: npm run build && npm run walk            (starts the built site on port 3412)
//        WALK_URL=https://innersky.knotji.dev npm run walk
// Gemini is never called: the browser's requests to /api/read are answered here.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 3412;
const DEBUG = 9412;
const url = process.env.WALK_URL ?? `http://127.0.0.1:${PORT}/`;
const chrome =
  process.env.CHROME ??
  ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((file) => fs.existsSync(file));
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "walk-"));
const started = [];
const failures = [];
const check = (ok, what) => (ok ? console.log("  ok  ", what) : (failures.push(what), console.log("  FAIL", what)));
const finish = (code) => {
  for (const child of started) child.kill();
  setTimeout(() => {
    // Chrome may still hold its folder for a moment on Windows; a leftover temp folder is not a failure.
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
    } catch {}
    process.exit(code);
  }, 500);
};
setTimeout(() => (console.log("  FAIL took longer than 110 seconds"), finish(1)), 110_000);

if (!process.env.WALK_URL) {
  // A server left over from an earlier run would be walked in place of this build, with nobody noticing.
  if (await fetch(url).then(() => true, () => false)) {
    console.log(`  FAIL something already answers on port ${PORT}: stop it first`);
    fs.rmSync(profile, { recursive: true, force: true });
    process.exit(1);
  }
  started.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GEMINI_API_KEY: "" } }));
  for (let i = 0; i < 80 && !(await fetch(url).then((r) => r.ok, () => false)); i++) await wait(250);
}
// The runners of GitHub do not let Chrome build its sandbox.
started.push(spawn(chrome, [...(process.env.CI ? ["--no-sandbox"] : []), "--headless=new", `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" }));
let pages;
for (let i = 0; i < 80 && !pages?.length; i++) pages = await fetch(`http://127.0.0.1:${DEBUG}/json`).then((r) => r.json(), () => wait(250));
const socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
await new Promise((resolve) => (socket.onopen = resolve));

let sent = 0;
const waiting = {};
const errors = [];
// What the next request for a reading gets: a status and a body, or "stall" for no answer at all.
let reading = { status: 200, body: { name: "ฟ้าที่กำลังคลายตัว", look: "เมฆตรงกลางกำลังจางไปทีละนิด", heal: "อะไรที่หนักอยู่ ค่อย ๆ วางลงบ้างก็ได้นะ", step: "ยืนขึ้นแล้วเหยียดแขนขึ้นเหนือหัวสักครู่" } };
const good = reading;
let asked = 0;
const send = (method, params = {}) => new Promise((resolve) => ((waiting[++sent] = resolve), socket.send(JSON.stringify({ id: sent, method, params }))));
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) return waiting[message.id](message.result ?? message);
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description?.split("\n")[0]);
  if (message.method === "Log.entryAdded" && message.params.entry.level === "error" && !/api\/read/.test(message.params.entry.url ?? "")) errors.push(message.params.entry.text);
  if (message.method !== "Fetch.requestPaused") return;
  const { requestId } = message.params;
  asked++;
  if (reading === "stall") return;
  send("Fetch.fulfillRequest", { requestId, responseCode: reading.status, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from(JSON.stringify(reading.body)).toString("base64") });
};
const page = async (code) => {
  const result = await send("Runtime.evaluate", { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) errors.push(result.exceptionDetails.exception?.description?.split("\n")[0]);
  return result.result?.value;
};
const until = async (code, most = 9000) => {
  for (const from = Date.now(); Date.now() - from < most; await wait(100)) if (await page(`return !!(${code})`)) return true;
  return false;
};
const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true }).then(() => send("Emulation.setTouchEmulationEnabled", { enabled: true }));
const open = async () => (await send("Page.navigate", { url }), await until("document.querySelector('main h1')"), await wait(500));
const tap = (words) => page(`[...document.querySelectorAll('button,a')].find((b)=>b.innerText.replace(/\\s+/g,' ').trim()===${JSON.stringify(words)}).click()`);
// The photo goes in the way a visitor's would: through the file button.
const choose = async (file) => {
  const { root } = await send("DOM.getDocument");
  const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[type=file]:not([capture])" });
  await send("DOM.setFileInputFiles", { nodeId, files: [path.resolve(file)] });
};
const key = async (name, code) => (await send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code: name, windowsVirtualKeyCode: code }), await send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code }));
const text = () => page("return document.querySelector('main').innerText");
const screen = () => page("return document.querySelector('main').className");
const told = () => until("document.querySelector('h1.told')", 6000);
// WALK_SHOTS=folder keeps a picture of each screen for a person to look at.
const shot = async (name) => {
  if (!process.env.WALK_SHOTS) return;
  await wait(800); // let the glide between screens finish
  fs.mkdirSync(process.env.WALK_SHOTS, { recursive: true });
  fs.writeFileSync(path.join(process.env.WALK_SHOTS, `${name.replace(/\W+/g, "-")}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
};
// Everything a finger must hit is at least 44 px, nothing runs off the side, and there is exactly one heading for screen readers.
const sound = async (name) => {
  await shot(name);
  const found = await page(`const seen=(e)=>{const r=e.getBoundingClientRect();return r.width>1&&r.bottom>0&&r.top<innerHeight&&e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})};
    return {small:[...document.querySelectorAll('button,a[href],label')].filter((e)=>seen(e)&&!e.disabled).map((e)=>[e.innerText.trim().slice(0,16)||e.tagName,e.getBoundingClientRect()]).filter(([,r])=>r.width<44||r.height<44).map(([t,r])=>t+' '+Math.round(r.width)+'x'+Math.round(r.height)),
      sideways:document.documentElement.scrollWidth>innerWidth,h1:document.querySelectorAll('h1').length,ai:/\\bAI\\b|เอไอ/.test(document.body.innerText)}`);
  check(!found.small.length, `${name}: touch targets at least 44 px ${found.small.join(", ")}`);
  check(!found.sideways && found.h1 === 1 && !found.ai, `${name}: no sideways scroll, one heading, the word AI nowhere`);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await send("DOM.enable");
await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/read*" }] });
// As inside LINE or Instagram, where sharing a file is not offered and the picture is shown instead.
await send("Page.addScriptToEvaluateOnNewDocument", { source: "navigator.canShare = () => false" });
await size(390, 844);

console.log("headers");
const head = await fetch(url).then((r) => r.headers);
for (const name of ["content-security-policy", "strict-transport-security", "x-content-type-options", "x-frame-options", "referrer-policy"]) check(head.has(name), name);
const html = await fetch(url).then((r) => r.text());
check(/วันนี้ฟ้าเป็นยังไงบ้าง/.test(html) && !/class="stage early"/.test(html), "the first screen is in the page itself, visible before any script runs");

console.log("a sky, then home, twice");
await open();
await sound("home");
check(/อยู่ในเครื่องนี้เท่านั้น/.test(await text()), "home says the last photo stays on this device");
const long = await page("return history.length");
for (const round of [1, 2]) {
  await choose("public/skies/dusk.jpg");
  check(await told(), `round ${round}: the sentence arrives`);
  if (round === 1) await sound("answer");
  await tap("โยนฟ้าผืนใหม่");
  check(await until("[...document.querySelectorAll('button')].some((b)=>b.innerText==='ดูฟ้าผืนล่าสุด')", 3000), `round ${round}: back home, with the last sky to return to`);
}
check((await page("return history.length")) <= long + 1, "two skies add one step to the back button, not four");

console.log("the saved picture");
await tap("ดูฟ้าผืนล่าสุด");
await told();
await until("!document.querySelector('.row .go').disabled", 6000);
await tap("เก็บภาพนี้ไว้");
check(await until("document.querySelector('dialog[open] img')", 3000), "the picture opens as a dialog");
await key("Escape", 27);
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await page("return !!document.querySelector('h1.told')")), "Escape closes it and the sky is still there");
check(await until("document.activeElement?.innerText==='เก็บภาพนี้ไว้'", 2000), "focus returns to the button that opened it");
// Closing steps the history back, which takes a moment longer than a person needs to tap again.
await until("!history.state?.innersky?.sheet", 2000);
await tap("เก็บภาพนี้ไว้");
await until("document.querySelector('dialog[open]')", 3000);
await page("history.back()");
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await page("return !!document.querySelector('h1.told')")), "the back button closes it too");

console.log("the photo on this device");
await page("document.querySelector('.after').scrollIntoView()");
await sound("answer lower");
await tap("ลบฟ้าผืนนี้ออกจากเครื่อง");
check((await until("/ลบออกจากเครื่องแล้ว/.test(document.querySelector('main').innerText)", 3000)) && (await page("return localStorage.getItem('innersky.last')===null&&![...document.querySelectorAll('button')].some((b)=>b.innerText==='ดูฟ้าผืนล่าสุด')")), "deleting removes it from the device and from the first screen");

console.log("when Gemini cannot look");
await open();
reading = { status: 503, body: { problem: "busy" } };
await choose("public/skies/noon.jpg");
check((await told()) && /หยิบประโยคที่เราเขียนไว้/.test(await text()) && /เราเขียนเอง/.test(await text()), "busy: a ready-made sentence that says who wrote it");
reading = { status: 200, body: { isSky: false } };
await tap("โยนฟ้าผืนใหม่");
await until("document.querySelector('label.go')", 3000);
await choose("public/skies/night.jpg");
check(await until("/ยังไม่เห็นฟ้าในรูปนี้/.test(document.querySelector('main').innerText)", 6000), "not a sky: asks for another photo");
await sound("no sky");

console.log("small phone");
await size(320, 568);
await open();
check(await page("const r=document.querySelector('label.go.phone,label.go').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0"), "320x568: the photo button is on the first screen");
await sound("small phone");
await size(390, 844);

console.log("a connection that never answers");
await open();
reading = "stall";
await choose("public/skies/dusk.jpg");
await until("[...document.querySelectorAll('button')].some((b)=>b.innerText==='ยกเลิก')", 3000);
await tap("ยกเลิก");
check(await until("document.querySelector('label.go')&&!document.querySelector('h1.told')", 3000), "cancel leaves the looking screen at once");
await choose("public/skies/dusk.jpg");
const from = Date.now();
check((await until("document.querySelector('h1.told')", 29000)) && Date.now() - from > 20000 && /หยิบประโยคที่เราเขียนไว้/.test(await text()), `gives a ready-made sentence after ${Math.round((Date.now() - from) / 1000)} s instead of looking forever`);

check(!errors.length, `no errors in the browser ${[...new Set(errors)].join(" | ")}`);
console.log(failures.length ? `\n${failures.length} failed` : "\nall passed");
finish(failures.length ? 1 : 0);
