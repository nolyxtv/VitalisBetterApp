"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useFavorites } from "@/lib/hooks/device";
import { nameOf, placeOf, useJourneys } from "@/lib/hooks/journeys";
import { useRealtime, type Live } from "@/lib/hooks/live";
import { HERE, tripLink } from "@/lib/links";
import type { Network } from "@/lib/types";
import { JourneySummary } from "./journey";
import { Loading } from "./ui";

function Saved({ from, to, network, now, live }: { from: string; to: string; network: Network; now: number; live: Live }) {
  const time = Math.floor(now / 60) * 60;
  const [a, b] = useMemo(() => [placeOf(network, from), placeOf(network, to)], [network, from, to]);
  const { list, error } = useJourneys(network, live, time, a, b, 1);
  const names = [nameOf(network, from), nameOf(network, to)];
  if (!names[0] || !names[1]) return null;
  return (
    <Link className="card saved" href={tripLink({ de: from, vers: to })}>
      <h3>{names[1]}<small>Depuis {from === HERE ? "ma position" : names[0]}</small></h3>
      {!a || !b ? <p className="muted">Voir les trajets depuis votre position</p>
        : error ? <p className="muted">Trajets indisponibles hors ligne.</p>
        : !list ? <Loading />
        : list.length ? list.map((j) => <div className="trip-row" key={j.dep + "-" + j.arr}><JourneySummary j={j} network={network} now={now} /></div>)
        : <p className="muted">Aucun trajet dans les 18 heures.</p>}
    </Link>
  );
}

export function SavedTrips({ network, now }: { network: Network; now: number }) {
  const { list } = useFavorites("trajets");
  const pairs = list.map((k) => k.split(">")).filter((p) => p.length === 2);
  const live = useRealtime(now, undefined, pairs.some((p) => !p.includes(HERE)));
  if (!pairs.length) return null;
  return (
    <section>
      <h2>Mes trajets</h2>
      {pairs.map(([from, to]) => <Saved key={from + to} {...{ from, to, network, now, live }} />)}
    </section>
  );
}
