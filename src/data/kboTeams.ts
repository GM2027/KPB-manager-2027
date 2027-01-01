import { SeededRng } from '../engine/rng';
import { CareerSave, ChampionRecord, FuturesTeamId, TeamId, TeamInfo, VirtualForeignPoolItem } from '../types/kbo';
import { resolveForeignCandidateHandedness } from '../utils/handedness';
import { APB_CLUBS, JPB_CLUBS } from './overseasLeagueBranding';
import { diversifyLatinNationality, normalizeForeignName, pickVirtualForeignName } from './virtualForeignNames';
import {
  allocateUniqueVirtualForeignPortraitUrl,
  pickNationalityWithAvailablePortrait,
} from './virtualForeignPortraits';

export const STANDARD_TEAM_IDS: TeamId[] = [
  'LG',
  '한화',
  'SSG',
  '삼성',
  'NC',
  'KT',
  '롯데',
  'KIA',
  '두산',
  '키움',
];

/** 기존 10구단 표준 목록 (하위 호환 유지 — 동적 10/11구단 조회는 getActiveTeamIds(career) 사용) */
export const TEAM_IDS: TeamId[] = [...STANDARD_TEAM_IDS];

/** 제11구단 창단 모드 포함 전체 구단 ID 목록 */
export const ALL_TEAM_IDS: TeamId[] = [...STANDARD_TEAM_IDS, '신생'];

export function isExpansionCareer(career?: Pick<CareerSave, 'leagueMode' | 'expansion' | 'activeTeamIds' | 'teams'> | null): boolean {
  if (!career) return false;
  if (career.leagueMode === 'EXPANSION_11') return true;
  if (career.expansion) return true;
  if (Array.isArray(career.activeTeamIds) && career.activeTeamIds.includes('신생')) return true;
  if (career.teams && '신생' in career.teams && Boolean(career.teams['신생'])) return true;
  return false;
}

/** 그 시즌에 우리 구단이 있었는지 (창단 모드의 2026시즌 요약은 바탕 리그의 다른 구단 성적이므로 표시하지 않음) */
export function hasOwnClubSeasonRecord(career: Pick<CareerSave, 'expansion'>, season: number): boolean {
  return !career.expansion || season >= (career.expansion.profile.foundedYear || 2027);
}

/**
 * 현재 세이브의 활성 참가 구단 목록 반환 (일반 모드 10구단 / 창단 모드 11구단)
 */
export function getActiveTeamIds(
  career?: Pick<CareerSave, 'leagueMode' | 'expansion' | 'activeTeamIds' | 'teams'> | null
): TeamId[] {
  if (!career) return STANDARD_TEAM_IDS;
  if (Array.isArray(career.activeTeamIds) && career.activeTeamIds.length >= 10) {
    return career.activeTeamIds;
  }
  return isExpansionCareer(career) ? ALL_TEAM_IDS : STANDARD_TEAM_IDS;
}

export function getActiveFuturesTeamIds(
  career?: Pick<CareerSave, 'leagueMode' | 'expansion' | 'activeTeamIds' | 'teams'> | null
): FuturesTeamId[] {
  return isExpansionCareer(career)
    ? [...FUTURES_NORTH_TEAMS, ...FUTURES_SOUTH_TEAMS, '신생']
    : [...FUTURES_TEAM_IDS];
}

// 2026시즌 최종 순위 (1위 삼성 한국시리즈 우승 ~ 10위 키움 · 새 게임 구단 선택 화면 정렬 기준)
export const FINAL_STANDINGS_2026_ORDER: TeamId[] = [
  '삼성',
  'KT',
  'KIA',
  'LG',
  '두산',
  'SSG',
  '롯데',
  'NC',
  '한화',
  '키움',
];

export const FINAL_RANK_2026: Record<TeamId, number> = {
  삼성: 1,
  KT: 2,
  KIA: 3,
  LG: 4,
  두산: 5,
  SSG: 6,
  롯데: 7,
  NC: 8,
  한화: 9,
  키움: 10,
  신생: 11,
};

// 최초 가상 신인 드래프트 기본 지명 순서 (2026시즌 최종 순위 역순: 키움 → 한화 → NC → 롯데 → SSG → 두산 → LG → KIA → KT → 삼성)
export const INITIAL_VIRTUAL_DRAFT_ORDER_2028: TeamId[] = [...FINAL_STANDINGS_2026_ORDER].reverse();

// 2025 정규시즌 역순 드래프트 순서 (레거시 2026 완료 드래프트 보존용)
export const DRAFT_ORDER_2026: TeamId[] = [
  '키움',
  '두산',
  'KIA',
  '롯데',
  'KT',
  'NC',
  '삼성',
  'SSG',
  '한화',
  'LG',
];

// 역대 KBO 한국시리즈 우승 기준선 (최신 연도 내림차순: 2026 삼성 통산 9회 우승 · 2025 LG 통합우승)
export const HISTORICAL_BASELINE_CHAMPIONS: ChampionRecord[] = [
  {
    season: 2026,
    championTeamId: '삼성',
    runnerUpTeamId: 'KT',
    seriesScore: '4승 1패',
    ksMvpName: '구자우',
    ksMvpSummary: '2026 KBO 한국시리즈 우승 (통산 9회 · 5G 타율 .500 10안타 1HR 6RBI · 디펜딩 챔피언)',
    rewardCashBillion: 0,
    isHistoricalBaseline: true,
    date: '2026-10-31',
  },
  {
    season: 2025,
    championTeamId: 'LG',
    runnerUpTeamId: '한화',
    seriesScore: '4승 1패',
    ksMvpName: '김현서',
    ksMvpSummary: '2025 KBO 한국시리즈 통합 우승',
    rewardCashBillion: 0,
    isHistoricalBaseline: true,
    date: '2025-10-31',
  },
];

