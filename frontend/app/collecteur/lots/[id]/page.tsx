import type { Metadata } from "next";
import { LotDetailPage } from "@/app/lot-detail";

export const metadata: Metadata = { title: "Suivi du lot | SYMBIOSE" };

export default function Page({ params }: PageProps<"/collecteur/lots/[id]">) {
  return <LotDetailPage params={params} role="collecteur" />;
}
