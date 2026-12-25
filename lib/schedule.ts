import { meters } from "./geo";
import type { Alert, Network, Passage, Realtime, StopTimes, StopUpdate, TripUpdate } from "./types";

const TZ = "Europe/Paris";
const DAY = 86400;

const parisDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});
const parisHour = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" });
const parisClock = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/** Date de Poitiers au format AAAAMMJJ. */
export const dayKey = (epoch: number) => parisDate.format(epoch * 1000).replaceAll("-", "");
export const clock = (epoch: number) => parisClock.format(epoch * 1000);
/** AAAAMMJJ → JJ/MM/AAAA */
export const frenchDate = (day: string) => `${day.slice(6)}/${day.slice(4, 6)}/${day.slice(0, 4)}`;

/** Origine des horaires GTFS : midi heure locale moins 12 h (minuit, sauf aux changements d'heure). */
export function dayStart(day: string) {
  const noonUtc = Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6), 12) / 1000;
  const offset = +parisHour.format(noonUtc * 1000) - 12;
  return noonUtc - offset * 3600 - 12 * 3600;
}

export type Departure = {
  key: string;
  /** Course, jour et numéro d'ordre de l'arrêt, pour suivre ce bus. */
  trip: string;
  day: string;
  seq: number;
  line: number;
  headsign: string;
  scheduled: number;
  expected: number;
  live: boolean;
  status: "ok" | "canceled" | "skipped";
  onDemand: boolean;
};

function stopUpdate(update: TripUpdate, stopId: string, seq: number): { exact: boolean; u: StopUpdate } | undefined {
  // Un même arrêt peut revenir deux fois dans une course en boucle : le numéro d'ordre prime.
  const exact =
    update.stops.find((s) => s.seq === seq) ??
    update.stops.find((s) => s.seq === undefined && s.stop === stopId);
  if (exact) return { exact: true, u: exact };
  // Sinon, le dernier retard annoncé en amont se propage.
  let previous: StopUpdate | undefined;
  for (const s of update.stops)
    if (s.seq !== undefined && s.seq < seq && (!previous || s.seq > previous.seq!)) previous = s;
  return previous && { exact: false, u: previous };
}

function applyRealtime(p: Passage, day: string, scheduled: number, now: number, rt?: Realtime) {
  const none = { expected: scheduled, live: false, status: "ok" as const };
  const update = rt?.trips[p[4]];
  if (!update) return none;
  if (update.date ? update.date !== day : Math.abs(scheduled - now) > 3 * 3600) return none;
  if (update.canceled) return { expected: scheduled, live: true, status: "canceled" as const };
  const found = stopUpdate(update, p[5], p[6]);
  if (found?.exact && found.u.rel === 1) return { expected: scheduled, live: true, status: "skipped" as const };
  if (found?.u.rel === 2) return none;
  if (found?.exact && found.u.time) return { expected: found.u.time, live: true, status: "ok" as const };
  const delay = found?.u.delay ?? (update.stops.length ? undefined : update.delay);
  return delay === undefined ? none : { expected: scheduled + delay, live: true, status: "ok" as const };
}

/** Prochains passages à un arrêt, retards compris, triés par heure attendue. */
export function departures(network: Network, stop: StopTimes, now: number, rt?: Realtime, horizon = DAY): Departure[] {
  const out: Departure[] = [];
  const today = dayStart(dayKey(now)) + DAY / 2;
  // La veille compte : après minuit, ses dernières courses roulent encore (heures > 24:00).
  for (const shift of [-1, 0, 1]) {
    const day = dayKey(today + shift * DAY);
    const active = new Set(network.days[day]);
    if (!active.size) continue;
    const start = dayStart(day);
    for (const p of stop.times) {
      if (!active.has(p[2])) continue;
      const scheduled = start + p[3];
      if (scheduled > now + horizon || scheduled < now - 3 * 3600) continue;
      const live = applyRealtime(p, day, scheduled, now, rt);
      if (live.expected < now - 30) continue;
      out.push({
        key: `${day}|${p[4]}|${p[6]}`,
        trip: p[4],
        day,
        seq: p[6],
        line: p[0],
        headsign: stop.headsigns[p[1]],
        scheduled,
        onDemand: p[7] === 1,
        ...live,
      });
    }
  }
  return out.sort((a, b) => a.expected - b.expected);
}

export const activeAlerts = (alerts: Alert[], now: number) =>
  alerts.filter((a) => !a.periods.length || a.periods.some(([s, e]) => s <= now && (!e || now < e)));

export const distance = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => meters([a.lat, a.lon], [b.lat, b.lon]);

export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Passages d'une même ligne vers une même destination. */
export type Group = { key: string; line: number; headsign: string; next: Departure; list: Departure[] };

/** Regroupe des passages triés : une ligne à l'écran par bus, le premier qui passe vraiment en tête. */
export function groupDepartures(list: Departure[]): Group[] {
  const groups = new Map<string, Group>();
  for (const d of list) {
    const key = `${d.line}|${d.headsign}`;
    const g = groups.get(key);
    if (!g) groups.set(key, { key, line: d.line, headsign: d.headsign, next: d, list: [d] });
    else {
      g.list.push(d);
      if (g.next.status !== "ok" && d.status === "ok") g.next = d;
    }
  }
  const off = (g: Group) => +(g.next.status !== "ok");
  return [...groups.values()].sort((a, b) => off(a) - off(b) || a.next.expected - b.next.expected);
}
