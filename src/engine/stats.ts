import { ALL_TEAM_IDS, getActiveTeamIds, TEAM_IDS } from '../data/kboTeams';
import {
  BatterStats,
  CareerSave,
  GameRecord,
  LeaderboardEntry,
  PitcherStats,
  Player,
  StandingsRow,
  TeamId,
} from '../types/kbo';

/**
 * 오타니식 자동 동시 투타겸업(AUTO_DUAL) 활성 여부
 * - isTwoWay 선수는 별도로 MANUAL(단일 역할) 전환하지 않는 한 기본으로 자동 동시 투타겸업 활성
 */
export function isTwoWayAutoDual(player: Player | null | undefined): boolean {
  return Boolean(player?.isTwoWay && (player.twoWayMode ?? 'AUTO_DUAL') === 'AUTO_DUAL');
}

/**
 * 선수의 현재 시즌 타격 성적 안전 조회 (투타겸업 투수 모드 시 twoWayAltStats 자동 참조)
 */
export function getPlayerSeasonBatterStats(
  player: Player,
  isPostseason = false
): BatterStats | null {
  const primary = isPostseason ? player.postseasonStats : player.stats;
  if (primary && 'AB' in primary) return primary as BatterStats;
  const alt = isPostseason ? player.twoWayAltPostseasonStats : player.twoWayAltStats;
  if (alt && 'AB' in alt) return alt as BatterStats;
  return null;
}

/**
 * 선수의 현재 시즌 투구 성적 안전 조회 (투타겸업 타자 모드 시 twoWayAltStats 자동 참조)
 */
export function getPlayerSeasonPitcherStats(
  player: Player,
  isPostseason = false
): PitcherStats | null {
  const primary = isPostseason ? player.postseasonStats : player.stats;
  if (primary && 'outs' in primary) return primary as PitcherStats;
  const alt = isPostseason ? player.twoWayAltPostseasonStats : player.twoWayAltStats;
  if (alt && 'outs' in alt) return alt as PitcherStats;
  return null;
}

export function emptyBatterStats(isSynthetic = false): BatterStats {
  return {
    G: 0,
    PA: 0,
    AB: 0,
    H: 0,
    B2: 0,
    B3: 0,
    HR: 0,
    BB: 0,
    HBP: 0,
    SF: 0,
    SO: 0,
    R: 0,
    RBI: 0,
    SB: 0,
    TB: 0,
    isSynthetic,
  };
}

export function emptyPitcherStats(isSynthetic = false): PitcherStats {
  return {
    G: 0,
    GS: 0,
    outs: 0,
    W: 0,
    L: 0,
    HLD: 0,
    SV: 0,
    H: 0,
    BB: 0,
    SO: 0,
    ER: 0,
    R: 0,
    HR: 0,
    PC: 0,
    isSynthetic,
  };
}

export function formatIP(outs: number | null | undefined): string {
  if (outs === null || outs === undefined) return '미집계';
  const whole = Math.floor(outs / 3);
  const rem = outs % 3;
  return `${whole}.${rem}`;
}

export function calcAVG(h: number | null, ab: number | null): number | null {
  if (h === null || ab === null || ab <= 0) return null;
  return h / ab;
}

export function calcOBP(
  h: number | null,
  bb: number | null,
  hbp: number | null,
  ab: number | null,
  sf: number | null
): number | null {
  if (h === null || bb === null || ab === null) return null;
  const hbpVal = hbp ?? 0;
  const sfVal = sf ?? 0;
  const denom = ab + bb + hbpVal + sfVal;
  if (denom <= 0) return null;
  return (h + bb + hbpVal) / denom;
}

export function calcSLG(tb: number | null, ab: number | null): number | null {
  if (tb === null || ab === null || ab <= 0) return null;
  return tb / ab;
}

export function calcOPS(b: BatterStats): number | null {
  const obp = calcOBP(b.H, b.BB, b.HBP, b.AB, b.SF);
  const slg = calcSLG(b.TB, b.AB);
  if (obp === null || slg === null) return null;
  return obp + slg;
}

export function calcERA(er: number | null, outs: number | null): number | null {
  if (er === null || outs === null || outs <= 0) return null;
  return (er * 27) / outs;
}

