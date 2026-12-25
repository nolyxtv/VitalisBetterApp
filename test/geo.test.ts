import assert from "node:assert/strict";
import { test } from "node:test";
import { apart } from "../lib/geo";

test("carte : les points trop serrés s'effacent devant les premiers", () => {
  const at = (x: number) => ({ x, y: 0 });
  assert.deepEqual(apart([at(0), at(10), at(50), at(95), at(100)], 50), [0, 2, 4]);
  assert.deepEqual(apart([at(0), at(0)], 0), [0, 1]);
});
