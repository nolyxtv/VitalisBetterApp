"use client";
import Link from "next/link";
import { useRecents } from "@/lib/hooks/device";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE, stopLink, tripLink } from "@/lib/links";
import type { Network } from "@/lib/types";
import { Tile, type IconName } from "./icons";

type Row = { key: string; icon: IconName; name: string; note: string; href: string };

/** Derniers arrêts et itinéraires consultés, à rouvrir d'un toucher. */
export function Recents({ network }: { network: Network }) {
  const { list, clear } = useRecents();
  // Un arrêt peut disparaître d'une grille d'horaires à l'autre.
  const rows = list.flatMap((key): Row[] => {
    const [from, to] = key.split(">");
    const [start, end] = [nameOf(network, from), nameOf(network, to ?? from)];
    if (!start || !end) return [];
    return to === undefined
      ? [{ key, icon: "stop", name: end, note: "Prochains bus", href: stopLink(from) }]
      : [{ key, icon: "trip", name: end, note: `Itinéraire depuis ${from === HERE ? "ma position" : start}`, href: tripLink({ de: from, vers: to }) }];
  });
  if (!rows.length) return null;
  return (
    <section>
      <div className="heading">
        <h2>Récents</h2>
        <button className="button" onClick={clear}>Effacer<span className="sr"> l'historique</span></button>
      </div>
      <div className="list">
        {rows.map((r) => (
          <Link className="row recent" key={r.key} href={r.href}>
            <Tile name={r.icon} />
            <span className="name">{r.name}<small className="under">{r.note}</small></span>
          </Link>
        ))}
      </div>
    </section>
  );
}
