import pytest
from helpers import headers
from sqlalchemy import select, update

from app.models import Lot, LotEvent, LotStatus, Project, ProjectMaterial, Role, User
from app.seed import DEMO_PROJECTS, create_demo_market, create_demo_projects

BODY = {
    "name": " Villa ",
    "wilaya": "Alger",
    "file_name": "villa.ifc",
    "materials": [
        {"code": "WOOD", "label": "Bois", "ewc_code": "17 02 01", "mass_kg": 1500},
        {"code": "CONCRETE", "label": "Béton", "ewc_code": "17 01 01", "mass_kg": 80250},
    ],
}


@pytest.fixture
def owner(client):
    return headers(client, "constructeur")


@pytest.fixture
def project(client, owner):
    response = client.post("/projects", json=BODY, headers=owner)
    assert response.status_code == 201
    return response.json()


def publish(client, auth, material_id, quantity_kg, note="", price_da=100_000):
    body = {
        "material_id": material_id,
        "quantity_kg": quantity_kg,
        "price_da": price_da,
        "note": note,
    }
    return client.post("/lots", json=body, headers=auth)


def other_owner(factory):
    """Donne tous les chantiers et tous les lots à un autre constructeur."""
    with factory() as db:
        user = User(username="autre", password_hash="x", role=Role.CONSTRUCTEUR)
        db.add(user)
        db.flush()
        db.execute(update(Project).values(owner_id=user.id))
        db.execute(update(Lot).values(seller_id=user.id))
        db.commit()


def test_project_keeps_its_estimate(client, owner, project):
    saved = client.get(f"/projects/{project['id']}", headers=owner).json()
    assert saved["name"] == "Villa"
    assert [(m["code"], m["mass_kg"], m["remaining_kg"]) for m in saved["materials"]] == [
        ("CONCRETE", 80250, 80250),
        ("WOOD", 1500, 1500),
    ]


@pytest.mark.parametrize(
    "change",
    [
        {"name": "  "},
        {"materials": []},
        {"materials": BODY["materials"][:1] * 2},
        {"materials": [{**BODY["materials"][0], "mass_kg": 0}]},
    ],
)
def test_invalid_project_is_refused(client, owner, change):
    assert client.post("/projects", json={**BODY, **change}, headers=owner).status_code == 422


def test_published_lot_is_visible_to_the_factory(client, owner, project):
    concrete = project["materials"][0]
    lot = publish(client, owner, concrete["id"], 80000, "Trié").json()
    assert lot["status"] == "publie"
    seen = client.get("/lots", headers=headers(client, "factory")).json()
    assert seen[0] == lot
    assert (lot["material_label"], lot["wilaya"], lot["note"]) == ("Béton", "Alger", "Trié")
    assert client.get("/lots/mine", headers=owner).json()[0] == lot


def test_cannot_publish_more_than_the_remaining_weight(client, owner, project):
    concrete = project["materials"][0]["id"]
    assert publish(client, owner, concrete, 80000).status_code == 201
    refused = publish(client, owner, concrete, 251)
    assert refused.status_code == 409
    assert "0,25 t" in refused.json()["detail"]
    assert publish(client, owner, concrete, 250).status_code == 201
    assert "reste 0 t" in publish(client, owner, concrete, 1).json()["detail"]


@pytest.mark.parametrize("quantity", [0, -5])
def test_quantity_must_be_positive(client, owner, project, quantity):
    assert publish(client, owner, project["materials"][0]["id"], quantity).status_code == 422


def test_withdrawn_lot_gives_its_weight_back(client, owner, project):
    lot = publish(client, owner, project["materials"][1]["id"], 1500).json()
    path = f"/projects/{project['id']}"
    assert client.delete(path, headers=owner).status_code == 409
    assert client.delete(f"/lots/{lot['id']}", headers=owner).status_code == 204
    assert client.get(path, headers=owner).json()["materials"][1]["remaining_kg"] == 1500
    assert client.delete(path, headers=owner).status_code == 204
    assert client.get(path, headers=owner).status_code == 404
    # Le lot retiré disparaît des ventes, mais l'administrateur garde sa trace.
    assert lot["id"] not in [item["id"] for item in client.get("/lots/mine", headers=owner).json()]
    kept = client.get(f"/lots/{lot['id']}", headers=headers(client, "admin")).json()
    assert (kept["status"], kept["origin"], kept["project_id"]) == ("retire", "Villa", None)
    assert [event["action"] for event in kept["events"]] == ["publication", "retrait"]


def test_requested_lot_leaves_the_list_and_cannot_be_withdrawn(client, owner, project, factory):
    lot = publish(client, owner, project["materials"][1]["id"], 1500).json()
    with factory() as db:
        db.get(Lot, lot["id"]).status = LotStatus.DEMANDE
        db.commit()
    seen = client.get("/lots", headers=headers(client, "factory")).json()
    assert lot["id"] not in [item["id"] for item in seen]
    assert client.delete(f"/lots/{lot['id']}", headers=owner).status_code == 409


