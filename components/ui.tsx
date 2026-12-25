"use client";
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { Live } from "@/lib/hooks/live";
import { lineLink, stopLink } from "@/lib/links";
import { rideLink } from "@/lib/ride";
import { buses } from "@/lib/positions";
import { activeAlerts, clock, dayKey, frenchDate, type Departure, type Group } from "@/lib/schedule";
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

/** Le direct est la règle : seule son absence se signale. */
export const LiveDown = ({ live }: { live: Live }) =>
  live.status === "down" ? <p className="state">Direct indisponible : horaires prévus</p> : null;

export const LiveIcon = () => (
  <>
    <svg className="live" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M2 1.500A8.500 8.500 0 0 1 10.500 10M2 6a4 4 0 0 1 4 4" /><circle cx="2.200" cy="9.800" r=".6" />
    </svg>
    <span className="sr">, en direct</span>
  </>
);

export const Walk = () => (
  <svg className="on-foot" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="13" cy="4" r="1.500" /><path d="m7 21 3-6M16 21l-2-6-3-3 1-5M7 12l1-3 4-2 2 3 3 1" />
  </svg>
);

const minutesTo = (epoch: number, now: number) => Math.floor((epoch - now) / 60);
export const isTomorrow = (epoch: number, now: number) => dayKey(epoch) !== dayKey(now);

function Wait({ d, now }: { d: Departure; now: number }) {
  if (d.status !== "ok") return <span className="wait off">{clock(d.scheduled)}</span>;
  const minutes = minutesTo(d.expected, now);
  return (
    <span className="wait">
      {minutes >= 60 ? clock(d.expected) : minutes < 1 ? (d.live ? "Imminent" : "< 1 min") : <><b>{minutes}</b> min</>}
      {d.live && <LiveIcon />}
    </span>
  );
}

/** Sous la destination : ce qui sort de l'ordinaire, sinon le bus suivant. */
function hint({ next, list }: Group, now: number) {
  if (next.status === "canceled") return "Supprimé";
  if (next.status === "skipped") return "Arrêt non desservi";
  const missed = list.slice(0, list.indexOf(next)).at(-1);
  if (missed) return missed.status === "canceled" ? `Bus de ${clock(missed.scheduled)} supprimé` : `Celui de ${clock(missed.scheduled)} ne s'arrête pas ici`;
  if (next.onDemand) return "Sur réservation";
  if (isTomorrow(next.expected, now) && minutesTo(next.expected, now) >= 60) return "Demain";
  const after = list.slice(list.indexOf(next) + 1).find((d) => d.status === "ok");
  if (!after) return "";
  const minutes = minutesTo(after.expected, now);
  if (minutes < 60) return `puis ${Math.max(1, minutes)} min`;
  return isTomorrow(after.expected, now) ? "puis demain" : `puis ${clock(after.expected)}`;
}

/** Une ligne à l'écran : quel bus, vers où, dans combien de temps. */
export function GroupRow({ group, network, now }: { group: Group; network: Network; now: number }) {
  const trouble = group.list[0].status !== "ok";
  return (
    <>
      <Badge line={network.lines[group.line]} />
      <span className="to">
        <strong>{group.headsign}</strong>
        <small className={trouble ? "trouble" : undefined}>{hint(group, now)}</small>
      </span>
      <Wait d={group.next} now={now} />
    </>
  );
}

function punctuality(d: Departure) {
  if (d.status === "canceled") return "Supprimé";
  if (d.status === "skipped") return "Arrêt non desservi";
  if (!d.live) return "Horaire prévu";
  const late = Math.round((d.expected - d.scheduled) / 60);
  return late >= 1 ? `Retard de ${late} min` : late <= -1 ? `Avance de ${-late} min` : "À l'heure";
}

/** Le geste principal une fois son bus trouvé : même bouton partout. */
export const Follow = ({ href, label = "Suivre ce bus" }: { href: string; label?: string }) => (
  <Link className="button primary follow" href={href}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2zM4 12h16M7 17v3M17 17v3M8 14.500v.01M16 14.500v.01" />
    </svg>
    {label}
  </Link>
);

const followLink = (d: Departure) => rideLink({ trip: d.trip, day: d.day, board: d.seq });

/** Un bus qu'on touche pour le suivre ou voir ses autres heures. `sign` : le premier, dont le bouton est toujours visible. */
export function GroupCard({ group, network, now, sign }: { group: Group; network: Network; now: number; sign?: boolean }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(5);
  const { next } = group;
  const follow = next.status === "ok" && <Follow href={followLink(next)} />;
  const card = (
    <details className="fold departure" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><GroupRow group={group} network={network} now={now} /></summary>
      {open && (
        <div className="times">
          {follow}
          <ul aria-label="Heures de passage">
            {group.list.slice(0, count).map((d) => {
              const row = (
                <>
                  <strong>{clock(d.status === "ok" ? d.expected : d.scheduled)}</strong>
                  <small>{isTomorrow(d.expected, now) && "Demain · "}{punctuality(d)}{d.onDemand && " · sur réservation"}</small>
                </>
              );
              return (
                <li key={d.key} className={d.status !== "ok" ? "is-off" : undefined}>
                  {d.status === "ok" ? <Link className="time" href={followLink(d)}>{row}<span className="go">Suivre</span></Link> : <div className="time">{row}</div>}
                </li>
              );
            })}
          </ul>
          <div className="actions">
            {group.list.length > count && <button className="button" onClick={() => setCount(count + 10)}>Plus d'horaires</button>}
            <Link className="button" href={lineLink(network.lines[group.line].slug, group.headsign)}>Voir la ligne</Link>
          </div>
        </div>
      )}
    </details>
  );
  return sign ? <div className="sign">{card}{!open && follow}</div> : card;
}

export const StopLink = ({ stop, note }: { stop: Stop; note?: string }) => (
  <Link className="row" href={stopLink(stop.slug)}>
    <span className="name">{stop.name}</span>
    {note && <small>{note}</small>}
  </Link>
);

/** Coupe une page longue en vues : une seule à l'écran. */
export function Views<T extends string>({ label, value, options, pick }: { label: string; value: T; options: Record<T, string>; pick: (view: T) => void }) {
  return (
    <div className="switch" role="group" aria-label={label}>
      {(Object.keys(options) as T[]).map((v) => <button key={v} aria-pressed={v === value} onClick={() => pick(v)}>{options[v]}</button>)}
    </div>
  );
}

export const Star = ({ on, label, toggle }: { on: boolean; label: string; toggle: () => void }) => (
  <button className="star" aria-pressed={on} aria-label={label} onClick={toggle}>
    <svg viewBox="0 0 24 24" width="28" height="28" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3.500 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 17.200l-5.400 3 1.100-6.100-4.500-4.200 6.100-.8z" />
    </svg>
  </button>
);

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
        : count ? line === undefined ? "Touchez un bus ou un arrêt. Zoomez pour voir tous les arrêts." : `${count} bus en route, position estimée.`
        : "Aucun bus en route pour le moment."}
    </p>
  );
}
