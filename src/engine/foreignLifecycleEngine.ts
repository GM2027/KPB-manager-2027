import { getActiveTeamIds, KBO_TEAMS, MLB_CLUBS, NPB_CLUBS, TEAM_IDS } from '../data/kboTeams';
import { getKboFirstTeamLimits, getTeamForeignQuotaLimits } from './expansionRules';
import {
  allocateUniqueVirtualForeignPortraitUrl,
  collectUsedVirtualPortraitUrls,
  pickNationalityWithAvailablePortrait,
} from '../data/virtualForeignPortraits';
import {
  allocateTeamUniformNumber,
  ensurePlayerRichMetadata,
  ensurePlayerUniformNumberUniqueInPlace,
  REAL_KBO_RETIRED_NUMBERS,
} from '../data/playerMetadata';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import { detachDepartedPlayerFromClubInPlace } from './departedPlayerCleanup';
import {
  BatterStats,
  CareerSave,
  PitcherStats,
  Player,
  Position,
  TeamId,
} from '../types/kbo';
import { getActiveKboRuleModifiers, recordMlbExportPlayer } from './franchiseSystems';
import { resetPlayerDissatisfactionOnTransferInPlace } from './dissatisfactionEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { ensurePlayerOotpRatingsInPlace } from './ootpRatingsEngine';
import { SeededRng } from './rng';
import { trySignUlsanForeignerForAiClubInPlace } from './specialFuturesEngine';
import { executeAtomicCareerMutation, getCurrentCareerDate, getPlayerClubTenureSeasons } from './salaryCapEngine';
import {
  calcAVG,
  calcERA,
  calcOPS,
  calcWHIP,
  emptyBatterStats,
  emptyPitcherStats,
} from './stats';

const USD_TO_KRW_BILLION_RATE = 1350 / 100_000_000; // $1,000,000 = 13.5억 원 (엔진 공통 환율 통일)

function toKrwBillionFromUsd(usd: number): number {
  return Number((Math.max(0, usd) * USD_TO_KRW_BILLION_RATE).toFixed(2));
}

export type ForeignSeasonTier = 'MLB자동진출' | '마이너계약유력' | '재계약추천' | '부진_교체검토' | '평가대기';

export interface ForeignSeasonEvaluation {
  tier: ForeignSeasonTier;
  qualifiedForMlb: boolean;
  qualifiedForMlbMajor: boolean;
  qualifiedForMlbMinor: boolean;
  /** NPB 1군 오퍼 자격 충족 여부 (우수 외국인 및 아시아쿼터 선수 포함) */
  qualifiedForNpb?: boolean;
  /** 유력 해외 진출 리그 성향 */
  preferredOverseasLeague?: 'MLB' | 'NPB' | 'MLB/NPB' | null;
  mlbContractTier: '메이저계약' | '마이너계약' | null;
  mlbLikelihood: '확정권' | '유력' | '보통' | '낮음';
  statSummary: string;
  hasMeaningfulSample: boolean;
  reason: string;
  recommendedAction: 'MLB자동진출' | '마이너계약유력' | '계약유지' | '계약해지검토';
}

export interface ForeignRenewalQuote {
  playerId: string;
  targetSeason: number;
  alreadyRenewedForTarget: boolean;
  suggestedTotalUsd: number;
  suggestedSalaryUsd: number;
  suggestedSigningBonusUsd: number;
  upfrontKrwBillion: number;
  totalKrwBillion: number;
  adjustmentLabel: string;
  evaluation: ForeignSeasonEvaluation;
}

function parseBaseballIpToOuts(ipStr?: string): number {
  if (!ipStr) return 0;
  const trimmed = ipStr.trim();
  if (!trimmed) return 0;
  const parts = trimmed.split('.');
  const whole = Number.parseInt(parts[0] ?? '0', 10);
  if (!Number.isFinite(whole) || whole < 0) return 0;
  const frac = parts[1] ? Number.parseInt(parts[1][0] ?? '0', 10) : 0;
  const extraOuts = frac === 1 || frac === 2 ? frac : 0;
  return whole * 3 + extraOuts;
}

interface ResolvedPitcherEvalMetrics {
  outs: number;
  ip: number;
  era: number | null;
  whip: number | null;
  wins: number;
  losses: number;
  saves: number;
  holds: number;
  so: number;
}

interface ResolvedBatterEvalMetrics {
  pa: number;
  ops: number | null;
  avg: number | null;
  hr: number;
  rbi: number;
}

function resolveForeignPitcherMetrics(
  player: Player,
  finishedSeason?: number
): ResolvedPitcherEvalMetrics {
  const cur = player.stats as PitcherStats | undefined;
  const curOuts = cur?.outs ?? 0;
  if (curOuts > 0) {
    return {
      outs: curOuts,
      ip: curOuts / 3,
      era: calcERA(cur!.ER ?? 0, curOuts),
      whip: calcWHIP(cur!.H ?? 0, cur!.BB ?? 0, curOuts),
      wins: cur!.W ?? 0,
      losses: cur!.L ?? 0,
      saves: cur!.SV ?? 0,
      holds: cur!.HLD ?? 0,
      so: cur!.SO ?? 0,
    };
  }
  if (typeof finishedSeason === 'number' && player.historicalSeasons?.length) {
    const rows = player.historicalSeasons.filter(
      (h) => h.season === finishedSeason && parseBaseballIpToOuts(h.IP) > 0
    );
    if (rows.length > 0) {
      let outs = 0;
      let er = 0;
      let hasExplicitEr = false;
      let weightedEraSum = 0;
      let weightedWhipSum = 0;
      let whipOuts = 0;
      let wins = 0;
      let losses = 0;
      let saves = 0;
      let holds = 0;
      let so = 0;
      for (const r of rows) {
        const rOuts = parseBaseballIpToOuts(r.IP);
        outs += rOuts;
        if (typeof r.ER === 'number') {
          er += r.ER;
          hasExplicitEr = true;
        } else if (typeof r.ERA === 'number') {
          weightedEraSum += r.ERA * rOuts;
        }
        if (typeof r.WHIP === 'number') {
          weightedWhipSum += r.WHIP * rOuts;
          whipOuts += rOuts;
        }
        wins += r.W ?? 0;
        losses += r.L ?? 0;
        saves += r.SV ?? 0;
        holds += r.HLD ?? 0;
        so += r.SO ?? 0;
      }
      const era = hasExplicitEr
        ? calcERA(er, outs)
        : outs > 0
          ? Number((weightedEraSum / outs).toFixed(2))
          : null;
      const whip = whipOuts > 0 ? Number((weightedWhipSum / whipOuts).toFixed(2)) : null;
      return { outs, ip: outs / 3, era, whip, wins, losses, saves, holds, so };
    }
  }
  return { outs: 0, ip: 0, era: null, whip: null, wins: 0, losses: 0, saves: 0, holds: 0, so: 0 };
}

function resolveForeignBatterMetrics(
  player: Player,
  finishedSeason?: number
): ResolvedBatterEvalMetrics {
  const cur = player.stats as BatterStats | undefined;
  const curPa = cur?.PA ?? 0;
  if (curPa > 0) {
    return {
      pa: curPa,
      ops: calcOPS(cur!),
      avg: calcAVG(cur!.H ?? 0, cur!.AB ?? 0),
      hr: cur!.HR ?? 0,
      rbi: cur!.RBI ?? 0,
    };
  }
  if (typeof finishedSeason === 'number' && player.historicalSeasons?.length) {
    const rows = player.historicalSeasons.filter(
      (h) => h.season === finishedSeason && (h.PA ?? 0) > 0
    );
    if (rows.length > 0) {
      let pa = 0;
      let ab = 0;
      let hits = 0;
      let hr = 0;
      let rbi = 0;
      let weightedOpsSum = 0;
      let opsPa = 0;
      for (const r of rows) {
        const rPa = r.PA ?? 0;
        pa += rPa;
        ab += r.AB ?? 0;
        hits += r.H ?? 0;
        hr += r.HR ?? 0;
        rbi += r.RBI ?? 0;
        if (typeof r.OPS === 'number') {
          weightedOpsSum += r.OPS * rPa;
          opsPa += rPa;
        }
      }
      const avg = ab > 0 ? hits / ab : (rows[rows.length - 1]?.AVG ?? null);
      const ops = opsPa > 0 ? weightedOpsSum / opsPa : null;
      return { pa, ops, avg, hr, rbi };
    }
  }
  return { pa: 0, ops: null, avg: null, hr: 0, rbi: 0 };
}

/**
 * 외국인·아시아쿼터 선수의 KBO 시즌 활약도 판정
 * - 최정상급 성적(선발 145IP+ & ERA<=2.75 또는 125IP+ & ERA<=2.40, 만 34세 150IP+ & ERA<=2.35, 마무리 50IP+ & 30SV+ & ERA<=2.25,
 *   타자 420PA+ & OPS>=0.965/28HR+ 또는 34HR+ 또는 OPS>=1.010 등 · 만 33세 이하 / 만 34세 역대급) -> 시즌 종료 시 MLB 메이저 보장 계약 역수출 후보
 * - 상위권 우수 성적(선발 130IP+ & ERA<=3.25 또는 100IP+ & ERA<=2.90, 불펜 45IP+ & ERA<=2.70,
 *   타자 360PA+ & OPS>=0.895/20HR+ 등 · 만 34세 이하) -> 시즌 종료 시 MLB 마이너리그 계약(스프링캠프 초청) 도전 후보
 * - 안정적 성적 -> 계약 유지(재계약) 추천
 * - 부진한 성적 -> 계약 해지(교체) 또는 할인 재계약(계약 유지) 선택 가능
 */
