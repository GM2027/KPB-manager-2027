import { cloneCareerState } from './cloneCareerState';
import { KBO_TEAMS } from '../data/kboTeams';
import { CareerSave, MoraleMediaActionRecord } from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { syncPlayerMoraleFromDissatisfaction } from './dissatisfactionEngine';
import { buildInitialOwnerEval, pushNews } from './franchiseSystems';
import { isMilitaryServing } from './militaryEngine';

export type LockerRoomMeetingId = 'ENCOURAGE' | 'DISCIPLINE' | 'REST_DAY';
export type PressConferenceId = 'TITLE_PLEDGE' | 'BACK_MANAGER' | 'REBUILD_VISION';

export interface MoraleMediaOptionDef<T extends string> {
  id: T;
  title: string;
  subtitle: string;
  effectsLabel: string;
  tone: 'emerald' | 'amber' | 'sky' | 'indigo' | 'rose';
}

export const LOCKER_ROOM_MEETING_COOLDOWN_GAMES = 18;
export const PRESS_CONFERENCE_COOLDOWN_GAMES = 30;

export const LOCKER_ROOM_MEETINGS: MoraleMediaOptionDef<LockerRoomMeetingId>[] = [
  {
    id: 'ENCOURAGE',
    title: '선수단 격려 · 신뢰 회복 미팅',
    subtitle: '부진한 선수들을 감싸 안고 팀 분위기를 끌어올립니다.',
    effectsLabel: '선수단 불만도 -7 · 부진 선수 컨디션 +1 · 클럽하우스 결속 강화',
    tone: 'emerald',
  },
  {
    id: 'DISCIPLINE',
    title: '기강 확립 · 승부처 긴장감 제고',
    subtitle: '느슨해진 팀 분위기에 강한 메시지를 던져 집중력을 끌어올립니다.',
    effectsLabel: '1군 침체·평온 선수 컨디션 +1 (최대 +2) · 일부 선수 불만도 +3 (연패 탈출 특화)',
    tone: 'amber',
  },
  {
    id: 'REST_DAY',
    title: '자율 휴식 선언 · 체력 재충전',
    subtitle: '강행군 속 누적된 피로를 털어내고 다음 시리즈를 대비합니다.',
    effectsLabel: '1군 전원 피로도 -10 · 불만도 -4 · 투수진 컨디션 안정',
    tone: 'sky',
  },
];

export const PRESS_CONFERENCES: MoraleMediaOptionDef<PressConferenceId>[] = [
  {
    id: 'TITLE_PLEDGE',
    title: '우승 도전 공식 천명 기자회견',
    subtitle: '언론과 팬 앞에서 올 시즌 우승 의지를 강하게 선언합니다.',
    effectsLabel: '팬 여론 +6 · 구단 팬덤 +2 · 1군 사기 안정 (컨디션 +1, 최대 +2)',
    tone: 'rose',
  },
  {
    id: 'BACK_MANAGER',
    title: '감독 · 코칭스태프 전폭 재신임 선언',
    subtitle: '외부 경질설을 일축하고 현장 지휘부에 힘을 실어줍니다.',
    effectsLabel: '구단주 신뢰 +3 · 선수단 불만도 -5 · 현장 조직력 안정',
    tone: 'indigo',
  },
  {
    id: 'REBUILD_VISION',
    title: '유망주 중심 장기 비전 발표',
    subtitle: '젊은 선수들에게 과감한 기회를 보장하겠다고 공식 발표합니다.',
    effectsLabel: '만 25세 이하 유망주 불만도 -10 & 컨디션 +1 · 구단주 신뢰 +2 · 팬 여론 -2',
    tone: 'sky',
  },
];

function parseCooldownKey(key?: string): { season: number; phase: string; round: number } | null {
  if (!key) return null;
  const parts = key.split(':');
  if (parts.length !== 3) return null;
  const season = Number(parts[0]);
  const phase = parts[1];
  const round = Number(parts[2]);
  if (!Number.isFinite(season) || !Number.isFinite(round)) return null;
  return { season, phase, round };
}

function getPhaseGameCounter(career: CareerSave): number {
  if (career.phase === 'POSTSEASON') {
    const ps = career.postseason;
    if (!ps) return 0;
    const histGames = (ps.seriesHistory ?? []).reduce((sum, s) => sum + (s.games?.length ?? 0), 0);
    const curGames = ps.currentSeries?.games?.length ?? 0;
    return histGames + curGames;
  }
  return career.gamesPlayed;
}

