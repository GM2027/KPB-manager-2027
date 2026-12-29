/**
 * 3D 중계 — 고척 돔 지붕과 천장 (표시 전용)
 *
 * 원본 모델은 지붕 가장자리 띠만 있고 가운데가 뚫려 있어, 그 띠의 안쪽 테두리를 읽어 나머지를 코드로 짓는다.
 * 공개된 실내·외 사진을 보고 만든 구성: 가운데 막 지붕(안쪽 베이지) + 격자 철골, 짙은 회색 경사 지붕 + 방사형 트러스,
 * 테두리 고리 트러스, 조명 묶음, 좌우 파울 폴 뒤 철골 벽과 대형 화면. 지붕 높이는 추정값.
 * 좌표: 홈 원점, 중견수 -Z, 1루 +X, 1 = 1m.
 */
import * as THREE from 'three';
import { applySurface, nightLamp } from './shellPbr';

type P3 = [number, number, number];
type P2 = [number, number];

export const GOCHEOK_DOME = {
  /** 막 지붕이 테두리에서 솟는 높이 (m) */
  capRise: 12.5,
  /** 조명 묶음 방위각 (지붕 중심 기준, 0 = 중견수) */
  lamps: [-34, 34, -92, 92, -146, 146],
  /** 철골 벽 방위각 범위 */
  frame: [54, 98] as P2,
  /** 좌우 화면: 가운데 (x, y, z) · 너비 · 높이 */
  screen: { x: 74.5, y: 14.6, z: -96, w: 23, h: 9.6 },
};

