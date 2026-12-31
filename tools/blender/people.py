"""Personaggi del pind -> public/models/people.glb
Uso:  Blender -b --factory-startup -P tools/blender/people.py [-- player bapu ...]   (vuoto = tutti)
Serve assets-src/mpfb/{mpfb.zip,system_assets.zip} (scompattati in assets-src/mpfb al primo avvio)."""
import bpy, bmesh, sys, os, json, math, struct, subprocess, zipfile, hashlib
import numpy as np
from mathutils import Vector, Matrix, Quaternion, noise, kdtree
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MP = os.path.join(ROOT, 'assets-src/mpfb')
OUT = os.environ.get('PEOPLE_OUT', os.path.join(ROOT, 'public/models/people.glb'))
SYS = os.path.join(MP, 'sys')
USER = os.path.join(MP, 'blender-user')

# --factory-startup ignora la cartella utente: rilancio con le risorse locali del progetto
if os.environ.get('BLENDER_USER_RESOURCES') != USER:
    env = dict(os.environ, BLENDER_USER_RESOURCES=USER)
    if not os.path.isdir(os.path.join(USER, 'extensions/user_default/mpfb')):
        os.makedirs(USER, exist_ok=True)
        subprocess.run([bpy.app.binary_path, '-b', '--command', 'extension', 'install-file', '-r', 'user_default',
                        '--enable', os.path.join(MP, 'mpfb.zip')], env=env, check=True)
    if not os.path.isdir(SYS):
        zipfile.ZipFile(os.path.join(MP, 'system_assets.zip')).extractall(SYS)
    a = sys.argv[sys.argv.index('--'):] if '--' in sys.argv else []
    sys.exit(subprocess.run([bpy.app.binary_path, '-b', '-P', os.path.abspath(__file__), *a], env=env).returncode)

bpy.ops.wm.read_homefile(use_empty=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

bpy.context.scene.render.fps = 30
rng = np.random.default_rng(7)
srgb = lambda *c: tuple((x/255/12.92 if x/255 <= .04045 else ((x/255+.055)/1.055)**2.4) for x in c)
smooth = lambda a, b, x: (lambda t: t*t*(3-2*t))(min(1, max(0, (x-a)/(b-a))))

# ------------------------------------------------------------------ personaggi
PB = (.12, .80, .08)
SK = '%s/%s_lightskinned_%s_diffuse.png'
YAAR = dict(sex=1, age=.5, muscle=.5, weight=.40, seed=3, race=(.25, .70, .05), skin='young_caucasian_male2/young_lightskinned_male_diffuse2.png', tone=(198, 146, 108), targets={'nose/nose-hump-incr': .15, 'head/head-oval': .5, 'nose/nose-scale-horiz-decr': .2})
P = {
 'player': dict(bare=True, sex=1, age=.5, muscle=.62, weight=.44, h=1.80, seed=1, race=(.12, .80, .08), skin='young_caucasian_male/young_lightskinned_male_diffuse.png',
    tone=(202, 150, 112), brow='eyebrow010', beard=dict(color=(23, 18, 16), n=900, chin=.048, jaw=.026, cheek=.014),
    kurta=(232, 220, 192), pajama=(238, 232, 215), hem=.52, sleeve=.30, skin_tris=11600, atlas=2048,
    targets={'nose/nose-hump-incr': .35, 'nose/nose-scale-vert-incr': .25, 'eyebrows/eyebrows-trans-down': .2, 'chin/chin-width-incr': .2}),
 'player_f': dict(sex=0, age=.48, muscle=.48, weight=.42, h=1.67, seed=12, race=PB, skin='young_caucasian_female2/young_lightskinned_female_diffuse2.png', tone=(205, 155, 117), beard=None, hair=(20, 15, 13), atlas=2048, skin_tris=10500, shoe=(140, 44, 48),
    kurta=(1, 1, 1), pajama=(1, 1, 1), hem=.54, targets={'head/head-oval': .5, 'eyes/l-eye-scale-incr': .35, 'eyes/r-eye-scale-incr': .35}),
 'bapu': dict(sex=1, age=.82, muscle=.42, weight=.66, h=1.74, seed=2, race=PB, skin=SK % ('old_caucasian_male', 'old', 'male'), tone=(182, 130, 94),
    beard=dict(color=(226, 222, 214), n=470, chin=.085, jaw=.045, cheek=.018), kurta=(240, 238, 230), pajama=(240, 238, 230), hem=.51, vest=(134, 104, 74), dastar=('patiala', (212, 210, 202), (150, 40, 40)),
    targets={'nose/nose-hump-incr': .5, 'nose/nose-scale-vert-incr': .4, 'nose/nose-volume-incr': .3}),
 'yaar': dict(YAAR, h=1.77, beard=dict(color=(26, 20, 17), n=430, chin=.045, jaw=.026, cheek=.012), kurta=(126, 178, 214), pajama=(236, 236, 230), hem=.54, dastar=('morni', (28, 40, 84), (190, 60, 40))),
 'bebe': dict(sex=0, age=.78, muscle=.4, weight=.66, h=1.58, seed=4, race=PB, skin=SK % ('old_caucasian_female', 'old', 'female'), tone=(186, 134, 98), beard=None, hair=(150, 146, 142),
    kurta=(150, 92, 110), pajama=(226, 214, 200), hem=.48, chunni=(232, 218, 205), salwar=True, placket=.18, shoe=(92, 40, 34), targets={'nose/nose-hump-incr': .3}),
 'arhtiya': dict(sex=1, age=.69, muscle=.42, weight=.78, h=1.73, seed=5, race=PB, skin=SK % ('middleage_caucasian_male', 'middleage', 'male'), tone=(188, 136, 99),
    beard=dict(color=(40, 34, 31), grey=.3, n=430, chin=.055, jaw=.030, cheek=.012), kurta=(222, 214, 196), pajama=(228, 222, 208), hem=.51, vest=(46, 42, 44), dastar=('patiala', (98, 24, 36), (200, 180, 150)),
    targets={'nose/nose-volume-incr': .4, 'head/head-fat-incr': .4, 'nose/nose-hump-incr': .3}),
 'kisaan': dict(sex=1, age=.61, muscle=.58, weight=.32, h=1.75, seed=6, race=PB, skin=SK % ('middleage_caucasian_male', 'middleage', 'male'), tone=(166, 114, 78), sleeve=.30,
    beard=dict(color=(34, 28, 25), grey=.08, n=430, chin=.050, jaw=.028, cheek=.012), kurta=(150, 158, 140), pajama=(206, 198, 178), hem=.55, dastar=('parna', (214, 142, 48), None), targets={'nose/nose-hump-incr': .4, 'cheek/l-cheek-bones-incr': .5, 'cheek/r-cheek-bones-incr': .5}),
 'kudi': dict(sex=0, age=.47, muscle=.45, weight=.42, h=1.64, seed=7, race=PB, skin=SK % ('young_caucasian_female', 'young', 'female'), tone=(204, 154, 116), beard=None, hair=(22, 17, 15), zari=True,
    kurta=(206, 44, 112), pajama=(238, 178, 40), hem=.50, chunni=(244, 186, 52), salwar=True, placket=.16, shoe=(150, 62, 40), targets={'head/head-oval': .4, 'eyes/l-eye-scale-incr': .3, 'eyes/r-eye-scale-incr': .3}),
 'chachi': dict(sex=0, age=.65, muscle=.42, weight=.64, h=1.60, seed=8, race=PB, skin=SK % ('middleage_caucasian_female', 'middleage', 'female'), tone=(192, 140, 102), beard=None, hair=(34, 28, 26),
    kurta=(34, 128, 124), pajama=(222, 226, 214), hem=.47, chunni=(196, 92, 66), salwar=True, placket=.18, shoe=(70, 40, 30), targets={'head/head-round': .4}),
 'sevadar': dict(sex=1, age=.79, muscle=.42, weight=.46, h=1.76, seed=9, race=PB, skin=SK % ('old_caucasian_male', 'old', 'male'), tone=(182, 130, 94),
    beard=dict(color=(206, 202, 196), n=520, chin=.125, jaw=.065, cheek=.020), kurta=(244, 243, 238), pajama=(244, 243, 238), hem=.50, dastar=('patiala', (22, 34, 84), (232, 140, 30)), targets={'nose/nose-hump-incr': .2, 'head/head-rectangular': .3}),
 'munda': dict(sex=1, age=.41, muscle=.45, weight=.36, h=1.71, seed=10, race=PB, skin=SK % ('young_caucasian_male', 'young', 'male'), tone=(192, 138, 99), sleeve=-.42, tee=True, slit=False, grow=-.05, leg_w=.056,
    beard=dict(color=(30, 24, 21), n=38, chin=.01, jaw=.01, cheek=.01, only_m=True), kurta=(172, 48, 42), pajama=(44, 52, 72), hem=.85, dastar=('patka', (24, 24, 28), None), targets={'head/head-oval': .3}),
 'dulha': dict(YAAR, h=1.77, beard=dict(color=(26, 20, 17), n=430, chin=.042, jaw=.025, cheek=.012), kurta=(238, 224, 190), pajama=(238, 228, 204), hem=.50, placket=.62, gold=True, kadhai=((238, 224, 190), (196, 148, 62)), shoe=(150, 104, 40), dastar=('morni', (206, 26, 74), (232, 186, 70)), kalgi=True),
 'dulhan': dict(sex=0, age=.485, muscle=.45, weight=.42, h=1.63, seed=11, race=PB, skin=SK % ('young_caucasian_female', 'young', 'female'), tone=(206, 156, 119), beard=None, hair=(20, 15, 14), gold=True, zari=True, kadhai=((166, 16, 26), (222, 172, 74)),
    kurta=(166, 16, 26), pajama=(166, 16, 26), hem=.48, chunni=(182, 20, 30), salwar=True, placket=.20, shoe=(160, 110, 44), targets={'head/head-oval': .6, 'eyes/l-eye-scale-incr': .4, 'eyes/r-eye-scale-incr': .4}),
}
for _n, _c in P.items():   # uomini: capelli (dipinti sulla pelle, si vedono sotto la dastar) dello stesso colore della barba
    if _c['beard']: _c.setdefault('hair', tuple(int(a*(1-_c['beard'].get('grey', 0))+b*_c['beard'].get('grey', 0)) for a, b in zip(_c['beard']['color'], (214, 210, 204))))
for _n, _c in P.items(): _c.setdefault('tris', (4200, 1800) if _c.get('vest') or _c.get('chunni') else (4800, 2000)); _c.setdefault('skin_tris', 5200); _c.setdefault('atlas', 1024)

# abiti intercambiabili del/della protagonista: ognuno e' una mesh separata; materiali cloth_* quasi neutri, colore nel Base Color
KU = dict(fit='slim', grow=-.045, leg_w=.052, leg_k=.020)
OUTFITS = {
 'player': {
  'outfit_kurta': dict(KU, hem=.52, top=('cloth_kurta', (232, 220, 194)), low=('cloth_pajama', (240, 236, 224))),
  'outfit_waistcoat': dict(KU, hem=.52, top=('cloth_kurta_white', (238, 237, 232)), low=('cloth_pajama', (240, 236, 224)), waistcoat=('cloth_waistcoat', (42, 46, 60))),
  'outfit_shirt': dict(fit='slim', grow=-.04, leg_w=.058, leg_k=.022, hem=.83, sleeve=.34, slit=False, placket=.58, shirt=True, top=('cloth_shirt', (196, 70, 58)), low=('cloth_jeans', (52, 68, 100))),
  'outfit_chadra': dict(KU, hem=.62, placket=.24, gold=True, top=('cloth_kurta_festive', (236, 178, 44)), low=('cloth_chadra', (44, 92, 168)), chadra=True)},
 'player_f': {
  'outfit_suit': dict(fit='slim', grow=-.03, hem=.54, sleeve=.80, placket=.16, salwar='patiala', top=('cloth_suit', (44, 142, 138)), low=('cloth_salwar', (236, 224, 200))),
  'outfit_phulkari': dict(fit='slim', grow=-.03, hem=.54, sleeve=.80, placket=.16, salwar='patiala', gold=True, zari=True, top=('cloth_suit_festive', (186, 30, 66)), low=('cloth_salwar_festive', (238, 176, 52)), phulkari=True)}}
# ------------------------------------------------------------------ utilita' mesh
def link(name, me):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def activate(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear(); o.data = me; return o
def co(me):
    a = np.empty(len(me.vertices)*3); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def set_co(me, a): me.vertices.foreach_set('co', np.asarray(a, dtype=np.float64).ravel()); me.update()
def normals(me):
    a = np.empty(len(me.vertices)*3); me.vertices.foreach_get('normal', a); return a.reshape(-1, 3)
def mat(name, color=(1, 1, 1), rough=.8, metal=0, img=None, nor=None, alpha=False, double=False, vcol=True):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = not double
    src = None
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; src = t.outputs[0]
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        nt.links.new(src, mx.inputs[6]); mx.inputs[7].default_value = (*color, 1); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        if alpha:
            r = nt.nodes.new('ShaderNodeMath'); r.operation = 'GREATER_THAN'; r.inputs[1].default_value = .4
            nt.links.new(t.outputs[1], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Alpha'])
    if nor:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = nor; nor.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], n.inputs[1]); nt.links.new(n.outputs[0], b.inputs['Normal'])
    return m
def image(name, a, jpeg=True, srgbspace=True):
    h, w = a.shape[:2]; i = bpy.data.images.new(name, w, h, alpha=a.shape[2] == 4)
    if a.shape[2] == 3: a = np.concatenate([a, np.ones((h, w, 1))], 2)
    if not srgbspace: i.colorspace_settings.name = 'Non-Color'
    i.pixels.foreach_set(a.astype(np.float32).ravel()); p = os.path.join(bpy.app.tempdir, name+('.jpg' if jpeg else '.png'))
    bpy.context.scene.render.image_settings.quality = 88
    i.filepath_raw = p; i.file_format = 'JPEG' if jpeg else 'PNG'; i.save(quality=88) if jpeg else i.save(); i.pack(); return i
def load_px(path):
    i = bpy.data.images.load(path, check_existing=True); a = np.empty(i.size[0]*i.size[1]*4, np.float32); i.pixels.foreach_get(a)
    return a.reshape(i.size[1], i.size[0], 4)
def vgroup_w(o, name):
    w = np.zeros(len(o.data.vertices)); g = o.vertex_groups.get(name)
    if g is None: return w
    for v in o.data.vertices:
        for e in v.groups:
            if e.group == g.index: w[v.index] = e.weight
    return w
def set_vcol(o, rgb):
    """rgb lineare per vertice (n,3) o costante"""
    me = o.data
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(me.vertices), 4), np.float32); c[:, :3] = rgb
    a.data.foreach_set('color', c.ravel()); me.color_attributes.active_color = a
def get_vcol(o):
    a = o.data.color_attributes.get('Color'); c = np.ones((len(o.data.vertices), 4), np.float32)
    if a: a.data.foreach_get('color', c.ravel()); c2 = np.empty(len(c)*4, np.float32); a.data.foreach_get('color', c2); c = c2.reshape(-1, 4)
    return c[:, :3]
def bvh_of(*objs):
    V, F = [], []
    for o in objs:
        k = len(V); V += [tuple(v.co) for v in o.data.vertices]; F += [[k+i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V, F)
DIRS = [Vector(v).normalized() for v in rng.normal(size=(40, 3))]
def bake_ao(o, bvh, dist=.12, strength=.75):
    out = np.ones(len(o.data.vertices)); lo = .42 if strength != .85 else .62
    for v in o.data.vertices:
        n = v.normal; p = v.co+n*.0025; h = t = 0
        for d in DIRS:
            c = d.dot(n)
            if c < 0: d = -d; c = -c
            t += c; r = bvh.ray_cast(p, d, dist)
            if r[0] is not None: h += c*(1-r[3]/dist*.6)
        out[v.index] = max(lo, 1-strength*h/(t or 1))
    set_vcol(o, get_vcol(o)*out[:, None])
def copy_weights(o, src, k=4, remap={}):
    """pesi dai k vertici piu' vicini di src"""
    kd = kdtree.KDTree(len(src.data.vertices))
    for v in src.data.vertices: kd.insert(v.co, v.index)
    kd.balance(); names = {g.index: g.name for g in src.vertex_groups}; o.vertex_groups.clear()
    G = {}
    for v in o.data.vertices:
        acc = {}; near = kd.find_n(v.co, k)
        for _, i, d in near:
            for e in src.data.vertices[i].groups:
                nm = names[e.group]; nm = remap.get(nm, nm)
                if nm in BONES: acc[nm] = acc.get(nm, 0)+e.weight/(d+.002)
        put_weights(o, G, v.index, acc)
def put_weights(o, G, vi, acc):
    s = sorted(acc.items(), key=lambda t: -t[1])[:4]; t = sum(x[1] for x in s) or 1
    for nm, w in s:
        if nm not in G: G[nm] = o.vertex_groups.get(nm) or o.vertex_groups.new(name=nm)
        G[nm].add([vi], w/t, 'REPLACE')
def skirt_weights(o, paj, J, top, calf=.35, it=16):
    """la gonna segue le gambe (pesi del pajama), poi i pesi sono diffusi sul telo per unire i due lati"""
    names = sorted(BONES); ix = {n: i for i, n in enumerate(names)}; n = len(o.data.vertices)
    def table(q):
        g = {x.index: ix.get(x.name) for x in q.vertex_groups}; W = np.zeros((len(q.data.vertices), len(names)))
        for v in q.data.vertices:
            for e in v.groups:
                if g[e.group] is not None: W[v.index, g[e.group]] += e.weight
        return W/np.maximum(W.sum(1, keepdims=True), 1e-6)
    W, PW = table(o), table(paj); X = co(o.data); kd = kdtree.KDTree(len(PW)); [kd.insert(v.co, v.index) for v in paj.data.vertices]; kd.balance()
    for s in 'lr':      # il polpaccio trascina poco l'orlo
        c, t = ix['calf_'+s], ix['thigh_'+s]; PW[:, t] += PW[:, c]*(1-calf); PW[:, c] *= calf
    PB = table(paj); yb = J['thigh_l'].y+.02
    m = np.array([0 if abs(p[0]) > .32 else 1-smooth(top-.05, top+.07, p[2]) for p in X]); T = W.copy()
    for i in np.nonzero(m > 0)[0]: q = kd.find_n(X[i], 5); d = np.array([1/(a[2]+.004) for a in q]); T[i] = ((PB if X[i, 1] > yb else PW)[[a[1] for a in q]]*d[:, None]).sum(0)/d.sum()
    W = W*(1-m[:, None])+T*m[:, None]; E = np.empty(len(o.data.edges)*2, np.int64); o.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]
    for _ in range(it): A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]]); W += (A/deg-W)*.5*m[:, None]
    o.vertex_groups.clear(); G = {}
    for i in range(n): put_weights(o, G, i, {names[k]: W[i, k] for k in np.nonzero(W[i] > .004)[0]})
def cull_hidden(o, cover, zmin, ang=(0, .5, -.5), dist=.16):
    """elimina le facce sempre coperte dalla stoffa sopra"""
    bv = bvh_of(cover); bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); D = []
    for f in bm.faces:
        c = f.calc_center_median(); n = Vector((f.normal.x, f.normal.y, 0))
        if c.z > zmin and n.length > .1 and all(bv.ray_cast(c, Matrix.Rotation(a, 3, 'Z') @ n.normalized(), dist)[0] is not None for a in ang): D.append(f)
    bmesh.ops.delete(bm, geom=D, context='FACES'); bm.to_mesh(o.data); bm.free()
def limit_weights(o):
    G = {}; names = {g.index: g.name for g in o.vertex_groups}
    W = [{names[e.group]: e.weight for e in v.groups if names[e.group] in BONES and e.weight > .001} for v in o.data.vertices]
    o.vertex_groups.clear()
    for i, w in enumerate(W): put_weights(o, G, i, w or {'spine_02': 1})
def bind_all(o, bone):
    o.vertex_groups.clear(); o.vertex_groups.new(name=bone).add(range(len(o.data.vertices)), 1, 'REPLACE')
def box_uv(o, s=1.):
    me = o.data; uv = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
    uv = me.uv_layers[0]; uv.name = 'UVMap'
    for p in me.polygons:
        n = p.normal; ax = 0 if abs(n.x) > abs(n.y)*1.2 and abs(n.x) > abs(n.z) else (1 if abs(n.y)*1.5 > abs(n.z) else 2)
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[ax]
def decimate(o, tris):
    n = sum(len(p.vertices)-2 for p in o.data.polygons)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris/n; apply_mods(o)
def shade(o, on=True): o.data.polygons.foreach_set('use_smooth', [on]*len(o.data.polygons)); o.data.update()
def grid(name, pts, closed_u=False, flip=False, uv=None):
    """pts[row][col] -> mesh"""
    R, C = len(pts), len(pts[0]); V = [tuple(p) for r in pts for p in r]; F = []
    for r in range(R-1):
        for c in range(C if closed_u else C-1):
            f = [r*C+c, r*C+(c+1) % C, (r+1)*C+(c+1) % C, (r+1)*C+c]; F.append(f[::-1] if flip else f)
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); o = link(name, me)
    if uv is not None:
        l = me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            for k, li in enumerate(p.loop_indices):
                vi = me.loops[li].vertex_index; r, c = divmod(vi, C)
                if closed_u and c == 0 and any(me.loops[j].vertex_index % C == C-1 for j in p.loop_indices): c = C
                l.data[li].uv = uv(r, c)
    shade(o); return o
def join(objs, name):
    objs = [o for o in objs if o]
    for o in objs:
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers[0].name = 'UVMap'
        while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        if 'Color' not in o.data.color_attributes: set_vcol(o, (1, 1, 1))
    activate(objs[0])
    for o in objs: o.select_set(True)
    bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o

