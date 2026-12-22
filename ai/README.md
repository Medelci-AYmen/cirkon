# ZERO WASTE — module IA de prédiction

Prototype Python indépendant pour estimer, à partir des caractéristiques d’éléments BIM, une masse potentielle de déchets de démolition en tonnes. Le service ne contient que l’inférence IA et n’implémente ni comptes, ni base de données, ni fonctions métier du site.

## Limites scientifiques

La cible `Target_Synthetic_DemolitionWasteMass_t` est synthétique : elle a été générée à partir de la masse BIM et de facteurs de déchets supposés. Les données ne contiennent pas de mesures de déchets réellement collectés ou pesés. Toutes les lignes proviennent d’un seul bâtiment. Les scores mesurent la reproduction de cette cible synthétique sur les splits fournis et ne prouvent pas une généralisation à d’autres bâtiments. Le modèle est donc un prototype expérimental, pas une estimation terrain validée.

## Structure

```text
data/                    train.csv, validation.csv, test.csv (à fournir)
notebooks/               exploration, entraînement, évaluation
app/                     schémas, pipeline, chargement et API FastAPI
artifacts/               modèle et métadonnées générés par le notebook 03
tests/                   tests automatisés des endpoints
```

Les trois fichiers doivent être placés sous `data/` et contenir respectivement les splits déjà préparés. Le projet ne crée ni ne modifie de split.

## Installation

Python 3.11 est recommandé. Depuis la racine :

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Pour l’exécution de notebooks, JupyterLab est inclus. Lancez `jupyter lab` depuis la racine. Les imports `app.*` supposent que la racine du dépôt est le répertoire courant.

## Notebooks et entraînement

Exécuter dans l’ordre :

1. `notebooks/01_data_exploration.ipynb` inspecte les dimensions, valeurs manquantes, doublons, distributions, valeurs extrêmes, catégories rares et écarts entre splits. Les outliers sont signalés, pas retirés.
2. `notebooks/02_model_training.ipynb` compare Random Forest et CatBoost sur le training et validation. Le test n’est pas utilisé.
3. `notebooks/03_model_evaluation.ipynb` et 4. `notebooks/04_model_audit_experiments.ipynb` conservent les évaluations antérieures du projet et leurs diagnostics test. Elles n’ont pas servi au tuning/sélection sur test, mais le test a donc déjà été consulté historiquement.
5. `notebooks/05_final_model_evaluation.ipynb` est le protocole final : compare les quatre modèles et le baseline de facteur moyen par matériau sur validation, fixe le choix et ne lit le test qu’après cette sélection, pour une prédiction finale du candidat retenu.

Sur les splits actuels, le protocole final sélectionne une régression linéaire à une variable (`BIM_EstimatedMass_t`) parce qu’elle bat nettement les modèles d’arbres sur validation. Cela reflète surtout la construction du target synthétique; ce résultat n’est pas une preuve de qualité sur les déchets réels.

Variables d’entrée autorisées :

- Catégorielles : `IfcEntity`, `WasteFraction`, `EWCCode`, `WASTEieObjectClass`, `WASTEieClassCode`, `ConnectionType`, `ReusePotential`, `RecyclingPotential`, `CircularPotential`.
- Numériques : `CalculatedVolume_m3`, `Density_kg_m3`, `BIM_EstimatedMass_t`, `ExpectedServiceLife_years`, `IsRecyclable`.

Dans les CSV fournis, les trois colonnes `ReusePotential`, `RecyclingPotential` et `CircularPotential` sont des libellés textuels (par exemple `Low`, `Medium`, `High`, `RECYCLE`), bien qu’elles aient été décrites comme numériques dans le cahier des charges. Elles sont gardées comme catégories : aucune échelle numérique n’est inventée.

