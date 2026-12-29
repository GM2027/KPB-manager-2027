/**
 * 3D 중계 — 임시(절차적) 야구선수 모델 · 관절 리그 · 애니메이션 클립
 *
 * ⚠ 임시 모델: 외부 GLB 선수 모델이 아직 없어 코드로 생성한 관절형 인체 모델을 사용한다.
 *   관절 이름(hips/spine/chest/neck/head/…)과 클립 이름은 assetRegistry 의 GLB 교체 규약과 같으며,
 *   최종 GLB 모델이 등록되면 같은 클립 이름으로 AnimationMixer 재생을 이어받는다.
 *
 * 좌표: 캐릭터는 +Z 를 바라보며, 캐릭터의 왼쪽 = +X. 팔·다리는 -Y 방향으로 뻗은 상태가 기본 자세.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ClipName } from '../types';

export const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'shoulderL',
  'elbowL',
  'handL',
  'shoulderR',
  'elbowR',
  'handR',
  'thighL',
  'kneeL',
  'footL',
  'thighR',
  'kneeR',
  'footR',
] as const;
export type JointName = (typeof JOINTS)[number];

type Euler3 = [number, number, number];
type Pose = Partial<Record<JointName, Euler3>> & { hipsY?: number };

const HIPS_Y = 0.98;

// ─────────────────────────── Poses ───────────────────────────

const STAND: Pose = {
  shoulderL: [0, 0, 0.12],
  shoulderR: [0, 0, -0.12],
  elbowL: [-0.15, 0, 0],
  elbowR: [-0.15, 0, 0],
};

const READY: Pose = {
  hipsY: 0.84,
  spine: [0.45, 0, 0],
  neck: [-0.35, 0, 0],
  thighL: [-0.55, 0, 0.12],
  thighR: [-0.55, 0, -0.12],
  kneeL: [0.85, 0, 0],
  kneeR: [0.85, 0, 0],
  footL: [-0.3, 0, 0],
  footR: [-0.3, 0, 0],
  shoulderL: [-0.75, 0, 0.25],
  shoulderR: [-0.75, 0, -0.25],
  elbowL: [-0.55, 0, 0],
  elbowR: [-0.55, 0, 0],
};

const SQUAT: Pose = {
  hipsY: 0.5,
  spine: [0.35, 0, 0],
  neck: [-0.3, 0, 0],
  thighL: [-1.45, 0, 0.35],
  thighR: [-1.45, 0, -0.35],
  kneeL: [2.15, 0, 0],
  kneeR: [2.15, 0, 0],
  footL: [-0.6, 0, 0],
  footR: [-0.6, 0, 0],
  shoulderL: [-1.1, 0, 0.2],
  shoulderR: [-0.6, 0, -0.3],
  elbowL: [-0.6, 0, 0],
  elbowR: [-1.2, 0, 0],
};

const UMP: Pose = {
  hipsY: 0.8,
  spine: [0.55, 0, 0],
  neck: [-0.45, 0, 0],
  thighL: [-0.6, 0, 0.25],
  thighR: [-0.6, 0, -0.25],
  kneeL: [1.0, 0, 0],
  kneeR: [1.0, 0, 0],
  footL: [-0.35, 0, 0],
  footR: [-0.35, 0, 0],
  shoulderL: [-0.2, 0, 0.35],
  shoulderR: [-0.2, 0, -0.35],
  elbowL: [-1.4, 0, 0],
  elbowR: [-1.4, 0, 0],
};

// 우타자 기준 (오른손잡이): 타석에서 +X(홈플레이트) 방향을 보고 서지만, 리그는 +Z 를 정면으로 하므로
// 배치 시 캐릭터를 회전시킨다. 여기서는 몸이 +Z(투수 쪽 어깨 = 왼쪽 어깨 +X 방향)를 기준으로 한다.
const BAT_STANCE: Pose = {
  hipsY: 0.92,
  spine: [0.18, 0, 0],
  chest: [0, 0.25, 0],
  neck: [0, -0.9, 0],
  thighL: [-0.25, 0, 0.18],
  thighR: [-0.25, 0, -0.22],
  kneeL: [0.4, 0, 0],
  kneeR: [0.45, 0, 0],
  footL: [-0.15, 0, 0],
  footR: [-0.2, 0, 0],
  shoulderL: [-1.05, 0, -0.55],
  shoulderR: [-0.65, 0, -0.85],
  elbowL: [-1.3, 0, 0],
  elbowR: [-1.75, 0, 0],
  handR: [0.2, 0, 0],
};

const SWING_CONTACT: Pose = {
  hipsY: 0.88,
  spine: [0.25, -0.65, 0],
  chest: [0, -0.55, 0],
  neck: [0.15, 0.35, 0],
  thighL: [-0.55, 0, 0.3],
  thighR: [0.15, 0, -0.25],
  kneeL: [0.25, 0, 0],
  kneeR: [0.75, 0, 0],
  footL: [0.2, 0, 0],
  footR: [-0.5, 0, 0],
  shoulderL: [-1.5, 0, 0.35],
  shoulderR: [-1.25, 0, -0.1],
  elbowL: [-0.15, 0, 0],
  elbowR: [-0.55, 0, 0],
  handR: [0, 0, 0],
};

const SWING_FINISH: Pose = {
  hipsY: 0.9,
  spine: [0.15, -1.25, 0],
  chest: [0, -0.8, 0],
  neck: [0.1, 0.9, 0],
  thighL: [-0.3, 0, 0.25],
  thighR: [0.35, 0, -0.2],
  kneeL: [0.15, 0, 0],
  kneeR: [0.9, 0, 0],
  footL: [0.1, 0, 0],
  footR: [-0.7, 0, 0],
  shoulderL: [-2.4, 0, 1.1],
  shoulderR: [-2.3, 0, 0.4],
  elbowL: [-1.2, 0, 0],
  elbowR: [-1.4, 0, 0],
};

const BUNT: Pose = {
  hipsY: 0.82,
  spine: [0.4, -0.9, 0],
  chest: [0, -0.5, 0],
  neck: [-0.2, 0.9, 0],
  thighL: [-0.6, 0, 0.25],
  thighR: [-0.6, 0, -0.25],
  kneeL: [0.9, 0, 0],
  kneeR: [0.9, 0, 0],
  footL: [-0.3, 0, 0],
  footR: [-0.3, 0, 0],
  shoulderL: [-1.35, 0, 0.1],
  shoulderR: [-1.25, 0, -0.4],
  elbowL: [-0.4, 0, 0],
  elbowR: [-0.7, 0, 0],
};

// 우투수 기준 투구 동작 (오른팔 = R, 디딤발 = 왼발)
const P_SET: Pose = {
  ...STAND,
  shoulderL: [-0.55, 0, 0.35],
  shoulderR: [-0.55, 0, -0.35],
  elbowL: [-1.55, 0, 0],
  elbowR: [-1.55, 0, 0],
  chest: [0, 0.4, 0],
  neck: [0, -0.4, 0],
};
const P_LEG_LIFT: Pose = {
  hipsY: 1.0,
  spine: [-0.05, 0.9, 0],
  chest: [0, 0.35, 0],
  neck: [0, -1.1, 0],
  thighL: [-1.55, 0, 0.1],
  kneeL: [1.9, 0, 0],
  footL: [0.3, 0, 0],
  thighR: [0, 0, -0.05],
  kneeR: [0.15, 0, 0],
  shoulderL: [-0.9, 0, 0.2],
  shoulderR: [-0.9, 0, -0.2],
  elbowL: [-1.6, 0, 0],
  elbowR: [-1.6, 0, 0],
};
const P_STRIDE: Pose = {
  hipsY: 0.86,
  spine: [0.05, 0.75, 0],
  chest: [0, 0.4, 0],
  neck: [0, -1.0, 0],
  thighL: [-1.1, 0, 0.25],
  kneeL: [0.7, 0, 0],
  footL: [-0.2, 0, 0],
  thighR: [0.55, 0, -0.2],
  kneeR: [0.6, 0, 0],
  footR: [-0.2, 0, 0],
  shoulderL: [-1.6, 0, 0.6],
  shoulderR: [0.4, 0, -1.45],
  elbowL: [-0.4, 0, 0],
  elbowR: [-1.7, 0, 0],
};
const P_RELEASE: Pose = {
  hipsY: 0.82,
  spine: [0.65, -0.35, 0],
  chest: [0.2, -0.45, 0],
  neck: [-0.55, 0.4, 0],
  thighL: [-0.85, 0, 0.2],
  kneeL: [0.55, 0, 0],
  footL: [-0.1, 0, 0],
  thighR: [0.7, 0, -0.15],
  kneeR: [0.9, 0, 0],
  footR: [-0.4, 0, 0],
  shoulderL: [-0.4, 0, 0.75],
  shoulderR: [-2.7, 0, -0.35],
  elbowL: [-1.5, 0, 0],
  elbowR: [-0.25, 0, 0],
};
const P_FOLLOW: Pose = {
  hipsY: 0.8,
  spine: [0.95, -0.75, 0],
  chest: [0.2, -0.4, 0],
  neck: [-0.75, 0.5, 0],
  thighL: [-0.9, 0, 0.2],
  kneeL: [0.8, 0, 0],
  thighR: [-0.4, 0, -0.35],
  kneeR: [1.2, 0, 0],
  footR: [0.3, 0, 0],
  shoulderL: [-0.2, 0, 0.6],
  shoulderR: [-0.5, 0, 0.6],
  elbowL: [-1.6, 0, 0],
  elbowR: [-0.6, 0, 0],
};

const RUN_A: Pose = {
  hipsY: 0.95,
  spine: [0.32, 0, 0],
  neck: [-0.25, 0, 0],
  thighL: [-1.05, 0, 0.05],
  kneeL: [0.7, 0, 0],
  thighR: [0.55, 0, -0.05],
  kneeR: [1.5, 0, 0],
  footR: [0.4, 0, 0],
  shoulderL: [0.7, 0, 0.12],
  shoulderR: [-0.95, 0, -0.12],
  elbowL: [-1.4, 0, 0],
  elbowR: [-1.5, 0, 0],
};
const RUN_B: Pose = mirrorPose(RUN_A);

const JOG_A: Pose = {
  hipsY: 0.96,
  spine: [0.15, 0, 0],
  neck: [-0.1, 0, 0],
  thighL: [-0.6, 0, 0.05],
  kneeL: [0.5, 0, 0],
  thighR: [0.35, 0, -0.05],
  kneeR: [0.95, 0, 0],
  shoulderL: [0.45, 0, 0.12],
  shoulderR: [-0.55, 0, -0.12],
  elbowL: [-1.3, 0, 0],
  elbowR: [-1.3, 0, 0],
};
const JOG_B: Pose = mirrorPose(JOG_A);

const WALK_A: Pose = {
  thighL: [-0.38, 0, 0.04],
  kneeL: [0.2, 0, 0],
  thighR: [0.3, 0, -0.04],
  kneeR: [0.45, 0, 0],
  shoulderL: [0.25, 0, 0.12],
  shoulderR: [-0.3, 0, -0.12],
  elbowL: [-0.35, 0, 0],
  elbowR: [-0.35, 0, 0],
};
const WALK_B: Pose = mirrorPose(WALK_A);

const LEAD: Pose = {
  hipsY: 0.86,
  spine: [0.45, 0.9, 0],
  neck: [-0.3, -0.9, 0],
  thighL: [-0.4, 0, 0.45],
  thighR: [-0.4, 0, -0.45],
  kneeL: [0.75, 0, 0],
  kneeR: [0.75, 0, 0],
  footL: [-0.3, 0, -0.2],
  footR: [-0.3, 0, 0.2],
  shoulderL: [-0.4, 0, 0.35],
  shoulderR: [-0.4, 0, -0.35],
  elbowL: [-0.9, 0, 0],
  elbowR: [-0.9, 0, 0],
};

/** 벤트레그 슬라이딩: 몸을 낮추며 들어감 → 앞다리는 뻗고 뒷다리는 접어 깔며 상체를 뒤로 → 한쪽 무릎 → 일어섬 */
const SLIDE_IN: Pose = {
  hipsY: 0.55,
  spine: [-0.3, 0, 0],
  neck: [0.2, 0, 0],
  thighL: [-1.2, 0, 0.05],
  kneeL: [0.6, 0, 0],
  thighR: [-0.8, -0.5, 0],
  kneeR: [1.9, 0, 0],
  shoulderL: [-0.9, 0, 0.5],
  shoulderR: [0.7, 0, -0.5],
  elbowL: [-0.8, 0, 0],
  elbowR: [-0.6, 0, 0],
};
const SLIDE: Pose = {
  hipsY: 0.16,
  spine: [-0.85, 0, 0],
  neck: [0.65, 0, 0],
  thighL: [-1.5, 0, 0.05],
  kneeL: [0.12, 0, 0],
  footL: [-0.2, 0, 0],
  // 넓적다리를 눕혀 정강이가 앞다리 밑으로 들어감 (축: Z 로 눕힌 뒤 Y 로 앞쪽)
  thighR: [0, Math.PI + 0.95, Math.PI / 2],
  kneeR: [2.25, 0, 0],
  shoulderL: [-0.9, 0, 0.55],
  shoulderR: [1.25, 0, -0.45],
  elbowL: [-0.6, 0, 0],
  elbowR: [-0.3, 0, 0],
};
/** 헤드퍼스트 슬라이딩: 몸을 던짐 → 배로 미끄러지며 두 손을 뻗음 → 짚고 일어남 */
const HEAD_IN: Pose = {
  hipsY: 0.6,
  spine: [1.0, 0, 0],
  neck: [-0.6, 0, 0],
  thighL: [0.5, 0, 0.05],
  kneeL: [0.7, 0, 0],
  thighR: [0.95, 0, -0.05],
  kneeR: [0.3, 0, 0],
  footL: [0.7, 0, 0],
  footR: [0.7, 0, 0],
  shoulderL: [-2.1, 0, 0.2],
  shoulderR: [-2.1, 0, -0.2],
  elbowL: [-0.5, 0, 0],
  elbowR: [-0.5, 0, 0],
};
const HEAD: Pose = {
  hipsY: 0.16,
  spine: [1.48, 0, 0],
  neck: [-0.85, 0, 0],
  thighL: [1.5, 0, 0.1],
  kneeL: [0.12, 0, 0],
  thighR: [1.44, 0, -0.12],
  kneeR: [0.3, 0, 0],
  footL: [1.0, 0, 0],
  footR: [1.0, 0, 0],
  shoulderL: [-2.7, 0, 0.12],
  shoulderR: [-2.6, 0, -0.2],
  elbowL: [-0.12, 0, 0],
  elbowR: [-0.2, 0, 0],
};
const HEAD_UP: Pose = {
  hipsY: 0.45,
  spine: [0.95, 0, 0],
  neck: [-0.5, 0, 0],
  thighL: [-0.9, 0, 0.1],
  kneeL: [1.9, 0, 0],
  thighR: [0.2, 0, -0.1],
  kneeR: [1.4, 0, 0],
  footR: [0.5, 0, 0],
  shoulderL: [-1.0, 0, 0.15],
  shoulderR: [-1.0, 0, -0.15],
  elbowL: [-0.2, 0, 0],
  elbowR: [-0.2, 0, 0],
};
const SLIDE_UP: Pose = {
  hipsY: 0.5,
  spine: [0.3, 0, 0],
  neck: [-0.2, 0, 0],
  thighL: [-1.45, 0, 0.1],
  kneeL: [1.5, 0, 0],
  thighR: [0.05, 0, -0.1],
  kneeR: [1.5, 0, 0],
  footR: [0.5, 0, 0],
  shoulderL: [-0.6, 0, 0.3],
  shoulderR: [-0.2, 0, -0.35],
  elbowL: [-0.9, 0, 0],
  elbowR: [-0.7, 0, 0],
};

