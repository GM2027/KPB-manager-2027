/**
 * 선수 기록실 — 팀별 선수 성적 집계 (표시 전용, 저장 데이터 변경 없음)
 *  · 현재 시즌 : 선수 시즌 성적
 *  · 최근 N경기 : 팀의 최근 N경기 박스스코어 합산
 *  · 지난 시즌 : 선수별 연도별 공식 기록(historicalSeasons) — 현재 소속 선수 기준
 */
import type { BatterStats, CareerSave, GameRecord, PitcherStats, Player, TeamId, V18SeasonStatRecord } from '../types/kbo';
import { calcAVG, calcERA, calcOBP, calcSLG, calcWHIP, emptyBatterStats, emptyPitcherStats, getPlayerSeasonBatterStats, getPlayerSeasonPitcherStats } from './stats';
import { computeBatterSaber, computePitcherSaber, computeSaberLeagueEnv } from './sabermetrics';

export type StatsPeriod = { kind: 'season' } | { kind: 'recent'; games: number } | { kind: 'history'; season: number };

export interface HubBatterRow {
  id: string;
  name: string;
  position: string;
  tier: string;
  G: number;
  PA: number;
  AB: number;
  H: number;
  HR: number;
  RBI: number;
  R: number;
  SB: number;
  BB: number;
  SO: number;
  AVG: number | null;
  OBP: number | null;
  SLG: number | null;
  OPS: number | null;
  wRCPlus: number | null;
}

export interface HubPitcherRow {
  id: string;
  name: string;
  position: string;
  tier: string;
  G: number;
  GS: number;
  outs: number;
  W: number;
  L: number;
  SV: number;
  HLD: number;
  SO: number;
  BB: number;
  ERA: number | null;
  WHIP: number | null;
  FIP: number | null;
}

const EXCLUDED_TIERS = new Set(['은퇴', 'FA', '해외이적']);
const n = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** 팀 소속 선수 (은퇴·FA·해외이적 제외) */
export function getTeamStatPlayers(career: CareerSave, teamId: TeamId): Player[] {
  return Object.values(career.players).filter((p) => p && p.teamId === teamId && !EXCLUDED_TIERS.has(p.rosterTier));
}

/** 팀의 최근 N경기 (정규시즌·포스트시즌 포함, 경기 순서대로) */
export function getTeamRecentGames(career: CareerSave, teamId: TeamId, count: number): GameRecord[] {
  const games = (career.gamesLedger ?? []).filter((g) => g && g.boxscore && (g.awayTeam === teamId || g.homeTeam === teamId));
  const sorted = [...games].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.round - b.round));
  return sorted.slice(-Math.max(1, count));
}

/** 지난 시즌 목록 (팀 선수들의 연도별 기록에 있는 시즌, 최신순) */
export function getHistorySeasons(players: Player[], currentSeason: number): number[] {
  const set = new Set<number>();
  for (const p of players) {
    for (const r of [...(p.historicalSeasons ?? []), ...(p.twoWayAltHistoricalSeasons ?? [])]) {
      if (r && typeof r.season === 'number' && r.season < currentSeason) set.add(r.season);
    }
  }
  return [...set].sort((a, b) => b - a);
}

function parseIpToOuts(ip: string | number | undefined): number {
  if (ip === undefined || ip === null) return 0;
  const s = String(ip).trim();
  const frac = /^(\d+)\s+(\d)\/3$/.exec(s);
  if (frac) return Number(frac[1]) * 3 + Number(frac[2]);
  const m = /^(\d+)(?:\.(\d))?$/.exec(s);
  if (!m) return 0;
  return Number(m[1]) * 3 + Math.min(2, Number(m[2] ?? 0));
}

const isPitcherHist = (r: V18SeasonStatRecord) => r.IP !== undefined || r.ERA !== undefined || r.W !== undefined;
const isBatterHist = (r: V18SeasonStatRecord) => r.AB !== undefined || r.AVG !== undefined || r.RBI !== undefined;

function histRows(p: Player, season: number): V18SeasonStatRecord[] {
  return [...(p.historicalSeasons ?? []), ...(p.twoWayAltHistoricalSeasons ?? [])].filter((r) => r && r.season === season);
}

function batterRowFrom(p: Player, b: BatterStats, wrc: number | null): HubBatterRow {
  const obp = calcOBP(b.H, b.BB, b.HBP, b.AB, b.SF);
  const slg = calcSLG(b.TB, b.AB);
  return {
    id: p.id,
    name: p.name,
    position: p.position,
    tier: p.rosterTier,
    G: n(b.G),
    PA: n(b.PA),
    AB: n(b.AB),
    H: n(b.H),
    HR: n(b.HR),
    RBI: n(b.RBI),
    R: n(b.R),
    SB: n(b.SB),
    BB: n(b.BB),
    SO: n(b.SO),
    AVG: calcAVG(b.H, b.AB),
    OBP: obp,
    SLG: slg,
    OPS: obp !== null && slg !== null ? obp + slg : null,
    wRCPlus: wrc,
  };
}

function pitcherRowFrom(p: Player, s: PitcherStats, fip: number | null): HubPitcherRow {
  return {
    id: p.id,
    name: p.name,
    position: p.position,
    tier: p.rosterTier,
    G: n(s.G),
    GS: n(s.GS),
    outs: n(s.outs),
    W: n(s.W),
    L: n(s.L),
    SV: n(s.SV),
    HLD: n(s.HLD),
    SO: n(s.SO),
    BB: n(s.BB),
    ERA: calcERA(s.ER, s.outs),
    WHIP: calcWHIP(s.H, s.BB, s.outs),
    FIP: fip,
  };
}

