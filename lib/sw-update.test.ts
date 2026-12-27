import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const script = readFileSync("public/sw.js", "utf8");
const home = (version: string) => new Response("home-" + version);
const about = (version: string) => '<script src="/_next/static/about-' + version + '.js"></script>';

function offlineCopy() {
  const files = new Map<string, string>();
  const cache = {
    match: async (path: string) => (files.has(path) ? new Response(files.get(path)) : undefined),
    put: async (path: string, file: Response) => files.set(path, await file.text()),
    keys: async () => Array.from(files.keys(), (path) => new Request(new URL(path, "https://app.test"))),
    delete: async (request: Request) => files.delete(new URL(request.url).pathname)
  };
  const update = (version: string, status = 200) => {
    const fetch = async (path: string) => path === "/about" ? new Response(about(version), { status }) : new Response("asset");
    const keep = new Function("addEventListener", "caches", "fetch", script + "\nreturn keep;")(
      () => {}, { open: async () => cache, match: cache.match }, fetch
    );
    return keep(home(version));
  };
  return { files, update };
}

it("retries a failed about page on the next visit while keeping the previous offline pages usable", async () => {
  const { files, update } = offlineCopy();
  await update("A");
  await expect(update("B", 503)).rejects.toThrow("/about");
  expect(files.get("/")).toBe("home-A");
  expect(files.get("/about")).toBe(about("A"));
  expect(files.has("/_next/static/about-A.js")).toBe(true);
  await update("B");
  expect(files.get("/")).toBe("home-B");
  expect(files.get("/about")).toBe(about("B"));
  expect(files.has("/_next/static/about-B.js")).toBe(true);
});

it("can save the first home page alone and fill in the missing about page later", async () => {
  const { files, update } = offlineCopy();
  await update("A", 503);
  expect(files.get("/")).toBe("home-A");
  expect(files.has("/about")).toBe(false);
  await update("A");
  expect(files.get("/about")).toBe(about("A"));
});