export function getMoraleMediaCooldownStatus(career: CareerSave): {
  canHoldMeeting: boolean;
  meetingRemainingGames: number;
  canHoldPress: boolean;
  pressRemainingGames: number;
} {
  const currentCounter = getPhaseGameCounter(career);
  const check = (key: string | undefined, cdGames: number) => {
    const parsed = parseCooldownKey(key);
    if (!parsed || parsed.season !== career.season) {
      return { can: true, remaining: 0 };
    }
    if (career.phase === 'OFFSEASON') {
      return parsed.phase === 'OFFSEASON'
        ? { can: false, remaining: 1 }
        : { can: true, remaining: 0 };
    }
    if (parsed.phase !== career.phase) {
      return { can: true, remaining: 0 };
    }
    const diff = currentCounter - parsed.round;
    if (diff >= cdGames) return { can: true, remaining: 0 };
    return { can: false, remaining: Math.max(1, cdGames - diff) };
  };

  const m = check(career.lastLockerRoomMeetingKey, LOCKER_ROOM_MEETING_COOLDOWN_GAMES);
  const p = check(career.lastPressConferenceKey, PRESS_CONFERENCE_COOLDOWN_GAMES);
  return {
    canHoldMeeting: m.can,
    meetingRemainingGames: m.remaining,
    canHoldPress: p.can,
    pressRemainingGames: p.remaining,
  };
}

