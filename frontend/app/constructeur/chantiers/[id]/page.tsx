import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/app/action-button";
import { LoadingText } from "@/app/loading-text";
import { deleteProject, setProjectStatus } from "@/app/lot-actions";
import { MaterialName } from "@/app/material-name";
import { Strata } from "@/app/strata";
import { BackLink, Badge, Panel } from "@/app/ui";
import { type Lot, type Project, PROJECT_STATUS, sumBy, tonnes } from "@/lib/lots";
import { read } from "@/lib/session";
import { PublishForm, SurplusForm } from "./publish-form";

export const metadata: Metadata = { title: "Chantier | SYMBIOSE" };

async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const [project, materials, lots] = await Promise.all([
    read<Project>(`/projects/${id}`),
    read<Record<string, string>>("/materials").then((rows) => rows ?? {}),
    read<Lot[]>("/lots/mine").then((rows) => rows ?? []),
  ]);
  if (!project) notFound();
  const total = sumBy(project.materials, (row) => row.mass_kg);
  const own = lots.filter((lot) => lot.project_id === project.id);
  const demolition = project.status === "en_demolition";
  const other = demolition ? "avant_construction" : "en_demolition";

  return (
    <>
      <h1 className="text-4xl font-medium tracking-tight break-words sm:text-5xl">
        {project.name}
      </h1>
      <p className="mt-2 break-words text-muted">
        {project.wilaya} · {tonnes(total)} de déchets estimées · {project.file_name}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Badge>{PROJECT_STATUS[project.status]}</Badge>
        {!own.some((lot) => lot.kind === "dechet") && (
          <ActionButton
            primary={!demolition}
            action={setProjectStatus.bind(null, project.id, other)}
            done={`Statut changé : ${PROJECT_STATUS[other].toLowerCase()}.`}
          >
            {`Passer « ${PROJECT_STATUS[other].toLowerCase()} »`}
          </ActionButton>
        )}
      </div>

      <h2 className="mt-10 text-xl font-medium tracking-tight">Déchets estimés par l’IA</h2>
      {!demolition && (
        <p className="mt-1 text-sm text-muted">
          Vous connaissez déjà ces déchets. Vous pourrez les publier quand le bâtiment sera en
          démolition.
        </p>
      )}
      <div className="mt-4 grid gap-x-10 lg:grid-cols-[7rem_1fr]">
      <div className="relative hidden lg:block">
        <div className="absolute inset-0">
          <Strata
            vertical
            layers={project.materials.map(({ code, label, mass_kg }) => ({ code, label, kilos: mass_kg }))}
          />
        </div>
      </div>
      <ul className="divide-y divide-line border-y border-foreground">
        {project.materials.map((material) => (
          <li key={material.id} className="grid gap-x-6 gap-y-3 py-4 sm:grid-cols-[1fr_20rem]">
            <div>
              <h3 className="font-medium">
                <MaterialName code={material.code} label={material.label} />
              </h3>
              <p className="text-sm text-muted tabular-nums">
                {tonnes(material.mass_kg)} estimées ·{" "}
                {material.remaining_kg > 0
                  ? `${tonnes(material.remaining_kg)} à publier`
                  : "tout est publié"}
              </p>
            </div>
            {demolition && material.remaining_kg > 0 && (
              // La clé change après une publication : le formulaire se referme.
              <PublishForm key={material.remaining_kg} material={material} />
            )}
          </li>
        ))}
      </ul>
      </div>

      <div className="mt-12">
        <Panel
          title="Vendre un surplus"
          intro="Matériau acheté mais non utilisé, encore réutilisable. Il est proposé aux factories et aux autres constructeurs."
        >
          <SurplusForm projectId={project.id} materials={materials} />
        </Panel>
      </div>

      <div className="mt-8">
        {own.length === 0 ? (
          <ActionButton
            action={deleteProject.bind(null, project.id)}
            confirm={`Supprimer « ${project.name} » et son estimation ?`}
          >
            Supprimer ce chantier
          </ActionButton>
        ) : (
          <Link href="/constructeur/lots" className="link">
            Voir mes lots
          </Link>
        )}
      </div>
    </>
  );
}

export default function ProjectPage({ params }: PageProps<"/constructeur/chantiers/[id]">) {
  return (
    <>
      <BackLink href="/constructeur/chantiers">Mes chantiers</BackLink>
      <Suspense fallback={<LoadingText />}>
        <ProjectDetail params={params} />
      </Suspense>
    </>
  );
}
