import { Actor, unshaded } from './actors.js';
import { ui } from './ui.js';
import { t } from './i18n.js';
import { has, spawn } from './assets.js';
import { floorAt } from './village.js';
import { collide, movers } from './physics.js';
import { gaitScale } from './gait.js';
import * as THREE from 'three';

const SCOLD = [['“Oye! Have you gone mad?”', '“ਓਏ! ਪਾਗਲ ਹੋ ਗਿਆਂ?”'], ['“I’m telling your bebe!”', '“ਤੇਰੀ ਬੇਬੇ ਨੂੰ ਦੱਸੂੰਗਾ!”'], ['“Keep that strength for the akhara, brother.”', '“ਇਹ ਜ਼ੋਰ ਅਖਾੜੇ ਲਈ ਰੱਖ, ਵੀਰੇ।”']];

/* Gli abitanti: chi passeggia, chi lavora, chi chiacchiera. [modello, x, z, angolo, animazione, percorso] */
const FOLK = [
  ['kudi', 0.9, 40, 0, 'carry', [[0.9, 60], [0.9, 10]]], ['munda', -1.2, -20, 0, 'walk', [[-1.2, -58], [-1.2, -12]]],
  ['arhtiya', 30, 0.9, 0, 'walk', [[68, 0.9], [13, 0.9]]], ['chachi', -30, -0.9, 0, 'walk', [[-68, -0.9], [-13, -0.9]]],
  ['kisaan', 72.5, 20, 0, 'walk', [[74.5, -40], [74.5, 52]]], ['sevadar', -20, -12, 0, 'sweep', [[-29, -14], [-21, -14]]],
  ['chachi', 38.6, 30, 0, 'carry', [[38.6, 58], [38.6, 8]]], ['munda', -38.6, 30, 0, 'walk', [[-38.6, 58], [-38.6, 6]]], ['kudi', 38.6, -30, 0, 'walk', [[38.6, -60], [38.6, -8]]],
  ['kisaan', 98, 60, 1, 'hoe'], ['kisaan', 111, 8, 4, 'hoe'], ['kudi', 134, 20, 2, 'work'], ['chachi', 131, 26, 5, 'work'], ['kisaan', 106, 80, 3, 'hoe'], ['kisaan', -100, 12, 1, 'work'],
  ['kisaan', 27.5, 171.5, 2, 'talk'], ['munda', 29, 172.5, -1, 'talk'], ['yaar', 6.6, 13.6, 2.6, 'phone'], ['munda', 5.2, 12.6, 1, 'talk'], ['chachi', 14, -4.2, 0.4, 'sweep'], ['kudi', 40.9, -20, 0.5, 'talk'], ['chachi', 41.6, -18.9, 3.4, 'talk'], ['sevadar', -28, -12.8, 0.3, 'idle'],
  // Il pind grande: Nawan Pind, la basti, l'adda, i dere e i campi nuovi (lontano non costano: oltre FAR non si animano).
  ['kudi', 394.9, -440, 0, 'carry', [[394.9, -480], [394.9, -362]]], ['munda', 360, -418.6, 0, 'walk', [[340, -418.6], [378, -418.6]]], ['kisaan', 397.6, -411, 0.4, 'talk'], ['yaar', 397.9, -409.5, 2.6, 'talk'], ['sevadar', 436, -421.4, 0, 'sweep'],
  ['chachi', -83.2, -380, 0, 'walk', [[-83.2, -360], [-83.2, -480]]], ['munda', -110, -419.4, 0, 'walk', [[-136, -419.4], [-100, -419.4]]], ['chachi', -70, -433, 1, 'sweep'], ['kudi', -89, -406, 0.5, 'talk'], ['chachi', -88.4, -404.6, 3.6, 'talk'],
  ['arhtiya', 44.6, 450, 0, 'walk', [[44.6, 425], [44.6, 550]]], ['munda', -44.6, 520, 0, 'walk', [[-44.6, 552], [-44.6, 424]]], ['kisaan', 20, 487.4, 1.6, 'talk'], ['yaar', 21.4, 488.4, -1.6, 'phone'],
  ['kisaan', 430, 60, 1, 'hoe'], ['kudi', -300, -440, 2, 'work'], ['kisaan', 250, 380, 3, 'hoe'], ['chachi', 420, 185, 4, 'work'], ['kisaan', -470, 100, 1, 'hoe'],
];
const BASE = { kisaan: 'yaar', kudi: 'bebe', chachi: 'bebe', sevadar: 'bapu', munda: 'yaar' };
export const cast = n => [n, BASE[n], 'player'].find(k => k && has(k));

