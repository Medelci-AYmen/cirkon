import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Space } from "../space";

export const metadata: Metadata = { title: "Factory | SYMBIOSE" };

export default function FactoryLayout({ children }: { children: ReactNode }) {
  return <Space role="factory">{children}</Space>;
}
