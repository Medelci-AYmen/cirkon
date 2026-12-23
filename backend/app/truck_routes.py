"""Camions du collecteur connecté."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.lot_routes import Collecteur
from app.models import Trip, Truck
from app.schemas import TruckIn, TruckOut
from app.security import Db

router = APIRouter(prefix="/trucks", tags=["Camions"])


def truck_out(db: Session, truck: Truck) -> TruckOut:
    on_board = db.scalar(
        select(func.coalesce(func.sum(Trip.load_kg), 0)).where(
            Trip.truck_id == truck.id, Trip.delivered_at.is_(None)
        )
    )
    return TruckOut(
        id=truck.id,
        name=truck.name,
        capacity_kg=truck.capacity_kg,
        free_kg=truck.capacity_kg - on_board,
    )


@router.get("")
def list_trucks(user: Collecteur, db: Db) -> list[TruckOut]:
    trucks = db.scalars(
        select(Truck).where(Truck.owner_id == user.id).order_by(Truck.capacity_kg.desc())
    )
    return [truck_out(db, truck) for truck in trucks]


@router.post("", status_code=201)
def add_truck(body: TruckIn, user: Collecteur, db: Db) -> TruckOut:
    truck = Truck(owner_id=user.id, **body.model_dump())
    db.add(truck)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Vous avez déjà un camion avec ce nom.") from None
    return truck_out(db, truck)


@router.delete("/{truck_id}", status_code=204)
def delete_truck(truck_id: int, user: Collecteur, db: Db) -> None:
    truck = db.get(Truck, truck_id)
    if truck is None or truck.owner_id != user.id:
        raise HTTPException(404, "Ce camion n’existe pas.")
    # Sa charge en cours sert à vérifier la capacité restante.
    if db.scalar(select(Trip.id).where(Trip.truck_id == truck_id, Trip.delivered_at.is_(None))):
        raise HTTPException(409, "Ce camion est en route. Livrez d’abord son trajet.")
    db.delete(truck)
    db.commit()
