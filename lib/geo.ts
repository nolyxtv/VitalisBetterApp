export type Point = [lat: number, lon: number];

export function meters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  return Math.hypot((b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad), (b[0] - a[0]) * rad) * 6371000;
}

/** Longueur cumulée à chaque point d'un tracé, en mètres. */
export function lengths(path: Point[]) {
  const out = [0];
  for (let i = 1; i < path.length; i++) out.push(out[i - 1] + meters(path[i - 1], path[i]));
  return out;
}

const mix = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Point situé à `d` mètres du début. */
export function along(path: Point[], cum: number[], d: number): Point {
  const i = cum.findIndex((c) => c >= d);
  if (i < 0) return path.at(-1)!;
  if (i === 0) return path[0];
  return mix(path[i - 1], path[i], (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1));
}

/** Direction du tracé à `d` mètres du début, en degrés depuis le nord. Lue sur une vingtaine de mètres, pour lisser les virages. */
export function heading(path: Point[], cum: number[], d: number): number | undefined {
  const [a, b] = [along(path, cum, Math.max(0, d - 10)), along(path, cum, Math.min(cum.at(-1)!, d + 10))];
  if (meters(a, b) < 1) return undefined;
  const east = (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180);
  return ((Math.atan2(east, b[0] - a[0]) * 180) / Math.PI + 360) % 360;
}

/** Projette `p` sur le tracé, entre les distances `from` et `to`. */
export function project(path: Point[], cum: number[], p: Point, from: number, to: number) {
  let best = { at: from, off: Infinity };
  const kx = Math.cos((p[0] * Math.PI) / 180);
  for (let i = 1; i < path.length; i++) {
    if (cum[i] < from || cum[i - 1] > to) continue;
    const [a, b] = [path[i - 1], path[i]];
    const [dx, dy] = [(b[1] - a[1]) * kx, b[0] - a[0]];
    const size = dx * dx + dy * dy;
    let k = size ? ((p[1] - a[1]) * kx * dx + (p[0] - a[0]) * dy) / size : 0;
    const len = cum[i] - cum[i - 1] || 1;
    k = Math.min(1, (to - cum[i - 1]) / len, Math.max(0, (from - cum[i - 1]) / len, k));
    const off = meters(p, mix(a, b, k));
    if (off < best.off) best = { at: cum[i - 1] + k * len, off };
  }
  return best;
}

export function slice(path: Point[], cum: number[], from: number, to: number): Point[] {
  return [along(path, cum, from), ...path.filter((_, i) => cum[i] > from && cum[i] < to), along(path, cum, to)];
}

/** Retire les points inutiles, à `tolerance` mètres près (Douglas-Peucker). */
export function simplify(path: Point[], tolerance: number): Point[] {
  if (path.length < 3) return path;
  const [a, b] = [path[0], path.at(-1)!];
  let [far, max] = [0, 0];
  for (let i = 1; i < path.length - 1; i++) {
    const { off } = project([a, b], [0, meters(a, b)], path[i], 0, Infinity);
    if (off > max) [far, max] = [i, off];
  }
  if (max <= tolerance) return [a, b];
  return [...simplify(path.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(path.slice(far), tolerance)];
}

/** Format « encoded polyline », précision 1e-5. */
export function encode(path: Point[]) {
  let out = "";
  let prev = [0, 0];
  for (const p of path) {
    const cur = p.map((v) => Math.round(v * 1e5));
    cur.forEach((v, i) => {
      let d = (v - prev[i]) * 2;
      if (d < 0) d = -d - 1;
      for (; d >= 32; d = Math.floor(d / 32)) out += String.fromCharCode((d % 32) + 95);
      out += String.fromCharCode(d + 63);
    });
    prev = cur;
  }
  return out;
}

export function decode(text: string): Point[] {
  const out: Point[] = [];
  const cur = [0, 0];
  let i = 0;
  while (i < text.length) {
    for (const axis of [0, 1]) {
      let [value, scale, c] = [0, 1, 0];
      do {
        c = text.charCodeAt(i++) - 63;
        value += (c % 32) * scale;
        scale *= 32;
      } while (c >= 32);
      cur[axis] += value % 2 ? -(value + 1) / 2 : value / 2;
    }
    out.push([cur[0] / 1e5, cur[1] / 1e5]);
  }
  return out;
}

/** Indices des points à garder, dans l'ordre donné, pour qu'aucun ne soit à moins de `gap` d'un autre. */
export function apart(points: { x: number; y: number }[], gap: number): number[] {
  const kept: number[] = [];
  points.forEach((p, i) => {
    if (kept.every((k) => Math.hypot(points[k].x - p.x, points[k].y - p.y) >= gap)) kept.push(i);
  });
  return kept;
}
