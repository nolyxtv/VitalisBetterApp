<p align="center">
  <img src="docs/banniere.png" width="100%" alt="Vitaapp : les bus de Poitiers, simplement et en direct">
</p>

<h1 align="center">Vitaapp</h1>

<p align="center">
  <strong>Les bus de Grand Poitiers, simplement et en direct.</strong><br>
  Gratuit · Sans compte · Sans publicité · Android, iPhone et ordinateur
</p>

<p align="center">
  <a href="https://vitalis-better-app.vercel.app/"><img src="docs/ouvrir.svg" width="280" alt="Ouvrir Vitaapp"></a>
</p>

<p align="center">
  <img src="docs/favoris.png" width="32%" alt="Favoris : les prochains bus des arrêts enregistrés">
  <img src="docs/arret.png" width="32%" alt="Page d'un arrêt : le prochain bus, le bouton pour le suivre et les autres bus">
  <img src="docs/trajet.png" width="32%" alt="Détail d'un trajet : marche, bus, arrêt de descente">
  <img src="docs/suivi.png" width="32%" alt="Suivi d'un bus : dans combien de temps il passe, puis où descendre">
  <img src="docs/lieux.png" width="32%" alt="Itinéraire : lieux connus avec leur nom d'arrêt">
  <img src="docs/adresse.png" width="32%" alt="Itinéraire : suggestions d'adresses pendant la frappe">
</p>

## À propos de l'app

Votre bus arrive dans combien de temps ? Vitaapp répond tout de suite, sans tableau d'horaires à déchiffrer.
Vous ne connaissez pas Poitiers ? Tapez une adresse ou choisissez « Gare de Poitiers » ou « Parc du Futuroscope » : l'app vous dit où monter, où descendre et quand partir.

### 🚌 Vos bus en direct
Une ligne par bus, avec son temps d'attente. Touchez-la pour voir les heures suivantes et les retards.

### 🏠 Maison et Travail
Un seul bouton pour rentrer chez vous ou aller travailler, depuis l'endroit où vous êtes. Vos deux lieux sont aussi sur la carte.

### 🔔 Suivez votre bus
Une fois à bord, l'app compte les arrêts et vous dit quand descendre. L'écran reste allumé tant que le suivi est ouvert.

### 📍 Des trajets sans connaître les arrêts
Partez d'une adresse, d'un lieu connu, d'un arrêt ou de votre position. La marche suit les vraies rues.

### ⏰ Arrivez à l'heure
Indiquez l'heure à laquelle vous devez être sur place : l'app vous dit quand partir.

### 🗺️ La carte du réseau
Les arrêts, les bus en route et votre position qui avance avec vous ; le dernier point connu reste affiché en attendant le GPS. Touchez un arrêt pour voir ses prochains bus, un bus pour ne voir que son trajet, ou un numéro de ligne pour n'afficher qu'elle. La recherche trouve un arrêt, un lieu ou une adresse. De loin, seuls les arrêts principaux s'affichent et les bus deviennent des pastilles. La position des bus est estimée d'après leurs horaires en direct.

### ⭐ Vos favoris, même hors ligne
Vos arrêts et vos trajets réunis dans un onglet, avec leurs prochains bus. Sans réseau, les derniers horaires consultés restent disponibles.

## Installer

