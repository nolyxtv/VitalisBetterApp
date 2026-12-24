import type { Alert, Realtime, StopUpdate } from "./types";

// Décodeur Protocol Buffers minimal, limité aux champs GTFS-RT dont l'app se sert.
type Message = Map<number, (bigint | number | Uint8Array)[]>;

const utf8 = new TextDecoder();

function decode(buf: Uint8Array): Message {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const msg: Message = new Map();
  let p = 0;
  const varint = () => {
    let value = 0n;
    for (let shift = 0n; shift < 70n; shift += 7n) {
      if (p >= buf.length) throw new Error("GTFS-RT tronqué");
      const byte = buf[p++];
      value |= BigInt(byte & 127) << shift;
      if (byte < 128) return value;
    }
    throw new Error("GTFS-RT invalide");
  };
  while (p < buf.length) {
    const key = Number(varint());
    let value: bigint | number | Uint8Array;
    switch (key & 7) {
      case 0:
        value = varint();
        break;
      case 1:
        value = view.getFloat64(p, true);
        p += 8;
        break;
      case 2: {
        const size = Number(varint());
        if (p + size > buf.length) throw new Error("GTFS-RT tronqué");
        value = buf.subarray(p, p + size);
        p += size;
        break;
      }
      case 5:
        value = view.getFloat32(p, true);
        p += 4;
        break;
      default:
        throw new Error("GTFS-RT invalide");
    }
    const field = key >>> 3;
    const list = msg.get(field);
    if (list) list.push(value);
    else msg.set(field, [value]);
  }
  return msg;
}

const num = (m: Message | undefined, f: number) => {
  const v = m?.get(f)?.[0];
  if (typeof v === "bigint") return Number(BigInt.asIntN(64, v));
  return typeof v === "number" ? v : undefined;
};
const str = (m: Message | undefined, f: number) => {
  const v = m?.get(f)?.[0];
  return v instanceof Uint8Array ? utf8.decode(v) : undefined;
};
const subs = (m: Message | undefined, f: number) =>
  (m?.get(f) ?? []).filter((v) => v instanceof Uint8Array).map((v) => decode(v as Uint8Array));
const sub = (m: Message | undefined, f: number) => subs(m, f)[0] as Message | undefined;

function translated(m: Message | undefined) {
  const all = subs(m, 1).map((t) => ({ text: str(t, 1) ?? "", lang: str(t, 2) ?? "" }));
  return (all.find((t) => t.lang.startsWith("fr")) ?? all[0])?.text.trim() ?? "";
}

export const emptyRealtime = (): Realtime => ({ ts: 0, trips: {}, vehicles: [], alerts: [] });

/** Ajoute le contenu d'un flux GTFS-RT (retards, véhicules, alertes) à `out`. */
export function readFeed(buf: Uint8Array, out: Realtime): Realtime {
  const feed = decode(buf);
  if (!feed.has(1)) throw new Error("GTFS-RT sans en-tête");
  out.ts = Math.max(out.ts, num(sub(feed, 1), 3) ?? 0);

  for (const entity of subs(feed, 2)) {
    if (num(entity, 2)) continue;
    const id = str(entity, 1) ?? "";

    const update = sub(entity, 3);
    const trip = sub(update, 1);
    const tripId = str(trip, 1);
    if (update && tripId) {
      const stops = subs(update, 2).map((s): StopUpdate => {
        // Le départ compte davantage que l'arrivée pour quelqu'un qui attend.
        const departure = sub(s, 3);
        const arrival = sub(s, 2);
        return {
          seq: num(s, 1),
          stop: str(s, 4),
          delay: num(departure, 1) ?? num(arrival, 1),
          time: num(departure, 2) ?? num(arrival, 2),
          rel: num(s, 5) || undefined,
        };
      });
      const relationship = num(trip, 4);
      out.trips[tripId] = {
        route: str(trip, 5),
        date: str(trip, 3),
        canceled: relationship === 3 || relationship === 7 || undefined,
        delay: num(update, 5),
        stops,
      };
    }

    const vehicle = sub(entity, 4);
    const position = sub(vehicle, 2);
    const lat = num(position, 1);
    const lon = num(position, 2);
    if (vehicle && lat && lon) {
      out.vehicles.push({
        id: str(sub(vehicle, 8), 1) ?? id,
        trip: str(sub(vehicle, 1), 1),
        route: str(sub(vehicle, 1), 5),
        lat: +lat.toFixed(5),
        lon: +lon.toFixed(5),
        bearing: num(position, 3),
        ts: num(vehicle, 5),
      });
    }

    const alert = sub(entity, 5);
    if (alert) {
      const targets = subs(alert, 5);
      const pick = (f: number) => [
        ...new Set(targets.map((t) => str(t, f)).filter((v): v is string => !!v)),
      ];
      const url = translated(sub(alert, 8));
      const item: Alert = {
        id,
        title: translated(sub(alert, 10)),
        text: translated(sub(alert, 11)),
        url: /^https?:\/\//.test(url) ? url : undefined,
        routes: pick(2),
        stops: pick(5),
        periods: subs(alert, 1).map((p) => [num(p, 1) ?? 0, num(p, 2) ?? 0]),
      };
      if (item.title || item.text) out.alerts.push(item);
    }
  }
  return out;
}