const GROUND_CATCH: Pose = {
  hipsY: 0.62,
  spine: [1.05, 0, 0],
  neck: [-0.85, 0, 0],
  thighL: [-1.0, 0, 0.45],
  thighR: [-1.0, 0, -0.45],
  kneeL: [1.35, 0, 0],
  kneeR: [1.35, 0, 0],
  footL: [-0.35, 0, 0],
  footR: [-0.35, 0, 0],
  shoulderL: [-0.95, 0, 0.15],
  shoulderR: [-0.85, 0, -0.15],
  elbowL: [-0.15, 0, 0],
  elbowR: [-0.25, 0, 0],
};

// 뜬공: 글러브 낀 팔만 이마 앞으로 올리고 던지는 손은 가슴 앞에서 바로 옮겨 쥘 준비 · 던지는 쪽 발을 반 걸음 뒤에
const FLY_STANCE: Pose = {
  hipsY: 0.94,
  thighL: [-0.4, 0, 0.12],
  kneeL: [0.42, 0, 0],
  footL: [-0.05, 0, 0],
  thighR: [0.1, 0, -0.16],
  kneeR: [0.38, 0, 0],
  footR: [-0.1, 0, 0],
};
const FLY_WAIT: Pose = {
  ...FLY_STANCE,
  spine: [-0.02, 0, 0],
  neck: [-0.35, 0, 0],
  shoulderL: [-1.0, 0, 0.18],
  elbowL: [-1.35, 0, 0],
  shoulderR: [-0.5, 0, -0.15],
  elbowR: [-1.35, 0, 0],
};
const FLY_CATCH: Pose = {
  ...FLY_STANCE,
  spine: [-0.08, 0, 0],
  neck: [-0.45, 0, 0],
  shoulderL: [-1.95, 0, 0.12],
  elbowL: [-0.85, 0, 0],
  shoulderR: [-0.7, 0, -0.08],
  elbowR: [-1.5, 0, 0],
};
/** 잡은 뒤 글러브를 가슴으로 당겨 공을 옮겨 쥠 */
const FLY_GATHER: Pose = {
  ...FLY_STANCE,
  spine: [0.05, -0.15, 0],
  neck: [-0.05, 0.1, 0],
  shoulderL: [-0.75, 0, 0],
  elbowL: [-1.6, 0, 0],
  shoulderR: [-0.6, 0, 0.02],
  elbowR: [-1.65, 0, 0],
};

