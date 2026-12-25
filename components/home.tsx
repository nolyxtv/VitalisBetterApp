"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useNetwork } from "@/lib/hooks/data";
import { useAnchors, useFavorites, usePosition } from "@/lib/hooks/device";
import { useNow } from "@/lib/hooks/live";
import { searchLines } from "@/lib/lines";
import { HERE, lineLink, stopLink, tripLink } from "@/lib/links";
import { searchSpots, spots } from "@/lib/places";
import { walkTime } from "@/lib/planner";
import { distance, normalize } from "@/lib/schedule";
import { searchStops } from "@/lib/search";
import type { Network } from "@/lib/types";
import { Anchors } from "./anchors";
import { Recents } from "./recents";
import { FollowedRide } from "./ride";
import { Banner, Expired, Failed, LineRow, Loading, Notice, StopLink } from "./ui";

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
  const router = useRouter();
  const stops = useMemo(() => (network ? searchStops(network.stops, query) : []), [network, query]);
  const lines = useMemo(() => (network ? searchLines(network.lines, query).slice(0, 4) : []), [network, query]);
  const places = useMemo(() => (network ? searchSpots(spots(network), query).slice(0, 3) : []), [network, query]);
  // Maison et Travail en tête s'ils servent déjà, sinon plus bas. Décidé à l'ouverture : rien ne bouge pendant la saisie.
  const { anchors } = useAnchors();
  const anchored = useMemo(() => Object.values(anchors).some(Boolean), [!network]); // eslint-disable-line react-hooks/exhaustive-deps
  // Un numéro désigne d'abord une ligne, un mot d'abord un arrêt.
  const linesFirst = lines.length > 0 && (/^\s*\w?\d/.test(query) || !stops.length);
  // Un lieu connu passe devant (« hôpital » vise le CHU), sauf si c'est le nom exact d'un arrêt.
  const placesFirst = places.length > 0 && !linesFirst && normalize(stops[0]?.name ?? "") !== normalize(query);
  const first = placesFirst ? tripLink({ de: HERE, vers: places[0].id }) : linesFirst ? lineLink(lines[0].slug) : stops.length ? stopLink(stops[0].slug) : undefined;

  const foundLines = lines.length > 0 && (
    <section>
      <h2>Lignes</h2>
      <div className="list">{lines.map((l) => <LineRow key={l.id} line={l} />)}</div>
    </section>
  );

  const foundPlaces = places.length > 0 && (
    <section>
      <h2>Y aller</h2>
      <div className="list">
        {places.map((p) => (
          <Link className="row more" key={p.id} href={tripLink({ de: HERE, vers: p.id })}>
            <span className="name">{p.name}<small className="under">Itinéraire jusqu'à l'arrêt {p.stop.name}</small></span>
          </Link>
        ))}
      </div>
    </section>
  );

  return (
    <>
      <Banner route>
        <h1>Où <span className="nowrap">prenez-vous</span> <span className="nowrap">le bus ?</span></h1>
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (first) router.push(first); }}>
          <input
            type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Un arrêt, une ligne, un lieu" aria-label="Chercher un arrêt, une ligne ou un lieu" autoComplete="off" enterKeyHint="search"
          />
        </form>
      </Banner>
      {net.error && <Failed retry={net.retry} />}
      {!network && !net.error && <Loading />}
      {network && <Expired network={network} now={now} />}
      {network && query.trim() && (
        <div className="results" aria-live="polite">
          {placesFirst && foundPlaces}
          {linesFirst && foundLines}
          {stops.length > 0 && (
            <section>
              <h2>Arrêts</h2>
              <div className="list">{stops.slice(0, places.length ? 4 : undefined).map((s) => <StopLink key={s.slug} stop={s} />)}</div>
            </section>
          )}
          {!placesFirst && foundPlaces}
          {!linesFirst && foundLines}
          {!first && <p className="muted">Aucun arrêt, ligne ou lieu ne correspond à « {query.trim()} ».</p>}
        </div>
      )}
      {network && !query.trim() && (
        <>
          <FollowedRide network={network} now={now} />
          {anchored && <Anchors network={network} favorites={favorites} />}
          <Recents network={network} />
          <Nearby network={network} />
          {!anchored && <Anchors network={network} favorites={favorites} />}
        </>
      )}
    </>
  );
}
