import pytest
from argon2 import PasswordHasher
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import main, security, seed
from app.database import Base, get_db


@pytest.fixture
def factory(monkeypatch):
    """Base en mémoire : la vraie base n'est jamais touchée."""
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    sessions = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(main, "engine", engine)
    # Un hachage léger suffit aux tests, le réglage réel est volontairement lent.
    light = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1)
    monkeypatch.setattr(security, "hasher", light)
    monkeypatch.setattr(seed, "hasher", light)
    monkeypatch.setattr(main, "SessionLocal", sessions)

    def override():
        with sessions() as db:
            yield db

    main.app.dependency_overrides[get_db] = override
    yield sessions
    main.app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


@pytest.fixture
def client(factory):
    with TestClient(main.app) as client:
        yield client
