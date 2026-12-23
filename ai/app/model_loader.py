"""Lazy loading for the complete fitted preprocessing + estimator pipeline."""

from functools import lru_cache
from pathlib import Path
import joblib

from app.waste_factors import FACTOR_MODEL_PATH, FactorModel

MODEL_PATH = Path(__file__).resolve().parents[1] / "artifacts" / "best_model.joblib"
FINAL_MODEL_PATH = Path(__file__).resolve().parents[1] / "artifacts" / "final_model.pkl"


@lru_cache(maxsize=1)
def load_model():
    """Modèle à facteurs; les anciens artefacts scikit-learn ne servent que de repli."""
    if FACTOR_MODEL_PATH.is_file():
        return FactorModel.load()
    path = FINAL_MODEL_PATH if FINAL_MODEL_PATH.is_file() else MODEL_PATH
    if not path.is_file():
        raise FileNotFoundError(f"Modèle absent: {path}")
    return joblib.load(path)


def load_metadata() -> dict:
    if FACTOR_MODEL_PATH.is_file():
        return FactorModel.load().metadata
    metadata_path = FINAL_MODEL_PATH.parent / "model_metadata.json"
    if not metadata_path.is_file():
        return {}
    import json
    return json.loads(metadata_path.read_text(encoding="utf-8"))