const THROW_BACK: Pose = {
  hipsY: 0.92,
  spine: [0.05, 0.75, 0],
  neck: [0, -0.8, 0],
  thighL: [-0.7, 0, 0.2],
  kneeL: [0.35, 0, 0],
  thighR: [0.3, 0, -0.2],
  kneeR: [0.45, 0, 0],
  shoulderL: [-1.5, 0, 0.5],
  shoulderR: [0.2, 0, -1.5],
  elbowL: [-0.3, 0, 0],
  elbowR: [-1.6, 0, 0],
};
const THROW_RELEASE: Pose = {
  hipsY: 0.88,
  spine: [0.55, -0.4, 0],
  neck: [-0.5, 0.4, 0],
  thighL: [-0.8, 0, 0.2],
  kneeL: [0.6, 0, 0],
  thighR: [0.5, 0, -0.2],
  kneeR: [0.6, 0, 0],
  shoulderL: [-0.4, 0, 0.6],
  shoulderR: [-2.4, 0, -0.2],
  elbowL: [-1.3, 0, 0],
  elbowR: [-0.3, 0, 0],
};

// 송구 받기: 받을 쪽으로 한 발 내딛고 글러브를 가슴 앞으로 뻗음 → 받은 뒤 품으로 당김
const RECEIVE: Pose = {
  hipsY: 0.86,
  spine: [0.18, -0.2, 0],
  neck: [-0.15, 0.2, 0],
  thighL: [-0.75, 0, 0.1],
  kneeL: [0.7, 0, 0],
  footL: [0.05, 0, 0],
  thighR: [0.4, 0, -0.14],
  kneeR: [0.35, 0, 0],
  footR: [-0.3, 0, 0],
  shoulderL: [-1.45, 0, 0.05],
  elbowL: [-0.3, 0, 0],
  shoulderR: [-0.55, 0, -0.2],
  elbowR: [-1.2, 0, 0],
};
const RECEIVE_IN: Pose = { ...RECEIVE, hipsY: 0.9, spine: [0.1, -0.1, 0], thighL: [-0.55, 0, 0.1], kneeL: [0.55, 0, 0], thighR: [0.2, 0, -0.14], shoulderL: [-0.9, 0, 0.02], elbowL: [-1.35, 0, 0], shoulderR: [-0.7, 0, -0.05], elbowR: [-1.5, 0, 0] };

const TAG: Pose = { ...GROUND_CATCH, shoulderL: [-1.25, 0, 0.1], spine: [0.9, 0.3, 0] };

const CELEBRATE_A: Pose = {
  shoulderL: [-2.9, 0, 0.35],
  shoulderR: [-2.9, 0, -0.35],
  elbowL: [-0.2, 0, 0],
  elbowR: [-0.2, 0, 0],
  neck: [0.25, 0, 0],
};
const CELEBRATE_B: Pose = { ...CELEBRATE_A, hipsY: 1.05, thighL: [-0.3, 0, 0], kneeL: [0.6, 0, 0] };

// ── 우승 세레머니 ──
const clap = (o: number): Pose => ({ ...STAND, neck: [-0.08, 0, 0], shoulderL: [-0.95, 0, -0.12 + o * 0.3], shoulderR: [-0.95, 0, 0.12 - o * 0.3], elbowL: [-1.15, 0, 0], elbowR: [-1.15, 0, 0] });
const CHEER_UP: Pose = { ...STAND, spine: [-0.06, 0.1, 0], neck: [-0.15, 0, 0], shoulderR: [-2.75, 0, -0.2], elbowR: [-0.25, 0, 0], shoulderL: [-0.35, 0, 0.25], elbowL: [-1.3, 0, 0] };
const CHEER_DOWN: Pose = { ...CHEER_UP, hipsY: 0.95, spine: [0.08, 0, 0], neck: [-0.05, 0, 0], shoulderR: [-2.1, 0, -0.3], elbowR: [-1.5, 0, 0], thighL: [-0.24, 0, 0.05], thighR: [-0.24, 0, -0.05], kneeL: [0.45, 0, 0], kneeR: [0.45, 0, 0], footL: [-0.21, 0, 0], footR: [-0.21, 0, 0] };
const SPRAY_A: Pose = { ...STAND, spine: [-0.1, 0, 0], neck: [-0.1, 0, 0], shoulderR: [-2.2, 0, 0.05], elbowR: [-0.65, 0, 0], shoulderL: [-2.35, 0, 0.3], elbowL: [-0.5, 0, 0] };
const SPRAY_B: Pose = { ...SPRAY_A, hipsY: 0.96, shoulderR: [-2.45, 0, 0.05], elbowR: [-0.35, 0, 0], shoulderL: [-2.1, 0, 0.35], elbowL: [-0.8, 0, 0], thighL: [-0.2, 0, 0.06], thighR: [-0.2, 0, -0.06], kneeL: [0.38, 0, 0], kneeR: [0.38, 0, 0], footL: [-0.18, 0, 0], footR: [-0.18, 0, 0] };
const WIDE_LEGS: Pose = { ...STAND, hipsY: 0.95, thighL: [-0.1, 0, 0.2], thighR: [-0.1, 0, -0.2], kneeL: [0.2, 0, 0], kneeR: [0.2, 0, 0], footL: [-0.1, 0, -0.2], footR: [-0.1, 0, 0.2] };
const TROPHY_HOLD: Pose = { ...STAND, spine: [-0.05, 0, 0], neck: [0.12, 0, 0], shoulderL: [-0.55, 0, 0.12], shoulderR: [-0.55, 0, -0.12], elbowL: [-1.2, 0, 0], elbowR: [-1.2, 0, 0] };
const TROPHY_UP: Pose = { ...WIDE_LEGS, hipsY: 0.97, spine: [-0.1, 0, 0], neck: [-0.35, 0, 0], shoulderL: [-2.8, 0, 0.1], shoulderR: [-2.8, 0, -0.1], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0] };

