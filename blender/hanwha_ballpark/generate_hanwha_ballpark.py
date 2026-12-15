"""
KBO GM 2027 — 대전 한화생명 볼파크 절차 모델 생성 (Blender Python API)

실행:
  blender -b --python generate_hanwha_ballpark.py -- --out <출력 폴더> [--textures <잔디·흙 폴더>]
         [--crowd-models <관중 GLB 폴더>] [--no-render] [--lods 0,1,2]

결과:
  hanwha_ballpark.glb / hanwha_ballpark_lod1.glb / hanwha_ballpark_lod2.glb
  hanwha_ballpark.blend, camera_positions.json, renders/*.png, textures/*.png

좌표: Blender Z 위 · 홈플레이트 꼭짓점 = 원점 · 중견수 = +Y · 1루 = +X (1 단위 = 1m)
      → glTF(Y 위) 내보내기 시 중견수 = -Z, 1루 = +X : 게임 3D 중계 좌표와 같음.

공식 제원(담장 거리 99/115/122/112/95m, 몬스터월 8m, 4층, 20,007석)은 그대로 쓰고,
공개되지 않은 건축 세부 치수는 stadium_config.json 의 estimated=true 항목으로 분리했다.
"""
import bpy
import bmesh
import json
import math
import os
import sys
import random

import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))


# ─────────────────────────────── 설정 ───────────────────────────────
def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    a = {"out": os.path.join(HERE, "out"), "textures": None, "crowd_models": None, "render": True, "lods": [0, 1, 2]}
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == "--out":
            a["out"] = argv[i + 1]; i += 2
        elif k == "--textures":
            a["textures"] = argv[i + 1]; i += 2
        elif k == "--crowd-models":
            a["crowd_models"] = argv[i + 1]; i += 2
        elif k == "--no-render":
            a["render"] = False; i += 1
        elif k == "--lods":
            a["lods"] = [int(x) for x in argv[i + 1].split(",")]; i += 2
        else:
            i += 1
    return a


ARGS = parse_args()
with open(os.path.join(HERE, "stadium_config.json"), encoding="utf-8-sig") as f:
    CFG = json.load(f)


def V(x):
    """설정값: {"value": ..} 또는 값"""
    return x["value"] if isinstance(x, dict) and "value" in x else x


OFF = CFG["official"]
FLD = CFG["field"]
BOWL = CFG["bowl"]
FEAT = CFG["features"]
FENCE_PTS = [(-45.0, OFF["left_m"]), (-22.5, OFF["left_center_m"]), (0.0, OFF["center_m"]),
             (22.5, OFF["right_center_m"]), (45.0, OFF["right_m"])]
FOUL_W = V(FLD["foul_width_m"])
FENCE_H = V(FLD["fence_height_m"])
MONSTER = V(FLD["monster_wall_phi_deg"])
MONSTER_H = OFF["monster_wall_height_m"]


# ─────────────────────────────── 기하 ───────────────────────────────
def pos(phi, r, z=0.0):
    a = math.radians(phi)
    return Vector((math.sin(a) * r, math.cos(a) * r, z))


def phi_of(x, y):
    return math.degrees(math.atan2(x, y))


def fence_r(phi):
    """비대칭 오각형 담장: 5개 꼭짓점을 직선으로 잇는다 (방위각 phi 의 반직선과 변의 교점)"""
    phi = max(-45.0, min(45.0, phi))
    for (a0, r0), (a1, r1) in zip(FENCE_PTS, FENCE_PTS[1:]):
        if a0 <= phi <= a1:
            p0, p1 = pos(a0, r0), pos(a1, r1)
            d = pos(phi, 1.0)
            e = p1 - p0
            den = d.x * e.y - d.y * e.x
            if abs(den) < 1e-9:
                return r0
            t = (p0.x * e.y - p0.y * e.x) / den
            return t
    return OFF["center_m"]


def boundary(phi):
    """경기장 경계 — 페어 = 담장, 파울 = 파울라인과 평행한 벽 (게임 boundaryRadius 와 같은 규칙)"""
    a = abs(phi)
    if a <= 45:
        return fence_r(phi)
    s = math.sin(math.radians(a - 45))
    wall = FOUL_W / s if s > 1e-3 else 1e9
    edge = OFF["right_m"] if phi > 0 else OFF["left_m"]
    return min(edge, wall)


def path_points(phis, rfun):
    return [pos(p, rfun(p)) for p in phis]


def frange(a, b, step):
    n = max(1, int(round(abs(b - a) / step)))
    return [a + (b - a) * i / n for i in range(n + 1)]


def infield_path(step):
    """3루 쪽 폴(-45) → 홈 뒤(±180) → 1루 쪽 폴(+45) 경계 (관중석 앞선)"""
    phis = []
    t = 0.0
    while t <= 270.0001:
        p = -45.0 - t
        if p <= -180:
            p += 360
        phis.append(p)
        t += step
    return phis


def miter_normals(pts):
    """폴리라인 바깥쪽(원점 반대) 마이터 법선 (길이 = 1/cos(반각))"""
    n = len(pts)
    segn = []
    for i in range(n - 1):
        d = (pts[i + 1] - pts[i])
        d.z = 0
        if d.length < 1e-9:
            d = Vector((1, 0, 0))
        d.normalize()
        nn = Vector((d.y, -d.x, 0))
        mid = (pts[i] + pts[i + 1]) * 0.5
        if nn.dot(Vector((mid.x, mid.y, 0))) < 0:
            nn = -nn
        segn.append(nn)
    out = []
    for i in range(n):
        if i == 0:
            out.append(segn[0].copy())
        elif i == n - 1:
            out.append(segn[-1].copy())
        else:
            m = segn[i - 1] + segn[i]
            if m.length < 1e-6:
                m = segn[i].copy()
            m.normalize()
            c = max(0.5, m.dot(segn[i]))
            out.append(m / c)
    return out


def cumlen(pts):
    s = [0.0]
    for i in range(1, len(pts)):
        s.append(s[-1] + (pts[i] - pts[i - 1]).length)
    return s


def resample(pts, spacing):
    """호 길이 간격으로 다시 샘플 → [(점, 접선, 누적길이)]"""
    s = cumlen(pts)
    out = []
    total = s[-1]
    k = 0
    d = spacing * 0.5
    while d < total:
        while k < len(s) - 2 and s[k + 1] < d:
            k += 1
        seg = s[k + 1] - s[k]
        t = 0 if seg < 1e-9 else (d - s[k]) / seg
        p = pts[k].lerp(pts[k + 1], t)
        tg = (pts[k + 1] - pts[k])
        tg.z = 0
        tg.normalize()
        out.append((p, tg, d))
        d += spacing
    return out


# ─────────────────────────────── 메시 도우미 ───────────────────────────────
COL = {}


def collection(name):
    if name in COL:
        return COL[name]
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    COL[name] = c
    return c


def make_obj(name, verts, faces, mat=None, uvs=None, coll="Structure", mats=None, face_mats=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if uvs is not None:
        uvl = me.uv_layers.new(name="UVMap")
        # uvs: 정점별 (u, v) → 루프에 복사
        data = np.zeros(len(me.loops) * 2, dtype=np.float32)
        vi = np.zeros(len(me.loops), dtype=np.int32)
        me.loops.foreach_get("vertex_index", vi)
        uva = np.asarray(uvs, dtype=np.float32)
        data[0::2] = uva[vi, 0]
        data[1::2] = uva[vi, 1]
        uvl.data.foreach_set("uv", data)
    if mats:
        for m in mats:
            me.materials.append(m)
        if face_mats is not None:
            me.polygons.foreach_set("material_index", np.asarray(face_mats, dtype=np.int32))
    elif mat is not None:
        me.materials.append(mat)
    me.validate()
    me.update()
    ob = bpy.data.objects.new(name, me)
    collection(coll).objects.link(ob)
    return ob


class MeshBuf:
    """여러 조각을 한 메시로 (정적 구조물 병합)"""

    def __init__(self):
        self.v, self.f, self.uv = [], [], []

    def add(self, verts, faces, uvs=None):
        o = len(self.v)
        self.v.extend(verts)
        self.f.extend([tuple(i + o for i in fc) for fc in faces])
        self.uv.extend(uvs if uvs is not None else [(0.0, 0.0)] * len(verts))

    def box(self, center, size, rotz=0.0, uv_scale=1.0):
        cx, cy, cz = center
        sx, sy, sz = (size[0] / 2, size[1] / 2, size[2] / 2)
        R = Matrix.Rotation(rotz, 3, "Z")
        corners = []
        for z in (-sz, sz):
            for (x, y) in ((-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)):
                corners.append(R @ Vector((x, y, z)) + Vector((cx, cy, cz)))
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        # 면마다 정점 분리 (UV 정상화)
        for fc in faces:
            vs = [corners[i] for i in fc]
            e1 = (vs[1] - vs[0]).length
            e2 = (vs[3] - vs[0]).length
            uvs = [(0, 0), (e1 / uv_scale, 0), (e1 / uv_scale, e2 / uv_scale), (0, e2 / uv_scale)]
            self.add(vs, [(0, 1, 2, 3)], uvs)

    def build(self, name, mat, coll="Structure"):
        if not self.f:
            return None
        return make_obj(name, self.v, self.f, mat=mat, uvs=self.uv, coll=coll)


def sweep(name, pts, profile, mat, coll="Structure", u_tile=4.0, v_tile=4.0, closed_profile=False, row_uv=None):
    """경로(바닥 평면 폴리라인) × 단면[(바깥쪽 거리 d, 높이 h)] → 띠 메시. profile 은 list 또는 함수(i)->list"""
    normals = miter_normals(pts)
    s = cumlen(pts)
    prof0 = profile(0) if callable(profile) else profile
    m = len(prof0)
    verts, uvs, faces = [], [], []
    for i, p in enumerate(pts):
        prof = profile(i) if callable(profile) else profile
        acc = 0.0
        for j, (d, h) in enumerate(prof):
            if j > 0:
                pd, ph = prof[j - 1]
                acc += math.hypot(d - pd, h - ph)
            q = p + normals[i] * d
            verts.append(Vector((q.x, q.y, h)))
            vv = (row_uv(j) if row_uv else acc / v_tile)
            uvs.append((s[i] / u_tile, vv))
    jn = m if closed_profile else m - 1
    for i in range(len(pts) - 1):
        for j in range(jn):
            j2 = (j + 1) % m
            a, b = i * m + j, i * m + j2
            c, d = (i + 1) * m + j2, (i + 1) * m + j
            faces.append((a, d, c, b))
    return make_obj(name, verts, faces, mat=mat, uvs=uvs, coll=coll)


def subpath(phis, lo, hi):
    return [p for p in phis if lo <= abs(p) <= hi]


def split_runs(phis, keep):
    """keep(phi) 가 참인 연속 구간들"""
    runs, cur = [], []
    for p in phis:
        if keep(p):
            cur.append(p)
        elif cur:
            runs.append(cur); cur = []
    if cur:
        runs.append(cur)
    return [r for r in runs if len(r) >= 2]


# ─────────────────────────────── 텍스처 · 재질 ───────────────────────────────
TEX_DIR = None


def np_noise(size, scale, seed, octaves=4):
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size), dtype=np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        n = max(2, int(scale * (2 ** o)))
        g = rng.random((n + 1, n + 1)).astype(np.float32)
        g[-1, :] = g[0, :]; g[:, -1] = g[:, 0]
        xs = np.linspace(0, n, size, endpoint=False)
        x0 = np.floor(xs).astype(int); t = xs - x0
        t = t * t * (3 - 2 * t)
        a = g[x0][:, x0] * (1 - t)[None, :] + g[x0][:, x0 + 1] * t[None, :]
        b = g[x0 + 1][:, x0] * (1 - t)[None, :] + g[x0 + 1][:, x0 + 1] * t[None, :]
        out += amp * (a * (1 - t)[:, None] + b * t[:, None])
        tot += amp; amp *= 0.5
    return out / tot


