/**
 * How many times a day the site was opened and used. Numbers only, kept in memory: they start again when the
 * server restarts, and no address is stored with them. Shown at /api/health.
 */
type Day = Record<string, number>;
const shared = globalThis as { dayCounts?: Map<string, Day>; dayTellers?: Map<string, number> };
const days = (shared.dayCounts ??= new Map());
// Who reported something today, so one visitor cannot inflate the numbers. Forgotten the next day.
const tellers = (shared.dayTellers ??= new Map());
const KEPT_DAYS = 30;
const MOST_A_DAY = 10;
const MOST_TELLERS = 5000;

/** The date in Thailand, where the visitors are. */
export const dayOf = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

export function count(what: string, now = Date.now()) {
  const day = dayOf(now);
  const today = days.get(day) ?? {};
  today[what] = (today[what] ?? 0) + 1;
  days.set(day, today);
  while (days.size > KEPT_DAYS) days.delete(days.keys().next().value!);
}

/** Counts something a browser reports: ten a day from one address at most. */
export function countFrom(who: string, what: string, now = Date.now()) {
  const day = dayOf(now);
  for (const key of tellers.keys()) {
    if (key.startsWith(day)) break;
    tellers.delete(key);
  }
  const key = `${day} ${who}`;
  const told = tellers.get(key) ?? 0;
  if (told >= MOST_A_DAY || (!told && tellers.size >= MOST_TELLERS)) return false;
  tellers.set(key, told + 1);
  count(what, now);
  return true;
}

export const counts = (): Record<string, Day> => Object.fromEntries(days);
