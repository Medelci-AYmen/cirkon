"""Modèle v2 : masse de déchets = masse BIM x facteur du matériau."""

import json
from pathlib import Path

import numpy as np

FACTOR_MODEL_PATH = Path(__file__).resolve().parents[1] / "artifacts" / "factor_model.json"
MIN_ROWS = 30
DEFAULT_FACTOR = 1.0
DEFAULT_SOURCE = "Hypothèse de Cha et al. 2017 : 100 % du matériau devient un déchet"
LEARNED_SOURCE = "Moyenne sur train.csv (cible synthétique, un seul bâtiment)"


class FactorModel:
    """Même interface predict(DataFrame) que l'ancien pipeline scikit-learn."""

    def __init__(self, payload: dict):
        self.metadata = payload["metadata"]
        self.factors = {name: item["factor"] for name, item in payload["factors"].items()}

    @classmethod
    def load(cls, path: Path = FACTOR_MODEL_PATH) -> "FactorModel":
        return cls(json.loads(path.read_text(encoding="utf-8")))

    def factor_for(self, fraction: str | None) -> tuple[float, str]:
        if fraction in self.factors:
            return self.factors[fraction], LEARNED_SOURCE
        return DEFAULT_FACTOR, DEFAULT_SOURCE

    def predict(self, frame):
        factors = [self.factor_for(name)[0] for name in frame["WasteFraction"]]
        return np.asarray(frame["BIM_EstimatedMass_t"], dtype=float) * np.asarray(factors)
