/**
 * 선수 기록실 — 우리 팀·상대 팀 선수의 현재 시즌 / 최근 N경기 / 지난 시즌 성적 (표시 전용)
 */
import React, { useMemo, useState } from 'react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { buildTeamStatsTable, getHistorySeasons, getTeamStatPlayers, type HubBatterRow, type HubPitcherRow, type StatsPeriod } from '../engine/playerStatsHub';
import { formatIP } from '../engine/stats';
import type { CareerSave, TeamId } from '../types/kbo';

interface Props {
  career: CareerSave;
  onSelectPlayer: (playerId: string) => void;
}

type PeriodKey = 'season' | 'r5' | 'r10' | 'r20' | `h${number}`;

const rate3 = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : v.toFixed(3).replace(/^0(?=\.)/, ''));
const rate2 = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : v.toFixed(2));
const int0 = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : String(Math.round(v)).replace(/^-0$/, '0'));

interface Col<R> {
  key: string;
  label: string;
  title?: string;
  get: (r: R) => number | null;
  fmt: (r: R) => string;
  /** 낮을수록 좋은 지표 (기본 정렬 오름차순) */
  asc?: boolean;
  strong?: boolean;
}

const BAT_COLS: Col<HubBatterRow>[] = [
  { key: 'G', label: 'G', get: (r) => r.G, fmt: (r) => String(r.G) },
  { key: 'PA', label: 'PA', get: (r) => r.PA, fmt: (r) => String(r.PA) },
  { key: 'AVG', label: 'AVG', get: (r) => r.AVG, fmt: (r) => rate3(r.AVG), strong: true },
  { key: 'OBP', label: 'OBP', get: (r) => r.OBP, fmt: (r) => rate3(r.OBP) },
  { key: 'SLG', label: 'SLG', get: (r) => r.SLG, fmt: (r) => rate3(r.SLG) },
  { key: 'OPS', label: 'OPS', get: (r) => r.OPS, fmt: (r) => rate3(r.OPS), strong: true },
  { key: 'wRC', label: 'wRC+', title: '조정 득점 창출력 (리그 평균 100)', get: (r) => r.wRCPlus, fmt: (r) => int0(r.wRCPlus) },
  { key: 'H', label: 'H', get: (r) => r.H, fmt: (r) => String(r.H) },
  { key: 'HR', label: 'HR', get: (r) => r.HR, fmt: (r) => String(r.HR) },
  { key: 'RBI', label: 'RBI', get: (r) => r.RBI, fmt: (r) => String(r.RBI) },
  { key: 'R', label: 'R', get: (r) => r.R, fmt: (r) => String(r.R) },
  { key: 'SB', label: 'SB', get: (r) => r.SB, fmt: (r) => String(r.SB) },
  { key: 'BB', label: 'BB', get: (r) => r.BB, fmt: (r) => String(r.BB) },
  { key: 'SO', label: 'SO', get: (r) => r.SO, fmt: (r) => String(r.SO), asc: true },
];

const PIT_COLS: Col<HubPitcherRow>[] = [
  { key: 'G', label: 'G', get: (r) => r.G, fmt: (r) => String(r.G) },
  { key: 'IP', label: 'IP', get: (r) => r.outs, fmt: (r) => formatIP(r.outs) },
  { key: 'ERA', label: 'ERA', get: (r) => r.ERA, fmt: (r) => rate2(r.ERA), asc: true, strong: true },
  { key: 'WHIP', label: 'WHIP', get: (r) => r.WHIP, fmt: (r) => rate2(r.WHIP), asc: true },
  { key: 'FIP', label: 'FIP', title: '수비 무관 평균자책점', get: (r) => r.FIP, fmt: (r) => rate2(r.FIP), asc: true },
  { key: 'W', label: 'W', get: (r) => r.W, fmt: (r) => String(r.W) },
  { key: 'L', label: 'L', get: (r) => r.L, fmt: (r) => String(r.L), asc: true },
  { key: 'SV', label: 'SV', get: (r) => r.SV, fmt: (r) => String(r.SV) },
  { key: 'HLD', label: 'HLD', get: (r) => r.HLD, fmt: (r) => String(r.HLD) },
  { key: 'SO', label: 'SO', get: (r) => r.SO, fmt: (r) => String(r.SO) },
  { key: 'BB', label: 'BB', get: (r) => r.BB, fmt: (r) => String(r.BB), asc: true },
];

