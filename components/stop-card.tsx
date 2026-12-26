"use client";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useStopTimes } from "@/lib/hooks/data";
import type { Live } from "@/lib/hooks/live";
import { HERE, stopLink, tripLink } from "@/lib/links";
import { departures, groupDepartures } from "@/lib/schedule";
import type { Network, Stop } from "@/lib/types";
import { Badge, Wait } from "./ui";

/** Contenu de la bulle d'un arrêt sur la carte : ses trois prochains bus. `resized` : la bulle doit se remesurer. */
export function StopCard({ stop, network, now, live, resized }: { stop: Stop; network: Network; now: number; live: Live; resized: () => void }) {
  const times = useStopTimes(stop.slug);
  const groups = useMemo(() => times.data && groupDepartures(departures(network, times.data, now, live.rt)).slice(0, 3), [network, times.data, now, live.rt]);
  const count = groups?.length;
  useEffect(() => resized(), [count, times.error]);
  return (
    <>
      <strong>{stop.name}</strong>
      {times.error ? <span>Horaires indisponibles.</span>
        : !groups ? <span role="status">Chargement…</span>
        : !count ? <span>Aucun passage dans les 24 heures.</span>
        : groups.map((g) => (
          <Link className="next-bus" key={g.key} href={stopLink(stop.slug)}>
            <Badge line={network.lines[g.line]} /><span>{g.headsign}</span><Wait d={g.next} now={now} />
          </Link>
        ))}
      <p><Link href={stopLink(stop.slug)}>Tous les bus</Link><Link href={tripLink({ de: HERE, vers: stop.slug })}>Y aller</Link></p>
    </>
  );
}
