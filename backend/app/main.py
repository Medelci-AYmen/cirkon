"""API de la plateforme ZERO WASTE. Le service IA reste séparé, dans ai/."""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.auth_routes import router as auth_router
from app.database import Base, SessionLocal, engine
from app.lot_routes import router as lot_router
from app.migrate import migrate
from app.project_routes import router as project_router
from app.request_routes import router as request_router
from app.scan_routes import router as scan_router
from app.seed import (
    create_demo_accounts,
    create_demo_market,
    create_demo_projects,
    create_demo_requests,
    create_demo_trucks,
)
from app.stats_routes import router as stats_router
from app.truck_routes import router as truck_router
from app.user_routes import router as user_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    migrate(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        create_demo_accounts(db)
        create_demo_projects(db)
        create_demo_trucks(db)
        create_demo_requests(db)
        create_demo_market(db)
    yield


app = FastAPI(title="ZERO WASTE API", version="0.5.0", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(project_router)
app.include_router(lot_router)
app.include_router(request_router)
app.include_router(scan_router)
app.include_router(stats_router)
app.include_router(truck_router)


@app.get("/health", tags=["État"])
def health() -> dict[str, str]:
    return {"status": "ok"}
