"use client";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { addressOf } from "@/lib/address";
import { useLine, useNetwork } from "@/lib/hooks/data";
import { useFavorites } from "@/lib/hooks/device";
import { useNow, useRealtime } from "@/lib/hooks/live";
import { isSchool } from "@/lib/lines";
import { spotOf } from "@/lib/places";
import { buses } from "@/lib/positions";
import type { Network } from "@/lib/types";
import { Icon } from "./icons";
import { MapView } from "./map-view";
import { StopPicker } from "./stop-picker";
import { Failed, Loading } from "./ui";

export function MapPage() {
  const stop = useSearchParams().get("arret") ?? "";
  const net = useNetwork();
  return (
    <>
      <h1 className="sr">Carte des arrêts et des bus</h1>
      {net.error && <Failed retry={net.retry} />}
      {!net.data && !net.error && <Loading />}
      {net.data && <NetworkMap key={stop} network={net.data} stop={stop} />}
    </>
  );
}

function NetworkMap({ network, stop }: { network: Network; stop: string }) {
  const now = useNow();
  const live = useRealtime(now);
  /** Arrêt, lieu ou adresse cherché. `turn` : le même choix refait y ramène la carte. */
  const [found, setFound] = useState({ id: stop, turn: 0 });
  /** Seule ligne affichée. */
  const [line, setLine] = useState<number>();
  const { list: slugs } = useFavorites();
  const favorites = useMemo(() => slugs.flatMap((slug) => network.stops.find((s) => s.slug === slug) ?? []), [slugs, network]);

  const detail = useLine(line === undefined ? undefined : network.lines[line].slug);
  const route = useMemo(() => {
    if (line === undefined || !detail.data) return undefined;
    const [first, ...others] = detail.data.directions;
    if (!first) return undefined;
    // Les terminus aux deux bouts : la carte les garde toujours.
    const stops = [...first.stops.slice(0, -1), ...others.flatMap((d) => d.stops), first.stops.at(-1)!];
    return { stops, color: network.lines[line].color, paths: detail.data.directions.map((d) => d.shape) };
  }, [line, detail.data, network]);

  // Lignes proposées : celles qui roulent en ce moment.
  const running = useMemo(() => (live.rt ? [...new Set(buses(network, live.rt, now).map((b) => b.line))] : []), [network, live.rt, now]);
  const choices = [...new Set([...running, ...(line === undefined ? [] : [line])])].filter((i) => !isSchool(network.lines[i])).sort((a, b) => a - b);

  const address = useMemo(() => addressOf(found.id), [found.id]);
  const focus = address ? undefined : (spotOf(network, found.id)?.stop.slug ?? (found.id || undefined));
  const find = (id: string) => { setLine(undefined); setFound({ id, turn: found.turn + 1 }); };
  const note = live.status === "down" ? "Direct indisponible : les bus ne s'affichent pas." : live.status === "ok" && !running.length ? "Aucun bus en route pour le moment." : "";
  return (
    <MapView network={network} live={live} now={now} focus={focus} turn={found.turn} place={address} line={line} route={route}>
      <div className="map-tools">
        <div className="map-search">
          <Icon name="search" size={22} />
          <StopPicker label="Chercher sur la carte" value={found.id} network={network} favorites={favorites} own={false} onPick={find} />
          {found.id && <button aria-label="Effacer la recherche" onClick={() => find("")}>×</button>}
        </div>
        {choices.length > 0 && (
          <div className="line-filter" role="group" aria-label="N'afficher qu'une ligne">
            {choices.map((i) => {
              const l = network.lines[i];
              return <button key={l.id} aria-label={`Ligne ${l.short}`} aria-pressed={i === line} style={{ background: l.color, color: l.text }} onClick={() => setLine(i === line ? undefined : i)}>{l.short}</button>;
            })}
          </div>
        )}
        {note && <p role="status">{note}</p>}
      </div>
    </MapView>
  );
}
