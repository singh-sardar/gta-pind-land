import * as THREE from 'three';
import { spawn, has } from './assets.js';
import { spots, CANAL } from './layout.js';
import { face, paintFace } from './estate.js';
import { toWorld } from './village.js';
import { addBox, addDeck } from './physics.js';
import { audio } from './audio.js';
import { ui } from './ui.js';
import { t } from './i18n.js';

/* Esplorazione: ogni luogo si scopre avvicinandosi, resta sulla mappa e racconta qualcosa del Doaba. */
const SIGNS = { dhaba_face: ['#b3261e', '#fff3c4', 'ਬਿੱਲੇ ਦਾ ਢਾਬਾ', 'BILLA DHABA'], bus_face: ['#1d4e89', '#fff', 'ਖੁਸ਼ਹਾਲਪੁਰ', 'KHUSHHALPUR ADDA'], school_face: ['#f1c232', '#5a1420', 'ਸਰਕਾਰੀ ਪ੍ਰਾਇਮਰੀ ਸਕੂਲ', 'GOVT PRIMARY SCHOOL'] };
export class Explore {
  constructor(scene, g, colliders) {
    this.g = g; g.save.found ??= []; this.smoke = []; this.group = new THREE.Group(); scene.add(this.group);
    addDeck(CANAL.x, CANAL.bridge, 9.6, 4.4, 0.15); if (!has('canal_bridge')) this.slab();
    for (const s of spots) {
      if (!s.model || !has(s.model)) continue; const o = spawn(s.model); o.position.set(s.x, 0, s.z); o.rotation.y = (s.rot ?? 0) * Math.PI / 2; this.group.add(o); o.updateMatrixWorld(true);
      for (const c of colliders[s.model] ?? []) { const p = toWorld(s, c.x, c.z), odd = (s.rot ?? 0) & 1; addBox(p.x, p.z, odd ? c.d : c.w, odd ? c.w : c.d, c.h ?? 3); }
      if (s.id === 'machan') { addDeck(s.x, s.z, 2.6, 2.6, 2.6); this.ladder = toWorld(s, 0, 1.9); this.top = { x: s.x, z: s.z }; } if (s.id === 'dhaba' || s.id === 'dairy') { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); addDeck(c.x, c.z, z.x * 0.8, z.z * 0.8, 0.1); }
      const tip = o.getObjectByName('smoke_tip') ?? o.getObjectByName('smoke_tip_gur'); if (tip) this.smoke.push(tip.getWorldPosition(new THREE.Vector3())); this.wheel ??= o.getObjectByName('halt_wheel');
      for (const k in SIGNS) { const [bg, fg, a, b] = SIGNS[k]; paintFace(o, k, face(1024, 300, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = '700 120px "Gurmukhi MN",sans-serif'; c.fillText(a, w / 2, 110, w * 0.92); c.font = '600 64px "Avenir Next",sans-serif'; c.fillText(b, w / 2, 235); })); }
    }
  }
  /* il ponte serve sempre: senza modello, una soletta */
  slab() { const m = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 5), new THREE.MeshStandardMaterial({ color: 0x9a938a, roughness: 0.95 })); m.position.set(CANAL.x, 0, CANAL.bridge); m.receiveShadow = m.castShadow = true; this.group.add(m); }
  found(id) { return this.g.save.found.includes(id); }
  update(dt, p, tractor) {
    if (this.wheel) this.wheel.rotation.x += dt * 0.25;
    for (const s of this.smoke) if (Math.random() < dt * 1.6) tractor.puff(s, 0x4a4a4a, 3.2, 1.6);
    if (ui.talking || this.g.quests?.busy) return;
    for (const s of spots) if (!this.found(s.id) && Math.hypot(p.x - s.x, p.z - s.z) < s.r) { this.g.save.found.push(s.id); this.g.save.money += 200; this.g.refreshStats(); audio.ui('good'); ui.found(t(s.name), t(s.note), this.g.save.found.length, spots.length); if (this.g.save.found.length === spots.length) { this.g.save.money += 10000; ui.toast(t(['You know every corner of the pind. The panchayat rewards you with ₹10,000.', 'ਤੂੰ ਪਿੰਡ ਦਾ ਹਰ ਕੋਨਾ ਜਾਣਦਾ ਹੈਂ। ਪੰਚਾਇਤ ਵੱਲੋਂ ₹10,000 ਇਨਾਮ।']), 7000); } this.g.persist(); break; }
  }
  /** Diario dei luoghi (tasto J). */
  journal() { ui.journal(spots.map(s => ({ name: t(s.name), note: t(s.note), open: this.found(s.id), d: Math.round(Math.hypot(s.x - this.g.player.pos.x, s.z - this.g.player.pos.z)) })), this.g.save.found.length); }
}