# ------------------------------------------------------------------ corpo e scheletro
BONES = set()
def make_body(name, c, leg=None):
    """corpo MPFB posato in A-pose comune (stesse direzioni ossee per tutti), scalato alla gamba del player"""
    d = TargetService.get_default_macro_info_dict()
    d.update(gender=c['sex'], age=c['age'], muscle=c['muscle'], weight=c['weight'], height=.55, proportions=.65 if c['sex'] else .5,
             race=dict(asian=c['race'][0], caucasian=c['race'][1], african=c['race'][2]))
    b = HumanService.create_human(macro_detail_dict=d, mask_helpers=False); b.name = name+'_b'
    mood = {'eyebrows/eyebrows-angle-up': .7, 'eyebrows/eyebrows-trans-up': .5, 'mouth/mouth-angles-up': .85}
    if not c['sex']: mood.update({'chin/chin-bones-decr': .5, 'chin/chin-width-decr': .35, 'chin/chin-prominent-decr': .25})
    for t, w in {**mood, **c['targets']}.items(): TargetService.load_target(b, TargetService.target_full_path(t.split('/')[1]), weight=w)
    TargetService.bake_targets(b)
    r = HumanService.add_builtin_rig(b, 'game_engine'); r.name = name
    BONES.update(x.name for x in r.data.bones)
    for pb in r.pose.bones: pb.rotation_mode = 'QUATERNION'
    want = {}
    for s, k in (('l', 1), ('r', -1)):
        want.update({'thigh_'+s: (k*.035, -.01, -1), 'calf_'+s: (k*.02, .035, -1), 'upperarm_'+s: (k*.66, .03, -.75), 'lowerarm_'+s: (k*.58, -.16, -.80), 'hand_'+s: (k*.50, -.20, -.84)})
    feet = {n: r.data.bones[n].matrix_local.to_quaternion() for n in ('foot_l', 'foot_r')}
    for n in ('thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'):
        bpy.context.view_layer.update(); pb = r.pose.bones[n]; m = pb.matrix.copy()
        if n in feet: q = feet[n]
        else:
            tail = r.pose.bones['middle_01_'+n[-1]].head if n[:4] == 'hand' else (r.pose.bones[{'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot'}[n[:-2]]+n[-2:]].head)
            q = (tail-pb.head).rotation_difference(Vector(want[n])) @ m.to_quaternion()
        pb.matrix = Matrix.LocRotScale(m.to_translation(), q, None)
    bpy.context.view_layer.update()
    activate(b)
    for m in [m for m in b.modifiers if m.type != 'ARMATURE']: b.modifiers.remove(m)
    apply_mods(b); activate(r); bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(); bpy.ops.object.mode_set(mode='OBJECT')
    gi = b.vertex_groups['body'].index
    X = co(b.data); isb = np.array([any(e.group == gi for e in v.groups) for v in b.data.vertices])
    zmin = X[isb, 2].min(); H = X[isb, 2].max()-zmin
    L = r.data.bones['thigh_l'].head_local.z-zmin
    s = c['h']/H if leg is None else leg/L        # tutte le gambe uguali: le animazioni valgono per tutti
    M = Matrix.Diagonal((s, s, s, 1)) @ Matrix.Translation((0, 0, -zmin))
    b.parent = None; b.data.transform(M); r.data.transform(M)
    c['scale'] = c['h']/(H*s); c['leg'] = L*s
    print(f'## {name}: h {H*s:.3f} scala nodo {c["scale"]:.3f} anca {L*s:.3f}')
    return b, r

def part(b, group, name):
    gi = b.vertex_groups[group].index; o = b.copy(); o.data = b.data.copy(); o.name = name; bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(o.data); l = bm.verts.layers.deform.active
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if gi not in v[l]], context='VERTS'); bm.to_mesh(o.data); bm.free(); return o

# ------------------------------------------------------------------ vestiti (simulati)
def bisect(o, p, n, xmax=9):
    bm = bmesh.new(); bm.from_mesh(o.data); vs = [v for v in bm.verts if abs(v.co.x) < xmax]; s = set(vs)
    bmesh.ops.bisect_plane(bm, geom=vs+[e for e in bm.edges if s.issuperset(e.verts)]+[f for f in bm.faces if s.issuperset(f.verts)], plane_co=p, plane_no=n, clear_outer=True)
    bm.to_mesh(o.data); bm.free()
def hull_r(pts, ang):
    """raggio dell'inviluppo convesso 2D lungo ang"""
    d = np.array([math.cos(ang), math.sin(ang)]); best = 0
    for k in range(-8, 9):
        a = ang+k*math.pi/18; n = np.array([math.cos(a), math.sin(a)]); s = (pts@n).max(); c = d@n
        if c > .05: best = s/c if k == -8 or s/c < best or best == 0 else best
    return best
def simulate(o, colliders, frames=55, shrink=0., pin=None, mass=.25, bend=.6, stiff=18, selfc=False, press=0):
    sc = bpy.context.scene; h = hashlib.md5(repr((frames, shrink, mass, bend, stiff, selfc)).encode())     # cache su disco: ricostruire costa secondi
    for q in (o, *colliders): h.update(np.round(co(q.data), 4).tobytes())
    if pin: h.update(np.round(vgroup_w(o, pin), 2).tobytes())
    cf = os.path.join(MP, 'cache', h.hexdigest()+'.npy')
    if os.path.exists(cf):
        set_co(o.data, np.load(cf)); [o.vertex_groups.remove(o.vertex_groups[g]) for g in ('pin', 'rigid') if g in o.vertex_groups]; return
    for c in colliders:
        if not any(m.type == 'COLLISION' for m in c.modifiers): c.modifiers.new('col', 'COLLISION')
        c.collision.thickness_outer = .004; c.collision.thickness_inner = .02; c.collision.cloth_friction = 12
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = mass; s.air_damping = 2
    s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff*.5; s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 8; s.shrink_min = shrink; s.shrink_max = 0
    if 'rigid' in o.vertex_groups: s.vertex_group_shrink = 'rigid'
    if pin: s.vertex_group_mass = pin; s.pin_stiffness = 1.
    m.collision_settings.collision_quality = 3; m.collision_settings.distance_min = .004
    m.collision_settings.use_self_collision = selfc; m.collision_settings.self_distance_min = .004
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames+1): sc.frame_set(f)
    apply_mods(o); sc.frame_set(1); os.makedirs(os.path.dirname(cf), exist_ok=True); np.save(cf, co(o.data))
    for g in ('pin', 'rigid'):
        if g in o.vertex_groups: o.vertex_groups.remove(o.vertex_groups[g])
def relax(o, w, it, f=.5):
    """laplaciano pesato w (n,)"""
    me = o.data; E = np.empty(len(me.edges)*2, np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); X = co(me)
    deg = np.bincount(E.ravel(), minlength=len(X))[:, None]; bd = np.zeros(len(X), bool)
    bm = bmesh.new(); bm.from_mesh(me); bd[[v.index for v in bm.verts if v.is_boundary]] = True; bm.free(); w = np.where(bd, 0, w)[:, None]*f
    for _ in range(it):
        A = np.zeros_like(X); np.add.at(A, E[:, 0], X[E[:, 1]]); np.add.at(A, E[:, 1], X[E[:, 0]]); X += (A/deg-X)*w
    set_co(me, X)
def subsurf(o, n=1):
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = n; apply_mods(o)
def boundary_loops(bm):
    es = {e for e in bm.edges if e.is_boundary}; L = []
    while es:
        e = es.pop(); a, b = e.verts; loop = [a, b]
        while True:
            nx = next((x for x in loop[-1].link_edges if x in es), None)
            if nx is None: break
            es.discard(nx); v = nx.other_vert(loop[-1])
            if v is loop[0]: break
            loop.append(v)
        L.append(loop)
    return L
def rim(o, d=.004, up=.012):
    """orlo ripiegato all'interno: da' spessore ai bordi"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); lay = bm.verts.layers.deform.active
    es = [e for e in bm.edges if e.is_boundary]; src = {v: v.normal.copy() for e in es for v in e.verts}
    inn = {v: sum(((f.calc_center_median()-v.co) for f in v.link_faces), Vector())/max(1, len(v.link_faces)) for v in src}
    for k in range(2):
        r = bmesh.ops.extrude_edge_only(bm, edges=es); nv = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
        es = [g for g in r['geom'] if isinstance(g, bmesh.types.BMEdge) and all(v in nv for v in g.verts)]; new = {}
        for v in nv:
            o0 = next(e.other_vert(v) for e in v.link_edges if e.other_vert(v) in src)
            i = inn[o0].normalized() if inn[o0].length else Vector(); v.co = o0.co-src[o0]*(d if k == 0 else d*.3)+i*(0 if k == 0 else up)
            for g, w in o0[lay].items(): v[lay][g] = w
            new[v] = o0
        src = {v: src[p] for v, p in new.items()}; inn = {v: inn[p] for v, p in new.items()}
    bm.to_mesh(o.data); bm.free()

def make_pajama(tights, body, name, c, J):
    o = tights.copy(); o.data = tights.data.copy(); o.name = name+'_pajama'; bpy.context.scene.collection.objects.link(o)
    zt = J['pelvis'].z+.03; za = J['foot_l'].z-.006
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(v.co.x) > .30], context='VERTS'); bm.to_mesh(o.data); bm.free()
    bisect(o, (0, 0, zt), (0, 0, 1)); bisect(o, (0, 0, za), (0, 0, -1))
    X = co(o.data); N = normals(o.data); hip = J['thigh_l'].z; salwar = c.get('salwar')
    for i, p in enumerate(X):
        s = 1 if p[0] > 0 else -1; k = J['calf_l'].z; t = p[2]
        a, b2, u = (J['foot_l'], J['calf_l'], (t-J['foot_l'].z)/(k-J['foot_l'].z)) if t < k else (J['calf_l'], J['thigh_l'], (t-k)/(hip-k))
        ax = a.lerp(b2, min(1, max(0, u))); d = np.array([p[0]-s*ax.x, p[1]-ax.y]); r = np.hypot(*d) or 1
        g = smooth(hip-.02, hip-.16, t); kn = smooth(za, k, t)
        tgt = (c.get('leg_w', .066)+c.get('leg_k', .030)*kn if not salwar else (.058+.085*math.sin(min(1, kn+.05)*math.pi*.55)))
        X[i] += N[i]*.012*(1-g); nr = max(r+.010, tgt); X[i, :2] += d/r*(nr-r)*g
    # cavallo: niente compenetrazione tra le gambe
    if salwar == 'patiala':
        for i, p in enumerate(X):
            s = 1 if p[0] > 0 else -1; u = min(1, max(0, (p[2]-za)/(hip-za))); ax = J['foot_l'].lerp(J['thigh_l'], u); d = np.array([p[0]-s*ax.x, p[1]-ax.y]); r = np.hypot(*d) or 1; g = smooth(hip+.02, hip-.12, p[2]); X[i, :2] += d/r*(max(r, .052+.125*math.sin(math.pi*min(1, .06+u*.80))**1.15)-r)*g*(1 if d[0]*s > 0 else .8)
    m = X[:, 2] < hip-.05; X[m & (X[:, 0] > 0), 0] = np.maximum(X[m & (X[:, 0] > 0), 0], .004); X[m & (X[:, 0] < 0), 0] = np.minimum(X[m & (X[:, 0] < 0), 0], -.004)
    if salwar == 'patiala':     # pieghe vere che scendono dalla fascia (belt) e convergono alla caviglia
        set_co(o.data, X); subsurf(o, 2); X = co(o.data); N = normals(o.data)
        for i, p in enumerate(X):
            s = 1 if p[0] > 0 else -1; u = min(1, max(0, (p[2]-za)/(hip-za))); ax = J['foot_l'].lerp(J['thigh_l'], u); th = math.atan2(p[1]-ax.y, (p[0]-s*ax.x)*s); w = smooth(za+.028, za+.10, p[2])*smooth(hip+.06, hip-.05, p[2])
            X[i] += N[i]*(.0135*w*(1-2*abs(math.sin(th*5.5+u*1.8+.5*noise.noise(Vector((th, u*2, s)))))**.8)+.004*(1-smooth(za+.022, za+.032, p[2]))); X[i, 2] -= .035*math.sin(math.pi*u)*w*(.5+.5*math.sin(th*2))
        set_co(o.data, X); return o
    # stoffa in piu' in lunghezza -> pieghe alla caviglia
    set_co(o.data, X); subsurf(o)
    g = o.vertex_groups.new(name='pin'); g2 = o.vertex_groups.new(name='rigid')
    for v in o.data.vertices:
        g2.add([v.index], 1-smooth(za+.01, za+.07, v.co.z), 'REPLACE')
        if v.co.z > zt-.02: g.add([v.index], 1, 'REPLACE')
        elif v.co.z < za+.008: g.add([v.index], .25 if not salwar else 1, 'REPLACE')
    simulate(o, [body], 45, shrink=-.07 if not salwar else -.12, pin='pin', bend=.35, stiff=14)
    return o

def make_chadra(tights, body, name, J):
    """chadra/tehmat: telo avvolto dalla vita alla caviglia, pieghe raccolte davanti e lembi che cadono"""
    T = co(tights.data); T = T[np.abs(T[:, 0]) < .3]; z0, z1 = J['pelvis'].z+.035, .085; NR, NC = 34, 132; R0 = np.zeros(NC); rows = []; cy = J['pelvis'].y+.01
    for i in range(NR+1):
        t = i/NR; z = z0+(z1-z0)*t; sel = T[np.abs(T[:, 2]-z) < .03][:, :2]-[0, cy]; row = []
        for j in range(NC):
            a = -math.pi/2+2*math.pi*j/NC; R0[j] = max(R0[j], hull_r(sel, a)+.009) if i else hull_r(sel, a)+.009; f = (j/NC+.5) % 1-.5; fr = math.exp(-(f/.095)**2); pl = fr*(.004+.024*smooth(0, .35, t))*(.5+.5*math.cos(f*2*math.pi*34))+smooth(.05, .6, t)*(.010*noise.noise(Vector((math.cos(a)*2.4, math.sin(a)*2.4, t*.8)))+.010*t); r = R0[j]*(1-.10*t)+pl
            row.append(Vector((r*math.cos(a), cy+r*math.sin(a), z-.030*fr*t*(1 if f > 0 else .3)+.020*smooth(.10, .0, abs(f-.10))*t*0)))
        rows.append(row)
    o = grid(name+'_chadra', rows, closed_u=True); N = normals(o.data)
    if np.mean(np.sum(N[:, :2]*(co(o.data)[:, :2]-[0, cy]), 1)) < 0: o.data.flip_normals()
    copy_weights(o, tights); skirt_weights(o, tights, J, J['thigh_l'].z+.05, calf=1, it=40); return o
def make_kurta(tights, body, paj, name, c, J):
    o = tights.copy(); o.data = tights.data.copy(); o.name = name+'_kurta'; bpy.context.scene.collection.objects.link(o)
    zc = J['spine_01'].z+.01; hem = c['hem']; nk = J['neck_01']; slv = c.get('sleeve', 1)
    bisect(o, (0, 0, zc), (0, 0, -1), .30); bisect(o, nk+Vector((0, .01, .018)), Vector((0, -.42, 1))); ends = {}
    for s, k in (('l', 1), ('r', -1)):      # sleeve: 1 = polso, .5 = meta' avambraccio, -.5 = meta' braccio
        a, b2, e = J['upperarm_'+s], J['lowerarm_'+s], J['hand_'+s]; A, B2 = (b2, e) if slv > 0 else (a, b2); ax = (B2-A).normalized(); ends[s] = (A.lerp(B2, slv if slv > 0 else 1+slv), ax)
        if slv < 1:
            bm = bmesh.new(); bm.from_mesh(o.data); vs = [v for v in bm.verts if v.co.x*k > J['upperarm_l'].x+.04]; q = set(vs)
            bmesh.ops.bisect_plane(bm, geom=vs+[x for x in bm.edges if q.issuperset(x.verts)]+[x for x in bm.faces if q.issuperset(x.verts)], plane_co=ends[s][0], plane_no=ax, clear_outer=True); bm.to_mesh(o.data); bm.free()
    N = normals(o.data); X = co(o.data); arm = sum(vgroup_w(o, n+s) for n in ('upperarm', 'lowerarm', 'hand') for s in ('_l', '_r'))
    slim = c.get('fit') == 'slim'; X += N*((.006+.005*arm) if slim else (.009+.010*arm))[:, None]; set_co(o.data, X)
    # manica: piu' ampia verso il polso
    for s in ('l', 'r'):
        a, b2 = J['lowerarm_'+s], J['hand_'+s]; ax = (b2-a).normalized()
        for v in o.data.vertices:
            q = v.co-a; t = q.dot(ax)
            if q.x*(1 if s == 'l' else -1) > -.01 and t > 0 and (q-ax*t).length < .15:
                rad = q-ax*t; k = smooth(0, .12, t); L = max(rad.length, .040 if slim else .047); v.co = a+ax*t+rad.normalized()*(rad.length*(1-k)+L*k)
    # busto: cade dritto dal petto, non aderente
    ch = J['spine_03'].z+.10; B = co(body.data); cyb = J['spine_01'].y-.025; tor = B[(np.abs(B[:, 0]) < .175) & (np.abs(B[:, 2]-ch) < .03)][:, :2]-[0, cyb]; X = co(o.data)
    for i, p in enumerate(X):
        if arm[i] < .5 and abs(p[0]) < .22 and p[2] < ch+.05:
            d = p[:2]-[0, cyb]; r = np.hypot(*d); a = math.atan2(d[1], d[0]); k = smooth(ch+.05, ch-.12, p[2]); h = hull_r(tor, a); X[i, :2] += d/r*((max(r, h*(.97 if not c.get('salwar') else .9)+.008)-r) if not slim else .008+max(0, h-r)*.30)*k
    set_co(o.data, X)
    # gonna: anelli fino al ginocchio
    PX = co(paj.data); allp = np.concatenate([B[np.abs(B[:, 0]) < .3], PX])
    bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.deform.active
    loop = max(boundary_loops(bm), key=lambda l: -abs(sum(v.co.z for v in l)/len(l)-zc)-(abs(sum(v.co.x for v in l)/len(l))))
    cy = sum(v.co.y for v in loop)/len(loop); A = [math.atan2(v.co.y-cy, v.co.x) for v in loop]
    if sum(((A[(i+1) % len(A)]-A[i]+math.pi) % (2*math.pi))-math.pi for i in range(len(A))) < 0: loop.reverse(); A.reverse()
    n = len(loop); R = [math.hypot(v.co.x, v.co.y-cy) for v in loop]
    sl = [min(range(n), key=lambda i: abs(math.sin(A[i]))+(0 if math.cos(A[i])*k > 0 else 9)) for k in (1, -1)]  # colonne degli spacchi
    rows = int((zc-hem)/.030); zs = [zc+(hem-zc)*(j/rows) for j in range(rows+1)]; zslit = J['thigh_l'].z-.03
    vg = {x.name: x.index for x in o.vertex_groups}; hipz = J['thigh_l'].z
    prev = {i: (loop[i], loop[i]) for i in range(n)}
    for j in range(1, rows+1):
        z = zs[j]; sel = allp[np.abs(allp[:, 2]-z) < .025][:, :2]-[0, cy]; row = {}
        for i in range(n):
            R[i] = max(R[i]+(.0015 if not slim else .0004), hull_r(sel, A[i])+(.018 if not slim else .011)); p = Vector((R[i]*math.cos(A[i]), cy+R[i]*math.sin(A[i]), z))
            k = 2 if (i in sl and z < zslit and c.get('slit', True)) else 1; vs = []
            for q in range(k):
                v = bm.verts.new(p+Vector((0, (.002 if q else -.002)*(k-1), 0))); f = smooth(hipz+.10, hipz-.12, z); lr = smooth(-.10, .10, p.x)
                w = {'spine_01': max(0, .5*(1-smooth(zc, hipz+.05, z)))}; w['pelvis'] = (1-w['spine_01'])*(1-.86*f); r0 = (1-w['spine_01'])*.86*f
                w['thigh_l'] = r0*lr; w['thigh_r'] = r0*(1-lr)
                for g, x in w.items():
                    if x > .002: v[lay][vg[g]] = x
                vs.append(v)
            row[i] = (vs[0], vs[-1])  # (lato davanti/dietro) angolo crescente da +x verso +y=dietro
        for i in range(n):
            i2 = (i+1) % n
            side = lambda pr, ii, back: pr[ii][1 if back else 0]
            back = math.sin((A[i]+(((A[i2]-A[i]+math.pi) % (2*math.pi))-math.pi)/2)) > 0
            bm.faces.new([side(prev, i, back), side(row, i, back), side(row, i2, back), side(prev, i2, back)][::1])
        prev = row
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(o.data); bm.free(); subsurf(o)
    if np.mean(np.sum(normals(o.data)[:, :2]*(co(o.data)[:, :2]-[0, cy]), 1)) < 0: o.data.flip_normals()
    g = o.vertex_groups.new(name='pin'); hx = abs(J['hand_l'].x); ha = ends
    pl = Vector((0, -.42, 1)).normalized(); pc = nk+Vector((0, .01, .018))
    bm = bmesh.new(); bm.from_mesh(o.data)
    cuffs = [[v.index for v in l] for l in boundary_loops(bm) if abs(sum(v.co.x for v in l)/len(l)) > .24]; neck = [v.index for v in bm.verts if (v.co-pc).dot(pl) > -.008 and abs(v.co.x) < .12]; bm.free()
    g.add(neck, 1, 'REPLACE'); [g.add(l, 1, 'REPLACE') for l in cuffs]; g2 = o.vertex_groups.new(name='rigid'); g2.add(neck, 1, 'REPLACE')
    for v in o.data.vertices:
        for q, ax in ha.values():
            t = (q-v.co).dot(ax)
            if (v.co-q).length < .15: g2.add([v.index], 1-smooth(.015, .06, t), 'REPLACE')
    simulate(o, [body, paj], 60, shrink=c.get('grow', -.095), pin='pin', bend=.5, stiff=16)
    bv = bvh_of(body); wa = sum(vgroup_w(o, 'upperarm'+t)+vgroup_w(o, 'lowerarm'+t) for t in ('_l', '_r')); lim = .012 if c.get('tee') else .015
    for v in o.data.vertices:       # la simulazione gonfiava le maniche: distanza dal braccio limitata
        k = smooth(.35, .8, wa[v.index])
        if k > 0:
            q, n, _, d = bv.find_nearest(v.co)
            if d > lim: v.co = v.co.lerp(q+(v.co-q)*((lim+(d-lim)*.22)/d), k)
    X = co(o.data); w = np.full(len(X), .25)
    relax(o, w, 2)
    if slim: relax(o, np.exp(-((X[:, 2]-zc)/.05)**2)*(np.abs(X[:, 0]) < .24), 16)
    for k in 'lr': q = J['upperarm_'+k]; q = np.array(q)+[(-.035 if k == 'l' else .035), 0, -.10]; relax(o, np.clip(1.6-np.linalg.norm(X-q, axis=1)/.07, 0, 1), 14)
    skirt_weights(o, paj, J, J['thigh_l'].z+.03); return o

def sculpt_folds(o, J, amp=1.):
    """pieghe di tensione scolpite: gomiti, polsi, vita, ascelle"""
    X = co(o.data); N = normals(o.data); D = np.zeros(len(X)); zw = J['spine_01'].z+.02; ridge = lambda t: (1-abs(math.sin(t)))**1.5
    for i, p in enumerate(X):
        v = Vector(p); s = 'l' if v.x > 0 else 'r'; n = noise.noise(v*9); E, H, U = J['lowerarm_'+s], J['hand_'+s], J['upperarm_'+s]; ax = (H-E).normalized(); L = (H-E).length; t = (v-E).dot(ax); rad = v-E-ax*t
        if abs(v.x) > .27 and rad.length < .13:
            th = math.atan2(rad.y, rad.x); we = math.exp(-(t/.075)**2)*(.55-.45*math.sin(th)); ww = smooth(L-.13, L-.04, t)*(1-smooth(L-.028, L-.012, t)); D[i] = (.0085*we*(ridge((t+.012*math.sin(th*2))*math.pi/.036+n*2)-.35)+.0050*ww*(ridge((t+.010*math.sin(th+1))*math.pi/.026+n*2)-.35))
        else:
            w = math.exp(-((v.z-zw)/.085)**2)*max(0, .35+noise.noise(v*5+Vector((3, 0, 0)))*1.6); D[i] = .0062*w*(ridge((v.z+.40*abs(v.x))*math.pi/.047+n*2.5)-.3)
            q = v-U-Vector((-.03 if s == 'l' else .03, 0, -.10)); d = q.length; D[i] += .0060*math.exp(-((d-.085)/.055)**2)*(ridge(math.atan2(q.z, abs(q.y)+abs(q.x))*4.5+n)-.35)*(v.z > zw)
            D[i] += .0040*smooth(zw-.05, zw-.25, v.z)*noise.noise(Vector((math.atan2(v.x, v.y)*4.2, v.z*1.3, 5)))
    set_co(o.data, X+N*(D*amp)[:, None])
def tex_folds():
    """normal map stoffa: stropicciature leggere + trama; piastrella 0.6 m"""
    if 'cloth_n' in bpy.data.images: return bpy.data.images['cloth_n']
    n = 1024; r = np.random.default_rng(9); fy, fx = np.meshgrid(np.fft.fftfreq(n)*n, np.fft.fftfreq(n)*n, indexing='ij'); H = np.zeros((n, n))
    def band(lo, hi, an): f = np.hypot(fx*an, fy/an); h = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n)))*np.exp(-((f-lo)/hi)**2)*(f > 0)).real; return h/h.std()
    m = 1/(1+np.exp(-2.2*band(3, 2, 1))); H = 1.5*np.exp(-np.abs(band(6, 4, .72))*2.6)*m+.9*np.exp(-np.abs(band(13, 7, 1.25))*2.6)*(1-m)+.5*band(40, 18, 1)*.35; y, x = np.mgrid[0:n, 0:n]; H += .16*np.sin(x*2*math.pi/4)*np.sin(y*2*math.pi/4)+.10*r.normal(size=(n, n))
    gx, gy = (np.roll(H, -1, 1)-np.roll(H, 1, 1))/2, (np.roll(H, -1, 0)-np.roll(H, 1, 0))/2; N = np.dstack([-gx, -gy, np.ones((n, n))*1.5]); N /= np.linalg.norm(N, axis=2, keepdims=True); return image('cloth_n', N*.5+.5, srgbspace=False)
def tex_plaid():
    n = 512; y, x = np.mgrid[0:n, 0:n]/n; f = lambda t: .30*(((t*6) % 1) < .42)+.22*(np.abs(((t*6) % 1)-.71) < .035); tw = .03*np.sin((x+y)*n*1.57); v = np.clip(1-.55*f(x)-.55*f(y)+tw, 0, 1); line = np.maximum(np.abs(((x*6) % 1)-.71) < .02, np.abs(((y*6) % 1)-.71) < .02); return image('plaid', np.dstack([v, np.where(line, .95, v), np.where(line, .9, v)]))
def tex_denim():
    n = 512; r = np.random.default_rng(4); y, x = np.mgrid[0:n, 0:n]; v = .80+.10*np.sin((x+y)*2*math.pi/8)+r.normal(0, .06, (n, n)); return image('denim', np.clip(np.dstack([v]*3), 0, 1))
def tex_phulkari():
    """ricamo phulkari: rombi concentrici fitti in filo di seta su cotone rosso mattone; piastrella 0.6 m"""
    n = 1024; y, x = np.mgrid[0:n, 0:n]/n*6; u, v = x % 1-.5, y % 1-.5; d = np.abs(u)+np.abs(v); k = (np.floor(x)+np.floor(y)) % 2; C = np.zeros((n, n, 3)); C[:] = np.array((150, 28, 30))/255; st = .84+.16*np.sin(np.where(u*v > 0, x+y, x-y)*n/6*.55)
    for lo, hi, a, b in ((.36, .47, (240, 170, 36), (236, 92, 130)), (.23, .33, (236, 236, 224), (250, 196, 60)), (.10, .20, (226, 60, 110), (52, 140, 84)), (0, .07, (52, 140, 84), (240, 170, 36))): m = (d > lo) & (d < hi); C[m] = (np.where(k[..., None] > 0, np.array(a), np.array(b))/255*st[..., None])[m]
    e = np.minimum(np.abs(u), np.abs(v)) < .018; C[e & (d > .5)] = np.array((240, 170, 36))/255; return image('phulkari', C)
def cloth_mat(name, col, rough=.86):
    f = {'cloth_shirt': tex_plaid, 'cloth_jeans': tex_denim, 'cloth_phulkari': tex_phulkari}.get(name); m = bpy.data.materials.get(name); return m or mat(name, srgb(*col), rough, img=f() if f else None, nor=tex_folds(), double=True)
def scale_uv(o, k):
    for l in o.data.uv_layers[0].data: l.uv = l.uv*k
def finish_cloth(o, tris, color, material):
    X = co(o.data); N = normals(o.data)          # grinze fini, piu' marcate in vita e sulle maniche
    for i, p in enumerate(X):
        q = Vector((p[0]*5, p[1]*5, p[2]*17+p[0]*6)); q2 = Vector((p[0]*16, p[1]*16, p[2]*5+9))
        X[i] += N[i]*(.0032*(1-abs(noise.noise(q))*2)**2*(.35+.65*max(0, noise.noise(Vector(p)*3.3+Vector((3, 1, 7)))*2))+.0016*noise.noise(q2)-.001)
    set_co(o.data, X)
    decimate(o, tris); rim(o); box_uv(o); shade(o); limit_weights(o)
    o.data.materials.clear(); o.data.materials.append(material); set_vcol(o, color); return o

def collar_placket(k, J, color, c0):
    """colletto coreana, abbottonatura, polsini: ricavati dalla kurta gia' simulata"""
    bm = bmesh.new(); bm.from_mesh(k.data); L = [[v.co.copy() for v in l] for l in boundary_loops(bm)]; bm.free()
    neck = min(L, key=lambda l: -sum(v.z for v in l)/len(l)); cen = sum(neck, Vector())/len(neck); bvh = bvh_of(k); objs = []
    neck.sort(key=lambda p: math.atan2(p.x-cen.x, -(p.y-cen.y)))
    ang = [math.atan2(p.x-cen.x, -(p.y-cen.y)) for p in neck]
    def at(a):
        i = int(np.searchsorted(ang, a)); a0, a1 = ang[i-1]-(2*math.pi if i == 0 else 0), ang[i % len(ang)]+(2*math.pi if i == len(ang) else 0)
        return neck[i-1].lerp(neck[i % len(neck)], (a-a0)/((a1-a0) or 1))
    m = 44; gap = .10 if not c0.get('shirt') else .34; As = [-math.pi+gap/2+0+(2*math.pi)*i/m for i in range(m+1)]; As = [gap/2+(2*math.pi-gap)*i/m for i in range(m+1)]; prof = []
    for (rr, zz) in ((.001, -.008), (.002, .012), (.000, .030), (.003, .034), (.010, .029), (.019, .000), (.0165, -.001), (.008, .022)) if c0.get('shirt') else (((.001, -.008), (.0035, -.002), (.002, .014), (-.0005, .029), (-.0025, .031), (-.0045, .029), (-.004, .0), (-.004, -.012)) if not c0.get('tee') else ((.002, -.012), (.0042, -.008), (.003, .004), (-.001, .007), (-.004, .003), (-.004, -.012))):
        row = []
        for a in As:
            a2 = (a+math.pi) % (2*math.pi)-math.pi; p = at(a2); d = Vector((p.x-cen.x, p.y-cen.y, 0)).normalized()
            row.append(p+d*rr+Vector((0, 0, zz*(1-.35*max(0, 1-min(a, 2*math.pi-a)/.45)))))
        prof.append(row)
    objs.append(grid('collar', prof, flip=True))
    front = min(neck, key=lambda p: p.y); W = .034; rows = []; H = c0.get('placket', .30)
    for j in range(19):
        z = front.z+.006-(H*j/18); row = []
        for x, o2 in ((-W/2, .0), (-W/2+.0015, .0032), (-W/4, .0036), (0, .0036), (W/4, .0036), (W/2-.0015, .0032), (W/2, .0)):
            h = bvh.ray_cast(Vector((x, front.y-.3, z)), Vector((0, 1, 0))); y = h[0].y if h[0] else front.y; y = min(y, front.y+.02) if j < 2 else y
            row.append(Vector((x, y-o2-.001, z)))
        rows.append(row)
    rows.append([p+Vector((0, .004, -.001)) for p in rows[-1]])
    objs.append(grid('placket', rows, flip=False))
    if c0.get('tee'): bpy.data.objects.remove(objs.pop())
    for j in () if c0.get('tee') else (1, 6, 11, 16) if H < .4 else range(1, 18, 2):
        p = rows[j][3]; vs = [Vector((.0055*math.cos(a), 0, .0055*math.sin(a))) for a in np.linspace(0, 2*math.pi, 10, endpoint=False)]
        objs.append(grid('btn', [[p+v*1. for v in vs], [p+v+Vector((0, -.0022, 0)) for v in vs], [p+v*.75+Vector((0, -.003, 0)) for v in vs], [p+v*.05+Vector((0, -.0022, 0)) for v in vs]], closed_u=True))
        set_vcol(objs[-1], (.35, .28, .2) if not c0.get('gold') else (1., .55, .16))
    for s in ('l', 'r'):
        l = min((q for q in L if q is not neck), key=lambda q: -(1 if s == 'l' else -1)*(sum(q, Vector())/len(q)).x); c = sum(l, Vector())/len(l); ax = (J['lowerarm_'+s]-J['hand_'+s]).normalized()
        u = ax.orthogonal().normalized(); w = ax.cross(u); rr = []
        if c0.get('sleeve', 1) < 0: continue
        for t, off in ((-.008, -.005), (-.009, .001), (-.005, .0045), (.040, .0045), (.044, .0005)):
            hs = []
            for a in np.linspace(0, 2*math.pi, 20, endpoint=False):
                d = u*math.cos(a)+w*math.sin(a); p = c+ax*max(t, .006); h = bvh.ray_cast(p, d, .12); hs.append((h[3] if h[0] else .045, d))
            rs = np.array([h[0] for h in hs])
            for _ in range(3): rs = np.maximum(rs, (np.roll(rs, 1)+np.roll(rs, -1))/2)
            row = [c+ax*t+d*(q+off) for q, (_, d) in zip(rs, hs)]
            rr.append(row)
        objs.append(grid('cuff', rr, closed_u=True))
    for o in objs:
        X = co(o.data); N = normals(o.data); ref = J['spine_03'] if o.name[:4] != 'cuff' else (J['hand_l'] if X[:, 0].mean() > 0 else J['hand_r'])
        if o.name[:4] in ('cuff', 'plac', 'btn', 'btn.'):
            d = X-np.array(ref);
            if o.name[:4] != 'cuff': d = np.tile([0, -1., 0], (len(X), 1))
            else: d = X-X.mean(0)
            if np.mean(np.sum(d*N, 1)) < 0: o.data.flip_normals()
        copy_weights(o, k); box_uv(o)
        if o.name[:3] != 'btn': set_vcol(o, color if not c0.get('gold') else (.9, .55, .2))
    return objs