export function evaluateForeignPlayerSeasonOutcome(
  player: Player,
  options?: { finishedSeason?: number }
): ForeignSeasonEvaluation {
  const isAsian = player.category === '아시아쿼터';
  const asianPreferredLeague: 'NPB' | 'MLB/NPB' =
    isNpbAffinityNationality(player.nationality) ? 'NPB' : 'MLB/NPB';

  if (player.role === '투수') {
    const pm = resolveForeignPitcherMetrics(player, options?.finishedSeason);
    const { ip, era, whip, wins, losses, saves, holds, so } = pm;

    const hasSample = ip >= 25;
    const statSummary = hasSample
      ? `${wins}승 ${losses}패${saves > 0 ? ` ${saves}세이브` : ''}${holds > 0 && saves === 0 ? ` ${holds}홀드` : ''} · ${ip.toFixed(1)}이닝 · ERA ${era?.toFixed(2) ?? '-'} · ${so}K`
      : '시즌 실전 기록 대기';

    // 1) MLB 메이저리그 / NPB 1군 대형 계약 역수출 기준 (페디·린드블럼·하트·폰세·(실명 삭제)급 KBO 최상위 에이스 시즌)
    const isDominantAge34Pitcher =
      player.age === 34 &&
      ip >= 150 &&
      era !== null &&
      era <= 2.35 &&
      (whip !== null && whip <= 1.12);
    const pitcherMajorAgeOk = player.age <= 33;
    const qualifiedForMlbMajor =
      isDominantAge34Pitcher ||
      (pitcherMajorAgeOk &&
        ((ip >= 145 &&
          era !== null &&
          era <= 2.75 &&
          (so >= 145 || wins >= 13 || (whip !== null && whip <= 1.12))) ||
          (ip >= 125 && era !== null && era <= 2.4 && whip !== null && whip <= 1.08) ||
          (ip >= 50 && saves >= 30 && era !== null && era <= 2.25)));

    if (qualifiedForMlbMajor) {
      return {
        tier: 'MLB자동진출',
        qualifiedForMlb: true,
        qualifiedForMlbMajor: true,
        qualifiedForMlbMinor: false,
        qualifiedForNpb: true,
        preferredOverseasLeague: isAsian ? asianPreferredLeague : 'MLB/NPB',
        mlbContractTier: '메이저계약',
        mlbLikelihood: '확정권',
        statSummary,
        hasMeaningfulSample: true,
        reason: isAsian
          ? `KBO 압도적 아시아쿼터 에이스 투구(${statSummary}) — 시즌 종료 시 NPB 1군·MLB 메이저 계약 진출 유력`
          : `KBO 압도적 에이스 투구(${statSummary}) — 시즌 종료 시 MLB 메이저·NPB 1군 대형 계약 역수출 유력`,
        recommendedAction: 'MLB자동진출',
      };
    }

    // 2) MLB 마이너리그 계약 / NPB 1군 보장 계약 도전 기준 (리그 상위권 호투)
    const isEliteAge35Pitcher =
      player.age === 35 && ip >= 120 && era !== null && era <= 2.5;
    const pitcherMinorAgeOk = player.age <= 34;
    const qualifiedForMlbMinor =
      isEliteAge35Pitcher ||
      (pitcherMinorAgeOk &&
        ((ip >= 130 &&
          era !== null &&
          era <= 3.25 &&
          (so >= 120 || wins >= 11 || (whip !== null && whip <= 1.2))) ||
          (ip >= 100 && era !== null && era <= 2.9 && whip !== null && whip <= 1.15) ||
          (ip >= 45 &&
            era !== null &&
            era <= 2.7 &&
            (saves >= 18 || holds >= 18 || so / Math.max(1, ip) >= 1.0))));

    // 2-b) 아시아쿼터 전용 NPB 1군·MLB 역수출 기준 (KBO에서 돋보이는 아시아쿼터 선발·필승조·마무리)
    const qualifiedForAsianPitcherOverseas =
      isAsian &&
      ((player.age === 35 && ip >= 95 && era !== null && era <= 2.75) ||
        (pitcherMinorAgeOk &&
          ((ip >= 100 &&
            era !== null &&
            era <= 3.4 &&
            (so >= 85 || wins >= 8 || (whip !== null && whip <= 1.24))) ||
            (ip >= 75 && era !== null && era <= 2.95 && whip !== null && whip <= 1.18) ||
            (ip >= 40 &&
              era !== null &&
              era <= 3.05 &&
              (saves >= 12 || holds >= 14 || so / Math.max(1, ip) >= 0.9)))));

    if (qualifiedForMlbMinor || qualifiedForAsianPitcherOverseas) {
      return {
        tier: '마이너계약유력',
        qualifiedForMlb: true,
        qualifiedForMlbMajor: false,
        qualifiedForMlbMinor: true,
        qualifiedForNpb: true,
        preferredOverseasLeague: isAsian ? asianPreferredLeague : 'MLB/NPB',
        mlbContractTier: '마이너계약',
        mlbLikelihood: '유력',
        statSummary,
        hasMeaningfulSample: true,
        reason: isAsian
          ? `아시아쿼터 최상위권 투구 활약(${statSummary}) — 시즌 종료 시 NPB 1군·MLB 오퍼 유력`
          : `리그 최상위권 투구 활약(${statSummary}) — 시즌 종료 시 NPB 1군·MLB 마이너 계약 오퍼 가능`,
        recommendedAction: '마이너계약유력',
      };
    }

    // 시즌 중 MLB/NPB 진출 주목 페이스 판별
    const hotMlbPace =
      (ip >= 50 && era !== null && era <= 3.3 && so / Math.max(1, ip) >= 0.85) ||
      (ip >= 28 && saves >= 14 && era !== null && era <= 2.75) ||
      (isAsian && ip >= 40 && era !== null && era <= 3.4);

    const lowAbilityThreshold = isAsian ? 68 : 72;
    const isPoor =
      (ip >= 40 && era !== null && era >= 4.65) ||
      (ip >= 25 && era !== null && era >= 5.25) ||
      (!hasSample && player.ability <= lowAbilityThreshold);

    if (isPoor) {
      return {
        tier: '부진_교체검토',
        qualifiedForMlb: false,
        qualifiedForMlbMajor: false,
        qualifiedForMlbMinor: false,
        qualifiedForNpb: false,
        preferredOverseasLeague: null,
        mlbContractTier: null,
        mlbLikelihood: '낮음',
        statSummary,
        hasMeaningfulSample: hasSample,
        reason: hasSample
          ? `성적 부진(${statSummary}) — 계약 해지(교체) 또는 할인 조건으로 계약 유지 선택 가능`
          : `기량(OVR ${player.ability}) 미달 — 교체 또는 단기 계약 유지 검토`,
        recommendedAction: '계약해지검토',
      };
    }

    if (!hasSample) {
      return {
        tier: '평가대기',
        qualifiedForMlb: false,
        qualifiedForMlbMajor: false,
        qualifiedForMlbMinor: false,
        qualifiedForNpb: false,
        preferredOverseasLeague: null,
        mlbContractTier: null,
        mlbLikelihood: player.ability >= 84 ? '보통' : '낮음',
        statSummary,
        hasMeaningfulSample: false,
        reason: `충분한 실전 표본 대기 중 (현재 OVR ${player.ability} · 계약 유지 또는 해지 선택 가능)`,
        recommendedAction: '계약유지',
      };
    }

    return {
      tier: '재계약추천',
      qualifiedForMlb: false,
      qualifiedForMlbMajor: false,
      qualifiedForMlbMinor: false,
      qualifiedForNpb: false,
      preferredOverseasLeague: null,
      mlbContractTier: null,
      mlbLikelihood: hotMlbPace ? '유력' : era !== null && era <= 3.75 ? '보통' : '낮음',
      statSummary,
      hasMeaningfulSample: true,
      reason: hotMlbPace
        ? `MLB·NPB 스카우트 주목 페이스(${statSummary}) — 시즌 끝까지 호투 시 NPB·MLB 오퍼 가능`
        : `안정적인 KBO 활약(${statSummary}) — 차기 시즌 계약 유지(재계약) 추천`,
      recommendedAction: '계약유지',
    };
  }

  // 타자 판정
  const bm = resolveForeignBatterMetrics(player, options?.finishedSeason);
  const { pa, ops, avg, hr, rbi } = bm;
  const hasSample = pa >= 80;
  const statSummary = hasSample
    ? `타율 ${avg?.toFixed(3) ?? '-'} · ${hr}홈런 ${rbi}타점 · OPS ${ops?.toFixed(3) ?? '-'}`
    : '시즌 실전 기록 대기';

  // 1) MLB 메이저리그 / NPB 1군 대형 계약 역수출 기준 (테임즈·러프·로하스급 KBO 최상위 강타자)
  const isHistoricAge34 =
    player.age === 34 &&
    pa >= 440 &&
    ((ops !== null && ops >= 1.02 && hr >= 32) || (hr >= 38 && ops !== null && ops >= 0.98));
  const batterMajorAgeOk = player.age <= 33;
  const qualifiedForMlbMajor =
    isHistoricAge34 ||
    (batterMajorAgeOk &&
      pa >= 420 &&
      ((ops !== null && ops >= 0.965 && hr >= 28) ||
        (hr >= 34 && ops !== null && ops >= 0.935) ||
        (avg !== null && avg >= 0.335 && ops !== null && ops >= 0.975) ||
        (ops !== null && ops >= 1.01)));

  if (qualifiedForMlbMajor) {
    return {
      tier: 'MLB자동진출',
      qualifiedForMlb: true,
      qualifiedForMlbMajor: true,
      qualifiedForMlbMinor: false,
      qualifiedForNpb: true,
      preferredOverseasLeague: isAsian ? asianPreferredLeague : 'MLB/NPB',
      mlbContractTier: '메이저계약',
      mlbLikelihood: '확정권',
      statSummary,
      hasMeaningfulSample: true,
      reason: isAsian
        ? `KBO 리그 지배 아시아쿼터 타격(${statSummary}) — 시즌 종료 시 NPB 1군·MLB 메이저 계약 진출 유력`
        : `KBO 최상위 리그 지배 타격(${statSummary}) — 시즌 종료 시 MLB 메이저·NPB 1군 대형 계약 역수출 유력`,
      recommendedAction: 'MLB자동진출',
    };
  }

  // 2) MLB 마이너리그 계약 / NPB 1군 보장 계약 도전 기준 (리그 상위권 강타자)
  const isEliteAge35Batter =
    player.age === 35 && pa >= 450 && ops !== null && ops >= 1.0 && hr >= 30;
  const batterMinorAgeOk = player.age <= 34;
  const qualifiedForMlbMinor =
    isEliteAge35Batter ||
    (batterMinorAgeOk &&
      pa >= 360 &&
      ((ops !== null && ops >= 0.895 && hr >= 20) ||
        (ops !== null && ops >= 0.925) ||
        (avg !== null && avg >= 0.315 && ops !== null && ops >= 0.885) ||
        (hr >= 28 && ops !== null && ops >= 0.865)));

  // 2-b) 아시아쿼터 전용 NPB 1군·MLB 역수출 기준 (KBO에서 돋보이는 아시아쿼터 주전 타자)
  const qualifiedForAsianBatterOverseas =
    isAsian &&
    ((player.age === 35 && pa >= 360 && ops !== null && ops >= 0.9) ||
      (batterMinorAgeOk &&
        pa >= 300 &&
        ((ops !== null && ops >= 0.84) ||
          (avg !== null && avg >= 0.305 && ops !== null && ops >= 0.815) ||
          (hr >= 16 && ops !== null && ops >= 0.82))));

  if (qualifiedForMlbMinor || qualifiedForAsianBatterOverseas) {
    return {
      tier: '마이너계약유력',
      qualifiedForMlb: true,
      qualifiedForMlbMajor: false,
      qualifiedForMlbMinor: true,
      qualifiedForNpb: true,
      preferredOverseasLeague: isAsian ? asianPreferredLeague : 'MLB/NPB',
      mlbContractTier: '마이너계약',
      mlbLikelihood: '유력',
      statSummary,
      hasMeaningfulSample: true,
      reason: isAsian
        ? `아시아쿼터 최상위권 타격 활약(${statSummary}) — 시즌 종료 시 NPB 1군·MLB 오퍼 유력`
        : `리그 최상위권 타격 활약(${statSummary}) — 시즌 종료 시 NPB 1군·MLB 마이너 계약 오퍼 가능`,
      recommendedAction: '마이너계약유력',
    };
  }

  const hotMlbPace =
    (pa >= 150 && ops !== null && ops >= 0.885) ||
    (isAsian && pa >= 130 && ops !== null && ops >= 0.835);
  const lowAbilityThreshold = isAsian ? 68 : 72;
  const isPoor =
    (pa >= 120 && ops !== null && ops <= 0.725) ||
    (pa >= 80 && avg !== null && avg <= 0.23 && ops !== null && ops <= 0.69) ||
    (!hasSample && player.ability <= lowAbilityThreshold);

  if (isPoor) {
    return {
      tier: '부진_교체검토',
      qualifiedForMlb: false,
      qualifiedForMlbMajor: false,
      qualifiedForMlbMinor: false,
      qualifiedForNpb: false,
      preferredOverseasLeague: null,
      mlbContractTier: null,
      mlbLikelihood: '낮음',
      statSummary,
      hasMeaningfulSample: hasSample,
      reason: hasSample
        ? `타격 부진(${statSummary}) — 계약 해지(교체) 또는 할인 조건으로 계약 유지 선택 가능`
        : `기량(OVR ${player.ability}) 미달 — 교체 또는 단기 계약 유지 검토`,
      recommendedAction: '계약해지검토',
    };
  }

  if (!hasSample) {
    return {
      tier: '평가대기',
      qualifiedForMlb: false,
      qualifiedForMlbMajor: false,
      qualifiedForMlbMinor: false,
      qualifiedForNpb: false,
      preferredOverseasLeague: null,
      mlbContractTier: null,
      mlbLikelihood: player.ability >= 84 ? '보통' : '낮음',
      statSummary,
      hasMeaningfulSample: false,
      reason: `충분한 실전 표본 대기 중 (현재 OVR ${player.ability} · 계약 유지 또는 해지 선택 가능)`,
      recommendedAction: '계약유지',
    };
  }

  return {
    tier: '재계약추천',
    qualifiedForMlb: false,
    qualifiedForMlbMajor: false,
    qualifiedForMlbMinor: false,
    qualifiedForNpb: false,
    preferredOverseasLeague: null,
    mlbContractTier: null,
    mlbLikelihood: hotMlbPace ? '유력' : ops !== null && ops >= 0.82 ? '보통' : '낮음',
    statSummary,
    hasMeaningfulSample: true,
    reason: hotMlbPace
      ? `MLB·NPB 스카우트 주목 페이스(${statSummary}) — 시즌 끝까지 맹타 시 NPB·MLB 오퍼 가능`
      : `안정적인 KBO 활약(${statSummary}) — 차기 시즌 계약 유지(재계약) 추천`,
    recommendedAction: '계약유지',
  };
}

