import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  BatterStats,
  CareerSave,
  ContractIncentiveConditionCode,
  PitcherStats,
  Player,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import {
  blendCoreAav,
  evaluateCoreContractValue,
  getDomesticMultiYearAavBillion,
  getLongLockupPremium,
  getNonFaGuaranteeFloorRatio,
} from './contractMarketValue';
import { getFaRequalificationRemainingSeasons } from './faCompensationEngine';
import { computeFaQualification, evaluatePlayerContractAcceptance } from './deepFranchise';
import {
  getFaMarketCycleSeason,
  getMaxRealisticFaYears,
  getTeamExternalFaSigningCount,
  MAX_EXTERNAL_FA_PER_CLUB,
} from './faCompetitionEngine';
import { isLifetimeOneClubFaRetentionPlayer } from './franchiseStarEngine';
import { isMilitaryServing } from './militaryEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';
import { SeededRng } from './rng';
import { computeSalaryCapSummary } from './salaryCapEngine';
import { calcERA, calcOPS } from './stats';
import { buildFaListing, signExternalFaPlayer } from './transactions';

export type ContractSalaryStructure = '균등' | '프론트로드' | '백로드';
export type ContractOptionType = '없음' | '구단옵션' | '선수옵션' | '상호옵션';

export interface PlayerContractPreferenceProfile {
  termPreference: '단기선호' | '균형' | '장기선호';
  guaranteePreference: number; // 0..100 (높을수록 보장금 비중 중시)
  preferredMinYears: number;
  preferredMaxYears: number;
  estimatedMarketAavBillion: number;
  /** 조기 다년계약 할인 전 전성기 FA 기준 연평균 (FA 연차 매입 구간 산정용) */
  undiscountedMarketAavBillion?: number;
  yearsUntilFa: number;
  earlyExtensionEligible: boolean;
  preferenceSummary: string;
  roleRequirement?: string;
  /** FA 시장 선수일 때 실제 KBO FA 시장 기준 정보 (보상·외부 2명 한도·적정 총액 연동) */
  isMarketFa?: boolean;
  isOwnFormerFa?: boolean;
  isReleasedFreeAgent?: boolean;
  faGrade?: 'A' | 'B' | 'C' | null;
  faCompensationRule?: string;
  faFairTotalBillion?: number;
  faFairYears?: number;
  maxRealisticYears?: number;
  externalFaSignedCount?: number;
  externalFaLimit?: number;
  competingHighestBidBillion?: number;
}

export interface StructuredLongTermProposal {
  years: number;
  signingBonusBillion: number;
  salaryStructure: ContractSalaryStructure;
  annualSalariesByYear: number[];
  incentiveTotalBillion: number;
  incentiveConditionCode?: ContractIncentiveConditionCode;
  incentiveTarget?: string;
  optionType: ContractOptionType;
  optionYearSalaryBillion: number;
  optionBuyoutBillion: number;
}

export interface YearlyCapImpactRow {
  season: number;
  baseSalaryBillion: number;
  signingBonusProratedBillion: number;
  capHitBillion: number;
  projectedTeamPayrollBillion: number;
  capLimitBillion: number;
  projectedOverCapBillion: number;
}

export interface LongTermCapImpactPreview {
  totalGuaranteedBillion: number;
  maxPotentialTotalBillion: number;
  aavGuaranteedBillion: number;
  yearlySchedule: YearlyCapImpactRow[];
  capRiskLevel: '안전' | '주의' | '초과위험';
  summaryNote: string;
}

export interface NegotiationStepFeedback {
  step: 1 | 2 | 3;
  accepted: boolean;
  acceptanceScore: number; // 0..100
  playerResponse: string;
  counterSuggestion?: {
    years: number;
    totalGuaranteedBillion: number;
    recommendedOptionType: ContractOptionType;
  };
}

export const INCENTIVE_CONDITION_CATALOG: Array<{
  code: ContractIncentiveConditionCode;
  role: '타자' | '투수' | '공통';
  label: string;
}> = [
  { code: 'PA_450', role: '타자', label: '시즌 450타석 이상 출전' },
  { code: 'HR_20', role: '타자', label: '시즌 20홈런 이상 달성' },
  { code: 'OPS_850', role: '타자', label: '시즌 OPS 0.850 이상 달성' },
  { code: 'IP_140', role: '투수', label: '시즌 140이닝 이상 소화' },
  { code: 'WINS_10', role: '투수', label: '시즌 10승 이상 달성' },
  { code: 'ERA_350', role: '투수', label: '시즌 ERA 3.50 이하 (70이닝+)' },
  { code: 'SV_HLD_20', role: '투수', label: '시즌 20세이브 또는 20홀드 달성' },
  { code: 'G_100', role: '공통', label: '시즌 1군 100경기 이상 출전' },
];

export function getIncentiveConditionLabel(code?: ContractIncentiveConditionCode): string {
  if (!code) return '시즌 출전 및 성과 조건';
  return INCENTIVE_CONDITION_CATALOG.find((c) => c.code === code)?.label ?? '시즌 출전 및 성과 조건';
}

/**
 * 실제 시즌 종료 기록을 검증하여 인센티브 지급 조건 달성 여부 판정 (미달성 시 미지급)
 */
export function verifyPlayerIncentiveConditionAchieved(
  player: Player,
  code?: ContractIncentiveConditionCode
): boolean {
  if (!code) return false;
  if (player.role === '타자') {
    const bs = player.stats as BatterStats;
    const g = bs?.G ?? 0;
    const pa = bs?.PA ?? 0;
    const hr = bs?.HR ?? 0;
    const ops = calcOPS(bs) ?? 0;
    switch (code) {
      case 'PA_450':
        return pa >= 450;
      case 'HR_20':
        return hr >= 20;
      case 'OPS_850':
        return pa >= 250 && ops >= 0.85;
      case 'G_100':
        return g >= 100;
      default:
        return g >= 100;
    }
  } else {
    const ps = player.stats as PitcherStats;
    const g = ps?.G ?? 0;
    const ip = (ps?.outs ?? 0) / 3;
    const wins = ps?.W ?? 0;
    const era = calcERA(ps?.ER ?? 0, ps?.outs ?? 0);
    const svHld = (ps?.SV ?? 0) + (ps?.HLD ?? 0);
    switch (code) {
      case 'IP_140':
        return ip >= 140;
      case 'WINS_10':
        return wins >= 10;
      case 'ERA_350':
        return ip >= 70 && era !== null && era <= 3.5;
      case 'SV_HLD_20':
        return svHld >= 20;
      case 'G_100':
        return g >= 55 || ip >= 120;
      default:
        return ip >= 120;
    }
  }
}