def test_another_constructeur_has_no_access(client, owner, project, factory):
    lot = publish(client, owner, project["materials"][0]["id"], 10).json()
    other_owner(factory)
    assert client.get("/projects", headers=owner).json() == []
    assert client.get("/lots/mine", headers=owner).json() == []
    assert client.get(f"/projects/{project['id']}", headers=owner).status_code == 404
    assert client.delete(f"/projects/{project['id']}", headers=owner).status_code == 404
    assert client.delete(f"/lots/{lot['id']}", headers=owner).status_code == 404
    assert publish(client, owner, project["materials"][0]["id"], 10).status_code == 404


@pytest.mark.parametrize("role", ["admin", "factory", "collecteur"])
def test_only_a_constructeur_manages_projects_and_waste(client, role):
    auth = headers(client, role)
    assert client.get("/projects", headers=auth).status_code == 403
    assert client.post("/projects", json=BODY, headers=auth).status_code == 403
    assert client.patch("/projects/1", json={}, headers=auth).status_code == 403
    assert client.post("/projects/1/surplus", json={}, headers=auth).status_code == 403
    assert publish(client, auth, 1, 1).status_code == 403
    # Une factory vend aussi, mais ne touche pas aux lots des autres.
    refused = 404 if role == "factory" else 403
    assert client.delete("/lots/1", headers=auth).status_code == refused
    assert client.patch("/lots/1", json={"price_da": 1}, headers=auth).status_code == refused


def test_the_admin_buys_nothing(client):
    assert client.get("/lots", headers=headers(client, "admin")).status_code == 403


def test_waste_is_published_only_during_demolition(client, owner):
    body = {**BODY, "status": "avant_construction"}
    project = client.post("/projects", json=body, headers=owner).json()
    path, material = f"/projects/{project['id']}", project["materials"][0]["id"]
    assert publish(client, owner, material, 10).status_code == 409
    # Un surplus ne dépend pas de la démolition.
    surplus = {"material_code": "BRICK", "quantity_kg": 4000, "price_da": 50}
    assert client.post(f"{path}/surplus", json=surplus, headers=owner).status_code == 201
    changed = client.patch(path, json={"status": "en_demolition"}, headers=owner)
    assert changed.json()["status"] == "en_demolition"
    lot = publish(client, owner, material, 10)
    assert lot.status_code == 201
    back = {"status": "avant_construction"}
    assert client.patch(path, json=back, headers=owner).status_code == 409
    client.delete(f"/lots/{lot.json()['id']}", headers=owner)
    assert client.patch(path, json=back, headers=owner).status_code == 200


def test_each_buyer_sees_what_it_can_buy(client, owner, project, factory):
    waste = publish(client, owner, project["materials"][0]["id"], 10).json()
    body = {"material_code": "BRICK", "quantity_kg": 4000, "price_da": 50}
    surplus = client.post(f"/projects/{project['id']}/surplus", json=body, headers=owner).json()
    assert (surplus["kind"], surplus["material_label"], surplus["ewc_code"]) == ("surplus", "Brique", None)
    # Un surplus ne diminue pas l'estimation des déchets.
    saved = client.get(f"/projects/{project['id']}", headers=owner).json()
    assert saved["materials"][0]["remaining_kg"] == 80240
    seller = headers(client, "factory")
    recycled = client.post("/lots/recycled", json={**body, "wilaya": "Blida"}, headers=seller).json()
    assert (recycled["kind"], recycled["origin"]) == ("recycle", "Factory factory")
    assert client.post("/lots/recycled", json={**body, "wilaya": "Blida"}, headers=owner).status_code == 403

    def seen(username):
        rows = client.get("/lots", headers=headers(client, username)).json()
        return {row["id"] for row in rows} & {waste["id"], surplus["id"], recycled["id"]}

    assert seen("factory") == {waste["id"], surplus["id"]}
    assert seen("constructeur2") == {surplus["id"], recycled["id"]}
    assert seen("constructeur") == {recycled["id"]}
    assert seen("collecteur") == set()


def test_unknown_material_and_bad_price_are_refused(client, owner, project):
    path = f"/projects/{project['id']}/surplus"
    body = {"material_code": "BRICK", "quantity_kg": 4000, "price_da": 50}
    for change in ({"material_code": "OR"}, {"price_da": -1}, {"price_da": None}):
        assert client.post(path, json={**body, **change}, headers=owner).status_code == 422


def test_price_changes_only_while_the_lot_is_for_sale(client, owner, project, factory):
    lot = publish(client, owner, project["materials"][0]["id"], 10).json()
    path = f"/lots/{lot['id']}"
    assert client.patch(path, json={"price_da": 70}, headers=owner).json()["price_da"] == 70
    with factory() as db:
        db.get(Lot, lot["id"]).status = LotStatus.DEMANDE
        db.commit()
    assert client.patch(path, json={"price_da": 80}, headers=owner).status_code == 409


def test_demo_data_is_consistent_and_added_once(client, factory):
    with factory() as db:
        create_demo_projects(db)
        create_demo_market(db)
        # Les chantiers d'exemple, et celui du second constructeur.
        assert len(db.scalars(select(Project)).all()) == len(DEMO_PROJECTS) + 1
        lots = db.scalars(select(Lot)).all()
        assert all(lot.price_da and lot.events for lot in lots)
        assert db.scalar(select(LotEvent).where(LotEvent.price_da.is_(None), LotEvent.weight_kg.is_(None))) is None
        assert all(material.remaining_kg >= 0 for material in db.scalars(select(ProjectMaterial)))
