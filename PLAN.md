# Plan de la suite

À lire en premier par la prochaine conversation. L'état du code est dans `README.md`.

## Demandé par le propriétaire

- Une web app pour voir les informations des bus Vitalis (Poitiers)
- Next.js, installable en PWA
- Un logo créé pour l'app
- Projet séparé de NotationProject : ne pas y toucher

## Choix proposés (modifiables)

- Interface en français, pensée d'abord pour le téléphone, thèmes clair et sombre
- App présentée comme **non officielle** : ni logo ni identité visuelle de Vitalis
- Pas de compte ni de base de données : favoris dans `localStorage`
- Horaires convertis d'avance en JSON statique ; seul le temps réel passe par le serveur
- Couleurs : bleu pétrole `#00525e`, blanc, corail pour le temps réel ; chaque ligne garde sa couleur GTFS

## Étapes

### 1. Vérifier les données (à faire avant l'interface)

- [ ] Accès réseau à `transport.data.gouv.fr` (bloqué dans la première session)
- [ ] Trouver les URL du GTFS et du temps réel dans la fiche du jeu de données (lien dans `README.md`)
- [ ] Noter la licence, l'attribution exigée et la période couverte. Un GTFS périmé donne une app sans aucun passage.
- [ ] Temps réel : GTFS-RT ou SIRI ? `lib/realtime.ts` ne lit que le GTFS-RT.
- [ ] Vérifier que les `trip_id` et `stop_id` du temps réel correspondent à ceux du GTFS

### 2. Tester le moteur

- [ ] GTFS fictif dans `test/` : CSV avec guillemets, regroupement des quais, terminus exclu, montée interdite, sur réservation
- [ ] `departures` : courses après minuit, changements d'heure, retard propagé, course supprimée, arrêt non desservi
- [ ] `readFeed` comparé à un flux encodé avec `gtfs-realtime-bindings` (retards négatifs compris)
- [ ] `frequencies.txt` n'est pas géré : vérifier si Vitalis s'en sert

### 3. Brancher les données

- [ ] `scripts/build-data.ts` : télécharge et décompresse le GTFS (`fflate`), appelle `compile`, écrit dans `public/data/` : `network.json`, `stops/<slug>.json`, `lines/<slug>.json`
- [ ] Échouer clairement si le GTFS est périmé ou vide, sans écraser les données en place
- [ ] `app/api/realtime/route.ts` : lit le flux, renvoie le type `Realtime` en JSON, cache d'environ 20 s, délai maximal ; si le flux tombe, l'app affiche les horaires théoriques et le dit

### 4. Interface

- [ ] Accueil : recherche d'arrêt (sans tenir compte des accents), favoris, arrêts proches (géolocalisation à la demande)
- [ ] Arrêt : prochains passages, minutes restantes, distinction nette entre temps réel et théorique, retards, suppressions, filtre par ligne
- [ ] Lignes : liste, puis détail par sens avec les arrêts et le tracé
- [ ] Carte Leaflet (chargée côté client seulement) : arrêts et bus en direct, attribution OpenStreetMap
- [ ] Infos trafic : alertes en cours, rappelées sur les lignes et arrêts concernés
- [ ] États vides, erreurs, hors ligne, données périmées

### 5. PWA et logo

- [ ] Logo original en SVG, lisible à 16 px, puis PNG 192, 512, maskable 512 et Apple 180
- [ ] `app/manifest.ts`, service worker (interface et derniers horaires consultés hors ligne ; ne jamais présenter un ancien temps réel comme actuel)
- [ ] Bouton « Installer », avec la marche à suivre sur iPhone

### 6. Finition et mise en ligne

- [ ] `npm run typecheck`, `npm test`, `npm run build`
- [ ] Contrôle dans Chromium à 390 px et sur ordinateur, clair et sombre, au clavier
- [ ] Mise à jour automatique des horaires (GitHub Action planifiée)
- [ ] Hébergement à choisir avec le propriétaire (Vercel, Cloudflare…). Ne rien publier sans son accord.

## Terminé quand

Un arrêt réel de Poitiers affiche ses prochains passages, comparés avec succès à ceux de Vitalis, l'app s'installe sur téléphone et les tests passent.
