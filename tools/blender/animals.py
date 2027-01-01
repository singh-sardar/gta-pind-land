"""Animali del pind. Genera public/models/animals.glb.
Uso: Blender -b --factory-startup -P tools/blender/animals.py [-- nomi out.glb cartella_anteprime risoluzione]

Corpo = campo di distanza (capsule ed ellissoidi fusi) -> superficie fitta -> decimazione; colore e normali
sono cotti dalla superficie fitta a quella leggera. Coordinate come in vehicles.py: x destra, y avanti, z alto.
"""
import bpy, math, os, sys
import numpy as np
import openvdb
from mathutils import Matrix, Quaternion, Vector as V
from math import pi, sin, cos, radians as rad, atan2, hypot
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vehicles as K
from vehicles import G, S, Shader, SHADERS, KEEP, TAU, ROOT

FPS = 30


# ---------------------------------------------------------------- campo di distanza
class Field:
    """Meta' destra (x>=0) del corpo; si specchia alla fine."""
    def __init__(s, lo, hi, h):
        s.h = h; s.ax = [np.arange(a, b + h, h, 'f4') for a, b in zip((h / 2, *lo[1:]), hi)]; s.D = np.full([len(a) for a in s.ax], 1., 'f4')
    def _put(s, lo, hi, f, k, cut):
        i = [slice(max(0, int(np.searchsorted(a, l - k - 2 * s.h))), int(np.searchsorted(a, u + k + 2 * s.h))) for a, l, u in zip(s.ax, lo, hi)]
        if any(q.stop <= q.start for q in i): return
        X, Y, Z = np.meshgrid(*[a[q] for a, q in zip(s.ax, i)], indexing='ij', sparse=True); d = f(X, Y, Z); D = s.D[tuple(i)]
        if cut: d = -d; h = np.maximum(k - np.abs(D - d), 0) / k; s.D[tuple(i)] = np.maximum(D, d) + h * h * k / 4
        else: h = np.maximum(k - np.abs(D - d), 0) / k; s.D[tuple(i)] = np.minimum(D, d) - h * h * k / 4
    def chain(s, pts, k=.05, sx=1., cut=False):
        """Capsule rastremate consecutive: punti (x, y, z, raggio); sx stringe la larghezza."""
        for a, b in zip(pts, pts[1:]):
            r = max(a[3], b[3]); u = np.array([(b[0] - a[0]) / sx, b[1] - a[1], b[2] - a[2]]); q = float(u @ u) + 1e-12
            def f(X, Y, Z):
                x, y, z = (X - a[0]) / sx, Y - a[1], Z - a[2]; t = np.clip((x * u[0] + y * u[1] + z * u[2]) / q, 0, 1)
                return (np.sqrt((x - u[0] * t) ** 2 + (y - u[1] * t) ** 2 + (z - u[2] * t) ** 2) - (a[3] + (b[3] - a[3]) * t)) * min(1, sx)
            s._put([min(a[i], b[i]) - r for i in range(3)], [max(a[i], b[i]) + r for i in range(3)], f, k, cut)
    def ell(s, c, r, k=.05, pitch=0, yaw=0, cut=False):
        cp, sp, cy, sy = cos(rad(pitch)), sin(rad(pitch)), cos(rad(yaw)), sin(rad(yaw)); m = max(r)
        def f(X, Y, Z):
            x, y, z = X - c[0], Y - c[1], Z - c[2]; x, y = x * cy + y * sy, -x * sy + y * cy; y, z = y * cp + z * sp, -y * sp + z * cp
            k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2); k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2) + 1e-9
            return k0 * (k0 - 1) / k1
        m += 2 * k      # la distanza dell'ellissoide e' approssimata: margine ampio o si vede la cucitura
        s._put([q - m for q in c], [q + m for q in c], f, k, cut)
    def mesh(s, name, floor=True):
        D = s.D
        if floor: D = np.maximum(D, -(s.ax[2][None, None, :] - .002))
        D = np.concatenate((D[::-1], D)); D = np.pad(D, 1, constant_values=1.); g = openvdb.FloatGrid(1.); g.copyFromArray(D.astype('f4'))
        p, q = g.convertToQuads(isovalue=0.)
        p = (p - 1) * s.h + np.array([-s.ax[0][-1], s.ax[1][0], s.ax[2][0]]); p[:, :2] *= -1            # fronte verso -Y
        me = bpy.data.meshes.new(name); me.from_pydata(p.tolist(), [], q[:, ::-1].tolist()); me.shade_smooth(); me.validate()
        import bmesh
        b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); bmesh.ops.smooth_vert(b, verts=b.verts[:], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True); b.to_mesh(me); b.free()
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o


# ---------------------------------------------------------------- materiali e cottura
class Coat(Shader):
    """Shader di pelo/pelle con coordinate dell'animale (y avanti)."""
    def __init__(s, name):
        super().__init__(name); s.x, y, s.z = s.xyz; s.y = y * -1; s.ax = s.x.m('ABSOLUTE')
        s.n1, s.n2 = s.noise(3), s.noise(14, 6); s.fur = s.noise(75, 4, (1, .22, .45)); s.fine = s.noise(260, 2, (1, .3, .5)); s.up = s.nz
    def ball(s, c, r, soft=.35):
        """1 dentro l'ellissoide, sfumato verso il bordo."""
        d = ((s.ax - c[0]) * (1 / r[0])).m('POWER', 2.) + ((s.y - c[1]) * (1 / r[1])).m('POWER', 2.) + ((s.z - c[2]) * (1 / r[2])).m('POWER', 2.)
        return 1 - (d.m('SQRT') + (s.n2 - .5) * .3).step(1 - soft, 1 + soft)
    def done(s, col, bump, dist=.004):
        b = s.node('ShaderNodeBump'); b.inputs['Distance'].default_value = dist; b.inputs['Strength'].default_value = 1; s.put(b, [('Height', bump)])
        ao = s.ao(.10); col = s.mix((1 - ao) * .75, col, (.012, .008, .006))
        s.finish(col, ao, .6); pb = s.node('ShaderNodeBsdfDiffuse'); s.nt.links.new(b.outputs[0], pb.inputs['Normal'])
        o = [n for n in s.nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]; s.sw = lambda nor: s.nt.links.new((pb if nor else s.em).outputs[0], o.inputs[0]); return s.mat


def flat(name, col, col2=None, scale=30, stretch=(1, 1, 1), bump=.5):
    if name in SHADERS: return SHADERS[name].mat
    s = Coat(name); n = s.noise(scale, 5, stretch); return s.done(s.mix(n.step(.3, .7), col, col2 or tuple(c * .6 for c in col)), n * bump, .002)


def eye(): return K.plain('animal_eye', (.012, .006, .003), .14)


def body_bake(name, field, parts, target, res, rough, head=None, floor=True, seed_mat=None, cage=.03):
    """Unisce superficie e parti, cuoce colore e normali dalla versione fitta, restituisce la mesh leggera."""
    hi = field.mesh(name + '_hi', floor); hi.data.materials.append(seed_mat); lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.collection.objects.link(lo)
    n = K.tris(lo); pt = sum(K.tris(p) for p in parts); vg = lo.vertex_groups.new(name='d')
    if head:           # la testa conserva piu' dettaglio
        c, r, low = V((-head[0][0], -head[0][1], head[0][2])), *head[1:]
        for v in lo.data.vertices: vg.add([v.index], 1 if (v.co - c).length > r and v.co.z > low else .5, 'REPLACE')
    m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = max(.005, (target - pt) / n)
    if head: m.vertex_group = 'd'; m.vertex_group_factor = 1.
    K.select([lo]); bpy.ops.object.modifier_apply(modifier='d'); lo.vertex_groups.clear()
    print('DECIM', name, n, '->', K.tris(lo), 'parti', pt)
    eyes = [p for p in parts if any(m.name in KEEP for m in p.data.materials)]; solid = [p for p in parts if p not in eyes]
    for p in solid: p.modifiers.clear()
    for o in [lo] + solid:
        for u in list(o.data.uv_layers): o.data.uv_layers.remove(u)
        o.data.uv_layers.new(name='UVMap')
    K.select([lo] + solid); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=rad(72), island_margin=.004, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    fm = bpy.data.materials.new(name); fm.use_nodes = True; nt = fm.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    lo.data.materials.clear(); lo.data.materials.append(fm)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 6; sc.cycles.use_denoising = False; sc.render.bake.margin = 3
    for p in ('col', 'nor'):
        img = bpy.data.images.new(f'{name}_{p}', res, res); img.colorspace_settings.name = 'sRGB' if p == 'col' else 'Non-Color'
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t; kind = 'NORMAL' if p == 'nor' else 'EMIT'
        for m in {m.name for o in [hi] + solid for m in o.data.materials}: c = SHADERS[m]; c.sw(p == 'nor'); c.nt.links.new(c.passes['col'].k, c.em.inputs[0]); c.img.image = img; c.nt.nodes.active = c.img
        for o in sc.objects: o.hide_render = o not in (hi, lo)
        K.select([lo, hi]); bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=cage * 2.5)
        for o in sc.objects: o.hide_render = o not in [lo] + solid
        if solid: K.select(solid); bpy.ops.object.bake(type=kind, use_selected_to_active=False, use_clear=False)
        img.pack()
        if p == 'col': tc = t
        else: q = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], q.inputs[1]); nt.links.new(q.outputs[0], b.inputs['Normal'])
    nt.links.new(tc.outputs[0], b.inputs['Base Color']); bpy.data.objects.remove(hi)
    for o in solid: o.data.materials.clear(); o.data.materials.append(fm); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
    if solid: K.select([lo] + solid); bpy.ops.object.join()
    if eyes: K.select([lo] + eyes); bpy.ops.object.join()
    lo.name = name + '_mesh'; lo.data.name = name; return lo


# ---------------------------------------------------------------- scheletro e animazione
def rig(name, mesh, bones):
    """bones: {nome: (testa, coda, padre, raggio d'influenza)} in coordinate y avanti."""
    P = lambda p: V((-p[0], -p[1], p[2])); ad = bpy.data.armatures.new(name); ao = bpy.data.objects.new(name, ad); bpy.context.collection.objects.link(ao); K.select([ao]); bpy.ops.object.mode_set(mode='EDIT')
    for n, (a, b, par, r) in bones.items():
        e = ad.edit_bones.new(f'{name}_{n}'); e.head, e.tail = P(a), P(b); e.roll = 0
        if par: e.parent = ad.edit_bones[f'{name}_{par}']
    bpy.ops.object.mode_set(mode='OBJECT')
    me = mesh.data; c = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); W = []; names = [n for n in bones if bones[n][3]]; pre = {v.index for v in me.vertices if v.groups}      # ali, ruota: gia' legate al loro osso
    for n in names:
        a, b = np.array(P(bones[n][0])), np.array(P(bones[n][1])); u = b - a; t = np.clip((c - a) @ u / (u @ u), 0, 1); d = np.linalg.norm(c - a - t[:, None] * u, axis=1); W.append((bones[n][3] / np.maximum(d, 1e-3)) ** 6)
    W = np.array(W); top = np.sort(W, 0)[-min(4, len(W))]; W[W < top] = 0; W /= W.sum(0); W[W < .02] = 0; W /= W.sum(0)
    for n, w in zip(names, W):
        g = mesh.vertex_groups.get(f'{name}_{n}') or mesh.vertex_groups.new(name=f'{name}_{n}')
        for i in np.nonzero(w)[0]:
            if int(i) not in pre: g.add([int(i)], float(w[i]), 'REPLACE')
    mesh.parent = ao; mesh.modifiers.new('rig', 'ARMATURE').object = ao
    return ao


def animate(ao, action, frames, fn, step=2):
    """fn(t 0..1) -> {osso: (rotazione xyz in gradi, spostamento, scala)} attorno agli assi dell'animale."""
    n = ao.name; ad = ao.animation_data_create(); act = bpy.data.actions.new(action); act.use_fake_user = True; ad.action = act
    for pb in ao.pose.bones:       # ogni clip parte dalla posa di riposo completa: niente ali o ruota rimaste da un'altra
        pb.rotation_mode = 'QUATERNION'
        for c in ('rotation_quaternion', 'location', 'scale'): pb.keyframe_insert(c, frame=0)
    for f in range(0, frames + 1, step):
        for b, v in fn((f % frames) / frames).items():
            r, t, s = (tuple(v) + (None, None))[:3]; pb = ao.pose.bones[f'{n}_{b}']; M = pb.bone.matrix_local.to_3x3(); pb.rotation_mode = 'QUATERNION'
            q = Matrix.Rotation(rad(-r[0]), 3, 'X') @ Matrix.Rotation(rad(-r[1]), 3, 'Y') @ Matrix.Rotation(rad(r[2]), 3, 'Z')
            pb.rotation_quaternion = (M.inverted() @ q @ M).to_quaternion(); pb.keyframe_insert('rotation_quaternion', frame=f)
            if t: pb.location = M.inverted() @ V((-t[0], -t[1], t[2])); pb.keyframe_insert('location', frame=f)
            if s: pb.scale = s; pb.keyframe_insert('scale', frame=f)
    tr = ad.nla_tracks.new(); tr.name = action; tr.strips.new(action, 0, act); ad.action = None; tr.mute = True
    for pb in ao.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)


def lod(ao, target):
    """Copia leggera per la distanza: nodo a parte, stesse ossa nello stesso ordine."""
    src = next(c for c in ao.children if c.name == ao.name + '_mesh'); o = src.copy(); o.data = src.data.copy(); a = ao.copy(); a.data = ao.data.copy(); a.animation_data_clear()
    for x in (o, a): bpy.context.collection.objects.link(x)
    a.name = ao.name + '_lod1'; o.name = ao.name + '_lod1_mesh'; o.data.name = ao.name + '_lod1'; o.modifiers.clear(); K.select([o])
    o.modifiers.new('d', 'DECIMATE').ratio = target / K.tris(o); bpy.ops.object.modifier_apply(modifier='d'); o.parent = a; o.modifiers.new('rig', 'ARMATURE').object = a
    print('LOD', a.name, K.tris(o)); return a


pulse = lambda t, c, w: max(0., cos(min(1, abs((t - c + .5) % 1 - .5) / w) * pi / 2)) ** 2