# ------------------------------------------------------------------ texture proprie
def tex_hair():
    """atlante unico: 4 ciocche (sx), sopracciglia (alto dx), ciglia (basso dx)"""
    if 'hair' in bpy.data.images: return bpy.data.images['hair']
    n = 1024; A = np.zeros((n, n)); L = np.full((n, n), .75); r = np.random.default_rng(3)
    for col in range(4):
        x0 = col*128
        for k in range(44):
            u = r.uniform(8, 120); top = n-1-r.integers(0, 230); ln = int(top*r.uniform(.62, .99)*(1-.35*abs(u-64)/54)); lum = r.uniform(.30, 1.)**1.2
            f, ph, am = r.uniform(1, 2.6), r.uniform(0, 6.3), r.uniform(1, 7); drift = r.normal(0, 9)+(64-u)*.35
            ys = np.arange(top-ln, top+1); t = (top-ys)/ln; xs = x0+u+drift*t**1.6+am*np.sin(f*t*3+ph)*t; w = .75*(1-t**2)+.45
            for dx in range(-3, 4):
                xi = np.clip(np.round(xs+dx).astype(int), x0+1, x0+126); a = np.clip(w+.5-np.abs(xs-np.round(xs+dx)), 0, 1)
                m = a > A[ys, xi]*.75; L[ys, xi] = np.where(m, lum*(.8+.2*t), L[ys, xi]); A[ys, xi] = np.maximum(A[ys, xi], a)
    for f, y0 in (('eyebrows/eyebrow010/eyebrow010.png', 512), ('eyelashes/eyelashes01/eyelashes01.png', 0)):
        a = load_px(os.path.join(SYS, f)); k = a.shape[0]//512; al = a[:k*512, :k*512, 3].reshape(512, k, 512, k).mean((1, 3)); A[y0:y0+512, 512:] = np.clip(al*2.2, 0, 1); L[y0:y0+512, 512:] = .8
    global HAIR_A; HAIR_A = (A+np.roll(A, 2, 0)+np.roll(A, -2, 0)+np.roll(A, 2, 1)+np.roll(A, -2, 1))/5; return image('hair', np.dstack([L, L, L, A]), jpeg=False)
def tex_solid():
    """capelli tirati, opachi: striature lungo v"""
    n = 256; r = np.random.default_rng(8); u = np.convolve(np.tile(r.uniform(.45, 1., n), 3), [.25, .5, .25], 'same')[n:2*n]; y = np.arange(n)[:, None]/n*2*math.pi; L = np.clip(u[None]*(1+.10*np.sin(y+np.arange(n)[None]*.4)), 0, 1); return image('hair_solid', np.dstack([L]*3))
