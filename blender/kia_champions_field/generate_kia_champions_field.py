"""
KBO GM 2027 — 광주-기아 챔피언스 필드 절차 모델 생성 (Blender Python API)

한화생명 볼파크·삼성 라이온즈 파크·KT 위즈 파크 제작 시스템(기하·좌석 인스턴싱·관중 빌보드·LOD·내보내기)을 바탕으로,
챔피언스 필드만의 구조 — 홈 뒤를 크게 감싸는 5층 상단 관중석과 원호형 지붕(흰 철골 트러스, 지붕 위
GWANGJU KIA · CHAMPIONS FIELD 글자와 태양광 패널, 앞 가장자리 흰 격자 조명), 2025 교체 붉은 좌석,
청록 리본 LED, 좌우 외야 계단식 관중석·잔디 관람석·홈런존, 양쪽 폴 옆 불펜, 중앙 외야 대형 직사각형 전광판
(하부 관리동 · 후면 흰 외장재와 CHAMPIONS FIELD 로고), 중앙 출입구·외부 계단, 광주 도심(하천·대로·
보조 야구장·저층 주택·아파트·무등산 능선) — 를 따로 구현한다.

실행:
  blender -b --python generate_kia_champions_field.py -- --out <출력 폴더> [--textures <잔디·흙 폴더>]
         [--crowd-models <관중 GLB 폴더>] [--no-render] [--lods 0,1,2]

결과:
  kia_champions_field.glb / kia_champions_field_lod1.glb / kia_champions_field_lod2.glb
  kia_champions_field.blend, kia_camera_positions.json, renders/*.png, textures/kia_*.png

좌표: Blender Z 위 · 홈플레이트 꼭짓점 = 원점 · 중견수 = +Y · 1루 = +X (1 단위 = 1m)
      → glTF(Y 위) 내보내기 시 중견수 = -Z, 1루 = +X : 게임 3D 중계 좌표와 같음.

사양 값(좌우 99 · 좌우중간 117 · 중앙 121m · 펜스 3.4m)은 그대로 쓰고,
확인되지 않은 건축 세부 치수는 kia_stadium_config.json 의 estimated=true 항목으로 분리했다.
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
with open(os.path.join(HERE, "kia_stadium_config.json"), encoding="utf-8-sig") as f:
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
OUT_NAME = "kia_champions_field"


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
# 공통 사진 텍스처 (KT 위즈 파크 폴더의 좌석·패딩·지붕 패널·철골 사진을 KIA 색으로 다시 구움)
SHARED_DIR = os.path.join(HERE, "..", "kt_wiz_park", "textures")


def shared_photo(name):
    for ext in (".jpg", ".png"):
        p = os.path.join(SHARED_DIR, name + ext)
        if os.path.exists(p):
            return load_image(p, "shared_" + name)
    return None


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


AD_COLS, AD_ROWS = 4, 4     # 광고 아틀라스 2048×512 (칸 512×128) — textures/ads/ 개별 광고 16장 (게임용 가상 배치)
SEAT_ROWS = 4            # 좌석 열 텍스처 한 장 = 4열
SEAT_U = 4 * 0.55


def ad_uv(slot):
    """광고 아틀라스 칸(0..7)의 (u0, v0, u1, v1)"""
    col, row = slot % AD_COLS, slot // AD_COLS
    return col / AD_COLS, 1 - (row + 1) / AD_ROWS, (col + 1) / AD_COLS, 1 - row / AD_ROWS


def tex_ads_photo():
    """textures/ads/ 에 구장 광고 이미지가 있으면 2048×512 아틀라스 (4열 × 4행, 칸 512×128)"""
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
    return save_image("kia_ad_atlas", atlas)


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
    """광고 이미지가 없을 때의 대체 아틀라스 (상표 없는 색 문양) + 칸별 kia_ad_XX.png"""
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
        save_image(f"kia_ad_{s + 1:02d}", blk)
    return save_image("kia_ad_atlas", atlas)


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
    return save_image("kia_led_main", c)


SEG7 = {"0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg",
        "7": "abc", "8": "abcdefg", "9": "abcdfg"}


def tex_led_sub(w=512, h=112, text="148"):
    """전광판 하단 스피드건 표시 (검정 바탕 · 주황 7세그먼트 숫자 + km/h 막대)"""
    c = np.zeros((h, w, 4), dtype=np.float32)
    c[..., :3] = [0.02, 0.02, 0.025]; c[..., 3] = 1
    c[:6, :, :3] = [0.76, 0.0, 0.16]; c[-6:, :, :3] = [0.76, 0.0, 0.16]
    on = np.array([1.0, 0.62, 0.08])
    dw, dh, th = 46, 78, 9
    x0, y0 = 150, (h - dh) // 2
    for k, ch in enumerate(text):
        x = x0 + k * (dw + 18)
        segs = SEG7.get(ch, "")
        rect = {"a": (x, y0, dw, th), "d": (x, y0 + dh - th, dw, th), "g": (x, y0 + dh // 2 - th // 2, dw, th),
                "f": (x, y0, th, dh // 2), "e": (x, y0 + dh // 2, th, dh // 2),
                "b": (x + dw - th, y0, th, dh // 2), "c": (x + dw - th, y0 + dh // 2, th, dh // 2)}
        for s in segs:
            rx, ry, rw, rh = rect[s]
            c[ry:ry + rh, rx:rx + rw, :3] = on
    # km/h 표시 자리 (막대)
    c[y0 + dh - 26:y0 + dh, 360:470, :3] = on * 0.55
    c[y0:y0 + 30, 30:120, :3] = [0.9, 0.9, 0.9]
    return save_image("kia_speed_board", c)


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
    return save_image("kia_ground_logo", c)


def tex_city(w=2048, h=512, seed=5):
    """원거리 광주 도심 배경 (아파트 단지 실루엣·창문, 투명 하늘)"""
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
    return save_image("kia_city_background", c)


def tex_lowrise(size=256):
    """외야 뒤 저층 주택·상가 외벽 (창문 격자, 밝은 벽)"""
    c = np.zeros((size, size, 4), dtype=np.float32)
    c[..., :3] = [0.84, 0.8, 0.74]; c[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size]
    win = ((yy % 64) > 20) & ((yy % 64) < 44) & ((xx % 64) > 14) & ((xx % 64) < 50)
    c[win, :3] = [0.3, 0.35, 0.4]
    return save_image("kia_lowrise", c)


def tex_apartment(size=512):
    """근거리 저폴리 아파트 외벽 (창문·발코니 격자)"""
    c = np.zeros((size, size, 4), dtype=np.float32)
    c[..., :3] = [0.86, 0.84, 0.8]; c[..., 3] = 1
    yy, xx = np.mgrid[0:size, 0:size]
    win = ((yy % 32) > 12) & ((yy % 32) < 26) & ((xx % 32) > 5) & ((xx % 32) < 27)
    c[win, :3] = [0.34, 0.4, 0.46]
    rail = ((yy % 32) > 24) & ((yy % 32) < 27)
    c[rail, :3] = [0.92, 0.92, 0.92]
    return save_image("kia_apartment", c)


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
    # 공통 텍스처 재사용: 잔디·흙(게임) · 콘크리트·태양광(한화 구장) · 산 능선(삼성 구장) · 좌석·패딩·지붕·철골 사진(KT 구장)
    conc_path = os.path.join(HERE, "..", "hanwha_ballpark", "textures", "concrete.jpg")
    p_conc = load_image(conc_path, "concrete_photo") if os.path.exists(conc_path) else None
    solar_path = os.path.join(HERE, "..", "hanwha_ballpark", "textures", "solar_panel.jpg")
    ridge_path = os.path.join(HERE, "..", "samsung_lions_park", "textures", "forest_ridge.png")
    principled("Grass_Light", img=g_light, rough=0.95)
    principled("Grass_Dark", img=g_dark, rough=0.95)
    kdirt = photo("kia_dirt")
    principled("Dirt", img=kdirt or dirt, rough=1.0)
    principled("Warning_Track", img=kdirt or dirt, rough=1.0)
    principled("Chalk", (0.95, 0.95, 0.93), rough=0.7)
    principled("Concrete", img=p_conc or tex_concrete("concrete", (0.62, 0.62, 0.6), seed=3), rough=0.9)
    principled("Concrete_Dark", img=tinted(p_conc, "concrete_dark", (0.42, 0.43, 0.45)) if p_conc else
               tex_concrete("concrete_dark", (0.26, 0.27, 0.3), seed=5), rough=0.85)
    kc = shared_photo("kt_concrete")
    principled("Facade_Panel", img=photo("kia_concrete") or (tinted(kc, "kia_facade_concrete", (1.02, 1.02, 1.03)) if kc else
               tex_concrete("kia_facade_concrete", (0.86, 0.86, 0.86), var=0.04, seed=11)), rough=0.8)
    principled("Metal", (0.8, 0.81, 0.82), rough=0.35, metal=0.6)
    principled("Metal_Dark", (0.06, 0.065, 0.07), rough=0.45, metal=0.6)
    # KIA 좌석: 2025 교체 붉은 좌석 · 홈 뒤 회색 · 챔피언석 검정
    principled("Seat_Red", (0.74, 0.05, 0.14), rough=0.5)
    principled("Seat_Gray", (0.5, 0.51, 0.53), rough=0.5)
    principled("Seat_Black", (0.05, 0.05, 0.06), rough=0.5)
    sr, sg, sb_ = shared_photo("kt_seat_red"), shared_photo("kt_seat_gray"), shared_photo("kt_seat_black")
    principled("Seat_Row", img=photo("kia_seat_red") or (tinted(sr, "kia_seat_red_tint", (1.3, 0.85, 1.1)) if sr else
               tex_seat_row("kia_seat_red_tint", (0.76, 0.06, 0.15))), rough=0.6)
    principled("Seat_Row_Gray", img=tinted(sg, "kia_seat_gray", (1.08, 1.08, 1.08)) if sg else tex_seat_row("kia_seat_gray", (0.5, 0.51, 0.54)), rough=0.6)
    principled("Seat_Row_Black", img=photo("kia_seat_premium") or (tinted(sb_, "kia_seat_premium_black", (1.0, 1.0, 1.0)) if sb_ else
               tex_seat_row("kia_seat_premium_black", (0.07, 0.07, 0.08))), rough=0.6)
    pp = shared_photo("kt_wall_padding")
    pad = photo("kia_wall_padding") or (tinted(pp, "kia_wall_padding_tint", (1.0, 1.0, 1.0)) if pp else
                                        tex_panel("kia_wall_padding_tint", (0.035, 0.035, 0.04), (0.012, 0.012, 0.014), cols=3))
    principled("Padding", img=pad, rough=0.85)
    principled("Padding_Black", img=pad, rough=0.85)
    principled("Scoreboard_Frame", img=photo("kia_scoreboard_frame") or tex_panel("kia_scoreboard_frame_gen", (0.035, 0.035, 0.04), (0.1, 0.1, 0.11), cols=8, rows=4),
               rough=0.45, metal=0.3)
    light_panel = photo("kia_metal_panel_light")
    rw = shared_photo("kt_roof_white")
    principled("Scoreboard_Back", img=light_panel or (tinted(rw, "kia_scoreboard_back", (1.0, 1.0, 1.0)) if rw else
               tex_panel("kia_scoreboard_back", (0.93, 0.93, 0.94), (0.82, 0.82, 0.84), cols=8, rows=3)), rough=0.5)
    # 지붕 윗면 = 짙은 회색 금속 패널 · 아래 철골 트러스 = 흰색
    principled("Roof_Gray", img=tinted(rw, "kia_roof_gray", (0.5, 0.5, 0.56)) if rw else
               tex_panel("kia_roof_gray", (0.42, 0.42, 0.47), (0.33, 0.33, 0.37), cols=6, rows=2), rough=0.45, metal=0.3)
    principled("Steel_White", img=photo("kia_steel_white") or (tinted(rw, "kia_steel_white_tint", (1.0, 1.0, 1.0)) if rw else
               tex_panel("kia_steel_white_tint", (0.93, 0.94, 0.95), (0.8, 0.81, 0.83), cols=8)), rough=0.4, metal=0.2)
    principled("Roof_White", img=light_panel or tex_panel("kia_roof_white", (0.93, 0.94, 0.95), (0.8, 0.81, 0.83)),
               rough=0.4, metal=0.1)
    sbk = shared_photo("kt_steel_black")
    principled("Steel_Black", img=photo("kia_steel_dark") or sbk or tex_panel("kia_steel_black", (0.07, 0.075, 0.08), (0.025, 0.025, 0.03), cols=8),
               rough=0.4, metal=0.5)
    principled("KIA_Red", (0.76, 0.0, 0.17), rough=0.5, emis=(0.76, 0.0, 0.17), emis_strength=0.25)
    principled("KIA_White", (0.96, 0.96, 0.97), rough=0.5, emis=(0.96, 0.96, 0.97), emis_strength=0.15)
    principled("KIA_Black", (0.03, 0.03, 0.035), rough=0.4, metal=0.2)
    principled("Foul_Pole", (0.97, 0.82, 0.08), rough=0.4, metal=0.2)
    principled("Net", img=tex_net(), rough=0.9, alpha_img=True)
    ads = tex_ads_photo()
    principled("AdBoards", img=ads or tex_ads(), rough=0.4, emis_img=True, emis_strength=0.6)
    MAT["AdBoards"]["photo_atlas"] = True
    # 상층석 앞 리본 LED (청록 발광 띠 — 항공 사진)
    principled("Ribbon_LED", (0.3, 0.84, 1.0), rough=0.3, emis=(0.3, 0.84, 1.0), emis_strength=2.2)
    logo = photo("kia_champions_field_logo")
    if logo:
        principled("Champions_Logo", img=logo, rough=0.5, alpha_img=True, emis_img=True, emis_strength=0.35)
    banner = photo("kia_entrance_banner")
    if banner:
        principled("Entrance_Banner", img=banner, rough=0.5, emis_img=True, emis_strength=0.4)
    # 사용자 제공 로고: 그라운드(홈 뒤 잔디) TIGERS 로고 · 지붕 위 KIA 로고 (투명 PNG 데칼)
    glogo = photo("kia_ground_logo")
    if glogo:
        principled("Ground_Logo", img=glogo, rough=0.8, alpha_img=True)
    rlogo = photo("kia_roof_logo")
    if rlogo:
        principled("Roof_Logo", img=rlogo, rough=0.6, alpha_img=True)
    if lod <= 1:
        city = photo("kia_city_backdrop")
        principled("City_Backdrop", img=city or tex_city(), rough=1.0, alpha_img=True)
        MAT["City_Backdrop"]["aspect"] = (city.size[0] / city.size[1]) if city else 4.0
        if os.path.exists(ridge_path):
            principled("Mountain_Backdrop", img=load_image(ridge_path, "kia_mountain_ridge"), rough=1.0, alpha_img=True)
    principled("Apartment", img=tex_apartment(), rough=0.9)
    principled("Lowrise", img=tex_lowrise(), rough=0.9)
    principled("House_Roof_Red", (0.45, 0.2, 0.16), rough=0.8)
    principled("House_Roof_Blue", (0.22, 0.36, 0.5), rough=0.7)
    principled("House_Roof_Green", (0.27, 0.45, 0.32), rough=0.8)
    principled("LED_Main", img=tex_led(), rough=0.3, emis_img=True, emis_strength=1.6)
    principled("LED_Sub", img=tex_led_sub(), rough=0.3, emis_img=True, emis_strength=1.4)
    principled("Light_Panel", (1.0, 0.98, 0.9), rough=0.2, emis=(1.0, 0.97, 0.88), emis_strength=6.0)
    # 외벽 상단 붉은 조명 띠 (KIA 상징색, 고정)
    principled("Facade_Glow", (0.8, 0.02, 0.15), rough=0.3, emis=(0.8, 0.02, 0.15), emis_strength=2.0)
    principled("Wood_Table", (0.42, 0.28, 0.16), rough=0.6)
    principled("Table_Seat", img=photo("kia_table_seat") or tex_panel("kia_table_seat_gen", (0.2, 0.2, 0.22), (0.12, 0.12, 0.13), cols=4), rough=0.5)
    principled("Interior", (0.06, 0.06, 0.07), rough=0.9)
    principled("Ground_Out", img=tex_concrete("plaza", (0.66, 0.6, 0.55), var=0.06, seed=21), rough=1.0)
    principled("Asphalt", img=tex_concrete("asphalt", (0.16, 0.16, 0.17), var=0.04, seed=23), rough=0.95)
    principled("Road_Line", (0.95, 0.95, 0.9), rough=0.6)
    principled("Lawn", img=g_dark, rough=0.95)
    principled("Water", (0.16, 0.27, 0.3), rough=0.08, metal=0.1)
    principled("Tree_Leaf", (0.09, 0.27, 0.09), rough=0.9)
    principled("Tree_Trunk", (0.25, 0.17, 0.1), rough=0.9)
    principled("Tent", (0.96, 0.96, 0.95), rough=0.8)
    principled("Solar", img=photo("kia_solar_panel") or load_image(solar_path, "solar_panel") if photo("kia_solar_panel") or os.path.exists(solar_path) else
               tex_panel("kia_solar_panel", (0.05, 0.1, 0.22), (0.5, 0.55, 0.6), cols=8, rows=4), rough=0.25, metal=0.4)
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

    # 워닝트랙: 담장 앞 4.6m (페어) + 파울 지역 관중석 앞 흙 트랙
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
        ft = V(FLD["foul_track_m"])
        quad = [pos(a0, r0 - ft), pos(a0, r0), pos(a1, r1), pos(a1, r1 - ft)]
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
    # 홈플레이트 주변 흙 원
    dirt.add(circle_poly(0, 0.3, V(FLD["home_dirt_radius_m"]), 64), 0.006, tile_d)
    dirt.add(circle_poly(0, M, 2.74, 40), 0.006, tile_d)
    light.build("Field_Grass_Light", MAT["Grass_Light"])
    dark.build("Field_Grass_Dark", MAT["Grass_Dark"])
    dirt.build("Field_Dirt", MAT["Dirt"])
    track_b.build("Field_Warning_Track", MAT["Warning_Track"])
    # 파울 지역 흙 트랙: 게임은 Field_* 를 숨기고 자체 그라운드를 그리므로, 관중석 앞 트랙은 별도 메시(지면 2cm 위)로 표시
    track_f.build("Track_Foul", MAT["Warning_Track"])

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


# ─────────────────────────────── 내야 관중석 (지상 5층) ───────────────────────────────
def cap(name, p, n, prof, mat):
    """관중석 끝 마구리 벽: 경로 끝점 p · 바깥 법선 n 에 단면 다각형(prof)을 세운 면"""
    vs = [Vector((p.x + n.x * d, p.y + n.y * d, h)) for d, h in prof]
    buf = MeshBuf()
    buf.add(vs, [tuple(range(len(vs)))], [(d / 4.0, h / 4.0) for d, h in prof])
    return buf.build(name, mat)


def roof_z(t):
    """원호형 지붕 윗면 높이 (t = 0 앞 가장자리 → 1 뒤)"""
    return V(BOWL["roof_height_m"]) - 0.6 + 1.6 * t + V(BOWL["roof_arch_rise_m"]) * math.sin(math.pi * t)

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
    nrm = miter_normals(pts)
    for k, ii in enumerate((0, -1)):
        cap(f"Tier_Lower_End_{k}", pts[ii], nrm[ii], tier_prof + [(d_low + conc_d, 0.0)], MAT["Facade_Panel"])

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
        # 상단석 끝 마구리 (폴 쪽 끝이 열려 보이지 않도록) + 외벽 유리 띠(3·4층)
        rn = miter_normals(rp)
        for k, ii in enumerate((0, -1)):
            cap(f"Tier_Upper_End_{ri}_{k}", rp[ii], rn[ii],
                up_prof + [(d_club, 0.0), (d_club, h_club)], MAT["Facade_Panel"])
        for gz in (h_club + 1.0, h_club + club_h + 3.5):
            sweep(f"Facade_Glass_{ri}_{int(gz)}", rp, [(d_up_back + 0.63, gz), (d_up_back + 0.63, gz + 2.2)], MAT["Gate_Glass"],
                  u_tile=4.0, v_tile=2.2)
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

    # 3) 원호형 지붕 (윗면 짙은 회색 금속 패널 · 아래 흰 철골 트러스 · 앞 처마 조명)
    roof_h = V(BOWL["roof_height_m"])
    span = V(BOWL["roof_span_m"])
    nseg = 8 if lod <= 1 else 4
    for ri, run in enumerate(split_runs(phis, has_upper)):
        rp = path_points(run, boundary)
        back = d_up_back + 0.6
        front = back - span
        top = [(front + span * k / nseg, roof_z(k / nseg)) for k in range(nseg + 1)]
        sweep(f"Roof_Top_{ri}", rp, top, MAT["Roof_Gray"], u_tile=6.0, v_tile=6.0)
        sweep(f"Roof_Under_{ri}", rp, [(d, z - 1.0) for d, z in top][::-1], MAT["Steel_White"], u_tile=6.0, v_tile=6.0)
        # 앞 처마 (흰 띠) · 뒤 처마
        z_f, z_b = top[0][1], top[-1][1]
        sweep(f"Roof_Fascia_{ri}", rp, [(front - 0.2, z_f - 1.6), (front - 0.2, z_f + 0.1), (front + 0.4, z_f + 0.1)],
              MAT["Steel_White"], u_tile=6.0, v_tile=2.0)
        sweep(f"Roof_Fascia_Back_{ri}", rp, [(back, z_b), (back + 0.3, z_b), (back + 0.3, z_b - 3.0)], MAT["Steel_White"],
              u_tile=6.0, v_tile=2.0)
        sweep(f"Roof_Lights_{ri}", rp, [(front + 0.3, z_f - 1.05), (front + 1.3, z_f - 0.95)], MAT["Light_Panel"])
        rn = miter_normals(rp)
        for k, ii in enumerate((0, -1)):
            cap(f"Roof_End_{ri}_{k}", rp[ii], rn[ii], top + [(d, z - 1.0) for d, z in top][::-1], MAT["Steel_White"])
        if lod <= 1:
            tr = MeshBuf()
            for p, tg, s in resample(rp, 9.0):
                n = Vector((tg.y, -tg.x, 0))
                if n.dot(Vector((p.x, p.y, 0))) < 0:
                    n = -n
                rot = math.atan2(tg.y, tg.x)
                # 뒤 기둥 (상단석 뒤 외벽에서 지붕까지)
                col = p + n * (back + 0.15)
                tr.box((col.x, col.y, (z_b + h_up_top) / 2), (0.6, 0.6, z_b - h_up_top), rotz=rot)
                # 지붕 아래 외팔보 (흰 트러스: 위·아래 현재 + 사선)
                for k in range(nseg):
                    d0, z0_ = top[k]
                    d1, z1_ = top[k + 1]
                    m0 = p + n * ((d0 + d1) / 2)
                    L = math.hypot(d1 - d0, z1_ - z0_)
                    ang = math.atan2(z1_ - z0_, d1 - d0)
                    for dz in (-1.15, -2.6):
                        ob = MeshBuf()
                        ob.box((0, 0, 0), (0.25, L, 0.25))
                        M = (Matrix.Translation(Vector((m0.x, m0.y, (z0_ + z1_) / 2 + dz))) @ Matrix.Rotation(math.atan2(n.y, n.x) - math.pi / 2, 4, "Z")
                             @ Matrix.Rotation(ang, 4, "X"))
                        # 국소 Y = 바깥 방향(n) 이 되도록 회전
                        tr.add([M @ v for v in ob.v], ob.f, ob.uv)
                    q = p + n * d0
                    tr.box((q.x, q.y, z0_ - 1.9), (0.2, 0.2, 1.5), rotz=rot)
            tr.build(f"Roof_Truss_{ri}", MAT["Steel_White"])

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
    meshes = {"Red": chair_mesh("Chair_Red", MAT["Seat_Red"]), "Gray": chair_mesh("Chair_Gray", MAT["Seat_Gray"]),
              "Black": chair_mesh("Chair_Black", MAT["Seat_Black"])}
    gray_secs = V(FEAT["gray_section_phi_abs_deg"])
    ch_lo, ch_hi = V(FEAT["champion_seat_phi_abs_deg"])
    ch_top = V(BOWL["lower_start_height_m"]) + V(BOWL["lower_row_rise_m"]) * (V(FEAT["champion_seat_rows"]) + 0.5)
    coll = collection("Seats")
    roots = {}
    for key in meshes:
        e = bpy.data.objects.new(f"Seats_{key}", None)
        coll.objects.link(e)
        roots[key] = e
    for i, (x, y, z, yaw, deck) in enumerate(seats):
        ph = abs(math.degrees(math.atan2(x, y)))
        if deck == "L" and ch_lo <= ph <= ch_hi and z <= ch_top:
            key = "Black"  # 챔피언석 (중앙 테이블석 옆 앞 열)
        elif deck == "O" or (deck == "L" and any(lo <= ph <= hi for lo, hi in gray_secs)):
            key = "Gray"
        else:
            key = "Red"
        ob = bpy.data.objects.new(f"Seat_{i}", meshes[key])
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
    b.build("Center_Table_Seats", MAT["Table_Seat"])
    chairs.build("Center_Table_Chairs", MAT["Seat_Black"])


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
    """챔피언스 필드 중앙 외야 대형 직사각형 전광판 — 하부 관리동 위 본체(검은 프레임) · LED 화면(독립 메시) ·
    하단 스피드건 표시(LED_Sub)와 스폰서 광고 · 관리 통로 · 후면 흰 외장재와 CHAMPIONS FIELD 로고 · 뒤 철골 지지"""
    c, face, right, rot = board_frame_at(sb["phi_deg"], sb["gap_behind_fence_m"])
    w, hh, z0 = sb["led_width_m"], sb["led_height_m"], sb["led_bottom_m"]
    bw, bd, base_h, top = sb["body_width_m"], sb["body_depth_m"], sb["base_height_m"], sb["top_m"]
    body_c = c - face * (bd / 2 + 0.15)
    # 하부 관리동 (전광판 앞쪽으로 3m 나온 2층 건물 + 유리 띠)
    base = MeshBuf()
    bc_ = body_c + face * 1.5
    base.box((bc_.x, bc_.y, base_h / 2), (bw + 4.0, bd + 3.0, base_h), rotz=rot)
    base.build("Scoreboard_Base_Building", MAT["Concrete_Dark"])
    screen_quad("Scoreboard_Base_Glass", c + face * 2.9, right, bw + 2.0, 1.4, base_h - 3.0, MAT["Glass"])
    # 본체 (검은 프레임)
    body = MeshBuf()
    body.box((body_c.x, body_c.y, (base_h + top) / 2), (bw, bd, top - base_h), rotz=rot)
    body.build("LED_Main_Frame", MAT["Scoreboard_Frame"])
    # LED 화면 (독립 메시 — 게임이 경기 전광판 텍스처를 입힘)
    screen_quad("LED_Main", c + face * 0.05, right, w, z0, hh, MAT["LED_Main"])
    # 하단 스피드건 표시 + 양옆 스폰서 광고
    spd = FEAT["speed_board"]
    sw, sh = spd["width_m"], spd["height_m"]
    zs = z0 - sh - 0.7
    screen_quad("LED_Sub", c + face * 0.05, right, sw, zs, sh, MAT["LED_Sub"])
    side_w = (w - sw) / 2 - 1.0
    for k, sgn in enumerate((-1, 1)):
        q = c + face * 0.05 + right * (sgn * (sw / 2 + 0.5 + side_w / 2))
        screen_quad(f"AdBoard_Scoreboard_{k}", q, right, side_w, zs, sh, MAT["AdBoards"], ad_uv(k))
    # 관리 통로 (LED 아래 캣워크 + 난간)
    walk = MeshBuf()
    q = c + face * 0.9
    walk.box((q.x, q.y, base_h + 0.08), (bw - 1.0, 1.6, 0.15), rotz=rot)
    if lod <= 1:
        r_ = c + face * 1.65
        walk.box((r_.x, r_.y, base_h + 1.1), (bw - 1.0, 0.06, 0.06), rotz=rot)
        for k in range(-10, 11):
            p_ = r_ + right * (k * (bw - 1.0) / 20)
            walk.box((p_.x, p_.y, base_h + 0.6), (0.06, 0.06, 1.0), rotz=rot)
    walk.build("Scoreboard_Catwalk", MAT["Metal_Dark"])
    # 상단 흰 캡 + 조명
    cap_ = MeshBuf()
    cap_.box((body_c.x, body_c.y, top + 0.35), (bw + 0.6, bd + 0.6, 0.7), rotz=rot)
    cap_.build("Scoreboard_Top_Cap", MAT["Steel_White"])
    lights = MeshBuf()
    for k in range(-4, 5):
        q = c + right * (k * 4.6) + face * 0.4
        lights.box((q.x, q.y, top + 1.1), (2.6, 0.5, 0.7), rotz=rot)
    lights.build("Scoreboard_Lights", MAT["Light_Panel"])
    # 후면·측면 흰 외장재 + CHAMPIONS FIELD 로고 (구장 밖에서 보이는 면)
    bk = body_c - face * (bd / 2 + 0.06)
    screen_quad("Scoreboard_Back", bk, -right, bw, base_h, top - base_h, MAT["Scoreboard_Back"])
    side = MeshBuf()
    for sgn in (-1, 1):
        q = body_c + right * (sgn * (bw / 2 + 0.06))
        side.box((q.x, q.y, (base_h + top) / 2), (0.12, bd, top - base_h), rotz=rot)
    side.build("Scoreboard_Side_Panels", MAT["Scoreboard_Back"])
    if MAT.get("Champions_Logo"):
        screen_quad("Scoreboard_Back_Logo", bk - face * 0.08, -right, 26.0, base_h + (top - base_h) * 0.3, 13.0, MAT["Champions_Logo"])
    # 뒤 철골 지지 구조
    steel = MeshBuf()
    board_legs(steel, body_c - face * (bd / 2 + 1.0), right, face, rot, bw, top - 1.0, n=5, brace=lod <= 1)
    steel.build("Scoreboard_Steel", MAT["Steel_White"])
    return {"center": c, "face": face, "right": right}


def curved_ads(prefix, rp, offset, z0, z1, start_slot, inward=True):
    """곡선 경로를 따라 휘는 광고판(4칸 분할) — offset: 경로에서 바깥(+)·안쪽(-) 거리"""
    slots = AD_COLS * AD_ROWS
    smp = resample(rp, 9.2 / 4)
    k_ad = start_slot
    made = 0
    for bi in range(0, len(smp) - 4, 4):
        seg = smp[bi:bi + 5]
        u0, v0, u1, v1 = ad_uv(k_ad % slots)
        buf = MeshBuf()
        vs, uvs = [], []
        for k, (p, tg, s) in enumerate(seg):
            n = Vector((tg.y, -tg.x, 0))
            if n.dot(Vector((p.x, p.y, 0))) < 0:
                n = -n
            q = p + n * offset
            if k == 0:
                q = q + tg * 0.1
            elif k == 4:
                q = q - tg * 0.1
            u = u0 + (u1 - u0) * k / 4
            vs += [Vector((q.x, q.y, z0)), Vector((q.x, q.y, z1))]
            uvs += [(u, v0), (u, v1)]
        faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(4)]
        buf.add(vs, faces, uvs)
        buf.build(f"{prefix}{k_ad:02d}", MAT["AdBoards"])
        k_ad += 1
        made += 1
    return k_ad


def build_outfield(lod, bowl):
    step = {0: 0.5, 1: 1.0, 2: 2.5}[lod]
    phis = frange(-45.0, 45.0, step)
    pts = path_points(phis, fence_r)

    # 곡선 담장 (검은 보호 패드 3.4m) + 노란 홈런 라인
    sweep("Fence", pts, [(0.0, 0.0), (0.0, FENCE_H), (0.45, FENCE_H), (0.45, 0.0)], MAT["Padding"],
          u_tile=6.0, v_tile=FENCE_H, closed_profile=False)
    sweep("Fence_Cap", pts, [(-0.02, FENCE_H - 0.1), (-0.02, FENCE_H), (0.47, FENCE_H)], MAT["Foul_Pole"])

    # 외야 펜스 광고판 — 백스크린·거리 표시 자리 제외
    be = V(FEAT["batters_eye_phi_deg"])
    marks = FEAT["distance_markers"]
    near_mark = lambda p: any(abs(p - m[0]) <= 1.8 for m in marks)
    ad_i = 0
    for run in split_runs(phis, lambda p: not (be[0] <= p <= be[1]) and not near_mark(p)):
        ad_i = curved_ads("AdBoard_", path_points(run, fence_r), -0.04, 0.45, FENCE_H - 0.3, ad_i)
    # 외야 거리 표시 (흰 숫자, 담장 정면)
    for ph, txt in marks:
        q = pos(ph, fence_r(ph) - 0.07)
        wordmark(f"Distance_{txt}_{'L' if ph < 0 else 'R' if ph > 0 else 'C'}", txt, (q.x, q.y, FENCE_H * 0.55), math.radians(-ph), 1.2,
                 extrude=0.03, mat=MAT["KIA_White"])

    # 노란 파울 폴대
    poles = MeshBuf()
    for sg in (45, -45):
        p = pos(sg, fence_r(sg) + 0.6)
        poles.box((p.x, p.y, 15), (0.4, 0.4, 30))
        q = pos(sg + (-0.6 if sg > 0 else 0.6), fence_r(sg) + 0.6)
        poles.box((q.x, q.y, 17), (0.05, 0.05, 24))
    poles.build("Foul_Poles", MAT["Foul_Pole"])

    # 백스크린 (검정, 전광판 관리동 앞)
    bp = path_points(frange(be[0], be[1], step), fence_r)
    sweep("Batters_Eye", bp, [(0.5, 0.0), (0.5, 5.0), (6.0, 5.0), (6.0, 0.0)], MAT["Padding"])

    groups = []
    o_rows = V(FEAT["outfield_rows"])
    # 좌·우 외야 계단식 관중석 (회색 좌석)
    for gi, rng_ in enumerate((V(FEAT["outfield_stands_phi_deg"]), V(FEAT["outfield_stands_rf_phi_deg"]))):
        run = frange(rng_[0], rng_[1], step)
        rp = path_points(run, fence_r)
        prof, orows, back_d, top_h = stand_profile(o_rows, FENCE_H + 0.3, rise=0.42, top_wall=1.6)
        sweep(f"Tier_Outfield_{gi}", rp, prof, MAT["Seat_Row_Gray"] if lod >= 1 else MAT["Concrete"],
              u_tile=SEAT_U if lod >= 1 else 4.0, v_tile=1.27 * (SEAT_ROWS if lod >= 1 else 1))
        rn = miter_normals(rp)
        for k, ii in enumerate((0, -1)):
            cap(f"Tier_Outfield_End_{gi}_{k}", rp[ii], rn[ii], prof, MAT["Facade_Panel"])
        if lod <= 1:
            sweep(f"Rail_Outfield_{gi}", rp, [(0.3, FENCE_H + 1.25), (0.36, FENCE_H + 1.25), (0.36, FENCE_H + 1.3), (0.3, FENCE_H + 1.3)],
                  MAT["Metal"], closed_profile=True)
        sweep(f"Facade_Glow_O{gi}", rp, [(back_d + 0.06, top_h + 0.5), (back_d + 0.06, top_h + 1.1)], MAT["Facade_Glow"], u_tile=4.0, v_tile=0.6)
        groups.append((rp, orows, back_d, top_h))
    lf_back, lf_top = groups[0][2], groups[0][3]

    # 외야 피크닉석(좌) · 가족석(우): 앞 3열 테이블
    tb, tch = MeshBuf(), MeshBuf()
    for rp, orows, _, _ in groups:
        normals = miter_normals(rp)
        for deck, d, hh, dep in orows[:3]:
            off = [rp[i] + normals[i] * (d + dep * 0.45) for i in range(len(rp))]
            for p, tg, s in resample(off, 1.8):
                ph = phi_of(p.x, p.y)
                if not any(r[0] <= ph <= r[1] for r in (V(FEAT["picnic_phi_deg"]), V(FEAT["family_phi_deg"]))):
                    continue
                rot = math.atan2(tg.y, tg.x)
                tb.box((p.x, p.y, hh + 0.72), (1.3, 0.5, 0.05), rotz=rot)
                tb.box((p.x, p.y, hh + 0.36), (0.08, 0.08, 0.72), rotz=rot)
                for side in (-0.4, 0.4):
                    q = p + tg * side
                    tch.box((q.x, q.y, hh + 0.45), (0.42, 0.42, 0.06), rotz=rot)
    tb.build("Picnic_Tables", MAT["Wood_Table"])
    tch.build("Picnic_Chairs", MAT["Seat_Red"])

    # 외야 잔디 관람 공간 (좌중간 담장 뒤 잔디 경사 + 흰 그늘막)
    lz = V(FEAT["lawn_phi_deg"])
    lpth = path_points(frange(lz[0], lz[1], step), fence_r)
    sweep("Lawn_Seating", lpth, [(0.45, FENCE_H + 0.2), (12.0, FENCE_H + 3.2), (12.0, 0.0)], MAT["Lawn"], u_tile=2.4, v_tile=2.4)
    tents = MeshBuf()
    for p, tg, s in resample(lpth, 6.0):
        n = Vector((tg.y, -tg.x, 0))
        if n.dot(Vector((p.x, p.y, 0))) < 0:
            n = -n
        q = p + n * 8.0
        base_z = FENCE_H + 2.4
        hw = 1.6
        vs = [q + Vector((0, 0, base_z + 2.4))]
        for j in range(4):
            a = math.atan2(tg.y, tg.x) + math.pi / 4 + j * math.pi / 2
            vs.append(q + Vector((math.cos(a) * hw * 1.41, math.sin(a) * hw * 1.41, base_z + 1.2)))
        tents.add(vs, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1)])
    tents.build("Lawn_Shades", MAT["Tent"])

    # 홈런존 (우중간 담장 뒤 데크 + 유리 난간 + 붉은 간판)
    hz = V(FEAT["homerun_zone_phi_deg"])
    hpth = path_points(frange(hz[0], hz[1], step), fence_r)
    sweep("HomeRun_Zone", hpth, [(0.45, FENCE_H + 0.2), (8.0, FENCE_H + 0.2), (8.0, 0.0)], MAT["Wood_Table"], u_tile=2.0, v_tile=2.0)
    if lod <= 1:
        sweep("HomeRun_Zone_Rail", hpth, [(0.5, FENCE_H + 0.2), (0.5, FENCE_H + 1.3)], MAT["Glass"], u_tile=2.0, v_tile=1.1)
    sweep("HomeRun_Zone_Sign", hpth, [(7.9, FENCE_H + 0.2), (7.9, FENCE_H + 2.2)], MAT["KIA_Red"])

    # 좌·우 외야 불펜 (폴 옆, 담장 뒤 그라운드 높이) + 불펜 상단 광고판
    ad_b = 12
    for k, key in enumerate(("bullpen_lf_phi_deg", "bullpen_rf_phi_deg")):
        r_ = V(FEAT[key])
        bpp = path_points(frange(r_[0], r_[1], step), fence_r)
        sweep(f"Bullpen_Floor_{k}", bpp, [(0.45, 0.02), (11.0, 0.02)], MAT["Lawn"], u_tile=2.4, v_tile=2.4)
        sweep(f"Bullpen_Back_{k}", bpp, [(11.0, 0.0), (11.0, 3.0), (11.4, 3.0), (11.4, 0.0)], MAT["Padding"])
        ad_b = curved_ads(f"AdBoard_Bullpen_{k}_", bpp, 10.95, 3.05, 4.6, ad_b)
        mounds, marks_ = MeshBuf(), MeshBuf()
        for j, (p, tg, s) in enumerate(resample(bpp, 4.5)):
            n = Vector((tg.y, -tg.x, 0))
            if n.dot(Vector((p.x, p.y, 0))) < 0:
                n = -n
            q = p + n * 7.5
            mounds.box((q.x, q.y, 0.12), (2.4, 2.4, 0.25))
            marks_.box((q.x, q.y, 0.27), (0.61, 0.15, 0.03), rotz=math.atan2(tg.y, tg.x))
        mounds.build(f"Bullpen_Mounds_{k}", MAT["Dirt"])
        marks_.build(f"Bullpen_Rubbers_{k}", MAT["Chalk"])
        if lod <= 1:
            sweep(f"Bullpen_Net_{k}", bpp, [(0.2, FENCE_H), (0.2, FENCE_H + 2.2)], MAT["Net"], u_tile=2.0, v_tile=2.0)

    sb = build_scoreboard(lod, FEAT["scoreboard"])
    return {"outfield_groups": [(g[0], g[1]) for g in groups], "lawn_back": lf_back, "scoreboard": sb}


def outfield_seat_positions(of):
    out = []
    tabs = (V(FEAT["picnic_phi_deg"]), V(FEAT["family_phi_deg"]))
    for pts, rows in of["outfield_groups"]:
        normals = miter_normals(pts)
        for ri, (deck, d, hh, dep) in enumerate(rows):
            off = [pts[i] + normals[i] * (d + dep * 0.55) for i in range(len(pts))]
            for p, tg, s in resample(off, BOWL["seat_pitch_m"]):
                if (s % V(BOWL["aisle_every_m"])) < BOWL["aisle_width_m"]:
                    continue
                if ri < 3 and any(t[0] <= phi_of(p.x, p.y) <= t[1] for t in tabs):
                    continue  # 피크닉석·가족석 테이블 자리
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


def roof_letters(name, text, phi_from, phi_to, bowl, size):
    """지붕 윗면을 따라 한 글자씩 놓는 워드마크 — 지붕 중심선의 호 길이로 같은 간격 배치
    (밖에서 볼 때 3루→홈→1루 방향으로 읽힘, 글자 위쪽 = 경기장 쪽)"""
    up_d0, d_up_back, h_up_top = bowl.upper
    span = V(BOWL["roof_span_m"])
    back = d_up_back + 0.6
    t = 0.5
    d_mid = back - span + span * t
    z = roof_z(t) + 0.08
    # 지붕 중심선 표본 (phi_from → phi_to)
    phs = frange(phi_from, phi_to, 0.25)
    line = path_points(phs, boundary)
    nrm = miter_normals(line)
    cl = [line[i] + nrm[i] * d_mid for i in range(len(line))]
    s = cumlen(cl)
    total = s[-1]
    n_ch = len(text)
    size = min(size, total / n_ch * 1.25)
    for k, ch in enumerate(text):
        if ch == " ":
            continue
        target = total * (k + 0.5) / n_ch
        i = max(0, min(len(cl) - 2, next((j for j in range(len(s) - 1) if s[j + 1] >= target), len(s) - 2)))
        f = (target - s[i]) / max(1e-6, s[i + 1] - s[i])
        q = cl[i].lerp(cl[i + 1], f)
        dvec = cl[i + 1] - cl[i]
        dvec.z = 0
        dvec.normalize()
        wordmark(f"{name}_{k:02d}", ch, (q.x, q.y, z), math.atan2(dvec.y, dvec.x), size, extrude=0.05, mat=MAT["KIA_White"], rx=0.0)


def roof_logo(name, phi_from, phi_to, bowl):
    """지붕 윗면을 따라 휘는 KIA 로고 판 (사용자 제공 이미지) — 호 길이 기준 가운데 배치, 지붕 곡면에 맞춰 높이 보정"""
    up_d0, d_up_back, h_up_top = bowl.upper
    span = V(BOWL["roof_span_m"])
    back = d_up_back + 0.6
    ri = MAT["Roof_Logo"].node_tree.nodes.get("Image Texture")
    asp = (ri.image.size[0] / ri.image.size[1]) if ri and ri.image else 3.3
    phs = frange(phi_from, phi_to, 0.25)
    line = path_points(phs, boundary)
    nrm = miter_normals(line)
    d_mid = back - span * 0.5
    cl = [line[i] + nrm[i] * d_mid for i in range(len(line))]
    s = cumlen(cl)
    total = s[-1]
    width = min(span * 0.26, total * 0.42 / asp)
    length = width * asp
    s0 = (total - length) / 2
    half_t = width / span / 2
    nu, nv = 24, 6

    def at(target):
        j = max(0, min(len(s) - 2, next((k for k in range(len(s) - 1) if s[k + 1] >= target), len(s) - 2)))
        f = (target - s[j]) / max(1e-6, s[j + 1] - s[j])
        return line[j].lerp(line[j + 1], f), nrm[j].lerp(nrm[j + 1], f).normalized(), (line[j + 1] - line[j])

    # 글자 위쪽 = 진행 방향을 반시계 90° 돌린 쪽 → 그쪽이 v = 1
    _, n_mid, d_mid_vec = at(total / 2)
    up = Vector((-d_mid_vec.y, d_mid_vec.x, 0))
    outward_up = up.dot(n_mid) > 0
    verts, uvs, faces = [], [], []
    for i in range(nu + 1):
        u = i / nu
        p, n, _ = at(s0 + length * u)
        for j in range(nv + 1):
            t = 0.5 - half_t + 2 * half_t * j / nv
            q = p + n * (back - span + span * t)
            verts.append(Vector((q.x, q.y, roof_z(t) + 0.12)))
            v = j / nv
            uvs.append((u, v if outward_up else 1 - v))
    for i in range(nu):
        for j in range(nv):
            a, b, c, d = i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1
            faces.append((a, b, c, d))
    # 위를 보도록 감기 방향 맞춤
    e1, e2 = verts[faces[0][1]] - verts[faces[0][0]], verts[faces[0][3]] - verts[faces[0][0]]
    if e1.cross(e2).z < 0:
        faces = [tuple(reversed(f)) for f in faces]
    return make_obj(name, verts, faces, mat=MAT["Roof_Logo"], uvs=uvs)


def build_features(lod, bowl, of):
    # 더그아웃 (홈 = 3루) + 선수 벤치 + 선수 출입 터널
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
    trim_home.build("Dugout_Home_Trim", MAT["KIA_Red"])
    trim_away.build("Dugout_Away_Trim", MAT["KIA_White"])
    tunnel.build("Player_Tunnels", MAT["Interior"])
    # 더그아웃 상단 광고판 (지붕 앞 띠)
    for side, nm, slot in ((1, "1B", 6), (-1, "3B", 4)):
        line = Vector((side * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((side * math.sqrt(0.5), -math.sqrt(0.5), 0))
        c = line * dc + perp * (FOUL_W - 1.3 - 1.47)
        face_ = -perp                                  # 경기장 쪽
        screen_quad(f"AdBoard_Dugout_{nm}", c, Vector((-face_.y, face_.x, 0)), dl, 1.34, 0.5, MAT["AdBoards"], ad_uv(slot))

    # 응원단상: 3루 홈 응원석(크게) · 1루 원정 응원석
    for side_key, sz, mat in (("cheer_stage_side", 8.0, MAT["KIA_Red"]), ("away_cheer_side", 5.0, MAT["Concrete_Dark"])):
        sgn = 1 if FEAT[side_key] == "1B" else -1
        sd = V(FEAT["cheer_stage_from_home_m"])
        line = Vector((sgn * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((sgn * math.sqrt(0.5), -math.sqrt(0.5), 0))
        st = line * sd + perp * (FOUL_W + 2.2)
        stage = MeshBuf()
        stage.box((st.x, st.y, 2.4), (sz, 3.2, 0.3), rotz=math.atan2(line.y, line.x))
        for e in (-sz / 2 + 0.5, sz / 2 - 0.5):
            q = st + line * e
            stage.box((q.x, q.y, 1.2), (0.3, 0.3, 2.4), rotz=math.atan2(line.y, line.x))
        stage.build("Cheer_Stage_Home" if mat is MAT["KIA_Red"] else "Cheer_Stage_Away", mat)

    # 서프라이즈석 (파울라인 끝 그라운드 높이 3열 + 보호망)
    ex = V(FEAT["surprise_phi_abs_deg"])
    exs = MeshBuf()
    for s_ in (1, -1):
        run = [p for p in bowl.phis if ex[0] <= abs(p) <= ex[1] and (p > 0) == (s_ > 0)]
        if len(run) < 2:
            continue
        rp = path_points(run, boundary)
        sweep(f"Surprise_Seats_{'1B' if s_ > 0 else '3B'}", rp,
              [(-3.2, 0.0), (-3.2, 0.35), (-2.2, 0.35), (-2.2, 0.7), (-1.2, 0.7), (-1.2, 1.05), (-0.1, 1.05)],
              MAT["Seat_Row"] if lod >= 1 else MAT["Concrete_Dark"], u_tile=SEAT_U, v_tile=1.35 * SEAT_ROWS)
        if lod <= 1:
            sweep(f"Surprise_Net_{'1B' if s_ > 0 else '3B'}", rp, [(-3.4, 0.0), (-3.4, 3.2)], MAT["Net"], u_tile=2.0, v_tile=2.0)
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
    exs.build("Surprise_Chairs", MAT["Seat_Red"])

    # 백네트 · 내야 관중 보호망 · 백스톱 LED 광고판
    phis = bowl.phis
    if lod <= 1:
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
    for i, run in enumerate(split_runs(phis, lambda p: abs(p) >= 158)):
        # 경로 방향(3루→1루)은 경기장에서 볼 때 오른쪽→왼쪽이므로 뒤집어야 글자가 바로 읽힘
        curved_ads(f"AdBoard_Backstop_{i}_", path_points(run[::-1], boundary), -0.08, 0.25, 1.15, 8 + i)

    # 조명: 지붕 앞 가장자리 흰 격자 조명 프레임 + 외야 모서리 원통형 조명탑
    span = V(BOWL["roof_span_m"])
    towers, panels = MeshBuf(), MeshBuf()
    back = bowl.upper[1] + 0.6
    for ph in V(FEAT["roof_light_towers_phi_deg"]):
        tt = 2.5 / span
        r = boundary(ph) + back - span + 2.5
        p = pos(ph, r)
        rot = math.radians(-ph)
        base = roof_z(tt)
        fw, fh = 13.0, 9.0
        R3 = Matrix.Rotation(rot, 3, "Z")
        for sx in (-fw / 2, 0.0, fw / 2):
            q = p + R3 @ Vector((sx, 0, 0))
            towers.box((q.x, q.y, base + fh / 2), (0.3, 0.3, fh), rotz=rot)
        for dz in (0.2, fh / 3, 2 * fh / 3, fh):
            towers.box((p.x, p.y, base + dz), (fw, 0.25, 0.25), rotz=rot)
        # 격자 사선
        for k in range(6):
            x0 = -fw / 2 + fw * k / 6
            for j in range(3):
                q = p + R3 @ Vector((x0 + fw / 12, 0, 0))
                ob = MeshBuf()
                ob.box((0, 0, 0), (0.12, 0.12, math.hypot(fw / 6, fh / 3)))
                M = Matrix.Translation(Vector((q.x, q.y, base + fh / 6 + j * fh / 3))) @ Matrix.Rotation(rot, 4, "Z") @ \
                    Matrix.Rotation((1 if (k + j) % 2 else -1) * math.atan2(fw / 6, fh / 3), 4, "Y")
                towers.add([M @ v for v in ob.v], ob.f, ob.uv)
        face = -pos(ph, 1.0)
        for j in range(3):
            q = p + face * 0.25
            panels.box((q.x, q.y, base + fh - 1.2 - j * 1.8), (fw - 1.0, 0.2, 1.2), rotz=rot)
    for ph in V(FEAT["outfield_light_poles_phi_deg"]):
        p = pos(ph, fence_r(ph) + of["lawn_back"] + 9)
        rot = math.radians(-ph)
        seg = 10
        for j in range(seg):
            a = 2 * math.pi * j / seg
            q = p + Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, 0))
            towers.box((q.x, q.y, 25), (0.6, 0.6, 50), rotz=a)
        towers.box((p.x, p.y, 52), (12.0, 1.2, 5.6), rotz=rot)
        face = -pos(ph, 1.0)
        q = p + face * 0.7
        panels.box((q.x, q.y, 52), (11.4, 0.2, 5.0), rotz=rot)
    towers.build("Light_Towers", MAT["Steel_White"])
    panels.build("Light_Tower_Panels", MAT["Light_Panel"])

    # 그라운드 데칼: 홈 뒤 KIA TIGERS 문자 + 1·3루 기업 로고 (별도 메시)
    if MAT.get("Ground_Logo"):
        # 그라운드에서 홈 쪽을 볼 때 바로 읽히도록: 읽는 방향 = -x, 글자 위쪽 = -y
        gi = MAT["Ground_Logo"].node_tree.nodes.get("Image Texture")
        asp = (gi.image.size[0] / gi.image.size[1]) if gi and gi.image else 3.0
        L = 10.5
        Wd = L / asp
        cy = -11.5
        dec = MeshBuf()
        dec.add([Vector((L / 2, cy + Wd / 2, 0.03)), Vector((-L / 2, cy + Wd / 2, 0.03)),
                 Vector((-L / 2, cy - Wd / 2, 0.03)), Vector((L / 2, cy - Wd / 2, 0.03))],
                [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
        dec.build("Decal_Logo", MAT["Ground_Logo"])
    else:
        wordmark("Decal_Logo", FEAT["ground_wordmark"], (0, -11.5, 0.03), math.pi, 2.2, extrude=0.0, mat=MAT["KIA_White"], rx=0.0)
    for s_, slot, nm in ((1, 1, "1B"), (-1, 10, "3B")):
        line = Vector((s_ * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((s_ * math.sqrt(0.5), -math.sqrt(0.5), 0))
        c = line * 20.0 + perp * 7.5
        L, Wd = 9.0, 2.2
        corners = [c - line * (L / 2) - perp * (Wd / 2), c + line * (L / 2) - perp * (Wd / 2),
                   c + line * (L / 2) + perp * (Wd / 2), c - line * (L / 2) + perp * (Wd / 2)]
        u0, v0, u1, v1 = ad_uv(slot)
        dec = MeshBuf()
        vs = [Vector((q.x, q.y, 0.025)) for q in corners]
        uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)] if s_ < 0 else [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]  # 거울상 방지
        dec.add(vs, [(0, 1, 2, 3)] if s_ > 0 else [(0, 3, 2, 1)], uv)
        dec.build(f"Decal_Sponsor_{nm}", MAT["AdBoards"])

    # 홈 뒤 상단석 앞 환영 간판 (붉은 판 + 흰 글자)
    up_d0, d_up_back, h_up_top = bowl.upper
    up_h0 = bowl.h_club + V(BOWL["club_level_height_m"]) + 0.9
    sp = pos(180, boundary(180) + up_d0 - 0.45)
    sign = MeshBuf()
    sign.box((sp.x, sp.y, up_h0 - 1.9), (30.0, 0.12, 1.3))
    sign.build("Welcome_Sign", MAT["KIA_Red"])
    wordmark("Welcome_Sign_Text", FEAT["welcome_sign"], (sp.x, sp.y + 0.1, up_h0 - 1.9), math.pi, 0.8, extrude=0.02, mat=MAT["KIA_White"])

    # 지붕 위 글자 (GWANGJU KIA · CHAMPIONS FIELD) + 홈 뒤 지붕 태양광 패널
    for wi, wm in enumerate(FEAT["roof_wordmarks"]):
        roof_letters(f"Roof_Wordmark_{wi}", wm["text"], wm["phi_from"], wm["phi_to"], bowl, 8.0)
    if MAT.get("Roof_Logo"):
        for li, (pa, pb) in enumerate(((100.0, 56.0), (-56.0, -80.0))):
            roof_logo(f"Roof_KIA_Logo_{li}", pa, pb, bowl)
    sol = MeshBuf()
    sa = V(FEAT["roof_solar_phi_abs_deg"])
    for ph0 in frange(sa, 360 - sa, 2.4 if lod <= 1 else 4.8):
        ph = ph0 if ph0 <= 180 else ph0 - 360
        for k in range(4):
            dd = back - span + 4.0 + k * 3.6
            t = (dd - (back - span)) / span
            p = pos(ph, boundary(ph) + dd)
            sol.box((p.x, p.y, roof_z(t) + 0.2), (2.6, 3.2, 0.1), rotz=math.radians(-ph), uv_scale=1.0)
    sol.build("Roof_Solar_Panels", MAT["Solar"])


def build_exterior(lod, bowl):
    rng = random.Random(23)
    back = bowl.upper[1] + 0.6
    # 바깥 광장·지면
    g = MeshBuf()
    s = 460
    g.add([Vector((-s, -s + 60, -0.05)), Vector((s, -s + 60, -0.05)), Vector((s, s + 60, -0.05)), Vector((-s, s + 60, -0.05))],
          [(0, 1, 2, 3)], [(0, 0), (s / 4, 0), (s / 4, s / 4), (0, s / 4)])
    g.build("Ground_Plaza", MAT["Ground_Out"], coll="Exterior")
    # 유리 출입구 (외벽 아래)
    gates = MeshBuf()
    for ph in (-150, -120, -90, 90, 120, 150):
        p = pos(ph, boundary(ph) + back + 0.05)
        gates.box((p.x, p.y, 2.4), (9.0, 0.3, 4.8), rotz=math.radians(-ph))
    gates.build("Gate_Glass", MAT["Gate_Glass"], coll="Exterior")

    # 중앙 출입구 (홈 뒤): 회색 금속 타워 + KIA 문자 + CHAMPIONS FIELD 간판 + 붉은 현수막 + 유리문
    o = pos(180, 1.0)                  # 바깥 방향
    right = Vector((-o.y, o.x, 0))     # 밖에서 볼 때 오른쪽
    ec = pos(180, boundary(180) + back + 2.6)
    ent = MeshBuf()
    ent.box((ec.x, ec.y, 13.0), (28.0, 5.0, 26.0))
    ent.build("Main_Entrance_Tower", MAT["Roof_Gray"], coll="Exterior")
    front = ec + o * 2.56
    wordmark("Main_Entrance_KIA", "KIA", (front.x, front.y, 21.0), 0.0, 4.2, extrude=0.3, mat=MAT["KIA_Black"])
    if MAT.get("Champions_Logo"):
        screen_quad("Main_Entrance_Sign", front + o * 0.02, right, 9.0, 15.2, 4.5, MAT["Champions_Logo"])
    if MAT.get("Entrance_Banner"):
        screen_quad("Main_Entrance_Banner", front + o * 0.03, right, 24.0, 6.6, 6.0, MAT["Entrance_Banner"])
    screen_quad("Main_Entrance_Doors", front + o * 0.03, right, 14.0, 0.0, 5.4, MAT["Gate_Glass"])

    # 경기장 외부 대형 계단 (외벽을 따라 2층 콘코스로 오르는 경사 계단)
    stairs = MeshBuf()
    rails = MeshBuf()
    h_top = bowl.h_club
    for ph, dirs in ((-150, 1), (-118, 1), (118, -1), (150, -1)):
        P = pos(ph, boundary(ph) + back + 0.2)
        a = pos(ph + 0.5, boundary(ph + 0.5) + back)
        b = pos(ph - 0.5, boundary(ph - 0.5) + back)
        t = (b - a); t.z = 0; t.normalize(); t = t * dirs
        nout = Vector((t.y, -t.x, 0))
        if nout.dot(Vector((P.x, P.y, 0))) < 0:
            nout = -nout
        L, W = h_top / 0.55, 4.0
        A, B_ = P, P + nout * W
        C, D = B_ + t * L, A + t * L
        up = Vector((0, 0, h_top))
        vs = [A, B_, C, D, A + up, B_ + up]
        stairs.add(vs, [(4, 5, 2, 3), (0, 1, 5, 4), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)])
        if lod <= 1:
            for k in range(9):
                q = A + nout * W + t * (L * k / 8)
                rails.box((q.x, q.y, h_top * (1 - k / 8) + 0.5), (0.08, 0.08, 1.0))
    stairs.build("Exterior_Stairs", MAT["Concrete"], coll="Exterior")
    rails.build("Exterior_Stair_Rails", MAT["Metal"], coll="Exterior")

    # 주변 도로: 3루 쪽 대로 · 외야 뒤 도로 · 1루 쪽 도로 · 홈 뒤 도로 (+ 차선)
    roads, lines = MeshBuf(), MeshBuf()
    specs = [(Vector((-128, 30, 0)), Vector((0.32, 0.95, 0)), 620, 28),
             (Vector((0, 218, 0)), Vector((1, 0, 0)), 620, 14),
             (Vector((138, 40, 0)), Vector((-0.28, 0.96, 0)), 620, 18),
             (Vector((0, -160, 0)), Vector((1, 0.12, 0)), 520, 18)]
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

    # 3루 쪽 하천 (대로 너머) + 둔치 잔디
    st = EXT["stream"]
    wat, bank = MeshBuf(), MeshBuf()
    c0, d0 = Vector((-128, 30, 0)), Vector((0.32, 0.95, 0)).normalized()
    nrm = Vector((-d0.y, d0.x, 0))
    cc = c0 + nrm * st["offset_m"]
    rot = math.atan2(d0.y, d0.x)
    wat.box((cc.x, cc.y, -0.6), (700, st["width_m"], 0.1), rotz=rot)
    for sg in (-1, 1):
        q = cc + nrm * (sg * (st["width_m"] / 2 + 6))
        bank.box((q.x, q.y, -0.3), (700, 12, 0.1), rotz=rot)
    wat.build("Stream_Water", MAT["Water"], coll="Exterior")
    bank.build("Stream_Banks", MAT["Lawn"], coll="Exterior")

    # 주차장 (1루 쪽 · 홈 뒤) + 주차선
    lots, plines = MeshBuf(), MeshBuf()
    for (cx, cy, w, h) in ((95, -60, 44, 60), (100, 120, 50, 44), (-60, -120, 60, 30)):
        lots.box((cx, cy, -0.01), (w, h, 0.03))
        if lod <= 1:
            for x in frange(cx - w / 2 + 2, cx + w / 2 - 2, 2.6):
                plines.box((x, cy - h / 4, 0.01), (0.12, 5.0, 0.02))
                plines.box((x, cy + h / 4, 0.01), (0.12, 5.0, 0.02))
    lots.build("Parking_Lots", MAT["Asphalt"], coll="Exterior")
    plines.build("Parking_Lines", MAT["Road_Line"], coll="Exterior")

    # 보조 야구장 (홈~1루 뒤 바깥): 부채꼴 잔디 + 내야 흙 + 낮은 관중석 + 조명
    pf = EXT["practice_field"]
    hp = pos(pf["phi_deg"], pf["distance_m"] - pf["radius_m"] * 0.45)
    ax = pos(pf["phi_deg"], 1.0)
    Rr = pf["radius_m"]
    fan = MeshBuf()
    vs = [Vector((hp.x, hp.y, 0.02))]
    base_a = math.atan2(ax.y, ax.x)
    for k in range(13):
        a = base_a - math.pi / 4 + (math.pi / 2) * k / 12
        vs.append(Vector((hp.x + math.cos(a) * Rr, hp.y + math.sin(a) * Rr, 0.02)))
    fan.add(vs, [(0, k + 1, k + 2) for k in range(12)])
    fan.build("Practice_Field_Grass", MAT["Lawn"], coll="Exterior")
    pd = MeshBuf()
    q = hp + ax * 13.0
    pd.box((q.x, q.y, 0.03), (19.4, 19.4, 0.02), rotz=base_a + math.pi / 4)
    pd.build("Practice_Field_Dirt", MAT["Dirt"], coll="Exterior")
    pst, pl = MeshBuf(), MeshBuf()
    for k in range(9):
        a = base_a + math.pi - math.pi / 3 + (2 * math.pi / 3) * k / 8
        q = Vector((hp.x + math.cos(a) * 16, hp.y + math.sin(a) * 16, 0))
        pst.box((q.x, q.y, 1.5), (8.0, 4.0, 3.0), rotz=a + math.pi / 2)
    for a in (-0.7, 0.7):
        q = Vector((hp.x + math.cos(base_a + a) * (Rr + 4), hp.y + math.sin(base_a + a) * (Rr + 4), 0))
        pl.box((q.x, q.y, 16), (0.8, 0.8, 32))
        pl.box((q.x, q.y, 33), (5.0, 0.8, 2.5), rotz=base_a + a + math.pi / 2)
    pst.build("Practice_Field_Stands", MAT["Concrete"], coll="Exterior")
    pl.build("Practice_Field_Lights", MAT["Metal"], coll="Exterior")
    pf_c = hp + ax * (Rr * 0.5)

    def blocked(p, margin=0.0):
        if (p - pf_c).length < Rr + 20 + margin:
            return True
        for c, d, L, W in specs:
            dn = d.normalized()
            v = p - c
            along = v.dot(dn)
            across = abs(v.x * -dn.y + v.y * dn.x)
            if abs(along) < L / 2 and across < W / 2 + 10 + margin:
                return True
        # 하천
        v = p - cc
        if abs(v.x * -d0.y + v.y * d0.x) < st["width_m"] / 2 + 14:
            return True
        return False

    # 외야 뒤 저층 주택·상가 (지붕 색 3종)
    lo_r, hi_r = V(EXT["lowrise_ring_m"])
    walls = MeshBuf()
    roofs = {k: MeshBuf() for k in ("House_Roof_Red", "House_Roof_Blue", "House_Roof_Green")}
    n_house = {0: 260, 1: 150, 2: 50}[lod]
    k = tries = 0
    while k < n_house and tries < 6000:
        tries += 1
        ph = rng.uniform(-75, 95)
        r = rng.uniform(lo_r, hi_r)
        p = pos(ph, r)
        if blocked(p):
            continue
        w_, d_, h_ = rng.uniform(9, 18), rng.uniform(8, 14), rng.uniform(5, 14)
        rot = math.radians(-ph + rng.choice([0, 90]) + rng.uniform(-10, 10))
        walls.box((p.x, p.y, h_ / 2), (w_, d_, h_), rotz=rot, uv_scale=8.0)
        roofs[rng.choice(list(roofs))].box((p.x, p.y, h_ + 0.25), (w_ + 0.6, d_ + 0.6, 0.5), rotz=rot)
        k += 1
    walls.build("City_Lowrise", MAT["Lowrise"], coll="Exterior")
    for nm, b_ in roofs.items():
        b_.build(f"City_Lowrise_{nm}", MAT[nm], coll="Exterior")

    # 아파트 단지 (3루·좌측 외야 뒤 + 원거리)
    apts = MeshBuf()
    lo, hi = V(EXT["apartment_ring_m"])
    n_apt = {0: 80, 1: 46, 2: 18}[lod]
    k = tries = 0
    while k < n_apt and tries < 3000:
        tries += 1
        ph = rng.uniform(-170, -30) if rng.random() < 0.65 else rng.uniform(-30, 170)
        r = rng.uniform(lo, hi) if ph < -30 else rng.uniform(hi - 60, hi + 120)
        p = pos(ph, r)
        if blocked(p, 8):
            continue
        w_, d_, h_ = rng.uniform(30, 48), rng.uniform(12, 16), rng.uniform(40, 95)
        rot = math.radians(-ph + rng.choice([0, 90]) + rng.uniform(-8, 8))
        apts.box((p.x, p.y, h_ / 2), (w_, d_, h_), rotz=rot, uv_scale=16.0)
        k += 1
    apts.build("City_Apartments", MAT["Apartment"], coll="Exterior")

    # 가로수·녹지 (도로를 따라 + 외야 담장 뒤 녹지)
    if lod <= 1:
        trees, trunks = MeshBuf(), MeshBuf()
        spots = []
        for c, d, L, W in specs:
            d = d.normalized()
            nrm2 = Vector((-d.y, d.x, 0))
            for t in frange(-L / 2 + 6, L / 2 - 6, 10.0 if lod == 0 else 18.0):
                for sgn in (-1, 1):
                    spots.append(c + d * t + nrm2 * (sgn * (W / 2 + 3.0)))
        for ph in frange(-40, 40, 3.5 if lod == 0 else 7.0):
            spots.append(pos(ph, fence_r(ph) + 30 + rng.uniform(-3, 6)))
        for p in spots:
            if p.length < 150 and not (abs(phi_of(p.x, p.y)) < 45 and p.length > fence_r(phi_of(p.x, p.y)) + 24):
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

    # 원거리 배경: 광주 도심 실루엣 (640m) + 무등산 능선 (1200m) — 경기장 내부 요소 없음
    if MAT.get("City_Backdrop"):
        bpth = [pos(ph, 640.0) for ph in frange(-170.0, 170.0, 4.0)]
        sweep("City_Backdrop", bpth, [(0.0, 0.0), (0.0, 120.0)], MAT["City_Backdrop"], coll="Exterior",
              u_tile=120.0 * MAT["City_Backdrop"].get("aspect", 4.0), v_tile=120.0)
    if MAT.get("Mountain_Backdrop"):
        mr = V(EXT["mountain_ridge_m"])
        mpth = [pos(ph, mr) for ph in frange(-120.0, 120.0, 4.0)]
        sweep("Mountain_Backdrop", mpth, [(0.0, 0.0), (0.0, 150.0)], MAT["Mountain_Backdrop"], coll="Exterior", u_tile=2400.0, v_tile=150.0)


# ─────────────────────────────── 관중 이미지 (3D 관중 모델 렌더) ───────────────────────────────
CROWD_TWO_ROWS = False


def render_crowd_images(out_dir):
    """kia_crowd_01/02.png — 관중 3D 모델을 정면에서 렌더한 투명 배경 이미지.
    crowd/crowd_kia.glb → KT 구장 관중 모델(2열, 붉은·검은 유니폼) → 게임 기본 관중 모델 crowd_a/b.glb 순으로 사용"""
    global CROWD_TWO_ROWS
    src = ARGS["crowd_models"] or os.path.join(HERE, "..", "..", "public", "live3d", "models")
    imgs = []
    # KIA 전용 관중 모델이 있으면 사용, 없으면 KT 구장의 붉은·검은 유니폼 관중 모델(2열)을 공유
    own = next((p for p in (os.path.join(HERE, "crowd", "crowd_kia.glb"),
                            os.path.join(HERE, "..", "kt_wiz_park", "crowd", "crowd_kt.glb")) if os.path.exists(p)), None)
    if own:
        src = os.path.dirname(own)
        jobs = [(os.path.basename(own), 0.0), (os.path.basename(own), 14.0)]
        CROWD_TWO_ROWS = True
    else:
        jobs = [("crowd_a.glb", 0.0), ("crowd_b.glb", 0.0)]
    for i, (f, yaw_deg) in enumerate(jobs):
        path = os.path.join(src, f)
        target = os.path.join(TEX_DIR, f"kia_crowd_{i + 1:02d}.png")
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
            imgs.append(load_image(target, f"kia_crowd_{i + 1:02d}"))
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
            p = pos(ph, 95 if abs(ph) < 45 else 30, 52 if abs(ph) < 45 else 42)
            lt = bpy.data.objects.new(f"Flood_{ph}", bpy.data.lights.new(f"Flood_{ph}", "SPOT"))
            lt.data.energy = 2.6e6
            lt.data.spot_size = math.radians(70)
            lt.data.color = (1.0, 0.97, 0.9)
            lt.location = p
            target = Vector((0, 55, 0)) - p
            lt.rotation_euler = target.to_track_quat("-Z", "Y").to_euler()
            sc.collection.objects.link(lt)


CAMERAS = {
    "01_top_aerial": {"loc": (0, 55, 340), "target": (0, 55, 0), "ortho": 330, "lens": None},
    "02_full_view": {"loc": (-175, 255, 135), "target": (0, 30, 0), "lens": 26},
    "03_pitcher_broadcast": {"loc": (2.0, 127.5, 14.0), "target": (0, 0, 1.0), "lens": 300},
    "04_behind_home": {"loc": (0, -34.0, 26.0), "target": (0, 60, 0), "lens": 22},
    "05_outfield_stands": {"loc": (44, 24, 15), "target": (-45, 100, 8), "lens": 22},
    "06_night_game": {"loc": (150, -150, 115), "target": (0, 50, 0), "lens": 26},
}
# 방송 카메라 (챔피언스 필드 구조 기준 — 중앙 카메라는 전광판 관리동 앞, 게임 연동용 좌표만 기록)
BROADCAST_CAMERAS = {
    "pitcher_broadcast_cf": {"loc": (2.0, 127.5, 14.0), "target": (0, 0, 1.0), "lens": 300},
    "behind_home": {"loc": (0, -24.5, 6.5), "target": (0, 30, 1.0), "lens": 40},
    "first_base_side": {"loc": (40, 7, 10), "target": (-6, 22, 1), "lens": 45},
    "third_base_side": {"loc": (-40, 7, 10), "target": (6, 22, 1), "lens": 45},
    "infield_wide": {"loc": (0, -44, 33), "target": (0, 25, 0), "lens": 30},
    "outfield_tracking": {"loc": (0, -20, 24), "target": (0, 92, 4), "lens": 35},
    "homerun_tracking": {"loc": (0, -28, 37), "target": (0, 118, 10), "lens": 28},
    "player_closeup": {"loc": (4, -6, 1.7), "target": (0.9, 0, 1.4), "lens": 85},
    "aerial": {"loc": (0, 55, 280), "target": (0, 55, 0), "lens": 24},
    "pregame_overview": {"loc": (-175, 255, 135), "target": (0, 30, 0), "lens": 26},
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
    with open(os.path.join(out_dir, "kia_camera_positions.json"), "w", encoding="utf-8") as f:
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
