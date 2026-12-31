import { getRookieSeniorityVoteFactor } from './rookieShowcase';
import { syncAllAgesToDateInPlace } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { ALL_TEAM_IDS, getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { recordExpansionMilestoneInPlace } from './expansionRules';
import { settleFinishedNationalTournamentsInPlace } from './franchiseSystems';
import { archiveCareerSeasonStatsToHistoricalInPlace } from '../data/playerMetadata';
import {
  AwardEntry,
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  LiveAwardCandidate,
  ManagerOfYearAward,
  MvpPressVoteEntry,
  PitcherStats,
  Player,
  PlayerAwardHonor,
  Position,
  RookieEligibilitySnapshot,
  RookiePressVoteEntry,
  SeasonAwards,
  TeamId,
} from '../types/kbo';
import { processForeignPlayersMlbExportInPlace } from './foreignLifecycleEngine';
import { joinPendingDraftedRookiesInPlace } from './rookieJoinEngine';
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
  formatRate2,
  formatRate3,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
} from './stats';

/**
 * 2026 KBO 공식 시즌 시상식 엔진
 *
 * 1. 골든글러브: 투수 1, 포수 1, 1루수·2루수·3루수·유격수 각 1, 외야수 3, 지명타자 1 = 총 10명
 * 2. 2026 KBO 공식 후보 기준:
 *    - 투수: 규정이닝(144이닝=432아웃) 또는 10승·30세이브·30홀드 + 공식 투수 타이틀홀더 예외
 *    - 야수·포수: 해당 포지션 720수비이닝 이상 + 공식 타격 타이틀홀더 예외
 *    - 지명타자: DH 297타석 이상 + 공식 타격 타이틀홀더 예외
 * 3. MVP: 투수·타자 통합 리그 전체 1명
 * 4. 신인왕: 당해 입단 또는 이전 5개 연도 입단 선수 중 해당 시즌 이전 누적 투구 30이닝 이하 또는
 *    타격 60타석 이하이며 해외 프로야구 기구 소속 경력이 없는 선수
 * 5. MVP·신인왕: 기록 기반 평가점수로 자동 선정
 * 6. 골든글러브: 포지션별 기록 평가점수로 자동 선정
 * 7. 투수·타자 0~100 정규화 점수로 직접 비교 가능
 * 8. 정규시즌 성적(player.stats)만 사용 (postseasonStats 배제)
 * 9. 한 선수가 MVP·신인왕·골든글러브 중복 수상 허용
 * 10. 시상식 화면 + 선수 프로필(awardHonors) + 역대 수상 기록(awardsHistory) 영구 저장
 * 11. 시즌별 중복 실행 방지(completedAwardsSeasons & awardsHistory season 체크)
 * 12. 모든 10개 KBO 구단 동일 규칙 적용
 * 13. 기존 선수 계약·팀 기록·구단 로고·UI·세이브 보존
 * 14. 시상식 확인 완료 후 오프시즌 단장 업무로 이동 (자동 다음 시즌 시작 금지)
 */

export const KBO_2026_AWARDS_RULES = {
  PITCHER_QUALIFIED_OUTS: 432, // 144.0 이닝 (10구단 144경기 기본값)
  PITCHER_MIN_WINS: 10,
  PITCHER_MIN_SAVES: 30,
  PITCHER_MIN_HOLDS: 30,
  FIELDER_MIN_DEFENSIVE_INNINGS: 720,
  DH_MIN_PA: 297,
  ROOKIE_MAX_PRIOR_YEARS: 5, // 입단 연도 포함 6년 차 이내 (season - entryYear <= 5)
  ROOKIE_MAX_ENTRY_YEAR_NUMBER: 6, // 해당 시즌 포함 입단 6년 차 이내
  ROOKIE_MAX_PRIOR_OUTS: 90, // 이전 시즌까지 1군 통산 30.0 이닝 이하
  ROOKIE_MAX_PRIOR_PA: 60, // 이전 시즌까지 1군 통산 60 타석 이하
  ROOKIE_PRESS_VOTER_COUNT: 100, // 한국야구기자회 기자단 AI 100인 투표
} as const;

/**
 * 정규시즌 경기 수(10구단 144경기 / 11구단 140경기 등)에 맞춘 KBO 골든글러브 공식 자격 기준 산출
 */
export function getSeasonGoldenGloveThresholds(totalRegularGames?: number): {
  regularGames: number;
  pitcherQualifiedOuts: number;
  fielderMinDefensiveInnings: number;
  dhMinPa: number;
} {
  const regularGames = Math.max(1, Math.round(totalRegularGames || 144));
  return {
    regularGames,
    pitcherQualifiedOuts: regularGames * 3,
    fielderMinDefensiveInnings: regularGames * 5,
    dhMinPa:
      regularGames === 144
        ? KBO_2026_AWARDS_RULES.DH_MIN_PA
        : Math.floor(regularGames * 3.1 * (2 / 3)),
  };
}

/**
 * 실존 KBO 역대 신인왕 기수상자 기준표 (동명이인 오판 방지 위해 출생연도 병기)
 */
const REAL_PRIOR_KBO_ROOKIE_WINNERS: Record<string, { wonSeason: number; birthYear: number }> = {
  허인수: { wonSeason: 2026, birthYear: 2003 },
  안현문: { wonSeason: 2025, birthYear: 2003 },
  김택윤: { wonSeason: 2024, birthYear: 2005 },
  문동준: { wonSeason: 2023, birthYear: 2003 },
  정철완: { wonSeason: 2022, birthYear: 1999 },
  이의린: { wonSeason: 2021, birthYear: 2002 },
  소형진: { wonSeason: 2020, birthYear: 2001 },
  정우용: { wonSeason: 2019, birthYear: 1999 },
  강백후: { wonSeason: 2018, birthYear: 1999 },
  이정휘: { wonSeason: 2017, birthYear: 1998 },
  신재영: { wonSeason: 2016, birthYear: 1989 },
  구자우: { wonSeason: 2015, birthYear: 1993 },
  박민욱: { wonSeason: 2014, birthYear: 1993 },
  이재한: { wonSeason: 2013, birthYear: 1990 },
  서건찬: { wonSeason: 2012, birthYear: 1989 },
  배영석: { wonSeason: 2011, birthYear: 1986 },
  양의진: { wonSeason: 2010, birthYear: 1987 },
  이용철: { wonSeason: 2009, birthYear: 1989 },
  최형욱: { wonSeason: 2008, birthYear: 1983 },
  류현준: { wonSeason: 2006, birthYear: 1987 },
};

export interface GoldenGloveEligibilityResult {
  eligible: boolean;
  reason: string;
  isTitleHolderException: boolean;
  defensiveInnings?: number;
}

export interface RookieEligibilityResult {
  eligible: boolean;
  reason: string;
  priorInnings: number;
  priorOuts: number;
  priorPA: number;
  entryYear: number;
  /** 해당 시즌 포함 입단 N년차 (1 = 당해 입단, 최대 6년차까지 자격) */
  entryYearNumber: number;
  yearsSinceDebut: number;
  hasOverseasProCareer: boolean;
  alreadyWonRookieOfYear: boolean;
}

function getRegularBatterStats(player: Player): BatterStats {
  return getPlayerSeasonBatterStats(player, false) ?? emptyBatterStats(false);
}

function getRegularPitcherStats(player: Player): PitcherStats {
  return getPlayerSeasonPitcherStats(player, false) ?? emptyPitcherStats(false);
}

/**
 * 정규시즌 야수 수비이닝 산출 (정규시즌 stats만 사용)
 * - defensiveInnings가 기록된 경우 직접 사용
 * - 미기록 세이브는 정규시즌 출전경기(G) * 8.0이닝으로 계산 (90경기 = 720수비이닝)
 */
export function getRegularDefensiveInnings(player: Player): number {
  if (player.role !== '타자' || player.position === 'DH') return 0;
  const b = getRegularBatterStats(player);
  if (typeof b.defensiveInnings === 'number' && Number.isFinite(b.defensiveInnings)) {
    return Math.max(0, Math.round(b.defensiveInnings));
  }
  const g = Math.max(0, b.G ?? 0);
  const pa = Math.max(0, b.PA ?? 0);
  if (g === 0 && pa === 0) return 0;
  // 경기당 평균 수비이닝 보정 (대타 위주 소규모 타석 선수 과대평가 방지)
  const avgPaPerGame = g > 0 ? pa / g : 0;
  const innPerGame = avgPaPerGame >= 3.2 ? 8.2 : avgPaPerGame >= 2.2 ? 7.2 : 5.0;
  return Math.round(g * innPerGame);
}

/** 골든글러브 야수 부문 구분 (외야 3개 포지션은 '외야수' 하나로 합산) */
export type GoldenGloveHitterGroup = 'C' | '1B' | '2B' | '3B' | 'SS' | 'OF' | 'DH';

const GG_GROUP_BY_POSITION: Partial<Record<string, GoldenGloveHitterGroup>> = {
  C: 'C', '1B': '1B', '2B': '2B', '3B': '3B', SS: 'SS', LF: 'OF', CF: 'OF', RF: 'OF', DH: 'DH',
};

export interface SeasonPositionUsage {
  /** 기록이 남아 있는 정규시즌 타자 출전 경기 수 */
  games: number;
  /** 부문별 수비이닝 (DH는 지명타자로 뛴 이닝) */
  innings: Partial<Record<GoldenGloveHitterGroup, number>>;
  /** 지명타자로 출전한 경기의 타석 수 */
  dhPA: number;
}

/**
 * 정규시즌 전 경기 박스스코어에서 선수별 실제 출전 포지션(수비이닝·DH 타석)을 집계
 * - 선발은 교체될 때까지, 교체 선수는 투입 이닝부터 경기 끝까지 (9이닝 기준)
 */
export function buildSeasonPositionUsage(career: CareerSave): Map<string, SeasonPositionUsage> {
  const map = new Map<string, SeasonPositionUsage>();
  for (const game of career.gamesLedger ?? []) {
    if (game.isPostseason || !game.boxscore) continue;
    for (const lines of [game.boxscore.awayBatters, game.boxscore.homeBatters]) {
      const exitInning = new Map<string, number>();
      for (const l of lines) {
        if (l.isSubstitute && l.replacedPlayerId && l.enteredInning) exitInning.set(l.replacedPlayerId, l.enteredInning);
      }
      for (const l of lines) {
        const u = map.get(l.playerId) ?? { games: 0, innings: {}, dhPA: 0 };
        map.set(l.playerId, u);
        u.games += 1;
        const group = GG_GROUP_BY_POSITION[l.position];
        if (!group) continue;
        const from = l.isSubstitute ? l.enteredInning ?? 8 : 1;
        const to = exitInning.get(l.playerId) ?? 10;
        u.innings[group] = (u.innings[group] ?? 0) + Math.max(0, Math.min(9, to - from));
        if (group === 'DH') u.dhPA += l.PA;
      }
    }
  }
  return map;
}

/** 출전 기록이 시즌 성적과 맞을 때만 사용 (경기 기록이 일부만 남은 예전 세이브는 기존 방식으로 판정) */
export function getReliablePositionUsage(
  player: Player,
  usageMap: Map<string, SeasonPositionUsage>
): SeasonPositionUsage | undefined {
  const usage = usageMap.get(player.id);
  if (!usage || usage.games < (getRegularBatterStats(player).G ?? 0) * 0.9) return undefined;
  return Object.keys(usage.innings).length > 0 ? usage : undefined;
}

const GG_GROUP_LABELS: Record<GoldenGloveHitterGroup, string> = {
  C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', OF: '외야수', DH: '지명타자',
};

export function goldenGloveGroupLabel(group: GoldenGloveHitterGroup | null): string | null {
  return group ? GG_GROUP_LABELS[group] : null;
}

/** 골든글러브 후보 부문: 실제로 가장 많이 뛴 포지션 (기록이 없으면 등록 포지션, 투타겸업 투수는 지명타자) */
export function resolveGoldenGloveHitterGroup(
  player: Player,
  usage?: SeasonPositionUsage
): GoldenGloveHitterGroup | null {
  const top = usage
    ? (Object.entries(usage.innings) as [GoldenGloveHitterGroup, number][]).sort((a, b) => b[1] - a[1])[0]
    : undefined;
  if (top) return top[0];
  return GG_GROUP_BY_POSITION[player.position] ?? (player.isTwoWay ? 'DH' : null);
}

/**
 * 해외 프로야구 기구(MLB·NPB·CPBL·MiLB 등) 소속 경력 여부 판정
 */
export function hasOverseasProBaseballCareer(player: Player): boolean {
  if (player.category !== '국내') return true;
  const prev = player.previousLeagueClub ?? '';
  if (/APB|JPB|MLB|NPB|CPBL|ABL|AAA|AA|마이너|메이저|빅리그|일본\s*프로|대만\s*프로|미국\s*프로|해외\s*프로|호주\s*프로/i.test(prev)) {
    return true;
  }
  const kboTeamSet = new Set<string>(ALL_TEAM_IDS);
  const hist = player.careerTeamHistory ?? [];
  for (const h of hist) {
    if ((h.league && h.league !== 'KBO') || h.mlbTeamName) return true;
    // KBO 10개 구단 소속 이력(예: '롯데 자이언츠')은 해외 구단 키워드 오탐 방지
    if (h.league === 'KBO' || (h.teamId && kboTeamSet.has(h.teamId))) continue;
    if (/APB|JPB|MLB|NPB|CPBL|AAA|AA|마이너|메이저|빅리그|요미우리|소프트뱅크|오릭스|한신|지바롯데|다저스|양키스|샌프란시스코\s*자이언츠|파드리스|컵스|블루제이스|모나크스|엠파이어스|골든스|네비게이터스|오렌지스|뱅갈스|팔콘스/i.test(h.teamLabel)) {
      return true;
    }
  }
  return false;
}

