const WINDOW = 10 * 60_000;
const seen = new Map<string, number[]>();

/** Lets one visitor ask `most` times in ten minutes, so nobody uses up the free quota alone. */
export function allowed(who: string, most = 8, now = Date.now()) {
  for (const [key, times] of seen) if (times[times.length - 1] < now - WINDOW) seen.delete(key);
  const times = (seen.get(who) ?? []).filter((time) => time > now - WINDOW);
  if (times.length >= most) return false;
  seen.set(who, [...times, now]);
  return true;
}
