import assert from "node:assert/strict";
import { test } from "node:test";
import { apart, heading, lengths, type Point } from "../lib/geo";

test("carte : les points trop serrés s'effacent devant les premiers", () => {
  const at = (x: number) => ({ x, y: 0 });
  assert.deepEqual(apart([at(0), at(10), at(50), at(95), at(100)], 50), [0, 2, 4]);
  assert.deepEqual(apart([at(0), at(0)], 0), [0, 1]);
});

test("carte : le bus regarde dans le sens de la rue", () => {
  const path: Point[] = [[46.58, 0.34], [46.582, 0.34], [46.582, 0.343]];
  const cum = lengths(path);
  assert.equal(Math.round(heading(path, cum, 100)!), 0, "plein nord");
  assert.equal(Math.round(heading(path, cum, cum[2] - 50)!), 90, "plein est");
  const back = [...path].reverse();
  assert.equal(Math.round(heading(back, lengths(back), 50)!), 270, "retour vers l'ouest");
  const turn = heading(path, cum, cum[1])!;
  assert.ok(turn > 30 && turn < 60, "de biais au milieu du virage");
  assert.equal(heading([[46, 0], [46, 0]], [0, 0], 0), undefined);
});
