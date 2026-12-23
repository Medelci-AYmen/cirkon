import { ArrowRight, QrCode } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { dateTime, dinars, gap, LOT_KINDS, type LotDetail, tonnes } from "@/lib/lots";
import { ROLES, type Role } from "@/lib/roles";
import { read, requireRole } from "@/lib/session";
import { AutoRefresh } from "./auto-refresh";
import { LoadingText } from "./loading-text";
import { MaterialSample } from "./material-sample";
import { PrintButton } from "./print-button";
import { QrPanel } from "./qr-panel";
import { BackLink, ButtonLink, Panel, StatusBadge } from "./ui";

type Event = LotDetail["events"][number];

function describe({ action, transport, price_da, weight_kg, detail }: Event) {
  const what = transport ? "le transport" : "la vente";
  const price = price_da === null ? "" : ` : ${dinars(price_da)}`;
  const load = weight_kg === null ? "" : ` : ${tonnes(weight_kg)}`;
  const truck = detail && `, ${detail}`;
  switch (action) {
    case "publication":
      return `Publie le lot${load}${price_da === null ? "" : `, ${dinars(price_da)}`}`;
    case "prix":
      return `Change le prix affiché${price}`;
    case "retrait":
      return "Retire le lot de la vente";
    case "proposition":
      return `Propose un prix pour ${what}${price}`;
    case "accord":
      return `Conclut l’accord pour ${what}${price}`;
    case "refus":
      return `Refuse la proposition pour ${what}`;
    case "annulation":
      return `Abandonne la négociation pour ${what}`;
    case "chargement":
      return `Scanne le QR code du départ${load}${truck}`;
    case "livraison":
      return `Scanne le QR code de l’arrivée${load}${truck}`;
    case "pesee":
      return `Pèse le lot${load}`;
    default:
      return action;
  }
}

function person(name: string | null, role: Role | null) {
  if (!name || !role) return "Pas encore choisi";
  return `${name} (${ROLES[role].label.toLowerCase()})`;
}

/** La liste où ce compte retrouve ce lot. */
function parentOf(role: Role, isSeller: boolean) {
  switch (role) {
    case "constructeur":
      return isSeller ? ["lots", "Mes lots"] : ["achats", "Achats"];
    case "factory":
      return isSeller ? ["ventes", "Mes ventes"] : ["receptions", "Réceptions et pesées"];
    case "collecteur":
      return ["missions", "Mes missions"];
    case "admin":
      return ["lots", "Lots et missions"];
  }
}

