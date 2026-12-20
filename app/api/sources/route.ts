import type { NextRequest } from "next/server";
import { handle } from "@/lib/http";
import { sourcesSummary } from "@/lib/service";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  return handle(() => sourcesSummary(q.get("from"), q.get("to")));
}
