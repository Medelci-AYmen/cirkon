"use client";

import { useActionState } from "react";
import { addTruck, type TruckFormState } from "@/app/lot-actions";
import { notify } from "@/app/toast";

export function TruckForm() {
  const [state, action, pending] = useActionState(async (last: TruckFormState, form: FormData) => {
    const result = await addTruck(last, form);
    if (!result.error) notify("Camion ajouté.");
    return result;
  }, {
    error: "",
    name: "",
    tonnes: "",
  });

  return (
    <section className="mt-8 bg-surface p-5 sm:p-6">
      <h2 className="text-xl font-medium tracking-tight">Ajouter un camion</h2>
      <form action={action} className="mt-4 grid items-end gap-4 sm:grid-cols-[1fr_12rem_auto]">
        <label className="grid gap-1.5 text-sm font-medium">
          Nom ou matricule
          <input
            name="name"
            required
            maxLength={40}
            defaultValue={state.name}
            className="field text-base"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Capacité en tonnes
          <input
            name="tonnes"
            type="number"
            required
            min={0.1}
            max={100}
            step={0.1}
            defaultValue={state.tonnes}
            className="field text-base tabular-nums"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? "Ajout…" : "Ajouter"}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="mt-4 bg-warn-soft px-4 py-3 text-sm">
          {state.error}
        </p>
      )}
    </section>
  );
}
