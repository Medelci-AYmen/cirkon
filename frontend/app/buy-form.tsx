"use client";

import { useActionState, useState } from "react";
import { dinars, type Lot } from "@/lib/lots";
import { Foldout, FormError, PriceField, SubmitButton, WilayaSelect } from "./fields";
import { keepFields } from "./keep-fields";
import { requestLot } from "./lot-actions";

/** Au prix affiché, l'achat est conclu. À un autre prix, une négociation commence. */
export function BuyForm({ lot }: { lot: Lot }) {
  const [state, action, pending] = useActionState(requestLot.bind(null, lot.id), { error: "" });
  const [price, setPrice] = useState(String(lot.price_da ?? ""));
  const fixed = lot.kind === "recycle";
  const listed = lot.price_da !== null && price !== "" && Number(price) === lot.price_da;

  return (
    <Foldout title={fixed ? "Acheter" : "Acheter ou négocier"} label={`Acheter ${lot.material_label}, ${lot.origin}`}>
      <form onSubmit={keepFields(action)} className="grid gap-3">
        {fixed ? (
          <input type="hidden" name="price" value={price} />
        ) : (
          <PriceField label="Votre prix en DA" value={price} onChange={setPrice} />
        )}
        <WilayaSelect name="destination" label="Wilaya de livraison" />
        <p className="text-sm text-muted">
          {listed
            ? "À ce prix, l’achat est conclu tout de suite."
            : "Le vendeur pourra accepter, refuser ou proposer un autre prix."}
        </p>
        <FormError>{state.error}</FormError>
        <SubmitButton pending={pending}>
          {listed ? `Acheter : ${dinars(lot.price_da)}` : "Proposer ce prix"}
        </SubmitButton>
      </form>
    </Foldout>
  );
}