/**
 * 연도별 연봉 구조 생성 (균등 / 프론트로드 / 백로드)
 */
export function buildYearlySalarySchedule(
  years: number,
  totalBaseSalaryBillion: number,
  structure: ContractSalaryStructure = '균등'
): number[] {
  const yrs = Math.max(1, Math.min(8, Math.round(years)));
  const total = Math.max(0.4 * yrs, Number(totalBaseSalaryBillion.toFixed(2)));
  if (yrs === 1) return [total];

  let weights: number[];
  if (structure === '프론트로드') {
    weights = Array.from({ length: yrs }, (_, i) => 1.2 - (0.4 * i) / (yrs - 1));
  } else if (structure === '백로드') {
    weights = Array.from({ length: yrs }, (_, i) => 0.8 + (0.4 * i) / (yrs - 1));
  } else {
    weights = Array.from({ length: yrs }, () => 1);
  }
  const wSum = weights.reduce((a, b) => a + b, 0);
  const rows = weights.map((w) => Number(((total * w) / wSum).toFixed(2)));
  const diff = Number((total - rows.reduce((a, b) => a + b, 0)).toFixed(2));
  rows[0] = Number(Math.max(0.33, rows[0] + diff).toFixed(2));
  return rows;
}

/**
 * 선수별 장기계약 선호도 · 보장금 선호도 · 조기 유망주 다년계약 가능 여부 산출
 * (나이, 능력치, 최근 3시즌 성적, 부상 이력, 시장 가치, FA까지 남은 기간 종합 반영)
 */
