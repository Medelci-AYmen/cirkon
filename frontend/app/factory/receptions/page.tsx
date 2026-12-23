import { QrCode } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { type Groups, LotGroups, LotItem } from "@/app/lot-item";
import { ButtonLink, Empty, PageHeader } from "@/app/ui";
import { type LotRequest, obtained } from "@/lib/lots";
import { read } from "@/lib/session";
import { WeighForm } from "./weigh-form";

export const metadata: Metadata = { title: "Réceptions et pesées | SYMBIOSE" };

const GROUPS: Groups = [
  ["À peser", ["arrive"]],
  ["En route", ["en_transport"]],
  ["Transport à venir", ["vendu", "collecte_demandee", "collecte_acceptee"]],
  ["Livrés", ["livre"]],
];

async function Receptions() {
  const requests = (await read<LotRequest[]>("/requests")) ?? [];
  const lots = obtained(requests);
  if (lots.length === 0) {
    return (
      <Empty link={{ href: "/factory/lots", label: "Voir les lots disponibles" }}>
        Aucun lot ne vous est encore destiné. Achetez d’abord un lot.
      </Empty>
    );
  }
  return (
    <LotGroups lots={lots} groups={GROUPS}>
      {(lot) => (
        <LotItem
          key={lot.id}
          lot={lot}
          role="factory"
        >
          {lot.status === "arrive" && <WeighForm lot={lot} />}
        </LotItem>
      )}
    </LotGroups>
  );
}

export default function ReceptionsPage() {
  return (
    <>
      <PageHeader
        title="Réceptions et pesées"
        intro="Le collecteur scanne votre QR code à chaque arrivée. Quand tous les trajets sont reçus, saisissez le poids réel du lot."
      >
        <ButtonLink href="/factory/qr" icon={QrCode}>Mes QR codes</ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Receptions />
      </Suspense>
    </>
  );
}
