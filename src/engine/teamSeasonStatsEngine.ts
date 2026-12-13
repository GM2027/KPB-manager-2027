import { getActiveTeamIds } from '../data/kboTeams';
import {
  ArchivedTeamSeasonRow,
  BoxscoreBatterLine,
  BoxscorePitcherLine,
  CareerSave,
  TeamId,
  TeamSeasonStatTotals,
} from '../types/kbo';
import {
  calcERA,
  calcSLG,
  calcWHIP,
  computeStandings,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
} from './stats';

const BAT_KEYS = ['PA', 'AB', 'H', 'HR', 'BB', 'HBP', 'SF', 'SO', 'SB', 'TB'] as const;

function emptyTotals(): TeamSeasonStatTotals {
  return {
    bat: { PA: 0, AB: 0, H: 0, HR: 0, BB: 0, HBP: 0, SF: 0, SO: 0, SB: 0, TB: 0 },
    pit: { outs: 0, H: 0, BB: 0, SO: 0, ER: 0, HR: 0, SV: 0, HLD: 0 },
  };
}

const PIT_KEYS = ['outs', 'H', 'BB', 'SO', 'ER', 'HR', 'SV', 'HLD'] as const;

function addFrom<K extends string>(target: Record<K, number>, src: object, keys: readonly K[]): void {
  const s = src as Partial<Record<K, number | null>>;
  for (const k of keys) target[k] += Number(s[k] ?? 0) || 0;
}

/** 구단 누적 기록이 없는 세이브는 현재 소속 선수들의 시즌 기록 합으로 시작 */
function buildFromRosters(career: CareerSave): Partial<Record<TeamId, TeamSeasonStatTotals>> {
  const teams: Partial<Record<TeamId, TeamSeasonStatTotals>> = {};
  for (const tid of getActiveTeamIds(career)) teams[tid] = emptyTotals();
  for (const p of Object.values(career.players)) {
    const t = teams[p.teamId];
    if (!t) continue;
    const bat = getPlayerSeasonBatterStats(p);
    if (bat) addFrom(t.bat, bat, BAT_KEYS);
    const pit = getPlayerSeasonPitcherStats(p);
    if (pit) addFrom(t.pit, pit, PIT_KEYS);
  }
  return teams;
}

/** 경기 누적 전에 호출: 이번 시즌 구단 기록 저장소를 준비 */
function ensureTeamSeasonStats(career: CareerSave): Partial<Record<TeamId, TeamSeasonStatTotals>> {
  if (career.teamSeasonStats?.season !== career.season) {
    const hasPriorGames = career.gamesLedger.some((g) => !g.isPostseason);
    career.teamSeasonStats = {
      season: career.season,
      teams: hasPriorGames ? buildFromRosters(career) : {},
    };
  }
  return career.teamSeasonStats!.teams;
}

/** 정규시즌 1경기의 구단 타격·투구 기록 누적 (선수 개인 기록에 더하기 전에 호출) */
export function accumulateTeamSeasonStatsInPlace(
  career: CareerSave,
  sides: { teamId: TeamId; batters: BoxscoreBatterLine[]; pitchers: BoxscorePitcherLine[] }[]
): void {
  const teams = ensureTeamSeasonStats(career);
  for (const side of sides) {
    const t = (teams[side.teamId] ??= emptyTotals());
    for (const b of side.batters) addFrom(t.bat, b, BAT_KEYS);
    for (const p of side.pitchers) addFrom(t.pit, p, PIT_KEYS);
  }
}

/** 이번 시즌 구단별 순위·팀 기록 (정규시즌) */
export function getTeamSeasonRows(career: CareerSave): ArchivedTeamSeasonRow[] {
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const totals =
    career.teamSeasonStats?.season === career.season
      ? career.teamSeasonStats.teams
      : standings.some((r) => r.games > 0)
        ? buildFromRosters(career)
        : {};
  return standings.map((r) => {
    const t = totals[r.teamId];
    const bat = t?.bat;
    const pit = t?.pit;
    const obpDen = bat ? bat.AB + bat.BB + bat.HBP + bat.SF : 0;
    const obp = bat && obpDen > 0 ? (bat.H + bat.BB + bat.HBP) / obpDen : null;
    const slg = bat ? calcSLG(bat.TB, bat.AB) : null;
    return {
      teamId: r.teamId,
      rank: r.rank,
      games: r.games,
      wins: r.wins,
      losses: r.losses,
      draws: r.draws,
      pct: r.pct,
      gb: r.gb,
      runsScored: r.runsScored,
      runsAllowed: r.runsAllowed,
      avg: bat && bat.AB > 0 ? bat.H / bat.AB : null,
      ops: obp !== null && slg !== null ? obp + slg : null,
      hr: bat && bat.PA > 0 ? bat.HR : null,
      sb: bat && bat.PA > 0 ? bat.SB : null,
      era: pit && pit.outs > 0 ? calcERA(pit.ER, pit.outs) : null,
      whip: pit && pit.outs > 0 ? calcWHIP(pit.H, pit.BB, pit.outs) : null,
      so: pit && pit.outs > 0 ? pit.SO : null,
    };
  });
}
