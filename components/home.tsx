"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFavorites, useNetwork, useNow, useRealtime, useStopTimes, type Live } from "@/lib/client";
import { departures, distance } from "@/lib/schedule";
import { searchStops } from "@/lib/search";
import type { Network, Stop } from "@/lib/types";
import { Departures, Expired, Failed, LiveState, Loading, Notice, StopLink } from "./ui";

function Favorite({ stop, network, now, live }: { stop: Stop; network: Network; now: number; live: Live }) {
  const times = useStopTimes(stop.slug);
  const list = useMemo(() => times.data && departures(network, times.data, now, live.rt).slice(0, 3), [network, times.data, now, live.rt]);
  return (
    <section className="card">
      <h3><Link href={`/arret?id=${stop.slug}`}>{stop.name}</Link></h3>
      {times.error ? <p className="muted">Horaires indisponibles hors ligne.</p>
        : !list ? <Loading />
        : list.length ? <Departures list={list} network={network} now={now} />
        : <p className="muted">Aucun passage dans les 24 heures.</p>}
    </section>
  );
}

function Nearby({ network }: { network: Network }) {
  const [state, setState] = useState<{ here?: { lat: number; lon: number }; busy?: boolean; error?: string }>({});
  const locate = () => {
    if (!navigator.geolocation) return setState({ error: "Votre navigateur ne donne pas accès à la position." });
    setState({ busy: true });
    navigator.geolocation.getCurrentPosition(
      (p) => setState({ here: { lat: p.coords.latitude, lon: p.coords.longitude } }),
      (e) => setState({ error: e.code === 1 ? "Position refusée. Autorisez-la dans les réglages du navigateur pour voir les arrêts proches." : "Position introuvable. Réessayez dehors ou près d'une fenêtre." }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };
  const near = useMemo(
    () => state.here && network.stops.map((s) => ({ s, m: distance(state.here!, s) })).sort((a, b) => a.m - b.m).slice(0, 8),
    [network, state.here],
  );
  return (
    <section>
      <div className="heading">
        <h2>Autour de moi</h2>
        <button className="button" onClick={locate} disabled={state.busy}>
          {state.busy ? "Recherche…" : near ? "Actualiser" : "Me localiser"}
        </button>
      </div>
      {state.error && <Notice>{state.error}</Notice>}
      {near && near[0].m > 30_000 && <Notice>Vous êtes loin de Grand Poitiers.</Notice>}
      {near && (
        <div className="list">
          {near.map(({ s, m }) => (
            <StopLink key={s.slug} stop={s} network={network} note={m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`} />
          ))}
        </div>
      )}
    </section>
  );
}

export function Home() {
  const net = useNetwork();
  const now = useNow();
  const { list } = useFavorites();
  const [query, setQuery] = useState("");
  const network = net.data;
  const favorites = useMemo(() => list.flatMap((slug) => network?.stops.find((s) => s.slug === slug) ?? []), [list, network]);
  const live = useRealtime(now, favorites.flatMap((s) => s.ids));
  const results = useMemo(() => (network ? searchStops(network.stops, query) : []), [network, query]);

  return (
    <>
      <div className="hero">
        <h1>Où prenez-vous le bus ?</h1>
        <input
          type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Notre-Dame, Gare, Campus…" aria-label="Chercher un arrêt" autoComplete="off" enterKeyHint="search"
        />
      </div>
      {net.error && <Failed retry={net.retry} />}
      {!network && !net.error && <Loading />}
      {network && <Expired network={network} now={now} />}
      {network && query.trim() && (
        <section aria-live="polite">
          <h2>Arrêts trouvés</h2>
          {results.length
            ? <div className="list">{results.map((s) => <StopLink key={s.slug} stop={s} network={network} />)}</div>
            : <p className="muted">Aucun arrêt ne correspond à « {query.trim()} ».</p>}
        </section>
      )}
      {network && !query.trim() && (
        <>
          <section>
            <div className="heading">
              <h2>Mes arrêts</h2>
              {favorites.length > 0 && <LiveState live={live} />}
            </div>
            {favorites.length
              ? favorites.map((s) => <Favorite key={s.slug} stop={s} network={network} now={now} live={live} />)
              : <p className="muted">Ajoutez un arrêt avec l'étoile : ses prochains bus s'afficheront ici.</p>}
          </section>
          <Nearby network={network} />
        </>
      )}
    </>
  );
}
