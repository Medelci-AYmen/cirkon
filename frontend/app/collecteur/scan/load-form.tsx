"use client";

import { useActionState, useState } from "react";
import { FormError, SubmitButton } from "@/app/fields";
import { keepFields } from "@/app/keep-fields";
import { confirmLoad } from "@/app/lot-actions";
import { type Lot, tonnes, type Truck } from "@/lib/lots";

/** `trucks` : ceux qui ont de la place, le plus grand espace libre d'abord. */
export function LoadForm({ code, lot, trucks }: { code: string; lot: Lot; trucks: Truck[] }) {
  const [state, action, pending] = useActionState(confirmLoad.bind(null, code), { error: "" });
  const remaining = Math.max(lot.quantity_kg - lot.loaded_kg, 0);
  const proposal = (truck: Truck) => Math.min(truck.free_kg, remaining || truck.free_kg);
  const [truck, setTruck] = useState(trucks[0]);
  const [load, setLoad] = useState(String(proposal(truck) / 1000));
  const [last, setLast] = useState(proposal(truck) >= remaining);

  function fill(value: string) {
    setLoad(value);
    setLast(Number(value) * 1000 >= remaining);
  }

  return (
    <form onSubmit={keepFields(action)} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Camion
          <select
            name="truck"
            value={truck.id}
            onChange={(event) => {
              const chosen = trucks.find(({ id }) => id === Number(event.target.value))!;
              setTruck(chosen);
              fill(String(proposal(chosen) / 1000));
            }}
            className="field text-base"
          >
            {trucks.map(({ id, name, free_kg }) => (
              <option key={id} value={id}>
                {name} ({tonnes(free_kg)} libres)
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Poids chargé en tonnes
          <input
            name="tonnes"
            type="number"
            required
            min={0.001}
            max={truck.free_kg / 1000}
            step={0.001}
            value={load}
            onChange={(event) => fill(event.target.value)}
            className="field text-base tabular-nums"
          />
        </label>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input
          name="last"
          type="checkbox"
          checked={last}
          onChange={(event) => setLast(event.target.checked)}
          className="mt-0.5 size-5 accent-accent"
        />
        <span>
          <span className="font-medium">C’est le dernier trajet.</span> Il ne reste plus rien à
          charger pour ce lot.
        </span>
      </label>
      <FormError>{state.error}</FormError>
      <SubmitButton pending={pending}>J’ai pris cette marchandise</SubmitButton>
    </form>
  );
}
