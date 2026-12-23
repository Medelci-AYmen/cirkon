import type { Metadata } from "next";
import { LotDetailPage } from "@/app/lot-detail";

export const metadata: Metadata = { title: "Suivi du lot | CIRKON" };

export default function Page({ params }: PageProps<"/constructeur/lots/[id]">) {
  return <LotDetailPage params={params} role="constructeur" />;
}