# ---------------------------------------------------------------- bovini
def leaf(g, a, b, w, m, cup=.3, up=(0, 0, 1), n=8, t=.008, p=1., tri=False):
    """Orecchio o penna: foglia concava da a a b."""
    a, b = V(a), V(b); d = (b - a).normalized(); s = d.cross(V(up)).normalized(); u = s.cross(d); G_ = []
    for i in range(n + 1):
        k = i / n; q = w * ((1 - k ** 1.5) * (.80 + .7 * k) if tri else sin(pi * min(1, .12 + .88 * k ** p)) ** .75) + .002; G_.append([a + (b - a) * k + s * q * v + u * (abs(v) ** 2 * q * cup) for v in (-1, -.55, 0, .55, 1)])
    g.sheet(G_, t, m)


def tail(g, pts, r0, r1, tuft, L, m, mt):
    g.tube(pts, lambda t: r0 + (r1 - r0) * t, m, 11, 3); e = V(pts[-1])
    import random; rr = random.Random(1)
    for i in range(9):
        a = TAU * i / 9; o = V((cos(a), sin(a), 0)) * (r1 * .8 if i % 2 else r1 * .2); l = L * rr.uniform(.75, 1); tp = e + o * 3.2 + V((rr.uniform(-.01, .01), rr.uniform(-.01, .01), -l))
        g.tube([e + o + V((0, 0, .09)), e + o * 1.6 + V((0, 0, -l * .4)) * 1., tp], lambda t: max(.0012, tuft * (sin(pi * min(1, .25 + t * .75)) ** .8)), mt, 7, 3)


def bovine(name, res):
    B = name == 'buffalo'; H = name == 'horse'; f = Field((0, -1.05, 0), (.50, 1.72, 1.72 if H else 1.56), .0095)
    # tronco
    if B: f.chain([(0, -.62, .99, .285), (0, -.28, .93, .345), (0, .12, .915, .355), (0, .46, .94, .30)], .10, .90)
    elif H: f.chain([(0, -.58, .99, .225), (0, -.28, .96, .260), (0, .12, .955, .265), (0, .44, .98, .240)], .10, .84)
    else: f.chain([(0, -.58, .97, .235), (0, -.28, .925, .290), (0, .12, .915, .300), (0, .44, .94, .255)], .10, .88)
    zt = 1.30 if B else 1.235; w = 1. if B else .88
    f.chain([(0, -.74, zt - .10, .055), (0, -.42, zt - .035, .05), (0, 0, zt - .075, .05), (0, .40, zt - .03, .06)], .10)
    f.ell((.215 * w, -.40, zt - .10), (.07, .10, .07), .12); f.chain([(.13 * w, -.42, zt - .16, .12), (.095, -.74, zt - .21, .085)], .10); f.ell((.085, -.80, zt - .18), (.045, .05, .045), .05)
    f.ell((.175 * w, .44, .93), (.105, .165, .285), .10, pitch=-12); f.ell((0, .36, zt - .13), (.12, .20, .13), .10)
    if not H: f.ell((0, .60, .74), (.115 * w, .17, .16), .10)
    f.ell((.26 * w, .02, .80), (.05, .33, .24), .14)
    # collo e testa: h(a, b) = a lungo il muso, b perpendicolare verso la fronte
    if B: poll, muz = V((0, 1.09, 1.225)), V((0, 1.485, .925)); f.chain([(0, .42, 1.02, .235), (0, .74, 1.07, .185), (0, 1.03, 1.15, .135)], .12, .72); f.chain([(0, .55, .80, .10), (0, .95, 1.00, .07)], .10, .7)
    elif H:     # collo alto e arcuato, testa lunga e stretta
        poll, muz = V((0, .93, 1.58)), V((0, 1.27, 1.03)); f.chain([(0, .40, 1.06, .205), (0, .62, 1.26, .160), (0, .82, 1.46, .115), (0, .92, 1.56, .095)], .12, .62)
    else:
        poll, muz = V((0, 1.045, 1.335)), V((0, 1.405, .985)); f.chain([(0, .42, 1.03, .200), (0, .72, 1.13, .150), (0, .98, 1.255, .115)], .12, .66)
        f.ell((0, .36, 1.27), (.085, .17, .105), .09, pitch=-14)                                                                # gobba
        f.chain([(0, 1.06, 1.09, .018), (0, .90, .99, .045), (0, .76, .84, .065), (0, .66, .68, .075), (0, .52, .56, .05)], .07, .42)  # giogaia
        f.chain([(0, .30, .60, .03), (0, -.10, .60, .035)], .06, .6)
    d = (muz - poll).normalized(); q = V((0, -d.z, d.y)); L = (muz - poll).length; h = lambda x, a, b: (x, *(poll + d * a * L + q * b)[1:]); hp = math.degrees(atan2(d.z, d.y)); k = 1. if B else .80 if H else .88
    f.chain([(*h(0, -.02, 0), .112 * k), (*h(0, .30, .0), .104 * k), (*h(0, .66, .002), .080 * k), (*h(0, .93, 0), .066 * k)], .06, .93)
    f.ell(h(0, .12, .055 if B else .035), (.108 * k, .115, .068 if B else .05), .06, pitch=hp); f.chain([(*h(.062 * k, .12, -.085), .066 * k), (*h(.050 * k, .45, -.082), .046 * k), (*h(.026, .86, -.050), .040)], .05)
    f.chain([(*h(.088 * k, .30, .020), .034), (*h(.050 * k, .72, .020), .022)], .05); f.ell(h(0, .945, -.004), (.088 * k, .076, .064), .045, pitch=hp); f.ell(h(0, .985, .012), (.066 * k, .055, .050), .03, pitch=hp)
    f.ell(h(.100 * k, .275, .040), (.030, .046, .020), .035, pitch=hp); f.ell(h(.108 * k, .285, .012), (.018, .032, .021), .02, pitch=hp, cut=True)
    f.ell(h(.099 * k, .29, -.012), (.022, .036, .010), .018, pitch=hp)
    f.ell(h(.052 * k, 1.075, .030), (.017, .024, .017), .014, pitch=hp - 25, cut=True)
    f.chain([(*h(0, 1.10, -.030), .006), (*h(.060 * k, 1.02, -.036), .006), (*h(.076 * k, .82, -.028), .005)], .012, cut=True)
    if B: f.chain([(*h(.06, -.02, .050), .042), (*h(.105, -.05, .040), .040)], .03)
    # arti
    J = {}; r = 1. if B else .88
    def limb(x, up, el, kn, fe, y_h, hind):
        f.chain([(x + .015, *up[:2], up[2]), (x + .012, *el[:2], el[2] * r)], .08, .85); f.chain([(x + .010, *el[:2], el[2] * r), (x, *kn[:2], kn[2] * r)], .06)
        f.ell((x, kn[0] + (-.012 if hind else .012), kn[1]), (.052 * r, .058 * r, .062), .04)
        f.chain([(x, *kn[:2], .049 * r), (x, (kn[0] + fe[0]) / 2, (kn[1] + fe[1]) / 2, .037 * r), (x, *fe, .046 * r)], .03); f.chain([(x, fe[0] - .022, (kn[1] + fe[1]) / 2 + .03, .017), (x, fe[0] - .018, fe[1] + .02, .019)], .02)
        f.chain([(x, *fe, .046 * r), (x, y_h - .018, .078, .043 * r)], .03)
        for s_ in (-1, 1): f.chain([(x + s_ * .027, y_h - .025, .058, .033 * r), (x + s_ * .030, y_h + .022, .020, .032 * r)], .010); f.ell((x + s_ * .022, fe[0] - .052, fe[1] - .022), (.012, .014, .018), .012)
        f.chain([(x, y_h + .085, .03, .006), (x, y_h + .02, .075, .006), (x, y_h + .05, .0, .006)], .008, cut=True)
    limb(.160 * w, (.42, .86, .13), (.375, .735, .088), (.425, .42, .058), (.420, .135), .455, False)
    f.ell((.155 * w, -.52, .90), (.115 * (1 if B else .92), .215, .27), .13, pitch=12)
    limb(.165 * w, (-.44, .80, .15), (-.40, .72, .115), (-.675, .50, .056), (-.640, .135), -.605, True); f.chain([(.165 * w, -.60, .66, .035), (.165 * w, -.70, .53, .024)], .04)
    # mammella
    uz = .60 if B else .615
    if not H:
        f.ell((.055, -.36, uz), (.105, .19, .125), .07)
        for y in (-.27, -.43): f.chain([(.065, y, uz - .10, .020), (.070, y, uz - .175, .013)], .025)
    # pelo
    s = Coat(name + '_coat')
    if H:       # baio: corpo castano, gambe e criniera scure, lista bianca sul muso
        c = s.mix(s.n1.step(.3, .7), (.13, .055, .022), (.19, .085, .035)); c = s.mix(s.fur.step(.45, .8) * .4, c, (.25, .12, .05))
        c = s.mix((1 - s.z.step(.30, .52)), c, (.025, .017, .012)); c = s.mix(s.ball(h(0, .55, .085), (.028, .12, .26), .3) * .9, c, (.55, .52, .48))
    elif B:
        c = s.mix(s.n1.step(.3, .7), (.0085, .008, .008), (.021, .018, .016)); c = s.mix(s.fur.step(.5, .8) * .5, c, (.045, .036, .030))
        c = s.mix(s.ball((0, -.36, .53), (.17, .22, .13)) * .8, c, (.055, .036, .032)); c = s.mix((s.ball(h(0, 1.0, 0), (.10, .10, .09)) * .5), c, (.022, .020, .020))
        dust = ((1 - s.z.step(.10, .75)) * .60 + s.up.clamp() * s.n1.step(.45, .75) * .55 + .05) * s.n2.step(.32, .68); c = s.mix(dust.clamp() * .75, c, (.17, .125, .085))
    else:
        c = s.mix(s.n1.step(.3, .7), (.185, .052, .017), (.27, .090, .032)); c = s.mix(s.fur.step(.45, .8) * .45, c, (.36, .155, .070)); c = s.mix((s.ball((0, .55, 1.15), (.4, .45, .30), .6) * .45), c, (.10, .027, .010))
        c = s.mix((s.up * -1).step(.2, .95) * .5, c, (.38, .20, .11)); c = s.mix((1 - s.z.step(.12, .45)) * .45, c, (.09, .028, .012)); c = s.mix(s.ball((0, -.36, .53), (.17, .21, .12)) * .85, c, (.42, .20, .14))
        c = s.mix(s.ball(h(0, .90, 0), (.13, .13, .11), .3) * .7, c, (.40, .24, .15)); c = s.mix(s.ball(h(0, 1.09, .005), (.085, .055, .055), .2) * .9, c, (.20, .105, .085)); c = s.mix(s.ball(h(.095, .285, .010), (.06, .065, .05), .4) * .6, c, (.07, .02, .009))
        c = s.mix(((1 - s.z.step(.1, .6)) * .35 + s.up.clamp() * .18).clamp() * s.n2.step(.3, .7), c, (.30, .21, .13))
    c = s.mix(s.ball(h(.052 * k, 1.075, .030), (.019, .024, .020), .35) * .95, c, (.006, .004, .004))
    hoof = 1 - (s.z + (s.n2 - .5) * .02).step(.066, .078); c = s.mix(hoof, c, s.mix(s.fur.step(.3, .7), (.028, .023, .019), (.075, .058, .044)))
    fold = s.noise(1, 3, (9, 34, 6)); neck = s.ball((0, .74, .98), (.35, .26, .36), .5)
    s.done(c, s.fur * (.35 if B else .30) + s.fine * .15 + fold * neck * 2.2 + s.n2 * .5, .006)
    mane = flat('horse_mane', (.018, .012, .009), None, 60, (1, 1, .1)) if H else None
    horn = flat('horn', (.035, .029, .024) if B else (.10, .075, .055), (.012, .010, .009) if B else (.035, .025, .02), 40, (1, 1, 1)); skin = s.mat; tuft = flat(name + '_tuft', (.012, .010, .009) if B else (.016, .010, .008), None, 60, (1, 1, .1))
    g = G(name + '_parts'); e = G(name + '_eyes')
    for sx in (-1, 1):
        if H: ear = [V(h(.05, .04, .04)), V(h(.08, -.26, .07))]
        elif B:       # corna a spirale stretta
            o = V(h(0, -.06, .02)); pts = [(sx * .045, *h(0, .02, .035)[1:])]
            for i in range(12):
                u = i / 11; a = rad(100 + 350 * u); R = .092 * (1 - u) ** .8 + .026; pts.append((sx * (.105 + .070 * sin(pi * min(1, u * 1.2) * .5)), o.y - .060 + R * cos(a), o.z - .012 + R * sin(a)))
            g.tube(pts, lambda t: (.043 * (1 - t) ** .55 + .005) * (1 + .03 * sin(t * 80)), horn, 13, 3, (1.12, .85)); ear = [V(h(.100, .13, -.055)), V(h(.350, .03, -.130))]
        else:
            o = V(h(0, -.02, .055)); g.tube([(sx * .060, o.y, o.z), (sx * .105, o.y + .005, o.z + .030), (sx * .145, o.y + .020, o.z + .080), (sx * .152, o.y + .035, o.z + .135)], lambda t: .026 * (1 - t) ** .6 + .005, horn, 12, 3); ear = [V(h(.095, .06, -.010)), V(h(.325, -.06, -.060))]
        for p in ear: p.x *= sx
        leaf(g, ear[0], ear[1], .066 if B else .056, skin, -.5 if sx > 0 else .5, (0, .75, .65), 7, .011, .8); p = V(h(sx * .096 * k, .285, .014)); e.lathe([(.0245 * sin(pi * i / 8), -.0245 * cos(pi * i / 8)) for i in range(9)], p, (1, 0, 0), eye(), 16)
    tz = zt - .125
    if H:       # coda folta fin quasi ai garretti, criniera lungo il collo
        tail(g, [(0, -.76, tz + .02), (0, -.84, tz - .02), (0, -.90, tz - .14), (0, -.92, tz - .34), (0, -.92, tz - .52)], .040, .030, .030, .55, mane, mane)
        C = [V((0, .40, 1.06)), V((0, .62, 1.26)), V((0, .82, 1.46)), V((0, .92, 1.56))]; R = [.205, .16, .115, .095]; up = V((0, -.707, .707)); side = V((1, 0, 0))
        for i in range(18):
            side = V((1 if i % 2 else -1, 0, 0)); u = i / 17 * 2.999; j = int(u); k_ = u - j; c_ = C[j].lerp(C[j + 1], k_); a_ = c_ + up * (R[j] + (R[j + 1] - R[j]) * k_ - .01)
            g.tube([a_ + up * .035, a_ + up * .07 + side * .07, a_ + up * .03 + side * .15, a_ - up * .03 + side * .20 - V((0, 0, .05))], lambda t: .03 * (1 - t) + .008, mane, 7, 3)
    else: tail(g, [(0, -.76, tz + .02), (0, -.845, tz - .03), (0, -.880, tz - .16), (0, -.872, tz - .40), (0, -.865, tz - .66)], .036 * r, .014, .013, .26, skin, tuft)
    m = body_bake(name, f, [g.obj(), e.obj()], 11600, res, .50 if B else .62, (h(0, .4, 0), .42, .62), True, skin)
    # scheletro
    b = {'root': ((0, -.60, 1.0), (0, .42, .97), None, .36), 'chest': ((0, -.22, .84), (0, .22, .84), 'root', .30), 'neck': ((0, .46, 1.01), (0, .66, 1.30) if H else (0, .77, 1.095 if B else 1.15), 'root', .19), 'neck2': ((0, .66, 1.30) if H else (0, .77, 1.095 if B else 1.15), tuple(poll - V((0, .03, .03))), 'neck', .165), 'head': (tuple(poll), tuple(muz), 'neck2', .125),
         'jaw': (h(0, .22, -.07), h(0, 1.0, -.055), 'head', .038)}
    for sx, n in ((1, 'r'), (-1, 'l')): b['ear_' + n] = ((sx * .11, *h(0, .10, -.04)[1:]), (sx * .33, *h(0, .0, -.10)[1:]), 'head', .035)
    T = [(0, -.80, tz), (0, -.875, tz - .16), (0, -.872, tz - .40), (0, -.865, tz - .66), (0, -.865, tz - .92)]
    for i in range(4): b[f'tail{i+1}'] = (T[i], T[i + 1], f'tail{i}' if i else 'root', .055 if i else .045)
    for sx, n in ((1, 'r'), (-1, 'l')):
        for e_, pts in (('f', ((.40, 1.00), (.355, .735), (.425, .42), (.420, .125), (.480, .020))), ('h', ((-.50, 1.00), (-.375, .715), (-.675, .50), (-.640, .125), (-.580, .020)))):
            x = sx * .163 * w
            for i, (nm, rr) in enumerate((('up', .13), ('lo', .085), ('ca', .055), ('ho', .055))): b[f'{e_}{n}_{nm}'] = ((x, *pts[i]), (x, *pts[i + 1]), f"{e_}{n}_{('up', 'lo', 'ca')[i-1]}" if i else 'root', rr)
    a = rig(name, m, b)

    def idle(t):
        br = sin(TAU * t * 2); ch = TAU * t * 6; sw = lambda i: sin(TAU * t * 2 - i * .7) * (5 + 13 * pulse(t, .35, .28)); hb = sin(TAU * t)
        o = {'chest': ((0, 0, 0), None, (1 + .022 * br, 1, 1 + .016 * br)), 'neck': ((1.6 * hb, 0, 2.5 * sin(TAU * t + 1)),), 'head': ((1.5 * sin(TAU * t + .8), 1.2 * sin(TAU * t), 1.5 * sin(TAU * t + 2)),),
             'jaw': ((-(2.6 + 2.6 * cos(ch)), 0, 3.2 * sin(ch)),), 'ear_r': ((0, 5 * sin(TAU * t * 2) + 22 * pulse(t, .6, .05), 12 * pulse(t, .6, .05)),), 'ear_l': ((0, -5 * sin(TAU * t * 2 + 1) - 22 * pulse(t, .22, .05) - 15 * pulse(t, .32, .04), 0),)}
        for i in range(4): o[f'tail{i+1}'] = ((2 * sin(TAU * t + i), sw(i) * (.6 + .25 * i), 0),)
        return o
    animate(a, name + '_idle', 180, idle, 3)
    animate(a, name + '_walk', 36, walk(b), 1); animate(a, name + '_eat', 120, graze(b, h(0, 1.12, -.03)), 2)
    return a


