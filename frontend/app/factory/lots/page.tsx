import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { Market } from "@/app/market";
import { PageHeader } from "@/app/ui";

export const metadata: Metadata = { title: "Lots disponibles | SYMBIOSE" };

export default function AvailableLotsPage({ searchParams }: PageProps<"/factory/lots">) {
  return (
    <>
      <PageHeader
        title="Lots disponibles"
        intro="Achetez au prix affiché, ou proposez le vôtre. Le poids des déchets est estimé par l’IA, à confirmer par une pesée."
      />
      <Suspense fallback={<LoadingText />}>
        <Market path="/factory/lots" searchParams={searchParams} />
      </Suspense>
    </>
  );
}
