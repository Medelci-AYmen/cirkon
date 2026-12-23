import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role, User } from "./roles";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8001";

export const SESSION_COOKIE = "zw_session";

/** Appelle le backend avec la session du visiteur. Le jeton reste côté serveur. */
export async function callBackend(path: string, init?: RequestInit) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const headers = new Headers(init?.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (init?.body) headers.set("content-type", "application/json");
  return fetch(`${BACKEND_URL}${path}`, { ...init, headers });
}

export const UNREACHABLE = "Le backend ne répond pas. Vérifiez qu’il est démarré.";

export type FormState = { error: string };

export async function errorOf(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => null);
  return typeof body?.detail === "string" ? body.detail : fallback;
}

/** Envoie une modification au backend, qui vérifie les droits et les valeurs. */
export async function mutate<T = unknown>(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ error: string; data?: T }> {
  try {
    const response = await callBackend(path, { method, body: JSON.stringify(body) });
    if (!response.ok) {
      return { error: await errorOf(response, "Vérifiez les champs, puis réessayez.") };
    }
    return { error: "", data: response.status === 204 ? undefined : await response.json() };
  } catch {
    return { error: UNREACHABLE };
  }
}

/** Lit une donnée pour une page. Renvoie null si elle n'existe pas. */
export async function read<T>(path: string): Promise<T | null> {
  const response = await callBackend(path);
  if (response.status === 401) redirect("/login");
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Backend : ${response.status}`);
  return response.json();
}

/** Le compte connecté, ou null. Lu une seule fois par requête. */
export const getUser = cache(async (): Promise<User | null> => {
  if (!(await cookies()).has(SESSION_COOKIE)) return null;
  const response = await callBackend("/auth/me");
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Backend : ${response.status}`);
  return response.json();
});

/** Réserve une page à un rôle et renvoie les autres vers leur propre espace. */
export async function requireRole(role: Role): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.role !== role) redirect(`/${user.role}`);
  return user;
}

/** Pour les routes API : la réponse d'erreur à renvoyer, ou null si l'accès est permis. */
export async function denyUnless(role: Role): Promise<Response | null> {
  try {
    const user = await getUser();
    if (user?.role === role) return null;
    return Response.json(
      {
        detail: user
          ? "Votre compte n’a pas accès à cette action."
          : "Votre session est terminée. Reconnectez-vous.",
      },
      { status: user ? 403 : 401 },
    );
  } catch {
    return Response.json(
      { detail: UNREACHABLE },
      { status: 502 },
    );
  }
}
