# CIRKON

**Les déchets d'un chantier peuvent devenir les matériaux d'un autre.**

CIRKON est une plateforme web pour les professionnels du BTP en Algérie. Elle estime les déchets d'un bâtiment avant sa démolition, les met en vente, puis suit chaque lot jusqu'à sa pesée à l'usine.

## 👉 Tester la plateforme : [cirkon-sla5.vercel.app](https://cirkon-sla5.vercel.app)

| | |
|---|---|
| **Page de connexion** | [cirkon-sla5.vercel.app/login](https://cirkon-sla5.vercel.app/login) |
| **Mot de passe** | `waste123`, le même pour tous les comptes |
| **Inscription** | Aucune : choisissez un compte prêt à l'emploi |

> Après une période sans visite, le serveur gratuit se met en veille. La première connexion peut alors prendre environ une minute. Si une erreur s'affiche, patientez puis rechargez la page.

[![Page d'accueil de CIRKON](docs/images/accueil.jpg)](https://cirkon-sla5.vercel.app)

## Le problème et notre réponse

Avant une démolition, le constructeur sait rarement quels matériaux il va récupérer, ni en quelle quantité. Les usines de recyclage, elles, ne savent pas où les trouver.

CIRKON les met en relation en cinq étapes :

1. **Estimer.** Le constructeur dépose la maquette numérique (BIM) du bâtiment. L'outil calcule le poids de chaque matériau.
2. **Publier.** Il met les matériaux en vente, par lots, avec un prix.
3. **Négocier.** Une usine achète au prix affiché ou propose le sien.
4. **Transporter.** Un collecteur prend le lot en charge. Un QR code est scanné au départ, un autre à l'arrivée.
5. **Peser.** L'usine saisit le poids réel, comparé au poids annoncé.

Les constructeurs peuvent aussi vendre leurs surplus de matériaux neufs, et les usines leurs matériaux recyclés.

## Se connecter

1. Ouvrez la [page de connexion](https://cirkon-sla5.vercel.app/login).
2. Choisissez un espace dans la liste.
3. Saisissez le mot de passe `waste123`, puis cliquez sur **Se connecter**.

![Page de connexion avec la liste des espaces](docs/images/connexion.jpg)

| Espace | Ce qu'il permet de faire |
|---|---|
| **Constructeur** | Estimer un bâtiment, publier des lots, négocier, montrer les QR codes |
| **Factory** (usine) | Trouver et acheter des matériaux, peser les arrivées, vendre du recyclé |
| **Collecteur** | Proposer un prix de transport, scanner les QR codes |
| **Administrateur** | Gérer les comptes, consulter l'historique des lots et les statistiques |
| **Constructeur 2** | Acheter à un autre constructeur |

Pour changer d'espace, déconnectez-vous avec l'icône en bas du menu (en haut sur téléphone).

## Essayer le parcours complet

Ce parcours suit un lot du chantier à l'usine. Des chantiers d'exemple sont déjà enregistrés : aucun fichier n'est nécessaire.

| | Espace | Action |
|---|---|---|
| 1 | Constructeur | Dans **Mes chantiers**, ouvrez « Résidence duplex (exemple) ». Pour le plâtre, cliquez sur **Publier un lot**, puis indiquez 5 tonnes et un prix. |
| 2 | Factory | Dans **Lots disponibles**, trouvez ce lot de plâtre et cliquez sur **Acheter ou négocier**. Gardez le prix affiché pour conclure tout de suite. |
| 3 | Collecteur | Dans **Collectes disponibles**, cliquez sur **Proposer un prix de transport**. |
| 4 | Constructeur | Dans **Négociations**, acceptez ce prix. Ouvrez ensuite **Mes QR codes** et notez le code du lot. |
| 5 | Collecteur | Dans **Scanner un QR code**, scannez ou tapez ce code, puis confirmez le chargement. |
| 6 | Factory | Dans **Mes QR codes**, notez le code d'arrivée. |
| 7 | Collecteur | Scannez ou tapez ce second code, puis confirmez la livraison. |
| 8 | Factory | Dans **Réceptions et pesées**, saisissez le poids réel. |
| 9 | Administrateur | Dans **Lots et missions**, ouvrez le suivi du lot : chaque étape y est datée. |

**Astuce :** utilisez l'ordinateur pour le constructeur et l'usine, et un téléphone pour le collecteur. Vous pourrez ainsi scanner les QR codes avec l'appareil photo.

## La plateforme en images

### L'estimation à partir du BIM

Le bâtiment s'affiche en 3D, coloré par matériau. Les volumes dont le matériau n'est pas clair sont signalés, et le constructeur peut les corriger.

![Estimation des déchets d'une maison, avec sa vue 3D](docs/images/estimation.jpg)

Pour l'essayer, ouvrez **Estimation IA** dans l'espace Constructeur et déposez un fichier `.ifc` de **moins de 4,5 Mo**, la limite de l'hébergement gratuit.

### Le tableau de bord du constructeur

![Tableau de bord du constructeur](docs/images/constructeur.jpg)

### Les lots disponibles pour l'usine

![Liste des lots, avec filtres par type, matériau et wilaya](docs/images/lots-disponibles.jpg)

### La négociation du prix

![Négociations en attente et terminées](docs/images/negociations.jpg)

### Le QR code de chaque trajet

Il prouve la remise de la marchandise. Chaque code ne sert qu'une fois, et peut aussi être tapé à la main.

![QR code à montrer au collecteur](docs/images/qr.jpg)

### L'espace du collecteur, sur téléphone

![Tableau de bord, collectes disponibles et scan sur téléphone](docs/images/mobile.jpg)

### La réception à l'usine

![Lots en route et transports à venir](docs/images/receptions.jpg)

### Les statistiques de l'administrateur

![Tonnes livrées, écarts de poids et CO₂ évité](docs/images/statistiques.jpg)

## Comment l'estimation est calculée

Pour chaque matériau : **volume lu dans le BIM × densité × facteur de déchet**.

Nous avons aussi testé des modèles d'apprentissage automatique (Random Forest et CatBoost). Avec les données disponibles, ils faisaient moins bien que ce calcul simple, plus facile à vérifier. Le détail est dans le [rapport technique](ai/RAPPORT_MODELE_IA.md).

## Ce qu'il faut savoir sur ce prototype

- **Les estimations ne sont pas encore validées** par de vraies pesées. Celles que la plateforme enregistre serviront à mesurer l'écart et à améliorer le calcul.
- **Les données d'exemple sont fictives** : les chantiers, les lots et les prix sont inventés.
- **Aucun paiement n'a lieu** sur la plateforme : elle enregistre seulement les prix convenus.
- **Le CO₂ évité est un ordre de grandeur**, calculé avec des moyennes américaines (US EPA).
- **Les données en ligne sont temporaires** : elles reviennent aux exemples de départ quand le serveur redémarre ou se met en veille.

## Pour les développeurs

| Dossier | Rôle | Technologies | Hébergement |
|---|---|---|---|
| [`frontend/`](frontend) | Site web | Next.js, React, Three.js | Vercel |
| [`backend/`](backend) | Comptes, lots, négociations, QR codes | FastAPI, SQLite | Render |
| [`ai/`](ai) | Lecture du BIM et estimation | FastAPI, IfcOpenShell | Render |

Pour lancer le projet sur votre ordinateur, suivez le [guide du backend](backend/README.md).
