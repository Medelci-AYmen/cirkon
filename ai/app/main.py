"""Minimal FastAPI application exposing only the AI prediction service."""

from fastapi import FastAPI

from app.ifc_routes import router as ifc_router
from app.routes import router

app = FastAPI(
    title="ZERO WASTE AI",
    description="Prototype expérimental de prédiction de masse de déchets de démolition à partir de caractéristiques BIM.",
    version="0.1.0",
)
app.include_router(router)
app.include_router(ifc_router)