/**
 * 한국시리즈 우승 기록 정규화 유틸리티
 * - 동일 연도(season) 중복 기록 제거 (시뮬레이션/최신 기록 우선 유지)
 * - 항상 연도 내림차순(최신 시즌 최상단: e.g. 2028 → 2027 → 2026 → 2025)으로 자동 정렬
 */
export function normalizeChampionHistory(records?: ChampionRecord[] | null): ChampionRecord[] {
  const source =
    records && records.length > 0
      ? records
      : HISTORICAL_BASELINE_CHAMPIONS;
  const bySeason = new Map<number, ChampionRecord>();
  for (const rec of source) {
    if (!rec || typeof rec.season !== 'number' || !Number.isFinite(rec.season)) continue;
    const prev = bySeason.get(rec.season);
    if (!prev) {
      bySeason.set(rec.season, { ...rec });
    } else if (prev.isHistoricalBaseline && !rec.isHistoricalBaseline) {
      // 동일 연도에 실제 시뮬레이션 기록이 있으면 우선 반영
      bySeason.set(rec.season, { ...rec });
    }
  }
  return Array.from(bySeason.values()).sort((a, b) => b.season - a.season);
}

/**
 * 새 시즌 한국시리즈 우승 기록을 동일 연도 중복 없이 추가하고 연도 내림차순으로 정렬
 */
export function upsertChampionRecord(
  existing: ChampionRecord[] | undefined | null,
  nextRecord: ChampionRecord
): ChampionRecord[] {
  const base =
    existing && existing.length > 0
      ? existing.filter((c) => c.season !== nextRecord.season)
      : HISTORICAL_BASELINE_CHAMPIONS.filter((c) => c.season !== nextRecord.season);
  return normalizeChampionHistory([nextRecord, ...base]);
}

