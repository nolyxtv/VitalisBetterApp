"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useNetwork, useStopTimes } from "@/lib/hooks/data";
import { useFavorites, usePosition } from "@/lib/hooks/device";
import { useNow, useRealtime, type Live } from "@/lib/hooks/live";
import { searchLines } from "@/lib/lines";
import { lineLink, stopLink } from "@/lib/links";
import { walkTime } from "@/lib/planner";
import { departures, distance, groupDepartures } from "@/lib/schedule";
import { searchStops } from "@/lib/search";
import type { Network, Stop } from "@/lib/types";
import { Anchors } from "./anchors";
import { FollowedRide } from "./ride";
import { SavedTrips } from "./saved-trips";
import { Banner, Expired, Failed, GroupRow, LineRow, LiveDown, Loading, Notice, StopLink } from "./ui";

function Favorite({ stop, network, now, live }: { stop: Stop; network: Network; now: number; live: Live }) {
  const times = useStopTimes(stop.slug);
  const groups = useMemo(() => times.data && groupDepartures(departures(network, times.data, now, live.rt)).slice(0, 3), [network, times.data, now, live.rt]);
  return (
    <Link className="card favorite" href={stopLink(stop.slug)}>
      <h3>{stop.name}</h3>
      {times.error ? <p className="muted">Horaires indisponibles hors ligne.</p>
        : !groups ? <Loading />
        : groups.length ? groups.map((g) => <div className="departure-row" key={g.key}><GroupRow group={g} network={network} now={now} /></div>)
        : <p className="muted">Aucun passage dans les 24 heures.</p>}
    </Link>
  );
}

const away = (meters: number) => {
  const minutes = Math.max(1, Math.round(walkTime(meters) / 60));
  return minutes <= 30 ? `${minutes} min à pied` : `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
};

function Nearby({ network }: { network: Network }) {
  const state = usePosition();
  const { locate } = state;
  // Position déjà autorisée : inutile de demander un geste de plus.
  useEffect(() => {
    let alive = true;
    navigator.permissions?.query({ name: "geolocation" }).then((p) => { if (alive && p.state === "granted") locate(); }, () => {});
    return () => { alive = false; };
  }, [locate]);
  const near = useMemo(
    () => state.here && network.stops.map((s) => ({ s, m: distance(state.here!, s) })).sort((a, b) => a.m - b.m).slice(0, 4),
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
      {near && <div className="list">{near.map(({ s, m }) => <StopLink key={s.slug} stop={s} note={away(m)} />)}</div>}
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
  const router = useRouter();
  const stops = useMemo(() => (network ? searchStops(network.stops, query) : []), [network, query]);
  const lines = useMemo(() => (network ? searchLines(network.lines, query).slice(0, 4) : []), [network, query]);
  // Un numéro désigne d'abord une ligne, un mot d'abord un arrêt.
  const linesFirst = lines.length > 0 && (/^\s*\w?\d/.test(query) || !stops.length);
  const first = linesFirst ? lineLink(lines[0].slug) : stops.length ? stopLink(stops[0].slug) : undefined;

  const foundLines = lines.length > 0 && (
    <section>
      <h2>Lignes</h2>
      <div className="list">{lines.map((l) => <LineRow key={l.id} line={l} />)}</div>
    </section>
  );

  return (
    <>
      <Banner route>
        <h1>Où <span className="nowrap">prenez-vous</span> <span className="nowrap">le bus ?</span></h1>
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (first) router.push(first); }}>
          <input
            type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Un arrêt ou une ligne" aria-label="Chercher un arrêt ou une ligne" autoComplete="off" enterKeyHint="search"
          />
        </form>
      </Banner>
      {net.error && <Failed retry={net.retry} />}
      {!network && !net.error && <Loading />}
      {network && <Expired network={network} now={now} />}
      {network && query.trim() && (
        <div className="results" aria-live="polite">
          {linesFirst && foundLines}
          {stops.length > 0 && (
            <section>
              <h2>Arrêts</h2>
              <div className="list">{stops.map((s) => <StopLink key={s.slug} stop={s} />)}</div>
            </section>
          )}
          {!linesFirst && foundLines}
          {!first && <p className="muted">Aucun arrêt ni ligne ne correspond à « {query.trim()} ».</p>}
        </div>
      )}
      {network && !query.trim() && (
        <>
          <FollowedRide network={network} now={now} />
          <Anchors network={network} favorites={favorites} />
          {favorites.length > 0 && (
            <section>
              <h2>Mes arrêts</h2>
              <LiveDown live={live} />
              {favorites.map((s) => <Favorite key={s.slug} stop={s} network={network} now={now} live={live} />)}
            </section>
          )}
          <SavedTrips network={network} now={now} />
          <Nearby network={network} />
          {!favorites.length && <p className="muted">Sur la page d'un arrêt, touchez l'étoile : ses prochains bus s'afficheront ici.</p>}
          <div className="list"><Link className="row more" href="/lignes"><span className="name">Toutes les lignes</span></Link></div>
        </>
      )}
    </>
  );
}