Les identifiants (`Sample_ID`, `GlobalId`, `STEP_ID`) et la cible ne sont pas des prédicteurs. Random Forest utilise imputation et OneHotEncoder dans un pipeline avec catégories inconnues ignorées. CatBoost conserve ses catégories natives. Après le notebook 05, le modèle API est `artifacts/final_model.pkl` (copie de compatibilité `best_model.joblib`), avec les sorties `final_model_comparison.csv`, `test_predictions.csv`, `top_20_errors.csv`, `final_evaluation_report.md` et `model_metadata.json`. `best_model_previous.joblib` conserve le CatBoost de l’évaluation antérieure.

## API

Après génération de `artifacts/final_model.pkl` :

```powershell
uvicorn app.main:app --reload
```

Documentation interactive : <http://127.0.0.1:8000/docs>. `/health` précise si le modèle est chargé. Sans artefact, le service démarre mais les prédictions répondent 503.
Après avoir remplacé le modèle avec un notebook, redémarrer Uvicorn pour vider le cache du modèle chargé.

Le modèle final ne requiert que `BIM_EstimatedMass_t`; les autres champs BIM sont facultatifs. Les quantités numériques fournies doivent être finies et non négatives; la densité doit être strictement positive et `IsRecyclable` dans `[0, 1]`. Si volume et densité sont fournis avec la masse, l’API rejette un écart supérieur à 5 % ou 0,01 t entre `volume × densité / 1000` et la masse BIM. Les catégories sont des chaînes libres : une catégorie inconnue ne fait pas planter le serveur. La réponse contient le nom/version du modèle, un avertissement cible synthétique et un avertissement d’extrapolation lorsque la masse sort de la plage d’entraînement.

### `GET /health`

Réponse : `{"status":"ok","model_loaded":true}` lorsqu’un artefact est disponible.

### `GET /model/info`

Retourne le nom/algorithme, les champs d’entrée, la cible, l’unité, les métriques disponibles et l’avertissement scientifique.

### `GET /model/feature-importance`

Retourne les importances natives et permutation produites par le notebook d’audit. Les importances natives RF/CatBoost sont propres à chaque algorithme; elles ne doivent pas être comparées entre échelles.

### `POST /predict`

```json
{
  "IfcEntity": "IfcWall", "WasteFraction": "Concrete", "EWCCode": "17 01 01",
  "WASTEieObjectClass": "Wall", "WASTEieClassCode": "WALL", "ConnectionType": "monolithic",
  "ReusePotential": "Medium", "RecyclingPotential": "High", "CircularPotential": "RECYCLE",
  "CalculatedVolume_m3": 2.0, "Density_kg_m3": 2400.0, "BIM_EstimatedMass_t": 4.8,
  "ExpectedServiceLife_years": 50, "IsRecyclable": 1
}
```

Réponse (forme) : `{"predicted_waste_mass_t":0.0,"unit":"tonnes","model_name":"...","model_version":"1.0.0","warning":"...","extrapolation_warning":null}`. La valeur `0.0` n’est qu’un exemple de schéma.

### `POST /predict/batch`

Corps : `{"elements":[{...élément BIM...},{...}]}`. Retourne une prédiction indexée pour chaque élément, le total, les sommes par `WasteFraction`, par `EWCCode`, et le nombre d’éléments.

### `POST /predict/file`

Envoyer un CSV ou Excel avec les 14 colonnes d’entrée, sans colonne cible, en multipart sous le champ `file`. Le fichier de sortie téléchargé est CSV par défaut. Ajouter le paramètre de requête `output_format=xlsx` pour un classeur Excel. Les colonnes additionnelles du fichier sont conservées dans le résultat. Les colonnes manquantes, numériques invalides, fichiers illisibles et formats non pris en charge donnent une réponse 4xx explicite.

Exemple curl :

```powershell
curl.exe -X POST "http://127.0.0.1:8000/predict/file?output_format=csv" -F "file=@elements.csv" -o predictions.csv
```

## Tests

```powershell
pytest -q
```

Les tests API substituent un petit faux prédicteur pour vérifier le contrat HTTP indépendamment des artefacts réels. Pour vérifier les métriques du vrai modèle, exécuter les notebooks avec les données fournies.