export const KBO_TEAMS: Record<TeamId, TeamInfo> = {
  LG: {
    id: 'LG',
    name: '서울 듀오스',
    shortName: '듀오스',
    city: '서울',
    stadium: '서울 한강 볼파크',
    capacity: 23750,
    parkFactor: 0.89,
    basePopularity: 90,
    ticketDemandMultiplier: 1.15,
    ticketPriceAvg: 20500,
    operatingCostPerSeriesBillion: 2.35,
    primaryColor: '#8E1B2E',
    secondaryColor: '#151515',
    accentColor: '#E3C9A8',
    emblemCode: 'LG',
    logoUrls: [
      '/logos/hd/LG.svg',
      '/logos/hd/LG.png',
      '/logos/LG.png',
    ],
    prevRank2025: 1,
  },
  한화: {
    id: '한화',
    name: '대전 호크스',
    shortName: '호크스',
    city: '대전',
    stadium: '대전 호크스 파크',
    capacity: 20007,
    parkFactor: 1.06,
    basePopularity: 85,
    ticketDemandMultiplier: 1.12,
    ticketPriceAvg: 19500,
    operatingCostPerSeriesBillion: 2.15,
    primaryColor: '#F26A1B',
    secondaryColor: '#1F1A17',
    accentColor: '#FFB067',
    emblemCode: 'H',
    logoUrls: [
      '/logos/hd/HH.svg',
      '/logos/hd/HH.png',
      '/logos/HH.png',
    ],
    prevRank2025: 2,
  },
  SSG: {
    id: 'SSG',
    name: '인천 익스플로러스',
    shortName: '익스플로러스',
    city: '인천',
    stadium: '인천 익스플로러스 필드',
    capacity: 23000,
    parkFactor: 1.1,
    basePopularity: 82,
    ticketDemandMultiplier: 1.05,
    ticketPriceAvg: 19000,
    operatingCostPerSeriesBillion: 2.2,
    primaryColor: '#C8102E',
    secondaryColor: '#13254D',
    accentColor: '#F2C14E',
    emblemCode: 'SSG',
    logoUrls: [
      '/logos/hd/SK.png?v=2027ssg',
      '/logos/SK.png?v=2027ssg',
    ],
    prevRank2025: 3,
  },
  삼성: {
    id: '삼성',
    name: '대구 레오스',
    shortName: '레오스',
    city: '대구',
    stadium: '대구 레오스 파크',
    capacity: 24000,
    parkFactor: 1.13,
    basePopularity: 88,
    ticketDemandMultiplier: 1.13,
    ticketPriceAvg: 19500,
    operatingCostPerSeriesBillion: 2.25,
    primaryColor: '#1C4FA8',
    secondaryColor: '#0B2350',
    accentColor: '#9CC1FF',
    emblemCode: 'S',
    logoUrls: [
      '/logos/hd/SS.svg',
      '/logos/hd/SS.png',
      '/logos/SS.png',
    ],
    prevRank2025: 4,
  },
  NC: {
    id: 'NC',
    name: '창원 랩터스',
    shortName: '랩터스',
    city: '창원',
    stadium: '창원 랩터스 파크',
    capacity: 17891,
    parkFactor: 1.02,
    basePopularity: 70,
    ticketDemandMultiplier: 0.92,
    ticketPriceAvg: 17500,
    operatingCostPerSeriesBillion: 1.75,
    primaryColor: '#13254D',
    secondaryColor: '#0A1430',
    accentColor: '#C9A86A',
    emblemCode: 'NC',
    logoUrls: [
      '/logos/hd/NC.svg',
      '/logos/hd/NC.png',
      '/logos/NC.png',
    ],
    prevRank2025: 5,
  },
  KT: {
    id: 'KT',
    name: '수원 소서러스',
    shortName: '소서러스',
    city: '수원',
    stadium: '수원 소서러스 필드',
    capacity: 18700,
    parkFactor: 1.01,
    basePopularity: 73,
    ticketDemandMultiplier: 0.96,
    ticketPriceAvg: 18000,
    operatingCostPerSeriesBillion: 1.88,
    primaryColor: '#1A1A1A',
    secondaryColor: '#0D0D0D',
    accentColor: '#7B4FC9',
    emblemCode: 'KT',
    logoUrls: [
      '/logos/hd/KT.svg',
      '/logos/hd/KT.png',
      '/logos/KT.png',
    ],
    prevRank2025: 6,
  },
  롯데: {
    id: '롯데',
    name: '부산 타이탄즈',
    shortName: '타이탄즈',
    city: '부산',
    stadium: '부산 타이탄즈 스타디움',
    capacity: 22990,
    parkFactor: 1.05,
    basePopularity: 88,
    ticketDemandMultiplier: 1.14,
    ticketPriceAvg: 19000,
    operatingCostPerSeriesBillion: 2.18,
    primaryColor: '#13254D',
    secondaryColor: '#0A1430',
    accentColor: '#C8102E',
    emblemCode: 'L',
    logoUrls: [
      '/logos/hd/LT.svg',
      '/logos/hd/LT.png',
      '/logos/LT.png',
    ],
    prevRank2025: 7,
  },
  KIA: {
    id: 'KIA',
    name: '광주 팬서스',
    shortName: '팬서스',
    city: '광주',
    stadium: '광주 팬서스 필드',
    capacity: 20500,
    parkFactor: 1.04,
    basePopularity: 89,
    ticketDemandMultiplier: 1.14,
    ticketPriceAvg: 19500,
    operatingCostPerSeriesBillion: 2.2,
    primaryColor: '#C8102E',
    secondaryColor: '#111111',
    accentColor: '#F2F2F2',
    emblemCode: 'KIA',
    logoUrls: [
      '/logos/hd/HT.svg',
      '/logos/hd/HT.png',
      '/logos/HT.png',
    ],
    prevRank2025: 8,
  },
  두산: {
    id: '두산',
    name: '서울 그리즐리스',
    shortName: '그리즐리스',
    city: '서울',
    stadium: '서울 한강 볼파크',
    capacity: 23750,
    parkFactor: 0.89,
    basePopularity: 81,
    ticketDemandMultiplier: 1.04,
    ticketPriceAvg: 19000,
    operatingCostPerSeriesBillion: 2.05,
    primaryColor: '#16244A',
    secondaryColor: '#0B1226',
    accentColor: '#C8102E',
    emblemCode: 'D',
    logoUrls: [
      '/logos/hd/OB.svg',
      '/logos/hd/OB.png',
      '/logos/OB.png',
    ],
    prevRank2025: 9,
  },
  키움: {
    id: '키움',
    name: '서울 가디언즈',
    shortName: '가디언즈',
    city: '서울',
    stadium: '서울 가디언즈 돔',
    capacity: 16000,
    parkFactor: 0.94,
    basePopularity: 64,
    ticketDemandMultiplier: 0.85,
    ticketPriceAvg: 17000,
    operatingCostPerSeriesBillion: 1.5,
    primaryColor: '#7A1F33',
    secondaryColor: '#3E0E1A',
    accentColor: '#D9B38C',
    emblemCode: 'K',
    logoUrls: [
      '/logos/hd/WO.svg',
      '/logos/hd/WO.png',
      '/logos/WO.png',
    ],
    prevRank2025: 10,
  },
  신생: {
    id: '신생',
    name: '제11구단 신생 클럽',
    shortName: '신생',
    city: '성남',
    stadium: '성남 탄천 야구장',
    capacity: 20000,
    parkFactor: 1.0,
    basePopularity: 70,
    ticketDemandMultiplier: 1.0,
    ticketPriceAvg: 18500,
    operatingCostPerSeriesBillion: 1.75,
    primaryColor: '#0EA5E9',
    secondaryColor: '#0F172A',
    accentColor: '#F59E0B',
    emblemCode: 'EXP',
    logoUrls: [],
    prevRank2025: 11,
  },
};

export interface ForeignEvaluationEntry {
  teamId: TeamId;
  name: string;
  rosterShortName?: string; // matches 182a5799 short names like '잭로고', '데이비센', '유트'
  category: '외국인' | '아시아쿼터';
  role: '투수' | '타자';
  ability: number;
  potential: number;
  status: '확정' | '제안';
}

