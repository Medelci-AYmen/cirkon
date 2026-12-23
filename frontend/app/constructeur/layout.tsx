import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Space } from "../space";

export const metadata: Metadata = { title: "Constructeur | SYMBIOSE" };

export default function ConstructeurLayout({ children }: { children: ReactNode }) {
  return <Space role="constructeur">{children}</Space>;
}
