/*  L'orologio del pind: ore da 0 a 24. Un giorno dura circa mezz'ora, la notte scorre al doppio. */
import { elevation } from './sky.js';
const ease = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
let season = 0;
/** La stagione sposta alba e tramonto (declinazione del sole). */
export const setSeason = s => { season = s; };
/** Quanto è buio: 0 di giorno, 1 di notte, dall'altezza vera del sole (crepuscolo fino a -14°). */
export const darkness = (h, s = season) => 1 - ease(elevation(h, s), -14, 4);
/** Quanto il sole è basso: 1 all'alba, al tramonto e di notte, 0 sopra i 32°. */
export const lowSun = (h, s = season) => 1 - ease(elevation(h, s), 0, 32);
/** Secondi reali per un'ora di gioco. */
export const HOUR = 90;
/** Avanza di `dt` secondi reali; ritorna i giorni passati (0 o 1). */
export function advance(c, dt) { c.clock += dt / HOUR * (darkness(c.clock) > 0.9 ? 2 : 1); if (c.clock < 24) return 0; c.clock -= 24; c.day++; return 1; }
/** Ora mostrata, a passi di dieci minuti. */
export const hhmm = h => `${String(Math.floor(h)).padStart(2, '0')}:${Math.floor(h % 1 * 6)}0`;
/** I momenti della giornata, annunciati quando arrivano. */
export const MOMENTS = [
  [4, ['Amrit vela. The pind wakes before the sun.', 'ਅੰਮ੍ਰਿਤ ਵੇਲਾ। ਪਿੰਡ ਸੂਰਜ ਤੋਂ ਪਹਿਲਾਂ ਜਾਗਦਾ ਹੈ।']], [6.2, ['Sunrise. Time to milk the buffalo.', 'ਸੂਰਜ ਚੜ੍ਹ ਪਿਆ। ਧਾਰਾਂ ਦਾ ਵੇਲਾ।']],
  [12, ['Midday. Find some shade.', 'ਦੁਪਹਿਰਾ। ਛਾਂਵੇਂ ਬਹਿ ਜਾ।']], [18, ['Rehras vela. The cattle are coming home.', 'ਰਹਿਰਾਸ ਦਾ ਵੇਲਾ। ਡੰਗਰ ਘਰ ਮੁੜ ਰਹੇ।']], [21, ['Night. You can sleep on your manji.', 'ਰਾਤ ਪੈ ਗਈ। ਮੰਜੀ ’ਤੇ ਸੌਂ ਸਕਦਾ ਹੈਂ।']],
];
export const moment = (from, to) => MOMENTS.find(([h]) => from < h && to >= h)?.[1];
