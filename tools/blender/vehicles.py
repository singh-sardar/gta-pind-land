"""Veicoli e attrezzi. Genera public/models/vehicles.glb.
Uso: Blender -b --factory-startup -P tools/blender/vehicles.py [-- nome1,nome2 out.glb cartella_anteprime risoluzione]

Si modella con x=destra, y=avanti, z=alto; alla fine tutto ruota di 180 gradi su Z (contratto: fronte -Y in Blender).
Ogni oggetto riceve materiali procedurali (polvere, usura, ruggine) cotti in un atlante unico colore + ORM.
"""
import bpy, bmesh, math, os, subprocess, sys, tempfile
from mathutils import Matrix, Vector as V, Euler
from math import pi, sin, cos, atan2, radians as rad

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TAU = 2 * pi


# ---------------------------------------------------------------- materiali
class S:
    """Socket con operatori aritmetici, per scrivere gli shader come formule."""
    def __init__(s, nt, k): s.nt, s.k = nt, k
    def m(s, op, b=None, c=None, clamp=False):
        n = s.nt.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((s, b, c)):
            if isinstance(v, S): s.nt.links.new(v.k, n.inputs[i])
            elif v is not None: n.inputs[i].default_value = v
        return S(s.nt, n.outputs[0])
    def __add__(s, o): return s.m('ADD', o)
    def __sub__(s, o): return s.m('SUBTRACT', o)
    def __mul__(s, o): return s.m('MULTIPLY', o)
    __radd__, __rmul__ = __add__, __mul__
    def __rsub__(s, o): return (s * -1) + o
    def clamp(s): return s.m('ADD', 0., clamp=True)
    def step(s, a, b): return ((s - a) * (1 / (b - a))).clamp()


class Shader:
    def __init__(s, name):
        s.mat = bpy.data.materials.new(name)
        try: s.mat.use_nodes = True
        except Exception: pass
        s.nt = s.mat.node_tree; s.nt.nodes.clear()
        s.geo = s.node('ShaderNodeNewGeometry')
        s.xyz = s.split(s.out(s.geo, 'Position'))
        s.nz = s.split(s.out(s.geo, 'Normal'))[2]
    def node(s, t, **kw):
        n = s.nt.nodes.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def out(s, n, k=0): return S(s.nt, n.outputs[k])
    def split(s, v):
        n = s.node('ShaderNodeSeparateXYZ'); s.nt.links.new(v.k, n.inputs[0])
        return [S(s.nt, o) for o in n.outputs]
    def vec(s, *xyz):
        n = s.node('ShaderNodeCombineXYZ'); s.put(n, list(enumerate(xyz))); return s.out(n)
    def put(s, n, items):
        for k, v in items:
            if isinstance(v, S): s.nt.links.new(v.k, n.inputs[k])
            else: n.inputs[k].default_value = v
    def noise(s, scale, detail=5, stretch=(1, 1, 1), vec=None):
        m = s.node('ShaderNodeMapping'); m.inputs['Scale'].default_value = stretch
        s.nt.links.new((vec or s.out(s.geo, 'Position')).k, m.inputs['Vector'])
        n = s.node('ShaderNodeTexNoise'); s.put(n, [('Scale', scale), ('Detail', detail), ('Roughness', .6)])
        s.nt.links.new(m.outputs[0], n.inputs['Vector'])
        return s.out(n)
    def mix(s, f, a, b):
        n = s.node('ShaderNodeMix', data_type='RGBA')
        ins = [i for i in n.inputs if i.type == 'RGBA']
        for sock, v in ((n.inputs[0], f), (ins[0], a), (ins[1], b)):
            if isinstance(v, S): s.nt.links.new(v.k, sock)
            else: sock.default_value = (*v, 1) if isinstance(v, tuple) else v
        return S(s.nt, [o for o in n.outputs if o.type == 'RGBA'][0])
    def ao(s, dist):
        n = s.node('ShaderNodeAmbientOcclusion', samples=12); n.inputs['Distance'].default_value = dist
        return S(s.nt, n.outputs['AO'])
    def edge(s, r):
        b = s.node('ShaderNodeBevel', samples=6); b.inputs[0].default_value = r
        d = s.node('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        s.nt.links.new(b.outputs[0], d.inputs[0]); s.nt.links.new(s.geo.outputs['Normal'], d.inputs[1])
        return 1 - S(s.nt, d.outputs['Value'])
    def finish(s, col, ao, rough, metal=0.):
        c = s.node('ShaderNodeCombineColor'); s.put(c, [(0, ao), (1, rough), (2, metal)])
        s.em = s.node('ShaderNodeEmission'); o = s.node('ShaderNodeOutputMaterial')
        s.nt.links.new(s.em.outputs[0], o.inputs[0])
        s.passes = {'col': col, 'orm': s.out(c)}
        s.img = s.node('ShaderNodeTexImage'); SHADERS[s.mat.name] = s
        return s.mat


DENSITY = {'blue_d': 2.6, 'black_d': 2., 'blue': 1.1, 'white': 1.1, 'headlight': .05}
SHADERS, KEEP = {}, set()   # KEEP: materiali semplici che non finiscono nell'atlante
DUST = (.33, .245, .16)


def mat(name, col, rough=.5, metal=0., dust=.6, wear=0., wearcol=(.10, .085, .075), rust=0., grime=.7, fade=.25, img=None, z0=0.):
    if name in bpy.data.materials: return bpy.data.materials[name]
    s = Shader(name)
    n1, n2, n3, n4 = s.noise(2.3), s.noise(17, 8), s.noise(90, 3), s.noise(9, 6, (1, 1, .18))
    up = s.nz.clamp()
    dark, light = tuple(c * .78 for c in col), tuple(c * (1 - .35 * fade) + .5 * fade * .35 for c in col)
    c = s.mix((n1.step(.3, .7) * .5 + up * .5), dark, light)
    if img:
        t = s.node('ShaderNodeTexImage', image=img, extension='EXTEND'); u = s.node('ShaderNodeUVMap', uv_map='decal')
        s.nt.links.new(u.outputs[0], t.inputs[0]); c = s.mix(s.out(t, 'Alpha'), c, s.out(t, 'Color'))
    r, m = S(s.nt, s.node('ShaderNodeValue').outputs[0]), None
    r.k.default_value = rough
    if rust:
        f = (n2 + n1 * .5).step(1.02 - .45 * rust, 1.16 - .45 * rust)
        c = s.mix(f, c, s.mix(n3.step(.35, .65), (.085, .032, .014), (.20, .082, .032))); r = r + f * (.85 - rough)
        m = (1 - f) * metal
    if wear:
        f = ((s.edge(.006) * 9 + n2 - .5) * n3.step(.3, .6) + (n2 - .66) * 2.2).step(.35, .6) * wear
        c = s.mix(f, c, wearcol)
        r = r + f * (.55 - rough)
    ao = s.ao(.16)
    c = s.mix(((1 - ao) * grime).clamp(), c, (.055, .040, .026))
    low = 1 - (s.xyz[2] - z0).step(.15, 1.15)
    d = ((up * up * .5 + .10 + (n4 - .5) * .35 + low * .55 + (1 - ao) * .25) * (n1.step(.25, .75) * .9 + .35) * (n2 * .9 + .5) * dust * 1.15).clamp()
    c = s.mix(d, c, DUST)
    if m is None and metal: m = s.nt and (1 - d) * metal
    elif m is not None: m = m * (1 - d)
    return s.finish(c, ao, (r + d * (.92 - rough) + (n2 - .5) * .12).clamp(), m if m is not None else 0.)


def plain(name, col, rough=.3, metal=0., emit=None):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; KEEP.add(name)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m


def svg(name, body, w=1024, h=1024):
    """Disegna un SVG (scritte gurmukhi comprese) con sips di macOS e lo carica come immagine."""
    d = tempfile.mkdtemp(); p = os.path.join(d, name)
    open(p + '.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}">{body}</svg>')
    subprocess.run(['sips', '-s', 'format', 'png', p + '.svg', '--out', p + '.png'], check=True, capture_output=True)
    i = bpy.data.images.load(p + '.png'); i.pack(); return i


# ---------------------------------------------------------------- geometria
def rrect(w, h, r, n=4):
    """Rettangolo arrotondato centrato, 4*(n+1) punti."""
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    return [(sx * (w / 2 - r) + r * cos(a), sy * (h / 2 - r) + r * sin(a))
            for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
            for a in [(q + i / n) * pi / 2 for i in range(n + 1)]]


def smooth_path(pts, k=4):
    p = [V(q) for q in pts]
    if len(p) < 3 or k < 2: return p
    e = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]; o = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        for j in range(k):
            t = j / k
            o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return o + [p[-1]]


def basis(ax):
    ax = V(ax).normalized(); u = ax.orthogonal().normalized()
    for t in ((0, 0, 1), (0, 1, 0)):
        if abs(ax.dot(V(t))) < .9: u = (V(t) - ax * ax.dot(V(t))).normalized(); break
    return u, ax.cross(u), ax


class G:
    """Costruttore: accumula pezzi in una sola mesh, coordinate assolute, pivot facoltativo."""
    def __init__(s, name, pivot=(0, 0, 0), parent=None):
        s.count = {}; s.name, s.pivot, s.parent, s.mats, s.bm, s.M = name, V(pivot), parent, [], bmesh.new(), Matrix()
        s.uv = s.bm.loops.layers.uv.new('decal')

    def mesh(s, vs, fs, m, bevel=0, seg=2, uvs=None, fix=True):
        if m.name not in [x.name for x in s.mats]: s.mats.append(m)
        mi = [x.name for x in s.mats].index(m.name)
        b = bmesh.new(); uvl = b.loops.layers.uv.new('decal'); q = [b.verts.new(s.M @ V(v)) for v in vs]
        for f in fs:
            f = [i for j, i in enumerate(f) if i != f[j - 1]]
            if len(f) > 2:
                try: b.faces.new([q[i] for i in f])
                except ValueError: pass
        if fix:
            bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=1e-5)
            bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
        if bevel:
            e = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(b, geom=e, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        for f in b.faces: f.material_index = mi; f.smooth = True
        if uvs:
            b.verts.index_update()
            for f in b.faces:
                for l in f.loops: l[uvl].uv = uvs[l.vert.index]
        s.count[m.name] = s.count.get(m.name, 0) + sum(len(f.verts) - 2 for f in b.faces); c = sys._getframe(1).f_code.co_name; s.count[c] = s.count.get(c, 0) + sum(len(f.verts) - 2 for f in b.faces)
        t = bpy.data.meshes.new('t'); b.to_mesh(t); b.free(); s.bm.from_mesh(t); bpy.data.meshes.remove(t)

    def box(s, c, size, m, bevel=.008, rot=(0, 0, 0), seg=None, taper=1.):
        seg = seg or (2 if bevel >= .02 else 1)
        R = Euler([rad(a) for a in rot]).to_matrix(); c = V(c); h = V(size) / 2
        vs = [c + R @ V((x * h.x * (taper if z > 0 else 1), y * h.y * (taper if z > 0 else 1), z * h.z)) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        s.mesh(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, min(bevel, min(size) * .45), seg)

    def loft(s, loops, m, caps=True, bevel=0, ring=False):
        n = len(loops[0]); vs = [p for l in loops for p in l]; k = len(loops)
        fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) % k * n + (j + 1) % n, (i + 1) % k * n + j) for i in range(k if ring else k - 1) for j in range(n)]
        if caps and not ring: fs += [tuple(range(n)), tuple(range((k - 1) * n, k * n))]
        s.mesh(vs, fs, m, bevel)

    def lathe(s, prof, o, ax, m, seg=20, closed=False):
        """prof: lista (raggio, quota lungo l'asse)."""
        u, w, a = basis(ax); o = V(o); seg = max(6, min(round(seg * .78), round(6 + max(r for r, _ in prof) * 200)))
        P = prof + [prof[0]] if closed else prof
        if not closed:
            if P[0][0] > 1e-6: P = [(0, P[0][1])] + P
            if P[-1][0] > 1e-6: P = P + [(0, P[-1][1])]
        n = len(P); vs = [o + a * h + (u * cos(TAU * i / seg) + w * sin(TAU * i / seg)) * r for i in range(seg) for r, h in P]
        s.mesh(vs, [(i * n + j, i * n + j + 1, (i + 1) % seg * n + j + 1, (i + 1) % seg * n + j) for i in range(seg) for j in range(n - 1)], m)

    def cyl(s, a, b, r, m, seg=14, r2=None, bevel=.004):
        a, b = V(a), V(b); L = (b - a).length; r2 = r if r2 is None else r2; e = min(bevel, r * .4, r2 * .4, L * .4)
        s.lathe([(r - e, 0), (r, e), (r2, L - e), (r2 - e, L)] if e > 1e-4 else [(r, 0), (r2, L)], a, b - a, m, seg)

    def tube(s, pts, r, m, seg=8, k=4, flat=None):
        """Tubo lungo una curva; r numero o funzione di t; flat=(a,b) sezione ellittica."""
        p = smooth_path(pts, min(k, 3)); u = None; loops = []; seg = max(4, round(seg * .72)) if callable(r) or r > .0085 else 4
        for i, q in enumerate(p):
            t = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized()
            u = basis(t)[0] if u is None else (u - t * u.dot(t)).normalized()
            w = t.cross(u); R = r(i / (len(p) - 1)) if callable(r) else r; fa, fb = flat or (1, 1)
            loops.append([q + (u * cos(TAU * j / seg) * fa + w * sin(TAU * j / seg) * fb) * R for j in range(seg)])
        s.loft(loops, m)

    def ring(s, c, ax, R, r, m, seg=28, sec=6, a0=0, a1=TAU):
        seg = max(8, round(seg * (.8 if R < .1 else 1))); u, w, _ = basis(ax); c = V(c); full = a1 - a0 > TAU - 1e-6
        P = [c + (u * cos(a0 + (a1 - a0) * i / seg) + w * sin(a0 + (a1 - a0) * i / seg)) * R for i in range(seg + (not full))]
        if not full: return s.tube(P, r, m, sec, 1)
        A = basis(ax)[2]
        s.loft([[p + (p - c).normalized() * r * cos(TAU * j / sec) + A * r * sin(TAU * j / sec) for j in range(sec)] for p in P], m, ring=True)

    def sheet(s, g, t, m):
        """Lamiera: griglia di punti con spessore t."""
        g = [[V(p) for p in r] for r in g]; a, b = len(g), len(g[0]); N = []
        for i in range(a):
            for j in range(b):
                du = g[min(i + 1, a - 1)][j] - g[max(i - 1, 0)][j]; dv = g[i][min(j + 1, b - 1)] - g[i][max(j - 1, 0)]
                N.append(du.cross(dv).normalized() * t / 2)
        top = [g[i][j] + N[i * b + j] for i in range(a) for j in range(b)]; bot = [g[i][j] - N[i * b + j] for i in range(a) for j in range(b)]
        q = a * b; fs = [(i * b + j, i * b + j + 1, (i + 1) * b + j + 1, (i + 1) * b + j) for i in range(a - 1) for j in range(b - 1)]
        rim = [j for j in range(b)] + [i * b + b - 1 for i in range(1, a)] + [(a - 1) * b + j for j in range(b - 2, -1, -1)] + [i * b for i in range(a - 2, 0, -1)]
        s.mesh(top + bot, fs + [tuple(i + q for i in f) for f in fs] + [(x, y, y + q, x + q) for x, y in zip(rim, rim[1:] + rim[:1])], m)

    def prism(s, poly, x0, x1, m, bevel=.006, ax='x'):
        """Poligono (y,z) estruso lungo x, o (x,z) lungo y con ax='y', o (x,y) lungo z."""
        f = {'x': lambda p, t: (t, *p), 'y': lambda p, t: (p[0], t, p[1]), 'z': lambda p, t: (*p, t)}[ax]
        s.loft([[f(p, x0) for p in poly], [f(p, x1) for p in poly]], m, bevel=bevel)

    def decal(s, o, u, v, m, uv=(0, 0, 1, 1), nx=1, ny=1, f=None):
        """Quadro piano da o lungo u e v (normale u x v) con UV sull'immagine."""
        o, u, v = V(o), V(u), V(v); P = [(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
        vs = [o + u * a + v * b + (V(f(a, b)) if f else V()) for a, b in P]
        s.mesh(vs, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], m,
               uvs=[(uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * b) for a, b in P], fix=False)

    def bolts(s, c, ax, R, n, m, r=.011, h=.012, a0=0):
        u, w, a = basis(ax)
        for i in range(n):
            p = V(c) + (u * cos(a0 + TAU * i / n) + w * sin(a0 + TAU * i / n)) * R
            q = [p + (u * cos(TAU * j / 6) + w * sin(TAU * j / 6)) * r for j in range(6)]
            s.mesh(q + [v + a * h for v in q], [(j, (j + 1) % 6, (j + 1) % 6 + 6, j + 6) for j in range(6)] + [tuple(range(6, 12))], m)

    def tassel(s, p, L, m1, m2, r=.018):
        x, y, z = p
        s.tube([p, (x, y, z - L * .25)], .003, m2, 4, 1)
        s.lathe([(r * .5, -L * .22), (r * .85, -L * .29), (r * .5, -L * .38)], p, (0, 0, 1), m2, 8)
        top, bot = [], []
        n = 16 if L > .1 else 8
        for i in range(n):
            a = TAU * i / n; k = 1 if i % 2 else .72
            top.append((x + cos(a) * r * .55, y + sin(a) * r * .55, z - L * .37)); bot.append((x + cos(a) * r * 1.35 * k, y + sin(a) * r * 1.35 * k, z - L * (1 if i % 2 else .95)))
        s.loft([top, [((a[0] + b[0]) / 2 * 1 + (b[0] - x) * .25, (a[1] + b[1]) / 2 + (b[1] - y) * .25, (a[2] + b[2]) / 2 + L * .12) for a, b in zip(top, bot)], bot], m1)

    def obj(s, keep=1.):
        """keep<1: decimazione dei triangoli meno visibili."""
        me = bpy.data.meshes.new(s.name); bm = s.bm; print('TRISCOUNT', s.name, sorted(s.count.items(), key=lambda x: -x[1])[:14])
        R = Matrix.Rotation(pi, 4, 'Z') @ Matrix.Translation(-s.pivot)
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        for e in bm.edges:
            if len(e.link_faces) != 2 or e.calc_face_angle(0) > rad(38): e.smooth = False
        bm.to_mesh(me); bm.free()
        for m in s.mats: me.materials.append(m)
        if keep < 1:
            o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = keep
            vg = o.vertex_groups.new(name='d'); d.vertex_group = 'd'; d.vertex_group_factor = 1.      # le lamiere verniciate restano intatte: li' i difetti si vedono
            soft = {i for f in me.polygons if s.mats[f.material_index].name.startswith(('blue', 'gloss', 'mseat')) for i in f.vertices}; vg.add([i for i in range(len(me.vertices)) if i not in soft], 1., 'REPLACE'); vg.add(list(soft), .01, 'REPLACE')
            me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.name = s.name; bpy.data.objects.remove(o)
        o = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(o)
        o.location = Matrix.Rotation(pi, 4, 'Z') @ s.pivot
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = True
        return o


def empty(name, p, parent):
    o = bpy.data.objects.new(name, None); o.empty_display_size = .05; bpy.context.collection.objects.link(o)
    o.location = (-p[0], -p[1], p[2]); parent_to(o, parent); return o


def parent_to(o, p):
    if p: o.location = o.location - p.location; o.parent = p


def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def bake(objs, name, res=1024, vis=(), normal=False, samples=6, margin=.0012):
    """UV automatiche su tutti gli oggetti, cottura colore+ORM, sostituzione con un solo materiale."""
    sc = bpy.context.scene; select(objs)
    for o in objs:
        o.data.uv_layers.new(name='UVMap'); o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=rad(66), island_margin=margin, area_weight=0., correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:                                        # piu' texel a scritte e vernici, meno alla meccanica
        uv = o.data.uv_layers['UVMap'].data; k = [DENSITY.get(m.name, .8) for m in o.data.materials]
        for p in o.data.polygons:
            for l in p.loop_indices: uv[l].uv *= k[p.material_index]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    others = [o for o in sc.objects if o.type == 'MESH' and o not in objs and o not in vis]; old = [o.hide_render for o in others]
    for o in others: o.hide_render = True
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
    sc.render.bake.margin = 3; imgs = {}
    used = {m.name: m for o in objs for m in o.data.materials}
    for m in used.values():
        if m.name in KEEP and 'bk' not in m.node_tree.nodes: m.node_tree.nodes.new('ShaderNodeTexImage').name = 'bk'
    for p in ('col', 'orm') + (('nor',) if normal else ()):
        img = imgs[p] = bpy.data.images.new(f'{name}_{p}', res, res); img.colorspace_settings.name = 'sRGB' if p == 'col' else 'Non-Color'
        for m in used.values():
            n = m.node_tree.nodes['bk'] if m.name in KEEP else SHADERS[m.name].img
            n.image = img; m.node_tree.nodes.active = n
            if m.name in SHADERS and p != 'nor': s = SHADERS[m.name]; s.nt.links.new(s.passes[p].k, s.em.inputs[0])
        bpy.ops.object.bake(type='NORMAL' if p == 'nor' else 'EMIT'); img.pack()
    for m in used.values():
        if m.name in KEEP: m.node_tree.nodes.remove(m.node_tree.nodes['bk'])
    fm = bpy.data.materials.new(name); fm.use_nodes = True; nt = fm.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = imgs['col']; nt.links.new(t.outputs[0], b.inputs['Base Color'])
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = imgs['orm']; q = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs[0], q.inputs[0])
    nt.links.new(q.outputs[1], b.inputs['Roughness']); nt.links.new(q.outputs[2], b.inputs['Metallic'])
    gt = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not gt.interface.items_tree: gt.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = nt.nodes.new('ShaderNodeGroup'); g.node_tree = gt; nt.links.new(q.outputs[0], g.inputs[0])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = imgs['nor']; q = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], q.inputs[1]); nt.links.new(q.outputs[0], b.inputs['Normal'])
    for o in objs:
        me = o.data; names = [m.name for m in me.materials]; keep = [n for n in dict.fromkeys(names) if n in KEEP]
        idx = [0 if names[p.material_index] not in KEEP else 1 + keep.index(names[p.material_index]) for p in me.polygons]
        me.materials.clear()
        for m in [fm] + [bpy.data.materials[k] for k in keep]: me.materials.append(m)
        me.polygons.foreach_set('material_index', idx)
        if 'decal' in me.uv_layers: me.uv_layers.remove(me.uv_layers['decal'])
    for o, h in zip(others, old): o.hide_render = h
    return fm


