import { ClubUniformEdition, Player, PlayerTeamHistoryEntry, RookieBonusRankEntry, TeamId } from '../types/kbo';

export interface RealPlayerClubProfile {
  /** 매칭 대상 선수명 */
  name: string;
  /** 로스터 축약명·별칭 (예: (실명 삭제), (실명 삭제), (실명 삭제)) */
  aliases?: string[];
  /** 원클럽맨 여부 (해외 진출 후 친정 복귀 포함, 타 KBO 구단 소속 이력이 없는 경우 true) */
  isOneClubMan: boolean;
  /** KBO 현 소속 구단 누적 시즌 수(2026 기준) */
  clubTenure2026: number;
  /** 프랜차이즈 상징 가중치 (실제 구단 간판/레전드 보정: 0..25) */
  franchiseIconBonus: number;
  /** 역대 소속 구단 순서대로 */
  history: PlayerTeamHistoryEntry[];
  /** 동명이인 구분용 현재 소속팀 힌트 (선택) */
  expectedTeamId?: TeamId;
}

/**
 * 실제 KBO 공식 이력 기반 프랜차이즈 스타 · 원클럽맨 · 역대 소속 구단 마스터 테이블
 * - 원클럽맨: KBO 타 구단 이적 이력이 없는 선수 (MLB 진출 후 원소속 복귀는 원클럽맨 유지)
 * - FA/트레이드 이적생: 실제 전 소속 구단 순서를 모두 표기하고 원클럽맨 false 처리
 */
export const REAL_KBO_CAREER_HISTORIES: RealPlayerClubProfile[] = [
];

export function findRealPlayerClubProfile(
  playerName: string,
  teamId?: TeamId,
  playerHint?: {
    id?: string;
    age?: number;
    serviceYears?: number;
    originType?: string;
    draftYear?: number;
  }
): RealPlayerClubProfile | undefined {
  if (playerHint) {
    if (playerHint.originType === 'virtual') return undefined;
    const pid = playerHint.id ?? '';
    if (
      ((pid.startsWith('D2027-') || (playerHint.draftYear !== undefined && playerHint.draftYear >= 2027)) &&
        playerName !== '__removed_real_name__') ||
      pid.includes('-신인-') ||
      pid.startsWith('draft-')
    ) {
      return undefined;
    }
  }
  const matchesName = (entry: RealPlayerClubProfile) =>
    entry.name === playerName || Boolean(entry.aliases?.includes(playerName));
  const isAgeCompatible = (entry: RealPlayerClubProfile) => {
    if (!playerHint || typeof playerHint.age !== 'number') return true;
    // 최근 이적한 베테랑(clubTenure2026=1~3이지만 통산 경력 10~20년, 예: (실명 삭제))의 이력이 젊은 동명이인에 오매칭되는 것을 원천 차단
    const firstSeason =
      entry.history.length > 0
        ? Math.min(...entry.history.map((h) => h.fromSeason))
        : 2026 - Math.max(0, entry.clubTenure2026 - 1);
    const careerSpan = Math.max(entry.clubTenure2026, 2026 - firstSeason + 1);
    if (careerSpan >= 4 && playerHint.age - careerSpan < 17) {
      return false;
    }
    return true;
  };
  const exactTeamMatch = REAL_KBO_CAREER_HISTORIES.find(
    (entry) => matchesName(entry) && isAgeCompatible(entry) && (!entry.expectedTeamId || entry.expectedTeamId === teamId)
  );
  if (exactTeamMatch) return exactTeamMatch;
  return REAL_KBO_CAREER_HISTORIES.find((entry) => matchesName(entry) && isAgeCompatible(entry));
}

/**
 * 구단별 2025 시즌 종료 기준 누적 KBO 한국시리즈 우승 횟수 및 마지막 우승 연도
 * (실제 KBO 공식 기록 기반 — 한국시리즈 우승 트로피 V-카운트 및 장기 무관 탈출·창단 첫 우승 업적용)
 */
export const CLUB_CHAMPIONSHIP_BASELINE_2025: Record<
  TeamId,
  { titlesBefore2026: number; lastTitleYear: number | null; foundingYear: number }
