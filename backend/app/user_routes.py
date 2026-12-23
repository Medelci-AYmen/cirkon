"""Gestion des comptes, réservée à l'administrateur."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select

from app.models import LoginSession, Role, User
from app.schemas import UserOut, UserUpdate
from app.security import Db, require_role

router = APIRouter(prefix="/users", tags=["Utilisateurs"])
Admin = Annotated[User, Depends(require_role(Role.ADMIN))]


@router.get("")
def list_users(_: Admin, db: Db) -> list[UserOut]:
    return [UserOut.model_validate(user) for user in db.scalars(select(User).order_by(User.id))]


@router.patch("/{user_id}")
def update_user(user_id: int, body: UserUpdate, admin: Admin, db: Db) -> UserOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Ce compte n’existe pas.")
    if user.id == admin.id and not body.is_active:
        raise HTTPException(400, "Vous ne pouvez pas désactiver votre propre compte.")
    user.is_active = body.is_active
    if not body.is_active:
        db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.commit()
    return UserOut.model_validate(user)
