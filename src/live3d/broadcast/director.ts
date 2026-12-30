/**
 * 방송 카메라 ① Broadcast Director — 어떤 장면을 어느 카메라로 보여 줄지 결정 (순수 함수 · 표시 전용)
 *
 * 재생 장면의 경기 이벤트(투구·타격·포구·송구·주루·득점·교체…)와 경기 상황을 읽어 '카메라 요청'을 만든다.
 * 요청을 실제로 받아들일지(최소 유지 시간·우선순위·쿨다운)는 stateMachine, 카메라 위치는 cameraRig 가 맡는다.
 * 무작위 전환은 없다: 같은 장면·같은 상황이면 항상 같은 연출.
 */
import type { BroadcastEvent, CameraShot, Live3DSnapshot, PlaybackScript } from '../types';
import type { Vec3 } from '../fieldGeometry';

/** 카메라 상태: 기본 중계 · 공/주자 추적 · 짧은 컷어웨이 · 특수 연출 · 리플레이 */
export type CameraState = 'BASE' | 'FOLLOW' | 'CUTAWAY' | 'SPECIAL' | 'REPLAY';

export interface ShotRequest {
  /** 재생 시각 (초) */
  t: number;
  shot: CameraShot;
  state: CameraState;
  /** 높을수록 먼저 (투구 100 · 홈 승부 80 · 타구 추적 70 · 주자 50 · 반응 20) */
  priority: number;
  /** 최소 유지 시간 (실제 초) */
  min: number;
  /** 이 재생 시각이 지나면 기본 카메라로 돌아감 */
  until?: number;
  /** 'ball' 또는 선수 */
  follow?: 'ball' | string;
  base?: number;
  pos?: Vec3;
  /** 즉시 컷 / 부드러운 이동 */
  cut: boolean;
  /** 최소 유지 시간·쿨다운을 무시 (투구를 놓치지 않기 위해) */
  force?: boolean;
}

export interface GameSituation {
  inning: number;
  outs: number;
  balls: number;
  strikes: number;
  /** 주자: 득점권 · 만루 */
  risp: boolean;
  loaded: boolean;
  /** 7회 이후 2점 차 이내 */
  clutch: boolean;
  isPostseason: boolean;
}

export function situationOf(s: Live3DSnapshot): GameSituation {
  return {
    inning: s.inning,
    outs: s.outs,
    balls: s.balls,
    strikes: s.strikes,
    risp: Boolean(s.bases[1] || s.bases[2]),
    loaded: s.bases.every(Boolean),
    clutch: s.inning >= 7 && Math.abs(s.homeRuns - s.awayRuns) <= 2,
    isPostseason: s.isPostseason,
  };
}

/** 긴장감 있는 승부처: 만루 · 득점권 2사 · 접전 후반 득점권 */
export const isTense = (g: GameSituation): boolean => g.loaded || (g.risp && (g.outs === 2 || g.clutch));

export interface DirectorOptions {
  rate: number;
  /** 자동 카메라 전환 (끄면 타구만 따라감) */
  autoCut: boolean;
  /** 특수 연출 (소개·클로즈업·덕아웃·관중석) */
  special: boolean;
}

/** 배속별 연출 단계: 2 = 모두 · 1 = 타구·주루·득점만 · 0 = 타구 추적만 */
export const directingTier = (o: DirectorOptions): 0 | 1 | 2 => (!o.autoCut || o.rate >= 8 ? 0 : o.rate > 2 ? 1 : 2);