// v4.60.4 E2 & E3 + v4.60.5~6 Hanwha confirmed evaluations
export const MASTER_40_FOREIGN_EVALS: ForeignEvaluationEntry[] = [
  // 일반 외국인 30명
  { teamId: 'LG', name: '요닌 치리노즈', rosterShortName: '치리노즈', category: '외국인', role: '투수', ability: 72, potential: 75, status: '제안' },
  { teamId: 'LG', name: '앤더즈 톨허스토', rosterShortName: '톨허스토', category: '외국인', role: '투수', ability: 85, potential: 87, status: '제안' },
  { teamId: 'LG', name: '오스턴 둔', rosterShortName: '오스턴', category: '외국인', role: '타자', ability: 95, potential: 95, status: '제안' },

  { teamId: '한화', name: '윌캘 에르난데즈', category: '외국인', role: '투수', ability: 73, potential: 78, status: '확정' },
  { teamId: '한화', name: '오안 화이토', category: '외국인', role: '투수', ability: 79, potential: 83, status: '확정' },
  { teamId: '한화', name: '페라저', category: '외국인', role: '타자', ability: 87, potential: 87, status: '확정' },

  { teamId: 'SSG', name: '미친 화이토', rosterShortName: '화이토', category: '외국인', role: '투수', ability: 73, potential: 77, status: '제안' },
  { teamId: 'SSG', name: '앤서닌 베니지아누', rosterShortName: '베니지아누', category: '외국인', role: '투수', ability: 70, potential: 76, status: '제안' },
  { teamId: 'SSG', name: '기예르무 에레디오', rosterShortName: '에레디오', category: '외국인', role: '타자', ability: 86, potential: 86, status: '제안' },

  { teamId: '삼성', name: '아리알 후라드', rosterShortName: '후라드', category: '외국인', role: '투수', ability: 88, potential: 89, status: '제안' },
  { teamId: '삼성', name: '젝 오러클룬', rosterShortName: '오러클룬', category: '외국인', role: '투수', ability: 77, potential: 81, status: '제안' },
  { teamId: '삼성', name: '르안 디아스', rosterShortName: '디아스', category: '외국인', role: '타자', ability: 90, potential: 91, status: '제안' },

  { teamId: 'NC', name: '라일린 톰센', rosterShortName: '라일린', category: '외국인', role: '투수', ability: 84, potential: 85, status: '제안' },
  { teamId: 'NC', name: '커티즈 테일렌', rosterShortName: '테일렌', category: '외국인', role: '투수', ability: 76, potential: 81, status: '제안' },
  { teamId: 'NC', name: '멧 데이비센', rosterShortName: '데이비센', category: '외국인', role: '타자', ability: 78, potential: 81, status: '제안' },

  { teamId: 'KT', name: '멧 사우아', rosterShortName: '사우아', category: '외국인', role: '투수', ability: 79, potential: 84, status: '제안' },
  { teamId: 'KT', name: '케일랍 보쉴린', rosterShortName: '보쉴린', category: '외국인', role: '투수', ability: 74, potential: 78, status: '제안' },
  { teamId: 'KT', name: '셈 힐리어도', rosterShortName: '힐리어도', category: '외국인', role: '타자', ability: 93, potential: 94, status: '제안' },

  { teamId: '롯데', name: '엘분 로드리게즈', rosterShortName: '로드리게즈', category: '외국인', role: '투수', ability: 78, potential: 82, status: '제안' },
  { teamId: '롯데', name: '제러민 비슬린', rosterShortName: '비슬린', category: '외국인', role: '투수', ability: 75, potential: 79, status: '제안' },
  { teamId: '롯데', name: '빅텐 레이예즈', rosterShortName: '레이예즈', category: '외국인', role: '타자', ability: 91, potential: 91, status: '제안' },

  { teamId: 'KIA', name: '제임즈 네이르', rosterShortName: '네이르', category: '외국인', role: '투수', ability: 88, potential: 89, status: '제안' },
  { teamId: 'KIA', name: '애담 올렌', rosterShortName: '올렌', category: '외국인', role: '투수', ability: 90, potential: 91, status: '제안' },
  { teamId: 'KIA', name: '해럴도 카스트라', rosterShortName: '카스트라', category: '외국인', role: '타자', ability: 74, potential: 78, status: '제안' },

  { teamId: '두산', name: '젝 로고', rosterShortName: '잭로고', category: '외국인', role: '투수', ability: 82, potential: 84, status: '제안' },
  { teamId: '두산', name: '크리즈 플렉슨', rosterShortName: '플렉슨', category: '외국인', role: '투수', ability: 76, potential: 81, status: '제안' },
  { teamId: '두산', name: '다스 카메룬', rosterShortName: '카메룬', category: '외국인', role: '타자', ability: 67, potential: 73, status: '제안' },

  { teamId: '키움', name: '라올 알칸타로', rosterShortName: '알칸타로', category: '외국인', role: '투수', ability: 81, potential: 82, status: '제안' },
  { teamId: '키움', name: '네이산 와일즈', rosterShortName: '와일즈', category: '외국인', role: '투수', ability: 73, potential: 79, status: '제안' },
  { teamId: '키움', name: '트렌틴 브룩즈', rosterShortName: '브룩즈', category: '외국인', role: '타자', ability: 67, potential: 73, status: '제안' },

  // 아시아쿼터 10명
  { teamId: 'LG', name: '라클런 웰즈', rosterShortName: '웰즈', category: '아시아쿼터', role: '투수', ability: 77, potential: 80, status: '제안' },
  { teamId: '한화', name: '왕옌창', category: '아시아쿼터', role: '투수', ability: 78, potential: 85, status: '확정' },
  { teamId: 'SSG', name: '다케도 쇼토', rosterShortName: '다케도', category: '아시아쿼터', role: '투수', ability: 63, potential: 66, status: '제안' },
  { teamId: '삼성', name: '미야진 유로', rosterShortName: '미야진', category: '아시아쿼터', role: '투수', ability: 65, potential: 70, status: '제안' },
  { teamId: 'NC', name: '도도 나쓰킨', rosterShortName: '토도', category: '아시아쿼터', role: '투수', ability: 72, potential: 77, status: '제안' },
  { teamId: 'KT', name: '스기모트 고킨', rosterShortName: '스기모트', category: '아시아쿼터', role: '투수', ability: 69, potential: 73, status: '제안' },
  { teamId: '롯데', name: '교야머 마사여', rosterShortName: '교야머', category: '아시아쿼터', role: '투수', ability: 64, potential: 70, status: '제안' },
  { teamId: 'KIA', name: '제리도 데이르', rosterShortName: '데이르', category: '아시아쿼터', role: '타자', ability: 66, potential: 73, status: '제안' },
  { teamId: '두산', name: '다무로 이치라', rosterShortName: '다무로', category: '아시아쿼터', role: '투수', ability: 65, potential: 70, status: '제안' },
  { teamId: '키움', name: '가나쿠부 유트', rosterShortName: '유트', category: '아시아쿼터', role: '투수', ability: 80, potential: 84, status: '제안' },
];

