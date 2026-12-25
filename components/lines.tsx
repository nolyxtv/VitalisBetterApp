"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLine, useNetwork } from "@/lib/hooks/data";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { categories, category, searchLines } from "@/lib/lines";
import { stopLink } from "@/lib/links";
import { MapView } from "./map-view";
import { Alerts, Banner, BusCount, Expired, Failed, LineRow, Loading, Notice, Phone, Views } from "./ui";

export function LinesPage() {
  const [query, setQuery] = useState("");
  const net = useNetwork();
  if (net.error) return <Failed retry={net.retry} />;
  if (!net.data) return <Loading />;
  const { lines } = net.data;
  const found = searchLines(lines, query);
  return (
    <>
      <Banner>
        <h1>Lignes</h1>
        <input
          type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Numéro ou destination" aria-label="Chercher une ligne" autoComplete="off" enterKeyHint="search"
        />
      </Banner>
      {query.trim() && (found.length
        ? <div className="list">{found.map((l) => <LineRow key={l.id} line={l} />)}</div>
        : <p className="muted">Aucune ligne ne correspond à « {query.trim()} ».</p>)}
      {!query.trim() && categories.map((c, i) => (
        <details key={c} className="group fold" open={i === 0}>
          <summary><h2>{c}</h2></summary>
          <div className="list">
            {lines.filter((l) => category(l) === c).map((l) => <LineRow key={l.id} line={l} />)}
          </div>
        </details>
      ))}
    </>
  );
}

export function LinePage() {
  const params = useSearchParams();
  const slug = params.get("id") ?? "";
  return <LineView key={slug} slug={slug} toward={params.get("vers") ?? undefined} />;
}

function LineView({ slug, toward }: { slug: string; toward?: string }) {
  const net = useNetwork();
  const now = useNow();
  const network = net.data;
  const index = network?.lines.findIndex((l) => l.slug === slug) ?? -1;
  const line = network?.lines[index];
  const detail = useLine(line?.slug);
  const live = useRealtime(now);
  const [chosen, setSide] = useState<number>();
  const [view, setView] = useState<"stops" | "map">("stops");
  const side = chosen ?? Math.max(0, detail.data?.directions.findIndex((d) => d.headsign === toward) ?? 0);
  const direction = detail.data?.directions[side];
  const lines = useMemo(() => direction && line && [{ points: direction.shape, color: line.color }], [direction, line]);

  if (net.error) return <Failed retry={net.retry} />;
  if (!network) return <Loading />;
  if (!line) return <><h1>Ligne introuvable</h1><Notice>Cette ligne n'existe pas ou plus dans les horaires actuels.</Notice></>;
  return (
    <>
      <title>{`Ligne ${line.short} · Vitaapp`}</title>
      <Banner line={line}>
        <div className="line-title"><span className="line-number"><span className="sr">Ligne </span>{line.short}</span><h1>{line.long || `Ligne ${line.short}`}</h1></div>
      </Banner>
      <Expired network={network} now={now} />
      <Alerts alerts={live.rt?.alerts.filter((a) => a.routes.includes(line.id)) ?? []} now={now} />
      {category(line) === "À la demande" && line.phone && (
        <p className="muted">Ligne sur réservation : <Phone number={line.phone} /></p>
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
          <Views label="Affichage" value={view} pick={setView} options={{ stops: "Arrêts", map: "Carte" }} />
          {view === "map" ? (
            <div className="alone">
              <MapView network={network} live={live} now={now} lines={lines} stops={direction.stops} show={(b) => b.line === index} />
              <BusCount live={live} network={network} now={now} line={index} />
            </div>
          ) : <ol className="stops" style={{ "--line": line.color } as React.CSSProperties}>
            {direction.stops.map((s, i) => (
              <li key={i}><Link href={stopLink(network.stops[s].slug)}>{network.stops[s].name}</Link></li>
            ))}
          </ol>}
          <p className="muted">Trajet le plus fréquent ; certaines courses desservent d'autres arrêts.</p>
        </>
      )}
    </>
  );
}
