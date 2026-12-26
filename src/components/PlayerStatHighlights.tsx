/**
 * 선수 프로필 상단의 시즌 성적·통산 기록 요약 (표시 전용)
 * 자세한 연도별 기록은 아래 연도별 성적표가 그대로 담당한다.
 */
import React from 'react';
import { calcAVG, calcERA, calcOPS, calcWHIP, formatIP, getPlayerSeasonBatterStats, getPlayerSeasonPitcherStats } from '../engine/stats';
import type { Player, V18SeasonStatRecord } from '../types/kbo';
import { AnimatedNumber } from './AnimatedNumber';

type Cell = [label: string, value: number | null, decimals?: number];

const outsOf = (ip: string | undefined): number => {
  if (!ip) return 0;
  const [w, f] = String(ip).replace(' 1/3', '.1').replace(' 2/3', '.2').split('.');
  return (Number(w) || 0) * 3 + (Number(f) || 0);
};

function pitcherCells(player: Player, season: number): { now: Cell[] | null; career: Cell[]; seasons: number } {
  const s = getPlayerSeasonPitcherStats(player);
  const has = Boolean(s && (s.G ?? 0) > 0);
  const hist: V18SeasonStatRecord[] = [...(player.role === '투수' ? player.historicalSeasons ?? [] : player.twoWayAltHistoricalSeasons ?? [])];
  const sum = (k: 'W' | 'L' | 'SV' | 'HLD' | 'SO' | 'G' | 'ER') => hist.reduce((a, h) => a + (h[k] ?? 0), 0);
  // 이번 시즌이 연도별 기록에 아직 없으면 더한다
  const add = has && !hist.some((h) => h.season === season) ? s : null;
  const outs = hist.reduce((a, h) => a + outsOf(h.IP), 0) + (add?.outs ?? 0);
  const erRows = hist.filter((h) => h.ER !== undefined || h.ERA !== undefined);
  const er = erRows.reduce((a, h) => a + (h.ER ?? ((h.ERA ?? 0) * outsOf(h.IP)) / 27), 0) + (add?.ER ?? 0);
  const seasons = new Set([...hist.map((h) => h.season), ...(add ? [season] : [])]).size;
  return {
    now: has && s ? [['평균자책점', calcERA(s.ER, s.outs), 2], ['승', s.W ?? 0], ['세이브', s.SV ?? 0], ['홀드', s.HLD ?? 0], ['탈삼진', s.SO ?? 0], ['WHIP', calcWHIP(s.H, s.BB, s.outs), 2]] : null,
    career: [
      ['평균자책점', outs > 0 ? (er * 27) / outs : null, 2],
      ['승', sum('W') + (add?.W ?? 0)],
      ['세이브', sum('SV') + (add?.SV ?? 0)],
      ['홀드', sum('HLD') + (add?.HLD ?? 0)],
      ['탈삼진', sum('SO') + (add?.SO ?? 0)],
      ['이닝', Number(formatIP(outs)) || 0, 1],
    ],
    seasons,
  };
}

function batterCells(player: Player, season: number): { now: Cell[] | null; career: Cell[]; seasons: number } {
  const s = getPlayerSeasonBatterStats(player);
  const has = Boolean(s && (s.G ?? 0) > 0);
  const hist: V18SeasonStatRecord[] = [...(player.role === '타자' ? player.historicalSeasons ?? [] : player.twoWayAltHistoricalSeasons ?? [])];
  const sum = (k: 'H' | 'AB' | 'HR' | 'RBI' | 'SB' | 'G') => hist.reduce((a, h) => a + (h[k] ?? 0), 0);
  const add = has && !hist.some((h) => h.season === season) ? s : null;
  const ab = sum('AB') + (add?.AB ?? 0);
  const h = sum('H') + (add?.H ?? 0);
  const seasons = new Set([...hist.map((x) => x.season), ...(add ? [season] : [])]).size;
  return {
    now: has && s ? [['타율', calcAVG(s.H, s.AB), 3], ['홈런', s.HR ?? 0], ['타점', s.RBI ?? 0], ['안타', s.H ?? 0], ['도루', s.SB ?? 0], ['OPS', calcOPS(s), 3]] : null,
    career: [
      ['타율', ab > 0 ? h / ab : null, 3],
      ['홈런', sum('HR') + (add?.HR ?? 0)],
      ['타점', sum('RBI') + (add?.RBI ?? 0)],
      ['안타', h],
      ['도루', sum('SB') + (add?.SB ?? 0)],
      ['경기', sum('G') + (add?.G ?? 0)],
    ],
    seasons,
  };
}

const Row: React.FC<{ title: string; sub?: string; cells: Cell[]; strong?: boolean }> = ({ title, sub, cells, strong }) => (
  <div className={`px-3 py-2.5 sm:px-4 sm:py-3 grid grid-cols-1 sm:grid-cols-[6.5rem_1fr] gap-2 items-center ${strong ? 'team-accent-surface border-l-4 border-l-[color:var(--team-primary)]' : 'border-l-4 border-l-transparent'}`}>
    <div className="flex sm:block items-baseline gap-2">
      <div className="text-[13px] font-extrabold text-slate-900 dark:text-white">{title}</div>
      {sub && <div className="text-[12px] text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
    <dl className="grid grid-cols-6 gap-1">
      {cells.map(([label, value, decimals]) => (
        <div key={label} className="text-center min-w-0">
          <dd className={`font-black font-mono-stats leading-tight text-slate-900 dark:text-white ${strong ? 'text-lg sm:text-2xl' : 'text-[15px] sm:text-lg'}`}>
            {value === null ? '-' : <AnimatedNumber value={value} decimals={decimals ?? 0} omitLeadingZero={decimals === 3} useLocale durationMs={600} countOnMount={strong} />}
          </dd>
          <dt className="text-[11px] sm:text-[12px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{label}</dt>
        </div>
      ))}
    </dl>
  </div>
);

export const PlayerStatHighlights: React.FC<{ player: Player; season: number }> = ({ player, season }) => {
  const roles: ('투수' | '타자')[] = player.isTwoWay ? ['투수', '타자'] : [player.role];
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-200 dark:divide-slate-800" data-testid="player-stat-highlights">
      {roles.map((role) => {
        const d = role === '투수' ? pitcherCells(player, season) : batterCells(player, season);
        const tag = roles.length > 1 ? ` ${role}` : '';
        return (
          <React.Fragment key={role}>
            {d.now ? <Row title={`${season} 시즌${tag}`} cells={d.now} strong /> : <p className="px-4 py-2.5 text-[13px] text-slate-500 dark:text-slate-400">{season} 시즌{tag} 1군 출전 기록이 없습니다.</p>}
            {d.seasons > 0 && <Row title={`통산${tag}`} sub={`1군 ${d.seasons}시즌`} cells={d.career} />}
          </React.Fragment>
        );
      })}
    </div>
  );
};
