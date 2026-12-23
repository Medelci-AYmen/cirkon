"use client";

import { Factory, HardHat, type LucideIcon, ShieldCheck, Truck } from "lucide-react";
import { useState } from "react";

type Actor = "constructeur" | "collecteur" | "factory" | "admin";

const ACTORS: Record<
  Actor,
  { label: string; icon: LucideIcon; place: string; role: string; does: string[]; flows: number[] }
> = {
  constructeur: {
    label: "Constructeur",
    icon: HardHat,
    place: "left-1/2 top-[12%]",
    role: "Il connaît le bâtiment, donc la matière.",
    does: ["Estime les déchets depuis le modèle BIM", "Publie des lots et fixe un prix", "Rachète des matériaux recyclés"],
    flows: [0, 2],
  },
  collecteur: {
    label: "Collecteur",
    icon: Truck,
    place: "left-[83%] top-[69%]",
    role: "Il relie les sites entre eux.",
    does: ["Propose un prix de transport", "Déclare ses camions et leur capacité", "Scanne le QR code au départ et à l’arrivée"],
    flows: [0, 1],
  },
  factory: {
    label: "Usine de recyclage",
    icon: Factory,
    place: "left-[17%] top-[69%]",
    role: "Elle transforme le lot en nouvelle ressource.",
    does: ["Cherche un lot par matériau et par wilaya", "Pèse le chargement à l’arrivée", "Vend ses matériaux recyclés"],
    flows: [1, 2],
  },
  admin: {
    label: "Administrateur",
    icon: ShieldCheck,
    place: "left-1/2 top-1/2",
    role: "Il voit toute la boucle.",
    does: ["Gère les comptes", "Consulte l’historique complet de chaque lot", "Mesure les tonnes livrées et les écarts de poids"],
    flows: [0, 1, 2],
  },
};

/** Trois arcs d'un même cercle, dans le sens de la matière. Centre 300, rayon 228. */
const FLOWS = [
  { path: "M300 72A228 228 0 0 1 497.5 414", label: "Déchets triés", at: [500, 170, "start"] },
  { path: "M497.5 414A228 228 0 0 1 102.5 414", label: "Chargement pesé", at: [300, 562, "middle"] },
  { path: "M102.5 414A228 228 0 0 1 300 72", label: "Matériaux recyclés", at: [100, 170, "end"] },
] as const;

export function Ecosystem() {
  const [active, setActive] = useState<Actor>("constructeur");
  const actor = ACTORS[active];

  return (
    <section id="ecosysteme" className="overflow-hidden bg-sage">
      <div className="mx-auto grid max-w-[100rem] items-center gap-x-16 gap-y-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_minmax(0,44rem)] lg:px-12 lg:py-32">
        <div className="lg:self-end">
          <h2 className="title">Quatre acteurs, une seule boucle.</h2>
          <p className="mt-6 max-w-[46ch] text-lg text-pretty">
            Ce qui sort d’un chantier peut entrer dans un autre. Choisissez un acteur pour voir ce
            qu’il fait.
          </p>
          <div id="acteur" aria-live="polite" className="mt-10 max-w-lg border-t-2 border-foreground pt-5 lg:mt-20 lg:min-h-60">
            <h3 className="text-2xl font-medium tracking-tight">{actor.label}</h3>
            <p className="mt-1">{actor.role}</p>
            <ul className="mt-5 divide-y divide-foreground/25">
              {actor.does.map((line) => (
                <li key={line} className="py-2.5 font-medium">{line}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-[44rem] max-lg:order-first max-lg:row-start-2">
          <svg viewBox="0 0 600 600" aria-hidden className="absolute inset-0 size-full overflow-visible">
            <g stroke="#202b2b" strokeOpacity=".45" fill="none">
              <circle cx="300" cy="300" r="228" />
              <circle cx="300" cy="300" r="120" strokeDasharray="2 6" />
              <path d="M300 300V72M300 300L497.5 414M300 300L102.5 414" strokeDasharray="2 6" />
            </g>
            {FLOWS.map(({ path, label, at: [x, y, anchor] }, index) => {
              const on = actor.flows.includes(index);
              return (
                <g key={label}>
                  <path
                    d={path}
                    fill="none"
                    stroke={on ? "#6f3720" : "#202b2b"}
                    strokeOpacity={on ? 1 : 0.35}
                    strokeWidth={on ? 14 : 8}
                    className="flow transition-[stroke-width,stroke] duration-300"
                  />
                  <text
                    x={x}
                    y={y}
                    textAnchor={anchor}
                    className={`hidden text-[17px] sm:block ${on ? "font-semibold" : ""}`}
                    fill="#202b2b"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
          {(Object.keys(ACTORS) as Actor[]).map((key) => {
            const { label, icon: Icon, place } = ACTORS[key];
            const on = key === active;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                aria-controls="acteur"
                onClick={() => setActive(key)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setActive(key)}
                className={`absolute grid min-h-20 w-28 -translate-1/2 cursor-pointer place-items-center content-center gap-2 px-2 py-3 text-sm leading-tight font-medium transition-colors duration-200 sm:min-h-28 sm:w-40 sm:text-base ${place} ${on ? "bg-dark text-on-dark" : "bg-background hover:bg-surface"}`}
              >
                <Icon aria-hidden className="size-6 sm:size-8" strokeWidth={1.5} />
                {label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
