import { FUTURES_SOUTH_TEAMS, KBO_TEAMS } from '../data/kboTeams';
import { VIRTUAL_FIRST_NAMES, VIRTUAL_LAST_NAMES } from '../data/amateurAndOverseasData';
import {
  CareerSave,
  FuturesPlayerStats,
  Player,
  Position,
  TeamId,
  UlsanWhalesPlayer,
  UlsanWhalesSeasonSummary,
} from '../types/kbo';
import { calculateKoreanFullAge, generateVirtualBirthDate, syncEntityAgeInPlace } from './ageEngine';
import { SeededRng } from './rng';

/**
 * 울산 웨일즈 시즌 운영 엔진
 * - 시즌 성적 보관, 성장·노쇠, 은퇴·방출, 신인·외국인 충원, KBO 방출 선수 합류
 * - 퓨처스리그 실전 출전 배분(주전 9명 · 선발 로테이션 · 불펜)
 */

/** 새 시즌 명단 목표 인원 (방출 선수 합류 자리 4명은 별도) */
export const ULSAN_ROSTER_TARGET = 46;
export const ULSAN_ROSTER_MAX = 50;
const MAX_RELEASED_JOINERS_PER_SEASON = 4;
const SEASON_HISTORY_LIMIT = 15;

const POSITION_TARGETS: [Position, number][] = [
  ['SP', 8],
  ['RP', 13],
  ['C', 5],
  ['1B', 3],
  ['2B', 4],
  ['3B', 3],
  ['SS', 4],
  ['LF', 2],
  ['CF', 2],
  ['RF', 2],
];

/** 이름마다 전용 사진이 하나씩 있음 (ULSAN_VIRTUAL_FOREIGN_PHOTOS) — 이름을 추가하면 사진도 함께 등록 */
export const VIRTUAL_ASIAN_FOREIGN_NAMES: { name: string; nationality: string }[] = [
  { name: '다카기 렌', nationality: '일본' },
  { name: '모리시타 하야토', nationality: '일본' },
  { name: '니시무라 카이', nationality: '일본' },
  { name: '이와타 소마', nationality: '일본' },
  { name: '구보 다이키', nationality: '일본' },
  { name: '린즈하오', nationality: '대만' },
  { name: '천위안카이', nationality: '대만' },
  { name: '황보웨이', nationality: '대만' },
  { name: '쉬밍쩌', nationality: '대만' },
  { name: '랴오관팅', nationality: '대만' },
  { name: '루크 하딩', nationality: '호주' },
  { name: '조시 매켄지', nationality: '호주' },
  { name: '벤 홀로웨이', nationality: '호주' },
  { name: '딜런 애슈퍼드', nationality: '호주' },
];

function emptyUlsanStats(): FuturesPlayerStats {
  return { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 };
}

const isActive = (p: UlsanWhalesPlayer) => !p.transferredToTeamId;
const isPitcher = (p: UlsanWhalesPlayer) => p.role === '투수';
const isStarter = (p: UlsanWhalesPlayer) => p.pitchRole === '선발' || p.position === 'SP';
const byAbility = (a: UlsanWhalesPlayer, b: UlsanWhalesPlayer) =>
  b.ability - a.ability || b.potential - a.potential || a.id.localeCompare(b.id);

/** 주 포지션이 없으면 대신 설 수 있는 포지션 순서 */
const LINEUP_SLOTS: { pos: Position; alt: Position[] }[] = [
  { pos: 'C', alt: [] },
  { pos: 'SS', alt: ['2B', '3B'] },
  { pos: 'CF', alt: ['LF', 'RF'] },
  { pos: '2B', alt: ['SS', '3B'] },
  { pos: '3B', alt: ['SS', '1B', '2B'] },
  { pos: '1B', alt: ['DH', '3B', 'LF', 'RF'] },
  { pos: 'LF', alt: ['RF', 'CF'] },
  { pos: 'RF', alt: ['LF', 'CF'] },
];

