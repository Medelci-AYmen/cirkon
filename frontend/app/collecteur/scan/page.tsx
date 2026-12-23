import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/app/action-button";
import { LoadingText } from "@/app/loading-text";
import { confirmDelivery } from "@/app/lot-actions";
import { MaterialName } from "@/app/material-name";
import { PageHeader, Panel } from "@/app/ui";
import { type Scan, tonnes, type Truck } from "@/lib/lots";
import { read } from "@/lib/session";
import { LoadForm } from "./load-form";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scanner un QR code | SYMBIOSE" };

type Props = PageProps<"/collecteur/scan">;

async function ScanStep({ searchParams }: Pick<Props, "searchParams">) {
  const code = String((await searchParams).code ?? "").toUpperCase();
  if (!code) return <Scanner />;
  const scan = /^[A-Z2-9]{8}$/.test(code) ? await read<Scan>(`/scan/${code}`) : null;
  if (!scan) {
    return (
      <>
        <p role="alert" className="mb-4 bg-warn-soft px-4 py-3">
          Ce code n’est pas valable pour vos missions, ou il a déjà été scanné. Demandez le QR
          code affiché maintenant.
        </p>
        <Scanner />
      </>
    );
  }

  const { lot } = scan;
  const trucks = scan.step === "chargement" ? ((await read<Truck[]>("/trucks")) ?? []) : [];
  const free = trucks.filter((truck) => truck.free_kg > 0).sort((a, b) => b.free_kg - a.free_kg);
  return (
    <Panel
      title={scan.step === "chargement" ? "Confirmer le chargement" : "Confirmer la livraison"}
      intro={`Lot n° ${lot.id}, ${lot.origin}, ${lot.wilaya}${lot.destination ? ` → ${lot.destination}` : ""}`}
    >
      <p className="mb-5 text-lg font-medium">
        <MaterialName code={lot.material_code} label={lot.material_label} />
        {" : "}
        {scan.step === "chargement"
          ? `${tonnes(lot.loaded_kg)} déjà chargées sur ${tonnes(lot.quantity_kg)}`
          : `${tonnes(scan.load_kg ?? 0)}, ${scan.truck_name}`}
      </p>
      {scan.step === "livraison" ? (
        <ActionButton primary action={confirmDelivery.bind(null, code)}>
          J’ai livré ce trajet
        </ActionButton>
      ) : trucks.length === 0 ? (
        <p>
          <Link href="/collecteur/camions" className="link">
            Ajoutez d’abord un camion
          </Link>
          , puis scannez de nouveau.
        </p>
      ) : free.length === 0 ? (
        <p>Tous vos camions sont en route. Livrez d’abord un trajet, puis scannez de nouveau.</p>
      ) : (
        <LoadForm code={code} lot={lot} trucks={free} />
      )}
      <p className="mt-5">
        <Link href="/collecteur/scan" className="link text-sm">
          Scanner un autre code
        </Link>
      </p>
    </Panel>
  );
}

export default function ScanPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Scanner un QR code"
        intro="Le vendeur montre le code du départ, l’acheteur celui de l’arrivée."
      />
      <div className="mt-8 max-w-2xl">
        <Suspense fallback={<LoadingText />}>
          <ScanStep searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
