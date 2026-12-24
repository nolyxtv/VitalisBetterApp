# VitalisBetterApp

Web app non officielle pour consulter les bus Vitalis (Grand Poitiers) : Next.js, installable en PWA.

Étapes suivantes : voir [PLAN.md](PLAN.md).

## État : en cours

Écrit, **pas encore testé** :

- `lib/gtfs.ts` : transforme un GTFS en données légères (réseau, passages par arrêt, parcours par ligne)
- `lib/realtime.ts` : décodeur GTFS-RT (retards, véhicules, alertes)
- `lib/schedule.ts` : prochains passages, heure de Paris, courses après minuit, retards
- `lib/types.ts` : types partagés

Reste à faire :

- `scripts/build-data.ts` (`npm run data`) : télécharger le GTFS et écrire les fichiers JSON
- `app/api/realtime` : relais du flux temps réel, avec un cache court
- Interface : recherche d'arrêts, favoris, arrêts proches, prochains passages, lignes, carte (Leaflet), alertes
- PWA (manifest, service worker, icônes) et logo original
- Tests, dont le décodeur comparé à `gtfs-realtime-bindings`

## Données

- [Jeu de données GTFS et GTFS-RT](https://transport.data.gouv.fr/datasets/mobilite-offre-de-transport-du-reseau-bus-gtfs-gtfs-rt)
- Le réseau de l'environnement Claude doit autoriser `transport.data.gouv.fr`.
- À vérifier : le format réel du temps réel (GTFS-RT, ou SIRI selon une fiche data.gouv.fr), la période couverte par le GTFS et la licence.
