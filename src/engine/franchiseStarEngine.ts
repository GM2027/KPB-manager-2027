import { isMilitaryServing } from './militaryEngine';
import {
  applyCustomHistoryName,
  resolveCustomRetiredLegendName,
} from '../utils/customHistoryNameRegistry';
import { ALL_TEAM_IDS, getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  allocateTeamUniformNumber,
  getLiveCareerStats,
  getTwoWayLiveCareerStats,
  REAL_KBO_HISTORICAL_LEGENDS,
  REAL_KBO_RETIRED_NUMBERS,
} from '../data/playerMetadata';
import {
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  ClubLegendRecord,
  Coach,
  CoachRole,
  FranchiseStarAssessment,
  FranchiseStarTier,
  PitcherStats,
  Player,
  Position,
  RetiredNumberReviewResult,
  TeamId,
  TradePlayerValuationBreakdown,
} from '../types/kbo';
import { findRealPlayerClubProfile } from '../data/realKboHistories';
import { buildCoachSubRatings, collectOccupiedRealCoachSeedNames, REAL_FA_COACH_SEEDS, toCoach } from '../data/coachesData';
import { getKboMinSalaryBillion } from '../data/v18Importer';
import { getAwardTradeValueMultiplier } from './leagueLifeEngine';
import { getCoreMinimumTotalBillion, getDomesticMultiYearAavBillion, getYoungCoreScore } from './contractMarketValue';
import { getBreakoutPopularityBonus } from './unexpectedStarEngine';
import { findRivalryBetween } from './rivalryEngine';
import { SeededRng } from './rng';
import {
  autoSettleUnpaidObligationsInPlace,
  ensureCompetitiveBalanceState,
  executeAtomicCareerMutation,
  getCurrentCareerDate,
  getPlayerClubTenureSeasons,
} from './salaryCapEngine';

// =============================================================================
// 1. FRANCHISE STAR EVALUATION (소속 기간 · 통산 기록 · 구단 공헌도)
//    ※ KBO 샐러리캡 프랜차이즈 예외 선수(7시즌 이상 1명 50% 제외)와는 엄격히 별도 관리
// =============================================================================

export function computeCareerProductionPoints(p: Player): number {
  const computeBatPts = (b: CareerBatterStats): number =>
    Math.min(24, Math.round(b.H / 75)) +
    Math.min(18, Math.round(b.HR / 14)) +
    Math.min(10, Math.round(b.RBI / 100)) +
    Math.min(8, Math.round(b.G / 180));
  const computePitPts = (pt: CareerPitcherStats): number =>
    Math.min(24, Math.round(pt.W / 4.5)) +
    Math.min(16, Math.round(pt.SV / 12)) +
    Math.min(10, Math.round(pt.HLD / 18)) +
    Math.min(14, Math.round(pt.SO / 110));

  if (p.isTwoWay) {
    const dual = getTwoWayLiveCareerStats(p);
    return Math.min(40, computeBatPts(dual.batting) + computePitPts(dual.pitching));
  }
  const live = getLiveCareerStats(p);
  if ('AB' in live) {
    return Math.min(40, computeBatPts(live));
  }
  return Math.min(40, computePitPts(live));
}

const PROTECTED_FRANCHISE_ICONS: Record<string, { teamId: TeamId; minScore: number }> = {
  류현준: { teamId: '한화', minScore: 98 },
  구자우: { teamId: '삼성', minScore: 97 },
  김광훈: { teamId: 'SSG', minScore: 98 },
  최진: { teamId: 'SSG', minScore: 99 },
  양현중: { teamId: 'KIA', minScore: 99 },
  김도용: { teamId: 'KIA', minScore: 95 },
  노시훈: { teamId: '한화', minScore: 95 },
  문동준: { teamId: '한화', minScore: 92 },
  원태일: { teamId: '삼성', minScore: 95 },
  김혜승: { teamId: '키움', minScore: 93 },
  오지훈: { teamId: 'LG', minScore: 96 },
  양의진: { teamId: '두산', minScore: 96 },
  정수범: { teamId: '두산', minScore: 95 },
  강민후: { teamId: '삼성', minScore: 94 },
  전준욱: { teamId: '롯데', minScore: 95 },
  박민욱: { teamId: 'NC', minScore: 95 },
  고영필: { teamId: 'KT', minScore: 95 },
};

export function evaluateFranchiseStar(
  career: CareerSave,
  player: Player
): FranchiseStarAssessment {
  const tenureSeasons = getPlayerClubTenureSeasons(player);
  const careerPoints = computeCareerProductionPoints(player);

  // 구단 공헌도: 원클럽/장기 근속 + 현재/전성기 기량 + 구단 우승 이력 + 개인 수상 + 주장/장기계약
  // ※ 타 구단 시절 수상·입단 전 구단 우승 이력은 신규 이적 구단의 프랜차이즈 점수에 합산하지 않음
  let awardBonus = 0;
  for (const aw of career.awardsHistory ?? []) {
    if (aw.mvp?.playerId === player.id && (!aw.mvp.teamId || aw.mvp.teamId === player.teamId)) awardBonus += 8;
    if (aw.koreanSeriesMvp?.playerId === player.id && (!aw.koreanSeriesMvp.teamId || aw.koreanSeriesMvp.teamId === player.teamId)) awardBonus += 7;
    if (aw.choiDongWon?.playerId === player.id && (!aw.choiDongWon.teamId || aw.choiDongWon.teamId === player.teamId)) awardBonus += 6;
    if (aw.goldenGloves?.some((g) => g.playerId === player.id && (!g.teamId || g.teamId === player.teamId))) awardBonus += 4;
  }
  const teamChampCount = (career.championHistory ?? []).filter(
    (c) =>
      !c.isHistoricalBaseline &&
      c.championTeamId === player.teamId &&
      (!player.acquiredSeason || c.season >= player.acquiredSeason)
  ).length;
  const realProfile = findRealPlayerClubProfile(player.name, player.teamId, {
    id: player.id,
    age: player.age,
    serviceYears: player.serviceYears,
    originType: player.originType,
    draftYear: player.acquisitionInfo?.draftYear,
  });
  const recentlyTransferredIn =
    Boolean(player.acquiredSeason && player.acquiredSeason >= 2027) &&
    player.isOneClubMan === false &&
    tenureSeasons <= 3;
  const effectiveTenure =
    !recentlyTransferredIn &&
    realProfile &&
    (!realProfile.expectedTeamId || realProfile.expectedTeamId === player.teamId)
      ? Math.max(tenureSeasons, realProfile.clubTenure2026 + Math.max(0, career.season - 2026))
      : tenureSeasons;

  const isCaptain = career.teams[player.teamId]?.leadership?.captainPlayerId === player.id;
  const distinctHistoryClubs = new Set(
    (player.careerTeamHistory ?? [])
      .map((h) => h.teamId)
      .filter((t): t is TeamId => Boolean(t))
  );
  const isOneClub =
    player.category !== '국내'
      ? false
      : distinctHistoryClubs.size > 1
        ? false
        : player.isOneClubMan !== undefined
          ? player.isOneClubMan
          : realProfile && (!realProfile.expectedTeamId || realProfile.expectedTeamId === player.teamId)
            ? realProfile.isOneClubMan
            : distinctHistoryClubs.size === 1 &&
              distinctHistoryClubs.has(player.teamId) &&
              player.acquisitionInfo?.type !== 'FA/트레이드';
  const domesticHomegrownBonus = isOneClub && player.category === '국내' ? 6 : 0;
  const realIconBonus =
    realProfile && (!realProfile.expectedTeamId || realProfile.expectedTeamId === player.teamId)
      ? Math.round(realProfile.franchiseIconBonus * 0.65)
      : 0;

  const contributionPoints = Math.min(
    40,
    Math.round(
      Math.max(0, player.ability - 62) * 0.75 +
        awardBonus +
        Math.min(8, teamChampCount * 3) +
        (isCaptain ? 4 : 0) +
        (player.franchiseLongTermSigned && ((player.contract?.years ?? 0) >= 2 || Boolean(player.contract?.pendingExtension)) ? 5 : 0) +
        domesticHomegrownBonus +
        realIconBonus
    )
  );

  // 소속 기간 점수 (최대 30점)
  const tenurePoints =
    player.category !== '국내'
      ? Math.min(16, effectiveTenure * 3)
      : Math.min(30, effectiveTenure * 2.5);

  let score = Math.max(0, Math.min(100, Math.round(tenurePoints + careerPoints + contributionPoints)));

  // KBO 대표 프랜차이즈 아이콘(류현준·구자우·김광훈·최진·양현중 등) 구단 일치 시 프랜차이즈 지수 보장 (가상 드래프트 동명이인 제외)
  const iconRule =
    player.originType !== 'virtual' && !player.rookieInfo?.draftId
      ? PROTECTED_FRANCHISE_ICONS[player.name]
      : undefined;
  if (iconRule && iconRule.teamId === player.teamId) {
    score = Math.max(score, iconRule.minScore);
  }

  let tier: FranchiseStarTier = '일반';
  if (player.category === '국내') {
    // 진짜 구단 상징 스타만 지정되도록 최소 기량·재직·통산 공헌 기준 엄격화
    // (이적 직후 effectiveTenure < 5 선수는 타 구단 통산 누적 기록만으로 레전드/프랜차이즈가 되지 않도록 차단)
    const isRetiredPlayer = player.rosterTier === '은퇴';
    const isMatchingProtectedIcon = Boolean(iconRule && iconRule.teamId === player.teamId);
    if (
      (score >= 95 && (effectiveTenure >= 5 || isMatchingProtectedIcon)) ||
      (score >= 82 && effectiveTenure >= 9 && (player.ability >= 74 || (isRetiredPlayer && careerPoints >= 20))) ||
      (score >= 88 && effectiveTenure >= 7 && isOneClub && (player.ability >= 78 || (isRetiredPlayer && careerPoints >= 20)))
    ) {
      tier = '레전드';
    } else if (
      (isMatchingProtectedIcon && score >= 90) ||
      (score >= 68 && effectiveTenure >= 6 && (player.ability >= 76 || (isRetiredPlayer && careerPoints >= 18))) ||
      (score >= 74 && effectiveTenure >= 5 && (player.ability >= 79 || (isRetiredPlayer && careerPoints >= 18)))
    ) {
      tier = '핵심 프랜차이즈';
    } else if (
      score >= 54 &&
      effectiveTenure >= 5 &&
      (player.ability >= 73 || (isRetiredPlayer && careerPoints >= 15)) &&
      (player.rosterTier === '1군' || isRetiredPlayer)
    ) {
      tier = '준프랜차이즈';
    }
  } else {
    // 외국인 선수도 4시즌 이상 핵심 활약 시에만 제한적으로 인정
    if (effectiveTenure >= 5 && score >= 64 && player.ability >= 78) tier = '핵심 프랜차이즈';
    else if (effectiveTenure >= 4 && score >= 52 && player.ability >= 75) tier = '준프랜차이즈';
  }

  // 5단계 트레이드 보호 등급 산정 (프랜차이즈 스타 / 구단 핵심 선수 / 핵심 유망주 / 일반 선수 / 전력 외 선수)
  const isCoreProspect =
    player.category === '국내' &&
    player.age <= 24 &&
    (player.potential >= 80 ||
      (player.potential >= 75 && player.potential - player.ability >= 16) ||
      Boolean(player.firstRoundSpotlight) ||
      (player.rookieInfo?.round === 1));
  const isOutOfPlan =
    player.rosterTier === '제외후보' ||
    (player.rosterTier !== '1군' && player.ability <= 56 && player.potential <= 64 && player.age >= 25);

  let protectionTier: FranchiseStarAssessment['protectionTier'];
  if (tier === '레전드' || score >= 90) {
    protectionTier = '프랜차이즈 스타';
  } else if (tier === '핵심 프랜차이즈' || score >= 72 || (player.ability >= 78 && player.rosterTier === '1군')) {
    protectionTier = '구단 핵심 선수';
  } else if (isCoreProspect) {
    protectionTier = '핵심 유망주';
  } else if (isOutOfPlan) {
    protectionTier = '전력 외 선수';
  } else {
    protectionTier = '일반 선수';
  }

  // 프랜차이즈 지수 95 이상은 자동 트레이드 후보 및 AI 제안 대상에서 절대 제외
  const isHardTradeLocked = score >= 95;

  const awardBuff = getAwardTradeValueMultiplier(player);
  const teamPop = career.teams[player.teamId]?.popularity ?? 68;
  const fanSent = career.teams[player.teamId]?.fanSentiment ?? 65;
  const tierPopBonus =
    tier === '레전드' ? 28 : tier === '핵심 프랜차이즈' ? 18 : tier === '준프랜차이즈' ? 9 : 0;
  const breakoutPopBonus = getBreakoutPopularityBonus(player);
  const popularityIndex = Math.max(
    25,
    Math.min(
      100,
      Math.round(
        player.ability * 0.65 +
          tierPopBonus +
          (teamPop - 65) * 0.25 +
          awardBuff.popularityBonus +
          breakoutPopBonus
      )
    )
  );

  // 기념상품 연간 예상 매출 (억 원): 등급 + 인기도 + 팬 지지율 연동
  const tierMerchBase =
    tier === '레전드' ? 9.5 : tier === '핵심 프랜차이즈' ? 5.2 : tier === '준프랜차이즈' ? 2.4 : 0;
  const annualMerchBillion =
    tier === '일반'
      ? 0
      : Number(
          (
            tierMerchBase *
            (0.7 + popularityIndex / 140) *
            (0.75 + fanSent / 160)
          ).toFixed(2)
        );

  // KBO 샐러리캡 프랜차이즈 예외 선수 지정 상태 (별도 관리 확인용 읽기 전용 플래그)
  const isSalaryCapException =
    career.competitiveBalance?.clubs?.[player.teamId]?.exceptionPlayerId === player.id;

  const oneClubTag = isOneClub ? '원클럽맨 · ' : '타구단 이적 이력 · ';
  const summary =
    protectionTier === '프랜차이즈 스타'
      ? `${oneClubTag}프랜차이즈 지수 ${score} · 소속 ${effectiveTenure}시즌 — 구단 상징 스타 (원칙적 트레이드 보호)`
      : protectionTier === '구단 핵심 선수'
      ? `${oneClubTag}프랜차이즈 지수 ${score} · 소속 ${effectiveTenure}시즌 — 구단 핵심 전력 (고가치 보호)`
      : protectionTier === '핵심 유망주'
      ? `프랜차이즈 지수 ${score} · 만 ${player.age}세 (POT ${player.potential}) — 차세대 핵심 유망주 (트레이드 보호)`
      : protectionTier === '전력 외 선수'
      ? `프랜차이즈 지수 ${score} · 전력 외 정리 검토 대상`
      : `프랜차이즈 지수 ${score} · 소속 ${effectiveTenure}시즌 · 일반 등록 선수`;

  return {
    playerId: player.id,
    playerName: player.name,
    teamId: player.teamId,
    tier,
    protectionTier,
    isHardTradeLocked,
    score,
    tenureSeasons: effectiveTenure,
    careerPoints,
    contributionPoints,
    popularityIndex,
    annualMerchBillion,
    isSalaryCapException,
    summary,
  };
}

