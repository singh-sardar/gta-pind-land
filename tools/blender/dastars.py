"""Dastar / pagg per la testa del player: larh (bande piegate) avvolte una sull'altra, con normal map e AO cotti.
Blender -b --factory-startup -P tools/blender/dastars.py [-- nome ...]   (senza nomi: tutte, ed esporta il GLB)
Ogni parte e' una griglia parametrica P(s,t): la versione fitta (con pieghe) si cuoce su quella leggera, che ha le stesse UV.
"""
import bpy, json, math, os, struct, subprocess, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); PEOPLE = os.path.join(ROOT, 'public/models/people.glb'); OUT = os.path.join(ROOT, 'public/models/dastars.glb')
PREVIEW = os.environ.get('DASTAR_PREVIEW'); RES = 1024; PI = math.pi

# ------------------------------------------------------------------ utilita'
def sm(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def ns(x, y, seed=0):
    """rumore 2D a reticolo in [-1, 1]"""
    G = np.random.default_rng(seed).uniform(-1, 1, (64, 64)); x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x-i, y-j; u, v = u*u*(3-2*u), v*v*(3-2*v); g = lambda a, b: G[(i+a) % 64, (j+b) % 64]
    return (g(0, 0)*(1-u)+g(1, 0)*u)*(1-v)+(g(0, 1)*(1-u)+g(1, 1)*u)*v
def unit(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def smooth_curve(P, n=600):
    """Catmull-Rom centripeta sui nodi, ricampionata a lunghezza d'arco"""
    P = np.asarray(P, float); Q = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    for i in range(1, len(Q)-2):
        p0, p1, p2, p3 = Q[i-1:i+3]; d = [max(np.linalg.norm(b-a), 1e-6)**.5 for a, b in ((p0, p1), (p1, p2), (p2, p3))]; m1 = (p1-p0)/d[0]-(p2-p0)/(d[0]+d[1])+(p2-p1)/d[1]; m2 = (p2-p1)/d[1]-(p3-p1)/(d[1]+d[2])+(p3-p2)/d[2]; t = np.linspace(0, 1, 60, endpoint=False)[:, None]
        out.append((2*t**3-3*t**2+1)*p1+(t**3-2*t**2+t)*m1*d[1]+(-2*t**3+3*t**2)*p2+(t**3-t**2)*m2*d[1])
    C = np.vstack(out+[P[-1:]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; l = np.linspace(0, L[-1], n); return l, np.stack([np.interp(l, L, C[:, k]) for k in range(2)], 1)

# ------------------------------------------------------------------ testa
def load_head():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=PEOPLE); o = bpy.data.objects['player_mesh']; r = o.find_armature(); r.data.pose_position = 'REST'
    for x in list(bpy.data.objects):
        if x not in (o, r): bpy.data.objects.remove(x)
    for m in [m for m in bpy.data.materials if m.name.startswith('dastar')]: bpy.data.materials.remove(m)
    hair = {i for i, m in enumerate(o.data.materials) if m.name.startswith(('hair', 'eyes'))}; g = {o.vertex_groups[n].index for n in ('head', 'neck_01')}; V = [v.co.copy() for v in o.data.vertices]; hv = [any(x.group in g and x.weight > .4 for x in v.groups) for v in o.data.vertices]
    F = [p.vertices[:] for p in o.data.polygons if p.material_index not in hair and all(hv[i] for i in p.vertices)]; bv = BVHTree.FromPolygons(V, F); top = max(V[i].z for f in F for i in f)
    raw = os.path.join(bpy.app.tempdir or '/tmp', 'people_raw.glb'); subprocess.run(['node', os.path.join(ROOT, 'tools/models.mjs'), '--decode', PEOPLE, raw], check=True)   # people.glb e' meshopt: i byte della inverse bind matrix vanno letti dalla copia decompressa
    d = open(raw, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20+n]); sk = j['skins'][next(x['skin'] for x in j['nodes'] if x.get('name') == 'player_mesh')]; k = [j['nodes'][i].get('name') for i in sk['joints']].index('head'); a = j['accessors'][sk['inverseBindMatrices']]; off = 20+n+8+j['bufferViews'][a['bufferView']].get('byteOffset', 0)+a.get('byteOffset', 0)+64*k
    ibm = np.frombuffer(d, '<f4', 16, off).reshape(4, 4).T.astype(float); C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]]); return o, r, bv, top, np.linalg.inv(C) @ ibm @ C
class Head:
    """raggio minimo (testa con orecchie) attorno all'asse, su griglia (azimut, z)"""
    YC = -.052
    def __init__(s, bv, top):
        s.top = top; s.z = np.linspace(top-.19, top, 48); s.a = np.linspace(-PI, PI, 145); G = np.zeros((48, 145))
        for i, z in enumerate(s.z):
            for j, a in enumerate(s.a):
                d = Vector((math.sin(a), -math.cos(a), 0)); h = bv.ray_cast(Vector((0, s.YC, z))+d*.16, -d, .16); G[i, j] = .16-h[3] if h[0] else 0
        for _ in range(2): G[1:-1] = np.maximum(G[1:-1], (G[2:]+G[:-2])/2); G[:, 1:-1] = np.maximum(G[:, 1:-1], (G[:, 2:]+G[:, :-2])/2)
        s.G = G
    def r(s, a, z):
        a = (a+PI) % (2*PI)-PI; u = np.clip((a+PI)/(2*PI)*144, 0, 143.999); v = np.clip((z-s.z[0])/(s.z[-1]-s.z[0])*47, 0, 46.999); i, j = v.astype(int), u.astype(int); u, v = u-j, v-i
        return (s.G[i, j]*(1-u)+s.G[i, j+1]*u)*(1-v)+(s.G[i+1, j]*(1-u)+s.G[i+1, j+1]*u)*v

