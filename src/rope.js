/* Rope with a set length: a leash that pulls the far end along when taut, and a sag curve when slack. Plain {x, y, z}, no three.js. */
export const ROPE = 2.5;

/** Where the end b must be so it stays within len of the anchor a (ground plane). */
export function leash(a, b, len = ROPE) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  return d <= len ? { x: b.x, z: b.z, taut: d > len * 0.97 } : { x: a.x + dx / d * len, z: a.z + dz / d * len, taut: true };
}

/** n+1 points from a to b: straight when the chord reaches len, otherwise a parabola as long as the rope; what reaches the ground lies on it. */
export function ropePoints(a, b, len = ROPE, n = 12, floor = 0.02) {
  const at = sag => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { x: a.x + (b.x - a.x) * t, y: Math.max(floor, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t)), z: a.z + (b.z - a.z) * t }; });
  const long = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.y - p[i].y, q.z - p[i].z), 0);
  let lo = 0, hi = len; if (long(at(0)) >= len) return at(0);
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (long(at(m)) < len) lo = m; else hi = m; }   // bisection on the sag depth
  return at(lo);
}
