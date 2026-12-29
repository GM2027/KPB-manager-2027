import { createContext, type MutableRefObject } from 'react';
import type { Vec3 } from '../fieldGeometry';
import { segmentSpeed, type ReplayPlan } from '../broadcast/replay';
import type { ActorKey, BallKey, CameraShot, ClipName, PlaybackScript } from '../types';

export interface PlaybackState {
  script: PlaybackScript;
  /** 스크립트 기준 재생 시각 (초, 1배속 기준) */
  t: number;
  rate: number;
  /** 관중 흥분도 0~1 (함성 시 상승 후 감쇠) */
  excite: number;
  replay: boolean;
  /** 리플레이 구간 목록 (없으면 '투구 다시보기' — 장면 전체를 천천히) · 지금 구간 번호 */
  plan?: ReplayPlan | null;
  segment?: number;
  /** 이 장면은 앞 장면과 이어지지 않음 → 선수 위치를 바로 옮김 (장면 전환 시각) */
  snapAtMs?: number;
  /** 지금 켜진 카메라 (표시·점검용) */
  shot?: CameraShot;
  cameraState?: string;
  /** 사용자 고정 카메라 (null = 자동 연출) */
  cameraOverride: CameraShot | 'free' | null;
  /** 장면 전환(새 스크립트) 시각 — 선수 위치 보간 완화용 */
  switchedAtMs: number;
  /** 실시간으로 계산된 공 위치 (카메라 추적용) */
  ballPos: Vec3 | null;
  actorPos: Map<string, Vec3>;
  /** 투수 손 위치 (공 쥐기용): 글러브 주머니 · 던지는 손 손가락 쪽 — 3D 모델 선수만 갱신 */
  handPos?: Map<string, { glove: Vec3; throw: Vec3; t: number }>;
  /** 직전 프레임에 재생 시각이 나아간 양 (초) — 동작·공이 같은 시계를 쓰도록 모션도 이 값만큼 진행 */
  step: number;
  /** 이번 투구의 실제 비행 경로 (릴리스 순간의 손 위치에서 다시 계산) */
  flight?: { key: string; path: BallKey[] } | null;
}

/** 재생 속도 배율: 리플레이는 천천히, 투구가 날아가는 동안은 슬로모션 */
export function playSpeed(st: PlaybackState): number {
  if (!st.replay) return 1;
  const seg = st.plan?.segments[st.segment ?? 0];
  if (seg) return segmentSpeed(seg, st.t);
  const f = st.script.pitchFlight;
  if (f && st.t > f.tRelease - 0.12 && st.t < (f.tMitt ?? f.tPlate + 0.06) + 0.02) return 0.2;
  return 0.6;
}

export const PlaybackContext = createContext<MutableRefObject<PlaybackState> | null>(null);

export function samplePos(keys: ActorKey[], t: number): Vec3 | null {
  let prev: ActorKey | null = null;
  let next: ActorKey | null = null;
  for (const k of keys) {
    if (!k.pos) continue;
    if (k.t <= t) prev = k;
    else {
      next = k;
      break;
    }
  }
  if (!prev) return next?.pos ?? null;
  if (!next) return prev.pos!;
  const u = Math.min(1, Math.max(0, (t - prev.t) / Math.max(1e-4, next.t - prev.t)));
  const a = prev.pos!;
  const b = next.pos!;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

export function sampleClip(keys: ActorKey[], t: number): { clip: ClipName; since: number } | null {
  let out: { clip: ClipName; since: number } | null = null;
  for (const k of keys) {
    if (k.t > t) break;
    if (k.clip) out = { clip: k.clip, since: k.t };
  }
  if (!out) {
    const first = keys.find((k) => k.clip);
    if (first?.clip) out = { clip: first.clip, since: 0 };
  }
  return out;
}

export function sampleLook(keys: ActorKey[], t: number): Vec3 | null {
  let out: Vec3 | null = null;
  for (const k of keys) {
    if (k.t > t) break;
    if (k.look) out = k.look;
  }
  return out;
}

export function sampleVisible(keys: ActorKey[], t: number): boolean {
  let v = true;
  for (const k of keys) {
    if (k.t > t) break;
    if (k.visible !== undefined) v = k.visible;
  }
  return v;
}

/** 공 위치 (구간 밖이면 null = 숨김) */
export function sampleBall(keys: BallKey[], t: number): Vec3 | null {
  if (keys.length === 0) return null;
  if (t < keys[0].t || t > keys[keys.length - 1].t) return null;
  let lo = 0;
  let hi = keys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = keys[lo];
  const b = keys[hi];
  const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return [a.pos[0] + (b.pos[0] - a.pos[0]) * u, a.pos[1] + (b.pos[1] - a.pos[1]) * u, a.pos[2] + (b.pos[2] - a.pos[2]) * u];
}
