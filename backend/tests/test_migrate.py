"""Passage d'une base 0.4.0 à la version avec prix et QR codes."""

import sqlite3

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import migrate as migration
from app.migrate import migrate
from app.models import Lot, LotStatus, Project

OLD = """
CREATE TABLE users (id INTEGER PRIMARY KEY, username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(200) NOT NULL, role VARCHAR(20) NOT NULL,
    is_active BOOLEAN NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE projects (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users (id),
    name VARCHAR(100) NOT NULL, wilaya VARCHAR(50) NOT NULL, file_name VARCHAR(255) NOT NULL,
    created_at INTEGER NOT NULL);
CREATE TABLE project_materials (id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects (id), code VARCHAR(40) NOT NULL,
    label VARCHAR(80) NOT NULL, ewc_code VARCHAR(20) NOT NULL, mass_kg INTEGER NOT NULL);
CREATE TABLE lots (id INTEGER PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES project_materials (id), quantity_kg INTEGER NOT NULL,
    note VARCHAR(300) NOT NULL, status VARCHAR(30) NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX ix_lots_material_id ON lots (material_id);
CREATE INDEX ix_lots_status ON lots (status);
CREATE TABLE lot_requests (id INTEGER PRIMARY KEY, lot_id INTEGER NOT NULL REFERENCES lots (id),
    user_id INTEGER NOT NULL REFERENCES users (id), status VARCHAR(20) NOT NULL,
    created_at INTEGER NOT NULL);
CREATE TABLE weighings (lot_id INTEGER PRIMARY KEY REFERENCES lots (id),
    weight_kg INTEGER NOT NULL, created_at INTEGER NOT NULL);
INSERT INTO users VALUES (1, 'c', 'x', 'constructeur', 1, 1), (2, 'f', 'x', 'factory', 1, 1),
    (3, 'k', 'x', 'collecteur', 1, 1);
INSERT INTO projects VALUES (1, 1, 'Villa', 'Alger', 'v.ifc', 5);
INSERT INTO project_materials VALUES (1, 1, 'WOOD', 'Bois', '17 02 01', 900);
INSERT INTO lots VALUES (1, 1, 100, '', 'publie', 10), (2, 1, 200, 'a', 'factory_confirmee', 11),
    (3, 1, 300, '', 'en_transport', 12), (7, 1, 50, '', 'livre', 13);
INSERT INTO lot_requests VALUES (1, 2, 2, 'acceptee', 20), (2, 3, 2, 'acceptee', 21),
    (3, 3, 3, 'acceptee', 22), (4, 7, 2, 'acceptee', 23), (5, 7, 3, 'acceptee', 24);
INSERT INTO weighings VALUES (7, 45, 30);
"""


@pytest.fixture
def old(tmp_path):
    path = tmp_path / "zw.db"
    db = sqlite3.connect(path)
    db.executescript(OLD)
    db.close()
    engine = create_engine(f"sqlite:///{path.as_posix()}")
    yield engine, tmp_path
    engine.dispose()


def test_old_database_is_converted_once(old):
    engine, folder = old
    migrate(engine)
    migrate(engine)
    with Session(engine) as db:
        lots = {lot.id: lot for lot in db.scalars(select(Lot))}
        assert {key: lot.status for key, lot in lots.items()} == {
            1: LotStatus.PUBLIE, 2: LotStatus.VENDU, 3: LotStatus.EN_TRANSPORT, 7: LotStatus.LIVRE,
        }
        assert db.scalars(select(Project.status)).all() == ["en_demolition"]
        assert (lots[2].origin, lots[2].wilaya, lots[2].note, lots[2].price_da) == ("Villa", "Alger", "a", None)
        assert lots[2].material.remaining_kg == 250
        assert [(trip.is_last, trip.loaded_at) for trip in lots[3].trips] == [(True, None)]
        assert (lots[7].sale.user.username, lots[7].transport.user.username) == ("f", "k")
        assert [(e.action, e.created_at) for e in lots[7].events] == [
            ("publication", 13), ("proposition", 23), ("proposition", 24), ("pesee", 30),
        ]
        assert db.connection().exec_driver_sql("PRAGMA foreign_key_check").all() == []
    copy = sqlite3.connect(folder / "zw.avant-sprint5.db")
    assert copy.execute("SELECT status FROM lots WHERE id = 2").fetchone() == ("factory_confirmee",)
    copy.close()


def test_a_failure_leaves_the_old_database_unchanged(old, monkeypatch):
    engine, _ = old

    def fail(_):
        raise RuntimeError

    monkeypatch.setattr(migration, "known_events", fail)
    with pytest.raises(RuntimeError):
        migrate(engine)
    monkeypatch.undo()
    with engine.connect() as connection:
        rows = connection.exec_driver_sql("SELECT id, status FROM lots").all()
        assert (2, "factory_confirmee") in rows
        tables = connection.exec_driver_sql("SELECT name FROM sqlite_master").scalars().all()
        assert "old_lots" not in tables and "trips" not in tables
    migrate(engine)
    with Session(engine) as db:
        assert len(db.scalars(select(Lot)).all()) == 4
