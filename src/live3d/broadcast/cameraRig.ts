/**
 * 방송 카메라 ③ Camera Rig — 카메라별 위치·시선·화각·초점과 움직임(감쇠·곡선) 계산 (표시 전용)
 */
import { basePosition, boundaryRadius, type FieldDimensions, type Vec3 } from '../fieldGeometry';
import type { CameraShot } from '../types';

export interface RigContext {
  ball: Vec3 | null;
  /** 추적 대상 선수 */
  actor: Vec3 | null;
  batterX: number;
  aspect?: number;
  dome?: boolean;
  base?: number;
  /** 낙하지점·장면 중심 */
  pos?: Vec3;
  /** 이 카메라가 켜진 뒤 흐른 시간 (실제 초) */
  since?: number;
  /** 공격 팀이 홈 팀인지 (덕아웃·응원석 쪽 결정 · 홈 = 1루 쪽) */
  offenseHome?: boolean;
  /** 공 속도 (m/s) — 자동 줌 */
  ballSpeed?: number;
  dims?: FieldDimensions;
  /** 구장 모델 이름 — 구장별 카메라 위치 */
  park?: string | null;
}

export interface ShotSpec {
  pos: Vec3;
  target: Vec3;
  fov: number;
  /** 초점 거리 (m) · 배경 흐림 0~1 — 클로즈업에서만 */
  focus?: number;
  blur?: number;
}

/** 구장마다 관중석·지붕·그물 위치가 달라 따로 둔 카메라 (없으면 공통 위치) */
export const PARK_CAMERAS: Record<string, Partial<Record<CameraShot, { pos?: Vec3; target?: Vec3; fov?: number }>>> = {
  // 관중석 카메라(1루 쪽 기준 · 3루 쪽은 좌우 반대): 아래층 좌석이 화면을 채우도록 구장마다 높이·화각을 맞춤
  hanwha: { crowd: { target: [47, 6.2, -19], fov: 11 } },
  samsung: { crowd: { target: [46, 5.6, -8], fov: 9.5 } },
  lotte: { crowd: { target: [48, 7.6, -14], fov: 13 } },
  kia: { crowd: { target: [44, 5, -12], fov: 9 } },
  ssg_landers: { crowd: { target: [46, 5.6, -12], fov: 10.5 } },
  kt: { crowd: { target: [46, 5.2, -12], fov: 9.5 } },
  nc: { crowd: { target: [46, 5.2, -12], fov: 9.5 } },
};

const D2R = Math.PI / 180;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
/** 거리 d 에서 세로 h 미터가 보이는 화각 (광각으로 휘어 보이지 않게 46도까지) */
export const fovFor = (h: number, d: number): number => Math.min(46, (2 * Math.atan(h / 2 / Math.max(1, d))) / D2R);

export function bezier(p: readonly [Vec3, Vec3, Vec3, Vec3], u: number): Vec3 {
  const v = 1 - u;
  const c = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return [0, 1, 2].map((k) => c[0] * p[0][k] + c[1] * p[1][k] + c[2] * p[2][k] + c[3] * p[3][k]) as Vec3;
}

/** 구장 소개: 외야 위에서 내야로 내려오는 곡선 (경기장 안쪽만 지남) */
const PATH_POS: [Vec3, Vec3, Vec3, Vec3] = [[-46, 30, -62], [-6, 34, -84], [44, 24, -44], [17, 7, 5]];
const PATH_LOOK: [Vec3, Vec3, Vec3, Vec3] = [[14, 6, -4], [10, 6, 0], [-6, 5, -30], [-3, 1, -24]];
const PATH_SEC = 4.2;