/**
 * 외국인·아시아쿼터 선수의 계약 유지(재계약) 조건 산출
 */
export function quoteForeignPlayerRenewal(
  career: CareerSave,
  player: Player,
  options?: { finishedSeason?: number; targetSeason?: number }
): ForeignRenewalQuote {
  const isRolledOverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  const finishedSeason =
    options?.finishedSeason !== undefined
      ? options.finishedSeason
      : career.phase === 'OFFSEASON'
      ? isRolledOverOffseason
        ? career.season - 1
        : career.season
      : undefined;
  const evaluation = evaluateForeignPlayerSeasonOutcome(player, { finishedSeason });
  const isAsian = player.category === '아시아쿼터';
  const curEnd = player.contract.endSeason ?? career.season;
  const isExpiredNow =
    player.contract.status === '만료' || (player.contract.yearsRemaining ?? 0) <= 0;
  // 다음 시즌으로 연도가 넘어온 오프시즌(offseasonRolledOverSeason === career.season)은
  // 다가오는 당해 시즌(career.season) 계약이 목표이며, 연도 전환 전 오프시즌은 career.season + 1이 목표입니다.
  const targetSeason =
    options?.targetSeason !== undefined
      ? options.targetSeason
      : career.phase === 'OFFSEASON'
      ? isRolledOverOffseason
        ? career.season
        : career.season + 1
      : isExpiredNow
      ? career.season
      : career.season + 1;

  const alreadyRenewedForTarget =
    player.contract.status === '확정' && curEnd >= targetSeason;

  const baseTotalUsd =
    player.contract.currency === 'USD' && (player.contract.totalValue ?? 0) >= 50_000
      ? Math.round(player.contract.totalValue / Math.max(1, player.contract.years || 1))
      : isAsian
      ? 200_000
      : 900_000;

  let mult = 1.0;
  let adjustmentLabel = '현행 조건 유지';

  if (evaluation.tier === '부진_교체검토') {
    mult = 0.82;
    adjustmentLabel = '부진 할인 재계약 (-18%)';
  } else if (evaluation.tier === '마이너계약유력') {
    mult = 1.18;
    adjustmentLabel = '우수 활약 인상 (+18%)';
  } else if (evaluation.tier === '재계약추천') {
    if (evaluation.mlbLikelihood === '유력' || evaluation.mlbLikelihood === '보통') {
      mult = 1.15;
      adjustmentLabel = '우수 성적 인상 (+15%)';
    } else {
      mult = 1.05;
      adjustmentLabel = '안정 활약 소폭 인상 (+5%)';
    }
  } else if (evaluation.tier === 'MLB자동진출') {
    mult = 1.25;
    adjustmentLabel = '특급 활약 인상 (+25%)';
  }

  const minUsd = isAsian ? 120_000 : 500_000;
  const maxUsd = isAsian ? 350_000 : 1_800_000;
  const rawUsd = Math.round((baseTotalUsd * mult) / 10_000) * 10_000;
  const suggestedTotalUsd = Math.max(minUsd, Math.min(maxUsd, rawUsd));
  const suggestedSigningBonusUsd = Math.round((suggestedTotalUsd * 0.2) / 10_000) * 10_000;
  const suggestedSalaryUsd = Math.max(50_000, suggestedTotalUsd - suggestedSigningBonusUsd);

  return {
    playerId: player.id,
    targetSeason,
    alreadyRenewedForTarget,
    suggestedTotalUsd,
    suggestedSalaryUsd,
    suggestedSigningBonusUsd,
    upfrontKrwBillion: toKrwBillionFromUsd(suggestedSigningBonusUsd),
    totalKrwBillion: toKrwBillionFromUsd(suggestedTotalUsd),
    adjustmentLabel,
    evaluation,
  };
}

function getTeamRetiredNumbersList(career: CareerSave, teamId: TeamId): number[] {
  const base = REAL_KBO_RETIRED_NUMBERS[teamId] ?? [];
  const dynamic = (career.retirementCeremonies ?? [])
    .filter((c) => c.teamId === teamId && c.numberRetired && typeof c.uniformNumber === 'number')
    .map((c) => c.uniformNumber as number);
  const hist = (career.leagueHistory?.retiredNumbers ?? [])
    .filter((r) => r.teamId === teamId)
    .map((r) => r.number);
  return Array.from(new Set([...base, ...dynamic, ...hist]));
}