def solid_mat(): return mat('hair_solid', (1, 1, 1), .50, img=tex_solid(), double=True)
def dahri_mat():
    """guscio della barba: ciocche verticali chiare (il colore e' nei vertici) e normal map a fili, cosi' la luce scorre lungo i peli"""
    if 'hair_dahri' in bpy.data.materials: return bpy.data.materials['hair_dahri']
    n = 512; r = np.random.default_rng(9); ys = np.arange(n)[:, None]/n
    H = np.zeros((n, n))
    for s, k in ((1, .5), (3, .35), (9, .25)):   # fili sottili, ciocche, masse: onde lente lungo v
        u = np.convolve(np.tile(r.normal(0, 1, n//s).repeat(s), 3), np.ones(s)/s, 'same')[n:2*n]; ph = r.uniform(0, 6.3, n)
        H += k*np.roll(u[None].repeat(n, 0), 0, 1)*(1+.15*np.sin(2*np.pi*ys*3+ph[None]))
    H = np.stack([np.roll(H[i], int(4*math.sin(i/n*2*math.pi*2))) for i in range(n)])   # le ciocche ondeggiano
    H = (H-H.min())/np.ptp(H); L = .74+.26*H; gx = (np.roll(H, -1, 1)-np.roll(H, 1, 1))*2.2; gy = (np.roll(H, -1, 0)-np.roll(H, 1, 0))*.4
    nz = 1/np.sqrt(1+gx*gx+gy*gy); nor = np.dstack([.5-.5*gx*nz, .5-.5*gy*nz, .5+.5*nz])
    return mat('hair_dahri', (1, 1, 1), .48, img=image('hair_dahri', np.dstack([L]*3)), nor=image('hair_dahri_n', nor, srgbspace=False), double=True)
def tex_voile():
    """normal map: mussola sottile della dastar, pieghine nel senso della lunghezza (u)"""
    if 'voile_n' in bpy.data.images: return bpy.data.images['voile_n']
    n = 512; r = np.random.default_rng(5); H = np.zeros((n, n)); fy, fx = np.meshgrid(np.fft.fftfreq(n)*n, np.fft.fftfreq(n)*n, indexing='ij')
    for sx, sy, a in ((3, 26, 1.), (9, 60, .5), (60, 90, .16)):
        w = np.exp(-(fx/sx)**2-(fy/sy)**2)*(np.abs(fy) > 2); h = np.fft.ifft2(np.fft.fft2(r.normal(size=(n, n)))*w).real; H += a*h/h.std()
    gx = (np.roll(H, -1, 1)-np.roll(H, 1, 1)); gy = (np.roll(H, -1, 0)-np.roll(H, 1, 0)); k = .22
    N = np.dstack([-gx*k, -gy*k, np.ones((n, n))]); N /= np.linalg.norm(N, axis=2, keepdims=True); return image('voile_n', N*.5+.5, srgbspace=False)

def tex_kadhai(name, base, gold):
    """stoffa ricamata: motivi a fiore (buti) sfalsati e puntini; piastrella di 0.24 m"""
    n = 512; y, x = np.mgrid[0:n, 0:n]/n; M = np.zeros((n, n)); d = lambda cx, cy: ((x-cx+.5) % 1-.5, (y-cy+.5) % 1-.5)
    for cx, cy in ((.25, .25), (.75, .75)):
        u, v = d(cx, cy); r = np.hypot(u, v); a = np.arctan2(v, u); M = np.maximum(M, (r < .115*(.55+.45*np.abs(np.cos(3*a)))) & (r > .022)); M = np.maximum(M, (np.abs(r-.145) < .006)*(np.cos(24*a) > -.3))
    for i in range(4):
        for j in range(4):
            if (i+j) % 2: u, v = d(i/4, j/4); M = np.maximum(M, np.hypot(u, v) < .016)
    th = .82+.18*np.sin((x+y)*n*.9); r = np.random.default_rng(2); b, g = np.array(base)/255, np.array(gold)/255; M = M[..., None]
    return image('kadhai_'+name, np.clip((b*(1-M)+g*th[..., None]*M)*(1+r.normal(0, .025, (n, n, 1))), 0, 1))
def zari_mat(): return mat('zari', srgb(206, 156, 66), .42, metal=.55, double=True)
def to_zari(o, test):
    o.data.materials.append(zari_mat()); k = len(o.data.materials)-1; V = o.data.vertices; uv = o.data.uv_layers[0].data
    for q in o.data.polygons:
        if test(q.center, uv[q.loop_indices[0]].uv): q.material_index = k
def make_kalgi(d):
    """spilla con piumino sul davanti della dastar dello sposo"""
    X = co(d.data); z = X[:, 2].min()+(np.ptp(X[:, 2]))*.56; h = bvh_of(d).ray_cast(Vector((0, -.6, z)), Vector((0, 1, 0))); p = h[0]+Vector((0, -.004, 0)); out = []
    for r, dz, yy, col in ((.019, 0, .006, (1, 1, 1)), (.008, 0, .011, (.9, .05, .10)), (.009, -.026, .006, (1, 1, 1)), (.007, .024, .006, (1, 1, 1))):
        rows = [[p+Vector((r*math.cos(b)*math.sin(a), -yy*math.cos(b), dz+r*math.cos(b)*math.cos(a)*1.15)) if False else p+Vector((r*math.sin(b)*math.sin(a), -yy*math.cos(b), dz+r*math.sin(b)*math.cos(a)*1.15)) for a in np.linspace(0, 2*math.pi, 12, endpoint=False)] for b in np.linspace(.12, math.pi/2, 4)]
        o = grid('kalgi', rows, closed_u=True); N = normals(o.data); [o.data.flip_normals() for _ in (0,) if N[:, 1].mean() > 0]; set_vcol(o, col); out.append(o)
    for i in range(9):
        a = (i-4)*.13; L = .105*(1-.05*abs(i-4)); rows = [[p+Vector((math.sin(a)*L*t+w*(.0045+.004*math.sin(t*3.1)), -.006-.016*t*t+.030*max(0, t-.6)**1.5, .024+math.cos(a)*L*t)) for w in (-1, 1)] for t in np.linspace(0, 1, 6)]
        o = grid('piuma', rows); set_vcol(o, (1.25, 1.35, 1.9)); out.append(o)
    for o in out: o.data.materials.append(zari_mat()); bind_all(o, 'head')
    return out
def torus(c, ax, r, r2, n=20, m=6, flat=1.):
    ax = Vector(ax).normalized(); u = ax.orthogonal().normalized(); w = ax.cross(u); return grid('torus', [[Vector(c)+(u*math.cos(a)+w*math.sin(a))*(r+r2*math.cos(b))+ax*r2*flat*math.sin(b) for b in np.linspace(0, 2*math.pi, m, endpoint=False)]+[Vector(c)+(u*math.cos(a)+w*math.sin(a))*(r+r2)] for a in np.linspace(0, 2*math.pi, n+1)])
def make_kara(J, bo):
    ax = J['middle_01_r']-J['hand_r']; q = J['hand_r']-ax*.12; d = (J['hand_r']-J['lowerarm_r']).normalized(); W = [Vector(v) for v in co(bo.data) if abs((Vector(v)-q).dot(d)) < .010 and (Vector(v)-q).length < .06]; q = sum(W, Vector())/len(W); o = torus(q, d, max((v-q-d*(v-q).dot(d)).length for v in W)+.0015, .0030, flat=1.7); N = normals(o.data); X = co(o.data); c = X.mean(0)
    if np.mean(np.sum(N*(X-c), 1)) < 0: o.data.flip_normals()
    o.data.materials.append(mat('steel_kara', srgb(196, 198, 202), .25, metal=1)); bind_all(o, 'hand_r'); return o
def make_jhumke(bo):
    X = co(bo.data)[vgroup_w(bo, 'ears') > .5]; out = []
    for s in (1, -1):
        q = X[X[:, 0]*s > 0]; e = q[np.argmin(q[:, 2])]; p = Vector(e)+Vector((s*.002, -.002, .003)); rows = [[p+Vector((r*math.cos(a), r*math.sin(a), z)) for a in np.linspace(0, 2*math.pi, 12, endpoint=False)] for r, z in ((.0015, .004), (.0045, .000), (.0015, -.005), (.0018, -.008), (.0070, -.012), (.0098, -.020), (.0102, -.023), (.0060, -.022))]
        o = grid('jhumka', rows, closed_u=True); N = normals(o.data); Y = co(o.data)-np.array(p)
        if np.mean(np.sum(N[:, :2]*Y[:, :2], 1)) < 0: o.data.flip_normals()
        o.data.materials.append(zari_mat()); bind_all(o, 'head'); out.append(o)
    return out
def make_braid(bo, back, f, J, col):
    """treccia a tre ciocche con paranda (nappa colorata) fino alla vita"""
    bv = bvh_of(bo, back); zt = f['ear_z']-.012; zb = J['spine_01'].z-.04; n = 74; C = []
    for i in range(n+1):
        z = zt+(zb-zt)*i/n; h = bv.ray_cast(Vector((0, .6, z)), Vector((0, -1, 0))); C.append(h[0].y+.017 if h[0] else .1)
    C = np.array(C); [C.__setitem__(slice(1, -1), np.maximum(C[1:-1], (C[2:]+C[:-2])/2)) for _ in range(60)]; out = []
    for k in range(3):
        rows = []; cs = []
        for i in range(n+1):
            t = i/n; ph = t*2*math.pi*6.5+k*2*math.pi/3; w = (1-.45*t)*smooth(-.03, .05, t); c = Vector((.0165*w*math.sin(ph), C[i]+.0085*w*math.sin(2*ph), zt+(zb-zt)*t)); r = .0135*(1-.45*t)
            rows.append([c+Vector((r*1.15*math.cos(a), r*math.sin(a), 0)) for a in np.linspace(0, 2*math.pi, 7, endpoint=False)]); pc = srgb(*((206, 30, 96) if k != 1 else (236, 180, 50))); g = smooth(.70, .73, t); cs += [[(x*(.7+.5*abs(math.sin(a*1.5+i)))*(1-g)+y*g) for x, y in zip(col, pc)] for a in range(7)]
        o = grid('braid', rows, closed_u=True, uv=lambda r, c: (c/7*.6, r*.045)); set_vcol(o, np.array(cs)); out.append(o)
    for i in range(16):
        a = i*2.399; q = Vector((.010*math.cos(a), C[-1]+.010*math.sin(a), zb+.012)); L = .13+.03*math.sin(i*3); rows = [[q+Vector((math.cos(a), math.sin(a), 0))*(.016*t)+Vector((w*.006*math.sin(a+1.57), w*.006, -L*t)) for w in (-1, 1)] for t in np.linspace(0, 1, 4)]; o = grid('nappa', rows, uv=lambda r, c: (.3*c, .3*r)); set_vcol(o, srgb(*((206, 30, 96), (236, 180, 50), (40, 130, 120))[i % 3])); out.append(o)
    for o in out:
        N = normals(o.data); o.data.materials.append(solid_mat())
        if o.name[:5] == 'braid' and np.mean((N*(co(o.data)-np.array([0, C.mean(), (zt+zb)/2])))[:, 1]) < 0: o.data.flip_normals()
        copy_weights(o, back, 5, ARM2CL); G = {}
        for v in o.data.vertices:
            k = smooth(J['neck_01'].z-.02, J['neck_01'].z+.09, v.co.z)
            if k > 0: w = {o.vertex_groups[e.group].name: e.weight*(1-k) for e in v.groups}; w['head'] = w.get('head', 0)+k; [g.remove([v.index]) for g in o.vertex_groups]; put_weights(o, G, v.index, w)
    return out
ARM2CL = {a+s: 'clavicle'+s for a in ('upperarm', 'lowerarm', 'hand') for s in ('_l', '_r')}
def make_dupatta(back, J, color):
    """chunni moderna: appoggiata sulle spalle, U sul petto, lembi dietro; pieghe raccolte"""
    bv = bvh_of(back); sh = J['clavicle_l'].z+.045; X = co(back.data); zs = lambda x: X[(np.abs(X[:, 0]-x) < .015), 2].max(); W = 15; P0 = []
    ctl = [(.135, 1, .92), (.135, 1, 1.12), (.125, 1, 1.30), (.105, .7, None), (.095, -.6, None), (.085, -1, sh-.055), (.045, -1, sh-.135), (0, -1, sh-.155)]; ctl += [(-x, y, z) for x, y, z in ctl[-2::-1]]; rows = []; n = 88
    def hit(x, yd, z):
        if abs(yd) < 1: zz = zs(x); h = bv.ray_cast(Vector((x, .035*yd, zz+.2)), Vector((0, 0, -1))); return (h[0], Vector((0, .3*yd, 1)).normalized()) if h[0] else (Vector((x, 0, zz)), Vector((0, 0, 1)))
        h = bv.ray_cast(Vector((x, yd*.6, z)), Vector((0, -yd, 0))); return (h[0], Vector((0, yd, .15)).normalized()) if h[0] else (Vector((x, yd*.12, z)), Vector((0, yd, 0)))
    K = [hit(*c) for c in ctl]
    for i in range(n+1):
        u = i/n*(len(K)-1); j = min(int(u), len(K)-2); t = u-j; g = lambda q, k: K[min(max(q, 0), len(K)-1)][k]; cr = lambda k: .5*((2*g(j, k))+(g(j+1, k)-g(j-1, k))*t+(2*g(j-1, k)-5*g(j, k)+4*g(j+1, k)-g(j+2, k))*t*t+(3*g(j, k)-g(j-1, k)-3*g(j+1, k)+g(j+2, k))*t**3); P0.append((cr(0), cr(1).normalized()))
    for i in range(n+1):
        p, nn = P0[i]; d = (P0[min(i+1, n)][0]-P0[max(i-1, 0)][0]).normalized(); sd = d.cross(nn).normalized(); e = abs(i/n-.5)*2; w = .036+.055*smooth(.55, 1, e); row = []
        for k in range(W):
            x = k/(W-1)*2-1; q = p+sd*x*w; dd = -nn; h = bv.ray_cast(q+nn*.10, dd, .22); b = h[0] if h[0] and (h[0]-q).length < .07 else q; row.append(b+nn*(.008+.0065*(.5+.5*math.sin(k*2.35+1.3*math.sin(i*.09)+.7*noise.noise(Vector((k*.4, i*.06, 1)))))))
        rows.append(row)
    for _ in range(3): rows = [[(rows[max(i-1, 0)][k]+rows[i][k]*2+rows[min(i+1, n)][k])/4 for k in range(W)] for i in range(n+1)]
    o = grid('chunni', rows, uv=lambda r, c: (c*.035/.6, r*.026/.6)); N = normals(o.data)
    if np.mean([N[(n//2)*W+k][1] for k in range(W)]) > 0: o.data.flip_normals()
    copy_weights(o, back, 5, ARM2CL); o.data.materials.append(cloth_mat('cloth_chunni', color, .8)); rim(o, .0012, .004); shade(o); return o
def make_outfit(name, kind, q, bo, ti, J, f, fore):
    """una mesh = un completo"""
    c = dict(P[name], **q); pj = make_chadra(ti, bo, kind, J) if c.get('chadra') else make_pajama(ti, bo, kind, c, J); ku = make_kurta(ti, bo, pj, kind, c, J); full = ku.copy(); full.data = ku.data.copy(); full.name = 'kfull'; bpy.context.scene.collection.objects.link(full); solid = [bo, pj, ku]; extra = []; tm, lm = cloth_mat(*c['top']), cloth_mat(*c['low'], .9)
    if c.get('waistcoat'): sculpt_folds(full, J, .3); v = make_vest(full, J, (255, 255, 255), nehru=True); v.data.materials.clear(); v.data.materials.append(cloth_mat(*c['waistcoat'], .78)); extra.append(v); solid.append(v)
    if c.get('phulkari'): h = make_chunni(bo, full, f, J, (255, 255, 255)); h.data.materials.clear(); h.data.materials.append(cloth_mat('cloth_phulkari', (255, 255, 255))); extra.append(h); solid.append(h)
    sculpt_folds(ku, J)
    if c.get('phulkari'): outside(h, bvh_of(ku), .008)
    finish_cloth(ku, 9000 if not c.get('waistcoat') else 7600, (1, 1, 1), tm); cp = collar_placket(ku, J, (1, 1, 1), c)
    if name == 'player_f': [bpy.data.objects.remove(cp.pop(i)) for i in range(len(cp)-1, -1, -1) if cp[i].name[:4] == 'coll']
    for o in cp: o.data.materials.append(tm if not c.get('gold') else zari_mat())
    if c.get('gold'): [set_vcol(o, (1, 1, 1)) for o in cp]
    cull_hidden(pj, ku, c['hem']+.17)
    finish_cloth(pj, 5200 if c.get('chadra') or c.get('salwar') else 3400, (1, 1, 1), lm)
    if c.get('zari'):
        bm = bmesh.new(); bm.from_mesh(ku.data); vs = [v for v in bm.verts if abs(v.co.x) < .32]; t = set(vs); bmesh.ops.bisect_plane(bm, geom=vs+[e for e in bm.edges if t.issuperset(e.verts)]+[g for g in bm.faces if t.issuperset(g.verts)], plane_co=(0, 0, c['hem']+.035), plane_no=(0, 0, 1)); bm.to_mesh(ku.data); bm.free(); shade(ku); to_zari(ku, lambda q, uv: q.z < c['hem']+.035 and abs(q.x) < .32)
    for o in [ku, pj]+cp+extra: scale_uv(o, 1/.6)
    bv = bvh_of(*solid)
    for o in [ku, pj]: bake_ao(o, bv, .12, .8)
    for o in cp: bake_ao(o, bv, .03, .35)
    for o in extra: bake_ao(o, bv, .10, .7)
    out = [ku, pj]+cp+extra
    if c.get('sleeve', 1) < 1 and fore: g = fore.copy(); g.data = fore.data.copy(); bpy.context.scene.collection.objects.link(g); out.append(g)
    o = join(out, kind); full.name = 'done'; return o, full
def make_lod(name, rig, body, tur, shell, outfit=None):
    """versione lontana <=4k tri: pelle texturizzata + un solo materiale a colori vertice (il player tiene dastar_cloth tingibile)"""
    vm = mat('lod_'+name, (1, 1, 1), .9, double=True); parts = []; budget = {'skin': 850, 'cloth': 1750, 'dastar': 800, 'jutti': 160}; n = body.data.materials
    groups = {'skin': [i for i, m in enumerate(n) if m.name[:5] == 'skin_'], 'cloth': [i for i, m in enumerate(n) if m.name[:4] in ('tex_', 'kadh', 'zari')], 'dastar': [i for i, m in enumerate(n) if m.name[:7] == 'dastar_'], 'jutti': [i for i, m in enumerate(n) if m.name[:5] == 'jutti']}
    src = [(g, body, ids) for g, ids in groups.items() if ids]+([('dastar', tur, [0])] if tur else [])+([('cloth', outfit, list(range(len(outfit.data.materials))))] if outfit else [])
    for g, o0, ids in src:
        o = o0.copy(); o.data = o0.data.copy(); o.name = 'lodp'; bpy.context.scene.collection.objects.link(o); o.modifiers.clear(); o.parent = None; col = get_vcol(o); fac = np.ones((len(col), 3))
        for q in o.data.polygons:
            m = o.data.materials[q.material_index]; c = np.array(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:3]); c = np.array(P[name]['kurta_lin']) if m.name[:4] == 'kadh' else c
            for v in q.vertices: fac[v] = c
        if g != 'skin' and not tur or g in ('cloth', 'jutti'): set_vcol(o, np.clip(col*fac, 0, 1))
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in ids], context='FACES')
        if g == 'cloth': bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0004)
        bm.to_mesh(o.data); bm.free(); n = body.data.materials; m = n[ids[0]] if g == 'skin' else (tur.data.materials[0] if g == 'dastar' and tur else vm); decimate(o, budget[g]); o.data.materials.clear(); o.data.materials.append(m)
        for q in o.data.polygons: q.material_index = 0
        shade(o); parts.append(o)
    for o in shell: decimate(o, 220); o.data.materials.clear(); o.data.materials.append(vm); shade(o); parts.append(o)
    o = join(parts, name+'_lod1'); limit_weights(o); o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig; t = sum(len(q.vertices)-2 for q in o.data.polygons); assert t <= 4000, t; print(f'## {name}_lod1: {t} tri'); return o
def islands(me):
    """isole UV -> id per faccia"""
    uv = me.uv_layers[0].data; par = {}
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    keys = []
    for p in me.polygons:
        ks = [(me.loops[l].vertex_index, round(uv[l].uv.x, 4), round(uv[l].uv.y, 4)) for l in p.loop_indices]; keys.append(ks[0])
        for k in ks: par.setdefault(k, k)
        for k in ks[1:]: par[f(k)] = f(ks[0])
    ids = {}; return np.array([ids.setdefault(f(k), len(ids)) for k in keys])

def bare_copy(o, reg, uv, name):
    """corpo intero nudo per il bagno: le facce che make_skin butta (reg < 0), con le UV originali di MPFB"""
    q = o.copy(); q.data = o.data.copy(); q.name = name+'_bare'; bpy.context.scene.collection.objects.link(q); q.data.uv_layers[0].data.foreach_set('uv', uv.ravel())
    bm = bmesh.new(); bm.from_mesh(q.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if reg[f.index] >= 0 and reg[f.index] != 4], context='FACES'); bm.to_mesh(q.data); bm.free(); return q   # 4 = avambracci: sotto le maniche lunghe non c'e' altra pelle
def bare_finish(q, img, m, tone, name, J, c):
    """pelle intera con lo stesso tono del viso, ~7k tri, e il kachhera bianco: una fascia della pelle spinta fuori di 7 mm"""
    k = max(1, img.shape[0]//1024); im = img[::k, ::k]; lum = im.mean(2, keepdims=True)/m.mean(); out = np.clip(tone*(im/m)**1.12*np.clip(lum, .3, 1.2)**.15*.97, 0, 1)
    out = np.where(out <= .0031308, out*12.92, 1.055*out**(1/2.4)-.055); me = q.data
    n = sum(len(p.vertices)-2 for p in me.polygons); d = q.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, 6200/n); apply_mods(q); me = q.data
    me.materials.clear(); me.materials.append(mat('skin_bare_'+name, (1, 1, 1), .58, img=image(name+'_bare', out))); shade(q); set_vcol(q, (1, 1, 1))
    zlo = J['thigh_l'].z-.42*(J['thigh_l'].z-J['calf_l'].z); zhi = J['pelvis'].z+.09
    kc = q.copy(); kc.data = me.copy(); kc.name = 'kach'; bpy.context.scene.collection.objects.link(kc); bm = bmesh.new(); bm.from_mesh(kc.data)
    hx = abs(J['thigh_l'].x)+.12; bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) > hx], context='FACES')   # in A-pose i polsi pendono all'altezza del bacino: fuori
    for z, keep_up in ((zhi, False), (zlo, True)):      # taglio netto all'elastico e a meta' coscia, non a dentelli di triangoli
        g = bm.verts[:]+bm.edges[:]+bm.faces[:]; bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_outer=not keep_up, clear_inner=keep_up)
    bm.normal_update()
    for v in bm.verts: v.co += v.normal*.007
    bm.to_mesh(kc.data); bm.free(); kc.data.materials.clear(); kc.data.materials.append(mat('cloth_kachhera', srgb(243, 240, 232), .9)); set_vcol(kc, (1, 1, 1)); shade(kc)
    o = join([q, kc], name+'_bare'); limit_weights(o); c['bare_obj'] = o
def make_skin(b, bo, name, c, J, bmask, zcol, f, face):
    """testa+collo, mani, collo del piede con atlante dedicato; il corpo nascosto viene eliminato"""
    o = bo.copy(); o.data = bo.data.copy(); o.name = name+'_skin'; bpy.context.scene.collection.objects.link(o); me = o.data
    if c['beard']:      # la barba dipinta sborda di un anello oltre il guscio: il bordo a scalini del guscio cade sul dipinto (non su labbra e narici)
        E = np.array([e.vertices[:] for e in me.edges]); nb = np.zeros(len(bmask)); np.maximum.at(nb, E[:, 0], bmask[E[:, 1]]); np.maximum.at(nb, E[:, 1], bmask[E[:, 0]]); Xv = co(me)
        keep = (vgroup_w(o, 'lips') > .3) | ((np.abs(Xv[:, 0]) < f['corner'][0]+.012) & (Xv[:, 2] > f['nosebase'])) | (vgroup_w(o, 'ears') > .3)
        bmask = np.where(keep, bmask, np.maximum(bmask, .85*nb))
    at = me.attributes.new('beard', 'FLOAT', 'POINT'); at.data.foreach_set('value', bmask.astype(np.float32))
    isl = islands(me); uv = np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    P = me.polygons; cen = np.array([uv[list(p.loop_indices)].mean(0) for p in P]); ic = np.array([cen[isl == k].mean(0) for k in range(isl.max()+1)])[isl]
    X = co(me); fc = np.array([X[list(p.vertices)].mean(0) for p in P]); reg = np.full(len(P), -1)
    hz = J['hand_l']; wl = np.array([min(np.dot(q-np.array(J['hand_'+s]), np.array((J['lowerarm_'+s]-J['hand_'+s]).normalized())) for s in 'lr' if (q[0] > 0) == (s == 'l')) if abs(q[0]) > .3 else 9 for q in fc])
    mouth = (cen[:, 0] > .74) & (cen[:, 1] < .15); big = np.bincount(isl)[isl] > 150
    pl = np.array(Vector((0, -.42, 1)).normalized()); above = (fc-np.array(zcol))@pl > -.014
    reg[(ic[:, 0] > .63) & (ic[:, 1] > .15) & above & big] = 0
    reg[(ic[:, 0] <= .63) & above & big & (np.abs(fc[:, 0]) < .12) & (fc[:, 2] > 1.2) & (reg < 0)] = 3
    slv = c.get('sleeve', 1)
    if slv < 1:
        E = {s: ((J['lowerarm_'+s].lerp(J['hand_'+s], slv), J['hand_'+s]-J['lowerarm_'+s]) if slv > 0 else (J['upperarm_'+s].lerp(J['lowerarm_'+s], 1+slv), J['lowerarm_'+s]-J['upperarm_'+s])) for s in 'lr'}
        reg[np.array([abs(q[0]) > .24 and (Vector(q)-E['l' if q[0] > 0 else 'r'][0]).dot(E['l' if q[0] > 0 else 'r'][1].normalized()) > -.05 for q in fc])] = 4
    reg[(wl < .055) & ((slv == 1) | (ic[:, 1] < .2)) & (np.abs(fc[:, 0]) > .3)] = 1
    ft = X[X[:, 2] < .1]; fu = (ft[:, 1].max()-fc[:, 1])/np.ptp(ft[:, 1]); reg[(fc[:, 2] < .13) & (fc[:, 2] > .018) & (fu < .66)] = 2
    if c.get('bare'): c['bare_obj'] = bare_copy(o, reg, uv, name)
    S = c['atlas']; k = S/2048; img = load_px(os.path.join(SYS, 'skins', c['skin'])); n = img.shape[0]
    img = np.where(img[..., :3] <= .04045, img[..., :3]/12.92, ((img[..., :3]+.055)/1.055)**2.4)
    slot = {0: (4, 4, 1010, 1850), 1: (1028, 4, 1010, 430), 2: (1028, 450, 700, 340), 3: (1028, 810, 1010, 560), 4: (1028, 1390, 1010, 640)}; out = np.zeros((S, S, 3)); nuv = uv.copy()
    for r, (x, y, w, h) in slot.items():
        ls = [l for p in P if reg[p.index] == r for l in p.loop_indices]
        if not ls: continue
        lo, hi = uv[ls].min(0)-.004, uv[ls].max(0)+.004; w, h, x, y = w*k, h*k, x*k, y*k
        nuv[ls] = ((uv[ls]-lo)/(hi-lo)*[w, h]+[x, y])/S
        gx, gy = np.meshgrid((np.arange(int(w))+.5)/w, (np.arange(int(h))+.5)/h); px = np.clip((lo[0]+gx*(hi-lo)[0])*n-.5, 0, n-1.001); py = np.clip((lo[1]+gy*(hi-lo)[1])*n-.5, 0, n-1.001)
        ix, iy = px.astype(int), py.astype(int); fx, fy = (px-ix)[..., None], (py-iy)[..., None]
        out[int(y):int(y)+int(h), int(x):int(x)+int(w)] = (img[iy, ix]*(1-fx)+img[iy, ix+1]*fx)*(1-fy)+(img[iy+1, ix]*(1-fx)+img[iy+1, ix+1]*fx)*fy
    me.uv_layers[0].data.foreach_set('uv', nuv.ravel())
    # correzione colore: media della guancia -> tono punjabi, con piu' variazione di croma
    nz = X[bo['nose']]; chk = (np.abs(np.abs(fc[:, 0])-.035) < .015) & (np.abs(fc[:, 2]-nz[2]-.012) < .02) & (fc[:, 1] < nz[1]+.06)
    fr = (reg == 0) & (np.abs(fc[:, 0]) < .055) & (fc[:, 2] > f['chin'][2]) & (fc[:, 2] < f['nz'][2]+.09) & (fc[:, 1] < f['ear_y']-.01); ar = np.array([p.area for p in me.polygons])*fr; pick = np.random.default_rng(1).choice(len(ar), 4000, p=ar/ar.sum()); m = np.median([img[int(q[1]*n), int(q[0]*n)] for q in cen[pick]], 0); print('## pelle', name, chk.sum(), fr.sum(), np.round(m, 3)); tone = np.array(srgb(*c['tone']))
    lum = out.mean(2, keepdims=True)/m.mean(); out = tone*(out/m)**1.12*np.clip(lum, .3, 1.2)**.15
    if c.get('bare'): bare_finish(c['bare_obj'], img, m, tone, name, J, c)
    for r, (x, y, w, h) in slot.items():        # mani, piedi, collo e braccia: stesso tono del viso
        if r and (reg == r).any():
            z = (slice(int(y*k), int(y*k)+int(h*k)), slice(int(x*k), int(x*k)+int(w*k))); av = np.where(reg == r, [q.area for q in me.polygons], 0); pk = np.random.default_rng(2).choice(len(av), 1500, p=av/av.sum()); cu = np.array([nuv[list(me.polygons[int(i)].loop_indices)].mean(0) for i in pk]); mm = np.median([out[int(q[1]*S), int(q[0]*S)] for q in cu], 0); out[z] = out[z]*(tone*(.93 if r in (1, 2) else 1)/mm)
    r2 = np.random.default_rng(c['seed']); out *= 1+r2.normal(0, .028, (S, S, 1))
    B = raster(me, nuv, reg == 0, 'beard', S)
    for _ in range(3): B = (B*2+np.roll(B, 3, 0)+np.roll(B, -3, 0)+np.roll(B, 3, 1)+np.roll(B, -3, 1))/6   # bordo morbido, non i segmenti dei triangoli
    if c['beard']:
        fine = np.clip(r2.normal(.62, .35, (S//2, S//2)).repeat(2, 0).repeat(2, 1), 0, 1); col = np.array(srgb(*c['beard']['color'])); a = np.clip((B-.02)*5*(.8+.2*fine), 0, .96)[..., None]   # piena gia' dove inizia il guscio: il suo bordo cade su barba dipinta, non su pelle
        out = out*(1-a)+(np.array(srgb(*c['hair']))*.8+tone*.05)*a
    paint_face(me, nuv, reg, S, out, tone, c, f, bo, face)
    out = np.clip(out, 0, 1); out = np.where(out <= .0031308, out*12.92, 1.055*out**(1/2.4)-.055)
    ti = image(name+'_skin', out)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if reg[f.index] < 0], context='FACES'); bm.to_mesh(me); bm.free()
    g = o.vertex_groups.new(name='dec'); X = co(me); fz = f['nz']; bw = np.zeros(len(X)); me.attributes['beard'].data.foreach_get('value', bw)
    for i, q in enumerate(X): g.add([i], .02 if q[1] < f['ear_y']+.01 and f['chin'][2]-.01 < q[2] < fz[2]+.075 or bw[i] > .02 else 1, 'REPLACE')   # sotto la barba la pelle resta fitta: decimata sporgerebbe dal guscio
    n = sum(len(p.vertices)-2 for p in me.polygons); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, c['skin_tris']/n); m.vertex_group = 'dec'; m.vertex_group_factor = 1 if c['atlas'] > 1024 else .35; apply_mods(o); me = o.data
    me.materials.clear(); me.materials.append(mat('skin_'+name, (1, 1, 1), .55, img=ti)); shade(o); limit_weights(o); set_vcol(o, (1, 1, 1)); return o
