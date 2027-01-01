import { legacyFnv } from './legacyNameSeeds';
import {
  applyPriorFaContractSeasonInPlace,
  estimateSangmuRegistrationDays,
  estimateSeasonRegistrationDays,
  getNationalTeamBonusDaysBefore2027,
  getRequiredFaSeasons,
  isFourYearCollegeEntrant,
  KBO_REGISTRATION_DAYS_PER_SEASON,
} from './faServiceTime';
import rawV18Dataset from './v18RecalibratedData.json';
import {
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  Coach,
  MilitaryStatus,
  Player,
  PlayerTeamHistoryEntry,
  Position,
  TeamId,
  TeamState,
  V18EvaluationMeta,
  V18SeasonStatRecord,
} from '../types/kbo';
import {
  calculateKoreanFullAge,
  getCareerCurrentIsoDate,
  parseIsoDate,
  syncAllAgesToDateInPlace,
} from '../engine/ageEngine';
import { assumeUnknownMilitaryStatusInPlace, isMilitaryResolved, isMilitaryServing } from '../engine/militaryEngine';
import {
  ALL_FIELD_POSITIONS,
  ALL_HITTER_LINEUP_POSITIONS,
  ensurePlayerPositionProficiencyInPlace,
  getPositionProficiency,
} from '../engine/positionEngine';
import { reconcileAllTeamsLineupPositionsInPlace } from '../engine/lineupValidationEngine';
import { applyYoungPitcherRolesInPlace } from '../engine/youngPitcherRoles';
import { syncSeasonRookieEligibilityInPlace } from '../engine/kboAwardsEngine';
import {
  applyReal2027UlsanKboTransfersInPlace,
  applyUlsanRatingRevisionInPlace,
  applyUlsanRealRosterRevisionInPlace,
  syncUlsanDraftIdentitiesInPlace,
} from '../engine/specialFuturesEngine';
import {
  ensureCareerOotpRatingsInPlace,
  ensurePlayerOotpRatingsInPlace,
  syncPitchSummaryFromOotpInPlace,
} from '../engine/ootpRatingsEngine';
import { buildVerifiedOverseasBaseline } from './amateurAndOverseasData';
import { applyCollegeReadinessToEntryOvr, convertAmateurAbilityToProEntry } from '../engine/ratingEvaluationEngine';
import {
  applyReal2027UlsanRosterInPlace,
  REAL_2026_SANGMU_PHOENIX_ROSTER,
  VERIFIED_SANGMU_BIRTHDATES_BY_KEY,
  ULSAN_REAL_ROSTER_REVISION,
  VERIFIED_ULSAN_BIRTHDATES_BY_ID,
} from './specialFuturesRosters';
import { emptyBatterStats, emptyPitcherStats } from '../engine/stats';
import { syncStoredPlayerNamesInPlace } from '../engine/storedPlayerNames';
import { buildInitialCoachesForMode } from './coachesData';
import {
  applyReal2027ForeignRostersToRawPlayersInPlace,
  applyAnnounced2027ForeignRenewalsInPlace,
  migrateDec242027ForeignUpdatesInPlace,
  migrateJan012027ForeignUpdatesInPlace,
  migrateFillVacant2027ForeignSlotsInPlace,
  migratePreSeason2027RealForeignRostersInPlace,
  migrateSamsungBryanMata2027InPlace,
  rebalancePreSeason2027ClubRosterInPlace,
} from './real2027ForeignRosters';
import { REAL_KBO_RETIRED_NUMBERS } from './playerMetadata';
import { applyRosterAuditToPlayersInPlace, applyRosterAuditUniformNumbersInPlace } from './rosterAudit20261213';
import { addMilitaryReservePlayersInPlace } from './militaryReserveAdditions';
import { applyRealistic2027SalariesInPlace } from './verifiedSalaries';
import { applyVerifiedPitcherVelocityInPlace } from './kboVerifiedVelocity';
import { syncCareerContractEndSeasonsInPlace } from '../engine/contractSeasonSync';
import { revisePitchMixInPlace } from './pitchMixRevision';
import { addReal2027ReservePlayersInPlace, correctVerifiedPlayerBiosInPlace } from './real2027ReserveAdditions';
import { ensureVirtualForeignPortraitsInPlace } from './virtualForeignPortraits';
import { applyRealisticOpeningLineupsInPlace } from './realisticOpeningLineups';
import {
  DRAFT_ORDER_2026,
  INITIAL_VIRTUAL_DRAFT_ORDER_2028,
  KBO_TEAMS,
  normalizeChampionHistory,
  TEAM_IDS,
} from './kboTeams';
import {
  lookupRealKboBatterHandedness,
  lookupRealKboPitcherHandedness,
  lookupRealKboPlayerTrait,
  REAL_KBO_HITTER_POSITIONS,
  REAL_PLAYER_DRAFT_INFO,
  reassignVerifiedUniformNumbersInPlace,
  resolveRealForeignNationality,
  sanitizePlayerAgeAndServiceYearsInPlace,
} from './playerMetadata';
import {
  BASELINE_2027_ROOKIE_BONUS_TOP10,
  findRealPlayerClubProfile,
  VERIFIED_2027_ROOKIE_BONUSES_BY_ID,
} from './realKboHistories';

export const KBO_2027_MIN_SALARY_BILLION = 0.33; // 2027 개정 KBO 규정: 최저 연봉 3,300만 원
export const KBO_2026_MIN_SALARY_BILLION = 0.3;

export interface Real2027NonFaMultiYearContract {
  v18SourceId: string;
  kboOfficialId: string;
  name: string;
  teamId: TeamId;
  years: number;
  startSeason: number;
  endSeason: number;
  annualSalary: number;
  signingBonus: number;
  totalValue: number;
  note: string;
}

/**
 * 2027시즌 개막 기준 공식 확정된 KBO 실존 비FA 다년계약 테이블 (v46 마이그레이션 기준)
 * - 노시훈(한화 이글스): 2026-02-23 공식 발표 · 2027~2037 11년 총액 307억 원(옵션 포함)
 * - 이후 추가된 비FA 다년계약(전상훈·하영문·서건찬·김주완 등)은 REAL_2027_CONFIRMED_NON_FA_EXTENSIONS에서 통합 관리
 */
export const REAL_2027_NON_FA_MULTIYEAR_CONTRACTS: readonly Real2027NonFaMultiYearContract[] = [
  {
    v18SourceId: '2026-HH-8',
    kboOfficialId: '69737',
    name: '노시훈',
    teamId: '한화',
    years: 11,
    startSeason: 2027,
    endSeason: 2037,
    annualSalary: 27.91,
    signingBonus: 0,
    totalValue: 307,
    note: '2027~2037 11년 총액 307억 원 비FA 다년계약 (옵션 포함 · KBO 역대 최장)',
  },
];

function findReal2027NonFaMultiYearContract(params: {
  v18SourceId?: string;
  kboOfficialId?: string | null;
  name?: string;
  teamId?: TeamId;
}): Real2027NonFaMultiYearContract | undefined {
  const normName = params.name?.replace(/\s+/g, '');
  return REAL_2027_NON_FA_MULTIYEAR_CONTRACTS.find(
    (c) =>
      (params.v18SourceId && c.v18SourceId === params.v18SourceId) ||
      (params.kboOfficialId && c.kboOfficialId === params.kboOfficialId) ||
      (normName === c.name && params.teamId === c.teamId)
  );
}

export interface Real2027FaSignedContract {
  v18SourceId: string;
  name: string;
  fromTeamId: TeamId;
  toTeamId: TeamId;
  years: number;
  startSeason: number;
  endSeason: number;
  annualSalary: number;
  signingBonus: number;
  incentiveTotalBillion: number;
  totalValue: number;
  preferredUniformNumber: number;
  signedDate: string;
  note: string;
}

/**
 * 2027시즌 개막 기준 공식 체결 완료된 대형 KBO FA 계약 (2026년 12월 발표 반영)
 * - 원태일 (삼성 라이온즈 잔류): 4년 최대 195억 원 (계약금 100억 / 연봉 총 80억 / 옵션 15억 · 2027~2030)
 * - 구자우 (SSG 랜더스 이적): 8년 최대 308억 원 (계약금 150억 / 연봉 총 129억 / 옵션 29억 · 2027~2034)
 */
export const REAL_2027_CONFIRMED_FA_SIGNINGS: readonly Real2027FaSignedContract[] = [
  {
    v18SourceId: '2026-SS-18',
    name: '원태일',
    fromTeamId: '삼성',
    toTeamId: '삼성',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 20,
    signingBonus: 100,
    incentiveTotalBillion: 15,
    totalValue: 195,
    preferredUniformNumber: 18,
    signedDate: '2026-12-03',
    note: '2027 FA 삼성 잔류 확정 (4년 최대 195억 · 계약금 100억 / 연봉 총 80억 / 옵션 15억)',
  },
  {
    v18SourceId: 'FA2027-SS-구자우',
    name: '구자우',
    fromTeamId: '삼성',
    toTeamId: 'SSG',
    years: 8,
    startSeason: 2027,
    endSeason: 2034,
    annualSalary: 16.13,
    signingBonus: 150,
    incentiveTotalBillion: 29,
    totalValue: 308,
    preferredUniformNumber: 5,
    signedDate: '2026-12-04',
    note: '2027 FA SSG 랜더스 이적 확정 (8년 최대 308억 · 계약금 150억 / 연봉 총 129억 / 옵션 29억)',
  },
  {
    v18SourceId: '2026-LG-51',
    name: '홍창규',
    fromTeamId: 'LG',
    toTeamId: 'KIA',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 10,
    signingBonus: 40,
    incentiveTotalBillion: 20,
    totalValue: 100,
    preferredUniformNumber: 51,
    signedDate: '2026-12-10',
    note: '2027 FA KIA 타이거즈 이적 확정 (4년 최대 100억 · 계약금 40억 / 연봉 총 40억 / 옵션 20억 · 보장 80억)',
  },
  {
    v18SourceId: '2026-HT-42',
    name: '김태국',
    fromTeamId: 'KIA',
    toTeamId: 'KIA',
    years: 3,
    startSeason: 2027,
    endSeason: 2029,
    annualSalary: 5,
    signingBonus: 10,
    incentiveTotalBillion: 0,
    totalValue: 25,
    preferredUniformNumber: 42,
    signedDate: '2026-12-07',
    note: '2027 FA KIA 잔류 확정 (3년 최대 25억 · 계약금 10억 / 연봉·옵션 15억 · 연봉·옵션 구분 미발표)',
  },
  {
    v18SourceId: '2026-SS-61',
    name: '전병욱',
    fromTeamId: '삼성',
    toTeamId: '삼성',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 1.5,
    signingBonus: 6,
    incentiveTotalBillion: 2,
    totalValue: 14,
    preferredUniformNumber: 61,
    signedDate: '2026-12-08',
    note: '2027 FA 삼성 잔류 확정 (4년 최대 14억 · 계약금 6억 / 연봉 총 6억 / 옵션 2억)',
  },
  {
    v18SourceId: 'FA2027-HH-박상완',
    name: '박상완',
    fromTeamId: '한화',
    toTeamId: '한화',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 3.25,
    signingBonus: 4,
    incentiveTotalBillion: 10,
    totalValue: 27,
    preferredUniformNumber: 58,
    signedDate: '2026-12-11',
    note: '2027 FA 한화 잔류 확정 (2+2년 최대 27억 · 계약금 4억 / 연봉 총 13억 / 옵션 10억)',
  },
  {
    v18SourceId: '2026-OB-31',
    name: '정수범',
    fromTeamId: '두산',
    toTeamId: '두산',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 3,
    signingBonus: 20,
    incentiveTotalBillion: 12,
    totalValue: 44,
    preferredUniformNumber: 31,
    signedDate: '2026-12-16',
    note: '2027 FA 두산 잔류 확정 (4년 최대 44억 · 계약금 20억 / 연봉 총 12억 / 인센티브 12억)',
  },
  {
    v18SourceId: '2026-KT-7',
    name: '김상서',
    fromTeamId: 'KT',
    toTeamId: 'KT',
    years: 3,
    startSeason: 2027,
    endSeason: 2029,
    annualSalary: 3,
    signingBonus: 4,
    incentiveTotalBillion: 5,
    totalValue: 18,
    preferredUniformNumber: 7,
    signedDate: '2026-12-16',
    note: '2027 FA KT 잔류 확정 (2+1년 최대 18억 · 기본 2년 13억 + 1년 옵션 5억)',
  },
  {
    v18SourceId: '2026-HT-27',
    name: '김호훈',
    fromTeamId: 'KIA',
    toTeamId: '키움',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 5,
    signingBonus: 15,
    incentiveTotalBillion: 20,
    totalValue: 55,
    preferredUniformNumber: 27,
    signedDate: '2026-12-20',
    note: '2027 FA 키움 이적 확정 (4년 총액 55억 · 계약금 15억 / 연봉 총 20억 / 옵션 20억)',
  },
  {
    v18SourceId: '2026-LG-27',
    name: '박동완',
    fromTeamId: 'LG',
    toTeamId: '두산',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 3,
    signingBonus: 26,
    incentiveTotalBillion: 12,
    totalValue: 50,
    preferredUniformNumber: 27,
    signedDate: '2026-12-21',
    note: '2027 FA 두산 이적 확정 (4년 최대 50억 · 계약금 26억 / 연봉 총 12억 / 인센티브 12억)',
  },
  {
    v18SourceId: '2026-KT-27',
    name: '배정도',
    fromTeamId: 'KT',
    toTeamId: '두산',
    years: 3,
    startSeason: 2027,
    endSeason: 2029,
    annualSalary: 2,
    signingBonus: 3,
    incentiveTotalBillion: 5,
    totalValue: 14,
    preferredUniformNumber: 37,
    signedDate: '2026-12-21',
    note: '2027 FA 사인 앤드 트레이드 두산 이적 확정 (3년 최대 14억 · 계약금 3억 / 연봉 총 6억 / 옵션 5억 · ↔ 두산 김기윤·천현제 KT 이적)',
  },
  {
    v18SourceId: '2026-KT-53',
    name: '김민현',
    fromTeamId: 'KT',
    toTeamId: 'KT',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 2.5,
    signingBonus: 8,
    incentiveTotalBillion: 2,
    totalValue: 20,
    preferredUniformNumber: 53,
    signedDate: '2026-12-31',
    note: '2027 FA KT 잔류 확정 (4년 최대 20억 · 계약금 8억 / 연봉 총 10억 / 인센티브 2억)',
  },
];

/**
 * 2027-01-01 기준 확정된 국내 FA 보상선수 및 사인 앤드 트레이드 이적 명단
 * - 박지혁(2026-OB-37): 두산 → LG (박동완 FA 보상선수 지명)
 * - 박문(2026-HT-2): KIA → LG (홍창규 FA 보상선수 지명)
 * - 김기윤(2026-OB-22): 두산 → KT (배정도 사인 앤드 트레이드 맞교환)
 * - 천현제(2027-KT-CHJ): 두산 → KT (배정도 사인 앤드 트레이드 맞교환 · 2022 두산 육성 입단 외야수)
 */
const REAL_2027_DEC24_DOMESTIC_TRANSFERS: readonly {
  v18SourceId: string;
  name: string;
  fromTeamId: TeamId;
  toTeamId: TeamId;
  note: string;
}[] = [
  {
    v18SourceId: '2026-HT-2',
    name: '박문',
    fromTeamId: 'KIA',
    toTeamId: 'LG',
    note: '홍창규 FA 보상선수 지명 (2026-12-18 LG 발표)',
  },
  {
    v18SourceId: '2026-OB-22',
    name: '김기윤',
    fromTeamId: '두산',
    toTeamId: 'KT',
    note: '배정도 2대1 사인 앤드 트레이드 이적 (2026-12-21 두산→KT)',
  },
  {
    v18SourceId: '2026-OB-37',
    name: '박지혁',
    fromTeamId: '두산',
    toTeamId: 'LG',
    note: '박동완 FA 보상선수 지명 (2026-12-27 LG 발표)',
  },
];

/** v61 이후에 발표되어, 이미 v61을 지난 개막 전 세이브에도 불러올 때 반영하는 이적 */
const REAL_2027_LATE_DOMESTIC_TRANSFER_IDS: ReadonlySet<string> = new Set(['2026-OB-37']);

function buildCheonHyunJeKtPlayer(players: Record<string, Player>): Player {
  const id = '2027-KT-CHJ';
  const officialCount = Object.values(players).filter(
    (x) => x.teamId === 'KT' && (x.rosterTier === '1군' || x.rosterTier === '2군') && !isMilitaryServing(x.militaryStatus)
  ).length;
  const tier: Player['rosterTier'] = officialCount >= 68 ? '육성' : '2군';
  const uniformNumber =
    tier === '육성'
      ? (() => {
          const used = new Set(
            Object.values(players)
              .filter((x) => x.teamId === 'KT' && typeof x.uniformNumber === 'number')
              .map((x) => x.uniformNumber!)
          );
          let n = 105;
          while (used.has(n) && n < 139) n++;
          return n;
        })()
      : allocateFreeTeamJersey(players, 'KT', id);

  const player: Player = {
    id,
    v18SourceId: id,
    permanentId: 'KBO-PL-2027-KT-CHJ',
    name: '천현제',
    originType: 'real',
    teamId: 'KT',
    category: '국내',
    role: '타자',
    position: 'LF',
    secondaryPositions: ['RF', 'CF'],
    rosterTier: tier,
    gameDayActive: false,
    age: calculateKoreanFullAge('1999-07-05', '2027-01-01') ?? 27,
    birthYear: 1999,
    birthDate: '1999-07-05',
    heightCm: 183,
    weightKg: 90,
    throws: 'R',
    bats: 'L',
    nationality: '대한민국',
    uniformNumber,
    ability: 59,
    potential: 69,
    abilityStatus: '확정',
    form: 0,
    morale: '보통',
    fatigue: 0,
    lastPitchedRound: -10,
    consecutiveAppearances: 0,
    trainingFocus: '타격',
    injury: null,
    militaryStatus: '군필',
    serviceYears: 1,
    registrationDays: 20,
    clubTenureSeasons: 1,
    isOneClubMan: false,
    salaryNegotiationStatus: '협상완료',
    contract: {
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      annualSalary: KBO_2027_MIN_SALARY_BILLION,
      signingBonus: 0,
      totalValue: KBO_2027_MIN_SALARY_BILLION,
      startSeason: 2027,
      endSeason: 2027,
      isFAEligible: false,
      faGrade: null,
      note: '배정도 2대1 사인 앤드 트레이드 이적 (2026-12-21 두산→KT · 최저연봉 기준)',
    },
    careerTeamHistory: [
      {
        teamLabel: KBO_TEAMS['두산'].name,
        teamId: '두산',
        league: 'KBO',
        fromSeason: 2022,
        toSeason: 2026,
        note: '2022 육성 입단 · 퓨처스 외야수',
      },
      {
        teamLabel: KBO_TEAMS['KT'].name,
        teamId: 'KT',
        league: 'KBO',
        fromSeason: 2027,
        note: '배정도 2대1 사인 앤드 트레이드 이적 (2026-12-21 두산→KT)',
      },
    ],
    acquisitionInfo: {
      type: 'FA/트레이드',
      draftYear: 2022,
      label: '2022 육성 입단 · 2026-12 트레이드 KT 이적',
    },
    recent3YrScore: 59,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: emptyBatterStats(false),
    postseasonStats: emptyBatterStats(false),
    v18Ratings: {
      overall: 59,
      potential: 69,
      batting: {
        contact: 62,
        power: 54,
        discipline: 60,
        avoid_k: 62,
        steal_production: 68,
        availability: 76,
        fielding: 63,
        arm: 64,
        speed: 72,
        injury_resistance: 78,
        overall_offense: 59,
      },
      pitching: null,
    },
    growthCurveProfile: '표준',
  };
  ensurePlayerPositionProficiencyInPlace(player);
  ensurePlayerOotpRatingsInPlace(player);
  return player;
}

function applyReal2027Dec24DomesticTransfersToPlayersInPlace(
  players: Record<string, Player>,
  editorTouchedIds: ReadonlySet<string> = new Set(),
  onlyIds?: ReadonlySet<string>
): { playerId: string; fromTeamId: TeamId; toTeamId: TeamId }[] {
  const moved: { playerId: string; fromTeamId: TeamId; toTeamId: TeamId }[] = [];
  for (const spec of REAL_2027_DEC24_DOMESTIC_TRANSFERS) {
    if (onlyIds && !onlyIds.has(spec.v18SourceId)) continue;
    const p =
      players[spec.v18SourceId] ??
      Object.values(players).find((x) => x.v18SourceId === spec.v18SourceId && x.category === '국내');
    if (!p || editorTouchedIds.has(p.id)) continue;
    if (p.teamId !== spec.fromTeamId) continue;
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') continue;
    // 게임 안에서 방출했거나 이번 겨울에 이미 팀을 옮긴 적이 있는 선수는 유지
    if (onlyIds && (p.rosterTier === 'FA' || (p.careerTeamHistory ?? []).some((h) => (h.fromSeason ?? 0) >= 2027))) continue;

    p.teamId = spec.toTeamId;
    p.isOneClubMan = false;
    p.clubTenureSeasons = 1;
    p.uniformNumber = allocateFreeTeamJersey(players, spec.toTeamId, p.id);
    p.careerTeamHistory = [
      ...(p.careerTeamHistory ?? [])
        .filter((h) => (h.fromSeason ?? 0) < 2027)
        .map((h) => (!h.toSeason ? { ...h, toSeason: 2026 } : { ...h })),
      {
        teamLabel: KBO_TEAMS[spec.toTeamId].name,
        teamId: spec.toTeamId,
        league: 'KBO',
        fromSeason: 2027,
        note: spec.note,
      },
    ];
    moved.push({ playerId: p.id, fromTeamId: spec.fromTeamId, toTeamId: spec.toTeamId });
  }

  // 두산→KT 사인 앤드 트레이드 포함 외야수 천현제 등록 (중복 방지)
  if (
    !onlyIds &&
    !players['2027-KT-CHJ'] &&
    !Object.values(players).some((x) => x.name === '천현제' && x.birthDate === '1999-07-05')
  ) {
    const chj = buildCheonHyunJeKtPlayer(players);
    players[chj.id] = chj;
    moved.push({ playerId: chj.id, fromTeamId: '두산', toTeamId: 'KT' });
  }

  return moved;
}

/**
 * KBO 2027 보류선수 명단 제외 선수 중 DB에 아직 소속으로 남아 있던 국내 선수 (2026-11-30 KBO 공시 · 이투데이 보도 기준)
 * - 손아석은 두산 방출(2026-10-19) 뒤 NC와 계약(2026-10-28 발표)해 제외 대상이 아님 (기본 DB에 NC 소속으로 반영)
 * - 나머지 제외 선수(양훈·홍건휘·김준탁 등)는 기본 DB에 이미 방출/은퇴로 반영되어 있음
 */
export const REAL_2027_RESERVE_EXCLUSIONS: readonly {
  v18SourceId: string;
  name: string;
  fromTeamId: TeamId;
  /** 방출이 아니라 현역 은퇴로 제외된 경우의 안내 문구 */
  retiredNote?: string;
}[] = [
  { v18SourceId: '2026-SS-29', name: '백정훈', fromTeamId: '삼성' },
  { v18SourceId: '2026-LG-11', name: '함덕준', fromTeamId: 'LG' },
  {
    v18SourceId: 'v15-0415',
    name: '김민승',
    fromTeamId: '롯데',
    retiredNote: '2026-10-02 현역 은퇴 발표 · 2027 롯데 1군 수비코치 선임',
  },
];

