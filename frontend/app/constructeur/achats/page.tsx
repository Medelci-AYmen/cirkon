import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/app/loading-text";
import { LotItem, LotList } from "@/app/lot-item";
import { Market } from "@/app/market";
import { PageHeader } from "@/app/ui";
import { type LotRequest, obtained } from "@/lib/lots";
import { read } from "@/lib/session";

export const metadata: Metadata = { title: "Achats | SYMBIOSE" };

async function Purchases() {
  const lots = obtained((await read<LotRequest[]>("/requests")) ?? []);
  if (lots.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-xl font-medium tracking-tight">Mes achats</h2>
      <p className="mt-1 text-sm text-muted">
        À l’arrivée du camion, montrez votre code depuis{" "}
        <Link href="/constructeur/qr" className="link">Mes QR codes</Link>.
      </p>
      <LotList>
        {lots.map((lot) => (
          <LotItem key={lot.id} lot={lot} role="constructeur" />
        ))}
      </LotList>
    </section>
  );
}

export default function PurchasesPage({ searchParams }: PageProps<"/constructeur/achats">) {
  return (
    <>
      <PageHeader
        title="Achats"
        intro="Surplus des autres constructeurs, au prix à négocier, et matériaux recyclés des factories, à prix fixe."
      />
      <Suspense fallback={<LoadingText />}>
        <Purchases />
        <Market path="/constructeur/achats" searchParams={searchParams} />
      </Suspense>
    </>
  );
}
