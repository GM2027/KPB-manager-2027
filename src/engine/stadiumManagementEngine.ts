import { cloneCareerState } from './cloneCareerState';
import { ALL_TEAM_IDS, getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { syncExpansionClubIdentity } from '../utils/expansionClubSync';
import { REAL_KBO_HISTORICAL_LEGENDS } from '../data/playerMetadata';
import {
  buildInitialKboStadiums,
  computeParkFactorsFromSpec,
  createDefaultTicketPricing,
  findStadiumDesignById,
  getTeamStadiumDesigns,
  INITIAL_TEAM_STADIUM_ID,
  KBO_STADIUM_SPEC_LIMITS,
  sanitizeStadiumDimensionsInput,
  STADIUM_EXPANSION_CATALOG,
  STADIUM_FACILITY_CATALOG,
  TICKET_SEAT_TIERS,
} from '../data/stadiumCatalog';
import {
  ActiveFacilityOrExpansionWork,
  CareerSave,
  GameRecord,
  NewStadiumCustomSpec,
  NewStadiumFundingPlan,
  NewStadiumOpeningEventRecord,
  NewStadiumProject,
  NewStadiumWorkflowStep,
  StadiumDimensions,
  StadiumEntity,
  StadiumExpansionProjectId,
  StadiumExpenseBreakdown,
  StadiumFacilitiesMap,
  StadiumFacilityKey,
  StadiumFinanceLedger,
  StadiumHistoryRecord,
  StadiumParkFactors,
  StadiumRevenueBreakdown,
  StadiumSystemState,
  StadiumType,
  TeamId,
  TeamStadiumOpsState,
  TicketDayContext,
  TicketPricingConfig,
  TicketSeatTierKey,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import { pushNews } from './franchiseSystems';
import { getRivalryEffectProfile } from './rivalryEngine';
import { SeededRng } from './rng';
import { computeStandings } from './stats';

export const STADIUM_SYSTEM_SCHEMA_VERSION = 1;

// 한국 주요 공휴일 (MM-DD) — 관중 수요 보정용
const KOREAN_HOLIDAY_MMDD = new Set([
  '05-05', // 어린이날
  '05-15',
  '06-06', // 현충일
  '08-15', // 광복절
  '10-03', // 개천절
  '10-09', // 한글날
]);

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function round3(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(3));
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const t1 = Date.parse(fromIso);
  const t2 = Date.parse(toIso);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((x) => !Number.isFinite(x))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return dt.toISOString().slice(0, 10);
}

export function createEmptyRevenueBreakdown(): StadiumRevenueBreakdown {
  return {
    ticketsBillion: 0,
    seasonTicketsBillion: 0,
    concessionsBillion: 0,
    merchandiseBillion: 0,
    advertisingBillion: 0,
    vipSkyboxBillion: 0,
    namingRightsBillion: 0,
    otherOpsBillion: 0,
  };
}

export function createEmptyExpenseBreakdown(): StadiumExpenseBreakdown {
  return {
    operationsBillion: 0,
    maintenanceBillion: 0,
    utilitiesBillion: 0,
    rentBillion: 0,
    facilityUpgradesBillion: 0,
    expansionRemodelBillion: 0,
    newStadiumBuildBillion: 0,
    loanRepaymentBillion: 0,
  };
}

export function createEmptyFinanceLedger(season: number): StadiumFinanceLedger {
  return {
    season,
    revenue: createEmptyRevenueBreakdown(),
    expense: createEmptyExpenseBreakdown(),
  };
}

export function sumStadiumRevenue(r: StadiumRevenueBreakdown): number {
  return round2(
    r.ticketsBillion +
      r.seasonTicketsBillion +
      r.concessionsBillion +
      r.merchandiseBillion +
      r.advertisingBillion +
      r.vipSkyboxBillion +
      r.namingRightsBillion +
      r.otherOpsBillion
  );
}

export function sumStadiumExpense(e: StadiumExpenseBreakdown): number {
  return round2(
    e.operationsBillion +
      e.maintenanceBillion +
      e.utilitiesBillion +
      e.rentBillion +
      e.facilityUpgradesBillion +
      e.expansionRemodelBillion +
      e.newStadiumBuildBillion +
      e.loanRepaymentBillion
  );
}

export function recomputeStadiumCompositeScoresInPlace(stadium: StadiumEntity): void {
  const vals = Object.values(stadium.facilities);
  if (vals.length === 0) return;
  const avgGrade = vals.reduce((s, f) => s + f.grade, 0) / vals.length;
  const avgCond = vals.reduce((s, f) => s + f.condition, 0) / vals.length;
  stadium.facilityGrade = Math.round(clamp(avgGrade * 0.65 + avgCond * 0.35, 1, 100));
  const fanFacingKeys: StadiumFacilityKey[] = [
    'seating',
    'scoreboard',
    'amenities',
    'concessions',
    'premiumSeats',
    'hvac',
  ];
  const fanAvg =
    fanFacingKeys.reduce(
      (s, k) => s + (stadium.facilities[k].grade * 0.55 + stadium.facilities[k].condition * 0.45),
      0
    ) / fanFacingKeys.length;
  const baseSat = fanAvg * 0.85 + (100 - stadium.aging) * 0.15;
  const expansionBonus = stadium.expansionFanBoost ?? 0;
  const pricingShift = stadium.ticketPricingFanShift ?? 0;
  stadium.fanSatisfaction = Math.round(clamp(baseSat + expansionBonus + pricingShift, 25, 100));
  stadium.parkFactors = computeParkFactorsFromSpec(
    stadium.dimensions,
    stadium.stadiumType,
    stadium.turfType
  );
}

export function getStadiumEffectiveCapacity(stadium: StadiumEntity): number {
  if (stadium.temporaryVenueName) {
    return Math.max(11000, Math.round(stadium.maxCapacity * 0.68));
  }
  return Math.max(
    8000,
    Math.min(stadium.maxCapacity, stadium.maxCapacity - Math.max(0, stadium.constructionSeatReduction || 0))
  );
}

/**
 * 기존 세이브 및 신규 커리어에 스타디움 관리 시스템을 무손실 초기화/마이그레이션합니다.
 * - 기존 customStadiums, finances, teams 데이터를 절대 삭제하거나 훼손하지 않습니다.
 */
export function ensureStadiumSystemInPlace(career: CareerSave): StadiumSystemState {
  const dateIso = getCareerCurrentIsoDate(career);
  if (career.stadiumSystem && career.stadiumSystem.schemaVersion >= STADIUM_SYSTEM_SCHEMA_VERSION) {
    // 모든 구단 키와 구장 엔티티 누락 여부만 빠르게 보정
    for (const tid of getActiveTeamIds(career)) {
      if (!career.stadiumSystem.teamOps[tid]) {
        const sid = INITIAL_TEAM_STADIUM_ID[tid];
        career.stadiumSystem.teamOps[tid] = createInitialTeamOps(tid, sid, career.season);
      }
    }
    // 구버전 창단 세이브의 임시 KT 구장 이미지(/stadiums/kt/existing.webp)를 전용 신생 구장 에셋으로 안전 마이그레이션
    const expHome = career.stadiumSystem.stadiums?.['STADIUM_EXPANSION_HOME'];
    if (
      expHome &&
      (expHome.imagePath === '/stadiums/kt/existing.webp' || expHome.designId === 'design-kt-existing')
    ) {
      expHome.imagePath = career.expansion?.profile?.stadiumImagePath?.trim() || '/stadiums/expansion/base-1.webp';
      expHome.designId = career.expansion?.profile?.stadiumPresetId
        ? `design-${career.expansion.profile.stadiumPresetId}`
        : 'design-expansion-base-1';
    }
    // 구버전 세이브의 10개 구단 .webp 경로를 신규 가상 스타디움 .jpg 경로로 자동 마이그레이션
    const legacyStadiumWebpRe =
      /^(\/stadiums\/(?:lg|doosan|hanwha|samsung|kia|ssg|kt|lotte|nc|kiwoom)\/(?:existing|new-[123]))\.webp(\?.*)?$/i;
    for (const st of Object.values(career.stadiumSystem.stadiums ?? {})) {
      if (st?.imagePath && legacyStadiumWebpRe.test(st.imagePath)) {
        st.imagePath = st.imagePath.replace(legacyStadiumWebpRe, '$1.jpg$2');
      }
    }
    return career.stadiumSystem;
  }

  const stadiums = buildInitialKboStadiums();
  const histories: Record<string, StadiumHistoryRecord> = {};
  const teamOps = {} as Record<TeamId, TeamStadiumOpsState>;

  for (const [sid, st] of Object.entries(stadiums)) {
    histories[sid] = {
      stadiumId: sid,
      openedDate: `${st.openedYear}-04-01`,
      homeTeamsHistory: st.homeTeams.map((tid) => ({
        teamId: tid,
        fromSeason: Math.max(1982, st.openedYear),
      })),
      maxSingleGameAttendance: 0,
      totalCumulativeAttendance: 0,
      totalSellouts: 0,
      koreanSeriesHosted: [],
      championshipsWonHere: [],
      remodelHistory: [],
      relocationHistory: [],
      namingRightsHistory: st.namingSponsor
        ? [
            {
              date: `${st.openedYear}-04-01`,
              season: st.openedYear,
              oldName: st.officialBaseName,
              newName: st.name,
              sponsorName: st.namingSponsor,
              annualBillion: st.namingRightsAnnualBillion,
            },
          ]
        : [],
    };
  }

  // 기존 세이브에 customStadiums가 있었다면 무손실 동기화
  for (const tid of getActiveTeamIds(career)) {
    const sid = INITIAL_TEAM_STADIUM_ID[tid];
    const custom = career.customStadiums?.[tid];
    if (custom) {
      const baseSt = stadiums[sid];
      if (custom.isDome && baseSt && baseSt.stadiumType !== '돔구장' && baseSt.stadiumType !== '개폐식돔') {
        const newSid = `STADIUM_${tid}_MIGRATED_DOME`;
        const design = getTeamStadiumDesigns(tid)[2];
        const newSt: StadiumEntity = {
          ...structuredClone(baseSt),
          stadiumId: newSid,
          designId: design?.designId ?? baseSt.designId,
          name: custom.stadiumName || baseSt.name,
          officialBaseName: custom.stadiumName || baseSt.name,
          homeTeams: [tid],
          openedYear: custom.domeBuiltSeason ?? career.season,
          stadiumType: '개폐식돔',
          maxCapacity: Math.max(baseSt.maxCapacity, custom.capacity || 28000),
          siteMaxCapacity: Math.max(34000, custom.capacity || 30000),
          aging: 4,
          facilityGrade: 95,
          fanSatisfaction: 94,
          imagePath: design?.imagePath ?? baseSt.imagePath,
          isNewBuild: true,
        };
        stadiums[newSid] = newSt;
        baseSt.homeTeams = baseSt.homeTeams.filter((t) => t !== tid);
        histories[newSid] = {
          stadiumId: newSid,
          openedDate: `${newSt.openedYear}-03-28`,
          homeTeamsHistory: [{ teamId: tid, fromSeason: newSt.openedYear }],
          maxSingleGameAttendance: 0,
          totalCumulativeAttendance: 0,
          totalSellouts: 0,
          koreanSeriesHosted: [],
          championshipsWonHere: [],
          remodelHistory: [],
          relocationHistory: [
            {
              date: `${newSt.openedYear}-03-28`,
              season: newSt.openedYear,
              teamId: tid,
              fromStadiumName: baseSt.name,
              toStadiumName: newSt.name,
            },
          ],
          namingRightsHistory: [],
        };
        teamOps[tid] = createInitialTeamOps(tid, newSid, career.season);
        continue;
      }
    }
    teamOps[tid] = createInitialTeamOps(tid, sid, career.season);
  }

  // 이미 진행된 경기 기록이 있다면 누적 관중 기본 동기화 (중복 정산 방지 위해 settledGameIds에 등록)
  const settledGameIds: string[] = [];
  for (const g of career.gamesLedger ?? []) {
    settledGameIds.push(g.id);
    if (typeof g.attendance === 'number' && g.attendance > 0) {
      const ops = teamOps[g.homeTeam];
      const st = ops ? stadiums[ops.currentStadiumId] : undefined;
      if (ops && st) {
        ops.seasonAttendanceTotal += g.attendance;
        ops.seasonHomeGames += 1;
        ops.cumulativeAttendance += g.attendance;
        const sellout = g.attendance >= Math.round(st.maxCapacity * 0.985);
        if (sellout) {
          ops.seasonSellouts += 1;
          ops.cumulativeSellouts += 1;
        }
        if (g.attendance > ops.maxSingleGameAttendance) {
          ops.maxSingleGameAttendance = g.attendance;
          ops.maxAttendanceDate = g.date;
        }
        const hist = histories[st.stadiumId];
        if (hist) {
          hist.totalCumulativeAttendance += g.attendance;
          if (sellout) hist.totalSellouts += 1;
          hist.lastGameDate = g.date;
          if (g.attendance > hist.maxSingleGameAttendance) {
            hist.maxSingleGameAttendance = g.attendance;
            hist.maxAttendanceDate = g.date;
            hist.maxAttendanceMatchup = `${g.awayTeam} vs ${g.homeTeam}`;
          }
        }
      }
    }
  }

  const state: StadiumSystemState = {
    schemaVersion: STADIUM_SYSTEM_SCHEMA_VERSION,
    lastUpdatedDate: dateIso,
    stadiums,
    teamOps,
    histories,
    settledGameIds,
    openingEvents: [],
  };

  career.stadiumSystem = state;
  return state;
}

function createInitialTeamOps(teamId: TeamId, stadiumId: string, season: number): TeamStadiumOpsState {
  return {
    teamId,
    currentStadiumId: stadiumId,
    pricing: createDefaultTicketPricing(teamId),
    seasonAttendanceTotal: 0,
    seasonHomeGames: 0,
    seasonSellouts: 0,
    cumulativeAttendance: 0,
    cumulativeSellouts: 0,
    maxSingleGameAttendance: 0,
    seasonFinance: createEmptyFinanceLedger(season),
    pastSeasonFinances: [],
    recentAttendanceLogs: [],
    activeWorks: [],
    draftNewStadiumProject: null,
    activeNewStadiumProject: null,
    loans: [],
    pendingOpeningGameStadiumId: null,
  };
}

export function getTeamStadium(career: CareerSave, teamId: TeamId): StadiumEntity {
  const sys = career.stadiumSystem;
  if (sys) {
    const sid = sys.teamOps[teamId]?.currentStadiumId ?? INITIAL_TEAM_STADIUM_ID[teamId];
    if (sys.stadiums[sid]) return sys.stadiums[sid];
  }
  const defaults = buildInitialKboStadiums();
  return defaults[INITIAL_TEAM_STADIUM_ID[teamId]];
}

export function getTeamStadiumParkFactors(career: CareerSave, teamId: TeamId): StadiumParkFactors {
  return getTeamStadium(career, teamId).parkFactors;
}

/**
 * 시설 등급 기반 소폭 밸런스 효과 (선수 기본 능력치/잠재력은 절대 수정하지 않음)
 */
export function getStadiumFacilityEffects(
  career: CareerSave,
  teamId: TeamId
): {
  injuryRiskMult: number; // 0.95 ~ 1.03
  trainingEfficiencyMult: number; // 0.97 ~ 1.04
  bullpenFatigueMult: number; // 0.96 ~ 1.03
  concessionPerFanKrw: number; // 7,000 ~ 16,500
  merchPerFanKrw: number; // 3,000 ~ 8,000
} {
  const st = getTeamStadium(career, teamId);
  const f = st.facilities;
  const eff = (k: StadiumFacilityKey) => f[k].grade * 0.65 + f[k].condition * 0.35;

  const medScore = eff('medicalRehab');
  const trainScore = (eff('indoorTraining') + eff('weightRoom')) / 2;
  const bullpenScore = eff('bullpen');
  const concScore = eff('concessions');
  const amenScore = (eff('amenities') + eff('scoreboard')) / 2;

  return {
    injuryRiskMult: Number(clamp(1.02 - (medScore - 60) * 0.0017, 0.95, 1.03).toFixed(4)),
    trainingEfficiencyMult: Number(clamp(0.98 + (trainScore - 60) * 0.0014, 0.97, 1.04).toFixed(4)),
    bullpenFatigueMult: Number(clamp(1.02 - (bullpenScore - 60) * 0.0015, 0.96, 1.03).toFixed(4)),
    concessionPerFanKrw: Math.round(clamp(7500 + concScore * 88, 7000, 16500)),
    merchPerFanKrw: Math.round(clamp(3200 + amenScore * 45, 3000, 8000)),
  };
}

export interface SeatTierCountEntry {
  key: TicketSeatTierKey;
  label: string;
  seats: number;
  sharePct: number;
}

/**
 * 구장 유효 수용인원과 좌석 등급별 비중(seatShares)을 바탕으로
 * 7개 좌석 등급별 실제 좌석 수(합계 === capacity 보장)와 점유율(%)을 계산합니다.
 */
export function computeSeatTierBreakdown(
  capacity: number,
  seatShares?: Partial<Record<TicketSeatTierKey, number>>
): SeatTierCountEntry[] {
  const safeCap = Math.max(0, Math.round(capacity));
  const rawShares = TICKET_SEAT_TIERS.map((tier) => ({
    key: tier.key,
    label: tier.label,
    share: Math.max(0, seatShares?.[tier.key] ?? tier.defaultShare),
  }));
  const shareSum = rawShares.reduce((s, r) => s + r.share, 0) || 1;
  const entries = rawShares.map((r) => {
    const norm = r.share / shareSum;
    return {
      key: r.key,
      label: r.label,
      seats: Math.round(safeCap * norm),
      sharePct: Number((norm * 100).toFixed(1)),
    };
  });
  const seatSum = entries.reduce((s, e) => s + e.seats, 0);
  const diff = safeCap - seatSum;
  if (diff !== 0 && entries.length > 0) {
    // 반올림 오차는 가장 좌석 수가 큰 등급(일반석 등)에 보정해 합계가 총 수용인원과 정확히 일치하도록 보장
    let largestIdx = 0;
    for (let i = 1; i < entries.length; i++) {
      if (entries[i].seats > entries[largestIdx].seats) largestIdx = i;
    }
    entries[largestIdx].seats = Math.max(0, entries[largestIdx].seats + diff);
  }
  return entries;
}

export function computeWeightedTicketPriceKrw(
  pricing: TicketPricingConfig,
  dayContext: TicketDayContext
): number {
  const mult = pricing.contextMultipliers[dayContext] ?? 1.0;
  let total = 0;
  let shareSum = 0;
  for (const tier of TICKET_SEAT_TIERS) {
    const share = pricing.seatShares[tier.key] ?? tier.defaultShare;
    const base = pricing.basePricesKrw[tier.key] ?? tier.defaultPriceKrw;
    total += base * share;
    shareSum += share;
  }
  const avgBase = shareSum > 0 ? total / shareSum : 22000;
  return Math.round(avgBase * mult);
}

/**
 * 입장권 가격 탄력성 계수 (기준 가격 대비 인상 시 수요·만족도 하락, 인하 시 수요 증가)
 */
export function computeTicketPriceElasticity(
  teamId: TeamId,
  pricing: TicketPricingConfig,
  dayContext: TicketDayContext = '평일'
): {
  weightedPriceKrw: number;
  baselinePriceKrw: number;
  priceRatio: number;
  demandMult: number;
  fanSatisfactionDelta: number;
} {
  const baseline = createDefaultTicketPricing(teamId);
  const weightedPriceKrw = computeWeightedTicketPriceKrw(pricing, dayContext);
  const baselinePriceKrw = computeWeightedTicketPriceKrw(baseline, dayContext);
  const priceRatio = baselinePriceKrw > 0 ? weightedPriceKrw / baselinePriceKrw : 1.0;

  // 탄력성 ~ -0.78 (10% 인상 시 관중 약 7.5% 감소, 10% 인하 시 약 7% 증가)
  const rawDemand = Math.pow(clamp(priceRatio, 0.55, 1.85), -0.78);
  const demandMult = Number(clamp(rawDemand, 0.52, 1.24).toFixed(3));
  const fanSatisfactionDelta = Math.round(clamp((1 - priceRatio) * 18, -14, 10));

  return {
    weightedPriceKrw,
    baselinePriceKrw,
    priceRatio: Number(priceRatio.toFixed(3)),
    demandMult,
    fanSatisfactionDelta,
  };
}

/**
 * 가격 변경 전 예상 관중 수·점유율·수익·만족도 미리보기
 */
export function previewTicketPricingImpact(
  career: CareerSave,
  teamId: TeamId,
  candidatePricing: TicketPricingConfig,
  dayContext: TicketDayContext = '평일'
): {
  weightedAvgPriceKrw: number;
  expectedAttendance: number;
  effectiveCapacity: number;
  occupancyPct: number;
  expectedGameGrossBillion: number;
  expectedGameClubShareBillion: number;
  expectedSeasonTicketRevenueBillion: number;
  fanSatisfactionDelta: number;
} {
  const st = getTeamStadium(career, teamId);
  const effectiveCapacity = getStadiumEffectiveCapacity(st);
  const homeInfo = KBO_TEAMS[teamId];
  const teamState = career.teams[teamId];
  const pop = (teamState?.popularity ?? homeInfo.basePopularity ?? 74) / 100;
  const ops = career.stadiumSystem?.teamOps?.[teamId];
  const isSharedSt = (st.homeTeams?.length ?? 0) > 1;
  const effectiveFanSat = clamp(
    (st.fanSatisfaction ?? 78) + (isSharedSt ? (ops?.ticketPricingFanShift ?? 0) : 0),
    25,
    100
  );
  const fanSat = effectiveFanSat / 100;
  const facBoost = 0.92 + (st.facilityGrade / 100) * 0.16;
  const elast = computeTicketPriceElasticity(teamId, candidatePricing, dayContext);
  const dayBonus =
    dayContext === '포스트시즌' ? 1.35 : dayContext === '특별경기' ? 1.22 : dayContext === '주말' ? 1.15 : 0.96;

  const occ = clamp(
    pop * (homeInfo.ticketDemandMultiplier ?? 1.0) * (0.86 + fanSat * 0.24) * facBoost * elast.demandMult * dayBonus * 0.92,
    0.35,
    1.0
  );
  const expectedAttendance = Math.min(effectiveCapacity, Math.round(effectiveCapacity * occ));
  const expectedGameGrossBillion = round3((expectedAttendance * elast.weightedPriceKrw) / 100_000_000);
  // KBO 공식 홈 배분(72%) · 부가세/할인 · 발권/경호/리그 수수료 공제 후 구단 운영 권한 배분율 적용
  const expectedGameClubShareBillion = round3(expectedGameGrossBillion * 0.36 * st.clubRevenueShareRate);
  // 시즌 홈경기 수 기준 (10구단 72홈 / 11구단 70홈 · 평일 55%, 주말 35%, 특별경기 10% 가중)
  const seasonHomeGames = Math.max(1, Math.round((career.totalRegularGames || 144) / 2));
  const expectedSeasonTicketRevenueBillion = round2(
    expectedGameClubShareBillion * seasonHomeGames * (dayContext === '평일' ? 1.08 : 0.96)
  );

  return {
    weightedAvgPriceKrw: elast.weightedPriceKrw,
    expectedAttendance,
    effectiveCapacity,
    occupancyPct: Number(((expectedAttendance / Math.max(1, effectiveCapacity)) * 100).toFixed(1)),
    expectedGameGrossBillion,
    expectedGameClubShareBillion,
    expectedSeasonTicketRevenueBillion,
    fanSatisfactionDelta: elast.fanSatisfactionDelta,
  };
}

export const TICKET_CONTEXT_MULTIPLIER_BOUNDS: Record<
  TicketDayContext,
  { min: number; max: number }
> = {
  평일: { min: 0.75, max: 1.35 },
  주말: { min: 0.9, max: 1.65 },
  특별경기: { min: 1.0, max: 1.85 },
  포스트시즌: { min: 1.1, max: 2.3 },
};

export function updateTeamTicketPricing(
  career: CareerSave,
  nextPricing: TicketPricingConfig
): { nextCareer: CareerSave; message: string } {
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  const st = sys.stadiums[ops.currentStadiumId];

  const cleanBase = {} as Record<TicketSeatTierKey, number>;
  for (const tier of TICKET_SEAT_TIERS) {
    const raw = nextPricing.basePricesKrw[tier.key] ?? tier.defaultPriceKrw;
    cleanBase[tier.key] = Math.round(clamp(raw, tier.minPriceKrw, tier.maxPriceKrw) / 500) * 500;
  }
  const cleanMult: Record<TicketDayContext, number> = {
    평일: Number(
      clamp(
        nextPricing.contextMultipliers.평일 ?? 1.0,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.평일.min,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.평일.max
      ).toFixed(2)
    ),
    주말: Number(
      clamp(
        nextPricing.contextMultipliers.주말 ?? 1.18,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.주말.min,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.주말.max
      ).toFixed(2)
    ),
    특별경기: Number(
      clamp(
        nextPricing.contextMultipliers.특별경기 ?? 1.32,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.특별경기.min,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.특별경기.max
      ).toFixed(2)
    ),
    포스트시즌: Number(
      clamp(
        nextPricing.contextMultipliers.포스트시즌 ?? 1.65,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.포스트시즌.min,
        TICKET_CONTEXT_MULTIPLIER_BOUNDS.포스트시즌.max
      ).toFixed(2)
    ),
  };

  ops.pricing = {
    basePricesKrw: cleanBase,
    contextMultipliers: cleanMult,
    seatShares: { ...ops.pricing.seatShares },
  };

  // 기존 재정 티켓 정책 라벨도 근사 동기화 (기존 UI/시스템 호환)
  const elast = computeTicketPriceElasticity(tid, ops.pricing, '평일');
  if (elast.priceRatio >= 1.12) next.finances.ticketPricePolicy = '프리미엄';
  else if (elast.priceRatio <= 0.91) next.finances.ticketPricePolicy = '저가';
  else next.finances.ticketPricePolicy = '표준';

  // 입장권 가격 정책의 팬 만족도 보정치 반영 (공동 구장은 구단별로 격리하여 타 구단 관중/만족도 상호 오염 방지)
  const pricingFanShift = Math.round(clamp(elast.fanSatisfactionDelta * 0.35, -15, 12));
  ops.ticketPricingFanShift = pricingFanShift;
  if (st) {
    const isSharedStadium = (st.homeTeams?.length ?? 0) > 1;
    if (!isSharedStadium) {
      st.ticketPricingFanShift = pricingFanShift;
      recomputeStadiumCompositeScoresInPlace(st);
    }
  }

  next.transactionLogs.unshift({
    id: `tx-ticket-price-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '재정',
    teamId: tid,
    summary: `[입장권 가격 조정] 평균 객단가 ${elast.weightedPriceKrw.toLocaleString()}원 (수요 보정 ${Math.round((elast.demandMult - 1) * 100)}%)`,
  });
  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    message: `입장권 가격이 적용되었습니다 (평일 평균 ${elast.weightedPriceKrw.toLocaleString()}원).`,
  };
}

/**
 * 17개 요소를 종합 반영하는 경기별 동적 관중 산출 (최대 수용 인원 초과 절대 불가)
 */
export function computeDynamicGameAttendance(
  career: CareerSave,
  params: {
    homeTeam: TeamId;
    awayTeam: TeamId;
    date: string;
    round: number;
    isPostseason: boolean;
    postseasonRound?: CareerSave['postseason']['currentRound'];
    weather?: GameRecord['weather'];
    seriesNewsAttMult?: number;
    rng: SeededRng;
  }
): {
  spectators: number;
  effectiveCapacity: number;
  maxCapacity: number;
  attendanceRatio: number;
  isSellout: boolean;
  dayContext: TicketDayContext;
  stadiumId: string;
  stadiumName: string;
  isOpeningSpecial: boolean;
} {
  const {
    homeTeam,
    awayTeam,
    date,
    round,
    isPostseason,
    postseasonRound,
    weather,
    seriesNewsAttMult = 1.0,
    rng,
  } = params;

  const st = getTeamStadium(career, homeTeam);
  const ops = career.stadiumSystem?.teamOps[homeTeam];
  const effectiveCapacity = getStadiumEffectiveCapacity(st);
  const maxCapacity = st.maxCapacity;
  const isOpeningSpecial = Boolean(ops?.pendingOpeningGameStadiumId === st.stadiumId);

  // 날짜/요일/공휴일/특별경기 판별
  let isWeekend = false;
  let isFriday = false;
  let isHoliday = false;
  const dm = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dm) {
    const dow = new Date(Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]))).getUTCDay();
    isWeekend = dow === 0 || dow === 6;
    isFriday = dow === 5;
    isHoliday = KOREAN_HOLIDAY_MMDD.has(`${dm[2]}-${dm[3]}`);
  }

  const rivalryProfile = getRivalryEffectProfile(career, awayTeam, homeTeam);
  const isRivalry = Boolean(rivalryProfile && rivalryProfile.attendanceMult > 1.02);
  const hasRetirementEvent = Boolean(
    (career.retirementCeremonies ?? []).some((c) => c.teamId === homeTeam && c.season === career.season && !c.acknowledged)
  );
  const isSpecialEvent = isOpeningSpecial || round <= 3 || isHoliday || hasRetirementEvent || isRivalry;

  const dayContext: TicketDayContext = isPostseason
    ? '포스트시즌'
    : isSpecialEvent
      ? '특별경기'
      : isWeekend
        ? '주말'
        : '평일';

  // 신구장 개장 첫 경기 또는 한국시리즈는 만원 매진
  if (isOpeningSpecial) {
    return {
      spectators: effectiveCapacity,
      effectiveCapacity,
      maxCapacity,
      attendanceRatio: 1.0,
      isSellout: true,
      dayContext: '특별경기',
      stadiumId: st.stadiumId,
      stadiumName: st.temporaryVenueName ?? st.name,
      isOpeningSpecial: true,
    };
  }

  if (isPostseason) {
    const psRatio =
      postseasonRound === 'KOREAN_SERIES'
        ? 1.0
        : Math.min(1.0, 0.94 + rng.next() * 0.07);
    const spectators = Math.min(effectiveCapacity, Math.round(effectiveCapacity * psRatio));
    return {
      spectators,
      effectiveCapacity,
      maxCapacity,
      attendanceRatio: spectators / Math.max(1, effectiveCapacity),
      isSellout: spectators >= Math.round(effectiveCapacity * 0.99),
      dayContext: '포스트시즌',
      stadiumId: st.stadiumId,
      stadiumName: st.temporaryVenueName ?? st.name,
      isOpeningSpecial: false,
    };
  }

  const homeInfo = KBO_TEAMS[homeTeam];
  const awayInfo = KBO_TEAMS[awayTeam];
  const homeTeamState = career.teams[homeTeam];
  const awayTeamState = career.teams[awayTeam];

  // 1) 구단 인기도 & 상대 구단 인기도
  const homePop = clamp((homeTeamState?.popularity ?? homeInfo.basePopularity ?? 72) / 100, 0.55, 1.12);
  const awayPop = clamp((awayTeamState?.popularity ?? awayInfo.basePopularity ?? 72) / 100, 0.55, 1.12);
  const awayVisitorMult = 0.96 + Math.max(0, awayPop - 0.62) * 0.28 + Math.max(0, (awayInfo.ticketDemandMultiplier ?? 1.0) - 1.0) * 0.22;

  // 2) 리그 순위·최근 성적·연승/연패·포스트시즌 경쟁
  let rankMult = 1.0;
  let streakMult = 1.0;
  let raceMult = 1.0;
  if (career.gamesLedger.length >= 15) {
    const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
    const myRow = standings.find((r) => r.teamId === homeTeam);
    if (myRow) {
      rankMult = myRow.rank <= 2 ? 1.10 : myRow.rank <= 5 ? 1.04 : myRow.rank <= 7 ? 0.97 : 0.90;
      const streakNum = Number((myRow.streak ?? '').replace(/[^\d]/g, '')) || 0;
      if ((myRow.streak ?? '').includes('연승') && streakNum >= 3) {
        streakMult = Math.min(1.12, 1 + streakNum * 0.018);
      } else if ((myRow.streak ?? '').includes('연패') && streakNum >= 3) {
        streakMult = Math.max(0.86, 1 - streakNum * 0.02);
      }
      if (round >= 105 && myRow.rank <= 7) {
        raceMult = 1.09;
      }
    }
  }

  // 3) 프랜차이즈 스타 / 인기 주전 출전 / 신인 스타 등장
  const active1st = Object.values(career.players).filter(
    (p) => p.teamId === homeTeam && p.rosterTier === '1군' && !p.injury
  );
  const lineupSet = new Set([...(homeTeamState?.lineupOrder ?? []), ...(homeTeamState?.rotationOrder ?? [])]);
  const franchiseStars = active1st.filter((p) => p.ability >= 84 && lineupSet.has(p.id)).length;
  const rookieStars = active1st.filter((p) => p.age <= 22 && p.ability >= 73).length;
  const starMult = Math.min(1.14, 1 + franchiseStars * 0.028 + Math.min(2, rookieStars) * 0.02);

  // 4) 라이벌 경기, 요일/공휴일, 특별 이벤트
  const rivalryMult = rivalryProfile ? rivalryProfile.attendanceMult : 1.0;
  const weekdayMult = isHoliday ? 1.18 : isWeekend ? 1.16 : isFriday ? 1.08 : 0.96;
  const eventMult = (round <= 6 ? 1.09 : 1.0) * (hasRetirementEvent ? 1.10 : 1.0);

  // 5) 날씨 (돔구장은 우천·폭염 영향 0%)
  const isDome = st.stadiumType === '돔구장' || st.stadiumType === '개폐식돔';
  const isRainy = Boolean(weather && !isDome && /비|우천|소나기/.test(weather.condition ?? ''));
  const weatherMult = isDome ? 1.04 : isRainy ? 0.88 : 1.0;

  // 6) 입장권 가격 탄력성, 팬 만족도, 시설 등급
  const pricing = ops?.pricing ?? createDefaultTicketPricing(homeTeam);
  const priceElast = computeTicketPriceElasticity(homeTeam, pricing, dayContext);
  const isSharedSt = (st.homeTeams?.length ?? 0) > 1;
  const effectiveFanSat = clamp(
    (st.fanSatisfaction ?? 76) + (isSharedSt ? (ops?.ticketPricingFanShift ?? 0) : 0),
    25,
    100
  );
  const fanSatMult = 0.86 + (effectiveFanSat / 100) * 0.26;
  const facilityMult = 0.91 + ((st.facilityGrade ?? 75) / 100) * 0.16;
  const newsMult = homeTeam === career.playerTeamId ? seriesNewsAttMult : 1.0;

  const rawRatio =
    homePop *
    (homeInfo.ticketDemandMultiplier ?? 1.0) *
    awayVisitorMult *
    rankMult *
    streakMult *
    raceMult *
    starMult *
    rivalryMult *
    weekdayMult *
    eventMult *
    weatherMult *
    priceElast.demandMult *
    fanSatMult *
    facilityMult *
    newsMult *
    (0.77 + rng.next() * 0.16);

  const attendanceRatio = clamp(rawRatio, 0.36, 1.0);
  const spectators = Math.min(effectiveCapacity, Math.round(effectiveCapacity * attendanceRatio));

  return {
    spectators,
    effectiveCapacity,
    maxCapacity,
    attendanceRatio: spectators / Math.max(1, effectiveCapacity),
    isSellout: spectators >= Math.round(effectiveCapacity * 0.985),
    dayContext,
    stadiumId: st.stadiumId,
    stadiumName: st.temporaryVenueName ?? st.name,
    isOpeningSpecial: false,
  };
}

/**
 * 경기 종료 후 스타디움 관중·수익·지출·구장 역사를 1회만 정산 (settledGameIds로 중복 정산 원천 차단)
 */
export function settleStadiumGameAttendanceAndFinanceInPlace(
  career: CareerSave,
  params: {
    game: GameRecord;
    dayContext: TicketDayContext;
    effectiveCapacity: number;
    maxCapacity: number;
    isSellout: boolean;
    firstHitPlayerName?: string;
    firstHrPlayerName?: string;
  }
): {
  settled: boolean;
  clubTicketShareBillion: number;
  clubAncillaryRevenueBillion: number;
  clubTotalRevenueBillion: number;
  gameOperatingCostBillion: number;
} {
  const sys = ensureStadiumSystemInPlace(career);
  const { game, dayContext, effectiveCapacity, maxCapacity, isSellout } = params;

  if (sys.settledGameIds.includes(game.id)) {
    return {
      settled: false,
      clubTicketShareBillion: 0,
      clubAncillaryRevenueBillion: 0,
      clubTotalRevenueBillion: 0,
      gameOperatingCostBillion: 0,
    };
  }
  sys.settledGameIds.push(game.id);
  if (sys.settledGameIds.length > 4000) {
    sys.settledGameIds = sys.settledGameIds.slice(-3000);
  }

  const homeTeam = game.homeTeam;
  const ops = sys.teamOps[homeTeam];
  const st = ops ? sys.stadiums[ops.currentStadiumId] : undefined;
  if (!ops || !st) {
    return {
      settled: false,
      clubTicketShareBillion: 0,
      clubAncillaryRevenueBillion: 0,
      clubTotalRevenueBillion: 0,
      gameOperatingCostBillion: 0,
    };
  }

  const spectators = Math.min(effectiveCapacity, Math.max(0, game.attendance ?? 0));
  const avgPriceKrw = computeWeightedTicketPriceKrw(ops.pricing, dayContext);
  const facEff = getStadiumFacilityEffects(career, homeTeam);

  // 수익 세부 산출 (억 원 — KBO 홈 72% 배분 및 발권/경호 수수료 공제 반영, 시즌권 중복 집계 차단)
  const grossTicketsB = (spectators * avgPriceKrw) / 100_000_000;
  const kboHomeGateNetRate = 0.36;
  const vipShareRatio =
    (ops.pricing.seatShares.premium ?? 0.055) +
    (ops.pricing.seatShares.vip ?? 0.03) +
    (ops.pricing.seatShares.skybox ?? 0.015);
  const vipMult = 1 + (st.facilities.premiumSeats.grade - 65) * 0.006;
  const vipGrossB = grossTicketsB * Math.min(0.32, vipShareRatio * 2.1 * vipMult);
  const seasonTicketGrossB = grossTicketsB * 0.14;
  const regularTicketsB = Math.max(0, grossTicketsB - vipGrossB - seasonTicketGrossB);

  const concessionsB = ((spectators * facEff.concessionPerFanKrw) / 100_000_000) * 0.34;
  const merchB = ((spectators * facEff.merchPerFanKrw) / 100_000_000) * 0.42;
  const adBoardFactor = 0.75 + (st.facilities.scoreboard.grade / 100) * 0.55;
  const advertisingB = (KBO_TEAMS[homeTeam].basePopularity / 80) * 0.065 * adBoardFactor;
  const seasonHomeGames = Math.max(1, Math.round((career.totalRegularGames || 144) / 2));
  const isNamingActive =
    Boolean(st.namingSponsor) &&
    (!st.namingRightsEndSeason || career.season <= st.namingRightsEndSeason);
  const namingPerGameB = isNamingActive ? (st.namingRightsAnnualBillion ?? 0) / seasonHomeGames : 0;
  const otherOpsB =
    (st.stadiumType === '돔구장' || st.stadiumType === '개폐식돔' ? 0.048 : 0.018) *
    (st.facilityGrade / 80);

  const share = st.clubRevenueShareRate;
  const clubRegTickets = round3(regularTicketsB * kboHomeGateNetRate * share);
  const clubVip = round3(vipGrossB * kboHomeGateNetRate * share);
  const clubSeasonTix = round3(seasonTicketGrossB * kboHomeGateNetRate * share);
  const clubConcessions = round3(concessionsB * share);
  const clubMerch = round3(merchB * Math.min(1.0, share + 0.08));
  const clubAdv = round3(advertisingB * share);
  const clubNaming = round3(namingPerGameB);
  const clubOther = round3(otherOpsB * share);

  const rev = ops.seasonFinance.revenue;
  rev.ticketsBillion = round3(rev.ticketsBillion + clubRegTickets);
  rev.vipSkyboxBillion = round3(rev.vipSkyboxBillion + clubVip);
  rev.seasonTicketsBillion = round3(rev.seasonTicketsBillion + clubSeasonTix);
  rev.concessionsBillion = round3(rev.concessionsBillion + clubConcessions);
  rev.merchandiseBillion = round3(rev.merchandiseBillion + clubMerch);
  rev.advertisingBillion = round3(rev.advertisingBillion + clubAdv);
  rev.namingRightsBillion = round3(rev.namingRightsBillion + clubNaming);
  rev.otherOpsBillion = round3(rev.otherOpsBillion + clubOther);

  // 경기당 구장 운영비·유지보수비·냉난방비·임대료 분할 기장
  const exp = ops.seasonFinance.expense;
  const opCost = round3(0.055 + (spectators / 25000) * 0.035);
  const maintCost = round3((st.annualMaintenanceBillion / seasonHomeGames) * (1 + st.aging * 0.004));
  const utilBase = st.stadiumType === '돔구장' || st.stadiumType === '개폐식돔' ? 0.065 : 0.032;
  const utilEff = 1.12 - (st.facilities.lighting.grade + st.facilities.hvac.grade) / 400;
  const utilCost = round3(utilBase * utilEff);
  const rentCost = round3(st.annualRentBillion / seasonHomeGames);

  exp.operationsBillion = round3(exp.operationsBillion + opCost);
  exp.maintenanceBillion = round3(exp.maintenanceBillion + maintCost);
  exp.utilitiesBillion = round3(exp.utilitiesBillion + utilCost);
  exp.rentBillion = round3(exp.rentBillion + rentCost);

  const clubTotalRev = round3(
    clubRegTickets + clubVip + clubSeasonTix + clubConcessions + clubMerch + clubAdv + clubNaming + clubOther
  );
  const clubTicketShare = round3(clubRegTickets + clubVip + clubSeasonTix);
  const gameOpCost = round3(opCost + maintCost + utilCost + rentCost);

  // 관중 기록 (구단별 완전 분리 — 잠실 LG/두산 분리 누적!)
  ops.seasonAttendanceTotal += spectators;
  ops.seasonHomeGames += 1;
  ops.cumulativeAttendance += spectators;
  if (isSellout) {
    ops.seasonSellouts += 1;
    ops.cumulativeSellouts += 1;
  }
  if (spectators > ops.maxSingleGameAttendance) {
    ops.maxSingleGameAttendance = spectators;
    ops.maxAttendanceDate = game.date;
  }
  ops.recentAttendanceLogs.unshift({
    gameId: game.id,
    season: career.season,
    date: game.date,
    round: game.round,
    homeTeam,
    awayTeam: game.awayTeam,
    stadiumId: st.stadiumId,
    spectators,
    effectiveCapacity,
    maxCapacity,
    occupancyPct: Number(((spectators / Math.max(1, effectiveCapacity)) * 100).toFixed(1)),
    isSellout,
    dayContext,
    weatherLabel:
      game.weather?.condition ??
      (st.stadiumType === '돔구장' || st.stadiumType === '개폐식돔' ? '돔 실내' : '맑음'),
    grossRevenueBillion: round3(grossTicketsB + concessionsB + merchB),
    clubShareRevenueBillion: clubTotalRev,
  });
  if (ops.recentAttendanceLogs.length > 80) {
    ops.recentAttendanceLogs = ops.recentAttendanceLogs.slice(0, 80);
  }

  // 물리적 구장 역사 기록 갱신 (잠실은 공동 역사 보존 + 구단별 로그는 분리)
  const hist = sys.histories[st.stadiumId];
  if (hist) {
    hist.lastGameDate = game.date;
    hist.totalCumulativeAttendance += spectators;
    if (isSellout) hist.totalSellouts += 1;
    if (spectators > hist.maxSingleGameAttendance) {
      hist.maxSingleGameAttendance = spectators;
      hist.maxAttendanceDate = game.date;
      hist.maxAttendanceMatchup = `${game.awayTeam} vs ${homeTeam}`;
    }
    if (!hist.firstHit && params.firstHitPlayerName) {
      hist.firstHit = {
        date: game.date,
        season: career.season,
        teamId: homeTeam,
        playerName: params.firstHitPlayerName,
        opponentTeamId: game.awayTeam,
        detail: `${params.firstHitPlayerName} (${game.date} ${game.awayTeam}전)`,
      };
    }
    if (!hist.firstHomeRun && params.firstHrPlayerName) {
      hist.firstHomeRun = {
        date: game.date,
        season: career.season,
        teamId: homeTeam,
        playerName: params.firstHrPlayerName,
        opponentTeamId: game.awayTeam,
        detail: `${params.firstHrPlayerName} (${game.date} ${game.awayTeam}전)`,
      };
    }
    if (!hist.firstWin && game.winner === homeTeam) {
      hist.firstWin = {
        date: game.date,
        season: career.season,
        teamId: homeTeam,
        opponentTeamId: game.awayTeam,
        detail: `${KBO_TEAMS[homeTeam].shortName} ${game.homeRuns}:${game.awayRuns} 승 (${game.date} ${game.awayTeam}전)`,
      };
    }
    if (game.isPostseason && game.postseasonRound === 'KOREAN_SERIES') {
      const existingKs = hist.koreanSeriesHosted.find((k) => k.season === career.season);
      if (existingKs) {
        existingKs.games += 1;
      } else {
        hist.koreanSeriesHosted.unshift({ season: career.season, games: 1 });
      }
    }
  }

  // 신구장 개장 첫 경기 특별 마일스톤 기록
  if (ops.pendingOpeningGameStadiumId === st.stadiumId) {
    ops.pendingOpeningGameStadiumId = null;
    const ev = sys.openingEvents.find((e) => e.stadiumId === st.stadiumId && e.teamId === homeTeam);
    if (ev) {
      ev.openingSellout = isSellout;
      if (params.firstHitPlayerName) ev.firstHitNote = `${params.firstHitPlayerName} (개장전 첫 안타)`;
      if (params.firstHrPlayerName) ev.firstHrNote = `${params.firstHrPlayerName} (신구장 1호 홈런)`;
      if (game.winner === homeTeam) {
        ev.firstWinNote = `${KBO_TEAMS[homeTeam].shortName} ${game.homeRuns}:${game.awayRuns} 개장전 승리!`;
      }
    }
    pushNews(career, {
      date: game.date,
      category: '구단사건',
      headline: `[신구장 개장 홈 개막전] ${st.name}, ${spectators.toLocaleString()}명 만원 관중 속 성황리 개막!`,
      body: `${KBO_TEAMS[homeTeam].name}의 새 홈구장 '${st.name}' 첫 공식 경기가 ${isSellout ? '전석 매진' : `${spectators.toLocaleString()}명 입장`}으로 열렸습니다.${params.firstHrPlayerName ? ` 역사적인 1호 홈런은 ${params.firstHrPlayerName} 선수가 터뜨렸습니다.` : ''}`,
      teamId: homeTeam,
      isHighlight: true,
    });
  }

  // 구장 사용에 따른 미세 노후화 (경기당 ~0.06 포인트, 72경기 시즌 ~4~5 포인트)
  for (const key of Object.keys(st.facilities) as StadiumFacilityKey[]) {
    st.facilities[key].condition = Number(Math.max(20, st.facilities[key].condition - 0.055).toFixed(2));
  }
  recomputeStadiumCompositeScoresInPlace(st);

  const clubAncillaryRev = round3(clubConcessions + clubAdv + clubNaming + clubOther);

  return {
    settled: true,
    clubTicketShareBillion: clubTicketShare,
    clubAncillaryRevenueBillion: clubAncillaryRev,
    clubTotalRevenueBillion: clubTotalRev,
    gameOperatingCostBillion: gameOpCost,
  };
}

/**
 * 한국시리즈 우승 확정 경기 개최 구장의 역사 기록에 우승 기록을 누적합니다.
 */
export function recordStadiumChampionshipWonInPlace(
  career: CareerSave,
  stadiumId: string | undefined,
  championTeamId: TeamId,
  season: number
): void {
  const sys = ensureStadiumSystemInPlace(career);
  const resolvedId = stadiumId ?? sys.teamOps[championTeamId]?.currentStadiumId;
  if (!resolvedId) return;
  const hist = sys.histories[resolvedId];
  if (!hist) return;
  if (!hist.championshipsWonHere.some((c) => c.season === season && c.teamId === championTeamId)) {
    hist.championshipsWonHere.unshift({ season, teamId: championTeamId });
  }
}

/**
 * 스타디움 지출(유지보수 · 시설 개선 · 증축 · 신구장 착공 · 대출 상환)을 구단 보유 현금과 재정 원장에 일괄 반영합니다.
 */
function spendClubCashForStadiumInPlace(
  career: CareerSave,
  amountBillion: number,
  options?: { allowDeficit?: boolean }
): void {
  if (amountBillion <= 0) return;
  if (career.finances.cashBalanceBillion === null) {
    if (options?.allowDeficit) {
      career.finances.krwUnpaidBillion = round2(
        (career.finances.krwUnpaidBillion ?? 0) + amountBillion
      );
      if (!career.finances.obligations) career.finances.obligations = [];
      career.finances.obligations.unshift({
        id: `ob-stadium-${Date.now()}-${Math.round(amountBillion * 100)}`,
        label: '스타디움 대출 원리금 상환',
        currency: 'KRW',
        amount: amountBillion,
        paidAmount: 0,
      });
      return;
    }
    throw new Error('먼저 재정 탭에서 구단 기본 운영자금을 편성하세요. (스타디움 비용은 보유 현금에서 차감됩니다.)');
  }
  if (!options?.allowDeficit && career.finances.cashBalanceBillion < amountBillion) {
    throw new Error(
      `보유 현금이 부족합니다. (필요 ${amountBillion.toFixed(1)}억 원 / 현재 보유 현금 ${career.finances.cashBalanceBillion.toFixed(1)}억 원)`
    );
  }
  career.finances.cashBalanceBillion = round2(career.finances.cashBalanceBillion - amountBillion);
  career.finances.seasonExpenseBillion = round2(
    (career.finances.seasonExpenseBillion ?? 0) + amountBillion
  );
  career.finances.operatingExpenseBillion = round2(
    (career.finances.operatingExpenseBillion ?? 0) + amountBillion
  );
  career.finances.krwCashPaidBillion = round2(
    (career.finances.krwCashPaidBillion ?? 0) + amountBillion
  );
  if (career.finances.cashBalanceBillion < 0) {
    career.finances.cumulativeDeficitBillion = round2(Math.abs(career.finances.cashBalanceBillion));
    career.finances.spendingFrozenReason = `구단 운영 적자(${career.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
  }
}

/**
 * 시설 유지보수/업그레이드 비용 및 공사 기간 단일 계산 함수 (UI·엔진 공통 사용)
 */
export function getFacilityActionQuote(
  meta: { maintenanceBaseBillion: number; upgradeBaseBillion: number; upgradeDays: number },
  facility: { condition: number; grade: number },
  mode: 'MAINTAIN' | 'UPGRADE'
): { costBillion: number; durationDays: number } {
  const costBillion =
    mode === 'MAINTAIN'
      ? round2(meta.maintenanceBaseBillion * (1 + (100 - facility.condition) / 90))
      : round2(meta.upgradeBaseBillion * (0.8 + facility.grade / 110));
  const durationDays = mode === 'MAINTAIN' ? 7 : meta.upgradeDays;
  return { costBillion, durationDays };
}

/**
 * 시설 유지보수 (상태 회복) 또는 시설 업그레이드 (등급 상승) 착수
 * - 선수단 샐러리캡과 완전 별도 처리 (구단 재정 현금/스타디움 지출로만 반영)
 */
export function startStadiumFacilityAction(
  career: CareerSave,
  facilityKey: StadiumFacilityKey,
  mode: 'MAINTAIN' | 'UPGRADE'
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const meta = STADIUM_FACILITY_CATALOG.find((m) => m.key === facilityKey);
  if (!meta) throw new Error('유효하지 않은 시설 항목입니다.');

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  const st = sys.stadiums[ops.currentStadiumId];
  if (!st) throw new Error('홈구장 정보를 찾을 수 없습니다.');

  const curFac = st.facilities[facilityKey];
  const hasAnyActiveWorkOnFacility = Object.values(sys.teamOps).some(
    (teamOp) =>
      teamOp &&
      teamOp.currentStadiumId === st.stadiumId &&
      teamOp.activeWorks.some((w) => w.facilityKey === facilityKey && w.status === '진행중')
  );
  if (hasAnyActiveWorkOnFacility) {
    throw new Error(`'${meta.label}'은(는) 이미 공사가 진행 중입니다.`);
  }
  if (mode === 'MAINTAIN' && curFac.condition >= 98) {
    throw new Error(`'${meta.label}' 상태가 이미 최상(${Math.round(curFac.condition)})입니다.`);
  }
  if (mode === 'UPGRADE' && curFac.grade >= 98) {
    throw new Error(`'${meta.label}' 등급이 이미 최고 수준(${curFac.grade})입니다.`);
  }

  const { costBillion, durationDays } = getFacilityActionQuote(meta, curFac, mode);

  const dateIso = getCareerCurrentIsoDate(next);
  spendClubCashForStadiumInPlace(next, costBillion);
  if (mode === 'MAINTAIN') {
    ops.seasonFinance.expense.maintenanceBillion = round2(
      ops.seasonFinance.expense.maintenanceBillion + costBillion
    );
  } else {
    ops.seasonFinance.expense.facilityUpgradesBillion = round2(
      ops.seasonFinance.expense.facilityUpgradesBillion + costBillion
    );
  }

  const work: ActiveFacilityOrExpansionWork = {
    id: `work-fac-${facilityKey}-${Date.now()}`,
    teamId: tid,
    stadiumId: st.stadiumId,
    kind: mode === 'MAINTAIN' ? 'FACILITY_MAINTENANCE' : 'FACILITY_UPGRADE',
    facilityKey,
    title: `${meta.label} ${mode === 'MAINTAIN' ? '정기 유지보수' : '시설 업그레이드'}`,
    costBillion,
    startDate: dateIso,
    totalDays: durationDays,
    elapsedDays: 0,
    status: '진행중',
    seatReductionDuringWork: 0,
    gradeDelta: mode === 'UPGRADE' ? 7 : 0,
    conditionRestore: mode === 'MAINTAIN' ? 28 : 18,
  };
  ops.activeWorks.push(work);

  next.transactionLogs.unshift({
    id: `tx-fac-${Date.now()}`,
    date: dateIso,
    type: '재정',
    teamId: tid,
    summary: `[스타디움 ${mode === 'MAINTAIN' ? '유지보수' : '시설 개선'}] ${st.name} · ${meta.label} (${costBillion.toFixed(1)}억 원 · ${durationDays}일)`,
  });
  next.updatedAt = new Date().toISOString();

  return {
    nextCareer: next,
    backupSnapshot,
    message: `${st.name} '${meta.label}' ${mode === 'MAINTAIN' ? '유지보수' : '업그레이드'}에 착수했습니다 (보유 현금 -${costBillion.toFixed(1)}억 원 · 잔액 ${(next.finances.cashBalanceBillion ?? 0).toFixed(1)}억 원 · ${durationDays}일 소요).`,
  };
}

/**
 * 구장 증축·리모델링 가능 여부 점검 (구조·부지 제한 반영)
 */
export function getExpansionProjectAvailability(
  career: CareerSave,
  teamId: TeamId,
  projectId: StadiumExpansionProjectId
): { allowed: boolean; reason: string } {
  const meta = STADIUM_EXPANSION_CATALOG.find((p) => p.id === projectId);
  if (!meta) return { allowed: false, reason: '알 수 없는 공사 항목입니다.' };

  const st = getTeamStadium(career, teamId);
  const sys = career.stadiumSystem;
  const ops = sys?.teamOps[teamId];

  if (ops?.activeWorks.some((w) => w.kind === 'EXPANSION' && w.status === '진행중')) {
    return { allowed: false, reason: '현재 다른 구장 증축/리모델링 공사가 진행 중입니다.' };
  }
  const otherTeamExpansionOnSameStadium = sys
    ? Object.values(sys.teamOps).some(
        (otherOps) =>
          otherOps.teamId !== teamId &&
          otherOps.activeWorks.some(
            (w) => w.kind === 'EXPANSION' && w.status === '진행중' && w.stadiumId === st.stadiumId
          )
      )
    : false;
  if (otherTeamExpansionOnSameStadium) {
    return {
      allowed: false,
      reason: `공동 사용 구장(${st.name})에서 타 구단의 증축·리모델링 공사가 진행 중입니다.`,
    };
  }
  if (meta.requiresExpandableSite && !st.canExpandSeats) {
    return { allowed: false, reason: `${st.name}은(는) 부지·구조 조건상 대규모 관중석 증축이 불가합니다.` };
  }
  if (meta.capacityDelta > 0 && st.maxCapacity + meta.capacityDelta > st.siteMaxCapacity) {
    return {
      allowed: false,
      reason: `부지 최대 수용 한계(${st.siteMaxCapacity.toLocaleString()}석)를 초과합니다. (현재 ${st.maxCapacity.toLocaleString()}석)`,
    };
  }
  if (meta.requiresOutdoorNoRoof) {
    if (!st.canAddRoof) {
      return { allowed: false, reason: `${st.name}은(는) 구조상 추가 지붕 설치가 제한되어 있습니다.` };
    }
    if (st.stadiumType === '돔구장' || st.stadiumType === '개폐식돔') {
      return { allowed: false, reason: '이미 돔 지붕 구조가 적용된 구장입니다.' };
    }
  }
  return { allowed: true, reason: '시공 가능' };
}

/**
 * 구장 증축·리모델링 착수 (공사 중 좌석 제한 또는 임시 홈구장 적용, 날짜 진행 시 완료 처리)
 */
export function startStadiumExpansionProject(
  career: CareerSave,
  projectId: StadiumExpansionProjectId,
  customFenceDimensions?: Partial<StadiumDimensions>
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const meta = STADIUM_EXPANSION_CATALOG.find((p) => p.id === projectId);
  if (!meta) throw new Error('유효하지 않은 증축/리모델링 항목입니다.');

  const avail = getExpansionProjectAvailability(career, career.playerTeamId, projectId);
  if (!avail.allowed) throw new Error(avail.reason);

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  const st = sys.stadiums[ops.currentStadiumId];
  const dateIso = getCareerCurrentIsoDate(next);

  spendClubCashForStadiumInPlace(next, meta.costBillion);
  ops.seasonFinance.expense.expansionRemodelBillion = round2(
    ops.seasonFinance.expense.expansionRemodelBillion + meta.costBillion
  );

  // 공사 중 좌석 제한 또는 임시 홈구장 적용
  st.constructionSeatReduction = Math.max(st.constructionSeatReduction, meta.seatReductionDuringWork);
  if (meta.requiresTemporaryVenue) {
    st.temporaryVenueName = `${st.city.split(' ')[0]} 임시 홈구장 (공사 기간 운영)`;
  }

  const sanitizedFenceDimensions: Partial<StadiumDimensions> | undefined = customFenceDimensions
    ? sanitizeStadiumDimensionsInput({
        leftM: Number.isFinite(customFenceDimensions.leftM) ? customFenceDimensions.leftM! : st.dimensions.leftM,
        centerM: Number.isFinite(customFenceDimensions.centerM) ? customFenceDimensions.centerM! : st.dimensions.centerM,
        rightM: Number.isFinite(customFenceDimensions.rightM) ? customFenceDimensions.rightM! : st.dimensions.rightM,
        leftCenterM: Number.isFinite(customFenceDimensions.leftCenterM) ? customFenceDimensions.leftCenterM : undefined,
        rightCenterM: Number.isFinite(customFenceDimensions.rightCenterM) ? customFenceDimensions.rightCenterM : undefined,
        fenceHeightM: Number.isFinite(customFenceDimensions.fenceHeightM)
          ? customFenceDimensions.fenceHeightM!
          : st.dimensions.fenceHeightM,
      })
    : undefined;

  const work: ActiveFacilityOrExpansionWork = {
    id: `work-exp-${projectId}-${Date.now()}`,
    teamId: tid,
    stadiumId: st.stadiumId,
    kind: 'EXPANSION',
    expansionId: projectId,
    title: meta.label,
    costBillion: meta.costBillion,
    startDate: dateIso,
    totalDays: meta.durationDays,
    elapsedDays: 0,
    status: '진행중',
    seatReductionDuringWork: meta.seatReductionDuringWork,
    useTemporaryVenue: meta.requiresTemporaryVenue,
    capacityDelta: meta.capacityDelta,
    targetFenceDimensions: sanitizedFenceDimensions,
    targetStadiumType: meta.targetStadiumType,
  };
  ops.activeWorks.push(work);

  next.transactionLogs.unshift({
    id: `tx-exp-${Date.now()}`,
    date: dateIso,
    type: '재정',
    teamId: tid,
    summary: `[구장 증축·리모델링 착공] ${st.name} · ${meta.label} (${meta.costBillion.toFixed(1)}억 원 · ${meta.durationDays}일)`,
  });
  pushNews(next, {
    date: dateIso,
    category: '구단사건',
    headline: `[구장 공사 착공] ${KBO_TEAMS[tid].shortName}, ${st.name} '${meta.label}' 착수`,
    body: `${KBO_TEAMS[tid].name}가 ${meta.costBillion.toFixed(1)}억 원을 투입해 ${meta.label} 공사에 돌입했습니다. 예상 공기 ${meta.durationDays}일.${meta.requiresTemporaryVenue ? ' 대규모 공사 기간 중 임시 홈구장에서 경기를 치릅니다.' : meta.seatReductionDuringWork > 0 ? ` 공사 기간 중 약 ${meta.seatReductionDuringWork.toLocaleString()}석이 일시 제한됩니다.` : ''}`,
    teamId: tid,
    isHighlight: meta.costBillion >= 15,
  });

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    backupSnapshot,
    message: `${st.name} '${meta.label}' 공사를 착공했습니다 (보유 현금 -${meta.costBillion.toFixed(1)}억 원 · 잔액 ${(next.finances.cashBalanceBillion ?? 0).toFixed(1)}억 원 · ${meta.durationDays}일).`,
  };
}

/**
 * 야구장 규격 유효성 검증 & 신구장 사업비·유지비·공사기간·예상수익 실시간 계산
 */
export function calculateNewStadiumEconomics(
  teamId: TeamId,
  rawSpec: NewStadiumCustomSpec
): {
  sanitizedSpec: NewStadiumCustomSpec;
  totalCostBillion: number;
  estimatedAnnualMaintenanceBillion: number;
  estimatedAnnualRevenueBillion: number;
  totalBuildDays: number;
  parkFactors: StadiumParkFactors;
} {
  const design = findStadiumDesignById(rawSpec.designId) ?? getTeamStadiumDesigns(teamId)[0];
  const minCap = design?.minCapacity ?? 18000;
  const maxCap = design?.maxCapacity ?? 38000;

  const validStadiumTypes: StadiumType[] = ['개방형', '부분지붕형', '개폐식돔', '돔구장'];
  const safeStadiumType: StadiumType = validStadiumTypes.includes(rawSpec.stadiumType)
    ? rawSpec.stadiumType
    : design.stadiumType;

  const sanitizedDims = sanitizeStadiumDimensionsInput(rawSpec.dimensions);
  const sanitizedSpec: NewStadiumCustomSpec = {
    ...rawSpec,
    stadiumName: rawSpec.stadiumName.trim() || design.name,
    stadiumType: safeStadiumType,
    maxCapacity: Math.round(clamp(rawSpec.maxCapacity, minCap, Math.min(maxCap, KBO_STADIUM_SPEC_LIMITS.leagueCapacity.max)) / 100) * 100,
    dimensions: {
      ...sanitizedDims,
      asymmetryNote: rawSpec.dimensions.asymmetryNote,
    },
    premiumSeatRatioPct: Math.round(clamp(rawSpec.premiumSeatRatioPct, 8, 28)),
    skyboxCount: Math.round(clamp(rawSpec.skyboxCount, 10, 60)),
    playerFacilityGrade: Math.round(clamp(rawSpec.playerFacilityGrade, 72, 98)),
    fanAmenityGrade: Math.round(clamp(rawSpec.fanAmenityGrade, 72, 98)),
    namingRightsSponsor: (rawSpec.namingRightsSponsor ?? '').trim(),
    namingRightsAnnualBillion: round2(clamp(rawSpec.namingRightsAnnualBillion ?? 0, 0, 12)),
  };

  const typeCostMult =
    sanitizedSpec.stadiumType === '돔구장'
      ? 1.72
      : sanitizedSpec.stadiumType === '개폐식돔'
        ? 1.92
        : sanitizedSpec.stadiumType === '부분지붕형'
          ? 1.28
          : 1.0;

  const capacityCost = (sanitizedSpec.maxCapacity / 25000) * 120 * typeCostMult;
  const premiumCost = (sanitizedSpec.premiumSeatRatioPct - 10) * 1.4 + sanitizedSpec.skyboxCount * 0.45;
  const facCost = (sanitizedSpec.playerFacilityGrade - 75) * 0.65 + (sanitizedSpec.fanAmenityGrade - 75) * 0.7;
  const turfCost = sanitizedSpec.turfType === '하이브리드잔디' ? 4.5 : sanitizedSpec.turfType === '천연잔디' ? 2.5 : 1.5;

  const totalCostBillion = round2(clamp(capacityCost + premiumCost + facCost + turfCost, 95, 420));
  const totalBuildDays = Math.round(
    clamp(
      360 +
        (sanitizedSpec.stadiumType === '개폐식돔'
          ? 280
          : sanitizedSpec.stadiumType === '돔구장'
            ? 230
            : sanitizedSpec.stadiumType === '부분지붕형'
              ? 110
              : 0) +
        (sanitizedSpec.maxCapacity - 22000) / 110,
      340,
      820
    )
  );
  const estimatedAnnualMaintenanceBillion = round2(
    3.8 +
      (sanitizedSpec.maxCapacity / 25000) * 1.4 +
      (sanitizedSpec.stadiumType === '돔구장' || sanitizedSpec.stadiumType === '개폐식돔' ? 2.4 : 0.4) +
      (sanitizedSpec.fanAmenityGrade - 75) * 0.04
  );

  const teamPop = KBO_TEAMS[teamId].basePopularity / 85;
  const domeRevBonus = sanitizedSpec.stadiumType === '돔구장' || sanitizedSpec.stadiumType === '개폐식돔' ? 1.18 : 1.0;
  const estimatedAnnualRevenueBillion = round2(
    ((sanitizedSpec.maxCapacity / 24000) * 38 * teamPop * domeRevBonus) +
      sanitizedSpec.skyboxCount * 0.14 +
      sanitizedSpec.namingRightsAnnualBillion
  );

  const parkFactors = computeParkFactorsFromSpec(
    sanitizedSpec.dimensions,
    sanitizedSpec.stadiumType,
    sanitizedSpec.turfType
  );

  return {
    sanitizedSpec,
    totalCostBillion,
    estimatedAnnualMaintenanceBillion,
    estimatedAnnualRevenueBillion,
    totalBuildDays,
    parkFactors,
  };
}

export function buildDefaultFundingPlan(
  totalCostBillion: number,
  municipalityGrantBillion: number,
  availableClubCashBillion: number
): NewStadiumFundingPlan {
  const grant = round2(clamp(municipalityGrantBillion, 0, totalCostBillion * 0.4));
  // 지자체 보조금을 제외한 신구장 건설비는 구단 보유 현금에서 우선 직접 차감하고, 부족한 잔액만 장기 대출로 조달
  const ownerInv = 0;
  const sponsorInv = 0;
  const clubRequired = round2(Math.max(0, totalCostBillion - grant));
  const clubCash = round2(Math.min(Math.max(0, availableClubCashBillion), clubRequired));
  const loanAmount = round2(Math.max(0, clubRequired - clubCash));
  const loanYears = 15;
  const rate = 3.8;
  const r = rate / 100;
  const annualPayment =
    loanAmount > 0
      ? round2((loanAmount * r * Math.pow(1 + r, loanYears)) / (Math.pow(1 + r, loanYears) - 1))
      : 0;

  return {
    ownerInvestmentBillion: ownerInv,
    municipalityGrantBillion: grant,
    clubCashBillion: clubCash,
    sponsorInvestmentBillion: sponsorInv,
    loanAmountBillion: loanAmount,
    loanYears,
    loanInterestRatePct: rate,
    annualLoanPaymentBillion: annualPayment,
  };
}

/**
 * 신구장 설계 초안 생성 / 디자인 선택 / 커스터마이징 갱신 (미확정 초안 상태 유지 — 확정 버튼과 분리)
 */
export function saveNewStadiumDraft(
  career: CareerSave,
  specPatch: Partial<NewStadiumCustomSpec>,
  nextStep?: NewStadiumWorkflowStep
): { nextCareer: CareerSave; project: NewStadiumProject } {
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  if (ops.activeNewStadiumProject && ops.activeNewStadiumProject.step !== 'OPENED') {
    throw new Error('이미 착공된 신구장 건설 프로젝트가 진행 중입니다.');
  }

  const defaultDesign = getTeamStadiumDesigns(tid)[0];
  const prevSpec: NewStadiumCustomSpec = ops.draftNewStadiumProject?.spec ?? {
    stadiumName: defaultDesign.name,
    maxCapacity: defaultDesign.baseCapacity,
    stadiumType: defaultDesign.stadiumType,
    dimensions: { ...defaultDesign.defaultDimensions },
    turfType: defaultDesign.defaultTurf,
    premiumSeatRatioPct: 14,
    skyboxCount: 24,
    playerFacilityGrade: 90,
    fanAmenityGrade: 92,
    designId: defaultDesign.designId,
    namingRightsSponsor: `${KBO_TEAMS[tid].shortName} 파트너스`,
    namingRightsAnnualBillion: 4.0,
  };

  const mergedSpec: NewStadiumCustomSpec = {
    ...prevSpec,
    ...specPatch,
    dimensions: {
      ...prevSpec.dimensions,
      ...(specPatch.dimensions ?? {}),
    },
  };

  const econ = calculateNewStadiumEconomics(tid, mergedSpec);
  const prevDraft = ops.draftNewStadiumProject;
  const specMateriallyChanged = Boolean(
    prevDraft &&
      (prevDraft.spec.designId !== econ.sanitizedSpec.designId ||
        prevDraft.spec.maxCapacity !== econ.sanitizedSpec.maxCapacity ||
        prevDraft.spec.stadiumType !== econ.sanitizedSpec.stadiumType ||
        prevDraft.spec.turfType !== econ.sanitizedSpec.turfType ||
        prevDraft.spec.premiumSeatRatioPct !== econ.sanitizedSpec.premiumSeatRatioPct ||
        prevDraft.spec.skyboxCount !== econ.sanitizedSpec.skyboxCount ||
        prevDraft.spec.playerFacilityGrade !== econ.sanitizedSpec.playerFacilityGrade ||
        prevDraft.spec.fanAmenityGrade !== econ.sanitizedSpec.fanAmenityGrade ||
        prevDraft.spec.namingRightsAnnualBillion !== econ.sanitizedSpec.namingRightsAnnualBillion ||
        prevDraft.totalCostBillion !== econ.totalCostBillion)
  );
  const preservedOwnerApproval = specMateriallyChanged ? undefined : prevDraft?.ownerApproval;
  const preservedMunicipalApproval = specMateriallyChanged ? undefined : prevDraft?.municipalApproval;
  const prevGrant = preservedMunicipalApproval?.grantBillion ?? round2(econ.totalCostBillion * 0.22);
  const availCash = next.finances.cashBalanceBillion ?? 35;
  const fundingPlan =
    !specMateriallyChanged && prevDraft?.fundingPlan
      ? structuredClone(prevDraft.fundingPlan)
      : buildDefaultFundingPlan(econ.totalCostBillion, prevGrant, availCash);

  const DRAFT_STEP_ORDER: NewStadiumWorkflowStep[] = [
    'PROPOSAL',
    'DESIGN',
    'CUSTOMIZE',
    'FINANCIAL_REVIEW',
    'OWNER_APPROVAL',
    'MUNICIPAL_REVIEW',
    'FUNDING_PLAN',
    'FINAL_CONFIRM',
  ];
  const ownerApprovalIdx = DRAFT_STEP_ORDER.indexOf('OWNER_APPROVAL');
  const prevIdx = prevDraft ? DRAFT_STEP_ORDER.indexOf(prevDraft.step) : -1;
  const reqStep = nextStep ?? prevDraft?.step ?? 'DESIGN';
  const reqIdx = DRAFT_STEP_ORDER.indexOf(reqStep);
  const resolvedStep: NewStadiumWorkflowStep = specMateriallyChanged
    ? reqIdx >= 0 && reqIdx <= ownerApprovalIdx
      ? reqStep
      : 'OWNER_APPROVAL'
    : prevDraft && prevIdx >= 0 && reqIdx >= 0 && prevIdx > reqIdx
      ? prevDraft.step
      : reqStep;

  const project: NewStadiumProject = {
    id: prevDraft?.id ?? `new-stad-${tid}-${Date.now()}`,
    teamId: tid,
    step: resolvedStep,
    isConfirmed: false,
    spec: econ.sanitizedSpec,
    totalCostBillion: econ.totalCostBillion,
    estimatedAnnualMaintenanceBillion: econ.estimatedAnnualMaintenanceBillion,
    estimatedAnnualRevenueBillion: econ.estimatedAnnualRevenueBillion,
    totalBuildDays: econ.totalBuildDays,
    elapsedDays: 0,
    ownerApproval: preservedOwnerApproval,
    municipalApproval: preservedMunicipalApproval,
    fundingPlan,
  };

  ops.draftNewStadiumProject = project;
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, project };
}

/**
 * 구단주 승인 요청 (구단주 재정, 인기도, 관중 수요, 기존 구장 노후도 종합 평가)
 */
export function requestNewStadiumOwnerApproval(
  career: CareerSave
): { nextCareer: CareerSave; approved: boolean; reason: string; score: number } {
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  const draft = ops.draftNewStadiumProject;
  if (!draft) throw new Error('먼저 신구장 디자인과 세부 사양을 설정하세요.');

  const curSt = sys.stadiums[ops.currentStadiumId];
  const teamState = next.teams[tid];
  const pop = teamState?.popularity ?? KBO_TEAMS[tid].basePopularity ?? 74;
  const avgOcc =
    ops.seasonHomeGames > 0
      ? ops.seasonAttendanceTotal / Math.max(1, ops.seasonHomeGames * curSt.maxCapacity)
      : 0.72;
  const agingScore = curSt.aging * 0.42; // 노후 구장일수록 승인 유리
  const expansionFirstNewBonus = tid === '신생' && curSt.stadiumId === 'STADIUM_EXPANSION_HOME' ? 8 : 0; // 창단 기본 구장 → 첫 전용 신구장 업그레이드 가산
  const popScore = pop * 0.34;
  const demandScore = Math.min(28, avgOcc * 30);
  const financeScore =
    next.finances.cashBalanceBillion === null
      ? 18
      : next.finances.cashBalanceBillion >= 30
        ? 22
        : next.finances.cashBalanceBillion >= 12
          ? 16
          : 8;
  const costPenalty = draft.totalCostBillion > 300 ? -8 : draft.totalCostBillion > 240 ? -4 : 0;

  const score = Math.round(
    clamp(agingScore + expansionFirstNewBonus + popScore + demandScore + financeScore + costPenalty, 20, 100)
  );
  const approved = score >= 58;
  const dateIso = getCareerCurrentIsoDate(next);
  const reason = approved
    ? `구단주 승인 완료 (평가 ${score}점 · 구장 노후도 ${curSt.aging}, 구단 인기 ${pop}, 예상 연매출 ${draft.estimatedAnnualRevenueBillion}억 원)`
    : `구단주 보류 판정 (평가 ${score}점 / 기준 58점) — 총사업비를 낮추거나 구단 인기·관중 점유율을 높여 재제안하세요.`;

  draft.ownerApproval = { approved, score, reason, reviewedDate: dateIso };
  draft.step = approved ? 'MUNICIPAL_REVIEW' : 'OWNER_APPROVAL';
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, approved, reason, score };
}

/**
 * 지자체 및 관련 기관 협의 (보조금 산출)
 */
export function requestNewStadiumMunicipalReview(
  career: CareerSave
): { nextCareer: CareerSave; approved: boolean; grantBillion: number; reason: string } {
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  const draft = ops.draftNewStadiumProject;
  if (!draft) throw new Error('신구장 제안서가 없습니다.');
  if (!draft.ownerApproval?.approved) throw new Error('먼저 구단주 승인을 받아야 합니다.');

  const curSt = sys.stadiums[ops.currentStadiumId];
  const dateIso = getCareerCurrentIsoDate(next);
  // 노후 공공 구장 대체일수록 지자체 지원 비율 상향 (18% ~ 32%)
  const grantRate = clamp(0.18 + (curSt.aging / 100) * 0.14, 0.16, 0.32);
  const grantBillion = round2(draft.totalCostBillion * grantRate);
  const availCash = next.finances.cashBalanceBillion ?? 35;

  draft.municipalApproval = {
    approved: true,
    grantBillion,
    reason: `${curSt.city.split(' ')[0]} 지자체 협의 통과 — 공공 체육 인프라 지원금 ${grantBillion.toFixed(1)}억 원(${Math.round(grantRate * 100)}%) 배정 확정`,
    reviewedDate: dateIso,
  };
  draft.fundingPlan = buildDefaultFundingPlan(draft.totalCostBillion, grantBillion, availCash);
  draft.step = 'FUNDING_PLAN';
  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    approved: true,
    grantBillion,
    reason: draft.municipalApproval.reason,
  };
}