const WOMAN = /kudi|chachi|bebe/, OLD = /sevadar|bapu|bebe/, FR = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere();
const FAR = 100;   // oltre, nella foschia, una persona è pochi pixel: costava uno scheletro e 3-4 disegni a testa
const UP = new THREE.Vector3(0, 1, 0), BOX = new THREE.Box3(), QR = new THREE.Quaternion(), QB = new THREE.Quaternion();
/** Chi "porta" porta davvero: la matka in equilibrio sulla testa (le mani sui fianchi della clip carry), legata all'osso head. false se manca. */
function matka(n) {
  const head = n.bone(/^head$/); if (!head || !has('matka')) return false;
  const o = spawn('matka'); BOX.setFromObject(o); const h = BOX.max.y - BOX.min.y, k = 0.3 / Math.max(h, 0.05);   // ~30 cm, come una gagar d'ottone o di creta
  const pot = new THREE.Group(); o.scale.setScalar(k); o.position.y = -BOX.min.y * k; pot.add(o); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); unshaded(o);
  n.root.updateMatrixWorld(true); head.add(pot);
  // Sopra il cranio, in verticale rispetto al corpo: la posa del momento fa da riferimento, poi la testa la porta con sé.
  pot.position.copy(head.worldToLocal(head.getWorldPosition(new THREE.Vector3()).addScaledVector(UP, 0.2 * n.scale)));
  pot.quaternion.copy(head.getWorldQuaternion(QB).invert().multiply(n.root.getWorldQuaternion(QR))); pot.scale.setScalar(1 / head.getWorldScale(new THREE.Vector3()).y);
  n.load = pot; return true;
}
export class Crowd {
  constructor(scene, clips) {
    this.clips = clips; this.list = FOLK.map(([src, x, z, a, anim, path]) => { const n = new Actor(cast(src), scene); n.kind = src; n.pos.set(x, floorAt(x, z), z); n.root.rotation.y = a; n.home = a; n.anim = this.pick(anim); n.path = path; n.v = 0; n.pace = 1.05 + Math.random() * 0.3; n.play(n.anim, 0); if (anim === 'carry' && !matka(n)) n.anim = this.pick('walk'); n.body = { x, z, r: 0.28, h: 1.7, ref: { person: n } }; movers.add(n.body); return n; });   // matka prima: n.body poi diventa il corpo delle collisioni
  }
  /** Il passo vero di chi si muove (clip con avanzamento in anims.json): chi porta usa carry_walk, le donne walk_f, chi ha fretta trotta. */
  gait(n, v) { const c = this.clips, f = WOMAN.test(n.kind); return v > 1.8 && c.jog ? (f && c.jog_f ? 'jog_f' : 'jog') : n.anim === 'carry' && c.carry_walk ? 'carry_walk' : f && c.walk_f ? 'walk_f' : 'walk'; }
  /** Da fermo: il suo lavoro (scopa, porta), altrimenti un idle a caso. */
  rest(n) { return this.clips[n.anim]?.speed ? (Math.random() < 0.4 && this.clips.idle_b ? 'idle_b' : 'idle') : n.anim; }
  pick(a) { if (a === 'hoe' && this.clips.dig) return 'dig'; return a in this.clips ? a : { carry: 'walk', sweep: 'work', hoe: 'dig', phone: 'idle' }[a] ?? 'idle'; }
  update(dt, player, camera, rain) {
    FR.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    for (const n of this.list) {
      const d = n.pos.distanceTo(camera.position); n.root.visible = d < FAR; if (d > FAR) continue;
      const near = Math.hypot(player.x - n.pos.x, player.z - n.pos.z);
      if (n.path) this.walk(n, dt, near, rain); else if (near < 2.6) { if (!n.turnTo(player.x, player.z, dt)) { n.play(this.pick('namaste')); n.speed(1); } } else if (!n.turnTo(n.pos.x + Math.sin(n.home), n.pos.z + Math.cos(n.home), dt)) n.play(n.anim);
      n.body.x = n.pos.x; n.body.z = n.pos.z; if (n.scold > 0) { if (!n.told) { n.told = true; ui.toast(t(SCOLD[Math.floor(Math.random() * SCOLD.length)])); } n.scold -= dt; if (n.scold <= 0) n.told = false; n.face(player.x, player.z, Math.min(1, dt * 6)); }
      n.updateAt(dt, d, n.v > 0.12 && FR.intersectsSphere(S.set(n.pos, 1)));   // chi cammina in vista si anima a ogni frame: a 14 Hz il piede d'appoggio slitta col corpo
    }
  }
  walk(n, dt, near, rain) {
    const t = n.path[n.leg ??= 0], d = Math.hypot(t[0] - n.pos.x, t[1] - n.pos.z), stop = near < 1.9 || n.wait > 0; n.wait = Math.max(0, (n.wait ?? 0) - dt);
    if (d < 0.7) { n.leg = (n.leg + 1) % n.path.length; n.wait = 1.5 + Math.random() * 4; n.idle = this.rest(n); }
    // Una svolta larga si fa sul posto, a passi (turn_l/turn_r), non scivolando in tondo.
    if (!stop && n.v < 0.5 && n.turnTo(t[0], t[1], dt)) { n.v = Math.max(0, n.v - dt * 4); return; }
    const old = OLD.test(n.kind), want = stop ? 0 : n.pace * (old ? 0.72 : 1) * (rain > 0.4 ? (old ? 1.25 : 1.6) : 1);
    n.v += (want - n.v) * Math.min(1, dt * 4);
    if (n.v > 0.12) {
      const r = n.root.rotation, g = this.gait(n, n.v); n.face(t[0], t[1], Math.min(1, dt * 3)); n.pos.x += Math.sin(r.y) * n.v * dt; n.pos.z += Math.cos(r.y) * n.v * dt; n.pos.y = floorAt(n.pos.x, n.pos.z, n.pos.y);
      if (collide(n.pos, 0.28, 0, n.body.ref) && (n.stuck = (n.stuck ?? 0) + dt) > 2.5) { n.stuck = 0; n.leg = (n.leg + 1) % n.path.length; }
      n.play(g); n.speed(gaitScale(n.v, this.clips[g].speed ?? 1.386, n.scale));
    } else { n.play(near < 1.9 ? this.pick('namaste') : n.idle ??= this.rest(n)); n.speed(1); }
  }
}
