import { legacyFnv } from '../data/legacyNameSeeds';
import { cloneCareerState } from './cloneCareerState';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  applyReal2027UlsanRosterInPlace,
  buildInitialUlsanWhalesState,
  REAL_2026_SANGMU_PHOENIX_ROSTER,
  SangmuRealPlayerSeed,
  ULSAN_RATING_REVISION,
  ULSAN_REAL_ROSTER_REVISION,
  VERIFIED_SANGMU_BIRTHDATES_BY_KEY,
} from '../data/specialFuturesRosters';
import { calculateKoreanFullAge, getCareerCurrentIsoDate, syncEntityAgeInPlace } from './ageEngine';
import {
  BatterStats,
  CareerSave,
  DraftCandidate,
  DraftState,
  PitcherStats,
  Player,
  TeamId,
  UlsanWhalesPlayer,
} from '../types/kbo';
import { estimateSangmuRegistrationDays, KBO_REGISTRATION_DAYS_PER_SEASON } from '../data/faServiceTime';
import {
  buildBattingProfile,
  buildHiddenTrait,
  buildPitchRepertoire,
  buildPlayerAgent,
  reassignNonConflictingUniformNumber,
} from './deepFranchise';
import { isMilitaryResolved, isMilitaryServing } from './militaryEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import { detachDepartedPlayerFromClubInPlace } from './departedPlayerCleanup';
import { resetPlayerDissatisfactionOnTransferInPlace } from './dissatisfactionEngine';
import { getKboFirstTeamLimits } from './expansionRules';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import { appendPlayerTeamHistoryInPlace, markReleasedPlayerSignedInPlace } from './leagueLifeEngine';
import { ensurePlayerOotpRatingsInPlace, reconcilePlayerOotpRatingsWithOvrPotInPlace } from './ootpRatingsEngine';
import { SeededRng } from './rng';
import { calcERA, calcOPS, emptyBatterStats, emptyPitcherStats } from './stats';
import { recordUlsanSeriesStatsInPlace, rolloverUlsanWhalesRosterInPlace } from './ulsanWhalesSeasonEngine';
import { createVirtualFuturesDepthPlayer } from './virtualPlayerGenerator';

export const ULSAN_SPECIAL_RULES_SUMMARY = {
  openingTransferDate2026: '2026-05-20',
  maxTransfersPerSeason: 5,
  maxForeignPlayers: 6,
  foreignCapUsd: 100_000,
  domesticMinSalaryBillion: 0.3, // 3,000만 원
  transferDeadlineRound: 100, // 7월 31일
  transferDeadlineLabel: '7월 31일',
};

const USD_TO_KRW_BILLION = 1350 / 100_000_000;

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * 현재 게임 내 날짜(YYYY-MM-DD)를 정밀 추정합니다.
 * 2026년 5월 20일 이적 개시 및 7월 31일 마감, 포스트시즌 종료 다음 날 판정에 사용됩니다.
 */
export function getCurrentInGameDate(career: CareerSave): string {
  if (career.phase === 'OFFSEASON') {
    if (career.currentDate && /^\d{4}-\d{2}-\d{2}$/.test(career.currentDate)) {
      return career.currentDate;
    }
    return career.offseasonRolledOverSeason === career.season
      ? `${career.season}-01-15`
      : `${career.season}-11-05`;
  }
  if (career.phase === 'POSTSEASON') {
    if (career.currentDate && /^\d{4}-\d{2}-\d{2}$/.test(career.currentDate)) {
      return career.currentDate;
    }
    return `${career.season}-10-18`;
  }
  const curSeries = career.schedule?.[career.currentSeriesIndex];
  const seriesDate =
    curSeries?.dates?.[curSeries.completedRounds] ??
    curSeries?.dates?.[Math.max(0, (curSeries?.dates?.length ?? 1) - 1)];
  if (seriesDate) {
    return seriesDate;
  }
  const latestGame = career.gamesLedger?.[career.gamesLedger.length - 1];
  if (latestGame?.date) {
    return latestGame.date;
  }
  // Opening day ~ March 28, approx 1.25 calendar days per game
  return addDaysIso(`${career.season}-03-28`, Math.round(career.gamesPlayed * 1.25));
}

function buildSangmuPlayerFromSeed(
  seed: SangmuRealPlayerSeed,
  idx: number,
  referenceIsoDate: string = '2027-01-01'
): Player {
  const id = seed.sourcePlayerId ?? `sangmu-real-${seed.originalTeamId}-${idx + 1}`;
  const verifiedBirthDate =
    seed.birthDate ?? VERIFIED_SANGMU_BIRTHDATES_BY_KEY[`${seed.name}|${seed.originalTeamId}`] ?? null;
  const birthYear = verifiedBirthDate ? Number(verifiedBirthDate.slice(0, 4)) : undefined;
  const computedAge =
    (verifiedBirthDate ? calculateKoreanFullAge(verifiedBirthDate, referenceIsoDate) : null) ??
    seed.age;
  const sangmuRegistrationDays = estimateSangmuRegistrationDays(seed.ability, seed.enlistedSeason);
  const player: Player = {
    id,
    originType: 'real',
    name: seed.name,
    teamId: seed.originalTeamId,
    category: '국내',
    role: seed.role,
    position: seed.position,
    pitchRole: seed.pitchRole,
    age: computedAge,
    birthYear,
    birthDate: verifiedBirthDate,
    heightCm: null,
    weightKg: null,
    bats: null,
    throws: null,
    school: null,
    ability: seed.ability,
    potential: seed.potential,
    abilityStatus: '확정',
    form: 0,
    fatigue: 8,
    lastPitchedRound: -10,
    consecutiveAppearances: 0,
    rosterTier: '대기',
    gameDayActive: false,
    contract: {
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      annualSalary: 0.33,
      signingBonus: 0,
      totalValue: 0.33,
      note: `상무 피닉스 복무 중 (${seed.dischargeLabel} · 원소속 ${KBO_TEAMS[seed.originalTeamId].shortName})`,
      startSeason: seed.enlistedSeason,
      endSeason: seed.returnSeason,
    },
    injury: null,
    morale: '만족',
    trainingFocus: seed.role === '투수' ? '구위' : '타격',
    serviceYears: Math.floor(sangmuRegistrationDays / KBO_REGISTRATION_DAYS_PER_SEASON),
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: seed.role === '투수' ? emptyPitcherStats() : emptyBatterStats(),
    postseasonStats: seed.role === '투수' ? emptyPitcherStats() : emptyBatterStats(),
    futuresStats: { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 },
    militaryStatus: '복무 중',
    militaryNote: seed.note,
    militaryEnlistDate: seed.enlistDate,
    militaryDischargeDate: seed.dischargeDate,
    militaryEnlistedSeason: seed.enlistedSeason,
    militaryEnlistedRound: 0,
    militaryReturnSeason: seed.returnSeason,
    militaryReturnRound: seed.returnRound,
    dataVerification: {
      militarySource: '국군체육부대(상무) 공식 최종 합격 발표',
    },
    nationality: '한국',
    uniformNumber: seed.uniformNumber,
    registrationDays: sangmuRegistrationDays,
  };
  if (player.role === '투수') {
    player.pitchRepertoire = buildPitchRepertoire(player);
  } else {
    player.battingProfile = buildBattingProfile(player);
  }
  player.hiddenTrait = buildHiddenTrait(player);
  player.agent = buildPlayerAgent(player);
  ensurePlayerOotpRatingsInPlace(player);
  return player;
}

/**
 * 상무 피닉스 현실 선수단(전역 시 원소속팀 복귀)과 울산 웨일즈 현실 선수단을 초기화합니다.
 * 이미 존재하는 동일 이름·동일 원소속 선수는 중복 생성하지 않고 상무복무 상태로 전환합니다.
 */
function findDuplicateActiveKboPlayerForUlsan(
  career: CareerSave,
  up: UlsanWhalesPlayer
): Player | undefined {
  const upBirthYear = up.birthYear ?? career.season - up.age;
  return Object.values(career.players).find((p) => {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') {
      return false;
    }
    if (p.name !== up.name) return false;
    if (up.birthDate && p.birthDate) {
      return p.birthDate === up.birthDate;
    }
    const pBirthYear = p.birthYear ?? career.season - p.age;
    return Math.abs(pBirthYear - upBirthYear) <= 1;
  });
}

