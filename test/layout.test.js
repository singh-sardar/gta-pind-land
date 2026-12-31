import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { houses, DIM, roads, PLACES, fields, spots } from '../src/layout.js';

const box = h => { const [w, d] = DIM[h.kind], odd = h.rot & 1; return { x0: h.x - (odd ? d : w) / 2, x1: h.x + (odd ? d : w) / 2, z0: h.z - (odd ? w : d) / 2, z1: h.z + (odd ? w : d) / 2 }; };
const hit = (a, b, m = 0) => a.x0 < b.x1 - m && b.x0 < a.x1 - m && a.z0 < b.z1 - m && b.z0 < a.z1 - m;

test('ogni tipo di casa c’è, con il suo modello e i suoi solidi', () => {
  const cols = JSON.parse(readFileSync(new URL('../public/models/buildings-colliders.json', import.meta.url)));
  for (const k of Object.keys(DIM)) {
    assert.ok(houses.some(h => h.kind === k), `${k} non è nel pind`);
    assert.ok(cols[k]?.length, `${k} senza collider`);
    const [w, d] = DIM[k];   // i solidi stanno dentro l'ingombro usato per piazzare la casa
    for (const c of cols[k]) assert.ok(Math.abs(c.x) + c.w / 2 <= w / 2 + 0.1 && Math.abs(c.z) + c.d / 2 <= d / 2 + 0.1, `${k}: ${JSON.stringify(c)}`);
  }
});

test('le case non si toccano e non invadono strade, campi e luoghi', () => {
  const b = houses.map(box);
  b.forEach((a, i) => b.forEach((c, j) => assert.ok(i >= j || !hit(a, c, 0.05), `${houses[i].kind}@${houses[i].x},${houses[i].z} tocca ${houses[j].kind}`)));
  const seg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
  houses.forEach((h, i) => {
    const a = b[i];
    for (let x = a.x0 + 0.3; x <= a.x1 - 0.3; x += 0.5) for (let z = a.z0 + 0.3; z <= a.z1 - 0.3; z += 0.5)
      for (const r of roads) assert.ok(r.pts.every((p, n) => !n || seg(x, z, r.pts[n - 1], p) > r.w / 2), `${h.kind}@${h.x},${h.z} sulla strada`);
    for (const f of fields) assert.ok(!hit(a, { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 }), `${h.kind}@${h.x},${h.z} in un campo`);
    for (const [p, w, d] of [[PLACES.haveli, 17, 13], [PLACES.gurdwara, 20, 20], [PLACES.shop, 5, 6], [PLACES.tower, 8, 8], [PLACES.sath, 7, 8], [PLACES.langar, 6, 13], ...spots.filter(s => s.model).map(s => [s, 2 * s.r, 2 * s.r])])
      assert.ok(!hit(a, { x0: p.x - w / 2, x1: p.x + w / 2, z0: p.z - d / 2, z1: p.z + d / 2 }), `${h.kind}@${h.x},${h.z} sopra ${p.id ?? 'un luogo'}`);
  });
});
