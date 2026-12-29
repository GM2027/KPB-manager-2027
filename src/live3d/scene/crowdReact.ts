/**
 * 3D 중계 — 경기 장면에 따른 관중 반응 (표시 전용 · 이미 정해진 재생 장면만 읽음)
 *
 * 같은 플레이라도 두 팀 응원석이 다르게 반응한다: 홈런 = 친 팀은 모두 일어나 환호 · 맞은 팀은 탄식.
 */
import type { PlaybackScript } from '../types';

/** 관중 반응 종류 (셰이더와 같은 번호) */
export const REACT = { none: 0, good: 1, big: 2, clap: 3, bad: 4 } as const;
export type ReactKind = (typeof REACT)[keyof typeof REACT];

export interface CrowdMoment {
  /** 재생 시각 (초) */
  t: number;
  /** 반응하는 응원석: 공격 팀 · 수비 팀 */
  side: 'offense' | 'defense';
  kind: ReactKind;
  /** 지속 시간 (초) · 함께 반응하는 정도 0~1 */
  sec: number;
  power: number;
}

export function crowdMoments(s: PlaybackScript): CrowdMoment[] {
  const out: CrowdMoment[] = [];
  const add = (t: number, side: CrowdMoment['side'], kind: ReactKind, sec: number, power = 1) => out.push({ t: Math.max(0, t), side, kind, sec, power });
  const o = s.summary.outcome;
  const pitch = s.pitchT ?? 0;
  const hit = s.contactT ?? pitch;
  const shown = s.revealT ?? hit + 1;
  const walkoff = s.caption.some((c) => c.tone === 'gold') && o !== 'hr';
  // 득점: 주자가 홈을 밟는 순간의 함성
  const runs = s.sounds.filter((x) => x.cue === 'cheer' && x.t > pitch + 0.2).map((x) => x.t);

  if (o === 'hr') {
    // 맞는 순간 술렁임 → 넘어가면 모두 일어남
    const over = s.sounds.find((x) => x.cue === 'cheer')?.t ?? hit + 3;
    add(hit + 0.35, 'offense', REACT.good, 3.2, 0.9);
    add(Math.max(hit + 1, over - 0.8), 'offense', REACT.big, 11);
    add(over + 0.2, 'defense', REACT.bad, 7);
    return out;
  }
  if (o === 'strikeout') {
    add(pitch + 0.25, 'defense', REACT.good, 3.4, 0.85);
    add(pitch + 0.7, 'offense', REACT.bad, 2.6, 0.7);
  } else if (o === 'walk') {
    add(shown, 'offense', REACT.clap, 2.8, 0.9);
  } else if (o === 'hit1' || o === 'hit2' || o === 'hit3' || o === 'error') {
    const extra = o === 'hit2' || o === 'hit3';
    add(hit + (o === 'error' ? 1.2 : 0.7), 'offense', extra ? REACT.big : REACT.good, extra ? 5.5 : 3.8, extra ? 0.92 : 0.9);
    if (extra || o === 'error') add(hit + 1.8, 'defense', REACT.bad, 3, 0.7);
  } else if (o === 'dp') {
    add(shown, 'defense', REACT.big, 4.2, 0.85);
    add(shown + 0.3, 'offense', REACT.bad, 3.2, 0.9);
  } else if (o === 'out' || o === 'fc') {
    add(shown, 'defense', REACT.clap, 2.4, 0.9);
  } else if (o === 'sf') {
    add(shown, 'offense', REACT.good, 3.4, 0.9);
  } else if (o === 'steal') {
    add(Math.max(1, s.duration - 2.2), 'offense', REACT.good, 3, 0.85);
  } else if (o === 'caught_stealing' || o === 'pickoff_out') {
    add(Math.max(1, s.duration - 2.2), 'defense', REACT.good, 3.4, 0.9);
    add(Math.max(1, s.duration - 1.8), 'offense', REACT.bad, 2.4, 0.7);
  } else if (o === 'pitch:called_strike' || o === 'pitch:swinging_strike') {
    add(pitch + 0.3, 'defense', REACT.clap, 1.5, 0.5);
  }
  if (runs.length) {
    add(runs[0], 'offense', REACT.big, 4.5 + Math.min(3, runs.length) * 0.8, 0.96);
    add(runs[0] + 0.4, 'defense', REACT.bad, 4.2, 0.9);
  }
  if (walkoff) add(shown, 'offense', REACT.big, 14);
  return out.sort((a, b) => a.t - b.t);
}

/** 응원단 구호에 맞춰 응원하는 정도 0~1: 공격 팀 응원석 · 주자가 많을수록 커짐 */
export function chantLevel(s: PlaybackScript, isPostseason: boolean): number {
  const runners = Math.max(0, s.cast.filter((c) => c.side === 'offense' && c.role !== 'T').length - 1);
  return Math.min(0.95, 0.42 + runners * 0.13 + (isPostseason ? 0.15 : 0));
}