export function ensureSpecialFuturesRosters(career: CareerSave): void {
  // 1) 울산 웨일즈 현실 선수단 및 특별 규정 상태 보장 (이미 KBO 현역에 존재하는 실존 중복 선수 제거)
  if (!career.ulsanWhales) {
    career.ulsanWhales = buildInitialUlsanWhalesState();
  }
  // 이름이 같은 선수가 있을 때만 상세 비교 (경기 진행마다 전 선수 반복 탐색 방지)
  const playerNames = new Set(Object.values(career.players).map((p) => p.name));
  career.ulsanWhales.roster = career.ulsanWhales.roster.filter(
    (up) => up.transferredToTeamId || !playerNames.has(up.name) || !findDuplicateActiveKboPlayerForUlsan(career, up)
  );

  // 2) 상무 피닉스 2026 현실 선수단 1회 시딩 (전역 후 재입대 방지)
  if (!career.hasSeededSangmuRoster) {
    const allPlayers = Object.values(career.players);
    const affectedFuturesTeams = new Set<TeamId>();
    const affectedDevTeams = new Set<TeamId>();

    REAL_2026_SANGMU_PHOENIX_ROSTER.forEach((seed, idx) => {
      // 이미 전역 시즌이 지난 기수는 복무 시딩 제외 (전역 완료자 재입대 방지)
      if (seed.returnSeason < career.season) return;

      // 1순위: 고유 sourcePlayerId 매칭 (동명이인 충돌 완전 차단), 2순위: (이름 + 원소속팀 + 투타 역할)
      const existing =
        (seed.sourcePlayerId ? career.players[seed.sourcePlayerId] : undefined) ??
        allPlayers.find(
          (p) =>
            p.name === seed.name &&
            p.teamId === seed.originalTeamId &&
            p.role === seed.role &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적'
        );

      if (existing) {
        // 이미 군필/예술·체육요원/면제이거나 게임 내에서 병역 변동된 선수는 절대 덮어쓰지 않음
        if (existing.militaryChangedInGame || isMilitaryResolved(existing.militaryStatus)) {
          return;
        }
        const tState = career.teams[seed.originalTeamId];
        const wasFutures = existing.rosterTier === '2군';
        const wasDev = existing.rosterTier === '육성';
        existing.militaryStatus = '복무 중';
        existing.militaryNote = seed.note;
        existing.militaryEnlistDate = seed.enlistDate;
        existing.militaryDischargeDate = seed.dischargeDate;
        existing.militaryEnlistedSeason = seed.enlistedSeason;
        existing.militaryEnlistedRound = 0;
        existing.militaryReturnSeason = seed.returnSeason;
        existing.militaryReturnRound = seed.returnRound;
        existing.rosterTier = '대기';
        existing.gameDayActive = false;
        if (!existing.futuresStats) {
          existing.futuresStats = { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 };
        }
        if (tState) {
          const wasInLineup = tState.lineupOrder.includes(existing.id);
          tState.lineupOrder = tState.lineupOrder.filter((id) => id !== existing.id);
          tState.rotationOrder = tState.rotationOrder.filter((id) => id !== existing.id);
          tState.benchOrder = tState.benchOrder.filter((id) => id !== existing.id);
          tState.bullpenOrder = tState.bullpenOrder.filter((id) => id !== existing.id);
          if (tState.lineupPositions) delete tState.lineupPositions[existing.id];
          if (tState.leadership) {
            if (tState.leadership.captainPlayerId === existing.id) tState.leadership.captainPlayerId = null;
            if (tState.leadership.actingCaptainPlayerId === existing.id) {
              tState.leadership.actingCaptainPlayerId = null;
              tState.leadership.actingCaptainReason = undefined;
            }
          }
          if (wasInLineup) {
            reconcileTeamLineupPositionsInPlace(career, seed.originalTeamId);
          }
        }
        if (wasFutures) affectedFuturesTeams.add(seed.originalTeamId);
        if (wasDev) affectedDevTeams.add(seed.originalTeamId);
      } else {
        const created = buildSangmuPlayerFromSeed(seed, idx, getCareerCurrentIsoDate(career));
        career.players[created.id] = created;
      }
    });

    // 상무 입대로 2군 인원이 10명 미만으로 줄어든 구단은 가상 선수 생성기로 보충 (실존 데이터와 로직 분리)
    let backupSeq = 0;
    for (const tid of affectedFuturesTeams) {
      let futuresCount = Object.values(career.players).filter(
        (p) => p.teamId === tid && p.rosterTier === '2군' && !isMilitaryServing(p.militaryStatus)
      ).length;
      while (futuresCount < 10) {
        const isPitcher = futuresCount % 2 === 0;
        backupSeq += 1;
        const depthPlayer = createVirtualFuturesDepthPlayer({
          teamId: tid,
          season: career.season,
          seq: backupSeq,
          isPitcher,
          tier: '2군',
        });
        career.players[depthPlayer.id] = depthPlayer;
        reassignNonConflictingUniformNumber(career, depthPlayer, tid);
        futuresCount += 1;
      }
    }

    // 상무 입대로 육성선수가 4명 미만으로 줄어든 구단은 가상 육성선수 생성기로 보충
    let devSeq = 0;
    for (const tid of affectedDevTeams) {
      let devCount = Object.values(career.players).filter(
        (p) => p.teamId === tid && p.rosterTier === '육성' && !isMilitaryServing(p.militaryStatus)
      ).length;
      while (devCount < 4) {
        const isPitcher = devCount % 2 === 0;
        devSeq += 1;
        const devPlayer = createVirtualFuturesDepthPlayer({
          teamId: tid,
          season: career.season,
          seq: devSeq,
          isPitcher,
          tier: '육성',
        });
        career.players[devPlayer.id] = devPlayer;
        reassignNonConflictingUniformNumber(career, devPlayer, tid);
        devCount += 1;
      }
    }

    career.hasSeededSangmuRoster = true;
  }
}

export interface UlsanTransferWindowStatus {
  isOpen: boolean;
  currentDate: string;
  reason: string;
  remainingTransfers: number;
  usedTransfers: number;
  maxTransfers: number;
}

/**
 * 울산 웨일즈 특별 이적 가능 기간 및 인원 한도 판정
 * - 2026년 5월 20일부터 이적 가능
 * - 원칙적으로 포스트시즌 종료 다음 날(오프시즌)부터 다음 해 7월 31일(R100)까지
 * - 한 시즌 최대 5명 이적 가능
 */
export function getUlsanTransferWindowStatus(career: CareerSave): UlsanTransferWindowStatus {
  const uw = career.ulsanWhales ?? buildInitialUlsanWhalesState();
  const currentDate = getCurrentInGameDate(career);
  const cycleSeason = getUlsanTransferCycleSeason(career);
  const historyUsedForCycle = (uw.transferHistory ?? []).filter(
    (h) => h.method === '시즌이적' && h.season === cycleSeason
  ).length;
  const used =
    cycleSeason !== career.season
      ? historyUsedForCycle
      : Math.max(uw.seasonTransfersUsed, historyUsedForCycle);
  const max = uw.maxTransfersPerSeason;
  const remaining = Math.max(0, max - used);

  if (used >= max) {
    return {
      isOpen: false,
      currentDate,
      reason: `울산 웨일즈 한 시즌 최대 이적 인원(${max}명)이 모두 소진되었습니다.`,
      remainingTransfers: 0,
      usedTransfers: used,
      maxTransfers: max,
    };
  }

  if (career.phase === 'POSTSEASON') {
    return {
      isOpen: false,
      currentDate,
      reason: '포스트시즌 기간에는 이적이 불가합니다. 포스트시즌 종료 다음 날부터 이적 가능합니다.',
      remainingTransfers: remaining,
      usedTransfers: used,
      maxTransfers: max,
    };
  }

  if (career.phase === 'OFFSEASON') {
    return {
      isOpen: true,
      currentDate,
      reason: `오프시즌 이적 가능 기간 (포스트시즌 종료 익일 ~ 차기 시즌 7월 31일 · 잔여 ${remaining}/${max}명)`,
      remainingTransfers: remaining,
      usedTransfers: used,
      maxTransfers: max,
    };
  }

  // Regular season / Intro / Staff / Draft
  if (career.season === 2026 && currentDate < ULSAN_SPECIAL_RULES_SUMMARY.openingTransferDate2026) {
    return {
      isOpen: false,
      currentDate,
      reason: `울산 웨일즈 특별 규정에 따라 2026년 5월 20일부터 이적 가능합니다 (현재 ${currentDate}).`,
      remainingTransfers: remaining,
      usedTransfers: used,
      maxTransfers: max,
    };
  }

  const deadlineDate = `${career.season}-07-31`;
  if (currentDate > deadlineDate) {
    return {
      isOpen: false,
      currentDate,
      reason: `울산 웨일즈 시즌 중 이적 마감(7월 31일)이 경과했습니다. 포스트시즌 종료 다음 날부터 다시 이적 가능합니다.`,
      remainingTransfers: remaining,
      usedTransfers: used,
      maxTransfers: max,
    };
  }

  return {
    isOpen: true,
    currentDate,
    reason: `이적 가능 기간 진행 중 (~${career.season}-07-31 마감 · 잔여 ${remaining}/${max}명)`,
    remainingTransfers: remaining,
    usedTransfers: used,
    maxTransfers: max,
  };
}

