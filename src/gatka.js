import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Actor, HOLD, setDastar } from './actors.js';
import { cast } from './people.js';
import { movers } from './physics.js';
import { floorAt } from './village.js';
import { spots } from './layout.js';
import { line } from './quests.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';
import { judge, score, lesson, verdict, greeting, LEVELS } from './beats.js';

/*  La chhauni dei Nihang e la gatka: arte e sport, con il soti di legno. Nessuno si fa male, nessuna lama. */
const BANA = { navy: '#1c2f6e', sky: '#2c5fb0', kesri: '#e07a12', white: '#e9e6dc' };
/* [x, z, angolo, posa, bana, dumalla, nome]: i due in 'pair' si allenano fra loro. */
const SINGHS = [[-3.5, -3.6, 0, 'pair', 'navy', 'kesri', ['Bhai Ajaib Singh', 'ਭਾਈ ਅਜਾਇਬ ਸਿੰਘ']], [-3.5, -1.9, Math.PI, 'pair', 'sky', 'navy', ['Bhai Karam Singh', 'ਭਾਈ ਕਰਮ ਸਿੰਘ']], [3.6, -4.4, -0.5, 'talk', 'navy', 'navy', ['Bhai Mehar Singh', 'ਭਾਈ ਮੇਹਰ ਸਿੰਘ']], [4.7, -3.2, -2, 'talk_b', 'kesri', 'navy', ['Bhai Sajjan Singh', 'ਭਾਈ ਸੱਜਣ ਸਿੰਘ']], [4.9, 2.6, -1.9, 'sit_ground', 'white', 'sky', ['Baba Niranjan Singh', 'ਬਾਬਾ ਨਿਰੰਜਨ ਸਿੰਘ']], [3.8, 4, -2.4, 'sit_ground', 'navy', 'kesri', ['Bhai Gurmukh Singh', 'ਭਾਈ ਗੁਰਮੁਖ ਸਿੰਘ']], [-3.8, 4.6, 2.4, 'idle_b', 'sky', 'kesri', ['Bhai Inder Singh', 'ਭਾਈ ਇੰਦਰ ਸਿੰਘ']]];
export const SINGH_SPOTS = SINGHS;
/** The ustad's lesson spot and the pentra rings' shift, in metres from the centre: clear of the courtyard neem (-0.5, 1.9) and of the Singhs. */
export const AT = [1.6, -1.2], STEP_X = 1.6;
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), LEN = 1.35;
const wrap = new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.9 });
/** Stick and cloth grip in one mesh (vertex colours): one draw per soti instead of two, eight Singhs carry one. */
const tint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); return geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
const SOTI = mergeGeometries([tint(new THREE.CylinderGeometry(0.013, 0.015, LEN, 8).translate(0, LEN / 2, 0), 0x9a6a35), tint(new THREE.CylinderGeometry(0.0165, 0.017, 0.2, 8).translate(0, 0.14, 0), 0x8f1d1d)]), sotiMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
function soti(scene) { const o = new THREE.Mesh(SOTI, sotiMat); o.castShadow = true; scene.add(o); return o; }
/** Centro del pugno nel mondo. */
function palm(actor, s, out) { const h = (actor.fists ??= { l: actor.bone(/^hand_l$/), r: actor.bone(/^hand_r$/) })[s]; h.updateWorldMatrix(true, false); h.getWorldQuaternion(Q); return h.getWorldPosition(out).addScaledVector(D.set(...HOLD[s][0]).applyQuaternion(Q), 0.083 * actor.scale).addScaledVector(D.set(...HOLD[s][1]).applyQuaternion(Q), 0.028 * actor.scale); }
/** A due mani quando colpisce o para, altrimenti appoggiato a terra come un bastone da passeggio. */
function carry(actor, o) {
  palm(actor, 'r', A);
  if (actor.current === 'stick_swing') { N.subVectors(A, palm(actor, 'l', B)).normalize(); o.position.copy(B).addScaledVector(N, -0.13); }
  else { N.copy(UP); o.position.set(A.x, actor.pos.y, A.z); }
  o.quaternion.setFromUnitVectors(UP, N);
}