export function computePlayerContractPreference(
  career: CareerSave,
  player: Player
): PlayerContractPreferenceProfile {
  const faQual = computeFaQualification(career, player);
  const yearsUntilFa = faQual.isFaEligible
    ? 0
    : Math.max(
        1,
        faQual.requiredSeasons - faQual.creditedSeasons,
        getFaRequalificationRemainingSeasons(player, getFaMarketCycleSeason(career))
      );
  const injCount = player.injuryHistoryCount ?? 0;
  const recent3 = player.recent3YrScore ?? player.ability;
  const effSkill = player.ability * 0.65 + recent3 * 0.35;
  const hashBias = (player.id.charCodeAt(player.id.length - 1) % 15) - 7; // -7..+7 개인차

  // FA 시장 선수는 실제 KBO FA 시장 적정가·원소속 잔류 프리미엄·경쟁 입찰가·외부 FA 2명 한도와 100% 연동
  if (player.rosterTier === 'FA' || player.contract?.status === 'FA') {
    const faCycleSeason = getFaMarketCycleSeason(career);
    const pendingNeg =
      career.faCompetition?.season === faCycleSeason
        ? career.faCompetition.negotiations[player.id]
        : undefined;
    const originTeam = pendingNeg?.formerTeamId ?? player.formerTeamId ?? player.teamId;
    const isOwnFormerFa = originTeam === career.playerTeamId;
    const isReleasedFreeAgent = Boolean(player.releasedAfter2026);
    const listing = buildFaListing(career, player);
    const lifetime = isLifetimeOneClubFaRetentionPlayer(career, player, originTeam);
    const isExternalLifetimeAnchor = !isOwnFormerFa && !isReleasedFreeAgent && lifetime.isLifetimeAnchor;

    const baseFairTotal = listing?.fairTotalBillion ?? Math.max(8, effSkill * 0.45);
    const fairYears = listing?.fairYears ?? (player.age >= 33 ? 2 : 4);
    const maxRealisticYears = listing
      ? getMaxRealisticFaYears(player.age, player.ability, {
          isMegaFranchise: listing.isMegaFranchise,
          franchiseScore: listing.franchiseScore,
          potential: player.potential,
          isReliever: player.role === '투수' && player.position !== 'SP' && player.pitchRole !== '선발',
        })
      : Math.max(2, fairYears);

    const ownClubFairBase = lifetime.isLifetimeAnchor
      ? Number((baseFairTotal * 0.88).toFixed(1))
      : listing?.isMegaFranchise
      ? Number((baseFairTotal * 0.96).toFixed(1))
      : Number((baseFairTotal * 0.94).toFixed(1));
    const externalFairBase = isExternalLifetimeAnchor
      ? Number((baseFairTotal * 1.38).toFixed(1))
      : baseFairTotal;
    const rivalHighBid = (pendingNeg?.bids ?? [])
      .filter((b) => b.teamId !== career.playerTeamId)
      .reduce((mx, b) => Math.max(mx, b.totalBillion), 0);

    const targetFairTotal = Number(
      Math.max(isOwnFormerFa ? ownClubFairBase : externalFairBase, rivalHighBid > 0 ? rivalHighBid * 1.03 : 0).toFixed(1)
    );
    const estimatedMarketAavBillion = Number(Math.max(1.8, targetFairTotal / Math.max(1, fairYears)).toFixed(1));
    const externalFaSignedCount = getTeamExternalFaSigningCount(career, career.playerTeamId);
    const termPref = fairYears >= 4 ? '장기선호' : fairYears <= 2 ? '단기선호' : '균형';

    return {
      termPreference: termPref,
      guaranteePreference: Math.max(68, Math.min(96, (player.ability >= 82 ? 86 : 76) + hashBias)),
      preferredMinYears: Math.min(maxRealisticYears, Math.max(2, fairYears)),
      preferredMaxYears: Math.max(2, maxRealisticYears),
      estimatedMarketAavBillion,
      yearsUntilFa: 0,
      earlyExtensionEligible: false,
      preferenceSummary: isOwnFormerFa
        ? `원소속팀 FA (적정 기준 ${fairYears}년 약 ${targetFairTotal.toFixed(1)}억 · 보상 없음 · 외부 FA 한도 미차감)`
        : isReleasedFreeAgent
        ? `방출 자유계약 선수 (적정 기준 ${fairYears}년 약 ${targetFairTotal.toFixed(1)}억 · 보상 없음)`
        : `외부 FA ${listing?.grade ?? 'B'}등급 (시장 기준 ${fairYears}년 약 ${targetFairTotal.toFixed(1)}억${isExternalLifetimeAnchor ? ' · 원소속 잔류 의사 매우 강함' : ''}${rivalHighBid > 0 ? ` · 타 구단 최고 입찰 ${rivalHighBid.toFixed(1)}억` : ''})`,
      isMarketFa: true,
      isOwnFormerFa,
      isReleasedFreeAgent,
      faGrade: listing?.grade ?? faQual.grade,
      faCompensationRule: isOwnFormerFa
        ? '원소속팀 FA 재계약 (보상선수·보상금 없음)'
        : listing?.compensationRule ?? faQual.compensationRule,
      faFairTotalBillion: targetFairTotal,
      faFairYears: fairYears,
      maxRealisticYears,
      externalFaSignedCount,
      externalFaLimit: MAX_EXTERNAL_FA_PER_CLUB,
      competingHighestBidBillion: rivalHighBid > 0 ? rivalHighBid : undefined,
    };
  }

  // 유망주 조기 다년계약 자격: 국내 선수 · 만 26세 이하 · FA 미취득 · OVR 68+ 또는 POT 80+
  const earlyExtensionEligible =
    player.category === '국내' &&
    !faQual.isFaEligible &&
    player.age <= 26 &&
    (player.ability >= 68 || player.potential >= 80);

  let baseAav = 2.0;
  if (effSkill >= 86) baseAav = 22.0 + (effSkill - 86) * 2.2;
  else if (effSkill >= 82) baseAav = 14.5 + (effSkill - 82) * 1.85;
  else if (effSkill >= 78) baseAav = 9.0 + (effSkill - 78) * 1.35;
  else if (effSkill >= 74) baseAav = 5.2 + (effSkill - 74) * 0.95;
  else if (effSkill >= 70) baseAav = 2.8 + (effSkill - 70) * 0.6;
  else baseAav = 1.4 + Math.max(0, effSkill - 64) * 0.25;

  const undiscountedBaseAav = baseAav;
  // 조기 다년계약은 FA 전 저연차 기간이 포함되므로 현실적 할인율 반영
  if (earlyExtensionEligible && yearsUntilFa >= 3) {
    baseAav *= Math.max(0.55, 0.88 - yearsUntilFa * 0.055);
  }
  if (player.age >= 35) baseAav *= 0.72;
  else if (player.age >= 33) baseAav *= 0.84;
  if (injCount >= 3) baseAav *= 0.88;

  let fullFaAav = undiscountedBaseAav * (injCount >= 3 ? 0.9 : 1);
  // 리그 대표 젊은 코어·전성기 주축은 FA 시장 시세와 성장 경로 기준으로 산정 (저연차 할인만으로 헐값 장기 구속 방지)
  const coreValue = evaluateCoreContractValue(player, yearsUntilFa);
  if (coreValue) {
    baseAav = blendCoreAav(baseAav, coreValue.preFaAavBillion, coreValue.coreScore);
    fullFaAav = blendCoreAav(fullFaAav, coreValue.faYearsAavBillion, coreValue.coreScore);
  }

  // 특급 잠재력(POT 85+) 유망주는 간편 제안 화면과 같은 시장가 아래로 내려가지 않음
  if (player.category === '국내' && player.age <= 26 && player.potential >= 85) {
    baseAav = Math.max(baseAav, getDomesticMultiYearAavBillion(player));
  }

  const estimatedMarketAavBillion = Number(Math.max(1.0, Math.min(34, baseAav)).toFixed(1));
  const undiscountedMarketAavBillion = Number(
    Math.max(estimatedMarketAavBillion, Math.min(36, fullFaAav)).toFixed(1)
  );
  const maxRealisticNonFaYears =
    player.age >= 35
      ? 3
      : player.age >= 33
      ? 4
      : player.age >= 31
      ? 5
      : player.ability >= 80 || player.potential >= 84
      ? 8
      : 6;

  // 선수 유형별 선호도
  if (earlyExtensionEligible) {
    return {
      termPreference: '장기선호',
      guaranteePreference: Math.max(55, Math.min(92, 74 + hashBias)),
      preferredMinYears: 4,
      preferredMaxYears: 6,
      estimatedMarketAavBillion,
      undiscountedMarketAavBillion,
      maxRealisticYears: maxRealisticNonFaYears,
      yearsUntilFa,
      earlyExtensionEligible: true,
      preferenceSummary: `유망주 조기 다년계약 대상 (FA까지 ${yearsUntilFa}시즌) — 안정적인 장기 계약(4~6년)과 꾸준한 1군 기회를 선호합니다. FA 연차까지 묶는 6~8년 초장기 계약은 FA 시장가 프리미엄이 반영됩니다.`,
      roleRequirement: '1군 주전 육성 보장',
    };
  }

  if (player.age >= 33) {
    return {
      termPreference: injCount >= 2 ? '단기선호' : '균형',
      guaranteePreference: Math.max(45, Math.min(85, 62 + hashBias)),
      preferredMinYears: 2,
      preferredMaxYears: 3,
      estimatedMarketAavBillion,
      undiscountedMarketAavBillion,
      maxRealisticYears: maxRealisticNonFaYears,
      yearsUntilFa,
      earlyExtensionEligible: false,
      preferenceSummary: `베테랑 (만 ${player.age}세) — 무리한 단년보다 안정적 계약 기간(2~3년), 선수/상호 옵션, 1군 출전 기회 보장을 중시합니다.`,
      roleRequirement: '1군 핵심/베테랑 출전 기회 보장',
    };
  }

  // 전성기(26~32세)
  const termPref = player.ability >= 80 ? '장기선호' : '균형';
  return {
    termPreference: termPref,
    guaranteePreference: Math.max(68, Math.min(96, 82 + hashBias)),
    preferredMinYears: player.ability >= 80 ? 4 : 3,
    preferredMaxYears: player.ability >= 82 ? 6 : 5,
    estimatedMarketAavBillion,
    undiscountedMarketAavBillion,
    maxRealisticYears: maxRealisticNonFaYears,
    yearsUntilFa,
    earlyExtensionEligible: false,
    preferenceSummary: `전성기 주축 (만 ${player.age}세 · 최근 3년 지수 ${Math.round(recent3)}) — 높은 총 보장 금액과 ${termPref === '장기선호' ? '4~6년 장기 안정성' : '3~5년 균형 계약'}을 선호합니다.`,
  };
}

