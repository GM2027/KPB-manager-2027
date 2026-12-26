/**
 * 시즌 결산 보고서 계산 (읽기 전용 · 경기 결과와 밸런스에는 영향 없음)
 * - 실제 경기 기록(gamesLedger)·선수 시즌 성적·재정 장부·영입 기록만 사용한다. 난수나 임의 수치는 만들지 않는다.
 * - 연도가 넘어가기 직전에 요약본을 `seasonReports`에 보존해, 다음 시즌에도 다시 열어 볼 수 있다.
 */
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { REAL_2026_STANDINGS } from '../data/real2026SeasonArchive';
import type {
  ArchivedTeamSeasonRow,
  CareerSave,
  GameRecord,
  LeagueAcquisitionRecord,
  Player,
  SeasonReportAcquisition,
  SeasonReportArchive,
  SeasonReportPlayer,
  TeamId,
} from '../types/kbo';
import { computeLiveOwnerEvaluationReport } from './franchiseSystems';
import { checkRookieOfYearEligibility, estimatePlayerSeasonWar } from './kboAwardsEngine';
import {
  calcAVG,
  calcERA,
  calcOPS,
  calcWHIP,
  formatIP,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
} from './stats';
import { getTeamSeasonRows } from './teamSeasonStatsEngine';

const MAX_REPORTS = 30;
const round1 = (v: number): number => Number(v.toFixed(1));
const rate3 = (v: number | null): string => (v === null ? '-' : v.toFixed(3).replace(/^0/, ''));

export const SEASON_RESULT_LABEL: Record<SeasonReportArchive['result'], string> = {
  CHAMPION: '한국시리즈 우승',
  RUNNER_UP: '한국시리즈 준우승',
  POSTSEASON: '포스트시즌 진출',
  MIDDLE: '중위권',
  LOWER: '하위권',
};

/** 시즌 종료 시점의 우리 구단 선수 (계약 만료로 시장에 나간 선수 포함) */
function isClubPlayer(p: Player, teamId: TeamId): boolean {
  if (p.rosterTier === 'FA' || p.rosterTier === '은퇴' || p.rosterTier === '해외이적') {
    return (p.formerTeamId ?? p.teamId) === teamId;
  }
  return p.teamId === teamId;
}

function pitcherStats(p: Player): [string, string][] | null {
  const s = getPlayerSeasonPitcherStats(p, false);
  if (!s || (s.outs ?? 0) <= 0) return null;
  const era = calcERA(s.ER, s.outs);
  const whip = calcWHIP(s.H, s.BB, s.outs);
  const out: [string, string][] = [
    ['경기', String(s.G ?? 0)],
    ['승패', `${s.W ?? 0}승 ${s.L ?? 0}패`],
    ['평균자책점', era === null ? '-' : era.toFixed(2)],
    ['이닝', formatIP(s.outs)],
    ['탈삼진', String(s.SO ?? 0)],
    ['WHIP', whip === null ? '-' : whip.toFixed(2)],
  ];
  if ((s.SV ?? 0) > 0) out.push(['세이브', String(s.SV)]);
  if ((s.HLD ?? 0) > 0) out.push(['홀드', String(s.HLD)]);
  return out;
}

function batterStats(p: Player): [string, string][] | null {
  const s = getPlayerSeasonBatterStats(p, false);
  if (!s || (s.PA ?? 0) <= 0) return null;
  return [
    ['경기', String(s.G ?? 0)],
    ['타율', rate3(calcAVG(s.H, s.AB))],
    ['홈런', String(s.HR ?? 0)],
    ['타점', String(s.RBI ?? 0)],
    ['안타', String(s.H ?? 0)],
    ['도루', String(s.SB ?? 0)],
    ['OPS', rate3(calcOPS(s))],
  ];
}