const UMP_CALL: Pose = {
  ...STAND,
  spine: [0.05, 0.5, 0],
  neck: [0, -0.4, 0],
  shoulderR: [-1.55, 0, -1.25],
  elbowR: [-1.8, 0, 0],
  shoulderL: [-0.3, 0, 0.2],
  elbowL: [-1.2, 0, 0],
};

// ── 걷기·가벼운 뛰기: 왼발 디딤 → 체중 싣기 → 오른발 지나감, 나머지 반 바퀴는 좌우 반전
const WALK_HIT: Pose = { hipsY: 0.955, spine: [0.04, 0.1, 0], neck: [0, -0.08, 0], thighL: [-0.42, 0, 0.03], kneeL: [0.06, 0, 0], footL: [0.16, 0, 0], thighR: [0.32, 0, -0.03], kneeR: [0.32, 0, 0], footR: [-0.22, 0, 0], shoulderL: [0.32, 0, 0.1], elbowL: [-0.22, 0, 0], shoulderR: [-0.34, 0, -0.08], elbowR: [-0.42, 0, 0] };
const WALK_LOAD: Pose = { ...WALK_HIT, hipsY: 0.955, spine: [0.05, 0.07, 0], thighL: [-0.3, 0, 0.03], kneeL: [0.24, 0, 0], footL: [0.06, 0, 0], thighR: [0.18, 0, -0.03], kneeR: [0.75, 0, 0], footR: [0.1, 0, 0], shoulderL: [0.24, 0, 0.1], shoulderR: [-0.24, 0, -0.08] };
const WALK_PASS: Pose = { hipsY: 0.985, spine: [0.03, 0, 0], neck: [0, 0, 0], thighL: [0.0, 0, 0.03], kneeL: [0.06, 0, 0], footL: [-0.06, 0, 0], thighR: [-0.3, 0, -0.03], kneeR: [0.86, 0, 0], footR: [-0.1, 0, 0], shoulderL: [0.0, 0, 0.1], elbowL: [-0.3, 0, 0], shoulderR: [0.0, 0, -0.1], elbowR: [-0.3, 0, 0] };
const JOG_HIT: Pose = { hipsY: 0.92, spine: [0.13, 0.16, 0], neck: [-0.08, -0.12, 0], thighL: [-0.58, 0, 0.03], kneeL: [0.38, 0, 0], footL: [0.12, 0, 0], thighR: [0.22, 0, -0.03], kneeR: [1.05, 0, 0], footR: [0.3, 0, 0], shoulderL: [0.5, 0, 0.14], elbowL: [-1.45, 0, 0], shoulderR: [-0.45, 0, -0.1], elbowR: [-1.6, 0, 0] };
const JOG_MID: Pose = { hipsY: 0.9, spine: [0.16, 0.02, 0], neck: [-0.1, 0, 0], thighL: [-0.22, 0, 0.03], kneeL: [0.6, 0, 0], footL: [-0.36, 0, 0], thighR: [-0.12, 0, -0.03], kneeR: [1.5, 0, 0], footR: [0.35, 0, 0], shoulderL: [0.1, 0, 0.14], elbowL: [-1.5, 0, 0], shoulderR: [0.0, 0, -0.12], elbowR: [-1.5, 0, 0] };
const JOG_OFF: Pose = { hipsY: 0.97, spine: [0.13, -0.15, 0], neck: [-0.08, 0.12, 0], thighL: [0.4, 0, 0.03], kneeL: [0.22, 0, 0], footL: [0.4, 0, 0], thighR: [-0.72, 0, -0.03], kneeR: [1.0, 0, 0], footR: [0.1, 0, 0], shoulderL: [-0.42, 0, 0.1], elbowL: [-1.6, 0, 0], shoulderR: [0.48, 0, -0.14], elbowR: [-1.45, 0, 0] };
/** 반 바퀴 자세 목록 → 한 바퀴 */
function gait(T: number, half: [number, Pose][]): [number, Pose][] {
  return [...half.map(([u, p]): [number, Pose] => [u * T, p]), ...half.map(([u, p]): [number, Pose] => [(u + 0.5) * T, mirrorPose(p)]), [T, half[0][1]]];
}

// ── 몸에 맞는 공: 포수 쪽으로 돌아서며 웅크림 → 맞은 팔을 감싸고 숙임 → 몸을 폄
const HBP_TURN: Pose = { ...BAT_STANCE, hipsY: 0.88, spine: [0.42, -0.55, 0], chest: [0.1, -0.35, 0], neck: [0.25, -0.2, 0], thighL: [-0.65, 0, 0.05], kneeL: [0.95, 0, 0], footL: [-0.1, 0, 0], kneeR: [0.6, 0, 0], shoulderL: [-0.9, 0, -0.35], elbowL: [-1.7, 0, 0], shoulderR: [-0.8, 0, -0.25], elbowR: [-1.8, 0, 0] };
const HBP_HURT: Pose = { ...STAND, hipsY: 0.89, spine: [0.5, -0.2, 0], neck: [0.2, 0, 0], thighL: [-0.4, 0, 0.12], kneeL: [0.6, 0, 0], footL: [-0.2, 0, 0], thighR: [-0.35, 0, -0.14], kneeR: [0.6, 0, 0], footR: [-0.25, 0, 0], shoulderL: [-0.35, 0, 0.1], elbowL: [-1.25, 0, 0], shoulderR: [-0.75, 0, 0.35], elbowR: [-1.75, 0, 0] };

// ── 심판 판정 (맨팔 = 오른팔)
/** 루심 준비: 다리를 벌리고 두 손을 무릎에 */
const UMP_READY: Pose = {
  hipsY: 0.86,
  spine: [0.62, 0, 0],
  neck: [-0.5, 0, 0],
  thighL: [-0.62, 0, 0.2],
  thighR: [-0.62, 0, -0.2],
  kneeL: [0.8, 0, 0],
  kneeR: [0.8, 0, 0],
  footL: [-0.18, 0, 0],
  footR: [-0.18, 0, 0],
  shoulderL: [-0.78, 0, 0.16],
  shoulderR: [-0.78, 0, -0.16],
  elbowL: [-0.32, 0, 0],
  elbowR: [-0.32, 0, 0],
};
const LEGS_WIDE: Pose = { hipsY: 0.95, thighL: [-0.12, 0, 0.18], thighR: [-0.12, 0, -0.18], kneeL: [0.22, 0, 0], kneeR: [0.22, 0, 0], footL: [-0.1, 0, 0], footR: [-0.1, 0, 0] };
/** 아웃: 주먹을 귀 옆까지 들었다가 앞으로 내려침 */
const OUT_UP: Pose = { ...LEGS_WIDE, spine: [-0.05, -0.25, 0], neck: [0, 0.2, 0], shoulderR: [-1.7, 0, -0.75], elbowR: [-1.75, 0, 0], shoulderL: [-0.25, 0, 0.2], elbowL: [-0.9, 0, 0] };
const OUT_DOWN: Pose = { ...LEGS_WIDE, hipsY: 0.92, spine: [0.22, 0.2, 0], neck: [-0.15, -0.15, 0], shoulderR: [-1.25, 0, -0.15], elbowR: [-1.35, 0, 0], shoulderL: [-0.2, 0, 0.22], elbowL: [-1, 0, 0] };
/** 삼진: 옆으로 비켜서며 팔을 당겨 끝까지 휘두름 */
const PUNCH_BACK: Pose = { ...LEGS_WIDE, hipsY: 0.9, spine: [0.1, 0.35, 0], neck: [0, -0.3, 0], shoulderR: [-1.4, 0, 0.1], elbowR: [-0.5, 0, 0], shoulderL: [-0.3, 0, 0.2], elbowL: [-1.1, 0, 0] };
const PUNCH_PULL: Pose = { ...LEGS_WIDE, hipsY: 0.88, spine: [0.12, -0.6, 0], neck: [-0.05, 0.5, 0], shoulderR: [-0.6, 0, -0.95], elbowR: [-2, 0, 0], shoulderL: [-0.7, 0, 0.1], elbowL: [-1.3, 0, 0] };
/** 세이프: 가슴 앞에서 두 팔을 모았다가 양옆으로 쭉 */
const SAFE_IN: Pose = { ...LEGS_WIDE, hipsY: 0.9, spine: [0.3, 0, 0], neck: [-0.25, 0, 0], shoulderL: [-1.35, 0, -0.25], shoulderR: [-1.35, 0, 0.25], elbowL: [-0.9, 0, 0], elbowR: [-0.9, 0, 0] };
const SAFE_OUT: Pose = { ...LEGS_WIDE, hipsY: 0.9, spine: [0.22, 0, 0], neck: [-0.2, 0, 0], shoulderL: [-0.12, 0, 1.45], shoulderR: [-0.12, 0, -1.45], elbowL: [-0.06, 0, 0], elbowR: [-0.06, 0, 0] };
/** 파울·타임: 두 팔을 머리 위로 */
const ARMS_UP: Pose = { ...STAND, spine: [-0.04, 0, 0], neck: [0.05, 0, 0], shoulderL: [-0.25, 0, 2.55], shoulderR: [-0.25, 0, -2.55], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0] };
/** 페어: 페어 지역을 팔로 가리킴 */
const FAIR_POINT: Pose = { ...LEGS_WIDE, spine: [0.15, 0.15, 0], shoulderR: [-1.4, 0, -0.1], elbowR: [-0.08, 0, 0], shoulderL: [-0.1, 0, 0.18], elbowL: [-0.4, 0, 0] };
/** 볼넷: 1루 쪽을 가리킴 (주심의 오른쪽) */
const WALK_POINT: Pose = { ...STAND, spine: [0.04, -0.15, 0], neck: [0, -0.25, 0], shoulderR: [-0.35, 0, -1.4], elbowR: [-0.1, 0, 0] };
/** 홈런: 오른팔을 들어 손을 크게 돌림 */
const homerSwirl = (a: number): Pose => ({ ...STAND, neck: [-0.15, 0, 0], shoulderR: [-2.75 + 0.2 * Math.sin(a), 0, -0.3 - 0.2 * Math.cos(a)], elbowR: [-0.4 + 0.18 * Math.sin(a), 0, 0] });

