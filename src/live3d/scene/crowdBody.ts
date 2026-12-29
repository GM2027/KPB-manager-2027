/**
 * 3D 중계 — 관중 인체 모델 (코드로 직접 지음)
 *
 * 몸통·머리·팔·다리를 타원 고리를 이어 붙여 만들고, 12개 뼈에 부드럽게 묶는다.
 * 기준 자세 = 팔을 내리고 선 자세 (키 1.72m · 발바닥 y 0 · 앞 = +Z · 왼쪽 = +X)
 * 같은 함수로 정밀(near)·저폴리(mid) 두 단계를 만든다.
 */
import * as THREE from 'three';

export const BONE = { hips: 0, spine: 1, chest: 2, head: 3, armL: 4, foreL: 5, armR: 6, foreR: 7, thighL: 8, shinL: 9, thighR: 10, shinR: 11 } as const;
export const BONE_PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 0, 10];
/** 기준 자세의 관절 위치 */
export const JOINTS: [number, number, number][] = [
  [0, 0.93, 0], [0, 1.08, 0], [0, 1.25, 0], [0, 1.47, 0],
  [0.18, 1.41, 0], [0.2, 1.13, 0], [-0.18, 1.41, 0], [-0.2, 1.13, 0],
  [0.088, 0.9, 0], [0.092, 0.49, 0], [-0.088, 0.9, 0], [-0.092, 0.49, 0],
];

/** 부위 코드 (색·숨김을 정함) */
export const PART = { shirt: 0, skin: 1, hair: 2, sleeve: 3, pants: 4, stick: 5, cap: 6, shoe: 7, towel: 8, face: 9, shin: 10, fore: 11 } as const;

export type HairStyle = 'short' | 'bob' | 'long' | 'pony' | 'thin';
export interface BodyShape {
  name: string;
  /** 키 배율 (1 = 1.72m) */
  h: number;
  shoulder: number;
  waist: number;
  hip: number;
  belly: number;
  bust: number;
  head: number;
  limb: number;
  hair: HairStyle;
  skirt?: boolean;
  /** 등 굽음 (라디안) */
  stoop?: number;
}
/** 관중 체형 여섯 가지: 청년 남성 · 체격 큰 남성 · 긴 머리 여성 · 단발 여성 · 어린이 · 장년층 */
export const BODIES: BodyShape[] = [
  { name: 'man', h: 1.01, shoulder: 1, waist: 1, hip: 1, belly: 0, bust: 0, head: 1, limb: 1, hair: 'short' },
  { name: 'man_big', h: 1.03, shoulder: 1.1, waist: 1.28, hip: 1.12, belly: 0.055, bust: 0, head: 1.03, limb: 1.18, hair: 'short' },
  { name: 'woman_long', h: 0.94, shoulder: 0.86, waist: 0.86, hip: 1.04, belly: 0, bust: 0.028, head: 0.98, limb: 0.84, hair: 'long' },
  { name: 'woman_bob', h: 0.93, shoulder: 0.87, waist: 0.9, hip: 1.06, belly: 0.01, bust: 0.025, head: 0.99, limb: 0.87, hair: 'bob', skirt: true },
  { name: 'child', h: 0.7, shoulder: 0.88, waist: 1.02, hip: 0.95, belly: 0.012, bust: 0, head: 1.3, limb: 0.95, hair: 'pony' },
  { name: 'senior', h: 0.96, shoulder: 0.95, waist: 1.14, hip: 1.05, belly: 0.03, bust: 0, head: 1.01, limb: 0.94, hair: 'thin', stoop: 0.16 },
];

export interface BodyMesh {
  shape: BodyShape;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  part: Float32Array;
  /** 정점마다 뼈 둘과 첫째 뼈의 무게 */
  boneA: Uint8Array;
  boneB: Uint8Array;
  weight: Float32Array;
  index: number[];
  count: number;
}

type Bind = [number, number, number];
interface Ring {
  x?: number;
  y: number;
  z?: number;
  rx: number;
  rz: number;
  b: Bind;
}

