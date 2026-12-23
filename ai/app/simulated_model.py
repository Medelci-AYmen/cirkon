"""Comparaison pédagogique : modèle ML entraîné sur des bâtiments SIMULÉS.

Ses résultats ne servent jamais au calcul principal.
"""

import json
from functools import lru_cache
from pathlib import Path

import joblib
import pandas as pd

ARTIFACTS = Path(__file__).resolve().parents[1] / "artifacts"
MODEL_PATH = ARTIFACTS / "SIMULATED_building_model.joblib"
REPORT_PATH = ARTIFACTS / "SIMULATED_building_model.json"

FEATURES = ["structure", "wall_material", "usage", "gross_floor_area_m2"]
MATERIALS = ["concrete", "block", "brick", "mortar", "roofing_tile", "timber", "plastics",
             "metals", "glass_ceramic", "slate", "household_waste", "soil"]
# Couples structure / murs présents dans l'étude : le modèle ne répond pas en dehors.
BUILDING_TYPES = {
    "RC_BRICK": ("reinforced_concrete", "brick"),
    "RC_BLOCK": ("reinforced_concrete", "block"),
    "MASONRY_BRICK": ("masonry", "brick"),
    "BLOCK_BLOCK": ("block", "block"),
    "WOOD_BRICK": ("wood", "brick"),
    "WOOD_BLOCK": ("wood", "block"),
}
# Extrêmes des totaux par type, tableau 3 de Cha et al. 2017 (kg/m²).
STUDY_RANGE_KG_M2 = (739.4, 1842.9)


@lru_cache(maxsize=1)
def _load():
    return joblib.load(MODEL_PATH), json.loads(REPORT_PATH.read_text(encoding="utf-8"))


def predict(building_type: str, gross_floor_area_m2: float) -> dict:
    model, report = _load()
    structure, wall = BUILDING_TYPES[building_type]
    row = pd.DataFrame([[structure, wall, "residential", gross_floor_area_m2]], columns=FEATURES)
    rates = [max(0.0, float(value)) for value in model.predict(row)[0]]
    low, high = report["gfa_range_m2"]
    return {
        "simulated": True,
        "model": {"name": report["model_name"], "version": report["model_version"]},
        "building_type": building_type,
        "total_t": sum(rates) * gross_floor_area_m2 / 1000,
        "rate_kg_m2": sum(rates),
        "by_material_t": {name: rate * gross_floor_area_m2 / 1000 for name, rate in zip(MATERIALS, rates)},
        "outside_training_area": not low <= gross_floor_area_m2 <= high,
        "training_area_range_m2": [low, high],
        "warning": "Modèle entraîné sur des bâtiments simulés à partir de moyennes coréennes. "
                   "Comparaison de démonstration, pas une preuve de précision.",
    }
