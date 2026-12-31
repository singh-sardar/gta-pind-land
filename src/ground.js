import * as THREE from 'three';
import { loadBitmap } from './assets.js';
import { WORLD, POND, KHAAL, CANAL, spots, roads, fields, PLACES, houses, CROPS } from './layout.js';
import { FIELD } from './farm.js';
import { sky } from './weather.js';
import { splitGrid } from './meshlets.js';
import { SETTLE, soilStamps, stampTill } from './soil.js';

const LAYERS = [['sparse_grass', 2], ['brown_mud_dry', 2.2], ['worn_brick_floor', 2], ['farm_soil', 2.4], ['road_damaged_clean', 4], ['raked_dirt', 2.4], ['grass_path_2', 2]];
const RES = 2048, PX = RES / WORLD;

export function heightAt(x, z) {
  const d = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
  let h = d < 1.15 ? -1.5 * THREE.MathUtils.smoothstep(1.15 - d, 0, 0.45) : 0;
  if (x > KHAAL.x0 && x < KHAAL.x1 && Math.abs(z - KHAAL.z) < 0.5) h = -0.28;
  const c = Math.abs(x - CANAL.x); if (c < CANAL.w / 2 + 1.4) h = Math.min(h, -1.6 * THREE.MathUtils.smoothstep(CANAL.w / 2 + 1.4 - c, 0, 1.6));
  return h;
}

/** Maschere dipinte dalla pianta: A = (sterrato, mattoni, terra coltivata), B = (asfalto, umido, prato vietato). */
function paintMasks() {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = RES; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, RES, RES); g.setTransform(PX, 0, 0, PX, RES / 2, RES / 2); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; return g; };
  const a = make(), b = make();
  const rect = (g, col, x, z, w, d) => { g.fillStyle = col; g.fillRect(x - w / 2, z - d / 2, w, d); };
  for (const f of fields) rect(a, '#00f', (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, f.x1 - f.x0, f.z1 - f.z0);
  a.filter = 'blur(2px)';
  // Terra battuta attorno alle case, aia della mandi, riva dello stagno.
  for (const h of houses) rect(a, '#800', h.x, h.z, 15, 15);
  rect(a, '#a00', PLACES.haveli.x, PLACES.haveli.z, 15, 19); rect(a, '#b00', PLACES.mandi.x, PLACES.mandi.z, 34, 40);
  rect(a, '#c00', 85, 24, 9, 17); rect(a, '#a00', 88, 46, 4, 12);
  a.fillStyle = '#c00'; a.beginPath(); a.ellipse(POND.x, POND.z, POND.rx + 4, POND.rz + 4, 0, 0, 7); a.fill();
  a.beginPath(); a.arc(0, 0, 11, 0, 7); a.fill();
  a.beginPath(); a.arc(27, -90, 14, 0, 7); a.fill();
  a.beginPath(); a.arc(-67, -43, 6.8, 0, 7); a.fill();   // chhauni: terra battuta
  rect(a, '#c00', CANAL.x, 0, CANAL.w + 6, WORLD);
  for (const s of spots) if (s.model) { const [w, d] = { akhara: [11, 11], bhatta: [30, 22], kabaddi: [14, 11], dhaba: [16, 15], school: [20, 13], gur: [15, 13], dairy: [20, 11], bus: [8, 7], khuh: [7, 7] }[s.id] ?? [4, 4]; rect(a, s.id === 'akhara' || s.id === 'bhatta' ? '#d00' : '#900', s.x, s.z, s.rot & 1 ? d : w, s.rot & 1 ? w : d); }
  for (const r of roads) {
    const [g, col] = r.kind === 'asphalt' ? [b, '#f00'] : r.kind === 'brick' ? [a, '#0f0'] : [a, '#e00'];
    const line = w => { g.lineWidth = w; g.beginPath(); r.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); };
    g.strokeStyle = col; line(r.w);
    if (r.kind !== 'dirt') { a.strokeStyle = '#600'; a.lineWidth = r.w + 3; a.beginPath(); r.pts.forEach((p, i) => a[i ? 'lineTo' : 'moveTo'](...p)); a.stroke(); }
  }
  a.fillStyle = '#0f0'; a.beginPath(); a.arc(0, 0, 8, 0, 7); a.fill();
  rect(a, '#0f0', PLACES.gurdwara.x, PLACES.gurdwara.z + 9.5, 20, 6); rect(a, '#0f0', PLACES.gurdwara.x - 2.5, PLACES.gurdwara.z, 27, 21);
  b.filter = 'blur(3px)'; b.fillStyle = '#0f0'; b.beginPath(); b.ellipse(POND.x, POND.z, POND.rx + 1, POND.rz + 1, 0, 0, 7); b.fill();
  rect(b, '#0a0', 85.6, 26.6, 5.5, 4);
  return [a, b];
}