function toReportPlayer(p: Player, side?: '투수' | '타자'): SeasonReportPlayer | null {
  const primary = side ?? p.role;
  const stats = primary === '투수' ? pitcherStats(p) : batterStats(p);
  if (!stats) return null;
  return {
    playerId: p.id,
    name: p.name,
    position: p.position,
    age: p.age,
    uniformNumber: p.uniformNumber,
    war: estimatePlayerSeasonWar(p),
    stats,
  };
}

function statLine(p: Player | undefined): string | null {
  if (!p) return null;
  const s = (p.role === '투수' ? pitcherStats(p) : batterStats(p)) ?? pitcherStats(p) ?? batterStats(p);
  if (!s) return null;
  const pick = (keys: string[]) => keys.map((k) => s.find(([n]) => n === k)).filter((v): v is [string, string] => Boolean(v));
  const rows = s.some(([n]) => n === '평균자책점')
    ? pick(['경기', '승패', '평균자책점', '세이브', '홀드'])
    : pick(['경기', '타율', '홈런', '타점']);
  return rows.map(([n, v]) => (n === '승패' ? v : `${n} ${v}`)).join(' · ');
}

function gameSide(g: GameRecord, teamId: TeamId): { us: number; them: number; opp: TeamId; home: boolean } {
  const home = g.homeTeam === teamId;
  return home
    ? { us: g.homeRuns, them: g.awayRuns, opp: g.awayTeam, home }
    : { us: g.awayRuns, them: g.homeRuns, opp: g.homeTeam, home };
}

/** 우리 구단이 경기를 치른 날마다의 순위 (최대 48개 지점) */
function buildRankTrend(games: GameRecord[], teamIds: TeamId[], teamId: TeamId): SeasonReportArchive['rankTrend'] {
  const rec = new Map<TeamId, { w: number; l: number }>(teamIds.map((t) => [t, { w: 0, l: 0 }]));
  const points: SeasonReportArchive['rankTrend'] = [];
  let played = 0;
  let i = 0;
  while (i < games.length) {
    const round = games[i].round;
    let mine: GameRecord | null = null;
    while (i < games.length && games[i].round === round) {
      const g = games[i++];
      if (g.awayTeam === teamId || g.homeTeam === teamId) {
        mine = g;
        played += 1;
      }
      if (g.isDraw || g.awayRuns === g.homeRuns) continue;
      const w = rec.get(g.winner as TeamId);
      const l = rec.get(g.winner === g.awayTeam ? g.homeTeam : g.awayTeam);
      if (w) w.w += 1;
      if (l) l.l += 1;
    }
    if (!mine) continue;
    const pct = (t: TeamId) => {
      const r = rec.get(t)!;
      return r.w + r.l > 0 ? r.w / (r.w + r.l) : 0;
    };
    const me = pct(teamId);
    const my = rec.get(teamId)!;
    points.push({
      games: played,
      date: mine.date,
      rank: 1 + teamIds.filter((t) => t !== teamId && pct(t) > me + 1e-9).length,
      margin: my.w - my.l,
    });
  }
  if (points.length <= 48) return points;
  const step = (points.length - 1) / 47;
  return Array.from({ length: 48 }, (_, k) => points[Math.round(k * step)]);
}

function computeStrength(career: CareerSave, teamId: TeamId): SeasonReportArchive['strength'] {
  const mine = Object.values(career.players).filter(
    (p) => isClubPlayer(p, teamId) && p.rosterTier !== '육성' && p.rosterTier !== '은퇴'
  );
  const avg = (list: Player[], from: number, count: number): number => {
    const part = list
      .map((p) => p.ability)
      .sort((a, b) => b - a)
      .slice(from, from + count);
    return part.length > 0 ? round1(part.reduce((a, b) => a + b, 0) / part.length) : 0;
  };
  const sp = mine.filter((p) => p.role === '투수' && p.position === 'SP');
  const rp = mine.filter((p) => p.role === '투수' && p.position !== 'SP');
  const bats = mine.filter((p) => p.role === '타자');
  return { starter: avg(sp, 0, 5), bullpen: avg(rp, 0, 7), lineup: avg(bats, 0, 9), bench: avg(bats, 9, 7) };
}

