import { isExpansionCareer } from '../data/kboTeams';
import { CareerSave, ExpansionMilestoneRecord, Player, TeamId } from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';

export interface TeamForeignQuotaLimits {
  maxRegular: number; // 기존 3명 / 신생 2027~2028 4명 / 신생 2029+ 3명
  maxSameRole: number; // 기존 2명 / 신생 2027~2028 3명 / 신생 2029+ 2명
  maxAsiaQuota: number; // 기본 1명 (리그 규정 연동)
  totalMax: number; // 기존 4명 / 신생 2027~2028 5명 / 신생 2029+ 4명
  baseSalaryCapUsd: number; // 기존 $4,000,000 / 신생 2027~2028 $5,000,000
  isExpansionExtraSlotActive: boolean;
  extraSlotEndSeason: number | null;
}

/**
 * 구단별 외국인 선수 · 아시아쿼터 보유 한도 조회
 * - 신생 제11구단은 2027~2028시즌 일반 외국인 4명 + 아시아쿼터 1명 (총 5명) 특례 적용
 * - 2029시즌부터는 기존 10개 구단과 동일하게 일반 외국인 3명 + 아시아쿼터 1명 (총 4명) 적용
 * - 단, 외국인 추가 슬롯이 있더라도 1군 엔트리 정원(30명 등록 / 28명 출장)은 절대 확대하지 않음
 */
export function getTeamForeignQuotaLimits(
  career: CareerSave | null | undefined,
  teamId: TeamId,
  asiaQuotaOverride?: number
): TeamForeignQuotaLimits {
  const maxAsiaQuota = asiaQuotaOverride ?? 1;
  const endSeason = career?.expansion?.foreignExtraSlotEndSeason ?? 2029;
  const isExpansionExtra =
    Boolean(career) &&
    isExpansionCareer(career) &&
    teamId === '신생' &&
    (career!.season || 2027) < endSeason;

  if (isExpansionExtra) {
    return {
      maxRegular: 4,
      maxSameRole: 3,
      maxAsiaQuota,
      totalMax: 4 + maxAsiaQuota,
      baseSalaryCapUsd: 5_000_000,
      isExpansionExtraSlotActive: true,
      extraSlotEndSeason: endSeason,
    };
  }

  return {
    maxRegular: 3,
    maxSameRole: 2,
    maxAsiaQuota,
    totalMax: 3 + maxAsiaQuota,
    baseSalaryCapUsd: 4_000_000,
    isExpansionExtraSlotActive: false,
    extraSlotEndSeason: teamId === '신생' ? endSeason : null,
  };
}

/** KBO 소속선수 보유 한도 (기존 10구단 · 신생 제11구단 완전 동일: 68명) */
export const KBO_EQUAL_OFFICIAL_ROSTER_LIMIT = 68;

/** KBO 정규 1군 기본 등록 인원 (기존 10구단 · 신생 제11구단 완전 동일: 30명, 엔트리 추가 특례 없음) */
export const KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT = 30;

/** KBO 정규 1군 경기 출장 인원 (기존 10구단 · 신생 제11구단 완전 동일: 28명) */
export const KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT = 28;

/** 9월 확대 엔트리 등록 34명 · 출장 32명 (2026 KBO 확대 엔트리 기준) */
export const KBO_EXPANDED_REGISTERED_LIMIT = 34;
export const KBO_EXPANDED_ACTIVE_LIMIT = 32;

/** 포스트시즌 30인 명단 (게임 내 시리즈별 제출 명단 = 전원 출장 가능) */
export const KBO_POSTSEASON_ROSTER_LIMIT = 30;

export interface KboFirstTeamLimits {
  isExpandedPeriod: boolean;
  maxRegistered: number;
  maxGameDayActive: number;
}

/**
 * 1군 등록·출장 정원의 단일 기준. 화면·자동 정비·AI 구단·이적 처리가 모두 이 값을 사용합니다.
 * - 정규시즌 등록 30 / 출장 28, 9월 이후 확대 엔트리 등록 34 / 출장 32, 포스트시즌 30
 */
export function getKboFirstTeamLimits(career: CareerSave, dateIso?: string): KboFirstTeamLimits {
  if (career.phase === 'POSTSEASON') {
    return {
      isExpandedPeriod: false,
      maxRegistered: KBO_POSTSEASON_ROSTER_LIMIT,
      maxGameDayActive: KBO_POSTSEASON_ROSTER_LIMIT,
    };
  }
  const month = Number((dateIso ?? getCareerCurrentIsoDate(career)).slice(5, 7)) || 3;
  if (career.phase === 'REGULAR_SEASON' && month >= 9) {
    return {
      isExpandedPeriod: true,
      maxRegistered: KBO_EXPANDED_REGISTERED_LIMIT,
      maxGameDayActive: KBO_EXPANDED_ACTIVE_LIMIT,
    };
  }
  return {
    isExpandedPeriod: false,
    maxRegistered: KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT,
    maxGameDayActive: KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT,
  };
}

