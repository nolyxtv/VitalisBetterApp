"use client";
import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import type { Address } from "@/lib/address";
import { walkEnds } from "@/lib/hooks/journeys";
import type { Point } from "@/lib/geo";
import { walkOf } from "@/lib/walk";
import { usePaths } from "@/lib/hooks/data";
import type { Live } from "@/lib/hooks/live";
import { stopLink } from "@/lib/links";
import type { BusLeg, Journey } from "@/lib/planner";
import { rideLink } from "@/lib/ride";
import { route } from "@/lib/positions";
import { clock, dayKey, frenchDate } from "@/lib/schedule";
import type { Network } from "@/lib/types";
import { MapView } from "./map-view";
import { Badge, LiveIcon, Phone, Walk } from "./ui";

export const minutes = (s: number) => Math.max(1, Math.round(s / 60));
const lasting = (s: number) => (minutes(s) < 60 ? `${minutes(s)} min` : `${Math.floor(minutes(s) / 60)} h ${String(minutes(s) % 60).padStart(2, "0")}`);

/** Quand partir, quand on arrive, avec quels bus. `planned` : départ choisi, on donne l'heure. */
export function JourneySummary({ j, network, now, planned }: { j: Journey; network: Network; now: number; planned?: boolean }) {
  const wait = Math.floor((j.dep - now) / 60);
  const day = dayKey(j.dep);
  const date = day === dayKey(now) ? "" : day === dayKey(now + 86400) ? "Demain " : `Le ${frenchDate(day).slice(0, 5)} à `;
  const when = planned || wait >= 60 ? `${date}${clock(j.dep)}` : wait < 1 ? "Maintenant" : `Dans ${wait} min`;
  return (
    <>
      <span className="trip-main">
        <strong><span className="sr">Partir </span>{when}</strong>
        {j.legs.some((l) => l.kind === "bus" && l.live) && <LiveIcon />}
      </span>
      <small className="trip-side">arrivée {clock(j.arr)}</small>
      <span className="trip-legs">
        {j.legs.map((l, i) => l.kind === "bus"
          ? <Badge key={i} line={network.lines[l.line]} />
          : <span key={i}><Walk /><span className="sr">À pied</span></span>)}
      </span>
    </>
  );
}

/** Départ et arrivée du trajet. */
type Ends = [{ lat: number; lon: number }, { lat: number; lon: number }];

function Details({ j, network, live, now, target, goal, ends }: { j: Journey; network: Network; live: Live; now: number; target: string; goal?: Address; ends: Ends }) {
  const paths = usePaths();
  // Durée entre les deux heures affichées, sans les secondes, pour que le compte tombe juste.
  const shown = (Math.floor(j.arr / 60) - Math.floor(j.dep / 60)) * 60;
  const stop = (i?: number) => (i === undefined ? undefined : network.stops[i]);
  const rides = useMemo(() => j.legs.filter((l): l is BusLeg => l.kind === "bus"), [j]);
  const map = useMemo(
    () => ({
      lines: j.legs.map((l) => {
        if (l.kind === "bus") return { points: route(network, paths ?? {}, l.quays), color: network.lines[l.line].color };
        const [a, b] = walkEnds(network, l, ends);
        return { points: walkOf(a, b)?.points ?? [[a.lat, a.lon], [b.lat, b.lon]] as Point[], color: "#04262c", walk: true };
      }),
      stops: rides.flatMap((l) => [l.from, l.to]),
      trips: new Set(rides.map((l) => l.trip)),
    }),
    [j, rides, network, paths, ends],
  );
  return (
    <div className="trip-details">
      <ol className="legs">
        {j.legs.map((l, i) =>
          l.kind === "walk" ? (
            <li key={i} className="foot">
              <span>{clock(l.dep)}</span>
              <p>Marcher {minutes(l.arr - l.dep)} min jusqu'à {stop(l.to)?.name ?? target}</p>
            </li>
          ) : (
            <li key={i} style={{ "--line": network.lines[l.line].color } as CSSProperties}>
              <span>{clock(l.dep)}</span>
              <div>
                <p><Badge line={network.lines[l.line]} /> vers {l.headsign}</p>
                <p>Monter à <Link href={stopLink(stop(l.from)!.slug)}>{stop(l.from)!.name}</Link></p>
                <p>Descendre à <strong>{stop(l.to)!.name}</strong> à {clock(l.arr)} ({l.quays.length - 1} arrêt{l.quays.length > 2 ? "s" : ""})</p>
                <small>
                  {l.live ? (Math.abs(l.dep - l.scheduled) < 60 ? "En direct, à l'heure" : `En direct, prévu à ${clock(l.scheduled)}`) : "Horaire prévu"}
                  {l.onDemand && " · sur réservation"}
                  {l.onDemand && network.lines[l.line].phone && <> au <Phone number={network.lines[l.line].phone!} /></>}
                </small>
                <Link className="button follow" href={rideLink(...rides.slice(rides.indexOf(l)).map((r) => ({ trip: r.trip, day: r.day, board: r.board, alight: r.alight })))}>Suivre ce bus</Link>
              </div>
            </li>
          ),
        )}
        <li className="end"><span>{clock(j.arr)}</span><p>Arrivée à <strong>{target}</strong>, {lasting(shown)} de trajet</p></li>
      </ol>
      <MapView network={network} live={live} now={now} lines={map.lines} stops={map.stops} goal={goal} show={(b) => map.trips.has(b.id)} />
    </div>
  );
}

export function JourneyCard(props: { j: Journey; network: Network; live: Live; now: number; target: string; goal?: Address; ends: Ends; planned?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="trip fold" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><JourneySummary j={props.j} network={props.network} now={props.now} planned={props.planned} /></summary>
      {open && <Details {...props} />}
    </details>
  );
}