export function getTeamFranchiseStars(
  career: CareerSave,
  teamId: TeamId = career.playerTeamId
): FranchiseStarAssessment[] {
  return Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === teamId &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !isMilitaryServing(p.militaryStatus)
    )
    .map((p) => evaluateFranchiseStar(career, p))
    .filter((a) => a.tier !== '일반')
    .sort((a, b) => b.score - a.score);
}

// =============================================================================
// 2. FRANCHISE MERCHANDISE REVENUE (인기도 · 팬 수요 연동 기념상품 매출)
// =============================================================================

export function computeClubFranchiseMerchandise(
  career: CareerSave,
  teamId: TeamId = career.playerTeamId
): {
  annualTotalBillion: number;
  perSeriesBillion: number;
  stars: FranchiseStarAssessment[];
} {
  const stars = getTeamFranchiseStars(career, teamId).slice(0, 6);
  const annualTotalBillion = Number(
    stars.reduce((s, a) => s + a.annualMerchBillion, 0).toFixed(2)
  );
  // 48개 시리즈 기준 시리즈당 기념상품 매출
  const perSeriesBillion = Number((annualTotalBillion / 48).toFixed(3));
  return { annualTotalBillion, perSeriesBillion, stars };
}

// =============================================================================
// 3. FRANCHISE STAR LONG-TERM / VETERAN EXTENSION CONTRACT (장기 잔류·베테랑 재계약)
// =============================================================================

export interface FranchiseContractYearRange {
  minYears: number;
  maxYears: number;
  defaultYears: number;
  isVeteranShortTerm: boolean;
}

/**
 * 프랜차이즈 스타 연장 계약의 현실적 기간 범위 산출
 * - 만 35세 이상 고령 베테랑: 현실적으로 1~2년 단기 계약만 허용 (장기계약 제시 금지)
 * - 만 33~34세 준베테랑: 1~4년 범위
 * - 만 32세 이하 전성기 프랜차이즈 스타: 3~6년 장기계약 허용
 */
export function getFranchiseContractYearRange(
  age: number,
  ability = 75,
  isFranchiseStar = true
): FranchiseContractYearRange {
  if (age >= 38) {
    return { minYears: 1, maxYears: 2, defaultYears: 1, isVeteranShortTerm: true };
  }
  if (age >= 35) {
    return {
      minYears: 1,
      maxYears: 2,
      defaultYears: ability >= 80 ? 2 : 1,
      isVeteranShortTerm: true,
    };
  }
  if (age === 34) {
    return {
      minYears: isFranchiseStar ? 1 : 2,
      maxYears: 3,
      defaultYears: 2,
      isVeteranShortTerm: false,
    };
  }
  if (age === 33) {
    return { minYears: 2, maxYears: 4, defaultYears: 3, isVeteranShortTerm: false };
  }
  if (!isFranchiseStar) {
    return { minYears: 2, maxYears: 6, defaultYears: ability >= 78 ? 4 : 3, isVeteranShortTerm: false };
  }
  return { minYears: 3, maxYears: 6, defaultYears: 5, isVeteranShortTerm: false };
}

export interface NonFaContractTiming {
  startSeason: number;
  endSeason: number;
  /** true면 당해 시즌 연봉 계약이 이미 완료되어 차기 시즌(기존 계약 종료 다음 해)부터 발효되는 예약 연장 */
  isDeferredExtension: boolean;
  currentContractEndSeason: number;
}

/**
 * 비FA 다년계약 체결 시 실제 발효 시작·종료 시즌과 예약 연장 여부를 산출합니다.
 * - 정규시즌/포스트시즌/연도 전환 전 오프시즌, 또는 이미 당해 시즌 연봉 계약이 '확정'된 선수:
 *   당해 연봉을 덮어쓰지 않고 기존 계약 종료 다음 해(차기 시즌 / FA 예정 해)부터 발효되는 예약 연장(pendingExtension)
 * - 연도 전환 완료된 오프시즌에서 당해 시즌 연봉 계약이 아직 미확정(만료/미확인)인 선수:
 *   당해 시즌부터 즉시 발효
 */
export function resolveNonFaContractTiming(
  career: Pick<CareerSave, 'season' | 'phase' | 'offseasonRolledOverSeason'>,
  player: Pick<Player, 'contract' | 'signedAsFaSeason'>,
  years: number
): NonFaContractTiming {
  const safeYears = Math.max(1, Math.round(years));
  const c = player.contract;
  const currentYears = Math.max(1, c?.years ?? 1);
  const currentEffEnd = Math.max(
    c?.endSeason ?? 0,
    typeof c?.startSeason === 'number' && c.startSeason > 0
      ? c.startSeason + currentYears - 1
      : 0,
    typeof player.signedAsFaSeason === 'number' && player.signedAsFaSeason > 0
      ? player.signedAsFaSeason + currentYears - 1
      : 0
  );
  const isPreRolloverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season;
  const hasConfirmedCurrentSeason =
    c?.status === '확정' &&
    (currentEffEnd >= career.season || (currentEffEnd === 0 && (c?.yearsRemaining ?? 0) >= 1));

  const isDeferredExtension =
    isPreRolloverOffseason || career.phase === 'POSTSEASON' || hasConfirmedCurrentSeason;

  // 차기 시즌 단년 재계약이 이미 확정(startSeason > career.season)된 경우에만 그 다음 해로 이연하고,
  // 일반적인 당해 시즌(마지막 해, yearsRemaining <= 1) 계약은 정확히 career.season + 1(FA 예정 해)부터 발효
  const hasFutureSeasonConfirmedSingle =
    c?.status === '확정' &&
    typeof c.startSeason === 'number' &&
    c.startSeason > career.season &&
    currentEffEnd >= c.startSeason;

  const startSeason = isDeferredExtension
    ? hasFutureSeasonConfirmedSingle
      ? currentEffEnd + 1
      : career.season + 1
    : career.season;

  return {
    startSeason,
    endSeason: startSeason + safeYears - 1,
    isDeferredExtension,
    currentContractEndSeason: hasFutureSeasonConfirmedSingle ? currentEffEnd : career.season,
  };
}

function buildNonFaOptionTarget(player: Pick<Player, 'role' | 'isTwoWay'>): string {
  if (player.isTwoWay) {
    return '시즌 20홈런·80타점·120안타 또는 10승·15홀드/세이브·150이닝 중 달성';
  }
  if (player.role === '투수') {
    return '시즌 10승 · 15세이브/홀드 · 150이닝 중 달성';
  }
  return '시즌 20홈런 · 80타점 · 120안타 중 달성';
}

export interface NonFaContractQuote {
  isFranchiseStar: boolean;
  franchiseTier: FranchiseStarTier;
  yearRange: FranchiseContractYearRange;
  suggestedAnnualBillion: number;
  /** 비FA 다년계약 권장 옵션(인센티브) 총액 (억 원, 계약금 없음) */
  suggestedOptionBillion: number;
  /** @deprecated suggestedOptionBillion 사용 (하위 호환용 별칭) */
  suggestedBonusBillion: number;
  suggestedTotalBillion: number;
  minAcceptedTotalBillion: number;
  timing: NonFaContractTiming;
}

/**
 * 프랜차이즈 스타 및 일반 국내 선수 공용 비FA 다년계약 적정 조건 산출
 * - KBO 규정상 비FA 다년계약은 계약금이 없으며 보장 연봉 + 옵션(인센티브)으로 구성됩니다.
 */
export function quoteNonFaMultiYearContract(
  career: CareerSave,
  player: Player,
  requestedYears?: number
): NonFaContractQuote {
  const assessment = evaluateFranchiseStar(career, player);
  const isFranchiseStar = assessment.tier !== '일반';
  const yearRange = getFranchiseContractYearRange(player.age, player.ability, isFranchiseStar);
  // 핵심 유망주는 상세 장기계약과 같은 최대 8년까지 제안 가능 (기본 제안도 초장기)
  const youngCore = getYoungCoreScore(player);
  if (youngCore >= 0.6) {
    yearRange.maxYears = 8;
    yearRange.defaultYears = 8;
  }
  const years = Math.max(
    yearRange.minYears,
    Math.min(yearRange.maxYears, requestedYears ?? yearRange.defaultYears)
  );

  let minAcceptedTotalBillion: number;
  let suggestedAnnualBillion: number;
  let suggestedOptionBillion: number;

  if (isFranchiseStar) {
    // 2027 KBO 비FA 다년계약 실전 시세 반영 (노시훈 11년 307억 · 원태일/성태훈급 초특급 연 26~36억 · 원클럽 충성 할인 7~14%)
    const ab = player.ability;
    const baseMarketAnnual =
      ab >= 88
        ? 30.0 + (ab - 88) * 2.4
        : ab >= 84
        ? 21.5 + (ab - 84) * 2.1
        : ab >= 78
        ? 11.5 + (ab - 78) * 1.65
        : Math.max(3.5, (ab - 64) * 0.82);
    const marketAnnual = Number(
      Math.max(baseMarketAnnual, (player.contract?.annualSalary ?? 0) * 1.05).toFixed(1)
    );
    const loyaltyDiscount =
      assessment.tier === '레전드' ? 0.86 : assessment.tier === '핵심 프랜차이즈' ? 0.9 : 0.93;
    minAcceptedTotalBillion = Number((marketAnnual * years * loyaltyDiscount).toFixed(1));
    const baseSuggestedAnnual = Number(Math.max(3.2, marketAnnual * 0.82).toFixed(1));
    suggestedAnnualBillion =
      years === 1
        ? Number(Math.max(baseSuggestedAnnual, minAcceptedTotalBillion + 0.1).toFixed(1))
        : baseSuggestedAnnual;
    suggestedOptionBillion =
      years === 1
        ? 0
        : Math.max(
            yearRange.isVeteranShortTerm ? 0.5 : 2,
            Number(
              (
                suggestedAnnualBillion *
                years *
                (yearRange.isVeteranShortTerm ? 0.18 : 0.24)
              ).toFixed(1)
            )
          );
  } else {
    // 일반 국내 선수(유망주·주전·백업) 비FA 다년계약 2027 시장가 산출
    const salaryAnchor = Math.max(0.5, (player.contract?.annualSalary ?? 0.5) * 1.08);
    const marketAnnual = Number(Math.max(0.6, salaryAnchor, getDomesticMultiYearAavBillion(player)).toFixed(1));
    const longTermPremium = years >= 4 ? 1.06 : 1.0;
    minAcceptedTotalBillion = Number((marketAnnual * years * longTermPremium).toFixed(1));

    const optionRatio = years <= 1 ? 0 : years >= 4 ? 0.2 : 0.15;
    suggestedOptionBillion =
      years <= 1 ? 0 : Number((minAcceptedTotalBillion * optionRatio).toFixed(1));
    suggestedAnnualBillion = Number(
      Math.max(0.4, (minAcceptedTotalBillion - suggestedOptionBillion) / Math.max(1, years) + 0.1).toFixed(1)
    );
  }

  // 핵심 선수는 장기계약 협상(구조화 계약)과 동일한 시장가 하한을 적용
  const coreMinTotal = getCoreMinimumTotalBillion(player, years);
  if (coreMinTotal > minAcceptedTotalBillion) {
    const scale = coreMinTotal / Math.max(0.1, minAcceptedTotalBillion);
    minAcceptedTotalBillion = coreMinTotal;
    suggestedAnnualBillion = Number((suggestedAnnualBillion * scale + 0.1).toFixed(1));
    suggestedOptionBillion = Number((suggestedOptionBillion * scale).toFixed(1));
  }

  // 초장기·고액인 핵심 유망주는 기본 제시액을 최소 희망 총액에 맞춤 (불필요한 초과 제시 방지)
  if (youngCore >= 0.6) {
    suggestedOptionBillion = Number((minAcceptedTotalBillion * 0.2).toFixed(1));
    suggestedAnnualBillion = Number(
      ((minAcceptedTotalBillion - suggestedOptionBillion) / years + 0.1).toFixed(1)
    );
  }

  // 옵션 비중이 40%를 넘지 않도록 보장 연봉/옵션 균형 보정
  const rawTotal = Number((suggestedAnnualBillion * years + suggestedOptionBillion).toFixed(1));
  if (rawTotal > 0 && suggestedOptionBillion / rawTotal > 0.35) {
    suggestedOptionBillion = Number((rawTotal * 0.25).toFixed(1));
    suggestedAnnualBillion = Number(
      Math.max(0.4, (Math.max(rawTotal, minAcceptedTotalBillion) - suggestedOptionBillion) / Math.max(1, years)).toFixed(1)
    );
  }

  const suggestedTotalBillion = Number(
    (suggestedAnnualBillion * years + suggestedOptionBillion).toFixed(1)
  );
  const timing = resolveNonFaContractTiming(career, player, years);

  return {
    isFranchiseStar,
    franchiseTier: assessment.tier,
    yearRange,
    suggestedAnnualBillion,
    suggestedOptionBillion,
    suggestedBonusBillion: suggestedOptionBillion,
    suggestedTotalBillion,
    minAcceptedTotalBillion,
    timing,
  };
}

