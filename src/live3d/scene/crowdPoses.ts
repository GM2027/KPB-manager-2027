/**
 * 3D 중계 — 관중 동작 (앉기·서기·박수·응원·환호·탄식) 과 정점 애니메이션 텍스처(VAT) 굽기
 *
 * 관절 각도를 식으로 정하고, 체형마다 모든 동작의 정점 위치·법선을 텍스처 한 장에 미리 구워 둔다.
 * 화면에서는 GPU 가 자기 차례의 줄만 읽으므로 뼈대 계산이 없다.
 */
import * as THREE from 'three';
import { BONE, BONE_PARENT, JOINTS, PART, type BodyMesh } from './crowdBody';

export const VAT_FRAMES = 24;
/** 좌석 바닥(엉덩이)에서 발판까지 높이 */
export const SEAT_DROP = 0.42;

/** 동작 이름 · 한 바퀴 시간(초) · 서 있는 동작인지 */
export const CLIPS = [
  { name: 'sit', sec: 4.2, stand: false },
  { name: 'sit_lean', sec: 5.2, stand: false },
  { name: 'sit_clap', sec: 0.46, stand: false },
  { name: 'sit_stick', sec: 0.92, stand: false },
  { name: 'sit_look', sec: 6.4, stand: false },
  { name: 'sit_eat', sec: 5.6, stand: false },
  { name: 'stand', sec: 4.6, stand: true },
  { name: 'stand_clap', sec: 0.44, stand: true },
  { name: 'stand_cheer', sec: 0.84, stand: true },
  { name: 'stand_stick', sec: 0.92, stand: true },
  { name: 'stand_towel', sec: 1.1, stand: true },
  { name: 'stand_jump', sec: 0.62, stand: true },
  { name: 'sit_sigh', sec: 5.4, stand: false },
  { name: 'sit_cheer', sec: 0.8, stand: false },
] as const;
export type ClipId = (typeof CLIPS)[number]['name'];
export const clipIndex = (n: ClipId): number => CLIPS.findIndex((c) => c.name === n);

interface Arm {
  /** 앞으로 들기 · 옆으로 벌리기 · 안쪽으로 돌리기 · 팔꿈치 굽힘 (라디안) */
  up: number;
  out: number;
  inn: number;
  bend: number;
}
export interface Pose {
  /** 엉덩이 높이(좌석 기준) · 앞뒤 */
  y: number;
  z: number;
  spine: [number, number, number];
  chest: [number, number, number];
  head: [number, number, number];
  L: Arm;
  R: Arm;
  /** 허벅지 들기 (앉음 = 1.5) · 무릎 굽힘 */
  thigh: [number, number];
  knee: [number, number];
}

