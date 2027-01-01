// Paints the ground masks once (src/masks.js paintMasks, ~16 s of canvas work) into public/ground-masks.bin, so the game only unpacks them.
// Runs before `npm run build` (prebuild); skips when the file already matches the map plan. The canvas needs a browser: it uses Electron.
// Usage: node tools/masks.mjs [--force]
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';
import { MASKS_KEY, PLANES, RES } from '../src/masks.js';

const root = fileURLToPath(new URL('..', import.meta.url)), file = root + 'public/ground-masks.bin', tmp = root + 'public/ground-masks.raw';
const key = f => { try { return gunzipSync(readFileSync(f)).readUInt32LE(0); } catch { return null; } };
if (!process.argv.includes('--force') && key(file) === MASKS_KEY) { console.log('masks: up to date'); process.exit(0); }
try {
  execFileSync(electron, [root + 'tools/masks-electron.cjs', tmp], { stdio: 'inherit', timeout: 300000 });
  const raw = readFileSync(tmp);
  if (raw.length !== 4 + PLANES.length * RES * RES || raw.readUInt32LE(0) !== MASKS_KEY) throw new Error(`bad output from Electron: ${raw.length} bytes, key ${raw.length > 3 && raw.readUInt32LE(0)}`);
  writeFileSync(file, gzipSync(raw, { level: 9 }));
  console.log(`masks: written ${file} (${(readFileSync(file).length / 1e6).toFixed(1)} MB)`);
} catch (e) {
  console.warn('masks: not rebuilt, the game will paint them at startup:', e.message);   // never fail the build for this
} finally {
  rmSync(tmp, { force: true });
}
