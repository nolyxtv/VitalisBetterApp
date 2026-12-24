import { normalize } from "./schedule";
import type { Stop } from "./types";

/** Arrêts dont chaque mot cherché commence un mot du nom, sans tenir compte des accents. */
export function searchStops(stops: Stop[], query: string, limit = 12): Stop[] {
  const words = normalize(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const whole = words.join(" ");
  return stops
    .map((s) => ({ s, name: normalize(s.name) }))
    .filter(({ name }) => {
      const parts = name.split(" ");
      return words.every((w) => parts.some((p) => p.startsWith(w)));
    })
    .sort((a, b) => +b.name.startsWith(whole) - +a.name.startsWith(whole) || b.s.lines.length - a.s.lines.length)
    .slice(0, limit)
    .map(({ s }) => s);
}
