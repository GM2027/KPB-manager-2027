/**
 * 3D 중계 — 대전 새 야구장 (표시 전용)
 *
 * 공개된 제원(좌 99 · 좌중 115 · 중 122 · 우중 112 · 우 95m, 우측 8m 유리벽 32m, 나머지 담장 2.4m, 복층 불펜,
 * 3루 4층 인피니티 풀 15×5m)과 공개 사진의 구성을 따라 코드로 지은 모델. 관중석 단 높이·폭 등 공개되지 않은 치수는 사진 비례로 정한 값이다.
 * 좌표: 홈 = 원점, 중견수 = -Z, 1루 = +X, 1 단위 = 1m. 광고·구단 표시는 가상 리그 것만 쓴다.
 */
import * as THREE from 'three';
import { fenceDistanceAt, polarToField, type FieldDimensions } from '../fieldGeometry';
import { buildFenceLetters } from './fenceLettering';
import { buildBackstopBoards } from './backstopBoards';
import { applySurface, nightLamp, type SurfaceKind } from './shellPbr';

type V2 = [number, number];

// ─────────────── 평면 경로 (모서리를 둥글린 꺾은선) ───────────────
export interface PathPoint {
  x: number;
  z: number;
  /** 바깥쪽 법선 */
  nx: number;
  nz: number;
  s: number;
}
export class PlanPath {
  readonly pts: PathPoint[] = [];
  readonly length: number;
  /** 진행 방향의 왼쪽(dz, -dx)이 경기장 바깥이 되도록 꼭짓점을 넣을 것 */
  constructor(v: V2[], radii: number[], step = 1) {
    const raw: Omit<PathPoint, 's'>[] = [];
    const seg = (a: V2, b: V2) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const d: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const n = Math.max(1, Math.ceil(L / step));
      for (let i = 0; i <= n; i++) raw.push({ x: a[0] + (d[0] * L * i) / n, z: a[1] + (d[1] * L * i) / n, nx: d[1], nz: -d[0] });
    };
    let from = v[0];
    for (let i = 1; i < v.length - 1; i++) {
      const [p, c, q] = [v[i - 1], v[i], v[i + 1]];
      const u = norm([p[0] - c[0], p[1] - c[1]]);
      const w = norm([q[0] - c[0], q[1] - c[1]]);
      const half = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1]))) / 2;
      const R = radii[i - 1];
      const t = R / Math.tan(half);
      const a: V2 = [c[0] + u[0] * t, c[1] + u[1] * t];
      const b: V2 = [c[0] + w[0] * t, c[1] + w[1] * t];
      seg(from, a);
      const bis = norm([u[0] + w[0], u[1] + w[1]]);
      const o: V2 = [c[0] + (bis[0] * R) / Math.sin(half), c[1] + (bis[1] * R) / Math.sin(half)];
      const a0 = Math.atan2(a[1] - o[1], a[0] - o[0]);
      let da = Math.atan2(b[1] - o[1], b[0] - o[0]) - a0;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      const n = Math.max(2, Math.ceil((Math.abs(da) * R) / Math.min(step, 1.2)));
      for (let k = 1; k < n; k++) {
        const g = a0 + (da * k) / n;
        raw.push({ x: o[0] + Math.cos(g) * R, z: o[1] + Math.sin(g) * R, nx: Math.cos(g), nz: Math.sin(g) });
      }
      from = b;
    }
    seg(from, v[v.length - 1]);
    let s = 0;
    raw.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z);
      if (i && s - this.pts[this.pts.length - 1].s < 1e-6) return;
      this.pts.push({ ...p, s });
    });
    this.length = s;
  }
  at(s: number): PathPoint {
    const P = this.pts;
    const t = Math.max(0, Math.min(this.length, s));
    let lo = 0;
    let hi = P.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (P[m].s <= t) lo = m;
      else hi = m;
    }
    const [a, b] = [P[lo], P[hi]];
    const k = (t - a.s) / Math.max(1e-9, b.s - a.s);
    const n = norm([a.nx + (b.nx - a.nx) * k, a.nz + (b.nz - a.nz) * k]);
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, nx: n[0], nz: n[1], s: t };
  }
  /** s0~s1 구간의 점들 (양 끝 포함) */
  range(s0: number, s1: number, every = 0): PathPoint[] {
    const out = [this.at(s0)];
    for (const p of this.pts) if (p.s > s0 + 0.05 && p.s < s1 - 0.05 && (!every || p.s - out[out.length - 1].s >= every)) out.push(p);
    out.push(this.at(s1));
    return out;
  }
  off(s: number, d: number, y: number): THREE.Vector3 {
    const p = this.at(s);
    return new THREE.Vector3(p.x + p.nx * d, y, p.z + p.nz * d);
  }
}
function norm(v: V2): V2 {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

const xz = (deg: number, r: number): V2 => {
  const p = polarToField(deg, r);
  return [p[0], p[2]];
};
/** 외야 담장: 좌측 폴 → 우측 폴 */
export function fencePath(dims: FieldDimensions): PlanPath {
  const v = [-45, -22.5, 0, 22.5, 45].map((a, i) => xz(a, [dims.leftM, dims.leftCenterM, dims.centerM, dims.rightCenterM, dims.rightM][i]));
  return new PlanPath(v, [3, 3, 3]);
}
/** 내야 관중석 앞 벽: 우측 폴 → 1루 → 홈 뒤 → 3루 → 좌측 폴 */
export function bowlPath(dims: FieldDimensions): { path: PlanPath; back: number } {
  const F = 17 * Math.SQRT1_2;
  const r = xz(45, dims.rightM);
  const l = xz(-45, dims.leftM);
  const path = new PlanPath([r, [r[0] + F, r[1] + F], [0, 17 * Math.SQRT2], [l[0] - F, l[1] + F], l], [14, 20, 14]);
  const back = path.pts.reduce((a, p) => (p.z > a.z ? p : a)).s;
  return { path, back };
}

// ─────────────── 메시 모으기 (재질마다 하나) ───────────────
class Buf {
  pos: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  vert(x: number, y: number, z: number, u: number, v: number): number {
    this.pos.push(x, y, z);
    this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const i = this.vert(a.x, a.y, a.z, u0, v0);
    this.vert(b.x, b.y, b.z, u1, v0);
    this.vert(c.x, c.y, c.z, u1, v1);
    this.vert(d.x, d.y, d.z, u0, v1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** 두 점을 잇는 네모 막대 (w = 옆 폭, h = 위아래 두께) */
  beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
    const d = b.clone().sub(a);
    const L = d.length();
    if (L < 1e-4) return;
    d.divideScalar(L);
    const side = Math.abs(d.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(d).normalize();
    const up = d.clone().cross(side).normalize();
    const c = (p: THREE.Vector3, i: number, j: number) => p.clone().addScaledVector(side, (i * w) / 2).addScaledVector(up, (j * h) / 2);
    const k: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [k[i], k[(i + 1) % 4]];
      this.quad(c(a, ...p), c(a, ...q), c(b, ...q), c(b, ...p), 0, 0, w, L);
    }
    this.quad(c(a, -1, -1), c(a, -1, 1), c(a, 1, 1), c(a, 1, -1), 0, 0, w, h);
    this.quad(c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1), 0, 0, w, h);
  }
  /** 경로를 따라 단면 [바깥으로 d, 높이 h] 을 늘임 */
  sweep(path: PlanPath, s0: number, s1: number, prof: V2[], tile = 4, every = 0) {
    const P = path.range(s0, s1, every);
    let v0 = 0;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [a, b] = [prof[k], prof[k + 1]];
      const v1 = v0 + Math.hypot(b[0] - a[0], b[1] - a[1]);
      P.forEach((p, i) => {
        const j = this.vert(p.x + p.nx * a[0], a[1], p.z + p.nz * a[0], p.s / tile, v0 / tile);
        this.vert(p.x + p.nx * b[0], b[1], p.z + p.nz * b[0], p.s / tile, v1 / tile);
        if (i) this.idx.push(j - 2, j, j - 1, j, j + 1, j - 1);
      });
      v0 = v1;
    }
  }
  /** 단면을 막는 마구리 */
  cap(path: PlanPath, s: number, prof: V2[], floor = 0) {
    const poly = [...prof, [prof[prof.length - 1][0], floor] as V2, [prof[0][0], floor] as V2];
    const tri = THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p[0], p[1])), []);
    const base = poly.map((p) => {
      const q = path.off(s, p[0], p[1]);
      return this.vert(q.x, q.y, q.z, p[0] / 4, p[1] / 4);
    });
    for (const t of tri) this.idx.push(base[t[0]], base[t[1]], base[t[2]]);
  }
  /** 경로에 붙는 판 한 장 (경기장에서 봤을 때 왼쪽 → 오른쪽 = u0 → u1) */
  panel(path: PlanPath, s0: number, s1: number, d: number, y0: number, y1: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    path.range(s0, s1).forEach((p, i) => {
      const u = u0 + ((u1 - u0) * (p.s - s0)) / (s1 - s0);
      const j = this.vert(p.x + p.nx * d, y0, p.z + p.nz * d, u, v0);
      this.vert(p.x + p.nx * d, y1, p.z + p.nz * d, u, v1);
      if (i) this.idx.push(j - 2, j, j - 1, j, j + 1, j - 1);
    });
  }
  mesh(name: string, mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.receiveShadow = true;
    return m;
  }
}

