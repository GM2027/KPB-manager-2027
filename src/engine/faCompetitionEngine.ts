import { isPostedPlayerStillAbroad } from './postingRules';
import { legacyFnv } from '../data/legacyNameSeeds';
import { cloneCareerState } from './cloneCareerState';
import { getKboFirstTeamLimits } from './expansionRules';
import { getAiDiscretionaryBudgetBillion } from './seasonBudgetEngine';
import { isMilitaryServing } from './militaryEngine';
import { getActiveTeamIds, KBO_TEAMS, MLB_CLUBS } from '../data/kboTeams';
import { ensurePlayerUniformNumberUniqueInPlace } from '../data/playerMetadata';
import {
  BatterStats,
  CareerSave,
  FaClubBid,
  FaCompetitionState,
  FaMarketNegotiation,
  MlbOverseasFaOffer,
  PitcherStats,
  Player,
  TeamId,
} from '../types/kbo';
import { recordMlbExportPlayer } from './franchiseSystems';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import {
  detachDepartedPlayerFromClubInPlace,
  prunePlayerFromPendingFaCompensationPicksInPlace,
} from './departedPlayerCleanup';
import { resetPlayerDissatisfactionOnTransferInPlace } from './dissatisfactionEngine';
import {
  addDaysToIsoDate,
  buildTeamFaProtectionPool,
  getKboFaCompensationRuleForSeason,
  getPriorFaQualificationCount,
  resolveFaProtectionAndCompensationSelection,
  resolveKboFaGradeForPlayer,
} from './faCompensationEngine';
import {
  applyFranchiseStarTransferConsequencesInPlace,
  evaluateFranchiseStar,
  isLifetimeOneClubFaRetentionPlayer,
} from './franchiseStarEngine';
import { getBreakoutSalaryDemandBoostPct } from './unexpectedStarEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import {
  appendPlayerTeamHistoryInPlace,
  markReleasedPlayerSignedInPlace,
  syncActingCaptainInPlace,
} from './leagueLifeEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { resolveRecordOps } from './ratingEvaluationEngine';
import { evaluateOverseasRecord, OVERSEAS_RECORD_MIN_SCORE } from './overseasRecord';
import { getMlbPostingCycleSeason } from './postingRules';
import { SeededRng } from './rng';
import { isReleasedPlayerBoundForUlsan } from './ulsanWhalesSeasonEngine';
import {
  autoSettleUnpaidObligationsInPlace,
  computeSalaryCapSummary,
  getAnnualKboCapBillion,
  getAnnualKboFloorBillion,
  getCurrentCareerDate,
} from './salaryCapEngine';
import {
  DIFFICULTY_CONFIG,
  enforceClubOfficial68CapInPlace,
  reassignNonConflictingUniformNumber,
  runAiClubsOverseasReturneeMarketInPlace,
} from './deepFranchise';
import { calcAVG, calcERA, calcOPS, computeStandings } from './stats';

/**
 * 현실적 FA 최대 계약 기간 산출 (2027 KBO 실전 FA 시장 기준)
 * - 만 38~39세 레전드: 최대 2년 (양의진 39세 2년 55억 등)
 * - 만 35~37세 베테랑 주전: 최대 3년 (김태국 37세 3년 25억 · 문승완 37세 2+1년 15억 · 오태준 35세 3년 11억)
 * - 만 34세 준베테랑: 일반 최대 4년 (전병욱 34세 4년 14억 · 초특급 최대 6년)
 * - 만 33세 이하 초특급 프랜차이즈 스타: 8~10년 초대형 장기계약 허용 (구자우 33세 8년 308억 등)
 */
/** 일반(초특급 프랜차이즈 외) FA 시세 배율 — 2027 현대 KBO 실전 FA 시장 시세 기준 */
export const FA_GENERAL_MARKET_SCALE = 0.95;
/** 불펜(마무리·필승조·중간) FA 시세 배율 — 같은 OVR의 선발·야수보다 낮게 평가 (특급 마무리 4년 50~60억대) */
const FA_RELIEVER_MARKET_SCALE = 0.78;
/** 만 30세 이상 불펜 연평균 상한 (억원) */
const FA_RELIEVER_AAV_CEILING = 16;

/** 20대 FA가 전성기를 통째로 파는 정도 (만 30세 이상은 0) */
function getYoungFaWeight(age: number): number {
  if (age >= 30) return 0;
  if (age === 29) return 0.5;
  if (age === 28) return 0.7;
  if (age === 27) return 0.85;
  if (age === 26) return 0.95;
  return 1;
}

/**
 * 20대 핵심 FA 시세 가산
 * - 기량은 계약 기간 중 기대되는 성장분(만 25세 이하 50% · 26~27세 35% · 28세 20%)을 더해 평가
 * - annualMult: 나이·기량·남은 성장폭에 따른 연평균 배율
 * - eliteStrength(0~1): 특급 선수의 연평균·총액 상한을 넓히는 정도 (OVR 76 → 0, 84 이상 → 1)
 */
export function getYoungFaPremium(p: Pick<Player, 'age' | 'ability' | 'potential'>): {
  annualMult: number;
  eliteStrength: number;
} {
  const youth = getYoungFaWeight(p.age);
  const growthRate = p.age <= 25 ? 0.5 : p.age <= 27 ? 0.35 : p.age === 28 ? 0.2 : 0;
  const growthRoom = Math.max(0, p.potential - p.ability);
  const projected = p.ability + growthRoom * growthRate;
  const skill = p.ability >= 70 ? clamp((projected - 72) / 10, 0, 1) : 0;
  const upside = clamp(growthRoom / 8, 0, 1);
  return {
    annualMult: 1 + youth * skill * (0.2 + 0.2 * upside),
    eliteStrength: youth * clamp((p.ability - 76) / 8, 0, 1),
  };
}

export function getMaxRealisticFaYears(
  age: number,
  ability = 75,
  options?: { isMegaFranchise?: boolean; franchiseScore?: number; potential?: number; isReliever?: boolean }
): number {
  if (options?.isReliever) {
    if (age >= 38) return ability >= 78 ? 2 : 1;
    if (age >= 35) return ability >= 66 ? 3 : 2;
    return ability >= 72 ? 4 : 3;
  }

  const isMega =
    Boolean(options?.isMegaFranchise) ||
    ((options?.franchiseScore ?? 0) >= 75 && ability >= 85 && age <= 33);

  if (age >= 40) return ability >= 80 ? 2 : 1;
  if (age >= 38) return ability >= 78 ? 2 : 1;
  if (age >= 36) return ability >= 68 ? 3 : 2;
  if (age === 35) return ability >= 65 ? 3 : 2;
  if (age === 34) return isMega && ability >= 86 ? 6 : ability >= 66 ? 4 : 3;

  if (isMega && age <= 33) {
    return 8;
  }

  if (age >= 32) return ability >= 84 ? 5 : 4;
  if (age >= 30) return ability >= 84 ? 6 : ability >= 80 ? 5 : 4;
  return ability >= 84 ? 6 : ability >= 80 ? 5 : 4;
}

export interface FaContractBreakdown {
  years: number;
  totalBillion: number;
  signingBonusBillion: number;
  annualSalaryBillion: number;
  optionTotalBillion: number;
  guaranteedTotalBillion: number;
  totalManwon: number;
  totalKrwWon: number;
}

/**
 * 억원 · 만원 · 원 단위 변환 오차 0을 보장하는 FA 계약금·연봉·옵션·총액 정밀 계산기
 * - 내부 산술을 1만원 정수 단위로 처리하여 (계약금 + 연봉×기간 + 옵션 === 총액) 항등식 보장
 * - 1억 원 = 10,000만 원 = 100,000,000원
 */
export function calculateExactFaContractBreakdown(
  totalBillionInput: number,
  yearsInput: number,
  options?: { age?: number; injuryHistoryCount?: number; season?: number }
): FaContractBreakdown {
  const years = Math.max(1, Math.min(10, Math.round(yearsInput || 1)));
  const minAnnualManwon = (options?.season ?? 2027) >= 2027 ? 3300 : 3000; // 최저연봉 3,300만 원
  const rawTotalManwon = Math.round((Number.isFinite(totalBillionInput) ? totalBillionInput : 0) * 10000);
  const totalManwon = Math.max(minAnnualManwon * years, rawTotalManwon);

  const age = options?.age ?? 30;
  const injCount = options?.injuryHistoryCount ?? 0;

  // 고령 또는 부상 이력이 많은 선수는 인센티브(옵션) 비중 확대
  const optionRatio = clamp(
    (years === 1 ? 0.08 : 0.10) + (age >= 35 ? 0.05 : 0) + (injCount >= 2 ? 0.04 : 0),
    0.05,
    0.22
  );
  const signingBonusRatio =
    years === 1 ? 0.0 : years === 2 ? 0.28 : 0.34;

  // 만원 단위를 100만 원(0.01억) 단위로 깔끔하게 정렬하되 총합 항등식을 100% 보존
  const roundTo100Man = (v: number) => Math.round(v / 100) * 100;
  let optionTotalManwon = totalManwon >= minAnnualManwon * years + 1000 ? roundTo100Man(totalManwon * optionRatio) : 0;
  let signingBonusManwon =
    years > 1 && totalManwon >= minAnnualManwon * years + 2000
      ? roundTo100Man(totalManwon * signingBonusRatio)
      : 0;

  // 연봉이 최저연봉 미만으로 떨어지지 않도록 상한 보정
  const maxNonSalary = Math.max(0, totalManwon - minAnnualManwon * years);
  if (signingBonusManwon + optionTotalManwon > maxNonSalary) {
    const scale = maxNonSalary / Math.max(1, signingBonusManwon + optionTotalManwon);
    signingBonusManwon = roundTo100Man(signingBonusManwon * scale);
    optionTotalManwon = Math.max(0, maxNonSalary - signingBonusManwon);
  }

  const salaryPoolManwon = totalManwon - signingBonusManwon - optionTotalManwon;
  const annualSalaryManwon = Math.max(minAnnualManwon, Math.floor(salaryPoolManwon / years));
  const salaryTotalManwon = annualSalaryManwon * years;
  const remainderManwon = totalManwon - (signingBonusManwon + salaryTotalManwon + optionTotalManwon);

  // 잔여 1~years 만원은 계약금(다년) 또는 옵션(단년)에 흡수해 합계 100% 일치
  if (remainderManwon !== 0) {
    if (years > 1) {
      signingBonusManwon = Math.max(0, signingBonusManwon + remainderManwon);
    } else {
      optionTotalManwon = Math.max(0, optionTotalManwon + remainderManwon);
    }
  }

  const guaranteedTotalManwon = signingBonusManwon + salaryTotalManwon;
  const finalTotalManwon = guaranteedTotalManwon + optionTotalManwon;

  return {
    years,
    totalBillion: Number((finalTotalManwon / 10000).toFixed(4)),
    signingBonusBillion: Number((signingBonusManwon / 10000).toFixed(4)),
    annualSalaryBillion: Number((annualSalaryManwon / 10000).toFixed(4)),
    optionTotalBillion: Number((optionTotalManwon / 10000).toFixed(4)),
    guaranteedTotalBillion: Number((guaranteedTotalManwon / 10000).toFixed(4)),
    totalManwon: finalTotalManwon,
    totalKrwWon: finalTotalManwon * 10000,
  };
}

