// Ground masks painted from the map plan. Painting the two 3072² canvases costs ~16 s of main thread (blur filters on a CPU canvas),
// so `npm run build` paints them once (tools/masks.mjs, in Electron) into public/ground-masks.bin; the game paints only if that file is
// missing or was made from another plan.
import { WORLD, POND, CANAL, spots, roads, fields, PLACES, houses } from './layout.js';

export const RES = 3072, PX = RES / WORLD;   // ~38 cm per texel sul mondo da 1160 m
const VERSION = 2;   // bump when paintMasks below draws differently: the old file is then ignored and rebuilt
/** FNV-1a of everything the masks are painted from: a file with another key is stale. */
export const MASKS_KEY = (s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; })(JSON.stringify([VERSION, RES, WORLD, POND, CANAL, PLACES, fields, houses, spots, roads], (_, v) => typeof v === 'number' ? Math.round(v * 1e4) : v));   // rounded: Node and Chromium differ in the last bit of Math.cos
/** File layout, gzipped: uint32 key, then the planes A.r, A.g, A.b, B.r, B.g (RES² bytes each). Alpha is always 255 and B.b always 0. */
export const PLANES = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]];

/** Maschere dipinte dalla pianta: A = (sterrato, mattoni, terra coltivata), B = (asfalto, umido, prato vietato). */
export function paintMasks() {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = RES; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, RES, RES); g.setTransform(PX, 0, 0, PX, RES / 2, RES / 2); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; return g; };
  const a = make(), b = make();
  const rect = (g, col, x, z, w, d) => { g.fillStyle = col; g.fillRect(x - w / 2, z - d / 2, w, d); };
  for (const f of fields) rect(a, '#00f', (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, f.x1 - f.x0, f.z1 - f.z0);
  a.filter = 'blur(2px)';
  // Terra battuta attorno alle case, aia della mandi, riva dello stagno.
  for (const h of houses) rect(a, '#800', h.x, h.z, 15, 15);
  rect(a, '#a00', PLACES.haveli.x, PLACES.haveli.z, 15, 19); rect(a, '#b00', PLACES.mandi.x, PLACES.mandi.z, 34, 40);
  rect(a, '#c00', 85, 24, 9, 17); rect(a, '#a00', 88, 46, 4, 12);
  a.fillStyle = '#c00'; a.beginPath(); a.ellipse(POND.x, POND.z, POND.rx + 4, POND.rz + 4, 0, 0, 7); a.fill();
  a.beginPath(); a.arc(0, 0, 11, 0, 7); a.fill();
  a.beginPath(); a.arc(27, -90, 14, 0, 7); a.fill();
  rect(a, '#c00', -64.5, -43, 14.6, 16.6);   // chhauni: terra battuta dentro il muro
  rect(a, '#c00', CANAL.x, 0, CANAL.w + 6, WORLD);
  for (const s of spots) if (s.model) { const [w, d] = { akhara: [11, 11], bhatta: [30, 22], kabaddi: [14, 11], dhaba: [16, 15], school: [20, 13], gur: [15, 13], dairy: [20, 11], bus: [8, 7], khuh: [7, 7] }[s.id] ?? [4, 4]; rect(a, s.id === 'akhara' || s.id === 'bhatta' ? '#d00' : '#900', s.x, s.z, s.rot & 1 ? d : w, s.rot & 1 ? w : d); }
  for (const r of roads) {
    const [g, col] = r.kind === 'asphalt' ? [b, '#f00'] : r.kind === 'brick' ? [a, '#0f0'] : [a, '#e00'];
    const line = w => { g.lineWidth = w; g.beginPath(); r.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); };
    g.strokeStyle = col; line(r.w);
    if (r.kind !== 'dirt') { a.strokeStyle = '#600'; a.lineWidth = r.w + 3; a.beginPath(); r.pts.forEach((p, i) => a[i ? 'lineTo' : 'moveTo'](...p)); a.stroke(); }
  }
  a.fillStyle = '#0f0'; a.beginPath(); a.arc(0, 0, 8, 0, 7); a.fill();
  rect(a, '#0f0', PLACES.gurdwara.x, PLACES.gurdwara.z + 9.5, 20, 6); rect(a, '#0f0', PLACES.gurdwara.x - 2.5, PLACES.gurdwara.z, 27, 21);
  rect(a, '#0f0', PLACES.sarovar.x - 0.5, PLACES.sarovar.z + 0.5, 11, 15); rect(a, '#0f0', PLACES.joda.x, PLACES.joda.z, 11, 5.5);
  b.filter = 'blur(3px)'; b.fillStyle = '#0f0'; b.beginPath(); b.ellipse(POND.x, POND.z, POND.rx + 1, POND.rz + 1, 0, 0, 7); b.fill();
  rect(b, '#0a0', 85.6, 26.6, 5.5, 4);
  return [a, b];
}

/** The masks as the two canvases paintMasks makes, filled from public/ground-masks.bin when it matches this plan. */
export async function loadMasks() {
  try {
    const r = await fetch('ground-masks.bin');
    if (!r.ok) throw new Error(r.status);
    const buf = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (new DataView(buf.buffer).getUint32(0, true) !== MASKS_KEY || buf.length !== 4 + PLANES.length * RES * RES) throw new Error('stale');
    const out = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = RES; return c.getContext('2d', { willReadFrequently: true }); });
    const img = out.map(g => { const d = g.createImageData(RES, RES); d.data.fill(255); for (let i = 2; i < d.data.length; i += 4) d.data[i] = 0; return d; });
    PLANES.forEach(([m, ch], p) => { const src = buf.subarray(4 + p * RES * RES, 4 + (p + 1) * RES * RES), d = img[m].data; for (let i = 0; i < src.length; i++) d[i * 4 + ch] = src[i]; });
    out.forEach((g, i) => g.putImageData(img[i], 0, 0));
    return out;
  } catch (e) {
    console.warn('ground-masks.bin', e.message, '- painting the masks (slow)');
    return paintMasks();
  }
}
