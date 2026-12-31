// Shrinks public/models/*.glb in place: lossless meshopt geometry/animation, textures to KTX2 (ETC1S colour/occlusion, UASTC normals).
// KTX2 needs KTX-Software 4.4+ (the `ktx` command, github.com/KhronosGroup/KTX-Software); the game transcodes it with KTX2Loader.
// Usage: node tools/models.mjs [file.glb ...]        (no args = every public/models/*.glb)
//        node tools/models.mjs --decode in.glb out.glb   (plain copy for tools that parse the GLB by hand)
// Idempotent: the Blender scripts call it after every export.
//
// Deliberately NOT done, because the game reads the geometry as it is:
// - quantize: positions must stay Float32 in model space (cloth.js shader, village.js bake/merge, things.js dent, meshlets.js cards);
// - weld / reorder / simplify / join: meshlets.js thinCards needs the 4-vertex card layout, names are looked up by code.
import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Mode, toktx } from '@gltf-transform/cli';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const args = process.argv.slice(2);

if (args[0] === '--decode') {
  const doc = await io.read(args[1]);
  doc.getRoot().listExtensionsUsed().find(e => e.extensionName === EXTMeshoptCompression.EXTENSION_NAME)?.dispose();
  await io.write(args[2], doc);
  process.exit(0);
}

const dir = fileURLToPath(new URL('../public/models/', import.meta.url));
const files = args.length ? args : readdirSync(dir).filter(f => f.endsWith('.glb')).map(f => dir + f);
for (const file of files) {
  const before = statSync(file).size, doc = await io.read(file);
  await doc.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE] }),   // materials/meshes keep their own instances and names
    prune({ keepLeaves: true, keepAttributes: true, keepExtras: true, keepSolidTextures: true, keepIndices: true }),   // UVs without a texture get photo materials at runtime
    resample(),
    textureCompress({ encoder: sharp, targetFormat: 'png', formats: /webp/ }),   // older packs used WebP: ktx reads only PNG/JPEG
    // GPU memory ~1/6 of the decoded JPEG/PNG, about the same download. ETC1S blurs normals, so those get UASTC.
    toktx({ encoder: sharp, mode: Mode.ETC1S, quality: 255, compression: 4, slots: /^(?!normalTexture$)/ }),
    toktx({ encoder: sharp, mode: Mode.UASTC, level: 2, zstd: 18, slots: /^normalTexture$/ }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });   // QUANTIZE = no lossy filters
  await io.write(file, doc);
  console.log(`${file.split('/').pop()}: ${(before / 1e6).toFixed(2)} -> ${(statSync(file).size / 1e6).toFixed(2)} MB`);
}
