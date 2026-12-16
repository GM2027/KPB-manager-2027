import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import type { CareerSave, SeasonBudgetFactor, SeasonBudgetRecord, TeamId } from '../types/kbo';
import { resolveClubAnnualPayrollBreakdown } from './clubFinancesEngine';

/**
 * 시즌 운영 예산제 (보유 현금 다년 누적 폐지)
 *
 * 시즌 종료 → 다음 시즌 전환 시 모든 구단(사용자·AI 동일 규칙)에 대해:
 *  1. 시즌 수입·지출 결산
 *  2. 미지급 계약금·연봉 확인 (미지급 의무는 초기화하지 않고 새 예산에서 자동 정산)
 *  3. 잔여 운영 예산 모기업 반환 (적자 시 일부 차기 예산에서 보전 차감)
 *  4. 다음 시즌 운영 예산 결정 (모기업 성향·성적·관중/인기·재정 평가·차기 목표·계약 부담, 변동 폭 제한)
 *  5. 기존 계약 지출 의무 반영 (확정 연봉 + 최소 운영비 미만이면 모기업 추가 지원)
 *  6. 신규 시즌 가용 예산 확정
 *
 * 시즌 중 수입(관중·굿즈·스폰서)은 해당 시즌 가용 자금에 반영되지만 다음 시즌으로 이월되지 않고,
 * 차기 예산 산정(관중 수입·재정 평가)에만 영향을 준다.
 */

/** 구단별 기본 운영 예산 (억 원) — 기존 110억~180억 기준 유지 */
export const SEASON_BUDGET_BASE_BY_TEAM: Record<TeamId, number> = {
  LG: 180,
  삼성: 178,
  SSG: 176,
  KIA: 172,
  한화: 168,
  롯데: 166,
  두산: 158,
  KT: 150,
  NC: 138,
  키움: 112,
  신생: 150,
};

/** 모기업 투자 성향 (%) — 그룹 투자 의지 */
export const OWNER_INVESTMENT_TENDENCY_PCT: Record<TeamId, number> = {
  LG: 2,
  삼성: 1,
  SSG: 3,
  KIA: 1,
  한화: 3,
  롯데: 1,
  두산: -1,
  KT: 0,
  NC: -2,
  키움: -3,
  신생: 2,
};

export const SEASON_BUDGET_MIN_BILLION = 100;
export const SEASON_BUDGET_MAX_BILLION = 200;
/** 전년 대비 최대 변동 폭 (우승해도 대폭 증액 불가) */
export const SEASON_BUDGET_MAX_CHANGE_PCT = 8;
/** 계약 부담 보전 포함 절대 상한 */
export const SEASON_BUDGET_HARD_MAX_BILLION = 210;
/** 확정 연봉 외 최소 시즌 운영비 (억 원) */
export const SEASON_MIN_OPERATING_RESERVE_BILLION = 22;
/**
 * 물가 상승(인플레이션) 반영: 2027 시즌을 기준(×1.00)으로 시즌마다 운영 예산 기준액·하한·상한·최소 운영비를 연 3%씩 복리로 올린다.
 * (예: 2028 ×1.03 · 2030 ×1.093 · 2037 ×1.344) — 전년 대비 변동 폭 제한(±8%)은 그대로 유지
 */
export const SEASON_BUDGET_INFLATION_BASE_SEASON = 2027;
export const SEASON_BUDGET_INFLATION_PCT = 3;
/** 비정상적으로 먼 시즌 값으로 예산이 폭주하지 않도록 누적 연수 상한 */
const SEASON_BUDGET_INFLATION_MAX_YEARS = 40;

/** 해당 시즌의 물가 상승 배율 (2027 이전·시즌 정보 없음 = 1) */
export function getSeasonBudgetInflationFactor(season?: number | null): number {
  if (typeof season !== 'number' || !Number.isFinite(season)) return 1;
  const years = clamp(Math.floor(season) - SEASON_BUDGET_INFLATION_BASE_SEASON, 0, SEASON_BUDGET_INFLATION_MAX_YEARS);
  return Math.pow(1 + SEASON_BUDGET_INFLATION_PCT / 100, years);
}

/** 적자 발생 시 차기 예산에서 보전 차감하는 비율 / 상한 */
const DEFICIT_CLAWBACK_RATE = 0.5;
const DEFICIT_CLAWBACK_MAX_SHARE = 0.2;

