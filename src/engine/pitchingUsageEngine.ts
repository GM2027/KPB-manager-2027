import { isStuffFocus } from './trainingFocus';
import { cloneCareerState } from './cloneCareerState';
import { isMilitaryServing } from './militaryEngine';
import { syncPlayerMoraleFromDissatisfaction } from './dissatisfactionEngine';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  freeGameDayActiveSlotInPlace,
  getGameDayActiveLimitForCareer,
  getKboFirstTeamLimits,
  getScheduledAndRestingRotationStarters,
  getTeamForeignQuotaLimits,
} from './expansionRules';
import { isInjuryPlayingTimeExcused } from './injuryRecallEngine';
import {
  BoxscorePitcherLine,
  CareerSave,
  Coach,
  PitcherStats,
  Player,
  TeamId,
} from '../types/kbo';
import { SeededRng } from './rng';
import { calcERA, getPlayerSeasonPitcherStats, isTwoWayAutoDual } from './stats';

export type BullpenRoleType =
  | '마무리'
  | '셋업맨'
  | '필승조'
  | '중간계투'
  | '추격조'
  | '롱릴리프';

export const ALL_BULLPEN_ROLES: BullpenRoleType[] = [
  '마무리',
  '셋업맨',
  '필승조',
  '중간계투',
  '추격조',
  '롱릴리프',
];

export interface PitcherGamePlan {
  starter: Player;
  starterUsageType: '정규선발' | '대체선발' | '임시선발' | '오프너';
  relievers: Player[];
  openerFollower?: Player;
  /** 사용자 구단: 같은 보직 안에서의 등판 순위 (0 = 1순위 · 불펜 순번 기준) */
  bullpenRoleRank?: Record<string, number>;
}

/** 출장 제외 불펜 투수가 이 경기 수 이상 쉬면 출장 명단에 자동 교대 투입 */
const BULLPEN_REST_ROTATION_GAMES = 5;

/**
 * 1군 등록(30명)과 당일 출장(28명) 정원을 KBO 실제 운영에 맞게 조율합니다.
 * - 당일 등판 선발은 반드시 출장 명단에 포함시키고, 비등판 휴식 선발(직전 등판 / 다음 등판까지 가장 먼 순)을 우선 미출장 지정
 * - 이를 통해 불펜 투수 2명이 강제로 출장 제외에 묶이지 않고 전원 등판 가능 상태를 유지
 * - 모든 휴식 선발을 이미 미출장으로 돌린 뒤에도 초과 인원이 남으면 많이 던진 비필승 불펜과 교대
 * - 단장이 직접 제외한 불펜/야수(gameDayExcludedByUser)는 건드리지 않음
 */
export function rotateBullpenGameDayActiveInPlace(
  career: CareerSave,
  teamId: TeamId,
  round: number,
  isOnNationalDuty: (p: Player) => boolean,
  todayStarterId?: string | null
): void {
  const team = career.teams[teamId];
  if (!team || career.phase !== 'REGULAR_SEASON') return;
  const rotSet = new Set(team.rotationOrder);
  const firstTeam = Object.values(career.players).filter(
    (p) => p.teamId === teamId && p.rosterTier === '1군'
  );
  const pen = firstTeam.filter(
    (p) => p.role === '투수' && !rotSet.has(p.id) && isPitcherEligibleForGame(career, p, false, isOnNationalDuty)
  );
  // 1군 투수인데 선발·불펜 어느 명단에도 없으면 불펜에 편입
  for (const p of pen) if (!team.bullpenOrder.includes(p.id)) team.bullpenOrder.push(p.id);

  const limit = getGameDayActiveLimitForCareer(career);
  const { scheduledStarterId, restingStarters } = getScheduledAndRestingRotationStarters(career, teamId, {
    todayStarterId,
    isUnavailable: isOnNationalDuty,
  });
  let activeCount = firstTeam.filter((p) => p.gameDayActive).length;

  // 1) 당일 등판 선발은 반드시 출장 명단 포함 (필요 시 비등판 휴식 선발과 교대)
  if (scheduledStarterId) {
    const todayStarter = career.players[scheduledStarterId];
    if (
      todayStarter &&
      todayStarter.teamId === teamId &&
      todayStarter.rosterTier === '1군' &&
      !todayStarter.injury &&
      !isOnNationalDuty(todayStarter) &&
      !todayStarter.gameDayActive
    ) {
      if (activeCount >= limit) {
        const swapOutSp = restingStarters.find((p) => p.gameDayActive);
        if (swapOutSp) {
          swapOutSp.gameDayActive = false;
          activeCount -= 1;
        } else if (freeGameDayActiveSlotInPlace(career, teamId, todayStarter.id, limit)) {
          activeCount = firstTeam.filter((p) => p.gameDayActive).length;
        }
      }
      if (activeCount < limit) {
        todayStarter.gameDayActive = true;
        todayStarter.gameDayExcludedByUser = undefined;
        activeCount += 1;
      }
    }
  }

  // 2) 불펜 투수 출장 활성화: 여유 자리 → 비등판 휴식 선발과 즉시 교대 → 휴식 선발이 모두 제외된 경우 기존 불펜 로테이션
  const isKeyRole = (p: Player) => p.pitchRole === '마무리' || p.pitchRole === '셋업맨';
  const idleGames = (p: Player) => round - Math.max(p.lastPitchedRound, 0);
  const excluded = pen
    .filter((p) => !p.gameDayActive && !p.gameDayExcludedByUser)
    .sort((a, b) => Number(isKeyRole(b)) - Number(isKeyRole(a)) || idleGames(b) - idleGames(a));

  for (const inP of excluded) {
    if (activeCount < limit) {
      inP.gameDayActive = true;
      activeCount += 1;
      continue;
    }
    const swapOutSp = restingStarters.find((p) => p.gameDayActive);
    if (swapOutSp) {
      swapOutSp.gameDayActive = false;
      inP.gameDayActive = true;
      continue;
    }
    if (!isKeyRole(inP) && idleGames(inP) < BULLPEN_REST_ROTATION_GAMES) continue;
    const outP = pen
      .filter(
        (p) =>
          p.gameDayActive &&
          !isKeyRole(p) &&
          p.id !== inP.id &&
          (isKeyRole(inP) || idleGames(p) < idleGames(inP))
      )
      .sort(
        (a, b) =>
          (b.consecutivePitchDays ?? 0) * 30 + (b.fatigue ?? 0) - idleGames(b) * 4 - b.ability * 0.5 -
          ((a.consecutivePitchDays ?? 0) * 30 + (a.fatigue ?? 0) - idleGames(a) * 4 - a.ability * 0.5)
      )[0];
    if (!outP) continue;
    outP.gameDayActive = false;
    inP.gameDayActive = true;
  }

  // 3) 비등판 휴식 선발이 출장 자리를 차지해 건강한 벤치 야수가 제외된 경우도 휴식 선발과 교대
  const excludedBatters = firstTeam
    .filter(
      (p) =>
        p.role === '타자' &&
        !p.gameDayActive &&
        !p.gameDayExcludedByUser &&
        !p.injury &&
        !isOnNationalDuty(p)
    )
    .sort((a, b) => b.ability - a.ability);
  for (const bat of excludedBatters) {
    if (activeCount < limit) {
      bat.gameDayActive = true;
      activeCount += 1;
      continue;
    }
    const swapOutSp = restingStarters.find((p) => p.gameDayActive);
    if (!swapOutSp) break;
    swapOutSp.gameDayActive = false;
    bat.gameDayActive = true;
  }

  // 4) 휴식 선발 간 순서 정비: 직전 등판 선발이 출장이고 다음 등판이 가까운 선발이 제외돼 있으면 자리 교대
  while (true) {
    const firstActiveIdx = restingStarters.findIndex((p) => p.gameDayActive);
    let lastInactiveIdx = -1;
    for (let i = restingStarters.length - 1; i >= 0; i--) {
      const sp = restingStarters[i];
      if (!sp.gameDayActive && !sp.gameDayExcludedByUser) {
        lastInactiveIdx = i;
        break;
      }
    }
    if (firstActiveIdx < 0 || lastInactiveIdx < 0 || firstActiveIdx >= lastInactiveIdx) break;
    restingStarters[firstActiveIdx].gameDayActive = false;
    restingStarters[lastInactiveIdx].gameDayActive = true;
  }
}

/** 같은 보직 안에서의 등판 순위 (불펜 순번 순서대로 0, 1, 2 …) */
function computeBullpenRoleRank(career: CareerSave, teamId: TeamId): Record<string, number> {
  const counts = new Map<string, number>();
  const rank: Record<string, number> = {};
  for (const id of career.teams[teamId].bullpenOrder) {
    const p = career.players[id];
    if (!p || p.teamId !== teamId || p.rosterTier !== '1군') continue;
    const role = normalizeBullpenRole(p.pitchRole);
    const n = counts.get(role) ?? 0;
    rank[id] = n;
    counts.set(role, n + 1);
  }
  return rank;
}

/**
 * ISO 날짜(YYYY-MM-DD) 간 일수 차이 계산 (toIso - fromIso)
 */