/**
 * 기존 KBO 신인왕(신인상) 기수상자 여부 판정 (나이·연차와 무관하게 기수상자는 영구 제외)
 */
export function hasAlreadyWonRookieOfYear(
  player: Player,
  currentSeason: number,
  career?: CareerSave
): { won: boolean; wonSeason?: number } {
  const honorMatch = (player.awardHonors ?? []).find(
    (h) => h.awardType === '신인왕' && h.season < currentSeason
  );
  if (honorMatch) {
    return { won: true, wonSeason: honorMatch.season };
  }
  if (career?.awardsHistory) {
    const histMatch = career.awardsHistory.find(
      (a) => a.season < currentSeason && a.rookieOfYear?.playerId === player.id
    );
    if (histMatch) {
      return { won: true, wonSeason: histMatch.season };
    }
  }
  const realMatch = REAL_PRIOR_KBO_ROOKIE_WINNERS[player.name];
  if (realMatch && realMatch.wonSeason < currentSeason) {
    const birthCompatible =
      typeof player.birthYear === 'number'
        ? Math.abs(player.birthYear - realMatch.birthYear) <= 1
        : Math.abs(currentSeason - player.age - realMatch.birthYear) <= 2;
    if (birthCompatible) {
      return { won: true, wonSeason: realMatch.wonSeason };
    }
  }
  return { won: false };
}

function parseHistoricalIpToOuts(ipRaw: unknown): number {
  if (typeof ipRaw === 'number' && Number.isFinite(ipRaw)) {
    const whole = Math.floor(ipRaw);
    const frac = Math.round((ipRaw - whole) * 10);
    return Math.max(0, whole * 3 + Math.min(2, Math.max(0, frac)));
  }
  if (typeof ipRaw === 'string') {
    const trimmed = ipRaw.trim();
    if (!trimmed) return 0;
    const m = trimmed.match(/^(\d+)(?:\.(\d))?$/);
    if (m) {
      const whole = Number(m[1]);
      const frac = m[2] ? Math.min(2, Number(m[2])) : 0;
      return Math.max(0, whole * 3 + frac);
    }
    const fracMatch = trimmed.match(/^(\d+)\s+(\d)\/3$/);
    if (fracMatch) {
      return Math.max(0, Number(fracMatch[1]) * 3 + Math.min(2, Number(fracMatch[2])));
    }
    const onlyThird = trimmed.match(/^(\d)\/3$/);
    if (onlyThird) {
      return Math.min(2, Number(onlyThird[1]));
    }
  }
  return 0;
}

/**
 * KBO 입단 연도 산출 (나이 제한 미적용 · 드래프트/입단 연도 우선)
 */
function resolveKboEntryYear(player: Player, season: number): number {
  if (typeof player.draftYear === 'number' && player.draftYear >= 1990 && player.draftYear <= season) {
    return player.draftYear;
  }
  if (
    typeof player.acquisitionInfo?.draftYear === 'number' &&
    player.acquisitionInfo.draftYear >= 1990 &&
    player.acquisitionInfo.draftYear <= season
  ) {
    return player.acquisitionInfo.draftYear;
  }
  const kboEntries = (player.careerTeamHistory ?? []).filter(
    (h) => (!h.league || h.league === 'KBO') && !h.mlbTeamName && Boolean(h.teamId) && h.fromSeason <= season
  );
  if (kboEntries.length > 0) {
    return Math.min(...kboEntries.map((h) => h.fromSeason));
  }
  const histYears = (player.historicalSeasons ?? [])
    .map((h) => h.season)
    .filter((s) => typeof s === 'number' && s >= 1990 && s <= season);
  if (histYears.length > 0) {
    return Math.min(...histYears);
  }
  if (player.rookieInfo) return season;
  return season - Math.max(0, player.serviceYears ?? 0);
}

/**
 * 이전 시즌까지의 KBO 1군 통산 이닝(아웃)·타석 산출
 * - 당해 시즌 성적(player.stats) 및 퓨처스리그 기록(futuresStats, verifiedFutures2026)은 완전 배제
 */
/**
 * 군 보류로 2027 명단에 뒤늦게 추가되어 연도별 1군 기록이 비어 있는 실존 선수의 확인된 1군 누적 하한
 * (신인왕 자격 오판 방지 · 언론 보도 기준 최소치, 실제 누적은 이보다 같거나 많음)
 * - 주승욱(키움): 2024 55경기 51⅔이닝 14세이브
 * - 육청민(KT): 2024 13경기 44⅔이닝
 * - 김범식(LG): 2023 10경기 27타수 + 2024 4월까지 36타수 → 60타석 초과
 */
const KNOWN_PRIOR_FIRST_TEAM_MINIMUMS: Record<string, { fromSeason: number; outs?: number; pa?: number }> = {
  'military2027-키움-주승욱': { fromSeason: 2025, outs: 155 },
  'military2027-KT-육청민': { fromSeason: 2025, outs: 134 },
  'military2027-LG-김범식': { fromSeason: 2025, pa: 63 },
};

function computePriorKboFirstTeamTotals(
  player: Player,
  season: number,
  effectiveYears: number
): { priorOuts: number; priorPA: number } {
  const raw = computePriorKboFirstTeamTotalsRaw(player, season, effectiveYears);
  const known = KNOWN_PRIOR_FIRST_TEAM_MINIMUMS[player.id];
  if (!known || season < known.fromSeason) return raw;
  return {
    priorOuts: Math.max(raw.priorOuts, known.outs ?? 0),
    priorPA: Math.max(raw.priorPA, known.pa ?? 0),
  };
}

function computePriorKboFirstTeamTotalsRaw(
  player: Player,
  season: number,
  effectiveYears: number
): { priorOuts: number; priorPA: number } {
  let histOuts = 0;
  let histPA = 0;
  let hasPriorHist = false;
  const accumulateHist = (rows: Player['historicalSeasons'], asPitcher: boolean) => {
    for (const h of rows ?? []) {
      if (typeof h.season !== 'number' || h.season >= season) continue;
      hasPriorHist = true;
      if (asPitcher) {
        histOuts += parseHistoricalIpToOuts(h.IP);
      } else {
        histPA += Math.max(0, Number(h.PA ?? (h.AB ?? 0) + (h.BB ?? 0)));
      }
    }
  };
  accumulateHist(player.historicalSeasons, player.role === '투수');
  if (player.isTwoWay && player.twoWayAltHistoricalSeasons) {
    accumulateHist(player.twoWayAltHistoricalSeasons, player.role !== '투수');
  }

  let csOuts = 0;
  let csPA = 0;
  let hasCareerStats = false;
  const accumulateCareer = (cs: Player['careerStats'] | Player['twoWayAltCareerStats']) => {
    if (!cs) return;
    if ('outs' in cs && typeof cs.outs === 'number') {
      hasCareerStats = true;
      csOuts = Math.max(csOuts, Math.max(0, cs.outs));
    } else if ('AB' in cs && (typeof cs.PA === 'number' || typeof cs.AB === 'number')) {
      hasCareerStats = true;
      csPA = Math.max(csPA, Math.max(0, cs.PA ?? cs.AB + (cs.BB ?? 0)));
    }
  };
  accumulateCareer(player.careerStats);
  if (player.isTwoWay) {
    accumulateCareer(player.twoWayAltCareerStats);
  }

  if (hasPriorHist || hasCareerStats) {
    return {
      priorOuts: Math.max(histOuts, csOuts),
      priorPA: Math.max(histPA, csPA),
    };
  }

  // 레거시/합성 세이브에 careerStats·historicalSeasons가 모두 없을 때만 최소 fallback 사용
  if (player.rookieInfo && effectiveYears === 0) {
    return { priorOuts: 0, priorPA: 0 };
  }
  if (player.role === '투수') {
    const est =
      effectiveYears >= 1 && (player.careerSO ?? 0) > 0
        ? Math.round((player.careerSO ?? 0) * 3.1)
        : effectiveYears >= 2 && (player.careerWins ?? 0) >= 3
        ? (player.careerWins ?? 0) * 45
        : 0;
    return { priorOuts: est, priorPA: 0 };
  }
  const estPa =
    effectiveYears >= 1 && (player.careerHits ?? 0) > 0
      ? Math.round((player.careerHits ?? 0) * 3.8)
      : 0;
  return { priorOuts: 0, priorPA: estPa };
}

/**
 * KBO 공식 신인왕 시즌 자격 판정 (시즌 개막 시점 기준 · 당해 성적 및 퓨처스 기록 제외 · 나이 제한 없음)
 * - 해당 시즌 포함 입단 6년 차 이내 (season - entryYear <= 5)
 * - 투수: 이전 시즌까지 1군 통산 30이닝(90아웃) 이하
 * - 타자: 이전 시즌까지 1군 통산 60타석 이하
 * - 해외 프로야구 소속 경력 없음
 * - 기존 신인왕 기수상자 제외
 */
export function evaluateOpeningDayRookieEligibility(
  player: Player,
  season: number,
  career?: CareerSave
): RookieEligibilitySnapshot {
  const entryYear = resolveKboEntryYear(player, season);
  const yearsSinceEntry = Math.max(0, season - entryYear);
  const effectiveYears = Math.max(yearsSinceEntry, Math.max(0, player.serviceYears ?? 0));
  const entryYearNumber = effectiveYears + 1;

  const hasOverseas = hasOverseasProBaseballCareer(player);
  const priorWin = hasAlreadyWonRookieOfYear(player, season, career);
  const { priorOuts, priorPA } = computePriorKboFirstTeamTotals(player, season, effectiveYears);
  const priorInnings = Number((priorOuts / 3).toFixed(1));

  if (hasOverseas) {
    return {
      season,
      eligible: false,
      entryYear,
      entryYearNumber,
      priorInnings,
      priorOuts,
      priorPA,
      hasOverseasProCareer: true,
      alreadyWonRookieOfYear: priorWin.won,
      reason: '해외 프로야구 소속 경력 보유 (신인왕 자격 제외)',
    };
  }

  if (priorWin.won) {
    return {
      season,
      eligible: false,
      entryYear,
      entryYearNumber,
      priorInnings,
      priorOuts,
      priorPA,
      hasOverseasProCareer: false,
      alreadyWonRookieOfYear: true,
      reason: `기존 신인왕 수상자 (${priorWin.wonSeason ? `${priorWin.wonSeason}년 수상` : '기수상'} · 후보 제외)`,
    };
  }

  if (entryYearNumber > KBO_2026_AWARDS_RULES.ROOKIE_MAX_ENTRY_YEAR_NUMBER) {
    return {
      season,
      eligible: false,
      entryYear,
      entryYearNumber,
      priorInnings,
      priorOuts,
      priorPA,
      hasOverseasProCareer: false,
      alreadyWonRookieOfYear: false,
      reason: `입단 ${entryYearNumber}년 차 (입단 6년 차 이내 기준 초과)`,
    };
  }

  if ((player.role === '투수' || player.isTwoWay) && priorOuts > KBO_2026_AWARDS_RULES.ROOKIE_MAX_PRIOR_OUTS) {
    return {
      season,
      eligible: false,
      entryYear,
      entryYearNumber,
      priorInnings,
      priorOuts,
      priorPA: player.isTwoWay ? priorPA : 0,
      hasOverseasProCareer: false,
      alreadyWonRookieOfYear: false,
      reason: `이전 1군 통산 ${formatIP(priorOuts)}이닝 (30이닝 상한 초과)`,
    };
  }

  if ((player.role === '타자' || player.isTwoWay) && priorPA > KBO_2026_AWARDS_RULES.ROOKIE_MAX_PRIOR_PA) {
    return {
      season,
      eligible: false,
      entryYear,
      entryYearNumber,
      priorInnings: player.isTwoWay ? priorInnings : 0,
      priorOuts: player.isTwoWay ? priorOuts : 0,
      priorPA,
      hasOverseasProCareer: false,
      alreadyWonRookieOfYear: false,
      reason: `이전 1군 통산 ${priorPA}타석 (60타석 상한 초과)`,
    };
  }

  const yearLabel = entryYearNumber === 1 ? '입단 1년 차(순수 신인)' : `입단 ${entryYearNumber}년 차`;
  const priorLabel = player.isTwoWay
    ? `이전 1군 ${formatIP(priorOuts)}이닝(≤30IP) · ${priorPA}타석(≤60PA)`
    : player.role === '투수'
      ? `이전 1군 ${formatIP(priorOuts)}이닝(≤30IP)`
      : `이전 1군 ${priorPA}타석(≤60PA)`;

  return {
    season,
    eligible: true,
    entryYear,
    entryYearNumber,
    priorInnings: player.role === '투수' || player.isTwoWay ? priorInnings : 0,
    priorOuts: player.role === '투수' || player.isTwoWay ? priorOuts : 0,
    priorPA: player.role === '타자' || player.isTwoWay ? priorPA : 0,
    hasOverseasProCareer: false,
    alreadyWonRookieOfYear: false,
    reason: `${yearLabel} · ${priorLabel} · 신인왕 자격 충족 (나이 무관)`,
  };
}

