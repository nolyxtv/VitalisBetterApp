import { normalize } from "./schedule";
import type { Line, Network, Stop } from "./types";

export const categories = ["Lignes régulières", "À la demande", "Navettes", "Scolaires"] as const;

export function category(line: Line): (typeof categories)[number] {
  if (/^flex/i.test(line.long)) return "À la demande";
  if (/^navette/i.test(line.long)) return "Navettes";
  if (/^(scolaire|primaire)/i.test(line.long)) return "Scolaires";
  return "Lignes régulières";
}

export const isSchool = (line: Line) => category(line) === "Scolaires";

/** Lignes d'un arrêt, sans les circuits scolaires : très nombreux, ils noieraient les autres. */
export const usualLines = (network: Network, stop: Stop) => stop.lines.map((i) => network.lines[i]).filter((l) => !isSchool(l));

/** Lignes dont le numéro commence par la recherche, puis celles dont le nom la contient. Les scolaires en dernier. */
export function searchLines(lines: Line[], query: string): Line[] {
  const wanted = normalize(query);
  if (!wanted) return [];
  const rank = (l: Line) => {
    const short = normalize(l.short);
    if (short === wanted) return 0;
    const match = short.startsWith(wanted) ? 1 : wanted.length > 1 && ` ${normalize(l.long)}`.includes(` ${wanted}`) ? 2 : NaN;
    return match + (isSchool(l) ? 2 : 0);
  };
  return lines
    .map((l) => ({ l, r: rank(l) }))
    .filter(({ r }) => !Number.isNaN(r))
    .sort((a, b) => a.r - b.r)
    .map(({ l }) => l);
}
