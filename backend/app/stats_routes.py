"""Statistiques et export des pesées, réservés à l'administrateur."""

import csv
import io
from datetime import UTC, datetime

from fastapi import APIRouter, Response

from app.impact import FACTORS, avoided_kg
from app.lot_routes import LOTS, Admin
from app.models import Lot, LotKind, LotStatus
from app.schemas import KindStats, MaterialStats
from app.security import Db

router = APIRouter(tags=["Statistiques"])

# Le CO₂ et la comparaison avec l'IA ne concernent que les déchets : compter aussi
# les matériaux recyclés reviendrait à compter deux fois les mêmes tonnes.
WASTE = LOTS.where(Lot.kind == LotKind.DECHET, Lot.status != LotStatus.RETIRE)

COLUMNS = [
    "lot", "chantier", "wilaya", "fichier_ifc", "code_materiau", "materiau",
    "code_dechet", "poids_estime_chantier_kg", "poids_annonce_lot_kg",
    "poids_pese_kg", "date_pesee_utc",
]


@router.get("/stats")
def material_stats(_: Admin, db: Db) -> list[MaterialStats]:
    stats: dict[str, MaterialStats] = {}
    for lot in db.scalars(WASTE):
        factor = FACTORS.get(lot.material_code)
        row = stats.setdefault(
            lot.material_code,
            MaterialStats(
                code=lot.material_code,
                label=lot.material_label,
                factor_source=factor.exhibit if factor else None,
            ),
        )
        row.lots += 1
        row.announced_kg += lot.quantity_kg
        if lot.weighing:
            row.weighed_lots += 1
            row.weighed_announced_kg += lot.quantity_kg
            row.weighed_kg += lot.weighing.weight_kg
    for row in stats.values():
        row.avoided_kg = avoided_kg(row.code, row.weighed_kg)
        row.potential_avoided_kg = avoided_kg(row.code, row.announced_kg)
    return sorted(stats.values(), key=lambda row: row.announced_kg, reverse=True)


@router.get("/stats/kinds")
def kind_stats(_: Admin, db: Db) -> list[KindStats]:
    stats = {kind: KindStats(kind=kind) for kind in LotKind}
    for lot in db.scalars(LOTS.where(Lot.status != LotStatus.RETIRE)):
        row = stats[lot.kind]
        row.lots += 1
        if lot.sale:
            row.sold += 1
            row.sales_da += lot.sale.price_da or 0
        if lot.transport:
            row.transport_da += lot.transport.price_da or 0
        if lot.status == LotStatus.LIVRE:
            row.delivered += 1
            row.delivered_kg += (
                lot.weighing.weight_kg
                if lot.weighing
                else sum(trip.load_kg for trip in lot.trips)
            )
    return list(stats.values())


def safe_cell(value: str) -> str:
    """Empêche Excel d'exécuter comme formule un texte saisi par un utilisateur."""
    return f"'{value}" if value.lstrip().startswith(("=", "+", "-", "@")) else value


@router.get("/stats/weighings.csv")
def export_weighings(_: Admin, db: Db) -> Response:
    file = io.StringIO()
    writer = csv.writer(file, delimiter=";")
    writer.writerow(COLUMNS)
    for lot in db.scalars(WASTE):
        if lot.weighing is None:
            continue
        material, project = lot.material, lot.project
        writer.writerow([
            lot.id,
            safe_cell(project.name),
            safe_cell(project.wilaya),
            safe_cell(project.file_name),
            safe_cell(material.code),
            safe_cell(material.label),
            safe_cell(material.ewc_code),
            material.mass_kg,
            lot.quantity_kg,
            lot.weighing.weight_kg,
            datetime.fromtimestamp(lot.weighing.created_at, UTC).strftime("%Y-%m-%d %H:%M"),
        ])
    return Response(
        # Le BOM permet à Excel de lire correctement les accents.
        content=file.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="pesees_symbiose.csv"'},
    )