def save_image(name, rgba):
    """rgba: (h, w, 4) float 0..1, 위쪽 행 먼저 → Blender 이미지(아래 행 먼저)로 저장"""
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(rgba[::-1]).astype(np.float32).ravel())
    path = os.path.join(TEX_DIR, name + ".png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


def load_image(path, name=None):
    img = bpy.data.images.load(path, check_existing=True)
    if name:
        img.name = name
    img.pack()
    return img


PHOTO_DIR = os.path.join(HERE, "textures")


def photo(name):
    """사용자 제공 사진 텍스처 (textures/<name>.jpg) — 없으면 None"""
    p = os.path.join(PHOTO_DIR, name + ".jpg")
    return load_image(p, "photo_" + name) if os.path.exists(p) else None


def image_rgba(img):
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1]  # 위쪽 행 먼저


def tinted(img, name, mul):
    """사진을 어둡게/색조 변경한 사본 (glTF 에 곱셈 노드가 없으므로 픽셀로 굽기)"""
    c = image_rgba(img).copy()
    c[..., :3] *= np.array(mul, dtype=np.float32)
    return save_image(name, np.clip(c, 0, 1))


AD_COLS, AD_ROWS = 2, 5
SEAT_ROWS = 5            # 좌석 사진 한 장의 열 수
SEAT_U = 5 * 0.55        # 좌석 사진 한 장의 폭 (5석 × 좌석 간격)


def ad_uv(slot):
    """광고 아틀라스 칸(0..9)의 (u0, v0, u1, v1)"""
    col, row = slot % AD_COLS, slot // AD_COLS
    return col / AD_COLS, 1 - (row + 1) / AD_ROWS, (col + 1) / AD_COLS, 1 - row / AD_ROWS


def tex_ads_photo():
    """구장 전용 광고판 10장 → 2048×1280 아틀라스 (2열 × 5행, 칸 1024×256)"""
    files = [os.path.join(PHOTO_DIR, "ads", f"ad_{i:02d}.jpg") for i in range(1, AD_COLS * AD_ROWS + 1)]
    if not all(os.path.exists(p) for p in files):
        return None
    atlas = np.zeros((256 * AD_ROWS, 1024 * AD_COLS, 4), dtype=np.float32)
    for i, p in enumerate(files):
        im = load_image(p, f"ad_{i + 1:02d}")
        px = image_rgba(im)
        col, row = i % AD_COLS, i // AD_COLS
        atlas[row * 256:(row + 1) * 256, col * 1024:(col + 1) * 1024] = px[:256, :1024]
        bpy.data.images.remove(im)
    img = save_image("ad_atlas", atlas)
    return img


def tex_concrete(name, base, var=0.08, size=512, seed=1):
    n = np_noise(size, 6, seed) - 0.5
    n2 = np_noise(size, 40, seed + 7) - 0.5
    c = np.zeros((size, size, 4), dtype=np.float32)
    for k in range(3):
        c[..., k] = np.clip(base[k] + n * var * 2 + n2 * var, 0, 1)
    c[..., 3] = 1
    return save_image(name, c)


