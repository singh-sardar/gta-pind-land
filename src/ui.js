import { roads, houses, PLACES, POND, WORLD, CANAL, fields, SETTLEMENTS, CROPS } from './layout.js';
import { FIELD, Farm } from './farm.js';
import { LANE, DONE as LANE_DONE } from './fieldmap.js';
import { HINT_COLOR } from './hints.js';
import { t as tr, getLang } from './i18n.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
let toastTimer;

export const ui = {
  toast(t, ms = 3200) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), ms); },
  prompt(key, text) { const s = text ? key + text : ''; if (this._p === s) return; this._p = s; const e = $('prompt'); e.replaceChildren(); if (text) { const k = document.createElement('kbd'); k.textContent = key; e.append(k, text); } },
  quest(chapter, title, text) { $('quest').hidden = !title; $('q-chapter').textContent = chapter ?? ''; $('q-title').textContent = title ?? ''; $('q-text').textContent = text ?? ''; },
  progress(p) { $('q-bar').hidden = p == null; if (p != null) $('q-bar').firstElementChild.style.width = `${Math.min(100, p * 100)}%`; },
  stats(season, money) { $('season').textContent = season; $('money').textContent = '₹' + Math.round(money).toLocaleString('en-IN'); },
  drive(html) { if (this._d !== html) $('drive').innerHTML = this._d = html; },
  spill(v) { $('spill').classList.toggle('on', v != null); if (v != null) $('spill').querySelector('i').style.width = `${v * 100}%`; },
  marker(x, y, dist, id = 'marker') { const e = $(id); e.hidden = x == null; if (x != null) { e.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; e.lastElementChild.textContent = `${Math.round(dist)} m`; } },
  async fade(text, during, hold = 1700) { const f = $('fade'); f.firstElementChild.textContent = text; f.classList.add('on'); await wait(850); await during?.(); await wait(hold); f.classList.remove('on'); },

  /** Dialogo: in inglese mostra il punjabi traslitterato con sottotitolo, in punjabi solo il gurmukhi. */
  async say(lines) {
    const d = $('dialog'), box = d.querySelector('.choices');
    this.talking = true; d.hidden = false; let answer, skip = false;
    for (const { who, roman, en, gur, choices } of lines) {
      if (skip && !choices) continue;   // Backspace skips the talk, never a choice
      const pa = getLang() === 'pa';
      d.children[0].textContent = tr(who); d.children[1].textContent = pa ? gur : roman; d.children[2].textContent = pa ? '' : en; box.replaceChildren();
      d.querySelector('small').hidden = !!choices;
      await wait(120);
      const v = await new Promise(res => {
        const done = v => { removeEventListener('keydown', key); d.onclick = null; res(v); };
        const key = e => { if (e.repeat) return; if (choices) { const c = choices[+e.key - 1]; if (c && !c[2]) done(c[1]); } else if (['KeyE', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); done(); } else if (e.code === 'Backspace') { e.preventDefault(); skip = true; done(); } };
        addEventListener('keydown', key);
        if (choices) choices.forEach(([t, val, off], i) => { const b = document.createElement('button'); b.textContent = `${i + 1}. ${tr(t)}`; b.disabled = !!off; b.onclick = e => { e.stopPropagation(); done(val); }; box.append(b); });
        else d.onclick = () => done();
      });
      if (choices) answer = v;
    }
    d.hidden = true; await wait(60); this.talking = false;
    return answer;
  },

  /** Scena di chatter.js: le battute, poi il finale della risposta scelta. */
  async chat({ lines, ends }) { const k = await this.say(lines); if (ends) await this.say(ends[k]); },

  /** Minigioco della dastar. `preview(stile, colore)` aggiorna il modello; `tying(on, stile, colore, k)` k = passi riusciti; `baaj(on)` mette il baaj in mano all'ultimo passo. */
  async tieDastar(current, preview, sound, tying, baaj) {
    const STYLES = [['dastar_patiala', ['Patiala Shahi', 'ਪਟਿਆਲਾ ਸ਼ਾਹੀ']], ['dastar_morni', ['Morni', 'ਮੋਰਨੀ']], ['dastar_vattan', ['Vattan wali', 'ਵੱਟਾਂ ਵਾਲੀ']], ['dastar_amritsari', ['Amritsari', 'ਅੰਮ੍ਰਿਤਸਰੀ']], ['dastar_dumalla', ['Dumalla', 'ਦੁਮਾਲਾ']], ['parna', ['Work parna', 'ਪਰਨਾ']], ['patka', ['Patka', 'ਪਟਕਾ']]];
    const COLORS = [['#7a1022', ['Maroon', 'ਮੈਰੂਨ']], ['#16264f', ['Navy', 'ਨੇਵੀ']], ['#f2b705', ['Basanti', 'ਬਸੰਤੀ']], ['#c8431b', ['Orange', 'ਸੰਤਰੀ']], ['#0f5a3c', ['Bottle green', 'ਬੋਤਲੀ ਹਰਾ']], ['#d6336c', ['Rani pink', 'ਰਾਣੀ ਗੁਲਾਬੀ']], ['#1b1b1d', ['Black', 'ਕਾਲਾ']], ['#f3efe6', ['White', 'ਚਿੱਟਾ']], ['#4c8fb8', ['Sky blue', 'ਅਸਮਾਨੀ']]];
    const STEPS = [[['Pooni', 'ਪੂਣੀ'], ['Fold the cloth lengthwise, nice and tight.', 'ਕੱਪੜੇ ਦੀ ਲੰਬਾਈ ਵੱਲ ਕੱਸ ਕੇ ਤਹਿ ਲਾਓ।']], [['First larh', 'ਪਹਿਲਾ ਲੜ'], ['Start from the right and keep the tension.', 'ਸੱਜੇ ਪਾਸਿਓਂ ਸ਼ੁਰੂ ਕਰੋ, ਖਿੱਚ ਬਣਾਈ ਰੱਖੋ।']], [['Second larh', 'ਦੂਜਾ ਲੜ'], ['One finger higher than the first.', 'ਪਹਿਲੇ ਤੋਂ ਇੱਕ ਉਂਗਲ ਉੱਤੇ।']], [['Third larh', 'ਤੀਜਾ ਲੜ'], ['Keep the point centred on the forehead.', 'ਮੱਥੇ ’ਤੇ ਨੋਕ ਵਿਚਕਾਰ ਰਹੇ।']], [['Baaj', 'ਬਾਜ'], ['Neaten the folds with the baaj and cover the crown.', 'ਪੇਚ ਸੁਆਰੋ ਤੇ ਸਿਰ ਉੱਤੋਂ ਢਕੋ।']]];
    let { style, color } = current;
    const root = $('dastar'), go = $('d-go'); root.hidden = false; this.talking = true;
    const draw = () => {
      $('d-style').replaceChildren(...STYLES.map(([k, t]) => { const b = document.createElement('button'); b.textContent = tr(t); b.className = k === style ? 'sel' : ''; b.onclick = () => { style = k; draw(); }; return b; }));
      $('d-color').replaceChildren(...COLORS.map(([k, t]) => { const b = document.createElement('button'); b.title = tr(t); b.setAttribute('aria-label', tr(t)); b.style.background = k; b.className = k === color ? 'sel' : ''; b.onclick = () => { color = k; draw(); }; return b; }));
      preview(style, color);
    };
    draw();
    $('d-step').textContent = tr(['Pick a style and a colour. Then stop the needle in the green zone for every wrap.', 'ਸਟਾਈਲ ਤੇ ਰੰਗ ਚੁਣੋ। ਫਿਰ ਹਰ ਲੜ ਲਈ ਸੂਈ ਨੂੰ ਹਰੇ ਹਿੱਸੇ ਵਿੱਚ ਰੋਕੋ।']);
    $('d-track').hidden = true; go.textContent = tr(['Start tying', 'ਸ਼ੁਰੂ ਕਰੋ']); go.focus();
    let quit = false, halt = null; const leave = document.createElement('button'); leave.textContent = tr(['Cancel', 'ਰਹਿਣ ਦਿਓ']); leave.onclick = () => { quit = true; halt?.(); }; go.after(leave); const back = e => { if (e.code === 'Backspace' && !e.repeat) { e.preventDefault(); leave.onclick(); } }; addEventListener('keydown', back);   // Annulla: si esce con la dastar di prima
    await new Promise(r => { go.onclick = halt = r; });
    $('d-style').replaceChildren(); $('d-color').replaceChildren(); $('d-track').hidden = quit; go.textContent = tr(['Stop (Space)', 'ਰੋਕੋ (ਸਪੇਸ)']);
    const started = !quit; if (started) tying?.(true, style, color); let clean = 0;
    for (let i = 0; i < STEPS.length && !quit; i++) {
      const [name, text] = STEPS[i], w = 0.24 - i * 0.025, z = 0.12 + Math.random() * (0.76 - w);
      baaj?.(i === STEPS.length - 1); $('d-step').textContent = `${tr(name)}: ${tr(text)}`; $('d-zone').style.cssText = `left:${z * 100}%;width:${w * 100}%`;
      let raf, p = 0; const t0 = performance.now();
      const tick = () => { p = 0.5 - 0.5 * Math.cos((performance.now() - t0) / 1000 * (2 + i * 0.35)); $('d-needle').style.left = `${p * 100}%`; raf = requestAnimationFrame(tick); }; tick();
      await new Promise(res => { const stop = () => { removeEventListener('keydown', key); res(); }, key = e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); stop(); } }; addEventListener('keydown', key); go.onclick = halt = stop; go.blur(); });
      cancelAnimationFrame(raf); if (quit) break;
      if (p >= z && p <= z + w) { clean++; sound('good'); tying?.(true, style, color, i + 1); } else { sound('bad'); $('d-step').textContent = tr(['Phir ton! A fold slipped, do this wrap again.', 'ਫਿਰ ਤੋਂ! ਪੇਚ ਖਿਸਕ ਗਿਆ, ਇਹ ਲੜ ਦੁਬਾਰਾ।']); await wait(1100); i--; clean -= 0.5; }
      await wait(180);
    }
    leave.remove(); removeEventListener('keydown', back); baaj?.(false); root.hidden = true;
    if (quit) { preview(current.style, current.color); if (started) await tying?.(false, current.style, current.color); await wait(60); this.talking = false; return null; }
    await tying?.(false, style, color); await wait(60); this.talking = false;
    return { style, color, clean };
  },

  /** Armadio: scegli il vestito e il colore, l'anteprima è sul personaggio. */
  async wardrobe(current, list, preview, heading = ['Change clothes', 'ਕੱਪੜੇ ਬਦਲੋ']) {
    const COLORS = ['#8fb0cc', '#f1ede2', '#7a1022', '#16264f', '#0f5a3c', '#d9a521', '#c4517a', '#2b2b2e']; let { outfit, cloth } = current;
    const root = $('dastar'), go = $('d-go'), title = $('d-title').textContent; root.hidden = false; this.talking = true; $('d-title').textContent = tr(heading); $('d-track').hidden = true; $('d-step').textContent = ''; go.textContent = tr(['Wear it', 'ਪਾ ਲਵੋ']);
    const draw = () => {
      $('d-style').replaceChildren(...list.map(([k, n]) => { const b = document.createElement('button'); b.textContent = tr(n); b.className = k === outfit ? 'sel' : ''; b.onclick = () => { outfit = k; draw(); }; return b; }));
      $('d-color').replaceChildren(...COLORS.map((c, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', `${tr(['Colour', 'ਰੰਗ'])} ${i + 1}`); b.style.background = c; b.className = c === cloth ? 'sel' : ''; b.onclick = () => { cloth = c; draw(); }; return b; }));
      preview(outfit, cloth);
    };
    const back = e => { if (e.code === 'Backspace' && !e.repeat) { e.preventDefault(); ({ outfit, cloth } = current); preview(outfit, cloth); go.onclick(); } };   // Backspace: keep what you had on
    draw(); go.focus(); addEventListener('keydown', back); await new Promise(r => { go.onclick = r; }); removeEventListener('keydown', back); $('d-style').replaceChildren(); $('d-color').replaceChildren(); root.hidden = true; $('d-title').textContent = title; await wait(60); this.talking = false; return { outfit, cloth };
  },

  /** Hatti dei vestiti: scegli, provi addosso (preview), compri (pay → messaggio [en, pa]). Finisce con "Leave". */
  async shop(items, cost, owned, preview, pay) {
    const root = $('dastar'), go = $('d-go'), title = $('d-title').textContent, leave = document.createElement('button'); let sel = items[0];
    root.hidden = false; this.talking = true; $('d-title').textContent = tr(['Clothes shop', 'ਕੱਪੜਿਆਂ ਦੀ ਹੱਟੀ']); $('d-track').hidden = true; leave.textContent = tr(['Leave', 'ਚੱਲੀਏ']); go.after(leave);
    $('d-step').textContent = tr(['Winter wear: try it on, then buy. It will wait at your almirah.', 'ਸਿਆਲ ਦੇ ਕੱਪੜੇ: ਪਾ ਕੇ ਵੇਖੋ, ਫਿਰ ਖ਼ਰੀਦੋ। ਅਲਮਾਰੀ ’ਚ ਪਏ ਮਿਲਣਗੇ।']);
    const draw = () => {
      $('d-style').replaceChildren(...items.map(c => { const b = document.createElement('button'); b.textContent = `${tr(c.name)} · ${owned(c) ? tr(['yours', 'ਤੁਹਾਡਾ']) : '₹' + cost(c)}`; b.className = c === sel ? 'sel' : ''; b.onclick = () => { sel = c; draw(); }; return b; }));
      go.disabled = owned(sel); go.textContent = go.disabled ? tr(['Already yours', 'ਪਹਿਲਾਂ ਹੀ ਤੁਹਾਡਾ']) : `${tr(['Buy', 'ਖ਼ਰੀਦੋ'])} ₹${cost(sel)}`; preview(sel.k);
    };
    go.onclick = () => { $('d-step').textContent = tr(pay(sel)); draw(); (go.disabled ? leave : go).focus(); };
    const back = e => { if (e.code === 'Backspace' && !e.repeat) { e.preventDefault(); leave.onclick(); } };
    draw(); go.focus(); addEventListener('keydown', back); await new Promise(r => { leave.onclick = r; }); removeEventListener('keydown', back);
    go.onclick = null; go.disabled = false; leave.remove(); $('d-style').replaceChildren(); $('d-step').textContent = ''; root.hidden = true; $('d-title').textContent = title; await wait(60); this.talking = false;
  },

  /** Ballo a ritmo: premi la freccia giusta quando il cerchio si chiude. `beat()` = battito attuale della musica. Ritorna 0-1. */
  async dance(beat, onHit) {
    const root = $('dance'), KEYS = [['ArrowUp', 'KeyW', '↑'], ['ArrowLeft', 'KeyA', '←'], ['ArrowDown', 'KeyS', '↓'], ['ArrowRight', 'KeyD', '→']], ring = root.querySelector('i'), sym = root.querySelector('b'), msg = root.querySelector('p');
    root.hidden = false; this.talking = true; msg.textContent = tr(['Press the arrow when the ring closes · Backspace to stop', 'ਚੱਕਰ ਬੰਦ ਹੋਣ ’ਤੇ ਤੀਰ ਦੱਬੋ · ਰੋਕਣ ਲਈ Backspace']); let score = 0, quit = false; const N = 16, start = Math.ceil(beat()) + 4;
    for (let i = 0; i < N && !quit; i++) {
      const at = start + i * 2, k = KEYS[Math.floor(Math.random() * 4)]; sym.textContent = k[2];
      const got = await new Promise(res => {
        const key = e => { if (e.repeat) return; if (e.code === 'Backspace') { e.preventDefault(); quit = true; return end(9); } const n = KEYS.findIndex(q => q[0] === e.code || q[1] === e.code); if (n >= 0) { e.preventDefault(); end(KEYS[n] === k ? Math.abs(beat() - at) : 9); } }; let raf;
        const end = v => { removeEventListener('keydown', key); cancelAnimationFrame(raf); res(v); }, tick = () => { const left = at - beat(); ring.style.transform = `scale(${1 + Math.max(0, left) * 0.9})`; ring.style.opacity = left > 2 ? 0 : 1; if (left < -0.45) end(9); else raf = requestAnimationFrame(tick); };
        addEventListener('keydown', key); tick();
      });
      if (quit) break;
      const p = got < 0.16 ? 1 : got < 0.4 ? 0.6 : 0; score += p; msg.textContent = p === 1 ? 'Balle balle!' : p ? 'Shaava!' : tr(['Off the beat', 'ਤਾਲ ਖੁੰਝ ਗਈ']); root.dataset.r = p === 1 ? 'a' : p ? 'b' : 'c'; onHit(p);
      while (beat() < at + 0.5) await wait(16);
    }
    root.hidden = true; this.talking = false; return score / N;
  },

  spar(v) { const e = $('spar'); e.hidden = !v; if (v) e.querySelectorAll('i').forEach((b, i) => { b.style.width = `${Math.max(0, v[i]) * 100}%`; }); },
  found(name, note, n, tot) { const e = $('found'); e.replaceChildren(...[['small', tr(['New place', 'ਨਵੀਂ ਥਾਂ']) + ` · ${n}/${tot}`], ['b', name], ['p', note]].map(([k, v]) => { const x = document.createElement(k); x.textContent = v; return x; })); e.classList.add('on'); clearTimeout(this._f); this._f = setTimeout(() => e.classList.remove('on'), 7000); },
  async journal(list, n) {
    const d = $('journal'); this.talking = true; d.hidden = false; document.exitPointerLock?.();
    const h = document.createElement('h2'); h.textContent = `${tr(['Places of the pind', 'ਪਿੰਡ ਦੀਆਂ ਥਾਂਵਾਂ'])} · ${n}/${list.length}`;
    const ul = document.createElement('ul'); ul.append(...list.map(p => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); li.className = p.open ? '' : 'no'; b.textContent = p.open ? p.name : '???'; s.textContent = p.open ? p.note : `${p.d} m`; li.append(b, s); return li; }));
    const c = document.createElement('button'); c.textContent = tr(['Close (J)', 'ਬੰਦ ਕਰੋ (J)']); d.replaceChildren(h, ul, c); c.focus();
    await new Promise(r => { const k = e => { if (['KeyJ', 'Escape', 'KeyE'].includes(e.code) && !e.repeat) { e.preventDefault(); end(); } }, end = () => { removeEventListener('keydown', k); r(); }; addEventListener('keydown', k); c.onclick = end; });
    d.hidden = true; await wait(60); this.talking = false;
  },

  drawMap() {
    const c = document.createElement('canvas'); c.width = c.height = WORLD * 2; const g = c.getContext('2d'); g.scale(2, 2); g.translate(WORLD / 2, WORLD / 2);
    g.fillStyle = '#727a45'; g.fillRect(-WORLD, -WORLD, WORLD * 2, WORLD * 2);
    for (const f of fields) { g.fillStyle = f.crop === CROPS.mustard ? '#9a9a3e' : f.crop === CROPS.ganna || f.crop === CROPS.orchard ? '#5f7a3c' : f.crop === CROPS.wheat ? '#8a8a4a' : '#6f8446'; g.fillRect(f.x0, f.z0, f.x1 - f.x0, f.z1 - f.z0); }
    g.fillStyle = '#a58a5c'; g.fillRect(-80, -70, 160, 140); g.fillRect(12, 156, 44, 44); for (const a of SETTLEMENTS) g.fillRect(a.x0 + 2, a.z0 + 2, a.x1 - a.x0 - 4, a.z1 - a.z0 - 4);
    g.fillStyle = '#3f7a8c'; g.fillRect(CANAL.x - CANAL.w / 2, -WORLD / 2, CANAL.w, WORLD);
    g.lineCap = g.lineJoin = 'round';
    for (const r of roads) { g.strokeStyle = r.kind === 'asphalt' ? '#55534e' : r.kind === 'brick' ? '#9c5440' : '#c5a878'; g.lineWidth = r.w; g.beginPath(); r.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); }
    g.fillStyle = '#e8dcc4'; for (const h of houses) g.fillRect(h.x - 4.5, h.z - 4, 9, 8);
    g.fillStyle = '#d98f3c'; g.fillRect(PLACES.haveli.x - 6, PLACES.haveli.z - 8, 12, 16);
    g.fillStyle = '#fff'; g.fillRect(PLACES.gurdwara.x - 8, PLACES.gurdwara.z - 7, 16, 14); g.fillStyle = '#f2b705'; g.beginPath(); g.arc(PLACES.gurdwara.x, PLACES.gurdwara.z, 4, 0, 7); g.fill();
    g.fillStyle = '#3f7a8c'; g.beginPath(); g.ellipse(POND.x, POND.z, POND.rx, POND.rz, 0, 0, 7); g.fill(); g.fillRect(PLACES.tubewell.x - 2, PLACES.tubewell.z - 2, 4, 4); g.fillStyle = '#fff'; g.fillRect(PLACES.sarovar.x - 4.6, PLACES.sarovar.z - 6.6, 9.2, 13.2); g.fillStyle = '#3f7a8c'; g.fillRect(PLACES.sarovar.x - 2.5, PLACES.sarovar.z - 4.5, 5, 9);
    g.fillStyle = '#7b4d26'; g.fillRect(FIELD.x, FIELD.z, FIELD.w, FIELD.h); g.strokeStyle = '#f2b705'; g.lineWidth = 1; g.strokeRect(FIELD.x, FIELD.z, FIELD.w, FIELD.h);
    this._map = c;
  },
  /** Mappa intera: clic o elenco scelgono la meta; `pick(meta|null)` restituisce il percorso. */
  async fullMap({ x, z, heading, target, back, mine, places, path, pick }) {
    const d = $('bigmap'), el = (k, text) => { const e = document.createElement(k); if (text) e.textContent = text; return e; }; this.talking = true; d.hidden = false; document.exitPointerLock?.();
    const c = el('canvas'), S = c.width = c.height = 1280, k = S / WORLD, g = c.getContext('2d'), px = v => (v + WORLD / 2) * k, info = el('p'), side = el('aside'), ul = el('ul'); let route = path, goal = null; info.setAttribute('role', 'status'); c.setAttribute('aria-label', tr(['Map', 'ਨਕਸ਼ਾ']));
    const dot = (p, col, r = 9) => { g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(px(p.x), px(p.z), r, 0, 7); g.fill(); g.stroke(); };
    const draw = () => {
      g.drawImage(this._map, 0, 0, S, S); if (route) { g.save(); g.scale(k, k); g.translate(WORLD / 2, WORLD / 2); this.trail(g, route.pts, 4); g.restore(); }
      g.font = '600 19px "Avenir Next","Segoe UI","Gurmukhi MN",sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
      for (const p of places) { dot(p, p.open ? '#fbf3e2' : '#8c8371', 6); g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = '#fff'; g.strokeText(p.name, px(p.x), px(p.z) - 12); g.fillText(p.name, px(p.x), px(p.z) - 12); }
      if (goal) dot(goal, '#38b6ff'); if (mine) this.car(g, px(mine.x), px(mine.z), 2); if (back) dot(back, '#38b6ff', 11); if (target) dot(target, '#f2b705', 12);
      g.save(); g.translate(px(x), px(z)); g.scale(1.9, 1.9); this.arrow(g, heading); g.restore();
      info.textContent = route ? `${tr(['Follow the blue line', 'ਨੀਲੀ ਲਕੀਰ ਨਾਲ ਤੁਰੋ'])}: ${Math.round(route.length)} m` : tr(['Click the map or choose a place.', 'ਨਕਸ਼ੇ ’ਤੇ ਕਲਿੱਕ ਕਰੋ ਜਾਂ ਥਾਂ ਚੁਣੋ।']);
    };
    const go = p => { goal = p; route = pick(p); draw(); }, item = (text, f) => { const li = el('li'), b = el('button', text); b.onclick = f; li.append(b); ul.append(li); return b; };
    if (target) item('★ ' + tr(['Mission', 'ਮਿਸ਼ਨ']), () => go({ x: target.x, z: target.z, mission: true })); if (back) item('◆ ' + tr(back.name), () => go({ x: back.x, z: back.z })); if (mine) item('■ ' + tr(mine.name), () => go({ x: mine.x, z: mine.z })); for (const p of places) item(p.name, () => go(p)); item(tr(['Clear the route', 'ਰਾਹ ਮਿਟਾਓ']), () => go(null));
    c.onclick = e => { const r = c.getBoundingClientRect(), f = v => (v - 0.5) * WORLD; go({ x: f((e.clientX - r.left - 2) / (r.width - 4)), z: f((e.clientY - r.top - 2) / (r.height - 4)) }); };
    const close = el('button', tr(['Close (M)', 'ਬੰਦ ਕਰੋ (M)'])); side.append(el('h2', tr(['Map', 'ਨਕਸ਼ਾ'])), info, ul, close); d.replaceChildren(c, side); draw(); ul.querySelector('button').focus();
    await new Promise(r => { const key = e => { if (['KeyM', 'Escape'].includes(e.code) && !e.repeat) { e.preventDefault(); end(); } }, end = () => { removeEventListener('keydown', key); r(); }; addEventListener('keydown', key); close.onclick = end; });
    d.hidden = true; await wait(60); this.talking = false;
  },
  trail(g, pts, w) { g.lineCap = g.lineJoin = 'round'; for (const [c, b] of [['#0b3a57', w + 2], ['#38b6ff', w]]) { g.strokeStyle = c; g.lineWidth = b; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); } },
  arrow(g, heading) { g.rotate(Math.PI - heading); g.lineWidth = 1; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.fill(); g.stroke(); },
  /** Mappa del campo mentre si lavora (stato da fieldmap.js): celle fatte, righe avanti e indietro, checkpoint, strada fatta, giocatore. */
  fieldMap(s, x, z, heading) {
    const c = $('fieldmap'); c.hidden = !s; if (!s) return;
    const g = c.getContext('2d'), k = 6, ox = 6, oy = 40, px = v => ox + (v - FIELD.x) * k, pz = v => oy + (v - FIELD.z) * k, ci = Farm.CH[s.ch];
    const NAME = { till: ['Tilling', 'ਵਾਹੀ'], sow: ['Sowing', 'ਬਿਜਾਈ'], khala: ['Watering', 'ਪਾਣੀ ਲਾਉਣਾ'], cut: ['Reaping', 'ਵਾਢੀ'] }, DONE = { till: '#8a5a2e', sow: '#7fa043', water: '#3f8fb0', cut: '#e0c070' }[s.ch];
    g.clearRect(0, 0, c.width, c.height); g.font = '600 15px "Avenir Next","Segoe UI","Gurmukhi MN",sans-serif'; g.fillStyle = '#fbf3e2'; g.textAlign = 'left';
    g.fillText(tr(NAME[s.job]), 8, 18); g.textAlign = 'right'; g.fillStyle = '#f2b705'; g.fillText(`${Math.floor(s.pct * 100)}%`, c.width - 8, 18);
    g.font = '12px "Avenir Next","Segoe UI","Gurmukhi MN",sans-serif'; g.fillStyle = 'rgba(251,243,226,.8)'; g.textAlign = 'left';
    if (s.hints?.length) { g.fillStyle = HINT_COLOR.dig; g.fillText(tr(['● Dig (E)', '● ਵੱਢੋ (E)']), 8, 33); g.fillStyle = HINT_COLOR.raise; g.fillText(tr(['● Raise (R)', '● ਵੱਟ ਪਾਓ (R)']), 92, 33); } else
    g.fillText(s.next ? `${tr(['Next row', 'ਅਗਲੀ ਕਤਾਰ'])} ${s.next.lane + 1}/${s.lanes.length} ${s.next.east ? '→' : '←'}` : tr(['Field done', 'ਖੇਤ ਪੂਰਾ']), 8, 33);
    for (let j = 0; j < FIELD.h; j++) for (let i = 0; i < FIELD.w; i++) { g.fillStyle = s.cells[(j * FIELD.w + i) * 4 + ci] ? DONE : 'rgba(251,243,226,.13)'; g.fillRect(ox + i * k, oy + j * k, k - 0.6, k - 0.6); }
    s.lanes.forEach((v, l) => {   // checkpoint di ogni riga all'inizio del suo verso: spunta se fatta, oro se è la prossima
      const cx = l % 2 ? px(FIELD.x + FIELD.w) - 3 : px(FIELD.x) + 3, cy = pz(FIELD.z + (l + 0.5) * LANE), now = s.next?.lane === l;
      if (v < LANE_DONE) { g.strokeStyle = now ? 'rgba(242,183,5,.7)' : 'rgba(251,243,226,.22)'; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(px(FIELD.x) + 6, cy); g.lineTo(px(FIELD.x + FIELD.w) - 6, cy); g.stroke(); g.setLineDash([]); }
      g.fillStyle = v >= LANE_DONE ? '#4caf50' : now ? '#f2b705' : 'rgba(24,17,10,.8)'; g.strokeStyle = '#000'; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill(); g.stroke();
      if (v >= LANE_DONE) { g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 2, cy); g.lineTo(cx - 0.5, cy + 1.6); g.lineTo(cx + 2.2, cy - 1.8); g.stroke(); }
    });
    for (const h of s.hints ?? []) { g.fillStyle = HINT_COLOR[h.kind]; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.arc(px(h.x), pz(h.z), 4, 0, 7); g.fill(); g.stroke(); }   // punti delle battan: oro scava, azzurro alza
    g.save(); g.beginPath(); g.rect(ox, oy, FIELD.w * k, FIELD.h * k); g.clip();
    if (s.trail.length > 1) { g.strokeStyle = 'rgba(56,182,255,.75)'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath(); s.trail.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](px(a), pz(b))); g.stroke(); }
    if (s.next && !s.hints?.length) { g.strokeStyle = '#f2b705'; g.setLineDash([2, 3]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(px(x), pz(z)); g.lineTo(px(s.next.x), pz(s.next.z)); g.stroke(); g.setLineDash([]); g.fillStyle = '#f2b705'; g.strokeStyle = '#000'; g.beginPath(); g.arc(px(s.next.x), pz(s.next.z), 4.5, 0, 7); g.fill(); g.stroke(); }
    g.translate(px(x), pz(z)); g.scale(0.9, 0.9); this.arrow(g, heading); g.restore();
  },
  /** Your last vehicle: a green rounded square with a white wheel line. */
  car(g, x, y, k = 1) { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = '#3fae5a'; g.strokeStyle = '#000'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(-5, -4, 10, 8, 2.5); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-3, 1, 6, 1.4); g.restore(); },
  map(x, z, heading, target, path, back, mine) {
    const g = $('map').getContext('2d'), k = 1.05; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 190, 190); g.setTransform(k, 0, 0, k, 95 - x * k, 95 - z * k);
    g.drawImage(this._map, -WORLD / 2, -WORLD / 2, WORLD, WORLD); if (path) this.trail(g, path.pts, 3.4); g.setTransform(1, 0, 0, 1, 95, 95);
    if (target) { let dx = (target.x - x) * k, dz = (target.z - z) * k; const d = Math.hypot(dx, dz); if (d > 82) { dx *= 82 / d; dz *= 82 / d; } g.fillStyle = '#f2b705'; g.strokeStyle = '#000'; g.beginPath(); g.arc(dx, dz, 5.5, 0, 7); g.fill(); g.stroke(); }
    if (back) { let dx = (back.x - x) * k, dz = (back.z - z) * k; const d = Math.hypot(dx, dz); if (d > 82) { dx *= 82 / d; dz *= 82 / d; } g.fillStyle = '#38b6ff'; g.strokeStyle = '#000'; g.save(); g.translate(dx, dz); g.rotate(Math.PI / 4); g.fillRect(-4.5, -4.5, 9, 9); g.strokeRect(-4.5, -4.5, 9, 9); g.restore(); }   // dove riportare il mezzo in prestito
    if (mine) { let dx = (mine.x - x) * k, dz = (mine.z - z) * k; const d = Math.hypot(dx, dz); if (d > 82) { dx *= 82 / d; dz *= 82 / d; } this.car(g, dx, dz); }
    this.arrow(g, heading);
  },
};
