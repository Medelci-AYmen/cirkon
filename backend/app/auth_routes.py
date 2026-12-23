"""Connexion, déconnexion et compte connecté."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.models import User
from app.schemas import LoginRequest, LoginResponse, UserOut
from app.security import (
    SESSION_SECONDS,
    CurrentSession,
    CurrentUser,
    Db,
    open_session,
    password_matches,
)

router = APIRouter(prefix="/auth", tags=["Connexion"])


@router.post("/login")
def login(body: LoginRequest, db: Db) -> LoginResponse:
    username = body.username.strip().lower()
    user = db.scalar(select(User).where(User.username == username))
    if user is None or not password_matches(user.password_hash, body.password):
        raise HTTPException(401, "Nom d’utilisateur ou mot de passe incorrect.")
    if not user.is_active:
        raise HTTPException(403, "Ce compte est désactivé. Contactez l’administrateur.")
    return LoginResponse(
        token=open_session(db, user),
        expires_in=SESSION_SECONDS,
        user=UserOut.model_validate(user),
    )


@router.post("/logout", status_code=204)
def logout(session: CurrentSession, db: Db) -> None:
    db.delete(session)
    db.commit()


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
