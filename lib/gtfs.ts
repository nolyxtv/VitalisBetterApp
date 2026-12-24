import type { Point } from "./geo";
import { isSchool } from "./lines";
import { cut, type Paths } from "./paths";
import { distance, normalize } from "./schedule";
import type { Direction, Line, LineDetail, Network, Pattern as TripPattern, Planner, StopTimes } from "./types";

type Row = Record<string, string>;

/** Lecture CSV ligne à ligne : guillemets, retours à la ligne protégés, BOM. */
export function* csv(text: string): Generator<Row> {
  let header: string[] | undefined;
  let row: string[] = [];
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < text.length) {
    let cell = "";
    if (text[i] === '"') {
      i++;
      for (;;) {
        const end = text.indexOf('"', i);
        if (end < 0) throw new Error("CSV : guillemet non fermé");
        cell += text.slice(i, end);
        i = end + 1;
        if (text[i] !== '"') break;
        cell += '"';
        i++;
      }
    }
    const start = i;
    while (i < text.length && text[i] !== "," && text[i] !== "\n") i++;
    cell += text.slice(start, i);
    row.push(cell.trim());
    const endOfRow = i >= text.length || text[i] === "\n";
    i++;
    if (!endOfRow && i < text.length) continue;
    if (!endOfRow) row.push("");
    if (!header) header = row;
    else if (row.some(Boolean)) yield Object.fromEntries(header.map((h, k) => [h, row[k] ?? ""]));
    row = [];
  }
}

const seconds = (hms: string) => {
  const [h, m, s] = hms.split(":").map(Number);
  return h * 3600 + m * 60 + (s || 0);
};

const slugger = () => {
  const used = new Map<string, number>();
  return (label: string) => {
    const base = normalize(label).replaceAll(" ", "-") || "x";
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
};

const hex = (v: string | undefined, fallback: string) => (/^[0-9a-f]{6}$/i.test(v ?? "") ? `#${v}` : fallback);

/** Couleur de texte lisible : celle du GTFS si le contraste suffit, sinon noir ou blanc. */
function readable(bg: string, wanted: string) {
  const lum = (c: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (c: string) => {
    const [a, b] = [lum(bg), lum(c)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  };
  if (contrast(wanted) >= 4.5) return wanted;
  return contrast("#ffffff") >= contrast("#111111") ? "#ffffff" : "#111111";
}

export type Compiled = { network: Network; stops: StopTimes[]; lines: LineDetail[]; paths: Paths; planner: Planner };

type Rows = Iterable<Row>;
type Call = { stop: string; seq: number; time: number | undefined; pickup: string; dropOff: string; headsign: string; dist?: number };
type Group = { name: string; key: string; quays: { id: string; lat: number; lon: number }[]; lines: Set<number> };

const collator = new Intl.Collator("fr", { numeric: true });

/** Lignes, dans l'ordre voulu par le réseau. */
function readLines(routes: Rows, agencies: Rows): Line[] {
  const sorted = [...routes].sort(
    (a, b) =>
      (+a.route_sort_order || 0) - (+b.route_sort_order || 0) ||
      collator.compare(a.route_short_name, b.route_short_name),
  );
  const phones = new Map([...agencies].map((a) => [a.agency_id, a.agency_phone]));
  const lineSlug = slugger();
  return sorted.map((r): Line => {
    const color = hex(r.route_color, "#00525e");
    const short = r.route_short_name || r.route_long_name;
    return {
      id: r.route_id,
      slug: lineSlug(short),
      short,
      long: r.route_long_name === short ? "" : r.route_long_name ?? "",
      color,
      text: readable(color, hex(r.route_text_color, "#ffffff")),
      phone: phones.get(r.agency_id) || undefined,
    };
  });
}

/** Jours de circulation, et numéro donné à chaque service. */
function readDays(calendar: Rows, exceptions: Rows) {
  const dates = new Map<string, Set<string>>();
  const on = (service: string) => dates.get(service) ?? dates.set(service, new Set()).get(service)!;
  const week = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const toDate = (d: string) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6)));
  for (const c of calendar)
    for (let d = toDate(c.start_date), end = toDate(c.end_date); d <= end; d.setUTCDate(d.getUTCDate() + 1))
      if (c[week[d.getUTCDay()]] === "1") on(c.service_id).add(d.toISOString().slice(0, 10).replaceAll("-", ""));
  for (const c of exceptions)
    if (c.exception_type === "1") on(c.service_id).add(c.date);
    else on(c.service_id).delete(c.date);
  const serviceIds = [...dates.keys()];
  const serviceOf = new Map(serviceIds.map((s, i) => [s, i]));
  const days: Network["days"] = {};
  for (const [service, set] of dates) for (const d of set) (days[d] ??= []).push(serviceOf.get(service)!);
  return { days, serviceOf };
}