export function diffCalendarDays(fromIso?: string, toIso?: string): number | null {
  if (!fromIso || !toIso) return null;
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return null;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/**
 * 선수의 마지막 등판 이후 휴식 일수 계산 (캘린더 기준 우선, 미기록 시 라운드 환산)
 */
export function getPitcherRestDays(
  player: Player,
  currentDate: string,
  currentRound: number
): number {
  if (player.lastPitchedDate) {
    const diff = diffCalendarDays(player.lastPitchedDate, currentDate);
    if (diff !== null) return Math.max(0, diff);
  }
  // 시즌 첫 등판 전(미등판 초기값 lastPitchedRound <= 0) 또는 오프시즌 초기화(-5/-10) 투수는 충분한 휴식 상태
  if (player.lastPitchedRound <= 0) return 7;
  const roundGap = Math.max(0, currentRound - player.lastPitchedRound);
  return Math.round(roundGap * 1.15);
}

/**
 * 직전 선발 등판(GS > 0) 기준 경과 일수 및 직전 경기 연속 선발 여부 판별
 * - 월요일 휴식일이 사이에 있더라도 바로 직전 팀 경기(round - 1) 또는 더블헤더 1차전(round)에서
 *   선발 등판한 투수가 2경기 연속 선발로 기용되는 오류를 원천 차단합니다.
 */
export function getLastStartInfo(
  player: Player,
  currentDate: string,
  currentRound: number
): { startedImmediatelyBefore: boolean; daysSinceLastStart: number | null } {
  const lastStartLog = (player.recentPitchLog ?? []).find((entry) => entry.isStarter);
  if (lastStartLog) {
    const dayDiff = diffCalendarDays(lastStartLog.date, currentDate);
    const roundDiff = currentRound - lastStartLog.round;
    const startedImmediatelyBefore =
      (roundDiff >= 0 && roundDiff <= 1) || (dayDiff !== null && dayDiff <= 1);
    return {
      startedImmediatelyBefore,
      daysSinceLastStart: dayDiff !== null ? Math.max(0, dayDiff) : Math.max(0, Math.round(roundDiff * 1.15)),
    };
  }

  // recentPitchLog가 비어 있는 레거시 세이브 호환: 선발 보직/선발 기록이 있고 직전 라운드(round-1/round)에 등판한 경우 차단
  // (recentPitchLog가 존재하는데 isStarter 기록이 없으면 구원 등판만 한 투수이므로 선발 등판으로 오인하지 않음)
  const hasRecentLog = (player.recentPitchLog?.length ?? 0) > 0;
  const hasStartIndicator =
    player.pitchRole === '선발' || Boolean(player.starterUsageType);
  if (!hasRecentLog && hasStartIndicator && player.lastPitchedRound > 0) {
    const roundDiff = currentRound - player.lastPitchedRound;
    const dayDiff = player.lastPitchedDate
      ? diffCalendarDays(player.lastPitchedDate, currentDate)
      : null;
    const startedImmediatelyBefore =
      (roundDiff >= 0 && roundDiff <= 1) || (dayDiff !== null && dayDiff <= 1);
    return {
      startedImmediatelyBefore,
      daysSinceLastStart: dayDiff !== null ? Math.max(0, dayDiff) : Math.max(0, Math.round(roundDiff * 1.15)),
    };
  }

  return { startedImmediatelyBefore: false, daysSinceLastStart: null };
}

/**
 * 최근 3일 누적 투구 수 계산
 */
export function getRecent3DayPitchCount(player: Player, currentDate: string): number {
  if (player.recentPitchLog && player.recentPitchLog.length > 0) {
    let total = 0;
    for (const log of player.recentPitchLog) {
      const d = diffCalendarDays(log.date, currentDate);
      if (d !== null && d >= 0 && d <= 3) {
        total += log.pitches;
      }
    }
    return total;
  }
  return player.recent3DayPitches ?? 0;
}

/**
 * 투수 보직 표준화 ('중간' -> '중간계투')
 */
export function normalizeBullpenRole(role?: Player['pitchRole']): BullpenRoleType {
  switch (role) {
    case '마무리':
      return '마무리';
    case '셋업맨':
      return '셋업맨';
    case '필승조':
      return '필승조';
    case '추격조':
      return '추격조';
    case '롱릴리프':
      return '롱릴리프';
    case '중간계투':
    case '중간':
    default:
      return '중간계투';
  }
}

/**
 * 사용자 구단 마무리를 항상 1명으로 유지한다 (콜업·영입으로 2명이 되거나, 기존 마무리가 다른 보직으로 옮겨 0명이 된 경우).
 * 단장이 직접 지정한 보직을 우선하고, 나머지 투수 중에서만 조정한다.
 */
function ensureSingleCloserInPlace(bullpen: Player[]): void {
  const byPriority = (a: Player, b: Player) =>
    Number(Boolean(b.pitchRoleLockedByUser)) - Number(Boolean(a.pitchRoleLockedByUser)) || b.ability - a.ability;
  const closers = bullpen.filter((p) => p.pitchRole === '마무리').sort(byPriority);
  if (closers.length > 1) {
    for (const extra of closers.slice(1)) {
      extra.pitchRole = '셋업맨';
      if (extra.position === 'CL') extra.position = 'RP';
    }
  } else if (closers.length === 0) {
    const rank = (p: Player) => (p.pitchRole === '셋업맨' ? 2 : p.pitchRole === '필승조' ? 1 : 0);
    const next = bullpen
      .filter((p) => !p.pitchRoleLockedByUser && !p.injury)
      .sort((a, b) => Number(a.position === 'SP') - Number(b.position === 'SP') || rank(b) - rank(a) || b.ability - a.ability)[0];
    if (!next) return;
    next.pitchRole = '마무리';
    // 셋업맨이 올라갔으면 필승조에서 한 명만 채워 나머지 보직은 그대로 둔다
    if (!bullpen.some((p) => p.pitchRole === '셋업맨')) {
      const setup = bullpen
        .filter((p) => p.pitchRole === '필승조' && !p.pitchRoleLockedByUser)
        .sort((a, b) => b.ability - a.ability)[0];
      if (setup) setup.pitchRole = '셋업맨';
    }
  }
}

/** 새로 합류한 구원투수를 자신보다 능력치가 낮은 투수 앞 순번에 넣는다 (맨 끝 순번에 묶여 등판이 적어지는 것 방지) */
export function insertRelieverByAbilityInPlace(career: CareerSave, teamId: TeamId, playerId: string): void {
  const team = career.teams[teamId];
  const p = career.players[playerId];
  if (!team || !p) return;
  const order = team.bullpenOrder.filter((id) => id !== playerId);
  const at = order.findIndex((id) => (career.players[id]?.ability ?? 0) < p.ability);
  order.splice(at < 0 ? order.length : at, 0, playerId);
  team.bullpenOrder = order;
}

/** 이 차이 이상 앞설 때만 보직을 맞바꿔 능력치가 조금 변할 때마다 보직이 오가지 않게 함 */
const FOREIGN_RELIEVER_PROMOTION_GAP = 3;

/**
 * 사용자 구단: 중간계투 이하에 묶인 외국인·아시아쿼터 구원투수가 필승조·셋업맨보다 확실히 뛰어나면 보직과 순번을 맞바꾼다.
 * 단장이 직접 지정한 보직은 양쪽 모두 건드리지 않는다.
 */
function promoteStrongForeignRelieversInPlace(career: CareerSave, teamId: TeamId, bullpen: Player[]): void {
  const team = career.teams[teamId];
  const isKeyRole = (p: Player) => p.pitchRole === '필승조' || p.pitchRole === '셋업맨';
  const waiting = bullpen
    .filter(
      (p) =>
        p.category !== '국내' &&
        p.position !== 'SP' &&
        !p.injury &&
        !p.pitchRoleLockedByUser &&
        !isKeyRole(p) &&
        p.pitchRole !== '마무리'
    )
    .sort((a, b) => b.ability - a.ability);
  for (const inP of waiting) {
    const outP = bullpen
      .filter((p) => isKeyRole(p) && !p.pitchRoleLockedByUser)
      .sort((a, b) => a.ability - b.ability)[0];
    if (!outP || inP.ability - outP.ability < FOREIGN_RELIEVER_PROMOTION_GAP) return;
    [inP.pitchRole, outP.pitchRole] = [outP.pitchRole, inP.pitchRole];
    const order = [...team.bullpenOrder];
    const i = order.indexOf(inP.id);
    const o = order.indexOf(outP.id);
    if (i > o) {
      [order[i], order[o]] = [order[o], order[i]];
      team.bullpenOrder = order;
    }
  }
}

/**
 * 구단 1군 불펜 6개 보직 자동 배정 (마무리 · 셋업맨 · 필승조 · 중간계투 · 추격조 · 롱릴리프)
 * 사용자 수동 지정 보직(pitchRoleLockedByUser)은 존중하며, 미지정/AI 구단은 능력치·구위·체력·나이 기반으로 배분합니다.
 */
export function assignTeamBullpenRolesInPlace(
  career: CareerSave,
  teamId: TeamId,
  options?: { forceReassign?: boolean }
): void {
  const team = career.teams[teamId];
  if (!team) return;
  const rotSet = new Set(team.rotationOrder);
  const bullpen = team.bullpenOrder
    .map((id) => career.players[id])
    .filter(
      (p): p is Player =>
        Boolean(p && p.teamId === teamId && p.role === '투수' && p.rosterTier === '1군' && !rotSet.has(p.id))
    );
  if (bullpen.length === 0) return;

  const isUser = teamId === career.playerTeamId;
  const alreadyHasModernRoles =
    bullpen.some((p) => p.pitchRole === '셋업맨') &&
    bullpen.some((p) => p.pitchRole === '롱릴리프' || p.pitchRole === '추격조');
  if (isUser && alreadyHasModernRoles && !options?.forceReassign) {
    // Normalize legacy '중간' label and invalid bullpen roles (e.g. starter moved to bullpen)
    for (const p of bullpen) {
      if (p.pitchRole === '중간') p.pitchRole = '중간계투';
      else if (!p.pitchRole || p.pitchRole === '선발' || p.pitchRole === '예비') {
        p.pitchRole = p.position === 'SP' ? '롱릴리프' : '중간계투';
      }
    }
    for (const sid of team.rotationOrder) {
      const sp = career.players[sid];
      if (sp) sp.pitchRole = '선발';
    }
    ensureSingleCloserInPlace(bullpen);
    promoteStrongForeignRelieversInPlace(career, teamId, bullpen);
    return;
  }

  // Score bullpen arms for leverage hierarchy (OOTP 구위·불펜 적합도·제구 통합 반영)
  const scoreLeverage = (p: Player): number => {
    const ootpP = p.ootpRatings?.pitching;
    const rep = p.pitchRepertoire;
    const stuff = ootpP
      ? (ootpP.stuff.cur - 65) * 0.28 + (ootpP.relieverFit - 65) * 0.14 + (ootpP.avgVelocityKmh - 142) * 0.8
      : rep
      ? (rep.avgVelocityKmh - 142) * 1.4 + (rep.breakingSharpness - 72) * 0.22
      : 0;
    const cmd = ootpP ? (ootpP.control.cur - 65) * 0.16 : rep ? (rep.command - 72) * 0.16 : 0;
    const ps = p.stats as PitcherStats;
    const outs = ps?.outs ?? 0;
    const era = outs >= 24 ? calcERA(ps.ER, outs) : null;
    const eraAdj = era !== null && Number.isFinite(era) ? Math.max(-4, Math.min(4, (4.1 - era) * 1.25)) : 0;
    return p.ability + stuff + cmd + p.form * 0.9 + eraAdj;
  };

  // Respect user-locked roles first
  const assigned = new Set<string>();
  const hasRole = (r: BullpenRoleType) =>
    bullpen.some((p) => assigned.has(p.id) && normalizeBullpenRole(p.pitchRole) === r);

  if (!options?.forceReassign) {
    for (const p of bullpen) {
      if (p.pitchRoleLockedByUser && p.pitchRole && p.pitchRole !== '선발' && p.pitchRole !== '예비') {
        p.pitchRole = normalizeBullpenRole(p.pitchRole);
        assigned.add(p.id);
      }
    }
  }

  const remaining = () => bullpen.filter((p) => !assigned.has(p.id));

  const nonSpRemaining = () => {
    const nonSp = remaining().filter((p) => p.position !== 'SP');
    return nonSp.length > 0 ? nonSp : remaining();
  };

  // 1) 마무리 (지정 pitchRole='마무리' 최우선 -> CL 포지션 -> 비선발 최고 레버리지)
  if (!hasRole('마무리')) {
    const closerPool = nonSpRemaining();
    const closer =
      closerPool.find((p) => p.pitchRole === '마무리') ??
      closerPool.find((p) => p.position === 'CL') ??
      [...closerPool].sort((a, b) => scoreLeverage(b) - scoreLeverage(a))[0];
    if (closer) {
      closer.pitchRole = '마무리';
      assigned.add(closer.id);
    }
  }

  // 2) 셋업맨 (8회 전담 핵심 불펜 — 자연 SP/투타겸업 선발 자원은 가능하면 제외)
  if (!hasRole('셋업맨')) {
    const setupPool = nonSpRemaining();
    const setup = [...setupPool].sort((a, b) => scoreLeverage(b) - scoreLeverage(a))[0];
    if (setup) {
      setup.pitchRole = '셋업맨';
      assigned.add(setup.id);
    }
  }

  // 3) 필승조 (1~2명)
  const highLevTarget = bullpen.length >= 7 ? 2 : 1;
  let highLevCount = bullpen.filter((p) => assigned.has(p.id) && p.pitchRole === '필승조').length;
  for (const p of [...remaining()].sort((a, b) => scoreLeverage(b) - scoreLeverage(a))) {
    if (highLevCount >= highLevTarget) break;
    p.pitchRole = '필승조';
    assigned.add(p.id);
    highLevCount++;
  }

  // 4) 롱릴리프 (선발 경력 또는 젊은/이닝 소화력 높은 투수 1명)
  if (!hasRole('롱릴리프') && remaining().length > 0) {
    const longCand = [...remaining()].sort((a, b) => {
      const spBonusA = a.position === 'SP' || a.pitchRole === '롱릴리프' ? 12 : 0;
      const spBonusB = b.position === 'SP' || b.pitchRole === '롱릴리프' ? 12 : 0;
      const staminaA = a.age <= 29 ? 4 : 0;
      const staminaB = b.age <= 29 ? 4 : 0;
      return spBonusB + staminaB + b.ability * 0.4 - (spBonusA + staminaA + a.ability * 0.4);
    })[0];
    if (longCand) {
      longCand.pitchRole = '롱릴리프';
      assigned.add(longCand.id);
    }
  }

  // 5) 중간계투 & 추격조 배분
  const restSorted = [...remaining()].sort((a, b) => scoreLeverage(b) - scoreLeverage(a));
  const midCut = Math.max(1, Math.ceil(restSorted.length * 0.55));
  restSorted.forEach((p, idx) => {
    p.pitchRole = idx < midCut ? '중간계투' : '추격조';
    assigned.add(p.id);
  });

  // Ensure starters in rotationOrder carry '선발'
  for (const sid of team.rotationOrder) {
    const sp = career.players[sid];
    if (sp) sp.pitchRole = '선발';
  }
}

/**
 * 1군 출전 자격 (육성/상무/FA/은퇴/해외이적 + 포스트시즌 8월 1일 이후 웨이버 제한 포함)
 */
export function isPitcherEligibleForGame(
  career: CareerSave,
  p: Player,
  isPostseason: boolean,
  isOnNationalDuty: (p: Player) => boolean
): boolean {
  if (p.role !== '투수' && !isTwoWayAutoDual(p)) return false;
  if (p.injury) return false;
  if (
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === 'FA' ||
    p.rosterTier === '제외후보' ||
    p.rosterTier === '대기'
  ) {
    return false;
  }
  if (p.rosterTier === '육성' || isMilitaryServing(p.militaryStatus)) return false;
  if (p.overseasTrainingLocation) return false;
  if (isOnNationalDuty(p)) return false;
  if (isPostseason && p.postseasonIneligibleSeason === career.season) return false;
  return true;
}

/**
 * 선발 + 불펜 게임 플랜 수립 (기본 5선발 + 4일 휴식, 포스트시즌 3~4선발 + 유동 불펜, 대체/임시선발/오프너)
 */
export function buildRealisticPitchingPlan(
  career: CareerSave,
  teamId: TeamId,
  round: number,
  date: string,
  options: {
    isPostseason: boolean;
    isDoubleheaderGame2?: boolean;
    isOnNationalDuty: (p: Player) => boolean;
  }
): PitcherGamePlan {
  assignTeamBullpenRolesInPlace(career, teamId);

  const tState = career.teams[teamId];
  const { isPostseason, isDoubleheaderGame2 = false, isOnNationalDuty } = options;

  const eligibleFirstTeam = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.rosterTier === '1군' &&
      isPitcherEligibleForGame(career, p, isPostseason, isOnNationalDuty)
  );

  // Regular season: 5-man rotation (6-man when an Ohtani-style auto two-way starter is active), minimum 4 days rest preferred
  // Postseason: 3~4-man rotation (top 4 starters), minimum 3 days rest allowed
  const rawRotation = tState.rotationOrder
    .map((id) => career.players[id])
    .filter(
      (p): p is Player =>
        Boolean(
          p &&
            p.teamId === teamId &&
            p.rosterTier === '1군' &&
            isPitcherEligibleForGame(career, p, isPostseason, isOnNationalDuty)
        )
    );

  // 오타니식 자동 동시 투타겸업(AUTO_DUAL) 1군 선발 가능 선수 자동 로테이션 포함 (타자 롤로 등록돼 있어도 선발 등판)
  const rawRotIds = new Set(rawRotation.map((p) => p.id));
  const autoDualStarters = eligibleFirstTeam.filter(
    (p) =>
      isTwoWayAutoDual(p) &&
      !rawRotIds.has(p.id) &&
      (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발') &&
      (teamId === career.playerTeamId || p.ability >= 66)
  );
  for (const twp of autoDualStarters) {
    if (rawRotation.length >= 6) {
      // 이미 6인이 채워진 경우 비-투타겸업 최약체 자리를 대체해 AUTO_DUAL 선발이 잘리지 않도록 보장
      let weakestIdx = -1;
      for (let i = rawRotation.length - 1; i >= 0; i--) {
        if (!isTwoWayAutoDual(rawRotation[i])) {
          if (weakestIdx < 0 || rawRotation[i].ability < rawRotation[weakestIdx].ability) {
            weakestIdx = i;
          }
        }
      }
      if (weakestIdx >= 0) {
        rawRotation[weakestIdx] = twp;
        rawRotIds.add(twp.id);
      }
    } else {
      rawRotation.push(twp);
      rawRotIds.add(twp.id);
    }
  }

  const maxRegularRotation =
    rawRotation.some((p) => isTwoWayAutoDual(p)) ||
    (teamId === career.playerTeamId && tState.rotationOrder.length >= 6)
      ? 6
      : 5;
  const effectiveRotation = isPostseason
    ? rawRotation.slice(0, Math.min(4, Math.max(3, rawRotation.length)))
    : rawRotation.slice(0, maxRegularRotation);

  const minStarterRestDays = isPostseason ? 3 : 4;

  const isEligibleForRegularStart = (p: Player, maxFatigue: number): boolean => {
    const startInfo = getLastStartInfo(p, date, round);
    if (startInfo.startedImmediatelyBefore) return false;
    if (startInfo.daysSinceLastStart !== null && startInfo.daysSinceLastStart < minStarterRestDays) {
      return false;
    }
    const restDays = getPitcherRestDays(p, date, round);
    // 불펜에서 선발 로테이션으로 방금 전환된 투수(최근 선발 등판 이력 없음)는
    // 짧은 구원 등판 후 2일 이상 휴식 & 피로도 여유(< 48%)가 있으면 정상 선발 투입 허용
    if (
      startInfo.daysSinceLastStart === null &&
      restDays >= 2 &&
      p.fatigue < Math.min(48, maxFatigue)
    ) {
      return true;
    }
    return restDays >= minStarterRestDays && p.fatigue < maxFatigue;
  };

  // tState.nextStarterIdx는 전체 tState.rotationOrder 기준 인덱스이므로,
  // 부상·국대 차출 등으로 일부 선발이 제외된 effectiveRotation에서도 인덱스가 밀리지 않도록 정확히 매핑·갱신
  const advanceRotationCursor = (chosen: Player): void => {
    const fullLen = tState.rotationOrder.length;
    if (fullLen > 0) {
      const fullIdx = tState.rotationOrder.indexOf(chosen.id);
      if (fullIdx >= 0) {
        tState.nextStarterIdx = (fullIdx + 1) % fullLen;
        return;
      }
    }
    if (effectiveRotation.length > 0) {
      const effIdx = effectiveRotation.indexOf(chosen);
      if (effIdx >= 0) {
        tState.nextStarterIdx = (effIdx + 1) % effectiveRotation.length;
      }
    }
  };

  let starter: Player | undefined;
  let starterUsageType: PitcherGamePlan['starterUsageType'] = '정규선발';
  let openerFollower: Player | undefined;

  if (effectiveRotation.length > 0) {
    // tState.nextStarterIdx가 가리키는 tState.rotationOrder 슬롯부터 순환 탐색해 실제 등판 예정 선발 매핑
    const effIndexById = new Map<string, number>();
    effectiveRotation.forEach((p, idx) => effIndexById.set(p.id, idx));
    let scheduledIdx =
      ((tState.nextStarterIdx % effectiveRotation.length) + effectiveRotation.length) %
      effectiveRotation.length;
    if (tState.rotationOrder.length > 0) {
      const fullLen = tState.rotationOrder.length;
      const startFull = ((tState.nextStarterIdx % fullLen) + fullLen) % fullLen;
      for (let step = 0; step < fullLen; step++) {
        const candId = tState.rotationOrder[(startFull + step) % fullLen];
        const hit = effIndexById.get(candId);
        if (hit !== undefined) {
          scheduledIdx = hit;
          break;
        }
      }
    }
    const scheduled = effectiveRotation[scheduledIdx];
    const schedSlumpingBadly =
      teamId !== career.playerTeamId &&
      !isPostseason &&
      scheduled.fatigue >= 76 &&
      scheduled.form <= -4 &&
      effectiveRotation.length >= 5;

    if (isEligibleForRegularStart(scheduled, 80) && !schedSlumpingBadly) {
      starter = scheduled;
      advanceRotationCursor(scheduled);
    } else {
      // Find another rested rotation starter (e.g., after doubleheader or compressed schedule)
      let foundIdx = -1;
      for (let offset = 1; offset < effectiveRotation.length; offset++) {
        const candIdx = (scheduledIdx + offset) % effectiveRotation.length;
        const cand = effectiveRotation[candIdx];
        if (isEligibleForRegularStart(cand, 78)) {
          foundIdx = candIdx;
          break;
        }
      }

      if (foundIdx >= 0) {
        starter = effectiveRotation[foundIdx];
        advanceRotationCursor(starter);
      } else if (!isPostseason) {
        // Regular season: look for 대체 선발 (2군/1군 비로테이션 자연 SP · 2군 외국인/아시아쿼터 상한 준수) -> 3일 휴식 정규 선발 로테이션 순환 -> 최후 수단 임시선발/오프너
        const rotIds = new Set(tState.rotationOrder);
        const isNaturalSp = (p: Player) =>
          p.position === 'SP' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP');
        const firstForeignList = Object.values(career.players).filter(
          (x) => x.teamId === teamId && x.rosterTier === '1군' && x.category === '외국인'
        );
        const firstAsiaCount = Object.values(career.players).filter(
          (x) => x.teamId === teamId && x.rosterTier === '1군' && x.category === '아시아쿼터'
        ).length;
        const asiaQuotaLimit = Math.max(
          1,
          ...(career.activeKboRules ?? []).map((r) => r.asiaQuotaLimit ?? 1)
        );
        const fLimSp = getTeamForeignQuotaLimits(career, teamId, asiaQuotaLimit);
        const canUse2ndForeignSp = (cand: Player): boolean => {
          if (cand.rosterTier !== '2군' || cand.category === '국내') return true;
          if (cand.category === '외국인') {
            if (firstForeignList.length >= fLimSp.maxRegular) return false;
            const roleLim = fLimSp.maxRegular >= 4 ? (cand.role === '투수' ? 3 : 2) : (cand.role === '투수' ? 2 : 1);
            return firstForeignList.filter((x) => x.role === cand.role).length < roleLim;
          }
          if (cand.category === '아시아쿼터') {
            return firstAsiaCount < fLimSp.maxAsiaQuota;
          }
          return true;
        };
        const substituteSp = Object.values(career.players)
          .filter((p) => {
            if (
              p.teamId !== teamId ||
              (p.rosterTier !== '1군' && p.rosterTier !== '2군') ||
              rotIds.has(p.id) ||
              !isNaturalSp(p) ||
              !canUse2ndForeignSp(p) ||
              !isPitcherEligibleForGame(career, p, false, isOnNationalDuty)
            ) {
              return false;
            }
            const startInfo = getLastStartInfo(p, date, round);
            if (startInfo.startedImmediatelyBefore) return false;
            if (startInfo.daysSinceLastStart !== null && startInfo.daysSinceLastStart < 4) return false;
            return getPitcherRestDays(p, date, round) >= 4 && p.fatigue < 62;
          })
          .sort((a, b) => b.ability - a.ability)[0];

        // 불펜 투수를 선발로 끌어다 쓰기 전에, 3일 이상 휴식한 정규 로테이션 선발(직전 경기 미등판)을 우선 투입
        const shortRestRotationCandidate = !substituteSp && !isDoubleheaderGame2
          ? effectiveRotation
              .filter((p) => {
                const startInfo = getLastStartInfo(p, date, round);
                if (startInfo.startedImmediatelyBefore) return false;
                if (startInfo.daysSinceLastStart !== null && startInfo.daysSinceLastStart < 3) return false;
                return getPitcherRestDays(p, date, round) >= 3 && p.fatigue < 86;
              })
              .sort(
                (a, b) =>
                  getPitcherRestDays(b, date, round) - getPitcherRestDays(a, date, round) ||
                  a.fatigue - b.fatigue
              )[0]
          : undefined;

        if (substituteSp) {
          starter = substituteSp;
          starterUsageType = isDoubleheaderGame2 ? '임시선발' : '대체선발';
        } else if (shortRestRotationCandidate) {
          starter = shortRestRotationCandidate;
          starterUsageType = '정규선발';
          advanceRotationCursor(shortRestRotationCandidate);
        } else {
          // 최후 수단(더블헤더 2차전 또는 선발진 심각한 공백): 롱릴리프 임시선발 또는 오프너 — 마무리·셋업·필승조 절대 제외
          const freshLongReliever = eligibleFirstTeam
            .filter((p) => {
              if (rotIds.has(p.id) || normalizeBullpenRole(p.pitchRole) !== '롱릴리프') return false;
              const startInfo = getLastStartInfo(p, date, round);
              if (startInfo.startedImmediatelyBefore) return false;
              if (startInfo.daysSinceLastStart !== null && startInfo.daysSinceLastStart < 4) return false;
              return getPitcherRestDays(p, date, round) >= 2 && p.fatigue < 48;
            })
            .sort((a, b) => (b.position === 'SP' ? 20 : 0) + b.ability - ((a.position === 'SP' ? 20 : 0) + a.ability))[0];

          const allowOpenerGame = isDoubleheaderGame2 || effectiveRotation.length <= 3;
          const freshOpener = allowOpenerGame
            ? eligibleFirstTeam
                .filter((p) => {
                  if (
                    rotIds.has(p.id) ||
                    p.id === freshLongReliever?.id ||
                    (normalizeBullpenRole(p.pitchRole) !== '중간계투' &&
                      normalizeBullpenRole(p.pitchRole) !== '추격조')
                  ) {
                    return false;
                  }
                  const startInfo = getLastStartInfo(p, date, round);
                  if (startInfo.startedImmediatelyBefore) return false;
                  if (startInfo.daysSinceLastStart !== null && startInfo.daysSinceLastStart < 3) return false;
                  return (
                    getPitcherRestDays(p, date, round) >= 2 &&
                    (p.consecutivePitchDays ?? 0) === 0 &&
                    p.fatigue < 35
                  );
                })
                .sort((a, b) => b.ability - a.ability)[0]
            : undefined;

          if (freshOpener && freshLongReliever) {
            starter = freshOpener;
            starterUsageType = '오프너';
            openerFollower = freshLongReliever;
          } else if (freshLongReliever) {
            starter = freshLongReliever;
            starterUsageType = '임시선발';
          } else {
            // Fallback to most rested rotation starter (strictly exclude yesterday/prev-game starter if any alternative exists)
            const nonConsecutiveRot = effectiveRotation.filter(
              (p) => !getLastStartInfo(p, date, round).startedImmediatelyBefore
            );
            const fallbackPool = nonConsecutiveRot.length > 0 ? nonConsecutiveRot : effectiveRotation;
            const mostRested = [...fallbackPool].sort(
              (a, b) => getPitcherRestDays(b, date, round) - getPitcherRestDays(a, date, round) || a.fatigue - b.fatigue
            )[0];
            starter = mostRested;
            advanceRotationCursor(mostRested);
          }
        }
      } else {
        // Postseason: pick most rested among top 4 rotation starters (never consecutive starts if another starter exists)
        const nonConsecutiveRot = effectiveRotation.filter(
          (p) => !getLastStartInfo(p, date, round).startedImmediatelyBefore
        );
        const fallbackPool = nonConsecutiveRot.length > 0 ? nonConsecutiveRot : effectiveRotation;
        const mostRested = [...fallbackPool].sort(
          (a, b) => getPitcherRestDays(b, date, round) - getPitcherRestDays(a, date, round) || a.fatigue - b.fatigue
        )[0];
        starter = mostRested;
        advanceRotationCursor(mostRested);
      }
    }
  }

  // Emergency fallback if rotation had 0 healthy starters (never pull closer/setup, prev-game starter, postseason 2군, or over-cap 2군 foreign)
  if (!starter) {
    const rotSet = new Set(tState.rotationOrder);
    const emFirstForeigns = Object.values(career.players).filter(
      (x) => x.teamId === teamId && x.rosterTier === '1군' && x.category === '외국인'
    );
    const emFirstAsia = Object.values(career.players).filter(
      (x) => x.teamId === teamId && x.rosterTier === '1군' && x.category === '아시아쿼터'
    ).length;
    const emAsiaCap = Math.max(
      1,
      ...(career.activeKboRules ?? []).map((r) => r.asiaQuotaLimit ?? 1)
    );
    const fLimEm = getTeamForeignQuotaLimits(career, teamId, emAsiaCap);
    const canUseEm2ndForeign = (cand: Player): boolean => {
      if (cand.rosterTier !== '2군' || cand.category === '국내') return true;
      if (cand.category === '외국인') {
        if (emFirstForeigns.length >= fLimEm.maxRegular) return false;
        const roleLim = fLimEm.maxRegular >= 4 ? (cand.role === '투수' ? 3 : 2) : (cand.role === '투수' ? 2 : 1);
        return emFirstForeigns.filter((x) => x.role === cand.role).length < roleLim;
      }
      if (cand.category === '아시아쿼터') {
        return emFirstAsia < fLimEm.maxAsiaQuota;
      }
      return true;
    };
    const subSp = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === teamId &&
          (p.rosterTier === '1군' || (!isPostseason && p.rosterTier === '2군' && canUseEm2ndForeign(p))) &&
          !rotSet.has(p.id) &&
          isPitcherEligibleForGame(career, p, isPostseason, isOnNationalDuty)
      )
      .sort((a, b) => {
        const aPrevStartPen = getLastStartInfo(a, date, round).startedImmediatelyBefore ? -100 : 0;
        const bPrevStartPen = getLastStartInfo(b, date, round).startedImmediatelyBefore ? -100 : 0;
        const aCloserPen =
          normalizeBullpenRole(a.pitchRole) === '마무리' ||
          normalizeBullpenRole(a.pitchRole) === '셋업맨'
            ? -45
            : normalizeBullpenRole(a.pitchRole) === '필승조'
              ? -25
              : 0;
        const bCloserPen =
          normalizeBullpenRole(b.pitchRole) === '마무리' ||
          normalizeBullpenRole(b.pitchRole) === '셋업맨'
            ? -45
            : normalizeBullpenRole(b.pitchRole) === '필승조'
              ? -25
              : 0;
        return (
          bPrevStartPen +
          (b.position === 'SP' ? 40 : 0) +
          b.ability +
          getPitcherRestDays(b, date, round) * 3 +
          bCloserPen -
          (aPrevStartPen + (a.position === 'SP' ? 40 : 0) + a.ability + getPitcherRestDays(a, date, round) * 3 + aCloserPen)
        );
      })[0];
    starter =
      subSp ??
      eligibleFirstTeam[0] ??
      Object.values(career.players).find(
        (p) =>
          p.teamId === teamId &&
          (!isPostseason || p.rosterTier === '1군') &&
          isPitcherEligibleForGame(career, p, isPostseason, isOnNationalDuty)
      );
    starterUsageType = subSp?.position === 'SP' ? '대체선발' : '임시선발';
  }

  if (!starter) {
    throw new Error(`No available pitcher for team ${teamId}`);
  }

  // 당일 실제 등판 선발을 기준으로 출장 28인 조율 (당일 선발 + 불펜 전원 출장 보장, 비등판 휴식 선발 우선 미출장)
  if (!isPostseason) {
    rotateBullpenGameDayActiveInPlace(career, teamId, round, isOnNationalDuty, starter.id);
  }

  // Build available bullpen pool (정규시즌 3연투·과피로 불펜 보호: 2연투 이상이거나 피로 44+ 투수는 가용 인원 충분 시 휴식 부여)
  // 오타니식 자동 동시 투타겸업 선발 자원은 비등판일 불펜 무작위 소모 방지
  const effectiveRotIds = new Set(effectiveRotation.map((p) => p.id));
  const rawBullpenPool = tState.bullpenOrder
    .map((id) => career.players[id])
    .filter(
      (p): p is Player =>
        Boolean(
          p &&
            p.teamId === teamId &&
            p.id !== starter!.id &&
            !effectiveRotIds.has(p.id) &&
            !(isTwoWayAutoDual(p) && (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP')) &&
            p.rosterTier === '1군' &&
            (isPostseason || p.gameDayActive) &&
            isPitcherEligibleForGame(career, p, isPostseason, isOnNationalDuty)
        )
    );

  const restedBullpen = !isPostseason
    ? rawBullpenPool.filter(
        (p) => (p.consecutivePitchDays ?? 0) < 2 && (p.fatigue ?? 0) < 44
      )
    : rawBullpenPool;

  // 사용자 구단은 2연투 투수도 불펜 명단에 남김 → 실시간 중계에서 직접 3연투 이상 기용 가능
  // (자동 기용은 연투·피로 감점으로 여전히 휴식 우선)
  const bullpenPool =
    teamId === career.playerTeamId || restedBullpen.length < 3 ? [...rawBullpenPool] : [...restedBullpen];

  // Postseason flexible bullpen: rested 4th/5th starters ONLY (protect #1~#3 scheduled rotation arms!)
  if (isPostseason) {
    for (const sid of tState.rotationOrder.slice(3)) {
      if (sid === starter.id) continue;
      const sp = career.players[sid];
      if (
        sp &&
        sp.teamId === teamId &&
        sp.rosterTier === '1군' &&
        isPitcherEligibleForGame(career, sp, true, isOnNationalDuty) &&
        !bullpenPool.some((b) => b.id === sp.id) &&
        getPitcherRestDays(sp, date, round) >= 2 &&
        sp.fatigue < 48
      ) {
        bullpenPool.push(sp);
      }
    }
  }

  const relievers =
    bullpenPool.length > 0
      ? bullpenPool
      : eligibleFirstTeam.filter((p) => p.id !== starter!.id);

  return {
    starter,
    starterUsageType,
    relievers,
    openerFollower,
    bullpenRoleRank:
      teamId === career.playerTeamId ? computeBullpenRoleRank(career, teamId) : undefined,
  };
}

/**
 * 구단 감독 성향 기반 투수 교체 프로파일
 */
function getManagerPitchingHookProfile(career: CareerSave, teamId: TeamId): {
  starterPitchSoftCap: number;
  starterPitchHardCap: number;
  quickHookBias: number; // +값일수록 빠른 불펜 투입
  bullpenTrust: number;
} {
  const manager: Coach | undefined = (career.coaches[teamId] ?? []).find((c) => c.role === '감독');
  const style = manager?.tacticalStyle ?? '밸런스';
  const pitchChg = manager?.subRatings?.pitchingChange ?? manager?.ability ?? 75;
  const iqAdj = (pitchChg - 75) * 0.04;

  if (style === '투수전·불펜운용') {
    return {
      starterPitchSoftCap: 92,
      starterPitchHardCap: 109,
      quickHookBias: 0.28 + iqAdj,
      bullpenTrust: 1.12,
    };
  }
  if (style === '빅볼·공격야구') {
    return {
      starterPitchSoftCap: 98,
      starterPitchHardCap: 113,
      quickHookBias: -0.1 + iqAdj,
      bullpenTrust: 0.96,
    };
  }
  if (style === '육성·데이터') {
    return {
      starterPitchSoftCap: 91,
      starterPitchHardCap: 108,
      quickHookBias: 0.22 + iqAdj,
      bullpenTrust: 1.06,
    };
  }
  return {
    starterPitchSoftCap: 95,
    starterPitchHardCap: 111,
    quickHookBias: 0.05 + iqAdj,
    bullpenTrust: 1.0,
  };
}

interface PitcherInningSegment {
  player: Player;
  isStarter: boolean;
  roleUsed: string;
  outs: number;
  runs: number;
  hits: number;
  bb: number;
  so: number;
  pitches: number;
  enteredInSaveSit: boolean;
  enteredLead: number;
  exitedLead: number;
  blewSave: boolean;
  finishedGame: boolean;
  pitchedInnings: number[];
}

/**
 * 상황별 불펜투수 선택 AI (6개 보직 + 최근 등판/연투/피로도/장기 미등판 기회 부여 + 포스트시즌 유동 운용)
 */
function pickSituationalReliever(params: {
  available: Player[];
  usedIds: Set<string>;
  inning: number;
  totalInnings: number;
  currentLead: number; // teamScore - oppScore at entry
  isOpenerFollow: boolean;
  openerFollower?: Player;
  date: string;
  round: number;
  isPostseason: boolean;
  isDoubleheaderGame2: boolean;
  rng: SeededRng;
}): Player | null {
  const {
    available,
    usedIds,
    inning,
    totalInnings,
    currentLead,
    isOpenerFollow,
    openerFollower,
    date,
    round,
    isPostseason,
    isDoubleheaderGame2,
    rng,
  } = params;

  const candidates = available.filter((p) => !usedIds.has(p.id));
  if (candidates.length === 0) return null;

  if (isOpenerFollow && openerFollower && !usedIds.has(openerFollower.id)) {
    return openerFollower;
  }

  const isSaveSituation9th = inning >= totalInnings && currentLead >= 1 && currentLead <= 3;
  const is8thHoldSit = inning === totalInnings - 1 && currentLead >= 1 && currentLead <= 3;
  const isTightLeverage =
    inning >= 6 && currentLead >= 0 && currentLead <= 3;
  const isEarlyMopUp = inning <= 5;
  const isTrailingBig = currentLead <= -4;
  const isBigLead = currentLead >= 4;

  // Target role preference map for current situation
  const getRoleMatchBonus = (p: Player): number => {
    const role = p.pitchRole === '선발' ? '롱릴리프' : normalizeBullpenRole(p.pitchRole);
    if (isSaveSituation9th) {
      if (role === '마무리') return 42;
      if (role === '셋업맨') return 26;
      if (role === '필승조') return 16;
      return -10;
    }
    if (is8thHoldSit) {
      if (role === '셋업맨') return 36;
      if (role === '필승조') return 26;
      if (role === '마무리') return isPostseason ? 14 : -24; // Save closer for 9th in regular season
      if (role === '중간계투') return 10;
      return -8;
    }
    if (isTightLeverage) {
      if (role === '필승조') return 30;
      if (role === '셋업맨') return inning >= 7 ? 20 : 6;
      if (role === '중간계투') return 22;
      if (role === '마무리') return -30;
      if (role === '롱릴리프') return inning <= 6 ? 10 : -4;
      return 2;
    }
    if (isEarlyMopUp || isTrailingBig) {
      if (role === '롱릴리프') return 34;
      if (role === '추격조') return 26;
      if (role === '중간계투') return 12;
      if (role === '마무리' || role === '셋업맨' || role === '필승조') return -34;
      return 0;
    }
    if (isBigLead) {
      if (role === '추격조') return 24;
      if (role === '중간계투') return 22;
      if (role === '롱릴리프') return 14;
      if (role === '마무리' || role === '셋업맨' || role === '필승조') return -26;
      return 0;
    }
    // Close trailing (-3..-1)
    if (role === '추격조') return 26;
    if (role === '중간계투') return 24;
    if (role === '롱릴리프') return 14;
    if (role === '필승조') return inning >= 7 && currentLead === -1 ? 14 : -10;
    if (role === '마무리' || role === '셋업맨') return -24;
    return 0;
  };

  let best: Player | null = null;
  let bestScore = -99999;

  for (const p of candidates) {
    const restDays = getPitcherRestDays(p, date, round);
    const consec = p.consecutivePitchDays ?? 0;
    const recent3d = getRecent3DayPitchCount(p, date);
    const gPlayed = getPlayerSeasonPitcherStats(p)?.G ?? 0;

    let score = getRoleMatchBonus(p);
    score += (p.ability - 70) * 0.65 + p.form * 1.1;

    // Anti-overuse penalties (prevent concentrating appearances on one reliever)
    score -= p.fatigue * 0.85;
    if (consec >= 3) score -= isPostseason ? 32 : 85;
    else if (consec === 2) score -= isPostseason ? 12 : 44;
    else if (consec === 1) score -= isPostseason ? 4 : 14;

    if (recent3d >= 55) score -= 35;
    else if (recent3d >= 35) score -= 18;

    // Doubleheader game 2 protection: avoid relievers who already threw heavily today
    if (isDoubleheaderGame2 && restDays === 0) {
      score -= 48;
    }

    // Balance seasonal appearance load across bullpen
    score -= gPlayed * 0.28;

    // Give rust-breaker innings to long-idle relievers (especially in non-critical situations)
    if (restDays >= 6) {
      const rustBonus = isTightLeverage || isSaveSituation9th ? 6 : 22;
      score += rustBonus;
    } else if (restDays >= 4) {
      score += 8;
    }
    // 4점 차 이상 리드: 오래 쉰(5일+) 필승조·셋업맨은 실전 감각 점검 등판 우선 (보직 감점 상쇄)
    if (isBigLead && inning >= 6 && restDays >= 5 && consec === 0) {
      const r = normalizeBullpenRole(p.pitchRole);
      if (r === '필승조' || r === '셋업맨') score += 48;
    }

    // Slight organic randomness so usage varies naturally without hard-coding
    score += (rng.next() - 0.5) * 7;

    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return best;
}

/**
 * 실제 이닝 단위 투수 운용 · 투구 수 · 교체 AI · 승리/패전/홀드/세이브/블론세이브/QS/QS+/완투/완봉/노히트노런/퍼펙트게임 시뮬레이터
 * 기존 경기 스코어보드(이닝별 득점, 총 피안타, 총 피홈런, 총 아웃카운트)와 100% 정합성을 보장합니다.
 */
export function simulateInningByInningPitchingBox(params: {
  career: CareerSave;
  teamId: TeamId;
  oppTeamId: TeamId;
  plan: PitcherGamePlan;
  teamInningRuns: number[]; // 우리 팀 공격 이닝 득점
  oppInningRuns: number[]; // 상대 팀 공격 이닝 득점 (= 우리 투수진 실점)
  totalOutsNeeded: number;
  totalHitsAllowed: number;
  totalHrAllowed: number;
  teamWon: boolean;
  teamLost: boolean;
  isHomeSide: boolean;
  round: number;
  date: string;
  isPostseason: boolean;
  isDoubleheaderGame2: boolean;
  hasRivalry: boolean;
  getPerfDelta: (p: Player) => number;
  rng: SeededRng;
}): BoxscorePitcherLine[] {
  const {
    career,
    teamId,
    plan,
    teamInningRuns,
    oppInningRuns,
    totalOutsNeeded,
    totalHitsAllowed,
    totalHrAllowed,
    teamWon,
    teamLost,
    isHomeSide,
    round,
    date,
    isPostseason,
    isDoubleheaderGame2,
    hasRivalry,
    getPerfDelta,
    rng,
  } = params;

  let lastScoringHalfInning = 0;
  for (let i = oppInningRuns.length - 1; i >= 0; i--) {
    if ((oppInningRuns[i] ?? 0) > 0) {
      lastScoringHalfInning = i + 1;
      break;
    }
  }
  const totalHalfInnings = Math.max(
    1,
    Math.ceil(totalOutsNeeded / 3),
    lastScoringHalfInning
  );
  const hookProfile = getManagerPitchingHookProfile(career, teamId);

  // Pre-distribute opponent hits across innings consistent with oppInningRuns
  const inningHits = new Array<number>(totalHalfInnings).fill(0);
  const inningRunWeights = oppInningRuns.slice(0, totalHalfInnings).map((r) => 1.0 + r * 2.4);
  const wSum = inningRunWeights.reduce((a, b) => a + b, 0) || 1;
  let hitsRem = totalHitsAllowed;
  // Guarantee scoring innings have plausible hits first
  for (let i = 0; i < totalHalfInnings && hitsRem > 0; i++) {
    if ((oppInningRuns[i] ?? 0) > 0) {
      const guaranteed = Math.min(hitsRem, Math.max(1, Math.min(oppInningRuns[i], 2)));
      inningHits[i] += guaranteed;
      hitsRem -= guaranteed;
    }
  }
  while (hitsRem > 0) {
    let roll = rng.next() * wSum;
    let pick = 0;
    for (let i = 0; i < totalHalfInnings; i++) {
      roll -= inningRunWeights[i];
      if (roll <= 0) {
        pick = i;
        break;
      }
    }
    inningHits[pick] += 1;
    hitsRem--;
  }

  // Helper to know score before/after an inning
  const teamCumBefore = (innIdx: number) =>
    teamInningRuns.slice(0, innIdx).reduce((a, b) => a + (b ?? 0), 0);
  const oppCumBefore = (innIdx: number) =>
    oppInningRuns.slice(0, innIdx).reduce((a, b) => a + (b ?? 0), 0);

  const segments: PitcherInningSegment[] = [];
  const usedRelieverIds = new Set<string>();

  // Helper to simulate BB/SO/pitches for a pitcher's outs & hits in a slice
  const calcSliceMetrics = (
    p: Player,
    outsInSlice: number,
    hitsInSlice: number,
    runsInSlice: number,
    cumPitchesBefore: number
  ): { bb: number; so: number; pitches: number } => {
    const rep = p.pitchRepertoire;
    const ctrlBonus = p.trainingFocus === '제구' ? -0.05 : 0;
    const stuffBonus = isStuffFocus(p.trainingFocus) ? 0.11 : 0;
    const rivalryK = hasRivalry ? 0.04 : 0;
    const fatigueFactor = Math.max(0, (p.fatigue + cumPitchesBefore * 0.35 - 55) / 100);
    const cmdEffect = rep ? -(rep.command - 78) * 0.0055 : 0;
    const veloKEffect = rep
      ? (rep.avgVelocityKmh - 145) * 0.018 + (rep.breakingSharpness - 78) * 0.0065
      : 0;
    const perfDelta = getPerfDelta(p);
    const effAbil = p.ability + perfDelta * 0.55;

    const bbRatePerInning = Math.max(
      0.11,
      0.34 - (effAbil - 74) * 0.0085 + ctrlBonus + cmdEffect + fatigueFactor * 0.16
    );
    const expectedBb = (outsInSlice / 3) * bbRatePerInning + (runsInSlice >= 2 ? 0.25 : 0);
    // Keep no-hit / perfect game possibilities genuinely achievable when totalHitsAllowed === 0
    const bb =
      totalHitsAllowed === 0 && runsInSlice === 0 && rng.next() < 0.72
        ? 0
        : Math.max(
            0,
            Math.floor(expectedBb) + (rng.next() < expectedBb - Math.floor(expectedBb) ? 1 : 0)
          );

    const soRatePerInning = Math.max(
      0.42,
      0.74 + stuffBonus + rivalryK + veloKEffect + (effAbil - 74) * 0.019 - fatigueFactor * 0.12
    );
    const expectedSo = (outsInSlice / 3) * soRatePerInning;
    const so = Math.min(
      outsInSlice,
      Math.max(0, Math.floor(expectedSo) + (rng.next() < expectedSo - Math.floor(expectedSo) ? 1 : 0))
    );

    // Realistic KBO pitch count: ~15-17 pitches per clean inning, more with hits/walks/strikeouts
    const commandEfficiency = rep ? (78 - rep.command) * 0.08 : 0;
    const pitchesPerOut = 3.55 + commandEfficiency + (rng.next() - 0.45) * 0.9;
    const pitches = Math.max(
      outsInSlice * 2 + hitsInSlice + bb * 4,
      Math.round(outsInSlice * pitchesPerOut + hitsInSlice * 3.1 + bb * 4.2 + so * 0.8 + runsInSlice * 1.2)
    );

    return { bb, so, pitches };
  };

  // Start with the starting pitcher
  const starter = plan.starter;
  const starterRep = starter.pitchRepertoire;
  const starterStaminaBase =
    plan.starterUsageType === '오프너'
      ? 34
      : plan.starterUsageType === '임시선발'
      ? 72
      : plan.starterUsageType === '대체선발'
      ? 84
      : Math.max(82, Math.min(108, 92 + (starter.ability - 75) * 0.75 + ((starterRep?.command ?? 75) - 75) * 0.22 - starter.fatigue * 0.28));

  let activeSegment: PitcherInningSegment = {
    player: starter,
    isStarter: true,
    roleUsed: plan.starterUsageType === '오프너' ? '오프너' : '선발',
    outs: 0,
    runs: 0,
    hits: 0,
    bb: 0,
    so: 0,
    pitches: 0,
    enteredInSaveSit: false,
    enteredLead: 0,
    exitedLead: 0,
    blewSave: false,
    finishedGame: false,
    pitchedInnings: [],
  };
  segments.push(activeSegment);

  let starterPulled = false;

  for (let innIdx = 0; innIdx < totalHalfInnings; innIdx++) {
    const inningNo = innIdx + 1;
    const innRuns = oppInningRuns[innIdx] ?? 0;
    const innHits = inningHits[innIdx] ?? 0;
    const outsThisInning =
      innIdx === totalHalfInnings - 1
        ? Math.max(0, Math.min(3, totalOutsNeeded - (totalHalfInnings - 1) * 3))
        : 3;
    // 홈팀은 이닝 초 수비(자팀 말 공격 전), 원정팀은 이닝 말 수비(자팀 초 공격 후)
    const teamRunsAtDefense = isHomeSide ? teamCumBefore(innIdx) : teamCumBefore(innIdx + 1);
    const leadAtInningStart = teamRunsAtDefense - oppCumBefore(innIdx);
    const leadAtInningEnd = teamRunsAtDefense - oppCumBefore(innIdx + 1);

    // Decide BEFORE starting this inning whether to change pitchers
    if (!starterPulled) {
      let shouldPullStarterBeforeInning = false;
      const pc = activeSegment.pitches;
      const runsSoFar = activeSegment.runs;
      const isSpecialBid =
        inningNo >= 7 &&
        activeSegment.runs === 0 &&
        (activeSegment.hits === 0 || (inningNo >= 8 && activeSegment.hits <= 3));

      if (plan.starterUsageType === '오프너') {
        if (inningNo >= 3 || pc >= 35 || runsSoFar >= 2) {
          shouldPullStarterBeforeInning = true;
        }
      } else if (plan.starterUsageType === '임시선발') {
        if (inningNo >= 5 || pc >= 76 || runsSoFar >= 4) {
          shouldPullStarterBeforeInning = true;
        }
      } else {
        // Standard / Substitute starter hook AI:
        // 1) Hard cap >= 110 pitches unless special milestone (shutout/no-hitter/perfect game bid)
        if (pc >= hookProfile.starterPitchHardCap && !(isSpecialBid && pc < 120)) {
          shouldPullStarterBeforeInning = true;
        }
        // 2) Soft review window 90~100+ pitches
        else if (pc >= hookProfile.starterPitchSoftCap) {
          const fatigueStress = Math.max(0, (starter.fatigue + pc * 0.45 - 62) * 0.012);
          const runStress = runsSoFar >= 4 ? 0.38 : runsSoFar >= 3 ? 0.18 : runsSoFar === 0 ? -0.22 : 0;
          const abilityBonus = (starter.ability - 78) * 0.018;
          const specialHold = isSpecialBid ? -0.45 : 0;
          const pullProb = Math.min(
            0.96,
            Math.max(
              0.08,
              0.46 +
                (pc - hookProfile.starterPitchSoftCap) * 0.032 +
                fatigueStress +
                runStress +
                hookProfile.quickHookBias -
                abilityBonus +
                specialHold
            )
          );
          if (rng.next() < pullProb) shouldPullStarterBeforeInning = true;
        }
        // 3) Blowup / heavy damage before 90 pitches
        else if (runsSoFar >= 6 && inningNo >= 4) {
          shouldPullStarterBeforeInning = true;
        } else if (runsSoFar >= 5 && inningNo >= 5 && rng.next() < 0.72) {
          shouldPullStarterBeforeInning = true;
        } else if (pc >= starterStaminaBase && inningNo >= 6 && rng.next() < 0.65) {
          shouldPullStarterBeforeInning = true;
        } else if (inningNo >= 7 && !isSpecialBid && pc >= 84 && rng.next() < 0.56 + hookProfile.quickHookBias) {
          shouldPullStarterBeforeInning = true;
        } else if (inningNo >= 8 && !isSpecialBid && rng.next() < 0.84) {
          shouldPullStarterBeforeInning = true;
        } else if (inningNo === totalHalfInnings && leadAtInningStart >= 1 && leadAtInningStart <= 3 && !isSpecialBid) {
          // Close 9th save situation: usually hand to closer unless shutout/no-hit CG bid
          shouldPullStarterBeforeInning = pc >= 82 || rng.next() < 0.88;
        }
      }

      if (shouldPullStarterBeforeInning && plan.relievers.some((r) => !usedRelieverIds.has(r.id))) {
        starterPulled = true;
        activeSegment.exitedLead = leadAtInningStart;
        const nextRel = pickSituationalReliever({
          available: plan.relievers,
          usedIds: usedRelieverIds,
          inning: inningNo,
          totalInnings: totalHalfInnings,
          currentLead: leadAtInningStart,
          isOpenerFollow: plan.starterUsageType === '오프너' && segments.length === 1,
          openerFollower: plan.openerFollower,
          date,
          round,
          isPostseason,
          isDoubleheaderGame2,
          rng,
        });
        if (nextRel) {
          usedRelieverIds.add(nextRel.id);
          const inSaveSit = leadAtInningStart >= 1 && leadAtInningStart <= 3;
          activeSegment = {
            player: nextRel,
            isStarter: false,
            roleUsed:
              nextRel.pitchRole === '선발' ? '불펜지원' : normalizeBullpenRole(nextRel.pitchRole),
            outs: 0,
            runs: 0,
            hits: 0,
            bb: 0,
            so: 0,
            pitches: 0,
            enteredInSaveSit: inSaveSit,
            enteredLead: leadAtInningStart,
            exitedLead: leadAtInningStart,
            blewSave: false,
            finishedGame: false,
            pitchedInnings: [],
          };
          segments.push(activeSegment);
        } else {
          starterPulled = false;
        }
      }
    } else {
      // Reliever already on the mound: decide whether to bring a fresh reliever for this inning
      const role = normalizeBullpenRole(activeSegment.player.pitchRole);
      const isLongArm =
        role === '롱릴리프' ||
        activeSegment.player.id === plan.openerFollower?.id ||
        activeSegment.roleUsed === '불펜지원';
      const maxRelOuts = isLongArm ? 6 : role === '추격조' && leadAtInningStart <= -4 ? 6 : 3;
      const mustBringCloser =
        inningNo === totalHalfInnings &&
        leadAtInningStart >= 1 &&
        leadAtInningStart <= 3 &&
        role !== '마무리';
      const mustBringSetup =
        inningNo === totalHalfInnings - 1 &&
        leadAtInningStart >= 1 &&
        leadAtInningStart <= 3 &&
        (role === '롱릴리프' || role === '추격조' || role === '중간계투');

      const shouldChangeReliever =
        mustBringCloser ||
        mustBringSetup ||
        activeSegment.outs >= maxRelOuts ||
        activeSegment.pitches >= (isLongArm ? 42 : 24) ||
        activeSegment.runs >= 2 ||
        (activeSegment.outs >= 3 && (!isLongArm || rng.next() < 0.78));

      if (shouldChangeReliever) {
        const nextRel = pickSituationalReliever({
          available: plan.relievers,
          usedIds: usedRelieverIds,
          inning: inningNo,
          totalInnings: totalHalfInnings,
          currentLead: leadAtInningStart,
          isOpenerFollow: false,
          date,
          round,
          isPostseason,
          isDoubleheaderGame2,
          rng,
        });
        if (nextRel) {
          activeSegment.exitedLead = leadAtInningStart;
          usedRelieverIds.add(nextRel.id);
          const inSaveSit = leadAtInningStart >= 1 && leadAtInningStart <= 3;
          activeSegment = {
            player: nextRel,
            isStarter: false,
            roleUsed:
              nextRel.pitchRole === '선발' ? '불펜지원' : normalizeBullpenRole(nextRel.pitchRole),
            outs: 0,
            runs: 0,
            hits: 0,
            bb: 0,
            so: 0,
            pitches: 0,
            enteredInSaveSit: inSaveSit,
            enteredLead: leadAtInningStart,
            exitedLead: leadAtInningStart,
            blewSave: false,
            finishedGame: false,
            pitchedInnings: [],
          };
          segments.push(activeSegment);
        }
      }
    }

    // Check mid-inning pitching change (run explosion / baserunner jam / 110+ pitch mid-inning hook)
    const canMidInningHook =
      plan.relievers.some((r) => !usedRelieverIds.has(r.id)) &&
      ((!starterPulled &&
        ((innRuns >= 3 && inningNo >= 3) ||
          (activeSegment.pitches >= 96 && (innRuns >= 2 || innHits >= 2)) ||
          (activeSegment.pitches >= 106 && innHits >= 1))) ||
        (starterPulled && innRuns >= 3 && activeSegment.pitches >= 16));

    if (canMidInningHook && outsThisInning >= 2) {
      const outsBeforeHook = outsThisInning === 2 ? 1 : rng.int(1, 2);
      const outsAfterHook = outsThisInning - outsBeforeHook;
      const runsBefore =
        innRuns > 0 ? Math.max(1, Math.min(innRuns, Math.ceil(innRuns * 0.72))) : 0;
      const runsAfter = innRuns - runsBefore;
      const hitsBefore = Math.max(Math.min(innHits, 1), Math.min(innHits, Math.ceil(innHits * 0.7)));
      const hitsAfter = innHits - hitsBefore;

      const m1 = calcSliceMetrics(activeSegment.player, outsBeforeHook, hitsBefore, runsBefore, activeSegment.pitches);
      activeSegment.outs += outsBeforeHook;
      activeSegment.runs += runsBefore;
      activeSegment.hits += hitsBefore;
      activeSegment.bb += m1.bb;
      activeSegment.so += m1.so;
      activeSegment.pitches += m1.pitches;
      activeSegment.pitchedInnings.push(inningNo);

      const midLead = leadAtInningStart - runsBefore;
      activeSegment.exitedLead = midLead;
      if (activeSegment.enteredInSaveSit && activeSegment.enteredLead > 0 && midLead <= 0) {
        activeSegment.blewSave = true;
      }

      if (!starterPulled) starterPulled = true;
      const fireman = pickSituationalReliever({
        available: plan.relievers,
        usedIds: usedRelieverIds,
        inning: inningNo,
        totalInnings: totalHalfInnings,
        currentLead: midLead,
        isOpenerFollow: plan.starterUsageType === '오프너' && segments.length === 1,
        openerFollower: plan.openerFollower,
        date,
        round,
        isPostseason,
        isDoubleheaderGame2,
        rng,
      });

      if (fireman) {
        usedRelieverIds.add(fireman.id);
        const firemanSaveSit = midLead >= 1 && midLead <= 3;
        activeSegment = {
          player: fireman,
          isStarter: false,
          roleUsed:
            fireman.pitchRole === '선발' ? '불펜지원' : normalizeBullpenRole(fireman.pitchRole),
          outs: 0,
          runs: 0,
          hits: 0,
          bb: 0,
          so: 0,
          pitches: 0,
          enteredInSaveSit: firemanSaveSit,
          enteredLead: midLead,
          exitedLead: leadAtInningEnd,
          blewSave: false,
          finishedGame: false,
          pitchedInnings: [],
        };
        segments.push(activeSegment);
      }

      const m2 = calcSliceMetrics(activeSegment.player, outsAfterHook, hitsAfter, runsAfter, activeSegment.pitches);
      activeSegment.outs += outsAfterHook;
      activeSegment.runs += runsAfter;
      activeSegment.hits += hitsAfter;
      activeSegment.bb += m2.bb;
      activeSegment.so += m2.so;
      activeSegment.pitches += m2.pitches;
      activeSegment.pitchedInnings.push(inningNo);
      activeSegment.exitedLead = leadAtInningEnd;
      if (activeSegment.enteredInSaveSit && activeSegment.enteredLead > 0 && leadAtInningEnd <= 0) {
        activeSegment.blewSave = true;
      }
    } else {
      // Full (or partial walk-off) inning pitched by activeSegment
      const m = calcSliceMetrics(
        activeSegment.player,
        outsThisInning,
        innHits,
        innRuns,
        activeSegment.pitches
      );
      activeSegment.outs += outsThisInning;
      activeSegment.runs += innRuns;
      activeSegment.hits += innHits;
      activeSegment.bb += m.bb;
      activeSegment.so += m.so;
      activeSegment.pitches += m.pitches;
      activeSegment.pitchedInnings.push(inningNo);
      activeSegment.exitedLead = leadAtInningEnd;
      if (activeSegment.enteredInSaveSit && activeSegment.enteredLead > 0 && leadAtInningEnd <= 0) {
        activeSegment.blewSave = true;
      }
    }
  }

  // Mark game finisher
  if (segments.length > 0) {
    segments[segments.length - 1].finishedGame = true;
  }

  // Build BoxscorePitcherLine array
  const lines: BoxscorePitcherLine[] = segments.map((seg) => ({
    playerId: seg.player.id,
    name: seg.player.name,
    GS: seg.isStarter ? 1 : 0,
    outs: seg.outs,
    W: 0,
    L: 0,
    HLD: 0,
    SV: 0,
    BS: seg.blewSave ? 1 : 0,
    QS: 0,
    QSP: 0,
    CG: 0,
    SHO: 0,
    NH: 0,
    PG: 0,
    H: seg.hits,
    BB: seg.bb,
    SO: seg.so,
    ER: 0,
    R: seg.runs,
    HR: 0,
    PC: seg.pitches,
    pitchRoleUsed: seg.roleUsed,
    starterUsageType: seg.isStarter ? plan.starterUsageType : undefined,
  }));

  // Reconcile exact totalOutsNeeded safety check
  let outDiff = totalOutsNeeded - lines.reduce((s, l) => s + l.outs, 0);
  if (outDiff > 0 && lines.length > 0) {
    lines[lines.length - 1].outs += outDiff;
  } else if (outDiff < 0 && lines.length > 0) {
    for (let i = lines.length - 1; i >= 0 && outDiff < 0; i--) {
      const cut = Math.min(lines[i].outs, -outDiff);
      lines[i].outs -= cut;
      outDiff += cut;
    }
  }

  // Distribute HRs strictly to pitchers who allowed runs & hits
  let hrsLeft = totalHrAllowed;
  let hrGuard = 0;
  while (hrsLeft > 0 && hrGuard < 100) {
    hrGuard++;
    const withRoomAndHits = lines.filter((l) => l.R - l.HR > 0 && l.H - l.HR > 0);
    const withRoom = lines.filter((l) => l.R - l.HR > 0);
    const candidates = withRoomAndHits.length > 0 ? withRoomAndHits : withRoom;
    if (candidates.length === 0) break;
    const target = rng.pick(candidates);
    target.HR += 1;
    hrsLeft--;
  }
  if (hrsLeft > 0 && lines.length > 0) {
    lines[0].HR += hrsLeft;
    lines[0].R = Math.max(lines[0].R, lines[0].HR);
  }

  // Earned runs strictly bounded by [HR, R]
  for (const l of lines) {
    const unearned = rng.next() < 0.085 && l.R > l.HR ? 1 : 0;
    l.ER = Math.min(l.R, Math.max(l.HR, l.R - unearned));
  }

  // Official Starter Milestones: QS, QS+, CG, SHO, NH, PG
  const stLine = lines[0];
  if (stLine && stLine.GS === 1) {
    if (stLine.outs >= 18 && stLine.ER <= 3) stLine.QS = 1;
    if (stLine.outs >= 21 && stLine.ER <= 3) stLine.QSP = 1;
    if (lines.length === 1 && stLine.outs >= totalOutsNeeded) {
      stLine.CG = 1;
      if (teamWon && stLine.R === 0) stLine.SHO = 1;
      if (teamWon && stLine.H === 0 && stLine.outs >= 27) {
        stLine.NH = 1;
        if (stLine.BB === 0 && stLine.R === 0) {
          stLine.PG = 1;
        }
      }
    }
  }

  // Official W, L, HLD, SV, BS attribution
  const finalMargin =
    teamInningRuns.reduce((a, b) => a + (b ?? 0), 0) -
    oppInningRuns.reduce((a, b) => a + (b ?? 0), 0);

  // 홈팀 끝내기 승리 시 마지막 이닝 초를 마친 투수의 exitedLead를 최종 리드(finalMargin)로 반영
  if (isHomeSide && segments.length > 0) {
    segments[segments.length - 1].exitedLead = finalMargin;
  }

  if (teamWon) {
    // Check if starter qualifies for win (5+ IP and team held lead upon exit without losing it)
    const stSeg = segments[0];
    const stLastInn = stSeg.pitchedInnings[stSeg.pitchedInnings.length - 1] ?? 0;
    const startCheckIdx = Math.max(0, stLastInn - 1);
    const starterExitedMidInning =
      segments.length > 1 && segments[1].pitchedInnings[0] === stLastInn;
    let leadLostAfterStarter = segments.slice(1).some((s) => s.blewSave);
    const loopStartIdx = isHomeSide || starterExitedMidInning ? startCheckIdx : startCheckIdx + 1;
    for (let i = loopStartIdx; !leadLostAfterStarter && i < totalHalfInnings; i++) {
      if (
        isHomeSide &&
        (starterExitedMidInning ? i >= startCheckIdx : i > startCheckIdx) &&
        teamCumBefore(i) - oppCumBefore(i + 1) <= 0
      ) {
        leadLostAfterStarter = true;
        break;
      }
      if (teamCumBefore(i + 1) - oppCumBefore(i + 1) <= 0) {
        leadLostAfterStarter = true;
        break;
      }
    }

    if (stLine.outs >= 15 && stSeg.exitedLead > 0 && !leadLostAfterStarter) {
      stLine.W = 1;
    } else if (lines.length > 1) {
      // Find reliever on mound when decisive go-ahead lead was taken (including closer who blew save before walk-off)
      let winIdx = -1;
      for (let i = lines.length - 1; i >= 1; i--) {
        const seg = segments[i];
        if (seg.exitedLead > 0 && (seg.enteredLead <= 0 || seg.blewSave)) {
          winIdx = i;
          break;
        }
      }
      if (winIdx < 0) {
        // Fallback: non-finisher middle/setup reliever with best performance
        const maxIdx = finalMargin <= 3 && lines.length > 2 ? lines.length - 2 : lines.length - 1;
        winIdx = maxIdx >= 1 ? maxIdx : 1;
        for (let i = 1; i <= maxIdx; i++) {
          if (lines[i].ER === 0 && lines[i].outs >= lines[winIdx].outs) {
            winIdx = i;
          }
        }
      }
      lines[winIdx].W = 1;
    } else {
      stLine.W = 1;
    }

    // Save attribution (team win only)
    if (lines.length >= 2) {
      const lastIdx = lines.length - 1;
      const lastSeg = segments[lastIdx];
      const lastLine = lines[lastIdx];
      const qualifiesForSave =
        lastLine.W === 0 &&
        lastSeg.finishedGame &&
        !lastSeg.blewSave &&
        lastSeg.enteredLead >= 1 &&
        ((lastSeg.enteredLead <= 3 && lastLine.outs >= 1) ||
          lastLine.outs >= 9);
      if (qualifiesForSave) {
        lastLine.SV = 1;
      }
    }
  } else if (teamLost) {
    // Pitcher who gave up the decisive go-ahead run gets the L
    let loseIdx = -1;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (segments[i].enteredLead >= 0 && segments[i].exitedLead < 0 && lines[i].R > 0) {
        loseIdx = i;
        break;
      }
    }
    if (loseIdx < 0) {
      loseIdx = 0;
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].R > lines[loseIdx].R) loseIdx = i;
      }
    }
    lines[loseIdx].L = 1;
  }

  // 공식 KBO/MLB 홀드(HLD) 집계: 팀 승패·무승부와 무관하게 세이브 상황(1~3점 리드) 등판 후 리드를 지키고 강판한 중간계투에게 부여
  if (lines.length >= 2) {
    for (let i = 1; i < lines.length; i++) {
      const seg = segments[i];
      const l = lines[i];
      if (
        !seg.finishedGame &&
        l.W === 0 &&
        l.L === 0 &&
        l.SV === 0 &&
        !seg.blewSave &&
        seg.enteredLead >= 1 &&
        seg.enteredLead <= 3 &&
        seg.exitedLead > 0 &&
        l.outs >= 1
      ) {
        l.HLD = 1;
      }
    }
  }

  return lines;
}

