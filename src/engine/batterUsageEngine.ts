import { isBattingFocus } from './trainingFocus';
import { getKboFirstTeamLimits } from './expansionRules';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  BatterStats,
  BoxscoreBatterLine,
  CareerSave,
  LineupRestPolicy,
  Player,
  Position,
  TeamId,
} from '../types/kbo';
import { canPlayerAppearInFirstTeam } from './developmentalEngine';
import { buildBattingProfile, buildPitchRepertoire } from './deepFranchise';
import {
  computeEffectiveFieldingAtPosition,
  getPositionProficiency,
} from './positionEngine';
import {
  getEffectiveHitterPrimaryPosition,
  reconcileGameStarterPositionsInPlace,
} from './lineupValidationEngine';
import { isMilitaryServing } from './militaryEngine';
import { optimizeOrderForFixedNineStarters } from './lineupOptimizer';
import { SeededRng } from './rng';
import { calcAVG, calcOPS, getPlayerSeasonBatterStats, isTwoWayAutoDual } from './stats';

export type BatterSubRole = '대타' | '대주자' | '대수비' | '부상교체';

export interface GameStarterSlot {
  player: Player;
  position: Position;
  battingOrder: number; // 1..9
  restedRegularId?: string;
  rotationReason?: string;
}

export interface GameBatterPlan {
  starters: GameStarterSlot[];
  bench: Player[];
  rotationNotes: string[];
  /** 사용자가 직접 지휘할 때만 대타·대주자·대수비로 쓸 수 있는 투수 등록 투타겸업 선수 (자동 교체에는 쓰지 않음) */
  manualBench?: Player[];
}

export interface ManagerBatterProfile {
  pinchHitAggression: number; // 0.7..1.35
  pinchRunAggression: number; // 0.7..1.45
  defensiveSubAggression: number; // 0.7..1.35
  blowoutYouthAggression: number; // 0.8..1.4
  starterRestThreshold: number; // fatigue threshold ~44..56
}

/**
 * 계획 휴식 확률: 연속 선발 경기 수가 나이·포지션별 주기를 넘으면 점점 높아짐
 * (피로가 한계에 닿기 전에 미리 쉬게 하는 실제 감독의 체력 안배)
 */
export function getPlannedRestProbability(
  player: Player,
  position: Position,
  policy: LineupRestPolicy = '균형'
): number {
  const streak = player.overuse?.consecutiveStarts ?? 0;
  let cycle = position === 'C' ? 5 : position === 'SS' || position === 'CF' || position === '2B' ? 20 : 25;
  if (position !== 'C') {
    if (player.age >= 36) cycle = 7;
    else if (player.age >= 33) cycle = 12;
  } else if (player.age >= 34) {
    cycle = 4;
  }
  if (position === 'DH') cycle *= 1.6;
  // 팀의 핵심 타자는 조금 더 길게 기용
  if (player.ability >= 83) cycle *= 1.4;
  if (policy === '주전 우선') cycle *= 1.9;
  else if (policy === '휴식 우선') cycle *= 0.6;
  if (player.fatigue >= 60) cycle *= 0.6;
  else if (player.fatigue >= 45) cycle *= 0.8;
  if (streak < cycle) return 0;
  return Math.min(0.75, 0.3 + (streak - cycle) * 0.08);
}

const INFIELD_POSITIONS: Position[] = ['1B', '2B', '3B', 'SS'];
const OUTFIELD_POSITIONS: Position[] = ['LF', 'CF', 'RF'];
const FAST_POSITIONS = new Set<Position>(['CF', 'SS', '2B', 'LF', 'RF']);
const DEFENSIVE_KEY_POSITIONS = new Set<Position>(['C', 'SS', 'CF', '2B', '3B']);

/**
 * 타자가 소화 가능한 수비 포지션 목록 (주 포지션 + 자연스러운 겸업/유틸리티 포지션)
 */
export function getBatterEligiblePositions(p: Player): Position[] {
  const set = new Set<Position>();
  const primaryPos = getEffectiveHitterPrimaryPosition(p);
  set.add(primaryPos);
  if (p.secondaryPositions) {
    for (const sp of p.secondaryPositions) set.add(sp);
  }

  switch (primaryPos) {
    case 'SS':
      set.add('2B');
      set.add('3B');
      set.add('DH');
      break;
    case '2B':
      set.add('SS');
      set.add('3B');
      set.add('LF');
      set.add('DH');
      break;
    case '3B':
      set.add('1B');
      set.add('2B');
      set.add('LF');
      set.add('DH');
      break;
    case '1B':
      set.add('DH');
      set.add('3B');
      set.add('LF');
      break;
    case 'CF':
      set.add('LF');
      set.add('RF');
      set.add('DH');
      break;
    case 'LF':
      set.add('RF');
      set.add('CF');
      set.add('1B');
      set.add('DH');
      break;
    case 'RF':
      set.add('LF');
      set.add('CF');
      set.add('1B');
      set.add('DH');
      break;
    case 'C':
      set.add('DH');
      set.add('1B');
      break;
    case 'DH':
      set.add('1B');
      set.add('LF');
      set.add('RF');
      break;
    default:
      set.add('DH');
      break;
  }

  return Array.from(set);
}

/**
 * 유틸리티 야수 판별 (멀티 내야/외야 겸업 능력)
 */
export function isUtilityPlayer(p: Player): boolean {
  if (p.role !== '타자') return false;
  if ((p.secondaryPositions?.length ?? 0) >= 2) return true;
  return p.position === '2B' || p.position === 'SS' || p.position === '3B' || p.position === 'CF' || p.position === 'LF' || p.position === 'RF';
}

/**
 * 수비 포지션 호환성 점수 (포지션별 수비 숙련도 0~100 기반)
 */
export function getPositionFitScore(p: Player, targetPos: Position): number {
  if (getEffectiveHitterPrimaryPosition(p) === targetPos) return 10;
  if (targetPos === 'DH') return 8;
  const prof = getPositionProficiency(p, targetPos);
  if (targetPos === 'C') {
    if (prof >= 60) return 7;
    if (prof >= 45) return 2;
    return -25;
  }
  if (prof >= 80) return 9;
  if (prof >= 70) return 8;
  if (prof >= 60) return 7;
  if (prof >= 48) return 5;
  if (prof >= 35) return 2;
  return -6;
}

/**
 * 주루 스피드 점수 (대주자 선발 기준)
 */
export function getRunnerSpeedScore(p: Player): number {
  let score = 50;
  if (FAST_POSITIONS.has(p.position)) score += 18;
  if (p.position === 'CF' || p.position === 'SS' || p.position === '2B') score += 8;
  if (p.position === 'C' || p.position === '1B' || p.position === 'DH') score -= 20;
  if (p.age <= 24) score += 12;
  else if (p.age <= 28) score += 6;
  else if (p.age >= 36) score -= 22;
  else if (p.age >= 33) score -= 12;
  if (p.trainingFocus === '주루') score += 14;
  const st = getPlayerSeasonBatterStats(p);
  if ((st?.SB ?? 0) >= 8) score += 10;
  else if ((st?.SB ?? 0) >= 3) score += 5;
  score -= Math.round(p.fatigue * 0.2);
  return Math.max(10, Math.min(100, score));
}

/**
 * 수비력 점수 (대수비 투입 기준 · 포지션별 수비 숙련도 및 페널티 반영)
 */
export function getDefenseValueScore(p: Player, targetPos: Position): number {
  const eff = computeEffectiveFieldingAtPosition(p, targetPos);
  let score = eff.effectiveFielding * 0.72 + eff.proficiency * 0.35;
  if (p.trainingFocus === '수비') score += 8;
  if (p.age <= 29) score += 4;
  else if (p.age >= 35) score -= 6;
  score -= Math.round(p.fatigue * 0.16);
  return Math.round(score);
}

/**
 * 상대 투수 좌/우 유형 + 타자 플래툰 스플릿 + 상대 전적(컨디션/매치업) 종합 점수
 */
export function getPlatoonAndMatchupScore(
  batter: Player,
  oppPitcher: Player,
  perfDelta: number
): number {
  const rep = oppPitcher.pitchRepertoire ?? buildPitchRepertoire(oppPitcher);
  const bp = batter.battingProfile ?? buildBattingProfile(batter);
  const isLeftyPit = rep.throws === '좌투';
  const isSideOrUnder = rep.throws === '우언' || rep.throws === '우사';

  let platoonEdge = isLeftyPit ? bp.vsLeftEdge : bp.vsRightEdge;
  if (isLeftyPit) {
    if (bp.bats === '우타') platoonEdge += 2.2;
    else if (bp.bats === '양타') platoonEdge += 1.6;
    else platoonEdge -= 1.8;
  } else {
    if (bp.bats === '좌타') platoonEdge += isSideOrUnder ? 3.2 : 2.0;
    else if (bp.bats === '양타') platoonEdge += 1.4;
    else platoonEdge -= isSideOrUnder ? 1.5 : 0.6;
  }

  return platoonEdge + perfDelta * 0.55;
}

/**
 * 구단 감독 성향별 야수 로테이션·대타·대주자·대수비 운영 프로필
 */
export function getManagerBatterRotationProfile(
  career: CareerSave,
  teamId: TeamId
): ManagerBatterProfile {
  const staff = career.coaches[teamId] ?? [];
  const manager = staff.find((c) => c.role === '감독');
  const style = manager?.tacticalStyle ?? '밸런스';
  const lineupMgmt = manager?.subRatings?.lineupMgmt ?? manager?.ability ?? 75;
  const mgmtScale = 0.92 + Math.max(-10, Math.min(12, lineupMgmt - 75)) * 0.012;

  if (style === '스몰볼·기동력') {
    return {
      pinchHitAggression: 1.05 * mgmtScale,
      pinchRunAggression: 1.42 * mgmtScale,
      defensiveSubAggression: 1.28 * mgmtScale,
      blowoutYouthAggression: 1.05,
      starterRestThreshold: 47,
    };
  }
  if (style === '육성·데이터') {
    return {
      pinchHitAggression: 1.28 * mgmtScale,
      pinchRunAggression: 1.08 * mgmtScale,
      defensiveSubAggression: 1.12 * mgmtScale,
      blowoutYouthAggression: 1.38,
      starterRestThreshold: 44,
    };
  }
  if (style === '빅볼·공격야구') {
    return {
      pinchHitAggression: 1.12 * mgmtScale,
      pinchRunAggression: 0.85 * mgmtScale,
      defensiveSubAggression: 0.88 * mgmtScale,
      blowoutYouthAggression: 0.96,
      starterRestThreshold: 53,
    };
  }
  if (style === '투수전·불펜운용') {
    return {
      pinchHitAggression: 0.98 * mgmtScale,
      pinchRunAggression: 1.14 * mgmtScale,
      defensiveSubAggression: 1.34 * mgmtScale,
      blowoutYouthAggression: 1.04,
      starterRestThreshold: 48,
    };
  }
  return {
    pinchHitAggression: 1.08 * mgmtScale,
    pinchRunAggression: 1.1 * mgmtScale,
    defensiveSubAggression: 1.12 * mgmtScale,
    blowoutYouthAggression: 1.12,
    starterRestThreshold: 48,
  };
}

