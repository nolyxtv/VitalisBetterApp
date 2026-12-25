import { liveTimes } from "./planner";
import { dayStart } from "./schedule";
import type { Network, Planner, Realtime } from "./types";

/** Un bus à suivre : sa course, son jour, et les numéros d'ordre (stop_sequence) de montée et de descente. */
export type RideRef = { trip: string; day: string; board?: number; alight?: number };
export type Call = { seq: number; quay: string; stop: number; time: number; skipped: boolean };
export type Ride = { line: number; headsign: string; live: boolean; canceled: boolean; calls: Call[] };

/** Tous les arrêts d'une course, à l'heure du direct si elle y figure. */
export function findRide(network: Network, planner: Planner, { trip, day }: RideRef, now: number, rt?: Realtime): Ride | undefined {
  const stopOf = new Map(network.stops.flatMap((s, i) => s.ids.map((id) => [id, i] as const)));
  const found = rt?.trips[trip];
  for (const p of planner.patterns) {
    const t = p.trips.find((x) => x[3] === trip);
    if (!t) continue;
    const start = dayStart(day) + t[1];
    const update = found && (found.date ? found.date === day : Math.abs(start - now) < 3 * 3600) ? found : undefined;
    const planned = p.profiles[t[2]].map((o) => start + o);
    const times = (update && liveTimes(planned, p.seqs, update)) ?? planned;
    const calls = p.quays.map((q, i): Call => {
      const quay = planner.quays[q];
      return { seq: p.seqs[i], quay, stop: stopOf.get(quay)!, time: Number.isNaN(times[i]) ? planned[i] : times[i], skipped: Number.isNaN(times[i]) };
    });
    return { line: p.line, headsign: p.headsign, live: !!update, canceled: !!update?.canceled, calls };
  }
  // Circuits scolaires : absents du planificateur, connus seulement en direct.
  const line = network.lines.findIndex((l) => l.id === found?.route);
  if (!found || line < 0 || (found.date && found.date !== day)) return undefined;
  const calls = found.stops.flatMap((s): Call[] => {
    const stop = stopOf.get(s.stop ?? "");
    return stop === undefined || s.seq === undefined || !s.time ? [] : [{ seq: s.seq, quay: s.stop!, stop, time: s.time, skipped: s.rel === 1 }];
  });
  return calls.length > 1 ? { line, headsign: network.stops[calls.at(-1)!.stop].name, live: true, canceled: !!found.canceled, calls } : undefined;
}

/** Temps laissé pour descendre avant de considérer le trajet terminé. */
const DOORS = 60;

export type Phase = "canceled" | "waiting" | "aboard" | "next" | "here" | "done";
export type Progress = {
  phase: Phase;
  /** Prochain arrêt du bus. */
  next?: Call;
  board?: Call;
  alight?: Call;
  /** Arrêts restants : jusqu'à la descente, ou jusqu'à la montée si le bus n'est pas encore là. */
  left: number;
  /** Le bus a quitté son terminus. */
  started: boolean;
};

export function progress({ calls, canceled }: Ride, now: number, ref: Pick<RideRef, "board" | "alight">): Progress {
  const board = calls.find((c) => c.seq === ref.board);
  const alight = calls.find((c) => c.seq === ref.alight && c.seq > (board?.seq ?? -1));
  const ahead = calls.filter((c) => !c.skipped && c.time > now);
  const [next] = ahead;
  const started = calls[0].time <= now;
  const upTo = (c?: Call) => ahead.filter((x) => c && x.seq <= c.seq).length;
  const base = { next, board, alight, started };
  if (canceled) return { ...base, phase: "canceled", left: 0 };
  if (board && board.time > now) return { ...base, phase: "waiting", left: upTo(board) };
  const end = alight ?? calls.at(-1)!;
  if (end.time <= now) return { ...base, phase: now - end.time < DOORS ? "here" : "done", left: 0 };
  const left = upTo(end);
  return { ...base, phase: alight && left === 1 ? "next" : "aboard", left };
}

const pack = (r: RideRef) => [r.trip, r.day, r.board ?? "", r.alight ?? ""].join(",");
const unpack = (text: string): RideRef | undefined => {
  const [trip, day, board, alight] = text.split(",");
  return trip && /^\d{8}$/.test(day ?? "") ? { trip, day, board: board ? +board : undefined, alight: alight ? +alight : undefined } : undefined;
};
/** Adresse du suivi ; les bus suivants du trajet y sont joints pour enchaîner les correspondances. */
export const rideLink = (...rides: RideRef[]) => `/bus?suivi=${encodeURIComponent(rides.map(pack).join(";"))}`;
export const readRides = (text: string) => text.split(";").flatMap((r) => unpack(r) ?? []);
