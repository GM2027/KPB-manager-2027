"""
KBO GM 2027 — 인천 SSG 랜더스필드(문학야구장) 절차 모델 생성 (Blender Python API)

잠실야구장 제작 시스템(기하·좌석 GPU 인스턴싱·관중 빌보드·LOD·내보내기)의 공통 부분을 그대로 쓰고,
랜더스필드 고유 구조는 파일 아래쪽 'SSG 랜더스필드 전용 구현' 에서 따로 정의한다:
  · 원호형 내야 관중석(녹색 일반석 · 청록 내야석 · 포수 뒤 검은 프리미엄 · 녹색 상층석) + 스카이박스 층
  · 3루 쪽 ~ 홈 뒤 ~ 1루 일부 상층 위 흰색 반복 삼각 막구조 지붕(톱니형 앞 끝) · 흰 철골 마스트·케이블
  · 곡선 외야 담장(좌우 95 · 좌우중간 115 · 중앙 120m · 2.42m) · 녹색 펜스 보호 패드 · 노란 상단 라인
  · 중앙 외야 초대형 빅보드(LED 63.398 × 17.962m 독립 메시 · 사용자 프레임/상단 장식/후면 이미지 · 관리 통로 · 좌우 광고)
  · 몰리스 그린존(경사 잔디·피크닉 매트) · 바비큐존(3단 테라스·테이블) · 외야 파티덱 · 홈런 커플존 · 외야 패밀리존 · 외야 정자
  · 1루 홈 더그아웃·응원단상 · 3루 원정 응원석 · 백네트·보호망 · 중계석·기자석·기록실 · 선수 출입 터널
  · 문학종합경기장(흰 텐트형 지붕) · 문학산 녹지 · 인천 고층 아파트 · 도로 · 원거리 파노라마
SSG 단일 테마: 광고·로고는 GLB 에 구움 (사용자 이미지 = textures/ssg, textures/surfaces).

실행:
  blender -b --python generate_ssg_landers_field.py -- [--out <폴더>] [--no-render] [--lods 0,1,2]

좌표: Blender Z 위 · 홈플레이트 꼭짓점 = 원점 · 중견수 = +Y · 1루 = +X (1 단위 = 1m)
      → glTF(Y 위) 내보내기 시 중견수 = -Z, 1루 = +X : 게임 3D 중계 좌표와 같음.
"""
import bpy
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
    a = {"out": None, "textures": None, "crowd_models": None, "render": True, "lods": [0, 1, 2], "variant": "classic",
         "theme": "ssg"}
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == "--out":
            a["out"] = argv[i + 1]; i += 2
        elif k == "--textures":
            a["textures"] = argv[i + 1]; i += 2
        elif k == "--crowd-models":
            a["crowd_models"] = argv[i + 1]; i += 2
        elif k == "--variant":
            a["variant"] = argv[i + 1]; i += 2
        elif k == "--theme":
            a["theme"] = argv[i + 1]; i += 2
        elif k == "--no-render":
            a["render"] = False; i += 1
        elif k == "--lods":
            a["lods"] = [int(x) for x in argv[i + 1].split(",")]; i += 2
        else:
            i += 1
    return a


ARGS = parse_args()
ALT = False   # SSG: 대체 구장 변형 없음 (청라 돔은 별도 ID 로 추후 제작)
CFG_FILE = "ssg_stadium_config.json"
with open(os.path.join(HERE, CFG_FILE), encoding="utf-8-sig") as f:
    CFG = json.load(f)
if ARGS["out"] is None:
    ARGS["out"] = os.path.join(HERE, "out", CFG["out_name"])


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
BACKSTOP = V(FLD["backstop_distance_m"])
UPPER_FROM = V(BOWL.get("upper_phi_abs_from_deg", 999.0))
OUT_NAME = CFG["out_name"]
THEME = ARGS["theme"]


# ─────────────────────────────── 기하 ───────────────────────────────
def pos(phi, r, z=0.0):
    a = math.radians(phi)
    return Vector((math.sin(a) * r, math.cos(a) * r, z))


def phi_of(x, y):
    return math.degrees(math.atan2(x, y))


def fence_r(phi):
    """곡선 담장: 5점 smoothstep 보간 (게임 fenceDistanceAt 과 같은 식)"""
    d = max(-45.0, min(45.0, phi))
    for (a0, v0), (a1, v1) in zip(FENCE_PTS, FENCE_PTS[1:]):
        if a0 <= d <= a1:
            t = (d - a0) / (a1 - a0)
            s = t * t * (3 - 2 * t)
            return v0 + (v1 - v0) * s
    return V(OFF["center_m"])


def boundary(phi):
    """경기장 경계 — 페어 = 곡선 담장, 파울 = 파울라인과 평행한 벽, 홈 뒤 = 원호 (반경 BACKSTOP)"""
    a = abs(phi)
    if a <= 45:
        return fence_r(phi)
    edge = V(OFF["right_m"]) if phi > 0 else V(OFF["left_m"])
    s = math.sin(math.radians(a - 45))
    wall = FOUL_W / s if s > 1e-3 else 1e9
    return min(edge, wall, max(BACKSTOP, 0.0) if a > 100 else 1e9)


def pocket(phi):
    """불펜 자리: 1·3루 파울 지역 관중석 앞을 파낸 깊이 (1.5도 경사)"""
    rng_ = V(FEAT.get("bullpen_phi_abs_deg", []))
    if not rng_:
        return 0.0
    a0, a1 = rng_
    a = abs(phi)
    P = V(BOWL.get("bullpen_pocket_m", 0.0))
    if a < a0 - POCKET_IN or a > a1 + POCKET_OUT:
        return 0.0
    if a < a0:
        t = (a - (a0 - POCKET_IN)) / POCKET_IN
    elif a > a1:
        t = ((a1 + POCKET_OUT) - a) / POCKET_OUT
    else:
        return P
    return P * t * t * (3 - 2 * t)


POCKET_IN, POCKET_OUT = 6.0, 22.0


ROOF_GEOM = {}


def bowl_r(phi):
    return boundary(phi) + pocket(phi)


def has_upper(p):
    return abs(p) >= UPPER_FROM


def path_points(phis, rfun):
    return [pos(p, rfun(p)) for p in phis]


def frange(a, b, step):
    n = max(1, int(round(abs(b - a) / step)))
    return [a + (b - a) * i / n for i in range(n + 1)]


def infield_path(step):
    """3루 쪽 폴(-45) → 홈 뒤(±180) → 1루 쪽 폴(+45)"""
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


def outward(p, tg):
    n = Vector((tg.y, -tg.x, 0))
    if n.dot(Vector((p.x, p.y, 0))) < 0:
        n = -n
    return n


# ─────────────────────────────── 메시 도우미 ───────────────────────────────
COL = {}


def collection(name):
    if name in COL:
        return COL[name]
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    COL[name] = c
    return c


def make_obj(name, verts, faces, mat=None, uvs=None, coll="Structure"):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if uvs is not None:
        uvl = me.uv_layers.new(name="UVMap")
        data = np.zeros(len(me.loops) * 2, dtype=np.float32)
        vi = np.zeros(len(me.loops), dtype=np.int32)
        me.loops.foreach_get("vertex_index", vi)
        uva = np.asarray(uvs, dtype=np.float32)
        data[0::2] = uva[vi, 0]
        data[1::2] = uva[vi, 1]
        uvl.data.foreach_set("uv", data)
    if mat is not None:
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
        for fc in faces:
            vs = [corners[i] for i in fc]
            e1 = (vs[1] - vs[0]).length
            e2 = (vs[3] - vs[0]).length
            uvs = [(0, 0), (e1 / uv_scale, 0), (e1 / uv_scale, e2 / uv_scale), (0, e2 / uv_scale)]
            self.add(vs, [(0, 1, 2, 3)], uvs)

    def quad(self, a, b, z0, z1, uv=(0, 0, 1, 1)):
        """a→b 수평 선분 위 세로 판 (보는 사람 기준 a = 왼쪽)"""
        u0, v0, u1, v1 = uv
        self.add([Vector((a.x, a.y, z0)), Vector((b.x, b.y, z0)), Vector((b.x, b.y, z1)), Vector((a.x, a.y, z1))],
                 [(0, 1, 2, 3)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])

    def build(self, name, mat, coll="Structure"):
        if not self.f:
            return None
        return make_obj(name, self.v, self.f, mat=mat, uvs=self.uv, coll=coll)


def sweep(name, pts, profile, mat, coll="Structure", u_tile=4.0, v_tile=4.0, closed_profile=False):
    """경로(바닥 평면 폴리라인) × 단면[(바깥쪽 거리 d, 높이 h)] → 띠 메시"""
    if len(pts) < 2:
        return None
    normals = miter_normals(pts)
    s = cumlen(pts)
    m = len(profile)
    verts, uvs, faces = [], [], []
    for i, p in enumerate(pts):
        acc = 0.0
        for j, (d, h) in enumerate(profile):
            if j > 0:
                pd, ph = profile[j - 1]
                acc += math.hypot(d - pd, h - ph)
            q = p + normals[i] * d
            verts.append(Vector((q.x, q.y, h)))
            uvs.append((s[i] / u_tile, acc / v_tile))
    jn = m if closed_profile else m - 1
    for i in range(len(pts) - 1):
        for j in range(jn):
            j2 = (j + 1) % m
            a, b = i * m + j, i * m + j2
            c, d = (i + 1) * m + j2, (i + 1) * m + j
            faces.append((a, d, c, b))
    return make_obj(name, verts, faces, mat=mat, uvs=uvs, coll=coll)


def split_runs(phis, keep):
    runs, cur = [], []
    for p in phis:
        if keep(p):
            cur.append(p)
        elif cur:
            runs.append(cur); cur = []
    if cur:
        runs.append(cur)
    return [r for r in runs if len(r) >= 2]


def key_runs(phis, keyfn):
    """phi 열을 keyfn 값이 같은 연속 구간으로 (이웃 구간과 경계 점 공유 → 틈 없음)"""
    runs = []
    cur_k, cur = None, []
    for p in phis:
        k = keyfn(p)
        if k != cur_k and cur:
            cur.append(p)
            runs.append((cur_k, cur))
            cur = [p]
        elif not cur:
            cur = [p]
        else:
            cur.append(p)
        cur_k = k
    if len(cur) >= 2:
        runs.append((cur_k, cur))
    return runs


def lower_color(phi):
    a = abs(phi)
    for lo, hi, key in V(BOWL["lower_color_zones"]):
        if lo <= a <= hi:
            return key
    return "green"


# ─────────────────────────────── 텍스처 · 재질 ───────────────────────────────
TEX_DIR = None
PHOTO_DIR = os.path.join(HERE, "textures")
SURF_DIR = os.path.join(PHOTO_DIR, "surfaces")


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


def save_image(name, rgba, folder=None):
    """rgba: (h, w, 4) float 0..1, 위쪽 행 먼저"""
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(rgba[::-1]).astype(np.float32).ravel())
    path = os.path.join(folder or TEX_DIR, name + ".png")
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


def asset(rel):
    """textures/<rel> 이 있으면 불러오기 (테마 로고·광고 등 별도 이미지 파일)"""
    p = os.path.join(PHOTO_DIR, rel)
    return load_image(p, os.path.splitext(os.path.basename(rel))[0]) if os.path.exists(p) else None


def surface(name, gen):
    """표면 텍스처: textures/surfaces/<name>.png 가 있으면 사용(사용자 사진으로 교체 가능), 없으면 절차 생성 후 저장"""
    os.makedirs(SURF_DIR, exist_ok=True)
    for ext in (".png", ".jpg"):
        p = os.path.join(SURF_DIR, name + ext)
        if os.path.exists(p):
            return load_image(p, name)
    return save_image(name, gen(), folder=SURF_DIR)


def g_concrete(base, var=0.08, size=512, seed=1):
    def f():
        n = np_noise(size, 6, seed) - 0.5
        n2 = np_noise(size, 40, seed + 7) - 0.5
        c = np.zeros((size, size, 4), dtype=np.float32)
        for k in range(3):
            c[..., k] = np.clip(base[k] + n * var * 2 + n2 * var, 0, 1)
        c[..., 3] = 1
        return c
    return f


def g_panel(base, line, cols=4, rows=1, size=512, var=0.03, seed=2):
    """이음선 패널 (펜스 패드·전광판 프레임·철골·지붕 패널) — UV 반복 타일"""
    def f():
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
        return c
    return f


def g_seat_row(seat, size=512):
    """좌석 열 텍스처 (한 타일 = 4열 × 4석): 각 열 아래 = 콘크리트 챌판, 위 = 의자 등받이·좌판 + 컵홀더 점"""
    def f():
        c = np.zeros((size, size, 4), dtype=np.float32)
        c[..., :3] = 0.55; c[..., 3] = 1
        yy, xx = np.mgrid[0:size, 0:size]
        row_h = size // 4
        ry = yy % row_h
        seat_w = size // 4
        gap = (xx % seat_w) < seat_w * 0.1
        band = (ry > row_h * 0.3) & (ry < row_h * 0.86) & ~gap
        c[band, :3] = seat
        hi = (ry > row_h * 0.3) & (ry < row_h * 0.38) & ~gap
        c[hi, :3] = np.clip(np.array(seat) * 1.3 + 0.05, 0, 1)
        cup = (ry > row_h * 0.6) & (ry < row_h * 0.66) & ((xx % seat_w) > seat_w * 0.02) & ((xx % seat_w) < seat_w * 0.08)
        c[cup, :3] = 0.12
        return c
    return f


def g_net(size=256):
    def f():
        c = np.zeros((size, size, 4), dtype=np.float32)
        yy, xx = np.mgrid[0:size, 0:size]
        cell = size // 8
        line = ((xx + yy) % cell < 2) | ((xx - yy) % cell < 2)
        c[line] = [0.12, 0.12, 0.12, 0.9]
        return c
    return f