/**
 * 비FA 다년계약 및 프랜차이즈 스타 특별 재계약 대상 여부 판정
 * - 소속 국내 선수(1군·2군, 상무 복무 제외) 전체 대상
 * - 이미 다년·장기계약(잔여 2년 이상)이 유지 중인 선수(FA 다년·비FA 다년·특별 재계약 포함)는 제외
 * - 이미 차기 시즌 발효 예정 연장계약(pendingExtension) 또는 당해/차기 시즌 비FA 다년계약을 확정한 선수도 제외
 */
export function isEligibleForFranchiseSpecialResign(
  career: CareerSave,
  player: Player | undefined
): boolean {
  if (!player) return false;
  if (player.category !== '국내') return false;
  if (player.rosterTier !== '1군' && player.rosterTier !== '2군') return false;
  if (isMilitaryServing(player.militaryStatus)) return false;

  if (player.contract?.pendingExtension) {
    return false;
  }
  const yearsRem = player.contract?.yearsRemaining ?? 0;
  if (yearsRem >= 2 && player.contract?.status !== '만료') {
    return false;
  }
  const nextTargetSeason =
    (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season) ||
    career.phase === 'POSTSEASON'
      ? career.season + 1
      : career.season;
  if (
    player.franchiseLongTermSigned &&
    (player.contract?.years ?? 1) >= 2 &&
    player.contract?.status === '확정' &&
    (player.contract?.startSeason ?? 0) >= nextTargetSeason &&
    (player.contract?.endSeason ?? 0) >= nextTargetSeason
  ) {
    return false;
  }
  return true;
}

export const isEligibleForNonFaMultiYearContract = isEligibleForFranchiseSpecialResign;

export function proposeFranchiseLongTermContract(
  career: CareerSave,
  playerId: string,
  years: number,
  annualSalaryBillion: number,
  optionTotalBillion: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const target = career.players[playerId];
  if (!target || target.teamId !== career.playerTeamId) {
    throw new Error('소속 구단 선수를 찾을 수 없습니다.');
  }
  if (target.category !== '국내') {
    throw new Error('비FA 다년계약 및 특별 연장 계약은 국내 선수에게만 제안할 수 있습니다.');
  }
  if (target.rosterTier !== '1군' && target.rosterTier !== '2군') {
    throw new Error('현역 1군·2군 정식 등록 국내 선수에게만 비FA 다년계약을 제안할 수 있습니다.');
  }
  if (isMilitaryServing(target.militaryStatus)) {
    throw new Error('상무·군 복무 중인 선수에게는 비FA 다년계약을 제안할 수 없습니다.');
  }
  if (target.contract?.pendingExtension) {
    const ext = target.contract.pendingExtension;
    throw new Error(
      `${target.name} 선수는 이미 ${ext.startSeason}~${ext.endSeason}시즌 비FA 다년·특별 재계약이 확정되어 있습니다.`
    );
  }
  if ((target.contract?.yearsRemaining ?? 0) >= 2 && target.contract?.status !== '만료') {
    throw new Error(
      `${target.name} 선수는 이미 다년·장기계약(잔여 ${target.contract.yearsRemaining}년)이 체결되어 있어 다년 연장 대상이 아닙니다.`
    );
  }
  const nextTargetSeason =
    (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season) ||
    career.phase === 'POSTSEASON'
      ? career.season + 1
      : career.season;
  if (
    target.franchiseLongTermSigned &&
    (target.contract?.years ?? 1) >= 2 &&
    target.contract?.status === '확정' &&
    (target.contract?.startSeason ?? 0) >= nextTargetSeason &&
    (target.contract?.endSeason ?? 0) >= nextTargetSeason
  ) {
    throw new Error(
      `${target.name} 선수는 이미 ${nextTargetSeason}시즌 다년·특별 재계약을 완료했습니다.`
    );
  }
  const assessment = evaluateFranchiseStar(career, target);
  const isFranchiseStar = assessment.tier !== '일반';
  if (!Number.isFinite(years) || !Number.isInteger(years)) {
    throw new Error('계약 기간은 정수 연수로 입력해야 합니다.');
  }
  const timing = resolveNonFaContractTiming(career, target, years);
  const minSalBillion = getKboMinSalaryBillion(timing.startSeason);
  if (!Number.isFinite(annualSalaryBillion) || annualSalaryBillion < minSalBillion) {
    throw new Error(`연봉은 KBO 최저 연봉(${minSalBillion.toFixed(2)}억 원) 이상이어야 합니다.`);
  }
  if (!Number.isFinite(optionTotalBillion) || optionTotalBillion < 0) {
    throw new Error('옵션(인센티브) 금액은 0억 원 이상이어야 합니다.');
  }
  const quote = quoteNonFaMultiYearContract(career, target, years);
  const yearRange = quote.yearRange;
  if (years < yearRange.minYears || years > yearRange.maxYears) {
    throw new Error(
      yearRange.isVeteranShortTerm
        ? `계약 기간 현실성 제한: 만 ${target.age}세 ${target.name} 선수는 고령 베테랑으로 현실적인 ${yearRange.minYears}~${yearRange.maxYears}년 계약만 제안할 수 있습니다.`
        : `만 ${target.age}세 ${target.name} 선수의 ${isFranchiseStar ? '프랜차이즈 연장' : '비FA 다년'} 계약은 ${yearRange.minYears}~${yearRange.maxYears}년 범위로 제안해야 합니다.`
    );
  }

  const roundedAnnual = Number(annualSalaryBillion.toFixed(2));
  const roundedOptionTotal = Number(optionTotalBillion.toFixed(2));
  const annualOptionCap =
    roundedOptionTotal > 0 ? Number((roundedOptionTotal / years).toFixed(2)) : 0;
  const minAcceptedTotal = quote.minAcceptedTotalBillion;
  const offeredTotal = Number((roundedAnnual * years + roundedOptionTotal).toFixed(1));

  if (offeredTotal > 0 && roundedOptionTotal / offeredTotal > 0.4001) {
    const ratioPct = Math.round((roundedOptionTotal / offeredTotal) * 100);
    throw new Error(
      `비FA 다년계약의 옵션 비중은 총액의 40%를 초과할 수 없습니다. (현재 옵션 비중 ${ratioPct}% — 보장 연봉 비중을 높여주세요)`
    );
  }

  if (offeredTotal < minAcceptedTotal) {
    throw new Error(
      isFranchiseStar
        ? `${target.name}(${assessment.tier}) 선수가 잔류 의사는 있으나 조건이 부족하다고 판단했습니다. (제안 ${offeredTotal.toFixed(1)}억 / 최소 희망 총액 약 ${minAcceptedTotal.toFixed(1)}억)`
        : `${target.name} 선수가 비FA 다년계약 조건이 기대에 미치지 못한다고 거절했습니다. (제안 ${offeredTotal.toFixed(1)}억 / 최소 희망 총액 약 ${minAcceptedTotal.toFixed(1)}억)`
    );
  }

  const contractKindLabel = isFranchiseStar
    ? yearRange.isVeteranShortTerm
      ? '베테랑 재계약'
      : '장기계약'
    : '비FA 다년계약';

  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (draft) => {
    const p = draft.players[playerId];
    const team = draft.teams[draft.playerTeamId];
    const isoDate = getCurrentCareerDate(draft).isoDate;

    const draftTiming = resolveNonFaContractTiming(draft, p, years);
    const contractStartSeason = draftTiming.startSeason;
    const contractEndSeason = draftTiming.endSeason;
    const optionTarget = roundedOptionTotal > 0 ? buildNonFaOptionTarget(p) : undefined;
    const optionDesc =
      roundedOptionTotal > 0
        ? `옵션 총 ${roundedOptionTotal}억(연 ${annualOptionCap}억)`
        : '옵션 없음';
    const contractNote = isFranchiseStar
      ? `${contractStartSeason}~${contractEndSeason} 프랜차이즈 스타 ${contractKindLabel}(${years}년 총 ${offeredTotal}억 · ${optionDesc} · ${assessment.tier})`
      : `${contractStartSeason}~${contractEndSeason} 비FA 다년계약(${years}년 총 ${offeredTotal}억 · ${optionDesc})`;

    // KBO 비FA 다년계약은 계약금이 없으므로 체결 시점 현금 선차감 없음 (옵션은 시즌 성적 달성 시 지급)
    if (draftTiming.isDeferredExtension) {
      // 당해 시즌 연봉 계약이 이미 완료된 상태: 당해 연봉/샐러리캡을 덮어쓰지 않고 차기 시즌 발효 예약으로 저장
      p.contract = {
        ...p.contract,
        pendingExtension: {
          years,
          annualSalary: roundedAnnual,
          signingBonus: 0,
          incentiveTotalBillion: roundedOptionTotal > 0 ? roundedOptionTotal : undefined,
          incentiveBonusBillion: annualOptionCap > 0 ? annualOptionCap : undefined,
          incentiveTarget: optionTarget,
          totalValue: offeredTotal,
          startSeason: contractStartSeason,
          endSeason: contractEndSeason,
          signedSeason: draft.season,
          signedDate: isoDate,
          isFranchiseSpecial: isFranchiseStar,
          note: contractNote,
        },
      };
    } else {
      // 오프시즌 당해 연봉 미확정 상태: 당해 시즌부터 즉시 비FA 다년계약 발효
      p.contract = {
        ...p.contract,
        status: '확정',
        currency: 'KRW',
        years,
        yearsRemaining: years,
        annualSalary: roundedAnnual,
        signingBonus: 0,
        totalValue: offeredTotal,
        startSeason: contractStartSeason,
        endSeason: contractEndSeason,
        isFAEligible: false,
        faGrade: null,
        optionType: '없음',
        optionYearSalary: undefined,
        incentiveTarget: optionTarget,
        incentiveTotalBillion: roundedOptionTotal > 0 ? roundedOptionTotal : undefined,
        incentiveBonusBillion: annualOptionCap > 0 ? annualOptionCap : undefined,
        incentivePaid: false,
        optionBonusPaidBillion: 0,
        note: contractNote,
        pendingExtension: undefined,
      };
    }
    p.franchiseLongTermSigned = true;
    p.morale = '만족';
    p.tradeRequested = false;
    p.salaryNegotiationStatus = '협상완료';
    p.demandedSalaryBillion = undefined;

    if (isFranchiseStar) {
      // 팬 지지율 및 구단 평판 상승
      team.fanSentiment = Math.min(100, (team.fanSentiment ?? 65) + 6);
      team.clubReputation = Math.min(100, (team.clubReputation ?? 70) + 5);
      team.popularity = Math.min(100, team.popularity + 3);
      team.fanSentimentReason = `프랜차이즈 스타 ${p.name} ${years}년 ${contractKindLabel} 성사`;
    } else if (p.ability >= 76) {
      team.fanSentiment = Math.min(100, (team.fanSentiment ?? 65) + 2);
      team.clubReputation = Math.min(100, (team.clubReputation ?? 70) + 1);
      team.fanSentimentReason = `핵심 전력 ${p.name} ${years}년 비FA 다년계약 체결`;
    }

    const spanText = `${contractStartSeason}~${contractEndSeason}시즌`;
    const deferredDetailSuffix = draftTiming.isDeferredExtension
      ? ` · 당해 ${draft.season}시즌 연봉(${p.contract.annualSalary.toFixed(2)}억) 유지 후 ${contractStartSeason}시즌 발효`
      : ` · ${contractStartSeason}시즌 즉시 발효`;

    draft.transactionLogs.unshift({
      id: `tx-fran-ext-${Date.now()}`,
      date: isoDate,
      type: '계약',
      teamId: draft.playerTeamId,
      summary: isFranchiseStar
        ? `프랜차이즈 스타 ${contractKindLabel}: ${p.name}(${assessment.tier}) ${spanText} ${years}년 총 ${offeredTotal}억 (연봉 ${roundedAnnual}억 · ${optionDesc} · 계약금 없음)`
        : `비FA 다년계약 체결: ${p.name} ${spanText} ${years}년 총 ${offeredTotal}억 (연봉 ${roundedAnnual}억 · ${optionDesc} · 계약금 없음)`,
      detail: isFranchiseStar
        ? `팬 지지율 +6 · 구단 평판 +5${deferredDetailSuffix} · 옵션은 시즌 달성 시 지급 및 경쟁균형세 합산`
        : `선수 사기 상승${deferredDetailSuffix} · 옵션은 시즌 달성 시 지급 및 경쟁균형세 합산`,
    });

    if (isFranchiseStar || offeredTotal >= 15 || p.ability >= 75) {
      const newsSeason =
        draft.phase === 'OFFSEASON' && draft.offseasonRolledOverSeason !== draft.season
          ? draft.season + 1
          : draft.season;
      draft.newsFeed = [
        {
          id: `news-fran-ext-${Date.now()}`,
          season: newsSeason,
          date: isoDate,
          category: '이적·계약' as const,
          headline: isFranchiseStar
            ? yearRange.isVeteranShortTerm
              ? `[베테랑 잔류] ${KBO_TEAMS[draft.playerTeamId].shortName}, 레전드 ${p.name}과 ${spanText} ${years}년 ${offeredTotal}억 재계약`
              : `[종신 선언] ${KBO_TEAMS[draft.playerTeamId].shortName}, 프랜차이즈 스타 ${p.name}과 ${spanText} ${years}년 ${offeredTotal}억 장기 연장`
            : `[비FA 다년계약] ${KBO_TEAMS[draft.playerTeamId].shortName}, ${p.name}과 ${spanText} ${years}년 ${offeredTotal}억 연장 합의`,
          body: isFranchiseStar
            ? `${KBO_TEAMS[draft.playerTeamId].name}이 구단 상징 ${p.name}(${assessment.tier} · 소속 ${assessment.tenureSeasons}시즌) 선수와 ${spanText} ${years}년 총액 ${offeredTotal}억 원(연봉 ${roundedAnnual}억 · ${optionDesc} · 계약금 없음)에 ${contractKindLabel}을 체결했습니다.${draftTiming.isDeferredExtension ? ` 당해 ${draft.season}시즌 기존 연봉은 그대로 유지되며 ${contractStartSeason}시즌부터 연장 계약이 발효됩니다.` : ''} 팬들은 구단의 레전드 예우에 뜨거운 환호를 보내고 있습니다.`
            : `${KBO_TEAMS[draft.playerTeamId].name}이 ${p.name}(${p.position} · ${p.age}세) 선수와 ${spanText} ${years}년 총액 ${offeredTotal}억 원(연봉 ${roundedAnnual}억 · ${optionDesc} · 계약금 없음) 규모의 비FA 다년계약을 체결했습니다.${draftTiming.isDeferredExtension ? ` 당해 ${draft.season}시즌 기존 연봉은 그대로 유지되며 ${contractStartSeason}시즌부터 발효됩니다.` : ''}`,
          teamId: draft.playerTeamId,
          isHighlight: isFranchiseStar || offeredTotal >= 40,
        },
        ...(draft.newsFeed ?? []),
      ].slice(0, 120);
    }
    draft.updatedAt = new Date().toISOString();
  });

  const timingNotice = timing.isDeferredExtension
    ? ` (${timing.startSeason}~${timing.endSeason}시즌 발효 · 당해 ${career.season}시즌 연봉 유지)`
    : ` (${timing.startSeason}~${timing.endSeason}시즌 즉시 발효)`;

  return {
    nextCareer,
    backupSnapshot,
    message: isFranchiseStar
      ? `${target.name}(${assessment.tier}) 선수와 ${years}년 총 ${offeredTotal}억 원(옵션 ${roundedOptionTotal}억 · 계약금 없음) 프랜차이즈 ${contractKindLabel}을 체결했습니다!${timingNotice}`
      : `${target.name} 선수와 ${years}년 총 ${offeredTotal}억 원(옵션 ${roundedOptionTotal}억 · 계약금 없음) 비FA 다년계약을 체결했습니다!${timingNotice}`,
  };
}

