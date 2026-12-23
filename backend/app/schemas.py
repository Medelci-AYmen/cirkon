"""Formats des requêtes et des réponses."""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.materials import MATERIALS
from app.models import (
    Action,
    Lot,
    LotEvent,
    LotKind,
    LotRequest,
    LotStatus,
    ProjectStatus,
    RequestStatus,
    Role,
    User,
)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=200)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    role: Role
    is_active: bool


class LoginResponse(BaseModel):
    token: str
    expires_in: int
    user: UserOut


class UserUpdate(BaseModel):
    is_active: bool


def text(max_length: int, min_length: int = 1):
    return StringConstraints(
        strip_whitespace=True, min_length=min_length, max_length=max_length
    )


Kilos = Annotated[int, Field(gt=0, le=1_000_000_000)]
# Prix en dinars, pour tout le lot. 0 : gratuit.
Dinars = Annotated[int, Field(ge=0, le=1_000_000_000_000)]
Note = Annotated[str, text(300, min_length=0)]


class MaterialIn(BaseModel):
    code: Annotated[str, text(40)]
    label: Annotated[str, text(80)]
    ewc_code: Annotated[str, text(20)]
    mass_kg: Kilos


class ProjectIn(BaseModel):
    name: Annotated[str, text(100)]
    wilaya: Annotated[str, text(50)]
    file_name: Annotated[str, text(255)]
    status: ProjectStatus = ProjectStatus.EN_DEMOLITION
    materials: list[MaterialIn] = Field(min_length=1, max_length=50)

    @field_validator("materials")
    @classmethod
    def one_row_per_material(cls, materials: list[MaterialIn]) -> list[MaterialIn]:
        if len({material.code for material in materials}) != len(materials):
            raise ValueError("Un matériau est présent plusieurs fois.")
        return materials


class ProjectUpdate(BaseModel):
    status: ProjectStatus


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    label: str
    ewc_code: str
    mass_kg: int
    remaining_kg: int


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    wilaya: str
    file_name: str
    status: ProjectStatus
    created_at: int
    materials: list[MaterialOut]


class LotIn(BaseModel):
    material_id: int
    quantity_kg: Kilos
    price_da: Dinars
    note: Note = ""


class SurplusIn(BaseModel):
    material_code: str
    quantity_kg: Kilos
    price_da: Dinars
    note: Note = ""

    @field_validator("material_code")
    @classmethod
    def known_material(cls, code: str) -> str:
        if code not in MATERIALS:
            raise ValueError("Matériau inconnu.")
        return code


class RecycledIn(SurplusIn):
    wilaya: Annotated[str, text(50)]


class PriceIn(BaseModel):
    price_da: Dinars


class LotOut(BaseModel):
    id: int
    kind: LotKind
    status: LotStatus
    quantity_kg: int
    price_da: int | None
    note: str
    created_at: int
    material_code: str
    material_label: str
    ewc_code: str | None
    project_id: int | None
    origin: str
    wilaya: str
    destination: str | None
    seller: str
    seller_role: Role
    buyer: str | None
    buyer_role: Role | None
    collecteur: str | None
    # Prix conclus. Chacun ne voit que celui de sa propre négociation.
    sale_price_da: int | None
    transport_price_da: int | None
    loaded_kg: int
    fully_loaded: bool
    weight_kg: int | None

    @classmethod
    def of(cls, lot: Lot, viewer: User) -> "LotOut":
        return cls(**lot_values(lot, viewer))


def lot_values(lot: Lot, viewer: User) -> dict:
    sale, transport = lot.sale, lot.transport

    def price(request: LotRequest | None) -> int | None:
        return request.price_da if request and sees_prices(request, viewer) else None

    return {
        "id": lot.id,
        "kind": lot.kind,
        "status": lot.status,
        "quantity_kg": lot.quantity_kg,
        "price_da": None if viewer.role == Role.COLLECTEUR else lot.price_da,
        "note": lot.note,
        "created_at": lot.created_at,
        "material_code": lot.material_code,
        "material_label": lot.material_label,
        "ewc_code": lot.ewc_code,
        "project_id": lot.project_id,
        "origin": lot.origin,
        "wilaya": lot.wilaya,
        "destination": sale.destination if sale else None,
        "seller": lot.seller.username,
        "seller_role": lot.seller.role,
        "buyer": sale.user.username if sale else None,
        "buyer_role": sale.user.role if sale else None,
        "collecteur": transport.user.username if transport else None,
        "sale_price_da": price(sale),
        "transport_price_da": price(transport),
        "loaded_kg": sum(trip.load_kg for trip in lot.trips),
        "fully_loaded": lot.fully_loaded,
        "weight_kg": lot.weighing.weight_kg if lot.weighing else None,
    }


def sees_prices(request: LotRequest, viewer: User) -> bool:
    """Une négociation est privée : ses deux participants et l'administrateur."""
    return viewer.role == Role.ADMIN or viewer.id in (request.user_id, request.lot.seller_id)


