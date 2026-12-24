"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLine, useNetwork, useNow, useRealtime } from "@/lib/client";
import { categories, category } from "@/lib/lines";

import { MapView } from "./map-view";
import { Alerts, Badge, BusCount, Expired, Failed, Loading, Notice } from "./ui";

export function LinesPage() {
  const net = useNetwork();
  if (net.error) return <Failed retry={net.retry} />;
  if (!net.data) return <Loading />;
  const { lines } = net.data;
  return (
    <>
      <h1>Lignes</h1>
      {categories.map((c, i) => (
        <details key={c} className="group" open={i === 0}>
          <summary><h2>{c}</h2></summary>
          <div className="list">
            {lines.filter((l) => category(l) === c).map((l) => (
              <Link key={l.id} className="row line" href={`/ligne?id=${l.slug}`}>
                <Badge line={l} />
                <span className="name">{l.long || `Ligne ${l.short}`}</span>
              </Link>
            ))}
          </div>
        </details>
      ))}
    </>
  );
}

export function LinePage() {
  const slug = useSearchParams().get("id") ?? "";
  return <LineView key={slug} slug={slug} />;
}

function LineView({ slug }: { slug: string }) {
  const net = useNetwork();
  const now = useNow();
  const network = net.data;
  const index = network?.lines.findIndex((l) => l.slug === slug) ?? -1;
  const line = network?.lines[index];
  const detail = useLine(line?.slug);
  const live = useRealtime(now);
  const [side, setSide] = useState(0);
  const direction = detail.data?.directions[side];
  const lines = useMemo(() => direction && line && [{ points: direction.shape, color: line.color }], [direction, line]);

  if (net.error) return <Failed retry={net.retry} />;
  if (!network) return <Loading />;
  if (!line) return <><h1>Ligne introuvable</h1><Notice>Cette ligne n'existe pas ou plus dans les horaires actuels.</Notice></>;
  return (
    <>
      <title>{`Ligne ${line.short} · Vitaapp`}</title>
      <div className="title line-title"><Badge line={line} /><h1>{line.long || `Ligne ${line.short}`}</h1></div>
      <Expired network={network} now={now} />
      <Alerts alerts={live.rt?.alerts.filter((a) => a.routes.includes(line.id)) ?? []} now={now} />
      {category(line) === "À la demande" && line.phone && (
        <p className="muted">Ligne sur réservation : <a href={`tel:${line.phone.replace(/\D/g, "")}`}>{line.phone.replaceAll(".", " ")}</a></p>
      )}
      {detail.error && <Failed retry={detail.retry} />}
      {!detail.data && !detail.error && <Loading />}
      {detail.data && !direction && <Notice>Aucun trajet prévu sur cette ligne pendant la période couverte.</Notice>}
      {detail.data && direction && lines && (
        <>
          {detail.data.directions.length > 1 && (
            <div className="sides" role="group" aria-label="Direction">
              {detail.data.directions.map((d, i) => (
                <button key={i} aria-pressed={i === side} onClick={() => setSide(i)}>Vers {d.headsign}</button>
              ))}
            </div>
          )}
          <MapView network={network} live={live} now={now} lines={lines} stops={direction.stops} show={(b) => b.line === index} />
          <BusCount live={live} network={network} now={now} line={index} />
          <ol className="stops" style={{ "--line": line.color } as React.CSSProperties}>
            {direction.stops.map((s, i) => (
              <li key={i}><Link href={`/arret?id=${network.stops[s].slug}`}>{network.stops[s].name}</Link></li>
            ))}
          </ol>
          <p className="muted">Trajet le plus fréquent ; certaines courses desservent d'autres arrêts.</p>
        </>
      )}
    </>
  );
}