/**
 * 비FA 다년계약 기간별 적정 보장 총액·AAV 산출
 * - FA 전 저연차 구간과 FA 자격 이후(자유계약 매입) 구간을 분리 계산하여 6~8년 초장기 저가 묶기 어뷰징을 차단합니다.
 */
export function computeRequiredNonFaContractTargets(
  pref: PlayerContractPreferenceProfile,
  years: number
): { targetBaseTotal: number; targetAav: number; minGuaranteedBaseTotal: number; minGuaranteedAav: number } {
  const yrs = Math.max(2, Math.min(8, Math.round(years)));
  const preFaYears = Math.min(yrs, Math.max(0, pref.yearsUntilFa));
  const boughtOutFaYears = Math.max(0, yrs - preFaYears);
  const fullFaAav = Math.max(pref.estimatedMarketAavBillion, pref.undiscountedMarketAavBillion ?? pref.estimatedMarketAavBillion);
  const rawBaseTotal = (preFaYears * pref.estimatedMarketAavBillion + boughtOutFaYears * fullFaAav) * getLongLockupPremium(yrs);
  const targetBaseTotal = Number(Math.max(yrs * 1.0, rawBaseTotal).toFixed(1));
  const targetAav = Number((targetBaseTotal / yrs).toFixed(2));
  const floorRatio = getNonFaGuaranteeFloorRatio(yrs);
  const minGuaranteedBaseTotal = Number((targetBaseTotal * floorRatio).toFixed(1));
  const minGuaranteedAav = Number((targetAav * floorRatio).toFixed(2));
  return { targetBaseTotal, targetAav, minGuaranteedBaseTotal, minGuaranteedAav };
}

/**
 * 계약 확정 전 연도별 지급액 · 샐러리캡 반영액 · 미래 재정 부담 미리보기
 */
export function previewLongTermContractCapImpact(
  career: CareerSave,
  teamId: TeamId,
  player: Player,
  proposal: StructuredLongTermProposal
): LongTermCapImpactPreview {
  const yrs = Math.max(1, Math.min(8, Math.round(proposal.years)));
  const salaries =
    proposal.annualSalariesByYear.length === yrs
      ? proposal.annualSalariesByYear
      : buildYearlySalarySchedule(yrs, proposal.annualSalariesByYear[0] * yrs || 2 * yrs, proposal.salaryStructure);
  const baseSum = salaries.reduce((a, b) => a + b, 0);
  const buyout = proposal.optionType !== '없음' ? Math.max(0, proposal.optionBuyoutBillion) : 0;
  const totalGuaranteedBillion = Number((baseSum + Math.max(0, proposal.signingBonusBillion) + buyout).toFixed(2));
  const optionExtra = proposal.optionType !== '없음' ? Math.max(0, proposal.optionYearSalaryBillion) : 0;
  const maxPotentialTotalBillion = Number(
    (baseSum + Math.max(0, proposal.signingBonusBillion) + Math.max(0, proposal.incentiveTotalBillion) + optionExtra).toFixed(2)
  );
  const aavGuaranteedBillion = Number((totalGuaranteedBillion / yrs).toFixed(2));

  const capSummary = computeSalaryCapSummary(career, teamId);
  const curPlayerCapContribution =
    player.teamId === teamId && player.rosterTier !== 'FA' && player.contract.currency === 'KRW'
      ? player.contract.annualSalary
      : 0;
  const baseTeamPayrollWithoutPlayer = Math.max(0, capSummary.teamTop40PayrollBillion - curPlayerCapContribution);
  const startSeason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season
      ? career.season
      : career.season + 1;
  const proratedBonus = Number((Math.max(0, proposal.signingBonusBillion) / yrs).toFixed(2));

  const yearlySchedule: YearlyCapImpactRow[] = [];
  let maxOverCap = 0;
  for (let i = 0; i < yrs; i += 1) {
    const season = startSeason + i;
    const baseSal = salaries[i];
    const capHit = Number((baseSal + proratedBonus).toFixed(2));
    // 미래 연도 샐러리캡 상한 연 2.5% 자연 성장 반영
    const capLimit = Number((capSummary.capBillion * Math.pow(1.025, i)).toFixed(1));
    const projectedTeamPayroll = Number((baseTeamPayrollWithoutPlayer + capHit).toFixed(2));
    const overCap = Number(Math.max(0, projectedTeamPayroll - capLimit).toFixed(2));
    maxOverCap = Math.max(maxOverCap, overCap);
    yearlySchedule.push({
      season,
      baseSalaryBillion: baseSal,
      signingBonusProratedBillion: proratedBonus,
      capHitBillion: capHit,
      projectedTeamPayrollBillion: projectedTeamPayroll,
      capLimitBillion: capLimit,
      projectedOverCapBillion: overCap,
    });
  }

  const capRiskLevel: LongTermCapImpactPreview['capRiskLevel'] =
    maxOverCap > 0
      ? '초과위험'
      : yearlySchedule.some((r) => r.projectedTeamPayrollBillion >= r.capLimitBillion * 0.92)
      ? '주의'
      : '안전';

  const summaryNote =
    capRiskLevel === '초과위험'
      ? `경쟁균형세 상한 최대 +${maxOverCap.toFixed(1)}억 초과 예상 — 연봉 구조 조정 또는 인센티브 비중 확대를 검토하세요.`
      : capRiskLevel === '주의'
      ? '샐러리캡 상한의 92% 이상에 근접합니다. 향후 추가 FA 영입 여력을 고려하세요.'
      : '계약 기간 전체에서 샐러리캡 및 구단 재정 부담이 안정권입니다.';

  return {
    totalGuaranteedBillion,
    maxPotentialTotalBillion,
    aavGuaranteedBillion,
    yearlySchedule,
    capRiskLevel,
    summaryNote,
  };
}

/**
 * 2~3단계 간결한 장기계약 협상 평가 (선수 선호도 · 옵션 · 바이아웃 · 보장금 비중 종합 반영)
 */
