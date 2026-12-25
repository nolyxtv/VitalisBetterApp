import assert from "node:assert/strict";
import { test } from "node:test";
import { remember } from "../lib/recents";

test("historique : le dernier en tête, sans doublon, limité à quatre", () => {
  const all = ["a", "b", "c", "a", "d", "e"].reduce(remember, [] as string[]);
  assert.deepEqual(all, ["e", "d", "a", "c"]);
});

test("historique : changer de départ remplace le trajet, sans toucher aux arrêts", () => {
  assert.deepEqual(remember(["ici>campus", "campus", "ici>gare"], "tap>campus"), ["tap>campus", "campus", "ici>gare"]);
  assert.deepEqual(remember(["ici>campus"], "campus"), ["campus", "ici>campus"]);
});