/**
 * 시즌 개막 시점·새 게임·다음 시즌 전환·세이브 로드 시 전 선수 신인왕 자격을 자동 판정·저장합니다.
 * - 당해 시즌 성적과 퓨처스 기록은 자격 판정에서 완전 제외됩니다.
 */
export function syncSeasonRookieEligibilityInPlace(career: CareerSave): {
  season: number;
  eligibleCount: number;
} {
  const season = career.season;
  let eligibleCount = 0;
  for (const p of Object.values(career.players)) {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') {
      p.rookieEligibility = undefined;
      continue;
    }
    const snap = evaluateOpeningDayRookieEligibility(p, season, career);
    p.rookieEligibility = snap;
    if (snap.eligible) eligibleCount += 1;
  }
  return { season, eligibleCount };
}

/**
 * KBO 공식 신인왕 자격 검증 (시즌 개막 스냅샷 우선 활용 + 당해 출전 여부 옵션)
 */
export function checkRookieOfYearEligibility(
  player: Player,
  season: number,
  options?: {
    career?: CareerSave;
    requireCurrentSeasonAppearance?: boolean;
    ignoreCachedSnapshot?: boolean;
  }
): RookieEligibilityResult {
  const snap =
    !options?.ignoreCachedSnapshot && player.rookieEligibility?.season === season
      ? player.rookieEligibility
      : evaluateOpeningDayRookieEligibility(player, season, options?.career);

  if (!snap.eligible) {
    return {
      eligible: false,
      reason: snap.reason,
      priorInnings: snap.priorInnings,
      priorOuts: snap.priorOuts,
      priorPA: snap.priorPA,
      entryYear: snap.entryYear,
      entryYearNumber: snap.entryYearNumber,
      yearsSinceDebut: Math.max(0, snap.entryYearNumber - 1),
      hasOverseasProCareer: snap.hasOverseasProCareer,
      alreadyWonRookieOfYear: snap.alreadyWonRookieOfYear,
    };
  }

  const requireAppearance = options?.requireCurrentSeasonAppearance !== false;
  if (requireAppearance) {
    if (player.isTwoWay) {
      const ps = getRegularPitcherStats(player);
      const bs = getRegularBatterStats(player);
      if ((ps.outs ?? 0) <= 0 && (bs.PA ?? 0) <= 0) {
        return {
          eligible: false,
          reason: '당해 정규시즌 1군 등판·타석 기록 없음',
          priorInnings: snap.priorInnings,
          priorOuts: snap.priorOuts,
          priorPA: snap.priorPA,
          entryYear: snap.entryYear,
          entryYearNumber: snap.entryYearNumber,
          yearsSinceDebut: Math.max(0, snap.entryYearNumber - 1),
          hasOverseasProCareer: false,
          alreadyWonRookieOfYear: false,
        };
      }
    } else if (player.role === '투수') {
      const ps = getRegularPitcherStats(player);
      if ((ps.outs ?? 0) <= 0) {
        return {
          eligible: false,
          reason: '당해 정규시즌 1군 등판 기록 없음',
          priorInnings: snap.priorInnings,
          priorOuts: snap.priorOuts,
          priorPA: 0,
          entryYear: snap.entryYear,
          entryYearNumber: snap.entryYearNumber,
          yearsSinceDebut: Math.max(0, snap.entryYearNumber - 1),
          hasOverseasProCareer: false,
          alreadyWonRookieOfYear: false,
        };
      }
    } else {
      const bs = getRegularBatterStats(player);
      if ((bs.PA ?? 0) <= 0) {
        return {
          eligible: false,
          reason: '당해 정규시즌 1군 타석 기록 없음',
          priorInnings: 0,
          priorOuts: 0,
          priorPA: snap.priorPA,
          entryYear: snap.entryYear,
          entryYearNumber: snap.entryYearNumber,
          yearsSinceDebut: Math.max(0, snap.entryYearNumber - 1),
          hasOverseasProCareer: false,
          alreadyWonRookieOfYear: false,
        };
      }
    }
  }

  return {
    eligible: true,
    reason: snap.reason,
    priorInnings: snap.priorInnings,
    priorOuts: snap.priorOuts,
    priorPA: snap.priorPA,
    entryYear: snap.entryYear,
    entryYearNumber: snap.entryYearNumber,
    yearsSinceDebut: Math.max(0, snap.entryYearNumber - 1),
    hasOverseasProCareer: false,
    alreadyWonRookieOfYear: false,
  };
}

function estimateBatterWarFromStats(player: Player, b: BatterStats): number {
  const pa = b.PA ?? 0;
  const ab = b.AB ?? 0;
  if (pa <= 0 || ab <= 0) return 0;
  const ops = calcOPS(b) ?? 0.65;
  const sb = b.SB ?? 0;
  const posBonusPer500: Partial<Record<Position, number>> = {
    C: 0.75,
    SS: 0.65,
    CF: 0.45,
    '2B': 0.3,
    '3B': 0.2,
    RF: 0.0,
    LF: -0.15,
    '1B': -0.35,
    DH: -0.65,
  };
  const effectivePos: Position = player.role === '투수' ? 'DH' : player.position;
  const posAdj = (posBonusPer500[effectivePos] ?? 0) * Math.min(1.25, pa / 500);
  const battingRuns = ((ops - 0.73) * 138 + 14.5) * (pa / 500);
  const baserunningRuns = sb * 0.16;
  const war = (battingRuns + baserunningRuns) / 10.4 + posAdj;
  return Number(Math.max(-2.0, Math.min(11.5, war)).toFixed(2));
}

function estimatePitcherWarFromStats(ps: PitcherStats): number {
  const outs = ps.outs ?? 0;
  if (outs <= 0) return 0;
  const ip = outs / 3;
  const era = calcERA(ps.ER, ps.outs) ?? 5.2;
  const whip = calcWHIP(ps.H, ps.BB, ps.outs) ?? 1.5;
  const sv = ps.SV ?? 0;
  const hld = ps.HLD ?? 0;
  const so = ps.SO ?? 0;
  const isReliever = sv >= 8 || hld >= 8 || ((ps.GS ?? 0) <= 5 && ip < 100);
  const replacementEra = isReliever ? 5.15 : 5.45;
  const runsSaved = ((replacementEra - era) * ip) / 9 + (1.42 - whip) * (ip / 38) + so * 0.025;
  const leverageBonus = isReliever ? sv * 0.045 + hld * 0.032 : 0;
  const war = runsSaved / 9.8 + leverageBonus;
  return Number(Math.max(-1.8, Math.min(9.5, war)).toFixed(2));
}

/**
 * 정규시즌 성적 기반 추정 WAR 산출 (정규시즌 1군 기록만 사용 · 투타 겸업 시 투·타 WAR 합산)
 */
export function estimatePlayerSeasonWar(player: Player): number {
  if (player.isTwoWay) {
    const b = getPlayerSeasonBatterStats(player, false);
    const ps = getPlayerSeasonPitcherStats(player, false);
    const batWar = b && (b.PA ?? 0) > 0 ? estimateBatterWarFromStats(player, b) : 0;
    const pitWar = ps && (ps.outs ?? 0) > 0 ? estimatePitcherWarFromStats(ps) : 0;
    return Number(Math.max(-2.5, Math.min(13.5, batWar + pitWar)).toFixed(2));
  }
  if (player.role === '타자') {
    return estimateBatterWarFromStats(player, getRegularBatterStats(player));
  }
  return estimatePitcherWarFromStats(getRegularPitcherStats(player));
}

function computeRookieTeamContribution(
  player: Player,
  teamRank: number,
  teamPct: number
): number {
  // 팀 성적 보너스(최대 ~22점)는 반드시 선수의 실제 1군 출장·기여 비중(participationWeight)에 비례 적용
  // (1위 팀 벤치/소표본 선수가 공짜 점수로 신인왕을 타는 왜곡 원천 차단)
  const rawTeamBonus =
    (teamRank <= 5 ? 9 + (6 - teamRank) * 1.4 : 4 + (11 - teamRank) * 0.6) +
    Math.max(0, (teamPct - 0.42) * 24);

  const calcBatContrib = (): number => {
    const b = getRegularBatterStats(player);
    const pa = b.PA ?? 0;
    const g = b.G ?? 0;
    const ops = calcOPS(b) ?? 0.6;
    const participationWeight = Math.min(1, (pa / 360) * 0.75 + (g / 105) * 0.25);
    const qualityMult = Math.max(0.45, Math.min(1.25, 0.55 + Math.max(0, ops - 0.62) * 2.1));
    const prod =
      ((b.RBI ?? 0) * 0.48 +
        (b.R ?? 0) * 0.42 +
        (b.HR ?? 0) * 1.35 +
        (b.H ?? 0) * 0.2 +
        (b.SB ?? 0) * 0.35 +
        pa * 0.03) *
      qualityMult;
    const teamPts = rawTeamBonus * participationWeight;
    return Number(Math.max(0, Math.min(100, teamPts + Math.min(78, prod * 0.68))).toFixed(1));
  };
  const calcPitContrib = (): number => {
    const ps = getRegularPitcherStats(player);
    const ip = (ps.outs ?? 0) / 3;
    const g = ps.G ?? 0;
    const gs = ps.GS ?? 0;
    const era = calcERA(ps.ER, ps.outs) ?? 5.5;
    const isReliever = (ps.SV ?? 0) >= 6 || (ps.HLD ?? 0) >= 6 || (gs <= 5 && ip < 90);
    const participationWeight = isReliever
      ? Math.min(1, (ip / 50) * 0.6 + (g / 45) * 0.4)
      : Math.min(1, (ip / 115) * 0.78 + (gs / 20) * 0.22);
    const qualityMult = Math.max(0.4, Math.min(1.3, 0.6 + Math.max(0, 4.9 - era) * 0.24));
    const prod =
      ((ps.W ?? 0) * 4.4 +
        (ps.SV ?? 0) * 2.25 +
        (ps.HLD ?? 0) * 1.9 +
        ip * 0.24 +
        (ps.SO ?? 0) * 0.12) *
      qualityMult;
    const teamPts = rawTeamBonus * participationWeight;
    return Number(Math.max(0, Math.min(100, teamPts + Math.min(78, prod * 0.78))).toFixed(1));
  };
  if (player.isTwoWay) {
    const batC = calcBatContrib();
    const pitC = calcPitContrib();
    return Number(Math.min(100, Math.max(batC, pitC) + Math.min(batC, pitC) * 0.45).toFixed(1));
  }
  return player.role === '타자' ? calcBatContrib() : calcPitContrib();
}

function getRookiePlayingTimeTier(
  player: Player,
  seasonProgress: number
): { tier: 'primary' | 'secondary' | 'tiny'; volumeMultiplier: number } {
  const prog = Math.max(0.18, Math.min(1, seasonProgress));
  const evalBatTier = (): { tier: 'primary' | 'secondary' | 'tiny'; volumeMultiplier: number } => {
    const b = getRegularBatterStats(player);
    const pa = b.PA ?? 0;
    const g = b.G ?? 0;
    const primaryMinPa = Math.round(180 * prog);
    const primaryMinG = Math.round(60 * prog);
    const secondaryMinPa = Math.round(80 * prog);
    const secondaryMinG = Math.round(25 * prog);
    const effRate = Math.max(pa / (380 * prog), g / (110 * prog));
    const volumeMultiplier = Number(
      Math.max(0.32, Math.min(1.08, 0.32 + Math.pow(Math.min(1.15, effRate), 0.85) * 0.72)).toFixed(3)
    );
    if (pa >= primaryMinPa || g >= primaryMinG) {
      return { tier: 'primary', volumeMultiplier };
    }
    if (pa >= secondaryMinPa || g >= secondaryMinG) {
      return { tier: 'secondary', volumeMultiplier: Math.min(volumeMultiplier, 0.76) };
    }
    return { tier: 'tiny', volumeMultiplier: Math.min(volumeMultiplier, 0.45) };
  };
  const evalPitTier = (): { tier: 'primary' | 'secondary' | 'tiny'; volumeMultiplier: number } => {
    const ps = getRegularPitcherStats(player);
    const outs = ps.outs ?? 0;
    const ip = outs / 3;
    const g = ps.G ?? 0;
    const gs = ps.GS ?? 0;
    const w = ps.W ?? 0;
    const sv = ps.SV ?? 0;
    const hld = ps.HLD ?? 0;
    const isReliever = sv >= 5 || hld >= 5 || (gs <= 4 && ip < 85);

    const primaryMinOuts = Math.round(120 * prog); // 40.0 IP at 144G
    const primaryMinG = Math.round(30 * prog); // 30G bullpen at 144G
    const secondaryMinOuts = Math.round(45 * prog); // 15.0 IP at 144G
    const secondaryMinG = Math.round(12 * prog);

    const effRate = isReliever
      ? Math.max(ip / (55 * prog), g / (48 * prog), (sv + hld) / (18 * prog))
      : Math.max(ip / (115 * prog), gs / (20 * prog));
    const volumeMultiplier = Number(
      Math.max(0.32, Math.min(1.08, 0.32 + Math.pow(Math.min(1.15, effRate), 0.85) * 0.72)).toFixed(3)
    );

    if (
      outs >= primaryMinOuts ||
      g >= primaryMinG ||
      w >= Math.max(3, Math.round(5 * prog)) ||
      sv >= Math.max(3, Math.round(6 * prog)) ||
      hld >= Math.max(4, Math.round(8 * prog))
    ) {
      return { tier: 'primary', volumeMultiplier };
    }
    if (outs >= secondaryMinOuts || g >= secondaryMinG) {
      return { tier: 'secondary', volumeMultiplier: Math.min(volumeMultiplier, 0.76) };
    }
    return { tier: 'tiny', volumeMultiplier: Math.min(volumeMultiplier, 0.45) };
  };
  if (player.isTwoWay) {
    const bt = evalBatTier();
    const pt = evalPitTier();
    const tierRank = { primary: 3, secondary: 2, tiny: 1 } as const;
    return tierRank[bt.tier] > tierRank[pt.tier] ||
      (bt.tier === pt.tier && bt.volumeMultiplier >= pt.volumeMultiplier)
      ? bt
      : pt;
  }
  return player.role === '타자' ? evalBatTier() : evalPitTier();
}