function spawnAiReplacementForeignPlayerInPlace(
  career: CareerSave,
  teamId: TeamId,
  departed: Player,
  nextSeasonNum: number,
  dateStr: string,
  rng: SeededRng,
  reasonLabel: string
): Player {
  const fromUlsan = trySignUlsanForeignerForAiClubInPlace(career, teamId, departed, nextSeasonNum, dateStr);
  if (fromUlsan) return fromUlsan;

  const isP = departed.role === '투수';
  const isAsian = departed.category === '아시아쿼터';
  const repId = `ai-for-rep-${nextSeasonNum}-${teamId}-${departed.id.slice(-4)}-${rng.int(100, 999)}`;
  const usedPortraits = collectUsedVirtualPortraitUrls(career.players, career.virtualForeignMarket);
  const repCategory: '외국인' | '아시아쿼터' = isAsian ? '아시아쿼터' : '외국인';
  const repNat = pickNationalityWithAvailablePortrait(repCategory, usedPortraits, `${repId}::nat`);

  const firstPoolByNat: Record<string, string[]> = {
    일본: ['다카하시', '사토', '야마모토', '와타나베', '스즈키', '나카무라', '고바야시'],
    대만: ['천', '린', '왕', '우', '장', '리', '황'],
    호주: ['매튜', '리암', '잭', '올리버', '루크', '네이선', '샘'],
    미국: ['에릭', '카일', '브랜든', '드류', '타일러', '로건', '제이크', '코디'],
    도미니카: ['호세', '라울', '카를로스', '후안', '페드로', '미겔', '라파엘'],
    베네수엘라: ['루이스', '디에고', '안드레스', '오스왈도', '에두아르도', '헤수스'],
    쿠바: ['요안', '호르헤', '알렉시스', '아롤디스', '율리에스키', '기예르모'],
  };
  const lastPoolByNat: Record<string, string[]> = {
    일본: ['유키', '렌', '다이키', '하루토', '신지', '켄토', '류세이'],
    대만: ['즈웨이', '위하오', '전하오', '보성', '관위', '청안', '카이원'],
    호주: ['콜린스', '터너', '워커', '미첼', '캠벨', '파커', '헌터'],
    미국: ['페디', '켈리', '모건', '해밀턴', '밀러', '베넷', '스콧', '폰세'],
    도미니카: ['산체스', '__removed_real_name__', '__removed_real_name__', '발데스', '크루즈', '산타나', '메디나'],
    베네수엘라: ['바르가스', '카브레라', '몬테로', '토레스', '페레스', '수아레스'],
    쿠바: ['가르시아', '로페스', '디아스', '__removed_real_name__', '고메스', '솔레르'],
  };
  const firstPool = firstPoolByNat[repNat] ?? firstPoolByNat['미국'];
  const lastPool = lastPoolByNat[repNat] ?? lastPoolByNat['미국'];

  const existingNames = new Set(Object.values(career.players).map((pl) => pl.name));
  const sep = repNat === '대만' ? '' : ' ';
  let repName = `${rng.pick(firstPool)}${sep}${rng.pick(lastPool)}`;
  for (let i = 0; i < 8 && existingNames.has(repName); i++) {
    repName = `${rng.pick(firstPool)}${sep}${rng.pick(lastPool)}`;
  }

  const repAbil = isAsian ? rng.int(72, 78) : rng.int(75, 82);
  const totalUsd = isAsian ? 200_000 : 1_000_000;
  const bonusUsd = isAsian ? 40_000 : 150_000;
  const salaryUsd = totalUsd - bonusUsd;
  const repPortraitUrl = allocateUniqueVirtualForeignPortraitUrl(
    repNat,
    repCategory,
    usedPortraits,
    `${repId}::${repName}`
  );
  const prevClubByNat: Record<string, string> = {
    일본: 'NPB 퍼시픽리그 1군',
    대만: 'CPBL 중화프로야구 1군',
    호주: 'ABL 호주프로야구 1군',
    미국: 'MLB 40인 · AAA 트리플A',
    도미니카: 'MLB 40인 · LIDOM 윈터리그',
    베네수엘라: 'MLB 40인 · LVBP 윈터리그',
    쿠바: 'MLB 40인 · AAA 트리플A',
  };

  const repAge = rng.int(26, 31);
  const repBirthYear = nextSeasonNum - repAge;
  const repBirthMonth = String(rng.int(1, 12)).padStart(2, '0');
  const repBirthDay = String(rng.int(1, 28)).padStart(2, '0');
  const cur1stAiFor = Object.values(career.players).filter(
    (pl) => pl.teamId === teamId && pl.rosterTier === '1군'
  );
  const { maxRegistered: aiForMaxReg, maxGameDayActive: aiForMaxAct } = getKboFirstTeamLimits(career);
  const aiForCan1st = cur1stAiFor.length < aiForMaxReg;
  const aiForCanAct =
    aiForCan1st && cur1stAiFor.filter((pl) => pl.gameDayActive).length < aiForMaxAct;

  const repPlayer: Player = {
    id: repId,
    originType: 'virtual',
    name: repName,
    teamId,
    category: departed.category,
    nationality: repNat,
    licensedPhotoUrl: repPortraitUrl,
    previousLeagueClub: prevClubByNat[repNat] ?? (isAsian ? 'NPB 퍼시픽리그 1군' : 'MLB 40인 · AAA 트리플A'),
    role: departed.role,
    position: departed.position,
    pitchRole: isP ? (departed.position === 'SP' ? '선발' : '중간') : undefined,
    age: repAge,
    birthYear: repBirthYear,
    birthDate: `${repBirthYear}-${repBirthMonth}-${repBirthDay}`,
    ability: repAbil,
    potential: Math.min(86, repAbil + rng.int(2, 5)),
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier: aiForCan1st ? '1군' : '2군',
    gameDayActive: aiForCanAct,
    uniformNumber: allocateTeamUniformNumber(
      career.players,
      teamId,
      false,
      undefined,
      getTeamRetiredNumbersList(career, teamId)
    ),
    contract: {
      status: '확정',
      currency: 'USD',
      years: 1,
      yearsRemaining: 1,
      startSeason: nextSeasonNum,
      endSeason: nextSeasonNum,
      annualSalary: salaryUsd,
      signingBonus: bonusUsd,
      totalValue: totalUsd,
      note: `${nextSeasonNum} ${reasonLabel} ($${(totalUsd / 1_000_000).toFixed(2)}M)`,
    },
    injury: null,
    morale: '만족',
    trainingFocus: isP ? '구위' : '타격',
    serviceYears: 0,
    clubTenureSeasons: 1,
    acquiredSeason: nextSeasonNum,
    acquisitionInfo: {
      type: departed.category === '아시아쿼터' ? '아시아쿼터' : '외국인',
      draftYear: nextSeasonNum,
      label: `${nextSeasonNum}년 ${departed.category} 영입 (${repNat})`,
    },
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
    postseasonStats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
    kboAdaptation: rng.int(65, 82),
  };
  ensurePlayerRichMetadata(repPlayer);
  ensurePlayerOotpRatingsInPlace(repPlayer);
  career.players[repId] = repPlayer;
  if (bonusUsd > 0) {
    adjustAiClubFinancesInPlace(career, teamId, -toKrwBillionFromUsd(bonusUsd));
  }

  const t = career.teams[teamId];
  if (t && repPlayer.rosterTier === '1군') {
    if (isP) {
      if (repPlayer.pitchRole === '선발' && t.rotationOrder.length < 5) t.rotationOrder.push(repId);
      else t.bullpenOrder.push(repId);
    } else if (t.lineupOrder.length < 9) {
      t.lineupOrder.push(repId);
      t.lineupPositions[repId] = repPlayer.position;
      reconcileTeamLineupPositionsInPlace(career, teamId);
    } else {
      t.benchOrder.push(repId);
    }
  }

  recordLeagueAcquisitionInPlace(
    career,
    {
      dedupeKey: `foreign-ai-rep-${nextSeasonNum}-${teamId}-${repId}`,
      season: nextSeasonNum,
      date: dateStr,
      category: '외국인·아시아쿼터',
      playerId: repId,
      playerName: repName,
      position: repPlayer.position,
      previousTeamLabel: repPlayer.previousLeagueClub || '해외 리그',
      acquiringTeamId: teamId,
      contractAmountLabel: `$${totalUsd.toLocaleString()}`,
      note: `${departed.name} 대체 영입 (${reasonLabel})`,
    },
    { pushNewsAlert: false }
  );

  return repPlayer;
}

function scoreForeignExportCandidate(p: Player, finishedSeason?: number): number {
  let perfBonus = 0;
  if (p.role === '투수') {
    const pm = resolveForeignPitcherMetrics(p, finishedSeason);
    const era = pm.era ?? 4.5;
    perfBonus =
      Math.max(0, 4.2 - era) * 14 +
      Math.min(180, pm.ip) * 0.08 +
      pm.so * 0.05 +
      pm.saves * 0.35;
  } else {
    const bm = resolveForeignBatterMetrics(p, finishedSeason);
    const ops = bm.ops ?? 0.72;
    perfBonus = Math.max(0, ops - 0.72) * 85 + bm.hr * 0.45;
  }
  return (
    p.ability * 1.2 +
    perfBonus +
    Math.max(0, 35 - p.age) * 2.5 +
    (p.category === '외국인' ? 4 : 0)
  );
}

/**
 * KBO에서 활약이 좋은 외국인·아시아쿼터 선수 MLB(메이저/마이너) 및 NPB 1군 역수출 처리 (전 구단 대상, 중복 실행 안전)
 * - 최정상급 활약: MLB 메이저리그 보장 계약(1~3년) 또는 NPB 1군 대형 계약(1~2년)
 * - 우수 활약 (외국인·아시아쿼터): NPB 1군 보장 계약 또는 MLB 마이너리그 계약(스프링캠프 초청)
 * - 오프시즌 진입 시 1회 실행되며, 이미 차기 시즌 재계약이 확정된 선수는 보호
 * - 사용자 구단 선수는 슬롯이 비어 오프시즌 동안 신규 외국인·아시아쿼터 영입 가능
 * - AI 구단 선수는 이탈 후 차기 시즌 동일 슬롯 대체 선수 자동 보강
 */
/** NPB 진출 선호 국적 (일본·대만) */
export function isNpbAffinityNationality(nationality?: string | null): boolean {
  return nationality === '일본' || nationality === '대만';
}

export function pickOverseasDestination(
  p: Player,
  tierHint: '메이저계약' | '마이너계약',
  rng: SeededRng,
  seasonBalance?: {
    totalExports: number;
    npbCount: number;
    mlbMajorCount: number;
    mlbMinorCount: number;
  }
): {
  targetLeague: 'MLB' | 'NPB';
  contractTier: '메이저계약' | '마이너계약' | 'NPB계약';
  clubName: string;
  years: number;
  usdMillions: number;
} {
  const isAsian = p.category === '아시아쿼터';
  const isMajorHint = tierHint === '메이저계약';
  // [패치 2026.12.17-1] 일본·대만 선수는 가까운 NPB 진출 비중을 크게 높임 (아시아쿼터·정규 외국인 모두)
  const npbAffinity = isNpbAffinityNationality(p.nationality);

  // 리그 균형 확률: 정규 외국인은 MLB 메이저·마이너리그 중심 + NPB 병행, 아시아쿼터도 MLB/마이너 도전과 NPB 균형 배분
  let npbChance = 0.25;
  if (npbAffinity) {
    if (p.nationality === '일본') {
      npbChance = isMajorHint ? 0.75 : 0.85;
    } else {
      npbChance = isMajorHint ? 0.65 : 0.78;
    }
  } else if (isAsian) {
    npbChance = isMajorHint ? 0.35 : 0.45;
  } else {
    // 정규 외국인: 최정상급은 MLB 메이저(80%) vs NPB 대형(20%), 상위권은 MLB 마이너(66%) vs NPB 1군(34%)
    npbChance = isMajorHint ? 0.2 : 0.34;
  }

  // 단일 시즌 NPB 쏠림 방지 (다수 역수출 시 전체의 절반 이하로 상한 제한, MLB 메이저·마이너·NPB 골고루 분배)
  // (기존 균형 규칙 유지: 일본·대만 선수도 시즌 상한은 동일 적용, 추가 감쇠만 면제)
  if (seasonBalance && seasonBalance.totalExports >= 2) {
    const maxSeasonNpb = Math.max(1, Math.floor(seasonBalance.totalExports / 2));
    if (seasonBalance.npbCount >= maxSeasonNpb) {
      npbChance = 0;
    } else if (!npbAffinity && !isMajorHint && seasonBalance.npbCount >= 1 && seasonBalance.mlbMinorCount === 0) {
      npbChance *= 0.45;
    }
  }

  const goNpb = rng.next() < npbChance;
  if (goNpb) {
    const npbClub = rng.pick(NPB_CLUBS);
    const years = isMajorHint ? (p.age <= 32 ? rng.int(1, 2) : 1) : rng.next() < 0.35 && p.age <= 31 ? 2 : 1;
    const annualUsd = isAsian
      ? isMajorHint
        ? Math.max(1.2, Math.min(2.6, 1.3 + Math.max(0, p.ability - 75) * 0.1 + rng.next() * 0.55))
        : Math.max(0.6, Math.min(1.6, 0.7 + Math.max(0, p.ability - 72) * 0.08 + rng.next() * 0.4))
      : isMajorHint
      ? Math.max(1.8, Math.min(3.5, 2.0 + Math.max(0, p.ability - 78) * 0.14 + rng.next() * 0.6))
      : Math.max(1.1, Math.min(2.3, 1.15 + Math.max(0, p.ability - 75) * 0.1 + rng.next() * 0.45));
    const usdMillions = Number(Math.max(0.6, Math.min(7.0, annualUsd * years)).toFixed(1));
    return {
      targetLeague: 'NPB',
      contractTier: 'NPB계약',
      clubName: npbClub,
      years,
      usdMillions,
    };
  }

  const mlbClub = rng.pick(MLB_CLUBS);
  const mlbYears = isMajorHint ? (p.age <= 29 ? rng.int(2, 3) : p.age <= 32 ? rng.int(1, 2) : 1) : 1;
  const mlbUsdMillions = isMajorHint
    ? Number(
        Math.max(
          3.5,
          Math.min(
            26,
            Math.max(3.2, Math.min(9.2, (p.ability - 70) * 0.42 + (p.age <= 29 ? 1.4 : 0.4) + rng.next() * 1.6)) *
              mlbYears
          )
        ).toFixed(1)
      )
    : Number(
        Math.max(0.8, Math.min(2.2, 0.85 + Math.max(0, p.ability - 73) * 0.08 + rng.next() * 0.45)).toFixed(1)
      );
  return {
    targetLeague: 'MLB',
    contractTier: isMajorHint ? '메이저계약' : '마이너계약',
    clubName: mlbClub,
    years: mlbYears,
    usdMillions: mlbUsdMillions,
  };
}

