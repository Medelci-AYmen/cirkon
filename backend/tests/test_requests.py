"""Négociations, QR codes, trajets et historique."""

import pytest
from helpers import headers
from sqlalchemy import select
from test_lots import BODY, other_owner, publish

from app.models import Lot, LotRequest, LotStatus, Role, Weighing
from app.seed import DEMO_PROGRESS, create_demo_requests

PRICE = 100_000


@pytest.fixture
def auth(client):
    names = [*(role.value for role in Role), "constructeur2"]
    return {name: headers(client, name) for name in names}


@pytest.fixture
def lot(client, auth):
    owner = auth["constructeur"]
    project = client.post("/projects", json=BODY, headers=owner).json()
    return publish(client, owner, project["materials"][0]["id"], 80000).json()["id"]


def buy(client, auth, who, lot, price_da=PRICE):
    body = {"price_da": price_da, "destination": "Blida"}
    return client.post(f"/lots/{lot}/requests", json=body, headers=auth[who])


def offer_transport(client, auth, lot, price_da=5000):
    body = {"price_da": price_da}
    return client.post(f"/lots/{lot}/requests", json=body, headers=auth["collecteur"])


def answer(client, auth, who, request, status="acceptee", price_da=None):
    body = {"status": status, "price_da": price_da}
    return client.patch(f"/requests/{request.json()['id']}", json=body, headers=auth[who])


def sell_transport(client, auth, lot, seller="constructeur"):
    accepted = answer(client, auth, seller, offer_transport(client, auth, lot), price_da=5000)
    assert accepted.status_code == 200
    return accepted


def detail(client, auth, who, lot):
    return client.get(f"/lots/{lot}", headers=auth[who]).json()


def truck(client, auth, capacity_kg=100_000):
    """Le plus grand camion du collecteur, ajouté s'il le faut."""
    body = {"name": f"T{capacity_kg}", "capacity_kg": capacity_kg}
    client.post("/trucks", json=body, headers=auth["collecteur"])
    trucks = client.get("/trucks", headers=auth["collecteur"]).json()
    return next(row["id"] for row in trucks if row["capacity_kg"] == capacity_kg)


def load(client, auth, code, load_kg=80000, is_last=True, truck_id=None):
    body = {"truck_id": truck_id or truck(client, auth), "load_kg": load_kg, "is_last": is_last}
    return client.post(f"/scan/{code}/load", json=body, headers=auth["collecteur"])


def deliver(client, auth, code):
    return client.post(f"/scan/{code}/delivery", headers=auth["collecteur"])


def carry(client, auth, lot, seller="constructeur", buyer="factory"):
    """Un seul trajet, scanné chez le vendeur puis chez l'acheteur."""
    code = detail(client, auth, seller, lot)["load_code"]
    assert load(client, auth, code, load_kg=9000).status_code == 200
    code = detail(client, auth, buyer, lot)["trips"][0]["delivery_code"]
    delivered = deliver(client, auth, code)
    assert delivered.status_code == 200
    return delivered.json()


def weigh(client, auth, lot, weight_kg=78200, who="factory"):
    body = {"weight_kg": weight_kg}
    return client.post(f"/lots/{lot}/weighing", json=body, headers=auth[who])


def status_of(client, auth, lot):
    return detail(client, auth, "admin", lot)["status"]


def available(client, auth, role):
    return [item["id"] for item in client.get("/lots", headers=auth[role]).json()]


def test_buying_at_the_listed_price_is_agreed_at_once(client, auth, lot):
    assert lot not in available(client, auth, "collecteur")
    bought = buy(client, auth, "factory", lot).json()
    assert (bought["status"], bought["lot"]["status"]) == ("acceptee", "vendu")
    assert (bought["lot"]["buyer"], bought["lot"]["sale_price_da"]) == ("factory", PRICE)
    assert bought["lot"]["destination"] == "Blida"
    assert lot not in available(client, auth, "factory")
    assert lot in available(client, auth, "collecteur")


def test_price_is_negotiated_in_turns(client, auth, lot):
    request = buy(client, auth, "factory", lot, 60_000)
    assert request.json()["status"] == "en_attente"
    assert not request.json()["your_turn"]
    assert status_of(client, auth, lot) == "demande"
    # L'acheteur ne peut pas accepter son propre prix.
    assert answer(client, auth, "factory", request, price_da=60_000).status_code == 409
    counter = answer(client, auth, "constructeur", request, "en_attente", 80_000)
    assert (counter.json()["price_da"], counter.json()["your_turn"]) == (80_000, False)
    assert answer(client, auth, "constructeur", request, "en_attente", 90_000).status_code == 409
    received = next(
        row
        for row in client.get("/requests", headers=auth["factory"]).json()
        if row["id"] == request.json()["id"]
    )
    assert (received["your_turn"], received["sent"]) == (True, True)
    # Accepter un prix qui n'est plus le dernier est refusé.
    assert answer(client, auth, "factory", request, price_da=60_000).status_code == 409
    agreed = answer(client, auth, "factory", request, price_da=80_000).json()
    assert (agreed["lot"]["status"], agreed["lot"]["sale_price_da"]) == ("vendu", 80_000)
    assert answer(client, auth, "constructeur", request, "refusee").status_code == 409