/** 최근 N경기 박스스코어를 선수별로 합산 */
function sumRecent(games: GameRecord[], teamId: TeamId) {
  const bat = new Map<string, BatterStats>();
  const pit = new Map<string, PitcherStats>();
  for (const g of games) {
    const box = g.boxscore;
    if (!box) continue;
    const home = g.homeTeam === teamId;
    const bLines = home ? box.homeBatters : box.awayBatters;
    const pLines = home ? box.homePitchers : box.awayPitchers;
    for (const l of bLines ?? []) {
      const t = bat.get(l.playerId) ?? emptyBatterStats(false);
      t.G = n(t.G) + 1;
      for (const k of ['PA', 'AB', 'H', 'B2', 'B3', 'HR', 'BB', 'HBP', 'SF', 'SO', 'R', 'RBI', 'SB', 'TB'] as const) {
        t[k] = n(t[k]) + n(l[k]);
      }
      bat.set(l.playerId, t);
    }
    for (const l of pLines ?? []) {
      const t = pit.get(l.playerId) ?? emptyPitcherStats(false);
      t.G = n(t.G) + 1;
      for (const k of ['GS', 'outs', 'W', 'L', 'HLD', 'SV', 'H', 'BB', 'SO', 'ER', 'R', 'HR', 'PC'] as const) {
        t[k] = n(t[k]) + n(l[k]);
      }
      pit.set(l.playerId, t);
    }
  }
  return { bat, pit };
}

export interface TeamStatsTable {
  batters: HubBatterRow[];
  pitchers: HubPitcherRow[];
  /** 최근 N경기 실제 집계 경기 수 */
  gamesCounted?: number;
}

export function buildTeamStatsTable(career: CareerSave, teamId: TeamId, period: StatsPeriod): TeamStatsTable {
  const players = getTeamStatPlayers(career, teamId);
  const env = computeSaberLeagueEnv(career.players);
  const batters: HubBatterRow[] = [];
  const pitchers: HubPitcherRow[] = [];

  if (period.kind === 'season') {
    for (const p of players) {
      const b = p.role === '타자' || p.isTwoWay ? getPlayerSeasonBatterStats(p) : null;
      if (b && n(b.PA) > 0) batters.push(batterRowFrom(p, b, computeBatterSaber(b, env).wRCPlus));
      const s = p.role === '투수' || p.isTwoWay ? getPlayerSeasonPitcherStats(p) : null;
      if (s && n(s.outs) + n(s.G) > 0) pitchers.push(pitcherRowFrom(p, s, n(s.outs) > 0 ? computePitcherSaber(s, env).FIP : null));
    }
    return { batters, pitchers };
  }

  if (period.kind === 'recent') {
    const games = getTeamRecentGames(career, teamId, period.games);
    const { bat, pit } = sumRecent(games, teamId);
    for (const [id, b] of bat) {
      const p = career.players[id];
      if (!p || n(b.PA) <= 0) continue;
      batters.push(batterRowFrom(p, b, computeBatterSaber(b, env).wRCPlus));
    }
    for (const [id, s] of pit) {
      const p = career.players[id];
      if (!p) continue;
      pitchers.push(pitcherRowFrom(p, s, n(s.outs) > 0 ? computePitcherSaber(s, env).FIP : null));
    }
    return { batters, pitchers, gamesCounted: games.length };
  }

  // 지난 시즌 (공식 연도별 기록, 같은 시즌 분할 기록은 합산)
  for (const p of players) {
    const rows = histRows(p, period.season);
    const bRows = rows.filter(isBatterHist);
    const pRows = rows.filter(isPitcherHist);
    if (bRows.length > 0 && (p.role === '타자' || p.isTwoWay)) {
      const sum = (k: keyof V18SeasonStatRecord) => bRows.reduce((a, r) => a + n(r[k] as number | undefined), 0);
      const AB = sum('AB');
      const H = sum('H');
      const one = bRows.length === 1 ? bRows[0] : null;
      const avg = AB > 0 ? H / AB : (one?.AVG ?? null);
      const obp = one?.OBP ?? null;
      const slg = one?.SLG ?? (AB > 0 ? (H + sum('B2') + 2 * sum('B3') + 3 * sum('HR')) / AB : null);
      batters.push({
        id: p.id,
        name: p.name,
        position: p.position,
        tier: p.rosterTier,
        G: sum('G'),
        PA: sum('PA'),
        AB,
        H,
        HR: sum('HR'),
        RBI: sum('RBI'),
        R: sum('R'),
        SB: sum('SB'),
        BB: sum('BB'),
        SO: sum('SO'),
        AVG: avg,
        OBP: obp,
        SLG: slg,
        OPS: one?.OPS ?? (obp !== null && slg !== null ? obp + slg : null),
        wRCPlus: null,
      });
    }
    if (pRows.length > 0 && (p.role === '투수' || p.isTwoWay)) {
      const sum = (k: keyof V18SeasonStatRecord) => pRows.reduce((a, r) => a + n(r[k] as number | undefined), 0);
      const outs = pRows.reduce((a, r) => a + parseIpToOuts(r.IP), 0);
      const ER = sum('ER');
      const one = pRows.length === 1 ? pRows[0] : null;
      pitchers.push({
        id: p.id,
        name: p.name,
        position: p.position,
        tier: p.rosterTier,
        G: sum('G'),
        GS: 0,
        outs,
        W: sum('W'),
        L: sum('L'),
        SV: sum('SV'),
        HLD: sum('HLD'),
        SO: sum('SO'),
        BB: sum('BB'),
        ERA: outs > 0 && pRows.some((r) => r.ER !== undefined) ? (ER * 27) / outs : (one?.ERA ?? null),
        WHIP: one?.WHIP ?? null,
        FIP: null,
      });
    }
  }
  return { batters, pitchers };
}
