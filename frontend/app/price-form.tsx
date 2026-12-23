"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/session";
import { Foldout, FormError, PriceField, SubmitButton } from "./fields";
import { keepFields } from "./keep-fields";
import { notify } from "./toast";

/** Un seul champ : un prix. Sert à négocier, à proposer un transport et à changer un prix. */
export function PriceForm({
  action,
  title,
  label,
  field,
  submit,
  defaultValue,
  done,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  title: string;
  label: string;
  field: string;
  submit: string;
  defaultValue?: number;
  /** Message affiché après une réussite. */
  done?: string;
}) {
  const [state, run, pending] = useActionState(async (last: FormState, form: FormData) => {
    const result = await action(last, form);
    if (!result.error && done) notify(done);
    return result;
  }, { error: "" });
  return (
    <Foldout title={title} label={label}>
      <form onSubmit={keepFields(run)} className="grid gap-3">
        <PriceField label={field} defaultValue={defaultValue} />
        <FormError>{state.error}</FormError>
        <SubmitButton pending={pending}>{submit}</SubmitButton>
      </form>
    </Foldout>
  );
}
