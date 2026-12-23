const AI_SERVICE_URL = process.env.AI_SERVICE_URL ?? "http://127.0.0.1:8000";

/** Relaie une requête au service IA : le navigateur ne l'appelle jamais directement. */
export async function callAiService(path: string, init?: RequestInit) {
  try {
    const response = await fetch(`${AI_SERVICE_URL}${path}`, init);
    return new Response(response.body, {
      status: response.status,
      headers: {
        "content-type":
          response.headers.get("content-type") ?? "application/json",
      },
    });
  } catch {
    return Response.json(
      { detail: "Le service IA ne répond pas. Vérifiez qu’il est démarré." },
      { status: 502 },
    );
  }
}