def test_recycled_material_has_a_fixed_price(client, auth):
    body = {"material_code": "CONCRETE", "quantity_kg": 9000, "price_da": 500, "wilaya": "Blida"}
    lot = client.post("/lots/recycled", json=body, headers=auth["factory"]).json()["id"]
    assert buy(client, auth, "factory", lot, 500).status_code == 404
    assert buy(client, auth, "constructeur", lot, 400).status_code == 409
    assert status_of(client, auth, lot) == "publie"
    assert buy(client, auth, "constructeur", lot, 500).json()["lot"]["status"] == "vendu"
    sell_transport(client, auth, lot, seller="factory")
    # Le constructeur reçoit sans peser : le lot est livré au dernier scan.
    assert carry(client, auth, lot, seller="factory", buyer="constructeur")["status"] == "livre"


def test_constructeurs_trade_surplus_but_not_waste(client, auth, lot):
    assert buy(client, auth, "constructeur2", lot).status_code == 404
    project = client.get("/projects", headers=auth["constructeur"]).json()[0]["id"]
    body = {"material_code": "BRICK", "quantity_kg": 4000, "price_da": 500}
    path = f"/projects/{project}/surplus"
    surplus = client.post(path, json=body, headers=auth["constructeur"]).json()["id"]
    assert buy(client, auth, "constructeur", surplus, 500).status_code == 404
    assert buy(client, auth, "constructeur2", surplus, 500).json()["lot"]["buyer"] == "constructeur2"


def test_full_journey_with_two_trips(client, auth, lot):
    buy(client, auth, "factory", lot)
    sell_transport(client, auth, lot)
    assert status_of(client, auth, lot) == "collecte_acceptee"
    big, small = truck(client, auth, 50_000), truck(client, auth, 40_000)

    first = detail(client, auth, "constructeur", lot)["load_code"]
    seen = client.get(f"/scan/{first.lower()}", headers=auth["collecteur"]).json()
    assert (seen["step"], seen["lot"]["id"]) == ("chargement", lot)
    assert load(client, auth, first, 60_000, False, big).status_code == 409
    assert load(client, auth, first, 50_000, False, big).json()["status"] == "en_transport"
    # Un code ne sert qu'une fois, et un camion plein ne peut pas repartir.
    assert load(client, auth, first, 30_000, True, small).status_code == 404
    second = detail(client, auth, "constructeur", lot)["load_code"]
    assert second != first
    assert load(client, auth, second, 30_000, True, big).status_code == 409
    trucks = client.get("/trucks", headers=auth["collecteur"]).json()
    assert next(row["free_kg"] for row in trucks if row["id"] == big) == 0
    assert client.delete(f"/trucks/{big}", headers=auth["collecteur"]).status_code == 409
    assert load(client, auth, second, 30_000, True, small).json()["fully_loaded"]
    assert detail(client, auth, "constructeur", lot)["load_code"] is None

    codes = [trip["delivery_code"] for trip in detail(client, auth, "factory", lot)["trips"]]
    assert client.get(f"/scan/{codes[1]}", headers=auth["collecteur"]).json()["load_kg"] == 30_000
    assert deliver(client, auth, codes[1]).json()["status"] == "en_transport"
    assert deliver(client, auth, codes[1]).status_code == 404
    assert weigh(client, auth, lot).status_code == 409
    assert deliver(client, auth, codes[0]).json()["status"] == "arrive"
    assert client.delete(f"/trucks/{big}", headers=auth["collecteur"]).status_code == 204

    weighed = weigh(client, auth, lot)
    assert (weighed.json()["status"], weighed.json()["weight_kg"]) == ("livre", 78200)
    assert weigh(client, auth, lot, 1).status_code == 409


def test_codes_are_shown_only_to_the_person_who_presents_them(client, auth, lot):
    buy(client, auth, "factory", lot)
    assert detail(client, auth, "constructeur", lot)["load_code"] is None
    sell_transport(client, auth, lot)
    code = detail(client, auth, "constructeur", lot)["load_code"]
    for who in ("admin", "factory", "collecteur"):
        assert detail(client, auth, who, lot)["load_code"] is None
    assert load(client, auth, code).status_code == 200
    for who in ("admin", "constructeur", "collecteur"):
        assert detail(client, auth, who, lot)["trips"][0]["delivery_code"] is None
    for who in ("admin", "constructeur", "factory"):
        assert client.get(f"/scan/{code}", headers=auth[who]).status_code == 403


def test_only_the_accepted_collecteur_can_scan(client, auth, lot, factory):
    buy(client, auth, "factory", lot)
    sell_transport(client, auth, lot)
    code = detail(client, auth, "constructeur", lot)["load_code"]
    with factory() as db:
        for request in db.scalars(select(LotRequest).where(LotRequest.lot_id == lot)):
            if request.is_transport:
                request.status = "refusee"
        db.commit()
    assert client.get(f"/scan/{code}", headers=auth["collecteur"]).status_code == 404
    assert load(client, auth, code).status_code == 404


