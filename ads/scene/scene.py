"""The clay world: the cañas, Plaza Alta, tables, phones, the bill, the sun on its wire, the logo end card, light and camera.

Imported by a film (see paco.py), which poses it frame by frame."""

import bpy, math, random, json, sys, os
from mathutils import Vector, Euler, noise

R = os.getcwd() + "/"  # everything is read from and written to ads/out, the folder the scripts run in
FPS = 12
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
C = S.collection


def hexc(h):
    h = h.lstrip("#")
    v = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v) + (1,)


BOIL = []


def clay(name, col, rough=0.55, bump=0.35, scale=1.0, sss=0, img=None, coat=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N = nt.nodes
    L = nt.links
    p = next(n for n in N if n.type == "BSDF_PRINCIPLED")
    p.inputs["Roughness"].default_value = rough
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = 0.25
    tc = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    L.new(tc.outputs["Object"], mp.inputs["Vector"])
    BOIL.append(mp)
    n1 = N.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 5 * scale
    n1.inputs["Detail"].default_value = 3
    w = N.new("ShaderNodeTexWave")
    w.wave_type = "RINGS"
    w.inputs["Scale"].default_value = 9 * scale
    w.inputs["Distortion"].default_value = 7
    w.inputs["Detail"].default_value = 1
    w.inputs["Detail Scale"].default_value = 0.8
    n2 = N.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 2.2 * scale
    for t in (n1, w, n2):
        L.new(mp.outputs[0], t.inputs["Vector"])
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.52
    ramp.color_ramp.elements[1].position = 0.66
    L.new(n2.outputs[0], ramp.inputs[0])
    mul = N.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    L.new(w.outputs[1], mul.inputs[0])
    L.new(ramp.outputs[0], mul.inputs[1])
    mu2 = N.new("ShaderNodeMath")
    mu2.operation = "MULTIPLY_ADD"
    L.new(mul.outputs[0], mu2.inputs[0])
    mu2.inputs[1].default_value = 0.16
    L.new(n1.outputs[0], mu2.inputs[2])
    b = N.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    b.inputs["Distance"].default_value = 0.05 / scale
    L.new(mu2.outputs[0], b.inputs["Height"])
    L.new(b.outputs[0], p.inputs["Normal"])
    if img:
        t = N.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(img)
        L.new(t.outputs[0], p.inputs["Base Color"])
    else:
        mx = N.new("ShaderNodeMixRGB")
        c = hexc(col)
        mx.inputs[1].default_value = tuple(x * 0.86 for x in c[:3]) + (1,)
        mx.inputs[2].default_value = tuple(min(1, x * 1.08) for x in c[:3]) + (1,)
        L.new(n1.outputs[0], mx.inputs[0])
        L.new(mx.outputs[0], p.inputs["Base Color"])
    if sss:
        p.inputs["Subsurface Weight"].default_value = sss
        p.inputs["Subsurface Radius"].default_value = (0.3, 0.15, 0.05)
        p.inputs["Subsurface Scale"].default_value = 0.25
    return m


M = dict(
    beer=clay("beer", "#F7A416", 0.38, 0.22, 1, 0.35, coat=0.35),
    glass=clay("glass", "#FBE3AE", 0.3, 0.15, 1, 0.2, coat=0.4),
    foam=clay("foam", "#FFF3DA", 0.5, 0.16, 1.3, 0.55, coat=0.15),
    bubble=clay("bubble", "#FFF9EC", 0.28, 0.03, 1, 0.5, coat=0.5),
    white=clay("white", "#FFFDF8", 0.35, 0.05, coat=0.5),
    black=clay("black", "#1B1A1D", 0.3, 0.08, coat=0.5),
    dark=clay("dark", "#4A2A16", 0.6, 0.3, 2),
    lid=clay("lid", "#E8900C", 0.45, 0.2),
    blush=clay("blush", "#F2694A", 0.7, 0.2),
    cream=clay("cream", "#F6E7CB"),
    red=clay("red", "#B8402B"),
    redc=clay("redc", "#D2492F", 0.45, 0.3),
    green=clay("green", "#4E8A4A"),
    green2=clay("green2", "#2F6B57"),
    orange=clay("orange", "#F0801A"),
    wood=clay("wood", "#A8713F", 0.7, 0.4),
    steel=clay("steel", "#C9D0D4", 0.4, 0.2),
    charcoal=clay("charcoal", "#3A3331"),
    window=clay("window", "#29414F", 0.35, 0.2),
    sun=clay("sun", "#FFC02E", 0.6, 0.35),
    rays=clay("rays", "#F59E0B", 0.6, 0.35),
    cloud=clay("cloud", "#FFFFFF", 0.9, 0.3, 0.5),
    olive=clay("olive", "#7E8B2A", 0.35, 0.2),
    pink=clay("pink", "#F2A08C"),
    wire=clay("wire", "#777777", 0.5, 0.1),
    cubes=clay("cubes", "#fff", 0.75, 0.3, 0.5, img=R + "tex/cubes.png"),
    diam=clay("diam", "#fff", 0.75, 0.3, 0.5, img=R + "tex/diam.png"),
    diam2=clay("diam2", "#fff", 0.75, 0.3, 0.5, img=R + "tex/diam2.png"),
    brick=clay("brick", "#fff", 0.8, 0.5, 0.5, img=R + "tex/brick.png"),
    phone=clay("phone", "#17181C", 0.25, 0.04, coat=0.8),
    phoneEdge=clay("phoneEdge", "#C98A2B", 0.28, 0.05, coat=0.6),
)


def link(o, mat=None, par=None, loc=None, rot=None, scl=None, smooth=True):
    C.objects.link(o)
    if mat:
        o.data.materials.append(M[mat])
    if par:
        o.parent = par
    if loc is not None:
        o.location = loc
    if rot is not None:
        o.rotation_euler = rot
    if scl is not None:
        o.scale = scl if hasattr(scl, "__len__") else (scl,) * 3
    if smooth and o.type == "MESH":
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def lathe(name, prof, mat, n=40, **k):
    v = []
    f = []
    for r, z in prof:
        for i in range(n):
            a = 2 * math.pi * i / n
            v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(n):
            f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f.append(tuple(range(n - 1, -1, -1)))
    f.append(tuple((len(prof) - 1) * n + i for i in range(n)))
    m = bpy.data.meshes.new(name)
    m.from_pydata(v, [], f)
    return link(bpy.data.objects.new(name, m), mat, **k)


import bmesh


def prim(kind, name, mat, seg=24, lump=0, bev=0, sub=0, **k):
    bm = bmesh.new()
    if kind == "sphere":
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=1)
    if kind == "box":
        bmesh.ops.create_cube(bm, size=1)
    if lump:
        for v in bm.verts:
            v.co *= 1 + lump * noise.noise(v.co * 2.3 + Vector((hash(name) % 50 if False else len(name) * 3.1, 0, 0)))
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    o = link(bpy.data.objects.new(name, m), mat, smooth=kind != "box", **k)
    if bev:
        b = o.modifiers.new("b", "BEVEL")
        b.width = bev
        b.segments = 3
        # bevel width is in object space before scale: apply the scale first
        s = o.scale.copy()
        for v in o.data.vertices:
            v.co = Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z))
        o.scale = (1, 1, 1)
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def tube(name, pts, r, mat, par=None, cyclic=False, **k):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 4
    c.use_fill_caps = True
    s = c.splines.new("NURBS" if len(pts) > 2 else "POLY")
    s.points.add(len(pts) - 1)
    if len(pts) > 2:
        s.use_endpoint_u = not cyclic
        s.order_u = 3
    s.use_cyclic_u = cyclic
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    return link(bpy.data.objects.new(name, c), mat, par, **k)


