import { KBO_OFFICIAL_HANDEDNESS } from './kboOfficialHandedness';
import { emptyBatterStats, emptyPitcherStats } from '../engine/stats';
import {
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  HiddenTrait,
  PitcherStats,
  Player,
  PlayerAcquisitionInfo,
  PlayerContract,
  PlayerGrowthCurveProfile,
  Position,
  TeamId,
  V18SeasonStatRecord,
} from '../types/kbo';
import { ALL_TEAM_IDS, KBO_TEAMS, TEAM_IDS } from './kboTeams';

/**
 * 국적별 국기 이모지 및 표시 유틸
 */
export const NATIONALITY_FLAGS: Record<string, string> = {
  한국: '🇰🇷',
  미국: '🇺🇸',
  베네수엘라: '🇻🇪',
  도미니카: '🇩🇴',
  도미니카공화국: '🇩🇴',
  쿠바: '🇨🇺',
  파나마: '🇵🇦',
  푸에르토리코: '🇵🇷',
  콜롬비아: '🇨🇴',
  멕시코: '🇲🇽',
  캐나다: '🇨🇦',
  호주: '🇦🇺',
  일본: '🇯🇵',
  대만: '🇹🇼',
  네덜란드: '🇳🇱',
};

export function getNationalityDisplay(nationality?: string): { flag: string; label: string } {
  const nat = nationality ?? '한국';
  return {
    flag: NATIONALITY_FLAGS[nat] ?? '🌐',
    label: nat,
  };
}

/**
 * 2026 KBO 10개 구단 실존 외국인·아시아쿼터 선수 국적 매핑
 */
export const REAL_FOREIGN_NATIONALITIES: Record<string, string> = {
};

export function resolveRealForeignNationality(
  playerName: string,
  category: '국내' | '외국인' | '아시아쿼터',
  sourceNationality?: string | null
): string {
  if (category === '국내') return '한국';
  const cleanName = (playerName ?? '').trim();
  const known = REAL_FOREIGN_NATIONALITIES[cleanName];
  if (known) return known;
  const src = (sourceNationality ?? '').trim();
  if (src && src !== '아시아쿼터' && src !== '외국인' && src !== '미확인') {
    if (src === '도미니카') return '도미니카공화국';
    return src;
  }
  return category === '아시아쿼터' ? '일본' : '미국';
}

/**
 * 2026 KBO 10개 구단 실존 외국인·아시아쿼터 선수 직전 리그 및 소속 구단
 */
export const REAL_FOREIGN_PREVIOUS_CLUBS: Record<string, string> = {
};

/**
 * 2026 KBO 타 구단 개막 주전 9인 실존 자연 포지션 + 고유 선발 수비 위치 매핑 (한 자리에 한 포지션, DH는 타 포지션 겸임 가능)
 */
export const REAL_KBO_HITTER_POSITIONS: Record<
  TeamId,
  Record<string, { position: Position; lineupPos?: Position }>
> = {} as Record<
  TeamId,
  Record<string, { position: Position; lineupPos?: Position }>
>;

/**
 * 아시안게임 금메달 / 올림픽 메달 등으로 병역 특례 면제를 받은 현역 국내 선수 명단
 */
export const REAL_MILITARY_EXEMPT_PLAYERS = new Set<string>([
]);

/**
 * KBO 공식 은퇴 레전드 통산 기록 (명예의 전당 · 역대 통산 기록 기준선)
 */
export interface HistoricalLegendRecord {
  playerName: string;
  teamId: TeamId;
  uniformNumber?: number;
  role: '투수' | '타자';
  activeYears: string;
  retiredYear?: number;
  careerSummary: string;
  notableStats: string;
}

export const REAL_KBO_HISTORICAL_LEGENDS: HistoricalLegendRecord[] = [
];

/**
 * 주요 실존 KBO 선수 드래프트 지명 순번 (1차지명 / 라운드·전체순번)
 */
export const REAL_PLAYER_DRAFT_INFO: Record<string, PlayerAcquisitionInfo> = {
};

/**
 * 2026 시즌 개막 시점 기준 KBO 실존 선수 1군 인정 등록 시즌 수 (현실 데뷔 연도·군복무·1군 등록일수 반영)
 * KBO 규약상 포스팅 시스템은 1군 등록일수 7시즌(시즌당 145일 = 1,015일) 충족 + 구단 동의 필수
 */
export const REAL_KBO_2026_SERVICE_YEARS: Record<string, number> = {
};

/**
 * 현실 KBO 나이·입단연도·1군 등록일수 기준에 어긋나는 잘못된 연차/등록일수(예: 21세 9년차)를 자동 보정합니다.
 * 신규 게임 생성과 기존 세이브 로드 시 모두 안전하게 호출됩니다.
 */
export function sanitizePlayerAgeAndServiceYearsInPlace(
  players: Record<string, Player>,
  currentSeason: number = 2026,
  options?: { seasonCompleted?: boolean }
): void {
  const seasonsElapsedSince2026 = Math.max(0, currentSeason - 2026);
  // 144경기 완주 후(롤오버 전 오프시즌 포함)에는 당해 시즌(+1년)이 이미 인정 완료된 상태이므로 상한에 +1 반영
  const completedOffset = options?.seasonCompleted ? 1 : 0;

  for (const p of Object.values(players)) {
    if (p.category !== '국내') continue;

    // 1) 드래프트 입단 정보 누락/오류 보정 (동명이인 신인·베테랑 충돌 방지 위해 출생연도 정합성 검증)
    const realDraft = REAL_PLAYER_DRAFT_INFO[p.name];
    const isRealDraftAgeCompatible =
      realDraft &&
      typeof realDraft.draftYear === 'number' &&
      (typeof p.birthYear === 'number'
        ? realDraft.draftYear >= p.birthYear + 17 && realDraft.draftYear <= p.birthYear + 26
        : Math.abs(currentSeason - realDraft.draftYear - Math.max(0, p.age - 19)) <= 6);
    const hasVerifiedV18Draft = Boolean(p.v18SourceId && p.acquisitionInfo?.draftYear);
    if (
      realDraft &&
      isRealDraftAgeCompatible &&
      !hasVerifiedV18Draft &&
      (!p.acquisitionInfo || p.acquisitionInfo.draftYear !== realDraft.draftYear)
    ) {
      if (!p.rookieInfo) {
        p.acquisitionInfo = { ...realDraft };
      }
    }

    // 2) 물리적·규정상 가능한 최대 1군 인정 시즌 계산
    //    - birthYear 보유 시 생일 전후(만 나이) 흔들림 없이 연도 기준으로 산출 (빠른 1~2월생 조기입학 허용)
    //    - birthYear 미보유 레거시/손상 세이브는 기존 age - 19 기준 적용
    const birthMonth =
      p.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(p.birthDate) ? Number(p.birthDate.slice(5, 7)) : 6;
    const isEarlyBorn = birthMonth <= 2;
    const maxByBirthStrict =
      typeof p.birthYear === 'number' && p.birthYear >= 1970
        ? Math.max(0, currentSeason - (p.birthYear + (isEarlyBorn ? 18 : 19)) + completedOffset)
        : Math.max(0, p.age - 19 + completedOffset);
    const maxByBirthLoose =
      typeof p.birthYear === 'number' && p.birthYear >= 1970
        ? Math.max(0, currentSeason - (p.birthYear + 18) + completedOffset)
        : Math.max(0, p.age - 19 + completedOffset);

    const draftYear = p.draftYear ?? p.acquisitionInfo?.draftYear;
    const isFutureDraftRookie = typeof draftYear === 'number' && draftYear > currentSeason;
    const hasValidDraftYear =
      typeof draftYear === 'number' && draftYear >= 1995 && draftYear <= currentSeason;
    const maxByDraft = isFutureDraftRookie
      ? 0
      : hasValidDraftYear
      ? Math.max(0, currentSeason - draftYear + completedOffset)
      : maxByBirthStrict;
    const maxByAge = hasValidDraftYear ? maxByBirthLoose : maxByBirthStrict;
    const hardMaxServiceYears = Math.min(maxByAge, maxByDraft);

    // 3) 실존 2026 기준 연차가 있는 선수는 현실 기준 + 경과 시즌을 상한으로 적용 (동명이인 충돌 방지)
    const realBase2026 = REAL_KBO_2026_SERVICE_YEARS[p.name];
    let targetSy = p.serviceYears;
    if (realBase2026 !== undefined && (!realDraft || isRealDraftAgeCompatible)) {
      const expectedAtSeason = realBase2026 + seasonsElapsedSince2026 + completedOffset;
      if (currentSeason === 2026 && !options?.seasonCompleted) {
        targetSy = Math.min(hardMaxServiceYears, realBase2026);
      } else if (targetSy > expectedAtSeason) {
        targetSy = Math.min(hardMaxServiceYears, expectedAtSeason);
      }
    }

    // 4) 모든 국내 선수는 나이와 입단연도 상한을 절대 초과할 수 없음
    if (targetSy > hardMaxServiceYears) {
      targetSy = hardMaxServiceYears;
    }
    if (p.rosterTier === '육성' && targetSy > 1) {
      targetSy = Math.min(1, hardMaxServiceYears);
    }

    const prevSy = p.serviceYears;
    const wasClampedDown = targetSy < prevSy;
    if (targetSy !== prevSy) {
      p.serviceYears = Math.max(0, targetSy);
    }

    // 5) 1군 등록일수(145일 = 1시즌) 동기화 — 국가대표 포상일수 및 다시즌 누적 1군 등록일수를 보존하면서 이상치만 보정
    const bonusDays = Math.max(0, p.nationalTeamBonusDays ?? 0);
    const minRegDays = p.serviceYears * 145 + bonusDays;
    if (p.registrationDays === undefined) {
      p.registrationDays = minRegDays;
    } else if (wasClampedDown) {
      // 연차가 상한(실존 기준·나이·입단연도)으로 하향 보정된 경우 유령 +145일 등록일수도 함께 정합화 (개막일 조기 FA/포스팅 차단)
      if (p.registrationDays > minRegDays) {
        p.registrationDays = minRegDays;
      }
    } else {
      // 시즌 말미 2군 강등 등으로 연차 미가산 후 차기 시즌 누적된 정상 1군 등록일수는 물리 상한(hardMaxServiceYears) 내에서 보존
      const physicalMaxRegDays = (hardMaxServiceYears + 1) * 145 + bonusDays;
      if (p.registrationDays > physicalMaxRegDays) {
        p.registrationDays = physicalMaxRegDays;
      }
    }
    if (p.registrationDays < minRegDays) {
      p.registrationDays = minRegDays;
    }
  }
}