export function processForeignPlayersMlbExportInPlace(
  career: CareerSave,
  rng: SeededRng,
  options?: { dateStr?: string; nextSeasonNum?: number }
): { exportedSummaries: string[]; exportedUserNames: string[] } {
  const isRolledOverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  const nextSeasonNum =
    options?.nextSeasonNum ??
    (isRolledOverOffseason
      ? career.season
      : career.phase === 'OFFSEASON'
        ? career.season + 1
        : career.season);
  const dateStr = options?.dateStr ?? `${nextSeasonNum - 1}-12-08`;
  const exportedSummaries: string[] = [];
  const exportedUserNames: string[] = [];

  if (career.foreignMlbExportProcessedSeason === nextSeasonNum) {
    return { exportedSummaries, exportedUserNames };
  }
  career.foreignMlbExportProcessedSeason = nextSeasonNum;

  // 현실적인 KBO 외국인·아시아쿼터 MLB·NPB 역수출 상한:
  // - 정규 외국인 최대 4명 (메이저/NPB대형 최대 3명 · 마이너/NPB1군 최대 2명)
  // - 아시아쿼터 별도 최대 2명 (시즌 활약 시 NPB 1군·MLB 진출 보장)
  // - 리그 전체 합계 연간 최대 5명
  const MAX_LEAGUE_FOREIGN_MAJOR_EXPORTS = 3;
  const MAX_LEAGUE_FOREIGN_MINOR_EXPORTS = 2;
  const MAX_LEAGUE_REGULAR_FOREIGN_EXPORTS = 4;
  const MAX_LEAGUE_ASIAN_QUOTA_EXPORTS = 2;
  const MAX_LEAGUE_TOTAL_OVERSEAS_EXPORTS = 5;
  const finishedSeasonNum = nextSeasonNum - 1;
  settleEarlyForeignRenewalsInPlace(career, nextSeasonNum);

  // 같은 오프시즌(기존 세이브 포함)에 이미 MLB·NPB 역수출된 인원을 합산해 상한 준수
  const alreadyExportedCount = (career.newsFeed ?? []).filter(
    (n) =>
      n.season === nextSeasonNum &&
      (n.id.startsWith(`news-for-mlb-${nextSeasonNum}-`) ||
        n.id.startsWith(`news-for-milb-${nextSeasonNum}-`) ||
        n.id.startsWith(`news-for-npb-${nextSeasonNum}-`))
  ).length;
  let remainingTotalSlots = Math.max(0, MAX_LEAGUE_TOTAL_OVERSEAS_EXPORTS - alreadyExportedCount);
  if (remainingTotalSlots <= 0) {
    return { exportedSummaries, exportedUserNames };
  }

  const eligiblePool = Object.values(career.players)
    .filter((p) => {
      if (
        p.rosterTier === '은퇴' ||
        p.rosterTier === '해외이적' ||
        p.rosterTier === '제외후보' ||
        p.rosterTier === 'FA'
      ) {
        return false;
      }
      if (p.category !== '외국인' && p.category !== '아시아쿼터') return false;
      // 이미 차기 시즌 재계약이 확정된 선수는 이탈시키지 않음
      if (p.contract.status === '확정' && (p.contract.endSeason ?? 0) >= nextSeasonNum) {
        return false;
      }
      const ev = evaluateForeignPlayerSeasonOutcome(p, { finishedSeason: finishedSeasonNum });
      return ev.qualifiedForMlb || Boolean(ev.qualifiedForNpb);
    })
    .map((p) => ({
      player: p,
      ev: evaluateForeignPlayerSeasonOutcome(p, { finishedSeason: finishedSeasonNum }),
      score: scoreForeignExportCandidate(p, finishedSeasonNum),
    }))
    .sort((a, b) => b.score - a.score);

  const regularEligible = eligiblePool.filter((c) => c.player.category === '외국인');
  const asianEligible = eligiblePool.filter((c) => c.player.category === '아시아쿼터');

  const majorPool = regularEligible.filter((c) => c.ev.qualifiedForMlbMajor);
  const minorPool = regularEligible.filter((c) => !c.ev.qualifiedForMlbMajor);

  const selectedExports: Array<{
    player: Player;
    ev: ForeignSeasonEvaluation;
    tierHint: '메이저계약' | '마이너계약';
  }> = [];

  let regularAdded = 0;
  let majorAdded = 0;
  const overflowMajorToMinor: typeof majorPool = [];
  for (const c of majorPool) {
    if (remainingTotalSlots <= 0 || regularAdded >= MAX_LEAGUE_REGULAR_FOREIGN_EXPORTS) break;
    if (majorAdded < MAX_LEAGUE_FOREIGN_MAJOR_EXPORTS) {
      selectedExports.push({ player: c.player, ev: c.ev, tierHint: '메이저계약' });
      majorAdded++;
      regularAdded++;
      remainingTotalSlots--;
    } else {
      overflowMajorToMinor.push(c);
    }
  }

  let minorAdded = 0;
  for (const c of [...overflowMajorToMinor, ...minorPool]) {
    if (
      remainingTotalSlots <= 0 ||
      regularAdded >= MAX_LEAGUE_REGULAR_FOREIGN_EXPORTS ||
      minorAdded >= MAX_LEAGUE_FOREIGN_MINOR_EXPORTS
    ) {
      break;
    }
    const p = c.player;
    const isOverflowMajor = c.ev.qualifiedForMlbMajor;
    const baseProb = isOverflowMajor ? 0.75 : 0.56;
    const ageAdj = p.age <= 29 ? 0.14 : p.age <= 31 ? 0.06 : p.age >= 34 ? -0.1 : 0;
    const abilAdj = p.ability >= 84 ? 0.1 : p.ability >= 80 ? 0.05 : p.ability <= 75 ? -0.05 : 0;
    const acceptProb = Math.max(0.28, Math.min(0.86, baseProb + ageAdj + abilAdj));
    if (rng.next() <= acceptProb) {
      selectedExports.push({ player: p, ev: c.ev, tierHint: '마이너계약' });
      minorAdded++;
      regularAdded++;
      remainingTotalSlots--;
    }
  }

  // 아시아쿼터 우수 활약 선수 NPB·MLB 역수출 선발 (최대 2명)
  let asianAdded = 0;
  for (const c of asianEligible) {
    if (remainingTotalSlots <= 0 || asianAdded >= MAX_LEAGUE_ASIAN_QUOTA_EXPORTS) break;
    const p = c.player;
    const isMajorTier = c.ev.qualifiedForMlbMajor;
    if (isMajorTier) {
      selectedExports.push({ player: p, ev: c.ev, tierHint: '메이저계약' });
      asianAdded++;
      remainingTotalSlots--;
      continue;
    }
    const baseProb = p.nationality === '일본' ? 0.68 : 0.58;
    const ageAdj = p.age <= 29 ? 0.12 : p.age <= 31 ? 0.05 : p.age >= 34 ? -0.1 : 0;
    const abilAdj = p.ability >= 80 ? 0.1 : p.ability >= 76 ? 0.05 : -0.04;
    const acceptProb = Math.max(0.35, Math.min(0.88, baseProb + ageAdj + abilAdj));
    if (rng.next() <= acceptProb) {
      selectedExports.push({ player: p, ev: c.ev, tierHint: '마이너계약' });
      asianAdded++;
      remainingTotalSlots--;
    }
  }

  const seasonBalance = {
    totalExports: selectedExports.length,
    npbCount: 0,
    mlbMajorCount: 0,
    mlbMinorCount: 0,
  };

  for (const { player: p, ev, tierHint } of selectedExports) {
    ensurePlayerRichMetadata(p);
    const originTeamId = p.teamId;
    const dest = pickOverseasDestination(p, tierHint, rng, seasonBalance);
    const { targetLeague, contractTier, clubName, years, usdMillions } = dest;
    if (targetLeague === 'NPB') seasonBalance.npbCount += 1;
    else if (contractTier === '메이저계약') seasonBalance.mlbMajorCount += 1;
    else seasonBalance.mlbMinorCount += 1;
    const isNpb = targetLeague === 'NPB';
    const isMajor = contractTier === '메이저계약';
    const isAsian = p.category === '아시아쿼터';
    const catLabel = isAsian ? '아시아쿼터' : '외국인';
    const exportRoute: '외국인역수출' | '아시아쿼터역수출' = isAsian
      ? '아시아쿼터역수출'
      : '외국인역수출';

    p.formerTeamId = originTeamId;
    p.rosterTier = '해외이적';
    p.uniformNumber = undefined;
    p.contract = {
      ...p.contract,
      status: '만료',
      yearsRemaining: 0,
      note: isNpb
        ? `${nextSeasonNum - 1} KBO 맹활약 후 NPB ${clubName} 1군 진출 (${years}년 $${usdMillions}M)`
        : isMajor
        ? `${nextSeasonNum - 1} KBO 맹활약 후 ${clubName} MLB 메이저 계약 (${years}년 $${usdMillions}M)`
        : `${nextSeasonNum - 1} KBO 호활약 후 ${clubName} 마이너리그 계약 (스프링캠프 초청 · 빅리그 승격 시 $${usdMillions}M)`,
    };

    const t = career.teams[originTeamId];
    const wasInLineup = Boolean(t?.lineupOrder.includes(p.id));
    detachDepartedPlayerFromClubInPlace(career, p, originTeamId);
    resetPlayerDissatisfactionOnTransferInPlace(career, p, '방출');
    if (t && wasInLineup && t.lineupOrder.length < 9) {
      reconcileTeamLineupPositionsInPlace(career, originTeamId);
    }

    recordMlbExportPlayer(
      career,
      p,
      clubName,
      years,
      usdMillions,
      dateStr,
      exportRoute,
      contractTier,
      nextSeasonNum,
      targetLeague
    );
    exportedSummaries.push(
      isNpb
        ? `${p.name}(${KBO_TEAMS[originTeamId].shortName}→${clubName} NPB ${years}년 $${usdMillions}M)`
        : isMajor
        ? `${p.name}(${KBO_TEAMS[originTeamId].shortName}→${clubName} MLB ${years}년 $${usdMillions}M)`
        : `${p.name}(${KBO_TEAMS[originTeamId].shortName}→${clubName} 마이너 계약)`
    );

    if (!career.newsFeed) career.newsFeed = [];
    const newsId = isNpb
      ? `news-for-npb-${nextSeasonNum}-${p.id}`
      : isMajor
      ? `news-for-mlb-${nextSeasonNum}-${p.id}`
      : `news-for-milb-${nextSeasonNum}-${p.id}`;
    const headline = isNpb
      ? `[${catLabel} NPB 진출] ${KBO_TEAMS[originTeamId].shortName} ${p.name}, 일본 ${clubName}와 ${years}년 $${usdMillions}M 계약!`
      : isMajor
      ? `[${catLabel} MLB 메이저 계약] ${KBO_TEAMS[originTeamId].shortName} ${p.name}, ${clubName}와 ${years}년 $${usdMillions}M 계약!`
      : `[${catLabel} 마이너리그 계약] ${KBO_TEAMS[originTeamId].shortName} ${p.name}, ${clubName}와 마이너리그 계약(스프링캠프 초청)!`;
    const body = isNpb
      ? `KBO에서 빼어난 성적(${ev.statSummary})을 남긴 ${catLabel} ${p.name}(${p.position})이 일본 프로야구 구단들의 적극적인 영입전 끝에 NPB ${clubName}와 ${years}년 총액 $${usdMillions}M 1군 계약을 체결하며 일본 무대로 향했습니다.`
      : isMajor
      ? `KBO에서 압도적 성적(${ev.statSummary})을 남긴 ${catLabel} ${p.name}(${p.position})이 메이저리그 구단들의 러브콜 끝에 ${clubName}와 ${years}년 총액 $${usdMillions}M 메이저 보장 계약을 맺고 MLB에 진출했습니다.`
      : `KBO에서 인상적인 활약(${ev.statSummary})을 펼친 ${catLabel} ${p.name}(${p.position})이 빅리그 도전을 선택하며 ${clubName}와 스프링캠프 초청권이 포함된 마이너리그 계약(AAA 시작 · 빅리그 승격 시 연봉 $${usdMillions}M 스플릿)을 체결했습니다.`;

    if (!career.newsFeed.some((n) => n.id === newsId || n.headline === headline)) {
      career.newsFeed.unshift({
        id: newsId,
        season: nextSeasonNum,
        date: dateStr,
        category: 'MLB소식',
        headline,
        body,
        teamId: originTeamId,
        isHighlight: true,
      });
    }

    if (originTeamId === career.playerTeamId) {
      exportedUserNames.push(
        isNpb
          ? `${p.name}→${clubName}(NPB)`
          : isMajor
          ? `${p.name}→${clubName}(MLB)`
          : `${p.name}→${clubName}(마이너)`
      );
      career.transactionLogs.unshift({
        id: isNpb
          ? `tx-for-npb-${nextSeasonNum}-${p.id}`
          : isMajor
          ? `tx-for-mlb-${nextSeasonNum}-${p.id}`
          : `tx-for-milb-${nextSeasonNum}-${p.id}`,
        date: dateStr,
        type: '포스팅',
        teamId: originTeamId,
        summary: isNpb
          ? `[${catLabel} NPB 진출] ${p.name} → ${clubName} (NPB ${years}년 $${usdMillions}M)`
          : isMajor
          ? `[${catLabel} MLB 메이저 계약] ${p.name} → ${clubName} (${years}년 $${usdMillions}M)`
          : `[${catLabel} 마이너리그 계약] ${p.name} → ${clubName} (마이너 AAA · 스프링캠프 초청 · 승격 시 $${usdMillions}M)`,
        detail: isNpb
          ? `시즌 호활약(${ev.statSummary})으로 NPB 1군 진출 확정 — 빈 ${catLabel} 슬롯 신규 영입 필요`
          : isMajor
          ? `시즌 압도적 활약(${ev.statSummary})으로 MLB 메이저 역수출 확정 — 빈 ${catLabel} 슬롯 신규 영입 필요`
          : `시즌 우수 활약(${ev.statSummary})으로 MLB 마이너리그(초청선수) 계약 이탈 — 빈 ${catLabel} 슬롯 신규 영입 필요`,
      });
    } else {
      spawnAiReplacementForeignPlayerInPlace(
        career,
        originTeamId,
        p,
        nextSeasonNum,
        dateStr,
        rng,
        isNpb
          ? `${catLabel} NPB 이탈 대체 영입`
          : isMajor
          ? `${catLabel} MLB 이탈 대체 영입`
          : `${catLabel} 마이너리그 이탈 대체 영입`
      );
    }
  }

  return { exportedSummaries, exportedUserNames };
}