async function Detail({ params, role }: { params: Promise<{ id: string }>; role: Role }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const [lot, viewer] = await Promise.all([read<LotDetail>(`/lots/${id}`), requireRole(role)]);
  if (!lot) notFound();

  const [list, listName] = parentOf(role, lot.seller === viewer.username);
  const deliveries = lot.trips.filter((trip) => trip.delivery_code);
  const handed = lot.trips.length > 0;
  const facts = [
    ["Type", LOT_KINDS[lot.kind]],
    ["Quantité annoncée", tonnes(lot.quantity_kg)],
    lot.weight_kg !== null && [
      "Poids pesé",
      `${tonnes(lot.weight_kg)} (${gap(lot.weight_kg, lot.quantity_kg)})`,
    ],
    ["Vendeur", person(lot.seller, lot.seller_role)],
    ["Acheteur", person(lot.buyer, lot.buyer_role)],
    ["Collecteur", person(lot.collecteur, "collecteur")],
    ["Départ", `${lot.origin}, ${lot.wilaya}`],
    ["Livraison", lot.destination ?? "Non précisée"],
    lot.sale_price_da !== null
      ? ["Prix de vente", dinars(lot.sale_price_da)]
      : lot.price_da !== null && ["Prix affiché", dinars(lot.price_da)],
    lot.transport_price_da !== null && ["Prix du transport", dinars(lot.transport_price_da)],
    lot.ewc_code && ["Code déchet", lot.ewc_code],
  ].filter((fact): fact is [string, string] => Boolean(fact));

  return (
    <>
      <BackLink href={`/${role}/${list}`}>{listName}</BackLink>
      <header className="grid items-end gap-x-10 gap-y-6 sm:grid-cols-[1fr_20rem]">
        <div>
          <p className="text-sm text-muted">
            {handed && <span className="hidden print:inline">SYMBIOSE, preuve de remise · </span>}
            Lot n° <span className="font-mono">{lot.id}</span>
          </p>
          <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">
            {lot.material_label}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <StatusBadge status={lot.status} />
            {handed && <PrintButton>Imprimer la preuve de remise</PrintButton>}
          </div>
        </div>
        <MaterialSample
          code={lot.material_code}
          sizes="(min-width: 640px) 320px, 100vw"
          className="aspect-[16/9] w-full print:hidden"
        />
      </header>

      <div className="mt-10 grid gap-12">
        {(lot.load_code || deliveries.length > 0) && <AutoRefresh />}
        {lot.load_code && (
          <QrPanel
            code={lot.load_code}
            title="QR code du départ"
            intro="Montrez-le au collecteur quand son camion est chargé. Le scan prouve que vous lui avez remis la marchandise. Un nouveau code apparaît pour chaque trajet."
          />
        )}
        {deliveries.map((trip) => (
          <QrPanel
            key={trip.delivery_code}
            code={trip.delivery_code!}
            title={`QR code de l’arrivée, ${trip.truck_name}`}
            intro={`Montrez-le au collecteur quand vous avez reçu ce trajet de ${tonnes(trip.load_kg)}.`}
          />
        ))}
        {role === "collecteur" &&
          (lot.status === "collecte_acceptee" || lot.status === "en_transport") && (
            <div className="print:hidden">
              <ButtonLink href="/collecteur/scan" icon={QrCode}>Scanner un QR code</ButtonLink>
            </div>
          )}

        <Panel title="Le lot">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {lot.note && <p className="mt-4 text-sm break-words">{lot.note}</p>}
        </Panel>

        <Panel
          title="Trajets"
          intro={`${tonnes(lot.loaded_kg)} remises au collecteur sur ${tonnes(lot.quantity_kg)} annoncées${lot.fully_loaded ? ", chargement terminé" : ""}.`}
        >
          {handed ? (
            <ol className="grid gap-4">
              {lot.trips.map((trip, index) => (
                <li key={index} className="border-t border-line pt-4 first:border-0 first:pt-0">
                  <p className="font-medium">
                    Trajet {index + 1} : {tonnes(trip.load_kg)}, {trip.truck_name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
                    <span>Départ : {dateTime(trip.loaded_at)}</span>
                    <ArrowRight aria-hidden className="size-4" />
                    <span>
                      {trip.delivered_at === null
                        ? "en route"
                        : `Arrivée : ${dateTime(trip.delivered_at)}`}
                    </span>
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Rien n’a encore été chargé.</p>
          )}
        </Panel>

        <Panel title="Historique" intro="Chaque action est enregistrée avec son auteur et sa date.">
          {lot.events.length === 0 ? (
            <p className="text-sm text-muted">Aucune action enregistrée.</p>
          ) : (
            <ol className="-my-3 divide-y divide-line">
              {lot.events.map((event, index) => (
                <li key={index} className="grid gap-x-6 py-3 text-sm sm:grid-cols-[14rem_1fr]">
                  <time dateTime={new Date(event.created_at * 1000).toISOString()} className="text-muted">
                    {dateTime(event.created_at)}
                  </time>
                  <p className="break-words">
                    <span className="font-medium">{event.username}</span> · {describe(event)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}

/** Suivi d'un lot. Le backend choisit ce que chaque acteur peut voir. */
export function LotDetailPage(props: { params: Promise<{ id: string }>; role: Role }) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Detail {...props} />
    </Suspense>
  );
}