/** 주전 9명 (수비 8자리 + 지명타자): 능력치 순, 비슷하면 23세 이하 유망주 우선 */
function pickStartingNine(batters: UlsanWhalesPlayer[]): UlsanWhalesPlayer[] {
  const score = (p: UlsanWhalesPlayer) => p.ability + (p.age <= 23 ? (p.potential - p.ability) * 0.15 : 0);
  const pool = [...batters].sort((a, b) => score(b) - score(a) || byAbility(a, b));
  const nine: UlsanWhalesPlayer[] = [];
  const take = (match: (p: UlsanWhalesPlayer) => boolean) => {
    const idx = pool.findIndex(match);
    if (idx < 0) return false;
    nine.push(pool.splice(idx, 1)[0]);
    return true;
  };
  for (const slot of LINEUP_SLOTS) {
    if (!take((p) => p.position === slot.pos)) take((p) => slot.alt.includes(p.position));
  }
  while (nine.length < 9 && pool.length > 0) nine.push(pool.shift()!);
  return nine;
}

/**
 * 울산 웨일즈 팀 전력 (퓨처스리그 승률 계산용)
 * - 전 선수 평균이 아니라 실제로 경기에 나서는 주전 9명과 주축 투수 10명 기준
 * - 다른 구단 전력은 2군·육성 전원 평균(약 54)이라 주축만 뽑은 값보다 낮으므로 같은 척도로 환산해 반환
 */
export function getUlsanWhalesFuturesStrength(career: CareerSave): number {
  const active = (career.ulsanWhales?.roster ?? []).filter(isActive);
  const nine = pickStartingNine(active.filter((p) => !isPitcher(p)));
  const arms = active.filter(isPitcher).sort(byAbility).slice(0, 10);
  if (nine.length < 9 || arms.length < 5) return 52;
  const avg = (list: UlsanWhalesPlayer[]) => list.reduce((s, p) => s + p.ability, 0) / list.length;
  return Math.max(50, Math.min(64, (avg(nine) + avg(arms)) / 2 - 2.5));
}

/** 퓨처스 3연전 1회분 개인 성적 기록 (주전·백업, 선발·불펜 출전 배분) */
export function recordUlsanSeriesStatsInPlace(
  roster: UlsanWhalesPlayer[],
  rng: SeededRng,
  wins: number,
  losses: number
): void {
  const active = roster.filter(isActive);
  for (const p of active) if (!p.futuresStats) p.futuresStats = emptyUlsanStats();

  // 타자: 주전 9명은 대부분 선발, 나머지는 간헐적 출전
  const batters = active.filter((p) => !isPitcher(p));
  const starters = new Set(pickStartingNine(batters).map((p) => p.id));
  for (const p of batters) {
    const fs = p.futuresStats!;
    const g = starters.has(p.id) ? rng.int(2, 3) : rng.next() < 0.5 ? rng.int(1, 2) : 0;
    if (g === 0) continue;
    const ab = starters.has(p.id) ? g * 3 + rng.int(0, g) : g * rng.int(1, 2);
    const hitRate = Math.max(0.19, Math.min(0.37, 0.262 + (p.ability - 63) * 0.006));
    const hrRate = Math.max(0.004, Math.min(0.055, 0.016 + (p.ability - 63) * 0.0022));
    let h = 0;
    let hr = 0;
    for (let i = 0; i < ab; i++) {
      if (rng.next() >= hitRate) continue;
      h += 1;
      if (rng.next() < hrRate / hitRate) hr += 1;
    }
    let rbi = hr;
    for (let i = 0; i < h; i++) if (rng.next() < 0.38) rbi += 1;
    fs.G += g;
    fs.AB += ab;
    fs.H += h;
    fs.HR += hr;
    fs.RBI += rbi;
  }

  // 투수: 선발 6명이 돌아가며 3경기, 나머지 이닝은 불펜이 분담
  const arms = active.filter(isPitcher);
  const games = wins + losses;
  const rotation = arms.filter(isStarter).sort(byAbility).slice(0, 6);
  const restOrder = (a: UlsanWhalesPlayer, b: UlsanWhalesPlayer) =>
    a.futuresStats!.G - b.futuresStats!.G || byAbility(a, b);
  const seriesStarters = [...rotation].sort(restOrder).slice(0, Math.min(3, Math.max(1, games)));
  const starterIds = new Set(seriesStarters.map((p) => p.id));
  const relievers = rng
    .shuffle(arms.filter((p) => !starterIds.has(p.id) && !rotation.includes(p)))
    .slice(0, 9);
  const appeared: UlsanWhalesPlayer[] = [];
  const pitch = (p: UlsanWhalesPlayer, outs: number, g: number) => {
    const fs = p.futuresStats!;
    const era = Math.max(2.1, Math.min(7.2, 4.7 - (p.ability - 63) * 0.2));
    let er = 0;
    for (let i = 0; i < outs; i++) if (rng.next() < era / 27) er += 1;
    const soRate = Math.max(0.14, Math.min(0.36, 0.22 + (p.ability - 63) * 0.009));
    let so = 0;
    for (let i = 0; i < outs; i++) if (rng.next() < soRate) so += 1;
    fs.G += g;
    fs.outs += outs;
    fs.ER += er;
    fs.SO += so;
    appeared.push(p);
  };
  for (const p of seriesStarters) pitch(p, rng.int(13, 18), 1);
  for (const p of relievers) {
    const g = rng.next() < 0.3 ? 2 : 1;
    pitch(p, g === 2 ? rng.int(4, 6) : rng.int(2, 4), g);
  }
  // 승패 수는 팀 시리즈 성적과 일치 (선발 60% · 불펜 40%)
  const decide = (key: 'W' | 'L', count: number) => {
    for (let i = 0; i < count && appeared.length > 0; i++) {
      const fromStarter = relievers.length === 0 || rng.next() < 0.6;
      const pool = fromStarter ? seriesStarters : relievers;
      if (pool.length === 0) continue;
      pool[rng.int(0, pool.length - 1)].futuresStats![key] += 1;
    }
  };
  decide('W', wins);
  decide('L', losses);
}

