import { Users } from "lucide-react";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { LotJourney } from "@/app/lot-journey";
import { type Lot } from "@/lib/lots";
import { ButtonLink, PageHeader, StatTiles } from "@/app/ui";
import { ROLES, type User } from "@/lib/roles";
import { read } from "@/lib/session";

async function Overview() {
  const [users, lots] = await Promise.all([
    read<User[]>("/users").then((rows) => rows ?? []),
    read<Lot[]>("/lots/all").then((rows) => rows ?? []),
  ]);
  const listed = lots.filter((lot) => lot.status !== "retire");
  const active = users.filter((user) => user.is_active).length;
  return (
    <>
    <StatTiles
      tiles={[
        { label: "Comptes", value: String(users.length), detail: "au total" },
        { label: "Actifs", value: String(active), detail: "peuvent se connecter" },
        { label: "Lots", value: String(listed.length), detail: "publiés, tous types réunis" },
        {
          label: "Lots livrés",
          value: String(lots.filter((lot) => lot.status === "livre").length),
          detail: "parcours terminé",
        },
      ]}
    />
    <div className="mt-12">
      <LotJourney role="admin" statuses={listed.map((lot) => lot.status)} />
    </div>
    </>
  );
}

export default function AdministrateurPage() {
  return (
    <>
      <PageHeader title="Tableau de bord" intro={ROLES.admin.intro}>
        <ButtonLink href="/admin/utilisateurs" icon={Users}>
          Gérer les comptes
        </ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Overview />
      </Suspense>
    </>
  );
}