rot2 = lambda v, a: np.array([v[0] * cos(a) - v[1] * sin(a), v[0] * sin(a) + v[1] * cos(a)])
yz = lambda p: np.array(p[1:], float)
ang = lambda v: atan2(v[1], v[0])
wr = lambda x: (x + pi) % TAU - pi
norm = np.linalg.norm


class Legs:
    """Zampe a quattro ossa (up, lo, ca, ho) nel piano sagittale; `th` e `bob` sono inclinazione e spostamento del tronco."""
    def __init__(s, b):
        s.r0 = yz(b['root'][0]); s.R = {}
        for l in ('hl', 'fl', 'hr', 'fr'): P = [yz(b[f'{l}_{n}'][0]) for n in ('up', 'lo', 'ca', 'ho')]; s.R[l] = (P, [ang(P[i + 1] - P[i]) for i in range(3)], [norm(P[i + 1] - P[i]) for i in range(3)])
    def put(s, o, l, F, ca, ho=0., th=0., bob=(0, 0), shift=0.):
        """F: nodello nel mondo; ca: direzione stinco verso l'alto (rad); ho: rotazione del piede (rad)."""
        P, A, Ln = s.R[l]; H = s.r0 + rot2(P[0] - s.r0, th) + np.array(bob) + np.array([shift, 0]); Kp = F + Ln[2] * np.array([cos(ca), sin(ca)]); v = Kp - H; D = norm(v); m = (Ln[0] + Ln[1]) * .998
        if D > m: v *= m / D; Kp = H + v; D = m
        q = math.acos(max(-1, min(1, (Ln[0] ** 2 + D ** 2 - Ln[1] ** 2) / (2 * Ln[0] * D)))); a1 = ang(v) + (q if l[0] == 'h' else -q); El = H + Ln[0] * np.array([cos(a1), sin(a1)]); prev = th
        for n, x in zip(('up', 'lo', 'ca', 'ho'), (wr(a1 - A[0]), wr(ang(Kp - El) - A[1]), wr(ang(F - Kp) - A[2]), ho)): o[f'{l}_{n}'] = ((math.degrees(wr(x - prev)), 0, 0),); prev = x
        d = rot2(np.array([shift, 0]), -th); o[f'{l}_up'] += ((0, *d),)


def gait(b, speed, cycle, duty, ph, extra, k=1., c0=(.10, .02), lift=(.085, .10), shift=0., th=lambda t: 0., bob=None, tuck=.55):
    """Andatura con cinematica inversa: piede fermo a terra durante l'appoggio alla velocita' `speed`."""
    L = Legs(b); sweep = speed * cycle * duty; sm = lambda u: u * u * (3 - 2 * u); bob = bob or (lambda t: .009 * cos(TAU * 2 * t + .6) - .014)
    def fn(t):
        a, z0 = th(t), bob(t); o = {'root': ((math.degrees(a), 0, 0), (0, 0, z0))}
        for l, p in ph.items():
            P, A, Ln = L.R[l]; hind = l[0] == 'h'; u = (t - p) % 1
            if u < duty: q = u / duty; s = sweep * (.5 - q); z = .030 * k * max(0, (q - .82) / .18) ** 1.5; fold = 0; ho = -38 * max(0, (q - .80) / .20) ** 1.3
            else: q = (u - duty) / (1 - duty); s = sweep * (-.5 + sm(q)); z = .030 * k * (1 - q) ** 2 + lift[not hind] * sin(pi * q) ** 1.2; fold = sin(pi * min(1, q * 1.12)) ** 1.3 if q < .9 else 0; ho = -38 * (1 - q) ** 1.2 - 30 * sin(pi * q) + 8 * sin(pi * q * q)
            c = c0[not hind]; F = P[3] + np.array([s + c, z]); lean = atan2(s, P[0][1] + z0 - F[1]); dc = lean * (.72 if hind else 1.) - fold * (tuck if hind else 1.05)
            L.put(o, l, F, A[2] + pi + dc, rad(ho), a, (0, z0), shift * (s + c))
        o.update(extra(t)); return o
    return fn


FOUR = {'hl': 0, 'fl': .25, 'hr': .5, 'fr': .75}


def walk(b, speed=.95, cycle=1.2, duty=.65, **kw):
    """Passo a quattro tempi (post. sx, ant. sx, post. dx, ant. dx)."""
    def extra(t):
        nod = sin(TAU * 2 * t + 2.2); o = {'neck': ((2.6 * nod - 3, 0, 1.5 * sin(TAU * t)),), 'head': ((-1.6 * nod + 2, 0, 1.2 * sin(TAU * t + .5)),), 'jaw': ((-1, 0, 0),), 'chest': ((0, 0, 1.2 * sin(TAU * t)), None, (1 + .008 * sin(TAU * t), 1, 1))}
        for i in range(4):
            if f'tail{i+1}' in b: o[f'tail{i+1}'] = ((1.5 * sin(TAU * 2 * t - i * .8), 5 * sin(TAU * t - i * .7), 0),)
        for sx, n in ((1, 'r'), (-1, 'l')): o['ear_' + n] = ((0, sx * (4 + 4 * nod), 0),)
        return o
    return gait(b, speed, cycle, duty, FOUR, extra, **kw)


def graze(b, tip, pitch=0., drop=0., head=-80.):
    """Pascolo a testa bassa: l'angolo del collo e' cercato perche' il muso (tip) arrivi a terra; zampe piantate."""
    L = Legs(b); p = [yz(b[n][0]) for n in ('neck', 'neck2', 'head')] + [yz(tip)]; th = rad(pitch); w = rad(head) - ang(yz(b['head'][1]) - p[2])
    def z(a): q = L.r0 + rot2(p[0] - L.r0, th) - np.array([0, drop]); return (q + rot2(p[1] - p[0], th + a) + rot2(p[2] - p[1], th + a * 1.8) + rot2(p[3] - p[2], w))[1]
    lo, hi = -rad(75), 0.
    for _ in range(30): m = (lo + hi) / 2; lo, hi = (m, hi) if z(m) < .025 else (lo, m)
    A = math.degrees(lo); print('PASCOLO collo', round(A), 'muso z', round(z(lo), 3)); hd = math.degrees(w - th) - 1.8 * A
    def fn(t):
        ch = TAU * t * 5; pull = pulse(t, .22, .06) + pulse(t, .47, .06) + pulse(t, .80, .06); up = 3.5 * pull; sw = sin(TAU * t); o = {'root': ((pitch, 0, 0), (0, 0, -drop))}
        for l in FOUR: L.put(o, l, L.R[l][0][3], L.R[l][1][2] + pi, 0, th, (0, -drop))
        o.update({'chest': ((0, 0, 0), None, (1 + .015 * sin(TAU * 2 * t), 1, 1 + .010 * sin(TAU * 2 * t))), 'neck': ((A + up * .5, 0, 5 * sw),), 'neck2': ((A * .8, 0, 5 * sw),), 'head': ((hd + 5 * pull, 0, 6 * sin(TAU * t + .8)),), 'jaw': ((-(3 + 3 * cos(ch)), 0, 2.5 * sin(ch)),),
                  'ear_r': ((0, 5 * sin(TAU * 2 * t) + 20 * pulse(t, .6, .05), 0),), 'ear_l': ((0, -5 * sin(TAU * 2 * t + 1) - 20 * pulse(t, .15, .05), 0),)})
        for i in range(4):
            if f'tail{i+1}' in b: o[f'tail{i+1}'] = ((2 * sin(TAU * t + i), sin(TAU * t * 2 - i * .7) * (5 + 12 * pulse(t, .6, .28)) * (.6 + .25 * i), 0),)
        return o
    return fn


def buffalo(res): return bovine('buffalo', res)
def cow(res): return bovine('cow', res)


# ---------------------------------------------------------------- cavallo
class Lift:
    """Lo stesso campo, tutto alzato di dz: il tronco del cavallo sta piu' in alto sulle gambe lunghe."""
    def __init__(s, f, dz): s.f, s.dz = f, dz
    def chain(s, pts, *a, **k): s.f.chain([(x, y, z + s.dz, r) for x, y, z, r in pts], *a, **k)
    def ell(s, c, *a, **k): s.f.ell((c[0], c[1], c[2] + s.dz), *a, **k)


def skin_to(o, ao, bone):
    """Bardatura: mesh a parte, tutta legata a un osso (si nasconde per cavallo nel gioco)."""
    o.vertex_groups.new(name=f'{ao.name}_{bone}').add(list(range(len(o.data.vertices))), 1., 'REPLACE')
    o.parent = ao; o.modifiers.new('rig', 'ARMATURE').object = ao; return o


def sway(b, nod=2.6, k=1., swing=5.):
    """Collo e testa che annuiscono due volte per ciclo, coda e orecchie."""
    def extra(t):
        n = sin(TAU * 2 * t + 2.2); o = {'neck': ((nod * n - 3, 0, 1.5 * sin(TAU * t)),), 'head': ((-nod * .6 * n + 2, 0, 1.2 * sin(TAU * t + .5)),), 'jaw': ((-1, 0, 0),), 'chest': ((0, 0, 1.2 * sin(TAU * t)), None, (1 + .008 * sin(TAU * t), 1, 1))}
        for i in range(4):
            if f'tail{i+1}' in b: o[f'tail{i+1}'] = ((k * (1.5 + 4 * i) * sin(TAU * 2 * t - i * .8) + (k - 1) * 6 * i, swing * sin(TAU * t - i * .7), 0),)
        for sx, n_ in ((1, 'r'), (-1, 'l')): o['ear_' + n_] = ((0, sx * (4 + 4 * n), 0),)
        return o
    return extra


