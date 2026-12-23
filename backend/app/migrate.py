"""Met à jour une base SQLite créée avant les prix et les QR codes (version 0.4.0).

`create_all` ajoute les tables manquantes mais ne modifie pas celles qui existent.
Tout se fait en une transaction : la base est entièrement convertie, ou inchangée.
"""

import sqlite3
from pathlib import Path

from sqlalchemy import Connection, Engine, inspect
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Action, Lot, LotEvent, LotKind, LotStatus, Role, Trip

RENAMED = {"factory_confirmee": LotStatus.VENDU}
OLD_LOTS = """
    SELECT old.id, old.material_id, old.quantity_kg, old.note, old.status, old.created_at,
           m.code, m.label, m.ewc_code, p.id AS project_id, p.owner_id, p.name, p.wilaya
    FROM old_lots AS old
    JOIN project_materials AS m ON m.id = old.material_id
    JOIN projects AS p ON p.id = m.project_id
    ORDER BY old.id
"""


def migrate(engine: Engine) -> None:
    tables = inspect(engine)
    if not tables.has_table("lots"):
        return
    if any(column["name"] == "kind" for column in tables.get_columns("lots")):
        return
    save_copy(engine)
    with engine.connect() as connection:
        # Sans ce réglage, SQLite ferait suivre le renommage aux autres tables.
        connection.exec_driver_sql("PRAGMA legacy_alter_table = ON")
        connection.commit()
        try:
            connection.exec_driver_sql("BEGIN IMMEDIATE")
            convert(connection)
            connection.commit()
        except BaseException:
            connection.rollback()
            raise
        finally:
            connection.exec_driver_sql("PRAGMA legacy_alter_table = OFF")


def save_copy(engine: Engine) -> None:
    """Garde une copie de l'ancienne base à côté de la nouvelle."""
    if not engine.url.database or engine.url.database == ":memory:":
        return
    source = Path(engine.url.database)
    target = source.with_name(f"{source.stem}.avant-sprint5{source.suffix}")
    if target.exists():
        return
    origin, copy = sqlite3.connect(source), sqlite3.connect(target)
    try:
        origin.backup(copy)
    finally:
        origin.close()
        copy.close()


def convert(connection: Connection) -> None:
    sql = connection.exec_driver_sql
    sql("ALTER TABLE projects ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'en_demolition'")
    sql("ALTER TABLE lot_requests ADD COLUMN price_da INTEGER")
    sql("ALTER TABLE lot_requests ADD COLUMN from_seller BOOLEAN NOT NULL DEFAULT 0")
    sql("ALTER TABLE lot_requests ADD COLUMN destination VARCHAR(50)")
    sql("DROP INDEX ix_lots_material_id")
    sql("DROP INDEX ix_lots_status")
    sql("ALTER TABLE lots RENAME TO old_lots")
    Base.metadata.create_all(connection)

    db = Session(connection)
    for row in sql(OLD_LOTS).mappings().all():
        status = LotStatus(RENAMED.get(row["status"], row["status"]))
        db.add(
            Lot(
                id=row["id"],
                kind=LotKind.DECHET,
                seller_id=row["owner_id"],
                project_id=row["project_id"],
                material_id=row["material_id"],
                material_code=row["code"],
                material_label=row["label"],
                ewc_code=row["ewc_code"],
                origin=row["name"],
                wilaya=row["wilaya"],
                quantity_kg=row["quantity_kg"],
                note=row["note"],
                status=status,
                created_at=row["created_at"],
            )
        )
        if status == LotStatus.EN_TRANSPORT:
            db.add(
                Trip(
                    lot_id=row["id"],
                    truck_name="Camion non précisé",
                    load_kg=row["quantity_kg"],
                    is_last=True,
                )
            )
    db.flush()
    sql("DROP TABLE old_lots")
    db.add_all(known_events(connection))
    db.flush()


def known_events(connection: Connection) -> list[LotEvent]:
    """Les faits dont l'ancienne base connaît la date. Rien d'autre n'est reconstitué."""
    sql = connection.exec_driver_sql
    events = [
        LotEvent(lot_id=lot, user_id=user, action=Action.PUBLICATION, created_at=date)
        for lot, user, date in sql("SELECT id, seller_id, created_at FROM lots")
    ]
    events += [
        LotEvent(
            lot_id=lot,
            user_id=user,
            request_id=request,
            action=Action.PROPOSITION,
            created_at=date,
        )
        for request, lot, user, date in sql(
            "SELECT id, lot_id, user_id, created_at FROM lot_requests"
        )
    ]
    weighings = sql(
        "SELECT w.lot_id, r.user_id, w.weight_kg, w.created_at FROM weighings AS w "
        "JOIN lot_requests AS r ON r.lot_id = w.lot_id AND r.status = 'acceptee' "
        "JOIN users AS u ON u.id = r.user_id AND u.role = ?",
        (Role.FACTORY.value,),
    )
    events += [
        LotEvent(lot_id=lot, user_id=user, action=Action.PESEE, weight_kg=weight, created_at=date)
        for lot, user, weight, date in weighings
    ]
    return sorted(events, key=lambda event: event.created_at)
