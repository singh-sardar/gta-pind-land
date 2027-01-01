import * as THREE from 'three';
import { BlendMode, RenderPipeline } from 'three/webgpu';
import { Fn, If, acesFilmicToneMapping, clamp, unpackRGBToNormal, packNormalToRGB, dot, exp, float, fract, getViewPosition, length, max, min, mix, mrt, normalView, normalize, output, pass, pow, rtt, sample, screenCoordinate, select, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import SSSNode from 'three/addons/tsl/display/SSSNode.js';
import { traceLinear } from 'three/addons/tsl/utils/traceLinear.js';
import { abs, context, depthToViewZ, getScreenPositionAndDepth, int, interleavedGradientNoise, isBackgroundDepth, projectionDepth } from 'three/tsl';

/*  Post-produzione con i nodi di three (RenderPipeline): scena HDR con MSAA e MRT (colore, normali)
    → GTAO, SSR e bloom della libreria. Restano nostri solo la luce volumetrica (GodraysNode non
    supporta le ombre a cascata di SunLight) e il color grading (lift/gain del look di ogni stagione).
    Convenzione: l'alpha della scena è 1 - riflettività (scritta da acqua e terreno bagnato); l'SSR pesa quella. */
const ign = p => fract(float(52.9829189).mul(fract(dot(p, vec2(0.06711056, 0.00583715)))));
/*  Ombre di contatto: SSSNode di three con un solo cambio, uno scarto minimo fra ostacolo e raggio. A mezza risoluzione l'origine
    del raggio cade fra due texel della profondità e la superficie stessa gli passa davanti di pochi mm: senza scarto puntini e
    chiazze a blocchi su cofani, matke e ruote. Il resto è setup() della libreria (r188); al posto della luce riceve la direzione del sole in vista (SunLight non ha target). */
class ContactNode extends SSSNode {
  setup(builder) {
    const uvNode = uv(), near = this._cameraNear, far = this._cameraFar, P = this._cameraProjectionMatrix, Pi = this._cameraProjectionMatrixInverse;
    this._material.contextNode = context(builder.getSharedContext());
    this._material.fragmentNode = Fn(() => {
      const depth = projectionDepth(this.depthNode.sample(uvNode).r, near, far).toVar(); isBackgroundDepth(depth).discard();
      const start = getViewPosition(uvNode, depth, Pi).toVar();
      const dir = this._mainLight.toConst();   // qui la "luce" è già la direzione del sole nello spazio vista (U.sunView)
      const origin = vec3(uvNode, depth).toConst(), end = getScreenPositionAndDepth(start.add(dir.mul(this.maxDistance)), P).toConst();
      const rayZ = t => getViewPosition(mix(origin.xy, end.xy, t), mix(origin.z, end.z, t), Pi).z;
      const offset = fract(interleavedGradientNoise(screenCoordinate).add(this._temporalOffset)).toConst();
      const px = end.xy.sub(uvNode).mul(this._resolution).abs().toConst(), steps = int(px.x.max(px.y).mul(this.quality.clamp())).toConst();
      // lo scarto cresce con la distanza e con l'obliquità della faccia rispetto a vista e sole (come il bias delle shadow map)
      const n = this.normal.sample(uvNode).xyz.toConst(), facing = max(abs(dot(n, normalize(start).negate())), 0.2).mul(max(dot(n, dir), 0.25));
      const bias = start.z.negate().mul(0.004).add(0.01).div(facing).toConst();
      const r = traceLinear(this.depthNode, origin, end, { steps, parameter: i => i.add(offset).div(float(steps)), near, far,
        acceptHit: (u, t, raw) => { const gap = depthToViewZ(raw, near, far, this._camera).sub(rayZ(t)).toConst(); return gap.greaterThan(bias).and(gap.lessThan(this.thickness)); } });
      return r.hit.select(this.shadowIntensity, 0).oneMinus();
    })();
    this._material.needsUpdate = true;
    return this._textureNode;
  }
}

export class Post {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { renderer, scene, camera, sun, quality: 'high' });
    const noShadow = new THREE.DepthTexture(1, 1); noShadow.compareFunction = THREE.LessEqualCompare;
    this.shadowTex = texture(noShadow);
    this.U = {
      invProj: uniform(camera.projectionMatrixInverse), invView: uniform(camera.matrixWorld),
      density: uniform(0.01), fog: uniform(0), far: uniform(110), sm0: uniform(new THREE.Matrix4()), sm1: uniform(new THREE.Matrix4()), c0: uniform(0), c1: uniform(0), sunView: uniform(new THREE.Vector3()), hasShadow: uniform(0), sunK: uniform(0),
      sunCol: uniform(new THREE.Color()), exposure: uniform(1), sat: uniform(1.08), contrast: uniform(1.06), vig: uniform(0.2), lift: uniform(new THREE.Color(0, 0, 0)), gain: uniform(new THREE.Color(1, 1, 1)),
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
        const mu = dot(dir, U.sunView), g = 0.6, ph = min(float(1 - g * g).div(pow(mu.mul(-2 * g).add(1 + g * g), 1.5)).mul(0.25), 1.2);   // lobo più largo e con un tetto: col sole basso (9:00, 16:00) controsole il quadro sbiancava
        vol.mulAssign(U.density.mul(ph.add(0.03)));
      });
      return vec4(vol, 0, 0, 1);
    })();
  }
  build(q) {
    const hi = q === 'high', low = q === 'low', U = this.U, camera = this.camera;
    this.scenePass?.dispose(); for (const n of this.fx ?? []) n.dispose?.();
    const sp = this.scenePass = pass(this.scene, camera, { samples: hi ? 4 : 2 }); sp.setResolutionScale(this.res ?? 1);
    // Normali solo da chi scrive la profondità: sprite, polvere e fumo (depthWrite false) scrivono alpha 0 e con la fusione del
    // materiale lasciano la normale opaca sotto, altrimenti GTAO e SSR li scuriscono in dischi e quadrati.
    // Alpha 0.5 = characters (unshaded() in actors.js), 0.75 = leaf and crop cards: no contact shadows and lighter AO there, or arms speckle the kurta and dense cards speckle canopies and fields.
    const solid = Fn(b => float(b.material?.depthWrite === false ? 0 : 1))(), who = Fn(b => float(b.object?.userData.person ? 0.5 : b.object?.userData.soft ? 0.75 : 1))();
    sp.setMRT(mrt({ output, normal: vec4(packNormalToRGB(normalView).mul(solid), solid.mul(who)) }).setBlendMode('normal', new BlendMode(THREE.MaterialBlending)));
    sp.getTexture('normal').type = THREE.UnsignedByteType;   // normali impacchettate in RGB: 8 bit bastano
    const color = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'), nTex = sp.getTextureNode('normal');
    // .rgb: sull'alpha c'è 1, e un vec4 nel dot con un vec3 aggiungeva +1 (il filtro "solo facce al sole" passava ovunque)
    const nAt = u => unpackRGBToNormal(nTex.sample(u).rgb), normal = sample(nAt);   // GTAO e SSR la campionano alle proprie uv
    const aoPass = ao(depth, normal, camera);
    aoPass.resolutionScale = hi ? 0.5 : 0.34; aoPass.samples.value = hi ? 12 : low ? 6 : 8; aoPass.radius.value = 0.85;
    const bloomPass = bloom(min(color, select(depth.x.lessThan(1), vec4(12), vec4(1.4))), 0.22, 0.3, 4); bloomPass.smoothWidth.value = 2;   // soglia 4→6: il cotone bianco al sole (~3) non fa alone, lampadine e riflessi del sole sì; tetto a 12: i riflessi del sole sull'acqua non accecano; il cielo attorno al sole ha un tetto basso, se no il suo alone sbianca mezzo quadro
    this.fx = [aoPass, bloomPass];
    const volTex = !low && gaussianBlur(rtt(this.volume(depth, hi ? 14 : 8), null, null, { resolutionScale: hi ? 0.5 : 0.34 }), 1, 2);   // la marcia nel volume a mezza risoluzione, non solo la sfocatura
    let ssrPass = null;
    if (!low) {
      ssrPass = ssr(color, depth, normal, { metalnessNode: color.a.oneMinus(), roughnessNode: float(0.05), camera });
      ssrPass.resolutionScale = hi ? 0.5 : 0.34; if (!hi) ssrPass.quality.value = 0.3; ssrPass.maxDistance.value = 30;   // medio: riflessi più grezzi, costano un terzo ssrPass.thickness.value = 0.35; this.fx.push(ssrPass);
    }
    // Ombre di contatto, solo in alta: un raggio corto verso il sole nella profondità a mezza risoluzione (piedi, mani, oggetti a terra, pieghe).
    const contact = this.contact = hi ? Object.assign(new ContactNode(depth, camera, U.sunView), { normal }) : null;
    if (contact) { contact.resolutionScale = 0.5; contact.maxDistance.value = 0.3; contact.thickness.value = 0.12; this.fx.push(contact); }
    this.pipeline.outputNode = Fn(() => {
      const u = uv(), d = depth.sample(u).x, p = getViewPosition(u, d, U.invProj).toVar(), dist = length(p).toVar(), px = color.sample(u);
      const c = px.rgb.toVar();
      if (ssrPass) {
        const refl = px.a.oneMinus(), s = ssrPass.getTextureNode().sample(u), n = nAt(u);
        const f = pow(max(0, dot(normalize(p).negate(), n)).oneMinus(), 4).mul(0.88).add(0.12);
        c.assign(mix(c, s.rgb, s.a.mul(refl).mul(f).mul(exp(dist.mul(-0.012))).clamp(0, 1)));
      }
      const clearAir = exp(U.fog.mul(dist).pow(2).negate()).toVar();   // l'AO scurisce il colore già nebbioso: nella dhund le chiome lontane diventavano puntinate
      const tag = nTex.sample(u).a, soft = smoothstep(0.1, 0.3, tag).mul(smoothstep(0.95, 0.85, tag)), person = smoothstep(0.35, 0.45, tag).mul(smoothstep(0.65, 0.55, tag));   // soft: characters and foliage
      c.mulAssign(mix(1, aoPass.getTextureNode().sample(u).r, clearAir.mul(mix(0.85, 0.55, soft))));
      // Characters get no shadow map on themselves; here they still dim under a roof or a tree: the shadow map is read 0.8 m
      // toward the sun, past their own arms and body, with 4 taps for a soft edge, and sun-facing cloth drops to about the sky fill.
      If(person.greaterThan(0.01).and(U.hasShadow.greaterThan(0.5)), () => {
        const lit = float(0).toVar();
        for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const q = p.add(U.sunView.mul(0.8)).add(vec3(ox * 0.12, oy * 0.12, 0)), z = q.z.negate(), w = U.invView.mul(vec4(q, 1)), s = select(z.lessThan(U.c0), U.sm0.mul(w), U.sm1.mul(w));
          lit.addAssign(select(z.greaterThanEqual(U.c1), 1, this.shadowTex.sample(vec2(s.x, s.y.oneMinus())).compare(s.z.sub(0.0008))));
        }
        c.mulAssign(mix(1, 0.45, lit.mul(0.25).oneMinus().mul(U.sunK).mul(person).mul(smoothstep(0, 0.4, dot(nAt(u), U.sunView)))));
      });
      // solo da vicino (lontano il raggio è sotto il pixel) e solo sulle facce al sole: quelle in ombra propria le scurisce già la luce
      if (contact) c.mulAssign(mix(1, contact.getTextureNode().sample(u).r, smoothstep(18, 6, dist).mul(smoothstep(0.1, 0.4, dot(nAt(u), U.sunView))).mul(soft.oneMinus())));
      if (volTex) c.addAssign(U.sunCol.mul(volTex.sample(u).r).mul(0.08));   // raggi appena percepibili: a piena forza, controsole, la foschia sbiancava tutto il quadro
      c.addAssign(bloomPass.getTextureNode().sample(u).rgb);
      c.assign(acesFilmicToneMapping(c, U.exposure.mul(0.6)));   // la curva di three divide per 0.6: lo stesso ACES di prima
      // Color grading: contrasto attorno al grigio medio, ombre/luci tinte, saturazione, vignetta e grana.
      c.assign(pow(max(c, 0), vec3(1 / 2.2))); c.assign(c.sub(0.45).mul(U.contrast).add(0.45));
      const l = dot(c, vec3(0.2126, 0.7152, 0.0722)).toVar(); c.addAssign(U.lift.mul(l.oneMinus()).mul(l.oneMinus())); c.mulAssign(mix(vec3(1), U.gain, smoothstep(0.2, 1, l))); c.assign(mix(vec3(l), c, U.sat));
      const q2 = u.sub(0.5); c.mulAssign(float(1).sub(U.vig.mul(smoothstep(0.2, 0.85, dot(q2, q2).mul(2.2))))); c.addAssign(ign(screenCoordinate.xy).sub(0.5).mul(0.012));
      return vec4(clamp(c, 0, 1), 1);
    })();
    this.pipeline.needsUpdate = true;
  }
  setQuality(q) { if (q !== this.quality || !this.scenePass) { this.quality = q; this.build(q); } }
  resize() {}
  /** Risoluzione dinamica: scala solo il passaggio della scena (gli effetti seguono le sue texture). */
  scale(s) { this.res = s; this.scenePass?.setResolutionScale(s); }
  /** look: { exposure, sat, contrast, lift, gain, density, sunColor } */
  render(look) {
    const { camera, sun, U } = this;
    camera.updateMatrixWorld();
    // Fuori da 'high' le ombre si ridisegnano un fotogramma sì e uno no.
    this.n = (this.n ?? 0) + 1; sun.shadow.autoUpdate = this.quality === 'high'; if (this.n % 2) sun.shadow.needsUpdate = true;
    const sh = sun.shadow, map = sh.map?.depthTexture;
    U.hasShadow.value = map && this.quality !== 'low' ? 1 : 0; U.sunK.value = THREE.MathUtils.clamp((sun.intensity - 0.25) / 0.75, 0, 1);
    if (map) { this.shadowTex.value = map; U.sm0.value.copy(sh.getMatrix(0)); U.sm1.value.copy(sh.getMatrix(1)); U.c0.value = sh._cascadeData[0].y; U.c1.value = sh._cascadeData[1].y; }
    if (this.contact) {   // al chiaro di luna (o sotto nuvole fitte) il sole non disegna ombre nette: niente passi nel raggio
      const k = THREE.MathUtils.clamp((sun.intensity - 0.25) / 0.75, 0, 1); this.contact.shadowIntensity.value = 0.5 * k; this.contact.quality.value = k > 0 ? 0.5 : 0;
    }
    U.sunView.value.copy(sun.position).normalize().transformDirection(camera.matrixWorldInverse); U.density.value = look.density; U.fog.value = look.fog ?? 0;
    U.exposure.value = look.exposure; U.sat.value = look.sat; U.contrast.value = look.contrast; U.lift.value.copy(look.lift); U.gain.value.copy(look.gain); U.sunCol.value.copy(look.sunColor);
    this.pipeline.render();
  }
}