> = {
  KIA: { titlesBefore2026: 12, lastTitleYear: 2024, foundingYear: 1982 },
  삼성: { titlesBefore2026: 8, lastTitleYear: 2014, foundingYear: 1982 },
  두산: { titlesBefore2026: 6, lastTitleYear: 2019, foundingYear: 1982 },
  SSG: { titlesBefore2026: 5, lastTitleYear: 2022, foundingYear: 2000 },
  LG: { titlesBefore2026: 4, lastTitleYear: 2025, foundingYear: 1982 },
  롯데: { titlesBefore2026: 2, lastTitleYear: 1992, foundingYear: 1982 },
  한화: { titlesBefore2026: 1, lastTitleYear: 1999, foundingYear: 1986 },
  NC: { titlesBefore2026: 1, lastTitleYear: 2020, foundingYear: 2011 },
  KT: { titlesBefore2026: 1, lastTitleYear: 2021, foundingYear: 2013 },
  키움: { titlesBefore2026: 0, lastTitleYear: null, foundingYear: 2008 },
  신생: { titlesBefore2026: 0, lastTitleYear: null, foundingYear: 2027 },
};

/**
 * 구단별 UI 동적 테마 팔레트 (라이트/다크 모드 모두 WCAG AA 대비 충족)
 * - KT(블랙/레드), 두산(네이비/레드), 롯데(네이비/레드) 등 어두운 메인 컬러 구단은
 *   다크 모드에서 가시성이 높은 공식 서브/액센트 컬러를 accentDark로 지정
 */
export interface TeamUiThemeTokens {
  teamId: TeamId;
  /** 라이트 모드 메인 포인트 컬러 */
  primaryLight: string;
  /** 다크 모드 메인 포인트 컬러 (명도/채도 보정) */
  primaryDark: string;
  /** 보조 포인트 컬러 */
  secondary: string;
  /** 버튼/배지 위 텍스트 컬러 */
  onPrimary: string;
  /** 다크 모드 버튼/배지 위 텍스트 컬러 (없으면 onPrimary) */
  onPrimaryDark?: string;
  /** 연한 강조 배경 (RGB triplet) */
  rgbLight: string;
  rgbDark: string;
  /** 헤더 상단 그라데이션 시작~끝 */
  bannerFrom: string;
  bannerTo: string;
}

