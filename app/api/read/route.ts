import { readSky } from "@/lib/gemini";
import { allowed } from "@/lib/limit";
import { voices } from "@/lib/voices";

const MOST_BYTES = 1_500_000;
const say = (status: number, body: object) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > MOST_BYTES) return say(413, { problem: "size" });
  const photo = Buffer.from(await request.arrayBuffer());
  if (photo.length > MOST_BYTES) return say(413, { problem: "size" });
  if (photo.length < 100 || photo.readUInt16BE(0) !== 0xffd8) return say(400, { problem: "photo" });
  const voice = Number(new URL(request.url).searchParams.get("voice") ?? 0);
  if (!(voice in voices)) return say(400, { problem: "voice" });

  const who = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "unknown";
  if (!allowed(who)) return say(429, { problem: "often" });

  try {
    const answer = await readSky(photo, voice);
    return say(200, answer ?? { isSky: false });
  } catch (error) {
    console.error("[read]", (error as Error).message);
    return say(503, { problem: "busy" });
  }
}