export interface UlsanPlayerTransferCheck {
  eligible: boolean;
  requiresDraft: boolean;
  maxTransferFeeBillion: number;
  reason: string;
}

/**
 * 울산 웨일즈 개별 선수의 KBO 10개 회원 구단 이적(양도) 자격 검증
 */
export function evaluateUlsanTransferEligibility(
  career: CareerSave,
  ulsanPlayerId: string,
  acquiringTeamId: TeamId = career.playerTeamId,
  offeredFeeOverride?: number
): UlsanPlayerTransferCheck {
  const uw = career.ulsanWhales ?? buildInitialUlsanWhalesState();
  const up = uw.roster.find((p) => p.id === ulsanPlayerId);
  if (!up) {
    return { eligible: false, requiresDraft: false, maxTransferFeeBillion: 0, reason: '선수를 찾을 수 없습니다.' };
  }
  if (up.transferredToTeamId) {
    return {
      eligible: false,
      requiresDraft: false,
      maxTransferFeeBillion: 0,
      reason: `이미 ${KBO_TEAMS[up.transferredToTeamId].shortName}(으)로 이적 완료된 선수입니다.`,
    };
  }
  const dupActive = findDuplicateActiveKboPlayerForUlsan(career, up);
  if (dupActive) {
    return {
      eligible: false,
      requiresDraft: false,
      maxTransferFeeBillion: 0,
      reason: `${up.name} 선수는 이미 ${KBO_TEAMS[dupActive.teamId].shortName} 로스터에 등록되어 있어 중복 영입할 수 없습니다.`,
    };
  }

  // 이적료는 해당 선수의 연봉을 초과할 수 없음
  const maxFeeBillion = up.isForeign
    ? Number(((Math.min(up.totalCapUsd ?? 100_000, uw.foreignCapUsd) * USD_TO_KRW_BILLION)).toFixed(2))
    : Number(Math.max(uw.domesticMinSalaryBillion, up.salaryKrwBillion).toFixed(2));

  // 드래프트 참가 이력이 없는 국내 선수는 KBO 신인 드래프트를 거쳐야 이적 가능
  if (!up.isForeign && !up.hasKboDraftHistory) {
    return {
      eligible: false,
      requiresDraft: true,
      maxTransferFeeBillion: maxFeeBillion,
      reason: 'KBO 드래프트 미참가 국내 선수는 시즌 중 직접 이적이 불가하며, KBO 신인 드래프트 절차를 거쳐야 이적할 수 있습니다.',
    };
  }

  // 이적 가능 기간 및 시즌 최대 5명 한도 검증
  const winStatus = getUlsanTransferWindowStatus(career);
  if (!winStatus.isOpen) {
    return {
      eligible: false,
      requiresDraft: false,
      maxTransferFeeBillion: maxFeeBillion,
      reason: winStatus.reason,
    };
  }

  // 외국인 선수 영입 시 KBO 회원 구단 외국인(3명)/아시아쿼터(1명) 한도 체크
  if (up.isForeign) {
    const isAsiaNat = ['일본', '대만', '호주'].includes(up.nationality);
    const activeForeigns = Object.values(career.players).filter(
      (p) =>
        p.teamId === acquiringTeamId &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보'
    );
    const regCount = activeForeigns.filter((p) => p.category === '외국인').length;
    const asiaCount = activeForeigns.filter((p) => p.category === '아시아쿼터').length;
    const asiaQuotaLimit = Math.max(
      1,
      ...(career.activeKboRules ?? []).map((r) => r.asiaQuotaLimit ?? 1)
    );
    if (isAsiaNat) {
      if (asiaCount >= asiaQuotaLimit && regCount >= 3) {
        return {
          eligible: false,
          requiresDraft: false,
          maxTransferFeeBillion: maxFeeBillion,
          reason: `${KBO_TEAMS[acquiringTeamId].shortName}의 아시아쿼터(${asiaQuotaLimit}명) 및 외국인(3명) 슬롯이 모두 가득 찼습니다.`,
        };
      }
    } else if (regCount >= 3) {
      return {
        eligible: false,
        requiresDraft: false,
        maxTransferFeeBillion: maxFeeBillion,
        reason: `${KBO_TEAMS[acquiringTeamId].shortName}의 외국인 보유 한도(3명)가 가득 찼습니다. 기존 외국인 해지 후 영입 가능합니다.`,
      };
    }
  }

  if (acquiringTeamId === career.playerTeamId && career.finances.cashBalanceBillion !== null) {
    const cash = career.finances.cashBalanceBillion;
    const requiredFee = offeredFeeOverride !== undefined ? offeredFeeOverride : maxFeeBillion;
    if (cash < requiredFee) {
      return {
        eligible: false,
        requiresDraft: false,
        maxTransferFeeBillion: maxFeeBillion,
        reason: `보유 자금(${cash.toFixed(2)}억)이 이적료(${requiredFee.toFixed(2)}억)보다 부족합니다.`,
      };
    }
  }

  return {
    eligible: true,
    requiresDraft: false,
    maxTransferFeeBillion: maxFeeBillion,
    reason: `이적 가능 · 최대 이적료 ${maxFeeBillion.toFixed(2)}억 원 (연봉 상한 이내)`,
  };
}

/** '우투좌타' 같은 실제 투타 표기를 선수 데이터 형식으로 변환 (우사·우언은 우투로 처리) */
function parseUlsanHandedness(handedness: string | undefined): { throws?: 'L' | 'R'; bats?: 'L' | 'R' | 'S' } {
  if (!handedness) return {};
  return {
    throws: handedness.startsWith('좌') ? 'L' : 'R',
    bats: handedness.endsWith('양타') ? 'S' : handedness.endsWith('좌타') ? 'L' : 'R',
  };
}

const ULSAN_DRAFT_SCHOOL = '울산 웨일즈 (드래프트 참가)';

function getUlsanUndraftedPlayers(career: CareerSave): UlsanWhalesPlayer[] {
  return (career.ulsanWhales?.roster ?? []).filter(
    (p) => !p.isForeign && !p.hasKboDraftHistory && !p.transferredToTeamId
  );
}

/**
 * 울산 웨일즈 현실 선수단 개정분을 기존 세이브에 1회 반영합니다.
 * - 2027 시즌: 실제 명단으로 교체 (이적 기록·퓨처스 기록 보존) / 이후 시즌: 남아 있는 선수의 프로필만 정정
 * - 이미 KBO 구단으로 이적·지명된 울산 출신 선수는 생년월일·체격만 정정 (에디터 수정 선수 제외)
 * - 아직 지명이 시작되지 않은 드래프트 풀의 울산 후보도 새 명단과 맞춤
 */
