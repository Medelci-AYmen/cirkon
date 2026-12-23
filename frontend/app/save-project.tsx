"use client";

import { useActionState } from "react";
import { PROJECT_STATUS } from "@/lib/lots";
import { WilayaSelect } from "./fields";
import { keepFields } from "./keep-fields";
import { createProject } from "./lot-actions";
import type { Estimate } from "./types";

export function SaveProject({
  estimate,
  fileName,
}: {
  estimate: Estimate;
  fileName: string;
}) {
  const materials = estimate.results
    .map((row) => ({
      code: row.material_category,
      label: row.label,
      ewc_code: row.ewc_code,
      mass_kg: Math.round(row.predicted_quantity * 1000),
    }))
    .filter((row) => row.mass_kg > 0);
  const [state, action, pending] = useActionState(
    createProject.bind(null, fileName, materials),
    { error: "" },
  );

  return (
    <section className="mt-10 bg-surface p-5" aria-labelledby="save-title">
      <h2 id="save-title" className="text-xl font-medium tracking-tight">
        Enregistrer ce chantier
      </h2>
      <p className="mt-1 text-sm text-muted">
        Vous pourrez publier ces déchets quand le bâtiment sera en démolition.
        {estimate.unresolved.length > 0 &&
          " Les matériaux à vérifier ne seront pas enregistrés : choisissez-les et recalculez d’abord si vous voulez les inclure."}
      </p>
      <form onSubmit={keepFields(action)} className="mt-4 grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_auto]">
        <label className="grid gap-1.5 text-sm font-medium">
          Nom du chantier
          <input name="name" required maxLength={100} className="field text-base" />
        </label>
        <WilayaSelect name="wilaya" label="Wilaya" />
        <label className="grid gap-1.5 text-sm font-medium">
          Statut
          <select name="status" required defaultValue="" className="field text-base">
            <option value="" disabled>À choisir</option>
            {Object.entries(PROJECT_STATUS).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? "Enregistrement…" : "Enregistrer"}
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
