"""Dépôt d'un fichier IFC et liste des matériaux."""

import json
import os
import shutil
import tempfile
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.ifc_extraction import InvalidIfcError
from app.ifc_prediction import predict_ifc
from app.materials import BY_CODE, IGNORED, MATERIALS

MAX_IFC_BYTES = 100 * 1024 * 1024
BuildingType = Literal["RC_BRICK", "RC_BLOCK", "MASONRY_BRICK", "BLOCK_BLOCK", "WOOD_BRICK", "WOOD_BLOCK"]

router = APIRouter()


@router.get("/materials")
def materials():
    return {"materials": [{"code": item.code, "label": item.label, "density_kg_m3": item.density_kg_m3}
                          for item in MATERIALS]}


def _parse_overrides(raw: str | None) -> dict[str, str]:
    if not raw:
        return {}
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=422, detail="material_overrides n’est pas un JSON valide") from exc
    allowed = {*BY_CODE, IGNORED}
    if not isinstance(value, dict) or any(code not in allowed for code in map(str, value.values())):
        raise HTTPException(status_code=422, detail="material_overrides contient un matériau inconnu")
    return value


# Fonction synchrone : FastAPI l'exécute dans un thread, l'API reste disponible.
@router.post("/predict/ifc")
def predict_ifc_file(
    file: Annotated[UploadFile, File()],
    material_overrides: Annotated[str | None, Form()] = None,
    gross_floor_area_m2: Annotated[float | None, Form(gt=0, le=1_000_000, allow_inf_nan=False)] = None,
    building_type: Annotated[BuildingType | None, Form()] = None,
):
    if not (file.filename or "").lower().endswith(".ifc"):
        raise HTTPException(status_code=400, detail="Format accepté : .ifc")
    if (file.size or 0) > MAX_IFC_BYTES:
        raise HTTPException(status_code=413, detail="Fichier trop volumineux (100 Mo maximum)")
    overrides = _parse_overrides(material_overrides)
    if b"ISO-10303-21" not in file.file.read(1024):
        raise HTTPException(status_code=400, detail="Ce fichier n’est pas un IFC valide")
    file.file.seek(0)
    handle, path = tempfile.mkstemp(suffix=".ifc")
    try:
        with os.fdopen(handle, "wb") as target:
            shutil.copyfileobj(file.file, target)
        return predict_ifc(path, overrides, gross_floor_area_m2, building_type)
    except InvalidIfcError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        os.unlink(path)
