/**
 * 3D 중계 — 재생 스크립트 planner (순수 함수 · 렌더링 전용)
 *
 * 엔진이 이미 확정한 결과(LivePitch · LivePlayFlash · 진행 전후 주자 상태)를 받아
 * 공 궤적 · 선수 이동 · 카메라 · 효과음 타임라인으로 바꾼다.
 * - 경기 결과를 새로 계산하거나 바꾸지 않는다 (확률·기록·세이브와 무관).
 * - 안타로 확정된 타구는 절대 공중 포구로 그리지 않고, 아웃 타구는 반드시 수비수가 처리한다.
 * - 홈런은 항상 담장을 넘어가고, 홈런이 아닌 타구는 담장을 넘지 않는다.
 */
import type { LiveBattedBall, LivePitch } from '../engine/liveGameEngine';
import {
  basePosition,
  dist2D,
  fenceDistanceAt,
  fielderHome,
  FIRST_BASE,
  HOME_PLATE,
  lerp3,
  MOUND_DISTANCE_M,
  polarToField,
  SECOND_BASE,
  THIRD_BASE,
  type Alignment,
  type FieldDimensions,
  type Vec3,
} from './fieldGeometry';
import { PLATE_Z, pitchZoneLabel, releasePoint, solvePitch, type PitcherTraits } from './pitchPhysics';
import type {
  ActorKey,
  BallKey,
  BroadcastEvent,
  CastMember,
  ClipName,
  Hand,
  Live3DPerson,
  Live3DSnapshot,
  PlaybackScript,
  SoundCue,
} from './types';

export const FIELD_POSITIONS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
const OUTFIELD = new Set(['LF', 'CF', 'RF']);

const G = 9.8;
/** 몸을 던지기 시작해 멈추기까지 (초) — scene/slideMotion 의 SLIDE_STOP_S 와 같은 값 */
const SLIDE_STOP_S = 0.52;
/** 외야수가 담장 앞에서 멈추는 거리 (몸·뻗은 팔이 담장을 뚫지 않게) */
const WALL_CLEAR_M = 1.5;
/** 담장까지 굴러간 공이 멈추는 거리 (외야수가 담장 안쪽에서 집을 수 있게) */
const WALL_BALL_M = 1.2;
const RUN_SPEED = 7.4;
/** 타자 스윙 시작 ~ 임팩트 (준비·앞발 디딤 포함) */
const SWING_LEAD = 0.61;
const JOG_SPEED = 4.6;
const TROT_SPEED = 8.6; // 홈런 베이스 일주 (화면 연출상 다소 빠르게)
const IF_THROW_SPEED = 29;
const OF_THROW_SPEED = 33;

// ─────────────────────────── Helpers ───────────────────────────

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRand(seed: number): () => number {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 100000) / 100000;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function withY(p: Vec3, y: number): Vec3 {
  return [p[0], y, p[2]];
}

/** 타자 실제 타석 (스위치 히터는 투수 반대 손) */
export function battingSide(batter: Live3DPerson | null, pitcherThrows: Hand): Hand {
  if (!batter) return 'R';
  if (batter.bats === 'S') return pitcherThrows === 'R' ? 'L' : 'R';
  return batter.bats;
}

export function batterBoxPosition(side: Hand): Vec3 {
  // 우타자는 3루 쪽(-X) 타석, 좌타자는 1루 쪽(+X) 타석
  return [side === 'R' ? -0.95 : 0.95, 0, -0.25];
}

export class Timeline {
  actors = new Map<string, ActorKey[]>();
  ball: BallKey[] = [];
  events: BroadcastEvent[] = [];
  sounds: { t: number; cue: SoundCue; volume?: number }[] = [];
  caption: PlaybackScript['caption'] = [];
  end = 0;
  /** 투수가 공을 쥐고 있는 구간 (투구 동작 중 손·글러브를 따라감) */
  pitchHold: PlaybackScript['pitchHold'] = null;
  pitchFlight: PlaybackScript['pitchFlight'] = null;
  throwHolds: NonNullable<PlaybackScript['throwHolds']> = [];
  receives: { actorId: string; t: number }[] = [];

  key(id: string, k: ActorKey): void {
    const arr = this.actors.get(id) ?? [];
    arr.push(k);
    this.actors.set(id, arr);
    this.end = Math.max(this.end, k.t);
  }

  /** 마지막으로 지정된 위치 (t 이전) */
  posAt(id: string, t: number): Vec3 | null {
    const arr = this.actors.get(id);
    if (!arr) return null;
    let last: Vec3 | null = null;
    let lastT = -1;
    let next: ActorKey | null = null;
    for (const k of arr) {
      if (!k.pos) continue;
      if (k.t <= t && k.t >= lastT) {
        last = k.pos;
        lastT = k.t;
      } else if (k.t > t && (!next || k.t < next.t)) {
        next = k;
      }
    }
    if (last && next?.pos && next.t > lastT) {
      return lerp3(last, next.pos, clamp((t - lastT) / (next.t - lastT), 0, 1));
    }
    return last;
  }

  /** 직선 이동 (도착 시각 고정) */
  move(id: string, from: Vec3, to: Vec3, t0: number, t1: number, clip: ClipName, arriveClip?: ClipName, look?: Vec3): void {
    this.key(id, { t: t0, pos: from, clip });
    this.key(id, { t: Math.max(t0 + 0.05, t1), pos: to, clip: arriveClip ?? clip, look });
  }

  ballLine(from: Vec3, to: Vec3, t0: number, t1: number, arcH = 0): void {
    const n = Math.max(2, Math.ceil((t1 - t0) / 0.05));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = lerp3(from, to, u);
      p[1] += 4 * arcH * u * (1 - u);
      this.ball.push({ t: t0 + (t1 - t0) * u, pos: p });
    }
    this.end = Math.max(this.end, t1);
  }

  ballHold(p: Vec3, t0: number, t1: number): void {
    this.ball.push({ t: t0, pos: p }, { t: t1, pos: p });
  }

  sound(t: number, cue: SoundCue, volume?: number): void {
    this.sounds.push({ t, cue, volume });
  }

  /** 방송 카메라용 경기 이벤트 기록 */
  mark(t: number, type: BroadcastEvent['type'], extra: Omit<BroadcastEvent, 't' | 'type'> = {}): void {
    this.events.push({ t, type, ...extra });
  }
}