/**
 * AI 9개 구단의 오프시즌 외국인·아시아쿼터 계약 유지(재계약) vs 계약 해지(교체) 자동 처리
 */
export function processAiClubsOffseasonForeignDecisionsInPlace(
  career: CareerSave,
  rng: SeededRng,
  options?: { dateStr?: string; nextSeasonNum?: number }
): { mlbExports: string[]; renewedCount: number; replacedCount: number; logs: string[] } {
  const isRolledOverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  const nextSeasonNum =
    options?.nextSeasonNum ??
    (isRolledOverOffseason ? career.season : career.season + 1);
  const dateStr = options?.dateStr ?? `${nextSeasonNum - 1}-12-10`;
  const logs: string[] = [];

  // 1) 정상급 외국인·아시아쿼터 먼저 MLB·NPB 자동 역수출
  const mlbRes = processForeignPlayersMlbExportInPlace(career, rng, { dateStr, nextSeasonNum });
  for (const s of mlbRes.exportedSummaries) {
    logs.push(`외국인·아시아쿼터 해외 역수출: ${s}`);
  }

  let renewedCount = 0;
  let replacedCount = 0;

  // 2) 잔류 외국인 중 부진 선수는 계약 해지(교체) 또는 할인 유지, 준수 선수는 재계약(계약 유지)
  for (const p of Object.values(career.players)) {
    if (p.teamId === career.playerTeamId) continue;
    if (p.category !== '외국인' && p.category !== '아시아쿼터') continue;
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보'
    ) {
      continue;
    }
    if ((p.contract.endSeason ?? 0) >= nextSeasonNum && p.contract.status === '확정') {
      continue; // 이미 차기 시즌 계약 확정됨 (신규 대체 선수 포함)
    }

    const ev = evaluateForeignPlayerSeasonOutcome(p, { finishedSeason: nextSeasonNum - 1 });
    const quote = quoteForeignPlayerRenewal(career, p, {
      finishedSeason: nextSeasonNum - 1,
      targetSeason: nextSeasonNum,
    });
    const shouldReplace =
      ev.tier === '부진_교체검토'
        ? rng.next() < 0.75
        : p.age >= 35
        ? rng.next() < 0.38
        : rng.next() < 0.12;

    if (shouldReplace) {
      const originTeamId = p.teamId;
      p.formerTeamId = originTeamId;
      p.rosterTier = '제외후보';
      p.gameDayActive = false;
      p.uniformNumber = undefined;
      p.contract = {
        ...p.contract,
        status: '만료',
        yearsRemaining: 0,
        note: `${nextSeasonNum} 재계약 포기 (계약 해지 · ${ev.statSummary})`,
      };
      detachDepartedPlayerFromClubInPlace(career, p, originTeamId);
      resetPlayerDissatisfactionOnTransferInPlace(career, p, '방출');
      const rep = spawnAiReplacementForeignPlayerInPlace(
        career,
        originTeamId,
        p,
        nextSeasonNum,
        dateStr,
        rng,
        '부진 외국인 교체 영입'
      );
      replacedCount++;
      logs.push(`${KBO_TEAMS[originTeamId].shortName} 외국인 교체: ${p.name} 계약 해지 → ${rep.name}`);
      if (!career.newsFeed) career.newsFeed = [];
      career.newsFeed.unshift({
        id: `news-ai-for-cut-${nextSeasonNum}-${p.id}`,
        season: nextSeasonNum,
        date: dateStr,
        category: '이적·계약',
        headline: `[외국인 계약 해지 · 교체] ${KBO_TEAMS[originTeamId].shortName}, ${p.name} 재계약 포기 → ${rep.name} 영입`,
        body: `${KBO_TEAMS[originTeamId].name}가 ${p.name}(${ev.statSummary})과의 계약을 해지하고 새 ${p.category} ${rep.name}(${rep.position} · OVR ${rep.ability})을 영입했습니다.`,
        teamId: originTeamId,
      });
    } else {
      // 계약 유지 (재계약)
      p.contract = {
        ...p.contract,
        status: '확정',
        currency: 'USD',
        years: 1,
        yearsRemaining: 1,
        startSeason: nextSeasonNum,
        endSeason: nextSeasonNum,
        annualSalary: quote.suggestedSalaryUsd,
        signingBonus: quote.suggestedSigningBonusUsd,
        totalValue: quote.suggestedTotalUsd,
        note: `${nextSeasonNum} ${p.category} 재계약 (${quote.adjustmentLabel})`,
      };
      p.kboAdaptation = Math.min(100, (p.kboAdaptation ?? 78) + 4);
      if (quote.suggestedSigningBonusUsd > 0) {
        adjustAiClubFinancesInPlace(career, p.teamId, -toKrwBillionFromUsd(quote.suggestedSigningBonusUsd));
      }
      renewedCount++;
      if (ev.tier === '부진_교체검토') {
        logs.push(
          `${KBO_TEAMS[p.teamId].shortName} ${p.name} 할인 재계약 ($${(quote.suggestedTotalUsd / 1_000_000).toFixed(2)}M)`
        );
      }
    }
  }

  return { mlbExports: mlbRes.exportedSummaries, renewedCount, replacedCount, logs };
}