function mirrorPose(p: Pose): Pose {
  const out: Pose = {};
  if (p.hipsY !== undefined) out.hipsY = p.hipsY;
  const swap = (n: string) => (n.endsWith('L') ? `${n.slice(0, -1)}R` : n.endsWith('R') ? `${n.slice(0, -1)}L` : n);
  for (const j of JOINTS) {
    const e = p[j];
    if (!e) continue;
    const target = swap(j) as JointName;
    // 좌우 반전: Y·Z 회전 부호 반전
    out[target] = [e[0], -e[1], -e[2]];
  }
  return out;
}

// ─────────────────────────── Clips ───────────────────────────

interface ClipDef {
  frames: [number, Pose][];
  loop: boolean;
}

const CLIP_DEFS: Record<ClipName, ClipDef> = {
  idle: { frames: [[0, STAND], [1.2, { ...STAND, spine: [0.04, 0, 0] }], [2.4, STAND]], loop: true },
  field_ready: { frames: [[0, READY], [0.8, { ...READY, hipsY: 0.82 }], [1.6, READY]], loop: true },
  catcher_squat: { frames: [[0, SQUAT], [1.5, { ...SQUAT, hipsY: 0.52 }], [3, SQUAT]], loop: true },
  umpire_stance: { frames: [[0, UMP], [2, { ...UMP, hipsY: 0.81 }], [4, UMP]], loop: true },
  hit_by_pitch: { frames: [[0, BAT_STANCE], [0.22, HBP_TURN], [0.4, HBP_TURN], [0.85, HBP_HURT], [1.35, HBP_HURT], [1.9, STAND]], loop: false },
  umpire_ready: { frames: [[0, UMP_READY], [2, { ...UMP_READY, hipsY: 0.87 }], [4, UMP_READY]], loop: true },
  umpire_punch: { frames: [[0, UMP], [0.24, PUNCH_BACK], [0.46, PUNCH_PULL], [0.85, PUNCH_PULL], [1.3, STAND]], loop: false },
  umpire_out: { frames: [[0, STAND], [0.24, OUT_UP], [0.4, OUT_DOWN], [0.8, OUT_DOWN], [1.25, STAND]], loop: false },
  umpire_safe: { frames: [[0, STAND], [0.2, SAFE_IN], [0.4, SAFE_OUT], [0.95, SAFE_OUT], [1.4, STAND]], loop: false },
  umpire_foul: { frames: [[0, STAND], [0.32, ARMS_UP], [0.95, ARMS_UP], [1.4, STAND]], loop: false },
  umpire_fair: { frames: [[0, STAND], [0.26, FAIR_POINT], [0.9, FAIR_POINT], [1.35, STAND]], loop: false },
  umpire_walk: { frames: [[0, STAND], [0.35, WALK_POINT], [0.9, WALK_POINT], [1.4, STAND]], loop: false },
  umpire_homer: { frames: [[0, STAND], ...Array.from({ length: 13 }, (_, i): [number, Pose] => [0.35 + i * 0.13, homerSwirl((i * Math.PI) / 2)]), [2.4, STAND]], loop: false },
  umpire_call: { frames: [[0, UMP], [0.25, STAND], [0.45, UMP_CALL], [1.0, UMP_CALL]], loop: false },
  pitch_set: { frames: [[0, P_SET], [1.5, { ...P_SET, neck: [0, -0.55, 0] }], [3, P_SET]], loop: true },
  pitch_windup: {
    frames: [
      [0, P_SET],
      [0.45, { ...P_SET, shoulderL: [-2.6, 0, 0.2], shoulderR: [-2.6, 0, -0.2], elbowL: [-0.6, 0, 0], elbowR: [-0.6, 0, 0] }],
      [0.85, P_LEG_LIFT],
      [1.25, P_STRIDE],
      [1.5, P_RELEASE],
      [1.75, P_FOLLOW],
    ],
    loop: false,
  },
  pitch_stretch: {
    frames: [
      [0, P_SET],
      [0.4, P_LEG_LIFT],
      [0.78, P_STRIDE],
      [1.0, P_RELEASE],
      [1.25, P_FOLLOW],
    ],
    loop: false,
  },
  pitch_follow: { frames: [[0, P_FOLLOW], [0.5, P_FOLLOW], [1.0, READY]], loop: false },
  pickoff: { frames: [[0, P_SET], [0.3, THROW_BACK], [0.5, THROW_RELEASE], [0.9, STAND]], loop: false },
  bat_stance: {
    frames: [[0, BAT_STANCE], [0.7, { ...BAT_STANCE, shoulderR: [-0.7, 0, -0.9], handR: [0.35, 0, 0] }], [1.4, BAT_STANCE]],
    loop: true,
  },
  swing: { frames: [[0, BAT_STANCE], [0.25, { ...BAT_STANCE, hipsY: 0.9, thighL: [-0.25, 0, 0.12], spine: [0.16, 0.12, 0] }], [0.52, { ...BAT_STANCE, thighL: [-0.5, 0, 0.25] }], [0.61, SWING_CONTACT], [0.78, SWING_FINISH], [1.4, SWING_FINISH]], loop: false },
  swing_miss: { frames: [[0, BAT_STANCE], [0.25, { ...BAT_STANCE, hipsY: 0.9, thighL: [-0.25, 0, 0.12], spine: [0.16, 0.12, 0] }], [0.52, { ...BAT_STANCE, thighL: [-0.5, 0, 0.25] }], [0.61, SWING_CONTACT], [0.78, SWING_FINISH], [1.4, SWING_FINISH]], loop: false },
  check_swing: { frames: [[0, BAT_STANCE], [0.15, { ...SWING_CONTACT, spine: [0.22, -0.25, 0], chest: [0, -0.2, 0] }], [0.45, BAT_STANCE]], loop: false },
  bunt: { frames: [[0, BAT_STANCE], [0.35, BUNT], [1.6, BUNT]], loop: false },
  run: { frames: [[0, RUN_A], [0.17, RUN_B], [0.34, RUN_A]], loop: true },
  jog: { frames: gait(0.74, [[0, JOG_HIT], [0.16, JOG_MID], [0.36, JOG_OFF]]), loop: true },
  walk: { frames: gait(1.04, [[0, WALK_HIT], [0.12, WALK_LOAD], [0.27, WALK_PASS]]), loop: true },
  slide: { frames: [[0, RUN_A], [0.14, SLIDE_IN], [0.34, SLIDE], [0.95, SLIDE], [1.35, SLIDE_UP], [1.8, STAND]], loop: false },
  slide_head: { frames: [[0, RUN_A], [0.16, HEAD_IN], [0.36, HEAD], [0.95, HEAD], [1.3, HEAD_UP], [1.6, SLIDE_UP], [1.95, STAND]], loop: false },
  lead: { frames: [[0, LEAD], [0.9, { ...LEAD, hipsY: 0.84 }], [1.8, LEAD]], loop: true },
  catch_ground: { frames: [[0, READY], [0.18, GROUND_CATCH], [0.7, GROUND_CATCH]], loop: false },
  catch_throw: { frames: [[0, READY], [0.34, RECEIVE], [0.46, RECEIVE], [0.75, RECEIVE_IN], [1.3, { ...STAND, elbowL: [-0.9, 0, 0], shoulderL: [-0.3, 0, 0.1] }]], loop: false },
  catch_fly: { frames: [[0, STAND], [0.14, FLY_WAIT], [0.4, FLY_CATCH], [0.52, FLY_CATCH], [0.85, FLY_GATHER], [1.2, FLY_GATHER]], loop: false },
  throw: { frames: [[0, READY], [0.12, THROW_BACK], [0.3, THROW_RELEASE], [0.7, { ...THROW_RELEASE, spine: [0.3, -0.3, 0] }]], loop: false },
  tag: { frames: [[0, READY], [0.2, TAG], [0.9, TAG]], loop: false },
  clap: { frames: [[0, clap(1)], [0.17, clap(0)], [0.44, clap(1)]], loop: true },
  cheer: { frames: [[0, CHEER_DOWN], [0.26, CHEER_UP], [0.42, CHEER_UP], [0.78, CHEER_DOWN]], loop: true },
  spray: { frames: [[0, SPRAY_A], [0.22, SPRAY_B], [0.44, SPRAY_A]], loop: true },
  trophy_hold: { frames: [[0, TROPHY_HOLD], [0.9, { ...TROPHY_HOLD, spine: [-0.02, 0, 0] }], [1.8, TROPHY_HOLD]], loop: true },
  trophy_lift: { frames: [[0, TROPHY_UP], [0.36, { ...TROPHY_UP, hipsY: 0.94, kneeL: [0.32, 0, 0], kneeR: [0.32, 0, 0], thighL: [-0.16, 0, 0.2], thighR: [-0.16, 0, -0.2] }], [0.72, TROPHY_UP]], loop: true },
  celebrate: { frames: [[0, CELEBRATE_A], [0.25, CELEBRATE_B], [0.5, CELEBRATE_A]], loop: true },
};