/**
 * 2026 시즌 종료 기준 주요 실존 KBO 스타·역대 기록 보유자 통산 기록 기준선
 */
export const REAL_KBO_CAREER_BASELINES: Record<string, CareerBatterStats | CareerPitcherStats> = {
};

function simpleHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildPlayerAcquisitionInfo(player: Player): PlayerAcquisitionInfo {
  if (player.acquisitionInfo) return player.acquisitionInfo;
  if (player.category === '외국인') {
    const nat = player.nationality ?? REAL_FOREIGN_NATIONALITIES[player.name] ?? '미국';
    return { type: '외국인', label: `외국인 영입 (${nat})` };
  }
  if (player.category === '아시아쿼터') {
    const nat = player.nationality ?? REAL_FOREIGN_NATIONALITIES[player.name] ?? '일본';
    return { type: '아시아쿼터', label: `아시아쿼터 영입 (${nat})` };
  }
  if (player.rosterTier === '육성') {
    const year = Math.max(2020, 2026 - Math.max(0, player.age - 19));
    return { type: '육성선수', draftYear: year, wasDevelopmental: true, label: `${year} 육성선수 입단` };
  }
  if (player.rookieInfo) {
    const overall = (player.rookieInfo.round - 1) * 10 + player.rookieInfo.pickInRound;
    return {
      type: '드래프트',
      draftYear: 2026,
      draftRound: player.rookieInfo.round,
      draftPick: overall,
      label: `2026 ${player.rookieInfo.round}R 전체 ${overall}번 (${player.rookieInfo.pickNotation})`,
    };
  }
  const realInfo = REAL_PLAYER_DRAFT_INFO[player.name];
  if (realInfo) {
    const draftYr = realInfo.draftYear;
    const isAgeCompatible =
      typeof draftYr !== 'number'
        ? true
        : typeof player.birthYear === 'number'
          ? draftYr >= player.birthYear + 17 && draftYr <= player.birthYear + 26
          : Math.abs(2026 - draftYr - Math.max(0, player.age - 19)) <= 6;
    if (isAgeCompatible) return { ...realInfo };
  }

  // Deterministic realistic draft metadata for remaining domestic players
  const h = simpleHash(`${player.teamId}-${player.name}`);
  const draftYear = Math.min(2025, Math.max(2000, 2026 - Math.max(1, player.age - 19)));
  const round =
    player.ability >= 82
      ? 1 + (h % 2)
      : player.ability >= 74
      ? 1 + (h % 4)
      : 3 + (h % 6);
  const pickInRound = 1 + ((h >> 4) % 10);
  const overall = (round - 1) * 10 + pickInRound;
  return {
    type: '드래프트',
    draftYear,
    draftRound: round,
    draftPick: overall,
    label: `${draftYear} ${round}R 전체 ${overall}번`,
  };
}

