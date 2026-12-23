# ZERO WASTE : estimation des déchets de démolition à partir d’un modèle BIM

**Rapport technique du module IA**

| | |
|---|---|
| Projet | ZERO WASTE, plateforme d’économie circulaire pour la construction en Algérie |
| Auteur(s) | *à compléter* |
| Date | 22 décembre 2026 |
| Version du modèle | 2.0.0 (facteurs par matériau) |
| État | Prototype expérimental, non validé sur des déchets réels |

## 1. Résumé

Le module lit un fichier BIM au format IFC et estime la masse de déchets de démolition, matériau par matériau.

- **Méthode retenue :** volume × densité × facteur de déchet du matériau. C’est un modèle paramétrique simple, pas un modèle de Machine Learning (ML) complexe.
- **Pourquoi ce choix :** aucune pesée réelle n’est disponible. Sur nos données, Random Forest et CatBoost font moins bien que ces calculs simples.
- **Ce qui fonctionne :** la lecture de fichiers IFC2X3 et IFC4, le calcul par matériau et le signalement des volumes incertains.
- **Limite principale :** les facteurs viennent d’une cible synthétique ou d’une hypothèse. **La précision réelle est inconnue.**

## 2. Problème et objectif

**Entrée :** un fichier IFC décrivant un bâtiment avant démolition.

**Sortie :** pour chaque matériau, une masse de déchets en tonnes, avec les hypothèses utilisées et la liste des volumes non attribués.

Le résultat est donné par matériau, car chaque filière de recyclage n’accepte que certains matériaux. Le total est la somme des matériaux.

**Hors périmètre :** la part réutilisable ou recyclable, les substances dangereuses, les réseaux (électricité, plomberie, ventilation) et le mobilier.

## 3. Données

### 3.1 Jeu de données tabulaire

| Fichier | Lignes | Usage |
|---|---:|---|
| `train.csv` | 2 863 | Calcul des facteurs |
| `validation.csv` | 613 | Comparaison des modèles |
| `test.csv` | 614 | Évaluation des versions antérieures seulement |

Chaque ligne est un élément BIM : type IFC, matériau, volume, densité, masse et attributs de circularité. La cible est `Target_Synthetic_DemolitionWasteMass_t`.

**Contrôles réalisés :** aucune valeur manquante, aucun identifiant en double, aucune masse négative.

**Défauts identifiés :**

1. **La cible est synthétique.** Elle vaut 85,1 à 99,9 % de la masse BIM. Le programme qui l’a générée n’est pas dans le dépôt.
2. **Toutes les lignes viennent d’un seul bâtiment.**
3. **Les lignes ne sont pas indépendantes :** 4 090 lignes, mais 559 profils distincts. Des profils identiques se trouvent à la fois dans l’entraînement, la validation et le test.
4. **La masse est très déséquilibrée :** le béton représente 99 % de la masse, et 124 dalles en représentent 92 %.
5. **Plusieurs variables sont redondantes :** la densité, le code déchet et la durée de vie sont constants pour chaque matériau, et la masse est exactement volume × densité.

### 3.2 Fichiers IFC

L’extraction a été essayée sur 25 fichiers IFC publics : bâtiments complets, structures seules, réseaux et objets isolés. Aucun n’est accompagné d’une mesure de déchets. Ils servent à tester la lecture, pas la précision.

### 3.3 Étude de référence

Cha et al. (2017) donnent des densités et des taux de déchets en kg/m² pour des bâtiments, surtout résidentiels, en Corée. Nous utilisons :

- leurs densités (tableau 2);
- leur hypothèse selon laquelle 100 % des matériaux deviennent des déchets;
- leurs taux par type de bâtiment (tableau 3), de 739,4 à 1 842,9 kg/m², comme contrôle de vraisemblance.

### 3.4 Données simulées

Le fichier `SIMULATED_buildings.csv` contient 1 200 bâtiments **simulés** à partir des moyennes de l’étude. La dispersion autour des moyennes est **notre hypothèse** (bruit log-normal, σ = 0,20 pour les taux et 0,40 pour les surfaces). Ces données ne sont pas utilisées dans le calcul principal.

## 4. Méthode

### 4.1 Chaîne de traitement