/** 광고 모음 그림에서 한 칸의 자리 [u0, u1, v0, v1]: 0~7 정사각 · 8~11 가로로 긴 칸 */
type UvBox = [number, number, number, number];
const boardUv = (i: number): UvBox => {
  const e = 0.004;
  return i < 8 ? [i / 8 + e, (i + 1) / 8 - e, 0.5 + e, 1 - e] : [(i - 8) / 4 + e, (i - 7) / 4 - e, e, 0.5 - e];
};

// ─────────────── 치수 ───────────────
export const DAEJEON = {
  fenceH: 2.4,
  glassH: 8,
  /** 우측 폴에서 유리벽 시작까지 · 유리벽 길이 */
  glassFrom: 4,
  glassLen: 32,
  pool: { length: 15, width: 5, depth: 1.5, y: 18.2 },
  lower: { rows: 22, depth: 0.85, rise: 0.36, h0: 1.35 },
  club: { rows: 5, depth: 0.9, rise: 0.46 },
  upper: { rows: 10, depth: 0.88, rise: 0.52 },
  outfield: { rows: 10, depth: 0.85, rise: 0.42 },
} as const;

interface SeatSpot {
  p: THREE.Vector3;
  yaw: number;
  tone: 0 | 1 | 2;
}

export interface DaejeonOptions {
  dims: FieldDimensions;
  /** 0 높음 · 1 보통 · 2 낮음 */
  lod: number;
  seat: THREE.BufferGeometry;
  /** 광고 사진 (4:1) */
  ads: THREE.Texture[];
  clubName: string;
  clubLogo: THREE.Texture | null;
}

