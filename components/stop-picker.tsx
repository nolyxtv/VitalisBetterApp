"use client";
import { useId, useState } from "react";
import { nameOf } from "@/lib/hooks/journeys";
import { HERE } from "@/lib/links";
import { searchStops } from "@/lib/search";
import type { Network, Stop } from "@/lib/types";

type Props = { label: string; value: string; network: Network; favorites: Stop[]; onPick: (slug: string) => void };

/** Choix d'un arrêt : favoris et position d'abord, puis recherche. */
export function StopPicker({ label, value, network, favorites, onPick }: Props) {
  const [query, setQuery] = useState<string>();
  const [active, setActive] = useState(-1);
  const id = useId();
  const open = query !== undefined;
  const words = query?.trim() ?? "";
  const found = words ? searchStops(network.stops, words, 6) : favorites.slice(0, 6);
  const options = found.map((s) => ({ slug: s.slug, name: s.name, favorite: favorites.includes(s) }));
  if (!words) options.unshift({ slug: HERE, name: "Ma position", favorite: false });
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