def empty(name, par=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    C.objects.link(e)
    e.parent = par
    e.location = loc
    return e


def show(objs, on):
    for o in objs:
        o.hide_render = not on


def tree_objs(e):
    return [e] + [c for c in e.children_recursive]


# ---------- the caña ----------
def rad(z):
    return 0.265 + 0.09 * (z / 0.86)


def foamhead(n, par):
    """A creamy beer head: soft puffs melted into one skin, running over the rim in a few drips."""
    r = random.Random(11 + len(n))
    P = [
        ((0, 0, 0.93), (0.345, 0.345, 0.13)),
        ((0.0, 0.0, 1.03), (0.25, 0.24, 0.13)),
        ((0.03, 0.01, 1.12), (0.15, 0.145, 0.10)),
    ]
    for i in range(8):
        a = i * math.pi / 4 + 0.2
        P.append(
            (
                (0.268 * math.cos(a), 0.268 * math.sin(a), 0.925 + r.uniform(-0.008, 0.02)),
                (r.uniform(0.135, 0.155), r.uniform(0.135, 0.155), r.uniform(0.095, 0.115)),
            )
        )
    for i in range(5):
        a = i * math.tau / 5 + 0.75
        P.append(((0.17 * math.cos(a), 0.17 * math.sin(a), 1.03 + r.uniform(-0.01, 0.02)), (0.115, 0.115, 0.085)))
    for a, l, w in (
        (-0.86, 0.20, 0.05),
        (-2.25, 0.10, 0.045),
        (-1.95, 0.055, 0.04),
        (-0.35, 0.10, 0.045),
        (1.2, 0.13, 0.05),
        (2.6, 0.12, 0.05),
    ):  # drips, the long one beside the right brow
        for k in range(7):
            z = 0.90 - l * k / 6
            q = 0.372 + 0.012 * (k < 2) if z > 0.80 else rad(z) + 0.022
            P.append(((q * math.cos(a), q * math.sin(a), z), (w * (1 if k < 6 else 1.18),) * 2 + (w * 1.1,)))
    bm = bmesh.new()
    for c, sc in P:
        g = bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1)["verts"]
        for v in g:
            v.co = Vector((v.co.x * sc[0] + c[0], v.co.y * sc[1] + c[1], v.co.z * sc[2] + c[2]))
    m = bpy.data.meshes.new(n + "fm")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new(n + "fm", m)
    C.objects.link(o)
    d = o.modifiers.new("r", "REMESH")
    d.mode = "VOXEL"
    d.voxel_size = 0.011
    w = o.modifiers.new("s", "SMOOTH")
    w.factor = 0.5
    w.iterations = 8
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    out = [link(bpy.data.objects.new(n + "foam", me), "foam", par)]
    return out


