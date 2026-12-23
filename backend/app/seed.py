"""Données de démonstration : des comptes, des chantiers et des lots.

Les noms, les quantités des lots et tous les prix sont inventés.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.materials import MATERIALS
from app.models import (
    Action,
    Lot,
    LotEvent,
    LotKind,
    LotRequest,
    LotStatus,
    Project,
    ProjectMaterial,
    ProjectStatus,
    RequestStatus,
    Role,
    Trip,
    Truck,
    User,
    now,
)
from app.security import hasher

DEMO_PASSWORD = "waste123"


# Un compte par rôle, et un second constructeur pour les achats entre constructeurs.
SECOND_CONSTRUCTEUR = "constructeur2"
DEMO_ACCOUNTS = {role.value: role for role in Role} | {SECOND_CONSTRUCTEUR: Role.CONSTRUCTEUR}


def create_demo_accounts(db: Session) -> None:
    """Ajoute les comptes manquants sans toucher à ceux qui existent."""
    existing = set(db.scalars(select(User.username)))
    for username, role in DEMO_ACCOUNTS.items():
        if username not in existing:
            db.add(
                User(username=username, password_hash=hasher.hash(DEMO_PASSWORD), role=role)
            )
    db.commit()


def account(db: Session, username: str) -> User:
    return db.scalars(select(User).where(User.username == username)).one()


CODES = {label: (code, ewc_code) for code, (label, ewc_code) in MATERIALS.items()}

# Les poids (kg) sont ceux que le service IA donne
# pour ces fichiers IFC publics ; les plus petits matériaux ne sont pas repris.
# Chaque matériau : (poids estimé, [(quantité du lot, prix en DA, note)]).
DEMO_PROJECTS = [
    ("Maison individuelle (exemple)", "Blida", "AC20-FZK-Haus.ifc", {
        "Béton léger / cellulaire": (65_377, [(60_000, 150_000, "Blocs entiers, triés sur place.")]),
        "Béton": (53_810, []),
        "Bois": (666, []),
    }),
    ("Résidence duplex (exemple)", "Alger", "Ifc2x3_Duplex_Architecture.ifc", {
        "Béton": (126_426, [(80_000, 120_000, "Béton armé, à séparer de l’acier."), (40_000, 60_000, "")]),
        "Parpaing / bloc": (119_993, [(100_000, 140_000, "")]),
        "Brique": (49_158, [(45_000, 270_000, "Briques nettoyées, une partie est réutilisable.")]),
        "Plâtre": (43_045, []),
        "Bois": (23_194, [(20_000, 400_000, "Bois non traité.")]),
        "Acier": (2_496, [(2_496, 110_000, "")]),
    }),
    ("Institut universitaire (exemple)", "Oran", "AC20-Institute-Var-2.ifc", {
        "Béton": (1_772_040, [(500_000, 600_000, "Premier lot, concassage possible sur place.")]),
        "Parpaing / bloc": (1_258_721, [(300_000, 400_000, "")]),
    }),
    ("Immeuble de bureaux (exemple)", "Constantine", "BuildingBIMModel.ifc", {
        "Béton": (2_442_459, [(750_000, 850_000, "")]),
        "Parpaing / bloc": (334_318, []),
        "Plâtre": (143_403, [(120_000, 180_000, "Plaques démontées, à garder au sec.")]),
        "Verre": (126_996, [(90_000, 450_000, "Façade vitrée, transport avec chevalets.")]),
        "Aluminium": (94_760, [(60_000, 9_000_000, "Profilés de façade.")]),
        "Cuivre / bronze / laiton": (8_580, [(8_000, 7_000_000, "")]),
        "Bois": (5_650, []),
        "Acier": (2_097, []),
    }),
]


def example_lot(db: Session, seller: User, **values) -> Lot:
    lot = Lot(seller=seller, **values)
    db.add(lot)
    db.flush()
    db.add(
        LotEvent(
            lot_id=lot.id,
            user_id=seller.id,
            action=Action.PUBLICATION,
            price_da=lot.price_da,
            weight_kg=lot.quantity_kg,
        )
    )
    return lot


def create_demo_projects(db: Session) -> None:
    """Remplit une base qui ne contient encore aucun chantier."""
    if db.scalar(select(Project.id).limit(1)) is not None:
        return
    owner = account(db, Role.CONSTRUCTEUR.value)
    for name, wilaya, file_name, materials in DEMO_PROJECTS:
        project = Project(owner=owner, name=name, wilaya=wilaya, file_name=file_name)
        db.add(project)
        for label, (mass_kg, lots) in materials.items():
            code, ewc_code = CODES[label]
            material = ProjectMaterial(
                project=project, code=code, label=label, ewc_code=ewc_code, mass_kg=mass_kg
            )
            db.add(material)
            for quantity_kg, price_da, note in lots:
                example_lot(
                    db,
                    owner,
                    kind=LotKind.DECHET,
                    project=project,
                    material=material,
                    material_code=code,
                    material_label=label,
                    ewc_code=ewc_code,
                    origin=name,
                    wilaya=wilaya,
                    quantity_kg=quantity_kg,
                    price_da=price_da,
                    note=note,
                )
    db.commit()


FACTORY_WILAYA = "Blida"

# Quelques lots d'exemple déjà avancés :
# (chantier, matériau, étape, prix de l'acheteur, prix du collecteur).
# Aucun n'est pesé : un poids réel ne doit jamais être inventé.
DEMO_PROGRESS = [
    ("Résidence duplex (exemple)", "Bois", LotStatus.DEMANDE, 320_000, None),
    ("Maison individuelle (exemple)", "Béton léger / cellulaire", LotStatus.VENDU, 150_000, None),
    ("Immeuble de bureaux (exemple)", "Aluminium", LotStatus.COLLECTE_DEMANDEE, 9_000_000, 260_000),
    ("Résidence duplex (exemple)", "Brique", LotStatus.EN_TRANSPORT, 270_000, 90_000),
]


def example_request(
    db: Session, lot: Lot, user: User, price_da: int, status: RequestStatus
) -> None:
    transport = user.role == Role.COLLECTEUR
    request = LotRequest(
        lot=lot,
        user=user,
        price_da=price_da,
        status=status,
        destination=None if transport else FACTORY_WILAYA,
    )
    db.add(request)
    db.flush()
    steps = [(user, Action.PROPOSITION)]
    if status == RequestStatus.ACCEPTEE:
        # Un achat au prix affiché est conclu par l'acheteur, un transport par le vendeur.
        steps.append((lot.seller if transport else user, Action.ACCORD))
    for author, action in steps:
        db.add(
            LotEvent(
                lot_id=lot.id,
                user_id=author.id,
                action=action,
                request_id=request.id,
                price_da=price_da,
            )
        )


def create_demo_requests(db: Session) -> None:
    """Fait avancer quelques lots d'exemple, si aucune demande n'existe encore."""
    if db.scalar(select(LotRequest.id).limit(1)) is not None:
        return
    factory = account(db, Role.FACTORY.value)
    collecteur = account(db, Role.COLLECTEUR.value)
    pending, accepted = RequestStatus.EN_ATTENTE, RequestStatus.ACCEPTEE
    for origin, label, status, sale_da, transport_da in DEMO_PROGRESS:
        lot = db.scalar(
            select(Lot)
            .where(
                Lot.origin == origin,
                Lot.material_label == label,
                Lot.status == LotStatus.PUBLIE,
            )
            .limit(1)
        )
        if lot is None:
            continue
        lot.status = status
        example_request(
            db, lot, factory, sale_da, pending if status == LotStatus.DEMANDE else accepted
        )
        if transport_da is not None:
            example_request(
                db,
                lot,
                collecteur,
                transport_da,
                pending if status == LotStatus.COLLECTE_DEMANDEE else accepted,
            )
        if status == LotStatus.EN_TRANSPORT:
            truck = db.scalar(
                select(Truck)
                .where(Truck.owner_id == collecteur.id)
                .order_by(Truck.capacity_kg.desc())
                .limit(1)
            )
            name = truck.name if truck else "Camion (exemple)"
            load_kg = min(truck.capacity_kg if truck else 25_000, lot.quantity_kg)
            db.add(
                Trip(
                    lot=lot,
                    truck_id=truck.id if truck else None,
                    truck_name=name,
                    load_kg=load_kg,
                    is_last=load_kg == lot.quantity_kg,
                    loaded_at=now(),
                )
            )
            db.add(
                LotEvent(
                    lot_id=lot.id,
                    user_id=collecteur.id,
                    action=Action.CHARGEMENT,
                    weight_kg=load_kg,
                    detail=name,
                )
            )
    db.commit()


def create_demo_market(db: Session) -> None:
    """Ajoute un surplus et un matériau recyclé, s'il n'y en a encore jamais eu."""
    if db.scalar(select(Lot.id).where(Lot.kind != LotKind.DECHET).limit(1)) is not None:
        return
    builder = account(db, SECOND_CONSTRUCTEUR)
    project = Project(
        owner=builder,
        name="Villa en projet (exemple)",
        wilaya="Tipaza",
        file_name="AC20-FZK-Haus.ifc",
        status=ProjectStatus.AVANT_CONSTRUCTION,
        materials=[
            ProjectMaterial(
                code=code,
                label=MATERIALS[code][0],
                ewc_code=MATERIALS[code][1],
                mass_kg=mass_kg,
            )
            for code, mass_kg in (("LIGHT_CONCRETE", 65_377), ("CONCRETE", 53_810), ("WOOD", 666))
        ],
    )
    db.add(project)
    example_lot(
        db,
        builder,
        kind=LotKind.SURPLUS,
        project=project,
        material_code="BRICK",
        material_label=MATERIALS["BRICK"][0],
        origin=project.name,
        wilaya=project.wilaya,
        quantity_kg=4_000,
        price_da=60_000,
        note="Deux palettes neuves, non utilisées.",
    )
    factory = account(db, Role.FACTORY.value)
    example_lot(
        db,
        factory,
        kind=LotKind.RECYCLE,
        material_code="CONCRETE",
        material_label=MATERIALS["CONCRETE"][0],
        origin=f"Factory {factory.username}",
        wilaya=FACTORY_WILAYA,
        quantity_kg=30_000,
        price_da=75_000,
        note="Granulats de béton concassé, 0/31,5 mm.",
    )
    db.commit()


def create_demo_trucks(db: Session) -> None:
    """Ajoute deux camions d'exemple si la plateforme n'en a aucun."""
    if db.scalar(select(Truck.id).limit(1)) is not None:
        return
    owner = account(db, Role.COLLECTEUR.value)
    for name, capacity_kg in (("Semi-remorque (exemple)", 25_000), ("Benne (exemple)", 12_000)):
        db.add(Truck(owner_id=owner.id, name=name, capacity_kg=capacity_kg))
    db.commit()
