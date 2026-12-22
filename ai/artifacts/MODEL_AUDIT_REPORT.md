# ZERO WASTE — audit initial du modèle (avant nouvelles expériences)

**État audité :** modèle CatBoost entraîné et artefacts existants, avant l’ajout des diagnostics d’erreurs extrêmes et des nouvelles recherches de paramètres. Les fichiers source des trois splits n’ont pas été modifiés.

## Architecture et protocole existants

- Les notebooks `01_data_exploration.ipynb`, `02_model_training.ipynb` et `03_model_evaluation.ipynb` chargent séparément `train.csv`, `validation.csv` et `test.csv`. Les dimensions sont bien 2 863, 613 et 614 lignes.
- Le pipeline final sauvegardé est un CatBoostRegressor (500 itérations, profondeur 6, taux d’apprentissage 0,05) enveloppé dans un pipeline qui conserve les catégories natives. Random Forest applique imputation numérique et OneHotEncoder avec `handle_unknown="ignore"`.
- Le choix initial est fait sur MAE puis RMSE de validation. Le notebook 03 réentraîne ensuite sur train + validation et appelle une fois `predict(X_test)`. Les lignes de `X_test` gardent l’ordre de `test`; `y_test` et les catégories de matériau viennent du même DataFrame. Il n’y a pas de mélange ou de tri entre ces opérations. L’ancienne version ne persistait toutefois pas un tableau d’erreurs avec `Sample_ID`, ce qui rendait l’inspection manuelle des correspondances plus difficile.
- Les artefacts initiaux indiquent CatBoost. Validation : MAE 2,462 t, RMSE 50,888 t, R² 0,9286. Test : MAE 2,061 t, RMSE 46,628 t, R² 0,8552. Le gain de validation par rapport à Random Forest est faible : MAE 2,469 t et RMSE 51,665 t pour RF.
- Le code source du générateur du target n’est pas présent dans le dépôt. Le CSV ne contient pas de colonne de facteur synthétique exploitable. La formule exacte ne peut donc pas être certifiée à partir du code fourni.

## Constat sur les données

- Les trois splits ont zéro valeur manquante et zéro ligne dupliquée complète. `Sample_ID` est unique dans chaque split et ses ensembles sont disjoints entre train, validation et test.
- Les prédicteurs sont souvent répétés : 463 combinaisons distinctes dans train (2 400 lignes répétées), 200 dans validation (413 répétitions) et 191 dans test (423 répétitions). Il existe aussi 145 combinaisons communes train/validation, 144 train/test et 94 validation/test. Ce ne sont pas des doublons d’ID, mais cela signifie que les splits aléatoires ne sont pas indépendants au niveau des profils de caractéristiques.
- Le schéma observé diffère de la description initiale : `ReusePotential`, `RecyclingPotential` et `CircularPotential` sont des libellés textuels. Ils sont correctement traités comme catégories, sans leur inventer une échelle numérique.
- La relation `CalculatedVolume_m3 × Density_kg_m3 / 1000` est respectée par `BIM_EstimatedMass_t` sur les 4 090 lignes à la précision flottante (erreur relative maximale observée ≈ 1,4×10⁻¹⁴). Les trois grandeurs ne constituent donc pas trois sources indépendantes d’information.
- `IfcBuildingElementPart` représente 2 353 lignes sur 4 090. Le dataset ne contient ni GlobalId, ni identifiant parent/enfant, ni relation spatiale permettant de vérifier si une partie et son parent portent des quantités qui se chevauchent. Le risque de double comptage à l’agrégation BIM reste non résolu.
- Le target est extrêmement asymétrique : médiane 0,0627 t, 99e percentile 48,89 t et maximum 2 784,58 t. Son ratio avec la masse BIM est concentré entre 0,851 et 0,999 (moyenne ≈ 0,950); la corrélation avec la masse BIM est presque parfaite. Cela indique que le target est essentiellement une transformation de la masse BIM dans ces données, mais n’établit pas la formule de génération.

## Première anomalie d’erreur extrême

