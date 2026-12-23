"use client";

import { useActionState } from "react";
import {
  Foldout,
  FormError,
  MaterialSelect,
  NoteField,
  PriceField,
  SubmitButton,
  TonnesField,
} from "@/app/fields";
import { keepFields } from "@/app/keep-fields";
import { publishLot, publishSurplus } from "@/app/lot-actions";
import { notify } from "@/app/toast";
import type { ProjectMaterial } from "@/lib/lots";
import type { FormState } from "@/lib/session";

export function PublishForm({ material }: { material: ProjectMaterial }) {
  const [state, action, pending] = useActionState(async (last: FormState, form: FormData) => {
    const result = await publishLot(material.id, last, form);
    if (!result.error) notify(`Lot de ${material.label.toLowerCase()} publié.`);
    return result;
  }, { error: "" });
  const max = material.remaining_kg / 1000;
  return (
    <Foldout title="Publier un lot" label={`Publier un lot de ${material.label}`}>
      <form onSubmit={keepFields(action)} className="grid gap-3">
        <TonnesField max={max} defaultValue={max} />
        <PriceField />
        <NoteField />
        <FormError>{state.error}</FormError>
        <SubmitButton pending={pending}>Publier</SubmitButton>
      </form>
    </Foldout>
  );
}

export function SurplusForm({
  projectId,
  materials,
}: {
  projectId: number;
  materials: Record<string, string>;
}) {
  const [state, action, pending] = useActionState(publishSurplus.bind(null, projectId), { error: "" });
  return (
    <form onSubmit={keepFields(action)} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <MaterialSelect materials={materials} />
        <TonnesField />
        <PriceField />
      </div>
      <NoteField />
      <FormError>{state.error}</FormError>
      <SubmitButton pending={pending}>Vendre ce surplus</SubmitButton>
    </form>
  );
}