function round1(n: number): number {
  return Number(n.toFixed(1));
}
function round2(n: number): number {
  return Number(n.toFixed(2));
}
function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function getSeasonBudgetBase(teamId: TeamId): number {
  return SEASON_BUDGET_BASE_BY_TEAM[teamId] ?? 150;
}

/** 직전 기록된 시즌 예산 (없으면 기본 예산) */
export function getLatestSeasonBudgetRecord(
  career: CareerSave,
  teamId: TeamId
): SeasonBudgetRecord | undefined {
  return (career.seasonBudgetLedger ?? []).find((r) => r.teamId === teamId);
}

export function getCurrentSeasonBudgetBillion(career: CareerSave, teamId: TeamId): number {
  const rec = getLatestSeasonBudgetRecord(career, teamId);
  return rec ? rec.budgetBillion : getSeasonBudgetBase(teamId);
}

interface TeamSeasonSettlementInput {
  teamId: TeamId;
  cashBillion: number;
  revenueBillion: number;
  expenseBillion: number;
  ticketRevenueBillion: number;
  payrollBillion: number;
  unpaidBillion: number;
}

function readSettlementInput(career: CareerSave, teamId: TeamId): TeamSeasonSettlementInput {
  if (teamId === career.playerTeamId) {
    const f = career.finances;
    return {
      teamId,
      cashBillion: f.cashBalanceBillion ?? getSeasonBudgetBase(teamId),
      revenueBillion: f.seasonRevenueBillion ?? 0,
      expenseBillion: f.seasonExpenseBillion ?? 0,
      ticketRevenueBillion: f.ticketRevenueBillion ?? 0,
      payrollBillion: (f.payrollPaidBillion ?? 0) + (f.deadMoneyPaidBillion ?? 0) + (f.incentivePaidBillion ?? 0),
      unpaidBillion: Math.max(0, f.krwUnpaidBillion ?? 0),
    };
  }
  const snap = career.clubFinances?.[teamId];
  return {
    teamId,
    cashBillion: snap?.cashBalanceBillion ?? getSeasonBudgetBase(teamId),
    revenueBillion: snap?.seasonRevenueBillion ?? 0,
    expenseBillion: snap?.seasonExpenseBillion ?? 0,
    ticketRevenueBillion: snap?.ticketRevenueBillion ?? 0,
    payrollBillion: snap?.payrollExpenseBillion ?? 0,
    unpaidBillion: 0,
  };
}

/**
 * 재정 운영 평가 (0~100): 수입 대비 지출 수지 · 적자 여부 · 성적 대비 지출 효율.
 * 예산을 많이 썼다는 이유로 가점을 주지 않아 시즌 말 불필요한 예산 소진을 유도하지 않는다.
 */
export function evaluateSeasonFinancialManagement(args: {
  revenueBillion: number;
  expenseBillion: number;
  endCashBillion: number;
  budgetBillion: number;
  rank: number;
  teamCount: number;
}): { score: number; grade: 'S' | 'A' | 'B' | 'C' | 'D'; note: string } {
  const { revenueBillion, expenseBillion, endCashBillion, budgetBillion, rank, teamCount } = args;
  let score = 62;
  // KBO 구단은 구조적으로 모기업 지원(운영 예산)이 수입을 보전하므로 수지율 0.8 전후를 표준으로 평가
  const ratio = expenseBillion > 0 ? revenueBillion / expenseBillion : 1;
  score += clamp((ratio - 0.8) * 70, -18, 16);
  if (endCashBillion < 0) score -= clamp(Math.abs(endCashBillion) / Math.max(1, budgetBillion) * 120, 8, 30);
  // 성적 대비 효율: 모기업 지원 사용분(순지출) 대비 성적. 예산을 많이 썼다는 이유로 가점 없음
  const perfPct = 1 - (rank - 1) / Math.max(1, teamCount - 1); // 1위=1, 꼴찌=0
  const netSpendShare = Math.max(0, expenseBillion - revenueBillion) / Math.max(1, budgetBillion);
  score += clamp((perfPct - 0.5) * 12 - Math.max(0, netSpendShare - 0.6) * 10, -8, 8);
  score = Math.round(clamp(score, 0, 100));
  const grade = score >= 85 ? 'S' : score >= 72 ? 'A' : score >= 58 ? 'B' : score >= 45 ? 'C' : 'D';
  const note =
    endCashBillion < 0
      ? `운영 예산 초과(적자 ${Math.abs(endCashBillion).toFixed(1)}억)로 재정 평가 하락`
      : ratio >= 1
        ? '수입이 지출을 넘어선 건전한 운영'
        : ratio >= 0.85
          ? '수지 균형 수준의 안정적 운영'
          : '지출 대비 수입이 부족한 운영';
  return { score, grade, note };
}