/** 보류 제외 선수를 자유계약(FA) 신분으로 전환. 바뀐 선수 id 목록을 돌려줌 (이미 FA·은퇴·타 구단 계약·에디터 수정 선수는 제외) */
export function applyReal2027ReserveExclusionsToPlayersInPlace(
  players: Record<string, Player>,
  editorTouchedIds: ReadonlySet<string> = new Set(),
  onlyRetiredFix = false
): string[] {
  const changed: string[] = [];
  for (const spec of REAL_2027_RESERVE_EXCLUSIONS) {
    if (onlyRetiredFix && !spec.retiredNote) continue;
    const p =
      players[spec.v18SourceId] ??
      Object.values(players).find((x) => x.v18SourceId === spec.v18SourceId && x.category === '국내');
    if (!p || editorTouchedIds.has(p.id) || p.teamId !== spec.fromTeamId) continue;
    // v53에서 자유계약으로 잘못 풀린 은퇴 선수(아직 아무 구단과도 계약 전)는 은퇴로 정정
    const wronglyFreed = Boolean(spec.retiredNote) && p.rosterTier === 'FA' && p.releaseDate === '2026-11-30';
    if (onlyRetiredFix && !wronglyFreed) continue;
    if (!wronglyFreed && (p.rosterTier === 'FA' || p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보')) continue;
    const note = spec.retiredNote
      ? `${KBO_TEAMS[spec.fromTeamId].shortName} ${spec.retiredNote}`
      : `${KBO_TEAMS[spec.fromTeamId].shortName} 2027 보류선수 명단 제외 (2026-11-30 KBO 공시 · 자유계약)`;
    p.teamId = spec.fromTeamId;
    p.formerTeamId = spec.fromTeamId;
    p.rosterTier = spec.retiredNote ? '은퇴' : 'FA';
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releasedAfter2026 = true;
    p.releaseDate = '2026-11-30';
    p.releaseNote = note;
    p.contract.status = '만료';
    p.contract.yearsRemaining = 0;
    p.contract.isFAEligible = false;
    p.contract.note = note;
    const hist = (p.careerTeamHistory ?? []).map((h) => (!h.toSeason ? { ...h, toSeason: 2026 } : { ...h }));
    if (!hist.some((h) => h.teamId === spec.fromTeamId && (h.toSeason ?? 2026) >= 2026)) {
      hist.push({ teamLabel: KBO_TEAMS[spec.fromTeamId].name, teamId: spec.fromTeamId, league: 'KBO', fromSeason: 2026, toSeason: 2026, note });
    }
    p.careerTeamHistory = hist;
    changed.push(p.id);
  }
  return changed;
}

/**
 * 2026 시즌 후 방출·보류 제외됐다가 다른 구단과 계약한 국내 선수 (2026-12-26 확인)
 * - FA 권리 행사가 아니므로 보상·FA 재자격 계산에는 포함하지 않음
 * - 연봉이 공개되지 않은 계약은 추정값을 쓰고 note에 표시
 */
const REAL_2027_RELEASED_SIGNINGS: readonly {
  v18SourceId: string;
  fromTeamId: TeamId;
  toTeamId: TeamId;
  tier: '1군' | '2군';
  years: number;
  annualSalary: number;
  note: string;
}[] = [
  {
    v18SourceId: '2026-LG-11',
    fromTeamId: 'LG',
    toTeamId: '키움',
    tier: '1군',
    years: 2,
    annualSalary: 6,
    note: '키움 입단 (2027~2028 2년 총액 12억 · 옵션 포함 · 세부 구분 미발표라 연 6억 균등 적용 · 2026-12-14 발표)',
  },
  {
    v18SourceId: 'v15-0159',
    fromTeamId: 'SSG',
    toTeamId: 'LG',
    tier: '1군',
    years: 1,
    annualSalary: 0.6,
    note: 'LG 입단 (2026-11-26 발표 · 연봉 미공개라 추정)',
  },
  {
    v18SourceId: 'v15-0503',
    fromTeamId: '두산',
    toTeamId: 'SSG',
    tier: '2군',
    years: 1,
    annualSalary: 0.6,
    note: 'SSG 입단 (2026-12-01 발표 · 연봉 미공개라 추정)',
  },
];

/** 방출 뒤 현역 은퇴를 발표한 국내 선수 (2027-01-01 확인) */
const REAL_2027_RELEASED_RETIREMENTS: readonly { v18SourceId: string; fromTeamId: TeamId; note: string }[] = [
  { v18SourceId: '2026-SS-29', fromTeamId: '삼성', note: '2026-12-18 현역 은퇴 발표 · 삼성 코치 선임' },
  { v18SourceId: 'v15-0404', fromTeamId: '롯데', note: '2026-12-19 현역 은퇴 발표 · 야구 아카데미 투수코치' },
  { v18SourceId: 'v15-0442', fromTeamId: 'KIA', note: '2026-12-30 현역 은퇴 발표' },
];

/** 방출 상태 그대로인(게임 안에서 아무 구단과도 계약하지 않은) 선수만 찾음 */
function findUntouchedReleasedPlayer(
  players: Record<string, Player>,
  sourceId: string,
  fromTeamId: TeamId,
  editorTouchedIds: ReadonlySet<string>
): Player | undefined {
  const p = players[sourceId] ?? Object.values(players).find((x) => x.v18SourceId === sourceId && x.category === '국내');
  if (!p || p.rosterTier !== 'FA' || p.teamId !== fromTeamId || editorTouchedIds.has(p.id)) return undefined;
  if ((p.careerTeamHistory ?? []).some((h) => (h.fromSeason ?? 0) >= 2027)) return undefined;
  return p;
}

/** 방출 선수의 새 구단 입단·은퇴 반영 (멱등). 바뀐 선수의 id와 새 소속(은퇴면 null)을 돌려줌 */
function applyReal2027ReleasedMovesToPlayersInPlace(
  players: Record<string, Player>,
  editorTouchedIds: ReadonlySet<string> = new Set()
): { playerId: string; toTeamId: TeamId | null }[] {
  const moved: { playerId: string; toTeamId: TeamId | null }[] = [];
  const closeHistory = (p: Player) =>
    (p.careerTeamHistory ?? []).map((h) => (!h.toSeason ? { ...h, toSeason: 2026 } : { ...h }));

  for (const spec of REAL_2027_RELEASED_RETIREMENTS) {
    const p = findUntouchedReleasedPlayer(players, spec.v18SourceId, spec.fromTeamId, editorTouchedIds);
    if (!p) continue;
    p.rosterTier = '은퇴';
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releaseNote = spec.note;
    p.contract = { ...p.contract, status: '만료', yearsRemaining: 0, isFAEligible: false, note: spec.note };
    p.careerTeamHistory = closeHistory(p);
    moved.push({ playerId: p.id, toTeamId: null });
  }

  for (const spec of REAL_2027_RELEASED_SIGNINGS) {
    const p = findUntouchedReleasedPlayer(players, spec.v18SourceId, spec.fromTeamId, editorTouchedIds);
    if (!p) continue;
    const officialCount = Object.values(players).filter(
      (x) =>
        x.teamId === spec.toTeamId &&
        (x.rosterTier === '1군' || x.rosterTier === '2군') &&
        !isMilitaryServing(x.militaryStatus)
    ).length;
    p.teamId = spec.toTeamId;
    p.formerTeamId = undefined;
    p.rosterTier = officialCount >= 68 ? '육성' : spec.tier;
    p.gameDayActive = p.rosterTier === '1군';
    p.releasedAfter2026 = undefined;
    p.releaseDate = undefined;
    p.releaseNote = undefined;
    p.uniformNumber = allocateFreeTeamJersey(players, spec.toTeamId, p.id);
    p.isOneClubMan = false;
    p.clubTenureSeasons = 1;
    p.salaryNegotiationStatus = '협상완료';
    p.contract = {
      status: '확정',
      currency: 'KRW',
      years: spec.years,
      yearsRemaining: spec.years,
      annualSalary: spec.annualSalary,
      signingBonus: 0,
      totalValue: Number((spec.annualSalary * spec.years).toFixed(2)),
      startSeason: 2027,
      endSeason: 2026 + spec.years,
      isFAEligible: false,
      faGrade: null,
      note: spec.note,
    };
    p.careerTeamHistory = [
      ...closeHistory(p),
      { teamLabel: KBO_TEAMS[spec.toTeamId].name, teamId: spec.toTeamId, league: 'KBO', fromSeason: 2027, note: spec.note },
    ];
    moved.push({ playerId: p.id, toTeamId: spec.toTeamId });
  }
  return moved;
}

/** 새로 합류한 선수를 구단 편성에 넣음. AI 구단은 기존 주전보다 강하면 같은 포지션군 최약체 자리에 기용 */
function placeSignedPlayerInTeamOrdersInPlace(career: CareerSave, p: Player, toTeamId: TeamId): void {
  const ts = career.teams[toTeamId];
  if (!ts) return;
  if (p.role === '투수') {
    if (!ts.rotationOrder.includes(p.id) && !ts.bullpenOrder.includes(p.id)) {
      if (p.pitchRole === '선발' || p.position === 'SP') ts.rotationOrder = [p.id, ...ts.rotationOrder].slice(0, 6);
      else ts.bullpenOrder.unshift(p.id);
    }
    return;
  }
  if (ts.lineupOrder.includes(p.id) || ts.benchOrder.includes(p.id)) return;
  ts.benchOrder.unshift(p.id);
  if (career.playerTeamId === toTeamId) return;
  const group: Position[] = ['LF', 'CF', 'RF'].includes(p.position)
    ? ['LF', 'CF', 'RF', 'DH']
    : p.position === 'C'
      ? ['C']
      : [p.position, 'DH'];
  const target = ts.lineupOrder
    .filter((id) => group.includes(ts.lineupPositions[id]) && (career.players[id]?.ability ?? 99) < p.ability)
    .sort((a, b) => career.players[a].ability - career.players[b].ability)[0];
  if (!target) return;
  ts.lineupOrder[ts.lineupOrder.indexOf(target)] = p.id;
  ts.lineupPositions[p.id] = ts.lineupPositions[target];
  delete ts.lineupPositions[target];
  ts.benchOrder = [target, ...ts.benchOrder.filter((id) => id !== p.id && id !== target)];
}

/** v61 이후 발표된 보상선수 이적을 개막 전 세이브에 반영 (멱등). 사용자 구단에 온 선수는 2군에 등록 */
function applyPendingReal2027DomesticTransfersInPlace(career: CareerSave): void {
  if (career.season !== 2027 || career.gamesPlayed > 0) return;
  const moved = applyReal2027Dec24DomesticTransfersToPlayersInPlace(
    career.players,
    new Set(Object.keys(career.editorOriginals?.players ?? {})),
    REAL_2027_LATE_DOMESTIC_TRANSFER_IDS
  );
  if (moved.length === 0) return;
  const touched = new Set<TeamId>();
  for (const { playerId, fromTeamId, toTeamId } of moved) {
    const p = career.players[playerId];
    const from = career.teams[fromTeamId];
    if (from) {
      for (const key of ['lineupOrder', 'benchOrder', 'rotationOrder', 'bullpenOrder'] as const) {
        from[key] = from[key].filter((id) => id !== playerId);
      }
      delete from.lineupPositions[playerId];
      touched.add(fromTeamId);
    }
    const official = Object.values(career.players).filter(
      (x) =>
        x.id !== playerId &&
        x.teamId === toTeamId &&
        (x.rosterTier === '1군' || x.rosterTier === '2군') &&
        !isMilitaryServing(x.militaryStatus)
    ).length;
    if (toTeamId === career.playerTeamId) {
      if (p.rosterTier === '1군' || p.rosterTier === '2군') p.rosterTier = official >= 68 ? '육성' : '2군';
      p.gameDayActive = false;
      continue;
    }
    if (p.rosterTier === '1군') placeSignedPlayerInTeamOrdersInPlace(career, p, toTeamId);
    touched.add(toTeamId);
  }
  rebalancePreSeason2027ClubRosterInPlace(career, [...touched]);
  reconcileAllTeamsLineupPositionsInPlace(career);
}

/** 방출 선수 입단·은퇴를 개막 전 세이브에 반영. 사용자 구단에 입단한 선수는 2군에 등록해 기존 편성을 바꾸지 않음 */
function applyPendingReal2027ReleasedMovesInPlace(career: CareerSave): void {
  if (career.season !== 2027 || career.gamesPlayed > 0) return;
  const moved = applyReal2027ReleasedMovesToPlayersInPlace(
    career.players,
    new Set(Object.keys(career.editorOriginals?.players ?? {}))
  );
  if (moved.length === 0) return;
  const touched: TeamId[] = [];
  for (const { playerId, toTeamId } of moved) {
    const p = career.players[playerId];
    if (career.faCompetition?.negotiations?.[playerId]) delete career.faCompetition.negotiations[playerId];
    if (Array.isArray(career.unclaimedFreeAgents)) {
      career.unclaimedFreeAgents = career.unclaimedFreeAgents.filter((u) => u.player.id !== playerId);
    }
    if (!toTeamId || p.rosterTier !== '1군') continue;
    if (toTeamId === career.playerTeamId) {
      p.rosterTier = '2군';
      p.gameDayActive = false;
      continue;
    }
    placeSignedPlayerInTeamOrdersInPlace(career, p, toTeamId);
    touched.push(toTeamId);
  }
  if (touched.length > 0) {
    rebalancePreSeason2027ClubRosterInPlace(career, touched);
    reconcileAllTeamsLineupPositionsInPlace(career);
  }
}

/**
 * 예전 소속이 적힌 로스터 패치 때문에 원소속으로 되돌아간 이적 선수를 새 소속으로 복구 (개막 전 세이브만)
 * - 경력의 마지막 소속은 새 구단인데 teamId만 원소속으로 바뀐 경우만 대상이라, 게임 안에서 트레이드한 선수는 건드리지 않음
 */
function repairRevertedReal2027TransfersInPlace(career: CareerSave): void {
  if (career.season !== 2027 || career.gamesPlayed > 0) return;
  const touched = new Set<TeamId>();
  for (const spec of [
    ...REAL_2027_CONFIRMED_FA_SIGNINGS,
    ...REAL_2027_DEC24_DOMESTIC_TRANSFERS,
    ...REAL_2027_RELEASED_SIGNINGS,
  ]) {
    if (spec.fromTeamId === spec.toTeamId) continue;
    const p = career.players[spec.v18SourceId];
    if (!p || p.teamId !== spec.fromTeamId || p.formerTeamId !== spec.toTeamId) continue;
    if (career.editorOriginals?.players?.[p.id] || !['1군', '2군', '육성'].includes(p.rosterTier)) continue;
    const last = (p.careerTeamHistory ?? []).at(-1);
    if (last?.teamId !== spec.toTeamId || last.fromSeason !== 2027 || last.toSeason) continue;
    p.teamId = spec.toTeamId;
    p.formerTeamId = undefined;
    const from = career.teams[spec.fromTeamId];
    if (from) {
      for (const key of ['lineupOrder', 'benchOrder', 'rotationOrder', 'bullpenOrder'] as const) {
        from[key] = from[key].filter((id) => id !== p.id);
      }
      delete from.lineupPositions[p.id];
    }
    const taken = Object.values(career.players).some(
      (x) => x.id !== p.id && x.teamId === p.teamId && x.uniformNumber === p.uniformNumber && x.rosterTier !== 'FA' && x.rosterTier !== '은퇴'
    );
    if (taken || p.uniformNumber === undefined) p.uniformNumber = allocateFreeTeamJersey(career.players, p.teamId, p.id);
    if (p.rosterTier === '1군') placeSignedPlayerInTeamOrdersInPlace(career, p, spec.toTeamId);
    touched.add(spec.fromTeamId);
    touched.add(spec.toTeamId);
  }
  if (touched.size > 0) {
    rebalancePreSeason2027ClubRosterInPlace(career, [...touched]);
    reconcileAllTeamsLineupPositionsInPlace(career);
  }
}

/**
 * 2026 시즌 중 방출되어 울산 웨일즈에 입단한 선수를 KBO 구단 명단에서 제외 (하재현: 2026-06-30 SSG 방출 → 2026-07-11 울산 입단 발표)
 * - 선수 기록은 지우지 않고 '제외후보'로만 전환 / SSG 소속이 아니거나 에디터에서 수정된 선수는 그대로 유지
 */
function applyReal2027UlsanJoinersInPlace(
  players: Record<string, Player>,
  editorTouchedIds: ReadonlySet<string> = new Set()
): string | null {
  const p = players['v15-0193'] ?? Object.values(players).find((x) => x.v18SourceId === 'v15-0193');
  if (!p || p.name !== '하재현' || p.teamId !== 'SSG' || editorTouchedIds.has(p.id)) return null;
  if (p.rosterTier === 'FA' || p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') return null;
  const note = 'SSG 방출(2026-06-30) 후 울산 웨일즈 입단 (2026-07-11 발표)';
  p.formerTeamId = 'SSG';
  p.rosterTier = '제외후보';
  p.gameDayActive = false;
  p.uniformNumber = undefined;
  p.releaseDate = '2026-06-30';
  p.releaseNote = note;
  p.contract.status = '만료';
  p.contract.yearsRemaining = 0;
  p.contract.isFAEligible = false;
  p.contract.note = note;
  p.careerTeamHistory = (p.careerTeamHistory ?? []).map((h) => (!h.toSeason ? { ...h, toSeason: 2026 } : { ...h }));
  return p.id;
}

/** 기존 세이브의 울산 웨일즈 현실 선수단 정정 (개정 번호당 1회). 하재현 이동은 2027 개막 전 세이브만 */
function reviseUlsanWhalesInPlace(career: CareerSave): void {
  if (!career.ulsanWhales || (career.ulsanWhales.realRosterRevision ?? 1) >= ULSAN_REAL_ROSTER_REVISION) return;
  if (career.season === 2027 && career.gamesPlayed === 0) {
    const pid = applyReal2027UlsanJoinersInPlace(
      career.players,
      new Set(Object.keys(career.editorOriginals?.players ?? {}))
    );
    const ts = career.teams['SSG'];
    if (pid && ts) {
      ts.lineupOrder = ts.lineupOrder.filter((id) => id !== pid);
      ts.benchOrder = ts.benchOrder.filter((id) => id !== pid);
      delete ts.lineupPositions[pid];
      rebalancePreSeason2027ClubRosterInPlace(career, ['SSG']);
      reconcileAllTeamsLineupPositionsInPlace(career);
    }
  }
  applyUlsanRealRosterRevisionInPlace(career);
}

/**
 * 2026-12-13 전 구단 선수 정보 점검 결과를 선수별 1회 반영 (새 게임의 육성·추가 선수 포함)
 * - 소속·병역 상태는 2027 시즌 세이브만, 보상선수 이적은 개막 전 세이브만
 * - 편성에서 빠진 자리는 같은 구단의 능력치 최상위 선수로 채움
 */
function applyRosterAuditInPlace(career: CareerSave): void {
  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  const moved = applyRosterAuditToPlayersInPlace(career.players, {
    season: career.season,
    editorTouchedIds,
    allowStatus: career.season === 2027,
    allowTransfer: career.season === 2027 && career.gamesPlayed === 0,
  });
  const touched = new Set<TeamId>();
  for (const { playerId: pid, fromTeamId } of moved) {
    const p = career.players[pid];
    p.nationalTeamDuty = null;
    const ts = career.teams[fromTeamId];
    if (ts) {
      const starterId = ts.rotationOrder[(ts.nextStarterIdx ?? 0) % Math.max(1, ts.rotationOrder.length)];
      for (const key of ['lineupOrder', 'rotationOrder', 'bullpenOrder', 'benchOrder'] as const) {
        const idx = ts[key].indexOf(pid);
        if (idx < 0) continue;
        touched.add(fromTeamId);
        const used = new Set([...ts.lineupOrder, ...ts.rotationOrder, ...ts.bullpenOrder]);
        const sub =
          key === 'benchOrder'
            ? undefined
            : Object.values(career.players)
                .filter(
                  (x) =>
                    x.teamId === fromTeamId &&
                    x.role === p.role &&
                    (x.rosterTier === '1군' || x.rosterTier === '2군') &&
                    !x.injury &&
                    !used.has(x.id)
                )
                .sort((a, b) => b.ability - a.ability)[0];
        if (sub) {
          sub.rosterTier = '1군';
          sub.gameDayActive = true;
          ts[key][idx] = sub.id;
          ts.benchOrder = ts.benchOrder.filter((id) => id !== sub.id);
          if (key === 'lineupOrder') ts.lineupPositions[sub.id] = ts.lineupPositions[pid];
        } else {
          ts[key] = ts[key].filter((id) => id !== pid);
        }
      }
      delete ts.lineupPositions[pid];
      const keep = ts.rotationOrder.indexOf(starterId);
      ts.nextStarterIdx = keep >= 0 ? keep : (ts.nextStarterIdx ?? 0) % Math.max(1, ts.rotationOrder.length);
      if (ts.leadership?.captainPlayerId === pid) ts.leadership.captainPlayerId = null;
      if (ts.leadership?.actingCaptainPlayerId === pid) ts.leadership.actingCaptainPlayerId = null;
    }
    if (p.teamId !== fromTeamId) p.uniformNumber = allocateFreeTeamJersey(career.players, p.teamId, pid);
  }
  if (touched.size > 0) reconcileAllTeamsLineupPositionsInPlace(career);
  // 개막 전: 정식선수 정원(68명) 초과로 육성선수가 됐던 보류명단 선수를 빈자리가 생긴 만큼 정식선수(2군)로 등록
  const registered: Player[] = [];
  if (moved.length > 0 && career.gamesPlayed === 0) {
    for (const tid of new Set(moved.map((m) => m.fromTeamId))) {
      const squad = Object.values(career.players).filter((x) => x.teamId === tid);
      let vacancy = 68 - squad.filter((x) => x.rosterTier === '1군' || x.rosterTier === '2군').length;
      const suffix = ' · 정식선수 정원 초과로 육성선수 등록';
      const waiting = squad
        .filter((x) => x.rosterTier === '육성' && x.contract.note?.includes(suffix) && !editorTouchedIds.has(x.id))
        .sort((a, b) => b.ability - a.ability);
      for (const w of waiting) {
        if (vacancy-- <= 0) break;
        w.rosterTier = '2군';
        w.contract = { ...w.contract, note: w.contract.note!.replace(suffix, '') };
        registered.push(w);
      }
    }
  }
  applyRosterAuditUniformNumbersInPlace(career, editorTouchedIds, (tid, pid) =>
    allocateFreeTeamJersey(career.players, tid, pid)
  );
  // 정식선수·군 복무 선수로 바뀌었는데 육성선수 번호(100번대)가 남아 있으면 빈 번호로 변경
  const enlisted = moved.map((m) => career.players[m.playerId]).filter((x) => x.rosterTier === '대기');
  for (const w of [...registered, ...enlisted]) {
    if ((w.uniformNumber ?? 100) >= 100) w.uniformNumber = allocateFreeTeamJersey(career.players, w.teamId, w.id);
  }
}

function allocateFreeTeamJersey(players: Record<string, Player>, teamId: TeamId, excludePlayerId: string): number {
  const retired = new Set<number>(REAL_KBO_RETIRED_NUMBERS[teamId] ?? []);
  const used = new Set<number>();
  for (const pl of Object.values(players)) {
    if (
      pl.id !== excludePlayerId &&
      pl.teamId === teamId &&
      pl.rosterTier !== 'FA' &&
      pl.rosterTier !== '은퇴' &&
      pl.rosterTier !== '해외이적' &&
      pl.rosterTier !== '제외후보' &&
      typeof pl.uniformNumber === 'number'
    ) {
      used.add(pl.uniformNumber);
    }
  }
  for (let n = 60; n <= 98; n++) {
    if (!used.has(n) && !retired.has(n)) return n;
  }
  for (let n = 1; n <= 99; n++) {
    if (!used.has(n) && !retired.has(n)) return n;
  }
  return 98;
}

/**
 * 손아석 NC 복귀(1년 5,000만 원) 정정: 이전 패치가 두산 방출 자유계약으로 잘못 바꿔 둔 2027 시즌 세이브만 NC 2군으로 등록
 * - 아직 어느 구단과도 계약하지 않은 상태일 때만 1회 적용 (게임 안에서 이미 영입·은퇴·에디터 수정된 경우 유지)
 * - 정식선수 68명이 찬 경우: AI NC는 2군 최하위 국내 선수를 육성선수로 전환, 사용자 NC는 손아석을 육성선수로 등록
 */
function restoreSonAhSeopToNcInPlace(career: CareerSave): void {
  if (career.season !== 2027) return;
  const p = career.players['v15-0118'] ?? Object.values(career.players).find((x) => x.v18SourceId === 'v15-0118');
  if (
    !p ||
    p.name !== '손아석' ||
    p.rosterTier !== 'FA' ||
    p.formerTeamId !== '두산' ||
    p.releaseDate !== '2026-11-30' ||
    career.editorOriginals?.players?.[p.id]
  ) {
    return;
  }
  const official = Object.values(career.players).filter(
    (x) => x.teamId === 'NC' && (x.rosterTier === '1군' || x.rosterTier === '2군') && !isMilitaryServing(x.militaryStatus)
  );
  let tier: Player['rosterTier'] = '2군';
  if (official.length >= 68) {
    const lowest =
      career.playerTeamId === 'NC'
        ? undefined
        : official.filter((x) => x.rosterTier === '2군' && x.category === '국내').sort((a, b) => a.ability - b.ability)[0];
    if (lowest) {
      lowest.rosterTier = '육성';
      lowest.gameDayActive = false;
    } else {
      tier = '육성';
    }
  }
  p.teamId = 'NC';
  p.formerTeamId = undefined;
  p.rosterTier = tier;
  p.gameDayActive = false;
  p.releasedAfter2026 = undefined;
  p.releaseDate = undefined;
  p.releaseNote = undefined;
  p.uniformNumber = allocateFreeTeamJersey(career.players, 'NC', p.id);
  p.clubTenureSeasons = 1;
  p.salaryNegotiationStatus = '협상완료';
  p.contract = {
    ...p.contract,
    status: '확정',
    currency: 'KRW',
    years: 1,
    yearsRemaining: 1,
    annualSalary: 0.5,
    signingBonus: 0,
    totalValue: 0.5,
    startSeason: 2027,
    endSeason: 2027,
    isFAEligible: false,
    faGrade: null,
    note: 'NC 복귀 (1년 5,000만 원 · 2026-10-28 발표)',
  };
  p.careerTeamHistory = (p.careerTeamHistory ?? []).map((h) =>
    h.teamId === 'NC' && h.fromSeason === 2027 ? { ...h, toSeason: undefined } : h
  );
  if (career.faCompetition?.negotiations?.[p.id]) delete career.faCompetition.negotiations[p.id];
  if (Array.isArray(career.unclaimedFreeAgents)) {
    career.unclaimedFreeAgents = career.unclaimedFreeAgents.filter((u) => u.player.id !== p.id);
  }
}

/**
 * 실제 FA 계약 표(REAL_2027_CONFIRMED_FA_SIGNINGS) 일괄 반영 (불러올 때마다 실행 · 멱등)
 * - 표에 새 계약을 추가하기만 하면, 아직 FA로 남아 있는 개막 전 세이브에 자동 반영됩니다.
 * - 에디터로 수정한 선수, 이미 다른 구단과 계약한 선수, 개막 이후 세이브는 건드리지 않습니다.
 * - AI 구단은 영입 선수가 기존 주전보다 강하면 같은 포지션군(외야/내야·포수/지명) 최약체 주전 자리에 기용합니다.
 */
function applyPendingRealFaSigningsInPlace(career: CareerSave): string[] {
  if (career.season !== 2027 || career.gamesPlayed > 0) return [];
  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  const applied: string[] = [];
  for (const spec of REAL_2027_CONFIRMED_FA_SIGNINGS) {
    const p =
      career.players[spec.v18SourceId] ??
      Object.values(career.players).find((x) => x.v18SourceId === spec.v18SourceId);
    if (!p || p.rosterTier !== 'FA' || editorTouchedIds.has(p.id)) continue;
    applyReal2027ConfirmedFaSigningsToPlayersInPlace(career.players, [spec.name]);
    if (career.faCompetition?.negotiations?.[p.id]) delete career.faCompetition.negotiations[p.id];
    placeSignedPlayerInTeamOrdersInPlace(career, p, spec.toTeamId);
    applied.push(`${spec.name}→${spec.toTeamId}`);
  }
  if (applied.length > 0) reconcileAllTeamsLineupPositionsInPlace(career);
  return applied;
}
/**
 * 2027시즌 실제 공식 발표 비FA 다년계약 (소속 변경 없이 계약만 교체 · 계약금 없음)
 * - 표에 추가하면 신규 게임과 아직 개막 전인 기존 세이브에 자동 반영됩니다.
 */
const REAL_2027_CONFIRMED_NON_FA_EXTENSIONS: readonly {
  v18SourceId: string;
  name: string;
  teamId: TeamId;
  years: number;
  startSeason: number;
  endSeason: number;
  annualSalary: number;
  incentiveTotalBillion: number;
  totalValue: number;
  signedDate: string;
  note: string;
}[] = [
  {
    v18SourceId: '2026-HT-51',
    name: '전상훈',
    teamId: 'KIA',
    years: 4,
    startSeason: 2027,
    endSeason: 2030,
    annualSalary: 13,
    incentiveTotalBillion: 4,
    totalValue: 56,
    signedDate: '2026-12-07',
    note: 'KIA 비FA 다년계약 (4년 최대 56억 · 연봉 총 52억 / 옵션 4억 · 보장 52억)',
  },
  {
    v18SourceId: 'v15-0591',
    name: '하영문',
    teamId: '키움',
    years: 8,
    startSeason: 2027,
    endSeason: 2034,
    annualSalary: 10,
    incentiveTotalBillion: 0,
    totalValue: 80,
    signedDate: '2026-07-13',
    note: '키움 비FA 다년계약 (2027~2034 8년 최대 80억 · 연봉/옵션 구분 비공개라 연 10억 균등 적용)',
  },
  {
    v18SourceId: 'v15-0601',
    name: '서건찬',
    teamId: '키움',
    years: 2,
    startSeason: 2027,
    endSeason: 2028,
    annualSalary: 2.5,
    incentiveTotalBillion: 1,
    totalValue: 6,
    signedDate: '2026-05-20',
    note: '키움 다년계약 (2027~2028 2년 최대 6억 · 연봉 총 5억 / 옵션 1억)',
  },
  {
    v18SourceId: '2026-NC-7',
    name: '김주완',
    teamId: 'NC',
    years: 10,
    startSeason: 2027,
    endSeason: 2036,
    annualSalary: 25.2,
    incentiveTotalBillion: 58,
    totalValue: 310,
    signedDate: '2026-12-23',
    note: 'NC 비FA 다년계약 (2027~2036 10년 총액 310억 · 연봉 총 252억 / 옵션 58억 · 2027·2028 종료 후 APB 포스팅 도전 조항 포함)',
  },
  {
    // 2027시즌까지인 기존 FA 계약은 그대로 두고 2028시즌부터 발효
    v18SourceId: '2026-NC-37',
    name: '박건욱',
    teamId: 'NC',
    years: 4,
    startSeason: 2028,
    endSeason: 2031,
    annualSalary: 12.5,
    incentiveTotalBillion: 10,
    totalValue: 60,
    signedDate: '2026-12-29',
    note: 'NC 비FA 다년계약 (2028~2031 4년 총액 60억 · 연봉 총 50억 / 옵션 10억 · 2026-12-30 발표)',
  },
];

/**
 * 개별 선수 능력치 재평가 (저평가 보정) — 증분 방식으로 선수별 1회만 적용
 * - 신규 게임: 초기 능력치에 반영
 * - 기존 세이브: 어느 시즌이든 불러올 때 현재 능력치에 증분 1회 반영 (에디터로 수정한 선수 제외)
 */
const REAL_PLAYER_RATING_ADJUSTMENTS: readonly {
  id: string;
  playerId: string;
  name: string;
  abilityDelta: number;
  potentialDelta: number;
  reason: string;
}[] = [
  {
    id: 'adj-2026-12-gu-changmo',
    playerId: '2026-NC-59',
    name: '구창준',
    abilityDelta: 5,
    potentialDelta: 4,
    // 2020 ERA 1.74·2022 ERA 2.10 등 건강 시즌 리그 정상급 좌완 선발 — 내구성(유리몸)은 그대로 유지
    reason: '건강 시즌 리그 정상급 좌완 선발 성적 반영 재평가',
  },
];

function applyRealPlayerRatingAdjustmentsInPlace(
  players: Record<string, Player>,
  editorTouchedIds?: ReadonlySet<string>
): string[] {
  const applied: string[] = [];
  const bump = (v: number | undefined, d: number) => (typeof v === 'number' ? Math.min(99, Math.max(1, v + d)) : v);
  for (const spec of REAL_PLAYER_RATING_ADJUSTMENTS) {
    const p =
      players[spec.playerId] ??
      Object.values(players).find((x) => x.v18SourceId === spec.playerId || x.kboOfficialId === spec.playerId);
    if (!p || p.name !== spec.name || editorTouchedIds?.has(p.id)) continue;
    if (p.ratingAdjustmentIds?.includes(spec.id)) continue;
    const prevOvr = p.ability;
    const prevPot = p.potential;
    p.ability = Math.min(99, p.ability + spec.abilityDelta);
    p.potential = Math.min(99, Math.max(p.ability, p.potential + spec.potentialDelta));
    // 원본 DB 객체를 공유하는 경우가 있어 수정 전 복사 (새 게임을 만들 때마다 증분이 누적되던 문제 방지)
    if (p.v18Ratings) {
      p.v18Ratings = {
        ...p.v18Ratings,
        batting: p.v18Ratings.batting ? structuredClone(p.v18Ratings.batting) : p.v18Ratings.batting,
        pitching: p.v18Ratings.pitching ? structuredClone(p.v18Ratings.pitching) : p.v18Ratings.pitching,
      };
    }
    if (p.ootpRatings) p.ootpRatings = structuredClone(p.ootpRatings);
    if (p.v18Evaluation) p.v18Evaluation = structuredClone(p.v18Evaluation);
    const pit = p.v18Ratings?.pitching as Record<string, number> | null | undefined;
    if (pit) {
      for (const k of ['stuff', 'control', 'hr_prevention', 'run_prevention', 'traffic_control', 'clutch']) {
        if (typeof pit[k] === 'number') pit[k] = bump(pit[k], spec.abilityDelta - 1) as number;
      }
      pit.overall_pitching = p.ability;
    }
    if (p.v18Ratings) {
      p.v18Ratings.overall = p.ability;
      p.v18Ratings.potential = p.potential;
    }
    const op = p.ootpRatings?.pitching as Record<string, unknown> | null | undefined;
    if (op) {
      for (const k of ['stuff', 'movement', 'control', 'hrPrevent', 'hitPrevent', 'vsLHB', 'vsRHB']) {
        const r = op[k] as { cur: number; pot: number } | undefined;
        if (r && typeof r.cur === 'number') {
          r.cur = bump(r.cur, spec.abilityDelta - 1) as number;
          r.pot = Math.max(r.cur, bump(r.pot, spec.potentialDelta - 1) as number);
        }
      }
    }
    if (p.v18Evaluation) {
      p.v18Evaluation.ovr = p.ability;
      p.v18Evaluation.pot = p.potential;
    }
    p.rebalanceMeta = {
      prevOvr,
      prevPot,
      newOvr: p.ability,
      newPot: p.potential,
      ovrDelta: p.ability - prevOvr,
      potDelta: p.potential - prevPot,
      tier: spec.id,
      reason: spec.reason,
    };
    p.ratingAdjustmentIds = [...(p.ratingAdjustmentIds ?? []), spec.id];
    applied.push(spec.name);
  }
  return applied;
}

function applyReal2027NonFaExtensionsToPlayersInPlace(  players: Record<string, Player>,
  editorTouchedIds?: ReadonlySet<string>
): string[] {
  const applied: string[] = [];
  for (const spec of REAL_2027_CONFIRMED_NON_FA_EXTENSIONS) {
    const p =
      players[spec.v18SourceId] ??
      Object.values(players).find((x) => x.v18SourceId === spec.v18SourceId);
    if (!p || p.teamId !== spec.teamId || editorTouchedIds?.has(p.id)) continue;
    if (p.contract?.note === spec.note) continue;
    // 사용자가 이미 직접 다년계약을 맺은 경우(종료 시즌이 더 길거나 예약 연장 존재) 덮어쓰지 않음
    if ((p.contract?.endSeason ?? 0) >= spec.endSeason || p.contract?.pendingExtension) continue;
    if (spec.startSeason > 2027) {
      // 기존 계약이 끝난 다음 해부터 발효되는 연장: 당해 계약은 유지하고 예약 연장으로 저장
      if (p.contract?.status !== '확정' || p.contract.endSeason !== spec.startSeason - 1) continue;
      p.contract = {
        ...p.contract,
        pendingExtension: {
          years: spec.years,
          annualSalary: spec.annualSalary,
          signingBonus: 0,
          incentiveTotalBillion: spec.incentiveTotalBillion,
          incentiveBonusBillion: Number((spec.incentiveTotalBillion / spec.years).toFixed(2)),
          totalValue: spec.totalValue,
          startSeason: spec.startSeason,
          endSeason: spec.endSeason,
          signedSeason: 2026,
          signedDate: spec.signedDate,
          note: spec.note,
        },
      };
      p.franchiseLongTermSigned = true;
      applied.push(spec.name);
      continue;
    }
    p.contract = {
      ...(p.contract ?? {}),
      status: '확정',
      currency: 'KRW',
      years: spec.years,
      yearsRemaining: spec.years,
      annualSalary: spec.annualSalary,
      signingBonus: 0,
      totalValue: spec.totalValue,
      startSeason: spec.startSeason,
      endSeason: spec.endSeason,
      isFAEligible: false,
      faGrade: null,
      optionType: '없음',
      optionYearSalary: undefined,
      incentiveTotalBillion: spec.incentiveTotalBillion,
      incentiveBonusBillion: Number((spec.incentiveTotalBillion / spec.years).toFixed(2)),
      incentivePaid: false,
      optionBonusPaidBillion: 0,
      note: spec.note,
      pendingExtension: undefined,
    };
    p.franchiseLongTermSigned = true;
    p.salaryNegotiationStatus = '협상완료';
    p.demandedSalaryBillion = undefined;
    applied.push(spec.name);
  }
  return applied;
}
function applyReal2027ConfirmedFaSigningsToPlayersInPlace(players: Record<string, Player>, onlyNames?: readonly string[]): void {
  for (const spec of REAL_2027_CONFIRMED_FA_SIGNINGS) {
    if (onlyNames && !onlyNames.includes(spec.name)) continue;
    const p =
      players[spec.v18SourceId] ??
      Object.values(players).find(
        (x) =>
          (x.v18SourceId === spec.v18SourceId || x.name === spec.name) &&
          x.category === '국내' &&
          x.rosterTier !== '은퇴'
      );
    if (!p) continue;

    // 기존 동일 구단 등번호 충돌 선수 자동 재배정 (예: 삼성 #18 정민승, SSG #5 김민종(2004))
    for (const other of Object.values(players)) {
      if (
        other.id !== p.id &&
        other.teamId === spec.toTeamId &&
        other.rosterTier !== 'FA' &&
        other.rosterTier !== '은퇴' &&
        other.rosterTier !== '해외이적' &&
        other.rosterTier !== '제외후보' &&
        other.uniformNumber === spec.preferredUniformNumber
      ) {
        other.uniformNumber = allocateFreeTeamJersey(players, spec.toTeamId, other.id);
      }
    }

    const isTransfer = spec.fromTeamId !== spec.toTeamId;
    p.teamId = spec.toTeamId;
    p.formerTeamId = undefined;
    p.rosterTier = '1군';
    p.gameDayActive = true;
    p.uniformNumber = spec.preferredUniformNumber;
    p.faApproved2027Grade = undefined;
    p.signedAsFaSeason = 2027;
    p.salaryNegotiationStatus = '협상완료';
    p.contract = {
      status: '확정',
      currency: 'KRW',
      years: spec.years,
      yearsRemaining: spec.years,
      annualSalary: spec.annualSalary,
      signingBonus: spec.signingBonus,
      incentiveTotalBillion: spec.incentiveTotalBillion,
      incentiveBonusBillion: Number((spec.incentiveTotalBillion / Math.max(1, spec.years)).toFixed(2)),
      totalValue: spec.totalValue,
      startSeason: spec.startSeason,
      endSeason: spec.endSeason,
      isFAEligible: false,
      faGrade: null,
      note: spec.note,
    };

    if (isTransfer) {
      p.isOneClubMan = false;
      p.clubTenureSeasons = 1;
      const prevHist = (p.careerTeamHistory ?? []).map((h) =>
        h.teamId === spec.fromTeamId && !h.toSeason ? { ...h, toSeason: 2026 } : { ...h }
      );
      if (!prevHist.some((h) => h.teamId === spec.toTeamId && h.fromSeason === 2027)) {
        prevHist.push({
          teamLabel: KBO_TEAMS[spec.toTeamId].name,
          teamId: spec.toTeamId,
          league: 'KBO',
          fromSeason: 2027,
          note: spec.note,
        });
      }
      p.careerTeamHistory = prevHist;
    } else {
      // 원소속 재계약: 다른 KBO 구단 경력이 있으면(김태국·전병욱 등) 원클럽맨으로 바꾸지 않음
      const playedElsewhere = (p.careerTeamHistory ?? []).some(
        (h) => h.league === 'KBO' && h.teamId && h.teamId !== spec.toTeamId
      );
      p.isOneClubMan = !playedElsewhere;
      p.careerTeamHistory = (p.careerTeamHistory ?? []).map((h) =>
        h.teamId === spec.toTeamId && !h.toSeason ? { ...h, note: spec.note } : { ...h }
      );
    }
  }
}

export function getKboMinSalaryBillion(season: number): number {
  return season >= 2027 ? KBO_2027_MIN_SALARY_BILLION : KBO_2026_MIN_SALARY_BILLION;
}

interface RawV18Player {
  id: string;
  name: string;
  team: string;
  position: string;
  primary_position?: string;
  pitch_role?: Player['pitchRole'];
  secondary_positions?: string[];
  position_proficiency?: Record<string, number>;
  jersey: string | null;
  level_2026: number | null;
  status: string;
  fa_approved_2027: boolean;
  fa_grade_2027?: 'A' | 'B' | 'C' | null;
  kbo_player_id?: string | null;
  career_by_year?: V18SeasonStatRecord[];
  futures_2026?: {
    season: number;
    kind: 'batting' | 'pitching' | string;
    team?: string;
    source?: string;
    scope?: string;
    values: Record<string, number>;
  } | null;
  foreign_meta_2026?: {
    nationality: string | null;
    salary_usd: number | null;
    signing_bonus_usd: number | null;
    entry_history: number | null;
  } | null;
  foreign_slot: string | null;
  draft_round: number | null;
  draft_pick: number | null;
  draft_year?: number | null;
  draft_method?: string | null;
  draft_rank_label?: string | null;
  debut_year?: number | null;
  school?: string | null;
  birth_date: string | null;
  bats: string | null;
  throws: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  salary_krw: number | null;
  contract_end_year: number | null;
  previous_league_club?: string | null;
  published_contract?: {
    start_year: number | null;
    end_year: number | null;
    source?: string;
  } | null;
  fa_notice_2027?: {
    qualification: string | null;
    recognized_years: number | null;
    grade: 'A' | 'B' | 'C' | null;
    approval_status: string | null;
    source?: string;
  } | null;
  retired_after_2026?: boolean;
  retired_date?: string;
  retired_note?: string;
  released_after_2026?: boolean;
  release_date?: string;
  release_note?: string;
  fa_signed_2027?: {
    years: number;
    totalBillion: number;
    annualBillion: number;
    signingBonusBillion: number;
    endYear: number;
    signedDate: string;
    note: string;
    source?: string;
  } | null;
  verified_team_history?: PlayerTeamHistoryEntry[];
  verified_one_club_man?: boolean;
  verified_club_tenure_2027?: number;
  military_verified?: {
    status: MilitaryStatus;
    note?: string;
    enlist_date?: string;
    discharge_date?: string;
    enlisted_season?: number;
    return_season?: number;
    return_round?: number;
    source?: string;
  } | null;
  game_ratings: {
    overall: number;
    potential: number;
    batting: Player['v18Ratings'] extends infer R
      ? R extends { batting: infer B }
        ? B
        : never
      : never;
    pitching: Player['v18Ratings'] extends infer R
      ? R extends { pitching: infer P }
        ? P
        : never
      : never;
    fitness?: number;
    morale?: number;
  };
  evaluation_v18: V18EvaluationMeta;
  rebalance_v19?: {
    prev_ovr: number;
    prev_pot: number;
    new_ovr: number;
    new_pot: number;
    ovr_delta: number;
    pot_delta: number;
    tier: string;
    reason: string;
  };
  rebalance_v27?: {
    prev_ovr: number;
    prev_pot: number;
    new_ovr: number;
    new_pot: number;
    ovr_delta: number;
    pot_delta: number;
    tier: string;
    bounce_back_eligible?: boolean;
    reason: string;
  };
}

interface RawV18Dataset {
  version: string;
  verifiedAt?: string;
  generatedFrom: string;
  playerCount: number;
  officialRosterCount: number;
  draftCandidates2027: number;
  kboOfficialIdCount?: number;
  playersWithCareerHistory?: number;
  totalCareerSeasonRows?: number;
  verifiedFutures2026Count?: number;
  players: RawV18Player[];
}

const V18_DATA = rawV18Dataset as unknown as RawV18Dataset;

const V18_TEAM_MAP: Record<string, TeamId> = {
  LG: 'LG',
  HH: '한화',
  SSG: 'SSG',
  SS: '삼성',
  NC: 'NC',
  KT: 'KT',
  LT: '롯데',
  HT: 'KIA',
  OB: '두산',
  WO: '키움',
};

export function parseIpToOuts(ipStr?: string): number {
  if (!ipStr) return 0;
  const trimmed = ipStr.trim();
  const fracMatch = trimmed.match(/^(\d+)\s+(\d)\/3$/);
  if (fracMatch) {
    return Number(fracMatch[1]) * 3 + Number(fracMatch[2]);
  }
  const fracOnly = trimmed.match(/^(\d)\/3$/);
  if (fracOnly) {
    return Number(fracOnly[1]);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return 0;
  const whole = Math.floor(num);
  const rem = Math.round((num - whole) * 10);
  if (rem === 1 || rem === 2) return whole * 3 + rem;
  return Math.round(num * 3);
}

function inferDrafted2027UnverifiedBirthYear(raw: RawV18Player): number {
  const school = raw.school ?? '';
  // 4년제 대학 졸업 예정자 (2004년생 기준)
  if (/(연세대|고려대|성균관대|한양대|동국대|경희대|중앙대|건국대|단국대|인하대|홍익대|원광대|동의대|영남대)/.test(school)) {
    return 2004;
  }
  // 2년제 전문대 졸업 예정자 (2006년생 기준)
  if (/(과학기술대|동의과학대|동원과학기술대|강릉영동대|김포대|여주대|동강대|수성대)/.test(school)) {
    return 2006;
  }
  // 고교 졸업 예정자 (2008년생 기준)
  return 2008;
}

function computeAgeFor2027(
  raw: RawV18Player,
  referenceIsoDate: string = '2027-01-01'
): { age: number; birthYear: number; birthDate: string | null } {
  // 1) 공식 확인된 생년월일(YYYY-MM-DD)이 있으면 게임 시작 날짜(2027-01-01) 기준 정확한 만 나이 산출
  if (raw.birth_date && parseIsoDate(raw.birth_date)) {
    const by = Number(raw.birth_date.slice(0, 4));
    const exactAge = calculateKoreanFullAge(raw.birth_date, referenceIsoDate);
    if (exactAge !== null) {
      return { age: exactAge, birthYear: by, birthDate: raw.birth_date };
    }
  }
  // 2) 미확인 2027 실제 신인: 생년월일은 임의 생성하지 않고 null('미확인') 유지, 학제 기반 출생연도만 참고
  if (raw.status === 'drafted_2027') {
    const by = inferDrafted2027UnverifiedBirthYear(raw);
    return { age: Math.max(18, 2027 - by), birthYear: by, birthDate: null };
  }
  // 3) 기타 미확인 케이스도 임의 생년월일 생성 금지 (null 유지)
  const evalAge = raw.evaluation_v18?.age_used;
  if (typeof evalAge === 'number' && Number.isFinite(evalAge) && evalAge >= 18 && evalAge <= 46) {
    const age2027 = Math.min(45, Math.max(19, Math.round(evalAge) + 1));
    return { age: age2027, birthYear: 2027 - age2027, birthDate: null };
  }
  const est = raw.level_2026 === 1 ? 27 : 23;
  return { age: est, birthYear: 2027 - est, birthDate: null };
}

function computeRecent3YrScore(
  records: V18SeasonStatRecord[],
  role: '투수' | '타자',
  fallbackOvr: number
): number {
  if (!records || records.length === 0) return Math.max(30, Math.min(95, fallbackOvr));
  const weights: Record<number, number> = { 2026: 0.5, 2025: 0.32, 2024: 0.18 };
  let totalW = 0;
  let weightedSum = 0;
  for (const r of records) {
    const w = weights[r.season] ?? 0.12;
    let sScore = fallbackOvr;
    if (role === '타자') {
      const avg = typeof r.AVG === 'number' && Number.isFinite(r.AVG) ? r.AVG : 0.255;
      const ops =
        typeof r.OPS === 'number' && Number.isFinite(r.OPS)
          ? r.OPS
          : avg * 2.65 + ((r.HR ?? 0) / Math.max(40, r.PA ?? 150)) * 2.2;
      const pa = r.PA ?? r.AB ?? 0;
      const exposureFactor = Math.min(1, Math.max(0.35, pa / 350));
      sScore = Math.round(
        Math.max(38, Math.min(98, 52 + (ops - 0.72) * 115 + (avg - 0.265) * 85)) *
          (0.65 + 0.35 * exposureFactor)
      );
    } else {
      const era = typeof r.ERA === 'number' && Number.isFinite(r.ERA) ? r.ERA : 4.65;
      const whip = typeof r.WHIP === 'number' && Number.isFinite(r.WHIP) ? r.WHIP : 1.42;
      const outs = parseIpToOuts(r.IP);
      const exposureFactor = Math.min(1, Math.max(0.35, outs / 180));
      sScore = Math.round(
        Math.max(38, Math.min(98, 72 + (4.4 - era) * 9.5 + (1.38 - whip) * 22)) *
          (0.65 + 0.35 * exposureFactor)
      );
    }
    weightedSum += sScore * w;
    totalW += w;
  }
  if (totalW <= 0) return Math.max(30, Math.min(95, fallbackOvr));
  return Math.max(35, Math.min(98, Math.round(weightedSum / totalW)));
}

function buildHistoricalCareerStats(
  records: V18SeasonStatRecord[],
  role: '투수' | '타자'
): CareerBatterStats | CareerPitcherStats | undefined {
  if (!records || records.length === 0) return undefined;
  const distinctSeasonCount = new Set(records.map((r) => r.season)).size;
  if (role === '타자') {
    const agg: CareerBatterStats = {
      seasons: distinctSeasonCount,
      G: 0,
      PA: 0,
      AB: 0,
      H: 0,
      HR: 0,
      RBI: 0,
      R: 0,
      BB: 0,
      SB: 0,
    };
    for (const r of records) {
      agg.G += r.G ?? 0;
      agg.PA = (agg.PA ?? 0) + (r.PA ?? (r.AB ?? 0) + (r.BB ?? 0));
      agg.AB += r.AB ?? 0;
      agg.H += r.H ?? 0;
      agg.HR += r.HR ?? 0;
      agg.RBI += r.RBI ?? 0;
      agg.R += r.R ?? 0;
      agg.BB += r.BB ?? 0;
      agg.SB += r.SB ?? 0;
    }
    return agg;
  }
  const agg: CareerPitcherStats = {
    seasons: distinctSeasonCount,
    G: 0,
    outs: 0,
    W: 0,
    L: 0,
    SV: 0,
    HLD: 0,
    SO: 0,
    ER: 0,
    BB: 0,
    H: 0,
  };
  for (const r of records) {
    agg.G += r.G ?? 0;
    agg.outs += parseIpToOuts(r.IP);
    agg.W += r.W ?? 0;
    agg.L += r.L ?? 0;
    agg.SV += r.SV ?? 0;
    agg.HLD += r.HLD ?? 0;
    agg.SO += r.SO ?? 0;
    agg.ER += r.ER ?? 0;
    agg.BB += r.BB ?? 0;
    agg.H += r.H ?? 0;
  }
  return agg;
}

/**
 * 2027 실존 포지션 교정 및 전담 지명타자(DH) 포지션 매핑
 * - 힐리어도(KT): 외야수(LF 주포지션 · CF/RF 멀티, 1B 보조)
 * - 강백후(한화), 최형욱(삼성), 김현서(KT), 김재우(SSG), 전준욱(롯데): 전담 지명타자(DH) 주포지션
 */
const REAL_KBO_2027_POSITION_OVERRIDES: Record<
  string,
  {
    position: Position;
    secondaryPositions: Position[];
    positionProficiency: Partial<Record<Position, number>>;
  }
> = {
  'KT::힐리어도': {
    position: 'LF',
    secondaryPositions: ['CF', 'RF', '1B'],
    positionProficiency: { LF: 88, CF: 84, RF: 84, '1B': 64, DH: 88 },
  },
  '한화::강백후': {
    position: 'DH',
    secondaryPositions: ['1B', 'RF', 'C'],
    positionProficiency: { DH: 96, '1B': 72, RF: 68, C: 60 },
  },
  '삼성::최형욱': {
    position: 'DH',
    secondaryPositions: ['LF'],
    positionProficiency: { DH: 97, LF: 68, '1B': 52 },
  },
  'KT::김현서': {
    position: 'DH',
    secondaryPositions: ['LF', '1B'],
    positionProficiency: { DH: 95, LF: 72, '1B': 68 },
  },
  'SSG::김재우': {
    position: 'DH',
    secondaryPositions: ['LF', '1B'],
    positionProficiency: { DH: 95, LF: 68, '1B': 60 },
  },
  '롯데::전준욱': {
    position: 'DH',
    secondaryPositions: ['LF', '1B'],
    positionProficiency: { DH: 94, LF: 72, '1B': 66 },
  },
  'KIA::정현찬': {
    position: 'SS',
    secondaryPositions: ['2B', '3B'],
    positionProficiency: { SS: 84, '2B': 82, '3B': 78, '1B': 30, DH: 82 },
  },
  'KIA::김호훈': {
    position: 'CF',
    secondaryPositions: ['LF', 'RF'],
    positionProficiency: { CF: 96, LF: 88, RF: 86, DH: 84 },
  },
  'KIA::박재훈': {
    position: 'CF',
    secondaryPositions: ['LF', 'RF'],
    positionProficiency: { CF: 86, LF: 80, RF: 78, DH: 86 },
  },
  '두산::양의진': {
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 94, '1B': 38, DH: 88 },
  },
  '삼성::강민후': {
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 93, '1B': 38, DH: 88 },
  },
};

function findVerifiedPositionOverride(teamId: TeamId, name: string) {
  const clean = name.replace(/\s+/g, '');
  return (
    REAL_KBO_2027_POSITION_OVERRIDES[`${teamId}::${clean}`] ??
    REAL_KBO_2027_POSITION_OVERRIDES[`${teamId}::${name}`] ??
    (clean === '힐리어도' || clean === '하그웰스오캄이크'
      ? REAL_KBO_2027_POSITION_OVERRIDES['KT::힐리어도']
      : clean === '강백후'
      ? REAL_KBO_2027_POSITION_OVERRIDES['한화::강백후']
      : clean === '최형욱'
      ? REAL_KBO_2027_POSITION_OVERRIDES['삼성::최형욱']
      : clean === '김재우'
      ? REAL_KBO_2027_POSITION_OVERRIDES['SSG::김재우']
      : clean === '전준욱'
      ? REAL_KBO_2027_POSITION_OVERRIDES['롯데::전준욱']
      : undefined)
  );
}

function inferConcretePosition(
  raw: RawV18Player,
  teamId: TeamId,
  ifCounter: number,
  ofCounter: number
): {
  role: '투수' | '타자';
  position: Position;
  secondaryPositions?: Position[];
  positionProficiency?: Partial<Record<Position, number>>;
} {
  const posRaw = (raw.position || '').toUpperCase();
  const explicitPrimary = raw.primary_position as Position | undefined;
  const cleanName = /^[가-힣\s]+$/.test(raw.name) ? raw.name.replace(/\s+/g, '') : raw.name;

  if (posRaw === 'P' || explicitPrimary === 'SP' || explicitPrimary === 'RP' || explicitPrimary === 'CL') {
    return { role: '투수', position: explicitPrimary === 'RP' || explicitPrimary === 'CL' ? explicitPrimary : 'SP' };
  }

  const verifiedOverride = findVerifiedPositionOverride(teamId, cleanName);
  if (verifiedOverride) {
    return {
      role: '타자',
      position: verifiedOverride.position,
      secondaryPositions: [...verifiedOverride.secondaryPositions],
      positionProficiency: { ...verifiedOverride.positionProficiency },
    };
  }

  const validSec = Array.isArray(raw.secondary_positions)
    ? (raw.secondary_positions.filter((sp): sp is Position =>
        ALL_FIELD_POSITIONS.includes(sp as Position)
      ) as Position[])
    : undefined;
  const explicitProf = raw.position_proficiency
    ? ({ ...raw.position_proficiency } as Partial<Record<Position, number>>)
    : undefined;

  if (posRaw === 'TWP') {
    // 투타겸업(TWP): 투구/타격 양면 능력치와 야수 보조 포지션을 모두 유지하면서 주 역할 결정
    const off = raw.game_ratings?.batting?.overall_offense ?? 0;
    const pit = raw.game_ratings?.pitching?.overall_pitching ?? 0;
    const fielderPrimary: Position =
      explicitPrimary && (ALL_FIELD_POSITIONS.includes(explicitPrimary) || explicitPrimary === 'DH')
        ? explicitPrimary
        : 'RF';
    const fielderSec = Array.from(
      new Set<Position>([
        fielderPrimary,
        ...(validSec ?? (['LF', '1B'] as Position[])),
      ])
    );
    if (pit >= off) {
      return {
        role: '투수',
        position: 'SP',
        secondaryPositions: fielderSec,
        positionProficiency: explicitProf,
      };
    }
    return {
      role: '타자',
      position: fielderPrimary,
      secondaryPositions: validSec?.filter((sp) => sp !== fielderPrimary) ?? ['LF', '1B'],
      positionProficiency: explicitProf,
    };
  }

  if (explicitPrimary && (ALL_FIELD_POSITIONS.includes(explicitPrimary) || explicitPrimary === 'DH')) {
    return {
      role: '타자',
      position: explicitPrimary,
      secondaryPositions: validSec?.filter((sp) => sp !== explicitPrimary),
      positionProficiency: explicitProf,
    };
  }
  if (posRaw === 'C') {
    return { role: '타자', position: 'C', secondaryPositions: validSec, positionProficiency: explicitProf };
  }
  const teamPosMap = REAL_KBO_HITTER_POSITIONS[teamId];
  const known = teamPosMap?.[cleanName]?.position ?? teamPosMap?.[raw.name]?.position;
  if (known) {
    return { role: '타자', position: known, secondaryPositions: validSec, positionProficiency: explicitProf };
  }
  if (posRaw === 'IF') {
    const cycle: Position[] = ['SS', '3B', '2B', '1B'];
    return { role: '타자', position: cycle[ifCounter % cycle.length], secondaryPositions: validSec, positionProficiency: explicitProf };
  }
  if (posRaw === 'OF') {
    const cycle: Position[] = ['CF', 'RF', 'LF'];
    return { role: '타자', position: cycle[ofCounter % cycle.length], secondaryPositions: validSec, positionProficiency: explicitProf };
  }
  return { role: '타자', position: 'DH', secondaryPositions: validSec, positionProficiency: explicitProf };
}

function estimateDomesticSalaryBillion(raw: RawV18Player, ovr: number, age: number): number {
  if (typeof raw.salary_krw === 'number' && Number.isFinite(raw.salary_krw) && raw.salary_krw > 0) {
    return Math.max(
      KBO_2027_MIN_SALARY_BILLION,
      Math.round((raw.salary_krw / 1e8) * 100) / 100
    );
  }
  if (raw.status === 'drafted_2027') return KBO_2027_MIN_SALARY_BILLION;
  if (ovr >= 84) return Math.round((8.5 + (ovr - 84) * 1.4) * 10) / 10;
  if (ovr >= 78) return Math.round((4.0 + (ovr - 78) * 0.7) * 10) / 10;
  if (ovr >= 72) return Math.round((1.8 + (ovr - 72) * 0.35) * 10) / 10;
  if (ovr >= 65) return Math.round((0.8 + (ovr - 65) * 0.14) * 100) / 100;
  if (age >= 27) return 0.55;
  return KBO_2027_MIN_SALARY_BILLION;
}

function assignForeignAdaptationProfile(ovr: number, seedHash: number): Player['foreignAdaptationProfile'] {
  const roll = Math.abs(seedHash) % 100;
  if (ovr >= 76 && roll < 38) return '빠른적응';
  if (roll < 72) return '표준';
  if (roll < 90) return '기복';
  return '적응난항';
}

function hashStr(s: string): number {
  const h = legacyFnv(s);
  return h >>> 0;
}

/**
 * 전체 선수단의 OVR <= POT 불변식 및 ID 유일성 보장.
 * v18 데이터 적용, 성장/노쇠화, 세이브 로드 등 모든 시점에서 안전하게 호출 가능.
 */
export function enforceOvrPotInvariantInPlace(players: Record<string, Player>): void {
  for (const p of Object.values(players)) {
    if (!Number.isFinite(p.ability)) p.ability = 50;
    if (!Number.isFinite(p.potential)) p.potential = p.ability;
    p.potential = Math.max(1, Math.min(99, Math.round(p.potential)));
    p.ability = Math.max(1, Math.min(p.potential, Math.round(p.ability)));
    if (p.v18Ratings) {
      p.v18Ratings.potential = Math.max(p.v18Ratings.overall, Math.min(99, p.v18Ratings.potential));
      p.v18Ratings.overall = Math.min(p.v18Ratings.overall, p.v18Ratings.potential);
    }
    ensurePlayerOotpRatingsInPlace(p);
  }
}

const V18_BY_SOURCE_ID: Map<string, RawV18Player> = new Map(
  V18_DATA.players.map((p) => [String(p.id).trim(), p])
);

/**
 * v18 DB에서 2024~2026 최근 3년치만 수록되었거나(이적/특수 이력) 과거 1군 기록이 일부 누락된
 * 실존 베테랑·군필 선수의 2027시즌 개막 전(2026 종료 기준) 실제 KBO 1군 인정 연차 보정 테이블
 */
const VERIFIED_2027_SERVICE_YEARS_BY_KEY: Record<string, number> = {
  'LG::이민후': 4, // 2020 입단, 2020~2022 1군 + 2023 부상 + 2024~2025 사회복무요원 + 2026 복귀
  'LG::이재완': 5, // 2018 입단, 2020~2023 1군 + 2024~2025 상무 + 2026 복귀
  'LG::최지무': 6, // 최채훈 개명, 2018 대졸 입단, 상무 군필
  'LG::김민민': 9, // 2014 대졸 입단 포수, 군필
  'LG::장시훈': 15, // 2007 입단 베테랑 투수
  'LG::김정윤': 2, // 2017 입단, 주로 2군
  '한화::강백후': 9, // 2018 입단, 2018~2026 9시즌
  '한화::정이환': 1, // 2019 입단, 주로 2군
  'SSG::김재우': 15, // 2008 입단, 2016~2026 주전 포함
  'SSG::최진': 22, // 2005 입단, 2005~2026 22시즌
  '삼성::최형욱': 20, // 2002 입단, 2008~2026 주전 + 2002/2004
  '삼성::김태환(투)': 11, // 2012 입단, 2015~2026 1군
  '삼성::이승환(우)': 12, // 2010 입단, 2015~2026 1군
  '삼성::이승환(좌)': 6, // 2021 입단, 2021~2026 1군 6시즌
  '삼성::김태환(타)': 5, // 2015 입단, 1군 백업/2군
  'KT::한승현': 12, // 2011 입단, 군필
  'KT::김현서': 19, // 2006 입단, KBO 2006~2015(10) + 2018~2026(9)
  'KT::최원진': 9, // 2016 입단, 상무(2022~2023) 제외 9시즌
  'KIA::이태준': 13, // 2010 입단, 2012~2026 1군
  '롯데::김영진': 2, // 1999년생, 주로 2군/군필
  '키움::장재용': 4, // 2021 입단, 부상/투타전향
  '키움::이주훈': 4, // 2020 입단, 군필 후 2023~2026 1군
  // 2027~2030 조기 FA 방지 — 군복무·수술·부상·해외복귀·포지션전향 실존 등록일수 검증 보정
  'LG::고우식': 4, // 2026 하반기 MLB/MiLB 복귀 — KBO 규정상 복귀 후 4정규시즌(2030 시즌 종료 후 FA)
  '두산::곽범': 6, // 2019~2020 수술 결장·국가대표 보상 반영 — 2027(7, 포스팅)·2028 시즌 종료 후 FA
  '롯데::한동휘': 6, // 2018~2019 부분 합산 + 2020~2023·2026 (2024~2025 상무) — 2028 시즌 종료 후 FA
  'NC::류진우': 6, // 2021~2026 — 2028 시즌 종료 후 FA
  'NC::신민현': 6, // 2020~2026 — 2028 시즌 종료 후 FA
  'NC::김영균': 6, // 2026 부상·수술 등록일수 부족으로 1년 순연 — 2028 시즌 종료 후 FA
  '두산::강승후': 7, // 2027 FA 공시 제외 — 2027 시즌 종료 후 FA
  '키움::이형중': 7, // 2027 FA 공시 제외 — 2027 시즌 종료 후 FA
  '롯데::나균완': 6, // 포수 시절 + 2020 투수전향·2024 공백 — 2028 시즌 종료 후 FA
  '키움::안우준': 6, // 2024~2025 사회복무요원 — 2027(7, 포스팅)·2028 시즌 종료 후 FA
  'KT::소형진': 5, // 2023~2024 토미존 수술 결장 — 2029 시즌 종료 후 FA
  'KIA::김도용': 4, // 2022 입단·2025 부상 결장 — 2030 시즌 종료 후 FA
  'LG::손주용': 3, // 2024~2026 풀타임 3시즌 — 2031 시즌 종료 후 FA
};

/**
 * 2027시즌 개막 전(2027-01-01, 2026시즌 완료 기준) 실제 KBO 1군 인정 연차(serviceYears)를 산출합니다.
 * - 기존 clubTenureSeasons(구단 근속 +1 포함) 오용으로 발생하던 25세 8년차·26세 9년차·이적 베테랑 저연차 오류를 근본 해결
 * - 2027 신인 = 0년, 외국인/아시아쿼터 = 실제 KBO 1군 완료 시즌 수
 * - 국내 선수 = career_by_year 1군 출장량 기반 KBO 145일 인정 연차 환산 + 입단연도/생년월일 물리 상한 준수
 */
export function computeRealisticServiceTime2027(
  raw: RawV18Player,
  teamId: TeamId,
  role: '투수' | '타자',
  birthYear: number,
  birthDate: string | null,
  historicalSeasons: V18SeasonStatRecord[]
): { serviceYears: number; registrationDays: number } {
  const isDrafted2027 = raw.status === 'drafted_2027' || raw.draft_year === 2027;
  if (isDrafted2027) return { serviceYears: 0, registrationDays: 0 };

  // 외국인 / 아시아쿼터: 실제 KBO 1군 완료 시즌 수 (<= 2026)
  if (raw.foreign_slot) {
    const kboSeasons = new Set(
      historicalSeasons
        .filter((r) => typeof r.season === 'number' && r.season >= 2000 && r.season <= 2026)
        .map((r) => r.season)
    );
    return {
      serviceYears: kboSeasons.size,
      registrationDays: kboSeasons.size * KBO_REGISTRATION_DAYS_PER_SEASON,
    };
  }

  // 물리적·규정상 가능한 최대 완료 시즌 상한 (2027-01-01 기준)
  const birthMonth =
    birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? Number(birthDate.slice(5, 7)) : 6;
  const isEarlyBorn = birthMonth <= 2; // 빠른 년생 조기입학 허용
  const maxByBirthStrict = Math.max(0, 2027 - (birthYear + (isEarlyBorn ? 18 : 19)));
  const maxByBirthLoose = Math.max(0, 2027 - (birthYear + 18));

  const realDraftInfo = REAL_PLAYER_DRAFT_INFO[raw.name];
  const safeRealDraftYear =
    realDraftInfo?.draftYear && realDraftInfo.draftYear >= birthYear + 17
      ? realDraftInfo.draftYear
      : undefined;
  const effDraftYear = raw.draft_year ?? safeRealDraftYear;

  const hardMax =
    typeof effDraftYear === 'number' && effDraftYear >= 1995 && effDraftYear <= 2027
      ? Math.min(maxByBirthLoose, Math.max(0, 2027 - effDraftYear))
      : maxByBirthStrict;

  // 1) 공식 연도별 1군 기록 → 시즌별 1군 등록일수 추정 (145일 미만 시즌은 규약대로 합산)
  const bySeason = new Map<number, { g: number; pa: number; outs: number }>();
  for (const r of historicalSeasons) {
    if (typeof r.season !== 'number' || r.season < 2000 || r.season > 2026) continue;
    const prev = bySeason.get(r.season) ?? { g: 0, pa: 0, outs: 0 };
    const g = Number(r.G ?? 0);
    const pa = Number(r.PA ?? r.AB ?? 0);
    const outs = parseIpToOuts(r.IP);
    bySeason.set(r.season, {
      g: prev.g + (Number.isFinite(g) ? g : 0),
      pa: prev.pa + (Number.isFinite(pa) ? pa : 0),
      outs: prev.outs + outs,
    });
  }
  let estimatedDays = getNationalTeamBonusDaysBefore2027(raw.id);
  for (const s of bySeason.values()) estimatedDays += estimateSeasonRegistrationDays(role, s);

  const perSeason = KBO_REGISTRATION_DAYS_PER_SEASON;
  const finalize = (years: number) => {
    const serviceYears = Math.max(0, Math.min(hardMax, years));
    // 1시즌에 못 미친 잔여 등록일수는 버리지 않고 다음 시즌에 이어서 합산되도록 보존
    const carry = Math.max(0, Math.min(perSeason - 1, Math.round(estimatedDays) - serviceYears * perSeason));
    return {
      serviceYears,
      registrationDays: serviceYears * perSeason + (serviceYears >= hardMax ? 0 : carry),
    };
  };

  // 2) 부분 기록/특수 이력 실존 선수 검증 오버라이드
  const verifiedYears = VERIFIED_2027_SERVICE_YEARS_BY_KEY[`${teamId}::${raw.name}`];
  if (verifiedYears !== undefined) {
    const verified = finalize(verifiedYears);
    // 해외 복귀 4시즌 규정 선수는 잔여 등록일수로 자격이 앞당겨지지 않음
    return raw.id === '2026-LG-19'
      ? { ...verified, registrationDays: verified.serviceYears * perSeason }
      : verified;
  }

  // 3) KBO 공식 FA 공시 — '신규' 자격 선수의 인정 연수는 추정치보다 우선
  const notice = raw.fa_notice_2027;
  const recognized =
    typeof notice?.recognized_years === 'number' && Number.isFinite(notice.recognized_years)
      ? Math.round(notice.recognized_years)
      : undefined;
  if (notice?.qualification === '신규' && recognized !== undefined) {
    return { serviceYears: recognized, registrationDays: recognized * perSeason };
  }

  let computed = bySeason.size > 0 ? Math.floor(estimatedDays / perSeason + 0.1) : 0;
  const required = isFourYearCollegeEntrant({
    school: raw.school,
    birthYear,
    draftYear: effDraftYear,
  })
    ? 7
    : 8;
  if (notice) {
    // 재자격·자격유지·자격유보 공시 선수는 이미 최초 FA 자격 연수를 충족한 상태
    computed = Math.max(computed, recognized ?? 0, required);
  }
  if (raw.fa_approved_2027) computed = Math.max(computed, Math.min(hardMax, 7));

  return finalize(computed);
}

export function computeRealisticServiceYears2027(
  ...args: Parameters<typeof computeRealisticServiceTime2027>
): number {
  return computeRealisticServiceTime2027(...args).serviceYears;
}
/** v60 당시 값과 달라진 검증 연차 (-1 = 당시 표에 없던 선수) */
const LEGACY_V60_VERIFIED_OVERRIDES: Record<string, number> = {
  '두산::곽범': 5,
  '롯데::한동휘': 5,
  'NC::류진우': -1,
  'NC::신민현': -1,
  '두산::강승후': -1,
  '키움::이형중': -1,
};

/** v29·v60 마이그레이션 전용 구 연차 환산식 — v62가 '구 기준 → 신 기준' 차이만큼 세이브를 이동시키는 데 사용 */
function computeLegacyServiceYearsV60(
  raw: RawV18Player,
  teamId: TeamId,
  role: '투수' | '타자',
  birthYear: number,
  birthDate: string | null,
  historicalSeasons: V18SeasonStatRecord[]
): number {
  const isDrafted2027 = raw.status === 'drafted_2027' || raw.draft_year === 2027;
  if (isDrafted2027) return 0;

  // 외국인 / 아시아쿼터: 실제 KBO 1군 완료 시즌 수 (<= 2026)
  if (raw.foreign_slot) {
    const kboSeasons = new Set(
      historicalSeasons
        .filter((r) => typeof r.season === 'number' && r.season >= 2000 && r.season <= 2026)
        .map((r) => r.season)
    );
    return kboSeasons.size;
  }

  // 물리적·규정상 가능한 최대 완료 시즌 상한 (2027-01-01 기준)
  const birthMonth =
    birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? Number(birthDate.slice(5, 7)) : 6;
  const isEarlyBorn = birthMonth <= 2; // 빠른 년생 조기입학 허용
  const maxByBirthStrict = Math.max(0, 2027 - (birthYear + (isEarlyBorn ? 18 : 19)));
  const maxByBirthLoose = Math.max(0, 2027 - (birthYear + 18));

  const realDraftInfo = REAL_PLAYER_DRAFT_INFO[raw.name];
  const safeRealDraftYear =
    realDraftInfo?.draftYear && realDraftInfo.draftYear >= birthYear + 17
      ? realDraftInfo.draftYear
      : undefined;
  const effDraftYear = raw.draft_year ?? safeRealDraftYear;

  const hardMax =
    typeof effDraftYear === 'number' && effDraftYear >= 1995 && effDraftYear <= 2027
      ? Math.min(maxByBirthLoose, Math.max(0, 2027 - effDraftYear))
      : maxByBirthStrict;

  // 1) 부분 기록/특수 이력 실존 베테랑 검증 오버라이드
  const overrideKey = `${teamId}::${raw.name}`;
  const legacyVerified =
    LEGACY_V60_VERIFIED_OVERRIDES[overrideKey] ?? VERIFIED_2027_SERVICE_YEARS_BY_KEY[overrideKey];
  if (legacyVerified !== undefined && legacyVerified >= 0) {
    return Math.max(0, Math.min(hardMax, legacyVerified));
  }

  // 2) 공식 연도별 1군 기록(career_by_year) 기반 KBO 인정 연차(145일=1시즌 근사) 합산
  const bySeason = new Map<number, { g: number; pa: number; outs: number }>();
  for (const r of historicalSeasons) {
    if (typeof r.season !== 'number' || r.season < 2000 || r.season > 2026) continue;
    const prev = bySeason.get(r.season) ?? { g: 0, pa: 0, outs: 0 };
    const g = Number(r.G ?? 0);
    const pa = Number(r.PA ?? r.AB ?? 0);
    const outs = parseIpToOuts(r.IP);
    bySeason.set(r.season, {
      g: prev.g + (Number.isFinite(g) ? g : 0),
      pa: prev.pa + (Number.isFinite(pa) ? pa : 0),
      outs: prev.outs + outs,
    });
  }

  let totalCredit = 0;
  for (const { g, pa, outs } of bySeason.values()) {
    if (role === '타자') {
      // KBO FA 1시즌 인정 기준(1군 등록 145일 ≈ 정규시즌 78%)에 맞춘 보정 환산
      if (g >= 100 || pa >= 320) totalCredit += 1.0;
      else if (g >= 70 || pa >= 200) totalCredit += 0.72;
      else if (g >= 40 || pa >= 100) totalCredit += 0.42;
      else if (g >= 15 || pa >= 35) totalCredit += 0.18;
      else if (g >= 1) totalCredit += 0.07;
    } else {
      // 선발(100+이닝) 또는 풀타임 불펜(42+경기) 기준 1시즌 인정
      if (g >= 42 || outs >= 300) totalCredit += 1.0;
      else if (g >= 24 || outs >= 210) totalCredit += 0.7;
      else if (g >= 14 || outs >= 105) totalCredit += 0.4;
      else if (g >= 6 || outs >= 36) totalCredit += 0.16;
      else if (g >= 1) totalCredit += 0.06;
    }
  }

  let computed = bySeason.size > 0 ? Math.floor(totalCredit + 0.1) : 0;

  // 공식 FA 공시 인정 연차 / 2027 FA 승인 선수 하한 정합성 유지
  if (
    typeof raw.fa_notice_2027?.recognized_years === 'number' &&
    Number.isFinite(raw.fa_notice_2027.recognized_years)
  ) {
    computed = Math.max(computed, Math.round(raw.fa_notice_2027.recognized_years));
  }
  if (raw.fa_approved_2027) {
    computed = Math.max(computed, Math.min(hardMax, 7));
  }

  return Math.max(0, Math.min(hardMax, computed));
}

function getDatabaseVersionRank(ver?: string): number {
  switch (ver) {
    case 'v62_2027_fa_service_time':
      return 62;
    case 'v61_2027_dec24_real_contracts':
      return 61;
    case 'v60_2027_accurate_fa_service_years':
      return 60;
    case 'v59_2027_samsung_bryan_mata':
      return 59;
    case 'v58_two_way_rookie_pro_entry_ovr':
      return 58;
    case 'v57_rookie_draft_pro_entry_ovr':
      return 57;
    case 'v56_2027_ulsan_whales_real_roster':
      return 56;
    case 'v55_2027_reserve_list_missing_players':
      return 55;
    case 'v54_2027_kim_minsung_retired_coach':
      return 54;
    case 'v53_2027_reserve_exclusions_fa_signings':
      return 53;
    case 'v52_2027_hong_changki_contract_detail':
      return 52;
    case 'v51_2027_hong_changki_kia_fa_signed':
      return 51;
    case 'v50_2027_fill_vacant_foreign_slots':
      return 50;
    case 'v49_2027_won_taein_koo_jawook_fa_signed':
      return 49;
    case 'v48_2027_real_foreign_rosters':
      return 48;
    case 'v47_lotte_yoon_sungbin_160km_rebalance':
      return 47;
    case 'v46_noh_sihwan_non_fa_multiyear_contract':
      return 46;
    case 'v45_homonym_labels_and_hanwha_opening_lineup':
      return 45;
    case 'v44_kbo_9teams_full_realistic_recalibration':
      return 44;
    case 'v43_hanwha_realistic_ratings':
      return 43;
    case 'v42_lotte_park_chanhyung_rebalance':
      return 42;
    case 'v41_kiwoom_foreign_cap_and_offseason_roster':
      return 41;
    case 'v40_realistic_opening_lineups':
      return 40;
    case 'v39_roster_ace_rookie_fix':
      return 39;
    case 'v38_2026_midsample_rebalance':
      return 38;
    case 'v37_2026_stats_rebalance_r2':
      return 37;
    case 'v36_2026_stats_rebalance':
      return 36;
    case 'v35_ovr_pot_balance_patch':
      return 35;
    case 'v34_ha_hyeonseung_two_way':
      return 34;
    case 'v33_hanwha_park_junyoung_name_labels':
      return 33;
    case 'v32_verified_2026_kbo_uniform_numbers':
      return 32;
    case 'v31_hanwha_park_junyoung_2002':
      return 31;
    case 'v30_hilliard_of_and_dh_position':
      return 30;
    case 'v29_realistic_service_years':
      return 29;
    case 'v28_ootp_detailed_ratings':
      return 28;
    case 'v27_unified_player_ratings':
      return 27;
    case 'v26_feedback_roles_military_fa':
      return 26;
    case 'v25_verified_positions_and_fa_compensation':
      return 25;
    case 'v24_recalibrated_prospect_potentials':
      return 24;
    case 'v23_go_woosuk_kbo_return':
      return 23;
    case 'v22_verified_birthdates':
      return 22;
    case 'v21_verified_career_histories':
      return 21;
    case 'v20_verified_player_db':
      return 20;
    case 'v19_unified_rebalance':
      return 19;
    case 'v18_recalibrated':
      return 18;
    default:
      return 0;
  }
}

export function sanitizeCareerOvrPotInPlace(career: CareerSave): void {
  const initialDbRank = getDatabaseVersionRank(career.databaseVersion);

  // 기존 v18 2027 세이브 로드 시 계약·경기 기록·로스터를 100% 유지하면서 v19 통합 능력치 척도로 1회 안전 마이그레이션
  if (
    !career.isPreservedMaster &&
    career.season >= 2027 &&
    initialDbRank === 18
  ) {
    for (const p of Object.values(career.players)) {
      const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
      if (!src || !src.rebalance_v19) continue;
      // 기존 세이브에서 이미 진행된 시즌 성장/노쇠화 변동분(p.ability - prev_ovr)을 보존하며 새 척도 반영
      const liveDelta = p.ability - src.rebalance_v19.prev_ovr;
      const nextPot = Math.max(1, Math.min(99, src.rebalance_v19.new_pot));
      const nextOvr = Math.max(35, Math.min(nextPot, src.rebalance_v19.new_ovr + liveDelta));
      p.ability = nextOvr;
      p.potential = Math.max(nextOvr, nextPot);
      p.v18Ratings = {
        overall: p.ability,
        potential: p.potential,
        batting: src.game_ratings?.batting ?? null,
        pitching: src.game_ratings?.pitching ?? null,
      };
      p.rebalanceMeta = {
        prevOvr: src.rebalance_v19.prev_ovr,
        prevPot: src.rebalance_v19.prev_pot,
        newOvr: src.rebalance_v19.new_ovr,
        newPot: src.rebalance_v19.new_pot,
        ovrDelta: src.rebalance_v19.ovr_delta,
        potDelta: src.rebalance_v19.pot_delta,
        tier: src.rebalance_v19.tier,
        reason: src.rebalance_v19.reason,
      };
    }
    career.databaseVersion = 'v19_unified_rebalance';
  }

  enforceOvrPotInvariantInPlace(career.players);

  // v20 실제 KBO 선수 정보 검증 패치 1회 안전 마이그레이션
  // - 진행 중인 세이브의 선수 이동(teamId), 계약, 경기 성적, 게임 내 병역 진행(militaryChangedInGame)은 100% 보존
  // - 과거 기본값 버그로 '미필' 또는 미지정이었던 실존 군필·예술체육요원·외국인·미확인 선수의 병역 및 프로필만 안전 보정
  for (const p of Object.values(career.players)) {
    const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
    if (src) {
      if (!p.originType) p.originType = 'real';
      if (p.birthDate === undefined) p.birthDate = src.birth_date ?? null;
      if (p.heightCm === undefined) p.heightCm = src.height_cm ?? null;
      if (p.weightKg === undefined) p.weightKg = src.weight_kg ?? null;
      if (p.bats === undefined) {
        p.bats = src.bats === 'L' || src.bats === 'R' || src.bats === 'S' ? src.bats : null;
      }
      if (p.throws === undefined) {
        p.throws = src.throws === 'L' || src.throws === 'R' ? src.throws : null;
      }
      if (p.school === undefined) p.school = src.school ?? null;
      if (p.debutYear === undefined) p.debutYear = src.debut_year ?? null;
      if (p.draftYear === undefined) p.draftYear = src.draft_year ?? null;

      // 게임 내 병역 이벤트(입대·전역·국대 특례)가 아직 발생하지 않은 실존 선수만 검증된 병역 상태로 보정
      if (!p.militaryChangedInGame && src.military_verified) {
        const verified = src.military_verified;
        const alreadyInGameServing =
          isMilitaryServing(p.militaryStatus) &&
          ((typeof p.militaryEnlistedSeason === 'number' && p.militaryEnlistedSeason >= 2027) ||
            (Boolean(p.militaryDischargeDate) &&
              (verified.status === '미확인' || verified.status === '미필')));
        const alreadyInGameCompleted =
          (p.militaryStatus === '군필' ||
            p.militaryStatus === '예술·체육요원' ||
            p.militaryStatus === '면제') &&
          (verified.status === '미필' || verified.status === '복무 중' || verified.status === '미확인');

        // 원자료가 '미확인'이면 게임에서 정한 병역 상태(미필·군필)를 되돌리지 않음
        const keepAssumedStatus =
          verified.status === '미확인' && Boolean(p.militaryStatus) && p.militaryStatus !== '미확인';

        if (!alreadyInGameServing && !alreadyInGameCompleted && !keepAssumedStatus) {
          p.militaryStatus = verified.status;
          p.militaryNote = verified.note;
          if (verified.enlist_date) p.militaryEnlistDate = verified.enlist_date;
          if (verified.discharge_date) p.militaryDischargeDate = verified.discharge_date;
          if (verified.enlisted_season !== undefined && p.militaryEnlistedSeason === undefined) {
            p.militaryEnlistedSeason = verified.enlisted_season;
          }
          if (verified.return_season !== undefined && p.militaryReturnSeason === undefined) {
            p.militaryReturnSeason = verified.return_season;
          }
          if (verified.return_round !== undefined && p.militaryReturnRound === undefined) {
            p.militaryReturnRound = verified.return_round;
          }
          p.dataVerification = {
            verifiedAt: V18_DATA.verifiedAt,
            militarySource: verified.source,
            bioSource: 'KBO 공식 등록·드래프트 아카이브',
          };
        }
      }
    } else if (p.category !== '국내') {
      p.militaryStatus = '해당 없음';
      if (!p.militaryNote) p.militaryNote = '외국인/아시아쿼터 선수 (병역 해당 없음)';
    } else if (p.militaryStatus === '상무복무') {
      p.militaryStatus = '복무 중';
    }
    if (p.category === '국내') assumeUnknownMilitaryStatusInPlace(p, career.season);

    if (p.category === '국내') {
      if (!p.nationality) p.nationality = '한국';
    } else {
      const resolved = resolveRealForeignNationality(p.name, p.category, p.nationality);
      if (
        !p.nationality ||
        p.nationality === '아시아쿼터' ||
        p.nationality === '외국인' ||
        p.nationality === '도미니카' ||
        (p.name === '테일렌' && p.nationality === '미국')
      ) {
        p.nationality = resolved;
      }
      if (p.militaryStatus !== '해당 없음') {
        p.militaryStatus = '해당 없음';
      }
    }
  }

  if (
    !career.isPreservedMaster &&
    career.season >= 2027 &&
    (!career.rookieBonusRankingsBySeason || !career.rookieBonusRankingsBySeason[2027])
  ) {
    career.rookieBonusRankingsBySeason = {
      ...(career.rookieBonusRankingsBySeason ?? {}),
      2027: BASELINE_2027_ROOKIE_BONUS_TOP10.map((e) => ({ ...e })),
    };
  }

  // 세이브 불러오기·재접속 시에도 한국시리즈 우승 기록 연도 내림차순 정렬 및 중복 제거 영구 보장
  if (career.championHistory && career.championHistory.length > 0) {
    career.championHistory = normalizeChampionHistory(career.championHistory);
  }

  // 아직 진행되지 않은 2028 최초 가상 신인 드래프트가 구버전(2025 역순)으로 저장돼 있었다면 2026 최종 순위 역순으로 안전 보정
  // (이미 완료되었거나 지명이 진행된 드래프트 결과는 절대 변경하지 않음)
  if (
    !career.isPreservedMaster &&
    career.season === 2027 &&
    career.draftState &&
    career.draftState.season === 2028 &&
    !career.draftState.completed &&
    (career.draftState.picks?.length ?? 0) === 0 &&
    Array.isArray(career.draftState.draftOrder) &&
    career.draftState.draftOrder.join(',') === DRAFT_ORDER_2026.join(',')
  ) {
    career.draftState.draftOrder = [...INITIAL_VIRTUAL_DRAFT_ORDER_2028];
    // 기존 tradedDraftPicks를 유지한 채 새 기본 순번으로 지명권 출처를 재동기화
    career.draftState.pickProvenance = undefined;
  }

  if (
    !career.isPreservedMaster &&
    career.season >= 2027 &&
    getDatabaseVersionRank(career.databaseVersion) < 21
  ) {
    const prePatchChangedIds = new Set<string>();
    for (const p of Object.values(career.players)) {
      const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
      if (!src) continue;
      const verifiedTeamId: TeamId = V18_TEAM_MAP[src.team] ?? p.teamId;
      const realHist = findRealPlayerClubProfile(src.name, verifiedTeamId, {
        id: src.id,
        age: p.age,
        serviceYears: p.serviceYears,
        originType: p.originType,
        draftYear: src.draft_year ?? undefined,
      });
      const nextHistorical = buildHistoricalSeasonsFromRaw(src);
      const nextAgg = buildHistoricalCareerStats(nextHistorical, p.role);

      // 과거 시즌 공식 성적(분할 시즌 포함)과 통산 기준선 동기화 (현재 진행 중 2027+ 성적 p.stats는 보존)
      p.historicalSeasons = nextHistorical;
      if (nextAgg) {
        p.careerStats = nextAgg;
        if (p.role === '타자' && 'HR' in nextAgg) {
          p.careerHits = nextAgg.H;
          p.careerHR = nextAgg.HR;
        } else if (p.role === '투수' && 'W' in nextAgg) {
          p.careerWins = nextAgg.W;
          p.careerSO = nextAgg.SO;
        }
      }

      // 게임 내 가상 이적(트레이드·FA·방출)이 이미 발생한 선수는 가상 이동을 100% 보존
      const hasInGameMove =
        Boolean(p.teamHistoryChangedInGame) ||
        Boolean(
          p.careerTeamHistory?.some(
            (h) =>
              h.fromSeason >= 2027 &&
              Boolean(h.note) &&
              /(트레이드|FA 이적|웨이버 영입|자유계약선수 영입|보상선수)/.test(h.note ?? '') &&
              !/(2026-10-27|2026-11-20)/.test(h.note ?? '')
          )
        );

      const { history: verifiedHist, isOneClubMan, clubTenureSeasons } = mergeVerifiedTeamHistory(
        src,
        verifiedTeamId,
        realHist
      );

      if (hasInGameMove) {
        // 과거(<=2026) 이력만 정밀 교정하고 게임 내 2027+ 가상 이적 내역은 뒤에 보존
        const inGameEntries = (p.careerTeamHistory ?? []).filter((h) => h.fromSeason >= 2027);
        if (inGameEntries.length > 0) {
          const basePast = verifiedHist.filter((h) => h.fromSeason <= 2026).map((h) => ({ ...h }));
          const lastPast = basePast[basePast.length - 1];
          if (lastPast && !lastPast.toSeason) {
            lastPast.toSeason = 2026;
          }
          p.careerTeamHistory = [...basePast, ...inGameEntries];
          const distinctClubs = new Set(
            p.careerTeamHistory.map((h) => h.teamId).filter((t): t is TeamId => Boolean(t))
          );
          p.isOneClubMan = p.category === '국내' && distinctClubs.size <= 1;
        }
        continue;
      }

      // 게임 내 가상 이동이 없는 실존 선수: 검증된 2026-11-25 소속 구단·이력·원클럽맨·방출·은퇴·FA 확정 반영
      p.careerTeamHistory = verifiedHist;
      p.isOneClubMan = isOneClubMan;
      p.clubTenureSeasons = clubTenureSeasons;

      if (career.season === 2027) {
        if (p.teamId !== verifiedTeamId && !src.released_after_2026 && !src.retired_after_2026) {
          prePatchChangedIds.add(p.id);
          const oldTeam = career.teams[p.teamId];
          if (oldTeam) {
            oldTeam.lineupOrder = oldTeam.lineupOrder.filter((id) => id !== p.id);
            oldTeam.benchOrder = oldTeam.benchOrder.filter((id) => id !== p.id);
            oldTeam.rotationOrder = oldTeam.rotationOrder.filter((id) => id !== p.id);
            oldTeam.bullpenOrder = oldTeam.bullpenOrder.filter((id) => id !== p.id);
          }
          p.teamId = verifiedTeamId;
        }
        if (src.retired_after_2026 && p.rosterTier !== '은퇴') {
          prePatchChangedIds.add(p.id);
          p.rosterTier = '은퇴';
          p.gameDayActive = false;
        } else if (src.released_after_2026 && p.rosterTier !== 'FA' && p.rosterTier !== '은퇴' && p.rosterTier !== '제외후보') {
          prePatchChangedIds.add(p.id);
          p.formerTeamId = verifiedTeamId;
          p.rosterTier = p.category === '국내' ? 'FA' : '제외후보';
          p.gameDayActive = false;
          p.uniformNumber = undefined;
          p.releasedAfter2026 = true;
          p.releaseDate = src.release_date;
          p.releaseNote = src.release_note;
          p.contract.status = '만료';
          p.contract.yearsRemaining = 0;
          p.contract.isFAEligible = false;
          p.contract.note = src.release_note ?? '2026시즌 종료 후 재계약 불가 (방출 · 자유계약)';
        } else if (src.fa_signed_2027 && p.rosterTier === 'FA') {
          const fs = src.fa_signed_2027;
          p.rosterTier = '1군';
          p.gameDayActive = true;
          p.faApproved2027Grade = undefined;
          p.formerTeamId = undefined;
          p.contract = {
            status: '확정',
            currency: 'KRW',
            years: fs.years,
            yearsRemaining: fs.years,
            annualSalary: fs.annualBillion,
            signingBonus: fs.signingBonusBillion,
            totalValue: fs.totalBillion,
            startSeason: 2027,
            endSeason: fs.endYear,
            isFAEligible: false,
            faGrade: null,
            note: fs.note,
          };
        }
      }
    }

    // 방출·은퇴·이적 처리된 선수를 구단 라인업/로테이션에서 정리
    if (prePatchChangedIds.size > 0) {
      for (const tid of TEAM_IDS) {
        const ts = career.teams[tid];
        if (!ts) continue;
        const keepValid = (id: string) => {
          const pl = career.players[id];
          return Boolean(pl && pl.teamId === tid && pl.rosterTier === '1군');
        };
        ts.lineupOrder = ts.lineupOrder.filter(keepValid);
        ts.benchOrder = ts.benchOrder.filter(keepValid);
        ts.rotationOrder = ts.rotationOrder.filter(keepValid);
        ts.bullpenOrder = ts.bullpenOrder.filter(keepValid);
      }
    }
    career.databaseVersion = 'v21_verified_career_histories';
  }

  // v22: 전수 검증된 실제 선수 생년월일(최지문·박종환 및 KBO 10개 구단/2군/상무/FA/해외파) + 최지문 능력치 보정 + 날짜 기준 만 나이 동기화
  if (!career.isPreservedMaster) {
    const needsV22Patch = getDatabaseVersionRank(career.databaseVersion) < 22;

    if (needsV22Patch) {
      for (const p of Object.values(career.players)) {
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (src) {
          if (src.birth_date && parseIsoDate(src.birth_date)) {
            p.birthDate = src.birth_date;
            p.birthYear = Number(src.birth_date.slice(0, 4));
          } else if (src.status === 'drafted_2027' && !p.birthDate) {
            p.birthDate = null;
            p.birthYear = inferDrafted2027UnverifiedBirthYear(src);
          }

          // 최지문(D2027-015): 1991-05-19 생년월일 + 전 MLB 베테랑 실전 능력치/체격/포지션 보정
          // (다른 모든 실존 선수의 OVR/POT/계약/성적은 절대 변경하지 않음)
          if (src.id === 'D2027-015' && p.ability <= 58 && p.potential >= 75) {
            p.ability = src.game_ratings.overall;
            p.potential = src.game_ratings.potential;
            p.position = '1B';
            p.bats = 'L';
            p.throws = 'R';
            p.heightCm = 185;
            p.weightKg = 118;
            p.v18Ratings = {
              overall: src.game_ratings.overall,
              potential: src.game_ratings.potential,
              batting: src.game_ratings.batting ?? null,
              pitching: null,
            };
          }
        } else if (p.originType === 'real' || !p.originType) {
          // 상무 단독 시딩 선수 등 v18SourceId가 없는 실존 선수 생년월일 보정
          const sangmuDob = VERIFIED_SANGMU_BIRTHDATES_BY_KEY[`${p.name}|${p.teamId}`];
          if (sangmuDob && !parseIsoDate(p.birthDate)) {
            p.birthDate = sangmuDob;
            p.birthYear = Number(sangmuDob.slice(0, 4));
          }
        }
      }

      // 미영입 FA 풀 내 실존 선수 생년월일 동기화
      for (const fa of career.unclaimedFreeAgents ?? []) {
        const src = fa.player.v18SourceId ? V18_BY_SOURCE_ID.get(fa.player.v18SourceId) : undefined;
        if (src?.birth_date && parseIsoDate(src.birth_date)) {
          fa.player.birthDate = src.birth_date;
          fa.player.birthYear = Number(src.birth_date.slice(0, 4));
        }
      }

      // 해외 진출 선수 8명 공식 확인 생년월일 동기화
      const verifiedOverseasById = new Map(
        buildVerifiedOverseasBaseline(career.season).map((ov) => [ov.permanentId, ov])
      );
      for (const ov of career.amateurAndOverseas?.overseasPlayers ?? []) {
        const ref = verifiedOverseasById.get(ov.permanentId);
        if (ref?.birthDate && !parseIsoDate(ov.birthDate)) {
          ov.birthDate = ref.birthDate;
          ov.birthYear = Number(ref.birthDate.slice(0, 4));
        }
      }

      // 울산 웨일즈 실존 선수 생년월일 동기화
      for (const uw of career.ulsanWhales?.roster ?? []) {
        const dob = VERIFIED_ULSAN_BIRTHDATES_BY_ID[uw.id];
        if (dob && !parseIsoDate(uw.birthDate)) {
          uw.birthDate = dob;
          uw.birthYear = Number(dob.slice(0, 4));
        }
      }

      career.databaseVersion = 'v22_verified_birthdates';
    }

    // v23: 고우식 LG 트윈스 국내 복귀 등록, 해외파 전수 검증 현행화, KBO↔해외 중복 등록 차단
    if (career.season >= 2027 && getDatabaseVersionRank(career.databaseVersion) < 23) {
      const goRaw = V18_BY_SOURCE_ID.get('2026-LG-19');
      const existingGo = Object.values(career.players).find(
        (p) => p.v18SourceId === '2026-LG-19' || p.kboOfficialId === '67119' || (p.name === '고우식' && p.teamId === 'LG')
      );

      if (goRaw && !existingGo) {
        const prevOvGo = career.amateurAndOverseas?.overseasPlayers?.find(
          (o) => o.permanentId === 'KBO-OVR-0004' || o.name === '고우식'
        );
        const goHist = buildHistoricalSeasonsFromRaw(goRaw);
        const goCareerAgg = buildHistoricalCareerStats(goHist, '투수');
        const goMerged = mergeVerifiedTeamHistory(goRaw, 'LG', findRealPlayerClubProfile('고우식', 'LG'));
        const goAge = calculateKoreanFullAge(goRaw.birth_date, career.currentDate ?? '2027-01-01') ?? 28;
        const goPlayer: Player = {
          id: '2026-LG-19',
          originType: 'real',
          v18SourceId: '2026-LG-19',
          kboOfficialId: '67119',
          permanentId: prevOvGo?.permanentId ?? 'KBO-OVR-0004',
          name: '고우식',
          teamId: 'LG',
          category: '국내',
          nationality: '한국',
          role: '투수',
          position: 'RP',
          pitchRole: '필승조',
          age: goAge,
          birthYear: 1998,
          birthDate: '1998-08-06',
          heightCm: 182,
          weightKg: 90,
          bats: 'R',
          throws: 'R',
          school: '충암고',
          debutYear: 2017,
          draftYear: 2017,
          uniformNumber: 19,
          militaryStatus: '예술·체육요원',
          militaryNote: '2022 항저우 아시안게임 금메달 (예술·체육요원)',
          ability: goRaw.game_ratings.overall,
          potential: goRaw.game_ratings.potential,
          abilityStatus: '확정',
          form: 0,
          fatigue: 0,
          lastPitchedRound: 0,
          consecutiveAppearances: 0,
          rosterTier: '1군',
          gameDayActive: true,
          contract: {
            status: '확정',
            currency: 'KRW',
            years: 1,
            yearsRemaining: 1,
            annualSalary: 5.0,
            signingBonus: 0,
            totalValue: 5.0,
            startSeason: 2027,
            endSeason: 2027,
            note: '2026-09-01 LG 트윈스 국내 복귀 계약 (1년 5억 원)',
          },
          injury: null,
          morale: '만족',
          trainingFocus: null,
          serviceYears: 4,
          registrationDays: 4 * 145,
          clubTenureSeasons: goMerged.clubTenureSeasons,
          careerSeasons: 8,
          isOneClubMan: goMerged.isOneClubMan,
          careerTeamHistory: goMerged.history,
          previousLeagueClub: goRaw.previous_league_club ?? undefined,
          careerStats: goCareerAgg,
          careerWins: goCareerAgg && 'W' in goCareerAgg ? goCareerAgg.W : 22,
          careerSO: goCareerAgg && 'SO' in goCareerAgg ? goCareerAgg.SO : 429,
          historicalSeasons: goHist,
          recent3YrScore: 78,
          seasonRatingDelta: 0,
          lastEvaluatedAtTeamGames: 0,
          stats: emptyPitcherStats(false),
          postseasonStats: emptyPitcherStats(false),
          v18Ratings: {
            overall: goRaw.game_ratings.overall,
            potential: goRaw.game_ratings.potential,
            batting: null,
            pitching: goRaw.game_ratings.pitching ?? null,
          },
          v18Evaluation: {
            ...goRaw.evaluation_v18,
            ovr: goRaw.game_ratings.overall,
            pot: goRaw.game_ratings.potential,
          },
          rebalanceMeta: goRaw.rebalance_v19
            ? {
                prevOvr: goRaw.rebalance_v19.prev_ovr,
                prevPot: goRaw.rebalance_v19.prev_pot,
                newOvr: goRaw.rebalance_v19.new_ovr,
                newPot: goRaw.rebalance_v19.new_pot,
                ovrDelta: goRaw.rebalance_v19.ovr_delta,
                potDelta: goRaw.rebalance_v19.pot_delta,
                tier: goRaw.rebalance_v19.tier,
                reason: goRaw.rebalance_v19.reason,
              }
            : undefined,
          acquisitionInfo: {
            type: '드래프트',
            draftYear: 2017,
            draftRound: 1,
            draftPick: 1,
            label: '2017 1차지명 (충암고 · 2026 해외파 복귀)',
          },
        };
        career.players[goPlayer.id] = goPlayer;

        const lgTeam = career.teams['LG'];
        if (lgTeam && !lgTeam.bullpenOrder.includes(goPlayer.id) && !lgTeam.rotationOrder.includes(goPlayer.id)) {
          // 유영철 다음 필승조/마무리 경쟁 슬롯으로 자동 등록
          lgTeam.bullpenOrder.splice(Math.min(1, lgTeam.bullpenOrder.length), 0, goPlayer.id);
          // KBO 1군 28인 한도 초과 시 최하위 비마무리 불펜 1명 2군 조정
          const lg1st = Object.values(career.players).filter(
            (pl) => pl.teamId === 'LG' && pl.rosterTier === '1군' && !isMilitaryServing(pl.militaryStatus)
          );
          if (lg1st.length > 28) {
            const trimRel = lg1st
              .filter(
                (pl) =>
                  pl.id !== goPlayer.id &&
                  pl.role === '투수' &&
                  !lgTeam.rotationOrder.includes(pl.id) &&
                  pl.pitchRole !== '마무리' &&
                  pl.pitchRole !== '셋업맨' &&
                  pl.category === '국내'
              )
              .sort((a, b) => a.ability - b.ability)[0];
            if (trimRel) {
              trimRel.rosterTier = '2군';
              trimRel.gameDayActive = false;
              lgTeam.bullpenOrder = lgTeam.bullpenOrder.filter((id) => id !== trimRel.id);
            }
          }
        }
      }

      // 기존 세이브 해외파 목록에서 고우식 제거 & 2027 실제 해외파 소속 동기화 (게임 내 이동이 없던 선수만)
      if (career.amateurAndOverseas?.overseasPlayers) {
        career.amateurAndOverseas.overseasPlayers = career.amateurAndOverseas.overseasPlayers.filter(
          (ov) => ov.permanentId !== 'KBO-OVR-0004' && ov.name !== '고우식'
        );
        const latestBaseline = buildVerifiedOverseasBaseline(career.season);
        const byPerm = new Map(latestBaseline.map((b) => [b.permanentId, b]));
        const hasSong = career.amateurAndOverseas.overseasPlayers.some(
          (o) => o.permanentId === 'KBO-OVR-0009' || o.name === '송성민'
        );
        const songInKbo = Object.values(career.players).some(
          (p) => p.name === '송성민' && p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적'
        );
        if (!hasSong && !songInKbo) {
          const songBase = byPerm.get('KBO-OVR-0009');
          if (songBase) career.amateurAndOverseas.overseasPlayers.push(songBase);
        }
        // 게임 내 2027 시즌 진행 전(gamesPlayed === 0) 세이브의 구 해외 소속팀 최신화
        if ((career.gamesPlayed ?? 0) === 0) {
          for (const ov of career.amateurAndOverseas.overseasPlayers) {
            const ref = byPerm.get(ov.permanentId);
            if (!ref) continue;
            if (
              (ov.permanentId === 'KBO-OVR-0002' && ov.clubName === '탬파베이 레이스') ||
              (ov.permanentId === 'KBO-OVR-0005' && ov.clubName === '피츠버그 파이리츠') ||
              (ov.permanentId === 'KBO-OVR-0007' && ov.clubName === '마이애미 말린스') ||
              (ov.permanentId === 'KBO-OVR-0008' && (ov.league === 'High-A' || ov.league === 'A+'))
            ) {
              ov.clubName = ref.clubName;
              ov.league = ref.league;
              ov.status = ref.status;
              ov.ability = ref.ability;
              ov.potential = ref.potential;
              ov.contractYearsRemaining = ref.contractYearsRemaining;
              ov.annualSalaryUsdThousands = ref.annualSalaryUsdThousands;
              ov.overseasContractEndDate = ref.overseasContractEndDate;
              ov.domesticEligibleDate = ref.domesticEligibleDate;
              ov.returnRestrictionActive = ref.returnRestrictionActive;
              ov.returnRestrictionNote = ref.returnRestrictionNote;
              ov.currentSeasonStats = { ...ref.currentSeasonStats };
              ov.seasonHistory = ref.seasonHistory.map((s) => ({ ...s }));
              ov.transferHistory = ref.transferHistory.map((t) => ({ ...t }));
            }
          }
        }
      }

      if (career.overseasReturnPool) {
        career.overseasReturnPool = career.overseasReturnPool.filter(
          (c) => c.playerName !== '고우식'
        );
      }

      career.databaseVersion = 'v23_go_woosuk_kbo_return';
    }

    // v24: 기존 유망주 및 2군 젊은 선수 잠재력(POT) 통일 척도 재평가 마이그레이션
    // - 기존 세이브의 선수 ID·현재 오버롤·성적·계약·인게임 성장을 모두 보존하면서 과소평가된 잠재력만 상향 보정
    if (career.season >= 2027 && getDatabaseVersionRank(career.databaseVersion) < 24) {
      for (const p of Object.values(career.players)) {
        if (p.rosterTier === '은퇴' || p.category !== '국내') continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || src.status === 'drafted_2027') continue;
        const verifiedPot = Math.round(Number(src.game_ratings?.potential ?? p.potential));
        // 게임 내 하락/성장이 크게 누적되지 않은 젊은 유망주(만 26세 이하)의 과소평가 POT만 안전 보정
        if (p.age <= 26 && verifiedPot > p.potential) {
          p.potential = Math.max(p.ability, Math.min(95, verifiedPot));
          if (p.v18Ratings) {
            p.v18Ratings.potential = p.potential;
          }
          if (p.v18Evaluation) {
            p.v18Evaluation.pot = p.potential;
            p.v18Evaluation.potential_range = [p.ability, p.potential];
          }
          if (src.rebalance_v19) {
            p.rebalanceMeta = {
              prevOvr: src.rebalance_v19.prev_ovr,
              prevPot: src.rebalance_v19.prev_pot,
              newOvr: p.ability,
              newPot: p.potential,
              ovrDelta: 0,
              potDelta: p.potential - src.rebalance_v19.prev_pot,
              tier: src.rebalance_v19.tier,
              reason: src.rebalance_v19.reason,
            };
          }
        }
        // 누락된 드래프트 메타데이터 보완
        if (!p.draftYear && src.draft_year) {
          p.draftYear = src.draft_year;
        }
      }
      career.databaseVersion = 'v24_recalibrated_prospect_potentials';
    }

    // v25: KBO 10개 구단 전체 선수 주/보조 포지션 + 포지션별 수비 숙련도(0~100) 전수 검증 및 최진 3B 교정 마이그레이션
    // - 기존 세이브의 선수 ID, 능력치(OVR/POT), 성적, 계약, 인게임 성장/훈련 숙련도는 100% 보존
    if (getDatabaseVersionRank(career.databaseVersion) < 25) {
      for (const p of Object.values(career.players)) {
        // 한글 이름 내부 공백 정규화 (예: '최  정' -> '최진')
        if (/^[가-힣\s]+$/.test(p.name) && /\s/.test(p.name)) {
          p.name = p.name.replace(/\s+/g, '');
        }
        if (p.role !== '타자') continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (src && src.primary_position && ALL_HITTER_LINEUP_POSITIONS.includes(src.primary_position as Position)) {
          const verifiedPrimary = src.primary_position as Position;
          const prevPos = p.position;
          p.position = verifiedPrimary;
          const verifiedSec = (src.secondary_positions ?? []).filter(
            (sp): sp is Position => ALL_FIELD_POSITIONS.includes(sp as Position) && sp !== verifiedPrimary
          );
          const mergedSec = Array.from(new Set([...(p.secondaryPositions ?? []), ...verifiedSec])).filter(
            (sp) => sp !== verifiedPrimary
          );
          p.secondaryPositions = mergedSec;

          // 기존 훈련/출전으로 오른 숙련도가 있다면 보존(Math.max), 검증 기본 숙련도 병합
          const nextProf: Partial<Record<Position, number>> = { ...(p.positionProficiency ?? {}) };
          if (src.position_proficiency) {
            for (const [k, v] of Object.entries(src.position_proficiency)) {
              const pk = k as Position;
              const existingVal = nextProf[pk];
              nextProf[pk] =
                typeof existingVal === 'number' && Number.isFinite(existingVal)
                  ? Math.max(existingVal, v)
                  : v;
            }
          }
          p.positionProficiency = nextProf;

          // 기존 세이브에서 잘못된 주 포지션(예: 최진 SS)으로 선발 배치된 경우 정정된 주 포지션으로 동기화
          if (prevPos !== verifiedPrimary) {
            const ts = career.teams[p.teamId];
            if (ts && ts.lineupPositions[p.id] === prevPos) {
              const occupied = ts.lineupOrder.some(
                (lid) => lid !== p.id && (ts.lineupPositions[lid] ?? career.players[lid]?.position) === verifiedPrimary
              );
              if (!occupied) {
                ts.lineupPositions[p.id] = verifiedPrimary;
              }
            }
          }
        }
        ensurePlayerPositionProficiencyInPlace(p);
      }
      career.databaseVersion = 'v25_verified_positions_and_fa_compensation';
    } else {
      // 모든 세이브 로드 시 누락된 숙련도 맵만 안전 보완
      for (const p of Object.values(career.players)) {
        if (p.role === '타자' && !p.positionProficiency) {
          ensurePlayerPositionProficiencyInPlace(p);
        }
      }
    }

    // v26: 사용자 피드백 기반 선수 데이터 복구(전의선 등 상무 전역자), 병역(박지현·이율연 등), 10구단 투수 보직(이로우·노경윤 등) 일괄 보정
    // - 기존 세이브의 선수 ID, 성적, 계약, 인게임 이동/입대·전역 상태는 100% 보존
    if (career.season >= 2027 && getDatabaseVersionRank(career.databaseVersion) < 26) {
      // 1) 누락된 2026 상무 전역 복귀 선수(전의선·정은완·김현진·장재용·전미준) 복구
      const recoveredSeedIds = ['2026-SSG-47', '2026-HH-43', 'v26-SS-KHJ', 'v26-WO-JJY', 'v26-LT-JMR'];
      const hasAnyMissing = recoveredSeedIds.some((sid) => {
        const src = V18_BY_SOURCE_ID.get(sid);
        if (!src) return false;
        const tid = V18_TEAM_MAP[src.team];
        return !Object.values(career.players).some(
          (pl) =>
            pl.v18SourceId === sid ||
            (pl.name.replace(/\s+/g, '') === src.name && pl.teamId === tid)
        );
      });
      if (hasAnyMissing) {
        const freshAll = buildAll10TeamsFromV18Dataset().players;
        for (const sid of recoveredSeedIds) {
          const freshPl = freshAll[sid];
          if (!freshPl) continue;
          const dupExists = Object.values(career.players).some(
            (pl) =>
              pl.v18SourceId === sid ||
              (pl.name.replace(/\s+/g, '') === freshPl.name && pl.teamId === freshPl.teamId)
          );
          if (!dupExists) {
            career.players[freshPl.id] = freshPl;
            const ts = career.teams[freshPl.teamId];
            if (ts && freshPl.role === '타자' && freshPl.rosterTier === '1군' && !ts.benchOrder.includes(freshPl.id) && !ts.lineupOrder.includes(freshPl.id)) {
              ts.benchOrder.push(freshPl.id);
            } else if (ts && freshPl.role === '투수' && freshPl.rosterTier === '1군' && !ts.bullpenOrder.includes(freshPl.id) && !ts.rotationOrder.includes(freshPl.id)) {
              ts.bullpenOrder.push(freshPl.id);
            }
          }
        }
      }

      // 2) 박지현·이율연·송영준·김규문 군 복무(상무 군보류) 반영 + 1군 액티브 정리
      const sangmuSyncIds = new Set(['v15-0183', 'v15-0161', 'v15-0142', 'v15-0158']);
      for (const p of Object.values(career.players)) {
        if (!p.v18SourceId || !sangmuSyncIds.has(p.v18SourceId)) continue;
        if (p.militaryChangedInGame) continue;
        const src = V18_BY_SOURCE_ID.get(p.v18SourceId);
        if (src?.military_verified && isMilitaryServing(src.military_verified.status)) {
          p.militaryStatus = '복무 중';
          p.militaryNote = src.military_verified.note;
          p.militaryEnlistDate = src.military_verified.enlist_date;
          p.militaryDischargeDate = src.military_verified.discharge_date;
          p.militaryEnlistedSeason = src.military_verified.enlisted_season;
          p.militaryReturnSeason = src.military_verified.return_season;
          p.militaryReturnRound = src.military_verified.return_round;
          p.rosterTier = '대기';
          p.gameDayActive = false;
          const ts = career.teams[p.teamId];
          if (ts) {
            ts.lineupOrder = ts.lineupOrder.filter((id) => id !== p.id);
            ts.benchOrder = ts.benchOrder.filter((id) => id !== p.id);
            ts.rotationOrder = ts.rotationOrder.filter((id) => id !== p.id);
            ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== p.id);
          }
        }
      }

      // 3) KBO 10개 구단 투수 보직(SP / RP / CL · 선발 / 필승조 / 마무리 / 중간) 실등판 기록 기반 보정
      for (const p of Object.values(career.players)) {
        if (p.role !== '투수' || p.rosterTier === '은퇴') continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src) continue;
        const verifiedPos =
          src.primary_position === 'CL' || src.primary_position === 'RP' || src.primary_position === 'SP'
            ? (src.primary_position as Position)
            : null;
        if (verifiedPos) {
          p.position = verifiedPos;
        }
        if (src.pitch_role) {
          p.pitchRole = src.pitch_role;
        }
        if (p.v18Ratings?.pitching && src.game_ratings?.pitching) {
          p.v18Ratings.pitching.stamina_proxy = src.game_ratings.pitching.stamina_proxy;
        }
      }

      // 불펜/마무리 투수가 선발 로테이션에 잘못 들어가 있는 경우 불펜으로 이동하고 실선발 투수로 보충
      for (const tid of TEAM_IDS) {
        const ts = career.teams[tid];
        if (!ts) continue;
        const misInRot = ts.rotationOrder.filter((pid) => {
          const pl = career.players[pid];
          return pl && (pl.position === 'RP' || pl.position === 'CL' || (pl.pitchRole && pl.pitchRole !== '선발'));
        });
        if (misInRot.length > 0) {
          ts.rotationOrder = ts.rotationOrder.filter((pid) => !misInRot.includes(pid));
          for (const rid of misInRot) {
            if (!ts.bullpenOrder.includes(rid)) {
              const rpl = career.players[rid];
              if (rpl?.pitchRole === '마무리' || rpl?.position === 'CL') {
                ts.bullpenOrder.unshift(rid);
              } else {
                ts.bullpenOrder.splice(Math.min(1, ts.bullpenOrder.length), 0, rid);
              }
            }
          }
          // 선발 로테이션 5인 보충
          const spCandidates = Object.values(career.players)
            .filter(
              (pl) =>
                pl.teamId === tid &&
                pl.role === '투수' &&
                (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
                !isMilitaryServing(pl.militaryStatus) &&
                !ts.rotationOrder.includes(pl.id) &&
                pl.position === 'SP'
            )
            .sort((a, b) => b.ability - a.ability);
          for (const sp of spCandidates) {
            if (ts.rotationOrder.length >= 5) break;
            const wasMinor = sp.rosterTier !== '1군';
            sp.rosterTier = '1군';
            sp.gameDayActive = true;
            sp.pitchRole = '선발';
            ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== sp.id);
            ts.rotationOrder.push(sp.id);
            // 2군 선발 콜업으로 1군 28인 한도를 초과한 경우 최하위 비핵심 불펜 1명 2군 조정
            if (wasMinor) {
              const cur1st = Object.values(career.players).filter(
                (pl) => pl.teamId === tid && pl.rosterTier === '1군' && !isMilitaryServing(pl.militaryStatus)
              );
              if (cur1st.length > 28) {
                const trimRel = cur1st
                  .filter(
                    (pl) =>
                      pl.id !== sp.id &&
                      pl.role === '투수' &&
                      !ts.rotationOrder.includes(pl.id) &&
                      pl.pitchRole !== '마무리' &&
                      pl.pitchRole !== '셋업맨' &&
                      pl.category === '국내'
                  )
                  .sort((a, b) => a.ability - b.ability)[0];
                if (trimRel) {
                  trimRel.rosterTier = '2군';
                  trimRel.gameDayActive = false;
                  ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== trimRel.id);
                }
              }
            }
          }
        }
      }

      career.databaseVersion = 'v26_feedback_roles_military_fa';
    }

    // v27: 전체 실제 선수 OVR/POT 및 세부 능력치 통합 재평가 1회 안전 마이그레이션
    // - 엄상빈(48/48 → 64/72) 포함 10개 구단 전체 실제 선수 개별 재평가 + 세부 스탯 공식 일치
    // - 인게임 에디터로 사용자가 직접 수정한 선수(editorOriginals.players 등록)는 절대 덮어쓰지 않음
    // - 기존 세이브의 시즌 중 성장/노쇠화 변동분(liveDelta), 계약, 경기 성적, 소속팀 이동은 100% 보존
    if (career.season >= 2027 && getDatabaseVersionRank(career.databaseVersion) < 27) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || !src.rebalance_v27) continue;

        const r27 = src.rebalance_v27;
        // 기존 세이브에서 이미 진행된 시즌 성장/하락분 보존
        const liveDelta = Math.max(-10, Math.min(10, p.ability - r27.prev_ovr));
        const nextPot = Math.max(40, Math.min(99, r27.new_pot));
        const nextOvr = Math.max(38, Math.min(nextPot, r27.new_ovr + (career.gamesPlayed > 0 || career.season > 2027 ? liveDelta : 0)));
        p.ability = nextOvr;
        p.potential = Math.max(nextOvr, nextPot);
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: src.game_ratings?.batting ? { ...src.game_ratings.batting } : null,
          pitching: src.game_ratings?.pitching ? { ...src.game_ratings.pitching } : null,
        };
        if (p.v18Evaluation) {
          p.v18Evaluation.ovr = p.ability;
          p.v18Evaluation.pot = p.potential;
          p.v18Evaluation.basis = 'recalibrated_v27_unified_rating_engine';
          p.v18Evaluation.potential_range = [p.ability, p.potential];
        }
        p.rebalanceMeta = {
          prevOvr: r27.prev_ovr,
          prevPot: r27.prev_pot,
          newOvr: r27.new_ovr,
          newPot: r27.new_pot,
          ovrDelta: r27.ovr_delta,
          potDelta: r27.pot_delta,
          tier: r27.tier,
          reason: r27.reason,
        };
      }
      career.databaseVersion = 'v27_unified_player_ratings';
    }

    // v28: OOTP 스타일 세부 능력치 시스템 마이그레이션 (기존 세이브 선수 ID·계약·기록·소속팀·에디터 수정 100% 보존)
    if (getDatabaseVersionRank(career.databaseVersion) < 28) {
      ensureCareerOotpRatingsInPlace(career);
      career.databaseVersion = 'v28_ootp_detailed_ratings';
    } else {
      // 신규 영입/생성 선수 중 ootpRatings 누락분 안전 보정
      ensureCareerOotpRatingsInPlace(career);
    }

    // v29: 전 구단 실제 KBO 1군 인정 연차(serviceYears) 및 1군 등록일수 현실화 마이그레이션
    // (기존 구단 근속 +1 오용으로 인한 25세 8년차·26세 9년차·이적 베테랑 저연차 오류 일괄 정상화, 에디터 수정 선수 보존)
    if (getDatabaseVersionRank(career.databaseVersion) < 29) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const seasonsElapsedSince2027 = Math.max(0, (career.season ?? 2027) - 2027);
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src) continue;
        const origTeamId: TeamId = V18_TEAM_MAP[src.team] ?? p.teamId;
        const { birthYear, birthDate } = computeAgeFor2027(src, '2027-01-01');
        const hist =
          p.historicalSeasons && p.historicalSeasons.length > 0
            ? p.historicalSeasons
            : buildHistoricalSeasonsFromRaw(src);
        const base2027 = computeLegacyServiceYearsV60(
          src,
          origTeamId,
          p.role,
          birthYear,
          birthDate,
          hist
        );
        const seasonCompletedForV29 = Boolean(
          career.lastServiceCreditedSeason === (career.season ?? 2027) ||
            (career.gamesPlayed >= (career.totalRegularGames || 144) &&
              (career.phase === 'POSTSEASON' ||
                (career.phase === 'OFFSEASON' &&
                  career.offseasonRolledOverSeason !== (career.season ?? 2027))))
        );
        const completedOffsetV29 = seasonCompletedForV29 && p.rosterTier === '1군' ? 1 : 0;
        const nextSy =
          seasonsElapsedSince2027 > 0 && p.rosterTier === '1군'
            ? base2027 + seasonsElapsedSince2027 + completedOffsetV29
            : base2027 + completedOffsetV29;
        p.serviceYears = Math.max(0, nextSy);
        const bonusDaysV29 = Math.max(0, p.nationalTeamBonusDays ?? 0);
        const minDaysV29 = p.serviceYears * 145 + bonusDaysV29;
        const inSeasonCarry =
          !seasonCompletedForV29 && career.gamesPlayed > 0 && p.rosterTier === '1군'
            ? Math.min(144, career.gamesPlayed)
            : 0;
        p.registrationDays = Math.max(minDaysV29, minDaysV29 + inSeasonCarry);
      }
      const v29SeasonCompleted = Boolean(
        career.lastServiceCreditedSeason === (career.season ?? 2027) ||
          (career.gamesPlayed >= (career.totalRegularGames || 144) &&
            (career.phase === 'POSTSEASON' ||
              (career.phase === 'OFFSEASON' &&
                career.offseasonRolledOverSeason !== (career.season ?? 2027))))
      );
      sanitizePlayerAgeAndServiceYearsInPlace(career.players, career.season ?? 2027, {
        seasonCompleted: v29SeasonCompleted,
      });
      career.databaseVersion = 'v29_realistic_service_years';
    }

    // v30: 힐리어도 외야수(LF/CF/RF) 포지션 교정 + 강백후·최형욱·김현서·김재우·전준욱 전담 DH 포지션 마이그레이션
    if (getDatabaseVersionRank(career.databaseVersion) < 30) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      let anyPositionChanged = false;
      for (const p of Object.values(career.players)) {
        if (p.role !== '타자' || editorTouchedIds.has(p.id)) continue;
        const ov = findVerifiedPositionOverride(p.teamId, p.name);
        if (!ov) continue;
        p.position = ov.position;
        p.secondaryPositions = [...ov.secondaryPositions];
        p.positionProficiency = {
          ...(p.positionProficiency ?? {}),
          ...ov.positionProficiency,
        };
        ensurePlayerPositionProficiencyInPlace(p);
        ensurePlayerOotpRatingsInPlace(p);
        anyPositionChanged = true;
      }
      if (anyPositionChanged) {
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v30_hilliard_of_and_dh_position';
    }

    // v31: 한화 이글스 동명이인 투수 박준용(2002-06-03생 · 청운대 · 육성선수) 추가 및 기존 박준용(2003-03-02생 · 세광고) 출신교 구분 보완
    if (career.season >= 2027 && getDatabaseVersionRank(career.databaseVersion) < 31) {
      // 기존 2003년생 박준용(세광고) 출신교 보완
      for (const p of Object.values(career.players)) {
        if (p.name === '박준용' && (p.birthYear === 2003 || p.birthDate === '2003-03-02')) {
          if (!p.school) p.school = '세광고';
          if (!p.draftYear) p.draftYear = 2022;
        }
      }
      const hasParkJunyoung2002 = Object.values(career.players).some(
        (p) =>
          p.id === '2026-HH-PJY-2002' ||
          p.permanentId === 'KBO-PL-820603' ||
          (p.name === '박준용' && (p.birthYear === 2002 || p.birthDate === '2002-06-03'))
      );
      if (!hasParkJunyoung2002) {
        const usedHhNums = new Set(
          Object.values(career.players)
            .filter((p) => p.teamId === '한화' && typeof p.uniformNumber === 'number')
            .map((p) => p.uniformNumber!)
        );
        let devNum = 105;
        while (usedHhNums.has(devNum) && devNum < 139) devNum++;
        const pjy2002 = buildHanwhaParkJunyoung2002Player(
          career.currentDate ?? `${career.season}-01-01`,
          career.season,
          devNum
        );
        career.players[pjy2002.id] = pjy2002;
      }
      career.databaseVersion = 'v31_hanwha_park_junyoung_2002';
    }

    // v32: KBO 10개 구단 전체 선수 등번호를 공식 2026 KBO 등록 등번호 기준으로 일괄 교정 (사용자 에디터 편집 선수는 보존)
    if (getDatabaseVersionRank(career.databaseVersion) < 32) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      reassignVerifiedUniformNumbersInPlace(career.players, { editorTouchedIds });
      career.databaseVersion = 'v32_verified_2026_kbo_uniform_numbers';
    }

    // v33: 한화 동명이인 투수 표기 구분 -> 박준용(2002) / 박준용(2003)
    if (getDatabaseVersionRank(career.databaseVersion) < 33) {
      for (const p of Object.values(career.players)) {
        if (
          p.id === '2026-HH-PJY-2002' ||
          p.permanentId === 'KBO-PL-820603' ||
          ((p.name === '박준용' || p.name === '박준용(2002)') &&
            (p.birthYear === 2002 || p.birthDate === '2002-06-03'))
        ) {
          p.name = '박준용(2002)';
        } else if (
          p.id === 'v15-0076' ||
          p.v18SourceId === 'v15-0076' ||
          p.permanentId === 'KBO-PL-162914' ||
          ((p.name === '박준용' || p.name === '박준용(2003)') &&
            (p.birthYear === 2003 || p.birthDate === '2003-03-02'))
        ) {
          p.name = '박준용(2003)';
          if (!p.school) p.school = '세광고';
          if (!p.draftYear) p.draftYear = 2022;
        }
      }
      career.databaseVersion = 'v33_hanwha_park_junyoung_name_labels';
    }

    // v34: 키움 하현성(D2027-001) 투타겸업(TWP) 공식 반영 (좌투좌타 · 194cm/88kg · 투구/타격 세부능력치 동시 보유)
    if (getDatabaseVersionRank(career.databaseVersion) < 34) {
      for (const p of Object.values(career.players)) {
        if (
          p.id === 'D2027-001' ||
          p.v18SourceId === 'D2027-001' ||
          (p.name === '하현성' && (p.birthDate === '2008-03-09' || p.school === '부산고'))
        ) {
          p.isTwoWay = true;
          p.throws = 'L';
          p.bats = 'L';
          p.heightCm = p.heightCm ?? 194;
          p.weightKg = p.weightKg ?? 88;
          p.twoWaySecondaryPosition = p.role === '투수' ? 'RF' : 'SP';
          if (!p.twoWayAltStats) {
            p.twoWayAltStats = p.role === '투수' ? emptyBatterStats(false) : emptyPitcherStats(false);
          }
          p.secondaryPositions = Array.from(new Set<Position>([...(p.secondaryPositions ?? []), 'RF', 'LF', '1B']));
          p.positionProficiency = {
            ...(p.positionProficiency ?? {}),
            RF: Math.max(p.positionProficiency?.RF ?? 0, 82),
            LF: Math.max(p.positionProficiency?.LF ?? 0, 66),
            '1B': Math.max(p.positionProficiency?.['1B'] ?? 0, 62),
          };
          p.v18Ratings = {
            overall: p.v18Ratings?.overall ?? p.ability,
            potential: p.v18Ratings?.potential ?? p.potential,
            batting: p.v18Ratings?.batting ?? {
              contact: 58,
              power: 57,
              discipline: 58,
              avoid_k: 58,
              steal_production: 40,
              availability: 59,
              fielding: 54,
              arm: 51,
              speed: 45,
              injury_resistance: 45,
              overall_offense: 55,
            },
            pitching: p.v18Ratings?.pitching ?? {
              stuff: 62,
              control: 51,
              hr_prevention: 56,
              stamina_proxy: 64,
              run_prevention: 55,
              traffic_control: 53,
              clutch: 56,
              injury_resistance: 48,
              overall_pitching: 56,
            },
          };
          p.ootpRatings = undefined;
          ensurePlayerOotpRatingsInPlace(p);
        }
      }
      career.databaseVersion = 'v34_ha_hyeonseung_two_way';
    }

    // v35: 외국인·국내 주전·저연차 신인 OVR/POT 밸런스 보정 + 만 28세+ 비현실적 POT 갭 상한 + 손주용 SP 전환 (기존 세이브 1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 35) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const v35TargetNames = new Set([
        '베니지아누', '브룩즈', '에르난데즈', '사우아', '와일즈', '치리노즈', '플렉슨',
        '엄상빈', '최승영', '정해용', '손주용', '신민제', '홍창규', '박동완', '김영용',
        '문현범', '손아석', '박준훈', '양우준', '올렌', '힐리어도', '카스트라', '잭로고',
        '최원진', '조병훈', '곽범', '성영태', '박준선', '박재훈', '김민종',
      ]);
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || !src.game_ratings) continue;

        let touched = false;
        if (v35TargetNames.has(p.name)) {
          p.ability = src.game_ratings.overall;
          p.potential = Math.max(p.ability, src.game_ratings.potential);
          p.v18Ratings = {
            overall: p.ability,
            potential: p.potential,
            batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
            pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
          };
          if (p.name === '손주용' && p.role === '투수') {
            p.position = 'SP';
            p.pitchRole = '선발';
          }
          touched = true;
        }

        // 만 28세 이상 중고참 POT 갭 상한 (28~29세 +4, 30~32세 +2, 33세+ +0)
        if (p.age >= 28 && p.rosterTier !== '은퇴') {
          const maxGap = p.age >= 33 ? 0 : p.age >= 30 ? 2 : 4;
          const cappedPot = Math.max(p.ability, Math.min(p.potential, p.ability + maxGap));
          if (cappedPot !== p.potential) {
            p.potential = cappedPot;
            if (p.v18Ratings) p.v18Ratings.potential = cappedPot;
            touched = true;
          }
        }

        if (touched) {
          p.ootpRatings = undefined;
          ensurePlayerOotpRatingsInPlace(p);
        }
      }
      career.databaseVersion = 'v35_ovr_pot_balance_patch';
    }

    // v36: 실제 2026 KBO 정규시즌 공식 성적 대조 기반 33명 OVR/POT 재보정 (기존 세이브 1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 36) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const v36Targets = new Set([
        '힐리어도', '카스트라', '최원진', '박재훈', '박준선', '문정범', '송찬준', '박승균', '김민섭',
        '최민식', '이승문', '김정욱', '김민종', '배제승', '김진우', '성영태', '이영한', '김진서',
        '홍창규', '신민제', '윤동휘', '전준욱', '박동완', '문보강',
        '정우준', '정해용', '이의린', '베니지아누', '최승영', '이정영', '송승규', '이로우', '오원식',
      ]);
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id) || !v36Targets.has(p.name)) continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || !src.game_ratings) continue;
        p.ability = src.game_ratings.overall;
        p.potential = Math.max(p.ability, src.game_ratings.potential);
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
          pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
        };
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }
      career.databaseVersion = 'v36_2026_stats_rebalance';
    }

    // v37: 2026 KBO 공식 성적 2차 대조 기반 26명 OVR/POT 추가 보정 (기존 세이브 1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 37) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const v37Targets = new Set([
        '류현일', '서건찬', '조수현', '고명진', '전의선', '김웅범',
        '배찬성', '신영욱', '전준필', '박시완', '이준현', '문승완', '이태준', '이건우',
        '김영용', '브룩즈', '손아석', '한유준', '손호용',
        '치리노즈', '류진우', '한승현', '최지빈', '원태일', '네이르', '후라드',
      ]);
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id) || !v37Targets.has(p.name)) continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || !src.game_ratings) continue;
        p.ability = src.game_ratings.overall;
        p.potential = Math.max(p.ability, src.game_ratings.potential);
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
          pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
        };
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }
      career.databaseVersion = 'v37_2026_stats_rebalance_r2';
    }

    // v38: 2026 KBO 중표본 투수 고평가 8명(유망주 POT 유지) & 중표본 활약 저평가 7명 보정 (기존 세이브 1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 38) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const v38Targets = new Set([
        '김서훈', '문동준', '정현욱', '배재진', '김재용', '이상도', '백정훈', '장지호',
        '박정혁', '한지연', '김성용', '장준완', '이재휘', '윤태후', '권민균',
      ]);
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id) || !v38Targets.has(p.name)) continue;
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || !src.game_ratings) continue;
        p.ability = src.game_ratings.overall;
        p.potential = Math.max(p.ability, src.game_ratings.potential);
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
          pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
        };
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }
      career.databaseVersion = 'v38_2026_midsample_rebalance';
    }

    // v39: 개막 전(gamesPlayed===0) 기존 세이브의 핵심 에이스 2군 누락 및 저OVR 2027 신인 1군 편성 안전 보정
    if (getDatabaseVersionRank(career.databaseVersion) < 39) {
      if (career.gamesPlayed === 0 && career.season === 2027) {
        const isRaw2027Rookie = (p: Player): boolean =>
          Boolean((p.v18SourceId?.startsWith('D2027-') || p.draftYear === 2027) && p.ability < 55);

        for (const tid of TEAM_IDS) {
          const team = career.teams[tid];
          if (!team) continue;
          const teamPlayers = Object.values(career.players).filter(
            (p) =>
              p.teamId === tid &&
              p.rosterTier !== 'FA' &&
              p.rosterTier !== '은퇴' &&
              p.rosterTier !== '해외이적' &&
              !isMilitaryServing(p.militaryStatus) &&
              !p.injury
          );

          // 1) 2군에 방치된 OVR 75+ 비군복무 투수(손주용·문동준 등)를 1군 최하위 투수와 안전 스왑
          const buriedAcePitchers = teamPlayers
            .filter((p) => p.role === '투수' && p.rosterTier === '2군' && p.ability >= 75)
            .sort((a, b) => b.ability - a.ability);
          for (const ace of buriedAcePitchers) {
            const swapOut = teamPlayers
              .filter(
                (p) =>
                  p.role === '투수' &&
                  p.rosterTier === '1군' &&
                  p.ability < ace.ability - 3 &&
                  p.position !== 'CL'
              )
              .sort((a, b) => a.ability - b.ability)[0];
            if (!swapOut) break;
            swapOut.rosterTier = '2군';
            swapOut.gameDayActive = false;
            ace.rosterTier = '1군';
            ace.gameDayActive = true;
            const rotIdx = team.rotationOrder.indexOf(swapOut.id);
            if (rotIdx >= 0) {
              team.rotationOrder[rotIdx] = ace.id;
              ace.position = 'SP';
              ace.pitchRole = '선발';
            } else {
              const bpIdx = team.bullpenOrder.indexOf(swapOut.id);
              if (bpIdx >= 0) {
                team.bullpenOrder[bpIdx] = ace.id;
                ace.position = 'RP';
                ace.pitchRole = '롱릴리프';
              }
            }
          }

          // 2) 1군에 편성된 저OVR(55 미만) 2027 신인(김동진·김민환 등)을 동일 역할 최상위 2군 자원과 안전 스왑
          const lowRookiesIn1st = teamPlayers.filter(
            (p) => p.rosterTier === '1군' && isRaw2027Rookie(p)
          );
          for (const rk of lowRookiesIn1st) {
            const replacement = teamPlayers
              .filter(
                (p) =>
                  p.role === rk.role &&
                  p.rosterTier === '2군' &&
                  !isRaw2027Rookie(p) &&
                  p.ability >= rk.ability + 5
              )
              .sort((a, b) => b.ability - a.ability)[0];
            if (!replacement) continue;
            rk.rosterTier = '2군';
            rk.gameDayActive = false;
            replacement.rosterTier = '1군';
            replacement.gameDayActive = true;
            const rotIdx = team.rotationOrder.indexOf(rk.id);
            if (rotIdx >= 0) {
              team.rotationOrder[rotIdx] = replacement.id;
              replacement.position = 'SP';
              replacement.pitchRole = '선발';
            }
            const bpIdx = team.bullpenOrder.indexOf(rk.id);
            if (bpIdx >= 0) {
              team.bullpenOrder[bpIdx] = replacement.id;
              replacement.position = 'RP';
            }
            const benchIdx = team.benchOrder.indexOf(rk.id);
            if (benchIdx >= 0) {
              team.benchOrder[benchIdx] = replacement.id;
            }
          }
        }
      }
      career.databaseVersion = 'v39_roster_ace_rookie_fix';
    }

    // v40: 개막 전(gamesPlayed===0) 기존 세이브의 10개 구단 개막 선발 라인업 현실 KBO 타순·포지션 반영 (진행 중 세이브 타순은 보존)
    if (getDatabaseVersionRank(career.databaseVersion) < 40) {
      if (career.gamesPlayed === 0 && career.season === 2027) {
        applyRealisticOpeningLineupsInPlace(career);
      }
      career.databaseVersion = 'v40_realistic_opening_lineups';
    }

    // v41: 기존 세이브에서 키움 외국인 4인 초과(브룩즈 중복 보유) 시 KBO 3+1 정원 안전 보정
    if (getDatabaseVersionRank(career.databaseVersion) < 41) {
      const kiwoomForeigns = Object.values(career.players).filter(
        (p) =>
          p.teamId === '키움' &&
          p.category === '외국인' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== '제외후보'
      );
      const brooks = career.players['v15-0614'];
      if (
        kiwoomForeigns.length > 3 &&
        brooks &&
        brooks.teamId === '키움' &&
        brooks.rosterTier !== 'FA' &&
        brooks.rosterTier !== '은퇴' &&
        brooks.rosterTier !== '해외이적' &&
        brooks.rosterTier !== '제외후보'
      ) {
        brooks.rosterTier = '제외후보';
        brooks.gameDayActive = false;
        brooks.uniformNumber = undefined;
        brooks.formerTeamId = '키움';
        brooks.releasedAfter2026 = true;
        brooks.releaseDate = '2026-11-30';
        brooks.releaseNote = '2026시즌 종료 후 재계약 불가 (키움 외국인 3인 정원 확정)';
        brooks.contract.status = '만료';
        brooks.contract.yearsRemaining = 0;
        brooks.contract.isFAEligible = false;
        const wt = career.teams['키움'];
        if (wt) {
          wt.lineupOrder = wt.lineupOrder.filter((id) => id !== brooks.id);
          wt.benchOrder = wt.benchOrder.filter((id) => id !== brooks.id);
          if (wt.lineupPositions) delete wt.lineupPositions[brooks.id];
          const top2Bat = Object.values(career.players)
            .filter(
              (p) =>
                p.teamId === '키움' &&
                p.role === '타자' &&
                p.rosterTier === '2군' &&
                !isMilitaryServing(p.militaryStatus) &&
                !p.injury
            )
            .sort((a, b) => b.ability - a.ability)[0];
          if (top2Bat) {
            top2Bat.rosterTier = '1군';
            top2Bat.gameDayActive = true;
            if (!wt.benchOrder.includes(top2Bat.id)) wt.benchOrder.push(top2Bat.id);
          }
          if (career.gamesPlayed === 0 && career.season === 2027) {
            applyRealisticOpeningLineupsInPlace(career, ['키움']);
          }
          reconcileAllTeamsLineupPositionsInPlace(career);
        }
      }
      career.databaseVersion = 'v41_kiwoom_foreign_cap_and_offseason_roster';
    }

    // v42: 롯데 박찬훈 통산 1군 182PA 소표본 과평가 보정 (OVR 74→64, POT 82→73, 세부능력치 현실화)
    if (getDatabaseVersionRank(career.databaseVersion) < 42) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        if (p.v18SourceId !== '2026-LT-60' && !(p.name === '박찬훈' && p.birthYear === 2002)) {
          continue;
        }
        const src = V18_BY_SOURCE_ID.get('2026-LT-60');
        if (!src || !src.game_ratings) continue;
        p.ability = src.game_ratings.overall;
        p.potential = Math.max(p.ability, src.game_ratings.potential);
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
          pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
        };
        if (p.v18Evaluation) {
          p.v18Evaluation.ovr = p.ability;
          p.v18Evaluation.pot = p.potential;
        }
        if (src.rebalance_v27) {
          p.rebalanceMeta = {
            prevOvr: src.rebalance_v27.prev_ovr,
            prevPot: src.rebalance_v27.prev_pot,
            newOvr: src.rebalance_v27.new_ovr,
            newPot: src.rebalance_v27.new_pot,
            ovrDelta: src.rebalance_v27.ovr_delta,
            potDelta: src.rebalance_v27.pot_delta,
            tier: src.rebalance_v27.tier,
            reason: src.rebalance_v27.reason,
          };
        }
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }
      if (career.gamesPlayed === 0 && career.season === 2027) {
        applyRealisticOpeningLineupsInPlace(career, ['롯데']);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v42_lotte_park_chanhyung_rebalance';
    }

    // v43: 한화 이글스 선수단 1군·2군·육성·대기(상무)·FA 실제 2025~2026 KBO 성적 기반 현실 능력치 일괄 보정 (1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 43) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const sangmuHanwhaOverrides: Record<string, { ability: number; potential: number }> = {
        'sangmu-real-한화-3': { ability: 68, potential: 78 }, // 김기종
        'sangmu-real-한화-4': { ability: 64, potential: 72 }, // 이상현
      };

      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;

        // 1) 상무 복무(대기) 한화 선수 보정 (전역 후 성장 완료 선수·가상 신인 덮어쓰기 방지)
        const sangmuOv =
          p.rosterTier === '대기' && p.originType !== 'virtual'
            ? (sangmuHanwhaOverrides[p.id] ??
              (p.teamId === '한화' && p.name === '김기종'
                ? sangmuHanwhaOverrides['sangmu-real-한화-3']
                : p.teamId === '한화' && p.name === '이상현'
                  ? sangmuHanwhaOverrides['sangmu-real-한화-4']
                  : undefined))
            : undefined;
        if (sangmuOv) {
          p.ability = sangmuOv.ability;
          p.potential = Math.max(p.ability, sangmuOv.potential);
          p.ootpRatings = undefined;
          ensurePlayerOotpRatingsInPlace(p);
          continue;
        }

        // 2) 육성선수 동명이인 박준용(2002) 보정
        if (p.id === '2026-HH-PJY-2002' || (p.teamId === '한화' && p.name === '박준용(2002)')) {
          p.ability = 51;
          p.potential = 68;
          p.recent3YrScore = 51;
          p.ootpRatings = undefined;
          ensurePlayerOotpRatingsInPlace(p);
          continue;
        }

        // 3) v18 DB 한화 선수단(1군·2군·육성·한화 FA) 보정
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (!src || !src.game_ratings) continue;
        if (src.team !== '한화' && src.team !== 'HH') continue;
        if (src.rebalance_v27?.tier !== 'hanwha_v43_realistic_2026_stats') continue;

        p.ability = src.game_ratings.overall;
        p.potential = Math.max(p.ability, src.game_ratings.potential);
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
          pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
        };
        if (p.v18Evaluation) {
          p.v18Evaluation.ovr = p.ability;
          p.v18Evaluation.pot = p.potential;
        }
        if (src.rebalance_v27) {
          p.rebalanceMeta = {
            prevOvr: src.rebalance_v27.prev_ovr,
            prevPot: src.rebalance_v27.prev_pot,
            newOvr: src.rebalance_v27.new_ovr,
            newPot: src.rebalance_v27.new_pot,
            ovrDelta: src.rebalance_v27.ovr_delta,
            potDelta: src.rebalance_v27.pot_delta,
            tier: src.rebalance_v27.tier,
            reason: src.rebalance_v27.reason,
          };
        }
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }

      // 개막 전(gamesPlayed === 0) 한화 세이브는 왕옌창 선발 로테이션 및 개막 라인업 자연 반영
      if (career.gamesPlayed === 0 && career.season === 2027) {
        const hhTeam = career.teams['한화'];
        const wang = career.players['v15-0080'];
        if (
          hhTeam &&
          wang &&
          wang.teamId === '한화' &&
          wang.rosterTier === '1군' &&
          !hhTeam.rotationOrder.includes(wang.id)
        ) {
          const weakestSpId = [...hhTeam.rotationOrder]
            .filter((id) => career.players[id])
            .sort((a, b) => (career.players[a]?.ability ?? 0) - (career.players[b]?.ability ?? 0))[0];
          if (weakestSpId && (career.players[weakestSpId]?.ability ?? 0) < wang.ability) {
            const rotIdx = hhTeam.rotationOrder.indexOf(weakestSpId);
            const bpIdx = hhTeam.bullpenOrder.indexOf(wang.id);
            const demotedSp = career.players[weakestSpId];
            if (rotIdx >= 0 && demotedSp) {
              hhTeam.rotationOrder[rotIdx] = wang.id;
              wang.position = 'SP';
              wang.pitchRole = '선발';
              demotedSp.position = 'RP';
              demotedSp.pitchRole = '롱릴리프';
              if (bpIdx >= 0) {
                hhTeam.bullpenOrder[bpIdx] = weakestSpId;
              } else if (!hhTeam.bullpenOrder.includes(weakestSpId)) {
                hhTeam.bullpenOrder.push(weakestSpId);
              }
            }
          }
        }
        applyRealisticOpeningLineupsInPlace(career, ['한화']);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v43_hanwha_realistic_ratings';
    }

    // v44: 나머지 9개 구단(LG·키움·NC·KIA·KT·두산·롯데·SSG·삼성) 1군·2군·육성·대기(상무) 능력치·세부능력치·구종·투타·특성 일괄 현실 보정 (1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 44) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const sangmuBySourceId = new Map(
        REAL_2026_SANGMU_PHOENIX_ROSTER.filter((s) => Boolean(s.sourcePlayerId)).map((s) => [
          s.sourcePlayerId!,
          s,
        ])
      );
      const sangmuByTeamName = new Map(
        REAL_2026_SANGMU_PHOENIX_ROSTER.map((s) => [`${s.originalTeamId}:${s.name}`, s])
      );

      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;

        let ratingsChanged = false;

        // 1) 상무(대기) 선수 능력치·포지션 동기화 (상무 시드 우선, v18 DB 덮어쓰기 방지)
        const sangmuSeed =
          (p.v18SourceId ? sangmuBySourceId.get(p.v18SourceId) : undefined) ??
          sangmuByTeamName.get(`${p.teamId}:${p.name}`);
        let sangmuSeedApplied = false;
        if (sangmuSeed && p.rosterTier === '대기' && p.originType !== 'virtual') {
          p.ability = sangmuSeed.ability;
          p.potential = Math.max(p.ability, sangmuSeed.potential);
          p.position = sangmuSeed.position;
          if (sangmuSeed.pitchRole) p.pitchRole = sangmuSeed.pitchRole;
          sangmuSeedApplied = true;
          ratingsChanged = true;
        }

        // 2) v18 DB 9개 구단 보정 대상 선수 OVR/POT/세부능력치 동기화
        const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
        if (
          !sangmuSeedApplied &&
          src &&
          src.game_ratings &&
          src.rebalance_v27?.tier === 'kbo_9teams_v44_realistic_2026_stats'
        ) {
          p.ability = src.game_ratings.overall;
          p.potential = Math.max(p.ability, src.game_ratings.potential);
          p.v18Ratings = {
            overall: p.ability,
            potential: p.potential,
            batting: src.game_ratings.batting ? structuredClone(src.game_ratings.batting) : null,
            pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
          };
          if (p.v18Evaluation) {
            p.v18Evaluation.ovr = p.ability;
            p.v18Evaluation.pot = p.potential;
          }
          p.rebalanceMeta = {
            prevOvr: src.rebalance_v27.prev_ovr,
            prevPot: src.rebalance_v27.prev_pot,
            newOvr: src.rebalance_v27.new_ovr,
            newPot: src.rebalance_v27.new_pot,
            ovrDelta: src.rebalance_v27.ovr_delta,
            potDelta: src.rebalance_v27.pot_delta,
            tier: src.rebalance_v27.tier,
            reason: src.rebalance_v27.reason,
          };
          ratingsChanged = true;
        }

        // 3) 검증된 우투좌투·우타좌타 동기화
        if (p.originType !== 'virtual') {
          if (p.role === '타자') {
            const batHand = lookupRealKboBatterHandedness(p.name, p.teamId, p.id);
            if (batHand) {
              p.throws = batHand.throws;
              p.bats = batHand.bats;
            }
          } else {
            const pitHand = lookupRealKboPitcherHandedness(p.name, p.teamId, p.id);
            if (pitHand) {
              p.throws = pitHand.throws;
              p.bats = pitHand.bats ?? pitHand.throws;
            }
          }
        }

        // 4) 실존 KBO 선수 현실 특성(hiddenTrait) 및 성장곡선 동기화
        const traitSpec = lookupRealKboPlayerTrait(p);
        if (traitSpec) {
          p.hiddenTrait = traitSpec.hiddenTrait;
          if (traitSpec.growthCurveProfile) {
            p.growthCurveProfile = traitSpec.growthCurveProfile;
          }
        }

        // 5) 세부능력치 및 구종 프로필 재동기화 (보정 대상 선수 및 투수 구종 보강 반영)
        if (ratingsChanged || p.role === '투수') {
          if (p.role === '투수') {
            p.pitchRepertoire = undefined;
          }
          p.ootpRatings = undefined;
          ensurePlayerOotpRatingsInPlace(p);
        }
      }

      if (career.gamesPlayed === 0 && career.season === 2027) {
        applyRealisticOpeningLineupsInPlace(career);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v44_kbo_9teams_full_realistic_recalibration';
    }

    // v45: 동일 구단 동명이인 4쌍 표기 구분(김민종(2004)·김선범(2008)·이호문(2008)·김현서(2007)) 및 한화 개막 라인업 동기화
    const isLegacyPreV45Save = getDatabaseVersionRank(career.databaseVersion) < 45;
    if (isLegacyPreV45Save) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const homonymNameBySourceId: Record<string, string> = {
        '2026-SSG-5': '김민종(2004)',
        'D2027-043': '김선범(2008)',
        'D2027-003': '이호문(2008)',
        'v15-0450': '김현서(2007)',
      };
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        const targetName = p.v18SourceId ? homonymNameBySourceId[p.v18SourceId] : undefined;
        if (targetName) {
          p.name = targetName;
        }
      }
      if (career.gamesPlayed === 0 && career.season === 2027) {
        applyRealisticOpeningLineupsInPlace(career, ['한화']);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v45_homonym_labels_and_hanwha_opening_lineup';
    }

    // v46: 한화 이글스 노시훈 2027~2037 11년 총액 307억 원 비FA 다년계약 현실 반영 (1회 안전 마이그레이션)
    // - 기존 세이브에서 사용자가 에디터로 수정·트레이드·재계약한 경우는 덮어쓰지 않고, 구 2027 1년 보류선수 계약 상태일 때만 반영
    if (getDatabaseVersionRank(career.databaseVersion) < 46) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const curSeason = career.season ?? 2027;
      const isPreRolloverOffseason =
        career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== curSeason;
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === 'FA') continue;
        const entry = findReal2027NonFaMultiYearContract({
          v18SourceId: p.v18SourceId,
          kboOfficialId: p.kboOfficialId,
          name: p.name,
          teamId: p.teamId,
        });
        if (!entry) continue;
        if (p.teamId !== entry.teamId) continue;
        if (curSeason < entry.startSeason || curSeason > entry.endSeason) continue;
        const isLegacyPlaceholderContract =
          (p.contract.years ?? 1) <= 1 &&
          !p.contract.pendingExtension &&
          !p.signedAsFaSeason &&
          (!p.contract.note || p.contract.note.includes('보류선수'));
        if (!isLegacyPlaceholderContract) continue;
        const yearsRemaining = isPreRolloverOffseason
          ? Math.max(0, entry.endSeason - curSeason)
          : Math.max(1, entry.endSeason - curSeason + 1);
        p.contract = {
          status: yearsRemaining > 0 ? '확정' : '만료',
          currency: 'KRW',
          years: entry.years,
          yearsRemaining,
          annualSalary: entry.annualSalary,
          signingBonus: entry.signingBonus,
          totalValue: entry.totalValue,
          startSeason: entry.startSeason,
          endSeason: entry.endSeason,
          isFAEligible: false,
          faGrade: null,
          note: entry.note,
        };
      }
      career.databaseVersion = 'v46_noh_sihwan_non_fa_multiyear_contract';
    }

    // v47: 롯데 자이언츠 윤성범 최고 구속 160km/h · 포심/포크볼/슬라이더 구종 및 OVR 63 / POT 79 현실 반영 (1회 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 47) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      for (const p of Object.values(career.players)) {
        if (editorTouchedIds.has(p.id)) continue;
        const isYoonSungbin =
          p.v18SourceId === 'v15-0393' ||
          p.kboOfficialId === '67588' ||
          (p.name === '윤성범' && p.teamId === '롯데' && p.role === '투수');
        if (!isYoonSungbin) continue;
        const src = V18_BY_SOURCE_ID.get('v15-0393');
        if (!src || !src.game_ratings) continue;
        p.bats = 'R';
        p.throws = 'R';
        p.ability = Math.max(p.ability, src.game_ratings.overall);
        p.potential = Math.max(p.ability, Math.max(p.potential, src.game_ratings.potential));
        p.v18Ratings = {
          overall: p.ability,
          potential: p.potential,
          batting: null,
          pitching: src.game_ratings.pitching ? structuredClone(src.game_ratings.pitching) : null,
        };
        if (p.v18Evaluation) {
          p.v18Evaluation.ovr = p.ability;
          p.v18Evaluation.pot = p.potential;
          p.v18Evaluation.potential_range = [p.ability, p.potential];
        }
        p.pitchRepertoire = undefined;
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }
      career.databaseVersion = 'v47_lotte_yoon_sungbin_160km_rebalance';
    }

    // v48: 10개 구단 2027시즌 실제 현실 외국인·아시아쿼터 로스터 반영 (2026-12-09 기준 · 개막 전 세이브 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 48) {
      if (migratePreSeason2027RealForeignRostersInPlace(career)) {
        applyRealisticOpeningLineupsInPlace(career);
        rebalancePreSeason2027ClubRosterInPlace(career);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v48_2027_real_foreign_rosters';
    }

    // v49: 2027 FA 원태일(삼성 4년 195억 잔류) · 구자우(SSG 8년 308억 이적) 공식 체결 반영 (개막 전 세이브 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 49) {
      if (career.season === 2027 && career.gamesPlayed === 0) {
        const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
        const v49Names = ['원태일', '구자우'];
        const wonOrGuTouched = REAL_2027_CONFIRMED_FA_SIGNINGS.filter((s) => v49Names.includes(s.name)).some((s) => {
          const pl = career.players[s.v18SourceId];
          return pl && (editorTouchedIds.has(pl.id) || (pl.rosterTier !== 'FA' && pl.contract.status === '확정'));
        });
        if (!wonOrGuTouched) {
          applyReal2027ConfirmedFaSigningsToPlayersInPlace(career.players, v49Names);
          // 원태일 삼성 로테이션, 구자우 SSG 라인업 안전 편입 및 FA 협상 정리
          for (const spec of REAL_2027_CONFIRMED_FA_SIGNINGS.filter((s) => v49Names.includes(s.name))) {
            const pl = career.players[spec.v18SourceId];
            if (!pl) continue;
            if (career.faCompetition?.negotiations?.[pl.id]) {
              delete career.faCompetition.negotiations[pl.id];
            }
            const ts = career.teams[spec.toTeamId];
            if (ts) {
              if (pl.role === '투수' && !ts.rotationOrder.includes(pl.id)) {
                ts.rotationOrder = [pl.id, ...ts.rotationOrder.filter((id) => id !== pl.id)];
                ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== pl.id);
              } else if (pl.role === '타자' && !ts.lineupOrder.includes(pl.id) && !ts.benchOrder.includes(pl.id)) {
                ts.benchOrder.unshift(pl.id);
              }
            }
          }
          applyRealisticOpeningLineupsInPlace(career, ['SSG', '삼성']);
          rebalancePreSeason2027ClubRosterInPlace(career, ['SSG', '삼성']);
          reconcileAllTeamsLineupPositionsInPlace(career);
        }
      }
      career.databaseVersion = 'v49_2027_won_taein_koo_jawook_fa_signed';
    }

    // v50: 공석 외국인 구단(삼성 1 · KT 1 · 두산 2 · NC 3) 가상 외국인 자동 충원 (개막 전 세이브 안전 마이그레이션)
    if (getDatabaseVersionRank(career.databaseVersion) < 50) {
      if (migrateFillVacant2027ForeignSlotsInPlace(career)) {
        ensureVirtualForeignPortraitsInPlace(career);
        applyRealisticOpeningLineupsInPlace(career, ['두산', 'NC']);
        rebalancePreSeason2027ClubRosterInPlace(career, ['삼성', 'KT', '두산', 'NC']);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v50_2027_fill_vacant_foreign_slots';
    }

    // v51: 2027 FA 홍창규(LG → KIA 4년 100억) 이적 반영 (아직 FA 미계약 상태인 개막 전 세이브만 · 에디터 수정 선수 제외)
    if (getDatabaseVersionRank(career.databaseVersion) < 51) {
      const hong = Object.values(career.players).find((x) => x.v18SourceId === '2026-LG-51' || (x.name === '홍창규' && x.category === '국내'));
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      if (
        hong &&
        career.season === 2027 &&
        career.gamesPlayed === 0 &&
        hong.rosterTier === 'FA' &&
        !editorTouchedIds.has(hong.id)
      ) {
        applyReal2027ConfirmedFaSigningsToPlayersInPlace(career.players, ['홍창규']);
        if (career.faCompetition?.negotiations?.[hong.id]) delete career.faCompetition.negotiations[hong.id];
        const ts = career.teams.KIA;
        if (ts && !ts.lineupOrder.includes(hong.id) && !ts.benchOrder.includes(hong.id)) ts.benchOrder.unshift(hong.id);
        applyRealisticOpeningLineupsInPlace(career, ['KIA']);
        rebalancePreSeason2027ClubRosterInPlace(career, ['KIA']);
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      // 개막 전 KIA 라인업: 홍창규를 리드오프 우익수(또는 최약체 외야 슬롯)로 기용 (사용자 구단 라인업은 건드리지 않음)
      const kia = career.teams.KIA;
      if (
        hong &&
        kia &&
        hong.teamId === 'KIA' &&
        hong.rosterTier === '1군' &&
        career.playerTeamId !== 'KIA' &&
        career.season === 2027 &&
        career.gamesPlayed === 0 &&
        !editorTouchedIds.has(hong.id) &&
        !kia.lineupOrder.includes(hong.id)
      ) {
        const ofSlots: Position[] = ['LF', 'CF', 'RF', 'DH'];
        const target = kia.lineupOrder
          .filter((id) => ofSlots.includes(kia.lineupPositions[id]) && career.players[id] && career.players[id].ability < hong.ability)
          .sort((a, b) => career.players[a].ability - career.players[b].ability)[0];
        if (target) {
          const slotPos = kia.lineupPositions[target];
          const nextOrder = kia.lineupOrder.filter((id) => id !== target);
          nextOrder.unshift(hong.id);
          kia.lineupOrder = nextOrder;
          delete kia.lineupPositions[target];
          kia.lineupPositions[hong.id] = slotPos === 'DH' ? 'DH' : slotPos;
          kia.benchOrder = [target, ...kia.benchOrder.filter((id) => id !== hong.id && id !== target)];
          reconcileAllTeamsLineupPositionsInPlace(career);
        }
      }
      career.databaseVersion = 'v51_2027_hong_changki_kia_fa_signed';
    }

    // v52: 홍창규 KIA 계약 세부 공식 발표 기준 정정 (계약금 40억 / 연봉 총 40억 / 옵션 20억)
    if (getDatabaseVersionRank(career.databaseVersion) < 52) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const hong = Object.values(career.players).find((x) => x.v18SourceId === '2026-LG-51');
      const spec = REAL_2027_CONFIRMED_FA_SIGNINGS.find((s) => s.name === '홍창규');
      if (
        hong &&
        spec &&
        !editorTouchedIds.has(hong.id) &&
        hong.teamId === 'KIA' &&
        hong.contract.startSeason === 2027 &&
        hong.contract.totalValue === 100 &&
        (hong.contract.note ?? '').includes('연봉 총 50억')
      ) {
        hong.contract.annualSalary = spec.annualSalary;
        hong.contract.signingBonus = spec.signingBonus;
        hong.contract.incentiveTotalBillion = spec.incentiveTotalBillion;
        hong.contract.incentiveBonusBillion = Number((spec.incentiveTotalBillion / spec.years).toFixed(2));
        hong.contract.note = spec.note;
        for (const h of hong.careerTeamHistory ?? []) {
          if (h.teamId === 'KIA' && h.fromSeason === 2027) h.note = spec.note;
        }
      }
      career.databaseVersion = 'v52_2027_hong_changki_contract_detail';
    }

    // v53: 2027 보류선수 명단 제외(백정훈·함덕준·김민승·손아석) 자유계약 전환 (개막 전 세이브만 · 에디터 수정 선수 제외)
    //      김태국(KIA 3년 25억)·전병욱(삼성 4년 14억) FA 잔류는 아래 실제 FA 계약 표 일괄 반영으로 처리
    if (getDatabaseVersionRank(career.databaseVersion) < 53) {
      if (career.season === 2027 && career.gamesPlayed === 0) {
        const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
        const prevTeams = new Map<string, TeamId>();
        for (const spec of REAL_2027_RESERVE_EXCLUSIONS) {
          const pl = career.players[spec.v18SourceId] ?? Object.values(career.players).find((x) => x.v18SourceId === spec.v18SourceId);
          if (pl) prevTeams.set(pl.id, pl.teamId);
        }
        const released = applyReal2027ReserveExclusionsToPlayersInPlace(career.players, editorTouchedIds);
        const touchedTeams = new Set<TeamId>();
        for (const pid of released) {
          for (const tid of [prevTeams.get(pid), career.players[pid]?.teamId]) {
            const ts = tid ? career.teams[tid] : undefined;
            if (!ts || !tid) continue;
            ts.lineupOrder = ts.lineupOrder.filter((id) => id !== pid);
            ts.benchOrder = ts.benchOrder.filter((id) => id !== pid);
            ts.rotationOrder = ts.rotationOrder.filter((id) => id !== pid);
            ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== pid);
            delete ts.lineupPositions[pid];
            touchedTeams.add(tid);
          }
          if (career.faCompetition?.negotiations?.[pid]) delete career.faCompetition.negotiations[pid];
        }
        if (touchedTeams.size > 0) {
          rebalancePreSeason2027ClubRosterInPlace(career, [...touchedTeams]);
          reconcileAllTeamsLineupPositionsInPlace(career);
        }
      }
      career.databaseVersion = 'v53_2027_reserve_exclusions_fa_signings';
    }

    // v54: 김민승(롯데)은 방출이 아닌 현역 은퇴 후 롯데 1군 수비코치 선임 → v53에서 FA로 풀린 세이브 정정 (아직 미계약일 때만)
    if (getDatabaseVersionRank(career.databaseVersion) < 54) {
      const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const fixed = applyReal2027ReserveExclusionsToPlayersInPlace(career.players, editorTouchedIds, true);
      for (const pid of fixed) {
        if (career.faCompetition?.negotiations?.[pid]) delete career.faCompetition.negotiations[pid];
      }
      career.databaseVersion = 'v54_2027_kim_minsung_retired_coach';
    }

    // v55: 2027 보류선수 공시 명단에 있으나 DB에 없던 실존 국내 선수 55명 추가 (2027 시즌 세이브만, 2군 등록)
    if (getDatabaseVersionRank(career.databaseVersion) < 55) {
      if (career.season === 2027) {
        // 기존 선수는 건드리지 않고, 정식선수 정원(68명)이 찬 구단은 추가 선수를 육성선수로 등록
        const added = addReal2027ReservePlayersInPlace(career.players, career.season);
        if (added.length > 0) ensureCareerOotpRatingsInPlace(career);
      }
      career.databaseVersion = 'v55_2027_reserve_list_missing_players';
    }

    // v56: 울산 웨일즈 2027 현실 선수단 반영 (은퇴·탈락·가상 선수 정리, 외국인 5명 재계약, 2027 신인 10명) — 2027 시즌 세이브만, 이적 기록 보존
    if (getDatabaseVersionRank(career.databaseVersion) < 56) {
      if (career.season === 2027 && career.ulsanWhales) {
        applyReal2027UlsanRosterInPlace(career.ulsanWhales);
      }
      career.databaseVersion = 'v56_2027_ulsan_whales_real_roster';
    }

    // v57: 신인 드래프트 입단 OVR 프로 기준 환산 (POT 유지) — 아직 지명이 시작되지 않은 현재 드래프트 풀에만 1회 적용
    //      (해외파 복귀·울산 웨일즈·투타겸업·이미 지명된 선수 제외, 구단 소속 선수 능력치는 변경하지 않음)
    if (getDatabaseVersionRank(career.databaseVersion) < 57) {
      const ds = career.draftState;
      // 새 코드로 생성된 풀(proEntryOvrCalibrated)은 이미 환산되어 있으므로 제외 (새 게임 생성 직후 마이그레이션 실행 시 이중 환산 방지)
      if (ds && !ds.proEntryOvrCalibrated && !ds.completed && (ds.picks?.length ?? 0) === 0 && Array.isArray(ds.candidates)) {
        for (const cand of ds.candidates) {
          if (cand.draftedBy || cand.isOverseasReturnee || cand.isTwoWay) continue;
          // 울산 웨일즈 경유 후보는 현역 퓨처스 선수 능력치 그대로 유지 (해외파 복귀는 위에서 제외)
          if ((cand.school ?? '').includes('울산')) continue;
          const converted = convertAmateurAbilityToProEntry(cand.ability, cand.originType);
          const delta = cand.ability - converted;
          if (delta <= 0) continue;
          cand.ability = converted;
          if (typeof cand.scoutedAbility === 'number') {
            cand.scoutedAbility = Math.max(35, cand.scoutedAbility - delta);
          }
        }
        ds.proEntryOvrCalibrated = true;
      }
      career.databaseVersion = 'v57_rookie_draft_pro_entry_ovr';
    }

    // v58: 이도류(투타겸업) 신인 입단 OVR 프로 기준 환산 (POT 유지) — 아직 지명이 시작되지 않은 현재 드래프트 풀의 이도류 후보에만 1회 적용
    if (getDatabaseVersionRank(career.databaseVersion) < 58) {
      const ds = career.draftState;
      if (ds && !ds.twoWayProEntryCalibrated && !ds.completed && (ds.picks?.length ?? 0) === 0 && Array.isArray(ds.candidates)) {
        for (const cand of ds.candidates) {
          if (!cand.isTwoWay || cand.draftedBy || cand.isOverseasReturnee) continue;
          const converted = Math.max(52, convertAmateurAbilityToProEntry(cand.ability, cand.originType));
          const delta = cand.ability - converted;
          if (delta <= 0) continue;
          cand.ability = converted;
          if (typeof cand.scoutedAbility === 'number') {
            cand.scoutedAbility = Math.max(48, Math.min(60, cand.scoutedAbility - delta));
          }
        }
      }
      if (ds) ds.twoWayProEntryCalibrated = true;
      career.databaseVersion = 'v58_two_way_rookie_pro_entry_ovr';
    }

    // v59: 대구 레오스(삼성) 가상 외국인(브랜둔 켈렌) 삭제 및 실제 영입 외국인 투수 브라이언 마타(2027-SS-MATA) 반영
    if (getDatabaseVersionRank(career.databaseVersion) < 59) {
      if (migrateSamsungBryanMata2027InPlace(career)) {
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
      career.databaseVersion = 'v59_2027_samsung_bryan_mata';
    }

    // v60: 2027~2030 조기 FA 방지 — KBO 145일 등록일수 기준 serviceYears·registrationDays 1회 정밀 재보정
    // (한동휘·곽범·나균완·김영균·고우식·안우준·소형진·김도용 등 과다 가산된 연차 정상화, 에디터 수정 선수 보존)
    if (getDatabaseVersionRank(career.databaseVersion) < 60) {
      const editorTouchedV60 = new Set(Object.keys(career.editorOriginals?.players ?? {}));
      const seasonsElapsedV60 = Math.max(0, (career.season ?? 2027) - 2027);
      const seasonCompletedV60 = Boolean(
        career.gamesPlayed >= career.totalRegularGames ||
          (career.phase === 'OFFSEASON' &&
            (career.offseasonRolledOverSeason !== (career.season ?? 2027) ||
              career.lastServiceCreditedSeason === (career.season ?? 2027)))
      );
      const completedOffsetV60 =
        career.lastServiceCreditedSeason === (career.season ?? 2027) ? 1 : 0;

      for (const p of Object.values(career.players)) {
        if (p.category !== '국내' || editorTouchedV60.has(p.id)) continue;
        if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === 'FA') continue;
        if (p.signedAsFaSeason && p.signedAsFaSeason >= 2027) continue;

        let expectedBase2027: number | null = null;
        if (p.id === '2026-LG-19' || (p.name === '고우식' && p.birthYear === 1998)) {
          expectedBase2027 = 4;
        } else {
          const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
          if (src) {
            const origTeamId = V18_TEAM_MAP[src.team] ?? p.teamId;
            const hist =
              p.historicalSeasons && p.historicalSeasons.length > 0
                ? p.historicalSeasons
                : buildHistoricalSeasonsFromRaw(src);
            expectedBase2027 = computeLegacyServiceYearsV60(
              src,
              origTeamId,
              p.role,
              p.birthYear ?? 1998,
              p.birthDate ?? null,
              hist
            );
          }
        }
        if (expectedBase2027 === null) continue;
        const targetSy = Math.max(0, expectedBase2027 + seasonsElapsedV60 + completedOffsetV60);
        if ((p.serviceYears ?? 0) > targetSy) {
          p.serviceYears = targetSy;
          const bonusDaysV60 = Math.max(0, p.nationalTeamBonusDays ?? 0);
          const inSeasonDaysV60 =
            !seasonCompletedV60 && career.gamesPlayed > 0 && p.rosterTier === '1군'
              ? Math.min(144, career.gamesPlayed)
              : 0;
          const exactDaysV60 = targetSy * 145 + bonusDaysV60 + inSeasonDaysV60;
          if ((p.registrationDays ?? 0) > exactDaysV60) {
            p.registrationDays = exactDaysV60;
          }
          if (p.contract && !p.faApproved2027Grade) {
            const reqSeasons = getRequiredFaSeasons(p);
            if (Math.floor((p.registrationDays ?? 0) / 145) < reqSeasons) {
              p.contract.isFAEligible = false;
              p.contract.faGrade = null;
            }
          }
        }
      }
      career.databaseVersion = 'v60_2027_accurate_fa_service_years';
    }

    // v61: 2026-12-24 기준 실제 외국인 계약(KT 마이클 로렌즌·한화 스튜어트 페어차일/페라저 결별·NC 제이슨 알렉산도·에드워드 줄리안·삼성 재계약)
    //      및 국내 FA·비FA 다년계약(NC 김주완 10년 310억·두산 박동완/정수범/배정도·키움 김호훈·KT 김상서)·보상/트레이드(박문·김기윤·천현제) 1회 안전 마이그레이션
    if (getDatabaseVersionRank(career.databaseVersion) < 61) {
      if (career.season === 2027 && career.gamesPlayed === 0) {
        const editorTouchedV61 = new Set(Object.keys(career.editorOriginals?.players ?? {}));
        const foreignTouched = migrateDec242027ForeignUpdatesInPlace(career);
        const domesticMoved = applyReal2027Dec24DomesticTransfersToPlayersInPlace(career.players, editorTouchedV61);
        const touchedSet = new Set<TeamId>(foreignTouched);
        for (const m of domesticMoved) {
          touchedSet.add(m.fromTeamId);
          touchedSet.add(m.toTeamId);
          const fromTs = career.teams[m.fromTeamId];
          if (fromTs) {
            fromTs.lineupOrder = fromTs.lineupOrder.filter((id) => id !== m.playerId);
            fromTs.benchOrder = fromTs.benchOrder.filter((id) => id !== m.playerId);
            fromTs.rotationOrder = fromTs.rotationOrder.filter((id) => id !== m.playerId);
            fromTs.bullpenOrder = fromTs.bullpenOrder.filter((id) => id !== m.playerId);
            delete fromTs.lineupPositions[m.playerId];
          }
        }
        const faAppliedV61 = applyPendingRealFaSigningsInPlace(career);
        if (faAppliedV61.length > 0) {
          for (const tid of ['두산', '키움', 'KT', 'LG', 'KIA'] as const) touchedSet.add(tid);
        }
        applyReal2027NonFaExtensionsToPlayersInPlace(career.players, editorTouchedV61);
        const touchedTeamsV61 = Array.from(touchedSet);
        if (touchedTeamsV61.length > 0) {
          applyRealisticOpeningLineupsInPlace(career, touchedTeamsV61);
          rebalancePreSeason2027ClubRosterInPlace(career, touchedTeamsV61);
          reconcileAllTeamsLineupPositionsInPlace(career);
        }
      }
      career.databaseVersion = 'v61_2027_dec24_real_contracts';
    }

    // v62: 전 선수 FA 시기 현실화 — 대졸 7시즌·잔여 등록일수 합산·국가대표 보상·FA 재자격 4시즌 반영 (에디터 수정 선수 보존)
    if (getDatabaseVersionRank(career.databaseVersion) < 62) {
      if ((career.season ?? 2027) >= 2027) {
        const editorTouchedV62 = new Set(Object.keys(career.editorOriginals?.players ?? {}));
        const isPristine2027 =
          career.season === 2027 &&
          career.gamesPlayed === 0 &&
          career.lastServiceCreditedSeason !== 2027;
        for (const p of Object.values(career.players)) {
          if (p.category !== '국내' || editorTouchedV62.has(p.id)) continue;
          if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적') continue;
          const src = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId) : undefined;
          if (!src) {
            // 나이만으로 부풀려졌던 상무 선수 연차 정상화
            if (p.id.startsWith('sangmu-real-') && isMilitaryServing(p.militaryStatus)) {
              p.registrationDays = estimateSangmuRegistrationDays(
                p.ability,
                p.militaryEnlistedSeason ?? 2025,
                p.draftYear ?? p.acquisitionInfo?.draftYear
              );
              p.serviceYears = Math.floor(p.registrationDays / KBO_REGISTRATION_DAYS_PER_SEASON);
            }
            continue;
          }
          applyPriorFaContractSeasonInPlace(p);
          if (p.rosterTier === 'FA' && !isPristine2027) continue;
          const args: Parameters<typeof computeRealisticServiceTime2027> = [
            src,
            V18_TEAM_MAP[src.team] ?? p.teamId,
            p.role,
            p.birthYear ?? 1998,
            p.birthDate ?? null,
            p.historicalSeasons && p.historicalSeasons.length > 0
              ? p.historicalSeasons
              : buildHistoricalSeasonsFromRaw(src),
          ];
          const fresh = computeRealisticServiceTime2027(...args);
          const gameBonus = Math.max(0, p.nationalTeamBonusDays ?? 0);
          if (isPristine2027) {
            p.serviceYears = fresh.serviceYears;
            p.registrationDays = fresh.registrationDays + gameBonus;
          } else {
            // 진행된 시즌에서 쌓은 연차·등록일수는 그대로 두고 2027 개막 기준값의 차이만 이동
            const legacyYears = computeLegacyServiceYearsV60(...args);
            const currentDays = Math.max(
              p.registrationDays ?? 0,
              (p.serviceYears ?? 0) * KBO_REGISTRATION_DAYS_PER_SEASON + gameBonus
            );
            p.serviceYears = Math.max(0, (p.serviceYears ?? 0) + fresh.serviceYears - legacyYears);
            p.registrationDays = Math.max(
              p.serviceYears * KBO_REGISTRATION_DAYS_PER_SEASON + gameBonus,
              currentDays + fresh.registrationDays - legacyYears * KBO_REGISTRATION_DAYS_PER_SEASON
            );
          }
          if (p.contract && !p.faApproved2027Grade && p.rosterTier !== 'FA') {
            const credited = Math.floor((p.registrationDays ?? 0) / KBO_REGISTRATION_DAYS_PER_SEASON);
            if (credited < getRequiredFaSeasons(p)) {
              p.contract.isFAEligible = false;
              p.contract.faGrade = null;
            }
          }
        }
      }
      career.databaseVersion = 'v62_2027_fa_service_time';
    }

    // 대졸 신인 즉시전력 보정 — 지명이 시작되지 않은 현재 드래프트 풀에만 1회 적용 (POT·지명 완료 선수 불변)
    const collegeDs = career.draftState;
    if (
      collegeDs &&
      !collegeDs.collegeReadinessCalibrated &&
      !collegeDs.completed &&
      (collegeDs.picks?.length ?? 0) === 0 &&
      Array.isArray(collegeDs.candidates)
    ) {
      for (const cand of collegeDs.candidates) {
        if (cand.draftedBy || cand.isOverseasReturnee || cand.isTwoWay || (cand.school ?? '').includes('울산')) continue;
        const boosted = applyCollegeReadinessToEntryOvr(cand.ability, cand.originType, cand.potential);
        const gain = boosted - cand.ability;
        if (gain <= 0) continue;
        cand.ability = boosted;
        if (typeof cand.scoutedAbility === 'number') {
          cand.scoutedAbility += gain;
          if (typeof cand.scoutedPotential === 'number') {
            cand.scoutedPotential = Math.max(cand.scoutedPotential, cand.scoutedAbility);
          }
        }
      }
      collegeDs.collegeReadinessCalibrated = true;
    }

    // 실제 FA 계약 표 신규 항목 자동 반영 (표에 추가만 하면 기존 세이브에도 적용)
    if (career.players['2027-KT-CHJ']?.permanentId === 'KPB-PL-2027-KT-CHJ') {
      career.players['2027-KT-CHJ'].permanentId = 'KBO-PL-2027-KT-CHJ';
    }
    // 구버전 상세 장기계약(FA 장기계약)으로 이적 처리 누락된 외부 FA 선수의 근속·원클럽·프랜차이즈 상태 자동 복구
    for (const pl of Object.values(career.players)) {
      if (pl.category !== '국내' || !pl.contract?.note?.startsWith('FA 장기계약')) continue;
      const hist = pl.careerTeamHistory ?? [];
      const lastClub = [...hist].reverse().find((h) => h.league === 'KBO' && h.teamId)?.teamId;
      if (lastClub && lastClub !== pl.teamId) {
        pl.clubTenureSeasons = Math.max(1, (career.season ?? 2027) - (pl.acquiredSeason ?? career.season ?? 2027) + 1);
        pl.isOneClubMan = false;
        pl.franchiseLongTermSigned = false;
        pl.careerTeamHistory = [
          ...hist.map((h) => (h.teamId === lastClub && !h.toSeason ? { ...h, toSeason: Math.max(2026, (pl.acquiredSeason ?? career.season) - 1) } : { ...h })),
          {
            teamLabel: KBO_TEAMS[pl.teamId].name,
            teamId: pl.teamId,
            league: 'KBO',
            fromSeason: pl.acquiredSeason ?? career.season,
            note: `${pl.acquiredSeason ?? career.season} 외부 FA 이적`,
          },
        ];
      }
    }
    applyPendingRealFaSigningsInPlace(career);
    applyPendingReal2027ReleasedMovesInPlace(career);
    applyPendingReal2027DomesticTransfersInPlace(career);
    migrateJan012027ForeignUpdatesInPlace(career);
    repairRevertedReal2027TransfersInPlace(career);
    restoreSonAhSeopToNcInPlace(career);
    correctVerifiedPlayerBiosInPlace(
      career.players,
      getCareerCurrentIsoDate(career),
      new Set(Object.keys(career.editorOriginals?.players ?? {}))
    );
    reviseUlsanWhalesInPlace(career);
    applyUlsanRatingRevisionInPlace(career);
  syncUlsanDraftIdentitiesInPlace(career);
    applyReal2027UlsanKboTransfersInPlace(career);
    applyRosterAuditInPlace(career);
    for (const p of addMilitaryReservePlayersInPlace(career)) {
      p.uniformNumber = allocateFreeTeamJersey(career.players, p.teamId, p.id);
    }
    // 개별 선수 능력치 재평가 (선수별 1회 증분 · 에디터 수정 선수 제외)
    applyRealPlayerRatingAdjustmentsInPlace(career.players, new Set(Object.keys(career.editorOriginals?.players ?? {})));
    if (career.season === 2027 && career.gamesPlayed === 0) {
      applyReal2027NonFaExtensionsToPlayersInPlace(
        career.players,
        new Set(Object.keys(career.editorOriginals?.players ?? {}))
      );
    }
    // 로스터 패치로 이름이 바뀐 세이브: FA 입찰·이적 기록·뉴스에 따로 저장된 예전 이름을 현재 이름으로 맞춤
    syncStoredPlayerNamesInPlace(
      career,
      Object.values(career.players).flatMap((p): [string, string][] => {
        const original = p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId)?.name : undefined;
        return original && original !== p.name ? [[original, p.name]] : [];
      })
    );
    applyRealistic2027SalariesInPlace(career, (p) =>
      ((p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId)?.salary_krw : undefined) ?? 0) > 0,
      (p) => (p.v18SourceId ? V18_BY_SOURCE_ID.get(p.v18SourceId)?.name : undefined)
    );
    applyAnnounced2027ForeignRenewalsInPlace(career);
    if (career.phase === 'REGULAR_SEASON') syncCareerContractEndSeasonsInPlace(career);
    // 구속·구종 정정은 첫 경기 진행을 기다리지 않고 불러올 때 바로 반영
    for (const p of Object.values(career.players)) {
      if (p.role !== '투수') continue;
      const edited = Boolean(career.editorOriginals?.players?.[p.id]);
      applyVerifiedPitcherVelocityInPlace(p, edited);
      revisePitchMixInPlace(p, edited);
      syncPitchSummaryFromOotpInPlace(p);
    }

    // 주전 포수(양의진·강민후 등)가 기존 세이브 라인업에서 1루수로 밀려 있고 백업 포수가 C를 보고 있는 왜곡 자동 교정
    // (이미 v45+ 이상인 진행 중 세이브에서 사용자가 의도적으로 주전 포수를 1루수로 배치한 라인업은 리로드 시 덮어쓰지 않음)
    for (const tid of TEAM_IDS) {
      if (!isLegacyPreV45Save && tid === career.playerTeamId && career.gamesPlayed > 0) continue;
      const ts = career.teams[tid];
      if (!ts || !ts.lineupOrder || !ts.lineupPositions) continue;
      const catcherAt1BId = ts.lineupOrder.find((pid) => {
        const pl = career.players[pid];
        return pl && pl.position === 'C' && ts.lineupPositions[pid] === '1B';
      });
      if (!catcherAt1BId) continue;
      const currentCId = ts.lineupOrder.find((pid) => ts.lineupPositions[pid] === 'C');
      const primaryCatcher = career.players[catcherAt1BId];
      const currentCatcher = currentCId ? career.players[currentCId] : undefined;
      if (!primaryCatcher) continue;

      if (currentCatcher && currentCatcher.id !== primaryCatcher.id && currentCatcher.position === 'C' && primaryCatcher.ability >= currentCatcher.ability) {
        // 더 높은 능력치의 주전 포수를 포수(C)로 복귀시키고, 백업 포수 대신 1군 벤치 최상위 1루/내야수를 1B로 투입
        const bench1BCand = (ts.benchOrder ?? [])
          .map((id) => career.players[id])
          .filter(
            (p): p is Player =>
              Boolean(p && p.teamId === tid && p.role === '타자' && p.rosterTier === '1군' && !p.injury && p.position !== 'C')
          )
          .sort((a, b) => {
            const fitA = (a.position === '1B' ? 30 : a.secondaryPositions?.includes('1B') ? 16 : a.position === '3B' || a.position === '2B' ? 8 : 0) + a.ability;
            const fitB = (b.position === '1B' ? 30 : b.secondaryPositions?.includes('1B') ? 16 : b.position === '3B' || b.position === '2B' ? 8 : 0) + b.ability;
            return fitB - fitA;
          })[0];

        ts.lineupPositions[primaryCatcher.id] = 'C';
        if (bench1BCand) {
          const cIdx = ts.lineupOrder.indexOf(currentCatcher.id);
          if (cIdx >= 0) {
            ts.lineupOrder[cIdx] = bench1BCand.id;
            delete ts.lineupPositions[currentCatcher.id];
            ts.lineupPositions[bench1BCand.id] = '1B';
            ts.benchOrder = [
              currentCatcher.id,
              ...(ts.benchOrder ?? []).filter((id) => id !== bench1BCand.id && id !== currentCatcher.id),
            ];
          }
        } else {
          ts.lineupPositions[currentCatcher.id] = 'DH';
        }
        reconcileAllTeamsLineupPositionsInPlace(career);
      }
    }

    // 2026 공식 확정 수상(MVP 김도용 · 신인왕 허인수) 기존 세이브 상시 동기화
    if (career.seasonHistory) {
      const h2026 = career.seasonHistory.find((s) => s.season === 2026);
      if (h2026 && (!h2026.seasonMvpName || h2026.seasonMvpName.includes('미확정'))) {
        h2026.seasonMvpName = '김도용 (KIA)';
      }
    }
    for (const p of Object.values(career.players)) {
      if (p.kboOfficialId === '52605' || (p.name === '김도용' && p.birthYear === 2003)) {
        const honors = p.awardHonors ?? [];
        if (!honors.some((h) => h.season === 2026 && h.awardType === 'MVP')) {
          p.awardHonors = [
            ...honors,
            {
              season: 2026,
              awardType: 'MVP',
              label: '정규시즌 MVP',
              teamId: 'KIA',
              statSummary: '135G 타율 .308 (153안타) 45홈런 118타점 120득점 · 홈런왕·장타율왕',
            },
          ];
        }
      } else if (p.kboOfficialId === '52764' || (p.name === '허인수' && p.birthYear === 2003)) {
        const honors = p.awardHonors ?? [];
        if (!honors.some((h) => h.season === 2026 && h.awardType === '신인왕')) {
          p.awardHonors = [
            ...honors,
            {
              season: 2026,
              awardType: '신인왕',
              label: 'KBO 신인왕',
              teamId: '한화',
              statSummary: '130G 타율 .283 (115안타) 20홈런 79타점 59득점 · 한화 주전 포수 신인왕',
            },
          ];
        }
      }
    }

    // KBO 현역 선수단과 해외파 목록 간 중복 등록 상시 방지
    if (career.amateurAndOverseas?.overseasPlayers) {
      const activeKboKey = new Set<string>();
      for (const p of Object.values(career.players)) {
        if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적') continue;
        if (p.permanentId) activeKboKey.add(p.permanentId);
        if (p.birthYear) activeKboKey.add(`${p.name}|${p.birthYear}`);
      }
      for (const ov of career.amateurAndOverseas.overseasPlayers) {
        if (ov.status === 'KBO복귀완료' || ov.status === '은퇴') continue;
        if (activeKboKey.has(ov.permanentId) || activeKboKey.has(`${ov.name}|${ov.birthYear}`)) {
          ov.status = 'KBO복귀완료';
          ov.league = 'FA/방출';
        }
      }
    }

    // 세이브 로드 시마다 현재 게임 날짜·생년월일 기준으로 전체 만 나이 일괄 동기화
    syncAllAgesToDateInPlace(career);
    // 세이브 로드 시마다 당해 시즌 신인왕 자격 스냅샷 자동 동기화 (당해 성적·퓨처스 제외, 기존 세이브 100% 보존)
    syncSeasonRookieEligibilityInPlace(career);
    // 세이브 로드 시마다 10개 구단 선발 타자 라인업 9포지션 중복·누락 자동 검증 및 보정 (이미 정상인 라인업은 불변)
    reconcileAllTeamsLineupPositionsInPlace(career);
  }
  // 젊은 투수 선발·불펜 구분 1회 보정 (기존 세이브도 불러온 즉시 반영)
  if (!career.isPreservedMaster) applyYoungPitcherRolesInPlace(career);
}