export function applyUlsanRealRosterRevisionInPlace(career: CareerSave): void {
  const uw = career.ulsanWhales;
  if (!uw || (uw.realRosterRevision ?? 1) >= ULSAN_REAL_ROSTER_REVISION) return;
  const iso = getCareerCurrentIsoDate(career);
  if (career.season === 2027) applyReal2027UlsanRosterInPlace(uw);

  const real = buildInitialUlsanWhalesState().roster;
  const realById = new Map(real.map((p) => [p.id, p]));
  for (const p of uw.roster) {
    const r = realById.get(p.id);
    if (!r) continue;
    p.name = r.name;
    p.birthDate = r.birthDate;
    p.birthYear = r.birthYear;
    p.handedness = r.handedness;
    p.heightCm = r.heightCm;
    p.weightKg = r.weightKg;
    p.previousClub = r.previousClub;
    p.hasKboDraftHistory = r.hasKboDraftHistory;
    p.isOverseasUnentered = r.isOverseasUnentered;
    p.scoutingNote = r.scoutingNote;
    if (!p.transferredToTeamId) syncEntityAgeInPlace(p, iso);
  }
  for (const tx of uw.transferHistory ?? []) {
    tx.playerName = realById.get(tx.playerId)?.name ?? tx.playerName;
  }

  const fromUlsan = [...Object.values(career.players), ...(career.pendingDraftedRookies ?? []).map((e) => e.player)];
  for (const p of fromUlsan) {
    if (career.editorOriginals?.players?.[p.id]) continue;
    const r = p.id.startsWith('kbo-from-ulsan-')
      ? real.find((x) => p.id.startsWith(`kbo-from-ulsan-${x.id}-`))
      : (p.rookieInfo?.school ?? '').startsWith('울산 웨일즈')
      ? real.find((x) => x.name === p.name)
      : undefined;
    if (!r) continue;
    p.name = r.name;
    p.birthDate = r.birthDate;
    p.birthYear = r.birthYear;
    p.heightCm = r.heightCm;
    p.weightKg = r.weightKg;
    if (p.rosterTier !== '은퇴') syncEntityAgeInPlace(p, iso);
  }

  ensureSpecialFuturesRosters(career);

  const ds = career.draftState;
  if (ds?.candidates) {
    const undraftedByName = new Map(getUlsanUndraftedPlayers(career).map((p) => [p.name, p]));
    const notStarted = !ds.completed && (ds.picks?.length ?? 0) === 0;
    if (notStarted) {
      ds.candidates = ds.candidates.filter(
        (c) => c.school !== ULSAN_DRAFT_SCHOOL || c.draftedBy || undraftedByName.has(c.name)
      );
    }
    for (const c of ds.candidates) {
      const r = c.school === ULSAN_DRAFT_SCHOOL && !c.draftedBy ? undraftedByName.get(c.name) : undefined;
      if (!r) continue;
      Object.assign(c, buildUlsanDraftBio(career, r));
      c.potential = r.potential;
      c.scoutGrade = getUlsanScoutGrade(r.potential);
    }
    if (notStarted) injectUndraftedUlsanPlayersIntoDraft(career, ds);
  }
  uw.realRosterRevision = ULSAN_REAL_ROSTER_REVISION;
}

/**
 * 실제 2026 퓨처스 성적 기준 능력치를 기존 세이브에 1회 반영합니다.
 * - 2027 시즌 세이브의 울산 소속 선수만 대상 (이후 시즌은 게임 안에서 성장한 값이므로 유지, KBO 이적 선수도 유지)
 */
export function applyUlsanRatingRevisionInPlace(career: CareerSave): void {
  const uw = career.ulsanWhales;
  if (!uw || (uw.ratingRevision ?? 0) >= ULSAN_RATING_REVISION) return;
  uw.ratingRevision = ULSAN_RATING_REVISION;
  if (career.season !== 2027) return;
  const realById = new Map(buildInitialUlsanWhalesState().roster.map((p) => [p.id, p]));
  for (const p of uw.roster) {
    const r = realById.get(p.id);
    if (!r || p.transferredToTeamId) continue;
    const { ability, potential, position, pitchRole, scoutingNote } = r;
    Object.assign(p, { ability, potential, position, pitchRole, scoutingNote });
  }
  // 아직 지명되지 않은 드래프트 후보도 같은 능력치로 맞춤
  const ds = career.draftState;
  if (!ds || ds.completed) return;
  const undrafted = new Map(getUlsanUndraftedPlayers(career).map((p) => [p.name, p]));
  for (const c of ds.candidates ?? []) {
    const r = c.school === ULSAN_DRAFT_SCHOOL && !c.draftedBy ? undrafted.get(c.name) : undefined;
    if (!r) continue;
    if (typeof c.scoutedAbility === 'number') c.scoutedAbility = Math.max(35, c.scoutedAbility + r.ability - c.ability);
    c.ability = r.ability;
    c.potential = r.potential;
    c.position = r.position;
    c.scoutGrade = getUlsanScoutGrade(r.potential);
  }
}

function getUlsanScoutGrade(potential: number): DraftCandidate['scoutGrade'] {
  return potential >= 81 ? 'A' : potential >= 78 ? 'B+' : 'B';
}

function buildUlsanDraftBio(
  career: CareerSave,
  up: UlsanWhalesPlayer
): Pick<DraftCandidate, 'age' | 'birthYear' | 'birthDate' | 'bats' | 'throws' | 'heightCm' | 'weightKg'> {
  const birthYear = up.birthYear ?? career.season - up.age;
  return {
    age: up.age,
    birthYear,
    birthDate: up.birthDate ?? `${birthYear}-06-15`,
    ...parseUlsanHandedness(up.handedness),
    heightCm: up.heightCm,
    weightKg: up.weightKg,
  };
}

function getUlsanTransferCycleSeason(career: CareerSave): number {
  return career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
    ? career.season + 1
    : career.season;
}

function buildKboPlayerFromUlsan(
  career: CareerSave,
  up: UlsanWhalesPlayer,
  toTeamId: TeamId,
  transferFeeBillion: number,
  method: '시즌이적' | '신인드래프트'
): Player {
  const contractSeason = getUlsanTransferCycleSeason(career);
  const isAsiaNat = up.isForeign && ['일본', '대만', '호주'].includes(up.nationality);
  const existingAsia = Object.values(career.players).filter(
    (p) =>
      p.teamId === toTeamId &&
      p.category === '아시아쿼터' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
  ).length;
  const asiaQuotaLimit = Math.max(
    1,
    ...(career.activeKboRules ?? []).map((r) => r.asiaQuotaLimit ?? 1)
  );
  const category: Player['category'] = !up.isForeign
    ? '국내'
    : isAsiaNat && existingAsia < asiaQuotaLimit
    ? '아시아쿼터'
    : '외국인';

  // KBO 방출 후 울산에서 뛰던 선수는 새 선수로 만들지 않고 원본 기록을 이어받아 복귀
  const source = up.sourcePlayerId ? career.players[up.sourcePlayerId] : undefined;
  const returning = source?.rosterTier === '제외후보' ? source : undefined;
  const id = returning?.id ?? `kbo-from-ulsan-${up.id}-${career.season}`;
  const annualUsd = up.totalCapUsd ?? 90_000;
  const domesticMinSal = contractSeason >= 2027 ? 0.33 : 0.3;
  const annualKrw = Math.max(domesticMinSal, up.salaryKrwBillion);

  const player: Player = {
    id,
    name: up.name,
    teamId: toTeamId,
    category,
    role: up.role,
    position: up.position,
    pitchRole: up.pitchRole,
    age: up.age,
    birthYear: up.birthYear ?? career.season - up.age,
    birthDate: up.birthDate ?? `${(up.birthYear ?? career.season - up.age)}-06-15`,
    ...parseUlsanHandedness(up.handedness),
    heightCm: up.heightCm,
    weightKg: up.weightKg,
    ability: up.ability,
    potential: up.potential,
    abilityStatus: '확정',
    form: 1,
    fatigue: 10,
    lastPitchedRound: -5,
    consecutiveAppearances: 0,
    rosterTier: '2군',
    gameDayActive: false,
    contract:
      category === '국내'
        ? {
            status: '확정',
            currency: 'KRW',
            years: 1,
            yearsRemaining: 1,
            annualSalary: annualKrw,
            signingBonus: 0,
            totalValue: annualKrw,
            note: `울산 웨일즈 ${method} 영입 (이적료 ${transferFeeBillion.toFixed(2)}억)`,
            startSeason: contractSeason,
            endSeason: contractSeason,
          }
        : {
            status: '확정',
            currency: 'USD',
            years: 1,
            yearsRemaining: 1,
            annualSalary: annualUsd,
            signingBonus: 0,
            totalValue: annualUsd,
            note: `울산 웨일즈 외국인 양도 영입 (상한 $10만 규정 · 이적료 ${transferFeeBillion.toFixed(2)}억)`,
            startSeason: contractSeason,
            endSeason: contractSeason,
          },
    injury: null,
    morale: '만족',
    trainingFocus: up.role === '투수' ? '구위' : '타격',
    serviceYears: up.hasKboDraftHistory ? Math.max(0, Math.min(8, up.age - 22)) : 0,
    clubTenureSeasons: 1,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: career.gamesPlayed,
    stats: up.role === '투수' ? emptyPitcherStats() : emptyBatterStats(),
    postseasonStats: up.role === '투수' ? emptyPitcherStats() : emptyBatterStats(),
    futuresStats: up.futuresStats
      ? { ...up.futuresStats }
      : { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 },
    militaryStatus: category === '국내' ? (up.age >= 26 ? '군필' : '미필') : undefined,
    nationality: up.nationality,
    previousLeagueClub: `울산 웨일즈 · ${up.previousClub}`,
    uniformNumber: up.uniformNumber,
    acquiredRound: career.gamesPlayed,
    acquiredSeason: contractSeason,
    registrationDays: up.hasKboDraftHistory ? Math.max(0, (up.age - 23) * 40) : 0,
    acquisitionInfo: {
      type: category === '국내' ? (method === '신인드래프트' ? '드래프트' : 'FA/트레이드') : category,
      label:
        method === '신인드래프트'
          ? `${contractSeason} KBO 신인드래프트 (울산 웨일즈 출신)`
          : `${contractSeason} 울산 웨일즈 양도 영입`,
    },
  };

  if (returning) {
    const { serviceYears, registrationDays, militaryStatus, acquisitionInfo, birthDate, birthYear } = returning;
    const restored: Player = {
      ...returning,
      ...player,
      serviceYears,
      registrationDays,
      militaryStatus,
      acquisitionInfo,
      birthDate,
      birthYear,
      formerTeamId: undefined,
      releaseDate: undefined,
      releaseNote: undefined,
      releasedAfter2026: undefined,
    };
    appendPlayerTeamHistoryInPlace(restored, toTeamId, contractSeason, '울산 웨일즈에서 KBO 복귀', {
      transferDate: getCurrentInGameDate(career),
      fromTeamId: returning.teamId,
    });
    reconcilePlayerOotpRatingsWithOvrPotInPlace(restored);
    markReleasedPlayerSignedInPlace(career, restored.id, toTeamId, '울산 웨일즈 양도 영입으로 KBO 복귀');
    return restored;
  }
  if (player.role === '투수') {
    player.pitchRepertoire = buildPitchRepertoire(player);
  } else {
    player.battingProfile = buildBattingProfile(player);
  }
  player.hiddenTrait = buildHiddenTrait(player);
  player.agent = buildPlayerAgent(player);
  ensurePlayerOotpRatingsInPlace(player);
  return player;
}

