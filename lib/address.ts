import { distance } from "./schedule";

/** Géocodage public de la Géoplateforme (IGN), sur la Base Adresse Nationale. Sans clé. */
const SERVICE = "https://data.geopf.fr/geocodage/search";
const POITIERS = { lat: 46.5802, lon: 0.3404 };
/** Couvre tout Grand Poitiers ; au-delà, aucun bus du réseau. */
const AREA = 40_000;
const PREFIX = "adresse:";

/** À portée du réseau. */
export const inArea = (at: { lat: number; lon: number }) => distance(at, POITIERS) <= AREA;

export type Address = { id: string; name: string; lat: number; lon: number };

/** L'identifiant porte tout : une adresse tient dans un lien ou un trajet enregistré, sans nouvelle recherche. */
export const addressId = (a: { name: string; lat: number; lon: number }) =>
  `${PREFIX}${a.lat.toFixed(5)},${a.lon.toFixed(5)}:${a.name.replaceAll(">", " ")}`;

export function addressOf(id: string): Address | undefined {
  const m = /^adresse:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?):(.+)$/.exec(id);
  if (!m) return undefined;
  const at = { lat: +m[1], lon: +m[2] };
  return inArea(at) ? { id, name: m[3], ...at } : undefined;
}

type Feature = { geometry?: { coordinates?: number[] }; properties?: { name?: string; city?: string; type?: string } };

/** Garde les adresses de Grand Poitiers, sans doublon. */
export function readAddresses(body: { features?: Feature[] }, limit = 5): Address[] {
  const found = new Map<string, Address>();
  for (const { geometry, properties: p } of body.features ?? []) {
    const [lon, lat] = geometry?.coordinates ?? [];
    if (!p?.name || typeof lat !== "number" || typeof lon !== "number" || !inArea({ lat, lon })) continue;
    const name = p.city && p.city !== p.name ? `${p.name}, ${p.city}` : p.name;
    if (!found.has(name)) found.set(name, { id: addressId({ name, lat, lon }), name, lat, lon });
  }
  return [...found.values()].slice(0, limit);
}

export async function searchAddresses(query: string, signal: AbortSignal): Promise<Address[]> {
  // La Vienne seulement : sinon les rues du même nom ailleurs en France prennent toute la place.
  const params = new URLSearchParams({ q: query.slice(0, 200), limit: "20", autocomplete: "1", depcode: "86", lat: String(POITIERS.lat), lon: String(POITIERS.lon) });
  const res = await fetch(`${SERVICE}?${params}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readAddresses(await res.json());
}
