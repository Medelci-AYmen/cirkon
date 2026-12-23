import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { type ActiveCode, getActiveCodes } from "@/lib/codes";
import { count, tonnes } from "@/lib/lots";
import type { Role } from "@/lib/roles";
import { AutoRefresh } from "./auto-refresh";
import { LoadingText } from "./loading-text";
import { MaterialSample } from "./material-sample";
import { QrImage, TypedCode } from "./qr-panel";
import { Empty, PageHeader } from "./ui";

function CodeRow({ item, first, role }: { item: ActiveCode; first: boolean; role: Role }) {
  const { code, step, lot, kilos, truck } = item;
  const arrival = step === "arrivee";
  return (
    <li>
      {/* Un seul code ouvert à la fois : la caméra ne peut pas lire le mauvais. */}
      <details name="qr" open={first} className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[4rem_1fr_auto] items-center gap-x-4 py-4 hover:bg-surface sm:grid-cols-[6rem_1fr_auto_auto] sm:gap-x-6 [&::-webkit-details-marker]:hidden">
          <MaterialSample code={lot.material_code} sizes="200px" close className="aspect-square sm:aspect-[4/3]" />
          <span className="min-w-0">
            <span className="block text-lg font-medium tracking-tight">{lot.material_label}</span>
            <span className="block text-sm text-muted">
              {arrival ? `Arrivée du camion ${truck}` : `Départ de ${lot.origin}, ${lot.wilaya}`}
            </span>
            <span className="block text-sm text-muted">Collecteur : {lot.collecteur}</span>
          </span>
          <span className="col-start-2 text-sm tabular-nums sm:col-start-auto sm:text-right">
            <span className="font-medium sm:block sm:text-lg">{tonnes(kilos)}</span>{" "}
            {arrival ? "à recevoir" : "à charger"}
          </span>
          <ChevronDown
            aria-hidden
            className="col-start-3 row-start-1 size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none sm:col-start-4 sm:mr-3"
          />
        </summary>
        <div className="grid items-center gap-x-10 gap-y-6 bg-surface p-5 sm:grid-cols-[minmax(0,20rem)_1fr] sm:p-8">
          <QrImage code={code} />
          <div>
            <h2 className="text-2xl font-medium tracking-tight">
              {arrival ? "À montrer quand le camion est arrivé" : "À montrer quand le camion est chargé"}
            </h2>
            <p className="mt-2 max-w-[45ch] text-muted">
              {arrival
                ? "Le scan prouve que vous avez reçu ce trajet."
                : "Le scan prouve que vous avez remis la marchandise. Un nouveau code apparaît pour chaque trajet."}
            </p>
            <TypedCode code={code} />
            <p className="mt-6 text-sm">
              <Link href={`/${role}/lots/${lot.id}`} className="link">
                Suivi du lot n° {lot.id}
              </Link>
            </p>
          </div>
        </div>
      </details>
    </li>
  );
}

async function Codes({ role }: { role: Role }) {
  const codes = await getActiveCodes();
  return (
    <>
      <AutoRefresh />
      {codes.length === 0 ? (
        <Empty>
          Aucun QR code à montrer. Un code apparaît ici quand un collecteur doit charger un lot que
          vous vendez, ou vous livrer un lot acheté.
        </Empty>
      ) : (
        <>
          <p role="status" className="mt-8 font-medium">
            {count(codes.length, "code")} à montrer
          </p>
          <ul className="mt-3 divide-y divide-line border-y border-foreground">
            {codes.map((item, index) => (
              <CodeRow key={item.code} item={item} first={index === 0} role={role} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Tous les codes à montrer au collecteur, sans chercher dans la liste des lots. */
export function QrCodesPage({ role }: { role: Role }) {
  return (
    <>
      <PageHeader
        title="Mes QR codes"
        intro="Montrez le bon code au collecteur, il le scanne avec son téléphone. La page se met à jour toute seule après chaque scan."
      />
      <Suspense fallback={<LoadingText />}>
        <Codes role={role} />
      </Suspense>
    </>
  );
}
