import "server-only";
import { cache } from "react";
import { type Lot, type LotDetail, type LotRequest, obtained } from "./lots";
import { read } from "./session";

export type ActiveCode = {
  code: string;
  /** Le vendeur montre le code du départ, l'acheteur celui de l'arrivée. */
  step: "depart" | "arrivee";
  lot: Lot;
  /** Poids de ce trajet, ou ce qui reste à charger. */
  kilos: number;
  truck: string | null;
};

/** Les QR codes que ce compte doit montrer maintenant, arrivées d'abord. */
export const getActiveCodes = cache(async (): Promise<ActiveCode[]> => {
  const [sold, requests] = await Promise.all([
    read<Lot[]>("/lots/mine").then((rows) => rows ?? []),
    read<LotRequest[]>("/requests").then((rows) => rows ?? []),
  ]);
  const ids = [
    ...obtained(requests).filter((lot) => lot.status === "en_transport"),
    ...sold.filter(
      (lot) =>
        !lot.fully_loaded && (lot.status === "collecte_acceptee" || lot.status === "en_transport"),
    ),
  ].map((lot) => lot.id);
  const details = await Promise.all(ids.map((id) => read<LotDetail>(`/lots/${id}`)));
  const lots = details.filter((lot) => lot !== null);
  return [
    ...lots.flatMap((lot) =>
      lot.trips.flatMap((trip): ActiveCode[] =>
        trip.delivery_code
          ? [{ code: trip.delivery_code, step: "arrivee", lot, kilos: trip.load_kg, truck: trip.truck_name }]
          : [],
      ),
    ),
    ...lots.flatMap((lot): ActiveCode[] =>
      lot.load_code
        ? [
            {
              code: lot.load_code,
              step: "depart",
              lot,
              kilos: Math.max(lot.quantity_kg - lot.loaded_kg, 0),
              truck: null,
            },
          ]
        : [],
    ),
  ];
});

/** Les négociations où c'est à ce compte de répondre. */
export const countToAnswer = cache(async () => {
  const requests = (await read<LotRequest[]>("/requests")) ?? [];
  return requests.filter((request) => request.your_turn).length;
});
