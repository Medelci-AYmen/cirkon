"""Reusable training and evaluation helpers shared by the notebooks."""

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.base import BaseEstimator, RegressorMixin, TransformerMixin
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from app.config import CATEGORICAL_FEATURES, FEATURES, NUMERIC_FEATURES

RANDOM_FOREST_PARAMS = {
    "n_estimators": 300, "max_depth": 15, "min_samples_split": 5,
    "min_samples_leaf": 2, "random_state": 42, "n_jobs": -1,
}
CATBOOST_PARAMS = {
    "iterations": 500, "depth": 6, "learning_rate": 0.05,
    "loss_function": "RMSE", "random_seed": 42, "verbose": False,
}


def validate_frame(frame: pd.DataFrame, include_target: bool = False) -> None:
    required = FEATURES + (["Target_Synthetic_DemolitionWasteMass_t"] if include_target else [])
    missing = [column for column in required if column not in frame.columns]
    if missing:
        raise ValueError(f"Colonnes obligatoires manquantes: {missing}")


def clean_features(frame: pd.DataFrame, features=None) -> pd.DataFrame:
    """Select only approved predictors; preserve NaNs for the model pipeline."""
    validate_frame(frame)
    selected = list(features or FEATURES)
    invalid = [column for column in selected if column not in FEATURES]
    if invalid:
        raise ValueError(f"Variables explicatives non autorisées: {invalid}")
    result = frame.loc[:, selected].copy()
    for column in NUMERIC_FEATURES:
        if column not in selected:
            continue
        result[column] = pd.to_numeric(result[column], errors="coerce")
    for column in CATEGORICAL_FEATURES:
        if column not in selected:
            continue
        result[column] = result[column].astype("string").fillna("__MISSING__").astype(str)
    return result


def _onehot_preprocessor(features):
    numeric_features = [column for column in NUMERIC_FEATURES if column in features]
    categorical_features = [column for column in CATEGORICAL_FEATURES if column in features]
    transformers = []
    if numeric_features:
        transformers.append(("numeric", Pipeline([
            ("imputer", SimpleImputer(strategy="median", keep_empty_features=True))
        ]), numeric_features))
    if categorical_features:
        transformers.append(("categorical", Pipeline([
            ("imputer", SimpleImputer(strategy="constant", fill_value="__MISSING__")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]), categorical_features))
    return ColumnTransformer(transformers)


def make_random_forest_pipeline(params=None, features=None) -> Pipeline:
    selected = list(features or FEATURES)
    settings = {**RANDOM_FOREST_PARAMS, **(params or {})}
    return Pipeline([("preprocess", _onehot_preprocessor(selected)),
                     ("model", RandomForestRegressor(**settings))])


def make_extra_trees_pipeline(params=None, features=None) -> Pipeline:
    selected = list(features or FEATURES)
    settings = {"n_estimators": 300, "max_depth": 15, "min_samples_split": 5,
                "min_samples_leaf": 2, "max_features": 1.0,
                "random_state": 42, "n_jobs": -1, **(params or {})}
    return Pipeline([("preprocess", _onehot_preprocessor(selected)),
                     ("model", ExtraTreesRegressor(**settings))])


def make_linear_mass_pipeline() -> Pipeline:
    """OLS baseline with BIM-mass feature selection included in the artifact."""
    select_mass = ColumnTransformer(
        [("bim_mass", "passthrough", ["BIM_EstimatedMass_t"])],
        remainder="drop",
        verbose_feature_names_out=False,
    )
    return Pipeline([("select_mass", select_mass), ("model", LinearRegression())])


def make_catboost_pipeline(params=None, features=None) -> Pipeline:
    try:
        from catboost import CatBoostRegressor
    except ImportError as exc:
        raise RuntimeError("CatBoost n'est pas installé. Installez requirements.txt.") from exc
    # CatBoost handles numeric NaNs natively. Categorical NaNs are replaced in clean_features.
    selected = list(features or FEATURES)
    settings = {**CATBOOST_PARAMS, **(params or {})}
    categorical = [column for column in CATEGORICAL_FEATURES if column in selected]
    return Pipeline([("prepare", _FrameCleaner(selected)), ("model", CatBoostRegressor(
        **settings, cat_features=categorical,
    ))])


class _FrameCleaner(BaseEstimator, TransformerMixin):
    """Pickleable sklearn-compatible transformer retaining the DataFrame columns."""
    def __init__(self, features=None):
        self.features = features

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        return clean_features(X, getattr(self, "features", None))


class BIMMassBaseline(BaseEstimator, RegressorMixin):
    """Transparent deterministic baseline: predict the supplied BIM mass unchanged."""
    def fit(self, X, y=None):
        if "BIM_EstimatedMass_t" not in X:
            raise ValueError("BIM_EstimatedMass_t est requis pour cette baseline")
        return self

    def predict(self, X):
        return np.maximum(np.asarray(X["BIM_EstimatedMass_t"], dtype=float), 0.0)


def regression_metrics(y_true, y_pred) -> dict:
    # The API exposes physical masses, which cannot be negative.
    y_pred = np.maximum(np.asarray(y_pred, dtype=float), 0.0)
    return {
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "r2": float(r2_score(y_true, y_pred)),
    }


def metrics_by_category(y_true, y_pred, categories) -> pd.DataFrame:
    y_pred = np.maximum(np.asarray(y_pred, dtype=float), 0.0)
    table = pd.DataFrame({"actual": y_true, "predicted": y_pred, "category": categories})
    table["absolute_error"] = np.abs(table["actual"] - table["predicted"])
    return table.groupby("category", dropna=False).agg(
        count=("absolute_error", "size"), mae=("absolute_error", "mean")
    ).sort_values("count", ascending=False).reset_index()