class Body {
  p: number[] = [];
  uv: number[] = [];
  part: number[] = [];
  a: number[] = [];
  b: number[] = [];
  w: number[] = [];
  idx: number[] = [];
  vert(x: number, y: number, z: number, part: number, b: Bind, u = 0, v = 0): number {
    this.p.push(x, y, z);
    this.uv.push(u, v);
    this.part.push(part);
    this.a.push(b[0]);
    this.b.push(b[1]);
    this.w.push(b[2]);
    return this.part.length - 1;
  }
  /** 고리들을 아래에서 위로 이어 붙임 (n 각형) · 양 끝은 막을 수 있음 */
  loft(rings: Ring[], n: number, part: number, opt: { bottom?: boolean; top?: boolean; from?: number; to?: number; uv?: (x: number, y: number, z: number) => [number, number] } = {}): void {
    const from = opt.from ?? 0;
    const to = opt.to ?? Math.PI * 2;
    const open = to - from < Math.PI * 2 - 1e-3;
    const cols = open ? n + 1 : n;
    const base = this.part.length;
    for (const r of rings) {
      for (let i = 0; i < cols; i++) {
        const t = from + ((to - from) * i) / n;
        const x = (r.x ?? 0) + Math.sin(t) * r.rx;
        const z = (r.z ?? 0) + Math.cos(t) * r.rz;
        const [u, v] = opt.uv ? opt.uv(x, r.y, z) : [0, 0];
        this.vert(x, r.y, z, part, r.b, u, v);
      }
    }
    const up = rings[rings.length - 1].y >= rings[0].y;
    const tri = (i: number, j: number, k: number) => (up ? this.idx.push(i, j, k) : this.idx.push(i, k, j));
    for (let k = 0; k < rings.length - 1; k++) {
      for (let i = 0; i < n; i++) {
        const i1 = open ? i + 1 : (i + 1) % n;
        const [q, r, s, t] = [base + k * cols + i, base + k * cols + i1, base + (k + 1) * cols + i, base + (k + 1) * cols + i1];
        tri(q, r, t);
        tri(q, t, s);
      }
    }
    const cap = (k: number, flip: boolean) => {
      const o = base + k * cols;
      for (let i = 1; i < n - 1; i++) flip ? tri(o, o + i + 1, o + i) : tri(o, o + i, o + i + 1);
    };
    if (opt.bottom) cap(0, true);
    if (opt.top) cap(rings.length - 1, false);
  }
  finish(shape: BodyShape): BodyMesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const normal = new Float32Array(g.getAttribute('normal').array);
    g.dispose();
    return {
      shape,
      position: new Float32Array(this.p),
      normal,
      uv: new Float32Array(this.uv),
      part: new Float32Array(this.part),
      boneA: new Uint8Array(this.a),
      boneB: new Uint8Array(this.b),
      weight: new Float32Array(this.w),
      index: this.idx,
      count: this.part.length,
    };
  }
}

const one = (b: number): Bind => [b, b, 1];
const mix = (a: number, b: number, w: number): Bind => [a, b, w];