def g_led(size=512):
    def f():
        c = np.zeros((size // 2, size, 4), dtype=np.float32)
        c[..., :3] = [0.02, 0.03, 0.06]; c[..., 3] = 1
        yy, xx = np.mgrid[0:size // 2, 0:size]
        band = (yy > size * 0.04) & (yy < size * 0.12)
        c[band, :3] = [0.76, 0.05, 0.3]
        for i in range(9):
            cell = (xx > size * (0.08 + i * 0.09)) & (xx < size * (0.15 + i * 0.09)) & (yy > size * 0.2) & (yy < size * 0.3)
            c[cell, :3] = [0.9, 0.9, 0.85]
        return c
    return f


def g_city(w=4096, h=640, seed=11):
    """서울 원거리 스카이라인 파노라마 (아파트·업무 빌딩·초고층 타워 실루엣, 투명 하늘). 야구장 요소 없음"""
    def f():
        rng = np.random.default_rng(seed)
        c = np.zeros((h, w, 4), dtype=np.float32)
        # 먼 산 능선
        xs = np.arange(w)
        ridge = (h * 0.55 + np.sin(xs / w * 7.0) * h * 0.08 + np.sin(xs / w * 23.0 + 1.3) * h * 0.035).astype(int)
        for x in range(w):
            c[ridge[x]:h, x, :3] = [0.48, 0.55, 0.6]
            c[ridge[x]:h, x, 3] = 1
        x = 0
        while x < w:
            bw = int(rng.integers(30, 90))
            kind = rng.random()
            if kind < 0.6:   # 아파트 (밝은 판상형)
                bh = int(rng.integers(int(h * 0.18), int(h * 0.42)))
                tone = rng.choice([0.86, 0.82, 0.78, 0.9])
                tint = np.array([tone, tone * 0.98, tone * 0.95])
            else:            # 업무 빌딩 (유리·짙은 색)
                bh = int(rng.integers(int(h * 0.25), int(h * 0.6)))
                tone = rng.choice([0.45, 0.52, 0.6, 0.38])
                tint = np.array([tone * 0.9, tone, tone * 1.1])
            top = h - bh
            c[top:h, x:x + bw, :3] = tint
            c[top:h, x:x + bw, 3] = 1
            for yy in range(top + 5, h - 3, 8):
                for xx in range(x + 3, x + bw - 3, 7):
                    c[yy:yy + 3, xx:xx + 4, :3] = tint * 0.6
            x += bw + int(rng.integers(4, 26))
        # 초고층 타워 실루엣 (원거리 랜드마크)
        tx = int(w * 0.38)
        for yy in range(int(h * 0.02), h):
            t = max(0.0, (yy - h * 0.02) / (h * 0.98))
            half = int(8 + 34 * t ** 0.8)
            c[yy, tx - half:tx + half, :3] = [0.62, 0.68, 0.74]
            c[yy, tx - half:tx + half, 3] = 1
        return c
    return f


MAT = {}


def principled(name, color=(0.5, 0.5, 0.5), rough=0.8, metal=0.0, img=None, emis=None, emis_strength=0.0,
               alpha_img=False, emis_img=False):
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
    m = principled(name, tint, rough=0.05)
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Alpha"].default_value = alpha
    for attr, val in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
        try:
            setattr(m, attr, val)
        except Exception:
            pass
    return m


SEAT_COLORS = {
    "red": (0.7, 0.07, 0.1), "orange": (0.9, 0.4, 0.06), "blue": (0.04, 0.24, 0.62), "upper": (0.05, 0.08, 0.24),
    "green": (0.1, 0.42, 0.2), "premium": (0.045, 0.045, 0.05), "covered": (0.32, 0.38, 0.44),
}
SEAT_FILES = {"red": "lg_seat_red", "orange": "lg_seat_orange", "blue": "lg_seat_blue", "upper": "lg_seat_navy",
              "green": "lg_seat_green", "premium": "lg_seat_premium", "covered": "seat_cover_tarp"}
TEAM_COL = {"lg": ((0.76, 0.02, 0.32), (0.1, 0.1, 0.1)), "doosan": ((0.075, 0.07, 0.19), (0.93, 0.11, 0.14))}
AD_COLS, AD_ROWS = 4, 7       # 광고 아틀라스 2048×896 (칸 512×128) = 28칸
AD_SLOTS = AD_COLS * AD_ROWS
# 좌석 사진 한 장의 (가로 좌석 수, 세로 열 수) — 사용자 제공 좌석 사진 기준 (UV 반복 길이 계산)
SEAT_TILE = {"upper": (8, 5), "red": (8, 4), "orange": (8, 4), "premium": (7, 4), "green": (8, 5), "blue": (7, 4.6), "covered": (4, 4)}


def seat_uv(key, depth, rise):
    n, rows = SEAT_TILE.get(key, (4, 4))
    return n * 0.55, (depth + rise) * rows


def ad_uv(slot):
    col, row = slot % AD_COLS, slot // AD_COLS
    return col / AD_COLS, 1 - (row + 1) / AD_ROWS, (col + 1) / AD_COLS, 1 - row / AD_ROWS


def build_materials(lod):
    tx = ARGS["textures"] or os.path.join(HERE, "..", "..", "public", "live3d", "textures")
    # 공통 잔디·흙 텍스처 재사용 (게임 그라운드와 같은 사진)
    g_light = load_image(os.path.join(tx, "grass_light.jpg"), "grass_light")
    g_dark = load_image(os.path.join(tx, "grass_dark.jpg"), "grass_dark")
    dirt = load_image(os.path.join(tx, "dirt.jpg"), "dirt")
    principled("Grass_Light", img=g_light, rough=0.95)
    principled("Grass_Dark", img=g_dark, rough=0.95)
    jd = os.path.join(SURF_DIR, "jamsil_dirt.jpg")
    principled("Dirt", img=load_image(jd, "jamsil_dirt") if os.path.exists(jd) else dirt, rough=1.0)
    principled("Chalk", (0.95, 0.95, 0.93), rough=0.7)
    # 잠실 전용 표면 텍스처 (textures/surfaces/*.png — 같은 이름의 사진으로 교체 가능, UV 반복 타일)
    principled("Concrete", img=surface("concrete_gray", g_concrete((0.6, 0.6, 0.59), seed=3)), rough=0.9)
    principled("Concrete_Dark", img=surface("concrete_dark", g_concrete((0.28, 0.29, 0.31), seed=5)), rough=0.85)
    principled("Facade_Panel", img=surface("lg_facade_concrete", g_concrete((0.83, 0.83, 0.81), var=0.04, seed=11)), rough=0.8)
    principled("Tower_Concrete", img=surface("lg_light_tower_concrete", g_panel((0.86, 0.86, 0.84), (0.72, 0.72, 0.7), cols=2, rows=6, var=0.05, seed=13)),
               rough=0.75)
    principled("Metal", (0.8, 0.81, 0.82), rough=0.35, metal=0.6)
    principled("Metal_Dark", (0.07, 0.075, 0.08), rough=0.45, metal=0.6)
    for key, col in SEAT_COLORS.items():
        principled(f"Seat_{key.capitalize()}", col, rough=0.5)
        principled(f"Seat_Row_{key.capitalize()}", img=surface(SEAT_FILES[key], g_seat_row(col)), rough=0.6)
    principled("Table_Seat", img=surface("lg_table_seat", g_panel((0.16, 0.16, 0.17), (0.08, 0.08, 0.09), cols=4, rows=2)), rough=0.5)
    pad = surface("lg_wall_padding", g_panel((0.03, 0.03, 0.035), (0.012, 0.012, 0.014), cols=3, var=0.02))
    principled("Padding", img=pad, rough=0.85)
    principled("Scoreboard_Frame", img=surface("lg_scoreboard_frame", g_panel((0.03, 0.03, 0.035), (0.09, 0.09, 0.1), cols=8, rows=4)),
               rough=0.45, metal=0.3)
    principled("Scoreboard_Back", img=surface("lg_scoreboard_back_panel", g_panel((0.3, 0.31, 0.33), (0.2, 0.2, 0.22), cols=6, rows=4)), rough=0.6, metal=0.2)
    # 사용자 제공 전광판 정면(프레임) · 후면 전체 이미지 (투명 배경)
    sf, sbk = asset("lg/lg_scoreboard_frame.png"), asset("lg/lg_scoreboard_back.png")
    if sf:
        principled("Scoreboard_Frame_Photo", img=sf, rough=0.5, metal=0.2, alpha_img=True)
    if sbk:
        principled("Scoreboard_Back_Photo", img=sbk, rough=0.6, metal=0.2, alpha_img=True)
    fh, lt = asset("lg/lg_flood_head.png"), asset("lg/lg_light_tower_frame.png")
    if fh:
        principled("Flood_Head", img=fh, rough=0.3, alpha_img=True, emis_img=True, emis_strength=1.2)
    if lt:
        principled("Light_Tower_Frame", img=lt, rough=0.4, metal=0.3, alpha_img=True)
    principled("Roof_Gray", img=surface("lg_roof_gray", g_panel((0.55, 0.57, 0.6), (0.42, 0.44, 0.47), cols=8, rows=1, var=0.04)),
               rough=0.45, metal=0.35)
    principled("Steel_White", img=surface("lg_steel_white", g_panel((0.92, 0.93, 0.94), (0.78, 0.79, 0.81), cols=8)), rough=0.4, metal=0.25)
    principled("Foul_Pole", (0.97, 0.82, 0.08), rough=0.4, metal=0.2)
    principled("Net", img=save_image("net", g_net()()), rough=0.9, alpha_img=True)
    principled("LED_Main", img=save_image("jamsil_led_main", g_led()()), rough=0.3, emis_img=True, emis_strength=1.6)
    principled("Light_Panel", (1.0, 0.98, 0.9), rough=0.2, emis=(1.0, 0.97, 0.88), emis_strength=6.0)
    principled("Facade_Light", (0.12, 0.42, 1.0), rough=0.3, emis=(0.12, 0.42, 1.0), emis_strength=3.0)
    principled("Wood_Table", (0.42, 0.28, 0.16), rough=0.6)
    principled("Interior", (0.06, 0.06, 0.07), rough=0.9)
    principled("White_Mark", (0.95, 0.95, 0.95), rough=0.6, emis=(0.95, 0.95, 0.95), emis_strength=0.2)
    principled("Ground_Out", img=surface("plaza_paving", g_concrete((0.62, 0.6, 0.57), var=0.06, seed=21)), rough=1.0)
    principled("Asphalt", img=surface("asphalt", g_concrete((0.16, 0.16, 0.17), var=0.04, seed=23)), rough=0.95)
    principled("Road_Line", (0.95, 0.95, 0.9), rough=0.6)
    principled("Lawn", img=g_dark, rough=0.95)
    principled("Apron_Turf", img=g_dark, rough=0.95)
    principled("Tree_Leaf", (0.08, 0.27, 0.1), rough=0.9)
    principled("Tree_Trunk", (0.25, 0.17, 0.1), rough=0.9)
    principled("Apartment", img=surface("seoul_apartment", g_panel((0.86, 0.85, 0.82), (0.36, 0.42, 0.48), cols=16, rows=16, var=0.02)), rough=0.9)
    principled("Office_Glass", img=surface("seoul_office_glass", g_panel((0.3, 0.38, 0.46), (0.6, 0.65, 0.7), cols=12, rows=20, var=0.04)),
               rough=0.2, metal=0.4)
    if lod <= 1:
        city = surface("lg_city_background", g_city())
        principled("City_Backdrop", img=city, rough=1.0, alpha_img=True)
        MAT["City_Backdrop"]["aspect"] = city.size[0] / max(1, city.size[1])
        principled("City_Side", img=save_image("seoul_city_side", g_city()()), rough=1.0, alpha_img=True)
    principled("Ground_Far", (0.2, 0.24, 0.2), rough=1.0)
    glass("Glass")
    glass("Gate_Glass", tint=(0.35, 0.5, 0.62), alpha=0.6)
    # ── 홈팀 테마 재질 (게임이 lg/doosan 테마 JSON 으로 실행 중 교체) ──
    pri, dark = TEAM_COL[THEME]
    principled("Theme_Primary", pri, rough=0.5, emis=pri, emis_strength=0.25)
    principled("Theme_Dark", dark, rough=0.5)
    t = THEME
    wm = "lg_twins_wordmark.png" if t == "lg" else "doosan_bears_wordmark.png"
    principled("Theme_Ads", img=asset(f"{t}/{t}_ad_atlas.jpg") or save_image("ads_fallback", g_led()()), rough=0.4,
               emis_img=True, emis_strength=0.6)
    principled("Theme_Logo", img=asset(f"{t}/{wm}"), rough=0.4, alpha_img=True, emis_img=True, emis_strength=0.5)
    principled("Theme_GroundLogo", img=asset(f"{t}/{t}_ground_logo.png"), rough=0.8, alpha_img=True)
    principled("Theme_TowerAd_L", img=asset(f"{t}/{t}_tower_ad_left.png"), rough=0.4, emis_img=True, emis_strength=0.7)
    principled("Theme_TowerAd_R", img=asset(f"{t}/{t}_tower_ad_right.png"), rough=0.4, emis_img=True, emis_strength=0.7)
    principled("Theme_Cheer_Banner", img=asset(f"{t}/{t}_cheer_banner.png"), rough=0.5, emis_img=True, emis_strength=0.4)
    principled("Theme_Dugout_Banner", img=asset(f"{t}/{t}_dugout_banner.png"), rough=0.5, emis_img=True, emis_strength=0.3)
    principled("Theme_Flag", img=asset(f"{t}/{t}_flag.png"), rough=0.6)
    # 한쪽 면만 보이는 이미지 판 (뒤에서 보면 좌우가 뒤집혀 보이지 않도록 뒷면 생략)
    for nm in ("Theme_TowerAd_L", "Theme_TowerAd_R", "Theme_Logo", "Theme_Ads", "Scoreboard_Frame_Photo", "Scoreboard_Back_Photo",
               "City_Backdrop", "City_Side", "Flood_Head"):
        if nm in MAT:
            MAT[nm].use_backface_culling = True


# ─────────────────────────────── 그라운드 (잔디·흙 독립 메시) ───────────────────────────────
def clip_poly(poly, a, b, c):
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


def circle_poly(cx, cy, r, seg=48):
    return [(cx + math.cos(2 * math.pi * i / seg) * r, cy + math.sin(2 * math.pi * i / seg) * r) for i in range(seg)]


def boundary_poly():
    pts = []
    for ph in frange(45.0, -45.0, 0.5):
        pts.append(pos(ph, fence_r(ph)))
    for ph in infield_path(0.5)[1:-1]:
        pts.append(pos(ph, boundary(ph)))
    poly = [(p.x, p.y) for p in pts]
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
        for i in range(1, len(poly) - 1):
            self.f.append((o, o + i, o + i + 1))

    def build(self, name, mat):
        if self.f:
            make_obj(name, self.v, self.f, mat=mat, uvs=self.uv, coll="Field")


def build_field(lod):
    """그라운드: 밝은·어두운 잔디 교차 띠(잔디 관리 패턴) · 적갈색 내야 흙 · 워닝트랙 · 마운드 · 베이스·라인·타석·코치박스·대기타석"""
    tile_g, tile_d, stripe = FLD["grass_tile_m"], FLD["dirt_tile_m"], FLD["stripe_width_m"]
    R = 28.96
    M = FLD["mound_distance_m"]
    B = FLD["base_distance_m"]
    half = B * math.sqrt(0.5)
    k = half - 0.91 * math.sqrt(2)
    bases = [pos(45, B), pos(0, B * math.sqrt(2)), pos(-45, B)]
    bpoly = boundary_poly()
    light, dark, dirt, trk = PolyBuf(), PolyBuf(), PolyBuf(), PolyBuf()
    BIG = 400.0

    def stripes(region, rot_deg, z):
        a = math.radians(rot_deg)
        ca, sa = math.cos(a), math.sin(a)
        for kk in range(int(-BIG / stripe), int(BIG / stripe)):
            u0, u1 = kk * stripe, (kk + 1) * stripe
            band = clip_poly(clip_poly(region, ca, sa, -u0), -ca, -sa, u1)
            if len(band) >= 3:
                (light if kk % 2 == 0 else dark).add(band, z, tile_g)

    fair = clip_poly(clip_poly(bpoly, 1, 1, 0), -1, 1, 0)
    stripes(fair, 0, 0.0)
    stripes(clip_poly(clip_poly(bpoly, -1, -1, 0), -1, 0, 0), 45, 0.0)
    stripes(clip_poly(clip_poly(bpoly, 1, -1, 0), 1, 0, 0), 135, 0.0)
    track = FLD["warning_track_m"]
    phs = frange(-45.0, 45.0, 1.0)
    for i in range(len(phs) - 1):
        a0, a1 = phs[i], phs[i + 1]
        quad = [pos(a0, fence_r(a0) - track), pos(a1, fence_r(a1) - track), pos(a1, fence_r(a1)), pos(a0, fence_r(a0))]
        trk.add([(p.x, p.y) for p in quad], 0.003, tile_d)
    dirt.add(clip_poly(clip_poly(circle_poly(0, M, R, 96), 1, 1, 0), -1, 1, 0), 0.003, tile_d)
    for sgn in (1, -1):
        d = Vector((sgn * math.sqrt(0.5), math.sqrt(0.5), 0))
        n = Vector((d.y, -d.x, 0))
        q = [(-n * 0.92), (n * 0.92), (d * 31.0 + n * 0.92), (d * 31.0 - n * 0.92)]
        dirt.add([(v.x, v.y) for v in q], 0.004, tile_d)
    diamond = [(0, half - k), (k, half), (0, half + k), (-k, half)]
    for kk in range(int(-BIG / stripe), int(BIG / stripe)):
        u0, u1 = kk * stripe, (kk + 1) * stripe
        band = clip_poly(clip_poly(diamond, 1, 0, -u0), -1, 0, u1)
        if len(band) >= 3:
            (light if kk % 2 == 0 else dark).add(band, 0.005, tile_g)
    for bp in bases:
        dirt.add(circle_poly(bp.x, bp.y, 4.0, 40), 0.006, tile_d)
    dirt.add(circle_poly(0, 0.3, 3.96, 48), 0.006, tile_d)
    dirt.add(circle_poly(0, M, 2.74, 40), 0.006, tile_d)
    # 대기 타석 (on-deck circle) 2곳
    for sx in (-1, 1):
        dirt.add(circle_poly(sx * 11.0, -4.0, 0.9, 24), 0.006, tile_d)
    light.build("Field_Grass_Light", MAT["Grass_Light"])
    dark.build("Field_Grass_Dark", MAT["Grass_Dark"])
    dirt.build("Field_Dirt", MAT["Dirt"])
    trk.build("Field_Warning_Track", MAT["Warning_Track"])
    seg = 32
    mv, mf, muv = [], [], []
    for (rr, zz) in ((2.74, 0.006), (1.6, FLD["mound_height_m"])):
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
    for sx in (-1, 1):   # 타석
        cx = sx * (0.216 + 0.15 + 0.61)
        for (bx, by, w, h) in ((cx - 0.61, 0.216, 0.05, 1.83), (cx + 0.61, 0.216, 0.05, 1.83),
                               (cx, 0.216 - 0.915, 1.22, 0.05), (cx, 0.216 + 0.915, 1.22, 0.05)):
            lines.box((bx, by, 0.012), (w, h, 0.02))
    for sgn in (1, -1):   # 코치 박스 (1·3루 바깥 파울 지역)
        base = pos(sgn * 45, B)
        out = Vector((sgn * math.sqrt(0.5), -math.sqrt(0.5), 0))
        c = base + out * 4.6 - Vector((0, 3.0, 0))
        rot = math.radians(-sgn * 45)
        for (dx, dy, w, h) in ((0, -3.05, 3.0, 0.05), (0, 3.05, 3.0, 0.05), (-1.5, 0, 0.05, 6.1)):
            q = c + Vector((math.cos(rot) * dx - math.sin(rot) * dy, math.sin(rot) * dx + math.cos(rot) * dy, 0))
            lines.box((q.x, q.y, 0.012), (w, h, 0.02), rotz=rot)
    lines.build("Field_Lines", MAT["Chalk"], coll="Field")


# ─────────────────────────────── 내야 관중석 ───────────────────────────────
class Bowl:
    pass


def lower_profile():
    h0 = V(BOWL["lower_start_height_m"])
    rows, depth, rise = V(BOWL["lower_rows"]), V(BOWL["lower_row_depth_m"]), V(BOWL["lower_row_rise_m"])
    prof = [(0.0, 0.0), (0.0, h0), (0.7, h0)]
    rowlist = []
    d, h = 0.7, h0
    for _ in range(rows):
        prof.append((d, h + rise)); h += rise
        rowlist.append(("L", d, h, depth))
        prof.append((d + depth, h)); d += depth
    return prof, rowlist, d, h


def build_bowl(lod):
    step = {0: 0.75, 1: 1.5, 2: 3.0}[lod]
    phis = infield_path(step)
    pts = path_points(phis, bowl_r)
    lp, lrows, d_low, h_low = lower_profile()
    conc_d = V(BOWL["concourse_depth_m"])
    bowl = Bowl()
    bowl.path, bowl.phis, bowl.rows = pts, phis, list(lrows)
    seat_v = (V(BOWL["lower_row_depth_m"]) + V(BOWL["lower_row_rise_m"])) * 4

    # 1) 하단 관중석: 색 구역별 (레드·오렌지·블루·프리미엄) — LOD1+ 은 좌석 열 텍스처 면
    for ci, (key, run) in enumerate(key_runs(phis, lower_color)):
        rp = path_points(run, bowl_r)
        mat = MAT[f"Seat_Row_{key.capitalize()}"] if lod >= 1 else MAT["Concrete_Dark"]
        su, sv = seat_uv(key, V(BOWL["lower_row_depth_m"]), V(BOWL["lower_row_rise_m"]))
        sweep(f"Tier_Lower_{ci:02d}_{key}", rp, lp + [(d_low + conc_d, h_low)], mat, u_tile=su if lod >= 1 else 4.0,
              v_tile=sv if lod >= 1 else 4.0)
    sweep("Wall_Infield", pts, [(-0.06, 0.0), (-0.06, lp[1][1])], MAT["Padding"], u_tile=6, v_tile=lp[1][1])
    d_club, h_club = d_low + conc_d, h_low
    bowl.d_low, bowl.h_low, bowl.d_club, bowl.h_club = d_low, h_low, d_club, h_club
    bowl.upper = None

    if not ALT:
        club_h = V(BOWL["club_level_height_m"])
        club_dep = V(BOWL["club_level_depth_m"])
        u_rows, u_dep, u_rise = V(BOWL["upper_rows"]), V(BOWL["upper_row_depth_m"]), V(BOWL["upper_row_rise_m"])
        up_d0 = d_club - 1.5
        up_h0 = h_club + club_h + 0.9
        up_prof = [(up_d0 - 0.3, up_h0 - 1.2), (up_d0 - 0.3, up_h0), (up_d0 + 0.5, up_h0)]
        d, h = up_d0 + 0.5, up_h0
        urows = []
        for _ in range(u_rows):
            up_prof.append((d, h + u_rise)); h += u_rise
            urows.append(("U", d, h, u_dep))
            up_prof.append((d + u_dep, h)); d += u_dep
        d_up_back, h_up_top = d, h
        tail = [(d_up_back, h_up_top + 2.6), (d_up_back + 0.6, h_up_top + 2.6), (d_up_back + 0.6, 0.0)]
        for ri, run in enumerate(split_runs(phis, has_upper)):
            rp = path_points(run, bowl_r)
            su, sv = seat_uv("upper", u_dep, u_rise)
            sweep(f"Tier_Upper_{ri}", rp, up_prof, MAT["Seat_Row_Upper"] if lod >= 1 else MAT["Concrete_Dark"],
                  u_tile=su if lod >= 1 else 4.0, v_tile=sv if lod >= 1 else 4.0)
            # 회백색 콘크리트 외벽 (상층 뒤 → 지면) + 외벽 조명 띠
            sweep(f"Facade_Upper_{ri}", rp, [up_prof[-1]] + tail, MAT["Facade_Panel"], v_tile=6.0)
            sweep(f"Facade_Light_U{ri}", rp, [(d_up_back + 0.66, h_up_top - 3.0), (d_up_back + 0.66, h_up_top - 2.0)],
                  MAT["Facade_Light"], u_tile=4.0, v_tile=1.0)
            sweep(f"Club_Slab_{ri}", rp, [(d_club, h_club), (d_club + club_dep, h_club), (d_club + club_dep, up_h0 - 1.2),
                                           (up_d0 - 0.3, up_h0 - 1.2)], MAT["Concrete_Dark"])
            if lod <= 1:
                sweep(f"Rail_Upper_{ri}", rp, [(up_d0 - 0.32, up_h0), (up_d0 - 0.32, up_h0 + 1.05)], MAT["Glass"], u_tile=3, v_tile=1.05)
            bowl.rows += urows
        bowl.upper = (up_d0, d_up_back, h_up_top, up_h0)
        # 상층 앞 리본 광고 (테마 광고 아틀라스)
        for ri, run in enumerate(split_runs(phis, has_upper)):
            rp = path_points(run, bowl_r)
            ad = MeshBuf()
            for k, (p, tg, s) in enumerate(resample(rp, 8.0)):
                n = outward(p, tg)
                c = p + n * (up_d0 - 0.36)
                ad.quad(c + tg * 3.9, c - tg * 3.9, up_h0 - 1.15, up_h0 - 0.2, ad_uv((k * 5 + ri * 3) % AD_SLOTS))
            ad.build(f"AdBoard_Ribbon_{ri}", MAT["Theme_Ads"])
        # 상층 없는 구간(폴 쪽): 콘코스 뒤 벽
        for ri, run in enumerate(split_runs(phis, lambda p: not has_upper(p))):
            rp = path_points(run, bowl_r)
            sweep(f"Back_Low_{ri}", rp, [(d_club, h_club), (d_club, h_club + 2.2), (d_club + 0.5, h_club + 2.2), (d_club + 0.5, 0.0)],
                  MAT["Facade_Panel"], v_tile=6.0)
        # 지붕: 회색 금속 패널 + 흰 철골 (상층 위)
        roof_h, span = V(BOWL["roof_height_m"]), V(BOWL["roof_span_m"])
        ROOF_GEOM["front"] = d_up_back + 0.6 - span
        ROOF_GEOM["h"] = roof_h
        roof_from = V(BOWL.get("roof_from_phi_abs_deg", UPPER_FROM))
        for ri, run in enumerate(split_runs(phis, has_roof)):
            rp = path_points(run, bowl_r)
            back = d_up_back + 0.6
            front = back - span
            build_ssg_roof(ri, rp, back, front, roof_h, span, lod)
        bowl.roof = (roof_h, span)
    else:
        # 대체 야구장: 신설 가설 내야석 뒤 콘코스 벽 (기존 주경기장 관중석으로 이어지는 연결 데크는 build_alt_oval 에서)
        sweep("Back_Low_0", pts, [(d_club, h_club), (d_club, h_club + 1.6), (d_club + 0.4, h_club + 1.6), (d_club + 0.4, 0.0)],
              MAT["Steel_White"], v_tile=4.0)
        sweep("Facade_Light_L0", pts, [(d_club + 0.46, h_club - 1.2), (d_club + 0.46, h_club - 0.5)], MAT["Facade_Light"], u_tile=4.0, v_tile=0.7)
        bowl.roof = None

    # 계단·통로 · 난간
    if lod <= 1:
        stairs, rails = MeshBuf(), MeshBuf()
        aw = BOWL["aisle_width_m"]
        for p, tg, s in resample(pts, V(BOWL["aisle_every_m"])):
            n = outward(p, tg)
            rot = math.atan2(tg.y, tg.x)
            ph = phi_of(p.x, p.y)
            for deck, d, hh, dep in [r for r in bowl.rows if r[0] == "L" or has_upper(ph)]:
                rise = V(BOWL["lower_row_rise_m"]) if deck == "L" else V(BOWL["upper_row_rise_m"])
                q = p + n * (d + dep * 0.5)
                stairs.box((q.x, q.y, hh - rise * 0.25), (aw, dep * 0.5, rise * 0.5), rotz=rot)
                if lod == 0 and int(round(d * 10)) % 3 == 0:
                    for side in (-1, 1):
                        r_ = q + tg * (side * aw * 0.5)
                        rails.box((r_.x, r_.y, hh + 0.45), (0.04, 0.04, 0.9), rotz=rot)
        stairs.build("Aisles", MAT["Concrete"])
        sweep("Rail_Lower_Front", pts, [(0.25, lp[1][1] + 0.95), (0.32, lp[1][1] + 0.95), (0.32, lp[1][1] + 1.0), (0.25, lp[1][1] + 1.0)],
              MAT["Metal"], closed_profile=True)
        sweep("Rail_Concourse", pts, [(d_low + 0.05, h_low + 1.0), (d_low + 0.1, h_low + 1.0), (d_low + 0.1, h_low + 1.05), (d_low + 0.05, h_low + 1.05)],
              MAT["Metal"], closed_profile=True)
        rails.build("Rail_Posts", MAT["Metal"])

    # 방송 중계석 · 기자석 · 기록실 (홈 뒤 클럽층 유리 부스)
    if not ALT:
        club_h = V(BOWL["club_level_height_m"])
        zc = h_club + club_h * 0.5
    else:
        zc = h_club + 2.2
        club_h = 3.0
    rooms = [("Broadcast_Booth", 180.0, 14.0), ("Press_Box", -160.0, 16.0), ("Record_Room", 160.0, 8.0)]
    for nm, ph, w in rooms:
        r = boundary(ph) + d_club + (1.6 if not ALT else 2.0)
        c = pos(ph, r)
        rot = math.radians(-ph)
        b = MeshBuf()
        b.box((c.x, c.y, zc), (w, 3.0, club_h * 0.8), rotz=rot)
        b.build(nm, MAT["Interior"])
        g = MeshBuf()
        cg = pos(ph, r - 1.55)
        g.box((cg.x, cg.y, zc + 0.15), (w, 0.1, club_h * 0.55), rotz=rot)
        g.build(nm + "_Glass", MAT["Glass"])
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
    out = []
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
            if (s % V(BOWL["aisle_every_m"])) < aw:
                continue
            if 0 <= lrow < table_rows and abs(ph) >= table_phi:
                continue
            face = Vector((-tg.y, tg.x, 0))
            if face.dot(Vector((-p.x, -p.y, 0))) < 0:
                face = -face
            color = "upper" if deck == "U" else lower_color(ph)
            out.append((p.x, p.y, hh, math.atan2(-face.x, face.y), deck, color))
    return out


def build_seats(seats, lod):
    if lod > 0:
        return seats
    coll = collection("Seats")
    meshes, roots = {}, {}
    for (_, _, _, _, _, color) in seats:
        if color not in meshes:
            meshes[color] = chair_mesh(f"Chair_{color}", MAT[f"Seat_{color.capitalize()}"])
            e = bpy.data.objects.new(f"Seats_{color}", None)
            coll.objects.link(e)
            roots[color] = e
    for i, (x, y, z, yaw, deck, color) in enumerate(seats):
        ob = bpy.data.objects.new(f"Seat_{i}", meshes[color])
        ob.location = (x, y, z)
        ob.rotation_euler = (0, 0, yaw)
        ob.parent = roots[color]
        coll.objects.link(ob)
    return seats


def build_tables(bowl, lod):
    """중앙 테이블석 (홈 뒤 하단 앞 열 · 검은 프리미엄 테이블)"""
    table_phi = V(FEAT["center_table_phi_abs_deg"])
    rows = V(FEAT["center_table_rows"])
    b, chairs = MeshBuf(), MeshBuf()
    normals = miter_normals(bowl.path)
    for (deck, d, hh, dep) in bowl.rows[:rows]:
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
    b.build("Center_Tables", MAT["Table_Seat"])
    chairs.build("Center_Table_Chairs", MAT["Seat_Premium"])


def build_exciting_zone(lod):
    """익사이팅존: 폴 가까운 파울 지역 그라운드 높이 좌석 (5열)"""
    ez = V(FEAT["exciting_zone_phi_abs_deg"])
    seats = []
    for sgn in (1, -1):
        phis = frange(sgn * ez[0], sgn * ez[1], 0.5)
        pts = path_points(phis, lambda p: boundary(p) - 6.0)
        prof = [(0.0, 0.0), (0.0, 0.6)]
        d, h = 0.0, 0.6
        rows = []
        for _ in range(5):
            prof += [(d + 0.9, h), (d + 0.9, h + 0.3)]
            rows.append((d + 0.45, h))
            d += 0.9; h += 0.3
        prof += [(d + 0.4, h), (d + 0.4, 0.0)]
        sweep(f"Exciting_Zone_{'1B' if sgn > 0 else '3B'}", pts, prof, MAT["Concrete_Dark"], u_tile=2.0, v_tile=2.0)
        if lod <= 1:
            sweep(f"Exciting_Zone_Net_{'1B' if sgn > 0 else '3B'}", pts, [(-0.2, 0.6), (-0.2, 4.2)], MAT["Net"], u_tile=2.0, v_tile=2.0)
        normals = miter_normals(pts)
        for d0, hh in rows:
            off = [pts[i] + normals[i] * d0 for i in range(len(pts))]
            for p, tg, s in resample(off, 0.55):
                face = -Vector((p.x, p.y, 0)).normalized()
                seats.append((p.x, p.y, hh, math.atan2(-face.x, face.y), "E", "teal"))
    return seats


def build_crowd_billboards(seats, lod, crowd_imgs):
    """관중 빌보드: 구역별 메시 (게임은 자체 3D 관중을 쓰고 이 빌보드는 숨김·관중 수 표시용)"""
    if not crowd_imgs or lod == 2:
        return []
    mats = [principled(f"Crowd_{i + 1:02d}", img=im, rough=0.9, alpha_img=True) for i, im in enumerate(crowd_imgs)]
    sections = {}
    for (x, y, z, yaw, deck, color) in seats:
        sect = int((math.degrees(math.atan2(x, y)) + 180) // 9)
        sections.setdefault((deck, sect), []).append((x, y, z, yaw))
    made = []
    for (deck, sect), lst in sorted(sections.items()):
        buf = MeshBuf()
        lst.sort(key=lambda t: (round(t[2], 1), math.atan2(t[0], t[1])))
        for k in range(0, len(lst), 4):
            x, y, z, yaw = lst[k]
            f = Vector((-math.sin(yaw), math.cos(yaw), 0))
            r = Vector((f.y, -f.x, 0))
            c = Vector((x, y, z)) - f * 0.05
            w, h = 2.0, 1.25
            vs = [c - r * (w / 2), c + r * (w / 2), c + r * (w / 2) + Vector((0, 0, h)), c - r * (w / 2) + Vector((0, 0, h))]
            buf.add(vs, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
        ob = buf.build(f"Crowd_{deck}_{sect:02d}", mats[sect % len(mats)], coll="CrowdBillboards")
        if ob:
            ob["seat_count"] = len(lst)
            made.append({"mesh": ob.name, "seats": len(lst), "deck": deck})
    return made


# ─────────────────────────────── 외야 ───────────────────────────────
def stand_profile(rows, base_h, start_d=1.2, depth=0.85, rise=0.42, top_wall=2.0):
    prof = [(0.45, base_h), (start_d, base_h)]
    d, h = start_d, base_h
    rows_out = []
    for _ in range(rows):
        prof.append((d, h + rise)); h += rise
        rows_out.append(("O", d, h, depth))
        prof.append((d + depth, h)); d += depth
    prof += [(d, h + top_wall), (d + 0.5, h + top_wall), (d + 0.5, 0.0)]
    return prof, rows_out, d + 0.5, h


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
    """이미지 판: face = 판이 바라보는 방향, 보는 사람 기준 왼쪽→오른쪽 = u 0→1"""
    face = Vector((face.x, face.y, 0)).normalized()
    right = Vector((-face.y, face.x, 0))
    c = Vector(center)
    up = Vector((0, 0, h / 2))
    buf = MeshBuf()
    buf.add([c - right * (w / 2) - up, c + right * (w / 2) - up, c + right * (w / 2) + up, c - right * (w / 2) + up],
            [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
    return buf.build(name, mat)


def build_scoreboard(lod, sb):
    """중앙 외야 대형 직사각형 전광판: 검은 프레임 · LED(독립 메시) · 회백색 후면 외장 · 상단 철골·난간·관리 통로 · 하단 광고"""
    phi = sb["phi_deg"]
    c = pos(phi, fence_r(phi) + sb["gap_behind_fence_m"])
    face = -pos(phi, 1.0)
    face = Vector((face.x, face.y, 0)).normalized()
    right = Vector((-face.y, face.x, 0))
    rot = math.atan2(right.y, right.x)
    w, hh, z0 = sb["led_width_m"], sb["led_height_m"], sb["led_bottom_m"]
    scr = MeshBuf()
    a, b = c - right * (w / 2), c + right * (w / 2)
    scr.add([Vector((a.x, a.y, z0)), Vector((b.x, b.y, z0)), Vector((b.x, b.y, z0 + hh)), Vector((a.x, a.y, z0 + hh))],
            [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
    scr.build("LED_Main", MAT["LED_Main"])
    body_d = 6.0
    back = c - face * (body_d / 2 + 0.1)
    top = z0 + hh + 2.2
    photo_frame = MAT.get("Scoreboard_Frame_Photo")
    if photo_frame:
        # 사용자 전광판 프레임 사진: 화면 영역(픽셀)을 LED 크기에 맞춰 배율 결정
        g = json.load(open(os.path.join(PHOTO_DIR, "image_geometry.json"), encoding="utf-8"))["scoreboard_frame"]
        iw, ih = g["image_px"]
        sx0, sy0, sx1, sy1 = g["screen_px"]
        ppm = (sx1 - sx0) / w
        hh = (sy1 - sy0) / ppm
        fw, fhh = iw / ppm, ih / ppm
        f_bot = z0 - (ih - sy1) / ppm
        top = f_bot + fhh - 2.0
    if not ALT:
        # 전광판 몸체 (지면 ~ 상단) — 옆면 = 후면 패널 반복 텍스처
        body = MeshBuf()
        body.box((back.x, back.y, top / 2), ((fw if photo_frame else w + 8.0) - 0.4, body_d, top), rotz=rot, uv_scale=6.0)
        body.build("Scoreboard_Back", MAT["Scoreboard_Back"])
    else:
        # 대체 구장: 철골 다리 위 독립형 전광판
        legs = MeshBuf()
        for k in (-0.4, -0.13, 0.13, 0.4):
            q = back + right * (w * k)
            legs.box((q.x, q.y, (z0 - 2.0) / 2), (1.2, 1.2, z0 - 2.0), rotz=rot)
            for dz in (z0 * 0.3, z0 * 0.6):
                legs.box((q.x, q.y, dz), (0.3, 3.0, 0.3), rotz=rot)
        legs.build("Scoreboard_Legs", MAT["Steel_White"])
        body = MeshBuf()
        body.box((back.x, back.y, (z0 - 2.0 + top) / 2), (w + 4.0, 3.0, top - z0 + 2.0), rotz=rot, uv_scale=6.0)
        body.build("Scoreboard_Back", MAT["Scoreboard_Back"])
    q = c + face * 0.05
    if photo_frame:
        logo_quad("LED_Main_Frame", tuple(c - face * 0.06 + Vector((0, 0, f_bot + fhh / 2))), face, fw, fhh, photo_frame)
        if MAT.get("Scoreboard_Back_Photo"):
            bw = fw - 0.4
            logo_quad("Scoreboard_Back_Face", tuple(back - face * (body_d / 2 + 0.04) + Vector((0, 0, bw * 1069 / 1400 / 2))), -face, bw,
                      bw * 1069 / 1400, MAT["Scoreboard_Back_Photo"])
    # 검은 전광판 프레임 (LED 둘레)
    fr = MeshBuf()
    for (dz, h2) in ((z0 - 0.7, 1.4), (z0 + hh + 0.6, 1.2)):
        p_ = q - face * 0.25
        fr.box((p_.x, p_.y, dz), (w + 2.4, 0.6, h2), rotz=rot)
    for sgn in (-1, 1):
        p_ = q + right * (sgn * (w / 2 + 0.6)) - face * 0.25
        fr.box((p_.x, p_.y, z0 + hh / 2), (1.2, 0.6, hh + 2.6), rotz=rot)
    if not photo_frame:
        fr.build("LED_Main_Frame", MAT["Scoreboard_Frame"])
    # 하단 광고 영역 (테마 광고 아틀라스 2칸)
    ad = MeshBuf()
    for i, slot in enumerate((0, 7)):
        a2 = q + right * (-w / 2 + i * w / 2)
        b2 = a2 + right * (w / 2)
        ad.quad(a2, b2, z0 - 3.4, z0 - 1.5, ad_uv(slot))
    ad.build("AdBoard_Scoreboard", MAT["Theme_Ads"])
    # 상단 구단 워드마크 (테마 로고)
    logo_quad("Scoreboard_Logo", tuple(q + Vector((0, 0, top + 2.0))), face, 12.0, 3.0, MAT["Theme_Logo"])
    if not MAT.get("Scoreboard_Back_Photo") or ALT:
        logo_quad("Scoreboard_Logo_Back", tuple(back - face * (body_d / 2 + 0.05) + Vector((0, 0, top * 0.62))), -face,
                  min(30.0, w), min(30.0, w) / 4, MAT["Theme_Logo"])
    else:
        logo_quad("Scoreboard_Logo_Back", tuple(back - face * (body_d / 2 + 0.12) + Vector((0, 0, top + 1.2))), -face, 16.0, 4.0, MAT["Theme_Logo"])
    # 상단 철골 · 안전 난간 · 관리 통로
    st = MeshBuf()
    walk = back + Vector((0, 0, top + 0.1))
    st.box((walk.x, walk.y, walk.z), (w + 8.0, body_d + 1.2, 0.2), rotz=rot)
    for k in range(-6, 7):
        p_ = back + right * (k * (w + 7.0) / 12) + face * (body_d / 2 + 0.55)
        st.box((p_.x, p_.y, top + 0.65), (0.06, 0.06, 1.1), rotz=rot)
    p_ = back + face * (body_d / 2 + 0.55)
    st.box((p_.x, p_.y, top + 1.2), (w + 8.0, 0.06, 0.06), rotz=rot)
    for k in (-0.45, 0.0, 0.45):   # 상단 철골 기둥 (로고·깃발 지지)
        p_ = back + right * (w * k)
        st.box((p_.x, p_.y, top + 2.6), (0.35, 0.35, 5.0), rotz=rot)
    st.build("Scoreboard_Steel", MAT["Steel_White"])
    # 응원 깃발 (테마)
    for i, k in enumerate((-0.45, 0.45)):
        p_ = back + right * (w * k) + face * 0.3
        logo_quad(f"Flag_Scoreboard_{i}", tuple(p_ + right * 1.6 + Vector((0, 0, top + 4.0))), face, 3.2, 2.0, MAT["Theme_Flag"])
    return {"center": c, "face": face, "right": right, "top": top}


def flood_face(c, face, w, h, z, panels):
    """투광기 면: 사용자 조명탑 헤드 이미지(투명) — 없으면 발광 판"""
    if MAT.get("Flood_Head"):
        logo_quad(f"Flood_{len(FLOODS)}", tuple(c + Vector((0, 0, z))), face, w, h, MAT["Flood_Head"])
        FLOODS.append(1)
    else:
        right = Vector((-face.y, face.x, 0))
        panels.box((c.x, c.y, z), (w - 1.0, 0.2, h * 0.8), rotz=math.atan2(right.y, right.x))


FLOODS = []


def tower(buf, panels, p, face, height, legs_sep, frame_w, light_z):
    """콘크리트 조명탑: 기둥 2개 + 상단 투광기 프레임"""
    right = Vector((-face.y, face.x, 0))
    rot = math.atan2(right.y, right.x)
    for sgn in (-1, 1):
        q = p + right * (sgn * legs_sep / 2)
        buf.box((q.x, q.y, height / 2), (2.6, 2.6, height), rotz=rot, uv_scale=3.0)
    for dz in (height * 0.3, height * 0.62):
        buf.box((p.x, p.y, dz), (legs_sep, 1.4, 1.2), rotz=rot, uv_scale=3.0)
    buf.box((p.x, p.y, light_z - 4.0), (frame_w, 2.2, 1.0), rotz=rot, uv_scale=3.0)
    flood_face(p + face * 0.2, face, frame_w, 8.0, light_z, panels)


def build_outfield(lod, bowl):
    step = {0: 0.5, 1: 1.0, 2: 2.5}[lod]
    phis = frange(-45.0, 45.0, step)
    pts = path_points(phis, fence_r)
    # 검은 외야 펜스 보호 패드 + 노란 상단 라인
    sweep("Fence", pts, [(0.0, 0.0), (0.0, FENCE_H), (0.45, FENCE_H), (0.45, 0.0)], MAT["Padding"], u_tile=7.5, v_tile=FENCE_H)
    sweep("Fence_Cap", pts, [(-0.02, FENCE_H - 0.1), (-0.02, FENCE_H), (0.47, FENCE_H)], MAT["Foul_Pole"])
    # 펜스 광고판 (테마 아틀라스) — 시야 차단 구역·거리 표시 자리 제외
    be = V(FEAT["batters_eye_phi_deg"])
    marks = [m[0] for m in FEAT["distance_markers"]]
    ad_i = 0
    keep = lambda p: not (be[0] <= p <= be[1]) and all(abs(p - m) > 2.2 for m in marks)
    for run in split_runs(phis, keep):
        rp = path_points(run, fence_r)
        for p, tg, s in resample(rp, 8.2):
            n = outward(p, tg)
            c = p - n * 0.03
            a, b = c - tg * 4.0, c + tg * 4.0
            u0, v0, u1, v1 = ad_uv(ad_i % AD_SLOTS)
            buf = MeshBuf()
            buf.add([Vector((a.x, a.y, 0.35)), Vector((b.x, b.y, 0.35)), Vector((b.x, b.y, FENCE_H - 0.35)), Vector((a.x, a.y, FENCE_H - 0.35))],
                    [(0, 3, 2, 1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            buf.build(f"AdBoard_{ad_i:02d}", MAT["Theme_Ads"])
            ad_i += 1
    # 외야 거리 표시 (흰 글자, 펜스 패드 위)
    for ph, label in FEAT["distance_markers"]:
        p = pos(ph, fence_r(ph) - 0.05)
        wordmark(f"Distance_{label}_{int(ph)}", label, (p.x, p.y, FENCE_H * 0.55), math.radians(-ph), 0.9, extrude=0.02,
                 mat=MAT["White_Mark"])
    # 노란 파울 폴대
    poles = MeshBuf()
    for sg in (45, -45):
        p = pos(sg, fence_r(sg) + 0.6)
        poles.box((p.x, p.y, 13), (0.35, 0.35, 26))
        q = pos(sg + (-0.6 if sg > 0 else 0.6), fence_r(sg) + 0.6)
        poles.box((q.x, q.y, 15), (0.05, 0.05, 20))
    poles.build("Foul_Poles", MAT["Foul_Pole"])
    # 중앙 외야 시야 차단용 검은 구조물
    bp = path_points(frange(be[0], be[1], step), fence_r)
    sweep("Batters_Eye", bp, [(0.5, 0.0), (0.5, 9.0), (14.0, 9.0), (14.0, 0.0)], MAT["Padding"], u_tile=6.0, v_tile=6.0)

    groups = []
    o_rows = V(FEAT["outfield_rows"])
    lawn_back = 3.0
    if o_rows > 0:
        # 낮은 외야 그린석 (좌~우, 시야 차단 구조물 제외)
        for gi, rr in enumerate([[p for p in phis if p < be[0] - 0.5], [p for p in phis if p > be[1] + 0.5]]):
            if len(rr) < 2:
                continue
            rp = path_points(rr, fence_r)
            prof, orows, back_d, top_h = stand_profile(o_rows, FENCE_H + 0.3)
            su, sv = seat_uv("green", 0.85, 0.42)
            sweep(f"Tier_Outfield_{gi}", rp, prof, MAT["Seat_Row_Green"] if lod >= 1 else MAT["Concrete_Dark"],
                  u_tile=su if lod >= 1 else 4.0, v_tile=sv if lod >= 1 else 4.0)
            if lod <= 1:
                sweep(f"Rail_Outfield_{gi}", rp, [(0.3, FENCE_H + 1.25), (0.36, FENCE_H + 1.25), (0.36, FENCE_H + 1.3), (0.3, FENCE_H + 1.3)],
                      MAT["Metal"], closed_profile=True)
            # 외야석 뒤 좌우 대형 광고판 (외벽 위 테마 광고)
            ad = MeshBuf()
            for k, (p, tg, s) in enumerate(resample(rp, 12.5)):
                n = outward(p, tg)
                cc = p + n * (back_d - 0.55)
                ad.quad(cc - tg * 6.0, cc + tg * 6.0, top_h + 2.1, top_h + 5.1, ad_uv((k * 3 + gi * 5 + 2) % AD_SLOTS))
            ad.build(f"AdBoard_Outfield_Top_{gi}", MAT["Theme_Ads"])
            groups.append((rp, orows))
            lawn_back = back_d
        full = path_points(phis, fence_r)
        prof, orows, back_d, top_h = stand_profile(o_rows, FENCE_H + 0.3)
        sweep("Facade_Light_O", full, [(back_d + 0.06, top_h + 0.6), (back_d + 0.06, top_h + 1.4)], MAT["Facade_Light"], u_tile=4.0, v_tile=0.8)

    # 대체 구장: 외야 담장 뒤 불펜 (좌·우중간)
    for i, (a0, a1) in enumerate(V(FEAT.get("outfield_bullpen_phi_deg", []))):
        bpp = path_points(frange(a0, a1, step), fence_r)
        sweep(f"Bullpen_Out_Floor_{i}", bpp, [(0.45, 0.02), (13.0, 0.02)], MAT["Lawn"], u_tile=3.0, v_tile=3.0)
        m_ = MeshBuf()
        for k, (p, tg, s) in enumerate(resample(bpp, 5.0)):
            q = p + outward(p, tg) * 9.0
            m_.box((q.x, q.y, 0.12), (2.4, 2.4, 0.25))
        m_.build(f"Bullpen_Out_Mounds_{i}", MAT["Dirt"])
        if lod <= 1:
            sweep(f"Bullpen_Out_Net_{i}", bpp, [(0.2, FENCE_H), (0.2, FENCE_H + 2.0)], MAT["Net"], u_tile=2.0, v_tile=2.0)

    sb = build_scoreboard(lod, FEAT["scoreboard"])
    # 전광판 좌우 대형 콘크리트 조명탑 (하단 대형 광고판 = 테마)
    towers, panels = MeshBuf(), MeshBuf()
    for i, ph in enumerate(V(FEAT["outfield_tower_phi_deg"])):
        p = pos(ph, fence_r(ph) + lawn_back + 9.0)
        face = -pos(ph, 1.0); face = Vector((face.x, face.y, 0)).normalized()
        H = 50.0 if not ALT else 46.0
        tower(towers, panels, p, face, H, 15.0, 19.0, H - 3.5)
        logo_quad(f"Tower_Ad_{'L' if ph < 0 else 'R'}", tuple(p + face * 1.45 + Vector((0, 0, H * 0.55))), face, 14.0, 8.75,
                  MAT["Theme_TowerAd_L" if ph < 0 else "Theme_TowerAd_R"])
    # 외야 양 끝 흰 콘크리트 기둥형 조명탑
    for ph in V(FEAT["corner_tower_phi_deg"]):
        r = boundary(ph) + bowl.d_club + 2.5
        p = pos(ph, r)
        rot = math.radians(-ph)
        towers.box((p.x, p.y, 21.0), (6.0, 6.0, 42.0), rotz=rot, uv_scale=3.0)
        towers.box((p.x, p.y, 41.5), (13.0, 3.0, 1.0), rotz=rot, uv_scale=3.0)
        face = -pos(ph, 1.0)
        flood_face(p + Vector((face.x, face.y, 0)).normalized() * 0.4, Vector((face.x, face.y, 0)).normalized(), 13.0, 6.5, 45.5, panels)
    towers.build("Light_Towers", MAT["Tower_Concrete"])
    panels.build("Light_Tower_Floods", MAT["Light_Panel"])
    return {"outfield_groups": groups, "lawn_back": lawn_back, "scoreboard": sb}


def outfield_seat_positions(of):
    out = []
    for pts, rows in of["outfield_groups"]:
        normals = miter_normals(pts)
        for (deck, d, hh, dep) in rows:
            off = [pts[i] + normals[i] * (d + dep * 0.55) for i in range(len(pts))]
            for p, tg, s in resample(off, BOWL["seat_pitch_m"]):
                if (s % V(BOWL["aisle_every_m"])) < BOWL["aisle_width_m"]:
                    continue
                face = -Vector((p.x, p.y, 0)).normalized()
                out.append((p.x, p.y, hh, math.atan2(-face.x, face.y), "O", "green"))
    return out


# ─────────────────────────────── 더그아웃 · 불펜 · 응원단상 · 그물 · 로고 ───────────────────────────────
def build_features(lod, bowl, of):
    dc = V(FEAT["dugout_center_from_home_m"])
    dl = V(FEAT["dugout_length_m"])
    home_side = V(FEAT["home_dugout_side"])
    dug = MeshBuf()
    trim_home, trim_away = MeshBuf(), MeshBuf()
    tunnel = MeshBuf()
    for side in (1, -1):
        line = Vector((side * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((side * math.sqrt(0.5), -math.sqrt(0.5), 0))
        c = line * dc + perp * (FOUL_W - 1.3)
        rot = math.atan2(line.y, line.x)
        dug.box((c.x, c.y, -0.5), (dl, 2.6, 0.1), rotz=rot)
        dug.box((c.x + perp.x * 1.3, c.y + perp.y * 1.3, 0.3), (dl, 0.2, 1.7), rotz=rot)
        dug.box((c.x, c.y, 1.25), (dl + 0.4, 2.9, 0.18), rotz=rot)
        for e in (-1, 1):
            q = c + line * (e * dl / 2)
            dug.box((q.x, q.y, 0.35), (0.2, 2.6, 1.8), rotz=rot)
        bench = c + perp * 0.8
        dug.box((bench.x, bench.y, -0.05), (dl - 1.0, 0.45, 0.5), rotz=rot)   # 선수 벤치
        is_home = (side == 1 and home_side == "1B") or (side == -1 and home_side == "3B")
        tb = trim_home if is_home else trim_away
        tb.box((c.x - perp.x * 1.4, c.y - perp.y * 1.4, 1.2), (dl + 0.4, 0.06, 0.25), rotz=rot)
        if is_home:   # 홈 더그아웃 지붕 앞 구단 장식 (테마)
            front = c - perp * 1.47
            face = -perp
            logo_quad("Dugout_Home_Banner", tuple(front + Vector((0, 0, 1.05))), face, dl * 0.8, dl * 0.8 / 8, MAT["Theme_Dugout_Banner"])
        t0 = c - line * (dl / 2 - 1.5) + perp * 1.6
        tunnel.box((t0.x, t0.y, 0.6), (2.6, 3.0, 2.4), rotz=rot)   # 선수 출입 터널
    dug.build("Dugouts", MAT["Concrete_Dark"])
    trim_home.build("Dugout_Home_Trim", MAT["Theme_Primary"])
    trim_away.build("Dugout_Away_Trim", MAT["Steel_White"])
    tunnel.build("Player_Tunnels", MAT["Interior"])

    # 홈(1루)·원정(3루) 응원단상
    sd = V(FEAT["cheer_stage_from_home_m"])
    for sgn, mat in ((1 if home_side == "1B" else -1, MAT["Theme_Primary"]), (-1 if home_side == "1B" else 1, MAT["Steel_White"])):
        line = Vector((sgn * math.sqrt(0.5), math.sqrt(0.5), 0))
        perp = Vector((sgn * math.sqrt(0.5), -math.sqrt(0.5), 0))
        st = line * sd + perp * (FOUL_W + 2.4)
        stage = MeshBuf()
        rot = math.atan2(line.y, line.x)
        stage.box((st.x, st.y, 2.4), (8.0, 3.2, 0.3), rotz=rot)
        for e in (-3.5, 3.5):
            q = st + line * e
            stage.box((q.x, q.y, 1.2), (0.3, 0.3, 2.4), rotz=rot)
        stage.build(f"Cheer_Stage_{'Home' if mat is MAT['Theme_Primary'] else 'Away'}", mat)
    # 홈 응원석 앞 현수막 (테마) — 1루 오렌지석 앞 벽
    hs = 1 if home_side == "1B" else -1
    cr = [p for p in bowl.phis if 95 <= hs * p <= 128]
    if len(cr) >= 2:
        rp = path_points(cr, bowl_r)
        L = cumlen(rp)[-1]
        sweep("Cheer_Banner_Home", rp, [(-0.09, 0.2), (-0.09, V(BOWL["lower_start_height_m"]) - 0.1)], MAT["Theme_Cheer_Banner"],
              u_tile=L / 2.0, v_tile=V(BOWL["lower_start_height_m"]) - 0.3)

    # 1·3루 파울 지역 불펜 (관중석을 파낸 자리, 지붕 덮개)
    bp_rng = V(FEAT.get("bullpen_phi_abs_deg", []))
    if bp_rng:
        for sgn in (1, -1):
            run = frange(sgn * bp_rng[0], sgn * bp_rng[1], 1.0)
            inner = path_points(run, boundary)
            P = V(BOWL["bullpen_pocket_m"])
            fl = path_points(frange(sgn * (bp_rng[0] - POCKET_IN), sgn * (bp_rng[1] + POCKET_OUT), 1.0), boundary)
            sweep(f"Bullpen_Floor_{'1B' if sgn > 0 else '3B'}", fl, [(0.0, 0.015), (P + 0.2, 0.015)], MAT["Lawn"], u_tile=3.0, v_tile=3.0)
            mounds = MeshBuf()
            rub = MeshBuf()
            for k, (p, tg, s) in enumerate(resample(inner, 4.5)):
                if k > 3:
                    break
                q = p + outward(p, tg) * (P * 0.55)
                mounds.box((q.x, q.y, 0.12), (2.2, 2.2, 0.25))
                rub.box((q.x, q.y, 0.26), (0.61, 0.15, 0.03), rotz=math.atan2(tg.y, tg.x))
            mounds.build(f"Bullpen_Mounds_{'1B' if sgn > 0 else '3B'}", MAT["Dirt"])
            rub.build(f"Bullpen_Rubbers_{'1B' if sgn > 0 else '3B'}", MAT["Chalk"])
            sweep(f"Bullpen_Roof_{'1B' if sgn > 0 else '3B'}", inner, [(0.6, 3.4), (P + 0.3, 4.0)], MAT["Roof_Gray"], u_tile=4.0, v_tile=4.0)
            if lod <= 1:
                sweep(f"Bullpen_Net_{'1B' if sgn > 0 else '3B'}", inner, [(-0.05, 0.0), (-0.05, 3.2)], MAT["Net"], u_tile=2.0, v_tile=2.0)

    # 백네트 · 관중 보호망
    if lod <= 1:
        phis = bowl.phis
        for i, run in enumerate(split_runs(phis, lambda p: abs(p) >= 150)):
            sweep(f"Backnet_{i}", path_points(run, bowl_r), [(-0.3, V(BOWL["lower_start_height_m"])), (-0.3, 10.0)],
                  MAT["Net"], u_tile=2.0, v_tile=2.0)
        for i, run in enumerate(split_runs(phis, lambda p: 80 <= abs(p) < 150)):
            sweep(f"Netting_{i}", path_points(run, bowl_r), [(-0.3, V(BOWL["lower_start_height_m"])), (-0.3, 5.0)],
                  MAT["Net"], u_tile=2.0, v_tile=2.0)
        poles = MeshBuf()
        for run in split_runs(phis, lambda p: abs(p) >= 80):
            for p, tg, s in resample(path_points(run, bowl_r), 9.0):
                q = p - outward(p, tg) * 0.3
                hh = 10.0 if abs(phi_of(p.x, p.y)) >= 150 else 5.0
                poles.box((q.x, q.y, hh / 2), (0.12, 0.12, hh))
        poles.build("Net_Poles", MAT["Metal_Dark"])

    # 지붕 조명 랙 (흰 격자)
    racks, rpanels = MeshBuf(), MeshBuf()
    lt = MAT.get("Light_Tower_Frame")
    for ph in V(FEAT["roof_light_racks_phi_deg"]):
        if bowl.roof and lt:
            roof_h, span = bowl.roof
            p = pos(ph, boundary(ph) + bowl.upper[1] - 3.0)
            face = -pos(ph, 1.0); face = Vector((face.x, face.y, 0)).normalized()
            right = Vector((-face.y, face.x, 0))
            hgt = 15.0
            w_ = hgt * 0.62
            logo_quad(f"Roof_Light_Tower_{int(ph)}", tuple(p + Vector((0, 0, roof_h + 1.6 + hgt / 2))), face, w_, hgt, lt)
            logo_quad(f"Roof_Light_Tower_{int(ph)}_x", tuple(p + Vector((0, 0, roof_h + 1.6 + hgt / 2))), right, w_ * 0.5, hgt, lt)
            continue
        if bowl.roof:
            roof_h, span = bowl.roof
            r = boundary(ph) + bowl.upper[1] - 3.0
        elif ALT:
            continue   # 대체 구장: build_alt_oval 의 링 지붕에서 배치
        p = pos(ph, r)
        rot = math.radians(-ph)
        base = roof_h + 1.6
        for sx in (-2.4, 2.4):
            for sy in (-1.2, 1.2):
                q = p + Vector((math.cos(rot) * sx - math.sin(rot) * sy, math.sin(rot) * sx + math.cos(rot) * sy, 0))
                racks.box((q.x, q.y, base + 6), (0.35, 0.35, 12), rotz=rot)
        for dz in (3.5, 7.5):
            racks.box((p.x, p.y, base + dz), (5.2, 2.8, 0.25), rotz=rot)
        racks.box((p.x, p.y, base + 13.5), (12.0, 1.0, 4.6), rotz=rot)
        face = -pos(ph, 1.0)
        q = p + face * 0.6
        rpanels.box((q.x, q.y, base + 13.5), (11.4, 0.2, 4.0), rotz=rot)
    racks.build("Roof_Light_Racks", MAT["Steel_White"])
    rpanels.build("Roof_Light_Floods", MAT["Light_Panel"])

    # 그라운드 로고 데칼 (홈 뒤 파울 지역 · 테마 · 독립 메시)
    dw, dh, cy = 9.6, 3.0, -11.0
    logo = MeshBuf()
    vs = [Vector((dw / 2, cy + dh / 2, 0.03)), Vector((-dw / 2, cy + dh / 2, 0.03)),
          Vector((-dw / 2, cy - dh / 2, 0.03)), Vector((dw / 2, cy - dh / 2, 0.03))]
    logo.add(vs, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
    logo.build("Decal_Logo", MAT["Theme_GroundLogo"])
    # 홈 뒤 외벽 구장 이름
    back = pos(180, (bowl.upper[1] if bowl.upper else bowl.d_club) + boundary(180) + 1.0)
    wordmark("Wordmark_Backstop", FEAT["stadium_wordmark"], (back.x, back.y, (bowl.upper[2] if bowl.upper else bowl.h_club) - 1.0),
             0.0, 1.4, mat=MAT["Steel_White"] if ALT else MAT["Theme_Primary"])


# ─────────────────────────────── 대체 구장: 기존 주경기장 타원 관중석·링 지붕 ───────────────────────────────
def build_alt_oval(lod, bowl):
    ov = BOWL["oval"]
    cy, A, Bx = V(ov["center_y_m"]), V(ov["semi_axis_y_m"]), V(ov["semi_axis_x_m"])
    n = {0: 240, 1: 160, 2: 80}[lod]
    ring = [Vector((math.sin(2 * math.pi * i / n) * Bx, cy + math.cos(2 * math.pi * i / n) * A, 0)) for i in range(n + 1)]
    closed_phi = V(ov["closed_outfield_phi_abs_deg"])

    def is_closed(p):
        return p.y > 0 and abs(phi_of(p.x, p.y)) < closed_phi

    prof = []
    d, h = 0.0, 0.0
    tiers = ov["tiers"]
    rows_all = []
    for ti, t in enumerate(tiers):
        if ti == 0:
            h = t["start_h"]
            prof += [(0.0, 0.0), (0.0, h), (0.8, h)]
            d = 0.8
        else:
            prof += [(d, h + t["gap_h"]), (d + t["gap_d"], h + t["gap_h"])]
            d += t["gap_d"]; h += t["gap_h"]
        for _ in range(t["rows"]):
            prof.append((d, h + t["rise"])); h += t["rise"]
            rows_all.append((d, h))
            prof.append((d + t["depth"], h)); d += t["depth"]
    back_d, top_h = d, h
    # 개방 구역(내야 쪽) / 미개방 덮개(외야 뒤) 를 나눠 텍스처 지정
    runs = key_runs(list(range(n + 1)), lambda i: "covered" if is_closed(ring[i]) else "upper")
    for k, (key, idx) in enumerate(runs):
        rp = [ring[i] for i in idx]
        mat = MAT["Seat_Row_Covered"] if key == "covered" else (MAT["Seat_Row_Upper"] if lod >= 1 else MAT["Concrete_Dark"])
        su, sv = seat_uv(key, 0.8, 0.45)
        sweep(f"Tier_Oval_{k:02d}_{key}", rp, prof, mat, u_tile=su, v_tile=sv)
    sweep("Oval_Front_Wall", ring, [(-0.05, 0.0), (-0.05, tiers[0]["start_h"])], MAT["Padding"], u_tile=6.0, v_tile=2.0)
    # 외벽 (흰 콘크리트 기둥 열) · 외벽 조명
    sweep("Oval_Facade", ring, [(back_d, top_h), (back_d, top_h + 3.0), (back_d + 0.8, top_h + 3.0), (back_d + 0.8, 0.0)],
          MAT["Facade_Panel"], u_tile=8.0, v_tile=8.0)
    sweep("Facade_Light_Oval", ring, [(back_d + 0.86, top_h - 3.0), (back_d + 0.86, top_h - 2.0)], MAT["Facade_Light"], u_tile=4.0, v_tile=1.0)
    cols = MeshBuf()
    for p, tg, s in resample(ring, 9.0):
        q = p + outward(p, tg) * (back_d + 1.4)
        cols.box((q.x, q.y, top_h / 2), (1.4, 1.4, top_h), rotz=math.atan2(tg.y, tg.x), uv_scale=3.0)
    cols.build("Oval_Columns", MAT["Facade_Panel"])
    # 링형 지붕 캐노피 (회색 패널 + 흰 철골) · 지붕 조명 랙
    span, roof_h = V(ov["roof_span_m"]), V(ov["roof_height_m"])
    sweep("Oval_Roof", ring, [(back_d + 1.0 - span, roof_h - 0.6), (back_d + 1.0, roof_h + 1.8), (back_d + 1.0, roof_h + 1.2),
                              (back_d + 1.0 - span, roof_h - 1.1)], MAT["Steel_White"], closed_profile=True)
    sweep("Oval_Roof_Top", ring, [(back_d + 1.2 - span, roof_h - 0.55), (back_d + 0.8, roof_h + 1.75)], MAT["Roof_Gray"], u_tile=6.0, v_tile=6.0)
    sweep("Oval_Roof_Lights", ring, [(back_d + 1.4 - span, roof_h - 1.2), (back_d + 2.4 - span, roof_h - 1.1)], MAT["Light_Panel"])
    if lod <= 1:
        tr = MeshBuf()
        for p, tg, s in resample(ring, 12.0):
            nn = outward(p, tg)
            rot = math.atan2(tg.y, tg.x)
            q = p + nn * (back_d + 1.4)
            tr.box((q.x, q.y, top_h + (roof_h - top_h) / 2 + 1.5), (0.6, 0.6, roof_h - top_h + 3.0), rotz=rot)
            mid = p + nn * (back_d + 1.0 - span / 2)
            tr.box((mid.x, mid.y, roof_h + 1.9), (0.3, span, 0.3), rotz=rot - math.pi / 2)
        tr.build("Oval_Roof_Truss", MAT["Steel_White"])
    racks, rp_ = MeshBuf(), MeshBuf()
    for ph in V(FEAT["roof_light_racks_phi_deg"]):
        # 홈 기준 방위각 → 타원 위 점
        best = min(ring, key=lambda q: abs(phi_of(q.x, q.y) - ph) if q.length > 1 else 999)
        nn = Vector((best.x, best.y - cy, 0)).normalized()
        p = best + nn * (back_d - 2.0)
        rot = math.atan2(nn.x, -nn.y)
        racks.box((p.x, p.y, roof_h + 6.0), (11.0, 1.2, 5.0), rotz=rot)
        q = p - nn * 0.7
        rp_.box((q.x, q.y, roof_h + 6.0), (10.4, 0.2, 4.2), rotz=rot)
    racks.build("Roof_Light_Racks", MAT["Steel_White"])
    rp_.build("Roof_Light_Floods", MAT["Light_Panel"])
    # 신설 내야석 뒤 ~ 기존 관중석 연결 데크 (홈 쪽)
    sweep("Concourse_Bridge", path_points(infield_path(3.0), bowl_r),
          [(bowl.d_club + 0.4, bowl.h_club), (bowl.d_club + 9.0, bowl.h_club)], MAT["Concrete"], u_tile=6.0, v_tile=6.0)
    # 외야: 담장 ~ 기존 관중석 사이 인조잔디 에이프런 (Field_ 아님 → 게임에서도 표시)
    ap = MeshBuf()
    for i in range(n):
        a, b = ring[i], ring[i + 1]
        pa, pb = phi_of(a.x, a.y), phi_of(b.x, b.y)
        if a.y < 0 or abs(pa) > 46 or abs(pb) > 46:
            continue
        fa, fb = pos(pa, fence_r(pa) + 0.45), pos(pb, fence_r(pb) + 0.45)
        ap.add([fa + Vector((0, 0, 0.01)), fb + Vector((0, 0, 0.01)), b + Vector((0, 0, 0.01)), a + Vector((0, 0, 0.01))], [(0, 1, 2, 3)],
               [(fa.x / 3, fa.y / 3), (fb.x / 3, fb.y / 3), (b.x / 3, b.y / 3), (a.x / 3, a.y / 3)])
    ap.build("Outfield_Apron", MAT["Apron_Turf"])
    # 파울 지역 바깥 ~ 기존 관중석 앞 바닥
    fl = MeshBuf()
    gr = 1.0
    fl.add([Vector((-Bx - 5, cy - A - 5, -0.02)), Vector((Bx + 5, cy - A - 5, -0.02)), Vector((Bx + 5, cy + A + 5, -0.02)),
            Vector((-Bx - 5, cy + A + 5, -0.02))], [(0, 1, 2, 3)], [(0, 0), (gr, 0), (gr, gr), (0, gr)])
    fl.build("Oval_Floor", MAT["Concrete_Dark"])
    return {"back_d": back_d, "top_h": top_h, "ring": ring}


# ─────────────────────────────── 외부: 광장·출입구·계단·도심 ───────────────────────────────
def build_exterior(lod, bowl, oval=None):
    rng = random.Random(27)
    g = MeshBuf()
    s = 300
    g.add([Vector((-s, -s + 60, -0.05)), Vector((s, -s + 60, -0.05)), Vector((s, s + 60, -0.05)), Vector((-s, s + 60, -0.05))],
          [(0, 1, 2, 3)], [(0, 0), (s / 4, 0), (s / 4, s / 4), (0, s / 4)])
    g.build("Ground_Plaza", MAT["Ground_Out"], coll="Exterior")
    # 순환 도로 (아스팔트 링 + 차선)
    road, lanes = MeshBuf(), MeshBuf()
    R0, R1 = 235.0, 252.0
    N = 96
    for i in range(N):
        a0, a1 = 2 * math.pi * i / N, 2 * math.pi * (i + 1) / N
        c0 = Vector((0, 55, 0))
        p = [c0 + Vector((math.sin(a) * r, math.cos(a) * r, -0.02)) for (a, r) in ((a0, R0), (a1, R0), (a1, R1), (a0, R1))]
        road.add(p, [(0, 1, 2, 3)], [(0, 0), (4, 0), (4, 4), (0, 4)])
        if i % 2 == 0:
            m0 = c0 + Vector((math.sin(a0) * (R0 + R1) / 2, math.cos(a0) * (R0 + R1) / 2, 0.0))
            lanes.box((m0.x, m0.y, 0.0), (0.2, 4.0, 0.02), rotz=-a0)
    road.build("Roads", MAT["Asphalt"], coll="Exterior")
    lanes.build("Road_Lines", MAT["Road_Line"], coll="Exterior")
    if not ALT:
        # 관중 출입구 (외벽 아래 유리·어두운 통로) · 외부 계단 탑
        gates = MeshBuf()
        dark = MeshBuf()
        outer = bowl.upper[1] + 0.65
        for ph in (-150, -110, 180, 110, 150):
            p = pos(ph, boundary(ph) + outer)
            gates.box((p.x, p.y, 2.6), (8.0, 0.3, 5.2), rotz=math.radians(-ph))
        for ph in (-70, 70):
            p = pos(ph, boundary(ph) + bowl.d_club + 0.6)
            dark.box((p.x, p.y, 2.4), (6.0, 0.4, 4.8), rotz=math.radians(-ph))
        gates.build("Gate_Glass", MAT["Gate_Glass"], coll="Exterior")
        dark.build("Gate_Openings", MAT["Interior"], coll="Exterior")
        stairs = MeshBuf()
        for ph in (-130, -88, 88, 130):
            base = pos(ph, boundary(ph) + outer + 6.0)
            out = pos(ph, 1.0)
            tg = Vector((out.y, -out.x, 0))
            rot = math.atan2(tg.y, tg.x)
            for k in range(10):   # 지그재그 외부 계단 (층마다 방향 전환)
                z = 1.0 + k * 1.6
                off = tg * (3.0 if k % 2 == 0 else -3.0)
                q = base + off
                stairs.box((q.x, q.y, z), (7.0, 3.0, 0.35), rotz=rot)
            stairs.box((base.x, base.y, 8.5), (1.2, 1.2, 17.0), rotz=rot)
            for sgn in (-1, 1):
                q = base + tg * (sgn * 6.6)
                stairs.box((q.x, q.y, 8.5), (0.6, 3.2, 17.0), rotz=rot)
        stairs.build("Exterior_Stairs", MAT["Concrete"], coll="Exterior")
    else:
        gates = MeshBuf()
        for k in range(0, len(oval["ring"]) - 1, max(1, len(oval["ring"]) // 12)):
            p = oval["ring"][k]
            nn = Vector((p.x, p.y - V(BOWL["oval"]["center_y_m"]), 0)).normalized()
            q = p + nn * (oval["back_d"] + 0.9)
            gates.box((q.x, q.y, 2.6), (7.0, 0.4, 5.2), rotz=math.atan2(nn.x, -nn.y))
        gates.build("Gate_Glass", MAT["Gate_Glass"], coll="Exterior")
    # 광장 가로수·녹지
    trees, trunks = MeshBuf(), MeshBuf()
    nt = 220 if lod == 0 else (110 if lod == 1 else 50)
    for k in range(nt):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(205, 228) if k % 3 else rng.uniform(258, 290)
        p = Vector((math.sin(a) * r, 55 + math.cos(a) * r, 0))
        hgt = rng.uniform(7, 12)
        rad = hgt * rng.uniform(0.3, 0.4)
        seg = 6
        vs = [p + Vector((0, 0, hgt))]
        for j in range(seg):
            aa = 2 * math.pi * j / seg
            vs.append(p + Vector((math.cos(aa) * rad, math.sin(aa) * rad, hgt * 0.3)))
        trees.add(vs, [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)] + [tuple(1 + j for j in range(seg - 1, -1, -1))])
        trunks.box((p.x, p.y, hgt * 0.15), (0.4, 0.4, hgt * 0.3))
    trees.build("Street_Trees", MAT["Tree_Leaf"], coll="Exterior")
    trunks.build("Street_Trunks", MAT["Tree_Trunk"], coll="Exterior")
    # 서울 도심: 고층 아파트 단지 · 업무 빌딩 (저폴리)
    apt, off_ = MeshBuf(), MeshBuf()
    nb = 90 if lod == 0 else (55 if lod == 1 else 24)
    for k in range(nb):
        a = math.radians(rng.uniform(-170, 170))
        if not ALT and abs(math.degrees(a) + 115) < 25:
            continue   # 올림픽주경기장 자리
        r = rng.uniform(320, 560)
        p = Vector((math.sin(a) * r, 55 + math.cos(a) * r, 0))
        front = abs(math.degrees(a)) < 58
        if front:
            w, d, h = rng.uniform(32, 60), rng.uniform(13, 17), rng.uniform(14, 26)
            apt.box((p.x, p.y, h / 2), (w, d, h), rotz=a + math.pi / 2 + rng.uniform(-0.3, 0.3), uv_scale=20.0)
        elif rng.random() < 0.68:
            w, d, h = rng.uniform(32, 60), rng.uniform(13, 17), rng.uniform(45, 95)
            apt.box((p.x, p.y, h / 2), (w, d, h), rotz=a + math.pi / 2 + rng.uniform(-0.3, 0.3), uv_scale=20.0)
        else:
            w = rng.uniform(26, 44); h = rng.uniform(60, 140)
            off_.box((p.x, p.y, h / 2), (w, w * rng.uniform(0.6, 1.0), h), rotz=rng.uniform(0, math.pi), uv_scale=30.0)
    apt.build("City_Apartments", MAT["Apartment"], coll="Exterior")
    off_.build("City_Offices", MAT["Office_Glass"], coll="Exterior")
    # 잠실종합운동장 시설: 올림픽주경기장(저폴리 타원 + 링 지붕) · 보조경기장 — 기존 구장 모델에서만
    if not ALT:
        c = pos(-115, 360)
        ring_o = [Vector((c.x + math.sin(2 * math.pi * i / 64) * 125, c.y + math.cos(2 * math.pi * i / 64) * 100, 0)) for i in range(65)]
        sweep("Olympic_Stadium_Wall", ring_o, [(0.0, 0.0), (0.0, 32.0), (4.0, 32.0), (4.0, 0.0)], MAT["Facade_Panel"], coll="Exterior",
              u_tile=10.0, v_tile=10.0, closed_profile=False)
        sweep("Olympic_Stadium_Roof", ring_o, [(-26.0, 36.0), (2.0, 40.0)], MAT["Roof_Gray"], coll="Exterior", u_tile=10.0, v_tile=10.0)
        sub = MeshBuf()
        q = pos(-150, 300)
        sub.add([q + Vector((-60, -40, 0.01)), q + Vector((60, -40, 0.01)), q + Vector((60, 40, 0.01)), q + Vector((-60, 40, 0.01))],
                [(0, 1, 2, 3)], [(0, 0), (20, 0), (20, 14), (0, 14)])
        sub.build("Aux_Field", MAT["Lawn"], coll="Exterior")
    # 원거리 스카이라인 파노라마 (가로로 긴 투명 배경 이미지)
    far = MeshBuf()
    far.add([Vector((math.cos(2 * math.pi * i / 48) * 1600, 55 + math.sin(2 * math.pi * i / 48) * 1600, -0.3)) for i in range(48)],
            [tuple(range(48))])
    far.build("Ground_Far", MAT["Ground_Far"], coll="Exterior")
    if MAT.get("City_Backdrop"):
        # 사용자 잠실 도심 파노라마 1장 = 외야 정면 ±32도 (반복 없음), 그 바깥은 절차 생성 도시 띠
        bpth = path_points(frange(-32.0, 32.0, 1.0), lambda p: 1500.0)
        L = cumlen(bpth)[-1]
        H = L / MAT["City_Backdrop"].get("aspect", 4.0)
        sweep("City_Backdrop", bpth, [(0.0, -20.0), (0.0, H - 20.0)], MAT["City_Backdrop"], coll="Exterior", u_tile=L, v_tile=H)
        for i, (a0, a1) in enumerate(((-150.0, -31.5), (31.5, 150.0))):
            sp = path_points(frange(a0, a1, 1.5), lambda p: 1480.0)
            Ls = cumlen(sp)[-1]
            sweep(f"City_Side_{i}", sp, [(0.0, -10.0), (0.0, 170.0)], MAT["City_Side"], coll="Exterior", u_tile=180.0 * 6.4, v_tile=180.0)


# ─────────────────────────────── 관중 이미지 (3D 관중 모델 렌더) ───────────────────────────────
def render_crowd_images():
    """ssg_crowd_01~03.png — 게임 관중 3D 모델(crowd_a/b.glb)을 정면·비스듬히 렌더한 투명 배경 이미지"""
    src = ARGS["crowd_models"] or os.path.join(HERE, "..", "..", "public", "live3d", "models")
    imgs = []
    jobs = [("crowd_a.glb", 0.0), ("crowd_b.glb", 0.0), ("crowd_a.glb", 16.0)]
    for i, (f, yaw_deg) in enumerate(jobs):
        path = os.path.join(src, f)
        target = os.path.join(TEX_DIR, f"ssg_crowd_{i + 1:02d}.png")
        if not os.path.exists(path):
            continue
        sc = bpy.data.scenes.new(f"crowd_render_{i}")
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
        cam.data.ortho_scale = max(maxs.x - mins.x, maxs.z - mins.z) * 1.02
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
        sc.render.resolution_y = max(64, int(1024 * (maxs.z - mins.z) / max(1e-3, (maxs.x - mins.x))))
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_mode = "RGBA"
        sc.render.filepath = target
        bpy.ops.render.render(write_still=True, scene=sc.name)
        for o in new + [cam, sun]:
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.scenes.remove(sc)
        if os.path.exists(target):
            imgs.append(target)
    return imgs


# ─────────────────────────────── 조명 · 카메라 · 렌더 ───────────────────────────────
def setup_lighting(night, cloudy=False):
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
        bg.inputs["Color"].default_value = (0.012, 0.016, 0.03, 1) if night else ((0.55, 0.57, 0.6, 1) if cloudy else (0.55, 0.68, 0.9, 1))
        bg.inputs["Strength"].default_value = 0.25 if night else 1.0
    fl = bpy.data.materials.get("Facade_Light")
    if fl:
        b_ = next(n for n in fl.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b_.inputs["Emission Strength"].default_value = 6.0 if night else 1.5
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 0.25 if night else (1.6 if cloudy else 4.2)
    sun.data.angle = math.radians(12 if cloudy else 1.5)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-140))
    sc.collection.objects.link(sun)
    if night:
        phs = list(V(FEAT["outfield_tower_phi_deg"])) + list(V(FEAT["corner_tower_phi_deg"])) + list(V(FEAT["roof_light_racks_phi_deg"]))
        for ph in phs:
            if ph in V(FEAT["roof_light_racks_phi_deg"]) and ROOF_GEOM:
                p = pos(ph, boundary(ph) + ROOF_GEOM["front"] - 1.0, ROOF_GEOM["h"] - 1.5)
            else:
                p = pos(ph, 150 if abs(ph) < 45 else 85, 46)
            lt = bpy.data.objects.new(f"Flood_{ph}", bpy.data.lights.new(f"Flood_{ph}", "SPOT"))
            lt.data.energy = 2.6e6
            lt.data.spot_size = math.radians(70)
            lt.data.color = (1.0, 0.97, 0.9)
            lt.location = p
            lt.rotation_euler = (Vector((0, 55, 0)) - p).to_track_quat("-Z", "Y").to_euler()
            sc.collection.objects.link(lt)


CF = V(OFF["center_m"])
CAMERAS = {
    "01_top_aerial": {"loc": (0, 52, 360), "target": (0, 52, 0), "ortho": 330, "lens": None},
    "02_full_view_pregame": {"loc": (160, 240, 125), "target": (0, 30, 0), "lens": 26},
    "03_pitcher_broadcast": {"loc": (2.2, CF + 6.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "04_behind_home": {"loc": (0, -32.0, 24.0), "target": (0, 60, 0), "lens": 22},
    "05_outfield_scoreboard": {"loc": (10, 30, 12), "target": (0, CF + 17, 18), "lens": 24},
    "06_night_game": {"loc": (-150, -150, 110), "target": (0, 50, 0), "lens": 26},
    "07_cloudy_day": {"loc": (-120, 40, 70), "target": (0, 60, 5), "lens": 24},
}
BROADCAST_CAMERAS = {
    "pitcher_broadcast_cf": {"loc": (2.2, CF + 6.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "behind_home": {"loc": (0, -26.0, 6.0), "target": (0, 30, 1.0), "lens": 40},
    "first_base_side": {"loc": (38, 6, 9), "target": (-6, 22, 1), "lens": 45},
    "third_base_side": {"loc": (-38, 6, 9), "target": (6, 22, 1), "lens": 45},
    "infield_wide": {"loc": (0, -40, 30), "target": (0, 25, 0), "lens": 30},
    "outfield_tracking": {"loc": (0, -18, 22), "target": (0, 90, 4), "lens": 35},
    "homerun_tracking": {"loc": (0, -26, 34), "target": (0, CF - 5, 10), "lens": 28},
    "player_closeup": {"loc": (4, -6, 1.7), "target": (0.9, 0, 1.4), "lens": 85},
    "aerial": {"loc": (0, 52, 270), "target": (0, 52, 0), "lens": 24},
    "pregame_overview": {"loc": (160, 240, 125), "target": (0, 30, 0), "lens": 26},
    "replay_low_1b": {"loc": (26, 30, 1.2), "target": (19.4, 19.4, 0.5), "lens": 70},
}


def make_camera(name, spec):
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    bpy.context.scene.collection.objects.link(cam)
    cam.location = spec["loc"]
    cam.rotation_euler = (Vector(spec["target"]) - Vector(spec["loc"])).to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_end = 3000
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
        sc.eevee.taa_render_samples = 32
    except Exception:
        pass
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    done = []
    for name, spec in CAMERAS.items():
        setup_lighting(name.startswith("06"), cloudy=name.startswith("07"))
        sc.camera = make_camera(name, spec)
        sc.render.filepath = os.path.join(rd, name + ".png")
        bpy.ops.render.render(write_still=True)
        print("[render]", name)
        done.append(name)
    return done


def write_camera_json(out_dir):
    """게임(three.js) 좌표로 변환: (x, y, z)_blender → (x, z, -y)"""
    conv = lambda v: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
    data = {"_note": "three.js 좌표 (Y 위, 중견수 = -Z). fov = 세로 화각(도). renders = 미리보기 렌더, broadcast = 방송 카메라",
            "stadium_id": CFG["id"], "renders": {}, "broadcast": {}}
    for group, items in (("renders", CAMERAS), ("broadcast", BROADCAST_CAMERAS)):
        for name, s in items.items():
            e = {"position": conv(s["loc"]), "target": conv(s["target"])}
            if s.get("ortho"):
                e["ortho_size"] = s["ortho"]
            else:
                e["fov"] = round(math.degrees(2 * math.atan(36 / 2 / s["lens"] * 9 / 16)), 2)
            data[group][name] = e
    with open(os.path.join(out_dir, CFG["camera_file"]), "w", encoding="utf-8") as f:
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
    oval = build_alt_oval(lod, bowl) if ALT else None
    of = build_outfield(lod, bowl)
    seats = seat_positions(bowl) + outfield_seat_positions(of) + build_exciting_zone(lod)
    build_seats(seats, lod)
    build_tables(bowl, lod)
    build_features(lod, bowl, of)
    build_exterior(lod, bowl, oval)
    crowd = build_crowd_billboards(seats, lod, crowd_imgs)
    by_color = {}
    for s_ in seats:
        by_color[s_[5]] = by_color.get(s_[5], 0) + 1
    return {"seats": len(seats), "by_color": by_color, "crowd_sections": crowd}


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
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")


def main():
    global TEX_DIR
    out = os.path.abspath(ARGS["out"])
    os.makedirs(out, exist_ok=True)
    TEX_DIR = os.path.join(out, "textures")
    os.makedirs(TEX_DIR, exist_ok=True)
    summary = {"variant": ARGS["variant"], "stadium_id": CFG["id"], "theme_baked": THEME}
    reset_scene()
    crowd_paths = render_crowd_images()
    for lod in sorted(ARGS["lods"], reverse=True):
        reset_scene()
        info = build_all(lod, crowd_paths)
        name = OUT_NAME + ".glb" if lod == 0 else f"{OUT_NAME}_lod{lod}.glb"
        summary[f"lod{lod}"] = {"seats": info["seats"], "seats_by_color": info["by_color"],
                                "triangles_without_instances": count_tris(), "crowd_sections": len(info["crowd_sections"]),
                                "objects": len([o for o in bpy.data.objects if o.type == "MESH"])}
        if lod == 0:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, OUT_NAME + ".blend"), compress=True)
        export_glb(os.path.join(out, name), lod)
        summary[f"lod{lod}"]["glb_kb"] = os.path.getsize(os.path.join(out, name)) // 1024
        if lod == 0 and ARGS["render"]:
            summary["renders"] = render_views(out)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, OUT_NAME + ".blend"), compress=True)
    write_camera_json(out)
    with open(os.path.join(out, "build_summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print("[done]", json.dumps(summary, ensure_ascii=False))



# ═══════════════════════════════════════════════════════════════════════════
#  인천 SSG 랜더스필드 전용 구현 (아래 정의가 위의 공통 함수를 대체)
# ═══════════════════════════════════════════════════════════════════════════
def _lin(rgb255):
    return tuple((c / 255.0) ** 2.2 for c in rgb255)


with open(os.path.join(PHOTO_DIR, "user_images.json"), encoding="utf-8") as _f:
    USER_IMAGES = json.load(_f)
_SC = USER_IMAGES.get("seat_colors_rgb", {})
SEAT_COLORS = {
    "upper": _lin(_SC.get("green", (39, 93, 72))),
    "green": _lin(_SC.get("green", (39, 93, 72))),
    "teal": _lin(_SC.get("teal", (33, 127, 122))),
    "gray": _lin(_SC.get("gray", (148, 148, 152))),
    "yellow": _lin(_SC.get("yellow", (237, 180, 29))),
    "premium": _lin(_SC.get("premium_black", (55, 53, 55))),
}
SEAT_FILES = {"upper": "ssg_seat_green", "green": "ssg_seat_green", "teal": "ssg_seat_teal", "gray": "ssg_seat_gray",
              "yellow": "ssg_seat_yellow", "premium": "ssg_seat_premium_black"}
SEAT_TILE = {k: (4, 4) for k in SEAT_COLORS}
SSG_RED = _lin((206, 14, 45))
TEAM_COL = {"ssg": (SSG_RED, _lin((20, 20, 22)))}
AD_COLS, AD_ROWS = 4, 8       # 광고 아틀라스 2048×1024 (칸 512×128) = 32칸
AD_SLOTS = AD_COLS * AD_ROWS
ROOF_RANGES = V(BOWL.get("roof_phi_ranges_deg", []))


def has_roof(p):
    return any(a <= p <= b for a, b in ROOF_RANGES)


def g_incheon(w=4096, h=720, seed=31, mountains=True, towers=True):
    """인천 문학동 원거리 배경: 문학산 능선(녹지) · 고층 아파트 단지 · 저층 건물 (투명 하늘). 야구장 요소 없음"""
    def f():
        rng = np.random.default_rng(seed)
        c = np.zeros((h, w, 4), dtype=np.float32)
        xs = np.arange(w)
        if mountains:
            # 원거리 능선 (푸른 회색) + 문학산 (짙은 녹색)
            far = (h * 0.42 + np.sin(xs / w * 5.0 + 0.7) * h * 0.07 + np.sin(xs / w * 17.0) * h * 0.025).astype(int)
            near = (h * 0.5 - np.exp(-((xs / w - 0.62) / 0.12) ** 2) * h * 0.16 + np.sin(xs / w * 29.0 + 2.1) * h * 0.02).astype(int)
            n = np_noise(256, 24, seed)
            for x in range(w):
                c[far[x]:h, x, :3] = [0.42, 0.5, 0.56]; c[far[x]:h, x, 3] = 1
                y0 = max(0, near[x])
                tex = n[(np.arange(y0, h) // 3) % 256, (x // 3) % 256][:, None]
                c[y0:h, x, :3] = np.array([0.13, 0.27, 0.15]) * (0.8 + tex * 0.4)
                c[y0:h, x, 3] = 1
        if towers:
            x = 0
            while x < w:
                bw = int(rng.integers(26, 70))
                kind = rng.random()
                if kind < 0.72:   # 판상형·탑상형 고층 아파트 (밝은 외벽)
                    bh = int(rng.integers(int(h * 0.22), int(h * 0.55)))
                    tone = rng.choice([0.9, 0.86, 0.82, 0.93])
                    tint = np.array([tone, tone * 0.97, tone * 0.92])
                else:             # 저층 상가·업무 건물
                    bh = int(rng.integers(int(h * 0.08), int(h * 0.2)))
                    tone = rng.choice([0.5, 0.58, 0.66])
                    tint = np.array([tone * 0.92, tone, tone * 1.05])
                top = h - bh
                c[top:h, x:x + bw, :3] = tint
                c[top:h, x:x + bw, 3] = 1
                c[top:top + 4, x:x + bw, :3] = tint * 0.7   # 옥상 난간
                for yy in range(top + 8, h - 3, 9):
                    for xx in range(x + 3, x + bw - 3, 8):
                        c[yy:yy + 3, xx:xx + 5, :3] = tint * 0.55
                x += bw + int(rng.integers(2, 30))
        return c
    return f


def g_led_ssg(size=512):
    """빅보드 기본 화면 (게임이 실행 중 점수판 화면으로 교체): 검정 바탕 + SSG 레드 띠 + 이닝 칸"""
    def f():
        c = np.zeros((size // 2, size, 4), dtype=np.float32)
        c[..., :3] = [0.015, 0.02, 0.03]; c[..., 3] = 1
        yy, xx = np.mgrid[0:size // 2, 0:size]
        c[(yy > size * 0.03) & (yy < size * 0.1), :3] = [0.8, 0.04, 0.12]
        for i in range(12):
            cell = (xx > size * (0.06 + i * 0.075)) & (xx < size * (0.12 + i * 0.075)) & (yy > size * 0.18) & (yy < size * 0.27)
            c[cell, :3] = [0.92, 0.92, 0.88]
        return c
    return f


def build_materials(lod):
    tx = ARGS["textures"] or os.path.join(HERE, "..", "..", "public", "live3d", "textures")
    g_light = load_image(os.path.join(tx, "grass_light.jpg"), "grass_light")
    g_dark = load_image(os.path.join(tx, "grass_dark.jpg"), "grass_dark")
    dirt = load_image(os.path.join(tx, "dirt.jpg"), "dirt")
    principled("Grass_Light", img=g_light, rough=0.95)
    principled("Grass_Dark", img=g_dark, rough=0.95)
    principled("Dirt", img=dirt, rough=1.0)
    principled("Warning_Track", img=surface("ssg_warning_track", g_concrete((0.45, 0.2, 0.1), seed=41)), rough=1.0)
    principled("Chalk", (0.95, 0.95, 0.93), rough=0.7)
    principled("Concrete", img=surface("ssg_concrete", g_concrete((0.66, 0.66, 0.64), seed=3)), rough=0.9)
    principled("Concrete_Dark", img=surface("ssg_concrete_dark", g_concrete((0.3, 0.31, 0.32), seed=5)), rough=0.85)
    principled("Facade_Panel", img=surface("ssg_facade_concrete", g_concrete((0.84, 0.84, 0.82), var=0.04, seed=11)), rough=0.8)
    steel = surface("ssg_steel_white", g_panel((0.92, 0.93, 0.94), (0.78, 0.79, 0.81), cols=8))
    principled("Tower_Concrete", img=steel, rough=0.45, metal=0.3)
    principled("Metal", (0.8, 0.81, 0.82), rough=0.35, metal=0.6)
    principled("Metal_Dark", (0.07, 0.075, 0.08), rough=0.45, metal=0.6)
    for key, col in SEAT_COLORS.items():
        principled(f"Seat_{key.capitalize()}", col, rough=0.5)
        principled(f"Seat_Row_{key.capitalize()}", img=surface(SEAT_FILES[key], g_seat_row(col)), rough=0.6)
    principled("Table_Seat", img=surface("ssg_table_seat", g_panel((0.16, 0.16, 0.17), (0.08, 0.08, 0.09), cols=4, rows=2)), rough=0.5)
    principled("Padding", img=surface("ssg_wall_padding_green", g_panel((0.05, 0.22, 0.12), (0.03, 0.12, 0.07), cols=3)), rough=0.85)
    principled("Batters_Eye", (0.02, 0.07, 0.04), rough=0.95)
    principled("Scoreboard_Frame", img=surface("ssg_bigboard_frame_panel", g_panel((0.03, 0.03, 0.035), (0.09, 0.09, 0.1), cols=8, rows=4)),
               rough=0.45, metal=0.3)
    principled("Scoreboard_Back", img=surface("ssg_bigboard_back_panel", g_panel((0.32, 0.33, 0.35), (0.2, 0.21, 0.23), cols=6, rows=6)),
               rough=0.55, metal=0.35)
    for nm, rel in (("Scoreboard_Frame_Photo", "ssg/ssg_bigboard_frame.png"), ("Scoreboard_Back_Photo", "ssg/ssg_bigboard_back.png"),
                    ("Bigboard_Top", "ssg/ssg_bigboard_top_decoration.png")):
        im = asset(rel)
        if im:
            principled(nm, img=im, rough=0.5, metal=0.25, alpha_img=True)
    roof_white = surface("ssg_roof_white", g_panel((0.95, 0.95, 0.94), (0.85, 0.85, 0.84), cols=4))
    principled("Roof_White", img=roof_white, rough=0.55)
    principled("Roof_Gray", img=roof_white, rough=0.55)   # 불펜 덮개 등 공통 함수용 (SSG = 흰 막)
    principled("Steel_White", img=steel, rough=0.4, metal=0.25)
    principled("Foul_Pole", (0.97, 0.82, 0.08), rough=0.4, metal=0.2)
    principled("Net", img=save_image("net", g_net()()), rough=0.9, alpha_img=True)
    principled("LED_Main", img=save_image("ssg_led_main", g_led_ssg()()), rough=0.3, emis_img=True, emis_strength=1.6)
    principled("Light_Panel", (1.0, 0.98, 0.9), rough=0.2, emis=(1.0, 0.97, 0.88), emis_strength=6.0)
    principled("Facade_Light", SSG_RED, rough=0.3, emis=SSG_RED, emis_strength=3.0)
    principled("Wood_Table", (0.42, 0.28, 0.16), rough=0.6)
    principled("BBQ_Table", img=surface("ssg_bbq_table", g_panel((0.4, 0.24, 0.13), (0.25, 0.14, 0.07), cols=1, rows=8)), rough=0.6)
    principled("Picnic_Grass", img=surface("ssg_picnic_grass", g_concrete((0.18, 0.4, 0.12), seed=17)), rough=0.95)
    for i, col in enumerate(((0.75, 0.08, 0.12), (0.95, 0.75, 0.1), (0.1, 0.35, 0.7), (0.9, 0.9, 0.88))):
        principled(f"Picnic_Mat_{i}", col, rough=0.8)
    principled("Canopy_White", (0.93, 0.93, 0.92), rough=0.6)
    principled("Interior", (0.06, 0.06, 0.07), rough=0.9)
    principled("White_Mark", (0.95, 0.95, 0.95), rough=0.6, emis=(0.95, 0.95, 0.95), emis_strength=0.2)
    principled("Ground_Out", img=surface("ssg_plaza_paving", g_concrete((0.62, 0.6, 0.57), var=0.06, seed=21)), rough=1.0)
    principled("Asphalt", img=surface("asphalt", g_concrete((0.16, 0.16, 0.17), var=0.04, seed=23)), rough=0.95)
    principled("Road_Line", (0.95, 0.95, 0.9), rough=0.6)
    principled("Lawn", img=g_dark, rough=0.95)
    principled("Apron_Turf", img=g_dark, rough=0.95)
    principled("Tree_Leaf", (0.08, 0.27, 0.1), rough=0.9)
    principled("Tree_Trunk", (0.25, 0.17, 0.1), rough=0.9)
    principled("Apartment", img=surface("incheon_apartment", g_panel((0.88, 0.86, 0.82), (0.38, 0.43, 0.48), cols=16, rows=18, var=0.02)), rough=0.9)
    principled("Office_Glass", img=surface("incheon_office_glass", g_panel((0.3, 0.38, 0.46), (0.6, 0.65, 0.7), cols=12, rows=20, var=0.04)),
               rough=0.2, metal=0.4)
    principled("Forest", (0.07, 0.2, 0.08), rough=1.0)
    if lod <= 1:
        city = surface("ssg_city_background", g_incheon())
        principled("City_Backdrop", img=city, rough=1.0, alpha_img=True)
        MAT["City_Backdrop"]["aspect"] = city.size[0] / max(1, city.size[1])
        principled("City_Side", img=surface("ssg_forest_background", g_incheon(seed=37, towers=True)), rough=1.0, alpha_img=True)
    principled("Ground_Far", (0.2, 0.24, 0.2), rough=1.0)
    glass("Glass")
    glass("Gate_Glass", tint=(0.35, 0.5, 0.62), alpha=0.6)
    # ── SSG 구단 요소 (Theme_* 이름 유지: 공통 함수가 참조 · 이 구장은 SSG 단일 테마로 GLB 에 구움) ──
    pri, dark = TEAM_COL["ssg"]
    principled("Theme_Primary", pri, rough=0.5, emis=pri, emis_strength=0.25)
    principled("Theme_Dark", dark, rough=0.5)
    principled("Theme_Ads", img=asset("ssg/ssg_ad_atlas.jpg") or save_image("ads_fallback", g_led_ssg()()), rough=0.4,
               emis_img=True, emis_strength=0.6)
    principled("Theme_Logo", img=asset("ssg/ssg_landers_wordmark.png"), rough=0.4, alpha_img=True, emis_img=True, emis_strength=0.5)
    principled("Theme_GroundLogo", img=asset("ssg/ssg_ground_logo.png"), rough=0.8, alpha_img=True)
    principled("Theme_TowerAd_L", img=asset("ssg/ads/ssg_ad_01_ssg_landers_no_limits.jpg"), rough=0.4, emis_img=True, emis_strength=0.7)
    principled("Theme_TowerAd_R", img=asset("ssg/ads/ssg_ad_21_hanseong_chemical.jpg"), rough=0.4, emis_img=True, emis_strength=0.7)
    principled("Theme_Cheer_Banner", img=asset("ssg/ads/ssg_ad_01_ssg_landers_no_limits.jpg"), rough=0.5, emis_img=True, emis_strength=0.4)
    principled("Theme_Dugout_Banner", img=asset("ssg/ads/ssg_ad_20_emart_shinhan_ssgcom_strip.jpg"), rough=0.5, emis_img=True, emis_strength=0.3)
    principled("Theme_Flag", img=asset("ssg/ssg_dynamic_logo.png"), rough=0.6, alpha_img=True)
    principled("Stadium_Logo", img=asset("ssg/ssg_stadium_logo.png"), rough=0.5, alpha_img=True, emis_img=True, emis_strength=0.4)
    for nm in ("Theme_TowerAd_L", "Theme_TowerAd_R", "Theme_Logo", "Theme_Ads", "Scoreboard_Frame_Photo", "Scoreboard_Back_Photo",
               "Bigboard_Top", "City_Backdrop", "City_Side", "Stadium_Logo", "Theme_Flag"):
        if nm in MAT:
            MAT[nm].use_backface_culling = True
    # 투명 배경 이미지 = 알파 컷아웃(glTF MASK): 반투명 정렬 순서 문제로 원거리 배경이 가까운 로고·프레임을 덮지 않도록
    for nm in ("City_Backdrop", "City_Side", "Scoreboard_Frame_Photo", "Scoreboard_Back_Photo", "Bigboard_Top", "Theme_Logo",
               "Stadium_Logo", "Theme_Flag", "Theme_GroundLogo"):
        if nm in MAT:
            alpha_clip(MAT[nm])


def alpha_clip(m, threshold=0.5):
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tn = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
    if tn is None:
        return
    for l in list(bsdf.inputs["Alpha"].links):
        nt.links.remove(l)
    mt = nt.nodes.new("ShaderNodeMath")
    mt.operation = "GREATER_THAN"
    mt.inputs[1].default_value = threshold
    nt.links.new(tn.outputs["Alpha"], mt.inputs[0])
    nt.links.new(mt.outputs["Value"], bsdf.inputs["Alpha"])
    for attr, val in (("surface_render_method", "DITHERED"), ("blend_method", "CLIP")):
        try:
            setattr(m, attr, val)
        except Exception:
            pass


# ─────────────────────────────── 3D 보조 ───────────────────────────────
def beam(buf, a, b, w=0.15):
    """두 3D 점을 잇는 각재 (케이블·트러스)"""
    a, b = Vector(a), Vector(b)
    d = b - a
    if d.length < 1e-6:
        return
    z = d.normalized()
    x = z.cross(Vector((0, 0, 1)))
    if x.length < 1e-6:
        x = Vector((1, 0, 0))
    x.normalize()
    y = z.cross(x)
    cs = []
    for s in (0.0, 1.0):
        for (u, v) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            cs.append(a + d * s + x * (u * w / 2) + y * (v * w / 2))
    for fc in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        buf.add([cs[i] for i in fc], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, d.length), (0, d.length)])


def build_ssg_roof(ri, rp, back, front, roof_h, span, lod):
    """흰색 반복 삼각 막구조 지붕: 앞 끝이 톱니처럼 튀어나온 접힌 막(능선·골 반복) + 뒤쪽 흰 철골 마스트·케이블"""
    pitch = 4.5
    smp = resample(rp, pitch)
    mem, under = MeshBuf(), MeshBuf()
    pts = []
    for k, (p, tg, s) in enumerate(smp):
        n = outward(p, tg)
        ridge = k % 2 == 1
        fd = front - (2.2 if ridge else 0.0)
        zf = roof_h - 0.6 + (0.9 if ridge else 0.0)
        zb = roof_h + 2.6 + (1.3 if ridge else 0.0)
        zm = (zf + zb) / 2 + (0.6 if ridge else -0.2)
        f = p + n * fd
        m = p + n * ((fd + back) / 2)
        b = p + n * back
        pts.append((Vector((f.x, f.y, zf)), Vector((m.x, m.y, zm)), Vector((b.x, b.y, zb)), s))
    for k in range(len(pts) - 1):
        (f0, m0, b0, s0), (f1, m1, b1, s1) = pts[k], pts[k + 1]
        u0, u1 = s0 / 8.0, s1 / 8.0
        for (a0, a1, c0, c1, v0, v1) in ((f0, f1, m0, m1, 0.0, 0.5), (m0, m1, b0, b1, 0.5, 1.0)):
            mem.add([a0, a1, c1, c0], [(0, 1, 2, 3)], [(u0, v0 * 3), (u1, v0 * 3), (u1, v1 * 3), (u0, v1 * 3)])
            under.add([a0 - Vector((0, 0, 0.25)), c0 - Vector((0, 0, 0.25)), c1 - Vector((0, 0, 0.25)), a1 - Vector((0, 0, 0.25))],
                      [(0, 1, 2, 3)], [(u0, v0 * 3), (u0, v1 * 3), (u1, v1 * 3), (u1, v0 * 3)])
    mem.build(f"Roof_Membrane_{ri}", MAT["Roof_White"])
    under.build(f"Roof_Membrane_Under_{ri}", MAT["Roof_White"])
    # 앞 끝 테두리 강관 · 뒤쪽 주 트러스 보
    edge = MeshBuf()
    for k in range(len(pts) - 1):
        beam(edge, pts[k][0], pts[k + 1][0], 0.35)
        beam(edge, pts[k][2], pts[k + 1][2], 0.6)
    edge.build(f"Roof_Edge_{ri}", MAT["Steel_White"])
    if lod <= 1:
        tr = MeshBuf()
        for k in range(0, len(pts), 2):
            f, m, b, s = pts[k]
            top = b + Vector((0, 0, 9.0))
            beam(tr, b - Vector((0, 0, 4.0)), top, 0.7)            # 흰 철골 마스트
            beam(tr, top, pts[min(len(pts) - 1, k + 1)][0], 0.08)  # 앞 끝 지지 케이블
            beam(tr, top, m, 0.08)
            if k + 2 < len(pts):
                beam(tr, b + Vector((0, 0, 0.5)), pts[k + 2][2] + Vector((0, 0, 0.5)), 0.25)
        tr.build(f"Roof_Truss_{ri}", MAT["Steel_White"])
    # 지붕 아래 조명 띠 (앞 끝 아래)
    lights = MeshBuf()
    for k in range(len(pts) - 1):
        a = pts[k][0] + (pts[k][1] - pts[k][0]) * 0.15 - Vector((0, 0, 0.5))
        b = pts[k + 1][0] + (pts[k + 1][1] - pts[k + 1][0]) * 0.15 - Vector((0, 0, 0.5))
        beam(lights, a, b, 0.5)
    lights.build(f"Roof_Lights_{ri}", MAT["Light_Panel"])


# ─────────────────────────────── 빅보드 (중앙 외야 초대형 전광판) ───────────────────────────────
def build_scoreboard(lod, sb):
    """초대형 빅보드: LED 화면(63.398 × 17.962m, 독립 메시) · 사용자 프레임 이미지(화면 자리 투명) · 상단 장식 프레임 ·
    상단 SSG LANDERS 로고 · 하단 SSG.COM 광고 · 좌우 기업 광고판 · 후면 금속 외장 · 관리 통로"""
    phi = sb["phi_deg"]
    c = pos(phi, fence_r(phi) + sb["gap_behind_fence_m"])
    face = -pos(phi, 1.0)
    face = Vector((face.x, face.y, 0)).normalized()
    right = Vector((-face.y, face.x, 0))
    rot = math.atan2(right.y, right.x)
    w, hh, z0 = sb["led_width_m"], sb["led_height_m"], sb["led_bottom_m"]
    scr = MeshBuf()
    a, b = c - right * (w / 2), c + right * (w / 2)
    scr.add([Vector((a.x, a.y, z0)), Vector((b.x, b.y, z0)), Vector((b.x, b.y, z0 + hh)), Vector((a.x, a.y, z0 + hh))],
            [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)])
    scr.build("LED_Main", MAT["LED_Main"])
    geo = json.load(open(os.path.join(PHOTO_DIR, "image_geometry.json"), encoding="utf-8"))
    g = geo["bigboard_frame"]
    iw, ih = g["image_px"]
    sx0, sy0, sx1, sy1 = g["screen_px"]
    ppx, ppy = (sx1 - sx0) / w, (sy1 - sy0) / hh      # 실제 LED 비율 유지 → 프레임 이미지를 가로·세로 따로 맞춤
    fw, fh = iw / ppx, ih / ppy
    f_bot = z0 - (ih - sy1) / ppy
    f_top = f_bot + fh
    fl = (sx0 + sx1) / 2 / ppx - fw / 2                # 화면 중심과 프레임 중심 차이
    fc = c - right * fl
    body_d = 7.0
    back = fc - face * (body_d / 2 + 0.1)
    if MAT.get("Scoreboard_Frame_Photo"):
        logo_quad("LED_Main_Frame", tuple(fc - face * 0.06 + Vector((0, 0, f_bot + fh / 2))), face, fw, fh, MAT["Scoreboard_Frame_Photo"])
    body = MeshBuf()
    body_top = f_top - 3.0
    body.box((back.x, back.y, body_top / 2), (fw - 1.2, body_d, body_top), rotz=rot, uv_scale=6.0)
    body.build("Scoreboard_Back", MAT["Scoreboard_Back"])
    if MAT.get("Scoreboard_Back_Photo"):
        logo_quad("Scoreboard_Back_Face", tuple(back - face * (body_d / 2 + 0.05) + Vector((0, 0, body_top / 2))), -face, fw - 1.2,
                  body_top, MAT["Scoreboard_Back_Photo"])
    # 상단 장식 프레임 + SSG LANDERS 로고
    if MAT.get("Bigboard_Top"):
        tw_, th_ = geo["bigboard_top"]["image_px"]
        dw = fw * 0.62
        dh = dw * th_ / tw_ * 0.8
        logo_quad("Bigboard_Top_Decoration", tuple(fc - face * 0.2 + Vector((0, 0, f_top - 1.5 + dh / 2))), face, dw, dh, MAT["Bigboard_Top"])
        top = f_top - 1.5 + dh
    else:
        top = f_top
    logo_quad("Scoreboard_Logo", tuple(fc + face * 0.1 + Vector((0, 0, f_top + 1.8))), face, 15.0, 5.0, MAT["Theme_Logo"])
    # 하단 SSG.COM 광고 영역 (아틀라스: SSG.COM · emart · 신한 3칸)
    ad = MeshBuf()
    q = c + face * 0.08
    slots = (3, 1, 7)
    for i, slot in enumerate(slots):
        a2 = q + right * (-w / 2 + i * w / 3)
        ad.quad(a2, a2 + right * (w / 3), z0 - 3.4, z0 - 0.9, ad_uv(slot))
    ad.build("AdBoard_Bigboard_Bottom", MAT["Theme_Ads"])
    # 하단 '인천 SSG 랜더스필드' 간판 (구장 엠블럼) — 빅보드 아래 시야 차단 구조 위
    sp_ = pos(phi, fence_r(phi) + 13.3)
    logo_quad("Bigboard_Stadium_Sign", (sp_.x, sp_.y, 6.6), face, 6.4, 3.2, MAT["Stadium_Logo"])
    # 좌우 기업 광고판 (프레임 바깥, 철골 기둥 위)
    side = MeshBuf()
    for sgn, mat in ((-1, MAT["Theme_TowerAd_L"]), (1, MAT["Theme_TowerAd_R"])):
        p_ = fc + right * (sgn * (fw / 2 + 8.5))
        logo_quad(f"Bigboard_Side_Ad_{'L' if sgn < 0 else 'R'}", tuple(p_ + face * 0.3 + Vector((0, 0, z0 + hh * 0.55))), face, 15.0, 4.4, mat)
        for k in (-5.5, 5.5):
            pp = p_ + right * k - face * 0.3
            side.box((pp.x, pp.y, (z0 + hh * 0.55) / 2), (0.6, 0.6, z0 + hh * 0.55), rotz=rot)
    side.build("Bigboard_Side_Ad_Posts", MAT["Steel_White"])
    # 관리 통로 (LED 아래 캣워크 + 난간) · 후면 계단탑 · 상단 철골
    st = MeshBuf()
    cw = c - face * 0.9
    st.box((cw.x, cw.y, z0 - 0.6), (w + 2.0, 1.4, 0.15), rotz=rot)
    for k in range(-12, 13):
        p_ = c + right * (k * (w + 2.0) / 24) - face * 0.25
        st.box((p_.x, p_.y, z0 - 0.05), (0.05, 0.05, 1.1), rotz=rot)
    p_ = c - face * 0.25
    st.box((p_.x, p_.y, z0 + 0.5), (w + 2.0, 0.05, 0.05), rotz=rot)
    for sgn in (-1, 1):
        p_ = back + right * (sgn * (fw / 2 - 3.0)) - face * (body_d / 2 + 2.0)
        st.box((p_.x, p_.y, body_top / 2), (3.0, 3.0, body_top), rotz=rot, uv_scale=3.0)
    st.box((back.x, back.y, body_top + 0.1), (fw - 1.0, body_d + 1.0, 0.2), rotz=rot)
    st.build("Scoreboard_Steel", MAT["Steel_White"])
    return {"center": c, "face": face, "right": right, "top": top, "frame_width": fw}


# ─────────────────────────────── 외야 (펜스 · 특화 시설 · 조명탑) ───────────────────────────────
OUTFIELD_SEAT_COLOR = {"seats_gray": "gray", "couple_zone": "yellow"}


def build_outfield(lod, bowl):
    step = {0: 0.5, 1: 1.0, 2: 2.5}[lod]
    phis = frange(-45.0, 45.0, step)
    pts = path_points(phis, fence_r)
    sweep("Fence", pts, [(0.0, 0.0), (0.0, FENCE_H), (0.45, FENCE_H), (0.45, 0.0)], MAT["Padding"], u_tile=4.5, v_tile=FENCE_H)
    sweep("Fence_Cap", pts, [(-0.02, FENCE_H - 0.1), (-0.02, FENCE_H), (0.47, FENCE_H)], MAT["Foul_Pole"])
    be = V(FEAT["batters_eye_phi_deg"])
    marks = [m[0] for m in FEAT["distance_markers"]]
    ad_i = 0
    keep = lambda p: not (be[0] <= p <= be[1]) and all(abs(p - m) > 2.2 for m in marks)
    for run in split_runs(phis, keep):
        rp = path_points(run, fence_r)
        for p, tg, s in resample(rp, 8.2):
            n = outward(p, tg)
            cc = p - n * 0.03
            a, b = cc - tg * 4.0, cc + tg * 4.0
            u0, v0, u1, v1 = ad_uv(ad_i % AD_SLOTS)
            buf = MeshBuf()
            buf.add([Vector((a.x, a.y, 0.3)), Vector((b.x, b.y, 0.3)), Vector((b.x, b.y, FENCE_H - 0.3)), Vector((a.x, a.y, FENCE_H - 0.3))],
                    [(0, 3, 2, 1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
            buf.build(f"AdBoard_{ad_i:02d}", MAT["Theme_Ads"])
            ad_i += 1
    for ph, label in FEAT["distance_markers"]:
        p = pos(ph, fence_r(ph) - 0.05)
        wordmark(f"Distance_{label}_{int(ph)}", label, (p.x, p.y, FENCE_H * 0.55), math.radians(-ph), 0.8, extrude=0.02,
                 mat=MAT["White_Mark"])
    poles = MeshBuf()
    for sg in (45, -45):
        p = pos(sg, fence_r(sg) + 0.6)
        poles.box((p.x, p.y, 13), (0.35, 0.35, 26))
        q = pos(sg + (-0.6 if sg > 0 else 0.6), fence_r(sg) + 0.6)
        poles.box((q.x, q.y, 15), (0.05, 0.05, 20))
    poles.build("Foul_Poles", MAT["Foul_Pole"])
    # 중앙 외야 타자 시야 차단 구조 (짙은 녹색 · 빅보드 아래)
    bp = path_points(frange(be[0], be[1], step), fence_r)
    sweep("Batters_Eye", bp, [(0.5, 0.0), (0.5, 5.0), (13.0, 5.0), (13.0, 0.0)], MAT["Batters_Eye"], u_tile=6.0, v_tile=6.0)

    groups, zones_out = [], []
    o_rows = V(FEAT["outfield_rows"])
    deep = 3.0
    for zi, (a0, a1, kind, label) in enumerate(V(FEAT["outfield_zones"])):
        rr = [a0] + [p for p in phis if a0 < p < a1] + [a1]
        rp = path_points(rr, fence_r)
        zones_out.append({"kind": kind, "label": label, "phi_deg": [a0, a1]})
        tag = f"{zi}_{kind}"
        if kind in OUTFIELD_SEAT_COLOR:
            color = OUTFIELD_SEAT_COLOR[kind]
            rows = o_rows if kind == "seats_gray" else max(6, o_rows - 4)
            prof, orows, back_d, top_h = stand_profile(rows, FENCE_H + 0.3)
            su, sv = seat_uv(color, 0.85, 0.42)
            sweep(f"Tier_Outfield_{tag}", rp, prof, MAT[f"Seat_Row_{color.capitalize()}"] if lod >= 1 else MAT["Concrete_Dark"],
                  u_tile=su if lod >= 1 else 4.0, v_tile=sv if lod >= 1 else 4.0)
            if lod <= 1:
                sweep(f"Rail_Outfield_{tag}", rp, [(0.3, FENCE_H + 1.25), (0.36, FENCE_H + 1.25), (0.36, FENCE_H + 1.3), (0.3, FENCE_H + 1.3)],
                      MAT["Metal"], closed_profile=True)
            adb = MeshBuf()
            for k, (p, tg, s) in enumerate(resample(rp, 12.5)):
                n = outward(p, tg)
                cc = p + n * (back_d - 0.55)
                adb.quad(cc - tg * 6.0, cc + tg * 6.0, top_h + 2.1, top_h + 4.6, ad_uv((k * 3 + zi * 5 + 2) % AD_SLOTS))
            adb.build(f"AdBoard_Outfield_Top_{tag}", MAT["Theme_Ads"])
            groups.append((rp, orows, color))
            deep = max(deep, back_d)
        elif kind == "green_zone":
            # 몰리스 그린존: 펜스 뒤 경사 잔디 관람석 · 피크닉 매트 · 낮은 안전 난간 · 이동 통로 · 외야 정자 · 기념 공간
            D = 17.0
            sweep(f"GreenZone_Slope_{zi}", rp, [(0.45, FENCE_H), (1.2, FENCE_H + 0.4), (D, FENCE_H + 5.2), (D + 0.6, FENCE_H + 5.2),
                                                (D + 0.6, 0.0)], MAT["Picnic_Grass"], u_tile=3.0, v_tile=3.0)
            sweep(f"GreenZone_Rail_{zi}", rp, [(0.9, FENCE_H + 0.3), (0.9, FENCE_H + 1.1)], MAT["Glass"], u_tile=3.0, v_tile=1.0)
            mats_ = [MeshBuf() for _ in range(4)]
            paths = MeshBuf()
            rng_ = random.Random(14 + zi)
            normals = miter_normals(rp)
            for row in range(4):
                d = 3.5 + row * 3.3
                off = [rp[i] + normals[i] * d for i in range(len(rp))]
                for p, tg, s in resample(off, 4.2):
                    if (s % 16.0) < 1.6:
                        continue
                    if rng_.random() < 0.25:
                        continue
                    z = FENCE_H + 0.4 + (d - 1.2) / (D - 1.2) * 4.8 + 0.03
                    rot = math.atan2(tg.y, tg.x)
                    mats_[rng_.randrange(4)].box((p.x, p.y, z), (1.9, 1.5, 0.04), rotz=rot + rng_.uniform(-0.2, 0.2))
            for p, tg, s in resample(rp, 16.0):
                n = outward(p, tg)
                for k in range(9):
                    d0 = 1.4 + k * 1.75
                    q = p + n * d0
                    z = FENCE_H + 0.4 + (d0 - 1.2) / (D - 1.2) * 4.8
                    paths.box((q.x, q.y, z), (1.4, 1.75, 0.18), rotz=math.atan2(tg.y, tg.x))
            for i, mb in enumerate(mats_):
                mb.build(f"GreenZone_Picnic_Mats_{zi}_{i}", MAT[f"Picnic_Mat_{i}"])
            paths.build(f"GreenZone_Paths_{zi}", MAT["Concrete"])
            # 외야 정자 (흰 막 지붕) + 최정 기념 공간 (벽면 패널)
            mid = rp[len(rp) // 2]
            tgm = (rp[min(len(rp) - 1, len(rp) // 2 + 1)] - rp[max(0, len(rp) // 2 - 1)]).normalized()
            nm_ = outward(mid, tgm)
            pv = mid + nm_ * (D + 4.0)
            pav = MeshBuf()
            for sx in (-3.0, 3.0):
                for sy in (-2.5, 2.5):
                    q = pv + tgm * sx + nm_ * sy
                    pav.box((q.x, q.y, FENCE_H + 5.2 + 1.5), (0.25, 0.25, 3.0))
            pav.box((pv.x, pv.y, FENCE_H + 5.2 + 3.1), (7.0, 6.0, 0.25), rotz=math.atan2(tgm.y, tgm.x))
            pav.box((pv.x, pv.y, FENCE_H + 5.2 - 0.1), (8.0, 7.0, 0.2), rotz=math.atan2(tgm.y, tgm.x))
            pav.build(f"Outfield_Pavilion_{zi}", MAT["Steel_White"])
            mm = mid + nm_ * (D + 0.9) + tgm * 9.0
            mem_ = MeshBuf()
            mem_.box((mm.x, mm.y, FENCE_H + 5.2 + 1.4), (6.0, 0.5, 2.8), rotz=math.atan2(tgm.y, tgm.x))
            mem_.build(f"Memorial_Wall_{zi}", MAT["Theme_Dark"])
            wordmark(f"Memorial_Text_{zi}", "LEGEND 14", tuple(mm - nm_ * 0.27 + Vector((0, 0, FENCE_H + 5.2 + 1.6))), math.atan2(-nm_.x, nm_.y),
                     0.8, extrude=0.03, mat=MAT["White_Mark"])
            deep = max(deep, D + 8.0)
        elif kind == "party_deck":
            # 외야 파티덱: 높은 데크 · 유리 난간 · 테이블 · 흰 그늘막
            D, Z = 11.0, FENCE_H + 3.2
            sweep(f"PartyDeck_{zi}", rp, [(0.45, FENCE_H), (0.45, Z), (D, Z), (D, 0.0)], MAT["Concrete"], u_tile=4.0, v_tile=4.0)
            sweep(f"PartyDeck_Rail_{zi}", rp, [(0.6, Z), (0.6, Z + 1.1)], MAT["Glass"], u_tile=3.0, v_tile=1.1)
            tb, fr, cn = MeshBuf(), MeshBuf(), MeshBuf()
            normals = miter_normals(rp)
            for d in (3.0, 6.5):
                off = [rp[i] + normals[i] * d for i in range(len(rp))]
                for p, tg, s in resample(off, 3.6):
                    rot = math.atan2(tg.y, tg.x)
                    tb.box((p.x, p.y, Z + 1.0), (1.6, 0.9, 0.06), rotz=rot)
                    fr.box((p.x, p.y, Z + 0.5), (0.1, 0.1, 1.0), rotz=rot)
            for p, tg, s in resample(rp, 9.0):
                n = outward(p, tg)
                q = p + n * (D * 0.55)
                cn.add([q - tg * 4.2 + n * 4.0 + Vector((0, 0, Z + 3.4)), q + tg * 4.2 + n * 4.0 + Vector((0, 0, Z + 3.4)),
                        q + tg * 4.2 - n * 4.0 + Vector((0, 0, Z + 2.8)), q - tg * 4.2 - n * 4.0 + Vector((0, 0, Z + 2.8))],
                       [(0, 1, 2, 3)])
                for e in (-3.8, 3.8):
                    qq = q + tg * e + n * 3.6
                    fr.box((qq.x, qq.y, Z + 1.7), (0.12, 0.12, 3.4))
            tb.build(f"PartyDeck_Tables_{zi}", MAT["BBQ_Table"])
            fr.build(f"PartyDeck_Frames_{zi}", MAT["Metal"])
            cn.build(f"PartyDeck_Canopy_{zi}", MAT["Canopy_White"])
            deep = max(deep, D + 2.0)
        elif kind == "bbq_zone":
            # 바비큐존: 3단 테라스 · 테이블(목재 상판·금속 프레임) · 전용 벤치 · 구역 간판
            terr = [(0.45, FENCE_H + 0.4, 4.8), (5.25, FENCE_H + 1.6, 4.8), (10.05, FENCE_H + 2.8, 4.8)]
            prof = [(0.45, 0.0), (0.45, terr[0][1])]
            for (d0, z, dep) in terr:
                prof += [(d0, z), (d0 + dep, z)]
                if (d0, z, dep) != terr[-1]:
                    prof.append((d0 + dep, z + 1.2))
            prof += [(terr[-1][0] + terr[-1][2], 0.0)]
            sweep(f"BBQ_Terrace_{zi}", rp, prof, MAT["Concrete"], u_tile=4.0, v_tile=4.0)
            sweep(f"BBQ_Rail_{zi}", rp, [(0.7, FENCE_H + 0.4), (0.7, FENCE_H + 1.4)], MAT["Metal"], u_tile=3.0, v_tile=1.0)
            tb, fr, bn = MeshBuf(), MeshBuf(), MeshBuf()
            normals = miter_normals(rp)
            for (d0, z, dep) in terr:
                off = [rp[i] + normals[i] * (d0 + dep * 0.5) for i in range(len(rp))]
                for p, tg, s in resample(off, 3.4):
                    rot = math.atan2(tg.y, tg.x)
                    n = outward(p, tg)
                    tb.box((p.x, p.y, z + 0.76), (1.8, 0.9, 0.06), rotz=rot)
                    for e in (-0.75, 0.75):
                        qq = p + tg * e
                        fr.box((qq.x, qq.y, z + 0.37), (0.06, 0.8, 0.74), rotz=rot)
                    for sgn in (-1, 1):
                        qb = p + n * (sgn * 0.85)
                        bn.box((qb.x, qb.y, z + 0.45), (1.8, 0.35, 0.06), rotz=rot)
            tb.build(f"BBQ_Tables_{zi}", MAT["BBQ_Table"])
            fr.build(f"BBQ_Table_Frames_{zi}", MAT["Metal_Dark"])
            bn.build(f"BBQ_Benches_{zi}", MAT["Seat_Gray"])
            sg_ = MeshBuf()
            for k, (p, tg, s) in enumerate(resample(rp, 13.0)):
                n = outward(p, tg)
                cc = p + n * (terr[-1][0] + terr[-1][2] - 0.2)
                sg_.quad(cc - tg * 5.0, cc + tg * 5.0, terr[-1][1] + 2.4, terr[-1][1] + 4.6, ad_uv((k * 7 + 4) % AD_SLOTS))
            sg_.build(f"AdBoard_BBQ_Sign_{zi}", MAT["Theme_Ads"])
            deep = max(deep, 15.5)
    full = path_points(phis, fence_r)
    sweep("Facade_Light_O", full, [(deep + 0.6, FENCE_H + 5.6), (deep + 0.6, FENCE_H + 6.4)], MAT["Facade_Light"], u_tile=4.0, v_tile=0.8)
    sweep("Outfield_Back_Wall", full, [(deep + 0.5, 0.0), (deep + 0.5, FENCE_H + 5.4)], MAT["Facade_Panel"], u_tile=6.0, v_tile=6.0)

    sb = build_scoreboard(lod, FEAT["scoreboard"])
    # 외야 좌·우 철골 조명탑 (흰 강관 기둥 + 상단 투광기 프레임) · 외야 양 끝 조명탑
    towers, panels = MeshBuf(), MeshBuf()
    for ph in V(FEAT["outfield_tower_phi_deg"]):
        p = pos(ph, fence_r(ph) + deep + 6.0)
        face = -pos(ph, 1.0); face = Vector((face.x, face.y, 0)).normalized()
        right = Vector((-face.y, face.x, 0))
        rot = math.atan2(right.y, right.x)
        H = 44.0
        towers.box((p.x, p.y, H / 2), (1.6, 1.6, H), rotz=rot, uv_scale=3.0)
        for k in range(1, 6):
            towers.box((p.x, p.y, H * k / 6), (3.2, 0.3, 0.3), rotz=rot)
        towers.box((p.x, p.y, H + 3.0), (16.0, 1.6, 6.0), rotz=rot, uv_scale=3.0)
        flood_face(p + face * 0.9, face, 15.0, 5.4, H + 3.0, panels)
    for ph in V(FEAT["corner_tower_phi_deg"]):
        r = boundary(ph) + bowl.d_club + 2.5
        p = pos(ph, r)
        rot = math.radians(-ph)
        towers.box((p.x, p.y, 20.0), (2.0, 2.0, 40.0), rotz=rot, uv_scale=3.0)
        towers.box((p.x, p.y, 41.0), (12.0, 1.6, 5.0), rotz=rot, uv_scale=3.0)
        face = -pos(ph, 1.0)
        flood_face(p + Vector((face.x, face.y, 0)).normalized() * 0.9, Vector((face.x, face.y, 0)).normalized(), 11.0, 4.6, 41.0, panels)
    towers.build("Light_Towers", MAT["Tower_Concrete"])
    panels.build("Light_Tower_Floods", MAT["Light_Panel"])
    OUTFIELD_ZONES[:] = zones_out
    return {"outfield_groups": groups, "lawn_back": deep, "scoreboard": sb}


OUTFIELD_ZONES = []


def outfield_seat_positions(of):
    out = []
    for pts, rows, color in of["outfield_groups"]:
        normals = miter_normals(pts)
        for (deck, d, hh, dep) in rows:
            off = [pts[i] + normals[i] * (d + dep * 0.55) for i in range(len(pts))]
            for p, tg, s in resample(off, BOWL["seat_pitch_m"]):
                if (s % V(BOWL["aisle_every_m"])) < BOWL["aisle_width_m"]:
                    continue
                face = -Vector((p.x, p.y, 0)).normalized()
                out.append((p.x, p.y, hh, math.atan2(-face.x, face.y), "O", color))
    return out


# ─────────────────────────────── 외부: 문학종합경기장 주변 ───────────────────────────────
def build_exterior(lod, bowl, oval=None):
    rng = random.Random(31)
    g = MeshBuf()
    s = 300
    g.add([Vector((-s, -s + 60, -0.05)), Vector((s, -s + 60, -0.05)), Vector((s, s + 60, -0.05)), Vector((-s, s + 60, -0.05))],
          [(0, 1, 2, 3)], [(0, 0), (s / 4, 0), (s / 4, s / 4), (0, s / 4)])
    g.build("Ground_Plaza", MAT["Ground_Out"], coll="Exterior")
    road, lanes = MeshBuf(), MeshBuf()
    R0, R1 = 225.0, 242.0
    N = 96
    for i in range(N):
        a0, a1 = 2 * math.pi * i / N, 2 * math.pi * (i + 1) / N
        c0 = Vector((0, 50, 0))
        p = [c0 + Vector((math.sin(a) * r, math.cos(a) * r, -0.02)) for (a, r) in ((a0, R0), (a1, R0), (a1, R1), (a0, R1))]
        road.add(p, [(0, 1, 2, 3)], [(0, 0), (4, 0), (4, 4), (0, 4)])
        if i % 2 == 0:
            m0 = c0 + Vector((math.sin(a0) * (R0 + R1) / 2, math.cos(a0) * (R0 + R1) / 2, 0.0))
            lanes.box((m0.x, m0.y, 0.0), (0.2, 4.0, 0.02), rotz=-a0)
    road.build("Roads", MAT["Asphalt"], coll="Exterior")
    lanes.build("Road_Lines", MAT["Road_Line"], coll="Exterior")
    # 유리 출입구 · 외부 계단 · 관중 이동 통로
    gates, dark = MeshBuf(), MeshBuf()
    outer = bowl.upper[1] + 0.65
    for ph in (-150, -110, 180, 110, 150):
        p = pos(ph, boundary(ph) + outer)
        gates.box((p.x, p.y, 2.8), (10.0, 0.3, 5.6), rotz=math.radians(-ph))
    for ph in (-72, 72):
        p = pos(ph, boundary(ph) + bowl.d_club + 0.6)
        dark.box((p.x, p.y, 2.4), (6.0, 0.4, 4.8), rotz=math.radians(-ph))
    gates.build("Gate_Glass", MAT["Gate_Glass"], coll="Exterior")
    dark.build("Gate_Openings", MAT["Interior"], coll="Exterior")
    stairs = MeshBuf()
    for ph in (-135, -92, 92, 135):
        base = pos(ph, boundary(ph) + outer + 6.0)
        out = pos(ph, 1.0)
        tg = Vector((out.y, -out.x, 0))
        rot = math.atan2(tg.y, tg.x)
        for k in range(11):
            z = 1.0 + k * 1.6
            q = base + tg * (3.0 if k % 2 == 0 else -3.0)
            stairs.box((q.x, q.y, z), (7.0, 3.0, 0.35), rotz=rot)
        stairs.box((base.x, base.y, 9.0), (1.2, 1.2, 18.0), rotz=rot)
        for sgn in (-1, 1):
            q = base + tg * (sgn * 6.6)
            stairs.box((q.x, q.y, 9.0), (0.6, 3.2, 18.0), rotz=rot)
    stairs.build("Exterior_Stairs", MAT["Concrete"], coll="Exterior")
    # 문학종합경기장 주경기장 (흰 텐트형 막 지붕 봉우리) — 1루·우익 쪽 바깥
    c = pos(68, 330)
    ring_o = [Vector((c.x + math.sin(2 * math.pi * i / 64) * 120, c.y + math.cos(2 * math.pi * i / 64) * 95, 0)) for i in range(65)]
    sweep("Munhak_Stadium_Wall", ring_o, [(0.0, 0.0), (0.0, 26.0), (4.0, 26.0), (4.0, 0.0)], MAT["Facade_Panel"], coll="Exterior",
          u_tile=10.0, v_tile=10.0)
    tents = MeshBuf()
    for i in range(0, 64, 4):
        a = ring_o[i]
        nn = Vector((a.x - c.x, a.y - c.y, 0)).normalized()
        base = a - nn * 14.0
        apex = base + Vector((0, 0, 44.0))
        tg = Vector((-nn.y, nn.x, 0))
        quad = [base + tg * 14 + Vector((0, 0, 28)), base - nn * 12 + Vector((0, 0, 30)), base - tg * 14 + Vector((0, 0, 28)),
                base + nn * 10 + Vector((0, 0, 28))]
        for k in range(4):
            tents.add([quad[k], quad[(k + 1) % 4], apex], [(0, 1, 2)])
    tents.build("Munhak_Stadium_Tents", MAT["Roof_White"], coll="Exterior")
    # 가로수·녹지 · 문학산 숲 (저폴리)
    trees, trunks = MeshBuf(), MeshBuf()
    nt = 240 if lod == 0 else (120 if lod == 1 else 50)
    for k in range(nt):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(195, 220) if k % 3 else rng.uniform(250, 290)
        p = Vector((math.sin(a) * r, 50 + math.cos(a) * r, 0))
        if (p - c).length < 140:
            continue
        hgt = rng.uniform(7, 12)
        rad = hgt * rng.uniform(0.3, 0.4)
        seg = 6
        vs = [p + Vector((0, 0, hgt))]
        for j in range(seg):
            aa = 2 * math.pi * j / seg
            vs.append(p + Vector((math.cos(aa) * rad, math.sin(aa) * rad, hgt * 0.3)))
        trees.add(vs, [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)] + [tuple(1 + j for j in range(seg - 1, -1, -1))])
        trunks.box((p.x, p.y, hgt * 0.15), (0.4, 0.4, hgt * 0.3))
    trees.build("Street_Trees", MAT["Tree_Leaf"], coll="Exterior")
    trunks.build("Street_Trunks", MAT["Tree_Trunk"], coll="Exterior")
    # 문학산 (3루·좌익 뒤 녹지 언덕, 저폴리)
    hill = MeshBuf()
    hc = pos(-70, 520)
    segs = 24
    rings = [(0.0, 70.0), (110.0, 40.0), (220.0, 0.0)]
    for ri_ in range(len(rings) - 1):
        (r0, z0_), (r1, z1_) = rings[ri_], rings[ri_ + 1]
        for j in range(segs):
            a0, a1 = 2 * math.pi * j / segs, 2 * math.pi * (j + 1) / segs
            pts4 = [Vector((hc.x + math.cos(a) * r, hc.y + math.sin(a) * r * 0.7, z)) for (a, r, z) in
                    ((a0, r0, z0_), (a1, r0, z0_), (a1, r1, z1_), (a0, r1, z1_))]
            if r0 == 0.0:
                hill.add([pts4[0], pts4[3], pts4[2]], [(0, 1, 2)])
            else:
                hill.add(pts4, [(0, 3, 2, 1)])
    hill.build("Munhaksan_Hill", MAT["Forest"], coll="Exterior")
    # 인천 고층 아파트 단지 · 저층 건물
    apt, off_ = MeshBuf(), MeshBuf()
    nb = 100 if lod == 0 else (60 if lod == 1 else 26)
    for k in range(nb):
        a = math.radians(rng.uniform(-170, 170))
        if abs(math.degrees(a) - 68) < 26:
            continue
        r = rng.uniform(320, 560)
        p = Vector((math.sin(a) * r, 50 + math.cos(a) * r, 0))
        if (p - hc).length < 230:
            continue
        front = abs(math.degrees(a)) < 58
        if front:
            w, d, h = rng.uniform(30, 55), rng.uniform(13, 17), rng.uniform(14, 26)
            apt.box((p.x, p.y, h / 2), (w, d, h), rotz=a + math.pi / 2 + rng.uniform(-0.3, 0.3), uv_scale=20.0)
        elif rng.random() < 0.75:
            w, d, h = rng.uniform(30, 55), rng.uniform(13, 17), rng.uniform(50, 105)
            apt.box((p.x, p.y, h / 2), (w, d, h), rotz=a + math.pi / 2 + rng.uniform(-0.3, 0.3), uv_scale=20.0)
        else:
            w = rng.uniform(26, 44); h = rng.uniform(12, 30)
            off_.box((p.x, p.y, h / 2), (w, w * rng.uniform(0.6, 1.0), h), rotz=rng.uniform(0, math.pi), uv_scale=30.0)
    apt.build("City_Apartments", MAT["Apartment"], coll="Exterior")
    off_.build("City_Lowrise", MAT["Office_Glass"], coll="Exterior")
    # 구장 엠블럼 (홈 뒤 외벽 상단, 바깥 방향)
    eb = pos(180, boundary(180) + bowl.upper[1] + 0.8)
    logo_quad("Exterior_Stadium_Emblem", (eb.x, eb.y, bowl.upper[2] + 1.0), Vector((0, -1, 0)), 16.0, 8.0, MAT["Stadium_Logo"])
    far = MeshBuf()
    far.add([Vector((math.cos(2 * math.pi * i / 48) * 1600, 50 + math.sin(2 * math.pi * i / 48) * 1600, -0.3)) for i in range(48)],
            [tuple(range(48))])
    far.build("Ground_Far", MAT["Ground_Far"], coll="Exterior")
    if MAT.get("City_Backdrop"):
        bpth = path_points(frange(-32.0, 32.0, 1.0), lambda p: 1500.0)
        L = cumlen(bpth)[-1]
        H = L / MAT["City_Backdrop"].get("aspect", 4.0)
        sweep("City_Backdrop", bpth, [(0.0, -20.0), (0.0, H - 20.0)], MAT["City_Backdrop"], coll="Exterior", u_tile=L, v_tile=H)
        for i, (a0, a1) in enumerate(((-150.0, -31.5), (31.5, 150.0))):
            sp = path_points(frange(a0, a1, 1.5), lambda p: 1480.0)
            sweep(f"City_Side_{i}", sp, [(0.0, -10.0), (0.0, 170.0)], MAT["City_Side"], coll="Exterior", u_tile=170.0 * 5.7, v_tile=170.0)


# ─────────────────────────────── 카메라 ───────────────────────────────
SBY = CF + V(FEAT["scoreboard"]["gap_behind_fence_m"])
CAMERAS = {
    "01_top_aerial": {"loc": (0, 50, 360), "target": (0, 50, 0), "ortho": 330, "lens": None},
    "02_full_view_pregame": {"loc": (-170, 230, 120), "target": (0, 30, 0), "lens": 26},
    "03_pitcher_broadcast": {"loc": (2.2, CF + 6.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "04_behind_home": {"loc": (0, -30.0, 24.0), "target": (0, 60, 0), "lens": 22},
    "05_outfield_bigboard": {"loc": (8, 25, 10), "target": (0, SBY, 18), "lens": 24},
    "06_night_game": {"loc": (150, -150, 110), "target": (0, 50, 0), "lens": 26},
    "07_cloudy_day": {"loc": (120, 40, 70), "target": (0, 60, 5), "lens": 24},
    "08_green_zone_bbq": {"loc": (-30, 40, 14), "target": (10, CF + 8, 5), "lens": 22},
}
BROADCAST_CAMERAS = {
    "pitcher_broadcast_cf": {"loc": (2.2, CF + 6.0, 16.0), "target": (0, 0, 1.0), "lens": 300},
    "behind_home": {"loc": (0, -24.0, 6.0), "target": (0, 30, 1.0), "lens": 40},
    "first_base_side": {"loc": (36, 6, 9), "target": (-6, 22, 1), "lens": 45},
    "third_base_side": {"loc": (-36, 6, 9), "target": (6, 22, 1), "lens": 45},
    "infield_wide": {"loc": (0, -38, 30), "target": (0, 25, 0), "lens": 30},
    "outfield_tracking": {"loc": (0, -18, 22), "target": (0, 88, 4), "lens": 35},
    "homerun_tracking": {"loc": (0, -26, 34), "target": (0, CF - 5, 10), "lens": 28},
    "player_closeup": {"loc": (4, -6, 1.7), "target": (0.9, 0, 1.4), "lens": 85},
    "bigboard_view": {"loc": (0, 20, 8), "target": (0, SBY, 18), "lens": 28},
    "aerial": {"loc": (0, 50, 270), "target": (0, 50, 0), "lens": 24},
    "pregame_overview": {"loc": (-170, 230, 120), "target": (0, 30, 0), "lens": 26},
    "replay_low_1b": {"loc": (26, 30, 1.2), "target": (19.4, 19.4, 0.5), "lens": 70},
}


def write_assets_json(out_dir):
    data = {
        "_note": "SSG 랜더스필드 에셋 목록. 사용자 제공 이미지는 user_images.json 에 원본 파일명 기록. 광고는 모두 official_sponsor=false (실제 2027 계약 확인 안 됨, 게임용 배치).",
        "stadium_id": CFG["id"],
        "textures_dir": "blender/ssg_landers_field/textures",
        "user_images": USER_IMAGES.get("files", {}),
        "ad_atlas": USER_IMAGES.get("ad_atlas"),
        "ads": USER_IMAGES.get("ads"),
        "seat_colors_rgb": USER_IMAGES.get("seat_colors_rgb"),
        "outfield_zones": OUTFIELD_ZONES,
        "generated_textures": ["surfaces/ssg_city_background.png (인천 문학동 배경 · 절차 생성)", "surfaces/ssg_forest_background.png (문학산 녹지 · 절차 생성)",
                               "ssg_crowd_01~03.png (게임 관중 3D 모델 렌더)", "ssg_led_main.png (빅보드 기본 화면 — 게임이 실행 중 점수판으로 교체)"],
        "not_integrated": {"SSG_Crowd_Realistic_D.glb": "187MB — 웹 게임에 넣기에 너무 큼 (게임은 기존 3D 관중을 홈팀 색으로 표시)"},
    }
    with open(os.path.join(out_dir, "ssg_stadium_assets.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


main()
write_assets_json(os.path.abspath(ARGS["out"]))
