import { BadRequest } from "./service";

/** Exécute un handler d'API et convertit les erreurs de paramètres en 400. */
export function handle(fn: () => unknown): Response {
  try {
    const body = fn();
    if (body === null) return Response.json({ error: "Introuvable" }, { status: 404 });
    return Response.json(body);
  } catch (e) {
    if (e instanceof BadRequest) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
