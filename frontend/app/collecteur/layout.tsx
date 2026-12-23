import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Space } from "../space";

export const metadata: Metadata = { title: "Collecteur | CIRKON" };

export default function CollecteurLayout({ children }: { children: ReactNode }) {
  return <Space role="collecteur">{children}</Space>;
}