// 스카우트 가능 외국인 후보 풀 (마스터 D4 + v4.60.6 명시 후보 포함)
export type ForeignScoutCandidate = VirtualForeignPoolItem;

export const FOREIGN_SCOUT_POOL: ForeignScoutCandidate[] = [
  {
    id: 'scout-woodford',
    name: '제이준 우드포도',
    nationality: '미국',
    previousLeagueClub: 'APB 피츠버그 스틸맨 · AAA 인디애나폴리스',
    category: '외국인',
    role: '투수',
    position: 'SP',
    throws: 'R',
    bats: 'R',
    age: 29,
    ability: 77,
    potential: 80,
    suggestedTotalUsd: 850000,
    suggestedSigningBonusUsd: 200000,
    suggestedSalaryUsd: 650000,
    scoutingNote: 'APB 통산 80+경기 등판 우완 선발 후보',
  },
  {
    id: 'scout-zimmermann',
    name: '브루즈 짐머멘',
    nationality: '미국',
    previousLeagueClub: 'APB 볼티모어 베이호크스 · AAA 노퍽 타이즈',
    category: '외국인',
    role: '투수',
    position: 'SP',
    throws: 'L',
    bats: 'L',
    age: 31,
    ability: 76,
    potential: 78,
    suggestedTotalUsd: 750000,
    suggestedSigningBonusUsd: 150000,
    suggestedSalaryUsd: 600000,
    scoutingNote: 'APB 선발 경험 갖춘 안정형 좌완 후보',
  },
];

const VIRTUAL_WESTERN_CLUBS = [
  'AAA 라스베이거스 에비에이터스 (새크라멘토 오크스 산하)',
  'AAA 새크라멘토 리버캣츠 (샌프란시스코 산하)',
  'APB 시카고 사우스사이더스 · AAA 샬럿',
  'AAA 엘패소 치와와스 (샌디에이고 산하)',
  'APB 콜로라도 서밋츠 · AAA 앨버커키',
  'AAA 타코마 레이니어스 (시애틀 산하)',
  'AAA 리하이밸리 아이언피그스 (필라델피아 산하)',
  'APB 마이애미 리프스 · AAA 잭슨빌',
  'AAA 오클라호마시티 코메츠 (LA 모나크스 산하)',
  'AAA 슈거랜드 스페이스 카우보이스 (휴스턴 산하)',
  'LMB 디아블로스 로호스 델 멕시코 (멕시코리그)',
  'AAA 그위넷 스트라이퍼스 (애틀랜타 산하)',
];
/** 아시아쿼터 후보 유형. 이름은 국적에 맞춰 매번 새로 짓는다 */
const VIRTUAL_ASIAN_PLAYERS = [
  { nat: '일본', club: 'JPB 사이타마 킹스 (2군)', role: '투수' as const, pos: 'SP' as const, note: '일본 독립/JPB 2군 출신 제구형 우완 (가상)' },
  { nat: '일본', club: 'JPB 요코하마 블루스타즈', role: '투수' as const, pos: 'RP' as const, note: '152km/h 스플리터 구사 필승조 우완 (가상)' },
  { nat: '대만', club: 'CPBL 중신 브라더스', role: '투수' as const, pos: 'SP' as const, note: '대만 대표팀 경력 좌완 선발 유망주 (가상)' },
  { nat: '대만', club: 'CPBL 푸방 가디언스', role: '타자' as const, pos: 'RF' as const, note: '컨택·주루 겸비 아시아쿼터 외야수 (가상)' },
  { nat: '호주', club: 'ABL 멜버른 에이시스', role: '투수' as const, pos: 'SP' as const, note: 'ABL 다승왕 출신 이닝이터 우완 (가상)' },
  { nat: '호주', club: 'ABL 시드니 블루삭스', role: '타자' as const, pos: 'LF' as const, note: '장타력과 강한 송구를 갖춘 호주 대표팀 외야수 (가상)' },
  { nat: '일본', club: 'JPB 간사이 바이슨스 (2군)', role: '타자' as const, pos: '3B' as const, note: '강한 어깨와 선구안 갖춘 코너 내야수 (가상)' },
  { nat: '대만', club: 'CPBL 퉁이 라이온즈', role: '투수' as const, pos: 'RP' as const, note: '날카로운 슬라이더를 구사하는 대만 우완 불펜 (가상)' },
];

const LIDOM_CLUBS = [
  'LIDOM 티그레스 델 리세이 (도미니카 윈터리그)',
  'LIDOM 아길라스 시바에냐스 (도미니카 윈터리그)',
  'LIDOM 레오네스 델 에스코히도 (도미니카 윈터리그)',
];
const LMB_CLUBS = ['멕시코시티', '몬테레이', '티후아나', '푸에블라', '유카탄'].map((c) => `LMB ${c} (멕시코리그)`);
const SCOUT_CLUBS_BY_NATIONALITY: Record<string, string[]> = {
  일본: JPB_CLUBS.map((c) => `JPB ${c} (2군)`),
  대만: ['CPBL 중신 브라더스', 'CPBL 퉁이 라이온즈', 'CPBL 푸방 가디언스'],
  호주: ['ABL 멜버른 에이시스', 'ABL 시드니 블루삭스'],
  도미니카: LIDOM_CLUBS,
  멕시코: LMB_CLUBS,
  푸에르토리코: LIDOM_CLUBS,
  파나마: LIDOM_CLUBS,
};
/** 파견지별 소속팀. 후보 id(scout-파견지-…)로 찾는다 */
const SCOUT_CLUBS_BY_REGION: Record<string, string[]> = {
  '멕시코 LMB': LMB_CLUBS,
  '베네수엘라 LVBP': ['카라카스', '발렌시아', '마라카이보', '바르키시메토'].map((c) => `LVBP ${c} (베네수엘라 윈터리그)`),
  '쿠바 CNS': ['아바나', '산티아고데쿠바', '피나르델리오', '마탄사스'].map((c) => `CNS ${c} (쿠바리그)`),
  '미국 독립리그': ['롱아일랜드', '랭커스터', '요크', '렉싱턴', '링컨'].map((c) => `미국 독립리그 ${c}`),
  '일본 독립리그': ['도쿠시마', '가가와', '군마', '이시카와', '에히메'].map((c) => `일본 독립리그 ${c}`),
};
const SCOUT_WESTERN_CLUBS = VIRTUAL_WESTERN_CLUBS.filter((c) => !c.startsWith('LMB'));

