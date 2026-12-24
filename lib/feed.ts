import type { Realtime, TripUpdate } from "./types";

/** Fichiers publiés par Grand Poitiers : gtfs.zip et poitiers.pbf. */
export const SOURCE =
  "https://data.grandpoitiers.fr/data-fair/api/v1/datasets/offre-de-transport-du-reseau-vitalis/metadata-attachments";

/** Au-delà, le flux est considéré comme en panne : un ancien temps réel ne doit pas passer pour l'actuel. */
export const MAX_AGE = 180;
/** Rythme de rafraîchissement du direct, en secondes. */
export const REFRESH = 30;

/**
 * Réduit le flux aux arrêts demandés. Le flux Vitalis annonce chaque arrêt de chaque course :
 * une course sans aucun de ces arrêts ne les dessert pas (ou plus).
 */
export function onlyStops(rt: Realtime, ids: Set<string>): Realtime {
  const trips: Record<string, TripUpdate> = {};
  for (const [id, t] of Object.entries(rt.trips)) {
    const stops = t.stops.filter((s) => s.stop === undefined || ids.has(s.stop));
    if (stops.length || t.canceled || !t.stops.length) trips[id] = { ...t, stops };
  }
  return { ...rt, trips, vehicles: [] };
}
