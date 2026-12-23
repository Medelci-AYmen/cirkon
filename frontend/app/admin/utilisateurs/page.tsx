import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { PageHeader } from "@/app/ui";
import { ROLES, type User } from "@/lib/roles";
import { read, requireRole } from "@/lib/session";
import { ActiveToggle } from "./active-toggle";

export const metadata: Metadata = { title: "Utilisateurs | SYMBIOSE" };

async function UserTable() {
  const admin = await requireRole("admin");
  const users = (await read<User[]>("/users")) ?? [];

  return (
    <div className="mt-10 border-t border-foreground">
    <table className="w-full text-left">
      <thead className="border-b border-line text-sm text-muted">
        <tr>
          <th scope="col" className="py-2 pr-3 font-medium">Compte</th>
          <th scope="col" className="hidden py-2 pr-3 font-medium sm:table-cell">Rôle</th>
          <th scope="col" className="py-2 pr-3 font-medium">État</th>
          <th scope="col" className="py-2"><span className="sr-only">Action</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {users.map((user) => (
          <tr key={user.id}>
            <th scope="row" className="py-3 pr-3 font-medium">{user.username}</th>
            <td className="hidden py-3 pr-3 sm:table-cell">{ROLES[user.role].label}</td>
            <td className="py-3 pr-3">{user.is_active ? "Actif" : "Désactivé"}</td>
            <td className="py-3 text-right">
              {user.id === admin.id ? (
                <span className="text-sm text-muted">Votre compte</span>
              ) : (
                <ActiveToggle user={user} />
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="Utilisateurs"
        intro="Un compte désactivé est déconnecté tout de suite et ne peut plus se connecter."
      />
      <Suspense fallback={<LoadingText />}>
        <UserTable />
      </Suspense>
    </>
  );
}
