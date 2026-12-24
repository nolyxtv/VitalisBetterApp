import assert from "node:assert/strict";
import { test } from "node:test";
import bindings from "gtfs-realtime-bindings";
import { emptyRealtime, readFeed } from "../lib/realtime";

const { FeedMessage } = bindings.transit_realtime;
const text = (t: string, language = "fr") => ({ translation: [{ text: "English", language: "en" }, { text: t, language }] });

const feed = FeedMessage.encode(
  FeedMessage.fromObject({
    header: { gtfsRealtimeVersion: "2.0", timestamp: 1798148760 },
    entity: [
      {
        id: "1",
        tripUpdate: {
          trip: { tripId: "T1", startDate: "20261224", routeId: "41" },
          stopTimeUpdate: [
            { stopSequence: 1, stopId: "A", arrival: { delay: 30 }, departure: { delay: -95, time: 1798149268 } },
            { stopSequence: 2, stopId: "B", arrival: { delay: -5 } },
            { stopSequence: 3, stopId: "C", scheduleRelationship: 1 },
          ],
        },
      },
      { id: "2", tripUpdate: { trip: { tripId: "T2", scheduleRelationship: 3 } } },
      { id: "3", isDeleted: true, tripUpdate: { trip: { tripId: "T3" } } },
      {
        id: "4",
        vehicle: { trip: { tripId: "T1", routeId: "41" }, position: { latitude: 46.58, longitude: -0.33, bearing: 90 }, vehicle: { id: "bus-7" }, timestamp: 1798148700 },
      },
      {
        id: "5",
        alert: {
          activePeriod: [{ start: 10, end: 20 }, { start: 30 }],
          informedEntity: [{ routeId: "41" }, { routeId: "41", stopId: "A" }],
          headerText: text("Déviation"),
          descriptionText: text("Travaux"),
          url: text("javascript:alert(1)"),
        },
      },
    ],
  }),
).finish();

test("flux encodé par la bibliothèque officielle", () => {
  const rt = readFeed(feed, emptyRealtime());
  assert.equal(rt.ts, 1798148760);
  assert.deepEqual(Object.keys(rt.trips), ["T1", "T2"]);
  assert.deepEqual(rt.trips.T1, {
    route: "41", date: "20261224", canceled: undefined, delay: undefined,
    stops: [
      { seq: 1, stop: "A", delay: -95, time: 1798149268, rel: undefined },
      { seq: 2, stop: "B", delay: -5, time: undefined, rel: undefined },
      { seq: 3, stop: "C", delay: undefined, time: undefined, rel: 1 },
    ],
  });
  assert.equal(rt.trips.T2.canceled, true);
  assert.deepEqual(rt.vehicles, [{ id: "bus-7", trip: "T1", route: "41", lat: 46.58, lon: -0.33, bearing: 90, ts: 1798148700 }]);
  assert.deepEqual(rt.alerts, [
    { id: "5", title: "Déviation", text: "Travaux", url: undefined, routes: ["41"], stops: ["A"], periods: [[10, 20], [30, 0]] },
  ]);
});

test("flux tronqué ou qui n'en est pas un : erreur", () => {
  assert.throws(() => readFeed(feed.subarray(0, feed.length - 3), emptyRealtime()));
  assert.throws(() => readFeed(new Uint8Array(), emptyRealtime()));
  assert.throws(() => readFeed(new TextEncoder().encode("<html>erreur</html>"), emptyRealtime()));
});
