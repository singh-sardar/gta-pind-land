// Età della terra arata: quando una cella diventa arata si segna l'ora (sky.uTime); lo shader del suolo passa
// da zolle fresche e scure a terra fine e asciutta in SETTLE secondi. Senza three, così è testabile.
export const SETTLE = 150;
const LONG_AGO = -1e6;   // arato prima di caricare la partita: già assestato

export function soilStamps(cells) {
  const n = cells.length / 4, times = new Float32Array(n).fill(LONG_AGO), prev = new Uint8Array(n);
  for (let i = 0; i < n; i++) prev[i] = cells[i * 4] ? 1 : 0;
  return { times, prev };
}

/** Segna l'ora per le celle appena arate; ritorna quante. */
export function stampTill(cells, { times, prev }, now) {
  let n = 0;
  for (let i = 0; i < times.length; i++) {
    const t = cells[i * 4] ? 1 : 0;
    if (t && !prev[i]) { times[i] = now; n++; }
    prev[i] = t;
  }
  return n;
}
