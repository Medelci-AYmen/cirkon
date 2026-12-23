import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { requestLot } from "@/app/lot-actions";
import { LotItem, LotList } from "@/app/lot-item";
import { PriceForm } from "@/app/price-form";
import { Empty, PageHeader } from "@/app/ui";
import { type Lot, tonnes, trips, type Truck } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Collectes disponibles | SYMBIOSE" };

async function Pickups() {
  const [lots, trucks] = await Promise.all([
    read<Lot[]>("/lots").then((rows) => rows ?? []),
    read<Truck[]>("/trucks").then((rows) => rows ?? []),
  ]);
  if (lots.length === 0) {
    return (
      <Empty>
        Aucune collecte pour le moment. Un lot apparaît ici quand il est vendu.
      </Empty>
    );
  }
  return (
    <LotList>
      {lots.map((lot) => (
        <LotItem key={lot.id} lot={lot} price="" extra={trips(lot.quantity_kg, trucks)}>
          <PriceForm
            action={requestLot.bind(null, lot.id)}
            title="Proposer un prix de transport"
            label={`Proposer un prix de transport : ${lot.material_label}, ${tonnes(lot.quantity_kg)}`}
            field="Prix pour tous les trajets, en DA"
            submit="Envoyer ce prix"
          />
        </LotItem>
      ))}
    </LotList>
  );
}

export default function PickupsPage() {
  return (
    <>
      <PageHeader
        title="Collectes disponibles"
        intro="Ces lots sont vendus. Il leur manque un transporteur : le vendeur choisit et paie le transport."
      />
      <Suspense fallback={<LoadingText />}>
        <Pickups />
      </Suspense>
    </>
  );
}
