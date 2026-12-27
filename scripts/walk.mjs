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
// The address the site calls its own, in its tags and in the QR code, wherever it happens to be running.
const site = "https://innersky.knotji.dev";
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
setTimeout(() => (console.log("  FAIL took longer than 170 seconds"), finish(1)), 170_000);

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
// The words arrive phrase by phrase and the buttons after them, so "arrived" means the buttons can be seen.
const told = async () => (await until("document.querySelector('h1.told')", 6000)) && (await until("getComputedStyle(document.querySelector('main .row')).opacity==='1'", 6000));
const agent = (userAgent) => send("Emulation.setUserAgentOverride", { userAgent });
// Reads the QR code in a picture the way a phone would see it on another phone's screen: small, and compressed again.
const scan = (wide) =>
  page(`const img=document.querySelector('dialog[open] img');await img.decode();const c=document.createElement('canvas');c.width=${wide};c.height=Math.round(${wide}*img.naturalHeight/img.naturalWidth);
    const x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);
    const again=await createImageBitmap(await new Promise((done)=>c.toBlob(done,'image/jpeg',0.6)));x.drawImage(again,0,0);
    const d=x.getImageData(0,0,c.width,c.height);return jsQR(d.data,d.width,d.height)?.data??''`);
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
await send("Page.addScriptToEvaluateOnNewDocument", { source: fs.readFileSync("node_modules/jsqr/dist/jsQR.js", "utf8") });
await size(390, 844);

if (!process.env.WALK_URL) {
  console.log("older phones");
  // One look-behind in a file sent to the browser stops iPhones before iOS 16.4 from reading that whole file.
  const files = fs.readdirSync(".next/static", { recursive: true }).filter((file) => String(file).endsWith(".js"));
  const bad = files.filter((file) => /\(\?<[=!]/.test(fs.readFileSync(path.join(".next/static", String(file)), "utf8")));
  check(files.length > 3 && !bad.length, `no look-behind pattern in the ${files.length} files sent to the browser${bad.length ? `: ${bad.join(", ")}` : ""}`);
}
console.log("headers");
const head = await fetch(url).then((r) => r.headers);
for (const name of ["content-security-policy", "strict-transport-security", "x-content-type-options", "x-frame-options", "referrer-policy"]) check(head.has(name), name);
const html = await fetch(url).then((r) => r.text());
check(/วันนี้ฟ้าเป็นยังไงบ้าง/.test(html), "the first screen is in the page itself, visible before any script runs");

console.log("what a search engine reads");
const tag = (source, pattern) => source.match(pattern)?.[1] ?? "";
const title = tag(html, /<title>([^<]*)<\/title>/);
const described = tag(html, /<meta name="description" content="([^"]*)"/);
check(title.startsWith("ฟ้าข้างใน | ") && title.length <= 60, `the title says what the site does, in ${title.length} letters`);
check(described.length >= 70 && described.length <= 160 && /ท้องฟ้า/.test(described) && /ฮีลใจ/.test(described), `the description is ${described.length} letters and uses the words people search for`);
const told0 = JSON.parse(tag(html, /<script type="application\/ld\+json">(.*?)<\/script>/s) || "{}");
check(told0["@type"] === "WebSite" && told0.url === site && told0.name === "ฟ้าข้างใน", "structured data gives the site's name and address");
check(tag(html, /<link rel="canonical" href="([^"]*)"/).replace(/\/$/, "") === site, "the home page names itself as the one true address");
const aboutPage = await fetch(new URL("about", url)).then((r) => r.text());
check(/<h1[^>]*>ฟ้าข้างในคืออะไร<\/h1>/.test(aboutPage) && tag(aboutPage, /<link rel="canonical" href="([^"]*)"/) === `${site}/about` && tag(aboutPage, /<title>([^<]*)<\/title>/) !== title, "the about page has its own heading, title and address");
const map = await fetch(new URL("sitemap.xml", url)).then((r) => r.text());
check(map.includes(`<loc>${site}</loc>`) && map.includes(`<loc>${site}/about</loc>`), "the sitemap lists both pages");
check(/href="\/about"/.test(html), "the home page links to the about page");

