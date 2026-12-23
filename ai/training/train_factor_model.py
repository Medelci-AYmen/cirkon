"""Calcule les facteurs par matériau sur train.csv et les vérifie sur validation.csv.

Le jeu de test, déjà consulté dans les notebooks, n'est pas relu ici.
Usage (depuis ai/) : python -m training.train_factor_model
"""

import json
from pathlib import Path

import pandas as pd

from app.config import TARGET
from app.modeling import regression_metrics
from app.waste_factors import FACTOR_MODEL_PATH, MIN_ROWS, FactorModel

DATA = Path(__file__).resolve().parents[1] / "data"
MASS = "BIM_EstimatedMass_t"


def build(train: pd.DataFrame) -> dict:
    ratio = (train[TARGET] / train[MASS]).groupby(train["WasteFraction"]).agg(["mean", "size"])
    ratio = ratio[ratio["size"] >= MIN_ROWS]
    return {
        "metadata": {
            "model_name": "ZERO WASTE material factor model",
            "model_version": "2.0.0",
            "algorithm": "MaterialMeanFactor",
            "selected_candidate": "Facteur moyen par matériau",
            "parameters": {"min_rows": MIN_ROWS},
            "features": [MASS, "WasteFraction"],
            "training_rows": len(train),
            "training_mass_min_t": float(train[MASS].min()),
            "training_mass_max_t": float(train[MASS].max()),
            "scientific_warning": (
                "Prototype : facteurs issus d’une cible synthétique d’un seul bâtiment BIM; "
                "aucune validation sur des déchets pesés ni sur d’autres bâtiments."
            ),
        },
        "factors": {name: {"factor": float(row["mean"]), "rows": int(row["size"])}
                    for name, row in ratio.iterrows()},
    }


def main() -> None:
    payload = build(pd.read_csv(DATA / "train.csv", encoding="utf-8-sig"))
    validation = pd.read_csv(DATA / "validation.csv", encoding="utf-8-sig")
    predictions = FactorModel(payload).predict(validation)
    payload["metadata"]["validation_metrics"] = {
        **regression_metrics(validation[TARGET], predictions),
        "rows": len(validation),
        "zero_predictions": int((predictions == 0).sum()),
    }
    FACTOR_MODEL_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