/**
 * 경기 종료 후 투수 연투/피로도/최근 등판일/부상 위험 갱신 (등판하지 않은 투수는 휴식 회복)
 */
export function updatePitcherWorkloadAfterGameInPlace(
  career: CareerSave,
  teamId: TeamId,
  date: string,
  round: number,
  pitchedLines: BoxscorePitcherLine[],
  options?: { isRainout?: boolean; isDoubleheaderGame2?: boolean; bullpenFatigueMult?: number }
): void {
  const pitchedMap = new Map(pitchedLines.map((l) => [l.playerId, l]));

  for (const p of Object.values(career.players)) {
    const line = pitchedMap.get(p.id);
    const hasResidualWorkload =
      p.rosterTier === '2군' &&
      ((p.consecutivePitchDays ?? 0) > 0 || (p.recent3DayPitches ?? 0) > 0);
    if (
      !line &&
      (p.teamId !== teamId ||
        (p.role !== '투수' && !isTwoWayAutoDual(p)) ||
        (p.rosterTier !== '1군' && !hasResidualWorkload))
    ) {
      continue;
    }
    if (line) {
      const prevDate = p.lastPitchedDate;
      const dayGap = diffCalendarDays(prevDate, date);
      const isBackToBack =
        dayGap !== null ? dayGap <= 1 : round - p.lastPitchedRound <= 1;

      p.consecutivePitchDays = isBackToBack ? (p.consecutivePitchDays ?? 0) + 1 : 1;
      p.lastPitchedRound = round;
      p.lastPitchedDate = date;
      if (line.starterUsageType) {
        p.starterUsageType = line.starterUsageType;
      }

      // Append to recent pitch log (keep last 10 outings)
      const prevLog = p.recentPitchLog ?? [];
      const nextLog = [
        {
          date,
          round,
          pitches: line.PC,
          outs: line.outs,
          isStarter: line.GS > 0,
        },
        ...prevLog,
      ].slice(0, 10);
      p.recentPitchLog = nextLog;
      p.recent3DayPitches = getRecent3DayPitchCount(p, date);

      // Realistic fatigue increment: starters ~36-48 on 95-110 pitches, relievers ~10-20 on 15-28 pitches
      const consecExtra = (p.consecutivePitchDays ?? 1) >= 3 ? 14 : (p.consecutivePitchDays ?? 1) === 2 ? 6 : 0;
      const dhExtra = options?.isDoubleheaderGame2 ? 5 : 0;
      const bullpenMult = options?.bullpenFatigueMult ?? 1.0;
      const fatigueAdd =
        line.GS > 0
          ? Math.round(line.PC * 0.44 + consecExtra)
          : Math.round((line.PC * 0.52 + consecExtra + dhExtra) * bullpenMult);
      p.fatigue = Math.min(100, p.fatigue + fatigueAdd);
    } else {
      // Did not pitch today -> natural rest recovery & reset consecutive streak
      const dayGap = diffCalendarDays(p.lastPitchedDate, date);
      if (dayGap === null || dayGap >= 1) {
        p.consecutivePitchDays = 0;
      }
      const isStarter = p.pitchRole === '선발' || career.teams[teamId]?.rotationOrder.includes(p.id);
      const battedToday = Boolean(p.isTwoWay && p.lastPlayedRound === round && p.lastPlayedDate === date);
      if ((!options?.isDoubleheaderGame2 && (dayGap === null || dayGap >= 1)) || options?.isRainout) {
        if (battedToday && !options?.isRainout) {
          // 비등판일 타자/야수로 출전한 투타겸업 선수는 직전 등판의 고피로(>16)는 점진 회복하되 당일 야수 피로가 0으로 초기화되지 않도록 보존
          if (p.fatigue > 16) {
            p.fatigue = Math.max(16, p.fatigue - 8);
          }
        } else {
          const restRecover = (isStarter ? 12 : 16) + (options?.isRainout ? 8 : 0);
          p.fatigue = Math.max(0, p.fatigue - restRecover);
        }
      }
      p.recent3DayPitches = getRecent3DayPitchCount(p, date);
    }
  }
}