async function textureArray(kind, srgb, size = 1024) {
  const g = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(size * size * 4 * LAYERS.length);
  const imgs = await Promise.all(LAYERS.map(([id]) => loadBitmap(`textures/${id}/${kind}.jpg`)));
  imgs.forEach((img, i) => { g.drawImage(img, 0, 0, size, size); data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); });
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`;

export async function createGround(farm) {
  const [[a, b], diff, nor] = await Promise.all([paintMasks(), textureArray('diff', true), textureArray('nor', false)]);
  const canvasTex = g => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.anisotropy = 4; return t; };
  const fieldTex = new THREE.DataTexture(farm.cells, FIELD.w, FIELD.h, THREE.RGBAFormat);
  fieldTex.magFilter = fieldTex.minFilter = THREE.LinearFilter; fieldTex.needsUpdate = true;
  const stamps = soilStamps(farm.cells), ageTex = new THREE.DataTexture(stamps.times, FIELD.w, FIELD.h, THREE.RedFormat, THREE.FloatType);   // R32F: ora dell'aratura per cella
  ageTex.needsUpdate = true;
  const uniforms = {
    tDiff: { value: diff }, tNor: { value: nor }, mA: { value: canvasTex(a) }, mB: { value: canvasTex(b) }, mF: { value: fieldTex }, mT: { value: ageTex },
    uField: { value: new THREE.Vector4(FIELD.x, FIELD.z, FIELD.w, FIELD.h) },
    uGreen: { value: 0 }, uDry: { value: 0 }, uWet: sky.uWet, uTime: sky.uTime,
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      varying vec3 vW; uniform sampler2DArray tDiff,tNor; uniform sampler2D mA,mB,mF,mT; uniform vec4 uField; uniform float uGreen,uDry,uWet,uTime;
      ${NOISE}
      float clodH(vec2 p){ return vnoise(p*6.3)*.65 + vnoise(p*15.7+3.1)*.35; }
      const float SC[7] = float[7](${LAYERS.map(l => (1 / l[1]).toFixed(4)).join(',')});`)
      .replace('#include <map_fragment>', /* glsl */`
      vec2 P = vW.xz; vec2 dx = dFdx(P), dy = dFdy(P);
      float n1 = vnoise(P*.9), n2 = vnoise(P*.13), n3 = vnoise(P*3.7), n4 = vnoise(P*.021+7.);
      vec2 mu = (P + (vec2(n1,n3)-.5)*.9)/${WORLD}. + .5;
      bool inside = all(greaterThan(mu,vec2(0.))) && all(lessThan(mu,vec2(1.)));
      vec3 A = inside ? texture(mA,mu).rgb : vec3(0.,0.,1.); vec3 B = inside ? texture(mB,mu).rgb : vec3(0.);
      float w[7]; for(int i=0;i<7;i++) w[i]=0.;
      float brk = smoothstep(.35,.6,A.g + (n3-.5)*.25), asp = smoothstep(.35,.6,B.r + (n3-.5)*.3);
      float dirt = smoothstep(.2,.62,A.r + (n1-.5)*.35 + (n2-.5)*.2);
      float soil = smoothstep(.4,.6,A.b);
      float rest = 1.;
      w[4]=asp; rest-=asp; w[2]=brk*rest; rest-=w[2]; w[1]=dirt*rest; rest-=w[1]; w[3]=soil*rest; rest-=w[3];
      w[6]=rest*smoothstep(.45,.7,n2*.6+n1*.4+uDry*.12); w[0]=rest-w[6];
      vec2 fu = (P-uField.xy)/uField.zw; float wet = B.g*.8, till=0., sown=0., fresh=0., cut=0., inF=0.;
      if(all(greaterThan(fu,vec2(0.))) && all(lessThan(fu,vec2(1.)))) {
        vec2 fj = (fu*uField.zw + (vec2(n1,n3)-.5)*.8)/uField.zw; vec4 F = texture(mF,fj);
        till = smoothstep(.35,.65,F.r); sown = smoothstep(.35,.65,F.b); wet = smoothstep(.3,.7,F.g); cut = smoothstep(.35,.65,F.a); inF = 1.;
        fresh = till*(1.-sown)*(1.-smoothstep(0.,${SETTLE}.,uTime - texture(mT,fj).r));   // zolle appena girate -> terra fine
        for(int i=0;i<7;i++) w[i]=0.; w[5]=1.-till; w[3]=till;
      }
      vec3 alb = vec3(0.), nm = vec3(0.);
      for(int i=0;i<7;i++) if(w[i]>.01){ float s=SC[i];
        vec3 c = textureGrad(tDiff,vec3(P*s,float(i)),dx*s,dy*s).rgb;
        float s2 = s*.27; vec3 c2 = textureGrad(tDiff,vec3(P.yx*s2+.37,float(i)),dx.yx*s2,dy.yx*s2).rgb;   // seconda scala: nasconde la ripetizione
        c = mix(c,c2,i==2||i==4 ? .18 : .42);
        if(i==4) c = vec3(dot(c,vec3(.33)))*vec3(1.35,1.3,1.22)*1.5;
        if(i==0) c = mix(c*vec3(1.5,1.45,1.3), c*vec3(1.9,1.5,.95), clamp(uDry*.6+(n2-.5)*.6,0.,1.));
        if(i==1) c *= .92; if(i==5) c *= vec3(1.45,1.22,.86); if(i==6) c *= vec3(.62,.56,.42);
        alb += c*w[i];
        nm += (textureGrad(tNor,vec3(P*s,float(i)),dx*s,dy*s).xyz*2.-1.)*w[i]; }
      alb = mix(alb, alb*vec3(.55,.95,.35)*1.25, w[3]*uGreen*(1.-till));
      // Stati della terra: dura/stoppie -> arata a zolle -> assestata e livellata (sohaga) -> file della seminatrice; bagnata = fango.
      float fp = P.y*(sown>.5 ? 31.4 : 17.95); fp += (n1-.5)*1.6;            // solchi lungo x
      float fade = 1.-smoothstep(12.,45.,length(vViewPosition)), rid = sin(fp)*.5+.5;   // rid: 1 cresta, 0 fondo del solco
      float ra = till*(1.-sown*.6)*mix(.5,1.,fresh)*(1.-wet*.45);              // altezza dei solchi: si spianano assestandosi, seminando, bagnandosi
      float ca = (fresh*1.1 + till*(1.-sown)*.3 + sown*.1)*fade, c0 = .5;      // zolle
      if(ca>.01){ c0 = clodH(P); float e=.04; nm.x -= (clodH(P+vec2(e,0.))-c0)/e*ca*.05; nm.y += (clodH(P+vec2(0.,e))-c0)/e*ca*.05; }   // bump da gradiente del rumore
      nm.y += cos(fp)*ra*.75*fade;
      alb *= 1. - ra*.3*(1.-rid)*(.4+.6*fade) - ca*.3*(1.-c0);                // ombra nei solchi e tra le zolle
      alb *= mix(1., .7, fresh*(1.-wet));                                      // terra appena girata: scura e umida, schiarisce asciugando
      alb = mix(alb, alb*1.2+.02, till*(1.-fresh)*(1.-wet)*rid*.35);            // polvere sulle creste della terra lavorata
      float hard = inF*(1.-till), ck = smoothstep(.05,0.,abs(vnoise(P*1.7)-.5)) + .6*smoothstep(.04,0.,abs(vnoise(P*4.3+9.)-.5));
      alb *= (1.+hard*.08) * (1. - hard*(1.-wet*.7)*ck*.35*fade);              // crosta crepata della terra non lavorata
      float stalk = smoothstep(.72,.95,sin(P.y*31.4+n1)*.5+.5)*smoothstep(.35,.6,vnoise(P*vec2(3.,9.)));
      alb = mix(alb, vec3(.55,.46,.28)*(.75+.5*n3), cut*(.25+.45*stalk*fade));   // stoppie dopo la mietitura
      alb *= .82 + .3*n2 + .14*(n4-.5);
      wet = max(wet, uWet*(.55+.45*(w[1]+w[2]+w[3]+w[4]+w[5])));
      alb = mix(alb, alb*vec3(.62,1.22,.5), (w[0]+w[6])*(1.-uDry)*.62*(.5+.5*n2));                    // prato vivo
      alb *= 1. - .5*wet;
      float puddle = wet*smoothstep(.42,.62,mix(n1*.45+n2*.55+wet*.13, n2*.6+(1.-rid)*ra*.7-.05, inF));   // nel khet: fango, l'acqua resta solo nei solchi (la lama d'acqua vera è la khala)
      nm = mix(nm, vec3(0.,0.,1.), puddle*.94);
      diffuseColor.rgb = alb; float shine = max(puddle, wet*w[4]*.55);`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.-.9*shine;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.96,.55,wet), .07, puddle);')
      .replace('#include <normal_fragment_maps>', `
      nm = normalize(nm + vec3(0.,0.,1e-3)); vec3 wn = normalize(vec3(nm.x, nm.z*1.15, -nm.y));
      vec3 gN = inverseTransformDirection(normal, viewMatrix);
      normal = normalize((viewMatrix*vec4(normalize(wn + vec3(gN.x,0.,gN.z)*1.5),0.)).xyz);`);
  };
  // Zona vicina con vertici fitti (stagno, canaletta), più una cornice piatta fino all'orizzonte.
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, 400, 400).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const near = splitGrid(geo, 400, 16).map(g => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; });   // pezzi da 40 m: fuori vista non si disegnano; quelli piatti uniti in uno
  const far = new THREE.Mesh(new THREE.RingGeometry(WORLD / 2, 2600, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), mat);
  const outer = new THREE.Shape([[-2600, -2600], [2600, -2600], [2600, 2600], [-2600, 2600]].map(q => new THREE.Vector2(...q)));
  const half = WORLD / 2; outer.holes.push(new THREE.Path([[-half, -half], [-half, half], [half, half], [half, -half]].map(q => new THREE.Vector2(...q))));
  far.geometry = new THREE.ShapeGeometry(outer).rotateX(-Math.PI / 2);
  const group = new THREE.Group(); group.add(...near, far);

  const da = a.getImageData(0, 0, RES, RES).data, db = b.getImageData(0, 0, RES, RES).data;
  /** Quanta erba può crescere in un punto (0-1). */
  function grassAt(x, z) {
    const i = Math.floor((x + WORLD / 2) * PX), j = Math.floor((z + WORLD / 2) * PX);
    if (i < 0 || j < 0 || i >= RES || j >= RES) return 0;
    const k = (j * RES + i) * 4;
    if (x > FIELD.x - 0.3 && x < FIELD.x + FIELD.w + 0.3 && z > FIELD.z && z < FIELD.z + FIELD.h) return 0;
    return Math.max(0, 1 - (da[k] * 1.3 + da[k + 1] * 3 + da[k + 2] * 3 + db[k] * 3 + db[k + 1] * 2) / 255);
  }
  /** Superficie sotto i piedi, per il suono dei passi. */
  function surfaceAt(x, z) {
    const i = Math.floor((x + WORLD / 2) * PX), j = Math.floor((z + WORLD / 2) * PX), k = (j * RES + i) * 4;
    if (sky.uWet.value > 0.5) return 'wet';
    return da[k + 1] > 90 || db[k] > 90 ? 'hard' : da[k] > 90 || da[k + 2] > 90 ? 'soil' : 'grass';
  }
  return { group, uniforms, grassAt, surfaceAt, updateField: () => { fieldTex.needsUpdate = true; if (stampTill(farm.cells, stamps, sky.uTime.value)) ageTex.needsUpdate = true; } };
}