export const TEAM_UI_THEMES: Record<TeamId, TeamUiThemeTokens> = {
  LG: {
    teamId: 'LG',
    primaryLight: '#8E1B2E',
    primaryDark: '#E3C9A8',
    secondary: '#151515',
    onPrimary: '#FFFFFF',
    rgbLight: '142, 27, 46',
    rgbDark: '227, 201, 168',
    bannerFrom: '#8E1B2E',
    bannerTo: '#151515',
  },
  한화: {
    teamId: '한화',
    primaryLight: '#F26A1B',
    primaryDark: '#FFB067',
    secondary: '#1F1A17',
    onPrimary: '#FFFFFF',
    rgbLight: '242, 106, 27',
    rgbDark: '255, 176, 103',
    bannerFrom: '#F26A1B',
    bannerTo: '#1F1A17',
  },
  SSG: {
    teamId: 'SSG',
    primaryLight: '#C8102E',
    primaryDark: '#F2C14E',
    secondary: '#13254D',
    onPrimary: '#FFFFFF',
    rgbLight: '200, 16, 46',
    rgbDark: '242, 193, 78',
    bannerFrom: '#C8102E',
    bannerTo: '#13254D',
  },
  삼성: {
    teamId: '삼성',
    primaryLight: '#1C4FA8',
    primaryDark: '#9CC1FF',
    secondary: '#0B2350',
    onPrimary: '#FFFFFF',
    rgbLight: '28, 79, 168',
    rgbDark: '156, 193, 255',
    bannerFrom: '#1C4FA8',
    bannerTo: '#0B2350',
  },
  NC: {
    teamId: 'NC',
    primaryLight: '#13254D',
    primaryDark: '#C9A86A',
    secondary: '#0A1430',
    onPrimary: '#FFFFFF',
    rgbLight: '19, 37, 77',
    rgbDark: '201, 168, 106',
    bannerFrom: '#13254D',
    bannerTo: '#0A1430',
  },
  KT: {
    teamId: 'KT',
    primaryLight: '#1A1A1A',
    primaryDark: '#7B4FC9',
    secondary: '#0D0D0D',
    onPrimary: '#FFFFFF',
    rgbLight: '26, 26, 26',
    rgbDark: '123, 79, 201',
    bannerFrom: '#1A1A1A',
    bannerTo: '#0D0D0D',
  },
  롯데: {
    teamId: '롯데',
    primaryLight: '#13254D',
    primaryDark: '#C8102E',
    secondary: '#0A1430',
    onPrimary: '#FFFFFF',
    rgbLight: '19, 37, 77',
    rgbDark: '200, 16, 46',
    bannerFrom: '#13254D',
    bannerTo: '#0A1430',
  },
  KIA: {
    teamId: 'KIA',
    primaryLight: '#C8102E',
    primaryDark: '#F2F2F2',
    secondary: '#111111',
    onPrimary: '#FFFFFF',
    rgbLight: '200, 16, 46',
    rgbDark: '242, 242, 242',
    bannerFrom: '#C8102E',
    bannerTo: '#111111',
  },
  두산: {
    teamId: '두산',
    primaryLight: '#16244A',
    primaryDark: '#C8102E',
    secondary: '#0B1226',
    onPrimary: '#FFFFFF',
    rgbLight: '22, 36, 74',
    rgbDark: '200, 16, 46',
    bannerFrom: '#16244A',
    bannerTo: '#0B1226',
  },
  키움: {
    teamId: '키움',
    primaryLight: '#7A1F33',
    primaryDark: '#D9B38C',
    secondary: '#3E0E1A',
    onPrimary: '#FFFFFF',
    rgbLight: '122, 31, 51',
    rgbDark: '217, 179, 140',
    bannerFrom: '#7A1F33',
    bannerTo: '#3E0E1A',
  },
  신생: {
    teamId: '신생',
    primaryLight: '#0EA5E9',
    primaryDark: '#38BDF8',
    secondary: '#0F172A',
    onPrimary: '#FFFFFF',
    rgbLight: '14, 165, 233',
    rgbDark: '56, 189, 248',
    bannerFrom: '#0EA5E9',
    bannerTo: '#0F172A',
  },
};

export interface RealKboClubUniformSpec {
  kitSupplier: string;
  homeTheme: string;
  awayTheme: string;
  altTheme: string;
  homePattern: ClubUniformEdition['pattern'];
  awayPattern: ClubUniformEdition['pattern'];
  altPattern: ClubUniformEdition['pattern'];
  homeBodyHex: string;
  awayBodyHex: string;
  altBodyHex: string;
  homeTrimHex: string;
  homeStripeHex: string;
  awayTrimHex: string;
  altTrimHex: string;
  homeWordmark: string;
  awayWordmark: string;
  altWordmark: string;
  iconicNumber: string;
  seasonSeriesNames: string[];
}

/**
 * 현실 2025~2026 KBO 10개 구단 공식 홈·원정·얼트 유니폼 마스터 사양
 */