export function buildInitialCareerStats(player: Player): CareerBatterStats | CareerPitcherStats {
  // 2027 신규 드래프트 신인(해외복귀 (실명 삭제) 제외) 및 가상·신규 신인은 베테랑 동명이인의 통산 기록 오상속·임의 연차 생성을 원천 차단
  const isFreshDraftRookie =
    ((player.id.startsWith('D2027-') || (player.acquisitionInfo?.draftYear !== undefined && player.acquisitionInfo.draftYear >= 2027)) &&
      player.name !== '__removed_real_name__') ||
    player.id.includes('-신인-') ||
    player.id.startsWith('draft-') ||
    player.originType === 'virtual';

  if (isFreshDraftRookie) {
    if (player.role === '타자') {
      return { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
    }
    return { seasons: 0, G: 0, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
  }

  const realBase =
    !(player.age <= 21 && player.serviceYears <= 1)
      ? REAL_KBO_CAREER_BASELINES[player.name]
      : undefined;
  if (realBase) {
    if (player.role === '타자' && 'AB' in realBase) return { ...realBase };
    if (player.role === '투수' && 'outs' in realBase) return { ...realBase };
  }

  const priorSeasons =
    player.category === '외국인' || player.category === '아시아쿼터'
      ? Math.max(0, Math.min(3, player.serviceYears - 1))
      : Math.max(0, Math.min(18, Math.max(player.serviceYears, player.age - 20)));

  if (priorSeasons <= 0 || player.rosterTier === '육성') {
    if (player.role === '타자') {
      return { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
    }
    return { seasons: 0, G: 0, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
  }

  const h = simpleHash(`${player.id}-${player.name}`);
  const skillFactor = Math.max(0.55, Math.min(1.28, (player.ability - 45) / 35));
  const tierFactor = player.rosterTier === '1군' ? 1.0 : 0.42;

  if (player.role === '타자') {
    const avgG = Math.round((68 + (h % 45)) * tierFactor * (0.75 + skillFactor * 0.25));
    const G = Math.max(12, priorSeasons * avgG);
    const AB = Math.round(G * (2.6 + skillFactor * 0.85));
    const avg = Math.min(0.325, Math.max(0.215, 0.235 + (player.ability - 68) * 0.0038 + ((h % 19) - 9) * 0.002));
    const H = Math.round(AB * avg);
    const hrRate = Math.max(0.008, Math.min(0.068, 0.014 + Math.max(0, player.ability - 68) * 0.0018));
    const HR = Math.round(AB * hrRate);
    const RBI = Math.round(H * 0.44 + HR * 1.45);
    const R = Math.round(H * 0.49 + HR * 0.65);
    const BB = Math.round(AB * (0.08 + ((h >> 3) % 5) * 0.01));
    const SB = Math.round(priorSeasons * ((h >> 6) % 9) * (player.position === 'CF' || player.position === 'SS' || player.position === '2B' ? 1.4 : 0.55));
    return { seasons: priorSeasons, G, AB, H, HR, RBI, R, BB, SB };
  }

  const isStarter = player.position === 'SP' || player.pitchRole === '선발';
  const isCloser = player.position === 'CL' || player.pitchRole === '마무리';
  const G = Math.max(10, Math.round(priorSeasons * (isStarter ? 23 : 44) * tierFactor));
  const outs = Math.round(G * (isStarter ? 15.6 : 3.2));
  const era = Math.max(2.55, Math.min(5.6, 4.65 - (player.ability - 70) * 0.085 + ((h % 13) - 6) * 0.05));
  const ER = Math.round((era * outs) / 27);
  const W = isStarter ? Math.round(G * (0.28 + (skillFactor - 0.7) * 0.22)) : Math.round(G * 0.075);
  const L = isStarter ? Math.round(G * (0.31 - (skillFactor - 0.8) * 0.14)) : Math.round(G * 0.065);
  const SV = isCloser ? Math.round(G * 0.48) : isStarter ? 0 : Math.round((h % 5) * 0.4 * priorSeasons);
  const HLD = !isStarter && !isCloser ? Math.round(G * 0.22) : 0;
  const SO = Math.round((outs / 3) * (0.72 + Math.max(0, player.ability - 70) * 0.018));
  const BB = Math.round((outs / 3) * 0.36);
  const H = Math.round((outs / 3) * 0.94);
  return { seasons: priorSeasons, G, outs, W, L, SV, HLD, SO, ER, BB, H };
}

function safeStatNum(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function isCareerBatterStatsObj(
  cs?: CareerBatterStats | CareerPitcherStats | null
): cs is CareerBatterStats {
  return Boolean(cs && 'AB' in cs && typeof cs.AB === 'number' && Number.isFinite(cs.AB));
}

export function isCareerPitcherStatsObj(
  cs?: CareerBatterStats | CareerPitcherStats | null
): cs is CareerPitcherStats {
  return Boolean(cs && 'outs' in cs && typeof cs.outs === 'number' && Number.isFinite(cs.outs));
}

export function sanitizeCareerBatterStats(
  cs?: Partial<CareerBatterStats> | null
): CareerBatterStats {
  const ab = safeStatNum(cs?.AB);
  const bb = safeStatNum(cs?.BB);
  const pa = safeStatNum(cs?.PA) || ab + bb;
  return {
    seasons: safeStatNum(cs?.seasons),
    G: safeStatNum(cs?.G),
    PA: pa,
    AB: ab,
    H: safeStatNum(cs?.H),
    HR: safeStatNum(cs?.HR),
    RBI: safeStatNum(cs?.RBI),
    R: safeStatNum(cs?.R),
    BB: bb,
    SB: safeStatNum(cs?.SB),
  };
}

export function sanitizeCareerPitcherStats(
  cs?: Partial<CareerPitcherStats> | null
): CareerPitcherStats {
  return {
    seasons: safeStatNum(cs?.seasons),
    G: safeStatNum(cs?.G),
    outs: safeStatNum(cs?.outs),
    W: safeStatNum(cs?.W),
    L: safeStatNum(cs?.L),
    SV: safeStatNum(cs?.SV),
    HLD: safeStatNum(cs?.HLD),
    SO: safeStatNum(cs?.SO),
    ER: safeStatNum(cs?.ER),
    BB: safeStatNum(cs?.BB),
    H: safeStatNum(cs?.H),
  };
}

/**
 * 기존 세이브·역할 전환 등으로 손상(NaN/null/타입 불일치)된 선수의 통산·시즌·퓨처스 수치를 안전하게 복구합니다.
 */
export function sanitizePlayerCareerStatsInPlace(player: Player): boolean {
  let changed = false;

  const sanitizeStatFields = (obj: Record<string, unknown>, keys: string[]) => {
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'number' && !Number.isFinite(v)) {
        obj[k] = 0;
        changed = true;
      }
    }
  };

  if (player.stats) {
    sanitizeStatFields(player.stats as unknown as Record<string, unknown>, [
      'G', 'GS', 'PA', 'AB', 'H', 'B2', 'B3', 'HR', 'BB', 'HBP', 'SF', 'SO', 'R', 'RBI', 'SB', 'TB',
      'outs', 'W', 'L', 'HLD', 'SV', 'ER', 'PC',
    ]);
  }
  if (player.twoWayAltStats) {
    sanitizeStatFields(player.twoWayAltStats as unknown as Record<string, unknown>, [
      'G', 'GS', 'PA', 'AB', 'H', 'B2', 'B3', 'HR', 'BB', 'HBP', 'SF', 'SO', 'R', 'RBI', 'SB', 'TB',
      'outs', 'W', 'L', 'HLD', 'SV', 'ER', 'PC',
    ]);
  }
  if (player.futuresStats) {
    sanitizeStatFields(player.futuresStats as unknown as Record<string, unknown>, [
      'G', 'PA', 'AB', 'H', 'B2', 'B3', 'HR', 'RBI', 'R', 'BB', 'SB', 'outs', 'ER', 'SO', 'W', 'L', 'SV', 'HLD',
    ]);
  }

  if (player.isTwoWay) {
    const batRaw = isCareerBatterStatsObj(player.careerStats)
      ? player.careerStats
      : isCareerBatterStatsObj(player.twoWayAltCareerStats)
        ? player.twoWayAltCareerStats
        : createEmptyCareerBatterStats();
    const pitRaw = isCareerPitcherStatsObj(player.careerStats)
      ? player.careerStats
      : isCareerPitcherStatsObj(player.twoWayAltCareerStats)
        ? player.twoWayAltCareerStats
        : createEmptyCareerPitcherStats();
    const cleanBat = sanitizeCareerBatterStats(batRaw);
    const cleanPit = sanitizeCareerPitcherStats(pitRaw);
    const expectedPrimary = player.role === '타자' ? cleanBat : cleanPit;
    const expectedAlt = player.role === '타자' ? cleanPit : cleanBat;
    if (JSON.stringify(player.careerStats) !== JSON.stringify(expectedPrimary)) {
      player.careerStats = expectedPrimary;
      changed = true;
    }
    if (JSON.stringify(player.twoWayAltCareerStats) !== JSON.stringify(expectedAlt)) {
      player.twoWayAltCareerStats = expectedAlt;
      changed = true;
    }
    if (player.careerHits !== undefined && !Number.isFinite(player.careerHits)) {
      player.careerHits = cleanBat.H;
      changed = true;
    }
    if (player.careerHR !== undefined && !Number.isFinite(player.careerHR)) {
      player.careerHR = cleanBat.HR;
      changed = true;
    }
    if (player.careerWins !== undefined && !Number.isFinite(player.careerWins)) {
      player.careerWins = cleanPit.W;
      changed = true;
    }
    if (player.careerSO !== undefined && !Number.isFinite(player.careerSO)) {
      player.careerSO = cleanPit.SO;
      changed = true;
    }
  } else if (player.careerStats) {
    if (player.role === '타자') {
      const cleanBat = isCareerBatterStatsObj(player.careerStats)
        ? sanitizeCareerBatterStats(player.careerStats)
        : createEmptyCareerBatterStats();
      if (JSON.stringify(player.careerStats) !== JSON.stringify(cleanBat)) {
        player.careerStats = cleanBat;
        changed = true;
      }
    } else {
      const cleanPit = isCareerPitcherStatsObj(player.careerStats)
        ? sanitizeCareerPitcherStats(player.careerStats)
        : createEmptyCareerPitcherStats();
      if (JSON.stringify(player.careerStats) !== JSON.stringify(cleanPit)) {
        player.careerStats = cleanPit;
        changed = true;
      }
    }
  }

  return changed;
}

export function createEmptyCareerBatterStats(): CareerBatterStats {
  return { seasons: 0, G: 0, PA: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
}

export function createEmptyCareerPitcherStats(): CareerPitcherStats {
  return { seasons: 0, G: 0, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
}

function mergeCareerBatterLive(
  base: CareerBatterStats,
  cur?: BatterStats | null
): CareerBatterStats {
  const curG = safeStatNum(cur?.G);
  const curAb = safeStatNum(cur?.AB);
  const curBb = safeStatNum(cur?.BB);
  const curHbp = safeStatNum(cur?.HBP);
  const curSf = safeStatNum(cur?.SF);
  const baseAb = safeStatNum(base.AB);
  const baseBb = safeStatNum(base.BB);
  const basePa = safeStatNum(base.PA) || baseAb + baseBb;
  const curPa = safeStatNum(cur?.PA) || curAb + curBb + curHbp + curSf;
  return {
    seasons: safeStatNum(base.seasons) + (curG > 0 ? 1 : 0),
    G: safeStatNum(base.G) + curG,
    PA: basePa + curPa,
    AB: baseAb + curAb,
    H: safeStatNum(base.H) + safeStatNum(cur?.H),
    HR: safeStatNum(base.HR) + safeStatNum(cur?.HR),
    RBI: safeStatNum(base.RBI) + safeStatNum(cur?.RBI),
    R: safeStatNum(base.R) + safeStatNum(cur?.R),
    BB: baseBb + curBb,
    SB: safeStatNum(base.SB) + safeStatNum(cur?.SB),
  };
}

function mergeCareerPitcherLive(
  base: CareerPitcherStats,
  cur?: PitcherStats | null
): CareerPitcherStats {
  const curG = safeStatNum(cur?.G);
  return {
    seasons: safeStatNum(base.seasons) + (curG > 0 ? 1 : 0),
    G: safeStatNum(base.G) + curG,
    outs: safeStatNum(base.outs) + safeStatNum(cur?.outs),
    W: safeStatNum(base.W) + safeStatNum(cur?.W),
    L: safeStatNum(base.L) + safeStatNum(cur?.L),
    SV: safeStatNum(base.SV) + safeStatNum(cur?.SV),
    HLD: safeStatNum(base.HLD) + safeStatNum(cur?.HLD),
    SO: safeStatNum(base.SO) + safeStatNum(cur?.SO),
    ER: safeStatNum(base.ER) + safeStatNum(cur?.ER),
    BB: safeStatNum(base.BB) + safeStatNum(cur?.BB),
    H: safeStatNum(base.H) + safeStatNum(cur?.H),
  };
}

/**
 * 투타겸업(Two-Way) 선수의 타격·투구 양면 실시간 통산 기록 동시 산출 (역할 전환 및 기존 세이브 NaN 원천 차단)
 */
export function getTwoWayLiveCareerStats(player: Player): {
  batting: CareerBatterStats;
  pitching: CareerPitcherStats;
} {
  const baseBat: CareerBatterStats = isCareerBatterStatsObj(player.careerStats)
    ? player.careerStats
    : isCareerBatterStatsObj(player.twoWayAltCareerStats)
      ? player.twoWayAltCareerStats
      : createEmptyCareerBatterStats();
  const basePit: CareerPitcherStats = isCareerPitcherStatsObj(player.careerStats)
    ? player.careerStats
    : isCareerPitcherStatsObj(player.twoWayAltCareerStats)
      ? player.twoWayAltCareerStats
      : createEmptyCareerPitcherStats();

  const curBat: BatterStats | null =
    player.role === '타자' && player.stats && 'AB' in player.stats
      ? (player.stats as BatterStats)
      : player.twoWayAltStats && 'AB' in player.twoWayAltStats
        ? (player.twoWayAltStats as BatterStats)
        : null;
  const curPit: PitcherStats | null =
    player.role === '투수' && player.stats && 'outs' in player.stats
      ? (player.stats as PitcherStats)
      : player.twoWayAltStats && 'outs' in player.twoWayAltStats
        ? (player.twoWayAltStats as PitcherStats)
        : null;

  return {
    batting: mergeCareerBatterLive(baseBat, curBat),
    pitching: mergeCareerPitcherLive(basePit, curPit),
  };
}

/**
 * 실시간 KBO 통산 기록 (이전 시즌 누적 + 현재 시즌 진행 중 성적 합산)
 * - 투타겸업 역할 전환 등으로 careerStats 타입이 현재 role과 불일치해도 NaN 없이 안전하게 산출합니다.
 */
export function getLiveCareerStats(player: Player): CareerBatterStats | CareerPitcherStats {
  if (player.role === '타자') {
    const rawBase = player.careerStats ?? buildInitialCareerStats(player);
    const b = isCareerBatterStatsObj(rawBase)
      ? rawBase
      : isCareerBatterStatsObj(player.twoWayAltCareerStats)
        ? player.twoWayAltCareerStats
        : createEmptyCareerBatterStats();
    const cur = player.stats && 'AB' in player.stats ? (player.stats as BatterStats) : null;
    return mergeCareerBatterLive(b, cur);
  }
  const rawBase = player.careerStats ?? buildInitialCareerStats(player);
  const p = isCareerPitcherStatsObj(rawBase)
    ? rawBase
    : isCareerPitcherStatsObj(player.twoWayAltCareerStats)
      ? player.twoWayAltCareerStats
      : createEmptyCareerPitcherStats();
  const cur = player.stats && 'outs' in player.stats ? (player.stats as PitcherStats) : null;
  return mergeCareerPitcherLive(p, cur);
}

/**
 * 통산 타율·출루율·장타율·OPS (2루타·3루타·사구 반영)
 * 통산 누적에는 2루타·3루타가 없으므로 연도별 기록에서 장타 비율·사구 비율을 구해 통산 전체에 적용합니다.
 */
export function computeCareerBattingRates(player: Player): { avg: number; obp: number; slg: number; ops: number } {
  const tot = (
    player.role === '타자' ? getLiveCareerStats(player) : getTwoWayLiveCareerStats(player).batting
  ) as CareerBatterStats;
  const cur =
    player.role === '타자'
      ? player.stats && 'AB' in player.stats
        ? (player.stats as BatterStats)
        : null
      : player.twoWayAltStats && 'AB' in player.twoWayAltStats
        ? (player.twoWayAltStats as BatterStats)
        : null;
  const rows = (player.role === '타자' ? player.historicalSeasons : player.twoWayAltHistoricalSeasons) ?? [];
  const curAb = safeStatNum(cur?.AB);
  let extraBases = 0;
  let nonHrHits = 0;
  let hbpSum = 0;
  let hbpPa = 0;
  for (const row of rows) {
    const ab = safeStatNum(row.AB);
    const h = safeStatNum(row.H);
    const hr = safeStatNum(row.HR);
    if (ab <= 0) continue;
    // 현재 시즌이 이미 연도별 기록에 들어간 경우 중복 집계 방지
    if (cur && curAb > 0 && ab === curAb && h === safeStatNum(cur.H)) continue;
    let extra: number | null = null;
    if (typeof row.B2 === 'number' || typeof row.B3 === 'number') {
      extra = safeStatNum(row.B2) + 2 * safeStatNum(row.B3);
    } else if (typeof row.SLG === 'number' && row.SLG > 0) {
      extra = Math.max(0, row.SLG * ab - h - 3 * hr);
    }
    if (extra !== null && h > 0) {
      extraBases += extra;
      nonHrHits += Math.max(0, h - hr);
    }
    const pa = safeStatNum(row.PA);
    if (pa > 0 && typeof row.OBP === 'number' && row.OBP > 0) {
      hbpSum += Math.max(0, Math.round(row.OBP * pa) - h - safeStatNum(row.BB));
      hbpPa += pa;
    }
  }
  if (cur && curAb > 0) {
    extraBases += safeStatNum(cur.B2) + 2 * safeStatNum(cur.B3);
    nonHrHits += Math.max(0, safeStatNum(cur.H) - safeStatNum(cur.HR));
    hbpSum += safeStatNum(cur.HBP);
    hbpPa += safeStatNum(cur.PA) || curAb + safeStatNum(cur.BB);
  }
  const extraRate = nonHrHits > 0 ? Math.min(0.6, extraBases / nonHrHits) : 0.24;
  const ab = safeStatNum(tot.AB);
  const h = safeStatNum(tot.H);
  const hr = safeStatNum(tot.HR);
  const bb = safeStatNum(tot.BB);
  const pa = Math.max(safeStatNum(tot.PA), ab + bb);
  const hbp = hbpPa > 0 ? Math.round((hbpSum / hbpPa) * pa) : 0;
  const tb = h + 3 * hr + extraRate * Math.max(0, h - hr);
  const avg = ab > 0 ? h / ab : 0;
  const obpDenom = Math.max(pa, ab + bb + hbp);
  const obp = obpDenom > 0 ? (h + bb + hbp) / obpDenom : 0;
  const slg = ab > 0 ? tb / ab : 0;
  return { avg, obp, slg, ops: obp + slg };
}

function buildHistoricalBatterRowFromStats(
  player: Player,
  season: number,
  teamShort: string,
  bs: BatterStats | undefined
): V18SeasonStatRecord | null {
  const g = safeStatNum(bs?.G);
  const pa = safeStatNum(bs?.PA);
  const ab = safeStatNum(bs?.AB);
  if (g <= 0 && pa <= 0 && ab <= 0) return null;

  const h = safeStatNum(bs?.H);
  const b2 = safeStatNum(bs?.B2);
  const b3 = safeStatNum(bs?.B3);
  const hr = safeStatNum(bs?.HR);
  const rbi = safeStatNum(bs?.RBI);
  const r = safeStatNum(bs?.R);
  const bb = safeStatNum(bs?.BB);
  const hbp = safeStatNum(bs?.HBP);
  const so = safeStatNum(bs?.SO);
  const sb = safeStatNum(bs?.SB);
  const tb = safeStatNum(bs?.TB) || h + b2 + b3 * 2 + hr * 3;
  const effPa = Math.max(pa, ab + bb + hbp);
  const avg = ab > 0 ? Number((h / ab).toFixed(3)) : 0;
  const obp = effPa > 0 ? Number(((h + bb + hbp) / effPa).toFixed(3)) : 0;
  const slg = ab > 0 ? Number((tb / ab).toFixed(3)) : 0;
  const ops = Number((obp + slg).toFixed(3));

  return {
    season,
    playerId: player.kboOfficialId ?? player.id,
    team: teamShort,
    G: g,
    PA: effPa,
    AB: ab,
    R: r,
    H: h,
    B2: b2,
    B3: b3,
    HR: hr,
    RBI: rbi,
    BB: bb,
    SO: so,
    SB: sb,
    AVG: avg,
    OBP: obp,
    SLG: slg,
    OPS: ops,
  };
}

function buildHistoricalPitcherRowFromStats(
  player: Player,
  season: number,
  teamShort: string,
  ps: PitcherStats | undefined
): V18SeasonStatRecord | null {
  const g = safeStatNum(ps?.G);
  const outs = safeStatNum(ps?.outs);
  if (g <= 0 && outs <= 0) return null;

  const w = safeStatNum(ps?.W);
  const l = safeStatNum(ps?.L);
  const sv = safeStatNum(ps?.SV);
  const hld = safeStatNum(ps?.HLD);
  const so = safeStatNum(ps?.SO);
  const er = safeStatNum(ps?.ER);
  const bb = safeStatNum(ps?.BB);
  const h = safeStatNum(ps?.H);
  const ipStr = `${Math.floor(outs / 3)}.${outs % 3}`;
  const era = outs > 0 ? Number(((er * 27) / outs).toFixed(2)) : 0;
  const whip = outs > 0 ? Number((((h + bb) * 3) / outs).toFixed(2)) : 0;

  return {
    season,
    playerId: player.kboOfficialId ?? player.id,
    team: teamShort,
    G: g,
    W: w,
    L: l,
    SV: sv,
    HLD: hld,
    IP: ipStr,
    SO: so,
    ER: er,
    BB: bb,
    H: h,
    ERA: era,
    WHIP: whip,
  };
}

/**
 * 완료된 시즌(2027, 2028, 2029...)의 KBO 1군 공식 성적을 player.historicalSeasons에 1회 기록(동일 시즌 중복 방지·최신순 정렬)
 * - 투타겸업(isTwoWay) 선수는 보조 역할(twoWayAltStats) 성적도 twoWayAltHistoricalSeasons에 함께 보존합니다.
 */
export function recordCompletedSeasonToHistoricalSeasonsInPlace(
  player: Player,
  season: number
): boolean {
  if (!Number.isFinite(season) || season < 2000) return false;

  const teamIdForSeason: TeamId =
    (player.rosterTier === '해외이적' || player.rosterTier === 'FA') && player.formerTeamId
      ? player.formerTeamId
      : player.teamId;
  const teamShort = KBO_TEAMS[teamIdForSeason]?.shortName ?? teamIdForSeason;

  const primaryRecord =
    player.role === '타자'
      ? buildHistoricalBatterRowFromStats(player, season, teamShort, player.stats as BatterStats | undefined)
      : buildHistoricalPitcherRowFromStats(player, season, teamShort, player.stats as PitcherStats | undefined);

  let recordedAny = false;
  if (primaryRecord) {
    const prev = (player.historicalSeasons ?? []).filter((row) => row.season !== season);
    player.historicalSeasons = [primaryRecord, ...prev].sort(
      (a, b) => b.season - a.season || (b.stintOrder ?? 1) - (a.stintOrder ?? 1)
    );
    recordedAny = true;
  }

  if (player.isTwoWay && player.twoWayAltStats) {
    const altRecord =
      player.role === '타자'
        ? 'outs' in player.twoWayAltStats
          ? buildHistoricalPitcherRowFromStats(player, season, teamShort, player.twoWayAltStats as PitcherStats)
          : null
        : 'AB' in player.twoWayAltStats
          ? buildHistoricalBatterRowFromStats(player, season, teamShort, player.twoWayAltStats as BatterStats)
          : null;
    if (altRecord) {
      const prevAlt = (player.twoWayAltHistoricalSeasons ?? []).filter((row) => row.season !== season);
      player.twoWayAltHistoricalSeasons = [altRecord, ...prevAlt].sort(
        (a, b) => b.season - a.season || (b.stintOrder ?? 1) - (a.stintOrder ?? 1)
      );
      recordedAny = true;
    }
  }

  return recordedAny;
}

/**
 * 전체 선수단의 해당 시즌 KBO 1군 공식 성적을 historicalSeasons에 일괄 기록 (중복 안전)
 */
export function archiveCareerSeasonStatsToHistoricalInPlace(
  career: CareerSave,
  season: number = career.season
): number {
  let recorded = 0;
  for (const p of Object.values(career.players)) {
    if (recordCompletedSeasonToHistoricalSeasonsInPlace(p, season)) {
      recorded++;
    }
  }
  if (recorded > 0) {
    const locked = new Set(career.lockedHistoricalSeasons ?? []);
    locked.add(season);
    career.lockedHistoricalSeasons = Array.from(locked).sort((a, b) => a - b);
  }
  return recorded;
}

/**
 * 시즌 종료 후 다음 시즌으로 넘어갈 때 현재 시즌 기록을 영구 통산 기록 및 연도별 공식 성적에 합산
 */
export function commitSeasonStatsToCareer(player: Player, finishedSeason?: number): void {
  if (typeof finishedSeason === 'number') {
    recordCompletedSeasonToHistoricalSeasonsInPlace(player, finishedSeason);
  }
  if (player.isTwoWay) {
    const dual = getTwoWayLiveCareerStats(player);
    if (player.role === '타자') {
      player.careerStats = dual.batting;
      player.twoWayAltCareerStats = dual.pitching;
      player.careerSeasons = Math.max(dual.batting.seasons, dual.pitching.seasons);
      player.careerHits = dual.batting.H;
      player.careerHR = dual.batting.HR;
      player.careerWins = dual.pitching.W;
      player.careerSO = dual.pitching.SO;
    } else {
      player.careerStats = dual.pitching;
      player.twoWayAltCareerStats = dual.batting;
      player.careerSeasons = Math.max(dual.batting.seasons, dual.pitching.seasons);
      player.careerWins = dual.pitching.W;
      player.careerSO = dual.pitching.SO;
      player.careerHits = dual.batting.H;
      player.careerHR = dual.batting.HR;
    }
    if (player.twoWayAltStats) {
      player.twoWayAltStats = undefined;
    }
    return;
  }
  const live = getLiveCareerStats(player);
  player.careerStats = live;
  player.careerSeasons = live.seasons;
  if (player.role === '타자') {
    const lb = live as CareerBatterStats;
    player.careerHits = lb.H;
    player.careerHR = lb.HR;
  } else {
    const lp = live as CareerPitcherStats;
    player.careerWins = lp.W;
    player.careerSO = lp.SO;
  }
}

export function ensurePlayerRichMetadata(player: Player): void {
  if (!player.nationality) {
    if (player.category === '외국인' || player.category === '아시아쿼터') {
      player.nationality =
        REAL_FOREIGN_NATIONALITIES[player.name] ??
        (player.category === '아시아쿼터' ? '일본' : '미국');
    } else {
      player.nationality = '한국';
    }
  }
  if ((player.category === '외국인' || player.category === '아시아쿼터') && !player.previousLeagueClub) {
    player.previousLeagueClub =
      REAL_FOREIGN_PREVIOUS_CLUBS[`${player.teamId}:${player.name}`] ??
      REAL_FOREIGN_PREVIOUS_CLUBS[player.name] ??
      (player.category === '아시아쿼터'
        ? player.nationality === '호주'
          ? 'ABL 호주 프로야구리그'
          : player.nationality === '대만'
          ? 'CPBL 대만 프로야구'
          : 'NPB 일본 프로야구'
        : 'AAA 마이너리그 (미국)');
  }
  if (player.category !== '국내') {
    player.militaryStatus = '해당 없음';
  } else if (!player.militaryStatus) {
    // 확인되지 않은 실제 국내 선수는 임의로 미필/군필 추정하지 않고 미확인 처리
    player.militaryStatus = '미확인';
  }
  if (!player.acquisitionInfo) {
    player.acquisitionInfo = buildPlayerAcquisitionInfo(player);
  }
  if (!player.careerStats) {
    const base = buildInitialCareerStats(player);
    player.careerStats = base;
    player.careerSeasons = base.seasons;
    if (player.role === '타자') {
      player.careerHits = (base as CareerBatterStats).H;
      player.careerHR = (base as CareerBatterStats).HR;
    } else {
      player.careerWins = (base as CareerPitcherStats).W;
      player.careerSO = (base as CareerPitcherStats).SO;
    }
  }
  // 신규 생성 외국인·신인·육성·복귀 선수 포함 모든 선수의 투타(throws/bats) 누락 방지
  // 실존 KBO 타자·투수는 임의 해시보다 공식 검증 테이블을 최우선 적용
  const verifiedBatHand =
    player.role === '타자' && player.originType !== 'virtual'
      ? lookupRealKboBatterHandedness(player.name, player.teamId, player.id)
      : undefined;
  const officialHand = player.originType !== 'virtual' ? officialHandedness(player.id) : undefined;
  // 비어 있을 때만 채움 (에디터 수정값 보존 · 기존 세이브 교정은 ensureDeepFranchiseState에서 미수정 선수만 처리)
  if (officialHand) {
    if (!player.throws) player.throws = officialHand[0];
    if (!player.bats) player.bats = officialHand[1];
  }
  if (verifiedBatHand) {
    if (!player.bats) player.bats = verifiedBatHand.bats;
    if (!player.throws) player.throws = verifiedBatHand.throws;
  }
  const verifiedPitHand =
    player.role === '투수' && player.originType !== 'virtual'
      ? lookupRealKboPitcherHandedness(player.name, player.teamId, player.id)
      : undefined;
  if (verifiedPitHand) {
    if (!player.throws) player.throws = verifiedPitHand.throws;
    if (!player.bats) player.bats = verifiedPitHand.bats ?? verifiedPitHand.throws;
  }

  if (!player.throws || !player.bats) {
    const seedStr = `${player.permanentId || player.id}::${player.name}`;
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const u = h >>> 0;
    if (player.role === '투수') {
      if (!player.throws) {
        const repT = player.pitchRepertoire?.throws;
        player.throws = repT ? (repT.includes('좌') ? 'L' : 'R') : u % 10 < 3 ? 'L' : 'R';
      }
      if (!player.bats) {
        const profB = player.battingProfile?.bats;
        player.bats = profB
          ? profB === '좌타'
            ? 'L'
            : profB === '양타'
              ? 'S'
              : 'R'
          : player.throws === 'L'
            ? 'L'
            : 'R';
      }
    } else {
      if (!player.bats) {
        const profB = player.battingProfile?.bats;
        if (profB) {
          player.bats = profB === '좌타' ? 'L' : profB === '양타' ? 'S' : 'R';
        } else {
          const r = u % 100;
          player.bats = r < 34 ? 'L' : r < 35 ? 'S' : 'R';
        }
      }
      if (!player.throws) {
        const canThrowLeft =
          player.position === '1B' ||
          player.position === 'LF' ||
          player.position === 'CF' ||
          player.position === 'RF' ||
          player.position === 'DH';
        player.throws = canThrowLeft && player.bats === 'L' && ((u >>> 8) % 10) < 6 ? 'L' : 'R';
      }
    }
  }
}

/**
 * 실제 KBO 10개 구단 주요 타자(1군·핵심 2군·외국인·복귀파) 공식 투타(throws/bats) 검증 테이블.
 * - v18 원천 데이터에 bats/throws가 비어 있는 실존 선수에게 임의 해시가 부여되어 좌타/우타가 반대로 표기되는 오류를 근절한다.
 */
export const REAL_KBO_BATTER_HANDEDNESS: Record<
  string,
  { throws: 'L' | 'R'; bats: 'L' | 'R' | 'S' }
> = {} as Record<
  string,
  { throws: 'L' | 'R'; bats: 'L' | 'R' | 'S' }
>;

/**
 * 실제 KBO 10개 구단 투수 공식 투구손·팔각도(우투/좌투/우사/우언) 검증 테이블.
 * - 동명이인(예: 키움 (실명 삭제) 좌투 vs SSG (실명 삭제) 우투, 키움 (실명 삭제) 좌투 vs 두산 (실명 삭제) 우투)은 `${teamId}:${name}` 키로 우선 구분한다.
 */
export const REAL_KBO_PITCHER_HANDEDNESS: Record<
  string,
  { throws: 'L' | 'R'; delivery: '우투' | '좌투' | '우사' | '우언'; bats?: 'L' | 'R' | 'S' }
> = {} as Record<
  string,
  { throws: 'L' | 'R'; delivery: '우투' | '좌투' | '우사' | '우언'; bats?: 'L' | 'R' | 'S' }
>;

/**
 * 실제 KBO 10개 구단 핵심·특색 선수 현실 특성(hiddenTrait) 및 성장곡선 검증 테이블
 */
export const REAL_KBO_PLAYER_TRAITS: Record<
  string,
  { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile }
> = {} as Record<
  string,
  { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile }
>;

export function lookupRealKboPlayerTrait(
  player: Pick<Player, 'name' | 'teamId' | 'role' | 'originType'> & { id?: string }
): { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile } | undefined {
  if (player.originType === 'virtual') return undefined;
  if (player.id?.startsWith('D2027-')) return undefined;
  const spec =
    REAL_KBO_PLAYER_TRAITS[`${player.teamId}:${player.name}`] ??
    REAL_KBO_PLAYER_TRAITS[player.name];
  if (!spec) return undefined;
  const batterOnly: HiddenTrait[] = ['클러치히터', '좌투킬러', '우투킬러'];
  const pitcherOnly: HiddenTrait[] = ['멘탈에이스'];
  if (player.role === '투수' && batterOnly.includes(spec.hiddenTrait)) return undefined;
  if (player.role === '타자' && pitcherOnly.includes(spec.hiddenTrait)) return undefined;
  return spec;
}

type HandednessDelivery = '우투' | '좌투' | '우사' | '우언';
function officialHandedness(playerId?: string) {
  return playerId ? KBO_OFFICIAL_HANDEDNESS[playerId] : undefined;
}

export function lookupRealKboBatterHandedness(
  name: string,
  teamId?: TeamId,
  playerId?: string
): { throws: 'L' | 'R'; bats: 'L' | 'R' | 'S' } | undefined {
  // KBO 공식 프로필 "투타" 전수 조사 결과(선수 고유 ID 기준)를 최우선 적용
  const off = officialHandedness(playerId);
  if (off) return { throws: off[0], bats: off[1] };
  if (teamId) {
    const byTeam = REAL_KBO_BATTER_HANDEDNESS[`${teamId}:${name}`];
    if (byTeam) return byTeam;
  }
  return REAL_KBO_BATTER_HANDEDNESS[name];
}

export function lookupRealKboPitcherHandedness(
  name: string,
  teamId?: TeamId,
  playerId?: string
): { throws: 'L' | 'R'; delivery: HandednessDelivery; bats?: 'L' | 'R' | 'S' } | undefined {
  const legacy =
    (teamId ? REAL_KBO_PITCHER_HANDEDNESS[`${teamId}:${name}`] : undefined) ?? REAL_KBO_PITCHER_HANDEDNESS[name];
  const off = officialHandedness(playerId);
  if (!off) return legacy;
  const [throws, bats, arm] = off;
  // 투구 폼: 공식 언더/사이드 표기 우선, 같은 투구 방향이면 기존 세부 분류(우사·우언) 유지
  let delivery: HandednessDelivery;
  if (arm !== '투' && throws === 'R') {
    delivery = legacy?.delivery === '우사' ? '우사' : arm === '사' ? '우사' : '우언';
  } else if (legacy && legacy.throws === throws) {
    delivery = legacy.delivery;
  } else {
    delivery = throws === 'L' ? '좌투' : '우투';
  }
  return { throws, delivery, bats };
}

/**
 * 구단별 영구결번 목록 (신규 등번호 자동 배정 시 충돌 방지)
 * - 가상 리그 전환(2026-12-18): 가상 구단 설정값 (실제 구단 영구결번과 무관)
 */
export const REAL_KBO_RETIRED_NUMBERS: Record<TeamId, number[]> = {
  한화: [17],
  LG: [4],
  SSG: [],
  삼성: [27],
  NC: [],
  KT: [],
  롯데: [8],
  KIA: [],
  두산: [3],
  키움: [],
  신생: [],
};

/**
 * 2026 KBO 공식 등록 선수 기준 10개 구단 실존 선수 등번호 매핑 (koreabaseball.com 전수 검증)
 */
export const REAL_KBO_UNIFORM_NUMBERS: Record<TeamId, Record<string, number>> = {} as Record<TeamId, Record<string, number>>;

/**
 * KBO 공식 선수 ID(kboOfficialId) 기반 2026 실존 등번호 매핑 (동명이인 정확 구분용)
 */
export const REAL_KBO_UNIFORM_NUMBERS_BY_KBO_ID: Record<string, { teamId: TeamId; number: number }> = {
};

/**
 * 2026 기준 실존 주요 베테랑/주전 선수 연 나이 보정 (은퇴·성장 현실화)
 */
export const REAL_KBO_PLAYER_AGES: Record<TeamId, Record<string, number>> = {} as Record<TeamId, Record<string, number>>;

export interface RealContractOverride {
  years: number;
  yearsRemaining: number;
  annualSalary: number; // 억 KRW or USD
  signingBonus: number;
  totalValue: number;
  currency: 'KRW' | 'USD';
  note: string;
  optionType?: PlayerContract['optionType'];
  optionYearSalary?: number;
}

/**
 * 2026 KBO 10개 구단 현실 다년계약 / FA 계약 기간 반영
 */
export const REAL_KBO_CONTRACTS: Record<TeamId, Record<string, RealContractOverride>> = {} as Record<TeamId, Record<string, RealContractOverride>>;

export interface DevelopmentalSeed {
  name: string;
  role: '투수' | '타자';
  position: Position;
  pitchRole?: Player['pitchRole'];
  age: number;
  ability: number;
  potential: number;
  uniformNumber: number;
}

/**
 * 10개 구단 육성선수 명단 (현실적인 육성선수 능력치 50~57, 잠재력 67~79 / 희소 원석 80~82 · 등번호 101~139)
 */
export const DEVELOPMENTAL_PLAYERS_SEED: Record<TeamId, DevelopmentalSeed[]> = {
  한화: [
    { name: '정석형', role: '투수', position: 'RP', pitchRole: '중간', age: 20, ability: 52, potential: 76, uniformNumber: 101 },
    { name: '남진형', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 50, potential: 78, uniformNumber: 102 },
    { name: '유한환', role: '타자', position: 'CF', age: 20, ability: 51, potential: 71, uniformNumber: 103 },
    { name: '손한범', role: '타자', position: 'C', age: 21, ability: 51, potential: 75, uniformNumber: 104 },
  ],
  LG: [
    { name: '전윤찬', role: '타자', position: 'RF', age: 20, ability: 55, potential: 76, uniformNumber: 101 },
    { name: '민훈근', role: '투수', position: 'RP', pitchRole: '중간', age: 23, ability: 51, potential: 73, uniformNumber: 102 },
    { name: '이진수', role: '투수', position: 'SP', pitchRole: '선발', age: 21, ability: 51, potential: 80, uniformNumber: 103 },
    { name: '김건수', role: '타자', position: '2B', age: 23, ability: 49, potential: 69, uniformNumber: 104 },
  ],
  SSG: [
    { name: '윤정웅', role: '타자', position: 'LF', age: 20, ability: 51, potential: 72, uniformNumber: 101 },
    { name: '윤영종', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 76, uniformNumber: 102 },
    { name: '정유석', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 50, potential: 72, uniformNumber: 103 },
    { name: '박지기', role: '타자', position: 'SS', age: 22, ability: 55, potential: 71, uniformNumber: 104 },
  ],
  삼성: [
    { name: '유준웅', role: '투수', position: 'RP', pitchRole: '중간', age: 20, ability: 52, potential: 71, uniformNumber: 101 },
    { name: '김선훈', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 52, potential: 72, uniformNumber: 102 },
    { name: '이하형', role: '타자', position: 'RF', age: 20, ability: 56, potential: 81, uniformNumber: 103 },
    { name: '이승식', role: '타자', position: '3B', age: 21, ability: 53, potential: 74, uniformNumber: 104 },
  ],
  NC: [
    { name: '정준철', role: '투수', position: 'SP', pitchRole: '선발', age: 23, ability: 57, potential: 75, uniformNumber: 101 },
    { name: '송혁운', role: '타자', position: '2B', age: 24, ability: 52, potential: 68, uniformNumber: 102 },
    { name: '남성재', role: '타자', position: '1B', age: 20, ability: 49, potential: 71, uniformNumber: 103 },
    { name: '이원서', role: '투수', position: 'RP', pitchRole: '추격조', age: 21, ability: 52, potential: 76, uniformNumber: 104 },
  ],
  KT: [
    { name: '신혁호', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 53, potential: 80, uniformNumber: 101 },
    { name: '구대혁', role: '투수', position: 'RP', pitchRole: '중간', age: 20, ability: 56, potential: 72, uniformNumber: 102 },
    { name: '김현진', role: '타자', position: 'SS', age: 20, ability: 49, potential: 74, uniformNumber: 103 },
    { name: '구대후', role: '타자', position: '3B', age: 24, ability: 51, potential: 75, uniformNumber: 104 },
  ],
  롯데: [
    { name: '주재형', role: '투수', position: 'RP', pitchRole: '중간', age: 23, ability: 51, potential: 73, uniformNumber: 101 },
    { name: '한인우', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 70, uniformNumber: 102 },
    { name: '최수규', role: '타자', position: '2B', age: 23, ability: 54, potential: 70, uniformNumber: 103 },
    { name: '배철웅', role: '타자', position: 'CF', age: 21, ability: 55, potential: 74, uniformNumber: 104 },
  ],
  KIA: [
    { name: '강호기', role: '투수', position: 'RP', pitchRole: '중간', age: 22, ability: 51, potential: 77, uniformNumber: 101 },
    { name: '장규진', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 50, potential: 73, uniformNumber: 102 },
    { name: '정효완', role: '타자', position: 'CF', age: 20, ability: 49, potential: 76, uniformNumber: 103 },
    { name: '송정빈', role: '타자', position: '3B', age: 21, ability: 54, potential: 77, uniformNumber: 104 },
  ],
  두산: [
    { name: '안유서', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 57, potential: 77, uniformNumber: 101 },
    { name: '성원훈', role: '타자', position: '3B', age: 20, ability: 53, potential: 78, uniformNumber: 102 },
    { name: '전상진', role: '타자', position: '2B', age: 23, ability: 53, potential: 73, uniformNumber: 103 },
    { name: '진도율', role: '투수', position: 'RP', pitchRole: '중간', age: 20, ability: 52, potential: 75, uniformNumber: 104 },
  ],
  키움: [
    { name: '하인철', role: '투수', position: 'SP', pitchRole: '선발', age: 21, ability: 57, potential: 83, uniformNumber: 101 },
    { name: '오석재', role: '타자', position: 'SS', age: 21, ability: 58, potential: 75, uniformNumber: 102 },
    { name: '구재환', role: '타자', position: '2B', age: 20, ability: 53, potential: 76, uniformNumber: 103 },
    { name: '오진철', role: '투수', position: 'RP', pitchRole: '중간', age: 20, ability: 50, potential: 71, uniformNumber: 104 },
  ],
  신생: [],
};

/**
 * 구단 내 충돌 없는 등번호 배정 (정식선수: 0~99 영구결번 제외 / 육성선수: 101~139)
 */
export function allocateTeamUniformNumber(
  players: Record<string, Player>,
  teamId: TeamId,
  isDevelopmental: boolean,
  preferred?: number,
  extraRetiredNumbers?: number[]
): number {
  const retired = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[teamId] ?? []),
    ...(extraRetiredNumbers ?? []),
  ]);
  const used = new Set<number>();
  for (const p of Object.values(players)) {
    if (
      p.teamId === teamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      p.uniformNumber !== undefined
    ) {
      used.add(p.uniformNumber);
    }
  }

  if (isDevelopmental) {
    if (preferred !== undefined && preferred >= 101 && preferred <= 149 && !used.has(preferred)) {
      return preferred;
    }
    for (let n = 101; n <= 199; n++) {
      if (!used.has(n)) return n;
    }
    let fallbackDev = 200;
    while (used.has(fallbackDev)) fallbackDev++;
    return fallbackDev;
  }

  if (
    preferred !== undefined &&
    preferred >= 0 &&
    preferred <= 99 &&
    !retired.has(preferred) &&
    !used.has(preferred)
  ) {
    return preferred;
  }

  // Prefer realistic KBO numbers 1..99 then 0
  for (let n = 1; n <= 99; n++) {
    if (!retired.has(n) && !used.has(n)) return n;
  }
  if (!retired.has(0) && !used.has(0)) return 0;
  // 0~99 두 자리 번호가 모두 소진된 다시즌 대규모 로스터에서는 실제 KBO 2군·육성 번호대(100~199)로 비중복 배정
  for (let n = 100; n <= 199; n++) {
    if (!used.has(n)) return n;
  }
  let fallbackNum = 200;
  while (used.has(fallbackNum)) fallbackNum++;
  return fallbackNum;
}

/**
 * 구단 합류·이적·FA·보상선수·드래프트 직후 동일 구단 내 등번호 중복 또는 영구결번 충돌이 있으면 즉시 빈 번호로 조정합니다.
 */
export function ensurePlayerUniformNumberUniqueInPlace(
  players: Record<string, Player>,
  player: Player,
  extraRetiredNumbers?: number[]
): boolean {
  if (
    player.rosterTier === '은퇴' ||
    player.rosterTier === '해외이적' ||
    player.rosterTier === 'FA' ||
    player.rosterTier === '제외후보'
  ) {
    return false;
  }
  const retired = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[player.teamId] ?? []),
    ...(extraRetiredNumbers ?? []),
  ]);
  const cur = player.uniformNumber;
  const missingNumber = cur === undefined;
  const hasRetiredConflict = cur !== undefined && retired.has(cur) && !wearsOwnRetiredNumber(player);
  const hasTeammateConflict =
    cur !== undefined &&
    Object.values(players).some(
      (other) =>
        other.id !== player.id &&
        other.teamId === player.teamId &&
        other.rosterTier !== '은퇴' &&
        other.rosterTier !== '해외이적' &&
        other.rosterTier !== 'FA' &&
        other.rosterTier !== '제외후보' &&
        other.uniformNumber === cur
    );
  if (!missingNumber && !hasRetiredConflict && !hasTeammateConflict) return false;

  const prevNum = cur;
  player.uniformNumber = undefined;
  const nextNum = allocateTeamUniformNumber(
    players,
    player.teamId,
    player.rosterTier === '육성',
    undefined,
    extraRetiredNumbers
  );
  player.uniformNumber = nextNum;
  if (prevNum !== undefined && prevNum !== nextNum) {
    player.uniformChangeNote = `등번호 중복 조정 (#${prevNum} → #${nextNum})`;
  }
  return true;
}

