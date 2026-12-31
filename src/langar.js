import * as THREE from 'three';
import { Actor } from './actors.js';
import { cast } from './people.js';
import { movers } from './physics.js';
import { PLACES, toWorld } from './layout.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';

/*  Dentro il gurdwara: la sangat nel darbar e la sewa nel langar. La sewa non si paga mai: cresce solo la fiducia del pind. */
const L = PLACES.langar, G = PLACES.gurdwara, FLOOR = 0.15, HALL = 0.93;
const EATERS = [['kisaan', -2.2, 0.75], ['chachi', -0.55, 0.75], ['arhtiya', 1.1, 0.75], ['kudi', -1.35, -1.25], ['munda', 1.9, -1.25]];
const SANGAT = [['bapu', -3.2, 0.4, Math.PI], ['kisaan', -4.6, -1, Math.PI], ['chachi', 3.1, 0.3, Math.PI], ['kudi', 4.5, -0.9, Math.PI], ['sevadar', 3.5, -4.55, 0, 0.22], ['yaar', 4.65, -4.5, 0, 0.22]];
const THANKS = [['“Waheguru. Just a little, please.”', '“ਵਾਹਿਗੁਰੂ। ਥੋੜ੍ਹਾ ਜਿਹਾ ਪਾਈਂ।”'], ['“May you live long, puttar.”', '“ਜਿਉਂਦਾ ਰਹਿ ਪੁੱਤਰ।”'], ['“Dal like this you only get here.”', '“ਇਹੋ ਜਿਹੀ ਦਾਲ ਏਥੇ ਹੀ ਮਿਲਦੀ ਏ।”']];

export class Langar {
  constructor(scene, g) {
    this.g = g; this.serving = null;
    const seat = (k, p, y, a, anim) => { const n = new Actor(cast(k), scene); n.kind = k; n.pos.set(p.x, y, p.z); n.root.rotation.y = a; n.play(anim, 0); movers.add({ x: p.x, z: p.z, y, r: 0.35, h: 1, ref: { person: n } }); n.root.visible = false; return n; };   // update() li mostra da vicino
    this.eaters = EATERS.map(([k, x, z]) => seat(k, toWorld(L, x, z), FLOOR, Math.PI / 2, 'sit_ground'));
    this.sangat = SANGAT.map(([k, x, z, a, up = 0]) => seat(k, toWorld(G, x, z), HALL + up, a, 'sit_ground')); this.cook = seat('sevadar', toWorld(L, 4.8, -0.05), FLOOR, -Math.PI / 2, 'idle');
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }), o = this.balti = new THREE.Group();
    o.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 20, 1, true).translate(0, -0.26, 0), steel), new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.13, 20).translate(0, -0.28, 0), new THREE.MeshStandardMaterial({ color: 0xb8741e, roughness: 0.6 })), new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.004, 6, 24, Math.PI).scale(1, 1.25, 1).translate(0, -0.165, 0), steel)); o.traverse(m => { m.castShadow = true; }); o.visible = false; scene.add(o);
  }
  /** Il primo da servire vicino al giocatore. */
  next(p) { let best = null, bd = 1.5; if (this.serving) for (const n of this.eaters) { const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z); if (!this.serving.has(n) && d < bd) { bd = d; best = n; } } return best; }
  once(k, trust) { const s = this.g.save, sewa = s.sewa?.day === s.day ? s.sewa : (s.sewa = { day: s.day }); if (sewa[k]) return; sewa[k] = 1; this.g.trust(trust); this.g.persist(); }
  /** Le voci per la lista delle interazioni. */
  actions(free) {
    const g = this.g, chulha = toWorld(L, 3.9, 0.5), basin = toWorld(L, -4.4, -0.2), mat = { ...toWorld(L, 2.75, 0.75) };
    return [
      { at: () => chulha, r: 1.5, label: ['Serve the langar (sewa)', 'ਲੰਗਰ ਵਰਤਾਓ (ਸੇਵਾ)'], when: () => !this.serving && free(), act: () => { this.serving = new Set(); for (const n of this.eaters) n.play('sit_ground'); audio.click(); ui.toast(t(['Take the bucket along the rows: five people are waiting.', 'ਬਾਲਟੀ ਲੈ ਕੇ ਪੰਗਤ ’ਚ ਚੱਲ, ਪੰਜ ਜਣੇ ਉਡੀਕਦੇ ਨੇ।']), 5000); } },
      { at: () => this.next(g.player.pos).pos, r: 1.6, label: ['Serve dal', 'ਦਾਲ ਪਾਓ'], when: () => !!this.next(g.player.pos), act: () => { const n = this.next(g.player.pos); g.player.face(n.pos.x, n.pos.z); g.hold(1.1, 'feed', 0.25); audio.splash(); this.serving.add(n); n.play('eat'); ui.toast(t(THANKS[this.serving.size % 3])); if (this.serving.size === this.eaters.length) { this.serving = null; this.once('serve', 3); } } },
      { at: () => basin, r: 1.6, label: ['Wash the dishes (sewa)', 'ਭਾਂਡੇ ਮਾਂਜੋ (ਸੇਵਾ)'], when: () => !this.serving && free(), act: () => { const s = toWorld(L, -5.3, -0.2); g.player.face(s.x, s.z); g.hold(4, 'feed', 0.3); audio.splash(); this.once('wash', 2); } },
      { at: () => mat, r: 1.1, label: ['Sit in the pangat and eat', 'ਪੰਗਤ ’ਚ ਬਹਿ ਕੇ ਛਕੋ'], when: () => !this.serving && free(), act: () => { g.player.pos.x = mat.x; g.player.pos.z = mat.z; g.player.face(mat.x + 5, mat.z); g.hold(7, 'eat', 0.5); ui.toast(t(['Dal, roti and kheer. King or labourer, everyone sits on the same floor.', 'ਦਾਲ, ਰੋਟੀ ਤੇ ਖੀਰ। ਰਾਜਾ ਹੋਵੇ ਜਾਂ ਮਜ਼ਦੂਰ, ਸਭ ਇੱਕੋ ਪੰਗਤ ’ਚ।']), 6000); } },
    ];
  }
  update(dt, cam, grip) {
    const d = Math.hypot(cam.x - G.x, cam.z - G.z), p = this.g.player.pos, all = [...this.eaters, this.cook, ...this.sangat]; for (const n of all) { n.root.visible = d < 45; if (d < 45) n.updateAt(dt, n.pos.distanceTo(cam)); }
    const hall = Math.abs(p.x - G.x) < 6.2 && p.z - G.z < 2 && p.z - G.z > -5.8; if (hall && !this.in) ui.toast(t(['Head covered, shoes outside. Sit, listen, breathe.', 'ਸਿਰ ਢਕਿਆ, ਜੁੱਤੀ ਬਾਹਰ। ਬਹਿ, ਸੁਣ, ਸਾਹ ਲੈ।']), 4500); this.in = hall;
    if (this.serving && Math.hypot(p.x - L.x, p.z - L.z) > 14) this.serving = null;
    this.balti.visible = !!this.serving; if (this.serving) { this.balti.position.copy(grip()); this.balti.rotation.y = this.g.player.root.rotation.y; }
  }
}
