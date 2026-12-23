import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { MyLots } from "@/app/my-lots";
import { Empty, PageHeader } from "@/app/ui";
import type { Lot } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Mes lots | SYMBIOSE" };

async function Lots() {
  const lots = (await read<Lot[]>("/lots/mine")) ?? [];
  if (lots.length === 0) {
    return (
      <Empty link={{ href: "/constructeur/chantiers", label: "Voir mes chantiers" }}>
        Aucun lot publié. Ouvrez un chantier pour publier ses matériaux.
      </Empty>
    );
  }
  return <MyLots lots={lots} role="constructeur" />;
}

export default function MyLotsPage() {
  return (
    <>
      <PageHeader
        title="Mes lots"
        intro="Suivez chaque lot jusqu’à la livraison. Le suivi d’un lot contient son historique et la preuve de remise."
      />
      <Suspense fallback={<LoadingText />}>
        <Lots />
      </Suspense>
    </>
  );
}