export const proposeNonFaMultiYearContract = proposeFranchiseLongTermContract;

// =============================================================================
// 4. PERMANENT RETIRED NUMBER REVIEW COMMITTEE (영구결번 심사 · WAR 60+ & ~10시즌)
// =============================================================================

export const RETIRED_NUMBER_MIN_CAREER_WAR = 60.0;
export const RETIRED_NUMBER_MIN_CLUB_TENURE = 9; // 10시즌 가까이(최소 9시즌 이상)
export const RETIRED_NUMBER_UNANIMOUS_WAR = 70.0;
export const RETIRED_NUMBER_UNANIMOUS_TENURE = 10;

/**
 * 선수의 KBO 통산 누적 추정 WAR 산출 (현재 시즌 실시간 기록 포함 · Statiz KBO WAR 스케일 보정)
 */
export function estimatePlayerCareerWar(player: Player): number {
  const calcBatterWar = (live: {
    AB?: number;
    PA?: number;
    BB?: number;
    H?: number;
    HR?: number;
    SB?: number;
    R?: number;
  }): number => {
    const ab = live.AB ?? 0;
    const pa = Math.max(live.PA ?? 0, ab + (live.BB ?? 0));
    if (pa <= 0 || ab <= 0) return 0;
    const h = live.H ?? 0;
    const hr = live.HR ?? 0;
    const effBbHbp = Math.max(live.BB ?? 0, Math.round(Math.max(0, pa - ab) * 0.88));
    const obp = (h + effBbHbp) / pa;
    const slg = (h + hr * 3 + Math.max(0, h - hr) * 0.22) / ab;
    const ops = obp + slg;

    const posBonusPer500: Partial<Record<Position, number>> = {
      C: 0.9,
      SS: 0.75,
      CF: 0.55,
      '2B': 0.35,
      '3B': 0.25,
      RF: 0.0,
      LF: -0.15,
      '1B': -0.35,
      DH: -0.65,
    };
    const battingRuns = ((ops - 0.725) * 140 + 15.5) * (pa / 500);
    const baserunningRuns =
      (live.SB ?? 0) * 0.16 + Math.max(0, (live.R ?? 0) - hr * 1.4 - h * 0.42) * 0.08;
    const batPos: Position =
      player.position === 'SP' || player.position === 'RP' || player.position === 'CL'
        ? player.twoWaySecondaryPosition ?? 'DH'
        : player.position;
    const posAdj = (posBonusPer500[batPos] ?? 0) * (pa / 500);
    return Math.max(-5, (battingRuns + baserunningRuns) / 10.2 + posAdj);
  };

  const calcPitcherWar = (live: {
    outs?: number;
    ER: number;
    H: number;
    BB: number;
    SV?: number;
    HLD?: number;
    SO?: number;
    G: number;
  }): number => {
    const outs = live.outs ?? 0;
    if (outs <= 0) return 0;
    const ip = outs / 3;
    const era = (live.ER * 9) / ip;
    const whip = (live.H + live.BB) / ip;
    const sv = live.SV ?? 0;
    const hld = live.HLD ?? 0;
    const so = live.SO ?? 0;
    const isReliever = sv >= 40 || hld >= 50 || (live.G > 0 && ip / live.G < 2.2);
    const replacementEra = isReliever ? 5.25 : 5.65;
    const runsSaved = ((replacementEra - era) * ip) / 9 + (1.42 - whip) * (ip / 38) + so * 0.025;
    const leverageBonus = isReliever ? sv * 0.045 + hld * 0.032 : 0;
    return Math.max(-5, runsSaved / 9.6 + leverageBonus);
  };

  if (player.isTwoWay) {
    const dual = getTwoWayLiveCareerStats(player);
    const batWar = calcBatterWar(dual.batting);
    const pitWar = calcPitcherWar(dual.pitching);
    return Number(Math.max(-5, batWar + pitWar).toFixed(1));
  }

  const live = getLiveCareerStats(player);
  if ('AB' in live) {
    return Number(calcBatterWar(live).toFixed(1));
  }
  return Number(calcPitcherWar(live).toFixed(1));
}

/**
 * KBO 단일 구단 원클럽맨 여부 판별 (MLB·마이너·해외 경력은 무관!)
 * - KBO에서 2개 이상 구단에 소속된 이력(강민후 롯데→삼성, 최형욱 삼성→KIA→삼성, 양의진 두산→NC→두산 등)이 있으면 false
 * - MLB/해외 진출 후 원래 KBO 구단으로 복귀한 경우(류현준 한화→MLB→한화, 김광훈 SSG→MLB→SSG, 양현중 KIA→MLB→KIA 등)는 true
 * - 상무·경찰청 등 군복무 팀은 KBO 타 구단 이적으로 보지 않음
 */
export function evaluateKboOneClubManStatus(player: Player): {
  isOneClubMan: boolean;
  kboClubs: TeamId[];
  hasMlbHistory: boolean;
  reason: string;
} {
  const kboClubSet = new Set<TeamId>();
  let hasMlbHistory = false;

  const isMilitaryClubLabel = (label?: string): boolean => {
    const s = (label ?? '').trim();
    return s.includes('상무') || s.includes('경찰') || s.includes('국군');
  };

  const collectHistory = (entries?: Player['careerTeamHistory']) => {
    for (const h of entries ?? []) {
      const isOverseas = (Boolean(h.league) && h.league !== 'KBO') || Boolean(h.mlbTeamName);
      if (isOverseas) {
        if (h.league === 'MLB' || h.league === 'MiLB' || Boolean(h.mlbTeamName)) {
          hasMlbHistory = true;
        }
        continue;
      }
      if (isMilitaryClubLabel(h.teamLabel)) continue;
      if (h.teamId && ALL_TEAM_IDS.includes(h.teamId)) {
        kboClubSet.add(h.teamId);
      }
    }
  };

  collectHistory(player.careerTeamHistory);

  if (ALL_TEAM_IDS.includes(player.teamId)) {
    kboClubSet.add(player.teamId);
  }
  if (
    player.formerTeamId &&
    ALL_TEAM_IDS.includes(player.formerTeamId) &&
    player.formerTeamId !== player.teamId
  ) {
    kboClubSet.add(player.formerTeamId);
  }

  const isRealNonVirtual = player.originType !== 'virtual' && !player.rookieInfo?.draftId;
  const realProfile = isRealNonVirtual
    ? findRealPlayerClubProfile(player.name, player.teamId, {
        id: player.id,
        age: player.age,
        serviceYears: player.serviceYears,
        originType: player.originType,
        draftYear: player.acquisitionInfo?.draftYear,
      })
    : undefined;
  if (realProfile) {
    collectHistory(realProfile.history);
  }

  // 1군 데뷔 전에 트레이드로 떠난 구단은 원클럽맨 심사에서 제외 (유망주 시절 이적 허용)
  const historyRows = player.careerTeamHistory ?? [];
  const preDebutClubs = new Set(
    historyRows
      .filter((h) => h.leftBeforeFirstTeamDebut && h.teamId && h.teamId !== player.teamId)
      .map((h) => h.teamId as TeamId)
      .filter((id) => !historyRows.some((h) => h.teamId === id && !h.leftBeforeFirstTeamDebut))
  );
  for (const id of preDebutClubs) kboClubSet.delete(id);

  const kboClubs = Array.from(kboClubSet);
  if (kboClubs.length > 1) {
    const clubNames = kboClubs.map((id) => KBO_TEAMS[id]?.shortName ?? id).join('·');
    return {
      isOneClubMan: false,
      kboClubs,
      hasMlbHistory,
      reason: `KBO 타 구단 이적 이력(${clubNames}) — 원클럽맨 전용 영구결번 대상 제외`,
    };
  }

  if (realProfile && realProfile.isOneClubMan === false) {
    return {
      isOneClubMan: false,
      kboClubs,
      hasMlbHistory,
      reason: 'KBO 타 구단 이적 이력 보유 — 원클럽맨 전용 영구결번 대상 제외',
    };
  }

  if (
    realProfile &&
    realProfile.expectedTeamId &&
    realProfile.expectedTeamId !== player.teamId &&
    !preDebutClubs.has(realProfile.expectedTeamId)
  ) {
    const clubNames = Array.from(new Set([realProfile.expectedTeamId, player.teamId]))
      .map((id) => KBO_TEAMS[id]?.shortName ?? id)
      .join('·');
    return {
      isOneClubMan: false,
      kboClubs: Array.from(new Set([realProfile.expectedTeamId, player.teamId])),
      hasMlbHistory,
      reason: `KBO 타 구단 이적 이력(${clubNames}) — 원클럽맨 전용 영구결번 대상 제외`,
    };
  }

  if (
    player.category === '국내' &&
    player.isOneClubMan === false &&
    !realProfile?.isOneClubMan
  ) {
    return {
      isOneClubMan: false,
      kboClubs,
      hasMlbHistory,
      reason: 'KBO 타 구단 이적 이력 보유 — 원클럽맨 전용 영구결번 대상 제외',
    };
  }

  if (
    player.category === '국내' &&
    player.acquisitionInfo?.type === 'FA/트레이드' &&
    !realProfile?.isOneClubMan &&
    player.isOneClubMan !== true
  ) {
    return {
      isOneClubMan: false,
      kboClubs,
      hasMlbHistory,
      reason: '타 구단 FA·트레이드 영입 선수 — 원클럽맨 전용 영구결번 대상 제외',
    };
  }

  return {
    isOneClubMan: true,
    kboClubs,
    hasMlbHistory,
    reason: hasMlbHistory
      ? `KBO ${KBO_TEAMS[player.teamId]?.shortName ?? player.teamId} 원클럽맨 충족 (APB 경력 무관)`
      : `KBO ${KBO_TEAMS[player.teamId]?.shortName ?? player.teamId} 원클럽맨 충족`,
  };
}