def hairline(p, f, yc):
    """quota dell'attaccatura dei capelli per l'azimut del punto (0 = fronte)"""
    a = math.degrees(math.atan2(abs(p[0]), -(p[1]-yc))); T = f['top']-f['nz'][2]; n = f['nz'][2]
    return float(np.interp(a, (0, 25, 45, 60, 74, 88, 105, 130, 180), (n+.605*T, n+.595*T, n+.545*T, n+.43*T, f['ear_top']-.004, f['ear_top']-.002, f['ear_z']-.004, f['lobe']-.022, f['lobe']-.034)))
def head_yc(bo): X = co(bo.data)[vgroup_w(bo, 'scalp') > .5]; return (X[:, 1].min()+X[:, 1].max())/2-.004
def paint_face(me, nuv, reg, S, out, tone, c, f, bo, face):
    """sulla pelle: palpebre meno rosse, sopracciglia, rima ciliare (kajal), attaccatura dei capelli. Restano visibili anche quando le card spariscono nei mipmap"""
    from mathutils.geometry import barycentric_transform as bt
    X = co(me); sh = np.array([1., 2., 1.]); Q = []
    for k in range(3): me.attributes.new('pk%d' % k, 'FLOAT', 'POINT').data.foreach_set('value', (X[:, k]+sh[k]).astype(np.float32)); Q.append(raster(me, nuv, reg == 0, 'pk%d' % k, S)); me.attributes.remove(me.attributes['pk%d' % k])
    ok = Q[0] > 0; yy, xx = np.nonzero(ok); P = np.stack([q[ok] for q in Q], 1)-sh; col = out[ok]; eye = co(face[0].data); ec = eye[eye[:, 0] > 0].mean(0); d = np.linalg.norm(np.abs(P*[1, 0, 0])+P*[0, 1, 1]-ec, axis=1)
    k = np.clip((.034-d)/.012, 0, 1)*(P[:, 1] < ec[1]+.03); k = (k*k*(3-2*k)*.82)[:, None]; lum = np.clip(col.mean(1, keepdims=True)/tone.mean(), .55, 1.12); col = col*(1-k)+tone*lum**.8*k
    for o, near, dark in ((face[1], .007, None), (face[2], .0032, .78 if not c['sex'] else .5)):
        bv = bvh_of(o); ps = o.data.polygons; uv = o.data.uv_layers[0].data; bb = co(o.data); lo, hi = bb.min(0)-near, bb.max(0)+near; ink = np.array(get_vcol(o)[0][:3])
        for i in np.nonzero(((P > lo) & (P < hi)).all(1))[0]:
            v = Vector(P[i]); q, _, j, dd = bv.find_nearest(v, near)
            if q is None: continue
            if dark: col[i] = col[i]*(1-dark*(1-smooth(near*.35, near, dd)))+ink*dark*(1-smooth(near*.35, near, dd))*.5; continue
            pl = ps[bv.src[j]] if hasattr(bv, 'src') else ps[j]; best = None
            vs = [o.data.vertices[t].co for t in pl.vertices]; us = [Vector((*uv[l].uv, 0)) for l in pl.loop_indices]
            for t in ((0, 1, 2), (0, 2, 3)) if len(vs) == 4 else ((0, 1, 2),):
                w = bt(q, *[vs[x] for x in t], Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))); e = min(w)
                if best is None or e > best[0]: best = (e, bt(q, *[vs[x] for x in t], *[us[x] for x in t]))
            a = HAIR_A[min(1023, max(0, int(best[1].y*1024))), min(1023, max(0, int(best[1].x*1024)))]*.60*(1-smooth(near*.6, near, dd)); col[i] = col[i]*(1-a)+ink*a
    if c.get('hair'):
        yc = head_yc(bo); hl = np.array([hairline(p, f, yc) for p in P[::1]]); r = np.random.default_rng(c['seed']); st = np.interp((np.arctan2(P[:, 2]-f['ear_z'], np.abs(P[:, 0])+.004)*90) % 512, np.arange(512), r.uniform(0, 1, 512)); a = np.clip((P[:, 2]-hl+.004*(st-.5)*2)/.007, 0, 1)*(P[:, 2] > f['chin'][2]); part = np.exp(-(P[:, 0]/.0013)**2)*(P[:, 1] < yc+.02)*.6*(not c['sex']); a = (a*(1-part)*.96)[:, None]; col = col*(1-a)+np.array(srgb(*c['hair']))*(.6+.6*st)[:, None]*a
    out[ok] = col
def raster(me, uv, fmask, attr, S):
    at = me.attributes[attr].data; M = np.zeros((S, S))
    for p in me.polygons:
        if not fmask[p.index]: continue
        ls = list(p.loop_indices); vs = list(p.vertices); val = [at[v].value for v in vs]
        if max(val) <= 0: continue
        for t in ((0, 1, 2), (0, 2, 3)) if len(ls) == 4 else ((0, 1, 2),):
            a, b, c = (uv[ls[i]]*S for i in t); x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)-1; x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)+2
            gx, gy = np.meshgrid(np.arange(x0, x1)+.5, np.arange(y0, y1)+.5); d = (b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(d) < 1e-9: continue
            u = ((b[1]-c[1])*(gx-c[0])+(c[0]-b[0])*(gy-c[1]))/d; v = ((c[1]-a[1])*(gx-c[0])+(a[0]-c[0])*(gy-c[1]))/d; w = 1-u-v; ins = (u > -.02) & (v > -.02) & (w > -.02)
            yy, xx = np.nonzero(ins); yi, xi = np.clip(yy+y0, 0, S-1), np.clip(xx+x0, 0, S-1); M[yi, xi] = (u*val[t[0]]+v*val[t[1]]+w*val[t[2]])[ins]
    return M

# ------------------------------------------------------------------ viso: barba, sopracciglia, occhi
def landmarks(bo):
    X = co(bo.data); hd = vgroup_w(bo, 'head') > .6; lips = vgroup_w(bo, 'lips') > .5; ears = vgroup_w(bo, 'ears') > .5
    f = {}; mid = np.abs(X[:, 0]) < .004; i = np.where(hd)[0]; f['nose'] = int(i[np.argmin(X[i, 1])]); N = X[f['nose']]
    f['lip'] = X[lips]; f['liptop'] = X[lips & mid, 2].max(); f['lipy'] = X[lips, 1].min(); f['corner'] = X[lips][np.argmax(X[lips, 0])]
    q = X[hd & mid & (X[:, 1] < f['lipy']+.03) & (X[:, 2] < X[lips, 2].min())]; f['chin'] = q[np.argmin(q[:, 2])]; f['chinfront'] = q[:, 1].min()
    q = X[hd & mid & (X[:, 2] > f['liptop']+.002) & (X[:, 2] < N[2])]; q = q[q[:, 1] < f['lipy']+.03]; f['nosebase'] = q[np.argmax(q[:, 1]), 2]
    f['ears'] = np.where(ears)[0]; f['ear_y'] = X[ears, 1].min(); f['ear_z'] = X[ears, 2].mean(); f['ear_top'] = X[ears, 2].max(); f['lobe'] = X[ears, 2].min(); f['top'] = X[hd, 2].max(); f['nz'] = N; bo['nose'] = f['nose']; return f
def beard_mask(bo, f, only_m=False):
    X = co(bo.data); hd = vgroup_w(bo, 'head')+vgroup_w(bo, 'neck_01'); lips = vgroup_w(bo, 'lips'); ears = vgroup_w(bo, 'ears'); M = np.zeros(len(X)); cx, cyy, cz = f['corner']; N = normals(bo.data)
    for i, (x, y, z) in enumerate(X):
        if hd[i] < .5 or lips[i] > .5 or ears[i] > .5 or z > f['ear_top'] or z < f['chin'][2]-.07: continue
        # davanti all'orecchio la barba sale fino alla basetta dipinta
        ax = abs(x); t = min(1, max(0, (y-f['ear_y'])/(cyy-f['ear_y']))); nn = .004*noise.noise(Vector((x*60, y*60, z*60)))
        tt = smooth(.15, 1, t); line = (f['ear_top']-.006)*(1-tt)+(cz+.014)*tt-.010*math.sin(math.pi*tt)+nn; up = smooth(line+.004, line-.007, z)
        q = min(1, max(0, (y-f['chin'][1])/(f['ear_y']-f['chin'][1]))); low = (f['chin'][2]-.022)*(1-q)+(f['lobe']-.030)*q; dn = smooth(low-.012, low+.008, z)
        bk = smooth(f['ear_y']+.022, f['ear_y']+.010, y) if z < f['lobe']-.004 else smooth(f['ear_y']+.012, f['ear_y']+.003, y)   # la basetta scende davanti al lobo fino alla mascella
        m = up*dn*bk
        if ax < cx+.006 and z > cz-.002: m = smooth(f['nosebase']+.001, f['nosebase']-.003, z)*smooth(cx+.014, cx+.002, ax)*(y < f['lipy']+.03)  # baffi
        lz = f['lip'][:, 2].min()
        if z < cz and z > lz-.008 and ax < cx*.8 and ax > .008: m *= .45
        if N[i][2] < -.3 and z > f['liptop']: m = 0
        M[i] = m if not only_m else (m*.8 if ax < cx+.012 and z > cz-.001 and y < f['lipy']+.03 else 0)
    return M
def cards(name, roots, tex_w, dark=None):
    """roots: (p, n, dirfunc, len, width, lift) -> strisce alpha; normali = normale della pelle (ombreggiatura morbida)"""
    V, F, UV, NN, COL = [], [], [], [], []; r = np.random.default_rng(11)
    for p, n, d, ln, w, lift, col in roots:
        K = 2 if ln < .022 else 3; k0 = len(V); c = r.integers(0, 4); u0, u1 = (c*128+4)/1024, (c*128+124)/1024
        if r.random() < .5: u0, u1 = u1, u0
        q = p+n*.0008; d = d.normalized(); side = d.cross(n).normalized(); tw = r.normal(0, .18); side = (side*math.cos(tw)+n*math.sin(tw)).normalized()
        for j in range(K+1):
            t = j/K; ww = w*(1-.35*t); pos = q+n*(lift*t**1.2)
            for sgn in (-1, 1): V.append(pos+side*sgn*ww/2+n*(-.0012 if sgn else 0)); UV.append((u0 if sgn < 0 else u1, 1-.10-t*.88)); NN.append((n*.8+d*.1+Vector((0, 0, .15))).normalized()); COL.append([x*(.85+.25*t) for x in col])   # radice appena piu' scura: sul guscio non devono sembrare buchi
            q = q+d*(ln/K); d = (d+Vector((0, -.02, -.30))).normalized()
        for j in range(K): a = k0+j*2; F.append((a, a+1, a+3, a+2))
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); o = link(name, me); l = me.uv_layers.new(name='UVMap')
    for i, lp in enumerate(me.loops): l.data[i].uv = UV[lp.vertex_index]
    # le facce devono guardare fuori: three.js inverte la normale sul retro
    for pl in me.polygons:
        if pl.normal.dot(NN[pl.vertices[0]]) < 0: pl.flip()
    me.update(); shade(o); me.normals_split_custom_set_from_vertices(NN); set_vcol(o, np.array(COL)); return o
def beard_shift(X, N, M, B, f):
    """spostamento per vertice del corpo: il volume della dahri (spessore lungo la normale, sotto il mento pende in giu' e in avanti)"""
    cx, cyy, cz = f['corner']; ax = np.abs(X[:, 0]); x, y, z = X.T
    ch = np.clip((.045-ax)/.035, 0, 1)*np.clip((cz-.010-z)/(cz-.014-f['chin'][2]), 0, 1)*(y < f['chin'][1]+.03); ch = ch*ch*(3-2*ch)
    under = np.clip((-.15-N[:, 2])/.5, 0, 1); mo = (z > cz-.001) & (ax < cx+.012) & (y < f['lipy']+.03)
    ln = B['jaw']*(1-ch)+B['chin']*ch; ln = np.where(z > f['lobe'], np.minimum(ln, B['cheek']*1.4), ln)
    w = np.clip((M-.22)/.4, 0, 1); w = w*w*(3-2*w)
    thick = np.where(mo, .0024, .0016+ln*.10); drop = np.where(mo, 0, ln*(.25*ch+.9*under)); fwd = np.where(mo, 0, ln*(.25*ch+.35*under))
    return (N*thick[:, None]+np.stack([0*x, -fwd, -drop], 1))*w[:, None]
def make_beard(bo, name, c, f, M, sk=None):
    """dahri piena: un guscio opaco con trama a ciocche che segue la mascella (niente buchi), piu' ciocche alpha sopra per il bordo morbido"""
    B = c['beard']; me = bo.data; r = np.random.default_rng(c['seed']+20); X = co(me); N = normals(me); col = np.array(srgb(*B['color'])); roots = []; cx, cyy, cz = f['corner']
    grey = B.get('grey', 0); white = np.array(srgb(214, 210, 204)); mean = col*(1-grey)+white*grey
    D = beard_shift(X, N, M, B, f); E = np.array([e.vertices[:] for e in me.edges]); k = np.bincount(E.ravel(), minlength=len(X))[:, None]+1
    for _ in range(6): S = D.copy(); np.add.at(S, E[:, 0], D[E[:, 1]]); np.add.at(S, E[:, 1], D[E[:, 0]]); D = S/k   # liscio lo spostamento, non la forma: niente pieghe e il guscio non rientra nella pelle
    dn = (D*N).sum(1); D += N*np.maximum(0, np.where(M > .22, .0018, 0)-dn)[:, None]   # nelle conche (sotto l'orecchio) la media accorcia lo spessore: almeno 1,8 mm sopra la pelle
    Y = X+D
    # guscio: pelle della zona barba spostata; ai bordi si assottiglia fino alla pelle
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    o0 = M > .22
    for v in bm.verts: v.co = Vector(Y[v.index])+Vector(N[v.index])*(.0009 if o0[v.index] else -.0015)   # l'anello esterno affonda appena nella pelle: il bordo e' l'intersezione, niente lembi
    on = o0.copy(); on[E[:, 0][o0[E[:, 1]]]] = True; on[E[:, 1][o0[E[:, 0]]]] = True; on &= vgroup_w(bo, 'lips') < .5   # piu' un anello di vertici: copre anche dove la zona e' larga un solo vertice
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not on[v.index]], context='VERTS')
    g = bpy.data.meshes.new('shell'); bm.to_mesh(g); bm.free(); o = link('shell', g)
    shade(o); uv = o.data.uv_layers[0].data; V = o.data.vertices
    if sk:      # la pelle decimata si scosta da quella originale di qualche mm: il guscio deve restarle sopra, o la guancia buca la barba
        b0, b1 = bvh_of(bo), bvh_of(sk)
        for v in V:
            q0, n0, _, _ = b0.find_nearest(v.co); q1, n1, _, _ = b1.find_nearest(v.co)
            if q0 is not None and q1 is not None and (v.co-q0).dot(n0) > 0 and (v.co-q1).dot(n1) < .0012: v.co += n1*(.0012-(v.co-q1).dot(n1))
    for i, lp in enumerate(o.data.loops): q = V[lp.vertex_index].co; uv[i].uv = (.25+math.atan2(q.x, -(q.y-f['ear_y']-.02))*.40, (.70-(f['ear_z']-q.z)*1.4))
    Z = co(o.data); set_vcol(o, np.clip(mean*.92*(1+.12*np.array([noise.noise(Vector(q*40)) for q in Z]))[:, None], 0, 1)); out = [o]
    # ciocche sulla superficie del guscio
    fs = [p for p in me.polygons if M[list(p.vertices)].mean() > .5]; ar = np.array([p.area*(1+2.2*(X[list(p.vertices)][:, 2].mean() > cz)*(X[list(p.vertices)][:, 1].mean() < f['lipy']+.03)) for p in fs]); pick = r.choice(len(fs), int(B['n']*.6)+1, p=ar/ar.sum())   # solo dentro il guscio: sulla pelle nuda sembravano scaglie
    pts = []
    for i in pick:
        vs = list(fs[i].vertices); w = r.dirichlet([1]*len(vs)); pts.append((w@X[vs], w@N[vs], w@M[vs], w@Y[vs]))
    pts.sort(key=lambda t: t[0][2])
    for p, n, m, q in pts:
        if r.random() > m*2.2: continue
        n = Vector(n).normalized(); x, y, z = p; s = 1 if x > 0 else -1; t = smooth(f['ear_y'], f['chin'][1], y); ch = smooth(.032, .006, abs(x))*smooth(cz-.012, f['chin'][2]+.004, z)*(1 if y < f['chin'][1]+.03 else .5)
        if z > cz-.001 and abs(x) < cx+.012 and y < f['lipy']+.03:      # baffi: verso i lati e in giu'
            d = Vector((s*(.85+14*abs(x)), -.12, -.62)); ln = .017+.008*r.random(); w = .010; lift = .003
        else:
            ln = B['cheek']*(1-t)+B['jaw']*t; under = n.z < -.45; ln = ln*(1-ch)+B['chin']*ch
            ln = max(ln, .017)
            if z > f['lobe']: ln = max(.014, min(ln, B['cheek']))
            d = Vector((s*.10*(1-ch)-x*2.*ch, -.25*t-.30*ch if not under else -.5, -1)); w = .009+.005*r.random(); lift = .002+ln*(.08 if not under else .03)
        d = (d-n*d.dot(n)*.9); d += Vector(r.normal(0, .13, 3)); k = r.uniform(.9, 1.1); cc = np.minimum(1, mean*1.2)   # stesso colore del guscio: ciocche chiare o scure a parte sembravano scaglie
        roots.append((Vector(q)-n*.0012, n, d, ln*r.uniform(.8, 1.15), w, lift*r.uniform(.6, 1.3), [min(1, v*k) for v in cc]))
    out.append(cards('beard', roots, 128))
    for o in out: bind_all(o, 'head')
    out[0].data.materials.append(dahri_mat()); out[1].data.materials.append(hair_mat())
    return out
