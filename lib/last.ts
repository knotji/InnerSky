import type { Reading } from "@/lib/gemini";
import type { Photo } from "@/lib/photo";

export type Told = Reading & { why?: "busy" | "often" | "offline" };
// Each reading has its own id. Another voice remembers the first reading's id as the photo's identity.
export type Kept = { photo: Photo; told: Told; voice: number; day: number; id?: string; photoId?: string | null };

export const LAST = "innersky.last";
export const KEPT_FOR = 30 * 24 * 60 * 60_000;

/** The last sky stays on the visitor's device for thirty days. One without a date counts as old. */
export const stale = (day: unknown, now = Date.now()) =>
  typeof day !== "number" || !Number.isFinite(new Date(day).getTime()) || now - day >= KEPT_FOR;

const stored = (): Kept | null => JSON.parse(localStorage.getItem(LAST) ?? "null");

// Serialise writes and compare-before-delete across tabs where Web Locks are available.
// Older browsers still check the current record synchronously just before removing it.
async function change<T>(run: () => T): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks?.request) return navigator.locks.request(LAST, run);
  return run();
}

// null identifies an old photo saved before readings had ids. A new upload always has its own id.
export const photoId = (sky: Kept) => sky.photoId === undefined ? sky.id ?? null : sky.photoId;
export const samePhoto = (current: Kept | null, expected: Kept) =>
  !!current && current.day === expected.day && photoId(current) === photoId(expected) && current.photo?.src === expected.photo.src;

export const sameSky = (current: Kept | null, expected: Kept) =>
  !!current && current.id === expected.id && samePhoto(current, expected);

export async function forget(expected: Kept): Promise<"removed" | "changed" | "failed"> {
  try {
    return await change(() => {
      // Delete the displayed photo even if another tab has since given it different words.
      if (!samePhoto(stored(), expected)) return "changed";
      localStorage.removeItem(LAST);
      return "removed";
    });
  } catch {
    return "failed";
  }
}

export const read = (): Kept | null => {
  try {
    const kept = stored();
    if (!kept?.told?.name || !kept.photo?.src || !kept.photo.tint) return null;
    if (![kept.told.name, kept.told.look, kept.told.heal, kept.told.step].every((line) => typeof line === "string" && line)) return null;
    if (!stale(kept.day)) return kept;
    void forget(kept);
    return null;
  } catch {
    return null;
  }
};

/** Another voice is an update to the original reading. Check its version inside the same lock as the write. */
export async function keep(last: Kept, signal?: AbortSignal, source?: Kept) {
  // A different voice may change the words, never the age of the photo. A spare stays on screen only.
  if (source && (last.told.why || !samePhoto(last, source))) return false;
  try {
    return await change(() => {
      if (signal?.aborted) return false;
      if (source && (stale(source.day) || !sameSky(stored(), source))) return false;
      localStorage.setItem(LAST, JSON.stringify(last));
      return true;
    });
  } catch {
    return false;
  }
}
