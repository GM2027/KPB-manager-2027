import { KBO_TEAMS } from '../data/kboTeams';
import { getEffectiveTeamStadium } from './stadiumCustomEngine';
import { getPlayerClubTenureSeasons } from './salaryCapEngine';
import { resolvePlayerPortraitSync } from './playerPortraitEngine';
import { resolveCustomRetiredLegendName } from '../utils/customHistoryNameRegistry';
import { calcAVG, calcERA } from './stats';
import {
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  PitcherStats,
  Player,
  RetiredNumberRecord,
  TeamId,
} from '../types/kbo';

const playedRetiredCeremonyKeys = new Set<string>();

function buildRetiredCeremonyPlayKey(teamId: TeamId, uniformNumber: number, retiredSeason: number): string {
  return `${teamId}::${uniformNumber}::${retiredSeason}`;
}

/**
 * 단장 최종 승인 시네마틱을 이미 시청·확정한 영구결번 건을 등록하여
 * Dashboard 자동 감지 큐에서 중복 재생되지 않도록 방지합니다.
 */
export function markRetiredCeremonyPlayed(
  teamId: TeamId,
  uniformNumber: number,
  retiredSeason: number
): void {
  playedRetiredCeremonyKeys.add(buildRetiredCeremonyPlayKey(teamId, uniformNumber, retiredSeason));
}

export function consumeRetiredCeremonyPlayed(
  teamId: TeamId,
  uniformNumber: number,
  retiredSeason: number
): boolean {
  const key = buildRetiredCeremonyPlayKey(teamId, uniformNumber, retiredSeason);
  if (!playedRetiredCeremonyKeys.has(key)) return false;
  playedRetiredCeremonyKeys.delete(key);
  return true;
}

export interface RetiredCeremonyClubTheme {
  primary: string;
  secondary: string;
  gold: string;
  goldLight: string;
  glowRgba: string;
  label: string;
}

export interface RetiredCeremonyStatItem {
  label: string;
  value: string;
  sublabel?: string;
}

export interface RetiredCeremonyWallPlaque {
  number: number;
  playerName: string;
  position: string;
  retiredSeason: number;
  isNew?: boolean;
}

export interface RetiredNumberCeremonyData {
  teamId: TeamId;
  clubName: string;
  clubShortName: string;
  stadiumName: string;
  theme: RetiredCeremonyClubTheme;
  playerId?: string;
  playerName: string;
  uniformNumber: number;
  position: string;
  isPitcher: boolean;
  retiredSeason: number;
  portraitUrl: string | null;
  activePeriodLabel: string;
  clubTenureLabel: string;
  championshipCount: number;
  mvpCount: number;
  ksMvpCount: number;
  goldenGloveCount: number;
  careerStats: RetiredCeremonyStatItem[];
  careerSummary: string;
  existingRetiredPlaques: RetiredCeremonyWallPlaque[];
}

export interface RetiredNumberCeremonyInput {
  teamId: TeamId;
  uniformNumber: number;
  playerName: string;
  position: string;
  retiredSeason: number;
  careerSummary?: string;
  stadiumName?: string;
  playerId?: string;
}

const CHAMPAGNE_GOLD = '#E5C374';
const CHAMPAGNE_GOLD_LIGHT = '#F8E7B5';

