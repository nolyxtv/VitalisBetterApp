import assert from "node:assert/strict";
import { test } from "node:test";
import { onlyStops } from "../lib/feed";
import { compile } from "../lib/gtfs";
import { buses } from "../lib/positions";
import { emptyRealtime } from "../lib/realtime";
import { activeAlerts, clock, dayKey, dayStart, departures, groupDepartures, type Departure } from "../lib/schedule";
import { searchStops } from "../lib/search";
import type { Realtime, TripUpdate } from "../lib/types";
import { gtfs } from "./fixture";

const files = gtfs();
const { network, stops } = compile((f) => files[f]);
const at = (iso: string) => Date.parse(iso) / 1000;
const idx = (slug: string) => network.stops.findIndex((s) => s.slug === slug);
const next = (slug: string, now: number, rt?: Realtime, horizon = 3600) =>
  departures(network, stops[idx(slug)], now, rt, horizon);
const live = (id: string, t: TripUpdate): Realtime => ({ ...emptyRealtime(), ts: 1, trips: { [id]: t } });

const monday = at("2026-01-05T07:50:00+01:00");

test("horaires théoriques du jour", () => {
  const [d, ...rest] = next("gare", monday);
  assert.equal(rest.length, 0);
  assert.deepEqual([clock(d.expected), d.headsign, d.live, d.status], ["08:00", "Campus", false, "ok"]);
  assert.equal(next("gare", at("2026-01-06T07:50:00+01:00")).length, 0);
});

test("après minuit, la course appartient à la veille", () => {
  const [d] = next("gare", at("2026-01-07T00:10:00+01:00"));
  assert.equal(d.scheduled, at("2026-01-07T00:30:00+01:00"));
  assert.ok(d.key.startsWith("20260106|TN"));
});

test("changements d'heure", () => {
  assert.equal(dayKey(at("2026-03-28T23:30:00Z")), "20260329");
  // 08:00 reste 08:00 à l'horloge, avant et après le changement
  for (const [day, iso] of [["20260329", "2026-03-29T08:00:00+02:00"], ["20261025", "2026-10-25T08:00:00+01:00"], ["20260701", "2026-07-01T08:00:00+02:00"]])
    assert.equal(dayStart(day) + 8 * 3600, at(iso));
  // La veille du passage à l'heure d'été, « 24:30 » tombe bien à 00:30
  assert.equal(next("gare", at("2026-03-29T00:10:00+01:00"))[0].scheduled, at("2026-03-29T00:30:00+01:00"));
});

test("retard : exact, propagé, en avance, heure absolue", () => {
  const [exact] = next("eglise", monday, live("T1", { date: "20260105", stops: [{ seq: 2, stop: "B1", delay: 120 }] }));
  assert.deepEqual([exact.live, exact.expected - exact.scheduled], [true, 120]);
  const [spread] = next("eglise", monday, live("T1", { stops: [{ seq: 1, stop: "A1", delay: 240 }] }));
  assert.deepEqual([spread.live, spread.expected - spread.scheduled], [true, 240]);
  const [later] = next("gare", monday, live("T1", { stops: [{ seq: 2, stop: "B1", delay: 240 }] }));
  assert.equal(later.live, false);
  const [early] = next("gare", monday, live("T1", { stops: [{ seq: 1, stop: "A1", time: exact.scheduled - 360 }] }));
  assert.equal(early.expected, exact.scheduled - 360);
});

test("un bus en retard reste affiché après son heure théorique", () => {
  const rt = live("T1", { stops: [{ seq: 1, stop: "A1", delay: 900 }] });
  assert.equal(next("gare", monday + 1200, rt).filter((d) => d.live).length, 1);
  assert.equal(next("gare", monday + 1200).length, 1); // seulement la course de 9 h
});

test("temps réel d'un autre jour ignoré", () => {
  const [d] = next("gare", monday, live("T1", { date: "20260104", stops: [{ seq: 1, stop: "A1", delay: 600 }] }));
  assert.equal(d.live, false);
});

test("course supprimée, arrêt non desservi, sans donnée", () => {
  assert.equal(next("gare", monday, live("T1", { canceled: true, stops: [] }))[0].status, "canceled");
  assert.equal(next("gare", monday, live("T1", { stops: [{ seq: 1, rel: 1 }] }))[0].status, "skipped");
  assert.equal(next("eglise", monday, live("T1", { stops: [{ seq: 1, rel: 1, delay: 60 }] }))[0].status, "ok");
  assert.equal(next("gare", monday, live("T1", { stops: [{ seq: 1, rel: 2 }] }))[0].live, false);
});

test("alertes en cours", () => {
  const a = (periods: [number, number][]) => ({ id: "", title: "x", text: "", routes: [], stops: [], periods });
  assert.equal(activeAlerts([a([]), a([[5, 0]]), a([[5, 9]]), a([[11, 20]])], 10).length, 2);
});

test("position estimée entre deux arrêts, seulement en route", () => {
  const rt = live("T1", { route: "R2", stops: [{ seq: 1, stop: "A1", time: 1000 }, { seq: 4, stop: "C", time: 1100 }] });
  const [a, c] = [network.stops[idx("gare")], network.stops[idx("campus")]];
  const [bus] = buses(network, rt, 1050);
  assert.ok(Math.abs(bus.lat - (a.lat + c.lat) / 2) < 1e-9);
  assert.deepEqual([bus.line, bus.next, bus.estimated], [0, "Campus", true]);
  assert.equal(buses(network, rt, 990).length, 0);
  assert.equal(buses(network, rt, 1100).length, 0);
  rt.vehicles = [{ id: "v", trip: "T1", lat: 1, lon: 2 }];
  assert.deepEqual(buses(network, rt, 1050).map((b) => [b.lat, b.estimated]), [[1, false]]);
});

test("filtre par arrêts : même résultat, flux plus léger", () => {
  const rt = live("T1", { stops: [{ seq: 1, stop: "A1", delay: 60 }, { seq: 2, stop: "B1", delay: 120 }] });
  rt.trips.TN = { stops: [{ seq: 2, stop: "C", delay: 0 }] };
  const small = onlyStops(rt, new Set(["B1", "B2"]));
  assert.deepEqual(Object.keys(small.trips), ["T1"]);
  assert.deepEqual(next("eglise", monday, small), next("eglise", monday, rt));
});

test("recherche sans accents, par début de mot", () => {
  const find = (q: string) => searchStops(network.stops, q).map((s) => s.name);
  assert.deepEqual(find("eglise"), ["Église", "Église"]);
  assert.deepEqual(find("ÉGL"), ["Église", "Église"]);
  assert.deepEqual(find("glise"), []);
  assert.deepEqual(find("  "), []);
});

test("les passages se regroupent par ligne et destination, un bus supprimé ne passe pas en tête", () => {
  const d = (line: number, headsign: string, expected: number, status: Departure["status"] = "ok"): Departure =>
    ({ key: `${line}${headsign}${expected}`, trip: "", day: "", seq: 1, line, headsign, scheduled: expected, expected, live: false, status, onDemand: false });
  const groups = groupDepartures([d(1, "Gare", 10, "canceled"), d(3, "Nord", 15, "canceled"), d(2, "Gare", 20), d(1, "Campus", 30), d(1, "Gare", 40)]);
  assert.deepEqual(groups.map((g) => [g.line, g.headsign, g.next.expected, g.list.length]), [[2, "Gare", 20, 1], [1, "Campus", 30, 1], [1, "Gare", 40, 2], [3, "Nord", 15, 1]]);
});
