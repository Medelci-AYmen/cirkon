import QRCode from "qrcode";

const STATIONS = [
  { name: "Chantier", text: "Le lot est prêt : un matériau, un poids, une wilaya." },
  { name: "Collecte", text: "Le vendeur montre son QR code, le collecteur le scanne. La remise est prouvée.", scan: true },
  { name: "Transport", text: "Camion, poids chargé et heure de départ sont enregistrés, trajet par trajet." },
  { name: "Usine", text: "L’acheteur montre son QR code, le collecteur le scanne. L’arrivée est prouvée.", scan: true },
  { name: "Valorisation", text: "Le lot est pesé. Le poids réel est comparé au poids annoncé." },
];

function Code() {
  const { modules } = QRCode.create("SYMBIOSE", { errorCorrectionLevel: "M" });
  let path = "";
  for (let row = 0; row < modules.size; row++) {
    for (let column = 0; column < modules.size; column++) {
      if (modules.get(row, column)) path += `M${column} ${row}h1v1h-1z`;
    }
  }
  return (
    <svg viewBox={`0 0 ${modules.size} ${modules.size}`} aria-hidden shapeRendering="crispEdges" className="w-full">
      <path d={path} fill="#202b2b" />
    </svg>
  );
}

export function Traceability() {
  return (
    <section id="tracabilite" className="overflow-hidden bg-surface">
      <div className="mx-auto max-w-[100rem] px-5 py-24 sm:px-8 lg:px-12 lg:py-36">
        <div className="grid items-end gap-x-16 gap-y-10 lg:grid-cols-[1fr_22rem]">
          <div>
            <h2 className="title reveal max-w-[14ch]">Deux scans, et le trajet est prouvé.</h2>
            <p className="reveal mt-6 max-w-[52ch] text-lg text-pretty text-muted">
              Un code au départ, un autre à l’arrivée. Chaque code ne sert qu’une fois, et chaque
              action garde son auteur et sa date.
            </p>
          </div>
          <div className="reveal w-48 lg:w-full">
            <Code />
          </div>
        </div>

        <ol className="route relative mt-16 grid gap-10 lg:mt-24 lg:grid-cols-5 lg:gap-6">
          <li aria-hidden className="absolute top-0 left-[11px] h-full w-0.5 bg-line lg:top-[11px] lg:left-0 lg:h-0.5 lg:w-[200%]">
            <span className="route-fill block size-full origin-top-left bg-accent [--from:1_0] lg:w-1/2 lg:[--from:0_1]" />
          </li>
          {STATIONS.map(({ name, text, scan }) => (
            <li key={name} className="relative grid grid-cols-[1.5rem_1fr] gap-x-5 lg:block">
              <span
                aria-hidden
                className={`block size-6 border-2 border-accent ${scan ? "bg-accent" : "bg-surface"}`}
              />
              <div className="lg:mt-6 lg:pr-4">
                <h3 className="text-2xl font-medium tracking-tight">{name}</h3>
                <p className="mt-2 max-w-[34ch] text-pretty text-muted">{text}</p>
                {scan && <p className="mt-3 text-sm font-medium text-accent">QR code scanné</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
