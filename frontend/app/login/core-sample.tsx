import Image from "next/image";

/** Hauteur de chaque couche dans l'image, en pour cent. */
const LAYERS: [string, number][] = [
  ["Isolant", 4.7],
  ["Béton", 12.8],
  ["Acier", 20.5],
  ["Verre", 25.8],
  ["Bois", 32.9],
  ["Plâtre", 39.1],
  ["Brique", 46.1],
  ["Mortier", 52.2],
  ["Parpaing", 56.9],
  ["Cuivre", 62.4],
  ["Béton", 68.7],
  ["Remblai", 75.4],
  ["Pierre", 81.8],
  ["Basalte", 93],
];

/** Une carotte de forage du bâtiment, de la toiture au sol. Le choix de l'espace la fait descendre. */
export function CoreSample() {
  return (
    <div
      aria-hidden
      className="core absolute top-0 right-5 aspect-[480/2430] w-28 sm:right-10 sm:w-36 lg:h-[170dvh] xl:right-30 lg:w-auto"
    >
      <Image
        src="/carotte.webp"
        alt=""
        width={480}
        height={2430}
        preload
        unoptimized
        className="size-full"
      />
      <ul className="hidden text-sm text-on-dark-muted xl:block">
        {LAYERS.map(([label, top]) => (
          <li
            key={top}
            className="absolute left-full flex -translate-y-1/2 items-center gap-3 before:h-px before:w-6 before:bg-steel"
            style={{ top: `${top}%` }}
          >
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