/**
 * 휴식일(월요일 등 이동일) · 우천 취소 시 전 구단 투수 피로도 자동 회복
 */
export function applyOffDayPitcherRecoveryInPlace(
  career: CareerSave,
  offDaysCount: number
): void {
  if (offDaysCount <= 0) return;
  for (const p of Object.values(career.players)) {
    if (p.role !== '투수' && !isTwoWayAutoDual(p)) continue;
    const isResidualFarm =
      p.rosterTier === '2군' &&
      ((p.consecutivePitchDays ?? 0) > 0 || (p.recent3DayPitches ?? 0) > 0);
    if (p.rosterTier !== '1군' && !isResidualFarm) continue;
    p.consecutivePitchDays = 0;
    if (isResidualFarm && offDaysCount >= 3) {
      p.recent3DayPitches = 0;
    }
    p.fatigue = Math.max(0, p.fatigue - offDaysCount * 14);
  }
}

/**
 * 성적 기반 선발 경쟁 · 불펜 보직 변동 · 투수 보직 불만도 연동 (전 10구단 동일 적용)
 */
export function evaluatePitcherCompetitionAndRolesInPlace(
  career: CareerSave,
  date: string
): void {
  if (career.phase !== 'REGULAR_SEASON' || career.gamesPlayed < 18) return;

  const ntDutyIdsGlobal = new Set(
    career.activeNationalTeamDuty &&
      career.gamesPlayed >= career.activeNationalTeamDuty.startRound &&
      career.gamesPlayed < career.activeNationalTeamDuty.endRound
      ? career.activeNationalTeamDuty.playerIds
      : []
  );

  for (const tid of getActiveTeamIds(career)) {
    const team = career.teams[tid];
    if (!team) continue;
    const isUser = tid === career.playerTeamId;

    // 1) Bullpen role promotion/demotion based on ERA & Blown Saves
    const bullpen = team.bullpenOrder
      .map((id) => career.players[id])
      .filter(
        (p): p is Player =>
          Boolean(
            p &&
              p.teamId === tid &&
              p.rosterTier === '1군' &&
              !p.injury &&
              !isMilitaryServing(p.militaryStatus) &&
              !p.overseasTrainingLocation &&
              !ntDutyIdsGlobal.has(p.id)
          )
      );

    // Check long-idle relievers (>= 12 team games without pitching -> mild dissatisfaction)
    for (const bp of bullpen) {
      const idleRounds = career.gamesPlayed - bp.lastPitchedRound;
      if (idleRounds >= 12 && bp.ability >= 68 && !isInjuryPlayingTimeExcused(career, bp)) {
        bp.dissatisfaction = Math.min(100, (bp.dissatisfaction ?? 15) + 4);
        syncPlayerMoraleFromDissatisfaction(bp);
      } else if (idleRounds <= 4 && (bp.dissatisfaction ?? 15) > 15) {
        bp.dissatisfaction = Math.max(0, (bp.dissatisfaction ?? 15) - 2);
        syncPlayerMoraleFromDissatisfaction(bp);
      }
    }

    // For AI clubs, dynamically adjust closer / setup / high-leverage roles based on performance
    if (!isUser && bullpen.length >= 4) {
      const closer = bullpen.find((p) => p.pitchRole === '마무리');
      const setup = bullpen.find((p) => p.pitchRole === '셋업맨');
      if (closer && setup) {
        const clStats = closer.stats as PitcherStats;
        const clOuts = clStats.outs ?? 0;
        const clEra = clOuts >= 27 ? calcERA(clStats.ER, clOuts) : null;
        const clBs = clStats.BS ?? 0;
        const suStats = setup.stats as PitcherStats;
        const suOuts = suStats.outs ?? 0;
        const suEra = suOuts >= 24 ? calcERA(suStats.ER, suOuts) : null;

        if (
          ((clEra !== null && clEra >= 5.5) || clBs >= 4) &&
          suEra !== null &&
          suEra <= 3.1
        ) {
          // 단일 마무리 보직 보장: 기존 마무리와 다른 중복 마무리 후보를 정리 후 셋업맨 승격
          for (const bp of bullpen) {
            if (bp.id !== setup.id && bp.pitchRole === '마무리') {
              bp.pitchRole = '필승조';
            }
          }
          closer.pitchRole = '필승조';
          closer.dissatisfaction = Math.min(100, (closer.dissatisfaction ?? 20) + 12);
          syncPlayerMoraleFromDissatisfaction(closer);
          setup.pitchRole = '마무리';
          setup.dissatisfaction = Math.max(0, (setup.dissatisfaction ?? 20) - 8);
          syncPlayerMoraleFromDissatisfaction(setup);
          if (!career.newsFeed) career.newsFeed = [];
          career.newsFeed.unshift({
            id: `news-closer-swap-${tid}-${career.gamesPlayed}`,
            season: career.season,
            date,
            category: '타구단소식',
            headline: `[불펜 보직 변경] ${KBO_TEAMS[tid].shortName}, 마무리 ${closer.name} → ${setup.name} 교체`,
            body: `최근 부진한 ${closer.name} 대신 안정적인 피칭을 선보인 ${setup.name}이(가) 새 마무리 보직을 맡게 되었습니다.`,
            teamId: tid,
          });
        }
      }
    }

    // 2) Starter rotation competition: struggling starter (30+ IP, ERA >= 6.0) vs strong 1군/2군 natural SP challenger
    // 순수 불펜(RP/CL)은 롱릴리프라는 이유만으로 정규 선발 로테이션을 영구 탈취하지 않도록 자연 SP만 승격 대상 허용
    const rotPitchers = team.rotationOrder
      .map((id) => career.players[id])
      .filter(
        (p): p is Player =>
          Boolean(
            p &&
              p.teamId === tid &&
              p.rosterTier === '1군' &&
              !p.injury &&
              !isMilitaryServing(p.militaryStatus) &&
              !p.overseasTrainingLocation &&
              !ntDutyIdsGlobal.has(p.id)
          )
      );
    if (!isUser && rotPitchers.length >= 5) {
      const weakestSp = rotPitchers
        .filter((p) => {
          const ps = getPlayerSeasonPitcherStats(p);
          const era = ps && (ps.outs ?? 0) >= 90 ? calcERA(ps.ER, ps.outs) : null;
          return era !== null && era >= 6.0;
        })
        .sort((a, b) => {
          const psB = getPlayerSeasonPitcherStats(b);
          const psA = getPlayerSeasonPitcherStats(a);
          return (
            (psB ? calcERA(psB.ER, psB.outs) ?? 0 : 0) -
            (psA ? calcERA(psA.ER, psA.outs) ?? 0 : 0)
          );
        })[0];

      const ntDutyIds = ntDutyIdsGlobal;
      const activeFirstTeam = Object.values(career.players).filter(
        (p) => p.teamId === tid && p.rosterTier === '1군' && !ntDutyIds.has(p.id)
      );
      const foreignFirstCount = activeFirstTeam.filter((p) => p.category === '외국인').length;
      const foreignPitchFirstCount = activeFirstTeam.filter(
        (p) => p.category === '외국인' && p.role === '투수'
      ).length;
      const asiaFirstCount = activeFirstTeam.filter((p) => p.category === '아시아쿼터').length;
      const asiaQuotaCap = Math.max(
        1,
        ...(career.activeKboRules ?? []).map((r) => r.asiaQuotaLimit ?? 1)
      );
      const challenger = Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '투수' &&
            (p.rosterTier === '1군' || p.rosterTier === '2군') &&
            !team.rotationOrder.includes(p.id) &&
            !p.injury &&
            !isMilitaryServing(p.militaryStatus) &&
            !p.overseasTrainingLocation &&
            !ntDutyIds.has(p.id) &&
            !(
              p.rosterTier === '2군' &&
              p.category === '외국인' &&
              (foreignFirstCount >= 3 || foreignPitchFirstCount >= 2)
            ) &&
            !(p.rosterTier === '2군' && p.category === '아시아쿼터' && asiaFirstCount >= asiaQuotaCap) &&
            (p.position === 'SP' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP')) &&
            p.ability >= (weakestSp?.ability ?? 99) - 2
        )
        .sort((a, b) => b.ability + b.form * 2 - (a.ability + a.form * 2))[0];

      if (weakestSp && challenger) {
        const idx = team.rotationOrder.indexOf(weakestSp.id);
        if (idx >= 0) {
          const was2nd = challenger.rosterTier === '2군';
          challenger.rosterTier = '1군';
          challenger.gameDayActive = true;
          challenger.pitchRole = '선발';
          team.bullpenOrder = team.bullpenOrder.filter((id) => id !== challenger.id);
          team.rotationOrder[idx] = challenger.id;

          if (weakestSp.role === '투수') {
            weakestSp.pitchRole = '롱릴리프';
          }
          weakestSp.dissatisfaction = Math.min(100, (weakestSp.dissatisfaction ?? 20) + 14);
          syncPlayerMoraleFromDissatisfaction(weakestSp);
          if (was2nd && activeFirstTeam.length >= getKboFirstTeamLimits(career, date).maxRegistered) {
            // 1군 정원 초과 방지: 2군 선발 콜업 시 부진 선발(또는 최약체 불펜)을 2군으로 조정
            const demoteTarget =
              activeFirstTeam
                .filter(
                  (x) =>
                    x.id !== challenger.id &&
                    x.role === '투수' &&
                    x.category === '국내' &&
                    !team.rotationOrder.includes(x.id) &&
                    !ntDutyIds.has(x.id) &&
                    x.pitchRole !== '마무리' &&
                    x.pitchRole !== '셋업맨'
                )
                .sort((a, b) => a.ability - b.ability)[0] ??
              (weakestSp.role === '투수' && !ntDutyIds.has(weakestSp.id) ? weakestSp : undefined);
            if (demoteTarget) {
              demoteTarget.rosterTier = '2군';
              demoteTarget.gameDayActive = false;
              team.bullpenOrder = team.bullpenOrder.filter((id) => id !== demoteTarget.id);
              team.lineupOrder = team.lineupOrder.filter((id) => id !== demoteTarget.id);
              team.benchOrder = team.benchOrder.filter((id) => id !== demoteTarget.id);
              if (team.lineupPositions) delete team.lineupPositions[demoteTarget.id];
            }
            if (
              weakestSp.role === '투수' &&
              demoteTarget?.id !== weakestSp.id &&
              !team.bullpenOrder.includes(weakestSp.id)
            ) {
              team.bullpenOrder.push(weakestSp.id);
            }
          } else if (weakestSp.role === '투수' && !team.bullpenOrder.includes(weakestSp.id)) {
            team.bullpenOrder.push(weakestSp.id);
          }
        }
      }
    }
  }
}