Sur le test, `Sample_ID=3693` est le plus gros résidu du modèle existant : masse attendue 2 680,917 t, prédiction 1 525,649 t, erreur signée (prédite − attendue) −1 155,268 t, erreur relative −43,09 %. Le volume est 1 082,7024 m³, la densité 2 500 kg/m³ et la masse BIM 2 706,756 t; la relation volume × densité est cohérente. C’est un élément `IfcSlab` de `ReinforcedConcrete` / EWC `17 01 01`.

Ce cas dépasse largement les maxima du training (masse BIM 1 583,346 t, volume 633,3384 m³, target 1 532,367 t). Le modèle arbre extrapole donc mal vers une échelle absente du training. Ce n’est pas, à ce stade, une preuve d’erreur de données. Le validation contient aussi des dalles jusqu’à 2 812,981 t, ce qui doit être pris en compte dans le diagnostic.

## Conclusion de l’audit initial

Le protocole de test initial respecte la séparation des splits, mais l’évaluation est dominée par une très longue queue et le test contient des masses BIM hors plage du training. MAE et RMSE racontent des histoires différentes; les erreurs par matériau initiales ne donnent pas RMSE, biais et erreur relative. Les scores actuels décrivent la reproduction d’un target synthétique d’un seul bâtiment, pas une performance sur déchets mesurés.

**Étape suivante :** examiner systématiquement les 20 plus grandes erreurs, établir les baselines mathématiques et comparer les modèles/réglages sur validation seulement. Le test restera réservé à une seule évaluation finale du modèle sélectionné.

## Résultats après audit et expérimentations

Le meilleur candidat selon MAE puis RMSE de validation est **Baseline: régression linéaire masse BIM**. La recherche a porté sur 6 réglages Random Forest, 6 CatBoost, ExtraTrees, une règle masse BIM, une régression linéaire masse BIM et trois configurations de variables. Le test n’a pas participé à la sélection.

Le pipeline déployé est `linear` : masse = 0.977704497 × masse BIM -0.017050828 t, avec prédictions planchées à zéro.

### Comparaison sur validation

| Modèle | MAE (t) | RMSE (t) | R² |
|---|---:|---:|---:|
| Baseline: régression linéaire masse BIM | 0.2941 | 2.6364 | 0.9998 |
| Baseline: prédiction = BIM_EstimatedMass_t | 0.4992 | 4.5746 | 0.9994 |
| ExtraTrees baseline | 2.3586 | 51.0642 | 0.9281 |
| Configuration 2 — masse BIM + catégories/circularité | 2.4523 | 51.0294 | 0.9282 |
| CatBoost réglage 3 | 2.4560 | 50.8423 | 0.9287 |
| CatBoost baseline | 2.4622 | 50.8881 | 0.9286 |
| Configuration 3 — volume + densité + catégories/circularité | 2.4656 | 50.8347 | 0.9287 |
| RandomForest baseline | 2.4693 | 51.6652 | 0.9264 |
| RandomForest réglage 1 | 2.4704 | 51.6874 | 0.9263 |
| CatBoost réglage 5 | 2.4726 | 50.9715 | 0.9284 |
| CatBoost réglage 2 | 2.5069 | 51.2940 | 0.9274 |
| CatBoost réglage 1 | 2.5320 | 50.9539 | 0.9284 |
| RandomForest réglage 2 | 2.5651 | 52.4139 | 0.9242 |
| RandomForest réglage 4 | 2.5840 | 52.3367 | 0.9245 |
| CatBoost réglage 4 | 2.6368 | 51.8255 | 0.9259 |
| RandomForest réglage 3 | 2.6651 | 53.1042 | 0.9222 |
| RandomForest réglage 5 | 2.7738 | 53.7165 | 0.9204 |

### Comparaison des groupes de variables (CatBoost réglé sur validation)

| Configuration | MAE (t) | RMSE (t) | R² |
|---|---:|---:|---:|
| Configuration 2 — masse BIM + catégories/circularité | 2.4523 | 51.0294 | 0.9282 |
| Configuration 1 — toutes les variables | 2.4560 | 50.8423 | 0.9287 |
| Configuration 3 — volume + densité + catégories/circularité | 2.4656 | 50.8347 | 0.9287 |

