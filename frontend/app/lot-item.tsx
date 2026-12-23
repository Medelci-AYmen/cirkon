import Link from "next/link";
import type { ReactNode } from "react";
import { dinars, gap, type Lot, LOT_KINDS, tonnes } from "@/lib/lots";
import type { Role } from "@/lib/roles";
import { MaterialSample } from "./material-sample";
import { StatusBadge } from "./ui";

export function LotList({ children }: { children: ReactNode }) {
  return <ul className="mt-8 divide-y [h2+&]:mt-3 divide-line border-t border-foreground">{children}</ul>;
}

/** Titre du groupe, puis les étapes qu'il contient. */
export type Groups = [title: string, statuses: string[]][];

export const SALE_GROUPS: Groups = [
  ["En vente", ["publie", "demande"]],
  ["Vendus, en cours", ["vendu", "collecte_demandee", "collecte_acceptee", "en_transport", "arrive"]],
  ["Terminés", ["livre", "retire"]],
];

/** Range les lots par avancement : ce qui demande une action reste en haut. */
export function LotGroups({
  lots,
  groups,
  children,
}: {
  lots: Lot[];
  groups: Groups;
  children: (lot: Lot) => ReactNode;
}) {
  return groups.map(([title, statuses]) => {
    const rows = lots.filter((lot) => statuses.includes(lot.status));
    if (rows.length === 0) return null;
    return (
      <section key={title} className="mt-10">
        <h2 className="flex items-baseline justify-between text-xl font-medium tracking-tight">
          {title}
          <span className="text-base font-normal text-muted tabular-nums">{rows.length}</span>
        </h2>
        <LotList>{rows.map(children)}</LotList>
      </section>
    );
  });
}

/** Une ligne de lot : matériau, origine, intervenants, poids, prix, étape et actions. */
export function LotItem({
  lot,
  badge,
  role,
  price,
  extra,
  children,
}: {
  lot: Lot;
  /** Remplace l'étape du lot. */
  badge?: ReactNode;
  /** Ajoute un lien vers le suivi du lot dans cet espace. */
  role?: Role;
  /** Remplace le prix de vente. */
  price?: string;
  /** Une information de plus, par exemple le nombre de trajets. */
  extra?: string;
  /** Boutons de la ligne. */
  children?: ReactNode;
}) {
  const people = [
    lot.buyer && `Acheteur : ${lot.buyer}`,
    lot.collecteur && `Collecteur : ${lot.collecteur}`,
  ].filter(Boolean);
  const shownPrice =
    price ?? (role === "collecteur" ? "" : dinars(lot.sale_price_da ?? lot.price_da));

  return (
    <li className="grid grid-cols-[4rem_1fr] items-center gap-x-4 gap-y-3 py-4 sm:grid-cols-[6rem_1fr_auto] sm:gap-x-6 md:grid-cols-[6rem_1fr_10rem_17rem]">
      <MaterialSample code={lot.material_code} sizes="200px"
        close className="aspect-square self-start sm:aspect-[4/3]" />
      <div className="min-w-0">
        <h3 className="text-lg font-medium tracking-tight">
          {lot.material_label}
          {lot.kind !== "dechet" && (
            <span className="ml-2 text-sm font-normal text-muted">{LOT_KINDS[lot.kind]}</span>
          )}
        </h3>
        <p className="text-sm break-words text-muted">
          {lot.origin}, {lot.wilaya}
          {lot.destination && ` → ${lot.destination}`}
        </p>
        {people.length > 0 && <p className="text-sm break-words text-muted">{people.join(" · ")}</p>}
        {extra && <p className="text-sm break-words">{extra}</p>}
        {lot.note && <p className="text-sm break-words">{lot.note}</p>}
      </div>
      <div className="col-start-2 tabular-nums sm:col-start-auto sm:text-right">
        {lot.weight_kg === null ? (
          <p className="text-lg font-medium">{tonnes(lot.quantity_kg)}</p>
        ) : (
          <>
            <p className="text-lg font-medium">{tonnes(lot.weight_kg)} pesées</p>
            <p className="text-sm text-muted">
              {tonnes(lot.quantity_kg)} annoncées, {gap(lot.weight_kg, lot.quantity_kg)}
            </p>
          </>
        )}
        {shownPrice && <p className="text-sm">{shownPrice}</p>}
      </div>
      <div className="col-start-2 sm:col-span-2 md:col-span-1 md:col-start-auto md:text-right">
        {badge ?? <StatusBadge status={lot.status} />}
      </div>
      {(role || children) && (
        <div className="col-span-full flex flex-wrap items-start justify-end gap-2 max-sm:justify-start">
          {role && (
            <Link
              href={`/${role}/lots/${lot.id}`}
              aria-label={`Suivi du lot ${lot.id}, ${lot.material_label}`}
              className="btn btn-secondary btn-sm"
            >
              Suivi du lot
            </Link>
          )}
          {children}
        </div>
      )}
    </li>
  );
}
