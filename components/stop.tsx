"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useNetwork, useStopTimes } from "@/lib/hooks/data";
import { useFavorites, useRemember } from "@/lib/hooks/device";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { HERE, tripLink } from "@/lib/links";
import { departures, groupDepartures } from "@/lib/schedule";
import { Icon } from "./icons";
import { Alerts, Banner, Expired, Failed, GroupCard, LiveDown, LiveIcon, Loading, Notice, Phone, Star } from "./ui";

/** Bus montrés d'emblée sous le premier. */
const SOON = 5;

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
  useRemember(stop?.slug);

  const all = useMemo(() => (network && times.data ? departures(network, times.data, now, live.rt) : undefined), [network, times.data, now, live.rt]);
  if (net.error) return <Failed retry={net.retry} />;
  if (!network) return <Loading />;
  if (!stop) return <><h1>Arrêt introuvable</h1><Notice>Cet arrêt n'existe pas ou plus dans les horaires actuels.</Notice></>;

  // Le premier bus va sur la girouette, les suivants dessous. Aux grands arrêts, le reste est replié, dans l'ordre des lignes.
  const groups = all && groupDepartures(all);
  const [first, ...others] = groups ?? [];
  const soon = others.slice(0, others.length > SOON + 2 ? SOON : undefined);
  const later = others.slice(soon.length).sort((a, b) => a.line - b.line || a.next.expected - b.next.expected);
  const phones = [...new Set(all?.filter((d) => d.onDemand).map((d) => network.lines[d.line].phone ?? ""))].filter(Boolean);
  const favorite = favorites.includes(slug);
  const ids = new Set(stop.lines.map((i) => network.lines[i].id));
  const alerts = live.rt?.alerts.filter((a) => a.stops.some((s) => stop.ids.includes(s)) || (!a.stops.length && a.routes.some((r) => ids.has(r)))) ?? [];

  return (
    <>
      <title>{`${stop.name} · Vitaapp`}</title>
      <Banner>
        <div className="title">
          <h1>{stop.name}</h1>
          <Star on={favorite} label="Arrêt favori" toggle={() => toggle(slug)} />
        </div>
        <LiveDown live={live} />
        {first ? <GroupCard key={first.key} group={first} network={network} now={now} sign /> : !groups && !times.error && <div className="sign" />}
        <div className="actions">
          <Link className="button" href={tripLink({ de: HERE, vers: slug })}><Icon name="path" size={20} />Y aller</Link>
          <Link className="button" href={`/carte?arret=${slug}`}><Icon name="map" size={20} />Carte</Link>
        </div>
      </Banner>
      <Expired network={network} now={now} />
      <Alerts alerts={alerts} now={now} />
      {times.error ? <Failed retry={times.retry} />
        : !groups ? <Loading />
        : !first && <Notice>Aucun passage dans les 24 prochaines heures. Certains arrêts ne sont desservis qu'en période scolaire.</Notice>}
      {soon.length > 0 && <div className="departures">{soon.map((g) => <GroupCard key={g.key} group={g} network={network} now={now} />)}</div>}
      {later.length > 0 && (
        <details className="group fold">
          <summary><h2>Autres lignes à cet arrêt</h2></summary>
          <div className="departures">{later.map((g) => <GroupCard key={g.key} group={g} network={network} now={now} />)}</div>
        </details>
      )}
      {live.status === "ok" && first && <p className="muted legend"><LiveIcon /> En direct. Sans ce signe, c'est l'horaire prévu.</p>}
      {phones.map((p) => (
        <p className="muted" key={p}>Passages sur réservation : <Phone number={p} /></p>
      ))}
    </>
  );
}
