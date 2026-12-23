"""Génère des bâtiments SIMULÉS et entraîne un modèle ML de démonstration.

Source des moyennes : Cha et al. 2017 (doi:10.3390/ijerph14101216), tableaux 1 et 3.
La dispersion autour des moyennes (RATE_SIGMA, AREA_SIGMA) est NOTRE hypothèse :
l'étude ne la publie pas. Les scores mesurent donc seulement la capacité à retrouver
nos propres règles de simulation.
Usage (depuis ai/) : python -m training.train_simulated_model
"""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.simulated_model import FEATURES, MATERIALS, MODEL_PATH, REPORT_PATH

OUTPUT = Path(__file__).resolve().parents[1] / "data" / "simulated" / "SIMULATED_buildings.csv"
SEED, N_BUILDINGS, RATE_SIGMA, AREA_SIGMA = 42, 1200, 0.20, 0.40

# structure, murs, usage, nombre, surface totale (m²), puis kg/m² dans l'ordre de MATERIALS.
# Types « OTHERS » et murs mixtes ou en terre exclus. « - » dans l'étude = 0.
TYPES = [
    ("reinforced_concrete", "brick", "mixed", 16, 3519, [783.8, 31.0, 825.3, 64.8, 2.1, 12.7, 17.7, 34.7, 69.9, 0, 0.9, 0.0]),
    ("reinforced_concrete", "brick", "residential", 12, 1895, [580.5, 29.9, 933.3, 80.4, 4.4, 9.5, 28.8, 25.2, 12.1, 0.3, 1.6, 0.4]),
    ("masonry", "brick", "mixed", 8, 931, [540.9, 13.3, 880.1, 272.4, 6.3, 17.1, 15.6, 23.5, 24.1, 0.2, 3.7, 0]),
    ("masonry", "brick", "residential", 73, 7950, [447.6, 46.0, 824.1, 185.1, 11.6, 16.0, 15.2, 19.6, 13.5, 1.0, 1.9, 2.0]),
    ("block", "block", "mixed", 3, 296, [155.4, 580.5, 15.2, 134.0, 0, 16.7, 1.3, 6.9, 7.8, 0, 1.2, 0]),
    ("block", "block", "residential", 127, 9311, [104.8, 464.0, 11.9, 220.2, 69.1, 23.6, 5.8, 4.7, 8.3, 7.7, 1.6, 4.9]),
    ("wood", "brick", "mixed", 2, 135, [0, 116.2, 427.3, 187.5, 55.6, 23.1, 0.4, 0, 10.9, 0, 1.1, 0]),
    ("wood", "brick", "residential", 19, 1948, [35.9, 92.0, 316.3, 189.7, 64.2, 30.5, 1.8, 1.6, 13.4, 0.0, 1.1, 0.1]),
    ("wood", "block", "residential", 33, 3324, [26.8, 292.9, 103.1, 214.0, 57.8, 22.7, 7.2, 1.2, 7.9, 3.6, 2.2, 0.1]),
    ("reinforced_concrete", "brick", "mixed", 8, 1394, [544.4, 21.7, 711.6, 73.7, 0, 9.5, 29.6, 32.7, 0, 2.1, 0, 23.2]),
    ("reinforced_concrete", "block", "mixed", 7, 1823, [537.0, 923.5, 6.5, 29.9, 11.2, 13.1, 32.7, 55.8, 0, 2.4, 0, 5.9]),
    ("reinforced_concrete", "block", "residential", 25, 6501, [558.1, 832.2, 8.1, 22.1, 7.3, 9.6, 39.8, 57.1, 0, 1.0, 0, 2.0]),
    ("block", "block", "residential", 41, 3609, [253.9, 456.8, 8.7, 44.4, 57.7, 44.9, 54.6, 27.4, 0, 1.1, 8.1, 47.6]),
]


def simulate() -> pd.DataFrame:
    rng = np.random.default_rng(SEED)
    weights = np.array([row[3] for row in TYPES], dtype=float)
    rows = []
    for index in rng.choice(len(TYPES), size=N_BUILDINGS, p=weights / weights.sum()):
        structure, wall, usage, count, area, rates = TYPES[index]
        # -sigma²/2 : le bruit log-normal conserve la moyenne publiée.
        gfa = area / count * rng.lognormal(-AREA_SIGMA**2 / 2, AREA_SIGMA)
        noisy = np.array(rates) * rng.lognormal(-RATE_SIGMA**2 / 2, RATE_SIGMA, len(rates))
        rows.append([structure, wall, usage, round(gfa, 1), *noisy.round(2)])
    frame = pd.DataFrame(rows, columns=FEATURES + MATERIALS)
    frame.insert(0, "data_origin", "SIMULATED")
    return frame


class TypeAverage:
    """Référence : moyenne d'entraînement par structure, murs et usage."""

    KEYS = ["structure", "wall_material", "usage"]

    def fit(self, X, y):
        self.table = pd.concat([X[self.KEYS], y], axis=1).groupby(self.KEYS).mean()
        return self

    def predict(self, X):
        return self.table.loc[list(X[self.KEYS].itertuples(index=False, name=None))].to_numpy()


def _preprocess():
    return ColumnTransformer([
        ("category", OneHotEncoder(handle_unknown="ignore"), FEATURES[:3]),
        ("area", StandardScaler(), FEATURES[3:]),
    ])


def main() -> None:
    frame = simulate()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(OUTPUT, index=False)
    X_train, X_test, y_train, y_test = train_test_split(
        frame[FEATURES], frame[MATERIALS], test_size=0.25, random_state=SEED)
    models = {
        "Moyenne par type (sans ML)": TypeAverage(),
        "Ridge": make_pipeline(_preprocess(), Ridge()),
        "Random Forest": make_pipeline(_preprocess(), RandomForestRegressor(
            n_estimators=100, max_depth=6, min_samples_leaf=5, random_state=SEED, n_jobs=2)),
    }
    comparison = {}
    for name, model in models.items():
        rates = np.maximum(model.fit(X_train, y_train).predict(X_test), 0)
        actual = y_test.sum(axis=1).to_numpy()
        comparison[name] = {
            "mae_total_kg_m2": float(np.abs(rates.sum(axis=1) - actual).mean()),
            "mape_total_pct": float((np.abs(rates.sum(axis=1) - actual) / actual).mean() * 100),
            "mae_per_material_kg_m2": float(np.abs(rates - y_test.to_numpy()).mean()),
        }
    joblib.dump(models["Random Forest"].set_params(randomforestregressor__n_jobs=1), MODEL_PATH, compress=3)
    report = {
        "model_name": "SIMULATED building waste model (Random Forest)",
        "model_version": "0.1.0-simulated",
        "data_origin": "SIMULATED",
        "source": "Cha et al. 2017, doi:10.3390/ijerph14101216, tableaux 1 et 3",
        "assumptions": {"rate_sigma": RATE_SIGMA, "area_sigma": AREA_SIGMA, "seed": SEED},
        "buildings": N_BUILDINGS,
        "gfa_range_m2": [float(X_train.iloc[:, 3].min()), float(X_train.iloc[:, 3].max())],
        "warning": "Scores calculés sur des données simulées : ils ne mesurent pas une précision réelle.",
        "comparison": comparison,
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
