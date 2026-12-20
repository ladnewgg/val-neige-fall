import type { NextRequest } from "next/server";
import { handle } from "@/lib/http";
import { hourIndex, listPistes } from "@/lib/service";

export async function GET(request: NextRequest) {
  const at = request.nextUrl.searchParams.get("at");
  return handle(() => listPistes(hourIndex(at)));
}