export function holdLockerRoomTeamMeeting(
  career: CareerSave,
  actionId: LockerRoomMeetingId
): { nextCareer: CareerSave; backupSnapshot: CareerSave; record: MoraleMediaActionRecord } {
  const cd = getMoraleMediaCooldownStatus(career);
  if (!cd.canHoldMeeting) {
    throw new Error(
      career.phase === 'OFFSEASON'
        ? '이번 오프시즌 라커룸 팀 미팅을 이미 진행했습니다.'
        : `라커룸 팀 미팅은 ${cd.meetingRemainingGames}경기 후에 다시 소집할 수 있습니다.`
    );
  }
  const opt = LOCKER_ROOM_MEETINGS.find((o) => o.id === actionId);
  if (!opt) throw new Error('유효하지 않은 라커룸 미팅 유형입니다.');

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const tid = next.playerTeamId;
  const dateStr = getCareerCurrentIsoDate(next);

  const activePlayers = Object.values(next.players).filter(
    (p) =>
      p.teamId === tid &&
      !isMilitaryServing(p.militaryStatus) &&
      (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성')
  );

  let affected = 0;
  for (const p of activePlayers) {
    if (actionId === 'ENCOURAGE') {
      p.dissatisfaction = Math.max(0, Math.round((p.dissatisfaction ?? 15) - 7));
      syncPlayerMoraleFromDissatisfaction(p);
      if (p.form < 1) {
        p.form = Math.min(4, p.form + 1);
        affected += 1;
      }
    } else if (actionId === 'DISCIPLINE') {
      if (p.rosterTier === '1군') {
        if (p.form < 2) {
          p.form = Math.max(p.form, Math.min(2, p.form + 1));
          affected += 1;
        }
        p.dissatisfaction = Math.min(100, Math.round((p.dissatisfaction ?? 15) + 3));
        syncPlayerMoraleFromDissatisfaction(p);
      }
    } else if (actionId === 'REST_DAY') {
      if (p.rosterTier === '1군') {
        p.fatigue = Math.max(0, Math.round(p.fatigue - 10));
        p.dissatisfaction = Math.max(0, Math.round((p.dissatisfaction ?? 15) - 4));
        syncPlayerMoraleFromDissatisfaction(p);
        affected += 1;
      }
    }
  }

  const teamState = next.teams[tid];
  if (teamState) {
    teamState.fanSentiment = Math.min(
      100,
      Math.max(5, (teamState.fanSentiment ?? 65) + (actionId === 'ENCOURAGE' ? 2 : 1))
    );
  }

  const effectSummary =
    actionId === 'ENCOURAGE'
      ? `선수단 불만도 -7 · 부진 선수 ${affected}명 컨디션 +1 회복`
      : actionId === 'DISCIPLINE'
      ? `1군 선수단 ${affected}명 컨디션 +1 집중력 안정 · 일부 불만도 +3`
      : `1군 선수단 ${affected}명 피로도 -10 회복 · 불만도 -4`;

  const record: MoraleMediaActionRecord = {
    id: `mm-meet-${Date.now()}`,
    season: next.season,
    round: next.gamesPlayed,
    date: dateStr,
    kind: 'LOCKER_MEETING',
    actionId,
    title: opt.title,
    effectSummary,
  };

  next.lastLockerRoomMeetingKey = `${next.season}:${next.phase}:${getPhaseGameCounter(next)}`;
  next.moraleMediaLog = [record, ...(next.moraleMediaLog ?? [])].slice(0, 30);

  pushNews(next, {
    date: dateStr,
    category: '구단사건',
    headline: `[라커룸 미팅] ${KBO_TEAMS[tid].shortName} 단장, '${opt.title}' 소집`,
    body: `${KBO_TEAMS[tid].name} 단장이 선수단 전체를 소집해 ${opt.title}을 진행했습니다. (${effectSummary})`,
    teamId: tid,
    isHighlight: false,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, record };
}

export function holdGmPressConference(
  career: CareerSave,
  actionId: PressConferenceId
): { nextCareer: CareerSave; backupSnapshot: CareerSave; record: MoraleMediaActionRecord } {
  const cd = getMoraleMediaCooldownStatus(career);
  if (!cd.canHoldPress) {
    throw new Error(
      career.phase === 'OFFSEASON'
        ? '이번 오프시즌 단장 기자회견을 이미 진행했습니다.'
        : `단장 기자회견은 ${cd.pressRemainingGames}경기 후에 다시 열 수 있습니다.`
    );
  }
  const opt = PRESS_CONFERENCES.find((o) => o.id === actionId);
  if (!opt) throw new Error('유효하지 않은 기자회견 유형입니다.');

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const tid = next.playerTeamId;
  const dateStr = getCareerCurrentIsoDate(next);

  const teamState = next.teams[tid];
  if (!next.ownerEval) {
    next.ownerEval = buildInitialOwnerEval(tid, next.season);
  }

  let effectSummary = '';
  if (actionId === 'TITLE_PLEDGE') {
    if (teamState) {
      teamState.fanSentiment = Math.min(100, (teamState.fanSentiment ?? 65) + 6);
      teamState.popularity = Math.min(100, teamState.popularity + 2);
    }
    for (const p of Object.values(next.players)) {
      if (p.teamId === tid && p.rosterTier === '1군') {
        p.form = Math.max(p.form, Math.min(2, p.form + 1));
      }
    }
    effectSummary = '팬 여론 +6 · 구단 팬덤 +2 · 1군 선수단 사기 안정 (컨디션 최대 +2)';
  } else if (actionId === 'BACK_MANAGER') {
    next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 3);
    for (const p of Object.values(next.players)) {
      if (
        p.teamId === tid &&
        !isMilitaryServing(p.militaryStatus) &&
        (p.rosterTier === '1군' || p.rosterTier === '2군')
      ) {
        p.dissatisfaction = Math.max(0, Math.round((p.dissatisfaction ?? 15) - 5));
        syncPlayerMoraleFromDissatisfaction(p);
      }
    }
    effectSummary = '구단주 신뢰 +3 · 선수단 불만도 -5 · 코칭스태프 안정화';
  } else {
    next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 2);
    if (teamState) {
      teamState.fanSentiment = Math.max(10, (teamState.fanSentiment ?? 65) - 2);
    }
    let youthCount = 0;
    for (const p of Object.values(next.players)) {
      if (
        p.teamId === tid &&
        !isMilitaryServing(p.militaryStatus) &&
        p.age <= 25 &&
        (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성')
      ) {
        p.dissatisfaction = Math.max(0, Math.round((p.dissatisfaction ?? 15) - 10));
        syncPlayerMoraleFromDissatisfaction(p);
        p.form = Math.max(p.form, Math.min(2, p.form + 1));
        youthCount += 1;
      }
    }
    effectSummary = `만 25세 이하 유망주 ${youthCount}명 불만도 -10 & 컨디션 +1 · 구단주 신뢰 +2 · 팬 여론 -2`;
  }

  const record: MoraleMediaActionRecord = {
    id: `mm-press-${Date.now()}`,
    season: next.season,
    round: next.gamesPlayed,
    date: dateStr,
    kind: 'PRESS_CONFERENCE',
    actionId,
    title: opt.title,
    effectSummary,
  };

  next.lastPressConferenceKey = `${next.season}:${next.phase}:${getPhaseGameCounter(next)}`;
  next.moraleMediaLog = [record, ...(next.moraleMediaLog ?? [])].slice(0, 30);

  // fanSentiment/ownerTrust 변동은 위에서 이미 직접 반영했으므로 pushNews 이중 반영 방지
  pushNews(next, {
    date: dateStr,
    category: '구단사건',
    headline: `[단장 긴급 기자회견] ${KBO_TEAMS[tid].shortName}, "${opt.title}" 공식 발표`,
    body: `${KBO_TEAMS[tid].name} 단장이 미디어 브리핑을 열고 ${opt.title}을 선언했습니다. (${effectSummary})`,
    teamId: tid,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, record };
}