export function calcWHIP(h: number | null, bb: number | null, outs: number | null): number | null {
  if (h === null || bb === null || outs === null || outs <= 0) return null;
  return ((h + bb) * 3) / outs;
}

export function calcWPCT(w: number | null, l: number | null): number | null {
  if (w === null || l === null) return null;
  const denom = w + l;
  if (denom <= 0) return null;
  return w / denom;
}

export function formatRate3(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return val.toFixed(3).replace(/^0(?=\.)/, '');
}

export function formatRate2(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return val.toFixed(2);
}

const standingsCache = new WeakMap<GameRecord[], { signature: string; rows: StandingsRow[] }>();

/** 순위에 영향을 주는 값만 모은 가벼운 서명 (경기 추가·결과 수정 시 달라짐) */
function buildStandingsSignature(gamesLedger: GameRecord[], activeTeamIds?: TeamId[]): string {
  let h = 0;
  for (const g of gamesLedger) {
    const result = g.isDraw ? 0 : g.winner === g.awayTeam ? 1 : 2;
    h = (Math.imul(h, 31) + g.round * 1009 + g.awayRuns * 97 + g.homeRuns * 13 + result * 3 + (g.isPostseason ? 1 : 0)) | 0;
  }
  return `${gamesLedger.length}|${h}|${activeTeamIds?.join(',') ?? ''}`;
}

/** 정규시즌 순위표. 같은 경기 기록으로 반복 호출하면 이전 계산을 재사용하고 행은 복사해 반환합니다. */
export function computeStandings(gamesLedger: GameRecord[], activeTeamIds?: TeamId[]): StandingsRow[] {
  const signature = buildStandingsSignature(gamesLedger, activeTeamIds);
  let cached = standingsCache.get(gamesLedger);
  if (!cached || cached.signature !== signature) {
    cached = { signature, rows: computeStandingsUncached(gamesLedger, activeTeamIds) };
    standingsCache.set(gamesLedger, cached);
  }
  return cached.rows.map((r) => ({ ...r }));
}

function computeStandingsUncached(
  gamesLedger: GameRecord[],
  activeTeamIds?: TeamId[]
): StandingsRow[] {
  const teams: TeamId[] =
    activeTeamIds && activeTeamIds.length > 0
      ? activeTeamIds
      : gamesLedger.some((g) => g.awayTeam === '신생' || g.homeTeam === '신생')
      ? ALL_TEAM_IDS
      : TEAM_IDS;

  const acc: Record<
    TeamId,
    {
      wins: number;
      losses: number;
      draws: number;
      games: number;
      rs: number;
      ra: number;
      results: ('W' | 'L' | 'D')[];
    }
  > = {} as never;

  for (const t of teams) {
    acc[t] = { wins: 0, losses: 0, draws: 0, games: 0, rs: 0, ra: 0, results: [] };
  }

  const regGames = gamesLedger
    .filter((g) => !g.isPostseason)
    .sort((a, b) => a.round - b.round || a.date.localeCompare(b.date));

  for (const g of regGames) {
    const away = acc[g.awayTeam];
    const home = acc[g.homeTeam];
    if (!away || !home) continue;

    away.games += 1;
    home.games += 1;
    away.rs += g.awayRuns;
    away.ra += g.homeRuns;
    home.rs += g.homeRuns;
    home.ra += g.awayRuns;

    if (g.isDraw || g.awayRuns === g.homeRuns) {
      away.draws += 1;
      home.draws += 1;
      away.results.push('D');
      home.results.push('D');
    } else if (g.winner === g.awayTeam) {
      away.wins += 1;
      home.losses += 1;
      away.results.push('W');
      home.results.push('L');
    } else {
      home.wins += 1;
      away.losses += 1;
      home.results.push('W');
      away.results.push('L');
    }
  }

  const rows: StandingsRow[] = teams.map((teamId) => {
    const d = acc[teamId];
    const dec = d.wins + d.losses;
    const pct = dec > 0 ? d.wins / dec : 0;

    // Calculate streak ignoring draws at end or stopping on change
    let streak = '—';
    if (d.results.length > 0) {
      const last = d.results[d.results.length - 1];
      let count = 0;
      for (let i = d.results.length - 1; i >= 0; i--) {
        if (d.results[i] === last) count++;
        else break;
      }
      streak = last === 'W' ? `${count}연승` : last === 'L' ? `${count}연패` : `${count}무`;
    }

    return {
      rank: 1,
      isTied: false,
      teamId,
      games: d.games,
      wins: d.wins,
      losses: d.losses,
      draws: d.draws,
      pct,
      gb: 0,
      streak,
      runsScored: d.rs,
      runsAllowed: d.ra,
      runDiff: d.rs - d.ra,
    };
  });

  // 동률 시 KBO 공식 타이브레이커(상대전적 → 득실차 → 다승 → 구단 코드) 적용
  const h2hWins = new Map<string, number>();
  for (const g of regGames) {
    if (g.isDraw || !g.winner || g.winner === '무승부' || !g.loser || g.loser === '무승부') continue;
    const key = `${g.winner}::${g.loser}`;
    h2hWins.set(key, (h2hWins.get(key) ?? 0) + 1);
  }

  rows.sort((a, b) => {
    if (Math.abs(b.pct - a.pct) > 1e-9) return b.pct - a.pct;
    const abWins = h2hWins.get(`${a.teamId}::${b.teamId}`) ?? 0;
    const baWins = h2hWins.get(`${b.teamId}::${a.teamId}`) ?? 0;
    if (baWins !== abWins) return baWins - abWins;
    if (b.runDiff !== a.runDiff) return b.runDiff - a.runDiff;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.teamId.localeCompare(b.teamId, 'ko');
  });

  const leader = rows[0];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (i === 0) {
      r.rank = 1;
      r.gb = 0;
    } else {
      const prev = rows[i - 1];
      const samePct = Math.abs(r.pct - prev.pct) < 1e-6;
      r.rank = samePct ? prev.rank : i + 1;
      r.gb = ((leader.wins - r.wins) + (r.losses - leader.losses)) / 2;
    }
  }

  // Mark shared ranks
  const rankCounts = new Map<number, number>();
  for (const r of rows) {
    rankCounts.set(r.rank, (rankCounts.get(r.rank) ?? 0) + 1);
  }
  for (const r of rows) {
    r.isTied = (rankCounts.get(r.rank) ?? 0) > 1;
  }

  return rows;
}