export function isLoopingClip(name: ClipName): boolean {
  return CLIP_DEFS[name]?.loop ?? true;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

/**
 * 자세 사이를 초당 30장으로 채움: 중간 자세에서 멈췄다 가지 않고 속도가 이어지며, 자세를 지나쳐 흔들리지도 않음 (단조 3차 보간).
 * 반복 동작은 끝과 처음의 속도도 맞춤.
 */
export function smoothFrames(def: { frames: [number, Pose][]; loop: boolean }): [number, Pose][] {
  const F = def.frames;
  const n = F.length;
  if (n < 2) return F;
  const end = F[n - 1][0];
  const times = [...new Set([...F.map((f) => f[0]), ...Array.from({ length: Math.floor(end * 30) + 1 }, (_, i) => i / 30)])].filter((t) => t <= end).sort((a, b) => a - b);
  const curve = (v: number[]) => {
    const d = v.slice(1).map((x, i) => (x - v[i]) / (F[i + 1][0] - F[i][0]));
    const slope = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    const m = v.map((_, i) => (i > 0 && i < n - 1 ? slope(d[i - 1], d[i]) : def.loop ? slope(d[n - 2], d[0]) : 0));
    return (t: number) => {
      let i = 0;
      while (i < n - 2 && t > F[i + 1][0]) i++;
      const h = F[i + 1][0] - F[i][0];
      const u = (t - F[i][0]) / h;
      const u2 = u * u;
      const u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * v[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  };
  const joints = JOINTS.filter((j) => F.some(([, p]) => p[j]));
  const rot = joints.map((j) => ([0, 1, 2] as const).map((k) => curve(F.map(([, p]) => p[j]?.[k] ?? 0))));
  const hips = curve(F.map(([, p]) => p.hipsY ?? HIPS_Y));
  return times.map((t) => {
    const pose: Pose = { hipsY: hips(t) };
    joints.forEach((j, a) => (pose[j] = [rot[a][0](t), rot[a][1](t), rot[a][2](t)]));
    return [t, pose];
  });
}

let cachedClips: Map<ClipName, THREE.AnimationClip> | null = null;

/** 모든 관절을 포함하는 AnimationClip 생성 (crossFade 시 관절이 튀지 않도록) */
export function getRigClips(): Map<ClipName, THREE.AnimationClip> {
  if (cachedClips) return cachedClips;
  const out = new Map<ClipName, THREE.AnimationClip>();
  for (const [name, def] of Object.entries(CLIP_DEFS) as [ClipName, ClipDef][]) {
    const frames = smoothFrames(def);
    const times = frames.map((f) => f[0]);
    const tracks: THREE.KeyframeTrack[] = [];
    for (const j of JOINTS) {
      const values: number[] = [];
      for (const [, pose] of frames) {
        const e = pose[j] ?? [0, 0, 0];
        _e.set(e[0], e[1], e[2], 'YXZ');
        _q.setFromEuler(_e);
        values.push(_q.x, _q.y, _q.z, _q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${j}.quaternion`, times, values));
    }
    const hy: number[] = [];
    for (const [, pose] of frames) hy.push(0, pose.hipsY ?? HIPS_Y, 0);
    tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, hy));
    out.set(name, new THREE.AnimationClip(name, times[times.length - 1], tracks));
  }
  cachedClips = out;
  return out;
}

// ─────────────────────────── Model ───────────────────────────

export interface FigureLook {
  jersey: string;
  trim: string;
  pants: string;
  cap: string;
  skin: string;
  number: number | null;
  name: string;
  kind: 'player' | 'catcher' | 'umpire';
  /** 타자·주자 헬멧 */
  helmet: boolean;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();
const texCache = new Map<string, THREE.Texture>();

function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

function mat(color: string, opts?: { rough?: number; metal?: number; emissive?: string }): THREE.Material {
  const key = `${color}|${opts?.rough ?? 0.75}|${opts?.metal ?? 0}|${opts?.emissive ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    const params: THREE.MeshStandardMaterialParameters = {
      color,
      roughness: opts?.rough ?? 0.75,
      metalness: opts?.metal ?? 0,
    };
    if (opts?.emissive) params.emissive = new THREE.Color(opts.emissive);
    m = new THREE.MeshStandardMaterial(params);
    matCache.set(key, m);
  }
  return m;
}

function numberTexture(num: number | null, name: string, fg: string, bg: string): THREE.Texture {
  const key = `${num}|${name}|${fg}|${bg}`;
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(name.slice(0, 5), 64, 30);
  ctx.font = 'bold 78px sans-serif';
  ctx.fillText(num === null ? '' : String(num), 64, 112);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

/** 몸통 단면 (lathe 프로파일: [반지름, 높이]) */
function lathe(points: [number, number][], segs = 14): THREE.BufferGeometry {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

function limb(radiusTop: number, radiusBottom: number, length: number): THREE.BufferGeometry {
  // 끝이 둥근 테이퍼 사지 (아래로 뻗음)
  const g = lathe(
    [
      [0, 0],
      [radiusTop * 0.7, -radiusTop * 0.25],
      [radiusTop, -radiusTop * 0.7],
      [(radiusTop + radiusBottom) / 2 + 0.006, -length * 0.45],
      [radiusBottom, -length + radiusBottom * 0.7],
      [radiusBottom * 0.65, -length - radiusBottom * 0.1],
      [0, -length - radiusBottom * 0.35],
    ].map(([r, y]) => [r, y + 0]) as [number, number][],
    10
  );
  return g;
}

interface PendingPart {
  parent: THREE.Object3D;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  local: THREE.Matrix4;
}
let pendingParts: PendingPart[] | null = null;

/**
 * 관절에 붙는 신체 파트. 리그 생성 중(pendingParts 활성)에는 모았다가 재질별 SkinnedMesh 하나로 병합해
 * 선수 1명당 드로우콜을 재질 수(약 7개)로 줄인다. 그 외에는 일반 Mesh 로 부착.
 */
function addMesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, pos?: Euler3, rot?: Euler3, scale?: Euler3): THREE.Object3D {
  const holder = new THREE.Object3D();
  if (pos) holder.position.set(pos[0], pos[1], pos[2]);
  if (rot) holder.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) holder.scale.set(scale[0], scale[1], scale[2]);
  holder.updateMatrix();
  if (pendingParts && parent instanceof THREE.Bone) {
    pendingParts.push({ parent, geometry: g, material: m, local: holder.matrix.clone() });
    return holder;
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(holder.position);
  mesh.rotation.copy(holder.rotation);
  mesh.scale.copy(holder.scale);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** 모아 둔 파트를 재질별로 병합해 강체 스키닝(관절 1개 가중치 1) SkinnedMesh 생성 */
function bakeSkinnedParts(rootSpace: THREE.Object3D, bones: THREE.Bone[], parts: PendingPart[]): THREE.SkinnedMesh[] {
  rootSpace.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootSpace.matrixWorld).invert();
  const byMat = new Map<THREE.Material, { geos: THREE.BufferGeometry[] }>();
  for (const p of parts) {
    const boneIndex = bones.indexOf(p.parent as THREE.Bone);
    const g = (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone()) as THREE.BufferGeometry;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const m = new THREE.Matrix4().multiplyMatrices(rootInv, p.parent.matrixWorld).multiply(p.local);
    g.applyMatrix4(m);
    const n = g.getAttribute('position').count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = Math.max(0, boneIndex);
      sw[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const entry = byMat.get(p.material) ?? { geos: [] };
    entry.geos.push(g);
    byMat.set(p.material, entry);
  }
  const skeleton = new THREE.Skeleton(bones);
  const meshes: THREE.SkinnedMesh[] = [];
  for (const [material, { geos }] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const sm = new THREE.SkinnedMesh(merged, material);
    sm.castShadow = true;
    sm.frustumCulled = false;
    rootSpace.add(sm);
    sm.bind(skeleton);
    meshes.push(sm);
  }
  return meshes;
}

/** 관절 배치 (부모, 부모 기준 위치) — 절차 모델과 GLB 리타깃 원본이 함께 사용 */
export const JOINT_LAYOUT: Record<JointName, [JointName | null, Euler3]> = {
  hips: [null, [0, HIPS_Y, 0]],
  spine: ['hips', [0, 0.08, 0]],
  chest: ['spine', [0, 0.2, 0]],
  neck: ['chest', [0, 0.26, 0]],
  head: ['neck', [0, 0.1, 0]],
  shoulderL: ['chest', [0.2, 0.2, 0]],
  elbowL: ['shoulderL', [0, -0.29, 0]],
  handL: ['elbowL', [0, -0.26, 0]],
  shoulderR: ['chest', [-0.2, 0.2, 0]],
  elbowR: ['shoulderR', [0, -0.29, 0]],
  handR: ['elbowR', [0, -0.26, 0]],
  thighL: ['hips', [0.1, -0.04, 0]],
  kneeL: ['thighL', [0, -0.45, 0]],
  footL: ['kneeL', [0, -0.44, 0]],
  thighR: ['hips', [-0.1, -0.04, 0]],
  kneeR: ['thighR', [0, -0.45, 0]],
  footR: ['kneeR', [0, -0.44, 0]],
};

/** 메시 없는 관절 뼈대만 생성 (GLB 리타깃 원본용) */
export function buildJointRig(): { root: THREE.Group; joints: Record<JointName, THREE.Object3D> } {
  const root = new THREE.Group();
  const joints = {} as Record<JointName, THREE.Object3D>;
  for (const name of JOINTS) {
    const [parent, pos] = JOINT_LAYOUT[name];
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(pos[0], pos[1], pos[2]);
    (parent ? joints[parent] : root).add(o);
    joints[name] = o;
  }
  return { root, joints };
}

export interface BuiltFigure {
  root: THREE.Group;
  /** 좌우 반전 그룹 (좌투·좌타) */
  mirror: THREE.Group;
  joints: Record<JointName, THREE.Object3D>;
  bat: THREE.Object3D;
  glove: THREE.Object3D | null;
  numberPlate: THREE.Mesh;
  /** 이 선수 전용 GPU 자원 (병합 지오메트리) — 해제 대상 */
  ownedGeometries: THREE.BufferGeometry[];
}

/**
 * 관절형 인체 모델 생성.
 * 키 약 1.83m, 머리·목·몸통·골반·상완·전완·손·대퇴·하퇴·발 17관절.
 */
export function buildFigure(look: FigureLook): BuiltFigure {
  const root = new THREE.Group();
  const mirror = new THREE.Group();
  root.add(mirror);
  const J = {} as Record<JointName, THREE.Object3D>;
  const bones: THREE.Bone[] = [];
  pendingParts = [];
  const mk = (name: JointName, parent: THREE.Object3D, pos: Euler3) => {
    const o = new THREE.Bone();
    bones.push(o);
    o.name = name;
    o.position.set(pos[0], pos[1], pos[2]);
    parent.add(o);
    J[name] = o;
    return o;
  };
  const L = JOINT_LAYOUT;
  const hips = mk('hips', mirror, L.hips[1]);
  const spine = mk('spine', hips, L.spine[1]);
  const chest = mk('chest', spine, L.chest[1]);
  const neck = mk('neck', chest, L.neck[1]);
  const head = mk('head', neck, L.head[1]);
  const shL = mk('shoulderL', chest, L.shoulderL[1]);
  const elL = mk('elbowL', shL, L.elbowL[1]);
  const haL = mk('handL', elL, L.handL[1]);
  const shR = mk('shoulderR', chest, L.shoulderR[1]);
  const elR = mk('elbowR', shR, L.elbowR[1]);
  const haR = mk('handR', elR, L.handR[1]);
  const thL = mk('thighL', hips, L.thighL[1]);
  const knL = mk('kneeL', thL, L.kneeL[1]);
  const ftL = mk('footL', knL, L.footL[1]);
  const thR = mk('thighR', hips, L.thighR[1]);
  const knR = mk('kneeR', thR, L.kneeR[1]);
  const ftR = mk('footR', knR, L.footR[1]);

  const jersey = mat(look.jersey, { rough: 0.85 });
  const trim = mat(look.trim, { rough: 0.7 });
  const pants = mat(look.pants, { rough: 0.85 });
  const skin = mat(look.skin, { rough: 0.6 });
  const capM = mat(look.cap, { rough: 0.55 });
  const black = mat('#1a1a1a', { rough: 0.5 });
  const leather = mat('#7a4a22', { rough: 0.6 });

  // 몸통 (상의) — 가슴이 넓고 허리가 좁은 실루엣
  addMesh(
    spine,
    geo('torso', () =>
      lathe([
        [0, -0.02],
        [0.15, 0.0],
        [0.16, 0.12],
        [0.175, 0.26],
        [0.2, 0.38],
        [0.205, 0.44],
        [0.17, 0.5],
        [0.07, 0.53],
        [0, 0.535],
      ])
    ),
    jersey,
    [0, 0, 0],
    undefined,
    [1, 1, 0.72]
  );
  // 벨트
  addMesh(hips, geo('belt', () => new THREE.TorusGeometry(0.152, 0.022, 6, 18)), look.kind === 'umpire' ? black : black, [0, 0.07, 0], [Math.PI / 2, 0, 0], [1, 0.74, 1]);
  // 골반 (하의)
  addMesh(
    hips,
    geo('pelvis', () =>
      lathe([
        [0, 0.07],
        [0.155, 0.07],
        [0.165, 0.0],
        [0.16, -0.08],
        [0.1, -0.13],
        [0, -0.14],
      ])
    ),
    pants,
    undefined,
    undefined,
    [1, 1, 0.75]
  );
  // 목·머리
  addMesh(neck, geo('neck', () => new THREE.CylinderGeometry(0.05, 0.06, 0.12, 10)), skin, [0, 0.02, 0]);
  addMesh(head, geo('head', () => new THREE.SphereGeometry(0.105, 18, 14)), skin, [0, 0.1, 0.005], undefined, [0.92, 1.12, 1]);
  // 코·귀 (실루엣)
  addMesh(head, geo('nose', () => new THREE.ConeGeometry(0.018, 0.04, 6)), skin, [0, 0.09, 0.105], [Math.PI / 2, 0, 0]);
  addMesh(head, geo('ear', () => new THREE.SphereGeometry(0.024, 8, 6)), skin, [0.098, 0.1, 0], undefined, [0.5, 1, 0.8]);
  addMesh(head, geo('ear', () => new THREE.SphereGeometry(0.024, 8, 6)), skin, [-0.098, 0.1, 0], undefined, [0.5, 1, 0.8]);
  if (look.helmet) {
    addMesh(head, geo('helmet', () => new THREE.SphereGeometry(0.128, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)), mat(look.cap, { rough: 0.25, metal: 0.2 }), [0, 0.13, -0.005], undefined, [0.95, 1, 1.06]);
    addMesh(head, geo('helmetBrim', () => new THREE.CylinderGeometry(0.11, 0.12, 0.012, 16, 1, false, -Math.PI * 0.35, Math.PI * 0.7)), mat(look.cap, { rough: 0.25, metal: 0.2 }), [0, 0.135, 0.05]);
    addMesh(head, geo('earflap', () => new THREE.SphereGeometry(0.06, 10, 8, 0, Math.PI, 0, Math.PI)), mat(look.cap, { rough: 0.25, metal: 0.2 }), [-0.1, 0.08, 0], [0, -Math.PI / 2, 0], [1, 1.1, 0.7]);
  } else if (look.kind === 'umpire') {
    addMesh(head, geo('cap', () => new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), black, [0, 0.14, 0]);
    addMesh(head, geo('mask', () => new THREE.BoxGeometry(0.16, 0.16, 0.04)), black, [0, 0.07, 0.11]);
  } else {
    addMesh(head, geo('cap', () => new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), capM, [0, 0.14, 0]);
    addMesh(head, geo('brim', () => new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16, 1, false, -Math.PI * 0.4, Math.PI * 0.8)), capM, [0, 0.145, 0.07]);
    if (look.kind === 'catcher') {
      addMesh(head, geo('cmask', () => new THREE.TorusGeometry(0.1, 0.012, 6, 14, Math.PI)), black, [0, 0.07, 0.1], [0, 0, Math.PI]);
    }
  }
  // 팔 (소매 + 전완 + 손)
  for (const [sh, el, ha, side] of [
    [shL, elL, haL, 1],
    [shR, elR, haR, -1],
  ] as const) {
    addMesh(sh, geo('upperArm', () => limb(0.055, 0.045, 0.27)), skin, [0, 0, 0]);
    addMesh(sh, geo('sleeve', () => limb(0.07, 0.058, 0.16)), jersey, [0, 0.01, 0]);
    addMesh(el, geo('foreArm', () => limb(0.045, 0.035, 0.24)), look.kind === 'umpire' ? jersey : skin, [0, 0, 0]);
    addMesh(ha, geo('hand', () => new THREE.SphereGeometry(0.04, 10, 8)), skin, [0, -0.035, 0.005], undefined, [0.8, 1.15, 0.55]);
    void side;
  }
  // 다리 (바지 + 스타킹 + 신발)
  for (const [th, kn, ft] of [
    [thL, knL, ftL],
    [thR, knR, ftR],
  ] as const) {
    addMesh(th, geo('thigh', () => limb(0.085, 0.062, 0.44)), pants, [0, 0, 0]);
    addMesh(kn, geo('shin', () => limb(0.06, 0.042, 0.42)), look.kind === 'umpire' ? pants : trim, [0, 0, 0]);
    addMesh(kn, geo('shinPants', () => limb(0.066, 0.056, 0.16)), pants, [0, 0.01, 0]);
    addMesh(ft, geo('shoe', () => new THREE.CapsuleGeometry(0.045, 0.14, 4, 8)), black, [0, -0.035, 0.06], [Math.PI / 2, 0, 0]);
  }
  // 포수 프로텍터
  if (look.kind === 'catcher' || look.kind === 'umpire') {
    addMesh(spine, geo('protector', () => new THREE.BoxGeometry(0.3, 0.42, 0.06)), look.kind === 'umpire' ? black : mat(look.trim), [0, 0.28, 0.14]);
  }
  // 등번호·이름
  const numberPlate = new THREE.Mesh(
    geo('numPlate', () => new THREE.PlaneGeometry(0.26, 0.26)),
    new THREE.MeshStandardMaterial({ map: numberTexture(look.number, look.name, look.trim, look.jersey), roughness: 0.85 })
  );
  numberPlate.position.set(0, 0.3, -0.15);
  numberPlate.rotation.y = Math.PI;
  spine.add(numberPlate);
  // 가슴 라인 (트림)
  addMesh(spine, geo('chestStripe', () => new THREE.TorusGeometry(0.18, 0.008, 4, 22, Math.PI * 0.8)), trim, [0, 0.43, 0], [Math.PI / 2, 0, Math.PI * 0.1], [1, 0.74, 1]);

  // 신체 파트 병합 (재질별 SkinnedMesh)
  const parts = pendingParts;
  pendingParts = null;
  const skinned = bakeSkinnedParts(mirror, bones, parts);

  // 배트 (오른손 기준)
  const bat = new THREE.Group();
  const batMesh = addMesh(
    bat,
    geo('bat', () =>
      lathe([
        [0, 0],
        [0.022, 0.0],
        [0.016, 0.04],
        [0.013, 0.2],
        [0.02, 0.45],
        [0.032, 0.66],
        [0.034, 0.82],
        [0.03, 0.86],
        [0, 0.865],
      ], 10)
    ),
    mat('#c79a5b', { rough: 0.4 }),
    [0, -0.04, 0]
  );
  batMesh.rotation.x = 0;
  bat.rotation.set(-Math.PI * 0.5, 0, 0);
  haR.add(bat);

  // 글러브 (왼손)
  let glove: THREE.Object3D | null = null;
  if (look.kind !== 'umpire') {
    glove = new THREE.Group();
    addMesh(glove, geo('glove', () => new THREE.SphereGeometry(0.085, 12, 10)), leather, [0, -0.06, 0.02], undefined, look.kind === 'catcher' ? [1.35, 1.3, 0.8] : [1.05, 1.25, 0.55]);
    haL.add(glove);
  }

  return { root, mirror, joints: J, bat, glove, numberPlate, ownedGeometries: skinned.map((s) => s.geometry) };
}

export function disposeRigCaches(): void {
  for (const g of geoCache.values()) g.dispose();
  for (const m of matCache.values()) m.dispose();
  for (const t of texCache.values()) t.dispose();
  geoCache.clear();
  matCache.clear();
  texCache.clear();
}
