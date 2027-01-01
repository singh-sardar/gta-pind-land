"""Open source vehicles (CC0, see CREDITS.md). Generates public/models/kit.glb from downloaded models: no procedural modelling here.
Usage: Blender -b --factory-startup -P tools/blender/kit.py -- <kenney_car_kit_glb_dir> <moto.glb> [out.glb] [preview_dir]

Sources (download them yourself into an empty folder, they are not kept in the repo):
- Kenney Car Kit 3.1, https://kenney.nl/assets/car-kit (CC0): "Models/GLB format/" with Textures/colormap.png (its race car is not used);
- "Cartoony Purple Motorcycle" by AliceCassie, https://poly.pizza/m/j20srJUjpB (CC0): the .glb.

Same contract as vehicles.py/traffic.py: front -Y in Blender (+Z in glTF), origin on the ground between the axles,
wheels <name>_wheel_fl/fr/rl/rr (or _f/_r on two wheels), driver at <name>_seat. Kenney cars are toys: body squashed
in width and height, wheels scaled uniformly so they stay round. Palette cells of the colormap pick the game's materials:
window cell -> kit_glass (dark and glossy: the Kenney bodies are closed shells, there is no cabin to see), headlight cell ->
headlight (village.js lights it at night). Everything else goes through the same procedural materials and bake as traffic.py:
real paint colours, dust low on the body, worn edges, rubber tyres.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, re
from mathutils import Matrix, Vector as V
import vehicles as veh
from vehicles import empty, parent_to, select, total, export, ROOT
from traffic import lens

# name: (Kenney file, size, width factor, height factor, seat as in vehicles.empty: x right, y forward; right-hand drive, paint)
# Paint as on Punjab roads: maroon for the Adda show-off, white for the NRI SUV, silver for the school van, white for the shop goods van.
CARS = {
    'sports': ('sedan-sports', 1.7, .85, .80, (.36, -.20, .60), ((.16, .012, .018), .22, .35)),
    'suv': ('suv', 1.7, .85, .85, (.40, -.27, .82), ((.60, .60, .58), .30, .55)),
    'van': ('van', 1.75, .82, .90, (.40, .55, .86), ((.34, .345, .35), .28, .6)),
    'delivery': ('delivery', 1.9, .80, .90, (.42, 1.07, 1.10), ((.56, .55, .50), .40, .8)),
}
WHEEL = .88    # Kenney tyres are toy-sized: smaller, and the body sits lower by the difference
CELL = {'glass': (1, 3), 'lamp': (3, 3), 'tail': (5, 3), 'trim': (13, 2)}   # (13, 2) is the hidden cabin floor   # colormap cells: 16 across, 4 down (glTF v from the top)


def imported(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    for o in new:   # bake every transform into the mesh, flat hierarchy (instanced wheels get their own mesh first)
        if o.type == 'MESH': o.data = o.data.copy(); o.data.transform(o.matrix_world)
    for o in new: o.parent = None; o.matrix_world = Matrix()
    for o in [o for o in new if o.type != 'MESH']: bpy.data.objects.remove(o)
    return [o for o in new if o.name in bpy.data.objects]


def palette(o):
    """Colour of the Kenney colormap under each face, and its cell."""
    img = next(n.image for m in o.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE'); w, h = img.size; px = img.pixels[:]
    uv = o.data.uv_layers.active.data; out = []
    for p in o.data.polygons:
        u = sum(uv[i].uv.x for i in p.loop_indices) / p.loop_total; v = sum(uv[i].uv.y for i in p.loop_indices) / p.loop_total
        k = (min(h - 1, int(v * h)) * w + min(w - 1, int(u * w))) * 4; out.append((px[k:k + 3], (int(u * 16), int((1 - v) * 4))))
    return out


def lib():
    M = veh.lib()
    return dict(M, glass=veh.plain('kit_glass', (.018, .022, .026), .12, 0), lamp=lens(), tail=veh.mat('kit_tail', (.30, .01, .008), .25, dust=.3),
                rim=veh.mat('kit_rim', (.40, .40, .40), .3, .9, dust=.7, rust=.05),
                trim=veh.mat('kit_trim', (.028, .028, .03), .6, dust=.85, wear=.2))


def role(rgb, cell):
    for k, c in CELL.items():
        if cell == c: return k
    hi, lo = max(rgb), min(rgb); l = sum(rgb) / 3
    return 'paint' if hi - lo > .18 or l > .6 else 'trim' if l < .34 else 'cast'   # colours and whites are the body, greys the plastic and the underbody


def dress(o, M, paint, wheel=False):
    """Kenney palette -> the game's procedural materials (dust low on the body, worn edges), baked afterwards like every vehicle."""
    roles = ['rubber' if sum(c) / 3 < .3 else 'rim' for c, _ in palette(o)] if wheel else [role(c, k) for c, k in palette(o)]
    M = dict(M, paint=paint); names = list(dict.fromkeys(roles)); me = o.data; me.materials.clear()
    for n in names: me.materials.append(M[n])
    me.polygons.foreach_set('material_index', [names.index(r) for r in roles])


