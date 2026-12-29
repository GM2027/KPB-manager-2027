/**
 * 3D 중계 — 투구 물리 (순수 함수 · 표시 전용)
 *
 * 엔진이 확정한 구종·구속·도착 위치를 그대로 두고, 그 결과에 도달하는 실제 공의 길을 계산한다.
 * - 힘: 중력 + 공기 저항 + 마그누스(회전) — 너클볼만 회전 대신 아주 완만한 흔들림
 * - 회전수·회전축·유효 회전은 구종 기본값에 투수의 구종 능력·무브먼트·팔 각도·피로도를 얹는다
 * - 도착점을 맞추기 위해 바꾸는 것은 '던지는 방향'뿐 (중간에 힘을 더하거나 꺾지 않음)
 * 좌표: 홈플레이트 원점, 투수 쪽 -Z, 1루 쪽 +X, 위 +Y (m · 초)
 */
import type { Vec3 } from './fieldGeometry';
import type { Hand } from './types';

export interface PitchSpec {
  /** 회전수 (평균적인 투수) */
  rpm: number;
  /** 회전이 공을 미는 방향: 0 = 위, + = 던지는 팔 쪽, - = 글러브 쪽 (도) */
  tilt: number;
  /** 유효 회전 비율 (나머지는 총알 회전 → 휘지 않음) */
  active: number;
  /** 너클볼: 회전 대신 바람에 흔들리는 크기 (m/s²) */
  flutter?: number;
}

export const PITCH_SPECS: Record<string, PitchSpec> = {
  포심: { rpm: 2250, tilt: 18, active: 0.92 },
  투심: { rpm: 2130, tilt: 50, active: 0.88 },
  싱커: { rpm: 2060, tilt: 64, active: 0.86 },
  커터: { rpm: 2320, tilt: -18, active: 0.5 },
  슬라이더: { rpm: 2380, tilt: -82, active: 0.2 },
  스위퍼: { rpm: 2520, tilt: -80, active: 0.6 },
  슬러브: { rpm: 2430, tilt: -118, active: 0.62 },
  커브: { rpm: 2540, tilt: -148, active: 0.76 },
  너클커브: { rpm: 2480, tilt: -162, active: 0.72 },
  체인지업: { rpm: 1760, tilt: 42, active: 0.84 },
  서클체인지업: { rpm: 1700, tilt: 62, active: 0.88 },
  포크볼: { rpm: 1080, tilt: 22, active: 0.5 },
  스플리터: { rpm: 1380, tilt: 34, active: 0.56 },
  너클볼: { rpm: 80, tilt: 0, active: 0.2, flutter: 2.6 },
};

