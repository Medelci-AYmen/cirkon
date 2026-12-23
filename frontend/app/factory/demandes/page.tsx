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
        intro="Vos achats, et le transport des matériaux que vous vendez."
      />
      <Suspense fallback={<LoadingText />}>
        <Negotiations role="factory" />
      </Suspense>
    </>
  );
}