class Cana:
    def __init__(s, n, face=1.0):
        s.n = n
        s.root = empty(n)
        s.b = empty(n + "b", s.root)
        s.body = lathe(
            n + "body",
            [(0.2, 0.10), (0.262, 0.105), (0.275, 0.14)]
            + [(rad(z / 20), z / 20) for z in range(4, 18)]
            + [(0.33, 0.87)],
            "beer",
            par=s.b,
        )
        s.base = lathe(
            n + "base", [(0.23, 0.02), (0.272, 0.03), (0.285, 0.07), (0.278, 0.13), (0.2, 0.135)], "glass", par=s.b
        )
        s.rim = lathe(
            n + "rim", [(0.352, 0.80), (0.375, 0.81), (0.381, 0.86), (0.372, 0.90), (0.345, 0.9)], "glass", par=s.b
        )
        s.foam = foamhead(n, s.b)
        s.f = empty(n + "f", s.b)
        s.eyes = []
        s.pup = []
        s.lid = []
        s.brow = []
        for i, x in enumerate((-0.115, 0.115)):
            z = 0.58
            y = -math.sqrt(rad(z) ** 2 - x * x) + 0.015
            s.eyes.append(prim("sphere", n + "e%d" % i, "white", 24, par=s.f, loc=(x, y, z), scl=(0.088, 0.06, 0.1)))
            pu = prim("sphere", n + "p%d" % i, "black", 20, par=s.f, scl=(0.045, 0.02, 0.052))
            s.pup.append(pu)
            hl = prim("sphere", n + "h%d" % i, "white", 10, par=pu, loc=(-0.35, -0.85, 0.42), scl=(0.3, 0.4, 0.27))
            li = prim("sphere", n + "l%d" % i, "lid", 24, par=s.f, loc=(x, y, z))
            s.lid.append(li)
            s.brow.append(
                tube(n + "b%d" % i, [(-0.07, 0, -0.008), (0, -0.012, 0.012), (0.07, 0, -0.008)], 0.02, "dark", par=s.f)
            )

        def arc(w, h, yoff=0, k=9):
            p = []
            for i in range(k):
                x = w * (2 * i / (k - 1) - 1)
                z = 0.365 + h * ((x / w) ** 2 - 0.5)
                p.append((x, -math.sqrt(rad(z) ** 2 - x * x) - 0.006, z))
            return p

        s.m = {
            "smile": tube(n + "ms", arc(0.095, 0.065), 0.017, "dark", par=s.f),
            "flat": tube(n + "mf", arc(0.06, 0.004), 0.017, "dark", par=s.f),
            "frown": tube(n + "mw", arc(0.08, -0.055), 0.017, "dark", par=s.f),
            "smirk": tube(n + "mk", [(x, y, z + x * 0.25) for x, y, z in arc(0.075, 0.03)], 0.017, "dark", par=s.f),
            "wavy": tube(
                n + "mv",
                [(x, y, z + 0.022 * math.sin(i * 2.1)) for i, (x, y, z) in enumerate(arc(0.09, 0.0, k=12))],
                0.016,
                "dark",
                par=s.f,
            ),
            "o": prim("sphere", n + "mo", "dark", 20, par=s.f, loc=(0, -rad(0.35), 0.35), scl=(0.042, 0.022, 0.055)),
            "grin": prim(
                "sphere", n + "mg", "dark", 24, par=s.f, loc=(0, -rad(0.36) + 0.012, 0.355), scl=(0.1, 0.035, 0.07)
            ),
        }
        s.tongue = prim(
            "sphere", n + "mt", "redc", 16, par=s.f, loc=(0, -rad(0.33) - 0.008, 0.318), scl=(0.055, 0.024, 0.03)
        )
        s.bl = [
            prim(
                "sphere",
                n + "c%d" % i,
                "blush",
                16,
                par=s.f,
                loc=(x, -math.sqrt(rad(0.43) ** 2 - x * x) + 0.012, 0.43),
                scl=(0.042, 0.02, 0.03),
            )
            for i, x in enumerate((-0.2, 0.2))
        ]
        s.arm = [tube(n + "a%d" % i, [(0, 0, 0)] * 4, 0.026, "dark", par=s.b) for i in (0, 1)]
        s.hand = [prim("sphere", n + "ha%d" % i, "beer", 16, 0.08, par=s.b, scl=0.062) for i in (0, 1)]
        s.foot = [
            prim("sphere", n + "fo_%d" % i, "dark", 16, par=s.root, loc=(x, -0.07, 0.035), scl=(0.085, 0.12, 0.05))
            for i, x in enumerate((-0.12, 0.12))
        ]
        s.g = empty(n + "g", s.f)
        s.gl = []
        for x in (-0.12, 0.12):
            s.gl.append(
                prim(
                    "box",
                    n + "gl",
                    "black",
                    bev=0.045,
                    par=s.g,
                    loc=(x, -0.375, 0),
                    rot=(0, 0, x * 1.6),
                    scl=(0.2, 0.045, 0.15),
                )
            )
        s.gl.append(tube(n + "gb", [(-0.05, -0.39, 0.03), (0.05, -0.39, 0.03)], 0.016, "black", par=s.g))
        for x in (-1, 1):
            s.gl.append(
                tube(
                    n + "gt",
                    [(x * 0.21, -0.35, 0.03), (x * 0.345, -0.15, 0.04), (x * 0.35, 0.08, 0.03)],
                    0.013,
                    "black",
                    par=s.g,
                )
            )
        s.all = tree_objs(s.root)

    D = dict(
        x=0,
        y=0,
        z=0,
        rz=0,
        lean=0,
        pitch=0,
        sq=1,
        lid=0.12,
        lx=0,
        lz=0,
        mouth="smile",
        brow=0,
        bz=0,
        al=(-0.42, -0.06, 0.2),
        ar=(0.42, -0.06, 0.2),
        glasses=0,
        gz=0,
        blush=0,
        shake=0,
        scale=1,
        foot=0,
        vis=1,
    )

    def pose(s, f, **k):
        q = dict(s.D)
        q.update(k)
        rnd = random.Random(f * 7 + len(s.n) * 131)
        show(s.all, bool(q["vis"]))
        if not q["vis"]:
            return
        j = lambda a: rnd.uniform(-a, a)
        s.root.location = (q["x"] + j(0.004) + q["shake"] * (1 if f % 2 else -1), q["y"] + j(0.003), q["z"])
        s.root.rotation_euler = (0, 0, q["rz"] + j(0.008))
        s.root.scale = (q["scale"],) * 3
        w = 1 / math.sqrt(q["sq"])
        s.b.scale = (w, w, q["sq"])
        s.b.rotation_euler = (q["pitch"] + j(0.006), q["lean"] + j(0.006), 0)
        s.b.location = (0, 0, 0.05)
        for i, x in enumerate((-0.115, 0.115)):
            y = -math.sqrt(rad(0.58) ** 2 - x * x) + 0.015
            lx, lz = q["lx"] * 0.036, q["lz"] * 0.042
            s.pup[i].location = (x + lx, y - 0.052 + abs(q["lx"]) * 0.006 + abs(q["lz"]) * 0.004, 0.58 + lz)
            L = q["lid"]
            s.lid[i].scale = (0.096, 0.069, 0.108)
            s.lid[i].location = (x, y + 0.012 - 0.012 * min(1, L * 1.5), 0.58 + (1 - L) * 0.13 + 0.0)
            s.lid[i].hide_render = L < 0.03
            # lids are clipped by hiding in the body: slide them down over the eye
            s.lid[i].scale = (0.096, 0.02 + 0.05 * min(1, L * 1.6), 0.03 + 0.082 * L)
            s.lid[i].location = (x, y - 0.002, 0.58 + 0.1 * (1 - L))
            show(tree_objs(s.pup[i]), L < 0.9)  # a closed eye shows no pupil
            sg = 1 if i == 0 else -1
            s.brow[i].location = (x, -math.sqrt(rad(0.74) ** 2 - x * x) - 0.012, 0.735 + q["bz"] * 0.05 + j(0.002))
            s.brow[i].rotation_euler = (0, sg * q["brow"] * 0.5, 0)
        for n, o in s.m.items():
            o.hide_render = n != q["mouth"]
        s.tongue.hide_render = q["mouth"] != "grin"
        for o in s.bl:
            o.hide_render = q["blush"] <= 0
            o.scale = (0.042 * max(0.1, q["blush"]), 0.02, 0.03 * max(0.1, q["blush"]))
        for i, (h, sg) in enumerate(((q["al"], -1), (q["ar"], 1))):
            sh = Vector((sg * 0.30, -0.02, 0.42))
            h = Vector(h) + Vector((j(0.006), j(0.006), j(0.006)))
            mid = (sh + h) / 2 + Vector((sg * 0.09, 0, -0.04))
            for p, c in zip(s.arm[i].data.splines[0].points, (sh, sh.lerp(mid, 0.6), mid, h)):
                p.co = (*c, 1)
            s.hand[i].location = h
        for i, x in enumerate((-0.12, 0.12)):
            s.foot[i].location = (x, -0.07 - q["foot"] * 0.05, 0.035 - (q["foot"] * 0.05))
            s.foot[i].rotation_euler = (q["foot"] * 0.6, 0, 0)
        show(s.gl, q["glasses"] > 0)
        s.g.location = (0, 0, 0.585 + q["gz"])
        s.g.rotation_euler = (q["gz"] * -0.5, 0, q.get("gt", 0))


