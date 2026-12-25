import { along, decode, heading, lengths, type Point } from "./geo";
import { pathKey, type Paths } from "./paths";
import type { Network, Realtime, TripUpdate } from "./types";

export type Bus = { id: string; trip?: string; line: number; lat: number; lon: number; /** Sens de la marche, en degrés depuis le nord. */ heading?: number; next?: string; estimated: boolean };

type Place = { lat: number; lon: number };

/** Tracé entre deux quais, ou ligne droite s'il est inconnu. */
export function segment(network: Network, paths: Paths, a: string, b: string, ends?: [Place, Place]): Point[] {
  const known = paths[pathKey(a, b)];
  if (known) return decode(known);
  return (ends ?? [a, b].flatMap((id) => network.stops.find((s) => s.ids.includes(id)) ?? [])).map((s): Point => [s.lat, s.lon]);
}

/** Tracé complet d'une suite de quais. */
export const route = (network: Network, paths: Paths, ids: string[]): Point[] =>
  ids.slice(1).flatMap((id, i) => segment(network, paths, ids[i], id));

export const tripRoute = (network: Network, paths: Paths, trip: TripUpdate): Point[] =>
  route(network, paths, trip.stops.flatMap((s) => s.stop ?? []));

/**
 * Bus à placer sur la carte. Vitalis ne publie pas de position GPS : à défaut, elle est estimée
 * le long du tracé entre deux arrêts, d'après leurs heures de passage en temps réel.
 */
export function buses(network: Network, rt: Realtime, now: number, paths: Paths = {}): Bus[] {
  const lineOf = new Map(network.lines.map((l, i) => [l.id, i]));
  const stopOf = new Map(network.stops.flatMap((s) => s.ids.map((id) => [id, s] as const)));
  const out: Bus[] = [];
  const located = new Set<string>();
  for (const v of rt.vehicles) {
    const line = lineOf.get(v.route ?? rt.trips[v.trip ?? ""]?.route ?? "");
    if (line === undefined) continue;
    if (v.trip) located.add(v.trip);
    out.push({ id: v.id, trip: v.trip, line, lat: v.lat, lon: v.lon, heading: v.bearing, estimated: false });
  }
  for (const [id, trip] of Object.entries(rt.trips)) {
    const line = lineOf.get(trip.route ?? "");
    if (line === undefined || trip.canceled || located.has(id)) continue;
    const calls = trip.stops.flatMap((s) => {
      const stop = s.stop ? stopOf.get(s.stop) : undefined;
      return stop && s.time && !s.rel ? [{ id: s.stop!, stop, time: s.time }] : [];
    });
    const i = calls.findIndex((c) => c.time > now);
    if (i < 1) continue; // pas encore parti, ou déjà arrivé
    const [a, b] = [calls[i - 1], calls[i]];
    const k = Math.min(1, Math.max(0, (now - a.time) / (b.time - a.time)));
    const path = segment(network, paths, a.id, b.id, [a.stop, b.stop]);
    const cum = lengths(path);
    const [lat, lon] = along(path, cum, cum.at(-1)! * k);
    out.push({
      id,
      trip: id,
      line,
      lat,
      lon,
      heading: heading(path, cum, cum.at(-1)! * k),
      next: b.stop.name,
      estimated: true,
    });
  }
  return out;
}
