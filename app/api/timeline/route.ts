import { timeline } from "@/lib/service";

/** Toute la semaine heure par heure (pistes, tronçons, sources, géométrie) pour l'interface. */
export async function GET() {
  return Response.json(timeline());
}