def horse(res):
    """Cavallo: gambe lunghe (garrese ~1,58 m), tronco snello, collo alto e arcuato, testa lunga; sella e briglia a parte."""
    DZ = .30; f = Field((0, -1.10, 0), (.48, 1.62, 2.02), .0095); fb = Lift(f, DZ); w = .86; zt = 1.235; k = .80
    # tronco, dorso, groppa, spalla, petto
    fb.chain([(0, -.58, .99, .222), (0, -.28, .965, .250), (0, .12, .96, .255), (0, .44, .985, .232)], .10, .80)
    fb.chain([(0, -.74, zt - .10, .055), (0, -.42, zt - .035, .05), (0, 0, zt - .085, .048), (0, .40, zt - .02, .062)], .10)
    fb.ell((.20 * w, -.40, zt - .10), (.065, .10, .07), .12); fb.chain([(.125 * w, -.42, zt - .16, .12), (.09, -.74, zt - .21, .085)], .10); fb.ell((.08, -.80, zt - .18), (.045, .05, .045), .05)
    fb.ell((.165 * w, .44, .93), (.10, .165, .28), .10, pitch=-14); fb.ell((0, .36, zt - .12), (.11, .20, .13), .10); fb.ell((0, .56, .86), (.115, .10, .15), .10)
    fb.ell((.235 * w, .02, .82), (.05, .33, .22), .14)
    # collo e testa: h(a, b) = a lungo il muso, b perpendicolare verso la fronte (coordinate prima dell'alzata)
    fb.chain([(0, .40, 1.06, .205), (0, .62, 1.26, .160), (0, .82, 1.46, .115), (0, .92, 1.56, .095)], .12, .62)
    poll, muz = V((0, .93, 1.58)), V((0, 1.27, 1.03)); d = (muz - poll).normalized(); q = V((0, -d.z, d.y)); L = (muz - poll).length; hp = math.degrees(atan2(d.z, d.y))
    h = lambda x, a, b: (x, *(poll + d * a * L + q * b)[1:]); hl = lambda x, a, b: (lambda p: (p[0], p[1], p[2] + DZ))(h(x, a, b))
    fb.chain([(*h(0, -.02, 0), .112 * k), (*h(0, .30, .0), .104 * k), (*h(0, .66, .002), .080 * k), (*h(0, .93, 0), .066 * k)], .06, .93)
    fb.ell(h(0, .12, .035), (.108 * k, .115, .05), .06, pitch=hp); fb.chain([(*h(.062 * k, .12, -.085), .066 * k), (*h(.050 * k, .45, -.082), .046 * k), (*h(.026, .86, -.050), .040)], .05)
    fb.chain([(*h(.088 * k, .30, .020), .034), (*h(.050 * k, .72, .020), .022)], .05); fb.ell(h(0, .945, -.004), (.088 * k, .076, .064), .045, pitch=hp); fb.ell(h(0, .985, .012), (.066 * k, .055, .050), .03, pitch=hp)
    fb.ell(h(.100 * k, .275, .040), (.030, .046, .020), .035, pitch=hp); fb.ell(h(.108 * k, .285, .012), (.018, .032, .021), .02, pitch=hp, cut=True); fb.ell(h(.099 * k, .29, -.012), (.022, .036, .010), .018, pitch=hp)
    fb.ell(h(.052 * k, 1.075, .030), (.017, .024, .017), .014, pitch=hp - 25, cut=True)
    fb.chain([(*h(0, 1.10, -.030), .006), (*h(.060 * k, 1.02, -.036), .006), (*h(.076 * k, .82, -.028), .005)], .012, cut=True)
    # gambe lunghe e asciutte, zoccolo unico
    r = .78
    def limb(x, up, el, kn, fe, y_h, hind):
        f.chain([(x + .015, *up[:2], up[2]), (x + .012, *el[:2], el[2] * r)], .08, .85); f.chain([(x + .010, *el[:2], el[2] * r), (x, *kn[:2], kn[2] * r)], .06)
        f.ell((x, kn[0] + (-.012 if hind else .012), kn[1]), (.050 * r, .060 * r, .066), .04)
        f.chain([(x, *kn[:2], .047 * r), (x, (kn[0] + fe[0]) / 2, (kn[1] + fe[1]) / 2, .036 * r), (x, *fe, .050 * r)], .03); f.chain([(x, fe[0] - .024, (kn[1] + fe[1]) / 2 + .03, .018), (x, fe[0] - .020, fe[1] + .02, .021)], .02)
        f.chain([(x, *fe, .050 * r), (x, y_h - .012, .095, .042 * r)], .03); f.ell((x, fe[0] - .055, fe[1] - .02), (.013, .016, .02), .012)
        f.chain([(x, y_h - .006, .085, .050 * r), (x, y_h + .014, .010, .062 * r)], .012)
    limb(.150 * w, (.42, 1.16, .13), (.385, 1.00, .085), (.43, .52, .058), (.425, .17), .47, False)
    fb.ell((.150 * w, -.52, .90), (.105, .215, .27), .13, pitch=12)
    limb(.155 * w, (-.44, 1.12, .15), (-.40, 1.00, .115), (-.68, .62, .058), (-.645, .17), -.61, True); f.chain([(.155 * w, -.60, .98, .035), (.155 * w, -.70, .66, .024)], .04)
    # pelo baio: corpo castano, gambe e criniera scure, lista bianca sul muso
    s = Coat('horse_coat')
    c = s.mix(s.n1.step(.3, .7), (.13, .055, .022), (.19, .085, .035)); c = s.mix(s.fur.step(.45, .8) * .4, c, (.25, .12, .05))
    c = s.mix((1 - s.z.step(.42, .66)), c, (.025, .017, .012)); c = s.mix(s.ball(hl(0, .55, .085), (.028, .12, .26), .3) * .9, c, (.55, .52, .48))
    c = s.mix(s.ball(hl(.052 * k, 1.075, .030), (.019, .024, .020), .35) * .95, c, (.006, .004, .004))
    hoof = 1 - (s.z + (s.n2 - .5) * .02).step(.085, .10); c = s.mix(hoof, c, s.mix(s.fur.step(.3, .7), (.028, .023, .019), (.06, .05, .04)))
    fold = s.noise(1, 3, (9, 34, 6)); neck = s.ball((0, .74, 1.28), (.35, .26, .36), .5)
    s.done(c, s.fur * .30 + s.fine * .15 + fold * neck * 2.2 + s.n2 * .5, .006)
    mane = flat('horse_mane', (.018, .012, .009), None, 60, (1, 1, .1)); skin = s.mat
    g = G('horse_parts'); e = G('horse_eyes')
    for sx in (-1, 1):
        ear = [V(hl(.05, .04, .04)), V(hl(.08, -.26, .07))]
        for p in ear: p.x *= sx
        leaf(g, ear[0], ear[1], .056, skin, -.5 if sx > 0 else .5, (0, .75, .65), 7, .011, .8); p = V(hl(sx * .096 * k, .285, .014)); e.lathe([(.0245 * sin(pi * i / 8), -.0245 * cos(pi * i / 8)) for i in range(9)], p, (1, 0, 0), eye(), 16)
    tz = zt - .125 + DZ       # coda folta fino ai garretti, criniera lungo il collo
    tail(g, [(0, -.76, tz + .02), (0, -.84, tz - .02), (0, -.90, tz - .16), (0, -.92, tz - .40), (0, -.92, tz - .64)], .040, .030, .032, .50, mane, mane)
    C = [V((0, .40, 1.06 + DZ)), V((0, .62, 1.26 + DZ)), V((0, .82, 1.46 + DZ)), V((0, .92, 1.56 + DZ))]; R = [.205, .16, .115, .095]; up = V((0, -.707, .707))
    for i in range(18):
        side = V((1 if i % 2 else -1, 0, 0)); u = i / 17 * 2.999; j = int(u); k_ = u - j; c_ = C[j].lerp(C[j + 1], k_); a_ = c_ + up * (R[j] + (R[j + 1] - R[j]) * k_ - .01)
        g.tube([a_ + up * .035, a_ + up * .07 + side * .07, a_ + up * .03 + side * .15, a_ - up * .03 + side * .20 - V((0, 0, .05))], lambda t: .03 * (1 - t) + .008, mane, 7, 3)
    m = body_bake('horse', f, [g.obj(), e.obj()], 11600, res, .62, (hl(0, .4, 0), .42, .62 + DZ), True, skin)
    # scheletro: tronco e testa alzati di DZ, gambe nuove
    Z = lambda p: (p[0], p[1], p[2] + DZ)
    b = {'root': ((0, -.60, 1.0 + DZ), (0, .42, .97 + DZ), None, .36), 'chest': ((0, -.22, .84 + DZ), (0, .22, .84 + DZ), 'root', .30), 'neck': ((0, .46, 1.01 + DZ), (0, .66, 1.30 + DZ), 'root', .19),
         'neck2': ((0, .66, 1.30 + DZ), Z(poll - V((0, .03, .03))), 'neck', .165), 'head': (Z(poll), Z(muz), 'neck2', .125), 'jaw': (hl(0, .22, -.07), hl(0, 1.0, -.055), 'head', .038)}
    for sx, n in ((1, 'r'), (-1, 'l')): b['ear_' + n] = ((sx * .11, *hl(0, .10, -.04)[1:]), (sx * .33, *hl(0, .0, -.10)[1:]), 'head', .035)
    T = [(0, -.80, tz), (0, -.88, tz - .16), (0, -.90, tz - .40), (0, -.92, tz - .64), (0, -.92, tz - .95)]
    for i in range(4): b[f'tail{i+1}'] = (T[i], T[i + 1], f'tail{i}' if i else 'root', .055 if i else .045)
    for sx, n in ((1, 'r'), (-1, 'l')):
        for e_, pts in (('f', ((.40, 1.30), (.385, 1.00), (.43, .52), (.425, .17), (.475, .015))), ('h', ((-.50, 1.30), (-.40, 1.00), (-.68, .62), (-.645, .17), (-.585, .015)))):
            x = sx * .153 * w
            for i, (nm, rr) in enumerate((('up', .13), ('lo', .085), ('ca', .055), ('ho', .06))): b[f'{e_}{n}_{nm}'] = ((x, *pts[i]), (x, *pts[i + 1]), f"{e_}{n}_{('up', 'lo', 'ca')[i-1]}" if i else 'root', rr)
    a = rig('horse', m, b)
    tack(a, h, hl, d, DZ, zt)

    def idle(t):
        ch = TAU * t * 6; sw = lambda i: sin(TAU * t * 2 - i * .7) * (5 + 13 * pulse(t, .35, .28)); hb = sin(TAU * t); br = sin(TAU * t * 2)
        o = {'chest': ((0, 0, 0), None, (1 + .022 * br, 1, 1 + .016 * br)), 'neck': ((1.6 * hb, 0, 2.5 * sin(TAU * t + 1)),), 'head': ((1.5 * sin(TAU * t + .8), 1.2 * sin(TAU * t), 1.5 * sin(TAU * t + 2)),),
             'jaw': ((-(1.5 + 1.5 * cos(ch)), 0, 2 * sin(ch)),), 'ear_r': ((0, 5 * sin(TAU * t * 2) + 22 * pulse(t, .6, .05), 12 * pulse(t, .6, .05)),), 'ear_l': ((0, -5 * sin(TAU * t * 2 + 1) - 22 * pulse(t, .22, .05) - 15 * pulse(t, .32, .04), 0),)}
        for i in range(4): o[f'tail{i+1}'] = ((2 * sin(TAU * t + i), sw(i) * (.6 + .25 * i), 0),)
        return o
    animate(a, 'horse_idle', 180, idle, 3)
    # Andature: passo a quattro tempi, trotto a diagonali con sospensione, galoppo a tre tempi che dondola.
    animate(a, 'horse_walk', 36, gait(b, 1.5, 1.2, .62, FOUR, sway(b), lift=(.10, .12), c0=(.06, .02)), 1)
    animate(a, 'horse_trot', 22, gait(b, 3.4, 22 / FPS, .42, {'hl': 0, 'fr': 0, 'hr': .5, 'fl': .5}, sway(b, 1.5, 1.6, 3), lift=(.15, .17), c0=(.06, .02), bob=lambda t: -.02 - .022 * cos(TAU * 2 * (t - .21)), tuck=.7), 1)
    animate(a, 'horse_canter', 18, gait(b, 6.0, 18 / FPS, .34, {'hl': 0, 'hr': .16, 'fl': .16, 'fr': .32}, sway(b, 6, 2.6, 2), lift=(.17, .22), c0=(.08, .02),
                                          th=lambda t: rad(4.5) * sin(TAU * (t - .05)), bob=lambda t: -.015 + .03 * sin(TAU * (t - .3)), tuck=.75), 1)
    animate(a, 'horse_eat', 120, graze(b, hl(0, 1.12, -.03), pitch=-4), 2)
    return a


def tack(a, h, hl, d, DZ, zt):
    """Sella con gualdrappa colorata (come i Nihang), staffe; briglia con nappa kesri sulla fronte."""
    kes, nav, gold = K.plain('tack_kesri', (.80, .26, .02), .8), K.plain('tack_navy', (.02, .04, .16), .8), K.plain('tack_gold', (.62, .42, .08), .45, .6)
    lea, steel = K.plain('tack_leather', (.07, .035, .015), .55), K.plain('tack_steel', (.55, .56, .58), .35, 1.)
    zc = .96 + DZ; W, R = .245, .275
    def around(y, u, out, low=1.06):
        """Punto sulla sezione del tronco: u in -1..1 da un fianco all'altro, oltre 80 gradi scende dritto."""
        L0 = rad(80); s_ = u * (L0 + (zc + cos(L0) * R - low)); a_ = max(-L0, min(L0, s_)); x, z = sin(a_) * (W + out), zc + cos(a_) * (R + out)
        if abs(s_) > L0: z -= abs(s_) - L0
        return (x, y, z)
    g = G('horse_saddle')
    for m_, out, y0, y1, low in ((gold, .018, -.36, .36, 1.02), (kes, .024, -.32, .32, 1.06), (nav, .030, -.16, .20, 1.24)):       # gualdrappa: bordo oro, kesri, pannello blu
        g.sheet([[around(y0 + (y1 - y0) * i / 8, -1 + 2 * j / 14, out, low) for j in range(15)] for i in range(9)], .006, m_)
    bump = lambda y: .05 + .07 * max(0, (y - .12) / .10) ** 2 + .05 * max(0, (-.14 - y) / .10) ** 2      # paletta davanti, troussequin dietro
    g.sheet([[(lambda p: (p[0], p[1], p[2] + bump(p[1]) * cos(rad(50) * (j - 4) / 4)))(around(-.24 + .46 * i / 8, (j - 4) / 4 * .42, .035)) for j in range(9)] for i in range(9)], .03, lea)
    for sx in (-1, 1):
        top = V((sx * .17, .03, zc + .24)); bot = V((sx * .31, .05, 1.02)); g.tube([top, (top + bot) / 2 + V((sx * .03, 0, 0)), bot], .012, lea, 4, 2)
        g.ring(bot + V((0, 0, -.05)), (0, 1, 0), .055, .008, steel, 16, 5)
        g.tassel((sx * (W + .04), -.34, 1.03), .12, kes, gold)
    g.tube([(sin(rad(a_)) * (W + .03), .16, zc - cos(rad(a_)) * (R + .03)) for a_ in (-95, -60, -30, 0, 30, 60, 95)], .022, lea, 6, 2)   # sottopancia
    skin_to(g.obj(), a, 'root')
    # briglia: testiera dietro le orecchie, frontalino, capezzina, guance, morso
    g = G('horse_bridle'); ax = V((0, d.y, d.z))
    for t_, rr in ((.10, .098), (.62, .078)): g.ring(hl(0, t_, -.01), ax, rr, .008, lea, 18, 5)
    for sx in (-1, 1):
        g.tube([hl(sx * .09, .10, -.02), hl(sx * .085, .35, -.045), hl(sx * .072, .62, -.03)], .008, lea, 5, 2)
        g.ring(hl(sx * .066, .82, -.07), (1, 0, 0), .022, .005, steel, 12, 4)
    g.tube([hl(-.085, .16, .06), hl(0, .17, .085), hl(.085, .16, .06)], .008, gold, 5, 2); g.tassel(hl(0, .20, .10), .10, kes, gold)
    skin_to(g.obj(), a, 'head')