export const REAL_KBO_UNIFORM_SPECS: Record<TeamId, RealKboClubUniformSpec> = {
  LG: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '듀오스 화이트 홈',
    awayTheme: '듀오스 컬러 원정',
    altTheme: '듀오스 스페셜 얼트',
    homePattern: 'pinstripe',
    awayPattern: 'classic',
    altPattern: 'classic',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#791727',
    altBodyHex: '#151515',
    homeTrimHex: '#8E1B2E',
    homeStripeHex: '#151515',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#E3C9A8',
    homeWordmark: 'DUOS',
    awayWordmark: 'SEOUL',
    altWordmark: 'DUOS',
    iconicNumber: '17',
    seasonSeriesNames: ['듀오스 클래식','듀오스 시티 에디션','듀오스 헤리티지'],
  },
  한화: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '호크스 화이트 홈',
    awayTheme: '호크스 컬러 원정',
    altTheme: '호크스 스페셜 얼트',
    homePattern: 'classic',
    awayPattern: 'raglan',
    altPattern: 'modern-stripe',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#CE5A17',
    altBodyHex: '#1F1A17',
    homeTrimHex: '#F26A1B',
    homeStripeHex: '#1F1A17',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#FFB067',
    homeWordmark: 'HAWKS',
    awayWordmark: 'DAEJEON',
    altWordmark: 'HAWKS',
    iconicNumber: '99',
    seasonSeriesNames: ['호크스 클래식','호크스 시티 에디션','호크스 헤리티지'],
  },
  SSG: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '익스플로러스 화이트 홈',
    awayTheme: '익스플로러스 컬러 원정',
    altTheme: '익스플로러스 스페셜 얼트',
    homePattern: 'classic',
    awayPattern: 'modern-stripe',
    altPattern: 'classic',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#AA0E27',
    altBodyHex: '#13254D',
    homeTrimHex: '#C8102E',
    homeStripeHex: '#13254D',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#F2C14E',
    homeWordmark: 'EXPLORERS',
    awayWordmark: 'INCHEON',
    altWordmark: 'EXPLORERS',
    iconicNumber: '14',
    seasonSeriesNames: ['익스플로러스 클래식','익스플로러스 시티 에디션','익스플로러스 헤리티지'],
  },
  삼성: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '레오스 화이트 홈',
    awayTheme: '레오스 컬러 원정',
    altTheme: '레오스 스페셜 얼트',
    homePattern: 'pinstripe',
    awayPattern: 'classic',
    altPattern: 'v-collar',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#18438F',
    altBodyHex: '#0B2350',
    homeTrimHex: '#1C4FA8',
    homeStripeHex: '#0B2350',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#9CC1FF',
    homeWordmark: 'LEOS',
    awayWordmark: 'DAEGU',
    altWordmark: 'LEOS',
    iconicNumber: '18',
    seasonSeriesNames: ['레오스 클래식','레오스 시티 에디션','레오스 헤리티지'],
  },
  NC: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '랩터스 화이트 홈',
    awayTheme: '랩터스 컬러 원정',
    altTheme: '랩터스 스페셜 얼트',
    homePattern: 'pinstripe',
    awayPattern: 'v-collar',
    altPattern: 'modern-stripe',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#101F41',
    altBodyHex: '#0A1430',
    homeTrimHex: '#13254D',
    homeStripeHex: '#0A1430',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#C9A86A',
    homeWordmark: 'RAPTORS',
    awayWordmark: 'CHANGWON',
    altWordmark: 'RAPTORS',
    iconicNumber: '37',
    seasonSeriesNames: ['랩터스 클래식','랩터스 시티 에디션','랩터스 헤리티지'],
  },
  KT: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '소서러스 화이트 홈',
    awayTheme: '소서러스 컬러 원정',
    altTheme: '소서러스 스페셜 얼트',
    homePattern: 'classic',
    awayPattern: 'modern-stripe',
    altPattern: 'raglan',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#161616',
    altBodyHex: '#0D0D0D',
    homeTrimHex: '#1A1A1A',
    homeStripeHex: '#0D0D0D',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#7B4FC9',
    homeWordmark: 'SORCERERS',
    awayWordmark: 'SUWON',
    altWordmark: 'SORCERERS',
    iconicNumber: '1',
    seasonSeriesNames: ['소서러스 클래식','소서러스 시티 에디션','소서러스 헤리티지'],
  },
  롯데: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '타이탄즈 화이트 홈',
    awayTheme: '타이탄즈 컬러 원정',
    altTheme: '타이탄즈 스페셜 얼트',
    homePattern: 'pinstripe',
    awayPattern: 'classic',
    altPattern: 'raglan',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#101F41',
    altBodyHex: '#0A1430',
    homeTrimHex: '#13254D',
    homeStripeHex: '#0A1430',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#C8102E',
    homeWordmark: 'TITANS',
    awayWordmark: 'BUSAN',
    altWordmark: 'TITANS',
    iconicNumber: '10',
    seasonSeriesNames: ['타이탄즈 클래식','타이탄즈 시티 에디션','타이탄즈 헤리티지'],
  },
  KIA: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '팬서스 화이트 홈',
    awayTheme: '팬서스 컬러 원정',
    altTheme: '팬서스 스페셜 얼트',
    homePattern: 'classic',
    awayPattern: 'classic',
    altPattern: 'modern-stripe',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#AA0E27',
    altBodyHex: '#111111',
    homeTrimHex: '#C8102E',
    homeStripeHex: '#111111',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#F2F2F2',
    homeWordmark: 'PANTHERS',
    awayWordmark: 'GWANGJU',
    altWordmark: 'PANTHERS',
    iconicNumber: '5',
    seasonSeriesNames: ['팬서스 클래식','팬서스 시티 에디션','팬서스 헤리티지'],
  },
  두산: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '그리즐리스 화이트 홈',
    awayTheme: '그리즐리스 컬러 원정',
    altTheme: '그리즐리스 스페셜 얼트',
    homePattern: 'pinstripe',
    awayPattern: 'raglan',
    altPattern: 'v-collar',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#131F3F',
    altBodyHex: '#0B1226',
    homeTrimHex: '#16244A',
    homeStripeHex: '#0B1226',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#C8102E',
    homeWordmark: 'GRIZZLIES',
    awayWordmark: 'SEOUL',
    altWordmark: 'GRIZZLIES',
    iconicNumber: '25',
    seasonSeriesNames: ['그리즐리스 클래식','그리즐리스 시티 에디션','그리즐리스 헤리티지'],
  },
  키움: {
    kitSupplier: '구단 자체 제작',
    homeTheme: '가디언즈 화이트 홈',
    awayTheme: '가디언즈 컬러 원정',
    altTheme: '가디언즈 스페셜 얼트',
    homePattern: 'classic',
    awayPattern: 'classic',
    altPattern: 'v-collar',
    homeBodyHex: '#FFFFFF',
    awayBodyHex: '#681A2B',
    altBodyHex: '#3E0E1A',
    homeTrimHex: '#7A1F33',
    homeStripeHex: '#3E0E1A',
    awayTrimHex: '#F8FAFC',
    altTrimHex: '#D9B38C',
    homeWordmark: 'GUARDIANS',
    awayWordmark: 'SEOUL',
    altWordmark: 'GUARDIANS',
    iconicNumber: '51',
    seasonSeriesNames: ['가디언즈 클래식','가디언즈 시티 에디션','가디언즈 헤리티지'],
  },
  신생: {
    kitSupplier: 'CUSTOM',
    homeTheme: '창단 클래식 화이트 홈',
    awayTheme: '창단 시그니처 어웨이',
    altTheme: '창단 스페셜 에디션',
    homePattern: 'classic',
    awayPattern: 'classic',
    altPattern: 'v-collar',
    homeBodyHex: '#F8FAFC',
    awayBodyHex: '#0F172A',
    altBodyHex: '#0EA5E9',
    homeTrimHex: '#0EA5E9',
    homeStripeHex: '#0EA5E9',
    awayTrimHex: '#F59E0B',
    altTrimHex: '#FFFFFF',
    homeWordmark: 'EXPANSION',
    awayWordmark: 'KBO 11TH',
    altWordmark: '2027',
    iconicNumber: '27',
    seasonSeriesNames: ['창단 오리지널 클래식', '제11구단 시그니처 프로', '2027 창단 스페셜 에디션'],
  },
};

