import { cloneCareerState } from './cloneCareerState';
import { isExpansionCareer, KBO_TEAMS } from '../data/kboTeams';
import { recordExpansionMilestoneInPlace } from './expansionRules';
import {
  AllStarGameRecord,
  AllStarSelectionEntry,
  AllStarSide,
  BatterStats,
  CareerSave,
  HomeRunDerbyParticipant,
  PitcherStats,
  Player,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { pushNews } from './franchiseSystems';
import { SeededRng } from './rng';
import { addDaysIso, getDayOfWeekUtc, getOfficialKboAllStarDate } from './schedule';
import {
  calcAVG,
  calcERA,
  calcOPS,
  formatRate2,
  formatRate3,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
  isTwoWayAutoDual,
} from './stats';

export const DREAM_ALL_STAR_TEAMS: TeamId[] = ['두산', '롯데', '삼성', 'SSG', 'KT'];
export const NANUM_ALL_STAR_TEAMS: TeamId[] = ['KIA', 'LG', 'NC', '한화', '키움'];
export const ALL_STAR_AUTO_TRIGGER_GAMES = 75;
export const ALL_STAR_MIN_MANUAL_GAMES = 60;

const KOREAN_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export interface AllStarScheduleInfo {
  season: number;
  allStarDate: string; // YYYY-MM-DD (실제 KBO 올스타전 토요일)
  breakStartDate: string; // 금요일 (퓨처스 올스타 · 홈런더비)
  formattedDate: string; // 예: 2027년 7월 10일 (토)
  currentDate: string;
  daysUntil: number; // 0 = 당일, 음수 = 경과
  isAtAllStarBreak: boolean;
  canManualTrigger: boolean;
  completed: boolean;
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

/**
 * 현재 시즌의 실제 KBO 공식 올스타전 날짜 및 개최 가능 여부 계산
 * - 신규 시즌 일정: getOfficialKboAllStarDate(season) (2026-07-11 토, 2027-07-10 토, 2028-07-15 토...)
 * - 기존 세이브 일정: 일정표의 올스타 브레이크 직전 날짜와 공식 올스타일 중 실제 휴식기에 맞는 토요일 사용
 */
export function getCareerAllStarScheduleInfo(career: CareerSave): AllStarScheduleInfo {
  const season = career.season;
  const officialSat = getOfficialKboAllStarDate(season);
  const allStarSeries = (career.schedule ?? []).find((s) => s.isAllStarBreakBefore);

  // 기존 세이브의 올스타 브레이크가 다른 주에 잡혀있더라도 휴식기 안의 토요일로 자연스럽게 맞춤
  let allStarDate = officialSat;
  if (allStarSeries?.dates?.[0]) {
    const resumeDate = allStarSeries.dates[0];
    const gap = diffIsoDays(officialSat, resumeDate);
    if (gap < 1 || gap > 6) {
      // resumeDate 직전 토요일 산출
      const resumeDow = getDayOfWeekUtc(resumeDate);
      const backToSat = resumeDow === 6 ? 7 : ((resumeDow + 1) % 7) || 7;
      allStarDate = addDaysIso(resumeDate, -backToSat);
    }
  }

  const breakStartDate = addDaysIso(allStarDate, -1);
  const [yy, mm, dd] = allStarDate.split('-').map(Number);
  const dowLabel = KOREAN_WEEKDAYS[getDayOfWeekUtc(allStarDate)] ?? '토';
  const formattedDate = `${yy}년 ${mm}월 ${dd}일 (${dowLabel})`;

  const currentDate = getCareerCurrentIsoDate(career);
  const daysUntil = diffIsoDays(currentDate, allStarDate);
  const completed = (career.allStarHistory ?? []).some((a) => a.season === season);
  const nextSeries = career.schedule?.[career.currentSeriesIndex];
  const isNextSeriesAfterBreak = Boolean(
    nextSeries?.isAllStarBreakBefore && (nextSeries.completedRounds ?? 0) === 0
  );
  const isAtAllStarBreak =
    career.phase === 'REGULAR_SEASON' &&
    (currentDate >= allStarDate || isNextSeriesAfterBreak);
  const canManualTrigger =
    !completed &&
    career.phase === 'REGULAR_SEASON' &&
    (currentDate >= breakStartDate || isNextSeriesAfterBreak);

  return {
    season,
    allStarDate,
    breakStartDate,
    formattedDate,
    currentDate,
    daysUntil,
    isAtAllStarBreak,
    canManualTrigger,
    completed,
  };
}

export function getTeamAllStarSide(teamId: TeamId): AllStarSide {
  return DREAM_ALL_STAR_TEAMS.includes(teamId) ? '드림' : '나눔';
}

function scoreFirstHalfBatter(p: Player): { score: number; brief: string } {
  const b = getPlayerSeasonBatterStats(p);
  const ab = b?.AB ?? 0;
  const avg = calcAVG(b?.H ?? 0, ab) ?? 0;
  const ops = b ? calcOPS(b) ?? 0 : 0;
  const hr = b?.HR ?? 0;
  const rbi = b?.RBI ?? 0;
  const sb = b?.SB ?? 0;
  const statScore = ab >= 40 ? ops * 55 + hr * 2.1 + rbi * 0.45 + sb * 0.6 : p.ability * 0.4;
  const score = statScore + p.ability * 0.55 + (p.isOneClubMan ? 4 : 0);
  const brief =
    ab > 0
      ? `타율 ${formatRate3(avg)} · ${hr}홈런 · ${rbi}타점 · OPS ${formatRate3(ops)}`
      : `OVR ${p.ability}`;
  return { score, brief };
}

function scoreFirstHalfPitcher(p: Player, roleSlot: 'SP' | 'RP' | 'CL'): { score: number; brief: string } {
  const pt = getPlayerSeasonPitcherStats(p);
  const outs = pt?.outs ?? 0;
  const era = calcERA(pt?.ER ?? 0, outs) ?? 4.5;
  const w = pt?.W ?? 0;
  const sv = pt?.SV ?? 0;
  const hld = pt?.HLD ?? 0;
  const so = pt?.SO ?? 0;
  const eraEdge = outs >= 24 ? Math.max(-12, (4.4 - era) * 11) : 0;
  let roleScore = 0;
  if (roleSlot === 'SP') roleScore = w * 4.5 + so * 0.25 + outs * 0.08 + eraEdge;
  else if (roleSlot === 'CL') roleScore = sv * 5.2 + eraEdge * 0.8 + so * 0.2;
  else roleScore = hld * 4.2 + w * 2.0 + eraEdge * 0.85 + so * 0.2;

  const score = roleScore + p.ability * 0.52 + (p.isOneClubMan ? 4 : 0);
  const brief =
    outs > 0
      ? roleSlot === 'CL'
        ? `${sv}세이브 · ERA ${formatRate2(era)} · ${so}K`
        : roleSlot === 'RP'
        ? `${hld}홀드 ${w}승 · ERA ${formatRate2(era)} · ${so}K`
        : `${w}승 · ERA ${formatRate2(era)} · ${so}K`
      : `OVR ${p.ability}`;
  return { score, brief };
}

function getSideTeamsForCareer(career: CareerSave, side: AllStarSide): TeamId[] {
  if (side === '드림') return [...DREAM_ALL_STAR_TEAMS];
  return isExpansionCareer(career)
    ? [...NANUM_ALL_STAR_TEAMS, '신생']
    : [...NANUM_ALL_STAR_TEAMS];
}

function pickBest12ForSide(career: CareerSave, side: AllStarSide): AllStarSelectionEntry[] {
  const teamSet = new Set<TeamId>(getSideTeamsForCareer(career, side));
  const pool = Object.values(career.players).filter(
    (p) => teamSet.has(p.teamId) && p.rosterTier === '1군' && !p.injury
  );
  const used = new Set<string>();
  const entries: AllStarSelectionEntry[] = [];

  const pickBest = (
    slotLabel: string,
    filterFn: (p: Player) => boolean,
    scorer: (p: Player) => { score: number; brief: string }
  ) => {
    const cands = pool
      .filter((p) => !used.has(p.id) && filterFn(p))
      .map((p) => ({ p, ...scorer(p) }))
      .sort((a, b) => b.score - a.score);
    const winner = cands[0];
    if (!winner) return;
    used.add(winner.p.id);
    entries.push({
      slotLabel,
      playerId: winner.p.id,
      playerName: winner.p.name,
      teamId: winner.p.teamId,
      position: winner.p.position,
      side,
      voteScore: Math.round(winner.score * 12450),
      statBrief: winner.brief,
    });
  };

  // Pitchers (3): 선발, 중간, 마무리 (투타겸업 선발 포함)
  pickBest(
    '선발투수',
    (p) =>
      (p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발')) ||
      (isTwoWayAutoDual(p) &&
        (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발') &&
        ((getPlayerSeasonPitcherStats(p)?.outs ?? 0) >= 24 || p.role === '투수')),
    (p) => scoreFirstHalfPitcher(p, 'SP')
  );
  pickBest(
    '중간투수',
    (p) => p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발' && p.pitchRole !== '마무리',
    (p) => scoreFirstHalfPitcher(p, 'RP')
  );
  pickBest(
    '마무리투수',
    (p) => p.role === '투수' && (p.position === 'CL' || p.pitchRole === '마무리' || ((getPlayerSeasonPitcherStats(p)?.SV ?? 0) > 0)),
    (p) => scoreFirstHalfPitcher(p, 'CL')
  );
  if (entries.length < 3) {
    pickBest('불펜투수', (p) => p.role === '투수', (p) => scoreFirstHalfPitcher(p, 'RP'));
  }

  // Batters (9): C, 1B, 2B, 3B, SS, OF x3, DH (투타겸업 타자 포함)
  const infieldSlots: { label: string; pos: Player['position'] }[] = [
    { label: '포수', pos: 'C' },
    { label: '1루수', pos: '1B' },
    { label: '2루수', pos: '2B' },
    { label: '3루수', pos: '3B' },
    { label: '유격수', pos: 'SS' },
  ];
  for (const s of infieldSlots) {
    pickBest(s.label, (p) => p.role === '타자' && p.position === s.pos, scoreFirstHalfBatter);
  }
  for (let i = 1; i <= 3; i++) {
    pickBest(
      `외야수 ${i}`,
      (p) => p.role === '타자' && (p.position === 'LF' || p.position === 'CF' || p.position === 'RF'),
      scoreFirstHalfBatter
    );
  }
  pickBest(
    '지명타자',
    (p) =>
      p.role === '타자' ||
      (isTwoWayAutoDual(p) && (getPlayerSeasonBatterStats(p)?.AB ?? 0) >= 30),
    scoreFirstHalfBatter
  );

  return entries;
}

/**
 * KBO 공식 올스타전(드림 vs 나눔 베스트12 · 홈런더비 · 미스터 올스타)을 실행합니다.
 */
export function runKboAllStarEventInPlace(
  career: CareerSave,
  rngInput?: SeededRng
): AllStarGameRecord {
  const existing = (career.allStarHistory ?? []).find((a) => a.season === career.season);
  if (existing) return existing;

  const rng = rngInput ?? new SeededRng((career.seed ^ (career.season * 19937) ^ 0x51a7) >>> 0);
  const schedInfo = getCareerAllStarScheduleInfo(career);
  const dateStr = schedInfo.allStarDate;

  const dreamBest12 = pickBest12ForSide(career, '드림');
  const nanumBest12 = pickBest12ForSide(career, '나눔');

  // Record All-Star selection on each player
  const allSelected = [...dreamBest12, ...nanumBest12];
  let myClubSelectedCount = 0;
  for (const entry of allSelected) {
    const p = career.players[entry.playerId];
    if (!p) continue;
    const set = new Set(p.allStarSelections ?? []);
    set.add(career.season);
    p.allStarSelections = Array.from(set).sort((a, b) => a - b);
    p.form = Math.min(4, p.form + 1);
    p.dissatisfaction = Math.max(0, Math.round((p.dissatisfaction ?? 15) - 6));
    if (p.teamId === career.playerTeamId) myClubSelectedCount += 1;
    if (p.teamId === '신생' && career.expansion) {
      recordExpansionMilestoneInPlace(
        career,
        'FIRST_ALL_STAR',
        '창단 첫 올스타 선정',
        `${p.name}(${p.position}) 선수가 ${career.season} KBO 올스타전 베스트12에 선정되었습니다.`,
        dateStr,
        p.name
      );
    }
  }

  // Home Run Derby (4 sluggers from Dream + 4 from Nanum · 투타겸업 거포 포함)
  const pickSluggers = (side: AllStarSide): Player[] => {
    const teamSet = new Set<TeamId>(getSideTeamsForCareer(career, side));
    return Object.values(career.players)
      .filter(
        (p) =>
          teamSet.has(p.teamId) &&
          (p.role === '타자' || (isTwoWayAutoDual(p) && (getPlayerSeasonBatterStats(p)?.AB ?? 0) >= 30)) &&
          p.rosterTier === '1군' &&
          !p.injury
      )
      .sort((a, b) => {
        const hrA = getPlayerSeasonBatterStats(a)?.HR ?? 0;
        const hrB = getPlayerSeasonBatterStats(b)?.HR ?? 0;
        const powA = a.ootpRatings?.batting?.hrPower.cur ?? a.ability;
        const powB = b.ootpRatings?.batting?.hrPower.cur ?? b.ability;
        return hrB * 3 + powB - (hrA * 3 + powA);
      })
      .slice(0, 4);
  };

  const derbyPool: { p: Player; side: AllStarSide }[] = [
    ...pickSluggers('드림').map((p) => ({ p, side: '드림' as const })),
    ...pickSluggers('나눔').map((p) => ({ p, side: '나눔' as const })),
  ];

  const hrDerbyParticipants: HomeRunDerbyParticipant[] = derbyPool
    .map(({ p, side }) => {
      const seasonHr = getPlayerSeasonBatterStats(p)?.HR ?? 0;
      const hrPow = p.ootpRatings?.batting?.hrPower.cur ?? p.ability;
      const derbyHr = Math.max(3, Math.round(4 + (hrPow - 60) * 0.16 + rng.next() * 7));
      return {
        playerId: p.id,
        playerName: p.name,
        teamId: p.teamId,
        side,
        seasonHr,
        derbyHr,
        isChampion: false,
      };
    })
    .sort((a, b) => b.derbyHr - a.derbyHr || b.seasonHr - a.seasonHr);

  if (hrDerbyParticipants[0]) {
    hrDerbyParticipants[0].isChampion = true;
    hrDerbyParticipants[0].derbyHr += rng.int(2, 4);
  }
  const hrDerbyChampion = hrDerbyParticipants[0];

  // Simulate All-Star Game Score
  const dreamPower =
    dreamBest12.reduce((s, e) => s + (career.players[e.playerId]?.ability ?? 75), 0) /
    Math.max(1, dreamBest12.length);
  const nanumPower =
    nanumBest12.reduce((s, e) => s + (career.players[e.playerId]?.ability ?? 75), 0) /
    Math.max(1, nanumBest12.length);
  let dreamScore = Math.max(2, Math.round(3 + (dreamPower - 74) * 0.25 + rng.next() * 7));
  let nanumScore = Math.max(2, Math.round(3 + (nanumPower - 74) * 0.25 + rng.next() * 7));
  if (dreamScore === nanumScore && rng.next() < 0.75) {
    if (rng.next() < 0.5) {
      dreamScore += 1;
    } else {
      nanumScore += 1;
    }
  }
  const winnerSide: AllStarSide | '무승부' =
    dreamScore > nanumScore ? '드림' : nanumScore > dreamScore ? '나눔' : '무승부';

  // Pick Mr. All-Star (MVP from winning side's Best 12 batters or top pitcher; both sides on draw)
  const winningRoster =
    winnerSide === '드림'
      ? dreamBest12
      : winnerSide === '나눔'
      ? nanumBest12
      : [...dreamBest12, ...nanumBest12];
  const mvpBatters = winningRoster.filter((e) => career.players[e.playerId]?.role === '타자');
  const mvpEntry =
    mvpBatters.length > 0
      ? mvpBatters[rng.int(0, Math.min(mvpBatters.length - 1, 5))]
      : winningRoster[0];
  const winningScore = Math.max(dreamScore, nanumScore);
  const mvpHits = rng.int(2, 4);
  const mvpHr = rng.next() < 0.72 ? Math.min(mvpHits, winningScore, rng.int(1, 2)) : 0;
  const mvpRbi = Math.min(winningScore, Math.max(mvpHr, rng.int(2, 4)));
  const gameLine =
    career.players[mvpEntry.playerId]?.role === '투수'
      ? winnerSide === '무승부'
        ? `2이닝 무실점 4탈삼진`
        : `2이닝 무실점 4탈삼진 (승리투수)`
      : `4타수 ${mvpHits}안타${mvpHr > 0 ? ` ${mvpHr}홈런` : ''} ${mvpRbi}타점`;

  const venues = [
    '대전 한화생명 볼파크',
    '인천 SSG 랜더스필드',
    '부산 사직 야구장',
    '대구 삼성 라이온즈 파크',
    '잠실 야구장',
    '광주 기아 챔피언스 필드',
  ];
  const venue = venues[career.season % venues.length];

  const record: AllStarGameRecord = {
    season: career.season,
    date: dateStr,
    venue,
    dreamScore,
    nanumScore,
    winnerSide,
    dreamBest12,
    nanumBest12,
    hrDerbyParticipants,
    hrDerbyChampion,
    mrAllStar: {
      playerId: mvpEntry.playerId,
      playerName: mvpEntry.playerName,
      teamId: mvpEntry.teamId,
      side: mvpEntry.side,
      position: mvpEntry.position,
      gameLine,
    },
  };

  career.allStarHistory = [record, ...(career.allStarHistory ?? [])];

  // Boost user club fan sentiment if our players starred
  const myTeamState = career.teams[career.playerTeamId];
  if (myTeamState && myClubSelectedCount > 0) {
    myTeamState.fanSentiment = Math.min(
      100,
      (myTeamState.fanSentiment ?? 65) + Math.min(5, myClubSelectedCount)
    );
  }

  pushNews(career, {
    date: dateStr,
    category: '수상·이달의선수',
    headline: `[${career.season} KBO 올스타전] ${
      winnerSide === '무승부' ? '드림·나눔 무승부' : `${winnerSide} 올스타 ${Math.max(dreamScore, nanumScore)}-${Math.min(dreamScore, nanumScore)} 승리`
    } · 미스터 올스타 ${record.mrAllStar.playerName}(${KBO_TEAMS[record.mrAllStar.teamId].shortName})!`,
    body: `${venue}에서 열린 ${career.season} KBO 올스타전에서 ${record.mrAllStar.playerName}이 ${gameLine}의 맹활약으로 미스터 올스타(MVP)에 등극했습니다. 홈런더비 우승은 ${hrDerbyChampion.playerName}(${KBO_TEAMS[hrDerbyChampion.teamId].shortName} · ${hrDerbyChampion.derbyHr}홈런)이 차지했습니다.`,
    teamId: record.mrAllStar.teamId,
    isHighlight: true,
  });

  return record;
}

export function maybeRunKboAllStarEventInPlace(
  career: CareerSave,
  rng: SeededRng,
  options?: { forceOnAllStarBreak?: boolean; currentDateOverride?: string }
): AllStarGameRecord | null {
  if (career.phase !== 'REGULAR_SEASON') return null;
  if ((career.allStarHistory ?? []).some((a) => a.season === career.season)) return null;
  const info = getCareerAllStarScheduleInfo(career);
  const effectiveDate = options?.currentDateOverride ?? info.currentDate;
  const reachedOfficialDate = effectiveDate >= info.allStarDate;
  if (!options?.forceOnAllStarBreak && !info.isAtAllStarBreak && !reachedOfficialDate) {
    return null;
  }
  return runKboAllStarEventInPlace(career, rng);
}

export function triggerKboAllStarEvent(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  record: AllStarGameRecord;
} {
  if ((career.allStarHistory ?? []).some((a) => a.season === career.season)) {
    throw new Error(`${career.season} 시즌 KBO 올스타전은 이미 개최되었습니다.`);
  }
  const info = getCareerAllStarScheduleInfo(career);
  if (!info.canManualTrigger) {
    throw new Error(
      `${career.season} KBO 올스타전은 공식 개최일(${info.formattedDate}) 올스타 브레이크 기간에 개최할 수 있습니다. (현재 ${info.currentDate} · D-${Math.max(1, info.daysUntil)})`
    );
  }
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const record = runKboAllStarEventInPlace(next);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, record };
}