A = Cana("A")
B2 = Cana("Be")
B3 = Cana("Cee")
B4 = Cana("Deeee")

# ---------- plaza ----------
SETS = {}


def group(name, fn):
    before = set(C.objects)
    fn()
    SETS[name] = [o for o in C.objects if o not in before]


def floor():
    m = clay("floor", "#E9C9A0", 0.8, 0.45, 0.6)
    nt = m.node_tree
    N = nt.nodes
    L = nt.links
    p = next(n for n in N if n.type == "BSDF_PRINCIPLED")
    b = N.new("ShaderNodeTexBrick")
    tc = N.new("ShaderNodeTexCoord")
    L.new(tc.outputs["Object"], b.inputs["Vector"])
    b.inputs["Scale"].default_value = 1.0
    b.offset = 0
    b.inputs["Brick Width"].default_value = 1.15
    b.inputs["Row Height"].default_value = 1.15
    b.inputs["Mortar Size"].default_value = 0.028
    b.inputs["Mortar Smooth"].default_value = 0.4
    b.inputs["Color1"].default_value = hexc("#EBCFA8")
    b.inputs["Color2"].default_value = hexc("#DDB488")
    b.inputs["Mortar"].default_value = hexc("#A98662")
    L.new(b.outputs["Color"], p.inputs["Base Color"])
    M["floor"] = m
    me = bpy.data.meshes.new("fl")
    me.from_pydata([(-30, -20, 0), (30, -20, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
    link(bpy.data.objects.new("floor", me), "floor")
    sk = bpy.data.materials.new("sky")
    sk.use_nodes = True
    pr = next(n for n in sk.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    pr.inputs["Base Color"].default_value = hexc("#7CC3DC")
    pr.inputs["Roughness"].default_value = 1
    pr.inputs["Emission Color"].default_value = hexc("#7CC3DC")
    pr.inputs["Emission Strength"].default_value = 0.42
    M["sky"] = sk
    me = bpy.data.meshes.new("sk")
    me.from_pydata([(-40, 26, -1), (40, 26, -1), (40, 26, 45), (-40, 26, 45)], [], [(0, 1, 2, 3)])
    link(bpy.data.objects.new("sky", me), "sky")


group("floor", floor)


def uvbox(o, w, h):
    me = o.data
    uv = me.uv_layers.new(name="u")
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((v.x if abs(p.normal.x) < 0.5 else v.y) / 5 + 0.5, (v.z) / 10 + 0.5)


def building(x, y, w, h, mat, rz=0, arches=2, cols=2, shut="green2", d=3):
    e = empty("bld", loc=(x, y, 0))
    e.rotation_euler = (0, 0, rz)
    o = prim("box", "b", mat, bev=0.12, par=e, loc=(0, d / 2, h / 2), scl=(w, d, h))
    uvbox(o, w, h)
    prim("box", "c", "cream", bev=0.08, par=e, loc=(0, d / 2, h + 0.1), scl=(w + 0.35, d + 0.35, 0.35))
    prim("box", "c", "cream", bev=0.05, par=e, loc=(0, -0.05, 3.15), scl=(w + 0.12, 0.3, 0.22))
    prim("box", "pl", "cream", bev=0.05, par=e, loc=(0, -0.03, 1.55), scl=(w - 0.02, 0.14, 3.1))
    for i in range(arches):
        ax = w * ((i + 0.5) / arches - 0.5)
        aw = min(0.62, w / arches * 0.36)
        prim("box", "ad", "charcoal", bev=0.03, par=e, loc=(ax, -0.09, 0.95), scl=(aw * 2, 0.1, 1.9))
        lathe(
            "at", [(aw, 0), (aw, 0.1)], "charcoal", par=e, loc=(ax, -0.04, 1.9), rot=(math.pi / 2, 0, 0), smooth=False
        )
        tube(
            "ar",
            [
                (ax - aw, -0.14, 0),
                (ax - aw, -0.14, 1.0),
                (ax - aw, -0.14, 1.9),
                (ax - aw * 0.75, -0.14, 1.9 + aw * 0.72),
                (ax, -0.14, 1.9 + aw * 1.12),
                (ax + aw * 0.75, -0.14, 1.9 + aw * 0.72),
                (ax + aw, -0.14, 1.9),
                (ax + aw, -0.14, 1),
                (ax + aw, -0.14, 0),
            ],
            0.09,
            "red" if mat != "brick" else "cream",
            par=e,
        )
    z = 4.5
    while z < h - 1:
        for i in range(cols):
            wx = w * ((i + 0.5) / cols - 0.5)
            prim("box", "wf", "cream", bev=0.04, par=e, loc=(wx, -0.02, z), scl=(0.98, 0.16, 1.5))
            prim("box", "wd", "window", bev=0.02, par=e, loc=(wx, -0.1, z), scl=(0.7, 0.08, 1.2))
            for sg in (-1, 1):
                prim(
                    "box",
                    "sh",
                    shut,
                    bev=0.03,
                    par=e,
                    loc=(wx + sg * 0.62, -0.14, z),
                    rot=(0, 0, sg * 0.25),
                    scl=(0.42, 0.08, 1.3),
                )
            prim("box", "bl", "charcoal", bev=0.03, par=e, loc=(wx, -0.3, z - 0.72), scl=(1.25, 0.55, 0.09))
            tube("br", [(wx - 0.6, -0.55, z - 0.3), (wx + 0.6, -0.55, z - 0.3)], 0.03, "charcoal", par=e)
            for k in range(6):
                tube(
                    "bb",
                    [(wx - 0.6 + k * 0.24, -0.55, z - 0.7), (wx - 0.6 + k * 0.24, -0.55, z - 0.3)],
                    0.018,
                    "charcoal",
                    par=e,
                )
            if (i + int(z)) % 2:
                for k in range(3):
                    prim("sphere", "gn", "green", 14, 0.3, par=e, loc=(wx - 0.35 + k * 0.35, -0.55, z - 0.5), scl=0.17)
                    prim("sphere", "fl", "redc", 10, 0.2, par=e, loc=(wx - 0.3 + k * 0.33, -0.68, z - 0.42), scl=0.07)
        z += 2.35


def town():
    building(-6.6, 7.2, 4.3, 8.6, "diam2", arches=2, shut="green2")
    building(-2.35, 8, 4.1, 10.2, "cubes", arches=2, shut="charcoal")
    building(1.9, 8, 4.2, 8.8, "diam", arches=2, shut="green2")
    building(6.3, 7.2, 4.4, 10.6, "diam2", arches=2, shut="red")
    building(-8.2, 1.5, 5, 9, "diam", rz=math.pi / 2 * 0.92, arches=2)
    building(8.2, 6.5, 5, 8.4, "cubes", rz=-math.pi / 2 * 0.92, arches=2)
    # Torre de Espantaperros
    t = empty("tower", loc=(-0.4, 15, 0))
    o = lathe("tw", [(1.75, 0), (1.7, 12.6)], "brick", n=8, par=t, smooth=False)
    me = o.data
    uv = me.uv_layers.new(name="u")
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((math.atan2(v.y, v.x) * 1.75) / 5, v.z / 10)
    for i in range(8):
        a = (i + 0.5) * math.pi / 4
        prim(
            "box",
            "cr",
            "cream",
            bev=0.05,
            par=t,
            loc=(1.5 * math.cos(a), 1.5 * math.sin(a), 12.85),
            rot=(0, 0, a),
            scl=(0.45, 0.7, 0.6),
        )
    lathe(
        "t2", [(0.8, 12.5), (0.78, 14.6), (0.95, 14.65), (0.95, 14.85), (0.1, 15.6)], "cream", n=8, par=t, smooth=False
    )
    st = empty("stork", par=t, loc=(0, -0.3, 15.5))
    prim("sphere", "nest", "wood", 20, 0.4, par=st, scl=(0.75, 0.75, 0.25))
    prim("sphere", "bd", "white", 20, par=st, loc=(0, 0, 0.95), rot=(0, -0.3, 0), scl=(0.5, 0.27, 0.3))
    prim("sphere", "wg", "black", 16, par=st, loc=(0.32, -0.05, 0.95), rot=(0, -0.2, 0), scl=(0.36, 0.29, 0.17))
    tube("nk", [(-0.35, 0, 1.05), (-0.55, 0, 1.4), (-0.5, 0, 1.7)], 0.08, "white", par=st)
    prim("sphere", "hd", "white", 16, par=st, loc=(-0.52, 0, 1.8), scl=0.15)
    tube("bk", [(-0.62, 0, 1.8), (-1.15, 0, 1.68)], 0.045, "redc", par=st)
    for x in (-0.08, 0.1):
        tube("lg", [(x, 0, 0.1), (x, 0, 0.75)], 0.03, "redc", par=st)
    for x, y in ((-4.4, 5.2), (4.3, 5.4)):
        prim("box", "pt", "red", bev=0.08, loc=(x, y, 0.35), scl=(0.9, 0.9, 0.7))
        tube("tr", [(x, y, 0.6), (x + 0.05, y, 1.5), (x, y, 2.5)], 0.12, "wood")
        random.seed(int(x * 10))
        for i in range(9):
            prim(
                "sphere",
                "lf" + str(i),
                "green",
                16,
                0.35,
                loc=(x + random.uniform(-0.55, 0.55), y + random.uniform(-0.5, 0.5), 2.9 + random.uniform(-0.4, 0.6)),
                scl=random.uniform(0.45, 0.62),
            )
        for i in range(9):
            a = random.uniform(3.4, 6)
            prim(
                "sphere",
                "or",
                "orange",
                12,
                loc=(x + 0.95 * math.cos(a), y + 0.85 * math.sin(a), 2.9 + random.uniform(-0.5, 0.7)),
                scl=0.12,
            )


group("town", town)
CL = []


def clouds():
    for x, y, z, s in ((-4.5, 20, 15.5, 1.2), (5, 21, 13.2, 1.5), (1.5, 22, 19, 1.1)):
        e = empty("cl", loc=(x, y, z))
        CL.append(e)
        for dx, dz, r in ((-1.1, 0, 0.6), (-0.4, 0.35, 0.8), (0.45, 0.25, 0.72), (1.15, 0, 0.5), (0, -0.1, 0.8)):
            prim("sphere", "cc", "cloud", 20, 0.15, par=e, loc=(dx * s, 0, dz * s), scl=(r * s, 0.12, r * s))
        tube("cw", [(0, 0, 0.8 * s), (0, 0, 20)], 0.014, "wire", par=e)


group("clouds", clouds)


def mksun(name, r=1.25, wire=True):
    e = empty(name)
    lathe(
        name + "d",
        [(r * 0.93, -0.1), (r, -0.05), (r, 0.05), (r * 0.93, 0.1)],
        "sun",
        n=48,
        par=e,
        rot=(math.pi / 2, 0, 0),
    )
    s = empty(name + "r", par=e)
    for i in range(12):
        a = i * math.pi / 6
        prim(
            "box",
            name + "y",
            "rays",
            bev=0.09,
            par=s,
            loc=(math.cos(a) * r * 1.5, 0, math.sin(a) * r * 1.5),
            rot=(0, -a, 0),
            scl=(r * 0.42, 0.12, r * 0.2),
        )
    if wire:
        tube(name + "w", [(0, 0.05, r), (0, 0.05, 25)], 0.02, "wire", par=e)
    return e, s


def hsun():
    global SUNO
    SUNO = mksun("sunp")


group("sunp", hsun)


def table(n, x, y, h=1.55, r=1.2, chairs=((-1.65, 0.35, 0.5), (1.65, 0.4, -0.5)), props=True):
    def f():
        e = empty(n, loc=(x, y, 0))
        lathe("tt", [(r - 0.05, h - 0.12), (r, h - 0.1), (r, h - 0.03), (r - 0.04, h)], "cream", n=64, par=e)
        lathe(
            "te",
            [(r + 0.005, h - 0.1), (r + 0.03, h - 0.085), (r + 0.03, h - 0.045), (r + 0.005, h - 0.03)],
            "steel",
            n=64,
            par=e,
        )
        lathe("tl", [(0.09, 0.1), (0.09, h - 0.1)], "steel", par=e)
        lathe("tb", [(0.6, 0), (0.58, 0.07), (0.12, 0.14)], "steel", par=e)
        for cx, cy, rz in chairs:
            c = empty("ch", par=e, loc=(cx, cy, 0))
            c.rotation_euler = (0, 0, rz + math.pi / 2 * (1 if cx < 0 else -1))
            prim("box", "cs", "redc", bev=0.07, par=c, loc=(0, 0, 0.95), scl=(0.95, 0.95, 0.12))
            prim("box", "cb", "redc", bev=0.07, par=c, loc=(0, 0.46, 1.85), rot=(-0.12, 0, 0), scl=(0.95, 0.1, 0.65))
            for sx in (-0.42, 0.42):
                tube("cl", [(sx, -0.42, 0), (sx, -0.4, 0.95)], 0.035, "steel", par=c)
                tube("cl", [(sx, 0.5, 0), (sx, 0.42, 1), (sx, 0.52, 2.1)], 0.035, "steel", par=c)
        if props:
            d = empty("dish", par=e, loc=(0.62, 0.25, h))
            lathe("di", [(0.13, 0), (0.27, 0.07), (0.29, 0.09), (0.25, 0.085), (0.12, 0.03)], "white", par=d)
            for i in range(7):
                a = i * 1.05
                q = 0.13 if i < 6 else 0
                prim(
                    "sphere",
                    "ol",
                    "olive",
                    14,
                    par=d,
                    loc=(q * math.cos(a), q * math.sin(a), 0.1 + (0.05 if i == 6 else 0)),
                    scl=(0.055, 0.055, 0.065),
                )
            v = empty("nap", par=e, loc=(-0.62, 0.42, h))
            prim("box", "nb", "steel", bev=0.03, par=v, loc=(0, 0, 0.2), rot=(0, 0, 0.4), scl=(0.42, 0.26, 0.4))
            prim("box", "np", "white", bev=0.01, par=v, loc=(0, 0, 0.42), rot=(0.1, 0.1, 0.45), scl=(0.34, 0.1, 0.2))

    group(n, f)


table("T1", -1.55, 0, chairs=((-0.9, 1.75, -1.08),), props=False)
table("T2", 1.55, 0.9, chairs=((0.95, 1.8, 1.05),), props=True)
table("T0", 0, 0, r=1.45, chairs=((-1.35, 2.0, -1.0), (1.35, 2.0, 1.0)))
# ---------- phone ----------
PW, PH, BZ = 3.4, 3.4 * 2112 / 1050, 0.13


def rrect(w, h, r, n=12):
    p = []
    for cx, cy, a0 in (
        (w / 2 - r, h / 2 - r, 0),
        (-w / 2 + r, h / 2 - r, 90),
        (-w / 2 + r, -h / 2 + r, 180),
        (w / 2 - r, -h / 2 + r, 270),
    ):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            p.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return p


def slab(name, w, h, r, y0, y1, mat, par, bev=0.05):
    p = rrect(w, h, r)
    n = len(p)
    me = bpy.data.meshes.new(name)
    me.from_pydata(
        [(x, y0, z) for x, z in p] + [(x, y1, z) for x, z in p],
        [],
        [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
        + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)],
    )
    o = link(bpy.data.objects.new(name, me), mat, par, smooth=False)
    if bev:
        b = o.modifiers.new("b", "BEVEL")
        b.width = bev
        b.segments = 4
        b.limit_method = "ANGLE"
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return o


def phone():
    global PHONE, SCR
    PHONE = empty("phone")
    q = empty("pq", par=PHONE, loc=(0, 0, BZ + PH / 2))
    slab("pb", PW + 2 * BZ, PH + 2 * BZ, 0.56, -0.17, 0.17, "phoneEdge", q, 0.07)
    slab("pf", PW + 1.4 * BZ, PH + 1.4 * BZ, 0.5, -0.19, -0.1, "phone", q, 0.02)
    p = rrect(PW, PH, 0.42)
    me = bpy.data.meshes.new("scr")
    me.from_pydata([(x, -0.195, z) for x, z in p], [], [tuple(range(len(p) - 1, -1, -1))])
    uv = me.uv_layers.new(name="u")
    for l in me.loops:
        v = me.vertices[l.vertex_index].co
        uv.data[l.index].uv = (v.x / PW + 0.5, v.z / PH + 0.5)
    m = bpy.data.materials.new("scr")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    t = nt.nodes.new("ShaderNodeTexImage")
    em = nt.nodes.new("ShaderNodeEmission")
    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.12
    mx = nt.nodes.new("ShaderNodeMixShader")
    mx.inputs[0].default_value = 0.025
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    em.inputs[1].default_value = 1.12
    nt.links.new(t.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], mx.inputs[1])
    nt.links.new(gl.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], o.inputs[0])
    M["scr"] = m
    SCR = t
    SCR.extension = "EXTEND"
    link(bpy.data.objects.new("scr", me), "scr", q, smooth=False)


group("phone", phone)


def crate():
    prim("box", "crate", "wood", bev=0.05, loc=(-1.05, -1.5, 0.615), scl=(1.1, 0.9, 1.23))


group("crate", crate)


# ---------- the bill ----------
def bill():
    global BILL
    BILL = empty("bill")
    lathe("bs", [(0.22, 0), (0.42, 0.045), (0.44, 0.06), (0.40, 0.055), (0.2, 0.02)], "white", n=48, par=BILL)
    me = bpy.data.meshes.new("tk")
    n = 10
    v = []
    f = []
    for i in range(n + 1):
        t = i / n
        z = 0.62 * t
        y = 0.06 * math.sin(t * math.pi) * -1 + 0.10 * t * t
        v += [(-0.235, y, z), (0.235, y, z)]
    for i in range(n):
        f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    me.from_pydata(v, [], f)
    uv = me.uv_layers.new(name="u")
    for l in me.loops:
        q = l.vertex_index
        uv.data[l.index].uv = (q % 2, (q // 2) / n)
    o = link(bpy.data.objects.new("tk", me), "ticket", BILL, (0, -0.02, 0.035), (-0.42, 0, 0.04))
    m = o.modifiers.new("s", "SOLIDIFY")
    m.thickness = 0.008


M["ticket"] = clay("ticket", "#fff", 0.85, 0.08, 0.5, img=R + "tex/ticket.png")
group("bill", bill)
# ---------- end card: the real mark and wordmark, in clay on a cream wall ----------
U = 0.074
LX = lambda x: (x - 24.5) * U
LZ = lambda y: (44 - y) * U + 0.12
M["wall"] = clay("wall", "#FFFBF1", 0.9, 0.12, 0.35)
M["ink"] = clay("ink", "#1F2328", 0.5, 0.25)
M["lsun"] = clay("lsun", "#FFC53D", 0.5, 0.3)
M["lray"] = clay("lray", "#F5A623", 0.5, 0.3)
M["lglass"] = clay("lglass", "#FFB020", 0.4, 0.25, coat=0.3)
M["lfoam"] = clay("lfoam", "#FFF8E7", 0.75, 0.4, 1.3)
M["lshine"] = clay("lshine", "#FFE08A", 0.45, 0.2)


def shape(name, contours, mat, ext, bev, par, y):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "2D"
    c.fill_mode = "BOTH"
    c.extrude = ext
    c.bevel_depth = bev
    c.bevel_resolution = 3
    c.offset = -bev * 0.8
    for pts in contours:
        s = c.splines.new("POLY")
        s.points.add(len(pts) - 1)
        s.use_cyclic_u = True
        for p, q in zip(s.points, pts):
            p.co = (q[0], q[1], 0, 1)
    return link(bpy.data.objects.new(name, c), mat, par, (0, y, 0), (math.pi / 2, 0, 0))


def endcard():
    global MUG, LSUN, LRAY, WORD
    me = bpy.data.meshes.new("wa")
    me.from_pydata([(-12, 0.62, -14), (12, 0.62, -14), (12, 0.62, 14), (-12, 0.62, 14)], [], [(0, 1, 2, 3)])
    link(bpy.data.objects.new("wall", me), "wall")
    MUG = empty("mug", loc=(LX(27), 0.32, LZ(44)))
    X = lambda x, y: ((x - 27) * U, (44 - y) * U)

    def rr(x, y, w, h, r):
        return [(a + (x + w / 2 - 27) * U, b + (44 - (y + h / 2)) * U) for a, b in rrect(w * U, h * U, r * U)]

    shape("mb", [rr(17, 19, 20, 25, 4)], "lglass", 0.15, 0.05, MUG, 0)
    tube(
        "mh",
        [
            (*[X(x, y)[0]], 0, X(x, y)[1])
            for x, y in (
                (36, 24),
                (38.5, 24),
                (41.6, 24),
                (44, 25.5),
                (44, 28),
                (44, 33),
                (44, 35.5),
                (41.6, 37),
                (38.5, 37),
                (36, 37),
            )
        ],
        1.5 * U,
        "lglass",
        MUG,
    )
    P = [(15.5, 20.5)]
    x, y = P[0]
    for a in (
        (0, -3.6, 3, -5.5, 6, -4.5),
        (1.2, -2.5, 5, -3, 7, -1),
        (2, -1.5, 5.5, -0.8, 6.5, 1.6),
        (2.4, 0.2, 3.6, 2.2, 3, 4.4),
    ):
        for k in range(1, 13):
            t = k / 12
            u = 1 - t
            P.append(
                (
                    x + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t**3 * a[4],
                    y + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t**3 * a[5],
                )
            )
        x += a[4]
        y += a[5]
    shape("mf", [[X(*p) for p in P]], "lfoam", 0.17, 0.07, MUG, -0.05)
    for sx in (23, 30):
        tube("ms", [(X(sx, 26)[0], -0.2, X(sx, 26)[1]), (X(sx, 39)[0], -0.2, X(sx, 39)[1])], 1.0 * U, "lshine", MUG)
    LSUN = empty("lsun", loc=(LX(19), 0.5, LZ(16)))
    lathe(
        "ls",
        [(7.1 * U, -0.09), (7.5 * U, -0.05), (7.5 * U, 0.05), (7.1 * U, 0.09)],
        "lsun",
        n=64,
        par=LSUN,
        rot=(math.pi / 2, 0, 0),
    )
    LRAY = []
    for a, b, c, d in (
        (9.1, 25.9, 11.58, 23.42),
        (5, 16, 8.5, 16),
        (9.1, 6.1, 11.58, 8.58),
        (19, 2, 19, 5.5),
        (28.9, 6.1, 26.42, 8.58),
    ):
        r = empty("lr", loc=(LX((a + c) / 2), 0.5, LZ((b + d) / 2)))
        LRAY.append(r)
        dx, dz = (c - a) / 2 * U, -(d - b) / 2 * U
        tube("ly", [(-dx, 0, -dz), (dx, 0, dz)], 1.3 * U, "lray", r)
        for sg in (-1, 1):
            prim("sphere", "lc", "lray", 16, par=r, loc=(sg * dx, 0, sg * dz), scl=1.3 * U)
    G = json.load(open(R + "wordmark.json"))
    W = max(p[0] for g in G for c in g for p in c)
    sz = 3.75 / W
    WORD = []
    for g in G:
        cx = sum(p[0] for p in g[0]) / len(g[0])
        e = empty("wd", loc=((cx - W / 2) * sz, 0.575, -1.0))
        WORD.append(e)
        shape("wl", [[((p[0] - cx) * sz, p[1] * sz) for p in c] for c in g], "ink", 0.028, 0.007, e, 0)


group("endcard", endcard)
# ---------- Paco's blanket: a paper napkin round his shoulders ----------
M["napkin"] = clay("napkin", "#FFFFFF", 0.9, 0.12, 1.4)
M["napkin2"] = clay("napkin2", "#D2492F", 0.8, 0.12, 1.4)


def napkin(par):
    v = []
    f = []
    n = 44
    h = 12
    op = math.radians(50)
    for j in range(h + 1):
        t = j / h
        z = 0.60 - 0.52 * t
        o = op * (1 - 0.62 * t**0.8)
        for i in range(n + 1):
            a = -math.pi / 2 + o + (2 * math.pi - 2 * o) * i / n
            r = (
                rad(max(0.1, z))
                + 0.045
                + 0.055 * t
                + (0.012 + 0.03 * t) * math.sin(a * 9 + 1.3 * math.sin(a * 3))
                + 0.02 * (1 - t) * (i in (0, n))
            )
            v.append((r * math.cos(a), r * math.sin(a), z + 0.035 * t * math.sin(a * 4 + 0.6)))
    for j in range(h):
        for i in range(n):
            q = j * (n + 1) + i
            f.append((q, q + 1, q + n + 2, q + n + 1))
    me = bpy.data.meshes.new("nk")
    me.from_pydata(v, [], f)
    o = link(bpy.data.objects.new("nk", me), "napkin", par)
    o.data.materials.append(M["napkin2"])
    for p in me.polygons:
        p.material_index = int(p.index // n == h - 2)
    m = o.modifiers.new("s", "SOLIDIFY")
    m.thickness = 0.02
    m = o.modifiers.new("u", "SUBSURF")
    m.levels = m.render_levels = 1
    return o


NAPK = napkin(A.b)


# ---------- the friends' own little phone ----------
def mini():
    global MINI
    MINI = empty("mini")
    slab("mb_", 0.36, 0.68, 0.07, -0.03, 0.03, "phone", MINI, 0.015)
    p = rrect(0.32, 0.63, 0.05)
    me = bpy.data.meshes.new("ms_")
    me.from_pydata([(x, -0.034, z) for x, z in p], [], [tuple(range(len(p) - 1, -1, -1))])
    uv = me.uv_layers.new(name="u")
    for l in me.loops:
        v = me.vertices[l.vertex_index].co
        uv.data[l.index].uv = (v.x / 0.32 + 0.5, v.z / 0.63 + 0.5)
    m = bpy.data.materials.new("mscr")
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(R + "app/tex/0275.jpg")
    m.node_tree.links.new(t.outputs[0], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 0.9
    p.inputs["Base Color"].default_value = (0, 0, 0, 1)
    M["mscr"] = m
    link(bpy.data.objects.new("ms_", me), "mscr", MINI, smooth=False)


group("mini", mini)


# ---------- light ----------
def light(kind, name, **k):
    l = bpy.data.lights.new(name, kind)
    o = bpy.data.objects.new(name, l)
    C.objects.link(o)
    for a, v in k.items():
        setattr(l, a, v)
    return o


SUN = light("SUN", "key", angle=0.02)
FILL = light("AREA", "fill", energy=160, size=9)
FILL.location = (3, -13, 7)
FILL.rotation_euler = Vector((3, -13, 4)).to_track_quat("Z", "Y").to_euler()
GLOW = light("AREA", "glow", energy=0, size=2.4)
GLOW.visible_glossy = False
W = bpy.data.worlds.new("w")
S.world = W
W.use_nodes = True
BG = next(n for n in W.node_tree.nodes if n.type == "BACKGROUND")
me = bpy.data.meshes.new("blk")
edge = [(-5, -40), (-5, -2.1), (0, -2.1), (0, -1), (0.35, -1), (0.35, 1.2), (0, 1.2), (0, 40)]
me.from_pydata([(-60, 40, 0), (-60, -40, 0)] + [(x, y, 0) for x, y in edge], [], [tuple(range(10))])
BLK = link(bpy.data.objects.new("blk", me), "charcoal", smooth=False)
BLK.visible_camera = False
BLK.visible_glossy = False
BLK.visible_diffuse = False
BLK.visible_transmission = False


def setlight(az=-40, el=45, col="#FFE2B0", e=4.2, edge=None, ez=0, sky=0.55, skyc="#BFD9F2"):
    a, b = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
    SUN.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    SUN.data.color = hexc(col)[:3]
    SUN.data.energy = e
    BG.inputs[0].default_value = hexc(skyc)
    BG.inputs[1].default_value = sky
    h = 16
    BLK.hide_render = edge is None
    if edge is not None:
        BLK.location = (edge + d.x / d.z * (h - ez), d.y / d.z * (h - ez), h)


CAMD = bpy.data.cameras.new("cam")
CAM = bpy.data.objects.new("cam", CAMD)
C.objects.link(CAM)
S.camera = CAM
CAMD.lens = 60
CAMD.sensor_width = 36
CAMD.clip_end = 200
CAMD.dof.use_dof = True


def cam(tx, ty, tz, h, yaw=0, pitch=6, focus=None, fstop=0.12, roll=0):
    """Look at (tx,ty,tz) from a distance where the frame shows h units of height."""
    d = h / 0.6
    y, p = math.radians(yaw), math.radians(pitch)
    v = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    CAM.location = Vector((tx, ty, tz)) + v * d
    CAM.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    CAMD.dof.focus_distance = d if focus is None else d + focus
    CAMD.dof.aperture_fstop = fstop


def vis(*names):
    for n, o in SETS.items():
        show(o, n in names)


IMG = {}


def screen(name):
    if SCR.image:
        old = SCR.image
        SCR.image = None
        bpy.data.images.remove(old)
    SCR.image = bpy.data.images.load(R + f"app/tex/{name}.jpg")


def boil(f):
    r = random.Random(f // 2)
    for m in BOIL:
        m.inputs["Location"].default_value = (r.uniform(-0.03, 0.03), r.uniform(-0.03, 0.03), r.uniform(-0.03, 0.03))


def rend(samples=40, scale=100):
    S.render.engine = "CYCLES"
    p = bpy.context.preferences
    try:
        cp = p.addons["cycles"].preferences
    except KeyError:
        import addon_utils

        addon_utils.enable("cycles")
        cp = p.addons["cycles"].preferences
    cp.compute_device_type = "METAL"
    cp.get_devices()
    for d in cp.devices:
        d.use = d.type == "METAL"
    c = S.cycles
    c.device = "GPU"
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.03
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_use_gpu = True
    c.max_bounces = 5
    c.diffuse_bounces = 2
    c.glossy_bounces = 2
    c.transmission_bounces = 1
    c.caustics_reflective = False
    c.caustics_refractive = False
    S.render.use_persistent_data = True
    S.render.resolution_x = 1080
    S.render.resolution_y = 1920
    S.render.resolution_percentage = scale
    S.render.image_settings.file_format = "PNG"
    S.render.image_settings.compression = 15
    vs = S.view_settings
    opts = [i.identifier for i in vs.bl_rna.properties["view_transform"].enum_items]
    try:
        vs.view_transform = "Khronos PBR Neutral"
    except TypeError as e:
        print("VT", e)
        vs.view_transform = "Standard"
