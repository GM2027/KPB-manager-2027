import { getRequiredFaSeasons } from '../data/faServiceTime';
import { getMlbPostingSeasonLimit } from './mlbPostingLimit';
import { collectUsedPlayerNames, pickVirtualForeignName } from '../data/virtualForeignNames';
import { evaluateOverseasRecord, OVERSEAS_RECORD_MIN_SCORE } from './overseasRecord';
import {
  calculateMlbPostingFeeUsd,
  getPostingNegotiationDates,
  hasPlayerAttemptedMlbPosting,
  isClubPostingLimitReached,
  POSTING_RULES_VERSION,
} from './postingRules';
export { hasPlayerAttemptedMlbPosting };
import {
  computeAcquisitionAndTradeScore,
  recordGmClubTransferInPlace,
  recordGmSeasonEvaluationInPlace,
} from './gmCareerEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';
import {
  applyCustomHistoryName,
  resolveCustomArchiveHolder,
  resolveCustomRetiredLegendName,
} from '../utils/customHistoryNameRegistry';
import { cloneCareerState } from './cloneCareerState';
import { getActiveLineupPins } from './lineupPinEngine';
import { applyYoungPitcherRolesInPlace } from './youngPitcherRoles';
import {
  getKboFirstTeamLimits,
  getScheduledAndRestingRotationStarters,
  normalizeGameDayActiveInPlace,
} from './expansionRules';
import { applyVerifiedPitcherVelocityInPlace } from '../data/kboVerifiedVelocity';
import { revisePitchMixInPlace } from '../data/pitchMixRevision';
import { getCurrentManagerRecord } from './managerTenureEngine';
import { syncVirtualForeignTeamPortraitsInPlace } from '../data/virtualForeignTeamPortraits';
import {
  FOREIGN_EXPORT_RETIRE_AGE,
  getForeignExportEndSeason,
  getForeignExportRenewalChance,
  isForeignExportRoute,
  isPastForeignExport,
} from '../utils/foreignExports';
import { getCareerCurrentIsoDate } from './ageEngine';
import { isInjuryPlayingTimeExcused } from './injuryRecallEngine';
import {
  inferNewsEventType,
  NEWS_IMAGE_CATALOG,
  SPECIAL_NEWS_EVENT_TYPES,
} from '../data/newsImageCatalog';
import { mapKboPlayerMilitaryToOverseas } from '../data/amateurAndOverseasData';
import {
  allocateUniqueVirtualForeignPortraitUrl,
  ensureVirtualForeignPortraitsInPlace,
} from '../data/virtualForeignPortraits';
import {
  assignUniqueVirtualRookiePortraitInPlace,
  ensureVirtualDraftedRookiePortraitsInPlace,
} from '../data/virtualRookiePortraits';
import {
  buildCoachSubRatings,
  COACH_ROLE_METADATA,
  COACH_ROLES,
  collectOccupiedRealCoachSeedNames,
  EXTENDED_COACH_ROLES,
  purgeVirtualCoachesAndBackfillRealInPlace,
  REAL_2026_TEAM_COACHES,
  REAL_FA_COACH_SEEDS,
  scoutAdditionalRealCoaches,
  toCoach,
} from '../data/coachesData';
import { createFreshDraftState } from '../data/draftPool';
import { resolveForeignCandidateHandedness } from '../utils/handedness';
import {
  DEFAULT_ACTIVE_SPEND_IDS,
  DEFAULT_INVESTMENTS,
  FACILITY_UPGRADES,
  getActiveOneTimeSpendOptions,
  getTeamSponsorChoices,
  OneTimeSpendDef,
  TICKET_PRICE_CONFIG,
} from '../data/financesData';
import {
  ensureClubLegendsHallOfFameInPlace,
  estimatePlayerCareerWar,
  evaluateRetiredNumberReview,
  inductPlayerToClubLegendsHofInPlace,
  RETIRED_NUMBER_MIN_CAREER_WAR,
  RETIRED_NUMBER_MIN_CLUB_TENURE,
} from './franchiseStarEngine';
import { getRivalryEffectProfile, getTeamRivalries } from './rivalryEngine';
import { addDaysIso, findNextRegularSeriesForTeam } from './schedule';
import { getFoggedRatingBounds } from './scoutingFogEngine';
import {
  ensurePlayerOotpRatingsInPlace,
  evolvePlayerOotpSubRatingsInPlace,
  reconcilePlayerOotpRatingsWithOvrPotInPlace,
  syncLegacyRatingsFromOotpInPlace,
  syncPitchSummaryFromOotpInPlace,
} from './ootpRatingsEngine';
import {
  isInactiveRosterTier,
  resetPlayerDissatisfactionOnTransferInPlace,
} from './dissatisfactionEngine';
import {
  applyCompetitiveBalanceDraftPenalties,
  computeSalaryCapSummary,
  ensureCompetitiveBalanceState,
  getCurrentCareerDate,
} from './salaryCapEngine';
import { assignTeamBullpenRolesInPlace, getPitcherRestDays } from './pitchingUsageEngine';
import {
  awardWaiverPlayerToTeamInPlace,
  ensureWaiverStateInPlace,
  KBO_WAIVER_FEE_BILLION,
  pickLowestRankedClaimant,
  processWaiverLifecycleInPlace,
  signUnclaimedFreeAgentForUser,
  submitUserWaiverClaim,
  waiveDomesticPlayerInPlace,
} from './waiverEngine';

export {
  submitUserWaiverClaim as submitWaiverClaimApplication,
  signUnclaimedFreeAgentForUser as signUnclaimedFreeAgent,
};
import {
  assertNotBlockedByArticle107,
  ensureAmateurAndOverseasStateInPlace,
  integrateAmateurAndOverseasIntoDraftCandidates,
} from './amateurOverseasEngine';
import {
  determineInitialOverseasLeague,
  ensureOverseasProgressionFieldsInPlace,
  normalizeOverseasLeagueLevel,
  resolveLastRealOverseasClubAndLeague,
} from './overseasProgressionEngine';
import {
  allocatePermanentPlayerId,
  ensureGlobalPlayerRegistryInPlace,
} from './playerRegistry';
import {
  checkHighSchoolDevelopmentalLimit,
  processAiClubsDevelopmentalRules,
  recordHighSchoolDevSigning,
} from './developmentalEngine';
import { getScoutedPreviousClub,
  FINAL_STANDINGS_2026_ORDER,
  FUTURES_NORTH_TEAMS,
  FUTURES_SOUTH_TEAMS,
  FUTURES_TEAM_IDS,
  FUTURES_TEAMS_META,
  getActiveFuturesTeamIds,
  getActiveTeamIds,
  isExpansionCareer,
  generateVirtualForeignMarket,
  KBO_TEAMS,
  MLB_CLUBS,
  TEAM_IDS,
} from '../data/kboTeams';
import { collectUsedVirtualPortraitUrls } from '../data/virtualForeignPortraits';
import {
  allocateTeamUniformNumber,
  applyRealPlayerMetadataAndNumbers,
  enforceNoRetiredUniformNumbers,
  ensurePlayerRichMetadata,
  ensurePlayerUniformNumberUniqueInPlace,
  getLiveCareerStats,
  REAL_KBO_HISTORICAL_LEGENDS,
  REAL_KBO_RETIRED_NUMBERS,
  REAL_MILITARY_EXEMPT_PLAYERS,
} from '../data/playerMetadata';
import { optimizeBattingLineup } from './lineupOptimizer';
import {
  adjustAiClubFinancesInPlace,
  ensureClubFinancesInPlace,
  transferPlayerClubFinancesInPlace,
} from './clubFinancesEngine';
import { detachDepartedPlayerFromClubInPlace } from './departedPlayerCleanup';
import { getTeamSeasonRows } from './teamSeasonStatsEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { ALL_HITTER_LINEUP_POSITIONS, getPositionProficiency } from './positionEngine';
import {
  assumeUnknownMilitaryStatusInPlace,
  canPlayerEnlistMilitary,
  isMandatoryActiveDutyOverdue,
  isMilitaryResolved,
  isMilitaryServing,
  isSangmuServing,
} from './militaryEngine';
import {
  appendPlayerMlbHistoryInPlace,
  ensureDraftPickProvenanceInPlace,
} from './leagueLifeEngine';
import {
  ensureSpecialFuturesRosters,
  injectUndraftedUlsanPlayersIntoDraft,
  simulateUlsanWhalesFuturesStats,
} from './specialFuturesEngine';
import { getUlsanWhalesFuturesStrength } from './ulsanWhalesSeasonEngine';
import {
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  ClubEventRecord,
  ClubInvestments,
  Coach,
  CoachRole,
  CoachSwapReport,
  CoachTacticalStyle,
  DevelopmentalCandidate,
  FuturesPlayerStats,
  FuturesStandingRow,
  FuturesTeamId,
  GameRecord,
  KboRuleChangeLog,
  KboRuleItem,
  LeagueHistoryState,
  ManagerFiringRecord,
  MlbExportPlayerRecord,
  NationalTeamEvent,
  OverseasPlayerRecord,
  NationalTeamRosterGroup,
  NewsArticle,
  OffseasonStep,
  OverseasTrainingRecord,
  OwnerEvaluationBreakdown,
  OwnerEvaluationState,
  PitcherStats,
  Player,
  PlayerComplaint,
  Position,
  PostingOffer,
  PostingRecord,
  ScoutDispatchMission,
  SeasonAwards,
  SeasonHistorySummary,
  SeriesFeedback,
  TeamId,
  TrophyRecord,
  VirtualForeignPoolItem,
  WaiverPlayerItem,
} from '../types/kbo';
import {
  ensureDeepFranchiseState,
  generateGmJobOffers,
  resolveDeepClubEvent,
  validateTradeCompliance,
} from './deepFranchise';
import { reconcileSecondaryDraftOnTeamChangeInPlace } from './secondaryDraftEngine';
import {
} from './franchiseStarEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import {
  appointActingManagerInPlace,
  ensureLeagueLifeStateInPlace,
  markReleasedPlayerSignedInPlace,
  recordReleasedPlayerInPlace,
  syncActingCaptainInPlace,
} from './leagueLifeEngine';
import { SeededRng } from './rng';
import {
  calcAVG,
  calcERA,
  calcOPS,
  calcWHIP,
  computeLeaderboards,
  computeStandings,
  emptyBatterStats,
  emptyPitcherStats,
  formatIP,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
  isTwoWayAutoDual,
} from './stats';

function cloneCareer(c: CareerSave): CareerSave {
  return cloneCareerState(c);
}

function bumpVersion(v: string): string {
  const m = v.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return `${v}.1`;
  return `v${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

export function emptyFuturesStats(): FuturesPlayerStats {
  return { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 };
}

export const REQUIRED_FIELDING_POSITIONS: Position[] = [
  'C',
  '1B',
  '2B',
  '3B',
  'SS',
  'LF',
  'CF',
  'RF',
];

export function getTeamRetiredNumbers(career: CareerSave, teamId: TeamId): number[] {
  const set = new Set<number>(REAL_KBO_RETIRED_NUMBERS[teamId] ?? []);
  for (const r of career.leagueHistory?.retiredNumbers ?? []) {
    if (r.teamId === teamId) set.add(r.number);
  }
  return Array.from(set);
}

export function getRetiredNumbersMap(career: CareerSave): Partial<Record<TeamId, number[]>> {
  const map: Partial<Record<TeamId, number[]>> = {};
  for (const tid of getActiveTeamIds(career)) {
    map[tid] = getTeamRetiredNumbers(career, tid);
  }
  return map;
}

export function validateUniqueLineup(
  players: Record<string, Player>,
  lineupOrder: string[],
  lineupPositions: Record<string, Position>
): { valid: boolean; error?: string } {
  const seen = new Map<Position, string>();
  for (const pid of lineupOrder) {
    const p = players[pid];
    if (!p) continue;
    if (p.role !== '타자') {
      return {
        valid: false,
        error: `${p.name} 선수는 투수이므로 선발 타자 라인업에 배치할 수 없습니다.`,
      };
    }
    const pos = lineupPositions[pid] ?? p.position;
    if (!ALL_HITTER_LINEUP_POSITIONS.includes(pos)) {
      return {
        valid: false,
        error: `${p.name} 선수의 배치 포지션(${pos})이 유효한 야수/DH 포지션이 아닙니다.`,
      };
    }
    const prevName = seen.get(pos);
    if (prevName) {
      return {
        valid: false,
        error: `선발 라인업에 ${pos} 포지션이 중복됩니다 (${prevName}, ${p.name}). 한 자리에 한 포지션만 배치할 수 있습니다.`,
      };
    }
    seen.set(pos, p.name);
  }
  return { valid: true };
}

/** 신생 제11구단 단장 해임 유예 마지막 시즌 (창단 첫 5시즌 2027~2031) */
export const EXPANSION_GM_GRACE_LAST_SEASON = 2031;

/** 단장 해임 보호 사유 (없으면 null) — 에디터 해고 금지 모드 또는 신생구단 창단 초기 5시즌 */
export function getGmDismissalProtection(
  career: CareerSave,
  season: number = career.season
): 'DISABLED' | 'EXPANSION_GRACE' | null {
  if (career.gmDismissalDisabled) return 'DISABLED';
  if (career.playerTeamId === '신생' && season <= EXPANSION_GM_GRACE_LAST_SEASON) return 'EXPANSION_GRACE';
  return null;
}

/**
 * 해임 보호 대상인데 이미 해임 통보를 받은 세이브를 '유임 (경고)'로 되돌린다.
 * @returns 해임이 취소되었는지 여부
 */
export function revokeGmDismissalIfProtectedInPlace(career: CareerSave): boolean {
  const ev = career.ownerEval;
  if (!ev?.isFired || !getGmDismissalProtection(career, ev.season)) return false;
  ev.isFired = false;
  ev.lastSeasonGrade = 'C';
  ev.lastSeasonVerdict = '유임 (경고)';
  ev.evaluationComment =
    career.gmDismissalDisabled
      ? '해고 금지 모드가 적용되어 해임 통보가 취소되고 경고와 함께 유임되었습니다.'
      : `신생구단 창단 초기 유예(${EXPANSION_GM_GRACE_LAST_SEASON}시즌까지)가 적용되어 해임 통보가 취소되고 경고와 함께 유임되었습니다.`;
  ev.ownerTrust = Math.max(38, ev.ownerTrust);
  career.gmJobOffers = [];
  return true;
}

export function buildInitialOwnerEval(teamId: TeamId, season: number): OwnerEvaluationState {
  // 신생 제11구단: 창단 초기에는 순위보다 전력 기반 구축을 목표로 설정
  if (teamId === '신생' && season <= EXPANSION_GM_GRACE_LAST_SEASON) {
    const yearNo = Math.max(1, season - 2026);
    const targetRank = yearNo === 1 ? 10 : yearNo === 2 ? 9 : yearNo === 3 ? 8 : 7;
    return {
      season,
      targetRank,
      targetRankLabel: `창단 ${yearNo}년차 전력 기반 구축 (${targetRank}위 이내)`,
      targetProfitNote: '미래 자원 확보 및 적자 최소화',
      ownerTrust: 68,
      isFired: false,
    };
  }
  const prevRank = KBO_TEAMS[teamId].prevRank2025;
  let targetRank = 5;
  let targetRankLabel = '가을야구 진출 (5위 이내)';
  let targetProfitNote = '적자 -25억 이내 재정 건전성 유지';

  if (prevRank <= 2) {
    targetRank = 2;
    targetRankLabel = '한국시리즈 우승 도전 (정규시즌 2위 이내)';
    targetProfitNote = '우승 경쟁 전력 유지 및 스폰서 수익 극대화';
  } else if (prevRank <= 5) {
    targetRank = 4;
    targetRankLabel = '포스트시즌 안정 진출 (정규시즌 4위 이내)';
    targetProfitNote = '티켓·유니폼 수익 흑자 기조 유지';
  } else if (prevRank <= 8) {
    targetRank = 6;
    targetRankLabel = '중위권 도약 및 가을야구 경쟁 (6위 이내)';
    targetProfitNote = '유망주 육성과 균형 재정 달성';
  } else {
    targetRank = 7;
    targetRankLabel = '최하위 탈출 및 리빌딩 성과 (7위 이내)';
    targetProfitNote = '미래 자원 확보 및 적자 최소화';
  }

  return {
    season,
    targetRank,
    targetRankLabel,
    targetProfitNote,
    ownerTrust: 68,
    isFired: false,
  };
}

/**
 * 2026 시즌 종료 기준 KBO 역대 공식 기록 아카이브 (통산 11개 부문 + 단일 시즌 8개 부문)
 * - 실제 KBO 공식 기록 기준선이며, 2027+ 인게임 시뮬레이션에서 이를 경신하면 자동 업데이트됩니다.
 */
export const KBO_OFFICIAL_ALL_TIME_RECORDS_2026: ReadonlyArray<{
  label: string;
  value: string;
  holder: string;
  season: number;
  lowerIsBetter?: boolean;
}> = [
  // 통산 기록 (11개 부문)
  { label: 'KBO 통산 최다 홈런', value: '538 HR', holder: '최진 (SSG · 현역)', season: 2026 },
  { label: 'KBO 통산 최다 안타', value: '2,734 H', holder: '최형욱 (삼성 · 현역)', season: 2026 },
  { label: 'KBO 통산 최다 타점', value: '1,843 RBI', holder: '최형욱 (삼성 · 현역)', season: 2026 },
  { label: 'KBO 통산 최다 득점', value: '1,560 R', holder: '최진 (SSG · 현역)', season: 2026 },
  { label: 'KBO 통산 최다 경기', value: '2,607 G', holder: '강민후 (삼성 · 현역)', season: 2026 },
  { label: 'KBO 통산 최다 도루', value: '549 SB', holder: '전준후 (현대·우리 · 은퇴)', season: 2009 },
  { label: 'KBO 통산 최다승', value: '210 승', holder: '송진욱 (한화 · 영구결번)', season: 2009 },
  { label: 'KBO 통산 최다 탈삼진', value: '2,270 K', holder: '양현중 (KIA · 현역)', season: 2026 },
  { label: 'KBO 통산 최다 세이브', value: '427 SV', holder: '오승훈 (삼성 · 영구결번)', season: 2025 },
  { label: 'KBO 통산 최다 홀드', value: '178 HLD', holder: '김진승 (LG · 현역)', season: 2026 },
  { label: 'KBO 통산 최저 ERA (1000IP+)', value: '1.20 ERA', holder: '선동연 (KIA · 영구결번)', season: 1995, lowerIsBetter: true },
  // 단일 시즌 기록 (8개 부문)
  { label: '한 시즌 최다 홈런', value: '56 HR', holder: '이승열 (삼성)', season: 2003 },
  { label: '한 시즌 최다 안타', value: '211 H', holder: '빅텐 레이예즈 (롯데)', season: 2026 },
  { label: '한 시즌 최다 타점', value: '158 RBI', holder: '르안 디아스 (삼성)', season: 2025 },
  { label: '한 시즌 최고 타율', value: '.412', holder: '백승윤 (MBC)', season: 1982 },
  { label: '한 시즌 최다 도루', value: '84 SB', holder: '이종빈 (해태)', season: 1994 },
  { label: '한 시즌 최다 탈삼진', value: '252 K', holder: '코딘 폰소 (한화)', season: 2025 },
  { label: '한 시즌 최다 세이브', value: '47 SV', holder: '오승훈 (삼성)', season: 2006 },
  { label: '한 시즌 최다 홀드', value: '40 HLD', holder: '김상서 (키움)', season: 2019 },
];

function parseNumericRecordValue(val: string): number {
  const n = Number(val.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

export function mergeOfficialAllTimeRecords(
  records?: ReadonlyArray<{ label: string; value: string; holder: string; season: number }>
): { label: string; value: string; holder: string; season: number }[] {
  const copy = (records ?? []).map((r) => ({ ...r }));
  syncOfficialAllTimeRecordsInPlace(copy);
  return copy;
}

function syncOfficialAllTimeRecordsInPlace(
  records: { label: string; value: string; holder: string; season: number }[]
): void {
  const byLabel = new Map<string, { label: string; value: string; holder: string; season: number }>();
  for (const r of records) {
    if (r?.label) byLabel.set(r.label, r);
  }

  const ordered: { label: string; value: string; holder: string; season: number }[] = [];
  const canonicalLabels = new Set<string>();

  for (const spec of KBO_OFFICIAL_ALL_TIME_RECORDS_2026) {
    canonicalLabels.add(spec.label);
    const existing = byLabel.get(spec.label);
    if (!existing) {
      ordered.push({
        label: spec.label,
        value: spec.value,
        holder: resolveCustomArchiveHolder(spec.label, spec.holder),
        season: spec.season,
      });
      continue;
    }
    const existingNum = parseNumericRecordValue(existing.value);
    const specNum = parseNumericRecordValue(spec.value);
    const existingBeatsOfficial =
      Number.isFinite(existingNum) &&
      Number.isFinite(specNum) &&
      (spec.lowerIsBetter ? existingNum < specNum : existingNum > specNum);
    const existingMatchesOfficial =
      Number.isFinite(existingNum) &&
      Number.isFinite(specNum) &&
      existingNum === specNum &&
      existing.season === spec.season;

    if (existingBeatsOfficial) {
      // 인게임 시뮬레이션으로 실제 2026 공식 기록을 이미 경신한 신기록은 그대로 보존 (패치 이름 치환만 반영)
      ordered.push({
        ...existing,
        holder: resolveCustomArchiveHolder(spec.label, existing.holder),
      });
    } else if (existingMatchesOfficial && existing.holder) {
      // 동일 수치·시즌의 기록은 로스터 패치로 수정된 보유자 이름을 덮어쓰지 않고 보존
      ordered.push({
        label: spec.label,
        value: spec.value,
        holder: resolveCustomArchiveHolder(spec.label, existing.holder),
        season: spec.season,
      });
    } else {
      ordered.push({
        label: spec.label,
        value: spec.value,
        holder: resolveCustomArchiveHolder(spec.label, spec.holder),
        season: spec.season,
      });
    }
  }

  // 혹시 커스텀/기타 라벨 기록이 있다면 하단에 보존
  for (const r of records) {
    if (r?.label && !canonicalLabels.has(r.label)) {
      ordered.push({
        ...r,
        holder: resolveCustomArchiveHolder(r.label, r.holder),
      });
    }
  }

  records.splice(0, records.length, ...ordered);
}

export function ensureFranchiseState(career: CareerSave): void {
  const isFirstFranchiseInit = !career.newsFeed;
  ensureDeepFranchiseState(career);
  ensureSpecialFuturesRosters(career);
  ensureGlobalPlayerRegistryInPlace(career);
  ensureAmateurAndOverseasStateInPlace(career);
  ensureLeagueLifeStateInPlace(career);
  ensureVirtualForeignPortraitsInPlace(career);
  syncVirtualForeignTeamPortraitsInPlace(career);
  ensureVirtualDraftedRookiePortraitsInPlace(career);
  if (!career.newsFeed) {
    career.newsFeed = [
      {
        id: `news-init-${career.season}`,
        date: `${career.season}-03-25`,
        season: career.season,
        category: '경기·시리즈',
        headline: `${career.season} KBO 리그 개막 앞두고 ${KBO_TEAMS[career.playerTeamId].name} 프런트 본격 가동`,
        body: `${KBO_TEAMS[career.playerTeamId].name}이(가) ${career.totalRegularGames}경기 대장정을 앞두고 선수단 전력 점검과 스폰서·재정 전략을 정비했습니다.`,
        teamId: career.playerTeamId,
        isHighlight: true,
      },
    ];
  }
  if (!career.clubEvents) career.clubEvents = [];
  if (!career.complaints) career.complaints = [];
  if (!career.coachSwapReports) career.coachSwapReports = [];
  if (!career.nationalTeamEvents) career.nationalTeamEvents = [];
  if (!career.waiverPool) career.waiverPool = [];
  if (!career.scoutMissions) career.scoutMissions = [];
  if (career.rainoutCount === undefined) career.rainoutCount = 0;

  if (!career.overseasTrainings) career.overseasTrainings = [];
  else if (career.overseasTrainings.length > 0) {
    // 기존 세이브 보정: 구버전에서 해외연수로 표기 OVR/POT만 올라가고 세부능력치가 미반영된 선수 자동 동기화
    const syncedIds = new Set<string>();
    for (const rec of career.overseasTrainings) {
      if (rec.status === '연수중') {
        const pl = career.players[rec.playerId];
        if (pl && pl.overseasTrainingLocation) {
          if (pl.rosterTier === '1군') {
            pl.rosterTier = '대기';
            pl.gameDayActive = false;
            const teamObj = career.teams[pl.teamId];
            if (teamObj) {
              teamObj.lineupOrder = teamObj.lineupOrder.filter((id) => id !== pl.id);
              teamObj.benchOrder = teamObj.benchOrder.filter((id) => id !== pl.id);
              teamObj.rotationOrder = teamObj.rotationOrder.filter((id) => id !== pl.id);
              teamObj.bullpenOrder = teamObj.bullpenOrder.filter((id) => id !== pl.id);
              if (teamObj.lineupPositions) delete teamObj.lineupPositions[pl.id];
            }
          }
          pl.benchIdleGames = 0;
          if (pl.activeDissatisfactionCauses?.length) {
            pl.activeDissatisfactionCauses = pl.activeDissatisfactionCauses.filter(
              (c) => c !== '출전 기회 부족' && c !== '2군 강등' && c !== '보직/역할 변경'
            );
          }
          for (const cmp of career.complaints ?? []) {
            if (
              !cmp.resolved &&
              cmp.playerId === pl.id &&
              (cmp.reason === '출장기회' || cmp.reason === '2군강등' || cmp.reason === '보직변경')
            ) {
              cmp.resolved = true;
              cmp.resolutionNote = '해외연수 파견 중 출전·벤치 불만 자동 종료';
            }
          }
        }
        continue;
      }
      if (rec.status !== '복귀완료' || syncedIds.has(rec.playerId)) continue;
      syncedIds.add(rec.playerId);
      const pl = career.players[rec.playerId];
      if (pl && pl.rosterTier !== '은퇴' && pl.rosterTier !== '해외이적') {
        reconcilePlayerOotpRatingsWithOvrPotInPlace(pl);
      }
    }
  }
  if (!career.managerFirings) career.managerFirings = [];
  if (!career.firedManagerTeamsThisSeason) career.firedManagerTeamsThisSeason = [];
  if (!career.seasonHistory) career.seasonHistory = [];
  if (career.newsAttendanceBoostPct === undefined) career.newsAttendanceBoostPct = 0;
  if (career.doubleheaderCount === undefined) career.doubleheaderCount = 0;

  if ((career.nationalTeamEvents?.length ?? 0) > 0) {
    reconcileNationalTeamMilitaryExemptionsInPlace(career);
  }

  // 기존 세이브 보정: 외국인·아시아쿼터 선수(예: 키움 재계약 불가 브룩즈)가 국내 FA 명단('FA')에 남아 있는 오류를 '제외후보'로 일괄 정리하고,
  // 교체/방출된 '제외후보' 선수가 구단 등번호를 점유하지 않도록 등번호를 해제
  for (const p of Object.values(career.players)) {
    if (p.category !== '국내' && p.rosterTier === 'FA') {
      p.rosterTier = '제외후보';
      p.gameDayActive = false;
      p.uniformNumber = undefined;
      p.contract.status = '만료';
      p.contract.yearsRemaining = 0;
      p.contract.isFAEligible = false;
      if (career.faCompetition?.negotiations?.[p.id]) {
        delete career.faCompetition.negotiations[p.id];
      }
    } else if (p.rosterTier === '제외후보' && p.uniformNumber !== undefined) {
      p.uniformNumber = undefined;
    }
  }

  const activeTeamsFr = getActiveTeamIds(career);
  if (!career.otherClubSponsors) {
    const sponsorsMap: Partial<Record<TeamId, string>> = {};
    for (const tid of activeTeamsFr) {
      const choices = getTeamSponsorChoices(tid);
      sponsorsMap[tid] = choices[0]?.name ?? `${KBO_TEAMS[tid].shortName} 공식 스폰서`;
    }
    career.otherClubSponsors = sponsorsMap;
  }
  ensureClubFinancesInPlace(career);

  // Ensure all active clubs have coaching metadata + subRatings
  const ensureCoachMetadata = (c: Coach) => {
    if (!c.nationality) c.nationality = '한국';
    if (!c.roleSummary) c.roleSummary = COACH_ROLE_METADATA[c.role]?.duties ?? '';
    if (!c.subRatings) {
      c.subRatings = buildCoachSubRatings(c.role, c.ability, c.name);
    }
  };
  const activeCoachNamesLeague = new Set<string>(
    activeTeamsFr.flatMap((tid) => (career.coaches[tid] ?? []).map((c) => c.name))
  );
  for (const tid of activeTeamsFr) {
    if (!career.coaches[tid]) career.coaches[tid] = [];
    for (const c of career.coaches[tid]) ensureCoachMetadata(c);
    if (tid !== '신생' && (isFirstFranchiseInit || career.coaches[tid].length === 0)) {
      const seedList = REAL_2026_TEAM_COACHES[tid] ?? [];
      for (const role of COACH_ROLES) {
        if (!career.coaches[tid].some((c) => c.role === role)) {
          const seed = seedList.find((s) => s.role === role);
          if (seed && !activeCoachNamesLeague.has(seed.name)) {
            career.coaches[tid].push(toCoach(seed, tid, `${tid}-${role}-auto`, true, true));
            activeCoachNamesLeague.add(seed.name);
          }
        }
      }
    }
  }
  if (Array.isArray(career.faCoaches)) {
    for (const c of career.faCoaches) ensureCoachMetadata(c);
  }

  // Ensure all players have nationality, draft/developmental acquisitionInfo & careerStats
  for (const p of Object.values(career.players)) {
    ensurePlayerRichMetadata(p);
  }

  // Ensure dynamic KBO rules & rule change history
  if (!career.activeKboRules || career.activeKboRules.length === 0) {
    career.activeKboRules = INITIAL_2026_KBO_RULES.map((r) => ({ ...r }));
  }
  if (!career.ruleChangeHistory) {
    career.ruleChangeHistory = [];
  }

  // Ensure MLB exports tracker (real KBO->MLB alumni baseline) & sync with overseasPlayers
  if (!career.mlbExports) {
    career.mlbExports = INITIAL_MLB_EXPORTS.map((m) => ({ ...m }));
  }
  syncMlbExportsWithOverseasInPlace(career);

  // 보유 자금이 흑자(>= 0)로 회복되었는데 과거 적자 지출 제한 문구가 남아 있는 경우 즉시 동기화 해제
  if (career.finances) {
    if (career.finances.cashBalanceBillion === null || career.finances.cashBalanceBillion >= 0) {
      if (career.finances.spendingFrozenReason) {
        career.finances.spendingFrozenReason = null;
      }
      if ((career.finances.cumulativeDeficitBillion ?? 0) > 0) {
        career.finances.cumulativeDeficitBillion = 0;
      }
    } else if (career.finances.spendingFrozenReason) {
      career.finances.cumulativeDeficitBillion = Number(
        Math.abs(career.finances.cashBalanceBillion).toFixed(2)
      );
      career.finances.spendingFrozenReason = `구단 운영 적자(${career.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
    }
  }

  // Ensure season-start developmental player recruitment market (#9)
  ensureSeasonDevelopmentalMarket(career);

  // Ensure all active Futures League teams (12 standard / 13 expansion incl. 신생 2군) exist
  if (!career.futuresStandings) {
    career.futuresStandings = {};
  }
  for (const fid of getActiveFuturesTeamIds(career)) {
    const meta = FUTURES_TEAMS_META[fid];
    const existing = career.futuresStandings[fid];
    if (!existing) {
      career.futuresStandings[fid] = {
        teamId: fid,
        division: meta.division,
        officialName: meta.officialName,
        homeCity: meta.homeCity,
        games: 0,
        wins: 0,
        losses: 0,
        draws: 0,
      };
    } else {
      existing.division = meta.division;
      existing.officialName = meta.officialName;
      existing.homeCity = meta.homeCity;
    }
  }

  const isPreservedRolledOverOwnerEval =
    career.phase === 'OFFSEASON' &&
    career.offseasonRolledOverSeason === career.season &&
    career.ownerEval?.season === career.season - 1;
  if (!career.ownerEval || (career.ownerEval.season !== career.season && !isPreservedRolledOverOwnerEval)) {
    const prevTrust = career.ownerEval?.ownerTrust ?? 68;
    const fresh = buildInitialOwnerEval(career.playerTeamId, career.season);
    fresh.ownerTrust = Math.max(45, Math.min(90, prevTrust));
    career.ownerEval = fresh;
  }
  revokeGmDismissalIfProtectedInPlace(career);

  const resolveLegendPosition = (l: (typeof REAL_KBO_HISTORICAL_LEGENDS)[number]): Position => {
    if (l.role === '투수') return l.playerName === '오승훈' ? 'CL' : 'SP';
    if (
      l.playerName === '이승열' ||
      l.playerName === '이대후' ||
      l.playerName === '장종현' ||
      l.playerName === '김태규'
    ) {
      return '1B';
    }
    if (l.playerName === '박경원' || l.playerName === '이만서' || l.playerName === '김영선') {
      return 'C';
    }
    if (l.playerName === '이종빈') return 'SS';
    return 'LF';
  };

  if (!career.leagueHistory) {
    const baseHistory: LeagueHistoryState = {
      retiredNumbers: REAL_KBO_HISTORICAL_LEGENDS.filter(
        (l) => l.uniformNumber !== undefined
      ).map((l) => ({
        teamId: l.teamId,
        number: l.uniformNumber!,
        playerName: resolveCustomRetiredLegendName(l.teamId, l.uniformNumber, l.playerName),
        position: resolveLegendPosition(l),
        retiredSeason: l.retiredYear ?? 2020,
        careerSummary: applyCustomHistoryName(`${l.notableStats} · ${l.careerSummary}`),
      })),
      hallOfFame: REAL_KBO_HISTORICAL_LEGENDS.map((l) => ({
        playerId: `hof-${l.playerName}`,
        playerName: resolveCustomRetiredLegendName(l.teamId, l.uniformNumber, l.playerName),
        teamId: l.teamId,
        position: resolveLegendPosition(l),
        inductedSeason: l.retiredYear ?? 2022,
        careerSummary: applyCustomHistoryName(`${l.notableStats} | ${l.careerSummary}`),
      })),
      trophies: [],
      clubRecords: KBO_OFFICIAL_ALL_TIME_RECORDS_2026.map((r) => ({
        label: r.label,
        value: r.value,
        holder: resolveCustomArchiveHolder(r.label, r.holder),
        season: r.season,
      })),
    };
    career.leagueHistory = baseHistory;
  } else {
    if (!Array.isArray(career.leagueHistory.clubRecords)) {
      career.leagueHistory.clubRecords = [];
    }
    // 구 세이브의 구버전 KBO 공식 기록(495 HR / 2,511 H / 2,076 K / 225 K 등)을 2026 공식 기록으로 자동 보정 (이미 경신된 인게임 신기록은 보존)
    syncOfficialAllTimeRecordsInPlace(career.leagueHistory.clubRecords);
    // Backfill complete verified KBO retired legends & Hall of Fame entries for older saves
    for (const l of REAL_KBO_HISTORICAL_LEGENDS) {
      const resolvedLegendName = resolveCustomRetiredLegendName(l.teamId, l.uniformNumber, l.playerName);
      if (
        !career.leagueHistory.hallOfFame.some(
          (h) =>
            h.playerId === `hof-${l.playerName}` ||
            h.playerName === l.playerName ||
            h.playerName === resolvedLegendName
        )
      ) {
        career.leagueHistory.hallOfFame.push({
          playerId: `hof-${l.playerName}`,
          playerName: resolvedLegendName,
          teamId: l.teamId,
          position: resolveLegendPosition(l),
          inductedSeason: l.retiredYear ?? 2022,
          careerSummary: applyCustomHistoryName(`${l.notableStats} | ${l.careerSummary}`),
        });
      }
      if (
        l.uniformNumber !== undefined &&
        !career.leagueHistory.retiredNumbers.some(
          (r) => r.teamId === l.teamId && r.number === l.uniformNumber
        )
      ) {
        career.leagueHistory.retiredNumbers.push({
          teamId: l.teamId,
          number: l.uniformNumber,
          playerName: resolvedLegendName,
          position: resolveLegendPosition(l),
          retiredSeason: l.retiredYear ?? 2020,
          careerSummary: applyCustomHistoryName(`${l.notableStats} · ${l.careerSummary}`),
        });
      }
    }
  }

  // 기존 세이브의 가상 감독·코치 자동 정리 및 실존 FA 지도자 풀 보충 (능력치 내림차순 유지)
  purgeVirtualCoachesAndBackfillRealInPlace(career);
  // 선발 유망주가 전부 불펜으로 등록되던 문제 1회 보정
  applyYoungPitcherRolesInPlace(career);

  if (!career.finances.activeSpendOfferIds || career.finances.activeSpendOfferIds.length !== 3) {
    career.finances.activeSpendOfferIds = [...DEFAULT_ACTIVE_SPEND_IDS];
  }
  if (!career.finances.usedSpendOfferIds) {
    career.finances.usedSpendOfferIds = [];
  }
  if (!career.finances.ticketPricePolicy) {
    career.finances.ticketPricePolicy = '표준';
  }

  for (const tid of getActiveTeamIds(career)) {
    const t = career.teams[tid];
    if (t && t.fanSentiment === undefined) {
      t.fanSentiment = Math.max(45, Math.min(82, Math.round(t.popularity * 0.8 + 10)));
      t.fanSentimentReason = '시즌 개막 기대감 유지';
    }
  }

  for (const p of Object.values(career.players)) {
    if (p.category !== '국내') {
      p.militaryStatus = '해당 없음';
    } else if (!p.militaryStatus || p.militaryStatus === '미확인') {
      assumeUnknownMilitaryStatusInPlace(p, career.season);
    }
    if ((p.category === '외국인' || p.category === '아시아쿼터') && p.kboAdaptation === undefined) {
      p.kboAdaptation = 86;
    }
    if (p.injuryHistoryCount === undefined) p.injuryHistoryCount = 0;
    if (p.recent3YrScore === undefined) {
      p.recent3YrScore = Math.max(40, Math.min(96, p.ability + (p.serviceYears >= 5 ? 2 : -1)));
    }
    if (p.contract && p.contract.startSeason === undefined) {
      const span = Math.max(1, p.contract.years || p.contract.yearsRemaining || 1);
      const rem = Math.max(1, p.contract.yearsRemaining || span);
      const start = Math.max(2020, career.season - Math.max(0, span - rem));
      p.contract.startSeason = start;
      p.contract.endSeason = start + span - 1;
    }
  }

  // Backfill uniform numbers and developmental players ONLY for legacy saves (real v20+ players keep unverified jersey as undefined)
  const isModernDb = /^v(19|[2-9]\d)_/.test(career.databaseVersion ?? '');
  const needsNumberBackfill = Object.values(career.players).some(
    (p) =>
      p.originType !== 'real' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      p.uniformNumber === undefined
  );
  const needsDevBackfill =
    !isModernDb &&
    TEAM_IDS.some(
      (tid) => !Object.values(career.players).some((p) => p.teamId === tid && p.rosterTier === '육성')
    );
  if (isFirstFranchiseInit || needsNumberBackfill || needsDevBackfill) {
    const seasonCompleted =
      career.lastServiceCreditedSeason === career.season ||
      (career.gamesPlayed >= career.totalRegularGames &&
        (career.phase === 'POSTSEASON' ||
          (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season)));
    applyRealPlayerMetadataAndNumbers(career.players, {
      preserveHanwhaMasterContracts: career.isPreservedMaster,
      preserveExistingContractsAndAges: !isFirstFranchiseInit,
      skipDevelopmentalBackfill: !isFirstFranchiseInit && isModernDb,
      season: career.season,
      seasonCompleted,
    });
  }
  void REAL_MILITARY_EXEMPT_PLAYERS;

  // Strictly guarantee NO active player wears any retired uniform number (real or custom)
  enforceNoRetiredUniformNumbers(career.players, getRetiredNumbersMap(career));

  // Ensure realistic waiver state & 6-role bullpen hierarchy for legacy saves
  ensureWaiverStateInPlace(career);

  // 구 세이브 정리: 이미 교체/방출('제외후보')·FA·은퇴·해외이적 처리된 선수의 잔여 불만 및 미해결 불만 티켓 자동 해소
  const editorEditedPlayers = career.editorOriginals?.players;
  for (const p of Object.values(career.players)) {
    // 기존 세이브 능력치 1회 보정: 사용자가 게임 에디터에서 직접 수정한 선수는 절대 덮어쓰지 않음
    const isUserEditedInEditor = Boolean(
      editorEditedPlayers && Object.prototype.hasOwnProperty.call(editorEditedPlayers, p.id)
    );
    if (
      !isUserEditedInEditor &&
      p.name === '안우준' &&
      p.role === '투수' &&
      p.category === '국내' &&
      p.age <= 30 &&
      p.potential < 94 &&
      (p.ootpRatings?.pitching?.stuff.pot ?? 0) < 97
    ) {
      p.potential = 94;
      if (p.ootpRatings?.pitching) {
        const pt = p.ootpRatings.pitching;
        pt.stuff.pot = Math.max(pt.stuff.pot, 97);
        pt.control.pot = Math.max(pt.control.pot, 91);
        pt.hrPrevent.pot = Math.max(pt.hrPrevent.pot, 92);
        pt.hitPrevent.pot = Math.max(pt.hitPrevent.pot, 94);
        pt.stamina = Math.max(pt.stamina, 78);
      }
    } else if (
      !isUserEditedInEditor &&
      p.name === '곽범' &&
      p.role === '투수' &&
      p.category === '국내' &&
      p.age <= 30 &&
      Math.max(
        p.ootpRatings?.pitching?.maxVelocityKmh ?? 0,
        p.pitchRepertoire?.maxVelocityKmh ?? 0
      ) < 158
    ) {
      p.ability = Math.max(p.ability, 89);
      p.potential = Math.max(p.potential, 94);
      if (p.pitchRepertoire) {
        p.pitchRepertoire.avgVelocityKmh = Math.max(p.pitchRepertoire.avgVelocityKmh, 152.2);
        p.pitchRepertoire.maxVelocityKmh = Math.max(p.pitchRepertoire.maxVelocityKmh, 160.0);
        p.pitchRepertoire.command = Math.max(p.pitchRepertoire.command, 83);
        p.pitchRepertoire.breakingSharpness = Math.max(p.pitchRepertoire.breakingSharpness, 90);
      }
      if (p.ootpRatings?.pitching) {
        const pt = p.ootpRatings.pitching;
        pt.avgVelocityKmh = Math.max(pt.avgVelocityKmh, 152.2);
        pt.maxVelocityKmh = Math.max(pt.maxVelocityKmh, 160.0);
        pt.stuff.cur = Math.max(pt.stuff.cur, 94);
        pt.stuff.pot = Math.max(pt.stuff.pot, 98);
        pt.movement.cur = Math.max(pt.movement.cur, 89);
        pt.movement.pot = Math.max(pt.movement.pot, 94);
        pt.control.cur = Math.max(pt.control.cur, 86);
        pt.control.pot = Math.max(pt.control.pot, 92);
        pt.hrPrevent.cur = Math.max(pt.hrPrevent.cur, 86);
        pt.hrPrevent.pot = Math.max(pt.hrPrevent.pot, 91);
        pt.hitPrevent.cur = Math.max(pt.hitPrevent.cur, 93);
        pt.hitPrevent.pot = Math.max(pt.hitPrevent.pot, 98);
        pt.stamina = Math.max(pt.stamina, 87);
      }
    } else if (
      !isUserEditedInEditor &&
      p.name === '라일린' &&
      p.role === '투수' &&
      p.category === '외국인' &&
      p.ability === 92 &&
      p.potential === 92
    ) {
      p.ability = 84;
      p.potential = 85;
      p.ootpRatings = undefined;
      ensurePlayerOotpRatingsInPlace(p);
    }
    applyVerifiedPitcherVelocityInPlace(p, isUserEditedInEditor);
    if (p.role === '투수') {
      revisePitchMixInPlace(p, isUserEditedInEditor);
      syncPitchSummaryFromOotpInPlace(p);
    }

    if (isInactiveRosterTier(p.rosterTier)) {
      if (
        (p.dissatisfaction ?? 0) > 0 ||
        p.tradeRequested ||
        (p.activeDissatisfactionCauses && p.activeDissatisfactionCauses.length > 0) ||
        p.pendingMeetingFollowUp
      ) {
        resetPlayerDissatisfactionOnTransferInPlace(career, p, '방출');
      }
    }
  }
  for (const c of career.complaints ?? []) {
    if (c.resolved) continue;
    const pl = career.players[c.playerId];
    if (!pl || pl.teamId !== career.playerTeamId || isInactiveRosterTier(pl.rosterTier)) {
      c.resolved = true;
      c.resolutionNote = '구단 이탈/이적으로 불만 종료';
    }
  }
  for (const tid of getActiveTeamIds(career)) {
    const team = career.teams[tid];
    if (!team) continue;
    const needsRoles = team.bullpenOrder.some((id) => {
      const bp = career.players[id];
      return bp && bp.rosterTier === '1군' && (!bp.pitchRole || bp.pitchRole === '중간');
    });
    if (needsRoles) {
      assignTeamBullpenRolesInPlace(career, tid);
    }
  }
}

/**
 * 시즌 뉴스 분류 시즌 계산:
 * - 정규시즌/포스트시즌 뉴스는 현재 시즌(career.season)
 * - 오프시즌 스토브리그 뉴스는 다음 시즌(career.season + 1)으로 분류
 */
export function getNewsArticleSeason(
  career: Pick<CareerSave, 'season' | 'phase' | 'offseasonRolledOverSeason'>
): number {
  return career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
    ? career.season + 1
    : career.season;
}

/**
 * 다음 시즌 시작 시 한 번만 이전 시즌(season < newSeason) 뉴스를 일괄 정리한다.
 * - FA·트레이드·부상·수상·타구단·MLB 등 모든 카테고리에 동일 적용
 * - 오프시즌 스토브리그(season === newSeason) 및 새 시즌 뉴스는 유지
 * - 뉴스 피드만 정리하며 선수 기록·계약·이적 이력·수상 내역은 일절 변경하지 않는다.
 */
export function prunePreviousSeasonNewsInPlace(career: CareerSave, newSeason: number): number {
  if (career.lastNewsPrunedForSeason === newSeason) return 0;
  const before = career.newsFeed?.length ?? 0;
  career.newsFeed = (career.newsFeed ?? []).filter((n) => n.season >= newSeason);
  career.lastNewsPrunedForSeason = newSeason;
  return Math.max(0, before - career.newsFeed.length);
}

export function pushNews(career: CareerSave, article: Omit<NewsArticle, 'id' | 'season'>): void {
  ensureFranchiseState(career);
  const resolvedEventType = inferNewsEventType(article);
  const catEntry = NEWS_IMAGE_CATALOG[resolvedEventType] ?? NEWS_IMAGE_CATALOG.DEFAULT_NEWS;
  const resolvedImportance =
    article.importance ??
    (SPECIAL_NEWS_EVENT_TYPES.has(resolvedEventType)
      ? 'special'
      : article.isHighlight && catEntry.defaultImportance === 'normal'
      ? 'major'
      : catEntry.defaultImportance);
  const snapshotTeamId =
    article.articleTeamId ??
    article.toTeamId ??
    article.teamId ??
    (article.playerId && career.players[article.playerId]
      ? career.players[article.playerId].teamId
      : undefined);

  const full: NewsArticle = {
    id: `news-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    season: getNewsArticleSeason(career),
    ...article,
    eventType: resolvedEventType,
    importance: resolvedImportance,
    articleTeamId: snapshotTeamId,
  };
  career.newsFeed!.unshift(full);
  if (career.newsFeed!.length > 60) {
    career.newsFeed = career.newsFeed!.slice(0, 60);
  }

  // #11: News -> Fan sentiment, Attendance boost, Owner trust linkage
  if (full.teamId === career.playerTeamId) {
    const tState = career.teams[career.playerTeamId];
    if (tState && typeof full.fanSentimentImpact === 'number' && full.fanSentimentImpact !== 0) {
      tState.fanSentiment = Math.max(15, Math.min(100, (tState.fanSentiment ?? 65) + full.fanSentimentImpact));
    }
    if (typeof full.attendanceImpactPct === 'number' && full.attendanceImpactPct !== 0) {
      career.newsAttendanceBoostPct = Math.max(
        -15,
        Math.min(20, Number(((career.newsAttendanceBoostPct ?? 0) + full.attendanceImpactPct).toFixed(1)))
      );
    }
    if (career.ownerEval && typeof full.ownerTrustImpact === 'number' && full.ownerTrustImpact !== 0) {
      career.ownerEval.ownerTrust = Math.max(
        5,
        Math.min(100, career.ownerEval.ownerTrust + full.ownerTrustImpact)
      );
    }
  }
}

export function unlockTrophy(
  career: CareerSave,
  trophy: Omit<TrophyRecord, 'id' | 'season' | 'teamId'>
): void {
  ensureFranchiseState(career);
  const existing = career.leagueHistory!.trophies.find(
    (t) => t.season === career.season && t.title === trophy.title && t.teamId === career.playerTeamId
  );
  if (existing) return;
  career.leagueHistory!.trophies.unshift({
    id: `trophy-${career.season}-${career.leagueHistory!.trophies.length + 1}`,
    season: career.season,
    teamId: career.playerTeamId,
    ...trophy,
  });
}

/**
 * 시즌 최종 순위(1위~10위) 계산
 * - 포스트시즌 완료 시: 1위 한국시리즈 우승팀 → 2위 KS 준우승 → 3위 PO 패자 → 4위 준PO 패자 → 5위 WC 패자 → 6~10위 정규시즌 순위
 * - 정규시즌 경기 미진행 시: 2026시즌 최종 순위 기준(삼성 → KT → KIA → LG → 두산 → SSG → 롯데 → NC → 한화 → 키움)
 */
export function computeFinalSeasonStandingsOrder(career: CareerSave): TeamId[] {
  const activeTeams = getActiveTeamIds(career);
  const standings = computeStandings(career.gamesLedger, activeTeams);
  if (standings.length !== activeTeams.length || !standings.some((r) => r.games > 0)) {
    return isExpansionCareer(career)
      ? [...FINAL_STANDINGS_2026_ORDER, '신생']
      : [...FINAL_STANDINGS_2026_ORDER];
  }

  const regOrder = standings.map((r) => r.teamId);
  const ps = career.postseason;
  if (!ps || (!ps.champion && (!ps.seriesHistory || ps.seriesHistory.length === 0))) {
    return regOrder;
  }

  const finalOrder: TeamId[] = [];
  const pushUnique = (tid?: TeamId | null) => {
    if (tid && !finalOrder.includes(tid)) finalOrder.push(tid);
  };

  const history = ps.seriesHistory ?? [];
  const ksSeries = history.find((s) => s.round === 'KOREAN_SERIES');
  const poSeries = history.find((s) => s.round === 'PO');
  const semiPoSeries = history.find((s) => s.round === 'SEMI_PO');
  const wcSeries = history.find((s) => s.round === 'WILDCARD');

  const loserOf = (s?: (typeof history)[number]): TeamId | null => {
    if (!s || !s.winnerTeam) return null;
    return s.winnerTeam === s.higherSeedTeam ? s.lowerSeedTeam : s.higherSeedTeam;
  };

  // 1위: 한국시리즈 우승팀 (반드시 드래프트 마지막 기본 지명 순번 배정)
  pushUnique(ps.champion ?? ksSeries?.winnerTeam ?? null);
  // 2위: 한국시리즈 준우승팀
  pushUnique(loserOf(ksSeries));
  // 3위: 플레이오프 패자
  pushUnique(loserOf(poSeries));
  // 4위: 준플레이오프 패자
  pushUnique(loserOf(semiPoSeries));
  // 5위: 와일드카드 패자
  pushUnique(loserOf(wcSeries));
  // 6~10위 (및 포스트시즌 미완료 구단): 정규시즌 성적순
  for (const tid of regOrder) {
    pushUnique(tid);
  }

  return finalOrder;
}

/**
 * 신인 드래프트 기본 지명 순서 계산 (직전 시즌 최종 순위의 역순)
 * - 1~11라운드 모두 동일한 기본 순서를 적용 (한국시리즈 우승팀 = 10순위 마지막 기본 지명 순번)
 * - 지명권 트레이드는 tradedDraftPicks로 별도 반영
 */
export function computeReverseDraftOrder(career: CareerSave): TeamId[] {
  return [...computeFinalSeasonStandingsOrder(career)].reverse();
}

/**
 * 2군 퓨처스리그 (북부 6팀 · 남부 6팀, 상무 피닉스·울산 웨일스 포함) 3경기 시뮬레이션 + 재활 출전 + 유망주 성장
 */
export function simulateFuturesSeriesAndRehab(
  next: CareerSave,
  rng: SeededRng,
  dateStr: string
): void {
  ensureFranchiseState(next);
  const standings = next.futuresStandings!;
  const isInterleague = next.currentSeriesIndex % 4 === 0;

  const matchups: [FuturesTeamId, FuturesTeamId][] = [];
  const activeSouth: FuturesTeamId[] = isExpansionCareer(next)
    ? [...FUTURES_SOUTH_TEAMS, '신생']
    : [...FUTURES_SOUTH_TEAMS];
  if (isInterleague) {
    const northShuf = rng.shuffle([...FUTURES_NORTH_TEAMS]);
    const southShuf = rng.shuffle(activeSouth);
    const pairCount = Math.min(northShuf.length, southShuf.length);
    for (let i = 0; i < pairCount; i++) {
      matchups.push([northShuf[i], southShuf[i]]);
    }
  } else {
    const northShuf = rng.shuffle([...FUTURES_NORTH_TEAMS]);
    const southShuf = rng.shuffle(activeSouth);
    for (let i = 0; i + 1 < northShuf.length; i += 2) {
      matchups.push([northShuf[i], northShuf[i + 1]]);
    }
    for (let i = 0; i + 1 < southShuf.length; i += 2) {
      matchups.push([southShuf[i], southShuf[i + 1]]);
    }
  }

  const getFuturesRoster = (fid: FuturesTeamId): Player[] => {
    if (fid === '상무') {
      return Object.values(next.players).filter(
        (p) =>
          isSangmuServing(p) &&
          !isPlayerOnNationalTeamDuty(p, next.gamesPlayed)
      );
    }
    if (fid === '울산') {
      return [];
    }
    return Object.values(next.players).filter(
      (p) => p.teamId === fid && (p.rosterTier === '2군' || p.rosterTier === '육성')
    );
  };

  const getFuturesStrength = (fid: FuturesTeamId, roster: Player[]): number => {
    if (fid === '상무') {
      if (roster.length > 0) {
        const avg = roster.reduce((s, p) => s + p.ability, 0) / roster.length;
        return Math.max(69, avg * 0.5 + 36);
      }
      return 70.5; // 국군체육부대 상무는 전통적 남부 강호
    }
    if (fid === '울산') {
      return getUlsanWhalesFuturesStrength(next); // 주전 9명·주축 투수 10명 기준
    }
    return roster.length > 0 ? roster.reduce((s, p) => s + p.ability, 0) / roster.length : 63;
  };

  // KBO 퓨처스리그 정규시즌 정원: 팀당 114경기 상한 (현실 110~116경기 수준 유지 · 재활/전역은 상시 진행)
  const MAX_FUTURES_REGULAR_GAMES = 114;

  for (const [teamA, teamB] of matchups) {
    const rosterA = getFuturesRoster(teamA);
    const rosterB = getFuturesRoster(teamB);
    const avgA = getFuturesStrength(teamA, rosterA);
    const avgB = getFuturesStrength(teamB, rosterB);

    const remainingA = Math.max(0, MAX_FUTURES_REGULAR_GAMES - standings[teamA].games);
    const remainingB = Math.max(0, MAX_FUTURES_REGULAR_GAMES - standings[teamB].games);
    const gamesInSeries = Math.min(3, remainingA, remainingB);

    let winsA = 0;
    let winsB = 0;

    for (let g = 0; g < gamesInSeries; g++) {
      const aWinProb = Math.max(0.28, Math.min(0.72, 0.5 + (avgA - avgB) * 0.025));
      const roll = rng.next();
      standings[teamA].games += 1;
      standings[teamB].games += 1;
      if (roll < 0.04) {
        standings[teamA].draws += 1;
        standings[teamB].draws += 1;
      } else if (roll < aWinProb) {
        standings[teamA].wins += 1;
        standings[teamB].losses += 1;
        winsA += 1;
      } else {
        standings[teamB].wins += 1;
        standings[teamA].losses += 1;
        winsB += 1;
      }
    }

    const updateFuturesTeam = (roster: Player[], wins: number, seriesGames: number) => {
      for (const p of roster) {
        if (p.injury && p.injury.daysRemaining > 4) continue;
        if (!p.futuresStats) p.futuresStats = emptyFuturesStats();
        const fs = p.futuresStats;

        // Rehab game countdown (퓨처스 정규시즌 종료 후에도 재활 점검은 정상 진행)
        if (p.rehabGamesLeft && p.rehabGamesLeft > 0) {
          p.rehabGamesLeft = Math.max(0, p.rehabGamesLeft - 2);
          p.form = Math.min(2, p.form + 1);
          if (p.rehabGamesLeft === 0 && p.teamId === next.playerTeamId) {
            pushNews(next, {
              date: dateStr,
              category: '구단사건',
              headline: `[재활 완료] ${p.name}, 2군 퓨처스 실전 점검 마치고 1군 콜업 준비`,
              body: `${p.name} 선수가 퓨처스리그 재활 등판을 정상 소화하며 컨디션을 회복했습니다.`,
              teamId: p.teamId,
            });
          }
        }

        if (seriesGames <= 0) continue;

        if (p.role === '타자') {
          const isKeyFuturesProspect = p.age <= 24 && p.potential >= 70;
          // 퓨처스 주전 유망주 기준 시즌 ~88~106G / 310~390AB 현실 분포
          const gamesPlayedNow = Math.min(
            seriesGames,
            isKeyFuturesProspect
              ? rng.next() < 0.85
                ? rng.int(2, 3)
                : 1
              : rng.next() < 0.72
                ? rng.int(1, 3)
                : 0
          );
          if (gamesPlayedNow <= 0) continue;
          const ab = gamesPlayedNow * rng.int(3, 4);
          const ob = p.ootpRatings?.batting;
          const eyeFactor = ob ? (ob.eye.cur - 55) * 0.0022 : (p.ability - 62) * 0.0018;
          const bbRate = Math.max(0.05, Math.min(0.18, 0.095 + eyeFactor));
          const bb = Math.max(0, Math.round(ab * bbRate + (rng.next() - 0.5) * 0.8));
          const hitRate = Math.max(0.18, Math.min(0.42, 0.255 + (p.ability - 63) * 0.008));
          const hits = Math.min(ab, Math.max(0, Math.round(ab * hitRate + (rng.next() - 0.45) * 1.4)));
          const pwrFactor = ob ? (ob.hrPower.cur - 55) * 0.003 : (p.ability - 65) * 0.005;
          const hr = hits > 0 && rng.next() < Math.max(0.04, 0.12 + pwrFactor) ? 1 : 0;
          const nonHrHits = Math.max(0, hits - hr);
          const b2 = nonHrHits > 0 && rng.next() < 0.26 ? 1 : 0;
          const b3 = nonHrHits - b2 > 0 && (p.ootpRatings?.baserunning.speed ?? 55) >= 62 && rng.next() < 0.06 ? 1 : 0;
          const rbi = hr + (hits >= 2 && rng.next() < 0.55 ? rng.int(1, 2) : 0);
          const runs = hr + (hits + bb >= 2 && rng.next() < 0.52 ? 1 : 0);
          const sb =
            hits + bb >= 1 && (p.ootpRatings?.baserunning.speed ?? 52) >= 62 && rng.next() < 0.22
              ? 1
              : 0;
          fs.G += gamesPlayedNow;
          fs.PA = (fs.PA ?? fs.AB) + ab + bb;
          fs.AB += ab;
          fs.H += hits;
          fs.B2 = (fs.B2 ?? 0) + b2;
          fs.B3 = (fs.B3 ?? 0) + b3;
          fs.BB = (fs.BB ?? 0) + bb;
          fs.HR += hr;
          fs.RBI += rbi;
          fs.R = (fs.R ?? 0) + runs;
          fs.SB = (fs.SB ?? 0) + sb;
        } else {
          const isStarter = p.pitchRole === '선발' || p.position === 'SP';
          const isKeyFuturesProspect = p.age <= 24 && p.potential >= 70;
          // 퓨처스 선발 로테이션(주 1회·약 52% 시리즈 등판 -> 시즌 ~18~22GS, ~95~120IP) / 불펜(약 62% 시리즈 1~2G -> ~35~50G, ~45~65IP)
          const pitchChance = isStarter
            ? isKeyFuturesProspect
              ? 0.54
              : 0.46
            : isKeyFuturesProspect
              ? 0.66
              : 0.56;
          if (rng.next() >= pitchChance) continue;
          const outs = isStarter
            ? isKeyFuturesProspect
              ? rng.int(13, 17)
              : rng.int(11, 16)
            : isKeyFuturesProspect
              ? rng.int(3, 6)
              : rng.int(2, 5);
          const erRate = Math.max(0.15, 0.48 - (p.ability - 63) * 0.015);
          const er = Math.max(0, Math.round((outs / 3) * erRate + (rng.next() - 0.5) * 1.2));
          const so = Math.min(outs, Math.max(1, Math.round((outs / 3) * (0.85 + rng.next() * 0.4))));
          const appsNow = isStarter ? 1 : outs >= 5 ? 2 : 1;
          fs.G += appsNow;
          if (isStarter) fs.GS = (fs.GS ?? 0) + 1;
          fs.outs += outs;
          fs.ER += er;
          fs.SO += so;
          if (wins >= 2 && er <= 2 && rng.next() < 0.4) fs.W += 1;
          else if (wins === 0 && er >= 3 && rng.next() < 0.35) fs.L += 1;
        }

        // Slump recovery & hot-streak boost in 2군
        if (p.form < 0 && rng.next() < 0.65) {
          p.form = Math.min(2, p.form + 1);
        } else if (p.role === '타자' && fs.G >= 4 && fs.AB >= 14 && fs.H / fs.AB >= 0.325) {
          p.form = Math.min(4, Math.max(p.form, 2) + (rng.next() < 0.4 ? 1 : 0));
        } else if (
          p.role === '투수' &&
          fs.G >= 3 &&
          fs.outs >= 15 &&
          (fs.ER * 27) / Math.max(1, fs.outs) <= 2.6
        ) {
          p.form = Math.min(4, Math.max(p.form, 2) + (rng.next() < 0.4 ? 1 : 0));
        }
        // (2군 실전 성적·훈련·코칭 기반 성장은 simulator.ts의 정기 성장 평가에서 세부능력치와 함께 통합 반영)
      }
    };

    updateFuturesTeam(rosterA, winsA, gamesInSeries);
    updateFuturesTeam(rosterB, winsB, gamesInSeries);
    if (gamesInSeries > 0) {
      if (teamA === '울산') simulateUlsanWhalesFuturesStats(next, rng, dateStr, winsA, winsB);
      if (teamB === '울산') simulateUlsanWhalesFuturesStats(next, rng, dateStr, winsB, winsA);
    }
  }

  // Check 1.5-year (216G) Sangmu military discharges during the regular season
  processSangmuDischarges(next, rng, dateStr);

  // [패치 2026.12.16-21] 상무 2차 선발: 정규시즌 중 5월 입대일이 지나면 1회 진행
  processSangmuSecondRoundIfDue(next, rng, dateStr);
}

/** 상무 2차 선발 입대 기준일 (게임 일정) */
export function getSangmuSecondRoundEnlistDate(season: number): string {
  return `${season}-05-04`;
}

export interface SangmuNextRoundInfo {
  round: 1 | 2;
  /** 입대 연도 */
  enlistYear: number;
  label: string;
  applyDeadline: string;
  enlistDate: string;
  /** 원서 접수가 마감되어 심사 중인지 (지원 변경 불가) */
  applicationsClosed: boolean;
}

/** 사용자 구단 지원 명단이 반영될 다음 상무 선발 회차 */
export function getSangmuNextRoundInfo(career: CareerSave): SangmuNextRoundInfo {
  const season = career.season;
  const today = getCareerCurrentIsoDate(career) ?? `${season}-03-01`;
  const secondRoundPending =
    career.sangmuSecondRoundSeason !== season &&
    ((career.phase === 'REGULAR_SEASON' && today < getSangmuSecondRoundEnlistDate(season)) ||
      (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === season));
  if (secondRoundPending) {
    const applyDeadline = `${season}-04-05`;
    return {
      round: 2,
      enlistYear: season,
      label: `${season}년 2차 (5월 입대)`,
      applyDeadline,
      enlistDate: getSangmuSecondRoundEnlistDate(season),
      applicationsClosed: career.phase === 'REGULAR_SEASON' && today.slice(0, 4) === String(season) && today >= applyDeadline,
    };
  }
  return {
    round: 1,
    enlistYear: season + 1,
    label: `${season + 1}년 1차 (3월 입대)`,
    applyDeadline: `${season}-11-14`,
    enlistDate: `${season + 1}-03-05`,
    applicationsClosed: false,
  };
}

/**
 * 정규시즌 중 상무 2차 선발(5월 입대)을 시즌당 1회 진행합니다.
 * - 사용자 구단은 지원 명단(sangmuApplicantIds)에 올린 선수만 심사 대상
 * - 2차 이후 접수한 지원은 다음 1차(시즌 종료 후) 선발로 이어집니다.
 */
export function processSangmuSecondRoundIfDue(next: CareerSave, rng: SeededRng, dateStr?: string): boolean {
  if (next.phase !== 'REGULAR_SEASON') return false;
  if (next.sangmuSecondRoundSeason === next.season) return false;
  const today = dateStr ?? getCareerCurrentIsoDate(next);
  if (!today || today.slice(0, 4) !== String(next.season)) return false;
  const enlistDate = getSangmuSecondRoundEnlistDate(next.season);
  if (today < enlistDate) return false;
  next.sangmuSecondRoundSeason = next.season;
  processMandatorySangmuEnlistments(next, rng, today, undefined, { round: 2 });
  return true;
}

export interface FuturesCallupCandidateEval {
  player: Player;
  score: number;
  isHot: boolean;
  statLine: string;
  reason: string;
}

/**
 * 2군(퓨처스리그) 실전 성적을 평가하여 1군 콜업 추천 점수·요약 문구 산출
 * - 2군에서 뛰어난 타율/장타(타자) 또는 ERA/탈삼진(투수)을 기록하면 콜업 추천 최우선으로 반영
 */
export function evaluateFuturesCallupCandidate(p: Player): FuturesCallupCandidateEval {
  const fs = p.futuresStats;
  const baseScore = p.ability * 0.72 + p.potential * 0.18 + p.form * 2.2;

  if (p.role === '타자') {
    if (fs && fs.G >= 5 && fs.AB >= 16) {
      const avg = fs.H / Math.max(1, fs.AB);
      const hrPer10G = (fs.HR / Math.max(1, fs.G)) * 10;
      const rbiPer10G = (fs.RBI / Math.max(1, fs.G)) * 10;
      const statLine = `퓨처스 ${fs.G}G 타율 ${avg.toFixed(3)} · ${fs.HR}홈런 ${fs.RBI}타점`;
      // 충분한 표본(10G·32AB 이상)과 최소 1군 진입 가능 기량(OVR 64+)을 동시에 충족할 때만 맹타(isHot) 판정
      const hasEnoughSample = fs.G >= 10 && fs.AB >= 32;
      const isHot =
        hasEnoughSample &&
        p.ability >= 64 &&
        (avg >= 0.32 ||
          (avg >= 0.295 && fs.HR >= 4) ||
          (avg >= 0.285 && fs.RBI >= 15 && fs.G >= 12));
      const rawPerfBonus =
        (avg - 0.27) * 55 +
        Math.min(5, hrPer10G * 1.4) +
        Math.min(4, rbiPer10G * 0.35) +
        (isHot ? 6 : 0);
      const perfBonus = Math.max(-8, Math.min(14, rawPerfBonus));
      return {
        player: p,
        score: Number((baseScore + perfBonus).toFixed(2)),
        isHot,
        statLine,
        reason: isHot
          ? `${statLine} 맹타 (OVR ${p.ability}) → 1군 콜업 강력 추천`
          : `${statLine} · ${p.position} 백업 보강 검토`,
      };
    }
    return {
      player: p,
      score: Number(baseScore.toFixed(2)),
      isHot: false,
      statLine: fs && fs.G > 0 ? `퓨처스 ${fs.G}G 출전` : '퓨처스 대기',
      reason:
        p.potential >= 82
          ? `핵심 유망주(${p.age}세 · ${p.ability}/${p.potential}) 1군 실전 콜업 검토`
          : `2군 즉시전력(${p.position} · 능력치 ${p.ability}) 1군 백업 보강`,
    };
  }

  if (fs && fs.G >= 3 && fs.outs >= 15) {
    const era = (fs.ER * 27) / Math.max(1, fs.outs);
    const kPer9 = (fs.SO * 27) / Math.max(1, fs.outs);
    const ipText = `${Math.floor(fs.outs / 3)}.${fs.outs % 3}`;
    const statLine = `퓨처스 ${fs.G}G ${ipText}이닝 ERA ${era.toFixed(2)} · ${fs.SO}K`;
    // 충분한 표본(5G·10이닝 이상)과 최소 1군 진입 가능 기량(OVR 64+)을 충족할 때만 호투(isHot) 판정
    const hasEnoughSample = fs.G >= 5 && fs.outs >= 30;
    const isHot =
      hasEnoughSample &&
      p.ability >= 64 &&
      (era <= 2.5 ||
        (era <= 3.0 && kPer9 >= 9.0 && fs.outs >= 45) ||
        (fs.W >= 4 && era <= 3.0));
    const rawPerfBonus =
      (3.6 - era) * 4.5 +
      Math.max(0, kPer9 - 7.5) * 1.0 +
      Math.min(4, fs.W * 1.0) +
      (isHot ? 6 : 0);
    const perfBonus = Math.max(-8, Math.min(14, rawPerfBonus));
    return {
      player: p,
      score: Number((baseScore + perfBonus).toFixed(2)),
      isHot,
      statLine,
      reason: isHot
        ? `${statLine} 호투 (OVR ${p.ability}) → 1군 콜업 강력 추천`
        : `${statLine} · 마운드 뎁스 보강 검토`,
    };
  }

  return {
    player: p,
    score: Number(baseScore.toFixed(2)),
    isHot: false,
    statLine: fs && fs.G > 0 ? `퓨처스 ${fs.G}G 등판` : '퓨처스 대기',
    reason:
      p.potential >= 82
        ? `핵심 유망주(${p.age}세 · ${p.ability}/${p.potential}) 1군 실전 콜업 검토`
        : `2군 즉시전력(${p.position} · 능력치 ${p.ability}) 1군 마운드 보강`,
  };
}

type BatterPositionFitTier = 'EXACT' | 'SECONDARY' | 'DH_OK' | 'INCOMPATIBLE';

const COACH_OUTFIELD_POSITIONS: ReadonlySet<Position> = new Set(['LF', 'CF', 'RF']);
const COACH_MIDDLE_INFIELD_POSITIONS: ReadonlySet<Position> = new Set(['2B', 'SS']);
const COACH_CORNER_INFIELD_POSITIONS: ReadonlySet<Position> = new Set(['1B', '3B']);

/**
 * 타격코치 라인업 교체·2군 콜업 추천 시 타자의 목표 포지션 소화 가능 여부 및 적합도 산출
 * - 주포지션 정확 일치 최우선, 포수(C)·센터라인(SS/CF) 엄격 보호, 포지션 불일치 추천 원천 차단
 */
export function evaluateBatterPositionFitForCoachRecommendation(
  candidate: Player,
  targetPos: Position
): { compatible: boolean; tier: BatterPositionFitTier; fitBonus: number; label: string } {
  if (candidate.role !== '타자') {
    return { compatible: false, tier: 'INCOMPATIBLE', fitBonus: -999, label: '불가' };
  }
  const prof = getPositionProficiency(candidate, targetPos);

  if (candidate.position === targetPos) {
    return { compatible: true, tier: 'EXACT', fitBonus: 20, label: `${targetPos} 주포지션` };
  }

  if (targetPos === 'DH') {
    if (candidate.position === 'C' && candidate.ability < 80) {
      return { compatible: false, tier: 'INCOMPATIBLE', fitBonus: -999, label: '포수 DH 비권장' };
    }
    const dhBonus =
      candidate.position === '1B' || candidate.position === 'LF' || candidate.position === 'RF'
        ? 8
        : 4;
    return { compatible: true, tier: 'DH_OK', fitBonus: dhBonus, label: `${candidate.position}→DH 기용` };
  }

  // 포수(C)는 주포지션 C 또는 명시적 보조 포수(숙련도 65+)만 허용
  if (targetPos === 'C') {
    if (candidate.secondaryPositions?.includes('C') && prof >= 65) {
      return { compatible: true, tier: 'SECONDARY', fitBonus: 6, label: `보조 포수(숙련 ${prof})` };
    }
    return { compatible: false, tier: 'INCOMPATIBLE', fitBonus: -999, label: '포수 불가' };
  }

  // 핵심 센터라인(SS/CF)은 명시적 보조포지션 또는 숙련도 62+ 만 허용
  if (targetPos === 'SS' || targetPos === 'CF') {
    if (candidate.secondaryPositions?.includes(targetPos) || prof >= 62) {
      return {
        compatible: true,
        tier: 'SECONDARY',
        fitBonus: 8,
        label: `${targetPos} 겸업(숙련 ${prof})`,
      };
    }
    return { compatible: false, tier: 'INCOMPATIBLE', fitBonus: -999, label: '센터라인 불가' };
  }

  // 코너 내야(1B/3B), 2B, 코너 외야(LF/RF): 명시적 보조포지션 또는 숙련도 60+, 또는 같은 수비군 인접 소화 가능 시 허용
  if (candidate.secondaryPositions?.includes(targetPos) || prof >= 60) {
    return {
      compatible: true,
      tier: 'SECONDARY',
      fitBonus: 10,
      label: `${targetPos} 겸업(숙련 ${prof})`,
    };
  }
  const sameGroupCompatible =
    (COACH_OUTFIELD_POSITIONS.has(targetPos) && COACH_OUTFIELD_POSITIONS.has(candidate.position) && prof >= 54) ||
    (COACH_MIDDLE_INFIELD_POSITIONS.has(targetPos) && COACH_MIDDLE_INFIELD_POSITIONS.has(candidate.position) && prof >= 50) ||
    (COACH_CORNER_INFIELD_POSITIONS.has(targetPos) && COACH_CORNER_INFIELD_POSITIONS.has(candidate.position) && prof >= 50);
  if (sameGroupCompatible) {
    return {
      compatible: true,
      tier: 'SECONDARY',
      fitBonus: 4,
      label: `${candidate.position}→${targetPos} 소화(숙련 ${prof})`,
    };
  }

  return { compatible: false, tier: 'INCOMPATIBLE', fitBonus: -999, label: '포지션 불일치' };
}

/**
 * 감독·코치 경기/시리즈 피드백 및 실시간 컨디션 저하 선수 교체 추천 리포트 생성
 * - 1경기 진행, 2연전, 3연전, 무승부 포함 모든 경우의 승/패/무를 정확히 반영 (스윕/위닝/균형/루징/스윕패 오판 방지)
 */
export function generatePostSeriesCoachFeedbackAndReports(
  next: CareerSave,
  playerTeamGames: GameRecord[],
  rainoutCountInSeries: number,
  options?: {
    seriesLength?: number;
    isSeriesComplete?: boolean;
    seriesGamesSoFar?: GameRecord[];
  }
): { feedback: SeriesFeedback; reports: CoachSwapReport[] } {
  ensureFranchiseState(next);
  const myTeam = next.playerTeamId;
  const staff = next.coaches[myTeam] ?? [];
  const manager = staff.find((c) => c.role === '감독');
  const hitCoach = staff.find((c) => c.role === '타격코치');
  const pitchCoach = staff.find((c) => c.role === '투수코치');

  const isSeriesComplete = options?.isSeriesComplete ?? playerTeamGames.length >= 2;
  const evalGames =
    isSeriesComplete && options?.seriesGamesSoFar && options.seriesGamesSoFar.length >= playerTeamGames.length
      ? options.seriesGamesSoFar
      : playerTeamGames;
  const gameCount = Math.max(1, evalGames.length);

  const wins = evalGames.filter((g) => g.winner === myTeam).length;
  const losses = evalGames.filter((g) => g.loser === myTeam).length;
  const draws = evalGames.filter((g) => g.isDraw).length;
  const runsFor = evalGames.reduce(
    (s, g) => s + (g.homeTeam === myTeam ? g.homeRuns : g.awayRuns),
    0
  );
  const runsAgainst = evalGames.reduce(
    (s, g) => s + (g.homeTeam === myTeam ? g.awayRuns : g.homeRuns),
    0
  );

  const styleTag = manager?.tacticalStyle ? `[${manager.tacticalStyle}]` : '';
  const managerPrefix = `${manager?.name ?? '감독'}${styleTag ? ` ${styleTag}` : ''}`;
  const recStr = `${wins}승 ${losses}패${draws > 0 ? ` ${draws}무` : ''}`;

  let summary: string;
  if (isSeriesComplete && gameCount >= 2) {
    const isSweepWin = wins === gameCount && losses === 0 && draws === 0;
    const isSweepLoss = losses === gameCount && wins === 0 && draws === 0;
    if (isSweepWin) {
      summary = `${managerPrefix}: ${gameCount}연전 완벽한 스윕(${recStr})입니다. 선수단 집중력과 경기 운영이 이상적으로 맞아떨어졌습니다.`;
    } else if (isSweepLoss) {
      summary = `${managerPrefix}: ${gameCount}연전 스윕패(${recStr})는 무겁게 받아들여야 합니다. 타순과 불펜 운용을 재정비하겠습니다.`;
    } else if (wins > losses) {
      summary = `${managerPrefix}: 위닝 시리즈(${recStr})를 확보했습니다. 핵심 승부처에서 집중력이 돋보였습니다.`;
    } else if (losses > wins) {
      summary = `${managerPrefix}: 루징 시리즈(${recStr})로 아쉽습니다. 컨디션이 떨어진 자원의 조정이 필요합니다.`;
    } else {
      summary = `${managerPrefix}: ${recStr}로 팽팽한 균형을 맞췄습니다. 다음 시리즈에서 확실한 우세를 노리겠습니다.`;
    }
  } else {
    // 단일 경기 또는 시리즈 진행 중 브리핑 (누적 시리즈 전적 포함)
    const cumGames = options?.seriesGamesSoFar && options.seriesGamesSoFar.length > 0
      ? options.seriesGamesSoFar
      : evalGames;
    const cumWins = cumGames.filter((g) => g.winner === myTeam).length;
    const cumLosses = cumGames.filter((g) => g.loser === myTeam).length;
    const cumDraws = cumGames.filter((g) => g.isDraw).length;
    const cumRec = `${cumWins}승 ${cumLosses}패${cumDraws > 0 ? ` ${cumDraws}무` : ''}`;
    const seriesProgressTag =
      cumGames.length > 1 || (options?.seriesLength ?? 1) > 1
        ? ` (시리즈 ${cumRec})`
        : '';

    if (wins > losses) {
      summary = `${managerPrefix}: 값진 승리를 거두며 좋은 흐름을 이어갔습니다.${seriesProgressTag}`;
    } else if (losses > wins) {
      summary = `${managerPrefix}: 아쉽게 패배했습니다. 다음 경기에서 바로 반격할 수 있도록 재정비하겠습니다.${seriesProgressTag}`;
    } else {
      summary = `${managerPrefix}: 팽팽한 접전 끝에 무승부를 기록했습니다. 다음 경기에서 승부를 가를 집중력이 필요합니다.${seriesProgressTag}`;
    }
  }

  const avgRunsFor = runsFor / gameCount;
  const avgRunsAgainst = runsAgainst / gameCount;
  const gameCountLabel = gameCount === 1 ? '이번 경기' : `${gameCount}경기`;

  const offenseNote =
    avgRunsFor >= 5.3
      ? `${hitCoach?.name ?? '타격코치'}: ${gameCountLabel} ${runsFor}득점으로 타선 응집력이 매우 높았습니다.`
      : avgRunsFor <= 2.7
      ? `${hitCoach?.name ?? '타격코치'}: ${gameCountLabel} ${runsFor}득점 빈타에 그쳤습니다. 폼 저하 주전의 휴식 또는 2군 콜업을 권고합니다.`
      : `${hitCoach?.name ?? '타격코치'}: ${gameCountLabel} ${runsFor}득점으로 무난한 흐름이며 득점권 집중력을 더 끌어올릴 필요가 있습니다.`;

  const pitchingNote =
    avgRunsAgainst <= 3.0
      ? `${pitchCoach?.name ?? '투수코치'}: ${gameCountLabel} ${runsAgainst}실점으로 선발·불펜 밸런스가 탄탄했습니다.`
      : avgRunsAgainst >= 6.0
      ? `${pitchCoach?.name ?? '투수코치'}: ${gameCountLabel} ${runsAgainst}실점으로 마운드 피로도가 누적됐습니다. 필승조 휴식이 시급합니다.`
      : `${pitchCoach?.name ?? '투수코치'}: ${gameCountLabel} ${runsAgainst}실점을 기록했습니다. 투구 수 관리와 불펜 분업을 점검하겠습니다.`;

  const nextSeriesFocus =
    avgRunsAgainst >= 5.3
      ? '불펜 피로 회복 및 2군 컨디션 우수 투수 콜업 검토'
      : avgRunsFor <= 3.0
      ? '상위 타순 재배치 및 폼 양호 벤치 자원 선발 기용'
      : wins > losses
      ? '상승세 유지 · 주전 체력 안배와 연승 흐름 이어가기'
      : '투타 밸런스 점검 및 승부처 집중력 강화';

  const feedback: SeriesFeedback = {
    managerName: manager?.name ?? '구단 감독',
    summary,
    offenseNote,
    pitchingNote,
    nextSeriesFocus,
    rainoutNote:
      rainoutCountInSeries > 0
        ? `이번 시리즈 우천 취소(${rainoutCountInSeries}회)로 투수진 체력이 추가 회복되었으며 잔여 일정으로 재편성되었습니다.`
        : undefined,
  };

  // Detect slumping 1군 starters/pitchers with realistic OVR/stats/role/cooldown guards
  const reports: CoachSwapReport[] = [];
  const tState = next.teams[myTeam];
  const isOn10DayDemotionCooldown = (p: Player): boolean =>
    p.rosterTier === '2군' &&
    typeof p.lastDemotedRound === 'number' &&
    next.gamesPlayed - p.lastDemotedRound < 10;

  const getFirstTeamBatterPerf = (p: Player) => {
    const bs = getPlayerSeasonBatterStats(p);
    if (!bs || (bs.PA ?? 0) < 35) {
      return { hasSample: false, avg: 0, ops: 0, isHotSeason: false, isSlumpingSeason: false, tag: '' };
    }
    const ab = Math.max(1, bs.AB ?? 0);
    const pa = Math.max(1, bs.PA ?? ab);
    const avg = (bs.H ?? 0) / ab;
    const obp = ((bs.H ?? 0) + (bs.BB ?? 0) + (bs.HBP ?? 0)) / pa;
    const slg = (bs.TB ?? 0) / ab;
    const ops = obp + slg;
    return {
      hasSample: true,
      avg,
      ops,
      isHotSeason: ops >= 0.8 || avg >= 0.3,
      isSlumpingSeason: ops < 0.66 && avg < 0.235,
      tag: ` · 1군 타율 ${avg.toFixed(3)} OPS ${ops.toFixed(3)}`,
    };
  };

  const getFirstTeamPitcherPerf = (p: Player) => {
    const ps = getPlayerSeasonPitcherStats(p);
    const outs = ps?.outs ?? 0;
    if (!ps || outs < 30) {
      return { hasSample: false, era: 0, isGoodSeason: false, isStrugglingSeason: false, tag: '' };
    }
    const era = ((ps.ER ?? 0) * 27) / Math.max(1, outs);
    const ipText = `${Math.floor(outs / 3)}.${outs % 3}`;
    return {
      hasSample: true,
      era,
      isGoodSeason: outs >= 45 && era <= 3.6,
      isStrugglingSeason: era >= 5.5,
      tag: ` · 1군 ${ipText}이닝 ERA ${era.toFixed(2)}`,
    };
  };

  const teamPlayers = Object.values(next.players).filter(
    (p) =>
      p.teamId === myTeam &&
      !p.injury &&
      !isInactiveRosterTier(p.rosterTier) &&
      p.rosterTier !== '육성' &&
      p.rosterTier !== '대기' &&
      !isMilitaryServing(p.militaryStatus) &&
      !p.overseasTrainingLocation &&
      !isPlayerOnNationalTeamDuty(p, next.gamesPlayed)
  );

  // 1) 타자 교체 추천: 1군 벤치 휴식 교대 최우선 → 2군 말소·콜업은 실력·성적·쿨다운 엄격 검증
  const slumpingLineup = tState.lineupOrder
    .map((id) => next.players[id])
    .filter((p): p is Player => {
      if (!p || p.role !== '타자' || p.rosterTier !== '1군' || p.injury || isPlayerOnNationalTeamDuty(p, next.gamesPlayed)) {
        return false;
      }
      const perf = getFirstTeamBatterPerf(p);
      // 1군 호성적 중이거나 핵심 주전(OVR 82+)은 단순 폼 -2만으로 교체 추천 금지 (극심 부진/피로 시에만 휴식 검토)
      if (perf.isHotSeason || p.ability >= 82) {
        return p.form <= -3 || p.fatigue >= 82;
      }
      return p.form <= -2 || p.fatigue >= 75;
    })
    .sort((a, b) => a.form - b.form || b.fatigue - a.fatigue || a.ability - b.ability);

  const benchHitterPool = teamPlayers.filter(
    (p) =>
      p.role === '타자' &&
      p.rosterTier === '1군' &&
      !tState.lineupOrder.includes(p.id) &&
      p.ability >= 64 &&
      p.fatigue <= 55 &&
      p.form >= 0
  );

  const callupHitterPool = teamPlayers
    .filter(
      (p) =>
        p.role === '타자' &&
        p.rosterTier === '2군' &&
        !isOn10DayDemotionCooldown(p) &&
        p.ability >= 66 &&
        p.form >= 1 &&
        p.fatigue <= 45
    )
    .map((p) => ({ player: p, eval2g: evaluateFuturesCallupCandidate(p) }));

  const hotFuturesHitters = callupHitterPool
    .filter((e) => e.eval2g.isHot)
    .sort((a, b) => b.eval2g.score - a.eval2g.score);

  const activeFirstCatcherCount = teamPlayers.filter(
    (p) => p.role === '타자' && p.rosterTier === '1군' && p.position === 'C'
  ).length;

  let createdHitterReport = false;
  for (const slump of slumpingLineup) {
    const targetSlotPos = tState.lineupPositions[slump.id] ?? slump.position;
    const slumpPerf = getFirstTeamBatterPerf(slump);
    const slumpEff = slump.ability + slump.form * 2.5 - (slump.fatigue >= 80 ? 4 : 0);

    // 1순위: 1군 벤치와의 선발 휴식 교대 (엔트리 말소 없음, 실력 격차 10 이내)
    const compatibleBench = benchHitterPool
      .map((cand) => ({
        player: cand,
        fit: evaluateBatterPositionFitForCoachRecommendation(cand, targetSlotPos),
        candEff: cand.ability + cand.form * 2.5,
      }))
      .filter(({ player: cand, fit, candEff }) => {
        if (!fit.compatible) return false;
        const formGapOk =
          cand.form - slump.form >= 2 || (slump.fatigue >= 80 && cand.fatigue <= 45 && cand.form >= 0);
        if (!formGapOk) return false;
        if (cand.ability < slump.ability - 10) return false;
        return candEff >= slumpEff - 3;
      })
      .sort((a, b) => b.fit.fitBonus + b.candEff - (a.fit.fitBonus + a.candEff));

    if (compatibleBench[0]) {
      const picked = compatibleBench[0];
      const rec = picked.player;
      reports.push({
        id: `cr-hit-${next.gamesPlayed}-${slump.id}`,
        coachName: hitCoach?.name ?? manager?.name ?? '타격코치',
        coachRole: hitCoach ? '타격코치' : '감독',
        slumpingPlayerId: slump.id,
        slumpingPlayerName: slump.name,
        slumpingForm: slump.form,
        recommendedPlayerId: rec.id,
        recommendedPlayerName: rec.name,
        recommendedForm: rec.form,
        reason: `[선발 휴식 · 1군 벤치 교대] ${slump.name}(${targetSlotPos} · 폼 ${slump.form}, 피로 ${slump.fatigue}%${slumpPerf.tag})에게 휴식을 주고, 1군 벤치 ${rec.name}(${rec.position} · ${picked.fit.label} · OVR ${rec.ability} · 폼 +${rec.form})의 ${targetSlotPos} 선발 기용을 추천합니다.`,
        applied: false,
      });
      createdHitterReport = true;
      break;
    }

    // 2순위: 1군↔2군 엔트리 교체 (외국인/핵심 주전 보호, 1군 성적 부진 또는 극심 슬럼프 + OVR 격차 6 이내)
    const canSuggestDemotion =
      slump.category === '국내' &&
      !slumpPerf.isHotSeason &&
      (slump.ability < 78 || (slump.form <= -3 && slumpPerf.isSlumpingSeason)) &&
      (slump.form <= -3 || (slump.form <= -2 && (!slumpPerf.hasSample || slumpPerf.isSlumpingSeason)));

    if (!canSuggestDemotion) continue;

    const compatibleCallups = callupHitterPool
      .map((entry) => ({
        ...entry,
        fit: evaluateBatterPositionFitForCoachRecommendation(entry.player, targetSlotPos),
        candEff: entry.player.ability + entry.player.form * 2.5 + (entry.eval2g.isHot ? 2 : 0),
      }))
      .filter(({ player: cand, fit, candEff }) => {
        if (!fit.compatible) return false;
        if (slump.position === 'C' && cand.position !== 'C' && activeFirstCatcherCount <= 2) {
          return false;
        }
        if (cand.ability < slump.ability - 6) return false;
        return candEff >= slumpEff + 1;
      })
      .sort((a, b) => b.fit.fitBonus + b.candEff - (a.fit.fitBonus + a.candEff));

    const picked2g = compatibleCallups[0];
    if (!picked2g) continue;
    const rec = picked2g.player;
    reports.push({
      id: `cr-hit-${next.gamesPlayed}-${slump.id}`,
      coachName: hitCoach?.name ?? manager?.name ?? '타격코치',
      coachRole: hitCoach ? '타격코치' : '감독',
      slumpingPlayerId: slump.id,
      slumpingPlayerName: slump.name,
      slumpingForm: slump.form,
      recommendedPlayerId: rec.id,
      recommendedPlayerName: rec.name,
      recommendedForm: rec.form,
      reason: `[1군↔2군 엔트리 교체] ${slump.name}(${targetSlotPos} · OVR ${slump.ability} · 폼 ${slump.form}${slumpPerf.tag})의 부진이 이어져 2군 ${rec.name}(${rec.position} · ${picked2g.fit.label} · OVR ${rec.ability} · ${picked2g.eval2g.statLine})의 콜업을 건의합니다.`,
      applied: false,
    });
    createdHitterReport = true;
    break;
  }

  if (!createdHitterReport && hotFuturesHitters.length > 0) {
    // 1군 부진자가 없을 때 2군 맹타 타자 콜업: 1군 벤치·하위 전력(국내, 폼 <= 0, OVR 역전 금지)과만 교체 추천
    for (const { player: top2gPlayer, eval2g: top2g } of hotFuturesHitters) {
      const swapOutCandidates = teamPlayers
        .filter((p) => {
          if (
            p.role !== '타자' ||
            p.rosterTier !== '1군' ||
            p.category !== '국내' ||
            p.id === top2gPlayer.id
          ) {
            return false;
          }
          if (p.form > 0) return false;
          const pPerf = getFirstTeamBatterPerf(p);
          if (pPerf.isHotSeason) return false;
          const isBench = tState.benchOrder.includes(p.id);
          // 주전 타자(OVR 73+)는 2군 맹타만으로 강등 추천 금지; 벤치 또는 OVR 72 이하 하위 전력만 대상
          if (!isBench && p.ability >= 73) return false;
          // 실력 역전 방지 (추천 2군 선수 OVR이 내보낼 1군 선수보다 4 이상 낮으면 차단)
          if (top2gPlayer.ability < p.ability - 3) return false;
          const outSlotPos = tState.lineupOrder.includes(p.id)
            ? (tState.lineupPositions[p.id] ?? p.position)
            : p.position;
          if (p.position === 'C' && top2gPlayer.position !== 'C' && activeFirstCatcherCount <= 2) {
            return false;
          }
          const fit = evaluateBatterPositionFitForCoachRecommendation(top2gPlayer, outSlotPos);
          return fit.compatible;
        })
        .map((p) => {
          const outSlotPos = tState.lineupOrder.includes(p.id)
            ? (tState.lineupPositions[p.id] ?? p.position)
            : p.position;
          const fit = evaluateBatterPositionFitForCoachRecommendation(top2gPlayer, outSlotPos);
          const benchBonus = tState.benchOrder.includes(p.id) ? -14 : 0;
          const exactMatchBonus = p.position === top2gPlayer.position ? -10 : 0;
          return {
            player: p,
            outSlotPos,
            fit,
            sortKey: p.ability + p.form * 2 + benchBonus + exactMatchBonus,
          };
        })
        .sort((a, b) => a.sortKey - b.sortKey);

      const chosenOut = swapOutCandidates[0];
      if (!chosenOut) continue;
      const swapOutBatter = chosenOut.player;
      reports.push({
        id: `cr-2g-hit-${next.gamesPlayed}-${top2gPlayer.id}`,
        coachName: hitCoach?.name ?? manager?.name ?? '타격코치',
        coachRole: hitCoach ? '타격코치' : '감독',
        slumpingPlayerId: swapOutBatter.id,
        slumpingPlayerName: swapOutBatter.name,
        slumpingForm: swapOutBatter.form,
        recommendedPlayerId: top2gPlayer.id,
        recommendedPlayerName: top2gPlayer.name,
        recommendedForm: top2gPlayer.form,
        reason: `[2군 맹타 콜업 추천] ${top2gPlayer.name}(${top2gPlayer.position} · ${top2g.statLine} · OVR ${top2gPlayer.ability})의 타격감이 절정입니다. 1군 ${tState.benchOrder.includes(swapOutBatter.id) ? '벤치 ' : ''}${swapOutBatter.name}(${chosenOut.outSlotPos} · OVR ${swapOutBatter.ability} · 폼 ${swapOutBatter.form})과 엔트리 교체를 추천합니다.`,
        applied: false,
      });
      break;
    }
  }

  // 2) 투수 교체 추천: 선발/불펜 보직 일치 + 선발 정상 등판 피로 오판 제거 + 외국인/에이스 보호 + OVR 격차 제한
  const isStarterRolePitcher = (p: Player): boolean =>
    p.pitchRole === '선발' || p.position === 'SP';

  const slumpingPitchers = [...tState.rotationOrder, ...tState.bullpenOrder]
    .map((id) => ({
      player: next.players[id],
      isRotation: tState.rotationOrder.includes(id),
    }))
    .filter((entry): entry is { player: Player; isRotation: boolean } => {
      const p = entry.player;
      if (
        !p ||
        p.injury ||
        p.category !== '국내' ||
        isPlayerOnNationalTeamDuty(p, next.gamesPlayed)
      ) {
        return false;
      }
      const perf = getFirstTeamPitcherPerf(p);
      // 1군 호투 중인 투수나 핵심 에이스(OVR 80+, 성적 정상)는 2군 강등 추천 금지
      if (perf.isGoodSeason) return false;
      if (p.ability >= 80 && !perf.isStrugglingSeason) return false;

      if (entry.isRotation) {
        // 선발은 등판 직후 피로(70~85%)가 정상이므로 단순 피로만으로 2군 말소 추천 금지!
        return p.form <= -3 || (p.form <= -2 && perf.isStrugglingSeason);
      }
      // 불펜: 극심한 폼 저하, 성적 동반 부진, 또는 연투 과부하(OVR 80 미만) 시 교체 검토
      return (
        p.form <= -3 ||
        (p.form <= -2 && (!perf.hasSample || perf.isStrugglingSeason)) ||
        (p.fatigue >= 82 && (p.consecutiveAppearances ?? 0) >= 2 && p.ability < 80)
      );
    })
    .sort((a, b) => a.player.form - b.player.form || a.player.ability - b.player.ability);

  const callupPitchers2g = teamPlayers
    .filter(
      (p) =>
        p.role === '투수' &&
        p.rosterTier === '2군' &&
        !isOn10DayDemotionCooldown(p) &&
        p.ability >= 65 &&
        p.fatigue <= 25 &&
        p.form >= 0
    )
    .map((p) => evaluateFuturesCallupCandidate(p))
    .sort((a, b) => b.score - a.score);

  let createdPitcherReport = false;
  for (const { player: slumpPit, isRotation } of slumpingPitchers) {
    const slumpPerf = getFirstTeamPitcherPerf(slumpPit);
    const slumpEff =
      slumpPit.ability +
      slumpPit.form * 2.5 -
      (!isRotation && slumpPit.fatigue >= 82 ? 3 : 0);

    const compatible2gPitchers = callupPitchers2g
      .filter((ev) => {
        const cand = ev.player;
        // 보직 일치: 선발 자리엔 2군 선발, 불펜 자리엔 2군 불펜만 추천
        const candIsStarter = isStarterRolePitcher(cand);
        if (isRotation ? !candIsStarter : candIsStarter) return false;
        if (cand.ability < slumpPit.ability - 6) return false;
        const candEff = cand.ability + cand.form * 2.5 + (ev.isHot ? 2 : 0);
        return candEff >= slumpEff;
      })
      .sort((a, b) => b.player.ability + b.player.form * 2.5 - (a.player.ability + a.player.form * 2.5));

    const picked = compatible2gPitchers[0];
    if (!picked) continue;
    const hotPitcher = picked.player;
    const roleTag = isRotation ? '선발 로테이션 교체' : '불펜 엔트리 교체';
    reports.push({
      id: `cr-pit-${next.gamesPlayed}-${slumpPit.id}`,
      coachName: pitchCoach?.name ?? manager?.name ?? '투수코치',
      coachRole: pitchCoach ? '투수코치' : '감독',
      slumpingPlayerId: slumpPit.id,
      slumpingPlayerName: slumpPit.name,
      slumpingForm: slumpPit.form,
      recommendedPlayerId: hotPitcher.id,
      recommendedPlayerName: hotPitcher.name,
      recommendedForm: hotPitcher.form,
      reason: `[${roleTag}] ${slumpPit.name}(${isRotation ? '선발' : '불펜'} · OVR ${slumpPit.ability} · 폼 ${slumpPit.form}, 피로 ${slumpPit.fatigue}%${slumpPerf.tag})의 컨디션 난조로 2군 ${hotPitcher.name}(${isRotation ? '선발' : '불펜'} · ${picked.statLine} · OVR ${hotPitcher.ability})와 엔트리 교체를 건의합니다.`,
      applied: false,
    });
    createdPitcherReport = true;
    break;
  }

  if (!createdPitcherReport) {
    const hot2gPitchers = callupPitchers2g.filter((ev) => ev.isHot && ev.player.ability >= 66 && ev.player.form >= 1);
    for (const top2gPit of hot2gPitchers) {
      const candIsStarter = isStarterRolePitcher(top2gPit.player);
      const swapOutPool = (candIsStarter ? tState.rotationOrder.slice(3) : tState.bullpenOrder)
        .map((id) => next.players[id])
        .filter((p): p is Player => {
          if (
            !p ||
            p.rosterTier !== '1군' ||
            p.category !== '국내' ||
            p.injury ||
            isPlayerOnNationalTeamDuty(p, next.gamesPlayed)
          ) {
            return false;
          }
          if (p.form > 0) return false;
          if (p.ability > (candIsStarter ? 73 : 72)) return false;
          if (top2gPit.player.ability < p.ability - 3) return false;
          const perf = getFirstTeamPitcherPerf(p);
          if (perf.isGoodSeason) return false;
          return true;
        })
        .sort((a, b) => a.ability + a.form * 2 - (b.ability + b.form * 2));

      const swapOutPitcher = swapOutPool[0];
      if (!swapOutPitcher) continue;
      reports.push({
        id: `cr-2g-pit-${next.gamesPlayed}-${top2gPit.player.id}`,
        coachName: pitchCoach?.name ?? manager?.name ?? '투수코치',
        coachRole: pitchCoach ? '투수코치' : '감독',
        slumpingPlayerId: swapOutPitcher.id,
        slumpingPlayerName: swapOutPitcher.name,
        slumpingForm: swapOutPitcher.form,
        recommendedPlayerId: top2gPit.player.id,
        recommendedPlayerName: top2gPit.player.name,
        recommendedForm: top2gPit.player.form,
        reason: `[2군 호투 콜업 추천] ${top2gPit.player.name}(${candIsStarter ? '선발' : '불펜'} · ${top2gPit.statLine} · OVR ${top2gPit.player.ability})이 퓨처스리그에서 압도적 투구를 보이고 있습니다. 1군 ${swapOutPitcher.name}(${candIsStarter ? '하위 선발' : '불펜'} · OVR ${swapOutPitcher.ability} · 폼 ${swapOutPitcher.form})과 엔트리 교체를 추천합니다.`,
        applied: false,
      });
      break;
    }
  }

  next.coachSwapReports = reports;
  return { feedback, reports };
}

/**
 * 감독·코치 교체 추천을 1클릭으로 실제 로스터/라인업에 반영
 */
/**
 * 1군 경기 엔트리(gameDayActive !== false) 상한(평시 28명 / 9월 확대 32명 / 포스트시즌 30명) 초과분을
 * 당일 등판하지 않는 휴식 선발 → 라인업·로테이션·보호 대상이 아닌 능력치/컨디션 하위순으로 비활성(gameDayActive=false) 처리합니다.
 */
function enforceTeamGameDayActiveCapInPlace(
  career: CareerSave,
  teamId: TeamId,
  protectedIds?: Iterable<string>
): void {
  const maxActive = getKboFirstTeamLimits(career).maxGameDayActive;
  const t = career.teams[teamId];
  const protectedSet = new Set<string>([
    ...(protectedIds ?? []),
    ...(t?.lineupOrder ?? []),
    ...(t?.rotationOrder ?? []),
  ]);
  const activeFirst = Object.values(career.players).filter(
    (p) => p.teamId === teamId && p.rosterTier === '1군' && p.gameDayActive !== false
  );
  if (activeFirst.length <= maxActive) return;
  const overflow = activeFirst.length - maxActive;
  const explicitIds = new Set<string>(protectedIds ?? []);
  const restingStarters =
    career.phase === 'POSTSEASON'
      ? []
      : getScheduledAndRestingRotationStarters(career, teamId).restingStarters.filter(
          (p) => p.gameDayActive !== false && !explicitIds.has(p.id)
        );
  const demoteCands = [
    ...restingStarters,
    ...activeFirst
      .filter((p) => !protectedSet.has(p.id))
      .sort((a, b) => a.ability - b.ability || a.form - b.form),
  ];
  for (const dp of demoteCands.slice(0, overflow)) {
    dp.gameDayActive = false;
  }
}

export function applyCoachSwapRecommendation(
  career: CareerSave,
  reportId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const report =
    next.coachSwapReports?.find((r) => r.id === reportId) ??
    next.lastSeriesReport?.coachReports?.find((r) => r.id === reportId);
  if (!report || report.applied) {
    throw new Error('이미 적용되었거나 유효하지 않은 코치 교체 리포트입니다.');
  }

  const slump = next.players[report.slumpingPlayerId];
  const rec = next.players[report.recommendedPlayerId];
  if (!slump || !rec || slump.teamId !== next.playerTeamId || rec.teamId !== next.playerTeamId) {
    throw new Error('교체 대상 선수가 현재 구단 로스터에 존재하지 않습니다.');
  }
  if (rec.overseasTrainingLocation) {
    throw new Error(`${rec.name} 선수는 현재 ${rec.overseasTrainingLocation} 해외연수 중이므로 콜업할 수 없습니다.`);
  }
  if (
    isInactiveRosterTier(rec.rosterTier) ||
    rec.rosterTier === '육성' ||
    rec.rosterTier === '대기' ||
    Boolean(rec.injury) ||
    isMilitaryServing(rec.militaryStatus)
  ) {
    throw new Error(
      `${rec.name} 선수는 현재 1군 출전이 불가능한 상태(${rec.injury ? '부상' : rec.rosterTier})이므로 교체할 수 없습니다.`
    );
  }

  if (slump.rosterTier !== '1군') {
    throw new Error(`${slump.name} 선수는 이미 1군 엔트리에서 제외된 상태입니다.`);
  }
  if (
    isPlayerOnNationalTeamDuty(slump, next.gamesPlayed) ||
    isPlayerOnNationalTeamDuty(rec, next.gamesPlayed)
  ) {
    throw new Error('국가대표 소집 중인 선수는 코치 교체 추천을 적용할 수 없습니다.');
  }
  if (
    rec.rosterTier === '2군' &&
    typeof rec.lastDemotedRound === 'number' &&
    next.gamesPlayed - rec.lastDemotedRound < 10
  ) {
    const remainDays = 10 - (next.gamesPlayed - rec.lastDemotedRound);
    throw new Error(
      `${rec.name} 선수는 2군 말소 후 10일 재등록 제한 기간 중입니다 (잔여 ${remainDays}경기).`
    );
  }
  if (slump.role !== rec.role) {
    throw new Error('타자와 투수 간 교차 역할 교체는 적용할 수 없습니다.');
  }

  const t = next.teams[next.playerTeamId];

  if (slump.role === '타자' && rec.role === '타자') {
    if (t.lineupOrder.includes(rec.id)) {
      throw new Error(`${rec.name} 선수는 이미 선발 라인업에 포함되어 있습니다.`);
    }
    const idx = t.lineupOrder.indexOf(slump.id);
    const vacatedSlotPos = t.lineupPositions[slump.id] ?? slump.position;
    if (rec.rosterTier === '2군') {
      slump.rosterTier = '2군';
      slump.gameDayActive = false;
      slump.lastDemotedRound = next.gamesPlayed;
      // 투타겸업 타자 강등 시 선발/불펜 오더에서도 정리
      t.rotationOrder = t.rotationOrder.filter((id) => id !== slump.id);
      t.bullpenOrder = t.bullpenOrder.filter((id) => id !== slump.id);
      rec.rosterTier = '1군';
      rec.gameDayActive = true;
      t.benchOrder = t.benchOrder.filter((id) => id !== slump.id && id !== rec.id);
      if (idx >= 0) {
        t.lineupOrder[idx] = rec.id;
        t.lineupPositions[rec.id] = vacatedSlotPos;
        delete t.lineupPositions[slump.id];
      } else {
        t.benchOrder.push(rec.id);
      }
      syncActingCaptainInPlace(next, next.playerTeamId, true);
    } else {
      if (idx < 0) {
        throw new Error(`${slump.name} 선수가 이미 선발 라인업에서 제외되어 교체 추천을 적용할 수 없습니다.`);
      }
      t.lineupOrder[idx] = rec.id;
      t.lineupPositions[rec.id] = vacatedSlotPos;
      delete t.lineupPositions[slump.id];
      t.benchOrder = t.benchOrder.filter((id) => id !== rec.id);
      t.benchOrder.push(slump.id);
      if (rec.gameDayActive === false) {
        if (slump.gameDayActive !== false) {
          slump.gameDayActive = false;
        }
        rec.gameDayActive = true;
      }
    }
    enforceTeamGameDayActiveCapInPlace(next, next.playerTeamId, [rec.id]);
    reconcileTeamLineupPositionsInPlace(next, next.playerTeamId);
  } else if (slump.role === '투수' && rec.role === '투수') {
    const rotIdx = t.rotationOrder.indexOf(slump.id);
    const bpIdx = t.bullpenOrder.indexOf(slump.id);
    const recRotIdx = t.rotationOrder.indexOf(rec.id);
    const recBpIdx = t.bullpenOrder.indexOf(rec.id);
    if (rec.rosterTier === '2군') {
      // rec.id가 이미 로테이션/불펜에 존재할 경우 중복 편성 방지
      t.rotationOrder = t.rotationOrder.filter((id) => id !== rec.id);
      t.bullpenOrder = t.bullpenOrder.filter((id) => id !== rec.id);
      const wasInLineup = t.lineupOrder.includes(slump.id);
      slump.rosterTier = '2군';
      slump.gameDayActive = false;
      slump.lastDemotedRound = next.gamesPlayed;
      rec.rosterTier = '1군';
      rec.gameDayActive = true;
      // 투타겸업 투수 강등 시 타순·벤치에서도 정리
      if (wasInLineup) {
        t.lineupOrder = t.lineupOrder.filter((id) => id !== slump.id);
        delete t.lineupPositions[slump.id];
      }
      t.benchOrder = t.benchOrder.filter((id) => id !== slump.id);
      const curRotIdx = t.rotationOrder.indexOf(slump.id);
      const curBpIdx = t.bullpenOrder.indexOf(slump.id);
      if (curRotIdx >= 0) {
        t.rotationOrder[curRotIdx] = rec.id;
        rec.pitchRole = '선발';
      } else if (curBpIdx >= 0) {
        t.bullpenOrder[curBpIdx] = rec.id;
      } else {
        t.bullpenOrder.push(rec.id);
      }
      if (wasInLineup) {
        reconcileTeamLineupPositionsInPlace(next, next.playerTeamId);
      }
      syncActingCaptainInPlace(next, next.playerTeamId, true);
    } else {
      // 1군 내부 투수 보직 맞교체 (2군 강등 없이 선발/불펜 역할 교환)
      if (rotIdx >= 0 && recRotIdx >= 0) {
        t.rotationOrder[rotIdx] = rec.id;
        t.rotationOrder[recRotIdx] = slump.id;
      } else if (rotIdx >= 0) {
        t.rotationOrder[rotIdx] = rec.id;
        t.bullpenOrder = t.bullpenOrder.filter((id) => id !== rec.id);
        if (!t.bullpenOrder.includes(slump.id)) t.bullpenOrder.push(slump.id);
        rec.pitchRole = '선발';
        slump.pitchRole = '중간';
      } else if (bpIdx >= 0 && recBpIdx >= 0) {
        t.bullpenOrder[bpIdx] = rec.id;
        t.bullpenOrder[recBpIdx] = slump.id;
      } else if (bpIdx >= 0) {
        t.bullpenOrder[bpIdx] = rec.id;
        if (recRotIdx >= 0) {
          t.rotationOrder[recRotIdx] = slump.id;
          slump.pitchRole = '선발';
          rec.pitchRole = '중간';
        }
      }
      if (rec.gameDayActive === false) {
        if (slump.gameDayActive !== false) {
          slump.gameDayActive = false;
        }
        rec.gameDayActive = true;
      }
    }
    enforceTeamGameDayActiveCapInPlace(next, next.playerTeamId, [rec.id]);
  }

  // Mark applied in both places
  for (const r of next.coachSwapReports ?? []) {
    if (r.id === reportId) r.applied = true;
  }
  for (const r of next.lastSeriesReport?.coachReports ?? []) {
    if (r.id === reportId) r.applied = true;
  }

  next.transactionLogs.unshift({
    id: `tx-coach-swap-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: `코칭스태프 건의 수용: ${slump.name} ↔ ${rec.name} 교체`,
    detail: `${report.coachRole} ${report.coachName}의 실시간 컨디션 리포트 반영 완료`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 3연전 종료 후: 팬 여론, 이달의 선수, 구단 사건, 선수 불만/이적요청, 외국인 적응도,
 * 해외 스카우트 완료, AI 웨이버 공시, 트로피 해금, 뉴스 생성
 */
export function processSeriesEventsAndComplaints(
  next: CareerSave,
  rng: SeededRng,
  dateStr: string,
  playerTeamGames: GameRecord[]
): void {
  ensureFranchiseState(next);
  const myTeam = next.playerTeamId;
  const tState = next.teams[myTeam];
  const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  const myRow = standings.find((r) => r.teamId === myTeam);
  const wins = playerTeamGames.filter((g) => g.winner === myTeam).length;
  const losses = playerTeamGames.filter((g) => g.loser === myTeam).length;

  // 1. Fan Sentiment update
  const policy = next.finances.ticketPricePolicy ?? '표준';
  const policyDelta = TICKET_PRICE_CONFIG[policy].sentimentDelta;
  const opp =
    playerTeamGames[0]?.awayTeam === myTeam
      ? playerTeamGames[0]?.homeTeam
      : playerTeamGames[0]?.awayTeam;
  const rivalryProfile = opp ? getRivalryEffectProfile(next, myTeam, opp) : null;
  const rivalryName = rivalryProfile?.rivalry.name ?? null;
  const totalSeriesGames = playerTeamGames.length;
  const draws = playerTeamGames.filter((g) => g.isDraw).length;
  const isSweepWin = totalSeriesGames >= 2 && wins === totalSeriesGames && losses === 0 && draws === 0;
  const isSweepLoss = totalSeriesGames >= 2 && losses === totalSeriesGames && wins === 0 && draws === 0;
  const isWinningSeries = totalSeriesGames >= 2 && wins > losses;
  const isLosingSeries = totalSeriesGames >= 2 && losses > wins;
  const seriesTypeLabel = `${Math.max(2, totalSeriesGames)}연전`;

  let sentimentDelta = (wins - losses) * 2 + (policyDelta > 0 ? 1 : policyDelta < 0 ? -1 : 0);
  if (rivalryProfile) {
    if (isWinningSeries || (totalSeriesGames === 1 && wins > losses)) {
      sentimentDelta += Math.round(3 * rivalryProfile.sentimentMult);
      tState.popularity = Math.min(100, (tState.popularity ?? 70) + (rivalryProfile.tier === '숙적' ? 3 : 2));
    } else if (isLosingSeries || (totalSeriesGames === 1 && losses > wins)) {
      sentimentDelta -= Math.round(2.5 * rivalryProfile.sentimentMult);
      tState.popularity = Math.max(30, (tState.popularity ?? 70) - (rivalryProfile.tier === '숙적' ? 2 : 1));
    }
  }
  if (isSweepWin) sentimentDelta += 2;

  tState.fanSentiment = Math.max(15, Math.min(100, (tState.fanSentiment ?? 65) + sentimentDelta));
  tState.fanSentimentReason =
    rivalryName && isSweepWin
      ? `[${rivalryName}] ${seriesTypeLabel} 스윕으로 팬 열기·인기도 폭발`
      : rivalryName && isWinningSeries
      ? `[${rivalryName}] 위닝시리즈로 팬 열기·인기도 급상승`
      : rivalryName && isLosingSeries
      ? `[${rivalryName}] 루징시리즈로 라이벌전 자존심 타격`
      : isSweepWin
      ? `${opp} ${seriesTypeLabel} 스윕 달성에 팬덤 환호`
      : isSweepLoss
      ? `${opp} ${seriesTypeLabel} 스윕패로 팬 여론 악화`
      : `최근 시리즈 ${wins}승 ${losses}패${draws > 0 ? ` ${draws}무` : ''} (${policy} 티켓 정책)`;

  // Owner trust live update (rivalry wins/losses carry extra weight with ownership)
  if (next.ownerEval && myRow) {
    const rankGap = next.ownerEval.targetRank - myRow.rank;
    let trustDelta = rankGap >= 0 ? (wins > losses ? 2 : 0) : isSweepLoss ? -3 : losses > wins ? -1 : 0;
    if (rivalryProfile && wins > losses) trustDelta += 2;
    if (rivalryProfile && isSweepLoss) trustDelta -= 2;
    next.ownerEval.ownerTrust = Math.max(10, Math.min(100, next.ownerEval.ownerTrust + trustDelta));
  }

  // Headline news for sweep or rivalry clash
  if (isSweepWin && opp) {
    pushNews(next, {
      date: dateStr,
      category: '경기·시리즈',
      headline: rivalryName
        ? `[${rivalryName} 스윕] ${KBO_TEAMS[myTeam].shortName}, 숙적 ${KBO_TEAMS[opp].shortName} ${seriesTypeLabel} 완파`
        : `[스윕] ${KBO_TEAMS[myTeam].shortName}, ${KBO_TEAMS[opp].shortName} ${seriesTypeLabel} 싹쓸이… 리그 ${myRow?.rank ?? '-'}위 질주`,
      body: `${KBO_TEAMS[myTeam].name}이(가) ${rivalryName ? `[${rivalryName}] ` : ''}${opp}와의 ${seriesTypeLabel}을 모두 쓸어 담으며 팬덤 열기와 구단 인기도를 크게 끌어올렸습니다.`,
      teamId: myTeam,
      isHighlight: true,
    });
    unlockTrophy(next, {
      title: rivalryName ? `${rivalryName} 스윕` : `${seriesTypeLabel} 스윕 달성`,
      category: '시즌기록',
      description: `${KBO_TEAMS[opp].shortName} 상대 ${seriesTypeLabel} 전승 스윕`,
      earnedDate: dateStr,
    });
  } else if (rivalryProfile && isWinningSeries && opp) {
    pushNews(next, {
      date: dateStr,
      category: '경기·시리즈',
      headline: `[${rivalryProfile.rivalry.name}] ${KBO_TEAMS[myTeam].shortName}, ${KBO_TEAMS[opp].shortName}전 위닝시리즈 확보 (열기 ${rivalryProfile.rivalry.intensity})`,
      body: `관중 열기와 선수단 투지가 폭발한 라이벌 시리즈에서 ${KBO_TEAMS[myTeam].shortName}이(가) ${wins}승 ${losses}패${draws > 0 ? ` ${draws}무` : ''}로 우세를 점하며 팬 여론이 크게 상승했습니다.`,
      teamId: myTeam,
      isHighlight: true,
    });
  } else if (isSweepLoss && opp) {
    pushNews(next, {
      date: dateStr,
      category: '경기·시리즈',
      headline: rivalryName
        ? `[${rivalryName} 충격패] ${KBO_TEAMS[myTeam].shortName}, ${KBO_TEAMS[opp].shortName}전 ${totalSeriesGames}연패`
        : `[위기] ${KBO_TEAMS[myTeam].shortName}, ${KBO_TEAMS[opp].shortName}전 ${totalSeriesGames}연패… 팬 여론 냉각`,
      body: `타선 침묵과 마운드 난조 속에 스윕패를 당하며 단장실의 결단이 요구되고 있습니다.`,
      teamId: myTeam,
    });
  }

  // Check winning streak & cash milestones for Trophies
  if (myRow && myRow.streak.endsWith('연승')) {
    const stNum = Number.parseInt(myRow.streak, 10);
    if (stNum >= 7) {
      unlockTrophy(next, {
        title: `${stNum}연승 파죽지세`,
        category: '시즌기록',
        description: `정규시즌 파죽의 ${stNum}연승 행진 달성`,
        earnedDate: dateStr,
      });
    }
  }
  if (
    next.finances.cashBalanceBillion !== null &&
    next.finances.seasonRevenueBillion - next.finances.seasonExpenseBillion >= 80
  ) {
    unlockTrophy(next, {
      title: '흑자 경영 명문 구단',
      category: '경영',
      description: '단일 시즌 순수익 +80억 원 이상 달성',
      earnedDate: dateStr,
    });
  }

  // 2. Foreign & Asia-quota KBO adaptation evolution across ALL 10 clubs (성공/부진/적응난항 분기 + 교체 검토 경고)
  for (const p of Object.values(next.players)) {
    if ((p.category === '외국인' || p.category === '아시아쿼터') && p.rosterTier === '1군') {
      const cur = p.kboAdaptation ?? (p.category === '아시아쿼터' ? 76 : 68);
      const profile = p.foreignAdaptationProfile ?? '표준';
      let delta = rng.int(1, 4);
      if (profile === '빠른적응') delta += 2;
      else if (profile === '기복') delta = rng.int(-3, 5);
      else if (profile === '적응난항') delta = rng.int(-4, 2);

      // 실제 성적 부진 시 KBO 적응도 하락 및 교체 검토 플래그 설정
      let isSlumping = false;
      if (p.role === '투수') {
        const ps = p.stats as PitcherStats;
        const era = calcERA(ps.ER, ps.outs);
        if ((ps.outs ?? 0) >= 60 && era !== null && era >= 5.1) isSlumping = true;
      } else {
        const bs = p.stats as BatterStats;
        const ops = calcOPS(bs);
        if ((bs.PA ?? 0) >= 75 && ops !== null && ops <= 0.67) isSlumping = true;
      }
      if (isSlumping) delta -= 3;

      p.kboAdaptation = Math.max(30, Math.min(100, cur + delta));
      const longInjury = Boolean(p.injury && p.injury.daysRemaining >= 42);
      if (p.teamId === myTeam && (isSlumping || longInjury || p.kboAdaptation <= 48) && !p.foreignReplacementReviewFlagged) {
        p.foreignReplacementReviewFlagged = true;
        pushNews(next, {
          date: dateStr,
          category: '구단사건',
          headline: `[외국인 교체 검토] ${p.name}(${p.category}) ${longInjury ? '장기 부상(6주+)' : 'KBO 적응 난항·성적 부진'}`,
          body: `${p.name} 선수의 KBO 적응도(${p.kboAdaptation}) 및 경기력이 기준치를 밑돌고 있습니다. 스카우트팀은 ${longInjury ? '6주 부상 대체 외국인 규정' : '시즌 교체 쿼터(최대 2회)'} 활용을 검토할 것을 권고합니다.`,
          teamId: myTeam,
          isHighlight: true,
        });
      }
    }
  }

  // 3. Complete overseas scout dispatch missions
  for (const m of next.scoutMissions ?? []) {
    if (m.status === '진행중' && next.gamesPlayed >= m.completedRound) {
      m.status = '완료';
      if (m.discoveredCandidate) {
        if (!next.virtualForeignMarket) next.virtualForeignMarket = [];
        next.virtualForeignMarket.unshift(m.discoveredCandidate);
        pushNews(next, {
          date: dateStr,
          category: '이적·계약',
          headline: `[해외 스카우트 보고] ${m.region} 파견단, ${m.discoveredCandidate.name}(${m.discoveredCandidate.position}) 발굴`,
          body: `스카우트 파견 결과 능력치 ${m.discoveredCandidate.ability}/잠재 ${m.discoveredCandidate.potential} (${m.discoveredCandidate.scoutConfidence ?? '정밀'}) 평가 선수가 외국인 영입 시장에 등록되었습니다.`,
          teamId: myTeam,
          isHighlight: true,
        });
      }
    }
  }

  // 4. Monthly MVP Award (시즌당 6회: 10구단 24경기 간격 / 11구단 23경기 간격 · 2연전 개막 및 휴식 시리즈에서도 누락/중복 없이 정확 실행)
  const totalRegGames = Math.max(120, next.totalRegularGames || 144);
  const monthStep = Math.max(20, Math.round(totalRegGames / 6));
  const curMvpBucket = Math.min(6, Math.floor(next.gamesPlayed / monthStep));
  const prevMvpBucket =
    next.lastPeriodicTickBuckets?.season === next.season
      ? (next.lastPeriodicTickBuckets.monthlyMvp ?? 0)
      : 0;
  if (next.gamesPlayed > 0 && curMvpBucket > prevMvpBucket && curMvpBucket >= 1) {
    next.lastPeriodicTickBuckets = {
      ...(next.lastPeriodicTickBuckets?.season === next.season ? next.lastPeriodicTickBuckets : { season: next.season }),
      season: next.season,
      monthlyMvp: curMvpBucket,
    };
    const monthNum = Math.min(9, 3 + curMvpBucket);
    const minBatPa = Math.max(20, Math.round(next.gamesPlayed * 1.4));
    const minPitOuts = Math.max(15, Math.round(next.gamesPlayed * 0.45));

    const allFirstTeamBatters = Object.values(next.players)
      .filter((p) => p.rosterTier === '1군' && (p.role === '타자' || isTwoWayAutoDual(p)))
      .map((p) => ({ p, s: getPlayerSeasonBatterStats(p) }))
      .filter((x): x is { p: Player; s: BatterStats } => Boolean(x.s && (x.s.PA ?? 0) > 0));
    const qualBatters = allFirstTeamBatters.filter((x) => (x.s.PA ?? 0) >= minBatPa);
    const batPool = qualBatters.length > 0 ? qualBatters : allFirstTeamBatters;

    const allFirstTeamPitchers = Object.values(next.players)
      .filter((p) => p.rosterTier === '1군' && (p.role === '투수' || isTwoWayAutoDual(p)))
      .map((p) => ({ p, s: getPlayerSeasonPitcherStats(p) }))
      .filter((x): x is { p: Player; s: PitcherStats } => Boolean(x.s && (x.s.outs ?? 0) > 0));
    const qualPitchers = allFirstTeamPitchers.filter((x) => (x.s.outs ?? 0) >= minPitOuts);
    const pitPool =
      qualPitchers.length > 0
        ? qualPitchers
        : allFirstTeamPitchers.filter((x) => (x.s.outs ?? 0) >= 9);

    const topBat = [...batPool].sort(
      (a, b) =>
        ((b.s.HR ?? 0) * 3 + (b.s.RBI ?? 0) + (calcOPS(b.s) ?? 0.6) * 25) -
        ((a.s.HR ?? 0) * 3 + (a.s.RBI ?? 0) + (calcOPS(a.s) ?? 0.6) * 25)
    )[0]?.p;
    const topPit = [...pitPool].sort((a, b) => {
      const eraB = calcERA(b.s.ER, b.s.outs) ?? 5;
      const eraA = calcERA(a.s.ER, a.s.outs) ?? 5;
      return (
        ((b.s.W ?? 0) * 6 + (b.s.SV ?? 0) * 2.5 + (b.s.SO ?? 0) * 0.25 + Math.max(0, 5 - eraB) * 6) -
        ((a.s.W ?? 0) * 6 + (a.s.SV ?? 0) * 2.5 + (a.s.SO ?? 0) * 0.25 + Math.max(0, 5 - eraA) * 6)
      );
    })[0]?.p;

    if (topBat && topPit) {
      const topBatTeamLabel = KBO_TEAMS[topBat.teamId]?.shortName ?? topBat.teamId;
      const topPitTeamLabel = KBO_TEAMS[topPit.teamId]?.shortName ?? topPit.teamId;
      const isMyAward = topBat.teamId === myTeam || topPit.teamId === myTeam;
      topBat.morale = '만족';
      topBat.form = Math.max(topBat.form, Math.min(4, topBat.form + 1));
      topPit.morale = '만족';
      topPit.form = Math.max(topPit.form, Math.min(4, topPit.form + 1));
      pushNews(next, {
        date: dateStr,
        category: '수상·이달의선수',
        headline: `[${monthNum}월 MVP] 타자 ${topBat.name}(${topBatTeamLabel}) · 투수 ${topPit.name}(${topPitTeamLabel}) 선정`,
        body: `KBO ${monthNum}월 월간 MVP에 ${topBatTeamLabel} ${topBat.name}과 ${topPitTeamLabel} ${topPit.name}이 나란히 이름을 올렸습니다.`,
        teamId: isMyAward ? myTeam : topBat.teamId,
        isHighlight: isMyAward,
      });
      if (isMyAward) {
        next.clubEvents!.unshift({
          id: `ev-potm-${next.gamesPlayed}`,
          date: dateStr,
          type: '이달의선수',
          title: `${monthNum}월 KBO 이달의 선수 배출!`,
          description: `우리 구단 소속 ${topBat.teamId === myTeam ? topBat.name : topPit.name} 선수가 월간 MVP에 선정되며 팬 여론(+5)과 선수단 사기가 크게 올랐습니다.`,
          resolved: true,
          resolutionSummary: '팬 여론 +5 · 구단 인기도 +3 · 수상 선수 컨디션 +2',
        });
        tState.fanSentiment = Math.min(100, (tState.fanSentiment ?? 65) + 5);
        tState.popularity = Math.min(100, tState.popularity + 3);
      }
    }
  }

  // 5. Random Interactive Club Event (시리즈·1경기 진행 간 빈도 통일 + 깜짝성장/구단주투자 시즌 상한·쿨타임 적용)
  const MAX_SEASON_BREAKOUT_EVENTS = 2;
  const MAX_SEASON_OWNER_INVEST_EVENTS = 1;
  const BREAKOUT_COOLDOWN_GAMES = 36;
  const RANDOM_EVENT_MIN_GAP_GAMES = 6;

  const seasonPrefix = `${next.season}-`;
  const seasonClubEvents = (next.clubEvents ?? []).filter((e) => e.date?.startsWith(seasonPrefix));
  const extractEventRound = (id: string): number => {
    const m = id.match(/^ev-(?:breakout|slump|conflict|owner-invest)-(?:\d{4}-)?(\d+)/);
    return m ? Number(m[1]) : -1;
  };
  const seasonRandomRounds = seasonClubEvents
    .filter((e) => e.type === '깜짝성장' || e.type === '선수부진' || e.type === '코치갈등' || e.type === '구단주투자')
    .map((e) => extractEventRound(e.id))
    .filter((r) => Number.isFinite(r) && r >= 0);
  const lastRandomRound = seasonRandomRounds.length > 0 ? Math.max(...seasonRandomRounds) : -999;

  const seasonBreakoutEvents = seasonClubEvents.filter((e) => e.type === '깜짝성장');
  const lastBreakoutRound = seasonBreakoutEvents
    .map((e) => extractEventRound(e.id))
    .filter((r) => Number.isFinite(r) && r >= 0)
    .reduce((mx, r) => Math.max(mx, r), -999);
  const breakoutPlayerIdsThisSeason = new Set(
    seasonBreakoutEvents.map((e) => e.targetPlayerId).filter((id): id is string => Boolean(id))
  );
  const seasonOwnerInvestCount = seasonClubEvents.filter((e) => e.type === '구단주투자').length;

  const unresolvedEvents = (next.clubEvents ?? []).filter((e) => !e.resolved);
  const gamesScale = Math.min(1, Math.max(1, playerTeamGames.length) / 3);
  const randomEventProb = 0.22 * gamesScale;
  if (
    unresolvedEvents.length < 2 &&
    next.gamesPlayed - lastRandomRound >= RANDOM_EVENT_MIN_GAP_GAMES &&
    rng.next() < randomEventProb
  ) {
    const my1st = Object.values(next.players).filter((p) => p.teamId === myTeam && p.rosterTier === '1군' && !p.injury);
    const myYouth = Object.values(next.players).filter(
      (p) =>
        p.teamId === myTeam &&
        p.age <= 24 &&
        p.ability < p.potential &&
        !isInactiveRosterTier(p.rosterTier) &&
        !breakoutPlayerIdsThisSeason.has(p.id)
    );
    const roll = rng.next();

    if (
      roll < 0.12 &&
      seasonBreakoutEvents.length < MAX_SEASON_BREAKOUT_EVENTS &&
      next.gamesPlayed - lastBreakoutRound >= BREAKOUT_COOLDOWN_GAMES &&
      myYouth.length > 0
    ) {
      const target = rng.pick(myYouth);
      const ev: ClubEventRecord = {
        id: `ev-breakout-${next.season}-${next.gamesPlayed}-${target.id}`,
        date: dateStr,
        type: '깜짝성장',
        title: `깜짝 성장 조짐: ${target.name}(${target.age}세) 잠재력 폭발`,
        description: `코칭스태프 보고에 따르면 ${target.name} 선수가 최근 훈련에서 폭발적인 성장세를 보이고 있습니다. 집중 육성 프로그램을 배정할까요?`,
        targetPlayerId: target.id,
        choices: [
          { id: 'INVEST_GROWTH', label: '전담 코칭 투입 (-2.0억)', effectPreview: '능력치 +2 · 잠재력 +1 · 컨디션 +2' },
          { id: 'STANDARD_GROWTH', label: '기존 훈련 유지 (무료)', effectPreview: '능력치 +1 · 컨디션 +1' },
        ],
        resolved: false,
      };
      next.clubEvents!.unshift(ev);
      pushNews(next, {
        date: dateStr,
        category: '구단사건',
        headline: `[유망주 스포트라이트] ${KBO_TEAMS[myTeam].shortName} ${target.name}, 급성장세에 프런트 주목`,
        body: ev.description,
        teamId: myTeam,
      });
    } else if (roll >= 0.12 && roll < 0.50 && my1st.length > 0) {
      const target = rng.pick(my1st);
      const ev: ClubEventRecord = {
        id: `ev-slump-${next.season}-${next.gamesPlayed}-${target.id}`,
        date: dateStr,
        type: '선수부진',
        title: `주전 부진 위기: ${target.name} 타격/투구 밸런스 난조`,
        description: `${target.name} 선수가 최근 심리적 압박과 밸런스 흔들림으로 자신감이 크게 떨어졌습니다. 단장의 대응을 선택하세요.`,
        targetPlayerId: target.id,
        choices: [
          { id: 'MENTAL_CARE', label: '심리 상담·휴식 부여 (-1.0억)', effectPreview: '컨디션 +2 · 피로 -15 · 사기 만족' },
          { id: 'DEMOTE_RESET', label: '2군 재조정 지시', effectPreview: '2군 이동 · 재활/재조정 후 폼 회복' },
          { id: 'PUSH_THROUGH', label: '1군 출전 강행', effectPreview: '현재 라인업 유지 · 컨디션 -1 위험' },
        ],
        resolved: false,
      };
      next.clubEvents!.unshift(ev);
    } else if (roll >= 0.50 && roll < 0.92 && my1st.length > 0) {
      const target = rng.pick(my1st);
      const ev: ClubEventRecord = {
        id: `ev-conflict-${next.season}-${next.gamesPlayed}-${target.id}`,
        date: dateStr,
        type: '코치갈등',
        title: `코칭스태프-선수 갈등: ${target.name} 훈련 방식 이견`,
        description: `${target.name} 선수와 담당 코치 사이에 기용 및 훈련 방식에 대한 의견 충돌이 발생했습니다.`,
        targetPlayerId: target.id,
        choices: [
          { id: 'MEDIATE', label: '단장 직접 중재 회식 (-1.5억)', effectPreview: '팀 분위기 [좋음] · 선수 사기 [만족]' },
          { id: 'BACK_COACH', label: '코치진 권위 지지', effectPreview: '팀 규율 유지 · 해당 선수 사기 [불만]' },
          { id: 'BACK_PLAYER', label: '선수 자율 훈련 허용', effectPreview: '선수 컨디션 +1 · 구단주 신뢰도 -2' },
        ],
        resolved: false,
      };
      next.clubEvents!.unshift(ev);
    } else if (
      roll >= 0.92 &&
      next.gamesPlayed >= 24 &&
      seasonOwnerInvestCount < MAX_SEASON_OWNER_INVEST_EVENTS
    ) {
      const ev: ClubEventRecord = {
        id: `ev-owner-invest-${next.season}-${next.gamesPlayed}`,
        date: dateStr,
        type: '구단주투자',
        title: '구단주 특별 운영자금 지원 제안',
        description: `${KBO_TEAMS[myTeam].name} 구단주가 시즌 흥행과 성적 반등을 위해 특별 자금 지원을 검토 중입니다.`,
        choices: [
          { id: 'ACCEPT_FUNDS', label: '특별 자금 +12억 수령 (성적 압박 ↑)', effectPreview: '보유 자금 +12억 · 구단주 기대치 상승' },
          { id: 'YOUTH_GRANT', label: '아카데미 육성 지원금 +6억 요청', effectPreview: '보유 자금 +6억 · 유망주 전원 컨디션 +1' },
        ],
        resolved: false,
      };
      next.clubEvents!.unshift(ev);
      pushNews(next, {
        date: dateStr,
        category: '구단사건',
        headline: `[프런트] ${KBO_TEAMS[myTeam].name} 구단주, 특별 투자 지원 의사 타진`,
        body: ev.description,
        teamId: myTeam,
      });
    }
  }

  // 6. Player Complaints & Trade/Posting Demands (#9)
  for (const c of next.complaints ?? []) {
    if (c.resolved) continue;
    const pl = next.players[c.playerId];
    if (!pl || pl.teamId !== myTeam || isInactiveRosterTier(pl.rosterTier)) {
      c.resolved = true;
      c.resolutionNote = '구단 이탈/이적으로 불만 종료';
    }
  }
  for (const c of next.complaints ?? []) {
    if (c.resolved) continue;
    const pl = next.players[c.playerId];
    if (
      pl?.overseasTrainingLocation &&
      (c.reason === '출장기회' || c.reason === '2군강등' || c.reason === '보직변경')
    ) {
      c.resolved = true;
      c.resolutionNote = '해외연수 파견으로 출전·벤치 불만 종료';
    }
  }
  const existingOpen = (next.complaints ?? []).filter((c) => !c.resolved);
  for (const c of existingOpen) {
    const plCheck = next.players[c.playerId];
    if (plCheck?.overseasTrainingLocation) continue;
    // 단장 면담 약속 이행 경과 관찰 중(12경기 윈도우)에는 면담 방치 카운트를 올리지 않음
    if (plCheck?.pendingMeetingFollowUp && !plCheck.pendingMeetingFollowUp.resolved) continue;
    // 포스팅 희망 요청은 오프시즌 공시 대기 성격이므로 강제 트레이드 요구로 변질시키지 않음
    if (c.reason === '포스팅희망') continue;
    c.unresolvedSeries += 1;
    if (c.unresolvedSeries >= 3 && c.reason !== '트레이드요구') {
      c.reason = '트레이드요구';
      c.severity = '심각';
      c.message = `${c.playerName} 선수가 면담 방치에 불만을 품고 공식적으로 타 구단 트레이드를 요구했습니다!`;
      const pl = next.players[c.playerId];
      if (pl) {
        pl.morale = '불만';
        pl.tradeRequested = true;
      }
      pushNews(next, {
        date: dateStr,
        category: '이적·계약',
        headline: `[이적 요청] ${KBO_TEAMS[myTeam].shortName} ${c.playerName}, 구단에 공식 트레이드 요청`,
        body: c.message,
        teamId: myTeam,
        isHighlight: true,
      });
    }
  }

  if (existingOpen.length < 2 && rng.next() < 0.12) {
    const alreadyIds = new Set(existingOpen.map((c) => c.playerId));
    const recentPlayingTimeIds = new Set(
      (next.complaints ?? [])
        .filter((c) => {
          if (c.reason !== '출장기회') return false;
          const tA = new Date(`${c.createdDate ?? '1970-01-01'}T00:00:00Z`).getTime();
          const tB = new Date(`${dateStr}T00:00:00Z`).getTime();
          return !Number.isNaN(tA) && !Number.isNaN(tB) && Math.abs(tB - tA) < 30 * 86_400_000;
        })
        .map((c) => c.playerId)
    );
    // Check benched/2군 starter-caliber player (OVR 78+, 실제 장기 결장 및 불만 누적 시에만), underpaid star, or 7yr star wanting posting
    const benchStar =
      next.gamesPlayed >= 20
        ? Object.values(next.players).find(
            (p) =>
              p.teamId === myTeam &&
              !alreadyIds.has(p.id) &&
              !recentPlayingTimeIds.has(p.id) &&
              p.ability >= 78 &&
              (p.dissatisfaction ?? 0) >= 42 &&
              !isInjuryPlayingTimeExcused(next, p) &&
              !p.overseasTrainingLocation &&
              !isInactiveRosterTier(p.rosterTier) &&
              !isMilitaryServing(p.militaryStatus) &&
              (p.rosterTier === '2군' ||
                (tState.benchOrder.includes(p.id) && (p.benchIdleGames ?? 0) >= 10))
          )
        : undefined;
    const clubAlreadyUsedPostingThisSeason = isClubPostingLimitReached(next, myTeam);
    const postingStar = clubAlreadyUsedPostingThisSeason
      ? undefined
      : Object.values(next.players).find(
          (p) =>
            p.teamId === myTeam &&
            !alreadyIds.has(p.id) &&
            p.category === '국내' &&
            !isInactiveRosterTier(p.rosterTier) &&
            !isMilitaryServing(p.militaryStatus) &&
            !p.overseasTrainingLocation &&
            !isPlayerActiveFaStatus(p) &&
            Math.max(p.serviceYears ?? 0, Math.floor((p.registrationDays ?? 0) / 145)) >= 7 &&
            p.age >= 24 &&
            p.age <= 30 &&
            evaluateOverseasRecord(p, next.season).isGood &&
            !p.postingRequested &&
            !hasPlayerAttemptedMlbPosting(next, p)
        );
    const resolvedSalaryIdsThisSeason = new Set(
      (next.complaints ?? [])
        .filter(
          (c) =>
            c.resolved &&
            (c.reason === '연봉불만' || c.reason === '계약문제') &&
            (c.createdDate ?? '').startsWith(`${next.season}`)
        )
        .map((c) => c.playerId)
    );
    const underpaidStar = Object.values(next.players).find(
      (p) =>
        p.teamId === myTeam &&
        !alreadyIds.has(p.id) &&
        !resolvedSalaryIdsThisSeason.has(p.id) &&
        p.category === '국내' &&
        p.rosterTier === '1군' &&
        !p.overseasTrainingLocation &&
        p.serviceYears >= 4 &&
        p.salaryNegotiationStatus !== '협상완료' &&
        p.ability >= 80 &&
        p.contract.annualSalary <= 2.5
    );

    if (postingStar && rng.next() < 0.4) {
      postingStar.postingRequested = true;
      next.complaints!.unshift({
        id: `cmp-post-${next.gamesPlayed}-${postingStar.id}`,
        playerId: postingStar.id,
        playerName: postingStar.name,
        position: postingStar.position,
        reason: '포스팅희망',
        severity: '경고',
        message: `${postingStar.name}(${postingStar.age}세, ${postingStar.serviceYears}년차) 선수가 시즌 종료 후 APB 포스팅 도전에 구단의 적극적인 지원을 요청했습니다.`,
        createdDate: dateStr,
        unresolvedSeries: 0,
      });
    } else if (benchStar) {
      benchStar.morale = '불만';
      next.complaints!.unshift({
        id: `cmp-pt-${next.gamesPlayed}-${benchStar.id}`,
        playerId: benchStar.id,
        playerName: benchStar.name,
        position: benchStar.position,
        reason: '출장기회',
        severity: '경고',
        message: `${benchStar.name}(능력치 ${benchStar.ability}) 선수가 현재 ${benchStar.rosterTier === '2군' ? '2군 체류' : '벤치 대기'}에 불만을 표하며 1군 출장 기회 보장을 요청했습니다.`,
        createdDate: dateStr,
        unresolvedSeries: 0,
      });
    } else if (underpaidStar) {
      underpaidStar.morale = '불만';
      next.complaints!.unshift({
        id: `cmp-sal-${next.gamesPlayed}-${underpaidStar.id}`,
        playerId: underpaidStar.id,
        playerName: underpaidStar.name,
        position: underpaidStar.position,
        reason: '연봉불만',
        severity: '경고',
        message: `${underpaidStar.name}(능력치 ${underpaidStar.ability}, 현 연봉 ${underpaidStar.contract.annualSalary}억) 선수가 팀 내 기여도에 걸맞은 연봉 인상 면담을 요청했습니다.`,
        createdDate: dateStr,
        unresolvedSeries: 0,
      });
    }
  }

  // 7. KBO 웨이버 7일 공시·성적 역순 클레임·미영입 자유계약·독립리그/은퇴 라이프사이클은
  //    simulator.ts의 processWaiverLifecycleInPlace에서 사용자·AI 10구단 공통 규칙으로 통합 처리합니다.
}

export function resolveClubEventChoice(
  career: CareerSave,
  eventId: string,
  choiceId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const deepRes = resolveDeepClubEvent(career, eventId, choiceId);
  if (deepRes) {
    return { nextCareer: deepRes.nextCareer, backupSnapshot: deepRes.backupSnapshot };
  }
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const ev = next.clubEvents!.find((e) => e.id === eventId);
  if (!ev || ev.resolved) {
    throw new Error('이미 처리되었거나 찾을 수 없는 구단 사건입니다.');
  }

  const myTeam = next.playerTeamId;
  const tState = next.teams[myTeam];
  const rawTarget = ev.targetPlayerId ? next.players[ev.targetPlayerId] : undefined;
  const target =
    rawTarget &&
    rawTarget.teamId === myTeam &&
    !isInactiveRosterTier(rawTarget.rosterTier) &&
    !isMilitaryServing(rawTarget.militaryStatus)
      ? rawTarget
      : undefined;
  const targetDeparted = Boolean(ev.targetPlayerId && !target);

  const spendCash = (amt: number, label = '구단 사건 지출') => {
    if (next.finances.cashBalanceBillion !== null) {
      if (next.finances.cashBalanceBillion < amt) {
        throw new Error(`보유 자금(${next.finances.cashBalanceBillion.toFixed(2)}억)이 부족합니다 (필요 ${amt}억).`);
      }
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - amt).toFixed(2));
      next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + amt).toFixed(2));
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + amt).toFixed(2));
    } else if (amt > 0) {
      next.finances.krwUnpaidBillion = Number(((next.finances.krwUnpaidBillion ?? 0) + amt).toFixed(2));
      if (!next.finances.obligations) next.finances.obligations = [];
      next.finances.obligations.unshift({
        id: `obl-ev-${Date.now()}`,
        label,
        currency: 'KRW',
        amount: amt,
        paidAmount: 0,
      });
    }
  };

  let summary = targetDeparted
    ? '대상 선수가 이미 팀을 이탈·은퇴·입대하여 이벤트가 비용 차감 없이 자동 종결되었습니다.'
    : '사건 처리 완료';

  if (choiceId === 'INVEST_GROWTH' && target) {
    spendCash(2.0);
    const evRng = new SeededRng((next.rngState + next.gamesPlayed * 31 + target.ability * 7) >>> 0);
    const potDelta = Math.max(0, Math.min(99, target.potential + 1) - target.potential);
    const nextOvrTarget = Math.min(target.potential + potDelta, target.ability + 2);
    const ovrDelta = Math.max(0, nextOvrTarget - target.ability);
    if (ovrDelta > 0 || potDelta > 0) {
      evolvePlayerOotpSubRatingsInPlace({
        player: target,
        season: next.season,
        date: getCareerCurrentIsoDate(next),
        ovrDelta,
        potDelta,
        reason: '구단 전담 육성 투입',
        rng: evRng,
      });
    }
    target.form = Math.min(5, target.form + 2);
    summary = `${target.name} 전담 육성 투입 (-2.0억) → 능력치 ${target.ability}, 잠재력 ${target.potential}`;
  } else if (choiceId === 'STANDARD_GROWTH' && target) {
    const evRng = new SeededRng((next.rngState + next.gamesPlayed * 37 + target.ability * 11) >>> 0);
    const ovrDelta = target.ability < target.potential ? 1 : 0;
    if (ovrDelta > 0) {
      evolvePlayerOotpSubRatingsInPlace({
        player: target,
        season: next.season,
        date: getCareerCurrentIsoDate(next),
        ovrDelta,
        potDelta: 0,
        reason: '구단 이벤트 자연 성장',
        rng: evRng,
      });
    }
    target.form = Math.min(5, target.form + 1);
    summary = `${target.name} 자연 성장 반영 → 능력치 ${target.ability}`;
  } else if (choiceId === 'MENTAL_CARE' && target) {
    spendCash(1.0);
    target.form = Math.min(5, target.form + 2);
    target.fatigue = Math.max(0, target.fatigue - 15);
    target.morale = '만족';
    summary = `${target.name} 심리·컨디셔닝 지원 (-1.0억) → 폼 회복`;
  } else if (choiceId === 'DEMOTE_RESET' && target) {
    const wasInLineup = tState.lineupOrder.includes(target.id);
    target.rosterTier = '2군';
    target.gameDayActive = false;
    target.lastDemotedRound = next.gamesPlayed;
    tState.lineupOrder = tState.lineupOrder.filter((id) => id !== target.id);
    tState.benchOrder = tState.benchOrder.filter((id) => id !== target.id);
    tState.rotationOrder = tState.rotationOrder.filter((id) => id !== target.id);
    tState.bullpenOrder = tState.bullpenOrder.filter((id) => id !== target.id);
    if (tState.lineupPositions) delete tState.lineupPositions[target.id];
    if (wasInLineup) {
      reconcileTeamLineupPositionsInPlace(next, myTeam);
    }
    syncActingCaptainInPlace(next, myTeam, true);
    target.form = Math.min(2, target.form + 1);
    summary = `${target.name} 2군 퓨처스 재조정 이동`;
  } else if (choiceId === 'PUSH_THROUGH' && target) {
    target.form = Math.max(-5, target.form - 1);
    summary = `${target.name} 1군 출전 유지 (컨디션 부담 -1)`;
  } else if (choiceId === 'MEDIATE') {
    spendCash(1.5);
    tState.atmosphere = '좋음';
    if (target) target.morale = '만족';
    summary = '단장 직접 중재 성공 (-1.5억) · 팀 분위기 [좋음]';
  } else if (choiceId === 'BACK_COACH') {
    if (target) target.morale = '불만';
    if (next.ownerEval) next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 2);
    summary = '코칭스태프 권위 지지 · 선수단 규율 확립';
  } else if (choiceId === 'BACK_PLAYER') {
    if (target) {
      target.morale = '만족';
      target.form = Math.min(5, target.form + 1);
    }
    if (next.ownerEval) next.ownerEval.ownerTrust = Math.max(10, next.ownerEval.ownerTrust - 2);
    summary = '선수 자율 훈련 허용 · 선수 컨디션 상승';
  } else if (choiceId === 'ACCEPT_FUNDS') {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion + 12).toFixed(2));
    } else if ((next.finances.krwUnpaidBillion ?? 0) > 0) {
      next.finances.krwUnpaidBillion = Number(Math.max(0, next.finances.krwUnpaidBillion - 12).toFixed(2));
    }
    next.finances.seasonRevenueBillion = Number((next.finances.seasonRevenueBillion + 12).toFixed(2));
    if (next.ownerEval && next.ownerEval.targetRank > 1) {
      next.ownerEval.targetRank = Math.max(1, next.ownerEval.targetRank - 1);
      next.ownerEval.targetRankLabel = `구단주 추가 투자 조건: 정규시즌 ${next.ownerEval.targetRank}위 이내`;
    }
    summary = '구단주 특별 지원금 +12.0억 원 수령 (시즌 목표 순위 상향)';
  } else if (choiceId === 'YOUTH_GRANT') {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion + 6).toFixed(2));
    } else if ((next.finances.krwUnpaidBillion ?? 0) > 0) {
      next.finances.krwUnpaidBillion = Number(Math.max(0, next.finances.krwUnpaidBillion - 6).toFixed(2));
    }
    next.finances.seasonRevenueBillion = Number((next.finances.seasonRevenueBillion + 6).toFixed(2));
    for (const pl of Object.values(next.players)) {
      if (pl.teamId === myTeam && pl.age <= 24) pl.form = Math.min(5, pl.form + 1);
    }
    summary = '유망주 아카데미 지원금 +6.0억 원 수령 · 유망주 컨디션 +1';
  } else if (choiceId === 'FIRE_MANAGER_NOW') {
    const standingsNow = computeStandings(next.gamesLedger, getActiveTeamIds(next));
    const myRow = standingsNow.find((r) => r.teamId === myTeam);
    const firingRec = fireAndReplaceClubManager(
      next,
      myTeam,
      '성적 부진에 따른 단장 결단 감독 경질',
      getCareerCurrentIsoDate(next),
      myRow?.rank ?? 9,
      myRow?.pct ?? 0.38,
      false
    );
    if (next.ownerEval) next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 5);
    tState.fanSentiment = Math.min(100, (tState.fanSentiment ?? 65) + 4);
    summary = firingRec
      ? `${firingRec.firedManagerName} 감독 경질 → ${firingRec.newManagerName} 신임 감독 선임 (분위기 쇄신)`
      : '감독 교체 완료';
  } else if (choiceId === 'BACK_MANAGER') {
    if (next.ownerEval) next.ownerEval.ownerTrust = Math.max(10, next.ownerEval.ownerTrust - 3);
    tState.atmosphere = '보통';
    summary = '현 감독 재신임 결정 · 선수단 안정화 및 반등 촉구';
  }

  ev.resolved = true;
  ev.resolutionSummary = summary;
  next.transactionLogs.unshift({
    id: `tx-ev-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '면담',
    teamId: myTeam,
    summary: `[구단 사건 처리] ${ev.title}`,
    detail: summary,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 선수 불만·이적 요청·포스팅 지원 해결 (#9)
 */
export function resolvePlayerComplaint(
  career: CareerSave,
  complaintId: string,
  action: '출전보장' | '연봉조정' | '포스팅지원' | '역할설명' | '트레이드수용'
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const wasOpenBeforeEnsure = Boolean(
    (career.complaints ?? []).find((c) => c.id === complaintId && !c.resolved)
  );
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const cmp = next.complaints!.find((c) => c.id === complaintId);
  if (!cmp) {
    throw new Error('이미 해결되었거나 유효하지 않은 면담 요청입니다.');
  }
  if (cmp.resolved) {
    if (wasOpenBeforeEnsure) {
      next.updatedAt = new Date().toISOString();
      return { nextCareer: next, backupSnapshot };
    }
    throw new Error('이미 해결되었거나 유효하지 않은 면담 요청입니다.');
  }

  const p = next.players[cmp.playerId];
  const myTeam = next.playerTeamId;
  const tState = next.teams[myTeam];
  const isActiveOwnPlayer = Boolean(
    p &&
      p.teamId === myTeam &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      !isMilitaryServing(p.militaryStatus) &&
      !p.overseasTrainingLocation
  );
  if (!isActiveOwnPlayer) {
    cmp.resolved = true;
    cmp.resolutionNote = '이미 이적·방출·은퇴·입대·해외연수 상태인 선수의 요청으로 자동 종결되었습니다.';
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot };
  }
  let note = '';

  if (p) {
    if (action === '출전보장') {
      if (p.rosterTier === '육성') {
        throw new Error(`${p.name} 선수는 현재 육성선수 신분입니다. 정식선수 전환 후 1군 출전을 보장해 주세요.`);
      }
      if (p.injury) {
        throw new Error(
          `${p.name} 선수는 현재 부상 회복 중(${p.injury.daysRemaining}일 남음)이므로 1군 출전을 보장할 수 없습니다.`
        );
      }
      if (isPlayerOnNationalTeamDuty(p, next.gamesPlayed)) {
        throw new Error(`${p.name} 선수는 현재 국가대표 소집 중이므로 1군 출전을 보장할 수 없습니다.`);
      }
      if (p.rosterTier === '2군') {
        if (
          typeof p.lastDemotedRound === 'number' &&
          next.gamesPlayed - p.lastDemotedRound < 10
        ) {
          const remain = 10 - (next.gamesPlayed - p.lastDemotedRound);
          throw new Error(
            `${p.name} 선수는 2군 말소 후 10일 재등록 제한 기간 중입니다 (잔여 ${remain}경기).`
          );
        }
        const { maxRegistered: maxReg, maxGameDayActive: maxAct } = getKboFirstTeamLimits(next);
        const cur1st = Object.values(next.players).filter(
          (pl) => pl.teamId === myTeam && pl.rosterTier === '1군' && pl.id !== p.id
        );
        if (cur1st.length >= maxReg) {
          throw new Error(
            `1군 등록 정원(${maxReg}명)이 가득 차 ${p.name} 선수를 콜업할 수 없습니다. 먼저 1군 엔트리 1명을 2군으로 말소해 주세요.`
          );
        }
        p.rosterTier = '1군';
        p.gameDayActive = cur1st.filter((pl) => pl.gameDayActive).length < maxAct;
      }
      if (p.role === '타자' && !tState.lineupOrder.includes(p.id)) {
        if (tState.lineupOrder.length >= 9) {
          const moved = tState.lineupOrder.pop();
          if (moved) {
            if (tState.lineupPositions) delete tState.lineupPositions[moved];
            if (!tState.benchOrder.includes(moved)) tState.benchOrder.push(moved);
          }
        }
        tState.lineupOrder.push(p.id);
        tState.lineupPositions[p.id] = p.position;
        tState.benchOrder = tState.benchOrder.filter((id) => id !== p.id);
        reconcileTeamLineupPositionsInPlace(next, myTeam);
      } else if (
        p.role === '투수' &&
        !tState.rotationOrder.includes(p.id) &&
        !tState.bullpenOrder.includes(p.id)
      ) {
        if ((p.position === 'SP' || p.pitchRole === '선발') && tState.rotationOrder.length < 5) {
          p.pitchRole = '선발';
          tState.rotationOrder.push(p.id);
        } else {
          tState.bullpenOrder.push(p.id);
        }
      }
      p.morale = '만족';
      p.dissatisfaction = Math.max(8, (p.dissatisfaction ?? 30) - 25);
      p.activeDissatisfactionCauses = (p.activeDissatisfactionCauses ?? []).filter(
        (c) => c !== '출전 기회 부족' && c !== '2군 강등'
      );
      p.form = Math.min(5, p.form + 1);
      p.tradeRequested = false;
      note = `${p.name} 1군 선발/출전 기회 보장 약속 → 사기 [만족]`;
    } else if (action === '연봉조정') {
      const raise = Number(Math.max(0.8, p.ability >= 82 ? 2.0 : 1.2).toFixed(1));
      if (next.finances.cashBalanceBillion !== null) {
        if (next.finances.cashBalanceBillion < raise) {
          throw new Error(`연봉 보전 지급에 필요한 자금(${raise}억)이 부족합니다.`);
        }
        next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - raise).toFixed(2));
        next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + raise).toFixed(2));
        next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + raise).toFixed(2));
      } else {
        next.finances.krwUnpaidBillion = Number(((next.finances.krwUnpaidBillion ?? 0) + raise).toFixed(2));
        if (!next.finances.obligations) next.finances.obligations = [];
        next.finances.obligations.unshift({
          id: `obl-cmp-${Date.now()}-${p.id}`,
          label: `${p.name} 연봉 인상 보전`,
          currency: 'KRW',
          amount: raise,
          paidAmount: 0,
        });
      }
      if (p.contract.currency === 'USD') {
        const usdRaise = Math.round((raise * 100_000_000) / 1350);
        p.contract.annualSalary = Math.round(p.contract.annualSalary + usdRaise);
        p.contract.totalValue = Math.round(p.contract.totalValue + usdRaise);
        note = `${p.name} 연봉 인상 보전 (+$${usdRaise.toLocaleString()} · 약 ${raise}억 원) 합의 → 사기 [만족]`;
      } else {
        p.contract.annualSalary = Number((p.contract.annualSalary + raise).toFixed(2));
        p.contract.totalValue = Number((p.contract.totalValue + raise).toFixed(2));
        note = `${p.name} 연봉 인상 보전 (+${raise}억 원) 합의 → 사기 [만족]`;
      }
      p.salaryNegotiationStatus = '협상완료';
      p.demandedSalaryBillion = undefined;
      p.morale = '만족';
      p.dissatisfaction = Math.max(6, (p.dissatisfaction ?? 35) - 32);
      p.activeDissatisfactionCauses = (p.activeDissatisfactionCauses ?? []).filter(
        (c) => c !== '연봉 불만' && c !== '계약 문제'
      );
      p.form = Math.min(5, p.form + 1);
      p.tradeRequested = false;
    } else if (action === '포스팅지원') {
      if (p.category !== '국내') {
        throw new Error(`${p.name} 선수는 국내 선수가 아니므로 APB 포스팅 지원 대상이 아닙니다.`);
      }
      if (isPlayerActiveFaStatus(p)) {
        throw new Error(
          `${p.name} 선수는 현재 FA 신분이므로 포스팅이 아닌 [이적·계약 → FA 시장](국내·해외 FA) 절차로 진행됩니다.`
        );
      }
      if (hasPlayerAttemptedMlbPosting(next, p)) {
        throw new Error(`${p.name} 선수는 이미 포스팅이 진행 중이거나, 이번 오프시즌에 결렬됐거나, 포스팅으로 해외에 진출한 이력이 있어 지금은 지원할 수 없습니다.`);
      }
      p.postingRequested = true;
      p.morale = '만족';
      p.dissatisfaction = Math.max(8, (p.dissatisfaction ?? 30) - 20);
      p.form = Math.min(5, p.form + 2);
      p.tradeRequested = false;
      tState.fanSentiment = Math.min(100, (tState.fanSentiment ?? 65) + 3);
      note = `${p.name} 시즌 후 APB 포스팅 전폭 지원 약속 → 선수 컨디션 +2 · 팬 여론 호평`;
    } else if (action === '트레이드수용') {
      p.tradeRequested = true;
      p.morale = '보통';
      note = `${p.name} 이적 요청 수용 — 트레이드 탭에서 타 구단 협상을 진행하세요.`;
    } else {
      p.morale = '보통';
      p.dissatisfaction = Math.max(15, (p.dissatisfaction ?? 45) - 18);
      p.activeDissatisfactionCauses = (p.activeDissatisfactionCauses ?? []).filter(
        (c) => c !== '감독 갈등' && c !== '보직/역할 변경'
      );
      p.tradeRequested = false;
      note = `${p.name}에게 팀 내 역할을 성실히 설명해 불만을 진정시켰습니다.`;
    }
  }

  cmp.resolved = true;
  cmp.resolutionNote = note;
  next.transactionLogs.unshift({
    id: `tx-cmp-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '면담',
    teamId: myTeam,
    summary: `[선수 면담] ${cmp.playerName} (${action})`,
    detail: note,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 상무 야구단 입대 처리 내부 헬퍼 (복무기간 정확히 1년 6개월 = 216 정규경기)
 */
export function enlistPlayerToSangmuInternal(
  next: CareerSave,
  playerId: string,
  isAutoMandatory: boolean,
  dateStr?: string,
  returnOverride?: { returnSeason: number; returnRound: number; dischargeDate: string }
): Player | null {
  const p = next.players[playerId];
  if (!p || !canPlayerEnlistMilitary(p, { allowPlanned: true, maxAge: 28 })) {
    return null;
  }

  const t = next.teams[p.teamId];
  const regGames = Math.max(1, next.totalRegularGames || 144);
  const serviceGames = Math.round(regGames * 1.5); // 1년 6개월 (1.5시즌)
  const totalReturnGames = next.season * regGames + next.gamesPlayed + serviceGames;
  const returnSeason = returnOverride?.returnSeason ?? Math.floor(totalReturnGames / regGames);
  const returnRound = returnOverride?.returnRound ?? totalReturnGames % regGames;
  const nowDate = dateStr ?? getCareerCurrentIsoDate(next);
  const dischargeDate =
    returnOverride?.dischargeDate ?? (returnRound === 0 ? `${returnSeason}-03-15` : `${returnSeason}-06-15`);
  const dischargeYear = Number(dischargeDate.slice(0, 4)) || returnSeason;
  const dischargeMonthLabel = `${Number(dischargeDate.slice(5, 7)) || (returnRound === 0 ? 3 : 6)}월`;

  p.militaryStatus = '복무 중';
  p.militaryServiceBranch = '상무';
  p.militaryChangedInGame = true;
  p.militaryEnlistDate = nowDate;
  p.militaryDischargeDate = dischargeDate;
  p.militaryNote = `상무 피닉스 복무 중 (${nowDate} 입대 · ${dischargeYear}년 ${dischargeMonthLabel} 전역 예정)`;
  p.militaryEnlistedSeason = next.season;
  p.militaryEnlistedRound = next.gamesPlayed;
  p.militaryReturnSeason = returnSeason;
  p.militaryReturnRound = returnRound;
  p.rosterTier = '대기';
  p.gameDayActive = false;
  if (p.nationalTeamDuty) {
    p.nationalTeamDuty = null;
  }
  if (next.activeNationalTeamDuty?.playerIds?.includes(p.id)) {
    next.activeNationalTeamDuty.playerIds = next.activeNationalTeamDuty.playerIds.filter(
      (id) => id !== p.id
    );
  }
  if (p.overseasTrainingLocation) {
    p.overseasTrainingLocation = undefined;
    p.overseasTrainingReturnRound = undefined;
    for (const rec of next.overseasTrainings ?? []) {
      if (rec.playerId === p.id && rec.status === '연수중') {
        rec.status = '복귀완료';
        rec.resultSummary = '병역 입대로 해외연수 조기 종료';
      }
    }
  }

  if (t) {
    const wasInLineup = t.lineupOrder.includes(p.id);
    t.lineupOrder = t.lineupOrder.filter((id) => id !== p.id);
    t.benchOrder = t.benchOrder.filter((id) => id !== p.id);
    t.rotationOrder = t.rotationOrder.filter((id) => id !== p.id);
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== p.id);
    if (t.lineupPositions) delete t.lineupPositions[p.id];
    if (t.leadership) {
      if (t.leadership.captainPlayerId === p.id) t.leadership.captainPlayerId = null;
      if (t.leadership.actingCaptainPlayerId === p.id) t.leadership.actingCaptainPlayerId = null;
    }
    if (wasInLineup && t.lineupOrder.length < 9) {
      reconcileTeamLineupPositionsInPlace(next, p.teamId);
    }
  }
  if (next.tradeBlock?.playerIds?.includes(p.id)) {
    next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== p.id);
  }
  // 입대 즉시 군보류 자동 제외 대상이 되므로 진행 중인 FA 보호명단 선택 목록에서도 자동 제거 (정원 낭비 방지)
  if (next.pendingFaProtection && next.pendingFaProtection.protectedIds.includes(p.id)) {
    next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== p.id);
  }

  const returnLabel =
    returnRound === 0 ? `${returnSeason}시즌 개막` : `${returnSeason}시즌 ${returnRound}경기 시점`;

  if (p.teamId === next.playerTeamId || isAutoMandatory) {
    pushNews(next, {
      date: nowDate,
      category: '국제·병역',
      headline: isAutoMandatory
        ? `[병역 의무 입대] ${KBO_TEAMS[p.teamId].shortName} ${p.name}(${p.age}세), 상무 피닉스 1년 6개월 입대`
        : `[상무 입대] ${KBO_TEAMS[p.teamId].shortName} ${p.name}(${p.age}세), 국군체육부대(상무 피닉스) 최종 합격`,
      body: `${p.name} 선수가 병역 의무 이행을 위해 북부리그 상무 피닉스에 입대했습니다. 1년 6개월(216경기) 동안 퓨처스리그 상무 소속으로 활약한 뒤 ${returnLabel}에 원소속팀(${KBO_TEAMS[p.teamId].shortName})으로 복귀합니다.`,
      teamId: p.teamId,
      isHighlight: p.teamId === next.playerTeamId,
    });
  }

  if (p.teamId === next.playerTeamId) {
    next.transactionLogs.unshift({
      id: `tx-sangmu-${Date.now()}-${p.id}`,
      date: nowDate,
      type: '엔트리',
      teamId: p.teamId,
      summary: `${isAutoMandatory ? '병역 연령 도래 상무 입대' : '상무 입대 확정'}: ${p.name} (${p.position}·${p.age}세) → 1년 6개월 복무 후 ${returnLabel} 복귀`,
    });
  }

  return p;
}

/**
 * 상무 야구단 입대 (#12, #23) — 1년 6개월 복무 후 원소속팀 복귀
 */
export function enlistPlayerToSangmu(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) throw new Error('입대할 소속 선수를 찾을 수 없습니다.');
  if (p.category !== '국내') throw new Error('국내 선수만 상무 야구단에 입대할 수 있습니다 (외국인 해당 없음).');
  if (isMilitaryResolved(p.militaryStatus)) {
    throw new Error(`${p.name} 선수는 이미 병역 의무(${p.militaryStatus})가 해결되어 입대할 수 없습니다.`);
  }
  if (isMilitaryServing(p.militaryStatus)) {
    throw new Error(`${p.name} 선수는 현재 상무 피닉스에서 복무 중입니다.`);
  }
  if (!p.militaryStatus || p.militaryStatus === '미확인') {
    throw new Error(`${p.name} 선수는 병역 이행 여부가 '미확인' 상태이므로 임의로 입대 처리할 수 없습니다.`);
  }
  if (p.overseasTrainingLocation) {
    throw new Error(`${p.name} 선수는 현재 ${p.overseasTrainingLocation} 해외연수 중이므로 복귀 후 입대할 수 있습니다.`);
  }
  if (isPlayerOnNationalTeamDuty(p, next.gamesPlayed)) {
    throw new Error(`${p.name} 선수는 현재 국가대표 소집 중이므로 대회 종료 후 입대할 수 있습니다.`);
  }
  if (p.age > 27) throw new Error(`상무 야구단 지원 연령 제한(만 27세 이하)을 초과했습니다 (${p.age}세).`);

  const enlisted = enlistPlayerToSangmuInternal(next, playerId, false);
  if (!enlisted) {
    throw new Error(`${p.name} 선수는 현재 로스터 상태(${p.rosterTier})에서는 상무 야구단에 입대할 수 없습니다.`);
  }

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 만 28세 이상 병역 미해결 국내 선수 강제 현역 입대 처리 (1년 6개월 복무 · 상무 실전 없음)
 */
export function enlistPlayerToActiveDutyInternal(
  next: CareerSave,
  playerId: string,
  dateStr?: string,
  options?: { voluntary?: boolean }
): Player | null {
  const p = next.players[playerId];
  const voluntary = Boolean(options?.voluntary);
  if (
    !p ||
    (voluntary ? !canPlayerEnlistMilitary(p, { allowPlanned: true, maxAge: 99 }) : !isMandatoryActiveDutyOverdue(p))
  ) {
    return null;
  }

  const t = next.teams[p.teamId];
  const regGames = Math.max(1, next.totalRegularGames || 144);
  const serviceGames = Math.round(regGames * 1.5); // 18개월 (1.5시즌)
  const totalReturnGames = next.season * regGames + next.gamesPlayed + serviceGames;
  const returnSeason = Math.floor(totalReturnGames / regGames);
  const returnRound = totalReturnGames % regGames;
  const nowDate = dateStr ?? getCareerCurrentIsoDate(next);
  const dischargeDate = returnRound === 0 ? `${returnSeason}-03-15` : `${returnSeason}-06-15`;
  const dischargeMonthLabel = returnRound === 0 ? '3월' : '6월';

  p.militaryStatus = '복무 중';
  p.militaryServiceBranch = '현역';
  p.militaryChangedInGame = true;
  p.militaryEnlistDate = nowDate;
  p.militaryDischargeDate = dischargeDate;
  p.militaryNote = `현역 복무 중 (${nowDate} 만 ${p.age}세 ${voluntary ? '자진' : '의무'} 입대 · ${returnSeason}년 ${dischargeMonthLabel} 전역 예정)`;
  p.militaryEnlistedSeason = next.season;
  p.militaryEnlistedRound = next.gamesPlayed;
  p.militaryReturnSeason = returnSeason;
  p.militaryReturnRound = returnRound;
  p.rosterTier = '대기';
  p.gameDayActive = false;
  if (p.nationalTeamDuty) p.nationalTeamDuty = null;
  if (next.activeNationalTeamDuty?.playerIds?.includes(p.id)) {
    next.activeNationalTeamDuty.playerIds = next.activeNationalTeamDuty.playerIds.filter((id) => id !== p.id);
  }
  if (p.overseasTrainingLocation) {
    p.overseasTrainingLocation = undefined;
    p.overseasTrainingReturnRound = undefined;
  }

  if (t) {
    const wasInLineup = t.lineupOrder.includes(p.id);
    t.lineupOrder = t.lineupOrder.filter((id) => id !== p.id);
    t.benchOrder = t.benchOrder.filter((id) => id !== p.id);
    t.rotationOrder = t.rotationOrder.filter((id) => id !== p.id);
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== p.id);
    if (t.lineupPositions) delete t.lineupPositions[p.id];
    if (t.leadership) {
      if (t.leadership.captainPlayerId === p.id) t.leadership.captainPlayerId = null;
      if (t.leadership.actingCaptainPlayerId === p.id) t.leadership.actingCaptainPlayerId = null;
    }
    if (wasInLineup && t.lineupOrder.length < 9) {
      reconcileTeamLineupPositionsInPlace(next, p.teamId);
    }
  }
  if (next.tradeBlock?.playerIds?.includes(p.id)) {
    next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== p.id);
  }
  if (next.pendingFaProtection && next.pendingFaProtection.protectedIds.includes(p.id)) {
    next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== p.id);
  }

  const returnLabel =
    returnRound === 0 ? `${returnSeason}시즌 개막` : `${returnSeason}시즌 ${returnRound}경기 시점`;

  if (p.teamId === next.playerTeamId && voluntary) {
    pushNews(next, {
      date: nowDate,
      category: '국제·병역',
      headline: `[현역 입대] ${KBO_TEAMS[p.teamId].shortName} ${p.name}(${p.age}세), 현역으로 병역 의무 이행`,
      body: `${p.name}(${p.age}세) 선수가 상무 심사를 거치지 않고 현역으로 입대했습니다. 1년 6개월 동안 실전 공백을 가진 뒤 ${returnLabel}에 군필 신분으로 복귀합니다.`,
      teamId: p.teamId,
      isHighlight: true,
    });
    next.transactionLogs.unshift({
      id: `tx-activeduty-vol-${Date.now()}-${p.id}`,
      date: nowDate,
      type: '엔트리',
      teamId: p.teamId,
      summary: `현역 입대: ${p.name} (${p.position}·${p.age}세) → 1년 6개월 복무 후 ${returnLabel} 복귀`,
    });
  } else if (p.teamId === next.playerTeamId) {
    pushNews(next, {
      date: nowDate,
      category: '국제·병역',
      headline: `[만 28세 강제 현역 입대] ${KBO_TEAMS[p.teamId].shortName} ${p.name}(${p.age}세), 병역 연기 만료로 현역 입대`,
      body: `병역 특례 또는 상무 입대를 마치지 못한 ${p.name}(${p.age}세) 선수가 만 28세 입대 연령 상한에 도달하여 현역으로 의무 입대했습니다. 1년 6개월 실전 공백 후 ${returnLabel}에 군필 신분으로 복귀합니다.`,
      teamId: p.teamId,
      isHighlight: true,
    });
    next.transactionLogs.unshift({
      id: `tx-activeduty-${Date.now()}-${p.id}`,
      date: nowDate,
      type: '엔트리',
      teamId: p.teamId,
      summary: `만 28세 병역 의무 현역 입대: ${p.name} (${p.position}·${p.age}세) → 1년 6개월 복무 후 ${returnLabel} 복귀`,
    });
  }

  return p;
}

/**
 * 즉시 현역 입대 (사용자 구단) — 상무 심사 없이 현역으로 바로 입대, 1년 6개월 실전 공백 후 복귀
 */
export function enlistPlayerToActiveDuty(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) throw new Error('입대할 소속 선수를 찾을 수 없습니다.');
  if (p.category !== '국내') throw new Error('국내 선수만 입대할 수 있습니다 (외국인 해당 없음).');
  if (isMilitaryResolved(p.militaryStatus)) {
    throw new Error(`${p.name} 선수는 이미 병역 의무(${p.militaryStatus})가 해결되어 입대할 수 없습니다.`);
  }
  if (isMilitaryServing(p.militaryStatus)) {
    throw new Error(`${p.name} 선수는 현재 군 복무 중입니다.`);
  }
  if (!p.militaryStatus || p.militaryStatus === '미확인') {
    throw new Error(`${p.name} 선수는 병역 이행 여부가 '미확인' 상태이므로 임의로 입대 처리할 수 없습니다.`);
  }
  if (p.overseasTrainingLocation) {
    throw new Error(`${p.name} 선수는 현재 ${p.overseasTrainingLocation} 해외연수 중이므로 복귀 후 입대할 수 있습니다.`);
  }
  if (isPlayerOnNationalTeamDuty(p, next.gamesPlayed)) {
    throw new Error(`${p.name} 선수는 현재 국가대표 소집 중이므로 대회 종료 후 입대할 수 있습니다.`);
  }

  const enlisted = enlistPlayerToActiveDutyInternal(next, playerId, undefined, { voluntary: true });
  if (!enlisted) {
    throw new Error(`${p.name} 선수는 현재 로스터 상태(${p.rosterTier})에서는 입대할 수 없습니다.`);
  }
  // 현역 입대한 선수는 상무 정기 선발 지원 명단에서 제외
  next.sangmuApplicantIds = (next.sangmuApplicantIds ?? []).filter((id) => id !== playerId);

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/** 상무 서류·실기 심사 점수 (1군 풀타임 성적·WAR 최우선 반영 + 직전 시즌 1군 기록 + 2군 퓨처스 성적 + 기량 평가 보완) */
export interface SangmuScreening {
  score: number;
  summary: string;
}

function parseHistoricalIpToOutsForSangmu(ipStr: string | undefined): number {
  if (!ipStr) return 0;
  const s = String(ipStr).trim();
  if (!s) return 0;
  const mFrac = s.match(/^(\d+)\s+([12])\/3$/);
  if (mFrac) return Number(mFrac[1]) * 3 + Number(mFrac[2]);
  const parts = s.split('.');
  const whole = Number(parts[0]);
  if (!Number.isFinite(whole)) return 0;
  const rem = parts[1] ? Number(parts[1][0]) : 0;
  return Math.max(0, whole * 3 + (rem === 1 || rem === 2 ? rem : 0));
}

function getLatestPriorFirstTeamRecordForSangmu(
  p: Player,
  currentSeason?: number
): {
  season: number;
  gap: number;
  outs: number;
  ER: number;
  SO: number;
  W: number;
  SV: number;
  HLD: number;
  PA: number;
  AB: number;
  H: number;
  B2: number;
  B3: number;
  HR: number;
  BB: number;
  OPS: number | null;
} | null {
  const hist = p.historicalSeasons;
  if (!hist || hist.length === 0) return null;
  const maxAllowed = typeof currentSeason === 'number' ? currentSeason - 1 : Infinity;
  const seasons = new Map<number, typeof hist>();
  for (const rec of hist) {
    if (!rec || typeof rec.season !== 'number') continue;
    if (rec.season > maxAllowed) continue;
    const hasActivity =
      p.role === '투수'
        ? parseHistoricalIpToOutsForSangmu(rec.IP) >= 9
        : ((rec.PA ?? 0) >= 20 || (rec.AB ?? 0) >= 20);
    if (!hasActivity) continue;
    const arr = seasons.get(rec.season) ?? [];
    arr.push(rec);
    seasons.set(rec.season, arr);
  }
  if (seasons.size === 0) return null;
  const latestSeason = Math.max(...seasons.keys());
  const gap = typeof currentSeason === 'number' ? Math.max(1, currentSeason - latestSeason) : 1;
  if (gap > 2) return null;
  const recs = seasons.get(latestSeason)!;
  let outs = 0;
  let ER = 0;
  let SO = 0;
  let W = 0;
  let SV = 0;
  let HLD = 0;
  let PA = 0;
  let AB = 0;
  let H = 0;
  let B2 = 0;
  let B3 = 0;
  let HR = 0;
  let BB = 0;
  let weightedEraNum = 0;
  let weightedOpsNum = 0;
  let weightedOpsDen = 0;
  for (const r of recs) {
    const rOuts = parseHistoricalIpToOutsForSangmu(r.IP);
    outs += rOuts;
    if (typeof r.ER === 'number' && Number.isFinite(r.ER)) {
      ER += r.ER;
    } else if (typeof r.ERA === 'number' && Number.isFinite(r.ERA) && rOuts > 0) {
      weightedEraNum += (r.ERA * rOuts) / 27;
    }
    SO += r.SO ?? 0;
    W += r.W ?? 0;
    SV += r.SV ?? 0;
    HLD += r.HLD ?? 0;
    const rAb = r.AB ?? 0;
    const rBb = r.BB ?? 0;
    const rPa = r.PA ?? (rAb + rBb);
    PA += rPa;
    AB += rAb;
    H += r.H ?? 0;
    B2 += r.B2 ?? 0;
    B3 += r.B3 ?? 0;
    HR += r.HR ?? 0;
    BB += rBb;
    if (typeof r.OPS === 'number' && Number.isFinite(r.OPS) && rPa > 0) {
      weightedOpsNum += r.OPS * rPa;
      weightedOpsDen += rPa;
    }
  }
  if (ER === 0 && weightedEraNum > 0) ER = weightedEraNum;
  let ops: number | null = null;
  if (AB > 0 && H >= 0 && (B2 > 0 || B3 > 0 || HR > 0 || weightedOpsDen === 0)) {
    const tb = H + B2 + 2 * B3 + 3 * HR;
    const obp = (H + BB) / Math.max(1, AB + BB);
    const slg = tb / Math.max(1, AB);
    ops = obp + slg;
  }
  if (weightedOpsDen > 0) {
    ops = weightedOpsNum / weightedOpsDen;
  }
  return { season: latestSeason, gap, outs, ER, SO, W, SV, HLD, PA, AB, H, B2, B3, HR, BB, OPS: ops };
}

export function computeSangmuScreening(
  p: Player,
  options?: { currentSeason?: number }
): SangmuScreening {
  const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const talent = clampN(44 + (p.ability * 0.72 + p.potential * 0.28 - 65) * 1.15, 25, 86);
  const fs = p.futuresStats;
  const firstTeamParts: { perf: number; weight: number }[] = [];
  const futuresParts: { perf: number; weight: number }[] = [];
  const notes: string[] = [];

  const scoreFirstTeamPitcher = (
    outs: number,
    er: number,
    so: number,
    w: number,
    sv: number,
    hld: number
  ) => {
    const ip = outs / 3;
    const era = (er * 27) / outs;
    const k9Bonus = so > 0 && ip > 0 ? clampN(((so * 9) / ip - 6.5) * 0.08, -0.3, 0.5) : 0;
    const estWar = ((5.55 - era) * (ip / 9)) / 9.5 + k9Bonus * Math.min(1, ip / 40);
    const volFactor = clampN((6.3 - era) / 1.8, 0, 1);
    const ipVolumeBonus = Math.min(12, (ip / 150) * 12) * volFactor;
    const warBonus = clampN(estWar * 4.2, -8, 18);
    const leverageBonus = Math.min(4, w * 0.2 + sv * 0.22 + hld * 0.2);
    const perf = clampN(60 + (4.55 - era) * 5.8 + ipVolumeBonus + warBonus + leverageBonus, 24, 98);
    // 소표본(예: 6이닝)은 낮은 가중치, 풀타임(50~150이닝+)은 확실한 1군 가중치 부여
    const weight = ip < 30 ? clampN((ip / 45) * 0.8, 0.08, 0.65) : clampN(0.35 + ip / 75, 0.65, 1.6);
    return { perf, weight, era, estWar };
  };

  const scoreFirstTeamBatter = (pa: number, ops: number) => {
    const estWar = (ops - 0.62) * (pa / 600) * 18.5;
    const volFactor = clampN((ops - 0.56) / 0.16, 0, 1);
    const paVolumeBonus = Math.min(12, (pa / 450) * 12) * volFactor;
    const warBonus = clampN(estWar * 4.2, -8, 18);
    const perf = clampN(60 + (ops - 0.72) * 85 + paVolumeBonus + warBonus, 24, 98);
    const weight = pa < 100 ? clampN((pa / 140) * 0.8, 0.1, 0.65) : clampN(0.35 + pa / 260, 0.65, 1.6);
    return { perf, weight, estWar };
  };

  const prior1st = getLatestPriorFirstTeamRecordForSangmu(p, options?.currentSeason);

  if (p.role === '투수') {
    const s1 = getPlayerSeasonPitcherStats(p);
    const outs1 = s1?.outs ?? 0;
    if (s1 && outs1 >= 9) {
      const r = scoreFirstTeamPitcher(outs1, s1.ER ?? 0, s1.SO ?? 0, s1.W ?? 0, s1.SV ?? 0, s1.HLD ?? 0);
      firstTeamParts.push({ perf: r.perf, weight: r.weight });
      const warTxt = outs1 >= 60 ? ` WAR~${r.estWar.toFixed(1)}` : '';
      notes.push(`1군 ${formatIP(outs1)}이닝 ERA ${r.era.toFixed(2)}${warTxt}`);
    }
    // 2차 선발(5월) 등 당해 1군 표본이 부족하거나 없을 때 직전 시즌 1군 기록 반영 (전전 시즌은 감쇠)
    const curCoverage = Math.min(1, outs1 / 180);
    if (prior1st && prior1st.outs >= 9 && curCoverage < 0.95) {
      const r = scoreFirstTeamPitcher(
        prior1st.outs,
        prior1st.ER,
        prior1st.SO,
        prior1st.W,
        prior1st.SV,
        prior1st.HLD
      );
      const recencyFactor = prior1st.gap <= 1 ? 1.0 : 0.45;
      const priorNeed = 1 - curCoverage * 0.78;
      firstTeamParts.push({ perf: r.perf, weight: r.weight * recencyFactor * priorNeed });
      const seasonTag = `${prior1st.season} 1군`;
      notes.push(`${seasonTag} ${formatIP(prior1st.outs)}이닝 ERA ${r.era.toFixed(2)}`);
    }
    const outs2 = fs?.outs ?? 0;
    if (fs && outs2 >= 9) {
      const ip2 = outs2 / 3;
      const era2 = (fs.ER * 27) / outs2;
      const vol2 = Math.min(4.5, (ip2 / 80) * 4.5) * clampN((5.8 - era2) / 1.8, 0, 1);
      // 2군 성적은 1군 대비 리그 수준 차이를 명확히 반영(최대 64점)
      const perf2 = clampN(43 + (4.7 - era2) * 4.6 + vol2, 20, 64);
      futuresParts.push({ perf: perf2, weight: clampN(outs2 / 180, 0.12, 0.95) });
      notes.push(`2군 ${formatIP(outs2)}이닝 ERA ${era2.toFixed(2)}`);
    }
  } else {
    const s1 = getPlayerSeasonBatterStats(p);
    const pa1 = s1 ? (s1.AB ?? 0) + (s1.BB ?? 0) + (s1.HBP ?? 0) + (s1.SF ?? 0) : 0;
    if (s1 && pa1 >= 20) {
      const ops = calcOPS(s1) ?? 0;
      const r = scoreFirstTeamBatter(pa1, ops);
      firstTeamParts.push({ perf: r.perf, weight: r.weight });
      const warTxt = pa1 >= 150 ? ` WAR~${r.estWar.toFixed(1)}` : '';
      notes.push(`1군 ${pa1}타석 OPS ${ops.toFixed(3)}${warTxt}`);
    }
    const curCoverage = Math.min(1, pa1 / 180);
    if (prior1st && prior1st.PA >= 20 && prior1st.OPS !== null && curCoverage < 0.95) {
      const r = scoreFirstTeamBatter(prior1st.PA, prior1st.OPS);
      const recencyFactor = prior1st.gap <= 1 ? 1.0 : 0.45;
      const priorNeed = 1 - curCoverage * 0.78;
      firstTeamParts.push({ perf: r.perf, weight: r.weight * recencyFactor * priorNeed });
      notes.push(`${prior1st.season} 1군 ${prior1st.PA}타석 OPS ${prior1st.OPS.toFixed(3)}`);
    }
    if (fs && fs.AB >= 20) {
      const bb = fs.BB ?? 0;
      const pa2 = fs.AB + bb;
      const tb = fs.H + (fs.B2 ?? 0) + 2 * (fs.B3 ?? 0) + 3 * fs.HR;
      const ops2 = (fs.H + bb) / Math.max(1, pa2) + tb / Math.max(1, fs.AB);
      const vol2 = Math.min(4.5, (pa2 / 260) * 4.5) * clampN((ops2 - 0.62) / 0.16, 0, 1);
      const perf2 = clampN(43 + (ops2 - 0.76) * 58 + vol2, 20, 64);
      futuresParts.push({ perf: perf2, weight: clampN(pa2 / 260, 0.12, 0.95) });
      notes.push(`2군 ${fs.AB}타수 OPS ${ops2.toFixed(3)}`);
    }
  }

  const w1Sum = firstTeamParts.reduce((s, x) => s + x.weight, 0);
  const perf1Avg = w1Sum > 0 ? firstTeamParts.reduce((s, x) => s + x.perf * x.weight, 0) / w1Sum : null;
  const parts: { perf: number; weight: number }[] = [...firstTeamParts];
  for (const fp of futuresParts) {
    // 1군 주전급 실적(충분한 1군 표본)이 있는 선수의 점수를 2군 재활/출장 기록이 깎아내리지 않도록 가중치 조정
    if (perf1Avg !== null && w1Sum >= 0.75 && fp.perf < perf1Avg) {
      continue;
    }
    const scale = w1Sum > 0 ? Math.max(0.2, 1 - w1Sum * 0.65) : 1;
    parts.push({ perf: fp.perf, weight: fp.weight * scale });
  }

  const wSum = parts.reduce((s, x) => s + x.weight, 0);
  const perf = wSum > 0 ? parts.reduce((s, x) => s + x.perf * x.weight, 0) / wSum : talent;
  const sample = Math.min(1, wSum);
  // 1군 실적이 충분하면 성적 88% 반영, 2군 중심은 80% 반영, 표본이 적을수록 기량 평가 보완
  const perfShare = sample * (w1Sum >= 0.8 ? 0.88 : 0.8);
  const score = perf * perfShare + talent * (1 - perfShare);
  return {
    score: Number(score.toFixed(1)),
    summary: notes.length > 0 ? notes.join(' · ') : '출전 기록 부족 (기량 평가)',
  };
}

/** 상무 피닉스(국군체육부대) 현실 운영 기준 */
export const SANGMU_ROSTER_MIN = 25;
export const SANGMU_ROSTER_MAX = 35;
export const SANGMU_ROSTER_TARGET = 30;
export const SANGMU_ANNUAL_INTAKE_MIN = 15;
export const SANGMU_ANNUAL_INTAKE_MAX = 25;

/**
 * 상무 전체 선수단(25~35명)과 연간 신규 선발(15~25명 내외)을 함께 유지하기 위한 회차별 선발 정원 산출
 */
export function computeSangmuRoundTargetIntake(params: {
  currentSangmuCount: number;
  imminentDischargeCount: number;
  round: 1 | 2;
  firstRoundSelectedThisYear?: number | null;
}): number {
  const { currentSangmuCount, imminentDischargeCount, round, firstRoundSelectedThisYear } = params;
  const projectedCount = Math.max(0, currentSangmuCount - imminentDischargeCount);
  const desiredAnnual = Math.max(
    SANGMU_ANNUAL_INTAKE_MIN,
    Math.min(SANGMU_ANNUAL_INTAKE_MAX, Math.round(SANGMU_ROSTER_TARGET - projectedCount * 0.45))
  );

  if (round === 1) {
    const rawR1 = Math.ceil(desiredAnnual * 0.55); // 9~14명
    const maxSafe = Math.max(8, SANGMU_ROSTER_MAX - projectedCount);
    return Math.max(8, Math.min(14, Math.min(rawR1, maxSafe)));
  }

  // 2차 선발: 당해 1차 인원과 합쳐 연간 15~25명 유지 + 상무 전체 선수단 25~35명 유지
  if (typeof firstRoundSelectedThisYear === 'number' && firstRoundSelectedThisYear > 0) {
    const minForAnnual = Math.max(6, SANGMU_ANNUAL_INTAKE_MIN - firstRoundSelectedThisYear);
    const maxForAnnual = Math.max(minForAnnual, SANGMU_ANNUAL_INTAKE_MAX - firstRoundSelectedThisYear);
    const rosterNeed = SANGMU_ROSTER_TARGET - projectedCount;
    const roomToMax = Math.max(minForAnnual, SANGMU_ROSTER_MAX - projectedCount);
    return Math.max(minForAnnual, Math.min(maxForAnnual, Math.min(roomToMax, Math.max(minForAnnual, rosterNeed))));
  }

  // 1차 기록이 없는 첫 시즌(예: 2027년 5월 2차): 임박 전역자를 반영해 25~35명 중앙값(30명)에 맞춤
  const rawR2 = Math.max(7, desiredAnnual - Math.ceil(desiredAnnual * 0.55));
  const rosterNeed = Math.max(7, Math.min(13, SANGMU_ROSTER_TARGET - projectedCount));
  const roomToMax = Math.max(7, SANGMU_ROSTER_MAX - projectedCount);
  return Math.max(7, Math.min(13, Math.min(roomToMax, Math.round((rawR2 + rosterNeed) / 2))));
}

/**
 * 차기 상무 정기 선발 사전 지원 신청 / 취소 토글 (구단별 지원 인원 제한 없음)
 */
export function toggleSangmuApplication(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; applied: boolean } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) {
    throw new Error('상무 지원 대상 소속 선수를 찾을 수 없습니다.');
  }
  if (!canPlayerEnlistMilitary(p, { allowPlanned: true, maxAge: 27 })) {
    throw new Error(`${p.name} 선수는 상무 지원 요건(만 27세 이하 확인된 미필 국내 선수)을 충족하지 않습니다.`);
  }
  const roundInfo = getSangmuNextRoundInfo(next);
  if (roundInfo.applicationsClosed) {
    throw new Error(
      `${roundInfo.label} 상무 원서 접수가 ${roundInfo.applyDeadline}에 마감되어 심사 중입니다. ${roundInfo.enlistDate} 입대 이후 다음 1차 선발 지원을 받을 수 있습니다.`
    );
  }
  const current = new Set(next.sangmuApplicantIds ?? []);
  let applied = false;
  if (current.has(playerId)) {
    current.delete(playerId);
    applied = false;
  } else {
    current.add(playerId);
    applied = true;
  }
  next.sangmuApplicantIds = Array.from(current);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, applied };
}

/**
 * 매년 정례 상무 피닉스(국군체육부대) 선발 + 만 28세 이상 미필 강제 현역 입대 엔진
 * - 1단계: 만 28세 이상 병역 미해결(미필/입대 예정) 국내 선수는 예외 없이 강제 현역 입대 (특례·군필·면제·미확인 제외)
 * - 2단계: 매년 정례 상무 선발(연 2회 · 연간 신규 선발 15~25명 내외 · 구단별 지원/합격 인원 제한 없음)을 통해
 *          상무 피닉스 전체 선수단(25~35명)을 현실적으로 유지합니다.
 */
export function processMandatorySangmuEnlistments(
  next: CareerSave,
  rng: SeededRng,
  dateStr?: string,
  screeningById?: Map<string, SangmuScreening>,
  options?: { round?: 1 | 2 }
): string[] {
  ensureFranchiseState(next);
  // [패치 2026.12.16-21] 상무 연 2회 선발: 1차(시즌 종료 후 심사 → 3월 입대) · 2차(시즌 초 심사 → 5월 입대)
  const round: 1 | 2 = options?.round ?? 1;
  const enlistedUserLabels: string[] = [];
  const dStr = dateStr ?? (round === 2 ? `${next.season}-05-04` : `${next.season}-03-05`);
  const selectedReport: NonNullable<CareerSave['lastSangmuSelectionReport']>['selected'] = [];
  const forcedReport: NonNullable<CareerSave['lastSangmuSelectionReport']>['forcedActiveDuty'] = [];

  // 1단계: 만 28세 이상 병역 미해결 국내 선수 → 강제 현역 입대 (연 1회 · 1차 선발 시점)
  for (const p of round === 1 ? Object.values(next.players) : []) {
    if (isMandatoryActiveDutyOverdue(p)) {
      const res = enlistPlayerToActiveDutyInternal(next, p.id, dStr);
      if (res) {
        forcedReport.push({
          playerId: res.id,
          name: res.name,
          teamId: res.teamId,
          position: res.position,
          age: res.age,
        });
        if (res.teamId === next.playerTeamId) {
          enlistedUserLabels.push(`${res.name}(${res.age}세·현역)`);
        }
      }
    }
  }

  // 2단계: 매년 정례 상무 피닉스 선발 (만 27세 이하 미필/입대 예정 대상 · 연간 신규 15~25명 · 전체 선수단 25~35명 · 구단별 지원/합격 제한 없음)
  const enlistYearForReturn = Number(dStr.slice(0, 4)) || next.season;
  // 2차(5월) 입대자는 1년 6개월 뒤 11월 전역 → 다다음 시즌 개막 때 원소속팀 복귀
  const roundReturn =
    round === 2
      ? { returnSeason: enlistYearForReturn + 2, returnRound: 0, dischargeDate: `${enlistYearForReturn + 1}-11-03` }
      : undefined;
  const addSelected = (p: Player, isAutoMandatory: boolean) => {
    const res = enlistPlayerToSangmuInternal(next, p.id, isAutoMandatory, dStr, roundReturn);
    if (!res) return false;
    selectedReport.push({
      playerId: res.id,
      name: res.name,
      teamId: res.teamId,
      position: res.position,
      age: res.age,
      ability: res.ability,
    });
    if (res.teamId === next.playerTeamId) {
      enlistedUserLabels.push(`${res.name}(${res.age}세·상무)`);
    }
    return true;
  };

  // (2-A) '입대 예정' 확정자 우선 상무 합격 (1차 선발)
  for (const p of round === 1 ? Object.values(next.players) : []) {
    if (p.militaryStatus === '입대 예정' && canPlayerEnlistMilitary(p, { allowPlanned: true, maxAge: 27 })) {
      addSelected(p, true);
    }
  }

  // (2-B) 상무 정기 선발: 지원자만 대상 (사용자 구단 사전 지원자 + AI 구단 지원자)
  //       당해·직전 시즌 1군·2군 성적 중심 심사 점수로 선발 (불합격자는 미필 유지 · 이듬해 재지원 가능 · 만 28세 도달 시 현역)
  const screen = (p: Player): SangmuScreening =>
    screeningById?.get(p.id) ?? computeSangmuScreening(p, { currentSeason: next.season });
  const applicantIds = new Set<string>();
  for (const id of next.sangmuApplicantIds ?? []) {
    const p = next.players[id];
    if (p && p.teamId === next.playerTeamId && canPlayerEnlistMilitary(p, { allowPlanned: true, maxAge: 27 })) {
      applicantIds.add(p.id);
    }
  }
  // AI 구단 지원 성향: 만 27세 마감자는 반드시 지원, 25~26세·2군/육성 유망주 적극 지원, 20~24세 1군 핵심 주전은 지원 보류
  const aiByTeam = new Map<TeamId, { p: Player; pref: number }[]>();
  for (const p of Object.values(next.players)) {
    if (p.teamId === next.playerTeamId) continue;
    if (!canPlayerEnlistMilitary(p, { allowPlanned: false, maxAge: 27 })) continue;
    if (p.age < 20) continue;
    const isAiFirstStar = p.rosterTier === '1군' && p.ability >= 78 && p.age <= 24;
    if (isAiFirstStar) continue;
    const ageUrgency = p.age >= 27 ? 40 : p.age === 26 ? 26 : p.age === 25 ? 16 : p.age >= 22 ? 8 : 3;
    const futuresPref = p.rosterTier === '2군' || p.rosterTier === '육성' ? 10 : 0;
    const pref = ageUrgency + futuresPref + (p.potential - 65) * 0.3 + rng.next() * 8;
    const list = aiByTeam.get(p.teamId) ?? [];
    list.push({ p, pref });
    aiByTeam.set(p.teamId, list);
  }
  for (const list of aiByTeam.values()) {
    list.sort((a, b) => b.pref - a.pref);
    // 구단별 지원 인원 제한 없음: 지원 의사 기준 충족 선수 전원 지원
    for (const item of list) {
      if (item.p.age >= 27 || item.pref >= 22) applicantIds.add(item.p.id);
    }
  }
  next.sangmuApplicantIds = [];

  const servingSangmu = Object.values(next.players).filter(
    (p) => isMilitaryServing(p.militaryStatus) && p.militaryServiceBranch !== '현역'
  );
  const currentSangmuCount = servingSangmu.length;
  const enlistYear = Number(dStr.slice(0, 4)) || next.season;
  // 입대 직후(60일 내외) 전역 예정 인원을 감안해 상무 선수단이 25~35명 범위를 유지하도록 정원 산출
  const imminentDischargeCount = servingSangmu.filter(
    (p) =>
      (p.militaryReturnSeason ?? enlistYear + 2) < enlistYear ||
      ((p.militaryReturnSeason ?? enlistYear + 2) === enlistYear &&
        (p.militaryReturnRound ?? 0) <= (round === 2 ? 85 : 30))
  ).length;
  const prevReport = next.lastSangmuSelectionReport;
  const firstRoundSelectedThisYear =
    round === 2 &&
    prevReport &&
    prevReport.round === 1 &&
    (Number(String(prevReport.date ?? '').slice(0, 4)) === enlistYear || prevReport.season === enlistYear)
      ? prevReport.selected.length
      : null;
  const targetAnnualIntake = computeSangmuRoundTargetIntake({
    currentSangmuCount,
    imminentDischargeCount,
    round,
    firstRoundSelectedThisYear,
  });

  const ranked = Array.from(applicantIds)
    .map((id) => next.players[id])
    .filter((p): p is Player => Boolean(p))
    .map((p) => {
      const sc = screen(p);
      // 마지막 지원 기회(만 27세) 소폭 가점 + 소폭 심사 편차
      return { p, sc, rankScore: sc.score + (p.age >= 27 ? 3 : 0) + rng.next() * 2.0 };
    })
    .sort((a, b) => b.rankScore - a.rankScore);

  let pitchersPicked = selectedReport.filter((s) => ['SP', 'RP', 'CL'].includes(s.position)).length;
  let battersPicked = selectedReport.length - pitchersPicked;
  const maxPitchers = Math.ceil(targetAnnualIntake * 0.56);
  const maxBatters = Math.ceil(targetAnnualIntake * 0.56);
  const rejectedUser: string[] = [];
  const passedUser: string[] = [];

  // [패치 2026.12.16-20] 실제 국군체육부대 선발처럼 단계별 심사: 1차 서류전형(최종 인원의 약 1.75배) → 2차 체력검정 → 최종 합격 → 입대
  const stages: NonNullable<NonNullable<CareerSave['lastSangmuSelectionReport']>['stages']> =
    round === 2
      ? [
          { key: 'apply', label: '원서 접수 마감', date: `${enlistYear}-04-05` },
          { key: 'document', label: '1차 서류전형 합격 발표', date: `${enlistYear}-04-12` },
          { key: 'fitness', label: '2차 체력검정', date: `${enlistYear}-04-19` },
          { key: 'final', label: '최종 합격자 발표', date: `${enlistYear}-04-26` },
          { key: 'enlist', label: '입대 (훈련소 입소)', date: dStr },
        ]
      : [
          { key: 'apply', label: '원서 접수 마감', date: `${enlistYear - 1}-11-14` },
          { key: 'document', label: '1차 서류전형 합격 발표', date: `${enlistYear - 1}-11-28` },
          { key: 'fitness', label: '2차 체력검정', date: `${enlistYear - 1}-12-05` },
          { key: 'final', label: '최종 합격자 발표', date: `${enlistYear - 1}-12-12` },
          { key: 'enlist', label: '입대 (훈련소 입소)', date: dStr },
        ];
  const roundLabel = `${enlistYear}년 ${round}차`;
  const documentPassCount = Math.max(0, Math.ceil(targetAnnualIntake * 1.75) - selectedReport.length);
  const applicantResults: NonNullable<NonNullable<CareerSave['lastSangmuSelectionReport']>['applicants']> = [];
  const pushApplicantResult = (
    item: { p: Player; sc: SangmuScreening },
    result: NonNullable<NonNullable<CareerSave['lastSangmuSelectionReport']>['applicants']>[number]['result'],
    reason?: string
  ) => {
    applicantResults.push({
      playerId: item.p.id,
      name: item.p.name,
      teamId: item.p.teamId,
      position: item.p.position,
      age: item.p.age,
      score: item.sc.score,
      summary: item.sc.summary,
      result,
      reason,
    });
  };

  for (const [rankIdx, item] of ranked.entries()) {
    const isUser = item.p.teamId === next.playerTeamId;
    // 1차 서류전형 탈락
    if (rankIdx >= documentPassCount) {
      pushApplicantResult(item, '서류 탈락', `서류 심사 순위 ${rankIdx + 1}위 (합격선 ${documentPassCount}위)`);
      if (isUser) rejectedUser.push(`${item.p.name}(서류 탈락 · ${item.sc.score.toFixed(1)}점 · ${item.sc.summary})`);
      continue;
    }
    // 2차 체력검정: 장기 부상 재활 중이면 검정 불참·불합격, 건강한 1군 검증 자원은 체력검정 통과 보장
    const injuryDays = item.p.injury?.daysRemaining ?? 0;
    const isProvenRegular = item.sc.score >= 70 || item.p.ability >= 74;
    const fitnessFail =
      injuryDays > 21
        ? '부상 재활 중 체력검정 불참'
        : !isProvenRegular && item.sc.score < 62 && rng.next() < 0.03
          ? '체력검정 기준 미달'
          : null;
    if (fitnessFail) {
      pushApplicantResult(item, '체력검정 불합격', fitnessFail);
      if (isUser) rejectedUser.push(`${item.p.name}(체력검정 불합격 · ${fitnessFail})`);
      continue;
    }
    let picked = false;
    let finalFailReason = `최종 선발 정원(${targetAnnualIntake}명) 마감 · 심사 점수 순위 밀림`;
    if (selectedReport.length < targetAnnualIntake) {
      const isPitcher = item.p.role === '투수';
      const roleFull =
        (isPitcher && pitchersPicked >= maxPitchers && battersPicked < maxBatters - 2) ||
        (!isPitcher && battersPicked >= maxBatters && pitchersPicked < maxPitchers - 2);
      // 구단별 합격 인원 제한 없음 — 순수 심사 점수 및 투타 균형 기준 선발
      if (!roleFull && addSelected(item.p, false)) {
        picked = true;
        if (isPitcher) pitchersPicked += 1;
        else battersPicked += 1;
      } else {
        finalFailReason = roleFull
          ? `${isPitcher ? '투수' : '야수'} 포지션 정원 마감`
          : '입대 요건 미충족';
      }
    }
    pushApplicantResult(item, picked ? '최종 합격' : '최종 불합격', picked ? undefined : finalFailReason);
    if (isUser) {
      (picked ? passedUser : rejectedUser).push(
        picked
          ? `${item.p.name}(${item.sc.score.toFixed(1)}점 · ${item.sc.summary})`
          : `${item.p.name}(최종 불합격 · ${item.sc.score.toFixed(1)}점 · ${item.sc.summary})`
      );
    }
  }

  const finalDate = stages.find((s) => s.key === 'final')!.date;
  const documentDate = stages.find((s) => s.key === 'document')!.date;
  const userApplicants = applicantResults.filter((a) => a.teamId === next.playerTeamId);
  if (userApplicants.length > 0) {
    const docPassedUser = userApplicants.filter((a) => a.result !== '서류 탈락');
    pushNews(next, {
      date: documentDate,
      category: '국제·병역',
      headline: `[${roundLabel} 상무 서류전형] ${KBO_TEAMS[next.playerTeamId].shortName} 지원자 ${userApplicants.length}명 중 ${docPassedUser.length}명 서류 합격`,
      body: `국군체육부대 야구 선수 1차 서류전형 결과 전 구단 ${Math.min(documentPassCount, ranked.length)}명이 합격했습니다. ${
        docPassedUser.length > 0 ? `우리 구단 합격: ${docPassedUser.map((a) => a.name).join(', ')} — 2차 체력검정(${stages.find((s) => s.key === 'fitness')!.date})을 거쳐 최종 합격이 결정됩니다.` : '우리 구단 지원자는 서류전형을 통과하지 못했습니다.'
      }`,
      teamId: next.playerTeamId,
    });
  }
  if (passedUser.length > 0 || rejectedUser.length > 0) {
    pushNews(next, {
      date: finalDate,
      category: '국제·병역',
      headline: `[${roundLabel} 상무 최종 합격 발표] ${KBO_TEAMS[next.playerTeamId].shortName} 지원자 ${passedUser.length + rejectedUser.length}명 중 ${passedUser.length}명 최종 합격`,
      body: `${passedUser.length > 0 ? `최종 합격: ${passedUser.join(', ')} — ${dStr} 훈련소 입소 후 상무 피닉스에 합류합니다. ` : ''}${
        rejectedUser.length > 0
          ? `불합격: ${rejectedUser.join(', ')} — 미필 상태로 잔류하며 다음 정기 선발에 재지원할 수 있습니다 (만 28세 도달 시 현역 입대).`
          : ''
      }`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
  }
  next.lastSangmuSelectionReport = {
    season: next.season,
    date: dStr,
    selected: selectedReport,
    forcedActiveDuty: forcedReport,
    stages,
    applicants: applicantResults,
    documentPassCount: Math.min(documentPassCount, ranked.length),
    round,
  };

  if (selectedReport.length > 0 || forcedReport.length > 0) {
    const previewNames = selectedReport
      .slice(0, 6)
      .map((s) => `${KBO_TEAMS[s.teamId].shortName} ${s.name}(${s.position})`)
      .join(', ');
    const forcedText =
      forcedReport.length > 0
        ? ` / 만 28세 강제 현역 입대 ${forcedReport.length}명(${forcedReport
            .slice(0, 3)
            .map((f) => `${KBO_TEAMS[f.teamId].shortName} ${f.name}`)
            .join(', ')})`
        : '';
    pushNews(next, {
      date: dStr,
      category: '국제·병역',
      headline: `[${roundLabel} 상무 피닉스 선발 확정] 총 ${selectedReport.length}명 합격${forcedReport.length > 0 ? ` · 만 28세 현역 입대 ${forcedReport.length}명` : ''}`,
      body: `${roundLabel} 국군체육부대(상무 피닉스) 선발 결과 총 ${selectedReport.length}명이 최종 합격했습니다 (${previewNames}${selectedReport.length > 6 ? ` 외 ${selectedReport.length - 6}명` : ''}).${forcedText}`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
  }

  return enlistedUserLabels;
}

export function processSangmuDischarges(
  next: CareerSave,
  rng: SeededRng,
  dateStr?: string
): string[] {
  ensureFranchiseState(next);
  const discharged: string[] = [];
  const dStr = dateStr ?? `${next.season}-03-02`;

  for (const p of Object.values(next.players)) {
    if (!isMilitaryServing(p.militaryStatus)) continue;
    const retSeason = p.militaryReturnSeason ?? 9999;
    const retRound = p.militaryReturnRound ?? 0;
    const isDue =
      next.season > retSeason || (next.season === retSeason && next.gamesPlayed >= retRound);

    if (isDue) {
      const wasActiveDuty = p.militaryServiceBranch === '현역';
      const rawGain = wasActiveDuty ? rng.int(-1, 0) : rng.int(2, 4);
      const prevOvr = p.ability;
      const nextPotTarget = wasActiveDuty
        ? p.potential
        : Math.min(99, Math.max(p.potential, Math.min(p.potential + 1, prevOvr + rawGain)));
      const potDelta = Math.max(0, nextPotTarget - p.potential);
      const nextOvrTarget = wasActiveDuty
        ? Math.max(45, prevOvr + rawGain)
        : Math.min(99, Math.min(nextPotTarget, prevOvr + rawGain));
      const ovrDelta = nextOvrTarget - prevOvr;
      p.militaryStatus = '군필';
      p.militaryServiceBranch = undefined;
      p.militaryChangedInGame = true;
      p.militaryNote = wasActiveDuty
        ? `${next.season}시즌 현역 전역 복귀 (군필)`
        : `${next.season}시즌 상무 전역 복귀 (군필)`;
      p.militaryEnlistDate = undefined;
      p.militaryDischargeDate = undefined;
      p.militaryEnlistedSeason = undefined;
      p.militaryEnlistedRound = undefined;
      p.militaryReturnSeason = undefined;
      p.militaryReturnRound = undefined;
      p.rosterTier = '2군';
      // 전역 복귀 시 발효 도래한 유효 예약 비FA 다년계약 우선 활성화, 미보유·만료 선수는 단년 복구
      const dpExt = p.contract?.pendingExtension;
      const dpExtEnd = dpExt
        ? Math.max(dpExt.endSeason, dpExt.startSeason + Math.max(1, dpExt.years) - 1)
        : 0;
      if (dpExt && dpExt.startSeason <= next.season && dpExtEnd >= next.season) {
        p.contract = {
          ...p.contract,
          status: '확정',
          currency: 'KRW',
          years: dpExt.years,
          yearsRemaining: Math.max(1, dpExtEnd - next.season + 1),
          annualSalary: dpExt.annualSalary,
          signingBonus: dpExt.signingBonus ?? 0,
          totalValue: dpExt.totalValue,
          startSeason: dpExt.startSeason,
          endSeason: dpExtEnd,
          isFAEligible: false,
          faGrade: null,
          optionType: '없음',
          optionYearSalary: undefined,
          incentiveTarget: dpExt.incentiveTarget,
          incentiveTotalBillion: dpExt.incentiveTotalBillion,
          incentiveBonusBillion: dpExt.incentiveBonusBillion,
          incentivePaid: false,
          optionBonusPaidBillion: 0,
          note: dpExt.note,
          pendingExtension: undefined,
        };
        p.previousAnnualSalary = dpExt.annualSalary;
        p.salaryNegotiationStatus = '협상완료';
        p.demandedSalaryBillion = undefined;
      } else {
        const preservedFutureExt =
          dpExt && dpExt.startSeason > next.season ? dpExt : undefined;
        if (dpExt && dpExtEnd < next.season && p.contract) {
          p.contract.pendingExtension = undefined;
        }
        if (!p.contract || p.contract.status === '만료' || (p.contract.yearsRemaining ?? 0) <= 0) {
          const minSal = next.season >= 2027 ? 0.33 : 0.3;
          const restoredSal = Number(Math.max(minSal, p.contract?.annualSalary || minSal).toFixed(2));
          p.contract = {
            ...(p.contract ?? { currency: 'KRW' as const }),
            status: '확정',
            currency: 'KRW',
            years: 1,
            yearsRemaining: 1,
            startSeason: next.season,
            endSeason: next.season,
            annualSalary: restoredSal,
            signingBonus: 0,
            totalValue: restoredSal,
            isFAEligible: false,
            faGrade: null,
            optionType: '없음',
            optionYearSalary: undefined,
            incentiveTarget: undefined,
            incentiveTotalBillion: undefined,
            incentiveBonusBillion: undefined,
            incentivePaid: false,
            optionBonusPaidBillion: 0,
            pendingExtension: preservedFutureExt,
            note: `${next.season} 상무 전역 복귀 계약 확정`,
          };
          p.previousAnnualSalary = restoredSal;
        } else if (p.contract.endSeason !== undefined && p.contract.endSeason < next.season) {
          const rem = Math.max(1, p.contract.yearsRemaining ?? 1);
          p.contract.startSeason = next.season;
          p.contract.endSeason = next.season + rem - 1;
        }
      }
      // 육성 입대자(100번대) 또는 미배정 전역자에게 정식 2자리 등번호(0~99) 배정 보장
      const retiredNums = getTeamRetiredNumbers(next, p.teamId);
      if (p.uniformNumber === undefined || p.uniformNumber >= 100) {
        p.uniformNumber = allocateTeamUniformNumber(next.players, p.teamId, false, undefined, retiredNums);
      } else {
        ensurePlayerUniformNumberUniqueInPlace(next.players, p, retiredNums);
      }
      // 전역 합류로 정식선수 68명을 넘긴 AI 구단은 2군 최하위 국내 선수를 육성선수로 전환 (사용자 구단은 단장이 직접 정리)
      if (p.teamId !== next.playerTeamId) {
        const official = Object.values(next.players).filter(
          (x) =>
            x.teamId === p.teamId &&
            (x.rosterTier === '1군' || x.rosterTier === '2군') &&
            !isMilitaryServing(x.militaryStatus)
        );
        const surplus = official
          .filter((x) => x.rosterTier === '2군' && x.category === '국내' && x.id !== p.id)
          .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4))
          .slice(0, Math.max(0, official.length - 68));
        for (const x of surplus) {
          x.rosterTier = '육성';
          x.gameDayActive = false;
          x.uniformNumber = allocateTeamUniformNumber(next.players, x.teamId, true, undefined, retiredNums);
        }
      }
      if (ovrDelta !== 0 || potDelta > 0) {
        evolvePlayerOotpSubRatingsInPlace({
          player: p,
          season: next.season,
          date: dStr,
          ovrDelta,
          potDelta,
          reason: wasActiveDuty ? '현역 복무 실전 공백 조정' : '상무 전역 복귀 성장',
          rng,
        });
      }
      const gain = p.ability - prevOvr;
      p.morale = '만족';
      if (p.teamId === next.playerTeamId) {
        discharged.push(`${p.name}(${gain >= 0 ? `+${gain}` : gain})`);
        pushNews(next, {
          date: dStr,
          category: '국제·병역',
          headline: wasActiveDuty
            ? `[현역 전역 복귀] ${p.name}, 병역 마치고 원소속팀 ${KBO_TEAMS[p.teamId].shortName} 복귀 (능력치 ${gain >= 0 ? `+${gain}` : gain})`
            : `[상무 전역 복귀] ${p.name}, 병역 마치고 원소속팀 ${KBO_TEAMS[p.teamId].shortName} 복귀 (능력치 +${Math.max(0, gain)})`,
          body: wasActiveDuty
            ? `현역 병역 의무를 마친 ${p.name} 선수가 군필 신분으로 원소속팀 ${KBO_TEAMS[p.teamId].name}에 복귀했습니다 (현재 능력치 ${p.ability}).`
            : `북부리그 상무 피닉스에서 실전 경험을 쌓은 ${p.name} 선수가 군필 신분으로 원소속팀 ${KBO_TEAMS[p.teamId].name}에 복귀했습니다 (현재 능력치 ${p.ability}).`,
          teamId: p.teamId,
          isHighlight: true,
        });
      } else if (p.ability >= 68) {
        pushNews(next, {
          date: dStr,
          category: '국제·병역',
          headline: `[상무 전역 복귀] ${KBO_TEAMS[p.teamId].shortName} ${p.name}(${p.position}), 상무 복무 마치고 원소속팀 복귀`,
          body: `상무 피닉스에서 활약한 ${p.name} 선수가 병역을 마치고 원소속 구단 ${KBO_TEAMS[p.teamId].name}으로 복귀했습니다 (능력치 ${p.ability}).`,
          teamId: p.teamId,
        });
      }
    }
  }
  return discharged;
}

/**
 * 국가대표 현실 국제대회 일정 및 자동 차출 시스템 (#5)
 * - 2026: 3월 WBC + 9월 아시안게임(U-25, 우승 시 병역특례)
 * - 2027: 11월 WBSC 프리미어12
 * - 2028: 7월 LA 하계 올림픽 (메달 시 병역특례)
 * - 2029: 11월 APBC 아시아 프로야구 챔피언십 (U-25)
 * 이후 4년 주기로 현실 일정 순환
 */
export interface NationalTournamentScheduleItem {
  key: string;
  season: number;
  monthLabel: string;
  tournamentName: string;
  triggerRound: number;
  dateStr: string;
  ageLimit?: number;
  grantsMilitaryExemptionOnGold: boolean;
  grantsMilitaryExemptionOnMedal: boolean;
  description: string;
}

/**
 * @param totalRegularGames 정규시즌 경기 수. 11구단 창단 모드(140경기)에서도 시즌 종료 시점 대회가 열리도록 소집 시점을 맞춤
 */
export function getScheduledNationalTournamentsForSeason(
  season: number,
  totalRegularGames = 144
): NationalTournamentScheduleItem[] {
  return getNationalTournamentBaseSchedule(season).map((spec) => ({
    ...spec,
    triggerRound: Math.min(spec.triggerRound, totalRegularGames),
  }));
}

function getNationalTournamentBaseSchedule(season: number): NationalTournamentScheduleItem[] {
  const mod = (((season - 2026) % 4) + 4) % 4;
  if (mod === 0) {
    return [
      {
        key: `${season}-WBC`,
        season,
        monthLabel: `${season}년 3월`,
        tournamentName: `${season} WBC (월드 베이스볼 클래식)`,
        triggerRound: 12,
        dateStr: `${season}-03-20`,
        grantsMilitaryExemptionOnGold: false,
        grantsMilitaryExemptionOnMedal: false,
        description: '최정예 30인 프로 대표팀 자동 차출 (선발 6 · 불펜 9 · 포수 3 · 내야 7 · 외야 5) · 세계 최강 국가 대항전',
      },
      {
        key: `${season}-AG`,
        season,
        monthLabel: `${season}년 9월`,
        tournamentName: `${season} 아시안게임 야구 대표팀 (U-25)`,
        triggerRound: 120,
        dateStr: `${season}-09-22`,
        ageLimit: 25,
        grantsMilitaryExemptionOnGold: true,
        grantsMilitaryExemptionOnMedal: false,
        description: '24인 대표팀 (선발 5 · 불펜 7 · 포수 2 · 내야 6 · 외야 4 · 구단당 최대 3명 · 와일드카드 최대 3명) · 금메달 시 병역 특례',
      },
    ];
  }
  if (mod === 1) {
    return [
      {
        key: `${season}-P12`,
        season,
        monthLabel: `${season}년 11월`,
        tournamentName: `${season} WBSC 프리미어12`,
        triggerRound: 144,
        dateStr: `${season}-11-12`,
        grantsMilitaryExemptionOnGold: false,
        grantsMilitaryExemptionOnMedal: false,
        description: '28인 최정예 대표팀 (선발 6 · 불펜 8 · 포수 2 · 내야 7 · 외야 5) · 정규시즌 종료 시점 자동 차출',
      },
    ];
  }
  if (mod === 2) {
    return [
      {
        key: `${season}-OLY`,
        season,
        monthLabel: `${season}년 7월`,
        tournamentName: `${season} 하계 올림픽 야구 대표팀`,
        triggerRound: 84,
        dateStr: `${season}-07-24`,
        grantsMilitaryExemptionOnGold: true,
        grantsMilitaryExemptionOnMedal: true,
        description: '24인 대표팀 (선발 5 · 불펜 7 · 포수 2 · 내야 6 · 외야 4 · 미필 중심 + 소수 에이스 와일드카드) · 동메달 이상 병역 특례',
      },
    ];
  }
  return [
    {
      key: `${season}-APBC`,
      season,
      monthLabel: `${season}년 11월`,
      tournamentName: `${season} APBC (아시아 프로야구 챔피언십 U-25)`,
      triggerRound: 144,
      dateStr: `${season}-11-14`,
      ageLimit: 25,
      grantsMilitaryExemptionOnGold: false,
      grantsMilitaryExemptionOnMedal: false,
      description: '28인 유망주 대표팀 (선발 6 · 불펜 8 · 포수 2 · 내야 7 · 외야 5 · 만 25세 이하) 자동 차출',
    },
  ];
}

function isConfirmedUnfulfilledMilitary(player: Pick<Player, 'militaryStatus'>): boolean {
  return player.militaryStatus === '미필' || player.militaryStatus === '입대 예정';
}

function isPriorityMilitaryExemptionCandidate(
  player: Pick<Player, 'militaryStatus' | 'militaryServiceBranch' | 'age'>
): boolean {
  if (isConfirmedUnfulfilledMilitary(player) || isSangmuServing(player)) return true;
  if (
    !isMilitaryResolved(player.militaryStatus) &&
    !isMilitaryServing(player.militaryStatus) &&
    player.age <= 27
  ) {
    return true;
  }
  return false;
}

export interface NationalTeamRosterQuota {
  total: number;
  startingPitchers: number;
  reliefPitchers: number;
  catchers: number;
  infield1B: number;
  infield2B: number;
  infield3B: number;
  infieldSS: number;
  infieldFlex: number;
  outfieldLF: number;
  outfieldCF: number;
  outfieldRF: number;
  outfieldFlex: number;
  maxPerClub: number;
  summaryLabel: string;
}

/**
 * 국제대회별 실제 공식 국가대표 엔트리 포지션 정원 반환
 * - WBC: 30인 (투수 15: 선발6+불펜9 · 포수 3 · 내야 7 · 외야 5)
 * - 프리미어12 / APBC: 28인 (투수 14: 선발6+불펜8 · 포수 2 · 내야 7 · 외야 5)
 * - 올림픽 / 아시안게임: 24인 (투수 12: 선발5+불펜7 · 포수 2 · 내야 6 · 외야 4 · 아시안게임 구단당 3명 권장)
 */
export function getNationalTeamRosterQuota(
  spec: Pick<NationalTournamentScheduleItem, 'key' | 'grantsMilitaryExemptionOnGold' | 'grantsMilitaryExemptionOnMedal'>
): NationalTeamRosterQuota {
  const isWbc = spec.key.includes('WBC');
  const isAsianGames = spec.grantsMilitaryExemptionOnGold && !spec.grantsMilitaryExemptionOnMedal;
  const isOlympics = spec.grantsMilitaryExemptionOnMedal;

  if (isWbc) {
    return {
      total: 30,
      startingPitchers: 6,
      reliefPitchers: 9,
      catchers: 3,
      infield1B: 1,
      infield2B: 1,
      infield3B: 2,
      infieldSS: 2,
      infieldFlex: 1,
      outfieldLF: 1,
      outfieldCF: 2,
      outfieldRF: 1,
      outfieldFlex: 1,
      maxPerClub: 5,
      summaryLabel: '총 30명 — 선발 6 · 불펜 9 · 포수 3 · 내야 7 · 외야 5',
    };
  }
  if (isAsianGames || isOlympics) {
    return {
      total: 24,
      startingPitchers: 5,
      reliefPitchers: 7,
      catchers: 2,
      infield1B: 1,
      infield2B: 1,
      infield3B: 1,
      infieldSS: 2,
      infieldFlex: 1,
      outfieldLF: 1,
      outfieldCF: 1,
      outfieldRF: 1,
      outfieldFlex: 1,
      maxPerClub: isAsianGames ? 3 : 4,
      summaryLabel: `총 24명 — 선발 5 · 불펜 7 · 포수 2 · 내야 6 · 외야 4${isAsianGames ? ' (구단당 최대 3명 권장)' : ''}`,
    };
  }
  return {
    total: 28,
    startingPitchers: 6,
    reliefPitchers: 8,
    catchers: 2,
    infield1B: 1,
    infield2B: 1,
    infield3B: 2,
    infieldSS: 2,
    infieldFlex: 1,
    outfieldLF: 1,
    outfieldCF: 2,
    outfieldRF: 1,
    outfieldFlex: 1,
    maxPerClub: 5,
    summaryLabel: '총 28명 — 선발 6 · 불펜 8 · 포수 2 · 내야 7 · 외야 5',
  };
}

interface NationalTeamPickedSlot {
  player: Player;
  rosterGroup: NationalTeamRosterGroup;
  isWildcard: boolean;
  fromSangmu: boolean;
}

const NT_INFIELD_POSITIONS: ReadonlySet<Position> = new Set(['1B', '2B', '3B', 'SS']);
const NT_INFIELD_OR_DH: ReadonlySet<Position> = new Set(['1B', '2B', '3B', 'SS', 'DH']);
const NT_OUTFIELD_POSITIONS: ReadonlySet<Position> = new Set(['LF', 'CF', 'RF']);

function computeNationalTeamSelectionScore(
  p: Player,
  prioritizeUnfulfilledMilitary: boolean
): number {
  // 능력치를 중심으로 평가하고 일시적 컨디션은 작게 반영
  let score = p.ability * 1.5 + p.form * 0.8;
  // 당해 시즌 1군 실전 성적 반영 (표본 충족 시 최대 ±4점)
  if (p.role === '타자') {
    const bs = getPlayerSeasonBatterStats(p);
    if (bs && (bs.PA ?? 0) >= 40) {
      const ab = Math.max(1, bs.AB ?? 0);
      const pa = Math.max(1, bs.PA ?? ab);
      const obp = ((bs.H ?? 0) + (bs.BB ?? 0) + (bs.HBP ?? 0)) / pa;
      const slg = (bs.TB ?? 0) / ab;
      const ops = obp + slg;
      score += Math.max(-3.5, Math.min(4.0, (ops - 0.74) * 18));
    }
  } else {
    const ps = getPlayerSeasonPitcherStats(p);
    const outs = ps?.outs ?? 0;
    if (ps && outs >= 45) {
      const era = ((ps.ER ?? 0) * 27) / Math.max(1, outs);
      score += Math.max(-3.5, Math.min(4.0, (3.9 - era) * 1.8));
    }
  }
  if (p.rosterTier === '1군') {
    score += 3.5;
  } else if (isSangmuServing(p)) {
    // 상무 피닉스 복무 선수는 퓨처스 풀타임 실전 출전 및 성적을 반영해 국가대표 차출 경쟁력 부여
    score += 1.5;
    const fs = p.futuresStats;
    if (fs) {
      if (p.role === '타자' && (fs.AB ?? 0) >= 40) {
        const avg = (fs.H ?? 0) / Math.max(1, fs.AB ?? 1);
        const iso = ((fs.HR ?? 0) * 3) / Math.max(1, fs.AB ?? 1);
        score += Math.max(-2.0, Math.min(2.5, (avg + iso - 0.32) * 14));
      } else if (p.role === '투수' && (fs.outs ?? 0) >= 30) {
        const era = ((fs.ER ?? 0) * 27) / Math.max(1, fs.outs ?? 1);
        score += Math.max(-2.0, Math.min(2.5, (3.8 - era) * 1.1));
      }
    }
  }
  if (prioritizeUnfulfilledMilitary) {
    if (isConfirmedUnfulfilledMilitary(p) || isSangmuServing(p)) score += 6.5;
    else if (isPriorityMilitaryExemptionCandidate(p)) score += 3.0;
  }
  return score;
}

function selectPositionalNationalTeamSquad(
  primaryPool: Player[],
  fallbackPool: Player[],
  quota: NationalTeamRosterQuota,
  options: {
    prioritizeUnfulfilledMilitary: boolean;
    maxTotalWildcards: number;
    minWildcardOvr: number;
    ageLimit?: number;
  }
): NationalTeamPickedSlot[] {
  const picked: NationalTeamPickedSlot[] = [];
  const pickedIds = new Set<string>();
  // 상무 복무 선수는 대회 시점 소속인 '상무' 쿼터로 집계하여 원소속 KBO 구단의 차출 상한을 잠식하지 않음
  const teamCounts = new Map<string, number>();
  const teamCatcherCounts = new Map<string, number>();
  let wildcardsUsed = 0;

  const getQuotaClubKey = (p: Player): string => (isSangmuServing(p) ? '상무' : p.teamId);

  const isStarterPitcher = (p: Player): boolean =>
    p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발');
  const isRelieverPitcher = (p: Player): boolean =>
    p.role === '투수' && !isStarterPitcher(p);

  const isWildcardPlayer = (p: Player): boolean => {
    const overAge = Boolean(options.ageLimit && p.age > options.ageLimit);
    if (overAge) return true;
    return options.prioritizeUnfulfilledMilitary && !isPriorityMilitaryExemptionCandidate(p);
  };

  const canUseWildcard = (p: Player): boolean => {
    if (!isWildcardPlayer(p)) return true;
    return (
      wildcardsUsed < options.maxTotalWildcards &&
      (p.rosterTier === '1군' || isSangmuServing(p)) &&
      p.ability >= options.minWildcardOvr
    );
  };

  const commitPick = (p: Player, rosterGroup: NationalTeamRosterGroup) => {
    const isWc = isWildcardPlayer(p);
    const fromSangmu = isSangmuServing(p);
    const clubKey = getQuotaClubKey(p);
    if (isWc) wildcardsUsed += 1;
    pickedIds.add(p.id);
    teamCounts.set(clubKey, (teamCounts.get(clubKey) ?? 0) + 1);
    if (rosterGroup === '포수') {
      teamCatcherCounts.set(clubKey, (teamCatcherCounts.get(clubKey) ?? 0) + 1);
    }
    picked.push({ player: p, rosterGroup, isWildcard: isWc, fromSangmu });
  };

  const fillSlot = (
    rosterGroup: NationalTeamRosterGroup,
    count: number,
    exactPred: (p: Player) => boolean,
    secondaryPred: (p: Player) => boolean,
    broadPred: (p: Player) => boolean
  ) => {
    for (let i = 0; i < count; i++) {
      let chosen: Player | null = null;
      const tiers: Array<{
        pool: Player[];
        pred: (p: Player) => boolean;
        clubCapLimit: number | null; // null = 무제한
        maxCatchersPerClub: number | null;
        enforceWildcardRule: boolean;
        onlyUnfulfilledFirst: boolean;
      }> = [
        // 1차: 정포지션 + 구단 상한 준수 + 구단당 포수 1명 상한 + 병역 우선 규칙 준수
        {
          pool: primaryPool,
          pred: exactPred,
          clubCapLimit: quota.maxPerClub,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: options.prioritizeUnfulfilledMilitary,
        },
        // 2차: 정포지션 + 구단 상한 준수 + 와일드카드 허용
        {
          pool: primaryPool,
          pred: exactPred,
          clubCapLimit: quota.maxPerClub,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: false,
        },
        // 3차: 보조/인접 포지션 + 구단 상한 준수
        {
          pool: primaryPool,
          pred: secondaryPred,
          clubCapLimit: quota.maxPerClub,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: options.prioritizeUnfulfilledMilitary,
        },
        {
          pool: primaryPool,
          pred: secondaryPred,
          clubCapLimit: quota.maxPerClub,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: false,
        },
        // 4차: 구단 상한 완화(+2까지) 후 정포지션/보조포지션 재탐색 (와일드카드 규칙 유지)
        {
          pool: primaryPool,
          pred: exactPred,
          clubCapLimit: quota.maxPerClub + 2,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: options.prioritizeUnfulfilledMilitary,
        },
        {
          pool: primaryPool,
          pred: secondaryPred,
          clubCapLimit: quota.maxPerClub + 2,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: false,
        },
        // 5차: 연령 제한이 유지된 광역 폴백(와일드카드 규칙 우선 유지)
        {
          pool: fallbackPool,
          pred: exactPred,
          clubCapLimit: quota.maxPerClub + 2,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: options.prioritizeUnfulfilledMilitary,
        },
        {
          pool: fallbackPool,
          pred: secondaryPred,
          clubCapLimit: quota.maxPerClub + 2,
          maxCatchersPerClub: 1,
          enforceWildcardRule: true,
          onlyUnfulfilledFirst: false,
        },
        // 6차: 최후 보루 (정원 미달 방지용 완화)
        {
          pool: fallbackPool,
          pred: broadPred,
          clubCapLimit: null,
          maxCatchersPerClub: null,
          enforceWildcardRule: false,
          onlyUnfulfilledFirst: false,
        },
      ];

      for (const tier of tiers) {
        const candidates = tier.pool
          .filter((p) => {
            if (pickedIds.has(p.id)) return false;
            if (!tier.pred(p)) return false;
            const clubKey = getQuotaClubKey(p);
            if (tier.clubCapLimit !== null && (teamCounts.get(clubKey) ?? 0) >= tier.clubCapLimit) {
              return false;
            }
            if (
              rosterGroup === '포수' &&
              tier.maxCatchersPerClub !== null &&
              (teamCatcherCounts.get(clubKey) ?? 0) >= tier.maxCatchersPerClub
            ) {
              return false;
            }
            if (tier.onlyUnfulfilledFirst && !isPriorityMilitaryExemptionCandidate(p)) {
              return false;
            }
            if (tier.enforceWildcardRule && !canUseWildcard(p)) {
              return false;
            }
            return true;
          })
          .sort(
            (a, b) =>
              computeNationalTeamSelectionScore(b, options.prioritizeUnfulfilledMilitary) -
              computeNationalTeamSelectionScore(a, options.prioritizeUnfulfilledMilitary)
          );
        if (candidates.length > 0) {
          chosen = candidates[0];
          break;
        }
      }

      if (chosen) {
        commitPick(chosen, rosterGroup);
      }
    }
  };

  // 0) 정포지션 우선 선발: 포지션 구분 없이 평가가 높은 선수부터 본인 포지션 자리를 배정
  //    (포지션별로 차례로 뽑으면 앞 순서에서 구단 상한이 차서 포지션 1위 선수가 탈락하던 문제 방지)
  const openExact: Record<string, number> = {
    SP: quota.startingPitchers,
    RP: quota.reliefPitchers,
    C: quota.catchers,
    '1B': quota.infield1B,
    '2B': quota.infield2B,
    '3B': quota.infield3B,
    SS: quota.infieldSS,
    LF: quota.outfieldLF,
    CF: quota.outfieldCF,
    RF: quota.outfieldRF,
    IF: quota.infieldFlex,
    OF: quota.outfieldFlex,
  };
  const groupOfSlot = (slot: string): NationalTeamRosterGroup =>
    slot === 'SP'
      ? '선발투수'
      : slot === 'RP'
        ? '불펜투수'
        : slot === 'C'
          ? '포수'
          : slot === 'IF' || NT_INFIELD_POSITIONS.has(slot as Position)
            ? '내야수'
            : '외야수';
  const rankedPrimary = primaryPool
    .filter((p) => !options.prioritizeUnfulfilledMilitary || isPriorityMilitaryExemptionCandidate(p))
    .map((p) => ({ p, score: computeNationalTeamSelectionScore(p, options.prioritizeUnfulfilledMilitary) }))
    .sort((a, b) => b.score - a.score);
  for (const { p } of rankedPrimary) {
    const clubKey = getQuotaClubKey(p);
    if ((teamCounts.get(clubKey) ?? 0) >= quota.maxPerClub || !canUseWildcard(p)) continue;
    const own = p.role === '투수' ? (isStarterPitcher(p) ? 'SP' : 'RP') : p.position;
    const flex = p.role === '투수' ? null : NT_INFIELD_OR_DH.has(p.position) ? 'IF' : NT_OUTFIELD_POSITIONS.has(p.position) ? 'OF' : null;
    const slot = (openExact[own] ?? 0) > 0 ? own : flex && openExact[flex] > 0 ? flex : null;
    if (!slot || (slot === 'C' && (teamCatcherCounts.get(clubKey) ?? 0) >= 1)) continue;
    openExact[slot] -= 1;
    commitPick(p, groupOfSlot(slot));
  }

  // 1) 포수 (희소 포지션이므로 최우선 확보)
  fillSlot(
    '포수',
    openExact.C,
    (p) => p.role === '타자' && p.position === 'C',
    (p) => p.role === '타자' && Boolean(p.secondaryPositions?.includes('C')),
    (p) => p.role === '타자'
  );

  // 2) 선발투수 & 불펜투수 분리 선발
  fillSlot(
    '선발투수',
    openExact.SP,
    isStarterPitcher,
    (p) => p.role === '투수' && p.pitchRole !== '마무리',
    (p) => p.role === '투수'
  );
  fillSlot(
    '불펜투수',
    openExact.RP,
    isRelieverPitcher,
    (p) => p.role === '투수',
    (p) => p.role === '투수'
  );

  // 3) 내야수 (1B / 2B / 3B / SS 정포지션 + 내야/DH 유틸리티)
  const infieldSlots: Array<{ pos: Position; count: number }> = [
    { pos: 'SS', count: openExact.SS },
    { pos: '3B', count: openExact['3B'] },
    { pos: '2B', count: openExact['2B'] },
    { pos: '1B', count: openExact['1B'] },
  ];
  for (const sl of infieldSlots) {
    fillSlot(
      '내야수',
      sl.count,
      (p) => p.role === '타자' && p.position === sl.pos,
      (p) =>
        p.role === '타자' &&
        (Boolean(p.secondaryPositions?.includes(sl.pos)) || NT_INFIELD_POSITIONS.has(p.position)),
      (p) => p.role === '타자' && NT_INFIELD_OR_DH.has(p.position)
    );
  }
  fillSlot(
    '내야수',
    openExact.IF,
    (p) => p.role === '타자' && NT_INFIELD_OR_DH.has(p.position),
    (p) => p.role === '타자' && p.position !== 'C',
    (p) => p.role === '타자'
  );

  // 4) 외야수 (CF / LF / RF 정포지션 + 외야 백업)
  const outfieldSlots: Array<{ pos: Position; count: number }> = [
    { pos: 'CF', count: openExact.CF },
    { pos: 'LF', count: openExact.LF },
    { pos: 'RF', count: openExact.RF },
  ];
  for (const sl of outfieldSlots) {
    fillSlot(
      '외야수',
      sl.count,
      (p) => p.role === '타자' && p.position === sl.pos,
      (p) =>
        p.role === '타자' &&
        (Boolean(p.secondaryPositions?.includes(sl.pos)) || NT_OUTFIELD_POSITIONS.has(p.position)),
      (p) => p.role === '타자' && p.position !== 'C'
    );
  }
  fillSlot(
    '외야수',
    openExact.OF,
    (p) => p.role === '타자' && NT_OUTFIELD_POSITIONS.has(p.position),
    (p) => p.role === '타자' && (p.position === 'DH' || NT_OUTFIELD_POSITIONS.has(p.position)),
    (p) => p.role === '타자'
  );

  const groupOrder: Record<NationalTeamRosterGroup, number> = {
    선발투수: 0,
    불펜투수: 1,
    포수: 2,
    내야수: 3,
    외야수: 4,
  };
  return picked.sort(
    (a, b) =>
      groupOrder[a.rosterGroup] - groupOrder[b.rosterGroup] ||
      b.player.ability + b.player.form - (a.player.ability + a.player.form)
  );
}

/**
 * 우리 구단(career.playerTeamId) 선수 국가대표 발탁 알림 (대회당 1회).
 * 다른 구단 선수만 발탁된 경우에는 알림을 만들지 않는다(리그 뉴스로만 처리).
 */
function pushMyTeamNationalCallupNotice(
  next: CareerSave,
  args: {
    noticeKey: string;
    tournamentName: string;
    dateStr: string;
    mySlots: Array<{ player: Player; rosterGroup: NationalTeamRosterGroup; isWildcard?: boolean; fromSangmu?: boolean }>;
    dutyStartRound: number;
    dutyEndRound: number;
    dutyDurationGames: number;
  }
): boolean {
  if (args.mySlots.length === 0) return false;
  const sent = next.nationalTeamCallupNoticesSent ?? [];
  if (sent.includes(args.noticeKey)) return false;
  next.nationalTeamCallupNoticesSent = [...sent, args.noticeKey];

  const names = args.mySlots.map(({ player: p }) => p.name);
  const roster = args.mySlots
    .map(
      ({ player: p, rosterGroup, isWildcard, fromSangmu }) =>
        `${p.name}(${p.position} · ${rosterGroup}${fromSangmu ? ' · 상무' : ''}${isWildcard ? ' · 와일드카드' : ''})`
    )
    .join(', ');
  const hasDuty = args.dutyDurationGames > 0 && args.dutyEndRound > args.dutyStartRound;
  const dutyText = hasDuty
    ? `차출 기간: R${args.dutyStartRound + 1}~R${args.dutyEndRound} (${args.dutyEndRound - args.dutyStartRound}경기) 정규시즌 출장 제외 후 자동 복귀`
    : '차출 기간: 정규시즌 일정 외 소집 (정규시즌 결장 없음)';
  const headlineNames = names.length > 3 ? `${names.slice(0, 3).join('·')} 외 ${names.length - 3}명` : names.join('·');

  pushNews(next, {
    date: args.dateStr,
    category: '국제·병역',
    eventType: 'NATIONAL_TEAM',
    importance: 'major',
    headline: `[우리 구단 국가대표 발탁] ${args.tournamentName} — ${headlineNames} (${names.length}명)`,
    body: `${KBO_TEAMS[next.playerTeamId]?.shortName ?? '우리 구단'} 소속 ${names.length}명이 ${args.tournamentName} 대한민국 국가대표로 발탁되었습니다. 발탁 명단: ${roster}. ${dutyText}.`,
    teamId: next.playerTeamId,
    playerId: args.mySlots[0].player.id,
    isHighlight: true,
  });
  return true;
}

/**
 * 국제대회 병역특례(아시안게임 금메달 / 올림픽 메달) 획득 선수를 예술·체육요원으로 전환하고,
 * 상무 피닉스(또는 군 복무) 중이던 선수는 즉시 조기 전역시켜 원소속 구단 현역 로스터로 복귀시킵니다.
 * @returns 상무/군 복무 중 조기 전역으로 원소속팀에 즉시 복귀했는지 여부
 */
export function applyEarlyMilitaryExemptionDischargeInPlace(
  career: CareerSave,
  player: Player,
  params: {
    tournamentName: string;
    resultTitle: string;
    dateStr?: string;
    emitNews?: boolean;
  }
): boolean {
  if (player.category !== '국내' || isMilitaryResolved(player.militaryStatus)) return false;

  const wasServing = isMilitaryServing(player.militaryStatus);
  const wasSangmu = isSangmuServing(player);

  player.militaryStatus = '예술·체육요원';
  player.militaryChangedInGame = true;
  player.militaryNote = wasServing
    ? `${params.tournamentName} ${params.resultTitle} 병역특례 조기 전역 (예술·체육요원)`
    : `${params.tournamentName} ${params.resultTitle} (예술·체육요원)`;

  if (career.sangmuApplicantIds?.includes(player.id)) {
    career.sangmuApplicantIds = career.sangmuApplicantIds.filter((id) => id !== player.id);
  }

  if (!wasServing) {
    return false;
  }

  // 즉시 원소속팀(player.teamId) 정식 로스터로 복귀 및 모든 복무 상태 정리
  if (player.rosterTier === '대기') {
    player.rosterTier = '2군';
  }
  player.gameDayActive = false;
  player.nationalTeamDuty = null;
  player.militaryServiceBranch = undefined;
  player.militaryEnlistDate = undefined;
  player.militaryDischargeDate = undefined;
  player.militaryEnlistedSeason = undefined;
  player.militaryEnlistedRound = undefined;
  player.militaryReturnSeason = undefined;
  player.militaryReturnRound = undefined;
  player.morale = '만족';

  if (career.activeNationalTeamDuty?.playerIds?.includes(player.id)) {
    career.activeNationalTeamDuty.playerIds = career.activeNationalTeamDuty.playerIds.filter(
      (id) => id !== player.id
    );
  }

  // 예약 비FA 다년계약 우선 발효, 미보유·만료 계약은 당해 시즌 정식 계약으로 즉시 복구
  const dpExt = player.contract?.pendingExtension;
  const dpExtEnd = dpExt
    ? Math.max(dpExt.endSeason, dpExt.startSeason + Math.max(1, dpExt.years) - 1)
    : 0;
  if (dpExt && dpExt.startSeason <= career.season && dpExtEnd >= career.season) {
    player.contract = {
      ...player.contract,
      status: '확정',
      currency: 'KRW',
      years: dpExt.years,
      yearsRemaining: Math.max(1, dpExtEnd - career.season + 1),
      annualSalary: dpExt.annualSalary,
      signingBonus: dpExt.signingBonus ?? 0,
      totalValue: dpExt.totalValue,
      startSeason: dpExt.startSeason,
      endSeason: dpExtEnd,
      isFAEligible: false,
      faGrade: null,
      optionType: '없음',
      optionYearSalary: undefined,
      incentiveTarget: dpExt.incentiveTarget,
      incentiveTotalBillion: dpExt.incentiveTotalBillion,
      incentiveBonusBillion: dpExt.incentiveBonusBillion,
      incentivePaid: false,
      optionBonusPaidBillion: 0,
      note: dpExt.note,
      pendingExtension: undefined,
    };
    player.previousAnnualSalary = dpExt.annualSalary;
    player.salaryNegotiationStatus = '협상완료';
    player.demandedSalaryBillion = undefined;
  } else {
    const preservedExt = dpExt && dpExt.startSeason > career.season ? dpExt : undefined;
    if (dpExt && dpExtEnd < career.season && player.contract) {
      player.contract.pendingExtension = undefined;
    }
    if (!player.contract || player.contract.status === '만료' || (player.contract.yearsRemaining ?? 0) <= 0) {
      const minSal = career.season >= 2027 ? 0.33 : 0.3;
      const restoredSal = Number(Math.max(minSal, player.contract?.annualSalary || minSal).toFixed(2));
      player.contract = {
        ...(player.contract ?? { currency: 'KRW' as const }),
        status: '확정',
        currency: 'KRW',
        years: 1,
        yearsRemaining: 1,
        startSeason: career.season,
        endSeason: career.season,
        annualSalary: restoredSal,
        signingBonus: 0,
        totalValue: restoredSal,
        isFAEligible: false,
        faGrade: null,
        optionType: '없음',
        optionYearSalary: undefined,
        incentiveTarget: undefined,
        incentiveTotalBillion: undefined,
        incentiveBonusBillion: undefined,
        incentivePaid: false,
        optionBonusPaidBillion: 0,
        pendingExtension: preservedExt,
        note: `${career.season} 병역특례 조기 전역 복귀 계약 확정`,
      };
      player.previousAnnualSalary = restoredSal;
    } else if (player.contract.endSeason !== undefined && player.contract.endSeason < career.season) {
      const rem = Math.max(1, player.contract.yearsRemaining ?? 1);
      player.contract.startSeason = career.season;
      player.contract.endSeason = career.season + rem - 1;
    }
  }

  // 원소속 구단 정식 등번호(0~99, 영구결번·중복 제외) 배정 보장
  const retiredNums = getTeamRetiredNumbers(career, player.teamId);
  if (player.uniformNumber === undefined || player.uniformNumber >= 100) {
    player.uniformNumber = allocateTeamUniformNumber(career.players, player.teamId, false, undefined, retiredNums);
  } else {
    ensurePlayerUniformNumberUniqueInPlace(career.players, player, retiredNums);
  }

  // AI 구단 68인 정식선수 한도 초과 시 2군 최하위 국내 선수 육성 전환
  if (player.teamId !== career.playerTeamId) {
    const official = Object.values(career.players).filter(
      (x) =>
        x.teamId === player.teamId &&
        (x.rosterTier === '1군' || x.rosterTier === '2군') &&
        !isMilitaryServing(x.militaryStatus)
    );
    const surplus = official
      .filter((x) => x.rosterTier === '2군' && x.category === '국내' && x.id !== player.id)
      .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4))
      .slice(0, Math.max(0, official.length - 68));
    for (const x of surplus) {
      x.rosterTier = '육성';
      x.gameDayActive = false;
      x.uniformNumber = allocateTeamUniformNumber(career.players, x.teamId, true, undefined, retiredNums);
    }
  }

  if (params.emitNews) {
    const clubName = KBO_TEAMS[player.teamId]?.name ?? player.teamId;
    const clubShort = KBO_TEAMS[player.teamId]?.shortName ?? player.teamId;
    const branchLabel = wasSangmu ? '상무 피닉스' : '군 복무';
    const dStr = params.dateStr ?? getCareerCurrentIsoDate(career);
    pushNews(career, {
      date: dStr,
      category: '국제·병역',
      eventType: 'NATIONAL_TEAM',
      importance: player.teamId === career.playerTeamId ? 'major' : 'normal',
      headline: `[병역특례 조기 전역] ${clubShort} ${player.name}(${player.position}), ${params.tournamentName} ${params.resultTitle}으로 원소속팀 즉시 복귀`,
      body: `${branchLabel} 복무 중 대한민국 국가대표로 발탁된 ${player.name} 선수가 ${params.tournamentName} ${params.resultTitle} 병역특례(예술·체육요원)를 획득해 즉시 조기 전역하고 원소속팀 ${clubName}으로 복귀했습니다 (능력치 ${player.ability} · 즉시 1군 콜업 가능).`,
      teamId: player.teamId,
      playerId: player.id,
      isHighlight: player.teamId === career.playerTeamId,
    });
  }

  return true;
}

/** 해외파가 국가대표 후보가 되는 최소 능력치 */
const NT_OVERSEAS_MIN_ABILITY = 74;

/** 해외파를 국내 선수와 같은 기준으로 비교하기 위한 선발 후보 (선발 계산에만 쓰고 저장하지 않음) */
function toOverseasNationalCandidate(op: OverseasPlayerRecord): Player {
  return {
    id: op.permanentId,
    name: op.name,
    teamId: `해외:${op.clubName}`,
    category: '국내',
    role: op.role,
    position: op.position,
    age: op.age,
    ability: op.ability,
    potential: op.potential,
    form: 0,
    rosterTier: op.league === 'MLB' || op.league === 'AAA' || op.league === 'NPB' ? '1군' : '2군',
    militaryStatus: op.militaryStatus === '복무중' ? '복무 중' : op.militaryStatus,
  } as unknown as Player;
}

export function executeNationalTeamTournament(
  next: CareerSave,
  rng: SeededRng,
  spec: NationalTournamentScheduleItem,
  isAutoCalledUp: boolean
): NationalTeamEvent {
  ensureFranchiseState(next);
  const isMilitaryExemptionTournament =
    spec.grantsMilitaryExemptionOnGold || spec.grantsMilitaryExemptionOnMedal;
  const isAsianGames =
    spec.grantsMilitaryExemptionOnGold && !spec.grantsMilitaryExemptionOnMedal;
  const rosterQuota = getNationalTeamRosterQuota(spec);

  const baseDomestic1st = Object.values(next.players).filter(
    (p) =>
      p.category === '국내' &&
      p.rosterTier === '1군' &&
      !p.injury &&
      !p.overseasTrainingLocation &&
      !isMilitaryServing(p.militaryStatus) &&
      (!spec.ageLimit || p.age <= spec.ageLimit || (isAsianGames && p.ability >= 80))
  );
  // 병역특례 대회(아시안게임·올림픽) 또는 U-25 대회에서는 포지션 뎁스 확보를 위해 2군 우수 자원도 차출 풀에 포함
  const extraFuturesCandidates =
    isMilitaryExemptionTournament || Boolean(spec.ageLimit)
      ? Object.values(next.players).filter(
          (p) =>
            p.category === '국내' &&
            p.rosterTier === '2군' &&
            !p.injury &&
            !p.overseasTrainingLocation &&
            !isMilitaryServing(p.militaryStatus) &&
            (!isMilitaryExemptionTournament || isConfirmedUnfulfilledMilitary(p)) &&
            p.ability >= (isAsianGames ? 60 : spec.ageLimit ? 63 : 66) &&
            (!spec.ageLimit || p.age <= spec.ageLimit)
        )
      : [];

  // 상무 피닉스 복무 중인 국내 현역 선수도 국가대표 차출 풀에 포함 (현역 일반병은 제외)
  const sangmuCandidates = Object.values(next.players).filter(
    (p) =>
      p.category === '국내' &&
      isSangmuServing(p) &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      !p.injury &&
      !p.overseasTrainingLocation &&
      (!spec.ageLimit || p.age <= spec.ageLimit || (isAsianGames && p.ability >= 80))
  );

  const candidatePool = [...baseDomestic1st, ...extraFuturesCandidates, ...sangmuCandidates];
  const allEligibleDomestic = Object.values(next.players).filter(
    (p) =>
      p.category === '국내' &&
      !p.injury &&
      !p.overseasTrainingLocation &&
      (((p.rosterTier === '1군' || p.rosterTier === '2군') && !isMilitaryServing(p.militaryStatus)) ||
        (isSangmuServing(p) &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보'))
  );
  // U-25 연령 제한 대회(아시안게임·APBC)는 폴백 풀에서도 연령 제한(또는 와일드카드 최정예) 준수
  const ageCompliantFallbackPool = spec.ageLimit
    ? allEligibleDomestic.filter(
        (p) =>
          p.age <= spec.ageLimit! ||
          (isAsianGames && (p.rosterTier === '1군' || isSangmuServing(p)) && p.ability >= 80)
      )
    : allEligibleDomestic;
  const broadDomesticPool =
    ageCompliantFallbackPool.length >= rosterQuota.total
      ? ageCompliantFallbackPool
      : allEligibleDomestic;
  // 해외파도 국내 선수와 함께 포지션별로 경쟁 (인원 제한 없음 · 부상/재활·방출 대기·군 복무 중 제외)
  const overseasById = new Map(
    (next.amateurAndOverseas?.overseasPlayers ?? [])
      .filter(
        (op) =>
          op.status === '현역' &&
          op.militaryStatus !== '복무중' &&
          op.ability >= NT_OVERSEAS_MIN_ABILITY &&
          (!spec.ageLimit || op.age <= spec.ageLimit || (isAsianGames && op.ability >= 80))
      )
      .map((op) => [op.permanentId, op] as const)
  );
  const overseasCandidates = [...overseasById.values()].map(toOverseasNationalCandidate);
  const primaryPool = [
    ...(candidatePool.length >= rosterQuota.total ? candidatePool : broadDomesticPool).filter((p) => !overseasById.has(p.id)),
    ...overseasCandidates,
  ];

  const selectionOptions = isAsianGames
    ? {
        prioritizeUnfulfilledMilitary: true,
        maxTotalWildcards: 3, // 실제 아시안게임 규정: 와일드카드(연령 초과·군필 포함) 최대 3명
        minWildcardOvr: 80,
        ageLimit: spec.ageLimit,
      }
    : spec.grantsMilitaryExemptionOnMedal
      ? {
          prioritizeUnfulfilledMilitary: true,
          maxTotalWildcards: 6, // 올림픽: 미필 중심(18/24명 이상) + 소수 최정예 에이스 와일드카드 최대 6명
          minWildcardOvr: 82,
          ageLimit: spec.ageLimit,
        }
      : {
          prioritizeUnfulfilledMilitary: false,
          maxTotalWildcards: spec.ageLimit ? 0 : 99,
          minWildcardOvr: 0,
          ageLimit: spec.ageLimit,
        };

  const pickedSlots = selectPositionalNationalTeamSquad(
    primaryPool,
    broadDomesticPool,
    rosterQuota,
    selectionOptions
  );
  const domesticSlots = pickedSlots.filter((s) => !overseasById.has(s.player.id));
  const pickedOverseas = pickedSlots.flatMap((s) => {
    const op = overseasById.get(s.player.id);
    return op ? [{ op, slot: s }] : [];
  });
  const squad = domesticSlots.map((s) => s.player);
  const unfulfilledSelectedCount = pickedSlots.filter((s) =>
    isPriorityMilitaryExemptionCandidate(s.player)
  ).length;

  const countByGroup = (g: NationalTeamRosterGroup) =>
    pickedSlots.filter((s) => s.rosterGroup === g).length;
  const rosterBreakdownSummary = `총 ${pickedSlots.length}명 — 선발 ${countByGroup('선발투수')} · 불펜 ${countByGroup('불펜투수')} · 포수 ${countByGroup('포수')} · 내야 ${countByGroup('내야수')} · 외야 ${countByGroup('외야수')}`;

  const mySelected = squad.filter((p) => p.teamId === next.playerTeamId);

  // #5: 국가대표 차출 기간 동안 정규시즌 출장 불가 처리 (대회 진행 6경기 동안 소집 -> 종료 후 자동 복귀)
  const dutyStartRound = next.gamesPlayed;
  const dutyDurationGames = next.gamesPlayed < next.totalRegularGames ? 6 : 0;
  const dutyEndRound = Math.min(next.totalRegularGames, dutyStartRound + dutyDurationGames);
  const returnDateLabel = `${next.season} R${dutyEndRound} 종료 후`;

  const hasDuty = dutyDurationGames > 0 && dutyEndRound > dutyStartRound;
  const dutyPlayerIds: string[] = [];
  for (const pl of squad) {
    const ref = next.players[pl.id];
    if (!ref) continue;
    ref.fatigue = Math.min(82, ref.fatigue + 10);
    if (hasDuty) {
      ref.nationalTeamDuty = {
        tournamentName: spec.tournamentName,
        startRound: dutyStartRound,
        endRound: dutyEndRound,
        returnDate: returnDateLabel,
      };
      dutyPlayerIds.push(ref.id);
    }
  }

  // 공식 주장이 대표팀 차출된 경우 임시 주장 자동 선임 (#15)
  for (const tid of getActiveTeamIds(next)) {
    syncActingCaptainInPlace(next, tid, true);
  }

  if (hasDuty && dutyPlayerIds.length > 0) {
    next.activeNationalTeamDuty = {
      tournamentName: spec.tournamentName,
      startRound: dutyStartRound,
      endRound: dutyEndRound,
      playerIds: dutyPlayerIds,
    };
  }

  const overseasText =
    pickedOverseas.length > 0 ? ` · 해외파 합류: ${pickedOverseas.map(({ op }) => `${op.name}(${op.clubName})`).join(', ')}` : '';

  const ev: NationalTeamEvent = {
    id: `nt-${spec.key}`,
    season: next.season,
    tournamentName: spec.tournamentName,
    date: spec.dateStr,
    isAutoCalledUp,
    selectedPlayers: domesticSlots.map(({ player: p, rosterGroup, isWildcard, fromSangmu }) => ({
      playerId: p.id,
      playerName: p.name,
      teamId: p.teamId,
      position: p.position,
      rosterGroup,
      isWildcard: isWildcard || undefined,
      fromSangmu: fromSangmu || undefined,
    })),
    rosterBreakdownSummary,
    pending: true,
    resultRound: hasDuty ? dutyEndRound : undefined,
    overseasPlayers: pickedOverseas.map(({ op, slot }) => ({
      id: op.permanentId,
      name: op.name,
      clubName: op.clubName,
      league: op.league,
      position: op.position,
      rosterGroup: slot.rosterGroup,
      isWildcard: slot.isWildcard || undefined,
    })),
    resultTitle: NATIONAL_RESULT_PENDING,
    mvpName: '',
    summary: `[${spec.monthLabel} ${isAutoCalledUp ? '자동 차출' : '조기 소집'}] 대한민국 대표팀(${rosterBreakdownSummary})이 ${spec.tournamentName}에 소집됐습니다.${isMilitaryExemptionTournament ? ` (미필·병역 미해결 중심 ${unfulfilledSelectedCount}/${pickedSlots.length}명 선발)` : ''} 우리 구단 ${mySelected.length}명 차출${overseasText}${hasDuty ? ` · 소집 기간(${dutyEndRound - dutyStartRound}경기, R${dutyEndRound}까지) 정규시즌 출장 제외 후 자동 복귀` : ''} · 결과는 ${hasDuty ? '소집 기간이 끝나면' : '시즌 시상식이 끝난 뒤'} 발표됩니다.`,
  };

  next.nationalTeamEvents!.unshift(ev);
  pushNews(next, {
    date: spec.dateStr,
    category: '국제·병역',
    headline: `[국가대표 소집] ${spec.tournamentName} 대표팀 ${mySelected.length}명 차출 (${hasDuty ? `${dutyEndRound - dutyStartRound}경기 결장 후 복귀` : '정규시즌 결장 없음'})`,
    body: ev.summary,
    // 우리 구단 선수가 없으면 리그 뉴스로만 처리
    teamId: mySelected.length > 0 ? next.playerTeamId : undefined,
    isHighlight: true,
    verifiedStats: true,
  });

  pushMyTeamNationalCallupNotice(next, {
    noticeKey: spec.key,
    tournamentName: spec.tournamentName,
    dateStr: spec.dateStr,
    mySlots: pickedSlots.filter(({ player: p }) => p.teamId === next.playerTeamId),
    dutyStartRound,
    dutyEndRound,
    dutyDurationGames,
  });

  return ev;
}

/** 결과 발표 전 대회의 표시 문구 */
const NATIONAL_RESULT_PENDING = '대회 진행 중';

/**
 * 전 세계 정예가 나오는 대회의 성적 기준 (대표팀 평균 능력치가 baseline일 때의 확률).
 * - WBC: 우승 10% · 준우승 14% · 4강 22% · 조별리그 탈락 54% (한국은 우승 없음, 최고 준우승)
 * - 프리미어12: 우승 20% · 준우승 18% · 4강 24% · 조별리그 탈락 38%
 * 평균 능력치 1당 ±4%p, 최대 ±maxShift 까지만 움직여 전력이 올라가도 우승이 당연해지지 않게 한다.
 */
const NT_WORLD_EVENT_ODDS = {
  WBC: { baseline: 84, maxShift: 0.08, win: 0.9, runnerUp: 0.76, semi: 0.54 },
  P12: { baseline: 84, maxShift: 0.1, win: 0.8, runnerUp: 0.62, semi: 0.38 },
} as const;

/** 소집된 대회 하나의 성적을 정하고 보상·병역 특례·뉴스를 적용 */
function settleNationalTeamResultInPlace(next: CareerSave, ev: NationalTeamEvent, dateStr: string): void {
  ev.pending = undefined;
  const spec = getNationalTournamentBaseSchedule(ev.season).find((x) => `nt-${x.key}` === ev.id);
  if (!spec) return;
  const isAsianGames = spec.grantsMilitaryExemptionOnGold && !spec.grantsMilitaryExemptionOnMedal;
  const squad = ev.selectedPlayers.map((x) => next.players[x.playerId]).filter((p): p is Player => Boolean(p));
  const rng = new SeededRng((next.rngState + ev.season * 97 + spec.triggerRound * 13) >>> 0);

  // 전력은 해외파까지 포함한 대표팀 전체 평균
  const overseasSquad = (ev.overseasPlayers ?? []).flatMap((x) => {
    const op = (next.amateurAndOverseas?.overseasPlayers ?? []).find((o) => o.permanentId === x.id);
    return op ? [op] : [];
  });
  const teamAbilities = [...squad, ...overseasSquad].map((p) => p.ability);
  const avgOvr = teamAbilities.length > 0 ? teamAbilities.reduce((s, v) => s + v, 0) / teamAbilities.length : 80;
  const baselineOvr = isAsianGames ? 74 : spec.grantsMilitaryExemptionOnMedal ? 76 : spec.ageLimit ? 75 : 80;
  const worldOdds = spec.key.endsWith('-WBC') ? NT_WORLD_EVENT_ODDS.WBC : spec.key.endsWith('-P12') ? NT_WORLD_EVENT_ODDS.P12 : null;
  const scoreRoll =
    rng.next() +
    (worldOdds
      ? Math.max(-worldOdds.maxShift, Math.min(worldOdds.maxShift, (avgOvr - worldOdds.baseline) * 0.04))
      : (avgOvr - baselineOvr) * 0.04);
  let resultTitle: NationalTeamEvent['resultTitle'] = '4강 진출';
  if (spec.grantsMilitaryExemptionOnMedal) {
    // 올림픽: 금메달(우승) / 은메달(준우승) / 동메달 / 4강(4위) / 조별리그 탈락
    if (scoreRoll >= 0.76) resultTitle = '우승';
    else if (scoreRoll >= 0.56) resultTitle = '준우승';
    else if (scoreRoll >= 0.34) resultTitle = '동메달';
    else if (scoreRoll >= 0.2) resultTitle = '4강 진출';
    else resultTitle = '조별리그 탈락';
  } else if (isAsianGames) {
    // 아시안게임: 한국은 2010·2014·2018·2023 4연속 금메달 — 대만·일본(사회인 위주)과 경쟁해도 우승 확률이 높음
    // 기준 전력(평균 OVR 74)에서 약 75%, OVR 1당 ±4%p (평균 70 ≈ 59% · 78 ≈ 91%)
    if (scoreRoll >= 0.25) resultTitle = '우승';
    else if (scoreRoll >= 0.1) resultTitle = '준우승';
    else if (scoreRoll >= 0.03) resultTitle = '4강 진출';
    else resultTitle = '조별리그 탈락';
  } else if (worldOdds) {
    if (scoreRoll >= worldOdds.win) resultTitle = '우승';
    else if (scoreRoll >= worldOdds.runnerUp) resultTitle = '준우승';
    else if (scoreRoll >= worldOdds.semi) resultTitle = '4강 진출';
    else resultTitle = '조별리그 탈락';
  } else {
    if (scoreRoll >= 0.72) resultTitle = '우승';
    else if (scoreRoll >= 0.5) resultTitle = '준우승';
    else if (scoreRoll >= 0.28) resultTitle = '4강 진출';
    else resultTitle = '조별리그 탈락';
  }

  const mvp = [
    ...squad.map((p) => ({ score: p.ability + p.form, label: `${p.name} (${KBO_TEAMS[p.teamId]?.shortName ?? p.teamId})` })),
    ...overseasSquad.map((op) => ({ score: op.ability, label: `${op.name} (${op.clubName})` })),
  ].sort((a, b) => b.score - a.score)[0];
  // 아시안게임: 금메달(우승) 시 병역 면제 / 올림픽: 동메달 이상(우승·준우승·동메달) 시 병역 면제
  const militaryExemptionGranted =
    (spec.grantsMilitaryExemptionOnGold && resultTitle === '우승') ||
    (spec.grantsMilitaryExemptionOnMedal &&
      (resultTitle === '우승' || resultTitle === '준우승' || resultTitle === '동메달'));
  const mySelected = squad.filter((p) => p.teamId === next.playerTeamId);

  // KBO 공식 국가대표 국제대회별 FA 등록 보상일수 계산 (#8)
  const compInfo = computeNationalTeamCompensationDays(spec.key, resultTitle);

  const earlyFaUnlockedNames: string[] = [];
  const earlyDischargedNames: string[] = [];
  for (const ref of squad) {
    // KBO 국제대회 포상 포인트(1pt = FA 등록일수 1일) 실제 FA 등록일수에 가산
    const prevReg = ref.registrationDays ?? ref.serviceYears * 145;
    const nextReg = prevReg + compInfo.days;
    ref.registrationDays = nextReg;
    ref.nationalTeamBonusDays = (ref.nationalTeamBonusDays ?? 0) + compInfo.days;
    const reqSeasons = getRequiredFaSeasons(ref);
    if (prevReg < reqSeasons * 145 && nextReg >= reqSeasons * 145 && !ref.contract.isFAEligible) {
      ref.contract.isFAEligible = true;
      earlyFaUnlockedNames.push(`${ref.name}(${KBO_TEAMS[ref.teamId]?.shortName ?? ref.teamId})`);
    }
    if (!ref.nationalTeamBonusLog) ref.nationalTeamBonusLog = [];
    ref.nationalTeamBonusLog.unshift({
      season: ev.season,
      tournamentName: spec.tournamentName,
      resultTitle,
      daysAwarded: compInfo.days,
    });

    if (resultTitle === '우승' || resultTitle === '준우승' || resultTitle === '동메달') {
      ref.form = Math.min(5, ref.form + (resultTitle === '동메달' ? 1 : 2));
      ref.morale = '만족';
      if (ref.age <= 27 && ref.ability < ref.potential) {
        evolvePlayerOotpSubRatingsInPlace({
          player: ref,
          season: ev.season,
          date: dateStr,
          ovrDelta: 1,
          potDelta: 0,
          reason: `${spec.tournamentName} ${resultTitle} 대표팀 성장`,
          rng,
        });
      }
    }

    if (
      militaryExemptionGranted &&
      ref.category === '국내' &&
      !isMilitaryResolved(ref.militaryStatus) &&
      applyEarlyMilitaryExemptionDischargeInPlace(next, ref, {
        tournamentName: spec.tournamentName,
        resultTitle,
        dateStr,
        emitNews: true,
      })
    ) {
      earlyDischargedNames.push(`${ref.name}(${KBO_TEAMS[ref.teamId]?.shortName ?? ref.teamId})`);
    }
  }

  const overseasExempted: string[] = [];
  if (militaryExemptionGranted) {
    for (const picked of ev.overseasPlayers ?? []) {
      const op = (next.amateurAndOverseas?.overseasPlayers ?? []).find((x) => x.permanentId === picked.id);
      if (!op || op.militaryStatus === '군필' || op.militaryStatus === '면제') continue;
      op.militaryStatus = '면제';
      op.militaryNote = `${ev.season} ${spec.tournamentName} ${resultTitle} 병역특례`;
      overseasExempted.push(op.name);
    }
  }

  if (mySelected.length > 0) {
    next.teams[next.playerTeamId].popularity = Math.min(
      100,
      next.teams[next.playerTeamId].popularity + (resultTitle === '우승' ? 6 : 3)
    );
  }

  ev.resultTitle = resultTitle;
  ev.mvpName = mvp?.label ?? '대표팀 주장';
  ev.militaryExemptionGranted = militaryExemptionGranted;
  ev.compensationDaysAwarded = compInfo.days;
  ev.compensationRuleLabel = compInfo.ruleLabel;
  ev.date = dateStr;
  ev.summary = `대한민국 대표팀이 ${spec.tournamentName}에서 [${resultTitle}] 성적을 거뒀습니다. 우리 구단 ${mySelected.length}명 참가 · 대표 전원 FA 포상 포인트 +${compInfo.days}pt(${compInfo.ruleLabel})${earlyFaUnlockedNames.length > 0 ? ` · 포상 포인트로 FA 조기 자격 달성: ${earlyFaUnlockedNames.join(', ')}` : ''}${militaryExemptionGranted ? ' · 미필 대표 선수 병역 특례(면제) 획득!' : ''}${overseasExempted.length > 0 ? ` · 해외파 병역특례: ${overseasExempted.join(', ')}` : ''}${earlyDischargedNames.length > 0 ? ` · 상무 병역특례 조기 전역 즉시 복귀: ${earlyDischargedNames.join(', ')}` : ''}`;

  pushNews(next, {
    date: dateStr,
    category: '국제·병역',
    headline: `[국제대회 결과] ${spec.tournamentName} 대한민국 ${resultTitle}${militaryExemptionGranted ? ' · 병역 특례 획득' : ''}`,
    body: ev.summary,
    teamId: mySelected.length > 0 ? next.playerTeamId : undefined,
    isHighlight: true,
    verifiedStats: true,
    fanSentimentImpact: mySelected.length > 0 ? (resultTitle === '우승' ? 6 : 2) : 0,
    attendanceImpactPct: mySelected.length > 0 && resultTitle === '우승' ? 4 : 0,
  });

  if (resultTitle === '우승' && mySelected.length > 0) {
    unlockTrophy(next, {
      title: `${spec.tournamentName} 대표팀 우승 기여`,
      category: '국제대회',
      description: `소속 선수 ${mySelected.map((p) => p.name).join('·')} 국가대표 우승${militaryExemptionGranted ? ' 및 병역 특례' : ''}`,
      earnedDate: dateStr,
    });
  }
}

/**
 * 끝난 국제대회의 결과 발표.
 * - 시즌 중 대회: 소집 기간(resultRound)이 끝났을 때
 * - 시즌 뒤 대회(프리미어12·APBC): afterSeason 으로 부를 때 (시상식 이후 · 늦어도 해를 넘기기 전)
 */
export function settleFinishedNationalTournamentsInPlace(
  next: CareerSave,
  dateStr: string,
  options: { afterSeason?: boolean } = {}
): NationalTeamEvent[] {
  const done = (next.nationalTeamEvents ?? [])
    .filter((ev) => ev.pending && (options.afterSeason || (ev.resultRound !== undefined && next.gamesPlayed >= ev.resultRound)))
    .reverse();
  for (const ev of done) {
    settleNationalTeamResultInPlace(next, ev, ev.resultRound === undefined && ev.date > dateStr ? ev.date : dateStr);
  }
  return done;
}

function doesNationalTeamResultGrantMilitaryExemption(
  tournamentName: string,
  resultTitle: string,
  explicitFlag?: boolean
): boolean {
  if (explicitFlag) return true;
  if (
    tournamentName.includes('올림픽') &&
    (resultTitle === '우승' || resultTitle === '준우승' || resultTitle === '동메달')
  ) {
    return true;
  }
  if (tournamentName.includes('아시안게임') && resultTitle === '우승') {
    return true;
  }
  return false;
}

/**
 * 기존 세이브 보정 포함: 올림픽 메달(금·은·동) 또는 아시안게임 금메달(우승)을 획득한
 * 국가대표 국내 선수가 '미확인' / '미필' / '입대 예정' 상태로 남아 있으면 '예술·체육요원'으로 자동 보정합니다.
 */
export function reconcileNationalTeamMilitaryExemptionsInPlace(career: CareerSave): number {
  let updated = 0;

  for (const ev of career.nationalTeamEvents ?? []) {
    if (
      !doesNationalTeamResultGrantMilitaryExemption(
        ev.tournamentName,
        ev.resultTitle,
        ev.militaryExemptionGranted
      )
    ) {
      continue;
    }
    for (const sel of ev.selectedPlayers ?? []) {
      const ref = career.players[sel.playerId];
      if (!ref || ref.category !== '국내' || isMilitaryResolved(ref.militaryStatus)) continue;
      applyEarlyMilitaryExemptionDischargeInPlace(career, ref, {
        tournamentName: ev.tournamentName,
        resultTitle: ev.resultTitle,
        dateStr: ev.date,
        emitNews: false,
      });
      updated += 1;
    }
  }

  for (const p of Object.values(career.players)) {
    if (p.category !== '국내' || isMilitaryResolved(p.militaryStatus)) continue;
    const hit = (p.nationalTeamBonusLog ?? []).find((entry) =>
      doesNationalTeamResultGrantMilitaryExemption(entry.tournamentName, entry.resultTitle)
    );
    if (hit) {
      applyEarlyMilitaryExemptionDischargeInPlace(career, p, {
        tournamentName: hit.tournamentName,
        resultTitle: hit.resultTitle,
        emitNews: false,
      });
      updated += 1;
    }
  }

  return updated;
}

export function checkAndAutoRunNationalTeamEvents(next: CareerSave, rng: SeededRng): NationalTeamEvent[] {
  ensureFranchiseState(next);
  const scheduled = getScheduledNationalTournamentsForSeason(next.season, next.totalRegularGames || 144);
  const ran: NationalTeamEvent[] = [];
  for (const spec of scheduled) {
    const alreadyDone = (next.nationalTeamEvents ?? []).some((e) => e.id === `nt-${spec.key}`);
    if (!alreadyDone && next.gamesPlayed >= spec.triggerRound) {
      ran.push(executeNationalTeamTournament(next, rng, spec, true));
    }
  }
  return ran;
}

export function runNationalTeamTournament(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  ensureFranchiseState(career);
  const scheduled = getScheduledNationalTournamentsForSeason(career.season, career.totalRegularGames || 144);
  const nextSpec = scheduled.find(
    (s) => !(career.nationalTeamEvents ?? []).some((e) => e.id === `nt-${s.key}`)
  );
  if (!nextSpec) {
    throw new Error(`${career.season}시즌 예정된 모든 국가대표 국제대회가 이미 완료되었습니다.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const rng = new SeededRng(next.rngState + next.season * 97 + nextSpec.triggerRound);

  executeNationalTeamTournament(next, rng, nextSpec, false);

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 국내 선수 방출 (웨이버 공시) & 웨이버 클레임 (#27)
 */
export function releaseDomesticPlayerToWaiver(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const pCur = career.players[playerId];
  if (!pCur || pCur.teamId !== career.playerTeamId) throw new Error('방출할 선수를 찾을 수 없습니다.');
  if (pCur.category !== '국내') throw new Error('외국인 선수는 외국인 계약 탭에서 해지하세요.');

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const dateIso = getCurrentCareerDate(next).isoDate;
  waiveDomesticPlayerInPlace(next, next.playerTeamId, playerId, {
    dateIso,
    reason: `${KBO_TEAMS[next.playerTeamId].shortName} 단장실 웨이버 공시 (7일 영입 접수)`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function claimWaiverPlayer(
  career: CareerSave,
  waiverId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  ensureFranchiseState(career);
  const target = (career.waiverPool ?? []).find((w) => w.id === waiverId);
  if (!target) throw new Error('클레임할 웨이버 선수를 찾을 수 없습니다.');
  if (target.fromTeamId === career.playerTeamId) {
    throw new Error('원소속 구단이 방출한 선수는 동일 웨이버 기간에 재클레임할 수 없습니다.');
  }
  if (
    career.finances.cashBalanceBillion !== null &&
    KBO_WAIVER_FEE_BILLION > career.finances.cashBalanceBillion
  ) {
    throw new Error(
      `보유 자금(${career.finances.cashBalanceBillion.toFixed(2)}억)이 부족합니다 (웨이버 이적료 300만 원).`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const liveTarget = (next.waiverPool ?? []).find((w) => w.id === waiverId);
  if (!liveTarget) throw new Error('클레임할 웨이버 선수를 찾을 수 없습니다.');

  const dateIso = getCurrentCareerDate(next).isoDate;
  if (!liveTarget.claimTeamIds) liveTarget.claimTeamIds = [];
  if (!liveTarget.claimTeamIds.includes(next.playerTeamId)) {
    liveTarget.claimTeamIds.push(next.playerTeamId);
  }
  const claimants = liveTarget.claimTeamIds.filter((tid) => tid !== liveTarget.fromTeamId);
  const winnerTeamId =
    claimants.length > 1
      ? pickLowestRankedClaimant(next, claimants) ?? next.playerTeamId
      : next.playerTeamId;
  awardWaiverPlayerToTeamInPlace(
    next,
    liveTarget,
    winnerTeamId,
    dateIso,
    getTeamRetiredNumbers(next, winnerTeamId)
  );

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 해외 스카우트 파견 (#29)
 */
const OVERSEAS_POOL_NAMES: Record<
  ScoutDispatchMission['region'],
  {
    nat: string;
    /** 여러 나라 선수가 뛰는 리그: 이 가운데 하나 (nat 대신) */
    mixedNats?: string[];
    category: '외국인' | '아시아쿼터';
    cost: number;
    /** 기본값: 외국인 65만 · 아시아쿼터 12만 달러 */
    minUsd?: number;
    maxUsd: number;
    /** 기본값: 외국인 80~88 · 아시아쿼터 74~82 */
    ability?: [number, number];
  }
> = {
  '미국 AAA': {
    nat: '미국',
    category: '외국인',
    cost: 4.0,
    maxUsd: 950000,
  },
  '일본 NPB 2군': {
    nat: '일본',
    category: '아시아쿼터',
    cost: 3.0,
    maxUsd: 190000,
  },
  '중남미 윈터리그': {
    nat: '도미니카',
    mixedNats: ['도미니카', '도미니카', '도미니카', '푸에르토리코', '파나마'],
    category: '외국인',
    cost: 3.5,
    maxUsd: 880000,
  },
  '대만 CPBL': {
    nat: '대만',
    category: '아시아쿼터',
    cost: 2.5,
    maxUsd: 175000,
  },
  '호주 ABL': {
    nat: '호주',
    category: '아시아쿼터',
    cost: 2.5,
    maxUsd: 175000,
  },
  '멕시코 LMB': {
    nat: '멕시코',
    mixedNats: ['멕시코', '멕시코', '멕시코', '멕시코', '도미니카', '베네수엘라', '쿠바', '미국'],
    category: '외국인',
    cost: 3.5,
    maxUsd: 880000,
  },
  '베네수엘라 LVBP': {
    nat: '베네수엘라',
    category: '외국인',
    cost: 3.5,
    maxUsd: 880000,
  },
  '쿠바 CNS': {
    nat: '쿠바',
    category: '외국인',
    cost: 3.5,
    maxUsd: 880000,
  },
  // 독립리그: 파견비와 몸값이 싼 대신 능력이 낮다
  '미국 독립리그': {
    nat: '미국',
    category: '외국인',
    cost: 2.0,
    minUsd: 500000,
    maxUsd: 700000,
    ability: [74, 81],
  },
  '일본 독립리그': {
    nat: '일본',
    category: '아시아쿼터',
    cost: 1.5,
    minUsd: 100000,
    maxUsd: 140000,
    ability: [68, 76],
  },
};

export function dispatchOverseasScout(
  career: CareerSave,
  region: ScoutDispatchMission['region']
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const cfg = OVERSEAS_POOL_NAMES[region];
  if (career.finances.cashBalanceBillion !== null && career.finances.cashBalanceBillion < cfg.cost) {
    throw new Error(`해외 스카우트 파견 비용(${cfg.cost}억) 대비 보유 자금이 부족합니다.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const rng = new SeededRng(next.rngState + Date.now() % 10000);

  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - cfg.cost).toFixed(2));
    next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + cfg.cost).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + cfg.cost).toFixed(2));
  } else {
    next.finances.krwUnpaidBillion = Number(((next.finances.krwUnpaidBillion ?? 0) + cfg.cost).toFixed(2));
    if (!next.finances.obligations) next.finances.obligations = [];
    next.finances.obligations.unshift({
      id: `obl-ovscout-${Date.now()}`,
      label: `해외 스카우트 파견 (${region})`,
      currency: 'KRW',
      amount: cfg.cost,
      paidAmount: 0,
    });
  }

  const isPitcher = rng.next() < 0.58;
  const pos: VirtualForeignPoolItem['position'] = isPitcher
    ? rng.pick(['SP', 'SP', 'RP', 'CL'])
    : rng.pick(['RF', 'LF', '1B', '3B', 'DH']);
  const nat = cfg.mixedNats ? rng.pick(cfg.mixedNats) : cfg.nat;
  const [minAbility, maxAbility] = cfg.ability ?? (cfg.category === '외국인' ? [80, 88] : [74, 82]);
  const ability = rng.int(minAbility, maxAbility);
  const potential = Math.min(93, ability + rng.int(2, 6));
  const totalUsd =
    cfg.category === '아시아쿼터'
      ? Math.min(200000, rng.int(cfg.minUsd ?? 120000, cfg.maxUsd))
      : rng.int(cfg.minUsd ?? 650000, cfg.maxUsd);
  const bonusUsd = Math.round(totalUsd * 0.25);
  const salaryUsd = totalUsd - bonusUsd;
  const initialAdaptation = cfg.category === '아시아쿼터' ? rng.int(72, 86) : rng.int(58, 76);

  const scoutCandId = `scout-${region}-${Date.now()}`;
  const scoutCandName = pickVirtualForeignName(
    nat,
    rng,
    collectUsedPlayerNames(Object.values(next.players), next.virtualForeignMarket ?? [])
  );
  const scoutUsedUrls = collectUsedVirtualPortraitUrls(next.players, next.virtualForeignMarket);
  const scoutPortraitUrl = allocateUniqueVirtualForeignPortraitUrl(
    nat,
    cfg.category,
    scoutUsedUrls,
    `${scoutCandId}::${scoutCandName}`
  );
  const scoutNote = `${region} 현지 스카우트 단독 발굴 · 초기 KBO 적응도 ${initialAdaptation}% 예상`;
  const scoutHand = resolveForeignCandidateHandedness({
    id: scoutCandId,
    name: scoutCandName,
    role: isPitcher ? '투수' : '타자',
    position: pos,
    scoutingNote: scoutNote,
  });
  const cand: VirtualForeignPoolItem = {
    id: scoutCandId,
    name: scoutCandName,
    nationality: nat,
    previousLeagueClub: getScoutedPreviousClub(scoutCandId, nat),
    category: cfg.category,
    role: isPitcher ? '투수' : '타자',
    position: pos,
    throws: scoutHand.throws,
    bats: scoutHand.bats,
    age: rng.int(25, 31),
    ability,
    potential,
    scoutConfidence: rng.next() < 0.65 ? '정밀' : '보통',
    initialAdaptation,
    suggestedTotalUsd: totalUsd,
    suggestedSigningBonusUsd: bonusUsd,
    suggestedSalaryUsd: salaryUsd,
    scoutingNote: scoutNote,
    isVirtual: true,
    portraitUrl: scoutPortraitUrl,
  };

  // In offseason or paused (or after final regular-season game), complete immediately; during regular season complete in 2 series (clamped to season end)
  const immediate = next.phase !== 'REGULAR_SEASON' || next.gamesPlayed >= next.totalRegularGames;
  const mission: ScoutDispatchMission = {
    id: `sm-${Date.now()}`,
    region,
    costBillion: cfg.cost,
    dispatchedDate: getCareerCurrentIsoDate(next),
    completedRound: immediate ? next.gamesPlayed : Math.min(next.totalRegularGames, next.gamesPlayed + 6),
    status: immediate ? '완료' : '진행중',
    discoveredCandidate: cand,
  };

  next.scoutMissions!.unshift(mission);
  if (immediate) {
    if (!next.virtualForeignMarket) next.virtualForeignMarket = [];
    next.virtualForeignMarket.unshift(cand);
  }

  next.transactionLogs.unshift({
    id: `tx-scout-disp-${Date.now()}`,
    date: mission.dispatchedDate,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `해외 스카우트 파견: ${region} (-${cfg.cost}억 원)${immediate ? ` → ${cand.name} 즉시 발굴` : ' (2시리즈 후 리포트 도착)'}`,
  });

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * KBO 공식 국가대표 국제대회별 FA 보상일수 산정 (#8)
 * - WBC: 기본 10일 / 4강 30일 / 준우승 40일 / 우승 60일
 * - 올림픽: 기본 10일 / 4강 20일 / 동메달 35일 / 은메달 45일 / 금메달 60일
 * - 프리미어12: 기본 10일 / 4강 20일 / 준우승 30일 / 우승 40일
 * - 아시안게임: 기본 10일 / 은메달 15일 / 금메달 25일
 * - APBC: 기본 5일 / 준우승 10일 / 우승 15일
 */
export function computeNationalTeamCompensationDays(
  tournamentKey: string,
  resultTitle: string
): { days: number; ruleLabel: string } {
  const key = tournamentKey.toUpperCase();
  const isGold = resultTitle.includes('우승') || resultTitle.includes('금메달');
  const isSilver = resultTitle.includes('준우승') || resultTitle.includes('은메달');
  const isBronze = resultTitle.includes('동메달');
  const isSemi = resultTitle.includes('4강');
  const isQuarter = resultTitle.includes('8강');

  if (key.includes('WBC')) {
    if (isGold) return { days: 60, ruleLabel: 'WBC 우승 (기본 10 + 성적 50 = 60일)' };
    if (isSilver) return { days: 40, ruleLabel: 'WBC 준우승 (기본 10 + 성적 30 = 40일)' };
    if (isSemi) return { days: 30, ruleLabel: 'WBC 4강 (기본 10 + 성적 20 = 30일)' };
    if (isQuarter) return { days: 20, ruleLabel: 'WBC 8강 (기본 10 + 성적 10 = 20일)' };
    return { days: 10, ruleLabel: 'WBC 참가 기본 보상 10일' };
  }
  if (key.includes('OLY') || tournamentKey.includes('올림픽')) {
    if (isGold) return { days: 60, ruleLabel: '올림픽 금메달 (최대 60일)' };
    if (isSilver) return { days: 40, ruleLabel: '올림픽 은메달 (40일)' };
    if (isBronze) return { days: 30, ruleLabel: '올림픽 동메달 (30일)' };
    if (isSemi) return { days: 20, ruleLabel: '올림픽 4강 (20일)' };
    return { days: 10, ruleLabel: '올림픽 참가 기본 10일' };
  }
  if (key.includes('P12') || tournamentKey.includes('프리미어12')) {
    if (isGold) return { days: 40, ruleLabel: '프리미어12 우승 (40일)' };
    if (isSilver) return { days: 30, ruleLabel: '프리미어12 준우승 (30일)' };
    if (isSemi) return { days: 20, ruleLabel: '프리미어12 4강 (20일)' };
    return { days: 10, ruleLabel: '프리미어12 참가 기본 10일' };
  }
  if (key.includes('-AG') || tournamentKey.includes('아시안게임')) {
    if (isGold) return { days: 25, ruleLabel: '아시안게임 금메달 (25일)' };
    if (isSilver) return { days: 15, ruleLabel: '아시안게임 은메달 (15일)' };
    return { days: 10, ruleLabel: '아시안게임 참가 기본 10일' };
  }
  // APBC
  if (isGold) return { days: 15, ruleLabel: 'APBC 우승 (15일)' };
  if (isSilver) return { days: 10, ruleLabel: 'APBC 준우승 (10일)' };
  return { days: 5, ruleLabel: 'APBC 참가 기본 5일' };
}

/**
 * 5대 지표 기반 구단주 다면 단장 평가 리포트 (실시간 예상 & 시즌 종료 확정 공통) (#2)
 * 1) 성적 목표 달성 (40점)
 * 2) 재정 건전성 · 경쟁균형세 준수 (20점)
 * 3) 유망주 육성 · 미래 가치 (15점)
 * 4) 팬 만족도 · 관중 · 라이벌전 (15점)
 * 5) 선수단 기강 · 리더십 · 프랜차이즈 예우 (10점)
 */
export function computeLiveOwnerEvaluationReport(career: CareerSave): OwnerEvaluationBreakdown {
  const teamId = career.playerTeamId;
  const evalState = career.ownerEval ?? buildInitialOwnerEval(teamId, career.season);
  const team = career.teams[teamId];
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const myRow = standings.find((r) => r.teamId === teamId);
  const finalRank = myRow?.rank ?? Math.min(10, Math.max(1, KBO_TEAMS[teamId].prevRank2025));
  const isChamp = career.postseason?.champion === teamId;
  const madePs = finalRank <= 5;

  const highlights: string[] = [];
  const concerns: string[] = [];

  // 1. 성적 목표 달성 (0..40)
  let performanceScore = 24;
  if (isChamp) {
    performanceScore = 40;
    highlights.push('한국시리즈 우승 달성 — 구단 최고 영예 (성적 만점)');
  } else {
    const gap = evalState.targetRank - finalRank; // positive = better than target
    performanceScore = Math.max(4, Math.min(38, 26 + gap * 4 + (madePs ? 3 : -2)));
    if (gap >= 1) {
      highlights.push(`구단주 목표(${evalState.targetRank}위 이내) 초과 달성 — 현재 ${finalRank}위`);
    } else if (gap === 0) {
      highlights.push(`구단주 순위 목표(${evalState.targetRank}위) 정확히 부합`);
    } else if (gap <= -2) {
      concerns.push(`목표(${evalState.targetRank}위 이내) 대비 ${Math.abs(gap)}계단 부진 (${finalRank}위)`);
    }
  }

  // 2. 재정 건전성 및 경쟁균형세 준수 (0..20)
  const netProfit = career.finances.seasonRevenueBillion - career.finances.seasonExpenseBillion;
  const capSummary = computeSalaryCapSummary(career, teamId);
  let financeScore = 13;
  if (netProfit >= 15) {
    financeScore += 5;
    highlights.push(`탄탄한 흑자 경영 (시즌 순수익 +${netProfit.toFixed(1)}억 원)`);
  } else if (netProfit >= 0) {
    financeScore += 2;
  } else if (netProfit < -25) {
    financeScore -= 5;
    concerns.push(`대규모 재정 적자 (${netProfit.toFixed(1)}억 원) — 비용 구조 개선 요구`);
  } else if (netProfit < -10) {
    financeScore -= 2;
  }
  if (capSummary.overCapBillion > 0) {
    financeScore -= capSummary.exceedCount >= 3 ? 7 : capSummary.exceedCount === 2 ? 4 : 2;
    concerns.push(
      `경쟁균형세 상한 ${capSummary.overCapBillion.toFixed(1)}억 초과 (예상 제재금 ${capSummary.luxuryTaxBillion.toFixed(1)}억)`
    );
  } else if (capSummary.underFloorBillion > 0) {
    financeScore -= 4;
    concerns.push(`경쟁균형세 하한액 ${capSummary.underFloorBillion.toFixed(1)}억 미달 (투자 부족 경고)`);
  } else {
    financeScore += 2;
  }
  financeScore = Math.max(2, Math.min(20, financeScore));

  // 3. 유망주 육성 및 선수단 미래 가치 (0..15)
  const myActive = Object.values(career.players).filter(
    (p) => p.teamId === teamId && (p.rosterTier === '1군' || p.rosterTier === '2군') && !isMilitaryServing(p.militaryStatus)
  );
  const youngCore = myActive.filter((p) => p.age <= 25 && p.ability >= 68);
  const grownCount = (career.growthLogs ?? []).filter((g) => g.teamId === teamId && g.delta > 0).length;
  let developmentScore = Math.min(15, Math.max(4, 6 + Math.min(5, youngCore.length) + Math.min(4, Math.floor(grownCount / 3))));
  if (youngCore.length >= 5) {
    highlights.push(`만 25세 이하 즉시전력 유망주 ${youngCore.length}명 확보 — 미래 전력 우수`);
  } else if (youngCore.length <= 1) {
    concerns.push('만 25세 이하 1군급 차세대 핵심 자원 부족');
  }

  // 4. 팬 만족도 · 관중 · 라이벌전 (0..15)
  const fanSent = team?.fanSentiment ?? 65;
  const pop = team?.popularity ?? 68;
  const rivalries = getTeamRivalries(career, teamId);
  let rivalNetWins = 0;
  for (const rv of rivalries) {
    const myW = rv.teamA === teamId ? rv.seasonWinsA : rv.seasonWinsB;
    const oppW = rv.teamA === teamId ? rv.seasonWinsB : rv.seasonWinsA;
    rivalNetWins += myW - oppW;
  }
  let fanScore = Math.round(((fanSent + pop) / 200) * 12) + (rivalNetWins > 0 ? 3 : rivalNetWins < -2 ? -2 : 1);
  fanScore = Math.max(2, Math.min(15, fanScore));
  if (fanSent >= 78) {
    highlights.push(`뜨거운 팬심(지지율 ${fanSent}) 및 구단 흥행 호조`);
  } else if (fanSent <= 45) {
    concerns.push(`팬 만족도 급락(${fanSent}/100) — 구단 이미지 회복 필요`);
  }
  if (rivalNetWins >= 3) {
    highlights.push(`주요 라이벌 상대전적 우세 (+${rivalNetWins}승)`);
  }

  // 5. 선수단 기강 · 리더십 · 프랜차이즈 예우 (0..10)
  const unresolvedComplaints = (career.complaints ?? []).filter((c) => !c.resolved).length;
  const atmBonus =
    team?.atmosphere === '좋음'
      ? 3
      : team?.atmosphere === '보통' || team?.atmosphere === '평가 대기'
      ? 1
      : -2;
  const repBonus = (team?.clubReputation ?? 70) >= 75 ? 2 : (team?.clubReputation ?? 70) < 55 ? -2 : 0;
  let leadershipScore = Math.max(1, Math.min(10, 6 + atmBonus + repBonus - unresolvedComplaints * 2));
  if (unresolvedComplaints >= 2) {
    concerns.push(`미해결 선수단 불만 ${unresolvedComplaints}건 누적 — 클럽하우스 관리 필요`);
  }

  const acqEval = computeAcquisitionAndTradeScore(career, teamId);
  if (acqEval.highlight) highlights.push(acqEval.highlight);
  if (acqEval.concern) concerns.push(acqEval.concern);
  const acqAdj = Math.round((acqEval.score - 5) * 0.4);
  leadershipScore = Math.max(1, Math.min(10, leadershipScore + acqAdj));

  const totalScore = Math.max(
    0,
    Math.min(
      100,
      performanceScore +
        financeScore +
        developmentScore +
        fanScore +
        leadershipScore
    )
  );

  let projectedGrade: OwnerEvaluationBreakdown['projectedGrade'] = 'B';
  let budgetDirective = '현행 구단 예산 기조 유지 및 효율적 전력 보강';
  let nextSeasonBudgetDeltaPct = 0;

  if (isChamp || totalScore >= 86) {
    projectedGrade = 'S';
    budgetDirective = '전폭적 우승 지원 — 차기 시즌 선수단·FA 투자 예산 +15% 확대 승인';
    nextSeasonBudgetDeltaPct = 15;
  } else if (totalScore >= 74) {
    projectedGrade = 'A';
    budgetDirective = '우수한 구단 운영 — 차기 시즌 전력 보강 예산 +8% 증액';
    nextSeasonBudgetDeltaPct = 8;
  } else if (totalScore >= 58) {
    projectedGrade = 'B';
    budgetDirective = '안정적 목표 이행 — 차기 시즌 기준 예산 유지';
    nextSeasonBudgetDeltaPct = 0;
  } else if (totalScore >= 42) {
    projectedGrade = 'C';
    budgetDirective = '성적·운영 경고 — 차기 시즌 예산 -8% 긴축 및 확실한 반등 요구';
    nextSeasonBudgetDeltaPct = -8;
  } else if (getGmDismissalProtection(career, evalState.season)) {
    // 해고 금지 모드 · 신생구단 창단 초기 유예: 해임 대신 경고 유임
    projectedGrade = 'C';
    budgetDirective = career.gmDismissalDisabled
      ? '성적·운영 경고 (해고 금지 모드로 유임) — 차기 시즌 예산 -8% 긴축'
      : `신생구단 창단 초기 유예(${EXPANSION_GM_GRACE_LAST_SEASON}시즌까지)로 유임 — 차기 시즌 예산 -8% 긴축`;
    nextSeasonBudgetDeltaPct = -8;
  } else {
    projectedGrade = 'F';
    budgetDirective = '신임 상실 — 단장 해임 및 경영진 쇄신 검토';
    nextSeasonBudgetDeltaPct = -15;
  }

  return {
    performanceScore,
    financeScore,
    developmentScore,
    fanScore,
    leadershipScore,
    acquisitionScore: acqEval.score,
    totalScore,
    projectedGrade,
    highlights: highlights.slice(0, 4),
    concerns: concerns.slice(0, 4),
    budgetDirective,
    nextSeasonBudgetDeltaPct,
  };
}

/**
 * 구단주 시즌 종료 평가 & 해임 시 타 구단 이직 (#26 + #2 다면 평가 개선)
 */
export function evaluateSeasonOwnerGrade(next: CareerSave): void {
  ensureFranchiseState(next);
  const evalState = next.ownerEval!;
  const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  const myRow = standings.find((r) => r.teamId === next.playerTeamId);
  const finalRank = myRow?.rank ?? 5;
  const isChamp = next.postseason.champion === next.playerTeamId;
  const netProfit = next.finances.seasonRevenueBillion - next.finances.seasonExpenseBillion;

  const breakdown = computeLiveOwnerEvaluationReport(next);
  evalState.breakdown = breakdown;

  let grade: OwnerEvaluationState['lastSeasonGrade'] = breakdown.projectedGrade;
  let verdict: OwnerEvaluationState['lastSeasonVerdict'] = '재계약';
  let comment = '';
  let trustDelta = 0;

  if (isChamp || grade === 'S') {
    grade = 'S';
    verdict = '장기 재계약';
    trustDelta = 24;
    comment = `종합 ${breakdown.totalScore}점(S등급)! ${isChamp ? '한국시리즈 우승과 함께 ' : ''}성적·재정·육성 전반에서 완벽한 성과를 거뒀습니다. ${breakdown.budgetDirective}.`;
  } else if (grade === 'A') {
    verdict = '장기 재계약';
    trustDelta = 14;
    comment = `종합 ${breakdown.totalScore}점(A등급) — 정규시즌 ${finalRank}위 및 구단 운영 전반이 구단주 기대를 상회했습니다. ${breakdown.budgetDirective}.`;
  } else if (grade === 'B') {
    verdict = '재계약';
    trustDelta = 6;
    comment = `종합 ${breakdown.totalScore}점(B등급) — 정규시즌 ${finalRank}위 · 시즌 순수익 ${netProfit >= 0 ? '+' : ''}${netProfit.toFixed(1)}억 원으로 안정적인 시즌을 보냈습니다.`;
  } else if (grade === 'C' || (finalRank <= evalState.targetRank + 2 && evalState.ownerTrust >= 38)) {
    grade = 'C';
    verdict = '유임 (경고)';
    trustDelta = -12;
    comment = `종합 ${breakdown.totalScore}점(C등급) — 정규시즌 ${finalRank}위(${breakdown.concerns[0] ?? '목표 미달'})로 경고를 받았습니다. ${
      breakdown.totalScore < 42 && getGmDismissalProtection(next, evalState.season)
        ? `${breakdown.budgetDirective}.`
        : '차기 시즌 반등이 필수입니다.'
    }`;
  } else {
    grade = 'F';
    verdict = '해임 통보';
    trustDelta = -30;
    comment = `종합 ${breakdown.totalScore}점(F등급) — 정규시즌 ${finalRank}위 부진과 다면 평가 미달로 구단주가 단장 교체를 결정했습니다. 타 KBO 구단에 지원해 새 도전을 시작할 수 있습니다.`;
  }

  evalState.lastSeasonGrade = grade;
  evalState.lastSeasonVerdict = verdict;
  evalState.evaluationComment = comment;
  evalState.ownerTrust = Math.max(5, Math.min(100, evalState.ownerTrust + trustDelta));
  evalState.isFired = grade === 'F';
  if (evalState.isFired) {
    next.gmJobOffers = generateGmJobOffers(next);
  }
  recordGmSeasonEvaluationInPlace(next, {
    grade,
    verdict,
    totalScore: breakdown.totalScore,
    acquisitionScore: breakdown.acquisitionScore ?? 6,
    isFired: Boolean(evalState.isFired),
  });
  if (evalState.isFired) {
    queueMediaInterviewInPlace(next, 'GM_TRANSFER_OR_FIRED', {
      detailNote: `${KBO_TEAMS[next.playerTeamId].name} 단장 경질 통보 이후 차기 행보`,
    });
  } else if (grade === 'C') {
    queueMediaInterviewInPlace(next, 'GOAL_MISSED', {
      rank: finalRank,
      targetRank: evalState.targetRank,
    });
  }

  // 차기 시즌 구단주 성과급/지원금 반영 (현금 운용 모드일 때)
  if (next.finances.cashBalanceBillion !== null && (grade === 'S' || grade === 'A')) {
    const bonusGrant = grade === 'S' ? 20 : 10;
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion + bonusGrant).toFixed(2));
  }

  pushNews(next, {
    date: `${next.season}-11-02`,
    category: '구단사건',
    headline: `[구단주 평가] ${KBO_TEAMS[next.playerTeamId].name} 단장 시즌 성적표 [${grade}등급 · ${breakdown.totalScore}점] — ${verdict}`,
    body: `${comment} (성적 ${breakdown.performanceScore}/40 · 재정 ${breakdown.financeScore}/20 · 육성 ${breakdown.developmentScore}/15 · 팬심 ${breakdown.fanScore}/15 · 기강 ${breakdown.leadershipScore}/10)`,
    teamId: next.playerTeamId,
    isHighlight: true,
  });
}

export function applyToNewTeamAsGm(
  career: CareerSave,
  newTeamId: TeamId
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (newTeamId === career.playerTeamId) {
    throw new Error('이미 지휘 중인 구단입니다. 다른 KBO 구단을 선택하세요.');
  }
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const oldTeam = next.playerTeamId;
  transferPlayerClubFinancesInPlace(next, oldTeam, newTeamId);
  reconcileSecondaryDraftOnTeamChangeInPlace(next);
  if (next.tradeBlock) {
    next.tradeBlock.playerIds = [];
  }
  if (Array.isArray(next.incomingTradeOffers)) {
    next.incomingTradeOffers = [];
  }
  if (next.pendingFaProtection) {
    next.pendingFaProtection = null;
  }
  if (Array.isArray(next.pendingFaCompensationPicks)) {
    next.pendingFaCompensationPicks = [];
  }
  next.label = `${KBO_TEAMS[newTeamId].name} ${next.season} GM`;
  next.ownerEval = buildInitialOwnerEval(newTeamId, next.season);
  next.complaints = [];
  next.coachSwapReports = [];
  next.gmJobOffers = [];
  recordGmClubTransferInPlace(next, oldTeam, newTeamId, 3);
  queueMediaInterviewInPlace(next, 'GM_TRANSFER_OR_FIRED', {
    detailNote: `${KBO_TEAMS[oldTeam].shortName}에서 ${KBO_TEAMS[newTeamId].name} 신임 단장으로의 이직`,
  });
  for (const ev of next.clubEvents ?? []) {
    if (!ev.resolved) {
      ev.resolved = true;
      ev.resolutionSummary = '단장 구단 이적으로 이전 구단 미처리 사건 자동 종결';
    }
  }
  for (const po of next.staffPoachingOffers ?? []) {
    if (!po.resolved) {
      po.resolved = true;
      po.outcome = '단장 구단 이적으로 이전 구단 코치 제안 자동 종결';
    }
  }

  pushNews(next, {
    date: getCareerCurrentIsoDate(next),
    category: '이적·계약',
    headline: `[단장 부임] ${next.gmName} 단장, ${KBO_TEAMS[oldTeam].shortName} 떠나 ${KBO_TEAMS[newTeamId].name} 신임 단장 취임`,
    body: `${KBO_TEAMS[newTeamId].name}이(가) 새 시즌 도약을 위해 ${next.gmName} 단장을 영입했습니다. 새 목표: ${next.ownerEval.targetRankLabel}`,
    teamId: newTeamId,
    isHighlight: true,
  });

  next.transactionLogs.unshift({
    id: `tx-gm-move-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '계약',
    teamId: newTeamId,
    summary: `단장 구단 이적: ${KBO_TEAMS[oldTeam].name} → ${KBO_TEAMS[newTeamId].name}`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 선수 실제 통산 기록 및 수상 이력을 기반으로 현실적인 영구결번 업적 문구 자동 생성 (#7)
 */
export function buildRealisticRetirementAchievement(player: Player, career: CareerSave): string {
  ensurePlayerRichMetadata(player);
  const live = getLiveCareerStats(player);
  const awardsCount = career.awardsHistory.reduce((acc, a) => {
    let cnt = 0;
    if (a.mvp?.playerId === player.id) cnt++;
    if (a.koreanSeriesMvp?.playerId === player.id) cnt++;
    if (a.choiDongWon?.playerId === player.id) cnt++;
    if (a.goldenGloves.some((g) => g.playerId === player.id)) cnt++;
    return acc + cnt;
  }, 0);
  const champCount = (career.championHistory ?? []).filter(
    (c) => !c.isHistoricalBaseline && c.championTeamId === player.teamId
  ).length;

  const honorTags: string[] = [];
  if (awardsCount > 0) honorTags.push(`주요 수상 ${awardsCount}회`);
  if (champCount > 0) honorTags.push(`한국시리즈 우승 ${champCount}회`);
  const honorSuffix = honorTags.length > 0 ? ` · ${honorTags.join(', ')}` : '';

  const careerWar = estimatePlayerCareerWar(player);
  const warSuffix = ` · 통산 WAR ${careerWar.toFixed(1)}`;

  if (player.role === '타자') {
    const b = live as CareerBatterStats;
    const avg = calcAVG(b.H, b.AB);
    const avgStr = avg !== null ? avg.toFixed(3).replace(/^0/, '') : '.000';
    return `${KBO_TEAMS[player.teamId].shortName} 통산 ${b.seasons}시즌 ${b.G.toLocaleString()}경기 타율 ${avgStr} ${b.H.toLocaleString()}안타 ${b.HR}홈런 ${b.RBI.toLocaleString()}타점${warSuffix}${honorSuffix}`;
  }

  const p = live as CareerPitcherStats;
  const era = calcERA(p.ER, p.outs);
  const eraStr = era !== null ? era.toFixed(2) : '-';
  const svPart = p.SV >= 20 ? ` ${p.SV}세이브` : '';
  return `${KBO_TEAMS[player.teamId].shortName} 통산 ${p.seasons}시즌 ${p.G.toLocaleString()}경기 ${p.W}승${svPart} ${p.SO.toLocaleString()}탈삼진 평균자책점 ${eraStr}${warSuffix}${honorSuffix}`;
}

/**
 * 영구결번 지정 & 은퇴 레전드 명예의 전당 헌액 (#7, #31)
 * - 공식 기준: 통산 WAR 60.0 이상 & 구단 소속 9~10시즌 이상
 */
export function retirePlayerUniformNumber(
  career: CareerSave,
  playerName: string,
  position: Position,
  uniformNumber: number,
  careerSummary?: string,
  playerId?: string,
  /** 단장 직권: WAR·소속 시즌·원클럽맨 기준 미달이어도 지정 */
  gmOverride = false
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (!playerName.trim()) throw new Error('영구결번 지정 선수 이름을 입력하세요.');
  if (uniformNumber < 0 || uniformNumber > 99) throw new Error('등번호는 0~99 사이여야 합니다.');

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const exists = next.leagueHistory!.retiredNumbers.some(
    (r) => r.teamId === next.playerTeamId && r.number === uniformNumber
  );
  if (exists) {
    throw new Error(`등번호 ${uniformNumber}번은 이미 우리 구단 영구결번으로 지정되어 있습니다.`);
  }

  const matchedPlayer =
    (playerId ? next.players[playerId] : undefined) ??
    Object.values(next.players).find(
      (p) => p.teamId === next.playerTeamId && p.name === playerName.trim()
    );

  if (matchedPlayer) {
    const review = evaluateRetiredNumberReview(next, matchedPlayer);
    if (!review.eligible && !gmOverride) {
      if (review.isOneClubMan === false) {
        const clubLabel = (review.kboClubs ?? []).map((id) => KBO_TEAMS[id]?.shortName ?? id).join('·');
        throw new Error(
          `${matchedPlayer.name} 선수는 KBO 타 구단 이적 이력${clubLabel ? `(${clubLabel})` : ''}이 있어 영구결번 지정이 불가합니다. KBO 한 구단 원클럽맨(APB 경력 무관)만 영구결번할 수 있습니다.`
        );
      }
      throw new Error(
        `${matchedPlayer.name} 선수는 영구결번 기준(KBO 원클럽맨 · 통산 WAR ${RETIRED_NUMBER_MIN_CAREER_WAR.toFixed(1)} 이상 · 구단 ${RETIRED_NUMBER_MIN_CLUB_TENURE}~10시즌 이상)을 충족하지 못했습니다. (현재 WAR ${(review.careerWar ?? 0).toFixed(1)} · 구단 ${review.tenureSeasons ?? 0}시즌)`
      );
    }
  }

  const autoSummary = matchedPlayer
    ? buildRealisticRetirementAchievement(matchedPlayer, next)
    : `${KBO_TEAMS[next.playerTeamId].name} 프랜차이즈 레전드 (${position} · No.${uniformNumber})`;
  const finalSummary = careerSummary?.trim() ? careerSummary.trim() : autoSummary;

  next.leagueHistory!.retiredNumbers.unshift({
    teamId: next.playerTeamId,
    number: uniformNumber,
    playerName: playerName.trim(),
    position,
    retiredSeason: next.season,
    careerSummary: finalSummary,
  });

  // 본인은 은퇴할 때까지 자신의 번호를 계속 착용
  if (matchedPlayer && matchedPlayer.teamId === next.playerTeamId && matchedPlayer.uniformNumber === uniformNumber) {
    matchedPlayer.honoredRetiredNumber = { teamId: next.playerTeamId, number: uniformNumber };
  }
  // Strictly reassign EVERY active player on this team wearing this newly retired number (including any other retired numbers)
  enforceNoRetiredUniformNumbers(next.players, getRetiredNumbersMap(next));

  // 구단 명예의 전당(clubLegendsHof) 및 은퇴식(retirementCeremonies) 상태 동기화
  ensureClubLegendsHallOfFameInPlace(next);
  if (matchedPlayer) {
    const existingClubHof = next.clubLegendsHof?.find((l) => l.playerId === matchedPlayer.id);
    if (existingClubHof) {
      existingClubHof.retiredNumberApproved = true;
    } else {
      inductPlayerToClubLegendsHofInPlace(next, matchedPlayer, true);
    }
    const cer = (next.retirementCeremonies ?? []).find((c) => c.playerId === matchedPlayer.id);
    if (cer) {
      cer.numberRetired = true;
      cer.acknowledged = true;
    }
  }

  // pushNews 내부에서 fanSentimentImpact(+4)를 자동 반영하므로 수동 중복 가산 금지
  pushNews(next, {
    date: getCareerCurrentIsoDate(next),
    category: '수상·이달의선수',
    headline: `[영구결번] ${KBO_TEAMS[next.playerTeamId].name}, No.${uniformNumber} ${playerName} 영구결번 헌정`,
    body: `${finalSummary}. 구단 역사에 큰 발자취를 남긴 ${playerName} 선수의 등번호 ${uniformNumber}번이 단장 결재로 영구결번으로 지정되었습니다.`,
    teamId: next.playerTeamId,
    isHighlight: true,
    fanSentimentImpact: 4,
    attendanceImpactPct: 3,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function inductRetiredLegendsToHof(next: CareerSave, retiredPlayers: Player[]): void {
  ensureFranchiseState(next);
  for (const p of retiredPlayers) {
    const careerWar = estimatePlayerCareerWar(p);
    const review = evaluateRetiredNumberReview(next, p);

    if (careerWar >= 35 || p.ability >= 78 || (p.serviceYears >= 12 && p.ability >= 72)) {
      const already = next.leagueHistory!.hallOfFame.some((h) => h.playerId === p.id);
      if (!already) {
        next.leagueHistory!.hallOfFame.unshift({
          playerId: p.id,
          playerName: p.name,
          teamId: p.teamId,
          position: p.position,
          inductedSeason: next.season,
          careerSummary: `${p.serviceYears}시즌 활약 · 통산 WAR ${careerWar.toFixed(1)} · ${p.position}`,
        });
      }
    }

    // AI 구단 소속 은퇴 레전드가 영구결번 공식 기준(통산 WAR 60+ · 구단 9~10시즌+)을 충족하면 자동 영구결번 헌정
    let retiredApproved = false;
    if (
      p.teamId !== next.playerTeamId &&
      review.eligible &&
      p.uniformNumber !== undefined &&
      p.uniformNumber <= 99
    ) {
      const alreadyRetired = next.leagueHistory!.retiredNumbers.some(
        (r) => r.teamId === p.teamId && r.number === p.uniformNumber
      );
      if (alreadyRetired) {
        retiredApproved = true;
      } else {
        const ach = buildRealisticRetirementAchievement(p, next);
        next.leagueHistory!.retiredNumbers.unshift({
          teamId: p.teamId,
          number: p.uniformNumber,
          playerName: p.name,
          position: p.position,
          retiredSeason: next.season,
          careerSummary: ach,
        });
        retiredApproved = true;
        enforceNoRetiredUniformNumbers(next.players, getRetiredNumbersMap(next));
        pushNews(next, {
          date: `${next.season}-11-18`,
          category: '수상·이달의선수',
          headline: `[영구결번] ${KBO_TEAMS[p.teamId].name}, 레전드 ${p.name} No.${p.uniformNumber} 영구결번 지정`,
          body: `${ach}. 통산 WAR ${careerWar.toFixed(1)} · 구단 ${review.tenureSeasons ?? p.serviceYears}시즌의 위대한 발자취를 남긴 ${p.name}의 등번호가 영구결번으로 지정되었습니다.`,
          teamId: p.teamId,
          isHighlight: true,
        });
      }
    }

    // AI 구단 프랜차이즈 스타/레전드도 구단 레전드 명예의 전당(clubLegendsHallOfFame)에 자동 헌액
    ensureClubLegendsHallOfFameInPlace(next);
    inductPlayerToClubLegendsHofInPlace(next, p, retiredApproved);
  }
}

/**
 * 오프시즌 4단계 진행 (#35, #36)
 * 1. AWARDS_AND_EVAL (시상식·구단주/감독 평가)
 * 2. DOMESTIC_CONTRACTS (국내 선수 재계약·옵션 행사)
 * 3. FOREIGN_MARKET (외국인 재계약·신규 영입·해외 스카우트)
 * 4. ROOKIE_DRAFT (전년도 성적 역순 신인 드래프트)
 */
export function advanceOffseasonStep(
  career: CareerSave,
  targetStep: OffseasonStep
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  next.offseasonStep = targetStep;
  if (
    next.postseason?.champion ||
    !next.nextSeasonDraftOrder ||
    next.nextSeasonDraftOrder.length !== getActiveTeamIds(next).length
  ) {
    next.nextSeasonDraftOrder = computeReverseDraftOrder(next);
  }

  // When entering Step 4 (ROOKIE_DRAFT), initialize next season's draft strictly in reverse order of finished season
  if (targetStep === 'ROOKIE_DRAFT') {
    const nextDraftSeason = next.season + 1;
    if (next.draftState.season !== nextDraftSeason) {
      ensureCompetitiveBalanceState(next);
      const penaltyRes = applyCompetitiveBalanceDraftPenalties(
        next,
        nextDraftSeason,
        next.nextSeasonDraftOrder
      );
      next.draftState = createFreshDraftState(
        nextDraftSeason,
        next.seed + nextDraftSeason * 13,
        penaltyRes.baseOrder,
        {
          isExpansion11: isExpansionCareer(next),
          round1OrderOverride: penaltyRes.penaltyNotes.length > 0 ? penaltyRes.round1Order : undefined,
        }
      );
      if (penaltyRes.penaltyNotes.length > 0) {
        next.draftState.round1DraftOrder = penaltyRes.round1Order;
        next.draftState.round1PenaltyNotes = penaltyRes.penaltyNotes;
      }
      next.draftState.candidates = integrateAmateurAndOverseasIntoDraftCandidates(
        next,
        next.draftState.candidates,
        nextDraftSeason
      );
      injectUndraftedUlsanPlayersIntoDraft(next, next.draftState);
      ensureDraftPickProvenanceInPlace(next);
      const r1Order = next.draftState.round1DraftOrder ?? next.draftState.draftOrder;
      const isRolledOverWinter = next.offseasonRolledOverSeason === next.season;
      const teamLabel = (tid: TeamId) => KBO_TEAMS[tid]?.shortName ?? tid;
      pushNews(next, {
        date: isRolledOverWinter ? (next.currentDate ?? `${next.season}-01-20`) : `${next.season}-11-20`,
        category: '이적·계약',
        headline: isRolledOverWinter
          ? `[${nextDraftSeason} 신인 드래프트 순번 확정] ${next.season}년 9월 15일 개막 예정 (1R 1순위 ${teamLabel(r1Order[0])})`
          : `[${nextDraftSeason} 신인 드래프트 개막] ${next.season}시즌 성적 역순 지명 시작 (1R 1순위 ${teamLabel(r1Order[0])})`,
        body: `1R 지명 순서: ${r1Order.map((tid, idx) => `${idx + 1}순위 ${teamLabel(tid)}`).join(' → ')}${
          isRolledOverWinter ? ` / 공식 지명은 ${next.season}년 9월 15일부터 시작됩니다.` : ''
        }${
          penaltyRes.penaltyNotes.length > 0
            ? ` / 경쟁균형세 제재 반영: ${penaltyRes.penaltyNotes.map((n) => `${teamLabel(n.teamId)}(${n.fromPick}→${n.toPick}순위)`).join(', ')}`
            : ''
        }`,
        teamId: next.playerTeamId,
        isHighlight: true,
      });
    }
  }

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function exercisePlayerOption(
  career: CareerSave,
  playerId: string,
  exercise: boolean
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const pCur = career.players[playerId];
  if (!pCur || pCur.teamId !== career.playerTeamId) throw new Error('선수를 찾을 수 없습니다.');
  if (!pCur.contract.optionType || pCur.contract.optionType === '없음') {
    throw new Error(`${pCur.name} 선수 계약에는 실행 가능한 옵션 조항이 없습니다.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const p = next.players[playerId];
  const optSal = p.contract.optionYearSalary ?? p.contract.annualSalary;

  if (exercise) {
    // 옵션 연봉은 해당 시즌 월별 급여 분할 정산(simulator.ts)으로 지급되므로 행사 시점에 이중 선차감하지 않음
    p.contract.yearsRemaining += 1;
    p.contract.years = Math.max((p.contract.years ?? 1) + 1, p.contract.yearsRemaining);
    p.contract.endSeason = (p.contract.endSeason ?? next.season) + 1;
    p.contract.annualSalary = optSal;
    p.contract.totalValue =
      p.contract.currency === 'USD'
        ? Math.round((p.contract.totalValue ?? 0) + optSal)
        : Number(((p.contract.totalValue ?? 0) + optSal).toFixed(2));
    p.contract.optionType = '없음';
    p.contract.optionYearSalary = undefined;
    p.contract.optionBuyoutBillion = undefined;
    p.contract.status = '확정';
    if (p.contract.pendingExtension && p.contract.pendingExtension.startSeason <= p.contract.endSeason) {
      const shift = p.contract.endSeason + 1 - p.contract.pendingExtension.startSeason;
      p.contract.pendingExtension = {
        ...p.contract.pendingExtension,
        startSeason: p.contract.pendingExtension.startSeason + shift,
        endSeason: p.contract.pendingExtension.endSeason + shift,
      };
    }
    p.morale = '만족';
  } else {
    const buyoutBillion =
      p.contract.currency === 'KRW' ? Math.max(0, p.contract.optionBuyoutBillion ?? 0) : 0;
    const declinedOptionType = p.contract.optionType;
    p.contract.optionType = '없음';
    p.contract.optionYearSalary = undefined;
    p.contract.optionBuyoutBillion = undefined;
    if (buyoutBillion > 0) {
      if (next.finances.cashBalanceBillion !== null) {
        next.finances.cashBalanceBillion = Number(
          (next.finances.cashBalanceBillion - buyoutBillion).toFixed(2)
        );
      }
      next.finances.seasonExpenseBillion = Number(
        (next.finances.seasonExpenseBillion + buyoutBillion).toFixed(2)
      );
      next.transactionLogs.unshift({
        id: `tx-buyout-${Date.now()}-${p.id}`,
        date: getCareerCurrentIsoDate(next),
        type: '재정',
        teamId: next.playerTeamId,
        summary: `[옵션 바이아웃 지급] ${p.name} ${declinedOptionType} 미행사 바이아웃 ${buyoutBillion.toFixed(1)}억 원 정산`,
      });
    }
    // 정규시즌·포스트시즌 진행 중에는 당해 시즌 보장 계약을 즉시 파기/이탈시키지 않고 옵션 조항만 포기
    const isInSeasonOptionDecline =
      next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON';
    const isRolledOverOffOpt =
      next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season;
    const minValidExtEndSeason = isRolledOverOffOpt ? next.season : next.season + 1;
    // 보장 잔여 기간이 2년 이상 남은 다년계약에서 옵션만 포기한 경우 기존 보장 계약은 유지
    if (!isInSeasonOptionDecline && (p.contract.yearsRemaining ?? 0) <= 1) {
      const hasFutureExt = Boolean(
        p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= minValidExtEndSeason
      );
      if (!hasFutureExt) {
        p.contract.status = '만료';
        p.contract.yearsRemaining = 0;
        const reqSeasons = getRequiredFaSeasons(p);
        const effRegDays = p.registrationDays ?? p.serviceYears * 145 + (p.nationalTeamBonusDays ?? 0);
        const isFa = p.category === '국내' && (p.serviceYears >= reqSeasons || effRegDays >= 145 * reqSeasons);
        if (isFa) {
          const prevTeam = p.teamId;
          p.formerTeamId = prevTeam;
          p.rosterTier = 'FA';
          p.gameDayActive = false;
          p.uniformNumber = undefined;
          p.contract.status = 'FA';
          p.contract.isFAEligible = true;
          p.contract.incentiveTarget = undefined;
          p.contract.incentiveTotalBillion = undefined;
          p.contract.incentiveBonusBillion = undefined;
          p.contract.incentivePaid = false;
          p.contract.optionBonusPaidBillion = 0;
          p.contract.pendingExtension = undefined;
          const ts = next.teams[prevTeam];
          const wasInLineup = Boolean(ts?.lineupOrder.includes(p.id));
          detachDepartedPlayerFromClubInPlace(next, p, prevTeam);
          syncActingCaptainInPlace(next, prevTeam);
          if (wasInLineup) {
            reconcileTeamLineupPositionsInPlace(next, prevTeam);
          }
        }
      }
    }
  }

  const optSalLabel =
    p.contract.currency === 'USD' ? `$${Math.round(optSal).toLocaleString()}` : `${optSal}억`;
  next.transactionLogs.unshift({
    id: `tx-opt-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '계약',
    teamId: next.playerTeamId,
    summary: `${p.name} 계약 옵션 ${
      exercise
        ? `실행 (+1년 · ${optSalLabel})`
        : p.rosterTier === 'FA'
        ? '미실행 (FA 전환 · 구단 자동 이탈)'
        : (p.contract.yearsRemaining ?? 0) > 0
        ? `미실행 (잔여 보장 ${p.contract.yearsRemaining}년 유지)`
        : '미실행 (만료 처리)'
    }`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * Helper to create empty career stats safely when needed
 */
export function resetStatsForNewSeason(p: Player): void {
  p.stats = p.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false);
  p.postseasonStats = p.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false);
  p.futuresStats = emptyFuturesStats();
  if (p.role === '투수') {
    p.lastPitchedRound = -5;
    p.lastPitchedDate = undefined;
    p.consecutivePitchDays = 0;
    p.recent3DayPitches = 0;
    p.recentPitchLog = [];
    p.starterUsageType = undefined;
  } else {
    p.lastPlayedRound = undefined;
    p.lastPlayedDate = undefined;
    p.benchIdleGames = 0;
  }
}

/**
 * #7: 부진·유망주 해외연수 (미국 드라이브라인 / 일본 미야자키 / 호주·대만 윈터리그)
 */
export interface OverseasTrainingProgramDef {
  id: OverseasTrainingRecord['programId'];
  name: string;
  location: string;
  costBillion: number;
  durationRounds: number;
  minAbilityGain: number;
  maxAbilityGain: number;
  effectSummary: string;
}

export const MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON = 2;
export const MAX_OVERSEAS_TRAINING_PER_PLAYER_SEASON = 1;
export const MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER = 2;

export function resolveOverseasTrainingSeasonKey(career: CareerSave): number {
  return career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
    ? career.season + 1
    : career.season;
}

export function getOverseasTrainingQuotaStatus(career: CareerSave): {
  seasonKey: number;
  clubUsedThisSeason: number;
  clubLimitPerSeason: number;
  clubRemainingThisSeason: number;
  playerSeasonCounts: Record<string, number>;
  playerCareerCounts: Record<string, number>;
} {
  const seasonKey = resolveOverseasTrainingSeasonKey(career);
  const playerSeasonCounts: Record<string, number> = {};
  const playerCareerCounts: Record<string, number> = {};
  let clubUsedThisSeason = 0;

  for (const rec of career.overseasTrainings ?? []) {
    playerCareerCounts[rec.playerId] = (playerCareerCounts[rec.playerId] ?? 0) + 1;
    // 구 세이브(rec.season 미기록)의 이미 복귀 완료된 기록은 과거 시즌 이력으로 간주해 이후 모든 시즌 한도를 영구 잠그지 않음
    const recSeason =
      typeof rec.season === 'number'
        ? rec.season
        : rec.status === '연수중'
        ? seasonKey
        : seasonKey - 1;
    if (recSeason === seasonKey) {
      playerSeasonCounts[rec.playerId] = (playerSeasonCounts[rec.playerId] ?? 0) + 1;
      if (rec.teamId === career.playerTeamId) {
        clubUsedThisSeason += 1;
      }
    }
  }

  return {
    seasonKey,
    clubUsedThisSeason,
    clubLimitPerSeason: MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON,
    clubRemainingThisSeason: Math.max(0, MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON - clubUsedThisSeason),
    playerSeasonCounts,
    playerCareerCounts,
  };
}

export const OVERSEAS_TRAINING_PROGRAMS: OverseasTrainingProgramDef[] = [
  {
    id: 'US_DRIVELINE',
    name: '미국 드라이브라인·애리조나 특훈',
    location: '미국 애리조나',
    costBillion: 5.5,
    durationRounds: 15,
    minAbilityGain: 1,
    maxAbilityGain: 2,
    effectSummary: '구속·타구속도 바이오메카닉 교정 · 능력치 +1~2 · 유망주 잠재력 +1(저확률) · 슬럼프 완전 해소',
  },
  {
    id: 'JP_MIYAZAKI',
    name: '일본 미야자키 교육리그 연수',
    location: '일본 미야자키',
    costBillion: 3.5,
    durationRounds: 12,
    minAbilityGain: 1,
    maxAbilityGain: 2,
    effectSummary: '제구·컨택 정밀 클리닉 · 능력치 +1(유망주 최대 +2) · 컨디션 대폭 상승 · 피로 완전 회복',
  },
  {
    id: 'AUS_WINTER',
    name: '호주 ABL·대만 윈터리그 파견',
    location: '호주·대만',
    costBillion: 2.5,
    durationRounds: 9,
    minAbilityGain: 1,
    maxAbilityGain: 1,
    effectSummary: '실전 감각 집중 회복 · 능력치 +1 · 슬럼프 탈출 · 빠른 9경기 복귀',
  },
];

export function sendPlayerToOverseasTraining(
  career: CareerSave,
  playerId: string,
  programId: OverseasTrainingRecord['programId']
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (career.phase === 'POSTSEASON') {
    throw new Error('포스트시즌 진행 중에는 해외연수를 파견할 수 없습니다. 시즌 종료 후 오프시즌에 파견하세요.');
  }
  const prog = OVERSEAS_TRAINING_PROGRAMS.find((x) => x.id === programId);
  if (!prog) throw new Error('유효하지 않은 해외연수 프로그램입니다.');
  const pCur = career.players[playerId];
  if (!pCur || pCur.teamId !== career.playerTeamId) throw new Error('해외연수를 보낼 소속 선수를 찾을 수 없습니다.');
  if (
    pCur.rosterTier === '은퇴' ||
    pCur.rosterTier === '해외이적' ||
    pCur.rosterTier === '제외후보' ||
    pCur.rosterTier === 'FA' ||
    isMilitaryServing(pCur.militaryStatus)
  ) {
    throw new Error('현재 상태에서는 해외연수를 파견할 수 없습니다.');
  }
  if (pCur.overseasTrainingLocation) {
    throw new Error(`${pCur.name} 선수는 이미 ${pCur.overseasTrainingLocation} 연수 중입니다.`);
  }
  if (pCur.injury) {
    throw new Error(`${pCur.name} 선수는 현재 부상 회복 중(${pCur.injury.daysRemaining}일 남음)이므로 해외연수를 파견할 수 없습니다.`);
  }
  if (isPlayerOnNationalTeamDuty(pCur, career.gamesPlayed)) {
    throw new Error(`${pCur.name} 선수는 현재 국가대표 소집 중이므로 해외연수를 파견할 수 없습니다.`);
  }
  const quota = getOverseasTrainingQuotaStatus(career);
  if (quota.clubRemainingThisSeason <= 0) {
    throw new Error(
      `${quota.seasonKey}시즌 구단 해외연수 파견 한도(시즌 최대 ${MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON}명)를 모두 사용했습니다.`
    );
  }
  if ((quota.playerSeasonCounts[playerId] ?? 0) >= MAX_OVERSEAS_TRAINING_PER_PLAYER_SEASON) {
    throw new Error(
      `${pCur.name} 선수는 ${quota.seasonKey}시즌 해외연수를 이미 다녀왔습니다 (선수당 시즌 1회 제한).`
    );
  }
  if ((quota.playerCareerCounts[playerId] ?? 0) >= MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER) {
    throw new Error(
      `${pCur.name} 선수는 통산 해외연수 최대 한도(커리어 ${MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER}회)에 도달했습니다.`
    );
  }
  if (career.finances.cashBalanceBillion !== null && career.finances.cashBalanceBillion < prog.costBillion) {
    throw new Error(
      `보유 자금(${career.finances.cashBalanceBillion.toFixed(2)}억)이 부족합니다 (필요: ${prog.costBillion}억 원).`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const rng = new SeededRng(next.rngState + Date.now() % 10000);
  const p = next.players[playerId];
  const t = next.teams[next.playerTeamId];

  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - prog.costBillion).toFixed(2));
    next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + prog.costBillion).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + prog.costBillion).toFixed(2));
  } else if (prog.costBillion > 0) {
    next.finances.krwUnpaidBillion = Number(((next.finances.krwUnpaidBillion ?? 0) + prog.costBillion).toFixed(2));
    if (!next.finances.obligations) next.finances.obligations = [];
    next.finances.obligations.unshift({
      id: `obl-ost-${Date.now()}-${p.id}`,
      label: `${p.name} 해외연수 (${prog.location})`,
      currency: 'KRW',
      amount: prog.costBillion,
      paidAmount: 0,
    });
  }

  const dateStr = getCareerCurrentIsoDate(next);
  const isImmediate =
    (next.phase !== 'REGULAR_SEASON' && next.phase !== 'POSTSEASON') ||
    next.gamesPlayed >= next.totalRegularGames;
  const rec: OverseasTrainingRecord = {
    id: `ost-${Date.now()}-${p.id}`,
    season: quota.seasonKey,
    playerId: p.id,
    playerName: p.name,
    teamId: next.playerTeamId,
    programId: prog.id,
    location: prog.location,
    costBillion: prog.costBillion,
    startRound: next.gamesPlayed,
    returnRound: isImmediate
      ? next.gamesPlayed
      : Math.min(next.totalRegularGames, next.gamesPlayed + prog.durationRounds),
    status: '연수중',
  };

  if (!isImmediate) {
    p.overseasTrainingPrevTier = p.rosterTier;
    p.rosterTier = '대기';
    p.gameDayActive = false;
    p.overseasTrainingLocation = prog.location;
    p.overseasTrainingReturnRound = rec.returnRound;
    p.benchIdleGames = 0;
    if (p.activeDissatisfactionCauses?.length) {
      p.activeDissatisfactionCauses = p.activeDissatisfactionCauses.filter(
        (c) => c !== '출전 기회 부족' && c !== '2군 강등' && c !== '보직/역할 변경'
      );
    }
    for (const cmp of next.complaints ?? []) {
      if (
        !cmp.resolved &&
        cmp.playerId === p.id &&
        (cmp.reason === '출장기회' || cmp.reason === '2군강등' || cmp.reason === '보직변경')
      ) {
        cmp.resolved = true;
        cmp.resolutionNote = `${prog.location} 해외연수 파견으로 출전·벤치 불만 종료`;
      }
    }
    const wasInLineup = t.lineupOrder.includes(p.id);
    t.lineupOrder = t.lineupOrder.filter((id) => id !== p.id);
    t.benchOrder = t.benchOrder.filter((id) => id !== p.id);
    t.rotationOrder = t.rotationOrder.filter((id) => id !== p.id);
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== p.id);
    if (t.lineupPositions) delete t.lineupPositions[p.id];
    if (wasInLineup) {
      reconcileTeamLineupPositionsInPlace(next, next.playerTeamId);
    }
    syncActingCaptainInPlace(next, next.playerTeamId, true);
  }

  next.overseasTrainings!.unshift(rec);

  if (isImmediate) {
    processOverseasTrainingReturns(next, rng, dateStr, true);
  } else {
    pushNews(next, {
      date: dateStr,
      category: '구단사건',
      headline: `[해외연수 파견] ${KBO_TEAMS[next.playerTeamId].shortName} ${p.name}, ${prog.name} 출국`,
      body: `${p.name} 선수가 ${prog.location}에서 ${prog.durationRounds}경기 일정으로 집중 교정 연수를 진행합니다. 복귀 시 슬럼프 해소와 기량 향상이 기대됩니다.`,
      teamId: next.playerTeamId,
      fanSentimentImpact: 1,
    });
  }

  next.transactionLogs.unshift({
    id: `tx-ost-${Date.now()}`,
    date: dateStr,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `해외연수 파견: ${p.name} → ${prog.name} (-${prog.costBillion}억 원)`,
    detail: isImmediate ? rec.resultSummary ?? '비시즌 즉시 수료 완료' : `${rec.returnRound}경기 시점 2군 복귀 예정`,
  });

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function processOverseasTrainingReturns(
  next: CareerSave,
  rng: SeededRng,
  dateStr: string,
  forceCompleteAll = false
): OverseasTrainingRecord[] {
  ensureFranchiseState(next);
  const completed: OverseasTrainingRecord[] = [];
  for (const rec of next.overseasTrainings ?? []) {
    if (rec.status !== '연수중') continue;
    if (!forceCompleteAll && next.gamesPlayed < rec.returnRound) continue;
    const p = next.players[rec.playerId];
    const prog = OVERSEAS_TRAINING_PROGRAMS.find((x) => x.id === rec.programId) ?? OVERSEAS_TRAINING_PROGRAMS[1];
    rec.status = '복귀완료';

    if (
      p &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
    ) {
      const o = ensurePlayerOotpRatingsInPlace(p);
      const completedTripsBefore = (next.overseasTrainings ?? []).filter(
        (r) => r.playerId === p.id && r.id !== rec.id && r.status === '복귀완료'
      ).length;
      const isSecondTrip = completedTripsBefore >= 1;
      const effectiveMaxGain = isSecondTrip
        ? 1
        : prog.id === 'JP_MIYAZAKI' && (p.age > 23 || p.ability >= 72)
          ? 1
          : prog.maxAbilityGain;
      const gain = rng.int(prog.minAbilityGain, Math.max(prog.minAbilityGain, effectiveMaxGain));
      // 잠재력 무한 펌핑 방지: 커리어 첫 연수 + 젊은 유망주 + 잠재력 상한 미만일 때만 저확률 +1
      const canPotBump =
        !isSecondTrip &&
        ((prog.id === 'US_DRIVELINE' && p.age <= 24 && p.potential < 84) ||
          (prog.id === 'JP_MIYAZAKI' && p.age <= 23 && p.potential < 80));
      const potChance = prog.id === 'US_DRIVELINE' ? 0.18 : 0.1;
      const rawPotGain = canPotBump && rng.next() < potChance ? 1 : 0;
      const prevOvr = p.ability;
      const prevPot = p.potential;
      const nextPotTarget = Math.min(95, prevPot + rawPotGain);
      const potDelta = Math.max(0, nextPotTarget - prevPot);
      const nextOvrTarget = Math.min(95, Math.min(nextPotTarget, prevOvr + gain));
      const ovrDelta = Math.max(0, nextOvrTarget - prevOvr);

      // 프로그램 특성에 맞는 임시 훈련 집중도 반영 후 세부능력치(현재·잠재) + 레거시 지표 일괄 성장
      const origFocus = p.trainingFocus;
      if (prog.id === 'US_DRIVELINE') {
        p.trainingFocus = p.role === '투수' ? '구위' : '타격';
      } else if (prog.id === 'JP_MIYAZAKI') {
        p.trainingFocus = p.role === '투수' ? '제구' : '타격';
      }

      const prevVelo = o.pitching?.avgVelocityKmh;
      const growthEntry =
        ovrDelta > 0 || potDelta > 0
          ? evolvePlayerOotpSubRatingsInPlace({
              player: p,
              season: next.season,
              date: dateStr,
              ovrDelta,
              potDelta,
              reason: `해외연수 수료 (${prog.name})`,
              rng,
            })
          : null;
      p.trainingFocus = origFocus;

      // 드라이브라인 투수 바이오메카닉 구속 교정 (세부능력치·구종 구속 즉시 반영)
      if (prog.id === 'US_DRIVELINE' && p.role === '투수' && o.pitching && (ovrDelta > 0 || potDelta > 0)) {
        const veloBump = Number((0.4 + rng.next() * 0.5).toFixed(1));
        o.pitching.avgVelocityKmh = Number(Math.min(158, o.pitching.avgVelocityKmh + veloBump).toFixed(1));
        o.pitching.maxVelocityKmh = Number(
          Math.min(163, Math.max(o.pitching.avgVelocityKmh + 2.5, o.pitching.maxVelocityKmh + veloBump)).toFixed(1)
        );
        syncLegacyRatingsFromOotpInPlace(p, true);
        if (growthEntry && prevVelo !== undefined && o.pitching.avgVelocityKmh !== prevVelo) {
          growthEntry.changedFields = [
            { label: '평균구속(km/h)', prev: prevVelo, next: o.pitching.avgVelocityKmh },
            ...growthEntry.changedFields.filter((f) => f.label !== '평균구속(km/h)'),
          ].slice(0, 6);
        }
      }

      const actualGain = p.ability - prevOvr;
      const actualPotGain = p.potential - prevPot;
      p.fatigue = 0;
      p.form = Math.min(5, Math.max(2, p.form + 3));
      p.morale = '만족';
      const returnTier: '육성' | '2군' = p.overseasTrainingPrevTier === '육성' ? '육성' : '2군';
      p.overseasTrainingLocation = undefined;
      p.overseasTrainingReturnRound = undefined;
      p.overseasTrainingPrevTier = undefined;
      if (p.rosterTier === '대기' && !isMilitaryServing(p.militaryStatus)) p.rosterTier = returnTier;

      const subSummary =
        growthEntry && growthEntry.changedFields.length > 0
          ? ` · 세부(${growthEntry.changedFields
              .slice(0, 3)
              .map((f) => `${f.label} ${f.prev}→${f.next}`)
              .join(', ')})`
          : '';
      rec.resultSummary = `능력치 ${actualGain > 0 ? `+${actualGain}` : '유지'}(OVR ${p.ability})${actualPotGain > 0 ? ` · 잠재력 +${actualPotGain}(POT ${p.potential})` : ''}${subSummary} · 슬럼프 완전 해소(컨디션 +${p.form})`;

      pushNews(next, {
        date: dateStr,
        category: '구단사건',
        headline: `[해외연수 복귀] ${p.name}, ${rec.location} 특훈 마치고 환골탈태 귀국!`,
        body: `${p.name} 선수가 ${prog.name}을 성공적으로 수료했습니다 (${rec.resultSummary}). ${returnTier === '육성' ? '육성군' : '2군'} 엔트리에 합류해 실전 투입을 대기합니다.`,
        teamId: p.teamId,
        isHighlight: true,
        fanSentimentImpact: 2,
      });
    }
    completed.push(rec);
  }
  return completed;
}

/**
 * #3: 전체 구단 감독 부진 경질 & 신임 감독 선임
 */
export function fireAndReplaceClubManager(
  next: CareerSave,
  teamId: TeamId,
  reason: string,
  dateStr: string,
  rankAtFiring: number,
  winPctAtFiring: number,
  isAutonomous: boolean
): ManagerFiringRecord | null {
  ensureFranchiseState(next);
  const staff = next.coaches[teamId] ?? [];
  const mgrIdx = staff.findIndex((c) => c.role === '감독');
  if (mgrIdx < 0) return null;
  const oldMgr = staff[mgrIdx];

  if (!Array.isArray(next.faCoaches)) {
    const activeNames = collectOccupiedRealCoachSeedNames(next, { includeFa: false });
    next.faCoaches = REAL_FA_COACH_SEEDS.filter((s) => !activeNames.has(s.name)).map((s, idx) => ({
      id: `coach-fa-${s.role}-${idx}-${s.name}`,
      teamId: 'FA',
      role: s.role,
      name: s.name,
      originalSeedName: s.name,
      ability: s.ability,
      contractYears: s.contractYears,
      annualSalaryBillion: s.annualSalaryBillion,
      signingBonusBillion: s.signingBonusBillion,
      totalBillion: Number((s.contractYears * s.annualSalaryBillion + s.signingBonusBillion).toFixed(2)),
      confirmed: false,
      isIncumbent: false,
      careerNote: s.careerNote,
    }));
  }

  let newMgr: Coach;
  // 시즌 중 감독 경질 시 기존 코치가 감독대행을 맡도록 처리 (#15)
  if (next.phase === 'REGULAR_SEASON' && next.gamesPlayed < next.totalRegularGames) {
    newMgr = appointActingManagerInPlace(next, teamId, oldMgr.name, reason);
    next.faCoaches.push({
      ...oldMgr,
      teamId: 'FA',
      confirmed: false,
      isIncumbent: false,
      isActingManager: false,
      careerNote: `FA · ${next.season}시즌 ${KBO_TEAMS[teamId].shortName} 감독 경질`,
    });
  } else {
    // Pick best FA Manager; fallback to promoting best FA coach or internal coach
    const faMgrs = next.faCoaches
      .filter((c) => c.role === '감독' && c.name !== oldMgr.name)
      .sort((a, b) => b.ability - a.ability);

    let promotedInternalActing = false;
    if (faMgrs[0]) {
      const picked = faMgrs[0];
      next.faCoaches = next.faCoaches.filter((c) => c.id !== picked.id);
      newMgr = {
        ...picked,
        teamId,
        confirmed: true,
        isIncumbent: false,
        isActingManager: false,
        careerNote: (picked.careerNote ?? '').includes('감독 승격')
          ? `${picked.careerNote} → ${KBO_TEAMS[teamId].shortName} 신임 감독`
          : `${next.season}시즌 부임 (${KBO_TEAMS[teamId].shortName} 신임 감독)`,
      };
    } else {
      const promoCoach = next.faCoaches.filter((c) => c.name !== oldMgr.name).sort((a, b) => b.ability - a.ability)[0];
      if (promoCoach) {
        next.faCoaches = next.faCoaches.filter((c) => c.id !== promoCoach.id);
        newMgr = {
          ...promoCoach,
          teamId,
          role: '감독',
          ability: Math.min(86, promoCoach.ability + 1),
          confirmed: true,
          isIncumbent: false,
          isActingManager: false,
          careerNote: `${next.season}시즌 감독 승격 부임 (${KBO_TEAMS[teamId].shortName})`,
        };
      } else {
        newMgr = appointActingManagerInPlace(next, teamId, oldMgr.name, reason);
        promotedInternalActing = true;
      }
    }

    // Push fired manager into FA pool
    next.faCoaches.push({
      ...oldMgr,
      teamId: 'FA',
      confirmed: false,
      isIncumbent: false,
      isActingManager: false,
      careerNote: `FA · ${next.season}시즌 ${KBO_TEAMS[teamId].shortName} 감독 경질`,
    });
    if (!promotedInternalActing) {
      staff[mgrIdx] = newMgr;
      next.coaches[teamId] = staff;
    }
  }

  if (!next.firedManagerTeamsThisSeason!.includes(teamId)) {
    next.firedManagerTeamsThisSeason!.push(teamId);
  }

  const record: ManagerFiringRecord = {
    id: `mfire-${next.season}-${teamId}-${Date.now()}`,
    season: next.season,
    date: dateStr,
    teamId,
    firedManagerName: oldMgr.name,
    newManagerName: newMgr.name,
    reason,
    rankAtFiring,
    winPctAtFiring: Number(winPctAtFiring.toFixed(3)),
  };
  next.managerFirings!.unshift(record);

  pushNews(next, {
    date: dateStr,
    category: '이적·계약',
    headline: `[감독 경질] ${KBO_TEAMS[teamId].name}, ${oldMgr.name} 감독 전격 경질 → ${newMgr.name} 신임 사령탑 선임`,
    body: `리그 ${rankAtFiring}위(승률 ${winPctAtFiring.toFixed(3)}) 성적 부진 끝에 구단이 사령탑 교체를 단행했습니다. (${reason})`,
    teamId,
    isHighlight: true,
    verifiedStats: true,
    fanSentimentImpact: teamId === next.playerTeamId ? 4 : 0,
  });

  next.transactionLogs.unshift({
    id: `tx-mfire-${Date.now()}-${teamId}`,
    date: dateStr,
    type: '계약',
    teamId,
    summary: `[감독 경질·교체] ${KBO_TEAMS[teamId].shortName}: ${oldMgr.name} 경질 → ${newMgr.name} 선임`,
    detail: `${isAutonomous ? '구단 프런트 자체 결단' : '단장 결단'} · 당시 순위 ${rankAtFiring}위 (승률 ${winPctAtFiring.toFixed(3)})`,
  });

  return record;
}

/**
 * #3 감독 경질 + #10 다른 9개 구단 단장 자율 운영 강화 (영입·방출·트레이드·스폰서·감독 교체)
 */
/**
 * 부임 첫 시즌 유예: 지난 시즌(시즌 중·시즌 종료 후 포함) 감독을 교체한 구단은 새 감독에게 최소 한 시즌을 보장
 */
export function isManagerInHoneymoonSeason(career: CareerSave, teamId: TeamId): boolean {
  return (career.managerFirings ?? []).some((f) => f.teamId === teamId && f.season >= career.season - 1);
}

export function processLeagueManagerFiringsAndOtherClubGms(
  next: CareerSave,
  rng: SeededRng,
  dateStr: string
): void {
  ensureFranchiseState(next);
  // 전체 구단 동일 육성선수 규정 적용 (5월 1일 이후 전환 · 68명 정원 · 1군 출전 차단)
  processAiClubsDevelopmentalRules(next, getTeamRetiredNumbers);
  // 약 18경기마다 1회 실행 (2연전 개막 일정이나 11구단 휴식 시리즈에서도 트레이드 마감 전/시즌 중반 누락·중복 방지)
  const curGmBucket = Math.floor(next.gamesPlayed / 18);
  const prevGmBucket =
    next.lastPeriodicTickBuckets?.season === next.season
      ? (next.lastPeriodicTickBuckets.leagueGm ?? 0)
      : 0;
  if (next.gamesPlayed < 18 || curGmBucket <= prevGmBucket) return;
  next.lastPeriodicTickBuckets = {
    ...(next.lastPeriodicTickBuckets?.season === next.season ? next.lastPeriodicTickBuckets : { season: next.season }),
    season: next.season,
    leagueGm: curGmBucket,
  };

  const activeTeamsMgr = getActiveTeamIds(next);
  const standings = computeStandings(next.gamesLedger, activeTeamsMgr);
  if (standings.length < activeTeamsMgr.length) return;
  const myTeam = next.playerTeamId;

  // 1. Mid-season Manager Firing Checks (#3) after 54+ games
  // 실제 KBO 시즌 중 경질은 한 시즌 0~2건 수준: 시즌 1/3 이후 · 부임 첫 시즌(유예) 제외 · AI 구단 시즌당 최대 2건
  if (next.gamesPlayed >= 54) {
    let aiMidSeasonFirings = (next.managerFirings ?? []).filter(
      (f) => f.season === next.season && f.teamId !== myTeam
    ).length;
    for (const row of standings) {
      if (next.firedManagerTeamsThisSeason!.includes(row.teamId)) continue;
      const expectedRank = KBO_TEAMS[row.teamId].prevRank2025;
      const lowerHalf = row.rank > Math.ceil(standings.length / 2);
      const underperforming =
        row.pct < 0.375 || (lowerHalf && row.rank >= expectedRank + 4 && row.pct < 0.42);

      if (row.teamId === myTeam) {
        const hasPendingMgrEvent = (next.clubEvents ?? []).some(
          (e) => !e.resolved && e.id.startsWith('ev-mgr-fire-')
        );
        // 이번 시즌 이미 재신임한 감독은 승률 .350 미만 붕괴 전까지 다시 경질 압박하지 않음
        const backedThisSeason = (next.clubEvents ?? []).some(
          (e) => e.resolved && e.id.startsWith(`ev-mgr-fire-${next.season}-`) && (e.resolutionSummary ?? '').includes('재신임')
        );
        if (backedThisSeason && row.pct >= 0.35) continue;
        // 시즌 중 교체된 감독은 본인 체제 24경기 이상 · 승률 .405 미만일 때만 경질 압박
        const mgrRecord = getCurrentManagerRecord(next, myTeam);
        const replacedMidSeason = mgrRecord.games < row.games;
        const newMgrSafe = replacedMidSeason && (mgrRecord.games < 24 || mgrRecord.pct >= 0.405);
        if ((row.pct < 0.405 || underperforming) && !hasPendingMgrEvent && !newMgrSafe) {
          const curMgr = (next.coaches[myTeam] ?? []).find((c) => c.role === '감독');
          if (curMgr) {
            next.clubEvents!.unshift({
              id: `ev-mgr-fire-${next.season}-${next.gamesPlayed}`,
              date: dateStr,
              type: '감독경질',
              title: `[구단주 긴급 회의] ${curMgr.name} 감독 성적 부진 경질 권고 (${row.rank}위 · 승률 ${row.pct.toFixed(3)})`,
              description: `${KBO_TEAMS[myTeam].name}이(가) ${next.gamesPlayed}경기 기준 ${row.wins}승 ${row.losses}패(${row.rank}위)로 부진하자 구단주와 팬덤에서 ${curMgr.name} 감독 경질을 요구하고 있습니다.`,
              choices: [
                {
                  id: 'FIRE_MANAGER_NOW',
                  label: `${curMgr.name} 감독 즉시 경질 및 신임 감독 선임`,
                  effectPreview: 'FA 상위 감독 선임 · 팬 여론 +4 · 구단주 신뢰 +5',
                },
                {
                  id: 'BACK_MANAGER',
                  label: `${curMgr.name} 감독 재신임 (시즌 완주 지원)`,
                  effectPreview: '선수단 안정 유지 · 구단주 신뢰 -3',
                },
              ],
              resolved: false,
            });
            pushNews(next, {
              date: dateStr,
              category: '구단사건',
              headline: `[경질 압박] ${KBO_TEAMS[myTeam].shortName} ${curMgr.name} 감독 거취 도마 위… 구단주 긴급 논의`,
              body: `최근 부진(${row.rank}위, 승률 ${row.pct.toFixed(3)}) 속에 단장실의 사령탑 교체 여부에 이목이 쏠리고 있습니다.`,
              teamId: myTeam,
              isHighlight: true,
              verifiedStats: true,
              fanSentimentImpact: -2,
            });
          }
        }
      } else if (
        underperforming &&
        aiMidSeasonFirings < 2 &&
        !isManagerInHoneymoonSeason(next, row.teamId) &&
        rng.next() < 0.25
      ) {
        aiMidSeasonFirings += 1;
        fireAndReplaceClubManager(
          next,
          row.teamId,
          `시즌 중반 ${row.rank}위(${row.wins}승 ${row.losses}패) 부진 문책`,
          dateStr,
          row.rank,
          row.pct,
          true
        );
      }
    }
  }

  // 2. Other 9 Clubs Autonomous Waiver Evaluation (7일 영입 접수 & 성적 역순 확정 공통 규칙 적용)
  processWaiverLifecycleInPlace(next, dateStr, rng, {
    extraRetiredByTeam: (tid) => getTeamRetiredNumbers(next, tid),
    allowAiNewReleases: false,
  });

  // 3. Other 9 Clubs Mid-Season Foreign & Asia-Quota Replacement (부진 + 6주 장기부상 대체 포함)
  if (next.gamesPlayed >= 36 && next.gamesPlayed <= 115 && rng.next() < 0.45) {
    const strugglingClubs = standings.slice(4).filter((r) => r.teamId !== myTeam);
    const chosenRow = strugglingClubs.length > 0 ? rng.pick(strugglingClubs) : null;
    if (chosenRow) {
      const tid = chosenRow.teamId;
      const badForeign = Object.values(next.players).find((p) => {
        if (p.teamId !== tid || (p.category !== '외국인' && p.category !== '아시아쿼터') || p.rosterTier !== '1군') return false;
        if (p.injury && p.injury.daysRemaining >= 42) return true; // 6주 장기 부상 대체
        if (p.form <= -2 && (p.kboAdaptation ?? 80) < 62) return true;
        if (p.role === '투수') {
          const ps = p.stats as PitcherStats;
          const era = calcERA(ps.ER, ps.outs);
          return (ps.outs ?? 0) >= 60 && era !== null && era >= 4.85;
        }
        const bs = p.stats as BatterStats;
        const ops = calcOPS(bs);
        return (bs.PA ?? 0) >= 80 && ops !== null && ops <= 0.69;
      });
      if (badForeign) {
        const repKey = `${next.season}-${tid}`;
        next.foreignReplacementsUsedByTeam = next.foreignReplacementsUsedByTeam ?? {};
        const repCounter = next.foreignReplacementsUsedByTeam[repKey] ?? { regular: 0, injury: 0 };
        const isSixWeekInjuryRep = Boolean(badForeign.injury && badForeign.injury.daysRemaining >= 42);
        const quotaBlocked =
          badForeign.category === '외국인' && !isSixWeekInjuryRep && repCounter.regular >= 2;
        const pool = quotaBlocked
          ? []
          : generateVirtualForeignMarket(
              next.season,
              next.rngState + next.gamesPlayed * 13,
              collectUsedVirtualPortraitUrls(next.players, next.virtualForeignMarket),
              collectUsedPlayerNames(Object.values(next.players), next.virtualForeignMarket ?? [])
            );
        const replacement = pool.find((c) => c.category === badForeign.category && c.role === badForeign.role);
        if (replacement) {
          if (badForeign.category === '외국인') {
            if (isSixWeekInjuryRep) repCounter.injury += 1;
            else repCounter.regular += 1;
            next.foreignReplacementsUsedByTeam[repKey] = repCounter;
          }
          const t = next.teams[tid];
          badForeign.formerTeamId = tid;
          badForeign.rosterTier = '제외후보';
          badForeign.gameDayActive = false;
          badForeign.uniformNumber = undefined;
          badForeign.contract.status = '만료';
          badForeign.contract.yearsRemaining = 0;
          detachDepartedPlayerFromClubInPlace(next, badForeign, tid);
          resetPlayerDissatisfactionOnTransferInPlace(next, badForeign, '방출');

          const newId = `${tid}-F-AUTO-${next.gamesPlayed}-${replacement.id}`;
          const isP = replacement.role === '투수';
          const resolvedPitchRole = isP
            ? replacement.position === 'CL'
              ? '마무리'
              : replacement.position === 'RP'
              ? '중간'
              : '선발'
            : undefined;
          next.players[newId] = {
            id: newId,
            originType: 'virtual',
            name: replacement.name,
            teamId: tid,
            category: replacement.category,
            role: replacement.role,
            position: replacement.position,
            pitchRole: resolvedPitchRole,
            age: replacement.age,
            birthYear: next.season - replacement.age,
            birthDate: `${next.season - replacement.age}-${String(((replacement.name.charCodeAt(0) % 12) || 1)).padStart(2, '0')}-${String(((replacement.name.charCodeAt(replacement.name.length - 1) % 28) || 1)).padStart(2, '0')}`,
            ability: replacement.ability,
            potential: replacement.potential,
            abilityStatus: '확정',
            form: 1,
            fatigue: 0,
            lastPitchedRound: 0,
            consecutiveAppearances: 0,
            rosterTier: '1군',
            gameDayActive: true,
            nationality: replacement.nationality,
            licensedPhotoUrl: replacement.portraitUrl,
            previousLeagueClub: replacement.previousLeagueClub,
            uniformNumber: allocateTeamUniformNumber(
              next.players,
              tid,
              false,
              undefined,
              getTeamRetiredNumbers(next, tid)
            ),
            contract: {
              status: '확정',
              currency: 'USD',
              years: 1,
              yearsRemaining: 1,
              startSeason: next.season,
              endSeason: next.season,
              annualSalary: replacement.suggestedSalaryUsd,
              signingBonus: replacement.suggestedSigningBonusUsd,
              totalValue: replacement.suggestedTotalUsd,
              note: `${next.season} 시즌 중 교체 영입`,
            },
            injury: null,
            morale: '만족',
            trainingFocus: null,
            serviceYears: 0,
            seasonRatingDelta: 0,
            lastEvaluatedAtTeamGames: 0,
            kboAdaptation: 72,
            postseasonIneligibleSeason:
              dateStr > `${next.season}-08-15` && next.phase === 'REGULAR_SEASON'
                ? next.season
                : undefined,
            stats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
            postseasonStats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
          };
          ensurePlayerRichMetadata(next.players[newId]);
          ensurePlayerOotpRatingsInPlace(next.players[newId]);
          ensureGlobalPlayerRegistryInPlace(next);
          syncVirtualForeignTeamPortraitsInPlace(next);
          const replBonusKrw = Number(((Math.max(0, replacement.suggestedSigningBonusUsd ?? 0) * 1350) / 100_000_000).toFixed(2));
          if (replBonusKrw > 0) {
            adjustAiClubFinancesInPlace(next, tid, -replBonusKrw);
          }
          if (isP) {
            if (resolvedPitchRole === '선발' && t.rotationOrder.length < 5) t.rotationOrder.push(newId);
            else t.bullpenOrder.push(newId);
          } else if (t.lineupOrder.length < 9) {
            t.lineupOrder.push(newId);
            t.lineupPositions[newId] = replacement.position;
            reconcileTeamLineupPositionsInPlace(next, tid);
          } else {
            t.benchOrder.push(newId);
          }
          // 방출된 외국인이 출장 제외 상태였다면 새 외국인 합류로 출장 정원을 넘을 수 있어 비주전 1명을 제외 전환
          enforceTeamGameDayActiveCapInPlace(next, tid, [newId]);

          pushNews(next, {
            date: dateStr,
            category: '이적·계약',
            headline: `[외국인 교체] ${KBO_TEAMS[tid].shortName}, ${badForeign.name} 방출 → 새 외인 ${replacement.name}(${replacement.position}) 영입`,
            body: `${KBO_TEAMS[tid].name} 프런트가 부진한 ${badForeign.name}을(를) 웨이버 공시하고 OVR ${replacement.ability}급 대체 외국인 ${replacement.name}과 계약했습니다.`,
            teamId: tid,
            isHighlight: true,
          });
          recordLeagueAcquisitionInPlace(
            next,
            {
              dedupeKey: `foreign-ai-${next.season}-${tid}-${replacement.id}-${next.gamesPlayed}`,
              season: next.season,
              date: dateStr,
              category: '외국인·아시아쿼터',
              playerId: newId,
              playerName: replacement.name,
              position: replacement.position,
              previousTeamLabel: replacement.previousLeagueClub || `${replacement.nationality} 해외리그`,
              acquiringTeamId: tid,
              contractAmountLabel: `$${replacement.suggestedTotalUsd.toLocaleString()}`,
              note: `${badForeign.name} 대체 외국인 영입`,
            },
            { pushNewsAlert: false }
          );
        }
      }
    }
  }

  // 5. Other 9 Clubs Sponsor Upgrade for Surging Clubs (#10)
  const leaderTid = standings[0]?.teamId;
  if (leaderTid && leaderTid !== myTeam && next.otherClubSponsors) {
    const choices = getTeamSponsorChoices(leaderTid);
    const premium = choices[choices.length - 1];
    if (premium && next.otherClubSponsors[leaderTid] !== premium.name) {
      next.otherClubSponsors[leaderTid] = premium.name;
      pushNews(next, {
        date: dateStr,
        category: '이적·계약',
        headline: `[스폰서 동향] 선두 질주 ${KBO_TEAMS[leaderTid].shortName}, ${premium.name}과 대형 후원 파트너십 체결`,
        body: `리그 선두권 흥행에 힘입어 ${KBO_TEAMS[leaderTid].name} 구단이 ${premium.name}과 신규 스폰서십 계약을 발표했습니다.`,
        teamId: leaderTid,
      });
    }
  }
}

/**
 * #11: 경기 결과·박스스코어 자동 대조 검증 시리즈 속보 + 팬 반응·관중 연동
 */
export function generateVerifiedSeriesRecapNews(
  next: CareerSave,
  playerTeamGames: GameRecord[],
  dateStr: string
): void {
  ensureFranchiseState(next);
  if (playerTeamGames.length === 0) return;

  const myTeam = next.playerTeamId;
  const opp =
    playerTeamGames[0].awayTeam === myTeam
      ? playerTeamGames[0].homeTeam
      : playerTeamGames[0].awayTeam;

  const wins = playerTeamGames.filter((g) => g.winner === myTeam).length;
  const losses = playerTeamGames.filter((g) => g.loser === myTeam).length;
  const draws = playerTeamGames.filter((g) => g.isDraw).length;

  // Verify every cited stat directly from boxscore ledger
  const batterAgg = new Map<string, { name: string; AB: number; H: number; HR: number; RBI: number }>();
  const pitcherAgg = new Map<string, { name: string; outs: number; ER: number; SO: number; W: number; SV: number }>();

  let allVerified = true;
  const scoreStrings: string[] = [];

  for (const g of playerTeamGames) {
    if (g.verified === false) allVerified = false;
    const myScore = g.homeTeam === myTeam ? g.homeRuns : g.awayRuns;
    const oppScore = g.homeTeam === myTeam ? g.awayRuns : g.homeRuns;
    scoreStrings.push(`${myScore}:${oppScore}`);
    if (!g.boxscore) continue;

    const myBats = g.homeTeam === myTeam ? g.boxscore.homeBatters : g.boxscore.awayBatters;
    const myPits = g.homeTeam === myTeam ? g.boxscore.homePitchers : g.boxscore.awayPitchers;

    for (const b of myBats) {
      const cur = batterAgg.get(b.playerId) ?? { name: b.name, AB: 0, H: 0, HR: 0, RBI: 0 };
      cur.AB += b.AB;
      cur.H += b.H;
      cur.HR += b.HR;
      cur.RBI += b.RBI;
      batterAgg.set(b.playerId, cur);
    }
    for (const pt of myPits) {
      const cur = pitcherAgg.get(pt.playerId) ?? { name: pt.name, outs: 0, ER: 0, SO: 0, W: 0, SV: 0 };
      cur.outs += pt.outs;
      cur.ER += pt.ER;
      cur.SO += pt.SO;
      cur.W += pt.W;
      cur.SV += pt.SV;
      pitcherAgg.set(pt.playerId, cur);
    }
  }

  const bestBat = [...batterAgg.values()].sort(
    (a, b) => b.HR * 4 + b.RBI * 2 + b.H - (a.HR * 4 + a.RBI * 2 + a.H)
  )[0];
  const bestPit = [...pitcherAgg.values()].sort(
    (a, b) => b.W * 6 + b.SV * 4 + b.outs * 0.4 - b.ER * 2 - (a.W * 6 + a.SV * 4 + a.outs * 0.4 - a.ER * 2)
  )[0];

  const batLine = bestBat
    ? `${bestBat.name}(${bestBat.AB}타수 ${bestBat.H}안타${bestBat.HR > 0 ? ` ${bestBat.HR}홈런` : ''} ${bestBat.RBI}타점)`
    : '';
  const pitLine = bestPit
    ? `${bestPit.name}(${formatIP(bestPit.outs)}이닝 ${bestPit.ER}자책 ${bestPit.SO}K${bestPit.W > 0 ? ` ${bestPit.W}승` : ''}${bestPit.SV > 0 ? ` ${bestPit.SV}세이브` : ''})`
    : '';

  const totalGames = playerTeamGames.length;
  const isSweepWin = totalGames >= 2 && wins === totalGames && losses === 0 && draws === 0;
  const isSweepLoss = totalGames >= 2 && losses === totalGames && wins === 0 && draws === 0;
  const seriesKindLabel = totalGames >= 2 ? `${totalGames}연전` : '경기';
  const recLabel = `${wins}승 ${losses}패${draws > 0 ? ` ${draws}무` : ''}`;
  const fanSentimentImpact = isSweepWin ? 4 : wins > losses ? 2 : isSweepLoss ? -4 : losses > wins ? -1 : 0;
  const attendanceImpactPct = isSweepWin ? 5 : wins > losses ? 2 : isSweepLoss ? -5 : losses > wins ? -2 : 0;
  const ownerTrustImpact = isSweepWin ? 3 : wins > losses ? 1 : isSweepLoss ? -3 : losses > wins ? -1 : 0;

  pushNews(next, {
    date: dateStr,
    category: '경기·시리즈',
    headline: `[시리즈 결산] ${KBO_TEAMS[myTeam].shortName}, ${KBO_TEAMS[opp].shortName} ${seriesKindLabel} ${recLabel} (${scoreStrings.join(' · ')})`,
    body: `공식 기록 검증 완료 — ${[batLine ? `타선 핵심 ${batLine}` : '', pitLine ? `마운드 핵심 ${pitLine}` : ''].filter(Boolean).join(' / ')}. 팬 여론(${fanSentimentImpact >= 0 ? `+${fanSentimentImpact}` : fanSentimentImpact}) 및 홈 관중 수요(${attendanceImpactPct >= 0 ? `+${attendanceImpactPct}%` : `${attendanceImpactPct}%`})에 즉시 반영되었습니다.`,
    teamId: myTeam,
    isHighlight: isSweepWin || isSweepLoss,
    verifiedStats: allVerified,
    fanSentimentImpact,
    attendanceImpactPct,
    ownerTrustImpact,
  });
}

/**
 * #12: 시즌 종료 시 역대 기록 아카이브(seasonHistory) 및 구단/리그 신기록 영구 보존
 */
export function archiveCompletedSeasonRecords(
  next: CareerSave,
  awards: SeasonAwards | null
): void {
  ensureFranchiseState(next);
  const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  if (standings.length === 0) return;

  const myRow = standings.find((r) => r.teamId === next.playerTeamId);
  const regularChampion = standings[0].teamId;
  const ksChamp = next.postseason.champion ?? (next.championHistory ?? []).find((c) => c.season === next.season)?.championTeamId ?? null;
  const ksRunnerUp =
    (next.championHistory ?? []).find((c) => c.season === next.season)?.runnerUpTeamId ?? null;
  const ksMvpName = next.postseason.ksMvp?.playerName ?? awards?.koreanSeriesMvp?.playerName ?? '-';

  const hrTop = computeLeaderboards(next, 'HR')[0];
  const avgTop = computeLeaderboards(next, 'AVG')[0];
  const winTop = computeLeaderboards(next, 'W')[0];
  const eraTop = computeLeaderboards(next, 'ERA')[0];

  const summary: SeasonHistorySummary = {
    season: next.season,
    standings: standings.some((r) => r.games > 0)
      ? getTeamSeasonRows(next)
      : next.seasonHistory?.find((s) => s.season === next.season)?.standings,
    regularChampionTeamId: regularChampion,
    koreanSeriesChampionTeamId: ksChamp,
    runnerUpTeamId: ksRunnerUp,
    playerTeamId: next.playerTeamId,
    playerTeamRank: myRow?.rank ?? 5,
    playerTeamRecord: myRow
      ? `${myRow.wins}승 ${myRow.losses}패${myRow.draws > 0 ? ` ${myRow.draws}무` : ''}`
      : '-',
    seasonMvpName: awards?.mvp ? `${awards.mvp.playerName}(${KBO_TEAMS[awards.mvp.teamId]?.shortName ?? awards.mvp.teamId})` : next.seasonHistory?.find((s) => s.season === next.season)?.seasonMvpName ?? '시상식 대기',
    ksMvpName,
    managerOfTheYearName: awards?.managerOfTheYear
      ? `${awards.managerOfTheYear.managerName}(${KBO_TEAMS[awards.managerOfTheYear.teamId]?.shortName ?? awards.managerOfTheYear.teamId})`
      : next.seasonHistory?.find((s) => s.season === next.season)?.managerOfTheYearName,
    hrLeader: hrTop ? `${hrTop.playerName}(${KBO_TEAMS[hrTop.teamId]?.shortName ?? hrTop.teamId}) ${hrTop.displayValue}` : '-',
    avgLeader: avgTop ? `${avgTop.playerName}(${KBO_TEAMS[avgTop.teamId]?.shortName ?? avgTop.teamId}) ${avgTop.displayValue}` : '-',
    winsLeader: winTop ? `${winTop.playerName}(${KBO_TEAMS[winTop.teamId]?.shortName ?? winTop.teamId}) ${winTop.displayValue}` : '-',
    eraLeader: eraTop ? `${eraTop.playerName}(${KBO_TEAMS[eraTop.teamId]?.shortName ?? eraTop.teamId}) ${eraTop.displayValue}` : '-',
  };

  next.seasonHistory = [
    summary,
    ...(next.seasonHistory ?? []).filter((s) => s.season !== next.season),
  ].sort((a, b) => b.season - a.season);

  // Update KBO single-season records strictly against the CURRENT stored record (never downgrade!)
  const records = next.leagueHistory!.clubRecords;
  const parseStoredRecordVal = (label: string, fallback: number): number => {
    const existing = records.find((r) => r.label === label);
    if (!existing) return fallback;
    const parsed = Number(existing.value.replace(/[^0-9.]/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? Math.max(fallback, parsed) : fallback;
  };
  const upsertSingleSeasonRecord = (
    label: string,
    fallback: number,
    top: { value: number; playerName: string; teamId: TeamId } | undefined,
    formatVal: (v: number) => string
  ) => {
    if (!top || top.value <= parseStoredRecordVal(label, fallback)) return;
    const idx = records.findIndex((r) => r.label === label);
    const rec = {
      label,
      value: formatVal(top.value),
      holder: `${top.playerName} (${KBO_TEAMS[top.teamId]?.shortName ?? top.teamId})`,
      season: next.season,
    };
    if (idx >= 0) records[idx] = rec;
    else records.push(rec);
  };

  upsertSingleSeasonRecord('한 시즌 최다 홈런', 56, hrTop, (v) => `${Math.round(v)} HR`);
  upsertSingleSeasonRecord('한 시즌 최다 안타', 211, computeLeaderboards(next, 'H')[0], (v) => `${Math.round(v)} H`);
  upsertSingleSeasonRecord('한 시즌 최다 타점', 158, computeLeaderboards(next, 'RBI')[0], (v) => `${Math.round(v)} RBI`);
  upsertSingleSeasonRecord('한 시즌 최고 타율', 0.412, avgTop, (v) => v.toFixed(3).replace(/^0/, ''));
  upsertSingleSeasonRecord('한 시즌 최다 도루', 84, computeLeaderboards(next, 'SB')[0], (v) => `${Math.round(v)} SB`);
  upsertSingleSeasonRecord('한 시즌 최다 탈삼진', 252, computeLeaderboards(next, 'SO')[0], (v) => `${Math.round(v)} K`);
  upsertSingleSeasonRecord('한 시즌 최다 세이브', 47, computeLeaderboards(next, 'SV')[0], (v) => `${Math.round(v)} SV`);
  upsertSingleSeasonRecord('한 시즌 최다 홀드', 40, computeLeaderboards(next, 'HLD')[0], (v) => `${Math.round(v)} HLD`);
}

// ============================================================================
// #1: 감독의 코치 추천 시스템 & 해외·국내 가상 코치 스카우팅
// ============================================================================

export interface ManagerCoachRecommendation {
  coach: Coach;
  targetRole: CoachRole;
  currentCoachName: string | null;
  currentCoachAbility: number;
  abilityGain: number;
  reason: string;
}

export function getManagerRecommendedCoaches(career: CareerSave): {
  managerName: string;
  recommendations: ManagerCoachRecommendation[];
} {
  const myStaff = career.coaches[career.playerTeamId] ?? [];
  const manager = myStaff.find((c) => c.role === '감독');
  const managerName = manager?.name ?? `${KBO_TEAMS[career.playerTeamId].shortName} 감독`;
  const faPool = career.faCoaches ?? [];

  const nonManagerRoles: CoachRole[] = ['투수코치', '타격코치', '배터리코치', '수비코치', ...EXTENDED_COACH_ROLES];
  const recs: ManagerCoachRecommendation[] = [];

  for (const role of nonManagerRoles) {
    const current = myStaff.find((c) => c.role === role);
    const curAbility = current?.ability ?? 0;
    const candidates = faPool
      .filter((c) => c.role === role && c.ability > curAbility)
      .sort((a, b) => b.ability - a.ability);
    const top = candidates[0];
    if (!top) continue;

    const gain = top.ability - curAbility;
    const natTag = top.nationality && top.nationality !== '한국' ? ` (${top.nationality} 출신)` : '';
    const reason =
      role === '투수코치'
        ? `투수진 구위·제구 지도 및 컨디션 관리를 +${gain} 끌어올릴 적임자${natTag}입니다.`
        : role === '타격코치'
        ? `팀 컨택·장타·선구안 지도와 슬럼프 관리를 보강(+${gain})할 수 있습니다${natTag}.`
        : role === '배터리코치'
        ? `포수 프레이밍·볼배합 및 투포수 호흡을 한 단계(+${gain}) 강화할 수 있습니다${natTag}.`
        : role === 'QC코치'
        ? `데이터 분석과 경기 준비를 보강(+${gain})해 투타 경기력을 조금 끌어올릴 수 있습니다${natTag}.`
        : role === '3루코치'
        ? `홈 쇄도 판단과 추가 진루 유도를 보강(+${gain})할 수 있습니다${natTag}.`
        : role === '주루코치'
        ? `도루 성공률과 주루 플레이를 보강(+${gain})할 수 있습니다${natTag}.`
        : role === '트레이닝코치'
        ? `부상 예방과 피로 회복 관리를 보강(+${gain})할 수 있습니다${natTag}.`
        : `내·외야 수비 범위 확대와 실책 억제(+${gain})에 큰 도움이 됩니다${natTag}.`;

    recs.push({
      coach: top,
      targetRole: role,
      currentCoachName: current?.name ?? null,
      currentCoachAbility: curAbility,
      abilityGain: gain,
      reason,
    });
  }

  recs.sort((a, b) => b.coach.ability - a.coach.ability || b.abilityGain - a.abilityGain);
  return { managerName, recommendations: recs.slice(0, 3) };
}

export function scoutRealCoaches(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave; addedCoaches: Coach[] } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const existingNames = collectOccupiedRealCoachSeedNames(next, { includeFa: true });
  const added = scoutAdditionalRealCoaches(
    next.rngState + (next.faCoaches?.length ?? 0) * 31,
    existingNames,
    6
  );
  next.faCoaches = [...added, ...(next.faCoaches ?? [])].sort(
    (a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko')
  );
  next.rngState = (next.rngState + 7919) % 2147483647;
  if (added.length > 0) {
    next.transactionLogs.unshift({
      id: `tx-scout-coach-${Date.now()}`,
      date: getCareerCurrentIsoDate(next),
      type: '계약',
      teamId: next.playerTeamId,
      summary: `실존 국내·해외 야구 지도자 ${added.length}명 추가 스카우팅 완료`,
      detail: added.map((c) => `${c.role} ${c.name}(${c.nationality ?? '한국'}, 능력 ${c.ability})`).join(', '),
    });
  }
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, addedCoaches: added };
}

/** 하위 호환 별칭 (실존 지도자 추가 스카우팅으로 위임) */
export const scoutVirtualCoaches = scoutRealCoaches;

// ============================================================================
// #5: KBO 공식 규정 & 매 시즌 자동 규칙 추가·수정·폐지 시스템
// ============================================================================

export const INITIAL_2026_KBO_RULES: KboRuleItem[] = [
  {
    id: 'rule-abs-2026',
    name: 'ABS 자동 투구 판정 시스템',
    category: '판정·장비',
    description: '전 구장 자동 볼·스트라이크 판정 시스템(ABS) 전면 시행 (선수 신장 비례 존 적용)',
    introducedSeason: 2024,
    effectSummary: '제구력 우수 투수 및 선구안 우수 타자 변별력 강화',
    runEnvDelta: 0,
  },
  {
    id: 'rule-pitch-clock-2026',
    name: 'KBO 피치클락 공식 시행',
    category: '경기운영',
    description: '주자 없을 때 18초, 주자 있을 때 23초 내 투구 의무화 및 타자 8초 준비 규정',
    introducedSeason: 2025,
    effectSummary: '경기 템포 가속 및 투수 피로 관리 중요도 상승',
    runEnvDelta: 0.01,
  },
  {
    id: 'rule-extra-innings-2026',
    name: '정규시즌 연장 11회 제한',
    category: '경기운영',
    description: '정규시즌 연장전은 최대 11회까지 진행하며 동점 시 무승부 처리 (승부치기 미적용)',
    introducedSeason: 2025,
    effectSummary: '연장 최대 11회 · 불펜 과부하 방지',
    extraInningCap: 11,
    extraInningTiebreaker: false,
  },
  {
    id: 'rule-foreign-asia-2026',
    name: '외국인 3명 + 아시아쿼터 1명 보유제',
    category: '로스터·외국인',
    description: '구단당 일반 외국인 최대 3명(투수 최대 2명) + 아시아쿼터 1명 별도 보유 허용',
    introducedSeason: 2026,
    effectSummary: '외국인 샐러리캡 $400만 · 아시아쿼터 1명',
    asiaQuotaLimit: 1,
    foreignSalaryCapUsd: 4000000,
  },
  {
    id: 'rule-shift-limit-2026',
    name: '내야 수비 시프트 제한 규정',
    category: '경기운영',
    description: '투구 시 내야수 4명 전원 내야 흙 경계 안쪽 배치 및 2루 베이스 좌우 각 2명 배치 의무화',
    introducedSeason: 2024,
    effectSummary: '인플레이 타구 안타율 소폭 상승 (+1%)',
    runEnvDelta: 0.01,
  },
  {
    id: 'rule-draft-reverse-2026',
    name: '신인 드래프트 직전시즌 성적 역순 전면 지명',
    category: 'FA·드래프트',
    description: '전면 드래프트 방식으로 직전 정규시즌 10위→1위 역순 지명 진행',
    introducedSeason: 2023,
    effectSummary: '하위 구단 전력 평준화 지원',
  },
];

const DYNAMIC_KBO_RULE_POOL: Omit<KboRuleItem, 'introducedSeason'>[] = [
  {
    id: 'rule-tiebreaker-extra',
    name: '정규시즌 연장전 승부치기 도입',
    category: '경기운영',
    description: '정규시즌 연장 10회부터 무사 주자 2루 승부치기를 도입해 무승부 비율을 축소합니다.',
    effectSummary: '연장 득점 확률 상승 · 무승부 감소',
    extraInningTiebreaker: true,
    extraInningCap: 11,
    runEnvDelta: 0.02,
  },
  {
    id: 'rule-abs-zone-narrow',
    name: 'ABS 스트라이크 존 하향·축소 조정',
    category: '판정·장비',
    description: 'ABS 상하단 존을 1cm 축소해 볼넷과 장타가 늘어나는 타고투저 환경으로 미세 조정합니다.',
    effectSummary: '리그 득점력 소폭 상승 (+3%)',
    runEnvDelta: 0.03,
  },
  {
    id: 'rule-abs-zone-wide',
    name: 'ABS 스트라이크 존 모서리 확대',
    category: '판정·장비',
    description: 'ABS 좌우 보더라인 판정을 완화해 투수들의 유인구·보더라인 제구 효율을 높입니다.',
    effectSummary: '리그 투수력 강화 (득점 -3%)',
    runEnvDelta: -0.03,
  },
  {
    id: 'rule-check-swing-review',
    name: '체크스윙 비디오 판독 공식 도입',
    category: '판정·장비',
    description: '배트 헤드가 홈플레이트 앞면을 통과했는지 전용 카메라로 판독하는 체크스윙 챌린지를 시행합니다.',
    effectSummary: '삼진·볼넷 판정 정확도 향상',
    runEnvDelta: -0.01,
  },
  {
    id: 'rule-three-batter-min',
    name: '구원투수 최소 3타자 상대 규정',
    category: '경기운영',
    description: '이닝 종료가 아닌 한 등판한 구원투수는 최소 3명의 타자를 상대해야 교체할 수 있습니다.',
    effectSummary: '원포인트 릴리프 축소 · 경기 시간 단축 (+1.5% 득점)',
    runEnvDelta: 0.015,
  },
  {
    id: 'rule-asia-quota-expand',
    name: '아시아쿼터 최대 2명 확대안',
    category: '로스터·외국인',
    description: '리그 국제 경쟁력 강화를 위해 구단별 아시아쿼터 보유 한도를 최대 2명으로 확대합니다.',
    effectSummary: '아시아쿼터 2명 보유 허용 · 외국인 샐러리캡 $450만',
    asiaQuotaLimit: 2,
    foreignSalaryCapUsd: 4500000,
  },
  {
    id: 'rule-larger-bases',
    name: '1·2·3루 대형 베이스 확대 규격 적용',
    category: '판정·장비',
    description: '주자 부상 방지와 기동력 야구 활성화를 위해 베이스 크기를 18인치로 확대합니다.',
    effectSummary: '도루 성공률 및 내야 안타 소폭 증가 (+1.5%)',
    runEnvDelta: 0.015,
  },
  {
    id: 'rule-extra-12-restore',
    name: '정규시즌 연장 12회 복원',
    category: '경기운영',
    description: '끝장 승부 강화를 위해 정규시즌 연장전 최대 이닝을 11회에서 12회로 연장합니다.',
    effectSummary: '연장 최대 12회 진행',
    extraInningCap: 12,
  },
];

export function getActiveKboRuleModifiers(career: CareerSave): {
  runEnvMultiplier: number;
  extraInningCap: number;
  hasTiebreaker: boolean;
  asiaQuotaLimit: number;
} {
  const rules = career.activeKboRules ?? INITIAL_2026_KBO_RULES;
  let delta = 0;
  let extraInningCap = 11;
  let hasTiebreaker = false;
  let asiaQuotaLimit = 1;

  for (const r of rules) {
    if (r.runEnvDelta) delta += r.runEnvDelta;
    if (r.extraInningCap) extraInningCap = r.extraInningCap;
    if (r.extraInningTiebreaker) hasTiebreaker = true;
    if (r.asiaQuotaLimit && r.asiaQuotaLimit > asiaQuotaLimit) asiaQuotaLimit = r.asiaQuotaLimit;
  }

  return {
    runEnvMultiplier: Math.max(0.92, Math.min(1.08, 1 + delta)),
    extraInningCap,
    hasTiebreaker,
    asiaQuotaLimit,
  };
}

export function evolveAnnualKboRules(next: CareerSave, rng: SeededRng): KboRuleChangeLog[] {
  ensureFranchiseState(next);
  const changes: KboRuleChangeLog[] = [];
  const rules = next.activeKboRules!;
  const dateStr = `${next.season}-02-15`;

  // 1) Add a new rule not currently active (or modify an existing rule)
  const inactivePool = DYNAMIC_KBO_RULE_POOL.filter((cand) => !rules.some((r) => r.id === cand.id));
  if (inactivePool.length > 0) {
    const picked = inactivePool[rng.int(0, inactivePool.length - 1)];
    const newRule: KboRuleItem = { ...picked, introducedSeason: next.season };
    rules.push(newRule);
    const log: KboRuleChangeLog = {
      id: `rulelog-add-${next.season}-${newRule.id}`,
      season: next.season,
      action: '추가',
      ruleName: newRule.name,
      detail: `${newRule.description} (${newRule.effectSummary})`,
    };
    changes.push(log);
    next.ruleChangeHistory!.unshift(log);
  } else if (rules.length > 0) {
    // Modify an existing rule's balance
    const target = rules[rng.int(0, rules.length - 1)];
    const shift = rng.next() < 0.5 ? 0.01 : -0.01;
    target.runEnvDelta = Number(((target.runEnvDelta ?? 0) + shift).toFixed(3));
    target.effectSummary = `${next.season}시즌 세부 지침 개정 (${shift > 0 ? '타격 소폭 유리' : '투구 소폭 유리'})`;
    const log: KboRuleChangeLog = {
      id: `rulelog-mod-${next.season}-${target.id}`,
      season: next.season,
      action: '수정',
      ruleName: target.name,
      detail: `${next.season}시즌 KBO 실행위원회 세부 지침 개정: ${target.effectSummary}`,
    };
    changes.push(log);
    next.ruleChangeHistory!.unshift(log);
  }

  // 2) Occasionally abolish/replace an older non-core rule so the rulebook truly evolves (add + modify + remove)
  const removable = rules.filter(
    (r) =>
      r.id !== 'rule-abs-2026' &&
      r.id !== 'rule-foreign-asia-2026' &&
      r.id !== 'rule-draft-reverse-2026' &&
      r.introducedSeason < next.season
  );
  if (removable.length > 0 && rng.next() < 0.45) {
    const target = removable[rng.int(0, removable.length - 1)];
    const idx = rules.findIndex((r) => r.id === target.id);
    if (idx >= 0) {
      rules.splice(idx, 1);
      const log: KboRuleChangeLog = {
        id: `rulelog-del-${next.season}-${target.id}`,
        season: next.season,
        action: '폐지',
        ruleName: target.name,
        detail: `${next.season}시즌 실행위원회 평가 결과 기존 '${target.name}' 규정이 폐지·정비되었습니다.`,
      };
      changes.push(log);
      next.ruleChangeHistory!.unshift(log);
    }
  } else if (rules.length > 0 && rng.next() < 0.55) {
    const pitchClock = rules.find((r) => r.id === 'rule-pitch-clock-2026');
    if (pitchClock) {
      const tighter = next.season % 2 === 1;
      pitchClock.description = tighter
        ? '주자 없을 때 16초, 주자 있을 때 21초로 피치클락을 단축 운영합니다.'
        : '주자 없을 때 18초, 주자 있을 때 23초 표준 피치클락으로 운영합니다.';
      pitchClock.effectSummary = tighter ? '초고속 템포 · 투수 체력 소모 증가' : '표준 피치클락 운영';
      const log: KboRuleChangeLog = {
        id: `rulelog-mod-pc-${next.season}`,
        season: next.season,
        action: '수정',
        ruleName: pitchClock.name,
        detail: pitchClock.description,
      };
      changes.push(log);
      next.ruleChangeHistory!.unshift(log);
    }
  }

  if (changes.length > 0) {
    pushNews(next, {
      date: dateStr,
      category: '규정·웨이버',
      headline: `[${next.season} KBO 규칙 개정] ${changes.map((c) => `${c.ruleName}(${c.action})`).join(', ')}`,
      body: changes.map((c) => `• [${c.action}] ${c.ruleName}: ${c.detail}`).join(' '),
      isHighlight: true,
    });
  }

  return changes;
}

// ============================================================================
// #2: MLB 진출 선수 현황 & 타 구단 주요 소식 뉴스 시스템
// ============================================================================

export const INITIAL_MLB_EXPORTS: MlbExportPlayerRecord[] = [
  {
    id: 'mlb-lee-junghoo',
    permanentId: 'KBO-OVR-0001',
    playerName: '이정휘',
    fromKboTeamId: '키움',
    position: 'CF',
    role: '타자',
    mlbTeam: '샌프란시스코 골든스',
    seasonExported: 2024,
    contractYears: 6,
    guaranteedUsdMillions: 113,
    status: '메이저리그 주전',
    latestStatLine: '샌프란시스코 골든스 (APB) 시즌 대기',
    lastUpdatedDate: '2027-03-25',
    mlbGames: 0,
    mlbAVG: 0,
    mlbHR: 0,
    exportRoute: '포스팅',
  },
  {
    id: 'mlb-kim-haseong',
    permanentId: 'KBO-OVR-0002',
    playerName: '김하승',
    fromKboTeamId: '키움',
    position: 'SS',
    role: '타자',
    mlbTeam: '디트로이트 모터스',
    seasonExported: 2021,
    contractYears: 1,
    guaranteedUsdMillions: 5,
    status: '메이저리그 주전',
    latestStatLine: '디트로이트 모터스 (APB) 시즌 대기',
    lastUpdatedDate: '2027-03-25',
    mlbGames: 0,
    mlbAVG: 0,
    mlbHR: 0,
    exportRoute: '포스팅',
  },
  {
    id: 'mlb-kim-hyeseong',
    permanentId: 'KBO-OVR-0003',
    playerName: '김혜승',
    fromKboTeamId: '키움',
    position: '2B',
    role: '타자',
    mlbTeam: 'LA 모나크스',
    seasonExported: 2025,
    contractYears: 3,
    guaranteedUsdMillions: 12.5,
    status: '메이저리그 로스터',
    latestStatLine: 'LA 모나크스 (APB) 시즌 대기',
    lastUpdatedDate: '2027-03-25',
    mlbGames: 0,
    mlbAVG: 0,
    mlbHR: 0,
    exportRoute: '포스팅',
  },
  {
    id: 'mlb-song-sungmun',
    permanentId: 'KBO-OVR-0009',
    playerName: '송성민',
    fromKboTeamId: '키움',
    position: '3B',
    role: '타자',
    mlbTeam: '샌디에이고 네비게이터스',
    seasonExported: 2026,
    contractYears: 4,
    guaranteedUsdMillions: 15,
    status: '메이저리그 주전',
    latestStatLine: '샌디에이고 네비게이터스 (APB) 시즌 대기',
    lastUpdatedDate: '2027-03-25',
    mlbGames: 0,
    mlbAVG: 0,
    mlbHR: 0,
    exportRoute: '포스팅',
  },
];

const LEGACY_MLB_EXPORT_ID_TO_PERMANENT_ID: Readonly<Record<string, string>> = {
  'mlb-lee-junghoo': 'KBO-OVR-0001',
  'mlb-kim-haseong': 'KBO-OVR-0002',
  'mlb-kim-hyeseong': 'KBO-OVR-0003',
  'mlb-song-sungmun': 'KBO-OVR-0009',
};

const LEGACY_MLB_EXPORT_VIRTUAL_NAME_TO_PERMANENT_ID: Readonly<Record<string, string>> = {
  이정휘: 'KBO-OVR-0001',
  김하승: 'KBO-OVR-0002',
  김혜승: 'KBO-OVR-0003',
  송성민: 'KBO-OVR-0009',
};

function resolveMlbExportPermanentId(exp: MlbExportPlayerRecord): string | undefined {
  if (exp.permanentId) return exp.permanentId;
  if (LEGACY_MLB_EXPORT_ID_TO_PERMANENT_ID[exp.id]) {
    return LEGACY_MLB_EXPORT_ID_TO_PERMANENT_ID[exp.id];
  }
  if (exp.id.startsWith('mlb-sync-')) {
    return exp.id.slice('mlb-sync-'.length);
  }
  return LEGACY_MLB_EXPORT_VIRTUAL_NAME_TO_PERMANENT_ID[exp.playerName];
}

/**
 * career.mlbExports를 실제 해외파 엔진(amateurAndOverseas.overseasPlayers)의 소속팀·리그·성적·상태와 단일 진실 공급원으로 동기화
 * - MLB 타 구단 트레이드·FA 이적, 마이너(AAA/AA) 강등, 부상자 명단, 방출을 실시간 반영
 * - KBO 복귀 완료 또는 은퇴한 선수는 현역 MLB 진출 현황에서 자동 제외
 */
function sanitizeUnrealisticMlbPitcherExportInPlace(exp: MlbExportPlayerRecord): boolean {
  if (exp.role !== '투수') return false;
  const isStarter = exp.position === 'SP';
  const anomalyThreshold = isStarter ? 55 : 80;
  if (exp.mlbGames <= anomalyThreshold) return false;
  const fixedG = isStarter
    ? Math.min(33, Math.max(1, Math.round(exp.mlbGames * 0.22)))
    : Math.min(72, Math.max(1, Math.round(exp.mlbGames * 0.46)));
  exp.mlbGames = fixedG;
  if (exp.latestStatLine) {
    exp.latestStatLine = exp.latestStatLine.replace(/\b\d+G\b/, `${fixedG}G`);
  }
  return true;
}

export function syncMlbExportsWithOverseasInPlace(
  career: CareerSave,
  dateStr?: string
): void {
  const ovList = career.amateurAndOverseas?.overseasPlayers;
  if (!ovList || ovList.length === 0) return;
  if (!career.mlbExports) career.mlbExports = [];

  const ovByPermId = new Map(ovList.map((o) => [o.permanentId, o]));
  const ovByName = new Map(ovList.map((o) => [o.name, o]));
  const refDate = dateStr ?? getCurrentCareerDate(career).isoDate;

  // 1) 해외파 추적 명단에 있는 KBO 출신 선수 중 mlbExports에 누락된 현역 선수 자동 보충
  //    (permanentId 우선 매칭으로 로스터 패치 개명 시 이중 등록 원천 차단)
  for (const ov of ovList) {
    if (ov.originCategory === '아마추어직행') continue;
    if (ov.status === 'KBO복귀완료' || ov.status === '은퇴') continue;
    const alreadyTracked = career.mlbExports.some(
      (m) => resolveMlbExportPermanentId(m) === ov.permanentId || m.playerName === ov.name
    );
    if (!alreadyTracked) {
      const { clubName } = resolveLastRealOverseasClubAndLeague(ov);
      career.mlbExports.push({
        id: `mlb-sync-${ov.permanentId}`,
        permanentId: ov.permanentId,
        playerName: ov.name,
        fromKboTeamId: ov.originalKboTeamId ?? '키움',
        position: ov.position,
        role: ov.role,
        mlbTeam: ov.status === '방출대기' ? `전 ${clubName}` : ov.clubName,
        seasonExported: ov.mlbDebutSeason ?? career.season,
        contractYears: Math.max(1, ov.contractYearsRemaining),
        guaranteedUsdMillions: Number(
          Math.max(0.8, (ov.annualSalaryUsdThousands * Math.max(1, ov.contractYearsRemaining)) / 1000).toFixed(1)
        ),
        status: '메이저리그 로스터',
        latestStatLine: `${ov.clubName} (${normalizeOverseasLeagueLevel(ov.league)})`,
        lastUpdatedDate: refDate,
        mlbGames: 0,
        exportRoute: ov.originCategory === 'KBO출신(해외FA)' ? '해외FA' : '포스팅',
      });
    }
  }

  // 2) 각 mlbExports 항목을 실제 overseasPlayers 상태로 덮어쓰고,
  //    로스터 패치 개명으로 생긴 중복(예: 이정휘+이정후) 및 KBO복귀·은퇴 선수를 자동 정리
  const synced: MlbExportPlayerRecord[] = [];
  const seenPermIds = new Set<string>();
  const seenForeignNames = new Set<string>();
  for (const exp of career.mlbExports) {
    const resolvedPermId = resolveMlbExportPermanentId(exp);
    const ov = (resolvedPermId ? ovByPermId.get(resolvedPermId) : undefined) ?? ovByName.get(exp.playerName);
    if (!ov) {
      // 외국인 역수출 등 overseasPlayers에 없는 항목은 이름 기준 중복 제거 후 유지
      if (seenForeignNames.has(exp.playerName)) continue;
      seenForeignNames.add(exp.playerName);
      sanitizeUnrealisticMlbPitcherExportInPlace(exp);
      synced.push(exp);
      continue;
    }
    if (ov.status === 'KBO복귀완료' || ov.status === '은퇴') {
      continue;
    }
    if (seenPermIds.has(ov.permanentId)) {
      continue;
    }
    seenPermIds.add(ov.permanentId);
    exp.permanentId = ov.permanentId;
    exp.playerName = ov.name;
    if (exp.exportRoute !== '외국인역수출' && exp.exportRoute !== '아시아쿼터역수출') {
      exp.exportRoute = ov.originCategory === 'KBO출신(해외FA)' ? '해외FA' : '포스팅';
    }

    const normLv = normalizeOverseasLeagueLevel(ov.league);
    const { clubName: lastClub } = resolveLastRealOverseasClubAndLeague(ov);
    const stat = ov.seasonStatsByLevel?.[normLv] ?? ov.currentSeasonStats;
    const g = stat?.g ?? 0;

    exp.mlbTeam = ov.status === '방출대기' || normLv === 'FA/방출' ? `전 ${lastClub}` : ov.clubName;
    exp.contractYears = Math.max(0, ov.contractYearsRemaining);
    if (ov.annualSalaryUsdThousands > 0 && ov.contractYearsRemaining > 0) {
      exp.guaranteedUsdMillions = Number(
        Math.max(0.5, (ov.annualSalaryUsdThousands * ov.contractYearsRemaining) / 1000).toFixed(1)
      );
    }
    exp.mlbGames = g;

    if (ov.status === '부상자명단' || ov.status === '재활경기') {
      exp.status = '부상자 명단';
    } else if (ov.status === '방출대기' || normLv === 'FA/방출') {
      exp.status = 'FA/방출';
    } else if (normLv === 'AAA') {
      exp.status = '마이너 AAA';
    } else if (normLv !== 'MLB') {
      exp.status = '마이너리그';
    } else if (ov.role === '타자') {
      const avg = stat?.avg ?? 0;
      const ops = stat?.ops ?? 0;
      const pa = stat?.pa ?? Math.round(g * 3.5);
      const isGuaranteedStar =
        ov.ability >= 86 &&
        ov.contractType === '메이저보장' &&
        ov.annualSalaryUsdThousands >= 8000;
      const paPerGame = g > 0 ? pa / g : 0;
      exp.status =
        g >= 35 && pa >= 130 && ops >= 0.865 && avg >= 0.285
          ? '올스타급 활약'
          : (g === 0 && isGuaranteedStar) ||
              (g >= 20 && pa >= 72 && paPerGame >= 3.3 && (ops >= 0.745 || (ov.ability >= 85 && ops >= 0.710))) ||
              (g > 0 && g < 20 && isGuaranteedStar && ops >= 0.700)
            ? '메이저리그 주전'
            : '메이저리그 로스터';
    } else {
      const era = stat?.era ?? 4.3;
      const whip = stat?.whip ?? 1.32;
      const ip = stat?.ip ?? 0;
      const svHld = (stat?.sv ?? 0) + (stat?.hld ?? 0);
      const isStarter = ov.position === 'SP';
      const isGuaranteedStar =
        ov.ability >= 86 &&
        ov.contractType === '메이저보장' &&
        ov.annualSalaryUsdThousands >= 8000;
      exp.status =
        (isStarter ? ip >= 45 : ip >= 20) && era <= 2.95 && whip <= 1.08
          ? '올스타급 활약'
          : (g === 0 && isGuaranteedStar) ||
              (isStarter
                ? ip >= 25 && era <= 4.05 && whip <= 1.32
                : ip >= 14 && era <= 3.55 && svHld >= 4) ||
              (g > 0 && g < 5 && isGuaranteedStar && era <= 4.25)
            ? '메이저리그 주전'
            : '메이저리그 로스터';
    }

    if (ov.status === '방출대기' || normLv === 'FA/방출') {
      exp.latestStatLine = `FA/방출 · 전 ${lastClub} (${ov.originalKboTeamId ? `${KBO_TEAMS[ov.originalKboTeamId].shortName} 복귀 가능` : '거취 모색'})`;
    } else if (g === 0) {
      exp.latestStatLine = `${ov.clubName} (${normLv}) ${career.season}시즌 대기`;
    } else if (ov.role === '타자') {
      const avg = stat?.avg ?? 0;
      const hr = stat?.hr ?? 0;
      const ops = stat?.ops ?? 0;
      exp.mlbAVG = avg;
      exp.mlbHR = hr;
      exp.latestStatLine = `${normLv} ${g}G 타율 ${avg.toFixed(3).replace(/^0/, '')} · ${hr}홈런 · OPS ${ops.toFixed(3)} (${ov.clubName})`;
    } else {
      const era = stat?.era ?? 0;
      const wins = stat?.w ?? 0;
      const so = stat?.so ?? 0;
      exp.mlbERA = era;
      exp.mlbWins = wins;
      exp.mlbSO = so;
      exp.latestStatLine = `${normLv} ${g}G ${wins}승 · ${so}K · ERA ${era.toFixed(2)} (${ov.clubName})`;
    }

    if (dateStr) exp.lastUpdatedDate = dateStr;
    synced.push(exp);
  }

  career.mlbExports = synced;
}

/**
 * 시즌 전환 때 해외 계약이 끝나는 외국인·아시아쿼터 처리: 은퇴(만 36세 이상) → 재계약(활약·나이 기준, 한 번만) → 계약 종료
 * - 이미 오래전에 계약이 끝난 선수는 재계약하지 않고, 은퇴 나이가 되면 은퇴로만 표시한다
 */
export function settleForeignExportContractsInPlace(career: CareerSave, nextSeason: number, dateStr: string): void {
  const renewed: MlbExportPlayerRecord[] = [];
  const retired: MlbExportPlayerRecord[] = [];
  // 선수별로 고정된 추첨 (여러 번 불러도 같은 결과)
  const rollFor = (exp: MlbExportPlayerRecord) => {
    let h = ((career.seed || 2027) * 31 + nextSeason * 977) >>> 0;
    for (const ch of exp.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return new SeededRng(h).next();
  };
  const byKey = new Map<string, Player>();
  for (const p of Object.values(career.players)) {
    byKey.set(p.id, p);
    if (p.permanentId) byKey.set(p.permanentId, p);
  }
  for (const exp of career.mlbExports ?? []) {
    if (!isForeignExportRoute(exp) || exp.retiredSeason) continue;
    const endSeason = getForeignExportEndSeason(exp);
    if (endSeason > nextSeason) continue;
    const player = exp.permanentId ? byKey.get(exp.permanentId) : undefined;
    // 다시 국내 구단에서 뛰는 선수는 해외 은퇴·재계약 대상이 아님
    if (player && player.rosterTier !== '해외이적') continue;
    const age = player ? (player.birthYear ? nextSeason - player.birthYear : player.age) : 30;
    if (age >= FOREIGN_EXPORT_RETIRE_AGE) {
      exp.retiredSeason = nextSeason - 1;
      if (endSeason === nextSeason) retired.push(exp);
      continue;
    }
    if (endSeason !== nextSeason || rollFor(exp) >= getForeignExportRenewalChance(exp, age)) continue;
    const annual = exp.guaranteedUsdMillions / Math.max(1, exp.contractYears);
    const isStar = exp.status === '올스타급 활약';
    const isRegular = isStar || exp.status === '메이저리그 주전' || exp.status === 'NPB 1군 주전';
    const years = isRegular && age <= 31 ? 2 : 1;
    exp.renewedSeason = nextSeason;
    exp.contractYears = years;
    exp.guaranteedUsdMillions = Number(Math.max(0.3, annual * years * (isStar ? 1.25 : isRegular ? 1.05 : 0.85)).toFixed(1));
    exp.latestStatLine = `${nextSeason}시즌 ${exp.mlbTeam} 재계약 (${years}년 $${exp.guaranteedUsdMillions}M)`;
    exp.lastUpdatedDate = dateStr;
    if (player) {
      appendPlayerMlbHistoryInPlace(
        player,
        exp.mlbTeam,
        nextSeason,
        nextSeason + years - 1,
        `${nextSeason} ${exp.mlbTeam} 재계약 (${years}년 $${exp.guaranteedUsdMillions}M)`,
        exp.targetLeague ?? 'MLB'
      );
    }
    renewed.push(exp);
  }
  if (renewed.length === 0 && retired.length === 0) return;
  const parts = [
    ...renewed.map((e) => `${e.playerName}(${e.mlbTeam}) ${e.contractYears}년 재계약`),
    ...retired.map((e) => `${e.playerName}(${e.mlbTeam}) 현역 은퇴`),
  ];
  pushNews(career, {
    date: dateStr,
    category: 'MLB소식',
    headline: `[해외 진출 외국인 거취] 재계약 ${renewed.length}명 · 은퇴 ${retired.length}명`,
    body: `해외로 떠난 전 KBO 외국인·아시아쿼터 선수들의 거취가 정해졌습니다. ${parts.join(', ')}.`,
    isHighlight: false,
  });
}

export function recordMlbExportPlayer(
  next: CareerSave,
  player: Player,
  mlbTeam: string,
  years: number,
  guaranteedUsdMillions: number,
  dateStr: string,
  exportRoute: '포스팅' | '해외FA' | '외국인역수출' | '아시아쿼터역수출' = '포스팅',
  contractTier: '메이저계약' | '마이너계약' | 'NPB계약' = '메이저계약',
  exportSeasonOverride?: number,
  targetLeagueOverride?: 'MLB' | 'NPB'
): void {
  const exportSeason = exportSeasonOverride ?? next.season;
  const fromTeamId = player.formerTeamId ?? player.teamId;
  const targetLeague: 'MLB' | 'NPB' =
    targetLeagueOverride ?? (contractTier === 'NPB계약' ? 'NPB' : 'MLB');
  const isNpb = targetLeague === 'NPB';
  const isMinor = !isNpb && contractTier === '마이너계약';
  const isForeignOrAsianRoute =
    exportRoute === '외국인역수출' || exportRoute === '아시아쿼터역수출';
  const playerRoleLabel = exportRoute === '아시아쿼터역수출' ? '아시아쿼터' : '외국인';
  const routeLabel =
    exportRoute === '해외FA'
      ? '해외 FA'
      : isForeignOrAsianRoute
      ? isNpb
        ? `${playerRoleLabel} JPB 진출`
        : isMinor
        ? `${playerRoleLabel} 마이너리그 계약`
        : `${playerRoleLabel} APB 역수출`
      : '포스팅';
  const initialStatus: MlbExportPlayerRecord['status'] = isNpb
    ? guaranteedUsdMillions / Math.max(1, years) >= 1.4 || player.ability >= 78
      ? 'NPB 1군 주전'
      : 'NPB 1군 로스터'
    : isMinor
    ? '마이너 AAA'
    : guaranteedUsdMillions >= 45 ||
      (isForeignOrAsianRoute &&
        (guaranteedUsdMillions / Math.max(1, years) >= 7.0 || player.ability >= 83))
    ? '메이저리그 주전'
    : '메이저리그 로스터';
  const latestStatLine = isNpb
    ? `${exportSeason}시즌 ${mlbTeam} JPB 1군 입단 확정 (${years}년 $${guaranteedUsdMillions}M)`
    : isMinor
    ? `${exportSeason}시즌 ${mlbTeam} 마이너리그 계약 입단 (스프링캠프 초청 · AAA 시작)`
    : `${exportSeason}시즌 ${mlbTeam} ${routeLabel} 입단 확정 (${years}년 $${guaranteedUsdMillions}M)`;
  const playerPermId = player.permanentId ?? player.id;
  const rec: MlbExportPlayerRecord = {
    id: `${isNpb ? 'npb' : 'mlb'}-${exportSeason}-${player.id}`,
    permanentId: playerPermId,
    playerName: player.name,
    fromKboTeamId: fromTeamId,
    position: player.position,
    role: player.role,
    mlbTeam,
    seasonExported: exportSeason,
    contractYears: years,
    guaranteedUsdMillions,
    status: initialStatus,
    latestStatLine,
    lastUpdatedDate: dateStr,
    mlbGames: 0,
    exportRoute,
    contractTier,
    targetLeague,
  };
  next.mlbExports = [
    rec,
    ...(next.mlbExports ?? []).filter(
      (m) => m.playerName !== player.name && resolveMlbExportPermanentId(m) !== playerPermId
    ),
  ];
  ensureFranchiseState(next);
  const endSeason = exportSeason + Math.max(0, years - 1);
  appendPlayerMlbHistoryInPlace(
    player,
    mlbTeam,
    exportSeason,
    endSeason,
    isNpb
      ? `${exportSeason} JPB ${mlbTeam} 1군 진출 (${years}년 $${guaranteedUsdMillions}M)`
      : isMinor
      ? `${exportSeason} ${mlbTeam} 마이너리그 계약 (스프링캠프 초청 · 승격 시 $${guaranteedUsdMillions}M)`
      : `${exportSeason} APB ${routeLabel} 진출 (${years}년 $${guaranteedUsdMillions}M)`,
    targetLeague
  );

  // 기존 해외파 추적 시스템(amateurAndOverseas.overseasPlayers)에도 즉시 소속팀·계약 반영
  if (player.category === '국내' && next.amateurAndOverseas?.overseasPlayers) {
    const permId = player.permanentId ?? player.id;
    const existing = next.amateurAndOverseas.overseasPlayers.find(
      (o) => o.permanentId === permId || o.sourceKboPlayerId === player.id || o.name === player.name
    );
    const resolvedOriginCategory =
      exportRoute === '해외FA' ? ('KBO출신(해외FA)' as const) : ('KBO출신(포스팅)' as const);
    const resolvedReturnRestrictionNote =
      exportRoute === '해외FA'
        ? `KBO 해외 FA APB 진출 (${KBO_TEAMS[fromTeamId].shortName} 출신) — 국내 복귀 시 전 구단 자유 계약(해외 FA 복귀)`
        : `KBO 포스팅 APB 진출 (${KBO_TEAMS[fromTeamId].shortName} 원소속) — 국내 복귀 시 원소속 구단 복귀 규정 적용`;
    const annualSalaryUsdThousands = Math.round((guaranteedUsdMillions / Math.max(1, years)) * 1000);
    const startCfg = determineInitialOverseasLeague({
      originCategory: resolvedOriginCategory,
      age: player.age,
      ability: player.ability,
      potential: player.potential,
      annualSalaryUsdThousands,
      guaranteedUsdMillions,
      clubName: mlbTeam,
    });
    const cleanTransferNote = `APB ${routeLabel} ${years}년 $${guaranteedUsdMillions}M 계약`;
    const mappedMilitary = mapKboPlayerMilitaryToOverseas(player);
    if (existing) {
      existing.originCategory = resolvedOriginCategory;
      existing.returnRestrictionNote = resolvedReturnRestrictionNote;
      existing.league = startCfg.league;
      existing.clubName = mlbTeam;
      existing.contractYearsRemaining = years;
      existing.contractStartSeason = exportSeason;
      existing.annualSalaryUsdThousands = annualSalaryUsdThousands;
      existing.contractType = startCfg.contractType;
      existing.minorOptionsRemaining = startCfg.minorOptionsRemaining;
      existing.rosterCompetition = startCfg.rosterCompetition;
      existing.status = '현역';
      if (startCfg.league === 'MLB' && !existing.mlbDebutSeason) {
        existing.mlbDebutSeason = exportSeason;
      }
      if (existing.currentSeasonStats && (existing.currentSeasonStats.g ?? 0) === 0) {
        existing.currentSeasonStats.season = exportSeason;
        existing.currentSeasonStats.league = startCfg.league;
        existing.currentSeasonStats.clubName = mlbTeam;
      }
      if (mappedMilitary.militaryStatus) {
        existing.militaryStatus = mappedMilitary.militaryStatus;
      }
      if (mappedMilitary.militaryNote) {
        existing.militaryNote = mappedMilitary.militaryNote;
      }
      const toClubLabel = `${mlbTeam} (${startCfg.league})`;
      const sanitizedPrev = (existing.transferHistory ?? []).filter((ev) => {
        const n = (ev.note ?? '').trim();
        if (/^KBO에서 .+ 진출 \(.+ 시작 · .+\)$/.test(n)) return false;
        // ensureAmateurAndOverseasStateInPlace에서 동일 시즌·동일 구단 계약이 이미 추가된 경우 중복 방지
        if (
          (ev.season === exportSeason || ev.season === next.season) &&
          ev.eventType === '계약' &&
          ev.toClub === toClubLabel &&
          n === cleanTransferNote
        ) {
          return false;
        }
        return true;
      });
      existing.transferHistory = [
        {
          date: dateStr,
          season: exportSeason,
          eventType: '계약',
          fromClub: KBO_TEAMS[fromTeamId].name,
          toClub: toClubLabel,
          toLeague: startCfg.league,
          note: cleanTransferNote,
        },
        ...sanitizedPrev,
      ];
      ensureOverseasProgressionFieldsInPlace(existing, exportSeason);
    } else {
      const createdOv = {
        permanentId: permId,
        sourceKboPlayerId: player.id,
        name: player.name,
        birthYear: player.birthYear ?? next.season - player.age,
        birthDate: player.birthDate ?? null,
        age: player.age,
        role: player.role,
        position: player.position,
        ability: player.ability,
        potential: player.potential,
        originCategory: resolvedOriginCategory,
        originalKboTeamId: fromTeamId,
        league: startCfg.league,
        clubName: mlbTeam,
        contractYearsRemaining: years,
        contractStartSeason: exportSeason,
        annualSalaryUsdThousands,
        contractType: startCfg.contractType,
        minorOptionsRemaining: startCfg.minorOptionsRemaining,
        rosterCompetition: startCfg.rosterCompetition,
        status: '현역' as const,
        returnRestrictionActive: false,
        returnRestrictionNote: resolvedReturnRestrictionNote,
        currentSeasonStats: {
          season: exportSeason,
          league: startCfg.league,
          clubName: mlbTeam,
          g: 0,
          ...(player.role === '타자'
            ? { pa: 0, ab: 0, avg: 0, obp: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 }
            : { w: 0, l: 0, era: 0, whip: 0, ip: 0, so: 0, hld: 0, sv: 0 }),
        },
        seasonHistory: [],
        transferHistory: [
          {
            date: dateStr,
            season: exportSeason,
            eventType: '계약' as const,
            fromClub: KBO_TEAMS[fromTeamId].name,
            toClub: `${mlbTeam} (${startCfg.league})`,
            toLeague: startCfg.league,
            note: cleanTransferNote,
          },
        ],
        mlbDebutSeason: startCfg.league === 'MLB' ? exportSeason : undefined,
        militaryStatus: mappedMilitary.militaryStatus,
        militaryNote: mappedMilitary.militaryNote,
      };
      ensureOverseasProgressionFieldsInPlace(createdOv, exportSeason);
      next.amateurAndOverseas.overseasPlayers.unshift(createdOv);
    }
  }
}

export function simulateMlbExportsAndOtherClubNews(
  next: CareerSave,
  rng: SeededRng,
  dateStr: string,
  seriesGames: GameRecord[]
): void {
  ensureFranchiseState(next);
  const myTeam = next.playerTeamId;
  const seriesNo = next.currentSeriesIndex;

  // 1) Other 9 clubs headline news every 2 series (sweep, hot streak, rival star performance, standings shakeup)
  if (seriesNo % 2 === 0 && seriesGames.length > 0) {
    const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
    const otherClubs = standings.filter((s) => s.teamId !== myTeam);
    // Check if any other club swept this 3-game series
    const seriesWins = new Map<TeamId, number>();
    for (const g of seriesGames) {
      if (g.winner && g.winner !== '무승부' && g.winner !== myTeam) {
        seriesWins.set(g.winner, (seriesWins.get(g.winner) ?? 0) + 1);
      }
    }
    const sweeper = Array.from(seriesWins.entries()).find(([, w]) => w >= 3);
    if (sweeper) {
      const [sweepTid] = sweeper;
      const st = standings.find((r) => r.teamId === sweepTid);
      const star = Object.values(next.players)
        .filter((p) => p.teamId === sweepTid && p.rosterTier === '1군')
        .sort((a, b) => b.ability - a.ability)[0];
      pushNews(next, {
        date: dateStr,
        category: '타구단소식',
        headline: `[타구단 소식] ${KBO_TEAMS[sweepTid].name}, 3연전 스윕 질주… 시즌 ${st?.rank ?? '-'}위 도약`,
        body: `${KBO_TEAMS[sweepTid].name}이(가) 이번 3연전을 전승으로 쓸어 담으며 시즌 ${st?.wins ?? 0}승 ${st?.losses ?? 0}패를 기록했습니다. ${star ? `주축 ${star.name}(${star.position})의 활약이 빛났습니다.` : ''}`,
        teamId: sweepTid,
      });
    } else if (otherClubs.length > 0) {
      const leader = otherClubs[0];
      const parseStreak = (s: string): { kind: 'W' | 'L' | 'NONE'; count: number } => {
        if (s.endsWith('연승')) return { kind: 'W', count: parseInt(s, 10) || 0 };
        if (s.endsWith('연패')) return { kind: 'L', count: parseInt(s, 10) || 0 };
        if (s.startsWith('W')) return { kind: 'W', count: Number(s.slice(1)) || 0 };
        if (s.startsWith('L')) return { kind: 'L', count: Number(s.slice(1)) || 0 };
        return { kind: 'NONE', count: 0 };
      };
      const hotStreak = otherClubs.find((c) => {
        const st = parseStreak(c.streak);
        return st.kind === 'W' && st.count >= 4;
      });
      const coldStreak = otherClubs.find((c) => {
        const st = parseStreak(c.streak);
        return st.kind === 'L' && st.count >= 4;
      });
      const picked = hotStreak ?? coldStreak ?? leader;
      const pickedStreak = parseStreak(picked.streak);
      const isHot = pickedStreak.kind === 'W' && pickedStreak.count >= 4;
      const isCold = pickedStreak.kind === 'L' && pickedStreak.count >= 4;
      pushNews(next, {
        date: dateStr,
        category: '타구단소식',
        headline: isHot
          ? `[타구단 소식] ${KBO_TEAMS[picked.teamId].shortName} ${pickedStreak.count}연승 상승세, 리그 ${picked.rank}위 순항`
          : isCold
          ? `[타구단 소식] ${KBO_TEAMS[picked.teamId].shortName}, ${pickedStreak.count}연패 탈출 총력전 (${picked.wins}승 ${picked.losses}패)`
          : `[타구단 소식] ${KBO_TEAMS[picked.teamId].shortName}, 리그 ${picked.rank}위 선두권 경쟁 (${picked.wins}승 ${picked.losses}패)`,
        body: `${KBO_TEAMS[picked.teamId].name}이(가) 시즌 ${picked.games}경기 기준 ${picked.wins}승 ${picked.losses}패(승률 ${picked.pct.toFixed(3)}, ${picked.rank}위)로 치열한 순위 경쟁을 이어가고 있습니다.`,
        teamId: picked.teamId,
      });
    }
  }

  // 2) Sync Korean MLB exports directly from amateurAndOverseas.overseasPlayers (no fake duplicate stats!)
  //    Only foreign reverse-exports (not tracked in overseasPlayers) simulate lightweight MLB updates here.
  syncMlbExportsWithOverseasInPlace(next, dateStr);
  if (seriesNo > 0 && seriesNo % 4 === 0 && (next.mlbExports?.length ?? 0) > 0) {
    const trackedNames = new Set(
      (next.amateurAndOverseas?.overseasPlayers ?? []).map((o) => o.name)
    );
    for (const exp of next.mlbExports!) {
      if (isPastForeignExport(exp, next.season)) continue; // 계약이 끝난 외국인은 마지막 성적 그대로 보관
      if (trackedNames.has(exp.playerName)) continue; // 이미 overseasPlayers에서 실제 성적·소속팀 동기화 완료!
      sanitizeUnrealisticMlbPitcherExportInPlace(exp);
      const isNpb =
        exp.targetLeague === 'NPB' ||
        exp.contractTier === 'NPB계약' ||
        exp.status === 'NPB 1군 주전' ||
        exp.status === 'NPB 1군 로스터';
      const isMinorAaa = !isNpb && (exp.status === '마이너 AAA' || exp.status === '마이너리그');
      if (exp.role === '타자') {
        const maxSeasonBatterG = isNpb ? 143 : 158;
        exp.mlbGames = Math.min(maxSeasonBatterG, exp.mlbGames + rng.int(8, 12));
        const avg = isNpb
          ? Number((0.235 + rng.next() * 0.085).toFixed(3))
          : isMinorAaa
          ? Number((0.235 + rng.next() * 0.085).toFixed(3))
          : Number((0.205 + rng.next() * 0.09).toFixed(3));
        const addHr = rng.next() < 0.65 ? rng.int(0, 2) : rng.int(2, 3);
        exp.mlbAVG = avg;
        exp.mlbHR = (exp.mlbHR ?? 0) + addHr;
        if (isNpb) {
          exp.status =
            exp.mlbGames >= 36 && avg >= 0.3
              ? '올스타급 활약'
              : exp.mlbGames >= 20 && avg >= 0.265
                ? 'NPB 1군 주전'
                : 'NPB 1군 로스터';
          exp.latestStatLine = `JPB 1군 ${exp.mlbGames}G 타율 ${avg.toFixed(3).replace(/^0/, '')} · ${exp.mlbHR}홈런 (${exp.mlbTeam})`;
        } else if (isMinorAaa) {
          const calledUp = exp.mlbGames >= 28 && avg >= 0.295 && rng.next() < 0.22;
          if (calledUp) {
            exp.status = '메이저리그 로스터';
            exp.latestStatLine = `APB 승격 · ${exp.mlbGames}G 타율 ${avg.toFixed(3).replace(/^0/, '')} · ${exp.mlbHR}홈런 (${exp.mlbTeam})`;
            pushNews(next, {
              date: dateStr,
              category: 'MLB소식',
              headline: `[APB 빅리그 콜업] 전 KBO ${exp.exportRoute === '아시아쿼터역수출' ? '아시아쿼터' : '외국인'} ${exp.playerName}, ${exp.mlbTeam} APB 빅리그 승격!`,
              body: `마이너리그 계약으로 미국 무대에 재도전한 전 ${KBO_TEAMS[exp.fromKboTeamId].shortName} ${exp.playerName} 선수가 트리플A 호성적(타율 ${avg.toFixed(3).replace(/^0/, '')} · ${exp.mlbHR}홈런)을 바탕으로 ${exp.mlbTeam} 26인 로스터에 전격 콜업됐습니다.`,
              teamId: exp.fromKboTeamId,
              isHighlight: true,
            });
          } else {
            exp.status = '마이너 AAA';
            exp.latestStatLine = `AAA ${exp.mlbGames}G 타율 ${avg.toFixed(3).replace(/^0/, '')} · ${exp.mlbHR}홈런 (${exp.mlbTeam} 산하)`;
          }
        } else {
          exp.status =
            exp.mlbGames >= 40 && avg >= 0.295
              ? '올스타급 활약'
              : exp.mlbGames >= 25 && avg >= 0.265
                ? '메이저리그 주전'
                : '메이저리그 로스터';
          exp.latestStatLine = `APB ${exp.mlbGames}G 타율 ${avg.toFixed(3).replace(/^0/, '')} · ${exp.mlbHR}홈런 (${exp.mlbTeam})`;
        }
      } else {
        // 투수는 선발(SP: MLB 34G / NPB 28G) / 불펜(RP·CL: MLB 75G / NPB 65G) 분리 적용
        const isStarter = exp.position === 'SP';
        const maxSeasonPitcherG = isNpb ? (isStarter ? 28 : 65) : isStarter ? 34 : 75;
        const rawAddG = isStarter ? (rng.next() < 0.55 ? 2 : 3) : rng.int(4, 6);
        const addG = Math.max(0, Math.min(maxSeasonPitcherG - exp.mlbGames, rawAddG));
        const prevG = exp.mlbGames;
        exp.mlbGames = prevG + addG;

        const periodEra = isNpb
          ? Number((2.35 + rng.next() * 2.05).toFixed(2))
          : isMinorAaa
          ? Number((2.75 + rng.next() * 2.35).toFixed(2))
          : Number((3.15 + rng.next() * 2.25).toFixed(2));
        const era =
          prevG > 0 && exp.mlbERA !== undefined && addG > 0
            ? Number(((exp.mlbERA * prevG + periodEra * addG) / (prevG + addG)).toFixed(2))
            : exp.mlbERA ?? periodEra;
        exp.mlbERA = era;

        if (addG > 0) {
          let addWins = 0;
          const winChancePerGame = isStarter ? (era <= 3.5 ? 0.42 : 0.28) : 0.09;
          for (let k = 0; k < addG; k++) {
            if (rng.next() < winChancePerGame) addWins += 1;
          }
          const addSO = isStarter
            ? Math.round(addG * (4.4 + rng.next() * 2.7))
            : Math.round(addG * (0.85 + rng.next() * 0.55));
          exp.mlbWins = (exp.mlbWins ?? 0) + addWins;
          exp.mlbSO = (exp.mlbSO ?? 0) + addSO;
        }

        const callUpMinG = isStarter ? 10 : 18;
        const allStarMinG = isStarter ? 16 : 28;
        const starterMinG = isStarter ? 8 : 16;
        if (isNpb) {
          exp.status =
            exp.mlbGames >= (isStarter ? 14 : 24) && era <= (isStarter ? 2.55 : 2.35)
              ? '올스타급 활약'
              : exp.mlbGames >= (isStarter ? 7 : 14) && era <= (isStarter ? 3.55 : 3.25)
                ? 'NPB 1군 주전'
                : 'NPB 1군 로스터';
          exp.latestStatLine = `JPB 1군 ${exp.mlbGames}G ${exp.mlbWins ?? 0}승 · ${exp.mlbSO ?? 0}K · ERA ${era.toFixed(2)} (${exp.mlbTeam})`;
        } else if (isMinorAaa) {
          const calledUp = exp.mlbGames >= callUpMinG && era <= 3.15 && rng.next() < 0.22;
          if (calledUp) {
            exp.status = '메이저리그 로스터';
            exp.latestStatLine = `APB 승격 · ${exp.mlbGames}G ${exp.mlbWins ?? 0}승 · ${exp.mlbSO ?? 0}K · ERA ${era.toFixed(2)} (${exp.mlbTeam})`;
            pushNews(next, {
              date: dateStr,
              category: 'MLB소식',
              headline: `[APB 빅리그 콜업] 전 KBO ${exp.exportRoute === '아시아쿼터역수출' ? '아시아쿼터' : '외국인'} ${exp.playerName}, ${exp.mlbTeam} APB 빅리그 승격!`,
              body: `마이너리그 계약으로 도전을 이어온 전 ${KBO_TEAMS[exp.fromKboTeamId].shortName} ${exp.playerName} 투수가 트리플A 호투(ERA ${era.toFixed(2)} · ${exp.mlbSO ?? 0}K)에 힘입어 ${exp.mlbTeam} 빅리그 로스터에 승격됐습니다.`,
              teamId: exp.fromKboTeamId,
              isHighlight: true,
            });
          } else {
            exp.status = '마이너 AAA';
            exp.latestStatLine = `AAA ${exp.mlbGames}G ${exp.mlbWins ?? 0}승 · ${exp.mlbSO ?? 0}K · ERA ${era.toFixed(2)} (${exp.mlbTeam} 산하)`;
          }
        } else {
          exp.status =
            exp.mlbGames >= allStarMinG && era <= (isStarter ? 2.95 : 2.65)
              ? '올스타급 활약'
              : exp.mlbGames >= starterMinG && era <= (isStarter ? 3.85 : 3.55)
                ? '메이저리그 주전'
                : '메이저리그 로스터';
          exp.latestStatLine = `APB ${exp.mlbGames}G ${exp.mlbWins ?? 0}승 · ${exp.mlbSO ?? 0}K · ERA ${era.toFixed(2)} (${exp.mlbTeam})`;
        }
      }
      exp.lastUpdatedDate = dateStr;
    }

    const spotlightPool = next.mlbExports!.filter(
      (e) =>
        e.status !== 'FA/방출' &&
        e.status !== '부상자 명단' &&
        e.mlbGames > 0 &&
        !isPastForeignExport(e, next.season)
    );
    const spotlight =
      spotlightPool.length > 0
        ? spotlightPool[(seriesNo / 4) % spotlightPool.length]
        : undefined;
    if (spotlight) {
      const isSpotlightNpb =
        spotlight.targetLeague === 'NPB' ||
        spotlight.contractTier === 'NPB계약' ||
        spotlight.status === 'NPB 1군 주전' ||
        spotlight.status === 'NPB 1군 로스터';
      pushNews(next, {
        date: dateStr,
        category: 'MLB소식',
        headline: `[${isSpotlightNpb ? 'NPB' : 'MLB'} 진출 소식] ${spotlight.playerName}(${spotlight.mlbTeam}), ${spotlight.status} — ${spotlight.latestStatLine}`,
        body: `전 ${KBO_TEAMS[spotlight.fromKboTeamId].name} 소속 ${spotlight.playerName} 선수가 ${spotlight.mlbTeam}에서 ${spotlight.latestStatLine} 성적을 기록 중입니다.`,
        teamId: spotlight.fromKboTeamId,
        isHighlight: spotlight.status === '올스타급 활약',
      });
    }
  }
}

export function processOffseasonOtherClubMlbPostings(
  next: CareerSave,
  rng: SeededRng,
  options?: { seasonKey?: number; postingDate?: string }
): Player[] {
  ensureFranchiseState(next);
  const isPreRolloverOffseason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season;
  const seasonKey = options?.seasonKey ?? (isPreRolloverOffseason ? next.season : next.season - 1);
  if (next.aiPostingProcessedSeason === seasonKey) return [];
  next.aiPostingProcessedSeason = seasonKey;

  // 신청 기간(11/1~12/5) 안에서 신청·승인하고, 공시 후 30일 협상은 날짜 진행에 맞춰 결과가 나온다
  const requestedDate = [`${seasonKey}-11-01`, options?.postingDate ?? `${seasonKey}-12-05`].sort()[1];
  const approvedDate = [requestedDate, `${seasonKey}-12-05`].sort()[0];
  const { announced, deadline } = getPostingNegotiationDates(approvedDate);

  // AI 구단 포스팅: 구단별로 오프시즌 한도(기본 1명, 에디터에서 변경) 적용, 리그 합산 한도는 없음. 실패한 선수는 다음 해 11월부터 재도전 가능
  const postingLimit = getMlbPostingSeasonLimit(next);
  const postedCountByTeam = new Map<TeamId, number>();
  const countTeamPosting = (tid: TeamId) => postedCountByTeam.set(tid, (postedCountByTeam.get(tid) ?? 0) + 1);
  const isTeamPostingFull = (tid: TeamId) => (postedCountByTeam.get(tid) ?? 0) >= postingLimit;
  for (const r of next.postingRecords ?? []) {
    if (
      r.status === '협상중' ||
      (r.cycleSeason ?? Number(r.requestedDate?.slice(0, 4) ?? NaN)) === seasonKey
    ) {
      countTeamPosting(r.teamId);
    }
  }
  // 해외 구단과 마찬가지로 최근 3시즌 성적만 본다
  const recordScoreOf = (p: Player) => evaluateOverseasRecord(p, seasonKey).score;
  const candidates = Object.values(next.players)
    .filter((p) => {
      if (
        p.teamId === next.playerTeamId ||
        p.category !== '국내' ||
        p.rosterTier !== '1군' ||
        isMilitaryServing(p.militaryStatus) ||
        hasPlayerAttemptedMlbPosting(next, p) ||
        isTeamPostingFull(p.teamId)
      ) {
        return false;
      }
      const qualSeasons = Math.max(
        p.serviceYears ?? 0,
        Math.floor((p.registrationDays ?? 0) / 145)
      );
      if (qualSeasons < 7) return false;
      // 이미 FA 신분이거나 이번 오프시즌 계약 만료로 FA 시장에 바로 진입하는 선수는 포스팅 대신 해외 FA 경로로 진출
      // (다년 계약 잔여 2년 이상인 스타 선수는 FA 자격 연차가 넘더라도 구단 승인 포스팅 대상에서 제외하지 않음)
      const isAboutToHitFa =
        isPlayerActiveFaStatus(p) ||
        (qualSeasons >= 8 && (p.contract.yearsRemaining ?? 0) <= 1);
      if (isAboutToHitFa) return false;

      if (p.age < 24 || p.age > 31) return false;
      const score = recordScoreOf(p);
      if (score < OVERSEAS_RECORD_MIN_SCORE) return false;

      const ageAdj = p.age <= 27 ? 2 : p.age >= 30 ? -1 : 0;
      const interestAdj =
        p.overseasInterest === '적극희망' ? 3 : p.overseasInterest === '관심' ? 1 : 0;
      return score + ageAdj + interestAdj >= 85;
    })
    .sort((a, b) => {
      const scoreOf = (p: Player) =>
        recordScoreOf(p) +
        (p.overseasInterest === '적극희망' ? 3 : p.overseasInterest === '관심' ? 1 : 0) +
        (p.age <= 27 ? 2 : 0);
      return scoreOf(b) - scoreOf(a);
    });

  if (candidates.length === 0) return [];

  const postedPlayers: Player[] = [];
  for (const target of candidates) {
    const fromTeamId = target.teamId;
    if (isTeamPostingFull(fromTeamId)) continue;
    const ageAdj = target.age <= 27 ? 2 : target.age >= 30 ? -1 : 0;
    const interestAdj =
      target.overseasInterest === '적극희망' ? 3 : target.overseasInterest === '관심' ? 1 : 0;
    const effective = recordScoreOf(target) + ageAdj + interestAdj;

    const postProb =
      effective >= 90 || (target.overseasInterest === '적극희망' && effective >= 87)
        ? 0.78
        : effective >= 87
        ? 0.58
        : 0.38;
    if (rng.next() > postProb) continue;
    countTeamPosting(fromTeamId);
    target.postedThisYear = true;
    target.mlbPostingAttempted = true;
    next.postingRecords = next.postingRecords ?? [];
    next.postingRecords.unshift({
      id: `post-ai-${seasonKey}-${target.id}`,
      playerId: target.id,
      playerName: target.name,
      teamId: fromTeamId,
      cycleSeason: seasonKey,
      rulesVersion: POSTING_RULES_VERSION,
      requestedDate: approvedDate,
      approvedDate,
      announcedDate: announced,
      deadlineDate: deadline,
      offersExpectedDate: addDaysIso(announced, rng.int(10, 27)),
      offers: [],
      status: '협상중',
      feePaidUsd: 0,
    });
    pushNews(next, {
      date: approvedDate,
      category: 'MLB소식',
      headline: `[APB 포스팅 승인] ${KBO_TEAMS[fromTeamId].shortName} ${target.name}, 구단 허락 얻어 해외 도전`,
      body: `${KBO_TEAMS[fromTeamId].name}이(가) ${target.name}(${target.position}, ${target.age}세)의 포스팅 신청을 승인했습니다. ${announced} 공시 이후 ${deadline}까지 30일 동안 APB 구단과 협상합니다.`,
      teamId: fromTeamId,
      playerId: target.id,
      isHighlight: true,
    });
    postedPlayers.push(target);
  }
  return postedPlayers;
}

/** AI 구단 선수의 포스팅 협상 결과 확정 (계약 성사 → 해외 이적, 실패 → 원소속 복귀) */
export function resolveAiMlbPostingInPlace(
  next: CareerSave,
  rec: PostingRecord,
  rng: SeededRng,
  dateStr: string
): void {
  const target = next.players[rec.playerId];
  const fromTeamId = rec.teamId;
  const cycleSeason = rec.cycleSeason ?? next.season;
  const contractStartSeason = cycleSeason + 1;
  rec.offersChecked = true;
  rec.resolvedDate = dateStr;
  if (!target || target.teamId !== fromTeamId || (target.rosterTier !== '1군' && target.rosterTier !== '2군')) {
    rec.status = '협상결렬';
    rec.rejectionReason = '선수 신분이 바뀌어 협상이 종료되었습니다.';
    return;
  }

  // 포스팅 도전 후 MLB 무응찰/조건 이견으로 결렬되어 KBO 원소속 잔류하는 현실 변수 반영
  const recordScore = evaluateOverseasRecord(target, cycleSeason).score;
  const mlbFailProb =
    recordScore < OVERSEAS_RECORD_MIN_SCORE ? 1 : recordScore >= 87 ? 0.10 : recordScore >= 84 ? 0.20 : 0.30;
  if (rng.next() < mlbFailProb) {
    rec.status = '협상결렬';
    rec.rejectionReason = '계약 규모·보장 조건 이견으로 30일 협상 기간 안에 합의하지 못했습니다.';
    if (next.offseasonRolledOverSeason !== next.season) target.postingBlockedUntilNextNov = true;
    pushNews(next, {
      date: dateStr,
      category: 'MLB소식',
      headline: `[APB 포스팅 결렬] ${KBO_TEAMS[fromTeamId].shortName} ${target.name}, 빅리그 협상 불발로 KBO 잔류`,
      body: `포스팅 시스템을 통해 APB 빅리그 진출에 도전한 ${KBO_TEAMS[fromTeamId].name} ${target.name}(${target.position}, ${target.age}세)가 APB 구단들과의 계약 규모·보장 조건 이견으로 30일 협상 기간 안에 합의에 실패해 원소속 구단에 잔류합니다. ${cycleSeason + 1}년 11월 1일부터 다시 신청할 수 있습니다.`,
      teamId: fromTeamId,
      playerId: target.id,
      isHighlight: false,
    });
    return;
  }

  const mlbTeam = MLB_CLUBS[rng.int(0, MLB_CLUBS.length - 1)];
  const ageMult = target.age <= 27 ? 1.12 : target.age <= 29 ? 0.98 : 0.8;
  const rawUsd =
    recordScore >= 89
      ? 46 + (recordScore - 89) * 8.5 + rng.int(4, 18)
      : recordScore >= 86
      ? 22 + (recordScore - 86) * 6 + rng.int(2, 10)
      : 12 + (recordScore - 84) * 3.5 + rng.int(1, 5);
  const usdM = Math.max(10, Math.min(105, Math.round(rawUsd * ageMult)));
  const years =
    target.age >= 31 ? rng.int(2, 3) : usdM >= 55 ? rng.int(5, 6) : usdM >= 26 ? rng.int(3, 4) : rng.int(2, 3);

  target.formerTeamId = fromTeamId;
  target.rosterTier = '해외이적';
  target.signedAsFaSeason = contractStartSeason;
  const guaranteedUsdRaw = Math.round(usdM * 1_000_000);
  target.contract = {
    ...target.contract,
    status: '확정',
    currency: 'USD',
    years,
    yearsRemaining: years,
    annualSalary: Math.round(guaranteedUsdRaw / Math.max(1, years)),
    signingBonus: 0,
    totalValue: guaranteedUsdRaw,
    startSeason: contractStartSeason,
    endSeason: contractStartSeason + Math.max(1, years) - 1,
    isFAEligible: false,
    pendingExtension: undefined,
    incentiveTarget: undefined,
    incentiveTotalBillion: undefined,
    incentiveBonusBillion: undefined,
    incentivePaid: false,
    optionBonusPaidBillion: 0,
    note: `${cycleSeason} APB 포스팅 진출 (${mlbTeam} ${years}년 $${usdM}M)`,
  };
  detachDepartedPlayerFromClubInPlace(next, target, fromTeamId);

  recordMlbExportPlayer(next, target, mlbTeam, years, usdM, dateStr, '포스팅', '메이저계약', contractStartSeason);
  pushNews(next, {
    date: dateStr,
    category: 'MLB소식',
    headline: `[APB 포스팅 진출 확정] ${KBO_TEAMS[fromTeamId].shortName} ${target.name}, ${mlbTeam}과 ${years}년 $${usdM}M 계약!`,
    body: `${KBO_TEAMS[fromTeamId].name} 간판 스타 ${target.name}(${target.position}, ${target.age}세)가 구단 승인을 거쳐 포스팅 시스템을 통해 ${mlbTeam} 유니폼을 입으며 빅리그 진출에 성공했습니다. 원소속 구단은 포스팅 이적료를 받습니다.`,
    teamId: fromTeamId,
    isHighlight: true,
  });
  const offer: PostingOffer = {
    mlbTeam,
    years,
    guaranteedUsdMillions: usdM,
    postingFeeUsd: calculateMlbPostingFeeUsd(usdM),
    contractTier: '메이저계약',
  };
  rec.status = '계약성사';
  rec.offers = [offer];
  rec.acceptedOffer = offer;
  rec.feePaidUsd = offer.postingFeeUsd;
}

// ============================================================================
// #6: KBO 통산 기록 이정표 및 통산 신기록 실시간 감지/갱신
// ============================================================================

export function checkCareerMilestonesAndRecords(next: CareerSave, dateStr: string): void {
  ensureFranchiseState(next);
  const records = next.leagueHistory!.clubRecords;

  const updateAllTimeRecord = (label: string, valueNum: number, formattedValue: string, holder: string) => {
    const idx = records.findIndex((r) => r.label === label);
    const existingVal = idx >= 0 ? Number(records[idx].value.replace(/[^\d.]/g, '')) : 0;
    if (valueNum > existingVal) {
      const rec = { label, value: formattedValue, holder, season: next.season };
      if (idx >= 0) records[idx] = rec;
      else records.push(rec);
    }
  };

  let bestCareerHR = { val: 538, name: '최진', teamId: 'SSG' as TeamId };
  let bestCareerH = { val: 2734, name: '최형욱', teamId: '삼성' as TeamId };
  let bestCareerRBI = { val: 1843, name: '최형욱', teamId: '삼성' as TeamId };
  let bestCareerR = { val: 1560, name: '최진', teamId: 'SSG' as TeamId };
  let bestCareerG = { val: 2607, name: '강민후', teamId: '삼성' as TeamId };
  let bestCareerSB = { val: 549, name: '전준후', teamId: '키움' as TeamId };
  let bestCareerW = { val: 210, name: '송진욱', teamId: '한화' as TeamId };
  let bestCareerSO = { val: 2270, name: '양현중', teamId: 'KIA' as TeamId };
  let bestCareerSV = { val: 427, name: '오승훈', teamId: '삼성' as TeamId };
  let bestCareerHLD = { val: 178, name: '김진승', teamId: 'LG' as TeamId };

  for (const p of Object.values(next.players)) {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적') continue;
    const live = getLiveCareerStats(p);
    if (p.role === '타자') {
      const b = live as CareerBatterStats;
      if (b.HR > bestCareerHR.val) bestCareerHR = { val: b.HR, name: p.name, teamId: p.teamId };
      if (b.H > bestCareerH.val) bestCareerH = { val: b.H, name: p.name, teamId: p.teamId };
      if (b.RBI > bestCareerRBI.val) bestCareerRBI = { val: b.RBI, name: p.name, teamId: p.teamId };
      if (b.R > bestCareerR.val) bestCareerR = { val: b.R, name: p.name, teamId: p.teamId };
      if (b.G > bestCareerG.val) bestCareerG = { val: b.G, name: p.name, teamId: p.teamId };
      if (b.SB > bestCareerSB.val) bestCareerSB = { val: b.SB, name: p.name, teamId: p.teamId };
    } else {
      const pi = live as CareerPitcherStats;
      if (pi.W > bestCareerW.val) bestCareerW = { val: pi.W, name: p.name, teamId: p.teamId };
      if (pi.SO > bestCareerSO.val) bestCareerSO = { val: pi.SO, name: p.name, teamId: p.teamId };
      if (pi.SV > bestCareerSV.val) bestCareerSV = { val: pi.SV, name: p.name, teamId: p.teamId };
      if (pi.HLD > bestCareerHLD.val) bestCareerHLD = { val: pi.HLD, name: p.name, teamId: p.teamId };
    }
  }

  const shortClub = (tid: TeamId) => KBO_TEAMS[tid]?.shortName ?? tid;
  const prevHrRec = records.find((r) => r.label === 'KBO 통산 최다 홈런');
  const prevHrNum = prevHrRec ? Number(prevHrRec.value.replace(/[^\d]/g, '')) : 538;
  if (bestCareerHR.val > prevHrNum) {
    updateAllTimeRecord('KBO 통산 최다 홈런', bestCareerHR.val, `${bestCareerHR.val} HR`, `${bestCareerHR.name} (${shortClub(bestCareerHR.teamId)} · 현역)`);
    if (
      (bestCareerHR.val >= 550 && prevHrNum < 550) ||
      (bestCareerHR.val >= 600 && prevHrNum < 600)
    ) {
      pushNews(next, {
        date: dateStr,
        category: '수상·이달의선수',
        headline: `[KBO 대기록] ${bestCareerHR.name}(${shortClub(bestCareerHR.teamId)}), 전인미답 통산 ${bestCareerHR.val}홈런 신기록!`,
        body: `${KBO_TEAMS[bestCareerHR.teamId].name} ${bestCareerHR.name} 선수가 KBO 리그 통산 ${bestCareerHR.val}홈런 금자탑을 세우며 역대 기록을 새롭게 썼습니다.`,
        teamId: bestCareerHR.teamId,
        isHighlight: true,
      });
    }
  }
  updateAllTimeRecord('KBO 통산 최다 안타', bestCareerH.val, `${bestCareerH.val.toLocaleString()} H`, `${bestCareerH.name} (${shortClub(bestCareerH.teamId)} · 현역)`);
  updateAllTimeRecord('KBO 통산 최다 타점', bestCareerRBI.val, `${bestCareerRBI.val.toLocaleString()} RBI`, `${bestCareerRBI.name} (${shortClub(bestCareerRBI.teamId)} · 현역)`);
  updateAllTimeRecord('KBO 통산 최다 득점', bestCareerR.val, `${bestCareerR.val.toLocaleString()} R`, `${bestCareerR.name} (${shortClub(bestCareerR.teamId)} · 현역)`);
  updateAllTimeRecord('KBO 통산 최다 경기', bestCareerG.val, `${bestCareerG.val.toLocaleString()} G`, `${bestCareerG.name} (${shortClub(bestCareerG.teamId)} · 현역)`);
  if (bestCareerSB.val > 549) {
    updateAllTimeRecord('KBO 통산 최다 도루', bestCareerSB.val, `${bestCareerSB.val.toLocaleString()} SB`, `${bestCareerSB.name} (${shortClub(bestCareerSB.teamId)} · 현역)`);
  }
  if (bestCareerW.val > 210) {
    updateAllTimeRecord('KBO 통산 최다승', bestCareerW.val, `${bestCareerW.val} 승`, `${bestCareerW.name} (${shortClub(bestCareerW.teamId)} · 현역)`);
  }
  updateAllTimeRecord('KBO 통산 최다 탈삼진', bestCareerSO.val, `${bestCareerSO.val.toLocaleString()} K`, `${bestCareerSO.name} (${shortClub(bestCareerSO.teamId)} · 현역)`);
  if (bestCareerSV.val > 427) {
    updateAllTimeRecord('KBO 통산 최다 세이브', bestCareerSV.val, `${bestCareerSV.val} SV`, `${bestCareerSV.name} (${shortClub(bestCareerSV.teamId)} · 현역)`);
  }
  updateAllTimeRecord('KBO 통산 최다 홀드', bestCareerHLD.val, `${bestCareerHLD.val} HLD`, `${bestCareerHLD.name} (${shortClub(bestCareerHLD.teamId)} · 현역)`);
}

// ============================================================================
// #5: 국가대표 소집 여부 판정 & 대회 종료 후 자동 복귀
// ============================================================================

export function isPlayerOnNationalTeamDuty(player: Player, currentGamesPlayed: number): boolean {
  return Boolean(player.nationalTeamDuty && currentGamesPlayed < player.nationalTeamDuty.endRound);
}

export function releaseReturnedNationalTeamPlayers(
  next: CareerSave,
  currentGamesPlayed: number,
  dateStr: string
): string[] {
  const returnedNames: string[] = [];
  const returnedMyNames: string[] = [];
  const returnedTeams = new Set<TeamId>();
  let tournamentTitle = next.activeNationalTeamDuty?.tournamentName ?? '국가대표 대회';

  for (const p of Object.values(next.players)) {
    if (p.nationalTeamDuty && currentGamesPlayed >= p.nationalTeamDuty.endRound) {
      tournamentTitle = p.nationalTeamDuty.tournamentName;
      p.nationalTeamDuty = null;
      returnedNames.push(p.name);
      if (isMilitaryServing(p.militaryStatus)) {
        // 병역특례 미획득 상무 선수는 대표팀 소집 종료 후 상무 피닉스 복무로 복귀
        continue;
      }
      returnedTeams.add(p.teamId);
      if (p.teamId === next.playerTeamId) {
        returnedMyNames.push(p.name);
      } else if (p.rosterTier === '1군' && !p.injury) {
        // AI 구단 복귀 주축 선수의 로테이션/벤치 슬롯 복구
        const ts = next.teams[p.teamId];
        if (ts) {
          if (p.role === '투수') {
            if (
              (p.position === 'SP' || p.pitchRole === '선발') &&
              !ts.rotationOrder.includes(p.id) &&
              ts.rotationOrder.length < 5
            ) {
              ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== p.id);
              ts.rotationOrder.push(p.id);
            } else if (!ts.rotationOrder.includes(p.id) && !ts.bullpenOrder.includes(p.id)) {
              ts.bullpenOrder.push(p.id);
            }
          } else if (!ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)) {
            ts.benchOrder.push(p.id);
          }
        }
      }
    }
  }

  for (const tid of returnedTeams) {
    syncActingCaptainInPlace(next, tid, true);
    if (tid !== next.playerTeamId) {
      reconcileTeamLineupPositionsInPlace(next, tid);
    }
  }

  if (next.activeNationalTeamDuty && currentGamesPlayed >= next.activeNationalTeamDuty.endRound) {
    next.activeNationalTeamDuty = null;
  }

  if (returnedMyNames.length > 0) {
    pushNews(next, {
      date: dateStr,
      category: '국제·병역',
      headline: `[국가대표 복귀] ${KBO_TEAMS[next.playerTeamId].shortName} ${returnedMyNames.join('·')}, ${tournamentTitle} 마치고 정규시즌 합류`,
      body: `${tournamentTitle} 대표팀 소집을 마친 ${returnedMyNames.join(', ')} 선수가 구단에 복귀해 다음 경기부터 즉시 출장이 가능합니다.`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
  }

  settleFinishedNationalTournamentsInPlace(next, dateStr);

  return returnedNames;
}

// ============================================================================
// #4: 한국식 계약 기간 · 총액 표기 헬퍼 (예: "4년 총액 48억 원")
// ============================================================================

export function formatKrwBillionKorean(amountBillion: number): string {
  const rounded = Number(amountBillion.toFixed(2));
  if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
    return `${Math.round(rounded)}억 원`;
  }
  if (Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.05) {
    return `${rounded.toFixed(1)}억 원`;
  }
  return `${rounded.toFixed(2)}억 원`;
}

export function formatKrwContractSummary(params: {
  years: number;
  totalBillion: number;
  annualSalaryBillion?: number;
  signingBonusBillion?: number;
  incentiveTotalBillion?: number;
  startSeason?: number;
}): string {
  const {
    years,
    totalBillion,
    annualSalaryBillion,
    signingBonusBillion,
    incentiveTotalBillion,
    startSeason,
  } = params;
  const totalStr = formatKrwBillionKorean(totalBillion);
  const seasonRange = startSeason
    ? ` (${startSeason}~${startSeason + Math.max(1, years) - 1})`
    : '';
  const detailParts: string[] = [];
  if (annualSalaryBillion !== undefined) {
    detailParts.push(`연 ${formatKrwBillionKorean(annualSalaryBillion).replace(' 원', '')}`);
  }
  if (signingBonusBillion && signingBonusBillion > 0) {
    detailParts.push(`계약금 ${formatKrwBillionKorean(signingBonusBillion).replace(' 원', '')}`);
  }
  if (incentiveTotalBillion && incentiveTotalBillion > 0) {
    detailParts.push(`옵션 ${formatKrwBillionKorean(incentiveTotalBillion).replace(' 원', '')}`);
  }
  const detailStr = detailParts.length > 0 ? ` · ${detailParts.join(' + ')}` : '';
  return `${years}년 총액 ${totalStr}${seasonRange}${detailStr}`;
}

// ============================================================================
// #2: 시즌 종료 시 소속 스타 선수 MLB 포스팅 직접 신청 요구
// ============================================================================

/**
 * 현재 FA 신분(FA 시장 대상)인지 판정 — 포스팅 대상(구단 보유 계약 선수)과 엄격 구분
 */
export function isPlayerActiveFaStatus(player: Player): boolean {
  if (player.rosterTier === 'FA') return true;
  if (player.contract?.status === 'FA') return true;
  if (Boolean(player.contract?.isFAEligible) && (player.contract?.yearsRemaining ?? 0) <= 0) {
    return true;
  }
  return false;
}

export function generateEndOfSeasonPostingRequests(next: CareerSave): Player[] {
  ensureFranchiseState(next);
  const myTeam = next.playerTeamId;
  const cycleSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season
      ? next.season - 1
      : next.season;
  if (isClubPostingLimitReached(next, myTeam)) return [];

  const dateStr =
    next.offseasonRolledOverSeason === next.season
      ? getCareerCurrentIsoDate(next)
      : `${cycleSeason}-11-12`;
  const existingReqIds = new Set(
    (next.complaints ?? [])
      .filter((c) => !c.resolved && c.reason === '포스팅희망')
      .map((c) => c.playerId)
  );

  const eligible = Object.values(next.players)
    .filter((p) => {
      if (
        p.teamId !== myTeam ||
        p.category !== '국내' ||
        p.rosterTier !== '1군' ||
        isPlayerActiveFaStatus(p) ||
        isMilitaryServing(p.militaryStatus) ||
        p.postingRequested ||
        hasPlayerAttemptedMlbPosting(next, p) ||
        existingReqIds.has(p.id)
      ) {
        return false;
      }
      const qualSeasons = Math.max(
        p.serviceYears ?? 0,
        Math.floor((p.registrationDays ?? 0) / 145)
      );
      if (qualSeasons < 7) return false;
      if (p.age < 24 || p.age > 30) return false;
      return evaluateOverseasRecord(p, cycleSeason).isGood;
    })
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 1);

  for (const p of eligible) {
    p.postingRequested = true;
    const comp: PlayerComplaint = {
      id: `comp-offseason-post-${cycleSeason}-${p.id}`,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      reason: '포스팅희망',
      severity: '심각',
      message: `${cycleSeason}시즌을 마친 ${p.name}(${p.age}세 · 능력 ${p.ability} · ${p.serviceYears}년차) 선수가 구단에 APB 포스팅 시스템 공식 신청을 요청했습니다. 신청 기간은 12월 5일까지입니다. [드래프트 · 포스팅]에서 승인 여부를 결정하세요.`,
      createdDate: dateStr,
      unresolvedSeries: 0,
      resolved: false,
    };
    next.complaints!.unshift(comp);
    pushNews(next, {
      date: dateStr,
      category: 'MLB소식',
      headline: `[APB 포스팅 요청] ${KBO_TEAMS[myTeam].shortName} ${p.name}, 시즌 종료 후 빅리그 도전 공식 요청`,
      body: `7시즌 이상 자격을 갖춘 ${p.name}(${p.position}, ${p.age}세) 선수가 ${cycleSeason}시즌을 마치고 단장실에 APB 포스팅 신청 허가를 요청했습니다. 구단이 승인하면 APB 30개 구단 공개 입찰과 이적료 수익을 얻을 수 있습니다.`,
      teamId: myTeam,
      isHighlight: true,
    });
  }

  return eligible;
}

// ============================================================================
// #3: 구단 자금 투자 추천 시스템
// ============================================================================

export interface FinancialInvestmentRecommendation {
  id: string;
  kind: 'facility' | 'spend';
  targetKey: keyof ClubInvestments | OneTimeSpendDef['id'];
  title: string;
  costBillion: number;
  priority: '최우선' | '추천' | '고려';
  reason: string;
  expectedEffect: string;
  canAfford: boolean;
}

export function getFinancialInvestmentRecommendations(
  career: CareerSave
): FinancialInvestmentRecommendation[] {
  const cash = career.finances.cashBalanceBillion;
  const inv = career.finances.investments ?? DEFAULT_INVESTMENTS;
  const myTeam = career.playerTeamId;
  const myPlayers = Object.values(career.players).filter(
    (p) => p.teamId === myTeam && p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적'
  );
  const injuredCount = myPlayers.filter((p) => Boolean(p.injury)).length;
  const highFatigueCount = myPlayers.filter((p) => p.rosterTier === '1군' && p.fatigue >= 55).length;
  const youngProspects = myPlayers.filter((p) => p.age <= 24 && p.potential >= 80).length;
  const fanSentiment = career.teams[myTeam]?.fanSentiment ?? 65;
  const pop = career.teams[myTeam]?.popularity ?? 70;

  const scored: (FinancialInvestmentRecommendation & { score: number })[] = [];

  for (const fac of FACILITY_UPGRADES) {
    const level = inv[fac.key] ?? 1;
    if (level >= 5) continue;
    const cost = fac.costsByNextLevel[level + 1] ?? 15;
    const canAfford = cash !== null && cash >= cost;
    let score = 60 - level * 8;
    let reason = '';

    if (fac.key === 'stadiumLevel') {
      score += pop >= 75 ? 24 : 16;
      reason = `홈 구장 관중 수요(인기도 ${pop})를 수익으로 직결시켜 매 3연전 티켓 매출을 극대화합니다.`;
    } else if (fac.key === 'marketingLevel') {
      score += fanSentiment < 70 ? 22 : 15;
      reason = `유니폼·MD 판매 단가와 팬 여론(${fanSentiment}/100)을 동시에 끌어올려 장기 흑자 기반을 만듭니다.`;
    } else if (fac.key === 'academyLevel') {
      score += youngProspects * 2.5 + 10;
      reason = `만 24세 이하 유망주(${youngProspects}명)의 10경기 성장 평가와 잠재력 발현 효율을 크게 높입니다.`;
    } else if (fac.key === 'medicalLevel') {
      score += injuredCount * 14 + highFatigueCount * 4 + 8;
      reason =
        injuredCount > 0 || highFatigueCount >= 3
          ? `현재 부상자 ${injuredCount}명·고피로 선수 ${highFatigueCount}명 발생 중 — 부상 재발 억제와 빠른 회복이 시급합니다.`
          : `장기 레이스 투수·주전 야수 피로 누적과 시즌 중반 부상 이탈 리스크를 선제적으로 낮춥니다.`;
    }
    if (canAfford) score += 15;

    scored.push({
      id: `rec-fac-${fac.key}`,
      kind: 'facility',
      targetKey: fac.key,
      title: `${fac.name} (Lv.${level} → Lv.${level + 1})`,
      costBillion: cost,
      priority: score >= 82 ? '최우선' : score >= 68 ? '추천' : '고려',
      reason,
      expectedEffect: fac.effectPerLevel,
      canAfford,
      score,
    });
  }

  const activeSpends = getActiveOneTimeSpendOptions(career.finances.activeSpendOfferIds);
  for (const sp of activeSpends) {
    // 공개할 드래프트 후보가 없으면 실행할 수 없으므로 추천하지 않음
    if (sp.id === 'SCOUT' && !career.draftState.candidates.some((c) => !c.draftedBy && c.scoutAccuracy !== '정밀')) continue;
    const canAfford = cash !== null && cash >= sp.costBillion;
    let score = 58 + (canAfford ? 16 : -10);
    if ((sp.id === 'FAN_FEST' || sp.id === 'BRAND_CAMPAIGN') && fanSentiment < 68) score += 16;
    if ((sp.id === 'CAMP' || sp.id === 'ANALYTICS' || sp.id === 'SCOUT') && career.gamesPlayed <= 36) score += 14;
    if (sp.id === 'REHAB_LAB' && (injuredCount > 0 || highFatigueCount >= 4)) score += 20;
    scored.push({
      id: `rec-spend-${sp.id}`,
      kind: 'spend',
      targetKey: sp.id,
      title: `[특훈·투자] ${sp.name}`,
      costBillion: sp.costBillion,
      priority: score >= 80 ? '최우선' : score >= 66 ? '추천' : '고려',
      reason: `즉시 효과가 반영되는 단기 집중 자금 집행입니다 (사용 후 신규 프로그램으로 자동 교체).`,
      expectedEffect: sp.effectSummary,
      canAfford,
      score,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...rest }) => rest);
}

// ============================================================================
// #8: 폼 좋은 선수 선발 기용 · 폼 안 좋은 선수 선발 제외 (코치 추천)
// ============================================================================

export interface CoachFormRecommendation {
  id: string;
  coachRole: '타격코치' | '투수코치';
  coachName: string;
  type: 'batter' | 'pitcher';
  outPlayerId: string;
  outPlayerName: string;
  outPlayerForm: number;
  outPlayerAbility: number;
  outReason: string;
  inPlayerId: string;
  inPlayerName: string;
  inPlayerForm: number;
  inPlayerAbility: number;
  inReason: string;
  slotIndex: number;
}

export function getCoachFormLineupRecommendations(career: CareerSave): CoachFormRecommendation[] {
  const myTeam = career.playerTeamId;
  const tState = career.teams[myTeam];
  const staff = career.coaches[myTeam] ?? [];
  const hitCoach = staff.find((c) => c.role === '타격코치');
  const pitCoach = staff.find((c) => c.role === '투수코치');
  const recs: CoachFormRecommendation[] = [];

  const canPlay = (p: Player) =>
    !p.injury &&
    !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
    p.rosterTier === '1군' &&
    !isMilitaryServing(p.militaryStatus) &&
    !p.overseasTrainingLocation;

  // 1) Batters: cold/unavailable starter vs hot bench hitter
  const hotBenchHitters = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === myTeam &&
        p.role === '타자' &&
        canPlay(p) &&
        !tState.lineupOrder.includes(p.id) &&
        p.form >= 1
    )
    .sort((a, b) => b.form * 4 + b.ability - (a.form * 4 + a.ability));

  const usedBenchIds = new Set<string>();
  const lineupPinnedIds = new Set(getActiveLineupPins(career, myTeam).map((x) => x.playerId));
  tState.lineupOrder.forEach((pid, idx) => {
    const starter = career.players[pid];
    if (!starter) return;
    const assignedSlotPos = tState.lineupPositions[pid] ?? starter.position;
    const unavailable = Boolean(starter.injury) || isPlayerOnNationalTeamDuty(starter, career.gamesPlayed);
    const isCold = starter.form <= -1;
    if (!unavailable && !isCold) return;
    // 단장이 타순에 고정한 선수는 부진만으로 교체를 추천하지 않음
    if (!unavailable && lineupPinnedIds.has(pid)) return;

    const matched = hotBenchHitters
      .filter(
        (bh) =>
          !usedBenchIds.has(bh.id) &&
          (unavailable || bh.form - starter.form >= 2) &&
          (unavailable || bh.ability + bh.form * 2.5 >= starter.ability + starter.form * 2.5 - 3)
      )
      .map((bh) => ({
        player: bh,
        fit: evaluateBatterPositionFitForCoachRecommendation(bh, assignedSlotPos),
      }))
      .filter((x) => x.fit.compatible)
      .sort(
        (a, b) =>
          b.fit.fitBonus + b.player.form * 4 + b.player.ability -
          (a.fit.fitBonus + a.player.form * 4 + a.player.ability)
      )[0];
    if (!matched) return;
    const cand = matched.player;
    usedBenchIds.add(cand.id);
    recs.push({
      id: `form-bat-${starter.id}-${cand.id}`,
      coachRole: '타격코치',
      coachName: hitCoach?.name ?? '타격코치',
      type: 'batter',
      outPlayerId: starter.id,
      outPlayerName: starter.name,
      outPlayerForm: starter.form,
      outPlayerAbility: starter.ability,
      outReason: starter.injury
        ? `부상 이탈 (${assignedSlotPos}) — 선발 제외 필수`
        : isPlayerOnNationalTeamDuty(starter, career.gamesPlayed)
        ? `국가대표 소집 결장 (${assignedSlotPos}) — 선발 제외`
        : `최근 타격 폼 저하 (${assignedSlotPos} · 폼 ${starter.form}) — 선발 제외 추천`,
      inPlayerId: cand.id,
      inPlayerName: cand.name,
      inPlayerForm: cand.form,
      inPlayerAbility: cand.ability,
      inReason: `타격감 상승 (${cand.position} · ${matched.fit.label} · 폼 +${cand.form} · 능력 ${cand.ability}) — ${idx + 1}번 타순(${assignedSlotPos}) 선발 기용 추천`,
      slotIndex: idx,
    });
  });

  // 2) Pitchers: cold/fatigued/unavailable starter vs hot bullpen pitcher
  const hotBullpen = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === myTeam &&
        p.role === '투수' &&
        canPlay(p) &&
        !tState.rotationOrder.includes(p.id) &&
        p.form >= 1 &&
        p.fatigue <= 40 &&
        p.pitchRole !== '마무리' &&
        p.position !== 'CL'
    )
    .sort((a, b) => b.form * 4 + b.ability - b.fatigue * 0.2 - (a.form * 4 + a.ability - a.fatigue * 0.2));

  const usedPitIds = new Set<string>();
  tState.rotationOrder.forEach((pid, idx) => {
    const sp = career.players[pid];
    if (!sp) return;
    const unavailable = Boolean(sp.injury) || isPlayerOnNationalTeamDuty(sp, career.gamesPlayed);
    const isColdOrTired = sp.form <= -1 || sp.fatigue >= 65;
    if (!unavailable && !isColdOrTired) return;

    const cand = hotBullpen.find(
      (bp) =>
        !usedPitIds.has(bp.id) &&
        (unavailable || bp.form - sp.form >= 2 || sp.fatigue >= 68)
    );
    if (!cand) return;
    usedPitIds.add(cand.id);
    recs.push({
      id: `form-pit-${sp.id}-${cand.id}`,
      coachRole: '투수코치',
      coachName: pitCoach?.name ?? '투수코치',
      type: 'pitcher',
      outPlayerId: sp.id,
      outPlayerName: sp.name,
      outPlayerForm: sp.form,
      outPlayerAbility: sp.ability,
      outReason: sp.injury
        ? '부상 이탈 — 선발 제외 필수'
        : isPlayerOnNationalTeamDuty(sp, career.gamesPlayed)
        ? '국가대표 소집 결장 — 선발 제외'
        : sp.fatigue >= 65
        ? `누적 피로 과다 (${sp.fatigue}%) — 선발 휴식 추천`
        : `투구 컨디션 난조 (폼 ${sp.form}) — 선발 제외 추천`,
      inPlayerId: cand.id,
      inPlayerName: cand.name,
      inPlayerForm: cand.form,
      inPlayerAbility: cand.ability,
      inReason: `구위·컨디션 호조 (폼 +${cand.form} · 피로 ${cand.fatigue}%) — ${idx + 1}선발 대체 기용 추천`,
      slotIndex: idx,
    });
  });

  return recs;
}

export function applyCoachFormRecommendation(
  career: CareerSave,
  rec: CoachFormRecommendation
): CareerSave {
  const next = cloneCareer(career);
  const tState = next.teams[next.playerTeamId];

  if (rec.type === 'batter') {
    const idx = tState.lineupOrder.indexOf(rec.outPlayerId);
    if (idx < 0) return next;
    const inIdx = tState.lineupOrder.indexOf(rec.inPlayerId);
    if (inIdx >= 0) {
      // 이미 선발 라인업에 포함된 경우 중복 삽입 대신 타순 맞교환
      const outPos = tState.lineupPositions[rec.outPlayerId];
      const inPos = tState.lineupPositions[rec.inPlayerId];
      tState.lineupOrder[idx] = rec.inPlayerId;
      tState.lineupOrder[inIdx] = rec.outPlayerId;
      if (outPos) tState.lineupPositions[rec.inPlayerId] = outPos;
      if (inPos) tState.lineupPositions[rec.outPlayerId] = inPos;
    } else {
      const prevPos = tState.lineupPositions[rec.outPlayerId] ?? next.players[rec.inPlayerId]?.position ?? 'DH';
      tState.lineupOrder[idx] = rec.inPlayerId;
      tState.lineupPositions[rec.inPlayerId] = prevPos;
      delete tState.lineupPositions[rec.outPlayerId];
      tState.benchOrder = tState.benchOrder.filter((id) => id !== rec.inPlayerId);
      if (!tState.benchOrder.includes(rec.outPlayerId)) {
        tState.benchOrder.unshift(rec.outPlayerId);
      }
      const inPl = next.players[rec.inPlayerId];
      const outPl = next.players[rec.outPlayerId];
      if (inPl && inPl.gameDayActive === false) {
        if (outPl && outPl.gameDayActive !== false) {
          outPl.gameDayActive = false;
        }
        inPl.gameDayActive = true;
      }
      enforceTeamGameDayActiveCapInPlace(next, next.playerTeamId, [rec.inPlayerId]);
    }
    reconcileTeamLineupPositionsInPlace(next, next.playerTeamId);
  } else {
    const idx = tState.rotationOrder.indexOf(rec.outPlayerId);
    if (idx < 0) return next;
    const inRotIdx = tState.rotationOrder.indexOf(rec.inPlayerId);
    if (inRotIdx >= 0) {
      tState.rotationOrder[idx] = rec.inPlayerId;
      tState.rotationOrder[inRotIdx] = rec.outPlayerId;
    } else {
      tState.rotationOrder[idx] = rec.inPlayerId;
      tState.bullpenOrder = tState.bullpenOrder.filter((id) => id !== rec.inPlayerId);
      if (!tState.bullpenOrder.includes(rec.outPlayerId)) {
        tState.bullpenOrder.push(rec.outPlayerId);
      }
      const inPl = next.players[rec.inPlayerId];
      const outPl = next.players[rec.outPlayerId];
      if (inPl) {
        inPl.pitchRole = '선발';
        if (inPl.gameDayActive === false) {
          if (outPl && outPl.gameDayActive !== false) {
            outPl.gameDayActive = false;
          }
          inPl.gameDayActive = true;
        }
      }
      if (outPl) {
        outPl.pitchRole = '중간';
      }
      enforceTeamGameDayActiveCapInPlace(next, next.playerTeamId, [rec.inPlayerId]);
    }
  }

  next.updatedAt = new Date().toISOString();
  return next;
}

export function applyAllCoachFormRecommendations(career: CareerSave): {
  nextCareer: CareerSave;
  appliedCount: number;
} {
  let cur = career;
  const recs = getCoachFormLineupRecommendations(cur);
  for (const r of recs) {
    cur = applyCoachFormRecommendation(cur, r);
  }
  return { nextCareer: cur, appliedCount: recs.length };
}

// ============================================================================
// #9: 시즌 시작 시 육성선수 영입 · 정식선수 전환 코치 추천 시스템
// ============================================================================

const DEV_SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '유', '홍'];
const DEV_GIVEN = ['민재', '준호', '도현', '서진', '태양', '지훈', '현우', '승현', '재원', '동하', '성민', '우빈', '진우', '건우', '시우', '하준', '예준', '윤호', '찬영', '주원'];
const DEV_ORIGINS = [
  '독립리그 연천 미라클',
  '독립리그 성남 맥파이스',
  '대학야구 성균관대',
  '대학야구 연세대',
  '대학야구 동국대',
  '고졸 미지명 특급',
  '대학야구 한양대',
  '독립리그 파주 챌린저스',
];

export function ensureSeasonDevelopmentalMarket(career: CareerSave, forceRefresh = false): void {
  const curList = career.developmentalMarket ?? [];
  // 진행 중인 세이브: 아직 영입하지 않은 후보만 새 능력치 분포로 1회 하향 (영입한 선수는 그대로)
  for (const c of curList) {
    if (c.signed || c.ratingRevision === 2 || !c.id.startsWith('dev-cand-')) continue;
    c.ability = Math.max(42, c.ability - 7);
    c.potential = Math.max(c.ability + 8, Math.round(58 + (c.potential - 65) * 0.65));
    c.ratingRevision = 2;
  }
  if (!forceRefresh && curList.length > 0 && curList[0].season === career.season) {
    return;
  }

  const rng = new SeededRng(career.seed + career.season * 31337 + 911);
  const existingNames = new Set(Object.values(career.players).map((p) => p.name));
  const specs: { role: '투수' | '타자'; pos: Position; note: string }[] = [
    { role: '투수', pos: 'SP', note: '148km/h 직구를 지닌 선발 원석 — 제구 보완에 시간이 필요한 장기 육성 자원' },
    { role: '투수', pos: 'RP', note: '독립리그 탈삼진 상위권 출신 불펜 — 2군 경쟁 자원' },
    { role: '타자', pos: 'SS', note: '넓은 내야 수비 범위와 빠른 발이 강점인 유틸리티 내야 유망주' },
    { role: '타자', pos: 'CF', note: '정교한 컨택과 주루 센스가 뛰어난 외야 육성 기대주' },
    { role: '타자', pos: 'C', note: '우수한 프레이밍과 강한 송구 능력을 갖춘 포수 육성 자원' },
    { role: '타자', pos: '1B', note: '대학리그 장타율 상위권 거포형 코너 내야수 — 타격코치 주목' },
  ];

  const pool: DevelopmentalCandidate[] = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    let name = '';
    for (let attempt = 0; attempt < 30; attempt++) {
      const sn = DEV_SURNAMES[rng.int(0, DEV_SURNAMES.length - 1)];
      const gv = DEV_GIVEN[rng.int(0, DEV_GIVEN.length - 1)];
      const cand = `${sn}${gv}`;
      if (sn !== gv[0] && sn !== gv[1] && gv[0] !== gv[1] && !existingNames.has(cand)) {
        name = cand;
        existingNames.add(cand);
        break;
      }
    }
    if (!name) name = `신예${career.season}${i + 1}`;
    const age = sp.pos === 'SP' && i === 0 ? 19 : rng.int(19, 24);
    // 드래프트 미지명 선수 수준: OVR 42~50, POT 58~68 (드물게 5%만 숨은 원석 71~75)
    const ability = rng.int(42, 50);
    const potential = rng.next() < 0.05 ? rng.int(71, 75) : rng.int(58, 68);
    const signingCostBillion = Number((0.15 + rng.int(0, 2) * 0.05).toFixed(2));
    pool.push({
      id: `dev-cand-${career.season}-${i + 1}`,
      name,
      role: sp.role,
      position: sp.pos,
      age,
      ability,
      potential,
      originNote: DEV_ORIGINS[rng.int(0, DEV_ORIGINS.length - 1)],
      signingCostBillion,
      coachNote: sp.note,
      season: career.season,
      signed: false,
      ratingRevision: 2,
    });
  }

  career.developmentalMarket = pool;
}

export interface CoachDevelopmentalAdvice {
  coachName: string;
  recruitRecommendations: {
    candidate: DevelopmentalCandidate;
    reason: string;
  }[];
  conversionRecommendations: {
    player: Player;
    reason: string;
  }[];
}

export function getCoachDevelopmentalRecommendations(
  career: CareerSave,
  options?: { fogOfWarScouting?: boolean }
): CoachDevelopmentalAdvice {
  const myTeam = career.playerTeamId;
  const staff = career.coaches[myTeam] ?? [];
  const pitCoach = staff.find((c) => c.role === '투수코치');
  const hitCoach = staff.find((c) => c.role === '타격코치');
  const manager = staff.find((c) => c.role === '감독');

  const market = (career.developmentalMarket ?? []).filter((c) => !c.signed);
  const myPlayers = Object.values(career.players).filter(
    (p) => p.teamId === myTeam && p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적'
  );
  const pitcherCount = myPlayers.filter((p) => p.role === '투수').length;
  const hitterCount = myPlayers.filter((p) => p.role === '타자').length;
  const preferRole = pitcherCount <= hitterCount ? '투수' : '타자';

  const fog = Boolean(options?.fogOfWarScouting);
  const devRecScore = (c: (typeof market)[number]) => {
    const abil = fog
      ? getFoggedRatingBounds(`${career.careerId}:dev:${c.id}:ovr`, c.ability, 4).midpoint
      : c.ability;
    const pot = fog
      ? getFoggedRatingBounds(`${career.careerId}:dev:${c.id}:pot`, c.potential, 5).midpoint
      : c.potential;
    return pot * 1.4 + abil + (c.role === preferRole ? 6 : 0);
  };
  const recruitRecommendations = [...market]
    .sort((a, b) => devRecScore(b) - devRecScore(a))
    .slice(0, 3)
    .map((candidate) => ({
      candidate,
      reason:
        candidate.role === '투수'
          ? `${pitCoach?.name ?? '투수코치'} 추천: ${
              fog ? '유망한 성장 잠재력의' : `잠재력 ${candidate.potential}의`
            } ${candidate.originNote} 출신 투수 자원 (${formatKrwBillionKorean(candidate.signingCostBillion)} 저비용 육성 영입)`
          : `${hitCoach?.name ?? '타격코치'} 추천: ${
              fog ? '유망한 성장 잠재력의' : `잠재력 ${candidate.potential}의`
            } ${candidate.position} 유망주 (${candidate.coachNote})`,
    }));

  const myDevPlayers = myPlayers
    .filter((p) => p.rosterTier === '육성' && !p.injury)
    .sort((a, b) => b.ability * 1.5 + b.potential + b.form * 2 - (a.ability * 1.5 + a.potential + a.form * 2));

  const conversionRecommendations = myDevPlayers.slice(0, 3).map((player) => {
    const readyTag =
      player.ability >= 66
        ? '즉시 2군 실전 및 1군 백업 콜업 가능 수준'
        : player.potential >= 80
        ? `잠재력 ${player.potential} 특급 유망주 — 조기 정식등록으로 1군 기회 부여 추천`
        : '성실한 훈련 성과와 팀 뎁스 보강을 위해 정식선수 전환 권장';
    return {
      player,
      reason: `${player.role === '투수' ? pitCoach?.name ?? '투수코치' : hitCoach?.name ?? '타격코치'} 추천: ${readyTag}`,
    };
  });

  return {
    coachName: `${manager?.name ?? '감독'} · ${pitCoach?.name ?? '투수코치'} · ${hitCoach?.name ?? '타격코치'}`,
    recruitRecommendations,
    conversionRecommendations,
  };
}

export function recruitDevelopmentalCandidate(
  career: CareerSave,
  candidateId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; player: Player } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);

  const cand = (next.developmentalMarket ?? []).find((c) => c.id === candidateId && !c.signed);
  if (!cand) {
    throw new Error('이미 영입되었거나 유효하지 않은 육성선수 후보입니다.');
  }

  // KBO 규약 제107조 해외파 복귀 제한 기간 중 육성선수 우회 영입 차단
  assertNotBlockedByArticle107(next, cand.name);

  const teamId = next.playerTeamId;
  // 고졸 육성선수 선발 제한 별도 검사 (전 구단 연간 3명 한도)
  const devOrigin: '고졸' | '대졸' | '독립리그' | '방출선수' =
    cand.originNote.includes('고졸') || cand.age <= 19
      ? '고졸'
      : cand.originNote.includes('대졸') || cand.originNote.includes('대학')
      ? '대졸'
      : cand.originNote.includes('독립')
      ? '독립리그'
      : '방출선수';
  const hsLimitCheck = checkHighSchoolDevelopmentalLimit(next, teamId, devOrigin);
  if (!hsLimitCheck.allowed) {
    throw new Error(hsLimitCheck.reason ?? '고졸 육성선수 연간 선발 제한을 초과했습니다.');
  }

  if (next.finances.cashBalanceBillion !== null && next.finances.cashBalanceBillion < cand.signingCostBillion) {
    throw new Error(
      `보유 현금(${next.finances.cashBalanceBillion.toFixed(2)}억 원)이 육성 영입 비용(${cand.signingCostBillion}억 원)보다 부족합니다.`
    );
  }

  const devNum = allocateTeamUniformNumber(next.players, teamId, true);
  const pid = `dev-sign-${next.season}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const isP = cand.role === '투수';
  const newPlayer: Player = {
    id: pid,
    permanentId: allocatePermanentPlayerId(next, 'KBO-PL'),
    birthYear: next.season - cand.age,
    name: cand.name,
    teamId,
    category: '국내',
    nationality: '한국',
    role: cand.role,
    position: cand.position,
    pitchRole: isP ? (cand.position === 'SP' ? '선발' : '중간') : undefined,
    age: cand.age,
    ability: cand.ability,
    potential: cand.potential,
    abilityStatus: '확정',
    form: 1,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier: '육성',
    gameDayActive: false,
    uniformNumber: devNum,
    developmentalOrigin: devOrigin,
    acquisitionInfo: {
      type: '육성선수',
      draftYear: next.season,
      wasDevelopmental: true,
      label: `${next.season} ${devOrigin} 육성선수 영입 (${cand.originNote})`,
    },
    contract: (() => {
      const devMinSal = next.season >= 2027 ? 0.33 : 0.3;
      const devTotal = Number((devMinSal + cand.signingCostBillion).toFixed(2));
      return {
        status: '확정' as const,
        currency: 'KRW' as const,
        years: 1,
        yearsRemaining: 1,
        startSeason: next.season,
        endSeason: next.season,
        annualSalary: devMinSal,
        signingBonus: cand.signingCostBillion,
        totalValue: devTotal,
        note: `${next.season} 육성선수 입단 (${formatKrwContractSummary({ years: 1, totalBillion: devTotal, annualSalaryBillion: devMinSal, signingBonusBillion: cand.signingCostBillion, startSeason: next.season })})`,
      };
    })(),
    injury: null,
    morale: '만족',
    trainingFocus: isP ? '구위' : '타격',
    serviceYears: 0,
    clubTenureSeasons: 1,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: next.gamesPlayed,
    stats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
    postseasonStats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
    militaryStatus: cand.age >= 22 ? '군필' : '미필',
  };
  ensurePlayerRichMetadata(newPlayer);
  next.players[pid] = newPlayer;
  // 육성선수 합류 즉시 구단별 비중복 프로필 사진 배정
  assignUniqueVirtualRookiePortraitInPlace(next, newPlayer);
  cand.signed = true;
  if (devOrigin === '고졸') {
    recordHighSchoolDevSigning(next, teamId, next.season);
  }

  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion - cand.signingCostBillion).toFixed(2)
    );
    next.finances.krwCashPaidBillion = Number(
      ((next.finances.krwCashPaidBillion ?? 0) + cand.signingCostBillion).toFixed(2)
    );
    next.finances.signingBonusPaidBillion = Number(
      ((next.finances.signingBonusPaidBillion ?? 0) + cand.signingCostBillion).toFixed(2)
    );
    next.finances.seasonExpenseBillion = Number(
      (next.finances.seasonExpenseBillion + cand.signingCostBillion).toFixed(2)
    );
  } else if (cand.signingCostBillion > 0) {
    next.finances.krwUnpaidBillion = Number(
      (next.finances.krwUnpaidBillion + cand.signingCostBillion).toFixed(2)
    );
    next.finances.obligations = next.finances.obligations ?? [];
    next.finances.obligations.push({
      id: `ob-dev-recruit-${pid}-${Date.now()}`,
      label: `육성선수 영입 계약금 (${newPlayer.name})`,
      currency: 'KRW',
      amount: Number(cand.signingCostBillion.toFixed(2)),
      paidAmount: 0,
    });
  }

  next.transactionLogs.unshift({
    id: `tx-dev-recruit-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '육성',
    teamId,
    summary: `육성선수 신규 영입: ${newPlayer.name} (${newPlayer.position} · #${devNum} · ${cand.originNote})`,
    detail: `능력 ${newPlayer.ability} / 잠재 ${newPlayer.potential} · 영입비 ${formatKrwBillionKorean(cand.signingCostBillion)}`,
  });

  pushNews(next, {
    date: getCareerCurrentIsoDate(next),
    category: '이적·계약',
    headline: `[육성선수 영입] ${KBO_TEAMS[teamId].shortName}, ${cand.originNote} 출신 ${newPlayer.name}(${newPlayer.position}) 영입`,
    body: `구단 단장 결정으로 육성선수 ${newPlayer.name}(${newPlayer.age}세, 잠재력 ${newPlayer.potential}, 등번호 #${devNum}) 선수가 입단했습니다.`,
    teamId,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, player: newPlayer };
}

// ============================================================================
// #11: 경기 시작 전 감독의 최적 타순 (DH 포함) & 선발 로테이션 추천
// ============================================================================

export interface ManagerPreGameRecommendation {
  managerName: string;
  tacticalStyle: CoachTacticalStyle;
  opponentTeamId: TeamId | null;
  opponentStarterLabel?: string;
  lineupProductionScore?: number;
  isPostseason: boolean;
  seriesLabel?: string;
  briefing: string;
  nextStarterSummary?: string;
  lineupChangeNotes: string[];
  rotationChangeNotes: string[];
  recommendedLineup: {
    order: number;
    playerId: string;
    playerName: string;
    naturalPosition: Position;
    assignedPosition: Position;
    bats: '좌타' | '우타' | '양타';
    ability: number;
    form: number;
    fatigue: number;
    slotScore: number;
    reason: string;
    opsLabel?: string;
    changedFromCurrent: boolean;
  }[];
  recommendedRotation: {
    slot: number;
    playerId: string;
    playerName: string;
    throwsLabel: '좌투' | '우투';
    ability: number;
    form: number;
    fatigue: number;
    stamina: number;
    restDays: number;
    isNextStarter: boolean;
    eraLabel: string;
    reason: string;
    changedFromCurrent: boolean;
  }[];
  hasLineupDiff: boolean;
  hasRotationDiff: boolean;
}

export function getManagerPreGameRecommendation(
  career: CareerSave
): ManagerPreGameRecommendation {
  const myTeam = career.playerTeamId;
  const tState = career.teams[myTeam];
  const staff = career.coaches[myTeam] ?? [];
  const manager = staff.find((c) => c.role === '감독');
  const managerName = manager?.name ?? `${KBO_TEAMS[myTeam].shortName} 감독`;
  const isPostseason = career.phase === 'POSTSEASON';
  const currentDateIso = getCareerCurrentIsoDate(career);

  // 정규시즌·포스트시즌 모두 실제 다음 상대 구단 및 시리즈명 정확 판정
  let opponentTeamId: TeamId | null = null;
  let seriesLabel: string | undefined;
  if (isPostseason && career.postseason?.currentSeries && !career.postseason.currentSeries.winnerTeam) {
    const psSeries = career.postseason.currentSeries;
    if (psSeries.higherSeedTeam === myTeam) opponentTeamId = psSeries.lowerSeedTeam;
    else if (psSeries.lowerSeedTeam === myTeam) opponentTeamId = psSeries.higherSeedTeam;
    seriesLabel = `${psSeries.label} ${psSeries.games.length + 1}차전`;
  } else {
    const nextSeriesInfo = findNextRegularSeriesForTeam(
      career.schedule,
      career.currentSeriesIndex,
      myTeam
    );
    opponentTeamId = nextSeriesInfo ? nextSeriesInfo.opponentTeamId : null;
  }

  const isEligible = (p: Player) =>
    p.teamId === myTeam &&
    p.rosterTier === '1군' &&
    !p.injury &&
    !(isPostseason && p.postseasonIneligibleSeason === career.season) &&
    !(!isPostseason && isPlayerOnNationalTeamDuty(p, career.gamesPlayed)) &&
    !isMilitaryServing(p.militaryStatus) &&
    !p.overseasTrainingLocation;

  // 1) Delegate 1~9 batting order optimization to dedicated unique-position DP optimizer
  const optimized = optimizeBattingLineup(career, myTeam);
  const recommendedLineup = optimized.slots.map((s, idx) => {
    const pl = career.players[s.playerId];
    const bs = pl ? getPlayerSeasonBatterStats(pl) : null;
    const ops = bs && (bs.PA ?? 0) >= 15 ? calcOPS(bs) : null;
    const opsLabel = ops !== null ? `OPS ${ops.toFixed(3).replace(/^0/, '')}` : undefined;
    const curSlotId = tState.lineupOrder[idx];
    const curPos = curSlotId ? (tState.lineupPositions[curSlotId] ?? career.players[curSlotId]?.position) : undefined;
    const changedFromCurrent = curSlotId !== s.playerId || curPos !== s.assignedPosition;
    return {
      order: s.order,
      playerId: s.playerId,
      playerName: s.playerName,
      naturalPosition: s.naturalPosition,
      assignedPosition: s.assignedPosition,
      bats:
        s.bats ??
        (pl?.bats === 'L' ? '좌타' : pl?.bats === 'S' ? '양타' : '우타'),
      ability: s.ability,
      form: s.form,
      fatigue: pl?.fatigue ?? 0,
      slotScore: s.slotScore,
      reason: s.reason,
      opsLabel,
      changedFromCurrent,
    };
  });

  // 2) 현실적 KBO 선발 로테이션 선정 (스태미나 · 구종 · 보직 적합도 · 시즌 ERA/WHIP/QS · 기존 로테이션 안정성 · 포스트시즌 4선발 체제)
  const isNaturalStarter = (p: Player): boolean =>
    p.position === 'SP' ||
    p.pitchRole === '선발' ||
    (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP');

  const getPitcherStamina = (p: Player): number =>
    Math.round(
      p.ootpRatings?.pitching?.stamina ??
        p.pitchRepertoire?.stamina ??
        (isNaturalStarter(p) ? 68 : 42)
    );

  const getPitchCount = (p: Player): number =>
    p.ootpRatings?.pitching?.pitches?.length ??
    p.pitchRepertoire?.pitches?.length ??
    (isNaturalStarter(p) ? 4 : 2);

  const getThrowsLabel = (p: Player): '좌투' | '우투' =>
    p.pitchRepertoire?.throws === '좌투' || p.throws === 'L' ? '좌투' : '우투';

  const curRotSet = new Set(tState.rotationOrder);
  const curRotIdxMap = new Map<string, number>();
  tState.rotationOrder.forEach((pid, idx) => curRotIdxMap.set(pid, idx));

  const allEligiblePitchers = Object.values(career.players).filter(
    (p) =>
      isEligible(p) &&
      ((p.role === '투수' &&
        p.position !== 'CL' &&
        !(p.pitchRole === '마무리' && p.position !== 'SP')) ||
        (isTwoWayAutoDual(p) &&
          (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발')))
  );

  const baseTargetRotSize = isPostseason
    ? career.postseason?.currentSeries?.round === 'WILDCARD'
      ? Math.min(4, Math.max(3, allEligiblePitchers.length))
      : 4
    : 5;

  // 1차 선발 전문 풀 (정통 선발 또는 스태미나 60+ 롱릴리프): 정통 선발이 충분하면 필승조/불펜(체력<60)의 비현실적 선발 전환 차단
  const primaryStarterPool = allEligiblePitchers.filter(
    (p) => isNaturalStarter(p) || getPitcherStamina(p) >= 60
  );
  const candidatePool =
    primaryStarterPool.length >= baseTargetRotSize ? primaryStarterPool : allEligiblePitchers;

  const scoreStarter = (p: Player): { score: number; reason: string; eraLabel: string; stamina: number } => {
    const naturalSp = isNaturalStarter(p);
    const stamina = getPitcherStamina(p);
    const pitchCnt = getPitchCount(p);
    const ps = getPlayerSeasonPitcherStats(p);
    const outs = ps?.outs ?? 0;
    const gs = ps?.GS ?? 0;
    const qs = ps?.QS ?? 0;
    const era = outs >= 9 ? calcERA(ps?.ER ?? 0, outs) : null;
    const whip = outs >= 9 ? calcWHIP(ps?.H ?? 0, ps?.BB ?? 0, outs) : null;
    const eraLabel = era !== null ? `ERA ${era.toFixed(2)}` : '등판 대기';

    // 1) 보직 적합도 + 스태미나 + 구종 다양성 (선발 기본 자질)
    const naturalSpBonus = naturalSp ? 9.5 : stamina >= 62 ? 1.5 : -9.0;
    const staminaAdj = Math.max(-8, Math.min(5.5, (stamina - 62) * 0.25));
    const repertoireAdj = pitchCnt >= 4 ? 1.4 : pitchCnt === 3 ? 0.4 : -3.5;

    // 2) 시즌 실제 성적 점진 반영 (12이닝 이상 표본부터 최대 ±5.5점)
    const sampleWeight = outs >= 36 ? Math.min(1, (outs - 24) / 240) : 0;
    const eraAdj =
      era !== null && sampleWeight > 0
        ? Math.max(-4.5, Math.min(4.5, (4.15 - era) * 2.1)) * sampleWeight
        : 0;
    const whipAdj =
      whip !== null && sampleWeight > 0
        ? Math.max(-1.5, Math.min(1.5, (1.35 - whip) * 2.8)) * sampleWeight
        : 0;
    const qsAdj =
      gs >= 4 && sampleWeight > 0
        ? Math.max(-1.0, Math.min(1.2, (qs / gs - 0.45) * 3.0)) * sampleWeight
        : 0;

    // 3) 기존 로테이션 연속성(에이스·기존 선발 안정성 보호) + 완만한 폼/피로 보정
    const prevIdx = curRotIdxMap.get(p.id);
    const continuityBonus =
      prevIdx !== undefined ? (prevIdx <= 1 ? 3.0 : 1.8) : 0;
    const formAdj = p.form * 0.95;
    const fatiguePen = Math.min(5.0, (p.fatigue ?? 0) * 0.08);
    // 포스트시즌에서는 '큰경기강세'·에이스 비중 소폭 상향
    const psBigGameBonus =
      isPostseason && (p.hiddenTrait === '큰경기강세' || p.hiddenTrait === '멘탈에이스') ? 2.2 : 0;

    const score =
      p.ability +
      naturalSpBonus +
      staminaAdj +
      repertoireAdj +
      eraAdj +
      whipAdj +
      qsAdj +
      continuityBonus +
      formAdj -
      fatiguePen +
      psBigGameBonus;

    // 현실적인 추천 사유 태그 생성
    let reason: string;
    if (!naturalSp) {
      reason = `임시 대체선발 (체력 ${stamina})`;
    } else if (isPostseason && prevIdx !== undefined && prevIdx <= 1) {
      reason = `가을야구 핵심 에이스${era !== null ? ` · ${eraLabel}` : ''}`;
    } else if (era !== null && outs >= 45 && era <= 3.15) {
      reason = `시즌 호투 (${eraLabel} · 체력 ${stamina})`;
    } else if (p.isTwoWay) {
      reason = `투타겸업 선발 (체력 ${stamina})`;
    } else if (prevIdx !== undefined && prevIdx <= 1) {
      reason = `1·2선발 핵심 축 (체력 ${stamina})`;
    } else if (curRotSet.has(p.id)) {
      reason = `기존 로테이션 유지 (체력 ${stamina})`;
    } else {
      reason = `선발 승격 추천 (OVR ${p.ability} · 체력 ${stamina})`;
    }

    return { score, reason, eraLabel, stamina };
  };

  const scoredPitchers = candidatePool
    .map((p) => ({ player: p, ...scoreStarter(p) }))
    .sort((a, b) => b.score - a.score);

  const recRotSize =
    !isPostseason &&
    scoredPitchers.length >= 6 &&
    scoredPitchers.slice(0, 6).some((x) => isTwoWayAutoDual(x.player)) &&
    !scoredPitchers.slice(0, 5).some((x) => isTwoWayAutoDual(x.player))
      ? 6
      : Math.min(baseTargetRotSize, scoredPitchers.length);

  const selectedRotation = scoredPitchers.slice(0, recRotSize);
  const selectedRotIds = selectedRotation.map((x) => x.player.id);
  const nextStarterSlotIdx = resolvePreservedNextStarterIdx(
    tState.rotationOrder,
    tState.nextStarterIdx ?? 0,
    selectedRotIds,
    career.players,
    career.gamesPlayed
  );

  const recommendedRotation = selectedRotation.map((entry, idx) => {
    const p = entry.player;
    const restDays = getPitcherRestDays(p, currentDateIso, career.gamesPlayed);
    const isNextStarter = idx === nextStarterSlotIdx;
    const changedFromCurrent = tState.rotationOrder[idx] !== p.id;
    return {
      slot: idx + 1,
      playerId: p.id,
      playerName: p.name,
      throwsLabel: getThrowsLabel(p),
      ability: p.ability,
      form: p.form,
      fatigue: p.fatigue,
      stamina: entry.stamina,
      restDays,
      isNextStarter,
      eraLabel: entry.eraLabel,
      reason: entry.reason,
      changedFromCurrent,
    };
  });

  const hasLineupDiff =
    recommendedLineup.length !== tState.lineupOrder.length ||
    recommendedLineup.some(
      (item, idx) =>
        tState.lineupOrder[idx] !== item.playerId ||
        (tState.lineupPositions[item.playerId] ?? item.naturalPosition) !== item.assignedPosition
    );

  const hasRotationDiff =
    recommendedRotation.length !== tState.rotationOrder.length ||
    recommendedRotation.some((item, idx) => tState.rotationOrder[idx] !== item.playerId);

  const lineupDiffCount = recommendedLineup.filter((x) => x.changedFromCurrent).length;
  const rotationDiffCount = recommendedRotation.filter((x) => x.changedFromCurrent).length;

  const lineupChangeNotes: string[] = [];
  if (optimized.opponentStarterLabel) {
    lineupChangeNotes.push(`상대 ${optimized.opponentStarterLabel} 매치업 스플릿 반영`);
  }
  if (!hasLineupDiff) {
    lineupChangeNotes.push('현재 선발 타순이 감독 추천 최적 타순과 일치합니다');
  } else {
    const newInLineup = recommendedLineup.filter((x) => !tState.lineupOrder.includes(x.playerId));
    if (newInLineup.length > 0) {
      lineupChangeNotes.push(
        `신규 선발 기용 추천: ${newInLineup.map((x) => `${x.playerName}(${x.assignedPosition})`).join(', ')}`
      );
    }
    lineupChangeNotes.push(`현재 타순 대비 ${lineupDiffCount}개 타순·포지션 조정 추천`);
  }

  const nextStarter = recommendedRotation.find((sp) => sp.isNextStarter) ?? recommendedRotation[0];
  const restText =
    nextStarter && nextStarter.restDays >= 10
      ? '충분 휴식'
      : nextStarter
        ? `${nextStarter.restDays}일 휴식`
        : '';
  const nextStarterSummary = nextStarter
    ? `다음 등판 예정: ${nextStarter.slot}선발 ${nextStarter.playerName}(${nextStarter.throwsLabel} · ${restText} · ${nextStarter.eraLabel})`
    : undefined;

  const rotationChangeNotes: string[] = [];
  if (isPostseason) {
    rotationChangeNotes.push(`포스트시즌 ${recommendedRotation.length}인 단기전 로테이션 편성`);
  } else if (recommendedRotation.length === 6) {
    rotationChangeNotes.push('투타겸업 선발 보호용 6인 로테이션 권장');
  } else {
    rotationChangeNotes.push('정통 선발 중심 5인 로테이션 (불펜 필승조 보호)');
  }
  if (!hasRotationDiff) {
    rotationChangeNotes.push('현재 선발 로테이션이 감독 추천과 일치합니다');
  } else {
    rotationChangeNotes.push(`현재 로테이션 대비 ${rotationDiffCount}개 슬롯 조정 (다음 등판 순번 유지)`);
  }

  const tableSetters = recommendedLineup
    .slice(0, 2)
    .map((x) => x.playerName)
    .join('-');
  const cleanupNames = recommendedLineup
    .slice(2, 5)
    .map((x) => `${x.playerName}${x.assignedPosition === 'DH' ? '(DH)' : ''}`)
    .join('·');
  const oppLabel = opponentTeamId
    ? `${KBO_TEAMS[opponentTeamId].shortName}전${seriesLabel ? ` (${seriesLabel})` : ''}`
    : '다음 경기';
  const styleLabel: CoachTacticalStyle =
    (optimized.tacticalStyle as CoachTacticalStyle | undefined) ??
    manager?.tacticalStyle ??
    '밸런스';
  const oppSpNote = optimized.opponentStarterLabel ? ` · 상대 ${optimized.opponentStarterLabel}` : '';
  const prodNote =
    typeof optimized.lineupProductionScore === 'number'
      ? ` (타선 생산력 ${optimized.lineupProductionScore}/100)`
      : '';
  const nextSpNote = nextStarter
    ? `다음 등판 ${nextStarter.slot}선발 ${nextStarter.playerName}(${nextStarter.throwsLabel}·${restText}·${nextStarter.eraLabel})`
    : '선발진';
  const briefing = `${managerName} 감독 [${styleLabel}] 경기 전 추천 (${oppLabel}${oppSpNote}): 테이블세터 ${tableSetters} · 클린업 ${cleanupNames}${prodNote} 타순과 ${recommendedRotation.length}인 로테이션(${nextSpNote})을 권장합니다.`;

  return {
    managerName,
    tacticalStyle: styleLabel,
    opponentTeamId,
    opponentStarterLabel: optimized.opponentStarterLabel,
    lineupProductionScore: optimized.lineupProductionScore,
    isPostseason,
    seriesLabel,
    briefing,
    nextStarterSummary,
    lineupChangeNotes,
    rotationChangeNotes,
    recommendedLineup,
    recommendedRotation,
    hasLineupDiff,
    hasRotationDiff,
  };
}

function resolvePreservedNextStarterIdx(
  prevRot: string[],
  prevNextStarterIdx: number,
  newRot: string[],
  players: Record<string, Player>,
  gamesPlayed: number
): number {
  if (newRot.length === 0) return 0;
  const normalizedPrevIdx =
    prevRot.length > 0
      ? ((prevNextStarterIdx % prevRot.length) + prevRot.length) % prevRot.length
      : 0;
  const prevNextStarterId = prevRot[normalizedPrevIdx];

  // 1) 기존 다음 등판 예정 투수가 새 로테이션에도 포함되어 있으면 그 투수의 새 순번을 그대로 유지 (1선발 초기화 금지)
  if (prevNextStarterId) {
    const preservedIdx = newRot.indexOf(prevNextStarterId);
    if (preservedIdx >= 0) {
      return preservedIdx;
    }
  }

  // 2) 기존 다음 등판 투수가 로테이션에서 제외된 경우: 같은 순번의 대체 투수가 충분한 휴식을 취했다면 그 순번 유지
  const fallbackSlotIdx = normalizedPrevIdx % newRot.length;
  const slotCandidate = players[newRot[fallbackSlotIdx]];
  const slotRestGap =
    gamesPlayed <= 0
      ? 99
      : gamesPlayed - (slotCandidate?.lastPitchedRound ?? -10);
  if (slotRestGap >= 3 && !slotCandidate?.injury) {
    return fallbackSlotIdx;
  }

  // 3) 같은 순번 투수가 최근 등판해 피로하다면 새 로테이션 중 가장 휴식이 충분한(가장 오래 전 등판한) 투수 선택
  let bestIdx = fallbackSlotIdx;
  let bestLastRound = Number.POSITIVE_INFINITY;
  for (let i = 0; i < newRot.length; i++) {
    const cand = players[newRot[i]];
    if (cand?.injury) continue;
    const lastR = cand?.lastPitchedRound ?? -10;
    if (lastR < bestLastRound) {
      bestLastRound = lastR;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function applyManagerPreGameRecommendation(
  career: CareerSave,
  mode: 'lineup' | 'rotation' | 'both'
): CareerSave {
  const rec = getManagerPreGameRecommendation(career);
  const next = cloneCareer(career);
  const myTeam = next.playerTeamId;
  const tState = next.teams[myTeam];

  if (mode === 'lineup' || mode === 'both') {
    const newOrder = rec.recommendedLineup.map((x) => x.playerId);
    if (newOrder.length > 0) {
      tState.lineupOrder = newOrder;
      for (const item of rec.recommendedLineup) {
        tState.lineupPositions[item.playerId] = item.assignedPosition;
        if (next.players[item.playerId]) next.players[item.playerId].gameDayActive = true;
      }
      reconcileTeamLineupPositionsInPlace(next, myTeam);
      const allFirstHitters = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === myTeam &&
            (p.role === '타자' || isTwoWayAutoDual(p)) &&
            p.rosterTier === '1군'
        )
        .map((p) => p.id);
      tState.benchOrder = allFirstHitters.filter((id) => !tState.lineupOrder.includes(id));
    }
  }

  // 단장이 직접 선발 로테이션을 조정해 고정(rotationLockedByUser)한 상태라면
  // '일괄 적용(both)' 클릭 시 선발 로테이션은 덮어쓰지 않고 타순만 적용한다.
  // ('추천 선발 적용(rotation)'을 직접 클릭한 경우에만 감독 추천 로테이션을 반영하고 고정을 해제)
  const shouldApplyRotation =
    mode === 'rotation' || (mode === 'both' && !tState.rotationLockedByUser);

  if (shouldApplyRotation) {
    const newRot = rec.recommendedRotation.map((x) => x.playerId);
    if (newRot.length >= 3) {
      const prevRot = [...tState.rotationOrder];
      const prevNextIdx = tState.nextStarterIdx ?? 0;
      tState.rotationOrder = newRot;
      tState.rotationLockedByUser = undefined;
      // 다음 등판 예정 선발 투수 순번을 보존 (선발 일괄 적용 시 1선발로 강제 초기화되는 오류 방지)
      tState.nextStarterIdx =
        next.gamesPlayed === 0 || next.phase === 'OFFSEASON'
          ? 0
          : resolvePreservedNextStarterIdx(
              prevRot,
              prevNextIdx,
              newRot,
              next.players,
              next.gamesPlayed
            );
      for (const pid of newRot) {
        if (next.players[pid]) {
          next.players[pid].pitchRole = '선발';
          next.players[pid].gameDayActive = true;
        }
      }
      const allFirstPitchers = Object.values(next.players)
        .filter((p) => p.teamId === myTeam && p.role === '투수' && p.rosterTier === '1군')
        .map((p) => p.id);
      tState.bullpenOrder = allFirstPitchers.filter((id) => !newRot.includes(id));
      for (const bid of tState.bullpenOrder) {
        const bp = next.players[bid];
        if (bp && bp.pitchRole === '선발') bp.pitchRole = '중간';
      }
    }
  }

  enforceTeamGameDayActiveCapInPlace(next, myTeam);
  normalizeGameDayActiveInPlace(next, myTeam);

  next.updatedAt = new Date().toISOString();
  return next;
}

