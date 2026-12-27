import React, { useMemo, useState } from 'react';
import { BarChart3, History } from 'lucide-react';
import { hasOwnClubSeasonRecord, KBO_TEAMS } from '../data/kboTeams';
import { REAL_2026_STANDINGS } from '../data/real2026SeasonArchive';
import { getTeamSeasonRows } from '../engine/teamSeasonStatsEngine';
import { ArchivedTeamSeasonRow, CareerSave, TeamId } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

type StatKey = 'avg' | 'ops' | 'hr' | 'runsScored' | 'sb' | 'era' | 'whip' | 'so' | 'runsAllowed';

const STAT_COLUMNS: { key: StatKey; label: string; lowerIsBetter?: boolean; format: (v: number) => string }[] = [
  { key: 'avg', label: '타율', format: (v) => v.toFixed(3) },
  { key: 'ops', label: 'OPS', format: (v) => v.toFixed(3) },
  { key: 'hr', label: '홈런', format: (v) => String(v) },
  { key: 'runsScored', label: '득점', format: (v) => String(v) },
  { key: 'sb', label: '도루', format: (v) => String(v) },
  { key: 'era', label: '평균자책', lowerIsBetter: true, format: (v) => v.toFixed(2) },
  { key: 'whip', label: 'WHIP', lowerIsBetter: true, format: (v) => v.toFixed(2) },
  { key: 'so', label: '탈삼진', format: (v) => String(v) },
  { key: 'runsAllowed', label: '실점', lowerIsBetter: true, format: (v) => String(v) },
];

function rankOf(rows: ArchivedTeamSeasonRow[], col: (typeof STAT_COLUMNS)[number], value: number): number {
  return (
    1 +
    rows.filter((r) => {
      const v = r[col.key];
      if (typeof v !== 'number') return false;
      return col.lowerIsBetter ? v < value - 1e-9 : v > value + 1e-9;
    }).length
  );
}

const TeamCell: React.FC<{ teamId: TeamId }> = ({ teamId }) => (
  <div className="flex items-center gap-2 font-sans whitespace-nowrap">
    <TeamLogo teamId={teamId} size="xs" />
    <span>{KBO_TEAMS[teamId]?.shortName ?? teamId}</span>
  </div>
);

