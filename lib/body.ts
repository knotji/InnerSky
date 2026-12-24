/** Reads a request body of at most `most` bytes. Stops and gives null as soon as there is more, so a huge upload is never held in memory. */
export async function readUpTo(request: Request, most: number): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > most) return null;
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts, total);
    total += value.byteLength;
    if (total > most) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
}

/** True when a page on another site sent this. The browser says so itself; older ones only name the sending page. */
export function fromElsewhere(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  return !URL.canParse(origin) || new URL(origin).host !== host;
}