export function evaluateRetiredNumberReview(
  career: CareerSave,
  player: Player
): RetiredNumberReviewResult {
  const assessment = evaluateFranchiseStar(career, player);
  const oneClub = evaluateKboOneClubManStatus(player);
  const careerWar = estimatePlayerCareerWar(player);
  const clubTenure = assessment.tenureSeasons;
  const careerScore = Math.min(40, Math.round((Math.max(0, careerWar) / RETIRED_NUMBER_MIN_CAREER_WAR) * 40));
  const tenureScore = Math.min(30, Math.round((clubTenure / RETIRED_NUMBER_UNANIMOUS_TENURE) * 30));
  const contributionScore = Math.min(30, assessment.contributionPoints);
  const totalScore = Math.min(100, careerScore + tenureScore + contributionScore);

  const reasons: string[] = [];
  reasons.push(`KBO 원클럽맨 자격: ${oneClub.reason}`);
  reasons.push(
    `통산 추정 WAR: ${careerWar.toFixed(1)} (기준 ${RETIRED_NUMBER_MIN_CAREER_WAR.toFixed(1)} 이상 · ${careerScore}/40점)`
  );
  reasons.push(
    `구단 소속 기간: ${clubTenure}시즌 (기준 ${RETIRED_NUMBER_MIN_CLUB_TENURE}~${RETIRED_NUMBER_UNANIMOUS_TENURE}시즌 이상 · ${tenureScore}/30점)`
  );
  reasons.push(`구단 공헌도(수상·우승·상징성): ${contributionScore}/30점`);

  let verdict: RetiredNumberReviewResult['verdict'] = '보류';
  if (!oneClub.isOneClubMan) {
    verdict = '보류';
    reasons.push(
      `영구결번 제외: ${oneClub.reason} — 명예의 전당 헌액만 권장`
    );
  } else if (
    careerWar >= RETIRED_NUMBER_UNANIMOUS_WAR &&
    clubTenure >= RETIRED_NUMBER_UNANIMOUS_TENURE
  ) {
    verdict = '만장일치 영구결번 추천';
    reasons.push(
      `심사위원회 전원 찬성 — KBO 원클럽맨 · 통산 WAR ${careerWar.toFixed(1)} · 구단 ${clubTenure}시즌의 대업적으로 영구결번 강력 추천`
    );
  } else if (
    careerWar >= RETIRED_NUMBER_MIN_CAREER_WAR &&
    clubTenure >= RETIRED_NUMBER_MIN_CLUB_TENURE
  ) {
    verdict = '심사 통과';
    reasons.push(
      `영구결번 공식 기준(KBO 원클럽맨 · 통산 WAR ${RETIRED_NUMBER_MIN_CAREER_WAR}+ · 구단 ${RETIRED_NUMBER_MIN_CLUB_TENURE}~${RETIRED_NUMBER_UNANIMOUS_TENURE}시즌+) 충족 — 단장 최종 승인으로 영구결번 지정 가능`
    );
  } else {
    const gaps: string[] = [];
    if (careerWar < RETIRED_NUMBER_MIN_CAREER_WAR) {
      gaps.push(`WAR ${(RETIRED_NUMBER_MIN_CAREER_WAR - careerWar).toFixed(1)} 부족`);
    }
    if (clubTenure < RETIRED_NUMBER_MIN_CLUB_TENURE) {
      gaps.push(`소속 ${RETIRED_NUMBER_MIN_CLUB_TENURE - clubTenure}시즌 부족`);
    }
    reasons.push(
      `영구결번 기준(KBO 원클럽맨 · 통산 WAR ${RETIRED_NUMBER_MIN_CAREER_WAR} 이상 & 구단 ${RETIRED_NUMBER_MIN_CLUB_TENURE}~${RETIRED_NUMBER_UNANIMOUS_TENURE}시즌 이상) 미달 (${gaps.join(' · ')}) — 명예의 전당 헌액만 권장`
    );
  }

  const hasValidUniformNum =
    typeof player.uniformNumber === 'number' && Number.isInteger(player.uniformNumber) && player.uniformNumber >= 0;
  const alreadyRetiredNum =
    hasValidUniformNum &&
    Boolean(
      career.leagueHistory?.retiredNumbers?.some(
        (r) => r.teamId === player.teamId && r.number === player.uniformNumber
      ) ||
        career.retirementCeremonies?.some(
          (c) =>
            c.teamId === player.teamId &&
            c.numberRetired &&
            c.uniformNumber === player.uniformNumber
        )
    );
  if (alreadyRetiredNum) {
    reasons.unshift(`#${player.uniformNumber} 번호는 이미 구단 영구결번으로 지정되어 있습니다.`);
  }

  return {
    playerId: player.id,
    playerName: player.name,
    teamId: player.teamId,
    uniformNumber: player.uniformNumber ?? 0,
    careerWar,
    tenureSeasons: clubTenure,
    isOneClubMan: oneClub.isOneClubMan,
    kboClubs: oneClub.kboClubs,
    totalScore,
    careerScore,
    contributionScore,
    tenureScore,
    verdict,
    eligible:
      !alreadyRetiredNum &&
      oneClub.isOneClubMan &&
      verdict !== '보류' &&
      hasValidUniformNum,
    reasons,
  };
}

export const LIFETIME_ONE_CLUB_FA_ICONS: Record<string, TeamId> = {
  류현준: '한화',
  김광훈: 'SSG',
  양현중: 'KIA',
  최진: 'SSG',
  오지훈: 'LG',
  구자우: '삼성',
  정수범: '두산',
  전준욱: '롯데',
  박민욱: 'NC',
  고영필: 'KT',
};

/**
 * 김광훈·류현준·양현중·최진·오지훈 등 KBO 원클럽맨 프랜차이즈 상징 레전드가
 * FA 자격을 취득했을 때 타 구단으로 이적하지 않고 원소속팀과 재계약 잔류를 최우선으로 선택해야 하는지 판정합니다.
 * - 구단이 직접 웨이버/방출(releasedAfter2026)한 경우는 예외적으로 타 구단 계약 허용
 * - MLB 등 해외 진출 경력은 무관하며 KBO 원소속 원클럽맨 자격 기준
 */
export function isLifetimeOneClubFaRetentionPlayer(
  career: CareerSave,
  player: Player,
  formerTeamId?: TeamId
): { isLifetimeAnchor: boolean; teamId: TeamId; reason: string } {
  const originTeam = formerTeamId ?? player.formerTeamId ?? player.teamId;
  if (player.category !== '국내' || player.releasedAfter2026) {
    return { isLifetimeAnchor: false, teamId: originTeam, reason: '' };
  }

  const oneClub = evaluateKboOneClubManStatus(player);
  if (!oneClub.isOneClubMan) {
    return { isLifetimeAnchor: false, teamId: originTeam, reason: '' };
  }

  // 1) KBO 대표 종신 원클럽맨 상징 레전드 (류현준·김광훈·양현중·최진·오지훈·구자우·정수범·전준욱·박민욱·고영필)
  const iconTeam = LIFETIME_ONE_CLUB_FA_ICONS[player.name];
  if (iconTeam && iconTeam === originTeam && player.originType !== 'virtual' && !player.rookieInfo?.draftId) {
    return {
      isLifetimeAnchor: true,
      teamId: originTeam,
      reason: `${KBO_TEAMS[originTeam].name} 종신 프랜차이즈 원클럽맨 — 원소속팀 재계약 최우선`,
    };
  }

  // 2) 다시즌 진행 중 성장한 차세대 원클럽맨 프랜차이즈 레전드 (구단 9시즌+ & 프랜차이즈 S등급 88+ 또는 통산 WAR 45+)
  const assessment = evaluateFranchiseStar(career, player);
  const careerWar = estimatePlayerCareerWar(player);
  if (assessment.tenureSeasons >= 9 && (assessment.score >= 88 || careerWar >= 45.0)) {
    return {
      isLifetimeAnchor: true,
      teamId: originTeam,
      reason: `${KBO_TEAMS[originTeam].name} ${assessment.tenureSeasons}시즌 원클럽맨 프랜차이즈 레전드 — 원소속팀 잔류 희망`,
    };
  }

  return { isLifetimeAnchor: false, teamId: originTeam, reason: '' };
}

export function approveRetiredNumberReview(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const player = career.players[playerId];
  if (!player || player.teamId !== career.playerTeamId) {
    throw new Error('심사 대상 구단 선수를 찾을 수 없습니다.');
  }
  const review = evaluateRetiredNumberReview(career, player);
  const hasValidNum =
    typeof player.uniformNumber === 'number' && Number.isInteger(player.uniformNumber) && player.uniformNumber >= 0;
  const alreadyRetiredCheck =
    hasValidNum &&
    Boolean(
      career.leagueHistory?.retiredNumbers?.some(
        (r) => r.teamId === career.playerTeamId && r.number === player.uniformNumber
      ) ||
        career.retirementCeremonies?.some(
          (c) =>
            c.teamId === career.playerTeamId &&
            c.numberRetired &&
            c.uniformNumber === player.uniformNumber
        )
    );
  if (alreadyRetiredCheck) {
    throw new Error(`#${player.uniformNumber} 번호는 이미 영구결번으로 지정 완료되었습니다.`);
  }
  if (!review.eligible) {
    throw new Error(
      review.isOneClubMan === false
        ? `${player.name} 선수는 KBO 타 구단 이적 이력이 있어 영구결번 지정이 불가합니다. (KBO 한 구단 원클럽맨만 영구결번 가능 · APB 경력 무관)`
        : `${player.name} 선수는 영구결번 심사 기준을 충족하지 못했습니다. (WAR ${(review.careerWar ?? 0).toFixed(1)} · 구단 ${review.tenureSeasons ?? 0}시즌 · ${review.verdict})`
    );
  }

  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (draft) => {
    const p = draft.players[playerId];
    const team = draft.teams[draft.playerTeamId];
    const isoDate = getCurrentCareerDate(draft).isoDate;
    const num = p.uniformNumber;

    if (!draft.leagueHistory) {
      draft.leagueHistory = { retiredNumbers: [], hallOfFame: [], trophies: [], clubRecords: [] };
    }
    const alreadyRetired =
      typeof num === 'number' &&
      draft.leagueHistory.retiredNumbers.some(
        (r) => r.teamId === draft.playerTeamId && r.number === num
      );
    const summaryText = `${review.verdict} (${review.totalScore}점 · 소속 ${getPlayerClubTenureSeasons(p)}시즌)`;
    if (!alreadyRetired && typeof num === 'number' && num >= 0) {
      draft.leagueHistory.retiredNumbers.unshift({
        teamId: draft.playerTeamId,
        number: num,
        playerName: p.name,
        position: p.position,
        retiredSeason: draft.season,
        careerSummary: summaryText,
      });
    }

    // 리그 명예의 전당(hallOfFame)도 함께 동기화
    const inLeagueHof = draft.leagueHistory.hallOfFame.some(
      (h) => h.playerId === p.id || (h.playerName === p.name && h.teamId === draft.playerTeamId)
    );
    if (!inLeagueHof) {
      draft.leagueHistory.hallOfFame.push({
        playerId: p.id,
        playerName: p.name,
        teamId: draft.playerTeamId,
        position: p.position,
        inductedSeason: draft.season,
        careerSummary: summaryText,
      });
    }

    // 동일 구단 현역 선수 중 방금 영구결번 지정된 등번호 착용자 즉시 재배정
    if (typeof num === 'number' && num >= 0) {
      const extraRetired = [
        ...(REAL_KBO_RETIRED_NUMBERS[draft.playerTeamId] ?? []),
        ...draft.leagueHistory.retiredNumbers
          .filter((r) => r.teamId === draft.playerTeamId)
          .map((r) => r.number),
        ...(draft.retirementCeremonies ?? [])
          .filter((c) => c.teamId === draft.playerTeamId && c.numberRetired && typeof c.uniformNumber === 'number')
          .map((c) => c.uniformNumber!),
      ];
      for (const pl of Object.values(draft.players)) {
        if (
          pl.teamId === draft.playerTeamId &&
          pl.id !== p.id &&
          pl.uniformNumber === num &&
          (pl.rosterTier === '1군' || pl.rosterTier === '2군' || pl.rosterTier === '육성' || pl.rosterTier === '대기')
        ) {
          pl.uniformNumber = undefined;
          const reassigned = allocateTeamUniformNumber(
            draft.players,
            draft.playerTeamId,
            pl.rosterTier === '육성',
            undefined,
            extraRetired
          );
          pl.uniformNumber = reassigned;
          pl.uniformChangeNote = `#${num} 영구결번 지정 → #${reassigned} 자동 재배정`;
        }
      }
    }

    // 구단 명예의 전당 기록 업데이트
    ensureClubLegendsHallOfFameInPlace(draft);
    const existingHof = draft.clubLegendsHof?.find((l) => l.playerId === p.id);
    if (existingHof) {
      existingHof.retiredNumberApproved = true;
    } else {
      inductPlayerToClubLegendsHofInPlace(draft, p, true);
    }

    // 은퇴식 레코드도 영구결번 승인 표시
    const cer = (draft.retirementCeremonies ?? []).find((c) => c.playerId === p.id);
    if (cer) {
      cer.numberRetired = true;
      cer.acknowledged = true;
    }

    team.clubReputation = Math.min(100, (team.clubReputation ?? 70) + 6);
    team.fanSentiment = Math.min(100, (team.fanSentiment ?? 65) + 5);

    draft.transactionLogs.unshift({
      id: `tx-ret-num-${Date.now()}`,
      date: isoDate,
      type: '면담',
      teamId: draft.playerTeamId,
      summary: `[영구결번 확정] ${p.name} #${num} 영구결번 지정 (${review.verdict} · ${review.totalScore}점)`,
      detail: '향후 구단 내 등번호 배정에서 영구 제외 · 구단 레전드 명예의 전당 헌액 완료',
    });

    draft.newsFeed = [
      {
        id: `news-ret-num-${Date.now()}`,
        season: draft.season,
        date: isoDate,
        category: '수상·이달의선수' as const,
        headline: `[영구결번 지정] ${KBO_TEAMS[draft.playerTeamId].name}, ${p.name} 등번호 #${num} 영구결번 확정`,
        body: `${KBO_TEAMS[draft.playerTeamId].name} 영구결번 심사위원회가 통산 기록과 구단 공헌도(${review.totalScore}점 · ${review.verdict})를 검토해 ${p.name}의 등번호 ${num}번을 구단 영구결번으로 지정했습니다.`,
        teamId: draft.playerTeamId,
        isHighlight: true,
      },
      ...(draft.newsFeed ?? []),
    ].slice(0, 120);
    draft.updatedAt = new Date().toISOString();
  });

  return {
    nextCareer,
    backupSnapshot,
    message: `${player.name} 선수의 등번호 #${review.uniformNumber} 영구결번이 확정되어 구단 레전드 명예의 전당에 등재되었습니다!`,
  };
}

// =============================================================================
// 5. POST-RETIREMENT STAFF RE-HIRING (은퇴 후 감독·코치·스카우트 재영입)
// =============================================================================

