"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useNetwork, useStopTimes } from "@/lib/hooks/data";
import { useFavorites } from "@/lib/hooks/device";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { HERE, tripLink } from "@/lib/links";
import { departures } from "@/lib/schedule";
import { Alerts, Badge, Banner, Departures, Expired, Failed, LiveState, Loading, NextBus, Notice, Phone } from "./ui";

export function StopPage() {
  const slug = useSearchParams().get("id") ?? "";
  return <StopView key={slug} slug={slug} />;
}

function StopView({ slug }: { slug: string }) {
  const net = useNetwork();
  const now = useNow();
  const network = net.data;
  const stop = useMemo(() => network?.stops.find((s) => s.slug === slug), [network, slug]);
  const times = useStopTimes(stop?.slug);
  const live = useRealtime(now, stop?.ids ?? []);
  const { list: favorites, toggle } = useFavorites();
  const [line, setLine] = useState<number>();
  const [count, setCount] = useState(12);

  const all = useMemo(() => (network && times.data ? departures(network, times.data, now, live.rt) : undefined), [network, times.data, now, live.rt]);
  if (net.error) return <Failed retry={net.retry} />;
  if (!network) return <Loading />;
  if (!stop) return <><h1>Arrêt introuvable</h1><Notice>Cet arrêt n'existe pas ou plus dans les horaires actuels.</Notice></>;

  // Seules les lignes qui passent dans les 24 h méritent un filtre.
  const lines = [...new Set(all?.map((d) => d.line))].sort((a, b) => a - b);
  const wanted = line !== undefined && lines.includes(line) ? line : undefined;
  const shown = all?.filter((d) => wanted === undefined || d.line === wanted);
  // Le premier bus qui passe vraiment va sur la girouette, les autres dans la liste.
  const next = shown?.find((d) => d.status === "ok");
  const rest = shown?.filter((d) => d !== next) ?? [];
  const phones = [...new Set(shown?.filter((d) => d.onDemand).map((d) => network.lines[d.line].phone ?? ""))].filter(Boolean);
  const favorite = favorites.includes(slug);
  const ids = new Set(stop.lines.map((i) => network.lines[i].id));
  const alerts = live.rt?.alerts.filter((a) => a.stops.some((s) => stop.ids.includes(s)) || (!a.stops.length && a.routes.some((r) => ids.has(r)))) ?? [];

  return (
    <>
      <title>{`${stop.name} · Vitaapp`}</title>
      <Banner>
        <div className="title">
          <h1>{stop.name}</h1>
          <button className="star" aria-pressed={favorite} aria-label="Arrêt favori" onClick={() => toggle(slug)}>
            <svg viewBox="0 0 24 24" width="28" height="28" fill={favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
              <path d="m12 3.500 2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 17.200l-5.400 3 1.100-6.100-4.500-4.200 6.100-.8z" />
            </svg>
          </button>
        </div>
        <div className="actions">
          <Link className="button" href={tripLink({ de: HERE, vers: slug })}>Y aller</Link>
          <Link className="button" href={tripLink({ de: slug })}>Partir d'ici</Link>
          <Link className="button" href={`/carte?arret=${slug}`}>Carte</Link>
        </div>
        <LiveState live={live} />
        {next ? <NextBus d={next} network={network} now={now} /> : !shown && !times.error && <div className="sign" />}
      </Banner>
      <Expired network={network} now={now} />
      <Alerts alerts={alerts} now={now} />
      {lines.length > 1 && (
        <div className="filters" role="group" aria-label="Filtrer par ligne">
          <button aria-pressed={wanted === undefined} onClick={() => setLine(undefined)}>Toutes</button>
          {lines.map((i) => (
            <button key={i} aria-pressed={wanted === i} onClick={() => setLine(wanted === i ? undefined : i)}><Badge line={network.lines[i]} /></button>
          ))}
        </div>
      )}
      {times.error ? <Failed retry={times.retry} />
        : !shown ? <Loading />
        : !shown.length ? <Notice>Aucun passage dans les 24 prochaines heures. Certains arrêts ne sont desservis qu'en période scolaire.</Notice>
        : rest.length > 0 && <Departures list={rest.slice(0, count)} network={network} now={now} />}
      {rest.length > count && <button className="button more" onClick={() => setCount(count + 20)}>Voir plus de passages</button>}
      {phones.map((p) => (
        <p className="muted" key={p}>Passages sur réservation : <Phone number={p} /></p>
      ))}
    </>
  );
}