/** 투수별 차이 (선수 DB 읽기 전용 값) */
export interface PitcherTraits {
  throws: Hand;
  armSlot?: string;
  /** 구종 능력치 45~99 (없으면 70) */
  grades?: Record<string, number>;
  movement?: number;
  control?: number;
  /** 0 = 싱싱함 ~ 1 = 지침 */
  fatigue?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const G = 9.81;
/** ½ρA/m (야구공 · 1/m) */
const K = 0.0176;
const DRAG = 0.35;
/** 홈플레이트 앞면 (엔진 투구 좌표를 재는 면) */
export const PLATE_Z = -0.1;

/** 투구 id 로 고정되는 0~1 난수 (다시 봐도 같은 공) */
function noise(id: number, k: number): number {
  const s = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** 팔 각도별 릴리스 지점 (x = 던지는 팔 쪽 · 3D 투구 동작에서 공을 놓는 손끝 위치를 잰 값) · 회전축 기울기 */
const SLOT: Record<string, { x: number; y: number; z: number; tilt: number }> = {
  오버핸드: { x: -0.06, y: 1.94, z: -16.86, tilt: -8 },
  쓰리쿼터: { x: 0.01, y: 1.98, z: -16.67, tilt: 0 },
  사이드암: { x: 0.73, y: 1.41, z: -17.16, tilt: 38 },
  언더핸드: { x: 0.99, y: 1.11, z: -17.32, tilt: 62 },
};

export function releasePoint(t: Pick<PitcherTraits, 'throws' | 'armSlot'>): Vec3 {
  const s = SLOT[t.armSlot ?? ''] ?? SLOT.쓰리쿼터;
  return [t.throws === 'R' ? -s.x : s.x, s.y, s.z];
}

export interface PitchSpin {
  rpm: number;
  /** 유효 회전 비율 */
  active: number;
  /** 회전축 (단위 벡터) */
  axis: Vec3;
  /** 회전이 미는 방향 (우투·좌투 반영, 진행 방향에 수직) */
  push: Vec3;
  flutter: number;
}

/** 이 투수가 던진 이 공의 회전 */
export function pitchSpin(pitchType: string, t: PitcherTraits, id = 0): PitchSpin {
  const spec = PITCH_SPECS[pitchType] ?? PITCH_SPECS.포심;
  const grade = clamp(t.grades?.[pitchType] ?? 70, 40, 99);
  const move = clamp(t.movement ?? 65, 30, 99);
  const tired = clamp(t.fatigue ?? 0, 0, 1);
  const rpm = spec.rpm * (1 + (grade - 70) * 0.0032) * (1 - tired * 0.045) * (1 + (noise(id, 1) - 0.5) * 0.035);
  const active = clamp(spec.active * (1 + (move - 65) * 0.0035) * (1 - tired * 0.06), 0.1, 0.99);
  // 팔 각도가 낮을수록 위로 버티는 힘이 옆으로 눕는다 (글러브 쪽 변화구도 같은 방향으로 돎)
  const slotTilt = (SLOT[t.armSlot ?? ''] ?? SLOT.쓰리쿼터).tilt * (Math.abs(spec.tilt) < 75 ? 1 : 0.35);
  // 제구가 좋을수록 같은 공이 늘 비슷하게 휘고, 나쁘거나 지치면 공마다 달라진다 (도착 위치는 엔진 값 그대로)
  const loose = clamp((105 - (t.control ?? 65)) / 40, 0.3, 1.6) * (1 + tired * 0.5);
  const a = ((spec.tilt + slotTilt + (noise(id, 2) - 0.5) * 11 * loose) * Math.PI) / 180;
  const arm = t.throws === 'R' ? -1 : 1;
  const push: Vec3 = [Math.sin(a) * arm, Math.cos(a), 0];
  // 축 = 진행 방향(+Z) × 미는 방향
  const axis: Vec3 = [-push[1], push[0], 0];
  return { rpm: Math.round(rpm), active, axis, push, flutter: spec.flutter ?? 0 };
}

export interface PitchFlight {
  /** 시각(릴리스 = 0)·위치 — 균일 간격 */
  path: { t: number; pos: Vec3 }[];
  /** 홈플레이트 도착까지 걸린 시간 */
  duration: number;
  spin: PitchSpin;
  /** 회전이 만든 변화 (m): 던지는 팔 쪽 + / 글러브 쪽 -, 위 + */
  horizontal: number;
  induced: number;
  /** 릴리스부터 홈플레이트까지 떨어진 높이 (m) */
  drop: number;
  plateSpeedKmh: number;
}

const DT = 1 / 240;

type State = { p: Vec3; v: Vec3 };

function step(s: State, spin: PitchSpin, time: number, magnus: boolean, phase: number): void {
  const [vx, vy, vz] = s.v;
  const speed = Math.hypot(vx, vy, vz) || 1;
  const d = -K * DRAG * speed;
  let ax = d * vx;
  let ay = d * vy - G;
  let az = d * vz;
  if (magnus) {
    const S = (0.0366 * spin.rpm * spin.active * 0.10472) / speed;
    // 회전이 만드는 힘은 중력보다 항상 작다 → 어떤 공도 스스로 떠오르지 않는다
    const f = Math.min(0.78 * G, (0.85 * K * S * speed * speed) / (0.4 + 2.32 * S));
    // 미는 방향을 현재 진행 방향에 수직으로
    const dot = (spin.push[0] * vx + spin.push[1] * vy + spin.push[2] * vz) / speed;
    const n: Vec3 = [spin.push[0] - (dot * vx) / speed, spin.push[1] - (dot * vy) / speed, spin.push[2] - (dot * vz) / speed];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    ax += (f * n[0]) / l;
    ay += (f * n[1]) / l;
    az += (f * n[2]) / l;
    if (spin.flutter) {
      // 너클볼: 한 번 남짓 천천히 방향을 바꾸는 흔들림 (릴리스에서 0 으로 시작)
      const w = Math.min(1, time / 0.12) * spin.flutter;
      ax += w * Math.sin(time * 11 + phase);
      ay += w * 0.55 * Math.sin(time * 8.5 + phase * 1.7);
    }
  }
  s.v = [vx + ax * DT, vy + ay * DT, vz + az * DT];
  s.p = [s.p[0] + (vx + s.v[0]) * 0.5 * DT, s.p[1] + (vy + s.v[1]) * 0.5 * DT, s.p[2] + (vz + s.v[2]) * 0.5 * DT];
}

/** 정해진 방향으로 던져 z 면까지 (도착 위치·시간·속도) */
function fly(from: Vec3, dir: Vec3, v0: number, spin: PitchSpin, toZ: number, magnus: boolean, phase: number, out?: { t: number; pos: Vec3 }[]): { p: Vec3; v: Vec3; t: number } {
  const s: State = { p: [...from] as Vec3, v: [dir[0] * v0, dir[1] * v0, dir[2] * v0] };
  let t = 0;
  out?.push({ t: 0, pos: [...from] as Vec3 });
  for (let i = 0; i < 400; i++) {
    const before = s.p;
    step(s, spin, t, magnus, phase);
    t += DT;
    if (s.p[2] >= toZ) {
      const u = (toZ - before[2]) / Math.max(1e-6, s.p[2] - before[2]);
      const p: Vec3 = [before[0] + (s.p[0] - before[0]) * u, before[1] + (s.p[1] - before[1]) * u, toZ];
      t += (u - 1) * DT;
      out?.push({ t, pos: p });
      return { p, v: s.v, t };
    }
    if (out && i % 2 === 1) out.push({ t, pos: s.p });
  }
  return { p: s.p, v: s.v, t };
}

/** 릴리스 지점에서 던져 정확히 target(홈플레이트 면)에 도착하는 투구 */
export function solvePitch(input: { pitchType: string; velocityKmh: number; from: Vec3; target: Vec3; traits: PitcherTraits; id?: number }): PitchFlight {
  const { from, target, traits } = input;
  const id = input.id ?? 0;
  const v0 = clamp(input.velocityKmh, 70, 172) / 3.6;
  const spin = pitchSpin(input.pitchType, traits, id);
  const phase = noise(id, 3) * Math.PI * 2;
  const unit = (x: number, y: number): Vec3 => {
    const z = target[2] - from[2];
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  let ax = target[0] - from[0];
  let ay = target[1] - from[1];
  for (let i = 0; i < 6; i++) {
    const r = fly(from, unit(ax, ay), v0, spin, target[2], true, phase);
    const ex = target[0] - r.p[0];
    const ey = target[1] - r.p[1];
    if (Math.abs(ex) < 5e-4 && Math.abs(ey) < 5e-4) break;
    ax += ex;
    ay += ey;
  }
  const dir = unit(ax, ay);
  const path: PitchFlight['path'] = [];
  const end = fly(from, dir, v0, spin, target[2], true, phase, path);
  const bare = fly(from, dir, v0, spin, target[2], false, phase);
  // 남은 수 mm 오차를 비행 전체에 고르게 나눠 도착점을 정확히 맞춤
  const rx = target[0] - end.p[0];
  const ry = target[1] - end.p[1];
  for (const k of path) {
    const u = k.t / end.t;
    k.pos = [k.pos[0] + rx * u, k.pos[1] + ry * u, k.pos[2]];
  }
  const arm = traits.throws === 'R' ? -1 : 1;
  return {
    path,
    duration: end.t,
    spin,
    horizontal: (end.p[0] - bare.p[0]) * arm,
    induced: end.p[1] - bare.p[1],
    drop: from[1] - target[1],
    plateSpeedKmh: Math.hypot(end.v[0], end.v[1], end.v[2]) * 3.6,
  };
}

/** 투구 위치 이름 (엔진 좌표 · 타자 기준 몸쪽/바깥쪽) — 예: '몸쪽 낮게' */
export function pitchZoneLabel(x: number, y: number, batSide: Hand): string {
  // 엔진 x 는 - 가 우타자 몸쪽 (문자중계와 같은 기준)
  const inside = batSide === 'R' ? -x : x;
  const h = Math.abs(x) < 0.34 ? '' : inside > 0 ? '몸쪽' : '바깥쪽';
  const v = y > 0.34 ? '높게' : y < -0.34 ? '낮게' : '';
  if (!h && !v) return '한가운데';
  if (!h) return `가운데 ${v}`;
  return v ? `${h} ${v}` : h;
}
