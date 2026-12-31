import * as THREE from 'three';
import { RenderPipeline } from 'three/webgpu';
import { Fn, If, clamp, unpackRGBToNormal, packNormalToRGB, dot, exp, float, fract, getViewPosition, length, max, min, mix, mrt, normalView, normalize, output, pass, pow, rtt, sample, screenCoordinate, select, smoothstep, texture, uniform, uv, vec2, vec3, vec4, velocity } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';

/*  Post-produzione con i nodi di three (RenderPipeline): scena HDR con MSAA e MRT (colore, normali, velocità)
    → GTAO, SSR, bloom e motion blur della libreria. Restano nostri solo la luce volumetrica (GodraysNode non
    supporta le ombre a cascata di SunLight) e il color grading (lift/gain del look di ogni stagione).
    Convenzione: l'alpha della scena è 1 - riflettività (scritta da acqua e terreno bagnato); l'SSR pesa quella. */
const ign = p => fract(float(52.9829189).mul(fract(dot(p, vec2(0.06711056, 0.00583715)))));
const mul3 = (a, b, c, x) => a.mul(x.x).add(b.mul(x.y)).add(c.mul(x.z));   // matrice per colonne · vettore
function aces(x) {   // curva RRT+ODT di Stephen Hill (la stessa di three, senza il suo 1/0.6 di esposizione)
  x = mul3(vec3(0.59719, 0.076, 0.0284), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777), x);
  x = x.mul(x.add(0.0245786)).sub(0.000090537).div(x.mul(x.mul(0.983729).add(0.4329510)).add(0.238081));
  return clamp(mul3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602), x), 0, 1);
}

