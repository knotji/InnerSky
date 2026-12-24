const WINDOW = 10 * 60_000;
const DAY = 24 * 60 * 60_000;
const MOST_A_DAY = 60;
const MOST_VISITORS = 5000;
// Oldest visit first inside each list, and the visitor who asked longest ago first in the map.
const seen = new Map<string, number[]>();

/** Lets one visitor ask `most` times in ten minutes and sixty times a day, so nobody uses up the free quota alone. */
export function allowed(who: string, most = 8, now = Date.now()) {
  for (const [key, times] of seen) if (times[times.length - 1] <= now - DAY) seen.delete(key);
  const today = (seen.get(who) ?? []).filter((time) => time > now - DAY);
  if (today.length >= MOST_A_DAY || today.filter((time) => time > now - WINDOW).length >= most) return false;
  seen.delete(who);
  seen.set(who, [...today, now]);
  if (seen.size > MOST_VISITORS) seen.delete(seen.keys().next().value!);
  return true;
}

/** Railway writes the visitor's address into x-real-ip, and adds it at the end of x-forwarded-for. */
export const visitor = (headers: Headers) => headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "unknown";

export const visitors = () => seen.size;
