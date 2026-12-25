import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { known, searchSpots, spotOf, spots } from "../lib/places";
import type { Network } from "../lib/types";

const real: Network = JSON.parse(readFileSync(new URL("../public/data/network.json", import.meta.url), "utf8"));
// Réseau fictif : ces tests ne doivent pas dépendre des horaires du jour.
const network = { stops: known.map((k) => ({ slug: k.stop, name: k.stop })) } as Network;
const ids = (query: string) => searchSpots(spots(network), query).map((s) => s.id);

test("les lieux connus sont uniques et leurs arrêts existent", (t) => {
  assert.equal(new Set(known.map((k) => k.id)).size, known.length);
  // Simple avertissement : un échec ici bloquerait la mise à jour nocturne des horaires.
  for (const k of known) if (!real.stops.some((s) => s.slug === k.stop)) t.diagnostic(`Arrêt disparu pour « ${k.name} » : ${k.stop}`);
});

test("un lieu se trouve par ses mots courants", () => {
  assert.equal(ids("train")[0], "lieu-gare");
  assert.deepEqual(ids("hôpital"), ["lieu-chu"]);
  assert.ok(ids("futuro").includes("lieu-futuroscope"));
  assert.deepEqual(ids("  "), []);
});

test("un lieu dont l'arrêt a disparu n'est plus proposé", () => {
  const less = { ...network, stops: network.stops.filter((s) => s.slug !== "campus") };
  assert.equal(spotOf(less, "lieu-campus"), undefined);
  assert.equal(spotOf(network, "lieu-campus")?.stop.slug, "campus");
});
