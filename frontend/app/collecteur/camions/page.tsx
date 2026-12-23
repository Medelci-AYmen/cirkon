import { Truck as TruckIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionButton } from "@/app/action-button";
import { LoadingText } from "@/app/loading-text";
import { deleteTruck } from "@/app/lot-actions";
import { Empty, PageHeader } from "@/app/ui";
import { tonnes, type Truck } from "@/lib/lots";
import { read } from "@/lib/session";
import { TruckForm } from "./truck-form";

export const metadata: Metadata = { title: "Mes camions | SYMBIOSE" };

async function Trucks() {
  const trucks = (await read<Truck[]>("/trucks")) ?? [];
  if (trucks.length === 0) {
    return <Empty>Aucun camion. Ajoutez le premier ci-dessous.</Empty>;
  }
  return (
    <ul className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
      {trucks.map((truck) => (
        <li key={truck.id} className="flex items-start gap-4 border-t border-foreground pt-4">
          <TruckIcon aria-hidden className="mt-0.5 size-5 flex-none" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-medium break-words">{truck.name}</h2>
            <p className="text-sm text-muted">{tonnes(truck.capacity_kg)} par trajet</p>
            {truck.free_kg < truck.capacity_kg && (
              <p className="text-sm">En route, {tonnes(truck.capacity_kg - truck.free_kg)} à bord</p>
            )}
          </div>
          <ActionButton
            action={deleteTruck.bind(null, truck.id)}
            label={`Supprimer ${truck.name}`}
            done="Camion supprimé."
            confirm={`Supprimer « ${truck.name} » ?`}
          >
            Supprimer
          </ActionButton>
        </li>
      ))}
    </ul>
  );
}

export default function TrucksPage() {
  return (
    <>
      <PageHeader
        title="Mes camions"
        intro="La capacité de votre plus grand camion sert à calculer le nombre de trajets d’une collecte."
      />
      <Suspense fallback={<LoadingText />}>
        <Trucks />
      </Suspense>
      <TruckForm />
    </>
  );
}