```text
Fichier IFC
  → sélection des éléments de construction
  → volume de chaque élément
  → matériau de chaque élément (ou de chaque couche)
  → masse = volume × densité
  → déchets = masse × facteur
  → somme par matériau, puis total
```

### 4.2 Formule

Pour un matériau *m* :

```text
D(m) = V(m) × ρ(m) / 1000 × f(m)
```

- `D(m)` : déchets estimés, en tonnes
- `V(m)` : volume total du matériau, en m³
- `ρ(m)` : densité, en kg/m³
- `f(m)` : facteur de déchet, sans unité

**Exemple** (`AC20-FZK-Haus.ifc`, béton) : 24 m³ × 2 300 / 1000 × 0,975 = **53,8 t**.

### 4.3 Extraction des volumes

- Le volume net déclaré dans l’IFC est utilisé en priorité, puis le volume brut. S’il n’y en a pas, le volume est calculé à partir de la géométrie 3D.
- Un volume déclaré supérieur à 20 m³ est comparé à la géométrie. Si l’écart dépasse un facteur 2, la géométrie l’emporte.
- Quand un assemblage est décomposé en parties, seules les parties sont comptées, pour éviter le double comptage.
- Pour un élément multicouche, le volume est réparti selon l’épaisseur des couches. Les lames d’air sont ignorées.

### 4.4 Reconnaissance des matériaux

Le nom du matériau est comparé à des expressions régulières (surtout en français, anglais et allemand, avec quelques mots néerlandais). Il s’agit de **règles écrites à la main**, pas d’un modèle appris.

Un volume n’est **jamais attribué au hasard**. Il est signalé à l’utilisateur dans cinq cas : matériau absent, nom non reconnu, répartition entre matériaux inconnue, métal modélisé comme un bloc plein, amiante possible. L’utilisateur peut alors indiquer le matériau et relancer le calcul.

### 4.5 Paramètres

| Matériau | Densité (kg/m³) | Source de la densité | Facteur | Source du facteur |
|---|---:|---|---:|---|
| Béton | 2 300 | Cha et al. | 0,975 | `train.csv` (732 lignes) |
| Acier | 7 850 | `train.csv` | 0,940 | `train.csv` (670 lignes) |
| Aluminium | 2 700 | `train.csv` | 0,942 | `train.csv` (468 lignes) |
| Verre | 2 500 | `train.csv` | 0,921 | `train.csv` (34 lignes) |
| Brique | 2 000 | Cha et al. | 1 | Hypothèse Cha et al. |
| Parpaing / bloc | 1 900 | Cha et al. | 1 | Hypothèse Cha et al. |
| Mortier / chape | 2 000 | Cha et al. | 1 | Hypothèse Cha et al. |
| Bois | 590 | Cha et al. | 1 | Hypothèse Cha et al. |
| Céramique | 2 300 | Cha et al. | 1 | Hypothèse Cha et al. |
| Plastique | 1 200 | Cha et al. | 1 | Hypothèse Cha et al. |
| Béton léger | 1 200 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |
| Plâtre | 900 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |
| Isolant | 40 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |
| Étanchéité / bitume | 1 200 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |
| Pierre naturelle | 2 700 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |
| Cuivre / bronze / laiton | 8 800 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |
| Terre / gravier | 1 800 | Valeur courante à vérifier | 1 | Hypothèse Cha et al. |

Un facteur appris est la moyenne du rapport cible / masse BIM dans `train.csv`, pour les matériaux ayant au moins 30 lignes.

## 5. Comparaison des modèles

### 5.1 Résultats sur la validation (613 éléments)

| Modèle | MAE (t) | RMSE (t) | R² |
|---|---:|---:|---:|
| Régression linéaire sur la masse BIM | 0,294 | 2,636 | 0,9998 |
| **Facteurs par matériau (retenu)** | **0,295** | **2,720** | **0,9998** |
| Masse BIM sans correction | 0,499 | 4,575 | 0,9994 |
| CatBoost (paramètres initiaux) | 2,462 | 50,888 | 0,9286 |
| Random Forest (paramètres initiaux) | 2,469 | 51,665 | 0,9264 |

### 5.2 Pourquoi ne pas retenir la régression linéaire ?

Son erreur moyenne est légèrement plus faible, mais elle a deux défauts pratiques :

