"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@/lib/roles";
import {
  callBackend,
  errorOf,
  type FormState,
  mutate,
  SESSION_COOKIE,
  UNREACHABLE,
} from "@/lib/session";

export async function login(_: FormState, form: FormData): Promise<FormState> {
  let role: User["role"];
  try {
    const response = await callBackend("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: form.get("username"),
        password: form.get("password"),
      }),
    });
    if (!response.ok) {
      return {
        error: await errorOf(response, "Vérifiez le nom d’utilisateur et le mot de passe."),
      };
    }
    const session: { token: string; expires_in: number; user: User } =
      await response.json();
    (await cookies()).set(SESSION_COOKIE, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: session.expires_in,
    });
    role = session.user.role;
  } catch {
    return { error: UNREACHABLE };
  }
  redirect(`/${role}`);
}

export async function logout() {
  // Même si le backend est arrêté, le navigateur doit oublier la session.
  await callBackend("/auth/logout", { method: "POST" }).catch(() => null);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

/** Le backend vérifie que la demande vient bien d'un administrateur. */
export async function setUserActive(
  id: number,
  isActive: boolean,
): Promise<FormState> {
  const result = await mutate("PATCH", `/users/${Number(id)}`, { is_active: isActive });
  if (!result.error) refresh();
  return { error: result.error };
}
