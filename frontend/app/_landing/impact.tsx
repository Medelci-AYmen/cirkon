/** (décharge − recyclage) ÷ 0,90718474, mêmes facteurs que backend/app/impact.py. En t CO₂e par tonne. */
const SHORT_TON = 0.90718474;
const FACTORS = [
  ["Aluminium", -7.2, 0.02],
  ["Cuivre", -4.49, 0.02],
  ["Acier", -1.93, 0.02],
  ["Bois réemployé", -1.66, -0.92],
  ["Verre", -0.28, 0.02],
  ["Béton", -0.01, 0.02],
] as const;

const ROWS = FACTORS.map(([label, recycling, landfill]) => ({
  label,
  avoided: (landfill - recycling) / SHORT_TON,
}));
const LARGEST = ROWS[0].avoided;

const VALUES = [
  ["Vendre au lieu d’évacuer", "Un lot a un prix, choisi par le vendeur puis négocié. Un coût peut devenir une recette."],
  ["Acheter plus près", "Le filtre par wilaya aide à trouver la matière disponible près de chez vous."],
  ["Remplir les camions", "Le nombre de trajets est calculé avec la capacité des camions du collecteur."],
] as const;

export function Impact() {
  return (
    <section id="impact" className="bg-background">
      <div className="mx-auto max-w-[100rem] px-5 py-24 sm:px-8 lg:px-12 lg:py-36">
        <h2 className="title reveal max-w-[17ch]">Une tonne recyclée ne pèse pas pareil selon la matière.</h2>
        <div className="mt-16 grid gap-x-20 gap-y-16 lg:grid-cols-[1.35fr_1fr]">
          <figure>
            <figcaption className="font-medium">
              Tonnes de CO₂ évitées quand une tonne est recyclée au lieu d’aller en décharge
            </figcaption>
            <ul className="mt-8 grid gap-5">
              {ROWS.map(({ label, avoided }) => (
                <li key={label} className="grid grid-cols-[7rem_1fr] items-center gap-x-4 sm:grid-cols-[10rem_1fr]">
                  <span>{label}</span>
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grow block h-8 origin-left !flex-none bg-steel"
                      style={{ width: `calc((100% - 4rem) * ${avoided / LARGEST})`, minWidth: 2 }}
                    />
                    <span className="font-mono tabular-nums">
                      {avoided.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-8 max-w-[62ch] text-sm text-muted">
              Source :{" "}
              <a
                href="https://www.epa.gov/waste-reduction-model/documentation-waste-reduction-model"
                target="_blank"
                rel="noreferrer"
                className="link"
              >
                US EPA, modèle WARM, version 16
              </a>
              . Ce sont des moyennes américaines, en équivalent CO₂ : un ordre de grandeur pour
              l’Algérie, pas une mesure. Le plâtre n’apporte pas de gain dans ce modèle.
            </p>
          </figure>
          <dl>
            {VALUES.map(([title, text]) => (
              <div key={title} className="reveal border-t border-foreground pt-4 pb-9">
                <dt className="display text-2xl font-medium tracking-tight">{title}</dt>
                <dd className="mt-2 max-w-[44ch] text-pretty text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
