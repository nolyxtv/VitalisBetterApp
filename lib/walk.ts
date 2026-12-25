import type { Point } from "./geo";

/** Itinéraire piéton public de la Géoplateforme (IGN), sans clé, 5 demandes par seconde au plus. */
const SERVICE = "https://data.geopf.fr/navigation/itineraire";
const PACE = 1.25; // m/s, soit 4,5 km/h
const SPACING = 250;

type At = { lat: number; lon: number };
export type WalkPath = { seconds: number; points: Point[] };

/** À 10 m près : assez pour marcher, et la position exacte de l'appareil ne sort pas. */
const short = (p: At) => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`;
/** Un chemin à pied vaut dans les deux sens. */
export const walkKey = (a: At, b: At) => [short(a), short(b)].sort().join(";");

export function readWalk(body: { distance?: number; geometry?: { coordinates?: [number, number][] } }): WalkPath | undefined {
  const points = body.geometry?.coordinates?.map(([lon, lat]): Point => [lat, lon]) ?? [];
  return typeof body.distance === "number" && points.length > 1 ? { seconds: Math.round(body.distance / PACE), points } : undefined;
}

// Chemins connus ; null : introuvable, on garde l'estimation.
const known = new Map<string, WalkPath | null>();
const queue: string[] = [];
const listeners = new Set<() => void>();
let version = 0;
let running = false;

export const walkOf = (a: At, b: At) => known.get(walkKey(a, b)) ?? undefined;
export const walkVersion = () => version;
export const onWalks = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

async function ask(key: string) {
  const [start, end] = key.split(";");
  const params = new URLSearchParams({
    resource: "bdtopo-osrm", profile: "pedestrian", optimization: "shortest", start, end,
    getSteps: "false", geometryFormat: "geojson", distanceUnit: "meter",
  });
  try {
    const res = await fetch(`${SERVICE}?${params}`, { signal: AbortSignal.timeout(6000) });
    known.set(key, (res.ok && readWalk(await res.json())) || null);
  } catch { known.set(key, null); }
}

async function run() {
  running = true;
  while (queue.length) {
    const batch: Promise<void>[] = [];
    while (queue.length) {
      batch.push(ask(queue.shift()!));
      await new Promise((resolve) => setTimeout(resolve, SPACING));
    }
    await Promise.all(batch);
  }
  running = false;
  // Une seule annonce par lot : les trajets ne sont recalculés qu'une fois.
  version++;
  listeners.forEach((f) => f());
}

/** Demande les chemins encore inconnus. */
export function wantWalks(pairs: [At, At][]) {
  for (const [a, b] of pairs) {
    const key = walkKey(a, b);
    if (short(a) !== short(b) && !known.has(key) && !queue.includes(key)) queue.push(key);
  }
  if (queue.length && !running) run();
}
