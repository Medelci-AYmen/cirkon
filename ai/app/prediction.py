"""Prediction and aggregation helpers."""

import pandas as pd

from app.config import FEATURES


def predict_elements(model, elements: list[dict]) -> list[float]:
    frame = pd.DataFrame(elements, columns=FEATURES)
    predictions = model.predict(frame)
    return [max(0.0, float(value)) for value in predictions]


def aggregate_predictions(elements: list[dict], predictions: list[float]) -> dict:
    frame = pd.DataFrame(elements)
    frame["predicted_waste_mass_t"] = predictions
    by_material = frame.groupby("WasteFraction", dropna=False)["predicted_waste_mass_t"].sum()
    by_ewc = frame.groupby("EWCCode", dropna=False)["predicted_waste_mass_t"].sum()
    return {
        "predictions": [
            {"element_index": index, "predicted_waste_mass_t": value}
            for index, value in enumerate(predictions)
        ],
        "total_predicted_mass_t": float(sum(predictions)),
        "by_material": {str(key): float(value) for key, value in by_material.items()},
        "by_ewc_code": {str(key): float(value) for key, value in by_ewc.items()},
        "elements_analyzed": len(elements),
        "unit": "tonnes",
    }