/** 서 있을 때 엉덩이 높이는 키에 따라 정해지므로 stand 로 표시만 함 */
export function poseAt(clip: number, u: number, stoop = 0): Pose & { stand: boolean } {
  const c = CLIPS[clip];
  const w = Math.sin(u * Math.PI * 2);
  const w2 = Math.sin(u * Math.PI * 4);
  const q = Math.cos(u * Math.PI * 2);
  const arm = (up: number, out: number, inn: number, bend: number): Arm => ({ up, out, inn, bend });
  const p: Pose & { stand: boolean } = {
    stand: c.stand,
    y: 0.1,
    z: -0.02,
    spine: [-0.1 + w * 0.012 + stoop, 0, 0],
    chest: [0.05 + w * 0.012 + stoop, 0, 0],
    head: [0.03 - stoop * 0.8, 0, 0],
    L: arm(0.42, 0.1, 0.3, 1.0),
    R: arm(0.42, 0.1, 0.3, 1.0),
    thigh: [1.48, 1.48],
    knee: [1.46, 1.46],
  };
  if (c.stand) {
    p.y = 0;
    p.z = 0.2;
    p.spine = [0.02 + stoop, 0, 0];
    p.thigh = [0.03, 0.03];
    p.knee = [0.05, 0.05];
    p.L = arm(0.05, 0.09, 0, 0.2);
    p.R = arm(0.05, 0.09, 0, 0.2);
  }
  const clapIn = 0.5 + 0.5 * q; // 1 = 손이 맞닿음
  switch (c.name) {
    case 'sit':
      p.head = [0.03 - stoop + w * 0.03, w2 * 0.06, 0];
      break;
    case 'sit_lean':
      // 팔꿈치를 무릎에 대고 앞으로 숙임
      p.spine = [0.42 + w * 0.015, 0, 0];
      p.chest = [0.2, 0, 0];
      p.head = [-0.48, w * 0.1, 0];
      p.L = arm(1.12, 0.04, 0.45, 0.62);
      p.R = arm(1.12, 0.04, 0.45, 0.62);
      break;
    case 'sit_clap':
    case 'stand_clap': {
      const inn = 0.2 + clapIn * 0.52;
      p.L = arm(0.62 + clapIn * 0.05, 0.1, inn, 1.5);
      p.R = arm(0.62 + clapIn * 0.05, 0.1, inn, 1.5);
      p.spine[0] += 0.04;
      p.head = [0.02 - stoop, w * 0.05, 0];
      break;
    }
    case 'sit_stick':
    case 'stand_stick': {
      // 응원봉을 박자에 맞춰 번갈아 위로 · 몸도 살짝 흔듦
      const a = Math.max(0, w);
      const b = Math.max(0, -w);
      p.R = arm(1.15 + a * 1.25, 0.16, 0.18, 1.35 - a * 0.75);
      p.L = arm(1.15 + b * 1.25, 0.16, 0.18, 1.35 - b * 0.75);
      p.chest = [0.02, w * 0.12, w * 0.06];
      p.spine[2] = w * 0.05;
      p.head = [-0.08 - stoop, -w * 0.1, 0];
      if (c.stand) p.y = Math.abs(w) * 0.03;
      break;
    }
    case 'sit_look': {
      // 옆 사람과 이야기: 고개·어깨를 돌림
      const t = Math.min(1, Math.max(-1, w * 1.8));
      p.head = [0.02 - stoop, t * 0.62, 0.05 * t];
      p.chest = [0.05, t * 0.14, 0];
      p.R = arm(0.5 + Math.max(0, t) * 0.4 * (0.6 + 0.4 * w2), 0.12, 0.25, 1.1);
      break;
    }
    case 'sit_eat': {
      // 가끔 손을 입으로
      const m = Math.pow(Math.max(0, w), 2);
      p.R = arm(0.55 + m * 0.5, 0.12, 0.35 + m * 0.35, 1.15 + m * 1.15);
      p.L = arm(0.6, 0.06, 0.55, 1.2);
      p.head = [0.1 - stoop - m * 0.06, 0, 0];
      break;
    }
    case 'stand':
      p.spine[2] = w * 0.03;
      p.head = [0.02 - stoop, w2 * 0.12, 0];
      p.thigh = [0.03 + w * 0.02, 0.03 - w * 0.02];
      break;
    case 'stand_cheer':
    case 'sit_cheer': {
      p.L = arm(2.65 + w * 0.12, 0.26 + 0.22 * w, 0, 0.35 + 0.2 * q);
      p.R = arm(2.65 - w * 0.12, 0.26 - 0.22 * w, 0, 0.35 - 0.2 * q);
      p.spine = [-0.06, 0, w * 0.05];
      p.head = [-0.16 - stoop, 0, w * 0.05];
      if (c.stand) p.y = Math.max(0, w2) * 0.035;
      break;
    }
    case 'stand_towel': {
      // 오른손 타월을 머리 위에서 돌림 · 왼손은 허리께 주먹
      p.R = arm(2.5 + w * 0.22, 0.32 + q * 0.26, 0, 0.55 + q * 0.18);
      p.L = arm(0.7 + Math.abs(w) * 0.25, 0.14, 0.2, 1.6);
      p.chest = [0, q * 0.1, w * 0.05];
      p.head = [-0.12 - stoop, -0.08, 0];
      break;
    }
    case 'stand_jump': {
      const j = Math.max(0, w);
      const cr = Math.max(0, -w);
      p.y = j * 0.13 - cr * 0.05;
      p.thigh = [0.05 + cr * 0.35, 0.05 + cr * 0.35];
      p.knee = [0.08 + cr * 0.66 + j * 0.2, 0.08 + cr * 0.66 + j * 0.12];
      p.L = arm(2.75 - cr * 0.35, 0.22, 0, 0.2 + cr * 0.5);
      p.R = arm(2.75 - cr * 0.35, 0.22, 0, 0.2 + cr * 0.5);
      p.spine = [-0.04 + cr * 0.12, 0, 0];
      p.head = [-0.18 - stoop, 0, 0];
      break;
    }
    case 'sit_sigh':
      // 머리를 감싸 쥐고 숙임
      p.spine = [0.26 + w * 0.02, 0, 0];
      p.chest = [0.16, 0, 0];
      p.head = [0.24, w * 0.07, 0];
      p.L = arm(1.72, 0.34, 0.34, 2.02);
      p.R = arm(1.72, 0.34, 0.34, 2.02);
      break;
  }
  return p;
}