/** 견제 때 몸을 던져 귀루하는 주자인지: 선수·베이스마다 정해진 버릇 (난수 아님 · 결과와 무관) */
function headFirst(id: string, base: number, share: number): boolean {
  let h = 2166136261;
  for (const c of `${id}:${base}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000 < share;
}

const WALK_SPEED = 1.6;
/** 아웃된 선수: 그 자리에서 더그아웃 쪽으로 걸어 나감 */
function walkOff(tl: Timeline, id: string, t: number, hideAt: number, homeOffense: boolean): void {
  let from: Vec3 | null = null;
  let at = -1;
  for (const k of tl.actors.get(id) ?? []) if (k.pos && k.t >= at) [from, at] = [k.pos, k.t];
  if (from) {
    const t0 = Math.max(t, at);
    const dug: Vec3 = [homeOffense ? 22 : -22, 0, 2];
    const d = WALK_SPEED * Math.max(0.1, hideAt - t0);
    tl.move(id, from, lerp3(from, dug, Math.min(1, d / Math.max(1, dist2D(from, dug)))), t0, Math.max(t0 + 0.1, hideAt), 'walk', 'walk');
  }
  tl.key(id, { t: hideAt + 0.02, visible: false });
}

/** 베이스 경로 (s → e, e=4 홈) 를 따라 달리는 키 생성. 반환: 도착 시각 */
function runBases(
  tl: Timeline,
  id: string,
  s: number,
  e: number,
  t0: number,
  speed: number,
  opts?: { slideAtEnd?: boolean; arriveBy?: number; endClip?: ClipName; stopShortM?: number; from?: Vec3; gait?: ClipName }
): number {
  if (e <= s) {
    tl.key(id, { t: t0, pos: basePosition(s), clip: s === 0 ? 'idle' : 'lead' });
    return t0;
  }
  const pts: Vec3[] = [];
  for (let b = s; b <= e; b++) pts.push(basePosition(b === 4 ? 0 : b));
  // 타자 주자: 홈플레이트 중앙이 아니라 서 있던 타석에서 출발 (타석 → 홈 미끄러짐 방지)
  if (s === 0 && opts?.from) pts[0] = opts.from;
  if (opts?.stopShortM) {
    const a = pts[pts.length - 2];
    const b = pts[pts.length - 1];
    const L = dist2D(a, b);
    pts[pts.length - 1] = lerp3(a, b, clamp((L - opts.stopShortM) / L, 0, 1));
  }
  const want: ClipName = opts?.endClip ?? (opts?.slideAtEnd ? 'slide' : 'idle');
  // 슬라이딩은 모두 사용자 제공 헤드퍼스트 동작 (벤트레그 'slide' 클립은 남겨 둠)
  const sliding = want === 'slide' || want === 'slide_head';
  const lastClip: ClipName = sliding ? 'slide_head' : want;
  // 몸은 베이스 앞에서 멈추고 뻗은 손이 닿음
  if (sliding && !opts?.stopShortM) {
    const a = pts[pts.length - 2];
    const b = pts[pts.length - 1];
    pts[pts.length - 1] = lerp3(a, b, Math.max(0, 1 - 1.1 / dist2D(a, b)));
  }
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist2D(pts[i - 1], pts[i]);
  let spd = speed;
  if (opts?.arriveBy && opts.arriveBy > t0 + 0.3) spd = Math.max(speed * 0.7, Math.min(speed * 1.35, total / (opts.arriveBy - t0)));
  let t = t0;
  const gait = opts?.gait ?? 'run';
  tl.key(id, { t, pos: pts[0], clip: gait });
  for (let i = 1; i < pts.length; i++) {
    t += dist2D(pts[i - 1], pts[i]) / spd;
    const last = i === pts.length - 1;
    if (last && sliding) {
      // 멈출 자리 약 3.6m 앞에서 몸을 던지고, 손이 땅에 닿은 뒤로는 점점 느려짐 (도착 시각은 그대로)
      const L = dist2D(pts[i - 1], pts[i]);
      const d = Math.min(SLIDE_STOP_S * spd, L * 0.4);
      const T = d / spd;
      tl.key(id, { t: t - T, pos: lerp3(pts[i - 1], pts[i], 1 - d / L), clip: lastClip });
      for (const [u, k] of [[0.58, 0.68], [0.8, 0.9]]) tl.key(id, { t: t - T * (1 - u), pos: lerp3(pts[i - 1], pts[i], 1 - (d * (1 - k)) / L) });
    }
    // (슬라이딩은 이미 시작했으므로 동작을 다시 지정하지 않음)
    tl.key(id, last && sliding ? { t, pos: pts[i] } : { t, pos: pts[i], clip: last ? lastClip : gait });
  }
  return t;
}

// ─────────────────────────── Pitch ───────────────────────────

export function pitchPlateTarget(p: LivePitch): Vec3 {
  // 엔진 x: - 가 우타자 몸쪽 (문자중계와 같은 기준) = 3루 쪽 = -X
  return [p.x * 0.24, 0.78 + p.y * 0.31, PLATE_Z];
}

/** 몸에 맞는 공: 타석에 선 타자의 옆구리·팔 쪽 */
function bodyTarget(p: LivePitch, batSide: Hand): Vec3 {
  return [batterBoxPosition(batSide)[0] * 0.95, clamp(0.95 + p.y * 0.2, 0.8, 1.25), PLATE_Z];
}

/** 포수가 공을 받는 면 (홈플레이트 뒤) */
const MITT_Z = 1.0;

function traitsOf(pitcher: Live3DPerson | null | undefined, throws: Hand, fatigue: number | undefined): PitcherTraits {
  return { throws, armSlot: pitcher?.armSlot, grades: pitcher?.pitching?.grades, movement: pitcher?.pitching?.movement, control: pitcher?.pitching?.control, fatigue };
}

/** 투구 비행: 릴리스(tR) → 홈플레이트(tA) → 포수 미트. 반환: 홈플레이트 도착 시각 */
function pushPitchPath(tl: Timeline, p: LivePitch, traits: PitcherTraits, tR: number, batSide: Hand): number {
  const R = releasePoint(traits);
  // 몸에 맞는 공은 처음부터 타자 몸 쪽으로 날아감
  const target = p.result === 'hbp' ? bodyTarget(p, batSide) : pitchPlateTarget(p);
  const f = solvePitch({ pitchType: p.pitchType, velocityKmh: p.velocityKmh, from: R, target, traits, id: p.id });
  const tA = tR + f.duration;
  tl.pitchHold = { actorId: 'F:P', t0: 0, tRelease: tR };
  tl.ballHold(R, 0, tR - 0.02);
  for (const k of f.path) tl.ball.push({ t: tR + k.t, pos: k.pos });
  const cm = (m: number) => Math.round(m * 100);
  tl.pitchFlight = {
    tRelease: tR,
    tPlate: tA,
    tMitt: null,
    mitt: null,
    contact: false,
    release: R,
    target,
    traits,
    rpm: f.spin.rpm,
    spinAxis: f.spin.axis,
    zone: pitchZoneLabel(p.x, p.y, batSide),
    horizontalCm: cm(f.horizontal),
    inducedCm: cm(f.induced),
    dropCm: cm(f.drop),
  };
  return tA;
}

/** 홈플레이트를 지난 공이 그대로 날아가 미트에 들어가는 지점·시각 */
function mittPoint(tl: Timeline, tA: number): { pos: Vec3; t: number } {
  const n = tl.ball.length;
  const b = tl.ball[n - 1];
  const a = tl.ball[Math.max(0, n - 3)];
  const dt = Math.max(1e-3, b.t - a.t);
  const v: Vec3 = [(b.pos[0] - a.pos[0]) / dt, (b.pos[1] - a.pos[1]) / dt, (b.pos[2] - a.pos[2]) / dt];
  const T = (MITT_Z - b.pos[2]) / Math.max(15, v[2]);
  return { pos: [b.pos[0] + v[0] * T, Math.max(0.16, b.pos[1] + v[1] * T - (G * T * T) / 2), MITT_Z], t: tA + T };
}

// ─────────────────────────── Cast / idle layout ───────────────────────────

interface Ctx {
  prev: Live3DSnapshot;
  next: Live3DSnapshot;
  dims: FieldDimensions;
  pitcherThrows: Hand;
  batter: Live3DPerson | null;
  batSide: Hand;
  offenseTeamId: string;
  defenseTeamId: string;
}

export function offenseDefense(s: Live3DSnapshot): { off: string; def: string } {
  return s.half === 'top' ? { off: s.away.teamId, def: s.home.teamId } : { off: s.home.teamId, def: s.away.teamId };
}

const UMPIRE_SPOTS: Record<string, Vec3> = {
  HP: [0.15, 0, 2.3],
  '1B': add(FIRST_BASE, [3.2, 0, -1.2]),
  '2B': add(polarToField(-12, 44), [0, 0, 0]),
  '3B': add(THIRD_BASE, [-3.2, 0, -1.2]),
};

type UmpireSignal = 'umpire_call' | 'umpire_punch' | 'umpire_out' | 'umpire_safe' | 'umpire_foul' | 'umpire_fair' | 'umpire_homer' | 'umpire_walk';
/** 베이스 번호 → 담당 심판 (4 = 홈) */
const umpireOf = (base: number): string => `U:${['HP', '1B', '2B', '3B', 'HP'][base] ?? 'HP'}`;

/** 심판 판정 동작. 결과를 알리는 표시일 뿐 판정 자체는 이미 정해져 있음 */
function umpireSignal(tl: Timeline, id: string, t: number, clip: UmpireSignal, look?: Vec3): void {
  tl.key(id, { t, clip, ...(look ? { look } : {}) });
  tl.key(id, { t: t + (clip === 'umpire_homer' ? 2.5 : 1.45), clip: 'idle' });
  tl.end = Math.max(tl.end, t + 0.8);
}

/** 인플레이 타구: 심판들이 자리를 옮겨 보고, 아웃·세이프·페어·홈런을 알림 */
function umpiresInPlay(
  tl: Timeline,
  bb: LiveBattedBall,
  tC: number,
  result: BattedResult,
  /** 주자별 결과: 베이스 · 시각 */
  plays: { base: number; t: number; out: boolean }[]
): void {
  const spray = clamp(bb.sprayDeg, -44, 44);
  const calls: { id: string; t: number; clip: UmpireSignal; look: Vec3 }[] = [];
  const far = polarToField(spray, 80);
  if (bb.outcome === 'hr') {
    for (const u of ['1B', '2B', '3B']) calls.push({ id: `U:${u}`, t: tC + result.flightT * 0.85 + 0.35, clip: 'umpire_homer', look: far });
  } else if (result.caughtInAir && result.catchT !== null) {
    const outfield = OUTFIELD.has(pickFielder(bb));
    calls.push({ id: outfield || Math.abs(spray) < 15 ? 'U:2B' : spray > 0 ? 'U:1B' : 'U:3B', t: result.catchT + 0.3, clip: 'umpire_out', look: far });
  } else if (Math.abs(spray) > 32) {
    calls.push({ id: spray > 0 ? 'U:1B' : 'U:3B', t: tC + 0.55, clip: 'umpire_fair', look: polarToField(spray * 0.8, 45) });
  }
  const caught = result.caughtInAir ? result.catchT ?? -1 : -1;
  for (const p of plays) {
    // 뜬공 타자 아웃은 위에서 알림
    if (p.out && Math.abs(p.t - caught) < 0.05) continue;
    calls.push({ id: umpireOf(p.base), t: p.t + 0.22, clip: p.out ? 'umpire_out' : 'umpire_safe', look: p.base === 4 ? HOME_PLATE : basePosition(p.base) });
  }
  calls.sort((a, b) => a.t - b.t);
  for (const [u, spot] of Object.entries(UMPIRE_SPOTS)) {
    const id = `U:${u}`;
    const mine = calls.filter((c, i) => c.id === id && !calls.slice(0, i).some((o) => o.id === id && c.t - o.t < 1.2));
    const first = mine[0]?.t ?? tC + 3;
    // 2루심은 외야 타구를 따라 나가고, 주심은 마스크 앞에서 비켜나 1루 파울 쪽에서 봄
    const deep = bb.outcome === 'hr' || bb.outcome.startsWith('hit') || OUTFIELD.has(pickFielder(bb));
    const secondBusy = plays.some((p) => p.base === 2);
    const to: Vec3 | null = u === 'HP' ? (plays.some((p) => p.base === 4) ? [2.6, 0, 1.9] : [3.6, 0, -0.4]) : u === '2B' && deep && !secondBusy ? lerp3(spot, polarToField(clamp(spray, -30, 30), 62), 0.5) : null;
    if (to) {
      const t0 = tC + (u === 'HP' ? 0.45 : 0.3);
      const t1 = Math.min(first - 0.15, t0 + dist2D(spot, to) / 4.5);
      if (t1 - t0 > 0.35) tl.move(id, spot, to, t0, t1, 'jog', 'idle', mine[0]?.look ?? far);
      else tl.key(id, { t: tC + 0.2, clip: 'idle' });
    } else tl.key(id, { t: tC + 0.35, clip: 'idle', look: mine[0]?.look ?? far });
    // 접전은 무릎에 손을 짚고 지켜봄
    if (u !== 'HP' && mine[0] && mine[0].clip !== 'umpire_homer' && mine[0].clip !== 'umpire_fair' && !to && first - tC > 1.4) tl.key(id, { t: first - 0.8, clip: 'umpire_ready' });
    mine.forEach((c) => {
      umpireSignal(tl, id, c.t, c.clip, c.look);
      if (c.clip === 'umpire_out' && plays.some((p) => p.out && Math.abs(p.t + 0.22 - c.t) < 0.01)) tl.sound(c.t + 0.2, 'umpire', 0.55);
    });
  }
}

export function baseCast(s: Live3DSnapshot, batter: Live3DPerson | null, runners: (Live3DPerson | null)[], batSide?: Hand): CastMember[] {
  const cast: CastMember[] = [];
  // 양타자: 3D 모델의 좌·우 동작(미러링)은 person.bats 로 정해지므로, 이번 타석에 실제로 서는 타석 방향으로 바꿔 넘김
  // (그대로 'S' 면 좌타석에 서도 우타 동작으로 스윙해 뒤를 보고 치는 것처럼 보임)
  if (batter && batter.bats === 'S' && batSide) batter = { ...batter, bats: batSide };
  for (const pos of FIELD_POSITIONS) {
    cast.push({ actorId: `F:${pos}`, person: s.fielders[pos] ?? null, side: 'defense', role: pos });
  }
  for (const u of Object.keys(UMPIRE_SPOTS)) cast.push({ actorId: `U:${u}`, person: null, side: 'umpire', role: 'U' });
  if (batter) cast.push({ actorId: `O:${batter.id}`, person: batter, side: 'offense', role: 'B' });
  for (const r of runners) {
    if (r && r.id !== batter?.id) cast.push({ actorId: `O:${r.id}`, person: r, side: 'offense', role: 'R' });
  }
  return cast;
}

/** 덕아웃 앞 (홈 = 1루 쪽 +X) */
export const dugoutFront = (home: boolean, i = 0): Vec3 => [(home ? 1 : -1) * (17.2 + (i % 2) * 0.9), 0, -3 + i * 1.05];

/** 덕아웃 앞에서 맞이하는 동료 (이름 없는 선수) */
export function teammates(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i): CastMember => ({ actorId: `T:${i}`, person: null, side: 'offense', role: 'T' }));
}

export function placeIdle(tl: Timeline, s: Live3DSnapshot, batter: Live3DPerson | null, batSide: Hand, t: number, pitcherClip: ClipName): void {
  for (const pos of FIELD_POSITIONS) {
    const home = fielderHome(pos, s.alignment, s.stadium.dims);
    const clip: ClipName = pos === 'P' ? pitcherClip : pos === 'C' ? 'catcher_squat' : 'field_ready';
    tl.key(`F:${pos}`, { t, pos: home, clip, look: HOME_PLATE });
  }
  for (const [u, p] of Object.entries(UMPIRE_SPOTS)) {
    tl.key(`U:${u}`, { t, pos: p, clip: pitcherClip === 'idle' ? 'idle' : u === 'HP' ? 'umpire_stance' : 'umpire_ready', look: u === 'HP' ? [0, 0, -18] : HOME_PLATE });
  }
  if (batter) tl.key(`O:${batter.id}`, { t, pos: batterBoxPosition(batSide), clip: 'bat_stance', look: [batSide === 'R' ? 3 : -3, 0, -0.25] });
  s.bases.forEach((r, i) => {
    if (!r) return;
    const b = basePosition(i + 1);
    // 리드: 다음 베이스 방향으로 3m
    const nxt = basePosition(i + 2 > 3 ? 0 : i + 2);
    const lead = lerp3(b, nxt, i === 2 ? 0.1 : 0.12);
    tl.key(`O:${r.id}`, { t, pos: lead, clip: 'lead', look: HOME_PLATE });
  });
}

export function finalize(
  tl: Timeline,
  key: string,
  cast: CastMember[],
  ctx: Pick<Ctx, 'offenseTeamId' | 'defenseTeamId'>,
  extras: Pick<PlaybackScript, 'highlight' | 'summary' | 'battedBall' | 'pitch'> & { contactT?: number | null; pitchT?: number | null; revealT?: number | null },
  minDuration = 0
): PlaybackScript {
  const actors = [...tl.actors.entries()].map(([actorId, keys]) => ({
    actorId,
    keys: [...keys].sort((a, b) => a.t - b.t),
  }));
  const ball = [...tl.ball].sort((a, b) => a.t - b.t);
  const events = [...tl.events].sort((a, b) => a.t - b.t);
  const lastBall = ball.length ? ball[ball.length - 1].t : 0;
  const duration = Math.max(minDuration, tl.end, lastBall) + 0.35;
  return {
    key,
    duration,
    cast,
    offenseTeamId: ctx.offenseTeamId,
    defenseTeamId: ctx.defenseTeamId,
    ball,
    actors,
    events,
    sounds: [...tl.sounds].sort((a, b) => a.t - b.t),
    caption: tl.caption,
    pitchHold: tl.pitchHold,
    throwHolds: tl.throwHolds,
    // 받은 공은 다시 던지기 전까지 글러브 안에
    receives: tl.receives.map((r) => ({ ...r, until: Math.min(duration + 1, ...tl.throwHolds.filter((h) => h.actorId === r.actorId && h.tRelease > r.t).map((h) => Math.max(r.t, h.tGot))) })),
    pitchFlight: tl.pitchFlight,
    ...extras,
    // 결과 공개는 늦어도 장면이 끝나기 전에
    revealT: typeof extras.revealT === 'number' ? Math.min(extras.revealT, duration - 0.1) : null,
  };
}

/** 진행 중이 아닌 정지 장면 (타석 대기 · 공수교대 · 경기 종료) */
export function planIdle(s: Live3DSnapshot): PlaybackScript {
  const tl = new Timeline();
  const pitcher = s.fielders.P;
  const pitcherThrows: Hand = pitcher?.throws ?? 'R';
  const batter = s.phase === 'HALF_END' || s.isFinal ? null : s.batter;
  const side = battingSide(batter, pitcherThrows);
  const { off, def } = offenseDefense(s);
  // 대기 장면: 투수는 세트 자세(팔을 든 자세) 대신 편하게 서 있음
  placeIdle(tl, s, batter, side, 0, 'idle');
  // 경기가 끝난 뒤에는 마지막 카메라를 그대로 둠
  if (!s.isFinal) tl.mark(0, 'idle');
  const cast = baseCast(s, batter, s.bases, side);
  return finalize(tl, `idle:${s.version}`, cast, { offenseTeamId: off, defenseTeamId: def }, {
    highlight: false,
    summary: { outcome: 'idle', ballCaughtInAir: false, ballOverFence: false, batterEndBase: null },
    battedBall: null,
    pitch: null,
  });
}

// ─────────────────────────── Main planner ───────────────────────────

type RunnerFate = { person: Live3DPerson; start: number; end: number | 'out' };

function computeFates(ctx: Ctx, outcome: LiveBattedBall['outcome'] | 'walk' | 'so' | 'none', isOut: boolean, outBase = 2): RunnerFate[] {
  const { prev, next } = ctx;
  const scored = new Set(next.lastPlay?.scoredRunnerIds ?? []);
  const inningOver = next.phase === 'HALF_END' || next.isFinal;
  const nextIdx = (id: string): number | null => {
    for (let i = 0; i < 3; i++) if (next.bases[i]?.id === id) return i + 1;
    return null;
  };
  const fates: RunnerFate[] = [];
  const runners: { person: Live3DPerson; start: number }[] = [];
  prev.bases.forEach((r, i) => {
    if (r) runners.push({ person: r, start: i + 1 });
  });
  if (ctx.batter) runners.push({ person: ctx.batter, start: 0 });

  // 이닝이 끝나 다음 스냅샷의 주자 정보가 지워진 경우: 아웃 대상만 추론하고 나머지는 잔루 처리
  const leadForced = (): number | null => {
    // 타자 주자부터 이어지는 포스 상황의 가장 앞 주자
    let b = 0;
    while (b < 3 && prev.bases[b]) b++;
    // b = 연속 주자 수 (1루부터)
    return b >= 1 ? b : null;
  };

  for (const r of runners) {
    if (scored.has(r.person.id)) {
      fates.push({ ...r, end: 4 });
      continue;
    }
    const idx = nextIdx(r.person.id);
    if (idx !== null) {
      fates.push({ ...r, end: idx });
      continue;
    }
    if (!inningOver) {
      // 출루 직후 대주자로 교체된 경우: 새 주자가 선 베이스까지는 원래 주자가 달린 것으로 그린다
      const safe = r.start === 0 ? !isOut || outcome === 'fc' : next.outs === prev.outs;
      const swapped = safe
        ? next.bases.findIndex((b, i) => b && i + 1 >= Math.max(1, r.start) && !runners.some((x) => x.person.id === b.id))
        : -1;
      fates.push({ ...r, end: swapped >= 0 ? swapped + 1 : 'out' });
      continue;
    }
    // 이닝 종료
    if (outcome === 'so' || outcome === 'none') {
      fates.push({ ...r, end: r.start === 0 ? 'out' : r.start });
    } else if (outcome === 'dp') {
      const lf = leadForced();
      const out = r.start === 0 || (lf !== null && r.start === 1);
      fates.push({ ...r, end: out ? 'out' : r.start });
    } else if (outcome === 'fc') {
      fates.push({ ...r, end: r.start === outBase - 1 ? 'out' : r.start === 0 ? 1 : r.start });
    } else if (isOut && r.start === 0) {
      fates.push({ ...r, end: 'out' });
    } else if (r.start === 0) {
      fates.push({ ...r, end: 1 });
    } else {
      fates.push({ ...r, end: r.start });
    }
  }
  return fates;
}

/** 타구를 처리할 수비수 (엔진 지정 우선, 없으면 방향으로 추정) */
function pickFielder(bb: LiveBattedBall): string {
  if (bb.fielderPos && (FIELD_POSITIONS as readonly string[]).includes(bb.fielderPos)) return bb.fielderPos;
  const d = bb.sprayDeg;
  if (bb.kind === 'ground' || bb.kind === 'bunt') {
    if (bb.kind === 'bunt') return d > 8 ? '1B' : d < -8 ? '3B' : 'P';
    if (d < -25) return '3B';
    if (d < -4) return 'SS';
    if (d < 22) return '2B';
    return '1B';
  }
  if (d < -15) return 'LF';
  if (d > 15) return 'RF';
  return 'CF';
}

const INFIELDERS = ['1B', '2B', 'SS', '3B'] as const;
/** 땅볼 경로(홈 → spray 방향)에서 수비수까지의 수직 거리 · 경로상 거리 (수비수가 경로 뒤쪽이면 along < 0) */
function pathOffset(spray: number, p: Vec3): { perp: number; along: number } {
  const r = (spray * Math.PI) / 180;
  const dx = Math.sin(r);
  const dz = -Math.cos(r);
  const along = p[0] * dx + p[2] * dz;
  const perp = Math.abs(p[0] * dz - p[2] * dx);
  return { perp, along };
}
/**
 * 내야를 빠져나가는 땅볼 안타: 경로가 내야수 바로 옆(3.5m 이내)을 지나면 가장 가까운 빈 틈으로 방향을 조금 옮긴다
 * (내야수가 코앞에서 공을 그냥 보내는 장면 방지 · 표시 전용, 결과는 엔진 그대로)
 */
function groundHitThroughGap(spray: number, alignment: Alignment | undefined, dims: FieldDimensions): number {
  const homes = INFIELDERS.map((p) => fielderHome(p, alignment, dims));
  const clear = (s: number) => homes.every((h) => {
    const o = pathOffset(s, h);
    return o.along < 0 || o.perp >= 3.5;
  });
  if (clear(spray)) return spray;
  for (let k = 0.5; k <= 16; k += 0.5) {
    for (const s of [spray + k, spray - k]) {
      if (s >= -44 && s <= 44 && clear(s)) return s;
    }
  }
  return spray;
}

function nearestOutfielder(spray: number): string {
  return spray < -15 ? 'LF' : spray > 15 ? 'RF' : 'CF';
}

function coverForBase(base: number, primary: string): string {
  if (base === 1) return primary === '1B' ? 'P' : '1B';
  if (base === 2) return primary === 'SS' || primary === '3B' || primary === 'LF' ? '2B' : 'SS';
  if (base === 3) return primary === '3B' ? 'SS' : '3B';
  return 'C';
}

function airFlightTime(bb: LiveBattedBall, dist: number): number {
  if (bb.isBunt) return 1.5; // 살짝 뜬 번트
  const v = Math.max(20, bb.exitVeloKmh / 3.6);
  const a = (clamp(bb.launchDeg, 5, 75) * Math.PI) / 180;
  if (bb.kind === 'line') return clamp(dist / (v * 0.78), 0.45, 2.6);
  const t = ((2 * v * Math.sin(a)) / G) * 0.86;
  return clamp(t, bb.kind === 'popup' ? 3.2 : 2.4, bb.kind === 'popup' ? 6.2 : 6.4);
}

function airApex(bb: LiveBattedBall, dist: number, T: number): number {
  if (bb.isBunt) return 3.2;
  if (bb.kind === 'line') return clamp(dist * Math.tan((clamp(bb.launchDeg, 4, 25) * Math.PI) / 180) * 0.35, 1.2, 9);
  // 체공 시간 T 의 포물선 최고점: g T^2 / 8 (공기저항 감안 보정)
  return clamp((G * T * T) / 8 * 0.92, 8, 48);
}

/**
 * 공중 타구 (시작~착지/포구 지점 · 도착점·시간·최고 높이는 정해진 값 그대로).
 * 공기 저항으로 앞으로 갈수록 느려져 뒤쪽이 더 가파르게 떨어지고, 당기거나 밀어 친 공은 옆회전(마그누스)으로 파울선 쪽으로 휜다.
 */
function pushAirPath(tl: Timeline, from: Vec3, to: Vec3, t0: number, T: number, apex: number): void {
  const n = Math.max(10, Math.ceil(T / 0.04));
  const drag = clamp(T * 0.19, 0.2, 0.95);
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const far = Math.hypot(dx, dz) || 1;
  const spray = (Math.atan2(to[0], -to[2]) * 180) / Math.PI;
  const bend = far > 45 ? clamp(spray / 30, -1, 1) * far * 0.07 : 0;
  const side = [dz / far, -dx / far];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const s = (1 - Math.exp(-drag * u)) / (1 - Math.exp(-drag));
    const w = Math.pow(u, 0.94);
    const p = lerp3(from, to, s);
    p[1] = from[1] + (to[1] - from[1]) * w + 4 * apex * w * (1 - w);
    p[0] += side[0] * bend * u * (1 - u);
    p[2] += side[1] * bend * u * (1 - u);
    tl.ball.push({ t: t0 + T * u, pos: p });
  }
  tl.end = Math.max(tl.end, t0 + T);
}

/** 땅볼 (튀는 공, 감속) */
function pushGroundPath(tl: Timeline, from: Vec3, to: Vec3, t0: number, T: number, hops: number, hopH: number): void {
  const n = Math.max(10, Math.ceil(T / 0.035));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const s = 1 - Math.pow(1 - u, 1.7);
    const p = lerp3(from, to, s);
    // 시작 높이(배트에 맞은 높이 등)에서 첫 바운드까지 자연스럽게 내려옴
    const drop = Math.max(0, from[1] - 0.12) * Math.max(0, 1 - (s * hops) / 0.5);
    p[1] = 0.12 + drop + Math.abs(Math.sin(Math.PI * hops * s)) * hopH * (1 - s * 0.85);
    tl.ball.push({ t: t0 + T * u, pos: p });
  }
  tl.end = Math.max(tl.end, t0 + T);
}

/** 앞발을 내딛기 시작해 공을 놓을 때까지 (초) */
const THROW_LEAD = 0.42;
/** 송구 (공 + 받는 선수 포구 자세). tGot = 던지는 선수가 공을 잡은 시각. 반환: 도착 시각 */
function throwBall(tl: Timeline, fromActor: string, from: Vec3, toActor: string, to: Vec3, t0: number, speed: number, detail?: string, tGot?: number): number {
  const d = dist2D(from, to);
  const T = clamp(d / speed, 0.25, 3.2);
  const t00 = t0;
  // 직전 위치(글러브 높이 등)에서 던지는 손 높이로 올라간 뒤 송구 (공이 순간이동하지 않게)
  let before: BallKey | null = null;
  for (const k of tl.ball) if (k.t <= t0 + 1e-6 && (!before || k.t >= before.t)) before = k;
  if (before && Math.abs(before.pos[1] - 1.85) > 0.2 && dist2D(before.pos, from) < 1.5) {
    tl.ballLine(withY(from, before.pos[1]), withY(from, 1.85), t0, t0 + 0.12);
    t0 += 0.12;
  }
  // 잡는 동작이 시작되고 나서 던지는 동작으로. 급하면 짧게 던짐
  let busy = -Infinity;
  for (const k of tl.actors.get(fromActor) ?? []) if (k.clip && k.t <= t0 && k.t > busy) busy = k.t;
  const lead = clamp(t0 - busy - 0.1, 0.22, THROW_LEAD);
  tl.key(fromActor, { t: t0 - lead, clip: 'throw', lead, look: to });
  tl.throwHolds.push({ actorId: fromActor, tGot: Math.min(tGot ?? t0 - lead, t0 - lead), tMove: t0 - lead, tRelease: t0 });
  tl.ballLine(withY(from, 1.85), withY(to, 1.35), t0, t0 + T, clamp(d * 0.035, 0.2, 3));
  // 포수의 도루 저지 송구는 낮게 받아 바로 태그, 나머지는 가슴 앞에서 받음
  if (fromActor === 'F:C') tl.key(toActor, { t: t0 + T - 0.2, clip: 'catch_ground', look: from });
  else tl.key(toActor, { t: t0 + T - 0.36, clip: 'catch_throw', look: from });
  tl.receives.push({ actorId: toActor, t: t0 + T });
  tl.sound(t0 + T, 'glove', 0.7);
  const base = [1, 2, 3, 4].find((b) => dist2D(to, basePosition(b)) < 2);
  tl.mark(t00, 'throw', { actorId: toActor, base, pos: to, until: t0 + T, detail: detail ?? (OUTFIELD.has(fromActor.slice(2)) ? 'outfield' : undefined) });
  return t0 + T;
}

/** 베이스 커버 달리기 속도 (m/s) */
const COVER_SPEED = 7.8;
/** 송구 비행 시간 (throwBall 과 같은 식) */
function throwFlightT(from: Vec3, to: Vec3, speed: number): number {
  return clamp(dist2D(from, to) / speed, 0.25, 3.2);
}
/** 베이스 커버: 사람이 달릴 수 있는 속도로 도착 (원하는 시각보다 늦을 수 있음) → 도착 시각 */
function coverRun(tl: Timeline, id: string, from: Vec3, to: Vec3, t0: number, tWant: number): number {
  const arr = Math.max(tWant, t0 + dist2D(from, to) / COVER_SPEED);
  tl.move(id, from, to, t0, arr, 'run', 'field_ready');
  return arr;
}

export interface PlanInput {
  prev: Live3DSnapshot;
  next: Live3DSnapshot;
  /** 특수 연출: 홈런 때 덕아웃 앞에 동료를 세움 */
  special?: boolean;
}

/**
 * 진행 1단계(prev → next)의 재생 스크립트.
 * 새 투구·새 플레이·주자 변화가 없으면 null.
 */
export function planPlayback({ prev: before, next, special }: PlanInput): PlaybackScript | null {
  // 타석 단위로 진행하면 그 사이에 바뀐 투수가 던짐 (예전 투수가 첫 공을 던지는 화면 방지)
  const relieved = before.phase === 'PRE_PA' && before.inning === next.inning && before.half === next.half && next.fielders.P && before.fielders.P?.id !== next.fielders.P.id;
  const prev = relieved ? { ...before, fielders: { ...before.fielders, P: next.fielders.P } } : before;
  const newPitch = next.lastPitch && next.lastPitch.id !== prev.lastPitch?.id ? next.lastPitch : null;
  const newPlay = next.lastPlay && next.lastPlay.seq !== prev.lastPlay?.seq ? next.lastPlay : null;
  const basesChanged = prev.bases.some((b, i) => (b?.id ?? null) !== (next.bases[i]?.id ?? null));
  const sameHalf = prev.inning === next.inning && prev.half === next.half;
  if (!newPitch && !newPlay) {
    if (next.lastPickoff && next.lastPickoff.seq !== prev.lastPickoff?.seq && sameHalf) return planPickoff(prev, next);
    if (basesChanged && sameHalf && next.phase !== 'HALF_END') return planBaseMove(prev, next);
    return null;
  }
  // 앞 스냅샷이 다른 하프이닝이면 (일괄 진행) 상황 재구성이 불가 → 투구만 재생
  const dims = next.stadium.dims;
  const pitcher = prev.fielders.P ?? next.fielders.P;
  const pitcherThrows: Hand = pitcher?.throws ?? 'R';
  const batter = prev.batter ?? next.batter;
  const batSide = battingSide(batter, pitcherThrows);
  const { off, def } = offenseDefense(sameHalf ? prev : next);
  const ctx: Ctx = { prev, next, dims, pitcherThrows, batter, batSide, offenseTeamId: off, defenseTeamId: def };

  const tl = new Timeline();
  const layoutSnap = sameHalf ? prev : next;
  const runnersOnBefore = layoutSnap.bases.some(Boolean);
  placeIdle(tl, layoutSnap, batter, batSide, 0, 'pitch_set');
  const cast = baseCast(layoutSnap, batter, layoutSnap.bases, batSide);
  const batterId = batter ? `O:${batter.id}` : null;
  const key = `ev:${newPitch?.id ?? 'x'}:${newPlay?.seq ?? 'x'}:${next.version}`;
  const rand = makeRand(hashSeed(key));

  tl.mark(0, 'set');

  // 투구 (새 투구가 없는 플레이 = 고의4구 등)
  const W = runnersOnBefore ? 1.05 : 1.55;
  let tR = W;
  let tA = W;
  if (newPitch) {
    tl.key('F:P', { t: 0, clip: runnersOnBefore ? 'pitch_stretch' : 'pitch_windup' });
    tl.key('F:P', { t: tR + 0.05, clip: 'pitch_follow' });
    // 릴리스 전: 공이 투수 글러브 → 던지는 손을 따라감 (pitchHold · 손 위치를 모르면 릴리스까지 숨김)
    tA = pushPitchPath(tl, newPitch, traitsOf(pitcher, pitcherThrows, prev.pitcherFatigue ?? next.pitcherFatigue), tR, batSide);
  } else {
    tR = 0.2;
    tA = 0.4;
  }

  const bb = newPlay?.battedBall ?? null;
  const pitchResult = newPitch?.result ?? null;

  // ── 투구 단독 (타석 진행 중) ──
  if (newPitch && !newPlay) {
    finishPitchOnly(tl, ctx, newPitch, batterId, tA, rand);
    // 결과 공개: 포구·심판 콜 순간 (주자가 움직이면 베이스 도착 순간)
    let revealT = tA + 0.3;
    // 투구 중 도루·폭투 등으로 주자가 바뀐 경우
    if (sameHalf && basesChanged) {
      const endT = moveRunnersByDiff(tl, prev, next, tR + 0.1, pitcherThrows, false);
      tl.end = Math.max(tl.end, endT);
      revealT = Math.max(revealT, endT - 0.5);
    }
    return finalize(tl, key, cast, ctx, {
      highlight: false,
      summary: { outcome: `pitch:${newPitch.result}`, ballCaughtInAir: false, ballOverFence: false, batterEndBase: null },
      battedBall: null,
      pitch: newPitch,
      pitchT: tA,
      revealT,
    });
  }

  const play = newPlay!;
  const banner = next.banner && next.banner.seq !== prev.banner?.seq ? next.banner : null;

  // ── 타구 없는 플레이: 삼진 · 볼넷 · 몸에 맞는 공 · 고의4구 ──
  if (!bb) {
    const isK = play.isOut && (pitchResult === 'called_strike' || pitchResult === 'swinging_strike' || pitchResult === 'foul');
    if (newPitch) finishPitchOnly(tl, ctx, newPitch, batterId, tA, rand, true);
    const fates = computeFates(ctx, isK ? 'so' : 'walk', play.isOut);
    // 맞은 타자는 아파하다가 1루로
    const hbp = pitchResult === 'hbp';
    const tStart = tA + (isK ? 0.9 : hbp ? 1.7 : 0.55);
    let endT = tStart;
    let revealT = isK ? tA + 0.35 : tStart;
    for (const f of fates) {
      const id = `O:${f.person.id}`;
      if (f.end === 'out') {
        // 삼진 타자: 더그아웃 방향으로 퇴장
        const from = f.start === 0 ? batterBoxPosition(batSide) : basePosition(f.start);
        const dug: Vec3 = off === next.home.teamId ? [22, 0, 2] : [-22, 0, 2];
        tl.move(id, from, lerp3(from, dug, (WALK_SPEED * 2.4) / dist2D(from, dug)), tStart, tStart + 2.4, 'walk', 'walk');
        tl.key(id, { t: tStart + 2.45, visible: false });
        endT = Math.max(endT, tStart + 1.6);
      } else {
        const arr = runBases(tl, id, f.start, f.end, tStart, JOG_SPEED, {
          endClip: 'idle',
          gait: 'jog',
          from: f.start === 0 ? batterBoxPosition(batSide) : undefined,
        });
        if (f.end === 4) {
          tl.key(id, { t: arr + 0.8, visible: false });
          tl.sound(arr, 'cheer', 0.9);
          tl.mark(arr, 'score', { actorId: id });
          revealT = Math.max(revealT, arr);
        }
        endT = Math.max(endT, arr);
      }
    }
    if (isK) {
      tl.mark(tA + 0.35, 'strikeout', { actorId: batterId ?? undefined });
      tl.sound(tA, 'strikeout');
      if (banner) tl.caption.push({ t: tA + 0.4, text: banner.title, sub: banner.subtitle, tone: 'big' });
    } else {
      tl.mark(tStart, 'walk', { actorId: batterId ?? undefined });
      if (newPitch) umpireSignal(tl, 'U:HP', tA + 0.35, hbp ? 'umpire_foul' : 'umpire_walk');
      if (hbp) umpireSignal(tl, 'U:HP', tA + 1.85, 'umpire_walk');
      if (banner) tl.caption.push({ t: tStart, text: banner.title, sub: banner.subtitle, tone: 'normal' });
    }
    const highlight = Boolean(banner) || play.scoredRunnerIds.length > 0;
    const batterFate = fates.find((f) => f.start === 0);
    return finalize(tl, key, cast, ctx, {
      highlight,
      summary: {
        outcome: isK ? 'strikeout' : 'walk',
        ballCaughtInAir: false,
        ballOverFence: false,
        batterEndBase: batterFate ? (batterFate.end === 'out' ? null : batterFate.end) : null,
      },
      battedBall: null,
      pitch: newPitch,
      pitchT: newPitch ? tA : null,
      revealT,
    }, endT);
  }

  // ── 인플레이 ──
  const tC = tA;
  const isBuntSwing = bb.kind === 'bunt' || Boolean(bb.isBunt);
  if (batterId) {
    const swingClip: ClipName = isBuntSwing ? 'bunt' : 'swing';
    tl.key(batterId, { t: isBuntSwing ? 0.4 : Math.max(0, tC - SWING_LEAD), clip: swingClip });
    if (tl.pitchFlight) tl.pitchFlight.contact = !isBuntSwing;
  }
  tl.sound(tC, 'bat', bb.outcome === 'hr' ? 1.15 : isBuntSwing ? 0.35 : 0.9);
  // 타격 지점 = 투구가 도착한 지점 (공이 순간이동하지 않게 · 투구가 없는 플레이는 기본 지점)
  const plate = newPitch ? pitchPlateTarget(newPitch) : null;
  const contact: Vec3 = plate ? [plate[0], clamp(plate[1], 0.3, 1.5), plate[2]] : [batSide === 'R' ? -0.35 : 0.35, 0.85, -0.45];
  const result = planBattedBall(tl, ctx, bb, contact, tC, rand);
  const fates = computeFates(ctx, bb.outcome, play.isOut, bb.outBase);

  // 주자 이동
  const runStart = tC + (bb.kind === 'fly' || bb.kind === 'popup' ? 0.15 : 0.1);
  // 타자는 스윙 마무리 뒤 타석에서 출발 (번트는 바로)
  const batterRunStart = tC + (isBuntSwing ? 0.15 : 0.32);
  const batterFrom = batterBoxPosition(batSide);
  let endT = result.settleT;
  const plays: { base: number; t: number; out: boolean }[] = [];
  // 결과 공개 시각: 홈런 = 담장을 넘는 순간, 뜬공 = 포구, 땅볼 = 송구 도착, 안타 = 타자 주자 도착 (득점이 있으면 홈인까지)
  const isHr = bb.outcome === 'hr';
  const outTimes = Object.values(result.outAtBase);
  let revealT = isHr
    ? tC + result.flightT * 0.85
    : result.caughtInAir && result.catchT !== null
      ? result.catchT
      : play.isOut && outTimes.length > 0
        ? Math.max(...outTimes)
        : tC + result.flightT;
  // 안타: 홈까지 오는 주자와 장타를 친 타자는 송구가 끝난 직후 도착하도록 속도를 맞춤 (앞 주자부터 차례로)
  const scorers = fates.filter((f) => f.end === 4).sort((a, b) => b.start - a.start);
  const finish: { id: string; base: number; t: number }[] = [];
  for (const f of fates) {
    const id = `O:${f.person.id}`;
    const speed = bb.outcome === 'hr' ? TROT_SPEED : RUN_SPEED;
    if (isHr && result.trotT !== undefined && f.end !== 'out') {
      // 타자는 타구를 바라보다 1루 쪽으로 천천히 걸어 나가고, 주자는 베이스로 돌아와 기다림 → 축포 뒤 함께 돎
      const go = result.trotT;
      let from = batterFrom;
      if (f.start === 0) {
        const w0 = tC + 1.7;
        from = lerp3(batterFrom, FIRST_BASE, Math.min(0.3, (WALK_SPEED * 0.9 * (go - w0)) / dist2D(batterFrom, FIRST_BASE)));
        tl.key(id, { t: tC + 1, clip: 'idle', look: polarToField(clamp(bb.sprayDeg, -44, 44), 90) });
        tl.move(id, batterFrom, from, w0, go, 'walk', 'jog');
      } else {
        const bag = basePosition(f.start);
        tl.move(id, lerp3(bag, basePosition(f.start + 1 > 3 ? 0 : f.start + 1), f.start === 3 ? 0.1 : 0.12), bag, tC + 1, tC + 2.6, 'walk', 'idle');
      }
      const arr = runBases(tl, id, f.start, f.end, go, speed, { from: f.start === 0 ? from : undefined, endClip: f.end === 4 ? 'celebrate' : 'idle' });
      if (f.end === 4) {
        tl.mark(arr, 'score', { actorId: id });
        tl.key(id, { t: arr + 1.0, visible: false });
        tl.sound(arr, 'cheer', 0.6);
      }
      endT = Math.max(endT, arr);
      continue;
    }
    if (f.start === 0 && batterId) tl.key(id, { t: batterRunStart, pos: batterFrom, clip: 'run' });
    if (f.end === 'out') {
      const target = f.start + 1;
      const outAt = result.outAtBase[target] ?? result.settleT;
      plays.push({ base: target, t: outAt, out: true });
      // 아웃 주자: 공보다 늦게 도착
      const stopShort = target === 1 && f.start === 0 ? 0 : 1.6;
      let start = f.start === 0 ? batterRunStart : runStart;
      if (bb.outcome === 'out' && (bb.kind === 'fly' || bb.kind === 'line' || bb.kind === 'popup') && f.start > 0) {
        // 뜬공 아웃 뒤 귀루 실패 상황은 드물다 → 베이스 근처에서 멈춤
        start = runStart;
      }
      const arr = runBases(tl, id, f.start, Math.min(4, target), start, RUN_SPEED * 0.92, {
        arriveBy: outAt + 0.3,
        endClip: f.start === 0 ? 'run' : 'slide',
        stopShortM: stopShort,
        from: f.start === 0 ? batterFrom : undefined,
      });
      // 1루를 지나쳐 달리며 속도를 줄임
      if (f.start === 0 && target === 1 && stopShort === 0) tl.move(id, FIRST_BASE, add(FIRST_BASE, [3.6, 0, -3.9]), arr, arr + 1.3, 'run', 'idle');
      walkOff(tl, id, Math.max(arr, outAt) + 1.3, Math.max(arr, outAt) + 2.6, off === next.home.teamId);
      endT = Math.max(endT, arr);
    } else {
      let start = f.start === 0 ? batterRunStart : runStart;
      // 희생플라이: 포구 후 태그업
      if ((bb.outcome === 'sf' || (bb.outcome === 'out' && bb.kind !== 'ground')) && f.start > 0 && f.end !== f.start) {
        start = Math.max(runStart, result.catchT ?? runStart);
      }
      if (bb.outcome !== 'hr' && f.end === f.start && f.start > 0) {
        // 제자리: 짧게 스타트했다가 귀루
        const b = basePosition(f.start);
        const toward = lerp3(b, basePosition(f.start + 1 > 3 ? 0 : f.start + 1), 0.16);
        tl.move(id, b, toward, runStart, runStart + 0.8, 'run', 'lead');
        tl.move(id, toward, b, runStart + 1.2, runStart + 2.2, 'run', 'idle');
        continue;
      }
      const late = result.throwEnd === undefined ? null : f.end === 4 ? result.throwEnd + 0.9 + scorers.indexOf(f) * 0.9 : f.start === 0 && f.end > 1 ? result.throwEnd + 1 : null;
      const natural = start + ((f.end - f.start) * dist2D(HOME_PLATE, FIRST_BASE)) / speed;
      const arr = runBases(tl, id, f.start, f.end, start, speed, {
        arriveBy: late !== null && natural < late ? late : undefined,
        slideAtEnd: f.end === 4 && result.throwHome,
        from: f.start === 0 ? batterFrom : undefined,
        endClip: f.end === 4 ? (bb.outcome === 'hr' ? 'celebrate' : 'idle') : 'idle',
      });
      if (result.throwEnd !== undefined && (f.start === 0 || f.end === 4)) {
        let last = arr;
        const back = Math.max(result.throwEnd + 0.25, arr + 1.4);
        if (f.start === 0 && f.end === 1 && back - result.throwEnd < 1.2) {
          // 단타: 1루를 돌아 2루를 노리다가, 송구가 들어온 뒤 1루로 뛰어 돌아옴
          // (베이스 라인 옆에 선 1루수와 겹치지 않게 안쪽으로)
          const turn = add(lerp3(FIRST_BASE, basePosition(2), 0.17), [-1.6, 0, 1.6]);
          tl.move(id, FIRST_BASE, turn, arr, arr + 1.2, 'run', 'lead', basePosition(2));
          last = back + 1.5;
          tl.move(id, turn, FIRST_BASE, back, last, 'run', 'idle');
        }
        if (last >= result.throwEnd + 0.5) finish.push({ id, base: f.end, t: last });
      }
      // 공이 함께 온 베이스만 세이프를 알림
      if (!isHr && tl.events.some((e) => e.type === 'throw' && e.base === f.end && e.until !== undefined && Math.abs(e.until - arr) < 1.3)) plays.push({ base: f.end, t: arr, out: false });
      if (!isHr && (f.end === 4 || (f.start === 0 && !play.isOut))) revealT = Math.max(revealT, arr);
      if (f.end === 4) {
        tl.mark(arr, 'score', { actorId: id });
        tl.key(id, { t: arr + 1.0, visible: false });
        tl.sound(arr, 'cheer', bb.outcome === 'hr' ? 0.6 : 0.95);
        if (bb.outcome !== 'hr') tl.sound(arr + 0.9, 'chant', 0.9); // 득점 → 응원단 북·박수
      }
      endT = Math.max(endT, arr);
    }
  }

  // 마지막 주자 장면은 하나만: 홈으로 들어오는 주자 → 없으면 타자 주자
  const hero = finish.sort((a, b) => b.base - a.base || a.t - b.t)[0];
  if (hero && result.throwEnd !== undefined) tl.mark(result.throwEnd + 0.12, 'final_run', { actorId: hero.id, base: hero.base, until: hero.t });

  umpiresInPlay(tl, bb, tC, result, plays);

  // 홈런: 덕아웃 앞에 나와 기다리는 동료 (담장을 넘기면 환호)
  if (isHr && special) {
    const home = off === next.home.teamId;
    teammates(4).forEach((m, i) => {
      cast.push(m);
      const at = dugoutFront(home, i);
      tl.key(m.actorId, { t: 0, pos: at, clip: 'idle', look: HOME_PLATE, visible: false });
      tl.key(m.actorId, { t: tC + 1.2, visible: true });
      tl.key(m.actorId, { t: tC + result.flightT * 0.85 + i * 0.13, clip: 'celebrate' });
    });
  }

  if (banner) {
    const tone = banner.kind === 'homerun' || banner.kind === 'walkoff' ? 'gold' : 'big';
    tl.caption.push({ t: Math.max(tC + 0.3, revealT), text: banner.title, sub: banner.subtitle, tone });
  }

  const batterFate = fates.find((f) => f.start === 0);
  const highlight =
    Boolean(banner) || play.isHit || play.scoredRunnerIds.length > 0 || bb.outcome === 'dp' || bb.outcome === 'hr';
  return finalize(tl, key, cast, ctx, {
    highlight,
    summary: {
      outcome: bb.outcome,
      ballCaughtInAir: result.caughtInAir,
      ballOverFence: result.overFence,
      batterEndBase: batterFate ? (batterFate.end === 'out' ? null : batterFate.end) : null,
    },
    battedBall: bb,
    pitch: newPitch,
    contactT: tC,
    pitchT: newPitch ? tA : null,
    revealT: Math.max(tC + 0.3, revealT),
  }, Math.min(endT, result.settleT + 14));
}

const OFFSPEED = new Set<string>(['체인지업', '서클체인지업', '포크볼', '스플리터', '커브', '너클커브', '슬러브', '너클볼']);

function finishPitchOnly(
  tl: Timeline,
  ctx: Ctx,
  p: LivePitch,
  batterId: string | null,
  tA: number,
  rand: () => number,
  terminal = false
): void {
  const res = p.result;
  if (batterId) {
    // 느린 공에 헛스윙: 타이밍이 조금 빨라 배트가 먼저 지나감
    if (res === 'swinging_strike') tl.key(batterId, { t: Math.max(0, tA - SWING_LEAD - (OFFSPEED.has(p.pitchType) ? 0.07 : 0)), clip: 'swing_miss' });
    else if (res === 'foul') tl.key(batterId, { t: Math.max(0, tA - SWING_LEAD), clip: 'swing' });
    else if (res === 'bunt_foul') tl.key(batterId, { t: 0.5, clip: 'bunt' });
    else if (res === 'ball' && rand() < 0.25) tl.key(batterId, { t: tA - 0.12, clip: 'check_swing' });
    // 타석이 끝난 투구(삼진·볼넷)는 바로 걸어 나가므로 다시 자세를 잡지 않음
    if (!terminal) tl.key(batterId, { t: tA + 0.9, clip: 'bat_stance' });
  }
  if (res === 'foul' || res === 'bunt_foul') {
    if (tl.pitchFlight) tl.pitchFlight.contact = res === 'foul';
    tl.sound(tA, 'bat', res === 'foul' ? 0.55 : 0.3);
    if (res === 'foul') tl.sound(tA + 0.35, 'ooh', 0.7); // 관중 '오~'
    const left = rand() < 0.5;
    const back = res === 'foul' && rand() < 0.45;
    const P = pitchPlateTarget(p);
    const to: Vec3 = back
      ? [(rand() - 0.5) * 14, 6 + rand() * 6, 24]
      : res === 'bunt_foul'
        ? [left ? -7 : 7, 0.1, -4]
        : polarToField(left ? -52 - rand() * 18 : 52 + rand() * 18, 38 + rand() * 25, 3);
    if (res === 'bunt_foul') pushGroundPath(tl, P, to, tA, 1.1, 2, 0.3);
    else pushAirPath(tl, P, to, tA, back ? 0.7 : 1.5, back ? 1.2 : 9);
    tl.mark(tA, 'foul', { pos: to, detail: back ? 'back' : 'side' });
    umpireSignal(tl, 'U:HP', tA + (back ? 0.35 : 0.75), 'umpire_foul');
    tl.end = Math.max(tl.end, tA + 1.6);
    return;
  }
  if (res === 'hbp') {
    // 몸에 맞고 힘없이 앞으로 떨어져 구름
    const bp = bodyTarget(p, ctx.batSide);
    const drop: Vec3 = [bp[0] * 0.55, 0.05, bp[2] - 1.1];
    const roll: Vec3 = [bp[0] * 0.3, 0.05, bp[2] - 1.9];
    tl.ballLine(bp, drop, tA, tA + 0.5, 0.12);
    tl.ballLine(drop, roll, tA + 0.5, tA + 1.2);
    tl.ballHold(roll, tA + 1.2, tA + 2.6);
    if (batterId) tl.key(batterId, { t: Math.max(0, tA - 0.2), clip: 'hit_by_pitch' });
    tl.sound(tA, 'mitt', 0.5);
    tl.sound(tA + 0.15, 'ooh', 0.8);
    tl.end = Math.max(tl.end, tA + 1.2);
    return;
  }
  // 포수 미트
  const mitt = mittPoint(tl, tA);
  tl.ballLine(pitchPlateTarget(p), mitt.pos, tA, mitt.t);
  tl.ballHold(mitt.pos, mitt.t, tA + 0.6);
  if (tl.pitchFlight) Object.assign(tl.pitchFlight, { tMitt: mitt.t, mitt: mitt.pos });
  tl.sound(mitt.t, 'mitt', res === 'ball' ? 0.6 : 0.9);
  if (!terminal) tl.mark(tA + 0.35, 'call', { detail: res });
  if (res === 'called_strike' || (terminal && res === 'swinging_strike')) {
    umpireSignal(tl, 'U:HP', tA + 0.25, terminal ? 'umpire_punch' : 'umpire_call');
    tl.sound(tA + 0.3, 'umpire', 0.8);
  } else if (res === 'swinging_strike') umpireSignal(tl, 'U:HP', tA + 0.4, 'umpire_call');
  else if (!terminal) tl.key('U:HP', { t: tA + 0.7, clip: 'idle' });
  tl.end = Math.max(tl.end, tA + (terminal ? 0.8 : 1.15));
}

/** 홈런: 담장을 넘은 뒤 축포를 보여 주는 시간 (초) */
const HR_SHOW_S = 6.3;
interface BattedResult {
  /** 홈런: 베이스를 돌기 시작하는 시각 */
  trotT?: number;
  settleT: number;
  flightT: number;
  catchT: number | null;
  caughtInAir: boolean;
  overFence: boolean;
  throwHome: boolean;
  /** 안타: 외야 송구가 도착하는 시각 (그 뒤에 주자의 마지막 장면) */
  throwEnd?: number;
  /** 베이스별 아웃 확정(공 도착) 시각 */
  outAtBase: Record<number, number>;
}

function planBattedBall(tl: Timeline, ctx: Ctx, bb: LiveBattedBall, contact: Vec3, tC: number, rand: () => number): BattedResult {
  const dims = ctx.dims;
  const spray = clamp(bb.sprayDeg, -44, 44);
  const fence = fenceDistanceAt(dims, spray);
  const primary = pickFielder(bb);
  const pid = `F:${primary}`;
  const pHome = fielderHome(primary, ctx.prev.alignment, dims);
  const outAtBase: Record<number, number> = {};
  const res: BattedResult = {
    settleT: tC + 2,
    flightT: 0,
    catchT: null,
    caughtInAir: false,
    overFence: false,
    throwHome: false,
    outAtBase,
  };

  // ── 홈런 ──
  if (bb.outcome === 'hr') {
    const D = Math.max(bb.distanceM, fence + 6 + rand() * 4);
    const land = polarToField(spray, D, (D - fence) * 0.42 + dims.fenceHeightM + 1);
    // 높은 담장 쪽 홈런은 담장을 확실히 넘긴 높이에서 떨어짐
    if (dims.highWall && spray >= dims.highWall.fromDeg) land[1] = Math.max(land[1], dims.highWall.heightM + 0.6);
    const T = clamp(D / ((Math.max(140, bb.exitVeloKmh) / 3.6) * 0.62), 3.6, 6.2);
    const apex = clamp(D * Math.tan((clamp(bb.launchDeg, 18, 45) * Math.PI) / 180) * 0.3, 22, 46);
    pushAirPath(tl, contact, land, tC, T, apex);
    tl.ballHold(land, tC + T, tC + T + 0.5);
    // 담장을 넘는 순간 축포 → 축포가 터지는 동안 타자는 타구를 보며 걸어 나가고 → 그 뒤 베이스를 돎
    const overT = tC + T * 0.85;
    res.trotT = overT + HR_SHOW_S;
    tl.sound(tC + 0.35, 'ooh', 0.9);
    tl.sound(overT, 'homerun');
    tl.sound(overT, 'fireworks'); // 화면 축포는 이 신호에 발사
    tl.sound(overT + 2.3, 'fireworks'); // 두 번째 묶음
    tl.sound(res.trotT, 'chant');
    tl.sound(tC + T, 'cheer', 1.2);
    tl.mark(tC, 'contact', { detail: 'hr', pos: land });
    tl.mark(overT, 'over_fence', { pos: land, until: res.trotT });
    tl.mark(res.trotT, 'trot', { actorId: `O:${ctx.batter?.id ?? ''}` });
    // 외야수: 담장까지 따라갔다가 포기
    const of = OUTFIELD.has(primary) ? primary : nearestOutfielder(spray);
    const ofHome = fielderHome(of, ctx.prev.alignment, dims);
    const wall = polarToField(spray, fence - WALL_CLEAR_M);
    tl.move(`F:${of}`, ofHome, wall, tC + 0.25, tC + T - 0.4, 'run', 'idle', land);
    res.flightT = T;
    res.overFence = true;
    res.settleT = res.trotT;
    return res;
  }

  // ── 공중 타구 아웃 / 희생플라이 ──
  const airOut =
    (bb.outcome === 'out' || bb.outcome === 'sf') && (bb.kind === 'fly' || bb.kind === 'line' || bb.kind === 'popup');
  if (airOut) {
    const maxD = OUTFIELD.has(primary) ? fence - 2.5 : 55;
    let D = clamp(bb.distanceM, bb.kind === 'popup' ? 8 : 12, maxD);
    if (!OUTFIELD.has(primary) && bb.kind !== 'popup' && bb.kind !== 'line') D = Math.min(D, 45);
    // 이마 앞 높이에서 글러브로 받음
    let catchPt = polarToField(spray, D, 1.95);
    let T = airFlightTime(bb, D);
    // 수비수가 사람 속도로 닿을 수 있는 곳에서 잡도록 포구 지점을 수비수 쪽으로 당김 (표시 전용)
    for (let k = 0; k < 3; k++) {
      const reach = Math.max(1.5, (T - 0.55) * 7.6);
      const d = dist2D(pHome, catchPt);
      if (d <= reach) break;
      const p = lerp3(pHome, catchPt, reach / d);
      D = Math.max(bb.kind === 'popup' ? 8 : 12, Math.hypot(p[0], p[2]));
      catchPt = withY(p, 1.95);
      T = airFlightTime(bb, D);
    }
    const apex = airApex(bb, D, T);
    pushAirPath(tl, contact, catchPt, tC, T, apex);
    const catchT = tC + T;
    // 수비수는 공보다 먼저 도착해 기다림
    const runT = dist2D(pHome, catchPt) / 7.6;
    const arrive = Math.min(catchT - 0.35, tC + 0.25 + runT);
    // 몸은 공이 떨어지는 자리보다 한 뼘 뒤에
    const stand = lerp3(withY(contact, 0), withY(catchPt, 0), 1 + 0.38 / Math.max(1, dist2D(contact, catchPt)));
    tl.move(pid, pHome, stand, tC + 0.25, Math.max(tC + 0.4, arrive), 'run', 'catch_fly', contact);
    tl.key(pid, { t: catchT - 0.45, clip: 'catch_fly', look: contact });
    tl.sound(catchT, 'glove', 0.8);
    res.caughtInAir = true;
    res.catchT = catchT;
    res.flightT = T;
    tl.mark(tC, 'contact', { detail: bb.kind === 'popup' ? 'popup' : bb.kind === 'line' ? 'line' : 'fly', pos: catchPt });
    tl.mark(catchT, 'catch', { actorId: pid, pos: catchPt });
    // 포구 후 송구 (희생플라이 → 홈, 그 외 → 내야 커트맨)
    const holdEnd = catchT + 0.55;
    tl.ballHold(catchPt, catchT, holdEnd);
    if (bb.outcome === 'sf') {
      res.throwHome = true;
      const arr = throwBall(tl, pid, catchPt, 'F:C', [0, 0, 0.8], holdEnd, OF_THROW_SPEED, undefined, catchT);
      res.settleT = arr + 0.6;
    } else {
      const cut = OUTFIELD.has(primary) ? (spray < 0 ? 'SS' : '2B') : 'P';
      const cutPos = fielderHome(cut, ctx.prev.alignment, dims);
      const arr = throwBall(tl, pid, catchPt, `F:${cut}`, cutPos, holdEnd, OUTFIELD.has(primary) ? OF_THROW_SPEED : IF_THROW_SPEED, undefined, catchT);
      res.settleT = arr + 0.3;
    }
    for (let b = 1; b <= 4; b++) outAtBase[b] = catchT;
    return res;
  }

  // ── 땅볼 처리 (아웃·병살·야수선택·희생번트·실책) ──
  const isGroundPlay = bb.kind === 'ground' || bb.kind === 'bunt';
  if (isGroundPlay && bb.outcome !== 'hit1' && bb.outcome !== 'hit2' && bb.outcome !== 'hit3') {
    const isBunt = bb.kind === 'bunt';
    const fielderDist = isBunt ? clamp(bb.distanceM, 6, 14) : clamp(Math.hypot(pHome[0], pHome[2]) - (OUTFIELD.has(primary) ? 0 : 1.5), 6, 48);
    const I = polarToField(spray, fielderDist, 0.25);
    const v = Math.max(18, bb.exitVeloKmh / 3.6);
    const T = isBunt ? clamp(fielderDist / 6, 1.0, 2.0) : clamp(fielderDist / (v * 0.55), 0.45, 2.4);
    pushGroundPath(tl, contact, I, tC, T, isBunt ? 2 : 3, isBunt ? 0.25 : 0.9);
    const fieldT = tC + T;
    tl.move(pid, pHome, I, tC + 0.12, Math.max(tC + 0.3, fieldT - 0.12), 'run', 'catch_ground', contact);
    tl.sound(fieldT, 'glove', 0.6);
    tl.mark(tC, 'contact', { detail: isBunt ? 'bunt' : 'ground', pos: I });
    res.flightT = T;
    let t = fieldT + 0.5;
    if (bb.outcome === 'error') {
      // 포구 실책: 공이 글러브를 맞고 튕겨 나감 → 늦은 처리
      const bobble = add(I, [(rand() - 0.5) * 4, 0, -2.5]);
      tl.mark(fieldT, 'error', { actorId: pid, pos: I });
      tl.ballLine(withY(I, 0.4), withY(bobble, 0.15), fieldT, fieldT + 0.6, 0.5);
      tl.move(pid, I, bobble, fieldT + 0.2, fieldT + 1.1, 'run', 'catch_ground');
      const cover1 = coverForBase(1, primary);
      const c1Arr = coverRun(tl, `F:${cover1}`, fielderHome(cover1, ctx.prev.alignment, dims), add(FIRST_BASE, [0.6, 0, -0.4]), tC + 0.2, tC + 1.6);
      const arr = throwBall(tl, pid, bobble, `F:${cover1}`, FIRST_BASE, Math.max(fieldT + 1.6, c1Arr - throwFlightT(bobble, FIRST_BASE, IF_THROW_SPEED) + 0.1), IF_THROW_SPEED, undefined, fieldT + 1.1);
      res.settleT = arr + 0.5;
      return res;
    }
    // 글러브로 잡아 (지면 높이) 몸 앞으로 끌어올림
    tl.ballLine(withY(I, 0.12), withY(I, 1.2), fieldT, fieldT + 0.25);
    tl.ballHold(withY(I, 1.2), fieldT + 0.25, t);
    if (bb.outcome === 'dp' || bb.outcome === 'fc') {
      // 선행 주자 포스아웃
      let leadBase = 2;
      if (ctx.prev.bases[0] && ctx.prev.bases[1]) leadBase = ctx.prev.bases[2] ? 4 : 3;
      if (bb.outBase) leadBase = bb.outBase;
      if (bb.outcome === 'dp') leadBase = 2;
      const coverPos = coverForBase(leadBase, primary);
      const basePt = leadBase === 4 ? ([0, 0, 0.5] as Vec3) : basePosition(leadBase);
      const coverId = `F:${coverPos}`;
      if (coverId === pid) {
        // 직접 베이스 터치 (공을 잡은 자리에서 베이스까지 달려감)
        tl.receives.push({ actorId: pid, t: fieldT });
        const touchT = t - 0.1 + dist2D(I, basePt) / COVER_SPEED;
        tl.move(pid, I, basePt, t - 0.1, touchT, 'run', 'tag');
        tl.ballLine(withY(I, 1.2), withY(basePt, 1.1), t, touchT);
        t = touchT + 0.1;
        outAtBase[leadBase] = t;
      } else {
        const coverArr = coverRun(tl, coverId, fielderHome(coverPos, ctx.prev.alignment, dims), basePt, tC + 0.15, t - 0.1);
        const relT = Math.max(t, coverArr - throwFlightT(I, basePt, IF_THROW_SPEED) + 0.1);
        if (relT > t) tl.ballHold(withY(I, 1.2), t, relT);
        t = throwBall(tl, pid, I, coverId, basePt, relT, IF_THROW_SPEED, bb.outcome === 'dp' ? 'dp' : undefined, fieldT);
        outAtBase[leadBase] = t;
      }
      if (bb.outcome === 'dp') {
        const c1 = coverForBase(1, coverPos);
        const c1Arr = coverRun(tl, `F:${c1}`, fielderHome(c1, ctx.prev.alignment, dims), add(FIRST_BASE, [0.5, 0, -0.4]), tC + 0.2, tC + 1.4);
        const relT = Math.max(t + 0.36, c1Arr - throwFlightT(basePt, FIRST_BASE, IF_THROW_SPEED) + 0.1);
        tl.ballHold(withY(basePt, 1.3), t, relT);
        const t2 = throwBall(tl, coverId, basePt, `F:${c1}`, FIRST_BASE, relT, IF_THROW_SPEED, 'dp', t);
        outAtBase[1] = t2;
        res.settleT = t2 + 0.6;
      } else {
        res.settleT = t + 0.8;
      }
      return res;
    }
    // 일반 땅볼 아웃 · 희생번트 → 1루 송구
    // 1루수가 1루 가까이에서 잡으면 직접 베이스 터치 (투수가 먼 거리를 무리하게 커버하지 않게)
    const c1 = primary === '1B' && dist2D(I, FIRST_BASE) < 11 ? '1B' : coverForBase(1, primary);
    const c1Id = `F:${c1}`;
    if (c1Id !== pid) {
      const c1Arr = coverRun(tl, c1Id, fielderHome(c1, ctx.prev.alignment, dims), add(FIRST_BASE, [0.5, 0, -0.4]), tC + 0.15, tC + 1.2);
      const relT = Math.max(t, c1Arr - throwFlightT(I, FIRST_BASE, IF_THROW_SPEED) + 0.1);
      if (relT > t) tl.ballHold(withY(I, 1.2), t, relT);
      const arr = throwBall(tl, pid, I, c1Id, FIRST_BASE, relT, IF_THROW_SPEED, undefined, fieldT);
      outAtBase[1] = arr;
      res.settleT = arr + 0.6;
    } else {
      tl.receives.push({ actorId: pid, t: fieldT });
      tl.move(pid, I, FIRST_BASE, t, t + dist2D(I, FIRST_BASE) / 6.5, 'run', 'tag');
      tl.ballHold(withY(FIRST_BASE, 1.1), t + dist2D(I, FIRST_BASE) / 6.5, t + dist2D(I, FIRST_BASE) / 6.5 + 0.4);
      outAtBase[1] = t + dist2D(I, FIRST_BASE) / 6.5;
      res.settleT = outAtBase[1] + 0.6;
    }
    return res;
  }

  // ── 안타 (단타·2루타·3루타) 및 기타(뜬공 실책 등) ──
  const of = OUTFIELD.has(primary) ? primary : nearestOutfielder(spray);
  const ofId = `F:${of}`;
  const ofHome = fielderHome(of, ctx.prev.alignment, dims);
  let landD: number;
  if (bb.outcome === 'hit1') landD = bb.kind === 'ground' ? clamp(bb.distanceM, 38, 62) : clamp(bb.distanceM, 42, fence - 22);
  else if (bb.outcome === 'hit2') landD = clamp(bb.distanceM, fence - 28, fence - 6);
  else if (bb.outcome === 'hit3') landD = clamp(bb.distanceM, fence - 18, fence - 4);
  else landD = clamp(bb.distanceM, 30, fence - 10);
  // 안타는 외야수 정면이 아닌 곳에 떨어지도록 방향 보정 (공중 포구로 보이지 않게)
  let hitSpray = spray;
  // 땅볼 안타: 내야수 사이 빈 틈으로 빠져나가게
  if (bb.kind === 'ground' && bb.outcome !== 'error') hitSpray = groundHitThroughGap(hitSpray, ctx.prev.alignment, dims);
  if (bb.outcome !== 'error' && bb.kind !== 'ground') {
    const ofSpray = (Math.atan2(ofHome[0], -ofHome[2]) * 180) / Math.PI;
    if (Math.abs(hitSpray - ofSpray) < 9 && Math.abs(landD - Math.hypot(ofHome[0], ofHome[2])) < 14) {
      hitSpray = clamp(ofSpray + (hitSpray >= ofSpray ? 11 : -11), -43, 43);
    }
  }
  const fenceH = fenceDistanceAt(dims, hitSpray);
  landD = Math.min(landD, fenceH - 4);
  const land = polarToField(hitSpray, landD, 0.12);
  let ballStop: Vec3;
  let rollT: number;
  // 몸을 날린 내야수 (베이스 커버도 맡으면 그 자리에서 일어나 출발)
  let diverPos: string | null = null;
  let diveTo: Vec3 | null = null;
  let diveT = 0;
  let T: number;
  if (bb.kind === 'ground') {
    const v = Math.max(22, bb.exitVeloKmh / 3.6);
    T = clamp(landD / (v * 0.62), 1.0, 3.6);
    pushGroundPath(tl, contact, land, tC, T, 4, 0.8);
    // 내야를 빠져나간 공은 멈추지 않고 달려 나오는 외야수 쪽으로 계속 굴러감 (외야수가 공 앞에서 잡음)
    //  — 내야 바로 뒤에 공이 멈춰 내야수 옆에서 외야수를 기다리는 장면 방지
    const ofDepth = Math.hypot(ofHome[0], ofHome[2]);
    //  (장타는 담장 앞까지 · 어떤 경우에도 뒤로 굴러가지 않게)
    const stopD = bb.outcome === 'hit2' || bb.outcome === 'hit3' ? Math.max(landD, fenceH - WALL_BALL_M) : Math.max(landD + 0.5, Math.min(fenceH - 6, Math.max(landD + 4, landD + (ofDepth - landD) * 0.5)));
    ballStop = polarToField(hitSpray, stopD, 0.12);
    rollT = clamp((stopD - landD) / 7, 0.4, 3.2);
    pushGroundPath(tl, land, ballStop, tC + T, rollT, 1, 0.15);
    // 경로에 가장 가까운 내야수가 몸을 날리지만 닿지 않음 (공이 그 지점을 지나는 순간에 맞춰)
    let diver: (typeof INFIELDERS)[number] | null = null;
    let best = Infinity;
    for (const pos of INFIELDERS) {
      const o = pathOffset(hitSpray, fielderHome(pos, ctx.prev.alignment, dims));
      if (o.along > 0 && o.along < landD && o.perp < best) {
        best = o.perp;
        diver = pos;
      }
    }
    if (diver && best < 9) {
      const ifHome = fielderHome(diver, ctx.prev.alignment, dims);
      const o = pathOffset(hitSpray, ifHome);
      const near = polarToField(hitSpray, o.along, 0);
      const passT = tC + T * (1 - Math.pow(1 - clamp(o.along / landD, 0, 1), 1 / 1.7));
      const diveEnd = Math.max(tC + 0.35, passT);
      // 몸을 날리는 거리: 사람 속도(약 8m/s)로 갈 수 있는 만큼만
      const frac = Math.min(clamp(1 - 1.6 / Math.max(1.6, best), 0.35, 0.8), ((diveEnd - tC - 0.1) * 8) / Math.max(0.1, dist2D(ifHome, near)));
      diveTo = lerp3(ifHome, near, frac);
      diveT = diveEnd;
      diverPos = diver;
      tl.move(`F:${diver}`, ifHome, diveTo, tC + 0.1, diveEnd, 'run', 'catch_ground', land);
    }
  } else {
    T = airFlightTime(bb, landD);
    const apex = airApex(bb, landD, T);
    pushAirPath(tl, contact, land, tC, T, apex);
    // 바운드 후 굴러감 (장타는 담장까지)
    const rollTo =
      bb.outcome === 'hit2' || bb.outcome === 'hit3'
        ? polarToField(hitSpray, fenceH - WALL_BALL_M, 0.12)
        : polarToField(hitSpray, landD + 6, 0.12);
    rollT = clamp(dist2D(land, rollTo) / 9, 0.5, 2.6);
    pushGroundPath(tl, land, rollTo, tC + T, rollT, 2, 1.1);
    ballStop = rollTo;
    if (bb.outcome === 'hit2' || bb.outcome === 'hit3') tl.sound(tC + T + rollT, 'mitt', 0.4);
  }
  const ballStopT = tC + T + rollT;
  // 외야수: 공이 멈춘 뒤 도착 (공중 포구 불가)
  const ofArrive = Math.max(ballStopT + (bb.outcome === 'hit3' ? 0.9 : 0.35), tC + 0.3 + dist2D(ofHome, ballStop) / 8.2);
  tl.move(ofId, ofHome, polarToField(hitSpray, Math.hypot(ballStop[0], ballStop[2]) - 0.65), tC + 0.25, ofArrive, 'run', 'catch_ground', ballStop);
  tl.ballHold(withY(ballStop, 0.15), ballStopT, ofArrive);
  tl.mark(tC, 'contact', { detail: landD < 45 && bb.kind === 'ground' ? 'ground' : 'hit', pos: land });
  tl.mark(ofArrive, 'gather', { actorId: ofId, pos: ballStop, base: bb.outcome === 'hit3' ? 3 : bb.outcome === 'hit2' ? 2 : 1 });
  // 내야로 송구 (타자의 진루 베이스 다음)
  const targetBase = bb.outcome === 'hit1' ? 2 : 3;
  const coverPos = coverForBase(targetBase, of);
  const coverId = `F:${coverPos}`;
  const basePt = basePosition(targetBase);
  const coverFrom = coverPos === diverPos && diveTo ? diveTo : fielderHome(coverPos, ctx.prev.alignment, dims);
  const coverT0 = coverPos === diverPos && diveTo ? diveT + 0.45 : tC + 0.3;
  const coverArr = coverRun(tl, coverId, coverFrom, add(basePt, [0.6, 0, 0.6]), coverT0, Math.max(tC + 2.0, coverT0 + 0.3));
  const relT = Math.max(ofArrive + 0.5, coverArr - throwFlightT(ballStop, basePt, OF_THROW_SPEED) + 0.1);
  tl.ballHold(withY(ballStop, 1.2), ofArrive + 0.35, relT);
  const arr = throwBall(tl, ofId, ballStop, coverId, basePt, relT, OF_THROW_SPEED, undefined, ofArrive);
  tl.ballHold(withY(basePt, 1.2), arr, arr + 0.6);
  tl.sound(tC + T, 'cheer', 0.9);
  res.flightT = T;
  res.settleT = arr + 0.4;
  if (bb.outcome !== 'error') res.throwEnd = arr;
  res.caughtInAir = false;
  return res;
}

/** 도루 태그 자리: 달려오는 주자와 겹치지 않게 베이스 바로 뒤 */
function behindBag(base: number): Vec3 {
  const a = basePosition(base - 1);
  const b = basePosition(base);
  return lerp3(a, b, 1 + 0.55 / dist2D(a, b));
}

/** 투구 없이(또는 투구 중) 주자 위치만 바뀐 경우의 주자·송구 연출. 반환: 종료 시각 */
function moveRunnersByDiff(tl: Timeline, prev: Live3DSnapshot, next: Live3DSnapshot, t0: number, pitcherThrows: Hand, throwFromPitch: boolean): number {
  const nextIdx = (id: string): number | null => {
    for (let i = 0; i < 3; i++) if (next.bases[i]?.id === id) return i + 1;
    return null;
  };
  const offRunsPrev = prev.half === 'top' ? prev.awayRuns : prev.homeRuns;
  const offRunsNext = next.half === 'top' ? next.awayRuns : next.homeRuns;
  let runsLeft = Math.max(0, offRunsNext - offRunsPrev);
  const scored = new Set(next.lastPlay?.scoredRunnerIds ?? []);
  let endT = t0 + 0.5;
  let thrown = false;
  const home: Vec3 = [0, 0, 1.2];
  // 3루 주자부터 처리 (득점 우선 배정)
  for (let i = 2; i >= 0; i--) {
    const r = prev.bases[i];
    if (!r) continue;
    const id = `O:${r.id}`;
    const start = i + 1;
    const idx = nextIdx(r.id);
    let end: number | null = idx;
    if (end === null && (scored.has(r.id) || runsLeft > 0)) {
      end = 4;
      runsLeft = Math.max(0, runsLeft - 1);
    }
    if (end === start) continue;
    if (end === null) {
      // 도루 실패 · 견제사
      const target = Math.min(4, start + 1);
      const arr = runBases(tl, id, start, target, t0, RUN_SPEED, { slideAtEnd: true, stopShortM: 1.25 });
      walkOff(tl, id, arr + 1.45, arr + 2.6, prev.half === 'bottom');
      tl.mark(t0, 'steal', { actorId: id, base: target, until: arr });
      const cover = coverForBase(target, 'C');
      const bp = target === 4 ? ([0, 0, 0.5] as Vec3) : behindBag(target);
      tl.move(`F:${cover}`, fielderHome(cover, prev.alignment, prev.stadium.dims), bp, t0 + 0.25, arr - 0.3, 'run', 'tag');
      if (throwFromPitch) tl.ballLine(releasePoint({ throws: pitcherThrows }), [0, 1, 0.9], t0 + 0.85, t0 + 1.3);
      // 공이 주자보다 한 발 먼저
      throwBall(tl, 'F:C', home, `F:${cover}`, bp, Math.max(t0 + 1.4, arr - 0.15 - throwFlightT(home, bp, 34)), 34);
      thrown = true;
      umpireSignal(tl, umpireOf(target), arr + 0.3, 'umpire_out', target === 4 ? HOME_PLATE : basePosition(target));
      tl.sound(arr + 0.5, 'umpire', 0.6);
      endT = Math.max(endT, arr + 0.6);
    } else {
      const arr = runBases(tl, id, start, end, t0, RUN_SPEED, { slideAtEnd: true });
      tl.mark(t0, 'steal', { actorId: id, base: end, until: arr });
      if (end === 4) tl.key(id, { t: arr + 0.9, visible: false });
      if (throwFromPitch && !thrown && end === start + 1 && end < 4) {
        // 도루 성공: 베이스 커버와 포수 송구가 간발의 차로 늦음
        const cover = coverForBase(end, 'C');
        const bp = behindBag(end);
        tl.move(`F:${cover}`, fielderHome(cover, prev.alignment, prev.stadium.dims), bp, t0 + 0.25, arr - 0.3, 'run', 'tag');
        tl.ballLine(releasePoint({ throws: pitcherThrows }), [0, 1, 0.9], t0 + 0.85, t0 + 1.3);
        throwBall(tl, 'F:C', home, `F:${cover}`, bp, Math.max(t0 + 1.4, arr + 0.2 - throwFlightT(home, bp, 34)), 34);
        thrown = true;
        umpireSignal(tl, umpireOf(end), arr + 0.3, 'umpire_safe', basePosition(end));
      }
      // 일어설 때까지
      endT = Math.max(endT, arr + (throwFromPitch ? 1.3 : 0.5));
    }
  }
  return endT;
}

/** 견제구: 투수가 1·2루로 송구, 주자는 리드에서 귀루 (견제사 · 악송구 진루 포함) */
function planPickoff(prev: Live3DSnapshot, next: Live3DSnapshot): PlaybackScript {
  const po = next.lastPickoff!;
  const tl = new Timeline();
  const throws: Hand = prev.fielders.P?.throws ?? 'R';
  const batter = prev.batter;
  const batSide = battingSide(batter, throws);
  const { off, def } = offenseDefense(prev);
  const dims = prev.stadium.dims;
  placeIdle(tl, prev, batter, batSide, 0, 'pitch_set');
  const cast = baseCast(prev, batter, prev.bases, batSide);
  const bag = basePosition(po.base);
  const nextBag = basePosition(po.base + 1);
  const lead = lerp3(bag, nextBag, 0.12);
  const mound = fielderHome('P', prev.alignment, dims);
  const cover = po.base === 1 ? '1B' : 'SS';
  const flight = throwFlightT(mound, bag, 32);
  const covered = coverRun(tl, `F:${cover}`, fielderHome(cover, prev.alignment, dims), bag, 0.05, 0.9);
  const tR = Math.max(0.75, covered - flight + 0.05);
  tl.ballHold(withY(mound, 1.85), 0, tR);
  tl.pitchHold = { actorId: 'F:P', t0: 0, tRelease: tR };
  tl.key('F:P', { t: Math.max(0.1, tR - 0.4), look: bag });
  const tA = throwBall(tl, 'F:P', mound, `F:${cover}`, bag, tR, 32);
  tl.throwHolds = []; // 견제구는 pitchHold 가 손을 따라감
  tl.mark(0, 'set');
  const id = `O:${po.runnerId}`;
  tl.mark(Math.max(0.2, tR - 0.35), 'pickoff', { actorId: id, base: po.base });
  let endT = tA + 1.1;
  let revealT = tA + 0.2;
  if (po.result === 'error') {
    // 악송구: 공이 뒤로 빠지고 주자는 다음 베이스로
    tl.receives = [];
    const past = lerp3(mound, bag, 1.45);
    tl.ballLine(withY(bag, 1.35), withY(past, 0.12), tA, tA + 0.8, 0.4);
    tl.move(id, lead, bag, tR, tA, 'run', 'lead');
    const arr = tA + 0.25 + dist2D(bag, nextBag) / RUN_SPEED;
    tl.move(id, bag, nextBag, tA + 0.25, arr, 'run', 'idle');
    tl.caption.push({ t: tA + 0.2, text: '견제 악송구', tone: 'normal' });
    endT = arr + 0.4;
    revealT = arr;
  } else {
    const back = po.result === 'out' ? tA + 0.2 : tA - 0.12;
    if (po.result === 'out' || headFirst(id, po.base, 0.6)) {
      // 몸을 던져 손으로 귀루
      const from = Math.max(0.1, back - 0.75);
      const touch = lerp3(bag, lead, Math.min(0.6, 1.05 / Math.max(0.1, dist2D(bag, lead))));
      tl.key(id, { t: from, pos: lead, clip: 'run' });
      tl.key(id, { t: from + 0.3, pos: lerp3(lead, touch, 0.35), clip: 'slide_head' });
      tl.key(id, { t: Math.max(from + 0.4, back), pos: touch });
      endT = tA + 1.7;
    } else tl.move(id, lead, bag, Math.max(0.1, back - 0.75), back, 'run', 'idle');
    if (po.result === 'out') {
      walkOff(tl, id, tA + 1.3, tA + 2.4, prev.half === 'bottom');
      tl.caption.push({ t: tA + 0.25, text: '견제 아웃!', tone: 'big' });
      tl.sound(tA + 0.3, 'umpire', 0.8);
      umpireSignal(tl, umpireOf(po.base), tA + 0.3, 'umpire_out', bag);
      endT = tA + 2;
    } else {
      umpireSignal(tl, umpireOf(po.base), tA + 0.3, 'umpire_safe', bag);
      tl.caption.push({ t: tR, text: `${po.base}루 견제`, tone: 'normal' });
    }
  }
  return finalize(tl, `pickoff:${po.seq}:${next.version}`, cast, { offenseTeamId: off, defenseTeamId: def }, {
    highlight: po.result !== 'safe',
    summary: { outcome: `pickoff_${po.result}`, ballCaughtInAir: false, ballOverFence: false, batterEndBase: null },
    battedBall: null,
    pitch: null,
    revealT,
  }, endT);
}

/** 도루 등 투구 없이 주자만 바뀐 경우 */
function planBaseMove(prev: Live3DSnapshot, next: Live3DSnapshot): PlaybackScript {
  const tl = new Timeline();
  const pitcher = prev.fielders.P;
  const pitcherThrows: Hand = pitcher?.throws ?? 'R';
  const batter = prev.batter;
  const batSide = battingSide(batter, pitcherThrows);
  const { off, def } = offenseDefense(prev);
  placeIdle(tl, prev, batter, batSide, 0, 'pitch_set');
  const cast = baseCast(prev, batter, prev.bases, batSide);
  tl.key('F:P', { t: 0.1, clip: 'pitch_stretch' });
  tl.key('F:P', { t: 1.2, clip: 'pitch_follow' });
  const outsBefore = prev.outs;
  const endT = Math.max(1.5, moveRunnersByDiff(tl, prev, next, 0.35, pitcherThrows, true));
  const anyOut = next.outs > outsBefore;
  return finalize(tl, `base:${next.version}`, cast, { offenseTeamId: off, defenseTeamId: def }, {
    highlight: true,
    summary: { outcome: anyOut ? 'caught_stealing' : 'steal', ballCaughtInAir: false, ballOverFence: false, batterEndBase: null },
    battedBall: null,
    pitch: null,
    revealT: Math.max(0.5, endT - 0.5),
  }, endT);
}

/** 테스트·디버그용: 스크립트의 공 궤적 최대 지면 거리 */
export function maxBallDistance(script: PlaybackScript): number {
  let m = 0;
  for (const k of script.ball) m = Math.max(m, Math.hypot(k.pos[0], k.pos[2]));
  return m;
}

/** 테스트·디버그용: 페어 지역에서 공이 담장을 넘었는지 (공 위치마다 그 방향의 담장 거리와 비교) */
export function ballCrossesFence(script: PlaybackScript, dims: FieldDimensions, marginM = 0.5): boolean {
  for (const k of script.ball) {
    const spray = (Math.atan2(k.pos[0], -k.pos[2]) * 180) / Math.PI;
    if (Math.abs(spray) > 45) continue;
    if (Math.hypot(k.pos[0], k.pos[2]) > fenceDistanceAt(dims, spray) + marginM) return true;
  }
  return false;
}

export { HOME_PLATE, SECOND_BASE };