console.log("a sky, then home, twice");
await open();
await sound("home");
check(/Gemini ของ Google จะดูรูปนี้/.test(await text()) && /เลือกรูปที่มีแต่ฟ้า/.test(await text()), "home says who looks at the photo and what to leave out of it, before one is chosen");
check((await text()).length < 330, `the first screen says it in few words (${(await text()).length} letters)`);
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
check(await page("const i=document.querySelector('dialog[open] img');await i.decode();const r=i.getBoundingClientRect();return Math.abs(r.width/r.height-i.naturalWidth/i.naturalHeight)<0.01"), "the picture is shown in its own shape, not stretched");
check(await page("return document.querySelector('dialog[open] img').src.startsWith('data:image/jpeg')"), "the picture is in the page itself, which in-app browsers can save from a long press");
for (const wide of [1080, 360, 270]) check((await scan(wide)) === site, `the QR code in the picture leads to ${site} when the picture is ${wide} px wide`);
await shot("saved picture");
await key("Escape", 27);
check((await until("!document.querySelector('dialog[open]')", 2000)) && (await page("return !!document.querySelector('h1.told')")), "Escape closes it and the sky is still there");
check(await until("document.activeElement?.innerText==='เก็บภาพนี้ไว้'", 2000), "focus returns to the button that opened it");
// Closing steps the history back, which takes a moment longer than a person needs to tap again.
await until("!history.state?.innersky?.sheet", 2000);
await tap("เก็บภาพนี้ไว้");
await until("document.querySelector('dialog[open]')", 3000);
await page("history.back()");
const sheetClosed = "!document.querySelector('dialog') && !history.state?.innersky?.sheet && document.activeElement?.innerText==='เก็บภาพนี้ไว้'";
check((await until(sheetClosed, 2000)) && (await page("return !!document.querySelector('h1.told')")), "the back button closes it too");

// Reopen in the window between the old dialog losing its open attribute and its native close event.
await tap("เก็บภาพนี้ไว้");
await until("document.querySelector('dialog[open]')", 3000);
await page(`const original = document.querySelector('dialog[open]');
  const open = document.querySelector('main .row button.go');
  window.reopened = false;
  new MutationObserver((_, observer) => {
    if (original.hasAttribute('open')) return;
    observer.disconnect();
    setTimeout(() => {open.click(); window.reopened = true}, 0);
  }).observe(original, {attributes:true, attributeFilter:['open']});
  history.back()`);
await until("window.reopened && document.querySelector('dialog[open]')", 3000);
await wait(250);
check(await page("return window.reopened && !!document.querySelector('dialog[open] img') && history.state?.innersky?.sheet"), "a delayed native close leaves the reopened picture and its history step alone");
await key("Escape", 27);
check(await until(sheetClosed, 3000), "native close has finished before testing an older browser");

console.log("a browser without native dialogs");
await page("for(const name of ['open','showModal','close']) delete HTMLDialogElement.prototype[name]");
await tap("เก็บภาพนี้ไว้");
check(await until("document.querySelector('dialog[open][role=dialog] img')", 3000), "without native dialogs the picture still opens");
await key("Escape", 27);
check(await until(sheetClosed, 3000), "Escape closes the fallback and returns focus");