export function signRetiredLegendAsStaff(
  career: CareerSave,
  playerId: string,
  role: CoachRole | '스카우트'
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const p = career.players[playerId];
  if (!p) throw new Error('은퇴 선수를 찾을 수 없습니다.');
  if (p.rosterTier !== '은퇴') {
    throw new Error(`${p.name} 선수는 아직 현역 선수입니다. 은퇴 후 지도자·스카우트로 재영입할 수 있습니다.`);
  }
  if (p.hiredPostRetirementRole) {
    throw new Error(`${p.name} 레전드는 이미 ${p.hiredPostRetirementRole} 직책으로 재영입되었습니다.`);
  }
  for (const tid of getActiveTeamIds(career)) {
    const existingStaff = (career.coaches[tid] ?? []).find(
      (c) => c.id.includes(p.id) || c.name === p.name
    );
    if (existingStaff) {
      throw new Error(
        `${p.name} 레전드는 이미 ${KBO_TEAMS[tid].name} ${existingStaff.role} 직책으로 재직 중입니다.`
      );
    }
  }

  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (draft) => {
    const retired = draft.players[playerId];
    const teamId = draft.playerTeamId;
    const team = draft.teams[teamId];
    const isoDate = getCurrentCareerDate(draft).isoDate;
    const assessment = evaluateFranchiseStar(draft, retired);

    retired.hiredPostRetirementRole = role;

    if (role === '스카우트') {
      // 스카우트 영입 -> 구단 전력분석/스카우트 역량 영구 상승
      draft.analyticsStaffBonus = Math.min(10, (draft.analyticsStaffBonus ?? 3) + 2);
      team.clubReputation = Math.min(100, (team.clubReputation ?? 70) + 3);
      team.fanSentiment = Math.min(100, (team.fanSentiment ?? 65) + 3);
      // 동일 레전드가 FA 코치 풀·은퇴 진로 추적기에 중복 잔류해 타 AI 구단에 이중 선임되지 않도록 동기화
      if (Array.isArray(draft.faCoaches)) {
        draft.faCoaches = draft.faCoaches.filter(
          (c) => c.name !== retired.name && !c.id.includes(retired.id)
        );
      }
      const retEntry = draft.retiredCareerTracker?.find(
        (r) => r.playerId === retired.id || r.playerName === retired.name
      );
      if (retEntry) {
        retEntry.careerPath = '스카우트';
        retEntry.currentAffiliation = KBO_TEAMS[teamId].name;
        retEntry.currentRoleLabel = '스카우트';
      }
    } else {
      // 감독 또는 파트 코치로 정식 합류 (기존 동일 보직 교체 → 교체된 코치는 FA 코치 풀로 이동)
      const staffList = draft.coaches[teamId] ?? [];
      const displaced = staffList.filter((c) => c.role === role);
      if (displaced.length > 0) {
        let nextFa: Coach[];
        if (Array.isArray(draft.faCoaches)) {
          nextFa = [...draft.faCoaches];
        } else {
          const activeNames = collectOccupiedRealCoachSeedNames(draft, { includeFa: false });
          nextFa = REAL_FA_COACH_SEEDS.filter((s) => !activeNames.has(s.name)).map((s, idx) =>
            toCoach(s, 'FA', `fa-${s.role}-${idx}-${s.name}`, false, false)
          );
        }
        for (const oldCoach of displaced) {
          if (!nextFa.some((c) => c.id === oldCoach.id || c.name === oldCoach.name)) {
            nextFa.push({
              ...oldCoach,
              teamId: 'FA',
              confirmed: false,
              isIncumbent: false,
              isActingManager: false,
            });
          }
        }
        draft.faCoaches = nextFa;
      }
      const coachAbility = Math.max(
        76,
        Math.min(89, Math.round(72 + (retired.ability - 62) * 0.45 + (assessment.tier === '레전드' ? 4 : 2)))
      );
      const newCoach: Coach = {
        id: `coach-legend-${draft.season}-${retired.id}`,
        teamId,
        role,
        name: retired.name,
        nationality: retired.nationality ?? '한국',
        isVirtual: false,
        ability: coachAbility,
        contractYears: role === '감독' ? 3 : 2,
        annualSalaryBillion: role === '감독' ? 3.2 : 1.5,
        signingBonusBillion: role === '감독' ? 1.5 : 0.4,
        totalBillion: role === '감독' ? 11.1 : 3.4,
        confirmed: true,
        isIncumbent: true,
        careerNote: `${KBO_TEAMS[retired.teamId].shortName} ${assessment.tier} 은퇴 후 ${role} 재영입`,
        roleSummary: `프랜차이즈 레전드 출신 ${role} — 선수단 결속력 및 유망주 육성 강화`,
        tacticalStyle: retired.role === '투수' ? '투수전·불펜운용' : '빅볼·공격야구',
        devSpecialty: retired.role === '투수' ? '제구·변화구' : '컨택·선구안',
        tacticalRating: Math.min(92, coachAbility + 2),
        developmentRating: Math.min(94, coachAbility + 4),
        subRatings: buildCoachSubRatings(role, coachAbility, retired.name),
      };
      draft.coaches[teamId] = [...staffList.filter((c) => c.role !== role), newCoach];
      // 동일 레전드가 FA 코치 풀·은퇴 진로 추적기에 중복 잔류해 타 AI 구단에 이중 선임되지 않도록 동기화
      if (Array.isArray(draft.faCoaches)) {
        draft.faCoaches = draft.faCoaches.filter(
          (c) => c.name !== retired.name && !c.id.includes(retired.id)
        );
      }
      const retEntry = draft.retiredCareerTracker?.find(
        (r) => r.playerId === retired.id || r.playerName === retired.name
      );
      if (retEntry) {
        retEntry.careerPath = '프로야구 코치';
        retEntry.currentAffiliation = KBO_TEAMS[teamId].name;
        retEntry.currentRoleLabel = role;
        retEntry.coachId = newCoach.id;
      }
      if (newCoach.signingBonusBillion > 0) {
        draft.finances.krwUnpaidBillion = Number(
          ((draft.finances.krwUnpaidBillion ?? 0) + newCoach.signingBonusBillion).toFixed(2)
        );
        draft.finances.obligations = draft.finances.obligations ?? [];
        draft.finances.obligations.push({
          id: `ob-legend-staff-${newCoach.id}-${Date.now()}`,
          label: `레전드 지도자 선임 계약금 · ${newCoach.role} ${newCoach.name} ${newCoach.contractYears}년 (총 ${newCoach.totalBillion.toFixed(1)}억 중 계약금 ${newCoach.signingBonusBillion.toFixed(1)}억)`,
          currency: 'KRW',
          amount: newCoach.signingBonusBillion,
          paidAmount: 0,
        });
        autoSettleUnpaidObligationsInPlace(draft, { dateIso: isoDate, logSummary: false });
      }
      team.clubReputation = Math.min(100, (team.clubReputation ?? 70) + 4);
      team.fanSentiment = Math.min(100, (team.fanSentiment ?? 65) + 4);
    }

    ensureClubLegendsHallOfFameInPlace(draft);
    const hofEntry = draft.clubLegendsHof?.find((l) => l.playerId === retired.id);
    if (hofEntry) {
      hofEntry.hiredAsStaffRole = role;
    }

    draft.transactionLogs.unshift({
      id: `tx-legend-staff-${Date.now()}`,
      date: isoDate,
      type: '계약',
      teamId,
      summary: `[레전드 지도자 계약] ${retired.name}, 은퇴 후 ${KBO_TEAMS[teamId].shortName} ${role} 합류`,
      detail:
        role === '스카우트'
          ? '구단 스카우트·전력분석 역량 +2 · 팬 지지율 +3 · 구단 평판 +3'
          : `구단 공식 ${role} 취임 · 구단 평판 +4 · 팬 지지율 +4`,
    });

    draft.newsFeed = [
      {
        id: `news-legend-staff-${Date.now()}`,
        season: draft.season,
        date: isoDate,
        category: '이적·계약' as const,
        headline: `[레전드 귀환] ${KBO_TEAMS[teamId].shortName}, 은퇴 스타 ${retired.name} ${role} 선임`,
        body: `${KBO_TEAMS[teamId].name}이 현역에서 은퇴한 프랜차이즈 스타 ${retired.name}을(를) ${role}(으)로 재영입했습니다. 구단 전통 계승과 젊은 선수단 지도에 큰 힘이 될 전망입니다.`,
        teamId,
        isHighlight: true,
      },
      ...(draft.newsFeed ?? []),
    ].slice(0, 120);
    draft.updatedAt = new Date().toISOString();
  });

  return {
    nextCareer,
    backupSnapshot,
    message: `${p.name} 레전드를 구단 ${role}(으)로 재영입했습니다!`,
  };
}

// =============================================================================
// 6. CLUB LEGENDS HALL OF FAME (구단 레전드 명예의 전당 영구 보존)
// =============================================================================

export function ensureClubLegendsHallOfFameInPlace(career: CareerSave): ClubLegendRecord[] {
  if (!Array.isArray(career.clubLegendsHof)) {
    career.clubLegendsHof = [];
  }
  if (career.clubLegendsHof.length === 0) {
    // 10개 구단 실제 역대 은퇴 레전드를 명예의 전당 기본 아카이브로 시드
    for (const item of REAL_KBO_HISTORICAL_LEGENDS) {
      career.clubLegendsHof.push({
        id: `hof-base-${item.teamId}-${item.uniformNumber ?? item.playerName}`,
        playerId: `historical-${item.teamId}-${item.uniformNumber ?? item.playerName}`,
        playerName: resolveCustomRetiredLegendName(item.teamId, item.uniformNumber, item.playerName),
        teamId: item.teamId,
        position: item.role === '투수' ? 'SP' : '1B',
        uniformNumber: item.uniformNumber,
        inductedSeason: item.retiredYear ?? 2020,
        tenureSeasons: 14,
        franchiseTier: '레전드',
        retiredNumberApproved: Boolean(item.uniformNumber),
        careerSummary: applyCustomHistoryName(`${item.careerSummary} (${item.notableStats})`),
        isHistoricalBaseline: true,
      });
    }
  }
  return career.clubLegendsHof;
}

export function inductPlayerToClubLegendsHofInPlace(
  career: CareerSave,
  player: Player,
  retiredNumberApproved: boolean
): void {
  const list = ensureClubLegendsHallOfFameInPlace(career);
  if (list.some((r) => r.playerId === player.id)) return;
  const assess = evaluateFranchiseStar(career, player);
  if (assess.tier === '일반' && !retiredNumberApproved) return;

  const summary = (() => {
    if (player.isTwoWay) {
      const dual = getTwoWayLiveCareerStats(player);
      return `소속 ${assess.tenureSeasons}시즌 · 통산 ${dual.pitching.W}승 ${dual.pitching.SO}탈삼진 / ${dual.batting.H}안타 ${dual.batting.HR}홈런`;
    }
    const live = getLiveCareerStats(player);
    return 'AB' in live
      ? `소속 ${assess.tenureSeasons}시즌 · 통산 ${live.H}안타 ${live.HR}홈런`
      : `소속 ${assess.tenureSeasons}시즌 · 통산 ${live.W}승 ${live.SO}탈삼진`;
  })();

  list.unshift({
    id: `hof-${player.teamId}-${player.id}`,
    playerId: player.id,
    playerName: player.name,
    teamId: player.teamId,
    position: player.position,
    uniformNumber: player.uniformNumber,
    inductedSeason: career.season,
    tenureSeasons: assess.tenureSeasons,
    franchiseTier: assess.tier,
    retiredNumberApproved,
    careerSummary: summary,
    isHistoricalBaseline: false,
  });
}

// =============================================================================
// 7. FRANCHISE STAR DEPARTURE / RIVAL CLUB TRANSFER EVENT
// =============================================================================

