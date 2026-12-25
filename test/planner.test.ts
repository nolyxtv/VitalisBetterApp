import assert from "node:assert/strict";
import { test } from "node:test";
import { along, decode, encode, lengths, meters, simplify, type Point } from "../lib/geo";
import { compile } from "../lib/gtfs";
import { searchLines } from "../lib/lines";
import { cut } from "../lib/paths";
import { createPlanner, type BusLeg } from "../lib/planner";
import { buses } from "../lib/positions";
import { emptyRealtime } from "../lib/realtime";
import type { Realtime, TripUpdate } from "../lib/types";
import { readWalk, walkKey } from "../lib/walk";

const files: Record<string, string> = {
  "routes.txt": "route_id,route_short_name,route_long_name\nX,1,Est\nY,2,Nord\nZ,S1,Scolaire S1\n",
  "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nS,1,1,1,1,1,1,1,20260101,20261231\n",
  "stops.txt":
    "stop_id,stop_name,stop_lat,stop_lon\nA,Alpha,46.50,0.30\nB,Beta,46.50,0.33\nB2,Beta bis,46.502,0.33\nC,Gamma,46.53,0.33\nD,Delta,46.56,0.33\n",
  "trips.txt":
    "route_id,service_id,trip_id,trip_headsign,shape_id\nX,S,x1,Beta,SX\nX,S,x2,Beta,SX\nY,S,y1,Delta,\nY,S,y2,Delta,\nZ,S,z1,Delta,\n",
  "stop_times.txt":
    "trip_id,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\n" +
    "x1,08:00:00,A,1,0,0\nx1,08:10:00,B,2,0,0\nx2,08:30:00,A,1,0,0\nx2,08:40:00,B,2,0,0\n" +
    "y1,08:15:00,B2,1,2,0\ny1,08:20:00,C,2,0,1\ny1,08:30:00,D,3,0,0\n" +
    "y2,09:00:00,B2,1,0,0\ny2,09:05:00,C,2,0,1\ny2,09:15:00,D,3,0,0\n" +
    "z1,08:01:00,A,1,0,0\nz1,08:05:00,D,2,0,0\n",
  // Le tracé fait un détour par le nord entre A et B
  "shapes.txt": "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nSX,46.50,0.30,1\nSX,46.51,0.30,2\nSX,46.51,0.33,3\nSX,46.50,0.33,4\n",
};
const { network, planner, paths } = compile((f) => files[f]);
const stop = (name: string) => ({ stop: network.stops.findIndex((s) => s.name === name) });
const at = (hm: string) => Date.parse(`2026-06-01T${hm}:00+02:00`) / 1000;
const live = (id: string, t: TripUpdate): Realtime => ({ ...emptyRealtime(), ts: 1, trips: { [id]: t } });
const plan = (hm: string, from: string, to: string, rt?: Realtime) => createPlanner(network, planner, at(hm), rt)(stop(from), stop(to));
const trips = (j: { legs: { kind: string }[] }) => j.legs.map((l) => (l.kind === "bus" ? (l as BusLeg).trip : "à pied"));

test("correspondance à pied, départs suivants, circuits scolaires exclus", () => {
  const found = plan("07:50", "Alpha", "Delta");
  assert.deepEqual(found.map(trips), [["x1", "à pied", "y1"], ["x2", "à pied", "y2"]]);
  assert.deepEqual([found[0].dep, found[0].arr], [at("08:00"), at("08:30")]);
  const last = found[0].legs[2] as BusLeg;
  assert.deepEqual([last.onDemand, last.quays], [true, ["B2", "C", "D"]]);
});

test("le direct fait manquer ou garder une correspondance", () => {
  const late = live("x1", { date: "20260601", stops: [{ seq: 1, time: at("08:05") }, { seq: 2, time: at("08:16") }] });
  assert.deepEqual(plan("07:50", "Alpha", "Delta", late).map(trips), [["x2", "à pied", "y2"]]);
  const held = live("y1", { date: "20260601", stops: [{ seq: 1, delay: 1500 }] });
  const [j] = plan("08:25", "Alpha", "Delta", held);
  assert.deepEqual([trips(j), j.arr], [["x2", "à pied", "y2"], at("09:15")]);
  const canceled = live("x1", { canceled: true, stops: [] });
  assert.deepEqual(plan("07:50", "Alpha", "Beta", canceled).map(trips), [["x2"]]);
});

test("descente interdite, sens contraire, arrêt non desservi", () => {
  assert.equal(plan("07:50", "Alpha", "Gamma").length, 0);
  assert.equal(plan("07:50", "Delta", "Alpha").length, 0);
  assert.deepEqual(plan("07:50", "Alpha", "Beta", live("x1", { stops: [{ seq: 2, rel: 1 }] })).map(trips), [["x2"]]);
});