console.log("the words arrive in turn");
await page("history.back()");
await until("document.querySelector('label.go')", 3000);
await tap("ดูฟ้าผืนล่าสุด");
await until("document.querySelector('h1.told')", 3000);
check(await page("return !document.querySelector('.late')&&!document.querySelector('h1.told .phrase[style]')&&getComputedStyle(document.querySelector('main .row')).visibility==='visible'"), "a sky opened again does not make the reader wait");
await page("history.back()");
await until("document.querySelector('label.go')", 3000);
await choose("public/skies/dusk.jpg");
await until("document.querySelector('h1.told')", 6000);
const turns = await page("return [...document.querySelectorAll('h1.told .phrase')].map((e)=>parseFloat(getComputedStyle(e).animationDelay))");
check(turns.length >= 3 && turns.every((at, index) => !index || at > turns[index - 1]) && turns.at(-1) <= 3.01, `${turns.length} phrases, each later than the one before, the last after ${turns.at(-1)} s`);
check(await page("const s=getComputedStyle(document.querySelector('.row.late'));return s.opacity<0.5&&s.visibility==='hidden'"), "the buttons wait for the words, and cannot be pressed before they are seen");
await told();
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
check(await page("return [...document.querySelectorAll('h1.told .phrase,.late')].every((e)=>getComputedStyle(e).animationName==='none')"), "with reduced motion everything is simply there");
await send("Emulation.setEmulatedMedia", { features: [] });
// Motion coming back starts the arrival once more.
await told();
await tap("ฟังอีกแบบ");
await until("[...document.querySelectorAll('button')].some((b)=>b.innerText==='กลับไปประโยคเดิม')", 3000);
await tap("กลับไปประโยคเดิม");
await until("document.querySelector('h1.told')", 3000);
check(await page("return !document.querySelector('.late')&&!document.querySelector('h1.told .phrase[style]')"), "back from choosing another voice, the same words do not trickle in again");
check(await page("const t=[...document.querySelectorAll('.after .tiny')].find((p)=>p.querySelector('a[href=\"tel:1323\"]'));return !!t&&parseFloat(getComputedStyle(t).fontSize)<=13"), "the hotline is in small print, and still a number to tap");

console.log("the photo on this device");
await page("document.querySelector('.after').scrollIntoView()");
await sound("answer lower");
await page("window.sampleSky=JSON.parse(localStorage.getItem('innersky.last'))");
await tap("ลบฟ้าผืนนี้ออกจากเครื่อง");
check((await until("/ลบออกจากเครื่องแล้ว/.test(document.querySelector('main').innerText)", 3000)) && (await page("return localStorage.getItem('innersky.last')===null&&![...document.querySelectorAll('button')].some((b)=>b.innerText==='ดูฟ้าผืนล่าสุด')")), "deleting removes it from the device and from the first screen");

// Simulate storage events and a click that races ahead of a pending event.
const otherTab = (value) => page(`const key="innersky.last", next=${value};
  if(next) localStorage.setItem(key,JSON.stringify(next)); else localStorage.removeItem(key);
  dispatchEvent(new StorageEvent("storage",{key}))`);
const latest = "[...document.querySelectorAll('button')].some(b=>b.innerText==='ดูฟ้าผืนล่าสุด')";
await otherTab("window.sampleSky");
check(await until(latest), "the latest button appears for a reading saved in a second tab");
await otherTab("null");
check(await until("!" + latest), "the latest button goes away when the second tab removes the picture");
await otherTab("window.sampleSky");
await until(latest);
await page("localStorage.removeItem('innersky.last')");
await tap("ดูฟ้าผืนล่าสุด");
check(await until(`!${latest} && !document.querySelector('h1.told')`), "even before a storage event the deleted picture cannot be reopened");
await otherTab("window.sampleSky");
await until(latest);
await tap("ดูฟ้าผืนล่าสุด");
await told();
await otherTab("({...window.sampleSky,id:'newer'})");
await tap("ลบฟ้าผืนนี้ออกจากเครื่อง");
check((await until(latest)) && (await page("return JSON.parse(localStorage.getItem('innersky.last'))?.id==='newer'")), "removing the displayed reading leaves a newer one untouched");
await otherTab("window.sampleSky");
await tap("ดูฟ้าผืนล่าสุด");
await told();
await otherTab("({...window.sampleSky,photoId:window.sampleSky.id,id:'another-voice',voice:1})");
await tap("ลบฟ้าผืนนี้ออกจากเครื่อง");
check(await until("!localStorage.getItem('innersky.last') && !location.hash && /ลบออกจากเครื่องแล้ว/.test(document.querySelector('main').innerText)", 3000), "a second tab changing the voice does not prevent deleting the same photo");
await otherTab("null");