/** 2026-27 오프시즌에 실제로 발표된 울산 웨일즈 → KBO 구단 이적 (이적료 비공개) */
const REAL_2027_ULSAN_KBO_TRANSFERS: readonly {
  ulsanId: string;
  toTeamId: TeamId;
  annualSalary: number;
  /** 1군 등록 이력 추정 (연차·등록일수) */
  serviceYears: number;
  registrationDays: number;
  date: string;
}[] = [
  {
    ulsanId: 'ulsan-park-sungwoong',
    toTeamId: 'KT',
    annualSalary: 0.4,
    serviceYears: 1,
    registrationDays: 200,
    date: '2026-12-21',
  },
];

/** 실제 발표된 울산 → KBO 이적을 새 게임과 개막 전 세이브에 1회 반영 (이미 이적한 선수는 유지) */
export function applyReal2027UlsanKboTransfersInPlace(career: CareerSave): void {
  const uw = career.ulsanWhales;
  if (!uw || career.season !== 2027 || career.gamesPlayed > 0) return;
  for (const spec of REAL_2027_ULSAN_KBO_TRANSFERS) {
    const up = uw.roster.find((p) => p.id === spec.ulsanId);
    if (!up || up.transferredToTeamId) continue;
    const player = buildKboPlayerFromUlsan(career, up, spec.toTeamId, 0, '시즌이적');
    if (career.players[player.id]) continue;
    const note = `울산 웨일즈에서 ${KBO_TEAMS[spec.toTeamId].shortName} 이적 (${spec.date} 발표 · 연봉 4,000만 원 · 이적료 비공개)`;
    player.contract = { ...player.contract, annualSalary: spec.annualSalary, totalValue: spec.annualSalary, note };
    const officialCount = Object.values(career.players).filter(
      (p) =>
        p.teamId === spec.toTeamId &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !isMilitaryServing(p.militaryStatus)
    ).length;
    if (officialCount >= 68) player.rosterTier = '육성';
    player.serviceYears = spec.serviceYears;
    player.registrationDays = spec.registrationDays;
    career.players[player.id] = player;
    reassignNonConflictingUniformNumber(career, player, spec.toTeamId);
    up.transferredToTeamId = spec.toTeamId;
    up.transferredSeason = 2027;
    up.transferredDate = spec.date;
    uw.transferHistory = [
      {
        id: `uw-tx-real-${up.id}`,
        season: 2026, // 게임 시작 전 이적이라 2027 시즌 이적 한도(5명)에서 빼지 않음
        date: spec.date,
        playerId: up.id,
        playerName: up.name,
        position: up.position,
        isForeign: up.isForeign,
        toTeamId: spec.toTeamId,
        transferFeeBillion: 0,
        method: '시즌이적',
      },
      ...(uw.transferHistory ?? []),
    ];
  }
}

/**
 * 울산 웨일즈 선수를 KBO 회원 구단(사용자 구단)으로 이적(양도) 영입합니다.
 * - 이적료는 해당 선수의 연봉을 초과할 수 없음 (초과 시 자동 검증 차단)
 * - 시즌 최대 5명, 2026-05-20 이후 / 포스트시즌 종료 다음 날 ~ 7월 31일 엄격 적용
 */