/**
 * 다음 시즌 운영 예산 산정 (변동 폭 제한 포함). 결과는 기록용 factor 목록과 함께 반환.
 */
export function computeNextSeasonBudget(args: {
  career: CareerSave;
  teamId: TeamId;
  prevBudgetBillion: number;
  rank: number;
  teamCount: number;
  isChampion: boolean;
  revenueBillion: number;
  leagueAvgRevenueBillion: number;
  financialScore: number;
  committedPayrollBillion: number;
  nonPayrollExpenseBillion?: number;
  /** 예산이 적용될 시즌 (물가 상승 배율 계산용 · 없으면 배율 1) */
  season?: number;
}): { budgetBillion: number; rawBudgetBillion: number; factors: SeasonBudgetFactor[]; parentTopUpBillion: number } {
  const {
    career,
    teamId,
    prevBudgetBillion,
    rank,
    teamCount,
    isChampion,
    revenueBillion,
    leagueAvgRevenueBillion,
    financialScore,
    committedPayrollBillion,
  } = args;
  const base = getSeasonBudgetBase(teamId);
  const factors: SeasonBudgetFactor[] = [];

  const ownerPct = OWNER_INVESTMENT_TENDENCY_PCT[teamId] ?? 0;
  factors.push({ label: '모기업 투자 성향', pct: ownerPct });

  // 전년도 성적: 1위 +4% ~ 꼴찌 -3% (우승 +1% 추가, 대폭 증액 없음)
  const perfPct = 1 - (rank - 1) / Math.max(1, teamCount - 1);
  const perfAdj = round1(-3 + perfPct * 7 + (isChampion ? 1 : 0));
  factors.push({ label: `전년도 성적 (${rank}위${isChampion ? '·우승' : ''})`, pct: perfAdj });

  // 관중 수입·인기도
  const pop = career.teams[teamId]?.popularity ?? 70;
  const revRatio = leagueAvgRevenueBillion > 0 ? revenueBillion / leagueAvgRevenueBillion : 1;
  const revAdj = round1(clamp((revRatio - 1) * 8, -3, 3) + clamp((pop - 70) * 0.06, -1.5, 1.5));
  factors.push({ label: '관중 수입·구단 인기도', pct: revAdj });

  // 재정 운영 평가
  const finAdj = round1(clamp((financialScore - 60) * 0.1, -4, 3));
  factors.push({ label: `재정 운영 평가 (${financialScore}점)`, pct: finAdj });

  // 차기 시즌 구단 목표
  const goalAdj = rank <= 3 ? 2 : rank >= teamCount - 1 ? -1 : 0;
  factors.push({
    label: `차기 시즌 목표 (${rank <= 3 ? '우승 도전' : rank >= teamCount - 1 ? '리빌딩' : '가을야구'})`,
    pct: goalAdj,
  });

  const totalPct = factors.reduce((s, f) => s + f.pct, 0);
  // 물가 상승 배율: 기준액·하한·상한·최소 운영비를 함께 올림 (기존 비율 구조는 그대로)
  const infl = getSeasonBudgetInflationFactor(args.season);
  if (infl > 1) {
    factors.push({
      label: `물가 상승 반영 (${SEASON_BUDGET_INFLATION_BASE_SEASON}년 대비 · 연 ${SEASON_BUDGET_INFLATION_PCT}%)`,
      pct: round1((infl - 1) * 100),
    });
  }
  // 기본 예산 기준 산정 후, 전년 예산 대비 변동 폭을 ±8%로 제한 (우승 시에도 급증 불가)
  const target = base * infl * (1 + totalPct / 100);
  const lo = prevBudgetBillion * (1 - SEASON_BUDGET_MAX_CHANGE_PCT / 100);
  const hi = prevBudgetBillion * (1 + SEASON_BUDGET_MAX_CHANGE_PCT / 100);
  const rawBudget = round1(
    clamp(clamp(target, lo, hi), SEASON_BUDGET_MIN_BILLION * infl, SEASON_BUDGET_MAX_BILLION * infl)
  );

  // 기존 선수단 계약 및 재정 부담: (확정 연봉 + 연봉 외 운영비) - 기대 수입(직전 수입의 90%)이 예산을 넘으면 모기업이 부족분만 추가 지원
  const expectedRevenue = Math.max(0, revenueBillion) * 0.9;
  const nonPayrollOps = Math.max(SEASON_MIN_OPERATING_RESERVE_BILLION * infl, args.nonPayrollExpenseBillion ?? 0);
  const required = round1(committedPayrollBillion + nonPayrollOps - expectedRevenue + 15);
  // 모기업 추가 지원은 예산의 15%까지만 (초과 계약 부담은 적자 → 신규 지출 제한 + 차기 예산 보전 차감으로 귀결)
  const parentTopUp =
    rawBudget < required
      ? round1(Math.max(0, Math.min(required - rawBudget, rawBudget * 0.15, SEASON_BUDGET_HARD_MAX_BILLION * infl - rawBudget)))
      : 0;
  if (parentTopUp > 0) {
    factors.push({ label: '확정 계약 부담 보전 (모기업 추가 지원)', pct: round1((parentTopUp / rawBudget) * 100) });
  }
  return {
    budgetBillion: round1(rawBudget + parentTopUp),
    rawBudgetBillion: rawBudget,
    factors,
    parentTopUpBillion: parentTopUp,
  };
}

