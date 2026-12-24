/**
 * A signal that fires after `ms`, or as soon as one of `others` does. Call `done` when the work is over.
 * Plain timers, so phones from before 2024 can use it and tests can move the clock.
 */
export function within(ms: number, ...others: (AbortSignal | null | undefined)[]) {
  const stop = new AbortController();
  const end = () => stop.abort();
  const timer = setTimeout(end, ms);
  for (const other of others) {
    if (other?.aborted) end();
    else other?.addEventListener("abort", end);
  }
  const done = () => {
    clearTimeout(timer);
    for (const other of others) other?.removeEventListener("abort", end);
  };
  return { signal: stop.signal, done };
}
