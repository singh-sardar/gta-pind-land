import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Actor } from './actors.js';
import { cast } from './people.js';
import { spawn, has } from './assets.js';
import { addBox, addCircle, addDeck } from './physics.js';
import { floorAt } from './village.js';
import { SINGH_SPOTS, AT } from './gatka.js';
import { ui } from './ui.js';
import { audio } from './audio.js';
import { t } from './i18n.js';
import { holaDay, slot } from './beats.js';
import { Steed, Stable, tack, anchor } from './horse.js';
import { seatRider } from './bike.js';
import { trees } from './layout.js';

/*  La chhauni dei Nihang: muro da piccolo forte, thara, nishan sahib e stalla coi cavalli.
    I Singh seguono l'orologio (nitnem all'alba, pratica, cavalli, langar, rehras la sera) e in Vaisakh, un giorno sì e uno no, c'è l'Hola Mohalla. */

/** Posto di ogni Singh per attività, in metri dal centro: [x, z, angolo, posa]. Senza voce = il suo posto di sempre. */
const ROW = i => [-2.2 + (i % 4) * 1.3, -3 + Math.floor(i / 4) * 1.2, Math.PI, 'sit_ground'];   // file davanti alla thara
const PLAN = {
  nitnem: ROW, rehras: ROW,
  horses: i => i === 2 ? [7.6, 2.1, Math.PI / 2, 'pet'] : i === 3 ? [7.6, 4.3, Math.PI / 2, 'feed'] : null,
  langar: i => [-2.6 + i * 1.05, 6.2, Math.PI, 'eat'],
  hola: i => [[-2.6, -3.6, 0, 'pair'], [-2.6, -1.9, Math.PI, 'pair'], [3.0, -4.2, 0, 'pair'], [3.0, -2.6, Math.PI, 'pair'], [4.2, 2.8, 0, 'pair'], [4.2, 4.5, Math.PI, 'pair'], [-3.4, 4.6, 2.4, 'clap']][i],
};
const USTAD = { nitnem: [0.4, -4.4, Math.PI, 'sit_ground'], rehras: [0.4, -4.4, Math.PI, 'sit_ground'], langar: [4.9, 6.2, Math.PI, 'eat'] };
const WEST = -4.6, EAST = 9.6, NORTH = -8, SOUTH = 8, GATE = 1.7, H = 2;           // il muro, in metri dal centro
const TIED = [[7.7, 1, Math.PI / 2], [7.7, 3.2, Math.PI / 2], [7.7, 5.4, Math.PI / 2]], LOOSE = [[-1.5, 11.5, 0.4], [2.8, 12.6, 2]];
const CANTER = 5.4;   // m/s round the walls; the canter clip is made at 6
const RIDE = [[-5.6, 10.6], [12.2, 10.6], [12.2, -11.6], [-5.6, -11.6]];           // il giro dei cavalieri, fuori dal muro
const SEE = [[-3.6, -6], [-3.6, -4.5], [-3.7, 6.6], [-2, 7.2], [-0.3, 7.2], [1.4, 7.2], [4.6, 7.2], [5.8, 6.8], [5.6, -1], [5.4, -2.6], [-0.6, -6.8], [1.2, -5.2], [3.4, -5.4], [-3.6, 1.2], [0.2, 4.4], [4.5, 0.2]];
const CROWD = ['kisaan', 'munda', 'kudi', 'chachi', 'yaar', 'sevadar', 'kudi', 'munda', 'kisaan', 'chachi', 'yaar', 'bebe'];
const CHEER = ['clap', 'clap', 'talk', 'idle', 'wave', 'talk_b', 'idle_b'];