/** 카메라 위치·시선 계산 */
export function computeShot(shot: CameraShot, ctx: RigContext): ShotSpec {
  const ball = ctx.ball;
  const aspect = ctx.aspect && ctx.aspect > 0 ? ctx.aspect : 16 / 9;
  // 세로로 긴 화면은 좌우가 잘리지 않게 넓힘
  const wide = Math.min(1.7, Math.max(1, 1.3 / aspect));
  const since = ctx.since ?? 0;
  const close = (pos: Vec3, target: Vec3, h: number, blur = 1): ShotSpec => {
    const d = dist(pos, target);
    // 클로즈업은 천천히 조금 다가감
    return { pos, target, fov: fovFor(h * wide * (1 - 0.05 * ease(since / 2.5)), d), focus: d, blur };
  };
  const s = ctx.offenseHome ? 1 : -1;
  switch (shot) {
    case 'broadcast': {
      // 중견수 뒤 망원 중계 카메라 — 투수가 화면 왼쪽 앞, 타자·포수·심판이 오른쪽, 그 뒤 백스톱 광고판까지
      const viewH = Math.max(6.9, 6.6 / aspect); // 홈 플레이트 위치에서 보이는 세로 높이(m)
      // 세로 화면은 시선을 낮춰 관중석 대신 투수·타자가 가운데 오게
      return { pos: [-7.5, 4.8, -52], target: [1.6, aspect < 1 ? 0 : 0.35, -2.5], fov: fovFor(viewH, 49.5) };
    }
    case 'catcher':
      return { pos: [0, 1.85, 5.2], target: [0, 1.3, -18.4], fov: 27 };
    case 'batter':
      // 타자가 바라보는 쪽 앞에서 (우타 = 1루 쪽)
      return close([ctx.batterX > 0 ? -5.2 : 5.2, 1.75, -7.4], [ctx.batterX * 1.02, 1.28, -0.25], 2.5);
    case 'pitcher':
      return close([5.6, 2.1, -9.4], [0, 1.45, -18], 2.7);
    case 'catcher_close':
      return close([ctx.batterX > 0 ? -4.6 : 4.6, 1.5, -6.8], [0, 0.95, 1.3], 2.5);
    case 'mound':
      return close([8.5, 2.5, -9], ctx.actor ? [ctx.actor[0] * 0.5, 1.2, ctx.actor[2] * 0.5 - 9] : [0, 1.3, -18], 5.6, 0.45);
    case 'duel': {
      // 투수 어깨 너머 타자: 초점이 투수 → 타자로 옮겨 감 (랙 포커스)
      const pos: Vec3 = [2.6, 2.35, -27];
      const near = dist(pos, [0, 1.4, -18]);
      const far = dist(pos, [ctx.batterX, 1.2, 0]);
      return { pos, target: [0.1, 1.55, -9], fov: fovFor(4.6 * wide, 18), focus: mix(near, far, ease((since - 0.55) / 0.7)), blur: 0.9 };
    }
    case 'dolly': {
      // 2사 만루: 다가가면서 화각을 넓혀 투수 크기는 그대로, 배경만 멀어짐
      const u = ease(since / 1.7);
      const d = mix(17, 9.5, u);
      return { pos: [d * 0.5, 1.95, -18 + d * 0.866], target: [0, 1.45, -18], fov: fovFor(3.1 * wide, d), focus: d, blur: 0.7 };
    }
    case 'infield': {
      // 내야를 빠져나간 공은 화면 가운데로 옮겨 감
      const k = ball ? 0.75 + 0.22 * ease((Math.hypot(ball[0], ball[2]) - 32) / 20) : 0;
      // 높이 뜬 공은 올려다보며 조금 넓게
      const up = ball ? ease((ball[1] - 4) / 9) : 0;
      const t: Vec3 = ball ? [ball[0] * k, 0.5 + ball[1] * (0.3 + 0.62 * up), ball[2] * k - 16 * (1 - k)] : [0, 0, -18];
      return { pos: [t[0] * 0.3, 17 - 5 * up, 16], target: t, fov: (27 + 9 * up) * wide };
    }
    case 'relay': {
      // 외야 송구: 공과 받는 베이스가 처음부터 끝까지 한 화면에 (둘 사이가 벌어진 만큼 넓게)
      if (ctx.pos) {
        const b = ball ?? ctx.pos;
        const c = ctx.pos;
        const pos: Vec3 = [(b[0] + c[0]) * 0.1, 18, 20];
        const ang = (p: Vec3): [number, number] => [Math.atan2(p[0] - pos[0], pos[2] - p[2]), Math.atan2(p[1] - pos[1], Math.hypot(p[0] - pos[0], p[2] - pos[2]))];
        const [a1, e1] = ang(b);
        const [a2, e2] = ang([c[0], 1, c[2]]);
        // 둘을 다 담기에 너무 좁은 세로 화면에서는 공을 먼저 담고, 공이 다가오면 베이스도 들어옴
        const reach = Math.max(0.05, Math.atan(Math.tan(33 * D2R) * aspect) - 0.08);
        const mid = (a1 + a2) / 2;
        const az = Math.min(a1 + reach, Math.max(a1 - reach, mid));
        const el = (e1 + e2) / 2;
        // 세로 화면은 좌우가 좁으므로 가로로 벌어진 각도를 세로 화각으로 바꿔 비교
        const across = (2 * Math.atan(Math.tan(Math.abs(a1 - a2) / 2 + 0.07) / aspect)) / D2R;
        const spread = Math.max(Math.abs(e1 - e2) / D2R + 11, across);
        const d = 70;
        const target: Vec3 = [pos[0] + Math.sin(az) * Math.cos(el) * d, pos[1] + Math.sin(el) * d, pos[2] - Math.cos(az) * Math.cos(el) * d];
        return { pos, target, fov: Math.min(66, Math.max(22 * Math.min(1.3, wide), spread)) };
      }
      // 병살 송구 흐름 (2루 → 1루)
      const t: Vec3 = ball ? [ball[0] * 0.9, 1.2, ball[2] * 0.92 - 1] : [6, 1, -26];
      const pos: Vec3 = [t[0] * 0.3, 12, 11];
      return { pos, target: t, fov: fovFor(15 * wide, dist(pos, t)) };
    }
    case 'outfield': {
      const t: Vec3 = ball ?? ctx.pos ?? [0, 2, -60];
      const pos: Vec3 = [t[0] * 0.12, 14 + t[1] * 0.25, 16];
      const d = dist(pos, t);
      // 자동 줌: 빠른 타구는 넓게, 느려지면 조금만 당김 (공을 줍는 외야수 둘레가 넉넉히 보이게)
      const h = 25 + Math.min(9, (ctx.ballSpeed ?? 25) * 0.25);
      return { pos, target: [t[0], t[1] * 0.85, t[2]], fov: Math.min(34, Math.max(16, fovFor(h, d))) * wide };
    }
    case 'landing': {
      // 낙하지점·담장: 공과 그 아래 야수를 한 화면에
      const p = ctx.pos ?? ball ?? [0, 2, -100];
      const t: Vec3 = ball ? [mix(p[0], ball[0], 0.35), Math.max(1.5, mix(p[1], ball[1], 0.35)), mix(p[2], ball[2], 0.35)] : [p[0], Math.max(1.5, p[1]), p[2]];
      const pos: Vec3 = [p[0] * 0.3, 11, p[2] * 0.3];
      const h = 14 + (ball ? Math.min(16, Math.abs(ball[1] - t[1]) * 1.6) : 0);
      return { pos, target: t, fov: Math.min(40, fovFor(h * wide, dist(pos, t))) };
    }
    case 'homerun': {
      const t: Vec3 = ball ?? ctx.pos ?? [0, 20, -100];
      const pos: Vec3 = [t[0] * 0.08, 8 + t[1] * 0.2, 10];
      return { pos, target: t, fov: Math.min(36, Math.max(16, fovFor(34, dist(pos, t)))) * wide };
    }
    case 'fireworks': {
      // 외야 담장·관중석 위로 축포가 터지는 넓은 화면 (천천히 올려다봄)
      const u = ease(since / 3.2);
      if (ctx.dome) return { pos: [0, 8, 6], target: [0, 13 + 3 * u, -100], fov: 40 };
      return { pos: [0, 10, 8], target: [0, 46 + 8 * u, -150], fov: 45 };
    }
    case 'foul': {
      const t: Vec3 = ball ?? [0, 3, -4];
      const pos: Vec3 = [t[0] * -0.06, 10, -34];
      return { pos, target: [t[0] * 0.85, t[1] * 0.8, t[2] * 0.85], fov: 34 * wide };
    }
    case 'fielder': {
      const a: Vec3 = ctx.actor ?? [0, 0, -40];
      const l = Math.max(1, Math.hypot(a[0], a[2]));
      const d = Math.min(15, Math.max(8, l * 0.5));
      const pos: Vec3 = [a[0] * (1 - d / l), 2.6 + d * 0.1, a[2] * (1 - d / l)];
      const up = ball && dist(ball, a) < 14 ? Math.min(5, Math.max(0, ball[1] - 2)) : 0;
      return { pos, target: [a[0], 1.2 + up * 0.4, a[2]], fov: fovFor((4 + up) * wide, d), focus: d, blur: 0.35 };
    }
    case 'runner': {
      // 다이아몬드 안쪽에서 옆모습으로 따라감
      const a: Vec3 = ctx.actor ?? [0, 0, -4];
      const cx = -a[0];
      const cz = -19.4 - a[2];
      const l = Math.max(1, Math.hypot(cx, cz));
      const d = Math.min(12, l * 0.8);
      const pos: Vec3 = [a[0] + (cx / l) * d, 3.1, a[2] + (cz / l) * d];
      return { pos, target: [a[0], 1.05, a[2]], fov: fovFor(4.9 * wide, d), focus: d, blur: 0.3 };
    }
    case 'base': {
      const b = basePosition(ctx.base === 4 ? 0 : (ctx.base ?? 2));
      // 1·3루는 파울라인 바깥 앞쪽, 2루는 1·2루 사이 안쪽에서
      const pos: Vec3 = ctx.base === 1 ? [22.5, 2.9, -5] : ctx.base === 3 ? [-22.5, 2.9, -5] : [13, 3.2, -26.5];
      const a = ctx.actor;
      // 달려오는 주자를 베이스와 한 화면에
      const near = a ? Math.min(1, 7 / Math.max(0.1, dist(a, b))) : 1;
      const t: Vec3 = a ? [mix(b[0], a[0], 0.4 * near), 0.95, mix(b[2], a[2], 0.4 * near)] : [b[0], 0.95, b[2]];
      return { pos, target: t, fov: fovFor((a ? Math.min(8, 4.4 + dist(a, b) * 0.5) : 5) * wide, dist(pos, t)) };
    }
    case 'plate': {
      const a = ctx.actor && Math.hypot(ctx.actor[0], ctx.actor[2]) < 12 ? ctx.actor : null;
      const pos: Vec3 = [8.6, 2.5, -7.6];
      const t: Vec3 = a ? [a[0] * 0.45, 0.95, a[2] * 0.45 + 0.1] : [-0.4, 0.95, 0];
      return { pos, target: t, fov: fovFor((a ? Math.min(7.5, 4 + Math.hypot(a[0], a[2]) * 0.5) : 4.4) * wide, dist(pos, t)) };
    }
    case 'first':
      return { pos: [25, 4.2, -1], target: [-1, 0.6, -10], fov: 34 * wide };
    case 'third':
      return { pos: [-25, 4.2, -1], target: [1, 0.6, -10], fov: 34 * wide };
    case 'dugout':
      return close([s * 7, 2, -8.5], [s * 18, 1.15, -1], 4.6, 0.3);
    case 'crowd': {
      // 공격 팀 응원석 (홈 = 1루 쪽)
      const pos: Vec3 = [s * 2, 5, -24];
      return { pos, target: [s * 48, 9.5 + 0.5 * ease(since / 3), -12 + since * 0.5], fov: 15 * wide };
    }
    case 'celebration': {
      const c = ctx.pos ?? [0, 0, -18];
      const a = 0.5 - since * 0.07;
      const pos: Vec3 = [c[0] + Math.sin(a) * 13, 3.4, c[2] + Math.cos(a) * 13];
      return { pos, target: [c[0], 1.15, c[2]], fov: fovFor(5.8 * wide, 13), focus: 13, blur: 0.4 };
    }
    case 'ceremony': {
      // 무대 전체가 좌우로 다 들어오게 (화면 비율에 맞춰 화각 조절)
      const u = ease(since / 5);
      const lift = ctx.base === 2;
      const pos: Vec3 = [0, lift ? 2.6 - 0.5 * u : 4.4 - 0.8 * u, lift ? -3 - 1.2 * u : 1 - 3 * u];
      const target: Vec3 = [0, lift ? 3.9 + 0.5 * u : 3, -27];
      const d = dist(pos, target);
      return { pos, target, fov: Math.min(62, Math.max(lift ? 29 : 23, (2 * Math.atan((lift ? 8.6 : 10.6) / d / aspect)) / D2R)) };
    }
    case 'ceremony_side': {
      const x = -8.4 + since * 0.55;
      return { pos: [x, 1.45, -14.6], target: [0.4, 2.1, -25], fov: fovFor(6.4 * wide, 13.4), focus: 11.5, blur: 0.25 };
    }
    case 'trophy':
      // 1 = 들기 전 (가슴 앞) · 2 = 든 뒤 (낮은 곳에서 올려다봄)
      if (ctx.base === 1) return close([2.1, 1.75, -16.6], [0, 1.75, -23], 2.5, 0.8);
      return close([-1.9 + since * 0.25, 1.55, -16.4], [0, 2.2, -23.1], 2.9, 0.8);
    case 'ceremony_crane': {
      const u = ease(since / 5.5);
      if (ctx.dome) return { pos: [-4 * u, 5 + 7 * u, 1 + 3 * u], target: [0, 3 + 1.5 * u, -36], fov: 48 * Math.min(1.25, wide) };
      return { pos: [-6 * u, 5 + 9 * u, 2 + 8 * u], target: [0, 4 + 2.5 * u, -48], fov: mix(46, 58, u) * Math.min(1.2, wide) };
    }
    case 'path': {
      const u = ease(since / PATH_SEC);
      return { pos: bezier(PATH_POS, u), target: bezier(PATH_LOOK, u), fov: mix(52, 40, u) };
    }
    case 'aerial':
      // 돔구장은 지붕 아래 천장에서 내려다봄
      if (ctx.dome) return { pos: [-20, 33, 14], target: [3, 0, -46], fov: 62 };
      return { pos: [-38, 96, 62], target: [0, 0, -42], fov: 42 };
  }
}

