import { QrCode } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { type Groups, LotGroups, LotItem } from "@/app/lot-item";
import { ButtonLink, Empty, PageHeader } from "@/app/ui";
import { dinars, type Lot, type LotRequest, obtained, tonnes, trips, type Truck } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Mes missions | SYMBIOSE" };

const GROUPS: Groups = [
  ["À charger", ["collecte_acceptee"]],
  ["En route", ["en_transport"]],
  ["Livrées", ["arrive", "livre"]],
];

function progress(lot: Lot, trucks: Truck[]) {
  if (lot.status === "collecte_acceptee") return trips(lot.quantity_kg, trucks);
  if (lot.status !== "en_transport") return undefined;
  return lot.fully_loaded
    ? "Tout est chargé. Scannez le QR code de l’acheteur à l’arrivée."
    : `${tonnes(lot.loaded_kg)} chargées sur ${tonnes(lot.quantity_kg)}`;
}

async function Missions() {
  const [requests, trucks] = await Promise.all([
    read<LotRequest[]>("/requests").then((rows) => rows ?? []),
    read<Truck[]>("/trucks").then((rows) => rows ?? []),
  ]);
  const lots = obtained(requests);
  if (lots.length === 0) {
    return (
      <Empty link={{ href: "/collecteur/collectes", label: "Voir les collectes disponibles" }}>
        Aucune mission. Proposez d’abord un prix pour une collecte.
      </Empty>
    );
  }
  return (
    <LotGroups lots={lots} groups={GROUPS}>
      {(lot) => (
        <LotItem
          key={lot.id}
          lot={lot}
          role="collecteur"
          price={lot.transport_price_da === null ? "Sans prix" : dinars(lot.transport_price_da)}
          extra={progress(lot, trucks)}
        />
      )}
    </LotGroups>
  );
}

export default function MissionsPage() {
  return (
    <>
      <PageHeader
        title="Mes missions"
        intro="Scannez le QR code du vendeur quand le camion est chargé, puis celui de l’acheteur à l’arrivée."
      >
        <ButtonLink href="/collecteur/scan" icon={QrCode}>Scanner un QR code</ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Missions />
      </Suspense>
    </>
  );
}
