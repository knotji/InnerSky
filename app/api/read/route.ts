import { fromElsewhere, readUpTo } from "@/lib/body";
import { count } from "@/lib/count";
import { Busy, readSky } from "@/lib/gemini";
import { allowed, visitor } from "@/lib/limit";
import { voices } from "@/lib/voices";
import { wrote } from "@/lib/wrote";

const MOST_BYTES = 1_500_000;
const say = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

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
    wrote.streak = 0;
    count(answer ? "skies" : "not a sky");
    return say(200, answer ?? { isSky: false });
  } catch (error) {
    // `streak` is how many times in a row Gemini failed just now: it still shows an outage after weeks of good answers.
    // `failedAt` lets the watch tell a failure that is still going on from one that ended hours ago with nobody visiting since.
    if (!request.signal.aborted) (wrote.spare++, wrote.streak++, (wrote.failedAt = Date.now()), count("ready"));
    console.error("[read]", error instanceof Busy ? error.message : `unexpected ${(error as Error)?.name}`);
    return say(503, { problem: "busy" });
  }
}
