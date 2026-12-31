/*  Sole, luna e fulmini del pind (Punjab, 30.9° N): pura matematica, testabile in node.
    Assi del mondo: +x est, +z sud, y in alto (la mappa ha il nord in alto). */
const RAD = Math.PI / 180, LAT = 30.9 * RAD;
/** Declinazione del sole per stagione: Kattak (novembre), Poh (gennaio), Vaisakh (aprile). */
export const DECL = [-19, -21, 10];

/** Direzione [x, y, z] di un astro con declinazione `dec` (gradi) all'ora h: angolo orario (h - 12) · 15°. */
export function skyDir(h, dec) {
  const d = dec * RAD, H = (h - 12) * 15 * RAD;
  const up = Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(H);
  const east = -Math.cos(d) * Math.sin(H), north = Math.cos(LAT) * Math.sin(d) - Math.sin(LAT) * Math.cos(d) * Math.cos(H);
  return [east, up, -north];
}
export const sunDir = (h, season = 0) => skyDir(h, DECL[season]);
// shortcut: luna sempre piena (opposta al sole), basta per la luce della notte; fasi vere se servono nelle missioni.
export const moonDir = (h, season = 0) => skyDir(h + 12, -DECL[season]);
/** Altezza del sole sull'orizzonte, in gradi. */
export const elevation = (h, season = 0) => Math.asin(sunDir(h, season)[1]) / RAD;

/** Colore di un corpo nero a `k` kelvin, RGB lineare 0-1 (approssimazione di Tanner Helland). */
export function kelvin(k) {
  const t = k / 100, c = x => Math.max(0, Math.min(255, x)) / 255;
  const r = t <= 66 ? 1 : c(329.698727446 * (t - 60) ** -0.1332047592);
  const g = c(t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492);
  const b = t >= 66 ? 1 : t <= 19 ? 0 : c(138.5177312231 * Math.log(t - 10) - 305.0447927307);
  return [r, g, b].map(v => v ** 2.2);
}
/** Il sole basso è rosso (2000 K all'orizzonte), alto è bianco caldo (5800 K). */
export const sunKelvin = el => 2000 + 3800 * Math.min(1, Math.max(0, el / 38)) ** 0.6;

/** Fulmine per spostamento del punto medio: segmenti [ax, ay, az, bx, by, bz, larghezza] da `a` (nube) a `b` (terra), con 1-3 rami. */
export function bolt(a, b, rnd = Math.random, depth = 6, width = 1) {
  const out = []; let branches = 0;
  const split = (p, q, n, w, branch) => {
    if (n === 0) { out.push([...p, ...q, w]); return; }
    const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), off = len * 0.22;
    const m = [(p[0] + q[0]) / 2 + (rnd() - 0.5) * off, (p[1] + q[1]) / 2 + (rnd() - 0.5) * off * 0.3, (p[2] + q[2]) / 2 + (rnd() - 0.5) * off];
    split(p, m, n - 1, w, branch); split(m, q, n - 1, w, branch);
    if (branch && branches < 3 && n >= depth - 3 && n < depth && rnd() < 0.35) {
      branches++;   // un ramo che parte dal punto medio e si spegne a metà strada
      const d = [q[0] - m[0], q[1] - m[1], q[2] - m[2]], s = 0.5 + rnd() * 0.4, t = (rnd() - 0.5) * 1.4;
      split(m, [m[0] + (d[0] + d[1] * t) * s, m[1] + d[1] * s, m[2] + (d[2] - d[1] * t) * s], n - 1, w * 0.5, false);
    }
  };
  split(a, b, depth, width, true);
  return out;
}
