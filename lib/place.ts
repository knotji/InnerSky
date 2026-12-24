/**
 * What we remember about one step of the browser's history. `back` means the step before it is our own home,
 * `pending` that no sentence has arrived for it yet, `sheet` that the saved picture was open on top.
 */
export type Place = { sky: "pending" | "told"; back: boolean; sheet?: boolean };

export const placeOf = (state: unknown): Place | null => (state as { innersky?: Place } | null)?.innersky ?? null;

/** Where a page load, or a step back or forward, should land. "back" returns to our own home, "tidy" turns this step into home. */
export function landing(hash: string, kept: boolean, place: Place | null): "home" | "sky" | "back" | "tidy" {
  if (hash !== "#sky") return "home";
  if (kept && place?.sky !== "pending" && !place?.sheet) return "sky";
  return place?.back || place?.sheet ? "back" : "tidy";
}
