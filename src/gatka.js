import * as THREE from 'three';
import { Actor, HOLD, setDastar } from './actors.js';
import { cast } from './people.js';
import { movers } from './physics.js';
import { floorAt } from './village.js';
import { spots } from './layout.js';
import { line } from './quests.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';
import { judge, score, DRILL, DISPLAY, STEPS } from './beats.js';

/*  La chhauni dei Nihang e la gatka: arte e sport, con il soti di legno. Nessuno si fa male, nessuna lama. */
const BANA = { navy: '#1c2f6e', sky: '#2c5fb0', kesri: '#e07a12', white: '#e9e6dc' };
/* [x, z, angolo, posa, bana, dumalla]: i due in 'pair' si allenano fra loro. */
const SINGHS = [[-3.5, -3.6, 0, 'pair', 'navy', 'kesri'], [-3.5, -1.9, Math.PI, 'pair', 'sky', 'navy'], [3.6, -4.4, -0.5, 'talk', 'navy', 'navy'], [4.7, -3.2, -2, 'talk_b', 'kesri', 'navy'], [4.9, 2.6, -1.9, 'sit_ground', 'white', 'sky'], [3.8, 4, -2.4, 'sit_ground', 'navy', 'kesri'], [-3.8, 4.6, 2.4, 'idle_b', 'sky', 'kesri']];
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), LEN = 1.35;
const wood = new THREE.MeshStandardMaterial({ color: 0x9a6a35, roughness: 0.6 }), wrap = new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.9 });
function soti(scene) { const o = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, LEN, 8).translate(0, LEN / 2, 0), wood), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.017, 0.2, 8).translate(0, 0.14, 0), wrap); a.castShadow = true; o.add(a, b); scene.add(o); return o; }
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