def twin(o, name, pos, parent, mirror=True):
    """Copia di una ruota; specchiata su x con gli stessi UV."""
    me = o.data.copy() if mirror else o.data
    if mirror: me.transform(Matrix.Scale(-1, 4, (1, 0, 0))); me.flip_normals()
    n = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(n); n.location = (-pos[0], -pos[1], pos[2])
    for m in o.modifiers: n.modifiers.new(m.name, m.type).keep_sharp = True
    parent_to(n, parent); return n


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons) if o.type == 'MESH' else 0
def total(o): return tris(o) + sum(total(c) for c in o.children)


# ---------------------------------------------------------------- pezzi comuni
def lib():
    """Materiali comuni."""
    return dict(
        blue=mat('blue', (.012, .085, .36), .32, dust=.62, wear=.55, wearcol=(.20, .19, .18)),
        white=mat('white', (.58, .56, .50), .42, dust=.6, wear=.5, wearcol=(.16, .10, .07)),
        cast=mat('cast', (.062, .070, .082), .55, .15, dust=.8, wear=.25),
        steel=mat('steel', (.36, .35, .33), .38, .9, dust=.6, rust=.35),
        worn=mat('worn', (.50, .48, .45), .28, 1., dust=.35, rust=.1),
        iron=mat('iron', (.045, .043, .042), .6, .3, dust=.55, rust=.55),
        black=mat('black', (.018, .018, .019), .45, dust=.55),
        rubber=mat('rubber', (.022, .021, .021), .85, dust=.95, grime=.3),
        chrome=mat('chrome', (.62, .62, .62), .16, 1., dust=.25, rust=.12),
        copper=mat('copper', (.45, .20, .10), .35, 1., dust=.4),
        red=mat('red', (.42, .018, .012), .4, dust=.45), yellow=mat('yellow', (.70, .36, .02), .5, dust=.35),
        green=mat('green', (.02, .20, .07), .45, dust=.55, wear=.4), pink=mat('pink', (.60, .03, .20), .6, dust=.25),
        seat=mat('seat', (.022, .020, .020), .55, dust=.6),
    )


def tyre(g, c, r, w, rim, m, ribs=0, seg=40, crown=.03):
    """Pneumatico, asse x."""
    h = r - rim; P = [(rim, .36 * w), (rim + .10 * h, .42 * w), (rim + .45 * h, .5 * w), (rim + .78 * h, .475 * w), (r - crown * .9, .40 * w)]
    top = [(r, x * w) for x in (.30,)]
    if ribs:
        top = []; e = .33 * w; step = 2 * e / ribs; gap = step * .26; d = .016
        for i in range(ribs):
            a = e - i * step; q = lambda x: crown * .5 * (x / e) ** 2
            top += [(r - q(a), a - (gap / 2 if i else 0)), (r - q(a - step), a - step + (gap / 2 if i < ribs - 1 else 0))]
            if i < ribs - 1: top += [(r - d - q(a - step), a - step + gap / 2), (r - d - q(a - step), a - step - gap / 2)]
    else: top += [(r + .002, .0), (r, -.30 * w)]
    P = P + top + [(a, -b) for a, b in reversed(P)]
    g.lathe(P + [(rim - .01, -.2 * w), (rim - .01, .2 * w)], c, (1, 0, 0), m, seg, closed=True)


