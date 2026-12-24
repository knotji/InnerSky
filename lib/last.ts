import type { Reading } from "@/lib/gemini";
import type { Photo } from "@/lib/photo";

export type Told = Reading & { why?: "busy" | "often" | "offline" };
export type Kept = { photo: Photo; told: Told; voice: number; day: number };

const LAST = "innersky.last";
const KEPT_FOR = 30 * 24 * 60 * 60_000;

/** The last sky stays on the visitor's device for thirty days. One without a date counts as old. */
export const stale = (day: unknown, now = Date.now()) => typeof day !== "number" || now - day >= KEPT_FOR;

export const forget = () => {
  try {
    localStorage.removeItem(LAST);
  } catch {
    /* private mode: nothing was kept */
  }
};
export const read = (): Kept | null => {
  try {
    const kept: Kept | null = JSON.parse(localStorage.getItem(LAST) ?? "null");
    if (!kept?.told?.name || !kept.photo?.src) return null;
    if (!stale(kept.day)) return kept;
    forget();
    return null;
  } catch {
    return null;
  }
};
export const keep = (last: Kept) => {
  try {
    localStorage.setItem(LAST, JSON.stringify(last));
  } catch {
    /* no room or private mode: the picture on screen still works */
  }
};
