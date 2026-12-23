import { ScanLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { Strata } from "@/app/strata";
import { Bar, ButtonLink, Empty, PageHeader } from "@/app/ui";
import { percent, type Project, PROJECT_STATUS, sumBy, tonnes } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Mes chantiers | SYMBIOSE" };

async function ProjectList() {
  const projects = (await read<Project[]>("/projects")) ?? [];
  if (projects.length === 0) {
    return <Empty>Aucun chantier enregistré. Estimez un bâtiment pour créer le premier.</Empty>;
  }
  return (
    <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2">
      {projects.map((project) => {
        const total = sumBy(project.materials, (row) => row.mass_kg);
        const left = sumBy(project.materials, (row) => row.remaining_kg);
        return (
          <li key={project.id}>
            <Link
              href={`/constructeur/chantiers/${project.id}`}
              className="block h-full border-t border-foreground pt-4 pb-3 [&:hover_h2]:underline"
            >
              <h2 className="text-xl font-medium tracking-tight break-words decoration-copper decoration-1 underline-offset-4">{project.name}</h2>
              <p className="text-sm text-muted">
                {PROJECT_STATUS[project.status]} · {project.wilaya} · {project.materials.length} matériau{project.materials.length > 1 && "x"}
              </p>
              <div className="mt-4">
                <Strata
                  size="h-24"
                  layers={project.materials.map(({ code, label, mass_kg }) => ({ code, label, kilos: mass_kg }))}
                />
              </div>
              <p className="mt-4 display text-3xl font-medium tracking-tight">{tonnes(total, 0)}</p>
              <p className="mt-1 mb-3 text-sm text-muted">
                {percent(total - left, total)} publié en lots
              </p>
              <Bar
                share={(total - left) / total}
                title={`${tonnes(total - left)} publiées sur ${tonnes(total)}`}
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function ProjectsPage() {
  return (
    <>
      <PageHeader
        title="Mes chantiers"
        intro="Ouvrez un chantier pour publier ses matériaux en lots."
      >
        <ButtonLink href="/constructeur/estimation" icon={ScanLine}>
          Estimer un bâtiment
        </ButtonLink>
      </PageHeader>
      <Suspense fallback={<LoadingText />}>
        <ProjectList />
      </Suspense>
    </>
  );
}
