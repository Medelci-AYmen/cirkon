"""Mots de passe, sessions et contrôle des rôles."""

import hashlib
import secrets
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import LoginSession, Role, User, now

SESSION_SECONDS = 12 * 60 * 60

hasher = PasswordHasher()
bearer = HTTPBearer(auto_error=False)
Db = Annotated[Session, Depends(get_db)]


def password_matches(password_hash: str, password: str) -> bool:
    try:
        return hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def open_session(db: Session, user: User) -> str:
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now()))
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            token_hash=hash_token(token),
            user_id=user.id,
            expires_at=now() + SESSION_SECONDS,
        )
    )
    db.commit()
    return token


def current_session(
    db: Db,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> LoginSession:
    session = (
        db.get(LoginSession, hash_token(credentials.credentials)) if credentials else None
    )
    if session is None or session.expires_at <= now() or not session.user.is_active:
        raise HTTPException(401, "Connectez-vous pour continuer.")
    return session


CurrentSession = Annotated[LoginSession, Depends(current_session)]


def current_user(session: CurrentSession) -> User:
    return session.user


CurrentUser = Annotated[User, Depends(current_user)]


def require_role(*roles: Role):
    """Dépendance qui réserve une route à certains rôles."""

    def check(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(403, "Votre compte n’a pas accès à cette action.")
        return user

    return check
