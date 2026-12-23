"""Lots : publication, consultation, prix, retrait et pesée."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import Select, select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from app.materials import MATERIALS
from app.models import (
    Action,
    Lot,
    LotEvent,
    LotKind,
    LotRequest,
    LotStatus,
    ProjectMaterial,
    ProjectStatus,
    Role,
    User,
    Weighing,
)
from app.project_routes import Constructeur, OwnProject
from app.schemas import (
    LotDetail,
    LotIn,
    LotOut,
    PriceIn,
    RecycledIn,
    SurplusIn,
    WeighingIn,
)
from app.security import CurrentUser, Db, require_role

router = APIRouter(tags=["Lots"])
Admin = Annotated[User, Depends(require_role(Role.ADMIN))]
Factory = Annotated[User, Depends(require_role(Role.FACTORY))]
Collecteur = Annotated[User, Depends(require_role(Role.COLLECTEUR))]
Seller = Annotated[User, Depends(require_role(Role.CONSTRUCTEUR, Role.FACTORY))]
Requester = Annotated[
    User, Depends(require_role(Role.CONSTRUCTEUR, Role.FACTORY, Role.COLLECTEUR))
]

# Ce que chaque acheteur peut acheter.
BUYS = {
    Role.FACTORY: (LotKind.DECHET, LotKind.SURPLUS),
    Role.CONSTRUCTEUR: (LotKind.SURPLUS, LotKind.RECYCLE),
}

LOTS = (
    select(Lot)
    .options(
        joinedload(Lot.seller),
        selectinload(Lot.requests).joinedload(LotRequest.user),
        selectinload(Lot.trips),
        selectinload(Lot.weighing),
    )
    .order_by(Lot.id.desc())
)


def open_to(user: User) -> Select[tuple[Lot]]:
    """Les lots que cet utilisateur peut demander maintenant."""
    if user.role == Role.COLLECTEUR:
        return LOTS.where(Lot.status == LotStatus.VENDU)
    return LOTS.where(
        Lot.status == LotStatus.PUBLIE,
        Lot.kind.in_(BUYS[user.role]),
        Lot.seller_id != user.id,
    )


def move_lot(db: Session, lot_id: int, before: LotStatus, after: LotStatus) -> None:
    """Change l'étape d'un lot, seulement s'il est encore à l'étape attendue.

    La condition est dans la requête SQL : si deux personnes agissent en même temps,
    une seule réussit.
    """
    moved = db.execute(
        update(Lot).where(Lot.id == lot_id, Lot.status == before).values(status=after)
    )
    if moved.rowcount == 0:
        raise HTTPException(409, "Ce lot a changé d’étape. Actualisez la page.")


def record(db: Session, lot: Lot, user: User, action: Action, **values) -> None:
    """Ajoute une ligne datée à l'historique du lot."""
    db.add(LotEvent(lot_id=lot.id, user_id=user.id, action=action, **values))


def listed(db: Session, lots: Select[tuple[Lot]], user: User) -> list[LotOut]:
    return [LotOut.of(lot, user) for lot in db.scalars(lots)]


def own_lot(lot_id: int, user: Seller, db: Db) -> Lot:
    lot = db.get(Lot, lot_id)
    if lot is None or lot.seller_id != user.id:
        raise HTTPException(404, "Ce lot n’existe pas.")
    return lot


OwnLot = Annotated[Lot, Depends(own_lot)]


@router.get("/materials")
def list_materials(_: CurrentUser) -> dict[str, str]:
    return {code: label for code, (label, _) in MATERIALS.items()}


@router.get("/lots")
def list_available_lots(user: Requester, db: Db) -> list[LotOut]:
    return listed(db, open_to(user), user)


@router.get("/lots/all")
def list_all_lots(user: Admin, db: Db) -> list[LotOut]:
    """Tous les lots, y compris ceux qui ont été retirés de la vente."""
    return listed(db, LOTS, user)


@router.get("/lots/mine")
def list_my_lots(user: Seller, db: Db) -> list[LotOut]:
    """Les lots que je vends."""
    lots = LOTS.where(Lot.seller_id == user.id, Lot.status != LotStatus.RETIRE)
    return listed(db, lots, user)


@router.get("/lots/{lot_id}")
def get_lot(lot_id: int, user: CurrentUser, db: Db) -> LotDetail:
    """Trajets, historique et QR codes d'un lot, pour ses acteurs et l'administrateur."""
    lot = db.scalar(
        LOTS.where(Lot.id == lot_id).options(
            selectinload(Lot.events).options(
                joinedload(LotEvent.user), joinedload(LotEvent.request)
            )
        )
    )
    if lot is None:
        raise HTTPException(404, "Ce lot n’existe pas.")
    people = {lot.seller_id, *(r.user_id for r in (lot.sale, lot.transport) if r)}
    if user.role != Role.ADMIN and user.id not in people:
        raise HTTPException(404, "Ce lot n’existe pas.")
    return LotDetail.of(lot, user)