export type BatterTitleKey = 'HR' | 'AVG' | 'RBI' | 'H' | 'R' | 'SB' | 'OBP' | 'SLG' | 'OPS';
export type PitcherTitleKey = 'W' | 'ERA' | 'SO' | 'SV' | 'HLD' | 'WHIP' | 'IP' | 'WPCT';

export function computeLeaderboards(
  career: CareerSave,
  category: BatterTitleKey | PitcherTitleKey
): LeaderboardEntry[] {
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const gamesByTeam = new Map<TeamId, number>();
  for (const s of standings) gamesByTeam.set(s.teamId, s.games);

  const players = Object.values(career.players).filter((p) => {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') {
      return false;
    }
    if (p.rosterTier === 'FA') {
      const primaryG =
        p.role === '타자'
          ? (p.stats as BatterStats).G ?? 0
          : (p.stats as PitcherStats).G ?? 0;
      const altG = p.twoWayAltStats ? (p.twoWayAltStats.G ?? 0) : 0;
      if (primaryG <= 0 && altG <= 0) return false;
    }
    return true;
  });
  const isBatterCat = ['HR', 'AVG', 'RBI', 'H', 'R', 'SB', 'OBP', 'SLG', 'OPS'].includes(category);

  interface RawCandidate {
    player: Player;
    val: number;
    display: string;
    qualified: boolean;
    isMin: boolean;
    note?: string;
  }

  const list: RawCandidate[] = [];

  for (const p of players) {
    const teamGames = Math.max(1, gamesByTeam.get(p.teamId) ?? career.gamesPlayed);
    const minPA = Math.max(1, Math.floor(teamGames * 3.1));
    const minOuts = teamGames * 3; // 1 IP per game

    if (isBatterCat && (p.role === '타자' || (p.isTwoWay && getPlayerSeasonBatterStats(p) !== null))) {
      const b = getPlayerSeasonBatterStats(p);
      if (!b) continue;
      if (category === 'HR') {
        const val = b.HR ?? b.confirmedMinHR ?? null;
        if (val === null || val <= 0) continue;
        const isMin = b.HR === null && b.confirmedMinHR !== undefined;
        list.push({
          player: p,
          val,
          display: isMin ? `${val}+` : String(val),
          qualified: true,
          isMin,
          note: isMin ? '초반 3경기 원자료 부족 최소치' : undefined,
        });
      } else if (category === 'RBI') {
        const val = b.RBI ?? b.confirmedMinRBI ?? null;
        if (val === null || val <= 0) continue;
        const isMin = b.RBI === null && b.confirmedMinRBI !== undefined;
        list.push({
          player: p,
          val,
          display: isMin ? `${val}+` : String(val),
          qualified: true,
          isMin,
          note: isMin ? '초반 3경기 원자료 부족 최소치' : undefined,
        });
      } else if (category === 'H' || category === 'R' || category === 'SB') {
        const val = b[category];
        if (val === null || val <= 0) continue;
        list.push({
          player: p,
          val,
          display: String(val),
          qualified: true,
          isMin: Boolean(b.isPartial),
        });
      } else {
        // Ratio categories: AVG, OBP, SLG, OPS
        if (b.isPartial || b.PA === null || b.AB === null) continue; // Do not distort with incomplete early Hanwha series
        const qualified = b.PA >= minPA;
        let val: number | null = null;
        if (category === 'AVG') val = calcAVG(b.H, b.AB);
        else if (category === 'OBP') val = calcOBP(b.H, b.BB, b.HBP, b.AB, b.SF);
        else if (category === 'SLG') val = calcSLG(b.TB, b.AB);
        else if (category === 'OPS') val = calcOPS(b);
        if (val === null) continue;
        list.push({
          player: p,
          val,
          display: formatRate3(val),
          qualified,
          isMin: false,
          note: qualified ? undefined : `규정타석(${minPA}PA) 미달`,
        });
      }
    } else if (!isBatterCat && (p.role === '투수' || (p.isTwoWay && getPlayerSeasonPitcherStats(p) !== null))) {
      const ps = getPlayerSeasonPitcherStats(p);
      if (!ps) continue;
      if (category === 'W' || category === 'SO' || category === 'SV' || category === 'HLD') {
        const val = ps[category];
        if (val === null || val <= 0) continue;
        list.push({
          player: p,
          val,
          display: String(val),
          qualified: true,
          isMin: Boolean(ps.isPartial),
        });
      } else if (category === 'IP') {
        if (ps.outs === null || ps.outs <= 0) continue;
        list.push({
          player: p,
          val: ps.outs,
          display: formatIP(ps.outs),
          qualified: true,
          isMin: Boolean(ps.isPartial),
        });
      } else if (category === 'ERA') {
        if (ps.isPartial && ps.ER === null) continue;
        const val = calcERA(ps.ER, ps.outs);
        if (val === null || ps.outs === null) continue;
        const qualified = ps.outs >= minOuts;
        list.push({
          player: p,
          val,
          display: formatRate2(val),
          qualified,
          isMin: Boolean(ps.isPartial),
          note: qualified ? undefined : `규정이닝(${teamGames}.0IP) 미달`,
        });
      } else if (category === 'WHIP') {
        if (ps.isPartial && (ps.H === null || ps.BB === null)) continue;
        const val = calcWHIP(ps.H, ps.BB, ps.outs);
        if (val === null || ps.outs === null) continue;
        const qualified = ps.outs >= minOuts;
        list.push({
          player: p,
          val,
          display: formatRate2(val),
          qualified,
          isMin: Boolean(ps.isPartial),
          note: qualified ? undefined : `규정이닝(${teamGames}.0IP) 미달`,
        });
      } else if (category === 'WPCT') {
        const val = calcWPCT(ps.W, ps.L);
        if (val === null) continue;
        const minWins = Math.min(10, Math.max(1, Math.floor(teamGames / 9)));
        const qualified = (ps.W ?? 0) >= minWins;
        list.push({
          player: p,
          val,
          display: formatRate3(val),
          qualified,
          isMin: Boolean(ps.isPartial),
          note: qualified ? undefined : `최소 ${minWins}승 조건 미달`,
        });
      }
    }
  }

  const lowerIsBetter = category === 'ERA' || category === 'WHIP';

  // Filter qualified first; if ratio category has qualified entries, only rank qualified (v4.59 rule: never auto-rank unqualified as 1st)
  const isRatio = ['AVG', 'OBP', 'SLG', 'OPS', 'ERA', 'WHIP', 'WPCT'].includes(category);
  const qualifiedPool = isRatio ? list.filter((c) => c.qualified) : list;
  const activePool = qualifiedPool.length > 0 ? qualifiedPool : list;

  activePool.sort((a, b) => {
    if (lowerIsBetter) {
      if (a.val !== b.val) return a.val - b.val;
    } else {
      if (b.val !== a.val) return b.val - a.val;
    }
    return a.player.name.localeCompare(b.player.name, 'ko');
  });

  const top = activePool.slice(0, 10);
  const result: LeaderboardEntry[] = [];
  for (let i = 0; i < top.length; i++) {
    const item = top[i];
    const prev = i > 0 ? top[i - 1] : null;
    const sameVal = prev !== null && Math.abs(item.val - prev.val) < 1e-6;
    const rank = sameVal ? result[i - 1].rank : i + 1;

    result.push({
      rank,
      playerId: item.player.id,
      playerName: item.player.name,
      teamId: item.player.teamId,
      value: item.val,
      displayValue: item.display,
      qualified: item.qualified,
      isMinimumOnly: item.isMin,
      isSynthetic: Boolean((item.player.stats as BatterStats).isSynthetic),
      note: item.note,
    });
  }

  return result;
}