/**
 * 선발 로테이션에서 당일(또는 다음) 등판 예정 선발과 휴식 선발 목록을 계산합니다.
 * - KBO 실제 규정(1군 30명 등록 · 당일 출장 28명 · 미출장 2명)에 맞춰,
 *   당일 등판하지 않는 휴식 선발(직전 등판 / 다음 등판까지 가장 먼 순)을 우선 미출장 후보로 정렬합니다.
 * - 투타겸업 선수가 당일 선발 타순(lineupOrder)에 포함돼 있으면 미출장 대상에서 제외합니다.
 */
export function getScheduledAndRestingRotationStarters(
  career: CareerSave,
  teamId: TeamId,
  opts: { todayStarterId?: string | null; isUnavailable?: (p: Player) => boolean } = {}
): {
  scheduledStarterId: string | null;
  restingStarters: Player[];
} {
  const team = career.teams[teamId];
  if (!team) return { scheduledStarterId: null, restingStarters: [] };
  const unavailable = (p: Player) => Boolean(p.injury) || Boolean(opts.isUnavailable?.(p));
  const lineupSet = new Set(team.lineupOrder);

  const activeRot = team.rotationOrder
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p && p.teamId === teamId && p.rosterTier === '1군' && !unavailable(p)));

  if (activeRot.length === 0) {
    return {
      scheduledStarterId: opts.todayStarterId ?? null,
      restingStarters: [],
    };
  }

  let schedIdx = ((team.nextStarterIdx ?? 0) % activeRot.length + activeRot.length) % activeRot.length;
  let scheduledStarterId: string | null = activeRot[schedIdx]?.id ?? null;

  if (opts.todayStarterId) {
    scheduledStarterId = opts.todayStarterId;
    const explicitIdx = activeRot.findIndex((p) => p.id === opts.todayStarterId);
    if (explicitIdx >= 0) schedIdx = explicitIdx;
  }

  const rotLen = activeRot.length;
  const restingStarters = activeRot
    .map((p, idx) => ({
      player: p,
      turnsUntilStart: ((idx - schedIdx) % rotLen + rotLen) % rotLen,
    }))
    .filter(({ player }) => player.id !== scheduledStarterId && !lineupSet.has(player.id))
    .sort(
      (a, b) =>
        b.turnsUntilStart - a.turnsUntilStart ||
        (b.player.lastPitchedRound ?? 0) - (a.player.lastPitchedRound ?? 0) ||
        (b.player.fatigue ?? 0) - (a.player.fatigue ?? 0) ||
        a.player.ability - b.player.ability
    )
    .map(({ player }) => player);

  return { scheduledStarterId, restingStarters };
}

/**
 * 1군 등록 선수 중 당일 출장 명단을 출장 정원에 맞춥니다. (등록 상태는 바꾸지 않음)
 * - 초과: 부상 → 비등판 휴식 선발(직전 등판/다음 등판까지 가장 먼 순) → 비필승 불펜/벤치 최하위 순으로 출장 제외
 *   (선발 타순·당일 예정 선발·마무리·셋업맨·상위 포수 2명 보호 · 실제 KBO처럼 불펜 대신 휴식 선발을 우선 미출장 지정)
 * - fill: 정원이 남으면 건강한 등록 선수(불펜·야수 우선, 휴식 선발 후순위)로 채움 (단장이 직접 제외한 선수는 유지)
 * - 정원이 찼더라도 비등판 휴식 선발이 출장 자리를 차지해 건강한 불펜/벤치가 제외돼 있으면 자동 교대
 *   (fill 여부와 무관하게 사용자 구단에도 적용 · 포스트시즌 제출 명단은 fill이 아니면 건드리지 않음)
 */
