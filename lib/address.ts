import { distance } from "./schedule";

/** Géocodage public de la Géoplateforme (IGN), sur la Base Adresse Nationale. Sans clé. */
const SERVICE = "https://data.geopf.fr/geocodage";
const POITIERS = { lat: 46.5802, lon: 0.3404 };
/** Couvre tout Grand Poitiers ; au-delà, aucun bus du réseau. */
const AREA = 40_000;
const PREFIX = "adresse:";

export type Address = { id: string; name: string; lat: number; lon: number };

/** L'identifiant porte tout : une adresse tient dans un lien ou un trajet enregistré, sans nouvelle recherche. */
export const addressId = (a: { name: string; lat: number; lon: number }) =>
  `${PREFIX}${a.lat.toFixed(5)},${a.lon.toFixed(5)}:${a.name.replaceAll(">", " ")}`;

export function addressOf(id: string): Address | undefined {
  const m = /^adresse:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?):(.+)$/.exec(id);
  if (!m) return undefined;
  const at = { lat: +m[1], lon: +m[2] };
  return distance(at, POITIERS) <= AREA ? { id, name: m[3], ...at } : undefined;
}

type Feature = { geometry?: { coordinates?: number[] }; properties?: { name?: string; city?: string; type?: string } };

/** Garde les adresses de Grand Poitiers, sans doublon. */
export function readAddresses(body: { features?: Feature[] }, limit = 5): Address[] {
  const found = new Map<string, Address>();
  for (const { geometry, properties: p } of body.features ?? []) {
    const [lon, lat] = geometry?.coordinates ?? [];
    if (!p?.name || typeof lat !== "number" || typeof lon !== "number" || distance({ lat, lon }, POITIERS) > AREA) continue;
    const name = p.city && p.city !== p.name ? `${p.name}, ${p.city}` : p.name;
    if (!found.has(name)) found.set(name, { id: addressId({ name, lat, lon }), name, lat, lon });
  }
  return [...found.values()].slice(0, limit);
}

export async function searchAddresses(query: string, signal: AbortSignal): Promise<Address[]> {
  // La Vienne seulement : sinon les rues du même nom ailleurs en France prennent toute la place.
  const params = new URLSearchParams({ q: query.slice(0, 200), limit: "20", autocomplete: "1", depcode: "86", lat: String(POITIERS.lat), lon: String(POITIERS.lon) });
  const res = await fetch(`${SERVICE}/search?${params}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readAddresses(await res.json());
}

/** Point choisi à la main sur la carte ; rien hors de portée du réseau. */
export function pointAddress(at: { lat: number; lon: number }, name = "Point choisi sur la carte"): Address | undefined {
  return addressOf(addressId({ name, lat: at.lat, lon: at.lon }));
}

/** Plus loin, l'adresse la plus proche ne dirait plus où est le point. */
const NEAR = 100;

/** Nom de l'adresse la plus proche d'un point, s'il y en a une tout près. */
export async function nearestAddress(at: { lat: number; lon: number }, signal: AbortSignal): Promise<string | undefined> {
  const params = new URLSearchParams({ lat: at.lat.toFixed(5), lon: at.lon.toFixed(5), index: "address", limit: "1" });
  const res = await fetch(`${SERVICE}/reverse?${params}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const [found] = readAddresses(await res.json(), 1);
  return found && distance(found, at) <= NEAR ? found.name : undefined;
}
