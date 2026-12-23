import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { Negotiations } from "@/app/negotiations";
import { PageHeader } from "@/app/ui";

export const metadata: Metadata = { title: "Négociations | SYMBIOSE" };

export default function NegotiationsPage() {
  return (
    <>
      <PageHeader
        title="Négociations"
        intro="Acceptez un prix, refusez-le ou proposez-en un autre. Mettez-vous d’abord d’accord avec l’acheteur, puis avec le collecteur."
      />
      <Suspense fallback={<LoadingText />}>
        <Negotiations role="constructeur" />
      </Suspense>
    </>
  );
}