### Test final

MAE **0.0813 t**, RMSE **1.3993 t**, R² **0.9999** pour 614 éléments. Cette unique évaluation finale est effectuée après le choix sur validation.

La pire erreur finale est Sample_ID 3693: attendu 2680.9173 t, prédit 2646.3905 t, erreur signée -34.5268 t (-1.29 %).

### Performance par matériau

| WasteFraction | n | MAE (t) | RMSE (t) | MAPE (%) | Biais (t) |
|---|---:|---:|---:|---:|---:|
| ReinforcedConcrete | 157 | 0.2918 | 2.7669 | 3.20 | -0.2248 |
| ResinScreed | 19 | 0.0534 | 0.0903 | 23.58 | 0.0291 |
| StainlessSteelDrainageProduct — effectif trop faible | 2 | 0.0314 | 0.0315 | 1.42 | 0.0314 |
| Aluminium | 100 | 0.0098 | 0.0111 | 58.49 | -0.0098 |
| Steel | 144 | 0.0095 | 0.0121 | 41.72 | -0.0084 |
| Glass — effectif trop faible | 7 | 0.0064 | 0.0083 | 3.09 | -0.0055 |
| StainlessSteel | 185 | 0.0033 | 0.0035 | 100.00 | -0.0033 |

### Importance et liens entre variables

Les importances natives ne sont pas comparables directement entre familles d’algorithmes. La permutation importance sur validation est fournie dans `feature_importance.csv`. Les principales importances natives CatBoost réglé sont : BIM_EstimatedMass_t (63.947), CalculatedVolume_m3 (36.034), ExpectedServiceLife_years (0.006), Density_kg_m3 (0.005), ReusePotential (0.004).

Le target / masse BIM varie selon les observations et matériaux, mais reste proche de la masse BIM (rapport moyen 0.9497; corrélation 0.999913). Le fichier du générateur n’existe pas; cette analyse de ratio ne remplace pas la formule source. Les variables volume, densité et masse sont quasi déterministement liées.

Les MAPE peuvent être élevées pour des fractions dont les targets sont très proches de zéro; elles doivent être lues avec MAE, RMSE, biais et effectif, pas isolément.

Le nombre élevé de profils de features répétés entre splits rend l’évaluation moins indépendante au niveau des profils, malgré l’absence de `Sample_ID` commun. Les `IfcBuildingElementPart` sont nombreux mais les CSV ne contiennent aucune clé parent/enfant; un double comptage BIM ne peut pas être confirmé ou exclu.

Dans le training, `WasteFraction` comprend notamment `StainlessSteelDrainageProduct` (7 lignes), `Plastic` (1) et `MixedConstructionProduct` (1); ces estimations ne permettent pas de conclusions stables pour ces matériaux.

Les graphiques complets, y compris les erreurs signées extrêmes, sont dans `artifacts/plots/`. Le graphique zoomé est accompagné d’un graphique complet pour ne pas masquer les queues. `worst_predictions.xlsx` contient l’identifiant et l’ordre exact du test set, ainsi que les champs d’entrée demandés.

### Recommandations

- **Démonstration :** oui, en présentant le modèle comme prototype d’estimation du target synthétique et en montrant les erreurs extrêmes.
- **Usage réel / quantités chantier :** non. Il faut des masses pesées de plusieurs bâtiments et des splits/groupes par bâtiment avant toute revendication terrain.
- Documenter la formule de génération du target et les facteurs utilisés; vérifier la chaîne BIM et les relations parent/partie avant agrégation des tonnages.
- Traiter séparément les dalles hors plage du training; ne pas supprimer les observations mais collecter assez de cas à grande échelle. Les résultats de catégories rares (n<10) sont descriptifs, pas fiables statistiquement.
- La comparaison de validation et le modèle final sont enregistrés dans `final_metrics.json`, `model_comparison.csv`, `model_metadata.json` et `best_model.joblib`.