/**
 * 전 10개 구단의 현역 선수단 내 등번호 중복을 일괄 정리합니다 (구단 재직 기간·1군·기량 우선권 유지).
 */
export function deduplicateAllTeamsUniformNumbersInPlace(
  players: Record<string, Player>,
  extraRetiredByTeam?: Partial<Record<TeamId, number[]>>
): number {
  let fixed = 0;
  for (const tid of ALL_TEAM_IDS) {
    const extra = extraRetiredByTeam?.[tid];
    const retired = new Set<number>([...(REAL_KBO_RETIRED_NUMBERS[tid] ?? []), ...(extra ?? [])]);
    const clubActive = Object.values(players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보' &&
          typeof p.uniformNumber === 'number'
      )
      .sort((a, b) => {
        // 기존 재직 선수·1군 핵심 우선 보존, 신규 이적/신인 후순위 재배정
        const tenureDiff = (b.clubTenureSeasons ?? 0) - (a.clubTenureSeasons ?? 0);
        if (tenureDiff !== 0) return tenureDiff;
        const tierScore = (p: Player) => (p.rosterTier === '1군' ? 3 : p.rosterTier === '2군' ? 2 : 1);
        const tierDiff = tierScore(b) - tierScore(a);
        if (tierDiff !== 0) return tierDiff;
        return b.ability - a.ability;
      });

    const seen = new Set<number>();
    for (const p of clubActive) {
      const num = p.uniformNumber!;
      if ((retired.has(num) && !wearsOwnRetiredNumber(p)) || seen.has(num)) {
        const prevNum = num;
        p.uniformNumber = undefined;
        const nextNum = allocateTeamUniformNumber(players, tid, p.rosterTier === '육성', undefined, extra);
        p.uniformNumber = nextNum;
        if (prevNum !== nextNum) {
          p.uniformChangeNote = `등번호 중복 조정 (#${prevNum} → #${nextNum})`;
        }
        seen.add(nextNum);
        fixed++;
      } else {
        seen.add(num);
      }
    }
  }
  return fixed;
}