/** Fendente a due mani (k = velocità) oppure guardia: la posa iniziale del fendente, ferma col soti davanti al petto. */
function pose(actor, k, fade = 0.12) { actor.play('stick_swing', fade); const a = actor.actions.stick_swing; if (k || a.timeScale) { a.time = 0; a.paused = false; } a.timeScale = k; }
/** Talwar da dimostrazione: lama curva senza filo, elsa dorata. */
function talwar(scene) {
  const o = new THREE.Group(), s = new THREE.Shape(), P = (y, w) => 0.11 * (y / 0.76) ** 2 + w, N = 14; s.moveTo(P(0, 0.018), 0); for (let i = 1; i <= N; i++) s.lineTo(P(0.76 * i / N, i === N ? 0 : 0.018), 0.76 * i / N); for (let i = N - 1; i >= 0; i--) s.lineTo(P(0.76 * i / N, -0.018 * (1 - i / N * 0.4)), 0.76 * i / N);
  const steel = new THREE.MeshStandardMaterial({ color: 0xd5dade, metalness: 0.95, roughness: 0.22 }), gold = new THREE.MeshStandardMaterial({ color: 0xc79a3a, metalness: 0.9, roughness: 0.35 });
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 }).translate(0, 0.19, -0.0015), steel), h = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10).translate(0, 0.12, 0), wrap);
  o.add(b, h, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.022).translate(0, 0.187, 0), gold), new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.01, 18).translate(0, 0.052, 0), gold), new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8).translate(0, 0.04, 0), gold)); o.traverse(m => { m.castShadow = true; }); scene.add(o); return o;
}
/** Asse della mano destra, verso il pollice: da lì esce la lama. */
function axis(actor, out) { palm(actor, 'r', A); return out.set(...HOLD.r[0]).applyQuaternion(Q).cross(D.set(...HOLD.r[1]).applyQuaternion(Q)).normalize(); }
/** Quello che il giocatore porta con sé: a riposo il bastone poggia a terra e la spada guarda in basso. */
function wield(p, o, sword) {
  if (p.current === 'stick_swing') return carry(p, o);
  if (/^gatka_/.test(p.current)) { axis(p, N); o.position.copy(A).addScaledVector(N, sword ? -0.12 : -0.2); }
  else if (!sword && p.v < 0.4) return carry(p, o);
  else { const a = p.root.rotation.y, f = sword ? 0.85 : 0.95, y = sword ? -0.52 : 0.22; palm(p, 'r', A); N.set(Math.sin(a) * f - Math.cos(a) * 0.12, y, Math.cos(a) * f + Math.sin(a) * 0.12).normalize(); o.position.copy(A).addScaledVector(N, sword ? -0.12 : -0.58); }
  o.quaternion.setFromUnitVectors(UP, N); if (sword) o.rotateY(-Math.PI / 2 + p.root.rotation.y);
}
const swing = (n, k = 1) => pose(n, k), guard = n => pose(n, 0, 0.2);
/** Phari: scudo tondo di cuoio con borchia d'ottone, sul braccio sinistro. */
const leather = new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.8 }), brass = new THREE.MeshStandardMaterial({ color: 0xc79a3a, metalness: 0.9, roughness: 0.35 });
function phari(scene) { const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20).rotateX(Math.PI / 2), leather), new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6).scale(1, 1, 0.5).translate(0, 0, 0.015), brass)); o.traverse(m => { m.castShadow = true; }); o.visible = false; scene.add(o); return o; }
function shield(actor, o) { palm(actor, 'l', A); const a = actor.root.rotation.y; o.position.copy(A).add(D.set(Math.sin(a) * 0.08, 0.05, Math.cos(a) * 0.08)); o.rotation.set(0, a, 0); }
/** Chakar: anello d'acciaio che gira sopra la mano. */
function chakar(scene) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.011, 6, 36).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd5dade, metalness: 0.95, roughness: 0.22 })); o.castShadow = true; o.visible = false; scene.add(o); return o; }
const say = l => line('ustad', ...l);