export class Gatka {
  constructor(scene, g) {
    this.g = g; this.c = spots.find(s => s.id === 'chhauni'); this.on = false; this.later = [];
    this.list = SINGHS.map(([x, z, a, anim, bana, dumalla]) => this.singh(scene, x, z, a, anim, bana, dumalla));
    this.ustad = this.singh(scene, 0, -1.2, 0, 'idle', 'navy', 'navy'); this.mine = soti(scene); this.mine.visible = false; this.sword = talwar(scene); this.sword.visible = false; this.out = null; this.combo = 0;
    const ring = c => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false })); m.visible = false; scene.add(m); return m; };
    this.ring = ring(0xffc040); this.goal = ring(0xffffff);
  }
  singh(scene, x, z, a, anim, bana, dumalla) {
    const n = new Actor(cast('sevadar'), scene), X = this.c.x + x, Z = this.c.z + z, own = new Map();
    n.body.traverse(o => { if (!o.isMesh) return; if (/^dastar_/.test(o.material.name)) { o.visible = false; o.userData.off = true; } else if (/^(tex_cotton|lod_)/.test(o.material.name)) { o.material = own.get(o.material) ?? own.set(o.material, o.material.clone()).get(o.material); o.material.color.set(BANA[bana]); } });
    setDastar(n, 'dastar_dumalla', BANA[dumalla]);
    n.pos.set(X, floorAt(X, Z), Z); n.root.rotation.y = n.home = a; n.anim = anim; n.play(anim === 'pair' ? 'idle' : anim, 0); if (!/^sit/.test(anim)) n.stick = soti(scene);
    n.root.visible = false; if (n.stick) n.stick.visible = false;   // update() li mostra da vicino (gira solo in partita: sul titolo restavano accesi a 190 m)
    movers.add({ x: X, z: Z, r: 0.3, h: 1.75, ref: { person: n } }); return n;
  }
  at() { return this.ustad.pos; }
  /** Dopo le lezioni: niente → soti → talwar → niente. */
  draw() {
    const g = this.g; if (!g.save.gatka) return ui.toast(t(['Learn gatka from the Nihang ustad first.', 'ਪਹਿਲਾਂ ਨਿਹੰਗ ਉਸਤਾਦ ਤੋਂ ਗਤਕਾ ਸਿੱਖ।'])); this.out = this.out === 'soti' ? 'talwar' : this.out ? null : 'soti'; audio.swish();
    ui.toast(t(this.out === 'soti' ? ['Soti in hand. Click: strike, hold Q: guard.', 'ਹੱਥ ’ਚ ਸੋਟੀ। ਕਲਿੱਕ: ਵਾਰ, Q: ਰੋਕ।'] : this.out ? ['Talwar in hand. Click: cut, hold Q: guard.', 'ਹੱਥ ’ਚ ਤਲਵਾਰ। ਕਲਿੱਕ: ਵਾਰ, Q: ਰੋਕ।'] : ['Put away.', 'ਸਾਂਭ ਲਿਆ।']));
  }
  /** Un colpo della sequenza; ritorna quanti secondi mancano all'impatto. */
  cut(p) { const list = this.out === 'soti' ? ['gatka_a', 'gatka_b', 'stick_swing'] : ['gatka_a', 'gatka_b'], n = list[this.combo++ % list.length]; p.play('idle', 0.05); p.play(n, 0.1); p.speed(1.35); audio.swish(); return 0.4; }
  guard(p) { p.play('gatka_a', 0.15); const a = p.actions.gatka_a; a.time = 0; a.timeScale = 0; }
  /** Cosa succede dove arriva il colpo: le cose si rompono, persone e animali no. */
  land(o, fx, fz) { if (!o) return; if (o.person || o.spar || o.animal) return ui.toast(t(['“Gatka is never used against anyone.”', '“ਗਤਕਾ ਕਿਸੇ ’ਤੇ ਨਹੀਂ ਵਰਤੀਦਾ।”'])); if (o.thing) o.hit(fx, fz, 34); else audio.hit(this.out === 'soti' ? 620 : 2600, 5, 0.4, 0.09); }
  hold(p, show) { this.sword.visible = show && this.out === 'talwar'; if (!this.on) this.mine.visible = show && this.out === 'soti'; if (this.sword.visible) wield(p, this.sword, true); else if (this.mine.visible && !this.on) wield(p, this.mine, false); }
  after(s, f) { this.later.push([s, f]); }
  clack(s = 0) { this.after(s, () => { audio.hit(1500, 5, 0.55, 0.06); audio.hit(620, 3, 0.4, 0.09); }); }
  title(k, text) { ui.quest(t(['Learn gatka', 'ਗਤਕਾ ਸਿੱਖ']), t(k), t(text)); }
  phase(q) { this.q = q; this.n = 0; this.good = 0; this.time = q.first ?? 1.8; return new Promise(r => { this.done = r; }); }
  async start() {
    const g = this.g, u = this.ustad, learned = g.save.gatka; this.on = true; this.out = null; this.mine.visible = true; g.player.face(u.pos.x, u.pos.z); u.play('namaste'); g.hold(1.6, 'namaste');
    try {
      if (!learned) {
        await ui.say([line('ustad', 'Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh! Gatka sikhna ae?', 'Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh! You want to learn gatka?', 'ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖ਼ਾਲਸਾ, ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ! ਗਤਕਾ ਸਿੱਖਣਾ ਏ?'), line('ustad', 'Pehlan pair, fer soti. Gatka gusse layi nahi, sehaj layi ae.', 'First the feet, then the stick. Gatka is not for anger, it is for calm.', 'ਪਹਿਲਾਂ ਪੈਰ, ਫਿਰ ਸੋਟੀ। ਗਤਕਾ ਗੁੱਸੇ ਲਈ ਨਹੀਂ, ਸਹਿਜ ਲਈ ਏ।')]);
        this.title(['Pentra: the footwork', 'ਪੈਂਤਰਾ'], ['Step onto each ring on the ground.', 'ਜ਼ਮੀਨ ’ਤੇ ਬਣੇ ਹਰ ਘੇਰੇ ’ਤੇ ਪੈਰ ਰੱਖ।']); if (!await this.phase({ steps: STEPS })) return;
        await ui.say([line('ustad', 'Shabaash! Pair zameen naal gallan karde ne.', 'Well done! Your feet are talking to the ground.', 'ਸ਼ਾਬਾਸ਼! ਪੈਰ ਜ਼ਮੀਨ ਨਾਲ ਗੱਲਾਂ ਕਰਦੇ ਨੇ।')]);
        this.title(['Soti: the wooden stick', 'ਸੋਟੀ'], ['When the gold ring meets the white one, click (or E) to strike the ustad’s stick.', 'ਜਦੋਂ ਸੁਨਹਿਰੀ ਘੇਰਾ ਚਿੱਟੇ ਨਾਲ ਮਿਲੇ, ਕਲਿੱਕ (ਜਾਂ E) ਨਾਲ ਸੋਟੀ ਮਾਰ।']); if (!await this.phase({ beats: DRILL, gap: 1.7 })) return;
        await ui.say([line('ustad', 'Hun mere naal khed. Main vaar karan, tu rok.', 'Now play with me. When I strike, you guard.', 'ਹੁਣ ਮੇਰੇ ਨਾਲ ਖੇਡ। ਮੈਂ ਵਾਰ ਕਰਾਂ, ਤੂੰ ਰੋਕ।')]);
      }
      this.title(['The display', 'ਗਤਕੇ ਦਾ ਜੌਹਰ'], ['Gold ring: strike (click or E). Blue ring: guard (Q). Keep to the beat.', 'ਸੁਨਹਿਰੀ: ਵਾਰ (ਕਲਿੱਕ ਜਾਂ E)। ਨੀਲਾ: ਰੋਕ (Q)। ਤਾਲ ਨਾਲ ਚੱਲ।']); if (!await this.phase({ beats: DISPLAY, gap: 1.35 })) return;
      const s = score(this.good, DISPLAY.length); u.play('namaste'); g.hold(2, 'namaste');
      if (!s.pass) return void await ui.say([line('ustad', 'Koi gall nahi. Saah lai, te fer aa.', 'No matter. Take a breath, and come again.', 'ਕੋਈ ਗੱਲ ਨਹੀਂ। ਸਾਹ ਲੈ, ਤੇ ਫਿਰ ਆ।')]);
      await ui.say([line('ustad', s.perfect ? 'Wah! Soti te saah ikk ho gaye.' : 'Shabaash! Hun tu vi khed sakda ain.', s.perfect ? 'Wah! Your stick and your breath became one.' : 'Well done! Now you can play too.', s.perfect ? 'ਵਾਹ! ਸੋਟੀ ਤੇ ਸਾਹ ਇੱਕ ਹੋ ਗਏ।' : 'ਸ਼ਾਬਾਸ਼! ਹੁਣ ਤੂੰ ਵੀ ਖੇਡ ਸਕਦਾ ਏਂ।'), ...(learned ? [] : [line('ustad', 'Aah soti te talwar hun teri ae. Kamzor di raakhi layi, gusse layi kade nahi.', 'This soti and talwar are yours now. To protect the weak, never for anger.', 'ਆਹ ਸੋਟੀ ਤੇ ਤਲਵਾਰ ਹੁਣ ਤੇਰੀ ਏ। ਕਮਜ਼ੋਰ ਦੀ ਰਾਖੀ ਲਈ, ਗੁੱਸੇ ਲਈ ਕਦੇ ਨਹੀਂ।')]), line('ustad', 'Langar chhak ke jaayin.', 'Eat langar before you go.', 'ਲੰਗਰ ਛਕ ਕੇ ਜਾਈਂ।')]);
      if (!learned) { g.save.gatka = 1; g.trust(5); g.persist(); ui.toast(t(['New skill: gatka. Press G for soti, again for talwar.', 'ਨਵਾਂ ਹੁਨਰ: ਗਤਕਾ। ਸੋਟੀ ਲਈ G ਦੱਬ, ਤਲਵਾਰ ਲਈ ਫਿਰ G।']), 7000); }
    } finally { this.on = false; this.q = null; this.mine.visible = this.ring.visible = this.goal.visible = false; ui.progress(null); g.restore(); }
  }
  end(ok) { const d = this.done; this.q = null; this.ring.visible = this.goal.visible = false; d(ok); }
  update(dt, cam, pressed) {
    const p = this.g.player, d = Math.hypot(cam.x - this.c.x, cam.z - this.c.z), all = [...this.list, this.ustad]; for (const n of all) { n.root.visible = d < 130; if (n.stick) n.stick.visible = d < 60; } if (d > 130) return;
    this.later = this.later.filter(l => (l[0] -= dt) > 0 || l[1]()); this.pair = (this.pair ?? 0) + dt;
    this.list.forEach((n, i) => {
      if (n.anim === 'pair') { const k = Math.floor(this.pair / 1.5) % 2 === i, f = this.pair % 1.5; if (k && f < 1.1) { if (n.blow !== true) { n.blow = true; swing(n); } } else { n.blow = false; guard(n); } if (k && f >= 0.5 && f - dt < 0.5 && d < 40) this.clack(); }
      n.updateAt(dt, n.pos.distanceTo(cam));
    });
    const u = this.ustad; u.face(p.pos.x, p.pos.z, this.on || Math.hypot(p.pos.x - u.pos.x, p.pos.z - u.pos.z) < 6 ? Math.min(1, dt * 5) : 0);
    if (this.q && !ui.talking) this.play(dt, p, u, pressed); else if (!this.q && !ui.talking && !/^namaste$/.test(u.current)) u.play('idle');
    if (!this.on && u.current === 'namaste' && !ui.talking) this.after(1.5, () => { if (!this.on) u.play('idle'); });
    u.updateAt(dt, u.pos.distanceTo(cam)); for (const n of all) if (n.stick?.visible) carry(n, n.stick); if (this.on) carry(p, this.mine);
  }
  play(dt, p, u, pressed) {
    if (Math.hypot(p.pos.x - this.c.x, p.pos.z - this.c.z) > 12) { ui.toast(t(['You left the lesson.', 'ਤੂੰ ਪਾਠ ਛੱਡ ਗਿਆ।'])); return this.end(false); }
    const q = this.q, y = floorAt(p.pos.x, p.pos.z) + 0.03;
    if (q.steps) {   // passi: si cammina davvero da un cerchio all'altro
      const [x, z] = q.steps[this.n], X = this.c.x + x, Z = this.c.z + z, k = 0.42 + Math.sin(performance.now() / 160) * 0.04; this.goal.visible = true; this.goal.position.set(X, floorAt(X, Z) + 0.03, Z); this.goal.scale.setScalar(k); ui.progress(this.n / q.steps.length);
      if (Math.hypot(p.pos.x - X, p.pos.z - Z) < 0.5) { audio.dhol(0, true); audio.dhol(0.14, false); if (++this.n >= q.steps.length) this.end(true); } return;
    }
    if (this.n === 0 && !q.set) { q.set = true; const a = u.home; p.pos.x = u.pos.x + Math.sin(a) * 1.7; p.pos.z = u.pos.z + Math.cos(a) * 1.7; }
    p.face(u.pos.x, u.pos.z); this.time -= dt; const kind = q.beats[this.n]; if (this.swing) this.swing = Math.max(0, this.swing - dt); else { this.g.hold(0.12, 'stick_swing', 0.2); guard(p); }
    this.goal.visible = this.ring.visible = true; this.goal.position.set(p.pos.x, y, p.pos.z); this.goal.scale.setScalar(0.5); this.ring.position.set(p.pos.x, y + 0.005, p.pos.z); this.ring.scale.setScalar(0.5 + Math.max(0, this.time) * 0.9); this.ring.material.color.set(kind === 'guard' ? 0x3c8cff : 0xffc040);
    ui.progress(this.n / q.beats.length); ui.prompt(kind === 'guard' ? 'Q' : 'E', t(kind === 'guard' ? ['Guard', 'ਰੋਕ'] : ['Strike', 'ਵਾਰ']));
    if (kind === 'guard' && !this.struck && this.time < 0.5) { this.struck = true; swing(u); audio.swish(); } else if (kind !== 'guard' && this.time < q.gap - 0.7) guard(u);
    const press = pressed.has('KeyQ') ? 'guard' : pressed.has('KeyE') || pressed.has('Hit') ? 'strike' : null, r = judge(kind, press, this.time); if (r === null) return;
    if (press) { const s = press === 'guard' ? 0.55 : 0.75; this.swing = s; this.g.hold(s, 'stick_swing', 0.1); if (press === 'guard') guard(p); else swing(p, 1.45); if (press === 'strike') audio.swish(); }
    if (r) { this.good++; this.clack(press === 'strike' ? 0.34 : 0.05); } else audio.hit(140, 0.6, 0.3, 0.15, 0, 'lowpass');
    audio.dhol(0, this.n % 2 === 0); this.struck = false; this.time = Math.max(0, this.time) + q.gap; if (++this.n >= q.beats.length) { this.q = null; const e = this.done, ok = this; this.after(0.9, () => { ok.ring.visible = ok.goal.visible = false; ok.swing = 0; e(true); }); }
  }
}