for (const change of ["deleted", "replaced"]) {
  await otherTab("window.sampleSky");
  await until(latest);
  await tap("ดูฟ้าผืนล่าสุด");
  await told();
  await tap("ฟังอีกแบบ");
  await until("document.querySelector('.voices')", 2000);
  await tap("เหงาแต่สวย");
  await until("document.querySelector('h1 .soft')", 2000);
  await otherTab(change === "deleted" ? "null" : "({...window.sampleSky,id:'newer'})");
  await wait(2600);
  const state = await page("return {home: !!document.querySelector('#privacy') && !location.hash, id:JSON.parse(localStorage.getItem('innersky.last'))?.id ?? null}");
  check(state.home && state.id === (change === "deleted" ? null : "newer"), `a late second voice cannot restore a photo that was ${change}`);
  check(await until("/ฟ้าผืนนี้ไม่ได้อยู่ในเครื่องแล้ว/.test(document.querySelector('main').innerText)", 2000), `and the page says why it went back (${change})`);
}
await otherTab("window.sampleSky");
await until(latest);
await tap("ดูฟ้าผืนล่าสุด");
await told();
await until("!document.querySelector('.row .go').disabled", 6000);
await tap("เก็บภาพนี้ไว้");
await until("document.querySelector('dialog[open]')", 3000);
await otherTab("null");
check(await until("!document.querySelector('dialog,.photo img') && !location.hash && document.querySelector('#privacy')", 3000), "deletion in a second tab hides the saved picture and its underlying photo");
await otherTab("({...window.sampleSky, day:Date.now()-30*86400000+1800})");
await until(latest);
await tap("ดูฟ้าผืนล่าสุด");
check((await told()) && (await until("!location.hash && !document.querySelector('.photo img') && !localStorage.getItem('innersky.last')", 4000)), "an open reading expires without switching tabs");
await otherTab("window.sampleSky");
await until(latest);
await tap("ดูฟ้าผืนล่าสุด");
await told();
await tap("ฟังอีกแบบ");
await until("document.querySelector('.voices')", 2000);
const beforeExpiry = asked;
await page("window.realNow=Date.now; Date.now=()=>window.realNow()+31*86400000");
await tap("เหงาแต่สวย");
check((await until("!location.hash && !localStorage.getItem('innersky.last')", 3000)) && asked === beforeExpiry, "an expired sky is never sent for a second voice");
await page("Date.now=window.realNow;delete window.realNow");

console.log("a second voice near expiry");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await otherTab("({...window.sampleSky,day:Date.now()-29*86400000})");
await until(latest);
await tap("ดูฟ้าผืนล่าสุด");
await told();
await page("window.original=localStorage.getItem('innersky.last')");
const anotherVoice = async () => {
  await tap("ฟังอีกแบบ");
  await until("document.querySelector('.voices')", 2000);
  await tap("เหงาแต่สวย");
  await until("document.querySelector('h1 .soft')", 2000);
};
reading = { status: 503, body: { problem: "busy" } };
await anotherVoice();
check((await told()) && (await page("return localStorage.getItem('innersky.last')===window.original && document.querySelector('main').innerText.includes('กลับไปประโยคเดิม')")), "a busy second voice keeps the previous reading and offers to return to it");
await tap("กลับไปประโยคเดิม");
await until("!document.querySelector('main').innerText.includes('กลับไปประโยคเดิม')");
reading = { status: 200, body: { isSky: false } };
await anotherVoice();
check((await told()) && (await page("const t=document.querySelector('main').innerText; return localStorage.getItem('innersky.last')===window.original && t.includes('ครั้งนี้มองไม่เห็นฟ้า') && t.includes('ลบฟ้าผืนนี้ออกจากเครื่อง')")), "when another voice sees no sky, the original reading and its delete button remain");
reading = good;
await anotherVoice();
check((await told()) && (await page("const saved=JSON.parse(localStorage.getItem('innersky.last')), old=JSON.parse(window.original);return saved.id!==old.id && saved.photoId===old.id && saved.day===old.day")), "a successful second voice keeps the original photo identity and date");

// A longer reading can run out of space. The source still belongs to the device until another tab deletes it.
await page(`window.write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){if(key==='innersky.last')throw new DOMException('full','QuotaExceededError');window.write.call(this,key,value)}`);
await anotherVoice();
check((await told()) && (await page("const t=document.querySelector('main').innerText;return t.includes('ลบฟ้าผืนนี้ออกจากเครื่อง') && t.includes('เครื่องนี้ยังจำประโยคเดิมอยู่')")), "after a failed write the photo can still be removed");
await page("Storage.prototype.setItem=window.write");
await anotherVoice();
await otherTab("null");
await wait(2600);
check(await page("return !location.hash && !document.querySelector('.photo img') && !localStorage.getItem('innersky.last')"), "a reply after a failed write cannot resurrect a deleted photo");