function previousRow(career: CareerSave, teamId: TeamId): ArchivedTeamSeasonRow | null {
  const prevSeason = career.season - 1;
  const archived = career.seasonHistory?.find((s) => s.season === prevSeason)?.standings?.find((r) => r.teamId === teamId);
  if (archived) return { ...archived };
  if (prevSeason !== 2026) return null;
  const real = REAL_2026_STANDINGS.find((r) => r.teamId === teamId);
  if (!real) return null;
  return {
    teamId,
    rank: real.regularRank,
    games: real.games,
    wins: real.wins,
    losses: real.losses,
    draws: real.draws,
    pct: real.winPct,
    gb: real.gamesBehind,
  };
}

function gradeAcquisition(rec: LeagueAcquisitionRecord, war: number | null): Pick<SeasonReportAcquisition, 'grade' | 'comment'> {
  if (war === null) return { grade: '보류', comment: '1군 기록이 없어 평가를 미룹니다.' };
  // 외국인 선수는 기대치가 높아 기준을 더 엄격하게 본다
  const [s, a, b, c] = rec.category === '외국인·아시아쿼터' ? [5.5, 3.5, 1.8, 0.5] : [4.5, 2.5, 1.0, 0.2];
  if (war >= s) return { grade: 'S', comment: '팀 성적을 끌어올린 최고의 영입' };
  if (war >= a) return { grade: 'A', comment: '핵심 전력으로 자리 잡은 성공적인 영입' };
  if (war >= b) return { grade: 'B', comment: '제 몫을 해낸 영입' };
  if (war >= c) return { grade: 'C', comment: '기대에는 조금 못 미친 영입' };
  return { grade: 'D', comment: '전력에 보탬이 되지 못한 영입' };
}

