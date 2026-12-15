"""
KBO GM 2027 — 수원 KT 위즈 파크 절차 모델 생성 (Blender Python API)

한화생명 볼파크·삼성 라이온즈 파크 제작 시스템(기하·좌석 인스턴싱·관중 빌보드·LOD·내보내기)을 바탕으로,
KT 위즈 파크의 곡선형 내야 관중석·붉은/회색 좌석·흰 곡선 지붕·검은 철골·대형 직사각형 전광판·
좌측 외야석(위즈 캠핑존)·우측 스포츠펍·홈 뒤 원형 흙과 kt wiz 그라운드 로고·수원종합운동장 주변 도심을 따로 구현한다.

실행:
  blender -b --python generate_kt_wiz_park.py -- --out <출력 폴더> [--textures <잔디·흙 폴더>]
         [--crowd-models <관중 GLB 폴더>] [--no-render] [--lods 0,1,2]

결과:
  kt_wiz_park.glb / kt_wiz_park_lod1.glb / kt_wiz_park_lod2.glb
  kt_wiz_park.blend, kt_camera_positions.json, renders/*.png, textures/kt_*.png

좌표: Blender Z 위 · 홈플레이트 꼭짓점 = 원점 · 중견수 = +Y · 1루 = +X (1 단위 = 1m)
      → glTF(Y 위) 내보내기 시 중견수 = -Z, 1루 = +X : 게임 3D 중계 좌표와 같음.

사양 값(좌우 98 · 좌우중간 115 · 중앙 120m · 펜스 4m)은 그대로 쓰고,
확인되지 않은 건축 세부 치수는 kt_stadium_config.json 의 estimated=true 항목으로 분리했다.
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
with open(os.path.join(HERE, "kt_stadium_config.json"), encoding="utf-8-sig") as f:
    CFG = json.load(f)


def V(x):
    """설정값: {"value": ..} 또는 값"""
    return x["value"] if isinstance(x, dict) and "value" in x else x


OFF = CFG["official"]
FLD = CFG["field"]
BOWL = CFG["bowl"]
FEAT = CFG["features"]
FENCE_PTS = [(-45.0, V(OFF["left_m"])), (-22.5, V(OFF["left_center_m"])), (0.0, V(OFF["center_m"])),
             (22.5, V(OFF["right_center_m"])), (45.0, V(OFF["right_m"]))]
FOUL_W = V(FLD["foul_width_m"])
FENCE_H = V(OFF["fence_height_m"])
BACKSTOP = V(FLD["backstop_radius_m"])
UP3B = V(BOWL["upper_phi_3b_from_deg"])
UP1B = V(BOWL["upper_phi_1b_from_deg"])
EXT = CFG["exterior"]
OUT_NAME = "kt_wiz_park"


# ─────────────────────────────── 기하 ───────────────────────────────
def pos(phi, r, z=0.0):
    a = math.radians(phi)
    return Vector((math.sin(a) * r, math.cos(a) * r, z))


def phi_of(x, y):
    return math.degrees(math.atan2(x, y))


def fence_r(phi):
    """곡선 담장: 5개 기준점(좌·좌중간·중앙·우중간·우) 사이를 smoothstep 으로 잇는다 (게임 fenceDistanceAt 과 같은 식)"""
    phi = max(-45.0, min(45.0, phi))
    for (a0, r0), (a1, r1) in zip(FENCE_PTS, FENCE_PTS[1:]):
        if a0 <= phi <= a1:
            t = (phi - a0) / (a1 - a0)
            s = t * t * (3 - 2 * t)
            return r0 + (r1 - r0) * s
    return V(OFF["center_m"])


def boundary(phi):
    """경기장 경계 — 페어 = 곡선 담장, 파울 = 파울라인과 평행한 벽 → 홈 뒤로 갈수록 둥근 곡선 관중석 앞면"""
    a = abs(phi)
    if a <= 45:
        return fence_r(phi)
    sgn = 1 if phi > 0 else -1
    n = Vector((sgn * math.sqrt(0.5), -math.sqrt(0.5), 0))

    def wall(p):
        d = pos(p, 1.0)
        dn = d.dot(n)
        return min(V(OFF["right_m"]) if p > 0 else V(OFF["left_m"]), FOUL_W / dn if dn > 1e-6 else 1e9)

    if a <= 95:
        return wall(phi)
    r95 = wall(sgn * 95.0)
    t = (a - 95.0) / 85.0
    s = t * t * (3 - 2 * t)
    return r95 + (BACKSTOP - r95) * s


def has_upper(p):
    """상층석(·지붕) 구간: 3루 쪽이 더 길다"""
    return p <= -UP3B or p >= UP1B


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
    for ext in (".jpg", ".png"):
        p = os.path.join(PHOTO_DIR, name + ext)
        if os.path.exists(p):
            return load_image(p, "photo_" + name)
    return None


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


AD_COLS, AD_ROWS = 4, 6     # 광고 아틀라스 2048×768 (칸 512×128) — 사용자 제공 KT 광고판 24장
SEAT_ROWS = 4            # 좌석 열 텍스처 한 장 = 4열
SEAT_U = 4 * 0.55


def ad_uv(slot):
    """광고 아틀라스 칸(0..7)의 (u0, v0, u1, v1)"""
    col, row = slot % AD_COLS, slot // AD_COLS
    return col / AD_COLS, 1 - (row + 1) / AD_ROWS, (col + 1) / AD_COLS, 1 - row / AD_ROWS


def tex_ads_photo():
    """textures/ads/ 에 구장 광고 이미지가 있으면 2048×768 아틀라스 (4열 × 6행, 칸 512×128)"""
    d = os.path.join(PHOTO_DIR, "ads")
    files = sorted(os.path.join(d, f) for f in os.listdir(d)) if os.path.isdir(d) else []
    if not files:
        return None
    files = [files[i % len(files)] for i in range(AD_COLS * AD_ROWS)]
    CW, CH = 2048 // AD_COLS, 128
    atlas = np.zeros((CH * AD_ROWS, CW * AD_COLS, 4), dtype=np.float32)
    for i, p in enumerate(files):
        im = load_image(p, f"ad_src_{i + 1:02d}")
        im.scale(CW, CH)
        px = image_rgba(im)
        col, row = i % AD_COLS, i // AD_COLS
        atlas[row * CH:(row + 1) * CH, col * CW:(col + 1) * CW, :3] = px[:CH, :CW, :3]
        atlas[row * CH:(row + 1) * CH, col * CW:(col + 1) * CW, 3] = 1.0
        bpy.data.images.remove(im)
    return save_image("kt_ad_atlas", atlas)


def tex_concrete(name, base, var=0.08, size=512, seed=1):
    n = np_noise(size, 6, seed) - 0.5
    n2 = np_noise(size, 40, seed + 7) - 0.5
    c = np.zeros((size, size, 4), dtype=np.float32)
    for k in range(3):
        c[..., k] = np.clip(base[k] + n * var * 2 + n2 * var, 0, 1)
    c[..., 3] = 1
    return save_image(name, c)


def tex_net(size=256):
    c = np.zeros((size, size, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    cell = size // 8
    line = ((xx + yy) % cell < 2) | ((xx - yy) % cell < 2)
    c[line] = [0.12, 0.12, 0.12, 0.9]
    return save_image("net", c)


def tex_seat_row(name, seat, size=512):
    """LOD1 좌석 열 텍스처: 한 타일 = 한 열(챌판 + 디딤판). 아래 = 챌판(앞), 위 = 좌석 등받이·디딤판"""
    c = np.zeros((size, size, 4), dtype=np.float32)
    c[..., :3] = 0.5; c[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size]
    seat_w = size // 8
    gap = (xx % seat_w) < seat_w * 0.12
    band = (yy > size * 0.35) & (yy < size * 0.85)
    c[band & ~gap, :3] = seat
    hi = (yy > size * 0.35) & (yy < size * 0.42) & ~gap
    c[hi, :3] = np.clip(np.array(seat) * 1.3 + 0.05, 0, 1)
    return save_image(name, c)


def tex_panel(name, base, line, cols=4, rows=1, size=512, var=0.03, seed=2):
    """세로 이음선 패널 (펜스 패드·전광판 프레임·철골)"""
    n = np_noise(size, 8, seed) - 0.5
    c = np.zeros((size, size, 4), dtype=np.float32)
    for k in range(3):
        c[..., k] = np.clip(base[k] + n * var, 0, 1)
    c[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size]
    seam = ((xx % (size // cols)) < 4)
    if rows > 1:
        seam |= ((yy % (size // rows)) < 4)
    c[seam, :3] = line
    return save_image(name, c)


def tex_ads():
    """외야·리본 광고판 아틀라스 2048×1024 (2열 × 4행, 상표 없는 KT 색 문양) + 칸별 kt_ad_XX.png"""
    palette = [(0.82, 0.04, 0.07), (0.06, 0.06, 0.07), (0.96, 0.96, 0.97), (0.55, 0.0, 0.05),
               (0.12, 0.13, 0.16), (0.9, 0.2, 0.12), (0.98, 0.78, 0.1), (0.2, 0.35, 0.75)]
    slots = AD_COLS * AD_ROWS
    W, H = 2048 // AD_COLS, 128
    atlas = np.zeros((H * AD_ROWS, W * AD_COLS, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    for s in range(slots):
        bg = np.array(palette[s % 8]); fg = np.array(palette[(s + 2) % 8])
        if np.allclose(fg, bg):
            fg = np.array((0.96, 0.96, 0.97))
        blk = np.zeros((H, W, 4), dtype=np.float32)
        blk[..., :3] = bg; blk[..., 3] = 1
        stripe = ((xx + yy * 2) // 48) % 7 == 0
        blk[stripe, :3] = bg * 0.82 + fg * 0.18
        bar = (yy > H * 0.34) & (yy < H * 0.66) & (xx > W * (0.16 + 0.02 * (s % 3))) & (xx < W * (0.7 - 0.03 * (s % 2)))
        blk[bar, :3] = fg
        dot = ((xx - W * 0.84) ** 2 + (yy - H * 0.5) ** 2) < (H * 0.24) ** 2
        blk[dot, :3] = fg
        col, row = s % AD_COLS, s // AD_COLS
        atlas[row * H:(row + 1) * H, col * W:(col + 1) * W] = blk
        save_image(f"kt_ad_{s + 1:02d}", blk)
    return save_image("kt_ad_atlas", atlas)


def tex_led(size=512):
    """전광판 기본 화면 (게임에서 경기 전광판 캔버스로 교체됨)"""
    c = np.zeros((size // 2, size, 4), dtype=np.float32)
    c[..., :3] = [0.02, 0.02, 0.03]; c[..., 3] = 1
    yy, xx = np.mgrid[0:size // 2, 0:size]
    band = (yy > size * 0.03) & (yy < size * 0.1)
    c[band, :3] = [0.85, 0.05, 0.08]
    for i in range(9):
        cell = (xx > size * (0.08 + i * 0.09)) & (xx < size * (0.15 + i * 0.09)) & (yy > size * 0.18) & (yy < size * 0.28)
        c[cell, :3] = [0.92, 0.92, 0.9]
    return save_image("kt_led_main", c)


def tex_led_sub(w=256, h=320):
    """우측 보조 전광판 (빨강·검정 KT 문양)"""
    c = np.zeros((h, w, 4), dtype=np.float32)
    c[..., :3] = [0.04, 0.03, 0.04]; c[..., 3] = 1
    yy, xx = np.mgrid[0:h, 0:w]
    c[(yy < h * 0.08) | (yy > h * 0.92), :3] = [0.8, 0.04, 0.07]
    dia = (np.abs(xx - w / 2) / (w * 0.32) + np.abs(yy - h * 0.45) / (h * 0.26)) < 1
    c[dia, :3] = [0.85, 0.06, 0.09]
    inner = (np.abs(xx - w / 2) / (w * 0.2) + np.abs(yy - h * 0.45) / (h * 0.16)) < 1
    c[inner, :3] = [0.95, 0.95, 0.95]
    c[(yy > h * 0.78) & (yy < h * 0.86) & (xx > w * 0.15) & (xx < w * 0.85), :3] = [0.95, 0.95, 0.95]
    return save_image("kt_led_sub", c)


def tex_ground_logo(size=1024):
    """홈플레이트 뒤 원형 링 로고 데칼 (흰 이중 링 + 빨간 띠, 투명 배경) — 글자는 별도 메시"""
    c = np.zeros((size, size, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.hypot(xx - size / 2, yy - size / 2) / (size / 2)
    ring = (r > 0.84) & (r < 0.99)
    c[ring] = [0.08, 0.08, 0.09, 0.92]
    c[((r > 0.84) & (r < 0.86)) | ((r > 0.97) & (r < 0.99))] = [0.96, 0.96, 0.96, 1]
    # 링 위 작은 다이아몬드 (상하좌우)
    for ang in (0, 90, 180, 270):
        a = math.radians(ang)
        cx, cy = size / 2 + math.cos(a) * size * 0.455, size / 2 + math.sin(a) * size * 0.455
        d = (np.abs(xx - cx) + np.abs(yy - cy)) < size * 0.03
        c[d] = [0.85, 0.05, 0.08, 1]
    return save_image("kt_ground_logo", c)


def tex_city(w=2048, h=512, seed=5):
    """원거리 수원 도심 배경 (아파트 단지 실루엣·창문, 투명 하늘)"""
    rng = np.random.default_rng(seed)
    c = np.zeros((h, w, 4), dtype=np.float32)
    x = 0
    while x < w:
        bw = int(rng.integers(40, 110))
        bh = int(rng.integers(int(h * 0.25), int(h * 0.92)))
        tone = rng.choice([0.78, 0.72, 0.66, 0.84, 0.6])
        tint = np.array([tone, tone * 0.97, tone * 0.92])
        top = h - bh
        c[top:h, x:x + bw, :3] = tint
        c[top:h, x:x + bw, 3] = 1
        # 창문 격자 (층 3m 가정)
        for yy in range(top + 6, h - 4, 9):
            for xx in range(x + 4, x + bw - 4, 8):
                c[yy:yy + 4, xx:xx + 5, :3] = tint * 0.55
        c[top:top + 4, x:x + bw, :3] = tint * 0.8
        x += bw + int(rng.integers(6, 30))
    return save_image("kt_city_background", c)


def tex_apartment(size=512):
    """근거리 저폴리 아파트 외벽 (창문·발코니 격자)"""
    c = np.zeros((size, size, 4), dtype=np.float32)
    c[..., :3] = [0.86, 0.84, 0.8]; c[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size]
    win = ((yy % 32) > 12) & ((yy % 32) < 26) & ((xx % 32) > 5) & ((xx % 32) < 27)
    c[win, :3] = [0.34, 0.4, 0.46]
    rail = ((yy % 32) > 24) & ((yy % 32) < 27)
    c[rail, :3] = [0.92, 0.92, 0.92]
    return save_image("kt_apartment", c)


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
    # 공통 텍스처 (한화 구장과 공유): 잔디·흙·콘크리트·태양광 패널
    conc_path = os.path.join(HERE, "..", "hanwha_ballpark", "textures", "concrete.jpg")
    p_conc = load_image(conc_path, "concrete_photo") if os.path.exists(conc_path) else None
    solar_path = os.path.join(HERE, "..", "hanwha_ballpark", "textures", "solar_panel.jpg")
    principled("Grass_Light", img=g_light, rough=0.95)
    principled("Grass_Dark", img=g_dark, rough=0.95)
    principled("Dirt", img=dirt, rough=1.0)
    # KT 붉은 워닝트랙 (공통 흙 사진을 붉게 구움)
    principled("Warning_Track", img=photo("kt_warning_track") or tinted(dirt, "kt_warning_track", (1.22, 0.5, 0.42)), rough=1.0)
    principled("Chalk", (0.95, 0.95, 0.93), rough=0.7)
    principled("Concrete", img=p_conc or tex_concrete("concrete", (0.62, 0.62, 0.6), seed=3), rough=0.9)
    principled("Concrete_Dark", img=tinted(p_conc, "concrete_dark", (0.42, 0.43, 0.45)) if p_conc else
               tex_concrete("concrete_dark", (0.26, 0.27, 0.3), seed=5), rough=0.85)
    # 콘크리트 외벽 (밝은 회색)
    principled("Facade_Panel", img=photo("kt_concrete") or tinted(p_conc, "kt_facade_concrete", (0.98, 0.98, 0.99)) if p_conc else
               tex_concrete("kt_facade_concrete", (0.74, 0.74, 0.74), var=0.05, seed=11), rough=0.8)
    principled("Metal", (0.78, 0.79, 0.8), rough=0.35, metal=0.6)
    principled("Metal_Dark", (0.06, 0.065, 0.07), rough=0.45, metal=0.6)
    # KT 전용 좌석 (빨강·회색·검정)
    principled("Seat_Red", (0.6, 0.04, 0.06), rough=0.5)
    principled("Seat_Gray", (0.44, 0.45, 0.47), rough=0.5)
    principled("Seat_Black", (0.05, 0.05, 0.06), rough=0.5)
    principled("Seat_Row", img=photo("kt_seat_red") or tex_seat_row("kt_seat_red", (0.62, 0.05, 0.07)), rough=0.6)
    principled("Seat_Row_Gray", img=photo("kt_seat_gray") or tex_seat_row("kt_seat_gray", (0.46, 0.47, 0.5)), rough=0.6)
    principled("Seat_Row_Black", img=photo("kt_seat_black") or tex_seat_row("kt_seat_black", (0.07, 0.07, 0.08)), rough=0.6)
    pad = photo("kt_wall_padding") or tex_panel("kt_wall_padding", (0.035, 0.035, 0.04), (0.012, 0.012, 0.014), cols=3)
    principled("Padding", img=pad, rough=0.85)
    principled("Padding_Black", img=pad, rough=0.85)
    principled("Scoreboard_Frame", img=photo("kt_scoreboard_frame") or
               tex_panel("kt_scoreboard_frame", (0.045, 0.045, 0.05), (0.13, 0.13, 0.14), cols=6, rows=4), rough=0.45, metal=0.3)
    principled("Roof_White", img=photo("kt_roof_white") or tex_panel("kt_roof_white", (0.93, 0.94, 0.95), (0.8, 0.81, 0.83), cols=6, rows=2),
               rough=0.4, metal=0.1)
    principled("Steel_Black", img=photo("kt_steel_black") or tex_panel("kt_steel_black", (0.07, 0.075, 0.08), (0.025, 0.025, 0.03), cols=8),
               rough=0.4, metal=0.5)
    principled("KT_Red", (0.8, 0.03, 0.06), rough=0.5, emis=(0.8, 0.03, 0.06), emis_strength=0.25)
    principled("KT_White", (0.95, 0.95, 0.96), rough=0.5, emis=(0.95, 0.95, 0.96), emis_strength=0.15)
    principled("Foul_Pole", (0.97, 0.82, 0.08), rough=0.4, metal=0.2)
    principled("Net", img=tex_net(), rough=0.9, alpha_img=True)
    ads = tex_ads_photo()
    principled("AdBoards", img=ads or tex_ads(), rough=0.4, emis_img=True, emis_strength=0.6)
    MAT["AdBoards"]["photo_atlas"] = True
    principled("Ribbon_LED", img=bpy.data.images.get("kt_ad_01") or ads, rough=0.3, emis_img=True, emis_strength=0.9)
    principled("Ground_Logo", img=photo("kt_ground_logo") or tex_ground_logo(), rough=0.7, alpha_img=True)
    if lod <= 1:
        principled("City_Backdrop", img=photo("kt_city_background") or tex_city(), rough=1.0, alpha_img=True)
    principled("Apartment", img=tex_apartment(), rough=0.9)
    principled("LED_Main", img=tex_led(), rough=0.3, emis_img=True, emis_strength=1.6)
    principled("LED_Sub", img=tex_led_sub(), rough=0.3, emis_img=True, emis_strength=1.4)
    principled("Light_Panel", (1.0, 0.98, 0.9), rough=0.2, emis=(1.0, 0.97, 0.88), emis_strength=6.0)
    # 외벽·지붕 아래 붉은 조명 띠 (KT 상징색, 고정)
    principled("Facade_Glow", (0.85, 0.05, 0.08), rough=0.3, emis=(0.85, 0.05, 0.08), emis_strength=2.0)
    principled("Wood_Table", (0.42, 0.28, 0.16), rough=0.6)
    principled("Interior", (0.06, 0.06, 0.07), rough=0.9)
    principled("Ground_Out", img=tex_concrete("plaza", (0.6, 0.6, 0.58), var=0.06, seed=21), rough=1.0)
    principled("Asphalt", img=tex_concrete("asphalt", (0.16, 0.16, 0.17), var=0.04, seed=23), rough=0.95)
    principled("Road_Line", (0.95, 0.95, 0.9), rough=0.6)
    principled("Lawn", img=g_dark, rough=0.95)
    principled("Tree_Leaf", (0.09, 0.27, 0.09), rough=0.9)
    principled("Tree_Trunk", (0.25, 0.17, 0.1), rough=0.9)
    principled("Tent", img=photo("kt_tent"), rough=0.8) if photo("kt_tent") else principled("Tent", (0.95, 0.94, 0.9), rough=0.8)
    # 전광판 프레임 사진 (배경 투명 처리한 정면 이미지) — 화면 부분은 LED 메시가 덮음
    for nm, f in (("Scoreboard_Frame_Photo", "kt_scoreboard_frame"), ("Center_Board_Frame_Photo", "kt_center_board_frame")):
        im = photo(f)
        if im:
            principled(nm, img=im, rough=0.5, metal=0.2, alpha_img=True)
    principled("Solar", img=load_image(solar_path, "solar_panel") if os.path.exists(solar_path) else
               tex_panel("kt_solar", (0.05, 0.1, 0.22), (0.5, 0.55, 0.6), cols=8, rows=4), rough=0.25, metal=0.4)
    glass("Glass")
    glass("Gate_Glass", tint=(0.35, 0.5, 0.62), alpha=0.6)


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
    light, dark, dirt, track_b, track_f = PolyBuf(), PolyBuf(), PolyBuf(), PolyBuf(), PolyBuf()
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

    # 붉은 워닝트랙: 담장 앞 4.6m (페어) + 파울 지역 관중석 앞 3.4m (KT 특징: 파울 지역 둘레도 붉은 트랙)
    track = FLD["warning_track_m"]
    phs = frange(-45.0, 45.0, 1.0)
    for i in range(len(phs) - 1):
        a0, a1 = phs[i], phs[i + 1]
        quad = [pos(a0, fence_r(a0) - track), pos(a1, fence_r(a1) - track), pos(a1, fence_r(a1)), pos(a0, fence_r(a0))]
        track_b.add([(p.x, p.y) for p in quad], 0.003, tile_d)
    fphs = infield_path(1.0)
    for i in range(len(fphs) - 1):
        a0, a1 = fphs[i], fphs[i + 1]
        r0, r1 = boundary(a0), boundary(a1)
        quad = [pos(a0, r0 - 3.4), pos(a0, r0), pos(a1, r1), pos(a1, r1 - 3.4)]
        poly = [(p.x, p.y) for p in quad]
        area = sum(poly[k][0] * poly[(k + 1) % 4][1] - poly[(k + 1) % 4][0] * poly[k][1] for k in range(4))
        track_f.add(poly if area > 0 else poly[::-1], 0.02, tile_d)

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
    # 홈플레이트 주변 큰 원형 흙 (KT 사진)
    dirt.add(circle_poly(0, 0.3, V(FLD["home_dirt_radius_m"]), 64), 0.006, tile_d)
    dirt.add(circle_poly(0, M, 2.74, 40), 0.006, tile_d)
    light.build("Field_Grass_Light", MAT["Grass_Light"])
    dark.build("Field_Grass_Dark", MAT["Grass_Dark"])
    dirt.build("Field_Dirt", MAT["Dirt"])
    track_b.build("Field_Warning_Track", MAT["Warning_Track"])
    # 파울 지역 붉은 트랙: 게임은 Field_* 를 숨기고 자체 그라운드를 그리므로, 관중석 앞 트랙은 별도 메시(지면 2cm 위)로 표시
    track_f.build("Track_Foul_Red", MAT["Warning_Track"])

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
    sweep("Wall_Infield", pts, [(-0.06, 0.0), (-0.06, lp[1][1])], MAT["Padding_Black"], u_tile=6, v_tile=lp[1][1])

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

    for ri, run in enumerate(split_runs(phis, has_upper)):
        rp = path_points(run, boundary)
        sweep(f"Tier_Upper_{ri}", rp, up_prof[:-3], MAT["Seat_Row"] if lod >= 1 else MAT["Concrete_Dark"],
              u_tile=SEAT_U if lod >= 1 else 4.0, v_tile=(u_dep + u_rise) * (SEAT_ROWS if lod >= 1 else 1))
        # 상층 외벽 (흰 콘크리트) + 외벽 조명 띠
        sweep(f"Facade_Upper_{ri}", rp, up_prof[-4:], MAT["Facade_Panel"], v_tile=6.0)
        sweep(f"Facade_Glow_U{ri}", rp, [(d_up_back + 0.66, h_up_top - 2.5), (d_up_back + 0.66, h_up_top - 1.3)], MAT["Facade_Glow"],
              u_tile=4.0, v_tile=1.2)
        # 상층석 앞 리본 LED 광고판
        sweep(f"Ribbon_LED_{ri}", rp, [(up_d0 - 0.36, up_h0 - 1.15), (up_d0 - 0.36, up_h0 - 0.15)], MAT["Ribbon_LED"],
              u_tile=4.0, v_tile=1.0)
        # 상단석 아래 (클럽층 바닥·천장 슬래브)
        sweep(f"Club_Slab_{ri}", rp, [(d_club, h_club), (d_club + club_dep, h_club), (d_club + club_dep, up_h0 - 1.2),
                                       (up_d0 - 0.3, up_h0 - 1.2)], MAT["Concrete_Dark"])
        # 상단석 앞 유리 난간
        if lod <= 1:
            sweep(f"Rail_Upper_{ri}", rp, [(up_d0 - 0.32, up_h0), (up_d0 - 0.32, up_h0 + 1.05)], MAT["Glass"], u_tile=3, v_tile=1.05)
        bowl.rows += urows
    bowl.upper = (up_d0, d_up_back, h_up_top)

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
        sweep(f"Facade_Glow_L{ri}", rp, [(d_club + 0.56, h_club - 1.6), (d_club + 0.56, h_club - 0.8)], MAT["Facade_Glow"],
              u_tile=4.0, v_tile=0.8)

    # 3) 흰색 지붕 + 철골 트러스 + 조명 바
    roof_h = V(BOWL["roof_height_m"])
    span = V(BOWL["roof_span_m"])
    for ri, run in enumerate(split_runs(phis, has_upper)):
        rp = path_points(run, boundary)
        back = d_up_back + 0.6
        front = back - span
        sweep(f"Roof_Slab_{ri}", rp, [(front, roof_h - 0.4), (back, roof_h + 1.4), (back, roof_h + 0.9), (front, roof_h - 0.8)],
              MAT["Steel_Black"], closed_profile=True)
        sweep(f"Roof_Top_{ri}", rp, [(front + 0.2, roof_h - 0.38 + 0.05), (back - 0.2, roof_h + 1.4 - 0.08)], MAT["Roof_White"],
              u_tile=6.0, v_tile=6.0)
        # 지붕 앞 가장자리 흰 띠 (사진의 두꺼운 흰 처마)
        sweep(f"Roof_Fascia_{ri}", rp, [(front - 0.3, roof_h - 1.6), (front - 0.3, roof_h + 0.2), (front + 0.5, roof_h + 0.2)],
              MAT["Roof_White"], u_tile=6.0, v_tile=2.0)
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
            tr.build(f"Roof_Truss_{ri}", MAT["Steel_Black"])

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
            rows = [r for r in bowl.rows if r[0] == "L" or has_upper(ph)]  # 상층석 구간만 상층 계단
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
    bowl.roof = (roof_h, span)
    # 방송 중계석 (홈 뒤 클럽층, 유리 부스)
    booth = MeshBuf()
    bp_ = pos(180, boundary(180) + d_club + 1.6)
    booth.box((bp_.x, bp_.y, h_club + club_h * 0.5), (14.0, 3.0, club_h * 0.8))
    booth.build("Broadcast_Booth", MAT["Interior"])
    bg = pos(180, boundary(180) + d_club + 0.15)
    glass_b = MeshBuf()
    glass_b.box((bg.x, bg.y, h_club + club_h * 0.55), (14.0, 0.1, club_h * 0.6))
    glass_b.build("Broadcast_Booth_Glass", MAT["Glass"])
    # 중앙 본부석 · 기록실 (중계석 양옆 유리 부스)
    rec = MeshBuf()
    rec_g = MeshBuf()
    for ph, nm in ((171.0, "rec"), (-171.0, "hq")):
        q = pos(ph, boundary(ph) + d_club + 1.6)
        rot = math.radians(-ph)
        rec.box((q.x, q.y, h_club + club_h * 0.5), (7.0, 3.0, club_h * 0.8), rotz=rot)
        g = pos(ph, boundary(ph) + d_club + 0.15)
        rec_g.box((g.x, g.y, h_club + club_h * 0.55), (7.0, 0.1, club_h * 0.6), rotz=rot)
    rec.build("Press_Box_Record_Room", MAT["Interior"])
    rec_g.build("Press_Box_Glass", MAT["Glass"])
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
    table_phi = V(FEAT["center_table_phi_abs_deg"])
    table_rows = V(FEAT["center_table_rows"])
    normals = miter_normals(bowl.path)
    for ri, (deck, d, hh, dep) in enumerate(bowl.rows):
        off = [bowl.path[i] + normals[i] * (d + dep * 0.55) for i in range(len(bowl.path))]
        lrow = ri if deck == "L" else -1
        for p, tg, s in resample(off, pitch):
            ph = phi_of(p.x, p.y)
            if deck == "U" and not has_upper(ph):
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
    m_black = chair_mesh("Chair_Red", MAT["Seat_Red"])
    m_gray = chair_mesh("Chair_Gray", MAT["Seat_Gray"])
    gray_secs = V(FEAT["gray_section_phi_abs_deg"])
    coll = collection("Seats")
    roots = {}
    for key in ("Black", "Gray"):
        e = bpy.data.objects.new("Seats_Red" if key == "Black" else "Seats_Gray", None)
        coll.objects.link(e)
        roots[key] = e
    for i, (x, y, z, yaw, deck) in enumerate(seats):
        # 내야·상층 = KT 빨강, 회색 구역·외야석 = 회색
        ph = abs(math.degrees(math.atan2(x, y)))
        key = "Gray" if deck == "O" or any(lo <= ph <= hi for lo, hi in gray_secs) else "Black"
        ob = bpy.data.objects.new(f"Seat_{i}", m_black if key == "Black" else m_gray)
        ob.location = (x, y, z)
        ob.rotation_euler = (0, 0, yaw)
        ob.parent = roots[key]
        coll.objects.link(ob)
    return seats


def build_tables(bowl, lod):
    """중앙 테이블석: 홈 뒤 하단 앞 열"""
    table_phi = V(FEAT["center_table_phi_abs_deg"])
    rows = V(FEAT["center_table_rows"])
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
def stand_profile(rows, base_h, start_d=1.2, depth=0.85, rise=0.42, top_wall=2.2):
    """외야석 단면: 담장 위부터 rows 열 → (profile, rows[(deck, d, h, depth)], 뒤 거리, 꼭대기 높이)"""
    prof = [(0.45, base_h), (start_d, base_h)]
    d, h = start_d, base_h
    rows_out = []
    for k in range(rows):
        prof.append((d, h + rise)); h += rise
        rows_out.append(("O", d, h, depth))
        prof.append((d + depth, h)); d += depth
    prof += [(d, h + top_wall), (d + 0.5, h + top_wall), (d + 0.5, 0.0)]
    return prof, rows_out, d + 0.5, h


def diamond_prism(buf, center, right, face, size, depth, up=None):
    """정면(face 방향)에서 마름모로 보이는 장식 (전광판 상단 다이아몬드 · 그라운드 로고)"""
    c = Vector(center)
    up = up or Vector((0, 0, 1))
    pts2 = [up * size, right * size, -up * size, -right * size]
    vs = []
    for off in (face * (depth / 2), -face * (depth / 2)):
        for p in pts2:
            vs.append(c + p + off)
    faces = [(0, 3, 2, 1), (4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
    buf.add(vs, faces, [(0, 0)] * 8)


def board_legs(buf, back, right, face, rot, width, z_top, n=4, brace=True):
    """전광판 철골 지지 구조 (검은 기둥 + 가로·X 보강재)"""
    xs = [(-0.5 + k / (n - 1)) * width * 0.86 for k in range(n)]
    for x in xs:
        q = back + right * x
        buf.box((q.x, q.y, z_top / 2), (1.2, 1.2, z_top), rotz=rot)
    if brace:
        for dz in (z_top * 0.35, z_top * 0.7):
            q = back - face * 0.2
            buf.box((q.x, q.y, dz), (width * 0.9, 0.35, 0.35), rotz=rot)
        for x0, x1 in zip(xs, xs[1:]):
            mid = back + right * ((x0 + x1) / 2) - face * 0.2
            L = math.hypot(x1 - x0, z_top * 0.35)
            ang = math.atan2(z_top * 0.35, x1 - x0)
            for sgn in (-1, 1):
                ob = MeshBuf()
                ob.box((0, 0, 0), (L, 0.25, 0.25))
                M = Matrix.Translation(Vector((mid.x, mid.y, z_top * 0.525))) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Rotation(-sgn * ang, 4, "Y")
                buf.add([M @ v for v in ob.v], ob.f, ob.uv)


def board_frame_at(phi, gap):
    c = pos(phi, fence_r(phi) + gap)
    face = -pos(phi, 1.0)
    face = Vector((face.x, face.y, 0)).normalized()
    right = Vector((-face.y, face.x, 0))  # 홈에서 볼 때 오른쪽
    return c, face, right, math.atan2(right.y, right.x)


def screen_quad(name, c, right, w, z0, h, mat, uv=(0, 0, 1, 1)):
    """정면 화면/광고 판: 보는 사람 기준 u 왼→오, v 아래→위"""
    b = MeshBuf()
    a, e = c - right * (w / 2), c + right * (w / 2)
    u0, v0, u1, v1 = uv
    b.add([Vector((a.x, a.y, z0)), Vector((e.x, e.y, z0)), Vector((e.x, e.y, z0 + h)), Vector((a.x, a.y, z0 + h))],
          [(0, 1, 2, 3)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    return b.build(name, mat)


def build_scoreboard(lod, sb):
    """KT 위즈 파크 스타일 대형 직사각형 전광판 — 검은 외부 프레임 · 빨간 측면 장식 · 하단 스폰서 광고 · 철골 지지
    + 우측 보조 전광판(LED_Sub) + 중앙 백스크린 위 가로 보조 광고판"""
    c, face, right, rot = board_frame_at(sb["phi_deg"], sb["gap_behind_fence_m"])
    w, hh, z0 = sb["led_width_m"], sb["led_height_m"], sb["led_bottom_m"]
    # LED 화면 (독립 메시 — 게임이 경기 전광판 텍스처를 입힘)
    screen_quad("LED_Main", c, right, w, z0, hh, MAT["LED_Main"])
    back = c - face * 1.6
    fw, fh0, fh1 = w + 2.4, z0 - 4.2, z0 + hh + 1.4
    frame = MeshBuf()
    frame.box((back.x, back.y, (fh0 + fh1) / 2), (fw, 3.0, fh1 - fh0), rotz=rot)
    frame.build("LED_Main_Frame", MAT["Scoreboard_Frame"])
    if MAT.get("Scoreboard_Frame_Photo"):
        # 사용자 제공 전광판 프레임(정면): 이미지 속 화면 영역(가로 12.9~87.2% · 세로 25.3~70.4%)이 LED 와 겹치도록 배치
        sx0, sy0, sx1, sy1 = FEAT["scoreboard"].get("frame_photo_screen", [0.1291, 0.2525, 0.872, 0.7035])
        Wf, Hf = w / (sx1 - sx0), hh / (sy1 - sy0)
        fc = c - face * 0.06 + right * ((0.5 - (sx0 + sx1) / 2) * Wf)
        zb = z0 - (1 - sy1) * Hf
        screen_quad("Scoreboard_Frame_Front", fc, right, Wf, zb, Hf, MAT["Scoreboard_Frame_Photo"])
        screen_quad("AdBoard_Scoreboard", c + face * 0.03, right, w * 0.96, z0 - 0.085 * Hf, 0.075 * Hf, MAT["AdBoards"], ad_uv(0))
        steel = MeshBuf()
        board_legs(steel, back, right, face, rot, fw, fh0, n=4, brace=lod <= 1)
        steel.build("Scoreboard_Steel", MAT["Steel_Black"])
        bk = back - face * 1.55
        back_panel = MeshBuf()
        back_panel.box((bk.x, bk.y, (fh0 + fh1) / 2), (fw - 1.0, 0.1, fh1 - fh0 - 1.0), rotz=rot)
        back_panel.build("Scoreboard_Back_Panel", MAT["KT_White"])
        wordmark("Scoreboard_Wordmark_Back", FEAT["wordmark"], tuple(bk - face * 0.2 + Vector((0, 0, (fh0 + fh1) / 2))),
                 math.atan2(-face.x, face.y), 7.5, extrude=0.2, mat=MAT["KT_Red"])
        return build_sub_boards(lod, c, face, right)
    # 빨간 측면 장식 (좌우 세로 띠, 위로 솟음) + 상단 빨간 선
    red = MeshBuf()
    for sgn in (-1, 1):
        q = c + right * (sgn * (w / 2 + 0.75)) + face * 0.25
        red.box((q.x, q.y, (fh0 + fh1) / 2 + 1.0), (1.0, 0.7, fh1 - fh0 + 2.0), rotz=rot)
    q = c + face * 0.2
    red.box((q.x, q.y, fh1 - 0.35), (w + 0.6, 0.5, 0.35), rotz=rot)
    red.build("Scoreboard_Red_Trim", MAT["KT_Red"])
    # 하단 스폰서 광고 영역 (아틀라스 0번 칸)
    screen_quad("AdBoard_Scoreboard", c + face * 0.05, right, w, fh0 + 0.5, z0 - 0.6 - (fh0 + 0.5), MAT["AdBoards"], ad_uv(0))
    # 상단 조명
    lights = MeshBuf()
    for k in range(-3, 4):
        q = back + right * (k * 4.2) + face * 1.7
        lights.box((q.x, q.y, fh1 + 0.5), (2.6, 0.5, 0.7), rotz=rot)
    lights.build("Scoreboard_Lights", MAT["Light_Panel"])
    # 철골 지지 구조
    steel = MeshBuf()
    board_legs(steel, back, right, face, rot, fw, fh0, n=4, brace=lod <= 1)
    if lod <= 1:
        for k in range(-4, 5):
            q = back - face * 1.6 + right * (k * fw / 9)
            steel.box((q.x, q.y, (fh0 + fh1) / 2), (0.35, 0.35, fh1 - fh0), rotz=rot)
    # 뒷면(구장 밖) 광고판: 흰 판 + kt wiz 문자
    bk = back - face * 1.55
    steel.build("Scoreboard_Steel", MAT["Steel_Black"])
    back_panel = MeshBuf()
    back_panel.box((bk.x, bk.y, (fh0 + fh1) / 2), (fw - 1.0, 0.1, fh1 - fh0 - 1.0), rotz=rot)
    back_panel.build("Scoreboard_Back_Panel", MAT["KT_White"])
    wordmark("Scoreboard_Wordmark_Back", FEAT["wordmark"], tuple(bk - face * 0.2 + Vector((0, 0, (fh0 + fh1) / 2))),
             math.atan2(-face.x, face.y), 7.5, extrude=0.2, mat=MAT["KT_Red"])
    return build_sub_boards(lod, c, face, right)


def build_sub_boards(lod, c, face, right):
    # 우측 보조 전광판 (세로형, 빨강·검정)
    ss = FEAT["sub_scoreboard"]
    c2, f2, r2, rot2 = board_frame_at(ss["phi_deg"], ss["gap_behind_fence_m"])
    screen_quad("LED_Sub", c2, r2, ss["width_m"], ss["bottom_m"], ss["height_m"], MAT["LED_Sub"])
    b2 = c2 - f2 * 1.0
    sub = MeshBuf()
    sub.box((b2.x, b2.y, ss["bottom_m"] + ss["height_m"] / 2 - 0.6), (ss["width_m"] + 1.4, 1.8, ss["height_m"] + 3.0), rotz=rot2)
    sub.build("LED_Sub_Frame", MAT["Scoreboard_Frame"])
    sub_red = MeshBuf()
    q = c2 + f2 * 0.15
    sub_red.box((q.x, q.y, ss["bottom_m"] - 1.6), (ss["width_m"] + 1.4, 0.4, 2.4), rotz=rot2)
    sub_red.build("LED_Sub_Red", MAT["KT_Red"])
    sub_legs = MeshBuf()
    board_legs(sub_legs, b2, r2, f2, rot2, ss["width_m"], ss["bottom_m"] - 2.0, n=2, brace=False)
    sub_legs.build("LED_Sub_Steel", MAT["Steel_Black"])

    # 중앙 백스크린 위 가로형 보조 광고판
    cb = FEAT["center_board"]
    c3, f3, r3, rot3 = board_frame_at(cb["phi_deg"], cb["gap_behind_fence_m"])
    screen_quad("AdBoard_Center", c3, r3, cb["width_m"], cb["bottom_m"], cb["height_m"], MAT["AdBoards"], ad_uv(1))
    if MAT.get("Center_Board_Frame_Photo"):
        # 사용자 제공 철골 전광판 프레임(정면): 화면 영역(가로 10~90.5% · 세로 15.5~53.5%, 추정)을 광고판과 맞춤
        sx0, sy0, sx1, sy1 = cb.get("frame_photo_screen", [0.10, 0.155, 0.905, 0.535])
        Wf, Hf = cb["width_m"] / (sx1 - sx0), cb["height_m"] / (sy1 - sy0)
        fc = c3 - f3 * 0.06 + r3 * ((0.5 - (sx0 + sx1) / 2) * Wf)
        screen_quad("Center_Board_Frame_Front", fc, r3, Wf, cb["bottom_m"] - (1 - sy1) * Hf, Hf, MAT["Center_Board_Frame_Photo"])
        return {"center": c, "face": face, "right": right}
    b3 = c3 - f3 * 0.7
    cfr = MeshBuf()
    cfr.box((b3.x, b3.y, cb["bottom_m"] + cb["height_m"] / 2), (cb["width_m"] + 1.0, 1.2, cb["height_m"] + 1.0), rotz=rot3)
    board_legs(cfr, b3, r3, f3, rot3, cb["width_m"], cb["bottom_m"] - 0.5, n=3, brace=False)
    cfr.build("Center_Board_Frame", MAT["Scoreboard_Frame"])
    return {"center": c, "face": face, "right": right}


def build_outfield(lod, bowl):
    step = {0: 0.5, 1: 1.0, 2: 2.5}[lod]
    phis = frange(-45.0, 45.0, step)
    pts = path_points(phis, fence_r)

    # 곡선 담장 (검은 보호 패드 4m) + 노란 홈런 라인
    sweep("Fence", pts, [(0.0, 0.0), (0.0, FENCE_H), (0.45, FENCE_H), (0.45, 0.0)], MAT["Padding"],
          u_tile=6.0, v_tile=FENCE_H, closed_profile=False)
    sweep("Fence_Cap", pts, [(-0.02, FENCE_H - 0.1), (-0.02, FENCE_H), (0.47, FENCE_H)], MAT["Foul_Pole"])

    # 외야 펜스 기업 광고판 (구역별 칸) — 백스크린 제외
    be = V(FEAT["batters_eye_phi_deg"])
    slots = AD_COLS * AD_ROWS
    ad_i = 0
    for run in split_runs(phis, lambda p: not (be[0] <= p <= be[1])):
        rp = path_points(run, fence_r)
        # 광고판은 곡선 담장을 따라 4칸으로 휘게 (평면 판이면 오목한 구간에서 담장에 묻힘)
        smp = resample(rp, 9.2 / 4)
        z0, z1 = 0.5, FENCE_H - 0.35
        for bi in range(0, len(smp) - 4, 4):
            seg = smp[bi:bi + 5]
            u0, v0, u1, v1 = ad_uv(ad_i % slots)
            buf = MeshBuf()
            vs, uvs = [], []
            for k, (p, tg, s) in enumerate(seg):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                q = p - n * 0.04
                # 판 사이 0.2m 틈: 양 끝을 살짝 안쪽으로
                if k == 0:
                    q = q + tg * 0.1
                elif k == 4:
                    q = q - tg * 0.1
                u = u0 + (u1 - u0) * k / 4
                vs += [Vector((q.x, q.y, z0)), Vector((q.x, q.y, z1))]
                uvs += [(u, v0), (u, v1)]
            faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(4)]
            buf.add(vs, faces, uvs)
            buf.build(f"AdBoard_{ad_i:02d}", MAT["AdBoards"])
            ad_i += 1

    # 노란 파울 폴대
    poles = MeshBuf()
    for sg in (45, -45):
        p = pos(sg, fence_r(sg) + 0.6)
        poles.box((p.x, p.y, 14), (0.4, 0.4, 28))
        q = pos(sg + (-0.6 if sg > 0 else 0.6), fence_r(sg) + 0.6)
        poles.box((q.x, q.y, 16), (0.05, 0.05, 22))
    poles.build("Foul_Poles", MAT["Foul_Pole"])

    # 백스크린 (검정)
    bp = path_points(frange(be[0], be[1], step), fence_r)
    sweep("Batters_Eye", bp, [(0.5, 0.0), (0.5, 6.0), (4.0, 6.0), (4.0, 0.0)], MAT["Padding"])

    groups = []
    o_rows = V(FEAT["outfield_rows"])
    # 좌측~좌중간 외야석 (회색·빨강 좌석) · 우측 폴 쪽 작은 외야석
    for gi, (rng_, rows) in enumerate(((V(FEAT["outfield_stands_phi_deg"]), o_rows), (V(FEAT["outfield_stands_rf_phi_deg"]), max(6, o_rows - 5)))):
        run = [p for p in frange(rng_[0], rng_[1], step) if not (be[0] - 0.5 <= p <= be[1] + 0.5)]
        if len(run) < 2:
            continue
        rp = path_points(run, fence_r)
        prof, orows, back_d, top_h = stand_profile(rows, FENCE_H + 0.3, rise=0.45)
        sweep(f"Tier_Outfield_{gi}", rp, prof, MAT["Seat_Row_Gray"] if lod >= 1 else MAT["Concrete_Dark"],
              u_tile=SEAT_U if lod >= 1 else 4.0, v_tile=1.3 * (SEAT_ROWS if lod >= 1 else 1))
        if lod <= 1:
            sweep(f"Rail_Outfield_{gi}", rp, [(0.3, FENCE_H + 1.25), (0.36, FENCE_H + 1.25), (0.36, FENCE_H + 1.3), (0.3, FENCE_H + 1.3)],
                  MAT["Metal"], closed_profile=True)
        sweep(f"Facade_Glow_O{gi}", rp, [(back_d + 0.06, top_h + 0.8), (back_d + 0.06, top_h + 1.5)], MAT["Facade_Glow"], u_tile=4.0, v_tile=0.7)
        groups.append((rp, orows, back_d, top_h))
    lf_back, lf_top = groups[0][2], groups[0][3]

    # 외야 테이블석 (좌중간 앞쪽 3열)
    ot = V(FEAT["outfield_tables_phi_deg"])
    tb, tch = MeshBuf(), MeshBuf()
    for rp, orows, _, _ in groups:
        normals = miter_normals(rp)
        for deck, d, hh, dep in orows[:3]:
            off = [rp[i] + normals[i] * (d + dep * 0.45) for i in range(len(rp))]
            for p, tg, s in resample(off, 1.8):
                if not (ot[0] <= phi_of(p.x, p.y) <= ot[1]):
                    continue
                rot = math.atan2(tg.y, tg.x)
                tb.box((p.x, p.y, hh + 0.72), (1.3, 0.5, 0.05), rotz=rot)
                tb.box((p.x, p.y, hh + 0.36), (0.08, 0.08, 0.72), rotz=rot)
                for side in (-0.4, 0.4):
                    q = p + tg * side
                    tch.box((q.x, q.y, hh + 0.45), (0.42, 0.42, 0.06), rotz=rot)
    tb.build("Outfield_Tables", MAT["Wood_Table"])
    tch.build("Outfield_Table_Chairs", MAT["Seat_Red"])

    # 위즈 캠핑존 (좌측 외야석 뒤 잔디 데크 + 텐트)
    cz = V(FEAT["camping_phi_deg"])
    cpth = path_points(frange(cz[0], cz[1], step), fence_r)
    sweep("Wiz_Camping_Deck", cpth, [(lf_back, lf_top + 0.2), (lf_back + 10.0, lf_top + 0.2), (lf_back + 10.0, 0.0)], MAT["Lawn"],
          u_tile=2.4, v_tile=2.4)
    tents = MeshBuf()
    for p, tg, s in resample(cpth, 4.2):
        n = Vector((tg.y, -tg.x, 0))
        if n.dot(Vector((p.x, p.y, 0))) < 0:
            n = -n
        q = p + n * (lf_back + 5.0)
        base = lf_top + 0.2
        hw = 1.5
        vs = [q + Vector((0, 0, base + 2.3))]
        for j in range(4):
            a = math.atan2(tg.y, tg.x) + math.pi / 4 + j * math.pi / 2
            vs.append(q + Vector((math.cos(a) * hw * 1.41, math.sin(a) * hw * 1.41, base)))
        tents.add(vs, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1)])
    tents.build("Wiz_Camping_Tents", MAT["Tent"])

    # 외야 하이파이브존 (좌중간 담장 뒤 통로 · 난간)
    hz = V(FEAT["highfive_phi_deg"])
    hpth = path_points(frange(hz[0], hz[1], step), fence_r)
    sweep("HighFive_Zone", hpth, [(0.45, 1.2), (4.5, 1.2), (4.5, 0.0)], MAT["Concrete"], u_tile=3.0, v_tile=3.0)
    if lod <= 1:
        sweep("HighFive_Rail", hpth, [(0.5, FENCE_H), (0.5, FENCE_H + 1.1)], MAT["Net"], u_tile=2.0, v_tile=1.1)

    # 외야 테라스 (중앙 우측 담장 뒤 데크 + 난간 + 테이블)
    tz = V(FEAT["terrace_phi_deg"])
    tpth = path_points(frange(tz[0], tz[1], step), fence_r)
    sweep("Outfield_Terrace", tpth, [(0.45, FENCE_H + 0.2), (7.0, FENCE_H + 0.2), (7.0, 0.0)], MAT["Wood_Table"], u_tile=2.0, v_tile=2.0)
    if lod <= 1:
        sweep("Outfield_Terrace_Rail", tpth, [(0.5, FENCE_H + 0.2), (0.5, FENCE_H + 1.3)], MAT["Glass"], u_tile=2.0, v_tile=1.1)
    tt = MeshBuf()
    for p, tg, s in resample(tpth, 2.6):
        n = Vector((tg.y, -tg.x, 0))
        if n.dot(Vector((p.x, p.y, 0))) < 0:
            n = -n
        q = p + n * 3.8
        tt.box((q.x, q.y, FENCE_H + 0.95), (1.1, 0.7, 0.05), rotz=math.atan2(tg.y, tg.x))
        tt.box((q.x, q.y, FENCE_H + 0.55), (0.08, 0.08, 0.75))
    tt.build("Outfield_Terrace_Tables", MAT["Steel_Black"])

    # 외야 스포츠펍 (우측 폴 쪽 외야석 뒤 2층 유리 건물)
    sp = V(FEAT["sports_pub_phi_deg"])
    rf_back, rf_top = (groups[1][2], groups[1][3]) if len(groups) > 1 else (lf_back, lf_top)
    spth = path_points(frange(sp[0], sp[1], step), fence_r)
    sweep("Sports_Pub", spth, [(rf_back, 0.0), (rf_back, rf_top + 6.5), (rf_back + 11.0, rf_top + 6.5), (rf_back + 11.0, 0.0)],
          MAT["Interior"], closed_profile=False)
    sweep("Sports_Pub_Glass", spth, [(rf_back - 0.1, rf_top + 0.6), (rf_back - 0.1, rf_top + 6.0)], MAT["Glass"], u_tile=3.0, v_tile=5.4)
    sweep("Sports_Pub_Sign", spth, [(rf_back - 0.15, rf_top + 6.0), (rf_back - 0.15, rf_top + 7.0)], MAT["KT_Red"])

    # 홈·원정 불펜 (우중간 담장 뒤)
    bpr = V(FEAT["bullpen_phi_deg"])
    bpp = path_points(frange(bpr[0], bpr[1], step), fence_r)
    sweep("Bullpen_Floor", bpp, [(0.45, 0.02), (13.0, 0.02)], MAT["Dirt"], u_tile=3.0, v_tile=3.0)
    sweep("Bullpen_Back", bpp, [(13.0, 0.0), (13.0, FENCE_H + 0.5)], MAT["Padding"])
    mounds, marks = MeshBuf(), MeshBuf()
    for k, (p, tg, s) in enumerate(resample(bpp, 4.5)):
        n = Vector((tg.y, -tg.x, 0))
        if n.dot(Vector((p.x, p.y, 0))) < 0:
            n = -n
        q = p + n * 9.0
        mounds.box((q.x, q.y, 0.12), (2.4, 2.4, 0.25))
        marks.box((q.x, q.y, 0.27), (0.61, 0.15, 0.03), rotz=math.atan2(tg.y, tg.x))
    mounds.build("Bullpen_Mounds", MAT["Dirt"])
    marks.build("Bullpen_Rubbers", MAT["Chalk"])
    if lod <= 1:
        sweep("Bullpen_Net", bpp, [(0.2, FENCE_H), (0.2, FENCE_H + 2.5)], MAT["Net"], u_tile=2.0, v_tile=2.0)

    sb = build_scoreboard(lod, FEAT["scoreboard"])
    return {"outfield_groups": [(g[0], g[1]) for g in groups], "lawn_back": lf_back, "scoreboard": sb}


def outfield_seat_positions(of):
    out = []
    ot = V(FEAT["outfield_tables_phi_deg"])
    for pts, rows in of["outfield_groups"]:
        normals = miter_normals(pts)
        for ri, (deck, d, hh, dep) in enumerate(rows):
            off = [pts[i] + normals[i] * (d + dep * 0.55) for i in range(len(pts))]
            for p, tg, s in resample(off, BOWL["seat_pitch_m"]):
                if (s % V(BOWL["aisle_every_m"])) < BOWL["aisle_width_m"]:
                    continue
                if ri < 3 and ot[0] <= phi_of(p.x, p.y) <= ot[1]:
                    continue  # 외야 테이블석 자리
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
    # 더그아웃 (홈 = 3루, 추정) + 선수 출입 터널
    home_side = V(FEAT["home_dugout_side"])
    dc = V(FEAT["dugout_center_from_home_m"])
    dl = V(FEAT["dugout_length_m"])
    dug = MeshBuf()
    trim_home, trim_away = MeshBuf(), MeshBuf()
    tunnel = MeshBuf()
    for side in (1, -1):  # +1 = 1루
        line = Vector((side * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((side * math.sqrt(0.5), -math.sqrt(0.5), 0))  # 파울 지역 쪽
        c = line * dc + perp * (FOUL_W - 1.3)
        rot = math.atan2(line.y, line.x)
        dug.box((c.x, c.y, -0.5), (dl, 2.6, 0.1), rotz=rot)
        dug.box((c.x + perp.x * 1.3, c.y + perp.y * 1.3, 0.3), (dl, 0.2, 1.7), rotz=rot)
        dug.box((c.x, c.y, 1.25), (dl + 0.4, 2.9, 0.18), rotz=rot)
        for e in (-1, 1):
            q = c + line * (e * dl / 2)
            dug.box((q.x, q.y, 0.35), (0.2, 2.6, 1.8), rotz=rot)
        bench = c + perp * 0.8
        dug.box((bench.x, bench.y, -0.05), (dl - 1.0, 0.45, 0.5), rotz=rot)
        is_home = (side == 1 and home_side == "1B") or (side == -1 and home_side == "3B")
        tb = trim_home if is_home else trim_away
        tb.box((c.x - perp.x * 1.4, c.y - perp.y * 1.4, 1.2), (dl + 0.4, 0.06, 0.25), rotz=rot)
        t0 = c - line * (dl / 2 - 1.5) + perp * 1.6
        tunnel.box((t0.x, t0.y, 0.6), (2.6, 3.0, 2.4), rotz=rot)
    dug.build("Dugouts", MAT["Concrete_Dark"])
    trim_home.build("Dugout_Home_Trim", MAT["KT_Red"])
    trim_away.build("Dugout_Away_Trim", MAT["KT_White"])
    tunnel.build("Player_Tunnels", MAT["Interior"])

    # 응원단상 (홈 응원석 3루 측)
    sd = V(FEAT["cheer_stage_from_home_m"])
    sgn = 1 if FEAT["cheer_stage_side"] == "1B" else -1
    line = Vector((sgn * math.sqrt(0.5), math.sqrt(0.5), 0))
    perp = Vector((sgn * math.sqrt(0.5), -math.sqrt(0.5), 0))
    st = line * sd + perp * (FOUL_W + 2.2)
    stage = MeshBuf()
    stage.box((st.x, st.y, 2.4), (8.0, 3.2, 0.3), rotz=math.atan2(line.y, line.x))
    for e in (-3.5, 3.5):
        q = st + line * e
        stage.box((q.x, q.y, 1.2), (0.3, 0.3, 2.4), rotz=math.atan2(line.y, line.x))
    stage.build("Cheer_Stage", MAT["KT_Red"])

    # 익사이팅석 (파울라인 옆 그라운드 높이, 담장 앞 3열 + 보호망)
    ex = V(FEAT["exciting_phi_abs_deg"])
    exs = MeshBuf()
    for s_ in (1, -1):
        run = [p for p in bowl.phis if ex[0] <= abs(p) <= ex[1] and (p > 0) == (s_ > 0)]
        if len(run) < 2:
            continue
        rp = path_points(run, boundary)
        sweep(f"Exciting_Seats_{'1B' if s_ > 0 else '3B'}", rp,
              [(-3.2, 0.0), (-3.2, 0.35), (-2.2, 0.35), (-2.2, 0.7), (-1.2, 0.7), (-1.2, 1.05), (-0.1, 1.05)],
              MAT["Seat_Row"] if lod >= 1 else MAT["Concrete_Dark"], u_tile=SEAT_U, v_tile=1.35 * SEAT_ROWS)
        if lod <= 1:
            sweep(f"Exciting_Net_{'1B' if s_ > 0 else '3B'}", rp, [(-3.4, 0.0), (-3.4, 3.2)], MAT["Net"], u_tile=2.0, v_tile=2.0)
        if lod == 0:
            for p, tg, s in resample(rp, 0.6):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                rot = math.atan2(tg.y, tg.x)
                for k, (d, h) in enumerate(((-2.7, 0.35), (-1.7, 0.7), (-0.6, 1.05))):
                    q = p + n * d
                    exs.box((q.x, q.y, h + 0.43), (0.44, 0.4, 0.06), rotz=rot)
                    b_ = p + n * (d + 0.2)
                    exs.box((b_.x, b_.y, h + 0.68), (0.44, 0.05, 0.45), rotz=rot)
    exs.build("Exciting_Chairs", MAT["Seat_Red"])

    # 백네트 · 내야 관중 보호망
    if lod <= 1:
        phis = bowl.phis
        for i, run in enumerate(split_runs(phis, lambda p: abs(p) >= 150)):
            sweep(f"Backnet_{i}", path_points(run, boundary), [(-0.3, V(BOWL["lower_start_height_m"])), (-0.3, 9.5)],
                  MAT["Net"], u_tile=2.0, v_tile=2.0)
        for i, run in enumerate(split_runs(phis, lambda p: 70 <= abs(p) < 150)):
            sweep(f"Netting_{i}", path_points(run, boundary), [(-0.3, V(BOWL["lower_start_height_m"])), (-0.3, 5.2)],
                  MAT["Net"], u_tile=2.0, v_tile=2.0)
        poles = MeshBuf()
        for run in split_runs(phis, lambda p: abs(p) >= 70):
            for p, tg, s in resample(path_points(run, boundary), 9.0):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                q = p - n * 0.3
                hh = 9.5 if abs(phi_of(p.x, p.y)) >= 150 else 5.2
                poles.box((q.x, q.y, hh / 2), (0.12, 0.12, hh))
        poles.build("Net_Poles", MAT["Metal_Dark"])

    # 대형 조명탑: 지붕 위 격자탑 + 외야 원기둥형
    roof_h, span = bowl.roof
    towers, panels = MeshBuf(), MeshBuf()
    for ph in V(FEAT["roof_light_towers_phi_deg"]):
        r = boundary(ph) + bowl.upper[1] - 3.0
        p = pos(ph, r)
        rot = math.radians(-ph)
        base = roof_h + 1.4
        for sx in (-2.0, 2.0):
            for sy in (-1.1, 1.1):
                q = p + Vector((math.cos(rot) * sx - math.sin(rot) * sy, math.sin(rot) * sx + math.cos(rot) * sy, 0))
                towers.box((q.x, q.y, base + 8), (0.35, 0.35, 16), rotz=rot)
        for dz in (4.0, 8.0, 12.0):
            towers.box((p.x, p.y, base + dz), (4.4, 2.6, 0.25), rotz=rot)
        towers.box((p.x, p.y, base + 17.5), (11.0, 1.0, 4.4), rotz=rot)
        face = -pos(ph, 1.0)
        q = p + face * 0.6
        panels.box((q.x, q.y, base + 17.5), (10.4, 0.2, 3.8), rotz=rot)
    for ph in V(FEAT["outfield_light_poles_phi_deg"]):
        p = pos(ph, fence_r(ph) + of["lawn_back"] + 8)
        rot = math.radians(-ph)
        seg = 10
        for j in range(seg):
            a = 2 * math.pi * j / seg
            q = p + Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, 0))
            towers.box((q.x, q.y, 24), (0.6, 0.6, 48), rotz=a)
        towers.box((p.x, p.y, 50), (12.0, 1.2, 5.6), rotz=rot)
        face = -pos(ph, 1.0)
        q = p + face * 0.7
        panels.box((q.x, q.y, 50), (11.4, 0.2, 5.0), rotz=rot)
    towers.build("Light_Towers", MAT["Metal"])
    panels.build("Light_Tower_Panels", MAT["Light_Panel"])

    # 그라운드 데칼: 홈 원형 흙 둘레 링 로고 + 홈 뒤 kt wiz 문자 + 1·3루 스폰서
    rr = V(FLD["home_dirt_radius_m"]) / 0.84
    ring = MeshBuf()
    ring.add([Vector((rr, 0.3 - rr, 0.02)), Vector((-rr, 0.3 - rr, 0.02)), Vector((-rr, 0.3 + rr, 0.02)), Vector((rr, 0.3 + rr, 0.02))],
             [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
    ring.build("Decal_Ring", MAT["Ground_Logo"])
    wordmark("Decal_Logo", FEAT["wordmark"], (0, -11.2, 0.03), math.pi, 2.6, extrude=0.0, mat=MAT["KT_White"], rx=0.0)
    for s_, slot, nm in ((1, 2, "1B"), (-1, 3, "3B")):
        line = Vector((s_ * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((s_ * math.sqrt(0.5), -math.sqrt(0.5), 0))
        c = line * 20.0 + perp * 7.5
        rot = math.atan2(line.y, line.x)
        L, Wd = 9.0, 2.2
        corners = [c - line * (L / 2) - perp * (Wd / 2), c + line * (L / 2) - perp * (Wd / 2),
                   c + line * (L / 2) + perp * (Wd / 2), c - line * (L / 2) + perp * (Wd / 2)]
        u0, v0, u1, v1 = ad_uv(slot)
        dec = MeshBuf()
        vs = [Vector((q.x, q.y, 0.025)) for q in corners]
        uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)] if s_ < 0 else [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]  # 1루: 거울상 방지 (글자 위쪽 = 진행 방향의 왼쪽)
        dec.add(vs, [(0, 1, 2, 3)] if s_ > 0 else [(0, 3, 2, 1)], uv)
        dec.build(f"Decal_Sponsor_{nm}", MAT["AdBoards"])

    # 홈 뒤 외벽 이름
    back = pos(180, bowl.upper[1] + boundary(180) + 0.9)
    wordmark("Wordmark_Backstop", "KT WIZ PARK", (back.x, back.y, bowl.upper[2] + 1.2), math.pi, 1.6, mat=MAT["KT_Red"])

    # 태양광 패널 (1루 측 외부 주차장 지붕)
    sa = FEAT["solar_panel_area"]
    sol, deck = MeshBuf(), MeshBuf()
    for ph in frange(sa["phi_deg"][0], sa["phi_deg"][1], 2.0 if lod <= 1 else 5.0):
        base_r = boundary(ph) + bowl.upper[1] + sa["behind_m"]
        for k in range(4):
            p = pos(ph, base_r + k * 5.5)
            rot = math.radians(-ph)
            deck.box((p.x, p.y, 3.0), (4.2, 5.0, 0.3), rotz=rot)
            M = Matrix.Translation(Vector((p.x, p.y, 3.9))) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Rotation(math.radians(18), 4, "X")
            tmp = MeshBuf()
            tmp.box((0, 0, 0), (4.0, 4.6, 0.08))
            sol.add([M @ v for v in tmp.v], tmp.f, [(u * 0.25, v_ * 0.25) for (u, v_) in tmp.uv])
            if lod <= 1:
                deck.box((p.x, p.y, 1.5), (0.3, 0.3, 3.0), rotz=rot)
    deck.build("Solar_Deck", MAT["Concrete"], coll="Exterior")
    sol.build("Solar_Panels", MAT["Solar"], coll="Exterior")


def build_exterior(lod, bowl):
    # 바깥 광장·지면
    g = MeshBuf()
    s = 420
    g.add([Vector((-s, -s + 60, -0.05)), Vector((s, -s + 60, -0.05)), Vector((s, s + 60, -0.05)), Vector((-s, s + 60, -0.05))],
          [(0, 1, 2, 3)], [(0, 0), (s / 4, 0), (s / 4, s / 4), (0, s / 4)])
    g.build("Ground_Plaza", MAT["Ground_Out"], coll="Exterior")
    # 유리 출입구 (내야 외벽 아래)
    gates = MeshBuf()
    for ph in (-150, -110, 180, 110, 150):
        r = boundary(ph) + bowl.d_club + 0.75
        p = pos(ph, r)
        gates.box((p.x, p.y, 2.4), (9.0, 0.3, 4.8), rotz=math.radians(-ph))
    gates.build("Gate_Glass", MAT["Gate_Glass"], coll="Exterior")

    # 경기장 주변 도로 (3루 쪽·1루 쪽 대로 + 외야 뒤 도로) · 차선
    roads, lines = MeshBuf(), MeshBuf()
    specs = [(Vector((-118, -40, 0)), Vector((0.42, 0.91, 0)), 520, 22),
             (Vector((112, -30, 0)), Vector((-0.38, 0.92, 0)), 520, 22),
             (Vector((0, 196, 0)), Vector((1, 0, 0)), 560, 16)]
    for c, d, L, W in specs:
        d = d.normalized()
        rot = math.atan2(d.y, d.x)
        roads.box((c.x, c.y, -0.02), (L, W, 0.04), rotz=rot)
        if lod <= 1:
            for t in frange(-L / 2 + 4, L / 2 - 4, 9.0):
                q = c + d * t
                lines.box((q.x, q.y, 0.01), (4.0, 0.25, 0.02), rotz=rot)
    roads.build("Roads", MAT["Asphalt"], coll="Exterior")
    lines.build("Road_Lines", MAT["Road_Line"], coll="Exterior")

    # 주차장 (1루 쪽·외야 뒤) + 주차선
    lots, plines = MeshBuf(), MeshBuf()
    for (cx, cy, w, h) in ((78, 150, 70, 40), (-70, 165, 60, 34), (95, 60, 34, 70)):
        lots.box((cx, cy, -0.01), (w, h, 0.03))
        if lod <= 1:
            for x in frange(cx - w / 2 + 2, cx + w / 2 - 2, 2.6):
                plines.box((x, cy - h / 4, 0.01), (0.12, 5.0, 0.02))
                plines.box((x, cy + h / 4, 0.01), (0.12, 5.0, 0.02))
    lots.build("Parking_Lots", MAT["Asphalt"], coll="Exterior")
    plines.build("Parking_Lines", MAT["Road_Line"], coll="Exterior")

    # 수원종합운동장 주경기장 (좌측 바깥 타원형 경기장)
    ms = EXT["main_stadium"]
    mc = pos(ms["phi_deg"], ms["distance_m"])
    rx, ry, hgt = ms["radius_x_m"], ms["radius_y_m"], ms["height_m"]
    seg = 64 if lod <= 1 else 28
    mv, mf = [], []
    rings = [(0.62, 1.5), (0.62, 3.0), (1.0, hgt), (1.03, hgt), (1.03, 0.0)]
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for (k, z) in rings:
            mv.append(Vector((mc.x + math.cos(a) * rx * k, mc.y + math.sin(a) * ry * k, z)))
    m = len(rings)
    for i in range(seg):
        i2 = (i + 1) % seg
        for j in range(m - 1):
            mf.append((i * m + j, i2 * m + j, i2 * m + j + 1, i * m + j + 1))
    make_obj("Suwon_Main_Stadium", mv, mf, mat=MAT["Concrete"], uvs=[(v.x / 6, v.z / 6) for v in mv], coll="Exterior")
    inner = MeshBuf()
    inner.add([Vector((mc.x + math.cos(2 * math.pi * i / seg) * rx * 0.62, mc.y + math.sin(2 * math.pi * i / seg) * ry * 0.62, 1.4)) for i in range(seg)],
              [tuple(range(seg))])
    inner.build("Suwon_Main_Stadium_Field", MAT["Lawn"], coll="Exterior")
    mt = MeshBuf()
    for a in (0.6, 2.5, 3.8, 5.7):
        q = Vector((mc.x + math.cos(a) * rx * 1.12, mc.y + math.sin(a) * ry * 1.12, 0))
        mt.box((q.x, q.y, 22), (1.6, 1.6, 44))
        mt.box((q.x, q.y, 45), (7.0, 1.2, 4.0), rotz=a)
    mt.build("Suwon_Main_Stadium_Lights", MAT["Metal"], coll="Exterior")

    # 수원실내체육관 돔 (중견수 우측 바깥)
    dg = EXT["dome_gym"]
    dc_ = pos(dg["phi_deg"], dg["distance_m"])
    R, H = dg["radius_m"], dg["height_m"]
    seg, rings_n = (40, 10) if lod <= 1 else (20, 5)
    dv, df = [], []
    for r_i in range(rings_n + 1):
        el = (math.pi / 2) * r_i / rings_n
        for i in range(seg):
            a = 2 * math.pi * i / seg
            dv.append(Vector((dc_.x + math.cos(a) * math.cos(el) * R, dc_.y + math.sin(a) * math.cos(el) * R, 6.0 + math.sin(el) * (H - 6.0))))
    for r_i in range(rings_n):
        for i in range(seg):
            i2 = (i + 1) % seg
            df.append((r_i * seg + i, r_i * seg + i2, (r_i + 1) * seg + i2, (r_i + 1) * seg + i))
    make_obj("Suwon_Dome_Gym", dv, df, mat=MAT["Roof_White"], uvs=[(v.x / 8, v.y / 8) for v in dv], coll="Exterior")
    wall = MeshBuf()
    wv = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        wv += [Vector((dc_.x + math.cos(a) * R, dc_.y + math.sin(a) * R, 0)), Vector((dc_.x + math.cos(a) * R, dc_.y + math.sin(a) * R, 6.0))]
    wall.add(wv, [(2 * i, 2 * ((i + 1) % seg), 2 * ((i + 1) % seg) + 1, 2 * i + 1) for i in range(seg)])
    wall.build("Suwon_Dome_Gym_Wall", MAT["Facade_Panel"], coll="Exterior")

    # 수원 도심 아파트 단지 (원거리 저폴리 박스)
    rng = random.Random(11)
    apts = MeshBuf()
    lo, hi = V(EXT["apartment_ring_m"])
    n_apt = {0: 70, 1: 40, 2: 16}[lod]
    k = 0
    tries = 0
    while k < n_apt and tries < 2000:
        tries += 1
        ph = rng.uniform(-150, 150)
        r = rng.uniform(lo, hi)
        p = pos(ph, r)
        if (p - mc).length < rx + 45 or (p - dc_).length < R + 40:
            continue
        w_, d_, h_ = rng.uniform(28, 46), rng.uniform(12, 16), rng.uniform(38, 92)
        rot = math.radians(-ph + rng.choice([0, 90]) + rng.uniform(-8, 8))
        apts.box((p.x, p.y, h_ / 2), (w_, d_, h_), rotz=rot, uv_scale=16.0)
        k += 1
    apts.build("City_Apartments", MAT["Apartment"], coll="Exterior")

    # 가로수·녹지 (도로를 따라)
    if lod <= 1:
        trees, trunks = MeshBuf(), MeshBuf()
        for c, d, L, W in specs:
            d = d.normalized()
            nrm = Vector((-d.y, d.x, 0))
            for t in frange(-L / 2 + 6, L / 2 - 6, 11.0 if lod == 0 else 20.0):
                for sgn in (-1, 1):
                    p = c + d * t + nrm * (sgn * (W / 2 + 3.0))
                    if (p - mc).length < rx + 8 or (p - dc_).length < R + 6 or p.length < 150:
                        continue
                    hgt = rng.uniform(7, 11)
                    rad = hgt * 0.32
                    vs = [p + Vector((0, 0, hgt))]
                    for j in range(6):
                        a = 2 * math.pi * j / 6
                        vs.append(p + Vector((math.cos(a) * rad, math.sin(a) * rad, hgt * 0.35)))
                    trees.add(vs, [(0, 1 + j, 1 + (j + 1) % 6) for j in range(6)] + [tuple(1 + j for j in range(5, -1, -1))])
                    trunks.box((p.x, p.y, hgt * 0.18), (0.35, 0.35, hgt * 0.36))
        trees.build("Street_Trees", MAT["Tree_Leaf"], coll="Exterior")
        trunks.build("Street_Tree_Trunks", MAT["Tree_Trunk"], coll="Exterior")

    # 원거리 도심 배경 (투명 하늘 + 아파트 실루엣 원통)
    if MAT.get("City_Backdrop"):
        bpth = [pos(ph, 640.0) for ph in frange(-170.0, 170.0, 4.0)]
        sweep("City_Backdrop", bpth, [(0.0, 0.0), (0.0, 120.0)], MAT["City_Backdrop"], coll="Exterior", u_tile=480.0, v_tile=120.0)


# ─────────────────────────────── 관중 이미지 (3D 관중 모델 렌더) ───────────────────────────────
CROWD_TWO_ROWS = False


def render_crowd_images(out_dir):
    """kt_crowd_01/02.png — 관중 3D 모델을 정면에서 렌더한 투명 배경 이미지.
    crowd/crowd_kt.glb (KT 응원 관중 모델, 2열)가 있으면 그것을 두 각도로, 없으면 게임 기본 관중 모델 crowd_a/b.glb"""
    global CROWD_TWO_ROWS
    src = ARGS["crowd_models"] or os.path.join(HERE, "..", "..", "public", "live3d", "models")
    imgs = []
    own = os.path.join(HERE, "crowd", "crowd_kt.glb")
    if os.path.exists(own):
        src = os.path.dirname(own)
        jobs = [("crowd_kt.glb", 0.0), ("crowd_kt.glb", 14.0)]
        CROWD_TWO_ROWS = True
    else:
        jobs = [("crowd_a.glb", 0.0), ("crowd_b.glb", 0.0)]
    for i, (f, yaw_deg) in enumerate(jobs):
        path = os.path.join(src, f)
        target = os.path.join(TEX_DIR, f"kt_crowd_{i + 1:02d}.png")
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
            imgs.append(load_image(target, f"kt_crowd_{i + 1:02d}"))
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
    fl = bpy.data.materials.get("Facade_Glow")
    if fl:
        b_ = next(n for n in fl.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b_.inputs["Emission Strength"].default_value = 6.0 if night else 1.5
        bg.inputs["Strength"].default_value = 0.25 if night else 1.0
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 0.25 if night else 4.2
    sun.data.angle = math.radians(1.5)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-140))
    sc.collection.objects.link(sun)
    if night:
        for ph in V(FEAT["outfield_light_poles_phi_deg"]) + V(FEAT["roof_light_towers_phi_deg"]):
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
    "01_top_aerial": {"loc": (0, 52, 330), "target": (0, 52, 0), "ortho": 300, "lens": None},
    "02_full_view": {"loc": (150, 230, 120), "target": (0, 30, 0), "lens": 26},
    "03_pitcher_broadcast": {"loc": (2.2, 128.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "04_behind_home": {"loc": (0, -30.0, 21.0), "target": (0, 60, 0), "lens": 22},
    "05_outfield_stands": {"loc": (40, 20, 14), "target": (-40, 105, 8), "lens": 22},
    "06_night_game": {"loc": (-140, -140, 105), "target": (0, 50, 0), "lens": 26},
}
# 방송 카메라 (게임 연동용 좌표만 기록 — 렌더는 위 6종)
BROADCAST_CAMERAS = {
    "pitcher_broadcast_cf": {"loc": (2.2, 128.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "behind_home": {"loc": (0, -26.0, 6.0), "target": (0, 30, 1.0), "lens": 40},
    "first_base_side": {"loc": (38, 6, 9), "target": (-6, 22, 1), "lens": 45},
    "third_base_side": {"loc": (-38, 6, 9), "target": (6, 22, 1), "lens": 45},
    "infield_wide": {"loc": (0, -40, 30), "target": (0, 25, 0), "lens": 30},
    "outfield_tracking": {"loc": (0, -18, 22), "target": (0, 90, 4), "lens": 35},
    "homerun_tracking": {"loc": (0, -26, 34), "target": (0, 115, 10), "lens": 28},
    "aerial": {"loc": (0, 52, 260), "target": (0, 52, 0), "lens": 24},
    "pregame_overview": {"loc": (150, 230, 120), "target": (0, 30, 0), "lens": 26},
    "player_closeup": {"loc": (4, -6, 1.7), "target": (0.9, 0, 1.4), "lens": 85},
    "replay_low_1b": {"loc": (26, 30, 1.2), "target": (19.4, 19.4, 0.5), "lens": 70},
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
    data = {"_note": "three.js 좌표 (Y 위, 중견수 = -Z). fov = 세로 화각(도). renders = 미리보기 렌더, broadcast = 방송 카메라",
            "cameras": {}}
    for name, s in list(CAMERAS.items()) + [(k, v) for k, v in BROADCAST_CAMERAS.items()]:
        e = {"position": conv(s["loc"]), "target": conv(s["target"])}
        if s.get("ortho"):
            e["ortho_size"] = s["ortho"]
        else:
            e["fov"] = round(math.degrees(2 * math.atan(36 / 2 / s["lens"] * 9 / 16)), 2)
        data["cameras"][name] = e
    with open(os.path.join(out_dir, "kt_camera_positions.json"), "w", encoding="utf-8") as f:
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
    build_exterior(lod, bowl)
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
        name = OUT_NAME + ".glb" if lod == 0 else f"{OUT_NAME}_lod{lod}.glb"
        summary[f"lod{lod}"] = {"seats": info["seats"], "triangles_without_instances": count_tris(),
                                "crowd_sections": len(info["crowd_sections"])}
        if lod == 0:
            summary["crowd_sections"] = info["crowd_sections"]
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, OUT_NAME + ".blend"), compress=True)
        export_glb(os.path.join(out, name), lod)
        if lod == 0 and ARGS["render"]:
            render_views(out)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, OUT_NAME + ".blend"), compress=True)
    write_camera_json(out)
    with open(os.path.join(out, "build_summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print("[done]", json.dumps({k: v for k, v in summary.items() if k != "crowd_sections"}, ensure_ascii=False))


main()
