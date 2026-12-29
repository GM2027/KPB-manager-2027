/**
 * 리플레이 — 방금 재생한 장면 기록(공 궤적·선수 위치·동작)을 그대로 다른 각도·느린 속도로 다시 보여 줌
 * 경기 결과를 다시 계산하지 않는다. 새 데이터를 만들지 않고 '어느 구간을 어떤 카메라로'만 정한다.
 */
import type { CameraShot, PlaybackScript } from '../types';
import type { Vec3 } from '../fieldGeometry';
import { isTense, type GameSituation } from './director';

export interface ReplaySegment {
  t0: number;
  t1: number;
  /** 재생 속도 (0.25 · 0.5) */
  speed: number;
  shot: CameraShot;
  follow?: 'ball' | string;
  base?: number;
  pos?: Vec3;
}

export type ReplayReason = 'homerun' | 'great_catch' | 'strikeout' | 'steal' | 'score' | 'close_play' | 'double_play';

export interface ReplayPlan {
  reason: ReplayReason;
  segments: ReplaySegment[];
}

/** 야수가 이 거리 이상 달려가 잡으면 호수비 */
const GREAT_RUN_M = 21;

/** 다시 보여 줄 만한 장면이면 구간 목록, 아니면 null */
export function replayPlan(s: PlaybackScript, g: GameSituation): ReplayPlan | null {
  const o = s.summary.outcome;
  // 교체·이닝·종료 같은 사이 장면은 다시 보여 주지 않음
  if (o.startsWith('scene:') || o === 'idle') return null;
  const end = s.duration - 0.05;
  const seg = (t0: number, t1: number, speed: number, shot: CameraShot, extra: Partial<ReplaySegment> = {}): ReplaySegment => ({
    t0: Math.max(0, t0),
    t1: Math.min(end, t1),
    speed,
    shot,
    ...extra,
  });
  const plan = (reason: ReplayReason, segments: ReplaySegment[]): ReplayPlan | null => {
    const ok = segments.filter((x) => x.t1 - x.t0 > 0.2);
    return ok.length ? { reason, segments: ok } : null;
  };
  const contact = s.contactT ?? 0;
  const batter = s.cast.find((c) => c.role === 'B')?.actorId;
  const gold = s.caption.some((c) => c.tone === 'gold');

  if (o === 'hr') {
    const over = s.events.find((e) => e.type === 'over_fence');
    return plan('homerun', [
      seg(contact - 0.55, contact + 0.35, 0.25, 'batter'),
      ...(over ? [seg(over.t - 1.1, over.t + 0.9, 0.5, 'landing', { follow: 'ball', pos: over.pos })] : []),
    ]);
  }
  const caught = s.events.find((e) => e.type === 'catch');
  if (s.summary.ballCaughtInAir && caught?.actorId) {
    const track = s.actors.find((a) => a.actorId === caught.actorId);
    const from = track?.keys.find((k) => k.pos)?.pos;
    if (from && caught.pos && Math.hypot(caught.pos[0] - from[0], caught.pos[2] - from[2]) >= GREAT_RUN_M)
      return plan('great_catch', [seg(caught.t - 1.2, caught.t + 0.5, 0.5, 'fielder', { follow: caught.actorId })]);
  }
  if (o === 'strikeout' && s.pitchFlight && isTense(g)) {
    const f = s.pitchFlight;
    return plan('strikeout', [seg(f.tRelease - 0.15, f.tPlate + 0.35, 0.25, 'catcher')]);
  }
  const steal = s.events.find((e) => e.type === 'steal');
  if ((o === 'steal' || o === 'caught_stealing') && steal) {
    const arr = steal.until ?? s.duration - 0.6;
    return plan('steal', [seg(arr - 0.9, arr + 0.45, 0.5, steal.base === 4 ? 'plate' : 'runner', { base: steal.base, follow: steal.actorId })]);
  }
  // 홈 승부: 송구와 주자가 비슷하게 들어온 득점
  const home = s.events.find((e) => e.type === 'throw' && e.base === 4);
  const score = s.events.find((e) => e.type === 'score');
  if (home && score && Math.abs((home.until ?? home.t) - score.t) < 0.9)
    return plan('close_play', [seg(score.t - 1, score.t + 0.5, 0.5, 'plate', { base: 4, follow: score.actorId })]);
  if (o === 'dp') {
    const t = s.events.filter((e) => e.type === 'throw');
    if (t.length && (g.risp || g.clutch)) return plan('double_play', [seg(t[0].t - 0.3, (t[t.length - 1].until ?? t[0].t + 1.2) + 0.25, 0.5, 'first')]);
  }
  // 끝내기·역전 등 결정적 득점
  if (gold || (score && g.clutch)) return plan('score', [seg(contact - 0.5, contact + 0.4, 0.25, 'batter', { follow: batter }), ...(score ? [seg(score.t - 0.9, score.t + 0.4, 0.5, 'plate', { base: 4, follow: score.actorId })] : [])]);
  return null;
}

/** 구간 재생 속도: 구간 시작·끝에서는 조금 빠르게, 결정적 순간에 가장 느리게 (Speed Ramp) */
export function segmentSpeed(seg: ReplaySegment, t: number): number {
  const u = Math.min(1, Math.max(0, (t - seg.t0) / Math.max(1e-3, seg.t1 - seg.t0)));
  const edge = Math.max(0, 1 - Math.min(u, 1 - u) / 0.18);
  return seg.speed * (1 + 0.6 * edge * edge);
}
