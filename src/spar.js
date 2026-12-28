import { Actor } from './actors.js';
import { cast } from './people.js';
import { movers, collide } from './physics.js';
import { spots } from './layout.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';

/** Sfida amichevole nell'akhara: chi perde si accovaccia (la dastar non tocca mai terra) e ci si saluta. */
export class Spar {
  constructor(scene, g) {
    const s = spots.find(q => q.id === 'akhara'); this.g = g; this.home = { x: s.x, z: s.z - 1.6 }; this.a = new Actor(cast('munda'), scene); this.a.pos.set(this.home.x, 0.12, this.home.z);
    this.ref = { person: this, spar: this }; this.body = { ...this.home, r: 0.3, h: 1.7, ref: this.ref }; movers.add(this.body); this.on = false; this.busy = 0;
  }
  get pos() { return this.a.pos; }
  set scold(_) { /* qui i colpi valgono */ }
  start() { this.on = true; this.hp = this.me = 6; this.next = 1.4; this.show(); ui.toast(t(['Click to strike, hold Q to block. Friendly rules: Sat Sri Akal at the end.', 'ਕਲਿੱਕ ਨਾਲ ਵਾਰ, Q ਨਾਲ ਬਚਾਅ। ਅਖੀਰ ਵਿੱਚ ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ।']), 5000); audio.playSong(-1); for (let i = 0; i < 6; i++) audio.dhol(i * 0.2, i % 2 === 0); }
  show() { ui.spar(this.on ? [this.me / 6, this.hp / 6] : null); }
  /** Il giocatore colpisce. */
  hurt() { audio.hit(240, 0.9, 0.45, 0.12); if (!this.on || this.busy > 0.25) return; this.hp--; this.a.play('hit', 0.06); this.busy = 0.43; this.next = Math.max(this.next, 0.7); this.show(); if (this.hp <= 0) this.end(true); }
  async end(won) {
    this.on = false; this.show(); const p = this.g.player, down = won ? this.a : p; this.over = true; this.g.hold(5.2, won ? 'namaste' : 'squat'); down.play('squat', 0.18); audio.hit(110, 0.6, 0.6, 0.4, 0, 'lowpass');
    const w = ms => new Promise(r => setTimeout(r, ms)); await w(2500); down.play('squat_up', 0.15); await w(1200); this.a.play('namaste'); if (!won) p.play('namaste');
    if (won) { const prize = this.g.save.sparred ? 200 : 1100; this.g.save.sparred = true; this.g.save.money += prize; this.g.refreshStats(); this.g.persist(); ui.toast(t([`“Shabaash, Bhangal!” You win the round. +₹${prize}`, `“ਸ਼ਾਬਾਸ਼ ਭੰਗਲਾ!” ਤੂੰ ਜਿੱਤ ਗਿਆ। +₹${prize}`]), 4500); } else ui.toast(t(['“Drink more milk and come back, brother!”', '“ਹੋਰ ਦੁੱਧ ਪੀ ਕੇ ਆਈਂ, ਵੀਰੇ!”']), 4500);
    await w(1200); this.over = false;
  }
  update(dt, blocking) {
    const a = this.a, p = this.g.player, d = Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z); if (d > 90) return; this.body.x = a.pos.x; this.body.z = a.pos.z; this.busy = Math.max(0, this.busy - dt);
    if (this.on && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) > 9) { this.on = false; this.show(); ui.toast(t(['You left the akhara. The bout is off.', 'ਤੂੰ ਅਖਾੜਾ ਛੱਡ ਗਿਆ।'])); }
    if (this.on) {
      a.face(p.pos.x, p.pos.z, Math.min(1, dt * 7)); this.next -= dt;
      if (this.blow > 0 && (this.blow -= dt) <= 0 && d < 1.35) { if (blocking) audio.hit(420, 1.2, 0.3, 0.07); else { this.me--; this.g.hold(0.4, 'hit'); audio.hit(210, 0.9, 0.5, 0.12); this.show(); if (this.me <= 0) this.end(false); } }
      if (!this.on) return;
      if (this.busy <= 0) { if (d > 1.05) { const r = a.root.rotation.y; a.pos.x += Math.sin(r) * 1.35 * dt; a.pos.z += Math.cos(r) * 1.35 * dt; collide(a.pos, 0.28, 0.12, this.ref); a.play('walk'); } else if (this.next <= 0) { const k = ['punch_l', 'punch_r', 'kick'][Math.floor(Math.random() * 3)]; a.play(k, 0.08); this.busy = 0.9; this.blow = 0.38; this.next = 1.3 + Math.random() * 1.1; audio.swish(); } else a.play('block'); }
    } else if (!this.over) { if (d < 4) a.face(p.pos.x, p.pos.z, Math.min(1, dt * 3)); a.play(d < 4 ? 'talk' : 'idle'); }
    a.updateAt(dt, d);
  }
}
