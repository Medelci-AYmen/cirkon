"""Connexion à la base. SQLite par défaut, une autre base via DATABASE_URL."""

import os
from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

DEFAULT_PATH = Path(__file__).resolve().parents[1] / "zerowaste.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_PATH.as_posix()}")


class Base(DeclarativeBase):
    pass


engine = create_engine(
    DATABASE_URL,
    # FastAPI peut utiliser une même session depuis plusieurs threads.
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with SessionLocal() as db:
        yield db
