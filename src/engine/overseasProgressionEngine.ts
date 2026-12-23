import { MLB_30_CLUBS_SEED } from '../data/amateurAndOverseasData';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  OverseasCanonicalTier,
  OverseasLeagueLevel,
  OverseasPlayerRecord,
  OverseasSeasonStatLine,
  PlayerTeamHistoryEntry,
} from '../types/kbo';
import { SeededRng } from './rng';

/**
 * 6단계 MLB / 마이너리그 계층 (하위 -> 상위)
 */
export const OVERSEAS_6_TIER_LADDER: OverseasCanonicalTier[] = [
  'Rookie',
  'Single-A',
  'High-A',
  'AA',
  'AAA',
  'MLB',
];

export const OVERSEAS_TIER_DIFFICULTY: Record<OverseasCanonicalTier, number> = {
  Rookie: 57,
  'Single-A': 63,
  'High-A': 69,
  AA: 75,
  AAA: 80,
  MLB: 87,
};

/**
 * 기존 세이브의 'A+' / 'A' 표기를 표준 6단계('High-A' / 'Single-A')로 무손실 정규화
 */
export function normalizeOverseasLeagueLevel(level: OverseasLeagueLevel): OverseasLeagueLevel {
  if (level === 'A+') return 'High-A';
  if (level === 'A') return 'Single-A';
  return level;
}

export function isSixTierOverseasLeague(level: OverseasLeagueLevel): level is OverseasCanonicalTier {
  const norm = normalizeOverseasLeagueLevel(level);
  return (OVERSEAS_6_TIER_LADDER as string[]).includes(norm);
}

export function formatOverseasLeagueLabel(level: OverseasLeagueLevel): string {
  return normalizeOverseasLeagueLevel(level);
}

/**
 * 방출 상태('FA/방출')여도 직전 실제 해외 소속 구단명과 리그 등급을 안전하게 복원
 */
export function resolveLastRealOverseasClubAndLeague(ov: OverseasPlayerRecord): {
  clubName: string;
  league: OverseasLeagueLevel;
} {
  const stripSuffix = (raw: string): string =>
    raw
      .replace(/\s*\((APB|MLB|AAA|AA|High-A|Single-A|Rookie|A\+|A|IL|JPB|JPB2군|NPB|NPB2군|FA\/방출|[^)]*재활)\)\s*$/i, '')
      .trim();

  let clubName = ov.clubName && ov.clubName !== 'FA/방출' ? stripSuffix(ov.clubName) : '';
  if (!clubName) {
    const histClub = (ov.seasonHistory ?? []).find(
      (h) => h.clubName && h.clubName !== 'FA/방출'
    )?.clubName;
    if (histClub) clubName = stripSuffix(histClub.split('→').pop() ?? histClub);
  }
  if (!clubName) {
    for (const ev of ov.transferHistory ?? []) {
      const cand = ev.toClub && ev.toClub !== 'FA/방출' && ev.eventType !== 'KBO복귀' && ev.eventType !== '은퇴'
        ? stripSuffix(ev.toClub)
        : ev.fromClub && ev.fromClub !== 'FA/방출'
          ? stripSuffix(ev.fromClub)
          : '';
      if (cand) {
        clubName = cand;
        break;
      }
    }
  }
  if (!clubName) clubName = '해외 구단';

  let league: OverseasLeagueLevel =
    ov.league && ov.league !== 'FA/방출' ? normalizeOverseasLeagueLevel(ov.league) : 'AAA';
  if (ov.league === 'FA/방출') {
    const histLv = (ov.seasonHistory ?? []).find((h) => h.league && h.league !== 'FA/방출')?.league;
    const evLv = (ov.transferHistory ?? []).find(
      (ev) => ev.fromLeague && ev.fromLeague !== 'FA/방출'
    )?.fromLeague;
    league = normalizeOverseasLeagueLevel(
      histLv ?? evLv ?? (ov.mlbDebutSeason ? 'MLB' : 'AAA')
    );
  }

  return { clubName, league };
}

/**
 * 시뮬레이션 중 거친 MLB/마이너 타 구단 이적 이력을 KBO 복귀 선수의 careerTeamHistory에 순서대로 병합
 */
export function syncOverseasClubsIntoCareerHistoryInPlace(
  history: PlayerTeamHistoryEntry[],
  ov: OverseasPlayerRecord,
  returnSeason: number
): void {
  const stripSuffix = (raw: string): string =>
    raw
      .replace(/\s*\((APB|MLB|AAA|AA|High-A|Single-A|Rookie|A\+|A|IL|JPB|JPB2군|NPB|NPB2군|FA\/방출|[^)]*재활)\)\s*$/i, '')
      .trim();

  // seasonHistory + transferHistory에서 연도순 해외 구단 체류 구간 수집
  const stints: Array<{ club: string; season: number; isMlb: boolean; order: number }> = [];
  let seq = 0;
  const ascSeasons = [...(ov.seasonHistory ?? [])].sort((a, b) => a.season - b.season);
  for (const h of ascSeasons) {
    if (!h.clubName || h.clubName === 'FA/방출') continue;
    const isMlb = normalizeOverseasLeagueLevel(h.league) === 'MLB';
    for (const part of h.clubName.split('→')) {
      const cleaned = stripSuffix(part);
      if (cleaned && cleaned !== 'FA/방출') {
        stints.push({ club: cleaned, season: h.season, isMlb, order: seq++ });
      }
    }
  }
  const ascEvents = [...(ov.transferHistory ?? [])].sort(
    (a, b) => a.season - b.season || a.date.localeCompare(b.date)
  );
  for (const ev of ascEvents) {
    if (ev.eventType !== '트레이드' && ev.eventType !== '이적' && ev.eventType !== '재계약' && ev.eventType !== '계약') {
      continue;
    }
    const cleaned = stripSuffix(ev.toClub ?? '');
    if (!cleaned || cleaned === 'FA/방출' || cleaned === '은퇴') continue;
    const isMlb = ev.toLeague ? normalizeOverseasLeagueLevel(ev.toLeague) === 'MLB' : false;
    stints.push({ club: cleaned, season: ev.season, isMlb, order: seq++ });
  }
  stints.sort((a, b) => a.season - b.season || a.order - b.order);

  // 기존 history의 한글/영문 구단명과 체류 구간 비교해 중복 방지 및 재입단(리턴 스틴트) 보존
  const mergedNew: Array<{ club: string; fromSeason: number; toSeason: number; isMlb: boolean }> = [];
  for (const st of stints) {
    if (st.season >= returnSeason) continue;
    const lastNew = mergedNew[mergedNew.length - 1];
    if (lastNew && lastNew.club === st.club) {
      lastNew.toSeason = Math.max(lastNew.toSeason, st.season);
      lastNew.isMlb = lastNew.isMlb || st.isMlb;
      continue;
    }
    const matchingExisting = history.find(
      (h) =>
        (stripSuffix(h.teamLabel) === st.club ||
          (h.mlbTeamName && stripSuffix(h.mlbTeamName) === st.club)) &&
        st.season >= h.fromSeason &&
        st.season <= (h.toSeason ?? h.fromSeason) + 1
    );
    if (matchingExisting) {
      matchingExisting.toSeason = Math.max(matchingExisting.toSeason ?? matchingExisting.fromSeason, st.season);
      continue;
    }
    mergedNew.push({
      club: st.club,
      fromSeason: st.season,
      toSeason: st.season,
      isMlb: st.isMlb,
    });
  }

  for (const item of mergedNew) {
    const prev = history[history.length - 1];
    if (prev && !prev.toSeason) {
      prev.toSeason = Math.max(prev.fromSeason, item.fromSeason - 1);
    }
    history.push({
      teamLabel: item.club,
      league: item.isMlb ? 'MLB' : '해외',
      mlbTeamName: item.isMlb ? item.club : undefined,
      fromSeason: item.fromSeason,
      toSeason: Math.max(item.fromSeason, Math.min(returnSeason - 1, item.toSeason)),
      note: item.isMlb ? 'APB 이적 활약' : '해외 리그 활약',
    });
  }
}

/**
 * MLB 현역으로 복귀/재계약한 해외파를 미체결 KBO 해외 복귀 시장(overseasReturnPool)에서 즉시 제거
 */
function pruneUnsignedReturnPoolForPlayerInPlace(
  career: CareerSave,
  ov: OverseasPlayerRecord
): void {
  if (!career.overseasReturnPool || career.overseasReturnPool.length === 0) return;
  career.overseasReturnPool = career.overseasReturnPool.filter(
    (c) =>
      c.signed ||
      !((c.permanentId && c.permanentId === ov.permanentId) || c.playerName === ov.name)
  );
}