/** 오늘 선발 투수·선발 타자가 아닌 투수 등록 투타겸업(ON) 선수 — 직접 지휘 경기의 수동 교체 자원 */
export function getManualTwoWayBench(
  career: CareerSave,
  teamId: TeamId,
  plan: GameBatterPlan,
  ownStarterId: string,
  isPostseason: boolean,
  isOnNationalDuty: (p: Player) => boolean
): Player[] {
  const inPlan = new Set([ownStarterId, ...plan.starters.map((s) => s.player.id), ...plan.bench.map((p) => p.id)]);
  return Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.role === '투수' &&
      p.rosterTier === '1군' &&
      !inPlan.has(p.id) &&
      isBatterEligibleForGame(career, p, isPostseason, isOnNationalDuty)
  );
}

function isBatterEligibleForGame(
  career: CareerSave,
  p: Player,
  isPostseason: boolean,
  isOnNationalDuty: (p: Player) => boolean
): boolean {
  if (p.role !== '타자' && !isTwoWayAutoDual(p)) return false;
  if (!canPlayerAppearInFirstTeam(p)) return false;
  if (p.injury) return false;
  if (p.overseasTrainingLocation) return false;
  if (isOnNationalDuty(p)) return false;
  if (isPostseason && p.postseasonIneligibleSeason === career.season) return false;
  return true;
}

/**
 * 오타니식 자동 동시 투타겸업(AUTO_DUAL) 라인업 적용 (선발 등판일 SP+DH 오타니 룰 · 비등판일: AI 구단 DH 자동 출전, 사용자 구단은 편성한 라인업 그대로)
 */
export function applyOhtaniTwoWayLineupRuleInPlace(
  career: CareerSave,
  teamId: TeamId,
  starters: GameStarterSlot[],
  benchPool: Player[],
  ownStarter: Player | undefined,
  rotationNotes: string[],
  options: {
    isPostseason: boolean;
    isOnNationalDuty: (p: Player) => boolean;
  }
): void {
  if (starters.length === 0) return;
  const { isPostseason, isOnNationalDuty } = options;
  const isUserTeam = teamId === career.playerTeamId;

  const autoDualCandidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === teamId &&
        p.rosterTier === '1군' &&
        isTwoWayAutoDual(p) &&
        isBatterEligibleForGame(career, p, isPostseason, isOnNationalDuty)
    )
    .sort((a, b) => {
      const aStarts = ownStarter?.id === a.id ? 1 : 0;
      const bStarts = ownStarter?.id === b.id ? 1 : 0;
      return bStarts - aStarts || b.ability - a.ability;
    });

  for (const twp of autoDualCandidates) {
    const isPitchingToday = ownStarter?.id === twp.id;
    const existingIdx = starters.findIndex((s) => s.player.id === twp.id);

    if (isPitchingToday) {
      // [오타니 룰] 당일 선발 투수는 반드시 지명타자(DH)로 타선에 동시 출전 (강판 후에도 DH 잔류)
      if (existingIdx >= 0) {
        const prevPos = starters[existingIdx].position;
        if (prevPos !== 'DH') {
          // 기존 DH를 무작정 prevPos(포수/유격수 등)로 맞바꾸지 않고 DH 중복을 남겨 reconcileGameStarterPositionsInPlace가 최적 수비 재배치하도록 위임
          starters[existingIdx] = {
            ...starters[existingIdx],
            position: 'DH',
            rotationReason: '투타 겸업 (선발 투수 겸 지명타자)',
          };
        } else {
          starters[existingIdx] = {
            ...starters[existingIdx],
            rotationReason: '투타 겸업 (선발 투수 겸 지명타자)',
          };
        }
        rotationNotes.push(
          `투타 겸업 출전: ${KBO_TEAMS[teamId].shortName} ${twp.name}, 선발 투수(SP) 겸 ${existingIdx + 1}번 지명타자(DH) 동시 출전`
        );
      } else {
        // 기존 DH 자리를 대체해 SP 겸 DH로 자동 투입 (대체된 DH는 벤치 대타 자원으로 유지)
        let replaceIdx = starters.findIndex((s) => s.position === 'DH');
        if (replaceIdx < 0) {
          replaceIdx = starters.reduce(
            (best, s, idx) =>
              s.position !== 'C' && (best < 0 || s.player.ability < starters[best].player.ability) ? idx : best,
            -1
          );
        }
        if (replaceIdx >= 0) {
          const displaced = starters[replaceIdx].player;
          starters[replaceIdx] = {
            player: twp,
            position: 'DH',
            battingOrder: replaceIdx + 1,
            restedRegularId: displaced.id,
            rotationReason: '투타 겸업 (선발 투수 겸 지명타자)',
          };
          if (!benchPool.some((b) => b.id === displaced.id)) {
            benchPool.unshift(displaced);
          }
          const twpBenchIdx = benchPool.findIndex((b) => b.id === twp.id);
          if (twpBenchIdx >= 0) benchPool.splice(twpBenchIdx, 1);
          rotationNotes.push(
            `투타 겸업 출전: ${KBO_TEAMS[teamId].shortName} ${twp.name}, 선발 투수(SP) 겸 ${replaceIdx + 1}번 지명타자(DH) 동시 출전 (${displaced.name} 벤치 대기)`
          );
        }
      }
      continue;
    }

    // [비등판일] 선발 등판 직후 고피로 시 어깨 보호(DH 전환 또는 하루 휴식), 평상시 DH/외야 자동 출전
    const heavyPostStartFatigue = twp.fatigue >= 66;
    if (existingIdx >= 0) {
      if (twp.fatigue >= 40 && starters[existingIdx].position !== 'DH') {
        const curDhIdx = starters.findIndex((s, i) => i !== existingIdx && s.position === 'DH');
        // 당일 선발 투수(오타니 룰 적용 중)가 이미 DH를 차지하고 있으면 밀어내지 않음
        if (ownStarter && curDhIdx >= 0 && starters[curDhIdx].player.id === ownStarter.id) {
          continue;
        }
        // 기존 DH를 임의 포지션으로 강제 이동하지 않고 reconcileGameStarterPositionsInPlace가 수비 숙련도 기반으로 재배치
        starters[existingIdx] = {
          ...starters[existingIdx],
          position: 'DH',
          rotationReason: '투타 겸업 어깨 보호 (DH 출전)',
        };
      }
      continue;
    }

    // 사용자 구단: 비등판일에는 사용자가 벤치에 둔 투타겸업 선수를 DH로 밀어 넣지 않음 (타선에 넣으려면 라인업에서 직접 배치)
    if (isUserTeam) continue;
    // AI 구단: 라인업에 미포함된 1군 AUTO_DUAL 선수는 1군 타격 경쟁력 충족 시 비등판일 DH로 자동 투입
    if (heavyPostStartFatigue) continue;
    const dhIdx = starters.findIndex((s) => s.position === 'DH');
    if (dhIdx < 0) continue;
    const displaced = starters[dhIdx].player;
    // 당일 선발 투수(오타니 룰 적용 중)가 이미 DH를 차지하고 있으면 밀어내지 않음
    if (ownStarter && displaced.id === ownStarter.id) continue;
    if (twp.ability < displaced.ability - 6) continue;

    starters[dhIdx] = {
      player: twp,
      position: 'DH',
      battingOrder: dhIdx + 1,
      restedRegularId: displaced.id,
      rotationReason: '투타 겸업 지명타자(DH) 자동 출전',
    };
    if (!benchPool.some((b) => b.id === displaced.id)) {
      benchPool.unshift(displaced);
    }
    const twpBenchIdx = benchPool.findIndex((b) => b.id === twp.id);
    if (twpBenchIdx >= 0) benchPool.splice(twpBenchIdx, 1);
  }
}

/**
 * 경기 전 현실적인 선발 라인업 + 1군 벤치 구성 (사용자·AI 10개 구단 공통 적용)
 * - 주전 체력/피로도/연속출전/최근 부진에 따라 백업 포수 및 유틸리티 후보를 자연스럽게 선발 로테이션
 * - 상대 선발 좌/우 유형(플래툰) + 타자 상대 전적 반영
 * - 장기 미출전 1군 후보선수에게 적절한 선발/벤치 기회 부여
 */