# ---------------------------------------------------------------- cane
def dog(res):
    f = Field((0, -.55, 0), (.20, .62, .80), .0045); X = .062
    f.chain([(0, -.20, .435, .072), (0, -.05, .425, .078), (0, .10, .410, .098), (0, .19, .425, .092)], .05, .80); f.ell((0, .15, .372), (.060, .105, .074), .05); f.chain([(0, -.26, .475, .035), (0, .0, .490, .024), (0, .18, .505, .030)], .05)
    f.chain([(0, .17, .455, .080), (0, .255, .550, .058), (0, .300, .610, .052)], .05, .85)
    f.ell((0, .325, .645), (.056, .068, .052), .03, pitch=-14); f.chain([(0, .355, .628, .038), (0, .425, .603, .024), (0, .470, .592, .019)], .03); f.chain([(.012, .35, .600, .026), (.004, .445, .578, .013)], .02); f.ell((.036, .335, .618), (.022, .035, .025), .025)
    f.ell((0, .487, .600), (.013, .011, .010), .006); f.ell((.030, .378, .650), (.012, .016, .012), .012, cut=True); f.ell((.026, .372, .664), (.014, .018, .007), .012); f.chain([(.0, .485, .580, .002), (.020, .43, .588, .002), (.028, .385, .598, .002)], .005, cut=True)
    f.chain([(.055, .17, .42, .062), (.066, .115, .325, .036)], .05, .75); f.chain([(X, .115, .325, .034), (X, .130, .20, .0185), (X, .130, .17, .018), (X, .140, .055, .0145), (X, .146, .025, .0150)], .025); f.ell((X, .132, .182), (.019, .02, .022), .02)
    f.ell((.050, -.215, .40), (.044, .085, .105), .05, pitch=18); f.chain([(.058, -.17, .32, .046), (X, -.285, .185, .0185)], .04); f.chain([(X, -.292, .185, .0175), (X, -.274, .055, .0145), (X, -.268, .025, .0150)], .02); f.ell((X, -.300, .192), (.012, .014, .017), .015)
    for y in (.150, -.262):
        f.ell((X, y - .004, .020), (.0185, .028, .0175), .02)
        for t in (-.014, -.005, .005, .014): f.ell((X + t, y + .020 - abs(t) * .5, .012), (.0058, .014, .0105), .004)
    s = Coat('dog_coat'); c = s.mix(s.n1.step(.3, .7), (.27, .115, .036), (.37, .18, .065)); c = s.mix(s.fur.step(.4, .75) * .5, c, (.48, .28, .13)); c = s.mix((s.up.step(.2, .9) * s.n2.step(.3, .6) * .4), c, (.22, .10, .035))
    c = s.mix(((s.up * -1).step(-.1, .6) * .7).clamp(), c, (.52, .37, .22)); c = s.mix(s.ball((0, .26, .37), (.06, .08, .11), .4) * .8, c, (.60, .48, .34)); c = s.mix((1 - (s.z + (s.n2 - .5) * .05).step(.03, .10)) * .75, c, (.56, .44, .31))
    c = s.mix(s.ball((0, .46, .592), (.035, .055, .035), .5) * .65, c, (.10, .05, .025)); c = s.mix(s.ball((0, .489, .601), (.014, .012, .012), .15), c, (.008, .007, .007)); c = s.mix(s.ball((.030, .380, .652), (.016, .019, .012), .3) * .8, c, (.03, .015, .008))
    s.done(c, s.fur + s.fine * .5, .003); g, e = G('dog_parts'), G('dog_eyes')
    for sx in (-1, 1):
        leaf(g, (sx * .034, .300, .676), (sx * .052, .305, .772), .027, s.mat, .8, (0, -1, .2), 6, .005, 1, True); e.lathe([(.0088 * sin(pi * i / 6), -.0088 * cos(pi * i / 6)) for i in range(7)], (sx * .0285, .376, .651), (1, 0, 0), eye(), 12)
    g.tube([(0, -.255, .480), (0, -.325, .520), (0, -.370, .590), (.005, -.345, .660), (.012, -.280, .675), (.018, -.235, .640), (.020, -.235, .605)], lambda t: .029 * (1 - .32 * abs(t - .55) / .55) * (1 if t < .85 else 1 - (t - .85) * 5.5), s.mat, 12, 3)
    m = body_bake('dog', f, [g.obj(), e.obj()], 4900, res, .75, ((0, .38, .63), .14, .30), True, s.mat, .012)
    b = {'root': ((0, -.25, .44), (0, .16, .43), None, .11), 'chest': ((0, .0, .39), (0, .14, .38), 'root', .08), 'neck': ((0, .19, .48), (0, .30, .62), 'root', .06), 'head': ((0, .31, .635), (0, .48, .60), 'neck', .05), 'jaw': ((0, .35, .592), (0, .45, .576), 'head', .010),
         'tail1': ((0, -.27, .485), (0, -.365, .58), 'root', .028), 'tail2': ((0, -.365, .59), (.02, -.24, .62), 'tail1', .035)}
    for sx, n in ((1, 'r'), (-1, 'l')):
        b['ear_' + n] = ((sx * .034, .30, .68), (sx * .052, .305, .775), 'head', .018)
        for q, pts in (('f', ((.170, .420), (.112, .325), (.130, .175), (.141, .045), (.170, .012))), ('h', ((-.215, .420), (-.185, .315), (-.292, .188), (-.272, .045), (-.240, .012)))):
            for i, (nm, rr) in enumerate((('up', .050 if q == 'f' else .085), ('lo', .036), ('ca', .024), ('ho', .024))): b[f'{q}{n}_{nm}'] = ((sx * X, *pts[i]), (sx * X, *pts[i + 1]), f"{q}{n}_{('up', 'lo', 'ca')[i-1]}" if i else 'root', rr)
    a = rig('dog', m, b)
    animate(a, 'dog_idle', 120, lambda t: {'chest': ((0, 0, 0), None, (1 + .035 * sin(TAU * 4 * t), 1, 1 + .03 * sin(TAU * 4 * t))), 'neck': ((2 * sin(TAU * t), 0, 14 * (pulse(t, .3, .22) - pulse(t, .75, .2))),), 'head': ((3 * sin(TAU * t + 1), 5 * pulse(t, .3, .2), 9 * (pulse(t, .32, .2) - pulse(t, .77, .18))),),
             'jaw': ((-(5 + 4 * sin(TAU * 8 * t)) * (1 - pulse(t, .5, .2)), 0, 0),), 'tail1': ((0, 9 * sin(TAU * 4 * t), 0),), 'tail2': ((0, 11 * sin(TAU * 4 * t - .8), 0),), 'ear_r': ((14 * pulse(t, .55, .05), 0, 0),), 'ear_l': ((14 * pulse(t, .15, .05), 0, 0),)}, 2)
    wag = lambda t, n, w: {'tail1': ((0, w * sin(TAU * n * t), 0),), 'tail2': ((0, w * 1.2 * sin(TAU * n * t - .8), 0),)}
    animate(a, 'dog_walk', 19, gait(b, .9, 19 / 30, .6, FOUR, lambda t: {'neck': ((-6 + 2 * sin(TAU * 2 * t), 0, 2 * sin(TAU * t)),), 'head': ((4 - 2 * sin(TAU * 2 * t + .5), 0, 0),), 'jaw': ((-5, 0, 0),), 'chest': ((0, 0, 2 * sin(TAU * t)),), **wag(t, 1, 8)}, .45, (.03, .02), (.030, .050), .42, tuck=.40, bob=lambda t: .005 * cos(TAU * 2 * t + .6) - .012), 1)
    p = lambda t: rad(6.5) * cos(TAU * (t - .20))
    animate(a, 'dog_run', 13, gait(b, 4., 13 / 30, .24, {'hl': 0, 'hr': .10, 'fl': .44, 'fr': .55}, lambda t: {'neck': ((-10 - .7 * math.degrees(p(t)), 0, 0),), 'head': ((8 - .5 * math.degrees(p(t - .06)), 0, 0),), 'jaw': ((-9, 0, 0),), 'ear_r': ((22 + 10 * sin(TAU * t), 0, 0),), 'ear_l': ((22 + 10 * sin(TAU * t + .4), 0, 0),), 'tail1': ((16 + 6 * sin(TAU * t), 0, 0),), 'tail2': ((-6 + 10 * sin(TAU * t - .8), 0, 0),)},
                                     .45, (.04, .03), (.060, .11), .45, th=p, tuck=.25, bob=lambda t: -.012 + .022 * cos(TAU * (t - .90))), 1)
    L = Legs(b); th = rad(40); hip = np.array([-.200, .147]); off = hip - L.r0 - rot2(L.R['hr'][0][0] - L.r0, th)
    def sit(t):
        br = sin(TAU * 4 * t); o = {'root': ((40, 0, 0), (0, *off)), 'chest': ((0, 0, 0), None, (1 + .035 * br, 1, 1 + .03 * br)), 'neck': ((-14, 0, 12 * (pulse(t, .3, .2) - pulse(t, .75, .2))),), 'head': ((-20 + 2 * sin(TAU * t), 5 * pulse(t, .3, .2), 9 * (pulse(t, .32, .2) - pulse(t, .77, .18))),), 'jaw': ((-(5 + 4 * sin(TAU * 8 * t)), 0, 0),),
                                        'tail1': ((-30, 0, 10 * sin(TAU * 4 * t)),), 'tail2': ((-10, 0, 12 * sin(TAU * 4 * t - .8)),), 'ear_r': ((14 * pulse(t, .55, .05), 0, 0),)}
        for n in 'rl':
            L.put(o, 'h' + n, np.array([-.095, .030]), rad(178), rad(4), th, off); L.put(o, 'f' + n, np.array([.125, .045]), rad(96), 0, th, off)
        return o
    animate(a, 'dog_sit', 120, sit, 2)
    return a