export class Post {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { renderer, scene, camera, sun, quality: 'high' });
    const noShadow = new THREE.DepthTexture(1, 1); noShadow.compareFunction = THREE.LessEqualCompare;
    this.shadowTex = texture(noShadow);
    this.U = {
      invProj: uniform(camera.projectionMatrixInverse), invView: uniform(camera.matrixWorld),
      density: uniform(0.01), far: uniform(110), sm0: uniform(new THREE.Matrix4()), sm1: uniform(new THREE.Matrix4()), c0: uniform(0), c1: uniform(0), sunView: uniform(new THREE.Vector3()), hasShadow: uniform(0),
      sunCol: uniform(new THREE.Color()), blur: uniform(0.5), near: uniform(5), exposure: uniform(1), sat: uniform(1.08), contrast: uniform(1.06), vig: uniform(0.2), lift: uniform(new THREE.Color(0, 0, 0)), gain: uniform(new THREE.Color(1, 1, 1)),
    };
    this.pipeline = new RenderPipeline(renderer); this.pipeline.outputColorTransform = false;   // gamma e curva li fa il grading
  }
  /** Luce volumetrica: quanta aria illuminata attraversa lo sguardo, campionando la mappa delle ombre a cascata. */
  volume(depth, steps) {
    const U = this.U;
    return Fn(() => {
      const u = uv(), d = depth.sample(u).x, p = getViewPosition(u, d, U.invProj).toVar(), dist = length(p), noise = ign(screenCoordinate.xy), vol = float(0).toVar();
      If(U.hasShadow.greaterThan(0.5), () => {
        const L = min(select(d.lessThan(1), dist, U.far), U.far), dir = p.div(dist).toVar(), st = L.div(steps).toVar();
        for (let i = 0; i < steps; i++) {
          const q = dir.mul(noise.add(i).mul(st)), z = q.z.negate(), w = U.invView.mul(vec4(q, 1));
          const s = select(z.lessThan(U.c0), U.sm0.mul(w), U.sm1.mul(w));
          const lit = this.shadowTex.sample(vec2(s.x, s.y.oneMinus())).compare(s.z.sub(0.0008));
          vol.addAssign(select(z.greaterThanEqual(U.c1), st, lit.mul(st)));
        }
        const mu = dot(dir, U.sunView), g = 0.72, ph = float(1 - g * g).div(pow(mu.mul(-2 * g).add(1 + g * g), 1.5)).mul(0.25);
        vol.mulAssign(U.density.mul(ph.add(0.03)));
      });
      return vec4(vol, 0, 0, 1);
    })();
  }
  build(q, blur = this.blur) {
    const hi = q === 'high', low = q === 'low', U = this.U, camera = this.camera; this.blur = blur;
    this.scenePass?.dispose(); for (const n of this.fx ?? []) n.dispose?.();
    const sp = this.scenePass = pass(this.scene, camera, { samples: hi ? 4 : 2 }); sp.setResolutionScale(this.res ?? 1);
    sp.setMRT(mrt({ output, normal: packNormalToRGB(normalView), ...blur && { velocity } }));   // senza motion blur niente velocità: metà skinning in meno
    sp.getTexture('normal').type = THREE.UnsignedByteType;   // normali impacchettate in RGB: 8 bit bastano
    const color = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'), nTex = sp.getTextureNode('normal'), vel = blur && sp.getTextureNode('velocity');
    const normal = sample(u => unpackRGBToNormal(nTex.sample(u)));   // GTAO e SSR la campionano alle proprie uv
    const aoPass = ao(depth, normal, camera);
    aoPass.resolutionScale = hi ? 0.5 : 0.34; aoPass.samples.value = hi ? 12 : low ? 6 : 8; aoPass.radius.value = 0.85;
    const bloomPass = bloom(min(color, vec4(12)), 0.22, 0.3, 1.6);   // tetto a 12 come prima: i riflessi del sole sull'acqua non accecano
    this.fx = [aoPass, bloomPass];
    const volTex = !low && gaussianBlur(rtt(this.volume(depth, hi ? 14 : 8), null, null, { resolutionScale: hi ? 0.5 : 0.34 }), 1, 2);   // la marcia nel volume a mezza risoluzione, non solo la sfocatura
    let ssrPass = null;
    if (!low) {
      ssrPass = ssr(color, depth, normal, { metalnessNode: color.a.oneMinus(), roughnessNode: float(0.05), camera });
      ssrPass.resolutionScale = hi ? 0.5 : 0.34; if (!hi) ssrPass.quality.value = 0.3; ssrPass.maxDistance.value = 30;   // medio: riflessi più grezzi, costano un terzo ssrPass.thickness.value = 0.35; this.fx.push(ssrPass);
    }
    this.pipeline.outputNode = Fn(() => {
      const u = uv(), d = depth.sample(u).x, p = getViewPosition(u, d, U.invProj), dist = length(p).toVar(), px = color.sample(u);
      // Motion blur: velocità della libreria; il soggetto vicino resta nitido.
      const c = px.rgb.toVar();
      if (vel) If(U.blur.greaterThan(0), () => { c.assign(motionBlur(color, vel.sample(u).xy.mul(U.blur).mul(smoothstep(U.near, U.near.add(6), dist)).clamp(-0.03, 0.03), 8).rgb); });   // fermo o spento: niente 8 campioni
      if (ssrPass) {
        const refl = px.a.oneMinus(), s = ssrPass.getTextureNode().sample(u), n = unpackRGBToNormal(nTex.sample(u));
        const f = pow(max(0, dot(normalize(p).negate(), n)).oneMinus(), 4).mul(0.88).add(0.12);
        c.assign(mix(c, s.rgb, s.a.mul(refl).mul(f).mul(exp(dist.mul(-0.012))).clamp(0, 1)));
      }
      c.mulAssign(mix(1, aoPass.getTextureNode().sample(u).r, 0.85));
      if (volTex) c.addAssign(U.sunCol.mul(volTex.sample(u).r));
      c.addAssign(bloomPass.getTextureNode().sample(u).rgb);
      c.assign(aces(c.mul(U.exposure)));
      // Color grading: contrasto attorno al grigio medio, ombre/luci tinte, saturazione, vignetta e grana.
      c.assign(pow(max(c, 0), vec3(1 / 2.2))); c.assign(c.sub(0.45).mul(U.contrast).add(0.45));
      const l = dot(c, vec3(0.2126, 0.7152, 0.0722)).toVar(); c.addAssign(U.lift.mul(l.oneMinus()).mul(l.oneMinus())); c.mulAssign(mix(vec3(1), U.gain, smoothstep(0.2, 1, l))); c.assign(mix(vec3(l), c, U.sat));
      const q2 = u.sub(0.5); c.mulAssign(float(1).sub(U.vig.mul(smoothstep(0.2, 0.85, dot(q2, q2).mul(2.2))))); c.addAssign(ign(screenCoordinate.xy).sub(0.5).mul(0.012));
      return vec4(clamp(c, 0, 1), 1);
    })();
    this.pipeline.needsUpdate = true;
  }
  setQuality(q, blur = true) { if (q !== this.quality || blur !== this.blur || !this.scenePass) { this.quality = q; this.build(q, blur); } }
  resize() {}
  /** Risoluzione dinamica: scala solo il passaggio della scena (gli effetti seguono le sue texture). */
  scale(s) { this.res = s; this.scenePass?.setResolutionScale(s); }
  /** look: { exposure, sat, contrast, lift, gain, density, sunColor, nearBlur, blur } */
  render(look) {
    const { camera, sun, U } = this;
    camera.updateMatrixWorld();
    // Fuori da 'high' le ombre si ridisegnano un fotogramma sì e uno no.
    this.n = (this.n ?? 0) + 1; sun.shadow.autoUpdate = this.quality === 'high'; if (this.n % 2) sun.shadow.needsUpdate = true;
    const sh = sun.shadow, map = sh.map?.depthTexture;
    U.hasShadow.value = map && this.quality !== 'low' ? 1 : 0;
    if (map) { this.shadowTex.value = map; U.sm0.value.copy(sh.getMatrix(0)); U.sm1.value.copy(sh.getMatrix(1)); U.c0.value = sh._cascadeData[0].y; U.c1.value = sh._cascadeData[1].y; }
    U.sunView.value.copy(sun.position).normalize().transformDirection(camera.matrixWorldInverse); U.density.value = look.density;
    U.exposure.value = look.exposure; U.sat.value = look.sat; U.contrast.value = look.contrast; U.lift.value.copy(look.lift); U.gain.value.copy(look.gain); U.sunCol.value.copy(look.sunColor); U.near.value = look.nearBlur; U.blur.value = look.blur;
    this.pipeline.render();
  }
}