export function transferPlayerFromUlsanWhales(
  career: CareerSave,
  ulsanPlayerId: string,
  offeredTransferFeeBillion?: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave; player: Player; transferFeeBillion: number } {
  const backupSnapshot: CareerSave = career;
  const next: CareerSave = cloneCareerState(career);
  ensureSpecialFuturesRosters(next);

  const check = evaluateUlsanTransferEligibility(
    next,
    ulsanPlayerId,
    next.playerTeamId,
    offeredTransferFeeBillion !== undefined ? Number(offeredTransferFeeBillion.toFixed(2)) : undefined
  );
  if (!check.eligible) {
    throw new Error(check.reason);
  }

  const uw = next.ulsanWhales!;
  const up = uw.roster.find((p) => p.id === ulsanPlayerId)!;
  const fee =
    offeredTransferFeeBillion !== undefined
      ? Number(offeredTransferFeeBillion.toFixed(2))
      : check.maxTransferFeeBillion;

  if (!Number.isFinite(fee) || fee < 0) {
    throw new Error('이적료는 0억 원 이상의 유효한 숫자여야 합니다.');
  }
  if (fee > check.maxTransferFeeBillion + 0.001) {
    throw new Error(
      `울산 웨일즈 특별 규정에 따라 이적료(${fee.toFixed(2)}억)는 해당 선수의 연봉(${check.maxTransferFeeBillion.toFixed(2)}억)을 초과할 수 없습니다.`
    );
  }

  if (next.finances.cashBalanceBillion !== null && next.finances.cashBalanceBillion < fee) {
    throw new Error(
      `보유 자금(${next.finances.cashBalanceBillion.toFixed(2)}억)이 이적료(${fee.toFixed(2)}억)보다 부족합니다.`
    );
  }

  const dateStr = getCurrentInGameDate(next);
  const newPlayer = buildKboPlayerFromUlsan(next, up, next.playerTeamId, fee, '시즌이적');
  next.players[newPlayer.id] = newPlayer;
  reassignNonConflictingUniformNumber(next, newPlayer, next.playerTeamId);

  // Mark transferred in Ulsan Whales
  const transferCycleSeason = getUlsanTransferCycleSeason(next);
  up.transferredToTeamId = next.playerTeamId;
  up.transferredSeason = transferCycleSeason;
  up.transferredDate = dateStr;
  uw.transferHistory.unshift({
    id: `uw-tx-${Date.now()}-${up.id}`,
    season: transferCycleSeason,
    date: dateStr,
    playerId: up.id,
    playerName: up.name,
    position: up.position,
    isForeign: up.isForeign,
    toTeamId: next.playerTeamId,
    transferFeeBillion: fee,
    method: '시즌이적',
  });
  uw.seasonTransfersUsed = uw.transferHistory.filter(
    (h) => h.method === '시즌이적' && h.season === transferCycleSeason
  ).length;

  // Deduct transfer fee from club cash (preserve null cashBalanceBillion invariant; avoid double-counting seasonExpenseBillion on later settlement)
  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - fee).toFixed(2));
    next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + fee).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + fee).toFixed(2));
  } else if (fee > 0) {
    next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + fee).toFixed(2));
    if (!next.finances.obligations) next.finances.obligations = [];
    next.finances.obligations.unshift({
      id: `obl-ulsan-${Date.now()}-${up.id}`,
      label: `울산 웨일즈 양도 이적료 (${up.name})`,
      currency: 'KRW',
      amount: fee,
      paidAmount: 0,
    });
  }

  next.transactionLogs.unshift({
    id: `tx-ulsan-${Date.now()}`,
    date: dateStr,
    type: '계약',
    teamId: next.playerTeamId,
    summary: `울산 웨일즈 양도 영입: ${up.name} (${up.position}${up.isForeign ? ` · ${up.nationality}` : ''}) · 이적료 ${fee.toFixed(2)}억 원 (시즌 ${uw.seasonTransfersUsed}/${uw.maxTransfersPerSeason}명)`,
  });

  recordLeagueAcquisitionInPlace(
    next,
    {
      dedupeKey: `ulsan-transfer-${transferCycleSeason}-${up.id}-${next.playerTeamId}`,
      season: transferCycleSeason,
      date: dateStr,
      category: newPlayer.category === '국내' ? '방출선수 영입' : '외국인·아시아쿼터',
      playerId: newPlayer.id,
      playerName: newPlayer.name,
      position: newPlayer.position,
      previousTeamLabel: '울산 웨일즈',
      acquiringTeamId: next.playerTeamId,
      contractAmountLabel:
        newPlayer.category === '국내'
          ? `이적료 ${fee.toFixed(2)}억 / 연봉 ${newPlayer.contract.annualSalary.toFixed(2)}억`
          : `이적료 ${fee.toFixed(2)}억 / $${Math.round(newPlayer.contract.annualSalary).toLocaleString()}`,
      note: '울산 웨일즈 양도 영입',
    },
    { pushNewsAlert: false }
  );

  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-ulsan-tx-${Date.now()}-${up.id}`,
    date: dateStr,
    season: transferCycleSeason,
    category: '이적·계약',
    headline: `[울산 웨일즈 이적] ${KBO_TEAMS[next.playerTeamId].shortName}, ${up.name}(${up.position}) 양도 영입 (이적료 ${fee.toFixed(2)}억)`,
    body: `${KBO_TEAMS[next.playerTeamId].name}이(가) 울산 웨일즈 특별 규정에 따라 ${up.name} 선수를 이적료 ${fee.toFixed(2)}억 원(연봉 상한 이내)에 영입했습니다. 올 시즌 울산 웨일즈 이적 누적 ${uw.seasonTransfersUsed}/${uw.maxTransfersPerSeason}명.`,
    teamId: next.playerTeamId,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, player: newPlayer, transferFeeBillion: fee };
}

/** 시즌 최대 5명 중 AI 구단이 쓸 수 있는 몫 (나머지는 사용자 구단 몫으로 남김) */
const ULSAN_AI_TRANSFER_LIMIT = 3;

/** AI 구단의 울산 웨일즈 선수 양도 영입 확정 (이적료·이적 기록·뉴스까지 한 번에 처리) */
function completeUlsanTransferToAiClubInPlace(
  next: CareerSave,
  up: UlsanWhalesPlayer,
  teamId: TeamId,
  dateStr: string,
  replacedPlayer?: Player
): Player {
  const uw = next.ulsanWhales!;
  const season = getUlsanTransferCycleSeason(next);
  const fee = up.isForeign
    ? Number((Math.min(up.totalCapUsd ?? 100_000, uw.foreignCapUsd) * USD_TO_KRW_BILLION).toFixed(2))
    : Number(Math.max(uw.domesticMinSalaryBillion, up.salaryKrwBillion).toFixed(2));
  const created = buildKboPlayerFromUlsan(next, up, teamId, fee, '시즌이적');
  next.players[created.id] = created;
  reassignNonConflictingUniformNumber(next, created, teamId);
  adjustAiClubFinancesInPlace(next, teamId, -fee);
  recordLeagueAcquisitionInPlace(
    next,
    {
      dedupeKey: `ulsan-rival-${season}-${up.id}-${teamId}`,
      season,
      date: dateStr,
      category: created.category === '국내' ? '방출선수 영입' : '외국인·아시아쿼터',
      playerId: created.id,
      playerName: created.name,
      position: created.position,
      previousTeamLabel: '울산 웨일즈',
      acquiringTeamId: teamId,
      contractAmountLabel: `이적료 ${fee.toFixed(2)}억`,
      note: replacedPlayer ? `${replacedPlayer.name} 대체 · 울산 웨일즈 양도 영입` : '울산 웨일즈 양도 영입',
    },
    { pushNewsAlert: false }
  );
  up.transferredToTeamId = teamId;
  up.transferredSeason = season;
  up.transferredDate = dateStr;
  uw.transferHistory.unshift({
    id: `uw-tx-rival-${Date.now()}-${up.id}`,
    season,
    date: dateStr,
    playerId: up.id,
    playerName: up.name,
    position: up.position,
    isForeign: up.isForeign,
    toTeamId: teamId,
    transferFeeBillion: fee,
    method: '시즌이적',
  });
  const used = uw.transferHistory.filter((h) => h.method === '시즌이적' && h.season === season).length;
  if (season === next.season) uw.seasonTransfersUsed = Math.max(uw.seasonTransfersUsed, used);

  const club = KBO_TEAMS[teamId];
  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-ulsan-rival-${Date.now()}-${up.id}`,
    date: dateStr,
    season,
    category: '타구단소식',
    headline: replacedPlayer
      ? `[울산 웨일즈 이적] ${club.shortName}, ${replacedPlayer.name} 방출 → 울산 ${up.name}(${up.position} · ${up.nationality}) 영입`
      : `[울산 웨일즈 이적] ${club.shortName}, 울산 ${up.name}(${up.position}${up.isForeign ? ` · ${up.nationality}` : ''}) 양도 영입`,
    body: `${club.name}이(가) 울산 웨일즈에서 활약하던 ${up.name} 선수를 이적료 ${fee.toFixed(2)}억 원에 영입했습니다 (시즌 누적 ${used}/${uw.maxTransfersPerSeason}명).`,
    teamId,
  });
  return created;
}

function isActiveAsiaQuotaPlayer(p: Player, teamId: TeamId): boolean {
  return (
    p.teamId === teamId &&
    p.category === '아시아쿼터' &&
    p.rosterTier !== '은퇴' &&
    p.rosterTier !== '해외이적' &&
    p.rosterTier !== 'FA' &&
    p.rosterTier !== '제외후보'
  );
}

/** AI 구단이 지금 데려갈 수 있는 울산 외국인 선수 (이적 기간·시즌 한도·중복 등록 확인, 능력 높은 순) */
function getUlsanForeignersAvailableToAiClubs(career: CareerSave, role: Player['role']): UlsanWhalesPlayer[] {
  const win = getUlsanTransferWindowStatus(career);
  if (!win.isOpen || win.usedTransfers >= ULSAN_AI_TRANSFER_LIMIT) return [];
  return (career.ulsanWhales?.roster ?? [])
    .filter(
      (up) =>
        up.isForeign &&
        !up.transferredToTeamId &&
        up.role === role &&
        ['일본', '대만', '호주'].includes(up.nationality) &&
        !findDuplicateActiveKboPlayerForUlsan(career, up)
    )
    .sort((a, b) => b.ability - a.ability);
}

