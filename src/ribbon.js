/* Cloth strip held between the fists while tying the dastar or parna: a Verlet chain pinned to both hands that wraps
   around an ellipsoid on the head and never drops below the shoulders (the dastar never touches the ground).
   Plain arrays, no three.js, so it is testable in node like rope.js. */

/** A chain of n particles, len metres long, laid straight from a to b. */
export function makeRibbon(n, len, a = { x: 0, y: 0, z: 0 }, b = { x: len, y: 0, z: 0 }) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); p[i * 3] = a.x + (b.x - a.x) * t; p[i * 3 + 1] = a.y + (b.y - a.y) * t; p[i * 3 + 2] = a.z + (b.z - a.z) * t; }
  return { n, len, p, q: p.slice() };
}

/** Push point i out of the ellipsoid head = { c, ax: [u side, v up, w forward] unit axes, r: [ru, rv, rw], brow? } and out of the face. */
function collide(p, i, h) {
  const dx = p[i] - h.c.x, dy = p[i + 1] - h.c.y, dz = p[i + 2] - h.c.z, [U, V, W] = h.ax;
  const u = (dx * U.x + dy * U.y + dz * U.z) / h.r[0], v = (dx * V.x + dy * V.y + dz * V.z) / h.r[1], w = (dx * W.x + dy * W.y + dz * W.z) / h.r[2], d = Math.hypot(u, v, w);
  // face: in front of the ear plane (w > 0) and below the brow (h.brow, height in v units) the cloth goes back to the
  // side of the head above the ears, never across the eyes or nose
  const face = h.brow !== undefined && w > 0 && v < h.brow && d < 1.6;
  if (!face && (d >= 1 || d < 1e-6)) return;
  let lu, lv, lw;
  if (face) { const s = Math.sign(u) || 1, ru = Math.sqrt(Math.max(0, 1 - h.brow * h.brow)); lu = s * Math.max(Math.abs(u), ru * 1.02) * h.r[0]; lv = h.brow * h.r[1]; lw = -0.05 * h.r[2]; }
  else { const k = 1 / d; lu = u * k * h.r[0]; lv = v * k * h.r[1]; lw = w * k * h.r[2]; }   // radial projection onto the surface: good enough for a head-shaped ellipsoid
  p[i] = h.c.x + U.x * lu + V.x * lv + W.x * lw; p[i + 1] = h.c.y + U.y * lu + V.y * lv + W.y * lw; p[i + 2] = h.c.z + U.z * lu + V.z * lv + W.z * lw;
}

/** One step: a, b = fist positions (pins of the two ends), head = ellipsoid or null, floor = lowest y allowed. */
export function stepRibbon(r, a, b, head, floor, dt, it = 14, damp = 0.96) {
  const { n, p, q } = r, rest = r.len / (n - 1), g = -9.8 * Math.min(dt, 1 / 30) ** 2;
  for (let i = 3; i < n * 3 - 3; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    p[i] += (x - q[i]) * damp; p[i + 1] += (y - q[i + 1]) * damp + g; p[i + 2] += (z - q[i + 2]) * damp;
    q[i] = x; q[i + 1] = y; q[i + 2] = z;
  }
  const pin = (i, s) => { q[i] = p[i] = s.x; q[i + 1] = p[i + 1] = s.y; q[i + 2] = p[i + 2] = s.z; };
  for (let k = 0; k < it; k++) {
    pin(0, a); pin((n - 1) * 3, b);
    for (let j = 0; j < n - 1; j++) {
      const i = k & 1 ? n - 2 - j : j, A = i * 3,   // alternate sweeps: converges faster, no drift to one end
      B = A + 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
      const wa = i === 0 ? 0 : 1, wb = i === n - 2 ? 0 : 1, s = (d - rest) / d / Math.max(wa + wb, 1);
      p[A] += dx * s * wa; p[A + 1] += dy * s * wa; p[A + 2] += dz * s * wa; p[B] -= dx * s * wb; p[B + 1] -= dy * s * wb; p[B + 2] -= dz * s * wb;
    }
    for (let i = 3; i < n * 3 - 3; i += 3) { if (head) collide(p, i, head); if (p[i + 1] < floor) p[i + 1] = floor; }
  }
  for (let i = 3; i < n * 3 - 3; i += 3) if (p[i + 1] < floor) p[i + 1] = floor;   // hard limit, after the pins pulled
  return r;
}

/** Flat strip vertices (2 per particle) into pos: width along cross(tangent, out), out = away from `c` (head centre or viewer). */
export function stripVerts(r, c, width, pos) {
  const { n, p } = r;
  for (let i = 0; i < n; i++) {
    const A = Math.max(0, i - 1) * 3, B = Math.min(n - 1, i + 1) * 3, I = i * 3;
    const tx = p[B] - p[A], ty = p[B + 1] - p[A + 1], tz = p[B + 2] - p[A + 2], ox = p[I] - c.x, oy = p[I + 1] - c.y, oz = p[I + 2] - c.z;
    let sx = ty * oz - tz * oy, sy = tz * ox - tx * oz, sz = tx * oy - ty * ox; const l = Math.hypot(sx, sy, sz) || 1; sx *= width / 2 / l; sy *= width / 2 / l; sz *= width / 2 / l;
    pos[I * 2] = p[I] - sx; pos[I * 2 + 1] = p[I + 1] - sy; pos[I * 2 + 2] = p[I + 2] - sz; pos[I * 2 + 3] = p[I] + sx; pos[I * 2 + 4] = p[I + 1] + sy; pos[I * 2 + 5] = p[I + 2] + sz;
  }
  return pos;
}