export function normalizeGameDayActiveInPlace(
  career: CareerSave,
  teamId: TeamId,
  opts: {
    fill?: boolean;
    dateIso?: string;
    todayStarterId?: string | null;
    isUnavailable?: (p: Player) => boolean;
  } = {}
): void {
  const team = career.teams[teamId];
  if (!team) return;
  const limit = getKboFirstTeamLimits(career, opts.dateIso).maxGameDayActive;
  const first = Object.values(career.players).filter((p) => p.teamId === teamId && p.rosterTier === '1군');
  const onNationalDuty = (p: Player) =>
    career.phase !== 'POSTSEASON' &&
    p.nationalTeamDuty != null &&
    career.gamesPlayed >= p.nationalTeamDuty.startRound &&
    career.gamesPlayed < p.nationalTeamDuty.endRound;
  const unavailable = (p: Player) =>
    Boolean(p.injury) || onNationalDuty(p) || Boolean(opts.isUnavailable?.(p));
  if (opts.fill) for (const p of first) if (p.gameDayActive && unavailable(p)) p.gameDayActive = false;

  const { scheduledStarterId, restingStarters } = getScheduledAndRestingRotationStarters(career, teamId, {
    todayStarterId: opts.todayStarterId,
    isUnavailable: unavailable,
  });
  const restingRank = new Map<string, number>();
  restingStarters.forEach((p, idx) => restingRank.set(p.id, idx));

  const targetPitchers = limit >= KBO_EXPANDED_ACTIVE_LIMIT ? 15 : 13;
  const active = () => first.filter((p) => p.gameDayActive);
  const pitcherCount = () => active().filter((p) => p.role === '투수').length;

  const keep = new Set<string>(team.lineupOrder);
  if (scheduledStarterId) keep.add(scheduledStarterId);
  first
    .filter((p) => p.role === '타자' && p.position === 'C' && !unavailable(p))
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 2)
    .forEach((p) => keep.add(p.id));

  let over = active().length - limit;
  while (over-- > 0) {
    const preferRole = pitcherCount() > targetPitchers ? '투수' : '타자';
    const outP = active()
      .filter(
        (p) =>
          unavailable(p) ||
          restingRank.has(p.id) ||
          (!keep.has(p.id) && p.pitchRole !== '마무리' && p.pitchRole !== '셋업맨')
      )
      .sort(
        (a, b) =>
          Number(unavailable(b)) - Number(unavailable(a)) ||
          Number(restingRank.has(b.id)) - Number(restingRank.has(a.id)) ||
          (restingRank.has(a.id) && restingRank.has(b.id)
            ? restingRank.get(a.id)! - restingRank.get(b.id)!
            : 0) ||
          Number(b.role === preferRole) - Number(a.role === preferRole) ||
          a.ability - b.ability
      )[0];
    if (!outP) break;
    outP.gameDayActive = false;
  }

  if (!opts.fill && career.phase === 'POSTSEASON') return;

  // 당일(또는 다음) 예정 선발이 제외 상태이면 우선 복귀 (필요 시 휴식 선발 → 비주전 순으로 교대)
  if (scheduledStarterId) {
    const sched = career.players[scheduledStarterId];
    if (sched && sched.teamId === teamId && sched.rosterTier === '1군' && !unavailable(sched) && !sched.gameDayActive) {
      if (active().length >= limit) {
        const swapOutSp = restingStarters.find((p) => p.gameDayActive);
        if (swapOutSp) {
          swapOutSp.gameDayActive = false;
        } else {
          freeGameDayActiveSlotInPlace(career, teamId, scheduledStarterId, limit);
        }
      }
      if (active().length < limit) {
        sched.gameDayActive = true;
        sched.gameDayExcludedByUser = undefined;
      }
    }
  }

  // 비등판 휴식 선발이 출장 자리를 차지하고 있어 불펜/벤치가 제외돼 있으면 휴식 선발을 미출장으로 전환해 교대
  while (true) {
    const activeRestingSp = restingStarters.find((p) => p.gameDayActive);
    if (!activeRestingSp) break;
    const waitingNonResting = first
      .filter(
        (p) =>
          !p.gameDayActive &&
          !p.gameDayExcludedByUser &&
          !unavailable(p) &&
          !restingRank.has(p.id)
      )
      .sort(
        (a, b) =>
          Number(keep.has(b.id)) - Number(keep.has(a.id)) ||
          Number(b.pitchRole === '마무리' || b.pitchRole === '셋업맨') -
            Number(a.pitchRole === '마무리' || a.pitchRole === '셋업맨') ||
          Number(b.role === '투수') - Number(a.role === '투수') ||
          b.ability - a.ability
      )[0];
    if (!waitingNonResting) break;
    activeRestingSp.gameDayActive = false;
    waitingNonResting.gameDayActive = true;
  }

  if (!opts.fill) return;

  while (active().length < limit) {
    const preferRole = pitcherCount() < targetPitchers ? '투수' : '타자';
    const inP = first
      .filter((p) => !p.gameDayActive && !p.gameDayExcludedByUser && !unavailable(p))
      .sort(
        (a, b) =>
          Number(keep.has(b.id)) - Number(keep.has(a.id)) ||
          Number(!restingRank.has(b.id)) - Number(!restingRank.has(a.id)) ||
          (restingRank.has(a.id) && restingRank.has(b.id)
            ? restingRank.get(b.id)! - restingRank.get(a.id)!
            : 0) ||
          Number(b.role === preferRole) - Number(a.role === preferRole) ||
          b.ability - a.ability
      )[0];
    if (!inP) break;
    inP.gameDayActive = true;
  }
}

