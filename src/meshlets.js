import * as THREE from 'three';

/* Primo passo "meshlet" su WebGL: si divide il mondo in gruppi spaziali, ognuno con la sua sfera,
   si scartano quelli fuori dall'inquadratura e si sceglie il dettaglio in base alla distanza. */

/** Raggruppa oggetti {x, z} in celle di `size` metri; ogni gruppo ha centro e raggio che li contiene. */
export function cluster(items, size) {
  const cells = new Map();
  for (const t of items) {
    const k = `${Math.floor(t.x / size)},${Math.floor(t.z / size)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(t);
  }
  return [...cells.values()].map(list => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const t of list) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); }
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    return { x, z, r: Math.hypot(x1 - x0, z1 - z0) / 2, items: list };
  });
}

/**
 * Livello di dettaglio per la distanza `d`: il primo con d < max[i]; max.length = nascosto.
 * Isteresi: si resta sul livello `prev` finché d non esce dalla sua fascia allargata del `band`, così niente sfarfallio sul confine.
 */
export function pickLod(d, max, prev = -1, band = 0.1) {
  let i = max.findIndex(m => d < m); if (i < 0) i = max.length;
  if (prev >= 0 && prev !== i && d >= (prev ? max[prev - 1] * (1 - band) : 0) && d < (prev < max.length ? max[prev] * (1 + band) : Infinity)) return prev;
  return i;
}

const S = new THREE.Sphere(), M = new THREE.Matrix4();
/** Frustum della camera (aggiornata) in `out`. */
export const frustumOf = (camera, out) => out.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
/** Il gruppo è nell'inquadratura? `pad` allarga la sfera: copre l'altezza degli alberi e chi, appena fuori, proietta ancora l'ombra dentro. */
export const inView = (frustum, k, pad) => frustum.intersectsSphere(S.set(S.center.set(k.x, 0, k.z), k.r + pad));

/**
 * Divide un PlaneGeometry di `seg`×`seg` (già ruotato in orizzontale) in n×n pezzi che condividono i vertici.
 * Ogni pezzo ha il suo indice e la sua sfera, così il frustum culling di three.js scarta quelli fuori vista.
 * I pezzi del tutto piatti diventano 2 triangoli (stessa immagine: i vertici saltati stanno sullo stesso piano)
 * e finiscono tutti insieme nell'ultimo pezzo, una sola chiamata di disegno quasi gratis.
 */
export function splitGrid(geo, seg, n) {
  const p = geo.attributes.position, row = seg + 1, step = seg / n, out = [], flats = [], piece = (idx, box) => {
    const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(idx); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  };
  for (let cz = 0; cz < n; cz++) for (let cx = 0; cx < n; cx++) {
    const ix0 = cx * step, iz0 = cz * step, at = (ix, iz) => iz * row + ix;
    let lo = Infinity, hi = -Infinity;
    for (let iz = iz0; iz <= iz0 + step; iz++) for (let ix = ix0; ix <= ix0 + step; ix++) { const y = p.getY(at(ix, iz)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const flat = hi - lo < 1e-4, s = flat ? step : 1, idx = [];
    for (let iz = iz0; iz < iz0 + step; iz += s) for (let ix = ix0; ix < ix0 + step; ix += s) {
      const a = at(ix, iz), b = at(ix, iz + s), c = at(ix + s, iz + s), d = at(ix + s, iz);
      idx.push(a, b, d, b, c, d);
    }
    const A = new THREE.Vector3().fromBufferAttribute(p, at(ix0, iz0)), B = new THREE.Vector3().fromBufferAttribute(p, at(ix0 + step, iz0 + step));
    const box = new THREE.Box3().setFromPoints([A.setY(lo), B.setY(hi)]);
    if (flat) flats.push({ idx, box }); else out.push(piece(idx, box));
  }
  if (flats.length) out.push(piece(flats.flatMap(f => f.idx), flats.reduce((b, f) => b.union(f.box), new THREE.Box3())));
  return out;
}

/**
 * Versione leggera di un fogliame fatto di carte (4 vertici e 6 indici per carta): tiene una carta ogni `keep`
 * e la ingrandisce di √keep attorno al suo centro, così da lontano la chioma copre lo stesso spazio.
 * Se la geometria non è fatta di carte la restituisce com'è.
 */
export function thinCards(geo, keep) {
  const ix = geo.index?.array, n = ix ? ix.length / 6 : 0;
  if (!n || ix.length % 6) return geo;
  for (let c = 0; c < n; c++) { const m = Math.min(...ix.subarray(c * 6, c * 6 + 6)); for (let j = 0; j < 6; j++) if (ix[c * 6 + j] - m > 3) return geo; }
  const cards = []; for (let c = 0; c < n; c += keep) cards.push(c);
  const out = new THREE.BufferGeometry(), grow = Math.sqrt(keep), idx = [];
  for (const k in geo.attributes) {
    const a = geo.attributes[k], s = a.itemSize, arr = new a.array.constructor(cards.length * 4 * s);
    cards.forEach((c, i) => { const m = Math.min(...ix.subarray(c * 6, c * 6 + 6)); arr.set(a.array.subarray(m * s, (m + 4) * s), i * 4 * s); });
    out.setAttribute(k, new THREE.BufferAttribute(arr, s, a.normalized));
  }
  const p = out.attributes.position.array;
  cards.forEach((c, i) => {
    const m = Math.min(...ix.subarray(c * 6, c * 6 + 6));
    for (let j = 0; j < 6; j++) idx.push(ix[c * 6 + j] - m + i * 4);
    for (let ax = 0; ax < 3; ax++) { const o = i * 12 + ax, mid = (p[o] + p[o + 3] + p[o + 6] + p[o + 9]) / 4; for (let v = 0; v < 4; v++) p[o + v * 3] = mid + (p[o + v * 3] - mid) * grow; }
  });
  out.setIndex(idx);
  return out;
}
