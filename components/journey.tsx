"use client";
import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { usePaths } from "@/lib/hooks/data";
import type { Live } from "@/lib/hooks/live";
import { stopLink } from "@/lib/links";
import type { BusLeg, Journey } from "@/lib/planner";
import { route } from "@/lib/positions";
import { clock, dayKey, frenchDate } from "@/lib/schedule";
import type { Network } from "@/lib/types";
import { MapView } from "./map-view";
import { Badge, Phone } from "./ui";

export const minutes = (s: number) => Math.max(1, Math.round(s / 60));
const lasting = (s: number) => (minutes(s) < 60 ? `${minutes(s)} min` : `${Math.floor(minutes(s) / 60)} h ${String(minutes(s) % 60).padStart(2, "0")}`);

export function JourneySummary({ j, network, now }: { j: Journey; network: Network; now: number }) {
  const wait = Math.floor((j.dep - now) / 60);
  const live = j.legs.some((l) => l.kind === "bus" && l.live);
  const day = dayKey(j.dep);
  const when = day !== dayKey(now) ? `le ${frenchDate(day).slice(0, 5)}` : wait < 1 ? "partir maintenant" : wait < 60 ? `partir dans ${wait} min` : "";
  return (
    <>
      <span className="trip-main">
        <strong>{clock(j.dep)} – {clock(j.arr)}</strong>
      </span>
      <span className="trip-side">
        <strong>{lasting(j.arr - j.dep)}</strong>
        <small className={live ? "is-live" : undefined}>
          {live && <><i className="dot" /><span className="sr">En direct, </span></>}
          {when}
        </small>
      </span>
      {/* Chaque tronçon prend une largeur proportionnelle à sa durée. */}
      <span className="trip-bar">
        {j.legs.map((l, i) =>
          l.kind === "bus" ? (
            <span key={i} className="ride" style={{ flexGrow: l.arr - l.dep, background: network.lines[l.line].color, color: network.lines[l.line].text }}>
              <span className="sr">Ligne </span>{network.lines[l.line].short}
            </span>
          ) : (
            <span key={i} className="foot" style={{ flexGrow: l.arr - l.dep }}><span className="sr">Marche </span>{minutes(l.arr - l.dep)} min</span>
          ),
        )}
      </span>
    </>
  );
}

function Details({ j, network, live, now, target }: { j: Journey; network: Network; live: Live; now: number; target: string }) {
  const paths = usePaths();
  const stop = (i?: number) => (i === undefined ? undefined : network.stops[i]);
  const rides = useMemo(() => j.legs.filter((l): l is BusLeg => l.kind === "bus"), [j]);
  const map = useMemo(
    () => ({
      lines: rides.map((l) => ({ points: route(network, paths ?? {}, l.quays), color: network.lines[l.line].color })),
      stops: rides.flatMap((l) => [l.from, l.to]),
      trips: new Set(rides.map((l) => l.trip)),
    }),
    [rides, network, paths],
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
            <li key={i} className={l.live ? "is-live" : undefined} style={{ "--line": network.lines[l.line].color } as CSSProperties}>
              <span>{clock(l.dep)}</span>
              <div>
                <p><Badge line={network.lines[l.line]} /> vers {l.headsign}</p>
                <p>Monter à <Link href={stopLink(stop(l.from)!.slug)}>{stop(l.from)!.name}</Link></p>
                <p>Descendre à <strong>{stop(l.to)!.name}</strong> à {clock(l.arr)} ({l.quays.length - 1} arrêt{l.quays.length > 2 ? "s" : ""})</p>
                <small>
                  {l.live ? <><i className="dot" />{Math.abs(l.dep - l.scheduled) < 60 ? "En direct, à l'heure" : `En direct, prévu à ${clock(l.scheduled)}`}</> : "Horaire théorique"}
                  {l.onDemand && " · sur réservation"}
                  {l.onDemand && network.lines[l.line].phone && <> au <Phone number={network.lines[l.line].phone!} /></>}
                </small>
              </div>
            </li>
          ),
        )}
        <li className="end"><span>{clock(j.arr)}</span><p>Arrivée à <strong>{target}</strong></p></li>
      </ol>
      <MapView network={network} live={live} now={now} lines={map.lines} stops={map.stops} show={(b) => map.trips.has(b.id)} />
    </div>
  );
}

export function JourneyCard(props: { j: Journey; network: Network; live: Live; now: number; target: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="trip" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><JourneySummary j={props.j} network={props.network} now={props.now} /></summary>
      {open && <Details {...props} />}
    </details>
  );
}