test("départ d'une position : marche comptée avant le bus", () => {
  const [j] = createPlanner(network, planner, at("07:50"))({ lat: 46.503, lon: 0.3 }, stop("Beta"));
  assert.deepEqual(trips(j), ["à pied", "x1"]);
  assert.equal(j.legs[0].arr, at("08:00"));
  assert.ok(j.dep < at("07:56") && j.dep > at("07:50"));
});

test("polyline : aller-retour et simplification", () => {
  const path: Point[] = [[46.5, 0.3], [46.50001, 0.31], [46.5, -0.32], [-1.23456, 0]];
  assert.deepEqual(decode(encode(path)), path);
  assert.deepEqual(decode(encode([[38.5, -120.2], [40.7, -120.95]])), [[38.5, -120.2], [40.7, -120.95]]);
  assert.equal(simplify(path.slice(0, 2).concat([[46.5, 0.32]]), 5).length, 2);
});

test("le bus suit le tracé, pas la ligne droite", () => {
  const path = decode(paths["A|B"]);
  assert.equal(path.length, 4);
  const rt = live("x1", { route: "X", stops: [{ seq: 1, stop: "A", time: 1000 }, { seq: 2, stop: "B", time: 1100 }] });
  const [bus] = buses(network, rt, 1050, paths);
  assert.ok(Math.abs(bus.lat - 46.51) < 1e-4 && Math.abs(bus.lon - 0.315) < 1e-4);
});

test("tracé en boucle : les distances du GTFS choisissent le bon passage", () => {
  const loop: Point[] = [[46.5, 0.3], [46.51, 0.3], [46.51, 0.31], [46.5, 0.31], [46.5, 0.3], [46.49, 0.3]];
  const cum = lengths(loop);
  const calls = [{ id: "1", at: loop[0], dist: cum[4] }, { id: "2", at: loop[5], dist: cum[5] }];
  const [[, path]] = cut(loop, calls);
  assert.ok(Math.abs(lengths(decode(path)).at(-1)! - meters(loop[4], loop[5])) < 5);
  assert.deepEqual(cut(loop, [calls[0], { id: "3", at: [46.6, 0.3], dist: 0 }]), []);
  assert.deepEqual(along(loop, cum, 1e9), loop[5]);
});

test("recherche de ligne : numéro exact, début de numéro, nom, scolaires en dernier", () => {
  const line = (short: string, long: string) => ({ id: short, slug: short, short, long, color: "", text: "" });
  const lines = [line("11", "Migné-Laborit"), line("S1", "Scolaire S1"), line("1E", "Futuroscope"), line("1", "Milétrie-Futuroscope LPI"), line("100", "Scolaire 100")];
  const find = (q: string) => searchLines(lines, q).map((l) => l.short);
  assert.deepEqual(find("1"), ["1", "11", "1E", "100"]);
  assert.deepEqual(find("futuro"), ["1E", "1"]);
  assert.deepEqual(find("miletrie"), ["1"]);
  assert.deepEqual(find(""), []);
});

test("arriver avant une heure : le dernier départ possible d'abord", () => {
  const arrive = (from: string, to: string, by: string) => createPlanner(network, planner, at("06:00"))(stop(from), stop(to), 5, at(by));
  assert.deepEqual(arrive("Alpha", "Beta", "08:45").map(trips), [["x2"], ["x1"]]);
  assert.deepEqual(arrive("Alpha", "Beta", "08:40").map(trips), [["x2"], ["x1"]]);
  assert.deepEqual(arrive("Alpha", "Beta", "08:39").map(trips), [["x1"]]);
  assert.deepEqual(arrive("Alpha", "Delta", "09:00").map(trips), [["x1", "à pied", "y1"]]);
  assert.deepEqual(arrive("Alpha", "Beta", "08:05"), []);
  assert.deepEqual(createPlanner(network, planner, at("09:00"))(stop("Alpha"), stop("Beta"), 5, at("08:45")), []);
});

test("un vrai chemin plus long fait manquer la correspondance", () => {
  // Beta → Beta bis : 13 min au lieu de 4, y1 part trop tôt.
  const found = createPlanner(network, planner, at("07:50"), undefined, (a, b) => (Math.abs(a.lat - b.lat) < 0.01 ? 780 : undefined))(stop("Alpha"), stop("Delta"));
  assert.deepEqual(found.map(trips), [["x2", "à pied", "y2"]]);
  assert.equal(found[0].legs[1].arr - found[0].legs[1].dep, 780);
});

test("chemin à pied : même clé dans les deux sens, réponse incomplète ignorée", () => {
  const [a, b] = [{ lat: 46.5, lon: 0.3 }, { lat: 46.6, lon: 0.4 }];
  assert.equal(walkKey(a, b), walkKey(b, a));
  assert.deepEqual(readWalk({ distance: 125, geometry: { coordinates: [[0.3, 46.5], [0.4, 46.6]] } }), { seconds: 100, points: [[46.5, 0.3], [46.6, 0.4]] });
  assert.equal(readWalk({ distance: 125 }), undefined);
});