/**
 * 새 시즌 개막 전 AI 9개 구단의 외국인(정확히 3명: 투수 최대 2명 + 타자 최소 1명) 및 아시아쿼터(정확히 1명) 정원 정합성 보정
 */
export function reconcileAiForeignSlotsInPlace(
  career: CareerSave,
  rng: SeededRng,
  nextSeasonNum: number,
  dateStr: string
): void {
  const isActiveForeign = (p: Player, tid: TeamId, cat: '외국인' | '아시아쿼터'): boolean =>
    p.teamId === tid &&
    p.category === cat &&
    p.rosterTier !== '은퇴' &&
    p.rosterTier !== '해외이적' &&
    p.rosterTier !== '제외후보' &&
    p.rosterTier !== 'FA';

  const makeTemplateDeparted = (
    tid: TeamId,
    cat: '외국인' | '아시아쿼터',
    role: '투수' | '타자',
    pos: Position
  ): Player => ({
    id: `tpl-${tid}-${cat}-${role}`,
    name: '결원 슬롯',
    teamId: tid,
    category: cat,
    role,
    position: pos,
    pitchRole: role === '투수' ? '선발' : undefined,
    age: 29,
    ability: 78,
    potential: 80,
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: -5,
    consecutiveAppearances: 0,
    rosterTier: '제외후보',
    gameDayActive: false,
    contract: {
      status: '만료',
      currency: 'USD',
      years: 1,
      yearsRemaining: 0,
      annualSalary: 600_000,
      signingBonus: 100_000,
      totalValue: 700_000,
    },
    injury: null,
    morale: '보통',
    trainingFocus: role === '투수' ? '구위' : '타격',
    serviceYears: 0,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: role === '투수' ? emptyPitcherStats(false) : emptyBatterStats(false),
    postseasonStats: role === '투수' ? emptyPitcherStats(false) : emptyBatterStats(false),
  });

  for (const tid of getActiveTeamIds(career)) {
    if (tid === career.playerTeamId) continue;
    const t = career.teams[tid];
    if (!t) continue;

    // 1) 외국인 선수 정원 3명 정합성 보정
    let foreigns = Object.values(career.players)
      .filter((p) => isActiveForeign(p, tid, '외국인'))
      .sort((a, b) => b.ability - a.ability);

    const releaseExcessForeign = (cut: Player) => {
      cut.formerTeamId = tid;
      cut.rosterTier = '제외후보';
      cut.gameDayActive = false;
      cut.uniformNumber = undefined;
      cut.contract = { ...cut.contract, status: '만료', yearsRemaining: 0 };
      detachDepartedPlayerFromClubInPlace(career, cut, tid);
      resetPlayerDissatisfactionOnTransferInPlace(career, cut, '방출');
    };

    while (foreigns.length > 3) {
      const pCount = foreigns.filter((f) => f.role === '투수').length;
      const bCount = foreigns.filter((f) => f.role === '타자').length;
      // 동일 포지션 최대 2명 규정 우선 준수: 3명 이상 초과된 포지션의 최약체부터 정리
      let cutIdx = foreigns.length - 1;
      if (pCount > 2) {
        const idxP = foreigns.map((f, i) => ({ f, i })).filter((x) => x.f.role === '투수').pop()?.i;
        if (idxP !== undefined) cutIdx = idxP;
      } else if (bCount > 2) {
        const idxB = foreigns.map((f, i) => ({ f, i })).filter((x) => x.f.role === '타자').pop()?.i;
        if (idxB !== undefined) cutIdx = idxB;
      }
      const [cut] = foreigns.splice(cutIdx, 1);
      releaseExcessForeign(cut);
    }

    // 정확히 3명이라도 동일 포지션(투수 3 또는 타자 3) 편중이면 최약체 1명 정리 후 반대 포지션 보충
    const curPitcherForeigns = foreigns.filter((f) => f.role === '투수');
    const curBatterForeigns = foreigns.filter((f) => f.role === '타자');
    if (curPitcherForeigns.length > 2) {
      const cut = curPitcherForeigns[curPitcherForeigns.length - 1];
      foreigns = foreigns.filter((f) => f.id !== cut.id);
      releaseExcessForeign(cut);
    } else if (curBatterForeigns.length > 2) {
      const cut = curBatterForeigns[curBatterForeigns.length - 1];
      foreigns = foreigns.filter((f) => f.id !== cut.id);
      releaseExcessForeign(cut);
    }

    while (foreigns.length < 3) {
      const pCount = foreigns.filter((f) => f.role === '투수').length;
      const bCount = foreigns.filter((f) => f.role === '타자').length;
      // KBO 표준 2투수 + 1타자 구성 우선
      const needBatter = bCount === 0 || pCount >= 2;
      const tpl = makeTemplateDeparted(tid, '외국인', needBatter ? '타자' : '투수', needBatter ? 'RF' : 'SP');
      const rep = spawnAiReplacementForeignPlayerInPlace(
        career,
        tid,
        tpl,
        nextSeasonNum,
        dateStr,
        rng,
        '개막 전 외국인 슬롯 보강'
      );
      foreigns.push(rep);
    }

    // 2) 아시아쿼터 정원 정합성 보정 (리그 규칙 확장 asiaQuotaLimit 반영)
    const asiaLimit = getActiveKboRuleModifiers(career).asiaQuotaLimit;
    let aqs = Object.values(career.players)
      .filter((p) => isActiveForeign(p, tid, '아시아쿼터'))
      .sort((a, b) => b.ability - a.ability);

    while (aqs.length > asiaLimit) {
      const cut = aqs.pop()!;
      cut.formerTeamId = tid;
      cut.rosterTier = '제외후보';
      cut.gameDayActive = false;
      cut.uniformNumber = undefined;
      cut.contract = { ...cut.contract, status: '만료', yearsRemaining: 0 };
      detachDepartedPlayerFromClubInPlace(career, cut, tid);
      resetPlayerDissatisfactionOnTransferInPlace(career, cut, '방출');
    }

    while (aqs.length < asiaLimit) {
      const tpl = makeTemplateDeparted(tid, '아시아쿼터', '투수', 'SP');
      const spawned = spawnAiReplacementForeignPlayerInPlace(
        career,
        tid,
        tpl,
        nextSeasonNum,
        dateStr,
        rng,
        '개막 전 아시아쿼터 보강'
      );
      aqs.push(spawned);
    }
  }
}

/**
 * 시즌 중 미리 재계약한 외국인·아시아쿼터의 총액을 최종 시즌 성적으로 재산정 (인상만 적용, 1회).
 */
export function settleEarlyForeignRenewalsInPlace(career: CareerSave, nextSeasonNum: number): void {
  for (const p of Object.values(career.players)) {
    const baseUsd = p.contract.earlyRenewalBaseUsd;
    if (baseUsd === undefined || p.contract.startSeason !== nextSeasonNum) continue;
    p.contract.earlyRenewalBaseUsd = undefined;
    if (p.category === '국내' || p.contract.status !== '확정') continue;
    const finalQuote = quoteForeignPlayerRenewal(
      career,
      { ...p, contract: { ...p.contract, totalValue: baseUsd, years: 1 } },
      { finishedSeason: nextSeasonNum - 1, targetSeason: nextSeasonNum }
    );
    const raise = finalQuote.suggestedTotalUsd - p.contract.totalValue;
    if (raise <= 0) continue;
    const before = p.contract.totalValue;
    p.contract.totalValue = finalQuote.suggestedTotalUsd;
    p.contract.annualSalary += raise;
    p.contract.note = `${nextSeasonNum} ${p.category} 계약 유지 (최종 성적 반영 ${finalQuote.adjustmentLabel} · $${p.contract.totalValue.toLocaleString()})`;
    if (p.teamId !== career.playerTeamId) continue;
    const dateStr = getCurrentCareerDate(career).isoDate;
    const summary = `[외국인 총액 재산정] ${p.name} ${nextSeasonNum}시즌 $${before.toLocaleString()} → $${p.contract.totalValue.toLocaleString()} (${finalQuote.evaluation.statSummary})`;
    career.transactionLogs.unshift({
      id: `tx-for-settle-${nextSeasonNum}-${p.id}`,
      date: dateStr,
      type: '계약',
      teamId: p.teamId,
      summary,
    });
    (career.newsFeed ??= []).unshift({
      id: `news-for-settle-${nextSeasonNum}-${p.id}`,
      season: nextSeasonNum,
      date: dateStr,
      category: '이적·계약',
      headline: summary,
      body: `시즌 중 미리 재계약한 ${p.name} 선수의 총액을 최종 성적에 맞춰 다시 산정했습니다. 오른 금액은 연봉에 반영됩니다.`,
      teamId: p.teamId,
    });
  }
}

/**
 * 사용자 구단 외국인·아시아쿼터 계약 유지(재계약) 체결
 * - 부진 선수라도 단장 판단에 따라 할인 조건으로 계약 유지(재계약) 가능!
 */