export function applyFranchiseStarTransferConsequencesInPlace(
  career: CareerSave,
  player: Player,
  fromTeamId: TeamId,
  toTeamId: TeamId,
  via: '트레이드' | 'FA'
): { wasFranchiseStar: boolean; wasRivalTransfer: boolean; tier: FranchiseStarTier } {
  const assess = evaluateFranchiseStar(career, { ...player, teamId: fromTeamId });
  // 구단 이적 시 원소속 프랜차이즈 장기계약 플래그는 초기화 (신규 구단 +5 영구 잔류 방지)
  if (fromTeamId !== toTeamId && player.franchiseLongTermSigned) {
    player.franchiseLongTermSigned = false;
  }
  if (assess.tier === '일반') {
    return { wasFranchiseStar: false, wasRivalTransfer: false, tier: '일반' };
  }

  const fromTeam = career.teams[fromTeamId];
  const rivalry = findRivalryBetween(career, fromTeamId, toTeamId);
  const wasRivalTransfer = Boolean(rivalry);
  const isoDate = getCurrentCareerDate(career).isoDate;

  const baseFanDrop =
    assess.tier === '레전드' ? 11 : assess.tier === '핵심 프랜차이즈' ? 6 : 2;
  const baseRepDrop =
    assess.tier === '레전드' ? 8 : assess.tier === '핵심 프랜차이즈' ? 4 : 1;
  const rivalExtraFan = wasRivalTransfer
    ? assess.tier === '레전드'
      ? 6
      : assess.tier === '핵심 프랜차이즈'
      ? 4
      : 1
    : 0;
  const rivalExtraRep = wasRivalTransfer
    ? assess.tier === '레전드'
      ? 4
      : assess.tier === '핵심 프랜차이즈'
      ? 2
      : 1
    : 0;
  // 선수가 직접 트레이드를 요청한 경우 구단 비난 완화
  const reqRelief = player.tradeRequested ? 0.45 : 1.0;

  const fanDelta = Math.round((baseFanDrop + rivalExtraFan) * reqRelief);
  const repDelta = Math.round((baseRepDrop + rivalExtraRep) * reqRelief);
  const basePopDrop =
    assess.tier === '레전드' || assess.score >= 95
      ? 8
      : assess.tier === '핵심 프랜차이즈'
      ? 4
      : 1;
  const rivalExtraPop = wasRivalTransfer
    ? assess.tier === '레전드'
      ? 4
      : assess.tier === '핵심 프랜차이즈'
      ? 2
      : 1
    : 0;
  const popDelta = Math.round((basePopDrop + rivalExtraPop) * reqRelief);

  if (fromTeam) {
    fromTeam.fanSentiment = Math.max(15, (fromTeam.fanSentiment ?? 65) - fanDelta);
    fromTeam.clubReputation = Math.max(20, (fromTeam.clubReputation ?? 70) - repDelta);
    fromTeam.popularity = Math.max(20, (fromTeam.popularity ?? 65) - popDelta);
    if ((assess.tier === '레전드' || assess.score >= 90) && !player.tradeRequested) {
      fromTeam.atmosphere = '나쁨';
    }
    fromTeam.fanSentimentReason = wasRivalTransfer
      ? `프랜차이즈 스타 ${player.name}, 라이벌 ${KBO_TEAMS[toTeamId].shortName}로 ${via} 이적 충격 (인기도 -${popDelta})`
      : `프랜차이즈 스타 ${player.name} ${via} 이적에 따른 팬심·선수단 동요 (인기도 -${popDelta})`;
  }

  // 선수단 사기 저하: 원소속팀 잔류 1군 선수들의 불만도 상승 및 사기 하락
  if (via === '트레이드' && (assess.tier === '레전드' || assess.tier === '핵심 프랜차이즈' || assess.score >= 90)) {
    const moraleHit = Math.round((assess.score >= 95 ? 8 : 5) * reqRelief);
    for (const mate of Object.values(career.players)) {
      if (mate.teamId === fromTeamId && mate.id !== player.id && mate.rosterTier === '1군') {
        mate.dissatisfaction = Math.min(100, (mate.dissatisfaction ?? 15) + moraleHit);
        if (mate.morale === '만족') mate.morale = '보통';
        else if (mate.morale === '보통' && moraleHit >= 6) mate.morale = '불만';
      }
    }
  }

  // 라이벌 구단 이적 시 라이벌 열기 대폭 상승 + 특보 이벤트 발동
  if (wasRivalTransfer && rivalry) {
    rivalry.intensity = Math.min(100, rivalry.intensity + (assess.tier === '레전드' ? 18 : 12));
    rivalry.lastMeetingDate = isoDate;
    rivalry.lastMeetingNote = `${player.name}(${assess.tier}) ${KBO_TEAMS[fromTeamId].shortName}→${KBO_TEAMS[toTeamId].shortName} 금단의 ${via} 이적`;
  }

  if (fromTeamId === career.playerTeamId || toTeamId === career.playerTeamId || wasRivalTransfer) {
    const moveNewsSeason =
      career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
        ? career.season + 1
        : career.season;
    career.newsFeed = [
      {
        id: `news-fran-move-${Date.now()}-${player.id}`,
        season: moveNewsSeason,
        date: isoDate,
        category: '이적·계약' as const,
        headline: wasRivalTransfer
          ? `[라이벌 충격 이적] ${KBO_TEAMS[fromTeamId].shortName} ${assess.tier} ${player.name}, 숙적 ${KBO_TEAMS[toTeamId].shortName} 유니폼 입는다`
          : `[프랜차이즈 스타 이적] ${KBO_TEAMS[fromTeamId].shortName} ${assess.tier} ${player.name}, ${KBO_TEAMS[toTeamId].shortName}로 ${via}`,
        body: wasRivalTransfer
          ? `${KBO_TEAMS[fromTeamId].name}에서 ${assess.tenureSeasons}시즌간 활약한 ${assess.tier} ${player.name}이(가) 라이벌 ${KBO_TEAMS[toTeamId].name}(${rivalry?.name ?? '라이벌'})으로 ${via} 이적했습니다. ${KBO_TEAMS[fromTeamId].shortName} 팬 만족도(-${fanDelta})와 구단 평판(-${repDelta})이 큰 타격을 입었으며 라이벌 열기가 치솟고 있습니다.`
          : `${KBO_TEAMS[fromTeamId].name}의 ${assess.tier} ${player.name}(소속 ${assess.tenureSeasons}시즌)이(가) ${KBO_TEAMS[toTeamId].name}으로 ${via} 이적했습니다. (팬 만족도 -${fanDelta} · 구단 평판 -${repDelta}${player.tradeRequested ? ' · 선수 트레이드 요청으로 반발 일부 완화' : ''})`,
        teamId: fromTeamId,
        isHighlight: true,
      },
      ...(career.newsFeed ?? []),
    ].slice(0, 120);
  }

  return { wasFranchiseStar: true, wasRivalTransfer, tier: assess.tier };
}

// =============================================================================
// 8. FRANCHISE STAR TRADE EVALUATION IMPROVEMENT PATCH (#6 & #7)
//    - 순수 실력 기반 시장 트레이드 지수 유지
//    - 나이·고액 잔여 연봉에 따른 가치 하락 정상 반영
//    - 낮은 트레이드 지수의 구체적 사유(lowValueReasons) 표시
//    - 프랜차이즈 상징성에 따른 구단별 평가 차이(원소속 구단 내부 프리미엄 vs 타 구단 시장가)
//    - 선수의 트레이드 요청 시 소속 구단 매각 저항 완화
// =============================================================================

export function evaluatePlayerTradeValuationDetailed(
  career: CareerSave,
  player: Player
): TradePlayerValuationBreakdown {
  const assess = evaluateFranchiseStar(career, player);

  // (1) 순수 실력·잠재력·최근 성적 비선형(볼록) 가치 곡선 (실전 1군 에이스/슈퍼스타 vs 미검증 2군 유망주 격차 현실화)
  // - 2군 미검증 유망주(OVR<71)는 성장 실패 리스크를 반영해 잠재력 가중치를 보수적으로 할인
  // - 1군 핵심 주전(74~79)·올스타(80~84)·리그 최정상 에이스/슈퍼스타(85+)는 가파르게 상승
  const upside = Math.max(0, player.potential - player.ability);
  const isProvenFirstTeam =
    (player.rosterTier === '1군' || Boolean(player.tradeRequested)) && player.ability >= 71;
  const isReliever =
    player.role === '투수' && player.position !== 'SP' && player.pitchRole !== '선발';
  const rawYouthUpsideWeight =
    player.age <= 21
      ? 0.95
      : player.age <= 23
      ? 0.80
      : player.age <= 25
      ? 0.55
      : player.age <= 27
      ? 0.28
      : 0.08;
  const youthUpsideWeight = isProvenFirstTeam
    ? rawYouthUpsideWeight
    : rawYouthUpsideWeight * 0.48;
  const multiYearRecentAdj = Math.round(((player.recent3YrScore ?? player.ability) - player.ability) * 0.25);

  // 당해 시즌 최근 성적(타자 OPS / 투수 ERA + 최근 컨디션) 반영 (표본 충족 시)
  let livePerfAdj = 0;
  if (player.role === '타자') {
    const b = player.stats as { AB?: number | null; PA?: number | null; H?: number | null; BB?: number | null; HBP?: number | null; SF?: number | null; TB?: number | null };
    const ab = b.AB ?? 0;
    const pa = b.PA ?? ab;
    if (pa >= 60 && ab > 0 && b.H !== null && b.H !== undefined && b.TB !== null && b.TB !== undefined) {
      const obp = (b.H + (b.BB ?? 0) + (b.HBP ?? 0)) / Math.max(1, ab + (b.BB ?? 0) + (b.HBP ?? 0) + (b.SF ?? 0));
      const slg = b.TB / ab;
      const ops = obp + slg;
      const expectedOps = 0.72 + (player.ability - 73) * 0.011;
      livePerfAdj = Math.max(-7, Math.min(8, Math.round((ops - expectedOps) * 28)));
    }
  } else {
    const ps = player.stats as { outs?: number | null; ER?: number | null };
    const outs = ps.outs ?? 0;
    if (outs >= 45 && ps.ER !== null && ps.ER !== undefined) {
      const era = (ps.ER * 27) / outs;
      const expectedEra = Math.max(2.6, 4.35 - (player.ability - 73) * 0.09);
      livePerfAdj = Math.max(-7, Math.min(8, Math.round((expectedEra - era) * 3.5)));
    }
  }
  const formRecentAdj = Math.max(-9, Math.min(10, multiYearRecentAdj + livePerfAdj));
  // KBO 현실 포지션 희소성: 국내 1선발급 에이스 SP > 주전 포수/유격수 > 코어 야수 > 마무리/불펜
  const posScarcity =
    player.position === 'SP' || player.pitchRole === '선발'
      ? player.ability >= 82
        ? 22
        : player.ability >= 76
        ? 13
        : 6
      : player.position === 'C' || player.position === 'SS'
      ? player.ability >= 74
        ? 9
        : 5
      : player.position === 'CF' || player.position === '3B' || player.position === '2B'
      ? player.ability >= 76
        ? 5
        : 2
      : player.position === 'CL'
      ? player.ability >= 78
        ? 5
        : 2
      : 0;

  // 비선형 기량 점수: 2군 유망주(63 -> 30pt), 주전(74 -> 81pt), 올스타(84 -> 138pt), 리그 에이스(86 -> 151pt), 세대급(94 -> 205pt)
  const overBase = Math.max(0, player.ability - 52);
  const rawConvex = Math.pow(overBase, 1.44) * 0.94;
  const convexAbilityScore = Math.round(isReliever ? rawConvex * 0.85 : rawConvex);

  // KBO 젊은 코어 미래 통제권 보너스 (실전 1군 검증 여부에 따라 차등 적용)
  const youngCoreFutureBonus = isProvenFirstTeam
    ? player.age <= 23 && player.potential >= 90
      ? 18
      : player.age <= 24 && player.potential >= 86
      ? 12
      : player.age <= 24 && player.potential >= 83
      ? 7
      : 0
    : player.age <= 22 && player.potential >= 85
    ? 6
    : player.age <= 23 && player.potential >= 82
    ? 3
    : 0;

  const baseSkillScore = Math.max(
    10,
    Math.round(convexAbilityScore + upside * youthUpsideWeight + youngCoreFutureBonus + formRecentAdj + posScarcity)
  );

  // (2) 나이 노쇠화 가치 하락 (단, 현역 1군 핵심 주전·에이스(OVR 76+)의 즉시전력 가치가 백업 이하로 붕괴하지 않도록 현실 보정)
  let ageAdjustment = 0;
  if (player.age <= 23) ageAdjustment = isProvenFirstTeam ? 9 : 5;
  else if (player.age <= 27) ageAdjustment = 6;
  else if (player.age <= 30) ageAdjustment = 1;
  else if (player.age <= 32) ageAdjustment = -6;
  else if (player.age <= 34) ageAdjustment = player.ability >= 80 ? -11 : -14;
  else if (player.age <= 36) ageAdjustment = player.ability >= 82 ? -15 : player.ability >= 76 ? -18 : -22;
  else ageAdjustment = player.ability >= 80 ? -20 : -28;

  // (3) 연봉·잔여 총액 부담에 따른 가치 하락 (외국인 USD 환산 + 예약 비FA 다년계약 연봉/기간 합산 반영)
  const pendExt = player.contract.pendingExtension;
  const curYrsRem = Math.max(0, player.contract.yearsRemaining || 0);
  const extYrs = pendExt ? Math.max(1, pendExt.years || 1) : 0;
  const yrsRem = Math.max(1, curYrsRem + extYrs);
  const rawAnnSal = player.contract.annualSalary || 0;
  const isUsdContract = player.contract.currency === 'USD';
  const curAnnSal = isUsdContract ? Number(((rawAnnSal * 1350) / 100_000_000).toFixed(2)) : rawAnnSal;
  const annSal =
    pendExt && extYrs > 0
      ? Number(
          (
            (curAnnSal * curYrsRem + pendExt.annualSalary * extYrs) /
            (curYrsRem + extYrs)
          ).toFixed(2)
        )
      : curAnnSal;
  const fairAnnualForAbility =
    player.ability >= 70 ? Math.pow(player.ability - 68, 1.38) * 0.34 : 0.6;
  const excessAnnual = Math.max(0, annSal - fairAnnualForAbility);
  let salaryAdjustment = 0;
  if (excessAnnual >= 6) salaryAdjustment = -Math.round(8 + excessAnnual * 1.1);
  else if (excessAnnual >= 2.5) salaryAdjustment = -Math.round(excessAnnual * 1.2);
  else if (annSal <= 2.5 && isProvenFirstTeam && player.ability >= 75 && player.age <= 26) {
    salaryAdjustment = 6; // 저연봉 1군 검증 코어 가성비
  }

  // (4) 잔여 계약 기간 / 통제권 보정 (예약 비FA 다년계약 존재 시 FA 임박 페널티 제거)
  let contractTermAdjustment = 0;
  if (!pendExt && (player.contract.status === '만료' || yrsRem <= 1)) {
    contractTermAdjustment = player.contract.isFAEligible ? -9 : -2;
  } else if (yrsRem >= 4 && excessAnnual >= 3 && (player.age >= 33 || Boolean(pendExt))) {
    contractTermAdjustment = -9; // 고령·장기 고액 잔여/예약 계약 리스크
  } else if (yrsRem >= 3 && player.age <= 29 && excessAnnual <= 2) {
    contractTermAdjustment = 6; // 전성기 안정적 통제권
  }

  // (5) 부상 이력 / 현재 부상 감점
  let injuryAdjustment = 0;
  if (player.injury) injuryAdjustment -= 9;
  if ((player.injuryHistoryCount ?? 0) >= 2) {
    injuryAdjustment -= Math.min(10, (player.injuryHistoryCount ?? 0) * 3);
  }
  if (isMilitaryServing(player.militaryStatus)) {
    injuryAdjustment -= 8;
  }

  // 순수 실력·나이·연봉 기반 시장 트레이드 지수 + 개인 수상(골든글러브/MVP) 가치 상승 반영 (#20)
  const awardVal = getAwardTradeValueMultiplier(player);
  const rawMarket =
    baseSkillScore + ageAdjustment + salaryAdjustment + contractTermAdjustment + injuryAdjustment;
  // 현역 1군 핵심 주전·에이스(OVR 77+)는 고령이어도 2군 백업 이하로 가치가 추락하지 않도록 즉시전력 하한선 보호
  // 이적 요청 후 2군 대기 중인 선수도 1군 주전급 기량이면 즉시전력 하한선 유지 (이적 요청만으로 시장가 폭락 방지)
  const floorEligibleTier = player.rosterTier === '1군' || Boolean(player.tradeRequested);
  const activeStarterFloor =
    floorEligibleTier && !player.injury && player.ability >= 84
      ? 92
      : floorEligibleTier && !player.injury && player.ability >= 78
      ? 58
      : floorEligibleTier && !player.injury && player.ability >= 75
      ? 42
      : 8;
  const skillMarketIndex = Math.max(
    activeStarterFloor,
    Math.min(260, Math.round(rawMarket * awardVal.multiplier))
  );

  // (6) 전체 구단 팀 내 레전드·프랜차이즈 + 전성기 국내 에이스/차세대 특급 코어 내부 보호 프리미엄
  const primeAceProtection =
    (player.position === 'SP' || player.pitchRole === '선발') &&
    player.ability >= 82 &&
    player.age <= 30
      ? 48
      : player.ability >= 83 && player.age <= 29
      ? 36
      : 0;
  const youngUntouchableBonus =
    isProvenFirstTeam && player.age <= 24 && (player.ability >= 82 || player.potential >= 90)
      ? 48
      : isProvenFirstTeam && player.age <= 24 && player.potential >= 85
      ? 26
      : player.age <= 24 && player.potential >= 83
      ? isProvenFirstTeam
        ? 14
        : 8
      : 0;
  const coreProtect = Math.max(primeAceProtection, youngUntouchableBonus);
  const rawHomeSymbolic =
    assess.tier === '레전드'
      ? Math.max(76, 72 + Math.round(coreProtect * 0.4))
      : assess.tier === '핵심 프랜차이즈'
      ? Math.max(40, 34 + Math.round(coreProtect * 0.65))
      : assess.tier === '준프랜차이즈'
      ? Math.max(16, 14 + coreProtect)
      : coreProtect;

  // (7) 선수 트레이드 요청 시 소속 구단의 매각 저항 대폭 감소
  const tradeRequestRelief = player.tradeRequested
    ? Math.round(rawHomeSymbolic * 0.65) + 6
    : 0;

  const homeClubSymbolicPremium = Math.max(0, rawHomeSymbolic - tradeRequestRelief);
  const homeClubValue = Math.max(8, skillMarketIndex + homeClubSymbolicPremium);
  // 타 구단은 프랜차이즈 상징성 프리미엄을 극히 제한적(마케팅 +0~3)으로만 반영
  const marketClubValue =
    skillMarketIndex + (assess.tier === '레전드' ? 4 : assess.tier === '핵심 프랜차이즈' ? 2 : 0);

  // (8) 낮은 트레이드 지수의 구체적 사유 목록 생성
  const lowValueReasons: string[] = [];
  if (ageAdjustment <= -15) {
    lowValueReasons.push(`고령(${player.age}세) 노쇠화 리스크 (${ageAdjustment})`);
  } else if (ageAdjustment <= -7) {
    lowValueReasons.push(`30대 진입(${player.age}세) 잔여 전성기 단축 (${ageAdjustment})`);
  }
  if (salaryAdjustment <= -5) {
    const salLabel = isUsdContract
      ? `$${Math.round(rawAnnSal / 1000).toLocaleString()}K(약 ${annSal.toFixed(1)}억)`
      : `${annSal.toFixed(1)}억`;
    lowValueReasons.push(
      `고액 연봉 부담(연 ${salLabel} · 잔여 ${yrsRem}년 · ${salaryAdjustment})`
    );
  }
  if (contractTermAdjustment <= -6) {
    lowValueReasons.push(
      yrsRem <= 1
        ? `잔여 계약 ${yrsRem}년(FA 임박 렌탈 리스크 · ${contractTermAdjustment})`
        : `고령 장기 고액 잔여계약 부담 (${contractTermAdjustment})`
    );
  }
  if (injuryAdjustment <= -6) {
    lowValueReasons.push(
      player.injury
        ? `현재 부상 이탈 중(${player.injury.description} · ${injuryAdjustment})`
        : `부상 이력(${player.injuryHistoryCount ?? 0}회) 내구성 우려 (${injuryAdjustment})`
    );
  }
  if (player.ability <= 68) {
    lowValueReasons.push(`현재 1군 즉시전력 기량 부족(능력치 ${player.ability})`);
  }
  if (player.category !== '국내') {
    lowValueReasons.push('외국인 선수 쿼터 제한 및 단년 계약 구조');
  }
  if (player.tradeRequested) {
    lowValueReasons.push(`선수 본인 트레이드 요청 — 소속 구단 매각 저항 -${tradeRequestRelief} 완화`);
  }

  return {
    playerId: player.id,
    playerName: player.name,
    teamId: player.teamId,
    skillMarketIndex,
    baseSkillScore,
    ageAdjustment,
    salaryAdjustment,
    contractTermAdjustment,
    injuryAdjustment,
    homeClubSymbolicPremium,
    tradeRequestRelief,
    homeClubValue,
    marketClubValue,
    franchiseTier: assess.tier,
    lowValueReasons,
  };
}