function addYearsIso(isoDate: string, years: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const ny = (y || 2027) + years;
  return `${ny}-${String(m || 1).padStart(2, '0')}-${String(d || 1).padStart(2, '0')}`;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const t1 = Date.parse(fromIso);
  const t2 = Date.parse(toIso);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.max(0, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

function createEmptyLevelStatLine(
  season: number,
  league: OverseasLeagueLevel,
  clubName: string,
  role: '투수' | '타자'
): OverseasSeasonStatLine {
  return {
    season,
    league,
    clubName,
    g: 0,
    ...(role === '타자'
      ? { pa: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, sb: 0, avg: 0, obp: 0, slg: 0, ops: 0 }
      : { w: 0, l: 0, sv: 0, hld: 0, ip: 0, so: 0, er: 0, hAllowed: 0, bbAllowed: 0, era: 0, whip: 0 }),
  };
}

function computeBatterRatesInPlace(st: OverseasSeasonStatLine): void {
  const ab = Math.max(0, st.ab ?? Math.round((st.g ?? 0) * 3.7));
  const h = Math.max(0, st.h ?? 0);
  const bb = Math.max(0, st.bb ?? Math.round(ab * 0.095));
  const pa = Math.max(ab + bb, st.pa ?? ab + bb);
  const hr = Math.max(0, st.hr ?? 0);
  st.ab = ab;
  st.bb = bb;
  st.pa = pa;
  st.avg = ab > 0 ? Number(Math.min(0.45, h / ab).toFixed(3)) : 0;
  st.obp = pa > 0 ? Number(Math.min(0.54, (h + bb) / pa).toFixed(3)) : 0;
  // Estimate extra bases realistically from HR & H without inflating SLG
  const tb = h + hr * 3 + Math.round(Math.max(0, h - hr) * 0.24);
  st.slg = ab > 0 ? Number(Math.min(0.85, tb / ab).toFixed(3)) : 0;
  st.ops = Number(((st.obp ?? 0) + (st.slg ?? 0)).toFixed(3));
}

function computePitcherRatesInPlace(st: OverseasSeasonStatLine): void {
  const ip = Math.max(0, st.ip ?? 0);
  const er = Math.max(0, st.er ?? (ip > 0 ? ((st.era ?? 3.8) * ip) / 9 : 0));
  const hAl = Math.max(0, st.hAllowed ?? Math.round(ip * 0.88));
  const bbAl = Math.max(0, st.bbAllowed ?? Math.round(ip * 0.34));
  st.ip = Number(ip.toFixed(1));
  st.er = Number(er.toFixed(2));
  st.hAllowed = hAl;
  st.bbAllowed = bbAl;
  st.era = ip > 0 ? Number(Math.min(18.0, (er * 9) / ip).toFixed(2)) : 0;
  st.whip = ip > 0 ? Number(Math.min(4.5, (hAl + bbAl) / ip).toFixed(2)) : 0;
}

function mergeStatLineIntoCareerInPlace(
  target: OverseasSeasonStatLine,
  delta: OverseasSeasonStatLine,
  role: '투수' | '타자'
): void {
  target.g = (target.g ?? 0) + (delta.g ?? 0);
  if (role === '타자') {
    const dAb = delta.ab ?? Math.round((delta.g ?? 0) * 3.7);
    const dBb = delta.bb ?? Math.round(dAb * 0.095);
    const dPa = delta.pa ?? dAb + dBb;
    target.pa = (target.pa ?? 0) + dPa;
    target.ab = (target.ab ?? 0) + dAb;
    target.h = (target.h ?? 0) + (delta.h ?? 0);
    target.hr = (target.hr ?? 0) + (delta.hr ?? 0);
    target.rbi = (target.rbi ?? 0) + (delta.rbi ?? 0);
    target.bb = (target.bb ?? 0) + dBb;
    target.sb = (target.sb ?? 0) + (delta.sb ?? 0);
    computeBatterRatesInPlace(target);
  } else {
    const dIp = delta.ip ?? 0;
    const dEr = delta.er ?? (dIp > 0 ? ((delta.era ?? 3.8) * dIp) / 9 : 0);
    const dHAl = delta.hAllowed ?? Math.round(dIp * 0.88);
    const dBbAl = delta.bbAllowed ?? Math.round(dIp * 0.34);
    target.w = (target.w ?? 0) + (delta.w ?? 0);
    target.l = (target.l ?? 0) + (delta.l ?? 0);
    target.sv = (target.sv ?? 0) + (delta.sv ?? 0);
    target.hld = (target.hld ?? 0) + (delta.hld ?? 0);
    target.ip = Number(((target.ip ?? 0) + dIp).toFixed(1));
    target.so = (target.so ?? 0) + (delta.so ?? 0);
    target.er = Number(((target.er ?? 0) + dEr).toFixed(2));
    target.hAllowed = (target.hAllowed ?? 0) + dHAl;
    target.bbAllowed = (target.bbAllowed ?? 0) + dBbAl;
    computePitcherRatesInPlace(target);
  }
}

/**
 * 구단별 간소화 로스터 경쟁도 산출 (대형 빅마켓·우승권 구단은 경쟁 치열, 리빌딩 구단은 여유)
 */
export function inferClubRosterCompetition(clubName: string): '여유' | '보통' | '치열' {
  if (
    /다저스|양키스|애틀랜타|필리스|메츠|애스트로스|파드리스|레인저스/.test(clubName)
  ) {
    return '치열';
  }
  if (
    /애슬레틱스|화이트삭스|로키스|말린스|내셔널스|파이리츠|로열스|에인절스/.test(clubName)
  ) {
    return '여유';
  }
  return '보통';
}

/**
 * 성적·나이·오버롤·잠재력·계약 조건에 따른 6단계 시작 리그 결정
 * - 고교·대학 해외 아마추어 계약 선수는 반드시 하위 마이너(Rookie / Single-A)부터 성장
 * - KBO 포스팅·FA 메이저 보장 계약 스타는 MLB 또는 AAA부터 시작
 */
export function determineInitialOverseasLeague(params: {
  originCategory: OverseasPlayerRecord['originCategory'];
  age: number;
  ability: number;
  potential: number;
  annualSalaryUsdThousands?: number;
  guaranteedUsdMillions?: number;
  schoolType?: '고교' | '대학';
  clubName?: string;
}): {
  league: OverseasCanonicalTier;
  contractType: NonNullable<OverseasPlayerRecord['contractType']>;
  minorOptionsRemaining: number;
  rosterCompetition: '여유' | '보통' | '치열';
} {
  const {
    originCategory,
    age,
    ability,
    potential,
    annualSalaryUsdThousands = 80,
    guaranteedUsdMillions,
    schoolType,
    clubName = '',
  } = params;
  const rosterCompetition = inferClubRosterCompetition(clubName);

  // 1) 고교·대학 해외 아마추어 직행 선수 -> 하위 마이너리그(Rookie / Single-A)부터 시작
  if (originCategory === '아마추어직행') {
    const isCollege = schoolType === '대학' || age >= 21;
    let league: OverseasCanonicalTier = 'Rookie';
    if (isCollege && ability >= 56) {
      league = ability >= 63 ? 'High-A' : 'Single-A';
    } else if (ability >= 60 && potential >= 88) {
      league = 'Single-A';
    } else {
      league = 'Rookie';
    }
    return {
      league,
      contractType: '국제아마추어',
      minorOptionsRemaining: 3,
      rosterCompetition,
    };
  }

  // 2) KBO 포스팅·FA 해외 진출 선수 -> 계약 규모 + OVR + 구단 로스터 경쟁 반영 (MLB 빅리그 개막 로스터 직행 문턱 현실화)
  const totalM = guaranteedUsdMillions ?? (annualSalaryUsdThousands / 1000) * 2;
  const isMajorGuaranteed = totalM >= 15 || annualSalaryUsdThousands >= 4500;
  const isSplit = !isMajorGuaranteed && (totalM >= 2.5 || annualSalaryUsdThousands >= 1200);

  if (isMajorGuaranteed) {
    const compAdj = rosterCompetition === '치열' ? 3 : rosterCompetition === '여유' ? -2 : 0;
    const league: OverseasCanonicalTier = ability >= 86 + compAdj ? 'MLB' : 'AAA';
    return {
      league,
      contractType: '메이저보장',
      minorOptionsRemaining: age >= 29 || totalM >= 28 ? 0 : 2,
      rosterCompetition,
    };
  }

  if (isSplit) {
    const league: OverseasCanonicalTier =
      ability >= 88 && rosterCompetition === '여유' ? 'MLB' : ability >= 78 ? 'AAA' : 'AA';
    return {
      league,
      contractType: '스플릿',
      minorOptionsRemaining: 3,
      rosterCompetition,
    };
  }

  const league: OverseasCanonicalTier =
    ability >= 77 ? 'AAA' : ability >= 71 ? 'AA' : 'High-A';
  return {
    league,
    contractType: '마이너계약',
    minorOptionsRemaining: 3,
    rosterCompetition,
  };
}

/**
 * 기존 세이브의 해외파 선수 레코드를 6단계 시스템으로 안전하게 정규화 (기존 데이터 100% 보존)
 */
export function ensureOverseasProgressionFieldsInPlace(
  ov: OverseasPlayerRecord,
  currentSeason: number
): void {
  ov.league = normalizeOverseasLeagueLevel(ov.league);
  if (ov.rehabFromLeague) {
    ov.rehabFromLeague = normalizeOverseasLeagueLevel(ov.rehabFromLeague);
  }
  if (ov.currentSeasonStats) {
    ov.currentSeasonStats.league = normalizeOverseasLeagueLevel(ov.currentSeasonStats.league);
    if (ov.role === '타자' && ov.currentSeasonStats.g > 0 && ov.currentSeasonStats.obp === undefined) {
      computeBatterRatesInPlace(ov.currentSeasonStats);
    } else if (ov.role === '투수' && (ov.currentSeasonStats.ip ?? 0) > 0 && ov.currentSeasonStats.whip === undefined) {
      computePitcherRatesInPlace(ov.currentSeasonStats);
    }
  }

  if (ov.seasonHistory) {
    for (const h of ov.seasonHistory) {
      h.league = normalizeOverseasLeagueLevel(h.league);
      if (ov.role === '타자' && h.g > 0 && h.obp === undefined) {
        computeBatterRatesInPlace(h);
      } else if (ov.role === '투수' && (h.ip ?? 0) > 0 && h.whip === undefined) {
        computePitcherRatesInPlace(h);
      }
    }
  }

  if (!ov.rosterCompetition) {
    ov.rosterCompetition = inferClubRosterCompetition(ov.clubName);
  }
  if (!ov.contractType) {
    if (ov.originCategory === '아마추어직행' && ov.annualSalaryUsdThousands < 500) {
      ov.contractType = '국제아마추어';
    } else if (ov.annualSalaryUsdThousands >= 3000) {
      ov.contractType = '메이저보장';
    } else if (ov.annualSalaryUsdThousands >= 750) {
      ov.contractType = '스플릿';
    } else {
      ov.contractType = '마이너계약';
    }
  }
  if (ov.minorOptionsRemaining === undefined) {
    ov.minorOptionsRemaining =
      ov.contractType === '메이저보장' && ov.annualSalaryUsdThousands >= 8000
        ? 0
        : ov.league === 'MLB'
          ? 2
          : 3;
  }
  if (ov.daysAtCurrentLevel === undefined) {
    ov.daysAtCurrentLevel = 0;
  }

  // 시즌 리그별 성적 초기화
  if (!ov.seasonStatsByLevel) {
    ov.seasonStatsByLevel = {};
    if (isSixTierOverseasLeague(ov.league) || ov.league === 'NPB' || ov.league === 'NPB2군') {
      ov.seasonStatsByLevel[ov.league] = {
        ...createEmptyLevelStatLine(currentSeason, ov.league, ov.clubName, ov.role),
        ...(ov.currentSeasonStats ?? {}),
        season: currentSeason,
        league: ov.league,
        clubName: ov.clubName,
      };
    }
  } else {
    // Normalize any legacy A+ / A keys in seasonStatsByLevel
    for (const key of Object.keys(ov.seasonStatsByLevel) as OverseasLeagueLevel[]) {
      const norm = normalizeOverseasLeagueLevel(key);
      if (norm !== key) {
        const val = ov.seasonStatsByLevel[key];
        if (val) {
          val.league = norm;
          ov.seasonStatsByLevel[norm] = val;
        }
        delete ov.seasonStatsByLevel[key];
      }
    }
  }

  // 통산 리그별 성적 초기화 (기존 seasonHistory + 당해 currentSeasonStats 기반 무손실 집계)
  if (!ov.careerStatsByLevel) {
    ov.careerStatsByLevel = {};
    for (const h of ov.seasonHistory ?? []) {
      const lv = normalizeOverseasLeagueLevel(h.league);
      if (!ov.careerStatsByLevel[lv]) {
        ov.careerStatsByLevel[lv] = createEmptyLevelStatLine(h.season, lv, h.clubName, ov.role);
      }
      mergeStatLineIntoCareerInPlace(ov.careerStatsByLevel[lv]!, h, ov.role);
    }
    if (ov.currentSeasonStats && ov.currentSeasonStats.g > 0) {
      const lv = normalizeOverseasLeagueLevel(ov.currentSeasonStats.league);
      if (!ov.careerStatsByLevel[lv]) {
        ov.careerStatsByLevel[lv] = createEmptyLevelStatLine(currentSeason, lv, ov.clubName, ov.role);
      }
      mergeStatLineIntoCareerInPlace(ov.careerStatsByLevel[lv]!, ov.currentSeasonStats, ov.role);
    }
  }
}

function pushOverseasNews(
  career: CareerSave,
  article: {
    date: string;
    category: '이적·계약' | 'MLB소식' | '국제·병역' | '구단사건' | '수상·이달의선수';
    headline: string;
    body: string;
    isHighlight?: boolean;
  }
): void {
  career.newsFeed = [
    {
      id: `news-ov-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      season:
        career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
          ? career.season + 1
          : career.season,
      ...article,
    },
    ...(career.newsFeed ?? []),
  ].slice(0, 120);
}

/**
 * 해외파 당해 시즌 컨디션/폼 편차 산출 (현실적인 슬럼프 시즌 ~24%, 커리어하이 ~20%, 보통 ~56%)
 */
export function rollOverseasSeasonFormOffset(
  ov: OverseasPlayerRecord,
  rng: SeededRng
): number {
  const slumpProb =
    ov.age >= 32
      ? 0.34
      : ov.rosterCompetition === '치열'
        ? 0.28
        : 0.24;
  const hotProb = ov.age <= 28 ? 0.22 : 0.16;
  const r = rng.next();
  if (r < slumpProb) {
    // 부진 시즌 (-1.05 ~ -1.80)
    return Number((-1.05 - rng.next() * 0.75).toFixed(2));
  }
  if (r < slumpProb + hotProb) {
    // 커리어하이 / 호성적 시즌 (+0.70 ~ +1.35)
    return Number((0.7 + rng.next() * 0.65).toFixed(2));
  }
  // 일반 시즌 (-0.55 ~ +0.55)
  return Number(((rng.next() - 0.5) * 1.1).toFixed(2));
}

export interface CompletedOverseasSeasonEval {
  grade: '호성적' | '무난' | '부진' | '극심부진' | '표본부족';
  playedMlb: boolean;
  primaryLevel: OverseasLeagueLevel;
  summary: string;
}

/**
 * 시즌 종료 직전(아카이브 전) 해외파 선수의 해당 시즌 성적 평가
 */
export function evaluateCompletedOverseasSeason(
  ov: OverseasPlayerRecord
): CompletedOverseasSeasonEval {
  const byLevel = ov.seasonStatsByLevel ?? {};
  const mlbLine = byLevel.MLB;
  const aaaLine = byLevel.AAA;
  const activeNorm = normalizeOverseasLeagueLevel(ov.league);
  const activeLine = byLevel[activeNorm] ?? ov.currentSeasonStats;

  const hasMlbSample =
    mlbLine &&
    (ov.role === '타자'
      ? (mlbLine.pa ?? (mlbLine.g ?? 0) * 3.8) >= 45
      : (mlbLine.ip ?? 0) >= 14);
  const primaryLine = hasMlbSample ? mlbLine! : (aaaLine && (aaaLine.g ?? 0) >= 15 ? aaaLine : activeLine);
  const primaryLevel = primaryLine ? normalizeOverseasLeagueLevel(primaryLine.league) : activeNorm;
  const playedMlb = Boolean(hasMlbSample);

  const sufficientSample =
    Boolean(primaryLine) &&
    (ov.role === '투수'
      ? (primaryLine!.ip ?? 0) >= 14 || (primaryLine!.g ?? 0) >= 8
      : (primaryLine!.g ?? 0) >= 8);
  if (!sufficientSample) {
    return {
      grade: '표본부족',
      playedMlb,
      primaryLevel,
      summary: `${primaryLevel} 출전 표본 부족`,
    };
  }

  if (ov.role === '타자') {
    const avg = primaryLine.avg ?? 0;
    const ops = primaryLine.ops ?? 0;
    const hr = primaryLine.hr ?? 0;
    const summary = `${primaryLevel} ${primaryLine.g}G 타율 ${avg.toFixed(3)} ${hr}HR OPS ${ops.toFixed(3)}`;
    if (playedMlb) {
      if (ops >= 0.785) return { grade: '호성적', playedMlb, primaryLevel, summary };
      if (ops >= 0.670) return { grade: '무난', playedMlb, primaryLevel, summary };
      if (ops >= 0.610) return { grade: '부진', playedMlb, primaryLevel, summary };
      return { grade: '극심부진', playedMlb, primaryLevel, summary };
    }
    if (ops >= 0.835) return { grade: '호성적', playedMlb, primaryLevel, summary };
    if (ops >= 0.705) return { grade: '무난', playedMlb, primaryLevel, summary };
    if (ops >= 0.640) return { grade: '부진', playedMlb, primaryLevel, summary };
    return { grade: '극심부진', playedMlb, primaryLevel, summary };
  }

  const ip = primaryLine.ip ?? 0;
  const era = primaryLine.era ?? 4.2;
  const whip = primaryLine.whip ?? 1.3;
  const summary = `${primaryLevel} ${primaryLine.g}G ${ip.toFixed(1)}IP ERA ${era.toFixed(2)} WHIP ${whip.toFixed(2)}`;
  if (playedMlb) {
    if (era <= 3.55 && whip <= 1.22) return { grade: '호성적', playedMlb, primaryLevel, summary };
    if (era <= 4.45) return { grade: '무난', playedMlb, primaryLevel, summary };
    if (era <= 5.30) return { grade: '부진', playedMlb, primaryLevel, summary };
    return { grade: '극심부진', playedMlb, primaryLevel, summary };
  }
  if (era <= 3.40) return { grade: '호성적', playedMlb, primaryLevel, summary };
  if (era <= 4.35) return { grade: '무난', playedMlb, primaryLevel, summary };
  if (era <= 5.25) return { grade: '부진', playedMlb, primaryLevel, summary };
  return { grade: '극심부진', playedMlb, primaryLevel, summary };
}

/**
 * 현 소속 구단 합류 후 지난 일수 (승격·강등·같은 팀 재계약은 제외, 기록이 없으면 Infinity)
 */
export function daysSinceJoinedOverseasClub(ov: OverseasPlayerRecord, isoDate: string): number {
  const clubOf = (s?: string) => (s ?? '').split(' (')[0].trim();
  let latest = '';
  for (const h of ov.transferHistory ?? []) {
    if (!['계약', '이적', '트레이드', '재계약'].includes(h.eventType) || !h.date) continue;
    const to = clubOf(h.toClub);
    if (!to || to === 'FA/방출' || to === clubOf(h.fromClub)) continue;
    if (h.date > latest) latest = h.date;
  }
  return latest ? daysBetweenIso(latest, isoDate) : Infinity;
}

/** 이적 후 이 기간에는 부진 이적(DFA)을 다시 검토하지 않음 — 이적 전 누적 성적으로 매달 팀을 옮기던 문제 방지 */
export const OVERSEAS_DFA_GRACE_DAYS = 180;
/** 합류 후 이 기간에는 구단 간 트레이드를 하지 않음 */
export const OVERSEAS_TRADE_COOLDOWN_DAYS = 540;

/**
 * MLB 구단 간 트레이드 · 웨이버 클레임 · FA 이적 공용 처리
 */
export function executeMlbClubTransferInPlace(
  career: CareerSave,
  ov: OverseasPlayerRecord,
  rng: SeededRng,
  newClub: string,
  isoDate: string,
  opts: {
    eventType: '트레이드' | '이적' | '재계약';
    targetLeague?: OverseasCanonicalTier;
    contractYearsRemaining?: number;
    annualSalaryUsdThousands?: number;
    contractType?: NonNullable<OverseasPlayerRecord['contractType']>;
    minorOptionsRemaining?: number;
    note: string;
    headline: string;
    body: string;
    isHighlight?: boolean;
  }
): void {
  const oldClub = ov.clubName;
  const oldLeague = normalizeOverseasLeagueLevel(ov.league);
  const nextLeague: OverseasLeagueLevel = opts.targetLeague ?? oldLeague;

  ov.clubName = newClub;
  ov.league = nextLeague;
  ov.rosterCompetition = inferClubRosterCompetition(newClub);
  if (opts.contractYearsRemaining !== undefined) {
    ov.contractYearsRemaining = opts.contractYearsRemaining;
  }
  if (opts.annualSalaryUsdThousands !== undefined) {
    ov.annualSalaryUsdThousands = opts.annualSalaryUsdThousands;
  }
  if (opts.contractType !== undefined) {
    ov.contractType = opts.contractType;
  }
  if (opts.minorOptionsRemaining !== undefined) {
    ov.minorOptionsRemaining = opts.minorOptionsRemaining;
  }
  ov.status = '현역';
  ov.overseasContractEndDate = undefined;
  ov.domesticEligibleDate = undefined;
  ov.returnRestrictionActive = false;
  pruneUnsignedReturnPoolForPlayerInPlace(career, ov);
  ov.lastMovementDate = isoDate;
  if (nextLeague !== oldLeague) {
    ov.daysAtCurrentLevel = 0;
  }
  if (nextLeague === 'MLB' && !ov.mlbDebutSeason) {
    ov.mlbDebutSeason = career.season;
  }

  // 새 팀 이적 시 환경 변화로 컨디션 재설정 (약간 긍정 보정)
  ov.seasonFormOffset = Number(
    Math.min(1.35, Math.max(-1.4, rollOverseasSeasonFormOffset(ov, rng) + 0.25)).toFixed(2)
  );

  if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
  if (isSixTierOverseasLeague(nextLeague)) {
    const existingLine = ov.seasonStatsByLevel[nextLeague];
    if (existingLine && existingLine.g > 0 && oldClub && oldClub !== newClub && oldClub !== 'FA/방출') {
      const parts = existingLine.clubName.split('→').filter(Boolean);
      const lastPart = parts[parts.length - 1];
      if (lastPart !== newClub) {
        existingLine.clubName = `${existingLine.clubName || oldClub}→${newClub}`;
      }
    } else if (!existingLine) {
      ov.seasonStatsByLevel[nextLeague] = createEmptyLevelStatLine(
        career.season,
        nextLeague,
        newClub,
        ov.role
      );
    } else {
      existingLine.clubName = newClub;
    }
    ov.currentSeasonStats = { ...ov.seasonStatsByLevel[nextLeague]! };
  } else {
    ov.currentSeasonStats.clubName = newClub;
  }

  ov.transferHistory.unshift({
    date: isoDate,
    season: career.season,
    eventType: opts.eventType,
    fromClub: oldClub === 'FA/방출' ? 'FA/방출' : `${oldClub} (${oldLeague})`,
    toClub: `${newClub} (${nextLeague})`,
    fromLeague: oldLeague,
    toLeague: nextLeague,
    note: opts.note,
  });

  pushOverseasNews(career, {
    date: isoDate,
    category: 'MLB소식',
    headline: opts.headline,
    body: opts.body,
    isHighlight: opts.isHighlight ?? (nextLeague === 'MLB' || oldLeague === 'MLB'),
  });
}

/**
 * 14일 구간 해외파 성적 시뮬레이션 (현재 소속 리그의 seasonStatsByLevel & careerStatsByLevel에 별도 누적)
 */
function simulate14DaysStatsInPlace(
  ov: OverseasPlayerRecord,
  rng: SeededRng,
  season: number,
  activeLevel: OverseasCanonicalTier
): OverseasSeasonStatLine {
  if (ov.seasonFormOffset === undefined) {
    ov.seasonFormOffset = rollOverseasSeasonFormOffset(ov, rng);
  }
  const diff = OVERSEAS_TIER_DIFFICULTY[activeLevel];
  // MLB 첫 시즌 적응 벽 (구속·이동거리·로스터 경쟁) 반영
  const mlbRookieWall = activeLevel === 'MLB' && ov.mlbDebutSeason === season && ov.ability < 88 ? -0.18 : 0;
  // 선수 기량 + 시즌 컨디션(슬럼프/커리어하이) + 14일 단기 기복 반영
  const edge =
    (ov.ability - diff) / 10.5 +
    mlbRookieWall +
    ov.seasonFormOffset * 0.52 +
    (rng.next() - 0.5) * 0.42;

  // MLB 입지 점수(주전 / 플래툰·준주전 / 백업·추격조) — 능력치·구단 경쟁도·계약·MLB 성적 기반
  const existingMlb = ov.seasonStatsByLevel?.MLB;
  const compRoleAdj = ov.rosterCompetition === '치열' ? -3.5 : ov.rosterCompetition === '여유' ? 2.0 : 0;
  const contractRoleAdj =
    ov.contractType === '메이저보장' && ov.annualSalaryUsdThousands >= 10000
      ? 3.5
      : ov.contractType === '메이저보장'
        ? 1.0
        : -2.5;
  const mlbPerfAdj =
    activeLevel === 'MLB'
      ? ov.role === '타자'
        ? existingMlb && (existingMlb.pa ?? 0) >= 45
          ? Math.max(-5, Math.min(5, ((existingMlb.ops ?? 0.72) - 0.74) * 18))
          : 0
        : existingMlb && (existingMlb.ip ?? 0) >= 15
          ? Math.max(-5, Math.min(5, (4.1 - (existingMlb.era ?? 4.1)) * 2.2))
          : 0
      : 0;
  const mlbRoleScore = ov.ability + compRoleAdj + contractRoleAdj + mlbPerfAdj;
  const mlbStanding: 'STARTER' | 'PLATOON' | 'BENCH' =
    mlbRoleScore >= 87.5 ? 'STARTER' : mlbRoleScore >= 82.5 ? 'PLATOON' : 'BENCH';

  if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
  if (!ov.careerStatsByLevel) ov.careerStatsByLevel = {};

  if (!ov.seasonStatsByLevel[activeLevel]) {
    ov.seasonStatsByLevel[activeLevel] = createEmptyLevelStatLine(season, activeLevel, ov.clubName, ov.role);
  }
  if (!ov.careerStatsByLevel[activeLevel]) {
    ov.careerStatsByLevel[activeLevel] = createEmptyLevelStatLine(season, activeLevel, ov.clubName, ov.role);
  }

  const delta = createEmptyLevelStatLine(season, activeLevel, ov.clubName, ov.role);

  if (ov.role === '타자') {
    const addG =
      ov.status === '재활경기'
        ? rng.int(3, 5)
        : activeLevel === 'MLB'
          ? mlbStanding === 'STARTER'
            ? rng.int(10, 12)
            : mlbStanding === 'PLATOON'
              ? rng.int(6, 9)
              : rng.int(3, 6)
          : rng.int(9, 12);
    const paPerGame =
      activeLevel === 'MLB'
        ? mlbStanding === 'STARTER'
          ? 3.95 + rng.next() * 0.45
          : mlbStanding === 'PLATOON'
            ? 3.15 + rng.next() * 0.65
            : 2.15 + rng.next() * 0.9
        : 3.9 + rng.next() * 0.5;
    const addPa = Math.max(addG, Math.round(addG * paPerGame));
    const walkRate = Math.max(0.038, Math.min(0.18, 0.084 + edge * 0.022 + (rng.next() - 0.5) * 0.026));
    const addBb = Math.max(0, Math.round(addPa * walkRate));
    const addAb = Math.max(addG, addPa - addBb);
    const expectedAvg = Math.max(0.14, Math.min(0.385, 0.252 + edge * 0.044 + (rng.next() - 0.5) * 0.064));
    const addH = Math.min(addAb, Math.max(0, Math.round(addAb * expectedAvg)));
    const hrPerG = Math.max(0.012, (activeLevel === 'MLB' ? 0.095 : 0.105) + edge * 0.068 + (rng.next() - 0.46) * 0.06);
    const addHR = Math.min(addH, Math.max(0, Math.round(addG * hrPerG)));
    const addRBI = Math.max(addHR, Math.round(addHR * 1.85 + addH * 0.34));
    const addSB =
      ov.position === 'CF' || ov.position === 'SS' || ov.position === '2B'
        ? rng.int(0, mlbStanding === 'BENCH' && activeLevel === 'MLB' ? 2 : 3)
        : rng.next() < 0.24
          ? 1
          : 0;

    delta.g = addG;
    delta.pa = addPa;
    delta.ab = addAb;
    delta.h = addH;
    delta.bb = addBb;
    delta.hr = addHR;
    delta.rbi = addRBI;
    delta.sb = addSB;
    computeBatterRatesInPlace(delta);
  } else {
    const isStarter = ov.position === 'SP';
    const useAsMlbLongReliever = activeLevel === 'MLB' && isStarter && mlbStanding === 'BENCH';
    // 현실적인 MLB/마이너 투수 단일 시즌 총 등판 상한 (선발 34G · 롱릴리프 52G · 불펜/마무리 75G)
    const totalSeasonPitcherG = Object.values(ov.seasonStatsByLevel).reduce(
      (sum, line) => sum + (line?.g ?? 0),
      0
    );
    const maxSeasonPitcherG = useAsMlbLongReliever ? 52 : isStarter ? 34 : 75;
    const rawAddG =
      ov.status === '재활경기'
        ? isStarter
          ? 2
          : 3
        : useAsMlbLongReliever
          ? rng.int(2, 4)
          : isStarter
            ? activeLevel === 'MLB' && mlbStanding === 'PLATOON'
              ? rng.int(1, 2)
              : rng.next() < 0.55
                ? 2
                : 3
            : activeLevel === 'MLB' && mlbStanding === 'BENCH'
              ? rng.int(2, 4)
              : rng.int(4, 6);
    const addG = Math.max(0, Math.min(maxSeasonPitcherG - totalSeasonPitcherG, rawAddG));
    const addIp =
      addG === 0
        ? 0
        : useAsMlbLongReliever
          ? Number((addG * (1.4 + rng.next() * 1.1)).toFixed(1))
          : isStarter
            ? Number((addG * (activeLevel === 'MLB' && mlbStanding === 'PLATOON' ? 4.2 + rng.next() * 1.2 : 4.7 + rng.next() * 1.4)).toFixed(1))
            : Number((addG * (0.9 + rng.next() * 0.42)).toFixed(1));
    const expectedEra = Math.max(1.4, Math.min(8.5, 4.02 - edge * 0.98 + (rng.next() - 0.5) * 1.2));
    const addEr = Number(Math.max(0, (expectedEra * addIp) / 9).toFixed(2));
    const expectedWhip = Math.max(0.78, Math.min(2.25, 1.29 - edge * 0.22 + (rng.next() - 0.5) * 0.26));
    const totalBaserunners = Math.max(0, Math.round(expectedWhip * addIp));
    const addBbAl = Math.max(0, Math.round(totalBaserunners * Math.max(0.22, Math.min(0.46, 0.32 - edge * 0.04))));
    const addHAl = Math.max(0, totalBaserunners - addBbAl);
    const kPer9 = Math.max(4.8, Math.min(13.5, 8.5 + edge * 1.35 + (rng.next() - 0.5) * 1.5));
    const addSO = Math.max(0, Math.round((kPer9 * addIp) / 9));
    const addW = Math.max(0, Math.round((isStarter && !useAsMlbLongReliever ? 0.36 : 0.12) * addG * Math.max(0.18, 1 + edge * 0.28) * rng.next() * 1.45));
    const addL = Math.max(0, Math.round((isStarter && !useAsMlbLongReliever ? 0.29 : 0.11) * addG * Math.max(0.2, 1 - edge * 0.24) * rng.next() * 1.4));
    const svProb = activeLevel === 'MLB' ? (mlbStanding === 'STARTER' ? 0.65 : mlbStanding === 'PLATOON' ? 0.22 : 0.05) : 0.72;
    const hldProb = activeLevel === 'MLB' ? (mlbStanding === 'STARTER' ? 0.62 : mlbStanding === 'PLATOON' ? 0.38 : 0.12) : 0.65;
    const addSV = addG > 0 && !isStarter && ov.position === 'CL' && rng.next() < svProb ? rng.int(1, Math.min(3, addG)) : 0;
    const addHLD = addG > 0 && !isStarter && ov.position !== 'CL' && rng.next() < hldProb ? rng.int(1, Math.min(2, addG)) : 0;

    delta.g = addG;
    delta.ip = addIp;
    delta.er = addEr;
    delta.hAllowed = addHAl;
    delta.bbAllowed = addBbAl;
    delta.so = addSO;
    delta.w = addW;
    delta.l = addL;
    delta.sv = addSV;
    delta.hld = addHLD;
    computePitcherRatesInPlace(delta);
  }

  const seasonLine = ov.seasonStatsByLevel[activeLevel]!;
  if (!seasonLine.clubName || seasonLine.clubName === 'FA/방출') {
    seasonLine.clubName = ov.clubName;
  }
  mergeStatLineIntoCareerInPlace(seasonLine, delta, ov.role);
  mergeStatLineIntoCareerInPlace(ov.careerStatsByLevel[activeLevel]!, delta, ov.role);

  ov.currentSeasonStats = { ...seasonLine };
  return seasonLine;
}

/**
 * 14일 주기 승격·강등 평가 결과
 * - 타자: 타율(AVG), 출루율(OBP), OPS, 홈런(HR) + 충분한 타석(PA >= 50)
 * - 투수: ERA, WHIP, 탈삼진(SO/K9), 투구 이닝(IP >= 18 선발 / >= 12 불펜)
 * - 뛰어난 성적은 최대 2단계 건너뛰기 승격 허용
 */
export function evaluateOverseasLevelMovement(
  ov: OverseasPlayerRecord,
  levelStats: OverseasSeasonStatLine,
  isoDate: string
): {
  action: 'PROMOTE_2' | 'PROMOTE_1' | 'DEMOTE_1' | 'DFA_RISK' | 'HOLD';
  reason: string;
} {
  const normLeague = normalizeOverseasLeagueLevel(ov.league);
  if (!isSixTierOverseasLeague(normLeague)) {
    return { action: 'HOLD', reason: '비APB 계층' };
  }
  const idx = OVERSEAS_6_TIER_LADDER.indexOf(normLeague);
  const compMod =
    ov.rosterCompetition === '치열' ? 0.025 : ov.rosterCompetition === '여유' ? -0.02 : 0;
  const eraCompMod =
    ov.rosterCompetition === '치열' ? -0.25 : ov.rosterCompetition === '여유' ? 0.25 : 0;

  // 단기간 성적으로 잦은 승격·강등 방지 (최소 28일 쿨다운)
  if (ov.lastMovementDate && daysBetweenIso(ov.lastMovementDate, isoDate) < 28) {
    return { action: 'HOLD', reason: '최근 이동 후 적응 기간(28일 미만)' };
  }

  const tierDiff = OVERSEAS_TIER_DIFFICULTY[normLeague];
  const ovrGap = ov.ability - tierDiff;

  if (ov.role === '타자') {
    const pa = levelStats.pa ?? Math.round((levelStats.g ?? 0) * 4.0);
    const avg = levelStats.avg ?? 0;
    const obp = levelStats.obp ?? 0;
    const ops = levelStats.ops ?? 0;
    const hr = levelStats.hr ?? 0;

    // 최소 타석 표본 충족 확인 (잦은 변동 방지)
    if (pa < 50) {
      return { action: 'HOLD', reason: `표본 부족 (${pa}PA / 기준 50PA)` };
    }

    // 1) 2단계 점프 승격 검토 (단, MLB 직행은 AA 이상에서 KBO MVP급 OVR 84+ 압도적 활약 시에만)
    if (idx <= OVERSEAS_6_TIER_LADDER.length - 3) {
      const targetJumpLevel = OVERSEAS_6_TIER_LADDER[idx + 2];
      const allowedJump =
        targetJumpLevel !== 'MLB' || (ov.ability >= 84 && ov.age >= 21);
      if (
        allowedJump &&
        pa >= (targetJumpLevel === 'MLB' ? 95 : 75) &&
        avg >= 0.330 + compMod &&
        obp >= 0.410 + compMod &&
        ops >= 0.975 + compMod * 1.4 &&
        hr >= Math.max(5, Math.round(pa / 20)) &&
        ovrGap >= 4
      ) {
        return {
          action: 'PROMOTE_2',
          reason: `압도적 타격(${pa}PA 타율 ${avg.toFixed(3)} 출루율 ${obp.toFixed(3)} OPS ${ops.toFixed(3)} ${hr}HR) — 2단계 점프 승격`,
        };
      }
    }

    // 2) 1단계 정상 승격 검토 (AAA → MLB 빅리그 콜업은 충분한 타석·성적·기량 모두 요구)
    if (idx < OVERSEAS_6_TIER_LADDER.length - 1) {
      const nextTier = OVERSEAS_6_TIER_LADDER[idx + 1];
      const minPromoPa = nextTier === 'MLB' ? 85 : 55;
      const mlbMinOvr = ov.rosterCompetition === '치열' ? 80 : ov.rosterCompetition === '여유' ? 76 : 78;
      const promoOps = (nextTier === 'MLB' ? 0.895 : 0.835) + compMod;
      const promoObp = (nextTier === 'MLB' ? 0.375 : 0.352) + compMod * 0.6;
      const promoAvg = (nextTier === 'MLB' ? 0.295 : 0.278) + compMod * 0.5;
      const meetsHr = hr >= (nextTier === 'MLB' ? 5 : 2);
      const meetsMlbTalentBar =
        nextTier !== 'MLB' || ov.ability >= mlbMinOvr || (ops >= 0.965 && pa >= 110);
      const perfPass =
        pa >= minPromoPa &&
        meetsMlbTalentBar &&
        ops >= promoOps &&
        obp >= promoObp &&
        (avg >= promoAvg || meetsHr);
      const ovrPass =
        pa >= minPromoPa &&
        (nextTier !== 'MLB'
          ? ovrGap >= 7 && ops >= promoOps - 0.04
          : ov.ability >= (ov.rosterCompetition === '치열' ? 86 : 84) && ops >= promoOps - 0.035);
      if (perfPass || ovrPass) {
        return {
          action: 'PROMOTE_1',
          reason: `${normLeague} 호성적(${pa}PA 타율 ${avg.toFixed(3)} 출루율 ${obp.toFixed(3)} OPS ${ops.toFixed(3)} ${hr}HR)`,
        };
      }
    }

    // 3) 강등 / DFA 검토 (현실적인 MLB/마이너 부진 기준 적용 — 능력치 열세 선수의 MLB 부진 민감화)
    if (idx > 0 && pa >= 45) {
      const lowOvrMlbAdj = normLeague === 'MLB' && ov.ability < 83 ? 0.025 : 0;
      const demoteOps = (normLeague === 'MLB' ? 0.665 : 0.630) + compMod * 0.8 + lowOvrMlbAdj;
      const demoteObp = (normLeague === 'MLB' ? 0.302 : 0.292) + compMod * 0.4 + lowOvrMlbAdj * 0.5;
      const demoteAvg = (normLeague === 'MLB' ? 0.230 : 0.218) + compMod * 0.4 + lowOvrMlbAdj * 0.5;
      const isSevereSlump = pa >= 45 && ops < (normLeague === 'MLB' ? 0.620 + lowOvrMlbAdj : 0.590);
      const isSustainedSlump =
        pa >= (normLeague === 'MLB' ? 55 : 62) &&
        ops < demoteOps &&
        (avg < demoteAvg || obp < demoteObp);

      if (isSevereSlump || isSustainedSlump) {
        if (
          normLeague === 'MLB' &&
          ov.contractType === '메이저보장' &&
          (ov.minorOptionsRemaining ?? 0) <= 0
        ) {
          // 대형 보장 계약($1,000만 이상)은 충분한 타석 부진(125PA+) 시 DFA/트레이드 검토, 일반 보장 계약은 80PA+
          const minDfaPa = ov.annualSalaryUsdThousands >= 10000 ? 125 : 80;
          const dfaOpsCap = ov.annualSalaryUsdThousands >= 10000 ? 0.635 : demoteOps;
          if (pa >= minDfaPa && ops < dfaOpsCap) {
            return {
              action: 'DFA_RISK',
              reason: `APB 장기 부진(${pa}PA 타율 ${avg.toFixed(3)} 출루율 ${obp.toFixed(3)} OPS ${ops.toFixed(3)}) · 마이너 옵션 소진`,
            };
          }
          return { action: 'HOLD', reason: '고액 보장 계약 선수 부진 관찰 중' };
        }
        return {
          action: 'DEMOTE_1',
          reason: `${normLeague} 성적 부진(${pa}PA 타율 ${avg.toFixed(3)} 출루율 ${obp.toFixed(3)} OPS ${ops.toFixed(3)})`,
        };
      }
    }

    return { action: 'HOLD', reason: '현 리그 유지' };
  }

  // 투수 평가: ERA, WHIP, 탈삼진(SO/K9), 투구 이닝(IP)
  const isStarter = ov.position === 'SP';
  const ip = levelStats.ip ?? 0;
  const minIp = isStarter ? 18 : 11;
  if (ip < minIp) {
    return { action: 'HOLD', reason: `이닝 표본 부족 (${ip.toFixed(1)}IP / 기준 ${minIp}IP)` };
  }
  const era = levelStats.era ?? 4.0;
  const whip = levelStats.whip ?? 1.3;
  const so = levelStats.so ?? 0;
  const k9 = ip > 0 ? (so * 9) / ip : 0;

  // 1) 2단계 점프 승격
  if (idx <= OVERSEAS_6_TIER_LADDER.length - 3) {
    const targetJumpLevel = OVERSEAS_6_TIER_LADDER[idx + 2];
    const allowedJump =
      targetJumpLevel !== 'MLB' || (ov.ability >= 84 && ov.age >= 21);
    if (
      allowedJump &&
      ip >= (targetJumpLevel === 'MLB' ? (isStarter ? 36 : 20) : (isStarter ? 28 : 16)) &&
      era <= 1.95 + eraCompMod &&
      whip <= 0.94 &&
      k9 >= 10.5 &&
      ovrGap >= 4
    ) {
      return {
        action: 'PROMOTE_2',
        reason: `압도적 투구(${ip.toFixed(1)}IP ERA ${era.toFixed(2)} WHIP ${whip.toFixed(2)} ${so}K) — 2단계 점프 승격`,
      };
    }
  }

  // 2) 1단계 정상 승격 (AAA → MLB 빅리그 콜업 문턱 현실화)
  if (idx < OVERSEAS_6_TIER_LADDER.length - 1) {
    const nextTier = OVERSEAS_6_TIER_LADDER[idx + 1];
    const minPromoIp = nextTier === 'MLB' ? (isStarter ? 30 : 18) : (isStarter ? 20 : 12);
    const mlbMinOvr = ov.rosterCompetition === '치열' ? 80 : ov.rosterCompetition === '여유' ? 76 : 78;
    const promoEra = (nextTier === 'MLB' ? 2.65 : 3.10) + eraCompMod;
    const promoWhip = nextTier === 'MLB' ? 1.08 : 1.16;
    const promoK9 = nextTier === 'MLB' ? 9.2 : 8.4;
    const meetsMlbTalentBar =
      nextTier !== 'MLB' || ov.ability >= mlbMinOvr || (era <= 2.00 && whip <= 0.98 && ip >= (isStarter ? 38 : 22));
    const perfPass =
      ip >= minPromoIp && meetsMlbTalentBar && era <= promoEra && whip <= promoWhip && k9 >= promoK9;
    const ovrPass =
      ip >= minPromoIp &&
      (nextTier !== 'MLB'
        ? ovrGap >= 7 && era <= promoEra + 0.4 && whip <= promoWhip + 0.08
        : ov.ability >= (ov.rosterCompetition === '치열' ? 86 : 84) && era <= promoEra + 0.35 && whip <= promoWhip + 0.07);
    if (perfPass || ovrPass) {
      return {
        action: 'PROMOTE_1',
        reason: `${normLeague} 호투(${ip.toFixed(1)}IP ERA ${era.toFixed(2)} WHIP ${whip.toFixed(2)} ${so}K)`,
      };
    }
  }

  // 3) 강등 / DFA 검토
  const demoteMinIp = isStarter ? 20 : 12;
  if (idx > 0 && ip >= (isStarter ? 15 : 10)) {
    const lowOvrMlbEraAdj = normLeague === 'MLB' && ov.ability < 83 ? -0.35 : 0;
    const demoteEra = (normLeague === 'MLB' ? 5.10 : 5.55) + eraCompMod + lowOvrMlbEraAdj;
    const demoteWhip = normLeague === 'MLB' ? 1.44 : 1.50;
    const isSeverePitchSlump =
      ip >= (isStarter ? 15 : 10) && era >= (normLeague === 'MLB' ? 5.85 + lowOvrMlbEraAdj : 6.40);
    const isSustainedPitchSlump = ip >= demoteMinIp && era >= demoteEra && whip >= demoteWhip;
    if (isSeverePitchSlump || isSustainedPitchSlump) {
      if (
        normLeague === 'MLB' &&
        ov.contractType === '메이저보장' &&
        (ov.minorOptionsRemaining ?? 0) <= 0
      ) {
        const minDfaIp = ov.annualSalaryUsdThousands >= 10000 ? (isStarter ? 42 : 24) : (isStarter ? 28 : 16);
        if (ip >= minDfaIp) {
          return {
            action: 'DFA_RISK',
            reason: `APB 부진(${ip.toFixed(1)}IP ERA ${era.toFixed(2)} WHIP ${whip.toFixed(2)}) · 마이너 옵션 소진`,
          };
        }
        return { action: 'HOLD', reason: '고액 보장 투수 부진 관찰 중' };
      }
      return {
        action: 'DEMOTE_1',
        reason: `${normLeague} 투구 부진(${ip.toFixed(1)}IP ERA ${era.toFixed(2)} WHIP ${whip.toFixed(2)})`,
      };
    }
  }

  return { action: 'HOLD', reason: '현 리그 유지' };
}

/**
 * 14일마다 호출되는 해외 진출 선수 성적 누적 및 승격·강등·재활·트레이드·방출 자동 처리
 */
export function processBiweeklyOverseasProgressionInPlace(
  career: CareerSave,
  rng: SeededRng,
  isoDate: string,
  forceRun = false
): void {
  const state = career.amateurAndOverseas;
  if (!state || !state.overseasPlayers || state.overseasPlayers.length === 0) return;

  const monthNum = Number(isoDate.slice(5, 7)) || 4;
  // 정규 해외 야구 시즌 (4~9월) 위주 시뮬레이션 — 비시즌 날짜 호출 시 lastBiweeklyProcessedDate 선점 방지
  if (!forceRun && (monthNum < 4 || monthNum > 9)) return;

  if (
    !forceRun &&
    state.lastBiweeklyProcessedDate &&
    daysBetweenIso(state.lastBiweeklyProcessedDate, isoDate) < 14
  ) {
    return;
  }
  state.lastBiweeklyProcessedDate = isoDate;
  if (monthNum < 4 || monthNum > 9) return;

  for (const ov of state.overseasPlayers) {
    ensureOverseasProgressionFieldsInPlace(ov, career.season);
    if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') continue;
    // 유예기간 중 국내 병역 복무 중인 선수는 해외 구단 재계약·경기 출전 차단
    if (ov.militaryStatus === '복무중') continue;

    // 방출대기/FA 선수의 해외 재계약 검토
    // 단, KBO 복귀를 위해 유예기간 내 국내 병역 의무를 마친(또는 드래프트 신청 완료) 해외 직행 선수는 KBO 신인 드래프트 대기 유지
    if (ov.league === 'FA/방출' || ov.status === '방출대기') {
      const committedToKboDraft =
        ov.originCategory === '아마추어직행' &&
        (Boolean(ov.militaryServiceEndDate) ||
          ov.militaryStatus === '군필' ||
          Boolean(ov.draftApplication?.approved));
      if (!committedToKboDraft && ov.ability >= 71 && ov.age <= 34 && rng.next() < 0.14) {
        const newClub = rng.pick(MLB_30_CLUBS_SEED).clubName;
        const newSalK = ov.ability >= 80 ? 3500 : 800;
        const treatAsProFreeAgent =
          ov.originCategory !== '아마추어직행' ||
          Boolean(ov.mlbDebutSeason) ||
          ov.age >= 23 ||
          newSalK >= 800;
        const init = determineInitialOverseasLeague({
          originCategory: treatAsProFreeAgent ? 'KBO출신(포스팅·FA)' : ov.originCategory,
          age: ov.age,
          ability: ov.ability,
          potential: ov.potential,
          annualSalaryUsdThousands: newSalK,
          clubName: newClub,
        });
        ov.clubName = newClub;
        ov.league = init.league;
        ov.contractType = init.contractType;
        ov.annualSalaryUsdThousands = newSalK;
        if (init.league === 'MLB' && !ov.mlbDebutSeason) {
          ov.mlbDebutSeason = career.season;
        }
        ov.rosterCompetition = init.rosterCompetition;
        ov.minorOptionsRemaining = init.minorOptionsRemaining;
        ov.status = '현역';
        ov.contractYearsRemaining = 1;
        ov.overseasContractEndDate = undefined;
        ov.domesticEligibleDate = undefined;
        ov.returnRestrictionActive = false;
        pruneUnsignedReturnPoolForPlayerInPlace(career, ov);
        ov.returnRestrictionNote = `${newClub} 재계약 (${init.league}) — 계약 종료 시 복귀 자격 재검토`;
        ov.lastMovementDate = isoDate;
        ov.daysAtCurrentLevel = 0;
        if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
        const prevLine = ov.seasonStatsByLevel[init.league];
        if (!prevLine) {
          ov.seasonStatsByLevel[init.league] = createEmptyLevelStatLine(career.season, init.league, newClub, ov.role);
        } else if (prevLine.g > 0 && prevLine.clubName && prevLine.clubName !== 'FA/방출') {
          const parts = prevLine.clubName.split('→').filter(Boolean);
          if (parts[parts.length - 1] !== newClub) {
            prevLine.clubName = `${prevLine.clubName}→${newClub}`;
          }
        } else {
          prevLine.clubName = newClub;
        }
        ov.currentSeasonStats = { ...ov.seasonStatsByLevel[init.league]! };
        ov.transferHistory.unshift({
          date: isoDate,
          season: career.season,
          eventType: '재계약',
          toClub: newClub,
          toLeague: init.league,
          note: `${newClub} (${init.league}) ${init.contractType} 체결`,
        });
        pushOverseasNews(career, {
          date: isoDate,
          category: 'MLB소식',
          headline: `[해외파 계약] ${ov.name}, ${newClub}(${init.league})과 새 계약 체결`,
          body: `방출 후 새 구단을 찾던 ${ov.name}(${ov.position} · 만 ${ov.age}세) 선수가 ${newClub} 산하 ${init.league}에서 재도전에 나섭니다.`,
        });
      }
      continue;
    }

    // 부상자명단(IL) 회복 & 마이너 재활 배정 간소화
    if (ov.status === '부상자명단') {
      ov.injuryDaysRemaining = Math.max(0, (ov.injuryDaysRemaining ?? 14) - 14);
      if (ov.injuryDaysRemaining <= 0) {
        const curNorm = normalizeOverseasLeagueLevel(ov.league);
        const curIdx = isSixTierOverseasLeague(curNorm) ? OVERSEAS_6_TIER_LADDER.indexOf(curNorm) : -1;
        if (curIdx >= 3) {
          // AA/AAA/MLB 선수는 하위 마이너(AAA 또는 AA)에서 단기 재활 경기 소화
          const rehabTier = OVERSEAS_6_TIER_LADDER[Math.max(1, curIdx - 1)];
          ov.rehabFromLeague = curNorm;
          ov.league = rehabTier;
          ov.status = '재활경기';
          ov.rehabGamesRemaining = 4;
          ov.transferHistory.unshift({
            date: isoDate,
            season: career.season,
            eventType: '재활배정',
            fromClub: `${ov.clubName} (IL)`,
            toClub: `${ov.clubName} (${rehabTier})`,
            fromLeague: curNorm,
            toLeague: rehabTier,
            note: `부상 회복 후 ${rehabTier} 마이너 재활 경기 배정`,
          });
        } else {
          ov.status = '현역';
        }
      }
      continue;
    }

    // 재활 경기 진행 후 원 리그 복귀
    if (ov.status === '재활경기' && ov.rehabFromLeague) {
      const rehabLevel = normalizeOverseasLeagueLevel(ov.league);
      if (isSixTierOverseasLeague(rehabLevel)) {
        simulate14DaysStatsInPlace(ov, rng, career.season, rehabLevel);
      }
      const origLeague = normalizeOverseasLeagueLevel(ov.rehabFromLeague);
      ov.league = origLeague;
      ov.status = '현역';
      ov.rehabFromLeague = undefined;
      ov.rehabGamesRemaining = undefined;
      if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
      if (!ov.seasonStatsByLevel[origLeague]) {
        ov.seasonStatsByLevel[origLeague] = createEmptyLevelStatLine(career.season, origLeague, ov.clubName, ov.role);
      }
      ov.currentSeasonStats = { ...ov.seasonStatsByLevel[origLeague]! };
      ov.transferHistory.unshift({
        date: isoDate,
        season: career.season,
        eventType: '재활배정',
        fromClub: `${ov.clubName} (${rehabLevel} 재활)`,
        toClub: `${ov.clubName} (${origLeague})`,
        fromLeague: rehabLevel,
        toLeague: origLeague,
        note: `마이너 재활 경기 완료 후 ${origLeague} 로스터 복귀`,
      });
      continue;
    }

    // 간헐적 부상 발생 (14일당 ~2.4%)
    if (rng.next() < 0.024) {
      ov.status = '부상자명단';
      ov.injuryDaysRemaining = rng.int(14, 42);
      continue;
    }

    const activeLevel = normalizeOverseasLeagueLevel(ov.league);
    if (!isSixTierOverseasLeague(activeLevel)) continue;

    // 14일 성적 시뮬레이션 (리그별 시즌·통산 성적 별도 저장)
    const levelStats = simulate14DaysStatsInPlace(ov, rng, career.season, activeLevel);
    ov.daysAtCurrentLevel = (ov.daysAtCurrentLevel ?? 0) + 14;
    ov.lastEvaluatedDate = isoDate;

    // 14일 주기 승격·강등 자동 평가
    const verdict = evaluateOverseasLevelMovement(ov, levelStats, isoDate);
    const curIdx = OVERSEAS_6_TIER_LADDER.indexOf(activeLevel);

    if (verdict.action === 'PROMOTE_2' || verdict.action === 'PROMOTE_1') {
      const step = verdict.action === 'PROMOTE_2' ? 2 : 1;
      const nextLevel = OVERSEAS_6_TIER_LADDER[Math.min(OVERSEAS_6_TIER_LADDER.length - 1, curIdx + step)];
      const isMlbDebut = nextLevel === 'MLB' && !ov.mlbDebutSeason;
      if (isMlbDebut) ov.mlbDebutSeason = career.season;
      ov.league = nextLevel;
      ov.lastMovementDate = isoDate;
      ov.daysAtCurrentLevel = 0;

      // 새 리그의 시즌 성적 슬롯 생성 (기존 리그 성적은 seasonStatsByLevel[activeLevel]에 그대로 보존!)
      if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
      if (!ov.seasonStatsByLevel[nextLevel]) {
        ov.seasonStatsByLevel[nextLevel] = createEmptyLevelStatLine(career.season, nextLevel, ov.clubName, ov.role);
      }
      ov.currentSeasonStats = { ...ov.seasonStatsByLevel[nextLevel]! };

      ov.transferHistory.unshift({
        date: isoDate,
        season: career.season,
        eventType: isMlbDebut ? 'MLB데뷔' : '승격',
        fromClub: `${ov.clubName} (${activeLevel})`,
        toClub: `${ov.clubName} (${nextLevel})`,
        fromLeague: activeLevel,
        toLeague: nextLevel,
        note: `${step === 2 ? '[2단계 승격] ' : ''}${activeLevel} → ${nextLevel} · ${verdict.reason}`,
      });

      if (isMlbDebut || nextLevel === 'MLB' || nextLevel === 'AAA' || step === 2) {
        pushOverseasNews(career, {
          date: isoDate,
          category: 'MLB소식',
          headline: isMlbDebut
            ? `[APB 콜업 데뷔] ${ov.name}(${ov.clubName}), ${activeLevel}에서 빅리그 승격!`
            : step === 2
              ? `[파격 2단계 승격] ${ov.name}(${ov.clubName}), ${activeLevel} → ${nextLevel} 초고속 승격`
              : `[리그 승격] ${ov.name}(${ov.clubName}), ${activeLevel} → ${nextLevel} 승격 확정`,
          body: `${ov.name}(${ov.position} · 만 ${ov.age}세) 선수가 ${verdict.reason}을(를) 바탕으로 ${nextLevel}로 승격했습니다.`,
          isHighlight: isMlbDebut || nextLevel === 'MLB' || step === 2,
        });
      }
    } else if (verdict.action === 'DEMOTE_1') {
      const lowerLevel = OVERSEAS_6_TIER_LADDER[Math.max(0, curIdx - 1)];
      let optionNote = '';
      if (activeLevel === 'MLB' && (ov.minorOptionsRemaining ?? 0) > 0 && ov.optionUsedSeason !== career.season) {
        ov.minorOptionsRemaining = Math.max(0, (ov.minorOptionsRemaining ?? 1) - 1);
        ov.optionUsedSeason = career.season;
        optionNote = ` · 마이너 옵션 행사 (잔여 ${ov.minorOptionsRemaining}회)`;
      }
      ov.league = lowerLevel;
      ov.lastMovementDate = isoDate;
      ov.daysAtCurrentLevel = 0;

      if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
      if (!ov.seasonStatsByLevel[lowerLevel]) {
        ov.seasonStatsByLevel[lowerLevel] = createEmptyLevelStatLine(career.season, lowerLevel, ov.clubName, ov.role);
      }
      ov.currentSeasonStats = { ...ov.seasonStatsByLevel[lowerLevel]! };

      ov.transferHistory.unshift({
        date: isoDate,
        season: career.season,
        eventType: '강등',
        fromClub: `${ov.clubName} (${activeLevel})`,
        toClub: `${ov.clubName} (${lowerLevel})`,
        fromLeague: activeLevel,
        toLeague: lowerLevel,
        note: `${activeLevel} → ${lowerLevel} 강등${optionNote} · ${verdict.reason}`,
      });

      if (activeLevel === 'MLB' || activeLevel === 'AAA') {
        pushOverseasNews(career, {
          date: isoDate,
          category: 'MLB소식',
          headline: `[마이너 강등] ${ov.name}(${ov.clubName}), ${activeLevel} → ${lowerLevel} 조정`,
          body: `${ov.name}(${ov.position}) 선수가 ${verdict.reason} 여파로 ${lowerLevel}로 내려가 재정비에 들어갑니다${optionNote}.`,
        });
      }
    } else if (verdict.action === 'DFA_RISK') {
      // 이적 직후에는 이전 팀 누적 성적으로 다시 방출·이적되지 않도록 적응 기간 보장
      if (daysSinceJoinedOverseasClub(ov, isoDate) < OVERSEAS_DFA_GRACE_DAYS) continue;
      // 다년 메이저 보장 계약(잔여 2년 이상)을 보유한 선수는 1년 부진만으로 즉시 방출하지 않고 타 MLB 구단 트레이드/유지 우선 처리
      const hasMultiYearMajorGuarantee =
        ov.contractType === '메이저보장' && ov.contractYearsRemaining >= 2;
      // 옵션 없는 MLB 부진 선수 -> 타 구단 트레이드/클레임, 마이너(AAA) 강등 수락, 또는 방출(KBO 복귀/FA)
      const dfaRoll = rng.next();
      // 다년 보장 계약 선수는 부진해도 대부분 현 구단이 안고 감 (2주마다 검토하므로 1회 확률은 낮게)
      if (hasMultiYearMajorGuarantee && dfaRoll >= 0.04) continue;
      if (ov.ability >= 73 && (hasMultiYearMajorGuarantee || dfaRoll < 0.44)) {
        const destPool = MLB_30_CLUBS_SEED.filter(
          (c) => c.clubName !== ov.clubName && inferClubRosterCompetition(c.clubName) !== '치열'
        );
        const newClub = rng.pick(destPool.length > 0 ? destPool : MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName)).clubName;
        const oldClub = ov.clubName;
        const targetTier: OverseasCanonicalTier =
          ov.ability >= 78 || rng.next() < 0.65 ? 'MLB' : 'AAA';
        executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
          eventType: '트레이드',
          targetLeague: targetTier,
          note: `DFA 후 ${newClub}(${targetTier}) 트레이드/웨이버 클레임 이적 (${verdict.reason})`,
          headline: `[APB DFA 이적] ${ov.name}, ${oldClub} → ${newClub}(${targetTier}) 새 둥지`,
          body: `부진으로 지명할당(DFA)된 ${ov.name}(${ov.position}) 선수가 ${newClub}으로 이적해 ${targetTier === 'MLB' ? '빅리그 반등' : 'AAA 재정비 후 콜업'} 기회를 노립니다.`,
          isHighlight: true,
        });
      } else if (ov.age <= 32 && ov.annualSalaryUsdThousands < 10000 && dfaRoll < 0.68) {
        // 마이너리그(AAA) 강등 수락 (Outright Assignment)
        const oldClub = ov.clubName;
        ov.league = 'AAA';
        ov.contractType = '스플릿';
        ov.lastMovementDate = isoDate;
        ov.daysAtCurrentLevel = 0;
        if (!ov.seasonStatsByLevel) ov.seasonStatsByLevel = {};
        if (!ov.seasonStatsByLevel.AAA) {
          ov.seasonStatsByLevel.AAA = createEmptyLevelStatLine(career.season, 'AAA', oldClub, ov.role);
        }
        ov.currentSeasonStats = { ...ov.seasonStatsByLevel.AAA! };
        ov.transferHistory.unshift({
          date: isoDate,
          season: career.season,
          eventType: '강등',
          fromClub: `${oldClub} (APB)`,
          toClub: `${oldClub} (AAA)`,
          fromLeague: 'MLB',
          toLeague: 'AAA',
          note: `DFA 통과 후 마이너(AAA) 강등 수락 · ${verdict.reason}`,
        });
        pushOverseasNews(career, {
          date: isoDate,
          category: 'MLB소식',
          headline: `[마이너 강등 수락] ${ov.name}(${oldClub}), DFA 통과 후 AAA 재도전`,
          body: `${ov.name}(${ov.position}) 선수가 지명할당(DFA) 이후 구단 잔류를 택하며 트리플A(AAA)에서 빅리그 재진입을 노립니다.`,
          isHighlight: true,
        });
      } else {
        const oldClub = ov.clubName;
        ov.league = 'FA/방출';
        ov.status = '방출대기';
        ov.contractYearsRemaining = 0;
        ov.overseasContractEndDate = isoDate;
        if (ov.originCategory === '아마추어직행') {
          ov.domesticEligibleDate = addYearsIso(isoDate, 2);
          ov.returnRestrictionActive = true;
          ov.returnRestrictionNote = `해외 방출(${isoDate}) — KBO 규약 제107조 2년 제한 (가능일 ${ov.domesticEligibleDate})`;
        } else {
          ov.domesticEligibleDate = isoDate;
          ov.returnRestrictionActive = false;
          ov.returnRestrictionNote = `해외 방출(${isoDate}) — KBO 원소속(${ov.originalKboTeamId ? KBO_TEAMS[ov.originalKboTeamId].shortName : '자유'}) 복귀 가능`;
        }
        ov.transferHistory.unshift({
          date: isoDate,
          season: career.season,
          eventType: '방출',
          fromClub: `${oldClub} (APB)`,
          toClub: 'FA/방출',
          fromLeague: 'MLB',
          toLeague: 'FA/방출',
          note: `APB 부진 DFA 방출 (${verdict.reason})`,
        });
        pushOverseasNews(career, {
          date: isoDate,
          category: 'MLB소식',
          headline: `[해외파 방출] ${ov.name}, ${oldClub}에서 방출 · KBO 복귀·타팀 이적 주목`,
          body: `${ov.name}(${ov.position}) 선수가 ${oldClub}에서 방출되어 자유계약 신분이 되었습니다. ${ov.returnRestrictionNote}`,
          isHighlight: true,
        });
      }
      continue;
    }

    // AAA에서 장기 부진 중인 KBO 출신 베테랑 옵트아웃/방출 (타 MLB 구단 이적 또는 KBO 복귀 경로 개방)
    if (
      activeLevel === 'AAA' &&
      ov.originCategory !== '아마추어직행' &&
      ov.age >= 27 &&
      (ov.daysAtCurrentLevel ?? 0) >= 42
    ) {
      const aaaBad =
        ov.role === '타자'
          ? (levelStats.pa ?? 0) >= 80 && (levelStats.ops ?? 1) < 0.665
          : (levelStats.ip ?? 0) >= 22 && (levelStats.era ?? 0) >= 5.15;
      if (aaaBad && rng.next() < 0.28) {
        const oldClub = ov.clubName;
        ov.league = 'FA/방출';
        ov.status = '방출대기';
        ov.contractYearsRemaining = 0;
        ov.overseasContractEndDate = isoDate;
        ov.domesticEligibleDate = isoDate;
        ov.returnRestrictionActive = false;
        ov.returnRestrictionNote = `AAA 부진 옵트아웃/방출(${isoDate}) — KBO 원소속(${ov.originalKboTeamId ? KBO_TEAMS[ov.originalKboTeamId].shortName : '자유'}) 복귀 가능`;
        ov.transferHistory.unshift({
          date: isoDate,
          season: career.season,
          eventType: '방출',
          fromClub: `${oldClub} (AAA)`,
          toClub: 'FA/방출',
          fromLeague: 'AAA',
          toLeague: 'FA/방출',
          note: `AAA 성적 부진 속 옵트아웃/계약 해지 — KBO 복귀 또는 타 구단 모색`,
        });
        pushOverseasNews(career, {
          date: isoDate,
          category: 'MLB소식',
          headline: `[해외파 옵트아웃] ${ov.name}, ${oldClub} 산하 AAA 결별 — KBO 복귀 주목`,
          body: `${oldClub} 트리플A에서 고전하던 ${ov.name}(${ov.position}) 선수가 계약을 해지하고 KBO 복귀 및 새 둥지 모색에 나섰습니다.`,
          isHighlight: true,
        });
        continue;
      }
    }

    // 시즌 중 MLB 구단 간 트레이드 (6~7월 트레이드 마감 집중 · 합류 후 약 1년 반 동안은 트레이드 없음)
    const recentlyMoved =
      daysSinceJoinedOverseasClub(ov, isoDate) < OVERSEAS_TRADE_COOLDOWN_DAYS ||
      (ov.lastMovementDate ? daysBetweenIso(ov.lastMovementDate, isoDate) < 150 : false);
    const isTradeDeadlineWindow = monthNum === 6 || monthNum === 7;
    const isBlockedInAaa =
      activeLevel === 'AAA' && ov.rosterCompetition === '치열' && ov.ability >= 75;
    const isExpiring = ov.contractYearsRemaining <= 1;
    let inSeasonTradeProb = 0;
    if (!recentlyMoved) {
      if (isTradeDeadlineWindow) {
        inSeasonTradeProb = 0.008;
        if (isExpiring) inSeasonTradeProb += 0.022;
        if (isBlockedInAaa) inSeasonTradeProb += 0.03;
        if (activeLevel === 'MLB' && ov.ability >= 81 && ov.seasonFormOffset !== undefined && ov.seasonFormOffset >= 0.5) {
          inSeasonTradeProb += 0.005;
        }
      } else if ((monthNum === 4 || monthNum === 5 || monthNum === 8) && isBlockedInAaa) {
        inSeasonTradeProb = 0.012;
      }
    }

    if (inSeasonTradeProb > 0 && rng.next() < inSeasonTradeProb) {
      const preferredPool = isBlockedInAaa
        ? MLB_30_CLUBS_SEED.filter(
            (c) => c.clubName !== ov.clubName && inferClubRosterCompetition(c.clubName) !== '치열'
          )
        : MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName);
      const candidates = preferredPool.length > 0 ? preferredPool : MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName);
      const newClub = rng.pick(candidates).clubName;
      const oldClub = ov.clubName;
      // 빅마켓 AAA에 막혀 있던 선수가 여유 구단으로 트레이드되면 즉시 MLB 승격 기회 부여
      const promotedOnTrade: OverseasCanonicalTier =
        isBlockedInAaa && ov.ability >= 77 ? 'MLB' : activeLevel;
      const tradeTag = isTradeDeadlineWindow ? 'APB 트레이드 마감 이적' : 'APB 시즌 중 트레이드 이적';
      executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
        eventType: '트레이드',
        targetLeague: promotedOnTrade,
        note: `${tradeTag} (${oldClub} ${activeLevel} → ${newClub} ${promotedOnTrade}${isExpiring ? ' · 계약 만기 앞둔 이적' : ''})`,
        headline: `[APB 트레이드] ${ov.name}, ${oldClub} 떠나 ${newClub}(${promotedOnTrade}) 이적!`,
        body: `${ov.name}(${ov.position} · 만 ${ov.age}세) 선수가 ${tradeTag}을 통해 ${oldClub}에서 ${newClub}(${promotedOnTrade})으로 유니폼을 갈아입었습니다.`,
        isHighlight: activeLevel === 'MLB' || promotedOnTrade === 'MLB',
      });
    }
  }
}

/**
 * 시즌 전환 시 각 리그별 시즌 성적(seasonStatsByLevel)을 seasonHistory에 분리 아카이브하고 새 시즌 초기화
 */
export function archiveOverseasSeasonByLevelInPlace(
  ov: OverseasPlayerRecord,
  newSeason: number
): void {
  ensureOverseasProgressionFieldsInPlace(ov, newSeason - 1);
  const byLevel = ov.seasonStatsByLevel ?? {};
  const playedLevels = (Object.keys(byLevel) as OverseasLeagueLevel[])
    .filter((lv) => (byLevel[lv]?.g ?? 0) > 0)
    .sort((a, b) => {
      const ia = OVERSEAS_6_TIER_LADDER.indexOf(normalizeOverseasLeagueLevel(a) as OverseasCanonicalTier);
      const ib = OVERSEAS_6_TIER_LADDER.indexOf(normalizeOverseasLeagueLevel(b) as OverseasCanonicalTier);
      return ib - ia;
    });

  if (playedLevels.length > 0) {
    for (const lv of playedLevels) {
      ov.seasonHistory.unshift({ ...byLevel[lv]! });
    }
  } else if (ov.currentSeasonStats && ov.currentSeasonStats.g > 0) {
    ov.seasonHistory.unshift({ ...ov.currentSeasonStats });
  }

  // 새 시즌용 초기화 (careerStatsByLevel은 영구 누적 유지, 시즌 폼은 새로 산출!)
  // 재활경기(예: MLB 선수가 시즌 막판 AAA 재활 중) 상태였다면 원래 소속 리그로 복귀
  const restoredLeague =
    ov.status === '재활경기' && ov.rehabFromLeague
      ? normalizeOverseasLeagueLevel(ov.rehabFromLeague)
      : normalizeOverseasLeagueLevel(ov.league);
  const normLeague = restoredLeague;
  ov.league = normLeague;
  ov.seasonFormOffset = undefined;
  ov.seasonStatsByLevel = {};
  if (normLeague !== 'FA/방출') {
    ov.seasonStatsByLevel[normLeague] = createEmptyLevelStatLine(newSeason, normLeague, ov.clubName, ov.role);
  }
  ov.currentSeasonStats = createEmptyLevelStatLine(newSeason, normLeague, ov.clubName, ov.role);
  ov.rehabFromLeague = undefined;
  ov.rehabGamesRemaining = undefined;
  if (ov.status === '재활경기' || ov.status === '부상자명단') {
    ov.status = '현역';
    ov.injuryDaysRemaining = 0;
  }
}
