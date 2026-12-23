import pytest
from helpers import headers, login
from sqlalchemy import select, update

from app.models import LoginSession, Role, User
from app.seed import create_demo_accounts


@pytest.mark.parametrize("role", list(Role))
def test_each_role_can_log_in(client, role):
    response = login(client, role.value)
    assert response.status_code == 200
    assert response.json()["user"]["role"] == role.value
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {response.json()['token']}"})
    assert me.json()["username"] == role.value


def test_username_ignores_case_and_spaces(client):
    assert login(client, " Admin ").status_code == 200


@pytest.mark.parametrize("name,password", [("admin", "faux"), ("inconnu", "waste123")])
def test_wrong_credentials_are_refused(client, name, password):
    assert login(client, name, password).status_code == 401


def test_password_and_token_are_not_stored_in_clear(client, factory):
    token = login(client, "admin").json()["token"]
    with factory() as db:
        assert all("waste123" not in user.password_hash for user in db.scalars(select(User)))
        assert db.get(LoginSession, token) is None


def test_missing_or_unknown_token_is_refused(client):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer x"}).status_code == 401


def test_logout_closes_the_session(client):
    auth = headers(client, "factory")
    assert client.post("/auth/logout", headers=auth).status_code == 204
    assert client.get("/auth/me", headers=auth).status_code == 401


def test_expired_session_is_refused(client, factory):
    auth = headers(client, "factory")
    with factory() as db:
        db.execute(update(LoginSession).values(expires_at=0))
        db.commit()
    assert client.get("/auth/me", headers=auth).status_code == 401


@pytest.mark.parametrize("role", ["constructeur", "factory", "collecteur"])
def test_only_admin_manages_accounts(client, role):
    auth = headers(client, role)
    assert client.get("/users", headers=auth).status_code == 403
    assert client.patch("/users/1", json={"is_active": False}, headers=auth).status_code == 403


def test_admin_disables_then_enables_an_account(client):
    admin = headers(client, "admin")
    collector = headers(client, "collecteur")
    users = client.get("/users", headers=admin).json()
    assert len(users) == 5
    path = f"/users/{next(u['id'] for u in users if u['role'] == 'collecteur')}"

    assert client.patch(path, json={"is_active": False}, headers=admin).status_code == 200
    assert client.get("/auth/me", headers=collector).status_code == 401
    assert login(client, "collecteur").status_code == 403

    client.patch(path, json={"is_active": True}, headers=admin)
    assert login(client, "collecteur").status_code == 200


def test_admin_cannot_disable_itself_or_an_unknown_account(client):
    admin = headers(client, "admin")
    my_id = client.get("/auth/me", headers=admin).json()["id"]
    assert client.patch(f"/users/{my_id}", json={"is_active": False}, headers=admin).status_code == 400
    assert client.patch("/users/999", json={"is_active": False}, headers=admin).status_code == 404


def test_restart_keeps_existing_accounts(client, factory):
    with factory() as db:
        db.execute(update(User).where(User.username == "factory").values(is_active=False))
        db.commit()
        create_demo_accounts(db)
        assert len(db.scalars(select(User)).all()) == 5
        assert not db.scalar(select(User).where(User.username == "factory")).is_active
