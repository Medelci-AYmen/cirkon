"use client";

import { useActionState } from "react";
import { keepFields } from "@/app/keep-fields";
import { weighLot } from "@/app/lot-actions";
import { notify } from "@/app/toast";
import { gap, type Lot, tonnes } from "@/lib/lots";
import type { FormState } from "@/lib/session";

export function WeighForm({ lot }: { lot: Lot }) {
  const [state, action, pending] = useActionState(async (last: FormState, form: FormData) => {
    const result = await weighLot(lot.id, last, form);
    if (!result.error) notify("Pesée enregistrée. Le lot est livré.");
    return result;
  }, { error: "" });

  /** Une pesée est définitive : un grand écart est souvent une erreur d'unité. */
  function submit(form: FormData) {
    const kilos = Number(form.get("tonnes")) * 1000;
    const ratio = kilos / lot.quantity_kg;
    const question = `Le poids saisi est ${tonnes(kilos)}, soit ${gap(kilos, lot.quantity_kg)} par rapport au poids annoncé. Est-il bien en tonnes ?`;
    if ((ratio < 0.5 || ratio > 1.5) && !window.confirm(question)) return;
    action(form);
  }

  return (
    <form onSubmit={keepFields(submit)} className="flex flex-wrap items-end justify-end gap-2">
      <label className="grid gap-1 text-sm font-medium">
        Poids réel en tonnes
        <input
          name="tonnes"
          type="number"
          required
          min={0.001}
          max={1000000}
          step={0.001}
          className="field w-36 text-base tabular-nums"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        aria-label={`Enregistrer la pesée : ${lot.material_label}`}
        className="btn btn-primary"
      >
        {pending ? "Envoi…" : "Enregistrer"}
      </button>
      {state.error && (
        <p role="alert" className="w-full text-right text-sm">{state.error}</p>
      )}
    </form>
  );
}
