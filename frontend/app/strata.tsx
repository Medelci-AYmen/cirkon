import type { ReactNode } from "react";
import { percent, sumBy, tonnes } from "@/lib/lots";
import { groupOf, MAIN_MATERIALS, NOT_COUNTED, OTHER, TO_CHECK } from "./material-groups";

const INK = "#202b2b";

/** Hachures de coupe : [côté du motif, rotation, dessin]. */
const DRAWINGS: Record<string, [number, number, ReactNode]> = {
  beton: [
    72, 0,
    <g key="beton" stroke={INK} fill="none" strokeLinecap="round">
      <path d="M8.6 3.6L10.7 9.7L4.7 7.8zM29.3 40.4L33.3 35.6L36.2 42.8zM43.0 14.2L41.8 20.1L37.9 16.9zM43.4 56.1L41.7 52.6L45.3 51.9zM22.1 15.0L22.2 8.0L28.2 11.3zM67.6 60.9L66.3 67.3L61.2 63.5zM8.5 39.5L4.4 38.3L7.2 35.3zM55.1 32.2L49.0 31.9L52.9 25.9zM26.5 66.1L28.0 59.5L32.6 64.8z" />
      <path strokeWidth="1.5" d="M12.5 55.4h.1M26.8 26.2h.1M17.1 20.9h.1M18.9 36.8h.1M58.8 25.9h.1M43.3 36.8h.1M66.4 42.5h.1M57.7 9.8h.1M21.8 59.7h.1M6.3 49.8h.1M16.5 11.0h.1M39.7 7.0h.1M66.3 24.3h.1M36.9 57.8h.1M32.9 18.8h.1M45.1 64.0h.1M15.0 66.8h.1M3.6 65.0h.1M16.2 28.4h.1M58.9 58.7h.1M51.7 38.4h.1M7.8 20.6h.1M53.5 18.6h.1M3.1 57.3h.1M51.1 69.9h.1M22.0 50.1h.1" />
    </g>,
  ],
  brique: [8, 45, <path key="brique" d="M0 0V8" stroke="#f5f3ed" strokeWidth="1.6" />],
  acier: [9, 45, <path key="acier" d="M1 0V9M4 0V9" stroke="#f5f3ed" />],
  bois: [
    24, 0,
    <path
      key="bois"
      d="M0 4q6-3 12 0t12 0M0 12q6-3 12 0t12 0M0 20q6-3 12 0t12 0"
      stroke="#6f3720"
      fill="none"
    />,
  ],
  verre: [14, -45, <path key="verre" d="M2 0V14" stroke="#f5f3ed" strokeWidth="1.3" />],
  autres: [8, 0, <path key="autres" d="M2 2h1.4M6 6h1.4" stroke="#f5f3ed" strokeWidth="1.4" />],
  verifier: [8, 45, <path key="verifier" d="M0 0V8M0 0H8" stroke="#f5f3ed" strokeWidth="1.2" />],
  exclu: [8, 0, null],
};

/** Motifs partagés par toute l'application, posés une fois dans la page. */
export function Hatches() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        {[...MAIN_MATERIALS, OTHER, TO_CHECK, NOT_COUNTED].map(({ id, color }) => {
          const [size, angle, drawing] = DRAWINGS[id];
          return (
            <pattern
              key={id}
              id={`hachure-${id}`}
              width={size}
              height={size}
              patternUnits="userSpaceOnUse"
              patternTransform={`rotate(${angle})`}
            >
              <rect width={size} height={size} fill={color} />
              {drawing}
            </pattern>
          );
        })}
      </defs>
    </svg>
  );
}

export function Hatch({ id, className = "swatch" }: { id: string; className?: string }) {
  return (
    <svg aria-hidden className={className}>
      <rect width="100%" height="100%" fill={`url(#hachure-${id})`} />
    </svg>
  );
}

export type Layer = { code: string; label: string; kilos: number };

/** La carotte : un matériau par couche, à l'échelle de son poids. */
export function Strata({
  layers,
  vertical = false,
  size = vertical ? "h-full w-full" : "h-36 sm:h-44",
  labels = false,
}: {
  layers: Layer[];
  vertical?: boolean;
  size?: string;
  /** Écrit le nom et le poids sous les couches assez larges. */
  labels?: boolean;
}) {
  const rows = layers.filter((row) => row.kilos > 0).sort((a, b) => b.kilos - a.kilos);
  const total = sumBy(rows, (row) => row.kilos);
  if (rows.length === 0) return null;
  const text = rows.map((row) => `${row.label} ${percent(row.kilos, total)}`).join(", ");
  return (
    <div
      role="img"
      aria-label={`Composition : ${text}`}
      className={`flex gap-0.5 ${vertical ? `flex-col ${size}` : "w-full"}`}
    >
      {rows.map((row, index) => (
        <div
          key={row.code}
          title={`${row.label} : ${tonnes(row.kilos)}, ${percent(row.kilos, total)}`}
          className="relative min-w-1 overflow-hidden"
          style={{ flex: `${row.kilos / total} 1 0`, minHeight: vertical ? 4 : undefined }}
        >
          <div
            className={`stratum ${vertical ? "absolute inset-0" : size}`}
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <Hatch id={groupOf(row.code).id} className="block size-full" />
          </div>
          {labels && row.kilos / total > 0.14 && (
            <p className="mt-2 hidden pr-2 text-sm sm:block">
              <span className="block truncate font-medium">{row.label}</span>
              <span className="text-muted">{percent(row.kilos, total)}</span>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
