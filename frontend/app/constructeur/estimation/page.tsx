import type { Metadata } from "next";
import { Estimator } from "@/app/estimator";
import { PageHeader } from "@/app/ui";

export const metadata: Metadata = { title: "Estimation IA | SYMBIOSE" };

export default function EstimationPage() {
  return (
    <>
      <PageHeader
        title="Estimation IA"
        intro="Déposez le modèle BIM d’un bâtiment. L’outil lit ses matériaux et ses volumes, puis estime les déchets de démolition en tonnes, matériau par matériau."
      />
      <div className="mt-8">
        <Estimator />
      </div>
    </>
  );
}