- **Elle prédit 0 pour les petits éléments,** à cause de son ordonnée à l’origine négative : 225 éléments sur 613 en validation. Le modèle à facteurs n’en a aucun.
- **Elle ignore le matériau.** Une tonne de verre et une tonne de béton donnent le même résultat.

| Indicateur (validation) | Régression linéaire | Facteurs par matériau |
|---|---:|---:|
| Erreur absolue médiane (t) | 0,0038 | 0,0007 |
| Erreur relative médiane | 7,4 % | 2,0 % |
| Prédictions nulles | 225 | 0 |

### 5.3 Pourquoi les modèles à base d’arbres échouent-ils ?

Un modèle à base d’arbres prédit mal au-delà des valeurs vues à l’entraînement. Ici, la plus grande masse vaut 1 583 t dans l’entraînement et 2 813 t dans la validation. Quelques grandes dalles créent donc de très grosses erreurs.

### 5.4 Comment lire le R² de 0,9998

**Ce score ne prouve pas que le modèle est précis.** La masse BIM seule, sans aucun modèle, atteint déjà 0,9994, car la cible a été fabriquée à partir de cette masse. Le score mesure la capacité à retrouver une règle synthétique, pas à prédire des déchets réels.

Le jeu de test n’a pas été réutilisé pour la version 2.0.0, car il avait déjà été consulté pendant les essais précédents. Il n’existe donc pas de score de test indépendant pour cette version.

### 5.5 Expérience de Machine Learning sur données simulées

Un Random Forest prédit les kg/m² de 12 matériaux à partir de la structure, des murs, de l’usage et de la surface (900 bâtiments d’entraînement, 300 de test).

| Modèle | Erreur relative moyenne sur le total |
|---|---:|
| **Moyenne par type de bâtiment, sans ML** | **9,6 %** |
| Random Forest | 9,7 % |
| Ridge | 10,4 % |

Le ML n’apporte rien ici : les données simulées ne contiennent pas d’autre information que les moyennes de départ. Ce modèle reste une expérience et n’est pas affiché sur le site.

## 6. Essais sur des bâtiments IFC

| Fichier | Déchets estimés (t) | Volume identifié |
|---|---:|---:|
| `AC20-FZK-Haus` | 119,9 | 58 % |
| `AC20-Institute-Var-2` | 3 030,8 | 84 % |
| `BuildingBIMModel` | 3 218,5 | 47 % |
| `SampleBuilding` | 6 387,4 | 99,9 % |
| `SampleBimModelWebinar` | 5 155,1 | 69 % |
| `SampleStructuralModel` | 503,6 | 99 % |
| `Ifc2x3_Duplex_Architecture` | 366,2 | 48 % |
| `Ifc2x3_SampleCastle` | 1 443,5 | 77 % |
| `Ifc4_SampleHouse` | 127,8 | 76 % |

Quand le volume identifié est faible, **le total est incomplet**. Aucun de ces totaux n’a pu être comparé à une pesée.

**Exemple de sensibilité** (`AC20-FZK-Haus`) : 56,9 m³ portent le nom `Solid`, sans signification physique. Le total dépend du matériau choisi :

| Matériau choisi pour `Solid` | Total (t) | Taux (kg/m²) |
|---|---:|---:|
| Non compté | 119,9 | 496 |
| Isolant | 122,1 | 506 |
| Bois | 153,5 | 635 |
| Béton | 247,5 | 1 025 |

Seul le choix « béton » donne un taux compris dans la plage de l’étude (739 à 1 843 kg/m²). C’est un indice de vraisemblance, pas une preuve.

**Erreur détectée et corrigée :** `Ifc4_SampleHouse` déclare des volumes 1 000 fois trop grands. La première version donnait 97 550 t. Avec la vérification par la géométrie, le résultat est 127,8 t.

## 7. Limites