/** Horaires groupés par course, dans l'ordre des arrêts. */
function readCalls(stopTimes: Rows) {
  const calls = new Map<string, Call[]>();
  for (const s of stopTimes) {
    const time = s.departure_time || s.arrival_time;
    const call = {
      stop: s.stop_id, seq: +s.stop_sequence, time: time ? seconds(time) : undefined,
      pickup: s.pickup_type, dropOff: s.drop_off_type, headsign: s.stop_headsign,
      dist: s.shape_dist_traveled ? +s.shape_dist_traveled : undefined,
    };
    const list = calls.get(s.trip_id);
    if (list) list.push(call);
    else calls.set(s.trip_id, [call]);
  }
  for (const list of calls.values()) {
    list.sort((a, b) => a.seq - b.seq);
    // Les arrêts intermédiaires sans heure sont interpolés entre les deux heures connues.
    for (let i = 1, last = 0; i < list.length; i++) {
      if (list[i].time === undefined) continue;
      const [a, b] = [list[last].time, list[i].time!];
      if (a !== undefined)
        for (let k = last + 1; k < i; k++) list[k].time = Math.round(a + ((b - a) * (k - last)) / (i - last));
      last = i;
    }
  }
  return calls;
}

/** Les quais d'un même nom, proches l'un de l'autre, forment un seul arrêt. */
function groupQuays(raw: Map<string, Row>, calls: Map<string, Call[]>) {
  const used = new Set<string>();
  for (const list of calls.values()) for (const c of list) used.add(c.stop);
  const groups: Group[] = [];
  const byKey = new Map<string, Group[]>();
  const groupOf = new Map<string, number>();
  for (const id of used) {
    const s = raw.get(id);
    if (!s) continue;
    const parent = raw.get(s.parent_station);
    const name = parent?.stop_name || s.stop_name;
    const quay = { id, lat: +s.stop_lat, lon: +s.stop_lon };
    const key = normalize(name);
    const same = byKey.get(key) ?? byKey.set(key, []).get(key)!;
    let group = same.find((g) => g.quays.some((q) => distance(q, quay) < 400));
    if (!group) {
      group = { name, key, quays: [], lines: new Set() };
      same.push(group);
      groups.push(group);
    }
    group.quays.push(quay);
  }
  groups.sort((a, b) => collator.compare(a.name, b.name) || a.quays[0].lat - b.quays[0].lat);
  groups.forEach((g, i) => g.quays.forEach((q) => groupOf.set(q.id, i)));
  return { groups, groupOf };
}

const boardingRule = (c: Call) =>
  (c.pickup === "1" ? 1 : c.pickup === "2" || c.pickup === "3" ? 4 : 0) + (c.dropOff === "1" ? 2 : 0);

/** Courses pour le calcul d'itinéraire : une entrée par suite de quais, horaires mis en commun. */
function planning() {
  const quays: string[] = [];
  const quayOf = new Map<string, number>();
  type Ride = TripPattern & { known: Map<string, number> };
  const rides = new Map<string, Ride>();
  return {
    add(line: number, headsign: string, service: number, trip: string, list: Call[]) {
      const ids = list.map((c) => quayOf.get(c.stop) ?? (quayOf.set(c.stop, quays.length), quays.push(c.stop) - 1));
      const [rules, seqs] = [list.map(boardingRule), list.map((c) => c.seq)];
      const key = [line, headsign, ids, seqs, rules].join("|");
      const ride: Ride = rides.get(key) ?? { line, headsign, quays: ids, seqs, rules, profiles: [], trips: [], known: new Map() };
      rides.set(key, ride);
      const offsets = list.map((c) => c.time! - list[0].time!);
      const profile = ride.known.get(offsets.join()) ?? ride.profiles.push(offsets) - 1;
      ride.known.set(offsets.join(), profile);
      ride.trips.push([service, list[0].time!, profile, trip]);
    },
    result: (): Planner => ({ quays, patterns: [...rides.values()].map(({ known: _, ...p }) => p) }),
  };
}

function readShapes(rows: Rows) {
  const points = new Map<string, [number, Point][]>();
  for (const p of rows) {
    const list = points.get(p.shape_id) ?? points.set(p.shape_id, []).get(p.shape_id)!;
    list.push([+p.shape_pt_sequence, [+(+p.shape_pt_lat).toFixed(5), +(+p.shape_pt_lon).toFixed(5)]]);
  }
  return new Map([...points].map(([id, list]) => [id, list.sort((a, b) => a[0] - b[0]).map(([, at]) => at)]));
}

