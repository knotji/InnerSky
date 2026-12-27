/*
 * Opens the app without internet: one copy of "/" and the files it loads. Reading a new sky still needs
 * the server, and photos are never stored here. Nothing under /api/ passes through this file.
 * Raise CACHE with every release that changes the page or the three skies, or old phones keep the old ones.
 */
const CACHE = "innersky-8";
// Other pages worth opening without internet. Each is saved beside "/" with the files it loads.
const PAGES = ["/about"];
const PATIENCE = 4000;
// The .webp ones are what the first screen shows; the .jpg ones are what "try this sky" sends to be read.
const SKIES = ["/skies/night.webp", "/skies/dusk.webp", "/skies/noon.webp", "/skies/night.jpg", "/skies/dusk.jpg", "/skies/noon.jpg"];

const assetsIn = (text) => [...new Set(text.match(/\/_next\/static\/[^"'\\\s)?]+/g) ?? [])];

/** Saves the page last, after everything it needs, so a half-saved page is never served. */
async function keep(response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const before = await (await cache.match("/"))?.text();
  // Unchanged, and every other page is already saved: nothing to do. A page that failed last time gets another try.
  const missing = (await Promise.all(PAGES.map((path) => cache.match(path)))).some((page) => !page);
  if (html === before && !missing) return;
  const wanted = [...assetsIn(html), ...SKIES];
  const pages = [];
  for (const path of PAGES) {
    const page = await fetch(path, { cache: "no-cache" }).catch(() => null);
    if (!page?.ok) {
      // On first use, save what we can. On an update, leave the working pair and its files intact.
      // Rejecting also keeps a new worker from activating over a complete older cache.
      if (await caches.match(path)) throw new Error("Could not refresh " + path);
      continue;
    }
    wanted.push(...assetsIn(await page.clone().text()));
    pages.push([path, page]);
  }
  const store = async (url) => {
    if (await cache.match(url)) return;
    const file = await fetch(url);
    if (!file.ok) throw new Error(`${url} ${file.status}`);
    await cache.put(url, file);
  };
  await Promise.all(wanted.map(store));
  for (const url of wanted.filter((name) => name.endsWith(".css"))) {
    const css = await (await cache.match(url)).text();
    const fonts = [...css.matchAll(/url\(["']?([^"')]+\.woff2)/g)].map(
      (match) => new URL(match[1], new URL(url, location.origin)).pathname
    );
    await Promise.all(fonts.map(store));
    wanted.push(...fonts);
  }
  for (const [path, page] of pages) await cache.put(path, page);
  await cache.put("/", response);
  // A page opened from the previous copy may still be loading its files, so those stay one round longer.
  const alive = new Set([...wanted, ...assetsIn(before ?? "")]);
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/_next/") && !pathname.endsWith(".woff2") && !alive.has(pathname)) await cache.delete(request);
  }
}

async function open(event, url) {
  const saved = async () => {
    const page = await caches.match("/");
    if (!page) return undefined;
    if (url.pathname === "/") return page;
    return PAGES.includes(url.pathname) ? caches.match(url.pathname) : undefined;
  };
  const online = fetch(event.request).then((response) => {
    if (response.status >= 500) throw new Error(String(response.status));
    if (url.pathname === "/" && response.ok) event.waitUntil(keep(response.clone()).catch(() => {}));
    return response;
  });
  event.waitUntil(online.catch(() => {}));
  const slow = new Promise((resolve) => setTimeout(resolve, PATIENCE)).then(saved);
  try {
    return (await Promise.race([online, slow])) ?? (await online);
  } catch {
    return (await saved()) ?? Response.error();
  }
}

addEventListener("install", (event) => {
  event.waitUntil(
    fetch("/", { cache: "no-cache" })
      .then((response) => (response.ok ? keep(response) : Promise.reject(new Error(String(response.status)))))
      .then(() => skipWaiting())
  );
});

addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => clients.claim())
  );
});

addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (event.request.mode === "navigate") event.respondWith(open(event, url));
  else if (url.pathname.startsWith("/_next/static/") || SKIES.includes(url.pathname))
    event.respondWith(caches.match(url.pathname).then((file) => file ?? fetch(event.request)));
});
