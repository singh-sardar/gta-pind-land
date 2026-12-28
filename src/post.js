import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/*  Pipeline: scena HDR (MSAA + profondità) → AO e luce volumetrica a mezza risoluzione → sfocatura
    → bagliore → composizione con riflessi screen-space, motion blur e color grading.
    Convenzione: l'alpha della scena è 1 - riflettività (scritta da acqua e terreno bagnato). */
const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const COMMON = /* glsl */`
  precision highp float; varying vec2 vUv;
  uniform sampler2D tDepth; uniform mat4 uInvProj,uInvView; uniform float uTime;
  float depthAt(vec2 u){ return texture2D(tDepth,u).x; }
  vec3 viewPos(vec2 u,float d){ vec4 p=uInvProj*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
const make = (fragmentShader, uniforms, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: COMMON + fragmentShader, uniforms, defines, depthTest: false, depthWrite: false }));
const target = (type = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

export class Post {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { renderer, scene, camera, sun, quality: 'high' });
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.main.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.half = target(); this.halfB = target(); this.glowA = target(); this.glowB = target();
    const shared = { tDepth: { value: this.main.depthTexture }, uInvProj: { value: camera.projectionMatrixInverse }, uInvView: { value: camera.matrixWorld }, uTime: { value: 0 } };
    this.shared = shared;

    this.aoPass = make(/* glsl */`
      uniform mat4 uProj; uniform vec2 uRes; uniform float uDensity,uFar;
      uniform highp sampler2DShadow tShadow; uniform mat4 uSM[2]; uniform vec4 uCascade[2]; uniform vec3 uSunView; uniform float uHasShadow;
      vec3 normalAt(vec2 u,vec3 p){ vec2 e=1./uRes;                    // sceglie il lato più vicino per non sbavare sui bordi
        vec3 r=viewPos(u+vec2(e.x,0.),depthAt(u+vec2(e.x,0.)))-p, l=p-viewPos(u-vec2(e.x,0.),depthAt(u-vec2(e.x,0.)));
        vec3 t=viewPos(u+vec2(0.,e.y),depthAt(u+vec2(0.,e.y)))-p, b=p-viewPos(u-vec2(0.,e.y),depthAt(u-vec2(0.,e.y)));
        return normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b)); }
      void main(){
        float d=depthAt(vUv); vec3 p=viewPos(vUv,d); float dist=length(p), noise=ign(gl_FragCoord.xy), ao=1.;
        if(d<1. && dist<70.){
          vec3 n=normalAt(vUv,p); float occ=0.; const int N=AO_N; float R=.85;
          for(int i=0;i<N;i++){ float fi=(float(i)+noise)/float(N), a=float(i)*2.3999632+noise*6.2831; float r=sqrt(fi)*R;
            vec2 o=vec2(cos(a),sin(a))*r*uProj[1][1]/max(-p.z,.5)*.5; o.x*=uRes.y/uRes.x;
            vec2 u=vUv+o; vec3 v=viewPos(u,depthAt(u))-p; float vv=dot(v,v);
            occ+=max(0.,dot(v,n)-.02-.004*dist)/(vv+.03)*smoothstep(R*R*2.2,0.,vv); }
          ao=clamp(1.-occ*1.5/float(N),0.,1.); ao=mix(ao,1.,smoothstep(40.,70.,dist)); }
        // Luce volumetrica: quanta aria illuminata attraversa lo sguardo, campionando la mappa delle ombre.
        float vol=0.;
        #ifdef VOLUMETRIC
        if(uHasShadow>.5){
          float L=min(d<1.?dist:uFar,uFar); vec3 dir=p/dist; const int S=VOL_N; float st=L/float(S);
          for(int i=0;i<S;i++){ vec3 q=dir*(float(i)+noise)*st; float z=-q.z; vec4 w=uInvView*vec4(q,1.);
            int c=z<uCascade[0].y?0:1; if(z>=uCascade[1].y){ vol+=st; continue; }
            vec4 s=c==0?uSM[0]*w:uSM[1]*w; vol+=texture(tShadow,vec3(s.xy,s.z-.0008))*st; }
          float mu=dot(dir,uSunView), g=.72; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.25;
          vol*=uDensity*(ph+.03); }
        #endif
        gl_FragColor=vec4(ao,vol,min(dist,900.),1.); }`,
    { ...shared, uProj: { value: camera.projectionMatrix }, uRes: { value: new THREE.Vector2() }, uDensity: { value: 0.01 }, uFar: { value: 110 }, tShadow: { value: null }, uSM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uCascade: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSunView: { value: new THREE.Vector3() }, uHasShadow: { value: 0 } }, { VOLUMETRIC: 1, AO_N: 12, VOL_N: 14 });

    this.blurPass = make(/* glsl */`
      uniform sampler2D tIn; uniform vec2 uStep;
      void main(){ vec4 c=texture2D(tIn,vUv); vec2 s=vec2(0.); float w=0.;
        for(int i=-3;i<=3;i++){ vec4 t=texture2D(tIn,vUv+uStep*float(i)); float k=exp(-float(i*i)*.16)*exp(-abs(t.z-c.z)*2.5/(1.+c.z*.12)); s+=t.xy*k; w+=k; }
        gl_FragColor=vec4(s/w,c.z,1.); }`, { ...shared, tIn: { value: null }, uStep: { value: new THREE.Vector2() } });

    this.glowPass = make(/* glsl */`
      uniform sampler2D tIn; uniform vec2 uStep; uniform float uCut;
      void main(){ vec3 s=vec3(0.); float w=0.;
        for(int i=-5;i<=5;i++){ float k=exp(-float(i*i)*.09); vec3 c=min(texture2D(tIn,vUv+uStep*float(i)).rgb,vec3(12.)); if(uCut>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-uCut)/max(l,1e-3); } s+=c*k; w+=k; }
        gl_FragColor=vec4(s/w,1.); }`, { ...shared, tIn: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } });

    this.finalPass = make(/* glsl */`
      uniform sampler2D tMain,tHalf,tGlow; uniform mat4 uProj,uView,uPrev; uniform vec2 uRes; uniform vec3 uSunCol;
      uniform float uBlur,uNear,uExposure,uSat,uContrast,uVig; uniform vec3 uLift,uGain;
      vec3 aces(vec3 x){ // curva RRT+ODT di Stephen Hill
        x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.); }
      vec4 ssr(vec3 p,vec3 n,float noise){
        vec3 r=reflect(normalize(p),n); if(r.z>.35) return vec4(0.); float t=.25+noise*.3, prev=0.;
        for(int i=0;i<26;i++){ vec3 q=p+r*t; vec4 c=uProj*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.||c.w<0.) break;
          float z=viewPos(u,depthAt(u)).z, dz=z-q.z;
          if(dz>0. && dz<.35+t*.16){ float a=prev,b=t; for(int j=0;j<5;j++){ float m=(a+b)*.5; vec3 k=p+r*m; vec4 e=uProj*vec4(k,1.); vec2 v=e.xy/e.w*.5+.5; if(viewPos(v,depthAt(v)).z>k.z){ b=m; u=v; } else a=m; }
            vec2 f=smoothstep(0.,.1,u)*smoothstep(1.,.9,u); return vec4(min(texture2D(tMain,u).rgb,vec3(4.)),f.x*f.y); }
          prev=t; t*=1.2; t+=.08; }
        return vec4(0.); }
      void main(){
        float d=depthAt(vUv), noise=ign(gl_FragCoord.xy); vec3 p=viewPos(vUv,d); float dist=length(p); vec4 px=texture2D(tMain,vUv); vec3 c=px.rgb;
        // Motion blur dal solo movimento della telecamera; il soggetto vicino resta nitido.
        if(uBlur>0.){ vec4 w=uInvView*vec4(p,1.); vec4 o=uPrev*w; vec2 vel=clamp((vUv-(o.xy/o.w*.5+.5))*uBlur,-.03,.03)*smoothstep(uNear,uNear+6.,dist);
          if(dot(vel,vel)*uRes.x*uRes.x>1.){ float k=1.; for(int i=1;i<8;i++){ vec2 u=vUv-vel*((float(i)-.5+noise)/7.-.5); if(length(viewPos(u,depthAt(u)))>uNear){ c+=texture2D(tMain,u).rgb; k++; } } c/=k; } }
        #ifdef SSR
        float refl=1.-px.a;
        if(refl>.02 && d<1.){ vec3 wn=normalize(vec3((fract(sin(dot(floor((uInvView*vec4(p,1.)).xz*14.),vec2(12.99,78.2)))*43758.5)-.5)*.02,1.,.0)); vec3 n=(uView*vec4(wn,0.)).xyz;
          vec4 s=ssr(p,n,noise); float f=.12+.88*pow(1.-max(0.,dot(-normalize(p),n)),4.); c=mix(c,s.rgb,s.a*refl*f*exp(-dist*.012)); }
        #endif
        vec4 h=texture2D(tHalf,vUv); c*=mix(1.,h.r,.85); c+=uSunCol*h.g; c+=texture2D(tGlow,vUv).rgb*.22;
        c=aces(c*uExposure);
        // Color grading: contrasto attorno al grigio medio, ombre/luci tinte, saturazione.
        c=pow(max(c,0.),vec3(1./2.2)); c=(c-.45)*uContrast+.45; float l=dot(c,vec3(.2126,.7152,.0722)); c+=uLift*(1.-l)*(1.-l); c*=mix(vec3(1.),uGain,smoothstep(.2,1.,l)); c=mix(vec3(l),c,uSat);
        vec2 q=vUv-.5; c*=1.-uVig*smoothstep(.2,.85,dot(q,q)*2.2); c+=(noise-.5)*.012;
        gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
    { ...shared, tMain: { value: this.main.texture }, tHalf: { value: this.half.texture }, tGlow: { value: this.glowA.texture }, uProj: { value: camera.projectionMatrix }, uView: { value: camera.matrixWorldInverse }, uPrev: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uSunCol: { value: new THREE.Color() }, uBlur: { value: 0.5 }, uNear: { value: 5 }, uExposure: { value: 1 }, uSat: { value: 1.08 }, uContrast: { value: 1.06 }, uVig: { value: 0.2 }, uLift: { value: new THREE.Color(0, 0, 0) }, uGain: { value: new THREE.Color(1, 1, 1) } }, { SSR: 1 });
    this.vp = new THREE.Matrix4(); this.fresh = true;
  }
  setQuality(q) {
    this.quality = q; const hi = q === 'high', low = q === 'low';
    const a = this.aoPass.material, f = this.finalPass.material;
    if (low) { delete a.defines.VOLUMETRIC; delete f.defines.SSR; } else { a.defines.VOLUMETRIC = 1; f.defines.SSR = 1; }
    a.defines.AO_N = hi ? 12 : low ? 5 : 7; a.defines.VOL_N = hi ? 14 : 8;
    a.needsUpdate = f.needsUpdate = true; this.main.samples = hi ? 4 : 2; this.halfScale = hi ? 2 : 3; this.main.dispose();
  }
  resize(w, h) {
    this.main.setSize(w, h); const k = this.halfScale ?? 2, hw = Math.ceil(w / k), hh = Math.ceil(h / k), gw = Math.ceil(w / 6), gh = Math.ceil(h / 6);
    for (const t of [this.half, this.halfB]) t.setSize(hw, hh); for (const t of [this.glowA, this.glowB]) t.setSize(gw, gh);
    this.aoPass.material.uniforms.uRes.value.set(hw, hh); this.finalPass.material.uniforms.uRes.value.set(w, h); this.fresh = true;
  }
  /** look: { exposure, sat, contrast, lift, gain, density, sunColor, nearBlur, blur } */
  render(look, time) {
    const { renderer: r, camera, sun } = this, A = this.aoPass.material.uniforms, F = this.finalPass.material.uniforms;
    camera.updateMatrixWorld(); this.shared.uTime.value = time;
    // Fuori da 'high' le ombre si ridisegnano un fotogramma sì e uno no.
    this.n = (this.n ?? 0) + 1; sun.shadow.autoUpdate = this.quality === 'high'; if (this.n % 2) sun.shadow.needsUpdate = true;
    r.setRenderTarget(this.main); r.clear(); r.render(this.scene, camera);
    const sh = sun.shadow, map = sh.map?.depthTexture;
    A.uHasShadow.value = map && this.quality !== 'low' ? 1 : 0;
    if (map) { A.tShadow.value = map; for (let i = 0; i < 2; i++) { A.uSM.value[i].copy(sh.getMatrix(i)); A.uCascade.value[i].copy(sh._cascadeData[i]); } }
    A.uSunView.value.copy(sun.position).normalize().transformDirection(camera.matrixWorldInverse); A.uDensity.value = look.density;
    r.setRenderTarget(this.half); this.aoPass.render(r);
    const B = this.blurPass.material.uniforms, G = this.glowPass.material.uniforms, { width: hw, height: hh } = this.half, { width: gw, height: gh } = this.glowA;
    B.tIn.value = this.half.texture; B.uStep.value.set(1 / hw, 0); r.setRenderTarget(this.halfB); this.blurPass.render(r);
    B.tIn.value = this.halfB.texture; B.uStep.value.set(0, 1 / hh); r.setRenderTarget(this.half); this.blurPass.render(r);
    G.tIn.value = this.main.texture; G.uCut.value = 1.6; G.uStep.value.set(1.4 / gw, 0); r.setRenderTarget(this.glowB); this.glowPass.render(r);
    G.tIn.value = this.glowB.texture; G.uCut.value = 0; G.uStep.value.set(0, 1.4 / gh); r.setRenderTarget(this.glowA); this.glowPass.render(r);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.fresh) { F.uPrev.value.copy(this.vp); this.fresh = false; }
    F.uExposure.value = look.exposure; F.uSat.value = look.sat; F.uContrast.value = look.contrast; F.uLift.value.copy(look.lift); F.uGain.value.copy(look.gain); F.uSunCol.value.copy(look.sunColor); F.uNear.value = look.nearBlur; F.uBlur.value = look.blur;
    r.setRenderTarget(null); this.finalPass.render(r);
    F.uPrev.value.copy(this.vp);
  }
}