function buildHistoricalSeasonsFromRaw(raw: RawV18Player): V18SeasonStatRecord[] {
  const rawCareerByYear =
    raw.career_by_year && raw.career_by_year.length > 0
      ? raw.career_by_year
      : (raw.evaluation_v18?.records ?? []);
  const dedup = new Map<string, V18SeasonStatRecord>();
  for (const rec of rawCareerByYear) {
    if (typeof rec.season !== 'number' || !Number.isFinite(rec.season)) continue;
    const key = `${rec.season}__${rec.team ?? ''}__${rec.stintOrder ?? 1}`;
    if (!dedup.has(key)) {
      dedup.set(key, { ...rec });
    }
  }
  return Array.from(dedup.values()).sort(
    (a, b) => b.season - a.season || (b.stintOrder ?? 1) - (a.stintOrder ?? 1)
  );
}

function mergeVerifiedTeamHistory(
  raw: RawV18Player,
  teamId: TeamId,
  realHist: ReturnType<typeof findRealPlayerClubProfile>
): { history: PlayerTeamHistoryEntry[]; isOneClubMan: boolean; clubTenureSeasons: number } {
  const isDomestic = !raw.foreign_slot;
  const isDrafted2027 = raw.status === 'drafted_2027';

  let history: PlayerTeamHistoryEntry[] =
    raw.verified_team_history && raw.verified_team_history.length > 0
      ? raw.verified_team_history.map((h) => ({ ...h }))
      : realHist
        ? realHist.history.map((h) => ({ ...h }))
        : [
            {
              teamLabel: KBO_TEAMS[teamId]?.name ?? teamId,
              teamId,
              league: 'KBO',
              fromSeason: raw.draft_year ?? raw.debut_year ?? (isDrafted2027 ? 2027 : 2026),
            },
          ];

  // verified_team_history에 MLB/NPB 이력이 빠져 있고 realHist에 공식 해외 경력이 있으면 비파괴 병합
  if (realHist && raw.verified_team_history && raw.verified_team_history.length > 0) {
    const hasOverseasInVerified = history.some((h) => h.league === 'MLB' || h.league === 'NPB' || Boolean(h.mlbTeamName));
    const overseasEntries = realHist.history.filter(
      (h) => h.league === 'MLB' || h.league === 'NPB' || Boolean(h.mlbTeamName)
    );
    if (!hasOverseasInVerified && overseasEntries.length > 0) {
      // KBO 복귀자(류현준·김광훈·양현중·김현서 등)는 realHist의 연대순 정렬을 우선 보존
      const merged = [...history, ...overseasEntries.map((h) => ({ ...h }))].sort(
        (a, b) => a.fromSeason - b.fromSeason || (a.toSeason ?? 9999) - (b.toSeason ?? 9999)
      );
      history = merged;
    }
  }

  const distinctKboClubs = new Set<TeamId>();
  for (const h of history) {
    if (h.teamId) distinctKboClubs.add(h.teamId);
  }
  if (!raw.retired_after_2026 && !raw.released_after_2026) {
    distinctKboClubs.add(teamId);
  }

  const isOneClubMan =
    typeof raw.verified_one_club_man === 'boolean'
      ? raw.verified_one_club_man
      : isDomestic && distinctKboClubs.size <= 1;

  const clubTenureSeasons =
    typeof raw.verified_club_tenure_2027 === 'number'
      ? raw.verified_club_tenure_2027
      : isDrafted2027
        ? 0
        : realHist && (!realHist.expectedTeamId || realHist.expectedTeamId === teamId)
          ? realHist.clubTenure2026 + 1
          : 1;

  return { history, isOneClubMan, clubTenureSeasons };
}

