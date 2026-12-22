"""Prediction-only HTTP endpoints."""

import io
import json
import math
import numpy as np
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from app.config import FEATURES, NUMERIC_FEATURES, TARGET, UNIT
from app.model_loader import load_metadata, load_model
from app.prediction import aggregate_predictions, predict_elements
from app.schemas import BIMElement, BatchRequest

router = APIRouter()


def _json_safe(value):
    if isinstance(value, dict):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_json_safe(item) for item in value]
    if isinstance(value, (float, np.floating)) and not math.isfinite(float(value)):
        return None
    if isinstance(value, np.integer):
        return int(value)
    return value


@router.get("/health")
def health():
    try:
        load_model()
        return {"status": "ok", "model_loaded": True}
    except (FileNotFoundError, OSError, ValueError) as exc:
        return {"status": "model_unavailable", "model_loaded": False, "detail": str(exc)}


@router.get("/model/info")
def model_info():
    metadata_path = Path(__file__).resolve().parents[1] / "artifacts" / "model_metadata.json"
    artifacts = Path(__file__).resolve().parents[1] / "artifacts"
    metrics_path = artifacts / "final_metrics.json"
    if not metrics_path.exists():
        metrics_path = artifacts / "metrics.json"
    metadata = json.loads(metadata_path.read_text(encoding="utf-8")) if metadata_path.exists() else {}
    metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.exists() else {}
    return {
        "name": metadata.get("model_name", "ZERO WASTE experimental waste prediction model"),
        "algorithm": metadata.get("algorithm", "not trained"),
        "model_version": metadata.get("model_version", "unknown"),
        "selected_candidate": metadata.get("selected_candidate"),
        "parameters": metadata.get("parameters", {}),
        "input_features": FEATURES,
        "model_features": metadata.get("features", FEATURES),
        "required_input_features": ["BIM_EstimatedMass_t"],
        "optional_input_features": [feature for feature in FEATURES if feature != "BIM_EstimatedMass_t"],
        "target": TARGET,
        "unit": UNIT,
        "metrics": _json_safe(metrics),
        "warning": metadata.get("scientific_warning", "Prototype trained on synthetic targets from one building; not validated against measured waste or other buildings."),
    }


@router.get("/model/feature-importance")
def model_feature_importance():
    path = Path(__file__).resolve().parents[1] / "artifacts" / "feature_importance.csv"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Importances disponibles après l’audit du modèle")
    frame = pd.read_csv(path)
    return {"feature_importance": frame.to_dict(orient="records")}


@router.post("/predict")
def predict_one(element: BIMElement):
    try:
        prediction = predict_elements(load_model(), [element.model_dump()])[0]
        metadata = load_metadata()
        mass = element.BIM_EstimatedMass_t
        low = metadata.get("training_mass_min_t")
        high = metadata.get("training_mass_max_t")
        outside = (low is not None and mass < low) or (high is not None and mass > high)
        return {
            "predicted_waste_mass_t": prediction,
            "unit": UNIT,
            "model_name": metadata.get("model_name", "ZERO WASTE AI model"),
            "model_version": metadata.get("model_version", "unknown"),
            "warning": metadata.get("scientific_warning", "Prototype trained on synthetic target data; not validated against measured waste."),
            "extrapolation_warning": "BIM mass outside training range; prediction is extrapolative." if outside else None,
        }
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Modèle non entraîné ou artefact absent") from exc


@router.post("/predict/batch")
def predict_batch(request: BatchRequest):
    try:
        elements = [element.model_dump() for element in request.elements]
        return aggregate_predictions(elements, predict_elements(load_model(), elements))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Modèle non entraîné ou artefact absent") from exc


@router.post("/predict/file")
async def predict_file(file: UploadFile = File(...), output_format: str = "csv"):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".csv", ".xlsx", ".xls"}:
        raise HTTPException(status_code=400, detail="Format accepté: CSV ou Excel")
    if output_format.lower() not in {"csv", "xlsx"}:
        raise HTTPException(status_code=400, detail="output_format doit être csv ou xlsx")
    raw = await file.read()
    try:
        frame = pd.read_csv(io.BytesIO(raw)) if suffix == ".csv" else pd.read_excel(io.BytesIO(raw))
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Fichier illisible ou invalide") from exc
    missing = [name for name in FEATURES if name not in frame.columns]
    if missing:
        raise HTTPException(status_code=422, detail={"missing_columns": missing})
    if frame.empty:
        raise HTTPException(status_code=422, detail="Le fichier ne contient aucun élément")
    for column in NUMERIC_FEATURES:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
        if frame[column].isna().any() or not np.isfinite(frame[column].to_numpy(dtype=float)).all():
            raise HTTPException(status_code=422, detail=f"Valeur numérique invalide ou manquante: {column}")
        if (frame[column] < 0).any():
            raise HTTPException(status_code=422, detail=f"Valeur négative interdite: {column}")
        if column == "IsRecyclable" and (frame[column] > 1).any():
            raise HTTPException(status_code=422, detail=f"Valeur hors intervalle [0, 1]: {column}")
    try:
        frame["Predicted_DemolitionWasteMass_t"] = predict_elements(load_model(), frame[FEATURES].to_dict("records"))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Modèle non entraîné ou artefact absent") from exc
    output = io.BytesIO()
    if output_format.lower() == "xlsx":
        frame.to_excel(output, index=False)
        media_type, filename = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "zero_waste_predictions.xlsx"
    else:
        output.write(frame.to_csv(index=False).encode("utf-8-sig"))
        media_type, filename = "text/csv; charset=utf-8", "zero_waste_predictions.csv"
    output.seek(0)
    return StreamingResponse(output, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})