/**
 * 당일 출장 정원(maxActive)이 가득 찬 상태에서 새로 들어온 1군 선수(트레이드 영입·콜업·출장 전환)를
 * 출장 명단에 넣을 수 있도록 출장 선수 중 1명을 '1군 등록 유지 · 당일 출장 제외'로 돌려 자리를 만듭니다.
 * - 1순위: 당일 등판하지 않는 휴식 선발(직전 등판 / 다음 등판까지 가장 먼 순 · 선발 타순 제외)
 * - 2순위: 같은 역할(투수/타자)의 비주전 최저 능력치 선수
 * - 3순위: 다른 역할의 비주전 최저 능력치 선수
 * - 1군 등록 인원(30명)과 출장 정원(28명) 규정은 그대로 유지됩니다.
 * - 자리가 이미 비어 있으면 아무것도 바꾸지 않고 null 을 반환합니다.
 * @returns 출장 제외로 전환된 선수 (없으면 null)
 */
export function freeGameDayActiveSlotInPlace(
  career: CareerSave,
  teamId: TeamId,
  incomingPlayerId: string,
  maxActive: number
): CareerSave['players'][string] | null {
  const team = career.teams[teamId];
  const incoming = career.players[incomingPlayerId];
  if (!team || !incoming) return null;
  const activeOthers = Object.values(career.players).filter(
    (pl) =>
      pl.teamId === teamId &&
      pl.rosterTier === '1군' &&
      pl.gameDayActive &&
      pl.id !== incomingPlayerId
  );
  if (activeOthers.length < maxActive) return null;

  const { scheduledStarterId, restingStarters } = getScheduledAndRestingRotationStarters(career, teamId);
  const restingIds = new Set(restingStarters.map((pl) => pl.id));
  const activeRestingStarters = restingStarters.filter((pl) => pl.gameDayActive && pl.id !== incomingPlayerId);

  const nonStarters = activeOthers.filter(
    (pl) =>
      !team.lineupOrder.includes(pl.id) &&
      pl.id !== scheduledStarterId &&
      !restingIds.has(pl.id)
  );
  const byAbility = (a: { ability: number }, b: { ability: number }) => a.ability - b.ability;
  const sameRole = nonStarters.filter((pl) => pl.role === incoming.role).sort(byAbility);
  const otherRole = nonStarters.filter((pl) => pl.role !== incoming.role).sort(byAbility);
  // 이미 출장 정원을 넘긴 상태(예: 29/28)면 정원 아래가 될 때까지 비워야 새 선수가 출장할 수 있음
  const needed = activeOthers.length - maxActive + 1;
  const targets = [...activeRestingStarters, ...sameRole, ...otherRole].slice(0, needed);
  for (const t of targets) t.gameDayActive = false;
  return targets[0] ?? null;
}

/** 당일 출장 정원 (정규시즌 28 · 9월 확대 32 · 포스트시즌 30) */
export function getGameDayActiveLimitForCareer(career: CareerSave): number {
  return getKboFirstTeamLimits(career).maxGameDayActive;
}

/**
 * 부상 회복 선수의 1군 출장 명단 복귀.
 * 회복 선수는 바로 출장할 수 있게 하되, 정원이 가득 차 있으면 같은 역할 비주전 1명을 '출장 제외'로 돌려
 * 출장 정원(28명)을 넘기지 않음 (복귀 선수 때문에 29명이 되어 이후 영입·콜업 선수가 '제외'로 고착되던 문제 방지)
 */
export function restoreHealedPlayerGameDayActiveInPlace(career: CareerSave, playerId: string): void {
  const p = career.players[playerId];
  if (!p) return;
  if (p.rosterTier !== '1군') {
    p.gameDayActive = false;
    return;
  }
  if (career.teams[p.teamId]) {
    freeGameDayActiveSlotInPlace(career, p.teamId, playerId, getGameDayActiveLimitForCareer(career));
  }
  p.gameDayActive = true;
}

/**
 * 창단 전용 최초 기록/이벤트 중복 없이 1회만 기록
 */
export function recordExpansionMilestoneInPlace(
  career: CareerSave,
  key: string,
  label: string,
  detail: string,
  date: string,
  playerName?: string
): ExpansionMilestoneRecord | null {
  if (!career.expansion) return null;
  if (!career.expansion.milestones) career.expansion.milestones = {};
  if (career.expansion.milestones[key]) return null; // 이미 달성된 최초 기록은 중복 발생 금지
  const rec: ExpansionMilestoneRecord = {
    key,
    label,
    season: career.season,
    date,
    detail,
    playerName,
  };
  career.expansion.milestones[key] = rec;
  return rec;
}
