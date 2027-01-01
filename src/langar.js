import * as THREE from 'three';
import { Actor } from './actors.js';
import { cast } from './people.js';
import { movers } from './physics.js';
import { PLACES, toWorld } from './layout.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t, who } from './i18n.js';

/*  Dentro il gurdwara: la sangat nel darbar e la sewa nel langar e al jora ghar. La sewa non si paga mai: cresce solo la fiducia del pind.
    Prima del darbar: scarpe al jora ghar, mani e piedi al rubinetto, capo coperto (dastar, chunni o un rumal dal cesto). */
const L = PLACES.langar, G = PLACES.gurdwara, J = PLACES.joda, FLOOR = 0.15, HALL = 0.93;
const RACK = toWorld(J, -4.66, -0.3), COUNTER = toWorld(J, -2.75, 0), BASKET = toWorld(J, -2.8, -1.6), TAP = toWorld(J, 3.4, 0);
const REMIND = { shoes: ['Sevadar: “Ji, please leave your shoes at the joda ghar first. It’s on the left of the path.”', 'ਸੇਵਾਦਾਰ: “ਜੀ, ਪਹਿਲਾਂ ਜੋੜੇ ਜੋੜਾ ਘਰ ’ਚ ਰੱਖ ਦਿਓ। ਰਾਹ ਦੇ ਖੱਬੇ ਪਾਸੇ ਹੈ।”'], wash: ['Sevadar: “Ji, wash your hands and feet at the tap first, please.”', 'ਸੇਵਾਦਾਰ: “ਜੀ, ਪਹਿਲਾਂ ਟੂਟੀ ’ਤੇ ਹੱਥ ਪੈਰ ਧੋ ਲਓ।”'], head: ['Sevadar: “Ji, please cover your head. There are rumals in the basket.”', 'ਸੇਵਾਦਾਰ: “ਜੀ, ਸਿਰ ਢਕ ਲਓ। ਟੋਕਰੀ ’ਚ ਰੁਮਾਲ ਪਏ ਨੇ।”'] };
const TOKEN = [['A bibi gives you token 14: the brown jutti.', 'ਇੱਕ ਬੀਬੀ ਨੇ ਟੋਕਨ 14 ਦਿੱਤਾ: ਭੂਰੀ ਜੁੱਤੀ।'], ['A bapu gives you token 3: the black chappals.', 'ਇੱਕ ਬਾਪੂ ਨੇ ਟੋਕਨ 3 ਦਿੱਤਾ: ਕਾਲੀਆਂ ਚੱਪਲਾਂ।'], ['A child gives you token 27: the little red sandals.', 'ਇੱਕ ਬੱਚੇ ਨੇ ਟੋਕਨ 27 ਦਿੱਤਾ: ਛੋਟੀਆਂ ਲਾਲ ਸੈਂਡਲਾਂ।'], ['A veer gives you token 9: the worn kheri.', 'ਇੱਕ ਵੀਰ ਨੇ ਟੋਕਨ 9 ਦਿੱਤਾ: ਘਸੀ ਹੋਈ ਖੇੜੀ।'], ['A chachi gives you token 21: the blue slippers.', 'ਇੱਕ ਚਾਚੀ ਨੇ ਟੋਕਨ 21 ਦਿੱਤਾ: ਨੀਲੀਆਂ ਚੱਪਲਾਂ।']];
const EATERS = [['kisaan', -2.2, 0.75], ['chachi', -0.55, 0.75], ['arhtiya', 1.1, 0.75], ['kudi', -1.35, -1.25], ['munda', 1.9, -1.25]];
const SANGAT = [['bapu', -3.2, 0.4, Math.PI], ['kisaan', -4.6, -1, Math.PI], ['chachi', 3.1, 0.3, Math.PI], ['kudi', 4.5, -0.9, Math.PI], ['sevadar', 3.5, -4.55, 0, 0.22], ['yaar', 4.65, -4.5, 0, 0.22]];
const THANKS = [['“Waheguru. Just a little, please.”', '“ਵਾਹਿਗੁਰੂ। ਥੋੜ੍ਹਾ ਜਿਹਾ ਪਾਈਂ।”'], ['“May you live long, puttar.”', '“ਜਿਉਂਦਾ ਰਹਿ ਪੁੱਤਰ।”'], ['“Dal like this you only get here.”', '“ਇਹੋ ਜਿਹੀ ਦਾਲ ਏਥੇ ਹੀ ਮਿਲਦੀ ਏ।”']];