/** 자신의 번호가 영구결번된 현역 선수인지 (그 번호를 계속 착용) */
function wearsOwnRetiredNumber(p: Player): boolean {
  const h = p.honoredRetiredNumber;
  return Boolean(h && h.teamId === p.teamId && h.number === p.uniformNumber);
}

/**
 * 영구결번(KBO 실존 영구결번 + 단장 지정 영구결번)을 현역 선수가 착용하고 있는 경우 즉시 빈 번호로 재배정합니다.
 */
export function enforceNoRetiredUniformNumbers(
  players: Record<string, Player>,
  extraRetiredByTeam?: Partial<Record<TeamId, number[]>>
): number {
  let reassigned = 0;
  for (const tid of ALL_TEAM_IDS) {
    const retired = new Set<number>([
      ...(REAL_KBO_RETIRED_NUMBERS[tid] ?? []),
      ...(extraRetiredByTeam?.[tid] ?? []),
    ]);
    if (retired.size === 0) continue;
    const extraArr = Array.from(retired);
    for (const p of Object.values(players)) {
      if (
        p.teamId === tid &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== '육성' &&
        p.uniformNumber !== undefined &&
        retired.has(p.uniformNumber) &&
        !wearsOwnRetiredNumber(p)
      ) {
        p.uniformNumber = allocateTeamUniformNumber(players, tid, false, undefined, extraArr);
        reassigned++;
      }
    }
  }
  return reassigned;
}