export function evaluateLongTermNegotiationStep(
  career: CareerSave,
  player: Player,
  proposal: StructuredLongTermProposal,
  step: 1 | 2 | 3
): NegotiationStepFeedback {
  const pref = computePlayerContractPreference(career, player);
  const yrs = Math.max(1, Math.min(8, Math.round(proposal.years)));
  const baseSum = proposal.annualSalariesByYear.reduce((a, b) => a + b, 0);
  const buyout = proposal.optionType !== '없음' ? Math.max(0, proposal.optionBuyoutBillion) : 0;
  const guaranteed = baseSum + Math.max(0, proposal.signingBonusBillion) + buyout;
  const totalOffer = Number((baseSum + Math.max(0, proposal.signingBonusBillion) + Math.max(0, proposal.incentiveTotalBillion)).toFixed(2));

  // FA 시장 선수는 KBO 공식 FA 규정(외부 2명 제한 · 보호명단 제출 선행 · 실제 FA 시장가치 · 에이전트 수락 판정)을 엄격히 준수
  if (pref.isMarketFa) {
    const isExternalRegularFa = !pref.isOwnFormerFa && !pref.isReleasedFreeAgent;
    const fairTotal = pref.faFairTotalBillion ?? Number((pref.estimatedMarketAavBillion * pref.preferredMinYears).toFixed(1));
    const fairYears = pref.faFairYears ?? pref.preferredMinYears;
    const maxYears = pref.maxRealisticYears ?? pref.preferredMaxYears;
    const recommendedOptionType: ContractOptionType =
      player.age >= 32 ? '선수옵션' : '상호옵션';

    if (isExternalRegularFa && career.pendingFaProtection) {
      return {
        step,
        accepted: false,
        acceptanceScore: 0,
        playerResponse: '먼저 진행 중인 FA 보상선수 보호명단 제출을 완료해야 다음 외부 FA 계약을 체결할 수 있습니다.',
      };
    }
    if (isExternalRegularFa && (pref.externalFaSignedCount ?? 0) >= (pref.externalFaLimit ?? MAX_EXTERNAL_FA_PER_CLUB)) {
      return {
        step,
        accepted: false,
        acceptanceScore: 0,
        playerResponse: `KBO 규정상 단일 시즌 외부 FA 영입은 최대 ${pref.externalFaLimit ?? MAX_EXTERNAL_FA_PER_CLUB}명까지 가능합니다. (현재 ${pref.externalFaSignedCount}/${pref.externalFaLimit}명 완료 · 원소속 FA 재계약은 제한 없음)`,
      };
    }
    if (yrs > maxYears) {
      return {
        step,
        accepted: false,
        acceptanceScore: 20,
        playerResponse: `만 ${player.age}세 ${player.name} 선수의 최대 현실적 FA 계약 기간은 ${maxYears}년입니다.`,
        counterSuggestion: {
          years: Math.min(maxYears, fairYears),
          totalGuaranteedBillion: Number((fairTotal * 0.92).toFixed(1)),
          recommendedOptionType,
        },
      };
    }

    const baseGuaranteed = Number((baseSum + Math.max(0, proposal.signingBonusBillion)).toFixed(2));
    const incentiveAmt = Math.max(0, proposal.incentiveTotalBillion);
    const guaranteedShare = baseGuaranteed / Math.max(0.1, totalOffer);
    const minGuaranteedFloor = Number((fairTotal * 0.78).toFixed(1));
    // 인센티브 과다 부풀리기(저가 보장 + 고액 미보장 옵션) 차단: 보장금 70% 이상 + 적정가 78% 이상 필수
    if (guaranteedShare < 0.7 || baseGuaranteed < minGuaranteedFloor) {
      return {
        step,
        accepted: false,
        acceptanceScore: Math.max(10, Math.min(58, Math.round((baseGuaranteed / Math.max(1, fairTotal)) * 65))),
        playerResponse: `FA 계약은 확정 보장 금액(연봉+계약금)이 최소 ${minGuaranteedFloor.toFixed(1)}억 원 이상(전체 제안의 70% 이상)이어야 합니다. 현재 확정 보장 ${baseGuaranteed.toFixed(1)}억 원은 기준에 크게 미달합니다.`,
        counterSuggestion: {
          years: Math.min(maxYears, fairYears),
          totalGuaranteedBillion: Number(Math.max(fairTotal * 0.9, minGuaranteedFloor).toFixed(1)),
          recommendedOptionType,
        },
      };
    }

    // 인센티브는 보장액의 최대 35%까지만 가중치(70%)로 반영하여 허수 총액 어뷰징 방지
    const effectiveFaOffer = Number(
      (baseGuaranteed + Math.min(incentiveAmt, baseGuaranteed * 0.35) * 0.7).toFixed(2)
    );
    const officialEval = evaluatePlayerContractAcceptance(
      career,
      player,
      effectiveFaOffer,
      yrs,
      fairTotal,
      fairYears
    );
    const rivalFloor = pref.competingHighestBidBillion ? pref.competingHighestBidBillion * 1.02 : 0;
    const beatsRival = rivalFloor <= 0 || effectiveFaOffer >= rivalFloor;
    const ratio = effectiveFaOffer / Math.max(1, fairTotal);
    const accepted = officialEval.accepted && beatsRival;
    const acceptanceScore = accepted
      ? Math.max(76, Math.min(100, Math.round(ratio * 84)))
      : Math.max(8, Math.min(70, Math.round(ratio * 68)));

    const targetTotalNeeded = Number(Math.max(fairTotal, rivalFloor).toFixed(1));
    return {
      step,
      accepted,
      acceptanceScore,
      playerResponse: !beatsRival
        ? `타 구단 최고 입찰(${pref.competingHighestBidBillion!.toFixed(1)}억)을 상회하는 약 ${targetTotalNeeded.toFixed(1)}억 원 이상의 확정 보장 조건이 필요합니다.`
        : accepted
        ? `${player.name} 측이 FA 조건(총액 ${totalOffer.toFixed(1)}억 · 확정 보장 ${baseGuaranteed.toFixed(1)}억${proposal.optionType !== '없음' ? ` · ${proposal.optionType}` : ''})에 합의 의사를 밝혔습니다. 최종 승인 시 KBO FA 공식 규정(${pref.faCompensationRule})에 따라 체결됩니다.`
        : officialEval.reason,
      counterSuggestion: accepted
        ? undefined
        : {
            years: Math.min(maxYears, fairYears),
            totalGuaranteedBillion: targetTotalNeeded,
            recommendedOptionType,
          },
    };
  }

  const maxAllowedNonFaYears = pref.maxRealisticYears ?? 6;
  const recommendedOptionType: ContractOptionType =
    player.age >= 32 ? '선수옵션' : pref.earlyExtensionEligible ? '구단옵션' : '상호옵션';
  const reqTargets = computeRequiredNonFaContractTargets(pref, Math.min(yrs, maxAllowedNonFaYears));

  if (yrs > maxAllowedNonFaYears) {
    return {
      step,
      accepted: false,
      acceptanceScore: 22,
      playerResponse: `만 ${player.age}세 ${player.name} 선수의 현실적 최대 다년계약 기간은 ${maxAllowedNonFaYears}년입니다.`,
      counterSuggestion: {
        years: Math.min(maxAllowedNonFaYears, pref.preferredMinYears),
        totalGuaranteedBillion: computeRequiredNonFaContractTargets(pref, Math.min(maxAllowedNonFaYears, pref.preferredMinYears)).targetBaseTotal,
        recommendedOptionType,
      },
    };
  }

  let termScore = 0;
  if (yrs >= pref.preferredMinYears && yrs <= pref.preferredMaxYears) termScore = 6;
  else if (yrs < pref.preferredMinYears) termScore = -8 * (pref.preferredMinYears - yrs);
  else termScore = -2 * (yrs - pref.preferredMaxYears); // 선호 기간을 크게 초과하는 7~8년 장기 구속은 추가 보장이 필요

  // 선수 측 역제안은 그대로 받아들였을 때 실제로 합의되는 금액이어야 함 (기간 감점분 포함)
  const counterTotalBillion = Number(
    (reqTargets.targetBaseTotal * Math.max(1, (75 - termScore) / 74)).toFixed(1)
  );

  // 비FA 다년계약 절대 하한 검증: 바이아웃·옵션 연봉·인센티브로 저가 연봉(예: 8년 저연봉)을 덮는 어뷰징 원천 차단
  const baseGuaranteed = Number((baseSum + Math.max(0, proposal.signingBonusBillion)).toFixed(2));
  const baseAav = baseGuaranteed / yrs;
  if (baseGuaranteed < reqTargets.minGuaranteedBaseTotal || baseAav < reqTargets.minGuaranteedAav) {
    const floorRatioScore = Math.max(
      5,
      Math.min(58, Math.round((baseGuaranteed / Math.max(1, reqTargets.targetBaseTotal)) * 68))
    );
    return {
      step,
      accepted: false,
      acceptanceScore: floorRatioScore,
      playerResponse: `${player.name} 측은 ${yrs}년 장기 계약에 상응하는 확정 연봉 보장(최소 총 ${reqTargets.minGuaranteedBaseTotal.toFixed(1)}억 · 연평균 ${reqTargets.minGuaranteedAav.toFixed(1)}억 이상)을 요구했습니다. 옵션·인센티브만으로 낮은 연봉을 대체할 수 없습니다.`,
      counterSuggestion: {
        years: yrs,
        totalGuaranteedBillion: counterTotalBillion,
        recommendedOptionType,
      },
    };
  }

  // 인센티브와 옵션 가치는 확정 연봉의 소폭 보조로만 인정 (상한 엄격 제한)
  const rawIncentiveVal = Math.max(0, proposal.incentiveTotalBillion) * (1 - pref.guaranteePreference / 160);
  const creditedIncentiveVal = Math.min(rawIncentiveVal, baseGuaranteed * 0.18);

  let rawOptionValueBonus = 0;
  if (proposal.optionType === '선수옵션') {
    rawOptionValueBonus = Math.min(reqTargets.targetAav * 0.35, Math.max(0.3, proposal.optionYearSalaryBillion * 0.15));
  } else if (proposal.optionType === '상호옵션') {
    rawOptionValueBonus = Math.min(reqTargets.targetAav * 0.25, Math.max(0.2, proposal.optionYearSalaryBillion * 0.08 + Math.min(buyout, reqTargets.targetAav * 0.3) * 0.25));
  } else if (proposal.optionType === '구단옵션') {
    rawOptionValueBonus = buyout >= proposal.optionYearSalaryBillion * 0.15 ? 0.1 : -Math.min(reqTargets.targetAav * 0.2, proposal.optionYearSalaryBillion * 0.1);
  }
  const creditedOptionBonus = Math.max(-reqTargets.targetAav * 0.25, Math.min(rawOptionValueBonus, reqTargets.targetBaseTotal * 0.06));

  const effectiveAav = (baseGuaranteed + creditedIncentiveVal + creditedOptionBonus) / yrs;
  const marketRatio = effectiveAav / Math.max(0.5, reqTargets.targetAav);

  // 보장금 선호도가 높은 선수는 인센티브 비중이 과도하면 감점
  const incentiveRatio = proposal.incentiveTotalBillion / Math.max(1, baseGuaranteed + proposal.incentiveTotalBillion);
  const guaranteePenalty =
    pref.guaranteePreference >= 75 && incentiveRatio > 0.25 ? Math.round((incentiveRatio - 0.25) * 40) : 0;

  // 협상 2~3단계에서 성의 있는 조율 보너스 소폭 반영
  const stepBonus = step === 3 ? 3 : step === 2 ? 1 : 0;
  const rawScore = Math.round(marketRatio * 74 + termScore - guaranteePenalty + stepBonus);
  const acceptanceScore = Math.max(5, Math.min(100, rawScore));
  const accepted = acceptanceScore >= 74;

  let playerResponse = '';
  if (accepted) {
    playerResponse = `${player.name} 측이 제안 조건(${yrs}년 확정 보장 ${baseGuaranteed.toFixed(1)}억${proposal.optionType !== '없음' ? ` · ${proposal.optionType} 포함` : ''})에 긍정적으로 합의 의사를 밝혔습니다. 최종 승인 시 계약이 확정됩니다.`;
  } else if (guaranteePenalty >= 6) {
    playerResponse = `${player.name} 측은 인센티브 비중보다 확정 보장 금액 비중을 더 높여달라고 요청했습니다.`;
  } else if (yrs < pref.preferredMinYears) {
    playerResponse = `${player.name} 측은 최소 ${pref.preferredMinYears}년 이상의 계약 기간 안정성을 원하고 있습니다.`;
  } else {
    playerResponse = `${player.name} 측이 ${yrs}년 장기 구속 가치 대비 보장 조건이 부족하다며 약 ${counterTotalBillion.toFixed(1)}억 원(연평균 ${(counterTotalBillion / yrs).toFixed(1)}억) 수준으로 상향 조정을 요청했습니다.`;
  }

  return {
    step,
    accepted,
    acceptanceScore,
    playerResponse,
    counterSuggestion: accepted
      ? undefined
      : {
          years: yrs,
          totalGuaranteedBillion: counterTotalBillion,
          recommendedOptionType,
        },
  };
}