# ---------------------------------------------------------------- trattore
def tractor(res):
    M = lib(); blue, white, cast, steel, iron, black, chrome, red, yellow = (M[k] for k in 'blue white cast steel iron black chrome red yellow'.split())
    lens = plain('headlight', (.72, .74, .72), .06, .35)
    f = 'font-family="Gurmukhi MN" font-weight="bold"'
    art = svg('tr', f'''
      <g><path d="M0 170 L1024 130 L1024 178 L0 226Z" fill="#e8e4d8"/><path d="M0 236 L1024 188 L1024 202 L0 250Z" fill="#b3201a"/>
      <text x="80" y="140" font-size="120" {f} fill="#efece2">ਪੰਜਾਬ</text></g>
      <rect y="256" width="512" height="128" rx="14" fill="#e9e7df"/><rect x="8" y="264" width="496" height="112" rx="10" fill="none" stroke="#111" stroke-width="5"/>
      <text x="256" y="348" font-size="70" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 10 K 1313</text>
      <text x="768" y="352" font-size="100" text-anchor="middle" {f} fill="#f2c21a">ਜੱਟ ਦੀ ਸ਼ਾਨ</text>
      <g transform="translate(128 512)"><circle r="104" fill="#efece2"/>{''.join(f'<ellipse cy="-62" rx="25" ry="40" fill="#c22318" transform="rotate({a})"/>' for a in range(0,360,45))}<circle r="28" fill="#f2b81a"/></g>
      {''.join(f'<g transform="translate({384+i*256} 512)"><circle r="110" fill="#0c0c0c"/>'+''.join(f'<rect x="-4" y="-100" width="8" height="26" fill="#eee" transform="rotate({a})"/>' for a in range(-120,121,30))+f'<rect x="-4" y="-80" width="8" height="95" fill="#e33" transform="rotate({-70+i*60})"/><circle r="12" fill="#444"/></g>' for i in range(2))}
      <g transform="translate(0 640)"><rect width="1024" height="128" fill="#b3201a"/>{''.join(f'<path d="M{x} 64 l32 -44 l32 44 l-32 44z" fill="#f2c21a"/><circle cx="{x+32}" cy="64" r="13" fill="#0d5c2d"/>' for x in range(0,1024,64))}</g>''')
    R = lambda x0, y0, x1, y1: (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)
    dB, dBk = mat('blue_d', (.012, .085, .36), .32, dust=.62, wear=.45, wearcol=(.20, .19, .18), img=art), mat('black_d', (.018, .018, .019), .5, dust=.45, img=art)
    g = G('tractor')
    AY, FY, RZ, FZ = -.95, 1.10, .70, .36            # assali: posteriore, anteriore
    HX, HY = 0, -1.72

    # --- blocco motore e trasmissione
    xz = lambda y, w, h, zc, r=.04: [(x, y, zc + z) for x, z in rrect(w, h, r)]
    g.box((0, .72, .72), (.34, .80, .40), cast, .02); g.box((0, .70, .49), (.27, .72, .14), cast, .03); g.box((0, .72, .95), (.26, .76, .10), cast, .015)
    g.box((0, .72, .53), (.38, .82, .025), cast, .006)
    for i in range(4):
        y = .44 + i * .19
        for sx in (-1, 1): g.box((sx * .17, y, .77), (.035, .11, .24), cast, .015)
        g.cyl((-.10, y, .94), (-.215, y, .955), .014, steel, 8)                                     # iniettori
        g.tube([(-.215, y, .955), (-.26, y, .93), (-.27, .60 + i * .03, .84), (-.25, .60 + i * .03, .775)], .0045, steel, 5, 3)
        g.tube([(.14, y, .88), (.21, y, .885), (.235, y + .03, .885)], .026, iron, 10, 3)            # collettore di scarico
    for i in range(9): g.lathe([(.009, 0), (.009, .010)], (.186, .36 + i * .09, .545), (0, 0, 1), steel, 6)
    g.box((-.235, .66, .72), (.10, .26, .12), iron, .015); g.cyl((-.235, .53, .72), (-.235, .50, .72), .055, iron)
    g.cyl((-.25, .80, .72), (-.25, .90, .72), .042, steel, 14)                                       # pompa iniezione
    for y in (.36, .44): g.cyl((-.245, y, .66), (-.245, y, .82), .038, M['yellow'] if y > .4 else white, 14, bevel=.012); g.cyl((-.245, y, .82), (-.245, y, .85), .042, cast)
    g.box((-.21, .40, .86), (.10, .19, .03), cast)
    g.tube([(-.25, .36, .87), (-.29, .40, .93), (-.27, .62, .90), (-.24, .70, .79)], .006, M['copper'], 6)
    g.tube([(-.25, .44, .87), (-.30, .30, .98), (-.20, .22, 1.02)], .007, black, 6)
    g.cyl((.24, .43, .60), (.24, .62, .60), .052, iron, 16); g.cyl((.235, .62, .61), (.235, .72, .61), .034, steel)  # motorino avviamento
    g.cyl((.25, .92, .74), (.25, 1.04, .74), .055, steel, 16); g.cyl((.25, 1.04, .74), (.25, 1.075, .74), .045, iron, 16)     # alternatore
    g.lathe([(.06, 0), (.075, .01), (.068, .02), (.075, .03), (.06, .04)], (0, 1.12, .60), (0, 1, 0), iron, 20)
    g.lathe([(.05, 0), (.062, .01), (.054, .02), (.062, .03), (.05, .04)], (0, 1.10, .90), (0, 1, 0), iron, 20)
    g.tube([(.055, 1.14, .885), (.30, 1.07, .74 + .02), (.27, 1.07, .70), (.06, 1.14, .55), (-.055, 1.14, .57), (-.06, 1.13, .92), (.055, 1.14, .945), (.055, 1.14, .885)], .008, M['rubber'], 5, 1)
    for i in range(6):
        a = i * TAU / 6; g.box((cos(a) * .13, 1.165, .90 + sin(a) * .13), (.17, .012, .055), M['yellow'], .003, (30, -math.degrees(a), 0))
    g.box((0, 1.27, 1.02), (.46, .07, .56), black, .012); g.box((0, 1.25, .73), (.40, .10, .05), iron, .015)
    g.tube([(.05, .98, .99), (.08, 1.10, 1.06), (.10, 1.24, 1.12)], .024, M['rubber'], 10); g.tube([(-.10, 1.24, .76), (-.17, 1.14, .72), (-.17, 1.02, .66)], .024, M['rubber'], 10)
    # frizione, cambio, ponte
    g.loft([xz(.33, .38, .42, .69), xz(.27, .40, .44, .69), xz(.25, .36, .38, .70), xz(.02, .30, .33, .70), xz(-.02, .35, .37, .70), xz(-.05, .35, .37, .70), xz(-.07, .31, .33, .70), xz(-.50, .33, .34, .70), xz(-.56, .44, .44, .71),
            xz(-.62, .44, .46, .71), xz(-.66, .38, .42, .72), xz(-1.18, .38, .42, .72), xz(-1.20, .42, .46, .72), xz(-1.24, .42, .46, .72)], cast)
    g.box((0, -.85, .955), (.36, .56, .07), cast, .015); g.box((0, -.28, .885), (.24, .34, .05), cast, .015)
    for sx in (-1, 1):
        for y in (-.62, -.76, -.90, -1.04): g.lathe([(.011, 0), (.011, .012)], (sx * .155, y, .99), (0, 0, 1), steel, 6)
        g.lathe([(.16, .18), (.16, .205), (.135, .215), (.115, .30), (.092, .42), (.088, .50), (.12, .51), (.12, .535), (.055, .54), (.055, .66)], (0, AY, RZ), (sx, 0, 0), cast, 24)
        g.bolts((sx * .205, AY, RZ), (sx, 0, 0), .148, 10, steel); g.bolts((sx * .535, AY, RZ), (sx, 0, 0), .105, 8, steel)
        g.box((sx * .175, -.28, .70), (.02, .30, .20), cast, .008)
    # --- telaio anteriore, assale
    g.box((0, 1.30, .62), (.30, .50, .15), cast, .03); g.box((0, 1.10, .52), (.14, .20, .16), cast, .03)
    for sx in (-1, 1): g.box((sx * .185, 1.22, .67), (.035, .80, .11), cast, .008); g.bolts((sx * .203, 1.0, .67), (sx, 0, 0), .03, 4, steel)
    beam = [(-.42, .385), (-.12, .43), (.12, .43), (.42, .385)]
    g.loft([[(x, FY + a, z + b) for a, b in rrect(.085, .095, .015, 2)] for x, z in beam], cast)
    g.cyl((0, FY - .13, .44), (0, FY + .15, .44), .035, steel)
    for sx in (-1, 1):
        g.loft([[(sx * x, FY + a, z + b) for a, b in rrect(.065, .072, .012, 2)] for x, z in ((.38, .39), (.52, .375))], iron)
        g.bolts((sx * .36, FY + .045, .392), (0, 1, 0), .02, 2, steel, a0=pi / 2)
        g.cyl((sx * .535, FY, .27), (sx * .535, FY, .52), .034, cast); g.cyl((sx * .535, FY, .52), (sx * .535, FY, .545), .042, iron)
        g.cyl((sx * .53, FY, FZ - .02), (sx * .66, FY, FZ), .03, steel)
        g.box((sx * .51, FY - .085, .53), (.045, .19, .022), iron); g.cyl((sx * .50, FY - .165, .49), (sx * .50, FY - .165, .56), .016, steel, 10)
    g.tube([(-.50, FY - .165, .515), (.50, FY - .165, .515)], .013, steel, 8, 1)
    for sx in (-1, 1): g.cyl((sx * .33, FY - .165, .515), (sx * .47, FY - .165, .515), .019, iron, 8)
    g.box((-.22, .22, .80), (.10, .17, .16), cast, .02); g.cyl((-.26, .22, .78), (-.31, .22, .78), .026, steel); g.box((-.30, .22, .70), (.02, .05, .20), iron)
    g.tube([(-.31, .22, .615), (-.42, .60, .58), (-.50, FY - .10, .565)], .013, steel, 8)
    # zavorre e paraurti
    for sx in (-1, 1): g.box((sx * .20, 1.60, .66), (.03, .26, .09), blue, .006)
    g.box((0, 1.70, .72), (1.04, .075, .13), blue, .014); g.decal((.295, 1.7395, .672), (-.59, 0, 0), (0, 0, .10), dB, R(530, 266, 1006, 380))
    for sx in (-1, 1): g.decal((sx * .40 + .10, 1.7395, .668), (-.20, 0, 0), (0, 0, .10), dB, R(0, 640, 256, 768)); g.cyl((sx * .505, 1.70, .66), (sx * .505, 1.70, .95), .016, chrome, 10); g.lathe([(.0, 0), (.024, .01), (.03, .03), (.024, .05), (0, .06)], (sx * .505, 1.70, .945), (0, 0, 1), red, 12)
    for i in range(6): x = -.19 + i * .076; g.prism([(1.60, .36), (1.72, .36), (1.75, .40), (1.75, .60), (1.72, .645), (1.60, .645)], x - .033, x + .033, white if i % 2 else blue, .012)
    # --- cofano e muso
    top = lambda y: 1.385 - .035 * (y - .12) / 1.2
    hw = lambda y: .28 - .020 * (y - .12) / 1.2
    def hood(y, dw=0, dt=0, bot=.98): t = top(y) - dt; return xz(y, 2 * (hw(y) - dw), t - bot, (t + bot) / 2, .075)
    def hood(y, dw=0, dt=0, bot=.98):
        t = top(y) - dt; w = hw(y) - dw; r = .085; L = [(-w, bot)]
        L += [(-w + r - r * cos(a), t - r * .8 + r * .8 * sin(a)) for a in [i / 5 * pi / 2 for i in range(6)]]
        mid = [(k * (w - r), t + .012 * (1 - k * k)) for k in (-.5, 0, .5)]
        L += mid + [(-x, z) for x, z in reversed(L)]
        return [(x, y, z) for x, z in L]
    g.loft([hood(y) for y in (.10, .30, .56)] , blue); g.loft([hood(y) for y in (.567, .85, 1.10, 1.285)], blue)
    g.loft([hood(.55, .006, .006, .985), hood(.58, .006, .006, .985)], black)
    g.box((0, .70, 1.402), (.030, 1.10, .012), chrome, .005)
    for sx in (-1, 1):
        o = (sx * (hw(.14 if sx > 0 else 1.27) + .0025), .14 if sx > 0 else 1.27, 1.04)
        u = (sx * (hw(1.27) - hw(.14)) * sx, 1.13 * sx, 0)
        g.decal(o, u, (0, 0, .235), dB, R(0, 0, 1024, 256))
        for i in range(7): g.box((sx * (hw(.9) + .001), .88 + i * .05, 1.015), (.012, .036, .010), black, .004)
        g.tube([(sx * (hw(y) + .004), y, .984) for y in (.10, .7, 1.285)], .007, white, 6, 1)
        g.box((sx * (hw(.45) + .008), .45, 1.03), (.016, .05, .022), chrome, .005)
    # muso: guscio a tutta altezza con apertura
    NB = .765
    def nose(y, dw, dt, db): return hood(y, dw, dt, NB + db)
    g.loft([nose(1.29, -.004, -.003, 0), nose(1.46, -.002, 0, 0), nose(1.505, .008, .006, .006), nose(1.53, .024, .018, .018), nose(1.538, .040, .032, .034), nose(1.530, .050, .042, .046), nose(1.47, .054, .048, .050)], blue)
    g.box((0, 1.472, 1.045), (.41, .010, .50), M['iron'], .002)
    g.box((0, 1.525, 1.135), (.425, .03, .030), white, .008); g.box((0, 1.522, .96), (.026, .03, .33), white, .006)
    for i in range(10): g.box((0, 1.515, .82 + i * .032), (.415, .026, .011), chrome if i % 2 == 0 else white, .004, (25, 0, 0))
    for sx in (-1, 1):
        c = (sx * .118, 1.475, 1.228)
        g.lathe([(.078, 0), (.078, .045), (.072, .056), (.066, .050), (.064, .02)], c, (0, 1, 0), chrome, 28)
        g.lathe([(.066, .036), (.050, .050), (.026, .057), (0, .059)], c, (0, 1, 0), lens, 28)
        g.box((sx * .218, 1.50, 1.228), (.012, .03, .15), white, .004); g.box((sx * .315, 1.44, 1.02), (.05, .05, .07), M['yellow'], .012)
    g.box((0, 1.52, 1.228), (.03, .03, .16), white, .006)
    # frangia decorativa sopra la calandra
    for i in range(15): x = -.21 + i * .03; g.tassel((x, 1.553, 1.325 - .006 * (abs(i - 7) / 7) ** 2 * 3), .055, (red, yellow, M['green'], M['pink'])[i % 4], yellow, .009)
    g.tube([(-.235, 1.545, 1.305), (-.12, 1.552, 1.322), (0, 1.553, 1.326), (.12, 1.552, 1.322), (.235, 1.545, 1.305)], .006, yellow, 6)
    # scarico verticale e prefiltro
    g.tube([(.235, .40, .885), (.24, .70, .885), (.25, .98, .885), (.31, 1.06, .90), (.335, 1.06, 1.02), (.335, 1.06, 1.14)], .028, iron, 12)
    g.lathe([(.028, 0), (.062, .02), (.066, .035), (.066, .44), (.060, .455), (.026, .475), (.024, .93)], (.335, 1.06, 1.13), (0, 0, 1), iron, 20)
    for z in (1.22, 1.50): g.ring((.335, 1.06, z), (0, 0, 1), .067, .005, steel, 20)
    g.box((.29, 1.06, 1.22), (.05, .03, .02), steel)
    g.ring((.335, 1.06, 2.05), (0, 0, 1), .024, .004, iron, 12, 5)
    g.lathe([(.030, 0), (.030, .004)], (.335, 1.052, 2.068), (0, .45, 1), steel, 14); g.box((.335, 1.027, 2.066), (.012, .035, .02), steel, .003, (0, 0, 0))
    g.cyl((-.14, .90, 1.37), (-.14, .90, 1.50), .024, black); g.lathe([(.03, 0), (.062, .015), (.066, .07), (.05, .10), (.02, .108)], (-.14, .90, 1.49), (0, 0, 1), black, 20)
    g.lathe([(.045, 0), (.045, .012), (.03, .02)], (.02, .32, 1.392), (0, 0, 1), chrome, 18)
    # --- posto guida
    g.loft([[(x, y + (z * .10), zc + z) for x, z in rrect(w, h, .05)] for y, w, h, zc in ((.13, .52, .56, 1.12), (.02, .50, .54, 1.12), (-.01, .47, .50, 1.12))], blue)
    n = V((0, -1, .18)).normalized(); up = V((0, .18, 1)).normalized()
    pc = V((0, .0, 1.24)); g.loft([[pc + n * d + V((1, 0, 0)) * x + up * z for x, z in rrect(w, h, .03)] for d, w, h in ((0, .42, .20), (.028, .42, .20), (.034, .40, .18))], black)
    for i, (x, r) in enumerate(((-.125, .055), (.125, .055), (0, .038))):
        c = pc + V((x, 0, 0)) + n * .032 + up * (.01 if i < 2 else .04); g.lathe([(r + .007, 0), (r + .007, .012), (r + .002, .016), (r, .008)], c, n, chrome, 22)
        e = V((1, 0, 0)); g.decal(c + n * .0105 - e * r * .72 - up * r * .72, e * r * 1.44, up * r * 1.44, dBk, R(384 - 80 + 256 * (i % 2), 512 - 80, 384 + 80 + 256 * (i % 2), 512 + 80))
    for x, m in ((-.05, red), (-.018, yellow), (.018, M['green']), (.05, chrome)): g.cyl(pc + V((x, 0, 0)) + n * .03 - up * .06, pc + V((x, 0, 0)) + n * .046 - up * .06, .009, m, 10)
    sc, sa = V((0, -.24, 1.36)), V((0, -.62, .785)).normalized()
    g.tube([(0, .06, 1.0), sc - sa * .03], .022, black, 10, 1); g.tube([(.02, -.10, 1.24), (.12, -.17, 1.28), (.17, -.20, 1.285)], .006, steel, 6); g.lathe([(0, 0), (.014, .008), (0, .025)], (.17, -.2, 1.28), (0, 0, 1), red, 10)
    # pedane, pedali, leve
    for sx in (-1, 1):
        g.box((sx * .355, -.03, .548), (.31, .64, .014), iron, .004)
        for i in range(9): g.box((sx * .355, -.30 + i * .067, .558), (.27, .012, .009), steel, .003)
        g.box((sx * .505, -.03, .535), (.012, .64, .05), blue, .004); g.box((sx * .26, .20, .52), (.24, .04, .04), cast); g.box((sx * .26, -.25, .52), (.24, .04, .04), cast)
        for y in (.18, -.10): g.box((sx * .46, y, .45), (.014, .03, .18), iron, .004)
        g.box((sx * .46, .04, .36), (.10, .31, .016), iron, .005)
        px = (.26, .345) if sx > 0 else (-.29,)
        for x in px: g.tube([(x, -.10, .50), (x, .06, .60), (x, .10, .70), (x, .085, .735)], .010, iron, 7); g.box((x, .078, .745), (.07, .018, .055), M['rubber'], .005, (-35, 0, 0))
    for x, dx, z, k in ((-.05, -.04, 1.16, black), (.05, .07, 1.10, red)):
        g.lathe([(.035, 0), (.032, .03), (.014, .06)], (x, -.30, .90), (0, 0, 1), M['rubber'], 14); g.tube([(x, -.30, .92), (x + dx * .4, -.31, 1.02), (x + dx, -.34, z)], .008, chrome, 8); g.lathe([(0, 0), (.020, .010), (.022, .024), (.012, .042), (0, .046)], (x + dx, -.34, z - .008), (0, 0, 1), k, 14)
    g.prism([(-.62, .98), (-.62, 1.12), (-.72, 1.17), (-.86, 1.14), (-.90, .98)], .27, .278, blue, .002)
    for i, y in enumerate((-.66, -.74)): g.tube([(.29 + i * .015, -.78, 1.0), (.30 + i * .015, y - .03, 1.12), (.31 + i * .015, y, 1.24)], .006, steel, 6); g.lathe([(0, 0), (.015, .008), (.015, .022), (0, .032)], (.31 + i * .015, y, 1.23), (0, 0, 1), (red, black)[i], 10)
    # sedile
    sy = -.80
    g.box((0, sy + .02, .985), (.26, .30, .03), iron)
    for sx in (-1, 1):
        g.ring((sx * .11, sy - .12, 1.025), (0, 0, 1), .028, .005, steel, 14, 5); g.ring((sx * .11, sy - .12, 1.04), (0, 0, 1), .028, .005, steel, 14, 5)
        g.tube([(sx * .10, sy + .14, 1.0), (sx * .13, sy + .02, 1.04), (sx * .13, sy - .16, 1.05)], .010, iron, 6)
    cushion = lambda w, d, zc, h, yc: [[(x, yc + y, zc + dz) for x, y in rrect(w - i, d - i, .09, 5)] for dz, i in ((-h / 2, .06), (-h * .35, .012), (0, 0), (h * .3, .014), (h * .46, .06), (h * .44, .16))]
    g.loft(cushion(.48, .44, 1.085, .09, sy), M['seat']); g.ring((0, sy, 1.0), (0, 0, 1), .001, .001, black, 3, 3)
    B = []
    for d, i in ((-.045, .05), (-.03, .008), (0, 0), (.02, .012), (.034, .05), (.030, .14)):
        B.append([(x, sy - .235 - .05 * (z / .17) - .35 * max(0, .02) + d + .10 * (x / .24) ** 2 * .6, 1.275 + z) for x, z in rrect(.46 - i, .33 - i, .08, 5)])
    g.loft(B, M['seat'])
    for sx in (-1, 1): g.box((sx * .10, sy - .245, 1.10), (.035, .012, .14), iron, .004, (-6, 0, 0))
    # --- parafanghi
    Rg = .785; th = lambda i, n: rad(12 + (146 - 12) * i / n)
    prof = [(.500, -.02), (.505, -.004), (.53, .004), (.70, .012), (.86, .004), (.893, -.004), (.905, -.022), (.905, -.050)]
    for sx in (-1, 1):
        P = lambda a, x, dr: (sx * x, AY + (Rg + dr) * cos(a), RZ + (Rg + dr) * sin(a))
        g.sheet([[P(th(i, 22), x, dr) for x, dr in prof] for i in range(23)], .006, blue)
        val = []
        for i in range(23):
            a = th(i, 22); y, z = Rg * cos(a), Rg * sin(a) - .015; zb = max(.13, -.75 * (y - .55)) if y > .3 else .13
            zb = min(zb, z - .01); val.append([(sx * .497, AY + y, RZ + z + (zb - z) * k) for k in (0, .5, 1)])
        g.sheet(val, .008, blue)
        g.tube([P(th(i, 22), .908, -.045) for i in range(23)], .009, white, 6, 1); g.tube([P(th(i, 22), .512, .004) for i in range(2, 21)], .007, white, 6, 1)
        for i in (4, 9, 14): a = th(i, 22); g.sheet([[P(a + da, x, .012 * (1 - abs(x - .7) / .2) + .008) for x in (.53, .7, .87)] for da in (-.018, 0, .018)], .008, blue)   # nervature
        for dy in (.20, -.08): g.box((sx * .487, AY + dy, 1.15), (.014, .05, .56), blue, .006)
        g.box((sx * .42, AY + .02, .885), (.16, .30, .02), blue)
        g.tube([(sx * .55, AY + .46, RZ + .66), (sx * .55, AY + .44, RZ + .86), (sx * .55, AY + .30, RZ + .93), (sx * .55, AY + .14, RZ + .90), (sx * .55, AY + .13, RZ + .77)], .011, chrome, 8)
        a = rad(127); c = P(a, .70, .02)
        # motivo dipinto e catarifrangenti sulla parte che guarda indietro
        aa, bb = rad(118), rad(140); q0, q1 = V(P(bb, .70, .017)), V(P(aa, .70, .017)); g.decal(q0 + V((-.09, 0, 0)), (.18, 0, 0), q1 - q0, dB, R(24, 408, 232, 616), 1, 4, lambda u, v: V((0, -.55, .83)) * .030 * 4 * v * (1 - v))
        c = P(rad(141), .60, .02); g.box(c, (.09, .05, .06), black, .01, (-40, 0, 0)); g.lathe([(.022, 0), (.020, .008), (0, .011)], V(c) + V((-.02, -.018, .010)), (0, -.8, .6), red, 14); g.lathe([(.022, 0), (.020, .008), (0, .011)], V(c) + V((.024, -.018, .010)), (0, -.8, .6), yellow, 14)
        # fari di lavoro anteriori sul parafango
        c = V(P(rad(48), .80, .04)); g.box(c, (.02, .05, .05), black); g.lathe([(.03, -.05), (.05, -.02), (.052, .03), (.046, .034)], c + V((0, .02, .03)), (0, 1, 0), black, 18); g.lathe([(.046, .030), (.028, .040), (0, .043)], c + V((0, .02, .03)), (0, 1, 0), lens, 18)
        # casse audio, coni verso il retro
        bc = V((sx * .70, AY - .06, RZ + Rg + .17)); g.box(bc, (.34, .25, .30), black, .012)
        for dx in (-1, 1):
            for dz in (-1, 1): g.box(bc + V((dx * .16, -.115, dz * .14)), (.034, .034, .034), chrome, .008)
        for dx, dz, r in ((-.075, -.03, .068), (.075, -.03, .068), (-.075, .095, .030), (.075, .095, .030)):
            c = bc + V((dx, -.126, dz)); g.lathe([(r + .010, 0), (r + .010, .006), (r, .010), (r * .92, .004), (r * .45, -.018), (r * .40, -.006), (0, .004)], c, (0, -1, 0), chrome if r < .05 else steel, 20); g.lathe([(r * .90, .003), (r * .42, -.012), (r * .38, .0), (0, .008)], c, (0, -1, 0), M['rubber'], 20)
        g.decal(bc + V((.155 * 1, .1275, -.12)), (-.31, 0, 0), (0, 0, .06), dBk, R(0, 640, 640, 768)); g.box(bc + V((0, 0, -.155)), (.30, .20, .02), iron)
        # specchi
        g.tube([(sx * .24, .10, 1.30), (sx * .36, .24, 1.45), (sx * .50, .46, 1.60)], .007, chrome, 7); g.lathe([(.02, 0), (.065, .012), (.070, .024), (.064, .026)], (sx * .50, .48, 1.62), (0, -1, 0), chrome, 20)
        # nappe
        for i, (x, a, L) in enumerate(((.893, 40, .17), (.893, 62, .15), (.893, 100, .15), (.893, 122, .17))): p = P(rad(a), x + .025, -.03); g.tassel(p, L, (red, M['green'], M['pink'], yellow)[(i + (sx > 0)) % 4], yellow, .020)
        g.tassel((sx * .50, .465, 1.555), .20, black, red, .018); g.tassel((sx * .505, 1.70, .955), .19, M['pink'] if sx > 0 else M['green'], yellow, .022)
    g.decal((-.56, -1.62, .87), (.22, 0, 0), (0, 0, .055), dBk, R(0, 256, 512, 384)); g.box((-.45, -1.60, .8975), (.235, .03, .068), black, .004); g.box((-.45, -1.53, .93), (.03, .16, .012), black)
    g.decal((.13, 1.7575, .50), (-.26, 0, 0), (0, 0, .065), dBk, R(0, 256, 512, 384)); g.box((0, 1.7505, .5325), (.275, .012, .078), black, .003)
    # batteria e cassetta attrezzi
    g.box((-.36, .43, .64), (.19, .26, .20), black, .010); g.box((-.36, .43, .745), (.20, .27, .02), black, .006); g.box((-.36, .43, .52), (.21, .28, .014), iron); g.box((-.36, .43, .70), (.196, .02, .22), steel, .003)
    for y, m in ((.36, red), (.50, black)): g.cyl((-.36, y, .75), (-.36, y, .775), .012, steel, 10); g.tube([(-.36, y, .775), (-.30, y, .82), (-.20, y, .80)], .006, m, 6)
    g.box((.37, .44, .635), (.17, .28, .16), blue, .012); g.box((.37, .44, .72), (.18, .29, .014), blue, .004); g.box((.458, .44, .69), (.01, .03, .04), chrome); g.box((.33, .44, .545), (.20, .22, .014), iron)
    # --- attacco a tre punti, presa di forza, gancio
    for sx in (-1, 1):
        g.tube([(sx * .24, -1.00, .42), (sx * .30, -1.35, .42), (sx * .37, HY + .03, HZ)], .03, iron, 8, 3, (1, .38)); g.lathe([(.036, -.016), (.040, 0), (.036, .016), (.016, .016), (.016, -.016)], (sx * .37, HY, HZ), (1, 0, 0), steel, 16, True)
        g.cyl((sx * .19, -1.0, .42), (sx * .27, -1.0, .42), .034, steel); g.box((sx * .20, -1.0, .50), (.03, .10, .20), cast)
        g.tube([(sx * .20, -1.10, .97), (sx * .28, -1.26, .99), (sx * .315, -1.42, .95)], .026, cast, 8, 3, (1, .6)); g.cyl((sx * .29, -1.42, .95), (sx * .345, -1.42, .95), .014, steel, 10)
        g.tube([(sx * .315, -1.42, .95), (sx * .325, -1.44, .44)], .011, steel, 8, 1); g.cyl((sx * .317, -1.424, .84), (sx * .321, -1.432, .62), .019, iron, 10)
        g.tube([(sx * .19, -1.22, .50), (sx * .27, -1.38, .43), (sx * .33, -1.55, .435)], .007, steel, 5, 2)
    g.cyl((-.24, -1.10, .97), (.24, -1.10, .97), .032, steel); g.box((0, -1.25, .86), (.10, .06, .12), cast, .01)
    g.tube([(0, -1.27, .86), (0, -1.68, .83)], .014, steel, 8, 1); g.cyl((0, -1.36, .853), (0, -1.58, .838), .024, iron, 10); g.lathe([(.03, -.014), (.034, 0), (.03, .014), (.014, .014), (.014, -.014)], (0, -1.70, .83), (1, 0, 0), steel, 14, True)
    g.tube([(-.02, -1.47, .87), (0, -1.47, .895), (.02, -1.47, .87)], .006, steel, 6)
    g.lathe([(.06, 0), (.06, .012), (.03, .02), (.018, .03), (.018, .10), (.014, .105)], (0, -1.24, .62), (0, -1, 0), steel, 14); g.prism([(-1.24, .70), (-1.38, .69), (-1.38, .68), (-1.24, .69)], -.08, .08, yellow, .003)
    g.box((0, -1.30, .40), (.09, .55, .028), iron); g.box((0, -1.02, .43), (.20, .08, .10), cast); g.box((0, -1.585, .435), (.09, .07, .02), iron); g.box((0, -1.555, .418), (.09, .02, .05), iron); g.cyl((0, -1.59, .38), (0, -1.59, .47), .013, steel, 10); g.ring((0, -1.59, .485), (1, 0, 0), .016, .004, steel, 12, 5)
    body = g.obj(.85)

    # --- volante (asse locale z = piantone)
    w = G('steering_wheel', sc); w.ring(sc, sa, .195, .0125, black, 36, 8)
    w.lathe([(.034, -.02), (.034, .008), (.026, .016)], sc, sa, black, 18)
    u, v, _ = basis(sa)
    for i in range(3): a = TAU * i / 3 + pi / 2 * 3; d = u * cos(a) + v * sin(a); w.tube([sc + d * .02 - sa * .004, sc + d * .11 - sa * .012, sc + d * .19], .008, chrome, 6)
    p = sc + (u * cos(2.4) + v * sin(2.4)) * .195; w.lathe([(.010, 0), (.018, .02), (.018, .04), (.008, .052)], p, sa, red, 12)
    sw = w.obj()
    # ruota posteriore destra
    x = .725; c = (x, AY, RZ); r = G('wheel_rr', c); tyre(r, c, .655, .345, .375, M['rubber'], seg=58, crown=.05)
    r.lathe([(.395, .150), (.398, .138), (.375, .132), (.36, .10), (.345, .07), (.345, -.07), (.36, -.10), (.375, -.132), (.398, -.138), (.395, -.150), (.36, -.142), (.335, -.08), (.335, .08), (.36, .142)], c, (1, 0, 0), white, 40, True)
    r.lathe([(.345, -.045), (.345, -.03), (.30, .0), (.24, .025), (.17, .03), (.155, .012), (.10, .010), (.10, -.004), (.15, -.004), (.17, .015), (.24, .010), (.30, -.015), (.335, -.045)], c, (1, 0, 0), white, 40, True)
    r.lathe([(.115, -.12), (.115, .012), (.10, .024), (.07, .03), (.065, .07), (.05, .078)], c, (1, 0, 0), M['cast'], 24); r.bolts((x + .012, AY, RZ), (1, 0, 0), .135, 8, steel, .013, .02)
    r.bolts((x + .016, AY, RZ), (1, 0, 0), .285, 8, steel, .012, .02, .2)
    for i in range(8):
        a = TAU * i / 8 + .2; r.box((x + .0, AY + cos(a) * .325, RZ + sin(a) * .325), (.05, .05, .012), white, .004, (math.degrees(a) + 90, 0, 0))
    nl = 21
    for sx in (-1, 1):
        for i in range(nl):
            a0 = TAU * (i + (.5 if sx > 0 else 0)) / nl; L = []
            for t, lx, r0, r1, wd in ((0, -.012, .635, .698, .036), (.35, .05, .635, .698, .038), (.75, .115, .63, .692, .044), (1, .158, .60, .675, .052), (1.06, .174, .56, .622, .050)):
                a = a0 + t * .30; q = lambda rr, dw: (x + sx * lx, AY + rr * cos(a + dw / rr), RZ + rr * sin(a + dw / rr)); L.append([q(r0, -wd * .72), q(r1, -wd / 2), q(r1, wd / 2), q(r0, wd * .72)])
            r.loft(L, M['rubber'])
    rr = r.obj()
    # ruota anteriore destra
    x2 = .66; c = (x2, FY, FZ); r = G('wheel_fr', c); tyre(r, c, FZ, .165, .205, M['rubber'], 3, 46)
    r.lathe([(.222, .072), (.224, .064), (.205, .060), (.19, .04), (.185, -.04), (.205, -.060), (.224, -.064), (.222, -.072), (.195, -.066), (.175, -.03), (.175, .03), (.195, .066)], c, (1, 0, 0), white, 36, True)
    r.lathe([(.185, .0), (.185, .012), (.15, .028), (.11, .040), (.085, .040), (.085, .028), (.11, .028), (.15, .016), (.178, .0)], c, (1, 0, 0), white, 36, True)
    r.lathe([(.05, -.10), (.055, -.06), (.095, -.01), (.095, .034), (.06, .044), (.052, .09), (.042, .10)], c, (1, 0, 0), M['cast'], 20); r.bolts((x2 + .034, FY, FZ), (1, 0, 0), .078, 6, steel, .010, .02)
    fr = r.obj()
    bake([body, sw], 'tractor_body', res); bake([rr, fr], 'tractor_wheels', res, normal=False)
    for o in (rr, fr, sw): parent_to(o, body)
    twin(rr, 'wheel_rl', (-.725, AY, RZ), body); twin(fr, 'wheel_fl', (-.66, FY, FZ), body)
    # il volante gira attorno al proprio asse locale (Y in glTF)
    q = V((0, 0, 1)).rotation_difference(V((0, -sa.y, sa.z))); sw.data.transform(q.to_matrix().to_4x4().inverted()); sw.rotation_mode = 'QUATERNION'; sw.rotation_quaternion = q
    empty('seat', (0, sy + .02, 1.12), body); empty('hitch', (HX, HY, HZ), body); empty('exhaust_tip', (.335, 1.06, 2.07), body)
    return body