/** 스카우트 파견으로 발굴한 후보의 직전 소속팀. 같은 후보는 언제나 같은 팀이 나온다 */
export function getScoutedPreviousClub(candidateId: string, nationality = ''): string {
  const region = Object.keys(SCOUT_CLUBS_BY_REGION).find((k) => candidateId.includes(`scout-${k}-`));
  const clubs = region ? SCOUT_CLUBS_BY_REGION[region] : SCOUT_CLUBS_BY_NATIONALITY[nationality] ?? SCOUT_WESTERN_CLUBS;
  let hash = 0;
  for (const ch of candidateId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return clubs[hash % clubs.length];
}

/**
 * Generates deterministic virtual foreign & Asian-quarter scout candidates for signing/replacement.
 * - Assigns nationality-matched portraits with guaranteed zero duplication against usedPortraitUrls.
 */
export function generateVirtualForeignMarket(
  season: number,
  seed: number,
  usedPortraitUrls?: ReadonlySet<string>,
  usedPlayerNames?: ReadonlySet<string>
): ForeignScoutCandidate[] {
  const rng = new SeededRng(seed + season * 97 + 313);
  const asianNameRng = new SeededRng(seed * 31 + season * 1009 + 71);
  const results: ForeignScoutCandidate[] = [];
  const used = new Set<string>([...(usedPlayerNames ?? [])].map(normalizeForeignName));
  const usedPortraits = new Set<string>(usedPortraitUrls ?? []);

  // 7 regular foreign candidates (4 pitchers, 3 hitters) balanced across 미국·도미니카·베네수엘라·쿠바
  const regularTemplates: { role: '투수' | '타자'; pos: ForeignScoutCandidate['position']; nat: string; style: string }[] = [
    { role: '투수', pos: 'SP', nat: '미국', style: '최고 154km/h 파워피처 · 트리플A 선발' },
    { role: '투수', pos: 'SP', nat: '도미니카', style: '싱커·슬라이더 땅볼 유도형 이닝이터' },
    { role: '투수', pos: 'SP', nat: '베네수엘라', style: '안정된 커맨드와 체인지업 구사 좌완 선발' },
    { role: '투수', pos: 'SP', nat: '쿠바', style: 'APB 불펜/스윙맨 경력 하이업사이드 우완' },
    { role: '타자', pos: '1B', nat: '도미니카', style: '30홈런 잠재력의 장타 특화 1루 거포' },
    { role: '타자', pos: 'RF', nat: '쿠바', style: '강한 어깨와 중장거리 갭파워 겸비 코너 외야' },
    { role: '타자', pos: 'LF', nat: '미국', style: '높은 출루율과 20-20 가능 5툴형 외야수' },
  ];

  for (let i = 0; i < regularTemplates.length; i++) {
    const tpl = regularTemplates[i];
    const candId = `vfor-${season}-${seed % 1000}-${i + 1}`;
    const resolvedNat = diversifyLatinNationality(
      pickNationalityWithAvailablePortrait('외국인', usedPortraits, `${candId}::nat`, tpl.nat),
      `${candId}-${seed}`
    );
    const fullName = pickVirtualForeignName(resolvedNat, rng, used);
    const age = rng.int(25, 32);
    // 현실적 외국인 스카우트 능력치 분포: 85+ MVP급 대어는 초희소(~5%)로 제한하여 3명 올스타 외인 싹쓸이 방지
    const tierRoll = rng.next();
    const ability =
      tierRoll < 0.35
        ? rng.int(72, 76)
        : tierRoll < 0.78
        ? rng.int(77, 81)
        : tierRoll < 0.945
        ? rng.int(82, 84)
        : tierRoll < 0.99
        ? rng.int(85, 86)
        : 87;
    const potential = Math.min(89, ability + rng.int(0, 3));
    const totalUsd = Math.round((550_000 + Math.max(0, ability - 72) * 52_000 + rng.int(0, 70_000)) / 50_000) * 50_000;
    const boundedTotal = Math.max(500_000, Math.min(1_000_000, totalUsd)); // KBO 신규 외국인 상한 $1,000,000 준수
    const bonusUsd = Math.round((boundedTotal * 0.25) / 50_000) * 50_000;
    const salaryUsd = boundedTotal - bonusUsd;
    const prevClub = VIRTUAL_WESTERN_CLUBS[(i * 2 + rng.int(0, VIRTUAL_WESTERN_CLUBS.length - 1)) % VIRTUAL_WESTERN_CLUBS.length];

    const overseasLeagueTier: ForeignScoutCandidate['overseasLeagueTier'] =
      ability >= 85 ? 'MLB_REG' : ability >= 81 ? 'MLB_40MAN' : ability >= 77 ? 'AAA' : 'INDY';
    const signingDifficulty: ForeignScoutCandidate['signingDifficulty'] =
      ability >= 85 ? '매우높음' : ability >= 81 ? '높음' : ability >= 77 ? '보통' : '낮음';
    const adaptationRisk: ForeignScoutCandidate['adaptationRisk'] =
      tpl.role === '투수' && age <= 27 ? '보통' : ability >= 83 ? '안정' : rng.next() < 0.28 ? '고위험' : '보통';
    const competingClubInterest = Math.min(95, Math.max(25, Math.round((ability - 70) * 4.5 + rng.int(-8, 12))));
    const portraitUrl = allocateUniqueVirtualForeignPortraitUrl(
      resolvedNat,
      '외국인',
      usedPortraits,
      `${candId}::${fullName}`
    );

    const regNote = `[가상 외국인 · ${resolvedNat} · 영입난이도:${signingDifficulty}] ${tpl.style}`;
    const regHand = resolveForeignCandidateHandedness({
      id: candId,
      name: fullName,
      role: tpl.role,
      position: tpl.pos,
      scoutingNote: regNote,
    });

    results.push({
      id: candId,
      name: fullName,
      nationality: resolvedNat,
      previousLeagueClub: prevClub,
      overseasLeagueTier,
      overseasCareerSummary:
        overseasLeagueTier === 'MLB_REG'
          ? `APB 빅리그 실전 경력 보유 (${prevClub})`
          : overseasLeagueTier === 'MLB_40MAN'
          ? `APB 40인 로스터 · AAA 주축 (${prevClub})`
          : `AAA 마이너리그 상위 레벨 (${prevClub})`,
      signingDifficulty,
      adaptationRisk,
      competingClubInterest,
      category: '외국인',
      role: tpl.role,
      position: tpl.pos,
      throws: regHand.throws,
      bats: regHand.bats,
      age,
      ability,
      potential,
      suggestedTotalUsd: boundedTotal,
      suggestedSigningBonusUsd: bonusUsd,
      suggestedSalaryUsd: salaryUsd,
      scoutingNote: regNote,
      isVirtual: true,
      portraitUrl,
    });
  }

  // 3 Asian-quarter candidates (<= $200,000 cap) — 일본·대만·호주 균형 배정 및 이미지 중복 차단
  const shuffledAsian = rng.shuffle(VIRTUAL_ASIAN_PLAYERS);
  const pickedAsian: typeof VIRTUAL_ASIAN_PLAYERS = [];
  const preferredAsianNats = ['일본', '대만', '호주'];
  for (const nat of preferredAsianNats) {
    const found = shuffledAsian.find((ap) => ap.nat === nat && !pickedAsian.includes(ap));
    if (found) pickedAsian.push(found);
  }
  for (const ap of shuffledAsian) {
    if (pickedAsian.length >= 3) break;
    if (!pickedAsian.includes(ap)) pickedAsian.push(ap);
  }
  pickedAsian.forEach((ap, idx) => {
    const candId = `vasia-${season}-${seed % 1000}-${idx + 1}`;
    const asianName = pickVirtualForeignName(ap.nat, asianNameRng, used);
    // 현실적 아시아쿼터($200k 상한) 능력치 분포: 67~77 (골든글러브급 80+ 미등장, 로테이션 후순위/필승조/준주전 중심)
    const asiaRoll = rng.next();
    const ability =
      asiaRoll < 0.55
        ? rng.int(67, 71)
        : asiaRoll < 0.9
        ? rng.int(72, 74)
        : rng.int(75, 77);
    const potential = Math.min(80, ability + rng.int(1, 4));
    const totalUsd = Math.min(200_000, Math.max(100_000, Math.round((100_000 + Math.max(0, ability - 67) * 10_000) / 10_000) * 10_000));
    const overseasLeagueTier: ForeignScoutCandidate['overseasLeagueTier'] =
      ap.nat === '일본' ? 'NPB' : ap.nat === '대만' ? 'CPBL' : 'INDY';
    const portraitUrl = allocateUniqueVirtualForeignPortraitUrl(
      ap.nat,
      '아시아쿼터',
      usedPortraits,
      `${candId}::${asianName}`
    );
    const asiaNote = `[가상 아시아쿼터 · ${ap.nat}] ${ap.note}`;
    const asiaHand = resolveForeignCandidateHandedness({
      id: candId,
      name: asianName,
      role: ap.role,
      position: ap.pos,
      scoutingNote: asiaNote,
    });
    results.push({
      id: candId,
      name: asianName,
      nationality: ap.nat,
      previousLeagueClub: ap.club,
      overseasLeagueTier,
      overseasCareerSummary: `${overseasLeagueTier} 아시아 프로리그 경력 (${ap.club})`,
      signingDifficulty: ability >= 75 ? '높음' : '보통',
      adaptationRisk: '안정',
      competingClubInterest: Math.min(80, 30 + Math.max(0, ability - 66) * 4),
      category: '아시아쿼터',
      role: ap.role,
      position: ap.pos,
      throws: asiaHand.throws,
      bats: asiaHand.bats,
      age: rng.int(23, 29),
      ability,
      potential,
      suggestedTotalUsd: totalUsd,
      suggestedSigningBonusUsd: 0,
      suggestedSalaryUsd: totalUsd,
      scoutingNote: asiaNote,
      isVirtual: true,
      portraitUrl,
    });
  });

  return results;
}

export const MLB_CLUBS: string[] = [...APB_CLUBS];

export const NPB_CLUBS: string[] = [...JPB_CLUBS];

export interface FuturesTeamMeta {
  teamId: TeamId | '상무' | '울산';
  division: '북부리그' | '남부리그';
  officialName: string;
  homeCity: string;
  stadium: string;
  parentTeamId?: TeamId;
  badgeCode: string;
  badgeColor: string;
}

export const FUTURES_TEAMS_META: Record<TeamId | '상무' | '울산', FuturesTeamMeta> = {
  // 북부리그 (6팀: 상무, 한화, 고양, LG, 두산, SSG)
  상무: {
    teamId: '상무',
    division: '북부리그',
    officialName: '상무 피닉스',
    homeCity: '문경',
    stadium: '문경 상무야구장',
    badgeCode: '상무',
    badgeColor: '#1B365D',
  },
  한화: {
    teamId: '한화',
    division: '북부리그',
    officialName: '한화 이글스',
    homeCity: '서산',
    stadium: '서산 전용연습구장',
    parentTeamId: '한화',
    badgeCode: 'HH',
    badgeColor: '#F37321',
  },
  키움: {
    teamId: '키움',
    division: '북부리그',
    officialName: '고양 히어로즈',
    homeCity: '고양',
    stadium: '고양 국가대표야구훈련장',
    parentTeamId: '키움',
    badgeCode: 'GY',
    badgeColor: '#570514',
  },
  LG: {
    teamId: 'LG',
    division: '북부리그',
    officialName: 'LG 트윈스',
    homeCity: '이천',
    stadium: '이천 LG챔피언스파크',
    parentTeamId: 'LG',
    badgeCode: 'LG',
    badgeColor: '#C30452',
  },
  두산: {
    teamId: '두산',
    division: '북부리그',
    officialName: '두산 베어스',
    homeCity: '이천',
    stadium: '이천 베어스파크',
    parentTeamId: '두산',
    badgeCode: 'OB',
    badgeColor: '#131230',
  },
  SSG: {
    teamId: 'SSG',
    division: '북부리그',
    officialName: 'SSG 랜더스',
    homeCity: '강화',
    stadium: '강화 SSG퓨처스필드',
    parentTeamId: 'SSG',
    badgeCode: 'SK',
    badgeColor: '#CE0E2D',
  },
  // 남부리그 (6팀: 울산, 롯데, NC, KT, KIA, 삼성)
  울산: {
    teamId: '울산',
    division: '남부리그',
    officialName: '울산 웨일즈',
    homeCity: '울산',
    stadium: '울산 문수야구장',
    badgeCode: '울산',
    badgeColor: '#B91C1C',
  },
  롯데: {
    teamId: '롯데',
    division: '남부리그',
    officialName: '롯데 자이언츠',
    homeCity: '상동',
    stadium: '김해 상동야구장',
    parentTeamId: '롯데',
    badgeCode: 'LT',
    badgeColor: '#041E42',
  },
  NC: {
    teamId: 'NC',
    division: '남부리그',
    officialName: 'NC 다이노스',
    homeCity: '마산',
    stadium: '창원 마산야구장',
    parentTeamId: 'NC',
    badgeCode: 'NC',
    badgeColor: '#1D467D',
  },
  KT: {
    teamId: 'KT',
    division: '남부리그',
    officialName: 'KT 위즈',
    homeCity: '익산',
    stadium: '익산 국가대표야구훈련장',
    parentTeamId: 'KT',
    badgeCode: 'KT',
    badgeColor: '#111111',
  },
  KIA: {
    teamId: 'KIA',
    division: '남부리그',
    officialName: 'KIA 타이거즈',
    homeCity: '함평',
    stadium: '함평 기아챌린저스필드',
    parentTeamId: 'KIA',
    badgeCode: 'HT',
    badgeColor: '#EA0029',
  },
  삼성: {
    teamId: '삼성',
    division: '남부리그',
    officialName: '삼성 라이온즈',
    homeCity: '경산',
    stadium: '경산 볼파크',
    parentTeamId: '삼성',
    badgeCode: 'SS',
    badgeColor: '#074CA1',
  },
  신생: {
    teamId: '신생',
    division: '남부리그',
    officialName: '신생 구단 2군',
    homeCity: '성남',
    stadium: '신생 구단 2군 훈련장',
    parentTeamId: '신생',
    badgeCode: 'EX',
    badgeColor: '#0EA5E9',
  },
};

export const FUTURES_NORTH_TEAMS: (TeamId | '상무' | '울산')[] = [
  '상무',
  '한화',
  '키움',
  'LG',
  '두산',
  'SSG',
];

export const FUTURES_SOUTH_TEAMS: (TeamId | '상무' | '울산')[] = [
  '울산',
  '롯데',
  'NC',
  'KT',
  'KIA',
  '삼성',
];

export const FUTURES_TEAM_IDS: (TeamId | '상무' | '울산')[] = [
  ...FUTURES_NORTH_TEAMS,
  ...FUTURES_SOUTH_TEAMS,
];

// Approximate stadium coordinates (lat, lng) for realistic KBO home/away travel distance (km)
export const TEAM_COORDS: Record<TeamId, [number, number]> = {
  LG: [37.5122, 127.0719], // 잠실
  두산: [37.5122, 127.0719], // 잠실
  키움: [37.4982, 126.8671], // 고척
  SSG: [37.437, 126.6933], // 문학
  KT: [37.2997, 127.0097], // 수원
  한화: [36.3171, 127.4292], // 대전
  KIA: [35.1682, 126.8891], // 광주
  삼성: [35.8411, 128.6815], // 대구
  NC: [35.2225, 128.5823], // 창원
  롯데: [35.194, 129.0615], // 부산 사직
  신생: [37.4201, 127.1265], // 창단 연고지 좌표 (syncExpansionClubIdentity에서 자동 갱신)
};

export function computeTravelDistanceKm(fromHome: TeamId, toHome: TeamId): number {
  if (fromHome === toHome) return 0;
  const [lat1, lon1] = TEAM_COORDS[fromHome] ?? [36.5, 127.5];
  const [lat2, lon2] = TEAM_COORDS[toHome] ?? [36.5, 127.5];
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  const straightKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Highway distance factor (~1.22x straight line in Korea)
  return Math.round(straightKm * 1.22);
}