/**
 * KBO_GM_2027_v18_recalibrated.json (731명) 기반 2027시즌 새 커리어 전체 10개 구단 선수단·로스터·코치 생성.
 * - 기존 731명 전원 유지, ID 중복 0건, OVR <= POT 100% 보장
 * - 2024~2026 성적은 historicalSeasons & careerStats로 보존, 2027시즌 stats는 0부터 시작
 * - 2027 개정 최저연봉 3,300만 원(0.33억) 반영
 */
/**
 * 한화 이글스 동명이인 투수 박준용(2002-06-03생 · 청운대 · 2025.09 육성선수 입단) 생성 헬퍼
 * - 기존 박준용(2003-03-02생 · 세광고 · v15-0076 / KBO-PL-162914)과 고유 ID·생년월일·출신교로 명확히 구분됩니다.
 */
function buildHanwhaParkJunyoung2002Player(
  asOfDate = '2027-01-01',
  season = 2027,
  uniformNumber = 105
): Player {
  const age = calculateKoreanFullAge('2002-06-03', asOfDate) ?? 24;
  const p: Player = {
    id: '2026-HH-PJY-2002',
    originType: 'real',
    v18SourceId: '2026-HH-PJY-2002',
    permanentId: 'KBO-PL-820603',
    name: '박준용(2002)',
    teamId: '한화',
    category: '국내',
    nationality: '한국',
    role: '투수',
    position: 'RP',
    pitchRole: '중간',
    age,
    birthYear: 2002,
    birthDate: '2002-06-03',
    heightCm: 185,
    weightKg: 88,
    bats: 'R',
    throws: 'R',
    school: '청운대',
    debutYear: 2026,
    draftYear: null,
    uniformNumber,
    militaryStatus: '미필',
    ability: 51,
    potential: 68,
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier: '육성',
    gameDayActive: false,
    contract: {
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      annualSalary: 0.33,
      signingBonus: 0,
      totalValue: 0.33,
      startSeason: season,
      endSeason: season,
      note: '2025.09 한화 이글스 육성선수 입단 (청운대)',
    },
    injury: null,
    morale: '보통',
    trainingFocus: null,
    serviceYears: 0,
    registrationDays: 0,
    clubTenureSeasons: 1,
    careerSeasons: 1,
    isOneClubMan: true,
    careerTeamHistory: [
      {
        teamId: '한화',
        teamLabel: '한화 이글스',
        league: 'KBO',
        fromSeason: 2026,
        note: '2025.09 육성선수 입단 (청운대)',
      },
    ],
    acquisitionInfo: {
      type: '육성선수',
      label: '2025.09 육성선수 입단 (청운대)',
    },
    previousAnnualSalary: 0.33,
    recent3YrScore: 51,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: emptyPitcherStats(false),
    postseasonStats: emptyPitcherStats(false),
    growthCurveProfile: '대기만성',
  };
  ensurePlayerOotpRatingsInPlace(p);
  return p;
}