function buildAcquisitions(career: CareerSave, teamId: TeamId): SeasonReportAcquisition[] {
  const s = career.season;
  // 직전 스토브리그(11월~) 영입부터 이번 정규시즌 영입까지
  const from = `${s - 1}-11-01`;
  const to = `${s}-10-31`;
  const seen = new Set<string>();
  const label = KBO_TEAMS[teamId]?.shortName ?? teamId;
  // 게임 시작 전에 계약이 끝난 새 외국인 선수는 영입 기록이 없으므로 선수 계약에서 보충한다
  const signedForeigners: LeagueAcquisitionRecord[] = Object.values(career.players)
    .filter(
      (p) =>
        p.category !== '국내' &&
        isClubPlayer(p, teamId) &&
        p.contract?.startSeason === s &&
        !/재계약/.test(p.contract.note ?? '') &&
        !(p.historicalSeasons ?? []).some(
          (h) => h.season === s - 1 && Boolean(h.team) && (h.team!.includes(teamId) || h.team!.includes(label))
        ) &&
        statLine(p) !== null
    )
    .map((p) => ({
      id: `contract-${p.id}`,
      dedupeKey: `contract-${p.id}`,
      season: s,
      date: `${s}-01-01`,
      category: '외국인·아시아쿼터',
      playerId: p.id,
      playerName: p.name,
      previousTeamLabel: '신규 계약',
      acquiringTeamId: teamId,
      contractAmountLabel:
        p.contract.currency === 'USD' ? `$${Math.round(p.contract.totalValue).toLocaleString('en-US')}` : '계약 완료',
    }));
  return [...(career.leagueAcquisitions ?? []), ...signedForeigners]
    .filter((r) => r.acquiringTeamId === teamId && r.category !== '신인' && r.date >= from && r.date <= to)
    .filter((r) => {
      const key = r.playerId ?? r.playerName;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((r) => {
      const p = r.playerId ? career.players[r.playerId] : undefined;
      const line = statLine(p);
      const war = p && line ? estimatePlayerSeasonWar(p) : null;
      return {
        category: r.category,
        playerId: r.playerId,
        playerName: p?.name ?? r.playerName,
        fromLabel: r.previousTeamLabel,
        contractLabel: r.contractAmountLabel,
        statLine: line ?? '1군 기록 없음',
        war,
        ...gradeAcquisition(r, war),
      };
    })
    .sort((a, b) => (b.war ?? -9) - (a.war ?? -9))
    .slice(0, 12);
}

function buildRecords(career: CareerSave, club: Player[], teamId: TeamId): SeasonReportArchive['records'] {
  const out: SeasonReportArchive['records'] = [];
  const awards = career.awardsHistory.find((a) => a.season === career.season);
  if (awards) {
    const add = (title: string, e: { teamId: TeamId; playerName: string; statSummary: string } | null | undefined) => {
      if (e && e.teamId === teamId) out.push({ title, detail: /^[\d.]+$/.test(e.statSummary) ? `${e.playerName} (${e.statSummary})` : `${e.playerName} · ${e.statSummary}` });
    };
    add('정규시즌 MVP', awards.mvp);
    add('신인왕', awards.rookieOfYear);
    add('한국시리즈 MVP', awards.koreanSeriesMvp);
    add('최동원상', awards.choiDongWon);
    if (awards.managerOfTheYear?.teamId === teamId) {
      out.push({ title: '올해의 감독상', detail: `${awards.managerOfTheYear.managerName} 감독` });
    }
    for (const t of [...awards.battingTitles, ...awards.pitchingTitles]) add(t.category, t);
    for (const g of awards.goldenGloves) add(`골든글러브${g.positionLabel ? ` (${g.positionLabel})` : ''}`, g);
  }
  for (const p of club) {
    const b = getPlayerSeasonBatterStats(p, false);
    if (b && (b.PA ?? 0) > 0) {
      const feats: string[] = [];
      const hr = b.HR ?? 0;
      if (hr >= 20 && (b.SB ?? 0) >= 20) feats.push(`${hr}홈런-${b.SB}도루`);
      else if (hr >= 30) feats.push(`${hr}홈런`);
      if ((b.RBI ?? 0) >= 100) feats.push(`${b.RBI}타점`);
      if ((b.H ?? 0) >= 170) feats.push(`${b.H}안타`);
      const avg = calcAVG(b.H, b.AB);
      if (avg !== null && avg >= 0.32 && (b.PA ?? 0) >= 446) feats.push(`타율 ${rate3(avg)}`);
      if (feats.length > 0) out.push({ title: `${p.name}`, detail: feats.join(' · ') });
    }
    const s = getPlayerSeasonPitcherStats(p, false);
    if (s && (s.outs ?? 0) > 0) {
      const feats: string[] = [];
      if ((s.W ?? 0) >= 12) feats.push(`${s.W}승`);
      if ((s.SO ?? 0) >= 150) feats.push(`${s.SO}탈삼진`);
      if ((s.SV ?? 0) >= 25) feats.push(`${s.SV}세이브`);
      if ((s.HLD ?? 0) >= 20) feats.push(`${s.HLD}홀드`);
      if ((s.SHO ?? 0) >= 1) feats.push(`완봉 ${s.SHO}회`);
      if ((s.NH ?? 0) >= 1) feats.push('노히트노런');
      if (feats.length > 0) out.push({ title: `${p.name}`, detail: feats.join(' · ') });
    }
  }
  for (const n of career.newsFeed ?? []) {
    if (n.season !== career.season || n.teamId !== teamId) continue;
    if (n.eventType === 'MILESTONE' || n.eventType === 'NO_HITTER' || n.eventType === 'PERFECT_GAME') {
      out.push({ title: n.recordHighlight ?? '기록 달성', detail: n.headline });
    }
  }
  return out.slice(0, 18);
}

function buildHighlights(
  regular: GameRecord[],
  post: GameRecord[],
  teamId: TeamId
): { list: SeasonReportArchive['highlights']; win: number; lose: number } {
  const list: SeasonReportArchive['highlights'] = [];
  const name = (t: TeamId) => KBO_TEAMS[t]?.shortName ?? t;
  let bestWin: GameRecord | null = null;
  let win = 0;
  let lose = 0;
  let run = 0;
  let runStart = '';
  let bestRun = { n: 0, from: '', to: '' };
  let slugfest: GameRecord | null = null;
  let extra: GameRecord | null = null;
  for (const g of regular) {
    const s = gameSide(g, teamId);
    const diff = s.us - s.them;
    if (diff > 0) {
      if (run <= 0) runStart = g.date;
      run = run > 0 ? run + 1 : 1;
      if (run > bestRun.n) bestRun = { n: run, from: runStart, to: g.date };
      if (!bestWin || diff > gameSide(bestWin, teamId).us - gameSide(bestWin, teamId).them) bestWin = g;
      if (!slugfest || s.us > gameSide(slugfest, teamId).us) slugfest = g;
      if ((g.extraInnings ?? 0) > 0 && (!extra || (g.extraInnings ?? 0) > (extra.extraInnings ?? 0))) extra = g;
    } else if (diff < 0) {
      run = run < 0 ? run - 1 : -1;
    } else {
      run = 0;
    }
    win = Math.max(win, run);
    lose = Math.max(lose, -run);
  }
  const line = (g: GameRecord) => {
    const s = gameSide(g, teamId);
    const star = g.keyPerformers?.find((k) => k.teamId === teamId);
    return `${name(teamId)} ${s.us}:${s.them} ${name(s.opp)}${star ? ` · ${star.playerName} ${star.summary}` : ''}`;
  };
  const first = regular[0];
  if (first) list.push({ date: first.date, title: '시즌 첫 경기', detail: line(first) });
  if (bestRun.n >= 3) list.push({ date: bestRun.to, title: `시즌 최다 ${bestRun.n}연승`, detail: `${bestRun.from.slice(5)} ~ ${bestRun.to.slice(5)}` });
  if (bestWin) list.push({ date: bestWin.date, title: '시즌 최다 점수 차 승리', detail: line(bestWin) });
  if (slugfest && slugfest !== bestWin) list.push({ date: slugfest.date, title: '시즌 최다 득점 승리', detail: line(slugfest) });
  if (extra) list.push({ date: extra.date, title: '연장 승리', detail: line(extra) });
  const psWins = post.filter((g) => g.winner === teamId);
  if (psWins.length > 0) {
    const last = psWins[psWins.length - 1];
    list.push({ date: last.date, title: '포스트시즌 마지막 승리', detail: line(last) });
  }
  return { list: list.sort((a, b) => a.date.localeCompare(b.date)), win, lose };
}

function evaluateManager(
  career: CareerSave,
  row: ArchivedTeamSeasonRow,
  regular: GameRecord[],
  result: SeasonReportArchive['result'],
  teamId: TeamId
): SeasonReportArchive['manager'] {
  const name = career.coaches?.[teamId]?.find((c) => c.role === '감독')?.name ?? '감독';
  const points: string[] = [];
  let score = 60;
  const target = career.ownerEval?.season === career.season ? career.ownerEval.targetRank : null;
  if (target !== null) {
    const gap = target - row.rank;
    score += Math.max(-20, Math.min(20, gap * 5));
    points.push(`구단 목표 ${target}위 → 최종 ${row.rank}위`);
  }
  // 득점·실점으로 기대되는 승수와 실제 승수 비교 (피타고리안 승률)
  const rs = row.runsScored ?? 0;
  const ra = row.runsAllowed ?? 0;
  if (rs + ra > 0) {
    const exp = Math.pow(rs, 1.83) / (Math.pow(rs, 1.83) + Math.pow(ra, 1.83));
    const diff = row.wins - exp * (row.wins + row.losses);
    score += Math.max(-10, Math.min(10, diff * 1.5));
    points.push(`득실점 기대 승수보다 ${Math.abs(diff).toFixed(1)}승 ${diff >= 0 ? '더 거둠' : '부족'}`);
  }
  let ow = 0;
  let ol = 0;
  for (const g of regular) {
    const s = gameSide(g, teamId);
    if (s.us - s.them === 1) ow += 1;
    else if (s.them - s.us === 1) ol += 1;
  }
  if (ow + ol > 0) {
    score += Math.max(-8, Math.min(8, (ow / (ow + ol) - 0.5) * 40));
    points.push(`1점 차 경기 ${ow}승 ${ol}패`);
  }
  if (result === 'CHAMPION') score += 15;
  else if (result === 'RUNNER_UP') score += 9;
  else if (result === 'POSTSEASON') score += 5;
  score = Math.round(Math.max(0, Math.min(100, score)));
  const grade = score >= 88 ? 'S' : score >= 74 ? 'A' : score >= 58 ? 'B' : score >= 42 ? 'C' : 'D';
  return { name, score, grade, points };
}

/** 현재 시즌 기록으로 결산 보고서를 계산한다. 정규시즌이 끝나지 않았으면 null */
export function buildSeasonReport(career: CareerSave): SeasonReportArchive | null {
  const teamId = career.playerTeamId;
  const teamIds = getActiveTeamIds(career);
  const allRegular = career.gamesLedger
    .filter((g) => !g.isPostseason)
    .sort((a, b) => a.round - b.round || a.date.localeCompare(b.date));
  if (allRegular.length === 0 || career.gamesPlayed < career.totalRegularGames) return null;
  const row = getTeamSeasonRows(career).find((r) => r.teamId === teamId);
  if (!row || row.games === 0) return null;
  const mine = (g: GameRecord) => g.awayTeam === teamId || g.homeTeam === teamId;
  const regular = allRegular.filter(mine);
  const post = career.gamesLedger.filter((g) => g.isPostseason && mine(g)).sort((a, b) => a.round - b.round);

  const home = { wins: 0, losses: 0, draws: 0 };
  const away = { wins: 0, losses: 0, draws: 0 };
  const months = new Map<number, SeasonReportArchive['months'][number]>();
  let attendance = 0;
  let homeGames = 0;
  let sellouts = 0;
  for (const g of regular) {
    const s = gameSide(g, teamId);
    const key = s.us > s.them ? 'wins' : s.us < s.them ? 'losses' : 'draws';
    (s.home ? home : away)[key] += 1;
    const m = Number(g.date.slice(5, 7));
    const row2 = months.get(m) ?? { month: m, wins: 0, losses: 0, draws: 0, runsScored: 0, runsAllowed: 0 };
    row2[key] += 1;
    row2.runsScored += s.us;
    row2.runsAllowed += s.them;
    months.set(m, row2);
    if (s.home && typeof g.attendance === 'number') {
      attendance += g.attendance;
      homeGames += 1;
      if (g.isSellout) sellouts += 1;
    }
  }

  const champion = career.postseason?.champion ?? null;
  const seriesList = [...(career.postseason?.seriesHistory ?? [])];
  const cur = career.postseason?.currentSeries;
  if (cur && cur.winnerTeam && !seriesList.some((s) => s.round === cur.round)) seriesList.push(cur);
  const series = seriesList
    .filter((s) => s.winnerTeam && (s.higherSeedTeam === teamId || s.lowerSeedTeam === teamId))
    .map((s) => {
      const high = s.higherSeedTeam === teamId;
      // 와일드카드의 상위 팀 1승 어드밴티지는 실제 경기 결과가 아니므로 경기 기록으로 센다
      const games = s.games ?? [];
      const wins = games.length > 0 ? games.filter((g) => g.winner === teamId).length : high ? s.higherWins : s.lowerWins;
      const losses =
        games.length > 0 ? games.filter((g) => !g.isDraw && g.winner !== teamId).length : high ? s.lowerWins : s.higherWins;
      return { round: s.round, opponent: high ? s.lowerSeedTeam : s.higherSeedTeam, wins, losses, won: s.winnerTeam === teamId };
    });
  const inKs = series.some((s) => s.round === 'KOREAN_SERIES');
  const result: SeasonReportArchive['result'] =
    champion === teamId
      ? 'CHAMPION'
      : inKs
        ? 'RUNNER_UP'
        : series.length > 0 || row.rank <= 5
          ? 'POSTSEASON'
          : row.rank <= teamIds.length - 3
            ? 'MIDDLE'
            : 'LOWER';

  const club = Object.values(career.players).filter((p) => isClubPlayer(p, teamId));
  const warOf = new Map(club.map((p) => [p.id, estimatePlayerSeasonWar(p)]));
  const byWar = [...club].sort((a, b) => warOf.get(b.id)! - warOf.get(a.id)!);
  // 후보 최소 출전: 30이닝 또는 100타석 (144경기 기준 비례) · 신인은 그 3분의 1
  const scale = Math.min(1, row.games / 144);
  const pitched = (p: Player, ratio = 1) => (getPlayerSeasonPitcherStats(p, false)?.outs ?? 0) >= 90 * scale * ratio;
  const batted = (p: Player, ratio = 1) => (getPlayerSeasonBatterStats(p, false)?.PA ?? 0) >= 100 * scale * ratio;
  const best = (ok: (p: Player) => boolean, side?: '투수' | '타자') => {
    const p = byWar.find(ok);
    return p ? toReportPlayer(p, side) : null;
  };
  const rookie = byWar.find(
    (p) => (pitched(p, 1 / 3) || batted(p, 1 / 3)) && checkRookieOfYearEligibility(p, career.season, { career }).eligible
  );

  const f = career.finances;
  const n = (v: number | undefined) => round1(Math.max(0, v ?? 0));
  const income: [string, number][] = [
    ['입장권', n(f.ticketRevenueBillion)],
    ['유니폼·상품', n(f.uniformRevenueBillion)],
    ['스폰서', n(f.sponsorRevenueBillion)],
    ['포스팅', n(f.postingRevenueBillion)],
    ['보상금', n(f.compensationReceivedBillion)],
  ];
  const spending: [string, number][] = [
    ['선수단 연봉', n(f.payrollPaidBillion)],
    ['계약금', n(f.signingBonusPaidBillion)],
    // 옵션 지급액은 인센티브 장부에 함께 기록되므로 한 번만 센다
    ['옵션·인센티브', n(f.incentivePaidBillion)],
    ['잔여 연봉 부담', n(f.deadMoneyPaidBillion)],
    ['구단 운영', n(f.operatingExpenseBillion)],
    ['원정 이동', n(f.travelExpenseBillion)],
    ['상품 제작', n(f.merchCogsBillion)],
    ['시설 유지', n(f.maintenanceExpenseBillion)],
    ['경쟁균형세', n(f.luxuryTaxPaidBillion)],
    ['보상금', n(f.compensationPaidBillion)],
  ];
  const revenue = round1(f.seasonRevenueBillion ?? 0);
  const expense = round1(f.seasonExpenseBillion ?? 0);
  // 항목별 장부에 없는 금액은 '기타'로 묶어 합계를 실제 장부와 맞춘다
  const rest = (total: number, rows: [string, number][]) => {
    const left = round1(total - rows.reduce((a, [, v]) => a + v, 0));
    if (left >= 0.2) rows.push(['기타', left]);
  };
  rest(revenue, income);
  rest(expense, spending);
  const prevReport = career.seasonReports?.find((r) => r.season === career.season - 1 && r.teamId === teamId);
  const prevBudget = career.seasonBudgetLedger?.find((r) => r.settledSeason === career.season - 1 && r.teamId === teamId);

  const hl = buildHighlights(regular, post, teamId);
  const ownerBreakdown =
    career.ownerEval?.season === career.season && career.ownerEval.breakdown
      ? career.ownerEval.breakdown
      : computeLiveOwnerEvaluationReport(career);
  const official = career.gmCareer?.seasonArchive.find((a) => a.season === career.season && a.teamId === teamId);

  return {
    version: 1,
    season: career.season,
    teamId,
    result,
    teamCount: teamIds.length,
    regular: row,
    previous: previousRow(career, teamId),
    home,
    away,
    longestWinStreak: hl.win,
    longestLoseStreak: hl.lose,
    months: [...months.values()].sort((a, b) => a.month - b.month),
    rankTrend: buildRankTrend(allRegular, teamIds, teamId),
    postseason: {
      championTeamId: champion,
      ksMvpName: career.postseason?.ksMvp?.playerName ?? null,
      series,
    },
    strength: computeStrength(career, teamId),
    previousStrength: prevReport?.strength ?? null,
    mvp: best((p) => pitched(p) || batted(p)),
    bestPitcher: best((p) => p.role === '투수' && pitched(p), '투수'),
    bestBatter: best((p) => p.role === '타자' && batted(p), '타자'),
    bestRookie: rookie ? toReportPlayer(rookie) : null,
    acquisitions: buildAcquisitions(career, teamId),
    finance: {
      revenue,
      expense,
      ticket: n(f.ticketRevenueBillion),
      income: income.filter(([, v]) => v > 0),
      spending: spending.filter(([, v]) => v > 0),
      attendance,
      homeGames,
      sellouts,
      previousRevenue: prevReport?.finance.revenue ?? prevBudget?.settledRevenueBillion ?? null,
      previousExpense: prevReport?.finance.expense ?? prevBudget?.settledExpenseBillion ?? null,
    },
    records: buildRecords(career, byWar, teamId),
    highlights: hl.list,
    manager: evaluateManager(career, row, regular, result, teamId),
    gm: {
      score: Math.round(official?.totalScore ?? ownerBreakdown.totalScore),
      grade: official?.ownerGrade ?? ownerBreakdown.projectedGrade,
      axes: [
        ['성적 목표', ownerBreakdown.performanceScore, 40],
        ['재정', ownerBreakdown.financeScore, 20],
        ['육성', ownerBreakdown.developmentScore, 15],
        ['팬', ownerBreakdown.fanScore, 15],
        ['리더십', ownerBreakdown.leadershipScore, 10],
        ['영입', ownerBreakdown.acquisitionScore ?? 0, 10],
      ],
      highlights: [...ownerBreakdown.highlights],
      concerns: [...ownerBreakdown.concerns],
    },
  };
}

/** 연도 전환 직전에 이번 시즌 보고서를 보존 (계산에 실패해도 시즌 진행은 막지 않음) */
export function archiveSeasonReportInPlace(career: CareerSave): void {
  try {
    const report = buildSeasonReport(career);
    if (!report) return;
    career.seasonReports = [report, ...(career.seasonReports ?? []).filter((r) => r.season !== report.season)]
      .sort((a, b) => b.season - a.season)
      .slice(0, MAX_REPORTS);
  } catch (err) {
    console.warn('[seasonReport] 결산 보고서 보존 실패', err);
  }
}

/** 연도 전환 뒤 확정된 지난 시즌 지출을 보존본에 더한다 */
export function addSeasonReportExpenseInPlace(career: CareerSave, season: number, label: string, amount: number): void {
  const report = career.seasonReports?.find((r) => r.season === season);
  if (!report || !(amount > 0)) return;
  report.finance.expense = round1(report.finance.expense + amount);
  report.finance.spending.push([label, round1(amount)]);
}

/** 열람할 수 있는 보고서 목록: 막 끝난 시즌(계산본) + 보존본, 최신순 */
export function listSeasonReports(career: CareerSave): SeasonReportArchive[] {
  const stored = career.seasonReports ?? [];
  // 포스트시즌까지 끝난 뒤에만 현재 시즌 보고서를 연다
  const finished = Boolean(career.postseason?.champion) && career.phase === 'OFFSEASON';
  const live = finished ? buildSeasonReport(career) : null;
  return [...(live ? [live] : []), ...stored.filter((r) => r.season !== live?.season)].sort((a, b) => b.season - a.season);
}
