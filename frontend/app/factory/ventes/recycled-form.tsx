"use client";

import { useActionState } from "react";
import {
  FormError,
  MaterialSelect,
  NoteField,
  PriceField,
  SubmitButton,
  TonnesField,
  WilayaSelect,
} from "@/app/fields";
import { keepFields } from "@/app/keep-fields";
import { publishRecycled } from "@/app/lot-actions";
import { notify } from "@/app/toast";
import type { FormState } from "@/lib/session";

export function RecycledForm({ materials }: { materials: Record<string, string> }) {
  const [state, action, pending] = useActionState(
    async (last: FormState & { sent: number }, form: FormData) => {
      const result = await publishRecycled(last, form);
      if (!result.error) notify("Matériau mis en vente.");
      return result;
    },
    { error: "", sent: 0 },
  );
  return (
    <section className="mt-8 bg-surface p-5 sm:p-6">
      <h2 className="text-xl font-medium tracking-tight">Mettre en vente</h2>
      <form key={state.sent} onSubmit={keepFields(action)} className="mt-4 grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MaterialSelect materials={materials} />
          <TonnesField />
          <PriceField label="Prix fixe du lot en DA" />
          <WilayaSelect name="wilaya" label="Wilaya de départ" />
        </div>
        <NoteField />
        <FormError>{state.error}</FormError>
        <SubmitButton pending={pending}>Mettre en vente</SubmitButton>
      </form>
    </section>
  );
}