/** Transforme un GTFS en fichiers légers : le réseau, un fichier par arrêt, un par ligne. */
export function compile(read: (file: string) => string | undefined): Compiled {
  const table = (file: string) => csv(read(file) ?? "");
  const required = (file: string) => {
    if (read(file) === undefined) throw new Error(`GTFS incomplet : ${file} manque`);
    return table(file);
  };

  if (!table("frequencies.txt").next().done) throw new Error("frequencies.txt n'est pas géré");

  const lines = readLines(required("routes.txt"), table("agency.txt"));
  const { days, serviceOf } = readDays(table("calendar.txt"), table("calendar_dates.txt"));
  const calls = readCalls(required("stop_times.txt"));
  const raw = new Map([...required("stops.txt")].map((s) => [s.stop_id, s]));
  const { groups, groupOf } = groupQuays(raw, calls);
  const lineOf = new Map(lines.map((l, i) => [l.id, i]));

  // Passages par arrêt, et parcours les plus fréquents par sens
  const stopTimes: StopTimes[] = groups.map(() => ({ headsigns: [], times: [] }));
  type Pattern = { count: number; stops: number[]; shape: string; headsigns: Map<string, number> };
  const patterns = lines.map(() => new Map<string, Map<string, Pattern>>());
  const planner = planning();
  const courses = new Map<string, { count: number; shape: string; list: Call[] }>();
  for (const t of required("trips.txt")) {
    const line = lineOf.get(t.route_id);
    const service = serviceOf.get(t.service_id);
    const list = calls.get(t.trip_id)?.filter((c) => groupOf.has(c.stop));
    if (line === undefined || service === undefined || !list?.length) continue;
    const terminus = groups[groupOf.get(list.at(-1)!.stop)!].name;
    const headsign = t.trip_headsign || terminus;

    list.forEach((c, i) => {
      const g = groupOf.get(c.stop)!;
      groups[g].lines.add(line);
      if (i === list.length - 1 || c.pickup === "1" || c.time === undefined) return;
      const target = stopTimes[g];
      const label = c.headsign || headsign;
      let h = target.headsigns.indexOf(label);
      if (h < 0) h = target.headsigns.push(label) - 1;
      const onDemand = c.pickup === "2" || c.pickup === "3" ? 1 : 0;
      target.times.push([line, h, service, c.time, t.trip_id, c.stop, c.seq, onDemand]);
    });

    // Une même suite de quais avec le même tracé n'est découpée qu'une fois.
    const course = `${t.shape_id}|${list.map((c) => c.stop).join()}`;
    const seen = courses.get(course);
    if (seen) seen.count++;
    else courses.set(course, { count: 1, shape: t.shape_id, list });

    // Les circuits scolaires sont laissés hors du calcul d'itinéraire.
    if (!isSchool(lines[line]) && list.every((c) => c.time !== undefined)) planner.add(line, headsign, service, t.trip_id, list);

    const path = list.map((c) => groupOf.get(c.stop)!).filter((g, i, a) => g !== a[i - 1]);
    const side = t.direction_id || "0";
    const known = patterns[line].get(side) ?? patterns[line].set(side, new Map()).get(side)!;
    const id = path.join(",");
    const pattern = known.get(id) ?? { count: 0, stops: path, shape: t.shape_id, headsigns: new Map() };
    pattern.count++;
    pattern.headsigns.set(headsign, (pattern.headsigns.get(headsign) ?? 0) + 1);
    known.set(id, pattern);
  }
  for (const s of stopTimes) s.times.sort((a, b) => a[3] - b[3]);

  const best = patterns.map((sides) =>
    [...sides.values()].map((m) => [...m.values()].sort((a, b) => b.count - a.count || b.stops.length - a.stops.length)[0]),
  );
  const shapes = readShapes(table("shapes.txt"));
  const paths: Paths = {};
  for (const { shape, list } of [...courses.values()].sort((a, b) => b.count - a.count)) {
    const points = shapes.get(shape);
    if (!points) continue;
    const stops = list.map((c) => ({ id: c.stop, at: [+raw.get(c.stop)!.stop_lat, +raw.get(c.stop)!.stop_lon] as Point, dist: c.dist }));
    // Le tracé le plus emprunté l'emporte entre deux quais donnés.
    for (const [key, path] of cut(points, stops)) paths[key] ??= path;
  }

  const center = (g: Group) => ({
    lat: +(g.quays.reduce((s, q) => s + q.lat, 0) / g.quays.length).toFixed(5),
    lon: +(g.quays.reduce((s, q) => s + q.lon, 0) / g.quays.length).toFixed(5),
  });
  const stopSlug = slugger();
  const allDays = Object.keys(days).sort();
  const network: Network = {
    version: "",
    generated: new Date().toISOString(),
    from: allDays[0] ?? "",
    to: allDays.at(-1) ?? "",
    lines,
    stops: groups.map((g) => ({
      slug: stopSlug(g.name),
      name: g.name,
      ...center(g),
      lines: [...g.lines].sort((a, b) => a - b),
      ids: g.quays.map((q) => q.id),
    })),
    days,
  };
  const details = best.map((sides): LineDetail => ({
    directions: sides.map((p): Direction => ({
      headsign: [...p.headsigns].sort((a, b) => b[1] - a[1])[0][0],
      stops: p.stops,
      shape:
        shapes.get(p.shape) ??
        p.stops.map((g): Point => [center(groups[g]).lat, center(groups[g]).lon]),
    })),
  }));
  return { network, stops: stopTimes, lines: details, paths, planner: planner.result() };
}
