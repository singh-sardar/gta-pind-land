import { t } from './i18n.js';
import { LEVELS } from './beats.js';
import { ACTS } from './saga.js';

/*  Progressi. Pesi su 100: missioni e storia (il primo capitolo più i sette atti della saga, 2 ciascuno) fanno metà del gioco, i luoghi un quinto, terre e casa un quinto, il resto fiducia, gatka e sewa. */
const WEIGHT = { missions: 30, story: 6, act: 2, places: 20, land: 10, house: 10, trust: 5, gatka: 3, sewa: 2 };

/** `data` = { steps, story, saga, spots, plots, upgrades }, gli elenchi del gioco. Ritorna { rows: [{ id, name, done, total }], percent }. */
export function progress(save, { steps, story, saga = [], spots, plots, upgrades }) {
  const s = save ?? {}, first = steps.indexOf(story[0]), last = first + story.length, found = Array.isArray(s.found) ? s.found : [], land = s.land ?? {};
  // finito l'anno `step` torna indietro: restano `story` (tutto fatto) e `wed` (fatto fino alle nozze). L'ultimo passo è il gioco libero e non conta.
  const at = s.story ? last : Math.max(+s.step || 0, s.wed ? first : 0);
  const rows = [
    ['missions', ['Missions', 'ਕੰਮ'], at, first],
    ['story', ['Story: the word of the sath', 'ਕਹਾਣੀ: ਸੱਥ ਦੀ ਗੱਲ'], at - first, story.length],
    ['places', ['Places discovered', 'ਲੱਭੀਆਂ ਥਾਂਵਾਂ'], spots.filter(p => found.includes(p.id)).length, spots.length],
    ['land', ['Fields bought', 'ਖ਼ਰੀਦੇ ਖੇਤ'], plots.filter(p => land[p.id] != null).length, plots.length],
    ['house', ['House works', 'ਕੋਠੀ ਦੇ ਕੰਮ'], s.house, upgrades.length],
    ['trust', ['Trust of the pind', 'ਪਿੰਡ ਦਾ ਭਰੋਸਾ'], s.trust, 100],
    ['gatka', ['Gatka levels', 'ਗਤਕੇ ਦੇ ਪੱਧਰ'], s.gatka, LEVELS.length],
    ['sewa', ['Sewa in the langar', 'ਲੰਗਰ ਦੀ ਸੇਵਾ'], s.sewa ? 1 : 0, 1],
    // the saga: an act is done step by step; `high` = furthest saga step finished (loops and the losing path don't count)
    ...ACTS.map((name, k) => { const mine = saga.map((x, i) => [x, i]).filter(([x]) => x.act === k && !x.loop); return ['act', name, mine.filter(([, i]) => i < (+s.sp?.high || 0)).length, mine.length]; }).filter(r => r[3]),
  ].map(([id, name, done, total]) => ({ id, name, done: Math.min(total, Math.max(0, +done || 0)), total }));
  const sum = rows.reduce((n, r) => n + WEIGHT[r.id] * r.done / r.total, 0);
  return { rows, percent: rows.every(r => r.done === r.total) ? 100 : Math.min(99, Math.floor(sum + 1e-9)) };   // 100 solo quando è davvero tutto fatto
}

/** Disegna il pannello con il risultato di `progress`. */
export function drawProgress(root, { rows, percent }, close) {
  const el = (k, text) => { const e = document.createElement(k); if (text) e.textContent = text; return e; };
  const row = (name, text, pct) => {
    const f = el('fieldset'), bar = el('div'), fill = el('i'); bar.className = 'bar'; fill.style.width = `${pct}%`; bar.append(fill);
    for (const [k, v] of Object.entries({ role: 'progressbar', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.floor(pct), 'aria-valuetext': text })) bar.setAttribute(k, v);
    f.append(el('legend', `${name}: ${text}`), bar); return f;
  };
  const b = el('button', t(['Back', 'ਵਾਪਸ'])); b.className = 'back'; b.onclick = close;
  root.replaceChildren(el('h2', t(['Progress', 'ਤਰੱਕੀ'])), row(t(['Game completed', 'ਪੂਰੀ ਹੋਈ ਖੇਡ']), `${percent}%`, percent), ...rows.map(r => row(t(r.name), `${r.done} / ${r.total}`, r.done / r.total * 100)), b);
}
