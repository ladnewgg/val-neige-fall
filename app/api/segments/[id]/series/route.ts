import type { NextRequest } from "next/server";
import { handle } from "@/lib/http";
import { segmentSeries } from "@/lib/service";

export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => segmentSeries(id));
}