/** 모델 만들기. 이름 규칙은 다른 실제 크기 구장과 같음 (LED_Main · Tier_* · 좌석 = 인스턴스) */
export function buildDaejeonPark(o: DaejeonOptions): THREE.Group {
  const { dims, lod } = o;
  const root = new THREE.Group();
  root.name = 'daejeon_park';
  root.userData.ledUvBottomUp = true;
  const bufs = new Map<string, Buf>();
  const B = (name: string): Buf => {
    let b = bufs.get(name);
    if (!b) bufs.set(name, (b = new Buf()));
    return b;
  };
  const seats: SeatSpot[] = [];
  const every = lod === 2 ? 3 : lod === 1 ? 1.5 : 0;

  const fence = fencePath(dims);
  const { path: bowl, back } = bowlPath(dims);
  const FL = fence.length;
  const glass1 = FL - DAEJEON.glassFrom;
  const glass0 = glass1 - DAEJEON.glassLen;

  /** 통로 14m 간격: 홈 바로 뒤에는 통로가 오지 않게 */
  const aisle0 = 707 - (back % 14);
  const WALL_TOP = DAEJEON.lower.h0 + 0.4;
  const row = (path: PlanPath, s0: number, s1: number, d: number, h: number, tone: SeatSpot['tone'], skip?: (s: number) => boolean) => {
    if (lod === 2) return;
    // 바깥 줄일수록 모퉁이에서 길어지므로 실제 간격 0.56m 로 나눔
    const P = path.range(s0, s1);
    let acc = 0;
    let next = 0.5;
    for (let i = 1; i < P.length; i++) {
      const [a, b] = [P[i - 1], P[i]];
      const ax = a.x + a.nx * d;
      const az = a.z + a.nz * d;
      const bx = b.x + b.nx * d;
      const bz = b.z + b.nz * d;
      const L = Math.hypot(bx - ax, bz - az);
      while (next <= acc + L) {
        const k = (next - acc) / L;
        next += 0.56;
        const s = a.s + (b.s - a.s) * k;
        // 통로: 14m 마다 1.2m (앞벽 기준 거리라 위아래 줄이 맞음)
        if ((s + aisle0) % 14 < 1.2 || skip?.(s)) continue;
        const nx = a.nx + (b.nx - a.nx) * k;
        const nz = a.nz + (b.nz - a.nz) * k;
        seats.push({ p: new THREE.Vector3(ax + (bx - ax) * k, h + 0.45, az + (bz - az) * k), yaw: Math.atan2(-nx, -nz), tone });
      }
      acc += L;
    }
  };
  /** 좌석 단 단면: 시작점에서 줄마다 올라감 */
  const tier = (d0: number, h0: number, t: { rows: number; depth: number; rise: number }): { prof: V2[]; rows: V2[]; d: number; h: number } => {
    const prof: V2[] = [[d0, h0]];
    const rows: V2[] = [];
    let d = d0;
    let h = h0;
    for (let k = 0; k < t.rows; k++) {
      h += t.rise;
      prof.push([d, h]);
      rows.push([d + t.depth * 0.6, h]);
      d += t.depth;
      prof.push([d, h]);
    }
    return { prof, rows, d, h };
  };
  /** 통로 계단: 단마다 반 칸 디딤 */
  const stairs = (path: PlanPath, s0: number, s1: number, rows: V2[], t: { depth: number; rise: number }) => {
    if (lod) return;
    for (let s = Math.ceil((s0 + aisle0) / 14) * 14 - aisle0 + 0.6; s < s1; s += 14) {
      if (s < s0 + 0.7) continue;
      for (const [d, h] of rows) {
        const a = path.off(s, d - t.depth * 0.6 - t.depth * 0.42, h - t.rise * 0.75);
        B('stair').beam(a, path.off(s, d - t.depth * 0.6, h - t.rise * 0.75), 1.1, t.rise * 0.5);
      }
    }
  };

  // ─── 바닥 (관중석 밑 · 바깥 테두리) ───
  B('concrete_floor').sweep(bowl, 0, bowl.length, [[-2.5, -0.05], [44, -0.05]], 4, 3);
  B('concrete_floor').sweep(fence, 0, FL, [[-0.2, -0.05], [30, -0.05]], 4, 3);

  // ─── 1층 관중석 ───
  const L = tier(0.7, DAEJEON.lower.h0, DAEJEON.lower);
  B('padding_navy').sweep(bowl, 0, bowl.length, [[0, 0], [0, WALL_TOP], [0.25, WALL_TOP], [0.25, DAEJEON.lower.h0], [0.7, DAEJEON.lower.h0]], 4, every);
  B('Tier_Lower').sweep(bowl, 0, bowl.length, L.prof, 4, every);
  const dug = (s: number) => Math.abs(Math.abs(s - back) - 33.7) < 9;
  L.rows.forEach(([d, h], i) => row(bowl, 0.6, bowl.length - 0.6, d, h, 0, i < 2 ? dug : undefined));
  stairs(bowl, 0, bowl.length, L.rows, DAEJEON.lower);
  const concD = L.d + 9;
  B('concrete_white').sweep(bowl, 0, bowl.length, [[L.d, L.h], [concD, L.h]], 4, every);
  for (const s of [0, bowl.length]) B('concrete_white').cap(bowl, s, [[0, 0], [0, DAEJEON.lower.h0], ...L.prof, [concD, L.h]]);
  // 앞 벽 위 난간 · 1층 뒤 난간
  B('metal_dark').sweep(bowl, 0, bowl.length, [[-0.03, WALL_TOP - 0.02], [-0.03, WALL_TOP + 0.08], [0.28, WALL_TOP + 0.08]], 4, every);
  B('glass').sweep(bowl, 0, bowl.length, [[L.d + 0.15, L.h], [L.d + 0.15, L.h + 1]], 4, every);

  // ─── 위층 건물 (내야) : 1루 쪽 끝 ~ 3루 쪽 끝 ───
  const u0 = back - 94;
  const u1 = back + 72;
  const pool0 = u1;
  const pool1 = u1 + 24;
  const clubD = L.d + 1.6;
  const clubH = L.h + 4.6;
  const C = tier(clubD + 0.4, clubH + 1.1, DAEJEON.club);
  const boxD = C.d + 1;
  const upH = C.h + 4.3;
  const U = tier(clubD + 4.4, upH + 1.1, DAEJEON.upper);
  const backD = U.d + 3.2;
  // 아래층 통로 뒤: 매점 띠와 바깥벽
  for (const [a, b] of [[0, u0], [pool1, bowl.length]] as V2[]) {
    if (b - a < 1) continue;
    B('facade_panel').sweep(bowl, a, b, [[concD, L.h], [concD, L.h + 1.2], [concD + 0.4, L.h + 1.2], [concD + 0.4, 0]], 6, every);
  }
  B('shop').sweep(bowl, u0, pool1, [[concD - 0.2, L.h], [concD - 0.2, clubH - 0.6]], 9, every);
  // 2층 바닥판 (흰 콘크리트 띠) + 전광 띠
  B('concrete_white').sweep(bowl, u0, u1, [[concD + 4, clubH - 0.6], [clubD, clubH - 0.6], [clubD, clubH + 1.1], [clubD + 0.4, clubH + 1.1]], 4, every);
  B('ribbon').sweep(bowl, back - 78, back - 22, [[clubD - 0.08, clubH - 0.35], [clubD - 0.08, clubH + 0.85]], 1, every);
  B('ribbon').sweep(bowl, back + 22, back + 66, [[clubD - 0.08, clubH - 0.35], [clubD - 0.08, clubH + 0.85]], 1, every);
  B('glass').sweep(bowl, u0, u1, [[clubD + 0.1, clubH + 1.1], [clubD + 0.1, clubH + 2]], 4, every);
  B('Tier_Club').sweep(bowl, u0, u1, [...C.prof, [boxD, C.h]], 4, every);
  C.rows.forEach(([d, h]) => row(bowl, u0 + 0.6, u1 - 0.6, d, h, 1));
  stairs(bowl, u0, u1, C.rows, DAEJEON.club);
  // 3층 스카이박스: 유리 + 안쪽 불빛
  B('interior').sweep(bowl, u0, u1, [[boxD + 3.5, C.h], [boxD + 3.5, upH - 0.5]], 6, every);
  B('glass').sweep(bowl, u0, u1, [[boxD, C.h + 0.1], [boxD, upH - 0.5]], 4, every);
  // 4층 바닥판과 관중석
  B('concrete_white').sweep(bowl, u0, u1, [[boxD + 3.6, upH - 0.5], [clubD + 3.6, upH - 0.5], [clubD + 3.6, upH + 1.1], [clubD + 4.4, upH + 1.1]], 4, every);
  B('glass').sweep(bowl, u0, u1, [[clubD + 3.8, upH + 1.1], [clubD + 3.8, upH + 2]], 4, every);
  B('Tier_Upper').sweep(bowl, u0, u1, U.prof, 4, every);
  U.rows.forEach(([d, h]) => row(bowl, u0 + 0.6, u1 - 0.6, d, h, 2));
  stairs(bowl, u0, u1, U.rows, DAEJEON.upper);
  B('concrete_white').sweep(bowl, u0, u1, [[U.d, U.h], [backD, U.h]], 4, every);
  const skin = (s0: number, s1: number, top: number) => {
    const e = backD + 0.4;
    B('facade_panel').sweep(bowl, s0, s1, [[backD, top], [e + 1.5, top], [e + 0.2, clubH + 1.4], [e - 2.2, clubH + 1.4]], 6, every);
    B('interior').sweep(bowl, s0, s1, [[e - 2.2, clubH + 1.4], [e - 2.2, L.h]], 6, every);
    B('concrete_white').sweep(bowl, s0, s1, [[e - 2.2, L.h], [e + 0.5, L.h], [e + 0.5, L.h - 0.6]], 4, every);
    B('glass').sweep(bowl, s0, s1, [[e + 0.4, L.h], [e + 0.4, L.h + 1.1]], 4, every);
    B('facade_panel').sweep(bowl, s0, s1, [[e + 0.5, L.h - 0.6], [e, 4.6], [e - 1.8, 4.6]], 6, every);
    B('interior').sweep(bowl, s0, s1, [[e - 1.8, 4.6], [e - 1.8, 0]], 6, every);
    const k = Math.round((s1 - s0) / 8);
    for (let i = 0; i <= k; i++) {
      const s = s0 + 0.5 + ((s1 - s0 - 1) * i) / k;
      B('concrete_white').beam(bowl.off(s, e - 0.4, 0), bowl.off(s, e - 0.4, 4.6), 0.8);
      B('concrete_white').beam(bowl.off(s, e - 0.5, L.h), bowl.off(s, e - 0.5, clubH + 1.4), 0.6);
      // 세로로 접힌 판의 모서리
      if (lod < 2) B('metal_dark').beam(bowl.off(s, e + 0.25, clubH + 1.4), bowl.off(s, e + 1.55, top), 0.22, 0.5);
    }
  };
  skin(u0, u1, U.h + 1.1);
  B('glass').sweep(bowl, u0, u1, [[backD, U.h], [backD, U.h + 1.6]], 4, every);
  for (const s of [u0, u1]) {
    B('concrete_white').cap(bowl, s, [[boxD + 3.4, C.h], [boxD + 3.4, U.h], [backD + 0.4, U.h]], L.h);
    B('concrete_white').cap(bowl, s, U.prof, upH - 0.5);
    B('concrete_white').cap(bowl, s, C.prof, clubH - 0.6);
  }
  // 1층 통로의 흰 기둥
  const n = Math.round((pool1 - u0) / 9);
  for (let i = 0; i <= n; i++) {
    const s = u0 + 0.6 + ((pool1 - u0 - 1.2) * i) / n;
    B('concrete_white').beam(bowl.off(s, clubD + 0.9, L.h), bowl.off(s, clubD + 0.9, clubH - 0.5), 0.8);
    if (s < u1) {
      B('concrete_white').beam(bowl.off(s, boxD + 0.5, C.h), bowl.off(s, boxD + 0.5, upH - 0.4), 0.45);
      if (lod < 2) B('metal_dark').beam(bowl.off(s, clubD - 0.02, clubH + 1.1), bowl.off(s, clubD - 0.02, clubH + 2), 0.06);
    }
  }

  // ─── 지붕: Y자 기둥 + 철골 + 태양광 판 ───
  const rf = clubD + 1.5;
  const rb = backD + 2.5;
  const roofY = (d: number) => U.h + 9.4 + ((d - rf) / (rb - rf)) * 2.2;
  B('metalpanel_roof').sweep(bowl, u0 - 2, u1 + 2, [[rb, roofY(rb)], [rf, roofY(rf)]], 4, every);
  B('metal_dark').sweep(bowl, u0 - 2, u1 + 2, [[rf, roofY(rf) + 0.05], [rf - 0.1, roofY(rf) - 1], [rf + 0.6, roofY(rf) - 1.05]], 4, every);
  B('roof_under').sweep(bowl, u0 - 2, u1 + 2, [[rf + 0.2, roofY(rf) - 0.25], [rb, roofY(rb) - 0.25], [rb, roofY(rb) + 0.05]], 4, every);
  B('solar').sweep(bowl, u0, u1, [[rb - 1.2, roofY(rb - 1.2) + 0.2], [rf + 3, roofY(rf + 3) + 0.2]], 4, every);
  const ribs = Math.round((u1 - u0 + 4) / (lod === 2 ? 12 : 6));
  for (let i = 0; i <= ribs; i++) {
    const s = u0 - 2 + ((u1 - u0 + 4) * i) / ribs;
    const low = (d: number) => bowl.off(s, d, roofY(d) - 0.35 - 1.7 * Math.min(1, (d - rf) / 9));
    const top = (d: number) => bowl.off(s, d, roofY(d) - 0.3);
    B('metal_dark').beam(low(rf + 0.3), low(rf + 9), 0.22);
    B('metal_dark').beam(low(rf + 9), low(rb - 0.4), 0.22);
    if (lod < 2) for (let d = rf + 2; d < rb - 1; d += 3.2) {
      B('metal_dark').beam(low(d), top(d + 1.6), 0.12);
      B('metal_dark').beam(top(d + 1.6), low(Math.min(rb - 0.4, d + 3.2)), 0.12);
    }
    if (i % (lod === 2 ? 1 : 2) === 0) {
      const foot = Math.max(u0 + 0.6, Math.min(u1 - 0.6, s));
      const base = bowl.off(foot, backD - 0.8, 0);
      const knee = bowl.off(foot, backD - 0.8, U.h + 4.6);
      base.y = U.h;
      B('concrete_white').beam(base, bowl.off(foot, backD - 0.8, U.h + 3), 0.9);
      B('metal_dark').beam(bowl.off(foot, backD - 0.8, U.h + 3), knee, 0.6);
      B('metal_dark').beam(knee, low(backD - 8), 0.4);
      B('metal_dark').beam(knee, low(backD + 1.6), 0.4);
      B('metal_dark').beam(knee, low(backD - 3.4), 0.32);
    }
  }
  /** 등 한 줄: 두 점 사이 (face = 비추는 수평 방향) */
  const lampRack = (a: THREE.Vector3, b: THREE.Vector3, face: THREE.Vector3, rows: number) => {
    const right = b.clone().sub(a);
    const len = right.length();
    right.divideScalar(len);
    const dn = face.clone().addScaledVector(new THREE.Vector3(0, -1, 0), 0.55).normalize();
    const upv = dn.clone().cross(right).normalize();
    if (upv.y < 0) upv.negate();
    const cnt = Math.max(3, Math.round(len / (lod === 2 ? 3 : 1.5)));
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < cnt; i++) {
        const c = a.clone().addScaledVector(right, ((i + 0.5) * len) / cnt).add(new THREE.Vector3(0, 0.75 + r * 1.35, 0)).addScaledVector(dn, 0.35);
        const [w, h] = [(len / cnt) * 0.4, 0.48];
        const q = (x: number, y: number, z = 0) => c.clone().addScaledVector(right, x * w).addScaledVector(upv, y * h).addScaledVector(dn, z);
        B('lamp').quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1));
        B('metal_dark').quad(q(-1.15, -1.15, -0.06), q(1.15, -1.15, -0.06), q(1.15, 1.15, -0.06), q(-1.15, 1.15, -0.06));
      }
    for (let r = 0; r <= rows; r++) B('metal_dark').beam(a.clone().setY(a.y + r * 1.35), b.clone().setY(b.y + r * 1.35), 0.16);
    const posts = Math.max(2, Math.round(len / 3));
    for (let i = 0; i <= posts; i++) {
      const p = a.clone().addScaledVector(right, (len * i) / posts);
      B('metal_dark').beam(p, p.clone().setY(p.y + rows * 1.35), 0.12);
    }
  };
  // 지붕 끝 조명 (네 곳)
  for (const c of [back - 74, back - 40, back + 34, back + 60]) {
    const a = bowl.off(c - 9, rf + 0.8, roofY(rf + 0.8) + 0.4);
    const b = bowl.off(c + 9, rf + 0.8, roofY(rf + 0.8) + 0.4);
    const p = bowl.at(c);
    lampRack(a, b, new THREE.Vector3(-p.nx, 0, -p.nz), 2);
  }

  // ─── 3루 4층 인피니티 풀 ───
  {
    const P = DAEJEON.pool;
    const y = P.y;
    const f = clubD;
    const deck = backD;
    // 받치는 건물: 층마다 뒤로 물러난 흰 테라스
    B('concrete_white').sweep(bowl, pool0, pool1, [[concD + 4, clubH - 0.6], [f, clubH - 0.6], [f, clubH + 0.5], [f + 3, clubH + 0.5]], 4, every);
    B('interior').sweep(bowl, pool0, pool1, [[f + 3.4, clubH + 0.5], [f + 3.4, y - 2.4]], 6, every);
    B('glass').sweep(bowl, pool0, pool1, [[f + 3, clubH + 0.5], [f + 3, y - 2.4]], 4, every);
    B('glass').sweep(bowl, pool0, pool1, [[f + 0.2, clubH + 0.5], [f + 0.2, clubH + 1.5]], 4, every);
    B('concrete_white').sweep(bowl, pool0, pool1, [[f + 3.4, y - 2.4], [f + 1, y - 2.4], [f + 1, y - 1.5]], 4, every);
    skin(pool0, pool1, y + 1.1);
    B('concrete_white').cap(bowl, pool1, [[f + 1, y - 0.1], [deck, y - 0.1]], y - 2.4);
    B('facade_panel').cap(bowl, pool1, [[f + 3.4, y - 2.4], [deck, y - 2.4]]);
    // 풀: 가로 15m · 폭 5m, 경기장 쪽 벽은 유리이고 물이 난간 높이까지 참
    const mid = (pool0 + pool1) / 2;
    const a = mid - P.length / 2;
    const b = mid + P.length / 2;
    const pf = f + 1.3;
    const pb = pf + P.width;
    B('pool_tile').sweep(bowl, a, b, [[pf, y - P.depth], [pb, y - P.depth], [pb, y + 0.35]], 2);
    B('pool_glass').sweep(bowl, a, b, [[pf, y - 0.95], [pf, y + 0.02]], 4);
    B('pool_tile').sweep(bowl, a, b, [[pf - 0.12, y - P.depth], [pf - 0.12, y - 0.95], [pf + 0.3, y - 0.95]], 2);
    B('pool_water').sweep(bowl, a, b, [[pf + 0.02, y - 0.02], [pb, y - 0.02]], 5);
    // 물이 넘쳐 떨어지는 홈통
    B('granite').sweep(bowl, a, b, [[pf - 0.7, y - 1.2], [pf - 0.7, y - 1.5], [pf, y - 1.5]], 3);
    B('glass').sweep(bowl, a, b, [[pf - 0.8, y - 1.5], [pf - 0.8, y + 0.7]], 4);
    for (const [s, dir] of [[a, -1], [b, 1]] as V2[]) {
      const q = [bowl.off(s, pf, y - P.depth), bowl.off(s, pb, y - P.depth), bowl.off(s, pb, y + 0.35), bowl.off(s, pf, y + 0.35)];
      B('pool_tile').quad(q[0], q[1], q[2], q[3], 0, 0, 2.5, 0.9);
      B('granite').beam(bowl.off(s + dir * 0.35, pf - 0.7, y + 0.2), bowl.off(s + dir * 0.35, pb + 0.7, y + 0.2), 0.7, 0.3);
    }
    B('granite').beam(bowl.off(a, pb + 0.35, y + 0.2), bowl.off(b, pb + 0.35, y + 0.2), 0.7, 0.3);
    // 데크
    B('deck').sweep(bowl, pool0, pool1, [[pb + 0.7, y - 0.1], [deck, y - 0.1]], 3);
    for (const [s0, s1] of [[pool0, a - 0.7], [b + 0.7, pool1]] as V2[]) {
      B('deck').sweep(bowl, s0, s1, [[f + 1, y - 0.1], [pb + 0.7, y - 0.1]], 3);
      B('glass').sweep(bowl, s0, s1, [[f + 1.1, y - 0.1], [f + 1.1, y + 1.1]], 4);
    }
    // 선베드와 주황·흰 파라솔
    for (let i = 0; i < 5; i++) {
      const s = a + 1.5 + i * 3;
      B('concrete_white').beam(bowl.off(s, pb + 1.6, y + 0.25), bowl.off(s, pb + 3.4, y + 0.25), 0.7, 0.18);
      const p = bowl.off(s + 1.4, pb + 2.6, y - 0.1);
      B('metal_dark').beam(p, p.clone().setY(y + 2.4), 0.06);
      const apex = p.clone().setY(y + 2.75);
      for (let k = 0; k < 8; k++) {
        const e = (g: number) => new THREE.Vector3(p.x + Math.cos((g * Math.PI) / 4) * 1.35, y + 2.2, p.z + Math.sin((g * Math.PI) / 4) * 1.35);
        const buf = B(k % 2 ? 'club' : 'concrete_white');
        const [p1, p2] = [e(k), e(k + 1)];
        buf.quad(p1, p2, apex, apex);
      }
    }
  }

  // ─── 더그아웃 ───
  for (const side of [-1, 1]) {
    const c = back + side * 33.7;
    const [a, b] = [c - 8.5, c + 8.5];
    B('metal_dark').sweep(bowl, a, b, [[-1.7, 1.72], [-1.7, 1.84], [0.9, 1.84], [0.9, 1.72], [-1.7, 1.72]], 4);
    B(side < 0 ? 'club' : 'padding_navy').sweep(bowl, a, b, [[-1.74, 1.62], [-1.74, 1.9]], 4);
    B('padding_navy').sweep(bowl, a, b, [[-0.06, 0], [-0.06, 1.72]], 4);
    B('bench').sweep(bowl, a + 0.6, b - 0.6, [[-0.9, 0], [-0.9, 0.45], [-0.35, 0.45], [-0.3, 1]], 2);
    for (let i = 0; i <= 4; i++) {
      const s = a + 0.2 + ((b - a - 0.4) * i) / 4;
      B('metal_dark').beam(bowl.off(s, -1.62, 0), bowl.off(s, -1.62, 1.72), 0.08);
    }
    for (const h of [0.55, 1.05]) B('metal_dark').sweep(bowl, a, b, [[-1.62, h], [-1.62, h + 0.06]], 4);
    B('net').sweep(bowl, a, b, [[-1.6, 0.02], [-1.6, 1.05]], 1);
    for (const s of [a, b]) B('padding_navy').quad(bowl.off(s, -1.62, 0), bowl.off(s, 0, 0), bowl.off(s, 0, 1.72), bowl.off(s, -1.62, 1.72));
  }
  // 1루 응원 단상
  {
    const s = back - 56;
    B('club').beam(bowl.off(s - 4, 2.2, DAEJEON.lower.h0 + 0.5), bowl.off(s + 4, 2.2, DAEJEON.lower.h0 + 0.5), 3, 1);
  }
  // 홈 뒤 그물 (가는 기둥과 줄)
  if (lod < 2) {
    B('net').sweep(bowl, back - 44, back + 44, [[0.25, DAEJEON.lower.h0], [0.25, 11]], 1, every);
    for (const e of [-44, -41, 41, 44]) B('metal_dark').beam(bowl.off(back + e, 0.25, 0), bowl.off(back + e, 0.25, 12.5), 0.3);
    // 지붕 끝에서 내려온 줄에 매달림
    for (const e of [-33, -14, 14, 33]) B('metal_dark').beam(bowl.off(back + e, 0.25, WALL_TOP), bowl.off(back + e, rf, roofY(rf) - 1), 0.022);
    B('metal_dark').sweep(bowl, back - 44, back + 44, [[0.23, 11], [0.27, 11.04]], 4, every);
  }

  // ─── 외야 담장 ───
  const H = DAEJEON.fenceH;
  const G = DAEJEON.glassH;
  B('padding_black').sweep(fence, 0, glass0, [[0, 0], [0, H], [0.4, H], [0.4, 0]], 4, every);
  B('club').sweep(fence, 0, glass0, [[-0.02, H - 0.1], [-0.02, H + 0.02], [0.42, H + 0.02]], 4, every);
  // 폴 쪽 막힌 벽 4m
  B('padding_black').sweep(fence, glass1, FL, [[0, 0], [0, G], [0.5, G], [0.5, 0]], 4);
  B('padding_black').cap(fence, glass1, [[0, G], [0.5, G]]);
  // 유리벽: 아래 1.1m 쿠션, 위는 검은 철골 격자와 투명 유리, 맨 위 주황 선
  B('padding_black').sweep(fence, glass0, glass1, [[0, 0], [0, 1.1], [0.35, 1.1], [0.35, 0]], 4);
  B('glass_wall').sweep(fence, glass0, glass1, [[0.04, 1.1], [0.04, G - 0.2]], 4);
  B('media').panel(fence, glass0 + 4, glass1 - 4, -0.01, 2.3, 6.3);
  B('club').beam(fence.off(glass0, -0.05, 0), fence.off(glass0, -0.05, G + 0.1), 0.22);
  B('panels').panel(fence, glass1 + 0.2, FL - 0.2, -0.04, 3.9, 7.5, ...boardUv(0));
  B('metal_dark').sweep(fence, glass0, glass1, [[-0.06, G - 0.3], [-0.06, G], [0.5, G], [0.5, G - 0.3], [-0.06, G - 0.3]], 4);
  B('club').sweep(fence, glass0, FL, [[-0.1, G - 0.02], [-0.1, G + 0.16], [0.5, G + 0.16]], 4);
  for (const h of [2.85, 4.55, 5.72]) B('metal_dark').beam(fence.off(glass0, 0.08, h), fence.off(glass1, 0.08, h), 0.1);
  for (let i = 0; i <= 24; i++) {
    const s = glass0 + (DAEJEON.glassLen * i) / 24;
    const main = i % 3 === 0;
    B('metal_dark').beam(fence.off(s, main ? 0.3 : 0.08, 0), fence.off(s, main ? 0.3 : 0.08, G - 0.1), main ? 0.36 : 0.08);
  }
  // 복층 불펜: 앞은 땅 높이(홈), 뒤는 4m 위(원정), 천장 없이 보만 지나감
  {
    const [d1, d2, h2] = [6.2, 15.5, 4];
    const [a, b] = [glass0, glass1];
    B('turf').sweep(fence, a, b, [[0.4, 0.03], [d1, 0.03]], 4);
    B('concrete_white').sweep(fence, a, b, [[d1, 0], [d1, h2]], 4);
    B('turf').sweep(fence, a, b, [[d1, h2], [d2, h2]], 4);
    B('concrete_white').sweep(fence, a, b, [[d2, h2], [d2, G + 0.5], [d2 + 6, G + 0.5]], 4);
    B('facade_panel').sweep(fence, a - 0.4, FL, [[d2 + 6, G + 1.6], [d2 + 6.3, G + 1.6], [d2 + 6.3, 0]], 6);
    B('glass').sweep(fence, a, b, [[d2 + 0.1, G + 0.5], [d2 + 0.1, G + 1.5]], 4);
    for (const s of [a, b]) {
      const q = (d: number, y: number) => fence.off(s, d, y);
      B('concrete_white').quad(q(0.5, 0), q(d2, 0), q(d2, G), q(0.5, G), 0, 0, 4, 2);
    }
    // 마운드(주황 고무판)와 홈 자리
    for (const [d, y] of [[(d1 + 0.4) / 2, 0.05], [(d1 + d2) / 2, h2 + 0.02]] as V2[]) {
      for (const w of [-1.4, 1.4]) {
        B('mound').sweep(fence, a + 5, a + 9.4, [[d + w - 1, y], [d + w + 1, y]], 3);
        B('chalk').sweep(fence, a + 7.4, a + 7.56, [[d + w - 0.3, y + 0.05], [d + w + 0.3, y + 0.05]], 1);
        B('mound').sweep(fence, a + 24.4, a + 28, [[d + w - 1, y], [d + w + 1, y]], 3);
        B('chalk').sweep(fence, a + 25.8, a + 26.2, [[d + w - 0.22, y + 0.03], [d + w + 0.22, y + 0.03]], 1);
      }
    }
    B('bench').sweep(fence, a + 3, b - 3, [[d2 - 1.1, h2], [d2 - 1.1, h2 + 0.45], [d2 - 0.5, h2 + 0.45], [d2 - 0.45, h2 + 1]], 2);
    for (const h of [h2 + 0.55, h2 + 1.05]) B('metal_dark').beam(fence.off(a, d1, h), fence.off(b, d1, h), 0.07);
    for (let s = a; s <= b + 0.1; s += 2) B('metal_dark').beam(fence.off(s, d1, h2), fence.off(s, d1, h2 + 1.05), 0.06);
    for (let i = 0; i <= 8; i++) {
      const s = a + (DAEJEON.glassLen * i) / 8;
      B('metal_dark').beam(fence.off(s, 0.3, G - 0.25), fence.off(s, d2, G - 0.25), 0.3, 0.42);
    }
    B('metal_dark').beam(fence.off(a, d1 + 1.6, G - 0.25), fence.off(b, d1 + 1.6, G - 0.25), 0.24, 0.34);
  }

  // ─── 외야석: 좌측 잔디석 · 좌중~우중 의자석 · 가운데 배경막 ───
  const lawn: V2 = [3, 60];
  const eye: V2 = [FL * 0.5 - 9.5, FL * 0.5 + 9.5];
  const O = tier(1.1, H + 0.1, DAEJEON.outfield);
  const oBack = O.d + 6;
  const oTop: V2[] = [[0.4, H + 0.1], ...O.prof];
  for (const [a, b] of [[lawn[1], eye[0]], [eye[1], glass0]] as V2[]) {
    B('Tier_Outfield').sweep(fence, a, b, oTop, 4, every);
    O.rows.forEach(([d, h]) => row(fence, a + 0.8, b - 0.8, d, h, 0));
    stairs(fence, a, b, O.rows, DAEJEON.outfield);
  }
  B('padding_black').sweep(fence, eye[0], eye[1], oTop, 4, every);
  B('concrete_white').sweep(fence, lawn[1], glass0, [[O.d, O.h], [oBack, O.h]], 4, every);
  B('facade_panel').sweep(fence, lawn[0], glass0, [[oBack, O.h + 1.1], [oBack + 0.3, O.h + 1.1], [oBack + 0.3, 0]], 6, every);
  B('concrete_white').cap(fence, glass0, [...oTop, [oBack, O.h]]);
  // 배경막 양옆 어두운 걸개 두 장, 그 뒤로 길고 낮은 검은 건물
  for (const [i, s] of [eye[0] + 1.4, eye[1] - 7].entries()) {
    const k = boardUv(6 + i);
    const [p, q] = [fence.off(s, 2.2, H + 0.75), fence.off(s + 5.6, 2.2, H + 0.75)];
    const up = (v: THREE.Vector3) => v.clone().setY(H + 3.2);
    B('panels').quad(p, q, up(q), up(p), k[0], k[2], k[1], k[3]);
  }
  const cen: V2 = [FL * 0.5 - 31, FL * 0.5 + 29];
  const cTop = O.h + 4.4;
  B('board').sweep(fence, cen[0], cen[1], [[oBack - 1.4, O.h], [oBack - 1.4, cTop], [oBack + 6, cTop], [oBack + 6, 0]], 6, every);
  for (const s of cen) B('board').cap(fence, s, [[oBack - 1.4, cTop], [oBack + 6, cTop]]);
  B('interior').sweep(fence, cen[0] + 9, cen[0] + 16, [[oBack - 1.45, O.h + 2.6], [oBack - 1.45, O.h + 3.5]], 6);
  B('metal_dark').sweep(fence, cen[0], cen[1], [[oBack - 1.3, cTop + 1], [oBack - 1.25, cTop + 1.08]], 4, every);
  for (let s = cen[0]; s <= cen[1] && lod < 2; s += 3) B('metal_dark').beam(fence.off(s, oBack - 1.28, cTop), fence.off(s, oBack - 1.28, cTop + 1.05), 0.06);
  // 축포 모양 조형물: 휘어 오르는 색 관 끝에서 사방으로 터지는 살
  {
    const o0 = fence.off(FL * 0.5 - 1, oBack + 2.4, cTop);
    const r = fence.off(FL * 0.5 + 5, oBack + 2.4, cTop).sub(o0).normalize();
    const at = (u: number, y: number, z = 0) => o0.clone().addScaledVector(r, u).add(new THREE.Vector3(0, y, z));
    // [밑동 u, 끝 u, 끝 높이, 터지는 반지름, 색]
    const stems: [number, number, number, number, number][] = [
      [-1.6, -8.4, 8.6, 1.7, 1], [-1.3, -6.6, 5.2, 1.5, 3], [-1, -5, 11.2, 1.9, 0], [-0.7, -3, 7.4, 1.7, 2], [-0.4, -2.2, 13, 2, 1], [0, 0.4, 10.2, 2.2, 0],
      [0.3, 0.6, 5, 1.4, 1], [0.5, 2.6, 13.4, 2, 3], [0.8, 4, 8, 1.8, 0], [1.1, 5.4, 11.6, 1.9, 2], [1.4, 7, 6, 1.5, 1], [1.7, 8.6, 9.4, 1.7, 3],
    ];
    const steps = lod === 2 ? 4 : 9;
    stems.forEach(([u0s, u1s, h, rad, c], i) => {
      const buf = B(`spark${c}`);
      const z = ((i * 5) % 7) * 0.22 - 0.7;
      let prev = at(u0s, 0, z);
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const p = at(u0s + (u1s - u0s) * t * t, h * (1 - (1 - t) ** 1.7), z);
        buf.beam(prev, p, 0.17);
        prev = p;
      }
      const rays = lod === 2 ? 6 : 11;
      for (let k = 0; k < rays; k++) {
        const g = (k / rays) * Math.PI * 2 + i;
        const tip = prev.clone().addScaledVector(r, Math.cos(g) * rad).add(new THREE.Vector3(0, Math.sin(g) * rad, 0));
        buf.beam(prev.clone().lerp(tip, 0.22), tip, 0.13);
      }
    });
  }
  // 잔디석: 완만한 경사 두 단과 산책로
  const steps4: V2[] = [[0.4, H + 0.05]];
  for (let k = 0; k < 5; k++) {
    const d = 1.6 + k * 1.95;
    const h = H + 0.1 + k * 0.75;
    steps4.push([d, h], [d + 1.95, h + 0.4]);
    // 단마다 흰 턱
    B('concrete_white').sweep(fence, lawn[0], lawn[1], [[d + 1.85, h + 0.38], [d + 1.85, h + 0.56], [d + 2, h + 0.56]], 4, every);
  }
  B('lawn').sweep(fence, lawn[0], lawn[1], [...steps4, [O.d + 1.6, O.h]], 4, every);
  B('concrete_white').sweep(fence, lawn[0], lawn[1], [[O.d + 1.6, O.h], [oBack, O.h]], 4, every);
  for (const s of lawn) B('concrete_white').cap(fence, s, [[0.4, H], [1.6, H], [O.d + 1.6, O.h - 0.05], [oBack, O.h - 0.05]]);
  B('concrete_white').sweep(fence, 0, lawn[0], [[0.4, H], [oBack, H], [oBack, 0]], 4);
  // 좌측 폴 쪽 산책로 뒤 검은 광고 벽
  B('padding_black').sweep(fence, 0.5, 27, [[oBack - 0.3, O.h], [oBack - 0.3, O.h + 4.2], [oBack + 0.2, O.h + 4.2], [oBack + 0.2, O.h]], 4, every);
  for (let i = 0; i < 3; i++) B('panels').panel(fence, 1.6 + i * 8.6, 1.6 + i * 8.6 + 7.4, oBack - 0.36, O.h + 0.6, O.h + 3.8, ...boardUv(8 + i));
  B('glass').sweep(fence, lawn[0], lawn[1], [[0.5, H], [0.5, H + 0.9]], 4, every);

  // ─── 폴 ───
  for (const [p, h0] of [[fence, 0], [fence, FL]] as [PlanPath, number][]) {
    const a = p.off(h0, 0.35, 0);
    B('foul_pole').beam(a, a.clone().setY(28), 0.36);
    const e = p.off(h0 ? h0 - 0.9 : 0.9, 0.35, 0);
    for (let y = 10; y <= 27; y += 1.7) B('foul_pole').beam(a.clone().setY(y), e.clone().setY(y), 0.05);
    B('foul_pole').beam(e.clone().setY(10), e.clone().setY(27), 0.06);
  }

  // ─── 전광판 (좌중간) 과 문 모양 조명탑 ───
  {
    const s = FL * 0.245;
    const c = fence.off(s, oBack + 5, 0);
    const face = new THREE.Vector3(-c.x, 0, -c.z - 20).normalize();
    const right = new THREE.Vector3(face.z, 0, -face.x); // 경기장에서 본 오른쪽
    const [w, h, y0] = [34, 15.3, 12.5];
    const q = (u: number, y: number, f = 0) => c.clone().addScaledVector(right, u).addScaledVector(face, f).setY(y);
    const led = new Buf();
    led.quad(q(-w / 2, y0), q(w / 2, y0), q(w / 2, y0 + h), q(-w / 2, y0 + h));
    root.add(led.mesh('LED_Main', new THREE.MeshBasicMaterial({ color: '#10131a', name: 'led_main' })));
    const W = w / 2 + 0.9;
    const [b0, b1] = [y0 - 1, y0 + h + 1];
    B('board').quad(q(-W, b0, -0.1), q(W, b0, -0.1), q(W, b1, -0.1), q(-W, b1, -0.1), 0, 0, 1, 1);
    B('board').quad(q(-W, b0, -2.6), q(W, b0, -2.6), q(W, b1, -2.6), q(-W, b1, -2.6), 0, 0, 1, 1);
    for (const e of [-W, W]) B('board').quad(q(e, b0, -0.1), q(e, b0, -2.6), q(e, b1, -2.6), q(e, b1, -0.1));
    B('board').quad(q(-W, b1, -0.1), q(W, b1, -0.1), q(W, b1, -2.6), q(-W, b1, -2.6));
    B('board').quad(q(-W, b0, -0.1), q(W, b0, -0.1), q(W, b0, -2.6), q(-W, b0, -2.6));
    for (const u of [-13, -5, 5, 13]) B('metal_dark').beam(q(u, 0, -1.4), q(u, b0, -1.4), 1.1);
    // 화면 양옆 정사각 광고 세 칸씩 · 아래 가로 광고
    const side = 5.5;
    const bh = b1 - b0;
    for (const e of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const uL = e < 0 ? -W - 0.35 - side : W + 0.35;
        const yB = b0 + (bh / 3) * i + 0.12;
        const yT = b0 + (bh / 3) * (i + 1) - 0.12;
        const k = boardUv(e < 0 ? i : 3 + i);
        B('panels').quad(q(uL, yB, 0.02), q(uL + side, yB, 0.02), q(uL + side, yT, 0.02), q(uL, yT, 0.02), k[0], k[2], k[1], k[3]);
        const g = (u: number, y: number, z: number) => q(u, y, z);
        B('board').quad(g(uL - 0.12, yB - 0.1, -0.06), g(uL + side + 0.12, yB - 0.1, -0.06), g(uL + side + 0.12, yT + 0.1, -0.06), g(uL - 0.12, yT + 0.1, -0.06));
        B('board').quad(g(uL - 0.12, yB - 0.1, -0.7), g(uL + side + 0.12, yB - 0.1, -0.7), g(uL + side + 0.12, yT + 0.1, -0.7), g(uL - 0.12, yT + 0.1, -0.7));
      }
    B('board').quad(q(-W, O.h, -0.2), q(W, O.h, -0.2), q(W, b0, -0.2), q(-W, b0, -0.2));
    for (let i = 0; i < 3; i++) {
      const u = -W + 0.6 + (i * (2 * W - 0.6)) / 3;
      const k = boardUv(8 + ((i + 1) % 4));
      B('panels').quad(q(u, O.h + 1.3), q(u + (2 * W) / 3 - 1, O.h + 1.3), q(u + (2 * W) / 3 - 1, b0 - 0.2), q(u, b0 - 0.2), k[0], k[2], k[1], k[3]);
    }
    // 화면 위 구장 이름
    B('parkname').quad(q(-12, b1 + 0.6), q(12, b1 + 0.6), q(12, b1 + 6.6), q(-12, b1 + 6.6));
    // 뒷면 구단 표시 (밖에서 볼 때 바로 읽히게)
    B('sign').quad(q(13, y0 + 1, -2.7), q(-13, y0 + 1, -2.7), q(-13, y0 + h - 0.5, -2.7), q(13, y0 + h - 0.5, -2.7));

    const gate = (at: THREE.Vector3, gw: number, top: number, leg: number) => {
      const f = new THREE.Vector3(-at.x, 0, -at.z - 25).normalize();
      const r = new THREE.Vector3(f.z, 0, -f.x);
      const g = (u: number, y: number, z = 0) => at.clone().addScaledVector(r, u).addScaledVector(f, z).setY(y);
      for (const e of [-leg / gw, leg / gw]) {
        B('metal_dark').beam(g(gw * e, 0, 0.5), g(gw * e, top, 0.5), 0.55);
        B('metal_dark').beam(g(gw * e, 0, -1), g(gw * e, top, -1), 0.4);
        for (let y = 3; y < top; y += 4) B('metal_dark').beam(g(gw * e, y, 0.5), g(gw * e, y + 2, -1), 0.14);
      }
      B('metal_dark').beam(g(-leg, top - 0.9), g(leg, top - 0.9), 0.4);
      for (const z of [0.5, -1]) B('metal_dark').beam(g(-gw / 2, top, z), g(gw / 2, top, z), 0.4);
      lampRack(g(-gw / 2, top + 0.2, 0.6), g(gw / 2, top + 0.2, 0.6), f, 2);
    };
    gate(c.clone().addScaledVector(face, -3.4), 41, b1 + 8, 12.6);
    // 오른쪽 조명탑: 구단 글씨와 광고 네 칸
    const rg = fence.off(FL * 0.735, oBack + 8, 0);
    gate(rg, 37, b1 + 8, 11.2);
    {
      const f = new THREE.Vector3(-rg.x, 0, -rg.z - 25).normalize();
      const r = new THREE.Vector3(f.z, 0, -f.x);
      const g = (u: number, y: number, z = 0.95) => rg.clone().addScaledVector(r, u).addScaledVector(f, z).setY(y);
      for (let i = 0; i < 4; i++) {
        const u = i % 2 ? 0.2 : -10.7;
        const y = i < 2 ? 15.4 : 21.2;
        const k = boardUv(8 + i);
        B('panels').quad(g(u, y), g(u + 10.5, y), g(u + 10.5, y + 5.5), g(u, y + 5.5), k[0], k[2], k[1], k[3]);
        B('board').quad(g(u - 0.1, y - 0.1, 0.85), g(u + 10.6, y - 0.1, 0.85), g(u + 10.6, y + 5.6, 0.85), g(u - 0.1, y + 5.6, 0.85));
      }
      B('script').quad(g(-9.5, 28), g(9.5, 28), g(9.5, 35), g(-9.5, 35));
      for (const y of [27.6, 30.2, 32.8, 35.4]) B('metal_dark').beam(g(-11.2, y, 0.4), g(11.2, y, 0.4), 0.22);
    }
  }

  // ─── 파울 지역 잔디 위 깔개 광고 · 홈 뒤 구단 글씨 ───
  {
    const flat = (name: string, x: number, z: number, w: number, h: number, yaw: number, k: UvBox) => {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const p = (a: number, b: number) => new THREE.Vector3(x + a * c + b * s, 0.035, z - a * s + b * c);
      B(name).quad(p(-w / 2, h / 2), p(w / 2, h / 2), p(w / 2, -h / 2), p(-w / 2, -h / 2), k[0], k[2], k[1], k[3]);
    };
    flat('ground_ad', 13.4, -5.4, 7.4, 2.5, 0.35, [0, 0.5, 0, 0.5]);
    flat('ground_ad', -13.4, -5.4, 7.4, 2.5, -0.35, [0.5, 1, 0, 0.5]);
    flat('ground_ad', 0, 8.4, 11, 1.9, 0, [0, 1, 0.5, 1]);
  }

  // ─── 광고: 포수 뒤 벽은 가운데 전광 띠와 양옆 흰 글자 · 1·3루 앞벽은 컬러 판 세 칸씩 ───
  const adBufs = o.ads.map(() => new Buf());
  let ai = 0;
  const ad = (path: PlanPath, s0: number, w: number, d: number, y0: number, h: number) => {
    if (adBufs.length) adBufs[ai++ % adBufs.length].panel(path, s0, s0 + w, d, y0, y0 + h);
  };
  // 외야 담장: 짙은 쿠션 위 흰 글자 (배경막 앞 · 유리벽은 비움)
  root.add(
    buildFenceLetters(
      (s) => {
        const p = fence.off(s, -0.05, 0);
        return { x: p.x, z: p.z, top: H };
      },
      glass0,
      { wall: '#17191d', gap: 3, y0: 0.7, h: 1.1 },
      [[eye[0], eye[1]]]
    )
  );
  root.add(
    buildBackstopBoards(
      (s, d) => {
        const p = bowl.off(back - 26 + s, -d, 0);
        return { x: p.x, z: p.z, top: DAEJEON.lower.h0 };
      },
      52,
      26,
      { wall: '#141b2b', panels: 4, w: 4, h: 1.4 }
    )
  );
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) ad(bowl, back + side * (50 + i * 9) - 2, 4, -0.04, 0.18, 1);

  // ─── 재질 ───
  const std = (name: string, color: string, kind: SurfaceKind, extra: THREE.MeshStandardMaterialParameters = {}) =>
    applySurface(new THREE.MeshStandardMaterial({ name, color, side: THREE.DoubleSide, ...extra }), kind);
  const see = (name: string, color: string, opacity: number) => std(name, color, 'glass', { transparent: true, opacity, depthWrite: false });
  const lit = (name: string, color: string, glow: string, day: number, night: number, map?: THREE.Texture | null) => {
    const m = new THREE.MeshStandardMaterial({ name, color, side: THREE.DoubleSide, roughness: 0.6, map: map ?? null, emissive: glow, emissiveMap: map ?? null });
    nightLamp(m, day, night);
    return m;
  };
  const cutout = (name: string, day: number, night: number, map: THREE.Texture | null) => {
    const m = lit(name, '#ffffff', '#ffffff', day, night, map);
    m.transparent = true;
    m.alphaTest = 0.2;
    // 그림을 그릴 수 없는 환경에서는 흰 판 대신 숨김
    m.visible = Boolean(map);
    return m;
  };
  const facadeMap = facadeTexture();
  const make: Record<string, () => THREE.Material> = {
    concrete_floor: () => std('concrete_floor', '#8d8e8b', 'concrete'),
    concrete_white: () => std('stand_white', '#d9d8d3', 'concrete'),
    stair: () => std('stair', '#b9b8b3', 'concrete'),
    Tier_Lower: () => std('tier', '#aeada8', 'concrete'),
    Tier_Club: () => std('tier', '#aeada8', 'concrete'),
    Tier_Upper: () => std('tier', '#aeada8', 'concrete'),
    Tier_Outfield: () => std('tier', '#a3a29e', 'concrete'),
    padding_navy: () => std('padding_navy', '#141b2b', 'padding'),
    padding_black: () => std('padding_black', '#17191d', 'padding'),
    spark0: () => lit('spark', '#f08a86', '#ff6a5e', 0.12, 1.1),
    spark1: () => lit('spark', '#f3dc86', '#ffd84a', 0.12, 1.1),
    spark2: () => lit('spark', '#8fd3a4', '#4fe08a', 0.12, 1.1),
    spark3: () => lit('spark', '#f0b27c', '#ff9c3a', 0.12, 1.1),
    panels: () => lit('panels', '#ffffff', '#ffffff', 0.22, 0.6, boardAdTexture()),
    parkname: () => cutout('parkname', 0.3, 0.9, parkNameTexture(o.clubName)),
    script: () => cutout('script', 0.3, 0.9, scriptTexture(o.clubName)),
    ground_ad: () => std('ground_ad', '#ffffff', 'rubber', { map: groundAdTexture(o.clubName), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    metal_dark: () => std('frame', '#2b2e33', 'pole'),
    foul_pole: () => std('foul_pole', '#e26a1c', 'pole'),
    club: () => std('club', '#e8641b', 'plastic'),
    bench: () => std('bench', '#5a4333', 'wood'),
    board: () => std('board', '#24272c', 'pole'),
    facade_panel: () => std('facade_panel', facadeMap ? '#ffffff' : '#2b2e33', 'print', { map: facadeMap }),
    metalpanel_roof: () => std('metalpanel_roof', '#c4c8ca', 'metal'),
    roof_under: () => std('roof_under', '#7d8184', 'print'),
    solar: () => std('solar', '#ffffff', 'glass', { map: solarTexture() }),
    glass: () => see('glass', '#bcd3dc', 0.2),
    glass_wall: () => see('glass_wall', '#1d262d', 0.5),
    pool_glass: () => see('pool_glass', '#8fd8e8', 0.35),
    pool_water: () => {
      const m = std('pool_water', '#4fc1dc', 'glass', { transparent: true, opacity: 0.78, emissive: '#2ab6d9' });
      nightLamp(m, 0.05, 0.4);
      return m;
    },
    pool_tile: () => std('pool_tile', '#ffffff', 'plastic', { map: tileTexture() }),
    granite: () => std('granite', '#77787a', 'concrete'),
    deck: () => std('deck', '#a58a6b', 'wood'),
    turf: () => std('turf', '#2f6b35', 'rubber'),
    lawn: () => std('lawn', '#4b7a2f', 'rubber'),
    mound: () => std('mound', '#b4522a', 'rubber'),
    chalk: () => std('chalk', '#f2f1ec', 'plastic'),
    net: () => new THREE.MeshBasicMaterial({ name: 'net', map: netTexture(), transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
    lamp: () => lit('lamp', '#e9ecef', '#fff6df', 0, 1.4),
    interior: () => lit('interior', '#ffffff', '#ffd9a0', 0.04, 0.5, roomTexture()),
    shop: () => lit('shop', '#ffffff', '#ffd9a0', 0.05, 0.55, shopTexture()),
    ribbon: () => lit('ribbon', '#ffffff', '#ffffff', 0.45, 0.8, ribbonTexture(o.clubName)),
    media: () => {
      const m = lit('media', '#ffffff', '#ffffff', 0.1, 0.3, mediaTexture());
      m.transparent = true;
      m.opacity = 0.5;
      m.depthWrite = false;
      return m;
    },
    sign: () => cutout('sign', 0.25, 0.8, signTexture(o.clubName)),
  };
  for (const [name, b] of bufs) root.add(b.mesh(name.startsWith('Tier_') ? name : `DJ_${name}`, make[name]()));
  o.ads.forEach((t, i) => {
    if (adBufs[i].idx.length)
      root.add(adBufs[i].mesh('Fence_Ad', std('ad', '#ffffff', 'print', { map: t, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
  });
  if (o.clubLogo) {
    // 가운데 건물 정면 구단 로고
    const c = fence.off(FL * 0.5, oBack - 1.6, O.h + 2.3);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshStandardMaterial({ map: o.clubLogo, transparent: true, alphaTest: 0.3, roughness: 0.8 }));
    m.name = 'Club_Logo';
    m.position.copy(c);
    root.add(m);
  }

  // ─── 좌석 ───
  if (seats.length) {
    const inst = new THREE.InstancedMesh(o.seat, applySurface(new THREE.MeshStandardMaterial({ color: 0xffffff }), 'plastic'), seats.length);
    inst.name = 'Seats_Rows';
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const tones = ['#1f2c49', '#26304a', '#2b3242'].map((h) => new THREE.Color(h));
    const col = new THREE.Color();
    seats.forEach((s, i) => {
      inst.setMatrixAt(i, m4.compose(s.p, q.setFromAxisAngle(up, s.yaw), one));
      inst.setColorAt(i, col.copy(tones[s.tone]).multiplyScalar(0.92 + ((i * 7919) % 17) / 200));
    });
    inst.computeBoundingSphere();
    root.add(inst);
  }
  return root;
}

// ─────────────── 그림 (화면이 없는 환경에서는 비움) ───────────────
function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const solarTexture = () =>
  paint(256, 256, (g) => {
    g.fillStyle = '#c3c8cc';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 4; j++) {
        g.fillStyle = '#16233d';
        g.fillRect(i * 128 + 3, j * 64 + 3, 122, 58);
        g.strokeStyle = 'rgba(120,150,190,0.35)';
        g.lineWidth = 1;
        for (let k = 1; k < 8; k++) g.strokeRect(i * 128 + 3, j * 64 + 3, (122 * k) / 8, 58);
      }
  });
/** 바깥벽: 짙은 회색 판 + 흩어진 흰 점줄 + 창 */
const facadeTexture = () =>
  paint(512, 512, (g) => {
    let r = 7;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const k = 74 + rnd() * 14;
        g.fillStyle = `rgb(${k},${k + 2},${k + 6})`;
        g.fillRect(i * 128, j * 128, 127, 127);
      }
    g.fillStyle = '#10151b';
    g.fillRect(256, 128, 256, 90);
    g.fillStyle = '#2f3a44';
    for (let i = 0; i < 4; i++) g.fillRect(260 + i * 64, 132, 58, 82);
    g.fillStyle = '#d9dbdc';
    for (let i = 0; i < 70; i++) {
      const y = Math.floor(rnd() * 32) * 16 + 5;
      if (y > 120 && y < 224) continue;
      g.fillRect(Math.floor(rnd() * 32) * 16, y, 6 + rnd() * 20, 4);
    }
  });
const tileTexture = () =>
  paint(256, 256, (g) => {
    g.fillStyle = '#e6f4f6';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 8; j++) {
        const k = 0.94 + (((i * 7 + j * 13) % 9) / 9) * 0.08;
        g.fillStyle = `rgb(${Math.round(150 * k)},${Math.round(208 * k)},${Math.round(220 * k)})`;
        g.fillRect(i * 16 + 1, j * 32 + 1, 14, 30);
      }
  });
const netTexture = () =>
  paint(128, 128, (g) => {
    g.strokeStyle = 'rgba(20,22,26,0.9)';
    g.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      g.beginPath();
      g.moveTo(i * 16 + 0.5, 0);
      g.lineTo(i * 16 + 0.5, 128);
      g.moveTo(0, i * 16 + 0.5);
      g.lineTo(128, i * 16 + 0.5);
      g.stroke();
    }
  });
const roomTexture = () =>
  paint(512, 256, (g) => {
    g.fillStyle = '#4b443b';
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#6d6252', '#5d564c', '#73654f', '#5a5248'][i];
      g.fillRect(i * 128 + 6, 0, 116, 256);
      g.fillStyle = '#ffe6bd';
      g.fillRect(i * 128 + 24, 22, 80, 7);
      g.fillStyle = '#2b2722';
      g.fillRect(i * 128 + 18, 190, 92, 66);
    }
  });
const shopTexture = () =>
  paint(1024, 512, (g) => {
    g.fillStyle = '#6a6963';
    g.fillRect(0, 0, 1024, 512);
    // 매점 · 입구 · 벽이 번갈아 (문구 없는 간판)
    const signs = ['#e8641b', '#f2f1ec', '#22428a', '#d6a13a'];
    for (let i = 0; i < 4; i++) {
      const x = i * 256;
      g.fillStyle = i === 2 ? '#1c1f24' : '#8b7a5c';
      g.fillRect(x + 22, 150, 212, 362);
      if (i !== 2) {
        g.fillStyle = signs[i];
        g.fillRect(x + 22, 96, 212, 44);
        g.fillStyle = '#fff1cf';
        g.fillRect(x + 34, 168, 188, 60);
        g.fillStyle = '#3a342b';
        g.fillRect(x + 22, 390, 212, 122);
      }
    }
  });
const fit = (g: CanvasRenderingContext2D, text: string, font: (px: number) => string, px: number, max: number) => {
  let s = px;
  g.font = font(s);
  while (s > 12 && g.measureText(text).width > max) g.font = font(--s);
};
/** 띠 전광판: 1칸 = 가로 1m 기준 UV 라 24m 에 한 번 되풀이되도록 배율을 줌 */
const ribbonTexture = (club: string) => {
  const t = paint(2048, 96, (g) => {
    const b = g.createLinearGradient(0, 0, 2048, 0);
    b.addColorStop(0, '#0b1a3a');
    b.addColorStop(0.5, '#16397a');
    b.addColorStop(1, '#0b1a3a');
    g.fillStyle = b;
    g.fillRect(0, 0, 2048, 96);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = '#ff7a2a';
    fit(g, club, (p) => `900 ${p}px "Malgun Gothic", sans-serif`, 64, 460);
    g.fillText(club, 300, 50);
    g.fillStyle = '#ffffff';
    fit(g, '대전에 오신 것을 환영합니다', (p) => `700 ${p}px "Malgun Gothic", sans-serif`, 52, 800);
    g.fillText('대전에 오신 것을 환영합니다', 1050, 50);
    g.fillStyle = '#8fd0ff';
    g.fillText('PLAY BALL', 1740, 50, 420);
  });
  t?.repeat.set(1 / 26, 1 / 1.2);
  return t;
};
/** 유리벽 가운데 옅은 흰 글씨 */
const mediaTexture = () =>
  paint(
    2048,
    342,
    (g) => {
      g.clearRect(0, 0, 2048, 342);
      g.fillStyle = '#e8edf0';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '900 210px Arial, sans-serif';
      g.fillText('HOME RUN ZONE', 1024, 178, 1980);
    },
    false
  );
/** 전광판 옆·조명탑·담장 뒤 광고 (가상 후원사): 위 줄 정사각 8칸, 아래 줄 가로 4칸 */
const boardAdTexture = () =>
  paint(
    2048,
    512,
    (g) => {
      const K = '"Malgun Gothic", sans-serif';
      const sq: [string, string, string, string][] = [
        ['BEXON', 'SPORTS', '#1a56c4', '#ffffff'],
        ['해성', '은행', '#f3f4f2', '#0b4ea2'],
        ['VELOS', 'MOBILITY', '#23262d', '#ffffff'],
        ['청운', '소다', '#0f8f52', '#ffffff'],
        ['SPEED', 'MOTORS', '#c61a24', '#ffffff'],
        ['넥소라', '테크', '#f4f1e8', '#17233f'],
        ['VANTIS', '', '#1b1e22', '#c9ccd0'],
        ['VEXTRON', '', '#1b1e22', '#c9ccd0'],
      ];
      const wide: [string, string, string][] = [
        ['블루웨이브 통신', '#23262d', '#ffffff'],
        ['한마루식품', '#d8382a', '#ffffff'],
        ['오션링크 물류', '#f3f4f2', '#12385c'],
        ['REXON SPORTS', '#e8641b', '#ffffff'],
      ];
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      sq.forEach(([a, b, bg, ink], i) => {
        g.fillStyle = bg;
        g.fillRect(i * 256, 0, 256, 256);
        g.fillStyle = ink;
        fit(g, a, (p) => `900 ${p}px ${K}`, 84, 216);
        g.fillText(a, i * 256 + 128, b ? 98 : 128);
        if (!b) return;
        fit(g, b, (p) => `700 ${p}px ${K}`, 64, 216);
        g.fillText(b, i * 256 + 128, 176);
      });
      wide.forEach(([a, bg, ink], i) => {
        g.fillStyle = bg;
        g.fillRect(i * 512, 256, 512, 256);
        g.fillStyle = ink;
        fit(g, a, (p) => `900 ${p}px ${K}`, 104, 440);
        g.fillText(a, i * 512 + 256, 388);
      });
    },
    false
  );
const parkNameTexture = (club: string) =>
  paint(
    1024,
    256,
    (g) => {
      g.clearRect(0, 0, 1024, 256);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f4f5f3';
      fit(g, `${club} 스타디움`, (p) => `800 ${p}px "Malgun Gothic", sans-serif`, 128, 1000);
      g.fillText(`${club} 스타디움`, 512, 92);
      g.font = '700 62px Arial, sans-serif';
      g.fillText('Daejeon Ballpark', 512, 206, 1000);
    },
    false
  );
/** 오른쪽 조명탑의 흘림 글씨 (구단 별명) */
const scriptTexture = (club: string) =>
  paint(
    1024,
    376,
    (g) => {
      const nick = club.trim().split(/\s+/).pop() ?? club;
      const text = nick === '호크스' ? 'Hawks' : nick;
      g.clearRect(0, 0, 1024, 376);
      g.translate(512, 188);
      g.rotate(-0.1);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#f7f7f4';
      fit(g, text, (p) => `italic 700 ${p}px "Brush Script MT", "Segoe Script", "Malgun Gothic", cursive`, 300, 900);
      g.fillText(text, 0, 0);
    },
    false
  );
const groundAdTexture = (club: string) =>
  paint(
    1024,
    256,
    (g) => {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#1f4a2c';
      g.fillRect(0, 0, 1024, 128);
      g.fillStyle = '#e9ece6';
      fit(g, club, (p) => `900 ${p}px "Malgun Gothic", sans-serif`, 100, 900);
      g.fillText(club, 512, 68);
      ['BEXON', '해성은행'].forEach((t, i) => {
        g.fillStyle = '#e6e6e0';
        g.fillRect(i * 512, 128, 512, 128);
        g.fillStyle = '#23262d';
        fit(g, t, (p) => `900 ${p}px "Malgun Gothic", sans-serif`, 92, 440);
        g.fillText(t, i * 512 + 256, 196);
      });
    },
    false
  );
const signTexture = (club: string) =>
  paint(
    1024,
    512,
    (g) => {
      g.clearRect(0, 0, 1024, 512);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#ff6a1f';
      fit(g, club, (p) => `italic 900 ${p}px "Malgun Gothic", sans-serif`, 230, 960);
      g.fillText(club, 512, 210);
      g.fillStyle = '#f4f4f2';
      g.font = '700 74px "Malgun Gothic", sans-serif';
      g.fillText('DAEJEON BALLPARK', 512, 400, 900);
    },
    false
  );

/** 중견수 기준 각도별 담장 거리 (spray -44° ~ +44°, 4° 간격) — fieldGeometry 의 wallM 값과 같은지 시험에서 확인 */
export function daejeonWall(dims: FieldDimensions): number[] {
  const d = { ...dims, wallM: undefined };
  return Array.from({ length: 23 }, (_, i) => Math.round(fenceDistanceAt(d, -44 + i * 4) * 10) / 10);
}