def tex_solar(size=512):
    c = np.zeros((size, size, 4), dtype=np.float32)
    c[..., 0], c[..., 1], c[..., 2], c[..., 3] = 0.05, 0.08, 0.16, 1
    cells = 8
    yy, xx = np.mgrid[0:size, 0:size]
    grid = ((xx % (size // cells)) < 3) | ((yy % (size // cells)) < 3)
    frame = ((xx % (size // 2)) < 6) | ((yy % (size // 2)) < 6)
    c[grid] = [0.55, 0.6, 0.66, 1]
    c[frame] = [0.75, 0.77, 0.8, 1]
    n = np_noise(size, 4, 9) * 0.05
    c[..., 2] += n
    return save_image("solar_panel", np.clip(c, 0, 1))


def tex_net(size=256):
    c = np.zeros((size, size, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    cell = size // 8
    line = ((xx + yy) % cell < 2) | ((xx - yy) % cell < 2)
    c[line] = [0.12, 0.12, 0.12, 0.9]
    return save_image("net", c)


def tex_seat_row(size=512):
    """LOD1 좌석 열 텍스처: 한 타일 = 한 열(챌판 + 디딤판). 아래 = 챌판(앞), 위 = 좌석 등받이·디딤판"""
    c = np.zeros((size, size, 4), dtype=np.float32)
    c[..., :3] = 0.32; c[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size]
    seat_w = size // 8
    gap = (xx % seat_w) < seat_w * 0.12
    band = (yy > size * 0.35) & (yy < size * 0.85)
    seat = band & ~gap
    c[seat] = [0.07, 0.075, 0.09, 1]
    hi = (yy > size * 0.35) & (yy < size * 0.42) & ~gap
    c[hi] = [0.16, 0.17, 0.2, 1]
    return save_image("seat_row", c)


def tex_ads(size=1024, slots=8):
    """외야 광고판 아틀라스 (세로 slots 칸) — 게임에서 칸마다 동적 텍스처로 교체 가능"""
    palette = [(0.93, 0.42, 0.06), (0.05, 0.09, 0.2), (0.95, 0.95, 0.95), (0.0, 0.32, 0.65),
               (0.85, 0.1, 0.12), (0.1, 0.55, 0.3), (0.98, 0.78, 0.1), (0.2, 0.2, 0.22)]
    c = np.zeros((size, size, 4), dtype=np.float32)
    h = size // slots
    yy, xx = np.mgrid[0:h, 0:size]
    for s in range(slots):
        bg = np.array(palette[s]); fg = np.array(palette[(s + 3) % slots])
        blk = np.zeros((h, size, 4), dtype=np.float32)
        blk[..., :3] = bg; blk[..., 3] = 1
        # 단순 문양 (상표 없음): 사선 띠 + 가운데 막대
        stripe = ((xx + yy * 2) // 40) % 6 == 0
        blk[stripe, :3] = bg * 0.8 + fg * 0.2
        bar = (yy > h * 0.38) & (yy < h * 0.62) & (xx > size * 0.2) & (xx < size * 0.8)
        blk[bar, :3] = fg
        c[s * h:(s + 1) * h] = blk
    return save_image("ad_atlas", c)


def tex_led(size=512):
    c = np.zeros((size // 2, size, 4), dtype=np.float32)
    c[..., :3] = [0.02, 0.03, 0.06]; c[..., 3] = 1
    yy, xx = np.mgrid[0:size // 2, 0:size]
    band = (yy > size * 0.04) & (yy < size * 0.12)
    c[band, :3] = [0.93, 0.42, 0.06]
    for i in range(9):
        cell = (xx > size * (0.08 + i * 0.09)) & (xx < size * (0.15 + i * 0.09)) & (yy > size * 0.2) & (yy < size * 0.3)
        c[cell, :3] = [0.9, 0.9, 0.85]
    return save_image("led_main", c)


MAT = {}


def principled(name, color=(0.5, 0.5, 0.5), rough=0.8, metal=0.0, img=None, emis=None, emis_strength=0.0,
               alpha_img=False, normal_strength=0.0, emis_img=False):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if img is not None:
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_img:
            nt.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"])
            for attr, val in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
                try:
                    setattr(m, attr, val)
                except Exception:
                    pass
        if emis_img:
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emis_strength
    if emis is not None and not emis_img:
        bsdf.inputs["Emission Color"].default_value = (*emis, 1)
        bsdf.inputs["Emission Strength"].default_value = emis_strength
    MAT[name] = m
    return m


def glass(name, tint=(0.55, 0.68, 0.75), alpha=0.35):
    m = principled(name, tint, rough=0.05, metal=0.0)
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Alpha"].default_value = alpha
    for attr, val in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
        try:
            setattr(m, attr, val)
        except Exception:
            pass
    return m


def build_materials(lod):
    tx = ARGS["textures"] or os.path.join(HERE, "..", "..", "public", "live3d", "textures")
    g_light = load_image(os.path.join(tx, "grass_light.jpg"), "grass_light")
    g_dark = load_image(os.path.join(tx, "grass_dark.jpg"), "grass_dark")
    dirt = load_image(os.path.join(tx, "dirt.jpg"), "dirt")
    principled("Grass_Light", img=g_light, rough=0.95)
    principled("Grass_Dark", img=g_dark, rough=0.95)
    principled("Dirt", img=dirt, rough=1.0)
    principled("Chalk", (0.95, 0.95, 0.93), rough=0.7)
    p_conc = photo("concrete")
    principled("Concrete", img=p_conc or tex_concrete("concrete", (0.62, 0.62, 0.6), seed=3), rough=0.9)
    principled("Concrete_Dark", img=tinted(p_conc, "concrete_dark", (0.36, 0.37, 0.4)) if p_conc else
               tex_concrete("concrete_dark", (0.22, 0.23, 0.25), seed=5), rough=0.85)
    principled("Facade_Panel", img=tex_concrete("facade", (0.12, 0.13, 0.15), var=0.04, seed=11), rough=0.6, metal=0.3)
    principled("Metal", (0.62, 0.64, 0.67), rough=0.35, metal=0.9)
    principled("Metal_Dark", (0.08, 0.085, 0.095), rough=0.45, metal=0.7)
    principled("Seat_Black", (0.035, 0.037, 0.045), rough=0.55)
    principled("Seat_Gray", (0.13, 0.135, 0.15), rough=0.55)
    principled("Seat_Row", img=photo("seat_black") or tex_seat_row(), rough=0.6)
    principled("Padding", img=photo("fence_pad"), color=(0.04, 0.12, 0.08), rough=0.85)
    principled("Monster_Wall", img=photo("monster_wall"), color=(0.08, 0.09, 0.1), rough=0.7)
    principled("Padding_Navy", (0.03, 0.05, 0.11), rough=0.85)
    principled("Hanwha_Orange", (0.93, 0.35, 0.04), rough=0.5, emis=(0.93, 0.35, 0.04), emis_strength=0.3)
    principled("Foul_Pole", (0.95, 0.8, 0.08), rough=0.4, metal=0.2)
    principled("Solar", img=photo("solar_panel") or tex_solar(), rough=0.15, metal=0.4)
    principled("Net", img=tex_net(), rough=0.9, alpha_img=True)
    ads = tex_ads_photo()
    principled("AdBoards", img=ads or tex_ads(), rough=0.4, emis_img=True, emis_strength=0.6)
    MAT["AdBoards"]["photo_atlas"] = bool(ads)
    ad1 = photo("ads/ad_01")
    principled("Monster_LED", img=ad1 or ads, rough=0.3, emis_img=True, emis_strength=0.9)
    principled("LED_Main", img=tex_led(), rough=0.3, emis_img=True, emis_strength=1.6)
    principled("Light_Panel", (1.0, 0.98, 0.9), rough=0.2, emis=(1.0, 0.97, 0.88), emis_strength=6.0)
    principled("Pool_Water", img=photo("pool_water"), color=(0.05, 0.42, 0.62), rough=0.03, metal=0.1)
    principled("Wood_Table", (0.42, 0.28, 0.16), rough=0.6)
    logo_path = os.path.join(PHOTO_DIR, "hanwha_wordmark.png")
    if os.path.exists(logo_path):
        principled("Wordmark_Logo", img=load_image(logo_path, "hanwha_wordmark"), rough=0.4, alpha_img=True,
                   emis_img=True, emis_strength=0.5)
    principled("Interior", (0.06, 0.06, 0.07), rough=0.9)
    principled("Ground_Out", img=tex_concrete("plaza", (0.5, 0.5, 0.48), var=0.06, seed=21), rough=1.0)
    principled("Lawn_Seats", img=g_dark, rough=0.95)
    glass("Glass")
    glass("Media_Glass", tint=(0.2, 0.28, 0.35), alpha=0.55)


# ─────────────────────────────── 그라운드 (잔디·흙 독립 메시) ───────────────────────────────
def clip_poly(poly, a, b, c):
    """볼록 다각형을 반평면 a*x + b*y + c >= 0 으로 자르기 (Sutherland–Hodgman)"""
    out = []
    n = len(poly)
    for i in range(n):
        p, q = poly[i], poly[(i + 1) % n]
        fp, fq = a * p[0] + b * p[1] + c, a * q[0] + b * q[1] + c
        if fp >= 0:
            out.append(p)
        if (fp >= 0) != (fq >= 0):
            t = fp / (fp - fq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def clip_convex(poly, convex):
    """convex: 반시계 볼록 다각형"""
    n = len(convex)
    for i in range(n):
        p, q = convex[i], convex[(i + 1) % n]
        a, b = -(q[1] - p[1]), (q[0] - p[0])
        c = -(a * p[0] + b * p[1])
        poly = clip_poly(poly, a, b, c)
        if len(poly) < 3:
            return []
    return poly


def circle_poly(cx, cy, r, seg=48):
    return [(cx + math.cos(2 * math.pi * i / seg) * r, cy + math.sin(2 * math.pi * i / seg) * r) for i in range(seg)]


def boundary_poly():
    """경기장 경계 다각형 (반시계): 볼록"""
    pts = []
    for ph in frange(45.0, -45.0, 0.5):
        pts.append(pos(ph, fence_r(ph)))
    for ph in infield_path(0.5)[1:-1]:
        pts.append(pos(ph, boundary(ph)))
    poly = [(p.x, p.y) for p in pts]
    # 반시계 정렬
    area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
    return poly if area > 0 else poly[::-1]


class PolyBuf:
    def __init__(self):
        self.v, self.f, self.uv = [], [], []

    def add(self, poly, z, tile):
        if len(poly) < 3:
            return
        o = len(self.v)
        for (x, y) in poly:
            self.v.append((x, y, z))
            self.uv.append((x / tile, y / tile))
        # 볼록 → 부채꼴 삼각형
        for i in range(1, len(poly) - 1):
            self.f.append((o, o + i, o + i + 1))

    def build(self, name, mat):
        if self.f:
            make_obj(name, self.v, self.f, mat=mat, uvs=self.uv, coll="Field")


def build_field(lod):
    tile_g = FLD["grass_tile_m"]
    tile_d = FLD["dirt_tile_m"]
    stripe = FLD["stripe_width_m"]
    R = 28.96
    M = FLD["mound_distance_m"]
    B = FLD["base_distance_m"]
    half = B * math.sqrt(0.5)
    k = half - 0.91 * math.sqrt(2)
    bases = [pos(45, B), pos(0, B * math.sqrt(2)), pos(-45, B)]
    bpoly = boundary_poly()
    light, dark, dirt = PolyBuf(), PolyBuf(), PolyBuf()
    BIG = 400.0

    def stripes(region, rot_deg, z):
        """region(볼록) 을 rot_deg 방향 띠로 나눠 밝은/진한 잔디"""
        a = math.radians(rot_deg)
        ca, sa = math.cos(a), math.sin(a)
        for kk in range(int(-BIG / stripe), int(BIG / stripe)):
            u0, u1 = kk * stripe, (kk + 1) * stripe
            # 띠: u0 <= x*ca + y*sa <= u1
            band = clip_poly(region, ca, sa, -u0)
            band = clip_poly(band, -ca, -sa, u1)
            if len(band) >= 3:
                (light if kk % 2 == 0 else dark).add(band, z, tile_g)

    # 페어 (중견수 방향 띠) · 파울 좌/우 (파울라인과 나란한 띠)
    fair = clip_poly(clip_poly(bpoly, 1, 1, 0), -1, 1, 0)
    stripes(fair, 0, 0.0)
    left = clip_poly(clip_poly(bpoly, -1, -1, 0), -1, 0, 0)
    stripes(left, 45, 0.0)
    right = clip_poly(clip_poly(bpoly, 1, -1, 0), 1, 0, 0)
    stripes(right, 135, 0.0)

    # 경고 트랙 (담장 앞 4.6m, 페어)
    track = FLD["warning_track_m"]
    phs = frange(-45.0, 45.0, 1.0)
    for i in range(len(phs) - 1):
        a0, a1 = phs[i], phs[i + 1]
        quad = [pos(a0, fence_r(a0) - track), pos(a1, fence_r(a1) - track), pos(a1, fence_r(a1)), pos(a0, fence_r(a0))]
        dirt.add([(p.x, p.y) for p in quad], 0.003, tile_d)

    # 내야 흙 호: 마운드 중심 반경 R 원 ∩ 페어
    arc = clip_poly(clip_poly(circle_poly(0, M, R, 96), 1, 1, 0), -1, 1, 0)
    dirt.add(arc, 0.003, tile_d)
    # 주로 (파울라인 따라 폭 1.84m)
    for sgn in (1, -1):
        d = Vector((sgn * math.sqrt(0.5), math.sqrt(0.5), 0))
        n = Vector((d.y, -d.x, 0))
        L = 31.0
        q = [(-n * 0.92), (n * 0.92), (d * L + n * 0.92), (d * L - n * 0.92)]
        dirt.add([(v.x, v.y) for v in q], 0.004, tile_d)
    # 내야 잔디 (베이스 라인 0.91m 안쪽 마름모) — 줄무늬
    diamond = [(0, half - k), (k, half), (0, half + k), (-k, half)]
    stripes_d = diamond[:]
    a = 0.0
    for kk in range(int(-BIG / stripe), int(BIG / stripe)):
        u0, u1 = kk * stripe, (kk + 1) * stripe
        band = clip_poly(clip_poly(stripes_d, 1, 0, -u0), -1, 0, u1)
        if len(band) >= 3:
            (light if kk % 2 == 0 else dark).add(band, 0.005, tile_g)
    # 베이스 주변 흙 원 · 홈 원 · 마운드 원
    for bp in bases:
        dirt.add(circle_poly(bp.x, bp.y, 4.0, 40), 0.006, tile_d)
    dirt.add(circle_poly(0, 0.3, 3.96, 48), 0.006, tile_d)
    dirt.add(circle_poly(0, M, 2.74, 40), 0.006, tile_d)
    light.build("Field_Grass_Light", MAT["Grass_Light"])
    dark.build("Field_Grass_Dark", MAT["Grass_Dark"])
    dirt.build("Field_Dirt", MAT["Dirt"])

    # 마운드 (높이 0.25m 원뿔대)
    seg = 32
    mv, mf, muv = [], [], []
    for ring, (rr, zz) in enumerate(((2.74, 0.006), (1.6, FLD["mound_height_m"]))):
        for s in range(seg):
            a = 2 * math.pi * s / seg
            mv.append((math.cos(a) * rr, M + math.sin(a) * rr, zz))
            muv.append((math.cos(a) * rr / tile_d, math.sin(a) * rr / tile_d))
    mv.append((0, M, FLD["mound_height_m"])); muv.append((0, 0))
    for s in range(seg):
        s2 = (s + 1) % seg
        mf.append((s, s2, seg + s2, seg + s))
        mf.append((seg + s, seg + s2, 2 * seg))
    make_obj("Field_Mound", mv, mf, mat=MAT["Dirt"], uvs=muv, coll="Field")

    # 라인·베이스·홈플레이트·투수판
    lines = MeshBuf()
    for s in (45, -45):
        L = fence_r(s)
        p = pos(s, L / 2, 0.012)
        lines.box((p.x, p.y, 0.012), (0.1, L, 0.02), rotz=-math.radians(s))
    for bp in bases:
        lines.box((bp.x, bp.y, 0.05), (0.38, 0.38, 0.1), rotz=math.radians(45))
    lines.box((0, 18.44, FLD["mound_height_m"] + 0.02), (0.61, 0.15, 0.04))
    hp = [(0, 0, 0.02), (0.216, 0.216, 0.02), (0.216, 0.432, 0.02), (-0.216, 0.432, 0.02), (-0.216, 0.216, 0.02)]
    lines.add([Vector(v) for v in hp], [(0, 1, 2, 3, 4)])
    for sx in (-1, 1):
        cx = sx * (0.216 + 0.15 + 0.61)
        for (bx, by, w, h) in ((cx - 0.61, 0.216, 0.05, 1.83), (cx + 0.61, 0.216, 0.05, 1.83),
                               (cx, 0.216 - 0.915, 1.22, 0.05), (cx, 0.216 + 0.915, 1.22, 0.05)):
            lines.box((bx, by, 0.012), (w, h, 0.02))
    lines.build("Field_Lines", MAT["Chalk"], coll="Field")


# ─────────────────────────────── 내야 관중석 (4층) ───────────────────────────────
class Bowl:
    """내야 관중석 단면 계산 결과 — 좌석·계단·관중 배치에 재사용"""

    def __init__(self):
        self.rows = []  # (deck, d_front, height, depth)


def lower_profile():
    h0 = V(BOWL["lower_start_height_m"])
    rows, depth, rise = V(BOWL["lower_rows"]), V(BOWL["lower_row_depth_m"]), V(BOWL["lower_row_rise_m"])
    prof = [(0.0, 0.0), (0.0, h0), (0.7, h0)]
    rowlist = []
    d, h = 0.7, h0
    for k in range(rows):
        prof.append((d, h + rise))
        h += rise
        rowlist.append(("L", d, h, depth))
        prof.append((d + depth, h))
        d += depth
    return prof, rowlist, d, h


def build_bowl(lod):
    step = {0: 0.75, 1: 1.5, 2: 3.0}[lod]
    phis = infield_path(step)
    pts = path_points(phis, boundary)
    lp, lrows, d_low, h_low = lower_profile()
    conc_d = V(BOWL["concourse_depth_m"])
    club_h = V(BOWL["club_level_height_m"])
    club_dep = V(BOWL["club_level_depth_m"])
    u_rows, u_dep, u_rise = V(BOWL["upper_rows"]), V(BOWL["upper_row_depth_m"]), V(BOWL["upper_row_rise_m"])
    roof_lo, roof_hi = V(BOWL["roof_phi_abs_deg"])
    sky_lo, sky_hi = V(FEAT["skybox_phi_abs_deg"])
    bowl = Bowl()
    bowl.path = pts
    bowl.phis = phis
    bowl.rows = list(lrows)

    # 1) 하단 관중석 (1~2층) — 앞 벽(패딩) · 좌석 단 · 콘코스
    tier_prof = lp + [(d_low + conc_d, h_low)]
    sweep("Tier_Lower", pts, tier_prof, MAT["Seat_Row"] if lod >= 1 else MAT["Concrete_Dark"],
          u_tile=SEAT_U if lod >= 1 else 4.0,
          v_tile=(V(BOWL["lower_row_depth_m"]) + V(BOWL["lower_row_rise_m"])) * (SEAT_ROWS if lod >= 1 else 1))
    # 앞 벽 패딩 (경기장 쪽 면)
    sweep("Wall_Infield", pts, [(-0.06, 0.0), (-0.06, lp[1][1])], MAT["Padding_Navy"], u_tile=6, v_tile=lp[1][1])

    d_club = d_low + conc_d
    h_club = h_low
    # 2) 3층 클럽·스카이박스 / 4층 상단 관중석: |phi| 구간별
    up_d0 = d_club - 2.0  # 상단석 앞쪽이 콘코스 위로 2m 돌출
    up_h0 = h_club + club_h + 0.9
    up_prof = [(up_d0 - 0.3, up_h0 - 1.2), (up_d0 - 0.3, up_h0), (up_d0 + 0.5, up_h0)]
    d, h = up_d0 + 0.5, up_h0
    urows = []
    for k in range(u_rows):
        up_prof.append((d, h + u_rise)); h += u_rise
        urows.append(("U", d, h, u_dep))
        up_prof.append((d + u_dep, h)); d += u_dep
    d_up_back, h_up_top = d, h
    up_prof += [(d_up_back, h_up_top + 3.0), (d_up_back + 0.6, h_up_top + 3.0), (d_up_back + 0.6, 0.0)]

    has_upper = lambda p: abs(p) >= 62.0
    for ri, run in enumerate(split_runs(phis, has_upper)):
        rp = path_points(run, boundary)
        sweep(f"Tier_Upper_{ri}", rp, up_prof[:-3], MAT["Seat_Row"] if lod >= 1 else MAT["Concrete_Dark"],
              u_tile=SEAT_U if lod >= 1 else 4.0, v_tile=(u_dep + u_rise) * (SEAT_ROWS if lod >= 1 else 1))
        # 4층 외벽 (짙은 패널)
        sweep(f"Facade_Upper_{ri}", rp, up_prof[-4:], MAT["Facade_Panel"], v_tile=6.0)
        # 상단석 아래 (클럽층 바닥·천장 슬래브)
        sweep(f"Club_Slab_{ri}", rp, [(d_club, h_club), (d_club + club_dep, h_club), (d_club + club_dep, up_h0 - 1.2),
                                       (up_d0 - 0.3, up_h0 - 1.2)], MAT["Concrete_Dark"])
        # 상단석 앞 유리 난간
        if lod <= 1:
            sweep(f"Rail_Upper_{ri}", rp, [(up_d0 - 0.32, up_h0), (up_d0 - 0.32, up_h0 + 1.05)], MAT["Glass"], u_tile=3, v_tile=1.05)
        bowl.rows += urows
    bowl.upper = (up_d0, d_up_back, h_up_top)
    bowl.has_upper = has_upper

    # 스카이박스 (3층 유리 박스) — 홈 뒤 내야
    for ri, run in enumerate(split_runs(phis, lambda p: sky_lo <= abs(p) <= sky_hi)):
        rp = path_points(run, boundary)
        sweep(f"Skybox_Glass_{ri}", rp, [(d_club + 0.4, h_club + 0.2), (d_club + 0.4, h_club + club_h - 0.3)], MAT["Glass"],
              u_tile=4.0, v_tile=club_h)
        sweep(f"Skybox_Interior_{ri}", rp, [(d_club + club_dep - 0.2, h_club), (d_club + club_dep - 0.2, h_club + club_h)], MAT["Interior"])
        if lod <= 1:
            mull = MeshBuf()
            for p, tg, s in resample(rp, 4.0):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                q = p + n * (d_club + 0.45)
                mull.box((q.x, q.y, h_club + club_h / 2), (0.12, 0.12, club_h), rotz=math.atan2(tg.y, tg.x))
            mull.build(f"Skybox_Mullions_{ri}", MAT["Metal_Dark"])
    # 상단석 없는 구간(폴 쪽 끝): 콘코스 뒤 벽
    for ri, run in enumerate(split_runs(phis, lambda p: not has_upper(p))):
        rp = path_points(run, boundary)
        sweep(f"Back_Low_{ri}", rp, [(d_club, h_club), (d_club, h_club + 2.2), (d_club + 0.5, h_club + 2.2), (d_club + 0.5, 0.0)],
              MAT["Facade_Panel"], v_tile=6.0)

    # 3) 지붕 (태양광 패널) + 트러스 + 조명 바
    roof_h = V(BOWL["roof_height_m"])
    span = V(BOWL["roof_span_m"])
    for ri, run in enumerate(split_runs(phis, lambda p: roof_lo <= abs(p) <= roof_hi)):
        rp = path_points(run, boundary)
        back = d_up_back + 0.6
        front = back - span
        sweep(f"Roof_Slab_{ri}", rp, [(front, roof_h - 0.4), (back, roof_h + 1.4), (back, roof_h + 0.9), (front, roof_h - 0.8)],
              MAT["Metal_Dark"], closed_profile=True)
        sweep(f"Roof_Solar_{ri}", rp, [(front + 0.6, roof_h - 0.38 + 0.05), (back - 0.6, roof_h + 1.4 - 0.12)], MAT["Solar"],
              u_tile=4.0, v_tile=4.0)
        sweep(f"Roof_Lights_{ri}", rp, [(front + 0.2, roof_h - 0.85), (front + 1.2, roof_h - 0.75)], MAT["Light_Panel"])
        if lod <= 1:
            tr = MeshBuf()
            for p, tg, s in resample(rp, 12.0):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                rot = math.atan2(tg.y, tg.x)
                col = p + n * (back + 0.2)
                tr.box((col.x, col.y, (roof_h + 1.0) / 2), (0.7, 0.7, roof_h + 1.0), rotz=rot)
                # 외팔보 사선
                for t in (0.25, 0.5, 0.75):
                    q = p + n * (back - span * t)
                    zz = roof_h - 0.4 + 1.8 * (1 - t)
                    tr.box((q.x, q.y, zz + 0.6), (0.25, 0.25, 1.2), rotz=rot)
                mid = p + n * (back - span / 2)
                tr.box((mid.x, mid.y, roof_h + 1.6), (0.3, span, 0.3), rotz=rot - math.pi / 2)
            tr.build(f"Roof_Truss_{ri}", MAT["Metal"])

    # 4) 외벽 (4층 높이 입면): 상단석 뒤 벽은 up_prof 끝에서 지면까지 이미 포함
    # 5) 계단·통로 (통로 칸) · 난간
    if lod <= 1:
        stairs = MeshBuf()
        rails = MeshBuf()
        aisle_every = V(BOWL["aisle_every_m"])
        aw = BOWL["aisle_width_m"]
        for p, tg, s in resample(pts, aisle_every):
            n = Vector((tg.y, -tg.x, 0))
            if n.dot(Vector((p.x, p.y, 0))) < 0:
                n = -n
            rot = math.atan2(tg.y, tg.x)
            ph = phi_of(p.x, p.y)
            rows = [r for r in bowl.rows if r[0] == "L" or has_upper(ph)]
            for deck, d, hh, dep in rows:
                rise = V(BOWL["lower_row_rise_m"]) if deck == "L" else u_rise
                q = p + n * (d + dep * 0.5)
                stairs.box((q.x, q.y, hh - rise * 0.25), (aw, dep * 0.5, rise * 0.5), rotz=rot)
                # 통로 난간 (양쪽 기둥)
                if lod == 0 and int(round(d * 10)) % 3 == 0:
                    for side in (-1, 1):
                        r = q + tg * (side * aw * 0.5)
                        rails.box((r.x, r.y, hh + 0.45), (0.04, 0.04, 0.9), rotz=rot)
        stairs.build("Aisles", MAT["Concrete"])
        # 하단 앞 난간 (벽 위)
        sweep("Rail_Lower_Front", pts, [(0.25, lp[1][1] + 0.95), (0.32, lp[1][1] + 0.95), (0.32, lp[1][1] + 1.0), (0.25, lp[1][1] + 1.0)],
              MAT["Metal"], closed_profile=True)
        sweep("Rail_Concourse", pts, [(d_low + 0.05, h_low + 1.0), (d_low + 0.1, h_low + 1.0), (d_low + 0.1, h_low + 1.05), (d_low + 0.05, h_low + 1.05)],
              MAT["Metal"], closed_profile=True)
        rails.build("Rail_Posts", MAT["Metal"])
    bowl.d_low, bowl.h_low, bowl.d_club, bowl.h_club = d_low, h_low, d_club, h_club
    return bowl


# ─────────────────────────────── 좌석 (GPU 인스턴싱) · 테이블석 · 관중 ───────────────────────────────
def chair_mesh(name, mat):
    b = MeshBuf()
    b.box((0, 0.0, 0.42), (0.44, 0.38, 0.06))
    b.box((0, -0.2, 0.68), (0.44, 0.05, 0.46))
    b.box((0, -0.05, 0.2), (0.06, 0.25, 0.4))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in b.v], [], b.f)
    me.materials.append(mat)
    me.update()
    return me


def seat_positions(bowl):
    """좌석 위치·방향 (통로·테이블석 제외)"""
    out = []
    aisle_every = V(BOWL["aisle_every_m"])
    aw = BOWL["aisle_width_m"]
    pitch = BOWL["seat_pitch_m"]
    table_phi = V(FEAT["premium_table_phi_abs_deg"])
    table_rows = V(FEAT["premium_table_rows"])
    normals = miter_normals(bowl.path)
    for ri, (deck, d, hh, dep) in enumerate(bowl.rows):
        off = [bowl.path[i] + normals[i] * (d + dep * 0.55) for i in range(len(bowl.path))]
        lrow = ri if deck == "L" else -1
        for p, tg, s in resample(off, pitch):
            ph = phi_of(p.x, p.y)
            if deck == "U" and not bowl.has_upper(ph):
                continue
            if (s % aisle_every) < aw:
                continue
            if 0 <= lrow < table_rows and abs(ph) >= table_phi:
                continue
            face = Vector((-tg.y, tg.x, 0))  # 경로 진행 방향 기준 왼쪽 = 경기장 쪽
            if face.dot(Vector((-p.x, -p.y, 0))) < 0:
                face = -face
            yaw = math.atan2(-face.x, face.y)
            out.append((p.x, p.y, hh, yaw, deck))
    return out


def build_seats(bowl, lod, extra=()):
    seats = seat_positions(bowl) + list(extra)
    if lod > 0:
        return seats
    m_black = chair_mesh("Chair_Black", MAT["Seat_Black"])
    m_gray = chair_mesh("Chair_Gray", MAT["Seat_Gray"])
    coll = collection("Seats")
    roots = {}
    for key in ("Black", "Gray"):
        e = bpy.data.objects.new(f"Seats_{key}", None)
        coll.objects.link(e)
        roots[key] = e
    for i, (x, y, z, yaw, deck) in enumerate(seats):
        # 구역(14m)마다 검정/짙은 회색 교대 — 사진의 검정·짙은 회색 좌석 배치
        sect = int((math.degrees(math.atan2(x, y)) + 180) // 9)
        key = "Black" if (sect + (1 if deck == "U" else 0)) % 3 else "Gray"
        ob = bpy.data.objects.new(f"Seat_{i}", m_black if key == "Black" else m_gray)
        ob.location = (x, y, z)
        ob.rotation_euler = (0, 0, yaw)
        ob.parent = roots[key]
        coll.objects.link(ob)
    return seats


def build_tables(bowl, lod):
    """프리미엄 테이블석: 홈 뒤 하단 앞 열"""
    table_phi = V(FEAT["premium_table_phi_abs_deg"])
    rows = V(FEAT["premium_table_rows"])
    b, chairs = MeshBuf(), MeshBuf()
    normals = miter_normals(bowl.path)
    for ri, (deck, d, hh, dep) in enumerate(bowl.rows[:rows]):
        off = [bowl.path[i] + normals[i] * (d + dep * 0.45) for i in range(len(bowl.path))]
        for p, tg, s in resample(off, 1.6):
            if abs(phi_of(p.x, p.y)) < table_phi:
                continue
            rot = math.atan2(tg.y, tg.x)
            b.box((p.x, p.y, hh + 0.72), (1.2, 0.45, 0.05), rotz=rot)
            if lod == 0:
                b.box((p.x, p.y, hh + 0.36), (0.08, 0.08, 0.72), rotz=rot)
                for side in (-0.35, 0.35):
                    q = p + tg * side
                    chairs.box((q.x, q.y, hh + 0.45), (0.42, 0.42, 0.06), rotz=rot)
    b.build("Premium_Tables", MAT["Wood_Table"])
    chairs.build("Premium_Chairs", MAT["Seat_Black"])


def build_crowd_billboards(bowl, seats, lod, crowd_imgs):
    """관중 빌보드: 구역(섹션)별 메시 — 열마다 경기장 쪽을 향한 관중 이미지 띠. 게임에서 관중 수에 따라 구역 표시"""
    if not crowd_imgs or lod == 2:
        return []
    mats = [principled(f"Crowd_{i + 1:02d}", img=im, rough=0.9, alpha_img=True) for i, im in enumerate(crowd_imgs)]
    sections = {}
    for (x, y, z, yaw, deck) in seats:
        sect = int((math.degrees(math.atan2(x, y)) + 180) // 9)
        sections.setdefault((deck, sect), []).append((x, y, z, yaw))
    made = []
    for (deck, sect), lst in sorted(sections.items()):
        buf = MeshBuf()
        # 4좌석(2m)마다 한 장 (관중 이미지 1장 = 4명, 2열 모델이면 2열 7~8명)
        lst.sort(key=lambda t: (round(t[2], 1), math.atan2(t[0], t[1])))
        levels = sorted({round(t[2], 1) for t in lst})
        if CROWD_TWO_ROWS:
            keep = set(levels[0::2])
            lst = [t for t in lst if round(t[2], 1) in keep]
        for k in range(0, len(lst), 4):
            x, y, z, yaw = lst[k]
            f = Vector((-math.sin(yaw), math.cos(yaw), 0))  # 좌석 앞 방향
            r = Vector((f.y, -f.x, 0))
            c = Vector((x, y, z)) - f * 0.05
            w, h = (2.0, 1.83) if CROWD_TWO_ROWS else (2.0, 1.25)
            vs = [c - r * (w / 2), c + r * (w / 2), c + r * (w / 2) + Vector((0, 0, h)), c - r * (w / 2) + Vector((0, 0, h))]
            buf.add(vs, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
        ob = buf.build(f"Crowd_{deck}_{sect:02d}", mats[sect % len(mats)], coll="CrowdBillboards")
        if ob:
            ob["seat_count"] = len(lst)
            made.append({"mesh": ob.name, "seats": len(lst), "deck": deck})
    return made


# ─────────────────────────────── 외야 ───────────────────────────────
def build_outfield(lod, bowl):
    step = {0: 0.5, 1: 1.0, 2: 2.5}[lod]
    phis = frange(-45.0, 45.0, step)
    pts = path_points(phis, fence_r)

    def wall_h(i):
        p = phis[i]
        return MONSTER_H if MONSTER[0] <= p <= MONSTER[1] else FENCE_H

    # 담장 (앞 = 패딩, 몬스터월은 하단 패딩 + 미디어 글라스 + LED 띠)
    sweep("Fence", pts, lambda i: [(0.0, 0.0), (0.0, wall_h(i)), (0.45, wall_h(i)), (0.45, 0.0)], MAT["Padding"],
          u_tile=3.0, v_tile=3.0, closed_profile=False)
    mon = [p for p in phis if MONSTER[0] <= p <= MONSTER[1]]
    mp = path_points(mon, fence_r)
    sweep("Monster_Wall_Face", mp, [(-0.04, 0.0), (-0.04, MONSTER_H)], MAT["Monster_Wall"], u_tile=6.0, v_tile=MONSTER_H)
    sweep("Monster_Wall_Glass", mp, [(-0.09, 3.2), (-0.09, 5.6)], MAT["Media_Glass"], u_tile=3.0, v_tile=2.4)
    sweep("Monster_Wall_LED", mp, [(-0.12, 5.8), (-0.12, 7.7)], MAT["Monster_LED"], u_tile=7.6, v_tile=1.9)
    # 담장 윗선 (노란 홈런 라인)
    sweep("Fence_Cap", pts, lambda i: [(-0.02, wall_h(i) - 0.12), (-0.02, wall_h(i)), (0.47, wall_h(i))], MAT["Foul_Pole"])

    # 외야 광고판 (구역별 동적 텍스처) — 일반 담장 구간
    slots = AD_COLS * AD_ROWS if MAT["AdBoards"].get("photo_atlas") else 8
    ad_i = 0
    for run in split_runs(phis, lambda p: not (MONSTER[0] <= p <= MONSTER[1]) and not (V(FEAT["batters_eye_phi_deg"])[0] <= p <= V(FEAT["batters_eye_phi_deg"])[1])):
        rp = path_points(run, fence_r)
        segs = resample(rp, 10.6)
        for p, tg, s in segs:
            n = Vector((tg.y, -tg.x, 0))
            if n.dot(Vector((p.x, p.y, 0))) < 0:
                n = -n
            c = p - n * 0.03
            w = 10.4
            a = c - tg * (w / 2)
            b = c + tg * (w / 2)
            z0, z1 = 0.35, FENCE_H - 0.05   # 2.6m × 10.4m = 4:1
            slot = ad_i % slots
            if slots == AD_COLS * AD_ROWS:
                u0, v0, u1, v1 = ad_uv(slot)
            else:
                u0, v0, u1, v1 = 0, 1 - (slot + 1) / slots, 1, 1 - slot / slots
            buf = MeshBuf()
            buf.add([Vector((a.x, a.y, z0)), Vector((b.x, b.y, z0)), Vector((b.x, b.y, z1)), Vector((a.x, a.y, z1))],
                    [(0, 3, 2, 1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            buf.build(f"AdBoard_{ad_i:02d}", MAT["AdBoards"])
            ad_i += 1

    # 폴대
    poles = MeshBuf()
    for s in (45, -45):
        p = pos(s, fence_r(s) + 0.6)
        poles.box((p.x, p.y, 13), (0.35, 0.35, 26))
        q = pos(s + (-0.6 if s > 0 else 0.6), fence_r(s) + 0.6)
        poles.box((q.x, q.y, 15), (0.05, 0.05, 20))
    poles.build("Foul_Poles", MAT["Foul_Pole"])

    # 백스크린(중견수 배경)
    be = V(FEAT["batters_eye_phi_deg"])
    bp = path_points(frange(be[0], be[1], step), lambda p: fence_r(p))
    sweep("Batters_Eye", bp, [(0.5, 0.0), (0.5, 11.0), (4.0, 11.0), (4.0, 0.0)], MAT["Padding"])

    # 좌측 외야 잔디 관람석 (계단식 잔디)
    lw = V(FEAT["lawn_seats_phi_deg"])
    lpth = path_points(frange(lw[0], lw[1], step), fence_r)
    lawn = [(0.45, FENCE_H), (2.0, FENCE_H)]
    d, h = 2.0, FENCE_H
    for k in range(9):
        lawn += [(d + 2.6, h + 0.85)]
        d += 2.6; h += 0.85
        lawn += [(d + 0.6, h)]
        d += 0.6
    lawn += [(d, h + 1.2), (d + 0.5, h + 1.2), (d + 0.5, 0.0)]
    sweep("Lawn_Seats", lpth, lawn, MAT["Lawn_Seats"], u_tile=2.4, v_tile=2.4)
    lawn_back = d + 0.5

    # 좌측 대형 LED 전광판
    led = FEAT["led_board"]
    c = pos(led["phi_deg"], fence_r(led["phi_deg"]) + lawn_back + 4.0)
    rot = -math.radians(led["phi_deg"])
    t = Vector((math.cos(rot), math.sin(rot), 0)) * (-1)
    tangent = Vector((math.cos(-math.radians(led["phi_deg"])), -math.sin(-math.radians(led["phi_deg"])), 0))
    face = -pos(led["phi_deg"], 1.0)
    right = Vector((face.y, -face.x, 0))
    w, hh, z0 = led["width_m"], led["height_m"], led["bottom_m"]
    a = c - right * (w / 2)
    b = c + right * (w / 2)
    scr = MeshBuf()
    scr.add([Vector((a.x, a.y, z0)), Vector((b.x, b.y, z0)), Vector((b.x, b.y, z0 + hh)), Vector((a.x, a.y, z0 + hh))],
            [(0, 1, 2, 3)], [(1, 0), (0, 0), (0, 1), (1, 1)])
    ob = scr.build("LED_Main", MAT["LED_Main"])
    frame = MeshBuf()
    back = c - face * 1.6
    frame.box((back.x, back.y, z0 + hh / 2), (w + 1.6, 3.0, hh + 1.6), rotz=math.atan2(right.y, right.x))
    for sgn in (-0.35, 0.35):
        q = back + right * (w * sgn)
        frame.box((q.x, q.y, z0 / 2), (2.0, 2.0, z0), rotz=math.atan2(right.y, right.x))
    frame.build("LED_Main_Frame", MAT["Metal_Dark"])

    # 우측 복층 불펜 (몬스터월 뒤) + 위 외야석
    bp_phi = V(FEAT["bullpen_phi_deg"])
    bpp = path_points(frange(bp_phi[0], bp_phi[1], step), fence_r)
    lv = V(FEAT["bullpen_level_height_m"])
    sweep("Bullpen_Floor_1", bpp, [(0.45, 0.02), (13.0, 0.02)], MAT["Dirt"], u_tile=3.0, v_tile=3.0)
    sweep("Bullpen_Floor_2", bpp, [(0.45, lv), (13.0, lv), (13.0, lv - 0.4), (0.45, lv - 0.4)], MAT["Concrete"], closed_profile=True)
    sweep("Bullpen_Turf_2", bpp, [(0.6, lv + 0.02), (12.8, lv + 0.02)], MAT["Dirt"], u_tile=3.0, v_tile=3.0)
    sweep("Bullpen_Back", bpp, [(13.0, 0.0), (13.0, MONSTER_H + 0.5)], MAT["Concrete_Dark"])
    mounds = MeshBuf()
    for p, tg, s in resample(bpp, 6.0):
        n = Vector((tg.y, -tg.x, 0))
        if n.dot(Vector((p.x, p.y, 0))) < 0:
            n = -n
        for z in (0.0, lv):
            q = p + n * 9.0
            mounds.box((q.x, q.y, z + 0.12), (2.4, 2.4, 0.25))
    mounds.build("Bullpen_Mounds", MAT["Dirt"])
    # 불펜 위 외야석 (우중간)
    rp = path_points(frange(V(FEAT["batters_eye_phi_deg"])[1] + 1, 45.0, step), fence_r)
    ofs = [(0.45, MONSTER_H + 0.3), (1.2, MONSTER_H + 0.3)]
    d, h = 1.2, MONSTER_H + 0.3
    orows = []
    for k in range(12):
        ofs.append((d, h + 0.45)); h += 0.45
        orows.append(("O", d, h, 0.85))
        ofs.append((d + 0.85, h)); d += 0.85
    ofs += [(d, h + 2.5), (d + 0.5, h + 2.5), (d + 0.5, 0.0)]
    # 불펜 구간은 몬스터월 위로, 그 외 구간은 담장 높이부터
    sweep("Tier_Outfield_R", rp, lambda i: [(dd, hh if MONSTER[0] <= phi_of(rp[i].x, rp[i].y) or hh > 1 else hh) for dd, hh in ofs],
          MAT["Seat_Row"] if lod >= 1 else MAT["Concrete_Dark"], u_tile=SEAT_U if lod >= 1 else 4.0,
          v_tile=1.3 * (SEAT_ROWS if lod >= 1 else 1))
    # 중견수 뒤 구조물 + 워드마크 타워
    cf = pos(0, fence_r(0) + 10.0)
    tower = MeshBuf()
    tower.box((cf.x, cf.y, 11), (16, 6, 22))
    tower.build("CF_Tower", MAT["Facade_Panel"])
    return {"outfield_rows": orows, "outfield_path": rp, "lawn_back": lawn_back}


def outfield_seat_positions(of):
    out = []
    pts = of["outfield_path"]
    normals = miter_normals(pts)
    for deck, d, hh, dep in of["outfield_rows"]:
        off = [pts[i] + normals[i] * (d + dep * 0.55) for i in range(len(pts))]
        for p, tg, s in resample(off, BOWL["seat_pitch_m"]):
            if (s % V(BOWL["aisle_every_m"])) < BOWL["aisle_width_m"]:
                continue
            face = -Vector((p.x, p.y, 0)).normalized()
            out.append((p.x, p.y, hh, math.atan2(-face.x, face.y), "O"))
    return out


def wordmark(name, text, loc, rot_z, size, extrude=0.25, mat=None, rx=math.pi / 2):
    cu = bpy.data.curves.new(name + "_curve", "FONT")
    cu.body = text
    cu.size = size
    cu.extrude = extrude
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    ob = bpy.data.objects.new(name + "_tmp", cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (rx, 0, rot_z)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.transform(ob.matrix_world)
    bpy.data.objects.remove(ob)
    me.materials.clear()
    me.materials.append(mat)
    out = bpy.data.objects.new(name, me)
    collection("Structure").objects.link(out)
    return out


def logo_quad(name, center, face, w, h, mat):
    """로고 이미지 판: face = 판이 바라보는 방향(바닥 평면), 보는 사람 기준 왼쪽→오른쪽 = u 0→1"""
    face = Vector((face.x, face.y, 0)).normalized()
    right = Vector((-face.y, face.x, 0))
    c = Vector(center)
    up = Vector((0, 0, h / 2))
    vs = [c - right * (w / 2) - up, c + right * (w / 2) - up, c + right * (w / 2) + up, c - right * (w / 2) + up]
    buf = MeshBuf()
    buf.add(vs, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
    return buf.build(name, mat)


def build_features(lod, bowl, of):
    # 더그아웃 (홈 = 3루 쪽 추정)
    home_side = V(FEAT["home_dugout_side"])
    dc = V(FEAT["dugout_center_from_home_m"])
    dl = V(FEAT["dugout_length_m"])
    dug = MeshBuf()
    trim_home, trim_away = MeshBuf(), MeshBuf()
    for side in (1, -1):  # +1 = 1루
        line = Vector((side * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((side * math.sqrt(0.5), -math.sqrt(0.5), 0))  # 파울 지역 쪽
        c = line * dc + perp * (FOUL_W - 1.3)
        rot = math.atan2(line.y, line.x)
        dug.box((c.x, c.y, -0.5), (dl, 2.6, 0.1), rotz=rot)          # 바닥
        dug.box((c.x + perp.x * 1.3, c.y + perp.y * 1.3, 0.3), (dl, 0.2, 1.7), rotz=rot)  # 뒷벽
        dug.box((c.x, c.y, 1.25), (dl + 0.4, 2.9, 0.18), rotz=rot)  # 지붕
        for e in (-1, 1):
            q = c + line * (e * dl / 2)
            dug.box((q.x, q.y, 0.35), (0.2, 2.6, 1.8), rotz=rot)
        bench = c + perp * 0.8
        dug.box((bench.x, bench.y, -0.05), (dl - 1.0, 0.45, 0.5), rotz=rot)
        is_home = (side == 1 and home_side == "1B") or (side == -1 and home_side == "3B")
        tb = trim_home if is_home else trim_away
        tb.box((c.x - perp.x * 1.4, c.y - perp.y * 1.4, 1.2), (dl + 0.4, 0.06, 0.25), rotz=rot)
    dug.build("Dugouts", MAT["Concrete_Dark"])
    trim_home.build("Dugout_Home_Trim", MAT["Hanwha_Orange"])
    trim_away.build("Dugout_Away_Trim", MAT["Padding_Navy"])

    # 응원단상 (하단 관중석 앞, 1루 쪽 추정)
    cs = V(FEAT["cheer_stage_side"])
    sd = V(FEAT["cheer_stage_from_home_m"])
    sgn = 1 if cs == "1B" else -1
    line = Vector((sgn * math.sqrt(0.5), math.sqrt(0.5), 0))
    perp = Vector((sgn * math.sqrt(0.5), -math.sqrt(0.5), 0))
    st = line * sd + perp * (FOUL_W + 2.2)
    stage = MeshBuf()
    stage.box((st.x, st.y, 2.4), (7.0, 3.2, 0.3), rotz=math.atan2(line.y, line.x))
    for e in (-3, 3):
        q = st + line * e
        stage.box((q.x, q.y, 1.2), (0.3, 0.3, 2.4), rotz=math.atan2(line.y, line.x))
    stage.build("Cheer_Stage", MAT["Hanwha_Orange"])

    # 백네트 · 보호망 (홈 뒤 ~ 더그아웃 끝)
    if lod <= 1:
        phis = bowl.phis
        net_back = split_runs(phis, lambda p: abs(p) >= 150)
        for i, run in enumerate(net_back):
            sweep(f"Backnet_{i}", path_points(run, boundary), [(-0.3, V(BOWL["lower_start_height_m"])), (-0.3, 9.5)],
                  MAT["Net"], u_tile=2.0, v_tile=2.0)
        for i, run in enumerate(split_runs(phis, lambda p: 95 <= abs(p) < 150)):
            sweep(f"Netting_{i}", path_points(run, boundary), [(-0.3, V(BOWL["lower_start_height_m"])), (-0.3, 4.8)],
                  MAT["Net"], u_tile=2.0, v_tile=2.0)
        poles = MeshBuf()
        for run in split_runs(phis, lambda p: abs(p) >= 95):
            for p, tg, s in resample(path_points(run, boundary), 9.0):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                q = p - n * 0.3
                hh = 9.5 if abs(phi_of(p.x, p.y)) >= 150 else 4.8
                poles.box((q.x, q.y, hh / 2), (0.12, 0.12, hh))
        poles.build("Net_Poles", MAT["Metal_Dark"])

    # 3루 쪽 4층 인피니티풀
    ip = FEAT["infinity_pool"]
    run = frange(ip["phi_deg"][0], ip["phi_deg"][1], 0.5)
    rp = path_points(run, boundary)
    d0 = bowl.d_club + 0.5
    hp = ip["height_m"]
    sweep("Pool_Building", rp, [(d0, 0.0), (d0, hp), (d0 + 16, hp), (d0 + 16, 0.0)], MAT["Facade_Panel"], v_tile=6.0)
    sweep("Infinity_Pool_Water", rp, [(d0 + 1.0, hp + 0.95), (d0 + 12, hp + 0.95)], MAT["Pool_Water"], u_tile=6, v_tile=6)
    sweep("Infinity_Pool_Basin", rp, [(d0 + 0.6, hp + 1.0), (d0 + 0.6, hp), (d0 + 12.4, hp), (d0 + 12.4, hp + 1.0)], MAT["Concrete"])
    sweep("Infinity_Pool_Glass", rp, [(d0 + 0.5, hp + 1.0), (d0 + 0.5, hp + 2.2)], MAT["Glass"], u_tile=3, v_tile=1.2)
    sweep("Pool_Deck", rp, [(d0 + 12.4, hp + 0.1), (d0 + 16, hp + 0.1)], MAT["Wood_Table"], u_tile=2, v_tile=2)

    # 조명탑
    towers = MeshBuf()
    panels = MeshBuf()
    for ph in V(FEAT["light_towers_phi_deg"]):
        r = (bowl.upper[1] + boundary(ph) + 6) if abs(ph) > 45 else (fence_r(ph) + of["lawn_back"] + 8)
        p = pos(ph, r)
        rot = math.radians(-ph)
        towers.box((p.x, p.y, 21), (1.6, 1.6, 42), rotz=rot)
        towers.box((p.x, p.y, 43.5), (10.5, 1.0, 5.2), rotz=rot)
        face = -pos(ph, 1.0)
        q = p + face * 0.6
        panels.box((q.x, q.y, 43.5), (10.0, 0.2, 4.6), rotz=rot)
    towers.build("Light_Towers", MAT["Metal_Dark"])
    panels.build("Light_Tower_Panels", MAT["Light_Panel"])

    # 워드마크 (한화 이글스)
    cf = pos(0, fence_r(0) + 10.0)
    logo_mat = MAT.get("Wordmark_Logo")
    if logo_mat:
        # 사용자 제공 'Hanwha Eagles' 로고 이미지 (가로:세로 = 2:1)
        logo_quad("Wordmark_CF", (cf.x, cf.y - 3.2, 17.0), Vector((0, -1, 0)), 11.0, 5.5, logo_mat)
    else:
        wordmark("Wordmark_CF", FEAT["wordmark"], (cf.x, cf.y - 3.2, 17.0), 0.0, 5.2, mat=MAT["Hanwha_Orange"])
    # 우측 대형 'Eagles' 보드 (사진 2: 우측 외야 상단)
    rb = pos(36, fence_r(36) + 16)
    face = -pos(36, 1.0)
    board = MeshBuf()
    right = Vector((face.y, -face.x, 0))
    board.box((rb.x, rb.y, 20), (22, 1.2, 10), rotz=math.atan2(right.y, right.x))
    board.build("Wordmark_RF_Board", MAT["Metal_Dark"])
    wpos = rb + face * 0.8
    if logo_mat:
        logo_quad("Wordmark_RF", (wpos.x, wpos.y, 20.0), face, 19.0, 9.5, logo_mat)
    else:
        wordmark("Wordmark_RF", FEAT["wordmark"], (wpos.x, wpos.y, 20.5), math.atan2(face.x, -face.y), 5.0,
                 mat=MAT["Hanwha_Orange"])
    # 홈 뒤 외벽 상단 이름
    back = pos(180, bowl.upper[1] + boundary(180) + 0.9)
    wordmark("Wordmark_Backstop", "HANWHA EAGLES", (back.x, back.y, bowl.upper[2] + 1.5), math.pi, 1.6,
             mat=MAT["Hanwha_Orange"])


def build_exterior(lod):
    # 구장 바깥 광장·지면
    g = MeshBuf()
    s = 260
    g.add([Vector((-s, -s + 60, -0.05)), Vector((s, -s + 60, -0.05)), Vector((s, s + 60, -0.05)), Vector((-s, s + 60, -0.05))],
          [(0, 1, 2, 3)], [(0, 0), (s / 4, 0), (s / 4, s / 4), (0, s / 4)])
    g.build("Ground_Plaza", MAT["Ground_Out"], coll="Exterior")


# ─────────────────────────────── 관중 이미지 (3D 관중 모델 렌더) ───────────────────────────────
CROWD_TWO_ROWS = False


def render_crowd_images(out_dir):
    """crowd_01/02.png — 관중 3D 모델을 정면에서 렌더한 투명 배경 이미지.
    한화 응원 관중 모델(crowd_hanwha.glb, 2열 7명)이 있으면 그것을 두 각도로, 없으면 crowd_a/b.glb"""
    global CROWD_TWO_ROWS
    src = ARGS["crowd_models"] or os.path.join(HERE, "..", "..", "public", "live3d", "models")
    imgs = []
    # 사용자 제공 한화 응원 관중 모델 (원본 533만 면 → 1.5만 면, 텍스처 1024) — 빌보드 이미지 굽기 전용
    hanwha = os.path.join(HERE, "crowd", "crowd_hanwha.glb")
    if os.path.exists(hanwha):
        src = os.path.dirname(hanwha)
        jobs = [("crowd_hanwha.glb", 0.0), ("crowd_hanwha.glb", 14.0)]
        CROWD_TWO_ROWS = True
    else:
        jobs = [("crowd_a.glb", 0.0), ("crowd_b.glb", 0.0)]
    for i, (f, yaw_deg) in enumerate(jobs):
        path = os.path.join(src, f)
        target = os.path.join(TEX_DIR, f"crowd_{i + 1:02d}.png")
        if not os.path.exists(path):
            continue
        sc = bpy.data.scenes.new(f"crowd_render_{i}")
        bpy.context.window_manager  # noqa
        old = bpy.context.window.scene if bpy.context.window else None
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            sc.collection.objects.link(o)
        mins = Vector((1e9, 1e9, 1e9)); maxs = Vector((-1e9, -1e9, -1e9))
        for o in new:
            if o.type == "MESH":
                for v in o.bound_box:
                    w = o.matrix_world @ Vector(v)
                    mins = Vector(map(min, mins, w)); maxs = Vector(map(max, maxs, w))
        cam = bpy.data.objects.new("cc", bpy.data.cameras.new("cc"))
        sc.collection.objects.link(cam)
        cam.data.type = "ORTHO"
        ctr = (mins + maxs) / 2
        size = max(maxs.x - mins.x, maxs.z - mins.z) * 1.02
        cam.data.ortho_scale = size
        # 모델 정면: glTF +Z 앞 → Blender -Y 앞
        ya = math.radians(yaw_deg)
        dist = (ctr.y - mins.y) + 5.0
        cam.location = (ctr.x + math.sin(ya) * dist, ctr.y - math.cos(ya) * dist, ctr.z)
        cam.rotation_euler = (math.pi / 2, 0, ya)
        sc.camera = cam
        sun = bpy.data.objects.new("cs", bpy.data.lights.new("cs", "SUN"))
        sun.data.energy = 3.5
        sun.rotation_euler = (math.radians(60), 0, math.radians(20))
        sc.collection.objects.link(sun)
        sc.world = bpy.data.worlds.new("cw")
        sc.world.color = (0.6, 0.6, 0.6)
        sc.render.engine = "BLENDER_EEVEE"
        sc.render.film_transparent = True
        sc.render.resolution_x = 1024
        sc.render.resolution_y = int(1024 * (maxs.z - mins.z) / max(1e-3, (maxs.x - mins.x)))
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_mode = "RGBA"
        sc.render.filepath = target
        bpy.ops.render.render(write_still=True, scene=sc.name)
        for o in new + [cam, sun]:
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.scenes.remove(sc)
        if os.path.exists(target):
            imgs.append(load_image(target, f"crowd_{i + 1:02d}"))
    return imgs


# ─────────────────────────────── 조명 · 카메라 · 렌더 ───────────────────────────────
def setup_lighting(night):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o, do_unlink=True)
    w = sc.world or bpy.data.worlds.new("World")
    sc.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.012, 0.016, 0.03, 1) if night else (0.55, 0.68, 0.9, 1)
        bg.inputs["Strength"].default_value = 0.25 if night else 1.0
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 0.25 if night else 4.2
    sun.data.angle = math.radians(1.5)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-140))
    sc.collection.objects.link(sun)
    if night:
        for ph in V(FEAT["light_towers_phi_deg"]) + [100, -100, 150, -150, 180]:
            p = pos(ph, 95 if abs(ph) < 45 else 75, 45)
            lt = bpy.data.objects.new(f"Flood_{ph}", bpy.data.lights.new(f"Flood_{ph}", "SPOT"))
            lt.data.energy = 2.6e6
            lt.data.spot_size = math.radians(70)
            lt.data.color = (1.0, 0.97, 0.9)
            lt.location = p
            target = Vector((0, 55, 0)) - p
            lt.rotation_euler = target.to_track_quat("-Z", "Y").to_euler()
            sc.collection.objects.link(lt)


CAMERAS = {
    "01_top_aerial": {"loc": (0, 55, 330), "target": (0, 55, 0), "ortho": 300, "lens": None},
    "02_full_view": {"loc": (-150, -170, 135), "target": (0, 50, 0), "lens": 26},
    "03_pitcher_broadcast": {"loc": (2.2, 128.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "04_behind_home": {"loc": (0, -32.0, 21.0), "target": (0, 60, 0), "lens": 22},
    "05_outfield_stands": {"loc": (-58, 112, 14), "target": (10, 10, 4), "lens": 22},
    "06_night_game": {"loc": (130, -140, 105), "target": (0, 50, 0), "lens": 26},
}


def make_camera(name, spec):
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    bpy.context.scene.collection.objects.link(cam)
    cam.location = spec["loc"]
    d = Vector(spec["target"]) - Vector(spec["loc"])
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_end = 2000
    if spec.get("ortho"):
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = spec["ortho"]
    else:
        cam.data.lens = spec["lens"]
    return cam


def render_views(out_dir):
    rd = os.path.join(out_dir, "renders")
    os.makedirs(rd, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1600
    sc.render.resolution_y = 900
    sc.render.film_transparent = False
    try:
        sc.eevee.taa_render_samples = 48
    except Exception:
        pass
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    for name, spec in CAMERAS.items():
        night = name.startswith("06")
        setup_lighting(night)
        led = bpy.data.materials.get("LED_Main")
        cam = make_camera(name, spec)
        sc.camera = cam
        sc.render.filepath = os.path.join(rd, name + ".png")
        bpy.ops.render.render(write_still=True)
        print("[render]", name)


def write_camera_json(out_dir):
    """게임(three.js) 좌표로 변환: (x, y, z)_blender → (x, z, -y)"""
    conv = lambda v: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
    data = {"_note": "three.js 좌표 (Y 위, 중견수 = -Z). fov = 세로 화각(도)", "cameras": {}}
    for name, s in CAMERAS.items():
        e = {"position": conv(s["loc"]), "target": conv(s["target"])}
        if s.get("ortho"):
            e["ortho_size"] = s["ortho"]
        else:
            e["fov"] = round(math.degrees(2 * math.atan(36 / 2 / s["lens"] * 9 / 16)), 2)
        data["cameras"][name] = e
    with open(os.path.join(out_dir, "camera_positions.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


# ─────────────────────────────── 전체 생성 · 내보내기 ───────────────────────────────
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    COL.clear()
    MAT.clear()


def build_all(lod, crowd_paths):
    build_materials(lod)
    crowd_imgs = [load_image(p, os.path.splitext(os.path.basename(p))[0]) for p in crowd_paths]
    build_field(lod)
    bowl = build_bowl(lod)
    of = build_outfield(lod, bowl)
    seats = build_seats(bowl, lod, outfield_seat_positions(of))
    build_tables(bowl, lod)
    build_features(lod, bowl, of)
    build_exterior(lod)
    crowd = build_crowd_billboards(bowl, seats, lod, crowd_imgs)
    return {"seats": len(seats), "crowd_sections": crowd, "bowl": bowl}


def export_glb(path, lod):
    kw = dict(filepath=path, export_format="GLB", use_visible=False, export_apply=True, export_yup=True,
              export_lights=False, export_cameras=False, export_extras=True)
    if lod == 0:
        kw["export_gpu_instances"] = True
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError:
        kw.pop("export_gpu_instances", None)
        bpy.ops.export_scene.gltf(**kw)
    print("[export]", path, os.path.getsize(path) // 1024, "KB")


def count_tris():
    t = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            n = sum(len(p.vertices) - 2 for p in o.data.polygons)
            t += n
    return t


def main():
    global TEX_DIR
    out = os.path.abspath(ARGS["out"])
    os.makedirs(out, exist_ok=True)
    TEX_DIR = os.path.join(out, "textures")
    os.makedirs(TEX_DIR, exist_ok=True)
    summary = {}
    crowd_paths = []
    # 관중 이미지 먼저 (빈 장면에서 렌더)
    reset_scene()
    for im in render_crowd_images(out):
        crowd_paths.append(im.filepath_raw if os.path.exists(im.filepath_raw) else bpy.path.abspath(im.filepath))
    for lod in sorted(ARGS["lods"], reverse=True):
        reset_scene()
        info = build_all(lod, crowd_paths)
        name = "hanwha_ballpark.glb" if lod == 0 else f"hanwha_ballpark_lod{lod}.glb"
        summary[f"lod{lod}"] = {"seats": info["seats"], "triangles_without_instances": count_tris(),
                                "crowd_sections": len(info["crowd_sections"])}
        if lod == 0:
            summary["crowd_sections"] = info["crowd_sections"]
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "hanwha_ballpark.blend"), compress=True)
        export_glb(os.path.join(out, name), lod)
        if lod == 0 and ARGS["render"]:
            render_views(out)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "hanwha_ballpark.blend"), compress=True)
    write_camera_json(out)
    with open(os.path.join(out, "build_summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print("[done]", json.dumps({k: v for k, v in summary.items() if k != "crowd_sections"}, ensure_ascii=False))


main()
