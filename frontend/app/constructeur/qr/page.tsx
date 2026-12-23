import type { Metadata } from "next";
import { QrCodesPage } from "@/app/qr-codes";

export const metadata: Metadata = { title: "Mes QR codes | CIRKON" };

export default function Page() {
  return <QrCodesPage role="constructeur" />;
}
