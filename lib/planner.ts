import { dayKey, dayStart, distance } from "./schedule";
import type { Network, Pattern, Planner, Realtime, TripUpdate } from "./types";

export type Place = { stop: number } | { lat: number; lon: number };
export type WalkLeg = { kind: "walk"; from?: number; to?: number; dep: number; arr: number };
export type BusLeg = {
  kind: "bus"; line: number; headsign: string; trip: string; from: number; to: number;
  /** Quais desservis, montée et descente comprises. */
  quays: string[];
  /** Jour de la course et numéros d'ordre de montée et de descente, pour la suivre. */
  day: string; board: number; alight: number;
  dep: number; arr: number; scheduled: number; live: boolean; onDemand: boolean;
};
export type Journey = { dep: number; arr: number; legs: (WalkLeg | BusLeg)[] };

const MAX_RIDES = 3;
/** Marge pour changer de bus au même arrêt ; la moitié après une marche, déjà comptée large. */
const CHANGE = 120;
/** Un bus de plus doit faire gagner au moins ce temps. */
const WORTH = 300;
const HORIZON = 18 * 3600;
const NEAR = 500;
/** Marche acceptée, à vol d'oiseau, entre une position ou une adresse et un arrêt. */
export const REACH = 1200;

/** Durée de marche : détour de 30 % par rapport à la ligne droite, 4,5 km/h. */
export const walkTime = (meters: number) => Math.round((meters * 1.3) / 1.25);

type Course = { trip: string; day: string; start: number; offsets: number[]; times: number[]; live: boolean };
type Access = Map<number, number>;

/** Heures d'une course avec le direct ; un arrêt non desservi vaut NaN. Undefined si la course est supprimée. */
export function liveTimes(times: number[], seqs: number[], update: TripUpdate): number[] | undefined {
  if (update.canceled) return undefined;
  const bySeq = new Map(update.stops.map((s) => [s.seq, s]));
  let delay = update.stops.length ? undefined : update.delay;
  return times.map((time, i) => {
    const s = bySeq.get(seqs[i]);
    if (s?.rel === 1) return NaN;
    if (s?.time) { delay = s.time - time; return s.time; }
    if (s?.delay !== undefined) delay = s.delay;
    return time + (delay ?? 0);
  });
}

type At = { lat: number; lon: number };
/** Vraie durée de marche entre deux points, si elle est connue. */
export type Walked = (a: At, b: At) => number | undefined;
/** Départs examinés avant le dernier possible, pour une heure d'arrivée. */
const EARLIER = 5400;

