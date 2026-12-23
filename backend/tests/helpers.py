"""Connexion aux comptes de démonstration."""


def login(client, username, password="waste123"):
    return client.post("/auth/login", json={"username": username, "password": password})


def headers(client, username):
    return {"Authorization": f"Bearer {login(client, username).json()['token']}"}