# ---------------------------------------------------------------- capra (tipo Beetal: orecchie lunghe, naso montonino)
def goat(res):
    f = Field((0, -.62, 0), (.26, .84, 1.20), .0062); X = .080
    f.chain([(0, -.33, .665, .125), (0, -.10, .625, .158), (0, .10, .625, .158), (0, .27, .655, .130)], .06, .84); f.chain([(0, -.36, .745, .032), (0, -.05, .752, .026), (0, .24, .780, .032)], .06)
    f.ell((.078, -.31, .60), (.060, .115, .160), .07, pitch=12); f.ell((.090, .26, .63), (.055, .095, .165), .06, pitch=-12); f.ell((0, .33, .56), (.070, .085, .090), .06)
    poll, muz = V((0, .545, .985)), V((0, .735, .850)); f.chain([(0, .27, .69, .115), (0, .40, .82, .076), (0, .52, .945, .054)], .07, .74)
    d = (muz - poll).normalized(); q = V((0, -d.z, d.y)); L = (muz - poll).length; h = lambda x, a, b: (x, *(poll + d * a * L + q * b)[1:]); hp = math.degrees(atan2(d.z, d.y))
    f.chain([(*h(0, .02, 0), .054), (*h(0, .38, .006), .049), (*h(0, .72, .004), .036), (*h(0, .96, -.002), .026)], .03, .86); f.ell(h(0, .40, .034), (.024, .070, .018), .03, pitch=hp); f.chain([(*h(.024, .20, -.040), .028), (*h(.012, .88, -.026), .016)], .025)
    f.ell(h(.043, .28, .020), (.014, .021, .010), .016, pitch=hp); f.ell(h(.046, .285, .006), (.008, .014, .010), .010, pitch=hp, cut=True); f.ell(h(.018, 1.04, .012), (.005, .011, .006), .006, pitch=hp - 25, cut=True); f.chain([(*h(0, 1.08, -.014), .003), (*h(.026, .86, -.014), .003)], .006, cut=True)
    def limb(x, P, r):
        f.chain([(x + .006, *P[0], r[0]), (x + .004, *P[1], r[1])], .05, .85); f.chain([(x + .004, *P[1], r[1]), (x, *P[2], r[2])], .035); f.ell((x, *P[2]), (.024, .026, .032), .02)
        f.chain([(x, *P[2], .0225), (x, (P[2][0] + P[3][0]) / 2, (P[2][1] + P[3][1]) / 2, .0165), (x, *P[3], .0205)], .02); f.chain([(x, *P[3], .0200), (x, P[4][0] - .014, .042, .0190)], .015)
        for s_ in (-1, 1): f.chain([(x + s_ * .012, P[4][0] - .016, .032, .0150), (x + s_ * .013, P[4][0] + .010, .012, .0140)], .006)
        f.chain([(x, P[4][0] + .045, .016, .0025), (x, P[4][0] + .008, .040, .0025)], .004, cut=True)
    FR, HI = ((.260, .660), (.225, .500), (.268, .300), (.264, .085), (.284, .012)), ((-.300, .660), (-.215, .490), (-.415, .345), (-.392, .085), (-.370, .012)); limb(X, FR, (.066, .043, .027)); limb(X, HI, (.080, .062, .028))
    f.ell((.030, -.24, .445), (.055, .085, .070), .04); f.chain([(.034, -.23, .40, .014), (.038, -.22, .345, .008)], .015)
    s = Coat('goat_coat'); c = s.mix(s.n1.step(.3, .7), (.020, .014, .011), (.045, .026, .017)); c = s.mix(s.fur.step(.45, .8) * .5, c, (.085, .050, .032)); patch = s.noise(3.1, 3).step(.575, .60); wht = s.mix(s.fur.step(.3, .7), (.62, .57, .48), (.46, .40, .31))
    c = s.mix((patch * s.z.step(.36, .46)).clamp(), c, wht); c = s.mix(s.ball(h(0, .60, .045), (.018, .11, .05), .3) * .9, c, wht); c = s.mix(s.ball(h(0, 1.04, .0), (.05, .04, .04), .3) * .7, c, (.10, .065, .055)); c = s.mix(s.ball((0, -.24, .42), (.10, .12, .10)) * .7, c, (.28, .16, .13))
    c = s.mix(((1 - s.z.step(.05, .45)) * .45 + s.up.clamp() * .15).clamp() * s.n2.step(.3, .7), c, (.26, .19, .12)); c = s.mix(1 - s.z.step(.032, .040), c, (.035, .028, .022)); s.done(c, s.fur + s.fine * .3 + s.n2 * .3, .004); skin = s.mat
    horn = flat('goat_horn', (.12, .095, .070), (.05, .038, .028), 60); ears = flat('goat_ear', (.050, .032, .022), (.42, .36, .28), 26); g, e, hr = G('goat_parts'), G('goat_eyes'), G('goat_horns')
    for sx in (-1, 1):
        o = V(h(0, -.02, .040)); hr.tube([(sx * (.022 + .030 * u + .035 * sin(u * 5)), o.y - .150 * u - .012 * sin(u * 6), o.z + .125 * u + .014 * cos(u * 6)) for u in [i / 9 for i in range(10)]], lambda t: (.0165 * (1 - t) ** .6 + .003) * (1 + .06 * sin(t * 75)), horn, 9, 3, (1, .72))
        A = [V(h(.040, .06, .004)), V(h(.092, .22, -.050)), V(h(.108, .32, -.130)), V(h(.106, .38, -.215))]; P = K.smooth_path(A, 3); n = len(P) - 1
        g.sheet([[(sx * (p.x + .006 * abs(v)), p.y + v * w, p.z) for v in (-1, -.5, 0, .5, 1)] for p, w in ((p, .034 * sin(pi * min(1, .16 + .78 * i / n)) ** .7) for i, p in enumerate(P))], .005, ears); p = V(h(sx * .040, .285, .010)); e.lathe([(.0125 * sin(pi * i / 7), -.0125 * cos(pi * i / 7)) for i in range(8)], p, (1, 0, 0), eye(), 12)
    b0 = V(h(0, .72, -.040)); [g.tube([b0 + V((x, y, .01)), b0 + V((x * 1.2, y - .005, -.05)), b0 + V((x * .5, y - .012, -.095))], lambda t: .009 * (1 - t) ** .7 + .001, skin, 6, 2) for x, y in ((0, 0), (.007, -.012), (-.007, -.010))]
    for x in (-.45, 0, .45): leaf(g, (0, -.42, .755), (x * .05, -.525, .830 - abs(x) * .03), .022, skin, .5, (x, .5, .7), 5, .008)
    hr = hr.obj(); hr.vertex_groups.new(name='goat_head').add(list(range(len(hr.data.vertices))), 1, 'REPLACE'); m = body_bake('goat', f, [g.obj(), hr, e.obj()], 4900, res, .72, (h(0, .4, 0), .20, .62), True, skin, .016)
    b = {'root': ((0, -.34, .66), (0, .26, .66), None, .20), 'chest': ((0, -.10, .57), (0, .14, .57), 'root', .15), 'neck': ((0, .29, .72), (0, .42, .84), 'root', .095), 'neck2': ((0, .42, .84), (0, .53, .965), 'neck', .070), 'head': (tuple(poll), tuple(muz), 'neck2', .056), 'jaw': (h(0, .25, -.036), h(0, .98, -.026), 'head', .016), 'tail1': ((0, -.41, .75), (0, -.52, .83), 'root', .040)}
    for sx, n in ((1, 'r'), (-1, 'l')):
        b['ear_' + n] = ((sx * .055, *h(0, .10, -.01)[1:]), (sx * .108, *h(0, .36, -.19)[1:]), 'head', .034)
        for q_, pts in (('f', FR), ('h', HI)):
            for i, (nm, rr) in enumerate((('up', .080), ('lo', .052), ('ca', .030), ('ho', .030))): b[f'{q_}{n}_{nm}'] = ((sx * X, *pts[i]), (sx * X, *pts[i + 1]), f"{q_}{n}_{('up', 'lo', 'ca')[i-1]}" if i else 'root', rr)
    a = rig('goat', m, b)
    animate(a, 'goat_idle', 150, lambda t: {'chest': ((0, 0, 0), None, (1 + .02 * sin(TAU * 3 * t), 1, 1 + .015 * sin(TAU * 3 * t))), 'neck': ((2 * sin(TAU * t), 0, 6 * (pulse(t, .3, .2) - pulse(t, .75, .2))),), 'neck2': ((0, 0, 6 * (pulse(t, .31, .2) - pulse(t, .76, .2))),), 'head': ((2 * sin(TAU * t + 1), 4 * pulse(t, .3, .2), 10 * (pulse(t, .33, .18) - pulse(t, .78, .18))),), 'jaw': ((-(4 + 4 * cos(TAU * 7 * t)), 0, 5 * sin(TAU * 7 * t)),),
             'tail1': ((0, 0, 22 * sin(TAU * 10 * t) * pulse(t, .55, .12)),), 'ear_r': ((0, -10 * pulse(t, .6, .05), 0),), 'ear_l': ((0, 10 * pulse(t, .2, .05), 0),)}, 2)
    animate(a, 'goat_walk', 24, walk(b, .85, .8, .62, k=.6, c0=(.05, .01), lift=(.060, .065), shift=.35, bob=lambda t: .006 * cos(TAU * 2 * t + .6) - .014), 1)
    animate(a, 'goat_eat', 120, graze(b, h(0, 1.08, -.012), -11, .035, -72), 2)
    return a


# ---------------------------------------------------------------- uccelli
def planes(name, c, span, chord, m, k, n=12):
    """Ali aperte, nascoste nel corpo in scala 1/k: la clip di volo le ingrandisce dalla spalla."""
    out = []
    for sx, sd in ((1, 'r'), (-1, 'l')):
        g = G(f'{name}_wing_{sd}'); rows = []
        for i in range(n + 1):
            u = i / n; le = chord * (.30 * sin(pi * min(1, u * 1.15)) - .75 * max(0, u - .45) ** 1.4); w = chord * (1 if u < .55 else 1 - .72 * ((u - .55) / .45) ** 1.3) * (1 - (.16 if u > .5 else .07) * (i % 2))
            rows.append([(c[0] + span * u, c[1] + le - w * v, c[2] + chord * .16 * sin(pi * min(1, v * .75 + .12))) for v in (0, .18, .5, 1)])
        g.sheet([[(sx * x, y, z) for x, y, z in r] for r in rows], .012 * chord, m); o = g.obj(); o.modifiers.clear(); C = V((-sx * c[0], -c[1], c[2])); g1, g2 = (o.vertex_groups.new(name=f'{name}_wing{i}_{sd}') for i in (1, 2))
        for v in o.data.vertices:
            u = abs(v.co.x - C.x) / span; q = max(0, min(1, (u - .34) / .16)); g1.add([v.index], 1 - q, 'REPLACE') if q < 1 else None; g2.add([v.index], q, 'REPLACE') if q else None
        o.data.transform(Matrix.Translation(C) @ Matrix.Scale(1 / k, 4) @ Matrix.Translation(-C)); out.append(o)
    return out


def wingbones(c, span, k):
    b = {}
    for sx, n in ((1, 'r'), (-1, 'l')): P = [(sx * (c[0] + span * u / k), c[1], c[2]) for u in (0, .42, 1)]; b['wing1_' + n] = (P[0], P[1], 'root', None); b['wing2_' + n] = (P[1], P[2], 'wing1_' + n, None)
    return b


def flap(o, t, k, a=38, mid=8):
    """Battuta: scende distesa, risale piegata al polso."""
    f = mid + a * cos(TAU * t); g = -8 + 26 * sin(TAU * t + pi); up = max(0, -sin(TAU * t))
    for sx, n in ((1, 'r'), (-1, 'l')): o['wing1_' + n] = ((0, -sx * f, sx * 5 * up), None, (k, k, k)); o['wing2_' + n] = ((0, -sx * g, -sx * 22 * up),)
    return o


def birdlegs(b): return {n: (yz(b['leg_' + n][0]), yz(b['leg_' + n][1])) for n in 'rl'}


def putleg(o, n, P, H, F, rot=0.):
    """Zampa come biella dall'anca H alla caviglia F: gamba e piede sono ossa indipendenti dal tronco."""
    v, r = F - H, P[1] - P[0]; o['leg_' + n] = ((math.degrees(wr(ang(v) - ang(r))), 0, 0), (0, *(H - P[0])), (1, norm(v) / norm(r), 1)); o['foot_' + n] = ((rot, 0, 0), (0, *(F - P[1])))


def strut(b, speed, cycle, lift, extra, duty=.62, bob=.006, toe=-48):
    P = birdlegs(b); sweep = speed * cycle * duty; sm = lambda u: u * u * (3 - 2 * u)
    def fn(t):
        z0 = bob * (cos(TAU * 2 * t + 1) - 1); o = {'root': ((0, 2.5 * sin(TAU * t + .4), 0), (0, 0, z0))}
        for n, p in (('r', 0), ('l', .5)):
            u = (t - p) % 1
            if u < duty: s, z, r = sweep * (.5 - u / duty), 0, 0
            else: q = (u - duty) / (1 - duty); s, z, r = sweep * (sm(q) - .5), lift * sin(pi * q), toe * sin(pi * min(1, q * 1.1))
            putleg(o, n, P[n], P[n][0] + np.array([0, z0]), P[n][1] + np.array([s, z]), r)
        o.update(extra(t)); return o
    return fn


def foot(g, x, y, r, L, m, back=.6):
    for a in (-32, 0, 32): g.tube([(x, y, r * 1.6), (x + sin(rad(a)) * L * .5, y + cos(rad(a)) * L * .5, r * 1.5), (x + sin(rad(a)) * L, y + cos(rad(a)) * L, r * .6)], lambda t: r * (1 - .5 * t), m, 6, 2)
    g.tube([(x, y, r * 1.6), (x, y - L * back, r * .7)], lambda t: r * (1 - .5 * t), m, 6, 1)


def plume(g, pts, w, m, side=(1, 0, 0), t=.0015, fold=.35):
    """Penna curva lungo una linea."""
    p = K.smooth_path(pts, 2); n = len(p) - 1; R = []
    for i, q in enumerate(p):
        k = i / n; d = (p[min(n, i + 1)] - p[max(0, i - 1)]).normalized(); s = (V(side) - d * d.dot(V(side))).normalized(); u = s.cross(d); h = w * min(1, .45 + k * 2) * (1 - max(0, (k - .72) / .28) ** 2.2) + .0008; R.append([q + s * h * v - u * abs(v) * h * fold for v in (-1, 0, 1)])
    g.sheet(R, t, m)


def egret(res):
    f = Field((0, -.24, .10), (.09, .30, .56), .0032)
    f.chain([(0, -.10, .245, .030), (0, -.03, .265, .050), (0, .045, .285, .052), (0, .085, .300, .036)], .04, .85); f.ell((.036, -.045, .272), (.020, .105, .042), .02, pitch=16); f.chain([(0, -.10, .245, .024), (0, -.175, .212, .010)], .03, 1.3)
    f.chain([(0, .075, .300, .032), (0, .112, .335, .0175), (0, .108, .375, .0130), (0, .092, .410, .0118), (0, .092, .442, .0118), (0, .110, .468, .0145)], .022); f.ell((0, .125, .474), (.0165, .027, .0175), .012, pitch=-8)
    for sx in (1,): f.ell((.028, -.012, .215), (.017, .026, .036), .02)
    s = Coat('egret_coat'); c = s.mix(s.fur.step(.3, .7) * .5, (.86, .85, .82), (.70, .69, .66)); c = s.mix(s.ball((0, .115, .488), (.03, .035, .014), .7) * .45, c, (.75, .42, .16)); c = s.mix(((s.up * -1).step(.2, 1) * .35), c, (.62, .58, .50))
    s.done(c, s.fur + s.noise(45, 2, (1, .35, 1)) * 1.2, .003); W = flat('egret_quill', (.86, .85, .82), (.74, .73, .70), 90, (1, .1, 1)); white = K.plain('egret_wing', (.84, .83, .80), .8); bill = flat('egret_bill', (.72, .36, .035), (.62, .26, .02), 30); leg = flat('egret_leg', (.045, .042, .034), (.02, .02, .017), 90)
    g, e = G('egret_parts'), G('egret_eyes'); g.tube([(0, .143, .4745), (0, .175, .471), (0, .212, .463)], lambda t: .0088 * (1 - t) ** .8 + .0008, bill, 10, 3, (1.1, .75))
    for sx in (-1, 1):
        g.ring((sx * .0128, .1405, .4785), (sx, .3, 0), .0045, .0014, bill, 9, 4); e.lathe([(.0042 * sin(pi * i / 5), -.0042 * cos(pi * i / 5)) for i in range(6)], (sx * .0122, .1400, .4785), (1, 0, 0), eye(), 8)
        for i in range(6): plume(g, [(sx * (.058 - .003 * i), .02 - .018 * i, .282 - .006 * i), (sx * (.060 - .005 * i), -.06 - .018 * i, .262 - .008 * i), (sx * (.030 - .004 * i), -.135 - .013 * i, .226 - .006 * i)], .013, W, (0, .3, 1), .0012, .25 * sx)
        x = sx * .026; g.tube([(x, -.008, .200), (x, -.012, .150), (x, -.016, .112), (x, -.006, .055), (x, .004, .008)], lambda t: .0062 - .0022 * min(1, t * 2) + .0018 * pulse(t, .5, .08), leg, 8, 3); foot(g, x, .004, .0034, .052, leg)
    for i in range(5): plume(g, [((i - 2) * .008, -.12, .240), ((i - 2) * .010, -.165, .222), ((i - 2) * .012, -.212, .198)], .011, W, (1, 0, 0), .0012, .2)
    sh, k = (.030, .035, .295), 40; wings = planes('egret', sh, .43, .155, white, k)
    m = body_bake('egret', f, [g.obj(), e.obj(), *wings], 4800, res, .8, None, False, s.mat, .008)
    b = {'root': ((0, -.12, .25), (0, .06, .29), None, .05), 'neck1': ((0, .085, .31), (0, .108, .385), 'root', .024), 'neck2': ((0, .105, .39), (0, .100, .455), 'neck1', .018), 'head': ((0, .108, .466), (0, .20, .466), 'neck2', .020), 'tail': ((0, -.13, .238), (0, -.21, .20), 'root', .018),
         **wingbones(sh, .43, k)}
    for sx, n in ((1, 'r'), (-1, 'l')): b['leg_' + n] = ((sx * .026, -.010, .185), (sx * .026, .003, .014), None, .017); b['foot_' + n] = ((sx * .026, .003, .014), (sx * .026, .045, .003), None, .016)
    a = rig('egret', m, b)
    animate(a, 'egret_idle', 150, lambda t: {'neck1': ((-7 * pulse(t, .35, .12) + 1.5 * sin(TAU * t), 0, 0), None), 'neck2': ((9 * pulse(t, .35, .12), 0, 10 * (pulse(t, .62, .12) - pulse(t, .12, .1))),), 'head': ((-3 * pulse(t, .35, .12) + 3 * sin(TAU * t + 1), 0, 28 * (pulse(t, .64, .12) - pulse(t, .13, .1))),), 'tail': ((3 * sin(TAU * 2 * t), 0, 0),)}, 2)
    animate(a, 'egret_walk', 21, strut(b, .4, .7, .040, lambda t: {'neck1': ((-9 * sin(TAU * 2 * t), 0, 0),), 'neck2': ((11 * sin(TAU * 2 * t), 0, 0),), 'head': ((-2 * sin(TAU * 2 * t), 0, 0),)}), 1)
    P = birdlegs(b); r0 = yz(b['root'][0])
    def fly(t):
        th = rad(-14 + 2 * sin(TAU * t)); z0 = -.022 * cos(TAU * t - .5); o = flap({'root': ((math.degrees(th), 0, 0), (0, 0, z0)), 'neck1': ((62, 0, 0),), 'neck2': ((-118, 0, 0),), 'head': ((66 - 2 * sin(TAU * t), 0, 0),), 'tail': ((6, 0, 0),)}, t, k)
        for i, n in enumerate('rl'): H = r0 + rot2(P[n][0] - r0, th) + np.array([0, z0]); d = rad(-172 + 3 * sin(TAU * t - .8 - i * .3)); putleg(o, n, P[n], H, H + .19 * np.array([cos(d), sin(d)]), -168)
        return o
    animate(a, 'egret_fly', 24, fly, 1)
    return a