/* Chioma dei campi lontani: una lastra all'altezza delle spighe che appare dove finiscono le piante vere. */
export function createCanopy() {
  const u = { uCol: { value: Array.from({ length: 8 }, () => new THREE.Color()) }, uH: { value: new Float32Array(8) } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float crop; uniform float uH[8]; varying float vC; varying vec3 vW; varying float vT;')
      .replace('#include <begin_vertex>', 'vC=crop; vT=position.y; vec3 transformed=vec3(position.x, position.y*uH[int(crop+.5)], position.z); vW=transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vC; varying vec3 vW; varying float vT; uniform vec3 uCol[8]; uniform float uH[8]; ${NOISE}`)
      .replace('#include <map_fragment>', /* glsl */`
      int ci=int(vC+.5); if(uH[ci]<.12) discard;
      float d=length(vViewPosition); if(d < 24. + 34.*h21(gl_FragCoord.xy*.37)) discard;
      vec2 q=vW.xz; float nn=vnoise(q*vec2(1.1,5.))*.5+vnoise(q*vec2(6.,9.))*.3+vnoise(q*.09)*.45;
      if(vT<.999){ float e=(q.x+q.y); float st=vnoise(vec2(e*13.,vT*3.)); nn=st*.7+vnoise(vec2(e*31.,vT*7.))*.5; if(vT>.72+.4*vnoise(vec2(e*17.,3.))) discard; }
      diffuseColor.rgb=uCol[ci]*(.55+.72*nn)*mix(.4,1.,vT);`)
      .replace('#include <normal_fragment_maps>', `float nd=vnoise(q*7.)-.5, ne=vnoise(q*7.+31.)-.5; normal=normalize((viewMatrix*vec4(normalize(vec3(nd*1.3,1.,ne*1.3)),0.)).xyz);`);
  };
  const pos = [], nor = [], crop = [], idx = [];
  const all = [...fields];
  // Campi oltre il mondo esplorabile, fino alla foschia.
  for (let x = -952; x < 950; x += 62) for (let z = -971; z < 950; z += 69) {
    if (x + 62 > -334 && x < 334 && z + 69 > -352 && z < 352) continue;
    const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    all.push({ x0: x + 1.5, x1: x + 60.5, z0: z + 1.5, z1: z + 67.5, crop: h < 0.68 ? CROPS.wheat : h < 0.85 ? CROPS.mustard : CROPS.fodder });
  }
  for (const f of all) {
    const n = pos.length / 3, c = [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]];
    for (const y of [0, 1]) for (const [x, z] of c) { pos.push(x, y, z); nor.push(0, 1, 0); crop.push(f.crop); }
    idx.push(n + 4, n + 6, n + 5, n + 4, n + 7, n + 6);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(n + i, n + 4 + i, n + 4 + j, n + i, n + 4 + j, n + j); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('crop', new THREE.Float32BufferAttribute(crop, 1)); g.setIndex(idx);
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.frustumCulled = false;
  return { mesh, set(cols, heights) { cols.forEach((c, i) => u.uCol.value[i].set(c)); u.uH.value.set(heights); }, recrop(f) { const i = fields.indexOf(f) * 8; for (let k = 0; k < 8; k++) g.attributes.crop.setX(i + k, f.crop); g.attributes.crop.needsUpdate = true; } };
}
