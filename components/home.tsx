"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useNetwork, useStopTimes } from "@/lib/hooks/data";
import { useFavorites, usePosition } from "@/lib/hooks/device";
import { useNow, useRealtime, type Live } from "@/lib/hooks/live";
import { searchLines } from "@/lib/lines";
import { HERE, lineLink, stopLink, tripLink } from "@/lib/links";
import { departures, distance } from "@/lib/schedule";
import { searchStops } from "@/lib/search";
import type { Network, Stop } from "@/lib/types";
import { SavedTrips } from "./saved-trips";
import { Banner, Departures, Expired, Failed, LineRow, LiveState, Loading, Notice, StopLink } from "./ui";

function Favorite({ stop, network, now, live }: { stop: Stop; network: Network; now: number; live: Live }) {
  const times = useStopTimes(stop.slug);
  const list = useMemo(() => times.data && departures(network, times.data, now, live.rt).slice(0, 3), [network, times.data, now, live.rt]);
  return (
    <section className="card">
      <div className="heading">
        <h3><Link href={stopLink(stop.slug)}>{stop.name}</Link></h3>
        <Link className="go" href={tripLink({ de: HERE, vers: stop.slug })}>Y aller<span className="sr"> : {stop.name}</span></Link>
      </div>
      {times.error ? <p className="muted">Horaires indisponibles hors ligne.</p>
        : !list ? <Loading />
        : list.length ? <Departures list={list} network={network} now={now} />
        : <p className="muted">Aucun passage dans les 24 heures.</p>}
    </section>
  );
}

function Nearby({ network }: { network: Network }) {
  const state = usePosition();
  const near = useMemo(
    () => state.here && network.stops.map((s) => ({ s, m: distance(state.here!, s) })).sort((a, b) => a.m - b.m).slice(0, 8),
    [network, state.here],
  );
  return (
    <section>
      <div className="heading">
        <h2>Autour de moi</h2>
        <button className="button" onClick={state.locate} disabled={state.busy}>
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
              <div className="list">{stops.map((s) => <StopLink key={s.slug} stop={s} network={network} />)}</div>
            </section>
          )}
          {!linesFirst && foundLines}
          {!first && <p className="muted">Aucun arrêt ni ligne ne correspond à « {query.trim()} ».</p>}
        </div>
      )}
      {network && !query.trim() && (
        <>
          {favorites.length > 0 && (
            <section>
              <div className="heading"><h2>Mes arrêts</h2><LiveState live={live} /></div>
              {favorites.map((s) => <Favorite key={s.slug} stop={s} network={network} now={now} live={live} />)}
            </section>
          )}
          <SavedTrips network={network} now={now} />
          <Nearby network={network} />
          {!favorites.length && <p className="muted">Sur la page d'un arrêt, touchez l'étoile : ses prochains bus s'afficheront ici.</p>}
        </>
      )}
    </>
  );
}