export interface SeasonStatReconciliationReport {
  valid: boolean;
  season: number;
  teamRunsTotal: number;
  playerRunsTotal: number;
  teamWinsTotal: number;
  playerWinsTotal: number;
  teamLossesTotal: number;
  playerLossesTotal: number;
  issues: string[];
}

const PITCHER_COUNT_KEYS = ['GS', 'outs', 'W', 'L', 'HLD', 'SV', 'H', 'BB', 'SO', 'ER', 'R', 'HR', 'PC'] as const;
const PITCHER_OPTIONAL_COUNT_KEYS = ['BS', 'QS', 'QSP', 'CG', 'SHO', 'NH', 'PG'] as const;

/**
 * [패치 2026.12.16-8] 시즌 투수 기록 복구 (저장 불러오기 시 1회성 보정)
 * 예전 버그: 투타겸업이 아닌 투수가 타석에 서면(지명타자 해제 등) 시즌 투수 기록이 타자 기록으로 바뀌었다가
 * 다시 빈 투수 기록으로 초기화되어 세이브·이닝 등이 0부터 다시 쌓였다.
 * 이번 시즌 경기 기록(gamesLedger 박스스코어)에 남은 등판 합계가 현재 시즌 기록보다 많은 투수만 박스스코어 합계로 되돌린다.
 * - 기록이 박스스코어 합계 이상인 선수, 투타겸업 선수, 부분 집계(isPartial) 기록은 건드리지 않는다.
 * - 반환값: 복구된 선수 설명 목록
 */