class TripOut(BaseModel):
    truck_name: str
    load_kg: int
    loaded_at: int | None
    delivered_at: int | None
    # QR code à faire scanner à l'arrivée. Visible par l'acheteur seulement.
    delivery_code: str | None


class EventOut(BaseModel):
    action: Action
    username: str
    role: Role
    # Vrai si la ligne concerne le transport, faux si elle concerne la vente.
    transport: bool | None
    price_da: int | None
    weight_kg: int | None
    detail: str
    created_at: int

    @classmethod
    def of(cls, event: LotEvent, show_price: bool) -> "EventOut":
        return cls(
            action=event.action,
            username=event.user.username,
            role=event.user.role,
            transport=event.request.is_transport if event.request else None,
            price_da=event.price_da if show_price else None,
            weight_kg=event.weight_kg,
            detail=event.detail,
            created_at=event.created_at,
        )


class LotDetail(LotOut):
    trips: list[TripOut]
    events: list[EventOut]
    # QR code du prochain chargement. Visible par le vendeur seulement.
    load_code: str | None

    @classmethod
    def of(cls, lot: Lot, viewer: User) -> "LotDetail":
        is_seller = viewer.id == lot.seller_id
        is_buyer = lot.sale is not None and viewer.id == lot.sale.user_id
        loading = lot.status in (LotStatus.COLLECTE_ACCEPTEE, LotStatus.EN_TRANSPORT)
        return cls(
            **lot_values(lot, viewer),
            trips=[
                TripOut(
                    truck_name=trip.truck_name,
                    load_kg=trip.load_kg,
                    loaded_at=trip.loaded_at,
                    delivered_at=trip.delivered_at,
                    delivery_code=trip.delivery_code
                    if is_buyer and trip.delivered_at is None
                    else None,
                )
                for trip in lot.trips
            ],
            events=[
                EventOut.of(event, show_price=viewer.role != Role.COLLECTEUR or bool(event.request))
                for event in lot.events
                if event.request is None or sees_prices(event.request, viewer)
            ],
            load_code=lot.load_code if is_seller and loading and not lot.fully_loaded else None,
        )


class RequestIn(BaseModel):
    price_da: Dinars
    destination: Annotated[str, text(50)] | None = None


class RequestOut(BaseModel):
    id: int
    status: RequestStatus
    created_at: int
    username: str
    role: Role
    price_da: int | None
    destination: str | None
    # Envoyée par moi, ou reçue sur un lot que je vends.
    sent: bool
    your_turn: bool
    lot: LotOut

    @classmethod
    def of(cls, request: LotRequest, viewer: User) -> "RequestOut":
        sent = request.user_id == viewer.id
        return cls(
            id=request.id,
            status=request.status,
            created_at=request.created_at,
            username=request.user.username,
            role=request.user.role,
            price_da=request.price_da,
            destination=request.destination,
            sent=sent,
            your_turn=request.status == RequestStatus.EN_ATTENTE and request.from_seller == sent,
            lot=LotOut.of(request.lot, viewer),
        )


class RequestAnswer(BaseModel):
    """`en_attente` avec un prix : contre-proposition. `acceptee` : le prix que l'on accepte."""

    status: Literal[RequestStatus.ACCEPTEE, RequestStatus.REFUSEE, RequestStatus.EN_ATTENTE]
    price_da: Dinars | None = None

    @model_validator(mode="after")
    def proposal_has_a_price(self) -> "RequestAnswer":
        if self.status == RequestStatus.EN_ATTENTE and self.price_da is None:
            raise ValueError("Indiquez un prix.")
        return self


class LoadIn(BaseModel):
    truck_id: int
    load_kg: Kilos
    is_last: bool


class ScanOut(BaseModel):
    step: Literal["chargement", "livraison"]
    lot: LotOut
    truck_name: str | None = None
    load_kg: int | None = None


class WeighingIn(BaseModel):
    weight_kg: Kilos


class TruckIn(BaseModel):
    name: Annotated[str, text(40)]
    capacity_kg: int = Field(ge=100, le=100_000)


class TruckOut(BaseModel):
    id: int
    name: str
    capacity_kg: int
    # Ce que le camion peut encore prendre, trajets en cours déduits.
    free_kg: int


class MaterialStats(BaseModel):
    """Totaux d'un matériau. Les poids « annoncés » viennent des lots publiés."""

    code: str
    label: str
    lots: int = 0
    announced_kg: int = 0
    weighed_lots: int = 0
    weighed_announced_kg: int = 0
    weighed_kg: int = 0
    # None : pas de facteur CO₂ sérieux pour ce matériau.
    avoided_kg: int | None = None
    potential_avoided_kg: int | None = None
    factor_source: str | None = None


class KindStats(BaseModel):
    """Activité par type de lot. Les prix sont ceux des accords, pas des paiements."""

    kind: LotKind
    lots: int = 0
    sold: int = 0
    sales_da: int = 0
    transport_da: int = 0
    delivered: int = 0
    delivered_kg: int = 0
