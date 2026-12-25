import assert from "node:assert/strict";
import { test } from "node:test";
import { compile } from "../lib/gtfs";
import { emptyRealtime } from "../lib/realtime";
import { findRide, progress, readRides, rideLink, type RideRef } from "../lib/ride";
import type { TripUpdate } from "../lib/types";

const { network, planner } = compile((f) => ({
  "routes.txt": "route_id,route_short_name,route_long_name\nX,1,Est\n",
  "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nS,1,1,1,1,1,1,1,20260101,20261231\n",
  "stops.txt": "stop_id,stop_name,stop_lat,stop_lon\nA,Alpha,46.50,0.30\nB,Beta,46.50,0.33\nC,Gamma,46.53,0.33\nD,Delta,46.56,0.33\n",
  "trips.txt": "route_id,service_id,trip_id,trip_headsign\nX,S,x,Delta\n",
  "stop_times.txt": "trip_id,departure_time,stop_id,stop_sequence\nx,08:00:00,A,1\nx,08:10:00,B,2\nx,08:20:00,C,3\nx,08:30:00,D,4\n",
} as Record<string, string>)[f]);
const at = (hm: string) => Date.parse(`2026-06-01T${hm}:00+02:00`) / 1000;
const ref: RideRef = { trip: "x", day: "20260601", board: 2, alight: 4 };
const ride = (u?: TripUpdate) => findRide(network, planner, ref, at("08:00"), { ...emptyRealtime(), trips: u ? { x: u } : {} })!;
const when = (hm: string, r = ride(), who: Partial<RideRef> = ref) => { const p = progress(r, at(hm), who); return [p.phase, p.left]; };

test("suivi : attente, à bord, prochain arrêt, descente, fin", () => {
  assert.deepEqual(when("07:50"), ["waiting", 2]);
  assert.deepEqual(when("08:05"), ["waiting", 1]);
  assert.deepEqual(when("08:15"), ["aboard", 2]);
  assert.deepEqual(when("08:25"), ["next", 1]);
  assert.deepEqual(when("08:30"), ["here", 0]);
  assert.deepEqual(when("08:32"), ["done", 0]);
  assert.deepEqual(when("08:25", ride(), {}), ["aboard", 1]);
});

test("suivi : retard, arrêt non desservi et suppression en direct", () => {
  const late = ride({ date: "20260601", stops: [{ seq: 1, delay: 600 }] });
  assert.equal(late.live, true);
  assert.deepEqual(when("08:15", late), ["waiting", 1]);
  const skip = ride({ date: "20260601", stops: [{ seq: 3, rel: 1 }] });
  assert.deepEqual(when("08:15", skip), ["next", 1]);
  assert.deepEqual(when("08:15", ride({ date: "20260601", canceled: true, stops: [] })), ["canceled", 0]);
  assert.equal(ride({ date: "20260602", stops: [{ seq: 1, delay: 600 }] }).live, false);
});

test("suivi : un lien garde les correspondances, un lien abîmé est ignoré", () => {
  const next = { trip: "y", day: "20260601", board: 1, alight: undefined };
  const text = new URL(rideLink(ref, next), "http://x").searchParams.get("suivi")!;
  assert.deepEqual(readRides(text), [ref, next]);
  assert.deepEqual(readRides("n'importe quoi"), []);
  assert.equal(findRide(network, planner, { trip: "inconnu", day: "20260601" }, 0), undefined);
});