def hair_mat(): return mat('hair', (1, 1, 1), .62, img=tex_hair(), alpha=True, double=True)
def make_face(b, name, c, f):
    """occhi, sopracciglia, ciglia del pacchetto CC0 adattati al viso"""
    out = []; e = HumanService.add_mhclo_asset(os.path.join(SYS, 'eyes/low-poly/low-poly.mhclo'), b, asset_type='Eyes', subdiv_levels=0, material_type='NONE', set_up_rigging=False, interpolate_weights=False, import_weights=False)
    ei = bpy.data.images.get('eye_brown')
    if not ei: a = load_px(os.path.join(SYS, 'eyes/materials/brown_eye.png')); k = a.shape[0]//512; a = a[:512*k, :512*k].reshape(512, k, 512, k, 4).mean((1, 3)); ei = image('eye_brown', np.clip(a[..., :3]*[.50, .42, .40], 0, 1))
    out.append((e, 0, (1, 1, 1), None)); gray = c['beard']['color'] if c['beard'] else c['hair']
    bc = tuple(x*.8 for x in srgb(*gray)) if c['age'] > .75 else srgb(40, 30, 25)
    for d, fn, oy, col in (('eyebrows', 'eyebrow010', .5, bc), ('eyelashes', 'eyelashes01', 0, srgb(14, 11, 10))):
        o = HumanService.add_mhclo_asset(os.path.join(SYS, d, fn, fn+'.mhclo'), b, asset_type=d.capitalize(), subdiv_levels=0, material_type='NONE', set_up_rigging=False, interpolate_weights=False, import_weights=False); out.append((o, 1, col, oy))
    # l'import mhclo elimina materiali: si creano dopo
    ms = (mat('eyes', (1, 1, 1), .12, img=ei), hair_mat()); res = []
    for o, m, col, oy in out:
        o.parent = None; o.modifiers.clear(); o.data.materials.clear(); o.data.materials.append(ms[m]); set_vcol(o, col); shade(o); bind_all(o, 'head')
        if oy is not None:
            if oy: set_co(o.data, co(o.data)+normals(o.data)*.0014+[0, -.0006, 0])
            if oy:      # estremita' interna piu' alta: sguardo disteso
                Y = co(o.data); ax = np.abs(Y[:, 0]); u = (ax-ax.min())/np.ptp(ax); zm = np.median(Y[:, 2]); Y[:, 2] = zm+(Y[:, 2]-zm)*(.80 if not c['sex'] else .95)+.0032*(1-u)-.0010*u; set_co(o.data, Y); bs = bvh_of(b)
                for v in o.data.vertices: q, nn, _, dd = bs.find_nearest(v.co); v.co = q+nn*.0014 if q is not None and dd < .01 else v.co
            for l in o.data.uv_layers[0].data: l.uv = (.5+.5*l.uv.x, oy+.5*l.uv.y)
        res.append(o)
    return res

# ------------------------------------------------------------------ dastar
def head_field(bo, f):
    """raggio della testa (senza orecchie) attorno all'asse, su griglia (z, azimut) levigata"""
    bv = bvh_of(bo); X = co(bo.data); sc = X[vgroup_w(bo, 'scalp') > .5]; yc = (sc[:, 1].min()+sc[:, 1].max())/2-.004; NA, NZ = 72, 30; z0, z1 = f['nz'][2]-.02, f['top']-.004; G = np.zeros((NZ, NA))
    for i in range(NZ):
        for j in range(NA):
            a = 2*math.pi*j/NA; z = z0+(z1-z0)*i/(NZ-1); h = bv.ray_cast(Vector((0, yc, z)), Vector((math.sin(a), -math.cos(a), 0))); G[i, j] = h[3] if h[0] else (G[i-1, j] if i else .08)
    for _ in range(3): G = (G*2+np.roll(G, 1, 1)+np.roll(G, -1, 1))/4; G[1:-1] = (G[1:-1]*2+G[2:]+G[:-2])/4
    def r(a, z):
        u = (a/(2*math.pi) % 1)*NA; j = int(u) % NA; fu = u-int(u); v = min(NZ-1.001, max(0, (z-z0)/(z1-z0)*(NZ-1))); i = int(v); fv = v-i
        return (G[i, j]*(1-fu)+G[i, (j+1) % NA]*fu)*(1-fv)+(G[i+1, j]*(1-fu)+G[i+1, (j+1) % NA]*fu)*fv
    return r, yc
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import dastars as D   # stessa costruzione della dastar del player
D.uvrect = lambda p, m=3: (0, 0, p['size'][0]/.14, p['size'][1]/.14)   # UV in metri/0.14 per la trama voile ripetuta, invece dell'atlante cotto
STYLE = {'patiala': 'dastar_patiala', 'morni': 'dastar_morni', 'parna': 'parna', 'patka': 'patka'}
REF = {}
def make_dastar(bo, f, style, matname, fifty=None, M=24):
    """dastar di tools/blender/dastars.py (larh, telo, capo, turla) adattata alla testa di chi la porta; niente texture cotte: trama voile e AO ai vertici"""
    X = co(bo.data); hv = (vgroup_w(bo, 'head')+vgroup_w(bo, 'neck_01')) > .4; F = [p.vertices[:] for p in bo.data.polygons if all(hv[i] for i in p.vertices)]
    top = max(X[i, 2] for q in F for i in q); sc = X[vgroup_w(bo, 'scalp') > .5]; yc = (sc[:, 1].min()+sc[:, 1].max())/2
    REF.setdefault('yc', yc); D.Head.YC = -.052+yc-REF['yc']   # dastars.py e' tarato sul player (YC = -.052)
    h = D.Head(BVHTree.FromPolygons([tuple(v) for v in X], F), top); g = h.G[20:40].mean(); REF.setdefault('g', g); k = g/REF['g']
    st = dict(D.STYLE[STYLE[style]], M=M, K=16); st.update(W=st['W']*k, Df=st['Df']*k, Db=st['Db']*k); S = D.Shape(st, h)
    parts = [D.band(S, i, sd) for i in range(S.n) for sd in ((1,) if S.one else (1, -1))]+([D.sheet(S)] if S.one else [])+[D.cap(S), D.rim(S, 40)]+([D.tuck(S)] if S.tuck else [])+([D.fan(S)] if S.fan else [])
    if S.tail: parts += [D.hang(S, 2.25, .030, .235, .042, (.022, .012), 3)]
    if S.joora: parts += [D.hang(S, D.PI-.10, .020, .075, .012, (.018, .012), 1), D.hang(S, D.PI+.10, .020, .060, .012, (-.018, .012), 5)]
    o = D.mesh('dastar', parts, S); o.data.materials.append(mat(matname, STYLE.get('_c', (1, 1, 1)), .78, nor=tex_voile())); objs = [o]
    if fifty and style in ('patiala', 'morni'):
        q = D.mesh('fifty', [D.fifty(S)], S); q.data.materials.append(mat('dastar_fifty' if matname == 'dastar_cloth' else matname+'_fifty', fifty, .75, nor=tex_voile())); objs.append(q)
    print(f'## dastar {style} {matname}: testa x{k:.3f}, yc {yc:.4f}', sum(len(p.vertices)-2 for x in objs for p in x.data.polygons), 'tri')
    o = join(objs, 'dastar_'+style); bind_all(o, 'head'); return o

# ------------------------------------------------------------------ accessori
def make_shoes(tights, J, name, color=(38, 24, 17)):
    """jutti: suola piatta, tomaia bassa, punta sottile rialzata"""
    o = tights.copy(); o.data = tights.data.copy(); o.name = name+'_jutti'; bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > .16 or abs(v.co.x) > .3], context='VERTS'); bm.normal_update()
    X = [v.co.copy() for v in bm.verts]; y0 = min(p.y for p in X); y1 = max(p.y for p in X); L = y1-y0
    open_z = lambda u: .058-.016*smooth(.0, .30, u)+.050*smooth(.52, .66, u)            # u: 0 tallone -> 1 punta; il collo del piede resta scoperto
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > open_z((y1-v.co.y)/L)], context='VERTS')
    for l in boundary_loops(bm):
        for _ in range(12):
            if sum(v.co.y for v in l)/len(l) > 9: break
            Q = [v.co.copy() for v in l]
            for i, v in enumerate(l): v.co = Q[i]*.4+(Q[i-1]+Q[(i+1) % len(l)])*.3
    bm.normal_update()
    for v in bm.verts:
        s = 1 if v.co.x > 0 else -1; v.co += v.normal*.0045; u = (y1-v.co.y)/L; cx = s*(abs(J['foot_l'].x)+.012*u)
        k = smooth(.70, 1.03, u); v.co.x = cx+(v.co.x-cx)*(1-.62*k); v.co.y -= .030*k*k; v.co.z = max(v.co.z, -.0)*(1-.10*k)+.040*max(0, u-.86)/.2*k+.006; v.co.y += .016*max(0, u-.92)/.1*k
        if v.co.z < .014: v.co.z = .0065+.016*max(0, u-.88)/.15*k
    for _ in range(2): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v.co.z > .012 and not v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data); bm.free(); rim(o, .003, .006); decimate(o, 1500); box_uv(o); shade(o); limit_weights(o); o.data.materials.clear(); o.data.materials.append(mat('jutti_leather', (1, 1, 1), .42)); col = np.tile(srgb(*color), (len(o.data.vertices), 1)); X = co(o.data)
    col[X[:, 2] < .010] = srgb(94, 66, 40); set_vcol(o, col)
    # suola
    outs = [o]
    for s in (1, -1):
        q = X[X[:, 0]*s > 0]; rows = []; ys = np.linspace(q[:, 1].max()+.002, q[:, 1].min()-.001, 16); prof = []
        for y in ys:
            w = q[np.abs(q[:, 1]-y) < .014]; w = w[w[:, 2] < .035] if (w[:, 2] < .035).any() else w; prof.append((w[:, 0].min(), w[:, 0].max(), y, max(0, w[:, 2].min()-.0065)))
        ring = [(a-.0015, y, z) for a, b, y, z in prof]+[(b+.0015, y, z) for a, b, y, z in prof[::-1]]
        rows = [[Vector((x, y, z+h)) for x, y, z in ring] for h in (.0, .0085)]; e = grid('suola', rows, closed_u=True); bm = bmesh.new(); bm.from_mesh(e.data); n = len(ring); bm.verts.ensure_lookup_table(); bm.faces.new([bm.verts[i] for i in range(n)]); bm.faces.new([bm.verts[n+i] for i in range(n)][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(e.data); bm.free()
        e.data.materials.append(mat('jutti_leather', (1, 1, 1), .42)); set_vcol(e, srgb(104, 74, 46)); copy_weights(e, o); outs.append(e)
    return outs
def make_vest(k, J, color, nehru=False):
    """gilet: dalla superficie della kurta simulata, aperto davanti"""
    o = k.copy(); o.data = k.data.copy(); o.name = 'vest'; bpy.context.scene.collection.objects.link(o); arm = sum(vgroup_w(o, n+s) for n in ('upperarm', 'lowerarm', 'hand') for s in ('_l', '_r')); X = co(o.data); zb = J['pelvis'].z-.02; nk = J['neck_01'].z
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); N = normals(o.data); sh = abs(J['upperarm_l'].x)
    def bad(v):
        x, y, z = v.co; vd = (.012+.075*smooth(J['spine_03'].z+.02, nk-.01, z) if not nehru else .0035) if y < J['spine_03'].y-.02 else 0
        return arm[v.index] > .55 or abs(x) > sh+.012 or z < zb+(.02 if y > 0 else 0) or abs(x) < vd or z > nk+.012
    d = [v for v in bm.verts if bad(v)]; bmesh.ops.delete(bm, geom=d, context='VERTS'); bm.normal_update()
    lone = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=lone, context='VERTS'); bm.to_mesh(o.data); bm.free()
    relax(o, np.ones(len(o.data.vertices)), 6); me = o.data   # bordo: levigato lungo il contorno
    bm = bmesh.new(); bm.from_mesh(me)
    for L in boundary_loops(bm):
        for _ in range(8):
            P = [v.co.copy() for v in L]; n = len(L)
            for i, v in enumerate(L): v.co = P[i]*.5+(P[i-1]+P[(i+1) % n])*.25
    bm.normal_update()
    for v in bm.verts: v.co += v.normal*(.011 if not nehru else .0075)
    bm.to_mesh(me); bm.free(); decimate(o, 2600); rim(o, .006, .012); box_uv(o); shade(o); limit_weights(o); me = o.data; me.materials.clear(); me.materials.append(mat('tex_cotton_jersey__vest', (1, 1, 1), .9, double=True)); set_vcol(o, srgb(*color)); return o
def outside(o, bv, gap):
    """spinge i vertici ad almeno gap fuori dalla superficie"""
    for v in o.data.vertices:
        q, n, _, d = bv.find_nearest(v.co, .06)
        if q is not None and (v.co-q).dot(n) < gap: v.co += n*(gap-(v.co-q).dot(n))
def half_arm(o):
    G = {}
    for v in o.data.vertices:
        w = {o.vertex_groups[e.group].name: e.weight for e in v.groups}
        for t in ('_l', '_r'):
            if w.get('upperarm'+t): w['clavicle'+t] = w.get('clavicle'+t, 0)+w['upperarm'+t]*.45; w['upperarm'+t] *= .55
        [g.remove([v.index]) for g in o.vertex_groups]; put_weights(o, G, v.index, w)
def make_chunni(bo, k, f, J, color):
    """velo: telo rettangolare lasciato cadere su testa e spalle"""
    nx, ny = 64, 34; W, D = 1.36, .80; yc = f['nz'][1]+.105; zt = f['top']+.020; rows = []
    for i in range(ny+1):
        row = []
        for j in range(nx+1):
            x = (j/nx-.5)*W; y = yc-.040+(i/ny)*D; ax = abs(x); h = .078; zz = zt-(0 if ax < h*.6 else (ax-h*.6)*.95); xx = x if ax < h*.6 else math.copysign(h*.6+(ax-h*.6)*.34, x); b = max(0, y-yc-.09); row.append(Vector((xx*(1+.4*smooth(0, .3, b)), y-b*.72, zz-b*.80-(.012 if i == 0 else 0))))
        rows.append(row)
    o = grid('chunni', rows, uv=lambda r, c: (c/nx*W, r/ny*D)); me = o.data
    if np.mean(normals(me)[:, 2]) < 0: me.flip_normals()
    g = o.vertex_groups.new(name='pin'); g.add([v.index for v in me.vertices if abs(v.co.x) < .05 and v.co.y < yc+.075 and v.co.z > zt-.02], 1, 'REPLACE')
    simulate(o, [bo, k], 75, shrink=0, pin='pin', mass=.12, bend=.12, stiff=10); relax(o, np.full(len(o.data.vertices), .35), 3); outside(o, bvh_of(bo, k), .012); copy_weights(o, bo, 6, {a+t: 'upperarm'+t for a in ('lowerarm', 'hand') for t in ('_l', '_r')}); half_arm(o)
    # tra testa e spalle: transizione morbida
    decimate(o, 4200); outside(o, bvh_of(bo, k), .010); shade(o); rim(o, .0015, .006); limit_weights(o); o.data.materials.append(mat('tex_cotton_jersey__chunni', (1, 1, 1), .85, double=True)); set_vcol(o, srgb(*color)); return o
def hair_cap(bo, f, col, tone=(200, 150, 112)):
    """capelli tirati indietro con riga in mezzo; parte appena sopra l'attaccatura dipinta sulla pelle"""
    yc = head_yc(bo); o = bo.copy(); o.data = bo.data.copy(); o.name = 'cap'; bpy.context.scene.collection.objects.link(o); w = vgroup_w(bo, 'head'); e = vgroup_w(bo, 'ears'); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1; apply_mods(o)
    w = vgroup_w(o, 'head'); e = vgroup_w(o, 'ears'); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if w[v.index] < .4 or e[v.index] > .3 or v.co.z < hairline(v.co, f, yc)+.001 or v.co.z < f['lobe']-.04], context='VERTS'); bm.normal_update()
    skin = bvh_of(bo)
    for v in bm.verts:
        if v.is_boundary and v.co.y < yc: v.co.z += max(-.005, hairline(v.co, f, yc)+.001-v.co.z); v.co = skin.find_nearest(v.co)[0]
    bm.normal_update()
    for v in bm.verts: h = v.co.z-hairline(v.co, f, yc); v.co += v.normal*(0.0012+.0085*smooth(0, .030, h))*(1-.45*math.exp(-(v.co.x/.005)**2)*(v.co.y < yc+.03))
    bm.to_mesh(o.data); bm.free(); shade(o); uv = o.data.uv_layers[0].data
    for i, lp in enumerate(o.data.loops): q = o.data.vertices[lp.vertex_index].co; uv[i].uv = (math.atan2(q.z-f['ear_z'], abs(q.x)+.004)*.62, q.y*4)
    X = co(o.data); K = np.tile(srgb(*col), (len(X), 1))*1.25; g = (np.abs(X[:, 0]) < .0012) & (X[:, 1] < yc+.01); K[g] = K[g]*.55+np.array(srgb(*tone))*.45; o.data.materials.clear(); o.data.materials.append(solid_mat()); set_vcol(o, K); bind_all(o, 'head'); return o

# ------------------------------------------------------------------ animazioni
def rotm(x=0, y=0, z=0):
    """gradi, assi globali: x beccheggio (+ = in avanti), y rollio, z imbardata"""
    return Matrix.Rotation(math.radians(z), 3, 'Z') @ Matrix.Rotation(math.radians(x), 3, 'X') @ Matrix.Rotation(math.radians(y), 3, 'Y')
def frame3(d, h):
    d = d.normalized(); h = (h-d*h.dot(d)).normalized(); return Matrix((d, h, d.cross(h))).transposed()
class Poser:
    def __init__(self, rig):
        self.b = rig.data.bones; self.rig = rig; self.rest = {b.name: b.matrix_local.copy() for b in self.b}; self.j = {b.name: b.head_local.copy() for b in self.b}
        self.order = [b.name for b in self.b]; self.par = {b.name: b.parent.name if b.parent else None for b in self.b}; self.last = {}
        self.heel = {s: Vector((self.j['foot_'+s].x, self.j['foot_'+s].y+.045, 0)) for s in 'lr'}
    def start(self): self.D = {}; self.pos = {}; self.off = Vector()
    def head(self, n):
        """posizione giunto dato il padre gia' posato"""
        p = self.par[n]; 
        if p is None: return self.j[n].copy()
        return self.pos[p]+self.D[p] @ (self.j[n]-self.j[p])
    def set(self, n, D=None, pos=None): self.D[n] = D if D is not None else self.D[self.par[n]]; self.pos[n] = pos if pos is not None else self.head(n)
    def limb(self, a, b, c, T, pole):
        """IK a due ossa; T = posizione del terzo giunto"""
        self.set(a, Matrix.Identity(3)); A = self.pos[a]; l1 = (self.j[b]-self.j[a]).length; l2 = (self.j[c]-self.j[b]).length; v = T-A; d = min(v.length, (l1+l2)*.9985); u = v.normalized()
        self.miss = v.length-d; x = (l1*l1-l2*l2+d*d)/(2*d); y = math.sqrt(max(0, l1*l1-x*x)); q = (pole-u*pole.dot(u)).normalized(); E = A+u*x+q*y; T = A+u*d
        d1, d2 = E-A, T-E; r1, r2 = self.j[b]-self.j[a], self.j[c]-self.j[b]; arm = a[:5] == 'upper'; h0 = r1.cross(r2) if arm else r1.cross(Vector((0, 1, 0))); h = u.cross(-q)
        self.D[a] = frame3(d1, h) @ frame3(r1, h0).transposed(); self.set(b, frame3(d2, h) @ frame3(r2, h0).transposed())
    def fk_arm(self, s, sw, ab, flex, inn=0):
        """braccio pendente: sw oscillazione avanti, ab apertura, flex gomito (gradi)"""
        k = 1 if s == 'l' else -1; d = lambda a, o: Vector((k*math.sin(math.radians(o)), -math.sin(math.radians(a)), -math.cos(math.radians(a)))).normalized(); A = 'upperarm_'+s; self.set(A, Matrix.Identity(3))
        l1 = (self.j['lowerarm_'+s]-self.j[A]).length; l2 = (self.j['hand_'+s]-self.j['lowerarm_'+s]).length; T = self.pos[A]+d(sw, ab)*l1+d(sw+flex, ab-inn)*l2
        self.limb(A, 'lowerarm_'+s, 'hand_'+s, T, Vector((k*.25, 1, 0)))
    def hand(self, s, D=None, x=0, y=0, z=0, curl=22, thumb=8):
        h = 'hand_'+s; self.set(h, D if D is not None else self.D['lowerarm_'+s] @ rotm(x, y, z)); DH = self.D[h]
        for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            q = [self.j[f'{f}_0{i}_{s}'] for i in (1, 2, 3)]; ax = (q[1]-q[0]).cross(self.b[f'{f}_03_{s}'].tail_local-q[2]).normalized(); acc = 0
            for i in (1, 2, 3): acc += (curl*(1.15 if f == 'pinky' else 1) if f != 'thumb' else thumb)*(1 if i < 3 else .7); self.set(f'{f}_0{i}_{s}', DH @ Matrix.Rotation(math.radians(acc), 3, ax))
    def foot(self, s, y, z=0, pitch=0, yaw=0, x=.105, toe=None, pole=None):
        """y = posizione a terra della caviglia; pitch + = tallone su (perno sull'avampiede), - = punta su (perno sul tallone)"""
        k = 1 if s == 'l' else -1; F = 'foot_'+s; B = 'ball_'+s; Y = rotm(z=yaw*k); ank = self.j[F]; pv = Vector((ank.x, self.j[B].y, self.j[B].z*.6)) if pitch > 0 else self.heel[s]
        D = Y @ rotm(x=pitch); T = Vector((k*x, y, z))+Y @ (pv-Vector((ank.x, ank.y, 0)))+D @ (ank-pv)
        self.limb('thigh_'+s, 'calf_'+s, F, T, pole or (Y @ Vector((k*.06, -1, 0)))); self.set(F, D); self.set(B, Y @ rotm(x=min(0, 0) if toe is None else toe) if pitch > 0 else D)
    def frame_hand(self, s, fd, pn):
        """orientamento mano da direzione dita e normale del palmo"""
        fd, pn = Vector(fd), Vector(pn); side = fd.cross(pn) if s == 'l' else pn.cross(fd); return frame3(fd, side) @ frame3(self.j['middle_01_'+s]-self.j['hand_'+s], palm_side(self, s)).transposed()
    def reach_to(self, s, T, fd, pn, w, curl, thumb, tip=False, pole=None):
        """porta la mano (o la punta di indice/pollice) su T fondendo con la posa FK corrente"""
        if w <= 0: return
        H, h = self.pos['hand_'+s].copy(), 'hand_'+s; D0 = self.D[h].to_quaternion(); k = 1 if s == 'l' else -1; D = self.frame_hand(s, fd, pn); T = Vector(T)
        if tip:
            self.hand(s, D, curl=curl, thumb=thumb); q = [self.pos[n+s]+self.D[n+s] @ (self.b[n+s].tail_local-self.j[n+s]) for n in ('index_03_', 'thumb_03_')]; T = T-((q[0]+q[1])*.5-self.pos[h])
        mid = Vector((k*.07, -.07, 0))*math.sin(math.pi*w); self.limb('upperarm_'+s, 'lowerarm_'+s, h, H.lerp(T, w)+mid, Vector((k*.25, 1, 0)).lerp(Vector(pole or (k*.75, .5, -.75)), w)); self.hand(s, D0.slerp(D.to_quaternion(), w).to_matrix(), curl=21+(curl-21)*w, thumb=9+(thumb-9)*w)
    def trunk(self, off, pel, sp, head, neck=None):
        """pel: rotazione bacino; sp: rotazione aggiunta totale del busto; head: orientamento assoluto della testa"""
        self.set('Root', Matrix.Identity(3), self.j['Root']); self.set('pelvis', rotm(*pel), self.j['pelvis']+Vector(off))
        for i, n in enumerate(('spine_01', 'spine_02', 'spine_03')): k = (.3, .65, 1)[i]; self.set(n, rotm(*[a+b*k for a, b in zip(pel, sp)]))
        t = [a+b for a, b in zip(pel, sp)]; self.set('neck_01', rotm(*[a*.55+b*.45 for a, b in zip(t, head)])); self.set('head', rotm(*head))
        for s in 'lr': self.set('clavicle_'+s)
    def shoulder(self, s, up=0, fwd=0): k = 1 if s == 'l' else -1; self.D['clavicle_'+s] = self.D['spine_03'] @ rotm(y=-up*k, z=-fwd*k)
    def key(self, fr):
        for n in self.order:
            if n not in self.D: self.set(n)
            pb = self.rig.pose.bones[n]; P = Matrix.Translation(self.pos[n]) @ (self.D[n] @ self.rest[n].to_3x3()).to_4x4(); p = self.par[n]
            base = self.rest[n] if p is None else (Matrix.Translation(self.pos[p]) @ (self.D[p] @ self.rest[p].to_3x3()).to_4x4()) @ self.rest[p].inverted() @ self.rest[n]
            L = base.inverted() @ P; q = L.to_quaternion()
            if n in self.last and self.last[n].dot(q) < 0: q.negate()
            self.last[n] = q; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=fr)
            if n == 'pelvis': pb.location = L.to_translation(); pb.keyframe_insert('location', frame=fr)