def rooster(res):
    f = Field((0, -.20, .08), (.12, .26, .50), .0036)
    f.chain([(0, -.10, .285, .040), (0, -.02, .255, .072), (0, .055, .250, .076), (0, .095, .285, .052)], .05, .84); f.ell((.058, -.015, .265), (.020, .090, .050), .025, pitch=-14); f.chain([(0, -.09, .295, .040), (0, -.145, .335, .022)], .04)
    f.chain([(0, .075, .295, .056), (0, .110, .350, .036), (0, .122, .392, .026)], .035); f.ell((0, .132, .410), (.0195, .027, .022), .012); f.ell((.038, .005, .185), (.024, .034, .046), .025)
    s = Coat('rooster_coat'); c = s.mix(s.n2.step(.3, .7), (.16, .030, .010), (.26, .060, .014)); c = s.mix((1 - (s.z - s.y * .25 + (s.n2 - .5) * .05).step(.205, .245)), c, (.010, .012, .011))
    hk = s.ball((0, .100, .355), (.09, .060, .085), .35); c = s.mix(hk, c, s.mix(s.noise(60, 3, (1, 1, .15)).step(.35, .65), (.62, .24, .025), (.78, .42, .07))); c = s.mix(s.ball((.075, -.03, .262), (.05, .075, .020), .4), c, (.008, .030, .026)); c = s.mix(s.ball((0, .140, .408), (.04, .024, .024), .3), c, (.48, .022, .014))
    s.done(c, s.fur * .6 + s.noise(55, 2, (1, .5, .6)) * 1.8, .004)
    red = flat('comb', (.50, .018, .012), (.36, .010, .008), 80); beak = flat('beak', (.45, .28, .09), (.30, .16, .05), 40); leg = flat('roost_leg', (.50, .32, .07), (.34, .19, .04), 160); tl = flat('roost_tail', (.006, .035, .026), (.004, .010, .012), 40, (1, 1, .2)); gold = flat('hackle', (.70, .30, .035), (.42, .12, .012), 120, (1, 1, .12)); rust = flat('saddle', (.42, .10, .015), (.24, .045, .008), 120, (1, .15, 1))
    g, e = G('rooster_parts'), G('rooster_eyes')
    comb = [(.158, .423), (.160, .440), (.152, .437), (.150, .462), (.141, .445), (.134, .474), (.126, .449), (.116, .475), (.111, .449), (.097, .464), (.098, .438), (.106, .428), (.130, .425)]; g.prism(comb, -.0028, .0028, red, .0012)
    g.tube([(0, .150, .413), (0, .168, .411), (0, .183, .402)], lambda t: .0095 * (1 - t) ** .7 + .0008, beak, 9, 3, (.8, 1))
    for sx in (-1, 1):
        leaf(g, (sx * .010, .148, .398), (sx * .013, .146, .360), .010, red, .2, (0, 1, 0), 5, .004, .6); leaf(g, (sx * .021, .122, .404), (sx * .022, .118, .384), .007, flat('lobe', (.55, .30, .22)), .1, (sx, 0, 0), 4, .003); e.lathe([(.0045 * sin(pi * i / 5), -.0045 * cos(pi * i / 5)) for i in range(6)], (sx * .0168, .142, .4145), (1, 0, 0), eye(), 8)
        x = sx * .036; g.tube([(x, .005, .155), (x, -.010, .118), (x, .008, .010)], lambda t: .0085 - .0025 * min(1, t * 2), leg, 9, 3); foot(g, x, .008, .0050, .055, leg, .5); g.tube([(x, -.004, .050), (x - sx * .010, -.024, .054)], lambda t: .0035 * (1 - t) + .0005, leg, 6, 1)
        for i in range(4): plume(g, [(sx * .071, .035 - .022 * i, .262 - .007 * i), (sx * .075, -.03 - .020 * i, .250 - .006 * i), (sx * .060, -.095 - .012 * i, .252 - .010 * i)], .015, rust if i < 2 else tl, (0, .2, 1), .0015, .2 * sx)
        for i in range(5): plume(g, [(sx * (.016 + .012 * i), -.085, .315 - .006 * i), (sx * (.027 + .011 * i), -.130, .300 - .012 * i), (sx * (.034 + .011 * i), -.160, .262 - .012 * i)], .010, gold, (sx * .6, .3, .5), .0014)
        for i, (h, y, z2, w) in enumerate(((.52, -.27, .36, .021), (.485, -.29, .315, .021), (.445, -.285, .285, .021), (.41, -.27, .27, .021), (.375, -.255, .27, .021))): X = sx * (.006 + .007 * i); plume(g, [(X, -.125, .325), (X * 1.3, -.165, h - .06), (X * 1.6, -.215, h), (X * 1.9, y - .02, (h + z2) / 2 + .02), (X * 2.1, y - .03, z2)], w, tl, (.45 * sx, .5, .6), .0015, .3)
    m = body_bake('rooster', f, [g.obj(), e.obj()], 4900, res, .55, None, False, s.mat, .008)
    b = {'root': ((0, -.08, .27), (0, .06, .26), None, .07), 'neck': ((0, .088, .31), (0, .118, .385), 'root', .038), 'head': ((0, .125, .400), (0, .180, .405), 'neck', .024), 'tail': ((0, -.13, .325), (0, -.24, .40), 'root', .075), }
    for sx, n in ((1, 'r'), (-1, 'l')): b['leg_' + n] = ((sx * .036, .0, .160), (sx * .036, .006, .018), None, .022); b['foot_' + n] = ((sx * .036, .006, .018), (sx * .036, .050, .004), None, .020)
    a = rig('rooster', m, b); q = lambda t, *c: sum(pulse(t, x, .05) for x in c)
    animate(a, 'rooster_idle', 120, lambda t: {'neck': ((3 * sin(TAU * t) - 8 * q(t, .2, .28, .7), 0, 12 * (pulse(t, .45, .1) - pulse(t, .85, .1))), None), 'head': ((5 * q(t, .22, .30, .72), 0, 25 * (pulse(t, .46, .09) - pulse(t, .86, .09))),), 'tail': ((3 * sin(TAU * 2 * t), 0, 2 * sin(TAU * t)),), 'root': ((1.2 * sin(TAU * t), 0, 0), None)}, 2)
    animate(a, 'rooster_walk', 15, strut(b, .5, .5, .045, lambda t: {'neck': ((-9 * sin(TAU * 2 * t), 0, 0),), 'head': ((9 * sin(TAU * 2 * t), 0, 0),), 'tail': ((3 * sin(TAU * 2 * t + 1), 0, 3 * sin(TAU * t)),)}), 1)
    P = birdlegs(b); r0 = yz(b['root'][0])
    def peck(t):
        dn = min(1, max(0, t / .14)) * min(1, max(0, (1 - t) / .16)); dn = dn * dn * (3 - 2 * dn); hit = sum(pulse(t, x, .055) for x in (.25, .40, .55, .70)); th = rad(-46 * dn); o = {'root': ((-46 * dn, 0, 0), (0, 0, -.01 * dn)), 'neck': ((-(52 + 22 * hit) * dn, 0, 0), None, (1, 1 + .16 * dn, 1)), 'head': ((18 * dn, 0, 0),), 'tail': ((14 * dn, 0, 0),)}
        for n in 'rl': putleg(o, n, P[n], r0 + rot2(P[n][0] - r0, th * .35), P[n][1])
        return o
    animate(a, 'rooster_peck', 60, peck, 1)
    return a


def feather_mat():
    """Penna del pavone dipinta da noi: stelo, barbe bronzo-verdi, ocello. Alpha a ritaglio."""
    W, H = 128, 1024; v, x = np.mgrid[0:H, 0:W]; v = (v + .5) / H; x = (x + .5) / W * 2 - 1; ax = np.abs(x); rng = np.random.default_rng(3)
    comb = rng.random(4096)[((v * 150 - ax * 9) * 1).astype(int) % 4096]; w = np.interp(v, (0, .05, .45, .80, .90, .96, 1), (.10, .22, .50, .74, .92, .72, .0)); A = (ax < w * (.72 + .28 * comb)) | (ax < .05)
    col = np.array([.075, .115, .030]) * (.55 + .8 * comb[..., None]) + np.array([.055, .030, .004]) * np.clip(1 - ax / .6, 0, 1)[..., None]
    r = lambda cv, rx, rv: np.sqrt((x / rx) ** 2 + ((v - cv) / rv) ** 2)      # ocello, dal bordo al cuore
    for cv, rx, rv, c in ((.905, .86, .070, (.10, .16, .03)), (.905, .70, .057, (.30, .15, .03)), (.905, .60, .048, (.22, .10, .02)), (.900, .44, .036, (.0, .22, .24)), (.896, .27, .023, (.008, .012, .11))): col[r(cv, rx, rv) < 1] = c
    col[ax < .035 * (1 - v * .6)] = (.42, .36, .24); s = np.where(col <= .0031308, col * 12.92, 1.055 * np.maximum(col, 1e-6) ** (1 / 2.4) - .055)
    im = bpy.data.images.new('peacock_feather', W, H, alpha=True); im.pixels.foreach_set(np.dstack((s, A)).astype('f4').ravel()); im.pack()
    m = K.plain('peacock_feather', (1, 1, 1), .42); nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; q = nt.nodes.new('ShaderNodeMath'); q.operation = 'GREATER_THAN'; q.inputs[1].default_value = .5
    nt.links.new(t.outputs[0], b.inputs['Base Color']); nt.links.new(t.outputs[1], q.inputs[0]); nt.links.new(q.outputs[0], b.inputs['Alpha']); return m


def feathers(name, bone, rows, m, c=None, k=1.):
    """rows: [(punti, mezza larghezza, vettore laterale)] -> strisce con la penna lungo V, legate all'osso; in scala 1/k attorno a c."""
    vs, fs, uv = [], [], []
    for pts, w, sd in rows:
        n = len(pts) - 1
        for i, p in enumerate(pts):
            for e in (-1, 1): vs.append(V(p) + V(sd) * (w * e)); uv.append((.5 + e * .5, i / n))
            if i: j = len(vs); fs.append((j - 4, j - 3, j - 1, j - 2))
    if c: vs = [V(c) + (v - V(c)) / k for v in vs]
    me = bpy.data.meshes.new(name); me.from_pydata([(-v.x, -v.y, v.z) for v in vs], [], fs); me.materials.append(m); l = me.uv_layers.new(name='UVMap'); me.shade_smooth()
    for q in me.loops: l.data[q.index].uv = uv[q.vertex_index]
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.vertex_groups.new(name=bone).add(list(range(len(vs))), 1, 'REPLACE'); return o


