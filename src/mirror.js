import * as THREE from 'three';
import { MeshBasicNodeMaterial, RenderTarget } from 'three/webgpu';
import { reflector } from 'three/tsl';

/** Layer visto solo dal riflesso: il giocatore, la striscia della dastar e le luci. Lo sfondo è il cielo della scena. */
export const MIRROR_LAYER = 5;

/*  Lo specchio del veranda (vetro 0.42 x 0.62 di village.js) riflette davvero, ma solo mentre ci si lega il dastar:
    il vetro che riflette resta nascosto, così fuori dallo specchio non costa niente. */
export function makeMirror(scene, camera) {
  let pane = null; scene.traverse(o => { const p = o.geometry?.parameters; if (o.isMesh && p?.width === 0.42 && p.height === 0.62) pane = o; });
  if (!pane) return null;
  const r = reflector({ resolutionScale: 0.5 }), glass = new THREE.Mesh(pane.geometry, new MeshBasicNodeMaterial({ colorNode: r }));
  glass.position.z = 0.001; glass.visible = false; glass.add(r.target); pane.add(glass);
  const eye = r.reflector.getVirtualCamera(camera); eye.layers.set(MIRROR_LAYER);
  const tag = o => o?.traverse(c => c.layers.enable(MIRROR_LAYER));
  scene.traverse(o => { if (o.isLight) o.layers.enable(MIRROR_LAYER); });
  return {
    /** Mostra o nasconde il riflesso (le luci accese dopo il caricamento si aggiungono qui). */
    show(on) { glass.visible = on; if (on) scene.traverse(o => { if (o.isLight) o.layers.enable(MIRROR_LAYER); }); },
    /** Cosa compare nello specchio: da rifare mentre si guarda, perché dastar e baaj cambiano. */
    tag(...objs) { objs.forEach(tag); },
    /** Compila prima della partita le pipeline del passaggio del riflesso (render target senza MRT). */
    async warm(renderer, ...objs) { objs.forEach(tag); const rt = new RenderTarget(1, 1, { type: THREE.HalfFloatType }); renderer.setRenderTarget(rt); await renderer.compileAsync(scene, eye); renderer.setRenderTarget(null); rt.dispose(); }
  };
}
