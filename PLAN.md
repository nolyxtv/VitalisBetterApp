# Plan de la suite

À lire en premier par la prochaine conversation. Le fonctionnement est décrit dans `README.md`.

## Demandé par le propriétaire

- Une web app pour voir les informations des bus Vitalis (Poitiers)
- Next.js, installable en PWA
- Un logo créé pour l'app : bus de face avec « Poitiers » (`public/logo.svg`, version sans texte pour les petites tailles dans `app/icon.svg`)
- Nom : Vitaapp
- Direct rafraîchi toutes les 30 s
- Projet séparé de NotationProject : ne pas y toucher

## Choix proposés (modifiables)

- Interface en français, pensée d'abord pour le téléphone, thèmes clair et sombre
- App présentée comme **non officielle** : ni logo ni identité visuelle de Vitalis
- Pas de compte ni de base de données : favoris dans `localStorage`
- Horaires convertis d'avance en JSON statique ; seul le temps réel passe par le serveur
- Couleurs : bleu pétrole `#00525e`, blanc, corail réservé aux problèmes (suppression, info trafic) ; chaque ligne garde sa couleur GTFS

## Fait

Étapes 1 à 5 (données, moteur, conversion, interface, PWA et logo), tests, build et contrôle dans Chromium à 390 px et sur ordinateur, en clair et en sombre.

Ajouté ensuite à la demande du propriétaire : icônes d'arrêt sur la carte, bus placés sur le tracé réel, itinéraires avec favoris et trajets enregistrés.

Constaté sur les données : GTFS valable du 21/12/2026 au 28/02/2027, licence ODbL, pas de `frequencies.txt`, `trip_id` et `stop_id` du temps réel tous présents dans le GTFS.

## Reste à faire

- [ ] Mettre `main` en branche par défaut sur GitHub, sinon la mise à jour planifiée des horaires ne se lance pas
- [ ] Hébergement à choisir avec le propriétaire (Vercel, Cloudflare…). Ne rien publier sans son accord.
- [ ] Comparer quelques arrêts avec l'affichage de Vitalis (site inaccessible depuis l'environnement de développement)
- [ ] Vérifier le fond de carte et l'installation sur un vrai téléphone
- [ ] Itinéraire vers une adresse (il faut un service de géocodage, par exemple la Base Adresse Nationale)
- [ ] Avant une mise en ligne publique : vérifier que le nom Vitaapp est libre (INPI, stores)
