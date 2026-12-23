import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { MaterialName } from "@/app/material-name";
import { Bar, PageHeader, Panel, StatTiles } from "@/app/ui";
import { count, dinars, gap, LOT_KINDS, type LotKind, sumBy, tonnes } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Statistiques | SYMBIOSE" };

type MaterialStats = {
  code: string;
  label: string;
  lots: number;
  announced_kg: number;
  weighed_lots: number;
  weighed_announced_kg: number;
  weighed_kg: number;
  avoided_kg: number | null;
  potential_avoided_kg: number | null;
  factor_source: string | null;
};

type KindStats = {
  kind: LotKind;
  lots: number;
  sold: number;
  sales_da: number;
  transport_da: number;
  delivered: number;
  delivered_kg: number;
};

const CELL = "py-3 pr-4 text-right last:pr-0";

async function Statistics() {
  const [rows, kinds] = await Promise.all([
    read<MaterialStats[]>("/stats").then((result) => result ?? []),
    read<KindStats[]>("/stats/kinds").then((result) => result ?? []),
  ]);
  const weighed = rows.filter((row) => row.weighed_lots > 0);
  const weighedKg = sumBy(weighed, (row) => row.weighed_kg);
  const announcedKg = sumBy(weighed, (row) => row.weighed_announced_kg);
  const weighedLots = sumBy(weighed, (row) => row.weighed_lots);
  const potential = rows
    .flatMap((row) =>
      row.potential_avoided_kg === null ? [] : [{ ...row, co2: row.potential_avoided_kg }],
    )
    .sort((a, b) => b.co2 - a.co2);
  const missing = rows.filter((row) => row.potential_avoided_kg === null);
  const largest = Math.max(...potential.map((row) => row.co2), 1);

  return (
    <>
      <StatTiles
        tiles={[
          {
            label: "Déchets livrés",
            value: tonnes(weighedKg, 1),
            detail: `${count(weighedLots, "lot")} pesé${weighedLots > 1 ? "s" : ""}, au lieu de la décharge`,
          },
          {
            label: "Écart à la pesée",
            value: announcedKg > 0 ? gap(weighedKg, announcedKg) : "Aucune pesée",
            detail: "poids pesé par rapport au poids annoncé",
          },
          {
            label: "CO₂ évité",
            value: tonnes(sumBy(weighed, (row) => row.avoided_kg ?? 0), 1),
            detail: "sur les lots pesés",
          },
          {
            label: "CO₂ évitable",
            value: tonnes(sumBy(potential, (row) => row.co2), 0),
            detail: "si tous les déchets publiés sont recyclés",
          },
        ]}
      />

      <div className="mt-12 grid gap-12">
        <Panel
          title="Ventes par type de lot"
          intro="Montants des accords conclus. La plateforme n’encaisse aucun paiement."
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm tabular-nums">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">Type</th>
                  {["Publiés", "Vendus", "Ventes", "Transport", "Livrés", "Poids livré"].map((name) => (
                    <th key={name} scope="col" className="py-2 pr-4 text-right font-medium last:pr-0">{name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {kinds.map((row) => (
                  <tr key={row.kind}>
                    <th scope="row" className="py-3 pr-4 font-medium">{LOT_KINDS[row.kind]}</th>
                    <td className={CELL}>{row.lots}</td>
                    <td className={CELL}>{row.sold}</td>
                    <td className={CELL}>{row.sales_da ? dinars(row.sales_da) : "0 DA"}</td>
                    <td className={CELL}>{row.transport_da ? dinars(row.transport_da) : "0 DA"}</td>
                    <td className={CELL}>{row.delivered}</td>
                    <td className={CELL}>{tonnes(row.delivered_kg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted">
            Le CO₂ et les écarts ci-dessous ne comptent que les déchets, pour ne pas compter deux
            fois une matière recyclée puis revendue.
          </p>
        </Panel>

        <Panel
          title="Poids annoncé et poids pesé"
          intro="Le poids annoncé est la quantité du lot, choisie par le constructeur à partir de l’estimation de l’IA."
        >
          {weighed.length === 0 ? (
            <p className="text-sm text-muted">
              Aucun lot pesé pour le moment. La comparaison apparaîtra après la première
              pesée d’une factory.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-sm tabular-nums">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">Matériau</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Lots pesés</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Annoncé</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Pesé</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Écart</th>
                    <th scope="col" className="py-2 text-right font-medium">CO₂ évité</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {weighed.map((row) => (
                    <tr key={row.code}>
                      <th scope="row" className="py-3 pr-4 font-medium">
                        <MaterialName code={row.code} label={row.label} />
                      </th>
                      <td className="py-3 pr-4 text-right">{row.weighed_lots}</td>
                      <td className="py-3 pr-4 text-right">{tonnes(row.weighed_announced_kg)}</td>
                      <td className="py-3 pr-4 text-right font-medium">{tonnes(row.weighed_kg)}</td>
                      <td className="py-3 pr-4 text-right">
                        {gap(row.weighed_kg, row.weighed_announced_kg)}
                      </td>
                      <td className="py-3 text-right">
                        {row.avoided_kg === null ? "Non calculé" : tonnes(row.avoided_kg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          title="CO₂ évitable par matériau"
          intro="Pour tous les lots publiés, avec leur poids annoncé. C’est un potentiel, pas un résultat."
        >
          <ul className="grid gap-5">
            {potential.map((row) => (
              <li key={row.code}>
                <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-medium">
                    <MaterialName code={row.code} label={row.label} />
                  </span>
                  <span className="text-right">
                    <span className="font-medium">
                      {row.co2 < 0
                        ? `${tonnes(-row.co2, 1)} émises en plus`
                        : tonnes(row.co2, 1)}
                    </span>{" "}
                    <span className="text-muted">pour {tonnes(row.announced_kg, 1)}</span>
                  </span>
                </div>
                <Bar
                  share={Math.max(row.co2, 0) / largest}
                  title={`${row.label} : ${tonnes(row.co2, 1)} de CO₂`}
                />
              </li>
            ))}
          </ul>
          {missing.length > 0 && (
            <p className="mt-5 text-sm text-muted">
              Non calculé, faute de facteur dans la source :{" "}
              {missing.map((row) => row.label.toLowerCase()).join(", ")}.
            </p>
          )}
        </Panel>

        <Panel title="Comment le CO₂ est calculé">
          <div className="grid max-w-3xl gap-3 text-sm">
            <p>
              CO₂ évité = poids × (émissions en décharge − émissions du recyclage). Les
              facteurs viennent de l’agence américaine de l’environnement :{" "}
              <a
                href="https://www.epa.gov/waste-reduction-model/documentation-waste-reduction-model"
                className="link"
              >
                US EPA, modèle WARM, version 16 (décembre 2023)
              </a>
              .
            </p>
            <p>
              Ce sont des moyennes américaines, exprimées en équivalent CO₂. Elles donnent
              un ordre de grandeur pour l’Algérie, pas une mesure. Le bois est compté comme
              réemployé, pas broyé. Le recyclage du plâtre émet un peu plus que sa mise en
              décharge dans ce modèle.
            </p>
            <ul className="list-disc pl-5 text-muted">
              {potential.map((row) => (
                <li key={row.code}>
                  {row.label} : {row.factor_source}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
    </>
  );
}

export default function StatisticsPage() {
  return (
    <>
      <PageHeader
        title="Statistiques"
        intro="Ce que la plateforme a livré, et la différence entre le poids annoncé et le poids réel."
      >
        <a
          href="/api/weighings"
          download
          className="btn btn-primary"
        >
          <Download aria-hidden className="size-4" />
          Exporter les pesées (CSV)
        </a>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Statistics />
      </Suspense>
    </>
  );
}