# ---------------------------------------------------------------- attrezzi (coordinate da terra, origine sul punto di attacco)
HZ = .45


def at_hitch(o):
    """Porta l'origine sul punto di attacco dopo la cottura (a terra = -0.45)."""
    o.location = (0, 0, 0); return o


def coil(g, a, b, r, m, n=6, seg=10):
    a, b = V(a), V(b); L = (b - a).length; g.lathe([(r * (1 if i % 2 else .72), L * i / (2 * n)) for i in range(2 * n + 1)], a, b - a, m, seg)


def headstock(g, m, steel, yb, zb):
    """Castello a tre punti: perni bassi a x=+-.37, perno alto a 0.83 da terra."""
    for sx in (-1, 1):
        for d in (-.028, .028): g.prism([(.03, .42), (.03, .48), (-.10, .52), (yb + .02, zb + .06), (yb + .02, zb - .05), (-.08, .41)], sx * .37 + d - .005, sx * .37 + d + .005, m, .002)
        g.cyl((sx * .37 - .045, 0, HZ), (sx * .37 + .045, 0, HZ), .013, steel, 10)
        g.tube([(sx * .37, yb, zb + .02), (sx * .20, yb * .6, .72), (sx * .025, 0, .85)], .022, m, 8, 1, (.35, 1)); g.tube([(sx * .025, -.01, .84), (sx * .06, yb - .72, zb + .04)], .020, m, 8, 1, (.35, 1))
    g.cyl((-.045, 0, .83), (.045, 0, .83), .012, steel, 10)


def cultivator(res):
    M = lib(); st, wn = M['steel'], M['worn']; ox = mat('oxide', (.27, .045, .022), .6, dust=.7, wear=.6, rust=.25, z0=-.1)
    spr = mat('springs', (.015, .02, .03), .45, dust=.5, rust=.2)
    g = G('cultivator', (0, 0, HZ)); W = 1.05; rows = (-.42, -.86); z = .64
    for y in rows + (-1.12,): g.box((0, y, z), (2 * W, .065, .065), ox, .008)
    for x in (-1.02, -.50, .50, 1.02): g.box((x, -.77, z + .042), (.055, .78, .020), ox, .004)
    headstock(g, ox, st, rows[0], z)
    for i in range(9):
        x = -.94 + .235 * i; y = rows[i % 2]
        for d in (-.026, .026): g.prism([(y + .045, z - .045), (y + .045, z + .05), (y - .02, z + .13), (y - .06, z + .13), (y - .15, z + .02), (y - .15, z - .045)], x + d - .004, x + d + .004, ox, .002)
        g.tube([(x, y - .10, z + .02), (x, y - .19, z - .06), (x, y - .245, z - .22), (x, y - .21, z - .40), (x, y - .11, z - .55), (x, y - .035, z - .605)], .022, ox, 8, 3, (1, .5)); g.cyl((x - .036, y - .11, z), (x + .036, y - .11, z), .012, st, 8)
        for d in (-.045, .045): coil(g, (x + d, y - .13, z + .10), (x + d, y + .10, z + .115), .017, spr, 6, 9); g.tube([(x + d, y - .16, z + .098), (x + d, y + .14, z + .117)], .0055, st, 4, 1)
        g.box((x, y - .145, z + .098), (.12, .012, .03), ox, .003); g.box((x, y + .11, z + .115), (.12, .012, .03), ox, .003); g.tube([(x, y + .11, z + .11), (x, y + .035, z + .03)], .008, st, 4, 1)
        sh = []
        for t, w in ((0, .004), (.18, .030), (.5, .038), (.82, .030), (1, .004)):
            c = V((x, y - .107 + .155 * t - .02 * sin(pi * t), z - .46 - .185 * t)); sh.append([c + V((k * w, -.012 * abs(k), 0)) for k in (-1, 0, 1)])
        g.sheet(sh, .009, wn)
        for dy, dz in ((-.055, -.53), (-.078, -.50)): g.bolts((x, y + dy, z + dz), (0, .8, -.5), 0, 1, st, .010, .012)
    for sx in (-1, 1): g.tube([(sx * .78, -1.1, .62), (sx * .78, -1.14, .30), (sx * .78, -1.12, .02)], .014, ox, 6, 1); g.box((sx * .78, -1.12, .012), (.10, .10, .012), ox, .003)
    o = g.obj(); bake([o], 'cultivator', res); return at_hitch(o)


