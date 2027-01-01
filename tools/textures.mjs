// Compresses the photo textures assets-src/textures/<id>/{diff,nor,arm}.jpg into public/textures/<id>/*.ktx2 (skips up-to-date ones),
// and copies three's Basis transcoder into public/basis for KTX2Loader (works offline in Electron).
// Usage: npm run textures   (needs KTX-Software 4.4+: the `ktx` command, github.com/KhronosGroup/KTX-Software)
// ETC1S for albedo/ARM: same download as the JPEGs, ~1/8 of the GPU memory. UASTC for normals: ETC1S blurs them.
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), src = root + 'assets-src/textures/', dst = root + 'public/textures/';
const ETC1S = ['--encode', 'basis-lz', '--qlevel', '255', '--clevel', '4'];
const ARGS = {
  diff: ['--format', 'R8G8B8_SRGB', ...ETC1S],
  arm: ['--format', 'R8G8B8_UNORM', '--assign-tf', 'linear', ...ETC1S],
  nor: ['--format', 'R8G8B8_UNORM', '--assign-tf', 'linear', '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '1', '--zstd', '18'],
};
const mtime = f => { try { return statSync(f).mtimeMs; } catch { return 0; } };

let n = 0;
const BAKED = ['medieval_red_brick', 'painted_metal_shutter', 'patterned_clay_plaster', 'rectangular_facade_tiles', 'reed_roof_04', 'terrazzo_tiles', 'weathered_planks'];   // only baked into buildings.glb by Blender, never loaded by the game
for (const id of readdirSync(src)) {
  if (BAKED.includes(id)) continue;
  for (const kind in ARGS) {
    const i = `${src}${id}/${kind}.jpg`, o = `${dst}${id}/${kind}.ktx2`;
    if (!mtime(i) || mtime(o) > mtime(i)) continue;
    mkdirSync(dst + id, { recursive: true });
    execFileSync('ktx', ['create', ...ARGS[kind], '--generate-mipmap', i, o], { stdio: 'inherit' });   // all 1024², same layout: ground.js stacks them into one array
    n++;
  }
}
const basis = root + 'node_modules/three/examples/jsm/libs/basis/';
mkdirSync(root + 'public/basis', { recursive: true });
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) copyFileSync(basis + f, root + 'public/basis/' + f);
console.log(`textures: ${n} encoded`);
