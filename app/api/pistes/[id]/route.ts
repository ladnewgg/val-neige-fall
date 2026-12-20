import type { NextRequest } from "next/server";
import { handle } from "@/lib/http";
import { hourIndex, pisteDetail } from "@/lib/service";

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const at = request.nextUrl.searchParams.get("at");
  return handle(() => pisteDetail(id, hourIndex(at)));
}