1. **Aucune validation réelle.** L’erreur sur un vrai chantier est inconnue.
2. **Facteurs peu fondés.** Quatre viennent d’une cible synthétique et les treize autres valent 1 par hypothèse.
3. **Pas d’intervalle de confiance.** Il n’est pas calculé, car les données ne permettent pas de le justifier.
4. **Densité du béton discutable.** Le site utilise 2 300 kg/m³, même pour du béton armé, alors que `train.csv` utilise 2 500. Le choix de 2 500 augmenterait la masse de béton de 8,7 %.
5. **Armatures souvent absentes.** Si le BIM ne modélise pas les barres d’acier, leur masse n’est pas estimée séparément.
6. **Dépendance à la qualité du BIM.** Un matériau absent ou mal nommé réduit la part identifiée.
7. **Reconnaissance limitée** aux mots prévus dans les règles. Sa précision n’a pas été mesurée sur un jeu annoté.
8. **Seuils choisis par jugement :** 20 m³ et facteur 2 pour vérifier les volumes, 10 mm pour le métal plein.
9. **Contexte algérien non représenté.** L’étude de référence est coréenne et aucun IFC algérien n’a été testé.
10. **Codes déchets européens.** Ils sont donnés à titre indicatif et doivent être vérifiés pour l’Algérie.

Le résultat ne remplace ni un diagnostic avant démolition, ni une analyse en laboratoire, ni un document réglementaire.

## 8. Améliorations prévues

1. **Collecter des pesées réelles**, avec les quantités des mêmes bâtiments. Le fichier `data/collecte/collecte_pesees.xlsx` est prêt; il ne contient pour l’instant que des exemples fictifs.
2. **Recalculer les facteurs :** `f(m) = tonnes pesées / masse prévue`, avec leur dispersion.
3. **Évaluer par bâtiment**, en testant sur des bâtiments jamais vus à l’entraînement.
4. **Revenir au ML** quand les données le permettent, en prédisant le facteur plutôt que la masse. Ordres de grandeur envisagés : 10 à 20 bâtiments pour ajuster les facteurs, 50 à 100 ou plus pour un modèle ML.
5. **Mesurer la reconnaissance des matériaux** sur un jeu annoté à la main.

## 9. Reproduire les résultats

Environnement utilisé : Python 3.11, ifcopenshell 0.9.0, scikit-learn 1.9.1, pandas 2.3.3, FastAPI 0.168.4.

Les fichiers `train.csv`, `validation.csv` et les fichiers IFC ne sont pas dans Git. Ils doivent être fournis séparément et placés dans `data/` et `data/ifc/`.

```powershell
conda create -n zerowaste python=3.11
conda activate zerowaste
cd ai
pip install -r requirements.txt
python -m training.train_factor_model
python -m training.train_simulated_model
python -m pytest -q tests
python -m uvicorn app.main:app --port 8000
```

Les 43 tests automatisés vérifient notamment la formule, la répartition par couches, l’absence de double comptage, la correction des volumes et le rejet des fichiers invalides. Ils vérifient le programme, **pas la justesse des facteurs**.

| Fichier | Rôle |
|---|---|
| `app/ifc_extraction.py` | Lecture de l’IFC et des volumes |
| `app/materials.py` | Reconnaissance des matériaux et densités |
| `app/waste_factors.py` | Modèle à facteurs |
| `app/ifc_prediction.py` | Calcul final et avertissements |
| `training/train_factor_model.py` | Calcul et validation des facteurs |
| `training/train_simulated_model.py` | Simulation et expérience ML |
| `artifacts/factor_model.json` | Facteurs et métriques de la version 2.0.0 |
| `artifacts/MODEL_AUDIT_REPORT.md` | Audit des modèles précédents |

## 10. Points à faire valider

1. Le choix d’un modèle à facteurs est-il justifié en l’absence de pesées ?
2. Quelle densité retenir pour le béton armé, et comment estimer les armatures non modélisées ?
3. Les seuils de contrôle des volumes sont-ils acceptables ?
4. Quel protocole de collecte et combien de bâtiments faut-il pour une validation crédible ?
5. Quelle méthode utiliser pour donner un intervalle d’incertitude ?

## 11. Conclusion

Le prototype montre qu’on peut passer d’un fichier IFC à une estimation de déchets par matériau, de façon transparente et vérifiable. Il ne montre pas encore que cette estimation est exacte. La prochaine étape n’est pas un algorithme plus complexe, mais la collecte de pesées réelles.

## Référence

Cha, G.-W., Kim, Y.-C., Moon, H. J., Hong, W.-H. (2017). *The Effects of Data Collection Method and Monitoring of Workers’ Behavior on the Generation of Demolition Waste.* International Journal of Environmental Research and Public Health, 14(10), 1216. <https://doi.org/10.3390/ijerph14101216>
