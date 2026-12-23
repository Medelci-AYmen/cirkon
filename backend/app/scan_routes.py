"""Scan des QR codes par le collecteur : départ chez le vendeur, arrivée chez l'acheteur."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.lot_routes import Collecteur, move_lot, record
from app.models import Action, Lot, LotStatus, Role, Trip, Truck, User, new_code, now
from app.schemas import LoadIn, LotOut, ScanOut
from app.security import Db
from app.truck_routes import truck_out

router = APIRouter(prefix="/scan", tags=["QR codes"])

UNKNOWN = "Ce code n’est pas valable pour vos missions. Demandez le QR code affiché maintenant."


def assigned(lot: Lot, user: User) -> bool:
    return lot.transport is not None and lot.transport.user_id == user.id


def find_load(db: Session, code: str, user: User) -> Lot | None:
    lot = db.scalar(select(Lot).where(Lot.load_code == code.upper()))
    if lot is None or not assigned(lot, user) or lot.fully_loaded:
        return None
    return lot if lot.status in (LotStatus.COLLECTE_ACCEPTEE, LotStatus.EN_TRANSPORT) else None


def find_delivery(db: Session, code: str, user: User) -> Trip | None:
    trip = db.scalar(
        select(Trip).where(Trip.delivery_code == code.upper(), Trip.delivered_at.is_(None))
    )
    return trip if trip is not None and assigned(trip.lot, user) else None


@router.get("/{code}")
def read_code(code: str, user: Collecteur, db: Db) -> ScanOut:
    """Dit ce que le code permet de valider, sans rien changer."""
    if lot := find_load(db, code, user):
        return ScanOut(step="chargement", lot=LotOut.of(lot, user))
    if trip := find_delivery(db, code, user):
        return ScanOut(
            step="livraison",
            lot=LotOut.of(trip.lot, user),
            truck_name=trip.truck_name,
            load_kg=trip.load_kg,
        )
    raise HTTPException(404, UNKNOWN)


@router.post("/{code}/load")
def confirm_load(code: str, body: LoadIn, user: Collecteur, db: Db) -> LotOut:
    lot = find_load(db, code, user)
    if lot is None:
        raise HTTPException(404, UNKNOWN)
    # Le code change ici : le même scan ne peut pas compter deux fois.
    used = db.execute(
        update(Lot)
        .where(Lot.id == lot.id, Lot.load_code == code.upper())
        .values(load_code=new_code())
    )
    if used.rowcount == 0:
        raise HTTPException(404, UNKNOWN)
    truck = db.get(Truck, body.truck_id)
    if truck is None or truck.owner_id != user.id:
        raise HTTPException(404, "Ce camion n’existe pas.")
    free_kg = truck_out(db, truck).free_kg
    if body.load_kg > free_kg:
        raise HTTPException(
            409,
            "Ce camion est encore chargé. Livrez son trajet en cours ou choisissez-en un autre."
            if free_kg < truck.capacity_kg
            else "Ce poids dépasse la capacité du camion.",
        )
    db.refresh(lot)
    move_lot(db, lot.id, lot.status, LotStatus.EN_TRANSPORT)
    lot.trips.append(
        Trip(
            truck_id=truck.id,
            truck_name=truck.name,
            load_kg=body.load_kg,
            is_last=body.is_last,
            loaded_at=now(),
        )
    )
    record(db, lot, user, Action.CHARGEMENT, weight_kg=body.load_kg, detail=truck.name)
    db.commit()
    return LotOut.of(lot, user)


@router.post("/{code}/delivery")
def confirm_delivery(code: str, user: Collecteur, db: Db) -> LotOut:
    trip = find_delivery(db, code, user)
    if trip is None:
        raise HTTPException(404, UNKNOWN)
    delivered = db.execute(
        update(Trip)
        .where(Trip.id == trip.id, Trip.delivered_at.is_(None))
        .values(delivered_at=now())
    )
    if delivered.rowcount == 0:
        raise HTTPException(404, UNKNOWN)
    lot = trip.lot
    db.expire(lot, ["trips"])
    record(db, lot, user, Action.LIVRAISON, weight_kg=trip.load_kg, detail=trip.truck_name)
    if lot.fully_loaded and all(trip.delivered_at for trip in lot.trips):
        # Une factory pèse le lot. Un constructeur n'a pas de pont-bascule.
        weighs = lot.sale.user.role == Role.FACTORY
        move_lot(
            db, lot.id, LotStatus.EN_TRANSPORT, LotStatus.ARRIVE if weighs else LotStatus.LIVRE
        )
    db.commit()
    return LotOut.of(lot, user)