/**
 * 자금 조달 계획 세부 조정 (구단 자체 자금 비율 조절 → 대출 잔액 자동 재계산)
 */
export function updateNewStadiumFundingPlan(
  career: CareerSave,
  clubCashBillion: number,
  loanYears = 15
): { nextCareer: CareerSave; fundingPlan: NewStadiumFundingPlan } {
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const ops = sys.teamOps[next.playerTeamId];
  const draft = ops.draftNewStadiumProject;
  if (!draft) throw new Error('신구장 제안서가 없습니다.');

  const availCash = Math.max(0, next.finances.cashBalanceBillion ?? 0);
  const fp = draft.fundingPlan;
  const clubRequired = round2(Math.max(0, draft.totalCostBillion - fp.municipalityGrantBillion));
  const maxClubCashAllowed = round2(Math.min(availCash, clubRequired));
  const safeClubCash = round2(clamp(clubCashBillion, 0, maxClubCashAllowed));
  const remaining = round2(Math.max(0, clubRequired - safeClubCash));
  const yrs = Math.round(clamp(loanYears, 8, 25));
  const rate = 3.8;
  const r = rate / 100;
  const annualLoan =
    remaining > 0
      ? round2((remaining * r * Math.pow(1 + r, yrs)) / (Math.pow(1 + r, yrs) - 1))
      : 0;

  draft.fundingPlan = {
    ...fp,
    ownerInvestmentBillion: 0,
    sponsorInvestmentBillion: 0,
    clubCashBillion: safeClubCash,
    loanAmountBillion: remaining,
    loanYears: yrs,
    loanInterestRatePct: rate,
    annualLoanPaymentBillion: annualLoan,
  };
  draft.step = 'FINAL_CONFIRM';
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, fundingPlan: draft.fundingPlan };
}

