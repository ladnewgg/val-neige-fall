export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Charge data/*.json dans SQLite dès le démarrage du serveur.
    const { getDb } = await import("./lib/db");
    getDb();
  }
}
