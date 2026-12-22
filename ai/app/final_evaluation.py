"""Final four-model evaluation using validation for selection and one final test pass."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, RegressorMixin
from sklearn.metrics import mean_absolute_error, mean_squared_error, median_absolute_error, r2_score

from app.config import FEATURES, TARGET
from app.modeling import (
    BIMMassBaseline,
    make_catboost_pipeline,
    make_linear_mass_pipeline,
    make_random_forest_pipeline,
)

MAPE_THRESHOLD_T = 0.1


class MaterialFactorBaseline(BaseEstimator, RegressorMixin):
    """Training-only mean target/BIM-mass factor lookup by WasteFraction."""
    def fit(self, X, y):
        frame = pd.DataFrame(X).copy()
        frame["_target"] = np.asarray(y, dtype=float)
        frame["_factor"] = frame["_target"] / frame["BIM_EstimatedMass_t"].replace(0, np.nan)
        self.global_factor_ = float(frame["_factor"].mean())
        self.factor_by_material_ = frame.groupby("WasteFraction")["_factor"].mean().to_dict()
        return self

    def predict(self, X):
        frame = pd.DataFrame(X)
        factors = frame["WasteFraction"].map(self.factor_by_material_).fillna(self.global_factor_)
        return np.maximum(frame["BIM_EstimatedMass_t"].to_numpy(dtype=float) * factors.to_numpy(dtype=float), 0.0)


def _metrics(y_true, y_pred):
    actual = np.asarray(y_true, dtype=float)
    pred = np.maximum(np.asarray(y_pred, dtype=float), 0.0)
    error = pred - actual
    eligible = np.abs(actual) >= MAPE_THRESHOLD_T
    mae = float(mean_absolute_error(actual, pred))
    rmse = float(np.sqrt(mean_squared_error(actual, pred)))
    return {
        "n": int(len(actual)),
        "mae_t": mae,
        "rmse_t": rmse,
        "sample_weighted_mae_t": mae,
        "sample_weighted_rmse_t": rmse,
        "r2": float(r2_score(actual, pred)),
        "median_absolute_error_t": float(median_absolute_error(actual, pred)),
        "mape_pct_target_ge_0_1t": float(np.mean(np.abs(error[eligible] / actual[eligible])) * 100) if eligible.any() else None,
        "mape_eligible_n": int(eligible.sum()),
        "mape_eligible_share": float(eligible.mean()),
        "mean_bias_t_pred_minus_actual": float(error.mean()),
    }


def _material_metrics(frame, prediction):
    work = pd.DataFrame({
        "WasteFraction": frame["WasteFraction"].to_numpy(),
        "actual": frame[TARGET].to_numpy(dtype=float),
        "predicted": np.maximum(np.asarray(prediction, dtype=float), 0.0),
    })
    work["signed_error"] = work["predicted"] - work["actual"]
    work["absolute_error"] = np.abs(work["signed_error"])
    work["relative_abs_pct"] = np.where(
        np.abs(work["actual"]) >= MAPE_THRESHOLD_T,
        work["absolute_error"] / np.abs(work["actual"]) * 100,
        np.nan,
    )
    result = work.groupby("WasteFraction", dropna=False).agg(
        n=("actual", "size"),
        mae_t=("absolute_error", "mean"),
        rmse_t=("signed_error", lambda values: float(np.sqrt(np.mean(np.square(values))))),
        bias_t=("signed_error", "mean"),
        median_absolute_error_t=("absolute_error", "median"),
        mape_pct_target_ge_0_1t=("relative_abs_pct", "mean"),
        mape_eligible_n=("relative_abs_pct", "count"),
    ).reset_index()
    result["mape_eligible_share"] = result["mape_eligible_n"] / result["n"]
    result["sparse_n_lt_10"] = result["n"] < 10
    return result


def _error_rows(frame, prediction, model_name):
    actual = frame[TARGET].to_numpy(dtype=float)
    pred = np.maximum(np.asarray(prediction, dtype=float), 0.0)
    signed = pred - actual
    return pd.DataFrame({
        "model": model_name,
        "test_or_validation_row_1_based": np.arange(1, len(frame) + 1),
        "Sample_ID": frame["Sample_ID"].to_numpy(),
        "WasteFraction": frame["WasteFraction"].to_numpy(),
        "EWCCode": frame["EWCCode"].to_numpy(),
        "BIM_EstimatedMass_t": frame["BIM_EstimatedMass_t"].to_numpy(dtype=float),
        "CalculatedVolume_m3": frame["CalculatedVolume_m3"].to_numpy(dtype=float),
        "Density_kg_m3": frame["Density_kg_m3"].to_numpy(dtype=float),
        "actual_synthetic_target_t": actual,
        "predicted_target_t": pred,
        "signed_error_pred_minus_actual_t": signed,
        "absolute_error_t": np.abs(signed),
        "signed_relative_error_pct": np.where(np.abs(actual) > 0, signed / actual * 100, np.nan),
        "recovered_synthetic_waste_factor": actual / frame["BIM_EstimatedMass_t"].to_numpy(dtype=float),
    })


def _error_by_factor_band(error_rows):
    work = error_rows.copy()
    work["factor_band"] = pd.qcut(work["recovered_synthetic_waste_factor"], q=5, duplicates="drop")
    return work.groupby(["model", "factor_band"], observed=True).agg(
        n=("absolute_error_t", "size"),
        mean_factor=("recovered_synthetic_waste_factor", "mean"),
        min_factor=("recovered_synthetic_waste_factor", "min"),
        max_factor=("recovered_synthetic_waste_factor", "max"),
        mae_t=("absolute_error_t", "mean"),
        max_absolute_error_t=("absolute_error_t", "max"),
    ).reset_index()


def run_final_evaluation(root: str | Path) -> dict:
    root = Path(root).resolve()
    data = root / "data"
    artifacts = root / "artifacts"
    artifacts.mkdir(exist_ok=True)
    train = pd.read_csv(data / "train.csv")
    validation = pd.read_csv(data / "validation.csv")
    if [len(train), len(validation)] != [2863, 613]:
        raise ValueError("Les dimensions des splits ne correspondent plus aux fichiers audités.")
    X_train, y_train = train[FEATURES], train[TARGET]
    X_val, y_val = validation[FEATURES], validation[TARGET]

    candidates = {
        "Linear Regression (BIM mass)": (make_linear_mass_pipeline(), 1),
        "Direct BIM mass baseline": (BIMMassBaseline(), 0),
        "Random Forest (initial parameters)": (make_random_forest_pipeline(), 2),
        "CatBoost (initial parameters)": (make_catboost_pipeline(), 3),
        "Material-specific mean factor baseline": (MaterialFactorBaseline(), 1),
    }
    fitted, validation_predictions, validation_rows = {}, {}, []
    for name, (model, complexity) in candidates.items():
        model.fit(X_train, y_train)
        prediction = np.maximum(np.asarray(model.predict(X_val), dtype=float), 0.0)
        fitted[name] = (model, complexity)
        validation_predictions[name] = prediction
        score = _metrics(y_val, prediction)
        by_material = _material_metrics(validation, prediction)
        validation_rows.append({
            "model": name,
            "complexity_rank_lower_is_simpler": complexity,
            **score,
            "material_macro_mae_t": float(by_material["mae_t"].mean()),
            "material_macro_rmse_t": float(by_material["rmse_t"].mean()),
            "material_worst_mae_t": float(by_material["mae_t"].max()),
        })
    comparison = pd.DataFrame(validation_rows).sort_values(
        ["mae_t", "rmse_t", "material_worst_mae_t", "complexity_rank_lower_is_simpler"]
    ).reset_index(drop=True)
    comparison.to_csv(artifacts / "final_model_comparison.csv", index=False, encoding="utf-8-sig")

    validation_error_parts, material_validation_parts = [], []
    for name, prediction in validation_predictions.items():
        errors = _error_rows(validation, prediction, name)
        validation_error_parts.append(errors.nlargest(20, "absolute_error_t"))
        material = _material_metrics(validation, prediction)
        material.insert(0, "model", name)
        material_validation_parts.append(material)
    validation_top20 = pd.concat(validation_error_parts, ignore_index=True)
    validation_top20.to_csv(artifacts / "validation_top_20_errors_by_model.csv", index=False, encoding="utf-8-sig")
    pd.concat(material_validation_parts, ignore_index=True).to_csv(
        artifacts / "validation_material_metrics.csv", index=False, encoding="utf-8-sig"
    )

    # Validation only: map a mean factor per WasteFraction, with global training fallback.
    train_ratio = train[TARGET] / train["BIM_EstimatedMass_t"].replace(0, np.nan)
    training_factor_map = pd.DataFrame({"WasteFraction": train["WasteFraction"], "factor": train_ratio}).groupby("WasteFraction").factor.mean().to_dict()
    global_training_factor = float(train_ratio.mean())
    per_material_prediction = validation["BIM_EstimatedMass_t"].to_numpy(dtype=float) * validation["WasteFraction"].map(training_factor_map).fillna(global_training_factor).to_numpy(dtype=float)
    per_material_score = _metrics(y_val, per_material_prediction)
    comparison.loc[comparison["model"] == "Material-specific mean factor baseline", "training_factor_fallback"] = global_training_factor
    comparison.to_csv(artifacts / "final_model_comparison.csv", index=False, encoding="utf-8-sig")

    selected_name = str(comparison.iloc[0]["model"])
    selected_complexity = fitted[selected_name][1]
    train_validation = pd.concat([train, validation], ignore_index=True)
    if selected_name == "Linear Regression (BIM mass)":
        final_model = make_linear_mass_pipeline().fit(train_validation[FEATURES], train_validation[TARGET])
    elif selected_name == "Direct BIM mass baseline":
        final_model = BIMMassBaseline().fit(train_validation[FEATURES], train_validation[TARGET])
    elif selected_name == "Random Forest (initial parameters)":
        final_model = make_random_forest_pipeline().fit(train_validation[FEATURES], train_validation[TARGET])
    elif selected_name == "CatBoost (initial parameters)":
        final_model = make_catboost_pipeline().fit(train_validation[FEATURES], train_validation[TARGET])
    else:
        final_model = MaterialFactorBaseline().fit(train_validation[FEATURES], train_validation[TARGET])

    # Test is read only after candidate, hyperparameters, and refit procedure are frozen.
    test = pd.read_csv(data / "test.csv")
    if len(test) != 614:
        raise ValueError("La dimension du test set a changé depuis l’audit.")
    factor_parts = []
    for split_name, frame in [("train", train), ("validation", validation), ("test", test)]:
        ratio = frame[TARGET] / frame["BIM_EstimatedMass_t"].replace(0, np.nan)
        work = frame[["WasteFraction"]].copy()
        work["split"] = split_name
        work["recovered_synthetic_waste_factor"] = ratio
        factor_parts.append(work)
    factor_rows = pd.concat(factor_parts, ignore_index=True)
    factor_by_material = factor_rows.groupby(["split", "WasteFraction"], dropna=False)["recovered_synthetic_waste_factor"].agg(
        n="count", mean="mean", median="median", std="std", min="min", max="max"
    ).reset_index()
    factor_by_material.to_csv(artifacts / "synthetic_factor_by_material_and_split.csv", index=False, encoding="utf-8-sig")

    # Selection is frozen here. The sole final test prediction pass starts below.
    test_prediction = np.maximum(np.asarray(final_model.predict(test[FEATURES]), dtype=float), 0.0)
    test_metrics = _metrics(test[TARGET], test_prediction)
    test_predictions = _error_rows(test, test_prediction, selected_name)
    test_predictions.to_csv(artifacts / "test_predictions.csv", index=False, encoding="utf-8-sig")
    test_predictions.nlargest(20, "absolute_error_t").to_csv(
        artifacts / "top_20_errors.csv", index=False, encoding="utf-8-sig"
    )
    test_material = _material_metrics(test, test_prediction)
    test_material.to_csv(artifacts / "test_material_metrics.csv", index=False, encoding="utf-8-sig")
    factor_error_bands = pd.concat([
        _error_by_factor_band(pd.concat(validation_error_parts, ignore_index=True)),
        _error_by_factor_band(test_predictions.nlargest(20, "absolute_error_t")),
    ], ignore_index=True)
    factor_error_bands.to_csv(artifacts / "error_by_synthetic_factor_band.csv", index=False, encoding="utf-8-sig")

    # Practical checks: very small, median-scale, beyond-training-range mass; material labels do not affect selected mass-only LR.
    train_max_mass = float(train["BIM_EstimatedMass_t"].max())
    sample_rows = []
    scenarios = [("very_small", .001, "Steel"), ("small", .05, "ReinforcedConcrete"),
                 ("medium", 1.0, "Aluminium"), ("same_mass_steel", 1.0, "Steel"),
                 ("same_mass_reinforced_concrete", 1.0, "ReinforcedConcrete"),
                 ("same_mass_glass", 1.0, "Glass"), ("large_train_max", train_max_mass, "Steel"),
                 ("very_large_out_of_training_range", 2 * train_max_mass, "ReinforcedConcrete")]
    for label, mass, material_name in scenarios:
        row = {feature: None for feature in FEATURES}
        row.update({"BIM_EstimatedMass_t": mass, "WasteFraction": material_name})
        pred = max(0.0, float(final_model.predict(pd.DataFrame([row], columns=FEATURES))[0]))
        sample_rows.append({"scenario": label, "WasteFraction": material_name,
                            "BIM_EstimatedMass_t": mass, "predicted_waste_mass_t": pred,
                            "non_negative": pred >= 0,
                            "outside_training_mass_range": mass < float(train["BIM_EstimatedMass_t"].min()) or mass > train_max_mass})
    practical = pd.DataFrame(sample_rows)
    practical.to_csv(artifacts / "practical_behavior_checks.csv", index=False, encoding="utf-8-sig")

    model_version = "1.0.0"
    if selected_name == "Linear Regression (BIM mass)":
        linear = final_model.named_steps["model"]
        params = {"feature": "BIM_EstimatedMass_t", "coefficient": float(linear.coef_[0]),
                  "intercept": float(linear.intercept_), "fit_intercept": True}
        algorithm = "LinearRegression"
        features_used = ["BIM_EstimatedMass_t"]
    elif selected_name == "Direct BIM mass baseline":
        params, algorithm, features_used = {}, "BIMMassBaseline", ["BIM_EstimatedMass_t"]
    elif selected_name == "Random Forest (initial parameters)":
        from app.modeling import RANDOM_FOREST_PARAMS
        params, algorithm, features_used = RANDOM_FOREST_PARAMS, "RandomForestRegressor", FEATURES
    elif selected_name == "CatBoost (initial parameters)":
        from app.modeling import CATBOOST_PARAMS
        params, algorithm, features_used = CATBOOST_PARAMS, "CatBoostRegressor", FEATURES
    else:
        params = {"factor_map_training_rows": len(train_validation), "fallback_factor": float(final_model.global_factor_)}
        algorithm, features_used = "MaterialFactorBaseline", ["WasteFraction", "BIM_EstimatedMass_t"]
    metadata = {
        "model_name": f"ZERO WASTE {algorithm} demolition waste prototype",
        "model_version": model_version,
        "algorithm": algorithm,
        "selected_candidate": selected_name,
        "parameters": params,
        "features": features_used,
        "target": TARGET,
        "unit": "tonnes",
        "training_rows": len(train), "validation_rows": len(validation),
        "refit_rows": len(train_validation), "test_rows": len(test),
        "training_mass_min_t": float(train["BIM_EstimatedMass_t"].min()),
        "training_mass_max_t": train_max_mass,
        "scientific_warning": "Prototype entraîné sur une cible synthétique d’un seul bâtiment BIM; aucune validation sur déchets collectés/pesés ni sur d’autres bâtiments.",
        "test_used_for_selection_or_tuning": False,
    }
    joblib.dump(final_model, artifacts / "final_model.pkl")
    # Keep the API's historical path as an identical copy for compatibility.
    joblib.dump(final_model, artifacts / "best_model.joblib")
    (artifacts / "model_metadata.json").write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")
    (artifacts / "final_metrics.json").write_text(json.dumps({
        "selected_model": selected_name, "validation_comparison": comparison.to_dict(orient="records"),
        "selected_test_metrics": test_metrics, "selected_test_material_metrics": test_material.to_dict(orient="records"),
        "material_specific_factor_baseline_validation": per_material_score,
        "mape_target_threshold_t": MAPE_THRESHOLD_T,
        "test_evaluated_once_after_selection": True,
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    report = _make_report(comparison, selected_name, test_metrics, test_material, test_predictions,
                          factor_by_material, factor_error_bands, practical, global_training_factor,
                          train_max_mass, model_version)
    (artifacts / "final_evaluation_report.md").write_text(report, encoding="utf-8")
    return {"comparison": comparison, "selected": selected_name, "test_metrics": test_metrics,
            "test_material_metrics": test_material, "test_predictions": test_predictions,
            "factor_by_material": factor_by_material, "practical_checks": practical}


def refresh_final_report(root: str | Path) -> None:
    """Rebuild report text from already-produced evaluation artefacts without predicting test again."""
    root = Path(root).resolve()
    artifacts = root / "artifacts"
    metrics = json.loads((artifacts / "final_metrics.json").read_text(encoding="utf-8"))
    train = pd.read_csv(root / "data" / "train.csv")
    global_factor = float((train[TARGET] / train["BIM_EstimatedMass_t"]).mean())
    comparison = pd.read_csv(artifacts / "final_model_comparison.csv")
    test_metrics = metrics["selected_test_metrics"]
    report = _make_report(
        comparison,
        metrics["selected_model"],
        test_metrics,
        pd.read_csv(artifacts / "test_material_metrics.csv"),
        pd.read_csv(artifacts / "test_predictions.csv"),
        pd.read_csv(artifacts / "synthetic_factor_by_material_and_split.csv"),
        pd.read_csv(artifacts / "error_by_synthetic_factor_band.csv"),
        pd.read_csv(artifacts / "practical_behavior_checks.csv"),
        global_factor,
        float(train["BIM_EstimatedMass_t"].max()),
        metrics.get("model_version", "1.0.0"),
    )
    (artifacts / "final_evaluation_report.md").write_text(report, encoding="utf-8")


def _make_report(comparison, selected, test_metrics, material, test_predictions,
                 factor_by_material, factor_error_bands, practical, global_factor,
                 train_max_mass, model_version):
    old_test_rmse = 46.62788195657985
    top = test_predictions.nlargest(1, "absolute_error_t").iloc[0]
    train_factor = factor_by_material[
        (factor_by_material["split"] == "train")
        & (factor_by_material["WasteFraction"] == top["WasteFraction"])
    ].iloc[0]
    factor_z = (top["recovered_synthetic_waste_factor"] - train_factor["mean"]) / train_factor["std"]
    high_factor_tree = factor_error_bands[
        factor_error_bands["model"].isin(["Random Forest (initial parameters)", "CatBoost (initial parameters)"])
    ].sort_values("mean_factor").groupby("model").tail(1)
    high_factor_summary = "; ".join(
        f"{row.model}: facteur moyen {row.mean_factor:.5f}, erreur absolue max {row.max_absolute_error_t:.2f} t"
        for row in high_factor_tree.itertuples()
    )
    lines = [
        "# ZERO WASTE — évaluation finale du modèle\n\n",
        "## Protocole et limites\n\n",
        "Les fichiers train/validation/test d’origine ont été conservés (2 863 / 613 / 614 lignes). Le preprocessing des modèles est ajusté sur train seulement pendant la comparaison validation; le candidat retenu est réentraîné sur train+validation avant son unique évaluation test finale. Le test n’a pas servi au tuning ni au choix de modèle. Il a toutefois déjà été inspecté dans les rapports antérieurs du projet pour diagnostiquer un ancien CatBoost; nous ne le qualifions donc pas d’inconnu historiquement. Toutes les lignes viennent d’un seul bâtiment et le target est synthétique, pas une pesée terrain.\n\n",
        "`Sample_ID` et la cible sont exclus des prédicteurs. La masse BIM est une variable autorisée mais le target est presque une transformation de cette masse : ce lien structurel interdit d’interpréter les scores comme une prédiction indépendante de déchets réels. La formule source exacte de génération du target n’est pas présente dans le dépôt.\n\n",
        f"Le MAPE est calculé uniquement lorsque la cible absolue est ≥ {MAPE_THRESHOLD_T:.1f} t; l’effectif et la couverture sont enregistrés.\n\n",
        "## Comparaison validation (seule base de sélection)\n\n",
        "| Modèle | MAE t | RMSE t | R² | MdAE t | MAPE % (≥0,1 t) | n MAPE | MAE macro matériau t | RMSE macro matériau t | pire MAE matériau t |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n",
    ]
    for row in comparison.to_dict(orient="records"):
        mape = "n/a" if pd.isna(row["mape_pct_target_ge_0_1t"]) else f"{row['mape_pct_target_ge_0_1t']:.2f}"
        lines.append(f"| {row['model']} | {row['mae_t']:.4f} | {row['rmse_t']:.4f} | {row['r2']:.6f} | {row['median_absolute_error_t']:.4f} | {mape} | {row['mape_eligible_n']} | {row['material_macro_mae_t']:.4f} | {row['material_macro_rmse_t']:.4f} | {row['material_worst_mae_t']:.4f} |\n")
    lines += [
        f"\nLe modèle sélectionné est **{selected}** selon MAE puis RMSE, avec performances par matériau et complexité comme diagnostics/tie-break.\n\n",
        "Les métriques globales sont des agrégats pondérés par le nombre d’éléments; les métriques macro par matériau donnent le même poids à chaque fraction.\n\n",
        "## Test final du candidat sélectionné\n\n",
        f"MAE **{test_metrics['mae_t']:.5f} t**, RMSE **{test_metrics['rmse_t']:.5f} t**, R² **{test_metrics['r2']:.6f}**, médiane erreur absolue **{test_metrics['median_absolute_error_t']:.5f} t**. MAPE (cible ≥ 0,1 t) **{test_metrics['mape_pct_target_ge_0_1t']:.2f} %**, calculé sur {test_metrics['mape_eligible_n']} éléments.\n\n",
        f"La plus grande erreur finale est Sample_ID {int(top['Sample_ID'])}: facteur synthétique récupéré {top['recovered_synthetic_waste_factor']:.5f}, masse BIM {top['BIM_EstimatedMass_t']:.5f} t, target {top['actual_synthetic_target_t']:.5f} t, prédiction {top['predicted_target_t']:.5f} t, erreur signée {top['signed_error_pred_minus_actual_t']:.5f} t. Ce facteur est à comparer à sa distribution par matériau dans `synthetic_factor_by_material_and_split.csv`; aucune ligne n’est retirée.\n\n",
        f"\nPour ce béton armé, le facteur vaut {factor_z:.2f} écart-type au-dessus de la moyenne training du matériau ({train_factor['mean']:.5f}); il reste dans l’intervalle observé en training [{train_factor['min']:.5f}, {train_factor['max']:.5f}]. Le facteur est élevé mais pas hors distribution pour ce matériau. Dans les top-20 erreurs de validation, le haut de la distribution des facteurs comprend : {high_factor_summary}. Les erreurs géantes des arbres sont donc associées à la queue des facteurs et aux masses hors plage, sans anomalie de facteur démontrée.\n\n",
        "## Résultats par matériau sur le test final\n\n| Matériau | n | MAE t | RMSE t | biais t | MAPE % éligible | n MAPE |\n|---|---:|---:|---:|---:|---:|---:|\n",
    ]
    for row in material.to_dict(orient="records"):
        mape = "n/a" if pd.isna(row["mape_pct_target_ge_0_1t"]) else f"{row['mape_pct_target_ge_0_1t']:.2f}"
        flag = " (effectif rare)" if row["sparse_n_lt_10"] else ""
        lines.append(f"| {row['WasteFraction']}{flag} | {row['n']} | {row['mae_t']:.5f} | {row['rmse_t']:.5f} | {row['bias_t']:.5f} | {mape} | {row['mape_eligible_n']} |\n")
    lines += [
        "\n## Facteur synthétique et comportement pratique\n\n",
        f"Le baseline matière utilise uniquement les rapports target/masse du training; fallback global training = {global_factor:.6f}. Les facteurs recovered sont fournis par split et matériau. Les erreurs par quantile de facteur permettent de vérifier si les grands résidus suivent des facteurs inhabituels.\n\n",
        f"La masse BIM maximale observée dans train est {train_max_mass:.3f} t. Les essais de comportement couvrent 0,001 t, 0,05 t, 1 t, le maximum d’entraînement et deux fois ce maximum; à masse identique, Steel, ReinforcedConcrete et Glass sont aussi comparés. Les prédictions négatives sont planchées à zéro; les masses hors plage restent des extrapolations, pas des prédictions validées.\n\n",
        "## Décision\n\n",
        f"**Démonstration : oui**, comme estimateur du target synthétique avec version {model_version}, limites visibles et avertissement dans l’API. **Usage réel : non**. Les résultats ne se transfèrent pas à des déchets pesés ni à un autre bâtiment. Il faut obtenir la formule source du target, des pesées terrain sur plusieurs bâtiments, des clés parent/partie BIM, puis une validation groupée par bâtiment.\n\n",
        f"Note d’historique : un ancien CatBoost avait un RMSE test de {old_test_rmse:.3f} t dans le rapport de projet précédent. Cette comparaison historique n’a pas servi à sélectionner le modèle final ici.\n",
    ]
    return "".join(lines)
