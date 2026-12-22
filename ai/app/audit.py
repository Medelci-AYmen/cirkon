"""Reproducible diagnostics and validation-only model experiments."""

from __future__ import annotations

import json
from pathlib import Path
import shutil

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.inspection import permutation_importance

from app.config import CATEGORICAL_FEATURES, FEATURES, NUMERIC_FEATURES, TARGET
from app.modeling import (
    BIMMassBaseline,
    CATBOOST_PARAMS,
    RANDOM_FOREST_PARAMS,
    clean_features,
    make_catboost_pipeline,
    make_extra_trees_pipeline,
    make_linear_mass_pipeline,
    make_random_forest_pipeline,
    regression_metrics,
)


def _evaluate(name, model, X_train, y_train, X_val, y_val, params, kind, features):
    model.fit(X_train, y_train)
    prediction = np.maximum(np.asarray(model.predict(X_val), dtype=float), 0.0)
    return {
        "name": name,
        "model": model,
        "kind": kind,
        "params": params,
        "features": list(features),
        "metrics": regression_metrics(y_val, prediction),
        "validation_prediction": prediction,
    }


def _write_data_audit(splits: dict[str, pd.DataFrame], output: Path) -> dict:
    all_rows = pd.concat([df.assign(_split=name) for name, df in splits.items()], ignore_index=True)
    rows = []
    for name, frame in splits.items():
        rows.append({
            "split": name,
            "rows": len(frame),
            "complete_duplicate_rows": int(frame.duplicated().sum()),
            "unique_sample_ids": int(frame["Sample_ID"].nunique()) if "Sample_ID" in frame else None,
            "missing_cells": int(frame.isna().sum().sum()),
            "unique_feature_patterns": int(frame[FEATURES].drop_duplicates().shape[0]),
            "target_median_t": float(frame[TARGET].median()),
            "target_p99_t": float(frame[TARGET].quantile(.99)),
            "target_max_t": float(frame[TARGET].max()),
            "max_BIM_mass_t": float(frame["BIM_EstimatedMass_t"].max()),
            "max_volume_m3": float(frame["CalculatedVolume_m3"].max()),
        })
    summary = pd.DataFrame(rows)
    mass_from_volume = all_rows["CalculatedVolume_m3"] * all_rows["Density_kg_m3"] / 1000.0
    mass_error = all_rows["BIM_EstimatedMass_t"] - mass_from_volume
    relative_mass_error = mass_error.abs() / all_rows["BIM_EstimatedMass_t"].abs().clip(lower=1e-12)
    all_rows["target_to_bim_mass_ratio"] = all_rows[TARGET] / all_rows["BIM_EstimatedMass_t"].replace(0, np.nan)
    material_factors = all_rows.groupby("WasteFraction")["target_to_bim_mass_ratio"].agg(
        count="count", mean="mean", std="std", min="min", max="max"
    ).reset_index()
    factor_profiles = pd.concat({
        column: all_rows.groupby(column, dropna=False)["target_to_bim_mass_ratio"].agg(
            count="count", mean="mean", std="std", min="min", max="max"
        )
        for column in ["WasteFraction", "ReusePotential", "RecyclingPotential", "CircularPotential", "IsRecyclable"]
    }, names=["feature", "category"]).reset_index()
    numeric_corr = all_rows[NUMERIC_FEATURES + [TARGET]].corr(numeric_only=True)
    numeric_columns = NUMERIC_FEATURES + [TARGET]
    numeric_distribution = pd.concat({
        split: frame[numeric_columns].describe(percentiles=[.01, .05, .25, .5, .75, .95, .99]).T
        for split, frame in splits.items()
    }, names=["split", "feature"]).reset_index()
    train_limits = {}
    outlier_rows = []
    for column in numeric_columns:
        q1, q3 = splits["train"][column].quantile([.25, .75])
        iqr = q3 - q1
        lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        train_limits[column] = {"lower_iqr": float(lower), "upper_iqr": float(upper)}
        for split, frame in splits.items():
            outside = (frame[column] < lower) | (frame[column] > upper)
            outlier_rows.append({"split": split, "feature": column, "train_iqr_lower": lower,
                                 "train_iqr_upper": upper, "outside_count": int(outside.sum()),
                                 "outside_share": float(outside.mean())})
    numeric_outliers = pd.DataFrame(outlier_rows)
    category_rows_by_split = []
    for split, frame in splits.items():
        for column in CATEGORICAL_FEATURES:
            counts = frame[column].fillna("__MISSING__").value_counts(dropna=False)
            for category, count in counts.items():
                category_rows_by_split.append({
                    "split": split, "feature": column, "category": str(category),
                    "count": int(count), "share": float(count / len(frame)),
                })
    category_distribution = pd.DataFrame(category_rows_by_split)
    category_rows = []
    for column in CATEGORICAL_FEATURES:
        counts = all_rows.groupby(["_split", column], dropna=False).size().rename("count").reset_index()
        for split, part in counts.groupby("_split"):
            rare = part[part["count"] < 10]
            category_rows.append({
                "split": split, "feature": column,
                "modalities": int(part[column].nunique(dropna=False)),
                "modalities_below_10": int(len(rare)),
                "rows_in_modalities_below_10": int(rare["count"].sum()),
            })
    id_overlaps = {}
    for left, right in [("train", "validation"), ("train", "test"), ("validation", "test")]:
        id_overlaps[f"{left}_{right}_shared_sample_ids"] = int(
            len(set(splits[left]["Sample_ID"]) & set(splits[right]["Sample_ID"]))
        )
    pattern_overlaps = {}
    pattern_sets = {name: set(map(tuple, frame[FEATURES].astype(str).to_numpy())) for name, frame in splits.items()}
    for left, right in [("train", "validation"), ("train", "test"), ("validation", "test")]:
        pattern_overlaps[f"{left}_{right}_shared_feature_patterns"] = int(len(pattern_sets[left] & pattern_sets[right]))
    diagnostics = {
        "rows_total": int(len(all_rows)),
        "missing_cells_total": int(all_rows.isna().sum().sum()),
        "full_duplicate_rows_total": int(all_rows.duplicated(subset=FEATURES + [TARGET]).sum()),
        "bim_mass_formula_relative_error_max": float(relative_mass_error.max()),
        "bim_mass_formula_rows_within_1pct": int((relative_mass_error <= .01).sum()),
        "feature_pattern_unique_total": int(all_rows[FEATURES].drop_duplicates().shape[0]),
        "ifc_building_element_part_rows": int((all_rows["IfcEntity"] == "IfcBuildingElementPart").sum()),
        "ifc_building_element_part_share": float((all_rows["IfcEntity"] == "IfcBuildingElementPart").mean()),
        "sample_id_overlaps": id_overlaps,
        "feature_pattern_overlaps": pattern_overlaps,
        "target_bim_mass_ratio_mean": float(all_rows["target_to_bim_mass_ratio"].mean()),
        "target_bim_mass_ratio_min": float(all_rows["target_to_bim_mass_ratio"].min()),
        "target_bim_mass_ratio_max": float(all_rows["target_to_bim_mass_ratio"].max()),
        "target_bim_mass_correlation": float(all_rows[[TARGET, "BIM_EstimatedMass_t"]].corr().iloc[0, 1]),
        "target_target_values": {
            str(k): float(v) for k, v in all_rows[TARGET].quantile([.5, .9, .95, .99, 1]).items()
        },
        "rare_categories": category_rows,
        "target_ratio_by_material": material_factors.to_dict(orient="records"),
        "train_iqr_limits": train_limits,
        "numeric_outlier_counts": numeric_outliers.to_dict(orient="records"),
        "numeric_correlations": numeric_corr.to_dict(),
        "no_parent_child_keys": True,
    }
    with pd.ExcelWriter(output / "dataset_audit.xlsx", engine="openpyxl") as writer:
        summary.to_excel(writer, sheet_name="split_summary", index=False)
        material_factors.to_excel(writer, sheet_name="target_mass_ratio", index=False)
        factor_profiles.to_excel(writer, sheet_name="factor_by_category", index=False)
        numeric_corr.to_excel(writer, sheet_name="numeric_correlations")
        pd.DataFrame(category_rows).to_excel(writer, sheet_name="rare_categories", index=False)
        numeric_distribution.to_excel(writer, sheet_name="numeric_distributions", index=False)
        numeric_outliers.to_excel(writer, sheet_name="train_iqr_outliers", index=False)
        category_distribution.to_excel(writer, sheet_name="category_counts", index=False)
    (output / "dataset_audit.json").write_text(json.dumps(diagnostics, indent=2, ensure_ascii=False), encoding="utf-8")
    return diagnostics


