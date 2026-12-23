import { number } from "@/lib/lots";
import { MAIN_MATERIALS, OTHER } from "./material-groups";
import { Hatch, Strata } from "./strata";
import type { Estimate, MaterialOption, MaterialResult } from "./types";

function format(value: number, digits = 1) {
  if (value > 0 && value < 0.1) return "< 0,1";
  return number(value, digits);
}

function mainWeights(results: MaterialResult[]) {
  const sum = (rows: MaterialResult[]) =>
    rows.reduce((total, row) => total + row.predicted_quantity, 0);
  const main = MAIN_MATERIALS.flatMap((group) => group.codes);
  return [
    ...MAIN_MATERIALS.map(({ id, label, codes }) => ({
      id,
      label,
      tonnes: sum(results.filter((row) => codes.includes(row.material_category))),
    })),
    {
      ...OTHER,
      tonnes: sum(results.filter((row) => !main.includes(row.material_category))),
    },
  ];
}

type Props = {
  estimate: Estimate;
  materials: MaterialOption[];
  choices: Record<string, string>;
  loading: boolean;
  onChoose: (name: string, code: string) => void;
  onReset: () => void;
  onRecalculate: () => void;
};

export function Results({
  estimate,
  materials,
  choices,
  loading,
  onChoose,
  onReset,
  onRecalculate,
}: Props) {
  const check = estimate.floor_area_check;
  const share = estimate.identified_volume_share;
  const hasChoices = Object.values(choices).some(Boolean);
  const [low, high] = check.study_range_kg_m2;

  if (estimate.outcome === "NO_BUILDING_ELEMENTS") {
    return (
      <section className="mt-10 max-w-2xl" aria-label="Résultats">
        <h2 className="text-2xl font-medium tracking-tight">Aucun élément à estimer</h2>
        <p className="mt-2">
          Ce fichier ne contient ni mur, ni dalle, ni poteau exploitable. C’est
          le cas des fichiers de réseaux (électricité, plomberie, ventilation)
          et des objets isolés.
        </p>
        <p className="mt-2 text-muted">
          Déposez le modèle d’architecture ou de structure du bâtiment.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-10 grid grid-cols-1 gap-10" aria-label="Résultats">
      <div>
        <p className="text-sm text-muted">
          Déchets estimés{estimate.project_name && ` · ${estimate.project_name}`}
        </p>
        {estimate.outcome === "MATERIALS_NEEDED" ? (
          <p className="display mt-1 text-3xl font-medium tracking-tight">
            Matériaux à choisir avant le calcul
          </p>
        ) : (
          <p className="display mt-1 text-6xl font-medium tracking-tighter sm:text-7xl">
            {format(estimate.total_predicted_t)}{" "}
            <span className="text-2xl font-medium tracking-normal">tonnes</span>
          </p>
        )}
        {share !== null && (
          <p className="mt-2 text-muted">
            Matériau identifié pour{" "}
            {Math.floor(share * 100).toLocaleString("fr-FR")} % du volume.
          </p>
        )}
        <ul className="mt-4 grid gap-1 bg-warn-soft px-4 py-3 text-sm">
          {estimate.warnings.map((warning, index) => (
            <li key={warning} className={index === 0 ? "font-semibold" : ""}>
              {warning}
            </li>
          ))}
        </ul>
      </div>

      {estimate.results.length > 0 && (
        <div>
          <h2 className="text-xl font-medium tracking-tight">Poids des principaux matériaux</h2>
          <div className="mt-4">
            <Strata
              layers={estimate.results.map((row) => ({
                code: row.material_category,
                label: row.label,
                kilos: row.predicted_quantity * 1000,
              }))}
            />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
            {mainWeights(estimate.results).map(({ id, label, tonnes }) => (
              <div key={label} className="border-t border-line py-3">
                <dt className="flex items-center gap-2 text-sm text-muted">
                  <Hatch id={id} />
                  {label}
                </dt>
                <dd className="text-2xl font-medium tracking-tight tabular-nums">
                  {tonnes > 0 ? (
                    `${format(tonnes)} t`
                  ) : (
                    <span className="text-base font-normal text-muted">
                      Non identifié
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div>
        <h2 className="text-xl font-medium tracking-tight">Détail du calcul</h2>
        {estimate.results.length === 0 ? (
          <p className="mt-3 text-muted">
            Aucun matériau reconnu. Choisissez-les dans la liste ci-dessous.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm tabular-nums">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Matériau</th>
                  <th className="py-2 pr-4 text-right font-medium">Volume (m³)</th>
                  <th className="py-2 pr-4 text-right font-medium">Densité (kg/m³)</th>
                  <th className="py-2 pr-4 text-right font-medium">Masse BIM (t)</th>
                  <th className="py-2 pr-4 text-right font-medium">Facteur</th>
                  <th className="py-2 text-right font-medium">Déchets (t)</th>
                </tr>
              </thead>
              <tbody>
                {estimate.results.map((row) => (
                  <tr key={row.material_category} className="border-b border-line align-top">
                    <th scope="row" className="py-3 pr-4 font-medium">
                      {row.label}
                      <span className="block text-xs font-normal text-muted">
                        Code déchet <span className="font-mono">{row.ewc_code}</span> · {row.element_count} élément
                        {row.element_count > 1 && "s"}
                      </span>
                      <details className="mt-1 text-xs font-normal text-muted">
                        <summary className="cursor-pointer">Hypothèses</summary>
                        <p>Noms dans le BIM : {row.bim_material_names.join(", ")}</p>
                        {row.assumptions.map((text) => (
                          <p key={text}>{text}</p>
                        ))}
                      </details>
                    </th>
                    <td className="py-3 pr-4 text-right">{format(row.volume_m3)}</td>
                    <td className="py-3 pr-4 text-right">{format(row.density_kg_m3, 0)}</td>
                    <td className="py-3 pr-4 text-right">{format(row.bim_mass_t)}</td>
                    <td className="py-3 pr-4 text-right">{format(row.waste_factor, 3)}</td>
                    <td className="py-3 text-right font-semibold">
                      {format(row.predicted_quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(estimate.unresolved.length > 0 || hasChoices) && (
        <div>
          <h2 className="text-xl font-medium tracking-tight">Matériaux à vérifier</h2>
          <p className="mt-1 text-sm text-muted">
            {estimate.unresolved.length > 0
              ? "Le fichier donne le volume de ces éléments, mais pas un matériau clair. Ils ne sont pas dans le total. Indiquez leur matériau si vous le connaissez, puis recalculez."
              : "Vos choix sont inclus dans le total."}
          </p>
          <ul className="mt-3">
            {estimate.unresolved.map((item) => (
              <li
                key={item.name}
                className="grid items-center gap-2 border-b border-line py-3 sm:grid-cols-[1fr_16rem]"
              >
                <div>
                  <p className="font-medium break-words">{item.name}</p>
                  <p className="text-sm text-muted">
                    {item.reason} · {format(item.volume_m3)} m³
                  </p>
                </div>
                <select
                  aria-label={`Matériau pour ${item.name}`}
                  value={choices[item.name] ?? ""}
                  onChange={(event) => onChoose(item.name, event.target.value)}
                  className="field"
                >
                  <option value="">À choisir</option>
                  {materials.map((material) => (
                    <option key={material.code} value={material.code}>
                      {material.label}
                    </option>
                  ))}
                  <option value="IGNORE">Ne pas compter</option>
                </select>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onRecalculate}
              disabled={loading}
              className="btn btn-primary"
            >
              {loading ? "Calcul en cours…" : "Recalculer"}
            </button>
            {hasChoices && (
              <button
                type="button"
                onClick={onReset}
                disabled={loading}
                className="btn btn-secondary"
              >
                Effacer mes choix
              </button>
            )}
          </div>
        </div>
      )}

      {check.rate_kg_m2 !== null && check.gross_floor_area_m2 !== null && (
        <div>
          <h2 className="text-xl font-medium tracking-tight">Contrôle par la surface</h2>
          <p className="mt-2 max-w-2xl">
            {format(check.rate_kg_m2, 0)} kg/m² pour{" "}
            {format(check.gross_floor_area_m2, 0)} m² (surface lue dans le BIM).
            L’étude coréenne de référence va de {format(low, 0)} à{" "}
            {format(high, 0)} kg/m² selon le type de bâtiment.{" "}
            {check.within_study_range === null
              ? "Trop de volumes restent à vérifier pour comparer."
              : check.within_study_range
                ? "Le résultat est dans cette plage."
                : "Le résultat est hors de cette plage : vérifiez les matériaux."}
          </p>
        </div>
      )}

      <p className="text-xs text-muted">
        {estimate.model.name.replace("ZERO WASTE", "SYMBIOSE")}, version {estimate.model.version}
      </p>
    </section>
  );
}