export class Gatka {
  constructor(scene, g) {
    this.g = g; this.c = spots.find(s => s.id === 'chhauni'); this.on = false; this.later = []; this.rec = 0; this.spin = 0;
    this.list = SINGHS.map(([x, z, a, anim, bana, dumalla, name], i) => Object.assign(this.singh(scene, x, z, a, anim, bana, dumalla), { who: { type: 'nihang', name, temper: ['calm', 'cheerful', 'calm', 'joker'][i % 4] } }));
    this.ustad = this.singh(scene, AT[0], AT[1], 0, 'idle', 'navy', 'navy'); this.mine = soti(scene); this.mine.visible = false; this.sword = talwar(scene); this.sword.visible = false; this.out = null; this.combo = 0;
    this.phari = phari(scene); this.ustad.phari = phari(scene); this.list[0].phari = phari(scene); this.chakar = chakar(scene);
    const ring = c => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false })); m.visible = false; scene.add(m); return m; };
    this.ring = ring(0xffc040); this.goal = ring(0xffffff);
  }
  /** bare: senza soti né corpo solido (chi va a cavallo o guarda la festa). */
  singh(scene, x, z, a, anim, bana, dumalla, bare = false) {
    const n = new Actor(cast('sevadar'), scene), X = this.c.x + x, Z = this.c.z + z, own = new Map();
    n.body.traverse(o => { if (!o.isMesh) return; if (/^dastar_/.test(o.material.name)) { o.visible = false; o.userData.off = true; } else if (/^(tex_cotton|lod_)/.test(o.material.name)) { o.material = own.get(o.material) ?? own.set(o.material, o.material.clone()).get(o.material); o.material.color.set(BANA[bana]); } });
    setDastar(n, 'dastar_dumalla', BANA[dumalla]); n.root.traverse(o => { if (o.isMesh && /^(eyes|hair|hair_dahri|jutti_leather|steel)$/.test(o.material.name)) o.userData.noShadow = true; }); n.lodAt = 8; n.shadowAt = 14;   // eight Singhs at ~10 draws each in full detail: the light version from 8 m, shadows only near
    n.pos.set(X, floorAt(X, Z), Z); n.root.rotation.y = n.home = a; n.anim = anim; n.play(anim === 'pair' ? 'idle' : anim, 0); if (!bare && !/^sit/.test(anim)) n.stick = soti(scene);
    n.root.visible = false; if (n.stick) n.stick.visible = false;   // update() li mostra da vicino (gira solo in partita: sul titolo restavano accesi a 190 m)
    n.body2 = { x: X, z: Z, r: 0.3, h: 1.75, ref: { person: n } }; if (!bare) movers.add(n.body2); return n;
  }
  at() { return this.ustad.pos; }
  /** Livelli superati. I vecchi salvataggi (gatka = 1, senza ripetizioni) avevano già fatto pentra, soti e jauhar: livello 3. */
  level() { const s = this.g.save; if (s.gatka && !s.gatkaReps) { s.gatka = 3; s.gatkaReps = {}; } return s.gatka | 0; }
  /** Dopo le lezioni: niente → soti → talwar (dal livello 6) → niente. */
  draw() {
    const lv = this.level(); if (!lv) return ui.toast(t(['Learn gatka from the Nihang ustad first.', 'ਪਹਿਲਾਂ ਨਿਹੰਗ ਉਸਤਾਦ ਤੋਂ ਗਤਕਾ ਸਿੱਖ।'])); this.out = this.out === 'soti' && lv >= 6 ? 'talwar' : this.out ? null : 'soti'; audio.swish();
    ui.toast(t(this.out === 'soti' ? ['Soti in hand. Click: strike, hold Q: guard.', 'ਹੱਥ ’ਚ ਸੋਟੀ। ਕਲਿੱਕ: ਵਾਰ, Q: ਰੋਕ।'] : this.out ? ['Talwar in hand. Click: cut, hold Q: guard.', 'ਹੱਥ ’ਚ ਤਲਵਾਰ। ਕਲਿੱਕ: ਵਾਰ, Q: ਰੋਕ।'] : ['Put away.', 'ਸਾਂਭ ਲਿਆ।']));
  }
  /** Un colpo della sequenza; ritorna quanti secondi mancano all'impatto. */
  cut(p) { const list = this.out === 'soti' ? ['gatka_a', 'gatka_b', 'stick_swing'] : ['gatka_a', 'gatka_b'], n = list[this.combo++ % list.length]; p.play('idle', 0.05); p.play(n, 0.1); p.speed(1.35); audio.swish(); return 0.4; }
  guard(p) { p.play('gatka_a', 0.15); const a = p.actions.gatka_a; a.time = 0; a.timeScale = 0; }
  /** Cosa succede dove arriva il colpo: le cose si rompono, persone e animali no. */
  land(o, fx, fz) { if (!o) return; if (o.person || o.spar || o.animal) return ui.toast(t(['“Gatka is never used against anyone.”', '“ਗਤਕਾ ਕਿਸੇ ’ਤੇ ਨਹੀਂ ਵਰਤੀਦਾ।”'])); if (o.thing) o.hit(fx, fz, 34); else audio.hit(this.out === 'soti' ? 620 : 2600, 5, 0.4, 0.09); }
  hold(p, show) { this.sword.visible = show && this.out === 'talwar' || this.on && this.kit === 'talwar'; if (!this.on) this.mine.visible = show && this.out === 'soti'; if (this.sword.visible) wield(p, this.sword, true); else if (this.mine.visible && !this.on) wield(p, this.mine, false); }
  after(s, f) { this.later.push([s, f]); }
  /** Legno su legno, o legno sul cuoio della phari: mai su un corpo. */
  clack(s = 0, leather = false) { this.after(s, () => { if (leather) { audio.hit(420, 3, 0.6, 0.1); audio.hit(1900, 6, 0.25, 0.04); } else { audio.hit(1500, 5, 0.55, 0.06); audio.hit(620, 3, 0.4, 0.09); } }); }
  title(head, text) { ui.quest(t(['Learn gatka', 'ਗਤਕਾ ਸਿੱਖ']), head, t(text)); }
  phase(q) { this.q = q; this.n = 0; this.good = 0; this.mineT = this.hisT = 0; q.set = false; this.time = q.first ?? 1.8; return new Promise(r => { this.done = r; }); }
  /** Chi tiene la lezione ora: la soti e la phari di chi sta davanti al giocatore. */
  gear(kit, partner) {
    this.kit = kit; const u = partner === 'singh' ? this.list[0] : partner ? this.ustad : null; this.partner = u;
    this.mine.visible = kit === 'soti' || kit === 'phari'; this.phari.visible = kit === 'phari'; this.chakar.visible = kit === 'chakar';
    for (const n of [this.ustad, this.list[0]]) n.phari.visible = n === u && kit === 'phari';
  }
  /** show = jauhar davanti alla sangat (Hola Mohalla): l'ultimo livello superato, senza salire. Ritorna il voto o null. */
  async start(show = false) {
    const g = this.g, s = g.save, lv = this.level(), u = this.ustad, reps = s.gatkaReps ??= {};
    if (!show && this.busy?.()) return void ui.toast(t(['The Singhs are in prayer. Wait until it ends.', 'ਸਿੰਘ ਪਾਠ ਕਰ ਰਹੇ ਨੇ। ਮੁੱਕਣ ਤੱਕ ਉਡੀਕ ਕਰ।']));
    { const X = this.c.x + AT[0], Z = this.c.z + AT[1], P = g.player.pos; u.pos.set(X, floorAt(X, Z), Z); u.rest = null; u.placed = null; u.moving = false; u.play('idle', 0.2); if (Math.hypot(P.x - X, P.z - Z) < 1.4) P.set(X, floorAt(X, Z + 1.6), Z + 1.6); }   // the lesson is always taught standing at his spot, the player a step in front, never inside him
    const key = show ? 'show' : Math.min(lv, LEVELS.length), L = lesson(show ? Math.max(0, Math.min(lv, LEVELS.length) - 1) : lv, (reps[key] ?? 0) + (show ? 1 : 0)), fresh = !show && L.index === lv;
    this.on = true; this.out = null; this.gear(L.kit, null); g.player.face(u.pos.x, u.pos.z); u.play('namaste'); g.hold(1.6, 'namaste'); let sc = null;
    const spar = this.list[0], mate = this.list[1], back = L.partner === 'singh' && [spar.pos.clone(), spar.root.rotation.y, spar.anim, mate.anim];
    try {
      await ui.say(show ? [say(['Sangat ji, vekho! Pind da baccha gatka khedega.', 'Sangat ji, look! A child of the pind will play gatka.', 'ਸੰਗਤ ਜੀ, ਵੇਖੋ! ਪਿੰਡ ਦਾ ਬੱਚਾ ਗਤਕਾ ਖੇਡੇਗਾ।'])] : [say(greeting(lv)), say(L.master ? ['Hun sab kujh aaunda. Aj main chunanga: ' + L.name[0] + ', par tez.', 'You know it all now. Today I choose: ' + L.name[0].toLowerCase() + ', but faster.', 'ਹੁਣ ਸਭ ਕੁਝ ਆਉਂਦਾ। ਅੱਜ ਮੈਂ ਚੁਣਾਂਗਾ: ' + L.name[1] + ', ਪਰ ਤੇਜ਼।'] : fresh ? L.intro : ['Aj fer ' + L.name[0] + ', par hor tarah.', 'Again ' + L.name[0].toLowerCase() + ' today, but another way.', 'ਅੱਜ ਫਿਰ ' + L.name[1] + ', ਪਰ ਹੋਰ ਤਰ੍ਹਾਂ।'])]);
      if (back) { const X = this.c.x + AT[0] + 1.8, Z = this.c.z + AT[1]; spar.anim = 'bout'; mate.anim = 'idle'; mate.play('idle'); spar.pos.set(X, floorAt(X, Z), Z); spar.root.rotation.y = 0; }
      let good = 0, of = 0, level = `${t(['Level', 'ਪੱਧਰ'])} ${L.level}: `;
      for (const q of L.phases) {
        if (q.steps) this.title(level + t(L.name), ['Pentra: step onto each ring on the ground.', 'ਪੈਂਤਰਾ: ਜ਼ਮੀਨ ’ਤੇ ਬਣੇ ਹਰ ਘੇਰੇ ’ਤੇ ਪੈਰ ਰੱਖ।']); else { this.title(level + t(L.name), L.text); this.gear(q.kit, q.partner); }
        if (!await this.phase(q)) return null;
        if (q.beats) { good += this.good; of += q.beats.length; }
      }
      sc = score(good, of); reps[key] = (reps[key] ?? 0) + 1; u.play('namaste'); g.hold(2, 'namaste');
      if (L.partner === 'singh') await ui.say([line('ustad', `Chhohaan: tuhadiyan ${this.mineT}, Singh diyan ${this.hisT}.`, `Touches: yours ${this.mineT}, the Singh’s ${this.hisT}.`, `ਛੋਹਾਂ: ਤੁਹਾਡੀਆਂ ${this.mineT}, ਸਿੰਘ ਦੀਆਂ ${this.hisT}।`)]);
      await ui.say([say(verdict(L.level, sc, fresh)), ...(fresh && sc.pass && L.level === 2 ? [say(['Aah soti hun teri ae. Kamzor di raakhi layi, gusse layi kade nahi.', 'This soti is yours now. To protect the weak, never for anger.', 'ਆਹ ਸੋਟੀ ਹੁਣ ਤੇਰੀ ਏ। ਕਮਜ਼ੋਰ ਦੀ ਰਾਖੀ ਲਈ, ਗੁੱਸੇ ਲਈ ਕਦੇ ਨਹੀਂ।'])] : []), say(['Langar chhak ke jaayin.', 'Eat langar before you go.', 'ਲੰਗਰ ਛਕ ਕੇ ਜਾਈਂ।'])]);
      if (fresh && sc.pass) { s.gatka = L.level; g.trust(L.level >= 6 ? 3 : 2); ui.toast(t([`Gatka level ${L.level}: ${L.name[0]}.`, `ਗਤਕਾ ਪੱਧਰ ${L.level}: ${L.name[1]}।`]) + (L.level === 1 ? t([' Press G for the soti.', ' ਸੋਟੀ ਲਈ G ਦੱਬ।']) : L.level === 6 ? t([' Press G twice for the talwar.', ' ਤਲਵਾਰ ਲਈ ਦੋ ਵਾਰ G।']) : ''), 7000); }
      g.persist(); return sc;
    } finally {
      if (this.base && this.partner) this.partner.pos.copy(this.base); this.base = null; this.on = false; this.q = null; this.gear(null, null); this.mine.visible = this.ring.visible = this.goal.visible = false; ui.progress(null); g.restore();
      if (back) { spar.pos.copy(back[0]); spar.root.rotation.y = back[1]; spar.anim = back[2]; mate.anim = back[3]; }
    }
  }
  end(ok) { const d = this.done; this.q = null; this.ring.visible = this.goal.visible = false; d(ok); }
  update(dt, cam, pressed) {
    const p = this.g.player, d = Math.hypot(cam.x - this.c.x, cam.z - this.c.z), all = [...this.list, this.ustad]; for (const n of all) { n.root.visible = d < 130; if (n.stick) n.stick.visible = d < 35 && !/^(sit|eat)/.test(n.current); } if (d > 130) return;
    this.later = this.later.filter(l => (l[0] -= dt) > 0 || l[1]()); this.pair = (this.pair ?? 0) + dt;
    this.list.forEach((n, i) => {
      if (n.anim === 'pair') { const k = Math.floor(this.pair / 1.5) % 2 === i % 2, f = this.pair % 1.5; if (k && f < 1.1) { if (n.blow !== true) { n.blow = true; swing(n); } } else { n.blow = false; guard(n); } if (k && f >= 0.5 && f - dt < 0.5 && d < 40 && i % 2 === 0) this.clack(); }
      n.body2.x = n.pos.x; n.body2.z = n.pos.z; n.updateAt(dt, n.pos.distanceTo(cam), n.moving);
    });
    const u = this.ustad; u.face(p.pos.x, p.pos.z, u.rest ? 0 : this.on || Math.hypot(p.pos.x - u.pos.x, p.pos.z - u.pos.z) < 6 ? Math.min(1, dt * 5) : 0);
    const w = this.partner ?? u; this.rec = Math.max(0, this.rec - dt * 5); if (this.base && w) { w.pos.copy(this.base).addScaledVector(this.push, 0.12 * Math.sin(this.rec * Math.PI)); }
    if (this.q && !ui.talking) this.play(dt, p, w, pressed); else if (!this.q && !ui.talking && !/^namaste$/.test(u.current)) u.play(u.rest ?? 'idle');
    if (!this.on && u.current === 'namaste' && !ui.talking) this.after(1.5, () => { if (!this.on) u.play(u.rest ?? 'idle'); });
    u.updateAt(dt, u.pos.distanceTo(cam)); for (const n of all) { if (n.stick?.visible) carry(n, n.stick); if (n.phari?.visible) shield(n, n.phari); }
    if (this.on) { carry(p, this.mine); if (this.phari.visible) shield(p, this.phari); }
    if (this.chakar.visible) { palm(p, 'r', A); this.spin = Math.max(2, this.spin - dt * 6); this.chakar.position.copy(A).y += 0.25; this.chakar.rotation.y += this.spin * dt; }
  }
  play(dt, p, u, pressed) {
    if (Math.hypot(p.pos.x - this.c.x, p.pos.z - this.c.z) > 12) { ui.toast(t(['You left the lesson.', 'ਤੂੰ ਪਾਠ ਛੱਡ ਗਿਆ।'])); return this.end(false); }
    const q = this.q, y = floorAt(p.pos.x, p.pos.z) + 0.03, solo = !q.partner, kit = q.kit, leather = kit === 'phari';
    if (q.steps) {   // passi: si cammina davvero da un cerchio all'altro
      const [x, z] = q.steps[this.n], X = this.c.x + x + STEP_X, Z = this.c.z + z, k = 0.42 + Math.sin(performance.now() / 160) * 0.04; this.goal.visible = true; this.goal.position.set(X, floorAt(X, Z) + 0.03, Z); this.goal.scale.setScalar(k); ui.progress(this.n / q.steps.length);
      if (Math.hypot(p.pos.x - X, p.pos.z - Z) < 0.5) { audio.dhol(0, true); audio.dhol(0.14, false); if (++this.n >= q.steps.length) this.end(true); } return;
    }
    if (this.n === 0 && !q.set) {   // davanti al compagno; da soli un passo a lato dell'ustad, che guarda
      q.set = true; const a = u.root.rotation.y, far = solo ? 2.6 : 1.7; p.pos.x = u.pos.x + Math.sin(a) * far; p.pos.z = u.pos.z + Math.cos(a) * far;
      this.base = solo ? null : u.pos.clone(); this.push = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
    }
    if (!solo) p.face(u.pos.x, u.pos.z); this.time -= dt; const kind = q.beats[this.n];
    if (this.swing) this.swing = Math.max(0, this.swing - dt);
    else if (kit === 'talwar') { this.g.hold(0.12, 'gatka_a', 0.2); this.guard(p); } else if (kit === 'chakar') this.g.hold(0.12, 'idle', 0.2); else { this.g.hold(0.12, 'stick_swing', 0.2); guard(p); }
    this.goal.visible = this.ring.visible = true; this.goal.position.set(p.pos.x, y, p.pos.z); this.goal.scale.setScalar(0.5); this.ring.position.set(p.pos.x, y + 0.005, p.pos.z); this.ring.scale.setScalar(0.5 + Math.max(0, this.time) * 0.9); this.ring.material.color.set(kind === 'guard' ? 0x3c8cff : 0xffc040);
    ui.progress(this.n / q.beats.length); ui.prompt(kind === 'guard' ? 'Q' : 'E', t(kind === 'guard' ? (leather ? ['Phari', 'ਫਰੀ'] : ['Guard', 'ਰੋਕ']) : ['Strike', 'ਵਾਰ']));
    if (!solo) { if (kind === 'guard' && !this.struck && this.time < 0.5) { this.struck = true; swing(u); audio.swish(); } else if (kind !== 'guard' && this.time < q.gap - 0.7) guard(u); }
    const press = pressed.has('KeyQ') ? 'guard' : pressed.has('KeyE') || pressed.has('Hit') ? 'strike' : null, r = judge(kind, press, this.time); if (r === null) return;
    if (press) {
      const s = press === 'guard' ? 0.55 : 0.75; this.swing = s;
      if (kit === 'talwar') { if (press === 'guard') { this.g.hold(s, 'gatka_a', 0.1); this.guard(p); } else { this.g.hold(s, this.combo++ % 2 ? 'gatka_b' : 'gatka_a', 0.1); p.speed(1.35); } }
      else if (kit === 'chakar') { this.g.hold(s, 'wave', 0.1); p.speed(1.6); }
      else { this.g.hold(s, 'stick_swing', 0.1); if (press === 'guard') guard(p); else swing(p, 1.45); }
      if (press === 'strike') audio.swish();
    }
    if (r) {
      this.good++; if (kit === 'chakar') this.spin += 9;
      if (!solo) { this.clack(press === 'strike' ? 0.34 : 0.05, leather); if (press === 'strike') { this.after(0.34, () => { this.rec = 1; }); this.mineT++; } else { const a = p.root.rotation.y; p.pos.x -= Math.sin(a) * 0.06; p.pos.z -= Math.cos(a) * 0.06; } }
    } else { audio.hit(140, 0.6, 0.3, 0.15, 0, 'lowpass'); if (kind === 'guard' && !solo) this.hisT++; }
    if (q.spar && !solo) this.title(`${t(['Level', 'ਪੱਧਰ'])} 7: ${t(LEVELS[6].name)}`, [`Touches: you ${this.mineT}, the Singh ${this.hisT}.`, `ਛੋਹਾਂ: ਤੂੰ ${this.mineT}, ਸਿੰਘ ${this.hisT}।`]);
    audio.dhol(0, this.n % 2 === 0); this.struck = false; this.time = Math.max(0, this.time) + q.gap * (q.spar ? 0.8 + ((this.n * 7) % 5) / 10 : 1);
    if (++this.n >= q.beats.length) { this.q = null; const e = this.done, ok = this; this.after(0.9, () => { ok.ring.visible = ok.goal.visible = false; ok.swing = 0; if (ok.base && ok.partner) ok.partner.pos.copy(ok.base); ok.base = null; e(true); }); }
  }
}