function parseHistoricalIp(ipVal: unknown): number {
  if (typeof ipVal === 'number') return Number.isFinite(ipVal) ? ipVal : 0;
  if (typeof ipVal !== 'string') return 0;
  const s = ipVal.trim();
  const frac = s.match(/^(\d+)\s+(\d)\/3$/);
  if (frac) return Number(frac[1]) + Number(frac[2]) / 3;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/**
 * 최근 3년간 실제 성적(historicalSeasons + 당해 p.stats) 기반 WAR 및 퍼포먼스 지수 산출
 */
function estimateRecent3YrPerformanceAndWar(p: Player): {
  estimatedWar: number;
  recent3YrScore: number;
  sampleSeasons: number;
} {
  const posWarAdj: Record<string, number> = {
    C: 0.55,
    SS: 0.45,
    CF: 0.25,
    '2B': 0.15,
    '3B': 0.1,
    RF: -0.1,
    LF: -0.2,
    '1B': -0.35,
    DH: -0.65,
  };

  const weights = [0.5, 0.32, 0.18]; // 최근 시즌 가중치 높게
  const seasonWars: number[] = [];
  const seasonScores: number[] = [];

  // 1) 진행 중/방금 끝난 현재 시즌 live stats 반영 (충분한 표본 시 최우선 가중)
  if (p.role === '타자') {
    const bs = p.stats as BatterStats;
    if ((bs?.PA ?? 0) >= 80) {
      const rawOps = calcOPS(bs);
      const ops = typeof rawOps === 'number' && Number.isFinite(rawOps) ? rawOps : 0.72;
      const paFactor = clamp((bs.PA ?? 0) / 500, 0.25, 1.15);
      const war = clamp(((ops - 0.67) * 14.5 + (posWarAdj[p.position] ?? 0)) * paFactor, -0.8, 8.2);
      const sc = clamp(52 + (ops - 0.62) * 98 + (bs.HR ?? 0) * 0.22, 46, 95);
      if (Number.isFinite(war) && Number.isFinite(sc)) {
        seasonWars.push(war);
        seasonScores.push(sc);
      }
    }
  } else {
    const ps = p.stats as PitcherStats;
    const ip = (ps?.outs ?? 0) / 3;
    if (ip >= 25) {
      const rawEra = calcERA(ps.ER, ps.outs);
      const era = typeof rawEra === 'number' && Number.isFinite(rawEra) ? rawEra : 4.3;
      const isSp = p.position === 'SP' || p.pitchRole === '선발';
      const workload = isSp ? clamp(ip / 155, 0.3, 1.25) : clamp(ip / 60, 0.35, 1.15);
      const war = isSp
        ? clamp((4.75 - era) * 1.95 * workload + 1.2 * workload, -0.6, 7.8)
        : clamp((4.45 - era) * 1.15 * workload + ((ps.SV ?? 0) * 0.045 + (ps.HLD ?? 0) * 0.03), -0.5, 4.6);
      const sc = clamp(76 + (3.8 - era) * 7.8 + (isSp ? (ip - 110) * 0.05 : ((ps.SV ?? 0) + (ps.HLD ?? 0)) * 0.18), 46, 95);
      if (Number.isFinite(war) && Number.isFinite(sc)) {
        seasonWars.push(war);
        seasonScores.push(sc);
      }
    }
  }

  // 2) 최근 3개년 historicalSeasons 성적 반영 (오프시즌 중 당해 시즌 기록이 이미 archived된 경우 중복 합산 방지)
  const hadLiveSample = seasonWars.length > 0;
  const hist = [...(p.historicalSeasons ?? [])].sort((a, b) => (b.season ?? 0) - (a.season ?? 0)).slice(0, 4);
  for (const h of hist) {
    if (seasonWars.length >= 3) break;
    if (hadLiveSample) {
      if (p.role === '타자') {
        const bs = p.stats as BatterStats;
        if (
          (h.G ?? -1) === (bs?.G ?? -2) &&
          (h.PA ?? -1) === (bs?.PA ?? -2) &&
          (h.H ?? -1) === (bs?.H ?? -2) &&
          (h.HR ?? -1) === (bs?.HR ?? -2)
        ) {
          continue;
        }
      } else {
        const ps = p.stats as PitcherStats;
        if (
          (h.G ?? -1) === (ps?.G ?? -2) &&
          (h.W ?? -1) === (ps?.W ?? -2) &&
          (h.SO ?? -1) === (ps?.SO ?? -2) &&
          (h.ER ?? -1) === (ps?.ER ?? -2)
        ) {
          continue;
        }
      }
    }
    if (p.role === '타자') {
      const pa = Number(h.PA ?? h.AB ?? 0);
      if (!Number.isFinite(pa) || pa < 50) continue;
      const rawAvg = Number(h.AVG ?? (Number(h.AB ?? 0) > 0 ? Number(h.H ?? 0) / Number(h.AB) : 0.24));
      const avg = Number.isFinite(rawAvg) ? rawAvg : 0.24;
      const rawOps = resolveRecordOps(h) ?? Number(h.OPS ?? (avg * 2.55 + 0.08));
      const ops = Number.isFinite(rawOps) ? rawOps : 0.72;
      const hr = Number.isFinite(Number(h.HR ?? 0)) ? Number(h.HR ?? 0) : 0;
      const paFactor = clamp(pa / 500, 0.25, 1.15);
      const war = clamp(((ops - 0.67) * 14.2 + (posWarAdj[p.position] ?? 0)) * paFactor, -0.8, 8.2);
      const sc = clamp(52 + (ops - 0.62) * 95 + hr * 0.2, 46, 95);
      if (Number.isFinite(war) && Number.isFinite(sc)) {
        seasonWars.push(war);
        seasonScores.push(sc);
      }
    } else {
      const ip = parseHistoricalIp(h.IP);
      if (!Number.isFinite(ip) || ip < 18) continue;
      const rawEra = Number(h.ERA ?? 4.4);
      const era = Number.isFinite(rawEra) ? rawEra : 4.4;
      const sv = Number.isFinite(Number(h.SV ?? 0)) ? Number(h.SV ?? 0) : 0;
      const hld = Number.isFinite(Number(h.HLD ?? 0)) ? Number(h.HLD ?? 0) : 0;
      const isSp = p.position === 'SP' || p.pitchRole === '선발' || ip >= 85;
      const workload = isSp ? clamp(ip / 155, 0.3, 1.25) : clamp(ip / 60, 0.35, 1.15);
      const war = isSp
        ? clamp((4.75 - era) * 1.9 * workload + 1.15 * workload, -0.6, 7.8)
        : clamp((4.45 - era) * 1.12 * workload + sv * 0.045 + hld * 0.03, -0.5, 4.6);
      const sc = clamp(76 + (3.8 - era) * 7.6 + (isSp ? (ip - 110) * 0.05 : (sv + hld) * 0.16), 46, 95);
      if (Number.isFinite(war) && Number.isFinite(sc)) {
        seasonWars.push(war);
        seasonScores.push(sc);
      }
    }
  }

  if (seasonWars.length === 0) {
    const fallbackScore =
      typeof p.recent3YrScore === 'number' && Number.isFinite(p.recent3YrScore)
        ? p.recent3YrScore
        : p.ability;
    const fallbackWar = clamp((fallbackScore - 64) * 0.22, -0.2, 6.2);
    return {
      estimatedWar: Number(fallbackWar.toFixed(2)),
      recent3YrScore: Number(fallbackScore.toFixed(1)),
      sampleSeasons: 0,
    };
  }

  let wSum = 0;
  let warSum = 0;
  let scSum = 0;
  for (let i = 0; i < seasonWars.length; i++) {
    const w = weights[i] ?? 0.15;
    wSum += w;
    warSum += seasonWars[i] * w;
    scSum += seasonScores[i] * w;
  }

  return {
    estimatedWar: Number((warSum / wSum).toFixed(2)),
    recent3YrScore: Number((scSum / wSum).toFixed(1)),
    sampleSeasons: seasonWars.length,
  };
}

function getPositionScarcityMultiplier(p: Player): number {
  if (p.role === '투수') {
    if (p.position === 'SP' || p.pitchRole === '선발') return 1.10;
    if (p.position === 'CL' || p.pitchRole === '마무리') return 1.04;
    if (p.pitchRole === '필승조') return 0.98;
    return 0.91;
  }
  switch (p.position) {
    case 'C':
      return 1.14;
    case 'SS':
      return 1.11;
    case 'CF':
      return 1.06;
    case '2B':
    case '3B':
      return 1.0;
    case 'RF':
    case 'LF':
      return 0.97;
    case '1B':
      return 0.91;
    case 'DH':
      return 0.85;
    default:
      return 0.96;
  }
}

export interface RealisticFaValuation {
  grade: 'A' | 'B' | 'C';
  protectionLimit: number;
  cashCompBillion: number;
  fairYears: number;
  maxRealisticYears: number;
  fairTotalBillion: number;
  /** 시장 적정 연평균 금액 (AAV, 억원) */
  fairAavBillion: number;
  /** 선수가 수용 가능한 최소 연평균 기준 (AAV, 억원 — 연수 늘리기 꼼수 차단용) */
  minAcceptableAavBillion: number;
  baseTotalBillion: number;
  /** 역할·나이별 기본 총액 상한 (입찰 과열 상한 계산 기준, 억원) */
  baseTotalCeilingBillion: number;
  tierLabel: '초특급 프랜차이즈' | '정상급 특급' | '핵심 주전' | '일반 주전' | '베테랑' | '백업·유틸';
  isMegaFranchise: boolean;
  franchiseScore: number;
  estimatedWar: number;
  recent3YrScore: number;
  positionScarcityMult: number;
  injuryMod: number;
  marketDemandMult: number;
  competingClubCount: number;
  unclaimedRounds: number;
  breakdown: FaContractBreakdown;
  valuationSummary: string;
}

/** KBO 공식 구단당 단일 시즌 외부 FA 영입 상한 (원소속팀 재계약은 미포함) */
export const MAX_EXTERNAL_FA_PER_CLUB = 2;

/** 입찰 총액 절대 상한 (기본 상한 대비: 초특급 355/320 · 불펜 1.08 · 일반 250/220) */
function getFaBidHardCapBillion(
  comp: Pick<RealisticFaValuation, 'baseTotalCeilingBillion' | 'isMegaFranchise'>,
  isReliever: boolean
): number {
  return comp.baseTotalCeilingBillion * (comp.isMegaFranchise ? 355 / 320 : isReliever ? 1.08 : 250 / 220);
}

function cloneCareer(career: CareerSave): CareerSave {
  return cloneCareerState(career);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashStr(str: string): number {
  const h = legacyFnv(str);
  return Math.abs(h);
}

/**
 * FA 등급(보상 규정용) + 현실적 FA 시장가치 정밀 산출
 * - 등급만으로 계약액을 결정하지 않고 최근 3년 성적, WAR, OVR, 나이, 포지션 희소성, 부상 이력, 경쟁 구단 수, 미계약 경과를 종합 반영
 */
export function evaluateFaGradeAndComp(
  career: CareerSave,
  p: Player
): RealisticFaValuation {
  const faCycleSeason = getFaMarketCycleSeason(career);
  const grade = resolveKboFaGradeForPlayer(career, p, faCycleSeason).grade;
  const minSal = faCycleSeason >= 2027 ? 0.33 : 0.3;
  const prevSal = Math.max(
    minSal,
    p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0
      ? p.contract.annualSalary
      : (p.previousAnnualSalary ?? 0) > 0
      ? p.previousAnnualSalary!
      : 1.0
  );
  const protectionLimit = grade === 'A' ? 20 : grade === 'B' ? 25 : 0;
  const cashCompBillion = Number(
    (grade === 'A' ? prevSal * 2.0 : grade === 'B' ? prevSal * 1.0 : prevSal * 1.5).toFixed(2)
  );

  // 1) 최근 3년 성적, WAR, 구단 프랜차이즈 기여도 평가 (특정 선수 하드코딩 없이 범용 공식 적용)
  const perf = estimateRecent3YrPerformanceAndWar(p);
  const franchiseAssessment = evaluateFranchiseStar(career, p);
  const franchiseScore = franchiseAssessment.score;
  const warIndex = clamp(50 + perf.estimatedWar * 8.4, 42, 96);
  const rawCompositeScore = p.ability * 0.48 + perf.recent3YrScore * 0.30 + warIndex * 0.22;
  // 표본이 없는 부상/신규 FA만 기량 하한을 강하게 보호하고, 실제 성적 표본이 있는 선수는 부진 시 시세 하락을 반영
  const maxStatDrop = perf.sampleSeasons === 0 ? (p.ability >= 74 ? 0.5 : 2.0) : 6.5;
  const compositeScore = Math.max(rawCompositeScore, p.ability - maxStatDrop);

  // 2) 포지션 희소성 · 부상 이력 · 연령 곡선
  const positionScarcityMult = getPositionScarcityMultiplier(p);
  const injCount = p.injuryHistoryCount ?? 0;
  const ootpDurability = p.ootpRatings?.personality?.durability;
  const durabilityAdj = typeof ootpDurability === 'number' ? clamp((ootpDurability - 68) * 0.0022, -0.07, 0.06) : 0;
  const injuryMod = clamp(
    1 -
      Math.min(0.18, injCount * 0.04) -
      (p.injury ? 0.08 : 0) -
      (p.hiddenTrait === '유리몸' ? 0.1 : 0) +
      (p.hiddenTrait === '철강왕' ? 0.05 : 0) +
      durabilityAdj,
    0.72,
    1.07
  );
  const ageMult =
    p.age >= 39
      ? 0.78
      : p.age >= 37
      ? 0.85
      : p.age >= 35
      ? 0.91
      : p.age >= 33
      ? 0.96
      : p.age >= 31
      ? 1.0
      : 1.05;

  // 3) 선수 티어 분류 (초특급 프랜차이즈 / 정상급 특급 / 핵심 주전 / 일반 주전 / 베테랑 / 백업·유틸)
  // - 초특급 프랜차이즈: 불펜 제외 · 실제 성적(WAR·3년 성적)과 기량·프랜차이즈 위상을 모두 충족하는 세대급 간판 스타만 인정
  const isOfficialKboFa = !p.releasedAfter2026;
  const isReliever = p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발';
  const isPrimeAceStarter =
    p.role === '투수' &&
    (p.position === 'SP' || p.pitchRole === '선발') &&
    ((p.age <= 29 && p.ability >= 80 && p.potential >= 84) ||
      (p.age <= 31 && p.ability >= 85 && p.potential >= 86));
  const hasMegaBatterProd =
    perf.sampleSeasons >= 1
      ? perf.estimatedWar >= 3.0 && perf.recent3YrScore >= 79
      : p.ability >= 87 && franchiseScore >= 75;
  const hasMegaStarterProd =
    perf.sampleSeasons >= 1
      ? perf.estimatedWar >= 2.8 && perf.recent3YrScore >= 79
      : p.ability >= 86 && franchiseScore >= 72;
  const hasPrimeAceProd =
    perf.sampleSeasons >= 1
      ? perf.estimatedWar >= 2.4 && perf.recent3YrScore >= 75
      : p.ability >= 83 && franchiseScore >= 78;
  const isMegaFranchise =
    !isReliever &&
    p.age <= 33 &&
    ((p.role === '타자' &&
      hasMegaBatterProd &&
      ((p.ability >= 87 && franchiseScore >= 55) ||
        (p.ability >= 85 && franchiseScore >= 78) ||
        (p.ability >= 86 && p.potential >= 92 && perf.estimatedWar >= 3.5 && p.age <= 27))) ||
      (p.role === '투수' &&
        ((isPrimeAceStarter && franchiseScore >= 75 && hasPrimeAceProd) ||
          (hasMegaStarterProd && p.ability >= 86 && franchiseScore >= 60))));

  let tierLabel: RealisticFaValuation['tierLabel'];
  if (isMegaFranchise) {
    tierLabel = '초특급 프랜차이즈';
  } else if (
    !isReliever &&
    ((compositeScore >= 81.5 && perf.estimatedWar >= 2.6 && p.age <= 34) ||
      (p.ability >= 84 && perf.estimatedWar >= 2.0 && p.age <= 34))
  ) {
    tierLabel = '정상급 특급';
  } else if ((compositeScore >= 75.5 || (p.ability >= 76 && (perf.sampleSeasons === 0 || perf.estimatedWar >= 0.8))) && p.age <= 35) {
    tierLabel = '핵심 주전';
  } else if (p.age >= 35 && (compositeScore >= 68.5 || p.ability >= 69)) {
    tierLabel = '베테랑';
  } else if (compositeScore >= 68.0 || p.ability >= 69 || (isOfficialKboFa && p.ability >= 65 && p.age <= 33)) {
    tierLabel = '일반 주전';
  } else {
    tierLabel = '백업·유틸';
  }

  // 실제 성적이 크게 부진한 고OVR 선수(예: OPS .680대·WAR 1.2 미만)에 대한 현실적 시세 감액 보정
  // (수비·포지션 가치가 높은 WAR 2.0+ 주전 유격수·포수는 성적 부진으로 오인 감액하지 않도록 WAR+성적지수 동시 판정)
  const poorPerfFloorMult =
    !isMegaFranchise && p.ability >= 78 && perf.sampleSeasons >= 1
      ? perf.estimatedWar < 0.9 && perf.recent3YrScore < 64
        ? 0.50
        : perf.estimatedWar < 1.35 && perf.recent3YrScore < 68
        ? 0.68
        : perf.estimatedWar < 1.8 && perf.recent3YrScore < 72
        ? 0.85
        : 1.0
      : 1.0;

  // 20대 핵심 FA 가산: 방출 선수는 제외하고, 성적이 부진하면 줄이거나 없앰
  const youngPremium = getYoungFaPremium(p);
  const youngPremiumShare = !isOfficialKboFa || poorPerfFloorMult < 0.85 ? 0 : poorPerfFloorMult < 1 ? 0.5 : 1;
  const youngAnnualMult = 1 + (youngPremium.annualMult - 1) * youngPremiumShare;
  const youngEliteStrength = youngPremium.eliteStrength * youngPremiumShare;

  // 4) 현실적 계약 기간 (2027 KBO FA 시세: 26~28세 에이스 4년 195억 또는 OVR 86+ 초특급 7~8년 280~320억 · 일반 특급 5~6년 · 불펜 최대 4년)
  const maxRealisticYears = getMaxRealisticFaYears(p.age, p.ability, {
    isMegaFranchise,
    franchiseScore,
    potential: p.potential,
    isReliever,
  });
  const rawFairYears = !isOfficialKboFa
    ? p.age >= 35
      ? 1
      : 2
    : isPrimeAceStarter && p.age <= 28 && p.ability < 86 && isMegaFranchise
    ? 4
    : tierLabel === '초특급 프랜차이즈'
    ? p.age <= 33
      ? 8
      : 5
    : p.age >= 38
    ? p.ability >= 78
      ? 2
      : 1
    : p.age >= 35
    ? p.ability >= 66
      ? 3
      : 2
    : p.age === 34
    ? p.ability >= 74
      ? 4
      : p.ability >= 66
      ? 3
      : 2
    : isReliever
    ? p.ability >= 72
      ? 4
      : 3
    : tierLabel === '정상급 특급'
    ? p.age <= 30
      ? p.ability >= 85
        ? 6
        : 5
      : p.age <= 32
      ? 5
      : 4
    : tierLabel === '핵심 주전'
    ? (p.age <= 30 && p.ability >= 81 && perf.estimatedWar >= 2.4) ||
      (p.age <= 29 && p.ability >= 80 && youngPremiumShare >= 1)
      ? 5
      : 4
    : tierLabel === '일반 주전'
    ? 4
    : p.ability >= 65
    ? 3
    : 2;
  const fairYears = clamp(rawFairYears, 1, maxRealisticYears);

  // 5) 연속형 연평균 적정가(AAV, 억원) — 2027 실제 KBO FA 시장 시세 반영
  //    (김훈찬급 4년 ~195억[AAV ~48.8억], 성태훈급 8년 ~270~315억, 일반 특급 4~5년 90~160억, 불펜 최대 4년 ~64억, 주전 4년 40~80억)
  const breakoutFaBoost = Math.min(0.15, getBreakoutSalaryDemandBoostPct(p));
  let adjustedAnnual: number;
  if (isMegaFranchise) {
    const skillSignal = p.ability * 0.52 + p.potential * 0.28 + compositeScore * 0.2;
    const baseMegaAav = 26.2 + Math.max(0, skillSignal - 80) * 1.48;
    const franchiseContributionMult = 1 + clamp((franchiseScore - 60) / 200, 0.0, 0.18);
    const megaAgeMult =
      p.age <= 26
        ? 1.05
        : p.age <= 28
        ? 1.03
        : p.age <= 30
        ? 1.0
        : p.age <= 32
        ? 0.97
        : p.age <= 33
        ? 0.94
        : 0.88;
    // 4년 단·중기 토종 에이스 계약은 초고액 AAV(45~48.8억), 8년 초장기 계약은 총액 300억 안팎으로 완만 분산
    const termAavSmooth =
      fairYears >= 8 ? 0.88 : fairYears === 7 ? 0.94 : 1.0;
    const aceStarterScarcityBonus = isPrimeAceStarter ? 1.2 : 1.0;
    const warMegaAdj = clamp((perf.estimatedWar - 2.2) * 0.85, -1.0, 3.6);
    adjustedAnnual = clamp(
      (baseMegaAav + warMegaAdj) *
        franchiseContributionMult *
        megaAgeMult *
        positionScarcityMult *
        aceStarterScarcityBonus *
        termAavSmooth *
        injuryMod *
        (1 + breakoutFaBoost * 0.5),
      24.0,
      48.8
    );
  } else {
    let baseAnnual: number;
    if (compositeScore >= 84) {
      baseAnnual = 29.0 + (compositeScore - 84) * 1.6;
    } else if (compositeScore >= 80) {
      baseAnnual = 22.0 + (compositeScore - 80) * 1.75;
    } else if (compositeScore >= 76) {
      baseAnnual = 15.6 + (compositeScore - 76) * 1.6;
    } else if (compositeScore >= 72) {
      baseAnnual = 9.4 + (compositeScore - 72) * 1.55;
    } else if (compositeScore >= 68) {
      baseAnnual = 5.6 + (compositeScore - 68) * 0.95;
    } else if (compositeScore >= 64) {
      baseAnnual = 3.5 + (compositeScore - 64) * 0.52;
    } else {
      baseAnnual = Math.max(minSal + 0.85, 2.1 + Math.max(0, compositeScore - 58) * 0.24);
    }
    const warBonusAnnual = clamp((perf.estimatedWar - 1.0) * 1.0, -2.8, 4.5);
    adjustedAnnual = Math.max(
      minSal + 0.55,
      (baseAnnual + warBonusAnnual) * ageMult * positionScarcityMult * injuryMod * (1 + breakoutFaBoost)
    );
  }

  // KBO 공식 FA(8시즌 이상 1군 자격, 방출 자유계약 제외) 현실 최저 연평균 하한선 — 베테랑·중견 FA 과소평가 및 헐값 계약 원천 방지
  const abilityFaAnnualFloorRaw = !isOfficialKboFa
    ? minSal + 0.3
    : p.ability >= 84
    ? 25.0
    : p.ability >= 80
    ? 21.5
    : p.ability >= 77
    ? 17.8
    : p.ability >= 76
    ? 16.0
    : p.ability >= 73
    ? 11.2
    : p.ability >= 70
    ? 7.4
    : p.ability >= 67
    ? 4.6
    : p.ability >= 64
    ? 3.5
    : 2.3;
  const relieverScale = isReliever ? FA_RELIEVER_MARKET_SCALE : 1;
  const abilityFaAnnualFloor = Number((abilityFaAnnualFloorRaw * poorPerfFloorMult * relieverScale).toFixed(2));
  const prevSalGrowthMult =
    poorPerfFloorMult < 0.8
      ? 0.72
      : p.age >= 37
      ? 0.95
      : p.age >= 35
      ? 1.05
      : 1.12;
  const prevSalFaFloor = isOfficialKboFa
    ? Math.min(poorPerfFloorMult < 0.8 ? 14.0 : 24.0, prevSal * prevSalGrowthMult)
    : minSal + 0.3;
  // 불펜은 직전 고액 연봉이 다음 계약의 하한이 되어 시즌마다 몸값이 부푸는 것을 막기 위해 연평균 상한 안에서만 인정
  const faAnnualFloor = Math.max(
    abilityFaAnnualFloor,
    isReliever ? Math.min(FA_RELIEVER_AAV_CEILING, prevSalFaFloor) : prevSalFaFloor
  );
  if (!isMegaFranchise) {
    adjustedAnnual = Math.max(adjustedAnnual * relieverScale * (poorPerfFloorMult < 1 ? 0.5 + poorPerfFloorMult * 0.5 : 1), faAnnualFloor);
  }

  // 일반 FA 시세 보정: 2027 시세 상향 이후 일반 주전·베테랑 FA 금액이 현실 대비 과대 산정되지 않도록 조정
  // (실제 계약 기준으로 맞춘 초특급 프랜차이즈 계약은 제외)
  const marketScale = isMegaFranchise ? 1 : FA_GENERAL_MARKET_SCALE;
  adjustedAnnual = adjustedAnnual * marketScale * (isMegaFranchise ? 1 : youngAnnualMult);

  // 역할·티어별 KBO 현실 AAV 상한선 (불펜 ~16억/년 · 일반 특급 ~38억/년 · 초특급 48.8억/년, 20대 특급은 불펜 25억 · 일반 42억까지)
  const roleAavCeiling = isMegaFranchise
    ? 48.8
    : isReliever
    ? FA_RELIEVER_AAV_CEILING + 9.0 * youngEliteStrength
    : 38.0 + 4.0 * youngEliteStrength;
  adjustedAnnual = Math.min(adjustedAnnual, roleAavCeiling);

  // 고령 일반 선수·백업만 비현실적 폭등 방지 (만 38세 이상 연 20억 안팎 · 만 36~37세 연 23억 안팎 · 박동완 3년 65~75억 · 김태국 3년 25억 · 오태준 3년 11억 현실 시세 허용)
  const elderlyOrBackupCapRaw: number | null =
    !isMegaFranchise && p.age >= 38
      ? p.ability >= 80
        ? 42
        : p.ability >= 74
        ? 38
        : 22
      : !isMegaFranchise && p.age >= 36
      ? p.ability >= 80
        ? 72
        : p.ability >= 75
        ? 78
        : p.ability >= 70
        ? 38
        : 22
      : !isMegaFranchise && p.age >= 34
      ? p.ability >= 80
        ? 135
        : p.ability >= 75
        ? 95
        : p.ability >= 70
        ? 52
        : 26
      : tierLabel === '백업·유틸'
      ? isOfficialKboFa
        ? 26
        : 12
      : null;
  const elderlyOrBackupCap =
    elderlyOrBackupCapRaw !== null ? Number((elderlyOrBackupCapRaw * marketScale).toFixed(1)) : null;

  // 장기 시즌 인플레이션 차단: 초특급 320억 / 일반 특급 220억 / 불펜 64억 기본 총액 상한
  // (20대 특급 불펜은 100억 · 일반 특급은 250억, 20대 리그 최고 선수는 OVR 88 → 95 구간에서 400억까지)
  const tierBaseTotalCeiling = isMegaFranchise
    ? 320.0 + (p.age <= 29 ? 80.0 * clamp((p.ability - 88) / 7, 0, 1) : 0)
    : isReliever
    ? FA_RELIEVER_AAV_CEILING * 4 + 36.0 * youngEliteStrength
    : 220.0 + 30.0 * youngEliteStrength;
  const effectiveBaseCap =
    elderlyOrBackupCap !== null ? Math.min(elderlyOrBackupCap, tierBaseTotalCeiling) : tierBaseTotalCeiling;

  const minTotalFloor = isOfficialKboFa
    ? Number(Math.max(2.2 * fairYears, faAnnualFloor * marketScale * fairYears * 0.92).toFixed(1))
    : Math.max(0.8, minSal * fairYears);
  const rawBaseTotal = Math.max(minTotalFloor, adjustedAnnual * fairYears);
  const baseTotalBillion = Number(Math.min(rawBaseTotal, effectiveBaseCap).toFixed(1));

  // 6) 실시간 시장 수요(경쟁 구단 수 상승) 및 장기 미계약(라운드 경과 시 점진적 하락) 반영
  const faCycleSeasonForNeg = getFaMarketCycleSeason(career);
  const neg =
    career.faCompetition?.season === faCycleSeasonForNeg
      ? career.faCompetition.negotiations[p.id]
      : undefined;
  const competingClubCount = neg
    ? neg.bids.length + (neg.mlbStatus === 'MLB제안접수' && neg.mlbOffer ? 1 : 0)
    : 0;
  const unclaimedRounds = neg && neg.status === '입찰중' ? Math.max(0, neg.roundCount) : 0;

  const competitionBoost =
    competingClubCount >= 6
      ? isMegaFranchise
        ? 0.08
        : 0.12
      : competingClubCount >= 4
      ? isMegaFranchise
        ? 0.06
        : 0.09
      : competingClubCount === 3
      ? isMegaFranchise
        ? 0.04
        : 0.06
      : competingClubCount === 2
      ? isMegaFranchise
        ? 0.02
        : 0.03
      : 0;
  const unclaimedDecay =
    unclaimedRounds >= 5
      ? competingClubCount <= 1
        ? 0.24
        : 0.14
      : unclaimedRounds === 4
      ? competingClubCount <= 1
        ? 0.18
        : 0.10
      : unclaimedRounds === 3
      ? competingClubCount <= 1
        ? 0.12
        : 0.06
      : unclaimedRounds === 2
      ? competingClubCount <= 1
        ? 0.06
        : 0.03
      : 0;
  const marketDemandMult = Number(clamp(1 + competitionBoost - unclaimedDecay, 0.74, 1.18).toFixed(3));

  const tierFairTotalCeiling = tierBaseTotalCeiling * (isMegaFranchise ? 345 / 320 : isReliever ? 1.05 : 240 / 220);
  const rawFairTotal = Math.max(minTotalFloor, baseTotalBillion * marketDemandMult);
  const cappedFairTotal = Math.min(
    rawFairTotal,
    tierFairTotalCeiling,
    elderlyOrBackupCap !== null ? elderlyOrBackupCap * 1.1 : tierFairTotalCeiling
  );
  const fairTotalBillion = Number(cappedFairTotal.toFixed(1));

  const breakdown = calculateExactFaContractBreakdown(fairTotalBillion, fairYears, {
    age: p.age,
    injuryHistoryCount: injCount,
    season: faCycleSeason,
  });

  const marketNote =
    competitionBoost > unclaimedDecay
      ? `경쟁 ${competingClubCount}구단(+${Math.round((marketDemandMult - 1) * 100)}%)`
      : unclaimedDecay > competitionBoost
      ? `미계약 ${unclaimedRounds}R(${Math.round((marketDemandMult - 1) * 100)}%)`
      : '시장 표준가';
  const franTag = isMegaFranchise ? ` · 프랜차이즈지수 ${franchiseScore}` : '';
  const valuationSummary = `${tierLabel}${franTag} · 3년WAR ${perf.estimatedWar.toFixed(1)} · 포지션×${positionScarcityMult.toFixed(2)} · 부상×${injuryMod.toFixed(2)} · ${marketNote}`;

  const resolvedTotalBillion = Number(breakdown.totalBillion.toFixed(1));
  const fairAavBillion = Number((resolvedTotalBillion / Math.max(1, fairYears)).toFixed(2));
  const minAavFloorRatio = isMegaFranchise ? 0.92 : tierLabel === '정상급 특급' ? 0.9 : 0.88;
  const minAcceptableAavBillion = Number(
    Math.max(isOfficialKboFa ? 1.8 : minSal, fairAavBillion * minAavFloorRatio).toFixed(2)
  );

  return {
    grade,
    protectionLimit,
    cashCompBillion,
    fairYears,
    maxRealisticYears,
    fairTotalBillion: resolvedTotalBillion,
    fairAavBillion,
    minAcceptableAavBillion,
    baseTotalBillion,
    baseTotalCeilingBillion: tierBaseTotalCeiling,
    tierLabel,
    isMegaFranchise,
    franchiseScore,
    estimatedWar: perf.estimatedWar,
    recent3YrScore: perf.recent3YrScore,
    positionScarcityMult,
    injuryMod,
    marketDemandMult,
    competingClubCount,
    unclaimedRounds,
    breakdown,
    valuationSummary,
  };
}

interface ClubMarketProfileResult {
  contentionScore: number;
  budgetCapacityBillion: number;
  maxAnnualBillion: number;
  aggressiveness: number;
  payrollBillion: number;
  capHeadroomBillion: number;
  consecutiveExceedYears: number;
}

interface FaMarketPassContext {
  activeRosterByTeam: Map<TeamId, Player[]>;
  clubProfileByTeam: Map<TeamId, ClubMarketProfileResult>;
  compByPlayerId: Map<string, RealisticFaValuation>;
}

function buildFaMarketPassContext(
  career: CareerSave,
  rankByTeam: Map<TeamId, number>
): FaMarketPassContext {
  const activeRosterByTeam = new Map<TeamId, Player[]>();
  for (const tid of getActiveTeamIds(career)) {
    activeRosterByTeam.set(tid, []);
  }

  for (const p of Object.values(career.players)) {
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보' ||
      isMilitaryServing(p.militaryStatus)
    ) {
      continue;
    }
    if (p.rosterTier === '1군' || p.rosterTier === '2군') {
      activeRosterByTeam.get(p.teamId)?.push(p);
    }
  }

  const clubProfileByTeam = new Map<TeamId, ClubMarketProfileResult>();
  for (const tid of getActiveTeamIds(career)) {
    clubProfileByTeam.set(
      tid,
      getClubMarketProfile(career, tid, rankByTeam)
    );
  }

  return {
    activeRosterByTeam,
    clubProfileByTeam,
    compByPlayerId: new Map<string, RealisticFaValuation>(),
  };
}

function getCachedFaValuation(
  career: CareerSave,
  p: Player,
  ctx?: FaMarketPassContext
): RealisticFaValuation {
  if (!ctx) return evaluateFaGradeAndComp(career, p);
  let v = ctx.compByPlayerId.get(p.id);
  if (!v) {
    v = evaluateFaGradeAndComp(career, p);
    ctx.compByPlayerId.set(p.id, v);
  }
  return v;
}

/**
 * 구단별 포지션 전력 보강 필요도 (0..100) 및 예상 출전 기회 점수 산출
 */
function computeClubPositionalNeed(
  career: CareerSave,
  teamId: TeamId,
  target: Player,
  ctx?: FaMarketPassContext
): number {
  const baseRoster = ctx
    ? (ctx.activeRosterByTeam.get(teamId) ?? [])
    : Object.values(career.players).filter(
        (p) =>
          p.teamId === teamId &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus)
      );

  if (target.role === '투수') {
    const sameRole = baseRoster
      .filter(
        (p) =>
          p.id !== target.id &&
          p.role === '투수' &&
          (target.pitchRole === '선발' ? p.pitchRole === '선발' : p.pitchRole !== '선발')
      )
      .sort((a, b) => b.ability - a.ability);
    const benchmark = target.pitchRole === '선발' ? sameRole[3]?.ability ?? 68 : sameRole[4]?.ability ?? 68;
    return clamp(55 + (target.ability - benchmark) * 3.8, 15, 98);
  }

  const samePos = baseRoster
    .filter(
      (p) =>
        p.id !== target.id &&
        p.role === '타자' &&
        (p.position === target.position || (target.position === 'DH' && p.position === '1B'))
    )
    .sort((a, b) => b.ability - a.ability);
  const incumbent = samePos[0]?.ability ?? 66;
  return clamp(56 + (target.ability - incumbent) * 4.2, 15, 98);
}

