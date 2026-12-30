/**
 * 우리 구단 선수 국가대표 발탁·대회 결과 팝업 (표시 전용)
 * - 우리 구단 선수가 발탁되면 한 번, 그 대회가 끝나면 결과로 한 번 띄운다.
 * - 처음 접속하거나 다른 세이브로 바꿀 때 이미 지난 대회는 띄우지 않는다.
 */
import { X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { CareerSave } from '../types/kbo';
import { buildNationalCallupNotices, nationalNoticeKeys, type NationalCallupNoticeData } from '../utils/nationalCallupNotice';
import { PlayerPortrait } from './PlayerPortrait';

export const NationalCallupNotice: React.FC<{
  career: CareerSave;
  paused: boolean;
  onOpenNational: () => void;
}> = ({ career, paused, onOpenNational }) => {
  const seen = useRef<{ careerId: string; ids: Set<string> } | null>(null);
  const [queue, setQueue] = useState<NationalCallupNoticeData[]>([]);

  useEffect(() => {
    const ids = nationalNoticeKeys(career);
    if (!seen.current || seen.current.careerId !== career.careerId) {
      seen.current = { careerId: career.careerId, ids };
      setQueue([]);
      return;
    }
    const fresh = buildNationalCallupNotices(career, seen.current.ids);
    seen.current.ids = ids;
    if (fresh.length > 0) setQueue((q) => [...q, ...fresh]);
  }, [career]);

  const cur = paused ? null : queue[0] ?? null;
  const curId = cur?.key;
  const close = () => setQueue((q) => q.slice(1));

  useEffect(() => {
    if (!curId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQueue((q) => q.slice(1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [curId]);

  if (!cur) return null;
  const dutyEnd = Math.max(0, ...cur.rows.map((r) => r.dutyEndRound ?? 0));

  return (
    <div
      className="ui-popup fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="national-callup-title"
      data-testid="national-callup-notice"
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl text-slate-900 dark:text-slate-100">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="national-callup-title" className="text-lg font-extrabold leading-snug">
              {cur.kind === '결과' ? `대한민국 ${cur.resultTitle}` : `우리 선수 ${cur.rows.length}명 국가대표 발탁`}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{cur.tournamentName}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="닫기"
            className="shrink-0 p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="flex-1 min-h-0 overflow-y-auto px-5 divide-y divide-slate-100 dark:divide-slate-800">
          {cur.rows.map((r) => (
            <li key={r.player.id} className="py-2.5 flex items-center gap-3">
              <PlayerPortrait player={r.player} season={career.season} size="xs" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold truncate">{r.player.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {[r.position, r.rosterGroup, r.isWildcard ? '와일드카드' : '', r.fromSangmu ? '상무 복무 중' : '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <span className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {cur.kind === '결과'
                  ? '복귀'
                  : r.dutyEndRound && r.dutyEndRound > career.gamesPlayed
                    ? `앞으로 ${r.dutyEndRound - career.gamesPlayed}경기 결장`
                    : '결장 없음'}
              </span>
            </li>
          ))}
        </ul>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {cur.overseas.length > 0 && (
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              <strong>해외파</strong> {cur.overseas.map((o) => `${o.name}(${o.clubName})`).join(', ')}
            </p>
          )}
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {cur.kind === '결과' ? (
              <>
                대회를 <strong>{cur.resultTitle}</strong>(으)로 마쳤습니다.
                {cur.compensationDays > 0 ? ` 우리 선수들은 FA 등록일수 ${cur.compensationDays}일을 받습니다.` : ''}
                {cur.militaryExemptionGranted ? ' 미필 선수는 병역 특례를 받았습니다.' : ''}
              </>
            ) : (
              <>
                {dutyEnd > 0 ? '소집 기간에는 경기에 나갈 수 없고, 끝나면 자동으로 복귀합니다. ' : ''}
                대회 결과는 {cur.afterSeason ? '시즌 시상식이 끝난 뒤' : '소집 기간이 끝나면'} 알려 드립니다.
              </>
            )}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                close();
                onOpenNational();
              }}
              className="px-3.5 py-2 rounded border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              국가대표 화면 보기
            </button>
            <button type="button" autoFocus onClick={close} className="px-4 py-2 rounded team-accent-btn text-sm font-bold">
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