export function buildAnnualClubUniform(
  teamId: TeamId,
  season: number,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string
): ClubUniformEdition {
  const spec = REAL_KBO_UNIFORM_SPECS[teamId];
  const seriesName = spec.seasonSeriesNames[season % spec.seasonSeriesNames.length];
  const merchBoostPct = 4 + ((season * 3 + teamId.charCodeAt(0)) % 6); // +4% ~ +9%
  return {
    season,
    teamId,
    editionName: `${season} ${seriesName}`,
    homeTheme: spec.homeTheme,
    awayTheme: spec.awayTheme,
    altTheme: spec.altTheme,
    pattern: spec.homePattern,
    primaryHex: spec.homeTrimHex || primaryHex,
    secondaryHex: spec.awayBodyHex || secondaryHex,
    accentHex: spec.awayTrimHex || accentHex,
    releasedDate: `${season}-02-15`,
    merchBoostPct,
    headline: `${season} 시즌 공식 유니폼 '${seriesName}' (${spec.kitSupplier}) 공개 (상품 매출 +${merchBoostPct}%)`,
    kitSupplier: spec.kitSupplier,
    homeWordmark: spec.homeWordmark,
    awayWordmark: spec.awayWordmark,
    altWordmark: spec.altWordmark,
    homeBodyHex: spec.homeBodyHex,
    awayBodyHex: spec.awayBodyHex,
    altBodyHex: spec.altBodyHex,
    homePattern: spec.homePattern,
    awayPattern: spec.awayPattern,
    altPattern: spec.altPattern,
    homeStripeHex: spec.homeStripeHex,
    homeTrimHex: spec.homeTrimHex,
    awayTrimHex: spec.awayTrimHex,
    altTrimHex: spec.altTrimHex,
    iconicNumber: spec.iconicNumber,
  };
}