/**
 * 시즌 전환 재정 처리 (사용자·AI 동일 규칙). 반드시 시즌 수입/지출 초기화 이전에 호출한다.
 * @returns 사용자 구단 예산 기록
 */
export function settleAndAllocateSeasonBudgetsInPlace(
  career: CareerSave,
  finishedSeason: number,
  nextSeason: number,
  finishedRanking: TeamId[],
  championTeamId: TeamId | null
): SeasonBudgetRecord | null {
  const teams = getActiveTeamIds(career);
  const teamCount = teams.length;
  const inputs = teams.map((t) => readSettlementInput(career, t));
  const avgRevenue = inputs.reduce((s, i) => s + i.revenueBillion, 0) / Math.max(1, inputs.length);
  const records: SeasonBudgetRecord[] = [];
  let userRecord: SeasonBudgetRecord | null = null;

  for (const inp of inputs) {
    const tid = inp.teamId;
    // 이미 이번 전환을 처리한 경우 중복 방지
    if ((career.seasonBudgetLedger ?? []).some((r) => r.teamId === tid && r.season === nextSeason)) continue;
    const prevRec = getLatestSeasonBudgetRecord(career, tid);
    // 변동 폭 기준은 직전 기본 배정액(모기업 추가 지원 제외) — 일시 보전분이 다음 해 예산으로 고착되지 않도록
    const prevBudget =
      (prevRec ? prevRec.budgetBillion - (prevRec.parentTopUpBillion ?? 0) : undefined) ?? clamp(getSeasonBudgetBase(tid), SEASON_BUDGET_MIN_BILLION, SEASON_BUDGET_MAX_BILLION);
    const rankIdx = finishedRanking.indexOf(tid);
    const rank = rankIdx >= 0 ? rankIdx + 1 : Math.ceil(teamCount / 2);
    const fin = evaluateSeasonFinancialManagement({
      revenueBillion: inp.revenueBillion,
      expenseBillion: inp.expenseBillion,
      endCashBillion: inp.cashBillion,
      budgetBillion: prevBudget,
      rank,
      teamCount,
    });
    const committedPayroll = resolveClubAnnualPayrollBreakdown(career, tid).totalAnnualPayrollBillion;
    const alloc = computeNextSeasonBudget({
      career,
      teamId: tid,
      prevBudgetBillion: prevBudget,
      rank,
      teamCount,
      isChampion: championTeamId === tid,
      revenueBillion: inp.revenueBillion,
      leagueAvgRevenueBillion: avgRevenue,
      financialScore: fin.score,
      committedPayrollBillion: committedPayroll,
      nonPayrollExpenseBillion: Math.max(0, inp.expenseBillion - inp.payrollBillion),
      season: nextSeason,
    });

    const returned = round2(Math.max(0, inp.cashBillion));
    const deficit = round2(Math.max(0, -inp.cashBillion));
    const clawback = round2(Math.min(deficit * DEFICIT_CLAWBACK_RATE, alloc.budgetBillion * DEFICIT_CLAWBACK_MAX_SHARE));
    const available = round2(alloc.budgetBillion - clawback);

    const rec: SeasonBudgetRecord = {
      season: nextSeason,
      settledSeason: finishedSeason,
      teamId: tid,
      budgetBillion: alloc.budgetBillion,
      prevBudgetBillion: round1(prevBudget),
      availableBillion: available,
      returnedToParentBillion: returned,
      deficitBillion: deficit,
      deficitClawbackBillion: clawback,
      parentTopUpBillion: alloc.parentTopUpBillion,
      committedPayrollBillion: round1(committedPayroll),
      settledRevenueBillion: round1(inp.revenueBillion),
      settledExpenseBillion: round1(inp.expenseBillion),
      settledPayrollBillion: round1(inp.payrollBillion),
      unpaidCarriedBillion: round2(inp.unpaidBillion),
      financialScore: fin.score,
      financialGrade: fin.grade,
      financialNote: fin.note,
      factors: alloc.factors,
    };
    records.push(rec);

    if (tid === career.playerTeamId) {
      career.finances.cashBalanceBillion = available;
      career.finances.ownerBudgetCapBillion = alloc.budgetBillion;
      career.finances.startingCashBillion = available;
      userRecord = rec;
    } else {
      const snap = career.clubFinances?.[tid];
      if (snap) {
        snap.cashBalanceBillion = available;
        snap.ownerBudgetCapBillion = alloc.budgetBillion;
      }
    }
  }

  // 최근 6시즌 기록만 보존 (최신 우선)
  const merged = [...records, ...(career.seasonBudgetLedger ?? [])];
  const keepSeasons = new Set(
    [...new Set(merged.map((r) => r.season))].sort((a, b) => b - a).slice(0, 6)
  );
  career.seasonBudgetLedger = merged.filter((r) => keepSeasons.has(r.season));
  return userRecord;
}