/**
 * 사용자 최종 승인 및 착공 확정 (확정 전까지 공사 미진행 · 선수 영입 예산 전액 차감 방지)
 */
export function confirmAndStartNewStadiumConstruction(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const tid = next.playerTeamId;
  const ops = sys.teamOps[tid];
  const draft = ops.draftNewStadiumProject;

  if (!draft) throw new Error('확정할 신구장 건설 계획이 없습니다.');
  if (!draft.ownerApproval?.approved) throw new Error('구단주 승인이 완료되지 않았습니다.');
  if (!draft.municipalApproval?.approved) throw new Error('지자체 협의가 완료되지 않았습니다.');
  if (ops.activeNewStadiumProject && ops.activeNewStadiumProject.step !== 'OPENED') {
    throw new Error('이미 신구장 공사가 진행 중입니다.');
  }

  if (next.finances.cashBalanceBillion === null) {
    throw new Error('먼저 재정 탭에서 구단 기본 운영자금을 편성하세요. (신구장 건설 자금은 보유 현금에서 차감됩니다.)');
  }

  const clubCashNeed = draft.fundingPlan.clubCashBillion;
  const dateIso = getCareerCurrentIsoDate(next);
  spendClubCashForStadiumInPlace(next, clubCashNeed);
  ops.seasonFinance.expense.newStadiumBuildBillion = round2(
    ops.seasonFinance.expense.newStadiumBuildBillion + clubCashNeed
  );

  // 대출 약정 등록 (선수단 샐러리캡과 별도 관리)
  if (draft.fundingPlan.loanAmountBillion > 0) {
    ops.loans.push({
      id: `loan-${draft.id}`,
      teamId: tid,
      stadiumId: draft.id,
      label: `${draft.spec.stadiumName} 건설 프로젝트 파이낸싱 대출`,
      principalBillion: draft.fundingPlan.loanAmountBillion,
      remainingBillion: draft.fundingPlan.loanAmountBillion,
      annualPaymentBillion: draft.fundingPlan.annualLoanPaymentBillion,
      yearsRemaining: draft.fundingPlan.loanYears,
      interestRatePct: draft.fundingPlan.loanInterestRatePct,
    });
  }

  const activeProject: NewStadiumProject = {
    ...draft,
    isConfirmed: true,
    step: 'UNDER_CONSTRUCTION',
    startDate: dateIso,
    expectedCompletionDate: addDaysIso(dateIso, draft.totalBuildDays),
    elapsedDays: 0,
  };
  ops.activeNewStadiumProject = activeProject;
  ops.draftNewStadiumProject = null;

  next.transactionLogs.unshift({
    id: `tx-new-stadium-start-${Date.now()}`,
    date: dateIso,
    type: '재정',
    teamId: tid,
    summary: `[신구장 착공] ${activeProject.spec.stadiumName} (${activeProject.spec.maxCapacity.toLocaleString()}석 · 총 ${activeProject.totalCostBillion}억 원 · 완공 예정 ${activeProject.expectedCompletionDate})`,
  });
  pushNews(next, {
    date: dateIso,
    category: '구단사건',
    headline: `[신구장 착공] ${KBO_TEAMS[tid].name}, '${activeProject.spec.stadiumName}' 역사적 첫 삽!`,
    body: `${KBO_TEAMS[tid].name}가 총사업비 ${activeProject.totalCostBillion}억 원 규모의 ${activeProject.spec.stadiumType} 신구장 '${activeProject.spec.stadiumName}'(${activeProject.spec.maxCapacity.toLocaleString()}석) 착공식을 개최했습니다. (지자체 보조금 ${activeProject.fundingPlan.municipalityGrantBillion}억 · 구단 보유 현금 -${clubCashNeed}억 · 장기 대출 ${activeProject.fundingPlan.loanAmountBillion}억 / 완공 예정 ${activeProject.expectedCompletionDate})`,
    teamId: tid,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    backupSnapshot,
    message: `'${activeProject.spec.stadiumName}' 신구장이 정식 착공되었습니다! (보유 현금 -${clubCashNeed.toFixed(1)}억 원 · 잔액 ${(next.finances.cashBalanceBillion ?? 0).toFixed(1)}억 원 · 완공 예정일: ${activeProject.expectedCompletionDate})`,
  };
}

/**
 * 신구장 완공 및 개장 처리 (홈구장 전환 + 구장 이미지 자동 전환 + 기존 구장 역사 보존 + 개장 이벤트 발생)
 */
function completeNewStadiumOpeningInPlace(
  career: CareerSave,
  sys: StadiumSystemState,
  teamId: TeamId,
  project: NewStadiumProject,
  dateIso: string
): void {
  const ops = sys.teamOps[teamId];
  const oldStadium = sys.stadiums[ops.currentStadiumId];
  const design = findStadiumDesignById(project.spec.designId) ?? getTeamStadiumDesigns(teamId)[0];
  const newStadiumId = `STADIUM_${teamId}_${career.season}_${Math.floor(Date.now() % 10000)}`;

  const playerFacGrade = project.spec.playerFacilityGrade;
  const fanFacGrade = project.spec.fanAmenityGrade;
  const facilities = {} as StadiumFacilitiesMap;
  for (const meta of STADIUM_FACILITY_CATALOG) {
    const g =
      meta.category === '선수단'
        ? playerFacGrade
        : meta.category === '관중·상업'
          ? fanFacGrade
          : Math.round((playerFacGrade + fanFacGrade) / 2);
    facilities[meta.key] = { grade: clamp(g, 70, 99), condition: 100 };
  }

  const trimmedSponsor = project.spec.namingRightsSponsor?.trim() || '';
  const newStadium: StadiumEntity = {
    stadiumId: newStadiumId,
    designId: design.designId,
    name: project.spec.stadiumName,
    officialBaseName: project.spec.stadiumName,
    namingSponsor: trimmedSponsor || null,
    namingRightsAnnualBillion: trimmedSponsor ? project.spec.namingRightsAnnualBillion : 0,
    namingRightsEndSeason: trimmedSponsor ? career.season + 15 : undefined,
    homeTeams: [teamId],
    city: oldStadium?.city ?? KBO_TEAMS[teamId].city,
    openedYear: career.season,
    stadiumType: project.spec.stadiumType,
    maxCapacity: project.spec.maxCapacity,
    siteMaxCapacity: Math.min(42000, project.spec.maxCapacity + 4000),
    canAddRoof: project.spec.stadiumType === '개방형' || project.spec.stadiumType === '부분지붕형',
    canExpandSeats: true,
    dimensions: { ...project.spec.dimensions },
    turfType: project.spec.turfType,
    ownershipType: '민자 복합운영',
    clubRevenueShareRate: 0.94,
    annualRentBillion: 0.6,
    facilityGrade: Math.round((playerFacGrade + fanFacGrade) / 2),
    aging: 0,
    fanSatisfaction: 96,
    annualMaintenanceBillion: project.estimatedAnnualMaintenanceBillion,
    parkFactors: computeParkFactorsFromSpec(
      project.spec.dimensions,
      project.spec.stadiumType,
      project.spec.turfType
    ),
    imagePath: design.imagePath,
    facilities,
    dataSourceNote: `${career.season}시즌 신축 개장 커스텀 스타디움 (${design.name} 디자인)`,
    constructionSeatReduction: 0,
    temporaryVenueName: null,
    isNewBuild: true,
  };

  const movingTeamOps = sys.teamOps[teamId];
  if (movingTeamOps && typeof movingTeamOps.ticketPricingFanShift === 'number') {
    newStadium.ticketPricingFanShift = movingTeamOps.ticketPricingFanShift;
    recomputeStadiumCompositeScoresInPlace(newStadium);
  }

  // 기존 구장 역사 보존 + 이전 이력 기록 (절대 삭제 금지)
  if (oldStadium) {
    oldStadium.homeTeams = oldStadium.homeTeams.filter((t) => t !== teamId);
    if (oldStadium.homeTeams.length === 0) {
      oldStadium.isRetired = true;
    } else if (oldStadium.homeTeams.length === 1) {
      if (oldStadium.ownershipType === '공동 위탁운영') {
        oldStadium.ownershipType = '시립 위탁운영';
      }
      // 공동 구장에서 단독 구장으로 전환 시 잔류 구단의 티켓 가격 팬만족도 보정을 구장에 이관
      const remainingTid = oldStadium.homeTeams[0];
      const remainingOps = sys.teamOps[remainingTid];
      if (remainingOps && typeof remainingOps.ticketPricingFanShift === 'number') {
        oldStadium.ticketPricingFanShift = remainingOps.ticketPricingFanShift;
        recomputeStadiumCompositeScoresInPlace(oldStadium);
      }
    }
    const oldHist = sys.histories[oldStadium.stadiumId];
    if (oldHist) {
      const activeTeamEntry = oldHist.homeTeamsHistory.find((h) => h.teamId === teamId && !h.toSeason);
      if (activeTeamEntry) activeTeamEntry.toSeason = career.season;
      oldHist.relocationHistory.unshift({
        date: dateIso,
        season: career.season,
        teamId,
        fromStadiumName: oldStadium.name,
        toStadiumName: newStadium.name,
      });
    }
  }

  sys.stadiums[newStadiumId] = newStadium;
  sys.histories[newStadiumId] = {
    stadiumId: newStadiumId,
    openedDate: dateIso,
    homeTeamsHistory: [{ teamId, fromSeason: career.season }],
    maxSingleGameAttendance: 0,
    totalCumulativeAttendance: 0,
    totalSellouts: 0,
    koreanSeriesHosted: [],
    championshipsWonHere: [],
    remodelHistory: [
      {
        id: `hist-open-${Date.now()}`,
        season: career.season,
        date: dateIso,
        teamId,
        projectType: '신구장개장',
        title: `${newStadium.name} 신축 완공 및 개장`,
        costBillion: project.totalCostBillion,
        summary: `${newStadium.stadiumType} · ${newStadium.maxCapacity.toLocaleString()}석 · ${newStadium.turfType}`,
      },
    ],
    relocationHistory: oldStadium
      ? [
          {
            date: dateIso,
            season: career.season,
            teamId,
            fromStadiumName: oldStadium.name,
            toStadiumName: newStadium.name,
          },
        ]
      : [],
    namingRightsHistory: newStadium.namingSponsor
      ? [
          {
            date: dateIso,
            season: career.season,
            oldName: newStadium.officialBaseName,
            newName: newStadium.name,
            sponsorName: newStadium.namingSponsor,
            annualBillion: newStadium.namingRightsAnnualBillion,
          },
        ]
      : [],
  };

  ops.currentStadiumId = newStadiumId;
  ops.pendingOpeningGameStadiumId = newStadiumId;
  ops.lastNewStadiumSeason = career.season;
  // 신구장 개장 시 구 구장에 남아 있던 미완료 공사는 자동 종료 처리 (공유 구장인 경우 타 구단 진행 중 공사 기준으로 좌석 감축·임시구장 재계산)
  const previousStadiumId = oldStadium?.stadiumId;
  ops.activeWorks = ops.activeWorks.filter(
    (w) => w.stadiumId === newStadiumId || w.status !== '진행중'
  );
  if (oldStadium && !oldStadium.isRetired && previousStadiumId) {
    const remainingSharedWorks = ALL_TEAM_IDS.flatMap((tid) => sys.teamOps[tid]?.activeWorks ?? []).filter(
      (w) => w.stadiumId === previousStadiumId && w.status === '진행중'
    );
    oldStadium.constructionSeatReduction = remainingSharedWorks.reduce(
      (sum, w) => sum + (w.seatReductionDuringWork ?? 0),
      0
    );
    if (!remainingSharedWorks.some((w) => w.useTemporaryVenue)) {
      oldStadium.temporaryVenueName = null;
    }
  }

  // 프리미엄 좌석 비율 반영
  const premShare = clamp(project.spec.premiumSeatRatioPct / 100, 0.08, 0.28);
  const remainingShare = 1 - premShare;
  ops.pricing.seatShares = {
    general: Number((remainingShare * 0.42).toFixed(3)),
    cheering: Number((remainingShare * 0.28).toFixed(3)),
    outfield: Number((remainingShare * 0.30).toFixed(3)),
    table: Number((premShare * 0.48).toFixed(3)),
    premium: Number((premShare * 0.28).toFixed(3)),
    vip: Number((premShare * 0.15).toFixed(3)),
    skybox: Number((premShare * 0.09).toFixed(3)),
  };

  project.step = 'OPENED';
  project.elapsedDays = project.totalBuildDays;
  project.completedDate = dateIso;
  project.createdStadiumId = newStadiumId;

  // 기존 customStadiums와도 완벽 동기화
  if (!career.customStadiums) career.customStadiums = {};
  career.customStadiums[teamId] = {
    stadiumName: newStadium.name,
    isDome: newStadium.stadiumType === '돔구장' || newStadium.stadiumType === '개폐식돔',
    domeBuiltSeason: newStadium.stadiumType === '돔구장' || newStadium.stadiumType === '개폐식돔' ? career.season : undefined,
    capacity: newStadium.maxCapacity,
    fenceProfile:
      newStadium.parkFactors.runs >= 106
        ? '타자친화'
        : newStadium.parkFactors.runs <= 95
          ? '투수친화'
          : '표준',
    parkFactor: Number((newStadium.parkFactors.runs / 100).toFixed(2)),
    lastRemodeledSeason: career.season,
  };
  syncExpansionProfileStadiumInPlace(career, teamId, newStadium);

  // 구단 인기·팬심 상승
  if (career.teams[teamId]) {
    career.teams[teamId].popularity = Math.min(100, (career.teams[teamId].popularity ?? 75) + 9);
    career.teams[teamId].fanSentiment = Math.min(100, (career.teams[teamId].fanSentiment ?? 70) + 12);
  }

  // 레전드 시구자 선정
  const clubLegend =
    REAL_KBO_HISTORICAL_LEGENDS.find((l) => l.teamId === teamId)?.playerName ??
    `${KBO_TEAMS[teamId].shortName} 구단 레전드`;

  const openingEvent: NewStadiumOpeningEventRecord = {
    id: `open-ev-${newStadiumId}`,
    season: career.season,
    date: dateIso,
    teamId,
    stadiumId: newStadiumId,
    stadiumName: newStadium.name,
    imagePath: newStadium.imagePath,
    capacity: newStadium.maxCapacity,
    stadiumType: newStadium.stadiumType,
    ownerSpeech: `"${KBO_TEAMS[teamId].name} 팬 여러분의 뜨거운 성원이 만든 새 역사, '${newStadium.name}'에서 더 큰 우승의 꿈을 함께 쓰겠습니다!"`,
    legendFirstPitchName: clubLegend,
    ceremonyHeadline: `NEW STADIUM OPENING · ${newStadium.name} 역사적 개장!`,
    acknowledged: teamId !== career.playerTeamId,
  };
  sys.openingEvents.unshift(openingEvent);

  pushNews(career, {
    date: dateIso,
    category: '구단사건',
    headline: `[NEW STADIUM OPENING] ${KBO_TEAMS[teamId].name}, '${newStadium.name}' 완공·개장!`,
    body: `${KBO_TEAMS[teamId].name}의 새 홈구장 '${newStadium.name}'(${newStadium.stadiumType} · ${newStadium.maxCapacity.toLocaleString()}석)이 안전 점검을 마치고 성대하게 개장했습니다. 개장식에는 레전드 ${clubLegend}의 기념 시구와 구단주 축사가 이어졌습니다.`,
    teamId,
    isHighlight: true,
  });
}

/**
 * 신생 제11구단이 신구장 건설·돔구장 신축·증축·담장 개조를 완료했을 때
 * career.expansion.profile 및 전역 KBO_TEAMS['신생'] 메타를 최신 구장 정보로 동기화합니다.
 */
export function syncExpansionProfileStadiumInPlace(
  career: CareerSave,
  teamId: TeamId,
  stadium: StadiumEntity
): void {
  if (teamId !== '신생' || !career.expansion?.profile) return;
  const profile = career.expansion.profile;
  profile.stadiumName = stadium.name;
  profile.stadiumImagePath = stadium.imagePath;
  profile.stadiumCapacity = stadium.maxCapacity;
  profile.stadiumDimensions = {
    leftM: stadium.dimensions.leftM,
    centerM: stadium.dimensions.centerM,
    rightM: stadium.dimensions.rightM,
    fenceHeightM: stadium.dimensions.fenceHeightM,
    isDome: stadium.stadiumType === '돔구장' || stadium.stadiumType === '개폐식돔',
  };
  syncExpansionClubIdentity(profile);
}

/**
 * 게임 내 날짜 경과 시에만 공사 진행률·시설 노후화·AI 구단 스타디움 운영을 갱신합니다.
 * (화면 렌더링이나 날짜 미진행 시 절대 자동 경과하지 않음!)
 */
export function advanceStadiumSystemOnDateInPlace(
  career: CareerSave,
  currentIsoDate: string,
  rng: SeededRng
): void {
  const sys = ensureStadiumSystemInPlace(career);
  const deltaDays = daysBetweenIso(sys.lastUpdatedDate, currentIsoDate);
  if (deltaDays <= 0) return;

  sys.lastUpdatedDate = currentIsoDate;

  // 1) 모든 구단의 진행 중 공사(시설·증축·신구장) 날짜 기반 진행
  for (const tid of getActiveTeamIds(career)) {
    const ops = sys.teamOps[tid];
    const st = ops ? sys.stadiums[ops.currentStadiumId] : undefined;
    if (!ops || !st) continue;

    // 1-A. 시설/증축 공사 진행
    for (const work of ops.activeWorks) {
      if (work.status !== '진행중') continue;
      work.elapsedDays = Math.min(work.totalDays, work.elapsedDays + deltaDays);
      if (work.elapsedDays >= work.totalDays) {
        work.status = '완료';
        const targetSt = sys.stadiums[work.stadiumId] ?? st;
        if (work.kind === 'FACILITY_MAINTENANCE' && work.facilityKey) {
          targetSt.facilities[work.facilityKey].condition = clamp(
            targetSt.facilities[work.facilityKey].condition + (work.conditionRestore ?? 25),
            1,
            100
          );
          recomputeStadiumCompositeScoresInPlace(targetSt);
        } else if (work.kind === 'FACILITY_UPGRADE' && work.facilityKey) {
          targetSt.facilities[work.facilityKey].grade = clamp(
            targetSt.facilities[work.facilityKey].grade + (work.gradeDelta ?? 7),
            1,
            100
          );
          targetSt.facilities[work.facilityKey].condition = clamp(
            targetSt.facilities[work.facilityKey].condition + (work.conditionRestore ?? 18),
            1,
            100
          );
          recomputeStadiumCompositeScoresInPlace(targetSt);
          sys.histories[targetSt.stadiumId]?.remodelHistory.unshift({
            id: `hist-${work.id}`,
            season: career.season,
            date: currentIsoDate,
            teamId: tid,
            projectType: '시설개선',
            title: work.title,
            costBillion: work.costBillion,
            summary: `시설 등급 ${targetSt.facilities[work.facilityKey].grade} 도달`,
          });
        } else if (work.kind === 'EXPANSION' && work.expansionId) {
          const meta = STADIUM_EXPANSION_CATALOG.find((m) => m.id === work.expansionId);
          if (meta) {
            if (meta.capacityDelta > 0) {
              targetSt.maxCapacity = Math.min(targetSt.siteMaxCapacity, targetSt.maxCapacity + meta.capacityDelta);
            }
            if (meta.targetStadiumType) {
              targetSt.stadiumType = meta.targetStadiumType;
            }
            if (work.targetFenceDimensions) {
              targetSt.dimensions = {
                ...targetSt.dimensions,
                ...work.targetFenceDimensions,
              };
            }
            for (const [fk, boost] of Object.entries(meta.facilityBoosts) as [StadiumFacilityKey, number][]) {
              targetSt.facilities[fk].grade = clamp(targetSt.facilities[fk].grade + boost, 1, 100);
              targetSt.facilities[fk].condition = clamp(targetSt.facilities[fk].condition + Math.round(boost * 1.2), 1, 100);
            }
            targetSt.aging = Math.max(0, targetSt.aging - meta.agingReduction);
            if (meta.fanSatisfactionBoost) {
              targetSt.expansionFanBoost = Math.min(
                20,
                (targetSt.expansionFanBoost ?? 0) + meta.fanSatisfactionBoost
              );
            }
            // 동일 물리 구장에 남아 있는 다른 진행 중 공사가 있으면 해당 제한 유지
            const remainingWorksOnStadium = Object.values(sys.teamOps).flatMap((o) =>
              o.activeWorks.filter(
                (w) => w.status === '진행중' && w.stadiumId === targetSt.stadiumId && w.id !== work.id
              )
            );
            targetSt.constructionSeatReduction = remainingWorksOnStadium.reduce(
              (mx, w) => Math.max(mx, w.seatReductionDuringWork ?? 0),
              0
            );
            if (!remainingWorksOnStadium.some((w) => w.useTemporaryVenue)) {
              targetSt.temporaryVenueName = null;
            }
            recomputeStadiumCompositeScoresInPlace(targetSt);

            // 기존 customStadiums와도 수용 인원/파크팩터 동기화 (단, 은퇴/폐쇄된 구 구장은 절대 덮어쓰지 않음)
            if (!targetSt.isRetired && targetSt.homeTeams.length > 0) {
              if (!career.customStadiums) career.customStadiums = {};
              for (const stTid of targetSt.homeTeams) {
                if (sys.teamOps[stTid]?.currentStadiumId !== targetSt.stadiumId) continue;
                career.customStadiums[stTid] = {
                  stadiumName: targetSt.name,
                  isDome: targetSt.stadiumType === '돔구장' || targetSt.stadiumType === '개폐식돔',
                  capacity: targetSt.maxCapacity,
                  fenceProfile:
                    targetSt.parkFactors.runs >= 106
                      ? '타자친화'
                      : targetSt.parkFactors.runs <= 95
                        ? '투수친화'
                        : '표준',
                  parkFactor: Number((targetSt.parkFactors.runs / 100).toFixed(2)),
                  lastRemodeledSeason: career.season,
                };
                syncExpansionProfileStadiumInPlace(career, stTid, targetSt);
              }
            }

            sys.histories[targetSt.stadiumId]?.remodelHistory.unshift({
              id: `hist-${work.id}`,
              season: career.season,
              date: currentIsoDate,
              teamId: tid,
              projectType: '증축·리모델링',
              title: meta.label,
              costBillion: work.costBillion,
              summary:
                meta.capacityDelta > 0
                  ? `수용 인원 ${targetSt.maxCapacity.toLocaleString()}석(+${meta.capacityDelta.toLocaleString()}) · 시설등급 ${targetSt.facilityGrade}`
                  : `시설등급 ${targetSt.facilityGrade} · 노후도 ${targetSt.aging}`,
            });

            if (tid === career.playerTeamId) {
              pushNews(career, {
                date: currentIsoDate,
                category: '구단사건',
                headline: `[구장 공사 완공] ${targetSt.name} '${meta.label}' 완료!`,
                body: `${KBO_TEAMS[tid].name}의 ${targetSt.name} ${meta.label} 공사가 성공적으로 마무리되었습니다. 현재 수용 인원 ${targetSt.maxCapacity.toLocaleString()}석, 종합 시설 등급 ${targetSt.facilityGrade}.`,
                teamId: tid,
                isHighlight: true,
              });
            }
          }
        }
      }
    }
    ops.activeWorks = ops.activeWorks.filter((w) => w.status === '진행중');

    // 1-B. 신구장 건설 진행 (확정된 공사만 날짜 경과에 따라 진행)
    const proj = ops.activeNewStadiumProject;
    if (proj && proj.isConfirmed && proj.step !== 'OPENED') {
      proj.elapsedDays = Math.min(proj.totalBuildDays, proj.elapsedDays + deltaDays);
      const pct = proj.elapsedDays / Math.max(1, proj.totalBuildDays);
      if (pct >= 1.0) {
        completeNewStadiumOpeningInPlace(career, sys, tid, proj, currentIsoDate);
      } else if (pct >= 0.92) {
        proj.step = 'SAFETY_INSPECTION';
      } else {
        proj.step = 'UNDER_CONSTRUCTION';
      }
    }
  }

  // 2) AI 구단 스타디움 자동 운영 (사용자 구단은 절대 자동 확정하지 않음!)
  //    매 약 15~20일 주기 경과 시 가볍게 점검
  if (deltaDays >= 2) {
    for (const tid of getActiveTeamIds(career)) {
      if (tid === career.playerTeamId) continue;
      if (rng.next() > Math.min(0.35, deltaDays * 0.025)) continue;
      runAiClubStadiumDecisionInPlace(career, sys, tid, currentIsoDate, rng);
    }
  }
}

function runAiClubStadiumDecisionInPlace(
  career: CareerSave,
  sys: StadiumSystemState,
  tid: TeamId,
  dateIso: string,
  rng: SeededRng
): void {
  const ops = sys.teamOps[tid];
  const st = ops ? sys.stadiums[ops.currentStadiumId] : undefined;
  if (!ops || !st) return;

  const hasSharedWorkOnFacility = (key: StadiumFacilityKey) =>
    Object.values(sys.teamOps).some(
      (teamOp) =>
        teamOp &&
        teamOp.currentStadiumId === st.stadiumId &&
        teamOp.activeWorks.some((w) => w.facilityKey === key && w.status === '진행중')
    );

  // 1) 시설 유지보수 (상태 68 미만 시설 자동 보수)
  const wornKey = (Object.keys(st.facilities) as StadiumFacilityKey[]).find(
    (k) => st.facilities[k].condition < 68 && !hasSharedWorkOnFacility(k)
  );
  if (wornKey) {
    st.facilities[wornKey].condition = clamp(st.facilities[wornKey].condition + 22, 1, 100);
    ops.seasonFinance.expense.maintenanceBillion = round2(
      ops.seasonFinance.expense.maintenanceBillion + 0.55
    );
    adjustAiClubFinancesInPlace(career, tid, -0.55);
    recomputeStadiumCompositeScoresInPlace(st);
    return;
  }

  // 2) 입장권 가격 미세 조정 (수요 기반)
  if (ops.seasonHomeGames >= 12 && rng.next() < 0.25) {
    const avgOcc = ops.seasonAttendanceTotal / Math.max(1, ops.seasonHomeGames * st.maxCapacity);
    const mult = avgOcc >= 0.92 ? 1.04 : avgOcc <= 0.62 ? 0.96 : 1.0;
    if (mult !== 1.0) {
      for (const tier of TICKET_SEAT_TIERS) {
        const curP = ops.pricing.basePricesKrw[tier.key];
        ops.pricing.basePricesKrw[tier.key] =
          Math.round(clamp(curP * mult, tier.minPriceKrw, tier.maxPriceKrw) / 500) * 500;
      }
      return;
    }
  }

  // 3) 시설 등급 업그레이드 (가끔 진행)
  if (ops.activeWorks.length === 0 && rng.next() < 0.14) {
    const lowGrade = (Object.keys(st.facilities) as StadiumFacilityKey[])
      .filter((k) => !hasSharedWorkOnFacility(k))
      .sort((a, b) => st.facilities[a].grade - st.facilities[b].grade)[0];
    if (lowGrade && st.facilities[lowGrade].grade < 86) {
      const meta = STADIUM_FACILITY_CATALOG.find((m) => m.key === lowGrade)!;
      ops.activeWorks.push({
        id: `ai-fac-${tid}-${Date.now()}`,
        teamId: tid,
        stadiumId: st.stadiumId,
        kind: 'FACILITY_UPGRADE',
        facilityKey: lowGrade,
        title: `${meta.label} 업그레이드`,
        costBillion: meta.upgradeBaseBillion,
        startDate: dateIso,
        totalDays: meta.upgradeDays,
        elapsedDays: 0,
        status: '진행중',
        seatReductionDuringWork: 0,
        gradeDelta: 5,
        conditionRestore: 14,
      });
      ops.seasonFinance.expense.facilityUpgradesBillion = round2(
        ops.seasonFinance.expense.facilityUpgradesBillion + meta.upgradeBaseBillion
      );
      adjustAiClubFinancesInPlace(career, tid, -meta.upgradeBaseBillion);
      return;
    }
  }

  // 4) AI 구단 신구장 건설 검토 (극히 드물게: 노후도 >= 62, 최근 12시즌 내 미신축, 리그 동시 건설 최대 2구단)
  const activeBuildsInLeague = ALL_TEAM_IDS.filter(
    (t) => sys.teamOps[t]?.activeNewStadiumProject && sys.teamOps[t].activeNewStadiumProject!.step !== 'OPENED'
  ).length;
  const canConsiderNewBuild =
    (!ops.activeNewStadiumProject || ops.activeNewStadiumProject.step === 'OPENED') &&
    st.aging >= 62 &&
    activeBuildsInLeague < 2 &&
    (!ops.lastNewStadiumSeason || career.season - ops.lastNewStadiumSeason >= 12) &&
    career.season >= 2028 &&
    rng.next() < 0.025;

  if (canConsiderNewBuild) {
    const designs = getTeamStadiumDesigns(tid);
    const picked = designs[rng.int(0, designs.length - 1)] ?? designs[0];
    const spec: NewStadiumCustomSpec = {
      stadiumName: picked.name,
      maxCapacity: picked.baseCapacity,
      stadiumType: picked.stadiumType,
      dimensions: { ...picked.defaultDimensions },
      turfType: picked.defaultTurf,
      premiumSeatRatioPct: 15,
      skyboxCount: 28,
      playerFacilityGrade: 91,
      fanAmenityGrade: 93,
      designId: picked.designId,
      namingRightsSponsor: `${KBO_TEAMS[tid].shortName} 스폰서`,
      namingRightsAnnualBillion: 4.2,
    };
    const econ = calculateNewStadiumEconomics(tid, spec);
    const fp = buildDefaultFundingPlan(econ.totalCostBillion, round2(econ.totalCostBillion * 0.25), 30);
    const aiProjId = `ai-newstad-${tid}-${career.season}`;
    if (fp.clubCashBillion > 0) {
      adjustAiClubFinancesInPlace(career, tid, -fp.clubCashBillion);
      ops.seasonFinance.expense.newStadiumBuildBillion = round2(
        ops.seasonFinance.expense.newStadiumBuildBillion + fp.clubCashBillion
      );
    }
    if (fp.loanAmountBillion > 0) {
      ops.loans.push({
        id: `loan-${aiProjId}`,
        teamId: tid,
        stadiumId: aiProjId,
        label: `${spec.stadiumName} 신구장 건설 대출`,
        principalBillion: fp.loanAmountBillion,
        remainingBillion: fp.loanAmountBillion,
        annualPaymentBillion: fp.annualLoanPaymentBillion,
        yearsRemaining: fp.loanYears,
        interestRatePct: fp.loanInterestRatePct,
      });
    }
    ops.activeNewStadiumProject = {
      id: aiProjId,
      teamId: tid,
      step: 'UNDER_CONSTRUCTION',
      isConfirmed: true,
      spec: econ.sanitizedSpec,
      totalCostBillion: econ.totalCostBillion,
      estimatedAnnualMaintenanceBillion: econ.estimatedAnnualMaintenanceBillion,
      estimatedAnnualRevenueBillion: econ.estimatedAnnualRevenueBillion,
      totalBuildDays: econ.totalBuildDays,
      elapsedDays: 0,
      startDate: dateIso,
      expectedCompletionDate: addDaysIso(dateIso, econ.totalBuildDays),
      ownerApproval: { approved: true, score: 82, reason: 'AI 구단주 승인', reviewedDate: dateIso },
      municipalApproval: {
        approved: true,
        grantBillion: fp.municipalityGrantBillion,
        reason: '지자체 협의 통과',
        reviewedDate: dateIso,
      },
      fundingPlan: fp,
    };
    pushNews(career, {
      date: dateIso,
      category: '타구단소식',
      headline: `[리그 소식] ${KBO_TEAMS[tid].name}, 신구장 '${spec.stadiumName}' 건설 착공 발표!`,
      body: `${KBO_TEAMS[tid].name}가 노후 구장(${st.name})을 대체할 ${spec.maxCapacity.toLocaleString()}석 규모의 ${spec.stadiumType} 신구장 '${spec.stadiumName}' 건설에 착수했습니다. 완공 예정일: ${addDaysIso(dateIso, econ.totalBuildDays)}.`,
      teamId: tid,
      isHighlight: true,
    });
  }
}

/**
 * 시즌 전환(오프시즌 롤오버) 시 스타디움 연간 결산·대출 상환·노후화 갱신
 */
export function processStadiumOffseasonRolloverInPlace(
  career: CareerSave,
  finishedSeason: number,
  nextSeason: number
): { playerLoanRepaymentBillion: number } {
  const sys = ensureStadiumSystemInPlace(career);
  let playerLoanRepaymentBillion = 0;

  // 한국시리즈 우승 구장 기록 (실제 우승 확정 경기 개최 구장에 이미 기록되지 않은 경우에만 폴백 등록 → 원정 우승 중복 기록 방지)
  const champ = career.postseason?.champion;
  const alreadyRecordedForSeason = Object.values(sys.histories).some((h) =>
    h.championshipsWonHere.some((c) => c.season === finishedSeason)
  );
  if (champ && !alreadyRecordedForSeason) {
    const champOps = sys.teamOps[champ];
    const champHist = champOps ? sys.histories[champOps.currentStadiumId] : undefined;
    if (champHist) {
      champHist.championshipsWonHere.unshift({ season: finishedSeason, teamId: champ });
    }
  }

  for (const st of Object.values(sys.stadiums)) {
    if (st.isRetired) continue;
    // 명명권 계약 만료 점검 (만료 시즌 초과 시 기본 구장명 복원 및 연간 수익 0 처리)
    if (st.namingRightsEndSeason && nextSeason > st.namingRightsEndSeason) {
      const oldName = st.name;
      st.namingSponsor = null;
      st.namingRightsAnnualBillion = 0;
      st.namingRightsEndSeason = undefined;
      if (st.officialBaseName && st.name !== st.officialBaseName) {
        st.name = st.officialBaseName;
      }
      if (career.customStadiums) {
        for (const stTid of st.homeTeams) {
          if (career.customStadiums[stTid]) {
            career.customStadiums[stTid].stadiumName = st.name;
          }
        }
      }
      sys.histories[st.stadiumId]?.namingRightsHistory.unshift({
        date: `${nextSeason}-01-01`,
        season: nextSeason,
        oldName,
        newName: st.name,
        sponsorName: '계약 만료',
        annualBillion: 0,
      });
    }
    st.aging = Math.min(100, Number((st.aging + 1.6).toFixed(1)));
    recomputeStadiumCompositeScoresInPlace(st);
  }

  for (const tid of getActiveTeamIds(career)) {
    const ops = sys.teamOps[tid];
    if (!ops) continue;

    // 건설 대출 연간 원리금 상환 (선수단 샐러리캡과 별도, 이자 포함 원리금균등상환)
    let totalLoanPay = 0;
    for (const loan of ops.loans) {
      if (loan.yearsRemaining <= 0 || loan.remainingBillion <= 0) continue;
      const interest = round2(loan.remainingBillion * ((loan.interestRatePct ?? 0) / 100));
      const totalDue = round2(loan.remainingBillion + interest);
      const pay =
        loan.yearsRemaining <= 1
          ? totalDue
          : Math.min(totalDue, loan.annualPaymentBillion);
      loan.remainingBillion = round2(Math.max(0, totalDue - pay));
      loan.yearsRemaining -= 1;
      totalLoanPay += pay;
    }
    ops.loans = ops.loans.filter((l) => l.yearsRemaining > 0 && l.remainingBillion > 0.01);
    if (totalLoanPay > 0) {
      ops.seasonFinance.expense.loanRepaymentBillion = round2(
        ops.seasonFinance.expense.loanRepaymentBillion + totalLoanPay
      );
      if (tid === career.playerTeamId) {
        playerLoanRepaymentBillion = round2(playerLoanRepaymentBillion + totalLoanPay);
        spendClubCashForStadiumInPlace(career, totalLoanPay, { allowDeficit: true });
        career.transactionLogs.unshift({
          id: `tx-stadium-loan-${nextSeason}-${tid}-${Date.now()}`,
          date: career.currentDate || `${nextSeason}-01-05`,
          type: '재정',
          teamId: tid,
          summary: `[신구장 건설 대출 상환] ${finishedSeason}시즌 연간 원리금 -${totalLoanPay.toFixed(2)}억 원 차감`,
          detail: `구단 보유 현금에서 건설 대출 원리금이 정산되었습니다 (잔여 대출 ${ops.loans.reduce((s, l) => s + l.remainingBillion, 0).toFixed(1)}억).`,
        });
      } else {
        adjustAiClubFinancesInPlace(career, tid, -totalLoanPay);
      }
    }

    ops.pastSeasonFinances.unshift(structuredClone(ops.seasonFinance));
    if (ops.pastSeasonFinances.length > 25) {
      ops.pastSeasonFinances = ops.pastSeasonFinances.slice(0, 25);
    }

    ops.seasonFinance = createEmptyFinanceLedger(nextSeason);
    ops.seasonAttendanceTotal = 0;
    ops.seasonHomeGames = 0;
    ops.seasonSellouts = 0;
  }

  // 현재 실제 게임 날짜(career.currentDate)까지만 스타디움 공정 진행 반영 (미래 개막일 선행 점프 방지!)
  const rolloverDate = career.currentDate || `${nextSeason}-01-05`;
  advanceStadiumSystemOnDateInPlace(career, rolloverDate, new SeededRng((career.seed + nextSeason * 919) >>> 0));
  return { playerLoanRepaymentBillion };
}

export function acknowledgeNewStadiumOpeningEvent(
  career: CareerSave,
  eventId: string
): CareerSave {
  const next = cloneCareerState(career);
  const sys = ensureStadiumSystemInPlace(next);
  const ev = sys.openingEvents.find((e) => e.id === eventId);
  if (ev) ev.acknowledged = true;
  next.updatedAt = new Date().toISOString();
  return next;
}