/** 카메라가 지면·담장·관중석·선수를 뚫지 않게 보정 */
export function guardPose(spec: ShotSpec, dims: FieldDimensions | undefined, actors: Iterable<Vec3>): ShotSpec {
  let [x, y, z] = spec.pos;
  y = Math.max(0.6, y);
  if (dims && y < 9) {
    const r = Math.hypot(x, z);
    const max = boundaryRadius(dims, Math.atan2(x, -z) / D2R) - 1.5;
    if (r > max && r > 0) {
      x *= max / r;
      z *= max / r;
    }
  }
  // 1.3m 안의 선수는 옆으로 비켜 감 (몸속에 들어간 화면 방지)
  for (const a of actors) {
    const dx = x - a[0];
    const dz = z - a[2];
    const d = Math.hypot(dx, dz);
    if (d < 1.3 && y < a[1] + 2.3) {
      const k = d < 1e-3 ? 0 : 1.3 / d;
      x = a[0] + (k ? dx * k : 1.3);
      z = a[2] + dz * k;
    }
  }
  return { ...spec, pos: [x, y, z] };
}

/** 구장별 위치 덮어쓰기 */
export function parkShot(shot: CameraShot, ctx: RigContext): ShotSpec {
  const base = computeShot(shot, ctx);
  const o = ctx.park ? PARK_CAMERAS[ctx.park]?.[shot] : undefined;
  if (!o) return base;
  // 관중석은 공격 팀 쪽으로 좌우를 뒤집음
  const flip = shot === 'crowd' && !ctx.offenseHome ? -1 : 1;
  const side = (v: Vec3 | undefined, d: Vec3): Vec3 => (v ? [v[0] * flip, v[1], v[2]] : d);
  return { ...base, ...o, pos: side(o.pos, base.pos), target: side(o.target, base.target) };
}

/** 임계 감쇠 이동 (Smooth Damp): 목표를 지나치지 않고 부드럽게 따라붙음 */
export class Damped {
  private vel = 0;
  constructor(public value: number) {}
  set(v: number): void {
    this.value = v;
    this.vel = 0;
  }
  to(target: number, smoothTime: number, dt: number): number {
    if (dt <= 0) return this.value;
    const w = 2 / Math.max(1e-3, smoothTime);
    const x = w * dt;
    const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const d = this.value - target;
    const tmp = (this.vel + w * d) * dt;
    this.vel = (this.vel - w * tmp) * e;
    this.value = target + (d + tmp) * e;
    return this.value;
  }
}