/** 이번 시즌 팀 내 부문 1위 (타율 100타수 · 평균자책점 40이닝 이상, 시즌 초에는 팀 경기 수에 비례) */
export function getUlsanWhalesLeaders(career: CareerSave): {
  avg?: UlsanWhalesPlayer;
  hr?: UlsanWhalesPlayer;
  era?: UlsanWhalesPlayer;
  wins?: UlsanWhalesPlayer;
} {
  const played = (career.ulsanWhales?.roster ?? []).filter((p) => isActive(p) && (p.futuresStats?.G ?? 0) > 0);
  const teamGames = career.futuresStandings?.['울산']?.games ?? 0;
  const minAb = Math.min(100, Math.max(1, Math.round(teamGames * 1.6)));
  const minOuts = Math.min(120, Math.max(1, Math.round(teamGames * 1.6)));
  const best = (list: UlsanWhalesPlayer[], score: (f: FuturesPlayerStats) => number) =>
    [...list].sort((a, b) => score(b.futuresStats!) - score(a.futuresStats!) || a.id.localeCompare(b.id))[0];
  const bats = played.filter((p) => !isPitcher(p));
  const arms = played.filter(isPitcher);
  return {
    avg: best(bats.filter((p) => p.futuresStats!.AB >= minAb), (f) => f.H / f.AB),
    hr: best(bats.filter((p) => p.futuresStats!.HR > 0), (f) => f.HR * 1000 + f.RBI),
    era: best(arms.filter((p) => p.futuresStats!.outs >= minOuts), (f) => -f.ER / f.outs),
    wins: best(arms.filter((p) => p.futuresStats!.W > 0), (f) => f.W * 1000 - f.L),
  };
}

/** 남부리그 내 현재 순위 (1위부터) */
export function getUlsanWhalesDivisionRank(career: CareerSave): number | null {
  const map = career.futuresStandings;
  if (!map?.['울산'] || map['울산'].games === 0) return null;
  const pct = (id: string) => {
    const r = map[id];
    return r && r.wins + r.losses > 0 ? r.wins / (r.wins + r.losses) : 0;
  };
  return (
    1 +
    FUTURES_SOUTH_TEAMS.filter(
      (id) =>
        id !== '울산' &&
        (pct(id) > pct('울산') || (pct(id) === pct('울산') && (map[id]?.wins ?? 0) > map['울산'].wins))
    ).length
  );
}

