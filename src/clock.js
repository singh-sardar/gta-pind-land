/*  L'orologio del pind: ore da 0 a 24. Un giorno dura circa 20 minuti, la notte scorre al doppio. */
const ease = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Quanto è buio: 0 di giorno, 1 di notte. */
export const darkness = h => Math.max(1 - ease(h, 5, 6.6), ease(h, 18, 19.8));
/** Quanto il sole è basso: 1 all'alba e al tramonto, 0 nelle ore centrali. */
export const lowSun = h => Math.max(1 - ease(h, 6, 9), ease(h, 15.5, 18.5));
/** Avanza di `dt` secondi reali; ritorna i giorni passati (0 o 1). */
export function advance(c, dt) { c.clock += dt / 60 * (darkness(c.clock) > 0.9 ? 2 : 1); if (c.clock < 24) return 0; c.clock -= 24; c.day++; return 1; }
/** Ora mostrata, a passi di dieci minuti. */
export const hhmm = h => `${String(Math.floor(h)).padStart(2, '0')}:${Math.floor(h % 1 * 6)}0`;
/** I momenti della giornata, annunciati quando arrivano. */
export const MOMENTS = [
  [4, ['Amrit vela. The pind wakes before the sun.', 'ਅੰਮ੍ਰਿਤ ਵੇਲਾ। ਪਿੰਡ ਸੂਰਜ ਤੋਂ ਪਹਿਲਾਂ ਜਾਗਦਾ ਹੈ।']], [6.2, ['Sunrise. Time to milk the buffalo.', 'ਸੂਰਜ ਚੜ੍ਹ ਪਿਆ। ਧਾਰਾਂ ਦਾ ਵੇਲਾ।']],
  [12, ['Midday. Find some shade.', 'ਦੁਪਹਿਰਾ। ਛਾਂਵੇਂ ਬਹਿ ਜਾ।']], [18, ['Rehras vela. The cattle are coming home.', 'ਰਹਿਰਾਸ ਦਾ ਵੇਲਾ। ਡੰਗਰ ਘਰ ਮੁੜ ਰਹੇ।']], [21, ['Night. You can sleep on your manji.', 'ਰਾਤ ਪੈ ਗਈ। ਮੰਜੀ ’ਤੇ ਸੌਂ ਸਕਦਾ ਹੈਂ।']],
];
export const moment = (from, to) => MOMENTS.find(([h]) => from < h && to >= h)?.[1];
