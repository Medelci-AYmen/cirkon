import { Hatch } from "../strata";
import { BimStage } from "./bim-stage";

/** Résultat réel de l'IA sur le modèle affiché. Les 20 t restantes : cuivre, bois, isolant, acier. */
const TOTAL = 3218.5;
const RESULT = [
  ["beton", "Béton", 2442.5],
  ["brique", "Parpaing", 334.3],
  ["autres", "Plâtre", 143.4],
  ["verre", "Verre", 127],
  ["autres", "Aluminium", 94.8],
  ["autres", "Pierre", 56.6],
  ["autres", "Autres", 20],
] as const;

const STEPS = [
  ["Lire", "Le fichier IFC contient déjà les matériaux et les volumes de chaque élément. L’outil les lit, rien n’est ressaisi."],
  ["Estimer", "Volume, densité et part de déchet de chaque matériau donnent un poids en tonnes."],
  ["Vérifier", "Un matériau mal nommé n’est jamais deviné. Il est signalé « à vérifier », et vous choisissez."],
] as const;

const format = (value: number) => value.toLocaleString("fr-FR").replaceAll("\u202f", "\u00a0");

export function Bim() {
  return (
    <section id="bim" className="on-dark bg-dark text-on-dark">
      <div className="mx-auto grid max-w-[100rem] items-end gap-x-16 gap-y-6 px-5 pt-24 pb-8 sm:px-8 lg:grid-cols-[1.4fr_1fr] lg:px-12 lg:pt-36">
        <h2 className="title reveal">Lire le bâtiment avant de le démolir.</h2>
        <p className="reveal max-w-[48ch] text-lg text-pretty text-on-dark-muted">
          Déposez le modèle BIM. L’IA identifie les matériaux et estime les tonnes de déchets, pour
          trouver un débouché avant le premier coup de pelle.
        </p>
      </div>

      <BimStage />

      <div className="mx-auto max-w-[100rem] px-5 pt-10 pb-24 sm:px-8 lg:px-12 lg:pb-36">
        <p className="display text-[clamp(3rem,9vw,8.5rem)] leading-none font-medium tracking-[-0.05em]">
          3&nbsp;218,5&nbsp;t
        </p>
        <p className="mt-4 max-w-[62ch] text-on-dark-muted">
          Résultat calculé par SYMBIOSE sur ce modèle d’exemple. 47&nbsp;% du volume a été identifié
          sans aide, le reste est à vérifier et n’est pas compté ici. C’est une estimation : la pesée
          à l’arrivée donne le poids réel.
        </p>
        <div aria-hidden className="grow mt-10 flex origin-left gap-0.5">
          {RESULT.map(([id, label, mass]) => (
            <div key={label} className="h-28 min-w-1.5 overflow-hidden lg:h-40" style={{ flex: `${mass} 1 0` }}>
              <Hatch id={id} className="block size-full" />
            </div>
          ))}
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:grid-cols-7">
          {RESULT.map(([, label, mass]) => (
            <div key={label}>
              <dt className="text-sm text-on-dark-muted">{label}</dt>
              <dd className="font-mono whitespace-nowrap">
                {format(mass)} t
                <span className="block text-sm text-on-dark-muted">{format(Math.round((mass / TOTAL) * 1000) / 10)} %</span>
              </dd>
            </div>
          ))}
        </dl>
        <ol className="mt-20 grid gap-x-12 gap-y-10 md:grid-cols-3">
          {STEPS.map(([title, text]) => (
            <li key={title} className="reveal border-t border-white/25 pt-4">
              <h3 className="text-2xl font-medium tracking-tight">{title}</h3>
              <p className="mt-2 max-w-[42ch] text-on-dark-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
