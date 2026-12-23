import { dinars, type LotRequest, REQUEST_LABELS } from "@/lib/lots";
import type { Role } from "@/lib/roles";
import { read } from "@/lib/session";
import { ActionButton } from "./action-button";
import { answerRequest, cancelRequest, counterOffer } from "./lot-actions";
import { LotItem, LotList } from "./lot-item";
import { PriceForm } from "./price-form";
import { Badge, Empty } from "./ui";

function subject(request: LotRequest) {
  const what = request.role === "collecteur" ? "Transport" : "Achat";
  return request.sent ? what : `${what} par ${request.username}`;
}

function Actions({ request }: { request: LotRequest }) {
  const about = `${subject(request)}, ${request.lot.material_label}, lot ${request.lot.id}`;
  return (
    <>
      {request.sent ? (
        <ActionButton
          action={cancelRequest.bind(null, request.id)}
          label={`Abandonner : ${about}`}
          done="Négociation abandonnée."
          confirm="Abandonner cette négociation ? Le lot redeviendra disponible."
        >
          Abandonner
        </ActionButton>
      ) : (
        <ActionButton
          action={answerRequest.bind(null, request.id, "refusee", null)}
          confirm={`Refuser définitivement la proposition de ${request.username} ?`}
          done="Proposition refusée."
          label={`Refuser : ${about}`}
        >
          Refuser
        </ActionButton>
      )}
      {request.your_turn && (
        <>
          <ActionButton
            primary
            action={answerRequest.bind(null, request.id, "acceptee", request.price_da)}
            done="Accord conclu."
            label={`Accepter ${dinars(request.price_da)} : ${about}`}
          >
            {request.price_da === null ? "Accepter sans prix" : `Accepter ${dinars(request.price_da)}`}
          </ActionButton>
          <PriceForm
            action={counterOffer.bind(null, request.id)}
            title="Proposer un autre prix"
            label={`Proposer un autre prix : ${about}`}
            field="Votre prix en DA"
            submit="Envoyer ce prix"
            done="Votre prix est envoyé."
            defaultValue={request.price_da ?? undefined}
          />
        </>
      )}
    </>
  );
}

/** Négociations de ce compte, envoyées et reçues : prix de vente et prix de transport. */
export async function Negotiations({ role }: { role: Role }) {
  const requests = (await read<LotRequest[]>("/requests")) ?? [];
  const pending = requests.filter((request) => request.status === "en_attente");
  const groups = [
    { title: "À vous de répondre", rows: pending.filter((request) => request.your_turn) },
    { title: "En attente d’une réponse", rows: pending.filter((request) => !request.your_turn) },
    { title: "Terminées", rows: requests.filter((request) => request.status !== "en_attente") },
  ].filter(({ rows }) => rows.length > 0);

  if (groups.length === 0) return <Empty>Aucune négociation pour le moment.</Empty>;
  return groups.map(({ title, rows }) => (
    <section key={title} className="mt-10">
      <h2 className="text-xl font-medium tracking-tight">{title}</h2>
      <LotList>
        {rows.map((request) => {
          const open = request.status === "en_attente";
          return (
            <LotItem
              key={request.id}
              lot={request.lot}
              // Seuls le vendeur et les personnes retenues voient le suivi du lot.
              role={!request.sent || request.status === "acceptee" ? role : undefined}
              badge={
                <Badge>
                  {open ? subject(request) : `${subject(request)} : ${REQUEST_LABELS[request.status].toLowerCase()}`}
                </Badge>
              }
              price={request.price_da === null ? "Sans prix" : `${request.status === "acceptee" ? "Conclu" : "Proposé"} : ${dinars(request.price_da)}`}
              extra={request.destination && !request.lot.destination ? `Livraison à ${request.destination}` : undefined}
            >
              {open && <Actions key={`${request.price_da}`} request={request} />}
            </LotItem>
          );
        })}
      </LotList>
    </section>
  ));
}
