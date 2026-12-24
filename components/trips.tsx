"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { useFavorites, useNetwork, useNow, usePaths, usePlanner, usePosition, useRealtime, type Live, type Position } from "@/lib/client";
import { createPlanner, walkTime, type BusLeg, type Journey, type Place } from "@/lib/planner";
import { route } from "@/lib/positions";
import { clock, dayKey, dayStart, distance } from "@/lib/schedule";
import { searchStops } from "@/lib/search";
import type { Network, Stop } from "@/lib/types";
import { MapView } from "./map-view";
import { Badge, Expired, Failed, LiveState, Loading, Notice } from "./ui";

const HERE = "ici";
const minutes = (s: number) => Math.max(1, Math.round(s / 60));
const lasting = (s: number) => (minutes(s) < 60 ? `${minutes(s)} min` : `${Math.floor(minutes(s) / 60)} h ${String(minutes(s) % 60).padStart(2, "0")}`);
const nameOf = (network: Network, slug: string) => (slug === HERE ? "Ma position" : network.stops.find((s) => s.slug === slug)?.name);

function placeOf(network: Network, slug: string, here?: Position): Place | undefined {
  if (slug === HERE) return here;
  const stop = network.stops.findIndex((s) => s.slug === slug);
  return stop < 0 ? undefined : { stop };
}

/** Le direct ne vaut que pour les départs proches. */
const LIVE_SPAN = 2 * 3600;

function useJourneys(network: Network | undefined, live: Live, time: number, from?: Place, to?: Place, count?: number) {
  const planner = usePlanner(!!from && !!to);
  const rt = live.rt;
  const plan = useMemo(() => network && planner.data && createPlanner(network, planner.data, time, rt), [network, planner.data, time, rt]);
  const list = useMemo(() => (plan && from && to ? plan(from, to, count) : undefined), [plan, from, to, count]);
  return { list, error: planner.error, retry: planner.retry };
}

function Picker({ label, value, network, favorites, onPick }: { label: string; value: string; network: Network; favorites: Stop[]; onPick: (slug: string) => void }) {
  const [query, setQuery] = useState<string>();
  const [active, setActive] = useState(-1);
  const id = useId();
  const open = query !== undefined;
  const found = open && query.trim() ? searchStops(network.stops, query, 6) : favorites.slice(0, 6);
  const options = [...(open && query.trim() ? [] : [{ slug: HERE, name: "Ma position", favorite: false }]), ...found.map((s) => ({ slug: s.slug, name: s.name, favorite: favorites.includes(s) }))];
  const pick = (slug: string) => { onPick(slug); setQuery(undefined); setActive(-1); };
  return (
    <div className="picker">
      <label htmlFor={id}>{label}</label>
      <input
        id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off" placeholder="Choisir un arrêt"
        value={query ?? nameOf(network, value) ?? ""}
        onFocus={() => setQuery("")} onBlur={() => { setQuery(undefined); setActive(-1); }}
        onChange={(e) => { setQuery(e.target.value); setActive(-1); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (options.length) setActive((active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + options.length) % options.length);
          } else if (e.key === "Enter") {
            const o = options[Math.max(active, 0)];
            if (o) { e.preventDefault(); pick(o.slug); e.currentTarget.blur(); }
          } else if (e.key === "Escape") e.currentTarget.blur();
        }}
      />
      {open && (
        <ul id={`${id}-l`} role="listbox" aria-label={label}>
          {options.map((o, i) => (
            // mousedown précède la perte de focus, qui ferme la liste
            <li key={o.slug} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(o.slug); (document.activeElement as HTMLElement)?.blur(); }}>
              {o.name}{o.favorite && <small>Favori</small>}
            </li>
          ))}
          {!options.length && <li className="muted">Aucun arrêt trouvé</li>}
        </ul>
      )}
    </div>
  );
}

