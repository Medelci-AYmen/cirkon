import pandas as pd

from app.config import CATEGORICAL_FEATURES, NUMERIC_FEATURES
from app.modeling import clean_features, make_random_forest_pipeline
from app.model_loader import load_model
from app.prediction import predict_elements


def test_random_forest_pipeline_handles_missing_and_unknown_categories():
    rows = []
    for index in range(12):
        row = {name: f"category-{index % 3}" for name in CATEGORICAL_FEATURES}
        row.update({name: float(index + 1) for name in NUMERIC_FEATURES})
        rows.append(row)
    frame = pd.DataFrame(rows)
    frame.loc[0, "WasteFraction"] = None
    frame.loc[0, "CalculatedVolume_m3"] = None
    X = clean_features(frame)
    y = pd.Series([float(index) for index in range(len(frame))])
    # Keep this focused smoke test within restricted Windows test sandboxes;
    # the production parameter remains n_jobs=-1 as requested.
    model = make_random_forest_pipeline().set_params(model__n_jobs=1).fit(X, y)

    unseen = frame.iloc[[0]].copy()
    unseen.loc[:, "WasteFraction"] = "category-never-seen"
    prediction = model.predict(clean_features(unseen))
    assert len(prediction) == 1
    assert prediction[0] >= 0


def test_saved_model_loads_and_predicts():
    element = {name: "test-category" for name in CATEGORICAL_FEATURES}
    element.update({name: 1.0 for name in NUMERIC_FEATURES})
    prediction = predict_elements(load_model(), [element])
    assert len(prediction) == 1
    assert prediction[0] >= 0