Vitaapp s'installe depuis le navigateur, sans passer par un magasin d'applications. Ouvrez [vitalis-better-app.vercel.app](https://vitalis-better-app.vercel.app/), puis :

| Appareil | Comment faire |
|---|---|
| **Android** (Chrome) | Menu ⋮ → **Installer l'application** ou **Ajouter à l'écran d'accueil** |
| **iPhone** (Safari) | Partager → **Sur l'écran d'accueil** → Ajouter |
| **Ordinateur** (Chrome, Edge) | Icône d'installation dans la barre d'adresse |

## Sécurité des données

- **Aucun compte, aucune publicité, aucun traceur.**
- Vos favoris, votre historique, Maison et Travail restent sur votre appareil. L'historique garde les quatre dernières consultations et s'efface d'un toucher. Votre dernière position y est aussi gardée, à une dizaine de mètres près, pour retrouver tout de suite les arrêts proches et votre point sur la carte.
- Pour un itinéraire, le texte tapé, le départ et l'arrivée (votre position comprise, à une dizaine de mètres près) sont transmis au service public de l'IGN, qui trouve les adresses et les chemins à pied.
- Le fond de carte vient aussi de l'IGN, qui reçoit la zone affichée.

## Bon à savoir

Vitaapp est une app **non officielle**, sans lien avec Vitalis ni Grand Poitiers. Les horaires sont donnés à titre indicatif.
Vitalis ne publie pas ses perturbations dans ses données ouvertes : pour les travaux et les déviations, consultez [vitalis-poitiers.fr](https://www.vitalis-poitiers.fr/).

---

## Pour les développeurs

Next.js, React, Leaflet et MapLibre. Node 22 ou plus.

```sh
npm install
npm run data   # télécharge les horaires et les convertit dans public/data
npm run dev
```

Autres commandes : `npm test`, `npm run typecheck`, `npm run build`, `npm start`.

Derrière un proxy, Node a besoin de `NODE_USE_ENV_PROXY=1` pour `npm run data` et le temps réel.

<details>
<summary><strong>Fonctionnement du code</strong></summary>

- `lib/gtfs.ts`, `lib/data.ts` : convertissent le GTFS en JSON statiques (`network.json`, un fichier par arrêt, un par ligne). Un GTFS vide, périmé ou pas encore valable est refusé et les données en place restent.
- `lib/schedule.ts` : prochains passages à l'heure de Paris, courses après minuit, retards.
- `lib/realtime.ts`, `app/api/realtime` : lisent le flux GTFS-RT. Le serveur le demande au plus une fois toutes les 25 s, les pages toutes les 30 s. Un flux figé depuis plus de 3 min compte comme en panne : l'app revient aux horaires théoriques et le dit.
- `lib/paths.ts` : découpe les tracés du GTFS entre arrêts (`paths.json`).
- `lib/positions.ts` : position des bus sur la carte, **estimée** le long de ces tracés d'après leurs heures en direct aux arrêts.
- `lib/planner.ts` : itinéraires avec correspondances (algorithme RAPTOR), calculés sur l'appareil à partir de `planner.json`, direct compris. Trois bus au plus, circuits scolaires exclus, heure de départ ou d'arrivée. Marche estimée à vol d'oiseau + 30 %, puis reprise avec les vrais chemins.
- `lib/walk.ts` : chemins à pied par les rues, demandés par le navigateur au service piéton de l'IGN (`data.geopf.fr`). Sans réponse, l'estimation reste.
- `components/basemap.ts` : fond de carte clair ou sombre. Les tuiles vectorielles de l'IGN sont dessinées aux couleurs de l'app par MapLibre, sous les calques Leaflet ; sans WebGL, la carte IGN en images prend le relais.
- `lib/ride.ts` : suivi d'un bus (`/bus`), de la montée à la descente, d'après les heures en direct de chaque arrêt de sa course.
- `lib/places.ts` : lieux connus proposés dans l'itinéraire (gare, Futuroscope, CHU…), chacun relié à un arrêt. Un lieu dont l'arrêt disparaît des horaires n'est plus proposé.
- `lib/address.ts` : recherche d'adresses de l'itinéraire, demandée par le navigateur au géocodage public de l'IGN (`data.geopf.fr`, sans clé), limitée à 40 km autour de Poitiers.
- `lib/hooks/` : chargement des fichiers (`data.ts`), heure et direct (`live.ts`), favoris, Maison et Travail, position (`device.ts`), trajets (`journeys.ts`).
- `public/sw.js` : interface et derniers horaires consultés hors ligne. Le temps réel n'est jamais mis en cache.
- `.github/workflows/horaires.yml` : met à jour les horaires chaque nuit. GitHub ne lance les tâches planifiées que depuis la branche par défaut.

</details>

## Données

- [Réseau urbain Vitalis](https://transport.data.gouv.fr/datasets/mobilite-offre-de-transport-du-reseau-bus-gtfs-gtfs-rt), Grand Poitiers Open Data, licence [ODbL](https://opendatacommons.org/licenses/odbl/1.0/). Les fichiers de `public/data` en sont dérivés et restent sous ODbL.
- Fichiers hébergés sur `data.grandpoitiers.fr`.
- Le temps réel ne contient que les heures de passage : ni position GPS, ni alertes, ni courses supprimées observées. L'app sait lire ces informations si elles apparaissent.
- Adresses : [Base Adresse Nationale](https://adresse.data.gouv.fr/).
- Fond de carte : [Plan IGN](https://geoservices.ign.fr/planign), licence ouverte Etalab 2.0.
- Icônes : [Phosphor Icons](https://phosphoricons.com), licence MIT.