/**
 * 구단별 우승 경쟁력 점수 (0..100) 및 재정 여력 계수 (0.68..1.25)
 * - 인위적 균등 분배 없이 구단별 실제 성적·예산·성향에 따라 자연스럽게 분산
 */
function getClubMarketProfile(
  career: CareerSave,
  teamId: TeamId,
  rankByTeam: Map<TeamId, number>
): ClubMarketProfileResult {
  const rank = rankByTeam.get(teamId) ?? 5;
  const teamMeta = KBO_TEAMS[teamId];
  // KBO 공식 경쟁균형세 기준 국내 상위 40인 보수 총액(외국인·육성·1년차 신인 제외, 프랜차이즈 예외 50% 반영)
  const capSummary = computeSalaryCapSummary(career, teamId);
  const payrollBillion = capSummary.teamTop40PayrollBillion;

  const faCycleSeason = getFaMarketCycleSeason(career);
  const softCap = getAnnualKboCapBillion(faCycleSeason);
  const floorCap = getAnnualKboFloorBillion(faCycleSeason);
  const underFloorGapBillion =
    floorCap !== null && payrollBillion < floorCap
      ? Number((floorCap - payrollBillion).toFixed(2))
      : 0;
  const capHeadroomBillion = Number((softCap - payrollBillion).toFixed(2));
  const consecutiveExceedYears =
    career.competitiveBalance?.clubs?.[teamId]?.exceedStreak ?? 0;
  const marketMult = teamMeta.ticketDemandMultiplier ?? 1.0;
  const diffCfg = DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움'];
  const isAiTeam = teamId !== career.playerTeamId;

  // 구단별 재정 여력 + 샐러리캡 여유 + 하한 미달 해소 적극성 + 3년 연속 초과(1R -9단계 제재) 회피 보정
  const seedJitter = ((hashStr(`${career.season}-${teamId}`) % 17) - 8) / 100; // -0.08..+0.08
  const contentionScore = clamp(96 - (rank - 1) * 7.5 + (marketMult - 1) * 10, 30, 96);

  // 캡 여유에 비례한 연간 투입 가능액(억) 산정 — 하한 미달 AI 구단은 하한 충족을 위해 적극 투자
  let maxAnnualBillion: number;
  if (consecutiveExceedYears >= 2 && capHeadroomBillion <= 5) {
    // 2년 연속 초과 상태면 3년차 제재(100% + 1R -9단계) 회피 위해 극도로 보수적
    maxAnnualBillion = Math.max(2.0, capHeadroomBillion * 0.85);
  } else if (capHeadroomBillion <= 0) {
    // 이미 캡 초과: 소규모 보강·원소속 잔류 위주 (대형 시장 우승권만 소폭 추가 허용)
    maxAnnualBillion = rank <= 3 && marketMult >= 1.05 ? 11.0 : 6.0;
  } else {
    // 캡 여유가 있는 구단: 남은 캡 여유 + 시장 규모 + 샐러리캡 하한 부족분 반영
    const floorPushBonus = isAiTeam && underFloorGapBillion > 0 ? Math.min(18.0, underFloorGapBillion * 0.65) : 0;
    maxAnnualBillion =
      capHeadroomBillion * 0.94 +
      (marketMult >= 1.08 ? 6.0 : marketMult >= 0.98 ? 3.0 : 1.2) +
      floorPushBonus;
  }
  // 시즌 운영 예산제: AI 구단은 남은 예산(확정 연봉·재계약 예비 예산 제외) 범위 안에서만 FA 연봉을 제시
  if (isAiTeam) {
    const discretionary = getAiDiscretionaryBudgetBillion(career, teamId);
    if (discretionary !== null) {
      maxAnnualBillion = Math.min(maxAnnualBillion, Math.max(2.5, discretionary * 0.55));
    }
  }
  maxAnnualBillion = Number(clamp(maxAnnualBillion, 2.5, 46.0).toFixed(1));

  // 초대형 프랜차이즈 장기계약(최대 8년, 300억 안팎) 및 초고액 4년 에이스 계약(195억)을 현실적 상한 안에서 입찰
  const budgetCapacityBillion = Number(
    clamp(maxAnnualBillion * (rank <= 5 ? 7.2 : 6.0), 8.0, 330.0).toFixed(1)
  );

  // 중상위권(3~6위) 및 샐러리캡 하한 미달 AI 구단이 적극 투자, 캡 초과 구단은 보수적
  const capAggroFactor =
    consecutiveExceedYears >= 2
      ? 0.72
      : capHeadroomBillion <= 0
      ? 0.78
      : underFloorGapBillion > 0 && isAiTeam
      ? 1.24
      : capHeadroomBillion >= 25
      ? 1.08
      : 1.0;
  const rankAggro = rank <= 2 ? 1.03 : rank <= 6 ? 1.08 : underFloorGapBillion > 0 && isAiTeam ? 1.05 : 0.92;
  const diffAggroBoost = isAiTeam ? clamp(0.88 + diffCfg.rivalAggressiveness * 0.14, 0.96, 1.16) : 1.0;
  const aggressiveness = clamp(
    rankAggro * capAggroFactor * diffAggroBoost * (0.95 + (marketMult - 0.95) * 0.3) + seedJitter,
    0.72,
    1.34
  );

  return {
    contentionScore,
    budgetCapacityBillion,
    maxAnnualBillion,
    aggressiveness,
    payrollBillion: Number(payrollBillion.toFixed(1)),
    capHeadroomBillion,
    consecutiveExceedYears,
  };
}

/**
 * 선수의 입찰 구단 선택 평가점수 계산
 * 고려 요소: 계약 총액, 연평균(AAV), 계약 기간, 출전 기회(포지션 필요도), 우승 가능성, 원소속 구단 친숙도
 */
export function scoreBidForPlayer(
  career: CareerSave,
  p: Player,
  bid: Omit<FaClubBid, 'score' | 'note'>,
  rankByTeam: Map<TeamId, number>,
  precomputed?: {
    comp?: RealisticFaValuation;
    need?: number;
    clubProfile?: ClubMarketProfileResult;
  }
): { score: number; note: string } {
  const { fairTotalBillion, fairYears, isMegaFranchise, franchiseScore } =
    precomputed?.comp ?? evaluateFaGradeAndComp(career, p);
  const need = precomputed?.need ?? computeClubPositionalNeed(career, bid.teamId, p);
  const clubProfile =
    precomputed?.clubProfile ?? getClubMarketProfile(career, bid.teamId, rankByTeam);

  const moneyRatio = bid.totalBillion / Math.max(1, fairTotalBillion);
  const aavRatio = bid.annualBillion / Math.max(0.5, fairTotalBillion / Math.max(1, fairYears));
  const ootpPers = p.ootpRatings?.personality;
  const greedScale = ootpPers ? clamp(0.88 + (ootpPers.greed / 100) * 0.28, 0.88, 1.18) : 1.0;
  const loyaltyAdj = ootpPers ? clamp((ootpPers.loyalty - 55) * 0.09, -3.5, 4.5) : 0;
  // 연평균(AAV) 비중을 대폭 상향하고 연수 늘리기 저AAV 오퍼에는 페널티 부여
  const lowAavStretchPenalty = aavRatio < 0.86 ? (0.86 - aavRatio) * 65 : 0;
  const moneyScore = clamp((moneyRatio * 34 + aavRatio * 36) * greedScale - lowAavStretchPenalty, 8, 140);
  const yearsFit = isMegaFranchise
    ? bid.years >= 7
      ? 13
      : bid.years >= 6
      ? 11
      : bid.years >= 5
      ? 8
      : bid.years >= 4
      ? 3
      : -5
    : p.age >= 34
    ? bid.years >= 2
      ? 8
      : 3
    : bid.years >= 4
    ? 10
    : bid.years === 3
    ? 7
    : 4;
  const playTimeScore = (need / 100) * 14;
  const contentionBonus =
    (p.age >= 32 ? 0.14 : 0.09) * clubProfile.contentionScore;
  const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(career, p, p.formerTeamId ?? p.teamId);
  // 핵심 프랜차이즈 스타 + OOTP 충성심(loyalty) 반영 — 타 구단은 더 좋은 조건을 제시해야 영입 가능
  const originalBonus = bid.isOriginalClub
    ? Math.max(
        1.5,
        (isMegaFranchise ? (franchiseScore >= 85 ? 9.0 : 7.5) : 5.5) + loyaltyAdj
      ) + (lifetimeRetention.isLifetimeAnchor ? 10 : 0)
    : lifetimeRetention.isLifetimeAnchor
    ? -10
    : 0;

  const totalScore = Number(
    (moneyScore + yearsFit + playTimeScore + contentionBonus + originalBonus).toFixed(2)
  );

  const reasons: string[] = [];
  if (moneyRatio >= 1.05) reasons.push(isMegaFranchise ? '역대급 최고 대우' : '최고 대우');
  if (isMegaFranchise && bid.years >= 6) reasons.push('초장기 보장');
  if (need >= 75) reasons.push('확실한 주전 기회');
  if (clubProfile.contentionScore >= 75) reasons.push('우승 전력');
  if (bid.isOriginalClub) {
    reasons.push(
      lifetimeRetention.isLifetimeAnchor
        ? '원소속 종신 잔류 의사'
        : isMegaFranchise
        ? '원소속 프랜차이즈 예우'
        : '원소속 친숙도'
    );
  } else if (lifetimeRetention.isLifetimeAnchor) {
    reasons.push('원소속 잔류 의사 높음');
  }

  return {
    score: totalScore,
    note: reasons.length > 0 ? reasons.join(' · ') : '조건 검토',
  };
}

/**
 * 현재 FA 시장이 대상으로 하는 차기(또는 개막) 시즌 연도를 반환합니다.
 * - OFFSEASON(예: 2027시즌 종료 후 스토브리그): 차기 시즌(2028) FA 시장으로 구분하여
 *   2027 개막 전 영입 기록이 2028 스토브리그 외부 FA 한도('단일 시즌 초과')로 잘못 이월되는 오류를 원천 차단합니다.
 * - 개막 준비(INTRO~OPENING_ROSTER) / 정규시즌: 당해 시즌(career.season) FA 시장.
 */
export function getFaMarketCycleSeason(
  career: Pick<CareerSave, 'season' | 'phase' | 'offseasonRolledOverSeason'>
): number {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) {
    return career.season;
  }
  return career.phase === 'OFFSEASON' || career.phase === 'POSTSEASON'
    ? career.season + 1
    : career.season;
}

export function getTeamExternalFaSigningCount(career: CareerSave, teamId: TeamId): number {
  const state = career.faCompetition;
  const faCycleSeason = getFaMarketCycleSeason(career);
  if (!state || state.season !== faCycleSeason) return 0;
  return state.externalSigningsByTeam[teamId] ?? 0;
}

