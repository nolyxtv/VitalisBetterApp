"use client";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Live } from "@/lib/hooks/live";
import { usualLines } from "@/lib/lines";
import { lineLink, stopLink } from "@/lib/links";
import { buses } from "@/lib/positions";
import { activeAlerts, clock, dayKey, frenchDate, type Departure } from "@/lib/schedule";
import type { Alert, Line, Network, Stop } from "@/lib/types";

export function Badge({ line }: { line: Line }) {
  return (
    <span className="badge" style={{ background: line.color, color: line.text }}>
      <span className="sr">Ligne </span>
      {line.short}
    </span>
  );
}

/** Bandeau de tête sur toute la largeur, aux couleurs de l'app ou d'une ligne. */
export function Banner({ children, line, route }: { children: ReactNode; line?: Line; route?: boolean }) {
  return (
    <div className="banner" style={line && ({ "--banner": line.color, "--on-banner": line.text } as CSSProperties)}>
      {route && (
        <svg className="route" viewBox="0 0 400 200" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
          <path d="M-20 172H150q26 0 44-18L278 70q18-18 44-18H420" />
          <circle cx="92" cy="172" r="7" /><circle cx="236" cy="112" r="7" /><circle cx="346" cy="52" r="7" />
        </svg>
      )}
      <div className="banner-in">{children}</div>
    </div>
  );
}

export function Notice({ children, action }: { children: ReactNode; action?: { label: string; run: () => void } }) {
  return (
    <div className="notice" role="status">
      <p>{children}</p>
      {action && <button className="button" onClick={action.run}>{action.label}</button>}
    </div>
  );
}

export const Loading = () => <div className="skeleton" role="status"><span className="sr">Chargement…</span></div>;

export const Failed = ({ retry }: { retry: () => void }) => (
  <Notice action={{ label: "Réessayer", run: retry }}>
    Impossible de charger les horaires. Vérifiez votre connexion ; hors ligne, seuls les arrêts déjà consultés s'affichent.
  </Notice>
);

export function Expired({ network, now }: { network: Network; now: number }) {
  if (dayKey(now) <= network.to) return null;
  return <Notice>Ces horaires ont expiré le {frenchDate(network.to)}. Vérifiez sur le site de Vitalis.</Notice>;
}

export function LiveState({ live }: { live: Live }) {
  if (live.status === "ok") return <p className="state live"><i className="dot" />Direct, actualisé toutes les 30 s</p>;
  if (live.status === "loading") return <p className="state">Connexion au direct…</p>;
  return <p className="state warn">Direct indisponible : horaires théoriques</p>;
}

function Wait({ d, now }: { d: Departure; now: number }) {
  if (d.status !== "ok") return <span className="wait off">{clock(d.scheduled)}</span>;
  const minutes = Math.floor((d.expected - now) / 60);
  if (minutes >= 60) return <span className="wait">{clock(d.expected)}</span>;
  if (minutes < 1) return <span className="wait now">{d.live ? "Imminent" : "< 1 min"}</span>;
  return <span className="wait"><b>{minutes}</b> min</span>;
}

function detail(d: Departure, now: number) {
  if (d.status === "canceled") return "Supprimé";
  if (d.status === "skipped") return "Arrêt non desservi";
  const late = Math.round((d.expected - d.scheduled) / 60);
  // Au-delà d'une heure, l'heure est déjà affichée en grand.
  if (!d.live) return d.expected - now >= 3600 ? "Théorique" : `Théorique, ${clock(d.scheduled)}`;
  if (late >= 1) return `${clock(d.expected)}, retard ${late} min`;
  if (late <= -1) return `${clock(d.expected)}, avance ${-late} min`;
  return `${clock(d.expected)}, à l'heure`;
}

/** Prochain passage, présenté comme la girouette d'un bus. */
export function NextBus({ d, network, now }: { d: Departure; network: Network; now: number }) {
  const line = network.lines[d.line];
  return (
    <Link className={`sign ${d.live ? "is-live" : ""}`} href={lineLink(line.slug, d.headsign)}>
      <Badge line={line} />
      <span className="sign-to">
        <span className="sr">Prochain bus : </span>
        <strong>{d.headsign}</strong>
        <small>
          {d.live && <><i className="dot" /><span className="sr">En direct, </span></>}
          {dayKey(d.expected) !== dayKey(now) && "Demain · "}
          {detail(d, now)}
          {d.onDemand && " · sur réservation"}
        </small>
      </span>
      <Wait d={d} now={now} />
    </Link>
  );
}

export function Departures({ list, network, now }: { list: Departure[]; network: Network; now: number }) {
  const today = dayKey(now);
  let tomorrow = false;
  return (
    <ul className="departures">
      {list.map((d) => {
        const first = !tomorrow && dayKey(d.expected) !== today;
        tomorrow ||= first;
        return (
          <li key={d.key} className={`${d.live ? "is-live" : ""} ${d.status !== "ok" ? "is-off" : ""}`}>
            {first && <p className="day">Demain</p>}
            <Link className="departure" href={lineLink(network.lines[d.line].slug, d.headsign)}>
              <Badge line={network.lines[d.line]} />
              <div className="to">
                <span>{d.headsign}</span>
                <small>
                  {d.live && d.status === "ok" && <><i className="dot" /><span className="sr">En direct, </span></>}
                  {detail(d, now)}
                  {d.onDemand && " · sur réservation"}
                </small>
              </div>
              <Wait d={d} now={now} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function StopLink({ stop, network, note }: { stop: Stop; network: Network; note?: string }) {
  const lines = usualLines(network, stop);
  return (
    <Link className="row" href={stopLink(stop.slug)}>
      <span className="name">{stop.name}</span>
      {note && <small>{note}</small>}
      <span className="badges">
        {lines.slice(0, 8).map((l) => <Badge key={l.id} line={l} />)}
        {lines.length > 8 && <small>+{lines.length - 8}</small>}
      </span>
    </Link>
  );
}

export const LineRow = ({ line }: { line: Line }) => (
  <Link className="row line" href={lineLink(line.slug)}>
    <Badge line={line} />
    <span className="name">{line.long || `Ligne ${line.short}`}</span>
  </Link>
);

export const Phone = ({ number }: { number: string }) => (
  <a href={`tel:${number.replace(/\D/g, "")}`}>{number.replaceAll(".", "\u00a0")}</a>
);

export function Alerts({ alerts, now }: { alerts: Alert[]; now: number }) {
  return activeAlerts(alerts, now).map((a) => (
    <article className="alert" key={a.id}>
      <h3>{a.title || "Info trafic"}</h3>
      {a.text && <p>{a.text}</p>}
      {a.url && <a href={a.url} target="_blank" rel="noreferrer">En savoir plus</a>}
    </article>
  ));
}

export function BusCount({ live, network, now, line }: { live: Live; network: Network; now: number; line?: number }) {
  const count = live.rt ? buses(network, live.rt, now).filter((b) => line === undefined || b.line === line).length : 0;
  return (
    <p className="muted map-note">
      {live.status === "down" ? "Direct indisponible : les bus ne s'affichent pas."
        : live.status === "loading" ? "Connexion au direct…"
        : count ? `${count} bus en route, position estimée.${line === undefined ? " Touchez un bus pour voir son trajet." : ""}`
        : "Aucun bus en route pour le moment."}
    </p>
  );
}
