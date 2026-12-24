import { KBO_TEAMS, normalizeChampionHistory } from '../data/kboTeams';
import { isTeamNameCustomized } from '../utils/customTeamNameRegistry';
import { CLUB_CHAMPIONSHIP_BASELINE_2025 } from '../data/realKboHistories';
import { CareerSave, ChampionEventState, ChampionRecord, TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { getCustomAwardIcon } from '../utils/customAwardIconRegistry';
import {
  buildDefaultExpansionLogoDataUrl,
  getActiveExpansionProfile,
} from '../utils/expansionClubRegistry';
import { getClubTitleCount } from './leagueLifeEngine';

/** KPB 공식 우승 트로피 PNG */
export const OFFICIAL_KS_TROPHY_ASSET_PATH = '/logos/kbo_korean_series_trophy.png?v=3';

const TEAM_DEFAULT_STADIUM_IMAGES: Record<TeamId, string> = {
  LG: '/stadiums/lg/existing.jpg',
  두산: '/stadiums/doosan/existing.jpg',
  한화: '/stadiums/hanwha/existing.jpg',
  삼성: '/stadiums/samsung/existing.jpg',
  KIA: '/stadiums/kia/existing.jpg',
  SSG: '/stadiums/ssg/existing.jpg',
  KT: '/stadiums/kt/existing.jpg',
  롯데: '/stadiums/lotte/existing.jpg',
  NC: '/stadiums/nc/existing.jpg',
  키움: '/stadiums/kiwoom/existing.jpg',
  신생: '/stadiums/expansion/existing.webp',
};

const TEAM_ENGLISH_NAMES: Record<TeamId, string> = {
  LG: 'SEOUL DUOS',
  두산: 'SEOUL GRIZZLIES',
  한화: 'DAEJEON HAWKS',
  삼성: 'DAEGU LEOS',
  KIA: 'GWANGJU PANTHERS',
  SSG: 'INCHEON EXPLORERS',
  KT: 'SUWON SORCERERS',
  롯데: 'BUSAN TITANS',
  NC: 'CHANGWON RAPTORS',
  키움: 'SEOUL GUARDIANS',
  신생: 'KPB EXPANSION CLUB',
};

export interface ChampionshipClubTheme {
  teamId: TeamId;
  themeLabel: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  glowRgb: string; // e.g. "252, 78, 0"
  secondaryGlowRgb: string;
  flareHex: string;
  chromeTintHex: string;
  confettiColors: string[];
  fireworkColors: string[];
}

export type ChampionshipSpecialType =
  | 'EXPANSION_FIRST'
  | 'FRANCHISE_FIRST'
  | 'DYNASTY_4PLUS'
  | 'THREE_PEAT'
  | 'BACK_TO_BACK'
  | 'LONG_DROUGHT_BROKEN'
  | 'INTEGRATED'
  | 'STANDARD';

export interface ChampionshipMilestoneBadge {
  type: ChampionshipSpecialType;
  enLabel: string;
  koLabel: string;
  goldTier?: boolean;
}

export interface ChampionshipCinematicData {
  season: number;
  championTeamId: TeamId;
  championTeamName: string;
  championShortName: string;
  championEnglishName: string;
  runnerUpTeamId: TeamId;
  runnerUpTeamName: string;
  runnerUpShortName: string;
  seriesScore: string;
  totalTitles: number;
  consecutiveTitles: number;
  droughtYears: number | null;
  isIntegratedChampion: boolean;
  primarySpecial: ChampionshipSpecialType;
  specialBadges: ChampionshipMilestoneBadge[];
  kickerEn: string;
  kickerKo: string;
  headlineKo: string;
  ksMvpName: string;
  ksMvpSummary: string;
  managerName: string;
  gmName: string;
  stadiumName: string;
  stadiumImageUrl: string;
  trophyImageUrl: string;
  clubLogoUrls: string[];
  theme: ChampionshipClubTheme;
  isUserClub: boolean;
  /** 우승 시상식 전용 배경 (A: 축하 무대 · B: 골드 아레나) — 배경 전용, 글자·로고 합성 없음 */
  celebrationBackgroundUrl?: string;
  arenaBackgroundUrl?: string;
  /** 구단별 시상식 조명·UI 컬러 (요청 사양: LG 레드/블랙 등) */
  ceremonyTheme?: ChampionshipCeremonyTheme;
  /** 한국시리즈 MVP 선수 id (선수 프로필 사진 연동용, 찾지 못하면 null) */
  ksMvpPlayerId?: string | null;
  /** 실제 한국시리즈 기록에서 파싱한 MVP 기록 칩 (데이터 없으면 빈 배열) */
  ksMvpStats?: KsMvpStatLine;
  /** 직전 우승 연도 (이번 우승 이전, 기록 없으면 null) */
  previousTitleYear?: number | null;
  /** 게임 내(2026~) 해당 구단 한국시리즈 우승 연도 (이번 시즌 포함, 오름차순) */
  inGameTitleSeasons?: number[];
}

/** 우승 시상식 구단 컬러 (기존 공통 배경 위 조명·UI에만 적용) */
export interface ChampionshipCeremonyTheme {
  label: string;
  primaryHex: string;
  secondaryHex: string;
  primaryRgb: string;
  secondaryRgb: string;
  /** 조명용 밝은 색 2종 (블랙·네이비 같은 어두운 팀 컬러도 빛으로 보이도록 같은 계열의 밝은 톤 사용) */
  lightARgb: string;
  lightBRgb: string;
}

const CEREMONY_COLORS: Record<
  Exclude<TeamId, '신생'>,
  { label: string; primary: string; secondary: string; lightA: string; lightB: string }
> = {
  LG: { label: '레드 / 블랙', primary: '#C30452', secondary: '#111111', lightA: '#E0145F', lightB: '#FF5C8A' },
  한화: { label: '오렌지 / 다크 네이비', primary: '#FC4E00', secondary: '#0B1A33', lightA: '#FC4E00', lightB: '#3E62B5' },
  삼성: { label: '블루 / 네이비', primary: '#1E6FD9', secondary: '#0A2350', lightA: '#2F7FF0', lightB: '#7DB4FF' },
  KIA: { label: '레드 / 블랙', primary: '#EA0029', secondary: '#0D0D0D', lightA: '#EA0029', lightB: '#FF5A6E' },
  두산: { label: '네이비 / 화이트', primary: '#1A1848', secondary: '#F8FAFC', lightA: '#4A4FC4', lightB: '#FFFFFF' },
  KT: { label: '블랙 / 레드', primary: '#141414', secondary: '#EB1C24', lightA: '#EB1C24', lightB: '#FF6B6B' },
  SSG: { label: '레드 / 네이비', primary: '#CE0E2D', secondary: '#13254A', lightA: '#E01236', lightB: '#4268B8' },
  롯데: { label: '네이비 / 레드', primary: '#041E42', secondary: '#D00F31', lightA: '#2E62BF', lightB: '#E0143A' },
  NC: { label: '네이비 / 골드', primary: '#1D3A6B', secondary: '#C7A052', lightA: '#3C6CC4', lightB: '#E3B862' },
  키움: { label: '버건디 / 골드', primary: '#820024', secondary: '#C9A24A', lightA: '#C0143F', lightB: '#E3B862' },
};

export function resolveChampionshipCeremonyTheme(teamId: TeamId, career?: CareerSave): ChampionshipCeremonyTheme {
  if (teamId === '신생') {
    const th = resolveChampionshipClubTheme(teamId, career);
    return {
      label: th.themeLabel,
      primaryHex: th.primaryHex,
      secondaryHex: th.accentHex,
      primaryRgb: hexToRgbTriplet(th.primaryHex),
      secondaryRgb: hexToRgbTriplet(th.accentHex),
      lightARgb: th.glowRgb,
      lightBRgb: th.secondaryGlowRgb,
    };
  }
  const c = CEREMONY_COLORS[teamId];
  return {
    label: c.label,
    primaryHex: c.primary,
    secondaryHex: c.secondary,
    primaryRgb: hexToRgbTriplet(c.primary),
    secondaryRgb: hexToRgbTriplet(c.secondary),
    lightARgb: hexToRgbTriplet(c.lightA),
    lightBRgb: hexToRgbTriplet(c.lightB),
  };
}

/** 우승 시상식 배경 이미지 (공용 배경 2장, 구단별 배경 생성 없음) */
export const CHAMPIONSHIP_CELEBRATION_BG_PATH = '/assets/championship/야구장 챔피언십 축하 무대-2.webp';
export const CHAMPIONSHIP_ARENA_BG_PATH = '/assets/championship/KBO 챔피언십 골드 아레나-1.webp';

export interface KsMvpStatChip {
  label: string;
  value: string;
}

export interface KsMvpStatLine {
  type: 'batter' | 'pitcher' | 'two-way' | 'unknown';
  chips: KsMvpStatChip[];
}

/**
 * 한국시리즈 MVP statSummary(시뮬레이터가 실제 KS 박스스코어로 만든 문자열)에서 기록 칩 추출.
 * 문자열에 없는 기록은 만들지 않음.
 */
export function parseKsMvpStatSummary(summary: string | null | undefined): KsMvpStatLine {
  const s = (summary ?? '').trim();
  if (!s) return { type: 'unknown', chips: [] };
  const [pitPartRaw, batPartRaw] = s.includes('[타]')
    ? [s.split('[타]')[0], s.split('[타]')[1]]
    : [s, s];
  const isTwoWay = s.includes('[투]') && s.includes('[타]');

  const batChips: KsMvpStatChip[] = [];
  const batPart = batPartRaw ?? '';
  const avg = batPart.match(/타율\s*(\d?\.\d{3})/) ?? batPart.match(/(?:^|\s)(\d?\.\d{3})(?=\s|$)/);
  if (avg) batChips.push({ label: '타율', value: avg[1].replace(/^0/, '') });
  const hAb = batPart.match(/\((\d+)\/(\d+)\)/);
  if (hAb) batChips.push({ label: '안타', value: `${hAb[1]}/${hAb[2]}` });
  const hr = batPart.match(/(\d+)\s*(?:홈런|HR)/);
  if (hr) batChips.push({ label: '홈런', value: hr[1] });
  const rbi = batPart.match(/(\d+)\s*(?:타점|RBI)/);
  if (rbi) batChips.push({ label: '타점', value: rbi[1] });

  const pitChips: KsMvpStatChip[] = [];
  const pitPart = pitPartRaw ?? '';
  const w = pitPart.match(/(\d+)승/);
  const sv = pitPart.match(/(\d+)세이브/);
  const ip = pitPart.match(/(\d+)(?:\.(\d))?이닝/);
  const er = pitPart.match(/(\d+)자책/);
  const so = pitPart.match(/(\d+)K\b/);
  if (ip) {
    if (w) pitChips.push({ label: '승리', value: w[1] });
    if (sv && Number(sv[1]) > 0) pitChips.push({ label: '세이브', value: sv[1] });
    pitChips.push({ label: '이닝', value: ip[2] ? `${ip[1]}.${ip[2]}` : ip[1] });
    if (er) {
      const outs = Number(ip[1]) * 3 + Number(ip[2] ?? 0);
      if (outs > 0) pitChips.push({ label: '평균자책점', value: ((Number(er[1]) * 27) / outs).toFixed(2) });
    }
    if (so) pitChips.push({ label: '탈삼진', value: so[1] });
  }

  if (isTwoWay && pitChips.length > 0 && batChips.length > 0) {
    return { type: 'two-way', chips: [...pitChips.slice(0, 3), ...batChips.slice(0, 3)] };
  }
  if (pitChips.length > 0 && !s.includes('타율')) return { type: 'pitcher', chips: pitChips };
  if (batChips.length > 0) return { type: 'batter', chips: batChips };
  return { type: 'unknown', chips: [] };
}

function hexToRgbTriplet(hex: string, fallback = '250, 204, 21'): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function resolveChampionshipClubTheme(
  teamId: TeamId,
  career?: CareerSave
): ChampionshipClubTheme {
  const official = KBO_TEAMS[teamId];

  if (teamId === '신생') {
    const exp = career?.expansion?.profile ?? getActiveExpansionProfile();
    const pHex = exp?.primaryColor || official.primaryColor || '#0EA5E9';
    const sHex = exp?.secondaryColor || official.secondaryColor || '#0F172A';
    const aHex = exp?.accentColor || '#F59E0B';
    return {
      teamId,
      themeLabel: '제11구단 팀 컬러',
      primaryHex: pHex,
      secondaryHex: sHex,
      accentHex: aHex,
      glowRgb: hexToRgbTriplet(pHex, '14, 165, 233'),
      secondaryGlowRgb: hexToRgbTriplet(aHex, '245, 158, 11'),
      flareHex: aHex,
      chromeTintHex: aHex,
      confettiColors: [pHex, aHex, '#F8FAFC', '#FACC15'],
      fireworkColors: [pHex, aHex, '#FFFFFF', '#FDE047'],
    };
  }

  const CLUB_PRESETS: Record<Exclude<TeamId, '신생'>, ChampionshipClubTheme> = {
    한화: {
      teamId: '한화',
      themeLabel: '오렌지 & 블랙',
      primaryHex: official.primaryColor || '#FC4E00',
      secondaryHex: '#0B0908',
      accentHex: '#FF8533',
      glowRgb: '252, 78, 0',
      secondaryGlowRgb: '255, 168, 76',
      flareHex: '#FF7A1A',
      chromeTintHex: '#FDBA74',
      confettiColors: ['#FC4E00', '#FF8533', '#18181B', '#FDE047', '#FFFFFF'],
      fireworkColors: ['#FC4E00', '#FF9F43', '#FACC15', '#FFFFFF'],
    },
    삼성: {
      teamId: '삼성',
      themeLabel: '로열 블루 & 화이트',
      primaryHex: official.primaryColor || '#074CA1',
      secondaryHex: '#F8FAFC',
      accentHex: '#38BDF8',
      glowRgb: '7, 76, 161',
      secondaryGlowRgb: '186, 230, 253',
      flareHex: '#60A5FA',
      chromeTintHex: '#BAE6FD',
      confettiColors: ['#074CA1', '#2563EB', '#F8FAFC', '#CBD5E1', '#60A5FA'],
      fireworkColors: ['#1D4ED8', '#60A5FA', '#FFFFFF', '#E2E8F0'],
    },
    LG: {
      teamId: 'LG',
      themeLabel: '마젠타 & 블랙',
      primaryHex: official.primaryColor || '#C30452',
      secondaryHex: '#0A080C',
      accentHex: '#F43F85',
      glowRgb: '195, 4, 82',
      secondaryGlowRgb: '244, 63, 133',
      flareHex: '#F43F85',
      chromeTintHex: '#FDA4AF',
      confettiColors: ['#C30452', '#E11D6F', '#18181B', '#FFFFFF', '#F472B6'],
      fireworkColors: ['#C30452', '#FB7185', '#FFFFFF', '#FDE047'],
    },
    KIA: {
      teamId: 'KIA',
      themeLabel: '레드 & 네이비',
      primaryHex: official.primaryColor || '#EA0029',
      secondaryHex: '#0B1633',
      accentHex: '#FF3B5C',
      glowRgb: '234, 0, 41',
      secondaryGlowRgb: '30, 58, 138',
      flareHex: '#FF3B5C',
      chromeTintHex: '#FCA5A5',
      confettiColors: ['#EA0029', '#0B1633', '#FFFFFF', '#FACC15', '#FF4D6D'],
      fireworkColors: ['#EA0029', '#FF4D6D', '#60A5FA', '#FDE047'],
    },
    롯데: {
      teamId: '롯데',
      themeLabel: '네이비 & 레드',
      primaryHex: official.primaryColor || '#041E42',
      secondaryHex: '#D00F31',
      accentHex: '#E11D48',
      glowRgb: '208, 15, 49',
      secondaryGlowRgb: '14, 65, 138',
      flareHex: '#F43F5E',
      chromeTintHex: '#FDA4AF',
      confettiColors: ['#041E42', '#D00F31', '#FFFFFF', '#38BDF8', '#F43F5E'],
      fireworkColors: ['#D00F31', '#38BDF8', '#FFFFFF', '#FACC15'],
    },
    두산: {
      teamId: '두산',
      themeLabel: '네이비 & 레드',
      primaryHex: official.primaryColor || '#131230',
      secondaryHex: '#ED1C24',
      accentHex: '#EF4444',
      glowRgb: '237, 28, 36',
      secondaryGlowRgb: '49, 46, 129',
      flareHex: '#EF4444',
      chromeTintHex: '#FCA5A5',
      confettiColors: ['#131230', '#ED1C24', '#FFFFFF', '#94A3B8', '#F87171'],
      fireworkColors: ['#ED1C24', '#6366F1', '#FFFFFF', '#FDE047'],
    },
    SSG: {
      teamId: 'SSG',
      themeLabel: '레드 & 옐로우',
      primaryHex: official.primaryColor || '#CE0E2D',
      secondaryHex: '#FACC15',
      accentHex: '#FDE047',
      glowRgb: '206, 14, 45',
      secondaryGlowRgb: '250, 204, 21',
      flareHex: '#FACC15',
      chromeTintHex: '#FDE047',
      confettiColors: ['#CE0E2D', '#FACC15', '#FDE047', '#FFFFFF', '#EF4444'],
      fireworkColors: ['#CE0E2D', '#FACC15', '#FFFFFF', '#FB923C'],
    },
    KT: {
      teamId: 'KT',
      themeLabel: '블랙 & 레드',
      primaryHex: '#EB1C24',
      secondaryHex: '#0A0A0D',
      accentHex: '#FF3B30',
      glowRgb: '235, 28, 36',
      secondaryGlowRgb: '226, 232, 240',
      flareHex: '#FF3B30',
      chromeTintHex: '#FCA5A5',
      confettiColors: ['#111116', '#EB1C24', '#FFFFFF', '#FACC15', '#F87171'],
      fireworkColors: ['#EB1C24', '#FFFFFF', '#FACC15', '#FF6B6B'],
    },
    NC: {
      teamId: 'NC',
      themeLabel: '블루 & 골드',
      primaryHex: official.primaryColor || '#315288',
      secondaryHex: '#C7A052',
      accentHex: '#E6C272',
      glowRgb: '49, 82, 136',
      secondaryGlowRgb: '199, 160, 82',
      flareHex: '#E6C272',
      chromeTintHex: '#FDE68A',
      confettiColors: ['#1D4E89', '#315288', '#C7A052', '#FDE047', '#FFFFFF'],
      fireworkColors: ['#3B82F6', '#D4AF37', '#FDE68A', '#FFFFFF'],
    },
    키움: {
      teamId: '키움',
      themeLabel: '버건디 & 화이트',
      primaryHex: official.primaryColor || '#820024',
      secondaryHex: '#F8FAFC',
      accentHex: '#BE123C',
      glowRgb: '130, 0, 36',
      secondaryGlowRgb: '248, 250, 252',
      flareHex: '#E11D48',
      chromeTintHex: '#FECDD3',
      confettiColors: ['#820024', '#BE123C', '#FFFFFF', '#E2E8F0', '#F43F5E'],
      fireworkColors: ['#9F1239', '#FB7185', '#FFFFFF', '#FDE047'],
    },
  };

  return CLUB_PRESETS[teamId];
}

/**
 * 구단의 해당 시즌 기준 연속 우승 횟수 계산 (역대 베이스라인 + 세이브 기록)
 */
export function computeConsecutiveTitleStreak(
  career: CareerSave,
  championTeamId: TeamId,
  targetSeason: number
): number {
  const history = normalizeChampionHistory(career.championHistory);
  const bySeason = new Map<number, TeamId>();
  for (const h of history) {
    bySeason.set(h.season, h.championTeamId);
  }
  bySeason.set(targetSeason, championTeamId);
  // 2025 실제 우승(LG), 2024 실제 우승(KIA), 2023 실제 우승(LG), 2022 실제 우승(SSG)
  if (!bySeason.has(2025)) bySeason.set(2025, 'LG');
  if (!bySeason.has(2024)) bySeason.set(2024, 'KIA');
  if (!bySeason.has(2023)) bySeason.set(2023, 'LG');
  if (!bySeason.has(2022)) bySeason.set(2022, 'SSG');

  let streak = 0;
  let y = targetSeason;
  while (bySeason.get(y) === championTeamId) {
    streak += 1;
    y -= 1;
  }
  return Math.max(1, streak);
}

/**
 * 직전 우승 연도 대비 무관 기간 계산 (창단 첫 우승이면 null)
 */
export function computePriorTitleDroughtYears(
  career: CareerSave,
  championTeamId: TeamId,
  targetSeason: number
): number | null {
  const base = CLUB_CHAMPIONSHIP_BASELINE_2025[championTeamId];
  const priorSeasons = normalizeChampionHistory(career.championHistory)
    .filter((h) => h.championTeamId === championTeamId && h.season < targetSeason)
    .map((h) => h.season);
  const lastYear = priorSeasons.length > 0 ? Math.max(...priorSeasons) : base?.lastTitleYear ?? null;
  if (lastYear === null) return null;
  return Math.max(1, targetSeason - lastYear);
}

/**
 * 한국시리즈 우승 시네마틱 & 포스터 렌더링용 통합 데이터 구성
 */
export function buildChampionshipCinematicData(
  career: CareerSave,
  override?: {
    championEvent?: ChampionEventState;
    historyEntry?: ChampionRecord;
  }
): ChampionshipCinematicData | null {
  const ev = override?.championEvent ?? career.postseason.championEvent ?? null;
  const hist = override?.historyEntry ?? null;

  const championTeamId: TeamId | null =
    hist?.championTeamId ?? ev?.championTeamId ?? career.postseason.champion ?? null;
  if (!championTeamId) return null;

  const season = hist?.season ?? ev?.season ?? career.season;
  const runnerUpTeamId: TeamId =
    hist?.runnerUpTeamId ??
    ev?.runnerUpTeamId ??
    (career.postseason.standingsSeed?.find((t) => t !== championTeamId) ?? (championTeamId === 'LG' ? '삼성' : 'LG'));
  const seriesScore = hist?.seriesScore ?? ev?.seriesScore ?? '4승';

  const expProfile =
    championTeamId === '신생' ? career.expansion?.profile ?? getActiveExpansionProfile() : null;
  const runnerUpExp =
    runnerUpTeamId === '신생' ? career.expansion?.profile ?? getActiveExpansionProfile() : null;

  const champInfo = KBO_TEAMS[championTeamId];
  const runnerInfo = KBO_TEAMS[runnerUpTeamId];
  const championTeamName = expProfile?.name || champInfo.name;
  const championShortName = expProfile?.shortName || champInfo.shortName;
  const championEnglishName = (
    expProfile?.englishName ||
    (isTeamNameCustomized(championTeamId) ? champInfo.name : TEAM_ENGLISH_NAMES[championTeamId])
  ).toUpperCase();
  const runnerUpTeamName = runnerUpExp?.name || runnerInfo.name;
  const runnerUpShortName = runnerUpExp?.shortName || runnerInfo.shortName;

  // 통산 우승 횟수 (해당 시즌 포함)
  const baseTotal = getClubTitleCount(career, championTeamId);
  const alreadyInHistory = (career.championHistory ?? []).some(
    (c) => c.season === season && c.championTeamId === championTeamId
  );
  const totalTitles = Math.max(1, alreadyInHistory ? baseTotal : baseTotal + (season >= 2026 ? 1 : 0));

  const consecutiveTitles = computeConsecutiveTitleStreak(career, championTeamId, season);
  const droughtYears = computePriorTitleDroughtYears(career, championTeamId, season);

  // 정규시즌 1위 여부 (통합우승 판별)
  const archiveRow = (career.seasonHistory ?? []).find((a) => a.season === season);
  const regularChampionId =
    archiveRow?.regularChampionTeamId ??
    (career.season === season || ev?.season === season ? career.postseason.standingsSeed?.[0] : undefined);
  const isIntegratedChampion = regularChampionId === championTeamId;

  const baseInfo = CLUB_CHAMPIONSHIP_BASELINE_2025[championTeamId];
  const isExpansionFirst = championTeamId === '신생' && totalTitles === 1;
  const isFranchiseFirst = !isExpansionFirst && totalTitles === 1 && (baseInfo?.titlesBefore2026 ?? 0) === 0;
  const isLongDrought = !isExpansionFirst && !isFranchiseFirst && droughtYears !== null && droughtYears >= 10;

  const specialBadges: ChampionshipMilestoneBadge[] = [];
  if (isExpansionFirst) {
    specialBadges.push({
      type: 'EXPANSION_FIRST',
      enLabel: 'EXPANSION MIRACLE',
      koLabel: '신규 창단 구단 첫 우승',
      goldTier: true,
    });
  } else if (isFranchiseFirst) {
    specialBadges.push({
      type: 'FRANCHISE_FIRST',
      enLabel: 'HISTORIC FIRST TITLE',
      koLabel: '창단 첫 우승',
      goldTier: true,
    });
  }

  if (consecutiveTitles >= 4) {
    specialBadges.push({
      type: 'DYNASTY_4PLUS',
      enLabel: `${consecutiveTitles}-PEAT DYNASTY`,
      koLabel: `${consecutiveTitles}연패 왕조 달성`,
      goldTier: true,
    });
  } else if (consecutiveTitles === 3) {
    specialBadges.push({
      type: 'THREE_PEAT',
      enLabel: 'THREE-PEAT CHAMPIONS',
      koLabel: '3연패 달성',
      goldTier: true,
    });
  } else if (consecutiveTitles === 2) {
    specialBadges.push({
      type: 'BACK_TO_BACK',
      enLabel: 'BACK-TO-BACK',
      koLabel: '2연패 달성',
    });
  }

  if (isLongDrought && droughtYears !== null) {
    specialBadges.push({
      type: 'LONG_DROUGHT_BROKEN',
      enLabel: `${droughtYears} YEARS IN THE MAKING`,
      koLabel: `${droughtYears}년 만의 무관 탈출`,
      goldTier: true,
    });
  }

  if (isIntegratedChampion) {
    specialBadges.push({
      type: 'INTEGRATED',
      enLabel: 'INTEGRATED CHAMPIONS',
      koLabel: '통합우승',
    });
  }

  // 최우선 시네마틱 테마/타이포 결정
  let primarySpecial: ChampionshipSpecialType = 'STANDARD';
  let kickerEn = `${season} KPB CHAMPIONSHIP SERIES`;
  let kickerKo = `${season} KPB 한국시리즈 정상 등극`;

  if (isExpansionFirst) {
    primarySpecial = 'EXPANSION_FIRST';
    kickerEn = 'EXPANSION MIRACLE · FIRST EVER TITLE';
    kickerKo = `제11구단 ${championTeamName}, 창단 역사상 첫 한국시리즈 우승!`;
  } else if (consecutiveTitles >= 4) {
    primarySpecial = 'DYNASTY_4PLUS';
    kickerEn = `THE DYNASTY · ${consecutiveTitles} CONSECUTIVE TITLES`;
    kickerKo = `${consecutiveTitles}년 연속 한국시리즈 제패 · 위대한 왕조의 완성`;
  } else if (isFranchiseFirst) {
    primarySpecial = 'FRANCHISE_FIRST';
    kickerEn = 'HISTORIC FIRST CHAMPIONSHIP';
    kickerKo = `${championTeamName} 창단 첫 한국시리즈 우승 달성!`;
  } else if (consecutiveTitles === 3) {
    primarySpecial = 'THREE_PEAT';
    kickerEn = 'THREE-PEAT · 3 CONSECUTIVE TITLES';
    kickerKo = `3년 연속 한국시리즈 제패 · 완벽한 최강 구단`;
  } else if (isLongDrought && droughtYears !== null) {
    primarySpecial = 'LONG_DROUGHT_BROKEN';
    kickerEn = `${droughtYears} YEARS OF WAITING ENDED`;
    kickerKo = `${droughtYears}년의 기다림 끝 감격의 V${totalTitles} 무관 탈출!`;
  } else if (consecutiveTitles === 2) {
    primarySpecial = 'BACK_TO_BACK';
    kickerEn = 'BACK-TO-BACK CHAMPIONS';
    kickerKo = `2년 연속 한국시리즈 제패 · V${totalTitles} 수성 성공`;
  } else if (isIntegratedChampion) {
    primarySpecial = 'INTEGRATED';
    kickerEn = 'INTEGRATED CHAMPIONS';
    kickerKo = `정규시즌 1위 · 한국시리즈 통합우승 V${totalTitles}`;
  }

  // 감독 & 단장 이름
  const teamCoaches = career.coaches?.[championTeamId] ?? [];
  const managerCoach = teamCoaches.find((c) => c.role === '감독');
  const managerName = managerCoach?.name ?? `${championShortName} 감독`;
  const isUserClub = championTeamId === career.playerTeamId;
  const rawGm = career.gmName?.trim();
  const gmName = isUserClub
    ? rawGm
      ? rawGm.endsWith('단장')
        ? rawGm.replace(/\s*단장$/, '')
        : rawGm
      : '단장'
    : `${championShortName} 프런트`;

  // KS MVP
  const ksMvpName = hist?.ksMvpName ?? ev?.ksMvp?.playerName ?? '시리즈 MVP';
  const ksMvpSummary = hist?.ksMvpSummary ?? ev?.ksMvp?.statSummary ?? `${seriesScore} 우승 주역`;
  const rawMvpSummary = hist?.ksMvpSummary ?? ev?.ksMvp?.statSummary ?? '';
  const evMvpId = !hist && ev?.ksMvp?.playerId ? ev.ksMvp.playerId : '';
  let ksMvpPlayerId: string | null = evMvpId && career.players[evMvpId] ? evMvpId : null;
  if (!ksMvpPlayerId && (hist?.ksMvpName || ev?.ksMvp?.playerName)) {
    const nm = hist?.ksMvpName ?? ev?.ksMvp?.playerName;
    const byName = Object.values(career.players).filter((p) => p.name === nm);
    const onTeam = byName.filter((p) => p.teamId === championTeamId);
    const pick = onTeam.length === 1 ? onTeam[0] : byName.length === 1 ? byName[0] : null;
    ksMvpPlayerId = pick?.id ?? null;
  }

  // 구단 우승 역사 (세이브 기록 + 실제 역대 베이스라인만 사용)
  const priorInGame = normalizeChampionHistory(career.championHistory)
    .filter((h) => h.championTeamId === championTeamId && h.season < season)
    .map((h) => h.season);
  const previousTitleYear =
    priorInGame.length > 0 ? Math.max(...priorInGame) : baseInfo?.lastTitleYear ?? null;
  const inGameTitleSeasons = Array.from(
    new Set([
      ...normalizeChampionHistory(career.championHistory)
        .filter((h) => h.championTeamId === championTeamId && h.season >= 2026 && h.season <= season)
        .map((h) => h.season),
      season,
    ])
  ).sort((a, b) => a - b);

  // 홈구장 이미지 & 이름 (기존 구장 / 신축 구장 자동 연동)
  const curStadId = career.stadiumSystem?.teamOps?.[championTeamId]?.currentStadiumId;
  const curStad = curStadId ? career.stadiumSystem?.stadiums?.[curStadId] : undefined;
  const stadiumImagePath =
    curStad?.imagePath ||
    (championTeamId === '신생' && expProfile?.stadiumImagePath ? expProfile.stadiumImagePath : undefined) ||
    TEAM_DEFAULT_STADIUM_IMAGES[championTeamId];
  const stadiumName =
    curStad?.name ||
    (championTeamId === '신생' && expProfile?.stadiumName ? expProfile.stadiumName : undefined) ||
    champInfo.stadium;

  // 구단 공식 로고 URL 체인 (에디터 커스텀 로고 및 제11구단 로고 우선 반영)
  const customLogoOverride = career.customTeamLogos?.[championTeamId]?.trim();
  const expLogoOverride = expProfile
    ? expProfile.assets?.mainLogoUrl?.trim() || buildDefaultExpansionLogoDataUrl(expProfile, 'main')
    : undefined;
  const clubLogoUrls = [customLogoOverride, expLogoOverride, ...champInfo.logoUrls]
    .filter((u): u is string => Boolean(u && u.trim()))
    .map((u) => resolvePublicAssetUrl(u));

  return {
    season,
    championTeamId,
    championTeamName,
    championShortName,
    championEnglishName,
    runnerUpTeamId,
    runnerUpTeamName,
    runnerUpShortName,
    seriesScore,
    totalTitles,
    consecutiveTitles,
    droughtYears,
    isIntegratedChampion,
    primarySpecial,
    specialBadges,
    kickerEn,
    kickerKo,
    headlineKo: ev?.headline ?? `${season} KPB 한국시리즈 ${championTeamName} 우승 (V${totalTitles})`,
    ksMvpName,
    ksMvpSummary,
    managerName,
    gmName,
    stadiumName,
    stadiumImageUrl: resolvePublicAssetUrl(stadiumImagePath),
    trophyImageUrl: getCustomAwardIcon('trophy') || resolvePublicAssetUrl(OFFICIAL_KS_TROPHY_ASSET_PATH),
    clubLogoUrls,
    theme: resolveChampionshipClubTheme(championTeamId, career),
    isUserClub,
    celebrationBackgroundUrl: resolvePublicAssetUrl(encodeURI(CHAMPIONSHIP_CELEBRATION_BG_PATH)),
    arenaBackgroundUrl: resolvePublicAssetUrl(encodeURI(CHAMPIONSHIP_ARENA_BG_PATH)),
    ceremonyTheme: resolveChampionshipCeremonyTheme(championTeamId, career),
    ksMvpPlayerId,
    ksMvpStats: parseKsMvpStatSummary(rawMvpSummary),
    previousTitleYear,
    inGameTitleSeasons,
  };
}

function loadImageSafe(url: string, timeoutMs = 4000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const done = (res: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(res);
    };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

async function loadFirstAvailableImage(urls: string[]): Promise<HTMLImageElement | null> {
  for (const u of urls) {
    const img = await loadImageSafe(u);
    if (img) return img;
  }
  return null;
}

/**
 * 1920x1080 고화질 한국시리즈 우승 기념 포스터 PNG 생성 (실제 트로피·홈구장·공식 로고 합성)
 */
export async function renderChampionshipPosterDataUrl(
  data: ChampionshipCinematicData
): Promise<string> {
  const W = 1920;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const [stadiumImg, trophyImg, logoImg] = await Promise.all([
    loadImageSafe(data.stadiumImageUrl),
    loadImageSafe(data.trophyImageUrl),
    loadFirstAvailableImage(data.clubLogoUrls),
  ]);

  // 1. Deep night base
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, W, H);

  // 2. Home stadium full-bleed background
  if (stadiumImg) {
    const scale = Math.max(W / stadiumImg.width, H / stadiumImg.height);
    const dw = stadiumImg.width * scale;
    const dh = stadiumImg.height * scale;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.drawImage(stadiumImg, (W - dw) / 2, (H - dh) / 2 - 20, dw, dh);
    ctx.restore();
  }

  // 3. Club volumetric spotlights & vignette
  const bgRad = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.48, W * 0.68);
  bgRad.addColorStop(0, `rgba(${data.theme.glowRgb}, 0.44)`);
  bgRad.addColorStop(0.42, `rgba(${data.theme.secondaryGlowRgb}, 0.16)`);
  bgRad.addColorStop(0.82, 'rgba(5, 7, 13, 0.88)');
  bgRad.addColorStop(1, '#04060b');
  ctx.fillStyle = bgRad;
  ctx.fillRect(0, 0, W, H);

  // Volumetric twin light beams from top corners
  const drawBeam = (sx: number, sy: number, tx: number, ty: number, rgb: string) => {
    ctx.save();
    const grad = ctx.createLinearGradient(sx, sy, tx, ty);
    grad.addColorStop(0, `rgba(${rgb}, 0.32)`);
    grad.addColorStop(0.65, `rgba(${rgb}, 0.08)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx - 240, ty);
    ctx.lineTo(tx + 240, ty);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawBeam(W * 0.18, -40, W * 0.5, H * 0.82, data.theme.glowRgb);
  drawBeam(W * 0.82, -40, W * 0.5, H * 0.82, data.theme.secondaryGlowRgb);

  // Subtle decorative confetti & bokeh bursts
  for (let i = 0; i < 65; i++) {
    const px = ((i * 293 + 91) % (W - 80)) + 40;
    const py = ((i * 197 + 63) % (H - 180)) + 40;
    const col = data.theme.confettiColors[i % data.theme.confettiColors.length];
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((i * 37) % 360);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = col;
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  }

  // Reflective ceremonial stage floor
  const floorY = H * 0.63;
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, H);
  floorGrad.addColorStop(0, 'rgba(8, 12, 22, 0.25)');
  floorGrad.addColorStop(0.3, 'rgba(5, 8, 15, 0.90)');
  floorGrad.addColorStop(1, '#03050a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, W, H - floorY);

  // Stage horizon hairline glow
  const lineGrad = ctx.createLinearGradient(W * 0.15, floorY, W * 0.85, floorY);
  lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
  lineGrad.addColorStop(0.5, `rgba(${data.theme.glowRgb}, 0.75)`);
  lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(W * 0.15, floorY, W * 0.7, 2);

  // 4. Top Broadcast Title
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '800 24px "Pretendard", "Noto Sans KR", Arial, sans-serif';
  ctx.fillText(`${data.season} KPB CHAMPIONSHIP SERIES`, W / 2, 86);

  ctx.fillStyle = data.theme.chromeTintHex;
  ctx.font = '900 22px "Pretendard", "Noto Sans KR", Arial, sans-serif';
  ctx.fillText(data.kickerEn, W / 2, 122);

  // 5. Real KBO Korean Series Trophy + Glossy Floor Reflection (NO discoloration!)
  if (trophyImg) {
    const tH = 470;
    const tW = (trophyImg.width / Math.max(1, trophyImg.height)) * tH;
    const tx = (W - tW) / 2;
    const ty = 152;

    // Reflection underneath
    ctx.save();
    ctx.translate(W / 2, ty + tH * 2 - 14);
    ctx.scale(1, -0.52);
    ctx.globalAlpha = 0.22;
    ctx.drawImage(trophyImg, -tW / 2, -tH, tW, tH);
    ctx.restore();

    // Actual trophy with crisp drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    ctx.drawImage(trophyImg, tx, ty, tW, tH);
    ctx.restore();
  }

  // 6. Sculpted Chrome Metallic "CHAMPIONS" Typography
  const champY = 742;
  const chromeGrad = ctx.createLinearGradient(0, champY - 96, 0, champY + 12);
  chromeGrad.addColorStop(0, '#FFFFFF');
  chromeGrad.addColorStop(0.32, '#E2E8F0');
  chromeGrad.addColorStop(0.52, '#94A3B8');
  chromeGrad.addColorStop(0.68, '#F8FAFC');
  chromeGrad.addColorStop(1, data.theme.chromeTintHex);

  ctx.save();
  ctx.font = '900 116px "Pretendard", "Arial Black", Impact, sans-serif';
  ctx.shadowColor = `rgba(${data.theme.glowRgb}, 0.55)`;
  ctx.shadowBlur = 32;
  ctx.fillStyle = chromeGrad;
  ctx.fillText('CHAMPIONS', W / 2, champY);
  ctx.restore();

  // 7. Club Official Logo & Club Name
  const clubRowY = 824;
  ctx.font = '900 42px "Pretendard", "Noto Sans KR", Arial, sans-serif';
  const clubLabel = `${data.championTeamName} · 통산 V${data.totalTitles}`;
  const textWidth = ctx.measureText(clubLabel).width;
  const logoSize = logoImg ? 58 : 0;
  const gap = logoImg ? 18 : 0;
  const startX = (W - (logoSize + gap + textWidth)) / 2;
  if (logoImg) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.beginPath();
    ctx.roundRect(startX, clubRowY - 46, logoSize, logoSize, 12);
    ctx.fill();
    ctx.drawImage(logoImg, startX + 5, clubRowY - 41, logoSize - 10, logoSize - 10);
    ctx.restore();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(clubLabel, startX + logoSize + gap, clubRowY);

  // 8. Broadcast Lower-Third Information Bar
  const barX = 120;
  const barY = 898;
  const barW = W - 240;
  const barH = 114;
  ctx.save();
  ctx.fillStyle = 'rgba(9, 14, 26, 0.84)';
  ctx.strokeStyle = `rgba(${data.theme.glowRgb}, 0.55)`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 16);
  ctx.fill();
  ctx.stroke();

  const cols = [
    { label: 'CHAMPIONSHIP SERIES', value: `vs ${data.runnerUpTeamName} (${data.seriesScore})` },
    { label: 'FRANCHISE TITLES', value: `통산 V${data.totalTitles} · ${data.kickerKo.slice(0, 22)}` },
    { label: 'CHAMPIONSHIP SERIES MVP', value: `${data.ksMvpName} (${data.ksMvpSummary})` },
    { label: 'LEADERSHIP', value: `감독 ${data.managerName} · 단장 ${data.gmName}` },
  ];
  const colW = barW / cols.length;
  cols.forEach((col, i) => {
    const cx = barX + colW * i + 26;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(barX + colW * i, barY + 20);
      ctx.lineTo(barX + colW * i, barY + barH - 20);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = data.theme.chromeTintHex;
    ctx.font = '800 15px "Pretendard", Arial, sans-serif';
    ctx.fillText(col.label, cx, barY + 42);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Pretendard", "Noto Sans KR", Arial, sans-serif';
    const maxChars = 25;
    const clipped = col.value.length > maxChars ? `${col.value.slice(0, maxChars - 1)}…` : col.value;
    ctx.fillText(clipped, cx, barY + 78);
  });
  ctx.restore();

  // Footer watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.font = '600 15px "Pretendard", Arial, sans-serif';
  ctx.fillText(`KPB GM 2027 · ${data.stadiumName} · OFFICIAL CHAMPIONSHIP COMMEMORATIVE POSTER`, W / 2, H - 24);

  return canvas.toDataURL('image/png');
}