export function repairPitcherSeasonStatsFromLedgerInPlace(career: CareerSave): string[] {
  const ledger = career.gamesLedger ?? [];
  if (ledger.length === 0) return [];
  type Sum = Record<string, number> & { G: number };
  const sums: [Map<string, Sum>, Map<string, Sum>] = [new Map(), new Map()];
  for (const g of ledger) {
    if (!g || !g.boxscore) continue;
    // 지난 시즌 경기 기록이 남아 있는 경우(시즌 전환 직후 등)로 새 시즌 기록을 덮어쓰지 않도록 경기 연도 확인
    if (Number(String(g.date ?? '').slice(0, 4)) !== career.season) continue;
    const bucket = sums[g.isPostseason ? 1 : 0];
    for (const line of [...(g.boxscore.awayPitchers ?? []), ...(g.boxscore.homePitchers ?? [])]) {
      if (!line?.playerId) continue;
      const s = bucket.get(line.playerId) ?? ({ G: 0 } as Sum);
      s.G += 1;
      for (const k of [...PITCHER_COUNT_KEYS, ...PITCHER_OPTIONAL_COUNT_KEYS]) {
        const v = Number((line as unknown as Record<string, unknown>)[k] ?? 0);
        s[k] = (s[k] ?? 0) + (Number.isFinite(v) ? v : 0);
      }
      bucket.set(line.playerId, s);
    }
  }
  const repaired: string[] = [];
  sums.forEach((bucket, idx) => {
    const isPost = idx === 1;
    bucket.forEach((s, pid) => {
      const p = career.players[pid];
      if (!p || p.isTwoWay || p.role !== '투수') return;
      const cur = isPost ? p.postseasonStats : p.stats;
      const curIsPitcher = Boolean(cur && 'outs' in cur);
      if (curIsPitcher && ((cur as PitcherStats).isPartial || ((cur as PitcherStats).G ?? 0) >= s.G)) return;
      const target: PitcherStats = curIsPitcher ? (cur as PitcherStats) : emptyPitcherStats(false);
      const beforeSv = curIsPitcher ? (target.SV ?? 0) : 0;
      target.G = s.G;
      for (const k of PITCHER_COUNT_KEYS) (target as unknown as Record<string, number>)[k] = s[k] ?? 0;
      for (const k of PITCHER_OPTIONAL_COUNT_KEYS) {
        if ((s[k] ?? 0) > 0) (target as unknown as Record<string, number>)[k] = s[k];
      }
      if (isPost) p.postseasonStats = target;
      else p.stats = target;
      repaired.push(`${p.name}${isPost ? ' (포스트시즌)' : ''}: ${s.G}경기 · ${beforeSv}→${target.SV}세이브`);
    });
  });
  return repaired;
}

