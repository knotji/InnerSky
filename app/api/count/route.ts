import { countFrom } from "@/lib/count";
import { fromElsewhere } from "@/lib/body";
import { visitor } from "@/lib/limit";

const KINDS = ["open"];

/** The page says it was opened. Nothing about the visitor is kept: one more for today, that is all. */
export async function POST(request: Request) {
  if (fromElsewhere(request)) return new Response(null, { status: 403 });
  const what = new URL(request.url).searchParams.get("what") ?? "";
  if (!KINDS.includes(what)) return new Response(null, { status: 400 });
  countFrom(visitor(request.headers), what);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