/** 영입 직후 1군 자리가 있으면 등록하고 보직에 배치 */
function placeUlsanForeignerOnAiRosterInPlace(career: CareerSave, player: Player): void {
  player.kboAdaptation = 80; // 이미 국내 리그에서 뛰던 선수
  const first = Object.values(career.players).filter(
    (p) => p.teamId === player.teamId && p.rosterTier === '1군' && p.id !== player.id
  );
  const { maxRegistered, maxGameDayActive } = getKboFirstTeamLimits(career);
  const t = career.teams[player.teamId];
  if (!t || first.length >= maxRegistered) return;
  player.rosterTier = '1군';
  player.gameDayActive = first.filter((p) => p.gameDayActive).length < maxGameDayActive;
  if (player.role === '투수') {
    if (player.pitchRole === '선발' && t.rotationOrder.length < 5) t.rotationOrder.push(player.id);
    else t.bullpenOrder.push(player.id);
  } else if (t.lineupOrder.length < 9) {
    t.lineupOrder.push(player.id);
    t.lineupPositions[player.id] = player.position;
    reconcileTeamLineupPositionsInPlace(career, player.teamId);
  } else {
    t.benchOrder.push(player.id);
  }
}

/**
 * 오프시즌·개막 전 AI 구단의 아시아쿼터 빈자리를 울산 웨일즈 외국인 선수로 채웁니다.
 * - 해외에서 새로 데려오는 대신 저비용(상한 $10만)으로 영입하는 선택지이며, 조건이 안 맞으면 null
 */
export function trySignUlsanForeignerForAiClubInPlace(
  career: CareerSave,
  teamId: TeamId,
  departed: Player,
  contractSeason: number,
  dateStr: string
): Player | null {
  if (departed.category !== '아시아쿼터' || teamId === career.playerTeamId || !career.ulsanWhales) return null;
  if (getUlsanTransferCycleSeason(career) !== contractSeason) return null;
  const target = getUlsanForeignersAvailableToAiClubs(career, departed.role).find((up) => up.ability >= 68);
  if (!target) return null;
  const rng = new SeededRng(hashUlsanKey(`${career.seed}:${contractSeason}:${teamId}:${departed.id}:ulsan-off`));
  if (rng.next() >= 0.25) return null;
  const isVacantSlot = departed.id.startsWith('tpl-');
  const signed = completeUlsanTransferToAiClubInPlace(career, target, teamId, dateStr, isVacantSlot ? undefined : departed);
  placeUlsanForeignerOnAiRosterInPlace(career, signed);
  return signed;
}

function hashUlsanKey(key: string): number {
  const h = legacyFnv(key);
  return h >>> 0;
}

/**
 * 시즌 중(7월 31일까지) AI 구단이 부진·장기 부상 중인 아시아쿼터 선수를 울산 웨일즈 외국인 선수로 교체합니다.
 * - 구단당 시즌 1회, 리그 전체로는 AI 몫(시즌 3명) 안에서만 진행
 */
function processAiUlsanForeignSwapInPlace(next: CareerSave, dateStr: string): void {
  if (next.phase !== 'REGULAR_SEASON' || next.gamesPlayed < 30) return;
  const rng = new SeededRng(hashUlsanKey(`${next.seed}:${next.season}:${next.gamesPlayed}:ulsan-in`));
  if (rng.next() >= 0.06) return;

  const options: { teamId: TeamId; current: Player; target: UlsanWhalesPlayer }[] = [];
  const byRole = {
    투수: getUlsanForeignersAvailableToAiClubs(next, '투수')[0],
    타자: getUlsanForeignersAvailableToAiClubs(next, '타자')[0],
  };
  if (!byRole.투수 && !byRole.타자) return;
  for (const teamId of getActiveTeamIds(next)) {
    if (teamId === next.playerTeamId) continue;
    const used = next.foreignReplacementsUsedByTeam?.[`${next.season}-${teamId}`]?.asiaRegular ?? 0;
    if (used >= 1) continue;
    for (const p of Object.values(next.players)) {
      if (!isActiveAsiaQuotaPlayer(p, teamId) || p.acquisitionInfo?.label?.includes('울산 웨일즈')) continue;
      const target = byRole[p.role];
      if (!target) continue;
      const longInjury = (p.injury?.daysRemaining ?? 0) >= 42;
      let slumping = false;
      if (p.role === '투수') {
        const s = p.stats as PitcherStats;
        const era = calcERA(s.ER, s.outs);
        slumping = (s.outs ?? 0) >= 60 && era !== null && era >= 4.85;
      } else {
        const s = p.stats as BatterStats;
        const ops = calcOPS(s);
        slumping = (s.PA ?? 0) >= 80 && ops !== null && ops <= 0.69;
      }
      if (longInjury || (slumping && target.ability >= p.ability - 5) || target.ability >= p.ability + 3) {
        options.push({ teamId, current: p, target });
      }
    }
  }
  if (options.length === 0) return;

  const { teamId, current, target } = rng.pick(options);
  current.formerTeamId = teamId;
  current.rosterTier = '제외후보';
  current.gameDayActive = false;
  current.uniformNumber = undefined;
  current.contract = { ...current.contract, status: '만료', yearsRemaining: 0 };
  detachDepartedPlayerFromClubInPlace(next, current, teamId);
  resetPlayerDissatisfactionOnTransferInPlace(next, current, '방출');
  const signed = completeUlsanTransferToAiClubInPlace(next, target, teamId, dateStr, current);
  placeUlsanForeignerOnAiRosterInPlace(next, signed);

  const repKey = `${next.season}-${teamId}`;
  next.foreignReplacementsUsedByTeam = next.foreignReplacementsUsedByTeam ?? {};
  const counter = next.foreignReplacementsUsedByTeam[repKey] ?? { regular: 0, injury: 0, asiaRegular: 0 };
  next.foreignReplacementsUsedByTeam[repKey] = { ...counter, asiaRegular: (counter.asiaRegular ?? 0) + 1 };
}

/**
 * 퓨처스리그 3연전 시뮬레이션 시 울산 웨일즈 선수단의 실전 성적을 기록하고,
 * 이적 가능 기간(5월 20일 ~ 7월 31일) 중 타 구단의 간헐적 영입(연간 최대 5명 한도 내)을 반영합니다.
 */
export function simulateUlsanWhalesFuturesStats(
  next: CareerSave,
  rng: SeededRng,
  dateStr: string,
  winsInSeries: number,
  lossesInSeries: number
): void {
  ensureSpecialFuturesRosters(next);
  const uw = next.ulsanWhales!;
  recordUlsanSeriesStatsInPlace(uw.roster, rng, winsInSeries, lossesInSeries);

  // Rival KBO clubs occasionally sign 1 eligible Ulsan Whales player during open transfer window (preserving room for user)
  const winStatus = getUlsanTransferWindowStatus(next);
  if (winStatus.isOpen && uw.seasonTransfersUsed < ULSAN_AI_TRANSFER_LIMIT && rng.next() < 0.07) {
    const eligibleTargets = uw.roster.filter(
      (up) => !up.transferredToTeamId && !up.isForeign && up.hasKboDraftHistory && up.ability >= 60
    );
    if (eligibleTargets.length > 0) {
      const picked = eligibleTargets[rng.int(0, eligibleTargets.length - 1)];
      const rivalCandidates = getActiveTeamIds(next).filter((tid) => tid !== next.playerTeamId);
      const rivalTeam = rivalCandidates[rng.int(0, rivalCandidates.length - 1)];
      if (evaluateUlsanTransferEligibility(next, picked.id, rivalTeam).eligible) {
        completeUlsanTransferToAiClubInPlace(next, picked, rivalTeam, dateStr);
      }
    }
  }
  // 외국인 선수는 아시아쿼터 자리가 있어야 하므로 교체 방식으로 별도 처리
  processAiUlsanForeignSwapInPlace(next, dateStr);
}

/**
 * 울산 웨일즈 선수·드래프트 후보·지명 선수를 이름이 아닌 울산 선수 ID로 연결하고 이름을 맞춥니다.
 * 로스터 패치로 한쪽 이름만 바뀌면 같은 선수가 후보에 두 번 오르거나, 지명 뒤에도 울산에 남던 문제를 막습니다.
 * - 아직 지명되지 않은 중복 후보는 한 명만 남김
 * - 이미 지명된 선수가 울산에도 남아 있으면 이적 완료로 정리 (KBO 구단 선수는 지우지 않음)
 */
