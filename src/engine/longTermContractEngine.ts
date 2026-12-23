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
import { computeFaQualification } from './deepFranchise';
import { isMilitaryServing } from './militaryEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';
import { SeededRng } from './rng';
import { computeSalaryCapSummary } from './salaryCapEngine';
import { calcERA, calcOPS } from './stats';

export type ContractSalaryStructure = '균등' | '프론트로드' | '백로드';
export type ContractOptionType = '없음' | '구단옵션' | '선수옵션' | '상호옵션';

export interface PlayerContractPreferenceProfile {
  termPreference: '단기선호' | '균형' | '장기선호';
  guaranteePreference: number; // 0..100 (높을수록 보장금 비중 중시)
  preferredMinYears: number;
  preferredMaxYears: number;
  estimatedMarketAavBillion: number;
  yearsUntilFa: number;
  earlyExtensionEligible: boolean;
  preferenceSummary: string;
  roleRequirement?: string;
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
    : Math.max(1, faQual.requiredSeasons - faQual.creditedSeasons);
  const injCount = player.injuryHistoryCount ?? 0;
  const recent3 = player.recent3YrScore ?? player.ability;
  const effSkill = player.ability * 0.65 + recent3 * 0.35;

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

  // 조기 다년계약은 FA 전 저연차 기간이 포함되므로 현실적 할인율 반영
  if (earlyExtensionEligible && yearsUntilFa >= 3) {
    baseAav *= Math.max(0.48, 0.85 - yearsUntilFa * 0.065);
  }
  if (player.age >= 35) baseAav *= 0.72;
  else if (player.age >= 33) baseAav *= 0.84;
  if (injCount >= 3) baseAav *= 0.88;

  const estimatedMarketAavBillion = Number(Math.max(0.8, Math.min(34, baseAav)).toFixed(1));

  // 선수 유형별 선호도
  const hashBias = (player.id.charCodeAt(player.id.length - 1) % 15) - 7; // -7..+7 개인차
  if (earlyExtensionEligible) {
    return {
      termPreference: '장기선호',
      guaranteePreference: Math.max(55, Math.min(92, 74 + hashBias)),
      preferredMinYears: 4,
      preferredMaxYears: 6,
      estimatedMarketAavBillion,
      yearsUntilFa,
      earlyExtensionEligible: true,
      preferenceSummary: `유망주 조기 다년계약 대상 (FA까지 ${yearsUntilFa}시즌) — 안정적인 장기 계약(4~6년)과 꾸준한 1군 기회를 선호합니다.`,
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
    yearsUntilFa,
    earlyExtensionEligible: false,
    preferenceSummary: `전성기 주축 (만 ${player.age}세 · 최근 3년 지수 ${Math.round(recent3)}) — 높은 총 보장 금액과 ${termPref === '장기선호' ? '4~6년 장기 안정성' : '3~5년 균형 계약'}을 선호합니다.`,
  };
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
  const incentiveVal = Math.max(0, proposal.incentiveTotalBillion) * (1 - pref.guaranteePreference / 150);

  // 옵션 가치 가감 (선수옵션/상호옵션 + 바이아웃은 선수에게 매력적, 구단옵션은 바이아웃이 충분해야 긍정적)
  let optionValueBonus = 0;
  if (proposal.optionType === '선수옵션') {
    optionValueBonus = Math.max(0.5, proposal.optionYearSalaryBillion * 0.25);
  } else if (proposal.optionType === '상호옵션') {
    optionValueBonus = Math.max(0.3, proposal.optionYearSalaryBillion * 0.12 + buyout * 0.4);
  } else if (proposal.optionType === '구단옵션') {
    optionValueBonus = buyout >= proposal.optionYearSalaryBillion * 0.15 ? 0.1 : -proposal.optionYearSalaryBillion * 0.12;
  }

  const effectiveAav = (guaranteed + incentiveVal + optionValueBonus) / yrs;
  const marketRatio = effectiveAav / Math.max(0.5, pref.estimatedMarketAavBillion);

  let termScore = 0;
  if (yrs >= pref.preferredMinYears && yrs <= pref.preferredMaxYears) termScore = 10;
  else if (yrs < pref.preferredMinYears) termScore = -8 * (pref.preferredMinYears - yrs);
  else termScore = 4;

  // 보장금 선호도가 높은 선수는 인센티브 비중이 과도하면 감점
  const incentiveRatio = proposal.incentiveTotalBillion / Math.max(1, guaranteed + proposal.incentiveTotalBillion);
  const guaranteePenalty =
    pref.guaranteePreference >= 75 && incentiveRatio > 0.25 ? Math.round((incentiveRatio - 0.25) * 40) : 0;

  // 협상 2~3단계에서 성의 있는 조율 보너스 소폭 반영
  const stepBonus = step === 3 ? 4 : step === 2 ? 2 : 0;
  const rawScore = Math.round(marketRatio * 74 + termScore - guaranteePenalty + stepBonus);
  const acceptanceScore = Math.max(5, Math.min(100, rawScore));
  const accepted = acceptanceScore >= 72;

  const recommendedTotal = Number((pref.estimatedMarketAavBillion * pref.preferredMinYears).toFixed(1));
  const recommendedOptionType: ContractOptionType =
    player.age >= 32 ? '선수옵션' : pref.earlyExtensionEligible ? '구단옵션' : '상호옵션';

  let playerResponse = '';
  if (accepted) {
    playerResponse = `${player.name} 측이 제안 조건(총 보장 ${guaranteed.toFixed(1)}억${proposal.optionType !== '없음' ? ` · ${proposal.optionType} 포함` : ''})에 긍정적으로 합의 의사를 밝혔습니다. 최종 승인 시 계약이 확정됩니다.`;
  } else if (guaranteePenalty >= 6) {
    playerResponse = `${player.name} 측은 인센티브 비중보다 확정 보장 금액 비중을 더 높여달라고 요청했습니다.`;
  } else if (yrs < pref.preferredMinYears) {
    playerResponse = `${player.name} 측은 최소 ${pref.preferredMinYears}년 이상의 계약 기간 안정성을 원하고 있습니다.`;
  } else {
    playerResponse = `${player.name} 측이 시장가치 대비 보장 조건이 부족하다며 약 ${recommendedTotal.toFixed(1)}억 원(${pref.preferredMinYears}년) 수준으로 상향 조정을 요청했습니다.`;
  }

  return {
    step,
    accepted,
    acceptanceScore,
    playerResponse,
    counterSuggestion: accepted
      ? undefined
      : {
          years: pref.preferredMinYears,
          totalGuaranteedBillion: recommendedTotal,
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
  const isMarketFa = curPlayer.rosterTier === 'FA';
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

  const baseSum = Number(salaries.reduce((a, b) => a + b, 0).toFixed(2));
  const totalValue = Number((baseSum + signingBonus + incentiveTotal).toFixed(2));
  const startSeason = hasCurrentSeasonContract
    ? Math.max(next.season + 1, (p.contract.endSeason ?? next.season) + 1)
    : next.phase === 'OFFSEASON' && !isRolledOverOffseason
    ? next.season + 1
    : next.season;
  const endSeason = startSeason + yrs - 1;
  const condLabel = proposal.incentiveTarget || getIncentiveConditionLabel(proposal.incentiveConditionCode);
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
    if (isMarketFa) {
      p.teamId = next.playerTeamId;
      p.rosterTier = '1군';
      p.signedAsFaSeason = startSeason;
      p.acquiredSeason = startSeason;
    }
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