/**
 * 10개 구단 전체에 육성선수 4명씩 추가 (이름 충돌 방지)
 */
export function appendTeamDevelopmentalSquad(
  players: Record<string, Player>,
  tid: TeamId,
  targetSeason = 2026
): void {
  const existingTeamNames = new Set(
    Object.values(players)
      .filter((p) => p.teamId === tid)
      .map((p) => p.name)
  );
  const devMinSalary = targetSeason >= 2027 ? 0.33 : 0.3;

  const seeds = DEVELOPMENTAL_PLAYERS_SEED[tid] ?? [];
  seeds.forEach((s, idx) => {
    if (existingTeamNames.has(s.name)) return;
    const pid = `${tid}-육성-${idx + 1}-${s.name}`;
    const num = allocateTeamUniformNumber(players, tid, true, s.uniformNumber);
    const estDraftYear = Math.max(2022, targetSeason - Math.max(0, s.age - 19));
    // 시드 값(OVR 51~55 · POT 71~81)을 서열은 유지한 채 육성선수 수준(OVR 47~51 · POT 62~72)으로 환산
    const devAbility = s.ability - 4;
    const devPotential = Math.max(devAbility + 8, s.potential - 9);
    players[pid] = {
      id: pid,
      name: s.name,
      teamId: tid,
      category: '국내',
      role: s.role,
      position: s.position,
      pitchRole: s.pitchRole,
      age: s.age,
      ability: devAbility,
      potential: devPotential,
      abilityStatus: '확정',
      form: 0,
      fatigue: 0,
      lastPitchedRound: 0,
      consecutiveAppearances: 0,
      rosterTier: '육성',
      gameDayActive: false,
      uniformNumber: num,
      nationality: '한국',
      acquisitionInfo: {
        type: '육성선수',
        draftYear: estDraftYear,
        wasDevelopmental: true,
        label: `${estDraftYear} 육성선수 입단`,
      },
      contract: {
        status: '확정',
        currency: 'KRW',
        years: 1,
        yearsRemaining: 1,
        annualSalary: devMinSalary,
        signingBonus: 0,
        totalValue: devMinSalary,
        startSeason: targetSeason,
        endSeason: targetSeason,
        note: '육성선수 계약 (정식선수 전환 시 1군 등록 가능)',
      },
      injury: null,
      morale: '보통',
      trainingFocus: null,
      serviceYears: 0,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: 0,
      stats: s.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
      postseasonStats: s.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    };
    ensurePlayerRichMetadata(players[pid]);
    existingTeamNames.add(s.name);
  });
}