/** 종료된 시즌의 팀 성적·부문 1위를 보관 (같은 시즌은 한 번만) */
function archiveFinishedSeasonInPlace(career: CareerSave, season: number): void {
  const uw = career.ulsanWhales!;
  const row = career.futuresStandings?.['울산'];
  const history = uw.seasonHistory ?? [];
  if (!row || row.games === 0 || history.some((h) => h.season === season)) return;
  const leaders = getUlsanWhalesLeaders(career);
  const summary: UlsanWhalesSeasonSummary = {
    season,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    divisionRank: getUlsanWhalesDivisionRank(career) ?? FUTURES_SOUTH_TEAMS.length,
    transfersToKbo: (uw.transferHistory ?? []).filter((h) => h.season === season).length,
  };
  if (leaders.avg) {
    const f = leaders.avg.futuresStats!;
    summary.avgLeader = `${leaders.avg.name} ${(f.H / f.AB).toFixed(3).replace(/^0/, '')}`;
  }
  if (leaders.hr) summary.hrLeader = `${leaders.hr.name} ${leaders.hr.futuresStats!.HR}개`;
  if (leaders.era) {
    const f = leaders.era.futuresStats!;
    summary.eraLeader = `${leaders.era.name} ${((f.ER * 27) / f.outs).toFixed(2)}`;
  }
  uw.seasonHistory = [summary, ...history].slice(0, SEASON_HISTORY_LIMIT);
}

/** 나이·출전·성적에 따른 연 1회 성장과 노쇠 */
function developPlayerInPlace(p: UlsanWhalesPlayer, rng: SeededRng): void {
  const fs = p.futuresStats;
  const regular = Boolean(fs && (isPitcher(p) ? fs.outs >= 120 : fs.AB >= 150));
  let delta: number;
  if (p.age <= 23) delta = rng.int(0, 2) + (regular ? 1 : 0);
  else if (p.age <= 26) delta = rng.int(-1, 2) + (regular && rng.next() < 0.5 ? 1 : 0);
  else if (p.age <= 30) delta = rng.int(-1, 1);
  else if (p.age <= 33) delta = rng.int(-2, 0);
  else delta = rng.int(-3, -1);
  p.ability = Math.max(45, Math.min(Math.max(p.ability, p.potential), p.ability + delta));
  // 잠재력은 나이가 들수록 현재 능력치에 수렴
  if (p.age >= 25 && p.potential > p.ability) {
    const gap = p.potential - p.ability;
    p.potential -= Math.min(gap, p.age >= 30 ? Math.max(2, Math.ceil(gap * 0.6)) : rng.int(0, 2));
  }
  p.potential = Math.max(p.potential, p.ability);
}

/** 명단 정리 우선순위 점수 (낮을수록 먼저 방출) */
function keepScore(p: UlsanWhalesPlayer): number {
  const upside = Math.max(0, p.potential - p.ability);
  return p.ability + upside * (p.age <= 22 ? 0.5 : p.age <= 25 ? 0.35 : 0.1) - Math.max(0, p.age - 30) * 0.4;
}

const positionCount = (roster: UlsanWhalesPlayer[], pos: Position) =>
  roster.filter((p) => p.position === pos || (pos === 'RP' && p.position === 'CL') || (pos === '1B' && p.position === 'DH'))
    .length;

function nextFreeUniformNumber(roster: UlsanWhalesPlayer[]): number {
  const used = new Set(roster.map((p) => p.uniformNumber));
  for (let n = 1; n <= 199; n++) if (!used.has(n)) return n;
  return 199;
}

function collectUsedNames(career: CareerSave): Set<string> {
  return new Set([
    ...Object.values(career.players).map((p) => p.name),
    ...(career.ulsanWhales?.roster ?? []).map((p) => p.name),
    ...(career.ulsanWhales?.transferHistory ?? []).map((h) => h.playerName),
    ...(career.draftState?.candidates ?? []).map((c) => c.name),
  ]);
}