def _native_rf_importance(model, features):
    names = model.named_steps["preprocess"].get_feature_names_out()
    values = model.named_steps["model"].feature_importances_
    result = {}
    for feature in features:
        result[feature] = float(sum(
            value for name, value in zip(names, values)
            if name.split("__", 1)[-1] == feature or name.split("__", 1)[-1].startswith(feature + "_")
        ))
    return result


def run_audit_experiments(root: str | Path) -> dict:
    """Run data audit and all model selection on validation; evaluate test once at the end."""
    root = Path(root).resolve()
    data_dir, artifacts = root / "data", root / "artifacts"
    artifacts.mkdir(exist_ok=True)
    plots = artifacts / "plots"
    plots.mkdir(exist_ok=True)
    splits = {name: pd.read_csv(data_dir / f"{name}.csv") for name in ["train", "validation", "test"]}
    train, validation, test = splits["train"], splits["validation"], splits["test"]
    X_train, y_train = clean_features(train), train[TARGET]
    X_val, y_val = clean_features(validation), validation[TARGET]

    dataset_diagnostics = _write_data_audit(splits, artifacts)

    # Baselines and controlled validation experiments.
    experiments: list[dict] = []
    specs: dict[str, dict] = {}

    def save(result):
        experiments.append({"model": result["name"], **result["metrics"]})
        specs[result["name"]] = result
        return result

    # E: direct BIM-mass rule and a train-only fitted linear regression on BIM mass.
    mass_rule = np.maximum(validation["BIM_EstimatedMass_t"].to_numpy(dtype=float), 0.0)
    mass_rule_metrics = regression_metrics(y_val, mass_rule)
    experiments.append({"model": "Baseline: prédiction = BIM_EstimatedMass_t", **mass_rule_metrics})
    specs["Baseline: prédiction = BIM_EstimatedMass_t"] = {
        "kind": "mass_rule", "params": {}, "features": ["BIM_EstimatedMass_t"],
        "metrics": mass_rule_metrics, "model": None,
    }
    linear = make_linear_mass_pipeline()
    linear_result = _evaluate(
        "Baseline: régression linéaire masse BIM", linear,
        X_train, y_train, X_val, y_val,
        {}, "linear", ["BIM_EstimatedMass_t"],
    )
    save(linear_result)

    rf_grid = [
        {"n_estimators": 300, "max_depth": 15, "min_samples_split": 5, "min_samples_leaf": 2, "max_features": 1.0},
        {"n_estimators": 500, "max_depth": 20, "min_samples_split": 5, "min_samples_leaf": 2, "max_features": .8},
        {"n_estimators": 500, "max_depth": None, "min_samples_split": 5, "min_samples_leaf": 3, "max_features": .8},
        {"n_estimators": 300, "max_depth": 10, "min_samples_split": 5, "min_samples_leaf": 4, "max_features": 1.0},
        {"n_estimators": 600, "max_depth": 20, "min_samples_split": 10, "min_samples_leaf": 2, "max_features": .7},
        {"n_estimators": 400, "max_depth": 12, "min_samples_split": 10, "min_samples_leaf": 5, "max_features": .8},
    ]
    rf_results = []
    for index, params in enumerate(rf_grid):
        name = "RandomForest baseline" if index == 0 else f"RandomForest réglage {index}"
        result = _evaluate(name, make_random_forest_pipeline(params=params), X_train, y_train, X_val, y_val,
                           params, "random_forest", FEATURES)
        rf_results.append(save(result))
    best_rf = min(rf_results, key=lambda row: (row["metrics"]["mae"], row["metrics"]["rmse"]))

    cat_grid = [
        {"iterations": 500, "depth": 6, "learning_rate": .05, "loss_function": "RMSE", "random_seed": 42, "verbose": False, "l2_leaf_reg": 3},
        {"iterations": 300, "depth": 4, "learning_rate": .05, "loss_function": "RMSE", "random_seed": 42, "verbose": False, "l2_leaf_reg": 3},
        {"iterations": 500, "depth": 6, "learning_rate": .03, "loss_function": "RMSE", "random_seed": 42, "verbose": False, "l2_leaf_reg": 5},
        {"iterations": 700, "depth": 6, "learning_rate": .05, "loss_function": "RMSE", "random_seed": 42, "verbose": False, "l2_leaf_reg": 5},
        {"iterations": 500, "depth": 8, "learning_rate": .03, "loss_function": "RMSE", "random_seed": 42, "verbose": False, "l2_leaf_reg": 10},
        {"iterations": 700, "depth": 8, "learning_rate": .05, "loss_function": "RMSE", "random_seed": 42, "verbose": False, "l2_leaf_reg": 10},
    ]
    cat_results = []
    for index, params in enumerate(cat_grid):
        name = "CatBoost baseline" if index == 0 else f"CatBoost réglage {index}"
        result = _evaluate(name, make_catboost_pipeline(params=params), X_train, y_train, X_val, y_val,
                           params, "catboost", FEATURES)
        cat_results.append(save(result))
    best_cat = min(cat_results, key=lambda row: (row["metrics"]["mae"], row["metrics"]["rmse"]))

    extra_params = {"n_estimators": 500, "max_depth": 15, "min_samples_split": 5,
                    "min_samples_leaf": 2, "max_features": 1.0, "random_state": 42, "n_jobs": -1}
    extra = save(_evaluate("ExtraTrees baseline", make_extra_trees_pipeline(extra_params),
                           X_train, y_train, X_val, y_val, extra_params, "extra_trees", FEATURES))

    # Three feature groups, all evaluated with the best CatBoost hyperparameters from validation.
    feature_groups = {
        "Configuration 1 — toutes les variables": FEATURES,
        "Configuration 2 — masse BIM + catégories/circularité": CATEGORICAL_FEATURES + ["BIM_EstimatedMass_t"],
        "Configuration 3 — volume + densité + catégories/circularité": CATEGORICAL_FEATURES + ["CalculatedVolume_m3", "Density_kg_m3"],
    }
    feature_results = [{"configuration": "Configuration 1 — toutes les variables", **best_cat["metrics"]}]
    feature_specs = {"Configuration 1 — toutes les variables": best_cat}
    for index, (label, selected_features) in enumerate(list(feature_groups.items())[1:], start=2):
        result = _evaluate(label, make_catboost_pipeline(params=best_cat["params"], features=selected_features),
                           X_train, y_train, X_val, y_val, best_cat["params"], "catboost", selected_features)
        save(result)
        feature_specs[label] = result
        feature_results.append({"configuration": label, **result["metrics"]})

    comparison = pd.DataFrame(experiments).sort_values(["mae", "rmse"], ascending=True).reset_index(drop=True)
    comparison.to_csv(artifacts / "model_comparison.csv", index=False, encoding="utf-8-sig")
    feature_comparison = pd.DataFrame(feature_results).sort_values(["mae", "rmse"]).reset_index(drop=True)
    feature_comparison.to_csv(artifacts / "feature_configuration_comparison.csv", index=False, encoding="utf-8-sig")

    # Current native importances and validation permutation importance.
    importance_rows = []
    native_rf = _native_rf_importance(rf_results[0]["model"], FEATURES)
    native_cat = dict(zip(FEATURES, map(float, cat_results[0]["model"].named_steps["model"].get_feature_importance())))
    for model_name, result, native in [
        ("RandomForest baseline", rf_results[0], native_rf),
        ("CatBoost baseline", cat_results[0], native_cat),
        ("RandomForest tuned", best_rf, _native_rf_importance(best_rf["model"], FEATURES)),
        ("CatBoost tuned", best_cat, dict(zip(FEATURES, map(float, best_cat["model"].named_steps["model"].get_feature_importance())))),
    ]:
        permutation = permutation_importance(result["model"], X_val, y_val, n_repeats=5,
                                             random_state=42, n_jobs=1, scoring="neg_mean_absolute_error")
        for feature, native_value, perm_value in zip(FEATURES, [native[f] for f in FEATURES], permutation.importances_mean):
            importance_rows.append({"model": model_name, "feature": feature,
                                    "native_importance": float(native_value),
                                    "permutation_mae_increase_t": float(perm_value)})
    importance_table = pd.DataFrame(importance_rows)
    importance_table.to_csv(artifacts / "feature_importance.csv", index=False, encoding="utf-8-sig")

    # Select by validation only; the test set has not been predicted yet in this routine.
    selected_name = str(comparison.iloc[0]["model"])
    selected_spec = specs[selected_name]
    train_val = pd.concat([train, validation], ignore_index=True)
    y_train_val = train_val[TARGET]
    if selected_spec["kind"] == "mass_rule":
        final_model = BIMMassBaseline().fit(train_val[FEATURES], y_train_val)
        test_prediction = final_model.predict(test[FEATURES])
    elif selected_spec["kind"] == "linear":
        final_model = make_linear_mass_pipeline().fit(clean_features(train_val), y_train_val)
        test_prediction = np.maximum(final_model.predict(clean_features(test)), 0.0)
    else:
        kind, params, features = selected_spec["kind"], selected_spec["params"], selected_spec["features"]
        if kind == "random_forest":
            final_model = make_random_forest_pipeline(params=params, features=features)
        elif kind == "extra_trees":
            final_model = make_extra_trees_pipeline(params=params, features=features)
        else:
            final_model = make_catboost_pipeline(params=params, features=features)
        final_model.fit(clean_features(train_val), y_train_val)
        # One and only one prediction/evaluation pass over test after model selection.
        test_prediction = np.maximum(np.asarray(final_model.predict(clean_features(test)), dtype=float), 0.0)
    final_test_metrics = regression_metrics(test[TARGET], test_prediction)

    # IDs and row numbers are retained outside the feature matrix to prove row alignment.
    predictions = pd.DataFrame({
        "test_row_1_based": np.arange(1, len(test) + 1),
        "Sample_ID": test["Sample_ID"].to_numpy(),
        "actual_mass_t": test[TARGET].to_numpy(dtype=float),
        "predicted_mass_t": test_prediction,
        "signed_error_t_predicted_minus_actual": test_prediction - test[TARGET].to_numpy(dtype=float),
        "absolute_error_t": np.abs(test_prediction - test[TARGET].to_numpy(dtype=float)),
        "relative_error_pct_signed": (test_prediction - test[TARGET].to_numpy(dtype=float)) / test[TARGET].to_numpy(dtype=float) * 100,
        "relative_error_pct_absolute": np.abs(test_prediction - test[TARGET].to_numpy(dtype=float)) / test[TARGET].to_numpy(dtype=float) * 100,
        "WasteFraction": test["WasteFraction"].to_numpy(),
        "EWCCode": test["EWCCode"].to_numpy(),
        "CalculatedVolume_m3": test["CalculatedVolume_m3"].to_numpy(dtype=float),
        "Density_kg_m3": test["Density_kg_m3"].to_numpy(dtype=float),
        "BIM_EstimatedMass_t": test["BIM_EstimatedMass_t"].to_numpy(dtype=float),
        "IfcEntity": test["IfcEntity"].to_numpy(),
    })
    worst = predictions.sort_values("absolute_error_t", ascending=False).head(20)
    worst.to_excel(artifacts / "worst_predictions.xlsx", index=False)
    group = predictions.groupby("WasteFraction", dropna=False)
    material = group.agg(
        count=("absolute_error_t", "size"),
        mae_t=("absolute_error_t", "mean"),
        rmse_t=("signed_error_t_predicted_minus_actual", lambda values: float(np.sqrt(np.mean(np.square(values))))),
        mean_absolute_relative_error_pct=("relative_error_pct_absolute", "mean"),
        mean_bias_t=("signed_error_t_predicted_minus_actual", "mean"),
    ).reset_index().sort_values("mae_t", ascending=False)
    material["statistically_sparse_n_lt_10"] = material["count"] < 10
    material.to_excel(artifacts / "material_performance.xlsx", index=False)

    # Plot log scales keep the broad mass range visible; error plots retain full values too.
    sns.set_theme(style="whitegrid")
    fig, ax = plt.subplots(figsize=(8, 7))
    positive_floor = 1e-4
    plot_actual = np.maximum(predictions["actual_mass_t"].to_numpy(), positive_floor)
    plot_pred = np.maximum(predictions["predicted_mass_t"].to_numpy(), positive_floor)
    top_ids = set(worst["test_row_1_based"])
    is_top = predictions["test_row_1_based"].isin(top_ids).to_numpy()
    ax.scatter(plot_actual[~is_top], plot_pred[~is_top], s=18, alpha=.45, label="Autres éléments")
    ax.scatter(plot_actual[is_top], plot_pred[is_top], s=35, color="crimson", label="20 erreurs absolues les plus élevées")
    upper = max(float(plot_actual.max()), float(plot_pred.max())) * 1.2
    ax.plot([positive_floor, upper], [positive_floor, upper], "k--", label="Idéal y=x")
    ax.set(xscale="log", yscale="log", xlim=(positive_floor, upper), ylim=(positive_floor, upper),
           xlabel="Masse attendue synthétique (t)", ylabel="Masse prédite (t)",
           title=f"Test — {selected_name}; échelle log (plancher graphique {positive_floor:g} t)")
    ax.legend(); fig.tight_layout(); fig.savefig(plots / "predicted_vs_expected.png", dpi=170); plt.close(fig)

    errors = predictions["signed_error_t_predicted_minus_actual"].to_numpy()
    fig, ax = plt.subplots(figsize=(9, 5))
    ax.hist(errors, bins=80, color="#4677a8", alpha=.8)
    ax.axvline(0, color="black", linestyle="--", linewidth=1.5)
    ax.set(xlabel="Erreur signée prédite − attendue (t)", ylabel="Nombre d’éléments",
           title="Distribution complète des erreurs signées (aucune erreur retirée)")
    fig.tight_layout(); fig.savefig(plots / "signed_error_distribution_full.png", dpi=170); plt.close(fig)
    low, high = np.quantile(errors, [.01, .99])
    fig, ax = plt.subplots(figsize=(9, 5))
    ax.hist(errors, bins=70, range=(low, high), color="#4677a8", alpha=.8)
    ax.axvline(0, color="black", linestyle="--", linewidth=1.5)
    ax.set(xlabel="Erreur signée prédite − attendue (t)", ylabel="Nombre d’éléments",
           title=f"Erreurs signées zoomées (1e–99e percentile : {low:.2f} à {high:.2f} t); graphique complet séparé")
    fig.tight_layout(); fig.savefig(plots / "signed_error_distribution_zoom.png", dpi=170); plt.close(fig)

    fig, ax = plt.subplots(figsize=(10, 5))
    material.sort_values("mae_t").plot(x="WasteFraction", y="mae_t", kind="barh", ax=ax, legend=False, color="#4677a8")
    for position, (_, row) in enumerate(material.sort_values("mae_t").iterrows()):
        ax.text(row["mae_t"], position, f"  n={int(row['count'])}", va="center", fontsize=9)
    ax.set(xlabel="MAE (t)", ylabel="WasteFraction", title="MAE de test par fraction de déchets; effectif indiqué")
    fig.tight_layout(); fig.savefig(plots / "mae_by_material.png", dpi=170); plt.close(fig)

    comp_plot = comparison.copy()
    fig, axes = plt.subplots(1, 2, figsize=(15, max(5, .38 * len(comp_plot))))
    for ax, metric, title in zip(axes, ["mae", "rmse"], ["MAE validation", "RMSE validation"]):
        ordered = comp_plot.sort_values(metric)
        ax.barh(ordered["model"], ordered[metric], color="#4677a8")
        ax.set_title(title); ax.set_xlabel("tonnes")
    fig.tight_layout(); fig.savefig(plots / "model_comparison_validation.png", dpi=170); plt.close(fig)

    fig, ax = plt.subplots(figsize=(9, 6))
    shown = importance_table[importance_table["model"].isin(["RandomForest tuned", "CatBoost tuned"])]
    pivot = shown.pivot(index="feature", columns="model", values="native_importance").fillna(0)
    pivot.sort_values("CatBoost tuned").plot(kind="barh", ax=ax)
    ax.set(xlabel="Importance native (échelle propre à chaque algorithme)", ylabel="Variable",
           title="Importances natives RF / CatBoost — interprétation relative")
    fig.tight_layout(); fig.savefig(plots / "feature_importance_native.png", dpi=170); plt.close(fig)
    fig, ax = plt.subplots(figsize=(9, 6))
    perm_pivot = shown.pivot(index="feature", columns="model", values="permutation_mae_increase_t").fillna(0)
    perm_pivot.sort_values("CatBoost tuned").plot(kind="barh", ax=ax)
    ax.set(xlabel="Augmentation du MAE après permutation (t)", ylabel="Variable",
           title="Permutation importance sur validation")
    fig.tight_layout(); fig.savefig(plots / "feature_importance_permutation.png", dpi=170); plt.close(fig)

    fig, ax = plt.subplots(figsize=(10, 6))
    ordered_errors = predictions.sort_values("absolute_error_t", ascending=True)
    positions = np.arange(len(ordered_errors))
    ax.scatter(positions, ordered_errors["signed_error_t_predicted_minus_actual"], s=12, alpha=.45)
    marked = ordered_errors.tail(20)
    ax.scatter(positions[-len(marked):], marked["signed_error_t_predicted_minus_actual"], color="crimson", s=24, label="Top 20 |erreur|")
    ax.axhline(0, color="black", linestyle="--")
    ax.set_yscale("symlog", linthresh=1)
    ax.set(xlabel="Éléments test triés par erreur absolue", ylabel="Erreur signée (t, échelle symlog)",
           title="Erreurs extrêmes incluses — échelle symlog")
    ax.legend(); fig.tight_layout(); fig.savefig(plots / "extreme_errors.png", dpi=170); plt.close(fig)

    joblib.dump(final_model, artifacts / "best_model.joblib")
    params = selected_spec["params"]
    if selected_spec["kind"] == "linear":
        linear_model = final_model.named_steps["model"]
        params = {
            "feature": "BIM_EstimatedMass_t",
            "fit_intercept": True,
            "coefficient": float(linear_model.coef_[0]),
            "intercept": float(linear_model.intercept_),
        }
    algorithm_names = {
        "linear": "LinearRegression",
        "mass_rule": "BIMMassBaseline",
        "random_forest": "RandomForestRegressor",
        "extra_trees": "ExtraTreesRegressor",
        "catboost": "CatBoostRegressor",
    }
    metadata = {
        "model_name": "ZERO WASTE experimental demolition waste predictor",
        "algorithm": algorithm_names[selected_spec["kind"]], "selected_candidate": selected_name,
        "parameters": params, "features": selected_spec["features"],
        "validation_metrics": selected_spec["metrics"], "test_metrics": final_test_metrics,
        "target": TARGET, "unit": "tonnes", "training_rows": len(train),
        "validation_rows": len(validation), "refit_rows": len(train_val), "test_rows": len(test),
        "scientific_warning": "Target synthétique dérivé de la masse BIM et de facteurs supposés; aucune pesée terrain. Données d’un seul bâtiment; généralisation à d’autres bâtiments non démontrée.",
        "test_used_for_selection": False,
    }
    final_metrics = {
        "selected_model": selected_name, "validation_metrics": selected_spec["metrics"],
        "test_metrics": final_test_metrics,
        "validation_comparison": comparison.to_dict(orient="records"),
        "feature_configuration_comparison": feature_comparison.to_dict(orient="records"),
        "material_performance": material.to_dict(orient="records"),
        "test_rows": len(test), "test_prediction_alignment": "predictions and Sample_ID use the unchanged test.csv row order",
    }
    (artifacts / "final_metrics.json").write_text(json.dumps(final_metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    # Keep the existing metrics path current for older clients and notebooks.
    (artifacts / "metrics.json").write_text(json.dumps(final_metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    (artifacts / "model_metadata.json").write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")
    (artifacts / "feature_names.json").write_text(json.dumps(selected_spec["features"], indent=2, ensure_ascii=False), encoding="utf-8")

    _append_final_report(artifacts / "MODEL_AUDIT_REPORT.md", selected_name, comparison,
                         feature_comparison, final_test_metrics, material, worst,
                         dataset_diagnostics, importance_table, selected_spec, params)
    return {
        "selected_model": selected_name,
        "validation_comparison": comparison,
        "feature_configuration_comparison": feature_comparison,
        "test_metrics": final_test_metrics,
        "worst_predictions": worst,
        "material_performance": material,
        "dataset_diagnostics": dataset_diagnostics,
        "feature_importance": importance_table,
    }


def _append_final_report(path, selected, comparison, feature_comparison, test_metrics,
                         material, worst, diagnostics, importance, selected_spec, params):
    text = path.read_text(encoding="utf-8") if path.exists() else "# Rapport d’audit ZERO WASTE\n"
    text = text.split("\n## Résultats après audit et expérimentations\n")[0]
    top = worst.iloc[0]
    if selected_spec["kind"] == "linear":
        detail = (f"Le pipeline déployé est `{selected_spec['kind']}` : masse = "
                  f"{params['coefficient']:.9f} × masse BIM {params['intercept']:+.9f} t, "
                  "avec prédictions planchées à zéro.")
    else:
        detail = f"Le pipeline déployé est `{selected_spec['kind']}` avec paramètres `{json.dumps(params, ensure_ascii=False)}`."
    importance_cat = importance[importance["model"] == "CatBoost tuned"].sort_values("native_importance", ascending=False).head(5)
    lines = [
        "\n## Résultats après audit et expérimentations\n",
        f"\nLe meilleur candidat selon MAE puis RMSE de validation est **{selected}**. La recherche a porté sur 6 réglages Random Forest, 6 CatBoost, ExtraTrees, une règle masse BIM, une régression linéaire masse BIM et trois configurations de variables. Le test n’a pas participé à la sélection.\n",
        f"\n{detail}\n",
        "\n### Comparaison sur validation\n\n| Modèle | MAE (t) | RMSE (t) | R² |\n|---|---:|---:|---:|\n",
    ]
    for _, row in comparison.iterrows():
        lines.append(f"| {row['model']} | {row['mae']:.4f} | {row['rmse']:.4f} | {row['r2']:.4f} |\n")
    lines += ["\n### Comparaison des groupes de variables (CatBoost réglé sur validation)\n\n| Configuration | MAE (t) | RMSE (t) | R² |\n|---|---:|---:|---:|\n"]
    for _, row in feature_comparison.iterrows():
        lines.append(f"| {row['configuration']} | {row['mae']:.4f} | {row['rmse']:.4f} | {row['r2']:.4f} |\n")
    lines += [
        f"\n### Test final\n\nMAE **{test_metrics['mae']:.4f} t**, RMSE **{test_metrics['rmse']:.4f} t**, R² **{test_metrics['r2']:.4f}** pour 614 éléments. Cette unique évaluation finale est effectuée après le choix sur validation.\n",
        f"\nLa pire erreur finale est Sample_ID {int(top['Sample_ID'])}: attendu {top['actual_mass_t']:.4f} t, prédit {top['predicted_mass_t']:.4f} t, erreur signée {top['signed_error_t_predicted_minus_actual']:.4f} t ({top['relative_error_pct_signed']:.2f} %).\n",
        "\n### Performance par matériau\n\n| WasteFraction | n | MAE (t) | RMSE (t) | MAPE (%) | Biais (t) |\n|---|---:|---:|---:|---:|---:|\n",
    ]
    for _, row in material.iterrows():
        suffix = " — effectif trop faible" if row["statistically_sparse_n_lt_10"] else ""
        lines.append(f"| {row['WasteFraction']}{suffix} | {int(row['count'])} | {row['mae_t']:.4f} | {row['rmse_t']:.4f} | {row['mean_absolute_relative_error_pct']:.2f} | {row['mean_bias_t']:.4f} |\n")
    lines += ["\n### Importance et liens entre variables\n\nLes importances natives ne sont pas comparables directement entre familles d’algorithmes. La permutation importance sur validation est fournie dans `feature_importance.csv`. Les principales importances natives CatBoost réglé sont : "]
    lines.append(", ".join(f"{row.feature} ({row.native_importance:.3f})" for row in importance_cat.itertuples()) + ".\n")
    lines += [
        "\nLe target / masse BIM varie selon les observations et matériaux, mais reste proche de la masse BIM (rapport moyen ",
        f"{diagnostics['target_bim_mass_ratio_mean']:.4f}; corrélation {diagnostics['target_bim_mass_correlation']:.6f}). Le fichier du générateur n’existe pas; cette analyse de ratio ne remplace pas la formule source. Les variables volume, densité et masse sont quasi déterministement liées.\n",
        "\nLes MAPE peuvent être élevées pour des fractions dont les targets sont très proches de zéro; elles doivent être lues avec MAE, RMSE, biais et effectif, pas isolément.\n",
        "\nLe nombre élevé de profils de features répétés entre splits rend l’évaluation moins indépendante au niveau des profils, malgré l’absence de `Sample_ID` commun. Les `IfcBuildingElementPart` sont nombreux mais les CSV ne contiennent aucune clé parent/enfant; un double comptage BIM ne peut pas être confirmé ou exclu.\n",
        "\nDans le training, `WasteFraction` comprend notamment `StainlessSteelDrainageProduct` (7 lignes), `Plastic` (1) et `MixedConstructionProduct` (1); ces estimations ne permettent pas de conclusions stables pour ces matériaux.\n",
        "\nLes graphiques complets, y compris les erreurs signées extrêmes, sont dans `artifacts/plots/`. Le graphique zoomé est accompagné d’un graphique complet pour ne pas masquer les queues. `worst_predictions.xlsx` contient l’identifiant et l’ordre exact du test set, ainsi que les champs d’entrée demandés.\n",
        "\n### Recommandations\n\n- **Démonstration :** oui, en présentant le modèle comme prototype d’estimation du target synthétique et en montrant les erreurs extrêmes.\n",
        "- **Usage réel / quantités chantier :** non. Il faut des masses pesées de plusieurs bâtiments et des splits/groupes par bâtiment avant toute revendication terrain.\n",
        "- Documenter la formule de génération du target et les facteurs utilisés; vérifier la chaîne BIM et les relations parent/partie avant agrégation des tonnages.\n",
        "- Traiter séparément les dalles hors plage du training; ne pas supprimer les observations mais collecter assez de cas à grande échelle. Les résultats de catégories rares (n<10) sont descriptifs, pas fiables statistiquement.\n",
        "- La comparaison de validation et le modèle final sont enregistrés dans `final_metrics.json`, `model_comparison.csv`, `model_metadata.json` et `best_model.joblib`.\n",
    ]
    path.write_text(text + "".join(lines), encoding="utf-8")
