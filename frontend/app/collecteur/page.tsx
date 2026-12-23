import { Truck } from "lucide-react";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { LotJourney } from "@/app/lot-journey";
import { ButtonLink, PageHeader, StatTiles, Todo } from "@/app/ui";
import { type Lot, type LotRequest, obtained, sumBy, tonnes } from "@/lib/lots";
import { ROLES } from "@/lib/roles";
import { read } from "@/lib/session";

async function Overview() {
  const [available, requests] = await Promise.all([
    read<Lot[]>("/lots").then((rows) => rows ?? []),
    read<LotRequest[]>("/requests").then((rows) => rows ?? []),
  ]);
  const missions = obtained(requests);
  const toLoad = missions.filter((lot) => lot.status === "collecte_acceptee").length;
  const moving = missions.filter((lot) => lot.status === "en_transport");
  const waiting = requests.filter((request) => request.status === "en_attente").length;
  const toAnswer = requests.filter((request) => request.your_turn).length;

  return (
    <>
      {toAnswer > 0 && (
        <Todo href="/collecteur/demandes" action="Répondre">
          {toAnswer > 1
            ? `${toAnswer} propositions attendent votre réponse.`
            : "1 proposition attend votre réponse."}
        </Todo>
      )}
      {toLoad > 0 && (
        <Todo href="/collecteur/missions" action="Voir mes missions">
          {toLoad > 1 ? `${toLoad} lots sont à charger.` : "1 lot est à charger."}
        </Todo>
      )}
      <StatTiles
        tiles={[
          { label: "Collectes disponibles", value: String(available.length), detail: "à négocier" },
          { label: "Négociations", value: String(waiting), detail: `dont ${toAnswer} à vous de répondre` },
          { label: "Missions", value: String(missions.length), detail: `dont ${toLoad} à charger` },
          {
            label: "En transport",
            value: tonnes(sumBy(moving, (lot) => lot.loaded_kg), 0),
            detail: "chargées pour ces missions",
          },
        ]}
      />
      <div className="mt-12">
        <LotJourney role="collecteur" statuses={missions.map((lot) => lot.status)} />
      </div>
    </>
  );
}

export default function CollecteurPage() {
  return (
    <>
      <PageHeader title="Tableau de bord" intro={ROLES.collecteur.intro}>
        <ButtonLink href="/collecteur/collectes" icon={Truck}>
          Trouver une collecte
        </ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Overview />
      </Suspense>
    </>
  );
}