const CLUB_THEME_MAP: Partial<Record<TeamId, { primary: string; secondary: string; glowRgba: string; label: string }>> = {
  한화: { primary: '#F37321', secondary: '#111317', glowRgba: 'rgba(243, 115, 33, 0.34)', label: 'ORANGE / BLACK' },
  삼성: { primary: '#0B57B7', secondary: '#F2F6FC', glowRgba: 'rgba(11, 87, 183, 0.36)', label: 'ROYAL BLUE / WHITE' },
  KIA: { primary: '#C8102E', secondary: '#111317', glowRgba: 'rgba(200, 16, 46, 0.34)', label: 'RED / BLACK' },
  LG: { primary: '#A50034', secondary: '#121216', glowRgba: 'rgba(165, 0, 52, 0.34)', label: 'CRIMSON / BLACK' },
  두산: { primary: '#131230', secondary: '#C8102E', glowRgba: 'rgba(200, 16, 46, 0.30)', label: 'NAVY / RED' },
  롯데: { primary: '#041E42', secondary: '#D00F31', glowRgba: 'rgba(208, 15, 49, 0.30)', label: 'NAVY / RED' },
  SSG: { primary: '#CE0E2D', secondary: '#D4AF37', glowRgba: 'rgba(206, 14, 45, 0.34)', label: 'RED / GOLD' },
  KT: { primary: '#16181D', secondary: '#D71921', glowRgba: 'rgba(215, 25, 33, 0.34)', label: 'BLACK / RED' },
  NC: { primary: '#0B254B', secondary: '#C89E52', glowRgba: 'rgba(200, 158, 82, 0.32)', label: 'DEEP BLUE / GOLD' },
  키움: { primary: '#63081C', secondary: '#D4AF37', glowRgba: 'rgba(165, 24, 54, 0.34)', label: 'BURGUNDY / GOLD' },
};

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if ([r, g, b].every(Number.isFinite)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(229, 195, 116, ${alpha})`;
}

export function getRetiredCeremonyClubTheme(
  teamId: TeamId,
  career?: Pick<CareerSave, 'expansion'> | null
): RetiredCeremonyClubTheme {
  const mapped = CLUB_THEME_MAP[teamId];
  if (mapped) {
    return {
      ...mapped,
      gold: CHAMPAGNE_GOLD,
      goldLight: CHAMPAGNE_GOLD_LIGHT,
    };
  }
  const club = KBO_TEAMS[teamId];
  const primary =
    (teamId === '신생' ? career?.expansion?.profile?.primaryColor : undefined) ||
    club?.primaryColor ||
    '#1B3A6B';
  const secondary =
    (teamId === '신생' ? career?.expansion?.profile?.secondaryColor : undefined) ||
    club?.secondaryColor ||
    '#111827';
  return {
    primary,
    secondary,
    gold: CHAMPAGNE_GOLD,
    goldLight: CHAMPAGNE_GOLD_LIGHT,
    glowRgba: hexToRgba(primary, 0.34),
    label: 'CLUB HERITAGE',
  };
}

function isPitcherPos(pos: string, player?: Player): boolean {
  if (player) return player.role === '투수';
  const up = pos.toUpperCase();
  return up === 'SP' || up === 'RP' || up === 'CL' || pos.includes('투수') || pos.includes('선발') || pos.includes('마무리');
}

function findMatchingPlayer(career: CareerSave, input: RetiredNumberCeremonyInput): Player | undefined {
  if (input.playerId && career.players[input.playerId]) {
    return career.players[input.playerId];
  }
  const cleanName = input.playerName.trim();
  const candidates = Object.values(career.players).filter((p) => p.name.trim() === cleanName);
  if (candidates.length === 0) return undefined;
  return (
    candidates.find((p) => p.teamId === input.teamId && p.uniformNumber === input.uniformNumber) ??
    candidates.find((p) => p.teamId === input.teamId) ??
    candidates.find((p) => p.formerTeamId === input.teamId) ??
    candidates.find((p) => (p.careerTeamHistory ?? []).some((h) => h.teamId === input.teamId)) ??
    candidates[0]
  );
}

function formatAvg3(avg: number | null): string {
  if (avg === null || !Number.isFinite(avg)) return '.000';
  const fixed = avg.toFixed(3);
  return fixed.startsWith('0.') ? fixed.slice(1) : fixed;
}

function formatEra2(era: number | null): string {
  if (era === null || !Number.isFinite(era)) return '-.--';
  return era.toFixed(2);
}

function parseSummaryNumber(summary: string, patterns: RegExp[]): number | null {
  for (const re of patterns) {
    const m = summary.match(re);
    if (m && m[1]) {
      const val = Number(m[1].replace(/,/g, ''));
      if (Number.isFinite(val)) return val;
    }
  }
  return null;
}

function computePlayerRealStats(
  player: Player | undefined,
  isPitcher: boolean,
  careerSummary: string
): RetiredCeremonyStatItem[] {
  if (!player) {
    // 게임 DB에 없는 역대 레전드의 경우 요약 문구에 실제로 기록된 수치만 추출 (임의 생성 금지)
    const items: RetiredCeremonyStatItem[] = [];
    if (isPitcher) {
      const wins = parseSummaryNumber(careerSummary, [/통산\s*([\d,]+)\s*승/, /([\d,]+)\s*승/]);
      const so = parseSummaryNumber(careerSummary, [/([\d,]+)\s*탈삼진/, /([\d,]+)\s*K/i]);
      const sv = parseSummaryNumber(careerSummary, [/([\d,]+)\s*세이브/, /([\d,]+)\s*SV/i]);
      const eraMatch = careerSummary.match(/(?:ERA|평균자책점)\s*([0-9]+\.[0-9]+)/i);
      const games = parseSummaryNumber(careerSummary, [/([\d,]+)\s*경기/, /([\d,]+)\s*G\b/i]);
      if (games !== null) items.push({ label: '통산 경기', value: `${games.toLocaleString()}G` });
      if (wins !== null) items.push({ label: '통산 승리', value: `${wins.toLocaleString()}승` });
      if (eraMatch) items.push({ label: '평균자책점', value: eraMatch[1] });
      if (so !== null) items.push({ label: '통산 탈삼진', value: `${so.toLocaleString()}K` });
      if (sv !== null) items.push({ label: '통산 세이브', value: `${sv.toLocaleString()}SV` });
    } else {
      const games = parseSummaryNumber(careerSummary, [/([\d,]+)\s*경기/, /([\d,]+)\s*G\b/i]);
      const avgMatch = careerSummary.match(/타율\s*(\.?[0-9]{3}|0\.[0-9]{3})/);
      const hits = parseSummaryNumber(careerSummary, [/([\d,]+)\s*안타/]);
      const hr = parseSummaryNumber(careerSummary, [/([\d,]+)\s*홈런/, /([\d,]+)\s*HR/i]);
      const rbi = parseSummaryNumber(careerSummary, [/([\d,]+)\s*타점/, /([\d,]+)\s*RBI/i]);
      if (games !== null) items.push({ label: '통산 경기', value: `${games.toLocaleString()}G` });
      if (avgMatch) items.push({ label: '통산 타율', value: avgMatch[1].startsWith('0.') ? avgMatch[1].slice(1) : avgMatch[1] });
      if (hits !== null) items.push({ label: '통산 안타', value: `${hits.toLocaleString()}` });
      if (hr !== null) items.push({ label: '통산 홈런', value: `${hr.toLocaleString()}` });
      if (rbi !== null) items.push({ label: '통산 타점', value: `${rbi.toLocaleString()}` });
    }
    return items;
  }

  const hist = player.historicalSeasons ?? [];

  if (isPitcher) {
    const cs = player.careerStats as Partial<CareerPitcherStats> | undefined;
    const ps = player.stats as Partial<PitcherStats> | undefined;
    // 현재 시즌 기록이 이미 careerStats에 합산됐는지(은퇴/시즌 종료 후) 판단해 중복 합산 방지
    const liveAlreadyArchived =
      (ps?.G ?? 0) === 0 ||
      hist.some(
        (h) =>
          (h.G ?? -1) === (ps?.G ?? -2) &&
          (h.W ?? -1) === (ps?.W ?? -2) &&
          (h.SO ?? -1) === (ps?.SO ?? -2) &&
          (h.ER ?? -1) === (ps?.ER ?? -2)
      );
    const addG = liveAlreadyArchived ? 0 : (ps?.G ?? 0);
    const addW = liveAlreadyArchived ? 0 : (ps?.W ?? 0);
    const addOuts = liveAlreadyArchived ? 0 : (ps?.outs ?? 0);
    const addEr = liveAlreadyArchived ? 0 : (ps?.ER ?? 0);
    const addSo = liveAlreadyArchived ? 0 : (ps?.SO ?? 0);
    const addSv = liveAlreadyArchived ? 0 : (ps?.SV ?? 0);

    const g = (cs?.G ?? 0) + addG;
    const w = (cs?.W ?? 0) + addW;
    const outs = (cs?.outs ?? 0) + addOuts;
    const er = (cs?.ER ?? 0) + addEr;
    const so = (cs?.SO ?? 0) + addSo;
    const sv = (cs?.SV ?? 0) + addSv;
    const era = outs > 0 ? calcERA(er, outs) : null;

    if (g > 0 || outs > 0 || w > 0 || sv > 0) {
      return [
        { label: '통산 경기', value: `${g.toLocaleString()}G` },
        { label: '통산 승리', value: `${w.toLocaleString()}승` },
        { label: '평균자책점', value: formatEra2(era) },
        { label: '통산 탈삼진', value: `${so.toLocaleString()}K` },
        { label: '통산 세이브', value: `${sv.toLocaleString()}SV` },
      ];
    }
    return [];
  }

  const cs = player.careerStats as Partial<CareerBatterStats> | undefined;
  const bs = player.stats as Partial<BatterStats> | undefined;
  const liveAlreadyArchived =
    (bs?.G ?? 0) === 0 ||
    hist.some(
      (h) =>
        (h.G ?? -1) === (bs?.G ?? -2) &&
        (h.PA ?? -1) === (bs?.PA ?? -2) &&
        (h.H ?? -1) === (bs?.H ?? -2) &&
        (h.HR ?? -1) === (bs?.HR ?? -2)
    );
  const addG = liveAlreadyArchived ? 0 : (bs?.G ?? 0);
  const addAb = liveAlreadyArchived ? 0 : (bs?.AB ?? 0);
  const addH = liveAlreadyArchived ? 0 : (bs?.H ?? 0);
  const addHr = liveAlreadyArchived ? 0 : (bs?.HR ?? 0);
  const addRbi = liveAlreadyArchived ? 0 : (bs?.RBI ?? 0);

  const g = (cs?.G ?? 0) + addG;
  const ab = (cs?.AB ?? 0) + addAb;
  const h = (cs?.H ?? 0) + addH;
  const hr = (cs?.HR ?? 0) + addHr;
  const rbi = (cs?.RBI ?? 0) + addRbi;
  const avg = ab > 0 ? calcAVG(h, ab) : null;

  if (g > 0 || ab > 0 || h > 0) {
    return [
      { label: '통산 경기', value: `${g.toLocaleString()}G` },
      { label: '통산 타율', value: formatAvg3(avg) },
      { label: '통산 안타', value: `${h.toLocaleString()}` },
      { label: '통산 홈런', value: `${hr.toLocaleString()}` },
      { label: '통산 타점', value: `${rbi.toLocaleString()}` },
    ];
  }
  return [];
}

export function buildRetiredNumberCeremonyData(
  career: CareerSave,
  input: RetiredNumberCeremonyInput
): RetiredNumberCeremonyData {
  const club = KBO_TEAMS[input.teamId];
  const resolvedClubName =
    (input.teamId === '신생' ? career.expansion?.profile?.name : undefined) ||
    club?.name ||
    input.teamId;
  const resolvedClubShortName =
    (input.teamId === '신생' ? career.expansion?.profile?.shortName : undefined) ||
    club?.shortName ||
    input.teamId;
  const resolvedPlayerName = resolveCustomRetiredLegendName(
    input.teamId,
    input.uniformNumber,
    input.playerName
  );
  const theme = getRetiredCeremonyClubTheme(input.teamId, career);
  const effectiveStad = getEffectiveTeamStadium(career, input.teamId);
  const stadiumName = input.stadiumName || effectiveStad?.stadiumName || club?.stadium || '홈 구장';
  const player = findMatchingPlayer(career, input);
  const isPitcher = isPitcherPos(input.position, player);
  const careerSummary = (input.careerSummary ?? '').trim() || `${resolvedClubName} 구단의 역사를 빛낸 영원한 전설`;

  let portraitUrl: string | null = null;
  if (player) {
    try {
      portraitUrl = resolvePlayerPortraitSync(player).src || null;
    } catch {
      portraitUrl = null;
    }
  }

  // 활동 기간 (실제 데이터 기반)
  const histYears = (player?.historicalSeasons ?? [])
    .map((h) => Number(h.season))
    .filter((y) => Number.isFinite(y) && y >= 1982 && y <= 2100);
  const careerHistYears = (player?.careerTeamHistory ?? [])
    .flatMap((h) => [h.fromSeason, h.toSeason])
    .filter((y): y is number => typeof y === 'number' && Number.isFinite(y) && y >= 1982);
  const draftYear = player?.acquisitionInfo?.draftYear;
  const minYearCandidates = [
    ...histYears,
    ...careerHistYears,
    ...(typeof draftYear === 'number' && draftYear >= 1982 ? [draftYear] : []),
  ];
  const startYear =
    minYearCandidates.length > 0
      ? Math.min(...minYearCandidates)
      : player && player.serviceYears > 0
      ? Math.max(1982, input.retiredSeason - player.serviceYears)
      : null;
  const endYear = Math.max(
    input.retiredSeason,
    histYears.length > 0 ? Math.max(...histYears) : input.retiredSeason
  );
  const activePeriodLabel = startYear && startYear <= endYear ? `${startYear} – ${endYear}` : `${input.retiredSeason} 헌정`;

  // 구단 소속 기간
  const tenureSeasons = player ? Math.max(1, getPlayerClubTenureSeasons(player)) : null;
  const clubTenureLabel = tenureSeasons
    ? `${resolvedClubShortName} ${tenureSeasons}시즌`
    : `${resolvedClubShortName} 레전드`;

  // 수상 및 한국시리즈 우승 기록 (실제 커리어 히스토리 기반)
  let mvpCount = 0;
  let ksMvpCount = 0;
  let goldenGloveCount = 0;
  for (const aw of career.awardsHistory ?? []) {
    if (player && aw.mvp?.playerId === player.id) mvpCount += 1;
    else if (!player && aw.mvp?.playerName === input.playerName && aw.mvp.teamId === input.teamId) mvpCount += 1;
    if (player && aw.koreanSeriesMvp?.playerId === player.id) ksMvpCount += 1;
    else if (!player && aw.koreanSeriesMvp?.playerName === input.playerName && aw.koreanSeriesMvp.teamId === input.teamId) ksMvpCount += 1;
    for (const gg of aw.goldenGloves ?? []) {
      if ((player && gg.playerId === player.id) || (!player && gg.playerName === input.playerName && gg.teamId === input.teamId)) {
        goldenGloveCount += 1;
      }
    }
  }
  // 선수 개별 수상 기록(awardHonors)에 저장된 역대 수상도 중복 없이 보강
  const honors = player?.awardHonors ?? [];
  if (mvpCount === 0) {
    mvpCount = honors.filter((h) => h.awardType === 'MVP').length;
  }
  if (ksMvpCount === 0) {
    ksMvpCount = honors.filter((h) => h.awardType === '한국시리즈 MVP').length;
  }
  if (goldenGloveCount === 0) {
    goldenGloveCount = honors.filter((h) => h.awardType === '골든글러브').length;
  }

  let championshipCount = 0;
  const clubChamps = (career.championHistory ?? []).filter((c) => c.championTeamId === input.teamId);
  if (startYear !== null) {
    championshipCount = clubChamps.filter((c) => c.season >= startYear && c.season <= endYear).length;
  } else {
    const parsedChamps = parseSummaryNumber(careerSummary, [/한국시리즈\s*우승\s*(\d+)\s*회/, /우승\s*(\d+)\s*회/]);
    if (parsedChamps !== null) championshipCount = parsedChamps;
  }

  const careerStats = computePlayerRealStats(player, isPitcher, careerSummary);

  // 구단 기존 영구결번 명판 목록 (신규 헌정 번호 제외 · 좌·우 최대 8개 명판에 배치)
  const existingMap = new Map<number, RetiredNumberRecord>();
  for (const rn of career.leagueHistory?.retiredNumbers ?? []) {
    if (rn.teamId !== input.teamId) continue;
    if (rn.number === input.uniformNumber) continue;
    if (!existingMap.has(rn.number)) existingMap.set(rn.number, rn);
  }
  const existingRetiredPlaques: RetiredCeremonyWallPlaque[] = Array.from(existingMap.values())
    .sort((a, b) => a.retiredSeason - b.retiredSeason || a.number - b.number)
    .slice(-8)
    .map((rn) => ({
      number: rn.number,
      playerName: resolveCustomRetiredLegendName(rn.teamId, rn.number, rn.playerName),
      position: rn.position,
      retiredSeason: rn.retiredSeason,
    }));

  return {
    teamId: input.teamId,
    clubName: resolvedClubName,
    clubShortName: resolvedClubShortName,
    stadiumName,
    theme,
    playerId: player?.id ?? input.playerId,
    playerName: resolvedPlayerName,
    uniformNumber: input.uniformNumber,
    position: input.position,
    isPitcher,
    retiredSeason: input.retiredSeason,
    portraitUrl,
    activePeriodLabel,
    clubTenureLabel,
    championshipCount,
    mvpCount,
    ksMvpCount,
    goldenGloveCount,
    careerStats,
    careerSummary,
    existingRetiredPlaques,
  };
}
