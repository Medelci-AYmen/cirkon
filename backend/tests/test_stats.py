import csv
import io

import pytest
from helpers import headers
from test_lots import BODY, publish
from test_requests import auth, buy, carry, lot, sell_transport, weigh  # noqa: F401

from app.impact import FACTORS, avoided_kg


def deliver(client, auth, lot, weight_kg):
    assert buy(client, auth, "factory", lot).status_code == 201
    sell_transport(client, auth, lot)
    carry(client, auth, lot)
    assert weigh(client, auth, lot, weight_kg).status_code == 201


def stats(client, auth):
    return {row["code"]: row for row in client.get("/stats", headers=auth["admin"]).json()}


def test_factors_convert_short_tons():
    # Acier : (0,02 + 1,93) t CO2e par tonne courte, soit 2,1495 t par tonne métrique.
    assert avoided_kg("STEEL", 1000) == 2150
    assert avoided_kg("GYPSUM", 1000) < 0
    assert avoided_kg("BRICK", 1000) is None
    assert all(factor.exhibit for factor in FACTORS.values())


def test_stats_separate_weighed_and_announced(client, auth, lot):
    before = stats(client, auth)["CONCRETE"]
    assert (before["weighed_lots"], before["avoided_kg"]) == (0, 0)
    deliver(client, auth, lot, 78200)
    after = stats(client, auth)["CONCRETE"]
    assert after["announced_kg"] == before["announced_kg"]
    assert (after["weighed_lots"], after["weighed_announced_kg"]) == (1, 80000)
    assert after["weighed_kg"] == 78200
    assert after["avoided_kg"] == avoided_kg("CONCRETE", 78200)
    assert stats(client, auth)["BRICK"]["potential_avoided_kg"] is None


def test_surplus_and_recycled_lots_are_counted_apart(client, auth):
    before = {row["kind"]: row for row in client.get("/stats/kinds", headers=auth["admin"]).json()}
    waste = stats(client, auth)
    body = {"material_code": "CONCRETE", "quantity_kg": 9000, "price_da": 500, "wilaya": "Blida"}
    lot_id = client.post("/lots/recycled", json=body, headers=auth["factory"]).json()["id"]
    assert buy(client, auth, "constructeur", lot_id, 500).status_code == 201
    sell_transport(client, auth, lot_id, seller="factory")
    carry(client, auth, lot_id, seller="factory", buyer="constructeur")
    after = {row["kind"]: row for row in client.get("/stats/kinds", headers=auth["admin"]).json()}
    assert after["dechet"] == before["dechet"]
    assert after["recycle"]["sales_da"] == before["recycle"]["sales_da"] + 500
    assert (after["recycle"]["delivered"], after["recycle"]["delivered_kg"]) == (1, 9000)
    assert stats(client, auth) == waste


def test_csv_has_only_weighed_lots_and_no_formula(client, auth):
    owner = auth["constructeur"]
    body = {**BODY, "name": "=1+1"}
    project = client.post("/projects", json=body, headers=owner).json()
    lot_id = publish(client, owner, project["materials"][0]["id"], 80000).json()["id"]
    deliver(client, auth, lot_id, 78200)
    response = client.get("/stats/weighings.csv", headers=auth["admin"])
    assert response.content.startswith(b"\xef\xbb\xbf")
    rows = list(csv.DictReader(io.StringIO(response.content.decode("utf-8-sig")), delimiter=";"))
    assert len(rows) == 1
    assert rows[0]["chantier"] == "'=1+1"
    assert (rows[0]["poids_annonce_lot_kg"], rows[0]["poids_pese_kg"]) == ("80000", "78200")
    assert rows[0]["poids_estime_chantier_kg"] == "80250"


@pytest.mark.parametrize("role", ["constructeur", "factory", "collecteur"])
def test_stats_are_for_the_admin(client, auth, role):
    assert client.get("/stats", headers=auth[role]).status_code == 403
    assert client.get("/stats/kinds", headers=auth[role]).status_code == 403
    assert client.get("/stats/weighings.csv", headers=auth[role]).status_code == 403


def test_trucks(client):
    mine = headers(client, "collecteur")
    assert len(client.get("/trucks", headers=mine).json()) == 2
    body = {"name": " Camion A ", "capacity_kg": 30000}
    truck = client.post("/trucks", json=body, headers=mine)
    assert (truck.status_code, truck.json()["name"]) == (201, "Camion A")
    assert client.post("/trucks", json=body, headers=mine).status_code == 409
    assert client.get("/trucks", headers=mine).json()[0]["name"] == "Camion A"
    assert client.post("/trucks", json={"name": "B", "capacity_kg": 5}, headers=mine).status_code == 422
    path = f"/trucks/{truck.json()['id']}"
    assert client.delete(path, headers=headers(client, "factory")).status_code == 403
    assert client.delete(path, headers=mine).status_code == 204
    assert client.delete(path, headers=mine).status_code == 404