def curve(keys, t, per=1.):
    """Hermite periodica non uniforme: keys = [(t, v...)]"""
    n = len(keys); t %= per
    i = max([k for k in range(n) if keys[k][0] <= t], default=n-1); g = lambda k: (keys[k % n][0]+per*(k//n), np.array(keys[k % n][1:], float))
    if keys[0][0] > t: i -= n if i == n-1 else 0
    (a, A), (b, B), (z, Z), (c, C) = g(i), g(i+1), g(i-1), g(i+2); ma = (B-Z)/(b-z); mb = (C-A)/(c-a); u = (t-a)/(b-a); h = b-a
    return A*(2*u**3-3*u*u+1)+ma*h*(u**3-2*u*u+u)+B*(3*u*u-2*u**3)+mb*h*(u**3-u*u)
S1 = lambda t, ph=0: math.sin(2*math.pi*(t+ph))
def gait(P, t, v, T, st, y0, swing, pitch):
    """piede: in appoggio e' solidale col terreno (nessuno scivolamento), in volo segue la tabella"""
    out = {}
    for s, ph in (('l', 0), ('r', .5)):
        u = (t+ph) % 1; th = float(curve(pitch, u)[0])
        if u <= st: out[s] = (y0+v*T*u, 0, th)
        else: y, z = curve([(0, y0, 0), (st*.5, y0+v*T*st*.5, 0), (st, y0+v*T*st, 0)]+swing, u); out[s] = (float(y), max(0, float(z)), th)
    return out
def a_idle(P, t):
    b = S1(t*2); w = S1(t); P.trunk((.016*w, .004, -.012-.003*abs(w)), (0, 1.6*w, 1.5*w), (1.2+.9*b, -1.8*w, -1.0*w), (1.5+.8*S1(t, .2), .6*w, 5*S1(t, .15)))
    for s, k in (('l', 1), ('r', -1)): P.shoulder(s, up=.9*b); P.foot(s, .012-.03*(k < 0), yaw=9, x=.112); P.fk_arm(s, 3+1.2*b+1.5*w*k, 12.5, 15+1.5*b, 7); P.hand(s, curl=20+2*b, thumb=8)
GAIT = {  # velocita' m/s, periodo s, frazione d'appoggio, y del contatto, tabella di volo (fase, y, z), beccheggio piede (fase, gradi)
 'walk': (1.4, 1.0, .60, -.345, [(.70, .41, .050), (.80, .05, .070), (.92, -.33, .040)], [(0, -18), (.07, -2), (.14, 0), (.34, 1), (.48, 19), (.60, 47), (.66, 55), (.77, 24), (.87, -7), (.95, -19)]),
 'jog': (2.8, 22/30, .38, -.29, [(.48, .54, .15), (.60, .32, .25), (.73, -.10, .22), (.85, -.40, .115), (.94, -.37, .030)], [(0, -10), (.055, -1), (.16, 2), (.27, 21), (.38, 54), (.47, 74), (.60, 64), (.74, 28), (.86, 0), (.95, -12)]),
 'run': (4.6, 20/30, .28, -.31, [(.38, .64, .20), (.50, .40, .36), (.64, -.12, .30), (.78, -.50, .20), (.91, -.47, .055)], [(0, -5), (.045, 0), (.12, 3), (.20, 27), (.28, 60), (.38, 86), (.52, 84), (.66, 46), (.80, 8), (.92, -8)])}
def legs(P, t, name, yaw, x):
    v, T, st, y0, sw, pt = GAIT[name]; f = gait(P, t, v, T, st, y0, sw, pt)
    for s, ph in (('l', 0), ('r', .5)): y, z, th = f[s]; P.foot(s, y, z, th, yaw=yaw, x=x); P.slip = max(P.slip, P.miss if (t+ph) % 1 <= st else 0)
def a_idle(P, t, arms=True):
    b = S1(t*2, -.12); w = math.tanh(1.9*S1(t))/.956; lk = float(curve([(0, 0), (.14, 1), (.30, 11), (.42, 11), (.56, 0), (.68, -8), (.84, -7), (.94, -1)], t)[0]); dn = float(curve([(0, 0), (.30, 1), (.5, -2), (.75, 3)], t)[0])
    P.trunk((.024*w, .004, -.014-.004*abs(w)), (0, -2.0*w, 2.*w), (1.0+1.0*b, 2.7*w, -1.5*w), (1.5+dn+.6*b, .8*w, lk))
    for s, k in (('l', 1), ('r', -1)):
        P.shoulder(s, up=1.1*b); P.foot(s, .012-.045*(k < 0), yaw=10+2*(k < 0), x=.115)
        if arms: P.fk_arm(s, 3+1.0*b+1.6*w*k, 11.5, 15+1.5*b+2*S1(t, .3), 6); P.hand(s, x=2*S1(t, .4), curl=21+3*b, thumb=9)
def a_walk(P, t):
    c = math.cos(2*math.pi*t); bob = -math.cos(4*math.pi*(t-.045)); P.trunk((.022*S1(t, -.02), -.006+.006*math.cos(4*math.pi*t), -.034+.017*bob), (1.5, -3.4*S1(t, -.02), -6*c), (1.5-1.0*bob, 4.6*S1(t, -.04), 12.5*math.cos(2*math.pi*(t-.03))), (1.5+.9*math.cos(4*math.pi*(t-.12)), .8*S1(t), 1.6*c)); legs(P, t, 'walk', 8, .094)
    for s, k in (('l', 1), ('r', -1)):
        amp = 20 if k > 0 else 18; q = -k*math.cos(2*math.pi*(t-.035)); q2 = -k*math.cos(2*math.pi*(t-.105)); P.shoulder(s, up=1.2*math.cos(4*math.pi*(t-.1)), fwd=2.5*q); P.fk_arm(s, 1+amp*q, 13, 19+9*q2+4*max(0, q2), 7); P.hand(s, x=5*-k*math.cos(2*math.pi*(t-.16)), curl=25+4*q2, thumb=10)
def a_jog(P, t):
    c = math.cos(2*math.pi*(t-.04)); bob = -math.cos(4*math.pi*(t-.19)); P.trunk((.014*S1(t, -.02), -.012, -.060+.027*bob), (5, -3.2*S1(t, -.02), -7*c), (3.5, 4*S1(t, -.04), 16*c), (4-1.2*math.cos(4*math.pi*(t-.25)), 0, 1.8*c)); legs(P, t, 'jog', 5, .082)
    for s, k in (('l', 1), ('r', -1)): q = -k*math.cos(2*math.pi*(t-.06)); q2 = -k*math.cos(2*math.pi*(t-.11)); P.shoulder(s, up=2+1.2*bob, fwd=3*q); P.fk_arm(s, -3+27*q, 14, 72+10*q2, 20); P.hand(s, x=4*q2, curl=44, thumb=20)
def a_run(P, t):
    c = math.cos(2*math.pi*(t-.05)); bob = -math.cos(4*math.pi*(t-.14)); P.trunk((.009*S1(t, -.02), -.022, -.064+.036*bob), (9, -3.5*S1(t, -.02), -10*c), (6, 4.2*S1(t, -.04), 23*c), (6-1.5*math.cos(4*math.pi*(t-.2)), 0, 2*c)); legs(P, t, 'run', 3, .072)
    for s, k in (('l', 1), ('r', -1)): q = -k*math.cos(2*math.pi*(t-.07)); q2 = -k*math.cos(2*math.pi*(t-.11)); P.shoulder(s, up=3+1.5*bob, fwd=5*q); P.fk_arm(s, -6+41*q, 15, 88+15*q2, 24); P.hand(s, x=4*q2, curl=54, thumb=26)
def ease(t, a, b): return smooth(a, b, t)
def a_idle_b(P, t):
    """si liscia i baffi, poi sistema la kurta; inizia e finisce nella posa di idle"""
    a_idle(P, 0); u = ease(t, .04, .20)*(1-ease(t, .50, .62)); g = ease(t, .56, .68)*(1-ease(t, .86, .97)); S = math.sin(math.pi*min(1, max(0, (t-.0)/1))); hd = (2.+6*u+10*g, 0, -5*u+2*math.sin(t*9)*u); o = Vector((0, 0, -.004*S))
    P.trunk(Vector((0, .004, -.014))+o, (0, 0, 0), (1+2.2*g+math.sin(t*2*math.pi*2)*.8*S-1.5*u, 0, 4*u), (hd[0], 0, hd[2]))
    for s, k in (('l', 1), ('r', -1)): P.shoulder(s, up=2*u*(k < 0)); P.foot(s, .012-.045*(k < 0), yaw=10+2*(k < 0), x=.115); P.fk_arm(s, 3, 11.5, 15, 6); P.hand(s, curl=21, thumb=9)
    tw = max(0, min(1, (t-.24)/.24)); m = P.j['head']; lip = P.pos['head']+P.D['head'] @ (Vector((-.012-.034*abs(math.sin(tw*2*math.pi)), P.lip[1]-.012, P.lip[2]+.010+.006*abs(math.sin(tw*2*math.pi)))) - m); P.reach_to('r', lip, (.50, .62, .62), (.42, .55, -.55), u, 34, 26, tip=True)
    for s, k in (('l', 1), ('r', -1)): P.reach_to(s, Vector((k*.085, -.215, 1.02-.05*ease(t, .70, .80))), (-k*.25, -.05, -1), (-k*.25, .9, .1), g, 48, 22)
def a_jump(P, t):
    """0-.12 s carica, .12-.2 spinta, volo, .60 atterraggio. La quota la mette il gioco: qui il bacino resta fermo e le gambe si raccolgono"""
    k = lambda *a: float(curve([(0, a[0][1])]+list(a[1:])+[(1.5, a[0][1])], min(t, .999), 2.)[0]); cr = k((0, 0), (.14, -.20), (.25, .012), (.50, 0), (.73, -.02), (.82, -.19), (.92, -.06), (1., 0)); air = ease(t, .22, .40)*(1-ease(t, .56, .74)); ln = k((0, 0), (.14, 26), (.25, -2), (.48, 6), (.74, 6), (.82, 22), (.92, 6), (1., 0)); P.trunk((0, .004+.10*min(0, cr)*-1*.6, -.014+cr), (ln*.6, 0, 0), (1+ln*.7, 0, 0), (1.5+ln*.25, 0, 0)); arm = k((0, 0), (.13, -38), (.27, 62), (.5, 40), (.74, 22), (.84, 4), (1., 0))
    for s, q in (('l', 1), ('r', -1)): P.foot(s, .012-.045*(q < 0)+air*(.05 if q > 0 else -.09), air*(.24 if q > 0 else .17), 34*ease(t, .19, .27)*(1-ease(t, .60, .74)), yaw=10+2*(q < 0), x=.115); P.shoulder(s, up=max(0, arm)*.08); P.fk_arm(s, 3+arm, 11.5+abs(arm)*.22, 15+abs(arm)*.55, 6); P.hand(s, curl=21+air*8, thumb=9)
def turn(P, t, d):
    """d=+1 sinistra. Il gioco ruota la radice di 90*smoothstep(t/T); i piedi piantati restano fermi nel mondo"""
    th = 90*d*smooth(0, 1, t); S = math.sin(math.pi*t); P.trunk((.02*d*math.sin(2*math.pi*t), .004, -.014-.030*S), (2*S, 0, -7*d*S), (1+2*S, 0, 9*d*S), (1.5+3*S, 0, 16*d*S)); lead = 'l' if d > 0 else 'r'
    for s, k in (('l', 1), ('r', -1)):
        a, b = (.02, .56) if s == lead else (.44, .98); u = ease(t, a, b); yy = .012-.045*(k < 0); yw = 90*d*u-th; w = Matrix.Rotation(math.radians(yw), 3, 'Z') @ Vector((k*.115, yy, 0)); zz = math.sin(math.pi*min(1, max(0, (t-a)/(b-a)))); P.foot(s, w.y, .060*zz, 16*zz, yaw=(10+2*(k < 0))+yw*k, x=w.x*k); P.shoulder(s); P.fk_arm(s, 3-9*S*d*k, 11.5+3*S, 15+8*S, 6); P.hand(s, curl=21, thumb=9)
def a_phone(P, t):
    b = S1(t); sc = max(0, S1(t*2, .1))**2; P.trunk((.014, .004, -.016), (0, -1.4, 1), (4+.8*b, 1.8, -1), (21+.8*b, 0, -6+1.2*b))
    for s, k in (('l', 1), ('r', -1)): P.shoulder(s, up=.9*b); P.foot(s, .012-.045*(k < 0), yaw=10+2*(k < 0), x=.115); P.fk_arm(s, 3+b, 11.5, 15, 6); P.hand(s, curl=22, thumb=9)
    P.reach_to('r', P.pos['spine_03']+Vector((-.085, -.315, .015+.002*b)), (.34, -.52, .62), (.22, .62, .62), 1, 26, 12+26*sc)
def a_mount(P, t):
    """salita su predellino: sinistro sul gradino (0.40 m), mani alla maniglia, spinta e secondo piede"""
    up = ease(t, .30, .82); g = ease(t, .05, .28)*(1-ease(t, .80, 1)); ln = math.sin(math.pi*min(1, t/.9)); lf = ease(t, .04, .34); rf = ease(t, .48, .90); P.trunk((.03*math.sin(math.pi*t), .004-.26*up-.06*ln, -.014+.40*up-.03*ln*(1-up)), (13*ln, 3*ln, 0), (12*ln, 0, 0), (4+6*ln, 0, 0))
    for s, k, u in (('l', 1, lf), ('r', -1, rf)):
        a = math.sin(math.pi*u); P.foot(s, .012-.045*(k < 0)-.27*u, .40*u+.11*a, 26*a, yaw=10, x=.115); P.shoulder(s, up=4*g); P.fk_arm(s, 3, 11.5, 15, 6); P.hand(s, curl=21, thumb=9); P.reach_to(s, Vector((k*.26, -.50, 1.36+.10*up)), (k*.05, -.75, .55), (0, -.55, -.75), g, 58, 28)
def seat(P, hz, y, lean): return (0, y, hz-P.j['thigh_l'].z), (-9+lean, 0, 0)
def a_sit(P, t):
    b = S1(t*2); w = S1(t); o, r = seat(P, .555, 0, 0); P.trunk(o, r, (19+.9*b, .8*w, 1.5*w), (6+1.5*S1(t, .3), 1*w, 9*S1(t, .1)))
    for s, k in (('l', 1), ('r', -1)):
        P.shoulder(s, up=.8*b); P.foot(s, -.47+.03*(k < 0), yaw=13, x=.150); kn = P.pos['calf_'+s]; th = P.pos['thigh_'+s]; T = th.lerp(kn, .66)+Vector((k*.012, .0, .150)); P.limb('upperarm_'+s, 'lowerarm_'+s, 'hand_'+s, T, Vector((k*.9, .7, -.25)))
        d = (kn-th).normalized(); r0 = (P.j['middle_01_'+s]-P.j['hand_'+s]); D = frame3((d*.9+Vector((-k*.10, 0, -.20))), Vector((k*1., .0, .1))) @ frame3(r0, palm_side(P, s)).transposed(); P.hand(s, D, curl=12, thumb=4)
def palm_side(P, s):
    """asse trasversale della mano (indice -> mignolo, verso l'esterno)"""
    return P.j['pinky_01_'+s]-P.j['index_01_'+s]
def a_drive(P, t):
    j = .5*S1(t*6)+.4*S1(t*9, .3); w = S1(t); o, r = seat(P, .555, 0, 2); o = (o[0], o[1], o[2]+.0035*j); P.trunk(o, r, (12+.5*j, 1*w, 2*w), (3+.6*j, .5*w, 5*S1(t, .1)))
    a = math.radians(9*w); C = Vector((0, -.50, .90)); U = Vector((1, 0, 0)); W = Vector((0, -math.sin(math.radians(35)), math.cos(math.radians(35))))
    for s, k in (('l', 1), ('r', -1)):
        P.foot(s, -.52, .015, -12, yaw=8, x=.165); g = a+(math.radians(12) if k > 0 else math.pi-math.radians(12)); rim = C+(U*math.cos(g)+W*math.sin(g))*.205; n = U.cross(W)
        tan = (-U*math.sin(g)+W*math.cos(g))*k; fd = (Vector((-k*.25, -.92, .05))).normalized(); D = frame3(fd, -tan*1.) @ frame3(P.j['middle_01_'+s]-P.j['hand_'+s], palm_side(P, s)).transposed(); T = rim-D @ (P.j['middle_01_'+s]-P.j['hand_'+s])*.95+Vector((0, .0, .028))
        P.limb('upperarm_'+s, 'lowerarm_'+s, 'hand_'+s, T, Vector((k*.8, .5, -.7))); P.hand(s, D, curl=54, thumb=22)
def a_work(P, t):
    """taglio col daati: la sinistra afferra le spighe, la destra falcia verso sinistra; poi posa di lato"""
    hx, hy, hz = curve([(0, .34, -.42, .40), (.14, .30, -.60, .34), (.30, -.06, -.62, .30), (.42, -.04, -.46, .36), (.58, .20, -.36, .50), (.80, .40, -.36, .48)], t); lx, ly, lz = curve([(0, .10, -.62, .46), (.12, .06, -.66, .42), (.34, .08, -.62, .42), (.50, .22, -.48, .56), (.66, .36, -.36, .44), (.84, .22, -.52, .52)], t)
    tw = float(curve([(0, -10), (.30, 9), (.62, 12), (.84, -4)], t)[0]); b = float(curve([(0, 0), (.30, 5), (.55, -5), (.80, -2)], t)[0]); P.trunk((.0-.02*S1(t), .20, -.20-.004*b), (44+b, 0, tw*.3), (30+b, 0, tw), (48, 0, tw*.5+4))
    P.foot('l', -.17, 0, 0, yaw=12, x=.17); P.foot('r', .15, 0, 9, yaw=14, x=.16)
    for s, k, H, cu in (('r', -1, (-hx, hy, hz), 58), ('l', 1, (lx, ly, lz), float(curve([(0, 12), (.13, 50), (.52, 50), (.68, 12)], t)[0]))):
        P.shoulder(s, fwd=6); P.limb('upperarm_'+s, 'lowerarm_'+s, 'hand_'+s, Vector(H), Vector((k*.9, .55, .1))); P.hand(s, x=8, curl=cu, thumb=20)
def a_talk(P, t):
    b = S1(t*2); w = S1(t); P.trunk((.012*w, .004, -.012), (0, 1.2*w, 2*w), (1.5+.8*b, -1.2*w, 3*S1(t, .1)), (2+3.2*S1(t*3)*.6, 2.4*S1(t, .3), 6*S1(t, .2)))
    r = curve([(0, .20, -.30, 1.10), (.10, .25, -.38, 1.24), (.22, .16, -.40, 1.17), (.34, .30, -.40, 1.27), (.48, .20, -.38, 1.15), (.60, .26, -.33, 1.20), (.78, .16, -.28, 1.08)], t); l = curve([(0, .22, -.24, 1.02), (.2, .24, -.30, 1.07), (.34, .32, -.36, 1.19), (.50, .24, -.32, 1.08), (.75, .20, -.24, 1.01)], t); op = float(curve([(0, 26), (.12, 8), (.24, 20), (.34, 5), (.5, 16), (.8, 28)], t)[0])
    for s, k, H in (('r', -1, r), ('l', 1, l)):
        P.shoulder(s, up=.8*b); P.foot(s, .012-.03*(k < 0), yaw=9, x=.112); P.limb('upperarm_'+s, 'lowerarm_'+s, 'hand_'+s, Vector((k*H[0], H[1], H[2])), Vector((k*.55, .7, -.6))); fd = Vector((k*.05-.0, -.80, .42)); D = frame3(fd, Vector((k*.80, .1, -.35))) @ frame3(P.j['middle_01_'+s]-P.j['hand_'+s], palm_side(P, s)).transposed()
        L = P.D['lowerarm_'+s].to_quaternion(); P.hand(s, L.slerp(D.to_quaternion(), .6).to_matrix(), curl=op, thumb=4)
def a_carry(P, t):
    a_walk(P, t); q = P.trunk; c = math.cos(2*math.pi*t); bob = -math.cos(4*math.pi*(t-.045)); P.trunk((.020*S1(t, -.02), -.004, -.034+.013*bob), (0, -3*S1(t, -.02), -5*c), (0, 3*S1(t, -.02), 6*c), (-1, 0, 1*c)); legs(P, t, 'walk', 8, .090)
    for s, k in (('l', 1), ('r', -1)): q = -k*math.cos(2*math.pi*(t-.035)); P.shoulder(s, up=14*(k < 0)); P.fk_arm(s, 1+13*q, 13, 19+7*q, 7); P.hand(s, curl=24, thumb=10)
    P.reach_to('r', P.pos['head']+Vector((-.17, -.02, .29)), (.25, -.05, .95), (.95, 0, -.25), 1, 14, 4, pole=(-1, .1, -.35))
def a_sweep(P, t):
    """jhadu: busto piegato, la destra spazza ad arco, la sinistra dietro la schiena"""
    w = math.cos(2*math.pi*t); lift = max(0, S1(t, .5)); P.trunk((.03*w, .15, -.13-.008*S1(t*2)), (32, 0, 5*w), (30, 0, 9*w), (38, 0, 6*w)); P.foot('l', -.14, yaw=12, x=.15); P.foot('r', .08, 0, 5, yaw=14, x=.15)
    P.shoulder('l'); P.shoulder('r', fwd=8); P.fk_arm('r', 40, 15, 20); P.hand('r'); P.reach_to('r', Vector((-.10-.24*w, -.40-.05*S1(t), .55+.05*lift)), (.05-.3*w, -.5, -.8), (.9, -.2, .1), 1, 58, 26, pole=(-.9, .5, .1))
    P.fk_arm('l', 10, 15, 20); P.hand('l'); P.reach_to('l', P.pos['pelvis']+Vector((.13, .115, .10)), (-.95, .12, -.15), (.1, -1, .1), 1, 20, 8, pole=(1, .3, -.2))
def a_namaste(P, t):
    """Sat Sri Akal: mani giunte al petto, lieve inchino; inizia e finisce in idle"""
    u = ease(t, .04, .28)*(1-ease(t, .76, .98)); b = ease(t, .24, .42)*(1-ease(t, .58, .78)); P.trunk((0, .004, -.014), (3*b, 0, 0), (1+7*b, 0, 0), (1.5+15*b, 0, 0))
    for s, k in (('l', 1), ('r', -1)):
        P.shoulder(s, up=2*u, fwd=5*u); P.foot(s, .012-.045*(k < 0), yaw=10+2*(k < 0), x=.115); P.fk_arm(s, 3, 11.5, 15, 6); P.hand(s, curl=21, thumb=9); c = P.pos['spine_03']+P.D['spine_03'] @ Vector((k*.017, -.275, .035)); P.reach_to(s, c, (-k*.02, -.30, .95), (-k, 0, 0), u, 1, 0, pole=(k*.95, .15, -.45))
def a_hoe(P, t):
    """kahi: sollevata sopra la spalla, colpo a terra, trascinamento verso i piedi"""
    y, z, an = curve([(0, -.40, .74, 22), (.16, -.38, 1.00, 60), (.34, -.36, 1.26, 112), (.44, -.38, 1.25, 106), (.56, -.50, .72, 12), (.64, -.50, .64, 6), (.82, -.34, .68, 14)], t); b = float(curve([(0, 34), (.34, 8), (.44, 12), (.58, 42), (.82, 40)], t)[0]); P.trunk((0, .02+b*.0035, -.05-b*.0022), (b*.45, 0, 0), (b*.75, 0, -4), (b*.7+8, 0, 0)); P.foot('l', -.17, yaw=10, x=.13); P.foot('r', .16, 0, 7, yaw=16, x=.13); a = math.radians(an); h = Vector((.10, -math.cos(a), math.sin(a)-.25)).normalized()
    for s, k, o in (('l', 1, .30), ('r', -1, 0)): P.shoulder(s, fwd=6, up=4*(z > 1.1)); P.fk_arm(s, 30, 12, 20); P.hand(s); P.reach_to(s, Vector((-.10, y+.06, z))+h*o+Vector((k*.03, 0, 0)), (-k*.75, -.45, -.25), (-k*.2, -.3, -1), 1, 62, 30, pole=(k*.8, .4, -.6))
def a_bhangra(P, t):
    """4 battute a 100 bpm: braccia alte, spalle che rimbalzano, salto con ginocchio alto alternato"""
    b = t*4; f = b % 1; side = int(b) % 2; hop = math.sin(math.pi*f); hop = max(0, hop)**1.0; dip = math.cos(2*math.pi*f); sw = math.cos(2*math.pi*t*2); P.trunk((.045*S1(t*2, 0), -.01, -.075-.035*dip), (3, -5*S1(t*2), 6*S1(t*2)), (-3+3*dip, 7*S1(t*2), -5*S1(t*2)), (-4+4*dip, 6*S1(t*2), 8*S1(t)))
    for s, k in (('l', 1), ('r', -1)):
        on = (side == 0) == (s == 'l'); u = math.sin(math.pi*f)
        if on: P.foot(s, -.02, .045*max(0, math.sin(2*math.pi*(f-.5)))**2 if f > .5 else 0, 0, yaw=16, x=.10)
        else: P.foot(s, -.02-.20*u, .42*u, 18*u, yaw=16+10*u, x=.10+.05*u)
        P.shoulder(s, up=13+9*dip); tw = math.sin(2*math.pi*t*4+(0 if k > 0 else math.pi)); P.fk_arm(s, 120, 30, 10); P.hand(s); P.reach_to(s, P.pos['spine_03']+Vector((k*(.40+.03*dip), -.10-.05*k*sw, .56+.05*dip)), (k*(.15+.35*tw), -.15, .95), (k*.3*tw, -1, .1), 1, 14, 4, pole=(k*1, .15, -.35))
def a_gidha(P, t):
    """4 battiti di mani a 100 bpm, passo laterale e mezza rotazione alternata"""
    b = t*4; f = b % 1; cl = (.5+.5*math.cos(2*math.pi*f))**1.5; w = S1(t); yaw = 34*w; dip = math.cos(2*math.pi*f); Y = Matrix.Rotation(math.radians(yaw), 3, 'Z'); P.trunk((.05*w, 0, -.040-.018*dip), (2, -4*w, yaw), (2, 5*w, 6*w), (3+3*dip, 7*w, yaw*.8)); side = int(b) % 2
    for s, k in (('l', 1), ('r', -1)):
        u = math.sin(math.pi*f)*((side == 0) == (s == 'r')); v = Y @ Vector((k*.11, -.01, 0)); P.foot(s, v.y-.03*u, .075*u, 14*u, yaw=10+yaw*k, x=v.x*k); P.shoulder(s, up=3+3*dip, fwd=4); P.fk_arm(s, 40, 14, 50); P.hand(s)
        P.reach_to(s, P.pos['spine_03']+P.D['spine_03'] @ Vector((k*(.028+.20*(1-cl)), -.31, .17+.05*(1-cl))), (-k*.10, -.45, .88), (-k*1, -.05, 0), 1, 4, 2, pole=(k*.9, .2, -.6))
def a_dhol(P, t):
    """dhol a tracolla: destra col bastone pesante sui battiti, sinistra con quello sottile a sincope"""
    f = (t*2) % 1; dip = math.cos(2*math.pi*f); P.trunk((.015*S1(t), .0, -.035-.014*dip), (-3, 1.5*S1(t), 0), (-2+2*dip, -2*S1(t), 5*S1(t)), (4+4*dip, 3*S1(t), 4*S1(t)))
    hit = lambda T: max(max(0, 1-abs(((t-a+.5) % 1)-.5)/.075)**1.3 for a in T)
    for s, k, T in (('r', -1, (0, .5)), ('l', 1, (0, .25, .375, .5, .75, .875))): h = hit(T); P.foot(s, .02-.04*(k < 0), .028*max(0, S1(t, 0 if k > 0 else .5)), 0, yaw=12, x=.13); P.shoulder(s, up=2+2*dip); P.fk_arm(s, 20, 20, 60); P.hand(s); P.reach_to(s, P.pos['pelvis']+Vector((k*(.40-.05*h), -.24, .17+.06*(1-h))), (-k*(.15+.55*h), -.75, -.10+.45*(1-h)), (-k*.55, .1, -.85), 1, 60, 30, pole=(k*1, .5, -.3))
a_turn_l = lambda P, t: turn(P, t, 1)
a_turn_r = lambda P, t: turn(P, t, -1)
ANIMS = [('idle', a_idle, 180, 1), ('walk', a_walk, 30, 1), ('jog', a_jog, 22, 1), ('run', a_run, 20, 1), ('idle_b', a_idle_b, 150, 0), ('jump', a_jump, 24, 0), ('turn_l', a_turn_l, 15, 0), ('turn_r', a_turn_r, 15, 0), ('phone', a_phone, 90, 1), ('mount', a_mount, 30, 0),
    ('drive', a_drive, 90, 1), ('work', a_work, 90, 1), ('talk', a_talk, 120, 1), ('sit', a_sit, 120, 1),
    ('sweep', a_sweep, 48, 1), ('carry', a_carry, 30, 1), ('namaste', a_namaste, 75, 0), ('hoe', a_hoe, 66, 1), ('bhangra', a_bhangra, 72, 1), ('gidha', a_gidha, 72, 1), ('dhol', a_dhol, 36, 1)]   # nome, funzione, fotogrammi (30 fps), ciclica
def animate(rig, lip, only=None):
    P = Poser(rig); P.lip = lip; rig.animation_data_create()
    for name, fn, n, loop in ANIMS:
        if only and name not in only: continue
        act = bpy.data.actions.new(name); rig.animation_data.action = act; P.last = {}; P.slip = 0
        for fr in range(n+1): P.start(); fn(P, (fr % n)/n if loop else fr/n); P.key(fr)
        print(f'## anim {name}: {n/30:.3f} s, scivolamento appoggio {P.slip*1000:.2f} mm'); assert P.slip < .002, name
        tr = rig.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, act).name = name; rig.animation_data.action = None
    for pb in rig.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

# ------------------------------------------------------------------ assemblaggio ed export
def build(name, leg=None):
    c = P[name]; b, rig = make_body(name, c, leg); J = {x.name: x.head_local.copy() for x in rig.data.bones}; ti = part(b, 'helper-tights', 't'); bo = part(b, 'body', 'bd')
    for o in (ti, bo): o.modifiers.clear(); o.parent = None
    f = landmarks(bo); M = beard_mask(bo, f, c['beard'].get('only_m')) if c['beard'] else vgroup_w(bo, 'scalp'); face = make_face(b, name, c, f); sk = make_skin(b, bo, name, c, J, M, J['neck_01']+Vector((0, .01, .018)), f, face); objs = [sk]+face
    if c['beard']: objs += make_beard(bo, name, c, f, M, sk)
    objs += make_shoes(ti, J, name, c.get('shoe', (38, 24, 17)))
    if name in OUTFITS: return build_hero(name, c, rig, J, bo, ti, f, sk, objs)
    pj = make_pajama(ti, bo, name, c, J); ku = make_kurta(ti, bo, pj, name, c, J); solid = [bo, pj, ku]; full = ku.copy(); full.data = ku.data.copy(); full.name = 'kfull'; bpy.context.scene.collection.objects.link(full)
    c['kurta_lin'] = srgb(*c['kurta']); km = mat('tex_cotton_jersey__'+name, srgb(*c['kurta']), .92, double=True) if not c.get('kadhai') else mat('kadhai_'+name, (1, 1, 1), .62, img=tex_kadhai(name, *c['kadhai']), double=True); extra = []; ch = None
    if c.get('vest'): extra.append(make_vest(full, J, c['vest'])); solid.append(extra[0])
    if c.get('chunni'): ch = make_chunni(bo, full, f, J, c['chunni']); extra += [ch, hair_cap(bo, f, c['hair'], c['tone'])]; solid.append(ch)
    finish_cloth(ku, c['tris'][0], (1, 1, 1), km); cp = collar_placket(ku, J, (1, 1, 1), c)
    if c.get('salwar'): cp = [o for o in cp if o.name[:4] != 'coll']; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name[:4] == 'coll']
    for o in cp: o.data.materials.append(km if not c.get('gold') else zari_mat())
    if c.get('gold'): [set_vcol(o, (1, 1, 1)) for o in cp]
    cull_hidden(pj, ku, c['hem']+.09); finish_cloth(pj, c['tris'][1], (1, 1, 1), km if c.get('kadhai') or c['pajama'] == c['kurta'] else mat('tex_cotton_jersey__'+name+'_pajama', srgb(*c['pajama']), .92, double=True)); tur = []
    if c.get('kadhai'):
        for o in (ku, pj):
            for l in o.data.uv_layers[0].data: l.uv = l.uv/.24
    if c.get('gold') or c.get('zari'):
        bm = bmesh.new(); bm.from_mesh(ku.data); vs = [v for v in bm.verts if abs(v.co.x) < .32]; q = set(vs); bmesh.ops.bisect_plane(bm, geom=vs+[e for e in bm.edges if q.issuperset(e.verts)]+[g for g in bm.faces if q.issuperset(g.verts)], plane_co=(0, 0, c['hem']+.045), plane_no=(0, 0, 1)); bm.to_mesh(ku.data); bm.free(); shade(ku)
        to_zari(ku, lambda q, uv: q.z < c['hem']+.045 and abs(q.x) < .32)

    if name == 'player': tur = [make_dastar(bo, f, st, 'dastar_cloth', srgb(196, 92, 30) if st != 'parna' else None, M=32) for st in ('patiala', 'morni', 'parna')]
    elif c.get('dastar'): st, col, fif = c['dastar']; STYLE['_c'] = srgb(*col); t = make_dastar(bo, f, st, 'dastar_cloth_'+name, srgb(*fif) if fif else None); STYLE['_c'] = (1, 1, 1); objs.append(t)
    if c.get('kalgi'): objs += make_kalgi(t)
    bv = bvh_of(*solid); hv = bvh_of(sk, *([tur[0]] if tur else [o for o in objs if o.name[:6] == 'dastar']), *([ch] if ch else []), ku)
    for o in [ku, pj]: bake_ao(o, bv, .12, .8)
    for o in cp: bake_ao(o, bv, .03, .35)
    for o in extra: bake_ao(o, bv, .10, .7)
    bake_ao(sk, hv, .05, .6)
    for o in tur: bake_ao(o, bvh_of(o, bo), .035, .85)
    for o in objs:
        if o.name[:6] == 'dastar': bake_ao(o, hv, .035, .85)
    shell = []
    for o in objs+extra:
        if o.name[:5] in ('shell', 'cap'): q = o.copy(); q.data = o.data.copy(); q.name = 'lodshell'; bpy.context.scene.collection.objects.link(q); shell.append(q)
    c['lip'] = tuple(f['corner'])[:1]+(f['lipy'], f['corner'][2]); body = join(objs+[ku, pj]+cp+extra, name+'_mesh')
    for o in [body]+tur:
        o.parent = None; o.modifiers.clear(); o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig
        ms = [m for m in o.data.materials if m]
    for o in tur: o.name = o.data.name = o.name.split('.')[0]
    lod = make_lod(name, rig, body, tur[0] if tur else None, shell); keep = {body, lod, rig, *tur}; A = [o for o in bpy.data.objects if o not in keep and o.name not in DONE]
    for o in A: bpy.data.objects.remove(o)
    rig.scale = (c['scale'],)*3; rig.name = rig.data.name = name; DONE.update(o.name for o in keep); T = lambda o: sum(len(p.vertices)-2 for p in o.data.polygons)
    print(f'## {name}: {T(body)} tri + dastar', {o.name: T(o) for o in tur}, 'materiali', [m.name for m in body.data.materials]); return rig
