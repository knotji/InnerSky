import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forget, keep, LAST, photoId, read, type Kept } from "./last";

const first: Kept = {
  id: "one",
  day: Date.now(),
  voice: 0,
  photo: { src: "data:image/jpeg;base64,AA", width: 1, height: 1, tint: { kind: "blue", page: "#fff", ink: "#111" } },
  told: { name: "ฟ้า", look: "เมฆ", heal: "พัก", step: "ยืน" }
};
const second = { ...first, id: "two" };
const voice = { ...second, photoId: photoId(first), voice: 1 };

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key)
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("a stale tab cannot remove a separate upload, even for the same image at the same time", async () => {
  await keep(first);
  const displayed = read()!;
  await keep(second);
  expect(await forget(displayed)).toBe("changed");
  expect(read()).toEqual(second);
  expect(await forget(second)).toBe("removed");
  expect(read()).toBeNull();
  expect(await forget(displayed)).toBe("changed");
});

it.each([first, { ...first, id: undefined }])("removes a photo after other tabs have changed its voice twice", async (original) => {
  await keep(original);
  const displayed = read()!;
  const next = { ...voice, photoId: photoId(displayed) };
  expect(await keep(next, undefined, displayed)).toBe(true);
  const saved = read()!;
  expect(await keep({ ...next, id: "three", photoId: photoId(saved) }, undefined, saved)).toBe(true);
  expect(await forget(displayed)).toBe("removed");
  expect(read()).toBeNull();
  expect(await keep(next, undefined, displayed)).toBe(false);
});

it("a new upload cannot pass as a voice update, even if its pixels and date match", async () => {
  await keep(first);
  expect(await keep(second, undefined, first)).toBe(false);
  expect(read()).toEqual(first);
});

it.each(["deleted", "replaced", "expired", "cancelled"] as const)("checks the original inside the write lock after it was %s", async (event) => {
  await keep(first);
  const next = { ...voice, id: "another voice" };
  const controller = new AbortController();
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("navigator", { locks: { request: (_: string, write: () => boolean) => waiting.then(write) } });
  const save = keep(next, controller.signal, first);
  if (event === "deleted") localStorage.removeItem(LAST);
  if (event === "replaced") localStorage.setItem(LAST, JSON.stringify(second));
  if (event === "expired") vi.spyOn(Date, "now").mockReturnValue(first.day + 30 * 86400_000);
  if (event === "cancelled") controller.abort();
  release();
  expect(await save).toBe(false);
  expect(localStorage.getItem(LAST)).toBe(event === "deleted" ? null : JSON.stringify(event === "replaced" ? second : first));
});

it("updates the same sky once and rejects a later reply from another tab", async () => {
  await keep(first);
  expect(await keep(voice, undefined, first)).toBe(true);
  expect(await keep({ ...voice, id: "late" }, undefined, first)).toBe(false);
  expect(read()).toEqual(voice);
});

it("a new voice preserves the original expiry even on the last day", async () => {
  const day = 86_400_000;
  const original = { ...first, day: first.day - 29 * day };
  await keep(original);
  expect(await keep(voice, undefined, original)).toBe(false);
  expect(read()).toEqual(original);
  const changed = { ...voice, day: original.day };
  expect(await keep(changed, undefined, original)).toBe(true);
  expect(read()).toEqual(changed);
  vi.spyOn(Date, "now").mockReturnValue(original.day + 30 * day);
  expect(read()).toBeNull();
});

it.each(["busy", "often", "offline"] as const)("a spare voice (%s) leaves the saved reading intact", async (why) => {
  await keep(first);
  const spare = { ...voice, told: { ...voice.told, why } };
  expect(await keep(spare, undefined, first)).toBe(false);
  expect(read()).toEqual(first);
  expect(await keep(spare)).toBe(true);
  expect(read()).toEqual(spare);
});

it("ignores dates outside the range the picture can display", async () => {
  localStorage.setItem(LAST, JSON.stringify({ ...first, day: 1e16 }));
  expect(read()).toBeNull();
  expect(await keep(second)).toBe(true);
  expect(read()).toEqual(second);
});

it("still reads and deletes old pictures with no id, comparing their date and source", async () => {
  const old = { ...first, id: undefined };
  await keep(old);
  const displayed = read()!;
  await keep({ ...old, photo: { ...old.photo, src: "data:image/jpeg;base64,AQ" } });
  expect(await forget(displayed)).toBe("changed");
  expect(await forget(read()!)).toBe("removed");
});

it("hides an expired picture immediately and checks it again when its turn to be deleted arrives", async () => {
  const old = { ...first, day: Date.now() - 30 * 86400_000 };
  await keep(old);
  let resume!: () => void;
  const pending = new Promise<void>((resolve) => (resume = resolve));
  vi.stubGlobal("navigator", { locks: { request: (_: string, remove: () => void) => pending.then(remove) } });
  expect(read()).toBeNull();
  localStorage.setItem(LAST, JSON.stringify(second));
  resume();
  await pending;
  expect(read()).toEqual(second);
});

it("does not overwrite the previous photo when space runs out or the visitor cancels", async () => {
  await keep(first);
  expect(await keep(second, AbortSignal.abort())).toBe(false);
  vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
  expect(await keep(second)).toBe(false);
  expect(read()).toEqual(first);
});

it("reports a failed removal, and never revives a photo after expiry even if deletion fails", async () => {
  await keep(first);
  vi.spyOn(localStorage, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
  expect(await forget(first)).toBe("failed");
  expect(read()).toEqual(first);
  await keep({ ...first, day: 0 });
  expect(read()).toBeNull();
});

it("keeps the app usable when storage access is blocked", async () => {
  vi.stubGlobal("localStorage", undefined);
  expect(read()).toBeNull();
  expect(await keep(first)).toBe(false);
  expect(await forget(first)).toBe("failed");
});