/**
 * AI 구단이 이번 시즌 남은 예산에서 FA·재계약 등 신규 지출에 쓸 수 있는 여력 (억 원).
 * 확정 연봉 잔여분과 핵심 선수 재계약 대비 예비 예산(예산의 8%)을 남긴다.
 */
export function getAiDiscretionaryBudgetBillion(career: CareerSave, teamId: TeamId): number | null {
  if (teamId === career.playerTeamId) return null;
  const snap = career.clubFinances?.[teamId];
  if (!snap) return null;
  const budget = snap.ownerBudgetCapBillion ?? getSeasonBudgetBase(teamId);
  const payroll = resolveClubAnnualPayrollBreakdown(career, teamId).totalAnnualPayrollBillion;
  const isOffseason = career.phase !== 'REGULAR_SEASON' && career.phase !== 'POSTSEASON';
  const totalGames = Math.max(1, career.totalRegularGames || 144);
  const remainFrac = isOffseason ? 1 : Math.max(0, 1 - (career.gamesPlayed ?? 0) / totalGames);
  const paid = isOffseason ? 0 : snap.payrollExpenseBillion ?? 0;
  const remainingPayroll = Math.max(0, payroll - paid);
  // 직전 결산 기준 기대 순영업수익(수입 - 연봉 외 지출)을 남은 시즌 비율만큼 반영
  const rec = getLatestSeasonBudgetRecord(career, teamId);
  const expectedOperatingNet = rec
    ? Math.max(-40, rec.settledRevenueBillion - Math.max(0, rec.settledExpenseBillion - (rec.settledPayrollBillion ?? 0)))
    : 0;
  const reserve = budget * 0.08; // 핵심 선수 재계약·미래 지출 예비 예산
  return round1(snap.cashBalanceBillion + expectedOperatingNet * remainFrac - remainingPayroll - reserve);
}

export function describeSeasonBudgetHeadline(rec: SeasonBudgetRecord): string {
  const diff = rec.budgetBillion - rec.prevBudgetBillion;
  return `${rec.season}시즌 운영 예산 ${rec.budgetBillion.toFixed(1)}억 (${diff >= 0 ? '+' : ''}${diff.toFixed(1)}억) · 잔여 ${rec.returnedToParentBillion.toFixed(1)}억 모기업 반환 · 재정 평가 ${rec.financialGrade}(${rec.financialScore}점)`;
}

export function getTeamDisplayName(teamId: TeamId): string {
  return KBO_TEAMS[teamId]?.shortName ?? teamId;
}
