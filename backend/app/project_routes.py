"""Chantiers du constructeur connecté. Ceux des autres sont invisibles."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models import (
    LotKind,
    LotStatus,
    Project,
    ProjectMaterial,
    ProjectStatus,
    Role,
    User,
)
from app.schemas import ProjectIn, ProjectOut, ProjectUpdate
from app.security import Db, require_role

router = APIRouter(prefix="/projects", tags=["Chantiers"])
Constructeur = Annotated[User, Depends(require_role(Role.CONSTRUCTEUR))]


def own_project(project_id: int, user: Constructeur, db: Db) -> Project:
    project = db.get(Project, project_id)
    if project is None or project.owner_id != user.id:
        raise HTTPException(404, "Ce chantier n’existe pas.")
    return project


OwnProject = Annotated[Project, Depends(own_project)]


@router.post("", status_code=201)
def create_project(body: ProjectIn, user: Constructeur, db: Db) -> ProjectOut:
    project = Project(
        owner_id=user.id,
        materials=[ProjectMaterial(**material.model_dump()) for material in body.materials],
        **body.model_dump(exclude={"materials"}),
    )
    db.add(project)
    db.commit()
    db.refresh(project)  # Relit les matériaux du plus lourd au plus léger.
    return ProjectOut.model_validate(project)


@router.get("")
def list_projects(user: Constructeur, db: Db) -> list[ProjectOut]:
    projects = db.scalars(
        select(Project)
        .where(Project.owner_id == user.id)
        .order_by(Project.id.desc())
        .options(selectinload(Project.materials).selectinload(ProjectMaterial.lots))
    )
    return [ProjectOut.model_validate(project) for project in projects]


@router.get("/{project_id}")
def get_project(project: OwnProject) -> ProjectOut:
    return ProjectOut.model_validate(project)


@router.patch("/{project_id}")
def change_status(body: ProjectUpdate, project: OwnProject, db: Db) -> ProjectOut:
    project.status = body.status
    db.flush()  # Verrouille la base avant de vérifier les lots.
    if body.status == ProjectStatus.AVANT_CONSTRUCTION and any(
        lot.kind == LotKind.DECHET and lot.status != LotStatus.RETIRE for lot in project.lots
    ):
        raise HTTPException(409, "Ce chantier a déjà des déchets publiés : il reste en démolition.")
    db.commit()
    return ProjectOut.model_validate(project)


@router.delete("/{project_id}", status_code=204)
def delete_project(project: OwnProject, db: Db) -> None:
    if any(lot.status != LotStatus.RETIRE for lot in project.lots):
        raise HTTPException(409, "Retirez d’abord les lots publiés de ce chantier.")
    # Les lots retirés gardent leur historique, sans lien vers le chantier supprimé.
    for lot in project.lots:
        lot.project_id = lot.material_id = None
    db.flush()
    db.expire_all()
    db.delete(project)
    db.commit()