def car(name, file, S, kx, ky, seat, coat, d):
    objs = imported(os.path.join(d, file + '.glb')); body = [o for o in objs if not re.match(r'wheel-(front|back)-(left|right)', o.name)]   # the SUV's spare wheel stays on the body
    wheels = [o for o in objs if o not in body]; M = lib(); col, rough, dust = coat
    paint = veh.mat(f'kit_{name}_paint', col, rough, .35 if col[0] < .4 else 0, dust=dust, wear=.25, wearcol=(.12, .10, .08)); veh.DENSITY[paint.name] = 1.1
    select(body); bpy.context.view_layer.objects.active = body[0]; bpy.ops.object.join(); b = bpy.context.object; b.name = name; b.data.name = name
    # Blender (x, y, z) = glTF (x, -z, y): Kenney fronts are glTF +Z, so already -Y here
    r0 = max(w.dimensions.z for w in wheels) / 2 * S * ky; drop = r0 * (1 - WHEEL)
    dress(b, M, paint); b.data.transform(Matrix.Translation((0, 0, -drop)) @ Matrix.Diagonal((S * kx, S, S * ky, 1)))
    for w in wheels:
        dress(w, M, paint, True)
        c = sum((V(p) for p in w.bound_box), V()) / 8; w.data.transform(Matrix.Translation(-c)); w.data.transform(Matrix.Diagonal((S * ky * WHEEL,) * 3 + (1,)))
        w.location = (c.x * S * kx, c.y * S, c.z * S * ky * WHEEL)
        k = w.name.split('.')[0].split('-'); w.name = w.data.name = f'{name}_wheel_{"f" if k[1] == "front" else "r"}{k[2][0]}'   # wheel-front-left -> _wheel_fl, back -> r
    mid(b, wheels); veh.bake([b, *wheels], name, 512); empty(name + '_seat', (seat[0], seat[1], seat[2] - drop), b); return b


def mid(b, wheels):
    """Origin halfway between the axles, as every other vehicle."""
    y = sum(w.location.y for w in wheels) / len(wheels); b.data.transform(Matrix.Translation((0, -y, 0)))
    for w in wheels: w.location.y -= y; parent_to(w, b)


def moto(path, name='superbike', S=2.0):
    """Single mesh: wheels found as loose parts, turned to face -Y, repainted black and maroon, baked like the others."""
    o = imported(path)[0]; o.name = o.data.name = name; o.data.transform(Matrix.Rotation(3.14159265, 4, 'Z') @ Matrix.Diagonal((S, S, S, 1)))
    M = lib(); paint = veh.mat('kit_bike_paint', (.17, .012, .016), .22, .3, dust=.35, wear=.2); veh.DENSITY[paint.name] = 1.2
    me = o.data; names = [m.name for m in me.materials]; new = {'DarkPurple': M['black'], 'LightPurple': paint, 'Yellow': M['lamp']}
    for i, n in enumerate(names): me.materials[i] = new[n.split('.')[0]]
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free()
    wheels = []
    for tag, y0 in (('f', -.298 * S), ('r', .403 * S)):   # wheel centres measured on the source mesh
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); seen, pick = set(), []
        for f0 in bm.faces:
            if f0 in seen: continue
            st, fs = [f0], []; seen.add(f0)
            while st:
                a = st.pop(); fs.append(a)
                for e in a.edges:
                    for q in e.link_faces:
                        if q not in seen: seen.add(q); st.append(q)
            c = sum((f.calc_center_median() for f in fs), V()) / len(fs)
            if abs(c.y - y0) < .05 * S and c.z < .2 * S and len(fs) > 200: pick = fs
        r = max(v.co.z for f in pick for v in f.verts) / 2; pk = {f.index for f in pick}
        w = bm.copy(); bmesh.ops.delete(bm, geom=pick, context='FACES'); bm.to_mesh(me); bm.free()
        w.faces.ensure_lookup_table(); bmesh.ops.delete(w, geom=[f for f in w.faces if f.index not in pk], context='FACES')
        wm = bpy.data.meshes.new(f'{name}_wheel_{tag}'); w.to_mesh(wm); w.free(); wo = bpy.data.objects.new(wm.name, wm); bpy.context.collection.objects.link(wo)
        wm.materials.append(M['rubber']); wm.materials.append(M['rim']); wm.polygons.foreach_set('material_index', [0 if names[p.material_index].startswith('Dark') else 1 for p in wm.polygons])
        wm.transform(Matrix.Translation((0, -y0, -r))); wo.location = (0, y0, r); wheels.append(wo)
    mid(o, wheels); veh.bake([o, *wheels], name, 512); empty(name + '_seat', (0, -.24, .86), o); return o


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; kdir, mpath = a[0], a[1]; out = a[2] if len(a) > 2 and a[2] else os.path.join(ROOT, 'public/models/kit.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    roots = [car(n, *spec, kdir) for n, spec in CARS.items()] + [moto(mpath)]
    bpy.context.view_layer.update()
    for r in roots:
        P = [q.matrix_world @ V(c) for q in [r, *r.children_recursive] if q.type == 'MESH' for c in q.bound_box]
        print('DIM', r.name, 'x', [round(min(p.x for p in P), 2), round(max(p.x for p in P), 2)], 'y(front-)', [round(min(p.y for p in P), 2), round(max(p.y for p in P), 2)], 'h', round(max(p.z for p in P), 2), 'tris', total(r))
    export(out, roots)
    if len(a) > 3 and a[3]:
        veh.STAGE = veh.stage()
        for r in roots:
            veh.only(r); k = 1.6 if r.name == 'delivery' else .6 if r.name == 'superbike' else 1.
            veh.shots(a[3], r.name, {'34': ((-4.2 * k - 1, -5.0 * k - 1, 2.2), (0, 0, .7), 45), 'side': ((-7.5 * k - 1, 0, 1.3), (0, 0, .8), 45), 'back': ((4 * k + 1, 5.2 * k + 1, 2.4), (0, 0, .8), 45)}, (460, 320))
