import { stationInfo } from "@/lib/service";

export async function GET() {
  return Response.json(stationInfo());
}