/**
 * 사용자 구단 불펜 투수 보직 수동 변경 (마무리/셋업맨/필승조/중간계투/추격조/롱릴리프) + 보직 강등 시 불만도 소폭 반영
 */
export function setTeamBullpenPitcherRole(
  career: CareerSave,
  playerId: string,
  newRole: BullpenRoleType
): CareerSave {
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId || p.role !== '투수') {
    throw new Error('보직을 변경할 투수를 찾을 수 없습니다.');
  }

  const prevRole = normalizeBullpenRole(p.pitchRole);
  const rankMap: Record<BullpenRoleType, number> = {
    마무리: 6,
    셋업맨: 5,
    필승조: 4,
    중간계투: 3,
    롱릴리프: 2,
    추격조: 1,
  };

  // If assigning 마무리, demote previous 마무리 to 셋업맨 cleanly
  if (newRole === '마무리') {
    for (const id of next.teams[next.playerTeamId].bullpenOrder) {
      const other = next.players[id];
      if (other && other.id !== p.id && other.pitchRole === '마무리') {
        other.pitchRole = '셋업맨';
        other.dissatisfaction = Math.min(100, (other.dissatisfaction ?? 20) + 10);
        syncPlayerMoraleFromDissatisfaction(other);
      }
    }
  }

  p.pitchRole = newRole;
  p.pitchRoleLockedByUser = true;

  const delta = rankMap[newRole] - rankMap[prevRole];
  if (delta <= -2) {
    p.dissatisfaction = Math.min(100, (p.dissatisfaction ?? 20) + 10);
    syncPlayerMoraleFromDissatisfaction(p);
  } else if (delta >= 2) {
    p.dissatisfaction = Math.max(0, (p.dissatisfaction ?? 20) - 6);
    syncPlayerMoraleFromDissatisfaction(p);
  }

  next.updatedAt = new Date().toISOString();
  return next;
}
