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
