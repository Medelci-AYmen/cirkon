"""Tables de la base de données."""

import secrets
import time
from enum import StrEnum

from sqlalchemy import Enum, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Role(StrEnum):
    ADMIN = "admin"
    CONSTRUCTEUR = "constructeur"
    FACTORY = "factory"
    COLLECTEUR = "collecteur"


def now() -> int:
    """Heure actuelle en secondes Unix (UTC)."""
    return int(time.time())


# Sans I, O, 0 ni 1 : ces codes sont parfois recopiés à la main.
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def new_code() -> str:
    """Code d'un QR, impossible à deviner et utilisable une seule fois."""
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))


def choices(enum: type[StrEnum], length: int, **options) -> Enum:
    """Enregistre la valeur d'une énumération (« publie ») et non son nom (« PUBLIE »)."""
    return Enum(
        enum,
        native_enum=False,
        length=length,
        values_callable=lambda items: [item.value for item in items],
        **options,
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[Role] = mapped_column(
        choices(Role, 20, create_constraint=True, name="user_role")
    )
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[int] = mapped_column(default=now)


class LoginSession(Base):
    """Une connexion ouverte. Seule l'empreinte du jeton est enregistrée."""

    __tablename__ = "login_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[int]
    user: Mapped[User] = relationship()


class ProjectStatus(StrEnum):
    AVANT_CONSTRUCTION = "avant_construction"
    EN_DEMOLITION = "en_demolition"


class Project(Base):
    """Un chantier et l'estimation IA de ses déchets."""

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    wilaya: Mapped[str] = mapped_column(String(50))
    file_name: Mapped[str] = mapped_column(String(255))
    status: Mapped[ProjectStatus] = mapped_column(
        choices(ProjectStatus, 30), default=ProjectStatus.EN_DEMOLITION
    )
    created_at: Mapped[int] = mapped_column(default=now)
    owner: Mapped[User] = relationship()
    materials: Mapped[list["ProjectMaterial"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="ProjectMaterial.mass_kg.desc()",
    )
    lots: Mapped[list["Lot"]] = relationship(back_populates="project")


class ProjectMaterial(Base):
    """Poids estimé d'un matériau. En kilos entiers, pour des soustractions exactes."""

    __tablename__ = "project_materials"
    __table_args__ = (UniqueConstraint("project_id", "code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    code: Mapped[str] = mapped_column(String(40))
    label: Mapped[str] = mapped_column(String(80))
    ewc_code: Mapped[str] = mapped_column(String(20))
    mass_kg: Mapped[int]
    project: Mapped[Project] = relationship(back_populates="materials")
    lots: Mapped[list["Lot"]] = relationship(back_populates="material")

    @property
    def remaining_kg(self) -> int:
        """Ce qui n'est pas encore dans un lot."""
        return self.mass_kg - sum(
            lot.quantity_kg for lot in self.lots if lot.status != LotStatus.RETIRE
        )


class LotKind(StrEnum):
    DECHET = "dechet"  # prédit par l'IA, vendu à une factory
    SURPLUS = "surplus"  # matériau non utilisé, vendu à une factory ou à un constructeur
    RECYCLE = "recycle"  # vendu par une factory à un constructeur, à prix fixe


class LotStatus(StrEnum):
    """Les étapes d'un lot, dans l'ordre."""

    PUBLIE = "publie"
    DEMANDE = "demande"
    VENDU = "vendu"
    COLLECTE_DEMANDEE = "collecte_demandee"
    COLLECTE_ACCEPTEE = "collecte_acceptee"
    EN_TRANSPORT = "en_transport"
    ARRIVE = "arrive"
    LIVRE = "livre"
    RETIRE = "retire"  # hors parcours : gardé pour l'historique


class Lot(Base):
    """Une quantité d'un matériau mise en vente.

    Le matériau, l'origine et la wilaya sont recopiés : un lot reste lisible
    même si son chantier est supprimé.
    """

    __tablename__ = "lots"

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[LotKind] = mapped_column(choices(LotKind, 20))
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id"), index=True)
    material_id: Mapped[int | None] = mapped_column(
        ForeignKey("project_materials.id"), index=True
    )
    material_code: Mapped[str] = mapped_column(String(40))
    material_label: Mapped[str] = mapped_column(String(80))
    ewc_code: Mapped[str | None] = mapped_column(String(20))
    origin: Mapped[str] = mapped_column(String(100))
    wilaya: Mapped[str] = mapped_column(String(50))
    quantity_kg: Mapped[int]
    # Prix affiché pour tout le lot, en dinars. None : à proposer par l'acheteur.
    price_da: Mapped[int | None]
    note: Mapped[str] = mapped_column(String(300), default="")
    status: Mapped[LotStatus] = mapped_column(
        choices(LotStatus, 30), default=LotStatus.PUBLIE, index=True
    )
    # Code du prochain chargement. Il change après chaque scan.
    load_code: Mapped[str] = mapped_column(String(8), unique=True, default=new_code)
    created_at: Mapped[int] = mapped_column(default=now)

    seller: Mapped[User] = relationship()
    project: Mapped[Project | None] = relationship(back_populates="lots")
    material: Mapped[ProjectMaterial | None] = relationship(back_populates="lots")
    requests: Mapped[list["LotRequest"]] = relationship(
        back_populates="lot", order_by="LotRequest.id"
    )
    trips: Mapped[list["Trip"]] = relationship(back_populates="lot", order_by="Trip.id")
    events: Mapped[list["LotEvent"]] = relationship(order_by="LotEvent.id")
    weighing: Mapped["Weighing | None"] = relationship(back_populates="lot")

    def accepted(self, *, transport: bool) -> "LotRequest | None":
        """La demande d'achat ou de transport acceptée pour ce lot."""
        for request in self.requests:
            if request.status == RequestStatus.ACCEPTEE and request.is_transport == transport:
                return request
        return None

    @property
    def sale(self) -> "LotRequest | None":
        return self.accepted(transport=False)

    @property
    def transport(self) -> "LotRequest | None":
        return self.accepted(transport=True)

    @property
    def fully_loaded(self) -> bool:
        return any(trip.is_last for trip in self.trips)


class RequestStatus(StrEnum):
    EN_ATTENTE = "en_attente"
    ACCEPTEE = "acceptee"
    REFUSEE = "refusee"
    ANNULEE = "annulee"


class LotRequest(Base):
    """Une négociation : un acheteur veut le lot, ou un collecteur veut le transporter."""

    __tablename__ = "lot_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[int] = mapped_column(ForeignKey("lots.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[RequestStatus] = mapped_column(
        choices(RequestStatus, 20), default=RequestStatus.EN_ATTENTE
    )
    # Dernier prix proposé. None seulement pour les demandes d'avant les prix.
    price_da: Mapped[int | None]
    # Vrai si ce prix vient du vendeur : c'est alors au demandeur de répondre.
    from_seller: Mapped[bool] = mapped_column(default=False)
    # Wilaya de livraison, choisie par l'acheteur.
    destination: Mapped[str | None] = mapped_column(String(50))
    created_at: Mapped[int] = mapped_column(default=now)
    lot: Mapped[Lot] = relationship(back_populates="requests")
    user: Mapped[User] = relationship()

    @property
    def is_transport(self) -> bool:
        return self.user.role == Role.COLLECTEUR


class Trip(Base):
    """Un trajet de camion. Chaque trajet est scanné au départ et à l'arrivée."""

    __tablename__ = "trips"

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[int] = mapped_column(ForeignKey("lots.id"), index=True)
    truck_id: Mapped[int | None]
    truck_name: Mapped[str] = mapped_column(String(40))
    load_kg: Mapped[int]
    is_last: Mapped[bool]
    delivery_code: Mapped[str] = mapped_column(String(8), unique=True, default=new_code)
    # None : départ d'avant les QR codes, sans date connue.
    loaded_at: Mapped[int | None]
    delivered_at: Mapped[int | None]
    lot: Mapped[Lot] = relationship(back_populates="trips")


class Action(StrEnum):
    PUBLICATION = "publication"
    PRIX = "prix"
    RETRAIT = "retrait"
    PROPOSITION = "proposition"
    ACCORD = "accord"
    REFUS = "refus"
    ANNULATION = "annulation"
    CHARGEMENT = "chargement"
    LIVRAISON = "livraison"
    PESEE = "pesee"


class LotEvent(Base):
    """Une ligne de l'historique d'un lot. Jamais modifiée ni effacée."""

    __tablename__ = "lot_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    lot_id: Mapped[int] = mapped_column(ForeignKey("lots.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action: Mapped[Action] = mapped_column(choices(Action, 20))
    # Négociation concernée : seuls ses deux participants et l'admin la voient.
    request_id: Mapped[int | None] = mapped_column(ForeignKey("lot_requests.id"))
    price_da: Mapped[int | None]
    weight_kg: Mapped[int | None]
    detail: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[int] = mapped_column(default=now)
    user: Mapped[User] = relationship()
    request: Mapped[LotRequest | None] = relationship()


class Weighing(Base):
    """Le poids réel d'un lot, mesuré à l'arrivée par la factory."""

    __tablename__ = "weighings"

    lot_id: Mapped[int] = mapped_column(ForeignKey("lots.id"), primary_key=True)
    weight_kg: Mapped[int]
    created_at: Mapped[int] = mapped_column(default=now)
    lot: Mapped[Lot] = relationship(back_populates="weighing")


class Truck(Base):
    """Un camion d'un collecteur et ce qu'il peut porter."""

    __tablename__ = "trucks"
    __table_args__ = (UniqueConstraint("owner_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    capacity_kg: Mapped[int]