function createVirtualUlsanPlayer(
  career: CareerSave,
  season: number,
  seq: number,
  pos: Position,
  usedNames: Set<string>,
  rng: SeededRng
): UlsanWhalesPlayer {
  let name = '';
  for (let i = 0; i < 200; i++) {
    name = `${rng.pick(VIRTUAL_LAST_NAMES)}${rng.pick(VIRTUAL_FIRST_NAMES)}`;
    if (!usedNames.has(name)) break;
  }
  usedNames.add(name);
  const pitcher = pos === 'SP' || pos === 'RP';
  const drafted = rng.next() < 0.3; // KBO 구단을 거친 재도전 선수
  const birthYear = season - (drafted ? rng.int(24, 28) : rng.int(19, 23));
  const birthDate = generateVirtualBirthDate(rng, birthYear);
  const ability = drafted ? rng.int(52, 59) : rng.int(48, 55);
  const left = rng.next() < (pitcher ? 0.28 : 0.1);
  return {
    id: `ulsan-v-${season}-${seq}`,
    name,
    age: calculateKoreanFullAge(birthDate, `${season}-01-01`) ?? season - birthYear,
    birthYear,
    birthDate,
    role: pitcher ? '투수' : '타자',
    position: pos,
    pitchRole: pitcher ? (pos === 'SP' ? '선발' : '중간') : undefined,
    ability,
    potential: ability + (drafted ? rng.int(2, 7) : rng.int(8, 15)),
    isForeign: false,
    nationality: '한국',
    previousClub: drafted ? 'KBO 구단 육성선수 출신' : rng.next() < 0.6 ? '대학 졸업' : '독립리그',
    hasKboDraftHistory: drafted,
    salaryKrwBillion: 0.33,
    uniformNumber: nextFreeUniformNumber(career.ulsanWhales!.roster),
    handedness: left ? '좌투좌타' : rng.next() < 0.25 ? '우투좌타' : '우투우타',
    heightCm: pitcher ? rng.int(180, 192) : rng.int(174, 187),
    weightKg: pitcher ? rng.int(80, 98) : rng.int(74, 95),
    scoutingNote: `${season} ${drafted ? '공개 테스트 합격' : '울산 신인'} · 가상 선수`,
  };
}

function createVirtualForeigner(
  career: CareerSave,
  season: number,
  seq: number,
  usedNames: Set<string>,
  rng: SeededRng
): UlsanWhalesPlayer | null {
  const choices = VIRTUAL_ASIAN_FOREIGN_NAMES.filter((x) => !usedNames.has(x.name));
  if (choices.length === 0) return null;
  const picked = rng.pick(choices);
  usedNames.add(picked.name);
  const roster = career.ulsanWhales!.roster;
  const foreignBats = roster.filter((p) => isActive(p) && p.isForeign && !isPitcher(p)).length;
  const pitcher = foreignBats >= 1 || rng.next() < 0.5;
  const starter = roster.filter((p) => isActive(p) && p.isForeign && isStarter(p)).length < 2;
  const birthYear = season - rng.int(24, 30);
  const birthDate = generateVirtualBirthDate(rng, birthYear);
  const ability = rng.int(64, 71);
  return {
    id: `ulsan-vf-${season}-${seq}`,
    name: picked.name,
    age: calculateKoreanFullAge(birthDate, `${season}-01-01`) ?? season - birthYear,
    birthYear,
    birthDate,
    role: pitcher ? '투수' : '타자',
    position: pitcher ? (starter ? 'SP' : 'RP') : rng.pick<Position>(['1B', 'LF', 'RF', '3B']),
    pitchRole: pitcher ? (starter ? '선발' : '필승조') : undefined,
    ability,
    potential: ability + rng.int(1, 5),
    isForeign: true,
    nationality: picked.nationality,
    previousClub: picked.nationality === '호주' ? '호주 프로리그' : `${picked.nationality} 독립·실업리그`,
    hasKboDraftHistory: false,
    salaryKrwBillion: 1.1,
    totalCapUsd: rng.int(14, 19) * 5_000, // $70,000 ~ $95,000 (상한 $100,000)
    uniformNumber: nextFreeUniformNumber(roster),
    handedness: rng.next() < 0.3 ? '좌투좌타' : '우투우타',
    heightCm: rng.int(178, 192),
    weightKg: rng.int(78, 100),
    scoutingNote: `${season} 신규 외국인 · 가상 선수`,
  };
}

/**
 * 울산을 떠난(은퇴·방출) KBO 출신 선수의 원본 기록 정리
 * - 원본 선수는 울산 합류 때 '제외후보'로 보관돼 있으므로 은퇴 시에만 '은퇴'로 전환
 */
