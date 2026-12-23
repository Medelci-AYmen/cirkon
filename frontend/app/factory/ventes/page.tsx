import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { MyLots } from "@/app/my-lots";
import { Empty, PageHeader } from "@/app/ui";
import type { Lot } from "@/lib/lots";
import { read } from "@/lib/session";
import { RecycledForm } from "./recycled-form";

export const metadata: Metadata = { title: "Mes ventes | SYMBIOSE" };

async function Sales() {
  const [lots, materials] = await Promise.all([
    read<Lot[]>("/lots/mine").then((rows) => rows ?? []),
    read<Record<string, string>>("/materials").then((rows) => rows ?? {}),
  ]);
  return (
    <>
      <RecycledForm materials={materials} />
      {lots.length === 0 ? (
        <Empty>Aucun matériau en vente.</Empty>
      ) : (
        <MyLots lots={lots} role="factory" />
      )}
    </>
  );
}

export default function SalesPage() {
  return (
    <>
      <PageHeader
        title="Mes ventes"
        intro="Vendez vos matériaux recyclés aux constructeurs. Le prix est fixe : un achat est conclu tout de suite."
      />
      <Suspense fallback={<LoadingText />}>
        <Sales />
      </Suspense>
    </>
  );
}
