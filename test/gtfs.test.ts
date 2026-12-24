import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { writeData } from "../lib/data";
import { compile, csv } from "../lib/gtfs";
import { gtfs } from "./fixture";

const files = gtfs();
const { network, stops, lines } = compile((f) => files[f]);
const stop = (slug: string) => network.stops.findIndex((s) => s.slug === slug);

test("CSV : guillemets, BOM, CRLF, retours à la ligne, colonnes vides", () => {
  assert.deepEqual([...csv('\ufeffa,b,c\r\n"x, ""y""","l1\nl2",\r\n\r\n1,2,3')], [
    { a: 'x, "y"', b: "l1\nl2", c: "" },
    { a: "1", b: "2", c: "3" },
  ]);
  assert.throws(() => [...csv('a\n"x')], /guillemet/);
});

test("lignes : ordre naturel, couleurs lisibles, téléphone", () => {
  assert.deepEqual(network.lines.map((l) => l.short), ["2", "10", "N1"]);
  assert.equal(network.lines[1].long, 'Gare, "Centre"');
  assert.equal(network.lines[1].text, "#111111"); // blanc illisible sur jaune
  assert.equal(network.lines[2].color, "#00525e");
  assert.equal(network.lines[0].phone, "05.00.00.00.00");
});

test("quais regroupés par nom et proximité", () => {
  assert.deepEqual(network.stops[stop("gare")].ids.sort(), ["A1", "A2"]);
  assert.deepEqual(network.stops[stop("eglise")].ids.sort(), ["B1", "B2"]);
  assert.deepEqual(network.stops[stop("eglise-2")].ids, ["B3"]);
});

test("jours : semaine, jour retiré, jour ajouté", () => {
  const s = stops[stop("eglise")].times[0][2];
  assert.ok(network.days["20260105"].includes(s));
  assert.ok(!network.days["20260106"].includes(s));
  assert.ok(network.days["20260110"].includes(s));
  assert.ok(!network.days["20260111"].includes(s));
});

test("passages : terminus et montée interdite exclus, heure interpolée, réservation", () => {
  assert.equal(stops[stop("campus")].times.length, 0);
  assert.equal(stops[stop("mairie")].times.length, 0);
  assert.equal(stops[stop("eglise")].times[0][3], 8 * 3600 + 300);
  const far = stops[stop("eglise-2")];
  assert.equal(far.times[0][7], 1);
  assert.deepEqual(far.headsigns, ["Via forêt"]);
  // Sans destination dans le GTFS, le terminus sert de destination
  assert.ok(stops[stop("gare")].headsigns.includes("Campus"));
});

test("parcours : arrêts et tracé dans l'ordre", () => {
  const [d] = lines[0].directions;
  assert.equal(d.headsign, "Campus");
  assert.deepEqual(d.stops.map((i) => network.stops[i].slug), ["gare", "eglise", "mairie", "campus"]);
  assert.deepEqual(d.shape, [[46.58, 0.33], [46.6, 0.35]]);
});

test("GTFS incomplet ou à fréquences refusé", () => {
  assert.throws(() => compile((f) => (f === "trips.txt" ? undefined : files[f])), /trips.txt/);
  const freq = gtfs({ "frequencies.txt": "trip_id\nT1\n" });
  assert.throws(() => compile((f) => freq[f]), /frequencies/);
});

test("écriture : version stable, données en place gardées si le GTFS est mauvais", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "vitaapp-")), "data");
  const zip = (o = {}) => zipSync(Object.fromEntries(Object.entries(gtfs(o)).map(([k, v]) => [k, strToU8(v)])));
  const june = Date.UTC(2026, 5, 1) / 1000;
  const read = () => readFileSync(join(dir, "network.json"), "utf8");
  assert.equal(writeData(zip(), dir, june), true);
  const before = read();
  assert.equal(JSON.parse(readFileSync(join(dir, "stops/gare.json"), "utf8")).v, JSON.parse(before).version);
  assert.equal(writeData(zip(), dir, june + 60), false);
  assert.throws(() => writeData(zip(), dir, Date.UTC(2027, 5, 1) / 1000), /périmé/);
  assert.throws(() => writeData(zip(), dir, Date.UTC(2025, 5, 1) / 1000), /pas encore/);
  assert.throws(() => writeData(zip({ "stop_times.txt": "trip_id\n" }), dir, june), /vide/);
  assert.equal(read(), before);
  writeFileSync(join(dir, "stops/ancien.json"), "{}");
  assert.equal(writeData(zip({ "agency.txt": "agency_id\n1\n" }), dir, june), true);
  assert.throws(() => readFileSync(join(dir, "stops/ancien.json")));
});