/**
 * 구조화 장기계약(FA / 비FA 다년 / 유망주 조기 다년계약) 최종 승인 체결
 * - 연도별 연봉 · 계약금 · 인센티브 검증 조건 · 구단/선수/상호 옵션 · 바이아웃 일괄 반영
 * - 중복 지출 방지: 계약금(FA)만 즉시 차감하고 연봉은 시즌 급여 정산에 일원화
 */
export function signStructuredLongTermContract(
  career: CareerSave,
  playerId: string,
  proposal: StructuredLongTermProposal
): { nextCareer: CareerSave; backupSnapshot: CareerSave; summary: string } {
  const curPlayer = career.players[playerId];
  if (!curPlayer || curPlayer.category !== '국내') {
    throw new Error('구조화 장기계약 대상 국내 선수를 찾을 수 없습니다.');
  }
  const isMarketFa = curPlayer.rosterTier === 'FA' || curPlayer.contract?.status === 'FA';
  if (!isMarketFa && curPlayer.teamId !== career.playerTeamId) {
    throw new Error('우리 구단 소속 선수 또는 FA 시장 선수만 장기계약을 체결할 수 있습니다.');
  }

  const yrs = Math.max(2, Math.min(8, Math.round(proposal.years)));
  const salaries =
    proposal.annualSalariesByYear.length === yrs
      ? proposal.annualSalariesByYear.map((s) => Number(Math.max(0.33, s).toFixed(2)))
      : buildYearlySalarySchedule(yrs, (proposal.annualSalariesByYear[0] || 2) * yrs, proposal.salaryStructure);
  const signingBonus = isMarketFa ? Number(Math.max(0, proposal.signingBonusBillion).toFixed(2)) : 0;
  const incentiveTotal = Number(Math.max(0, proposal.incentiveTotalBillion).toFixed(2));
  const incentiveAnnual = Number((incentiveTotal / yrs).toFixed(2));
  const buyout = proposal.optionType !== '없음' ? Number(Math.max(0, proposal.optionBuyoutBillion).toFixed(2)) : 0;
  const optSalary = proposal.optionType !== '없음' ? Number(Math.max(0.5, proposal.optionYearSalaryBillion).toFixed(2)) : undefined;
  const baseSum = Number(salaries.reduce((a, b) => a + b, 0).toFixed(2));
  const totalValue = Number((baseSum + signingBonus + incentiveTotal).toFixed(2));
  const condLabel = proposal.incentiveTarget || getIncentiveConditionLabel(proposal.incentiveConditionCode);

  // FA 시장 선수는 반드시 공식 signExternalFaPlayer를 경유해
  // 외부 FA 2명 한도 · A/B등급 보상선수 보호명단 · C등급 보상금 · 시장가치 검증 · FA 경쟁 입찰 정산을 100% 동일 적용
  if (isMarketFa) {
    const evalRes = evaluateLongTermNegotiationStep(
      career,
      curPlayer,
      { ...proposal, years: yrs, annualSalariesByYear: salaries, signingBonusBillion: signingBonus },
      3
    );
    if (!evalRes.accepted) {
      throw new Error(`협상 미타결: ${evalRes.playerResponse}`);
    }
    const faRes = signExternalFaPlayer(career, playerId, yrs, totalValue, {
      structuredTerms: {
        annualSalariesByYear: salaries,
        signingBonusBillion: signingBonus,
        incentiveTotalBillion: incentiveTotal,
        incentiveConditionCode: incentiveTotal > 0 ? proposal.incentiveConditionCode : undefined,
        incentiveTarget: incentiveTotal > 0 ? condLabel : undefined,
        optionType: proposal.optionType,
        optionYearSalaryBillion: optSalary,
        optionBuyoutBillion: buyout,
      },
    });
    if (!faRes.accepted) {
      throw new Error(`FA 협상 결렬: ${faRes.message}`);
    }
    return {
      nextCareer: faRes.nextCareer,
      backupSnapshot: faRes.backupSnapshot,
      summary: faRes.message,
    };
  }

  const evalRes = evaluateLongTermNegotiationStep(career, curPlayer, { ...proposal, years: yrs, annualSalariesByYear: salaries, signingBonusBillion: signingBonus }, 3);
  if (!evalRes.accepted) {
    throw new Error(`협상 미타결: ${evalRes.playerResponse}`);
  }

  // 계약금 보유 자금 검증 (현금 운용 모드일 때)
  if (signingBonus > 0 && career.finances.cashBalanceBillion !== null && career.finances.cashBalanceBillion < signingBonus) {
    throw new Error(`계약금(${signingBonus.toFixed(1)}억) 지급에 필요한 보유 자금이 부족합니다.`);
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  const dateStr = getCareerCurrentIsoDate(next);
  const pref = computePlayerContractPreference(next, p);

  const isRolledOverOffseason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season;
  const hasCurrentSeasonContract =
    !isMarketFa &&
    (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON' || isRolledOverOffseason) &&
    p.contract.status === '확정' &&
    (p.contract.yearsRemaining ?? 0) >= 1;

  const startSeason = hasCurrentSeasonContract
    ? Math.max(next.season + 1, (p.contract.endSeason ?? next.season) + 1)
    : next.phase === 'OFFSEASON' && !isRolledOverOffseason
    ? next.season + 1
    : next.season;
  const endSeason = startSeason + yrs - 1;
  const optNote =
    proposal.optionType !== '없음'
      ? ` · ${proposal.optionType} 1년 ${optSalary?.toFixed(1)}억(바이아웃 ${buyout.toFixed(1)}억)`
      : '';
  const tag = isMarketFa
    ? 'FA 장기계약'
    : pref.earlyExtensionEligible
    ? '유망주 조기 다년계약'
    : '비FA 장기 연장계약';

  if (signingBonus > 0) {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - signingBonus).toFixed(2));
    }
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + signingBonus).toFixed(2));
  }

  if (hasCurrentSeasonContract) {
    // 당해 시즌 확정 계약이 남아 있으므로 차기 시즌 발효 예정 연장계약으로 등록 (중복 지출 원천 차단)
    p.contract.pendingExtension = {
      years: yrs,
      annualSalary: salaries[0],
      annualSalariesByYear: salaries,
      signingBonus,
      incentiveTotalBillion: incentiveTotal,
      incentiveBonusBillion: incentiveAnnual,
      incentiveTarget: condLabel,
      incentiveConditionCode: proposal.incentiveConditionCode,
      optionType: proposal.optionType,
      optionYearSalary: optSalary,
      optionBuyoutBillion: buyout,
      totalValue,
      startSeason,
      endSeason,
      signedSeason: next.season,
      signedDate: dateStr,
      isEarlyProspectExtension: pref.earlyExtensionEligible,
      note: `${tag} ${yrs}년 총 ${totalValue.toFixed(1)}억${optNote}`,
    };
  } else {
    p.contract = {
      ...p.contract,
      status: '확정',
      currency: 'KRW',
      years: yrs,
      yearsRemaining: yrs,
      annualSalary: salaries[0],
      annualSalariesByYear: salaries,
      signingBonus,
      totalValue,
      startSeason,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      optionType: proposal.optionType,
      optionYearSalary: optSalary,
      optionBuyoutBillion: buyout,
      incentiveTarget: incentiveTotal > 0 ? condLabel : undefined,
      incentiveConditionCode: incentiveTotal > 0 ? proposal.incentiveConditionCode : undefined,
      incentiveTotalBillion: incentiveTotal > 0 ? incentiveTotal : undefined,
      incentiveBonusBillion: incentiveTotal > 0 ? incentiveAnnual : undefined,
      incentivePaid: false,
      optionBonusPaidBillion: 0,
      note: `${tag} ${yrs}년 총 ${totalValue.toFixed(1)}억${optNote}`,
    };
  }

  p.salaryNegotiationStatus = '협상완료';
  p.morale = '만족';
  p.dissatisfaction = Math.max(0, (p.dissatisfaction ?? 15) - 25);

  const summary = `[${tag}] ${p.name} ${yrs}년 총 ${totalValue.toFixed(1)}억 (보장 ${(baseSum + signingBonus).toFixed(1)}억 · 인센티브 ${incentiveTotal.toFixed(1)}억${optNote})`;
  next.transactionLogs.unshift({
    id: `tx-ltc-${Date.now()}`,
    date: dateStr,
    type: '계약',
    teamId: next.playerTeamId,
    summary,
  });

  if (totalValue >= 40) {
    queueMediaInterviewInPlace(next, 'BIG_FA_SIGNING', {
      playerName: p.name,
      contractSummary: `${yrs}년 총 ${totalValue.toFixed(1)}억 원`,
    });
  }

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, summary };
}

