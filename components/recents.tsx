"use client";
import Link from "next/link";
import { useRecents } from "@/lib/hooks/device";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE, stopLink, tripLink } from "@/lib/links";
import type { Network } from "@/lib/types";

const icons = {
  stop: "M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2zM4 12h16M7 17v3M17 17v3M8 14.500v.01M16 14.500v.01",
  trip: "M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
};

/** Derniers arrêts et itinéraires consultés, à rouvrir d'un toucher. */
export function Recents({ network }: { network: Network }) {
  const { list, clear } = useRecents();
  // Un arrêt peut disparaître d'une grille d'horaires à l'autre.
  const rows = list.flatMap((key) => {
    const [from, to] = key.split(">");
    const [start, end] = [nameOf(network, from), nameOf(network, to ?? from)];
    if (!start || !end) return [];
    return to === undefined
      ? [{ key, icon: icons.stop, name: end, note: "Prochains bus", href: stopLink(from) }]
      : [{ key, icon: icons.trip, name: end, note: `Itinéraire depuis ${from === HERE ? "ma position" : start}`, href: tripLink({ de: from, vers: to }) }];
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
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={r.icon} /></svg>
            <span className="name">{r.name}<small className="under">{r.note}</small></span>
          </Link>
        ))}
      </div>
    </section>
  );
}
