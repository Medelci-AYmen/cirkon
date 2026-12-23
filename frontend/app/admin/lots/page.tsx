import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { LotGroups, LotItem, SALE_GROUPS } from "@/app/lot-item";
import { Empty, PageHeader } from "@/app/ui";
import type { Lot } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Lots et missions | SYMBIOSE" };

async function AllLots() {
  const lots = (await read<Lot[]>("/lots/all")) ?? [];
  if (lots.length === 0) return <Empty>Aucun lot publié sur la plateforme.</Empty>;
  return (
    <LotGroups lots={lots} groups={SALE_GROUPS}>
      {(lot) => (
        <LotItem key={lot.id} lot={lot} role="admin" />
      )}
    </LotGroups>
  );
}

export default function AdminLotsPage() {
  return (
    <>
      <PageHeader
        title="Lots et missions"
        intro="Tous les lots de la plateforme, y compris ceux qui ont été retirés. Ouvrez le suivi d’un lot pour voir qui a fait quoi, et quand."
      />
      <Suspense fallback={<LoadingText />}>
        <AllLots />
      </Suspense>
    </>
  );
}
