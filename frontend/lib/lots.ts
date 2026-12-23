import { LOT_STEPS, type Role } from "./roles";

export type ProjectMaterial = {
  id: number;
  code: string;
  label: string;
  ewc_code: string;
  mass_kg: number;
  remaining_kg: number;
};

export const PROJECT_STATUS = {
  avant_construction: "Avant construction",
  en_demolition: "En démolition",
} as const;

export type Project = {
  id: number;
  name: string;
  wilaya: string;
  file_name: string;
  status: keyof typeof PROJECT_STATUS;
  created_at: number;
  materials: ProjectMaterial[];
};

export const LOT_KINDS = {
  dechet: "Déchets",
  surplus: "Surplus",
  recycle: "Matériau recyclé",
} as const;

export type LotKind = keyof typeof LOT_KINDS;

export type Lot = {
  id: number;
  kind: LotKind;
  status: string;
  quantity_kg: number;
  /** Prix affiché pour tout le lot. */
  price_da: number | null;
  note: string;
  created_at: number;
  material_code: string;
  material_label: string;
  ewc_code: string | null;
  project_id: number | null;
  /** Nom du chantier, ou de la factory pour un matériau recyclé. */
  origin: string;
  wilaya: string;
  destination: string | null;
  seller: string;
  seller_role: Role;
  buyer: string | null;
  buyer_role: Role | null;
  collecteur: string | null;
  /** Prix conclus, visibles seulement par les deux personnes concernées et l'admin. */
  sale_price_da: number | null;
  transport_price_da: number | null;
  loaded_kg: number;
  fully_loaded: boolean;
  /** Poids réel, connu seulement après la pesée. */
  weight_kg: number | null;
};

export type LotDetail = Lot & {
  load_code: string | null;
  trips: {
    truck_name: string;
    load_kg: number;
    loaded_at: number | null;
    delivered_at: number | null;
    delivery_code: string | null;
  }[];
  events: {
    action: string;
    username: string;
    role: Role;
    transport: boolean | null;
    price_da: number | null;
    weight_kg: number | null;
    detail: string;
    created_at: number;
  }[];
};

export type Scan = {
  step: "chargement" | "livraison";
  lot: Lot;
  truck_name: string | null;
  load_kg: number | null;
};

export type Truck = {
  id: number;
  name: string;
  capacity_kg: number;
  /** Ce que le camion peut encore prendre, trajets en cours déduits. */
  free_kg: number;
};

export type LotRequest = {
  id: number;
  status: "en_attente" | "acceptee" | "refusee" | "annulee";
  created_at: number;
  username: string;
  role: Role;
  price_da: number | null;
  destination: string | null;
  /** Vrai si je l'ai envoyée, faux si elle concerne un lot que je vends. */
  sent: boolean;
  your_turn: boolean;
  lot: Lot;
};

export const REQUEST_LABELS: Record<LotRequest["status"], string> = {
  en_attente: "En attente",
  acceptee: "Acceptée",
  refusee: "Refusée",
  annulee: "Annulée",
};

/** L'espace fine se voit mal dans les grands nombres : espace insécable normale à la place. */
export function number(value: number, digits = 0) {
  return value.toLocaleString("fr-FR", { maximumFractionDigits: digits }).replaceAll("\u202f", "\u00a0");
}

export function tonnes(kilos: number, digits = 2) {
  if (kilos > 0 && kilos < 10) return "< 0,01 t";
  return `${number(kilos / 1000, digits)} t`;
}

export function dinars(price: number | null) {
  if (price === null) return "Prix à proposer";
  return price === 0 ? "Gratuit" : `${number(price)} DA`;
}

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});

export function dateTime(seconds: number | null) {
  return seconds === null ? "date inconnue" : DATE.format(seconds * 1000);
}

/** Les lots que j'ai achetés, ou que je transporte. */
export function obtained(requests: LotRequest[]) {
  return requests
    .filter((request) => request.sent && request.status === "acceptee")
    .map((request) => request.lot);
}

export function statusLabel(status: string) {
  if (status === "retire") return "Retiré de la vente";
  return LOT_STEPS.find(({ code }) => code === status)?.status ?? status;
}

export function count(value: number, word: string) {
  return `${number(value)} ${word}${value > 1 ? "s" : ""}`;
}

export function percent(part: number, total: number) {
  return `${Math.round(total > 0 ? (part / total) * 100 : 0)} %`;
}

export function sumBy<T>(rows: T[], value: (row: T) => number) {
  return rows.reduce((total, row) => total + value(row), 0);
}

/** Écart entre le poids réel et l'estimation, par exemple « −2,3 % ». */
export function gap(weight: number, estimate: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(weight / estimate - 1);
}

/** `trucks` est trié du plus grand au plus petit camion. */
export function trips(kilos: number, trucks: Truck[]) {
  if (trucks.length === 0) return undefined;
  const needed = Math.ceil(kilos / trucks[0].capacity_kg);
  return `${count(needed, "trajet")} avec ${trucks[0].name}`;
}