def seed_drill(res):
    M = lib(); st, wn = M['steel'], M['worn']
    f = 'font-family="Gurmukhi MN" font-weight="bold" text-anchor="middle"'
    art = svg('sd', f'''<text x="512" y="135" font-size="120" {f} fill="#f3e3a0">ਕਿਸਾਨ ਬੀਜ ਡਰਿੱਲ</text>
      {''.join(f'<path d="M{x} 100 l26 -40 l26 40 l-26 40z" fill="#e9b01c"/>' for x in (20,90,880,950))}
      <rect y="256" width="1024" height="64" fill="#e9b01c"/>{''.join(f'<path d="M{x} 320 l32 -58 l32 58z" fill="#a51d16"/>' for x in range(0,1024,64))}''')
    gr = mat('sd_green', (.015, .16, .045), .4, dust=.65, wear=.5, wearcol=(.12, .07, .05)); gd = mat('sd_decal', (.015, .16, .045), .4, dust=.65, wear=.5, wearcol=(.12, .07, .05), img=art); DENSITY['sd_decal'] = 2.
    ox = mat('oxide', (.27, .045, .022), .6, dust=.7, wear=.6, rust=.25, z0=-.1); hose = mat('hose', (.24, .24, .22), .5, dust=.6)
    g = G('seed_drill', (0, 0, HZ)); W = .98; z = .58; rows = (-.42, -.84)
    for y in rows + (-1.18,): g.box((0, y, z), (2 * W, .06, .06), ox, .008)
    for x in (-.95, -.46, .46, .95): g.box((x, -.80, z + .038), (.05, .82, .018), ox, .004)
    headstock(g, ox, st, rows[0], z)
    # tramoggia con coperchio
    hop = [(-.56, 1.30), (-1.12, 1.30), (-1.12, 1.10), (-.98, .90), (-.72, .90), (-.56, 1.06)]
    g.prism(hop, -.93, .93, gr, .012); g.prism([(-.53, 1.30), (-.53, 1.318), (-.84, 1.355), (-1.15, 1.318), (-1.15, 1.30)], -.95, .95, gr, .006)
    for x in (-.935, .935): g.prism([(p[0] + (.012 if p[0] > -.8 else -.012), p[1]) for p in hop], x - .010, x + .010, gr, .003)
    for x in (-.6, 0, .6): g.box((x, -.545, 1.285), (.05, .02, .05), M['chrome'], .005); g.box((x, -1.14, 1.325), (.10, .03, .012), st, .003)
    top = (0, 1 - 200 / 1024, 1, 1)
    g.decal((.90, -.5575, 1.10), (-1.80, 0, 0), (0, 0, .17), gd, top); g.decal((-.90, -1.1225, 1.115), (1.80, 0, 0), (0, 0, .17), gd, top)
    g.decal((-.90, -1.153, 1.300), (1.80, 0, 0), (0, 0, .018), gd, (0, 1 - 320 / 1024, 1, 1 - 256 / 1024))
    for sx in (-1, 1):
        for x, y in ((.90, -.70), (.90, -1.0), (.30, -.85)): g.box((sx * x, y, .76), (.03, .05, .34), ox, .005)
    g.cyl((-1.06, -.86, .875), (.98, -.86, .875), .012, st, 10)
    for i in range(9):
        x = -.80 + .20 * i; y = rows[i % 2]
        g.box((x, -.86, .885), (.075, .10, .07), M['cast'], .010); g.lathe([(.022, -.05), (.030, 0)], (x, -.86, .86), (0, 0, 1), M['black'], 12)
        a, b = V((x, -.86, .83)), V((x, y - .115, .30)); P = smooth_path([a, a + V((0, 0, -.12)), (a + b) / 2 + V((0, -.03, 0)), b + V((0, 0, .10)), b], 3)
        g.tube(P, lambda t: .0165 + (.0022 if int(round(t * (len(P) - 1))) % 2 else 0), hose, 9, 1)
        g.tube([(x, y - .01, z + .03), (x, y - .05, z - .02), (x, y - .075, .36), (x, y - .06, .16), (x, y - .02, .03)], .019, ox, 8, 3, (1, .5)); g.box((x, y - .005, z), (.055, .085, .09), ox, .005)
        g.prism([(y + .035, .0), (y - .05, .015), (y - .10, .05), (y - .13, .30), (y - .09, .30), (y - .055, .12), (y, .06)], x - .018, x + .018, wn, .005)
        g.box((x, y - .11, .30), (.05, .05, .05), ox, .008)
    # pedana posteriore e corrimano
    g.box((0, -1.30, .50), (1.7, .20, .022), mat('plank', (.20, .13, .07), .8, dust=.7), .004)
    for sx in (-1, 1): g.box((sx * .7, -1.24, .53), (.04, .22, .03), ox, .004); g.tube([(sx * .88, -1.10, 1.12), (sx * .88, -1.24, 1.26), (sx * .5, -1.26, 1.38), (0, -1.26, 1.38)], .012, ox, 7)
    # trasmissione: carter della catena, braccio della ruota
    wc = V((-1.12, -.50, .215)); g.prism([(-.52, .22), (-.46, .24), (-.80, .90), (-.88, .93), (-.93, .87), (-.90, .82)], -1.045, -1.02, gr, .006)
    g.tube([(-1.0, -.42, z), (-1.0, -.46, .40), (-1.0, -.50, .215)], .020, ox, 8, 1); g.cyl((-1.0, -.50, .215), (-1.17, -.50, .215), .014, st, 10)
    g.lathe([(.045, 0), (.045, .012), (.012, .013)], (-1.045, -.86, .875), (-1, 0, 0), st, 14)
    o = g.obj()
    w = G('seed_drill_wheel', wc); w.lathe([(.190, -.035), (.190, .035), (.180, .035), (.180, -.035)], wc, (1, 0, 0), wn, 30, True); w.lathe([(.035, -.05), (.035, .05)], wc, (1, 0, 0), ox, 14)
    for i in range(12):
        a = TAU * i / 12; d = V((0, cos(a), sin(a))); w.box(wc + d * .202, (.070, .030, .010), wn, .002, (math.degrees(a), 0, 0))
        if i % 2: w.tube([wc + d * .03, wc + d * .182], .009, ox, 6, 1)
    w = w.obj(); bake([o, w], 'seed_drill', res); parent_to(w, o); return at_hitch(o)


def grain_mat():
    """Tessera 512 px (0,4 m) di chicchi di grano con normal map."""
    import numpy as np
    n = 512; r = np.random.default_rng(4); H = np.zeros((n, n), 'f4'); C = np.ones((n, n, 3), 'f4') * np.array((.20, .11, .04), 'f4')
    cols = np.array([(.62, .40, .16), (.54, .32, .11), (.70, .48, .22), (.46, .26, .09)], 'f4'); yy, xx = np.mgrid[-9:10, -9:10].astype('f4')
    for k in range(13000):
        a = r.uniform(0, pi); u = xx * cos(a) + yy * sin(a); v = -xx * sin(a) + yy * cos(a); L, w = r.uniform(5.5, 7.5), r.uniform(2.5, 3.3)
        q = 1 - (u / L) ** 2 - (v / w) ** 2; h = np.sqrt(np.clip(q, 0, 1)) * .8 + k / 13000 * 1.4 - np.exp(-(v / .5) ** 2) * .15
        ii = np.ix_((np.arange(19) + r.integers(n)) % n, (np.arange(19) + r.integers(n)) % n); t = (q > 0) & (h > H[ii] - .5)
        c = cols[r.integers(4)] * r.uniform(.8, 1.12); s = (.55 + .45 * np.sqrt(np.clip(q, 0, 1)) - np.exp(-(v / .55) ** 2) * .22)[..., None]
        H[ii] = np.where(t, h, H[ii]); C[ii] = np.where(t[..., None], c * s, C[ii])
    gx, gy = np.roll(H, -1, 1) - np.roll(H, 1, 1), np.roll(H, -1, 0) - np.roll(H, 1, 0); N = np.dstack((-gx, -gy, np.full_like(H, 1.3))); N /= np.linalg.norm(N, axis=2, keepdims=True)
    m = bpy.data.materials.new('grain'); m.use_nodes = True; KEEP.add('grain'); nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .75
    for nm, px in (('grain_col', np.where(C <= .0031308, C * 12.92, 1.055 * C ** (1 / 2.4) - .055)), ('grain_nor', N * .5 + .5)):
        i = bpy.data.images.new(nm, n, n); i.colorspace_settings.name = 'sRGB' if nm == 'grain_col' else 'Non-Color'
        i.pixels.foreach_set(np.dstack((px, np.ones((n, n)))).astype('f4').ravel()); i.pack(); t = nt.nodes.new('ShaderNodeTexImage'); t.image = i
        if nm == 'grain_col': nt.links.new(t.outputs[0], b.inputs['Base Color'])
        else: k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], b.inputs['Normal'])
    return m


def trolley(res):
    M = lib(); st, ir, rub, wh = M['steel'], M['iron'], M['rubber'], M['white']
    fl = lambda x, y, r, c, k=8, c2='#f4c224': f'<g transform="translate({x} {y})">' + ''.join(f'<ellipse cy="{-r*.62}" rx="{r*.24}" ry="{r*.40}" fill="{c}" transform="rotate({360*i/k})"/>' for i in range(k)) + f'<circle r="{r*.26}" fill="{c2}"/></g>'
    leaf = lambda x, y, a: f'<path transform="translate({x} {y}) rotate({a})" d="M0 0 C14 -22 44 -26 70 0 C44 26 14 22 0 0Z" fill="#1d7a3a"/>'
    f = 'font-family="Gurmukhi MN" font-weight="bold" text-anchor="middle"'
    def pan(x, y, bg, bd, c):
        o = f'<g transform="translate({x} {y})"><rect width="512" height="288" fill="{bd}"/>' + ''.join(f'<path d="M{i} 2 l16 18 l16 -18z M{i} 286 l16 -18 l16 18z" fill="#f4efe0"/>' for i in range(0, 512, 32))
        o += f'<rect x="24" y="24" width="464" height="240" rx="10" fill="{bg}"/><rect x="34" y="34" width="444" height="220" rx="8" fill="none" stroke="#f4c224" stroke-width="5"/>'
        o += '<path d="M80 214 Q170 120 256 150 T432 78" fill="none" stroke="#1d7a3a" stroke-width="7"/><path d="M80 78 Q170 170 256 150 T432 214" fill="none" stroke="#1d7a3a" stroke-width="7"/>'
        o += ''.join(leaf(*q) for q in ((130, 160, -100), (180, 135, 60), (330, 140, -70), (370, 112, 40), (130, 125, 100), (330, 160, 60), (375, 185, -50), (180, 160, -50)))
        return o + fl(256, 146, 84, c, 12) + ''.join(fl(a, b, 44, '#f4efe0', 8, c) for a in (92, 420) for b in (82, 208)) + '</g>'
    art = svg('tl', pan(0, 0, '#123f8c', '#b3201a', '#e0562a') + pan(512, 0, '#8f1717', '#12539c', '#f08bb0') + f'''
      <rect y="288" width="1024" height="300" fill="#e8a417"/><rect x="14" y="302" width="996" height="272" fill="none" stroke="#8f1717" stroke-width="12"/><text x="512" y="420" font-size="118" font-family="Georgia" font-weight="bold" text-anchor="middle" fill="#8f1717">HORN PLEASE</text>
      <text x="512" y="536" font-size="92" {f} fill="#123f8c">ਚੜ੍ਹਦੀ ਕਲਾ</text>{fl(110,500,60,'#c22318')}{fl(914,500,60,'#c22318')}
      <rect y="588" width="1024" height="290" fill="#123f8c"/><rect x="14" y="602" width="996" height="262" fill="none" stroke="#f4c224" stroke-width="10"/><text x="512" y="790" font-size="170" {f} fill="#f4e9c0">ਵਾਹਿਗੁਰੂ</text>{fl(130,735,80,'#e0562a',10)}{fl(894,735,80,'#e0562a',10)}
      <rect y="878" width="1024" height="72" fill="#f4c224"/>{''.join(f'<path d="M{x} 914 l32 -30 l32 30 l-32 30z" fill="#b3201a"/><circle cx="{x+32}" cy="914" r="10" fill="#f4efe0"/><path d="M{x+44} 880 l20 26 l20 -26z M{x+44} 948 l20 -26 l20 26z" fill="#1d7a3a"/>' for x in range(0,1024,64))}''')
    R = lambda x0, y0, x1, y1: (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)
    kw = dict(dust=.75, wear=.75, wearcol=(.12, .07, .045), grime=.8, z0=.55)
    da = mat('tr_art', (.5, .5, .5), .45, img=art, **kw); fr = mat('tr_frame', (.40, .05, .03), .45, **kw); inn = mat('tr_in', (.16, .15, .14), .55, .4, dust=.6, rust=.7, wear=.5, wearcol=(.35, .33, .30))
    ch = mat('tr_chassis', (.14, .025, .018), .6, dust=.75, rust=.45, wear=.3)
    DENSITY.update(tr_in=.55, tr_chassis=.7, tr_frame=.8)
    g, d = G('trolley', (0, 0, HZ)), G('trolley_art', (0, 0, HZ)); Y0, Y1, W, F, T = -1.15, -4.55, .95, .98, 1.70
    # cassone
    g.box((0, (Y0 + Y1) / 2, F - .015), (2 * W - .02, Y0 - Y1 - .02, .03), inn, .003)
    bays = [Y0 - .02 - (Y0 - Y1 - .04) * i / 3 for i in range(4)]
    for sx in (-1, 1):
        g.box((sx * (W - .020), (Y0 + Y1) / 2, (F + T) / 2), (.012, Y0 - Y1 - .02, T - F), inn, .002)
        for z in (F - .02, T): g.box((sx * W, (Y0 + Y1) / 2, z), (.07, Y0 - Y1 + .04, .07), fr, .010)
        g.box((sx * (W + .006), (Y0 + Y1) / 2, F + .10), (.04, Y0 - Y1, .03), fr, .005)
        for y in bays: g.box((sx * (W + .006), y, (F + T) / 2), (.055, .06, T - F), fr, .008)
        for i in range(3):
            y0, y1 = bays[i] - .03, bays[i + 1] + .03; ya, yb = (y0, y1) if sx < 0 else (y1, y0)
            d.decal((sx * (W - .008), ya, F + .115), (0, yb - ya, 0), (0, 0, T - F - .15), da, R(0, 0, 512, 288) if i % 2 == 0 else R(512, 0, 1024, 288))
        ya, yb = (Y0, Y1) if sx < 0 else (Y1, Y0); d.decal((sx * (W + .037), ya, F - .052), (0, yb - ya, 0), (0, 0, .064), da, R(0, 878, 1024, 950))
        for i in range(8): g.bolts((sx * W, Y0 - .1 - i * .456, F - .055), (0, 0, -1), 0, 1, st, .012, .035)
        for y in (bays[1], bays[2]): g.ring((sx * (W + .045), y, F + .02), (sx, 0, 0), .028, .006, st, 14, 5)   # anelli per le funi
    for y, uvr, s, tt in ((Y0, R(0, 588, 1024, 878), 1, T + .16), (Y1, R(0, 288, 1024, 588), -1, T)):
        g.box((0, y - s * .02, (F + tt) / 2), (2 * W - .03, .012, tt - F), inn, .002)
        for z in (F - .02, tt): g.box((0, y, z), (2 * W + .06, .06, .07), fr, .010)
        for x in (-W, W): g.box((x, y, (F + tt) / 2), (.07, .07, tt - F), fr, .010)
        d.decal((s * (W - .04), y - s * .006, F + .02), (-s * (2 * W - .08), 0, 0), (0, 0, tt - F - .06), da, uvr)
    for sx in (-1, 1):
        g.cyl((sx * .93, Y1 - .05, T - .02), (sx * .93, Y1 - .05, T + .07), .012, st, 8); g.box((sx * .70, Y1 - .035, F), (.12, .03, .09), st, .006); g.box((sx * .93, Y1 - .05, F + .42), (.05, .03, .12), st, .006)
        g.box((sx * .72, Y1 - .03, .86), (.18, .05, .09), M['black'], .01)
        for i, k in enumerate((M['red'], M['yellow'])): g.lathe([(.035, 0), (.032, .012), (0, .016)], (sx * (.68 + i * .08), Y1 - .055, .86), (0, -1, 0), k, 16)
        g.tassel((sx * .97, Y1 - .05, T - .03), .24, M['black'], M['red'], .026); g.tassel((sx * .97, Y0 + .05, T + .12), .24, M['pink'], M['yellow'], .024)
    # telaio
    for sx in (-1, 1): g.box((sx * .40, (Y0 + Y1) / 2, .885), (.07, 3.36, .13), ch, .008)
    for i in range(7): g.box((0, Y0 - .10 - i * .533, .935), (1.80, .06, .05), ch, .006)
    for sx in (-1, 1):
        g.tube([(sx * .40, Y0 - .45, .86), (sx * .38, Y0 + .02, .80), (sx * .05, -.16, .47)], .042, ch, 8, 1, (1, .75))
        y0 = -3.10
        g.box((sx * .53, y0, .72), (.05, .22, .26), ch, .012); g.cyl((sx * .38, y0, .66), (sx * .60, y0, .66), .035, st)
        for k, L in enumerate((.98, .84, .68, .50, .32)): g.sheet([[(sx * .53 + dx, y0 + L / 2 * t, .57 - .016 * k + .06 * t * t * (L / .98) ** 2) for t in (-1, -.5, 0, .5, 1)] for dx in (-.032, .032)], .011, ir)
        for t in (-.09, .09): g.box((sx * .53, y0 + t, .55), (.09, .018, .15), st, .004)
    g.tube([(-.30, -.55, .60), (.30, -.55, .60)], .025, ch, 8, 1); g.box((0, -.13, .455), (.12, .16, .05), ch, .010); g.lathe([(.040, -.018), (.058, -.018), (.058, .018), (.040, .018)], (0, 0, HZ), (0, 0, 1), st, 18, True)
    g.tube([(.10, -.42, .56), (.12, -.42, .02)], .022, ch, 8, 1); g.box((.12, -.42, .012), (.12, .12, .016), ch, .004); g.tube([(.10, -.42, .60), (.10, -.42, .72), (.17, -.42, .73)], .009, st, 6, 1)
    wy = (-2.64, -3.56); wr = .42
    for y in wy:
        g.box((0, y, wr), (1.28, .07, .07), ch, .010)
        for sx in (-1, 1): g.box((sx * .53, y, .50), (.09, .10, .12), ch, .01)
    for sx in (-1, 1): g.sheet([[(sx * x, -3.10 + 1.0 * t, .895) for x in (.62, .88)] for t in (-1, 0, 1)], .006, ch)
    c = (.75, wy[0], wr); w = G('trolley_wheel_fr', c); tyre(w, c, wr, .21, .255, rub, 4, 44)
    w.lathe([(.275, .085), (.276, .075), (.255, .070), (.235, .04), (.235, -.05), (.255, -.07), (.276, -.075), (.275, -.085), (.225, -.05), (.225, .04), (.25, .08)], c, (1, 0, 0), wh, 40, True)
    w.lathe([(.232, -.01), (.232, .005), (.18, .035), (.12, .042), (.10, .035), (.10, .022), (.12, .028), (.18, .02)], c, (1, 0, 0), wh, 40, True); w.lathe([(.05, -.10), (.09, -.04), (.09, .035), (.055, .05), (.05, .10), (.035, .108)], c, (1, 0, 0), M['cast'], 20); w.bolts((c[0] + .034, c[1], c[2]), (1, 0, 0), .115, 8, st, .012, .022)
    for i in range(8):
        a = TAU * i / 8 + .2; w.box((c[0] + .021, c[1] + cos(a) * .185, c[2] + sin(a) * .185), (.030, .05, .035), M['black'], .012, (math.degrees(a), 0, 0))
    o, a, w = g.obj(.75), d.obj(), w.obj(.72); w.hide_render = True
    bake([o], 'trolley', res, vis=[a]); bake([a], 'trolley_art', res, vis=[o]); w.hide_render = False; bake([w], 'trolley_wheel', res // 2)
    select([o, a]); bpy.ops.object.join(); parent_to(w, o)
    for n, sx, y in (('fl', -1, wy[0]), ('rr', 1, wy[1]), ('rl', -1, wy[1])): twin(w, 'trolley_wheel_' + n, (sx * .75, y, wr), o, sx < 0)
    # mucchio di grano
    gm = grain_mat(); h = G('trolley_grain', (0, 0, HZ)); nx, ny = 14, 24; import random; r = random.Random(2); P = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx * 2 - 1, j / ny * 2 - 1; e = max(0, 1 - abs(u) ** 2.2) ** .8 * max(0, 1 - abs(v) ** 4) ** .9
            z = 1.50 + .40 * e * (1 + .10 * sin(v * 5 + 1) + .06 * sin(u * 4 + v * 7)) + (r.uniform(-.008, .008) if e > 0 else 0); P.append((u * (W - .028), (Y0 + Y1) / 2 + v * 1.675, z))
    h.mesh(P, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], gm, uvs=[(p[0] / .4, p[1] / .4) for p in P], fix=False)
    h = h.obj(); h.data.uv_layers[0].name = 'UVMap'; parent_to(h, o); return at_hitch(o)