/**
 * 전체 10개 구단 대상 FA 시장 대상 선수 목록 조회
 */
export function getAllMarketFaPlayers(career: CareerSave): Player[] {
  const faCycleSeason = getFaMarketCycleSeason(career);
  const faComp =
    career.faCompetition?.season === faCycleSeason ? career.faCompetition : undefined;
  const postedDoneIds = new Set(
    (career.postingRecords ?? [])
      .filter((r) => isPostedPlayerStillAbroad(career, r))
      .map((r) => r.playerId)
  );
  // 웨이버 미클레임 자유계약(당해 시즌 계약 금지) 선수는 FA 시장 노출 및 중복 계약 차단
  const restrictedUnclaimedWaiverIds = new Set(
    (career.unclaimedFreeAgents ?? [])
      .filter(
        (ufa) =>
          ufa.status !== '은퇴' &&
          ufa.status !== '재계약완료' &&
          (ufa.status === '당해시즌계약금지' || career.season < ufa.eligibleSeason)
      )
      .map((ufa) => ufa.player.id)
  );
  return Object.values(career.players)
    .filter((p) => {
      if (p.category !== '국내') return false;
      if (restrictedUnclaimedWaiverIds.has(p.id)) return false;
      if (
        p.rosterTier === '은퇴' ||
        p.rosterTier === '해외이적' ||
        p.rosterTier === '제외후보'
      ) {
        return false;
      }
      if (postedDoneIds.has(p.id)) return false;
      if (isMilitaryServing(p.militaryStatus)) return false;
      if (p.signedAsFaSeason === faCycleSeason) return false;
      const neg = faComp?.negotiations[p.id];
      if (neg && (neg.status === '계약완료' || neg.mlbStatus === 'MLB진출확정')) {
        return false;
      }
      if (
        p.rosterTier !== 'FA' &&
        ((p.contract.status === '확정' && (p.contract.endSeason ?? 0) >= faCycleSeason) ||
          (p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= faCycleSeason))
      ) {
        return false;
      }
      // 실제 FA 신분(rosterTier === 'FA' 또는 contract.status === 'FA')만 시장 대상 — 계약 유지 중인 현역 1·2군 선수 오인 방지
      if (p.rosterTier === 'FA' || p.contract.status === 'FA') return true;
      return (
        career.phase === 'OFFSEASON' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        p.contract.yearsRemaining <= 0 &&
        Boolean(p.contract.isFAEligible)
      );
    })
    .sort((a, b) => (b.rosterTier === 'FA' ? 1 : 0) - (a.rosterTier === 'FA' ? 1 : 0) || b.ability - a.ability);
}

/**
 * 해외 FA 자격 여부 판정 (구단 승인 없이 MLB 구단과 직접 계약 협상 가능)
 * - 포스팅(7시즌 이상 · 구단 승인 필수)과 구분되는 해외 FA 경로
 */
export function isOverseasFaEligible(p: Player): boolean {
  if (p.category !== '국내') return false;
  if (isMilitaryServing(p.militaryStatus)) return false;
  if (
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === '제외후보'
  ) {
    return false;
  }
  const creditedSeasons = Math.max(
    p.serviceYears ?? 0,
    Math.floor((p.registrationDays ?? 0) / 145)
  );
  const isAlreadyOfficialFa = p.rosterTier === 'FA' && !p.releasedAfter2026;
  return (
    (creditedSeasons >= 8 && (p.rosterTier === 'FA' || Boolean(p.contract.isFAEligible))) ||
    (isAlreadyOfficialFa && creditedSeasons >= 7)
  );
}

/**
 * 해외 FA 선수에 대한 MLB 구단 오퍼 평가 (최근 3시즌 성적이 좋은 선수에게만 발생 · OVR은 보지 않음)
 */
export function evaluateOverseasFaMlbOffer(
  career: CareerSave,
  p: Player,
  dateStr: string,
  rng: SeededRng
): MlbOverseasFaOffer | null {
  if (!isOverseasFaEligible(p)) return null;
  // 나이 상한: 만 33세 이상은 MLB 해외 FA 메이저 보장 계약 불가
  if (p.age >= 33) return null;

  const record = evaluateOverseasRecord(p, getMlbPostingCycleSeason(career));
  const agePenalty = p.age <= 28 ? 2 : p.age <= 30 ? 0 : p.age === 31 ? -4 : -8;
  const effectiveScore = record.score + agePenalty;

  if (!record.isGood || effectiveScore < OVERSEAS_RECORD_MIN_SCORE) return null;

  const interestProbBonus =
    (p.overseasInterest === '적극희망' ? 0.14 : p.overseasInterest === '관심' ? 0.06 : 0) +
    (p.mlbPostingAttempted ? 0.06 : 0);
  const offerProb =
    effectiveScore >= 94
      ? 1.0
      : effectiveScore >= 92
      ? 0.96
      : Math.min(
          0.90,
          (effectiveScore >= 89
            ? 0.78
            : effectiveScore >= 86
            ? 0.56
            : effectiveScore >= 84
            ? 0.36
            : 0.22) + interestProbBonus
        );
  if (rng.next() > offerProb) return null;

  const mlbTeam = MLB_CLUBS[rng.int(0, MLB_CLUBS.length - 1)];
  const isRelieverMlb = p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발';
  const ageMult = p.age <= 28 ? 1.12 : p.age <= 30 ? 0.96 : p.age <= 31 ? 0.8 : 0.62;
  const rawUsd =
    effectiveScore >= 91
      ? 44 + (effectiveScore - 91) * 9 + rng.int(4, 18)
      : effectiveScore >= 88
      ? 24 + (effectiveScore - 88) * 6.5 + rng.int(3, 11)
      : effectiveScore >= 85
      ? 14 + (effectiveScore - 85) * 3.5 + rng.int(2, 6)
      : 8 + (effectiveScore - 83) * 2.5 + rng.int(1, 4);
  const roleUsdMult = isRelieverMlb ? 0.58 : 1.0;
  const maxUsdCap = isRelieverMlb ? 36 : 95;
  const guaranteedUsdMillions = Math.max(
    4,
    Math.min(maxUsdCap, Math.round(rawUsd * ageMult * roleUsdMult))
  );
  const years = isRelieverMlb
    ? p.age >= 31 || guaranteedUsdMillions < 10
      ? rng.int(1, 2)
      : rng.int(2, 3)
    : p.age >= 31 || guaranteedUsdMillions < 12
    ? rng.int(1, 2)
    : guaranteedUsdMillions >= 48
    ? rng.int(4, 5)
    : guaranteedUsdMillions >= 20
    ? rng.int(3, 4)
    : rng.int(2, 3);
  // $1M ≈ 13.5억 원
  const krwEquivalentBillion = Number((guaranteedUsdMillions * 13.5).toFixed(1));

  const { fairTotalBillion, fairYears } = evaluateFaGradeAndComp(career, p);
  const fairAav = Math.max(0.5, fairTotalBillion / Math.max(1, fairYears));
  const mlbAavKrw = krwEquivalentBillion / Math.max(1, years);
  // KBO 장기계약(6~8년)과 MLB 중단기 고연봉(2~5년)을 공정 비교하기 위해 동일 기간 환산 총액과 연평균(AAV) 비중을 균형 반영
  const comparableHorizonYears = Math.min(fairYears, Math.max(years + 1, 4));
  const comparableKboTotal = Math.max(18, Math.min(fairTotalBillion, fairAav * comparableHorizonYears * 1.12));
  const moneyRatio = Math.min(2.3, krwEquivalentBillion / comparableKboTotal);
  const aavRatio = Math.min(2.8, mlbAavKrw / Math.max(1.0, fairAav * 1.1));
  const moneyScore = clamp(moneyRatio * 42 + aavRatio * 30, 26, 138);
  const desireBonus =
    p.overseasInterest === '적극희망' ? 20 : p.overseasInterest === '관심' ? 10 : -10;
  const mlbPrestige = guaranteedUsdMillions >= 40 ? 16 : guaranteedUsdMillions >= 20 ? 12 : 6;
  const yearsFit = years >= 4 ? 10 : years === 3 ? 8 : 5;
  const score = Number(
    clamp(moneyScore + yearsFit + mlbPrestige + desireBonus, 45, 175).toFixed(2)
  );

  return {
    mlbTeam,
    years,
    guaranteedUsdMillions,
    krwEquivalentBillion,
    score,
    evaluationNote: `만 ${p.age}세 · ${record.label}`,
    submittedDate: dateStr,
  };
}

/**
 * 해외 FA 선수의 MLB 직접 계약 최종 확정 (구단 승인 불필요 · 기존 해외 추적 시스템 즉시 반영)
 */
function finalizeOverseasFaMlbSigningInPlace(
  career: CareerSave,
  neg: FaMarketNegotiation,
  p: Player,
  offer: MlbOverseasFaOffer,
  dateStr: string
): void {
  const faCycleSeason = getFaMarketCycleSeason(career);
  if (p.signedAsFaSeason === faCycleSeason || neg.status === '계약완료') return;

  const fromTeamId = neg.formerTeamId ?? p.formerTeamId ?? p.teamId;
  p.formerTeamId = fromTeamId;
  p.rosterTier = '해외이적';
  p.signedAsFaSeason = faCycleSeason;
  detachDepartedPlayerFromClubInPlace(career, p, fromTeamId);
  const guaranteedUsd = Math.round(offer.guaranteedUsdMillions * 1_000_000);
  const annualUsd = Math.round(guaranteedUsd / Math.max(1, offer.years));
  p.contract = {
    ...p.contract,
    status: '확정',
    currency: 'USD',
    years: offer.years,
    yearsRemaining: offer.years,
    annualSalary: annualUsd,
    signingBonus: 0,
    totalValue: guaranteedUsd,
    startSeason: faCycleSeason,
    endSeason: faCycleSeason + offer.years - 1,
    isFAEligible: false,
    pendingExtension: undefined,
    incentiveTarget: undefined,
    incentiveTotalBillion: undefined,
    incentiveBonusBillion: undefined,
    incentivePaid: false,
    optionBonusPaidBillion: 0,
    note: `${faCycleSeason} 해외 FA APB 진출 (${offer.mlbTeam} ${offer.years}년 $${offer.guaranteedUsdMillions}M)`,
  };

  neg.status = '계약완료';
  neg.mlbStatus = 'MLB진출확정';
  neg.signedMlbTeam = offer.mlbTeam;
  neg.signedMlbUsdMillions = offer.guaranteedUsdMillions;
  neg.signedYears = offer.years;
  neg.closedDate = dateStr;
  neg.pendingWinnerTeamId = undefined;

  // 기존 MLB/해외파 추적 시스템(mlbExports + player.teamHistory + amateurAndOverseas.overseasPlayers)에 반영
  recordMlbExportPlayer(
    career,
    p,
    offer.mlbTeam,
    offer.years,
    offer.guaranteedUsdMillions,
    dateStr,
    '해외FA',
    '메이저계약',
    faCycleSeason
  );

  const fromShort = KBO_TEAMS[fromTeamId].shortName;
  if (!career.newsFeed) career.newsFeed = [];
  career.newsFeed.unshift({
    id: `news-mlb-ofa-${career.season}-${p.id}`,
    season: getFaMarketCycleSeason(career),
    date: dateStr,
    category: 'MLB소식',
    headline: `[해외 FA APB 진출 확정] 전 ${fromShort} ${p.name}, ${offer.mlbTeam}과 ${offer.years}년 $${offer.guaranteedUsdMillions}M 계약!`,
    body: `해외 FA 자격을 얻은 ${p.name}(${p.position}, ${p.age}세) 선수가 구단 승인 없이 KBO와 APB 제안을 직접 비교한 끝에 ${offer.mlbTeam} 입단을 확정 지었습니다. (${offer.evaluationNote})`,
    teamId: fromTeamId,
    isHighlight: true,
  });

  if (fromTeamId === career.playerTeamId) {
    career.transactionLogs.unshift({
      id: `tx-mlb-ofa-${career.season}-${p.id}`,
      date: dateStr,
      type: '계약',
      teamId: fromTeamId,
      summary: `[해외 FA APB 이적] ${p.name} → ${offer.mlbTeam} (${offer.years}년 $${offer.guaranteedUsdMillions}M)`,
      detail: '해외 FA 자격으로 구단 승인 없이 APB 구단과 직접 계약 체결 (이적료 없음)',
    });
  }
}

/**
 * FA 경쟁 상태 초기화 및 전체 10개 구단 + 해외 FA MLB 자동 평가·입찰 동기화 (기존 세이브 호환)
 */
export function syncFaCompetitionMarketInPlace(
  career: CareerSave,
  dateStr = getCurrentCareerDate(career).isoDate
): FaCompetitionState {
  const faCycleSeason = getFaMarketCycleSeason(career);
  if (!career.faCompetition || career.faCompetition.season !== faCycleSeason) {
    career.faCompetition = {
      season: faCycleSeason,
      round: 1,
      externalSigningsByTeam: {},
      negotiations: {},
      autoBidForUserClub: career.faCompetition?.autoBidForUserClub ?? true,
    };
  }
  const state = career.faCompetition;
  if (state.autoBidForUserClub === undefined) {
    state.autoBidForUserClub = true;
  }
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const rankByTeam = new Map<TeamId, number>();
  standings.forEach((row, idx) => rankByTeam.set(row.teamId, idx + 1));

  // 기존 세이브·포스팅 직후 정합성 보정: 해외이적·은퇴·제외·기계약 선수가 FA 입찰 명단에 남아 있으면 즉시 마감/정리
  for (const [pid, neg] of Object.entries(state.negotiations)) {
    const p = career.players[pid];
    if (!p || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') {
      delete state.negotiations[pid];
      continue;
    }
    if (p.rosterTier === '해외이적') {
      neg.status = '계약완료';
      neg.mlbStatus = 'MLB진출확정';
      neg.bids = [];
      neg.pendingWinnerTeamId = undefined;
      neg.mlbOffer = undefined;
      if (p.contract.status === 'FA') p.contract.status = '확정';
      p.contract.isFAEligible = false;
      continue;
    }
    if (
      p.signedAsFaSeason === faCycleSeason ||
      (p.rosterTier !== 'FA' && p.contract.status === '확정' && (p.contract.endSeason ?? 0) >= faCycleSeason)
    ) {
      neg.status = '계약완료';
      neg.signedTeamId = neg.signedTeamId ?? p.teamId;
      neg.pendingWinnerTeamId = undefined;
      neg.mlbOffer = undefined;
      neg.bids = neg.signedTeamId ? neg.bids.filter((b) => b.teamId === neg.signedTeamId).slice(0, 1) : [];
      continue;
    }
    if (
      neg.status === '단장승인대기' &&
      neg.pendingWinnerTeamId &&
      neg.pendingWinnerTeamId !== career.playerTeamId
    ) {
      // 단장이 타 구단으로 이적한 뒤 이전 구단의 미승인 대기 건이 영구 교착되지 않도록 입찰 재개 전환
      neg.status = '입찰중';
      neg.pendingWinnerTeamId = undefined;
    }
    if (neg.status === '계약완료' && p.rosterTier === 'FA') {
      if (neg.mlbStatus === 'MLB진출확정') {
        p.rosterTier = '해외이적';
        p.gameDayActive = false;
        p.signedAsFaSeason = faCycleSeason;
        p.contract.status = '확정';
        p.contract.isFAEligible = false;
      } else if (neg.signedTeamId) {
        p.teamId = neg.signedTeamId;
        p.formerTeamId = undefined;
        p.rosterTier = '1군';
        p.gameDayActive = true;
        p.signedAsFaSeason = faCycleSeason;
        p.contract.status = '확정';
        p.contract.isFAEligible = false;
      }
    }
  }

  const faPlayers = getAllMarketFaPlayers(career);
  const rng = new SeededRng((faCycleSeason * 9973 + state.round * 131 + 77) >>> 0);
  const passCtx = buildFaMarketPassContext(career, rankByTeam);

  for (const p of faPlayers) {
    const formerTeamId = p.formerTeamId ?? p.teamId;
    const comp = getCachedFaValuation(career, p, passCtx);
    const overseasEligible = isOverseasFaEligible(p);

    let neg = state.negotiations[p.id];
    if (!neg) {
      neg = {
        playerId: p.id,
        playerName: p.name,
        formerTeamId,
        faGrade: comp.grade,
        status: '입찰중',
        bids: [],
        roundCount: 0,
        mlbOverseasFaEligible: overseasEligible,
        mlbStatus: '미제안',
      };
      state.negotiations[p.id] = neg;
    } else {
      if (neg.mlbOverseasFaEligible === undefined) {
        neg.mlbOverseasFaEligible = overseasEligible;
      }
      if (neg.status !== '계약완료') {
        neg.faGrade = comp.grade;
      }
    }
    if (p.rosterTier === 'FA' && p.signedAsFaSeason !== faCycleSeason && p.contract.faGrade !== comp.grade) {
      p.contract.faGrade = comp.grade;
    }

    if (neg.status === '계약완료' || p.signedAsFaSeason === faCycleSeason) {
      neg.status = '계약완료';
      continue;
    }

    // 전체 10개 구단(AI 9개 구단 상시 + 사용자 구단 자동입찰 ON 시)이 모든 FA 선수를 평가하고 예산·필요도·능력치 기반 자동 입찰
    evaluateAiClubBidsForPlayerInPlace(career, state, neg, p, rankByTeam, dateStr, rng, passCtx);
  }

  // 해외 FA MLB 스카우팅 평가 패스 (최근 3시즌 성적 순으로 FA 사이클당 1회만 판정 · 리그 전체 시즌당 기본 최대 1명, 89+ 초특급 시 최대 2명)
  const recordSeason = getMlbPostingCycleSeason(career);
  const recordScoreOf = new Map<string, number>();
  const mlbCandidates = faPlayers
    .filter((p) => {
      const neg = state.negotiations[p.id];
      return Boolean(
        neg &&
          neg.status !== '계약완료' &&
          p.signedAsFaSeason !== faCycleSeason &&
          isOverseasFaEligible(p) &&
          !neg.mlbEvaluated &&
          neg.mlbStatus !== 'MLB협상결렬' &&
          neg.mlbStatus !== 'MLB진출확정' &&
          !neg.mlbOffer
      );
    })
    .map((p) => {
      recordScoreOf.set(p.id, evaluateOverseasRecord(p, recordSeason).score);
      return p;
    })
    .sort((a, b) => recordScoreOf.get(b.id)! - recordScoreOf.get(a.id)! || a.age - b.age);

  for (const p of mlbCandidates) {
    const neg = state.negotiations[p.id];
    if (!neg) continue;
    neg.mlbEvaluated = true;
    const activeOrSignedMlbFaCount = Object.values(state.negotiations).filter(
      (n) => n.mlbStatus === 'MLB제안접수' || n.mlbStatus === 'MLB진출확정'
    ).length;
    const maxLeagueMlbFaOffers = recordScoreOf.get(p.id)! >= 88 && p.age <= 30 ? 3 : 2;
    if (activeOrSignedMlbFaCount >= maxLeagueMlbFaOffers) continue;
    const mlbRng = new SeededRng((career.season * 44111 + hashStr(p.id)) >>> 0);
    const mlbOffer = evaluateOverseasFaMlbOffer(career, p, dateStr, mlbRng);
    if (mlbOffer) {
      neg.mlbOffer = mlbOffer;
      neg.mlbStatus = 'MLB제안접수';
    }
  }

  // 2차 보정 패스: 입찰 참여가 0건인 구단이나 미입찰 FA가 남지 않도록 전 구단 현실적 수요 기반 자동 입찰 보강
  ensureBroadClubFaParticipationInPlace(career, state, faPlayers, rankByTeam, dateStr, rng, passCtx);

  return state;
}