/**
 * 정규시즌 구단 기록 합계(gamesLedger)와 리그 전체 선수 개인 기록 합계(player.stats)의 일치성을 검사한다.
 * (1군·2군·포스트시즌 기록이 분리 관리되는지 및 이적 포함 리그 전체 합계 일치를 검증)
 */
export function verifySeasonTeamPlayerReconciliation(
  career: CareerSave
): SeasonStatReconciliationReport {
  const regGames = career.gamesLedger.filter((g) => !g.isPostseason && g.boxscore !== null);
  let teamRunsTotal = 0;
  let teamWinsTotal = 0;
  let teamLossesTotal = 0;

  for (const g of regGames) {
    teamRunsTotal += g.awayRuns + g.homeRuns;
    if (!g.isDraw) {
      teamWinsTotal += 1;
      teamLossesTotal += 1;
    }
  }

  let playerRunsTotal = 0;
  let playerWinsTotal = 0;
  let playerLossesTotal = 0;

  for (const p of Object.values(career.players)) {
    // 시즌 중 웨이버 미계약 은퇴·해외이적 선수의 당해 시즌 누적 기록과 투타 겸업 보조 성적(twoWayAltStats)도 누락 없이 합산
    const b = getPlayerSeasonBatterStats(p);
    if (b) {
      const runs = b.isPartial && b.PA === null ? (p.ktSeriesBatting?.R ?? b.R ?? 0) : (b.R ?? 0);
      playerRunsTotal += runs;
    }
    const pt = getPlayerSeasonPitcherStats(p);
    if (pt) {
      playerWinsTotal += pt.W ?? 0;
      playerLossesTotal += pt.L ?? 0;
    }
  }

  const issues: string[] = [];
  if (regGames.length > 0 && career.gamesLedger.filter((g) => !g.isPostseason).every((g) => g.boxscore !== null)) {
    if (Math.abs(teamRunsTotal - playerRunsTotal) > 0) {
      issues.push(`정규시즌 구단 득점 합계(${teamRunsTotal})와 개인 득점 합계(${playerRunsTotal}) 불일치`);
    }
    if (Math.abs(teamWinsTotal - playerWinsTotal) > 0) {
      issues.push(`정규시즌 구단 승수 합계(${teamWinsTotal})와 투수 개인 승수 합계(${playerWinsTotal}) 불일치`);
    }
    if (Math.abs(teamLossesTotal - playerLossesTotal) > 0) {
      issues.push(`정규시즌 구단 패수 합계(${teamLossesTotal})와 투수 개인 패수 합계(${playerLossesTotal}) 불일치`);
    }
  }

  return {
    valid: issues.length === 0,
    season: career.season,
    teamRunsTotal,
    playerRunsTotal,
    teamWinsTotal,
    playerWinsTotal,
    teamLossesTotal,
    playerLossesTotal,
    issues,
  };
}
