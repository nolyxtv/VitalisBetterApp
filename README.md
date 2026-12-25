# Vitaapp

Web app **non officielle** pour voir les prochains bus de Grand Poitiers (réseau Vitalis), en direct. Next.js, installable en PWA.

## Démarrer

```sh
npm install
npm run data   # télécharge les horaires et les convertit dans public/data
npm run dev
```

Autres commandes : `npm test`, `npm run typecheck`, `npm run build`, `npm start`.

Derrière un proxy, Node a besoin de `NODE_USE_ENV_PROXY=1` pour `npm run data` et le temps réel.

## Fonctionnement

- `lib/gtfs.ts`, `lib/data.ts` : convertissent le GTFS en JSON statiques (`network.json`, un fichier par arrêt, un par ligne). Un GTFS vide, périmé ou pas encore valable est refusé et les données en place restent.
- `lib/schedule.ts` : prochains passages à l'heure de Paris, courses après minuit, retards.
- `lib/realtime.ts`, `app/api/realtime` : lisent le flux GTFS-RT. Le serveur le demande au plus une fois toutes les 25 s, les pages toutes les 30 s. Un flux figé depuis plus de 3 min compte comme en panne : l'app revient aux horaires théoriques et le dit.
- `lib/paths.ts` : découpe les tracés du GTFS entre arrêts (`paths.json`).
- `lib/positions.ts` : position des bus sur la carte, **estimée** le long de ces tracés d'après leurs heures en direct aux arrêts.
- `lib/planner.ts` : itinéraires avec correspondances (algorithme RAPTOR), calculés sur l'appareil à partir de `planner.json`, direct compris. Trois bus au plus, circuits scolaires exclus, heure de départ ou d'arrivée. Marche estimée à vol d'oiseau + 30 %, puis reprise avec les vrais chemins.
- `lib/walk.ts` : chemins à pied par les rues, demandés par le navigateur au service piéton de l'IGN (`data.geopf.fr`). Sans réponse, l'estimation reste.
- `lib/places.ts` : lieux connus proposés dans l'itinéraire (gare, Futuroscope, CHU…), chacun relié à un arrêt. Un lieu dont l'arrêt disparaît des horaires n'est plus proposé.
- `lib/address.ts` : recherche d'adresses de l'itinéraire, demandée par le navigateur au géocodage public de l'IGN (`data.geopf.fr`, sans clé), limitée à 40 km autour de Poitiers.
- `lib/hooks/` : chargement des fichiers (`data.ts`), heure et direct (`live.ts`), favoris, Maison et Travail, position (`device.ts`), trajets (`journeys.ts`).
- `public/sw.js` : interface et derniers horaires consultés hors ligne. Le temps réel n'est jamais mis en cache.
- `.github/workflows/horaires.yml` : met à jour les horaires chaque nuit. GitHub ne lance les tâches planifiées que depuis la branche par défaut.

## Données

- [Réseau urbain Vitalis](https://transport.data.gouv.fr/datasets/mobilite-offre-de-transport-du-reseau-bus-gtfs-gtfs-rt), Grand Poitiers Open Data, licence [ODbL](https://opendatacommons.org/licenses/odbl/1.0/). Les fichiers de `public/data` en sont dérivés et restent sous ODbL.
- Fichiers hébergés sur `data.grandpoitiers.fr`.
- Le temps réel ne contient que les heures de passage : ni position GPS, ni alertes, ni courses supprimées observées. L'app sait lire ces informations si elles apparaissent.
- Adresses : [Base Adresse Nationale](https://adresse.data.gouv.fr/).
- Fond de carte : OpenStreetMap.
