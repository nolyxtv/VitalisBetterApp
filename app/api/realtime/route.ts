import { MAX_AGE, onlyStops, REFRESH } from "@/lib/feed";
import { emptyRealtime, readFeed } from "@/lib/realtime";
import type { Realtime } from "@/lib/types";

const URL =
  "https://data.grandpoitiers.fr/data-fair/api/v1/datasets/offre-de-transport-du-reseau-vitalis/metadata-attachments/poitiers.pbf";

export const dynamic = "force-dynamic";

// Un seul appel à Vitalis par période, quel que soit le nombre de visiteurs (échecs compris).
let cached: { at: number; feed: Promise<Realtime> } | undefined;

async function load() {
  const res = await fetch(URL, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readFeed(new Uint8Array(await res.arrayBuffer()), emptyRealtime());
}

export async function GET(request: Request) {
  const now = Date.now() / 1000;
  // Un peu moins que le rythme des clients, pour qu'ils aient du neuf à chaque demande.
  if (!cached || now - cached.at > REFRESH - 5) {
    cached = { at: now, feed: load() };
  }
  try {
    const feed = await cached.feed;
    if (now - feed.ts > MAX_AGE) throw new Error(`flux figé depuis ${Math.round(now - feed.ts)} s`);
    const ids = new globalThis.URL(request.url).searchParams.get("stops");
    const body = ids === null ? feed : onlyStops(feed, new Set(ids.slice(0, 4000).split(",")));
    return Response.json(body, { headers: { "Cache-Control": "public, max-age=0, s-maxage=15" } });
  } catch (e) {
    console.error("Temps réel indisponible :", e instanceof Error ? e.message : e);
    return Response.json({ error: "Temps réel indisponible" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
