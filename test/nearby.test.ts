import assert from "node:assert/strict";
import { test } from "node:test";
import { moved } from "../lib/nearby";

test("autour de moi : seul un vrai déplacement compte", () => {
  const home = { lat: 46.58, lon: 0.34 };
  // 0,001° de latitude : environ 111 m.
  const north = (deg: number, accuracy: number) => ({ lat: home.lat + deg, lon: home.lon, accuracy });
  assert.equal(moved(home, north(0.0004, 10)), false, "44 m : la liste ne bouge pas");
  assert.equal(moved(home, north(0.001, 10)), true, "111 m mesurés à 10 m près");
  assert.equal(moved(home, north(0.001, 300)), false, "111 m mesurés à 300 m près : peut-être rien");
  assert.equal(moved(home, north(0.005, 300)), true);
});