function closeSourcePlayerInPlace(career: CareerSave, up: UlsanWhalesPlayer, retired: boolean): void {
  const src = up.sourcePlayerId ? career.players[up.sourcePlayerId] : undefined;
  if (!src || src.rosterTier !== '제외후보') return;
  if (retired) src.rosterTier = '은퇴';
  const rec = (career.releasedPlayersTracker ?? []).find((r) => r.playerId === src.id);
  if (rec) {
    rec.status = retired ? '은퇴' : '독립리그/울산';
    rec.currentTeamLabel = retired ? '현역 은퇴' : '무소속';
    rec.statusUpdatedDate = `${career.season}-12-01`;
    rec.note = retired ? '울산 웨일즈에서 현역 은퇴' : '울산 웨일즈와 재계약 불발';
  }
}

/**
 * 새 시즌 명단 개편 (시즌 전환 시 1회)
 * 성적 보관 → 이적 선수 정리 → 나이 동기화·성장/노쇠 → 은퇴·방출 → 외국인·신인 충원
 */
export function rolloverUlsanWhalesRosterInPlace(career: CareerSave, nextSeason: number): void {
  const uw = career.ulsanWhales!;
  // 같은 시즌에 대해 다시 불려도 성장·방출을 반복하지 않음
  if (uw.rosterMoves?.season === nextSeason) return;
  archiveFinishedSeasonInPlace(career, nextSeason - 1);

  const rng = new SeededRng((career.seed ?? 1) * 31 + nextSeason * 7919 + 417);
  const nextIso = `${nextSeason}-01-01`;
  const left: { name: string; position: Position; reason: string }[] = [];
  const joined: { name: string; position: Position; reason: string }[] = [];

  uw.roster = uw.roster.filter(isActive);
  for (const p of uw.roster) {
    syncEntityAgeInPlace(p, nextIso);
    developPlayerInPlace(p, rng);
    p.futuresStats = emptyUlsanStats();
  }

  const leave = (p: UlsanWhalesPlayer, reason: string, retired: boolean) => {
    uw.roster = uw.roster.filter((x) => x.id !== p.id);
    left.push({ name: p.name, position: p.position, reason });
    closeSourcePlayerInPlace(career, p, retired);
  };
  for (const p of [...uw.roster]) {
    if (p.isForeign) {
      if (p.age >= 36 || p.ability < 62 || rng.next() < 0.18) leave(p, '재계약 불발', false);
    } else if (p.age >= 39 || (p.age >= 35 && (p.ability < 56 || rng.next() < 0.3))) {
      leave(p, '은퇴', true);
    }
  }
  // 신인 자리 확보: 포지션별 최소 인원을 지키며 하위 선수부터 최대 9명 방출
  const keepTarget = ULSAN_ROSTER_TARGET - 8;
  for (let i = 0; i < 9 && uw.roster.length > keepTarget; i++) {
    const target = uw.roster
      .filter((p) => {
        if (p.isForeign) return false;
        const slot = POSITION_TARGETS.find(
          ([pos]) => pos === (p.position === 'CL' ? 'RP' : p.position === 'DH' ? '1B' : p.position)
        );
        return !slot || positionCount(uw.roster, slot[0]) > slot[1] - 1;
      })
      .sort((a, b) => keepScore(a) - keepScore(b) || a.id.localeCompare(b.id))[0];
    if (!target) break;
    leave(target, '방출', false);
  }

  const usedNames = collectUsedNames(career);
  let seq = 0;
  while (uw.roster.filter((p) => p.isForeign).length < 5) {
    const f = createVirtualForeigner(career, nextSeason, ++seq, usedNames, rng);
    if (!f) break;
    uw.roster.push(f);
    joined.push({ name: f.name, position: f.position, reason: '외국인' });
  }
  while (uw.roster.length < ULSAN_ROSTER_TARGET) {
    const [pos] = [...POSITION_TARGETS].sort(
      (a, b) => positionCount(uw.roster, a[0]) / a[1] - positionCount(uw.roster, b[0]) / b[1]
    )[0];
    const p = createVirtualUlsanPlayer(career, nextSeason, ++seq, pos, usedNames, rng);
    uw.roster.push(p);
    joined.push({ name: p.name, position: p.position, reason: p.hasKboDraftHistory ? '공개 테스트' : '신인' });
  }
  uw.rosterMoves = { season: nextSeason, joined, left };
}

