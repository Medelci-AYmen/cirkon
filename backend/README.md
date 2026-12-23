# ZERO WASTE : backend de la plateforme

API FastAPI des comptes, des chantiers, des lots, des négociations, des QR codes, des camions et des statistiques (sprints 1 à 7). Elle est séparée du service IA, qui reste dans `ai/`.

## Démarrer le projet

Ouvrir trois terminaux à la racine du projet.

```powershell
# 1. Service IA (port 8000)
conda activate zerowaste
cd ai
uvicorn app.main:app --port 8000
```

```powershell
# 2. Backend (port 8001)
conda activate zerowaste
cd backend
pip install -r requirements.txt
uvicorn app.main:app --port 8001
```

```powershell
# 3. Site web (port 3000)
cd frontend
npm install
npm run dev
```

Ouvrir ensuite http://localhost:3000. La documentation de l'API est sur http://127.0.0.1:8001/docs.

## Comptes de démonstration

Ils sont créés au premier démarrage, avec le mot de passe `waste123`.

| Nom d'utilisateur | Rôle |
|---|---|
| `admin` | Administrateur |
| `constructeur` | Constructeur |
| `constructeur2` | Constructeur, pour les achats entre constructeurs |
| `factory` | Factory |
| `collecteur` | Collecteur |

Ce mot de passe commun est réservé à la démo. Il faut le remplacer avant toute mise en ligne.

## Base de données

SQLite, dans `backend/zerowaste.db` (hors de Git). Pour repartir de zéro, arrêter le backend et supprimer ce fichier.

- `users` : nom, mot de passe haché, rôle, compte actif ou non.
- `login_sessions` : connexions ouvertes, valables 12 heures.
- `projects` : chantiers d'un constructeur (nom, wilaya, fichier IFC d'origine, statut `avant_construction` ou `en_demolition`).
- `project_materials` : poids estimé de chaque matériau d'un chantier, en kilos.
- `lots` : quantités mises en vente, avec leur type, leur prix et leur étape.
- `lot_requests` : négociations d'achat et de transport, avec le dernier prix proposé.
- `trips` : trajets de camion, scannés au départ et à l'arrivée.
- `lot_events` : historique daté de chaque lot. Une ligne n'est jamais modifiée.
- `weighings` : poids réel d'un lot, saisi une seule fois par la factory.
- `trucks` : camions d'un collecteur et leur capacité.

### Types de lot

| Type | Vendeur | Acheteurs | Prix |
|---|---|---|---|
| `dechet` : déchets estimés par l'IA, chantier en démolition | Constructeur | Factory | Négociable |
| `surplus` : matériau acheté mais non utilisé | Constructeur | Factory, autre constructeur | Négociable |
| `recycle` : matériau recyclé | Factory | Constructeur | Fixe |

### Étapes d'un lot

`publie` → `demande` → `vendu` → `collecte_demandee` → `collecte_acceptee` → `en_transport` → `arrive` → `livre`

- Un achat au prix affiché passe directement de `publie` à `vendu`. Un autre prix ouvre une négociation (`demande`), où chacun répond à son tour.
- Une seule négociation à la fois. En cas de refus ou d'abandon, le lot redevient disponible.
- Le vendeur négocie et paie le transport. La plateforme enregistre les prix mais n'encaisse rien.
- Une factory pèse le lot arrivé. Un constructeur ne pèse pas : son lot est `livre` au dernier scan.
- Un lot retiré de la vente passe à `retire`. Il reste visible par l'administrateur.

### QR codes

- Le vendeur montre un code au départ, l'acheteur un code à l'arrivée. Seul le collecteur accepté peut les scanner.
- Chaque trajet a ses deux codes, à usage unique. Le code du départ change après chaque scan.
- Le code est aussi écrit en clair, pour le taper sans appareil photo.

### Base créée avant la version 0.5.0

Au premier démarrage, `app/migrate.py` convertit la base et garde une copie dans `zerowaste.avant-sprint5.db`. Les anciens lots n'ont pas de prix. Leur historique ne contient que les dates déjà connues.

### Données d'exemple

Si la base ne contient aucun chantier, le démarrage en ajoute quatre, avec 14 lots. Les noms, les wilayas, les lots et tous les prix sont inventés. Les poids sont ceux que le service IA donne pour des fichiers IFC publics. Ce ne sont pas des pesées réelles.

Si aucune demande n'existe, quatre de ces lots sont aussi placés à des étapes différentes. Un surplus et un matériau recyclé sont ajoutés s'il n'y en a jamais eu. Aucun poids réel n'est inventé.

La variable `DATABASE_URL` permet d'utiliser une autre base, à condition d'installer son pilote.

## Routes

| Route | Accès |
|---|---|
| `POST /auth/login` | Tous |
| `POST /auth/logout`, `GET /auth/me` | Compte connecté |
| `GET /users`, `PATCH /users/{id}` | Administrateur |
| `GET /materials` | Compte connecté |
| `GET /projects`, `POST /projects`, `GET /projects/{id}`, `PATCH /projects/{id}`, `DELETE /projects/{id}` | Constructeur, pour ses chantiers |
| `POST /lots`, `POST /projects/{id}/surplus` | Constructeur |
| `POST /lots/recycled` | Factory |
| `GET /lots/mine`, `PATCH /lots/{id}`, `DELETE /lots/{id}` | Vendeur, pour ses lots |
| `GET /lots` | Lots que le compte peut acheter ou transporter |
| `GET /lots/all` | Administrateur |
| `GET /lots/{id}` | Vendeur, acheteur, collecteur du lot et administrateur |
| `POST /lots/{id}/requests`, `DELETE /requests/{id}` | Acheteur ou collecteur |
| `GET /requests` | Négociations envoyées et reçues |
| `PATCH /requests/{id}` | Accepter, refuser (vendeur) ou proposer un autre prix |
| `GET /scan/{code}`, `POST /scan/{code}/load`, `POST /scan/{code}/delivery` | Collecteur accepté pour ce lot |
| `POST /lots/{id}/weighing` | Factory qui a acheté ce lot |
| `GET /trucks`, `POST /trucks`, `DELETE /trucks/{id}` | Collecteur, pour ses camions |
| `GET /stats`, `GET /stats/kinds`, `GET /stats/weighings.csv` | Administrateur |

## CO₂ évité

Les facteurs sont dans `app/impact.py`. Ils viennent des tableaux « Net Emissions » du modèle [WARM version 16 de l'US EPA](https://www.epa.gov/waste-reduction-model/documentation-waste-reduction-model) (décembre 2023), convertis de tonnes courtes en tonnes métriques.

- Seuls les déchets sont comptés, pas les surplus ni les matériaux recyclés.
- Calcul : poids × (émissions en décharge − émissions du recyclage).
- Ce sont des moyennes américaines : un ordre de grandeur pour l'Algérie, pas une mesure.
- Brique, parpaing, mortier, béton léger et isolant n'ont pas de facteur utilisable dans WARM. Ils ne sont pas calculés.

## Export des pesées pour l'IA

Le fichier CSV donne, pour chaque lot pesé, le poids estimé du matériau sur tout le chantier, le poids annoncé du lot et le poids pesé. Un lot peut ne contenir qu'une partie du matériau : pour corriger le modèle, il faut comparer l'estimation du chantier à la somme de ses lots, une fois que tout le matériau est pesé.

## Tests

```powershell
python -m pytest
```
