import { t } from './i18n.js';

/*  Tre salvataggi scelti dal giocatore, oltre a quello automatico. */
const SLOTS = [1, 2, 3], key = n => `pind-slot-${n}`;
export const read = n => { try { const s = JSON.parse(localStorage.getItem(key(n))); return s?.save ? s : null; } catch { return null; } };
export const write = (n, game) => localStorage.setItem(key(n), JSON.stringify({ ...game, when: Date.now() }));
export const erase = n => localStorage.removeItem(key(n));

/** `current()` dà { save, who, title } della partita in corso, o null; `load(slot)` la sostituisce. */
export function drawSaves(root, current, load, close) {
  const el = (k, text, cls) => { const e = document.createElement(k); if (text) e.textContent = text; if (cls) e.className = cls; return e; }, now = current(), note = el('p', '', 'note'); note.setAttribute('role', 'status');
  const rows = SLOTS.map(n => {
    const s = read(n), f = el('fieldset'), box = el('div');
    f.append(el('legend', `${t(['Game', 'ਖੇਡ'])} ${n}: ` + (s ? `${t(s.title)} · ₹${s.save.money.toLocaleString('en-IN')} · ${new Date(s.when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : t(['empty', 'ਖ਼ਾਲੀ']))), box);
    const put = el('button', t(s ? ['Overwrite', 'ਇਸ ਉੱਤੇ ਸੇਵ ਕਰੋ'] : ['Save here', 'ਇੱਥੇ ਸੇਵ ਕਰੋ'])), get = el('button', t(['Load', 'ਖੋਲ੍ਹੋ'])), del = el('button', t(['Delete', 'ਮਿਟਾਓ'])), all = s ? [put, get, del] : [put, get]; put.disabled = !now; get.disabled = !s;
    const back = from => { box.onkeydown = null; box.replaceChildren(...all); from.focus(); };
    /* conferma nella stessa riga: il fuoco va su Annulla, Esc torna indietro */
    const ask = (from, text, act) => {
      const q = el('span', t(text)), yes = el('button', t(['Yes', 'ਹਾਂ'])), no = el('button', t(['Cancel', 'ਰਹਿਣ ਦਿਓ'])); q.id = `ask-${n}`; for (const x of [yes, no]) x.setAttribute('aria-describedby', q.id);
      yes.onclick = act; no.onclick = () => back(from); box.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(from); } };
      note.textContent = ''; box.replaceChildren(q, yes, no); no.focus();
    };
    const redraw = text => { drawSaves(root, current, load, close); root.querySelector('.note').textContent = t(text); (root.querySelectorAll('fieldset')[n - 1].querySelector('button:not(:disabled)') ?? root.querySelector('.back')).focus(); };
    const store = () => { try { write(n, current()); } catch { back(put); note.textContent = t(['Could not save: browser storage is full', 'ਸੇਵ ਨਹੀਂ ਹੋਇਆ: ਬ੍ਰਾਊਜ਼ਰ ਦੀ ਥਾਂ ਭਰ ਗਈ']); return; } redraw(['Saved.', 'ਸੇਵ ਹੋ ਗਿਆ।']); };
    put.onclick = () => s ? ask(put, ['Overwrite this saved game with the current one?', 'ਇਸ ਖੇਡ ਦੀ ਥਾਂ ਹੁਣ ਵਾਲੀ ਖੇਡ ਸੇਵ ਕਰੀਏ?'], store) : store();
    get.onclick = () => now ? ask(get, ['Load this game? What you have not saved in a slot is lost.', 'ਇਹ ਖੇਡ ਖੋਲ੍ਹੀਏ? ਜੋ ਸੇਵ ਨਹੀਂ ਕੀਤਾ ਉਹ ਗੁਆਚ ਜਾਊ।'], () => load(s)) : load(s);
    del.onclick = () => ask(del, ['Delete this saved game? It cannot be undone.', 'ਇਹ ਖੇਡ ਮਿਟਾ ਦੇਈਏ? ਫਿਰ ਵਾਪਸ ਨਹੀਂ ਆਉਣੀ।'], () => { erase(n); redraw(['Deleted.', 'ਮਿਟਾ ਦਿੱਤੀ।']); });
    box.append(...all); return f;
  });
  const b = el('button', t(['Back', 'ਵਾਪਸ']), 'back'); b.onclick = close;
  root.replaceChildren(el('h2', t(['Saved games', 'ਸੇਵ ਕੀਤੀਆਂ ਖੇਡਾਂ'])), ...rows, note, b);
}
