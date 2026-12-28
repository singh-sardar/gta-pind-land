/*  Regole della gatka, senza grafica: passi, colpi a tempo e voto. */
export const STEPS = [[0.9, 1.6], [0, 2.6], [-0.9, 1.6], [0, 0.6], [0.9, 1.6], [-0.9, 1.6], [0, 2.6], [0, 1.2]];
const G = 'guard', S = 'strike';
export const DRILL = [S, S, S, S, S, S], DISPLAY = [S, G, S, G, G, S, S, G, S, G, G, S], WINDOW = 0.3;
/** left = secondi al battito. null = aspetta ancora, true = giusto, false = sbagliato o in ritardo. Un tasto premuto troppo presto non conta. */
export function judge(kind, press, left) { if (left < -WINDOW) return false; if (!press || left > WINDOW * 2) return null; return press === kind && Math.abs(left) <= WINDOW; }
export const score = (good, of) => ({ pass: good >= of * 0.6, perfect: good === of });
