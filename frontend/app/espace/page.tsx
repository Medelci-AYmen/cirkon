import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/session";
import { LoadingText } from "../loading-text";

export const metadata: Metadata = { title: "Mon espace | SYMBIOSE", robots: { index: false } };

async function GoToSpace(): Promise<never> {
  const user = await getUser();
  redirect(user ? `/${user.role}` : "/login");
}

/** Envoie chaque compte vers son tableau de bord, ou vers la connexion. */
export default function SpacePage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <GoToSpace />
    </Suspense>
  );
}
