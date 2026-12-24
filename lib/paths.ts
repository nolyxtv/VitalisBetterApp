import { encode, lengths, project, simplify, slice, type Point } from "./geo";

/** « quai|quai suivant » → tracé suivi par le bus entre les deux (polyline encodée). */
export type Paths = Record<string, string>;
export const pathKey = (a: string, b: string) => `${a}|${b}`;

export type Call = { id: string; at: Point; dist?: number };

/** Découpe le tracé d'une course entre ses arrêts. Un arrêt trop loin du tracé ne donne rien. */
export function cut(shape: Point[], calls: Call[]): [key: string, path: string][] {
  const cum = lengths(shape);
  const total = cum.at(-1) ?? 0;
  const last = calls.at(-1)?.dist;
  // Les distances du GTFS lèvent l'ambiguïté quand un tracé repasse au même endroit.
  const scale = last ? total / last : 0;
  const out: [string, string][] = [];
  let previous: { id: string; at: number } | undefined;
  let floor = 0;
  let straight = 0;
  calls.forEach((c, i) => {
    if (i) straight = lengths([calls[i - 1].at, c.at])[1];
    const hint = scale && c.dist !== undefined ? c.dist * scale : undefined;
    const [from, to] = hint === undefined ? [floor, i ? floor + straight * 3 + 500 : 500] : [Math.max(floor, hint - 250), hint + 250];
    const spot = project(shape, cum, c.at, Math.min(from, total), Math.min(Math.max(from, to), total));
    if (spot.off > 150) { previous = undefined; return; }
    if (previous && spot.at > previous.at && previous.id !== c.id)
      out.push([pathKey(previous.id, c.id), encode(simplify(slice(shape, cum, previous.at, spot.at), 3))]);
    previous = { id: c.id, at: spot.at };
    floor = spot.at;
  });
  return out;
}