# ---------------------------------------------------------------- moto e bicicletta
def wire_wheel(name, c, r, w, rim, spokes, hub, M, rimm, tread=3, hubw=.04, drum=None):
    g = G(name, c); cx, cy, cz = c; tyre(g, c, r, w, rim, M['rubber'], tread, 48, crown=w * .16)
    g.lathe([(rim + .008, .36 * w), (rim, .33 * w), (rim - .012, .18 * w), (rim - .014, 0), (rim - .012, -.18 * w), (rim, -.33 * w), (rim + .008, -.36 * w), (rim + .004, 0)], c, (1, 0, 0), rimm, 48, True)
    g.lathe([(hub * 1.35, -hubw), (hub * 1.35, -hubw + .005), (hub * .7, -hubw + .010), (hub * .7, hubw - .010), (hub * 1.35, hubw - .005), (hub * 1.35, hubw)], c, (1, 0, 0), M['steel'], 18)
    if drum: g.lathe([(drum, -hubw * 1.2), (drum, hubw * .2), (drum * .8, hubw * .5), (.02, hubw * .6)], c, (1, 0, 0), M['worn'], 28)
    for i in range(spokes):
        a = TAU * i / spokes; s = 1 if i % 2 else -1; b = a + (1 if (i // 2) % 2 else -1) * .62; h = max(hub, (drum or 0) * .95) * 1.2
        p, q = V((cx + s * hubw * .9, cy + cos(b) * h, cz + sin(b) * h)), V((cx, cy + cos(a) * (rim - .010), cz + sin(a) * (rim - .010))); u, v, _ = basis(q - p); k = .0014 if tread == 2 else .0018
        g.loft([[e + (u * cos(TAU * j / 3) + v * sin(TAU * j / 3)) * k for j in range(3)] for e in (p, q)], M['chrome'], caps=False)
    return g


def guard(g, c, R, a0, a1, w, m, n=14, depth=.03, t=.003):
    """Parafango a sezione curva."""
    g.sheet([[(x * w / 2, c[1] + (R - depth * abs(x) ** 2.4) * cos(rad(a0 + (a1 - a0) * i / n)), c[2] + (R - depth * abs(x) ** 2.4) * sin(rad(a0 + (a1 - a0) * i / n))) for x in (-1, -.8, -.45, 0, .45, .8, 1)] for i in range(n + 1)], t, m)


def motorcycle(res):
    M = lib(); st, wn, cr, bk, rub, red, yel = (M[k] for k in 'steel worn chrome black rubber red yellow'.split()); lens = plain('headlight', (.72, .74, .72), .06, .35)
    art = svg('mc', '''<path d="M40 128 C120 20 380 24 480 110 C400 90 220 120 180 200 C130 220 50 200 40 128Z" fill="none" stroke="#d8a93a" stroke-width="7"/><path d="M58 130 C130 40 370 40 450 104" fill="none" stroke="#d8a93a" stroke-width="3"/>
      <g transform="translate(250 130)"><path d="M-70 0 L-22 -20 L0 -48 L22 -20 L70 0 L22 20 L0 48 L-22 20Z" fill="#d8a93a"/><circle r="16" fill="#8f1717"/></g>
      <rect y="256" width="512" height="128" fill="#e9e7df"/><rect x="6" y="262" width="500" height="116" fill="none" stroke="#111" stroke-width="5"/><text x="256" y="346" font-size="70" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 08 J 4713</text>''')
    R = lambda x0, y0, x1, y1: (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)
    gl = mat('gloss', (.008, .008, .009), .16, dust=.38, wear=.12); gd = mat('gloss_d', (.008, .008, .009), .16, dust=.38, wear=.12, img=art); DENSITY.update(gloss_d=2.4, gloss=1.2)
    al = mat('alu', (.42, .42, .41), .38, .85, dust=.6, grime=1.); seat = mat('mseat', (.075, .030, .014), .55, dust=.35)
    fc, rc = (0, .69, .325), (0, -.67, .325); g = G('motorcycle')
    # telaio
    hs0, hs1 = V((0, .405, .93)), V((0, .455, .78)); g.cyl(hs0, hs1, .030, bk)
    g.tube([hs1, (0, .40, .62), (0, .335, .40), (0, .30, .33)], .018, bk, 10); g.tube([hs0 + V((0, 0, -.03)), (0, .10, .84), (0, -.22, .78)], .018, bk, 10); g.tube([(0, -.22, .78), (0, -.24, .55), (0, -.20, .33)], .017, bk, 10)
    for sx in (-1, 1):
        g.tube([(sx * .02, -.20, .77), (sx * .11, -.34, .77), (sx * .125, -.60, .775), (sx * .11, -.90, .80)], .012, bk, 8); g.tube([(sx * .03, -.24, .45), (sx * .11, -.38, .60), (sx * .12, -.50, .77)], .011, bk, 8)
        g.tube([(sx * .06, -.22, .37), (sx * .105, -.40, .35), (sx * .11, -.70, .325)], .017, bk, 8)
        t, b = V((sx * .145, -.50, .765)), V((sx * .140, -.655, .36)); d = b - t; coil(g, t + d * .22, t + d * .80, .028, cr, 8, 12); g.cyl(t, t + d * .30, .025, gl, 12); g.cyl(t + d * .78, b, .018, st, 10)
        for p in (t, b): g.cyl(p - V((sx * .03, 0, 0)), p + V((sx * .018, 0, 0)), .016, st, 10)
        g.cyl((sx * .085, -.67, .325), (sx * .125, -.67, .325), .014, st, 8)
    # motore: carter, cilindro alettato, testata
    ell = lambda x, w, h, y, z, n=20: [(x, y + w / 2 * cos(TAU * i / n), z + h / 2 * sin(TAU * i / n)) for i in range(n)]
    g.loft([ell(x, w, h, .06, .37) for x, w, h in ((-.075, .40, .25), (-.06, .43, .28), (.06, .43, .28), (.075, .40, .25))], al)
    g.loft([ell(-x, w, h, .03, .365) for x, w, h in ((.075, .43, .205), (.115, .43, .20), (.13, .40, .175), (.133, .30, .10))], wn); g.loft([ell(x, w, h, .08, .375) for x, w, h in ((.075, .34, .23), (.105, .34, .22), (.12, .30, .18))], wn)
    g.lathe([(.055, 0), (.055, .012), (.04, .018)], (.12, .10, .36), (1, 0, 0), al, 20); g.bolts((-.128, .03, .365), (-1, 0, 0), 0, 1, st, .018, .014)
    for i in range(8): a = TAU * i / 8; g.bolts((-.124, .03 + cos(a) * .185, .365 + sin(a) * .078), (-1, 0, 0), 0, 1, st, .006, .008)
    ax = V((0, .10, 1)).normalized(); cb = V((0, .135, .50)); g.cyl(cb - ax * .03, cb + ax * .25, .058, al, 16)
    for i in range(12):
        c = cb + ax * i * .0195; w, l = (.165, .175) if i < 8 else (.180, .20)
        g.loft([[c + V((x, 0, 0)) + V((0, 1, -.10)) * y + ax * dz for x, y in rrect(w, l, .05, 3)] for dz in (-.0032, .0032)], al)
    g.box(cb + ax * .245, (.10, .15, .05), al, .015, (-5.7, 0, 0))
    for y in (-.045, .045): g.lathe([(.032, 0), (.032, .02), (.022, .03)], cb + ax * .262 + V((0, y, 0)), ax, cr, 14)
    for x in (.045, .068): g.tube([(x, .10, .47), (x + .01, .125, .72)], .009, cr, 6, 1)
    g.tube([(.055, .215, .70), (.07, .32, .69), (.095, .385, .58), (.12, .37, .40), (.14, .27, .265), (.155, .05, .245), (.158, -.20, .255), (.158, -.33, .265)], .0195, cr, 14, 4)
    g.lathe([(.020, 0), (.040, .05), (.043, .10), (.043, .50), (.036, .56), (.020, .565)], (.158, -.30, .262), (0, -1, .10), cr, 18); g.box((.135, -.62, .35), (.02, .03, .12), bk, .004)
    g.cyl((0, .03, .665), (0, -.06, .665), .024, al, 12); g.box((0, -.055, .665), (.06, .06, .10), al, .010); g.cyl((0, -.085, .665), (0, -.14, .665), .028, rub, 12)
    for sx in (-1, 1):       # fianchetti
        g.loft([[(sx * x, -.225 + y * k, .57 + z * k) for y, z in ((.10, .125), (.02, .145), (-.12, .14), (-.17, .09), (-.12, -.09), (-.04, -.13), (.08, -.10), (.115, 0))] for x, k in ((.02, 1), (.095, 1), (.113, .94), (.120, .80))], gl); g.bolts((sx * .119, -.24, .60), (sx, 0, 0), 0, 1, cr, .013, .008)
    # serbatoio
    pw = lambda c, e: abs(c) ** e * (1 if c >= 0 else -1); T = []
    for y, w, h, z in ((.335, .05, .06, .905), (.325, .13, .12, .895), (.29, .20, .165, .888), (.20, .262, .20, .880), (.09, .275, .20, .873), (-.02, .235, .175, .862), (-.10, .165, .14, .850), (-.135, .12, .11, .842), (-.145, .06, .06, .838)):
        T.append([V((w / 2 * pw(cos(a), .75), y, z + h / 2 * pw(sin(a), .85))) for a in [TAU * i / 24 for i in range(24)]])
    g.loft(T, gl); g.lathe([(.032, 0), (.034, .008), (.030, .016), (.01, .02)], (0, .17, .972), (0, .05, 1), cr, 18)
    def side(u, v):          # punto sul fianco del serbatoio
        y, z = .28 - .36 * u, .81 + .13 * v; a, b = next((a, b) for a, b in zip(T, T[1:]) if b[0].y <= y)
        k = (a[0].y - y) / (a[0].y - b[0].y); s = sorted((p.lerp(q, k) for p, q in zip(a, b) if p.x >= -1e-6), key=lambda p: p.z)
        return y, z, next((p.x + (q.x - p.x) * (z - p.z) / (q.z - p.z + 1e-9) for p, q in zip(s, s[1:]) if p.z <= z <= q.z), s[0].x)
    n1, n2 = 12, 5; q = R(0, 0, 512, 256); P = [(i / n1, j / n2) for j in range(n2 + 1) for i in range(n1 + 1)]; fs = [(j * (n1 + 1) + i, j * (n1 + 1) + i + 1, (j + 1) * (n1 + 1) + i + 1, (j + 1) * (n1 + 1) + i) for j in range(n2) for i in range(n1)]
    for sx in (-1, 1): g.mesh([(sx * (x + .004), y, z) for y, z, x in (side(*p) for p in P)], [f[::-1] if sx > 0 else f for f in fs], gd, uvs=[(q[0] + (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * v) for u, v in P], fix=False)
    # sella
    S_ = []
    for y, w, zt, h in ((-.10, .10, .845, .04), (-.13, .18, .862, .075), (-.22, .25, .858, .085), (-.34, .27, .852, .085), (-.44, .265, .862, .095), (-.50, .255, .886, .115), (-.62, .245, .892, .11), (-.76, .225, .895, .10), (-.80, .19, .89, .085), (-.815, .12, .88, .05)): S_.append([(x, y, zt - h / 2 + z - .010 * (x / .13) ** 2 * (z > 0)) for x, z in rrect(w, h, .035, 4)])
    g.loft(S_, seat)
    for sx in (-1, 1): g.tube([(sx * .128, -.16, .80), (sx * .135, -.34, .79), (sx * .125, -.76, .815)], .005, cr, 5)
    g.tube([(-.12, -.62, .80), (-.13, -.82, .84), (0, -.90, .865), (.13, -.82, .84), (.12, -.62, .80)], .009, cr, 8)
    # sterzo (nodo a parte): forcella, faro, manubrio, parafango anteriore
    piv, rake = V((0, .43, .855)), atan2(.05, .15); h = G('moto_fork', piv)
    for sx in (-1, 1):
        t, b = V((sx * .092, .428, .985)), V((sx * .092, .672, .345)); d = b - t; h.cyl(t, t + d * .36, .027, gl, 14); coil(h, t + d * .36, t + d * .60, .027, rub, 7, 12); h.cyl(t + d * .58, b, .024, al, 14); h.cyl((sx * .05, .69, .325), (sx * .108, .69, .325), .016, st, 10); h.cyl(b + V((0, 0, .03)), b + V((0, .02, -.035)), .026, al, 12)
    for p, m in (((0, .432, .975), gl), ((0, .500, .79), bk)): h.box(p, (.24, .07, .025), m, .010, (-20, 0, 0))
    fd = (0, 1, -.03); fp = (0, .575, .925); h.lathe([(.02, -.10), (.075, -.075), (.092, -.02), (.095, .02), (.098, .03), (.092, .04)], fp, fd, gl, 24); h.ring((0, .612, .924), fd, .094, .007, cr, 28, 6); h.lathe([(.090, .035), (.06, .055), (.03, .062), (0, .064)], fp, fd, lens, 24)
    h.lathe([(.040, 0), (.042, .03), (.036, .036)], (0, .50, 1.005), (0, -.45, 1), gl, 20); h.lathe([(.035, .0365), (0, .037)], (0, .50, 1.005), (0, -.45, 1), M['white'], 20)
    h.tube([(-.385, .27, 1.035), (-.27, .33, 1.045), (-.16, .42, 1.055), (-.09, .435, 1.02), (0, .43, 1.005), (.09, .435, 1.02), (.16, .42, 1.055), (.27, .33, 1.045), (.385, .27, 1.035)], .0115, cr, 9)
    for sx in (-1, 1):
        a, b = V((sx * .385, .27, 1.035)), V((sx * .275, .327, 1.045)); h.cyl(a, b, .0175, rub, 12); h.box(b + V((-sx * .025, .012, 0)), (.045, .035, .035), bk, .008, (0, 0, sx * -28)); h.tube([b + V((-sx * .02, .03, 0)), b + V((sx * .02, .06, -.004)), a + V((0, .055, -.012))], .006, cr, 6, 3, (1.4, .7))
        h.tube([b + V((-sx * .02, 0, .01)), b + V((sx * .02, .03, .09)), b + V((sx * .07, .02, .15))], .0055, cr, 6); h.lathe([(.02, -.012), (.048, -.004), (.050, .006), (.046, .008)], b + V((sx * .08, .02, .165)), (0, -1, .05), cr, 18)
        for q, p in ((h, (sx * .15, .555, .90)), (g, (sx * .10, -.86, .72))): q.lathe([(.02, 0), (.028, .012), (.024, .035), (0, .042)], p, (sx, 0, 0), yel, 12); q.cyl((0, p[1], p[2]), p, .007, bk, 6)
        h.tube([b + V((-sx * .03, .02, -.01)), (sx * .13, .50, .98), (sx * .04, .48, .86), (sx * .03, .36, .80)], .0035, rub, 4)
        h.tassel((sx * .388, .268, 1.033), .15, red if sx > 0 else M['green'], yel, .013)
    # parafanghi, luce posteriore, targhe
    guard(h, fc, .362, 14, 168, .125, gl, 16, .034); guard(g, rc, .372, 22, 190, .150, gl, 18, .040)
    for sx in (-1, 1):
        for c, w, rr, a, q in ((fc, .058, .345, 150, .075), (fc, .058, .345, 40, .075), (rc, .070, .35, 165, .10)): (g if c is rc else h).tube([(sx * w, c[1] + rr * cos(rad(a)), c[2] + rr * sin(rad(a))), (sx * q, c[1], c[2] + .01)], .005, cr, 5, 1)
    g.box((0, -.945, .620), (.10, .07, .09), gl, .015, (20, 0, 0)); g.box((0, -.985, .632), (.08, .02, .065), red, .010, (20, 0, 0)); g.box((0, -1.020, .50), (.20, .006, .055), bk, .003, (12, 0, 0)); g.box((0, -1.00, .50), (.05, .05, .03), bk, .004); g.decal((-.095, -1.029, .475), (.19, 0, 0), (0, .0095, .048), gd, R(0, 256, 512, 384)); h.box((0, .69, .712), (.008, .24, .055), bk, .003); g.tube([(0, -.86, .72), (0, -.87, .85)], .010, bk, 6, 1); g.tube([(0, -.86, .73), (0, -.91, .63)], .012, bk, 6, 1)
    for sx in (-1, 1): h.decal((sx * .007, .69 - sx * .11, .688), (0, sx * .22, 0), (0, 0, .048), gd, R(0, 256, 512, 384))
    # carter catena, protezione sari, pedane, cavalletto, paragambe
    g.prism([(-.18, .43), (-.62, .40), (-.72, .37), (-.73, .29), (-.66, .27), (-.20, .29)], -.105, -.085, gl, .008)
    for i in range(9): g.tube([(-.155, -.42 - i * .05, .72), (-.155, -.42 - i * .05, .50)], .003, cr, 4, 1)
    for z in (.72, .50): g.tube([(-.155, -.41, z), (-.155, -.83, z)], .005, cr, 5, 1)
    for sx in (-1, 1):
        g.tube([(sx * .04, .355, .62), (sx * .20, .37, .60), (sx * .245, .36, .50), (sx * .20, .33, .36), (sx * .04, .31, .35)], .0115, cr, 8); g.cyl((sx * .10, -.09, .30), (sx * .27, -.09, .30), .015, rub, 10); g.cyl((sx * .11, -.42, .36), (sx * .23, -.42, .36), .013, rub, 10)
    g.tube([(-.10, -.10, .27), (-.135, -.20, .255), (-.14, -.38, .262)], .010, bk, 7); g.box((-.14, -.39, .262), (.012, .04, .05), bk, .003)      # cavalletto laterale chiuso
    g.tube([(.10, -.02, .36), (.17, -.03, .40), (.175, -.16, .56)], .010, cr, 7); g.cyl((.16, -.165, .565), (.25, -.165, .565), .013, rub, 10); g.tube([(-.12, .10, .30), (-.15, .16, .29), (-.15, .21, .30)], .007, cr, 6); g.cyl((-.13, .21, .30), (-.20, .21, .30), .010, rub, 8)
    b = g.obj(.72); h = h.obj(.80); f = wire_wheel('moto_wheel_f', fc, .325, .090, .243, 36, .028, M, cr, 3, .045, .085).obj(); r = wire_wheel('moto_wheel_r', rc, .325, .105, .240, 36, .028, M, cr, 3, .050, .080).obj()
    bake([b, h, f, r], 'motorcycle', res)
    # l'asse Y locale (glTF) del nodo e' l'asse di sterzo: basta rotation.y
    h.data.transform(Matrix.Rotation(rake, 4, 'X')); h.rotation_euler.x = -rake; bpy.context.view_layer.update(); mw = f.matrix_world.copy()
    f.data.transform(Matrix.Rotation(rake, 4, 'X')); f.parent = h; f.location = h.matrix_world.inverted() @ mw.translation
    parent_to(h, b); parent_to(r, b); empty('moto_seat', (0, -.30, .85), b); empty('moto_exhaust', (.158, -.87, .32), b); return b


def cycle(res):
    M = lib(); st, cr, rub, red = (M[k] for k in 'steel chrome rubber red'.split())
    en = mat('enamel', (.010, .013, .012), .25, dust=.5, wear=.5, rust=.12); lea = mat('leather', (.10, .042, .018), .5, dust=.3)
    R0 = .355; fc, rc = (0, .60, R0), (0, -.56, R0); g = G('cycle'); bb = V((0, -.10, .29)); sc = V((0, -.255, .80)); h1, h0 = V((0, .345, .905)), V((0, .390, .775)); T = lambda p, r=.0145, m=en, s=10, k=3, **kw: g.tube(p, r, m, s, k, **kw)
    T([bb, sc + (sc - bb) * .06]); T([h1 + V((0, .008, -.03)), sc], .0130); T([h0 + V((0, -.002, .02)), sc + (bb - sc) * .20], .0130); T([h0, bb], .0150); g.cyl(h1, h0, .0185, en, 12)      # doppia canna orizzontale
    for sx in (-1, 1):
        T([bb + V((sx * .02, -.02, 0)), (sx * .052, -.25, .31), (sx * .062, -.56, R0)], .0095); T([sc + V((sx * .012, 0, -.01)), (sx * .055, -.42, .57), (sx * .062, -.56, R0)], .009); T([h0 + V((sx * .02, .008, -.02)), (sx * .052, .425, .69), (sx * .054, .50, .48), (sx * .052, .60, R0)], .0115)
        g.cyl((sx * .03, rc[1], R0), (sx * .080, rc[1], R0), .010, st, 8); g.cyl((sx * .03, fc[1], R0), (sx * .068, fc[1], R0), .010, st, 8)
    g.box(h0 + V((0, .012, -.03)), (.085, .045, .03), en, .010, (-19, 0, 0)); g.cyl(bb - V((.04, 0, 0)), bb + V((.04, 0, 0)), .023, en, 14); g.cyl(h1, h1 + V((0, -.028, .085)), .012, cr, 10)
    # manubrio con freni a bacchetta
    hc = h1 + V((0, -.02, .085)); T([(-.275, .13, .975), (-.265, .24, .985), (-.20, .34, .99), (-.08, .345, .985), (0, hc.y, hc.z - .01), (.08, .345, .985), (.20, .34, .99), (.265, .24, .985), (.275, .13, .975)], .011, cr, 8, 4)
    for sx in (-1, 1):
        g.cyl((sx * .275, .115, .974), (sx * .268, .225, .984), .0165, rub, 12); T([(sx * .262, .16, .945), (sx * .245, .28, .955), (sx * .16, .37, .955), (sx * .03, .385, .945)], .0048, cr, 5); g.tassel((sx * .276, .115, .972), .13, M['pink'] if sx < 0 else M['green'], M['yellow'], .012)
    T([(.03, .385, .945), (.03, .42, .80), (.035, .475, .725)], .0042, cr, 4, 1); T([(-.03, .385, .945), (-.024, .37, .76), (-.022, .02, .40), (-.03, -.15, .33)], .004, cr, 4, 1); g.box((0, .478, .720), (.10, .02, .012), cr, .004)
    for c, a in ((fc, 110), (rc, 60)):
        for sx in (-1, 1): g.box((sx * .024, c[1] + .318 * cos(rad(a)), c[2] + .318 * sin(rad(a))), (.016, .045, .018), rub, .004, (a - 90, 0, 0))
    g.lathe([(.024, 0), (.026, .012), (.018, .024), (0, .028)], (.12, .345, .998), (0, 0, 1), cr, 16); g.lathe([(.02, -.05), (.045, -.02), (.05, .02), (.045, .03), (0, .036)], (0, .455, .865), (0, 1, 0), cr, 18)
    guard(g, fc, R0 + .022, 28, 172, .062, en, 16, .022, .0025); guard(g, rc, R0 + .022, 12, 192, .066, en, 18, .024, .0025)
    for sx in (-1, 1):
        for c, w, a, q in ((fc, .030, 165, .056), (rc, .032, 170, .064)): T([(sx * w, c[1] + .372 * cos(rad(a)), R0 + .372 * sin(rad(a))), (sx * q, c[1], R0)], .003, cr, 4, 1)
        # portapacchi e cavalletto a doppia gamba
        T([(sx * .02, -.33, .745), (sx * .070, -.40, .752), (sx * .072, -.78, .748)], .0062, en, 6); T([(sx * .070, -.68, .748), (sx * .068, -.57, R0 + .02)], .006, en, 6, 1); T([(sx * .068, -.56, .33), (sx * .085, -.63, .16), (sx * .11, -.68, .012), (sx * .11, -.72, .010)], .009, en, 6)
    T([(-.072, -.78, .748), (.072, -.78, .748)], .0062, en, 6, 1)
    for x in (-.035, 0, .035): g.box((x, -.58, .756), (.014, .40, .005), en, .001)
    T([(-.05, -.42, .785), (-.045, -.70, .775), (.045, -.70, .775), (.05, -.42, .785)], .0045, cr, 5, 1)
    # sella in cuoio con molle
    g.cyl(sc, sc + V((0, -.025, .115)), .012, cr, 10); L = []
    for y, w, z, dp in ((.155, .02, .940, .02), (.150, .040, .945, .035), (.09, .050, .945, .045), (.02, .075, .942, .050), (-.04, .135, .944, .055), (-.09, .185, .950, .055), (-.115, .180, .952, .048), (-.125, .13, .948, .03)):
        L.append([(w / 2 * sin(a), sc.y - .02 + y, z - dp * (1 - cos(a)) * (.9 if abs(a) > .9 else .7)) for a in [(-1 + i / 6) * 1.75 for i in range(13)]])
    g.sheet(L, .005, lea)
    for sx in (-1, 1): coil(g, (sx * .055, sc.y - .115, .865), (sx * .058, sc.y - .115, .925), .018, cr, 4, 10); T([(sx * .055, sc.y - .115, .868), (sx * .03, sc.y - .02, .900), (sx * .012, sc.y + .12, .915)], .005, cr, 5)
    # carter catena integrale, pedivelle, pedali
    cc = [(-.10 + .112 * cos(a), .29 + .112 * sin(a)) for a in [(-.5 + i / 8) * pi for i in range(9)]] + [(-.56 + .055 * cos(a), R0 + .055 * sin(a)) for a in [(.5 + i / 6) * pi for i in range(7)]]
    g.loft([[(x, -.33 + (y + .33) * k, .32 + (z - .32) * k) for y, z in cc] for x, k in ((.036, .985), (.040, 1), (.056, 1), (.060, .985))], en)
    for s, a in ((1, -.5), (-1, -.5 + pi)):
        d = V((0, cos(a), sin(a))); p = bb + d * .165 + V((s * .085, 0, 0)); T([bb + V((s * .070, 0, 0)), bb + d * .05 + V((s * .072, 0, 0)), p], .0095, cr, 8, 2); g.cyl(bb + V((s * .03, 0, 0)), bb + V((s * .08, 0, 0)), .014, cr, 10); g.cyl(p, p + V((s * .10, 0, 0)), .006, st, 6)
        for dy in (-.028, .028): g.box(p + V((s * .058, dy, 0)), (.085, .018, .022), rub, .005)
    g.lathe([(.022, 0), (.022, .008), (.018, .014)], (0, -.924, .44), (0, -1, .1), red, 14)
    b = g.obj(); f = wire_wheel('cycle_wheel_f', fc, R0, .038, .325, 32, .017, M, cr, 2, .034).obj(); r = wire_wheel('cycle_wheel_r', rc, R0, .038, .325, 40, .022, M, cr, 2, .036).obj()
    bake([b, f, r], 'cycle', res); parent_to(f, b); parent_to(r, b); empty('cycle_seat', (0, sc.y - .06, .95), b); return b


# ---------------------------------------------------------------- risciò elettrico
def auto(res):
    M = lib(); st, cr, bk, rub, red, yel, ir = (M[k] for k in 'steel chrome black rubber red yellow iron'.split()); lens = plain('headlight', (.72, .74, .72), .06, .35)
    glass = plain('auto_glass', (.10, .13, .13), .05); glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .28; glass.surface_render_method = 'BLENDED'
    f = 'font-family="Gurmukhi MN" font-weight="bold" text-anchor="middle"'
    fl = lambda x, y, r_, c: f'<g transform="translate({x} {y})">' + ''.join(f'<ellipse cy="{-r_*.6}" rx="{r_*.25}" ry="{r_*.42}" fill="{c}" transform="rotate({45*i})"/>' for i in range(8)) + f'<circle r="{r_*.28}" fill="#f4c224"/></g>'
    art = svg('au', f'''<text x="512" y="150" font-size="130" {f} fill="#f6e7b0">ਜੀ ਆਇਆਂ ਨੂੰ</text>{fl(90,110,70,'#e0562a')}{fl(934,110,70,'#e0562a')}
      <rect x="4" y="260" width="504" height="248" rx="16" fill="none" stroke="#f4c224" stroke-width="8"/>{fl(256,384,96,'#f4efe0')}{fl(90,384,54,'#e0562a')}{fl(422,384,54,'#e0562a')}
      <rect x="512" y="256" width="512" height="128" fill="#e8b90f"/><rect x="518" y="262" width="500" height="116" fill="none" stroke="#111" stroke-width="5"/><text x="768" y="344" font-size="70" text-anchor="middle" font-family="Helvetica" font-weight="bold" fill="#111">PB 08 T 2214</text>
      <rect y="512" width="1024" height="64" fill="#f4c224"/>{''.join(f'<path d="M{x} 512 l32 60 l32 -60z" fill="#b3201a"/>' for x in range(0,1024,64))}''')
    R = lambda x0, y0, x1, y1: (x0 / 1024, 1 - y1 / 1024, x1 / 1024, 1 - y0 / 1024)
    pc = (.010, .15, .10); pa = mat('au_paint', pc, .32, dust=.62, wear=.4, wearcol=(.25, .24, .22)); pd = mat('au_decal', pc, .32, dust=.55, wear=.4, wearcol=(.25, .24, .22), img=art); DENSITY.update(au_paint=1.1, au_decal=2.2)
    se = mat('au_seat', (.20, .018, .016), .5, dust=.5); g = G('auto'); FY, RY, WR = 1.06, -.80, .235
    # pianale e telaio
    g.box((0, -.28, .335), (.94, 1.98, .035), st, .006); g.box((0, .86, .36), (.60, .42, .03), st, .006)
    for sx in (-1, 1): g.box((sx * .36, -.25, .29), (.05, 2.0, .06), ir, .006); g.box((sx * .475, -.28, .345), (.02, 2.0, .06), pa, .006)
    g.cyl((-.44, RY, WR), (.44, RY, WR), .028, ir, 10); g.lathe([(.05, -.11), (.085, -.08), (.085, .08), (.05, .11)], (.05, RY, WR), (1, 0, 0), ir, 16)
    for sx in (-1, 1): g.sheet([[(sx * .36 + dx, RY + .34 * t, .285 - .05 * (1 - t * t)) for t in (-1, -.5, 0, .5, 1)] for dx in (-.022, .022)], .014, ir)
    # scudo anteriore, cruscotto, parabrezza
    xs = [-1, -.8, -.5, 0, .5, .8, 1]; nose = lambda x, z: 1.20 - .16 * abs(x) ** 2.6 - .10 * max(0, z - .75) ** 1.0 + .03 * sin((z - .40) * 4)
    g.sheet([[(.47 * x * (.80 + .20 * min(1, (z - .42) / .30)), nose(x, z), z) for x in xs] for z in (.44, .56, .72, .88, 1.00)], .012, pa)
    for sx in (-1, 1): g.sheet([[(sx * (.47 * (.80 + .20 * min(1, (z - .42) / .30))), y, z) for y in (nose(1, z), .92, .80)] for z in (.44, .56, .72, .88, 1.00)], .010, pa)
    g.box((0, 1.00, 1.005), (.93, .22, .03), bk, .010); g.box((0, .95, .90), (.34, .06, .14), bk, .015); g.lathe([(.045, 0), (.045, .01), (.038, .012)], (0, .92, .92), (0, -1, .2), cr, 16)
    wp = [(x * .455, 1.115 - .15 * abs(x) ** 2.6, 1.02) for x in xs]; wt = [(x * .44, .985 - .11 * abs(x) ** 2.6, 1.60) for x in xs]; g.mesh(wp + wt, [(i, i + 1, i + 8, i + 7) for i in range(6)], glass, fix=False)
    for sx in (-1, 1): g.tube([(sx * .457, .963, 1.0), (sx * .443, .873, 1.62)], .016, pa, 8, 1)
    g.tube([(-.05, 1.12, 1.03), (.10, 1.075, 1.24)], .005, bk, 4, 1); g.decal((.34, .995, 1.585), (-.68, 0, 0), (0, -.02, .125), pd, R(0, 0, 1024, 200), 6, 1, lambda u, v: V((0, -.10 * abs(u * 2 - 1) ** 2.6 * .6 + .012, 0)))
    g.sheet([[(.445 * x, .98 - .11 * abs(x) ** 2.6, z) for x in xs] for z in (1.575, 1.72)], .012, pa)
    c = (0, 1.185, .80); g.lathe([(.09, -.05), (.10, .02), (.096, .035), (.088, .03)], c, (0, 1, 0), cr, 24); g.lathe([(.088, .022), (.05, .040), (0, .046)], c, (0, 1, 0), lens, 24)
    for sx in (-1, 1): g.lathe([(.035, -.02), (.035, .015), (.02, .03), (0, .033)], (sx * .29, 1.165, .80), (sx * .25, 1, 0), yel, 12); g.tube([(sx * .46, .93, 1.12), (sx * .56, .97, 1.20)], .006, bk, 5, 1); g.box((sx * .60, .97, 1.24), (.09, .02, .13), bk, .010); g.box((sx * .60, .957, 1.24), (.076, .004, .115), cr, .001)
    g.decal((.15, 1.232, .505), (-.30, 0, 0), (0, .004, .075), pd, R(512, 256, 1024, 384)); g.box((0, 1.222, .54), (.32, .008, .09), bk, .002)
    # forcella, manubrio
    for sx in (-1, 1): g.cyl((sx * .065, 1.00, .56), (sx * .065, FY, WR), .018, cr, 10); coil(g, (sx * .065, 1.012, .50), (sx * .065, 1.04, .34), .028, bk, 5, 9)
    g.tube([(0, 1.0, .55), (0, .86, 1.02)], .020, bk, 8, 1); g.tube([(-.30, .70, 1.06), (-.20, .80, 1.07), (0, .86, 1.03), (.20, .80, 1.07), (.30, .70, 1.06)], .012, cr, 8)
    for sx in (-1, 1): g.cyl((sx * .30, .70, 1.06), (sx * .235, .765, 1.066), .018, rub, 10)
    guard(g, (0, FY, WR), WR + .035, 20, 165, .115, pa, 8, .02)
    # tetto: telo teso con mantovana
    ys = [1.02, .80, .30, -.30, -.90, -1.24, -1.30]; Z = lambda x, y: 1.775 - .055 * abs(x) ** 2.5 - .05 * max(0, (y - .75) / .27) ** 2 - .05 * max(0, (-1.10 - y) / .20) ** 2
    g.sheet([[(.52 * x, y - (.12 * abs(x) ** 2.6 if y > .9 else 0), Z(x, y)) for x in xs] for y in ys], .014, pa)
    for sx in (-1, 1):
        g.sheet([[(sx * .522, y, z) for z in (1.725, 1.645)] for y in (.90, .30, -.30, -.90, -1.28)], .008, pa); ya, yb = (.90, -1.28) if sx < 0 else (-1.28, .90); g.decal((sx * .529, ya, 1.650), (0, yb - ya, 0), (0, 0, .070), pd, R(0, 512, 1024, 576))
        for y0 in (.30, -1.22): g.tube([(sx * .465, y0, .35), (sx * .465, y0, 1.72)], .016, pa, 8, 1)
        g.tube([(sx * .465, .30, .98), (sx * .465, -.02, .98), (sx * .465, -.10, .80)], .011, cr, 7); g.tube([(sx * .42, .55, 1.80), (sx * .42, .50, 1.86), (sx * .42, -1.05, 1.86), (sx * .42, -1.10, 1.79)], .010, st, 6, 1)
        # fiancata posteriore e passaruota
        g.sheet([[(sx * .478, y, z) for z in (.36, .62, .90)] for y in (-1.27, -1.06, -.80, -.54, -.36)], .010, pa); ya, yb = (-.40, -1.24) if sx < 0 else (-1.24, -.40); g.decal((sx * .4855, ya, .52), (0, yb - ya, 0), (0, 0, .34), pd, R(0, 256, 512, 512))
        g.tassel((sx * .475, .87, 1.60), .20, bk if sx < 0 else M['green'], red, .018); g.tassel((sx * .50, -1.27, 1.64), .20, M['pink'], yel, .018)
    for y0 in (.45, .0, -.45): g.tube([(-.42, y0, 1.86), (.42, y0, 1.86)], .008, st, 5, 1)
    # coda
    g.sheet([[(x * .478, -1.275 - .02 * (1 - abs(x) ** 3), z) for x in xs] for z in (.36, .62, .96)], .010, pa); g.decal((-.40, -1.304, .72), (.80, 0, 0), (0, 0, .17), pd, R(0, 0, 1024, 200)); g.box((0, -1.31, .50), (.32, .012, .09), bk, .002); g.decal((-.15, -1.319, .465), (.30, 0, 0), (0, 0, .07), pd, R(512, 256, 1024, 384))
    g.box((0, -1.33, .37), (.98, .05, .07), bk, .012)
    for sx in (-1, 1): g.box((sx * .40, -1.30, .60), (.10, .03, .16), bk, .008); g.box((sx * .40, -1.315, .635), (.08, .015, .07), red, .005); g.box((sx * .40, -1.315, .56), (.08, .015, .05), yel, .005)
    # panche: guidatore, due file contrapposte
    def bench(y, d, back):
        g.box((0, y, .50), (.86, d - .03, .28), pa if back > -.2 else st, .010); g.loft([[(x, y + a, .655 + z) for x, a in rrect(.90 - i, d - i, .04, 3)] for z, i in ((-.03, .03), (0, 0), (.025, .012), (.04, .06))], se)
        g.loft([[(x, back + t, .90 + z) for x, z in rrect(.88 - i, .36 - i, .05, 3)] for t, i in ((-.03, .03), (-.015, 0), (.015, 0), (.03, .03))], se)
    bench(.42, .32, .24); bench(.04, .34, .185); bench(-1.03, .36, -1.225)
    # ruote
    for c in ((0, FY, WR), (.40, RY, WR), (-.40, RY, WR)):
        tyre(g, c, WR, .085, .165, rub, 2, 26, .015); g.lathe([(.168, .036), (.160, .026), (.10, .018), (.04, .034), (.034, .05), (.034, -.05), (.04, -.034), (.10, -.018), (.160, -.026), (.168, -.036)], c, (1, 0, 0), st, 24, True)
    o = g.obj(.80); bake([o], 'auto', res); return o


# ---------------------------------------------------------------- versioni leggere per la distanza
def lod(root, target, drop, suffix='_lod1'):
    """Mesh unica: via i pezzi piu' piccoli di `drop` metri, il resto decimato. Stessi UV e materiali."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new(); mats = []; inv = root.matrix_world.inverted()
    for o in [root, *root.children_recursive]:
        if o.type != 'MESH': continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(inv @ o.matrix_world); ix = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            ix.append(mats.index(m))
        me.polygons.foreach_set('material_index', [ix[p.material_index] for p in me.polygons]); bm.from_mesh(me); bpy.data.meshes.remove(me)
    seen, kill = set(), []
    for v in bm.verts:
        if v in seen: continue
        isl, st = [], [v]; seen.add(v)
        while st:
            a = st.pop(); isl.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); st.append(b)
        d = sorted(max(q.co[i] for q in isl) - min(q.co[i] for q in isl) for i in range(3))
        if d[2] < drop or d[1] < drop * .22: kill += isl
    bmesh.ops.delete(bm, geom=kill, context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces[:]); me = bpy.data.meshes.new(root.name + suffix); n = len(bm.faces); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(root.name + suffix, me); bpy.context.collection.objects.link(o); select([o])
    if n > target: o.modifiers.new('d', 'DECIMATE').ratio = target / n; bpy.ops.object.modifier_apply(modifier='d')
    used = {p.material_index for p in me.polygons}; bpy.ops.object.material_slot_remove_unused() if len(used) < len(mats) else None
    print('LOD', o.name, n, '->', tris(o)); return o


LODS = {'tractor': (2950, .16), 'motorcycle': (2950, .10), 'cycle': (2400, .12)}
# ---------------------------------------------------------------- anteprime ed export
def stage():
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.6; l.angle = .02; l.color = (1, .93, .82); o = bpy.data.objects.new('sun', l); o.rotation_euler = (rad(50), 0, rad(35)); sc.collection.objects.link(o)
    me = bpy.data.meshes.new('floor'); me.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); f = bpy.data.objects.new('floor', me); sc.collection.objects.link(f)
    m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.30, .22, .14, 1); b.inputs['Roughness'].default_value = 1; me.materials.append(m)
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(c); sc.camera = c; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    return f, c


def shots(outdir, name, views, size=(900, 640), floor=0.):
    """views: {nome: (camera, bersaglio, focale)} in coordinate Blender."""
    f, c = STAGE; sc = bpy.context.scene; f.location.z = floor; f.hide_render = False
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24; sc.render.resolution_x, sc.render.resolution_y = size; sc.eevee.use_raytracing = False
    for k, (p, t, lens) in views.items():
        c.location = p; c.rotation_euler = (V(t) - V(p)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens
        sc.render.filepath = os.path.join(outdir, f'{name}_{k}.png'); bpy.ops.render.render(write_still=True)


def only(root):
    fam = {root, *root.children_recursive}
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'EMPTY') and o is not STAGE[0]: o.hide_render = o not in fam


def export(path, roots, **kw):
    objs = [o for r in roots for o in [r, *r.children_recursive]]
    for o in objs: o.hide_render = False; o.hide_set(False)
    select(objs)
    tmp = path[:-4] + '.tmp.glb'         # il gioco non deve mai leggere un file a meta'
    bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=82, export_tangents=False, **kw)
    os.replace(tmp, path); subprocess.run(['node', os.path.join(ROOT, 'tools/models.mjs'), path])   # meshopt + WebP, see tools/models.mjs
    print('EXPORT', path, round(os.path.getsize(path) / 1e6, 2), 'MB')
    for r in roots:
        print('TRIS', r.name, total(r))
        for o in [r, *r.children_recursive]:
            p = o.matrix_world.translation; print('  NODE', o.name, o.type, 'gltf', tuple(round(v, 3) for v in (p.x, p.z, -p.y)))


VIEWS = {'tractor': ({'34': ((3.6, -4.2, 2.1), (0, 0, .85), 45), 'back': ((-3.0, 4.6, 2.3), (0, .1, .95), 45), 'side': ((-6.5, 0, 1.3), (0, 0, .95), 55), 'front': ((.3, -5, 1.3), (0, 0, .95), 50),
                      'eng': ((2.0, -1.9, 1.15), (0, -.7, .8), 45), 'seat': ((1.4, 2.0, 2.1), (0, .3, 1.1), 40), 'hood': ((1.3, -1.6, 2.1), (0, -.7, 1.3), 45)}, 0)}
for n, r, z in (('cultivator', 2.2, -.45), ('seed_drill', 2.4, -.45)):
    VIEWS[n] = ({'34': ((r * .9, .8 + r * 1.1, .9), (0, .75, .05), 40), 'back': ((-r * .8, r * 1.35, .55), (0, .7, .05), 40), 'front': ((1.2, -2.0, .7), (0, .6, .1), 35)}, z)
VIEWS['trolley'] = ({'34': ((4.4, 7.4, 1.5), (0, 2.6, .5), 45), 'side': ((-7.5, 2.6, .9), (0, 2.5, .5), 45), 'front': ((3.2, -2.6, 1.3), (0, 2.0, .5), 38), 'top': ((2.8, 5.8, 2.8), (0, 2.8, .7), 35)}, -.45)
VIEWS['motorcycle'] = ({'r': ((-3.2, -.1, .9), (0, 0, .55), 50), 'l34': ((2.3, -2.2, 1.2), (0, 0, .55), 50), 'back': ((-1.8, 2.5, 1.2), (0, 0, .55), 50), 'eng': ((-1.5, -.5, .7), (0, -.02, .55), 50)}, 0)
VIEWS['cycle'] = ({'r': ((-3.0, -.1, .8), (0, 0, .5), 50), 'l34': ((2.2, -2.0, 1.1), (0, 0, .5), 50), 'back': ((-1.6, 2.2, 1.3), (0, .1, .55), 50)}, 0)
VIEWS['auto'] = ({'34': ((3.0, -3.6, 1.7), (0, 0, .85), 48), 'back': ((-2.8, 3.6, 1.7), (0, 0, .85), 48), 'side': ((-5, 0, 1.2), (0, 0, .9), 50)}, 0)
ASSETS = {f.__name__: f for f in (tractor, cultivator, seed_drill, trolley, motorcycle, cycle)}      # auto (e-rickshaw) e' pronto ma fuori dal file: aggiungerlo qui per esportarlo

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = a[0].split(',') if a and a[0] != 'all' else list(ASSETS); out = a[1] if len(a) > 1 else os.path.join(ROOT, 'public/models/vehicles.glb')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    roots = [ASSETS[n](int(a[3]) if len(a) > 3 else 1024) for n in names]
    roots += [lod(r, *LODS[r.name]) for r in roots[:] if r.name in LODS]
    export(out, roots)
    if len(a) > 2 and a[2]:
        STAGE = stage()
        for r in roots: only(r); v, z = VIEWS[r.name.replace('_lod1', '')]; shots(a[2], r.name, v if 'lod' not in r.name else {'34': v.get('34') or v['l34']}, floor=z)
        if 'moto_fork' in bpy.data.objects:     # prova di sterzo, come fara' il gioco: rotazione attorno all'asse locale
            only(bpy.data.objects['motorcycle']); h = bpy.data.objects['moto_fork']; h.matrix_basis = h.matrix_basis @ Matrix.Rotation(rad(28), 4, 'Z'); shots(a[2], 'motorcycle', {'steer': VIEWS['motorcycle'][0]['l34']})
