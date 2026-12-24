import { counts } from "@/lib/count";
import { wrote } from "@/lib/wrote";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true, wrote, days: counts() }, { headers: { "Cache-Control": "no-store" } });
}
