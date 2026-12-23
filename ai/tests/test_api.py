from fastapi.testclient import TestClient
import pytest

from app.main import app
from app import routes
from app.config import FEATURES
from app.model_loader import load_model
from app.prediction import predict_elements

client = TestClient(app)


class FakeModel:
    def predict(self, frame):
        return [float(value) * 0.1 for value in frame["BIM_EstimatedMass_t"]]


def valid_element(**updates):
    values = {
        "IfcEntity": "IfcWall", "WasteFraction": "Concrete", "EWCCode": "17 01 01",
        "WASTEieObjectClass": "Wall", "WASTEieClassCode": "WALL", "ConnectionType": "monolithic",
        "ReusePotential": "Medium", "RecyclingPotential": "High", "CircularPotential": "RECYCLE",
        "CalculatedVolume_m3": 2.0, "Density_kg_m3": 2400.0, "BIM_EstimatedMass_t": 4.8,
        "ExpectedServiceLife_years": 50.0, "IsRecyclable": 1.0,
    }
    return {**values, **updates}


def setup_model(monkeypatch):
    monkeypatch.setattr(routes, "load_model", lambda: FakeModel())


def test_health_when_model_loaded(monkeypatch):
    setup_model(monkeypatch)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["model_loaded"] is True


def test_model_info_has_target_and_scientific_warning():
    body = client.get("/model/info").json()
    assert body["target"] == "Target_Synthetic_DemolitionWasteMass_t"
    assert "synth" in body["warning"].lower()
    assert set(body["input_features"]) == set(FEATURES)


def test_feature_importance_endpoint_returns_audit_results():
    response = client.get("/model/feature-importance")
    assert response.status_code == 200
    assert response.json()["feature_importance"]


def test_predict_one_accepts_unseen_category(monkeypatch):
    setup_model(monkeypatch)
    response = client.post("/predict", json=valid_element(WasteFraction="New material"))
    assert response.status_code == 200
    assert response.json()["predicted_waste_mass_t"] == 0.48


def test_predict_one_with_saved_model():
    element = valid_element()
    expected = predict_elements(load_model(), [element])[0]
    response = client.post("/predict", json=element)
    assert response.status_code == 200
    assert response.json()["predicted_waste_mass_t"] == pytest.approx(expected)
    assert response.json()["model_name"]
    assert response.json()["model_version"] == "2.0.0"
    assert "synthetic" in response.json()["warning"].lower() or "synth" in response.json()["warning"].lower()


def test_predict_accepts_only_required_mass_and_warns_on_extrapolation():
    response = client.post("/predict", json={"BIM_EstimatedMass_t": 0.001})
    assert response.status_code == 200
    body = response.json()
    assert body["predicted_waste_mass_t"] >= 0
    assert body["extrapolation_warning"]
    large = client.post("/predict", json={"BIM_EstimatedMass_t": 2 * 1583.346})
    assert large.status_code == 200
    assert large.json()["extrapolation_warning"]


def test_predict_rejects_missing_or_invalid_values(monkeypatch):
    setup_model(monkeypatch)
    missing = valid_element()
    missing.pop("EWCCode")
    optional_missing = client.post("/predict", json=missing)
    assert optional_missing.status_code == 200
    invalid = valid_element(CalculatedVolume_m3=-1)
    assert client.post("/predict", json=invalid).status_code == 422
    wrong_type = valid_element(CalculatedVolume_m3="2.0")
    assert client.post("/predict", json=wrong_type).status_code == 422
    inconsistent = valid_element(CalculatedVolume_m3=1.0, Density_kg_m3=2400.0)
    assert client.post("/predict", json=inconsistent).status_code == 422
    assert client.post("/predict", json={"BIM_EstimatedMass_t": -0.5}).status_code == 422


def test_batch_returns_totals_and_groupings(monkeypatch):
    setup_model(monkeypatch)
    response = client.post("/predict/batch", json={"elements": [valid_element(), valid_element(BIM_EstimatedMass_t=10, CalculatedVolume_m3=None, Density_kg_m3=None, WasteFraction="Steel", EWCCode="17 04 05")]})
    assert response.status_code == 200
    body = response.json()
    assert body["elements_analyzed"] == 2
    assert body["total_predicted_mass_t"] == 1.48
    assert body["by_material"]["Steel"] == 1.0


def test_predict_csv_file_returns_download(monkeypatch):
    setup_model(monkeypatch)
    import pandas as pd
    import io
    stream = io.StringIO()
    pd.DataFrame([valid_element()]).to_csv(stream, index=False)
    response = client.post("/predict/file", files={"file": ("elements.csv", stream.getvalue(), "text/csv")})
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert "Predicted_DemolitionWasteMass_t" in response.text


def test_predict_excel_file_returns_download(monkeypatch):
    setup_model(monkeypatch)
    import io
    import pandas as pd
    stream = io.BytesIO()
    pd.DataFrame([valid_element()]).to_excel(stream, index=False)
    response = client.post("/predict/file?output_format=xlsx", files={"file": ("elements.xlsx", stream.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")})
    assert response.status_code == 200
    assert "spreadsheetml" in response.headers["content-type"]


def test_predict_file_rejects_unsupported_format():
    response = client.post("/predict/file", files={"file": ("elements.txt", "bad", "text/plain")})
    assert response.status_code == 400