/** 구단별 팀 타격·투구 기록 순위 (열 제목을 누르면 그 기록 순으로 정렬) */
export const TeamStatRankingTable: React.FC<{
  rows: ArchivedTeamSeasonRow[];
  playerTeamId: TeamId;
  title: string;
}> = ({ rows, playerTeamId, title }) => {
  const [sortKey, setSortKey] = useState<StatKey>('avg');
  const sortCol = STAT_COLUMNS.find((c) => c.key === sortKey)!;
  const hasStats = rows.some((r) => typeof r.avg === 'number');
  const sorted = [...rows].sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (typeof av !== 'number') return 1;
    if (typeof bv !== 'number') return -1;
    return sortCol.lowerIsBetter ? av - bv : bv - av;
  });
  return (
    <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold">
          <BarChart3 className="w-4 h-4 team-accent-text" />
          <span>{title}</span>
        </div>
        <span className="text-[11px] text-slate-500">열 제목을 누르면 그 기록 순으로 정렬 · 괄호는 리그 순위</span>
      </div>
      {!hasStats ? (
        <div className="p-3 rounded border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          아직 집계할 경기가 없습니다. 정규시즌 경기를 치르면 구단별 기록이 표시됩니다.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-2">구단</th>
                {STAT_COLUMNS.map((c) => (
                  <th key={c.key} className="py-2 px-2 text-right" aria-sort={c.key === sortKey ? (c.lowerIsBetter ? 'ascending' : 'descending') : 'none'}>
                    <button
                      type="button"
                      onClick={() => setSortKey(c.key)}
                      className={`whitespace-nowrap cursor-pointer ${
                        c.key === sortKey ? 'team-accent-text font-extrabold' : 'hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {c.label}
                      {c.key === sortKey ? (c.lowerIsBetter ? ' ▲' : ' ▼') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-stats">
              {sorted.map((r) => (
                <tr
                  key={r.teamId}
                  className={r.teamId === playerTeamId ? 'team-accent-row font-bold' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                >
                  <td className="py-2 px-2">
                    <TeamCell teamId={r.teamId} />
                  </td>
                  {STAT_COLUMNS.map((c) => {
                    const v = r[c.key];
                    return (
                      <td key={c.key} className="py-2 px-2 text-right whitespace-nowrap">
                        {typeof v === 'number' ? (
                          <>
                            {c.format(v)}
                            <span className="ml-1 text-[10px] font-normal text-slate-400">({rankOf(rows, c, v)})</span>
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/** 이번 시즌 구단 기록 순위 */
export const CurrentTeamStatRanking: React.FC<{ career: CareerSave }> = ({ career }) => {
  const rows = useMemo(() => getTeamSeasonRows(career), [career]);
  return (
    <TeamStatRankingTable
      rows={rows}
      playerTeamId={career.playerTeamId}
      title={`${career.season} 정규시즌 구단 기록 순위`}
    />
  );
};

/** 이전 시즌들의 리그 순위표 */
export const PastSeasonStandings: React.FC<{ career: CareerSave }> = ({ career }) => {
  const seasons = useMemo(() => {
    const list = (career.seasonHistory ?? []).map((s) => s.season);
    if (!list.includes(2026)) list.push(2026);
    return Array.from(new Set(list)).sort((a, b) => b - a);
  }, [career.seasonHistory]);
  const [season, setSeason] = useState(seasons[0]);
  const summary = (career.seasonHistory ?? []).find((s) => s.season === season);
  const rows: ArchivedTeamSeasonRow[] =
    summary?.standings ??
    (season === 2026
      ? REAL_2026_STANDINGS.map((r) => ({
          teamId: r.teamId,
          rank: r.regularRank,
          games: r.games,
          wins: r.wins,
          losses: r.losses,
          draws: r.draws,
          pct: r.winPct,
          gb: r.gamesBehind,
        }))
      : []);
  const champion = summary?.koreanSeriesChampionTeamId ?? (season === 2026 ? REAL_2026_STANDINGS.find((r) => r.finalRank === 1)?.teamId : null);
  const shortName = (id?: TeamId | null) => (id ? (KBO_TEAMS[id]?.shortName ?? id) : '-');

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <History className="w-4 h-4 team-accent-text" />
            <span>{season} 정규시즌 최종 순위</span>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">시즌</span>
            <select
              value={season}
              onChange={(e) => setSeason(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
            >
              {seasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-300">
          한국시리즈 우승 <strong>{shortName(champion)}</strong>
          {summary && (
            <>
              {' '}
              · 정규시즌 우승 <strong>{shortName(summary.regularChampionTeamId)}</strong> · MVP{' '}
              <strong>{summary.seasonMvpName}</strong>
            </>
          )}
        </div>
        {rows.length === 0 ? (
          <div className="p-3 rounded border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            이 시즌은 전체 순위표를 저장하기 전에 끝나 우승 구단과 우리 구단 성적만 남아 있습니다.
            {summary && hasOwnClubSeasonRecord(career, season) && ` 우리 구단: ${summary.playerTeamRank}위 (${summary.playerTeamRecord})`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-2">순위</th>
                  <th className="py-2 px-2">구단</th>
                  {['경기', '승', '패', '무', '승률', '게임차', '득점', '실점'].map((h) => (
                    <th key={h} className="py-2 px-2 text-right">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-stats">
                {rows.map((r) => (
                  <tr
                    key={r.teamId}
                    className={r.teamId === (summary?.playerTeamId ?? career.playerTeamId) ? 'team-accent-row font-bold' : ''}
                  >
                    <td className="py-2 px-2">{r.rank}</td>
                    <td className="py-2 px-2">
                      <TeamCell teamId={r.teamId} />
                    </td>
                    <td className="py-2 px-2 text-right">{r.games}</td>
                    <td className="py-2 px-2 text-right">{r.wins}</td>
                    <td className="py-2 px-2 text-right">{r.losses}</td>
                    <td className="py-2 px-2 text-right">{r.draws}</td>
                    <td className="py-2 px-2 text-right">{r.pct.toFixed(3)}</td>
                    <td className="py-2 px-2 text-right">{r.gb === 0 ? '—' : r.gb.toFixed(1)}</td>
                    <td className="py-2 px-2 text-right">{r.runsScored ?? '-'}</td>
                    <td className="py-2 px-2 text-right">{r.runsAllowed ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {rows.some((r) => typeof r.avg === 'number') && (
        <TeamStatRankingTable
          rows={rows}
          playerTeamId={summary?.playerTeamId ?? career.playerTeamId}
          title={`${season} 정규시즌 구단 기록 순위`}
        />
      )}
    </div>
  );
};