function buildClubAutoBidOffer(
  career: CareerSave,
  p: Player,
  tid: TeamId,
  isOriginalClub: boolean,
  need: number,
  clubProfile: ReturnType<typeof getClubMarketProfile>,
  comp: ReturnType<typeof evaluateFaGradeAndComp>,
  rankByTeam: Map<TeamId, number>,
  dateStr: string,
  rng: SeededRng,
  valueDiscount = 1.0
): FaClubBid | null {
  const isUserClub = tid === career.playerTeamId;
  const isMega = comp.isMegaFranchise;
  const isReliever = p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발';
  const needMult = isMega
    ? 0.96 + (need / 100) * 0.10 // 초특급 프랜차이즈는 포지션 여유와 무관하게 리그 구단들이 적극 평가
    : 0.88 + (need / 100) * 0.18; // 0.90 ~ 1.06
  // 초특급 프랜차이즈: 원소속 구단은 적극적 잔류 투자(1.02), 타 구단은 이적 유인을 위한 프리미엄(1.06) 제시
  const origMult = isMega
    ? isOriginalClub
      ? 1.02
      : 1.06
    : isOriginalClub
    ? 0.97
    : 1.02;
  const maxYears = getMaxRealisticFaYears(p.age, p.ability, {
    isMegaFranchise: comp.isMegaFranchise,
    franchiseScore: comp.franchiseScore,
    potential: p.potential,
    isReliever,
  });
  // 총액은 적정 기간(fairYears) 기준이므로 기간을 줄이지 않음 (예전에는 만 35세 이상 기간만 1년 줄여 연평균이 1.5~2배로 뛰었음)
  const offerYears = clamp(
    comp.fairYears + (!isMega && valueDiscount >= 0.92 && !isReliever && need >= 85 && p.age <= 30 ? 1 : 0),
    1,
    maxYears
  );

  // 입찰 과열 폭주 차단 상한: 기본 적정가(baseTotalBillion) 대비 과도한 누적 승수(1.5~2배 폭등) 원천 방지
  const absoluteMarketHardCap = getFaBidHardCapBillion(comp, isReliever);
  const bidInflationCap = Number(
    Math.min(absoluteMarketHardCap, comp.baseTotalBillion * (isMega ? 1.15 : 1.20)).toFixed(1)
  );

  // 초특급 프랜차이즈 잔류/영입 시 구단의 프랜차이즈 특별 투자 한도 반영 (일반 FA는 기존 캡·예산 엄격 유지)
  const capCeilingTotal = isMega
    ? Number(
        Math.min(
          bidInflationCap,
          Math.max(
            isOriginalClub ? comp.fairTotalBillion * 1.10 : comp.fairTotalBillion * 1.05,
            Math.min(
              clubProfile.budgetCapacityBillion * (isOriginalClub ? 1.12 : 1.06),
              clubProfile.maxAnnualBillion * offerYears * (isOriginalClub ? 1.15 : 1.08)
            )
          )
        ).toFixed(1)
      )
    : Number(
        Math.min(
          bidInflationCap,
          clubProfile.budgetCapacityBillion,
          clubProfile.maxAnnualBillion * offerYears * (isOriginalClub ? 1.12 : 1.0)
        ).toFixed(1)
      );

  const maxWilling = Number(
    Math.min(
      capCeilingTotal,
      bidInflationCap,
      comp.baseTotalBillion *
        (isMega ? Math.max(0.96, valueDiscount) : valueDiscount) *
        needMult *
        origMult *
        clamp(clubProfile.aggressiveness, 0.85, 1.12) *
        (isMega ? 0.97 + rng.next() * 0.08 : 0.94 + rng.next() * 0.10)
    ).toFixed(1)
  );
  const cycleSeason = getFaMarketCycleSeason(career);
  const minFloor = Number((Math.max(0.33, cycleSeason >= 2027 ? 0.33 : 0.3) * offerYears).toFixed(1));
  const targetStart = isMega
    ? comp.fairTotalBillion * (isOriginalClub ? 0.96 + rng.next() * 0.08 : 0.99 + rng.next() * 0.09)
    : comp.fairTotalBillion * valueDiscount * (0.90 + rng.next() * 0.12);
  let offerTotal = Number(Math.max(minFloor, Math.min(maxWilling, targetStart)).toFixed(1));

  // 정상급·초특급 선수에게 구단이 비현실적 저가 오퍼를 던지지 않도록 최소 입찰선 강제
  if (isMega && offerTotal < comp.fairTotalBillion * (isOriginalClub ? 0.9 : 0.95)) {
    return null;
  }

  // 사용자 구단 자동 입찰은 실제 보유 현금(계약금+C등급 보상금) 한도를 엄격히 준수
  if (isUserClub && career.finances.cashBalanceBillion !== null) {
    const preview = calculateExactFaContractBreakdown(offerTotal, offerYears, {
      age: p.age,
      injuryHistoryCount: p.injuryHistoryCount,
      season: cycleSeason,
    });
    const cComp = !isOriginalClub && comp.grade === 'C' ? comp.cashCompBillion : 0;
    const reqCash = preview.signingBonusBillion + cComp;
    if (reqCash > career.finances.cashBalanceBillion * 0.85) {
      const scaled = Number(
        Math.max(minFloor, (career.finances.cashBalanceBillion * 0.8 - cComp) * 2.1).toFixed(1)
      );
      if (scaled < comp.fairTotalBillion * (isMega ? 0.9 : 0.72)) return null;
      offerTotal = Math.min(offerTotal, scaled);
    }
  }

  const annualBillion = Number((offerTotal / offerYears).toFixed(2));
  const scored = scoreBidForPlayer(
    career,
    p,
    { teamId: tid, years: offerYears, totalBillion: offerTotal, annualBillion, isOriginalClub, submittedDate: dateStr },
    rankByTeam,
    { comp, need, clubProfile }
  );
  return {
    teamId: tid,
    years: offerYears,
    totalBillion: offerTotal,
    annualBillion,
    isOriginalClub,
    submittedDate: dateStr,
    score: scored.score,
    note: scored.note,
    isAutoBid: true,
  };
}

function buildGuaranteedOriginalClubRetentionBid(
  career: CareerSave,
  p: Player,
  tid: TeamId,
  comp: ReturnType<typeof evaluateFaGradeAndComp>,
  rankByTeam: Map<TeamId, number>,
  dateStr: string,
  ctx?: FaMarketPassContext
): FaClubBid {
  const maxYears = getMaxRealisticFaYears(p.age, p.ability, {
    isMegaFranchise: comp.isMegaFranchise,
    franchiseScore: comp.franchiseScore,
    potential: p.potential,
    isReliever: p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발',
  });
  const offerYears = clamp(comp.fairYears, 1, maxYears);
  const retCycleSeason = getFaMarketCycleSeason(career);
  const minFloor = Number((Math.max(0.33, retCycleSeason >= 2027 ? 0.33 : 0.3) * offerYears).toFixed(1));
  const offerTotal = Number(Math.max(minFloor, comp.fairTotalBillion * 1.02).toFixed(1));
  const annualBillion = Number((offerTotal / offerYears).toFixed(2));
  const need = computeClubPositionalNeed(career, tid, p, ctx);
  const clubProfile =
    ctx?.clubProfileByTeam.get(tid) ?? getClubMarketProfile(career, tid, rankByTeam);
  const scored = scoreBidForPlayer(
    career,
    p,
    {
      teamId: tid,
      years: offerYears,
      totalBillion: offerTotal,
      annualBillion,
      isOriginalClub: true,
      submittedDate: dateStr,
    },
    rankByTeam,
    { comp, need, clubProfile }
  );
  return {
    teamId: tid,
    years: offerYears,
    totalBillion: offerTotal,
    annualBillion,
    isOriginalClub: true,
    submittedDate: dateStr,
    score: Math.max(scored.score, 98),
    note: '원소속 종신 프랜차이즈 예우 재계약',
    isAutoBid: true,
  };
}

/** AI 구단이 비전력 방출 선수 입찰을 멈추는 선수단 규모 (정식 68명 + 육성 24명) */
const AI_RELEASED_SIGNING_CLUB_SIZE_LIMIT = 92;

function evaluateAiClubBidsForPlayerInPlace(
  career: CareerSave,
  state: FaCompetitionState,
  neg: FaMarketNegotiation,
  p: Player,
  rankByTeam: Map<TeamId, number>,
  dateStr: string,
  rng: SeededRng,
  ctx?: FaMarketPassContext
): void {
  const comp = getCachedFaValuation(career, p, ctx);
  const isMega = comp.isMegaFranchise;
  const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(career, p, neg.formerTeamId);
  if (lifetimeRetention.isLifetimeAnchor) {
    // 원클럽맨 종신 프랜차이즈 레전드는 AI 타 구단 자동 입찰은 배제하되,
    // 사용자 단장이 직접 제출한 수동 입찰(!isAutoBid)은 유지해 경쟁 평가
    neg.bids = neg.bids.filter(
      (b) => b.teamId === neg.formerTeamId || (b.teamId === career.playerTeamId && !b.isAutoBid)
    );
  }
  // 예전 계산으로 연평균이 부풀려진 채 진행 중 시장에 남아 있는 자동 입찰은 새 시세로 다시 제안
  const maxAutoBidAav = (comp.baseTotalBillion / Math.max(1, comp.fairYears)) * 1.25;
  neg.bids = neg.bids.filter((b) => !b.isAutoBid || b.annualBillion <= maxAutoBidAav);
  const existingTopTotal = neg.bids.reduce((m, b) => Math.max(m, b.totalBillion), 0);
  const userAutoEnabled = state.autoBidForUserClub !== false;
  // 방출 선수 입찰 시에만 구단별 전체 선수단(1군·2군·육성) 규모 집계
  const clubSizeForReleased = new Map<TeamId, number>();
  if (p.releasedAfter2026) {
    for (const pl of Object.values(career.players)) {
      if (pl.rosterTier !== '1군' && pl.rosterTier !== '2군' && pl.rosterTier !== '육성') continue;
      clubSizeForReleased.set(pl.teamId, (clubSizeForReleased.get(pl.teamId) ?? 0) + 1);
    }
  }

  for (const tid of getActiveTeamIds(career)) {
    const isUserClub = tid === career.playerTeamId;
    const isOriginalClub = tid === neg.formerTeamId;
    if (lifetimeRetention.isLifetimeAnchor && !isOriginalClub) continue;
    // 선수단이 이미 포화인 AI 구단이 1군 전력이 아닌 방출 선수를 수십 명씩 떠안는 현상 방지
    if (
      !isUserClub &&
      p.releasedAfter2026 &&
      p.ability < 65 &&
      (clubSizeForReleased.get(tid) ?? 0) >= AI_RELEASED_SIGNING_CLUB_SIZE_LIMIT
    ) {
      neg.bids = neg.bids.filter((b) => b.teamId !== tid);
      continue;
    }
    // 스스로 방출한 선수를 '원소속 잔류'로 다시 데려와 방출·재계약이 반복되지 않도록 방출 구단은 자동 입찰에서 제외
    if (p.releasedAfter2026 && isOriginalClub && !lifetimeRetention.isLifetimeAnchor) {
      neg.bids = neg.bids.filter((b) => b.teamId !== tid || !b.isAutoBid);
      continue;
    }
    if (isUserClub && !userAutoEnabled) continue;
    // 사용자 구단에 미제출 보호명단이 남아있으면 외부 FA 추가 자동 입찰 보류 (원소속 재계약은 허용)
    if (isUserClub && !isOriginalClub && career.pendingFaProtection) continue;

    const extCount = state.externalSigningsByTeam[tid] ?? 0;
    // KBO 외부 FA 영입 상한 준수 (원소속 재계약 및 방출 자유계약 선수는 예외)
    if (!isOriginalClub && !p.releasedAfter2026 && extCount >= MAX_EXTERNAL_FA_PER_CLUB) continue;

    const need = computeClubPositionalNeed(career, tid, p, ctx);
    const clubProfile =
      ctx?.clubProfileByTeam.get(tid) ?? getClubMarketProfile(career, tid, rankByTeam);

    // 구단별 관심도 계산: 능력치 + 포지션 필요도 + 원소속 우선권 + 재정·샐러리캡 여력
    const fairAav = comp.fairTotalBillion / Math.max(1, comp.fairYears);
    const budgetOk = isMega
      ? isOriginalClub ||
        (clubProfile.consecutiveExceedYears < 2 &&
          (clubProfile.capHeadroomBillion >= 8 || clubProfile.maxAnnualBillion >= fairAav * 0.7))
      : clubProfile.budgetCapacityBillion >= comp.fairTotalBillion * 0.72 &&
        clubProfile.maxAnnualBillion >= fairAav * (isOriginalClub ? 0.68 : 0.8);
    if (!budgetOk && !isOriginalClub) continue;
    // 2년 연속 샐러리캡 초과 구단은 외부 초대형 FA(연평균 8억+) 입찰 자제
    if (!isOriginalClub && clubProfile.consecutiveExceedYears >= 2 && fairAav >= 8.0) continue;

    // 동시 다중 입찰 상한 완화: AI 구단은 최대 12건(과열 시 점진적 감점), 사용자 자동입찰은 최대 5건(핵심 보강 중심)
    const activeBidsByClub = Object.values(state.negotiations).filter(
      (n) => (n.status === '입찰중' || n.status === '단장승인대기') && n.bids.some((b) => b.teamId === tid)
    ).length;
    const maxActiveBids = isUserClub ? 5 : 12;
    const prevBidIdx = neg.bids.findIndex((b) => b.teamId === tid);
    if (prevBidIdx < 0 && !isOriginalClub && !isMega && activeBidsByClub >= maxActiveBids) continue;

    // 외부 A/B등급 FA는 보상선수 + 보상금 부담 반영
    const compBurdenPenalty =
      !isOriginalClub && comp.grade === 'A'
        ? isMega
          ? 4.0
          : 7.0
        : !isOriginalClub && comp.grade === 'B'
        ? 3.2
        : 0;
    const crowdPenalty = Math.max(0, activeBidsByClub - 4) * (isMega ? 0.9 : 1.8);
    const interestScore =
      p.ability * 0.46 +
      need * 0.42 +
      (isOriginalClub ? (isMega ? 34 : 18) : isMega ? 10 : 0) +
      (clubProfile.aggressiveness - 1) * 28 -
      compBurdenPenalty -
      crowdPenalty +
      (rng.next() * 14 - 7);

    // 전 등급 FA가 현실적으로 다수 구단의 입찰을 받도록 티어별 기준선 정교화
    const baseThreshold = isMega
      ? 56
      : p.ability >= 80
      ? 60
      : p.ability >= 74
      ? 63
      : p.ability >= 66
      ? 66
      : 68;
    const threshold = isUserClub ? baseThreshold + 3 : baseThreshold;

    if (prevBidIdx < 0 && interestScore < threshold) continue;

    // 이미 입찰 중인 구단의 경쟁 상향 재입찰 처리 (사용자 단장이 직접 입력한 수동 입찰은 자동 덮어쓰기 금지)
    if (prevBidIdx >= 0) {
      const prevBid = neg.bids[prevBidIdx];
      if (isUserClub && !prevBid.isAutoBid) continue;

      const isRelieverBid = p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발';
      const absoluteMarketHardCap = getFaBidHardCapBillion(comp, isRelieverBid);
      const rebidInflationCap = Number(
        Math.min(absoluteMarketHardCap, comp.baseTotalBillion * (isMega ? 1.16 : 1.22)).toFixed(1)
      );
      const needMult = isMega ? 0.98 + (need / 100) * 0.08 : 0.88 + (need / 100) * 0.18;
      const origMult = isMega
        ? isOriginalClub
          ? 1.03
          : 1.07
        : isOriginalClub
        ? 0.97
        : 1.02;
      const capCeilingTotal = isMega
        ? Number(
            Math.min(
              rebidInflationCap,
              Math.max(
                isOriginalClub ? comp.fairTotalBillion * 1.10 : comp.fairTotalBillion * 1.12,
                Math.min(
                  clubProfile.budgetCapacityBillion * (isOriginalClub ? 1.15 : 1.08),
                  clubProfile.maxAnnualBillion * prevBid.years * (isOriginalClub ? 1.18 : 1.10)
                )
              )
            ).toFixed(1)
          )
        : Number(
            Math.min(
              rebidInflationCap,
              clubProfile.budgetCapacityBillion,
              clubProfile.maxAnnualBillion * prevBid.years * (isOriginalClub ? 1.12 : 1.0)
            ).toFixed(1)
          );
      const maxWilling = Number(
        Math.min(
          capCeilingTotal,
          rebidInflationCap,
          comp.baseTotalBillion *
            needMult *
            origMult *
            clamp(clubProfile.aggressiveness, 0.86, 1.14) *
            (isMega ? 0.99 + rng.next() * 0.08 : 0.96 + rng.next() * 0.10)
        ).toFixed(1)
      );

      // 경쟁 입찰이 더 높고 구단 캡·재정 상한 여유가 있으면 상향 재입찰 (초특급 프랜차이즈는 원소속·경쟁 구단 모두 적극 대응)
      if (existingTopTotal > prevBid.totalBillion && maxWilling > prevBid.totalBillion * 1.02) {
        let raisedTotal = Number(
          Math.min(maxWilling, existingTopTotal * (isMega ? 1.02 + rng.next() * 0.04 : 1.02 + rng.next() * 0.04)).toFixed(1)
        );
        if (isUserClub && career.finances.cashBalanceBillion !== null) {
          const preview = calculateExactFaContractBreakdown(raisedTotal, prevBid.years, {
            age: p.age,
            injuryHistoryCount: p.injuryHistoryCount,
            season: career.season,
          });
          const cComp = !isOriginalClub && comp.grade === 'C' ? comp.cashCompBillion : 0;
          if (preview.signingBonusBillion + cComp > career.finances.cashBalanceBillion * 0.85) {
            continue;
          }
        }
        const years = prevBid.years;
        const annualBillion = Number((raisedTotal / years).toFixed(2));
        const scored = scoreBidForPlayer(
          career,
          p,
          { teamId: tid, years, totalBillion: raisedTotal, annualBillion, isOriginalClub, submittedDate: dateStr },
          rankByTeam,
          { comp, need, clubProfile }
        );
        neg.bids[prevBidIdx] = {
          teamId: tid,
          years,
          totalBillion: raisedTotal,
          annualBillion,
          isOriginalClub,
          submittedDate: dateStr,
          score: scored.score,
          note: scored.note,
          isAutoBid: true,
        };
      }
      continue;
    }

    const builtBid = buildClubAutoBidOffer(
      career,
      p,
      tid,
      isOriginalClub,
      need,
      clubProfile,
      comp,
      rankByTeam,
      dateStr,
      rng
    );
    if (builtBid) {
      neg.bids.push(builtBid);
    } else if (lifetimeRetention.isLifetimeAnchor && isOriginalClub && !isUserClub) {
      neg.bids.push(
        buildGuaranteedOriginalClubRetentionBid(career, p, tid, comp, rankByTeam, dateStr, ctx)
      );
    }
  }

  // 원클럽맨 상징 레전드(AI 원소속팀): 어떤 예산·관심도 필터에도 걸리지 않고 원소속팀 잔류 오퍼 보장
  if (
    lifetimeRetention.isLifetimeAnchor &&
    neg.formerTeamId !== career.playerTeamId &&
    !neg.bids.some((b) => b.teamId === neg.formerTeamId)
  ) {
    neg.bids.push(
      buildGuaranteedOriginalClubRetentionBid(
        career,
        p,
        neg.formerTeamId,
        comp,
        rankByTeam,
        dateStr,
        ctx
      )
    );
  }

  neg.bids.sort((a, b) => b.score - a.score || b.totalBillion - a.totalBillion);
}