/**
 * 방출 후 미계약 상태로 울산 웨일즈행을 택할 선수인지 (대상자의 약 35%, 같은 세이브·시즌에서는 항상 같은 결과)
 * - 사용자 구단은 그 전까지 FA 시장에서 평소처럼 영입 가능하며, 시장이 닫힐 때까지 남은 선수에게만 적용
 */
export function isReleasedPlayerBoundForUlsan(career: CareerSave, player: Player): boolean {
  if (!career.ulsanWhales || player.rosterTier !== 'FA' || player.category !== '국내') return false;
  if (!player.releasedAfter2026 || player.ability > 62) return false;
  if (player.ability < 52 || player.age > 34 || player.militaryStatus === '복무 중' || player.isTwoWay) return false;
  const key = `${career.seed}:${player.releaseDate ?? ''}:${player.id}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 100 < 35;
}

/**
 * KBO 방출 선수의 울산 웨일즈 실제 합류
 * - 원본 선수는 지우지 않고 '제외후보'로 보관하며, KBO 구단이 다시 영입하면 통산 기록 그대로 복귀
 * @returns 합류 성사 여부 (자리·나이·기량 조건이 안 맞으면 false)
 */
export function tryJoinReleasedPlayerToUlsanInPlace(
  career: CareerSave,
  player: Player | undefined,
  releasedFromTeamId: TeamId
): boolean {
  const uw = career.ulsanWhales;
  if (!uw || !player || player.rosterTier !== 'FA' || player.category !== '국내') return false;
  if (player.age > 34 || player.ability < 52 || player.ability > 66) return false;
  if (player.militaryStatus === '복무 중' || player.isTwoWay) return false;
  const active = uw.roster.filter(isActive);
  if (active.length >= ULSAN_ROSTER_MAX || active.some((p) => p.name === player.name)) return false;
  if (!uw.rosterMoves) uw.rosterMoves = { season: career.season, joined: [], left: [] };
  const moves = uw.rosterMoves;
  if (moves.joined.filter((j) => j.reason === 'KBO 방출').length >= MAX_RELEASED_JOINERS_PER_SEASON) return false;

  const fromLabel = KBO_TEAMS[releasedFromTeamId]?.shortName ?? releasedFromTeamId;
  const throwsLeft = player.throws === 'L';
  uw.roster.push({
    id: `ulsan-kbo-${moves.season}-${player.id}`,
    sourcePlayerId: player.id,
    name: player.name,
    age: player.age,
    birthYear: player.birthYear,
    birthDate: player.birthDate ?? null,
    role: player.role,
    position: player.position,
    pitchRole: player.pitchRole,
    ability: player.ability,
    potential: Math.max(player.ability, player.potential),
    isForeign: false,
    nationality: player.nationality ?? '한국',
    previousClub: `前 ${fromLabel}`,
    hasKboDraftHistory: true,
    salaryKrwBillion: 0.33,
    uniformNumber: nextFreeUniformNumber(uw.roster),
    handedness:
      player.throws && player.bats
        ? `${throwsLeft ? '좌투' : '우투'}${player.bats === 'L' ? '좌타' : player.bats === 'S' ? '양타' : '우타'}`
        : undefined,
    heightCm: player.heightCm ?? undefined,
    weightKg: player.weightKg ?? undefined,
    scoutingNote: `${moves.season} ${fromLabel} 방출 후 합류 · KBO 재진입 도전`,
    futuresStats: emptyUlsanStats(),
  });
  player.formerTeamId = releasedFromTeamId;
  player.rosterTier = '제외후보';
  player.gameDayActive = false;
  moves.joined.push({ name: player.name, position: player.position, reason: 'KBO 방출' });
  const rec = (career.releasedPlayersTracker ?? []).find((r) => r.playerId === player.id);
  if (rec) {
    rec.status = '독립리그/울산';
    rec.currentTeamLabel = '울산 웨일즈';
    rec.statusUpdatedDate = `${moves.season}-01-25`;
    rec.note = '울산 웨일즈 입단 · KBO 재진입 도전 중';
  }
  return true;
}
