import type { Network, Realtime } from "./types";

export type Bus = { id: string; line: number; lat: number; lon: number; next?: string; estimated: boolean };

/**
 * Bus à placer sur la carte. Vitalis ne publie pas de position GPS : à défaut, elle est estimée
 * entre les deux arrêts que le bus relie, d'après leurs heures de passage en temps réel.
 */
export function buses(network: Network, rt: Realtime, now: number): Bus[] {
  const lineOf = new Map(network.lines.map((l, i) => [l.id, i]));
  const stopOf = new Map(network.stops.flatMap((s) => s.ids.map((id) => [id, s] as const)));
  const out: Bus[] = [];
  const located = new Set<string>();
  for (const v of rt.vehicles) {
    const line = lineOf.get(v.route ?? rt.trips[v.trip ?? ""]?.route ?? "");
    if (line === undefined) continue;
    if (v.trip) located.add(v.trip);
    out.push({ id: v.id, line, lat: v.lat, lon: v.lon, estimated: false });
  }
  for (const [id, trip] of Object.entries(rt.trips)) {
    const line = lineOf.get(trip.route ?? "");
    if (line === undefined || trip.canceled || located.has(id)) continue;
    const calls = trip.stops.flatMap((s) => {
      const stop = s.stop ? stopOf.get(s.stop) : undefined;
      return stop && s.time && !s.rel ? [{ stop, time: s.time }] : [];
    });
    const i = calls.findIndex((c) => c.time > now);
    if (i < 1) continue; // pas encore parti, ou déjà arrivé
    const [a, b] = [calls[i - 1], calls[i]];
    const k = Math.min(1, Math.max(0, (now - a.time) / (b.time - a.time)));
    out.push({
      id,
      line,
      lat: a.stop.lat + (b.stop.lat - a.stop.lat) * k,
      lon: a.stop.lon + (b.stop.lon - a.stop.lon) * k,
      next: b.stop.name,
      estimated: true,
    });
  }
  return out;
}
