import Form from "next/form";
import Link from "next/link";
import { count, dinars, type Lot, LOT_KINDS, tonnes } from "@/lib/lots";
import { read } from "@/lib/session";
import { BuyForm } from "./buy-form";
import { MaterialSample } from "./material-sample";
import { Badge } from "./ui";

type Search = Promise<Record<string, string | string[] | undefined>>;

function options(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Lots à vendre que ce compte peut acheter, avec des filtres dans l'adresse. */
export async function Market({ path, searchParams }: { path: string; searchParams: Search }) {
  const search = await searchParams;
  const lots = (await read<Lot[]>("/lots")) ?? [];
  const filters = [
    { name: "type", label: "Type", all: "Tous", of: (lot: Lot): string => LOT_KINDS[lot.kind] },
    { name: "materiau", label: "Matériau", all: "Tous", of: (lot: Lot) => lot.material_label },
    { name: "wilaya", label: "Wilaya", all: "Toutes", of: (lot: Lot) => lot.wilaya },
  ].map((filter) => ({ ...filter, value: String(search[filter.name] ?? "") }));
  const found = lots.filter((lot) =>
    filters.every(({ value, of }) => !value || of(lot) === value),
  );
  const total = found.reduce((sum, lot) => sum + lot.quantity_kg, 0);
  const active = filters.some(({ value }) => value);

  return (
    <>
      <Form
        // Remet les listes à jour quand l'adresse change.
        key={filters.map(({ value }) => value).join("|")}
        action={path}
        className="mt-8 grid items-end gap-4 sm:grid-cols-[12rem_14rem_12rem_auto_1fr]"
      >
        {filters.map(({ name, label, value, all, of }) => (
          <label key={name} className="grid gap-1.5 text-sm font-medium">
            {label}
            <select name={name} defaultValue={value} className="field text-base">
              <option value="">{all}</option>
              {options(lots.map(of)).map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="submit"
          className="btn btn-primary"
        >
          Filtrer
        </button>
      </Form>

      <p role="status" className="mt-8 font-medium">
        {found.length === 0
          ? active ? "Aucun lot ne correspond." : "Aucun lot à vendre pour le moment."
          : `${count(found.length, "lot")}, ${tonnes(total)} au total`}
      </p>
      {found.length === 0 && active && (
        <Link href={path} className="mt-2 inline-block underline">
          Voir tous les lots
        </Link>
      )}
      <ul className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
        {found.map((lot) => (
          <li key={lot.id} className="flex flex-col bg-surface">
            <MaterialSample
              code={lot.material_code}
              sizes="(min-width: 1280px) 360px, (min-width: 640px) 50vw, 100vw"
              className="aspect-[16/9] w-full"
            />
            <div className="flex flex-1 flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-medium tracking-tight">
                {lot.material_label}
              </h2>
              <Badge>{LOT_KINDS[lot.kind]}</Badge>
            </div>
            <p className="mt-2 display text-3xl font-medium tracking-tight">{tonnes(lot.quantity_kg)}</p>
            <p className="mt-1 text-lg tabular-nums">{dinars(lot.price_da)}</p>
            <p className="mt-3 text-sm break-words">
              {lot.wilaya}, {lot.origin}
            </p>
            {lot.ewc_code && <p className="text-sm text-muted">Code déchet <span className="font-mono text-xs">{lot.ewc_code}</span></p>}
            {lot.note && <p className="mt-3 text-sm break-words">{lot.note}</p>}
            <div className="mt-auto pt-5 [&_details>div]:ml-0 [&_summary]:ml-0">
              <BuyForm lot={lot} />
            </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