/**
 * 2차 자동 입찰 보강 패스:
 * 1) 모든 참가 가능 구단(AI 9구단 + 자동입찰 ON 시 사용자 구단)이 최소 2건 이상의 현실적 수요 FA에 입찰하도록 보장
 * 2) 1차 패스에서 아직 입찰이 0건인 FA 선수도 원소속팀 및 포지션 적합도가 가장 높은 구단이 실속형(단기/적정가) 자동 입찰 검토
 */
function ensureBroadClubFaParticipationInPlace(
  career: CareerSave,
  state: FaCompetitionState,
  faPlayers: Player[],
  rankByTeam: Map<TeamId, number>,
  dateStr: string,
  rng: SeededRng,
  ctx?: FaMarketPassContext
): void {
  const faCycleSeason = getFaMarketCycleSeason(career);
  const openPlayers = faPlayers.filter((p) => {
    const neg = state.negotiations[p.id];
    return neg && neg.status === '입찰중' && p.signedAsFaSeason !== faCycleSeason;
  });
  if (openPlayers.length === 0) return;

  const userAutoEnabled = state.autoBidForUserClub !== false;

  // (A) 구단별 최소 입찰 참여 보장 (예산·외부FA 한도 허용 범위 내 가장 필요한 FA 타깃에 자동 입찰)
  for (const tid of getActiveTeamIds(career)) {
    const isUserClub = tid === career.playerTeamId;
    if (isUserClub && !userAutoEnabled) continue;

    const extCount = state.externalSigningsByTeam[tid] ?? 0;
    const currentBids = Object.values(state.negotiations).filter(
      (n) => (n.status === '입찰중' || n.status === '단장승인대기') && n.bids.some((b) => b.teamId === tid)
    ).length;
    const targetMinBids = isUserClub ? 2 : 3;
    if (currentBids >= targetMinBids) continue;

    const clubProfile =
      ctx?.clubProfileByTeam.get(tid) ?? getClubMarketProfile(career, tid, rankByTeam);
    const rankedCandidates = openPlayers
      .filter((p) => {
        const neg = state.negotiations[p.id];
        if (!neg || neg.bids.some((b) => b.teamId === tid)) return false;
        const isOrig = neg.formerTeamId === tid;
        if (!isOrig && isLifetimeOneClubFaRetentionPlayer(career, p, neg.formerTeamId).isLifetimeAnchor) {
          return false;
        }
        if (!isOrig && !p.releasedAfter2026 && extCount >= MAX_EXTERNAL_FA_PER_CLUB) return false;
        if (isUserClub && !isOrig && career.pendingFaProtection) return false;
        return true;
      })
      .map((p) => {
        const neg = state.negotiations[p.id];
        const isOrig = neg.formerTeamId === tid;
        const need = computeClubPositionalNeed(career, tid, p, ctx);
        const comp = getCachedFaValuation(career, p, ctx);
        const fitScore =
          need * 0.55 +
          p.ability * 0.45 +
          (isOrig ? 22 : 0) -
          (!isOrig && comp.grade === 'A' ? 8 : !isOrig && comp.grade === 'B' ? 3 : 0);
        return { p, neg, isOrig, need, comp, fitScore };
      })
      .sort((a, b) => b.fitScore - a.fitScore);

    let added = 0;
    for (const c of rankedCandidates) {
      if (currentBids + added >= targetMinBids) break;
      const fairAav = c.comp.fairTotalBillion / Math.max(1, c.comp.fairYears);
      if (!c.isOrig && clubProfile.maxAnnualBillion < fairAav * 0.72) continue;
      const bid = buildClubAutoBidOffer(
        career,
        c.p,
        tid,
        c.isOrig,
        c.need,
        clubProfile,
        c.comp,
        rankByTeam,
        dateStr,
        rng,
        0.95
      );
      if (bid) {
        c.neg.bids.push(bid);
        c.neg.bids.sort((a, b) => b.score - a.score || b.totalBillion - a.totalBillion);
        added += 1;
      }
    }
  }

  // (B) 입찰이 0건인 미관심/중견·베테랑 FA에게 원소속팀 및 포지션 적합 구단의 실속형 오퍼 자동 생성
  for (const p of openPlayers) {
    const neg = state.negotiations[p.id];
    if (!neg || neg.bids.length > 0) continue;

    const comp = getCachedFaValuation(career, p, ctx);
    const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(career, p, neg.formerTeamId);
    if (lifetimeRetention.isLifetimeAnchor) {
      if (neg.formerTeamId !== career.playerTeamId) {
        neg.bids.push(
          buildGuaranteedOriginalClubRetentionBid(
            career,
            p,
            neg.formerTeamId,
            comp,
            rankByTeam,
            dateStr,
            ctx
          )
        );
      }
      continue;
    }
    const suitors = getActiveTeamIds(career).filter((tid) => {
      const isUserClub = tid === career.playerTeamId;
      if (isUserClub && !userAutoEnabled) return false;
      const isOrig = tid === neg.formerTeamId;
      if (isUserClub && !isOrig && career.pendingFaProtection) return false;
      const extCount = state.externalSigningsByTeam[tid] ?? 0;
      if (!isOrig && !p.releasedAfter2026 && extCount >= MAX_EXTERNAL_FA_PER_CLUB) return false;
      return true;
    })
      .map((tid) => {
        const isOrig = tid === neg.formerTeamId;
        const need = computeClubPositionalNeed(career, tid, p, ctx);
        const clubProfile =
          ctx?.clubProfileByTeam.get(tid) ?? getClubMarketProfile(career, tid, rankByTeam);
        const score = need + (isOrig ? 24 : 0) + (clubProfile.capHeadroomBillion > 0 ? 8 : -4);
        return { tid, isOrig, need, clubProfile, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, p.ability >= 72 ? 3 : 2);

    for (const s of suitors) {
      const bid = buildClubAutoBidOffer(
        career,
        p,
        s.tid,
        s.isOrig,
        s.need,
        s.clubProfile,
        comp,
        rankByTeam,
        dateStr,
        rng,
        p.ability >= 72 ? 0.94 : 0.88
      );
      if (bid) {
        neg.bids.push(bid);
      }
    }
    neg.bids.sort((a, b) => b.score - a.score || b.totalBillion - a.totalBillion);
  }
}

/**
 * AI 구단 FA 계약 최종 확정 (KBO A/B/C 보상 규정 + 모든 경쟁 입찰 즉시 마감 + 중복 방지 + 영입 현황 기록 + 뉴스)
 */
function finalizeAiClubFaSigningInPlace(
  career: CareerSave,
  state: FaCompetitionState,
  neg: FaMarketNegotiation,
  p: Player,
  winningBid: FaClubBid,
  dateStr: string
): void {
  const faCycleSeason = getFaMarketCycleSeason(career);
  if (p.signedAsFaSeason === faCycleSeason || neg.status === '계약완료') return;

  const newTeamId = winningBid.teamId;
  const fromTeamId = neg.formerTeamId;
  const isOriginalClub = newTeamId === fromTeamId;
  const comp = evaluateFaGradeAndComp(career, p);

  const isReleasedFreeAgent = Boolean(p.releasedAfter2026);
  const signDateIso = getCurrentCareerDate(career).isoDate;
  if (!isOriginalClub && !isReleasedFreeAgent) {
    applyFranchiseStarTransferConsequencesInPlace(career, p, fromTeamId, newTeamId, 'FA');
  }
  // 이전 소속팀 잔류 참조(라인업·포지션·주장·예외선수·보호명단·트레이드블록 등) 일괄 정리
  detachDepartedPlayerFromClubInPlace(career, p, fromTeamId);
  if (career.teams[fromTeamId]) {
    reconcileTeamLineupPositionsInPlace(career, fromTeamId);
    syncActingCaptainInPlace(career, fromTeamId, false);
  }
  p.userTradeBlocked = undefined;

  const exactBreakdown = calculateExactFaContractBreakdown(winningBid.totalBillion, winningBid.years, {
    age: p.age,
    injuryHistoryCount: p.injuryHistoryCount,
    season: faCycleSeason,
  });
  const signingBonus = exactBreakdown.signingBonusBillion;
  const annualSalary = exactBreakdown.annualSalaryBillion;
  const optionTotal = exactBreakdown.optionTotalBillion;
  if (signingBonus > 0) {
    adjustAiClubFinancesInPlace(career, newTeamId, -signingBonus);
  }

  const minAiFaSal = faCycleSeason >= 2027 ? 0.33 : 0.3;
  const prevAnnualSalBeforeAiSign = Math.max(
    minAiFaSal,
    p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0
      ? p.contract.annualSalary
      : (p.previousAnnualSalary ?? 0) > 0
      ? p.previousAnnualSalary!
      : 1.0
  );
  p.previousAnnualSalary = prevAnnualSalBeforeAiSign;
  p.teamId = newTeamId;
  p.formerTeamId = undefined;
  const { maxRegistered: aiFaMaxReg, maxGameDayActive: aiFaMaxAct } = getKboFirstTeamLimits(career, signDateIso);
  const newClub1st = Object.values(career.players).filter(
    (pl) => pl.teamId === newTeamId && pl.rosterTier === '1군' && pl.id !== p.id
  );
  if (newClub1st.length < aiFaMaxReg) {
    p.rosterTier = '1군';
    p.gameDayActive = !p.injury && newClub1st.filter((pl) => pl.gameDayActive).length < aiFaMaxAct;
  } else {
    p.rosterTier = '2군';
    p.gameDayActive = false;
  }
  const extraRetiredNewClub = [
    ...(career.leagueHistory?.retiredNumbers ?? [])
      .filter((r) => r.teamId === newTeamId)
      .map((r) => r.number),
    ...(career.retirementCeremonies ?? [])
      .filter((c) => c.teamId === newTeamId && c.numberRetired && typeof c.uniformNumber === 'number')
      .map((c) => c.uniformNumber!),
  ];
  ensurePlayerUniformNumberUniqueInPlace(career.players, p, extraRetiredNewClub);
  if (isReleasedFreeAgent) {
    markReleasedPlayerSignedInPlace(career, p.id, newTeamId, signDateIso);
    for (const u of career.unclaimedFreeAgents ?? []) {
      if (u.player.id === p.id && u.status !== '재계약완료') {
        u.status = '재계약완료';
        u.signedTeamId = newTeamId;
        u.statusUpdatedDate = signDateIso;
        u.statusNote = `${KBO_TEAMS[newTeamId].shortName} 자유계약 영입 완료`;
      }
    }
  }
  p.signedAsFaSeason = faCycleSeason;
  p.morale = '만족';
  p.dissatisfaction = Math.min(p.dissatisfaction ?? 15, 18);
  if (!isOriginalClub) {
    p.clubTenureSeasons = 1;
    appendPlayerTeamHistoryInPlace(
      p,
      newTeamId,
      faCycleSeason,
      isReleasedFreeAgent ? `${faCycleSeason} 방출 자유계약 영입` : `${faCycleSeason} FA 이적`,
      {
        transferDate: signDateIso,
        moveType: isReleasedFreeAgent ? '자유계약 영입' : 'FA 이적',
        fromTeamId,
      }
    );
    if (!isReleasedFreeAgent) {
      state.externalSigningsByTeam[newTeamId] = (state.externalSigningsByTeam[newTeamId] ?? 0) + 1;
    }
  }
  p.releasedAfter2026 = undefined;
  p.releaseDate = undefined;
  p.releaseNote = undefined;

  const aiFaAnnualOption =
    optionTotal > 0 ? Number((optionTotal / Math.max(1, winningBid.years)).toFixed(2)) : undefined;
  const aiFaOptionTarget =
    optionTotal > 0
      ? p.role === '투수'
        ? p.position === 'SP' || p.pitchRole === '선발'
          ? '시즌 130이닝 이상 또는 10승 달성'
          : '시즌 50경기 이상 또는 15홀드/세이브 달성'
        : '시즌 400타석 이상 또는 OPS 0.800 달성'
      : undefined;
  p.contract = {
    status: '확정',
    currency: 'KRW',
    years: winningBid.years,
    yearsRemaining: winningBid.years,
    annualSalary,
    signingBonus,
    totalValue: exactBreakdown.totalBillion,
    startSeason: faCycleSeason,
    endSeason: faCycleSeason + winningBid.years - 1,
    isFAEligible: false,
    faGrade: comp.grade,
    incentiveTarget: aiFaOptionTarget,
    incentiveTotalBillion: optionTotal > 0 ? optionTotal : undefined,
    incentiveBonusBillion: aiFaAnnualOption,
    incentivePaid: false,
    optionBonusPaidBillion: 0,
    pendingExtension: undefined,
    note: isOriginalClub
      ? `${faCycleSeason} 원소속팀 FA 잔류 (${winningBid.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억 · 계약금 ${signingBonus.toFixed(2)}억/연봉 ${annualSalary.toFixed(2)}억/옵션 ${optionTotal.toFixed(2)}억)`
      : `${faCycleSeason} 외부 FA ${comp.grade}등급 계약 (${winningBid.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억 · 계약금 ${signingBonus.toFixed(2)}억/연봉 ${annualSalary.toFixed(2)}억/옵션 ${optionTotal.toFixed(2)}억)`,
  };
  // AI 구단 68명 정식 정원 준수: 초과 시 비영입 2군 최하위 국내 자원 육성 전환
  if (newTeamId !== career.playerTeamId) {
    const aiOfficial = Object.values(career.players).filter(
      (pl) =>
        pl.teamId === newTeamId &&
        (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
        !isMilitaryServing(pl.militaryStatus)
    );
    if (aiOfficial.length > 68) {
      const overflow = aiOfficial.length - 68;
      const trimCands = aiOfficial
        .filter((pl) => pl.rosterTier === '2군' && pl.category === '국내' && pl.id !== p.id)
        .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
      for (const dp of trimCands.slice(0, overflow)) {
        dp.rosterTier = '육성';
        dp.gameDayActive = false;
        reassignNonConflictingUniformNumber(career, dp, newTeamId);
      }
    }
  }
  p.salaryNegotiationStatus = '협상완료';
  p.demandedSalaryBillion = undefined;

  if (career.teams[newTeamId] && p.rosterTier === '1군') {
    if (p.role === '투수') {
      if (
        p.pitchRole === '선발' &&
        career.teams[newTeamId].rotationOrder.length < 5 &&
        !career.teams[newTeamId].rotationOrder.includes(p.id)
      ) {
        career.teams[newTeamId].rotationOrder.push(p.id);
      } else if (
        !career.teams[newTeamId].rotationOrder.includes(p.id) &&
        !career.teams[newTeamId].bullpenOrder.includes(p.id)
      ) {
        career.teams[newTeamId].bullpenOrder.push(p.id);
      }
    } else if (
      !career.teams[newTeamId].lineupOrder.includes(p.id) &&
      !career.teams[newTeamId].benchOrder.includes(p.id)
    ) {
      career.teams[newTeamId].benchOrder.push(p.id);
    }
  }

  // KBO A/B/C FA 보상 규정 적용 (외부 영입 시 · 사용자/AI 100% 동일 규정 적용)
  // - A등급: 20인 보호 외 1명 + 연봉 200% (또는 연봉 300%)
  // - B등급: 25인 보호 외 1명 + 연봉 100% (또는 연봉 200%)
  // - C등급: 보상선수 없음 · 연봉 150% 금전 보상만 처리
  // - 자동 제외 대상(당해 FA 선수·신인·외국인/아시아쿼터·군보류·FA 보상 이적자)은 보호 인원 외 자동 보호
  if (!isReleasedFreeAgent) {
    p.faQualificationCount = getPriorFaQualificationCount(p, faCycleSeason) + 1;
  }
  let compSummary = isReleasedFreeAgent
    ? '방출 자유계약 (보상 없음)'
    : '원소속팀 잔류 (보상 없음)';
  if (!isOriginalClub && !isReleasedFreeAgent) {
    const prevAnnualSal = prevAnnualSalBeforeAiSign;
    if ((comp.grade === 'A' || comp.grade === 'B') && fromTeamId === career.playerTeamId) {
      // 사용자 구단 FA 이탈 시: 영입 AI 구단이 20인(A)/25인(B) 보호명단 제출 → 사용자 단장이 3일 내 직접 보상선수 또는 금전 보상 선택!
      const rule = getKboFaCompensationRuleForSeason(faCycleSeason, comp.grade);
      const pool = buildTeamFaProtectionPool(career, newTeamId, {
        faSeason: faCycleSeason,
        signedPlayerId: p.id,
        grade: comp.grade,
      });
      const protectedIds = pool.selectableEligible.slice(0, rule.protectionLimit).map((x) => x.id);
      const protectedSet = new Set(protectedIds);
      const unprotectedCandidateIds = pool.selectableEligible
        .filter((x) => !protectedSet.has(x.id))
        .map((x) => x.id);
      const cashWithPlayerBillion = Number((prevAnnualSal * rule.cashWithPlayerRatio).toFixed(2));
      const cashOnlyBillion = Number((prevAnnualSal * rule.cashOnlyRatio).toFixed(2));
      const pickDeadlineDate = addDaysToIsoDate(signDateIso, 3);

      if (!career.pendingFaCompensationPicks) career.pendingFaCompensationPicks = [];
      career.pendingFaCompensationPicks.unshift({
        id: `facomp-pick-${faCycleSeason}-${p.id}-${newTeamId}`,
        signedPlayerId: p.id,
        signedPlayerName: p.name,
        acquiringTeamId: newTeamId,
        fromTeamId,
        faGrade: comp.grade,
        protectionLimit: comp.grade === 'A' ? 20 : 25,
        protectedIds,
        unprotectedCandidateIds,
        autoExemptCount: pool.autoExempt.length,
        previousAnnualSalaryBillion: prevAnnualSal,
        cashWithPlayerBillion,
        cashOnlyBillion,
        contractApprovedDate: signDateIso,
        rosterSubmittedDate: signDateIso,
        pickDeadlineDate,
      });

      compSummary = `${comp.grade}등급 보상 명단 수령 (${KBO_TEAMS[newTeamId].shortName} 보호 ${rule.protectionLimit}인 외 ${unprotectedCandidateIds.length}명 · ${pickDeadlineDate}까지 단장 직접 지명 대기)`;
    } else {
      const compRes = resolveFaProtectionAndCompensationSelection(career, newTeamId, fromTeamId, {
        faSeason: faCycleSeason,
        signedPlayerId: p.id,
        grade: comp.grade,
        previousAnnualSalaryBillion: prevAnnualSal,
      });

      if (comp.grade === 'A' || comp.grade === 'B') {
        const compPlayer = compRes.chosenPlayer;
        if (compPlayer) {
          if (career.teams[newTeamId]) {
            const wasInLineup = career.teams[newTeamId].lineupOrder.includes(compPlayer.id);
            career.teams[newTeamId].lineupOrder = career.teams[newTeamId].lineupOrder.filter((id) => id !== compPlayer.id);
            career.teams[newTeamId].benchOrder = career.teams[newTeamId].benchOrder.filter((id) => id !== compPlayer.id);
            career.teams[newTeamId].rotationOrder = career.teams[newTeamId].rotationOrder.filter((id) => id !== compPlayer.id);
            career.teams[newTeamId].bullpenOrder = career.teams[newTeamId].bullpenOrder.filter((id) => id !== compPlayer.id);
            if (career.teams[newTeamId].lineupPositions) {
              delete career.teams[newTeamId].lineupPositions[compPlayer.id];
            }
            if (wasInLineup) {
              reconcileTeamLineupPositionsInPlace(career, newTeamId);
            }
          }
          if (career.competitiveBalance?.clubs?.[newTeamId]?.exceptionPlayerId === compPlayer.id) {
            career.competitiveBalance.clubs[newTeamId].exceptionPlayerId = null;
          }
          if (career.teams[newTeamId]?.leadership?.captainPlayerId === compPlayer.id) {
            career.teams[newTeamId].leadership!.captainPlayerId = null;
          }
          if (career.teams[newTeamId]?.leadership?.actingCaptainPlayerId === compPlayer.id) {
            career.teams[newTeamId].leadership!.actingCaptainPlayerId = null;
          }
          prunePlayerFromPendingFaCompensationPicksInPlace(career, compPlayer.id);
          if (career.pendingFaProtection?.protectedIds?.includes(compPlayer.id)) {
            career.pendingFaProtection.protectedIds = career.pendingFaProtection.protectedIds.filter(
              (id) => id !== compPlayer.id
            );
          }
          if (Array.isArray(career.incomingTradeOffers)) {
            for (const offer of career.incomingTradeOffers) {
              if (
                offer.status === '대기' &&
                (offer.offerPlayerIds.includes(compPlayer.id) ||
                  offer.requestPlayerIds.includes(compPlayer.id))
              ) {
                offer.status = '만료';
              }
            }
          }
          compPlayer.teamId = fromTeamId;
          const compDest1st = Object.values(career.players).filter(
            (pl) => pl.teamId === fromTeamId && pl.rosterTier === '1군' && pl.id !== compPlayer.id
          );
          const compWants1st = compPlayer.ability >= 71 && !compPlayer.injury && compDest1st.length < aiFaMaxReg;
          compPlayer.rosterTier = compWants1st ? '1군' : '2군';
          compPlayer.gameDayActive =
            compWants1st && compDest1st.filter((pl) => pl.gameDayActive).length < aiFaMaxAct;
          compPlayer.userTradeBlocked = undefined;
          compPlayer.markedForOffseasonRelease = undefined;
          compPlayer.tradeRequested = false;
          reassignNonConflictingUniformNumber(career, compPlayer, fromTeamId);
          enforceClubOfficial68CapInPlace(career, fromTeamId, [compPlayer.id]);
          resetPlayerDissatisfactionOnTransferInPlace(career, compPlayer, '트레이드');
          compPlayer.clubTenureSeasons = 1;
          compPlayer.faCompensationTransferredSeason = faCycleSeason;
          syncActingCaptainInPlace(career, newTeamId);
          const destTeamState = career.teams[fromTeamId];
          if (destTeamState && compPlayer.rosterTier === '1군') {
            if (compPlayer.role === '투수') {
              if (!destTeamState.rotationOrder.includes(compPlayer.id) && !destTeamState.bullpenOrder.includes(compPlayer.id)) {
                const wantsStarter = compPlayer.position === 'SP' || compPlayer.pitchRole === '선발';
                if (wantsStarter && destTeamState.rotationOrder.length < 5) {
                  destTeamState.rotationOrder.push(compPlayer.id);
                } else {
                  destTeamState.bullpenOrder.push(compPlayer.id);
                }
              }
            } else if (!destTeamState.lineupOrder.includes(compPlayer.id) && !destTeamState.benchOrder.includes(compPlayer.id)) {
              destTeamState.benchOrder.push(compPlayer.id);
            }
          }
          appendPlayerTeamHistoryInPlace(compPlayer, fromTeamId, faCycleSeason, `${p.name} FA 보상선수`, {
            transferDate: signDateIso,
            moveType: 'FA 보상선수',
            fromTeamId: newTeamId,
          });
          recordLeagueAcquisitionInPlace(
            career,
            {
              dedupeKey: `fa-comp-ai-${faCycleSeason}-${p.id}-${compPlayer.id}`,
              season: faCycleSeason,
              date: signDateIso,
              category: 'FA',
              playerId: compPlayer.id,
              playerName: compPlayer.name,
              position: compPlayer.position,
              previousTeamLabel: `${KBO_TEAMS[newTeamId].shortName} (FA 보상선수)`,
              acquiringTeamId: fromTeamId,
              contractAmountLabel: `연봉 ${compPlayer.contract.annualSalary.toFixed(1)}억`,
              note: `${p.name}(${comp.grade}등급) FA 보상선수 지명`,
            },
            { pushNewsAlert: false }
          );
        }
        if (compRes.finalCashCompBillion > 0) {
          adjustAiClubFinancesInPlace(career, newTeamId, -compRes.finalCashCompBillion);
          adjustAiClubFinancesInPlace(career, fromTeamId, compRes.finalCashCompBillion);
        }
        compSummary = compRes.summary;
      } else {
        const cRule = getKboFaCompensationRuleForSeason(faCycleSeason, 'C');
        const cCash = Number((prevAnnualSal * cRule.cashOnlyRatio).toFixed(2));
        compSummary = `C등급 보상금 ${cCash.toFixed(1)}억 정산 (보상선수 없음)`;
        if (fromTeamId === career.playerTeamId) {
          if (career.finances.cashBalanceBillion !== null) {
            career.finances.cashBalanceBillion = Number(
              (career.finances.cashBalanceBillion + cCash).toFixed(2)
            );
            if (career.finances.cashBalanceBillion >= 0) {
              career.finances.spendingFrozenReason = null;
              career.finances.cumulativeDeficitBillion = 0;
            }
            autoSettleUnpaidObligationsInPlace(career, {
              dateIso: signDateIso,
              logSummary: false,
            });
          }
          career.finances.seasonRevenueBillion = Number(
            (career.finances.seasonRevenueBillion + cCash).toFixed(2)
          );
          career.finances.compensationReceivedBillion = Number(
            ((career.finances.compensationReceivedBillion ?? 0) + cCash).toFixed(2)
          );
        }
        adjustAiClubFinancesInPlace(career, newTeamId, -cCash);
        adjustAiClubFinancesInPlace(career, fromTeamId, cCash);
      }
    }
  }

  // 계약 확정 즉시 해당 선수의 모든 타 구단 입찰 마감
  neg.status = '계약완료';
  neg.signedTeamId = newTeamId;
  neg.signedTotalBillion = winningBid.totalBillion;
  neg.signedYears = winningBid.years;
  neg.closedDate = dateStr;
  neg.bids = [winningBid];

  const newClubShort = KBO_TEAMS[newTeamId].shortName;
  const fromClubShort = KBO_TEAMS[fromTeamId].shortName;

  // 리그 전체 뉴스 발행 (오프시즌 스토브리그 뉴스는 다음 시즌으로 분류)
  if (!career.newsFeed) career.newsFeed = [];
  career.newsFeed.unshift({
    id: `news-fa-comp-${faCycleSeason}-${p.id}-${newTeamId}`,
    season: faCycleSeason,
    date: dateStr,
    category: '이적·계약',
    headline: isOriginalClub
      ? `[FA 잔류] ${newClubShort}, ${p.name}(${comp.grade}등급)과 ${winningBid.years}년 ${winningBid.totalBillion.toFixed(1)}억 재계약`
      : `[FA 이적] ${newClubShort}, ${comp.grade}등급 ${p.name} ${winningBid.years}년 ${winningBid.totalBillion.toFixed(1)}억 영입 확정`,
    body: `${p.name} 선수가 치열한 구단 경합 끝에 ${KBO_TEAMS[newTeamId].name}와 계약했습니다. (${compSummary})`,
    teamId: newTeamId,
    isHighlight: p.ability >= 80 || fromTeamId === career.playerTeamId,
  });

  // 전체 구단 영입 현황 기록 (중복 방지)
  recordLeagueAcquisitionInPlace(
    career,
    {
      dedupeKey: `fa-${faCycleSeason}-${p.id}-${newTeamId}`,
      season: faCycleSeason,
      date: dateStr,
      category: 'FA',
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      previousTeamLabel: isOriginalClub ? `${fromClubShort} (원소속 재계약)` : fromClubShort,
      acquiringTeamId: newTeamId,
      contractAmountLabel: `${winningBid.years}년 ${winningBid.totalBillion.toFixed(1)}억`,
      note: compSummary,
    },
    { pushNewsAlert: false }
  );
}

/**
 * 사용자 구단 단장이 FA 선수에게 공식 입찰 제안 제출
 * - 사용자 구단 FA 계약은 절대 자동 확정되지 않으며, 선수 선택 시 '단장승인대기'로 전환 후 단장 최종 승인 시에만 체결
 */
/**
 * 특정 구단(원소속 / 외부) · 난이도 · 원클럽맨 종신 잔류 여부를 모두 반영한
 * 실제 FA 수락 최소 연평균(AAV, 억원) 기준 산출 (엔진 심사 & UI 표시 단일 진실 공급원)
 */
export function computeClubMinFaAavBillion(
  career: CareerSave,
  p: Player,
  comp: Pick<RealisticFaValuation, 'fairTotalBillion' | 'fairYears' | 'fairAavBillion' | 'isMegaFranchise' | 'tierLabel'>,
  isOriginalClub: boolean
): { minRequiredAavBillion: number; minAcceptRatio: number } {
  const isReleasedFreeAgent = Boolean(p.releasedAfter2026);
  const originTeam = p.formerTeamId ?? p.teamId;
  const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(career, p, originTeam);
  const isExternalLifetimeAnchor = !isOriginalClub && !isReleasedFreeAgent && lifetimeRetention.isLifetimeAnchor;
  const diffCfg = DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움'];
  const diffAavAdj = clamp((diffCfg.agentSelectivity - 1.0) * 0.14, -0.02, 0.06);
  const minAcceptRatio = isExternalLifetimeAnchor
    ? 1.38
    : isOriginalClub && lifetimeRetention.isLifetimeAnchor
    ? 0.86
    : comp.isMegaFranchise
    ? isOriginalClub
      ? 0.92
      : 0.98
    : comp.tierLabel === '정상급 특급'
    ? isOriginalClub
      ? 0.9
      : 0.96
    : isOriginalClub
    ? 0.88
    : 0.94;
  const minAcceptAavRatio = Number(clamp(minAcceptRatio + diffAavAdj, 0.84, 1.45).toFixed(3));
  const fairAav = comp.fairAavBillion || Number((comp.fairTotalBillion / Math.max(1, comp.fairYears)).toFixed(2));
  const minRequiredAavBillion = Number(
    Math.max(isReleasedFreeAgent ? 0.4 : 1.8, fairAav * minAcceptAavRatio).toFixed(2)
  );
  return { minRequiredAavBillion, minAcceptRatio };
}

export function submitUserClubFaBid(
  career: CareerSave,
  playerId: string,
  offerYears: number,
  offerTotalBillion: number
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  status: '입찰중' | '단장승인대기';
  message: string;
} {
  if (!Number.isFinite(offerYears) || offerYears < 1 || !Number.isFinite(offerTotalBillion) || offerTotalBillion <= 0) {
    throw new Error('유효한 계약 연수와 총액을 입력해 주세요.');
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const faCycleSeason = getFaMarketCycleSeason(next);
  const dateStr = getCurrentCareerDate(next).isoDate;
  const state = syncFaCompetitionMarketInPlace(next, dateStr);
  const p = next.players[playerId];
  if (!p) throw new Error('대상 FA 선수를 찾을 수 없습니다.');
  if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') {
    throw new Error('이미 해외 진출 또는 은퇴 처리되어 FA 입찰 대상이 아닌 선수입니다.');
  }
  if (p.signedAsFaSeason === faCycleSeason) {
    throw new Error('이미 올 시즌 FA 계약을 완료한 선수입니다 (중복 계약 방지).');
  }

  const neg = state.negotiations[playerId];
  if (!neg || neg.status === '계약완료') {
    throw new Error('이미 계약이 마감된 FA 선수입니다.');
  }

  const isReleasedFreeAgent = Boolean(p.releasedAfter2026);
  const isOriginalClub = neg.formerTeamId === next.playerTeamId;
  const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(next, p, neg.formerTeamId);
  const isExternalLifetimeAnchor = !isOriginalClub && !isReleasedFreeAgent && lifetimeRetention.isLifetimeAnchor;
  const extCount = state.externalSigningsByTeam[next.playerTeamId] ?? 0;
  if (!isOriginalClub && !isReleasedFreeAgent && extCount >= MAX_EXTERNAL_FA_PER_CLUB) {
    throw new Error(
      `KBO 규정상 단일 시즌(${faCycleSeason}시즌) 외부 FA 영입은 최대 ${MAX_EXTERNAL_FA_PER_CLUB}명까지 가능합니다. (현재 ${extCount}명 영입 완료 · 원소속 재계약은 제한 없음)`
    );
  }

  const comp = evaluateFaGradeAndComp(next, p);
  const previewBreakdown = calculateExactFaContractBreakdown(offerTotalBillion, offerYears, {
    age: p.age,
    injuryHistoryCount: p.injuryHistoryCount,
    season: faCycleSeason,
  });
  const signingBonus = previewBreakdown.signingBonusBillion;
  const cComp = !isOriginalClub && !isReleasedFreeAgent && comp.grade === 'C' ? comp.cashCompBillion : 0;
  const requiredCash = Number((signingBonus + cComp).toFixed(2));
  if (
    next.finances.cashBalanceBillion !== null &&
    requiredCash > 0 &&
    next.finances.cashBalanceBillion < requiredCash
  ) {
    throw new Error(`예상 계약금${cComp > 0 ? '+C등급 보상금' : ''}(${requiredCash}억)이 현재 보유 자금을 초과합니다.`);
  }

  const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  const rankByTeam = new Map<TeamId, number>();
  standings.forEach((row, idx) => rankByTeam.set(row.teamId, idx + 1));

  const maxRealisticYears = getMaxRealisticFaYears(p.age, p.ability, {
    isMegaFranchise: comp.isMegaFranchise,
    franchiseScore: comp.franchiseScore,
    potential: p.potential,
    isReliever: p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발',
  });
  if (Math.round(offerYears) > maxRealisticYears) {
    throw new Error(
      `계약 기간 현실성 제한: 만 ${p.age}세 ${p.name} 선수의 최대 현실적 계약 기간은 ${maxRealisticYears}년입니다.`
    );
  }
  const years = clamp(Math.round(offerYears), 1, maxRealisticYears);
  const totalBillion = Number(offerTotalBillion.toFixed(1));
  const annualBillion = Number((totalBillion / years).toFixed(2));
  const scored = scoreBidForPlayer(
    next,
    p,
    {
      teamId: next.playerTeamId,
      years,
      totalBillion,
      annualBillion,
      isOriginalClub,
      submittedDate: dateStr,
    },
    rankByTeam
  );

  const userBid: FaClubBid = {
    teamId: next.playerTeamId,
    years,
    totalBillion,
    annualBillion,
    isOriginalClub,
    submittedDate: dateStr,
    score: scored.score,
    note: scored.note,
  };

  neg.bids = [...neg.bids.filter((b) => b.teamId !== next.playerTeamId), userBid];
  // AI 경쟁 구단 즉각 반응 평가
  const rng = new SeededRng((next.season * 31337 + state.round * 53 + hashStr(playerId)) >>> 0);
  evaluateAiClubBidsForPlayerInPlace(next, state, neg, p, rankByTeam, dateStr, rng);
  neg.roundCount += 1;

  const topBid = neg.bids[0];
  const { minRequiredAavBillion: minRequiredAav, minAcceptRatio } = computeClubMinFaAavBillion(
    next,
    p,
    comp,
    isOriginalClub
  );
  const minAcceptYears =
    comp.isMegaFranchise && p.age <= 33
      ? Math.min(maxRealisticYears, Math.min(5, Math.max(4, comp.fairYears - 2)))
      : 1;
  // 핵심 기준을 연평균(AAV)으로 검증하여 계약 연수를 늘려 총액만 맞추는 꼼수 원천 차단
  // 단기(적정 기간 미만) 제안으로 총액만 지나치게 축소하는 것도 함께 방지
  const meetsAavFloor = annualBillion >= minRequiredAav;
  const meetsShortTermTotalFloor =
    years >= comp.fairYears || totalBillion >= comp.fairTotalBillion * Math.max(0.72, minAcceptRatio * 0.84);
  const meetsThreshold = meetsAavFloor && meetsShortTermTotalFloor && years >= minAcceptYears;
  const mlbBeatsUser = Boolean(
    neg.mlbOffer &&
      neg.mlbStatus === 'MLB제안접수' &&
      neg.mlbOffer.score > (topBid?.score ?? 0)
  );

  if (topBid && topBid.teamId === next.playerTeamId && meetsThreshold && !mlbBeatsUser) {
    neg.status = '단장승인대기';
    neg.pendingWinnerTeamId = next.playerTeamId;
    next.updatedAt = new Date().toISOString();
    return {
      nextCareer: next,
      backupSnapshot,
      status: '단장승인대기',
      message: neg.mlbOffer
        ? `${p.name} 선수가 APB(${neg.mlbOffer.mlbTeam}) 제안보다 우리 구단 조건(${years}년 ${totalBillion.toFixed(1)}억 · 연평균 ${annualBillion.toFixed(2)}억)을 높게 평가해 수락했습니다! [최종 계약 승인] 버튼을 눌러야 계약이 확정됩니다.`
        : `${p.name} 선수가 우리 구단 조건(${years}년 ${totalBillion.toFixed(1)}억 · 연평균 ${annualBillion.toFixed(2)}억)을 최우선으로 수락했습니다! [최종 계약 승인] 버튼을 눌러야 계약이 확정됩니다.`,
    };
  }

  // 기존 '단장승인대기' 상태에서 저가 재입찰 제출 시 승인대기 권한 즉시 해제 (최저연봉 악용 차단)
  if (neg.status === '단장승인대기') {
    neg.status = '입찰중';
    neg.pendingWinnerTeamId = undefined;
  }

  const leaderLabel = mlbBeatsUser && neg.mlbOffer
    ? `APB ${neg.mlbOffer.mlbTeam}(${neg.mlbOffer.years}년 $${neg.mlbOffer.guaranteedUsdMillions}M)`
    : topBid
    ? `${KBO_TEAMS[topBid.teamId].shortName}(${topBid.years}년 ${topBid.totalBillion.toFixed(1)}억 · AAV ${topBid.annualBillion.toFixed(1)}억)`
    : '시장 적정가 미달';

  next.updatedAt = new Date().toISOString();
  const aavRejectHint = !meetsAavFloor
    ? ` · 요구 최소 연평균(AAV) ${minRequiredAav.toFixed(1)}억 원 미달(제시 ${annualBillion.toFixed(2)}억)`
    : '';
  const lifetimeHint = isExternalLifetimeAnchor
    ? ` · 원소속팀(${KBO_TEAMS[neg.formerTeamId].shortName}) 잔류 의사가 매우 높아 파격 조건이 필요합니다.`
    : '';
  return {
    nextCareer: next,
    backupSnapshot,
    status: '입찰중',
    message: `${p.name}에게 ${years}년 ${totalBillion.toFixed(1)}억(연평균 ${annualBillion.toFixed(2)}억) 입찰을 제출했습니다. 현재 선두: ${leaderLabel} (KBO ${neg.bids.length}개팀${neg.mlbOffer ? ' + MLB 1개팀' : ''})${aavRejectHint}${lifetimeHint}`,
  };
}

/**
 * 10개 구단 FA 경쟁 1라운드 진행
 * - AI 구단들이 추가 입찰 및 최종 계약 결정을 진행
 * - AI 승리 건은 즉시 계약 확정 + 타 입찰 마감 + 뉴스 + 영입 현황 기록
 * - 사용자 구단이 1순위인 건은 절대 자동 체결하지 않고 '단장승인대기' 상태로 보고
 */
/**
 * 10개 구단 FA 경쟁 1라운드 인플레이스 진행 (시뮬레이터 등 이미 클론된 상태 전용 · 중복 딥클론 제거)
 */
export function advanceFaCompetitionRoundInPlace(
  next: CareerSave,
  dateStr = getCurrentCareerDate(next).isoDate
): {
  signedSummaries: string[];
  pendingUserApprovals: string[];
} {
  const state = syncFaCompetitionMarketInPlace(next, dateStr);
  state.round += 1;

  const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  const rankByTeam = new Map<TeamId, number>();
  standings.forEach((row, idx) => rankByTeam.set(row.teamId, idx + 1));
  const rng = new SeededRng((next.season * 19997 + state.round * 419) >>> 0);
  const passCtx = buildFaMarketPassContext(next, rankByTeam);

  const signedSummaries: string[] = [];
  const pendingUserApprovals: string[] = [];

  const faCycleSeason = getFaMarketCycleSeason(next);
  for (const neg of Object.values(state.negotiations)) {
    if (neg.status !== '입찰중') continue;
    const p = next.players[neg.playerId];
    if (
      !p ||
      p.signedAsFaSeason === faCycleSeason ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '제외후보'
    ) {
      neg.status = '계약완료';
      neg.bids = [];
      neg.pendingWinnerTeamId = undefined;
      if (p?.rosterTier === '해외이적') {
        neg.mlbStatus = 'MLB진출확정';
      }
      continue;
    }

    evaluateAiClubBidsForPlayerInPlace(next, state, neg, p, rankByTeam, dateStr, rng, passCtx);
    neg.roundCount += 1;

    const topBid = neg.bids[0];
    const activeMlbOffer = neg.mlbStatus === 'MLB제안접수' ? neg.mlbOffer : undefined;

    // 해외 FA 선수는 KBO와 MLB의 계약 제안을 직접 비교해 선택 (구단 승인 불필요)
    if (activeMlbOffer) {
      const kboTopScore = topBid?.score ?? 0;
      if (activeMlbOffer.score > kboTopScore) {
        if (neg.roundCount < 2) {
          continue;
        }
        const failChance =
          activeMlbOffer.guaranteedUsdMillions < 16
            ? 0.45
            : activeMlbOffer.guaranteedUsdMillions < 35
            ? 0.24
            : 0.1;
        if (rng.next() < failChance) {
          neg.mlbStatus = 'MLB협상결렬';
          neg.mlbFailureReason = `${activeMlbOffer.mlbTeam}와 보장 조건·마이너 옵션 이견으로 APB 협상 결렬 → KBO 잔류 및 국내 FA 협상 지속`;
          neg.mlbOffer = undefined;
          if (!next.newsFeed) next.newsFeed = [];
          next.newsFeed.unshift({
            id: `news-mlb-ofa-fail-${next.season}-${p.id}`,
            season: getFaMarketCycleSeason(next),
            date: dateStr,
            category: 'MLB소식',
            headline: `[해외 FA APB 협상 결렬] ${p.name}, ${activeMlbOffer.mlbTeam} 계약 불발… KBO FA 협상 복귀`,
            body: `해외 FA로 빅리그 진출을 타진하던 ${p.name} 선수가 ${activeMlbOffer.mlbTeam}과의 세부 조건 합의에 실패해 KBO 국내 FA 협상으로 복귀했습니다.`,
            teamId: neg.formerTeamId,
          });
          continue;
        }
        finalizeOverseasFaMlbSigningInPlace(next, neg, p, activeMlbOffer, dateStr);
        signedSummaries.push(
          `APB ${activeMlbOffer.mlbTeam} ← ${p.name} (해외 FA ${activeMlbOffer.years}년 $${activeMlbOffer.guaranteedUsdMillions}M)`
        );
        continue;
      }
    }

    if (!topBid) continue;
    const comp = getCachedFaValuation(next, p, passCtx);
    const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(next, p, neg.formerTeamId);

    const baseDecideRatio = comp.isMegaFranchise
      ? neg.roundCount >= 3
        ? 0.92
        : neg.roundCount >= 2
        ? 0.97
        : 1.04
      : comp.tierLabel === '정상급 특급'
      ? neg.roundCount >= 3
        ? 0.88
        : neg.roundCount >= 2
        ? 0.94
        : 1.03
      : neg.roundCount >= 3
      ? 0.84
      : neg.roundCount >= 2
      ? 0.92
      : 1.02;
    const effectiveRatio =
      lifetimeRetention.isLifetimeAnchor && topBid.teamId !== neg.formerTeamId
        ? Math.max(baseDecideRatio, 1.35)
        : baseDecideRatio;
    const fairAavRound =
      comp.fairAavBillion || Number((comp.fairTotalBillion / Math.max(1, comp.fairYears)).toFixed(2));
    const decideAavThreshold = Number(
      Math.max(p.releasedAfter2026 ? 0.4 : 1.8, fairAavRound * effectiveRatio).toFixed(2)
    );
    const decideTotalFloor =
      topBid.years >= comp.fairYears
        ? comp.fairTotalBillion * Math.max(0.75, effectiveRatio * 0.86)
        : comp.fairTotalBillion * effectiveRatio;

    // 연평균(AAV) 기준 미달 시(계약 연수 늘리기 저AAV 오퍼 포함) 계약 수락 차단
    if (topBid.annualBillion < decideAavThreshold || topBid.totalBillion < decideTotalFloor) continue;

    const isOrigTop = topBid.teamId === neg.formerTeamId;
    const topExtCnt = state.externalSigningsByTeam[topBid.teamId] ?? 0;
    if (!isOrigTop && !p.releasedAfter2026 && topExtCnt >= MAX_EXTERNAL_FA_PER_CLUB) {
      neg.bids = neg.bids.filter((b) => b.teamId !== topBid.teamId);
      continue;
    }

    if (topBid.teamId === next.playerTeamId) {
      neg.status = '단장승인대기';
      neg.pendingWinnerTeamId = next.playerTeamId;
      pendingUserApprovals.push(`${p.name} (${topBid.years}년 ${topBid.totalBillion.toFixed(1)}억)`);
    } else {
      // 우리 구단 원소속 FA는 단장이 협상 창구를 확인하기 전 1라운드에 AI 타 구단이 곧바로 채가지 않도록 1라운드 우선 협상 유예
      const userHasManualBid = neg.bids.some((b) => b.teamId === next.playerTeamId && !b.isAutoBid);
      if (neg.formerTeamId === next.playerTeamId && neg.roundCount < 2 && !userHasManualBid) {
        continue;
      }
      finalizeAiClubFaSigningInPlace(next, state, neg, p, topBid, dateStr);
      signedSummaries.push(
        `${KBO_TEAMS[topBid.teamId].shortName} ← ${p.name} (${topBid.years}년 ${topBid.totalBillion.toFixed(1)}억)`
      );
    }
  }

  const ovRes = runAiClubsOverseasReturneeMarketInPlace(next, {
    dateStr,
    maxSignings: 1,
    roundSeed: state.round,
  });
  if (ovRes.signedSummaries.length > 0) {
    signedSummaries.push(...ovRes.signedSummaries);
  }

  return { signedSummaries, pendingUserApprovals };
}

export function advanceFaCompetitionRound(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  signedSummaries: string[];
  pendingUserApprovals: string[];
} {
  const backupSnapshot = career;
  const next = cloneCareer(career);
  const dateStr = getCurrentCareerDate(next).isoDate;
  const { signedSummaries, pendingUserApprovals } = advanceFaCompetitionRoundInPlace(next, dateStr);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, signedSummaries, pendingUserApprovals };
}

/**
 * 단장승인대기 상태의 사용자 구단 FA 입찰 취소(철회)
 */
export function declinePendingUserFaApproval(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const neg = next.faCompetition?.negotiations[playerId];
  if (neg && neg.status === '단장승인대기') {
    neg.status = '입찰중';
    neg.pendingWinnerTeamId = undefined;
    neg.bids = neg.bids.filter((b) => b.teamId !== next.playerTeamId);
  }
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 계약 확정된 선수의 FA 경쟁 입찰 상태를 즉시 마감 처리 (외부 signExternalFaPlayer 연동용)
 */
export function markFaNegotiationSignedInPlace(
  career: CareerSave,
  playerId: string,
  signedTeamId: TeamId,
  years: number,
  totalBillion: number,
  isOriginalClub: boolean,
  dateStr: string,
  isReleasedFreeAgentOverride?: boolean
): void {
  const faCycleSeason = getFaMarketCycleSeason(career);
  if (!career.faCompetition || career.faCompetition.season !== faCycleSeason) {
    career.faCompetition = {
      season: faCycleSeason,
      round: 1,
      externalSigningsByTeam: {},
      negotiations: {},
    };
  }
  const state = career.faCompetition;
  const p = career.players[playerId];
  const isReleasedFreeAgent = isReleasedFreeAgentOverride ?? Boolean(p?.releasedAfter2026);
  if (!isOriginalClub && !isReleasedFreeAgent) {
    state.externalSigningsByTeam[signedTeamId] = (state.externalSigningsByTeam[signedTeamId] ?? 0) + 1;
  }
  const existing = state.negotiations[playerId];
  state.negotiations[playerId] = {
    playerId,
    playerName: p?.name ?? existing?.playerName ?? playerId,
    formerTeamId: existing?.formerTeamId ?? p?.formerTeamId ?? signedTeamId,
    faGrade: existing?.faGrade ?? p?.contract.faGrade ?? 'B',
    status: '계약완료',
    bids: [
      {
        teamId: signedTeamId,
        years,
        totalBillion,
        annualBillion: Number((totalBillion / Math.max(1, years)).toFixed(2)),
        isOriginalClub,
        submittedDate: dateStr,
        score: 100,
        note: '단장 최종 승인 확정',
      },
    ],
    signedTeamId,
    signedTotalBillion: totalBillion,
    signedYears: years,
    closedDate: dateStr,
    roundCount: (existing?.roundCount ?? 0) + 1,
  };
}

/**
 * 오프시즌 종료/차기 시즌 개막 전 남은 미계약 FA들에 대한 AI 구단 최종 정리 (사용자 구단 자동 체결 절대 없음)
 */
export function resolveRemainingAiFaCompetitionInPlace(
  career: CareerSave,
  dateStr = `${career.season}-12-10`
): string[] {
  const state = syncFaCompetitionMarketInPlace(career, dateStr);
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const rankByTeam = new Map<TeamId, number>();
  standings.forEach((row, idx) => rankByTeam.set(row.teamId, idx + 1));
  const rng = new SeededRng((career.season * 61333 + 19) >>> 0);
  const summaries: string[] = [];

  const faCycleSeason = getFaMarketCycleSeason(career);
  for (const neg of Object.values(state.negotiations)) {
    if (neg.status === '계약완료') continue;
    const p = career.players[neg.playerId];
    if (!p || p.rosterTier !== 'FA' || p.signedAsFaSeason === faCycleSeason) continue;
    // 방출 선수 일부는 KBO 재계약 대신 울산 웨일즈행 (실제 합류는 시즌 전환·개막 처리에서)
    if (isReleasedPlayerBoundForUlsan(career, p)) continue;

    evaluateAiClubBidsForPlayerInPlace(career, state, neg, p, rankByTeam, dateStr, rng);
    const activeMlbOffer = neg.mlbStatus === 'MLB제안접수' ? neg.mlbOffer : undefined;
    const topKboScoreForMlbCheck = neg.bids[0]?.score ?? 0;
    if (activeMlbOffer && activeMlbOffer.score > topKboScoreForMlbCheck) {
      const failChance = activeMlbOffer.guaranteedUsdMillions < 18 ? 0.24 : 0.08;
      if (rng.next() >= failChance) {
        finalizeOverseasFaMlbSigningInPlace(career, neg, p, activeMlbOffer, dateStr);
        summaries.push(`APB ${activeMlbOffer.mlbTeam} ← ${p.name} (해외 FA)`);
        continue;
      } else {
        neg.mlbStatus = 'MLB협상결렬';
        neg.mlbFailureReason = `${activeMlbOffer.mlbTeam} 계약 합의 불발 → KBO 잔류`;
        neg.mlbOffer = undefined;
      }
    }

    const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(career, p, neg.formerTeamId);
    if (lifetimeRetention.isLifetimeAnchor) {
      if (neg.formerTeamId === career.playerTeamId) {
        // 유저 구단 소속 원클럽맨 레전드는 협상 기간 동안 AI 타 구단이 가로채지 않음 (끝까지 미계약이면 시즌 전환 때 타 구단 계약)
        continue;
      }
      const origBid =
        neg.bids.find((b) => b.teamId === neg.formerTeamId) ??
        buildGuaranteedOriginalClubRetentionBid(
          career,
          p,
          neg.formerTeamId,
          evaluateFaGradeAndComp(career, p),
          rankByTeam,
          dateStr
        );
      finalizeAiClubFaSigningInPlace(career, state, neg, p, origBid, dateStr);
      summaries.push(`${KBO_TEAMS[neg.formerTeamId].shortName} ← ${p.name} (원클럽맨 잔류)`);
      continue;
    }

    const aiWinner = neg.bids.find((b) => {
      if (b.teamId === career.playerTeamId) return false;
      const isOrig = b.teamId === neg.formerTeamId;
      return isOrig || Boolean(p.releasedAfter2026) || (state.externalSigningsByTeam[b.teamId] ?? 0) < MAX_EXTERNAL_FA_PER_CLUB;
    });

    if (aiWinner) {
      finalizeAiClubFaSigningInPlace(career, state, neg, p, aiWinner, dateStr);
      summaries.push(`${KBO_TEAMS[aiWinner.teamId].shortName} ← ${p.name}`);
    }
  }
  return summaries;
}

/**
 * 전체 10개 구단 자동 입찰 즉시 동기화 (기존 세이브 진입·새로고침 공용)
 */
export function syncAllClubsAutoFaBids(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  totalBids: number;
  activeClubCount: number;
} {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const dateStr = getCurrentCareerDate(next).isoDate;
  const state = syncFaCompetitionMarketInPlace(next, dateStr);

  const clubsWithBids = new Set<TeamId>();
  let totalBids = 0;
  for (const neg of Object.values(state.negotiations)) {
    if (neg.status === '계약완료') continue;
    for (const b of neg.bids) {
      clubsWithBids.add(b.teamId);
      totalBids += 1;
    }
  }

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    backupSnapshot,
    totalBids,
    activeClubCount: clubsWithBids.size,
  };
}

/**
 * 사용자 구단의 FA 자동 입찰 참여 여부 토글
 * - ON: 사용자 구단도 AI 9개 구단과 함께 자동 입찰 참여 (선수가 수락해도 단장 최종 승인 후 체결)
 * - OFF: 자동 제출된 사용자 구단 입찰만 정리하고 수동 입찰은 보존
 */
export function setUserClubAutoFaBidEnabled(
  career: CareerSave,
  enabled: boolean
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const faCycleSeason = getFaMarketCycleSeason(next);
  const dateStr = getCurrentCareerDate(next).isoDate;
  if (!next.faCompetition || next.faCompetition.season !== faCycleSeason) {
    next.faCompetition = {
      season: faCycleSeason,
      round: 1,
      externalSigningsByTeam: {},
      negotiations: {},
      autoBidForUserClub: enabled,
    };
  } else {
    next.faCompetition.autoBidForUserClub = enabled;
  }

  if (!enabled) {
    for (const neg of Object.values(next.faCompetition.negotiations)) {
      if (neg.status === '계약완료') continue;
      const hadAutoUserBid = neg.bids.some(
        (b) => b.teamId === next.playerTeamId && b.isAutoBid
      );
      if (hadAutoUserBid) {
        neg.bids = neg.bids.filter(
          (b) => !(b.teamId === next.playerTeamId && b.isAutoBid)
        );
        if (neg.status === '단장승인대기' && neg.pendingWinnerTeamId === next.playerTeamId) {
          const stillHasManual = neg.bids.some((b) => b.teamId === next.playerTeamId);
          if (!stillHasManual) {
            neg.status = '입찰중';
            neg.pendingWinnerTeamId = undefined;
          }
        }
      }
    }
  }

  syncFaCompetitionMarketInPlace(next, dateStr);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export interface ClubFaBidSummaryItem {
  teamId: TeamId;
  activeBidCount: number;
  externalSignings: number;
  isUserClub: boolean;
  autoBidActive: boolean;
}

/**
 * KBO 10개 구단별 FA 자동 입찰 참여 현황 요약
 */
export function getClubFaBidSummary(career: CareerSave): ClubFaBidSummaryItem[] {
  const faCycleSeason = getFaMarketCycleSeason(career);
  const state = career.faCompetition?.season === faCycleSeason ? career.faCompetition : undefined;
  const userAuto = state?.autoBidForUserClub !== false;

  return getActiveTeamIds(career).map((tid) => {
    let activeBidCount = 0;
    if (state) {
      for (const neg of Object.values(state.negotiations)) {
        if (neg.status === '계약완료') continue;
        const pl = career.players[neg.playerId];
        if (
          !pl ||
          pl.rosterTier === '해외이적' ||
          pl.rosterTier === '은퇴' ||
          pl.rosterTier === '제외후보' ||
          pl.signedAsFaSeason === faCycleSeason ||
          (pl.rosterTier !== 'FA' && pl.contract.status === '확정' && (pl.contract.endSeason ?? 0) >= faCycleSeason)
        ) {
          continue;
        }
        if (neg.bids.some((b) => b.teamId === tid)) {
          activeBidCount += 1;
        }
      }
    }
    const isUserClub = tid === career.playerTeamId;
    return {
      teamId: tid,
      activeBidCount,
      externalSignings: state?.externalSigningsByTeam?.[tid] ?? 0,
      isUserClub,
      autoBidActive: isUserClub ? userAuto : true,
    };
  });
}