/**
 * 2026 신인 계약금 TOP 10 기준 데이터 (신규 시즌 드래프트 완료 시 매 시즌 자동 갱신)
 */
export const BASELINE_2026_ROOKIE_BONUS_TOP10: RookieBonusRankEntry[] = [];

/**
 * 2027 신인 계약금 TOP 10 기준표
 * - 가상 리그 전환(2026-12-18): 실제 발표 자료는 기본 게임에 포함하지 않음 (빈 표)
 * - 비어 있으면 buildBaseline2027RookieBonusTop10() 이 2027 신인(가상)의 계약금으로 순위를 만듭니다.
 */
export const BASELINE_2027_ROOKIE_BONUS_TOP10: RookieBonusRankEntry[] = [];

/** 2027 신인 계약금 TOP 10 (기준표가 비어 있으면 현재 세이브의 2027 신인 계약 정보로 산출) */
export function buildBaseline2027RookieBonusTop10(players: Record<string, Player>): RookieBonusRankEntry[] {
  if (BASELINE_2027_ROOKIE_BONUS_TOP10.length > 0) return BASELINE_2027_ROOKIE_BONUS_TOP10.map((e) => ({ ...e }));
  return Object.values(players)
    .filter((p) => p.rookieInfo && (p.draftYear === 2027 || p.acquisitionInfo?.draftYear === 2027))
    .sort(
      (a, b) =>
        b.rookieInfo!.signingBonusBillion - a.rookieInfo!.signingBonusBillion ||
        a.rookieInfo!.round - b.rookieInfo!.round ||
        a.rookieInfo!.draftId - b.rookieInfo!.draftId
    )
    .slice(0, 10)
    .map((p, i) => ({
      rank: i + 1,
      season: 2027,
      playerName: p.name,
      teamId: p.teamId,
      pickNotation: p.rookieInfo!.pickNotation,
      position: p.position,
      school: p.rookieInfo!.school,
      signingBonusBillion: p.rookieInfo!.signingBonusBillion,
      ability: p.ability,
      potential: p.potential,
    }));
}

/**
 * 2027 신인 드래프트 공식 확인 개별 계약금 (억 원 · 고유 ID 기준)
 */
export const VERIFIED_2027_ROOKIE_BONUSES_BY_ID: Record<string, number> = {} as Record<string, number>;

/**
 * 실제 KBO/MLB 한국인 해외파 병역 상태 기본값 (2026 기준)
 */
export const REAL_OVERSEAS_MILITARY_STATUS: Record<
  string,
  { status: '미필' | '군필' | '면제' | '복무중'; note: string }
> = {} as Record<
  string,
  { status: '미필' | '군필' | '면제' | '복무중'; note: string }
>;