/**
 * 샐러리캡 예외 선수 지정과 프랜차이즈 스타 지위가 독립적으로 관리되는지 검증용 요약
 */
export function getFranchiseVsCapExceptionSeparationNote(
  career: CareerSave,
  player: Player
): {
  franchiseTier: FranchiseStarTier;
  isSalaryCapException: boolean;
  separationLabel: string;
} {
  ensureCompetitiveBalanceState(career);
  const assess = evaluateFranchiseStar(career, player);
  const isCapEx = career.competitiveBalance?.clubs?.[player.teamId]?.exceptionPlayerId === player.id;
  return {
    franchiseTier: assess.tier,
    isSalaryCapException: isCapEx,
    separationLabel: isCapEx
      ? `프랜차이즈 등급: ${assess.tier} | 경쟁균형세 예외 선수: 지정됨 (별도 관리)`
      : `프랜차이즈 등급: ${assess.tier} | 경쟁균형세 예외 선수: 미지정 (재정 탭에서 별도 지정)`,
  };
}

// =============================================================================
// 6. ALL-10-CLUBS LEGEND 0.5% RARE TRADE MARKET AVAILABILITY RULE
// =============================================================================

/** 모든 구단 팀 내 레전드 선수의 트레이드 시장 출현 확률: 0.5% (0.005) */
export const LEGEND_TRADE_APPEARANCE_PROBABILITY = 0.005;

export function isClubLegend(career: CareerSave, player: Player): boolean {
  return evaluateFranchiseStar(career, player).tier === '레전드';
}

export function rollLegendTradeAppearance(rng?: SeededRng): boolean {
  const sample = rng ? rng.next() : Math.random();
  return sample < LEGEND_TRADE_APPEARANCE_PROBABILITY;
}

/**
 * 시즌별 10개 전 구단 레전드 선수 0.5% 트레이드 출현 판정 (결정론적 독립 시드 RNG 사용)
 */
export function getSeasonLegendTradeBlockIds(career: CareerSave): string[] {
  if (
    career.legendTradeBlockSeason === career.season &&
    Array.isArray(career.legendTradeBlockPlayerIds)
  ) {
    return career.legendTradeBlockPlayerIds;
  }

  const validTeams = new Set<string>(getActiveTeamIds(career));
  const isolatedRng = new SeededRng(((career.seed || 2026) ^ (career.season * 10007) ^ 0x51a7c3) >>> 0);
  const unlocked: string[] = [];

  const activePlayers = Object.values(career.players)
    .filter(
      (p) =>
        validTeams.has(p.teamId) &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보'
    )
    .sort((a, b) => a.id.localeCompare(b.id));

  for (const p of activePlayers) {
    if (isClubLegend(career, p)) {
      if (rollLegendTradeAppearance(isolatedRng)) {
        unlocked.push(p.id);
      }
    }
  }

  return unlocked;
}

export interface LegendTradeAvailability {
  isLegend: boolean;
  available: boolean;
  probabilityPct: number;
  reason: string;
}

/**
 * 모든 KBO 10개 구단 레전드 선수의 트레이드 출현 가능 여부 판정
 * - 일반/프랜차이즈/핵심 선수: 정상 협상 가능
 * - 구단 레전드(tier === '레전드'): 기본 불가침(99.5% 차단), 0.5% 희귀 출현 또는 본인 트레이드 요청 시에만 시장 개방
 */
export function evaluateLegendTradeAvailability(
  career: CareerSave,
  player: Player,
  options?: { ownerInitiated?: boolean }
): LegendTradeAvailability {
  const assess = evaluateFranchiseStar(career, player);

  // 사용자 단장이 직접 자기 구단 프랜차이즈 스타를 내보내는 경우: 팬 반발·평판 하락을 감수하면 트레이드 허용
  // (타 구단 레전드 영입 및 AI 측 자동 제안은 기존처럼 보호)
  if (
    options?.ownerInitiated &&
    player.teamId === career.playerTeamId &&
    (assess.tier === '레전드' || assess.protectionTier === '프랜차이즈 스타' || assess.score >= 95)
  ) {
    return {
      isLegend: true,
      available: true,
      probabilityPct: 100,
      reason: `[프랜차이즈 스타 · 지수 ${assess.score}] 단장 결단 시 트레이드 가능 — 성사 시 팬 만족도·구단 평판·선수단 사기 하락${
        player.tradeRequested ? ' (본인 이적 요청으로 반발 완화)' : ''
      }`,
    };
  }

  // 프랜차이즈 지수 95+ 상징 선수는 자동 트레이드/AI 제안 영구 제외 (본인 트레이드 요청 또는 0.5% 희귀 트레이드 블록 출현 시에만 예외)
  if (assess.score >= 95 || assess.isHardTradeLocked) {
    if (player.tradeRequested) {
      return {
        isLegend: true,
        available: true,
        probabilityPct: 100,
        reason: `[프랜차이즈 스타 · 지수 ${assess.score}] 본인 트레이드 요청으로 예외 검토 개방`,
      };
    }
    const hardUnlockedIds = getSeasonLegendTradeBlockIds(career);
    const explicitBlockMatches =
      Array.isArray(career.legendTradeBlockPlayerIds) &&
      (career.legendTradeBlockSeason === undefined || career.legendTradeBlockSeason === career.season) &&
      career.legendTradeBlockPlayerIds.includes(player.id);
    if (explicitBlockMatches || hardUnlockedIds.includes(player.id)) {
      return {
        isLegend: true,
        available: true,
        probabilityPct: LEGEND_TRADE_APPEARANCE_PROBABILITY * 100,
        reason: `[프랜차이즈 스타 · 지수 ${assess.score}] 0.5% 희귀 트레이드 블록 출현으로 예외 협상 개방`,
      };
    }
    return {
      isLegend: true,
      available: false,
      probabilityPct: 0,
      reason: `[프랜차이즈 스타 · 지수 ${assess.score}] ${KBO_TEAMS[player.teamId].name} 구단 상징 선수 — 원칙적 트레이드 불가 (자동 트레이드·AI 제안 제외)`,
    };
  }

  if (assess.tier !== '레전드' && assess.protectionTier !== '프랜차이즈 스타') {
    return {
      isLegend: false,
      available: true,
      probabilityPct: 100,
      reason: `[${assess.protectionTier ?? '일반 선수'} · 지수 ${assess.score}] 트레이드 협상 가능`,
    };
  }

  if (player.tradeRequested) {
    return {
      isLegend: true,
      available: true,
      probabilityPct: LEGEND_TRADE_APPEARANCE_PROBABILITY * 100,
      reason: `[프랜차이즈 스타 · 지수 ${assess.score}] 선수 본인 이적 요청으로 예외 협상 개방`,
    };
  }

  const unlockedIds = getSeasonLegendTradeBlockIds(career);
  if (unlockedIds.includes(player.id)) {
    return {
      isLegend: true,
      available: true,
      probabilityPct: LEGEND_TRADE_APPEARANCE_PROBABILITY * 100,
      reason: `[프랜차이즈 스타 · 지수 ${assess.score}] 특별한 구단 상황(희귀 블록)으로 예외 협상 개방`,
    };
  }

  return {
    isLegend: true,
    available: false,
    probabilityPct: LEGEND_TRADE_APPEARANCE_PROBABILITY * 100,
    reason: `[프랜차이즈 스타 · 지수 ${assess.score}] ${KBO_TEAMS[player.teamId].name} 상징 선수 — 원칙적 트레이드 불가 (이적 요청/특별 상황 외 보호)`,
  };
}

/**
 * 시즌 종료 후 전체 현역 선수의 프랜차이즈 지수(0~100)와 5단계 보호 등급을 재평가한다.
 */
export function reevaluateLeagueFranchiseProtectionInPlace(career: CareerSave): string[] {
  const highlights: string[] = [];
  const isoDate = getCurrentCareerDate(career).isoDate;
  for (const p of Object.values(career.players)) {
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보'
    ) {
      continue;
    }
    const prevTier = p.protectionTier;
    const assess = evaluateFranchiseStar(career, p);
    p.franchiseIndex = assess.score;
    p.protectionTier = assess.protectionTier;
    if (
      prevTier &&
      prevTier !== assess.protectionTier &&
      (assess.protectionTier === '프랜차이즈 스타' || assess.protectionTier === '구단 핵심 선수') &&
      p.teamId === career.playerTeamId
    ) {
      highlights.push(`${p.name}: ${prevTier} → ${assess.protectionTier} (지수 ${assess.score})`);
    }
  }
  career.franchiseReevalLog = career.franchiseReevalLog ?? [];
  career.franchiseReevalLog.unshift({
    season: career.season,
    date: isoDate,
    summary:
      highlights.length > 0
        ? `${career.season}시즌 종료 프랜차이즈 보호 등급 재평가 완료: ${highlights.slice(0, 4).join(', ')}`
        : `${career.season}시즌 종료 전체 선수 프랜차이즈 지수(0~100) 및 5단계 보호 등급 재평가 완료`,
  });
  return highlights;
}

