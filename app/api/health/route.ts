import { wrote } from "@/lib/wrote";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true, wrote }, { headers: { "Cache-Control": "no-store" } });
}