def test_history_is_dated_and_prices_stay_private(client, auth, lot):
    request = buy(client, auth, "factory", lot, 60_000)
    answer(client, auth, "constructeur", request, price_da=60_000)
    sell_transport(client, auth, lot)
    carry(client, auth, lot)
    weigh(client, auth, lot)
    events = detail(client, auth, "admin", lot)["events"]
    assert [(event["action"], event["username"]) for event in events] == [
        ("publication", "constructeur"),
        ("proposition", "factory"),
        ("accord", "constructeur"),
        ("proposition", "collecteur"),
        ("accord", "constructeur"),
        ("chargement", "collecteur"),
        ("livraison", "collecteur"),
        ("pesee", "factory"),
    ]
    assert all(event["created_at"] > 0 for event in events)
    buyer, carrier = (detail(client, auth, who, lot) for who in ("factory", "collecteur"))
    assert (buyer["sale_price_da"], buyer["transport_price_da"]) == (60_000, None)
    assert (carrier["sale_price_da"], carrier["transport_price_da"]) == (None, 5000)
    assert carrier["price_da"] is None
    assert 60_000 not in [event["price_da"] for event in carrier["events"]]
    assert PRICE not in [event["price_da"] for event in carrier["events"]]
    assert 5000 not in [event["price_da"] for event in buyer["events"]]
    assert client.get(f"/lots/{lot}", headers=auth["constructeur2"]).status_code == 404


@pytest.mark.parametrize("who,back", [("factory", "publie"), ("collecteur", "vendu")])
@pytest.mark.parametrize("how", ["refuse", "cancel"])
def test_closed_request_reopens_the_lot(client, auth, lot, who, back, how):
    if who == "collecteur":
        buy(client, auth, "factory", lot)

    def ask():
        if who == "factory":
            return buy(client, auth, who, lot, 1000)
        return offer_transport(client, auth, lot)

    request = ask()
    if how == "refuse":
        assert answer(client, auth, who, request, "refusee").status_code == 403
        refused = answer(client, auth, "constructeur", request, "refusee").json()
        assert refused["status"] == "refusee"
    else:
        path = f"/requests/{request.json()['id']}"
        assert client.delete(path, headers=auth[who]).status_code == 204
    assert status_of(client, auth, lot) == back
    assert answer(client, auth, "constructeur", request, price_da=1000).status_code == 409
    assert ask().status_code == 201


def test_steps_cannot_be_skipped_or_repeated(client, auth, lot):
    assert offer_transport(client, auth, lot).status_code == 409
    assert weigh(client, auth, lot).status_code == 404
    assert buy(client, auth, "factory", lot).status_code == 201
    assert buy(client, auth, "factory", lot).status_code == 409
    assert weigh(client, auth, lot).status_code == 409


def test_unknown_lot_and_invalid_values(client, auth, lot):
    assert buy(client, auth, "factory", 9999).status_code == 404
    assert buy(client, auth, "factory", lot, -1).status_code == 422
    path = f"/lots/{lot}/requests"
    assert client.post(path, json={"price_da": 1}, headers=auth["factory"]).status_code == 422
    assert status_of(client, auth, lot) == "publie"
    request = buy(client, auth, "factory", lot, 10)
    assert answer(client, auth, "constructeur", request, "annulee").status_code == 422
    assert answer(client, auth, "constructeur", request, "en_attente").status_code == 422


def test_each_action_belongs_to_one_role(client, auth, lot):
    request = buy(client, auth, "factory", lot, 10)
    assert buy(client, auth, "admin", lot).status_code == 403
    assert answer(client, auth, "admin", request).status_code == 403
    for who in ("admin", "constructeur", "collecteur"):
        assert weigh(client, auth, lot, who=who).status_code == 403
        if who != "admin":
            assert client.get("/lots/all", headers=auth[who]).status_code == 403
    assert client.get("/requests", headers=auth["admin"]).status_code == 403


def test_other_accounts_cannot_touch_a_request(client, auth, lot, factory):
    request = buy(client, auth, "factory", lot, 10)
    path = f"/requests/{request.json()['id']}"
    for who in ("collecteur", "constructeur2", "constructeur"):
        assert client.delete(path, headers=auth[who]).status_code == 404
    assert answer(client, auth, "constructeur2", request, price_da=10).status_code == 404
    other_owner(factory)
    assert answer(client, auth, "constructeur", request, price_da=10).status_code == 404
    assert client.get("/requests", headers=auth["constructeur"]).json() == []


def test_demo_requests_are_added_once_and_never_weighed(client, factory):
    with factory() as db:
        before = len(db.scalars(select(LotRequest)).all())
        create_demo_requests(db)
        assert len(db.scalars(select(LotRequest)).all()) == before == 6
        moved = db.scalars(select(Lot).where(Lot.status != LotStatus.PUBLIE)).all()
        assert sorted(lot.status for lot in moved) == sorted(row[2] for row in DEMO_PROGRESS)
        assert db.scalar(select(Weighing)) is None
