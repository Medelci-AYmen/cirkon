# ZERO WASTE — évaluation finale du modèle

## Protocole et limites

Les fichiers train/validation/test d’origine ont été conservés (2 863 / 613 / 614 lignes). Le preprocessing des modèles est ajusté sur train seulement pendant la comparaison validation; le candidat retenu est réentraîné sur train+validation avant son unique évaluation test finale. Le test n’a pas servi au tuning ni au choix de modèle. Il a toutefois déjà été inspecté dans les rapports antérieurs du projet pour diagnostiquer un ancien CatBoost; nous ne le qualifions donc pas d’inconnu historiquement. Toutes les lignes viennent d’un seul bâtiment et le target est synthétique, pas une pesée terrain.

`Sample_ID` et la cible sont exclus des prédicteurs. La masse BIM est une variable autorisée mais le target est presque une transformation de cette masse : ce lien structurel interdit d’interpréter les scores comme une prédiction indépendante de déchets réels. La formule source exacte de génération du target n’est pas présente dans le dépôt.

Le MAPE est calculé uniquement lorsque la cible absolue est ≥ 0.1 t; l’effectif et la couverture sont enregistrés.

## Comparaison validation (seule base de sélection)

| Modèle | MAE t | RMSE t | R² | MdAE t | MAPE % (≥0,1 t) | n MAPE | MAE macro matériau t | RMSE macro matériau t | pire MAE matériau t |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Linear Regression (BIM mass) | 0.2941 | 2.6364 | 0.999808 | 0.0038 | 1.98 | 242 | 0.1629 | 0.6836 | 1.1305 |
| Material-specific mean factor baseline | 0.2949 | 2.7198 | 0.999796 | 0.0007 | 1.79 | 242 | 0.1489 | 0.6851 | 1.1436 |
| Direct BIM mass baseline | 0.4992 | 4.5746 | 0.999423 | 0.0025 | 4.19 | 242 | 0.2762 | 1.1829 | 1.9266 |
| CatBoost (initial parameters) | 2.4622 | 50.8881 | 0.928585 | 0.0186 | 17.64 | 242 | 1.3411 | 12.7361 | 9.5308 |
| Random Forest (initial parameters) | 2.4693 | 51.6652 | 0.926387 | 0.0007 | 2.20 | 242 | 1.2106 | 12.7741 | 9.6328 |

Le modèle sélectionné est **Linear Regression (BIM mass)** selon MAE puis RMSE, avec performances par matériau et complexité comme diagnostics/tie-break.

Les métriques globales sont des agrégats pondérés par le nombre d’éléments; les métriques macro par matériau donnent le même poids à chaque fraction.

## Test final du candidat sélectionné

MAE **0.08127 t**, RMSE **1.39927 t**, R² **0.999870**, médiane erreur absolue **0.00850 t**. MAPE (cible ≥ 0,1 t) **3.19 %**, calculé sur 232 éléments.

La plus grande erreur finale est Sample_ID 3693: facteur synthétique récupéré 0.99045, masse BIM 2706.75600 t, target 2680.91731 t, prédiction 2646.39046 t, erreur signée -34.52685 t. Ce facteur est à comparer à sa distribution par matériau dans `synthetic_factor_by_material_and_split.csv`; aucune ligne n’est retirée.


Pour ce béton armé, le facteur vaut 1.21 écart-type au-dessus de la moyenne training du matériau (0.97482); il reste dans l’intervalle observé en training [0.94101, 0.99853]. Le facteur est élevé mais pas hors distribution pour ce matériau. Dans les top-20 erreurs de validation, le haut de la distribution des facteurs comprend : CatBoost (initial parameters): facteur moyen 0.99065, erreur absolue max 1257.59 t; Random Forest (initial parameters): facteur moyen 0.99137, erreur absolue max 1275.85 t. Les erreurs géantes des arbres sont donc associées à la queue des facteurs et aux masses hors plage, sans anomalie de facteur démontrée.

## Résultats par matériau sur le test final

| Matériau | n | MAE t | RMSE t | biais t | MAPE % éligible | n MAPE |
|---|---:|---:|---:|---:|---:|---:|
| Aluminium | 100 | 0.00984 | 0.01106 | -0.00984 | 3.62 | 7 |
| Glass (effectif rare) | 7 | 0.00639 | 0.00834 | -0.00549 | 3.09 | 7 |
| ReinforcedConcrete | 157 | 0.29181 | 2.76695 | -0.22483 | 1.74 | 147 |
| ResinScreed | 19 | 0.05337 | 0.09034 | 0.02909 | 2.24 | 6 |
| StainlessSteel | 185 | 0.00332 | 0.00352 | -0.00332 | n/a | 0 |
| StainlessSteelDrainageProduct (effectif rare) | 2 | 0.03137 | 0.03151 | 0.03137 | 1.42 | 2 |
| Steel | 144 | 0.00947 | 0.01206 | -0.00841 | 6.69 | 63 |

## Facteur synthétique et comportement pratique

Le baseline matière utilise uniquement les rapports target/masse du training; fallback global training = 0.949769. Les facteurs recovered sont fournis par split et matériau. Les erreurs par quantile de facteur permettent de vérifier si les grands résidus suivent des facteurs inhabituels.

La masse BIM maximale observée dans train est 1583.346 t. Les essais de comportement couvrent 0,001 t, 0,05 t, 1 t, le maximum d’entraînement et deux fois ce maximum; à masse identique, Steel, ReinforcedConcrete et Glass sont aussi comparés. Les prédictions négatives sont planchées à zéro; les masses hors plage restent des extrapolations, pas des prédictions validées.

## Décision

**Démonstration : oui**, comme estimateur du target synthétique avec version 1.0.0, limites visibles et avertissement dans l’API. **Usage réel : non**. Les résultats ne se transfèrent pas à des déchets pesés ni à un autre bâtiment. Il faut obtenir la formule source du target, des pesées terrain sur plusieurs bâtiments, des clés parent/partie BIM, puis une validation groupée par bâtiment.

Note d’historique : un ancien CatBoost avait un RMSE test de 46.628 t dans le rapport de projet précédent. Cette comparaison historique n’a pas servi à sélectionner le modèle final ici.