const E = new THREE.Euler();
const Q1 = new THREE.Quaternion();
const Q2 = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** 자세 → 뼈마다 (기준 자세에서 옮겨 가는) 행렬 */
export function boneMatrices(p: Pose & { stand: boolean }, h: number, out: THREE.Matrix4[]): void {
  const rot: THREE.Quaternion[] = [];
  const euler = (e: [number, number, number]) => new THREE.Quaternion().setFromEuler(E.set(e[0], e[1], e[2]));
  const arm = (a: Arm, side: number) =>
    new THREE.Quaternion().setFromAxisAngle(Z, side * a.out).multiply(Q1.setFromAxisAngle(X, -a.up)).multiply(Q2.setFromAxisAngle(Y, -side * a.inn));
  const bend = (v: number) => new THREE.Quaternion().setFromAxisAngle(X, v);
  rot[BONE.hips] = new THREE.Quaternion();
  rot[BONE.spine] = euler(p.spine);
  rot[BONE.chest] = euler(p.chest);
  rot[BONE.head] = euler(p.head);
  rot[BONE.armL] = arm(p.L, 1);
  rot[BONE.foreL] = bend(-p.L.bend);
  rot[BONE.armR] = arm(p.R, -1);
  rot[BONE.foreR] = bend(-p.R.bend);
  rot[BONE.thighL] = bend(-p.thigh[0]);
  rot[BONE.shinL] = bend(p.knee[0]);
  rot[BONE.thighR] = bend(-p.thigh[1]);
  rot[BONE.shinR] = bend(p.knee[1]);
  const world: THREE.Matrix4[] = [];
  const hipY = p.stand ? 0.93 * h - SEAT_DROP + p.y : p.y;
  for (let i = 0; i < JOINTS.length; i++) {
    const j = JOINTS[i];
    const par = BONE_PARENT[i];
    const local = new THREE.Matrix4();
    if (par < 0) local.compose(new THREE.Vector3(0, hipY, p.z), rot[i], new THREE.Vector3(h, h, h));
    else {
      const pj = JOINTS[par];
      local.compose(new THREE.Vector3(j[0] - pj[0], j[1] - pj[1], j[2] - pj[2]), rot[i], new THREE.Vector3(1, 1, 1));
      local.premultiply(world[par]);
    }
    world[i] = local;
    out[i] = (out[i] ?? new THREE.Matrix4()).copy(local).multiply(new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2]));
  }
}

/** 모든 동작을 정점마다 구움: 가로 = 정점 · 세로 = 동작 × 프레임 · (x, y, z, 법선을 팔면체로 펼쳐 12비트 × 2 로 눌러 담은 값) */
export function bakeVat(b: BodyMesh): Float32Array {
  const n = b.count;
  const data = new Float32Array(n * CLIPS.length * VAT_FRAMES * 4);
  const mats: THREE.Matrix4[] = [];
  const M = new Float32Array(JOINTS.length * 16);
  const { position: P, normal: N, uv, part, boneA, boneB, weight } = b;
  for (let c = 0; c < CLIPS.length; c++) {
    for (let f = 0; f < VAT_FRAMES; f++) {
      const u = f / VAT_FRAMES;
      boneMatrices(poseAt(c, u, b.shape.stoop ?? 0), b.shape.h, mats);
      for (let i = 0; i < mats.length; i++) M.set(mats[i].elements, i * 16);
      let o = (c * VAT_FRAMES + f) * n * 4;
      for (let i = 0; i < n; i++, o += 4) {
        const j = i * 3;
        let x = P[j];
        const y = P[j + 1];
        const z = P[j + 2];
        // 타월은 끝으로 갈수록 펄럭임
        if (part[i] === PART.towel) x += Math.sin(u * Math.PI * 4 + uv[i * 2] * 4) * 0.07 * uv[i * 2];
        const A = boneA[i] * 16;
        const B = boneB[i] * 16;
        const w = weight[i];
        const v = 1 - w;
        const m0 = M[A] * w + M[B] * v;
        const m1 = M[A + 1] * w + M[B + 1] * v;
        const m2 = M[A + 2] * w + M[B + 2] * v;
        const m4 = M[A + 4] * w + M[B + 4] * v;
        const m5 = M[A + 5] * w + M[B + 5] * v;
        const m6 = M[A + 6] * w + M[B + 6] * v;
        const m8 = M[A + 8] * w + M[B + 8] * v;
        const m9 = M[A + 9] * w + M[B + 9] * v;
        const m10 = M[A + 10] * w + M[B + 10] * v;
        data[o] = m0 * x + m4 * y + m8 * z + M[A + 12] * w + M[B + 12] * v;
        data[o + 1] = m1 * x + m5 * y + m9 * z + M[A + 13] * w + M[B + 13] * v;
        data[o + 2] = m2 * x + m6 * y + m10 * z + M[A + 14] * w + M[B + 14] * v;
        const nx = m0 * N[j] + m4 * N[j + 1] + m8 * N[j + 2];
        const ny = m1 * N[j] + m5 * N[j + 1] + m9 * N[j + 2];
        const nz = m2 * N[j] + m6 * N[j + 1] + m10 * N[j + 2];
        const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
        let e = nx / s;
        let g = ny / s;
        if (nz < 0) {
          const q = (1 - Math.abs(g)) * (e >= 0 ? 1 : -1);
          g = (1 - Math.abs(e)) * (g >= 0 ? 1 : -1);
          e = q;
        }
        data[o + 3] = Math.round((e * 0.5 + 0.5) * 4095) * 4096 + Math.round((g * 0.5 + 0.5) * 4095);
      }
    }
  }
  return data;
}