// A retried drawing may finish even after the viewer has gone home.
await page(`const draw=HTMLCanvasElement.prototype.toBlob;let tries=0;
  HTMLCanvasElement.prototype.toBlob=function(done,...args){
    if(this.height!==1920)return draw.call(this,done,...args);
    if(!tries++)return done(null);
    window.finishDrawing=()=>new Promise(resolve=>draw.call(this,b=>{done(b);resolve()},...args));
  };
  window.shared=false;navigator.canShare=()=>true;navigator.share=async()=>{window.shared=true}`);
await otherTab("window.sampleSky");
await until(latest);
await tap("ดูฟ้าผืนล่าสุด");
await until("document.querySelector('.note[role=alert]')", 5000);
await tap("เก็บภาพนี้ไว้");
await until("window.finishDrawing", 5000);
await tap("ลบฟ้าผืนนี้ออกจากเครื่อง");
await until("!location.hash && document.querySelector('#privacy')", 3000);
await page("await window.finishDrawing()");
await wait(250);
check(await page("return !window.shared && !localStorage.getItem('innersky.last')"), "deletion stops a drawing retry from opening the share sheet");
await send("Emulation.setEmulatedMedia", { features: [] });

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

console.log("inside another app");
const seenIn = async (userAgent, name) => {
  await agent(userAgent);
  await open();
  const leave = await page("const e=document.querySelector('.leave');return e&&{text:e.innerText,href:e.querySelector('a')?.getAttribute('href')??''}");
  await sound(name);
  return leave;
};
const line = await seenIn("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0", "inside LINE");
check(/LINE/.test(line?.text ?? "") && /Safari/.test(line?.text ?? "") && /[?&]openExternalBrowser=1/.test(line?.href ?? ""), "inside LINE on an iPhone: says so and offers the way to Safari");
const insta = await seenIn("Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 Instagram 337.0.0.35.90 Android", "inside Instagram");
check(/Instagram/.test(insta?.text ?? "") && (insta?.href ?? "").startsWith("intent://"), "inside Instagram on Android: offers the way to the phone's own browser");
await tap("ก๊อปลิงก์");
check(await until("/ก๊อปแล้ว/.test(document.querySelector('.leave').innerText)||document.querySelector('.leave .address')", 2000), "the address can be copied, or is shown to copy by hand");
check(await page("const n=[...document.querySelectorAll('main p.tiny')].find((p)=>/Gemini/.test(p.innerText)),l=document.querySelector('.leave');return !!n&&n.getBoundingClientRect().top<l.getBoundingClientRect().top"), "the line about Gemini and Google comes before the notice, not pushed down by it");
await agent("Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36");
await open();
check(await page("const e=document.querySelector('.leave');return !!e&&!e.querySelector('a')&&!!e.querySelector('button')"), "inside an unknown Android app: only the address to copy, no link that could end on an error page");
await agent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148");
// An iPhone says so through navigator.standalone when the site was opened from its home-screen icon.
const installed = await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator,'standalone',{value:true,configurable:true})" });
await open();
check(await page("return navigator.standalone===true&&!document.querySelector('.leave')"), "installed on an iPhone's home screen: no such notice, though the phone names it like an in-app browser");
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: installed.identifier });
await agent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0");
await size(320, 568);
await open();
check(await page("const r=document.querySelector('label.go.phone,label.go').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0"), "320x568 inside an app: the photo button is still on the first screen");
await shot("inside an app, small phone");
await size(390, 844);
await agent("");
await open();
check(await page("return !document.querySelector('.leave')"), "a real browser gets no such notice");