def peacock(res):
    import random; rr = random.Random(5); f = Field((0, -.40, .16), (.17, .36, 1.0), .0052)
    f.chain([(0, -.30, .475, .035), (0, -.18, .465, .075), (0, -.05, .445, .108), (0, .07, .455, .115), (0, .145, .510, .088)], .05, .84); f.chain([(0, .135, .530, .082), (0, .185, .640, .050), (0, .190, .760, .034), (0, .200, .845, .029)], .05); f.ell((0, .222, .872), (.0245, .038, .027), .018, pitch=-8); f.ell((.078, -.05, .465), (.030, .150, .070), .03, pitch=-6); f.ell((.052, .0, .345), (.034, .048, .075), .04)
    s = Coat('peacock_coat'); sc_ = s.noise(70, 2, (1, .8, .8)); blue = s.mix(sc_.step(.3, .7), (.004, .030, .26), (.010, .10, .46)); c = s.mix((s.z + (s.n2 - .5) * .05).step(.40, .50), (.010, .022, .030), blue)
    back = (s.y * -1 + s.z * .55 + (s.n2 - .5) * .05).step(.20, .27); c = s.mix(back, c, s.mix(sc_.step(.4, .62), (.012, .055, .020), (.12, .20, .035))); bars = (s.noise(24, 3, (.5, 1, 1.3))).step(.47, .53)
    c = s.mix(s.ball((.10, -.055, .475), (.055, .150, .068), .25), c, s.mix(bars, (.045, .035, .028), (.46, .37, .25))); c = s.mix(s.ball((.10, -.17, .440), (.06, .085, .035), .3), c, (.26, .085, .022)); c = s.mix(s.ball((.030, .236, .868), (.018, .028, .008), .2), c, (.72, .72, .68)); c = s.mix(s.ball((.030, .240, .886), (.018, .024, .0045), .2), c, (.72, .72, .68))
    s.done(c, s.fur * .5 + sc_ * 1.4, .003); bill = flat('pea_bill', (.20, .17, .14), (.10, .08, .07), 40); leg = flat('pea_leg', (.17, .13, .10), (.08, .06, .05), 160); tip = flat('pea_crest', (.006, .07, .30), (.004, .03, .16), 60); rust = flat('pea_quill', (.30, .10, .026), (.16, .045, .012), 110, (1, .1, 1)); g, e = G('peacock_parts'), G('peacock_eyes')
    g.tube([(0, .252, .873), (0, .280, .870), (0, .303, .858)], lambda t: .0105 * (1 - t) ** .7 + .001, bill, 9, 3, (.85, 1))
    for i in range(9): y = (i - 4) / 4; T = V((0, .200 + .062 * y, .985 - .018 * y * y)); g.tube([(0, .212 + .010 * y, .892), T], lambda t: .0012, tip, 4, 1); leaf(g, T - V((0, 0, .010)), T + V((0, .004 * y, .020)), .009, tip, .1, (1, 0, 0), 4, .002)
    for sx in (-1, 1):
        x = sx * .050; e.lathe([(.0058 * sin(pi * i / 5), -.0058 * cos(pi * i / 5)) for i in range(6)], (sx * .0205, .237, .877), (1, 0, 0), eye(), 8); g.tube([(x, .0, .32), (x, -.018, .20), (x, .004, .016)], lambda t: .0115 - .0035 * min(1, t * 2), leg, 9, 3); foot(g, x, .004, .0066, .075, leg, .45)
        for i in range(5): plume(g, [(sx * .102, .0 - .02 * i, .470 - .012 * i), (sx * .100, -.12 - .02 * i, .450 - .010 * i), (sx * .062, -.25 - .012 * i, .425 - .008 * i)], .020, rust, (0, .2, 1), .0018, .2 * sx)
    pen = feather_mat(); fold = []; c0 = (0, -.17, .47)
    for i in range(34):          # strascico: penne corte sopra, lunghe sotto
        q = i / 33; v = ((i * .618) % 1) * 2 - 1; L_ = 1.28 - .85 * q; X = v * (.17 - .05 * q); z = .060 + .20 * q ** 1.2 + .012 * rr.random(); y0 = -.10 - .05 * (1 - q); P = [(X * .30, y0, .505 - .05 * abs(v)), (X * .55, y0 - L_ * .22, .485 - .05 * abs(v) - .02 * (1 - q)), (X * .8, y0 - L_ * .5, .30 + .10 * q - .03 * abs(v)), (X * .95, y0 - L_ * .78, z + .055), (X, y0 - L_, z)]
        fold.append((P, .042, V((1, 0, -v * .55)).normalized()))
    fan = []
    for j, (L_, n) in enumerate(((1.16, 33), (1.00, 30), (.84, 27), (.68, 23), (.53, 19), (.39, 15))):
        for i in range(n):
            an = rad(-104 + 208 * (i + .5 * (j % 2)) / (n - 1 + .5 * (j % 2))) + rr.uniform(-.012, .012); l = L_ * rr.uniform(.985, 1.015); D = V((sin(an), 0, cos(an))); fan.append(([V(c0) + D * (l * u) + V((0, .012 * j - .10 * u + .16 * u * u, 0)) for u in (.04, .36, .70, 1)], .058, V((cos(an), 0, -sin(an)))))
    k = 60; m = body_bake('peacock', f, [g.obj(), e.obj(), feathers('train', 'peacock_train', fold, pen), feathers('fan', 'peacock_fan', fan, pen, c0, k)], 6400, res, .45, ((0, .21, .87), .10, .70), False, s.mat, .012)
    b = {'root': ((0, -.16, .46), (0, .08, .46), None, .12), 'neck': ((0, .155, .56), (0, .190, .70), 'root', .058), 'neck2': ((0, .190, .70), (0, .200, .845), 'neck', .040), 'head': ((0, .205, .865), (0, .290, .870), 'neck2', .038), 'train': (c0, (0, -.90, .28), 'root', None), 'fan': (c0, (0, -.17, .49), 'root', None)}
    for sx, n in ((1, 'r'), (-1, 'l')): b['leg_' + n] = ((sx * .05, .0, .335), (sx * .05, .002, .020), None, .030); b['foot_' + n] = ((sx * .05, .002, .020), (sx * .05, .065, .005), None, .026)
    a = rig('peacock', m, b)
    animate(a, 'peacock_idle', 150, lambda t: {'root': ((1.2 * sin(TAU * t), 0, 0), None), 'neck': ((2 * sin(TAU * t), 0, 10 * (pulse(t, .3, .15) - pulse(t, .75, .15))), None), 'neck2': ((-2 * sin(TAU * t + .5), 0, 10 * (pulse(t, .31, .15) - pulse(t, .76, .15))),), 'head': ((3 * sin(TAU * 2 * t), 0, 22 * (pulse(t, .33, .12) - pulse(t, .78, .12))),), 'train': ((-1.2 * sin(TAU * t), 0, 1.5 * sin(TAU * t + 1)),)}, 2)
    animate(a, 'peacock_walk', 27, strut(b, .6, .9, .070, lambda t: {'neck': ((-7 * sin(TAU * 2 * t), 0, 0),), 'neck2': ((9 * sin(TAU * 2 * t), 0, 0),), 'head': ((-2 * sin(TAU * 2 * t), 0, 0),), 'train': ((.8 * sin(TAU * 2 * t), 0, 3.5 * sin(TAU * t)),)}), 1)
    P = birdlegs(b); r0 = yz(b['root'][0])
    def dance(t):          # ruota aperta e fremente, passi sul posto
        yaw = 9 * sin(TAU * t); o = {'root': ((-5 + 1.5 * sin(TAU * 2 * t), 0, yaw), (0, 0, -.006)), 'neck': ((14, 0, 0),), 'neck2': ((-9 + 3 * sin(TAU * 4 * t), 0, 6 * sin(TAU * t + 1)),), 'head': ((0, 0, 10 * sin(TAU * 2 * t)),), 'train': ((0, 0, 0), None, (.02, .02, .02)), 'fan': ((9 + 2.5 * sin(TAU * 2 * t) + .8 * sin(TAU * 40 * t), 1.6 * sin(TAU * 40 * t + 1), 0), None, (k, k, k))}
        for n, p in (('r', 0), ('l', .125)): u = (t * 4 - p * 4) % 1; z = .035 * sin(pi * u / .4) if u < .4 else 0; putleg(o, n, P[n], P[n][0] + np.array([0, -.006]), P[n][1] + np.array([0, z]), -z * 700)
        return o
    animate(a, 'peacock_dance', 120, dance, 1)
    return a


def parrot(res):
    f = Field((0, -.12, .0), (.05, .09, .24), .0022); f.chain([(0, -.055, .070, .010), (0, -.030, .092, .021), (0, .000, .125, .0265), (0, .018, .150, .020)], .015, .92); f.ell((0, .030, .172), (.0175, .021, .0185), .010); f.ell((.020, -.028, .108), (.009, .040, .018), .008, pitch=38)
    s = Coat('parrot_coat'); c = s.mix(s.fur.step(.3, .7), (.10, .36, .035), (.17, .50, .07)); c = s.mix(s.ball((.024, -.032, .104), (.014, .044, .018), .3) * .8, c, (.035, .20, .025)); ring = s.ball((0, .022, .1595), (.05, .05, .0042), .3); c = s.mix(ring, c, s.mix(s.y.step(.018, .024), (.62, .12, .16), (.012, .012, .012))); c = s.mix(s.ball((.018, .040, .176), (.0055, .0042, .0042), .2), c, (.004, .003, .003)); s.done(c, s.fur, .002)
    red = flat('parrot_bill', (.55, .022, .012), (.40, .012, .008)); tl = flat('parrot_tail', (.05, .30, .10), (.03, .20, .16), 60, (1, .1, 1)); wm = K.plain('parrot_wing', (.055, .27, .030), .7); g = G('parrot_parts'); g.tube([(0, .046, .176), (0, .060, .172), (0, .062, .160)], lambda t: .0082 * (1 - t) ** .6 + .0008, red, 6, 1)
    for x in (-.006, .006): plume(g, [(x, -.045, .082), (x * .8, -.130, .046), (x * .4, -.225, .012)], .0085, tl, (1, 0, 0), .0015, .2)
    lg = G('parrot_legs')
    for sx in (-1, 1): lg.tube([(sx * .010, .004, .100), (sx * .012, .010, .049)], lambda t: .0030, flat('parrot_leg', (.22, .18, .15)), 4, 1)
    sh, k = (.012, .010, .140), 30; lg = lg.obj(); lg.vertex_groups.new(name='parrot_legs').add(list(range(len(lg.data.vertices))), 1, 'REPLACE'); m = body_bake('parrot', f, [g.obj(), lg, *planes('parrot', sh, .19, .062, wm, k, 5)], 780, res, .7, None, False, s.mat, .006)
    b = {'root': ((0, -.03, .09), (0, .015, .145), None, .03), 'head': ((0, .025, .160), (0, .055, .176), 'root', .020), 'tail': ((0, -.050, .080), (0, -.22, .014), 'root', .016), 'legs': ((0, .004, .095), (0, .010, .050), 'root', None), **wingbones(sh, .19, k)}
    m.data.transform(Matrix.Translation((0, 0, -.047))); dn = lambda q: (q[0], q[1], q[2] - .047); a = rig('parrot', m, {n: (dn(q[0]), dn(q[1]), *q[2:]) for n, q in b.items()})      # origine sotto le zampe, coda piu' giu' del posatoio
    animate(a, 'parrot_idle', 120, lambda t: {'root': ((1.5 * sin(TAU * t), 0, 0), None), 'head': ((6 * pulse(t, .5, .08) + 2 * sin(TAU * 2 * t), 12 * pulse(t, .3, .1), 35 * (pulse(t, .25, .14) - pulse(t, .72, .14))),), 'tail': ((2 * sin(TAU * 2 * t), 0, 0),)}, 2)
    animate(a, 'parrot_fly', 12, lambda t: flap({'root': ((-42 + 2 * sin(TAU * t), 0, 0), (0, 0, -.010 * cos(TAU * t - .5))), 'head': ((38, 0, 0),), 'tail': ((22 + 4 * sin(TAU * t), 0, 0),), 'legs': ((0, 0, 0), None, (.05, .05, .05))}, t, k, 42, 6), 1)
    return a




V_ = lambda r, z, fy=0: {'side': ((r * 2.0, -fy, z * 1.05), (0, -fy, z * .85), 50), '34': ((r * 1.35, -r * 1.5 - fy, z * 1.3), (0, -fy, z * .8), 50), 'back': ((-r * 1.3, r * 1.5, z * 1.4), (0, -fy, z * .8), 50), 'head': ((r * .55, -r * 1.05 - fy, z * 1.3), (0, -r * .47 - fy * .3, z * 1.12), 65)}
VIEWS = {'horse': V_(2.8, 1.25, .2), 'buffalo': V_(2.3, .9, .2), 'cow': V_(2.3, .9, .2), 'dog': V_(.85, .45, .05), 'egret': V_(.55, .32), 'rooster': V_(.55, .32), 'goat': V_(1.35, .55, .1), 'peacock': V_(1.35, .55, -.3), 'parrot': V_(.32, .12)}
ASSETS = {f.__name__: f for f in (buffalo, cow, horse, dog, egret, rooster, goat, peacock, parrot)}
LODS = {'buffalo': 1480, 'cow': 1480, 'horse': 1480, 'dog': 1200, 'goat': 1400}
RES = {'buffalo': 1024, 'cow': 1024, 'horse': 1024, 'goat': 768, 'parrot': 256}
FILM = {'horse_idle': (0,), 'horse_walk': (0, 12), 'horse_trot': (0, 5, 11), 'horse_canter': (0, 4, 8, 12), 'horse_eat': (0,), 'cow_idle': (0,), 'peacock_idle': (0,), 'egret_idle': (0,), 'buffalo_eat': (0, 28), 'cow_walk': (0, 12), 'cow_eat': (0,), 'dog_walk': (0, 5, 10, 15), 'dog_run': (0, 3, 6, 8, 10), 'dog_sit': (0,), 'egret_walk': (0, 10), 'egret_fly': (0, 6, 12, 18), 'rooster_walk': (0, 7), 'rooster_peck': (24, 30), 'goat_walk': (0, 12), 'goat_eat': (0,), 'peacock_walk': (0,), 'peacock_dance': (0, 40), 'parrot_fly': (0, 6)}


def clip(r, name):
    ad = r.animation_data; ad.action = act = bpy.data.actions[name]; ad.action_slot = act.slots[0]


def probe(r, name):
    """Controllo: quota minima della mesh e velocita' dei piedi a terra."""
    sc = bpy.context.scene; clip(r, name); act = bpy.data.actions[name]; n = int(act.frame_range[1]); m = next(c for c in r.children if c.name == r.name + '_mesh'); low = []; T = {b.name: [] for b in r.pose.bones if b.name.endswith('_ho') or '_foot_' in b.name}
    for f in range(n + 1):
        sc.frame_set(f); e = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); low.append(min(v.co.z for v in q.vertices)); e.to_mesh_clear()
        for b in T: T[b].append(r.pose.bones[b].head.copy())
    v = [(q[i + 1].y - q[i].y) * FPS for q in T.values() for i in range(n) if max(q[i].z, q[i + 1].z) < min(p.z for p in q) + .004]
    print('CLIP', name, round(n / FPS, 3), 's; suolo min', round(min(low), 3), 'max', round(max(low), 3), '; appoggio m/s', [round(x, 2) for x in np.percentile(v, (10, 50, 90))] if v and any(k in name for k in ('walk', 'run', 'trot', 'canter')) else '-')


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = a[0].split(',') if a and a[0] != 'all' else list(ASSETS); out = a[1] if len(a) > 1 else os.path.join(ROOT, 'public/models/animals.glb'); k = int(a[3]) / 1024 if len(a) > 3 else 1
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = FPS
    main = [ASSETS[n](int(RES.get(n, 512) * k)) for n in names]; roots = main + [lod(r, LODS[r.name]) for r in main if r.name in LODS]
    K.export(out, roots, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1, export_optimize_animation_size=True, export_skins=True)
    for r in main:
        for t in [t.name for t in r.animation_data.nla_tracks]: probe(r, t)
        clip(r, r.name + '_idle')
    if len(a) > 2 and a[2]:
        K.STAGE = K.stage(); bpy.context.scene.frame_set(0)
        for r in roots: K.only(r); K.shots(a[2], r.name, {'34': VIEWS[r.name.replace('_lod1', '')]['34']}, (450, 320))
        for r in main:
            K.only(r)
            for c, fr in FILM.items():
                if c.startswith(r.name + '_'):
                    clip(r, c)
                    for f in fr: bpy.context.scene.frame_set(f); K.shots(a[2], c, {f'{f:02d}': VIEWS[r.name]['34' if 'dance' in c or 'fly' in c else 'side']}, (450, 320))
