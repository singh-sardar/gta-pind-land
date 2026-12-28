# Asset contract (Blender → three.js game)

- Python scripts live in `tools/blender/<name>.py` and run with
  `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/<name>.py`. They rebuild the GLB from scratch.
- Output: `public/models/<name>.glb` (binary glTF, no Draco or meshopt). The .blend file is not needed.
- Units are metres. In glTF, Y is up and **the front faces +Z** (in Blender the front faces −Y). Origin on the ground, centred, transforms applied.
- One file can hold several objects: each top-level object has the requested name and is centred on the origin.
- **Few draw calls**: merge meshes by material. One object = one mesh with few materials, except for moving parts.
- **Materials**: do NOT embed images for photographic surfaces. Name the material `tex_<folder in public/textures>`, with an
  optional `__<variant>` suffix, and use UVs in metres (1 UV unit = 1 metre). The game assigns diff/nor/arm at the right scale.
  The material's Base Color is the tint (white = none). To preview, load the textures in the node, then unlink them before export.
- Simple materials (paint, metal, rubber): Principled with colour, metallic and roughness; any name.
- Custom textures (leaves, skin) are embedded in the GLB, 1024 px at most (faces 2048), with alpha in MASK mode.
- Shading: bevel sharp edges, smooth shading with correct normals, no bare cubes.
- Required check: render previews (EEVEE, ≤ 900 px) from 2–3 angles to a scratch folder, look at them and fix until believable.
- No brands, logos or trade names.
- Respect the culture: model dastars and the gurdwara with care.