function Summary({ j, network, now }: { j: Journey; network: Network; now: number }) {
  const wait = Math.floor((j.dep - now) / 60);
  const live = j.legs.some((l) => l.kind === "bus" && l.live);
  const day = dayKey(j.dep) !== dayKey(now);
  return (
    <>
      <span className="trip-main">
        <strong>{clock(j.dep)} – {clock(j.arr)}</strong>
        <span className="trip-legs">
          {j.legs.map((l, i) => (l.kind === "bus" ? <Badge key={i} line={network.lines[l.line]} /> : <small key={i}>{minutes(l.arr - l.dep)} min à pied</small>))}
        </span>
      </span>
      <span className="trip-side">
        <strong>{lasting(j.arr - j.dep)}</strong>
        <small className={live ? "is-live" : undefined}>
          {live && <><i className="dot" /><span className="sr">En direct, </span></>}
          {day ? `le ${dayKey(j.dep).slice(6)}/${dayKey(j.dep).slice(4, 6)}` : wait < 1 ? "partir maintenant" : wait < 60 ? `partir dans ${wait} min` : ""}
        </small>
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
      lines: rides.map((l) => ({ points: route(network, paths.data ?? {}, l.quays), color: network.lines[l.line].color })),
      stops: rides.flatMap((l) => [l.from, l.to]),
      trips: new Set(rides.map((l) => l.trip)),
    }),
    [rides, network, paths.data],
  );
  return (
    <div className="trip-details">
      <ol className="legs">
        {j.legs.map((l, i) =>
          l.kind === "walk" ? (
            <li key={i}>
              <span>{clock(l.dep)}</span>
              <p>Marcher {minutes(l.arr - l.dep)} min jusqu'à {stop(l.to)?.name ?? target}</p>
            </li>
          ) : (
            <li key={i} className={l.live ? "is-live" : undefined}>
              <span>{clock(l.dep)}</span>
              <div>
                <p><Badge line={network.lines[l.line]} /> vers {l.headsign}</p>
                <p>Monter à <Link href={`/arret?id=${stop(l.from)!.slug}`}>{stop(l.from)!.name}</Link></p>
                <p>Descendre à <strong>{stop(l.to)!.name}</strong> à {clock(l.arr)} ({l.quays.length - 1} arrêt{l.quays.length > 2 ? "s" : ""})</p>
                <small>
                  {l.live ? <><i className="dot" />{Math.abs(l.dep - l.scheduled) < 60 ? "En direct, à l'heure" : `En direct, prévu à ${clock(l.scheduled)}`}</> : "Horaire théorique"}
                  {l.onDemand && ` · sur réservation${network.lines[l.line].phone ? ` au ${network.lines[l.line].phone!.replaceAll(".", " ")}` : ""}`}
                </small>
              </div>
            </li>
          ),
        )}
        <li><span>{clock(j.arr)}</span><p>Arrivée à {target}</p></li>
      </ol>
      <MapView network={network} live={live} now={now} lines={map.lines} stops={map.stops} show={(b) => map.trips.has(b.id)} />
    </div>
  );
}

