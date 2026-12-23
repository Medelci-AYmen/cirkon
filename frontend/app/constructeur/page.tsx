import { ScanLine } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { LotJourney } from "@/app/lot-journey";
import { MaterialName } from "@/app/material-name";
import { Strata } from "@/app/strata";
import { CodesTodo } from "@/app/codes-todo";
import { Bar, ButtonLink, PageHeader, Panel, StatTiles, StatusBadge, Todo } from "@/app/ui";
import { count, type Lot, type LotRequest, percent, type Project, sumBy, tonnes } from "@/lib/lots";
import { ROLES } from "@/lib/roles";
import { read } from "@/lib/session";

async function Overview() {
  const [projects, lots, requests] = await Promise.all([
    read<Project[]>("/projects").then((rows) => rows ?? []),
    read<Lot[]>("/lots/mine").then((rows) => rows ?? []),
    read<LotRequest[]>("/requests").then((rows) => rows ?? []),
  ]);
  const materials = projects.flatMap((project) => project.materials);
  const estimated = sumBy(materials, (row) => row.mass_kg);
  const remaining = sumBy(materials, (row) => row.remaining_kg);
  const published = estimated - remaining;
  const waste = lots.filter((lot) => lot.kind === "dechet");

  const byMaterial = [...new Set(materials.map((row) => row.code))]
    .map((code) => {
      const rows = materials.filter((row) => row.code === code);
      const mass = sumBy(rows, (row) => row.mass_kg);
      return {
        code,
        label: rows[0].label,
        mass,
        published: mass - sumBy(rows, (row) => row.remaining_kg),
      };
    })
    .sort((a, b) => b.mass - a.mass);

  const waiting = requests.filter((request) => request.your_turn).length;

  return (
    <>
      {waiting > 0 && (
        <Todo href="/constructeur/demandes" action="Répondre">
          {waiting > 1
            ? `${waiting} propositions attendent votre réponse.`
            : "1 proposition attend votre réponse."}
        </Todo>
      )}
      <CodesTodo role="constructeur" />
      {byMaterial.length > 0 && (
        <div className="mt-10">
          <Strata
            labels
            layers={byMaterial.map(({ code, label, mass }) => ({ code, label, kilos: mass }))}
          />
        </div>
      )}
      <StatTiles
        tiles={[
          {
            label: "Chantiers",
            value: String(projects.length),
            detail: "avec une estimation",
          },
          {
            label: "Déchets estimés",
            value: tonnes(estimated, 0),
            detail: "par l’IA, à partir du BIM",
          },
          {
            label: "Déchets publiés",
            value: tonnes(published, 0),
            detail: `${count(waste.length, "lot")}, ${percent(published, estimated)} du total`,
          },
          {
            label: "Reste à publier",
            value: tonnes(remaining, 0),
            detail: "pas encore proposé",
          },
        ]}
      />

      {projects.length > 0 && (
        <div className="mt-12 grid gap-x-10 gap-y-12 xl:grid-cols-2">
          <Panel
            title="Mes chantiers"
            intro="Part déjà publiée en lots."
            link={{ href: "/constructeur/chantiers", label: "Tous les chantiers" }}
          >
            <ul className="grid gap-5">
              {projects.slice(0, 5).map((project) => {
                const total = sumBy(project.materials, (row) => row.mass_kg);
                const done = total - sumBy(project.materials, (row) => row.remaining_kg);
                return (
                  <li key={project.id}>
                    <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                      <p className="min-w-0">
                        <Link
                          href={`/constructeur/chantiers/${project.id}`}
                          className="block font-medium break-words hover:underline"
                        >
                          {project.name}
                        </Link>
                        <span className="text-muted">{project.wilaya}</span>
                      </p>
                      <p className="text-right whitespace-nowrap">
                        <span className="block font-medium">{percent(done, total)}</span>
                        <span className="text-muted">de {tonnes(total, 0)}</span>
                      </p>
                    </div>
                    <Bar
                      share={done / total}
                      title={`${project.name} : ${tonnes(done)} publiées sur ${tonnes(total)}`}
                    />
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="Mes matériaux" intro="Part publiée des plus gros volumes, tous chantiers réunis.">
            <ul className="grid gap-5">
              {byMaterial.slice(0, 6).map((row) => (
                <li key={row.code}>
                  <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                    <span className="font-medium">
                      <MaterialName code={row.code} label={row.label} />
                    </span>
                    <span className="text-right text-muted">
                      {tonnes(row.published, 0)} sur {tonnes(row.mass, 0)}
                    </span>
                  </div>
                  <Bar
                    share={row.published / row.mass}
                    title={`${row.label} : ${percent(row.published, row.mass)} publié`}
                  />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      <div className="mt-12 grid gap-12">
        <LotJourney role="constructeur" statuses={lots.map((lot) => lot.status)} />
          <Panel
            title="Derniers lots"
            link={{ href: "/constructeur/lots", label: "Tous mes lots" }}
          >
            {lots.length === 0 ? (
              <p className="text-sm text-muted">
                Aucun lot pour le moment. Ouvrez un chantier pour en publier un.
              </p>
            ) : (
              <ul className="-my-3 divide-y divide-line">
                {lots.slice(0, 5).map((lot) => (
                  <li
                    key={lot.id}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[1fr_6rem_13rem]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        <MaterialName code={lot.material_code} label={lot.material_label} />
                      </p>
                      <p className="break-words text-muted">{lot.origin}</p>
                    </div>
                    <p className="text-right font-medium tabular-nums">
                      {tonnes(lot.quantity_kg)}
                    </p>
                    <StatusBadge status={lot.status} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
      </div>
    </>
  );
}

export default function ConstructeurPage() {
  return (
    <>
      <PageHeader title="Tableau de bord" intro={ROLES.constructeur.intro}>
        <ButtonLink href="/constructeur/estimation" icon={ScanLine}>
          Estimer un bâtiment
        </ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <Overview />
      </Suspense>
    </>
  );
}
