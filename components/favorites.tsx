"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useNetwork, useStopTimes } from "@/lib/hooks/data";
import { useFavorites } from "@/lib/hooks/device";
import { useNow, useRealtime, type Live } from "@/lib/hooks/live";
import { stopLink } from "@/lib/links";
import { departures, groupDepartures } from "@/lib/schedule";
import type { Network, Stop } from "@/lib/types";
import { SavedTrips } from "./saved-trips";
import { Banner, Expired, Failed, GroupRow, LiveDown, Loading, Views } from "./ui";

function Favorite({ stop, network, now, live }: { stop: Stop; network: Network; now: number; live: Live }) {
  const times = useStopTimes(stop.slug);
  const groups = useMemo(() => times.data && groupDepartures(departures(network, times.data, now, live.rt)).slice(0, 3), [network, times.data, now, live.rt]);
  return (
    <Link className="card favorite" href={stopLink(stop.slug)}>
      <h2>{stop.name}</h2>
      {times.error ? <p className="muted">Horaires indisponibles hors ligne.</p>
        : !groups ? <Loading />
        : groups.length ? groups.map((g) => <div className="departure-row" key={g.key}><GroupRow group={g} network={network} now={now} /></div>)
        : <p className="muted">Aucun passage dans les 24 heures.</p>}
    </Link>
  );
}

function Stops({ stops, network, now }: { stops: Stop[]; network: Network; now: number }) {
  const live = useRealtime(now, stops.flatMap((s) => s.ids));
  return (
    <section>
      <LiveDown live={live} />
      {stops.map((s) => <Favorite key={s.slug} stop={s} network={network} now={now} live={live} />)}
    </section>
  );
}

export function FavoritesPage() {
  const net = useNetwork();
  const now = useNow();
  const network = net.data;
  const { list: slugs } = useFavorites();
  const { list: trips } = useFavorites("trajets");
  const [view, setView] = useState<"stops" | "trips">("stops");
  const stops = useMemo(() => slugs.flatMap((slug) => network?.stops.find((s) => s.slug === slug) ?? []), [slugs, network]);
  // Une seule sorte de favoris : rien à choisir.
  const shown = !stops.length ? "trips" : !trips.length ? "stops" : view;
  return (
    <>
      <Banner>
        <h1>Favoris</h1>
        {stops.length > 0 && trips.length > 0 && <Views label="Favoris affichés" value={shown} pick={setView} options={{ stops: "Arrêts", trips: "Trajets" }} />}
      </Banner>
      {net.error && <Failed retry={net.retry} />}
      {!network && !net.error && <Loading />}
      {network && (
        <>
          <Expired network={network} now={now} />
          {!stops.length && !trips.length ? (
            <div className="notice">
              <h2>Rien ici pour l'instant</h2>
              <p>Touchez l'étoile en haut d'un arrêt ou d'un itinéraire : ses prochains bus s'afficheront ici.</p>
              <Link className="button" href="/">Chercher un arrêt</Link>
            </div>
          ) : shown === "stops" ? <Stops stops={stops} network={network} now={now} /> : <SavedTrips network={network} now={now} />}
        </>
      )}
    </>
  );
}