function StatTable<R extends { id: string; name: string; position: string; tier: string }>({
  rows,
  cols,
  defaultSort,
  onSelect,
  emptyText,
}: {
  rows: R[];
  cols: Col<R>[];
  defaultSort: string;
  onSelect: (id: string) => void;
  emptyText: string;
}) {
  const [sortKey, setSortKey] = useState(defaultSort);
  const [dir, setDir] = useState<'asc' | 'desc' | null>(null);
  const col = cols.find((c) => c.key === sortKey) ?? cols[0];
  const effDir = dir ?? (col.asc ? 'asc' : 'desc');
  const sorted = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => {
      const va = col.get(a);
      const vb = col.get(b);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return effDir === 'asc' ? va - vb : vb - va;
    });
    return out;
  }, [rows, col, effDir]);

  if (rows.length === 0) {
    return <div className="px-3 py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">{emptyText}</div>;
  }
  return (
    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
      <table className="w-full text-[11px] font-mono-stats whitespace-nowrap">
        <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
          <tr>
            <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 text-left py-1.5 px-2 font-sans">선수</th>
            {cols.map((c) => (
              <th
                key={c.key}
                title={c.title}
                onClick={() => {
                  if (c.key === sortKey) setDir(effDir === 'asc' ? 'desc' : 'asc');
                  else {
                    setSortKey(c.key);
                    setDir(null);
                  }
                }}
                className={`py-1.5 px-2 text-right cursor-pointer select-none hover:text-slate-900 dark:hover:text-white ${c.key === sortKey ? 'text-slate-900 dark:text-white' : ''}`}
              >
                {c.label}
                {c.key === sortKey ? (effDir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 py-1.5 px-2 text-left font-sans">
                <button type="button" onClick={() => onSelect(r.id)} className="font-bold text-slate-900 dark:text-white hover:underline cursor-pointer">
                  {r.name}
                </button>
                <span className="ml-1 text-[10px] text-slate-500">{r.position}</span>
                {r.tier !== '1군' && <span className="ml-1 text-[9.5px] px-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{r.tier}</span>}
              </td>
              {cols.map((c) => (
                <td key={c.key} className={`py-1.5 px-2 text-right ${c.key === sortKey || c.strong ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}>
                  {c.fmt(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const PlayerStatsCenterView: React.FC<Props> = ({ career, onSelectPlayer }) => {
  const teamIds = getActiveTeamIds(career);
  const [teamId, setTeamId] = useState<TeamId>(career.playerTeamId);
  const [mode, setMode] = useState<'bat' | 'pit'>('bat');
  const [periodKey, setPeriodKey] = useState<PeriodKey>('season');
  const [onlyFirst, setOnlyFirst] = useState(false);

  const teamPlayers = useMemo(() => getTeamStatPlayers(career, teamId), [career, teamId]);
  const histSeasons = useMemo(() => getHistorySeasons(teamPlayers, career.season), [teamPlayers, career.season]);
  const period: StatsPeriod =
    periodKey === 'season'
      ? { kind: 'season' }
      : periodKey.startsWith('r')
        ? { kind: 'recent', games: Number(periodKey.slice(1)) }
        : { kind: 'history', season: Number(periodKey.slice(1)) };
  const table = useMemo(() => buildTeamStatsTable(career, teamId, period), [career, teamId, periodKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const filterTier = <R extends { tier: string }>(rows: R[]) => (onlyFirst ? rows.filter((r) => r.tier === '1군') : rows);
  const team = KBO_TEAMS[teamId];
  const periodLabel =
    period.kind === 'season'
      ? `${career.season} 시즌`
      : period.kind === 'recent'
        ? `최근 ${period.games}경기${table.gamesCounted !== undefined && table.gamesCounted < period.games ? ` (치른 ${table.gamesCounted}경기)` : ''}`
        : `${period.season} 시즌 (현재 소속 선수 기준)`;

  const chip = (active: boolean) =>
    `px-2.5 py-1 rounded text-xs font-bold border transition cursor-pointer ${
      active ? 'team-accent-btn border-transparent' : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="space-y-3" data-testid="player-stats-center">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">선수 기록실</h2>
          <p className="text-[11px] text-slate-500">우리 팀·상대 팀 선수의 시즌 / 최근 경기 / 지난 시즌 성적. 열 제목을 누르면 정렬, 이름을 누르면 선수 상세.</p>
        </div>
      </div>

      {/* 팀 선택 */}
      <div className="flex flex-wrap gap-1">
        {[career.playerTeamId, ...teamIds.filter((t) => t !== career.playerTeamId)].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTeamId(t);
              if (periodKey.startsWith('h')) setPeriodKey('season');
            }}
            className={`px-2.5 py-1 rounded text-xs font-bold border transition cursor-pointer ${
              t === teamId ? '' : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            style={
              t === teamId
                ? { background: KBO_TEAMS[t]?.primaryColor, borderColor: KBO_TEAMS[t]?.primaryColor, color: '#fff' }
                : undefined
            }
          >
            {KBO_TEAMS[t]?.shortName ?? t}
            {t === career.playerTeamId ? ' (우리 팀)' : ''}
          </button>
        ))}
      </div>

      {/* 기간 · 구분 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={chip(mode === 'bat')} onClick={() => setMode('bat')}>
          타자
        </button>
        <button type="button" className={chip(mode === 'pit')} onClick={() => setMode('pit')}>
          투수
        </button>
        <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />
        <button type="button" className={chip(periodKey === 'season')} onClick={() => setPeriodKey('season')}>
          {career.season} 시즌
        </button>
        {(['r5', 'r10', 'r20'] as const).map((k) => (
          <button key={k} type="button" className={chip(periodKey === k)} onClick={() => setPeriodKey(k)}>
            최근 {k.slice(1)}경기
          </button>
        ))}
        {histSeasons.length > 0 && (
          <select
            value={periodKey.startsWith('h') ? periodKey : ''}
            onChange={(e) => e.target.value && setPeriodKey(e.target.value as PeriodKey)}
            className="px-2 py-1 rounded text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            <option value="">지난 시즌 선택</option>
            {histSeasons.map((s) => (
              <option key={s} value={`h${s}`}>
                {s} 시즌
              </option>
            ))}
          </select>
        )}
        <label className="ml-auto flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={onlyFirst} onChange={(e) => setOnlyFirst(e.target.checked)} />
          현재 1군만
        </label>
      </div>

      <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
        <span className="w-1.5 h-4 rounded-sm" style={{ background: team?.primaryColor }} />
        <span>
          {team?.name} · {mode === 'bat' ? '타자' : '투수'} · {periodLabel}
        </span>
        {period.kind === 'history' && <span className="text-[10px] font-normal text-slate-500">(지난 시즌은 wRC+·FIP 미표시)</span>}
      </div>

      {mode === 'bat' ? (
        <StatTable
          key={`b-${teamId}-${periodKey}`}
          rows={filterTier(table.batters)}
          cols={BAT_COLS}
          defaultSort="PA"
          onSelect={onSelectPlayer}
          emptyText="표시할 타격 기록이 없습니다."
        />
      ) : (
        <StatTable
          key={`p-${teamId}-${periodKey}`}
          rows={filterTier(table.pitchers)}
          cols={PIT_COLS}
          defaultSort="IP"
          onSelect={onSelectPlayer}
          emptyText="표시할 투구 기록이 없습니다."
        />
      )}
    </div>
  );
};

export default PlayerStatsCenterView;
