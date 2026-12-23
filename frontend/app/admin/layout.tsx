import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Space } from "../space";

export const metadata: Metadata = { title: "Administrateur | CIRKON" };

export default function AdministrateurLayout({ children }: { children: ReactNode }) {
  return <Space role="admin">{children}</Space>;
}
