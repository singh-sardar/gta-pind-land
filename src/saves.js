import { t } from './i18n.js';

/*  Tre salvataggi scelti dal giocatore, oltre a quello automatico. */
const SLOTS = [1, 2, 3], key = n => `pind-slot-${n}`;
const read = n => { try { const s = JSON.parse(localStorage.getItem(key(n))); return s?.save ? s : null; } catch { return null; } };

/** `current()` dà { save, who, title } della partita in corso, o null; `load(slot)` la sostituisce. */
export function drawSaves(root, current, load, close) {
  const el = (k, text, cls) => { const e = document.createElement(k); if (text) e.textContent = text; if (cls) e.className = cls; return e; }, now = current(), note = el('p', '', 'note'); note.setAttribute('role', 'status');
  const rows = SLOTS.map(n => {
    const s = read(n), f = el('fieldset'), box = el('div');
    f.append(el('legend', `${t(['Game', 'ਖੇਡ'])} ${n}: ` + (s ? `${t(s.title)} · ₹${s.save.money.toLocaleString('en-IN')} · ${new Date(s.when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : t(['empty', 'ਖ਼ਾਲੀ']))), box);
    const put = el('button', t(['Save here', 'ਇੱਥੇ ਸੇਵ ਕਰੋ'])), get = el('button', t(['Load', 'ਖੋਲ੍ਹੋ'])); put.disabled = !now; get.disabled = !s;
    put.onclick = () => {
      if (s && !confirm(t(['Replace this saved game?', 'ਇਹ ਖੇਡ ਬਦਲ ਦੇਈਏ?']))) return;
      try { localStorage.setItem(key(n), JSON.stringify({ ...current(), when: Date.now() })); drawSaves(root, current, load, close); root.querySelector('.note').textContent = t(['Saved.', 'ਸੇਵ ਹੋ ਗਿਆ।']); }
      catch { note.textContent = t(['Could not save: browser storage is full', 'ਸੇਵ ਨਹੀਂ ਹੋਇਆ: ਬ੍ਰਾਊਜ਼ਰ ਦੀ ਥਾਂ ਭਰ ਗਈ']); }
    };
    get.onclick = () => { if (!now || confirm(t(['Load this game? What you have not saved in a slot is lost.', 'ਇਹ ਖੇਡ ਖੋਲ੍ਹੀਏ? ਜੋ ਸੇਵ ਨਹੀਂ ਕੀਤਾ ਉਹ ਗੁਆਚ ਜਾਊ।']))) load(s); };
    box.append(put, get); return f;
  });
  const b = el('button', t(['Back', 'ਵਾਪਸ']), 'back'); b.onclick = close;
  root.replaceChildren(el('h2', t(['Saved games', 'ਸੇਵ ਕੀਤੀਆਂ ਖੇਡਾਂ'])), ...rows, note, b);
}