/**
 * 신인왕 수상 기준 (게임 밸런스용 — KBO 공식 자격과 별개, 수상자 성적 하한)
 * 시즌 진행률(prog)에 비례해 적용하며, 시즌 종료 시(144경기 기준) 아래 수치:
 * - 타자: 300타석 또는 100경기 이상 + OPS .720 이상 + WAR 1.5 이상
 * - 선발: 90이닝 이상 + ERA 4.30 이하 + WAR 1.5 이상
 * - 불펜: 45경기 또는 45이닝 이상 + ERA 3.60 이하 + (세이브+홀드 12 이상 또는 WAR 1.2 이상)
 */
export const ROOKIE_AWARD_STANDARD = {
  batterMinPa: 300,
  batterMinG: 100,
  batterMinOps: 0.72,
  batterMinWar: 1.5,
  starterMinIp: 90,
  starterMaxEra: 4.3,
  starterMinWar: 1.5,
  relieverMinG: 45,
  relieverMinIp: 45,
  relieverMaxEra: 3.6,
  relieverMinSvHld: 12,
  relieverMinWar: 1.2,
} as const;

export function meetsRookieAwardStandard(player: Player, war: number, seasonProgress = 1): boolean {
  const S = ROOKIE_AWARD_STANDARD;
  const prog = Math.max(0.18, Math.min(1, seasonProgress));
  const bat = (): boolean => {
    const b = getRegularBatterStats(player);
    const pa = b.PA ?? 0;
    const g = b.G ?? 0;
    const ops = calcOPS(b) ?? 0;
    return (pa >= S.batterMinPa * prog || g >= S.batterMinG * prog) && ops >= S.batterMinOps && war >= S.batterMinWar * prog;
  };
  const pit = (): boolean => {
    const ps = getRegularPitcherStats(player);
    const ip = (ps.outs ?? 0) / 3;
    const g = ps.G ?? 0;
    const gs = ps.GS ?? 0;
    const era = calcERA(ps.ER, ps.outs) ?? 99;
    const svHld = (ps.SV ?? 0) + (ps.HLD ?? 0);
    const starter = gs >= 10 * prog && ip >= S.starterMinIp * prog * 0.8;
    if (starter) return ip >= S.starterMinIp * prog && era <= S.starterMaxEra && war >= S.starterMinWar * prog;
    return (
      (g >= S.relieverMinG * prog || ip >= S.relieverMinIp * prog) &&
      era <= S.relieverMaxEra &&
      (svHld >= S.relieverMinSvHld * prog || war >= S.relieverMinWar * prog)
    );
  };
  if (player.isTwoWay) return bat() || pit();
  return player.role === '타자' ? bat() : pit();
}

/**
 * 한국야구기자회 기자단 AI 투표 (100명 · 1위 5점 / 2위 3점 / 3위 1점)
 * - WAR, 타격 성적, 투구 성적, 팀 기여도 및 1군 출장 비중을 기자단 성향별로 종합 평가하여 최종 수상자 선정
 */