export function renewForeignPlayerContract(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; quote: ForeignRenewalQuote } {
  const prePlayer = career.players[playerId];
  if (!prePlayer || prePlayer.teamId !== career.playerTeamId) {
    throw new Error('재계약할 소속 외국인·아시아쿼터 선수를 찾을 수 없습니다.');
  }
  if (prePlayer.category === '국내') {
    throw new Error('외국인·아시아쿼터 선수만 외국인 계약 유지(재계약)가 가능합니다.');
  }
  if (
    prePlayer.rosterTier === '해외이적' ||
    prePlayer.rosterTier === '은퇴' ||
    prePlayer.rosterTier === '제외후보'
  ) {
    throw new Error('이미 이탈하거나 계약 해지된 선수는 재계약할 수 없습니다.');
  }
  if (prePlayer.tempForeignReplacement) {
    throw new Error(
      `${prePlayer.name} 선수는 6주 단기 부상 대체 외국인 선수입니다. 먼저 [정식 전환]을 완료한 뒤 재계약을 진행해 주세요.`
    );
  }

  const quote = quoteForeignPlayerRenewal(career, prePlayer);
  if (quote.alreadyRenewedForTarget) {
    throw new Error(`${prePlayer.name} 선수는 이미 ${quote.targetSeason}시즌 재계약이 확정되었습니다.`);
  }

  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (next) => {
    const p = next.players[playerId];
    if (!p) throw new Error('대상 선수를 찾을 수 없습니다.');

    // 구단 외국인 총액 상한 및 슬롯/포지션 한도 확인 (기존 3+1 / 신생 2027~2028 4+1 특례)
    const renewQuota = getTeamForeignQuotaLimits(
      next,
      next.playerTeamId,
      getActiveKboRuleModifiers(next).asiaQuotaLimit
    );
    if (p.category === '외국인') {
      const otherRegulars = Object.values(next.players).filter(
        (x) =>
          x.id !== p.id &&
          x.teamId === next.playerTeamId &&
          x.category === '외국인' &&
          !(Boolean(x.rehabReplacedByPlayerId) && x.rosterTier === '대기') &&
          x.rosterTier !== '제외후보' &&
          x.rosterTier !== 'FA' &&
          x.rosterTier !== '은퇴' &&
          x.rosterTier !== '해외이적'
      );
      if (otherRegulars.length >= renewQuota.maxRegular) {
        throw new Error(`일반 외국인 선수 보유 한도(최대 ${renewQuota.maxRegular}명)가 이미 가득 찼습니다.`);
      }
      const sameRoleCount = otherRegulars.filter((x) => x.role === p.role).length;
      if (sameRoleCount >= renewQuota.maxSameRole) {
        throw new Error(`일반 외국인 ${p.role} 한도(최대 ${renewQuota.maxSameRole}명)를 초과하여 재계약할 수 없습니다.`);
      }
      // KBO 규정: 기존 구단 재계약 2년차부터 연차당 +$10만 증액 (롤오버 완료 오프시즌은 이미 연차 +1 반영 상태이므로 중복 가산 방지)
      const isAlreadyRolledOver = next.offseasonRolledOverSeason === next.season;
      const targetCapSeason = isAlreadyRolledOver ? next.season : next.season + 1;
      const pEffectiveTenure = Math.max(
        1,
        getPlayerClubTenureSeasons(p) - (isAlreadyRolledOver ? 1 : 0)
      );
      const reSignBonusCap =
        otherRegulars.reduce((acc, x) => {
          const baseTenure = getPlayerClubTenureSeasons(x);
          const alreadyRenewedForNext =
            !isAlreadyRolledOver &&
            (x.contract.endSeason ?? 0) >= targetCapSeason &&
            (x.acquiredSeason ?? next.season) < targetCapSeason;
          const effTenureX = alreadyRenewedForNext ? baseTenure + 1 : baseTenure;
          return acc + Math.max(0, effTenureX - 1) * 100_000;
        }, 0) +
        pEffectiveTenure * 100_000;
      const clubForeignCapUsd = renewQuota.baseSalaryCapUsd + reSignBonusCap;
      const otherSumUsd = otherRegulars.reduce(
        (sum, x) => sum + Math.round((x.contract.totalValue || 0) / Math.max(1, x.contract.years || 1)),
        0
      );
      if (otherSumUsd + quote.suggestedTotalUsd > clubForeignCapUsd) {
        throw new Error(
          `구단 외국인 총액 상한($${clubForeignCapUsd.toLocaleString()})을 초과합니다.`
        );
      }
    } else if (p.category === '아시아쿼터') {
      const asiaLimit = getActiveKboRuleModifiers(next).asiaQuotaLimit;
      const otherAsians = Object.values(next.players).filter(
        (x) =>
          x.id !== p.id &&
          x.teamId === next.playerTeamId &&
          x.category === '아시아쿼터' &&
          x.rosterTier !== '제외후보' &&
          x.rosterTier !== 'FA' &&
          x.rosterTier !== '은퇴' &&
          x.rosterTier !== '해외이적'
      );
      if (otherAsians.length >= asiaLimit) {
        throw new Error(`아시아쿼터 보유 한도(최대 ${asiaLimit}명)가 이미 가득 찼습니다.`);
      }
    }

    if (
      next.finances.cashBalanceBillion !== null &&
      next.finances.cashBalanceBillion < quote.upfrontKrwBillion
    ) {
      throw new Error(
        `외국인 재계약 계약금(${quote.upfrontKrwBillion.toFixed(2)}억 원)이 부족합니다.`
      );
    }

    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number(
        (next.finances.cashBalanceBillion - quote.upfrontKrwBillion).toFixed(2)
      );
      next.finances.seasonExpenseBillion = Number(
        (next.finances.seasonExpenseBillion + quote.upfrontKrwBillion).toFixed(2)
      );
      next.finances.signingBonusPaidBillion = Number(
        ((next.finances.signingBonusPaidBillion ?? 0) + quote.upfrontKrwBillion).toFixed(2)
      );
      next.finances.usdCashPaid = Math.round(
        (next.finances.usdCashPaid ?? 0) + quote.suggestedSigningBonusUsd
      );
    } else if (quote.suggestedSigningBonusUsd > 0) {
      next.finances.usdUnpaid = Math.round((next.finances.usdUnpaid ?? 0) + quote.suggestedSigningBonusUsd);
      next.finances.obligations = next.finances.obligations ?? [];
      next.finances.obligations.push({
        id: `ob-for-renew-${Date.now()}-${p.id}`,
        label: `${p.name} ${quote.targetSeason} 외국인 재계약 계약금`,
        currency: 'USD',
        amount: quote.suggestedSigningBonusUsd,
        paidAmount: 0,
      });
    }

    const dateStr = getCurrentCareerDate(next).isoDate;
    // 시즌이 끝나기 전의 조기 재계약은 최종 성적으로 총액을 다시 산정 (성적 상승분 미반영 편법 방지)
    const earlyRenewalBaseUsd =
      next.phase !== 'OFFSEASON' && quote.targetSeason > next.season
        ? p.contract.currency === 'USD' && (p.contract.totalValue ?? 0) >= 50_000
          ? Math.round(p.contract.totalValue / Math.max(1, p.contract.years || 1))
          : quote.suggestedTotalUsd
        : undefined;
    p.contract = {
      ...p.contract,
      earlyRenewalBaseUsd,
      status: '확정',
      currency: 'USD',
      years: 1,
      yearsRemaining: Math.max(1, quote.targetSeason - next.season + 1),
      startSeason: quote.targetSeason,
      endSeason: quote.targetSeason,
      annualSalary: quote.suggestedSalaryUsd,
      signingBonus: quote.suggestedSigningBonusUsd,
      totalValue: quote.suggestedTotalUsd,
      note: `${quote.targetSeason} ${p.category} 계약 유지 (${quote.adjustmentLabel} · $${quote.suggestedTotalUsd.toLocaleString()})`,
    };
    if (p.rosterTier === 'FA') {
      // 만료 FA 상태의 소속 외국인을 재계약한 경우 1군 정원·등번호·로스터 편성 정합성 보장
      const curIso = getCurrentCareerDate(next).isoDate;
      const { maxRegistered: maxReg, maxGameDayActive: maxAct } = getKboFirstTeamLimits(next, curIso);
      const cur1st = Object.values(next.players).filter(
        (pl) => pl.teamId === next.playerTeamId && pl.rosterTier === '1군' && pl.id !== p.id
      );
      const curActive = cur1st.filter((pl) => pl.gameDayActive).length;
      const extraRetired = getTeamRetiredNumbersList(next, next.playerTeamId);
      if (p.uniformNumber === undefined) {
        p.uniformNumber = allocateTeamUniformNumber(
          next.players,
          next.playerTeamId,
          false,
          undefined,
          extraRetired
        );
      } else {
        ensurePlayerUniformNumberUniqueInPlace(next.players, p, extraRetired);
      }
      if (cur1st.length < maxReg) {
        p.rosterTier = '1군';
        p.gameDayActive = !p.injury && curActive < maxAct;
        const clubTeam = next.teams[next.playerTeamId];
        if (clubTeam) {
          if (p.role === '투수') {
            const wantsStarter = p.position === 'SP' || p.pitchRole === '선발';
            if (!clubTeam.rotationOrder.includes(p.id) && !clubTeam.bullpenOrder.includes(p.id)) {
              if (wantsStarter && clubTeam.rotationOrder.length < 5) clubTeam.rotationOrder.push(p.id);
              else clubTeam.bullpenOrder.push(p.id);
            }
          } else if (!clubTeam.lineupOrder.includes(p.id) && !clubTeam.benchOrder.includes(p.id)) {
            clubTeam.benchOrder.push(p.id);
          }
        }
      } else {
        p.rosterTier = '2군';
        p.gameDayActive = false;
      }
    }
    p.morale = '만족';
    p.kboAdaptation = Math.min(100, (p.kboAdaptation ?? 78) + 5);

    next.transactionLogs.unshift({
      id: `tx-for-renew-${Date.now()}-${p.id}`,
      date: dateStr,
      type: '계약',
      teamId: next.playerTeamId,
      summary: `[${p.category} 계약 유지] ${p.name} ${quote.targetSeason}시즌 재계약 ($${quote.suggestedTotalUsd.toLocaleString()} · ${quote.adjustmentLabel})`,
      detail: `계약금 $${quote.suggestedSigningBonusUsd.toLocaleString()}(${quote.upfrontKrwBillion.toFixed(2)}억) · 연봉 $${quote.suggestedSalaryUsd.toLocaleString()} · ${quote.evaluation.statSummary}`,
    });

    if (!next.newsFeed) next.newsFeed = [];
    next.newsFeed.unshift({
      id: `news-for-renew-${quote.targetSeason}-${p.id}`,
      season: quote.targetSeason,
      date: dateStr,
      category: '이적·계약',
      headline: `[외국인 재계약 확정] ${KBO_TEAMS[next.playerTeamId].shortName}, ${p.name}과 ${quote.targetSeason}시즌 총액 $${(quote.suggestedTotalUsd / 1_000_000).toFixed(2)}M 계약 유지`,
      body: `${KBO_TEAMS[next.playerTeamId].name}가 ${p.category} ${p.name}(${p.position}) 선수와 ${quote.adjustmentLabel} 조건(총액 $${quote.suggestedTotalUsd.toLocaleString()})으로 동행을 이어갑니다.`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });

    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `foreign-renew-${quote.targetSeason}-${next.playerTeamId}-${p.id}`,
        season: quote.targetSeason,
        date: dateStr,
        category: '외국인·아시아쿼터',
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: `${KBO_TEAMS[next.playerTeamId].shortName} (재계약)`,
        acquiringTeamId: next.playerTeamId,
        contractAmountLabel: `$${quote.suggestedTotalUsd.toLocaleString()}`,
        note: `계약 유지 (${quote.adjustmentLabel})`,
      },
      { pushNewsAlert: false }
    );

    next.updatedAt = new Date().toISOString();
  });

  return { nextCareer, backupSnapshot, quote };
}