/**
 * 10개 구단 실존 선수에게 현실 나이, 현실 계약 기간, 고유 등번호 및 육성선수를 일괄 반영합니다.
 * 마스터 v4.60.30 한화 세이브 보존 모드에서는 한화의 확정 게임 계약 및 미확인 원자료 규칙을 유지합니다.
 */
export function applyRealPlayerMetadataAndNumbers(
  players: Record<string, Player>,
  options: {
    preserveHanwhaMasterContracts: boolean;
    preserveExistingContractsAndAges?: boolean;
    skipDevelopmentalBackfill?: boolean;
    season?: number;
    seasonCompleted?: boolean;
  }
): void {
  const targetSeason = options.season ?? 2026;
  // 1) Append developmental squad for all 10 teams if not yet present
  if (!options.skipDevelopmentalBackfill) {
    for (const tid of TEAM_IDS) {
      // 2027 보류명단 추가 선수(정원 초과로 육성 등록)는 기존 육성선수단 보충 여부 판단에서 제외
      const hasDev = Object.values(players).some(
        (p) => p.teamId === tid && p.rosterTier === '육성' && !p.id.startsWith('reserve2027-')
      );
      if (!hasDev) {
        appendTeamDevelopmentalSquad(players, tid, targetSeason);
      }
    }
  }

  // 2) Apply realistic ages & realistic multi-year contracts (only during initial setup; never clobber in-game mutations or young rookie homonyms)
  if (!options.preserveExistingContractsAndAges) {
  for (const p of Object.values(players)) {
    const isYoungDraftOrDevRookie =
      p.id.startsWith('D2027-') ||
      p.id.startsWith('dev-') ||
      Boolean(p.rookieInfo) ||
      p.rosterTier === '육성';
    const realAge = REAL_KBO_PLAYER_AGES[p.teamId]?.[p.name];
    const hasVerifiedAge = Boolean(p.birthDate || p.v18SourceId);
    const isHomonymAgeMismatch =
      realAge !== undefined &&
      (isYoungDraftOrDevRookie || (hasVerifiedAge && Math.abs((p.age ?? realAge) - realAge) >= 6));
    if (
      realAge !== undefined &&
      !isHomonymAgeMismatch &&
      !(options.preserveHanwhaMasterContracts && p.teamId === '한화')
    ) {
      if (!p.birthDate) {
        p.age = realAge;
      }
      if (p.category === '국내' && !p.v18SourceId) {
        const realSy = REAL_KBO_2026_SERVICE_YEARS[p.name];
        if (realSy !== undefined) {
          p.serviceYears = realSy;
        } else {
          const refAge = p.age ?? realAge;
          // 입단연도·나이 상한 내 현실적 연차 산정 (예전 Math.max 버그로 21세 9년차 등이 발생하던 문제 근절)
          const maxPossible = Math.max(0, refAge - 19);
          const estimated = p.rosterTier === '1군'
            ? Math.max(0, Math.min(maxPossible, refAge - 21))
            : Math.max(0, Math.min(maxPossible, refAge - 22));
          p.serviceYears = Math.min(maxPossible, Math.max(estimated, Math.min(p.serviceYears, maxPossible)));
        }
      }
    }

    const contractOverride = REAL_KBO_CONTRACTS[p.teamId]?.[p.name];
    const isAlreadyFaOrDeparted =
      p.rosterTier === 'FA' ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '제외후보' ||
      p.contract.status === 'FA';
    const hasConfirmedModernMultiYear =
      (p.contract.years ?? 1) > 1 &&
      typeof p.contract.endSeason === 'number' &&
      p.contract.endSeason >= targetSeason;
    // 신인·육성 동명이인, 2027 FA 승인 선수, 이미 2027 DB에 반영된 다년계약(예: (실명 삭제) ~2029)은 2026 기준 시드로 덮어쓰지 않음
    if (
      contractOverride &&
      !isHomonymAgeMismatch &&
      !isYoungDraftOrDevRookie &&
      !isAlreadyFaOrDeparted &&
      !hasConfirmedModernMultiYear
    ) {
      if (options.preserveHanwhaMasterContracts && p.teamId === '한화') {
        // Keep v4.60.30 master contract status intact, only enrich years/note where already multi-year or unconfirmed
        if (p.contract.status === '미확인' || p.name === '__removed_real_name__') {
          p.contract.years = contractOverride.years;
          p.contract.yearsRemaining = contractOverride.yearsRemaining;
          if (p.name !== '__removed_real_name__') {
            p.contract.note = `${contractOverride.note} (기존 계약 유지)`;
          }
        }
      } else {
        const isV18OneYearForeign =
          Boolean(p.v18SourceId) &&
          p.category !== '국내' &&
          contractOverride.years <= 1 &&
          (p.contract.totalValue ?? 0) > 0;
        const overrideEndSeason = 2026 + contractOverride.yearsRemaining - 1;
        const overrideStartSeason = overrideEndSeason - contractOverride.years + 1;
        const effectiveRemaining = overrideEndSeason - targetSeason + 1;
        if (!isV18OneYearForeign && effectiveRemaining > 0) {
          p.contract = {
            ...p.contract,
            status: '확정',
            currency: contractOverride.currency,
            years: contractOverride.years,
            yearsRemaining: effectiveRemaining,
            startSeason: overrideStartSeason,
            endSeason: overrideEndSeason,
            annualSalary: contractOverride.annualSalary,
            signingBonus: contractOverride.signingBonus,
            totalValue: contractOverride.totalValue,
            note: contractOverride.note,
            optionType: contractOverride.optionType ?? p.contract.optionType,
            optionYearSalary: contractOverride.optionYearSalary ?? p.contract.optionYearSalary,
          };
        }
      }
    } else if (
      p.contract.annualSalary === 0 &&
      p.contract.totalValue === 0 &&
      !(options.preserveHanwhaMasterContracts && p.teamId === '한화')
    ) {
      // Realistic 1-year KBO baseline salary for non-multi-year players
      if (p.category === '외국인') {
        const usd = Math.min(1_000_000, Math.max(600_000, Math.round((500_000 + (p.ability - 65) * 20_000) / 50_000) * 50_000));
        p.contract = {
          ...p.contract,
          currency: 'USD',
          years: 1,
          yearsRemaining: 1,
          annualSalary: Math.round(usd * 0.8),
          signingBonus: Math.round(usd * 0.2),
          totalValue: usd,
          note: `외국인 1년 계약 ($${usd.toLocaleString()})`,
        };
      } else if (p.category === '아시아쿼터') {
        p.contract = {
          ...p.contract,
          currency: 'USD',
          years: 1,
          yearsRemaining: 1,
          annualSalary: 150000,
          signingBonus: 0,
          totalValue: 150000,
          note: '아시아쿼터 1년 계약 ($150,000)',
        };
      } else {
        const sal =
          p.rosterTier === '1군'
            ? Number(Math.max(0.6, Math.min(8.0, 0.5 + Math.max(0, p.ability - 68) * 0.25 + p.serviceYears * 0.18)).toFixed(2))
            : p.rosterTier === '육성'
            ? 0.3
            : 0.4;
        p.contract = {
          ...p.contract,
          currency: 'KRW',
          years: 1,
          yearsRemaining: 1,
          annualSalary: sal,
          signingBonus: 0,
          totalValue: sal,
          note: p.rosterTier === '1군' ? `1년 연봉계약 (${sal.toFixed(2)}억)` : p.contract.note,
        };
      }
      // Always populate realistic contract start/end season years
      if (p.contract.years > 0 && p.contract.yearsRemaining > 0) {
        const endSeason = targetSeason + p.contract.yearsRemaining - 1;
        const startSeason = endSeason - p.contract.years + 1;
        if (p.contract.startSeason === undefined) p.contract.startSeason = startSeason;
        if (p.contract.endSeason === undefined) p.contract.endSeason = endSeason;
      }
    }
  }
  }

  // 2.5) 전 구단 국내 선수 나이·입단연도·1군 등록일수(145일=1시즌) 정합성 최종 검증
  if (!options.preserveExistingContractsAndAges) {
    sanitizePlayerAgeAndServiceYearsInPlace(players, targetSeason, {
      seasonCompleted: options.seasonCompleted,
    });
  }

  // 3) Assign unique uniform numbers per team (preferring verified 2026 KBO official numbers, avoiding retired numbers)
  reassignVerifiedUniformNumbersInPlace(players);

  // 4) Populate nationality, draft/developmental acquisitionInfo & KBO career baseline stats for all players
  for (const p of Object.values(players)) {
    ensurePlayerRichMetadata(p);
  }

  // 5) 최종 일괄 정합성 보정 (나이·입단연도·연차·1군 등록일수 100% 일치 보장)
  sanitizePlayerAgeAndServiceYearsInPlace(players, targetSeason, {
    seasonCompleted: options.seasonCompleted,
  });
}