export class Langar {
  constructor(scene, g) {
    this.g = g; this.serving = null;
    const seat = (k, p, y, a, anim) => { const n = new Actor(cast(k), scene); n.kind = k; n.pos.set(p.x, y, p.z); n.root.rotation.y = a; n.play(anim, 0); movers.add({ x: p.x, z: p.z, y, r: 0.35, h: 1, ref: { person: n } }); n.root.visible = false; return n; };   // update() li mostra da vicino
    this.eaters = EATERS.map(([k, x, z]) => seat(k, toWorld(L, x, z), FLOOR, Math.PI / 2, 'sit_ground'));
    this.sangat = SANGAT.map(([k, x, z, a, up = 0]) => seat(k, toWorld(G, x, z), HALL + up, a, 'sit_ground')); this.cook = seat('sevadar', toWorld(L, 7.3, -0.1), FLOOR, -Math.PI / 2, 'idle'); this.door = seat('sevadar', toWorld(J, -4.05, 0.8), 0.12, Math.PI / 2, 'idle');
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }), o = this.balti = new THREE.Group();
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 20, 1, true).translate(0, -0.26, 0), steel), new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.13, 20).translate(0, -0.28, 0), new THREE.MeshStandardMaterial({ color: 0xb8741e, roughness: 0.6 })), new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.004, 6, 24, Math.PI).scale(1, 1.25, 1).translate(0, -0.165, 0), steel)); o.traverse(m => { m.castShadow = true; }); o.visible = false; scene.add(o);
    // scarpe del giocatore sullo scaffale, e il paio in mano durante la sewa: stesso materiale semplice del secchio (nessun programma nuovo)
    const leather = new THREE.MeshStandardMaterial({ color: 0x5a2e14, roughness: 0.6 }), shoe = new THREE.BoxGeometry(0.09, 0.07, 0.27).translate(0, 0.035, 0);
    const pair = () => { const p = new THREE.Group(); for (const s of [-0.06, 0.06]) { const m = new THREE.Mesh(shoe, leather); m.position.x = s; m.castShadow = true; p.add(m); } p.visible = false; scene.add(p); return p; };
    this.mine = pair(); this.mine.position.set(RACK.x, 0.77, RACK.z); this.mine.rotation.y = Math.PI / 2; this.hand = pair();
    this.entry = { off: false, washed: false, covered: who !== 'f' };   // la dastar copre già il capo
  }
  /** Il primo da servire vicino al giocatore. */
  next(p) { let best = null, bd = 1.5; if (this.serving) for (const n of this.eaters) { const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z); if (!this.serving.has(n) && d < bd) { bd = d; best = n; } } return best; }
  once(k, trust) { const s = this.g.save, sewa = s.sewa?.day === s.day ? s.sewa : (s.sewa = { day: s.day }); if (sewa[k]) return false; sewa[k] = 1; this.g.trust(trust); this.g.persist(); return true; }
  /** Via o di nuovo ai piedi le jutti del giocatore; sullo scaffale si vede il suo paio. */
  shoes(off) { const p = this.g.player; p.body.traverse(o => { if (o.isMesh && o.material.name === 'jutti_leather' && !p.lo.includes(o)) { o.visible = !off; o.userData.off = off; } }); this.mine.visible = off; Object.assign(this.entry, { off, washed: false, covered: who !== 'f' }); }
  /** Cosa manca prima di entrare nel darbar. */
  missing() { const e = this.entry; return !e.off ? 'shoes' : !e.washed ? 'wash' : !e.covered ? 'head' : null; }
  /** Le voci per la lista delle interazioni. */
  actions(free) {
    const g = this.g, e = this.entry, deg = toWorld(L, 4.75, -0.2), tawa = toWorld(L, 6.8, 1.95), start = toWorld(L, 3.4, 0.4), basin = toWorld(L, -6.4, -0.2), mat = { ...toWorld(L, 2.75, 0.75) };
    const kind = (k, n, line) => { const first = this.once(k, n); ui.toast(t(line) + (first ? ` (${t(['The pind trusts you more', 'ਪਿੰਡ ਦਾ ਭਰੋਸਾ ਵਧਿਆ'])} +${n})` : ''), 6000); };   // la sewa si ringrazia sempre; la fiducia cresce una volta al giorno
    return [
      { at: () => COUNTER, r: 1.5, label: ['Leave your shoes at the joda ghar', 'ਜੋੜੇ ਜੋੜਾ ਘਰ ’ਚ ਰੱਖੋ'], when: () => !e.off && !this.joda && free(), act: () => { g.player.face(RACK.x, RACK.z); g.hold(1.4, 'pickup', 0.25); this.shoes(true); audio.click(); ui.toast(t(['Your jutti wait on the rack. Now wash at the tap across the path.', 'ਜੁੱਤੀ ਰੈਕ ’ਤੇ ਉਡੀਕੇਗੀ। ਹੁਣ ਰਾਹ ਦੇ ਦੂਜੇ ਪਾਸੇ ਟੂਟੀ ’ਤੇ ਹੱਥ ਪੈਰ ਧੋਵੋ।']), 5000); } },
      { at: () => COUNTER, r: 1.5, label: ['Collect your shoes', 'ਆਪਣੇ ਜੋੜੇ ਲਓ'], when: () => e.off && !this.joda && free(), act: () => { g.player.face(RACK.x, RACK.z); g.hold(1.4, 'pickup', 0.25); this.shoes(false); audio.click(); ui.toast(t(['Shoes back on. Waheguru ji ka Khalsa, Waheguru ji ki Fateh.', 'ਜੋੜੇ ਪਾ ਲਏ। ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖ਼ਾਲਸਾ, ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਿਹ।'])); } },
      { at: () => TAP, r: 1.6, label: ['Wash your hands and feet', 'ਹੱਥ ਪੈਰ ਧੋਵੋ'], when: () => e.off && !e.washed && free(), act: () => { g.player.face(TAP.x + 1, TAP.z); g.hold(3, 'feed', 0.3); audio.splash(); e.washed = true; ui.toast(t(e.covered ? [who === 'f' ? 'Clean hands, clean feet, head covered. You may go in.' : 'Clean hands, clean feet, and your dastar covers your head. You may go in.', who === 'f' ? 'ਹੱਥ ਪੈਰ ਸਾਫ਼, ਸਿਰ ਢਕਿਆ। ਹੁਣ ਅੰਦਰ ਜਾ ਸਕਦੇ ਹੋ।' : 'ਹੱਥ ਪੈਰ ਸਾਫ਼, ਦਸਤਾਰ ਨਾਲ ਸਿਰ ਢਕਿਆ। ਹੁਣ ਅੰਦਰ ਜਾ ਸਕਦੇ ਹੋ।'] : ['Clean hands, clean feet. Now cover your head.', 'ਹੱਥ ਪੈਰ ਸਾਫ਼। ਹੁਣ ਸਿਰ ਢਕੋ।']), 5000); } },
      { at: () => g.player.pos, r: 9, label: ['Cover your head with your chunni', 'ਚੁੰਨੀ ਨਾਲ ਸਿਰ ਢਕੋ'], when: () => e.off && !e.covered && free() && Math.hypot(g.player.pos.x - J.x, g.player.pos.z - J.z) < 8, act: () => { g.hold(1.6, 'tie_dastar', 0.3); e.covered = true; ui.toast(t(['You draw the chunni over your head.', 'ਚੁੰਨੀ ਸਿਰ ’ਤੇ ਲੈ ਲਈ।'])); } },
      { at: () => BASKET, r: 1.3, label: ['Take a rumal from the basket', 'ਟੋਕਰੀ ’ਚੋਂ ਰੁਮਾਲ ਲਓ'], when: () => !e.covered && free(), act: () => { g.hold(1.2, 'pickup', 0.25); e.covered = true; ui.toast(t(['You tie a saffron rumal over your head. Leave it back in the basket on the way out.', 'ਕੇਸਰੀ ਰੁਮਾਲ ਸਿਰ ’ਤੇ ਬੰਨ੍ਹ ਲਿਆ। ਜਾਂਦੇ ਹੋਏ ਟੋਕਰੀ ’ਚ ਛੱਡ ਜਾਣਾ।'])); } },
      { at: () => COUNTER, r: 1.5, label: ['Joda ghar sewa: hand back the shoes', 'ਜੋੜਾ ਘਰ ਦੀ ਸੇਵਾ: ਜੋੜੇ ਵਾਪਸ ਕਰੋ'], when: () => !this.joda && free(), act: () => { this.joda = { n: 0, hold: false }; audio.click(); ui.toast(t(['The sangat comes out of the darbar with tokens. Bring each pair from the rack.', 'ਸੰਗਤ ਦਰਬਾਰ ’ਚੋਂ ਟੋਕਨ ਲੈ ਕੇ ਆਉਂਦੀ ਏ। ਹਰ ਜੋੜਾ ਰੈਕ ’ਚੋਂ ਲਿਆਓ।']) + ' ' + t(TOKEN[0]), 6000); } },
      { at: () => COUNTER, r: 1.5, label: ['Fetch the pair from the rack', 'ਰੈਕ ’ਚੋਂ ਜੋੜਾ ਲਿਆਓ'], when: () => this.joda && !this.joda.hold, act: () => { g.player.face(RACK.x, RACK.z); g.hold(1.2, 'pickup', 0.25); this.joda.hold = true; } },
      { at: () => COUNTER, r: 1.5, label: ['Hand the shoes back', 'ਜੋੜੇ ਵਾਪਸ ਕਰੋ'], when: () => this.joda?.hold, act: () => { const j = this.joda; g.player.face(COUNTER.x + 2, COUNTER.z); g.hold(1.1, 'namaste', 0.25); j.hold = false; j.n++; audio.click(); if (j.n < TOKEN.length) ui.toast(t(THANKS[j.n % 3]) + ' ' + t(TOKEN[j.n]), 5000); else { this.joda = null; kind('joda', 2, ['Every pair went home with its owner. Minding the shoes of the sangat is a humble sewa.', 'ਹਰ ਜੋੜਾ ਆਪਣੇ ਮਾਲਕ ਕੋਲ ਗਿਆ। ਸੰਗਤ ਦੇ ਜੋੜਿਆਂ ਦੀ ਸੇਵਾ ਨਿਮਰਤਾ ਦੀ ਸੇਵਾ ਹੈ।']); } } },
      { at: () => tawa, r: 1.4, label: () => t(['Roll and cook roti (sewa)', 'ਰੋਟੀਆਂ ਵੇਲੋ ਤੇ ਪਕਾਓ (ਸੇਵਾ)']) + (this.roti ? ` ${this.roti}/5` : ''), when: () => !this.serving && free(), act: () => { const c = toWorld(L, 6.85, 0.95); g.player.face(c.x, c.z); g.hold(2.6, 'feed', 0.3); this.roti = (this.roti ?? 0) + 1; audio.click(); ui.toast(t([['Roll it round on the chakla…', 'ਚਕਲੇ ’ਤੇ ਗੋਲ ਵੇਲੋ…'], ['Onto the hot tawa, flip it…', 'ਤੱਤੇ ਤਵੇ ’ਤੇ, ਪਲਟੋ…'], ['It puffs up on the flame.', 'ਅੱਗ ’ਤੇ ਫੁੱਲ ਗਈ।'], ['A little ghee on top.', 'ਉੱਤੇ ਥੋੜ੍ਹਾ ਘਿਓ।'], ['Into the basket with the others.', 'ਬਾਕੀਆਂ ਨਾਲ ਛਾਬੇ ’ਚ।']][(this.roti - 1) % 5])); if (this.roti >= 5) { this.roti = 0; kind('roti', 2, ['Sevadar: “Your rotis are round as the moon. Waheguru bless your hands.”', 'ਸੇਵਾਦਾਰ: “ਤੇਰੀਆਂ ਰੋਟੀਆਂ ਚੰਨ ਵਰਗੀਆਂ ਗੋਲ ਨੇ। ਵਾਹਿਗੁਰੂ ਹੱਥਾਂ ’ਚ ਬਰਕਤ ਪਾਵੇ।”']); } } },
      { at: () => deg, r: 1.3, label: ['Stir the dal in the deg (sewa)', 'ਦੇਗ ’ਚ ਦਾਲ ਹਿਲਾਓ (ਸੇਵਾ)'], when: () => !this.serving && free(), act: () => { const d = toWorld(L, 4.75, -1.45); g.player.face(d.x, d.z); g.hold(4, 'feed', 0.3); audio.splash(); kind('dal', 2, ['The dal must not stick. Slow and steady, with Waheguru on your lips.', 'ਦਾਲ ਥੱਲੇ ਨਾ ਲੱਗੇ। ਹੌਲੀ ਹੌਲੀ, ਮੂੰਹ ’ਚ ਵਾਹਿਗੁਰੂ।']); } },
      { at: () => start, r: 1.5, label: ['Serve the langar (sewa)', 'ਲੰਗਰ ਵਰਤਾਓ (ਸੇਵਾ)'], when: () => !this.serving && free(), act: () => { this.serving = new Set(); for (const n of this.eaters) n.play('sit_ground'); audio.click(); ui.toast(t(['Take the bucket along the rows: five people are waiting.', 'ਬਾਲਟੀ ਲੈ ਕੇ ਪੰਗਤ ’ਚ ਚੱਲ, ਪੰਜ ਜਣੇ ਉਡੀਕਦੇ ਨੇ।']), 5000); } },
      { at: () => this.next(g.player.pos).pos, r: 1.6, label: ['Serve dal', 'ਦਾਲ ਪਾਓ'], when: () => !!this.next(g.player.pos), act: () => { const n = this.next(g.player.pos); g.player.face(n.pos.x, n.pos.z); g.hold(1.1, 'feed', 0.25); audio.splash(); this.serving.add(n); n.play('eat'); ui.toast(t(THANKS[this.serving.size % 3])); if (this.serving.size === this.eaters.length) { this.serving = null; this.once('serve', 3); } } },
      { at: () => basin, r: 1.6, label: ['Wash the dishes (sewa)', 'ਭਾਂਡੇ ਮਾਂਜੋ (ਸੇਵਾ)'], when: () => !this.serving && free(), act: () => { const s = toWorld(L, -7.3, -0.2); g.player.face(s.x, s.z); g.hold(4, 'feed', 0.3); audio.splash(); this.once('wash', 2); } },
      { at: () => mat, r: 1.1, label: ['Sit in the pangat and eat', 'ਪੰਗਤ ’ਚ ਬਹਿ ਕੇ ਛਕੋ'], when: () => !this.serving && free(), act: () => { g.player.pos.x = mat.x; g.player.pos.z = mat.z; g.player.face(mat.x + 5, mat.z); g.hold(7, 'eat', 0.5); ui.toast(t(['Dal, roti and kheer. King or labourer, everyone sits on the same floor.', 'ਦਾਲ, ਰੋਟੀ ਤੇ ਖੀਰ। ਰਾਜਾ ਹੋਵੇ ਜਾਂ ਮਜ਼ਦੂਰ, ਸਭ ਇੱਕੋ ਪੰਗਤ ’ਚ।']), 6000); } },
    ];
  }
  update(dt, cam, grip) {
    const d = Math.hypot(cam.x - G.x, cam.z - G.z), p = this.g.player.pos, all = [...this.eaters, this.cook, this.door, ...this.sangat]; for (const n of all) { n.root.visible = d < 45; if (d < 45) n.updateAt(dt, n.pos.distanceTo(cam)); }
    const hall = Math.abs(p.x - G.x) < 6.2 && p.z - G.z < 2 && p.z - G.z > -5.8; if (hall && !this.in) ui.toast(t(['Head covered, shoes outside. Sit, listen, breathe.', 'ਸਿਰ ਢਕਿਆ, ਜੁੱਤੀ ਬਾਹਰ। ਬਹਿ, ਸੁਣ, ਸਾਹ ਲੈ।']), 4500); this.in = hall;
    // sul plinto del gurdwara si sale solo scalzi, lavati e col capo coperto: se manca qualcosa si resta sull'ultimo passo fuori e il sevadar lo ricorda
    const e = this.entry, on = Math.abs(p.x - G.x) < 8.1 && Math.abs(p.z - G.z) < 7.1, miss = this.missing(); this.nag = (this.nag ?? 0) - dt;
    if (on && miss && this.out) { p.x = this.out.x; p.z = this.out.z; if (this.nag <= 0 || this.said !== miss) { ui.toast(t(REMIND[miss]), 5000); this.nag = 5; this.said = miss; } } else if (!on) (this.out ??= new THREE.Vector3()).copy(p);
    const dj = Math.hypot(p.x - J.x, p.z - J.z);
    if (dj < 5 && !e.off && !this.hinted && !this.joda) { this.hinted = true; ui.toast(t(['Before the darbar: shoes at the joda ghar on the left, hands and feet at the tap on the right, head covered.', 'ਦਰਬਾਰ ਤੋਂ ਪਹਿਲਾਂ: ਖੱਬੇ ਜੋੜਾ ਘਰ ’ਚ ਜੋੜੇ, ਸੱਜੇ ਟੂਟੀ ’ਤੇ ਹੱਥ ਪੈਰ, ਸਿਰ ਢਕਿਆ।']), 6000); } else if (dj > 30) this.hinted = false;
    if (e.off && dj > 60) { this.shoes(false); ui.toast(t(['You went back to the joda ghar for your jutti.', 'ਜੁੱਤੀ ਲੈਣ ਜੋੜਾ ਘਰ ਮੁੜ ਗਏ।'])); }
    if (this.joda && dj > 10) this.joda = null;
    this.hand.visible = !!this.joda?.hold; if (this.hand.visible) { this.hand.position.copy(grip()); this.hand.position.y -= 0.12; this.hand.rotation.y = this.g.player.root.rotation.y; }
    if (this.serving && Math.hypot(p.x - L.x, p.z - L.z) > 14) this.serving = null;
    this.balti.visible = !!this.serving; if (this.serving) { this.balti.position.copy(grip()); this.balti.rotation.y = this.g.player.root.rotation.y; }
  }
}