export function buildRealisticGameLineupAndBench(
  career: CareerSave,
  teamId: TeamId,
  oppTeamId: TeamId,
  oppStarter: Player,
  round: number,
  options: {
    isPostseason: boolean;
    isDoubleheaderGame2?: boolean;
    ownStarter?: Player;
    isOnNationalDuty: (p: Player) => boolean;
    getPerfDelta: (p: Player) => number;
    rng: SeededRng;
  }
): GameBatterPlan {
  const { isPostseason, isDoubleheaderGame2 = false, ownStarter, isOnNationalDuty, getPerfDelta, rng } = options;
  const tState = career.teams[teamId];
  const profile = getManagerBatterRotationProfile(career, teamId);

  // For AI clubs (including loaded legacy saves that started with only 2 bench batters),
  // maintain a realistic KBO 30-man 1군 entry with 5+ bench batters without draining 2군 below 10
  if (!isPostseason && teamId !== career.playerTeamId) {
    const allFirst = Object.values(career.players).filter(
      (p) => p.teamId === teamId && p.rosterTier === '1군'
    );
    const allSecondCount = Object.values(career.players).filter(
      (p) => p.teamId === teamId && p.rosterTier === '2군'
    ).length;
    const healthyFirstBatters = allFirst.filter((p) =>
      isBatterEligibleForGame(career, p, false, isOnNationalDuty)
    );
    const spareMinors = Math.max(0, allSecondCount - 10);
    const firstLimits = getKboFirstTeamLimits(career);
    if (allFirst.length < firstLimits.maxRegistered && healthyFirstBatters.length < 14 && spareMinors > 0) {
      let activeCount = allFirst.filter((p) => p.gameDayActive).length;
      const needCount = Math.min(firstLimits.maxRegistered - allFirst.length, 14 - healthyFirstBatters.length, spareMinors);
      const hasBackupC = healthyFirstBatters.filter((p) => p.position === 'C').length >= 2;
      const minorBatters = Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === teamId &&
            p.rosterTier === '2군' &&
            p.category === '국내' &&
            isBatterEligibleForGame(career, p, false, isOnNationalDuty)
        )
        .sort((a, b) => {
          const cBoostA = !hasBackupC && a.position === 'C' ? 20 : 0;
          const cBoostB = !hasBackupC && b.position === 'C' ? 20 : 0;
          return b.ability + cBoostB - (a.ability + cBoostA);
        });
      for (const mb of minorBatters.slice(0, needCount)) {
        mb.rosterTier = '1군';
        mb.gameDayActive = activeCount < firstLimits.maxGameDayActive;
        if (mb.gameDayActive) activeCount += 1;
        if (!tState.benchOrder.includes(mb.id) && !tState.lineupOrder.includes(mb.id)) {
          tState.benchOrder.push(mb.id);
        }
      }
    }
  }

  // AI 구단: 주전 포수가 지쳤는데 1군에 백업 포수가 없으면 비주전 야수 1명과 2군 포수를 맞바꿔 혹사 방지
  if (!isPostseason && teamId !== career.playerTeamId) {
    const clubHitters = Object.values(career.players).filter(
      (p) => p.teamId === teamId && p.role === '타자' && isBatterEligibleForGame(career, p, false, isOnNationalDuty)
    );
    const firstCatchers = clubHitters.filter((p) => p.rosterTier === '1군' && p.position === 'C');
    if (firstCatchers.length === 1 && firstCatchers[0].fatigue >= 45) {
      const call = clubHitters
        .filter((p) => p.rosterTier === '2군' && p.position === 'C' && p.category === '국내')
        .sort((a, b) => b.ability - a.ability)[0];
      const spareHitters = clubHitters
        .filter(
          (p) =>
            p.rosterTier === '1군' && p.position !== 'C' && p.category === '국내' && !tState.lineupOrder.includes(p.id) &&
            // 선발 로테이션을 도는 투타겸업 선수는 비주전 야수로 보지 않음
            !tState.rotationOrder.includes(p.id)
        )
        .sort((a, b) => a.ability - b.ability);
      if (call && spareHitters.length >= 3) {
        const down = spareHitters[0];
        call.rosterTier = '1군';
        call.gameDayActive = down.gameDayActive;
        down.rosterTier = '2군';
        down.gameDayActive = false;
        tState.benchOrder = [...tState.benchOrder.filter((id) => id !== down.id && id !== call.id), call.id];
      }
    }
  }

  const firstTeamHitters = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.rosterTier === '1군' &&
      isBatterEligibleForGame(career, p, isPostseason, isOnNationalDuty)
  );
  const activeFirstHitters = firstTeamHitters.filter((p) => p.gameDayActive);
  const pool = activeFirstHitters.length >= 9 ? activeFirstHitters : firstTeamHitters;

  // 1) Base 9-man lineup from team's configured lineupOrder
  const baseStarters: GameStarterSlot[] = [];
  const usedIds = new Set<string>();

  for (const pid of tState.lineupOrder) {
    const p = career.players[pid];
    if (
      p &&
      p.teamId === teamId &&
      p.rosterTier === '1군' &&
      isBatterEligibleForGame(career, p, isPostseason, isOnNationalDuty) &&
      !usedIds.has(p.id)
    ) {
      baseStarters.push({
        player: p,
        position: (tState.lineupPositions[p.id] ?? getEffectiveHitterPrimaryPosition(p)) as Position,
        battingOrder: baseStarters.length + 1,
      });
      usedIds.add(p.id);
    }
  }

  for (const p of pool) {
    if (baseStarters.length >= 9) break;
    if (!usedIds.has(p.id)) {
      baseStarters.push({
        player: p,
        position: (tState.lineupPositions[p.id] ?? getEffectiveHitterPrimaryPosition(p)) as Position,
        battingOrder: baseStarters.length + 1,
      });
      usedIds.add(p.id);
    }
  }

  // Fallback to healthy 2군 official hitters if 1군 depleted by injuries/NT callups
  if (baseStarters.length < 9) {
    const minors = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === teamId &&
          isBatterEligibleForGame(career, p, isPostseason, isOnNationalDuty) &&
          !usedIds.has(p.id)
      )
      .sort((a, b) => b.ability - a.ability);
    for (const p of minors) {
      if (baseStarters.length >= 9) break;
      baseStarters.push({
        player: p,
        position: getEffectiveHitterPrimaryPosition(p),
        battingOrder: baseStarters.length + 1,
      });
      usedIds.add(p.id);
    }
  }

  // Build available 1군 bench pool (everyone healthy on 1군 not in baseStarters)
  let benchPool = firstTeamHitters
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => {
      const idleDiff = (b.benchIdleGames ?? 0) - (a.benchIdleGames ?? 0);
      if (Math.abs(idleDiff) >= 3) return idleDiff;
      return b.ability + b.form * 1.5 - (a.ability + a.form * 1.5);
    });

  const rotationNotes: string[] = [];
  const starters = baseStarters.slice(0, 9);
  reconcileGameStarterPositionsInPlace(starters);

  // 2) Natural Pre-Game Starting Rotation (Rest / Backup Catcher / Selective Platoon)
  // 주전 야수 128~140경기 정상 출전 보장 (포수 ~110~125경기) — 유망주·저기량 후보의 과도한 주전 대체 방지
  const isUserTeam = teamId === career.playerTeamId;
  const restPolicy: LineupRestPolicy = isUserTeam ? career.lineupRestPolicy ?? '균형' : '균형';
  const maxPreGameSwaps = isPostseason ? 1 : isDoubleheaderGame2 ? 3 : 2;
  let swapsDone = 0;

  // Priority 0: 선발투수 전담포수 (지정 포수가 1군 벤치에 있고 지치지 않았으면 선발 포수로 출전)
  let personalCatcherApplied = false;
  const personalCatcherId = ownStarter?.personalCatcherId;
  if (personalCatcherId && starters.length === 9) {
    const cSlot = starters.findIndex((s) => s.position === 'C');
    if (cSlot >= 0) {
      const curC = starters[cSlot].player;
      if (curC.id === personalCatcherId) {
        personalCatcherApplied = true;
      } else {
        const pc = benchPool.find(
          (b) =>
            b.id === personalCatcherId &&
            (b.position === 'C' || b.secondaryPositions?.includes('C')) &&
            (b.fatigue ?? 0) < 85
        );
        if (pc) {
          starters[cSlot] = {
            player: pc,
            position: 'C',
            battingOrder: cSlot + 1,
            restedRegularId: curC.id,
            rotationReason: `${ownStarter!.name} 전담포수`,
          };
          benchPool = [curC, ...benchPool.filter((b) => b.id !== pc.id)];
          rotationNotes.push(`${KBO_TEAMS[teamId].shortName} 전담포수 출전: ${ownStarter!.name} 선발 → 포수 ${pc.name} (${curC.name} 벤치)`);
          personalCatcherApplied = true;
        }
      }
    }
  }

  if (benchPool.length > 0 && starters.length === 9) {
    // Priority A: Backup Catcher Rotation (catchers take heavy physical load)
    const catcherSlotIdx = starters.findIndex((s) => s.position === 'C');
    if (catcherSlotIdx >= 0 && swapsDone < maxPreGameSwaps && !personalCatcherApplied) {
      const startC = starters[catcherSlotIdx].player;
      const backupC = benchPool.find((b) => b.position === 'C' || b.secondaryPositions?.includes('C'));
      if (backupC) {
        const cConsec = startC.overuse?.consecutiveStarts ?? 0;
        const cFatigue = startC.fatigue;
        const cIdleBackup = backupC.benchIdleGames ?? 0;
        const cAbilityDrop = startC.ability - backupC.ability;
        let rotateProb = 0;
        if (isPostseason) {
          rotateProb = cFatigue >= 76 ? 0.35 : 0;
        } else if (isUserTeam) {
          // 사용자 구단 주전 포수는 실제 체력 한계·더블헤더 2차전 위주로만 휴식 로테이션
          if (isDoubleheaderGame2) rotateProb += 0.55;
          if (cFatigue >= 62) rotateProb += 0.42;
          else if (cFatigue >= 48 && cConsec >= 5) rotateProb += 0.22;
          if (cConsec >= 7) rotateProb += 0.24;
        } else {
          if (isDoubleheaderGame2) rotateProb += 0.55;
          if (cFatigue >= 60) rotateProb += 0.42;
          else if (cFatigue >= 46) rotateProb += 0.18;
          if (cConsec >= 6) rotateProb += 0.28;
          else if (cConsec >= 4) rotateProb += 0.10;
          if (startC.form <= -4 && cAbilityDrop <= 8) rotateProb += 0.12;
          if (cIdleBackup >= 8 && cAbilityDrop <= 10) rotateProb += 0.12;
          rotateProb += 0.03;
        }

        if (!isPostseason) {
          rotateProb = Math.max(rotateProb, getPlannedRestProbability(startC, 'C', restPolicy));
          // 체력이 한계에 가까우면 사실상 휴식 확정
          if (cFatigue >= 80) rotateProb = 0.75;
        }

        if (rotateProb > 0 && rng.next() < Math.min(0.75, rotateProb)) {
          const reason =
            isDoubleheaderGame2
              ? '더블헤더 2차전 체력 안배'
              : cFatigue >= 48 || cConsec >= 5
              ? '주전 포수 피로 관리'
              : '백업 포수 로테이션';
          starters[catcherSlotIdx] = {
            player: backupC,
            position: 'C',
            battingOrder: catcherSlotIdx + 1,
            restedRegularId: startC.id,
            rotationReason: reason,
          };
          benchPool = [startC, ...benchPool.filter((b) => b.id !== backupC.id)];
          rotationNotes.push(`${KBO_TEAMS[teamId].shortName} 선발 포수 로테이션: ${startC.name} 휴식 → ${backupC.name} 선발 (${reason})`);
          swapsDone++;
        }
      } else if (!isPostseason && isUserTeam && startC.fatigue >= 60) {
        rotationNotes.push(
          `${KBO_TEAMS[teamId].shortName} 포수 ${startC.name} 피로 ${Math.round(startC.fatigue)}% — 1군에 백업 포수가 없어 휴식 불가`
        );
      }
    }

    // Priority B: Fatigue / Platoon Starting Rotation (주전 우선 보장 · 저기량 유망주 강제 교체 억제)
    const candidateSlotIndices = starters
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => s.position !== 'C')
      .sort((a, b) => {
        // 피로도가 높거나 고령인 하위 주전부터 점검 (핵심 주전은 최대한 선발 유지)
        const planA = getPlannedRestProbability(a.s.player, a.s.position, restPolicy);
        const planB = getPlannedRestProbability(b.s.player, b.s.position, restPolicy);
        if (!isPostseason && planA !== planB) return planB - planA;
        const scoreA = a.s.player.fatigue + (a.s.player.age >= 36 ? 8 : 0) - a.s.player.form * 3 - (a.s.player.ability >= 80 ? 20 : a.s.player.ability >= 75 ? 10 : 0);
        const scoreB = b.s.player.fatigue + (b.s.player.age >= 36 ? 8 : 0) - b.s.player.form * 3 - (b.s.player.ability >= 80 ? 20 : b.s.player.ability >= 75 ? 10 : 0);
        return scoreB - scoreA;
      });

    for (const { s, idx } of candidateSlotIndices) {
      if (swapsDone >= maxPreGameSwaps) break;
      const reg = s.player;
      const pos = s.position;
      const regPlatoon = getPlatoonAndMatchupScore(reg, oppStarter, getPerfDelta(reg));

      // Pick best position-compatible bench candidate
      let bestBench: Player | null = null;
      let bestScore = -999;
      let bestReason = '';

      for (const b of benchPool) {
        if (b.id === s.restedRegularId) continue;
        // 투수 등록 투타겸업 선수는 오타니 룰 전담 처리 (고피로 휴식일 우회 투입 차단)
        if (b.role === '투수' && isTwoWayAutoDual(b)) continue;
        // 주포지션 포수는 휴식 중 1루 등 타 야수 포지션 대체 투입 차단 (포수 또는 DH만 허용)
        if (b.position === 'C' && pos !== 'DH') continue;
        const posFit = getPositionFitScore(b, pos);
        if (posFit < 3) continue;

        const bPlatoon = getPlatoonAndMatchupScore(b, oppStarter, getPerfDelta(b));
        const platoonGain = bPlatoon - regPlatoon;
        const abilityGap = b.ability - reg.ability; // usually negative (-2..-15)
        const idleBonus = Math.min(4, Math.max(0, (b.benchIdleGames ?? 0) - 7) * 0.7);
        const formGain = (b.form - reg.form) * 1.1;
        const fatigueRelief = Math.max(0, reg.fatigue - b.fatigue) * 0.22;
        const isProspectBench = b.age <= 24 && b.potential >= 78 && b.ability >= 68;
        const prospectRotationBonus =
          !isPostseason && isProspectBench && reg.fatigue >= profile.starterRestThreshold + 8
            ? 0.8
            : 0;

        const score =
          abilityGap * 1.35 +
          platoonGain * 1.05 +
          posFit * 0.55 +
          idleBonus +
          formGain +
          fatigueRelief +
          prospectRotationBonus;
        if (score > bestScore) {
          bestScore = score;
          bestBench = b;
          if (reg.fatigue >= profile.starterRestThreshold + 8 || isDoubleheaderGame2) {
            bestReason = isProspectBench ? '주전 휴식 · 유망주 선발 기회' : '체력 안배 로테이션';
          } else if (!isPostseason && getPlannedRestProbability(reg, pos, restPolicy) > 0) {
            bestReason = `체력 안배 (${reg.overuse?.consecutiveStarts ?? 0}경기 연속 선발)`;
          } else if (platoonGain >= 3.8) {
            bestReason = `상대 ${oppStarter.pitchRepertoire?.throws ?? '투수'} 플래툰 기용`;
          } else if ((b.benchIdleGames ?? 0) >= 10) {
            bestReason = '후보 실전 감각 유지';
          } else {
            bestReason = '최근 컨디션·성적 반영';
          }
        }
      }

      if (!bestBench) continue;

      const regFatigue = reg.fatigue;
      const bPlatoonGain =
        getPlatoonAndMatchupScore(bestBench, oppStarter, getPerfDelta(bestBench)) - regPlatoon;
      const abilityDrop = reg.ability - bestBench.ability;
      const isSuperstar = reg.ability >= 83;
      const isCoreRegular = reg.ability >= 77;
      const benchIdle = bestBench.benchIdleGames ?? 0;

      // 저기량 백업·미완성 유망주(주전 대비 OVR 10+ 하락)는 주전이 극심한 피로(68+)가 아니면 선발 교체 차단
      const plannedRest = isPostseason ? 0 : getPlannedRestProbability(reg, pos, restPolicy);
      if (abilityDrop > (plannedRest > 0 ? 18 : 10) && regFatigue < 68 && !isDoubleheaderGame2) continue;

      let swapProb = 0;
      if (isPostseason) {
        if (regFatigue >= 76 && abilityDrop <= 5) swapProb = 0.35;
        else if (bPlatoonGain >= 5.2 && abilityDrop <= 3) swapProb = 0.22;
      } else if (isUserTeam) {
        // 사용자 구단: 사용자가 지정한 주전 라인업 존중 (극심한 피로·더블헤더 2차전·동급 플래툰 위주만)
        if (regFatigue >= profile.starterRestThreshold + 22) swapProb += 0.40;
        else if (regFatigue >= profile.starterRestThreshold + 12 && abilityDrop <= 8) swapProb += 0.14;
        if (isDoubleheaderGame2 && abilityDrop <= 10) swapProb += 0.24;
        if (reg.age >= 36 && regFatigue >= 52 && abilityDrop <= 8) swapProb += 0.12;
        if (bPlatoonGain >= 4.5 && abilityDrop <= 3) swapProb += 0.14;
        if (isSuperstar && regFatigue < 68 && !isDoubleheaderGame2) swapProb *= 0.12;
        else if (isCoreRegular && regFatigue < 58 && !isDoubleheaderGame2) swapProb *= 0.35;
      } else {
        if (regFatigue >= profile.starterRestThreshold + 20) swapProb += 0.42;
        else if (regFatigue >= profile.starterRestThreshold + 10 && abilityDrop <= 8) swapProb += 0.16;
        if (isDoubleheaderGame2 && abilityDrop <= 10) swapProb += 0.22;
        if (reg.age >= 36 && regFatigue >= 48 && abilityDrop <= 8) swapProb += 0.12;
        if (reg.form <= -4 && bestBench.form >= 1 && abilityDrop <= 5) swapProb += 0.12;
        if (bPlatoonGain >= 4.2 && abilityDrop <= 4) swapProb += 0.14 * profile.pinchHitAggression;
        if (benchIdle >= 10 && abilityDrop <= 5 && !isCoreRegular) swapProb += 0.10;
        if (isSuperstar && regFatigue < 68 && !isDoubleheaderGame2) swapProb *= 0.15;
        else if (isCoreRegular && regFatigue < 58 && !isDoubleheaderGame2) swapProb *= 0.42;
      }

      // 계획 휴식: 대체 선수와 격차가 크면 조금 더 버티게 하되 결국은 쉬게 함
      swapProb = Math.max(swapProb, abilityDrop > 12 ? plannedRest * 0.6 : plannedRest);

      if (swapProb > 0 && rng.next() < Math.min(0.65, swapProb)) {
        starters[idx] = {
          player: bestBench,
          position: pos,
          battingOrder: idx + 1,
          restedRegularId: reg.id,
          rotationReason: bestReason,
        };
        benchPool = [reg, ...benchPool.filter((b) => b.id !== bestBench!.id)];
        rotationNotes.push(
          `${KBO_TEAMS[teamId].shortName} ${idx + 1}번(${pos}) 선발 로테이션: ${reg.name} → ${bestBench.name} (${bestReason})`
        );
        swapsDone++;
      }
    }
  }

  // 오타니식 자동 동시 투타겸업(AUTO_DUAL) 라인업 반영 (선발 등판일 SP+DH 오타니 룰 · 비등판일 DH 자동 출전)
  applyOhtaniTwoWayLineupRuleInPlace(career, teamId, starters, benchPool, ownStarter, rotationNotes, {
    isPostseason,
    isOnNationalDuty,
  });

  // 최종 경기 출전 직전 선발 9명 수비 포지션 중복 0건 보장 (당일 선발 투타겸업 투수 또는 어깨 보호 DH 전환 투타겸업 우선 DH 고정)
  const ownStarterInLineup = Boolean(ownStarter && starters.some((s) => s.player.id === ownStarter.id));
  const twoWayDhLocked =
    ownStarterInLineup && ownStarter
      ? ownStarter.id
      : starters.find(
          (s) => s.position === 'DH' && isTwoWayAutoDual(s.player) && s.rotationReason?.includes('투타 겸업')
        )?.player.id;
  reconcileGameStarterPositionsInPlace(
    starters,
    twoWayDhLocked ? { lockedPlayerId: twoWayDhLocked, lockedPosition: 'DH' } : undefined
  );

  // AI 구단만 당일 로테이션/플래툰 교체 반영 후 OOTP 세부 능력치·상대 선발·감독 전술 기준으로 1~9번 타순 현실적 재정렬
  // (사용자가 직접 설정한 우리 구단 타순은 절대 임의로 변경하지 않음)
  if (teamId !== career.playerTeamId && starters.length === 9) {
    const slotById = new Map(starters.map((s) => [s.player.id, s]));
    const optOrder = optimizeOrderForFixedNineStarters(
      career,
      teamId,
      starters.map((s) => ({ player: s.player, assignedPos: s.position })),
      { oppStarter }
    );
    if (optOrder.lineupOrder.length === 9) {
      const reordered = optOrder.lineupOrder
        .map((pid, idx) => {
          const orig = slotById.get(pid);
          if (!orig) return null;
          return {
            ...orig,
            position: optOrder.lineupPositions[pid] ?? orig.position,
            battingOrder: idx + 1,
          };
        })
        .filter((x): x is GameStarterSlot => x !== null);
      if (reordered.length === 9) {
        starters.splice(0, starters.length, ...reordered);
      }
    }
  }

  // Ensure bench only contains valid eligible non-starter 1군 hitters (휴식일 투수등록 투타겸업 선수의 대타/대수비 오투입 차단)
  const starterIdSet = new Set(starters.map((s) => s.player.id));
  const finalBench = benchPool.filter(
    (p) => !starterIdSet.has(p.id) && !(p.role === '투수' && isTwoWayAutoDual(p))
  );
  void oppTeamId;
  void round;

  return {
    starters,
    bench: finalBench,
    rotationNotes,
  };
}