console.log("the about page");
check(await page("return (async()=>{for(let i=0;i<40;i++){if(await caches.match('/about'))return true;await new Promise(r=>setTimeout(r,250))}return false})()"), "the about page is saved for a time without internet");
for (const [wide, tall] of [[390, 844], [320, 568]]) {
  await size(wide, tall);
  await send("Page.navigate", { url: new URL("about", url).href });
  await until("document.querySelector('main h1')", 4000);
  await sound(`about ${wide}`);
  await page("scrollTo(0,document.body.scrollHeight)");
  await sound(`about ${wide} lower`);
  check(await page("const [phone, studio]=document.querySelectorAll('.about .tiny a'); return phone.getBoundingClientRect().bottom <= studio.getBoundingClientRect().top"), `about ${wide}: the two footer links have separate tap targets`);
}
await size(390, 844);

console.log("small phone");
for (const [width,height] of [[320,568],[568,320]]) {
  await size(width,height);
  await open();
  check(await page(`await document.fonts.ready;
    const note=document.querySelector('#privacy').getBoundingClientRect();
    const buttons=[...document.querySelectorAll('label.phone')].map(e=>e.getBoundingClientRect());
    return note.height>0 && note.top>=0 && note.left>=0 && note.right<=innerWidth && buttons.length===2 &&
      buttons.every(r=>r.height>0 && note.bottom<=r.top && r.bottom<=innerHeight)`), `${width}x${height}: the full disclosure and both photo buttons are visible in order`);
  await sound(width === 320 ? "small phone" : "small landscape");
}
const dropPhoto = () => page(`const dataTransfer=new DataTransfer();
  const image=await fetch('/skies/noon.jpg').then(r=>r.blob());
  dataTransfer.items.add(new File([image],"sky.jpg",{type:image.type}));
  dispatchEvent(new DragEvent("drop",{dataTransfer}))`);
const beforeDrop = asked;
await page("document.querySelector('#privacy').style.marginTop='120vh'");
await dropPhoto();
check((await until("document.querySelector('#privacy')?.getBoundingClientRect().bottom<=innerHeight", 2000)) && asked===beforeDrop, "a drop off the disclosure scrolls to it without uploading");
await dropPhoto();
check((await until("/ยังไม่เห็นฟ้าในรูปนี้/.test(document.querySelector('main').innerText)", 6000)) && asked===beforeDrop+1, "a new drop with the disclosure visible sends the picture once");
await open();
await send("Emulation.setPageScaleFactor", { pageScaleFactor: 3 });
const beforeZoom = asked;
await dropPhoto();
check((await until("document.querySelector('.review input')", 2000)) && asked===beforeZoom, "at high zoom a partly visible disclosure blocks a drop and offers an acknowledgement");
check(await page("return !document.querySelector('input[type=file]').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))"), "the camera also waits for the disclosure");
await page("document.querySelector('.review input').click()");
await dropPhoto();
check((await until("/ยังไม่เห็นฟ้าในรูปนี้/.test(document.querySelector('main').innerText)", 6000)) && asked===beforeZoom+1, "after acknowledging, a zoomed visitor can send one picture");
await dropPhoto();
check((await until("document.querySelector('.review input:not(:checked)')", 2000)) && asked===beforeZoom+1, "a new photo needs its own acknowledgement while still zoomed");
await send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
// The disclosure was on screen at the tap. A phone turned while the camera was open must not lose the photo.
await open();
const beforePick = asked;
await page("document.querySelector('#privacy').style.marginTop='120vh'");
await choose("public/skies/noon.jpg");
check((await until("/ยังไม่เห็นฟ้าในรูปนี้/.test(document.querySelector('main').innerText)", 6000)) && asked===beforePick+1, "a photo already taken is kept, wherever the disclosure is when the camera closes");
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
const waited = (await until("document.querySelector('h1.told')", 29000)) && Date.now() - from;
// The line that says the sentence is ready-made comes in after the words.
await told();
check(waited > 20000 && /หยิบประโยคที่เราเขียนไว้/.test(await text()), `gives a ready-made sentence after ${Math.round(waited / 1000)} s instead of looking forever`);

check(!errors.length, `no errors in the browser ${[...new Set(errors)].join(" | ")}`);
console.log(failures.length ? `\n${failures.length} failed` : "\nall passed");
finish(failures.length ? 1 : 0);