/** 재생 장면 → 카메라 요청 (시각순) */
export function direct(s: PlaybackScript, g: GameSituation, o: DirectorOptions): ShotRequest[] {
  const tier = directingTier(o);
  const special = o.special && tier === 2;
  const out: ShotRequest[] = [];
  const ev = s.events;
  const first = (type: BroadcastEvent['type'], after = -1) => ev.find((e) => e.type === type && e.t > after);
  const batter = s.cast.find((c) => c.role === 'B')?.actorId;
  const add = (r: Partial<ShotRequest> & Pick<ShotRequest, 't' | 'shot'>) =>
    out.push({ state: 'CUTAWAY', priority: 20, min: 1, cut: true, ...r, t: Math.max(0, r.t) });
  const tense = isTense(g);
  // 주자 화면은 (홈 송구를 뺀) 마지막 송구가 끝난 뒤에만
  const thrown = Math.max(-1, ...ev.filter((e) => e.type === 'throw' && e.base !== 4).map((e) => e.until ?? e.t + 1));

  for (const e of ev) {
    switch (e.type) {
      // ── 투구 전후 ──
      case 'idle':
        add({ t: e.t, shot: 'broadcast', state: 'BASE', priority: 5, min: 0 });
        break;
      case 'set':
        add({ t: e.t, shot: 'broadcast', state: 'BASE', priority: 100, min: 0, force: true });
        break;
      case 'call': {
        if (tier < 2) break;
        // 판정 반응: 헛스윙 = 타자 · 루킹 = 포수 · 풀카운트로 가는 볼 = 투수 · 그 밖의 볼은 중계 카메라 유지
        const t = e.t + 0.12;
        if (e.detail === 'swinging_strike') add({ t, shot: 'batter', min: 0.9 });
        else if (e.detail === 'called_strike') add({ t, shot: 'catcher_close', min: 0.9 });
        else if (e.detail === 'ball' && (g.balls >= 2 || tense)) add({ t, shot: 'pitcher', min: 0.9 });
        break;
      }
      case 'foul':
        // 짧게 따라간 뒤 중계 카메라로
        if (tier >= 1) add({ t: e.t + 0.12, shot: 'foul', state: 'FOLLOW', priority: 60, min: 0.9, follow: 'ball', until: e.t + 1.35 });
        break;
      case 'strikeout': {
        if (tier < 1) break;
        // 이닝을 끝내거나 승부처면 투수의 환호부터, 아니면 돌아서는 타자
        const hero = g.outs === 2 || tense;
        add({ t: e.t, shot: hero ? 'pitcher' : 'batter', priority: 45, min: 1.2 });
        if (special) add({ t: e.t + 1.35, shot: hero ? 'batter' : 'pitcher', priority: 40, min: 1 });
        break;
      }
      case 'walk':
        if (tier < 1) break;
        add({ t: e.t, shot: 'runner', state: 'FOLLOW', priority: 45, min: 1.4, follow: e.actorId ?? batter });
        break;

      // ── 타구 ──
      case 'contact': {
        const far = e.detail === 'fly' || e.detail === 'line' || e.detail === 'hit';
        const shot: CameraShot = e.detail === 'hr' ? 'homerun' : far ? 'outfield' : 'infield';
        add({ t: e.t + 0.1, shot, state: 'FOLLOW', priority: 70, min: 0.8, follow: 'ball', pos: e.pos, force: true });
        // 내야 뜬공: 잡을 야수를 부드럽게 따라 들어감
        const f = first('catch', e.t);
        if (tier === 2 && e.detail === 'popup' && f && f.t - e.t > 1.8) add({ t: f.t - 1.1, shot: 'fielder', state: 'FOLLOW', priority: 72, min: 1.4, follow: f.actorId, cut: false });
        // 외야 뜬공: 공 → 낙하지점
        if (tier >= 1 && f && (e.detail === 'fly' || e.detail === 'line') && f.t - e.t > 2) add({ t: f.t - 0.95, shot: 'landing', state: 'FOLLOW', priority: 72, min: 1.2, follow: f.actorId, pos: f.pos, cut: false });
        break;
      }
      case 'error':
        if (tier === 2) {
          add({ t: e.t + 0.5, shot: 'fielder', state: 'FOLLOW', priority: 74, min: 0.9, follow: e.actorId });
          add({ t: Math.max(e.t + 1.5, thrown + 0.1), shot: 'runner', state: 'FOLLOW', priority: 74, min: 1.2, follow: batter });
        }
        break;
      case 'final_run':
        // 안타: 외야 송구가 모두 끝난 뒤 마지막에 한 번만 달리는 주자
        if (tier >= 1) add({ t: e.t, shot: e.base === 4 ? 'plate' : 'runner', state: 'FOLLOW', priority: 78, min: 1.4, base: e.base === 4 ? 4 : undefined, follow: e.actorId });
        break;
      case 'throw': {
        if (tier < 1) break;
        const last = e.until ?? e.t + 1;
        if (e.detail === 'dp') add({ t: e.t - 0.1, shot: 'relay', state: 'FOLLOW', priority: 75, min: 1.2, follow: 'ball', cut: false });
        else {
          // 외야 송구는 던지기 직전부터 넓은 화면으로, 홈 승부만 공이 도착할 즈음 홈으로
          if (e.detail === 'outfield') add({ t: e.t - 0.4, shot: 'relay', state: 'FOLLOW', priority: 73, min: 1, follow: 'ball', pos: e.pos, cut: false });
          if (e.base === 4) add({ t: last - (e.detail === 'outfield' ? 0.7 : 1.15), shot: 'plate', state: 'FOLLOW', priority: 80, min: 1.8, base: 4 });
        }
        break;
      }
      case 'score':
        // 홈으로 들어오는 주자 (홈런은 아래 베이스 일주 연출에서)
        // 안타 때는 final_run 이 맡고, 그 밖에는 송구를 끊지 않음 (송구보다 먼저 들어온 주자는 생략)
        if (tier >= 1 && s.summary.outcome !== 'hr' && !first('final_run') && thrown + 0.1 <= e.t + 0.3) add({ t: Math.max(e.t - 1.1, thrown + 0.1), shot: 'plate', state: 'FOLLOW', priority: 78, min: 1.8, base: 4, follow: e.actorId });
        break;

      // ── 홈런: 비행 → 담장 통과 → 축포 → 베이스 일주 → 덕아웃 → 홈 ──
      case 'over_fence':
        if (tier >= 1) add({ t: e.t, shot: 'landing', state: 'SPECIAL', priority: 82, min: 0.9, follow: 'ball', pos: e.pos, cut: false });
        // 솟아오른 축포가 터지기 시작할 때부터 끝날 때까지 (베이스 일주는 그다음)
        if (tier >= 1) add({ t: e.t + 1, shot: 'fireworks', state: 'SPECIAL', priority: 83, min: 1, pos: e.pos });
        break;
      case 'trot': {
        if (tier < 1) break;
        const home = first('score', e.t);
        const end = home?.t ?? e.t + 7;
        add({ t: e.t, shot: 'runner', state: 'SPECIAL', priority: 84, min: 1.6, follow: e.actorId });
        if (special && end - e.t > 5.5) {
          // 2배속은 화면에 머무는 시간이 절반이라 관중석 컷을 뺌
          const slow = o.rate < 2;
          if (slow) add({ t: e.t + 2, shot: 'crowd', state: 'SPECIAL', priority: 84, min: 1.4 });
          add({ t: e.t + (slow ? 3.6 : 3.2), shot: 'dugout', state: 'SPECIAL', priority: 84, min: slow ? 1.4 : 1 });
          if (slow) add({ t: Math.min(e.t + 5.2, end - 1.5), shot: 'runner', state: 'SPECIAL', priority: 84, min: 0.8, follow: e.actorId });
        }
        add({ t: end - 0.9, shot: 'plate', state: 'SPECIAL', priority: 86, min: 1.6, base: 4, follow: e.actorId });
        break;
      }

      // ── 주루 ──
      case 'steal':
        if (tier >= 1) {
          // 스타트는 주자, 도착은 베이스 옆에서
          const arrive = (e.until ?? e.t) - 1.4;
          const lead = tier === 2 && arrive - e.t >= 0.9;
          if (lead) add({ t: e.t, shot: 'runner', state: 'FOLLOW', priority: 75, min: 0.8, follow: e.actorId });
          add({ t: lead ? arrive : e.t, shot: e.base === 4 ? 'plate' : 'base', state: 'FOLLOW', priority: 76, min: 1.8, base: e.base, follow: e.actorId });
        }
        break;
      case 'pickoff':
        if (tier >= 1) add({ t: e.t, shot: 'base', state: 'FOLLOW', priority: 76, min: 1.4, base: e.base, follow: e.actorId });
        break;

      // ── 특수 장면 ──
      case 'intro':
        add({ t: e.t, shot: 'path', state: 'SPECIAL', priority: 60, min: 1.5 });
        break;
      case 'starter':
        add({ t: e.t, shot: 'pitcher', state: 'SPECIAL', priority: 61, min: 1.5 });
        break;
      case 'half_start':
        add({ t: e.t, shot: special ? 'path' : 'aerial', state: 'SPECIAL', priority: 60, min: 1.2 });
        break;
      case 'pitching_change':
        add({ t: e.t, shot: 'mound', state: 'SPECIAL', priority: 62, min: 1.6, follow: e.actorId });
        add({ t: e.t + 3.1, shot: 'pitcher', state: 'SPECIAL', priority: 62, min: 1.2 });
        break;
      case 'pinch_hit':
        add({ t: e.t, shot: 'batter', state: 'SPECIAL', priority: 62, min: 1.8 });
        break;
      case 'at_bat':
        add({ t: e.t, shot: 'batter', state: 'CUTAWAY', priority: 40, min: 1.2 });
        if (tense) add({ t: e.t + 1.35, shot: g.loaded && g.outs === 2 ? 'dolly' : 'duel', state: 'SPECIAL', priority: 41, min: 1.4 });
        break;
      // 우승 세레머니: 시간표대로 (배속과 관계없이 무대를 비춤)
      case 'ceremony':
        add({ t: e.t, shot: e.detail as CameraShot, state: 'SPECIAL', priority: 90, min: 0.4, base: e.base, pos: e.pos });
        break;
      case 'final':
        add({ t: e.t, shot: 'celebration', state: 'SPECIAL', priority: 60, min: 2.4, pos: e.pos });
        if (special) add({ t: e.t + 3, shot: 'crowd', state: 'SPECIAL', priority: 60, min: 1.5 });
        add({ t: e.t + (special ? 4.7 : 3), shot: g.isPostseason ? 'path' : 'aerial', state: 'SPECIAL', priority: 60, min: 1.5 });
        break;
    }
  }
  // 투수가 던지는 동안에는 다른 요청이 끼어들지 않음
  const f = s.pitchFlight;
  const kept = f ? out.filter((r) => r.force || r.state === 'BASE' || r.t >= f.tRelease + 0.2) : out;
  return kept.sort((a, b) => a.t - b.t || a.priority - b.priority);
}