DONE = set()
def build_hero(name, c, rig, J, bo, ti, f, sk, objs):
    """protagonista: <name>_mesh (corpo) + abiti, dastar e chunni come mesh separate da accendere/spegnere"""
    def split(o, keep, nm):
        g = o.copy(); g.data = o.data.copy(); g.name = nm; bpy.context.scene.collection.objects.link(g)
        for m, k in ((g, True), (o, False)):
            bm = bmesh.new(); bm.from_mesh(m.data); bmesh.ops.delete(bm, geom=[x for x in bm.faces if keep(x.calc_center_median()) != k], context='FACES'); bm.to_mesh(m.data); bm.free()
        return g
    fore = split(sk, lambda q: abs(q.x) > .24 and (q-J['hand_'+('l' if q.x > 0 else 'r')]).dot((J['lowerarm_'+('l' if q.x > 0 else 'r')]-J['hand_'+('l' if q.x > 0 else 'r')]).normalized()) > .045, 'fore'); objs.append(make_kara(J, bo)); outs = []; back = None
    for kind, q in OUTFITS[name].items():
        o, full = make_outfit(name, kind, q, bo, ti, J, f, fore); outs.append(o); back = back or full; print(f'## {kind}: {sum(len(p.vertices)-2 for p in o.data.polygons)} tri', [m.name for m in o.data.materials])
    tur = []; shell = []
    if c['sex']: tur = [make_dastar(bo, f, st, 'dastar_cloth', srgb(196, 92, 30) if st != 'parna' else None, M=32) for st in ('patiala', 'morni', 'parna')]
    else:
        cap = hair_cap(bo, f, c['hair'], c['tone']); objs += [cap, *make_jhumke(bo)]; outs.append(join(make_braid(bo, back, f, J, srgb(*c['hair'])), 'braid')); d = make_dupatta(back, J, (240, 190, 96)); outside(d, bvh_of(outs[0]), .006); bake_ao(d, bvh_of(d, back), .05, .7); outs.append(d)
    bake_ao(sk, bvh_of(sk, *tur[:1], outs[0]), .05, .5)
    for o in tur: bake_ao(o, bvh_of(o, bo), .035, .85)
    for o in objs:
        if o.name[:5] in ('shell', 'cap'): q = o.copy(); q.data = o.data.copy(); q.name = 'lodshell'; bpy.context.scene.collection.objects.link(q); shell.append(q)
    c['lip'] = tuple(f['corner'])[:1]+(f['lipy'], f['corner'][2]); body = join(objs, name+'_mesh')
    for o in [body, *tur, *outs]:
        o.parent = None; o.modifiers.clear(); o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig
    bare = [c['bare_obj']] if c.get('bare_obj') else []
    for o in bare: o.parent = None; o.modifiers.clear(); o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig
    lod = make_lod(name, rig, body, tur[0] if tur else None, shell, outs[0]); keep = {body, lod, rig, *tur, *outs, *bare}
    for o in [o for o in bpy.data.objects if o not in keep and o.name not in DONE]: bpy.data.objects.remove(o)
    rig.scale = (c['scale'],)*3; rig.name = rig.data.name = name; DONE.update(o.name for o in keep); print(f'## {name}:', {o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in keep if o.type == 'MESH'}); return rig
def export():
    bpy.ops.object.select_all(action='DESELECT'); os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT[:-4]+'.tmp.glb'; bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', export_yup=True, export_apply=False, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_optimize_animation_size=True,
        export_skins=True, export_def_bones=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_image_format='AUTO', export_jpeg_quality=88, export_influence_nb=4, export_tangents=False, export_morph=False, export_extras=False)
    fix_glb(tmp); os.replace(tmp, OUT)
    subprocess.run(['node', os.path.join(ROOT, 'tools/models.mjs'), OUT])   # meshopt + WebP, see tools/models.mjs
def fix_glb(path):
    """via le tracce di scala/traslazione (tranne il bacino): cosi' le animazioni valgono per ogni personaggio"""
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20+n]); rest = d[20+n:]; names = [x.get('name') for x in j['nodes']]; pel = {i for i, x in enumerate(names) if x == 'pelvis'}
    for a in j.get('animations', []): a['channels'] = [c for c in a['channels'] if c['target']['path'] == 'rotation' or (c['target']['path'] == 'translation' and c['target']['node'] in pel)]; used = sorted({c['sampler'] for c in a['channels']}); mp = {s: i for i, s in enumerate(used)}; a['samplers'] = [a['samplers'][s] for s in used]; [c.update(sampler=mp[c['sampler']]) for c in a['channels']]
    for m in j.get('materials', []):
        if m.get('alphaMode') == 'BLEND': m['alphaMode'] = 'MASK'
        if m['name'] == 'hair': m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .4; m['doubleSided'] = True
        elif not m['name'].startswith('hair'): m.pop('alphaMode', None); m.pop('alphaCutoff', None)
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' '*(-len(t) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20+len(t)+len(rest))+struct.pack('<II', len(t), 0x4E4F534A)+t+rest)
    for a in j.get('animations', []): print('## glb anim', a['name'], len(a['channels']), 'canali', round(max(j['accessors'][s['input']]['max'][0] for s in a['samplers']), 3), 's')
    print('## glb', round(os.path.getsize(path)/1e6, 2), 'MB; materiali', [m['name'] for m in j['materials']]); assert {x for x in names if x} >= {'pelvis', 'head'}

if __name__ == '__main__':
    want = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []; want = want or list(P)
    p = build('player')
    for n in want:
        if n != 'player': build(n, P['player']['leg'])
    animate(p, P['player']['lip']); bpy.context.scene.frame_set(0); export()
