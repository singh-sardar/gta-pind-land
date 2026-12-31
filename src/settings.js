import { t } from './i18n.js';

/* Impostazioni: un elenco descrive voci, valori ed effetto; il menu si costruisce da solo. */
const KEY = 'pind-settings';
const PCT = [0, 0.25, 0.5, 0.75, 1].map(v => [v, `${v * 100}%`]);
const DEF = [
  { id: 'quality', name: ['Graphics', 'ਗ੍ਰਾਫ਼ਿਕਸ'], def: 'medium', opts: [['low', ['Smooth', 'ਹਲਕਾ']], ['medium', ['Balanced', 'ਦਰਮਿਆਨਾ']], ['high', ['Beautiful', 'ਵਧੀਆ']]] },
  { id: 'master', name: ['Volume: everything', 'ਆਵਾਜ਼: ਸਾਰੀ'], def: 1, opts: PCT },
  { id: 'nature', name: ['Volume: nature', 'ਆਵਾਜ਼: ਕੁਦਰਤ'], def: 1, opts: PCT },
  { id: 'music', name: ['Volume: music', 'ਆਵਾਜ਼: ਗਾਣੇ'], def: 0.75, opts: PCT },
  { id: 'path', name: ['Volume: gurdwara path', 'ਆਵਾਜ਼: ਗੁਰਦੁਆਰੇ ਦਾ ਪਾਠ'], def: 0.75, opts: PCT },
  { id: 'vehicles', name: ['Volume: vehicles and motor', 'ਆਵਾਜ਼: ਗੱਡੀਆਂ ਤੇ ਮੋਟਰ'], def: 1, opts: PCT },
  { id: 'animals', name: ['Volume: animals and voices', 'ਆਵਾਜ਼: ਜਾਨਵਰ ਤੇ ਲੋਕ'], def: 1, opts: PCT },
  { id: 'fx', name: ['Volume: steps and effects', 'ਆਵਾਜ਼: ਕਦਮ ਤੇ ਹੋਰ'], def: 1, opts: PCT },
  { id: 'mouse', name: ['Mouse speed', 'ਮਾਊਸ ਦੀ ਰਫ਼ਤਾਰ'], def: 1, opts: [[0.5, ['Slow', 'ਹੌਲੀ']], [1, ['Normal', 'ਆਮ']], [1.6, ['Fast', 'ਤੇਜ਼']]] },
  { id: 'invert', name: ['Invert up/down', 'ਉੱਪਰ-ਹੇਠਾਂ ਉਲਟਾਓ'], def: 1, opts: [[1, ['Off', 'ਬੰਦ']], [-1, ['On', 'ਚਾਲੂ']]] },
  { id: 'fov', name: ['Field of view', 'ਨਜ਼ਰ ਦਾ ਘੇਰਾ'], def: 57, opts: [[50, ['Narrow', 'ਤੰਗ']], [57, ['Normal', 'ਆਮ']], [68, ['Wide', 'ਚੌੜਾ']]] },
];
let stored = {}; try { stored = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* valori iniziali */ }
export const settings = Object.fromEntries(DEF.map(d => [d.id, d.opts.some(([v]) => v === stored[d.id]) ? stored[d.id] : d.def]));

/** Disegna il pannello; `apply(id)` viene chiamata a ogni scelta. */
export function drawSettings(root, apply, close) {
  const el = (k, text) => { const e = document.createElement(k); if (text) e.textContent = text; return e; };
  const rows = DEF.map(d => {
    const f = el('fieldset'), box = el('div'); f.append(el('legend', t(d.name)), box);
    box.append(...d.opts.map(([v, name]) => { const b = el('button', t(name)); b.type = 'button'; b.setAttribute('aria-pressed', settings[d.id] === v); b.onclick = () => { settings[d.id] = v; try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* vale fino alla chiusura */ } for (const x of box.children) x.setAttribute('aria-pressed', x === b); apply(d.id); }; return b; }));
    return f;
  });
  const b = el('button', t(['Back', 'ਵਾਪਸ'])); b.className = 'back'; b.onclick = close; root.replaceChildren(el('h2', t(['Settings', 'ਸੈਟਿੰਗਾਂ'])), ...rows, b);
}
