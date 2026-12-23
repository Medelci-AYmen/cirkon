"""Négociations : achat d'un lot, puis transport de ce lot."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session, contains_eager, joinedload, selectinload

from app.lot_routes import BUYS, Requester, move_lot, record
from app.models import Action, Lot, LotKind, LotRequest, LotStatus, RequestStatus, Role, User
from app.schemas import RequestAnswer, RequestIn, RequestOut
from app.security import Db

router = APIRouter(tags=["Négociations"])

# Étapes du lot : (ouvert aux demandes, en négociation, accord trouvé).
SALE = (LotStatus.PUBLIE, LotStatus.DEMANDE, LotStatus.VENDU)
TRANSPORT = (LotStatus.VENDU, LotStatus.COLLECTE_DEMANDEE, LotStatus.COLLECTE_ACCEPTEE)

REQUESTS = (
    select(LotRequest)
    .join(LotRequest.lot)
    .options(
        joinedload(LotRequest.user),
        contains_eager(LotRequest.lot).options(
            joinedload(Lot.seller),
            selectinload(Lot.requests).joinedload(LotRequest.user),
            selectinload(Lot.trips),
            selectinload(Lot.weighing),
        ),
    )
    .order_by(LotRequest.id.desc())
)

CLOSING = {
    RequestStatus.ACCEPTEE: Action.ACCORD,
    RequestStatus.REFUSEE: Action.REFUS,
    RequestStatus.ANNULEE: Action.ANNULATION,
}


def close_request(db: Session, request: LotRequest, user: User, status: RequestStatus) -> None:
    """Termine une négociation et place le lot à l'étape qui convient."""
    opened, waiting, agreed = TRANSPORT if request.is_transport else SALE
    move_lot(
        db, request.lot_id, waiting, agreed if status == RequestStatus.ACCEPTEE else opened
    )
    request.status = status
    price = request.price_da if status == RequestStatus.ACCEPTEE else None
    record(db, request.lot, user, CLOSING[status], request_id=request.id, price_da=price)


def lock_pending(db: Session, request: LotRequest) -> None:
    """Verrouille la négociation, puis relit sa dernière proposition."""
    pending = db.execute(
        update(LotRequest)
        .where(LotRequest.id == request.id, LotRequest.status == RequestStatus.EN_ATTENTE)
        .values(status=RequestStatus.EN_ATTENTE)
    )
    if pending.rowcount == 0:
        raise HTTPException(409, "Cette négociation est déjà terminée.")
    db.refresh(request)


@router.post("/lots/{lot_id}/requests", status_code=201)
def request_lot(lot_id: int, body: RequestIn, user: Requester, db: Db) -> RequestOut:
    """Achat ou transport. Un achat au prix affiché est conclu tout de suite."""
    lot = db.get(Lot, lot_id)
    transport = user.role == Role.COLLECTEUR
    if lot is None or (
        not transport and (lot.kind not in BUYS[user.role] or lot.seller_id == user.id)
    ):
        raise HTTPException(404, "Ce lot n’existe pas.")
    if not transport and body.destination is None:
        raise HTTPException(422, "Choisissez la wilaya de livraison.")
    opened, waiting, _ = TRANSPORT if transport else SALE
    move_lot(db, lot_id, opened, waiting)
    # Le lot est verrouillé : le prix relu ici ne peut plus changer.
    db.refresh(lot)
    at_listed_price = not transport and body.price_da == lot.price_da
    if lot.kind == LotKind.RECYCLE and not transport and not at_listed_price:
        raise HTTPException(409, "Le prix de ce lot est fixe. Actualisez la page.")
    request = LotRequest(
        lot=lot,
        user=user,
        price_da=body.price_da,
        destination=None if transport else body.destination,
    )
    db.add(request)
    db.flush()
    record(db, lot, user, Action.PROPOSITION, request_id=request.id, price_da=body.price_da)
    if at_listed_price:
        db.flush()
        close_request(db, request, user, RequestStatus.ACCEPTEE)
    db.commit()
    return RequestOut.of(request, user)


@router.get("/requests")
def list_requests(user: Requester, db: Db) -> list[RequestOut]:
    """Demandes envoyées, et demandes reçues sur les lots que je vends."""
    mine = or_(LotRequest.user_id == user.id, Lot.seller_id == user.id)
    return [RequestOut.of(request, user) for request in db.scalars(REQUESTS.where(mine))]


@router.patch("/requests/{request_id}")
def answer_request(
    request_id: int, body: RequestAnswer, user: Requester, db: Db
) -> RequestOut:
    """Accepter le dernier prix, le refuser (vendeur), ou en proposer un autre."""
    request = db.get(LotRequest, request_id)
    if request is None or user.id not in (request.user_id, request.lot.seller_id):
        raise HTTPException(404, "Cette demande n’existe pas.")
    is_seller = user.id == request.lot.seller_id
    lock_pending(db, request)
    if body.status == RequestStatus.REFUSEE:
        if not is_seller:
            raise HTTPException(403, "Annulez plutôt votre demande.")
    else:
        if request.from_seller == is_seller:
            raise HTTPException(409, "C’est à l’autre personne de répondre.")
        if body.status == RequestStatus.ACCEPTEE and body.price_da != request.price_da:
            raise HTTPException(409, "Le prix a changé. Actualisez la page.")
    if body.status == RequestStatus.EN_ATTENTE:
        request.price_da = body.price_da
        request.from_seller = is_seller
        record(
            db, request.lot, user, Action.PROPOSITION,
            request_id=request.id, price_da=body.price_da,
        )
    else:
        close_request(db, request, user, body.status)
    db.commit()
    return RequestOut.of(request, user)


@router.delete("/requests/{request_id}", status_code=204)
def cancel_request(request_id: int, user: Requester, db: Db) -> None:
    request = db.get(LotRequest, request_id)
    if request is None or request.user_id != user.id:
        raise HTTPException(404, "Cette demande n’existe pas.")
    lock_pending(db, request)
    close_request(db, request, user, RequestStatus.ANNULEE)
    db.commit()