export function TripPage() {
  const params = useSearchParams();
  const router = useRouter();
  const net = useNetwork();
  const network = net.data;
  const now = useNow();
  const [de, vers, quand] = [params.get("de") ?? HERE, params.get("vers") ?? "", params.get("quand") ?? ""];
  const { list: slugs } = useFavorites();
  const { list: saved, toggle } = useFavorites("trajets");
  const position = usePosition();
  const { locate } = position;
  const usesHere = !!vers && (de === HERE || vers === HERE);
  useEffect(() => { if (usesHere) locate(); }, [usesHere, locate]);

  const favorites = useMemo(() => slugs.flatMap((s) => network?.stops.find((x) => x.slug === s) ?? []), [slugs, network]);
  const chosen = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(quand)
    ? dayStart(quand.slice(0, 10).replaceAll("-", "")) + +quand.slice(11, 13) * 3600 + +quand.slice(14, 16) * 60
    : undefined;
  // Recalcul à chaque minute, ou à chaque mise à jour du direct.
  const time = chosen ?? Math.floor(now / 60) * 60;
  const useLiveData = Math.abs(time - now) < LIVE_SPAN;
  const feed = useRealtime(now, undefined, !!vers && useLiveData);
  const from = useMemo(() => network && placeOf(network, de, position.here), [network, de, position.here]);
  const to = useMemo(() => network && placeOf(network, vers, position.here), [network, vers, position.here]);
  const same = de === vers;
  const { list, error, retry } = useJourneys(network, feed, time, same ? undefined : from, same ? undefined : to);

  const go = (next: { de?: string; vers?: string; quand?: string }) => {
    const q = Object.entries({ de, vers, quand, ...next }).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
    router.replace(`/itineraire?${q.join("&")}`, { scroll: false });
  };
  if (net.error) return <Failed retry={net.retry} />;
  if (!network) return <Loading />;
  const key = `${de}>${vers}`;
  const target = nameOf(network, vers) ?? "";
  const at = (p?: Place) => p && ("stop" in p ? network.stops[p.stop] : p);
  const [a, b] = [at(from), at(to)];
  const onFoot = a && b && !same ? walkTime(distance(a, b)) : Infinity;

  return (
    <>
      <title>Itinéraire · Vitaapp</title>
      <div className="title">
        <h1>Itinéraire</h1>
        {target && !same && (
          <button className="button" aria-pressed={saved.includes(key)} onClick={() => toggle(key)}>{saved.includes(key) ? "Trajet enregistré" : "Enregistrer le trajet"}</button>
        )}
      </div>
      <div className="form">
        <Picker label="Départ" value={de} network={network} favorites={favorites} onPick={(slug) => go({ de: slug })} />
        <Picker label="Arrivée" value={vers} network={network} favorites={favorites} onPick={(slug) => go({ vers: slug })} />
        <button className="swap" aria-label="Inverser départ et arrivée" onClick={() => go({ de: vers || HERE, vers: de })}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 4v16m0 0-4-4m4 4 4-4M16 20V4m0 0-4 4m4-4 4 4" /></svg>
        </button>
        <div className="when">
          <label>Partir à <input type="datetime-local" value={quand} onChange={(e) => go({ quand: e.target.value })} /></label>
          {quand ? <button className="button" onClick={() => go({ quand: "" })}>Maintenant</button> : <span className="muted">Vide : maintenant</span>}
        </div>
      </div>
      <Expired network={network} now={time} />
      {!vers && (
        favorites.length
          ? <section><h2>Aller à un favori</h2><div className="chips">{favorites.map((s) => <button className="button" key={s.slug} onClick={() => go({ vers: s.slug })}>{s.name}</button>)}</div></section>
          : <p className="muted">Choisissez une arrivée. Vos arrêts favoris vous seront proposés ici.</p>
      )}
      {vers && !target && <Notice>L'arrêt d'arrivée n'existe pas ou plus.</Notice>}
      {de !== HERE && !nameOf(network, de) && <Notice>L'arrêt de départ n'existe pas ou plus.</Notice>}
      {same && <Notice>Le départ et l'arrivée sont identiques.</Notice>}
      {usesHere && position.error && <Notice action={{ label: "Réessayer", run: locate }}>{position.error} Vous pouvez aussi choisir un arrêt.</Notice>}
      {usesHere && position.busy && !position.here && <p className="muted" role="status">Recherche de votre position…</p>}
      {error && <Failed retry={retry} />}
      {from && to && !same && !error && (
        <>
          {useLiveData && <LiveState live={feed} />}
          {onFoot <= 1800 && <p className="walk">À pied : environ {minutes(onFoot)} min</p>}
          {!list && <Loading />}
          {list?.length === 0 && <Notice>Aucun trajet en bus trouvé dans les 18 heures. Les circuits scolaires ne sont pas proposés.</Notice>}
          {list?.map((j) => (
            <Trip key={j.legs.map((l) => (l.kind === "bus" ? l.trip : "")).join()} {...{ j, network, now, target }} live={feed} />
          ))}
        </>
      )}
    </>
  );
}

function Trip(props: { j: Journey; network: Network; live: Live; now: number; target: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="trip" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><Summary j={props.j} network={props.network} now={props.now} /></summary>
      {open && <Details {...props} />}
    </details>
  );
}

function Saved({ from, to, network, now, live }: { from: string; to: string; network: Network; now: number; live: Live }) {
  const time = Math.floor(now / 60) * 60;
  const [a, b] = useMemo(() => [placeOf(network, from), placeOf(network, to)], [network, from, to]);
  const { list, error } = useJourneys(network, live, time, a, b, 2);
  const names = [nameOf(network, from), nameOf(network, to)];
  if (!names[0] || !names[1]) return null;
  return (
    <Link className="card saved" href={`/itineraire?de=${from}&vers=${to}`}>
      <h3>{names[0]} → {names[1]}</h3>
      {!a || !b ? <p className="muted">Voir les trajets depuis votre position</p>
        : error ? <p className="muted">Trajets indisponibles hors ligne.</p>
        : !list ? <Loading />
        : list.length ? list.map((j) => <div className="trip-row" key={j.dep + "-" + j.arr}><Summary j={j} network={network} now={now} /></div>)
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