export function buildAll10TeamsFromV18Dataset(): {
  players: Record<string, Player>;
  teams: Record<TeamId, TeamState>;
  coaches: Record<TeamId, Coach[]>;
  faCoaches: Coach[];
  v18Summary: {
    totalPlayers: number;
    officialRosterCount: number;
    drafted2027Count: number;
    faApproved2027Count: number;
  };
} {
  const players: Record<string, Player> = {};
  const seenIds = new Set<string>();
  const seenKboOfficialIds = new Set<string>();
  const { coaches, faCoaches } = buildInitialCoachesForMode(false);

  const ifCountByTeam: Record<string, number> = {};
  const ofCountByTeam: Record<string, number> = {};
  let drafted2027Count = 0;
  let faApproved2027Count = 0;

  for (const raw of V18_DATA.players) {
    const teamId: TeamId = V18_TEAM_MAP[raw.team] ?? 'LG';
    const pid = String(raw.id).trim();
    if (!pid || seenIds.has(pid)) {
      continue;
    }
    const kboOfficialId = raw.kbo_player_id ? String(raw.kbo_player_id).trim() : undefined;
    if (kboOfficialId && seenKboOfficialIds.has(kboOfficialId)) {
      continue;
    }
    seenIds.add(pid);
    if (kboOfficialId) seenKboOfficialIds.add(kboOfficialId);

    const ifIdx = ifCountByTeam[teamId] ?? 0;
    const ofIdx = ofCountByTeam[teamId] ?? 0;
    const {
      role,
      position,
      secondaryPositions,
      positionProficiency,
    } = inferConcretePosition(raw, teamId, ifIdx, ofIdx);
    if (raw.position === 'IF') ifCountByTeam[teamId] = ifIdx + 1;
    if (raw.position === 'OF') ofCountByTeam[teamId] = ofIdx + 1;

    const rawOvr = Math.round(Number(raw.game_ratings?.overall ?? raw.evaluation_v18?.ovr ?? 50));
    const rawPot = Math.round(Number(raw.game_ratings?.potential ?? raw.evaluation_v18?.pot ?? rawOvr));
    const potential = Math.max(1, Math.min(99, Math.max(rawOvr, rawPot)));
    const ability = Math.max(1, Math.min(potential, rawOvr));

    const { age, birthYear, birthDate } = computeAgeFor2027(raw, '2027-01-01');
    const category: Player['category'] =
      raw.foreign_slot === 'asia'
        ? '아시아쿼터'
        : raw.foreign_slot === 'foreign'
          ? '외국인'
          : '국내';

    const isDrafted2027 = raw.status === 'drafted_2027';
    if (isDrafted2027) drafted2027Count += 1;
    if (raw.fa_approved_2027) faApproved2027Count += 1;

    // 연도별 공식 과거 성적 (2006~2026, 같은 시즌 다구단 분할 성적 보존 및 최신순 정렬)
    const historicalSeasons = buildHistoricalSeasonsFromRaw(raw);
    const recent3Records = historicalSeasons.filter((r) => r.season >= 2024 && r.season <= 2026);
    const recent3YrScore = computeRecent3YrScore(
      recent3Records.length > 0 ? recent3Records : (raw.evaluation_v18?.records ?? []),
      role,
      ability
    );

    // 실제 KBO 통산 소속팀 이력·원클럽맨·구단 근속 연수 (현재 소속과 과거 이력 분리 관리)
    const realHist = findRealPlayerClubProfile(raw.name, teamId, {
      id: raw.id,
      age,
      draftYear: raw.draft_year ?? undefined,
    });
    const v18CareerAgg = buildHistoricalCareerStats(historicalSeasons, role);
    const mergedCareer = mergeVerifiedTeamHistory(raw, teamId, realHist);

    const careerStats: CareerBatterStats | CareerPitcherStats | undefined = v18CareerAgg;
    const distinctHistoricalYears = new Set(historicalSeasons.map((h) => h.season)).size;
    const careerSeasons = Math.max(
      isDrafted2027 ? 0 : 1,
      distinctHistoricalYears,
      mergedCareer.clubTenureSeasons
    );
    const clubTenureSeasons = mergedCareer.clubTenureSeasons;
    const isOneClubMan = mergedCareer.isOneClubMan;
    const careerTeamHistory: Player['careerTeamHistory'] = mergedCareer.history;
    const { serviceYears: realisticServiceYears, registrationDays: realisticRegistrationDays } = computeRealisticServiceTime2027(
      raw,
      teamId,
      role,
      birthYear,
      birthDate,
      historicalSeasons
    );

    // 계약 정보 구성 (2027 최저연봉 3,300만 원 적용 · 공식 확인 외국인 보수 반영 · 미발표 FA 계약은 협상 대기 유지)
    const fm = raw.foreign_meta_2026;
    let contract: Player['contract'];
    if (category === '외국인') {
      const salUsd =
        fm?.salary_usd && fm.salary_usd > 0
          ? fm.salary_usd
          : Math.min(900000, Math.max(550000, Math.round((ability * 10000) / 50000) * 50000));
      const bonusUsd =
        fm?.signing_bonus_usd !== null && fm?.signing_bonus_usd !== undefined && fm.signing_bonus_usd >= 0
          ? fm.signing_bonus_usd
          : Math.min(200000, Math.max(100000, 1000000 - salUsd));
      contract = {
        status: '확정',
        currency: 'USD',
        years: 1,
        yearsRemaining: 1,
        annualSalary: salUsd,
        signingBonus: bonusUsd,
        totalValue: salUsd + bonusUsd,
        startSeason: 2027,
        endSeason: 2027,
        note: fm ? '2026 등록 보수 기준 외국인 선수 (2027 재계약 반영)' : '2027 외국인 선수 계약 (v18 DB)',
      };
    } else if (category === '아시아쿼터') {
      const salUsd = fm?.salary_usd && fm.salary_usd > 0 ? Math.min(200000, fm.salary_usd) : 150000;
      const bonusUsd =
        fm?.signing_bonus_usd !== null && fm?.signing_bonus_usd !== undefined && fm.signing_bonus_usd >= 0
          ? Math.min(200000 - salUsd, fm.signing_bonus_usd)
          : Math.min(30000, 200000 - salUsd);
      contract = {
        status: '확정',
        currency: 'USD',
        years: 1,
        yearsRemaining: 1,
        annualSalary: salUsd,
        signingBonus: bonusUsd,
        totalValue: salUsd + bonusUsd,
        startSeason: 2027,
        endSeason: 2027,
        note: '2027 아시아쿼터 선수 계약 ($200,000 상한 준수)',
      };
    } else if (raw.fa_signed_2027) {
      const fs = raw.fa_signed_2027;
      contract = {
        status: '확정',
        currency: 'KRW',
        years: fs.years,
        yearsRemaining: fs.years,
        annualSalary: fs.annualBillion,
        signingBonus: fs.signingBonusBillion,
        totalValue: fs.totalBillion,
        startSeason: 2027,
        endSeason: fs.endYear,
        isFAEligible: false,
        faGrade: null,
        note: fs.note,
      };
    } else if (
      !raw.released_after_2026 &&
      findReal2027NonFaMultiYearContract({
        v18SourceId: raw.id,
        kboOfficialId: kboOfficialId,
        name: raw.name,
        teamId,
      })
    ) {
      const nonFa = findReal2027NonFaMultiYearContract({
        v18SourceId: raw.id,
        kboOfficialId: kboOfficialId,
        name: raw.name,
        teamId,
      })!;
      contract = {
        status: '확정',
        currency: 'KRW',
        years: nonFa.years,
        yearsRemaining: nonFa.years,
        annualSalary: nonFa.annualSalary,
        signingBonus: nonFa.signingBonus,
        totalValue: nonFa.totalValue,
        startSeason: nonFa.startSeason,
        endSeason: nonFa.endSeason,
        isFAEligible: false,
        faGrade: null,
        note: nonFa.note,
      };
    } else if (raw.released_after_2026) {
      const annual = estimateDomesticSalaryBillion(raw, ability, age);
      contract = {
        status: '만료',
        currency: 'KRW',
        years: 0,
        yearsRemaining: 0,
        annualSalary: annual,
        signingBonus: 0,
        totalValue: 0,
        startSeason: 2027,
        endSeason: 2026,
        isFAEligible: false,
        faGrade: null,
        note: raw.release_note ?? '2026시즌 종료 후 재계약 불가 (방출 · 자유계약)',
      };
    } else {
      const annual = estimateDomesticSalaryBillion(raw, ability, age);
      const endYear =
        typeof raw.contract_end_year === 'number' && raw.contract_end_year >= 2027
          ? raw.contract_end_year
          : 2027;
      const yearsRem = Math.max(1, endYear - 2026);
      const officialFaGrade = raw.fa_approved_2027 ? (raw.fa_grade_2027 ?? 'B') : undefined;
      contract = {
        status: raw.fa_approved_2027 ? 'FA' : '확정',
        currency: 'KRW',
        years: yearsRem,
        yearsRemaining: raw.fa_approved_2027 ? 0 : yearsRem,
        annualSalary: annual,
        signingBonus: 0,
        totalValue: Math.round(annual * yearsRem * 100) / 100,
        startSeason: 2027,
        endSeason: endYear,
        isFAEligible: raw.fa_approved_2027 || false,
        faGrade: officialFaGrade ?? null,
        note: raw.fa_approved_2027
          ? `2027 FA 승인 ${officialFaGrade ?? 'B'}등급 (계약 미확정 · FA 협상 대기)`
          : isDrafted2027
            ? '2027 KBO 신인 지명 선수 (최저연봉 3,300만 원)'
            : '2027 보류선수 (v18 재보정 DB)',
      };
    }

    const jerseyNum = raw.jersey && /^\d+$/.test(raw.jersey) ? Number(raw.jersey) : undefined;
    const seedH = hashStr(pid + raw.name);

    // 2026 공식 확정 주요 수상 이력 (한국시리즈 MVP 구자우 · 정규시즌 MVP 김도용 · 신인왕 허인수)
    const awardHonors2026: Player['awardHonors'] =
      kboOfficialId === '62404' || (raw.name === '구자우' && teamId === '삼성')
        ? [
            {
              season: 2026,
              awardType: '한국시리즈 MVP',
              label: '한국시리즈 MVP',
              teamId: '삼성',
              statSummary: '5G 타율 .500 (20타수 10안타) 1홈런 6타점 5득점 · 삼성 통산 9회 우승',
            },
          ]
        : kboOfficialId === '52605' || (raw.name === '김도용' && teamId === 'KIA')
          ? [
              {
                season: 2026,
                awardType: 'MVP',
                label: '정규시즌 MVP',
                teamId: 'KIA',
                statSummary: '135G 타율 .308 (153안타) 45홈런 118타점 120득점 · 홈런왕·장타율왕',
              },
            ]
          : kboOfficialId === '52764' || (raw.name === '허인수' && teamId === '한화')
            ? [
                {
                  season: 2026,
                  awardType: '신인왕',
                  label: 'KBO 신인왕',
                  teamId: '한화',
                  statSummary: '130G 타율 .283 (115안타) 20홈런 79타점 59득점 · 한화 주전 포수 신인왕',
                },
              ]
            : undefined;

    const milVer = raw.military_verified;
    const verifiedMilStatus: MilitaryStatus =
      category !== '국내'
        ? '해당 없음'
        : (milVer?.status ?? '미확인');
    const isServingMilitary = isMilitaryServing(verifiedMilStatus);
    const isRetired2026 = Boolean(raw.retired_after_2026);
    const isReleased2026 = Boolean(raw.released_after_2026) && !isRetired2026;
    const initialRosterTier: Player['rosterTier'] = isRetired2026
      ? '은퇴'
      : isReleased2026
        ? category === '국내'
          ? 'FA'
          : '제외후보'
        : isServingMilitary
          ? '대기'
          : raw.fa_approved_2027
            ? 'FA'
            : isDrafted2027
              ? ability >= 70
                ? '1군'
                : '2군'
              : raw.level_2026 === 1
                ? '1군'
                : '2군';

    const player: Player = {
      id: pid,
      originType: 'real',
      v18SourceId: pid,
      kboOfficialId,
      verifiedFutures2026: raw.futures_2026 ?? null,
      faApproved2027Grade: raw.fa_approved_2027 ? (raw.fa_grade_2027 ?? 'B') : undefined,
      awardHonors: awardHonors2026,
      name: raw.name,
      teamId,
      formerTeamId: raw.fa_approved_2027 || isReleased2026 ? teamId : undefined,
      releasedAfter2026: isReleased2026 || undefined,
      releaseDate: raw.release_date,
      releaseNote: raw.release_note,
      category,
      role,
      position,
      pitchRole:
        role === '투수'
          ? (raw.pitch_role ?? (position === 'CL' ? '마무리' : position === 'RP' ? '중간' : '선발'))
          : undefined,
      secondaryPositions:
        role === '타자' || raw.position === 'TWP' || pid === 'D2027-001'
          ? secondaryPositions
          : undefined,
      positionProficiency:
        role === '타자' || raw.position === 'TWP' || pid === 'D2027-001'
          ? positionProficiency
          : undefined,
      age,
      birthYear,
      birthDate,
      heightCm: raw.height_cm ?? null,
      weightKg: raw.weight_kg ?? null,
      bats: raw.bats === 'L' || raw.bats === 'R' || raw.bats === 'S' ? raw.bats : null,
      throws: raw.throws === 'L' || raw.throws === 'R' ? raw.throws : null,
      school: raw.school ?? null,
      debutYear: raw.debut_year ?? null,
      draftYear: raw.draft_year ?? null,
      militaryStatus: verifiedMilStatus,
      militaryNote: milVer?.note ?? (category !== '국내' ? '외국인/아시아쿼터 선수 (병역 해당 없음)' : undefined),
      militaryEnlistDate: milVer?.enlist_date,
      militaryDischargeDate: milVer?.discharge_date,
      militaryEnlistedSeason: milVer?.enlisted_season,
      militaryEnlistedRound: isServingMilitary ? 0 : undefined,
      militaryReturnSeason: milVer?.return_season,
      militaryReturnRound: milVer?.return_round,
      dataVerification: {
        verifiedAt: V18_DATA.verifiedAt,
        militarySource: milVer?.source,
        bioSource: raw.school || raw.birth_date ? 'KBO 공식 등록·드래프트 아카이브' : undefined,
      },
      ability,
      potential,
      abilityStatus: '확정',
      form: 0,
      fatigue: 0,
      lastPitchedRound: 0,
      consecutiveAppearances: 0,
      rosterTier: initialRosterTier,
      gameDayActive: initialRosterTier === '1군',
      contract,
      injury: null,
      morale: '보통',
      trainingFocus: null,
      serviceYears: realisticServiceYears,
      registrationDays: realisticRegistrationDays,
      clubTenureSeasons,
      careerSeasons,
      careerStats,
      careerHits: role === '타자' && careerStats && 'H' in careerStats ? careerStats.H : undefined,
      careerHR: role === '타자' && careerStats && 'HR' in careerStats ? careerStats.HR : undefined,
      careerWins: role === '투수' && careerStats && 'W' in careerStats ? careerStats.W : undefined,
      careerSO: role === '투수' && careerStats && 'SO' in careerStats ? careerStats.SO : undefined,
      careerTeamHistory,
      previousLeagueClub: raw.previous_league_club ?? undefined,
      isOneClubMan,
      uniformNumber: initialRosterTier === '제외후보' ? undefined : jerseyNum,
      nationality: resolveRealForeignNationality(raw.name, category, fm?.nationality),
      kboAdaptation:
        category === '외국인'
          ? 64 + (seedH % 14)
          : category === '아시아쿼터'
            ? 74 + (seedH % 12)
            : undefined,
      foreignAdaptationProfile:
        category !== '국내' ? assignForeignAdaptationProfile(ability, seedH) : undefined,
      recent3YrScore,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: 0,
      // 2027시즌 개인 성적은 반드시 0부터 시작 (기존 통산·연도별 기록은 historicalSeasons & careerStats로 보존)
      isTwoWay: raw.position === 'TWP' || pid === 'D2027-001' ? true : undefined,
      twoWaySecondaryPosition:
        raw.position === 'TWP' || pid === 'D2027-001'
          ? role === '투수'
            ? 'RF'
            : 'SP'
          : undefined,
      twoWayAltStats:
        raw.position === 'TWP' || pid === 'D2027-001'
          ? role === '투수'
            ? emptyBatterStats(false)
            : emptyPitcherStats(false)
          : undefined,
      stats: role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
      postseasonStats: role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
      v18Ratings: {
        overall: ability,
        potential,
        batting: raw.game_ratings?.batting ?? null,
        pitching: raw.game_ratings?.pitching ?? null,
      },
      v18Evaluation: {
        ...raw.evaluation_v18,
        ovr: ability,
        pot: potential,
      },
      rebalanceMeta: (raw.rebalance_v27 ?? raw.rebalance_v19)
        ? {
            prevOvr: (raw.rebalance_v27 ?? raw.rebalance_v19)!.prev_ovr,
            prevPot: (raw.rebalance_v27 ?? raw.rebalance_v19)!.prev_pot,
            newOvr: (raw.rebalance_v27 ?? raw.rebalance_v19)!.new_ovr,
            newPot: (raw.rebalance_v27 ?? raw.rebalance_v19)!.new_pot,
            ovrDelta: (raw.rebalance_v27 ?? raw.rebalance_v19)!.ovr_delta,
            potDelta: (raw.rebalance_v27 ?? raw.rebalance_v19)!.pot_delta,
            tier: (raw.rebalance_v27 ?? raw.rebalance_v19)!.tier,
            reason: (raw.rebalance_v27 ?? raw.rebalance_v19)!.reason,
          }
        : undefined,
      historicalSeasons,
      rookieInfo: isDrafted2027
        ? {
            draftId: raw.draft_pick ?? 0,
            pickNotation: `${raw.draft_round ?? 1}R 전체 ${raw.draft_pick ?? 1}번`,
            round: raw.draft_round ?? 1,
            pickInRound: ((raw.draft_pick ?? 1) - 1) % 10 + 1,
            originType: raw.school && /대|대학/.test(raw.school) ? '대학' : raw.school && /독립/.test(raw.school) ? '독립리그' : '고졸',
            school: raw.school ?? '미확인',
            signingBonusBillion:
              VERIFIED_2027_ROOKIE_BONUSES_BY_ID[pid] !== undefined
                ? VERIFIED_2027_ROOKIE_BONUSES_BY_ID[pid]
                : Math.max(0.3, Math.round((3.0 - ((raw.draft_round ?? 10) - 1) * 0.28) * 10) / 10),
            amateurSummary: `2027 KBO 신인 드래프트 ${raw.draft_round ?? 1}라운드 지명 (${raw.school ?? '출신교 미확인'})`,
          }
        : undefined,
      acquisitionInfo: isDrafted2027
        ? {
            type: '드래프트',
            draftYear: 2027,
            draftRound: raw.draft_round ?? undefined,
            draftPick: raw.draft_pick ?? undefined,
            label: `2027 ${raw.draft_round ?? 1}R 전체 ${raw.draft_pick ?? 1}번${raw.school ? ` (${raw.school})` : ''}`,
          }
        : raw.draft_year || raw.draft_round
          ? {
              type: '드래프트',
              draftYear: raw.draft_year ?? undefined,
              draftRound: raw.draft_round ?? undefined,
              draftPick: raw.draft_pick ?? undefined,
              label: [
                raw.draft_year ? `${raw.draft_year}` : '',
                raw.draft_method ?? (raw.draft_round ? `${raw.draft_round}R` : ''),
                raw.draft_rank_label ?? (raw.draft_pick ? `전체 ${raw.draft_pick}번` : ''),
              ]
                .filter(Boolean)
                .join(' ') || '드래프트 지명',
            }
          : category !== '국내'
            ? {
                type: category === '아시아쿼터' ? '아시아쿼터' : '외국인',
                label: category === '아시아쿼터' ? '아시아쿼터 영입' : '외국인 선수 영입',
              }
            : undefined,
      previousAnnualSalary: isDrafted2027 ? 0 : undefined,
      growthCurveProfile:
        age <= 22 && potential - ability >= 20
          ? '대기만성'
          : age >= 35 && ability >= 70
            ? '철강왕'
            : seedH % 5 === 0
              ? '조기개화'
              : '표준',
    };

    const traitSpec = lookupRealKboPlayerTrait(player);
    if (traitSpec) {
      player.hiddenTrait = traitSpec.hiddenTrait;
      if (traitSpec.growthCurveProfile) {
        player.growthCurveProfile = traitSpec.growthCurveProfile;
      }
    }
    if (role === '타자' || player.isTwoWay) {
      ensurePlayerPositionProficiencyInPlace(player);
    }
    if (
      (player.name === '박준용' || player.name === '박준용(2003)') &&
      player.teamId === '한화' &&
      (player.birthYear === 2003 || player.birthDate === '2003-03-02')
    ) {
      player.name = '박준용(2003)';
      if (!player.school) player.school = '세광고';
      if (!player.draftYear) player.draftYear = 2022;
    }
    players[pid] = player;
  }

  // 2027-01-01 기준 2027시즌 10개 구단 실제 현실 외국인·아시아쿼터 로스터 및 공식 확정 FA·비FA·보상·트레이드 반영
  applyReal2027ForeignRostersToRawPlayersInPlace(players);
  applyReal2027ConfirmedFaSigningsToPlayersInPlace(players);
  applyReal2027NonFaExtensionsToPlayersInPlace(players);
  applyReal2027Dec24DomesticTransfersToPlayersInPlace(players);
  applyReal2027ReserveExclusionsToPlayersInPlace(players);
  applyReal2027ReleasedMovesToPlayersInPlace(players);
  applyReal2027UlsanJoinersInPlace(players);
  applyRealPlayerRatingAdjustmentsInPlace(players);
  // 전 구단 선수 정보 점검 결과: 편성 전에 반영 (육성·보류명단 추가 선수는 합류 뒤 sanitizeCareerOvrPotInPlace에서 반영)
  applyRosterAuditToPlayersInPlace(players, { season: 2027, allowStatus: true, allowTransfer: true });
  for (const p of Object.values(players)) {
    if (p.id === '2026-SSG-57' && p.teamId === '삼성' && p.uniformNumber === undefined) {
      p.uniformNumber = allocateFreeTeamJersey(players, '삼성', p.id);
    }
  }

  // 구단별 1군(28명) / 선발 5 / 불펜 8 / 주전 9 / 벤치 6 자동 균형 구성
  const teams = {} as Record<TeamId, TeamState>;

  for (const tid of TEAM_IDS) {
    const teamPlayers = Object.values(players).filter(
      (p) =>
        p.teamId === tid &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보' &&
        !isMilitaryServing(p.militaryStatus)
    );

    const isRawDrafted2027 = (p: Player): boolean =>
      Boolean((p.v18SourceId?.startsWith('D2027-') || p.draftYear === 2027) && p.ability < 62);

    const pitchers = teamPlayers
      .filter((p) => p.role === '투수')
      .sort((a, b) => {
        const aScore =
          a.ability +
          (a.rosterTier === '1군' ? 4 : 0) +
          (a.category !== '국내' ? 3 : 0) -
          (isRawDrafted2027(a) ? 14 : 0);
        const bScore =
          b.ability +
          (b.rosterTier === '1군' ? 4 : 0) +
          (b.category !== '국내' ? 3 : 0) -
          (isRawDrafted2027(b) ? 14 : 0);
        return bScore - aScore;
      });

    const hitters = teamPlayers
      .filter((p) => p.role === '타자')
      .sort((a, b) => {
        const aScore =
          a.ability +
          (a.rosterTier === '1군' ? 4 : 0) +
          (a.category !== '국내' ? 4 : 0) -
          (isRawDrafted2027(a) ? 14 : 0);
        const bScore =
          b.ability +
          (b.rosterTier === '1군' ? 4 : 0) +
          (b.category !== '국내' ? 4 : 0) -
          (isRawDrafted2027(b) ? 14 : 0);
        return bScore - aScore;
      });

    // 선발 5명 (명시적 SP/선발 우선 · 전문 1이닝 구원투수는 불펜 유지 · 롱릴리프는 5선발 결원 시 대체 허용 · 저OVR 2027 신인 1군 선발 직행 억제)
    const activePitchers = pitchers.filter((p) => !isMilitaryServing(p.militaryStatus));
    const isHardReliever = (p: Player): boolean => {
      // 명시적으로 선발(SP/선발) 또는 롱릴리프(스윙맨)로 등록된 투수는 과거 구원 기록으로 선발 후보에서 완전 배제(-90)하지 않음
      if ((p.position === 'SP' && p.pitchRole === '선발') || p.pitchRole === '롱릴리프') {
        return false;
      }
      if (
        p.position === 'CL' ||
        p.pitchRole === '마무리' ||
        p.pitchRole === '셋업맨' ||
        p.pitchRole === '필승조' ||
        p.pitchRole === '중간' ||
        p.pitchRole === '중간계투' ||
        p.pitchRole === '추격조'
      ) {
        return true;
      }
      if (p.position === 'RP') {
        return true;
      }
      const cs = p.careerStats;
      if (cs && 'SV' in cs) {
        if (cs.SV >= 20) return true;
        if (cs.G >= 30 && cs.outs / Math.max(1, cs.G) < 6) return true;
      }
      return false;
    };
    const starterPool = [...activePitchers].sort((a, b) => {
      const aStam = a.v18Ratings?.pitching?.stamina_proxy ?? 50;
      const bStam = b.v18Ratings?.pitching?.stamina_proxy ?? 50;
      const aRelPen = isHardReliever(a) ? -90 : a.pitchRole === '롱릴리프' ? -14 : 0;
      const bRelPen = isHardReliever(b) ? -90 : b.pitchRole === '롱릴리프' ? -14 : 0;
      const aRookiePen = isRawDrafted2027(a) ? -28 : 0;
      const bRookiePen = isRawDrafted2027(b) ? -28 : 0;
      const aForBonus = a.category === '외국인' ? 3 : a.category === '아시아쿼터' ? 2 : 0;
      const bForBonus = b.category === '외국인' ? 3 : b.category === '아시아쿼터' ? 2 : 0;
      const aVal = a.ability * 1.6 + aStam * 0.2 + aForBonus + aRelPen + aRookiePen;
      const bVal = b.ability * 1.6 + bStam * 0.2 + bForBonus + bRelPen + bRookiePen;
      return bVal - aVal;
    });
    const rotationOrder: string[] = [];
    const usedPitchers = new Set<string>();
    for (const sp of starterPool.slice(0, 5)) {
      sp.position = 'SP';
      sp.pitchRole = '선발';
      sp.rosterTier = '1군';
      sp.gameDayActive = true;
      rotationOrder.push(sp.id);
      usedPitchers.add(sp.id);
    }

    // 불펜 8명 (1단계: 기량 우선으로 1군 불펜 8인 선발해 6선발 에이스·고OVR 계투 누락 방지 / 2단계: 마무리·필승조·중간·롱릴리프 보직 배정)
    const bpSelectionScore = (p: Player): number => {
      const closerBonus = p.position === 'CL' || p.pitchRole === '마무리' ? 5 : 0;
      const reliefRoleBonus =
        p.pitchRole === '필승조' || p.pitchRole === '셋업맨'
          ? p.ability >= 62
            ? 2.5
            : 0
          : p.pitchRole === '중간' || p.pitchRole === '중간계투' || p.pitchRole === '롱릴리프'
            ? 1
            : 0;
      const foreignBonus = p.category !== '국내' ? 2 : 0;
      const rookiePen = isRawDrafted2027(p) ? -15 : 0;
      return p.ability + closerBonus + reliefRoleBonus + foreignBonus + rookiePen;
    };
    const selectedBullpen = activePitchers
      .filter((p) => !usedPitchers.has(p.id))
      .sort((a, b) => bpSelectionScore(b) - bpSelectionScore(a) || b.ability - a.ability)
      .slice(0, 8);

    const bullpenOrder: string[] = [];
    if (selectedBullpen.length > 0) {
      // 1) 마무리 1명 선정 (기존 CL/마무리 우선, 없으면 비선발 중 최고 OVR)
      const closerCandidates = selectedBullpen
        .filter((p) => p.position === 'CL' || p.pitchRole === '마무리')
        .sort((a, b) => b.ability - a.ability);
      const closer =
        closerCandidates[0] ??
        [...selectedBullpen].sort((a, b) => {
          const aSpPen = a.position === 'SP' || a.pitchRole === '선발' ? -6 : 0;
          const bSpPen = b.position === 'SP' || b.pitchRole === '선발' ? -6 : 0;
          return b.ability + bSpPen - (a.ability + aSpPen);
        })[0];

      const remainingAfterCloser = selectedBullpen.filter((p) => p.id !== closer.id);

      // 2) 롱릴리프 1명 선정 (6선발 잉여 SP 또는 기존 롱릴리프 우선, 없으면 스태미나 최상위)
      let longReliever: Player | undefined;
      if (remainingAfterCloser.length >= 2) {
        longReliever = [...remainingAfterCloser].sort((a, b) => {
          const aLongScore =
            (a.position === 'SP' || a.pitchRole === '선발' ? 30 : a.pitchRole === '롱릴리프' ? 20 : 0) +
            (a.v18Ratings?.pitching?.stamina_proxy ?? 50) * 0.4 +
            a.ability * 0.2;
          const bLongScore =
            (b.position === 'SP' || b.pitchRole === '선발' ? 30 : b.pitchRole === '롱릴리프' ? 20 : 0) +
            (b.v18Ratings?.pitching?.stamina_proxy ?? 50) * 0.4 +
            b.ability * 0.2;
          return bLongScore - aLongScore;
        })[0];
      }

      // 3) 나머지 중간/필승조 기량순 정렬
      const middleRelievers = remainingAfterCloser
        .filter((p) => !longReliever || p.id !== longReliever.id)
        .sort((a, b) => {
          const aSetup = a.pitchRole === '필승조' || a.pitchRole === '셋업맨' ? 1.5 : 0;
          const bSetup = b.pitchRole === '필승조' || b.pitchRole === '셋업맨' ? 1.5 : 0;
          return b.ability + bSetup - (a.ability + aSetup);
        });

      const orderedBullpen = [closer, ...middleRelievers, ...(longReliever ? [longReliever] : [])];
      orderedBullpen.forEach((rp, idx) => {
        if (idx === 0) {
          rp.position = 'CL';
          rp.pitchRole = '마무리';
        } else if (longReliever && rp.id === longReliever.id) {
          rp.position = 'RP';
          rp.pitchRole = '롱릴리프';
        } else {
          rp.position = 'RP';
          rp.pitchRole = idx <= 3 ? '필승조' : idx <= 5 ? '중간' : '추격조';
        }
        rp.rosterTier = '1군';
        rp.gameDayActive = true;
        bullpenOrder.push(rp.id);
        usedPitchers.add(rp.id);
      });
    }

    // 나머지 투수는 2군 배치 (군복무 중인 선수는 '대기' 유지, 실제 보직 보존)
    for (const p of pitchers) {
      if (isMilitaryServing(p.militaryStatus)) {
        p.rosterTier = '대기';
        p.gameDayActive = false;
        continue;
      }
      if (!usedPitchers.has(p.id)) {
        p.rosterTier = '2군';
        p.gameDayActive = false;
        if (!p.pitchRole) {
          p.position = (p.v18Ratings?.pitching?.stamina_proxy ?? 45) >= 58 ? 'SP' : 'RP';
          p.pitchRole = p.position === 'SP' ? '선발' : '중간';
        }
      }
    }

    // 주전 9명 (각 수비 포지션 C, 1B, 2B, 3B, SS, LF, CF, RF + DH · 멀티 포지션 숙련도 반영 · 군복무 선수 제외)
    const activeHitters = hitters.filter((h) => !isMilitaryServing(h.militaryStatus));
    const requiredSlots: Position[] = ['C', 'SS', 'CF', '2B', '3B', '1B', 'RF', 'LF', 'DH'];
    const lineupOrder: string[] = [];
    const lineupPositions: Record<string, Position> = {};
    const usedHitters = new Set<string>();

    for (const slot of requiredSlots) {
      let chosen = activeHitters.find((h) => !usedHitters.has(h.id) && h.position === slot);
      if (!chosen && slot !== 'DH') {
        chosen = activeHitters
          .filter((h) => !usedHitters.has(h.id) && getPositionProficiency(h, slot) >= (slot === 'C' ? 60 : 62))
          .sort(
            (a, b) =>
              b.ability + getPositionProficiency(b, slot) * 0.25 - (a.ability + getPositionProficiency(a, slot) * 0.25)
          )[0];
      }
      if (!chosen) {
        chosen = activeHitters.find((h) => !usedHitters.has(h.id));
      }
      if (chosen) {
        chosen.rosterTier = '1군';
        chosen.gameDayActive = true;
        lineupOrder.push(chosen.id);
        lineupPositions[chosen.id] = slot;
        usedHitters.add(chosen.id);
      }
    }

    // 벤치 6명 (1군 기량 기준 충족 시 포수 백업 1명 우선 확보 · 저OVR 2027 신인은 2군 육성 유지)
    const benchOrder: string[] = [];
    const backupCatcher = activeHitters.find(
      (h) => !usedHitters.has(h.id) && h.position === 'C' && !isRawDrafted2027(h) && h.ability >= 56
    );
    if (backupCatcher) {
      backupCatcher.rosterTier = '1군';
      backupCatcher.gameDayActive = true;
      benchOrder.push(backupCatcher.id);
      usedHitters.add(backupCatcher.id);
    }
    for (const h of activeHitters) {
      if (benchOrder.length >= 6) break;
      if (!usedHitters.has(h.id)) {
        h.rosterTier = '1군';
        h.gameDayActive = true;
        benchOrder.push(h.id);
        usedHitters.add(h.id);
      }
    }
    // 나머지 야수는 2군 배치 (군복무 중인 선수는 '대기' 유지)
    for (const h of hitters) {
      if (isMilitaryServing(h.militaryStatus)) {
        h.rosterTier = '대기';
        h.gameDayActive = false;
        continue;
      }
      if (!usedHitters.has(h.id)) {
        h.rosterTier = '2군';
        h.gameDayActive = false;
      }
    }

    // KBO 정식 등록 선수 정원(68명) 준수: 1군+2군이 68명을 초과하는 구단은 최하위 2군 국내 자원을 육성선수로 배치
    const officialTeamPlayers = teamPlayers.filter(
      (p) => p.rosterTier === '1군' || p.rosterTier === '2군'
    );
    if (officialTeamPlayers.length > 68) {
      const overflowCount = officialTeamPlayers.length - 68;
      const demoteToDevCandidates = officialTeamPlayers
        .filter((p) => p.rosterTier === '2군' && p.category === '국내')
        .sort((a, b) => a.ability - b.ability || a.potential - b.potential);
      for (let i = 0; i < Math.min(overflowCount, demoteToDevCandidates.length); i++) {
        demoteToDevCandidates[i].rosterTier = '육성';
        demoteToDevCandidates[i].gameDayActive = false;
      }
    }

    // 실제 KBO 선수 중 공식 등번호 미확인 선수는 임의 번호를 생성하지 않고 미확인(undefined)으로 유지합니다.
    void isMilitaryResolved;

    teams[tid] = {
      teamId: tid,
      lineupOrder,
      lineupPositions,
      rotationOrder,
      bullpenOrder,
      benchOrder,
      nextStarterIdx: 0,
      atmosphere: '보통',
      popularity: KBO_TEAMS[tid].basePopularity,
      fanSentiment: 65,
      clubReputation: 70,
    };
  }

  // 한화 이글스 동명이인 투수 박준용(2002-06-03생 · 청운대 · 육성선수) 신규 등록 (기존 2003년생 세광고 박준용과 구분)
  if (!players['2026-HH-PJY-2002']) {
    const usedHhNums = new Set(
      Object.values(players)
        .filter((p) => p.teamId === '한화' && typeof p.uniformNumber === 'number')
        .map((p) => p.uniformNumber!)
    );
    let devNum = 105;
    while (usedHhNums.has(devNum) && devNum < 139) devNum++;
    const pjy2002 = buildHanwhaParkJunyoung2002Player('2027-01-01', 2027, devNum);
    players[pjy2002.id] = pjy2002;
  }

  // 2027 보류선수 공시 명단 누락 선수 추가: 구단 편성이 끝난 뒤 추가해 기존 선수 배치는 그대로 유지
  // (정식선수 68명이 찬 구단은 육성선수로 등록)
  addReal2027ReservePlayersInPlace(players);
  correctVerifiedPlayerBiosInPlace(players, '2027-01-01', new Set());

  enforceOvrPotInvariantInPlace(players);
  for (const pl of Object.values(players)) {
    ensurePlayerOotpRatingsInPlace(pl);
  }

  return {
    players,
    teams,
    coaches,
    faCoaches,
    v18Summary: {
      totalPlayers: Object.keys(players).length,
      officialRosterCount: V18_DATA.officialRosterCount,
      drafted2027Count,
      faApproved2027Count,
    },
  };
}
