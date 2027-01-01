import React from 'react';
import type { VirtualForeignPoolItem } from '../types/kbo';
import { getForeignLastSeasonLine } from '../engine/foreignLastSeason';

/** 외국인·아시아쿼터 영입 후보 카드의 작년 성적 표 */
export const ForeignLastSeasonStats: React.FC<{ candidate: VirtualForeignPoolItem; season: number }> = ({ candidate, season }) => {
  const line = getForeignLastSeasonLine(candidate, season);
  return (
    <div
      className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1.5"
      data-testid="foreign-last-season"
    >
      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
        작년 성적 <span className="font-semibold text-slate-500 dark:text-slate-400">({line.season} {line.league})</span>
      </div>
      <dl className="mt-1 flex flex-wrap justify-between gap-x-2 gap-y-1">
        {line.cells.map(([label, value]) => (
          <div key={label} className="text-center">
            <dt className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{label}</dt>
            <dd className="font-mono-stats text-[12px] font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
