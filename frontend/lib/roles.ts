import {
  BarChart3,
  Building2,
  Factory,
  Handshake,
  HardHat,
  type LucideIcon,
  Package,
  PackageSearch,
  QrCode,
  Recycle,
  Route,
  Scale,
  ScanLine,
  ScanQrCode,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";

export type Role = "admin" | "constructeur" | "factory" | "collecteur";

export type User = {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
};

export type SpacePage = {
  label: string;
  detail: string;
  icon: LucideIcon;
  href: string;
};

export const ROLES: Record<
  Role,
  {
    label: string;
    /** Une ligne pour la page de connexion. */
    summary: string;
    intro: string;
    icon: LucideIcon;
    pages: SpacePage[];
    /** Montrer ou scanner un QR code : une zone à part dans le menu. */
    qr?: SpacePage;
  }
> = {
  admin: {
    label: "Administrateur",
    summary: "Gérer les comptes",
    icon: ShieldCheck,
    intro: "Gérez les comptes et suivez l’activité de la plateforme.",
    pages: [
      {
        label: "Utilisateurs",
        icon: Users,
        detail: "Voir les comptes, les activer ou les désactiver.",
        href: "/admin/utilisateurs",
      },
      {
        label: "Lots et missions",
        icon: Package,
        detail: "Suivre tous les lots et consulter leur historique complet.",
        href: "/admin/lots",
      },
      {
        label: "Statistiques",
        icon: BarChart3,
        detail: "Mesurer les tonnes livrées, les écarts de poids et le CO₂ évité.",
        href: "/admin/statistiques",
      },
    ],
  },
  constructeur: {
    label: "Constructeur",
    summary: "Estimer et publier",
    icon: HardHat,
    intro: "Estimez les déchets d’un bâtiment, puis proposez-les aux factories.",
    pages: [
      {
        label: "Estimation IA",
        icon: ScanLine,
        detail: "Déposer un fichier IFC et obtenir le poids par matériau.",
        href: "/constructeur/estimation",
      },
      {
        label: "Mes chantiers",
        icon: Building2,
        detail: "Retrouver vos bâtiments, leurs estimations, et publier des lots.",
        href: "/constructeur/chantiers",
      },
      {
        label: "Mes lots",
        icon: Package,
        detail: "Suivre vos lots, changer leur prix, imprimer la preuve de remise.",
        href: "/constructeur/lots",
      },
      {
        label: "Négociations",
        icon: Handshake,
        detail: "Répondre aux prix des acheteurs et des collecteurs.",
        href: "/constructeur/demandes",
      },
      {
        label: "Achats",
        icon: ShoppingCart,
        detail: "Acheter un surplus ou un matériau recyclé.",
        href: "/constructeur/achats",
      },
    ],
    qr: {
      label: "Mes QR codes",
      icon: QrCode,
      detail: "Montrer le code du départ ou de l’arrivée au collecteur.",
      href: "/constructeur/qr",
    },
  },
  factory: {
    label: "Factory",
    summary: "Trouver des matériaux",
    icon: Factory,
    intro: "Trouvez les matériaux dont vous avez besoin et pesez-les à l’arrivée.",
    pages: [
      {
        label: "Lots disponibles",
        icon: PackageSearch,
        detail: "Chercher un lot par matériau et par wilaya.",
        href: "/factory/lots",
      },
      {
        label: "Négociations",
        icon: Handshake,
        detail: "Suivre les prix proposés et y répondre.",
        href: "/factory/demandes",
      },
      {
        label: "Réceptions et pesées",
        icon: Scale,
        detail: "Suivre les arrivées, puis saisir le poids réel.",
        href: "/factory/receptions",
      },
      {
        label: "Mes ventes",
        icon: Recycle,
        detail: "Vendre vos matériaux recyclés à prix fixe.",
        href: "/factory/ventes",
      },
    ],
    qr: {
      label: "Mes QR codes",
      icon: QrCode,
      detail: "Montrer le code de l’arrivée ou du départ au collecteur.",
      href: "/factory/qr",
    },
  },
  collecteur: {
    label: "Collecteur",
    summary: "Transporter les lots",
    icon: Truck,
    intro: "Proposez un prix de transport, puis scannez le QR code au départ et à l’arrivée.",
    pages: [
      {
        label: "Collectes disponibles",
        icon: PackageSearch,
        detail: "Voir les lots à transporter et proposer un prix.",
        href: "/collecteur/collectes",
      },
      {
        label: "Négociations",
        icon: Handshake,
        detail: "Suivre les prix de transport et y répondre.",
        href: "/collecteur/demandes",
      },
      {
        label: "Mes missions",
        icon: Route,
        detail: "Suivre vos lots à charger et en route.",
        href: "/collecteur/missions",
      },
      {
        label: "Mes camions",
        icon: Truck,
        detail: "Déclarer vos camions et leur capacité.",
        href: "/collecteur/camions",
      },
    ],
    qr: {
      label: "Scanner un QR code",
      icon: ScanQrCode,
      detail: "Valider un chargement ou une livraison.",
      href: "/collecteur/scan",
    },
  },
};

/** Le parcours d'un lot, dans l'ordre. */
export const LOT_STEPS: {
  code: string;
  role: Role;
  action: string;
  status: string;
}[] = [
  { code: "publie", role: "constructeur", action: "Publie le lot avec un prix", status: "Publié" },
  { code: "demande", role: "factory", action: "Propose un autre prix", status: "Prix en négociation" },
  { code: "vendu", role: "factory", action: "Conclut l’achat", status: "Vendu, à transporter" },
  { code: "collecte_demandee", role: "collecteur", action: "Propose un prix de transport", status: "Transport en négociation" },
  { code: "collecte_acceptee", role: "constructeur", action: "Accepte le transport", status: "À charger" },
  { code: "en_transport", role: "collecteur", action: "Scanne le QR du chantier", status: "En transport" },
  { code: "arrive", role: "collecteur", action: "Scanne le QR de la factory", status: "Arrivé, à peser" },
  { code: "livre", role: "factory", action: "Pèse le lot", status: "Livré" },
];
