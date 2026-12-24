import { readUpTo } from "@/lib/body";
import { Busy, readSky } from "@/lib/gemini";
import { allowed, visitor } from "@/lib/limit";
import { voices } from "@/lib/voices";
import { wrote } from "@/lib/wrote";

const MOST_BYTES = 1_500_000;
const say = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** True when a page on another site sent this. The browser says so itself; older ones only name the sending page. */
function fromElsewhere(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  return !URL.canParse(origin) || new URL(origin).host !== host;
}

export async function POST(request: Request) {
  if (fromElsewhere(request)) return say(403, { problem: "origin" });
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "image/jpeg") return say(415, { problem: "type" });
  const voice = Number(new URL(request.url).searchParams.get("voice") ?? 0);
  if (!(voice in voices)) return say(400, { problem: "voice" });
  if (!allowed(visitor(request.headers))) return say(429, { problem: "often" });

  const photo = await readUpTo(request, MOST_BYTES).catch(() => Buffer.alloc(0));
  if (!photo) return say(413, { problem: "size" });
  if (photo.length < 100 || photo.readUInt16BE(0) !== 0xffd8) return say(400, { problem: "photo" });

  try {
    const answer = await readSky(photo, voice, request.signal);
    wrote.gemini++;
    return say(200, answer ?? { isSky: false });
  } catch (error) {
    if (!request.signal.aborted) wrote.spare++;
    console.error("[read]", error instanceof Busy ? error.message : `unexpected ${(error as Error)?.name}`);
    return say(503, { problem: "busy" });
  }
}