export function buildBody(s: BodyShape, level: 'near' | 'mid'): BodyMesh {
  const near = level === 'near';
  const o = new Body();
  const B = BONE;
  const pick = <T,>(list: T[], keep: number[]): T[] => (near ? list : keep.map((i) => list[i]));

  // ── 몸통 ──
  const W = s.waist;
  const H = s.hip;
  const S = s.shoulder;
  const torso: Ring[] = [
    { y: 0.835, rx: 0.182 * H, rz: 0.13 * H, z: s.belly * 0.2, b: one(B.hips) },
    { y: 0.97, rx: 0.176 * H, rz: 0.124 * H, z: s.belly * 0.4, b: one(B.hips) },
    { y: 1.08, rx: 0.146 * W, rz: 0.102 * W, z: s.belly * 0.8, b: mix(B.hips, B.spine, 0.45) },
    { y: 1.2, rx: 0.152 * (W * 0.6 + S * 0.4), rz: 0.108 * W, z: s.belly * 0.6 + s.bust * 0.4, b: mix(B.spine, B.chest, 0.5) },
    { y: 1.32, rx: 0.168 * S, rz: 0.113 * (S * 0.5 + 0.5), z: s.bust, b: one(B.chest) },
    { y: 1.415, rx: 0.172 * S, rz: 0.09, b: one(B.chest) },
    { y: 1.455, rx: 0.095 * S, rz: 0.07, b: one(B.chest) },
    { y: 1.485, rx: 0.052, rz: 0.052, b: mix(B.chest, B.head, 0.5) },
  ];
  o.loft(pick(torso, [0, 2, 4, 6]), near ? 10 : 6, PART.shirt, {
    bottom: true,
    top: !near,
    // 유니폼 앞 글자·등번호 자리 (등 쪽은 v 에 2 를 더함)
    uv: (x, y, z) => [x / 0.3 + 0.5, (y - 1) / 0.45 + (z < 0 ? 2 : 0)],
  });

  // ── 목·머리 (턱 → 볼 → 이마 → 정수리) ──
  const hs = s.head;
  const hy = (y: number) => 1.5 + (y - 1.5) * hs;
  const faceUv = (x: number, y: number, z: number): [number, number] => {
    const v = (y - hy(1.495)) / (0.235 * hs);
    return z > 0.012 * hs ? [0.5 + x / (0.172 * hs), v] : [x >= 0 ? 0.995 : 0.005, v];
  };
  o.loft([{ y: 1.44, rx: 0.052, rz: 0.054, b: one(B.chest) }, { y: 1.55, rx: 0.049, rz: 0.052, z: -0.006, b: one(B.head) }], near ? 8 : 4, PART.skin);
  const skull: Ring[] = [
    { y: hy(1.497), rx: 0.026 * hs, rz: 0.03 * hs, z: 0.04 * hs, b: one(B.head) },
    { y: hy(1.522), rx: 0.053 * hs, rz: 0.062 * hs, z: 0.022 * hs, b: one(B.head) },
    { y: hy(1.56), rx: 0.068 * hs, rz: 0.081 * hs, z: 0.011 * hs, b: one(B.head) },
    { y: hy(1.605), rx: 0.075 * hs, rz: 0.09 * hs, z: 0.002, b: one(B.head) },
    { y: hy(1.655), rx: 0.075 * hs, rz: 0.093 * hs, z: -0.004, b: one(B.head) },
    { y: hy(1.7), rx: 0.06 * hs, rz: 0.077 * hs, z: -0.008, b: one(B.head) },
    { y: hy(1.722), rx: 0.028 * hs, rz: 0.038 * hs, z: -0.01, b: one(B.head) },
  ];
  o.loft(pick(skull, [0, 2, 4, 6]), near ? 12 : 7, PART.face, { top: true, bottom: near, uv: faceUv });
  if (near) {
    // 코 · 귀
    const nz = 0.09 * hs;
    const a = o.vert(0, hy(1.612), nz - 0.004, PART.skin, one(B.head));
    const l = o.vert(0.013, hy(1.577), nz - 0.004, PART.skin, one(B.head));
    const r = o.vert(-0.013, hy(1.577), nz - 0.004, PART.skin, one(B.head));
    const t = o.vert(0, hy(1.58), nz + 0.018, PART.skin, one(B.head));
    o.idx.push(a, r, t, a, t, l, l, t, r);
    for (const e of [-1, 1]) {
      const p0 = o.vert(e * 0.073 * hs, hy(1.622), 0.004, PART.skin, one(B.head));
      const p1 = o.vert(e * 0.073 * hs, hy(1.58), 0.006, PART.skin, one(B.head));
      const p2 = o.vert(e * 0.092 * hs, hy(1.618), -0.014, PART.skin, one(B.head));
      const p3 = o.vert(e * 0.082 * hs, hy(1.582), -0.008, PART.skin, one(B.head));
      if (e > 0) o.idx.push(p0, p1, p3, p0, p3, p2);
      else o.idx.push(p0, p3, p1, p0, p2, p3);
    }
  }

  // ── 머리카락: 앞은 이마 위, 옆·뒤는 머리 모양에 따라 길이가 다름 ──
  const hn = near ? 12 : 6;
  const hair = (y: number, k: number, z = -0.006, b: Bind = one(B.head)): Ring => ({ y: hy(y), rx: 0.076 * hs * k, rz: 0.094 * hs * k, z, b });
  const topRings = [hair(1.652, 1.09), hair(1.695, 0.95, -0.01), hair(1.728, 0.66, -0.012), hair(1.742, 0.25, -0.014)];
  if (s.hair !== 'thin') o.loft(pick(topRings, [0, 2, 3]), hn, PART.hair, { top: true });
  // 옆·뒤 (얼굴 앞 120° 를 비운 띠)
  const side = (rings: Ring[], gap = 1.05) => o.loft(rings, near ? 9 : 5, PART.hair, { from: gap, to: Math.PI * 2 - gap });
  if (s.hair === 'short') side([hair(1.565, 0.98, -0.014), hair(1.61, 1.08), hair(1.655, 1.1)], 1.3);
  if (s.hair === 'thin') side([hair(1.565, 0.97, -0.014), hair(1.61, 1.06), hair(1.665, 1.05), hair(1.7, 0.86, -0.02)], 1.5);
  if (s.hair === 'bob') side([hair(1.505, 1.02, -0.012), hair(1.56, 1.22, -0.012), hair(1.61, 1.2), hair(1.655, 1.1)]);
  if (s.hair === 'long')
    side([
      { y: 1.29, rx: 0.1, rz: 0.055, z: -0.085, b: one(B.chest) },
      { y: 1.4, rx: 0.108, rz: 0.075, z: -0.055, b: mix(B.chest, B.head, 0.6) },
      hair(1.51, 1.12, -0.02),
      hair(1.6, 1.18),
      hair(1.655, 1.1),
    ]);
  if (s.hair === 'pony') {
    side([hair(1.565, 0.98, -0.014), hair(1.61, 1.09), hair(1.655, 1.1)], 1.2);
    if (near)
      o.loft(
        [
          { y: hy(1.5), rx: 0.012, rz: 0.012, z: -0.14 * hs, b: one(B.head) },
          { y: hy(1.58), rx: 0.03 * hs, rz: 0.028 * hs, z: -0.135 * hs, b: one(B.head) },
          { y: hy(1.65), rx: 0.022 * hs, rz: 0.022 * hs, z: -0.1 * hs, b: one(B.head) },
        ],
        5,
        PART.hair
      );
  }

  // ── 모자 (쓰지 않는 사람은 셰이더에서 접음) ──
  const capRings = [hair(1.648, 1.17), hair(1.7, 1.08, -0.008), hair(1.742, 0.72, -0.01), hair(1.757, 0.22, -0.012)];
  o.loft(pick(capRings, [0, 2, 3]), near ? 10 : 6, PART.cap, { top: true });
  {
    // 챙: 앞으로 살짝 휜 판 (양면)
    const y = hy(1.655);
    const pts = near ? [-1, -0.5, 0, 0.5, 1] : [-1, 1];
    for (const d of [0, 0.006]) {
      const inner = pts.map((u) => o.vert(u * 0.072 * hs, y - d - Math.abs(u) * 0.004, 0.094 * hs * Math.sqrt(1 - u * u * 0.55), PART.cap, one(B.head)));
      const outer = pts.map((u) => o.vert(u * 0.066 * hs, y - d - 0.018 - Math.abs(u) * 0.012, 0.094 * hs + 0.075 * hs * Math.sqrt(1 - u * u * 0.6), PART.cap, one(B.head)));
      for (let i = 0; i < pts.length - 1; i++) {
        if (!d) o.idx.push(inner[i], outer[i], outer[i + 1], inner[i], outer[i + 1], inner[i + 1]);
        else o.idx.push(inner[i], outer[i + 1], outer[i], inner[i], inner[i + 1], outer[i + 1]);
      }
    }
  }

  // ── 팔 · 손 ──
  const L = s.limb;
  for (const e of [1, -1]) {
    const [arm, fore] = e > 0 ? [B.armL, B.foreL] : [B.armR, B.foreR];
    const sx = 0.18 * S * e;
    const X = (t: number) => sx + 0.02 * e * t;
    const n = near ? 7 : 4;
    const sleeve: Ring[] = [
      { x: X(0.8), y: 1.2, rx: 0.05 * L, rz: 0.054 * L, b: one(arm) },
      { x: X(0.5), y: 1.3, rx: 0.056 * L, rz: 0.06 * L, b: one(arm) },
      { x: X(0), y: 1.4, rx: 0.058 * L, rz: 0.062 * L, b: mix(arm, B.chest, 0.7) },
      { x: sx * 0.86, y: 1.442, rx: 0.036 * L, rz: 0.045 * L, b: mix(arm, B.chest, 0.35) },
    ];
    o.loft(pick(sleeve, [0, 2, 3]), n, PART.sleeve, { top: true });
    const lower: Ring[] = [
      { x: X(1), y: 0.875, rx: 0.024 * L, rz: 0.027 * L, b: one(fore) },
      { x: X(1), y: 0.98, rx: 0.032 * L, rz: 0.035 * L, b: one(fore) },
      { x: X(1), y: 1.09, rx: 0.039 * L, rz: 0.041 * L, b: mix(fore, arm, 0.7) },
      { x: X(1), y: 1.15, rx: 0.04 * L, rz: 0.043 * L, b: mix(fore, arm, 0.4) },
      { x: X(0.8), y: 1.215, rx: 0.044 * L, rz: 0.048 * L, b: one(arm) },
    ];
    o.loft(pick(lower, [0, 2, 4]), near ? 6 : 4, PART.fore);
    const hand: Ring[] = [
      { x: X(1), y: 0.725, rx: 0.011, rz: 0.024, z: 0.006, b: one(fore) },
      { x: X(1), y: 0.78, rx: 0.017, rz: 0.038, z: 0.008, b: one(fore) },
      { x: X(1), y: 0.835, rx: 0.02, rz: 0.04, z: 0.006, b: one(fore) },
      { x: X(1), y: 0.885, rx: 0.024, rz: 0.028, b: one(fore) },
    ];
    o.loft(pick(hand, [0, 2]), near ? 6 : 4, PART.skin, { bottom: true });
    // 응원봉(막대풍선): 손에서 앞·아래팔 연장선 사이로
    const sn = near ? 6 : 3;
    const base = o.part.length;
    const dir = new THREE.Vector3(0, -0.5, 0.866);
    const side1 = new THREE.Vector3(1, 0, 0);
    const side2 = new THREE.Vector3().crossVectors(side1, dir);
    const at = new THREE.Vector3();
    const len = near ? [-0.05, 0.02, 0.46, 0.52] : [-0.05, 0.52];
    len.forEach((d, k) => {
      const r = near && (k === 0 || k === 3) ? 0.018 : 0.042;
      for (let i = 0; i < sn; i++) {
        const t = (i / sn) * Math.PI * 2;
        at.set(X(1), 0.79, 0.02).addScaledVector(dir, d).addScaledVector(side1, Math.cos(t) * r).addScaledVector(side2, Math.sin(t) * r);
        o.vert(at.x, at.y, at.z, PART.stick, one(fore));
      }
    });
    for (let k = 0; k < len.length - 1; k++)
      for (let i = 0; i < sn; i++) {
        const j = (i + 1) % sn;
        const [q, r, u, v] = [base + k * sn + i, base + k * sn + j, base + (k + 1) * sn + i, base + (k + 1) * sn + j];
        o.idx.push(q, r, v, q, v, u);
      }
  }

  // ── 응원 타월 (오른손 · 양면) ──
  {
    const cols = near ? 4 : 1;
    for (const back of [0, 1]) {
      const base = o.part.length;
      for (let i = 0; i <= cols; i++)
        for (const v of [0, 1]) o.vert(-0.2 - 0.02 * v - back * 0.004, 0.78 - (i / cols) * 0.58, 0.02 + (v - 0.5) * 0.24, PART.towel, one(B.foreR), i / cols, v);
      for (let i = 0; i < cols; i++) {
        const [a, b, c, d] = [base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 3];
        if (back) o.idx.push(a, d, b, a, c, d);
        else o.idx.push(a, b, d, a, d, c);
      }
    }
  }

  // ── 다리 · 신발 ──
  for (const e of [1, -1]) {
    const [thigh, shin] = e > 0 ? [B.thighL, B.shinL] : [B.thighR, B.shinR];
    const x = 0.09 * e;
    const n = near ? 7 : 4;
    const k = s.skirt ? 1.12 : 1;
    const up: Ring[] = [
      { x, y: 0.5, rx: 0.058 * L * k, rz: 0.062 * L * k, b: mix(thigh, shin, 0.5) },
      { x, y: 0.62, rx: 0.07 * L * k, rz: 0.075 * L * k, b: one(thigh) },
      { x, y: 0.78, rx: 0.082 * L * k, rz: 0.088 * L * k, b: one(thigh) },
      { x: x * 0.95, y: 0.93, rx: 0.084 * H, rz: 0.095 * H, b: mix(thigh, B.hips, 0.4) },
    ];
    o.loft(pick(up, [0, 3]), n, PART.pants, { top: true });
    const low: Ring[] = [
      { x, y: 0.06, rx: 0.034 * L, rz: 0.037 * L, b: one(shin) },
      { x, y: 0.18, rx: 0.04 * L, rz: 0.045 * L, b: one(shin) },
      { x, y: 0.34, rx: 0.052 * L, rz: 0.058 * L, z: -0.008, b: one(shin) },
      { x, y: 0.47, rx: 0.052 * L, rz: 0.056 * L, b: mix(shin, thigh, 0.7) },
      { x, y: 0.52, rx: 0.055 * L, rz: 0.058 * L, b: mix(shin, thigh, 0.35) },
    ];
    o.loft(pick(low, [0, 4]), n, PART.shin);
    const shoe: Ring[] = [
      { x, y: 0, rx: 0.045, rz: 0.13, z: 0.055, b: one(shin) },
      { x, y: 0.05, rx: 0.043, rz: 0.118, z: 0.048, b: one(shin) },
      { x, y: 0.095, rx: 0.038, rz: 0.05, z: 0.002, b: one(shin) },
    ];
    o.loft(pick(shoe, [0, 2]), near ? 8 : 4, PART.shoe, { top: true });
  }
  return o.finish(s);
}