/**
 * 실제 경기 이닝 단위 타석·교체 시뮬레이션 엔진
 * - 대타(PH), 대주자(PR), 대수비(DEF), 부상교체(INJ)를 이닝·점수차·체력·플래툰·감독 성향에 따라 자연스럽게 결정
 * - 교체된 선수는 해당 경기 재출전 불가(removedPlayerIds 엄격 검증)
 * - 교체 선수의 타순(1~9), 수비 포지션, 투입 이닝, 타석/안타/득점/타점/도루를 100% 정합성으로 기록
 * - 경기 결과 박스스코어에는 실제 출전한 선수만 포함
 */
export function simulateInningByInningBattingBox(params: {
  career: CareerSave;
  teamId: TeamId;
  oppTeamId: TeamId;
  plan: GameBatterPlan;
  teamInningRuns: number[];
  oppInningRuns: number[];
  oppPitchPower: number;
  oppStarter: Player;
  oppBullpenRelievers: Player[];
  parkFactor: number;
  isHomeSide: boolean;
  round: number;
  date: string;
  isPostseason: boolean;
  isDoubleheaderGame2: boolean;
  getPerfDelta: (p: Player, oppPit?: Player) => number;
  rng: SeededRng;
}): {
  lines: BoxscoreBatterLine[];
  totalHits: number;
  subNotes: string[];
  inGameInjuredBatterIds: string[];
} {
  const {
    career,
    teamId,
    plan,
    teamInningRuns,
    oppInningRuns,
    oppPitchPower,
    oppStarter,
    oppBullpenRelievers,
    parkFactor,
    round,
    isPostseason,
    isDoubleheaderGame2,
    getPerfDelta,
    rng,
  } = params;

  const totalInnings = Math.max(1, teamInningRuns.length);
  const teamRuns = teamInningRuns.reduce((s, r) => s + r, 0);
  const profile = getManagerBatterRotationProfile(career, teamId);
  const shortClub = KBO_TEAMS[teamId].shortName;

  // Strict per-game tracking structures (NO RE-ENTRY ALLOWED)
  const removedPlayerIds = new Set<string>();
  const availableBench: Player[] = [...plan.bench];
  const subNotes: string[] = [...plan.rotationNotes];
  const inGameInjuredBatterIds: string[] = [];

  interface InternalBatterEntry {
    player: Player;
    line: BoxscoreBatterLine;
    slotIdx: number; // 0..8
    seqInSlot: number; // 0 for starter, 1+ for subs
    perInningPAs: Map<number, number>; // inning (1-based) -> count
    perInningWalks: Map<number, number>;
    perInningHits: Map<number, number>;
    pinchRunInning?: number;
  }

  const entries: InternalBatterEntry[] = [];
  const activeSlots: { entryIdx: number; position: Position; seqCounter: number }[] = [];

  plan.starters.forEach((st, idx) => {
    const line: BoxscoreBatterLine = {
      playerId: st.player.id,
      name: st.player.name,
      position: st.position,
      battingOrder: idx + 1,
      isSubstitute: false,
      PA: 0,
      AB: 0,
      H: 0,
      B2: 0,
      B3: 0,
      HR: 0,
      BB: 0,
      HBP: 0,
      SF: 0,
      SO: 0,
      R: 0,
      RBI: 0,
      SB: 0,
      TB: 0,
    };
    entries.push({
      player: st.player,
      line,
      slotIdx: idx,
      seqInSlot: 0,
      perInningPAs: new Map(),
      perInningWalks: new Map(),
      perInningHits: new Map(),
    });
    activeSlots.push({ entryIdx: idx, position: st.position, seqCounter: 0 });
  });

  // Helper: execute a strictly valid, no-reentry substitution on slotIdx
  const executeSubstitution = (
    slotIdx: number,
    incoming: Player,
    subRole: BatterSubRole,
    inning: number,
    newPos?: Position
  ): number | null => {
    if (removedPlayerIds.has(incoming.id)) return null;
    const benchIdx = availableBench.findIndex((b) => b.id === incoming.id);
    if (benchIdx < 0) return null;

    const currentSlot = activeSlots[slotIdx];
    const outgoingEntry = entries[currentSlot.entryIdx];
    if (!outgoingEntry) return null;

    // Remove outgoing player permanently from this game (NO RE-ENTRY!)
    removedPlayerIds.add(outgoingEntry.player.id);
    // Remove incoming player from available bench
    availableBench.splice(benchIdx, 1);

    const assignedPos: Position = newPos ?? currentSlot.position;
    currentSlot.seqCounter += 1;
    const newLine: BoxscoreBatterLine = {
      playerId: incoming.id,
      name: incoming.name,
      position: assignedPos,
      battingOrder: slotIdx + 1,
      isSubstitute: true,
      subRole,
      enteredInning: inning,
      replacedPlayerId: outgoingEntry.player.id,
      replacedPlayerName: outgoingEntry.player.name,
      PA: 0,
      AB: 0,
      H: 0,
      B2: 0,
      B3: 0,
      HR: 0,
      BB: 0,
      HBP: 0,
      SF: 0,
      SO: 0,
      R: 0,
      RBI: 0,
      SB: 0,
      TB: 0,
    };

    const newEntryIdx = entries.length;
    entries.push({
      player: incoming,
      line: newLine,
      slotIdx,
      seqInSlot: currentSlot.seqCounter,
      perInningPAs: new Map(),
      perInningWalks: new Map(),
      perInningHits: new Map(),
      pinchRunInning: subRole === '대주자' ? inning : undefined,
    });
    currentSlot.entryIdx = newEntryIdx;
    currentSlot.position = assignedPos;

    subNotes.push(
      `${inning}회 ${shortClub} ${slotIdx + 1}번(${assignedPos}) ${subRole}: ${outgoingEntry.player.name} → ${incoming.name}`
    );
    return newEntryIdx;
  };

  // Pre-calibrate realistic KBO team totals (exact same calibration as before for 144G stat realism)
  const baseHits = Math.max(
    Math.min(teamRuns, 2),
    Math.min(17, Math.round(teamRuns * 0.96 + rng.int(3, 6) + (rng.next() < 0.25 ? 1 : 0)))
  );
  const baseWalks = rng.int(2, 5);
  const totalPAs = Math.max(
    totalInnings * 3 + Math.min(baseHits + baseWalks, 11),
    totalInnings * 3 + Math.max(4, Math.round((baseHits + baseWalks) * 0.78))
  );

  // Distribute PAs across innings cleanly (at least 3 per inning, extra PAs weighted by runs scored)
  const inningPAs = new Array<number>(totalInnings).fill(3);
  let extraPAs = Math.max(0, totalPAs - totalInnings * 3);
  const runWeights = teamInningRuns.map((r) => 1 + r * 2.6);
  const runWeightSum = runWeights.reduce((a, b) => a + b, 0) || 1;
  while (extraPAs > 0) {
    let roll = rng.next() * runWeightSum;
    let pick = 0;
    for (let i = 0; i < totalInnings; i++) {
      roll -= runWeights[i];
      if (roll <= 0) {
        pick = i;
        break;
      }
    }
    inningPAs[pick] += 1;
    extraPAs--;
  }

  // Distribute walks & hits across innings so in-game events (pinch running, scoring) align with real innings
  const inningWalks = new Array<number>(totalInnings).fill(0);
  const inningHits = new Array<number>(totalInnings).fill(0);
  let wRem = baseWalks;
  let wGuard = 0;
  while (wRem > 0 && wGuard < 100) {
    wGuard++;
    const idx = rng.int(0, totalInnings - 1);
    if (inningWalks[idx] < Math.max(1, inningPAs[idx] - 2)) {
      inningWalks[idx] += 1;
      wRem--;
    }
  }
  let hRem = baseHits;
  // Guarantee scoring innings receive hits first
  for (let i = 0; i < totalInnings && hRem > 0; i++) {
    if (teamInningRuns[i] > 0) {
      const guaranteed = Math.min(hRem, Math.max(1, Math.min(teamInningRuns[i], inningPAs[i] - inningWalks[i])));
      inningHits[i] += guaranteed;
      hRem -= guaranteed;
    }
  }
  let hGuard = 0;
  while (hRem > 0 && hGuard < 160) {
    hGuard++;
    let roll = rng.next() * runWeightSum;
    let pick = 0;
    for (let i = 0; i < totalInnings; i++) {
      roll -= runWeights[i];
      if (roll <= 0) {
        pick = i;
        break;
      }
    }
    const maxAllowed = Math.max(0, inningPAs[pick] - inningWalks[pick]);
    if (inningHits[pick] < maxAllowed) {
      inningHits[pick] += 1;
      hRem--;
    }
  }
  // If any hits still remain due to tight inning cap, widen an inning PA slightly
  while (hRem > 0) {
    const pick = rng.int(0, totalInnings - 1);
    inningPAs[pick] += 1;
    inningHits[pick] += 1;
    hRem--;
  }

  // Track cumulative score & substitutions per game
  let teamCumRuns = 0;
  let oppCumRuns = 0;
  let batterCursor = 0;
  let subsMadeCount = 0;
  let injurySubDone = false;

  // Pick opponent pitcher active in inning (starter innings 1..5/6, relievers 6+)
  const getOppPitcherForInning = (inn: number): Player => {
    if (inn <= 5 || oppBullpenRelievers.length === 0) return oppStarter;
    const relIdx = Math.min(oppBullpenRelievers.length - 1, inn - 6);
    return oppBullpenRelievers[relIdx] ?? oppStarter;
  };

  // Helper: pick best bench player for a specific substitution role
  const pickBenchCandidate = (
    role: BatterSubRole,
    slotIdx: number,
    targetPos: Position,
    outgoing: Player,
    oppPit: Player,
    isBlowout: boolean
  ): { player: Player; score: number } | null => {
    let best: Player | null = null;
    let bestScore = -999;

    for (const b of availableBench) {
      if (removedPlayerIds.has(b.id)) continue;
      const posFit = getPositionFitScore(b, targetPos);
      const idleBoost = Math.min(12, (b.benchIdleGames ?? 0) * 1.4);

      if (role === '부상교체') {
        if (targetPos === 'C' && posFit < 0) continue;
        const sc = posFit * 4 + b.ability * 0.5 + idleBoost;
        if (sc > bestScore) {
          bestScore = sc;
          best = b;
        }
      } else if (role === '대타') {
        // Pinch hitter can bat for any slot; prioritize platoon matchup, form & bat ability over position fit
        if (targetPos === 'C' && posFit < 0 && availableBench.some((x) => x.position === 'C')) {
          continue;
        }
        const bPlatoon = getPlatoonAndMatchupScore(b, oppPit, getPerfDelta(b, oppPit));
        const outPlatoon = getPlatoonAndMatchupScore(outgoing, oppPit, getPerfDelta(outgoing, oppPit));
        const blowoutProspectBonus =
          isBlowout && !isPostseason && b.age <= 24 && b.potential >= 72
            ? 5.5 + (b.potential >= 80 ? 2.5 : 0)
            : 0;
        const sc =
          (b.ability - outgoing.ability) * 0.6 +
          (bPlatoon - outPlatoon) * 2.0 +
          (b.form - outgoing.form) * 1.5 +
          (posFit >= 3 ? 2 : 0) +
          idleBoost * 0.75 +
          blowoutProspectBonus;
        if (sc > bestScore) {
          bestScore = sc;
          best = b;
        }
      } else if (role === '대주자') {
        const bSpeed = getRunnerSpeedScore(b);
        const outSpeed = getRunnerSpeedScore(outgoing);
        if (bSpeed < outSpeed + 4) continue;
        if (targetPos === 'C' && posFit < 0 && !isBlowout) continue;
        const sc = (bSpeed - outSpeed) * 1.4 + (posFit >= 3 ? 6 : 0) + idleBoost * 0.6;
        if (sc > bestScore) {
          bestScore = sc;
          best = b;
        }
      } else {
        // 대수비 (defensive replacement / blowout youth / backup catcher / utility)
        if (targetPos === 'C' && posFit < 0) continue;
        if (!isBlowout && posFit < 2) continue;
        if (isBlowout && posFit < 0) continue;
        const defGain = getDefenseValueScore(b, targetPos) - getDefenseValueScore(outgoing, targetPos);
        const youthBonus = isBlowout ? (b.age <= 24 ? 14 : b.potential >= 76 ? 8 : 0) : 0;
        const utilityBonus = isUtilityPlayer(b) ? 6 : 0;
        const sc = defGain * 0.95 + posFit * 2.2 + youthBonus + utilityBonus + idleBoost;
        if (sc > bestScore) {
          bestScore = sc;
          best = b;
        }
      }
    }

    return best ? { player: best, score: bestScore } : null;
  };

  // =========================================================================
  // INNING-BY-INNING SIMULATION LOOP (Innings 1 .. totalInnings)
  // =========================================================================
  for (let innIdx = 0; innIdx < totalInnings; innIdx++) {
    const inning = innIdx + 1;
    const oppPit = getOppPitcherForInning(inning);
    const leadBefore = teamCumRuns - oppCumRuns;
    const absLead = Math.abs(leadBefore);
    const isBlowout = (absLead >= 5 && inning >= 6) || (absLead >= 4 && inning >= 7);
    const isCloseGame = absLead <= 3;
    const gameSubCap = isBlowout || inning >= 10 || isDoubleheaderGame2 ? 5 : 4;

    // 1) Start-of-Inning Defensive Replacement / Blowout Prospect & Bench Deployment (Innings 6..N)
    if (inning >= 6 && availableBench.length > 0 && subsMadeCount < gameSubCap) {
      const slotsToReview = activeSlots
        .map((sl, slotIdx) => ({
          slotIdx,
          entry: entries[sl.entryIdx],
          pos: sl.position,
        }))
        .filter(
          (x) =>
            !x.entry.line.isSubstitute ||
            x.entry.line.subRole === '대타' ||
            x.entry.line.subRole === '대주자'
        );

      if (isBlowout) {
        // In large margin games (4-5+ runs), actively rest tired stars/veterans & bring in youth/bench/backup catcher
        const blowoutCandidates = slotsToReview.sort((a, b) => {
          const priA =
            a.entry.player.fatigue * 0.8 +
            (a.entry.player.age >= 32 ? 18 : 0) +
            (a.entry.player.ability >= 81 ? 14 : 0) +
            (a.pos === 'C' ? 12 : 0);
          const priB =
            b.entry.player.fatigue * 0.8 +
            (b.entry.player.age >= 32 ? 18 : 0) +
            (b.entry.player.ability >= 81 ? 14 : 0) +
            (b.pos === 'C' ? 12 : 0);
          return priB - priA;
        });

        let blowoutSubsThisInning = 0;
        const maxBlowoutThisInn = inning >= 7 ? 2 : 1;
        for (const item of blowoutCandidates) {
          if (blowoutSubsThisInning >= maxBlowoutThisInn || availableBench.length === 0 || subsMadeCount >= gameSubCap) {
            break;
          }
          const cand = pickBenchCandidate('대수비', item.slotIdx, item.pos, item.entry.player, oppPit, true);
          if (!cand) continue;
          const prob = Math.min(
            0.62,
            (0.28 + (inning - 6) * 0.08 + (item.entry.player.fatigue >= 42 ? 0.1 : 0)) *
              profile.blowoutYouthAggression
          );
          if (rng.next() < prob) {
            executeSubstitution(item.slotIdx, cand.player, '대수비', inning, item.pos);
            subsMadeCount++;
            blowoutSubsThisInning++;
          }
        }
      } else if (inning >= 7 && leadBefore >= 0 && leadBefore <= 4) {
        // Late-inning defensive alignment / protecting lead or tie / post-PH/PR defensive upgrade
        const defTargets = slotsToReview
          .filter(
            (x) =>
              x.pos !== 'DH' &&
              (x.entry.line.subRole === '대타' ||
                x.entry.line.subRole === '대주자' ||
                (leadBefore >= 1 &&
                  (DEFENSIVE_KEY_POSITIONS.has(x.pos) ||
                    x.entry.player.fatigue >= 40 ||
                    x.entry.player.age >= 33)) ||
                (inning >= 8 && (x.entry.player.fatigue >= 42 || x.pos === 'C')))
          )
          .sort(
            (a, b) =>
              getDefenseValueScore(a.entry.player, a.pos) - getDefenseValueScore(b.entry.player, b.pos)
          );

        for (const item of defTargets.slice(0, 2)) {
          if (availableBench.length === 0 || subsMadeCount >= gameSubCap) break;
          const cand = pickBenchCandidate('대수비', item.slotIdx, item.pos, item.entry.player, oppPit, false);
          if (!cand) continue;
          const baseProb =
            (item.entry.line.subRole === '대타' || item.entry.line.subRole === '대주자'
              ? 0.44
              : 0.18 + (inning - 7) * 0.08 + (leadBefore >= 1 ? 0.06 : 0)) *
            profile.defensiveSubAggression;
          if (cand.score >= 3 && rng.next() < Math.min(0.6, baseProb)) {
            executeSubstitution(item.slotIdx, cand.player, '대수비', inning, item.pos);
            subsMadeCount++;
            break;
          }
        }
      }
    }

    // 2) Mid-Game Injury Replacement check (realistic ~1.6% per team per game in innings 3..8)
    if (!injurySubDone && inning >= 3 && inning <= 8 && availableBench.length > 0) {
      const injuredCandidate = activeSlots
        .map((sl, slotIdx) => ({ slotIdx, entry: entries[sl.entryIdx], pos: sl.position }))
        .find((x) => {
          const p = x.entry.player;
          const pProb = 0.00032 + (p.fatigue > 62 ? 0.0007 : 0) + (p.age >= 34 ? 0.00035 : 0);
          return rng.next() < pProb;
        });

      if (injuredCandidate) {
        const cand = pickBenchCandidate(
          '부상교체',
          injuredCandidate.slotIdx,
          injuredCandidate.pos,
          injuredCandidate.entry.player,
          oppPit,
          false
        );
        if (cand) {
          inGameInjuredBatterIds.push(injuredCandidate.entry.player.id);
          executeSubstitution(
            injuredCandidate.slotIdx,
            cand.player,
            '부상교체',
            inning,
            injuredCandidate.pos
          );
          injurySubDone = true;
          subsMadeCount++;
        }
      }
    }

    // 3) Simulate each PA in this inning sequentially through batting order (1..9)
    const paCount = inningPAs[innIdx];
    const paEntriesThisInning: { entryIdx: number; slotIdx: number }[] = [];

    const activeSlotLen = Math.max(1, activeSlots.length);
    for (let k = 0; k < paCount; k++) {
      const slotIdx = batterCursor % activeSlotLen;
      batterCursor++;

      let currentSlot = activeSlots[slotIdx];
      let currentEntry = entries[currentSlot.entryIdx];

      // Check Pinch-Hit (대타) before PA in innings 6..N
      if (inning >= 6 && availableBench.length > 0 && subsMadeCount < gameSubCap && !currentEntry.line.isSubstitute) {
        const outP = currentEntry.player;
        const isLowerOrTired =
          slotIdx >= 5 || outP.fatigue >= 44 || outP.form <= -2 || currentSlot.position === 'C';
        const hasLongIdleBench = availableBench.some((b) => (b.benchIdleGames ?? 0) >= 6);
        const leverageSit =
          (isCloseGame && inning >= 6) || (leadBefore <= -1 && leadBefore >= -4 && inning >= 6);

        if (isLowerOrTired || (hasLongIdleBench && inning >= 7) || (isBlowout && inning >= 7)) {
          const phCand = pickBenchCandidate('대타', slotIdx, currentSlot.position, outP, oppPit, isBlowout);
          if (phCand) {
            let phProb = 0;
            if (leverageSit) {
              if (phCand.score >= 3) phProb = 0.28;
              else if (phCand.score >= -1) phProb = 0.16;
              else if (slotIdx >= 6) phProb = 0.11;
            } else if (isBlowout && inning >= 7) {
              const hasProspectPh = phCand.player.age <= 24 && phCand.player.potential >= 72;
              phProb = hasProspectPh && !isPostseason ? 0.34 : 0.22;
            } else if (hasLongIdleBench && inning >= 7 && slotIdx >= 5) {
              phProb = 0.15;
            }
            if (isDoubleheaderGame2 && inning >= 6) phProb += 0.08;
            if (outP.ability >= 84 && !isBlowout && outP.fatigue < 62) phProb *= 0.16;
            phProb *= profile.pinchHitAggression;

            if (phProb > 0 && rng.next() < Math.min(0.68, phProb)) {
              const newPos =
                getPositionFitScore(phCand.player, currentSlot.position) >= 2
                  ? currentSlot.position
                  : currentSlot.position === 'C'
                  ? 'C'
                  : currentSlot.position;
              const newIdx = executeSubstitution(slotIdx, phCand.player, '대타', inning, newPos);
              if (newIdx !== null) {
                subsMadeCount++;
                currentSlot = activeSlots[slotIdx];
                currentEntry = entries[newIdx];
              }
            }
          }
        }
      }

      // Record this PA for the actual batter at the plate
      currentEntry.line.PA += 1;
      currentEntry.perInningPAs.set(inning, (currentEntry.perInningPAs.get(inning) ?? 0) + 1);
      paEntriesThisInning.push({ entryIdx: currentSlot.entryIdx, slotIdx });
    }

    // 4) Assign this inning's walks/HBP and hits among the actual batters who batted in this inning
    const walkPool = paEntriesThisInning.map((x) => {
      const e = entries[x.entryIdx];
      return {
        entryIdx: x.entryIdx,
        slotIdx: x.slotIdx,
        w: Math.max(0.5, 1.0 + (e.player.ability - 75) * 0.025 + (x.slotIdx <= 3 ? 0.18 : 0)),
      };
    });
    const walkWSum = walkPool.reduce((s, x) => s + x.w, 0) || 1;
    let wLeft = inningWalks[innIdx];
    const inningAssignedWalks = new Map<number, number>();
    let wg = 0;
    while (wLeft > 0 && wg < 60) {
      wg++;
      let roll = rng.next() * walkWSum;
      let chosen = walkPool[0];
      for (const item of walkPool) {
        roll -= item.w;
        if (roll <= 0) {
          chosen = item;
          break;
        }
      }
      const ent = entries[chosen.entryIdx];
      const maxInInn = ent.perInningPAs.get(inning) ?? 0;
      const usedW = inningAssignedWalks.get(chosen.entryIdx) ?? 0;
      if (usedW < maxInInn) {
        inningAssignedWalks.set(chosen.entryIdx, usedW + 1);
        if (rng.next() < 0.13) ent.line.HBP += 1;
        else ent.line.BB += 1;
        ent.perInningWalks.set(inning, usedW + 1);
        wLeft--;
      }
    }

    const hitPool = paEntriesThisInning.map((x) => {
      const e = entries[x.entryIdx];
      const evEdge = e.player.battingProfile?.avgExitVelocityKmh
        ? (e.player.battingProfile.avgExitVelocityKmh - 143) * 0.004
        : 0;
      const perfDelta = getPerfDelta(e.player, oppPit);
      const rate = Math.max(
        0.84,
        Math.min(
          1.14,
          1.0 +
            (e.player.ability - 75) * 0.0085 +
            evEdge +
            e.player.form * 0.004 +
            perfDelta * 0.0055 -
            (oppPitchPower - 75) * 0.002
        )
      );
      return { entryIdx: x.entryIdx, slotIdx: x.slotIdx, rate };
    });

    let hLeft = inningHits[innIdx];
    const inningAssignedHits = new Map<number, number>();
    let hg = 0;
    while (hLeft > 0 && hg < 100) {
      hg++;
      let remWeight = 0;
      for (const item of hitPool) {
        const ent = entries[item.entryIdx];
        const maxAbInInn = (ent.perInningPAs.get(inning) ?? 0) - (ent.perInningWalks.get(inning) ?? 0);
        const curH = inningAssignedHits.get(item.entryIdx) ?? 0;
        if (curH < maxAbInInn) remWeight += item.rate;
      }
      if (remWeight <= 0) break;
      let roll = rng.next() * remWeight;
      let chosen: (typeof hitPool)[number] | null = null;
      for (const item of hitPool) {
        const ent = entries[item.entryIdx];
        const maxAbInInn = (ent.perInningPAs.get(inning) ?? 0) - (ent.perInningWalks.get(inning) ?? 0);
        const curH = inningAssignedHits.get(item.entryIdx) ?? 0;
        if (curH >= maxAbInInn) continue;
        roll -= item.rate;
        if (roll <= 0) {
          chosen = item;
          break;
        }
      }
      if (chosen) {
        const ent = entries[chosen.entryIdx];
        const curH = inningAssignedHits.get(chosen.entryIdx) ?? 0;
        inningAssignedHits.set(chosen.entryIdx, curH + 1);
        ent.line.H += 1;
        ent.perInningHits.set(inning, curH + 1);
        hLeft--;
      }
    }

    // 5) Pinch-Runner (대주자) check in late close innings when a slower runner reached base this inning!
    if (inning >= 7 && (isCloseGame || (leadBefore <= -1 && leadBefore >= -3)) && availableBench.length > 0 && subsMadeCount < gameSubCap) {
      const onBaseSlowSlots = paEntriesThisInning
        .filter((x) => {
          const ent = entries[x.entryIdx];
          const reached = (ent.perInningHits.get(inning) ?? 0) + (ent.perInningWalks.get(inning) ?? 0) > 0;
          const pos = activeSlots[x.slotIdx].position;
          const isSlowArchetype =
            getRunnerSpeedScore(ent.player) <= 64 || pos === 'C' || pos === '1B' || pos === 'DH';
          return reached && activeSlots[x.slotIdx].entryIdx === x.entryIdx && isSlowArchetype;
        })
        .sort((a, b) => getRunnerSpeedScore(entries[a.entryIdx].player) - getRunnerSpeedScore(entries[b.entryIdx].player));

      for (const runnerSlot of onBaseSlowSlots.slice(0, 2)) {
        if (availableBench.length === 0 || subsMadeCount >= gameSubCap) break;
        const slowEnt = entries[runnerSlot.entryIdx];
        const slotPos = activeSlots[runnerSlot.slotIdx].position;
        const prCand = pickBenchCandidate('대주자', runnerSlot.slotIdx, slotPos, slowEnt.player, oppPit, false);
        if (prCand) {
          const prProb = Math.min(
            0.68,
            (0.32 + (inning >= 8 ? 0.14 : 0) + (Math.abs(leadBefore) <= 1 ? 0.12 : 0)) *
              profile.pinchRunAggression
          );
          if (rng.next() < prProb) {
            const newPos =
              getPositionFitScore(prCand.player, slotPos) >= 2 ? slotPos : slotPos;
            const prEntryIdx = executeSubstitution(runnerSlot.slotIdx, prCand.player, '대주자', inning, newPos);
            if (prEntryIdx !== null) {
              subsMadeCount++;
              // Pinch runner gets stolen base opportunity right away
              const prEnt = entries[prEntryIdx];
              const sbProb = Math.min(0.30, 0.11 + (getRunnerSpeedScore(prCand.player) - 62) * 0.0055);
              if (rng.next() < sbProb) {
                prEnt.line.SB += 1;
              }
              break;
            }
          }
        }
      }
    }

    teamCumRuns += teamInningRuns[innIdx] ?? 0;
    oppCumRuns += oppInningRuns[innIdx] ?? 0;
  }

  // Finalize AB strictly from PA - BB - HBP - SF (subs who only pinch-ran/fielded legitimately have PA=0, AB=0)
  for (const e of entries) {
    e.line.AB = Math.max(0, e.line.PA - e.line.BB - e.line.HBP - e.line.SF);
    if (e.line.H > e.line.AB) {
      // Safety guard: guarantee H <= AB always
      e.line.H = e.line.AB;
    }
  }

  const totalHitsActual = entries.reduce((s, e) => s + e.line.H, 0);

  // Distribute HRs realistically across batters who actually recorded hits
  const hrParkMult = parkFactor >= 1.06 ? 1.14 : parkFactor <= 0.92 ? 0.86 : 1.0;
  let targetHR = 0;
  const hrRoll = rng.next();
  if (teamRuns >= 1) {
    const p1 = Math.min(0.75, (0.42 + teamRuns * 0.048) * hrParkMult);
    const p2 = Math.min(0.34, (0.095 + teamRuns * 0.024) * hrParkMult);
    const p3 = Math.min(0.1, (0.014 + teamRuns * 0.0075) * hrParkMult);
    if (hrRoll < p3) targetHR = 3;
    else if (hrRoll < p2) targetHR = 2;
    else if (hrRoll < p1) targetHR = 1;
  }
  const maxHR = Math.min(teamRuns, totalHitsActual, targetHR);

  const hrWeights = entries.map((e) => {
    const p = e.player;
    const cleanupMult = e.slotIdx >= 2 && e.slotIdx <= 5 ? 1.24 : e.slotIdx <= 1 ? 0.78 : 0.74;
    const pos = e.line.position;
    const posMult =
      pos === '1B' || pos === '3B' || pos === 'DH' || pos === 'RF' || pos === 'LF' ? 1.15 : 0.86;
    const focusMult = isBattingFocus(p.trainingFocus) ? 1.08 : 1.0;
    const evMult = p.battingProfile?.avgExitVelocityKmh
      ? Math.max(0.82, Math.min(1.18, 1.0 + (p.battingProfile.avgExitVelocityKmh - 143.5) * 0.028))
      : 1.0;
    const barrelMult = p.battingProfile?.barrelPct
      ? Math.max(0.85, Math.min(1.16, 0.88 + p.battingProfile.barrelPct * 0.016))
      : 1.0;
    const abilityScale = Math.max(0.48, 1.0 + (p.ability - 74) * 0.048);
    const perfMult = Math.max(0.92, Math.min(1.09, 1.0 + getPerfDelta(p, oppStarter) * 0.018));
    return e.line.H > 0
      ? Math.max(0.3, abilityScale * cleanupMult * posMult * focusMult * evMult * barrelMult * perfMult)
      : 0;
  });
  const hrWeightSum = hrWeights.reduce((a, b) => a + b, 0);

  let hrLeft = maxHR;
  let hrGuard = 0;
  while (hrLeft > 0 && hrWeightSum > 0 && hrGuard < 140) {
    hrGuard++;
    let roll = rng.next() * hrWeightSum;
    let idx = 0;
    for (let i = 0; i < hrWeights.length; i++) {
      roll -= hrWeights[i];
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    const l = entries[idx].line;
    if (l.HR + l.B2 + l.B3 < l.H) {
      l.HR += 1;
      hrLeft--;
    }
  }

  // Extra-base hits, TB, SO, SB for all appearing players
  for (const e of entries) {
    const l = e.line;
    const pObj = e.player;
    const remHits = l.H - l.HR;
    for (let k = 0; k < remHits; k++) {
      const roll = rng.next();
      if (roll < 0.19) l.B2 += 1;
      else if (roll < 0.205) l.B3 += 1;
    }
    const singles = l.H - l.HR - l.B2 - l.B3;
    l.TB = singles + l.B2 * 2 + l.B3 * 3 + l.HR * 4;
    const nonHits = Math.max(0, l.AB - l.H);
    const kBase = Math.max(0.15, 0.245 - (pObj.ability - 74) * 0.003);
    l.SO = Math.min(nonHits, Math.round(nonHits * (kBase + rng.next() * 0.14)));

    if (l.H + l.BB > 0) {
      const br = pObj.ootpRatings?.baserunning;
      const stealDrive = br
        ? br.stealTendency * 0.68 + br.speed * 0.32
        : FAST_POSITIONS.has(pObj.position)
        ? 64
        : 45;
      let sbProb = stealDrive >= 52 ? 0.015 + Math.max(0, stealDrive - 52) * 0.0038 : 0.005;
      if (e.slotIdx === 0 || e.slotIdx === 1) sbProb *= 1.18;
      if (pObj.age >= 34 || pObj.position === 'C' || pObj.position === '1B' || pObj.position === 'DH') {
        sbProb *= 0.25;
      }
      if (pObj.trainingFocus === '주루') sbProb += 0.035;
      sbProb = Math.min(0.24, sbProb);
      if (rng.next() < sbProb) {
        l.SB += 1;
        if (l.H + l.BB >= 2 && stealDrive >= 75 && rng.next() < sbProb * 0.20) l.SB += 1;
      }
    }
  }

  // Distribute Runs & RBIs strictly matching teamRuns (including pinch-runner scoring credit!)
  let runsLeft = teamRuns;
  let rbiLeft = teamRuns;
  for (const e of entries) {
    if (e.line.HR > 0) {
      const giveR = Math.min(runsLeft, e.line.HR);
      const giveRBI = Math.min(rbiLeft, e.line.HR);
      e.line.R += giveR;
      e.line.RBI += giveRBI;
      runsLeft -= giveR;
      rbiLeft -= giveRBI;
    }
  }

  while (runsLeft > 0) {
    const onBase = entries
      .map((e) => {
        const prBonus = e.pinchRunInning && (teamInningRuns[e.pinchRunInning - 1] ?? 0) > 0 ? 2.4 : e.pinchRunInning ? 0.9 : 0;
        const baseReach = e.line.H + e.line.BB + e.line.HBP;
        const w = (baseReach + prBonus) * (e.slotIdx <= 3 ? 1.25 : 0.9);
        return { l: e.line, w };
      })
      .filter((x) => x.w > 0);
    if (onBase.length > 0) {
      let roll = rng.next() * onBase.reduce((s, x) => s + x.w, 0);
      let chosen = onBase[0].l;
      for (const item of onBase) {
        roll -= item.w;
        if (roll <= 0) {
          chosen = item.l;
          break;
        }
      }
      chosen.R += 1;
    } else {
      rng.pick(entries).line.R += 1;
    }
    runsLeft--;
  }

  while (rbiLeft > 0) {
    const hitters = entries
      .map((e) => ({
        l: e.line,
        w: (e.line.H + e.line.HR * 1.1 + e.line.B2 * 0.45 + (e.line.PA > 0 ? 0.08 : 0)) *
          (e.slotIdx >= 2 && e.slotIdx <= 5 ? 1.24 : 0.88),
      }))
      .filter((x) => x.w > 0);
    if (hitters.length > 0) {
      let roll = rng.next() * hitters.reduce((s, x) => s + x.w, 0);
      let chosen = hitters[0].l;
      for (const item of hitters) {
        roll -= item.w;
        if (roll <= 0) {
          chosen = item.l;
          break;
        }
      }
      chosen.RBI += 1;
    } else {
      const anyPa = entries.filter((e) => e.line.PA > 0);
      rng.pick(anyPa.length > 0 ? anyPa : entries).line.RBI += 1;
    }
    rbiLeft--;
  }

  // Order boxscore lines cleanly by batting order (1..9), starter first then substitutes in entry order
  const orderedLines = [...entries]
    .sort((a, b) => {
      if (a.slotIdx !== b.slotIdx) return a.slotIdx - b.slotIdx;
      return a.seqInSlot - b.seqInSlot;
    })
    .map((e) => e.line);

  void round;
  return {
    lines: orderedLines,
    totalHits: totalHitsActual,
    subNotes,
    inGameInjuredBatterIds,
  };
}

/**
 * 경기 종료 후 야수 체력/피로도/연속 미출전 일수(benchIdleGames)/출전 기회 기반 불만도·사기 갱신 (전 10구단 공통)
 */
export function updateBatterWorkloadAndMoraleAfterGameInPlace(
  career: CareerSave,
  teamId: TeamId,
  date: string,
  round: number,
  batterLines: BoxscoreBatterLine[],
  options?: { isDoubleheaderGame2?: boolean }
): void {
  const lineMap = new Map(batterLines.map((l) => [l.playerId, l]));
  const replacedSet = new Set(
    batterLines.map((l) => l.replacedPlayerId).filter((id): id is string => Boolean(id))
  );
  const lineupSet = new Set(career.teams[teamId]?.lineupOrder ?? []);

  for (const p of Object.values(career.players)) {
    const line = lineMap.get(p.id);
    if (!line && (p.teamId !== teamId || p.role !== '타자' || p.rosterTier !== '1군')) continue;

    if (line) {
      p.lastPlayedRound = round;
      p.lastPlayedDate = date;
      p.benchIdleGames = 0;

      const wasPulledEarly = replacedSet.has(p.id);
      const isCatcher = line.position === 'C';
      const isTwoWayDh = Boolean(p.isTwoWay && line.position === 'DH');
      const dhExtra = options?.isDoubleheaderGame2 ? 3 : 0;

      let fatigueAdd = 0;
      if (line.isSubstitute) {
        fatigueAdd = Math.max(2, Math.min(5, line.PA * 2 + (isCatcher ? 2 : 1)));
      } else if (isTwoWayDh) {
        // 투타겸업 지명타자(DH) 출전은 수비 소모가 없어 투구 로테이션 회복을 방해하지 않도록 경량 피로 적용
        fatigueAdd = 2 + (options?.isDoubleheaderGame2 ? 1 : 0);
      } else if (wasPulledEarly) {
        fatigueAdd = (isCatcher ? 5 : 3) + dhExtra;
      } else {
        // 포지션별 수비 부담 + 나이 + 장기 연속 선발 누적
        const base = isCatcher
          ? 9
          : line.position === 'DH'
          ? 3
          : line.position === 'SS' || line.position === 'CF' || line.position === '2B'
          ? 6
          : 5;
        const streak = p.overuse?.consecutiveStarts ?? 0;
        const streakAdd = isCatcher ? 0 : streak >= 30 ? 2 : streak >= 15 ? 1 : 0;
        fatigueAdd = base + (p.age >= 36 ? 2 : p.age >= 33 ? 1 : 0) + streakAdd + dhExtra;
      }
      p.fatigue = Math.min(100, p.fatigue + fatigueAdd);

      // Playing-time morale boost for bench players & productive appearances
      const isRegular = lineupSet.has(p.id);
      const productive = line.H >= 1 || line.RBI >= 1 || line.SB >= 1 || line.R >= 1;
      if (!isRegular) {
        const relief = productive ? 5 : 2;
        p.dissatisfaction = Math.max(0, (p.dissatisfaction ?? 22) - relief);
        if ((p.dissatisfaction ?? 20) <= 28 && p.morale === '불만') {
          p.morale = '보통';
        } else if ((p.dissatisfaction ?? 20) <= 18 && productive) {
          p.morale = '만족';
        }
      }
    } else if (
      !options?.isDoubleheaderGame2 &&
      p.lastPlayedDate !== date &&
      !p.injury &&
      !p.overseasTrainingLocation &&
      !(
        p.nationalTeamDuty != null &&
        career.gamesPlayed >= p.nationalTeamDuty.startRound &&
        career.gamesPlayed < p.nationalTeamDuty.endRound
      )
    ) {
      // Did not play today -> recover fatigue!
      const isRegular = lineupSet.has(p.id);
      const recover = isRegular ? 15 : 10;
      p.fatigue = Math.max(0, p.fatigue - recover);
      p.consecutiveAppearances = 0;

      // Track consecutive games sitting idle on 1군 bench
      // 일반 백업/후보(OVR 70~75)는 벤치 대기만으로 불만이 폭주하지 않도록 +1·상한 36 제한, 주전급(OVR 76+)만 완만하게 상승
      p.benchIdleGames = (p.benchIdleGames ?? 0) + 1;
      if (!isRegular && p.benchIdleGames >= 8 && p.ability >= 70) {
        const curDis = p.dissatisfaction ?? 20;
        if (p.ability >= 78) {
          const add = p.benchIdleGames >= 12 ? 2 : 1;
          p.dissatisfaction = Math.min(75, curDis + add);
        } else if (p.ability >= 76) {
          p.dissatisfaction = Math.min(52, curDis + 1);
        } else if (curDis < 36) {
          p.dissatisfaction = Math.min(36, curDis + 1);
        }
        if ((p.dissatisfaction ?? 0) >= 68) {
          p.morale = '불만';
        }
      }
    }
  }
}

/**
 * 성적 기반 야수 주전 경쟁 및 주전 승격 · 출전 기회 불만도 연동 (전 10구단 동일 적용)
 */
export function evaluateBatterCompetitionAndMoraleInPlace(
  career: CareerSave,
  date: string
): void {
  if (career.phase !== 'REGULAR_SEASON' || career.gamesPlayed < 18) return;

  for (const tid of getActiveTeamIds(career)) {
    const team = career.teams[tid];
    if (!team) continue;
    const isUser = tid === career.playerTeamId;
    const lineupSet = new Set(team.lineupOrder);

    // 우리 구단 주전 포수가 지쳤는데 1군 백업 포수가 없으면 콜업 검토 알림 (로스터는 단장이 직접 결정)
    if (isUser) {
      const catchers = Object.values(career.players).filter(
        (p) => p.teamId === tid && p.role === '타자' && p.position === 'C' && !p.injury && !isMilitaryServing(p.militaryStatus)
      );
      const firstC = catchers.filter((p) => p.rosterTier === '1군');
      const newsId = `news-user-catcher-rest-${career.season}-${Math.floor(career.gamesPlayed / 24)}`;
      if (firstC.length === 1 && firstC[0].fatigue >= 60 && !(career.newsFeed ?? []).some((n) => n.id === newsId)) {
        const call = catchers.filter((p) => p.rosterTier === '2군').sort((a, b) => b.ability - a.ability)[0];
        career.newsFeed = [
          {
            id: newsId,
            season: career.season,
            date,
            category: '구단사건',
            headline: `[체력 경고] 포수 ${firstC[0].name} 피로 ${Math.round(firstC[0].fatigue)}%, 1군 백업 포수 없음`,
            body: call
              ? `주전 포수를 쉬게 할 선수가 1군에 없습니다. 2군 포수 ${call.name}(OVR ${call.ability}) 콜업을 검토해 보세요.`
              : '주전 포수를 쉬게 할 선수가 1군에 없습니다. 트레이드나 영입으로 포수를 보강해 보세요.',
            teamId: tid,
          },
          ...(career.newsFeed ?? []),
        ];
      }
    }

    const benchHitters = Object.values(career.players).filter(
      (p) =>
        p.teamId === tid &&
        p.role === '타자' &&
        p.rosterTier === '1군' &&
        !lineupSet.has(p.id) &&
        !p.injury &&
        !p.overseasTrainingLocation &&
        !isMilitaryServing(p.militaryStatus) &&
        !(
          p.nationalTeamDuty != null &&
          career.gamesPlayed >= p.nationalTeamDuty.startRound &&
          career.gamesPlayed < p.nationalTeamDuty.endRound
        )
    );
    const regularHitters = team.lineupOrder
      .map((id, idx) => ({ p: career.players[id], idx }))
      .filter((x): x is { p: Player; idx: number } => Boolean(x.p && !x.p.injury));

    // Check hot bench challengers with meaningful playing time (충분한 표본 42PA+ 및 실질 맹타만 주전 도전 인정)
    const hotChallengers = benchHitters
      .map((b) => {
        const st = getPlayerSeasonBatterStats(b);
        const pa = st?.PA ?? 0;
        const ops = st && pa >= 42 ? calcOPS(st) : null;
        const avg = st && pa >= 42 ? calcAVG(st.H, st.AB) : null;
        return { b, pa, ops, avg };
      })
      .filter(
        (x) =>
          x.pa >= 42 &&
          x.b.ability >= 68 &&
          ((x.ops !== null && x.ops >= 0.84) || (x.avg !== null && x.avg >= 0.315 && (x.ops ?? 0) >= 0.79))
      )
      .sort((a, b) => (b.ops ?? 0) - (a.ops ?? 0));

    if (hotChallengers.length === 0) continue;

    for (const chal of hotChallengers) {
      // Find a struggling compatible regular starter (기량 격차 6+ 주전·핵심 스타·외국인 타자는 저기량 유망주에게 자리 미상실)
      const strugglingTarget = regularHitters
        .filter(({ p }) => {
          if (p.ability - chal.b.ability > 5) return false;
          if (p.ability >= 83 && p.ability - chal.b.ability > 2) return false;
          if (p.category !== '국내' && chal.b.ability < p.ability - 2) return false;
          const targetPos = (team.lineupPositions[p.id] ?? getEffectiveHitterPrimaryPosition(p)) as Position;
          if (getPositionFitScore(chal.b, targetPos) < 4) return false;
          const st = getPlayerSeasonBatterStats(p);
          if (!st) return false;
          const pa = st.PA ?? 0;
          if (pa < 85) return false;
          const ops = calcOPS(st);
          return ops !== null && ops <= 0.62;
        })
        .sort((a, b) => {
          const stA = getPlayerSeasonBatterStats(a.p);
          const stB = getPlayerSeasonBatterStats(b.p);
          const opsA = stA ? (calcOPS(stA) ?? 0.7) : 0.7;
          const opsB = stB ? (calcOPS(stB) ?? 0.7) : 0.7;
          return opsA - opsB;
        })[0];

      if (!strugglingTarget) continue;
      const targetPos = (team.lineupPositions[strugglingTarget.p.id] ?? getEffectiveHitterPrimaryPosition(strugglingTarget.p)) as Position;

      if (!isUser) {
        // AI club automatically promotes hot bench challenger to starting lineup
        team.lineupOrder[strugglingTarget.idx] = chal.b.id;
        team.lineupPositions[chal.b.id] = targetPos;
        delete team.lineupPositions[strugglingTarget.p.id];
        team.benchOrder = [
          strugglingTarget.p.id,
          ...team.benchOrder.filter((id) => id !== chal.b.id && id !== strugglingTarget.p.id),
        ];

        chal.b.morale = '만족';
        chal.b.dissatisfaction = Math.max(0, (chal.b.dissatisfaction ?? 20) - 12);
        chal.b.benchIdleGames = 0;

        strugglingTarget.p.dissatisfaction = Math.min(100, (strugglingTarget.p.dissatisfaction ?? 20) + 12);
        if (strugglingTarget.p.dissatisfaction >= 60) strugglingTarget.p.morale = '불만';

        if (!career.newsFeed) career.newsFeed = [];
        career.newsFeed.unshift({
          id: `news-bat-promo-${tid}-${chal.b.id}-${career.gamesPlayed}`,
          season: career.season,
          date,
          category: '타구단소식',
          headline: `[주전 승격] ${KBO_TEAMS[tid].shortName}, 맹타 ${chal.b.name}(${targetPos}) 주전 전격 발탁`,
          body: `후보로 출전해 OPS ${(chal.ops ?? 0.82).toFixed(3)}의 맹타를 휘두른 ${chal.b.name} 선수가 부진한 ${strugglingTarget.p.name} 대신 ${targetPos} 주전 자리를 차지했습니다.`,
          teamId: tid,
        });
      } else {
        // User club: hot bench player gains strong momentum & expects starting chance; publish coaching notice
        chal.b.dissatisfaction = Math.min(100, (chal.b.dissatisfaction ?? 18) + 4);
        const dedupeId = `news-user-bat-comp-${chal.b.id}-${Math.floor(career.gamesPlayed / 12)}`;
        if (!career.newsFeed) career.newsFeed = [];
        if (!career.newsFeed.some((n) => n.id === dedupeId)) {
          career.newsFeed.unshift({
            id: dedupeId,
            season: career.season,
            date,
            category: '구단사건',
            headline: `[주전 경쟁] ${KBO_TEAMS[tid].shortName} 후보 ${chal.b.name}(OPS ${(chal.ops ?? 0.82).toFixed(3)}), ${targetPos} 주전 도전장`,
            body: `교체·로테이션 출전마다 맹활약 중인 ${chal.b.name} 선수가 부진한 ${strugglingTarget.p.name}의 ${targetPos} 주전 자리를 위협하고 있습니다. 라인업 관리에서 주전 승격을 검토해 보세요.`,
            teamId: tid,
          });
        }
      }
      break; // max 1 promotion/report per club per cycle
    }
  }
}