export function runRookieOfYearPressVote(
  career: CareerSave,
  options?: { season?: number; voterCount?: number; limit?: number }
): {
  voterCount: number;
  entries: RookiePressVoteEntry[];
} {
  const season = options?.season ?? career.season;
  const voterCount = options?.voterCount ?? KBO_2026_AWARDS_RULES.ROOKIE_PRESS_VOTER_COUNT;
  const validTeamSet = new Set<string>(getActiveTeamIds(career));
  // 시즌 진행률 (정규시즌 완료 또는 수동 픽스처(gamesPlayed=0)에서는 1.0 기준 적용)
  const totalRegGames = Math.max(1, career.totalRegularGames || 144);
  const seasonProgress =
    career.gamesPlayed <= 0 ? 1 : Math.max(0.18, Math.min(1, career.gamesPlayed / totalRegGames));

  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const standingByTeam = new Map<TeamId, { rank: number; pct: number }>();
  standings.forEach((row, idx) => {
    standingByTeam.set(row.teamId, { rank: idx + 1, pct: row.pct });
  });

  const activeKboPlayers = Object.values(career.players).filter(
    (p) =>
      validTeamSet.has(p.teamId) &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
  );

  const rawPool = activeKboPlayers
    .map((p) => {
      const elig = checkRookieOfYearEligibility(p, season, {
        career,
        requireCurrentSeasonAppearance: true,
      });
      if (!elig.eligible) return null;
      const statScore = computeNormalizedRegularAwardScore(p);
      if (statScore <= 0) return null;
      const war = estimatePlayerSeasonWar(p);
      const st = standingByTeam.get(p.teamId) ?? { rank: 5, pct: 0.5 };
      const teamContribution = computeRookieTeamContribution(p, st.rank, st.pct);
      const ptInfo = getRookiePlayingTimeTier(p, seasonProgress);
      // WAR(0~100 환산): 음수 WAR은 크게 감점, WAR 0 -> 14, WAR 3 -> 64, WAR 5 -> 97
      const warScore =
        war < 0
          ? Math.max(0, 14 + war * 14)
          : Math.max(0, Math.min(100, 14 + war * 16.5));
      return {
        player: p,
        elig,
        war,
        statScore,
        teamContribution,
        warScore,
        tier: ptInfo.tier,
        volumeMultiplier: ptInfo.volumeMultiplier,
        meetsStandard: meetsRookieAwardStandard(p, war, seasonProgress),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  if (rawPool.length === 0) {
    return { voterCount, entries: [] };
  }

  // 현실적인 KBO 신인왕 후보군 필터링:
  // 1군 실질 출장 기준(144G 기준 타자 60G/180PA · 투수 40IP/30G/5승/6세이브/8홀드) 충족 후보를 최우선
  // 수상 기준(ROOKIE_AWARD_STANDARD) 충족자가 있으면 그들만 1위 후보 (기준 미달자는 투표지 2~3위 칸 보강용으로만 감점 반영)
  const standardPool = rawPool.filter((c) => c.meetsStandard);
  const primaryPool = standardPool.length > 0 ? standardPool : rawPool.filter((c) => c.tier === 'primary');
  const secondaryPool = standardPool.length > 0
    ? rawPool.filter((c) => !c.meetsStandard && c.tier === 'primary')
    : rawPool.filter((c) => c.tier === 'secondary');
  const primaryIds = new Set(primaryPool.map((c) => c.player.id));
  let pool = primaryPool;
  if (pool.length === 0) {
    pool = secondaryPool.length > 0 ? secondaryPool : rawPool;
  } else if (pool.length < 3 && secondaryPool.length > 0) {
    // 1위 후보는 실질 출장 기준 충족자 중에서 나오되, 투표지 2~3위 칸 구성을 위해 보조 후보 보강
    pool = [...primaryPool, ...secondaryPool];
  }

  // 결정론적 기자단 AI 100명 투표 (4개 기자단 성향: 세이버/WAR 35명 · 클래식 성적 30명 · 팀기여/임팩트 20명 · 균형파 15명)
  const rng = new SeededRng((season * 7919 + career.gamesPlayed * 97 + pool.length * 31) >>> 0);
  const voteTallies = new Map<
    string,
    { points: number; first: number; second: number; third: number }
  >();
  for (const c of pool) {
    voteTallies.set(c.player.id, { points: 0, first: 0, second: 0, third: 0 });
  }

  for (let v = 0; v < voterCount; v++) {
    // 기자단 성향별 가중치
    let wWar: number;
    let wStat: number;
    let wTeam: number;
    if (v < Math.round(voterCount * 0.35)) {
      // 세이버메트릭스·WAR 중시 기자단
      wWar = 0.56;
      wStat = 0.30;
      wTeam = 0.14;
    } else if (v < Math.round(voterCount * 0.65)) {
      // 클래식 타격·투구 기록 중시 기자단
      wWar = 0.26;
      wStat = 0.56;
      wTeam = 0.18;
    } else if (v < Math.round(voterCount * 0.85)) {
      // 팀 성적·임팩트·기여도 중시 기자단
      wWar = 0.32;
      wStat = 0.34;
      wTeam = 0.34;
    } else {
      // 종합 균형형 기자단
      wWar = 0.44;
      wStat = 0.38;
      wTeam = 0.18;
    }

    const ballot = pool
      .map((c) => {
        const jitter = (rng.next() - 0.5) * 5.2;
        const baseVal = c.warScore * wWar + c.statScore * wStat + c.teamContribution * wTeam;
        const tierPenalty = primaryPool.length > 0 && !primaryIds.has(c.player.id) ? 0.68 : 1;
        const val = baseVal * c.volumeMultiplier * tierPenalty * getRookieSeniorityVoteFactor(c.elig.entryYearNumber) + jitter;
        return { id: c.player.id, val };
      })
      .sort((a, b) => b.val - a.val);

    if (ballot[0]) {
      const t = voteTallies.get(ballot[0].id)!;
      t.points += 5;
      t.first += 1;
    }
    if (ballot[1]) {
      const t = voteTallies.get(ballot[1].id)!;
      t.points += 3;
      t.second += 1;
    }
    if (ballot[2]) {
      const t = voteTallies.get(ballot[2].id)!;
      t.points += 1;
      t.third += 1;
    }
  }

  const maxPointsPerPlayer = voterCount * 5;
  const ranked: RookiePressVoteEntry[] = pool
    .map((c) => {
      const t = voteTallies.get(c.player.id)!;
      const tierPenalty = primaryPool.length > 0 && !primaryIds.has(c.player.id) ? 0.68 : 1;
      const combinedScore = Number(
        (
          (c.warScore * 0.44 + c.statScore * 0.38 + c.teamContribution * 0.18) *
          c.volumeMultiplier *
          tierPenalty
        ).toFixed(1)
      );
      return {
        rank: 0,
        playerId: c.player.id,
        playerName: c.player.name,
        teamId: c.player.teamId,
        position: c.player.position,
        role: c.player.role,
        age: c.player.age,
        entryYearNumber: c.elig.entryYearNumber,
        war: c.war,
        statSummary: (() => {
          if (c.player.isTwoWay) {
            const hasBat = (getRegularBatterStats(c.player).PA ?? 0) >= 30;
            const hasPit = (getRegularPitcherStats(c.player).outs ?? 0) >= 30;
            if (hasBat && hasPit) {
              return `[투] ${buildPitcherSummary(c.player)} / [타] ${buildBatterSummary(c.player)}`;
            }
          }
          return c.player.role === '투수' ? buildPitcherSummary(c.player) : buildBatterSummary(c.player);
        })(),
        teamContribution: c.teamContribution,
        normalizedScore: combinedScore,
        totalVotePoints: t.points,
        firstPlaceVotes: t.first,
        secondPlaceVotes: t.second,
        thirdPlaceVotes: t.third,
        voteSharePct: Number(((t.points / Math.max(1, maxPointsPerPlayer)) * 100).toFixed(1)),
        eligibilityNote: c.elig.reason,
      };
    })
    .sort(
      (a, b) =>
        // 수상 기준 충족자가 있으면 수상자는 반드시 그중에서 (미달자는 득표가 많아도 뒤로)
        (standardPool.length > 0 ? Number(primaryIds.has(b.playerId)) - Number(primaryIds.has(a.playerId)) : 0) ||
        b.totalVotePoints - a.totalVotePoints ||
        b.firstPlaceVotes - a.firstPlaceVotes ||
        b.war - a.war ||
        b.normalizedScore - a.normalizedScore
    );

  ranked.forEach((entry, idx) => {
    entry.rank = idx + 1;
  });

  return {
    voterCount,
    entries: options?.limit ? ranked.slice(0, options.limit) : ranked,
  };
}

/**
 * 시즌 진행 중 공식 신인왕 후보 실시간 TOP 10 순위 산출 (공식 자격 + WAR + 기자단 AI 예상 득표율)
 */
export function computeLiveRookieRace(
  career: CareerSave,
  limit = 10
): LiveAwardCandidate[] {
  const { entries } = runRookieOfYearPressVote(career, { limit });
  return entries.map((e) => ({
    rank: e.rank,
    playerId: e.playerId,
    playerName: e.playerName,
    teamId: e.teamId,
    position: e.position,
    role: e.role,
    score: e.normalizedScore,
    statSummary: `WAR ${e.war.toFixed(1)} · ${e.statSummary}`,
    war: e.war,
    entryYearNumber: e.entryYearNumber,
    projectedVoteSharePct: e.voteSharePct,
    tag: `입단 ${e.entryYearNumber}년 차 · ${e.age}세`,
  }));
}

/**
 * 정규시즌 타자 기록 기반 0~100 정규화 평가점수 (postseasonStats 절대 미사용)
 */
export function computeNormalizedBatterScore(player: Player): number {
  const b = getRegularBatterStats(player);
  const pa = b.PA ?? 0;
  const ab = b.AB ?? 0;
  if (pa <= 0 || ab <= 0) return 0;

  const avg = calcAVG(b.H, b.AB) ?? 0;
  const ops = calcOPS(b) ?? 0.5;
  const hr = b.HR ?? 0;
  const rbi = b.RBI ?? 0;
  const h = b.H ?? 0;
  const r = b.R ?? 0;
  const sb = b.SB ?? 0;
  const bb = b.BB ?? 0;

  // 규정타석(446타석) 대비 출장 비중 계수 + 극소표본(150타석 미만) 왜곡 방지 램프
  const sampleRamp = Math.min(1, pa / 150);
  const volumeFactor = Math.min(
    1.06,
    (0.32 + (Math.min(pa, 560) / 446) * 0.68) * (0.2 + 0.8 * Math.pow(sampleRamp, 0.85))
  );

  // KBO 역사적 최정상 MVP 타자(.380 / 1.180 OPS / 40HR / 140RBI) ≈ 96~100점 (100점 포화 동률 방지)
  // 올스타급(.315 / .930 OPS / 26HR / 105RBI) ≈ 74~80점 · 준수한 주전(.280 / .800 OPS / 15HR) ≈ 52~58점
  const ratePoints =
    Math.max(0, ops - 0.52) * 41 + // .800 -> 11.5, 1.100 -> 23.8
    Math.max(0, avg - 0.19) * 51;  // .280 -> 4.6, .350 -> 8.2
  const countingPoints =
    hr * 0.58 +
    rbi * 0.135 +
    h * 0.068 +
    r * 0.088 +
    sb * 0.18 +
    bb * 0.05;

  const raw = (ratePoints + countingPoints) * volumeFactor;
  return Number(Math.max(0, Math.min(100, raw)).toFixed(1));
}

/**
 * 정규시즌 투수 기록 기반 0~100 정규화 평가점수 (postseasonStats 절대 미사용)
 */
export function computeNormalizedPitcherScore(player: Player, totalRegularGames = 144): number {
  return scorePitcherStats(getRegularPitcherStats(player), totalRegularGames);
}

/** 불펜 투수로 뛴 시즌인지 */
function isRelieverSeason(ps: PitcherStats): boolean {
  return (ps.SV ?? 0) >= 12 || (ps.HLD ?? 0) >= 12 || ((ps.GS ?? 0) <= 5 && (ps.outs ?? 0) / 3 < 100);
}

/** 골든글러브 투표에서 불펜 투수 평가 비중 — 실제 투표처럼 선발 우선, 역대급 시즌일 때만 경쟁 */
const GG_RELIEVER_WEIGHT = 0.8;

/**
 * 골든글러브 투수 부문 점수 (MVP·타이틀 평가 점수와 별개).
 * gamesPlayed 가 시즌 전체보다 적으면 지금까지의 기록을 시즌 끝까지 늘려 잡아 예상 순위에 쓴다.
 */
export function computeGoldenGlovePitcherScore(
  player: Player,
  totalRegularGames = 144,
  gamesPlayed = totalRegularGames
): number {
  const ps = getRegularPitcherStats(player);
  const pace = Math.max(1, totalRegularGames / Math.max(20, gamesPlayed));
  const season: PitcherStats =
    pace === 1
      ? ps
      : (Object.fromEntries(
          Object.entries(ps).map(([k, v]) => [k, typeof v === 'number' ? v * pace : v])
        ) as unknown as PitcherStats);
  const score = scorePitcherStats(season, totalRegularGames);
  return isRelieverSeason(season) ? Number((score * GG_RELIEVER_WEIGHT).toFixed(1)) : score;
}

function scorePitcherStats(ps: PitcherStats, totalRegularGames: number): number {
  const outs = ps.outs ?? 0;
  if (outs <= 0) return 0;

  const ip = outs / 3;
  const regGames = Math.max(1, Math.round(totalRegularGames || 144));
  const era = calcERA(ps.ER, ps.outs) ?? 6.5;
  const whip = calcWHIP(ps.H, ps.BB, ps.outs) ?? 1.7;
  const w = ps.W ?? 0;
  const l = ps.L ?? 0;
  const sv = ps.SV ?? 0;
  const hld = ps.HLD ?? 0;
  const so = ps.SO ?? 0;

  if (isRelieverSeason(ps)) {
    // 마무리/필승조: 40세이브 1.80 ERA 70IP 85K ≈ 78~85점 (32이닝 미만 소표본 왜곡 방지)
    const relSampleRamp = Math.min(1, ip / 32);
    const relVolume = Math.min(
      1.04,
      (0.35 + (Math.min(ip, 80) / 60) * 0.65) * (0.2 + 0.8 * Math.pow(relSampleRamp, 0.85))
    );
    const eraPts = Math.max(0, 4.6 - era) * 9.8;
    const whipPts = Math.max(0, 1.55 - whip) * 14;
    const countPts = sv * 0.82 + hld * 0.68 + w * 1.2 + so * 0.14 - l * 0.7;
    const raw = (eraPts + whipPts + countPts) * relVolume;
    return Number(Math.max(0, Math.min(100, raw)).toFixed(1));
  }

  // 선발 투수: 20승 1.75 ERA 200IP 200K 0.92 WHIP ≈ 94~98점 (100점 포화 동률 방지)
  // 올스타급(15승 2.50 ERA 180IP 165K) ≈ 75~82점 · 준수한 3선발(10승 3.70 ERA 150IP) ≈ 52~58점
  const starterSampleRamp = Math.min(1, ip / 65);
  const starterVolume = Math.min(
    1.06,
    (0.28 + (Math.min(ip, 200) / regGames) * 0.72) * (0.2 + 0.8 * Math.pow(starterSampleRamp, 0.85))
  );
  const eraPts = Math.max(0, 5.15 - era) * 8.4;
  const whipPts = Math.max(0, 1.58 - whip) * 12;
  const countPts = w * 1.52 + so * 0.092 + ip * 0.068 + sv * 0.55 + hld * 0.4 - l * 0.45;
  const raw = (eraPts + whipPts + countPts) * starterVolume;
  return Number(Math.max(0, Math.min(100, raw)).toFixed(1));
}

export type { MvpPressVoteEntry };

/**
 * 한국야구기자회 공식 정규시즌 MVP 투표 시뮬레이션 (100인 · KBO 공식 5순위 배점: 1위 8점 / 2위 4점 / 3위 3점 / 4위 2점 / 5위 1점)
 * - 투·타 대등 WAR, 비포화 정규시즌 성적 지수, 공식 개인 타이틀 관왕 보너스, 규정 출장 신뢰도, 가을야구 팀 성적을 종합 평가
 */
export function runMvpPressVote(
  career: CareerSave,
  options?: {
    season?: number;
    voterCount?: number;
    limit?: number;
    battingTitleHolderMap?: Map<string, string[]>;
    pitchingTitleHolderMap?: Map<string, string[]>;
  }
): {
  voterCount: number;
  entries: MvpPressVoteEntry[];
} {
  const season = options?.season ?? career.season;
  const voterCount = options?.voterCount ?? 100;
  const validTeamSet = new Set<string>(getActiveTeamIds(career));
  const totalRegGames = Math.max(1, career.totalRegularGames || 144);
  const seasonProgress =
    career.gamesPlayed <= 0 ? 1 : Math.max(0.18, Math.min(1, career.gamesPlayed / totalRegGames));

  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const standingByTeam = new Map<TeamId, { rank: number; pct: number }>();
  standings.forEach((row, idx) => {
    standingByTeam.set(row.teamId, { rank: idx + 1, pct: row.pct });
  });

  const titles =
    options?.battingTitleHolderMap && options?.pitchingTitleHolderMap
      ? {
          battingTitleHolderMap: options.battingTitleHolderMap,
          pitchingTitleHolderMap: options.pitchingTitleHolderMap,
        }
      : computeOfficialRegularTitles(career);

  const activeKboPlayers = Object.values(career.players).filter(
    (p) =>
      validTeamSet.has(p.teamId) &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
  );

  const rawPool = activeKboPlayers
    .map((p) => {
      const statScore = computeNormalizedRegularAwardScore(p, totalRegGames);
      if (statScore <= 0) return null;
      const war = estimatePlayerSeasonWar(p);
      const titleLabels = p.isTwoWay
        ? [
            ...(titles.battingTitleHolderMap.get(p.id) ?? []),
            ...(titles.pitchingTitleHolderMap.get(p.id) ?? []),
          ]
        : p.role === '타자'
          ? titles.battingTitleHolderMap.get(p.id) ?? []
          : titles.pitchingTitleHolderMap.get(p.id) ?? [];
      const titleBonus =
        titleLabels.length >= 3
          ? 9.5
          : titleLabels.length === 2
          ? 6.5
          : titleLabels.length === 1
          ? 3.5
          : 0;

      const st = standingByTeam.get(p.teamId) ?? { rank: 5, pct: 0.5 };
      const teamBonus =
        (st.rank === 1 ? 10 : st.rank <= 3 ? 7.5 : st.rank <= 5 ? 5 : Math.max(0, (10 - st.rank) * 0.7)) +
        Math.max(0, (st.pct - 0.45) * 14);

      const computeBatPrimary = () => {
        const b = getRegularBatterStats(p);
        const pa = b.PA ?? 0;
        const g = b.G ?? 0;
        return {
          primary: pa >= Math.round(300 * seasonProgress) || g >= Math.round(85 * seasonProgress) || titleLabels.length > 0,
          rel: Math.max(0.45, Math.min(1.04, 0.45 + Math.min(1.05, pa / (480 * seasonProgress)) * 0.57)),
        };
      };
      const computePitPrimary = () => {
        const ps = getRegularPitcherStats(p);
        const ip = (ps.outs ?? 0) / 3;
        const sv = ps.SV ?? 0;
        const hld = ps.HLD ?? 0;
        const isRel = sv >= 12 || hld >= 12 || ((ps.GS ?? 0) <= 5 && ip < 100);
        return {
          primary: isRel
            ? ip >= Math.round(45 * seasonProgress) || sv >= Math.round(20 * seasonProgress) || hld >= Math.round(22 * seasonProgress) || titleLabels.length > 0
            : ip >= Math.round(110 * seasonProgress) || (ps.W ?? 0) >= Math.round(10 * seasonProgress) || titleLabels.length > 0,
          rel: isRel
            ? Math.max(0.45, Math.min(1.0, 0.45 + Math.min(1, ip / (65 * seasonProgress)) * 0.55))
            : Math.max(0.45, Math.min(1.04, 0.45 + Math.min(1.05, ip / (165 * seasonProgress)) * 0.57)),
        };
      };

      let isPrimary = false;
      let volumeReliability = 1;
      if (p.isTwoWay) {
        const bat = computeBatPrimary();
        const pit = computePitPrimary();
        isPrimary = bat.primary || pit.primary;
        volumeReliability = Math.max(bat.rel, pit.rel);
      } else if (p.role === '타자') {
        const bat = computeBatPrimary();
        isPrimary = bat.primary;
        volumeReliability = bat.rel;
      } else {
        const pit = computePitPrimary();
        isPrimary = pit.primary;
        volumeReliability = pit.rel;
      }

      // WAR 0~10.5를 비포화 0~115 스케일로 매핑 (투·타 완전 대등)
      const warScore = Math.max(0, war * 11.2);
      const classicScore = statScore + titleBonus;

      return {
        player: p,
        war,
        statScore,
        titleLabels,
        titleBonus,
        teamRank: st.rank,
        teamBonus,
        warScore,
        classicScore,
        isPrimary,
        volumeReliability,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  if (rawPool.length === 0) {
    return { voterCount, entries: [] };
  }

  const primaryPool = rawPool.filter((c) => c.isPrimary);
  const candidatePool = (primaryPool.length >= 5 ? primaryPool : rawPool)
    .sort(
      (a, b) =>
        (b.warScore * 0.48 + b.classicScore * 0.4 + b.teamBonus * 0.85) * b.volumeReliability -
        (a.warScore * 0.48 + a.classicScore * 0.4 + a.teamBonus * 0.85) * a.volumeReliability
    )
    .slice(0, 20);

  const rng = new SeededRng((season * 104729 + career.gamesPlayed * 131 + candidatePool.length * 17) >>> 0);
  const tallies = new Map<string, { points: number; first: number }>();
  for (const c of candidatePool) {
    tallies.set(c.player.id, { points: 0, first: 0 });
  }

  const slotPoints = [8, 4, 3, 2, 1];
  for (let v = 0; v < voterCount; v++) {
    let wWar: number;
    let wClassic: number;
    let wTeam: number;
    if (v < Math.round(voterCount * 0.35)) {
      wWar = 0.58;
      wClassic = 0.32;
      wTeam = 0.10;
    } else if (v < Math.round(voterCount * 0.65)) {
      wWar = 0.30;
      wClassic = 0.56;
      wTeam = 0.14;
    } else if (v < Math.round(voterCount * 0.85)) {
      wWar = 0.36;
      wClassic = 0.40;
      wTeam = 0.24;
    } else {
      wWar = 0.46;
      wClassic = 0.40;
      wTeam = 0.14;
    }

    const ballot = candidatePool
      .map((c) => {
        const jitter = (rng.next() - 0.5) * 4.2;
        const val =
          (c.warScore * wWar + c.classicScore * wClassic + c.teamBonus * 4.8 * wTeam) *
            c.volumeReliability +
          jitter;
        return { id: c.player.id, val };
      })
      .sort((a, b) => b.val - a.val);

    for (let s = 0; s < Math.min(5, ballot.length); s++) {
      const rec = tallies.get(ballot[s].id)!;
      rec.points += slotPoints[s];
      if (s === 0) rec.first += 1;
    }
  }

  const maxPointsPerPlayer = voterCount * 8;
  const ranked: MvpPressVoteEntry[] = candidatePool
    .map((c) => {
      const t = tallies.get(c.player.id)!;
      const composite = Number(
        Math.min(
          100,
          (c.warScore * 0.45 + c.classicScore * 0.43 + c.teamBonus * 0.72) * c.volumeReliability
        ).toFixed(1)
      );
      const titleText = c.titleLabels.length > 0 ? ` · ${c.titleLabels.length}관왕(${c.titleLabels.slice(0, 2).join('·')})` : '';
      return {
        rank: 0,
        playerId: c.player.id,
        playerName: c.player.name,
        teamId: c.player.teamId,
        position: c.player.position,
        role: c.player.role,
        war: c.war,
        statScore: c.statScore,
        titleLabels: c.titleLabels,
        teamRank: c.teamRank,
        statSummary: (() => {
          if (c.player.isTwoWay) {
            const hasBat = (getRegularBatterStats(c.player).PA ?? 0) >= 30;
            const hasPit = (getRegularPitcherStats(c.player).outs ?? 0) >= 30;
            if (hasBat && hasPit) {
              return `[투] ${buildPitcherSummary(c.player)} / [타] ${buildBatterSummary(c.player)}`;
            }
          }
          return c.player.role === '투수' ? buildPitcherSummary(c.player) : buildBatterSummary(c.player);
        })(),
        normalizedScore: composite,
        totalVotePoints: t.points,
        firstPlaceVotes: t.first,
        voteSharePct: Number(((t.points / Math.max(1, maxPointsPerPlayer)) * 100).toFixed(1)),
        eligibilityNote: `기자단 ${voterCount}인 투표 ${t.points}점(1위표 ${t.first}표) · WAR ${c.war.toFixed(1)}${titleText} · 팀 ${c.teamRank}위`,
      };
    })
    .sort(
      (a, b) =>
        b.totalVotePoints - a.totalVotePoints ||
        b.firstPlaceVotes - a.firstPlaceVotes ||
        b.war - a.war ||
        b.normalizedScore - a.normalizedScore
    );

  ranked.forEach((e, idx) => {
    e.rank = idx + 1;
  });

  return {
    voterCount,
    entries: options?.limit ? ranked.slice(0, options.limit) : ranked,
  };
}

export function computeLiveMvpRace(career: CareerSave, limit = 10): LiveAwardCandidate[] {
  const { entries } = runMvpPressVote(career, { limit });
  return entries.map((e) => ({
    rank: e.rank,
    playerId: e.playerId,
    playerName: e.playerName,
    teamId: e.teamId,
    position: e.position,
    role: e.role,
    score: e.normalizedScore,
    statSummary: `WAR ${e.war.toFixed(1)} · ${e.statSummary}`,
    war: e.war,
    projectedVoteSharePct: e.voteSharePct,
    tag:
      e.titleLabels.length > 0
        ? `${e.titleLabels.length}관왕 · 팀 ${e.teamRank}위`
        : `팀 ${e.teamRank}위 · ${e.role}`,
  }));
}

/**
 * 투수·타자 공통 0~100 정규시즌 평가점수 (직접 비교 가능)
 */
export function computeNormalizedRegularAwardScore(player: Player, totalRegularGames = 144): number {
  if (player.isTwoWay) {
    const pitScore = computeNormalizedPitcherScore(player, totalRegularGames);
    const batScore = computeNormalizedBatterScore(player);
    if (pitScore > 0 && batScore > 0) {
      // 투타 겸업 동시 활약 시 주 지표 + 보조 지표 가산 (100점 상한)
      const hi = Math.max(pitScore, batScore);
      const lo = Math.min(pitScore, batScore);
      return Number(Math.min(100, hi + lo * 0.35).toFixed(1));
    }
    return Math.max(pitScore, batScore);
  }
  return player.role === '투수'
    ? computeNormalizedPitcherScore(player, totalRegularGames)
    : computeNormalizedBatterScore(player);
}

/**
 * 공식 정규시즌 개인 타이틀 산출 (정규시즌 성적만 사용)
 */
export function computeOfficialRegularTitles(career: CareerSave): {
  battingTitles: AwardEntry[];
  pitchingTitles: AwardEntry[];
  battingTitleHolderMap: Map<string, string[]>;
  pitchingTitleHolderMap: Map<string, string[]>;
} {
  const battingTitleKeys = [
    { key: 'AVG', label: '타격왕(타율)' },
    { key: 'HR', label: '홈런왕' },
    { key: 'RBI', label: '타점왕' },
    { key: 'H', label: '최다안타' },
    { key: 'R', label: '득점왕' },
    { key: 'SB', label: '도루왕' },
    { key: 'OBP', label: '출루율왕' },
    { key: 'SLG', label: '장타율왕' },
  ] as const;

  const pitchingTitleKeys = [
    { key: 'ERA', label: '평균자책점상' },
    { key: 'W', label: '다승왕' },
    { key: 'SO', label: '탈삼진왕' },
    { key: 'SV', label: '세이브왕' },
    { key: 'HLD', label: '홀드왕' },
    { key: 'WPCT', label: '승률왕' },
  ] as const;

  const battingTitleHolderMap = new Map<string, string[]>();
  const pitchingTitleHolderMap = new Map<string, string[]>();

  const battingTitles: AwardEntry[] = battingTitleKeys.flatMap((t): AwardEntry[] => {
    const leaders = computeLeaderboards(career, t.key).filter((e) => e.rank === 1);
    return leaders.map((top): AwardEntry => {
      const cur = battingTitleHolderMap.get(top.playerId) ?? [];
      if (!cur.includes(t.label)) cur.push(t.label);
      battingTitleHolderMap.set(top.playerId, cur);
      const pl = career.players[top.playerId];
      return {
        category: t.label,
        playerId: top.playerId,
        playerName: top.playerName,
        teamId: top.teamId,
        statSummary: top.displayValue,
        normalizedScore: pl ? computeNormalizedRegularAwardScore(pl) : undefined,
      };
    });
  });

  const pitchingTitles: AwardEntry[] = pitchingTitleKeys.flatMap((t): AwardEntry[] => {
    const leaders = computeLeaderboards(career, t.key).filter((e) => e.rank === 1);
    return leaders.map((top): AwardEntry => {
      const cur = pitchingTitleHolderMap.get(top.playerId) ?? [];
      if (!cur.includes(t.label)) cur.push(t.label);
      pitchingTitleHolderMap.set(top.playerId, cur);
      const pl = career.players[top.playerId];
      return {
        category: t.label,
        playerId: top.playerId,
        playerName: top.playerName,
        teamId: top.teamId,
        statSummary: top.displayValue,
        normalizedScore: pl ? computeNormalizedRegularAwardScore(pl) : undefined,
      };
    });
  });

  return {
    battingTitles,
    pitchingTitles,
    battingTitleHolderMap,
    pitchingTitleHolderMap,
  };
}

/**
 * 2026 KBO 공식 골든글러브 후보 자격 검증
 * - 투수: 규정이닝(144IP) OR 10승 OR 30세이브 OR 30홀드 OR 공식 투수 타이틀홀더 예외
 * - 야수/포수: 해당 포지션 720수비이닝 이상 OR 공식 타격 타이틀홀더 예외
 * - 지명타자: DH 297타석 이상 OR 공식 타격 타이틀홀더 예외
 * - usage가 있으면 실제 출전 포지션의 수비이닝·DH 타석으로 판정 (등록 포지션만 같은 경우는 자격 없음)
 */
export function checkGoldenGloveEligibility(
  player: Player,
  slotType: 'P' | 'FIELDER' | 'DH',
  titleHolderLabels: string[],
  totalRegularGames = 144,
  usage?: SeasonPositionUsage
): GoldenGloveEligibilityResult {
  const hasTitle = titleHolderLabels.length > 0;
  const rules = getSeasonGoldenGloveThresholds(totalRegularGames);

  if (slotType === 'P') {
    const ps = getRegularPitcherStats(player);
    const outs = ps.outs ?? 0;
    const w = ps.W ?? 0;
    const sv = ps.SV ?? 0;
    const hld = ps.HLD ?? 0;

    if (outs >= rules.pitcherQualifiedOuts) {
      return {
        eligible: true,
        reason: `규정이닝 충족 (${formatIP(outs)}이닝 ≥ ${rules.regularGames}IP)`,
        isTitleHolderException: false,
      };
    }
    if (w >= KBO_2026_AWARDS_RULES.PITCHER_MIN_WINS) {
      return {
        eligible: true,
        reason: `10승 기준 충족 (${w}승)`,
        isTitleHolderException: false,
      };
    }
    if (sv >= KBO_2026_AWARDS_RULES.PITCHER_MIN_SAVES) {
      return {
        eligible: true,
        reason: `30세이브 기준 충족 (${sv}세이브)`,
        isTitleHolderException: false,
      };
    }
    if (hld >= KBO_2026_AWARDS_RULES.PITCHER_MIN_HOLDS) {
      return {
        eligible: true,
        reason: `30홀드 기준 충족 (${hld}홀드)`,
        isTitleHolderException: false,
      };
    }
    if (hasTitle) {
      return {
        eligible: true,
        reason: `공식 타이틀홀더 예외 (${titleHolderLabels.join('·')})`,
        isTitleHolderException: true,
      };
    }
    return {
      eligible: false,
      reason: `투수 기준 미달 (${formatIP(outs)}IP · ${w}승 · ${sv}SV · ${hld}HLD)`,
      isTitleHolderException: false,
    };
  }

  if (slotType === 'DH') {
    const b = getRegularBatterStats(player);
    const pa = usage ? usage.dhPA : b.PA ?? 0;
    const isDhEligiblePlayer = usage
      ? resolveGoldenGloveHitterGroup(player, usage) === 'DH'
      : player.position === 'DH' || Boolean(player.isTwoWay);
    if (isDhEligiblePlayer && pa >= rules.dhMinPa) {
      return {
        eligible: true,
        reason: `DH ${rules.dhMinPa}타석 기준 충족 (${pa}타석)`,
        isTitleHolderException: false,
      };
    }
    if (isDhEligiblePlayer && hasTitle) {
      return {
        eligible: true,
        reason: `공식 타이틀홀더 예외 (${titleHolderLabels.join('·')})`,
        isTitleHolderException: true,
      };
    }
    return {
      eligible: false,
      reason: `DH ${rules.dhMinPa}타석 미달 (${pa}타석)`,
      isTitleHolderException: false,
    };
  }

  // 포수 및 야수 (C, 1B, 2B, 3B, SS, OF)
  const usedGroup = usage ? resolveGoldenGloveHitterGroup(player, usage) : null;
  if (usedGroup === 'DH') {
    return {
      eligible: false,
      reason: `지명타자 위주 출전 (DH ${usage?.dhPA ?? 0}타석)`,
      isTitleHolderException: false,
      defensiveInnings: 0,
    };
  }
  const defInn = usage && usedGroup ? Math.round(usage.innings[usedGroup] ?? 0) : getRegularDefensiveInnings(player);
  if (defInn >= rules.fielderMinDefensiveInnings) {
    return {
      eligible: true,
      reason: `${rules.fielderMinDefensiveInnings}수비이닝 기준 충족 (${defInn}이닝)`,
      isTitleHolderException: false,
      defensiveInnings: defInn,
    };
  }
  if (hasTitle) {
    return {
      eligible: true,
      reason: `공식 타이틀홀더 예외 (${titleHolderLabels.join('·')})`,
      isTitleHolderException: true,
      defensiveInnings: defInn,
    };
  }
  return {
    eligible: false,
    reason: `${rules.fielderMinDefensiveInnings}수비이닝 미달 (${defInn}이닝)`,
    isTitleHolderException: false,
    defensiveInnings: defInn,
  };
}

function buildBatterSummary(player: Player): string {
  const b = getRegularBatterStats(player);
  const avg = formatRate3(calcAVG(b.H, b.AB));
  const ops = formatRate3(calcOPS(b));
  return `타율 ${avg} · OPS ${ops} · ${b.HR ?? 0}홈런 ${b.RBI ?? 0}타점`;
}

function buildPitcherSummary(player: Player): string {
  const ps = getRegularPitcherStats(player);
  const era = formatRate2(calcERA(ps.ER, ps.outs));
  const ip = formatIP(ps.outs);
  const svHld =
    (ps.SV ?? 0) >= 10
      ? ` ${ps.SV}세이브`
      : (ps.HLD ?? 0) >= 10
      ? ` ${ps.HLD}홀드`
      : '';
  return `${ps.W ?? 0}승${svHld} · ERA ${era} · ${ip}이닝 ${ps.SO ?? 0}K`;
}

function appendPermanentAwardHonor(player: Player, honor: PlayerAwardHonor): void {
  if (!player.awardHonors) player.awardHonors = [];
  const exists = player.awardHonors.some(
    (h) =>
      h.season === honor.season &&
      h.awardType === honor.awardType &&
      h.label === honor.label
  );
  if (!exists) {
    player.awardHonors.unshift(honor);
  }
}

/**
 * 2026 KBO 공식 시즌 시상식 집계 및 영구 저장 (In-Place · 시즌당 1회 중복 실행 방지)
 * - 모든 10개 KBO 구단 동일 규칙 적용
 * - 정규시즌 성적(player.stats)만 사용 (포스트시즌 성적 완전 배제)
 * - 중복 수상(MVP + 신인왕 + 골든글러브 동시 수상) 허용
 * - 단장 확인 완료 전까지 pendingAwardsCeremonySeason 유지 (자동 다음 시즌 시작 금지)
 */
export function runOfficialSeasonAwardsCeremonyInPlace(
  career: CareerSave,
  options?: { setPendingCeremony?: boolean }
): {
  awards: SeasonAwards;
  alreadyComputed: boolean;
} {
  const targetSeason = career.season;
  if (!career.completedAwardsSeasons) career.completedAwardsSeasons = [];

  const existing = career.awardsHistory.find((a) => a.season === targetSeason);
  if (existing || career.completedAwardsSeasons.includes(targetSeason)) {
    const resolved = existing ?? career.awardsHistory[career.awardsHistory.length - 1];
    return { awards: resolved, alreadyComputed: true };
  }

  // 모든 활성 KBO 구단(10구단 일반 / 11구단 창단) 소속 선수 동일 평가
  const validTeamSet = new Set<string>(getActiveTeamIds(career));
  const activeKboPlayers = Object.values(career.players).filter(
    (p) =>
      validTeamSet.has(p.teamId) &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== 'FA'
  );
  const allBatters = activeKboPlayers.filter(
    (p) => p.role === '타자' || (p.isTwoWay && (getPlayerSeasonBatterStats(p, false)?.PA ?? 0) > 0)
  );
  const allPitchers = activeKboPlayers.filter(
    (p) => p.role === '투수' || (p.isTwoWay && (getPlayerSeasonPitcherStats(p, false)?.outs ?? 0) > 0)
  );

  // 1. 공식 개인 타이틀 산출 (타이틀홀더 예외 판정에 선행 사용)
  const { battingTitles, pitchingTitles, battingTitleHolderMap, pitchingTitleHolderMap } =
    computeOfficialRegularTitles(career);

  // 2. 투수·타자 0~100 정규화 점수 맵 (정규시즌 성적만 사용)
  const seasonRegularGames = Math.max(1, career.totalRegularGames || 144);
  const seasonGgRules = getSeasonGoldenGloveThresholds(seasonRegularGames);
  const scoreMap = new Map<string, number>();
  for (const p of activeKboPlayers) {
    scoreMap.set(p.id, computeNormalizedRegularAwardScore(p, seasonRegularGames));
  }
  const getScore = (p: Player) => scoreMap.get(p.id) ?? 0;

  // 3. 정규시즌 MVP (투수·타자 통합 · 한국야구기자회 기자단 AI 100인 투표: WAR·정규성적·타이틀 관왕·팀기여 종합)
  const mvpVoteResult = runMvpPressVote(career, {
    season: targetSeason,
    battingTitleHolderMap,
    pitchingTitleHolderMap,
  });
  const mvpWinner = mvpVoteResult.entries[0] ?? null;

  // 4. 신인왕 (KBO 공식 규정: 입단 6년 차 이내, 이전 1군 ≤30IP/≤60PA, 당해·퓨처스 제외, 비해외파, 기수상 제외, 나이 무관)
  //    정규시즌 종료 후 WAR · 타격 성적 · 투구 성적 · 팀 기여도를 종합해 한국야구기자회 기자단 AI 100인 투표로 최종 선정
  const rookieVoteResult = runRookieOfYearPressVote(career, { season: targetSeason });
  const royVoteWinner = rookieVoteResult.entries[0] ?? null;

  // 5. 골든글러브 10명 (투수 1, 포수 1, 1B·2B·3B·SS 각 1, 외야수 3, 지명타자 1)
  interface GgSlotDef {
    slotKey: string;
    categoryLabel: string;
    positionLabel: string;
    posList: Position[];
    slotType: 'P' | 'FIELDER' | 'DH';
  }

  const ggSlots: GgSlotDef[] = [
    { slotKey: 'P', categoryLabel: '골든글러브 투수', positionLabel: '투수', posList: ['SP', 'RP', 'CL'], slotType: 'P' },
    { slotKey: 'C', categoryLabel: '골든글러브 포수', positionLabel: '포수', posList: ['C'], slotType: 'FIELDER' },
    { slotKey: '1B', categoryLabel: '골든글러브 1루수', positionLabel: '1루수', posList: ['1B'], slotType: 'FIELDER' },
    { slotKey: '2B', categoryLabel: '골든글러브 2루수', positionLabel: '2루수', posList: ['2B'], slotType: 'FIELDER' },
    { slotKey: '3B', categoryLabel: '골든글러브 3루수', positionLabel: '3루수', posList: ['3B'], slotType: 'FIELDER' },
    { slotKey: 'SS', categoryLabel: '골든글러브 유격수', positionLabel: '유격수', posList: ['SS'], slotType: 'FIELDER' },
    { slotKey: 'OF1', categoryLabel: '골든글러브 외야수 1', positionLabel: '외야수', posList: ['LF', 'CF', 'RF'], slotType: 'FIELDER' },
    { slotKey: 'OF2', categoryLabel: '골든글러브 외야수 2', positionLabel: '외야수', posList: ['LF', 'CF', 'RF'], slotType: 'FIELDER' },
    { slotKey: 'OF3', categoryLabel: '골든글러브 외야수 3', positionLabel: '외야수', posList: ['LF', 'CF', 'RF'], slotType: 'FIELDER' },
    { slotKey: 'DH', categoryLabel: '골든글러브 지명타자', positionLabel: '지명타자', posList: ['DH'], slotType: 'DH' },
  ];

  const usageMap = buildSeasonPositionUsage(career);
  const usageOf = (p: Player) => getReliablePositionUsage(p, usageMap);
  const usedOutfielders = new Set<string>();
  const usedNonDhWinners = new Set<string>();
  const goldenGloves: AwardEntry[] = [];

  for (const slot of ggSlots) {
    const pool = slot.slotType === 'P' ? allPitchers : allBatters;
    const posPool = pool.filter((p) => {
      if (slot.slotKey.startsWith('OF') && usedOutfielders.has(p.id)) return false;
      if (slot.slotType === 'DH' && usedNonDhWinners.has(p.id)) return false;
      if (slot.slotType === 'P') return Boolean(p.isTwoWay) || slot.posList.includes(p.position);
      // 야수·지명타자는 등록 포지션이 아니라 실제로 가장 많이 뛴 포지션 기준
      const usage = usageOf(p);
      if (!usage && slot.slotType === 'DH' && p.isTwoWay) return true;
      return resolveGoldenGloveHitterGroup(p, usage) === GG_GROUP_BY_POSITION[slot.posList[0]];
    });

    const getSlotScore = (p: Player) =>
      slot.slotType === 'P'
        ? computeGoldenGlovePitcherScore(p, seasonRegularGames)
        : computeNormalizedBatterScore(p);

    const evaluated = posPool.map((p) => {
      const titles =
        slot.slotType === 'P'
          ? pitchingTitleHolderMap.get(p.id) ?? []
          : battingTitleHolderMap.get(p.id) ?? [];
      const elig = checkGoldenGloveEligibility(p, slot.slotType, titles, seasonRegularGames, usageOf(p));
      return { player: p, elig, score: getSlotScore(p) };
    });

    const qualified = evaluated
      .filter((x) => x.elig.eligible)
      .sort((a, b) => b.score - a.score || b.player.ability - a.player.ability);

    let chosen = qualified[0];
    let candidateCount = qualified.length;
    let fallbackNote: string | undefined;

    if (!chosen) {
      // 예외적 단축/특수 세이브에서 공식 충족자가 0명일 때만 해당 포지션 최우수 성적자 보완
      if (slot.slotType === 'DH') {
        // 실제 지명타자로 가장 많이 뛴 선수를 우선 (기준 타석에 조금 못 미치는 경우)
        const dhRegulars = evaluated
          .map((x) => x.player)
          .filter((p) => (usageOf(p)?.dhPA ?? 0) >= seasonGgRules.dhMinPa / 2)
          .sort((a, b) => getSlotScore(b) - getSlotScore(a));
        const dhFallbackPool = dhRegulars.length > 0 ? dhRegulars : allBatters
          .filter((p) => (p.position === 'DH' || !usedNonDhWinners.has(p.id)) && (getRegularBatterStats(p).PA ?? 0) >= seasonGgRules.dhMinPa)
          .sort((a, b) => getSlotScore(b) - getSlotScore(a));
        const fallbackPlayer =
          dhFallbackPool[0] ??
          [...evaluated].filter((x) => !usedNonDhWinners.has(x.player.id)).sort((a, b) => b.score - a.score)[0]?.player ??
          [...allBatters].filter((p) => !usedNonDhWinners.has(p.id)).sort((a, b) => getSlotScore(b) - getSlotScore(a))[0] ??
          [...evaluated].sort((a, b) => b.score - a.score)[0]?.player ??
          [...allBatters].sort((a, b) => getSlotScore(b) - getSlotScore(a))[0];
        if (fallbackPlayer) {
          const pa = usageOf(fallbackPlayer)?.dhPA ?? getRegularBatterStats(fallbackPlayer).PA ?? 0;
          chosen = {
            player: fallbackPlayer,
            score: getSlotScore(fallbackPlayer),
            elig: {
              eligible: pa >= seasonGgRules.dhMinPa,
              reason:
                pa >= seasonGgRules.dhMinPa
                  ? `DH 부문 ${seasonGgRules.dhMinPa}타석 이상 충족 (${pa}타석)`
                  : `DH 포지션 최우수 기록 보완 (${pa}타석)`,
              isTitleHolderException: false,
            },
          };
          candidateCount = Math.max(1, dhFallbackPool.length);
        }
      } else {
        const sortedAny = [...evaluated].sort((a, b) => b.score - a.score || b.player.ability - a.player.ability);
        if (sortedAny[0]) {
          chosen = sortedAny[0];
          fallbackNote = `포지션 최우수 기록 보완 (${chosen.elig.reason})`;
          candidateCount = Math.max(1, sortedAny.length);
        }
      }
    }

    if (!chosen) continue;

    if (slot.slotKey.startsWith('OF')) {
      usedOutfielders.add(chosen.player.id);
    }
    if (slot.slotType === 'FIELDER') {
      usedNonDhWinners.add(chosen.player.id);
    }

    goldenGloves.push({
      category: slot.categoryLabel,
      positionLabel: slot.positionLabel,
      playerId: chosen.player.id,
      playerName: chosen.player.name,
      teamId: chosen.player.teamId,
      statSummary:
        slot.slotType === 'P'
          ? buildPitcherSummary(chosen.player)
          : buildBatterSummary(chosen.player),
      normalizedScore: chosen.score,
      eligibilityNote: fallbackNote ?? chosen.elig.reason,
      isTitleHolderException: chosen.elig.isTitleHolderException,
      candidateCount,
      votes: Math.min(99, Math.max(58, Math.round(52 + chosen.score * 0.48))),
    });
  }

  // 6. 최우수 선발투수상 (선발 최우수 투수)
  const sortChoiCandidates = (a: Player, b: Player): number => {
    const scoreDiff =
      computeNormalizedPitcherScore(b, seasonRegularGames) -
      computeNormalizedPitcherScore(a, seasonRegularGames);
    if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
    const stA = getRegularPitcherStats(a);
    const stB = getRegularPitcherStats(b);
    if ((stB.W ?? 0) !== (stA.W ?? 0)) return (stB.W ?? 0) - (stA.W ?? 0);
    return (stB.SO ?? 0) - (stA.SO ?? 0);
  };
  const choiBest =
    [...allPitchers]
      .filter((p) => (getRegularPitcherStats(p).GS ?? 0) >= 15)
      .sort(sortChoiCandidates)[0] ??
    [...allPitchers].sort(sortChoiCandidates)[0] ??
    null;
  const choiBestScore = choiBest ? computeNormalizedPitcherScore(choiBest, seasonRegularGames) : 0;

  // 7. 한국시리즈 우승·준우승·KS MVP & 올해의 감독상
  const ksHistoryRec = (career.championHistory ?? []).find((c) => c.season === targetSeason);
  const ksSeriesRec = career.postseason.seriesHistory.find((s) => s.round === 'KOREAN_SERIES');
  const championTeamId = career.postseason.champion ?? ksHistoryRec?.championTeamId ?? null;
  const runnerUpTeamId =
    ksHistoryRec?.runnerUpTeamId ??
    (ksSeriesRec && championTeamId
      ? championTeamId === ksSeriesRec.higherSeedTeam
        ? ksSeriesRec.lowerSeedTeam
        : ksSeriesRec.higherSeedTeam
      : null);

  const finalStandings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const managerCandidates = finalStandings
    .map((row) => {
      const mgr = (career.coaches[row.teamId] ?? []).find((c) => c.role === '감독');
      if (!mgr) return null;
      const isChamp = championTeamId === row.teamId;
      const isRunnerUp = runnerUpTeamId === row.teamId;
      const score =
        row.pct * 120 +
        (11 - row.rank) * 5 +
        (isChamp ? 28 : isRunnerUp ? 12 : 0) +
        (mgr.ability - 75) * 0.6;
      return { row, mgr, isChamp, score };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const bestMgr = managerCandidates[0] ?? null;
  const managerOfTheYear: ManagerOfYearAward | null = bestMgr
    ? {
        managerName: bestMgr.mgr.name,
        teamId: bestMgr.row.teamId,
        wins: bestMgr.row.wins,
        losses: bestMgr.row.losses,
        draws: bestMgr.row.draws,
        rank: bestMgr.row.rank,
        summary: bestMgr.isChamp
          ? `정규시즌 ${bestMgr.row.rank}위 (${bestMgr.row.wins}승 ${bestMgr.row.draws}무 ${bestMgr.row.losses}패 · 승률 ${formatRate3(bestMgr.row.pct)}) · 한국시리즈 우승`
          : `정규시즌 ${bestMgr.row.rank}위 (${bestMgr.row.wins}승 ${bestMgr.row.draws}무 ${bestMgr.row.losses}패 · 승률 ${formatRate3(bestMgr.row.pct)}) · 탁월한 팀 운영`,
        votes: bestMgr.isChamp ? 92 : 81,
      }
    : null;

  const awardSeason: SeasonAwards = {
    season: targetSeason,
    officialRuleVersion: '2026 KBO 공식 시상 규정',
    ceremonyConfirmed: options?.setPendingCeremony ? false : true,
    championTeamId,
    runnerUpTeamId,
    koreanSeriesMvp: career.postseason.ksMvp
      ? {
          category: '한국시리즈 MVP',
          playerId: career.postseason.ksMvp.playerId,
          playerName: career.postseason.ksMvp.playerName,
          teamId: career.postseason.ksMvp.teamId,
          statSummary: career.postseason.ksMvp.statSummary,
          votes: career.postseason.ksMvp.votes ?? 84,
        }
      : null,
    mvp: mvpWinner
      ? {
          category: '정규시즌 MVP',
          playerId: mvpWinner.playerId,
          playerName: mvpWinner.playerName,
          teamId: mvpWinner.teamId,
          statSummary: `WAR ${mvpWinner.war.toFixed(1)} · ${mvpWinner.statSummary}`,
          normalizedScore: mvpWinner.normalizedScore,
          war: mvpWinner.war,
          eligibilityNote: mvpWinner.eligibilityNote,
          candidateCount: mvpVoteResult.entries.length,
          votes: Math.min(100, Math.max(45, Math.round(mvpWinner.voteSharePct))),
          votePoints: mvpWinner.totalVotePoints,
          voteSharePct: mvpWinner.voteSharePct,
          firstPlaceVotes: mvpWinner.firstPlaceVotes,
          voterCount: mvpVoteResult.voterCount,
        }
      : null,
    mvpPressVotes: mvpVoteResult.entries.slice(0, 5),
    mvpPressVoterCount: mvpVoteResult.voterCount,
    rookieOfYear: royVoteWinner
      ? {
          category: '신인왕',
          playerId: royVoteWinner.playerId,
          playerName: royVoteWinner.playerName,
          teamId: royVoteWinner.teamId,
          statSummary: `WAR ${royVoteWinner.war.toFixed(1)} · ${royVoteWinner.statSummary}`,
          normalizedScore: royVoteWinner.normalizedScore,
          war: royVoteWinner.war,
          firstPlaceVotes: royVoteWinner.firstPlaceVotes,
          votePoints: royVoteWinner.totalVotePoints,
          voteSharePct: royVoteWinner.voteSharePct,
          voterCount: rookieVoteResult.voterCount,
          eligibilityNote: royVoteWinner.eligibilityNote,
          candidateCount: rookieVoteResult.entries.length,
          votes: Math.round(royVoteWinner.voteSharePct),
        }
      : null,
    rookiePressVotes: rookieVoteResult.entries.slice(0, 5),
    rookiePressVoterCount: rookieVoteResult.voterCount,
    choiDongWon: choiBest
      ? {
          category: '최동원상',
          playerId: choiBest.id,
          playerName: choiBest.name,
          teamId: choiBest.teamId,
          statSummary: buildPitcherSummary(choiBest),
          normalizedScore: choiBestScore,
          votes: Math.min(98, Math.max(65, Math.round(56 + choiBestScore * 0.42))),
        }
      : null,
    managerOfTheYear,
    goldenGloves,
    defenseAwards: goldenGloves.slice(0, 6).map((g) => ({
      ...g,
      category: g.category.replace('골든글러브', 'KBO 수비상'),
    })),
    battingTitles,
    pitchingTitles,
  };

  career.awardsHistory.push(awardSeason);
  career.completedAwardsSeasons.push(targetSeason);
  if (options?.setPendingCeremony) {
    career.pendingAwardsCeremonySeason = targetSeason;
  }

  // 선수 프로필 영구 수상 기록(awardHonors) + 직전 시즌 수상 태그(lastSeasonAwards) 반영 (중복 수상 허용)
  for (const pl of Object.values(career.players)) {
    pl.lastSeasonAwards = undefined;
  }
  const addSeasonAward = (
    entry: AwardEntry | null | undefined,
    tag: 'MVP' | '신인왕' | '골든글러브',
    label: string
  ) => {
    if (!entry?.playerId) return;
    const pl = career.players[entry.playerId];
    if (!pl) return;
    const cur = pl.lastSeasonAwards ?? [];
    if (!cur.includes(tag)) cur.push(tag);
    pl.lastSeasonAwards = cur;
    appendPermanentAwardHonor(pl, {
      season: targetSeason,
      awardType: tag,
      label,
      positionLabel: entry.positionLabel,
      teamId: entry.teamId,
      normalizedScore: entry.normalizedScore,
      statSummary: entry.statSummary,
    });
  };

  addSeasonAward(awardSeason.mvp, 'MVP', '정규시즌 MVP');
  addSeasonAward(awardSeason.rookieOfYear, '신인왕', 'KBO 신인왕');
  for (const gg of awardSeason.goldenGloves) {
    addSeasonAward(gg, '골든글러브', `골든글러브 (${gg.positionLabel ?? gg.category.replace('골든글러브 ', '')})`);
  }
  if (awardSeason.koreanSeriesMvp?.playerId && career.players[awardSeason.koreanSeriesMvp.playerId]) {
    appendPermanentAwardHonor(career.players[awardSeason.koreanSeriesMvp.playerId], {
      season: targetSeason,
      awardType: '한국시리즈 MVP',
      label: '한국시리즈 MVP',
      teamId: awardSeason.koreanSeriesMvp.teamId,
      statSummary: awardSeason.koreanSeriesMvp.statSummary,
    });
  }

  // 공식 시상식 기록 로그 추가
  const mvpText = awardSeason.mvp
    ? `MVP ${awardSeason.mvp.playerName}(${KBO_TEAMS[awardSeason.mvp.teamId].shortName} · ${awardSeason.mvp.normalizedScore?.toFixed(1)}점)`
    : 'MVP 미선정';
  const royText = awardSeason.rookieOfYear
    ? `신인왕 ${awardSeason.rookieOfYear.playerName}(${KBO_TEAMS[awardSeason.rookieOfYear.teamId].shortName})`
    : '신인왕 해당자 없음';

  career.transactionLogs.unshift({
    id: `tx-kbo-awards-${targetSeason}`,
    date: `${targetSeason}-11-15`,
    type: '엔트리',
    teamId: awardSeason.mvp?.teamId ?? career.playerTeamId,
    summary: `[${targetSeason} KBO 공식 시상식] ${mvpText} · ${royText} · 골든글러브 ${goldenGloves.length}명 확정`,
    detail: '2026 KBO 공식 정규시즌 성적 기준(투·타 0~100 정규화, 720수비이닝·DH 297타석·신인 5년/30IP/60PA 기준 적용)',
  });

  // 제11구단 창단 전용 최초 개인 수상 이벤트 기록 (중복 방지)
  if (career.expansion) {
    const awardDate = `${targetSeason}-11-15`;
    if (awardSeason.rookieOfYear?.teamId === '신생') {
      recordExpansionMilestoneInPlace(
        career,
        'FIRST_ROY',
        '창단 첫 신인왕 배출',
        `${awardSeason.rookieOfYear.playerName} 선수가 ${targetSeason} KBO 신인왕에 등극했습니다.`,
        awardDate,
        awardSeason.rookieOfYear.playerName
      );
    }
    const expGg = goldenGloves.find((g) => g.teamId === '신생');
    if (expGg) {
      recordExpansionMilestoneInPlace(
        career,
        'FIRST_GG',
        '창단 첫 골든글러브 수상',
        `${expGg.playerName}(${expGg.category}) 선수가 구단 역사상 첫 골든글러브를 수상했습니다.`,
        awardDate,
        expGg.playerName
      );
    }
    if (awardSeason.mvp?.teamId === '신생') {
      recordExpansionMilestoneInPlace(
        career,
        'FIRST_MVP',
        '창단 첫 정규시즌 MVP 배출',
        `${awardSeason.mvp.playerName} 선수가 ${targetSeason} KBO 정규시즌 MVP를 수상했습니다.`,
        awardDate,
        awardSeason.mvp.playerName
      );
    }
  }

  return { awards: awardSeason, alreadyComputed: false };
}

/**
 * 단장이 시즌 시상식을 확인 완료하고 오프시즌 단장 업무로 이동
 * - 절대로 다음 시즌(career.season + 1)으로 자동 전환하지 않음!
 */
export function confirmAwardsCeremonyAndEnterOffseason(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const backupSnapshot = career;
  const next = cloneCareerState(career);

  const curAwards = next.awardsHistory.find((a) => a.season === next.season);
  if (curAwards) {
    curAwards.ceremonyConfirmed = true;
    curAwards.ceremonyConfirmedAt = new Date().toISOString();
  }
  next.pendingAwardsCeremonySeason = null;
  if (next.phase !== 'OFFSEASON') {
    next.phase = 'OFFSEASON';
  }
  // 포스트시즌은 10월 하순에 끝나므로, 시상식을 마치면 시상식 날짜(11/12)로 맞춰 해외 포스팅 신청 기간(11/1~12/5)이 열리게 한다
  const ceremonyDate = `${next.season}-11-12`;
  if (next.offseasonRolledOverSeason !== next.season && next.currentDate && next.currentDate < ceremonyDate) {
    next.currentDate = ceremonyDate;
    syncAllAgesToDateInPlace(next, ceremonyDate);
  }
  // 11월 국제대회(프리미어12·APBC)는 시상식을 마친 뒤 결과 발표
  settleFinishedNationalTournamentsInPlace(next, ceremonyDate, { afterSeason: true });
  if (!next.offseasonStep8) {
    next.offseasonStep8 = 'SETTLEMENT';
  }
  // 당해 시즌 종료 공식 성적을 연도별 공식 성적(historicalSeasons)에 먼저 확정 기록 (외국인 MLB 이탈 전 소속팀 보존)
  archiveCareerSeasonStatsToHistoricalInPlace(next, next.season);

  // 시즌 종료 오프시즌 진입 시 대기 중인 신인 드래프트 지명 선수 정식 합류 (이미 합류됐다면 중복 없이 통과)
  joinPendingDraftedRookiesInPlace(next, {
    dateStr: `${next.season}-11-12`,
    targetJoinSeason: next.season + 1,
  });

  // 시즌 종료 오프시즌 진입 즉시 KBO 정상급 활약 외국인·아시아쿼터 선수 자동 MLB 역수출 처리 (전 10구단)
  const mlbRng = new SeededRng(((next.rngState || next.seed) + next.season * 991) >>> 0);
  processForeignPlayersMlbExportInPlace(next, mlbRng, {
    dateStr: `${next.season}-11-12`,
    nextSeasonNum: next.season + 1,
  });
  next.rngState = mlbRng.getState();
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}