/**
 * 선수의 KBO 공식 2026 실존 등번호 조회 (kboOfficialId 우선 -> 구단+이름 매핑)
 */
export function resolveVerifiedRealUniformNumber(p: Player): number | undefined {
  if (p.kboOfficialId) {
    const byId = REAL_KBO_UNIFORM_NUMBERS_BY_KBO_ID[p.kboOfficialId];
    if (byId && byId.teamId === p.teamId) {
      return byId.number;
    }
  }
  // kboOfficialId가 없는 신인·육성·가상 동명이인(예: KIA 신인 (실명 삭제) D2027-043)이 베테랑 등번호(#3)를 이름으로 오상속하지 않도록 차단
  if (
    p.id.startsWith('D2027-') ||
    p.id.includes('-신인-') ||
    p.id.includes('-육성-') ||
    p.id.startsWith('draft-') ||
    p.originType === 'virtual'
  ) {
    return undefined;
  }
  const byName = REAL_KBO_UNIFORM_NUMBERS[p.teamId]?.[p.name];
  if (byName !== undefined) return byName;
  return undefined;
}

/**
 * 10개 구단 현역 선수 등번호를 2026 KBO 공식 등록 등번호 기준으로 중복·영구결번 없이 정렬 배정합니다.
 * - editorTouchedIds에 포함된 사용자 직접 편집 선수의 등번호는 최우선 보존합니다.
 * - 육성선수는 KBO 규정(101~139), 일반 선수는 0~99(영구결번 제외)로 중복 없이 배정합니다.
 */
export function reassignVerifiedUniformNumbersInPlace(
  players: Record<string, Player>,
  options?: { editorTouchedIds?: Set<string> }
): number {
  const editorTouched = options?.editorTouchedIds;
  let updatedCount = 0;

  for (const tid of TEAM_IDS) {
    const teamPlayers = Object.values(players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보'
      )
      .sort((a, b) => {
        const aEdit = editorTouched?.has(a.id) ? 0 : 1;
        const bEdit = editorTouched?.has(b.id) ? 0 : 1;
        if (aEdit !== bEdit) return aEdit - bEdit;
        const tierOrder = (t: Player['rosterTier']) =>
          t === '1군' ? 0 : t === '2군' ? 1 : t === '대기' ? 2 : t === 'FA' ? 3 : 4;
        const tDiff = tierOrder(a.rosterTier) - tierOrder(b.rosterTier);
        if (tDiff !== 0) return tDiff;
        const aHasReal = resolveVerifiedRealUniformNumber(a) !== undefined ? 0 : 1;
        const bHasReal = resolveVerifiedRealUniformNumber(b) !== undefined ? 0 : 1;
        if (aHasReal !== bHasReal) return aHasReal - bHasReal;
        return b.ability - a.ability;
      });

    const retired = new Set(REAL_KBO_RETIRED_NUMBERS[tid] ?? []);
    const assigned = new Set<number>();
    const prevById = new Map<string, number | undefined>();
    const lockedIds = new Set<string>();

    for (const p of teamPlayers) {
      prevById.set(p.id, p.uniformNumber);
    }

    // Pass 1: 사용자 에디터 편집 선수 등번호 우선 고정
    if (editorTouched && editorTouched.size > 0) {
      for (const p of teamPlayers) {
        if (!editorTouched.has(p.id)) continue;
        const cur = p.uniformNumber;
        if (p.rosterTier === '육성') {
          if (cur !== undefined && cur >= 101 && cur <= 139 && !assigned.has(cur)) {
            assigned.add(cur);
            lockedIds.add(p.id);
          }
        } else if (cur !== undefined && cur >= 0 && cur <= 99 && !retired.has(cur) && !assigned.has(cur)) {
          assigned.add(cur);
          lockedIds.add(p.id);
        }
      }
    }

    // Pass 2: 2026 KBO 공식 검증 등번호 우선 배정 (동명이인은 kboOfficialId 우선)
    for (const p of teamPlayers) {
      if (lockedIds.has(p.id) || p.rosterTier === '육성') continue;
      const realNum = resolveVerifiedRealUniformNumber(p);
      if (realNum !== undefined && realNum >= 0 && realNum <= 99 && !retired.has(realNum) && !assigned.has(realNum)) {
        p.uniformNumber = realNum;
        assigned.add(realNum);
        lockedIds.add(p.id);
      }
    }

    // Pass 3: 검증 매핑에 없는 일반 선수 중 기존 유효 등번호가 충돌하지 않으면 유지
    for (const p of teamPlayers) {
      if (lockedIds.has(p.id) || p.rosterTier === '육성') continue;
      const cur = p.uniformNumber;
      if (cur !== undefined && cur >= 0 && cur <= 99 && !retired.has(cur) && !assigned.has(cur)) {
        assigned.add(cur);
        lockedIds.add(p.id);
      } else {
        p.uniformNumber = undefined;
      }
    }

    // Pass 4: 잔여 미배정 일반 선수(1..99, 0) 및 육성선수(101..139) 배정
    for (const p of teamPlayers) {
      if (lockedIds.has(p.id)) continue;
      if (p.rosterTier === '육성') {
        const cur = p.uniformNumber;
        if (cur !== undefined && cur >= 101 && cur <= 139 && !assigned.has(cur)) {
          assigned.add(cur);
        } else {
          let nextDev = 101;
          while (assigned.has(nextDev)) nextDev++;
          p.uniformNumber = nextDev;
          assigned.add(nextDev);
        }
        lockedIds.add(p.id);
        continue;
      }
      let pick: number | undefined;
      for (let n = 1; n <= 99; n++) {
        if (!retired.has(n) && !assigned.has(n)) {
          pick = n;
          break;
        }
      }
      if (pick === undefined && !retired.has(0) && !assigned.has(0)) pick = 0;
      if (pick === undefined) {
        let extra = 100;
        while (assigned.has(extra) || retired.has(extra)) extra++;
        pick = extra;
      }
      p.uniformNumber = pick;
      assigned.add(p.uniformNumber);
      lockedIds.add(p.id);
    }

    for (const p of teamPlayers) {
      if (prevById.get(p.id) !== p.uniformNumber) updatedCount++;
    }
  }

  return updatedCount;
}