/** Prépare le réseau pour des recherches à partir de `time` (algorithme RAPTOR). */
export function createPlanner(network: Network, planner: Planner, time: number, rt?: Realtime, walked?: Walked) {
  const walking = (a: At, b: At) => walked?.(a, b) ?? walkTime(distance(a, b));
  const groupOf = new Map(network.stops.flatMap((s, i) => s.ids.map((id) => [id, i] as const)));
  const quayGroup = planner.quays.map((id) => groupOf.get(id)!);
  const patterns: { p: Pattern; stops: number[]; courses: Course[] }[] = [];
  const noon = dayStart(dayKey(time)) + 43200;
  const days = [-1, 0, 1].map((shift) => {
    const day = dayKey(noon + shift * 86400);
    return { day, start: dayStart(day), active: new Set(network.days[day]) };
  });
  for (const p of planner.patterns) {
    const courses: Course[] = [];
    for (const { day, start, active } of days)
      for (const [service, first, profile, trip] of p.trips) {
        if (!active.has(service)) continue;
        const [begin, offsets] = [start + first, p.profiles[profile]];
        if (begin > time + HORIZON || begin + offsets.at(-1)! < time - 3600) continue;
        const update = rt?.trips[trip];
        const applies = update && (update.date ? update.date === day : Math.abs(begin - time) < 3 * 3600);
        const planned = offsets.map((o) => begin + o);
        const times = applies ? liveTimes(planned, p.seqs, update) : planned;
        if (times) courses.push({ trip, day, start: begin, offsets, times, live: !!applies });
      }
    const stops = p.quays.map((q) => quayGroup[q]);
    // Une course qui saute des arrêts est traitée à part, pour ne pas masquer la suivante.
    const whole = courses.filter((c) => !c.times.some(Number.isNaN));
    if (whole.length) patterns.push({ p, stops, courses: whole });
    for (const c of courses) if (!whole.includes(c)) patterns.push({ p, stops, courses: [c] });
  }
  const serving: [pattern: number, position: number][][] = network.stops.map(() => []);
  patterns.forEach(({ stops }, i) => stops.forEach((s, k) => serving[s].push([i, k])));
  const used = network.stops.flatMap((_, i) => (serving[i].length ? [i] : []));

  const around = (at: { lat: number; lon: number }, limit: number): Access =>
    new Map(used.flatMap((i) => {
      const d = distance(at, network.stops[i]);
      return d <= limit ? [[i, walking(at, network.stops[i])] as const] : [];
    }));
  const cache = new Map<number, Access>();
  const neighbours = (stop: number) => {
    let known = cache.get(stop);
    if (!known) cache.set(stop, (known = around(network.stops[stop], NEAR)));
    return known;
  };
  const access = (place: Place): Access => ("stop" in place ? new Map(neighbours(place.stop)).set(place.stop, 0) : around(place, REACH));

  type Ride = { pattern: number; course: Course; on: number; off: number };
  function search(from: Access, to: Access, origin: Place, target: Place, t: number): Journey[] {
    const size = network.stops.length;
    const fill = () => new Float64Array(size).fill(Infinity);
    const found: Journey[] = [];
    const best = fill();
    let bestEnd = Infinity;
    // Par nombre de bus pris : heure d'arrivée, bus emprunté, et arrêt d'où l'on vient à pied.
    const at = [fill()];
    const rides: (Ride | undefined)[][] = [[]];
    const walks: (number | undefined)[][] = [[]];
    let marked = new Set<number>();
    for (const [s, walk] of from) { at[0][s] = t + walk; marked.add(s); }

    for (let k = 1; k <= MAX_RIDES && marked.size; k++) {
      const [ready, now, ride, walk] = [at[k - 1], fill(), [] as Ride[], [] as number[]];
      const queue = new Map<number, number>();
      for (const s of marked) for (const [i, pos] of serving[s]) queue.set(i, Math.min(queue.get(i) ?? Infinity, pos));
      const reached = new Set<number>();
      for (const [i, first] of queue) {
        const { p, stops, courses } = patterns[i];
        let course: Course | undefined;
        let on = 0;
        for (let pos = first; pos < stops.length; pos++) {
          const s = stops[pos];
          const time = course?.times[pos];
          if (course && time !== undefined && !(p.rules[pos] & 2) && time < Math.min(best[s], bestEnd)) {
            now[s] = best[s] = time;
            ride[s] = { pattern: i, course, on, off: pos };
            reached.add(s);
          }
          if (p.rules[pos] & 1 || ready[s] === Infinity || pos === stops.length - 1) continue;
          const min = ready[s] + (k === 1 ? 0 : walks[k - 1][s] === undefined ? CHANGE : CHANGE / 2);
          for (const c of courses)
            if (c.times[pos] >= min && (!course || c.times[pos] < course.times[pos])) { course = c; on = pos; }
        }
      }
      // Seules les arrivées en bus se prolongent à pied.
      const byBus = Float64Array.from(now);
      at.push(now);
      rides.push(ride);
      walks.push(walk);
      marked = new Set(reached);
      for (const s of reached)
        for (const [n, seconds] of neighbours(s))
          if (n !== s && byBus[s] + seconds < Math.min(now[n], best[n], bestEnd)) {
            now[n] = best[n] = byBus[s] + seconds;
            walk[n] = s;
            marked.add(n);
          }
      let end: number | undefined;
      for (const [s, seconds] of to)
        if (ride[s] && byBus[s] + seconds < bestEnd) { bestEnd = byBus[s] + seconds; end = s; }
      if (end !== undefined) found.push(trace(k, end));
    }

    function trace(k: number, end: number): Journey {
      const legs: Journey["legs"] = [];
      const last = to.get(end)!;
      if (last) {
        const dep = rides[k][end]!.course.times[rides[k][end]!.off];
        legs.push({ kind: "walk", from: end, to: "stop" in target ? target.stop : undefined, dep, arr: dep + last });
      }
      for (let [round, s] = [k, end]; round > 0; round--) {
        const r = rides[round][s]!;
        const { p, stops } = patterns[r.pattern];
        const board = stops[r.on];
        const dep = r.course.times[r.on];
        legs.unshift({
          kind: "bus", line: p.line, headsign: p.headsign, trip: r.course.trip, from: board, to: s,
          day: r.course.day, board: p.seqs[r.on], alight: p.seqs[r.off],
          quays: p.quays.slice(r.on, r.off + 1).map((q) => planner.quays[q]),
          dep, arr: r.course.times[r.off], scheduled: r.course.start + r.course.offsets[r.on],
          live: r.course.live, onDemand: (p.rules[r.on] & 4) > 0,
        });
        const before = round > 1 ? walks[round - 1][board] : undefined;
        if (round === 1) {
          const seconds = from.get(board)!;
          if (seconds) legs.unshift({ kind: "walk", from: "stop" in origin ? origin.stop : undefined, to: board, dep: dep - seconds, arr: dep });
        } else if (before !== undefined) {
          const start = rides[round - 1][before]!;
          const left = start.course.times[start.off];
          legs.unshift({ kind: "walk", from: before, to: board, dep: left, arr: left + neighbours(before).get(board)! });
        }
        s = before ?? board;
      }
      return { dep: legs[0].dep, arr: legs.at(-1)!.arr, legs };
    }
    return found;
  }

  /** Prochains trajets, ou derniers trajets arrivant avant `by`, sans ceux qu'un autre égale ou bat sur le départ, l'arrivée et le nombre de bus. */
  return function plan(origin: Place, target: Place, count = 5, by?: number): Journey[] {
    // De vraies durées de marche ont pu arriver depuis la dernière recherche.
    cache.clear();
    const [from, to] = [access(origin), access(target)];
    const place = (p: Place) => ("stop" in p ? network.stops[p.stop] : p);
    const onFoot = walking(place(origin), place(target));
    const rides = (j: Journey) => j.legs.filter((l) => l.kind === "bus").length;
    const beats = (a: Journey, b: Journey) =>
      rides(a) <= rides(b) && Math.max(0, b.dep - a.dep) + Math.max(0, a.arr - b.arr) <= WORTH * (rides(b) - rides(a));
    let kept: Journey[] = [];
    let t = time;
    let latest = Infinity;
    if (by !== undefined) {
      const inTime = (start: number) => search(from, to, origin, target, start).some((j) => j.arr <= by);
      if (time >= by || !inTime(time)) return [];
      // Partir plus tard ne fait jamais arriver plus tôt : le dernier départ possible se trouve par dichotomie.
      let end = by;
      latest = time;
      while (end - latest > 30) {
        const middle = (latest + end) / 2;
        if (inTime(middle)) latest = middle; else end = middle;
      }
      t = Math.max(time, latest - EARLIER);
    }
    const enough = () => by === undefined && kept.length >= count;
    for (let i = 0; i < (by === undefined ? 12 : 40) && !enough() && t <= latest + 30; i++) {
      const found = search(from, to, origin, target, t).filter((j) => by === undefined || j.arr <= by);
      if (!found.length) break;
      t = Math.min(...found.map((j) => j.dep)) + 1;
      kept = [...kept, ...found.filter((j) => j.arr - j.dep < onFoot)];
      kept = kept.filter((j, n) => !kept.some((o, m) => m !== n && beats(o, j) && !(beats(j, o) && n < m)));
    }
    kept.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
    // Pour une heure d'arrivée, le départ le plus tardif d'abord.
    return by === undefined ? kept.slice(0, count) : kept.reverse().slice(0, count);
  };
}