export function syncUlsanDraftIdentitiesInPlace(career: CareerSave): void {
  const uw = career.ulsanWhales;
  if (!uw) return;
  const ds = career.draftState;
  const candidates = (ds?.candidates ?? []).filter((c) => c.school === ULSAN_DRAFT_SCHOOL);
  const drafted = [...Object.values(career.players), ...(career.pendingDraftedRookies ?? []).map((e) => e.player)].filter(
    (p) => p.rookieInfo?.school === ULSAN_DRAFT_SCHOOL
  );
  if (candidates.length === 0 && drafted.length === 0) return;

  const baseline = buildInitialUlsanWhalesState().roster;
  const baseNameById = new Map(baseline.map((u) => [u.id, u.name]));
  const rosterById = new Map(uw.roster.map((u) => [u.id, u]));
  // KBO 방출 후 울산에 온 선수는 드래프트 대상이 아니므로 제외
  const known = [...uw.roster, ...baseline.filter((u) => !rosterById.has(u.id))].filter(
    (u) => !u.isForeign && !u.hasKboDraftHistory
  );

  const resolveId = (x: {
    name: string;
    birthDate?: string | null;
    role: Player['role'];
    position: Player['position'];
    heightCm?: number | null;
    weightKg?: number | null;
  }): string | undefined => {
    const same = known.filter((u) => u.role === x.role && Boolean(u.birthDate) && u.birthDate === x.birthDate);
    const byName = (list: UlsanWhalesPlayer[]) =>
      list.find((u) => u.name === x.name || baseNameById.get(u.id) === x.name);
    if (same.length === 0) return byName(known)?.id;
    if (same.length === 1) return same[0].id;
    return (
      byName(same) ??
      same.find((u) => u.heightCm === x.heightCm && u.weightKg === x.weightKg) ??
      same.find((u) => u.position === x.position)
    )?.id;
  };
  /** 한쪽만 기본 이름이면 바뀐 이름 쪽으로 통일 */
  const syncName = (x: { name: string }, id: string): void => {
    const up = rosterById.get(id);
    if (!up || up.name === x.name) return;
    const base = baseNameById.get(id);
    if (x.name === base) x.name = up.name;
    else if (up.name === base) up.name = x.name;
  };

  const draftedIds = new Set<string>();
  for (const p of drafted) {
    const info = p.rookieInfo!;
    const id = info.ulsanPlayerId ?? resolveId(p);
    if (!id) continue;
    info.ulsanPlayerId = id;
    draftedIds.add(id);
    if (!career.editorOriginals?.players?.[p.id]) syncName(p, id);
    const up = rosterById.get(id);
    if (up && !up.transferredToTeamId) {
      markUlsanPlayerDrafted(career, up.name, p.teamId, getCareerCurrentIsoDate(career), id);
    }
  }

  const keptById = new Map<string, DraftCandidate>();
  const drop = new Set<DraftCandidate>();
  for (const c of candidates) {
    const id = c.ulsanPlayerId ?? resolveId(c);
    if (!id) continue;
    c.ulsanPlayerId = id;
    syncName(c, id);
    if (c.draftedBy) draftedIds.add(id);
  }
  for (const c of candidates) {
    const id = c.ulsanPlayerId;
    if (!id || c.draftedBy) continue;
    const kept = keptById.get(id);
    if (draftedIds.has(id) || rosterById.get(id)?.transferredToTeamId) drop.add(c);
    else if (!kept) keptById.set(id, c);
    else if (c.scoutAccuracy && !kept.scoutAccuracy) {
      // 스카우팅 비용을 들인 쪽을 남김
      drop.add(kept);
      keptById.set(id, c);
    } else drop.add(c);
  }
  if (ds && !ds.completed && drop.size > 0) ds.candidates = ds.candidates.filter((c) => !drop.has(c));
}

/**
 * 울산 웨일즈 소속 국내 선수 중 'KBO 드래프트 미참가 선수'를 차기 KBO 신인 드래프트 풀에 자동 편입합니다.
 * (규정: 드래프트 미참가 선수는 KBO 신인 드래프트 절차를 거친 후에만 이적 가능)
 */
export function injectUndraftedUlsanPlayersIntoDraft(
  career: CareerSave,
  draftState: DraftState
): void {
  if (career.draftState === draftState) syncUlsanDraftIdentitiesInPlace(career);
  ensureSpecialFuturesRosters(career);
  const undraftedActive = getUlsanUndraftedPlayers(career);
  if (undraftedActive.length === 0) return;

  const existingNames = new Set(draftState.candidates.map((c) => c.name));
  const existingUlsanIds = new Set(draftState.candidates.map((c) => c.ulsanPlayerId));
  let maxId = draftState.candidates.reduce((m, c) => Math.max(m, c.id), 150);

  for (const up of undraftedActive) {
    if (existingNames.has(up.name) || existingUlsanIds.has(up.id)) continue;
    maxId += 1;
    const fs = up.futuresStats;
    const fStatStr =
      fs && fs.G > 0
        ? up.role === '타자'
          ? `울산 웨일즈 퓨처스 ${fs.G}G ${(fs.AB > 0 ? fs.H / fs.AB : 0).toFixed(3).replace(/^0/, '')} ${fs.HR}HR ${fs.RBI}RBI`
          : `울산 웨일즈 퓨처스 ${fs.G}G ${fs.W}승${fs.L}패 ERA ${fs.outs > 0 ? ((fs.ER * 27) / fs.outs).toFixed(2) : '0.00'}`
        : `울산 웨일즈 자율 선발 (${up.isOverseasUnentered ? '해외 미입단' : '트라이아웃'})`;

    const cand: DraftCandidate = {
      id: maxId,
      name: up.name,
      ...buildUlsanDraftBio(career, up),
      originType: '독립리그',
      school: ULSAN_DRAFT_SCHOOL,
      ulsanPlayerId: up.id,
      role: up.role,
      position: up.position,
      ability: up.ability,
      potential: up.potential,
      scoutGrade: getUlsanScoutGrade(up.potential),
      scoutTag: '울산 웨일즈 드래프트 경유',
      amateurSummary: `${fStatStr} · ${up.scoutingNote}`,
      signingBonusBillion: up.potential >= 80 ? 0.9 : 0.5,
    };
    draftState.candidates.push(cand);
    existingNames.add(up.name);
  }
}

/**
 * KBO 신인 드래프트에서 울산 웨일즈 출신 드래프트 미참가 선수가 지명되었을 때 울산 명단에서 이적 완료 처리합니다.
 */
export function markUlsanPlayerDrafted(
  career: CareerSave,
  playerName: string,
  draftedByTeamId: TeamId,
  dateStr: string,
  ulsanPlayerId?: string
): void {
  if (!career.ulsanWhales) return;
  const target = career.ulsanWhales.roster.find(
    (p) =>
      !p.isForeign &&
      !p.hasKboDraftHistory &&
      !p.transferredToTeamId &&
      (ulsanPlayerId ? p.id === ulsanPlayerId : p.name === playerName)
  );
  if (!target) return;
  target.transferredToTeamId = draftedByTeamId;
  target.transferredSeason = career.season;
  target.transferredDate = dateStr;
  career.ulsanWhales.transferHistory.unshift({
    id: `uw-draft-${Date.now()}-${target.id}`,
    season: career.season,
    date: dateStr,
    playerId: target.id,
    playerName: target.name,
    position: target.position,
    isForeign: false,
    toTeamId: draftedByTeamId,
    transferFeeBillion: 0,
    method: '신인드래프트',
  });
}

/**
 * 새 시즌 개막 시 울산 웨일즈 시즌 이적 카운터(0/5)를 초기화하고,
 * 명단을 개편합니다 (성적 보관 · 성장/노쇠 · 은퇴/방출 · 신인·외국인 충원).
 */
export function resetUlsanWhalesForNewSeason(career: CareerSave, nextSeason: number): void {
  ensureSpecialFuturesRosters(career);
  const uw = career.ulsanWhales!;
  // 직전 포스트시즌 종료 후 오프시즌 창구에서 차기 시즌(nextSeason) 몫으로 이미 영입한 인원은 유지하고, 전년도 분만 초기화
  uw.seasonTransfersUsed = (uw.transferHistory ?? []).filter(
    (h) => h.method === '시즌이적' && h.season === nextSeason
  ).length;
  rolloverUlsanWhalesRosterInPlace(career, nextSeason);
}