# ------------------------------------------------------------------ forma
# quote relative alla sommita' del cranio. prof: (raggio relativo, altezza sopra z0). F/S/B: bordo del primo larh a fronte/orecchio/nuca (altezza), df/ds/db passo
Z0 = -.145
PROF = [(.78, 0), (.81, .035), (.87, .07), (.94, .105), (.99, .140), (1, .16), (.955, .188), (.82, .212), (.60, .229), (.32, .238), (0, .241)]
# dumalla: alta, a cupola conica: piena in basso, poi si stringe con continuita' fino a una cima tonda (niente spalla da botte)
PROF_DUMALLA = [(.86, 0), (.93, .04), (.985, .085), (1.0, .12), (.985, .155), (.945, .19), (.88, .225), (.79, .26), (.67, .292), (.52, .318), (.34, .336), (.16, .345), (0, .348)]
PROF_PARNA = [(.80, 0), (.84, .035), (.90, .07), (.97, .10), (1, .125), (.96, .152), (.83, .175), (.60, .191), (.32, .199), (0, .202)]
PROF_PATKA = [(.88, 0), (.93, .035), (.97, .06), (.98, .08), (.93, .105), (.80, .128), (.58, .146), (.30, .1555), (0, .158)]
BASE = dict(n=6, F=.083, S=.023, B=.006, df=.0222, ds=.0185, db=.0125, w=.050, lip=.0046, W=.118, Df=.119, Db=.127, prof=PROF, hs=1, keel=.008, peak=.024, tilt=.012, creases=6, camp=.00040, twist=0, wob=.0006, rough=.0003, capc=.0006, half=.45, stack=.0008, check=False, fan=False, tail=False, tuck=True, khanda=False, joora=0, one=False, M=40, K=28, kh=.150, x0=-.34, fd=.10)
# one: larh in vista solo a sinistra di chi porta, a destra la stoffa e' tirata liscia (pech) fino alla nok (morni / Ludhiana / Nikku wali)
STYLE = {  # patiala: larga, larh netti su entrambi i lati; morni: alta e appuntita, larh da un lato; vattan: niente larh netti, solo grinze; amritsari: stretta, larh fini
 'dastar_patiala': dict(BASE),
 'dastar_dumalla': dict(BASE, n=7, F=.080, S=.018, B=.004, df=.0290, ds=.0315, db=.0330, w=.056, lip=.0024, half=.5, W=.116, Df=.121, Db=.131, prof=PROF_DUMALLA, keel=.005, peak=0, tilt=.006, creases=4, camp=.0004, wob=.0008, rough=.0002, stack=.0005, tuck=False, khanda=True, kh=.215, M=40, K=24, hs=1, x0=-.62, fd=.30),   # larh larghi e lisci che si incrociano in un V davanti, cima a cupola liscia
 'parna': dict(BASE, n=3, F=.080, S=.027, B=.010, df=.0290, ds=.0260, db=.022, w=.070, lip=.0088, W=.111, Df=.115, Db=.122, prof=PROF_PARNA, keel=.001, peak=.004, tilt=.004, creases=9, camp=.0008, wob=.0042, rough=.0010, capc=.0022, stack=.0012, check=True, tail=True, tuck=False),
 'dastar_morni': dict(BASE, one=True, n=7, df=.0208, ds=.0172, db=.0115, w=.046, lip=.0044, W=.113, Df=.117, Db=.123, hs=1.13, keel=.018, peak=.046, creases=4, camp=.0003, fan=True, M=34),
 'dastar_vattan': dict(BASE, n=6, lip=.0015, W=.116, creases=11, camp=.0006, stack=.0013, twist=.0010, wob=.0015, rough=.0007, capc=.0013, peak=.020),
 'dastar_amritsari': dict(BASE, n=8, df=.0172, ds=.0140, db=.0092, w=.038, lip=.0036, W=.109, Df=.115, Db=.121, keel=.012, peak=.030, creases=4, camp=.0003, M=32),
 'patka': dict(BASE, n=0, K=44, F=.070, S=.036, B=.010, lip=.0024, W=.091, Df=.110, Db=.110, prof=PROF_PATKA, keel=0, peak=0, tilt=0, capc=.0009, wob=.001, joora=.040, tuck=False),
}
class Shape:
    def __init__(s, st, head):
        s.__dict__.update(st); s.head = head; s.z0 = head.top+Z0; P = np.array(s.prof, float)*[s.W, s.hs]; s.L, s.C = smooth_curve(P); s.Lt = s.L[-1]; T = np.gradient(s.C, s.L, axis=0); s.N = unit(np.stack([T[:, 1], -T[:, 0]], 1))
    def h2L(s, h): return np.interp(h, s.C[:, 1], s.L)
    def __call__(s, a, l, off=0):
        """punto sulla sagoma: azimut a (0 = fronte, + = sinistra di chi porta), l = metri lungo il profilo, off = spessore"""
        a, l, off = np.broadcast_arrays(np.asarray(a, float), np.asarray(l, float), np.asarray(off, float)); l = np.clip(l, 0, s.Lt); g = lambda A: np.interp(l, s.L, A); rho, h = g(s.C[:, 0])/s.W, g(s.C[:, 1]); nr, nz = g(s.N[:, 0]), g(s.N[:, 1]); sa, ca = np.sin(a), np.cos(a); H = s.C[-1, 1]
        D = np.where(ca > 0, s.Df, s.Db); x, y = rho*s.W*sa, rho*D*ca; aw = np.abs((a+PI) % (2*PI)-PI); y = y+s.keel*np.exp(-aw/.22)*sm(.04, .16, h)*rho**.7
        r = np.hypot(x, y); z = s.z0+h; rm = s.head.r(np.arctan2(x, y), z)+.0035; hug = .5*sm(.085, .02, h)*(rm > .05); r2 = r*(1-hug)+np.minimum(r, rm+.001)*hug; x, y = x*r2/np.maximum(r, 1e-6), y*r2/np.maximum(r, 1e-6); r = r2; low = sm(.17, .10, h); k = np.where(low > 0, 1+low*(np.maximum(r, rm)/np.maximum(r, 1e-6)-1), 1); x, y = x*k, y*k
        t = sm(.08, H*.97, h); z = z+t*(s.peak*np.maximum(0, 1-np.sqrt((x/(s.W*.95))**2+1e-5))**1.15*sm(-.09, .06, y)+s.tilt*y/.12)
        return np.stack([x+off*nr*sa, s.head.YC-(y+off*nr*ca), z+off*nz], -1)
    def edge(s, x, k, sd):
        """bordo piegato del larh k: sale dritto dall'orecchio alla fronte (Λ), dietro scende alla nuca"""
        f, e, b = (s.h2L(v+k*d) for v, d in ((s.F, s.df), (s.S, s.ds), (s.B, s.db))); t = (x-PI/2)/(PI/2); up = 1.8*s.db*np.maximum(0, x-2.6)**2   # i capi salgono e spariscono sotto il giro successivo
        q = np.where(x < 0, f-np.maximum(f-e, 3.6*s.df)*x, np.where(x < PI/2, f-(f-e)*np.sin(np.clip(x, 0, PI/2)), e-(e-b)*np.sign(t)*np.abs(t)**1.35))+up
        return q+(s.half*s.df*np.clip(1-np.abs(x)/1.1, 0, 1)+s.half*s.db*sm(1.9, 3, x))*(sd < 0)

