import { type Lot, tonnes } from "@/lib/lots";
import type { Role } from "@/lib/roles";
import { ActionButton } from "./action-button";
import { changePrice, withdrawLot } from "./lot-actions";
import { LotGroups, LotItem, SALE_GROUPS } from "./lot-item";
import { PriceForm } from "./price-form";

/** Les lots que ce compte vend, avec leur prix. */
export function MyLots({ lots, role }: { lots: Lot[]; role: Role }) {
  return (
    <LotGroups lots={lots} groups={SALE_GROUPS}>
      {(lot) => (
        <LotItem key={lot.id} lot={lot} role={role}>
          {lot.status === "publie" && (
            <>
              <ActionButton
                action={withdrawLot.bind(null, lot.id)}
                confirm={`Retirer de la vente ${tonnes(lot.quantity_kg)} de ${lot.material_label.toLowerCase()} ? Personne ne pourra plus acheter ce lot.`}
                done="Lot retiré de la vente."
                label={`Retirer le lot de ${lot.material_label}, ${tonnes(lot.quantity_kg)}`}
              >
                Retirer
              </ActionButton>
              <PriceForm
                key={lot.price_da}
                action={changePrice.bind(null, lot.id)}
                title={lot.price_da === null ? "Fixer un prix" : "Changer le prix"}
                label={`Prix du lot de ${lot.material_label}, ${tonnes(lot.quantity_kg)}`}
                field="Prix du lot en DA"
                submit="Enregistrer ce prix"
                done="Prix enregistré."
                defaultValue={lot.price_da ?? undefined}
              />
            </>
          )}
        </LotItem>
      )}
    </LotGroups>
  );
}