/** 볼록한 테두리 (중심에서 방위각으로 찾음) */
export class Rim {
  readonly center: P2;
  private pts: { a: number; p: P2 }[];
  constructor(raw: P2[], readonly y: number, center?: P2) {
    const seen = new Set<string>();
    const pts = raw.filter((p) => {
      const k = `${Math.round(p[0] * 4)},${Math.round(p[1] * 4)}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
    const box = new THREE.Box2().setFromPoints(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    this.center = center ?? [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2];
    this.pts = pts.map((p) => ({ a: Math.atan2(p[0] - this.center[0], -(p[1] - this.center[1])), p })).sort((a, b) => a.a - b.a);
  }
  get size(): number {
    return this.pts.length;
  }
  /** 방위각(도) 방향 테두리 점 */
  at(deg: number): P2 {
    let a = (deg * Math.PI) / 180;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    const n = this.pts.length;
    let i = this.pts.findIndex((q) => q.a > a);
    if (i < 0) i = 0;
    const p = this.pts[(i + n - 1) % n].p;
    const q = this.pts[i].p;
    // 반직선과 선분의 교점
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    const ex = q[0] - p[0];
    const ez = q[1] - p[1];
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-6) return p;
    const t = ((p[0] - this.center[0]) * ez - (p[1] - this.center[1]) * ex) / den;
    return [this.center[0] + dx * t, this.center[1] + dz * t];
  }
  radius(deg: number): number {
    const p = this.at(deg);
    return Math.hypot(p[0] - this.center[0], p[1] - this.center[1]);
  }
}

/** 삼각형을 모으는 그릇 */
class Mesher {
  pos: number[] = [];
  uv: number[] = [];
  quad(a: P3, b: P3, c: P3, d: P3, ua?: P2, ub?: P2, uc?: P2, ud?: P2): void {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const z: P2 = [0, 0];
    this.uv.push(...(ua ?? z), ...(ub ?? z), ...(uc ?? z), ...(ua ?? z), ...(uc ?? z), ...(ud ?? z));
  }
  /** 각재 (끝면 없음) */
  beam(a: P3, b: P3, w: number): void {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const s = new THREE.Vector3(0, 1, 0).cross(d);
    if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
    s.normalize();
    const u = d.clone().cross(s);
    const h = w / 2;
    const at = (p: P3, i: number): P3 => {
      const ks = i === 0 || i === 3 ? -h : h;
      const ku = i < 2 ? -h : h;
      return [p[0] + s.x * ks + u.x * ku, p[1] + s.y * ks + u.y * ku, p[2] + s.z * ks + u.z * ku];
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(at(a, i), at(b, i), at(b, j), at(a, j));
    }
  }
  /** 트러스: 위·아래 줄과 그 사이 지그재그 */
  truss(top: P3[], low: P3[], chord: number, web: number): void {
    for (let i = 0; i + 1 < top.length; i++) {
      this.beam(top[i], top[i + 1], chord);
      this.beam(low[i], low[i + 1], chord);
      this.beam(top[i], low[i], web);
      this.beam(i % 2 ? top[i] : low[i], i % 2 ? low[i + 1] : top[i + 1], web);
    }
  }
  mesh(name: string, m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, m);
    o.name = name;
    return o;
  }
}

/** 지붕 띠 메시에서 안쪽(위)·바깥쪽(아래) 테두리를 읽음 */
export function readRims(cladding: THREE.Mesh): { rim: Rim; eave: Rim } {
  const P = cladding.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  const pts: P3[] = [];
  for (let i = 0; i < P.count; i++) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(cladding.matrixWorld).toArray() as P3);
  const hi = Math.max(...pts.map((p) => p[1]));
  const lo = Math.min(...pts.map((p) => p[1]));
  const at = (y: number) => pts.filter((p) => Math.abs(p[1] - y) < 0.4).map((p): P2 => [p[0], p[2]]);
  const rim = new Rim(at(hi), hi);
  return { rim, eave: new Rim(at(lo), lo, rim.center) };
}

export function buildGocheokDome(cladding: THREE.Mesh): THREE.Group {
  const { rim, eave } = readRims(cladding);
  const [cx, cz] = rim.center;
  const D = GOCHEOK_DOME;
  const g = new THREE.Group();
  g.name = 'Gocheok_Dome';

  /** 막 지붕 면: f = 0 가운데 ~ 1 테두리 */
  const cap = (deg: number, f: number, drop = 0): P3 => {
    const p = rim.at(deg);
    return [cx + (p[0] - cx) * f, rim.y + D.capRise * (1 - f * f) - drop, cz + (p[1] - cz) * f];
  };
  /** 경사 지붕 안쪽 면: f = 0 처마 ~ 1 테두리 */
  const slope = (deg: number, f: number, drop = 0): P3 => {
    const a = eave.at(deg);
    const b = rim.at(deg);
    const y = eave.y + (rim.y - eave.y) * f - drop;
    return [a[0] + (b[0] - a[0]) * f, y, a[1] + (b[1] - a[1]) * f];
  };

  // ── 막 지붕 (바깥 흰 막 · 안쪽 베이지 막) ──
  const N = 72;
  const R = 9;
  const outer = new Mesher();
  const inner = new Mesher();
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N;
    const b = ((i + 1) * 360) / N;
    for (let k = 0; k < R; k++) {
      const f0 = k / R;
      const f1 = (k + 1) / R;
      outer.quad(cap(a, f0, -0.35), cap(a, f1, -0.35), cap(b, f1, -0.35), cap(b, f0, -0.35));
      inner.quad(cap(a, f0, 0.2), cap(b, f0, 0.2), cap(b, f1, 0.2), cap(a, f1, 0.2));
    }
    // 테두리 턱: 막 지붕이 금속 지붕 위로 살짝 떠 있음
    const lip = (deg: number, y: number, k: number): P3 => {
      const p = rim.at(deg);
      return [cx + (p[0] - cx) * k, rim.y + y, cz + (p[1] - cz) * k];
    };
    outer.quad(lip(a, 0.35, 1), lip(a, -0.1, 1.035), lip(b, -0.1, 1.035), lip(b, 0.35, 1));
    outer.quad(lip(a, -0.1, 1.035), lip(a, -1.6, 1.035), lip(b, -1.6, 1.035), lip(b, -0.1, 1.035));
  }
  g.add(outer.mesh('Dome_Cap', new THREE.MeshStandardMaterial({ name: 'Dome_Cap', color: '#dfe3e4', roughness: 0.62, side: THREE.DoubleSide })));
  const membrane = new THREE.MeshStandardMaterial({ name: 'Dome_Membrane', color: '#bfae9a', roughness: 0.95, emissive: '#c9b299', side: THREE.DoubleSide });
  nightLamp(membrane, 0.42, 0.2);
  g.add(inner.mesh('Dome_Membrane', membrane));

  // ── 경사 지붕 안감 (짙은 회색 골판) ──
  const lining = new Mesher();
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N;
    const b = ((i + 1) * 360) / N;
    const u = (d: number) => (d / 360) * 150;
    lining.quad(slope(a, 0, 0.5), slope(a, 1, 0.5), slope(b, 1, 0.5), slope(b, 0, 0.5), [u(a), 0], [u(a), 1], [u(b), 1], [u(b), 0]);
  }
  const liningMat = new THREE.MeshStandardMaterial({ name: 'Dome_Lining', color: '#6d747b', map: seamTexture(), roughness: 0.9, emissive: '#5a6068', side: THREE.DoubleSide });
  nightLamp(liningMat, 0.5, 0.36);
  g.add(lining.mesh('Dome_Lining', liningMat));

  // ── 철골 ──
  const steel = new Mesher();
  // 방사형 트러스 (처마 → 테두리)
  for (let d = 0; d < 360; d += 10) {
    const top: P3[] = [];
    const low: P3[] = [];
    for (let k = 0; k <= 5; k++) {
      top.push(slope(d, k / 5, 0.9));
      low.push(slope(d, k / 5, 3.3 - 0.6 * (k / 5)));
    }
    steel.truss(top, low, 0.34, 0.2);
  }
  // 테두리 고리 트러스
  const ring = (deg: number, k: number, y: number): P3 => {
    const p = rim.at(deg);
    return [cx + (p[0] - cx) * k, y, cz + (p[1] - cz) * k];
  };
  const ringTop: P3[] = [];
  const ringLow: P3[] = [];
  for (let i = 0; i <= 60; i++) {
    ringTop.push(ring(i * 6, 0.985, rim.y - 0.8));
    ringLow.push(ring(i * 6, 0.965, rim.y - 3.2));
  }
  steel.truss(ringTop, ringLow, 0.42, 0.2);
  // 막 지붕 격자 (두 방향)
  for (const dir of [0, 1] as const) {
    const [lo, hi] = extent(rim, dir);
    const n = Math.round((hi - lo) / 9);
    for (let i = 1; i < n; i++) {
      const at = lo + ((hi - lo) * i) / n;
      const span = chord(rim, dir, at);
      if (!span || span[1] - span[0] < 12) continue;
      const m = Math.max(4, Math.round((span[1] - span[0]) / 9));
      const top: P3[] = [];
      const low: P3[] = [];
      for (let k = 0; k <= m; k++) {
        const s = span[0] + ((span[1] - span[0]) * k) / m;
        const x = dir === 0 ? at : s;
        const z = dir === 0 ? s : at;
        const deg = (Math.atan2(x - cx, -(z - cz)) * 180) / Math.PI;
        const f = Math.min(1, Math.hypot(x - cx, z - cz) / rim.radius(deg));
        const y = rim.y + D.capRise * (1 - f * f);
        top.push([x, y - 0.5, z]);
        low.push([x, y - 0.5 - 2.1 * Math.min(1, (1 - f) * 4 + 0.35), z]);
      }
      if (i % 2) steel.truss(top, low, 0.24, 0.14);
      else for (let k = 0; k < m; k++) steel.beam(top[k], top[k + 1], 0.24);
    }
  }
  // 파울 폴 뒤 철골 벽 (기둥 · 가로 줄 · 가새)
  for (const s of [-1, 1]) {
    const cols: number[] = [];
    for (let d = D.frame[0]; d <= D.frame[1]; d += 4) cols.push(d * s);
    const wall = (deg: number, y: number): P3 => {
      const p = eave.at(deg);
      const r = eave.radius(deg);
      const k = (r - 2.2) / r;
      return [cx + (p[0] - cx) * k, y, cz + (p[1] - cz) * k];
    };
    const ys = [1, 6.2, 11.4, 16.6, 21.8, 27, 32];
    cols.forEach((d, i) => {
      for (let k = 0; k + 1 < ys.length; k++) {
        steel.beam(wall(d, ys[k]), wall(d, ys[k + 1]), 0.42);
        if (i + 1 >= cols.length) continue;
        const e = cols[i + 1];
        steel.beam(wall(d, ys[k + 1]), wall(e, ys[k + 1]), 0.3);
        if ((i + k) % 2) steel.beam(wall(d, ys[k]), wall(e, ys[k + 1]), 0.22);
        else steel.beam(wall(e, ys[k]), wall(d, ys[k + 1]), 0.22);
      }
    });
  }
  const steelMat = applySurface(new THREE.MeshStandardMaterial({ name: 'Dome_Steel', color: '#c3c7c9', emissive: '#7d8286', side: THREE.DoubleSide }), 'pole');
  nightLamp(steelMat, 0.25, 0.2);
  g.add(steel.mesh('Dome_Steel', steelMat));

  // ── 조명 묶음 ──
  const lampBox = new Mesher();
  const housing = new Mesher();
  for (const d of D.lamps) {
    const c = slope(d, 0.72, 4.2);
    const e0 = slope(d - 4, 0.72, 4.2);
    const e1 = slope(d + 4, 0.72, 4.2);
    const t = new THREE.Vector3(e1[0] - e0[0], 0, e1[2] - e0[2]).normalize();
    // 그라운드 가운데를 내려다봄
    const look = new THREE.Vector3(0 - c[0], 0 - c[1], -48 - c[2]).normalize();
    const up = new THREE.Vector3().crossVectors(t, look).normalize();
    if (up.y < 0) up.negate();
    const at = (a: number, b: number, f: number): P3 => [c[0] + t.x * a + up.x * b + look.x * f, c[1] + t.y * a + up.y * b + look.y * f, c[2] + t.z * a + up.z * b + look.z * f];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 12; i++) {
        const x = -8.4 + i * 1.4;
        const y = r * 1.35 - 1.3;
        lampBox.quad(at(x + 0.1, y + 0.1, 0.1), at(x + 1.25, y + 0.1, 0.1), at(x + 1.25, y + 1.2, 0.1), at(x + 0.1, y + 1.2, 0.1));
      }
    housing.quad(at(-8.7, -1.5, 0), at(8.7, -1.5, 0), at(8.7, 1.6, 0), at(-8.7, 1.6, 0));
    for (const x of [-8.7, -2.9, 2.9, 8.7]) housing.beam(at(x, 0, -0.1), [at(x, 0, 0)[0], c[1] + 4, at(x, 0, 0)[2]], 0.2);
  }
  const lampMat = new THREE.MeshStandardMaterial({ name: 'Dome_Lamps', color: '#ffffff', emissive: '#f4f8ff', side: THREE.DoubleSide });
  nightLamp(lampMat, 1.2, 1.5);
  g.add(lampBox.mesh('Dome_Lamps', lampMat));
  g.add(housing.mesh('Dome_LampFrame', new THREE.MeshStandardMaterial({ name: 'Dome_LampFrame', color: '#3a3f44', roughness: 0.8, side: THREE.DoubleSide })));

  // ── 좌우 대형 화면 ──
  const S = D.screen;
  for (const s of [-1, 1]) {
    const c = new THREE.Vector3(S.x * s, S.y, S.z);
    const n = new THREE.Vector3(-c.x, 0, -16 - c.z).normalize(); // 내야를 바라봄
    const t = new THREE.Vector3(n.z, 0, -n.x); // 보는 사람 기준 왼쪽 → 오른쪽
    const at = (a: number, b: number, f: number): P3 => [c.x + t.x * a + n.x * f, c.y + b, c.z + t.z * a + n.z * f];
    const w = S.w / 2;
    const h = S.h / 2;
    const face = new Mesher();
    face.quad(at(-w, -h, 0.35), at(w, -h, 0.35), at(w, h, 0.35), at(-w, h, 0.35), [0, 0], [1, 0], [1, 1], [0, 1]);
    g.add(face.mesh(`Side_Screen_${s < 0 ? 'L' : 'R'}`, new THREE.MeshBasicMaterial({ color: '#0b1020', toneMapped: false })));
    const frame = new Mesher();
    const W = w + 0.5;
    const H = h + 0.5;
    frame.quad(at(-W, -H, 0.25), at(W, -H, 0.25), at(W, H, 0.25), at(-W, H, 0.25));
    for (const [a, b] of [[-W, -H], [W, -H], [W, H], [-W, H]] as P2[]) {
      const next: P2 = a < 0 ? (b < 0 ? [W, -H] : [-W, -H]) : b < 0 ? [W, H] : [-W, H];
      frame.quad(at(a, b, 0.25), at(next[0], next[1], 0.25), at(next[0], next[1], -1), at(a, b, -1));
    }
    frame.quad(at(W, -H, -1), at(-W, -H, -1), at(-W, H, -1), at(W, H, -1));
    g.add(frame.mesh('Side_Screen_Frame', new THREE.MeshStandardMaterial({ name: 'Side_Screen_Frame', color: '#20252b', roughness: 0.75, side: THREE.DoubleSide })));
  }
  // ── 바깥 외피 (원본 지붕 띠는 안에 가려지므로 부르는 쪽에서 숨김) ──
  for (const o of buildDomeSkin(rim, eave)) g.add(o);
  return g;
}

/**
 * 바깥 외피 (공개된 외관 사진 기준): 배가 부른 은색 금속 곡면, 지붕을 비스듬히 감싸 오르는 겹 이음,
 * 아래쪽 흰 기둥과 유리 회랑, 은색 글자(사용자 요청), 앞마당 계단과 격자 철탑. 원본 지붕 띠보다 항상 바깥에 놓인다.
 */
export class DomeSkin {
  private rMax: number[] = [];
  constructor(readonly rim: Rim, readonly eave: Rim) {
    // 처마 테두리는 울퉁불퉁하므로 둘레를 고르게 (어디서도 처마보다 안으로 들어가지 않음)
    const near = (d: number, w: number) => {
      let m = 0;
      for (let k = -w; k <= w; k += 3) m = Math.max(m, eave.radius(d + k));
      return m;
    };
    for (let d = 0; d < 360; d += 3) {
      let s = 0;
      for (let k = -18; k <= 18; k += 3) s += near(d + k, 18);
      this.rMax.push(s / 13 + 7);
    }
  }
  /** 가장 불룩한 곳의 반지름 */
  wide(deg: number): number {
    const x = ((((deg % 360) + 360) % 360) / 3) % 120;
    const i = Math.floor(x);
    return this.rMax[i] + (this.rMax[(i + 1) % 120] - this.rMax[i]) * (x - i);
  }
  /** 외피 아랫단 높이: 물결처럼 오르내림 */
  bottom(deg: number): number {
    const a = ((deg - SKIN.front) * Math.PI) / 180;
    return 10.4 + 1.6 * Math.cos(a) + 1.1 * Math.cos(2 * a + 0.6);
  }
  /** v = 0 아랫단 ~ 1 막 지붕 테두리, out = 면에서 바깥으로 */
  at(deg: number, v: number, out = 0): P3 {
    const w = this.wide(deg);
    const top = this.rim.radius(deg) * 1.03;
    let r: number;
    let y: number;
    let nr: number;
    let ny: number;
    if (v < SKIN.belly) {
      const b = this.bottom(deg);
      const k = 1 - v / SKIN.belly;
      y = SKIN.bellyY - (SKIN.bellyY - b) * k;
      r = w - 5.5 * k * k;
      nr = 1;
      ny = -0.8 * k;
    } else {
      const t = (((v - SKIN.belly) / (1 - SKIN.belly)) * Math.PI) / 2;
      const c = Math.max(0, Math.cos(t));
      y = SKIN.bellyY + (this.rim.y - 0.4 - SKIN.bellyY) * Math.sin(t);
      r = top + (w - top) * Math.pow(c, 0.78);
      nr = c;
      ny = Math.sin(t) + 0.05;
    }
    const l = Math.hypot(nr, ny);
    r += (nr / l) * out;
    y += (ny / l) * out;
    const a = (deg * Math.PI) / 180;
    return [this.rim.center[0] + Math.sin(a) * r, y, this.rim.center[1] - Math.cos(a) * r];
  }
}

export const SKIN = {
  /** 정면(글자·앞마당) 방위각 */
  front: 214,
  /** 불룩한 높이와 그 자리의 v */
  bellyY: 20,
  belly: 0.3,
  /** 겹 이음: 시작 방위각 · 시작 v · 끝 v (한 바퀴 가까이 감아 오름) */
  ridges: [
    [150, 0.5, 0.8],
    [250, 0.62, 0.92],
    [20, 0.44, 0.7],
  ] as [number, number, number][],
};

function buildDomeSkin(rim: Rim, eave: Rim): THREE.Object3D[] {
  const S = new DomeSkin(rim, eave);
  const out: THREE.Object3D[] = [];
  const [cx, cz] = rim.center;
  const polar = (deg: number, r: number, y: number): P3 => {
    const a = (deg * Math.PI) / 180;
    return [cx + Math.sin(a) * r, y, cz - Math.cos(a) * r];
  };

  // ── 금속 곡면 (매끈한 법선) ──
  const N = 144;
  const M = 26;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++)
    for (let k = 0; k <= M; k++) {
      pos.push(...S.at((i * 360) / N, k / M));
      uv.push((i / N) * 30, (k / M) * 5);
      if (i < N && k < M) {
        const a = i * (M + 1) + k;
        const b = a + M + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nm = geo.getAttribute('normal');
  for (let k = 0; k <= M; k++) {
    const e = N * (M + 1) + k;
    const n = new THREE.Vector3(nm.getX(k) + nm.getX(e), nm.getY(k) + nm.getY(e), nm.getZ(k) + nm.getZ(e)).normalize();
    nm.setXYZ(k, n.x, n.y, n.z);
    nm.setXYZ(e, n.x, n.y, n.z);
  }
  const skinMat = new THREE.MeshStandardMaterial({ name: 'Dome_Skin', color: '#c3c8cd', map: panelTexture(), roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide, emissive: '#6f7aa0' });
  nightLamp(skinMat, 0.03, 0.12);
  const skin = new THREE.Mesh(geo, skinMat);
  skin.name = 'Dome_Skin';
  out.push(skin);

  // ── 겹 이음: 튀어나온 턱 + 그 아래 그늘 + 밤 조명 띠 ──
  const lip = new Mesher();
  const shade = new Mesher();
  const led = new Mesher();
  for (const [d0, v0, v1] of SKIN.ridges) {
    const L = 96;
    const p = (i: number) => {
      const f = i / L;
      const e = f * f * (3 - 2 * f);
      return { d: d0 + f * 300, v: v0 + (v1 - v0) * e, h: 0.95 * Math.min(1, f * 5, (1 - f) * 5) };
    };
    for (let i = 0; i < L; i++) {
      const a = p(i);
      const b = p(i + 1);
      const q = (o: typeof a, dv: number, h: number) => S.at(o.d, Math.min(0.995, o.v + dv), h);
      lip.quad(q(a, 0, a.h), q(a, 0.075, 0.05), q(b, 0.075, 0.05), q(b, 0, b.h));
      shade.quad(q(a, -0.004, 0.02), q(a, 0, a.h), q(b, 0, b.h), q(b, -0.004, 0.02));
      led.quad(q(a, -0.014, 0.12), q(a, -0.004, 0.12), q(b, -0.004, 0.12), q(b, -0.014, 0.12));
    }
  }
  const lipMat = new THREE.MeshStandardMaterial({ name: 'Dome_Ridge', color: '#d3d8dc', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide, emissive: '#6f7aa0' });
  nightLamp(lipMat, 0.03, 0.12);
  out.push(lip.mesh('Dome_Ridge', lipMat));
  out.push(shade.mesh('Dome_RidgeShade', new THREE.MeshStandardMaterial({ name: 'Dome_RidgeShade', color: '#7d8489', roughness: 0.8, side: THREE.DoubleSide })));
  const ledMat = new THREE.MeshStandardMaterial({ name: 'Dome_RidgeLight', color: '#8c9296', emissive: '#cfe0ff', side: THREE.DoubleSide });
  nightLamp(ledMat, 0, 1.3);
  out.push(led.mesh('Dome_RidgeLight', ledMat));

  // ── 회랑: 유리벽 · 처마 밑면 · 흰 기둥 ──
  const wall = new Mesher();
  const soffit = new Mesher();
  const post = new Mesher();
  const W = 90;
  const wr = (d: number) => S.wide(d) - 11.5 + 5.2; // 처마 원본 벽보다 0.7m 바깥
  for (let i = 0; i < W; i++) {
    const a = (i * 360) / W;
    const b = ((i + 1) * 360) / W;
    const yb = [S.bottom(a) + 0.3, S.bottom(b) + 0.3];
    wall.quad(polar(a, wr(a), -0.2), polar(a, wr(a), yb[0]), polar(b, wr(b), yb[1]), polar(b, wr(b), -0.2), [i / 2, 0], [i / 2, 1], [(i + 1) / 2, 1], [(i + 1) / 2, 0]);
    const la = S.at(a, 0);
    const lb = S.at(b, 0);
    soffit.quad(polar(a, wr(a), yb[0]), la, lb, polar(b, wr(b), yb[1]));
    if (i % 2 === 0) post.beam(polar(a, S.wide(a) - 2.2, -0.2), polar(a, S.wide(a) - 4, S.bottom(a) + 0.6), 1.15);
  }
  const glass = new THREE.MeshStandardMaterial({ name: 'Dome_Arcade', color: '#ffffff', map: arcadeTexture(false), emissive: '#ffffff', emissiveMap: arcadeTexture(true), roughness: 0.35, side: THREE.DoubleSide });
  nightLamp(glass, 0, 0.7);
  out.push(wall.mesh('Dome_Arcade', glass));
  out.push(soffit.mesh('Dome_Soffit', new THREE.MeshStandardMaterial({ name: 'Dome_Soffit', color: '#a9aeb1', roughness: 0.8, side: THREE.DoubleSide })));
  out.push(post.mesh('Dome_Posts', applySurface(new THREE.MeshStandardMaterial({ name: 'Dome_Posts', color: '#eceeee', side: THREE.DoubleSide }), 'concrete')));

  // ── 정면: 글자 · 넓은 계단 · 격자 철탑 ──
  const F = SKIN.front;
  const sign = new Mesher();
  for (let i = 0; i < 20; i++) {
    // 바깥에서 보면 방위각이 커질수록 왼쪽 → 글자가 뒤집히지 않게 u 를 거꾸로
    const a = F + 15 - i * 1.5;
    const b = a - 1.5;
    // 곡면을 따라 휘게 세로로도 잘게 나눔
    for (let k = 0; k < 8; k++) {
      const v = (j: number) => 0.12 + (0.26 * j) / 8;
      sign.quad(S.at(a, v(k), 0.4), S.at(b, v(k), 0.4), S.at(b, v(k + 1), 0.4), S.at(a, v(k + 1), 0.4), [i / 20, k / 8], [(i + 1) / 20, k / 8], [(i + 1) / 20, (k + 1) / 8], [i / 20, (k + 1) / 8]);
    }
  }
  const signTex = signTexture();
  const signMat = new THREE.MeshStandardMaterial({ name: 'Dome_Sign', color: '#ffffff', map: signTex, transparent: true, alphaTest: 0.3, emissive: '#ffffff', emissiveMap: signTex, roughness: 0.6, side: THREE.DoubleSide });
  nightLamp(signMat, 0.1, 0.9);
  out.push(sign.mesh('Dome_Sign', signMat));

  const steps = new Mesher();
  for (let k = 0; k < 5; k++) {
    const y = 1.5 - k * 0.3;
    for (let d = F - 26; d < F + 26; d += 4) {
      const r0 = S.wide(d) - 6.4;
      const r1 = S.wide(d + 4) - 6.4;
      const o = 6 + k * 1.6;
      steps.quad(polar(d, k ? r0 + o - 1.6 : r0, y), polar(d, r0 + o, y), polar(d + 4, r1 + o, y), polar(d + 4, k ? r1 + o - 1.6 : r1, y));
      steps.quad(polar(d, r0 + o, y), polar(d, r0 + o, y - 0.3), polar(d + 4, r1 + o, y - 0.3), polar(d + 4, r1 + o, y));
    }
    for (const d of [F - 26, F + 26]) {
      const r = S.wide(d) - 6.4;
      steps.quad(polar(d, r, y), polar(d, r + 6 + k * 1.6, y), polar(d, r + 6 + k * 1.6, y - 0.3), polar(d, r, y - 0.3));
    }
  }
  out.push(steps.mesh('Dome_Steps', applySurface(new THREE.MeshStandardMaterial({ name: 'Dome_Steps', color: '#c9c7c1', side: THREE.DoubleSide }), 'concrete')));

  const tower = new Mesher();
  const td = F + 34;
  const base = polar(td, S.wide(td) + 7, 0);
  const H = 46;
  const h = 1.7;
  const corner = (i: number, y: number): P3 => [base[0] + (i === 0 || i === 3 ? -h : h), y, base[2] + (i < 2 ? -h : h)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    tower.beam(corner(i, 0), corner(i, H), 0.42);
    for (let k = 0; k < 14; k++) {
      const y0 = (k * H) / 14;
      const y1 = ((k + 1) * H) / 14;
      tower.beam(corner(i, y1), corner(j, y1), 0.24);
      tower.beam(corner(k % 2 ? i : j, y0), corner(k % 2 ? j : i, y1), 0.2);
    }
  }
  const towerMat = new THREE.MeshStandardMaterial({ name: 'Dome_Tower', color: '#c3c9cd', roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide, emissive: '#cdd6de' });
  nightLamp(towerMat, 0.04, 0.35);
  out.push(tower.mesh('Dome_Tower', towerMat));

  // ── 안쪽 벽: 외야 뒤 짙은 회색 판, 파울 폴 뒤는 바깥빛이 드는 반투명 창 ──
  const back = new Mesher();
  const win = new Mesher();
  for (let i = 0; i < 120; i++) {
    const a = i * 3;
    const b = a + 3;
    const m = Math.min(a + 1.5, 360 - a - 1.5);
    const isWin = m > GOCHEOK_DOME.frame[0] - 3 && m < GOCHEOK_DOME.frame[1] + 3;
    const p = (d: number, y: number): P3 => {
      const e = eave.at(d);
      const k = (eave.radius(d) - 0.35) / eave.radius(d);
      return [cx + (e[0] - cx) * k, y, cz + (e[1] - cz) * k];
    };
    const y0 = isWin ? 8 : 0;
    (isWin ? win : back).quad(p(a, y0), p(a, 31.9), p(b, 31.9), p(b, y0), [i, 0], [i, 1], [i + 1, 1], [i + 1, 0]);
    if (isWin) back.quad(p(a, 0), p(a, 8), p(b, 8), p(b, 0));
  }
  const backMat = new THREE.MeshStandardMaterial({ name: 'Dome_BackWall', color: '#6b7178', roughness: 0.9, emissive: '#565c64', side: THREE.DoubleSide });
  nightLamp(backMat, 0.45, 0.34);
  out.push(back.mesh('Dome_BackWall', backMat));
  const winMat = new THREE.MeshStandardMaterial({ name: 'Dome_Window', color: '#cfd8de', roughness: 0.7, emissive: '#e6eff5', side: THREE.DoubleSide });
  nightLamp(winMat, 0.75, 0.1);
  out.push(win.mesh('Dome_Window', winMat));
  return out;
}

/** 그림판 → 텍스처 (브라우저 밖에서는 null) */
function painted(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat: boolean): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** 가로로 긴 금속판 이음 (한 줄씩 어긋남) */
const panelTexture = () =>
  painted(256, 256, (x) => {
    for (let r = 0; r < 8; r++) {
      for (let i = -1; i < 4; i++) {
        const v = 240 + ((r * 7 + ((i + 4) % 4) * 11) % 7);
        x.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
        x.fillRect(i * 64 + (r % 2) * 32, r * 32, 64, 32);
        x.fillStyle = 'rgba(110,118,126,0.16)';
        x.fillRect(i * 64 + (r % 2) * 32, r * 32, 1.5, 32);
      }
      x.fillStyle = 'rgba(90,98,106,0.3)';
      x.fillRect(0, r * 32, 256, 2);
    }
  }, true);
const arcadeTexture = (glow: boolean) =>
  painted(256, 256, (x) => {
    x.fillStyle = glow ? '#000' : '#8e9396';
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 3; k++) {
        const lit = (i * 5 + k * 3) % 4 !== 0;
        x.fillStyle = glow ? (lit ? (k === 2 ? '#ffe2b4' : '#8d7350') : '#1a1712') : k === 2 ? '#2b343a' : '#38434a';
        x.fillRect(i * 64 + 4, k * 85 + 6, 56, 74);
      }
  }, true);
const signTexture = () =>
  painted(1024, 256, (x) => {
    x.clearRect(0, 0, 1024, 256);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = 'italic 900 170px "Arial Black", Arial, sans-serif';
    x.lineWidth = 12;
    x.lineJoin = 'round';
    x.strokeStyle = '#3d4348'; // 은색 외벽 위에서 읽히도록 짙은 테두리
    x.strokeText('SKY DOME', 512, 134, 960);
    const silver = x.createLinearGradient(0, 60, 0, 205);
    silver.addColorStop(0, '#ffffff');
    silver.addColorStop(0.5, '#d5dadd');
    silver.addColorStop(1, '#aab1b6');
    x.fillStyle = silver;
    x.fillText('SKY DOME', 512, 134, 960);
  }, false);

/** 테두리의 좌우(dir 0 = x)·앞뒤(dir 1 = z) 범위 */
function extent(rim: Rim, dir: 0 | 1): P2 {
  let lo = Infinity;
  let hi = -Infinity;
  for (let d = 0; d < 360; d += 3) {
    const v = rim.at(d)[dir];
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}
/** x(또는 z) = at 인 직선이 테두리 안에 있는 구간 */
function chord(rim: Rim, dir: 0 | 1, at: number): P2 | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (let d = 0; d < 360; d += 2) {
    const a = rim.at(d);
    const b = rim.at(d + 2);
    if ((a[dir] - at) * (b[dir] - at) > 0 || a[dir] === b[dir]) continue;
    const v = a[1 - dir] + ((at - a[dir]) / (b[dir] - a[dir])) * (b[1 - dir] - a[1 - dir]);
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return hi > lo ? [lo, hi] : null;
}

/** 골판 이음매 */
function seamTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const x = c.getContext('2d')!;
  const gr = x.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, '#8b8f94');
  gr.addColorStop(0.08, '#ffffff');
  gr.addColorStop(0.16, '#d3d6d9');
  gr.addColorStop(0.9, '#c8ccd0');
  gr.addColorStop(1, '#7d8186');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