# ------------------------------------------------------------------ parti: ognuna = dict(f(s,t,hi)->P, S, T, rect px, len/wid in m)
def creases(l, d, w, n, amp, seed):
    """pieghe sottili nel senso della lunghezza (l, d in metri)"""
    r = np.random.default_rng(seed); H = 0*d
    for i in range(n):
        di = w*r.uniform(.05, .95)+.0035*ns(l*7+i*9, 0*l+.5, seed+i); m = sm(-.35, .35, ns(l*5+i*5, 0*l+1.5, seed+i+90)); q = d-di; H = H+amp*r.uniform(.5, 1.2)*m*(np.tanh(q/.0008)*np.exp(-np.abs(q)/.006)*(1 if r.random() > .5 else -1)-.7*np.exp(-(q/.0009)**2))
    return H
def band(S, k, sd, x0=None, x1=PI+.44, fade=None):
    seed = 1000+k*20+(sd > 0)*7; w = S.w; x0 = S.x0 if x0 is None else x0; fade = S.fd if fade is None else fade
    # colonne piu' fitte sul davanti, con lo spigolo x=0; righe: risvolto sotto, piega, labbro, piano, parte nascosta
    M = S.M; nn = max(3, round(M*.16)); cx = np.r_[np.linspace(x0, 0, nn, endpoint=False), np.linspace(0, 1, M-nn+1)**1.12*(x1)]; dT = [-.0045, -.0012, .0006, .0032, .5*S.df, 1.05*S.df, w]
    def f(s, t, hi):
        x = np.interp(s, np.linspace(0, 1, len(cx)), cx); d = np.interp(t, np.linspace(0, 1, len(dT)), dT); a = x*sd; l = x*.115; dd = np.maximum(d, 0)
        j = S.wob*ns(x*2.2, 0*x+.3, seed)+S.rough*ns(x*7, 0*x+.3, seed+1); e = S.edge(x, k, sd)+j; pit = S.df
        ctr = np.exp(-(x/.45)**2); lip = S.lip*(1+.22*(1-ctr)*ns(x*2.6, 0*x+.7, seed+2))
        prof = np.interp(dd, [0, .0006, .0016, .0034, pit*.55, pit*1.15, w], [.25, .62, .92, 1, .72, .30, -.5])*lip; prof = np.where(d < 0, lip*.25+d*1.1, prof); L = np.where(d < 0, e-d*.35, e+dd)
        one = S.one and sd > 0; fl = .6*sm(.03, .10, -x)   # one: oltre la nok il larh passa sotto il lato liscio
        prof = prof*(1-fl-.6*sm(PI+.02, PI+.14, x)); prof = prof+S.rough*2*ns(x*3, dd*90, seed+3)*sm(0, .006, dd)
        if hi: prof = prof+sm(0, .003, d)*(creases(l, dd, w*.6, S.creases, S.camp, seed)+S.camp*.45*ns(l*22, dd*420, seed+5)+S.camp*.25*ns(l*60, dd*900, seed+6)+S.twist*(np.abs(ns((dd+l*.16)*210, l*16, seed+7))+.6*np.abs(ns((dd-l*.05)*380, l*24, seed+8))-.55))
        return S(a, L, prof+S.stack*(2*k+(sd < 0))*(ctr+np.exp(-((x-PI)/.45)**2))-.0035*dd/w*(sm(0, .10, -x)+sm(PI, PI+.10, x))-.015*(sm(fade, -x0, -x)+sm(PI+.18, x1, x))-(.007*sm(0, .07, -x) if one else 0))
    return dict(name='larh', f=f, S=np.linspace(0, 1, len(cx)), T=np.linspace(0, 1, len(dT)), S1=np.unique(np.r_[np.linspace(0, len(cx)-1, max(8, 86//S.n)).round(), nn])/(len(cx)-1), T1=np.array([1, 3, 6])/6, size=(.45, w), row=True, uvm=lambda s, t: (np.interp(s, np.linspace(0, 1, len(cx)), cx)*.115, np.interp(t, np.linspace(0, 1, len(dT)), dT)))
def sheet(S, x0=-.025, x1=PI+.16):
    """lato liscio (one): un solo telo tirato dal bordo basso fino sotto il telo di copertura; davanti chiude la nok con un risvolto sopra i larh, dietro ci passa sotto"""
    seed = 1900; M = S.M; nn = max(3, round(M*.10)); cx = np.r_[np.linspace(x0, 0, nn, endpoint=False), np.linspace(0, 1, M-nn+1)**1.12*x1]; fold = [-.0045, -.0012, .0006, .0032]; nb = 10; T = np.r_[np.linspace(0, .24, 4), np.linspace(.24, 1, nb+1)[1:]]
    def f(s, t, hi):
        x = np.interp(s, np.linspace(0, 1, len(cx)), cx); j = S.wob*ns(x*2.2, 0*x+.3, seed)+S.rough*ns(x*7, 0*x+.3, seed+1); e = S.edge(x, 0, -1)+j; top = S.edge(np.abs(x), S.n, 1)-e+.012
        g = np.clip((t-.24)/.76, 0, 1); d = np.where(t < .24, np.interp(t, T[:4], fold), .0032+g*(top-.0032)); dd = np.maximum(d, 0); lip = S.lip; ctr = np.exp(-(x/.45)**2)+np.exp(-((x-PI)/.45)**2)
        prof = np.interp(dd, [0, .0006, .0016, .0034, .012], [.25, .62, .92, 1, .75])*lip*(1-.8*sm(.85, 1, g)); prof = np.where(d < 0, lip*.25+d*1.1, prof); L = np.where(d < 0, e-d*.35, e+dd)
        prof = prof*(np.interp(x-x0, [0, .006, .016, .04, .12], [-.8, .4, 1.25, 1.1, 1])-.6*sm(PI+.02, PI+.14, x))+S.stack*2*S.n*g*ctr+S.rough*2*ns(x*3, dd*90, seed+3)*sm(0, .006, dd)
        if hi:   # tirato: poche grinze lunghe in diagonale e l'ombra appena accennata dei giri sotto
            gh = sum(np.exp(-((L-S.edge(x, k, -1))/.0025)**2) for k in range(1, S.n))
            prof = prof+sm(0, .003, d)*(creases(x*.115+dd*.6, dd, top*.8, max(3, S.creases//2), S.camp*.7, seed)+S.camp*.3*ns(x*2.5+dd*40, dd*300, seed+5)+.00035*gh*sm(.10, -.10, x-2.2))
        return S(-x, L, prof-.015*sm(PI+.04, x1, x))
    return dict(name='larh', f=f, S=np.linspace(0, 1, len(cx)), T=T, S1=np.unique(np.r_[np.linspace(0, len(cx)-1, 24).round(), nn])/(len(cx)-1), T1=T[[1, 3, 6, 9, 11, 13]], size=(.45, .13), row=True, rows=2)
def cap(S):
    """telo di copertura: disco (mappa quadrato->disco) con bordo piegato che segue l'ultimo giro"""
    q = np.r_[0, np.linspace(0, .80, S.K//2-2)[1:], .90, .965, 1.]; q = np.r_[-q[:0:-1], q]
    def f(s, t, hi):
        u, v = s*2-1, t*2-1; x, y = u*np.sqrt(1-v*v/2), v*np.sqrt(1-u*u/2); r = np.minimum(np.hypot(x, y), 1); a = np.arctan2(x, y); aw = np.abs(a); e = S.edge(aw, S.n, 1)+S.wob*ns(a*2, 0*a, 77)
        d = (1-r)*(S.Lt-e); L = S.Lt-r*(S.Lt-e); lip = S.lip*1.05+S.twist; o = np.interp(d, [0, .0008, .002, .004, .03, .08], [-.05, .55, .92, 1, .8, .75])*lip
        P = S(a, L, 0*L); y = P[..., 1]-S.head.YC; psi = np.arctan2(P[..., 0], P[..., 2]-S.z0-.02) if S.joora else np.arctan2(P[..., 0], np.maximum(P[..., 2]-S.z0-.08, .012)); c = psi*.10+y*.28*(1-.3*S.twist/.0008); al = y+.01*np.cos(psi); o = o+S.capc*2.2*ns(c*42, al*7, 31)*sm(0, .02, d)
        if hi: g = sm(0, .006, d); o = o+g*S.capc*(1.1*(np.abs(ns(c*110, al*9, 32))-.4)+.5*(np.abs(ns(c*260, al*16, 33))-.4))
        Q = S(a, L, o+S.stack*2*S.n*(np.exp(-(a/.45)**2)+np.exp(-((aw-PI)/.45)**2))*sm(.08, 0, d))
        if S.joora:   # nodo dei capelli (joora) sotto il patka, con pieghe che ne partono
            jx, jy = Q[..., 0], Q[..., 1]-S.head.YC+.030; g = np.hypot(jx, jy); th = np.arctan2(jx, jy); Q[..., 2] += S.joora*np.where(g < .029, .42+.58*np.sqrt(np.maximum(0, 1-(g/.030)**2)), .42*np.exp(-np.maximum(g-.029, 0)/.007))
            if hi: Q[..., 2] += .0016*sm(.02, .03, g)*sm(.09, .04, g)*(np.abs(ns(np.cos(th)*7+9, np.sin(th)*7+9, 35))-.3)
        return Q
    return dict(name='telo', f=f, S=(q+1)/2, T=(q+1)/2, S1=(q[np.linspace(0, len(q)-1, 9).round().astype(int)]+1)/2, T1=(q[np.linspace(0, len(q)-1, 9).round().astype(int)]+1)/2, size=(.3, .3), uvm=lambda s, t: ((s-.5)*.34, (t-.5)*.34))
def rim(S, N=64):
    """chiusura fra il bordo basso e la testa"""
    def f(s, t, hi):
        a = (s*2-1)*PI; g = lambda x, sd: (lambda y: np.where(y < PI+.4, S.edge(np.minimum(y, PI+.4), 0, sd), 1))(np.where(x < -.34, x+2*PI, x)); e = np.minimum(g(a, 1), g(-a, -1))+.0012+S.wob; P = S(a, e, S.lip*.45); r = S.head.r(a, P[..., 2])-.006; Q = np.stack([r*np.sin(a), S.head.YC-r*np.cos(a), P[..., 2]+.004], -1); return P*(1-t[..., None])+Q*t[..., None]
    return dict(name='orlo', f=f, S=np.linspace(0, 1, N+1), T=np.array([0, .4, 1]), S1=np.linspace(0, 1, 15), size=(.7, .03))
def tuck(S, a0=PI-.80, a1=PI+.05, w=.034):
    """ultimo larh: emerge dal telo, scende in diagonale sul retro e si infila sotto il bordo"""
    def f(s, t, hi):
        q = t*2-1; L0, L1 = S.h2L(.205*S.hs), S.h2L(.036); a = a0+(a1-a0)*sm(-.1, 1.1, s)+q*w*(1.15-.55*s)/.115; o = .0066*(1-np.abs(q)**8)-.012*(1.6*sm(.07, 0, s)+sm(.94, 1, s))+.0012*ns(s*4, q*2.5, 51)
        if hi: o = o+creases(s*.2, (q+1)*w, w*2, 10, .00045, 52)
        return S(a, L0+(L1-L0)*s+q*w*.55, o+S.stack*(2*S.n+1)*np.exp(-((a-PI)/.45)**2)*sm(0, .3, s)*(1-.25*s))
    return dict(name='capo', f=f, S=np.r_[0, .035, .07, np.linspace(.14, .94, 11), 1], T=(np.array([-1, -.95, -.8, -.3, .3, .8, .95, 1])+1)/2, size=(.2, .06))
def fan(S, n=10):
    """turla: ventaglio inamidato a pieghe che spunta dietro la cima"""
    c0 = S(PI-.22, S.h2L(.196*S.hs), -.012)
    def f(s, t, hi):
        th = (s*2-1)*.72+.10; R = .012+.088*t; z = np.abs(((s*n) % 1)*2-1)-.5; R = R*(1+.05*z*t)
        return c0+np.stack([np.sin(th)*R, .016*t+.022*t*t+z*(.003+.008*t), np.cos(th)*R], -1)
    return dict(name='turla', f=f, S=np.linspace(0, 1, 2*n+1), T=np.linspace(0, 1, 5), S1=np.linspace(0, 1, 2*n+1)[::2], T1=np.array([0, 1.]), size=(.12, .09), free=True)
def hang(S, a, h, L, w, drift, seed, name='coda'):
    """lembo libero che pende; drift = spostamento (x, y) in fondo"""
    p0 = S(a, S.h2L(h), -.004); d = np.array([math.sin(a), -math.cos(a), 0]); u = np.array([-d[1], d[0], 0])
    def f(s, t, hi):
        q = t*2-1; W = w*(.55+.45*sm(0, .5, s)); fo = (.35+s)*(.0075*np.sin(q*6.5+1.2*s+seed)+.004*np.sin(q*13+2*s)); o = .014*np.sin(np.minimum(s*3.2, PI/2))+fo
        P = p0+u*(q*W)[..., None]+d*o[..., None]+np.stack([drift[0]*s, drift[1]*s, .012*np.sin(np.minimum(s*8, PI))-L*s-.006*q*s], -1)
        return P+d*(.0006*ns(q*30, s*8, seed))[..., None] if hi else P
    return dict(name=name, f=f, S=np.linspace(0, 1, 13), T=np.linspace(0, 1, 15), S1=np.linspace(0, 1, 5), T1=np.linspace(0, 1, 6), size=(L, w*2), free=True, uvm=lambda s, t: (s*L, t*2*w))
def khanda(S):
    """emblema in acciaio: khanda a doppio taglio, chakkar, due kirpan che si incrociano in basso"""
    L0 = S.h2L(S.kh); K = 1.15; put = lambda x, y, o: S(x*K/S.W, L0+y*K, .0066+o); out = []
    def strip(C, W, hgt, lift, n, prof):
        _, c = smooth_curve(C, 200); q = np.linspace(0, 1, 200); T = unit(np.gradient(c, axis=0)); wi = np.array(W, float)
        def f(s, t, hi):
            g = lambda A: np.interp(s, q, A); k = np.interp(s, wi[:, 0], wi[:, 1]); e = np.interp(t, np.linspace(0, 1, len(prof)), [p[0] for p in prof]); h = np.interp(t, np.linspace(0, 1, len(prof)), [p[1] for p in prof]); return put(g(c[:, 0])-g(T[:, 1])*k*e, g(c[:, 1])+g(T[:, 0])*k*e, lift+hgt*h)
        out.append(dict(name='acciaio', f=f, S=np.linspace(0, 1, n), T=np.linspace(0, 1, len(prof)), S1=np.linspace(0, 1, 7), T1=np.array([0, 1.]), size=(.05, .01), mat=1, px=(0, 0, 8, 8)))
    ridge = [(-1, -1), (-1, .2), (0, 1), (1, .2), (1, -1)]; tube = [(-1, -1), (-.8, .5), (0, 1), (.8, .5), (1, -1)]
    strip([(0, -.012), (0, .010), (0, .036)], [(0, .0036), (.45, .0040), (.72, .0062), (.86, .0044), (1, .0001)], .0022, .0022, 14, ridge); strip([(0, -.034), (0, -.024), (0, -.012)], [(0, .0032), (.12, .0032), (.2, .0017), (1, .0017)], .0020, .0022, 7, tube); strip([(-.0085, -.012), (0, -.0128), (.0085, -.012)], [(0, .0012), (.5, .0017), (1, .0012)], .0022, .0028, 7, tube)
    strip([(.0165*math.sin(a), .004-.0165*math.cos(a)) for a in np.linspace(0, 2*PI, 25)], [(0, .0019), (1, .0019)], .0014, .0006, 33, ridge)
    for d in (1, -1): strip([(-.0125*d, -.036), (0, -.0275), (.0185*d, -.015), (.0275*d, .003), (.0265*d, .018), (.0195*d, .033)], [(0, .0022), (.05, .0015), (.17, .0015), (.18, .0042), (.21, .0042), (.22, .0023), (.6, .0036), (.85, .0030), (1, .0001)], .0016, .0010 if d > 0 else .0016, 26, ridge)
    return out
def fifty(S):
    """triangolo di stoffa sotto la pagg, a filo della fronte"""
    def f(s, t, hi):
        a = (s*2-1)*.80; h = S.F-.0135-.010*(np.abs(a)/.8)**2+np.interp(t, [0, .12, .24, 1], [.002, 0, .0012, .034]); o = np.interp(t, [0, .12, .24, 1], [-.003, .0016, .0024, .0012]); o = o+(creases(a*.1, t*.03, .03, 5, .00025, 9) if hi else 0); P = S(a, S.h2L(h)); q = S.head.r(a, P[..., 2])+o; return np.stack([q*np.sin(a), S.head.YC-q*np.cos(a), P[..., 2]], -1)   # segue la testa, cosi' sta sotto ogni stile
    return dict(name='fifty', f=f, S=np.linspace(0, 1, 25), T=np.array([0, .12, .24, 1]), S1=np.linspace(0, 1, 9), T1=np.array([.12, 1]), size=(.18, .036), px=(0, 0, 256, 256))

# ------------------------------------------------------------------ mesh, atlante, cottura
def layout(parts):
    """rettangoli UV: le bande a tutta larghezza, il resto nella fascia sopra"""
    rows = [p for p in parts if p.get('row')]; rest = [p for p in parts if not p.get('row') and 'px' not in p]; H = 330 if rest else 0; h = min(90, (RES-H)//max(1, sum(p.get('rows', 1) for p in rows))); y0 = 0
    for p in rows: p['px'] = (0, y0, RES, h*p.get('rows', 1)); y0 += p['px'][3]
    sq = min(RES-y0, 640); x = 0; yy = y0
    for p in sorted(rest, key=lambda p: -p['size'][1]):
        if p['name'] == 'telo': p['px'] = (0, y0, sq, sq); x = sq; continue
        hh = max(24, min(120, int(p['size'][1]*1400))); p['px'] = (x, yy, RES-x, hh); yy += hh; assert yy <= RES, 'atlante pieno'
def uvrect(p, m=3): x, y, w, h = p['px']; return (x+m)/RES, (y+m)/RES, (w-2*m)/RES, (h-2*m)/RES
def ev(p, S, T, hi): t, s = np.meshgrid(T, S, indexing='ij'); return p['f'](s, t, hi)
def gnorm(p, S, T, hi, e=2e-3):
    """normale e derivata lungo s, per differenze"""
    t, s = np.meshgrid(T, S, indexing='ij'); ds = (p['f'](np.minimum(s+e, 1), t, hi)-p['f'](np.maximum(s-e, 0), t, hi)); dt = (p['f'](s, np.minimum(t+e, 1), hi)-p['f'](s, np.maximum(t-e, 0), hi)); return unit(np.cross(ds, dt)), ds, dt
def outsign(p, S0):
    if 'sign' not in p:
        q = np.linspace(.2, .8, 9); N, _, _ = gnorm(p, q, q, False); P = ev(p, q, q, False); p['sign'] = 1 if p.get('free') or np.sum((P-[0, Head.YC, S0.z0+.10])*N) > 0 else -1
        if p['name'] == 'orlo': p['sign'] = 1 if N[..., 2].mean() < 0 else -1
    return p['sign']
def mesh(name, parts, S0, hi=False, lod=0):
    V, F, UV, NR, MI = [], [], [], [], []; n0 = 0
    for p in parts:
        if hi: x, y, w, h = p['px']; S, T = np.linspace(0, 1, max(8, w//2)), np.linspace(0, 1, max(8, h))
        elif lod: S, T = p.get('S1', p['S'][::3]), p.get('T1', p['T'][::2]); S = np.unique(np.r_[S, p['S'][-1]]); T = np.unique(np.r_[T, p['T'][-1]])
        else: S, T = p['S'], p['T']
        # lod: griglia rada, il telo va staccato dai larh
        P = ev(p, S, T, hi); sg = outsign(p, S0); N = gnorm(p, S, T, False, 6e-3)[0]*sg; a, b = len(T), len(S); P = P+N*{'telo': .0035, 'capo': .0055}.get(p['name'], 0)*lod; u0, v0, uw, vh = uvrect(p); uu, vv = np.meshgrid(u0+S*uw, v0+T*vh); I = n0+np.arange(a*b).reshape(a, b); q = np.stack([I[:-1, :-1], I[:-1, 1:], I[1:, 1:], I[1:, :-1]], -1).reshape(-1, 4); q = q if sg > 0 else q[:, ::-1]
        V.append(P.reshape(-1, 3)); F.append(q); UV.append(np.stack([uu, vv], -1).reshape(-1, 2)); NR.append(N.reshape(-1, 3)); MI += [p.get('mat', 0)]*len(q); n0 += a*b
    V, F, UV, NR = map(np.vstack, (V, F, UV, NR)); me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F.tolist()); me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[F.ravel()].ravel()); me.polygons.foreach_set('use_smooth', [True]*len(F)); me.polygons.foreach_set('material_index', MI); me.normals_split_custom_set_from_vertices(NR.tolist()); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def lerpgrid(A, S, T, s, t):
    """interpola linearmente (come la GPU) i valori ai vertici della griglia leggera"""
    i = np.clip(np.searchsorted(T, t, 'right')-1, 0, len(T)-2); j = np.clip(np.searchsorted(S, s, 'right')-1, 0, len(S)-2); v = np.clip((t-T[i])/(T[i+1]-T[i]), 0, 1)[:, None, None]; u = np.clip((s-S[j])/(S[j+1]-S[j]), 0, 1)[None, :, None]; I, J = i[:, None], j[None]
    return (A[I, J]*(1-u)+A[I, J+1]*u)*(1-v)+(A[I+1, J]*(1-u)+A[I+1, J+1]*u)*v
def img(name, A, srgb):
    im = bpy.data.images.new(name, RES, RES, alpha=False); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; im.pixels.foreach_set(np.dstack([A, np.ones((RES, RES))]).astype('f4').ravel()); im.pack(); return im
def bake(name, parts, S0):
    parts = [p for p in parts if not p.get('mat')]
    NM = np.zeros((RES, RES, 3)); NM[..., 2] = 1; CV = np.ones((RES, RES))
    for p in parts:
        x, y, w, h = p['px']; m = 3; s = np.clip((np.arange(w)+.5-m)/(w-2*m), 0, 1); t = np.clip((np.arange(h)+.5-m)/(h-2*m), 0, 1); sg = outsign(p, S0)
        Nh = gnorm(p, s, t, True, .6/min(w, 700))[0]*sg; Nl = unit(lerpgrid(gnorm(p, p['S'], p['T'], False, 6e-3)[0]*sg, p['S'], p['T'], s, t)); ds = gnorm(p, s, t, False, 6e-3)[1]; Tn = unit(ds-Nl*np.sum(ds*Nl, -1, keepdims=True)); B = np.cross(Nl, Tn)*sg
        n = np.stack([np.sum(Nh*Tn, -1), np.sum(Nh*B, -1), np.maximum(np.sum(Nh*Nl, -1), .15)], -1); NM[y:y+h, x:x+w] = unit(n)
        H = np.sum((ev(p, s, t, True)-ev(p, s, t, False))*Nl, -1); CV[y:y+h, x:x+w] = 1+np.clip(H/.0016, -.30, .10)
        if S0.check and 'uvm' in p:   # quadretti tessuti del parna
            for q in p['uvm'](*np.meshgrid(s, t)): CV[y:y+h, x:x+w] *= 1-.42*sm(.30, .36, np.abs((q/.0135) % 1-.5))
    NM *= [.85, .85, 1]; NM = unit(NM)
    for o in bpy.data.objects: o.hide_render = o.type == 'MESH' and o.name != 'player_mesh'   # le pagg gia' fatte non devono fare ombra su questa
    hi = mesh('hi', parts, S0, hi=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 32 if PREVIEW else 160; sc.cycles.use_denoising = False; sc.render.bake.margin = 3; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .035
    im = bpy.data.images.new('ao', RES, RES, float_buffer=True); m = bpy.data.materials.new('ao'); m.use_nodes = True; nt = m.node_tree; nd = nt.nodes.new('ShaderNodeTexImage'); nd.image = im; nt.nodes.active = nd; hi.data.materials.append(m); bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); bpy.context.view_layer.objects.active = hi; bpy.ops.object.bake(type='AO')
    A = np.empty(RES*RES*4, 'f4'); im.pixels.foreach_get(A); A = A.reshape(RES, RES, 4)[..., 0]; A = sum(np.roll(A, i, 1)*w for i, w in zip(range(-7, 8), np.hanning(17)[1:-1]/8)); A = (A*2+np.roll(A, 1, 0)+np.roll(A, -1, 0))/4   # lungo la banda: toglie la scalettatura delle ombre oblique; bpy.data.objects.remove(hi); bpy.data.images.remove(im)
    G = np.clip((.30+.70*np.clip(A*1.12, 0, 1)**1.1)*CV, .05, 1)*.97; return img(name+'_n', NM*.5+.5, False), img(name+'_c', np.repeat(G[..., None]**(1/2.2), 3, 2), True)
def cloth_mat(name, nor, col, rough=.86):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .3
    c = nt.nodes.new('ShaderNodeTexImage'); c.image = col; nt.links.new(c.outputs[0], b.inputs['Base Color']); t = nt.nodes.new('ShaderNodeTexImage'); t.image = nor; k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], b.inputs['Normal']); return m

# ------------------------------------------------------------------ stili
def build(name, head):
    global RES
    S = Shape(STYLE.get(name, BASE), head); RES = 256 if name == 'fifty' else 1024
    if name == 'fifty': parts = [fifty(S)]
    else:
        parts = [band(S, k, sd) for k in range(S.n) for sd in ((1,) if S.one else (1, -1))]+([sheet(S)] if S.one else [])+[cap(S), rim(S)]+([tuck(S)] if S.tuck else [])+([fan(S)] if S.fan else [])
        if S.tail: parts += [hang(S, 2.25, .030, .235, .042, (.022, .012), 3)]
        if S.joora: parts += [hang(S, PI-.10, .020, .075, .012, (.018, .012), 1), hang(S, PI+.10, .020, .060, .012, (-.018, .012), 5)]
    layout(parts); parts += khanda(S) if S.khanda and name != 'fifty' else []; nor, col = bake(name, parts, S); mats = [cloth_mat('dastar_fifty' if name == 'fifty' else 'dastar_cloth_'+name.removeprefix('dastar_'), nor, col)]; out = []
    if S.khanda: m = bpy.data.materials.new('steel'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.72, .74, .77, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .28; mats.append(m)
    for lod in (0, 1):
        o = mesh(name+('_lod1' if lod else ''), parts, S, lod=lod); [o.data.materials.append(m) for m in mats]; n = sum(len(p.vertices)-2 for p in o.data.polygons); print('##', o.name, n, 'tri'); assert n <= (900 if lod else 9000), o.name; out.append(o)
    return out
def export(objs, M):
    """porta le mesh nello spazio dell'osso `head` (inverse bind matrix) ed esporta"""
    from mathutils import Matrix
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.data.transform(Matrix(M.tolist())); o.data.update(); o.select_set(True); o.hide_render = False
    c = np.array([o.data.vertices[0].co for o in objs]); assert np.abs(c).max() < .4, 'non e\' nello spazio di head'
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_skins=False, export_tangents=True, export_image_format='JPEG', export_jpeg_quality=92, export_extras=False)
    subprocess.run(['node', os.path.join(ROOT, 'tools/models.mjs'), OUT])   # meshopt + WebP, see tools/models.mjs
    print('## glb', round(os.path.getsize(OUT)/1e6, 2), 'MB')

def preview(body, objs, tag, views=(0, 40, 90, 180, 270, 320), tint=(.55, .02, .05)):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = sc.render.resolution_y = 700; sc.view_settings.view_transform = 'AgX'; sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .55
    if 'sun' not in bpy.data.objects:
        for n, e, r in (('sun', 3.2, (.75, .25, .7)), ('fill', .7, (1.0, 0, -1.0)), ('rim', 1.4, (1.0, 0, 2.9))): l = bpy.data.objects.new(n, bpy.data.lights.new(n, 'SUN')); l.data.energy = e; l.data.angle = .05; l.rotation_euler = r; sc.collection.objects.link(l)
        c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(c); sc.camera = c; c.data.lens = 105
    c = sc.camera; vis = {o.name for o in objs}
    for o in bpy.data.objects:
        if o.type == 'MESH': o.hide_render = o is not body and o.name not in vis
    for o in objs:
        for m in o.data.materials:
            if m.name.startswith('dastar_') and tint: nt = m.node_tree; b = nt.nodes['Principled BSDF']; s = b.inputs['Base Color'].links[0].from_node; x = nt.nodes.new('ShaderNodeMix'); x.name = 'tint'; x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*(tint if 'cloth' in m.name else (.85, .45, .05)), 1); nt.links.new(s.outputs[0], x.inputs[6]); nt.links.new(x.outputs[2], b.inputs['Base Color'])
    for a in views:
        r = math.radians(a); el = .12 if a != 1 else 1.1; d = 1.25; c.location = (math.sin(r)*d*math.cos(el), Head.YC-math.cos(r)*d*math.cos(el), 1.765+d*math.sin(el)); c.rotation_euler = (PI/2-el, 0, r); sc.render.filepath = os.path.join(PREVIEW, f'{tag}_{a:03d}.png'); bpy.ops.render.render(write_still=True)
    for o in objs:
        for m in o.data.materials:
            x = m.node_tree.nodes.get('tint')
            if x: nt = m.node_tree; nt.links.new(x.inputs[6].links[0].from_socket, nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes.remove(x)

if __name__ == '__main__':
    want = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else list(STYLE)+['fifty']; body, rig, bv, top, M = load_head(); head = Head(bv, top); done = {}
    for n in want: done[n] = build(n, head)
    if PREVIEW:
        for n in want: preview(body, done[n][:1]+([done['fifty'][0]] if 'fifty' in done and n[:7] == 'dastar_' and n != 'dastar_dumalla' else []), n)
    if not PREVIEW: export([o for v in done.values() for o in v], M)
