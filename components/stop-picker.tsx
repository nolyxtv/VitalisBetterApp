"use client";
import { useEffect, useId, useMemo, useState } from "react";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE } from "@/lib/links";
import { searchSpots, spotOf, spots } from "@/lib/places";
import { searchStops } from "@/lib/search";
import type { Network, Stop } from "@/lib/types";

type Props = { label: string; value: string; network: Network; favorites: Stop[]; onPick: (slug: string) => void };

/** Choix d'un arrêt ou d'un lieu : position, favoris et lieux connus d'abord, puis recherche. */
export function StopPicker({ label, value, network, favorites, onPick }: Props) {
  const [query, setQuery] = useState<string>();
  const [active, setActive] = useState(-1);
  const id = useId();
  const open = query !== undefined;
  const words = query?.trim() ?? "";
  const found = words ? searchStops(network.stops, words, 6) : favorites.slice(0, 6);
  const places = useMemo(() => spots(network), [network]);
  const stops = found.map((s) => ({ slug: s.slug, name: s.name, note: favorites.includes(s) ? "Favori" : "" }));
  const matching = (words ? searchSpots(places, words).slice(0, 4) : places).map((p) => ({ slug: p.id, name: p.name, note: `Arrêt ${p.stop.name}` }));
  const options = words ? [...matching, ...stops] : [{ slug: HERE, name: "Ma position", note: "" }, ...stops, ...matching];
  const spot = spotOf(network, value);
  // La liste défile : l'option choisie au clavier doit rester visible.
  useEffect(() => { if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" }); }, [id, active]);
  const pick = (slug: string) => { onPick(slug); setQuery(undefined); setActive(-1); };
  return (
    <div className="picker">
      <label htmlFor={id}>{label}</label>
      <input
        id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off" placeholder="Un lieu ou un arrêt"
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
      {spot && !open && <small className="via">Arrêt {spot.stop.name}</small>}
      {open && (
        <ul id={`${id}-l`} role="listbox" aria-label={label}>
          {options.map((o, i) => (
            // mousedown précède la perte de focus, qui ferme la liste
            <li key={o.slug} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(o.slug); (document.activeElement as HTMLElement)?.blur(); }}>
              {o.name}{o.note && <small>{o.note}</small>}
            </li>
          ))}
          {!options.length && <li className="muted">Aucun lieu ni arrêt trouvé</li>}
        </ul>
      )}
    </div>
  );
}
