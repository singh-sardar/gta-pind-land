import * as THREE from 'three';
import { spawn } from './assets.js';
import { Actor } from './actors.js';
import { gaitScale } from './gait.js';
import { cast } from './people.js';
import { toWorld, PLACES } from './layout.js';

import { addBox } from './physics.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { t } from './i18n.js';

/* La festa per le nozze di Jeeta: tenda vicino allo stagno, luci, dhol e invitati. Esiste solo durante la missione. */
const S = PLACES.shamiana, W = (x, z) => toWorld(S, x, z);
export class Wedding {
  constructor(scene, g, clips) {
    this.g = g; this.clips = clips; this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group); this.people = []; this.on = false; this.target = 0;
    const put = (n, x, z, a = 0, y = 0) => { const o = spawn(n), p = W(x, z); o.position.set(p.x, y, p.z); o.rotation.y = a; this.group.add(o); return o; };
    put('shamiana', 0, 0); put('stage', 0, -3.1);
    for (const k of [-1, 1]) { put('table_food', k * 4.7, 0.4, k * Math.PI / 2); for (let i = 0; i < 3; i++) put('light_string', k * 6.2, -3 + i * 3, Math.PI / 2, 3.1); put('marigold_garland', k * 2.2, 4.3, 0, 2.9); for (let i = 0; i < 4; i++) put('chair_wedding', k * (2.2 + (i % 2) * 0.8), 6.2 + Math.floor(i / 2) * 1.1, Math.PI); }
    for (let i = 0; i < 4; i++) put('light_string', -9 + i * 6, 8.6, 0, 3.3);
    // Un bambù sotto ogni capo delle file di lampadine e un cordino per le due lampade laterali della tenda: niente appeso al nulla.
    const ends = [...[-6, -3, 0, 3, 6].flatMap(z => [[-6.2, z, 3.1], [6.2, z, 3.1]]), ...[-12, -6, 0, 6, 12].map(x => [x, 8.6, 3.3])], m = new THREE.Matrix4();
    const bamboo = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x8a6a3e, roughness: 0.9 }), ends.length + 2);
    ends.forEach(([x, z, y], i) => { const p = W(x, z); bamboo.setMatrixAt(i, m.makeScale(1, y + 0.1, 1).setPosition(p.x, 0, p.z)); });
    [-4, 4].forEach((x, i) => { const p = W(x, 0); bamboo.setMatrixAt(ends.length + i, m.makeScale(0.2, 0.34, 0.2).setPosition(p.x, 3.2, p.z)); });   // dal bulbo (3.2 m) al telo (3.53 m)
    bamboo.computeBoundingSphere(); this.group.add(bamboo);
    // Una sola luce, sempre nella scena (spenta di giorno): se l'insieme di luci cambia, three ricompila ogni materiale illuminato.
    this.light = new THREE.PointLight(0xffa456, 0, 20, 1.7); this.home = W(0, 3); this.light.position.set(this.home.x, 3.1, this.home.z); scene.add(this.light);
    const at = (src, x, z, a, anim, dress) => { const p = W(x, z), n = new Actor(cast(src), this.group); n.pos.set(p.x, 0, p.z); n.root.rotation.y = a; n.play(this.pick(anim), 0); n.dress = dress; this.people.push(n); return n; };
    this.groom = at('dulha', -0.5, -2.5, 0, 'sit'); at('dulhan', 0.5, -2.5, 0, 'sit'); this.groom.pos.y = 0.35; this.people[1].pos.y = 0.35;
    this.dholi = at('munda', -3.4, 2.2, 1.6, 'dhol'); const d = spawn('dhol'); d.position.set(0, 1.0, 0.28); this.dholi.root.add(d);
    for (const [s, x, z] of [['yaar', 1.6, 1.6], ['kisaan', 2.4, 3], ['munda', -1.4, 3.6], ['arhtiya', 3, 1]]) at(s, x, z, Math.atan2(-x, 2 - z), 'bhangra');
    for (const [s, x, z] of [['kudi', -2, 0.6], ['chachi', -1, -0.3], ['bebe', 0.6, -0.4]]) at(s, x, z, Math.atan2(-x, 2 - z), 'gidha');
    // Il jaago: donne in fila con la gagar illuminata sulla testa.
    this.jaago = ['bebe', 'chachi', 'kudi', 'kudi'].map((s, i) => { const n = new Actor(cast(s), this.group); n.offset = i * 1.7; const j = spawn('jaago'); j.position.y = 1.62; if (i === 0) n.root.add(j); n.root.visible = false; return n; });
    this.path = [[2, -10], [1.5, -40], [1.5, -62], [20, -69], [40, -72], [38, -96], [24, -104]]; this.walked = 0;
  }
  pick(a) { if (a === 'bhangra') { const v = ['bhangra', 'bhangra_b', 'bhangra_c', 'bhangra_d', 'bhangra_e'].filter(k => k in this.clips); if (v.length) return v[Math.floor(Math.random() * v.length)]; } return a in this.clips ? a : { bhangra: 'work', gidha: 'talk', dhol: 'work', carry: 'walk' }[a] ?? 'idle'; }
  spot(id) { return id === 'mithai' ? this.g.spots.shop : id === 'groom' ? this.groom.pos : W(0, 2.2); }
  label(id) { return t({ mithai: ['Buy a box of laddoo (₹500)', 'ਲੱਡੂਆਂ ਦਾ ਡੱਬਾ ਲਓ (₹500)'], dance: ['Dance bhangra', 'ਭੰਗੜਾ ਪਾਓ'], groom: ['Bless the couple', 'ਜੋੜੀ ਨੂੰ ਅਸੀਸ ਦਿਓ'], shagun: ['Give the shagun', 'ਸ਼ਗਨ ਪਾਓ'] }[id]); }
  /** Accende o spegne la festa (sera, luci, musica). */
  open(v) { if (this.on === v) return; this.on = v; this.group.visible = v; if (!v) this.light.intensity = 0; this.target = v ? 1 : 0; if (v && !this.solid) { this.solid = true; for (const x of [-6, 6]) for (const z of [-4.5, 4.5]) { const p = W(x, z); addBox(p.x, p.z, 0.3, 0.3, 3); } const p = W(0, -3.1); addBox(p.x, p.z, 5, 2.5, 1.2); } }
  party(v) { this.g.party = v; audio.playSong(v ? 2 : -1); }
  startJaago() { this.walked = 0; this.open(true); for (const n of this.jaago) n.root.visible = true; }
  along(s) { let i = 0; const P = this.path; for (; i < P.length - 1; i++) { const d = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (s <= d || i === P.length - 2) { const k = Math.min(1, Math.max(0, s / d)); return { x: P[i][0] + (P[i + 1][0] - P[i][0]) * k, z: P[i][1] + (P[i + 1][1] - P[i][1]) * k, a: Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), end: i === P.length - 2 && k >= 1 }; } s -= d; } }
  /** Quanto manca al corteo: aspetta il giocatore se resta indietro. */
  update(dt) {
    this.dusk = THREE.MathUtils.damp(this.dusk ?? 0, this.target ?? 0, 0.7, dt);
    if (!this.jaago[0].root.visible) return;
    const lead = this.along(this.walked), me = this.g.player.pos, near = Math.hypot(me.x - lead.x, me.z - lead.z) < 11; if (near && !lead.end) this.walked += dt * 1.35;
    this.arrived = lead.end;
    for (const n of this.jaago) { const p = this.along(Math.max(0, this.walked - n.offset)); n.pos.set(p.x, 0, p.z); const r = n.root.rotation; r.y += Math.atan2(Math.sin(p.a - r.y), Math.cos(p.a - r.y)) * Math.min(1, dt * 3); const go = near && !lead.end && this.walked > n.offset, k = go ? (this.clips.walk_f ? 'walk_f' : 'walk') : this.pick('gidha'); n.play(k); n.speed(go ? gaitScale(1.35, this.clips[k].speed ?? 1.386, n.scale) : 1); n.update(dt); }   // 'carry' è una posa ferma: camminando le donne scivolavano
  }
  get leadPos() { return this.along(this.walked); }
  animate(dt, camera) {
    if (!this.group.visible) return; const e = this.g.evening, b = audio.beat % 1, l = this.light, lead = this.jaago[0].root;
    if (lead.visible) { l.position.set(lead.position.x, 2.1, lead.position.z); l.distance = 9; l.intensity = 14; }   // la gagar accesa guida il corteo
    else { l.position.set(this.home.x, 3.1, this.home.z); l.distance = 20; l.intensity = e * (125 + 30 * Math.max(0, 1 - b * 3)); }
    for (const n of this.people) n.updateAt(dt, n.pos.distanceTo(camera.position));
  }
}