def publish(db: Session, user: User, lot: Lot) -> LotOut:
    lot.seller = user
    db.add(lot)
    db.flush()
    record(db, lot, user, Action.PUBLICATION, price_da=lot.price_da, weight_kg=lot.quantity_kg)
    db.commit()
    return LotOut.of(lot, user)


@router.post("/lots", status_code=201)
def publish_waste(body: LotIn, user: Constructeur, db: Db) -> LotOut:
    """Déchets estimés par l'IA, une fois le bâtiment en démolition."""
    # Cette écriture sans effet verrouille la base : deux publications simultanées
    # ne peuvent pas dépasser ensemble la quantité restante.
    db.execute(
        update(ProjectMaterial)
        .where(ProjectMaterial.id == body.material_id)
        .values(mass_kg=ProjectMaterial.mass_kg)
    )
    material = db.get(ProjectMaterial, body.material_id)
    if material is None or material.project.owner_id != user.id:
        raise HTTPException(404, "Ce matériau n’existe pas.")
    project = material.project
    if project.status != ProjectStatus.EN_DEMOLITION:
        raise HTTPException(
            409, "Passez d’abord le chantier « en démolition » pour publier ses déchets."
        )
    remaining = material.remaining_kg
    if body.quantity_kg > remaining:
        tonnes = f"{remaining / 1000:.3f}".rstrip("0").rstrip(".").replace(".", ",")
        raise HTTPException(409, f"Il reste {tonnes} t à publier pour ce matériau.")
    return publish(
        db,
        user,
        Lot(
            kind=LotKind.DECHET,
            project=project,
            material=material,
            material_code=material.code,
            material_label=material.label,
            ewc_code=material.ewc_code,
            origin=project.name,
            wilaya=project.wilaya,
            **body.model_dump(exclude={"material_id"}),
        ),
    )


@router.post("/projects/{project_id}/surplus", status_code=201)
def publish_surplus(body: SurplusIn, project: OwnProject, user: Constructeur, db: Db) -> LotOut:
    """Matériau acheté mais non utilisé. Ce n'est pas un déchet : pas de code déchet."""
    return publish(
        db,
        user,
        Lot(
            kind=LotKind.SURPLUS,
            project=project,
            material_label=MATERIALS[body.material_code][0],
            origin=project.name,
            wilaya=project.wilaya,
            **body.model_dump(),
        ),
    )


@router.post("/lots/recycled", status_code=201)
def publish_recycled(body: RecycledIn, user: Factory, db: Db) -> LotOut:
    """Matériau recyclé par une factory, vendu à prix fixe."""
    return publish(
        db,
        user,
        Lot(
            kind=LotKind.RECYCLE,
            material_label=MATERIALS[body.material_code][0],
            origin=f"Factory {user.username}",
            **body.model_dump(),
        ),
    )


@router.patch("/lots/{lot_id}")
def change_price(body: PriceIn, lot: OwnLot, user: Seller, db: Db) -> LotOut:
    move_lot(db, lot.id, LotStatus.PUBLIE, LotStatus.PUBLIE)
    lot.price_da = body.price_da
    record(db, lot, user, Action.PRIX, price_da=body.price_da)
    db.commit()
    return LotOut.of(lot, user)


@router.delete("/lots/{lot_id}", status_code=204)
def withdraw_lot(lot: OwnLot, user: Seller, db: Db) -> None:
    """Retire un lot de la vente. Il reste dans l'historique de l'administrateur."""
    if lot.status != LotStatus.PUBLIE:
        raise HTTPException(409, "Ce lot est déjà demandé. Il ne peut plus être retiré.")
    move_lot(db, lot.id, LotStatus.PUBLIE, LotStatus.RETIRE)
    record(db, lot, user, Action.RETRAIT)
    db.commit()


@router.post("/lots/{lot_id}/weighing", status_code=201)
def weigh_lot(lot_id: int, body: WeighingIn, user: Factory, db: Db) -> LotOut:
    lot = db.get(Lot, lot_id)
    if lot is None or lot.sale is None or lot.sale.user_id != user.id:
        raise HTTPException(404, "Ce lot ne vous est pas confié.")
    move_lot(db, lot_id, LotStatus.ARRIVE, LotStatus.LIVRE)
    lot.weighing = Weighing(weight_kg=body.weight_kg)
    record(db, lot, user, Action.PESEE, weight_kg=body.weight_kg)
    db.commit()
    return LotOut.of(lot, user)
