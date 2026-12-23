import { Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { LotJourney } from "@/app/lot-journey";
import { MaterialSample } from "@/app/material-sample";
import { CodesTodo } from "@/app/codes-todo";
import { Bar, ButtonLink, PageHeader, Panel, StatTiles, Todo } from "@/app/ui";
import { type Lot, type LotRequest, obtained, sumBy, tonnes } from "@/lib/lots";
import { ROLES } from "@/lib/roles";
import { read } from "@/lib/session";

async function Overview() {
  const [lots, requests] = await Promise.all([
    read<Lot[]>("/lots").then((rows) => rows ?? []),
    read<LotRequest[]>("/requests").then((rows) => rows ?? []),
  ]);
  const mine = obtained(requests);
  const toWeigh = mine.filter((lot) => lot.status === "arrive").length;
  const waiting = requests.filter((request) => request.status === "en_attente").length;
  const toAnswer = requests.filter((request) => request.your_turn).length;
  const byMaterial = [...new Set(lots.map((lot) => lot.material_label))]
    .map((label) => {
      const rows = lots.filter((lot) => lot.material_label === label);
      return { label, code: rows[0].material_code, mass: sumBy(rows, (lot) => lot.quantity_kg) };
    })
    .sort((a, b) => b.mass - a.mass);

  return (
    <>
      {toAnswer > 0 && (
        <Todo href="/factory/demandes" action="Répondre">
          {toAnswer > 1
            ? `${toAnswer} propositions attendent votre réponse.`
            : "1 proposition attend votre réponse."}
        </Todo>
      )}
      <CodesTodo role="factory" />
      {toWeigh > 0 && (
        <Todo href="/factory/receptions" action="Peser">
          {toWeigh > 1 ? `${toWeigh} lots sont à peser.` : "1 lot est à peser."}
        </Todo>
      )}
      <StatTiles
        tiles={[
          {
            label: "Lots disponibles",
            value: String(lots.length),
            detail: "à acheter",
          },
          {
            label: "Poids disponible",
            value: tonnes(sumBy(lots, (lot) => lot.quantity_kg), 0),
            detail: "annoncé par les vendeurs",
          },
          {
            label: "Négociations",
            value: String(waiting),
            detail: `dont ${toAnswer} à vous de répondre`,
          },
          {
            label: "Lots achetés",
            value: String(mine.length),
            detail: `dont ${mine.filter((lot) => lot.status === "livre").length} pesés`,
          },
        ]}
      />

      <div className="mt-12 grid gap-12">
        <Panel
          title="Disponible par matériau"
          intro="Choisissez un matériau pour voir ses lots."
          link={{ href: "/factory/lots", label: "Tous les lots" }}
        >
          {byMaterial.length === 0 && (
            <p className="text-sm text-muted">Aucun lot publié pour le moment.</p>
          )}
          <ul className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
            {byMaterial.map(({ label, code, mass }) => (
              <li key={label}>
                <Link
                  href={`/factory/lots?materiau=${encodeURIComponent(label)}`}
                  className="group block"
                >
                  <span className="block overflow-hidden">
                    <MaterialSample
                      code={code}
                      sizes="(min-width: 1280px) 270px, 50vw"
                      className="aspect-[4/3] w-full transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none"
                    />
                  </span>
                  <span className="mt-3 mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-medium decoration-copper underline-offset-4 group-hover:underline">
                      {label}
                    </span>
                    <span className="text-sm tabular-nums">{tonnes(mass)}</span>
                  </span>
                  <Bar share={mass / byMaterial[0].mass} title={`${label} : ${tonnes(mass)}`} />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <LotJourney role="factory" statuses={mine.map((lot) => lot.status)} />
      </div>
    </>
  );
}

export default function FactoryPage() {
  return (
    <>
      <PageHeader title="Tableau de bord" intro={ROLES.factory.intro}>
        <ButtonLink href="/factory/lots" icon={Search}>
          Chercher un lot
        </ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Overview />
      </Suspense>
    </>
  );
}