export class Chhauni {
  constructor(scene, g, clips, herd) {
    this.g = g; this.clips = clips; this.gatka = g.gatka; this.c = g.gatka.c; this.T = 0; this.now = null;
    this.build(scene);
    this.trunks = trees.filter(t => t.x > this.c.x + WEST && t.x < this.c.x + EAST && t.z > this.c.z + NORTH && t.z < this.c.z + SOUTH);   // the courtyard neems: walkers go round them
    const h = (x, z, a, tied, saddled) => { const o = herd.add('horse', this.c.x + x, this.c.z + z, a, tied); if (o) { tack(o, saddled); o.actor.shadowAt = 16; o.actor.body.traverse(m => { if (m.isMesh && /^(tack_(gold|steel|kesri|navy)|animal_eye)$/.test(m.material.name)) m.userData.noShadow = true; }); } return o; };   // saddled horses are ~10 draws each: shadows only near
    this.horses = [...TIED.map(([x, z, a]) => h(x, z, a, true, true)), ...LOOSE.map(([x, z, a]) => h(x, z, a, false, false))].filter(Boolean);
    // The saddled horses at the stable can be borrowed like any vehicle: Baba Bir Singh looks after them (borrow.js asks him).
    const [ox, oz] = this.at(TIED[1]), owner = { name: ['Baba Bir Singh', 'ਬਾਬਾ ਬੀਰ ਸਿੰਘ'], x: ox, z: oz, call: ['Baba ji', 'ਬਾਬਾ ਜੀ', 'Baba ji'], actor: null };
    this.steeds = this.horses.slice(0, TIED.length).map((o, i) => new Steed(o, [...this.at(TIED[i]), TIED[i][2]], owner, () => g.player?.pos));
    g.lend?.rides.push(...this.steeds); this.stable = g.stable = new Stable(g, scene, this.steeds);
    // Hola Mohalla: due cavalieri, la folla, il banco del langar. Tutto creato ora (prima degli shader), nascosto finché non è festa.
    this.riders = [0, 1].map(i => { const o = h(RIDE[0][0] - i * 4, RIDE[0][1], Math.PI / 2, true, true); if (!o) return null; o.mode = 'ride'; o.seat = anchor(o); o.obj.visible = false; const n = this.gatka.singh(scene, 0, 0, 0, clips.ride_bike ? 'ride_bike' : 'sit', i ? 'sky' : 'navy', 'kesri', true); n.root.visible = false; return { horse: o, man: n, s: -i * 7 }; }).filter(Boolean);
    this.crowd = CROWD.map((k, i) => { const n = new Actor(cast(k), scene), [x, z] = this.at(SEE[i]); n.pos.set(x, floorAt(x, z), z); n.root.visible = false; n.spot = i; n.wait = Math.random() * 6; return n; });
    this.stall = spawn('table_food'); const [sx, sz] = this.at([6.2, -5.6]); this.stall.position.set(sx, floorAt(sx, sz), sz); this.stall.rotation.y = Math.PI / 2; this.stall.visible = false; scene.add(this.stall);
    this.cook = new Actor(cast('sevadar'), scene); const [cx, cz] = this.at([7.2, -5.6]); this.cook.pos.set(cx, floorAt(cx, cz), cz); this.cook.root.rotation.y = -Math.PI / 2; this.cook.root.visible = false;
    this.gatka.busy = () => /nitnem|rehras/.test(this.now);
  }
  at([x, z]) { return [this.c.x + x, this.c.z + z]; }
  /** Out of a trunk (0.8 m): a Singh or a visitor walking past a tree slides round it, never through it. */
  clear(p) { for (const t of this.trunks) { const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz); if (d < 0.8) { const k = 0.8 / (d || 1); p.x = t.x + (d ? dx : 1) * k; p.z = t.z + dz * k; } } }
  /** Muro con merli e torri agli angoli, porta verso la strada, thara, nishan sahib, stalla: una sola mesh a colori di vertice. */
  build(scene) {
    const parts = [], C = this.c, col = new THREE.Color();
    const put = (geo, hex, x, y, z, ry = 0) => { geo.rotateY(ry).translate(C.x + x, floorAt(C.x + x, C.z + z) + y, C.z + z); col.set(hex); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(geo.toNonIndexed()); };
    const box = (w, h, d, hex, x, y, z, ry) => put(new THREE.BoxGeometry(w, h, d), hex, x, y + h / 2, z, ry), cyl = (r, h, hex, x, y, z, n = 12, r2 = r) => put(new THREE.CylinderGeometry(r, r2, h, n), hex, x, y + h / 2, z);
    const MUD = 0xb08a62, TOP = 0x9c7752, WALL = [];
    const wall = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; box(0.45, H, L, MUD, mx, 0, mz, a); box(0.55, 0.08, L, TOP, mx, H, mz, a); for (let s = 0.45; s < L - 0.3; s += 0.9) box(0.45, 0.32, 0.42, MUD, x0 + (x1 - x0) * s / L, H, z0 + (z1 - z0) * s / L, a); WALL.push([mx, mz, L, a]); };
    wall(WEST, NORTH, EAST, NORTH); wall(EAST, NORTH, EAST, SOUTH); wall(EAST, SOUTH, WEST, SOUTH); wall(WEST, SOUTH, WEST, GATE); wall(WEST, -GATE, WEST, NORTH);
    for (const [x, z] of [[WEST, NORTH], [EAST, NORTH], [EAST, SOUTH], [WEST, SOUTH]]) { cyl(0.85, 2.7, MUD, x, 0, z, 14, 0.95); cyl(1, 0.12, TOP, x, 2.7, z, 14); }
    for (const s of [-1, 1]) box(0.7, 3, 0.7, MUD, WEST, 0, s * (GATE + 0.2)); box(0.8, 0.4, 2 * GATE + 1.2, TOP, WEST, 3, 0);
    // Thara e nishan sahib: l'asta avvolta nel chola kesri, il puntale d'acciaio.
    box(3.6, 0.45, 2, 0xcfc3ad, 1.4, 0, -6.6); box(3.8, 0.06, 2.2, 0xe4dccb, 1.4, 0.45, -6.6);
    box(1.4, 0.35, 1.4, 0xe4dccb, 4.6, 0, -6.6); box(1, 0.35, 1, 0xe4dccb, 4.6, 0.35, -6.6); cyl(0.07, 11, 0xe07a12, 4.6, 0.7, -6.6, 10, 0.09); put(new THREE.ConeGeometry(0.1, 0.5, 8), 0xd5dade, 4.6, 11.95, -6.6);
    // Stalla lungo il muro est: pali, tetto di paglia, mangiatoia.
    for (const z of [-0.6, 2.2, 5, 7.6]) cyl(0.08, 2.6, 0x6b4a2b, 6.9, 0, z, 8);
    put(new THREE.BoxGeometry(3.2, 0.14, 8.8).rotateZ(-0.12), 0xb9a06a, 8.3, 2.55, 3.5); box(0.5, 0.6, 7.6, 0x6b4a2b, 9.05, 0, 3.5); box(0.36, 0.1, 7.4, 0x3d2a18, 9.05, 0.55, 3.5);
    this.mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })); this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
    for (const [x, z, L, a] of WALL) addBox(C.x + x, C.z + z, 0.5, L, H + 0.3, a);
    for (const [x, z] of [[WEST, NORTH], [EAST, NORTH], [EAST, SOUTH], [WEST, SOUTH]]) addCircle(C.x + x, C.z + z, 0.95, 2.7);
    for (const s of [-1, 1]) addBox(C.x + WEST, C.z + s * (GATE + 0.2), 0.7, 0.7, 3);
    addDeck(C.x + 1.4, C.z - 6.6, 3.6, 2, 0.5); addBox(C.x + 4.6, C.z - 6.6, 1.4, 1.4, 11); addBox(C.x + 9.05, C.z + 3.5, 0.5, 7.6, 0.6);
    for (const z of [-0.6, 2.2, 5, 7.6]) addCircle(C.x + 6.9, C.z + z, 0.1, 2.6);
    // La bandiera triangolare kesri: pochi vertici, ondeggia sulla CPU solo da vicino.
    const f = new THREE.PlaneGeometry(1.9, 1.1, 8, 1).translate(0.95, 0, 0), p = f.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - p.getX(i) / 2.1));
    this.flag = new THREE.Mesh(f, new THREE.MeshStandardMaterial({ color: 0xe07a12, roughness: 0.85, side: THREE.DoubleSide })); this.flag.position.set(C.x + 4.6, floorAt(C.x + 4.6, C.z - 6.6) + 11, C.z - 6.6); this.flag.castShadow = true; scene.add(this.flag); this.flat = Float32Array.from(p.array);
  }
  /** Azioni (E) della festa. */
  actions(free) {
    return [...this.stable.actions(free), ...this.feast(free)];
  }
  feast(free) {
    const g = this.g, s = g.save, stall = () => { const [x, z] = this.at([5.4, -5.6]); return { x, z }; }, thara = () => { const [x, z] = this.at([1.4, -5.2]); return { x, z }; };
    return [
      { at: stall, r: 1.6, label: ['Serve at the langar stall (sewa)', 'ਲੰਗਰ ਦੇ ਸਟਾਲ ’ਤੇ ਵਰਤਾਓ (ਸੇਵਾ)'], when: () => this.now === 'hola' && free() && !this.gatka.on, act: async () => {
        const p = stall(); g.player.face(p.x + 1, p.z); g.hold(3, 'feed', 0.3); audio.splash?.();
        await ui.fade(t(['Kheer, chole and jalebi for the sangat. Nobody pays, nobody is paid.', 'ਸੰਗਤ ਲਈ ਖੀਰ, ਛੋਲੇ ਤੇ ਜਲੇਬੀ। ਨਾ ਕੋਈ ਪੈਸੇ ਦਿੰਦਾ, ਨਾ ਕੋਈ ਲੈਂਦਾ।']), () => { s.clock = Math.min(17.5, s.clock + 0.5); }, 1600);
        const w = s.sewa?.day === s.day ? s.sewa : (s.sewa = { day: s.day }); if (!w.hola) { w.hola = 1; g.trust(2); } else ui.toast(t(['The sangat blesses you.', 'ਸੰਗਤ ਅਸੀਸਾਂ ਦਿੰਦੀ ਏ।'])); g.persist();
      } },
      { at: thara, r: 1.8, label: () => t(this.gatka.level() >= 4 ? ['Show your gatka to the sangat', 'ਸੰਗਤ ਨੂੰ ਗਤਕਾ ਵਿਖਾਓ'] : ['Show gatka (level 4 needed)', 'ਗਤਕਾ ਵਿਖਾਓ (ਪੱਧਰ 4 ਚਾਹੀਦਾ)']), when: () => this.now === 'hola' && free() && !this.gatka.on, act: async () => {
        if (this.gatka.level() < 4) return ui.toast(t(['The ustad smiles: “Learn a little more first. Next Hola Mohalla!”', 'ਉਸਤਾਦ ਮੁਸਕਰਾਇਆ: “ਪਹਿਲਾਂ ਥੋੜ੍ਹਾ ਹੋਰ ਸਿੱਖ। ਅਗਲਾ ਹੋਲਾ ਮਹੱਲਾ!”']));
        for (const n of this.crowd) n.watch = true; const sc = await this.gatka.start(true); for (const n of this.crowd) n.watch = false;
        if (!sc?.pass) return; this.cheer = 6; audio.ui('good'); ui.toast(t(['The sangat cheers: “Bole So Nihal! Sat Sri Akal!”', 'ਸੰਗਤ ਦਾ ਜੈਕਾਰਾ: “ਬੋਲੇ ਸੋ ਨਿਹਾਲ! ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ!”']), 5000);
        if (s.hola !== s.day) { s.hola = s.day; g.trust(3); g.persist(); }
      } },
    ];
  }
  /** Un Singh (o l'ustad) va al suo posto camminando, poi prende la posa. */
  walk(n, to, dt, ustad) {
    const [x, z] = this.at(to), d = Math.hypot(x - n.pos.x, z - n.pos.z), key = to.join();
    if (d > 0.25) { n.moving = true; n.face(x, z, Math.min(1, dt * 4)); const v = Math.min(d, 1.3 * n.scale * dt); n.pos.x += Math.sin(n.root.rotation.y) * v; n.pos.z += Math.cos(n.root.rotation.y) * v; this.clear(n.pos); n.pos.y = floorAt(n.pos.x, n.pos.z); if (ustad) n.rest = 'walk'; else n.anim = 'walk'; n.play('walk', 0.3); return; }
    if (!n.moving && n.placed === key) return; n.moving = false; n.placed = key; n.root.rotation.y = to[2];
    if (ustad) { n.rest = to[3] === 'idle' ? null : to[3]; n.play(to[3], 0.4); } else { n.anim = to[3]; n.play(to[3] === 'pair' ? 'idle' : to[3], 0.4); }
  }
  update(dt, cam) {
    const s = this.g.save, d = Math.hypot(cam.x - this.c.x, cam.z - this.c.z), hola = holaDay(s.season, s.day), now = slot(s.clock, hola), G = this.gatka; this.T += dt;
    if (now !== this.now) { if (now === 'hola' && d < 200) ui.toast(t(['Hola Mohalla at the chhauni today: gatka, horses and langar!', 'ਅੱਜ ਛਾਉਣੀ ’ਚ ਹੋਲਾ ਮਹੱਲਾ: ਗਤਕਾ, ਘੋੜੇ ਤੇ ਲੰਗਰ!']), 6000); this.now = now; this.show(now === 'hola'); }
    if (d > 130) return;
    if (!G.on) {
      G.list.forEach((n, i) => { const to = PLAN[now]?.(i); this.walk(n, to ?? [...SINGH_SPOTS[i].slice(0, 4)], dt, false); });
      this.walk(G.ustad, USTAD[now] ?? [...AT, 0, 'idle'], dt, true);
    }
    if (d < 70) {   // bandiera al vento
      const p = this.flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = this.flat[i * 3]; p.setZ(i, Math.sin(this.T * 3.2 - x * 2.4) * 0.12 * x); } p.needsUpdate = true; this.flag.geometry.computeVertexNormals();
    }
    if (now !== 'hola') return;
    const L = RIDE.length;
    for (const r of this.riders) {   // i cavalieri fanno il giro del muro al galoppo corto, seduti in sella
      r.s += dt * CANTER; let s2 = r.s, i = 0, seg; const per = RIDE.reduce((a, p, k) => a + Math.hypot(RIDE[(k + 1) % L][0] - p[0], RIDE[(k + 1) % L][1] - p[1]), 0); s2 = ((s2 % per) + per) % per;
      for (; ; i = (i + 1) % L) { const a = RIDE[i], b = RIDE[(i + 1) % L]; seg = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s2 <= seg) break; s2 -= seg; }
      const a = RIDE[i], b = RIDE[(i + 1) % L], k = s2 / seg, [x, z] = this.at([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]), h = r.horse, m = r.man, ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
      h.pos.set(x, floorAt(x, z), z); const ry = h.obj.rotation; ry.y += Math.atan2(Math.sin(ang - ry.y), Math.cos(ang - ry.y)) * Math.min(1, dt * 4); h.actor.play('canter', 0.3); if (h.actor.anim.canter) h.actor.anim.canter.timeScale = CANTER / 6;
      h.obj.updateMatrixWorld(true); seatRider(m, h.seat, h.obj, 0.5); m.updateAt(dt, m.pos.distanceTo(cam));
    }
    this.cheer = Math.max(0, (this.cheer ?? 0) - dt);
    this.crowd.forEach((n, i) => {   // la folla: cambia posto, guarda i Singh, batte le mani
      const [x, z] = this.at(SEE[n.spot]), dd = Math.hypot(x - n.pos.x, z - n.pos.z);
      if (dd > 0.3 && !n.watch) { n.face(x, z, Math.min(1, dt * 4)); const v = Math.min(dd, 1.2 * n.scale * dt); n.pos.x += Math.sin(n.root.rotation.y) * v; n.pos.z += Math.cos(n.root.rotation.y) * v; this.clear(n.pos); n.pos.y = floorAt(n.pos.x, n.pos.z); n.play(/kudi|chachi|bebe/.test(CROWD[i]) && this.clips.walk_f ? 'walk_f' : 'walk', 0.3); n.moving = true; }
      else {
        n.moving = false; const [fx, fz] = this.at([0.5, -1]); n.face(fx, fz, Math.min(1, dt * 3)); n.wait -= dt;
        if (this.cheer > 0 || n.watch) n.play(this.cheer > 0 ? 'clap' : 'idle', 0.3);
        else if (n.wait < 0) { n.wait = 3 + Math.random() * 5; if (Math.random() < 0.3) { let j; do j = Math.floor(Math.random() * SEE.length); while (this.crowd.some(o => o.spot === j)); n.spot = j; } else { const c = CHEER[Math.floor(Math.random() * CHEER.length)]; n.play(c in this.clips ? c : 'idle', 0.4); } }
      }
      n.updateAt(dt, n.pos.distanceTo(cam), n.moving);
    });
    this.cook.play(this.T % 9 < 5 ? 'feed' : 'idle', 0.4); this.cook.updateAt(dt, this.cook.pos.distanceTo(cam));
  }
  show(v) { for (const r of this.riders) { r.horse.obj.visible = v; r.man.root.visible = v; if (!v) r.horse.pos.set(9999, 0, 9999); } for (const n of this.crowd) n.root.visible = v; this.stall.visible = this.cook.root.visible = v; }
}