/**
 * AI 구단도 동일한 장기계약·옵션·바이아웃 규칙으로 유망주/핵심 주축 조기 다년계약 체결
 */
export function runAiStructuredLongTermExtensionsInPlace(
  career: CareerSave,
  rng: SeededRng,
  dateStr = `${career.season}-12-01`
): string[] {
  const summaries: string[] = [];
  for (const tid of getActiveTeamIds(career)) {
    if (tid === career.playerTeamId) continue;
    const cap = computeSalaryCapSummary(career, tid);
    if (cap.overCapBillion > 0) continue;

    // 유망주 조기 다년계약(만 22~26세, OVR 75+, 잔여 1년) 또는 핵심 비FA 다년계약 후보 1명 선별
    const candidates = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.category === '국내' &&
          p.rosterTier === '1군' &&
          !isMilitaryServing(p.militaryStatus) &&
          (p.contract.yearsRemaining ?? 1) <= 1 &&
          !p.contract.pendingExtension &&
          p.age >= 22 &&
          p.age <= 30 &&
          p.ability >= 76
      )
      .sort((a, b) => b.ability - a.ability);

    const target = candidates[0];
    if (!target || rng.next() > 0.35) continue;

    const pref = computePlayerContractPreference(career, target);
    const years = pref.earlyExtensionEligible ? 4 : Math.min(5, Math.max(3, pref.preferredMinYears));
    const totalBase = Number((pref.estimatedMarketAavBillion * years * 0.96).toFixed(1));
    const structure: ContractSalaryStructure = pref.earlyExtensionEligible ? '백로드' : '균등';
    const salaries = buildYearlySalarySchedule(years, totalBase, structure);
    const optionType: ContractOptionType = pref.earlyExtensionEligible
      ? '구단옵션'
      : rng.next() < 0.5
      ? '상호옵션'
      : '선수옵션';
    const optSal = Number((pref.estimatedMarketAavBillion * 1.05).toFixed(1));
    const buyout = Number(Math.max(0.5, optSal * 0.15).toFixed(1));
    const incentiveTotal = Number(Math.max(0.5, totalBase * 0.08).toFixed(1));
    const condCode: ContractIncentiveConditionCode =
      target.role === '투수' ? 'IP_140' : 'PA_450';

    if (cap.teamTop40PayrollBillion - target.contract.annualSalary + salaries[0] > cap.capBillion * 0.98) {
      continue;
    }

    const startSeason = career.season + 1;
    const endSeason = startSeason + years - 1;
    const totalVal = Number((totalBase + incentiveTotal).toFixed(1));

    target.contract.pendingExtension = {
      years,
      annualSalary: salaries[0],
      annualSalariesByYear: salaries,
      signingBonus: 0,
      incentiveTotalBillion: incentiveTotal,
      incentiveBonusBillion: Number((incentiveTotal / years).toFixed(2)),
      incentiveTarget: getIncentiveConditionLabel(condCode),
      incentiveConditionCode: condCode,
      optionType,
      optionYearSalary: optSal,
      optionBuyoutBillion: buyout,
      totalValue: totalVal,
      startSeason,
      endSeason,
      signedSeason: career.season,
      signedDate: dateStr,
      isEarlyProspectExtension: pref.earlyExtensionEligible,
      note: `AI ${pref.earlyExtensionEligible ? '조기 다년계약' : '비FA 다년계약'} ${years}년 ${totalVal}억 (${optionType})`,
    };
    adjustAiClubFinancesInPlace(career, tid, 0);
    const clubName = KBO_TEAMS[tid]?.shortName ?? tid;
    summaries.push(`${clubName} ${target.name} ${years}년 ${totalVal}억 (${optionType})`);
  }
  return summaries;
}
