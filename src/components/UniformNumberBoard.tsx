/**
 * 등번호 현황판 — 우리 구단 0~99번(+육성 100번대) 사용 현황 · 영구결번 · 빈 번호를 한눈에 보고 바로 변경
 *  · 선수 칸을 누른 뒤 빈 번호를 누르면 변경 (기존 changePlayerUniformNumber 규칙 그대로: 영구결번·중복 차단)
 *  · 시즌 중에는 변경은 가능하되 개막 전 정리를 권하는 안내만 표시 (능력치·사기·경기 결과에는 영향 없음)
 * 저장 구조 변경 없음 (기존 Player.uniformNumber · leagueHistory.retiredNumbers 사용)
 */
import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Hash, Shirt } from 'lucide-react';
import { REAL_KBO_HISTORICAL_LEGENDS, REAL_KBO_RETIRED_NUMBERS } from '../data/playerMetadata';
import { changePlayerUniformNumber } from '../engine/deepFranchise';
import type { CareerSave, Player, TeamId } from '../types/kbo';
import {
  getCustomHistoryNamesVersion,
  resolveCustomRetiredLegendName,
  subscribeCustomHistoryNames,
} from '../utils/customHistoryNameRegistry';
import { RetiredNumberIcon } from './RetiredNumberIcon';

interface Props {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  /** 보여줄 구단 (기본: 우리 구단). 다른 구단은 보기 전용 */
  teamId?: TeamId;
  /** 개막 전 안내 카드 안에 넣을 때 — 제목·여백 축소 */
  compact?: boolean;
}

const INACTIVE = new Set(['은퇴', '해외이적', 'FA', '제외후보']);

export function getRetiredNumberMap(career: CareerSave, teamId: TeamId): Map<number, string> {
  const map = new Map<number, string>();
  for (const n of REAL_KBO_RETIRED_NUMBERS[teamId] ?? []) map.set(n, '');
  for (const l of REAL_KBO_HISTORICAL_LEGENDS) {
    const n = l.uniformNumber;
    if (l.teamId === teamId && n !== undefined && map.has(n) && !map.get(n)) {
      map.set(n, resolveCustomRetiredLegendName(teamId, n, l.playerName));
    }
  }
  for (const r of career.leagueHistory?.retiredNumbers ?? []) {
    if (r.teamId === teamId) {
      const baseName = r.playerName || map.get(r.number) || '';
      map.set(r.number, baseName ? resolveCustomRetiredLegendName(teamId, r.number, baseName) : '');
    }
  }
  return map;
}

export function isInSeasonPhase(career: CareerSave): boolean {
  return career.phase === 'REGULAR_SEASON' || career.phase === 'POSTSEASON';
}

const tierTone: Record<string, string> = {
  '1군': 'bg-indigo-600 text-white',
  '2군': 'bg-slate-500 text-white',
  육성: 'bg-emerald-600 text-white',
};

export const UniformNumberBoard: React.FC<Props> = ({ career, onUpdateCareer, teamId, compact = false }) => {
  const tid = teamId ?? career.playerTeamId;
  const editable = tid === career.playerTeamId;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<{ playerId: string; num: number } | null>(null);
  const inSeason = isInSeasonPhase(career);

  const players = useMemo(
    () =>
      Object.values(career.players).filter((p) => p.teamId === tid && !INACTIVE.has(p.rosterTier as string)),
    [career.players, tid]
  );
  const byNumber = useMemo(() => {
    const m = new Map<number, Player[]>();
    for (const p of players) {
      if (p.uniformNumber === undefined) continue;
      m.set(p.uniformNumber, [...(m.get(p.uniformNumber) ?? []), p]);
    }
    return m;
  }, [players]);
  const historyNamesVer = useSyncExternalStore(
    subscribeCustomHistoryNames,
    getCustomHistoryNamesVersion,
    getCustomHistoryNamesVersion
  );
  const retired = useMemo(() => getRetiredNumberMap(career, tid), [career, tid, historyNamesVer]);
  const unassigned = players.filter((p) => p.uniformNumber === undefined);
  const devNumbered = players
    .filter((p) => (p.uniformNumber ?? -1) >= 100)
    .sort((a, b) => (a.uniformNumber ?? 0) - (b.uniformNumber ?? 0));
  const selected = selectedId ? career.players[selectedId] : null;
  const freeCount = Array.from({ length: 100 }, (_, n) => n).filter((n) => !retired.has(n) && !byNumber.has(n)).length;

  const apply = (playerId: string, num: number) => {
    const p = career.players[playerId];
    try {
      const { nextCareer, backupSnapshot } = changePlayerUniformNumber(career, playerId, num);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({ ok: true, text: `${p?.name ?? ''} 등번호를 #${p?.uniformNumber ?? '미배정'} → #${num}번으로 변경했습니다.` });
      setSelectedId(null);
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : '등번호 변경 오류' });
    }
    setPending(null);
  };

  const pickNumber = (num: number) => {
    if (!editable || !selected) return;
    if (selected.rosterTier === '육성' && num < 100) {
      setNotice({ ok: false, text: '육성선수는 100번대 번호만 사용할 수 있습니다. 1·2군 등록 후 두 자리 번호로 변경하세요.' });
      return;
    }
    if (inSeason) setPending({ playerId: selected.id, num });
    else apply(selected.id, num);
  };

  const devFree = (() => {
    if (!selected || selected.rosterTier !== '육성') return [] as number[];
    const used = new Set(devNumbered.map((p) => p.uniformNumber));
    return Array.from({ length: 50 }, (_, i) => 100 + i).filter((n) => !used.has(n)).slice(0, 20);
  })();

  return (
    <div className={`space-y-3 text-xs ${compact ? '' : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4'}`} data-testid="uniform-number-board">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Shirt className="w-4 h-4 team-accent-text" />
            <span>등번호 현황판</span>
          </div>
          <span className="text-[11px] text-slate-500">
            사용 {Array.from(byNumber.keys()).filter((n) => n < 100).length} · 영구결번 {retired.size} · 빈 번호 {freeCount}
          </span>
        </div>
      )}

      {inSeason && editable && (
        <div className="px-3 py-2 rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 leading-relaxed">
          시즌 중입니다. 등번호 변경은 가능하지만 선수단 분위기를 고려해 <b>개막 전·오프시즌</b>에 정리하는 것을 권장합니다.
          (능력치·사기·경기 결과에는 영향 없음)
        </div>
      )}

      {editable && (
        <div className="text-[11px] text-slate-600 dark:text-slate-400">
          {selected ? (
            <span>
              <b className="text-slate-900 dark:text-white">{selected.name}</b> (현재 #{selected.uniformNumber ?? '미배정'}) 선택됨 — 바꿀{' '}
              <b>빈 번호</b>를 누르세요.{' '}
              <button type="button" className="underline" onClick={() => setSelectedId(null)}>
                선택 취소
              </button>
            </span>
          ) : (
            '선수 번호 칸을 누른 뒤 빈 번호를 누르면 등번호가 바뀝니다. 영구결번과 다른 선수 번호는 고를 수 없습니다.'
          )}
        </div>
      )}

      {notice && (
        <div className={`px-3 py-1.5 rounded ${notice.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'}`}>
          {notice.text}
        </div>
      )}

      {pending && (
        <div className="px-3 py-2 rounded-md border border-amber-400 bg-amber-50 dark:bg-amber-950/50 flex flex-wrap items-center gap-2">
          <span className="text-amber-900 dark:text-amber-200 font-bold">
            시즌 중 변경: {career.players[pending.playerId]?.name} #{career.players[pending.playerId]?.uniformNumber ?? '미배정'} → #{pending.num} 으로 바꿀까요?
          </span>
          <button type="button" className="px-2.5 py-1 rounded bg-amber-600 text-white font-bold" onClick={() => apply(pending.playerId, pending.num)}>
            변경
          </button>
          <button type="button" className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600" onClick={() => setPending(null)}>
            취소
          </button>
        </div>
      )}

      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
        {Array.from({ length: 100 }, (_, n) => {
          const ps = byNumber.get(n) ?? [];
          const isRetired = retired.has(n);
          const free = !isRetired && ps.length === 0;
          const isSel = ps.some((p) => p.id === selectedId);
          const canPick = editable && !!selected && free && selected.rosterTier !== '육성';
          const title = isRetired
            ? `#${n} 영구결번${retired.get(n) ? ` · ${retired.get(n)}` : ''}`
            : ps.length
              ? ps.map((p) => `${p.name} (${p.rosterTier} · ${p.position})`).join(', ')
              : `#${n} 빈 번호`;
          return (
            <button
              key={n}
              type="button"
              title={title}
              disabled={!editable || isRetired || (free && !canPick)}
              onClick={() => (ps.length ? setSelectedId(isSel ? null : ps[0].id) : pickNumber(n))}
              className={`relative h-[46px] rounded border px-1 text-left leading-tight transition-colors ${
                isRetired
                  ? 'border-amber-400/70 bg-gradient-to-b from-amber-100 to-amber-200 dark:from-amber-900/60 dark:to-amber-950 text-amber-900 dark:text-amber-200'
                  : ps.length
                    ? `${isSel ? 'border-indigo-500 ring-2 ring-indigo-400' : 'border-slate-200 dark:border-slate-700'} bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800`
                    : canPick
                      ? 'border-dashed border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer'
                      : 'border-dashed border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              <span className="block font-mono-stats font-black text-[13px]">{n}</span>
              <span className="block truncate text-[9.5px] font-bold">
                {isRetired ? `영구결번${retired.get(n) ? ` ${retired.get(n)}` : ''}` : ps.length ? ps[0].name : ''}
              </span>
              {isRetired && (
                <span className="absolute right-1 top-1 pointer-events-none">
                  <RetiredNumberIcon teamId={tid} size="xs" />
                </span>
              )}
              {ps.length > 1 && <span className="absolute right-0.5 top-0.5 px-1 rounded bg-red-600 text-white text-[8px] font-black">중복</span>}
              {ps.length === 1 && (
                <span className={`absolute right-0.5 top-0.5 px-1 rounded text-[8px] font-black ${tierTone[ps[0].rosterTier as string] ?? 'bg-slate-400 text-white'}`}>
                  {ps[0].rosterTier}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {(devNumbered.length > 0 || devFree.length > 0) && (
        <div className="space-y-1">
          <div className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
            <Hash className="w-3.5 h-3.5" /> 육성선수 (100번대)
          </div>
          <div className="flex flex-wrap gap-1">
            {devNumbered.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!editable}
                onClick={() => setSelectedId(selectedId === p.id ? null : p.id)}
                className={`px-1.5 py-1 rounded border text-[10.5px] ${selectedId === p.id ? 'border-indigo-500 ring-2 ring-indigo-400' : 'border-slate-200 dark:border-slate-700'} bg-slate-50 dark:bg-slate-800/70`}
              >
                <b className="font-mono-stats">#{p.uniformNumber}</b> {p.name}
              </button>
            ))}
            {devFree.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => pickNumber(n)}
                className="px-1.5 py-1 rounded border border-dashed border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 text-[10.5px] font-mono-stats"
              >
                #{n}
              </button>
            ))}
          </div>
        </div>
      )}

      {unassigned.length > 0 && (
        <div className="space-y-1">
          <div className="font-bold text-red-600 dark:text-red-400">등번호 미배정 ({unassigned.length})</div>
          <div className="flex flex-wrap gap-1">
            {unassigned.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!editable}
                onClick={() => setSelectedId(selectedId === p.id ? null : p.id)}
                className={`px-1.5 py-1 rounded border text-[10.5px] ${selectedId === p.id ? 'border-indigo-500 ring-2 ring-indigo-400' : 'border-red-200 dark:border-red-900'} bg-red-50/60 dark:bg-red-950/30`}
              >
                {p.name} <span className="text-slate-500">({p.rosterTier})</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/** 개막 전 안내 카드 — "등번호를 정리할 마지막 기회" + 접이식 현황판 */
export const PreseasonUniformReminder: React.FC<{ career: CareerSave; onUpdateCareer: Props['onUpdateCareer'] }> = ({ career, onUpdateCareer }) => {
  const [open, setOpen] = useState(false);
  const tid = career.playerTeamId;
  const players = Object.values(career.players).filter((p) => p.teamId === tid && !INACTIVE.has(p.rosterTier as string));
  const unassigned = players.filter((p) => p.uniformNumber === undefined).length;
  const counts = new Map<number, number>();
  for (const p of players) if (p.uniformNumber !== undefined) counts.set(p.uniformNumber, (counts.get(p.uniformNumber) ?? 0) + 1);
  const dup = Array.from(counts.values()).filter((c) => c > 1).length;
  const retired = getRetiredNumberMap(career, tid);
  return (
    <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 space-y-2 text-xs" data-testid="preseason-uniform-reminder">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shirt className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
          <span className="font-bold text-slate-900 dark:text-white">개막 전 등번호 정리</span>
          <span className="text-slate-600 dark:text-slate-400">
            시즌이 시작되면 번호 변경은 권장되지 않습니다. 새로 온 선수·신인 번호를 지금 확인하세요.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
        >
          {open ? '등번호 현황판 닫기' : '등번호 현황판 열기'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
          <RetiredNumberIcon teamId={tid} size="xs" />
          <span>영구결번 {retired.size ? Array.from(retired.keys()).sort((a, b) => a - b).map((n) => `#${n}`).join(' · ') : '없음'}</span>
        </span>
        <span className={`px-2 py-0.5 rounded border ${unassigned ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'}`}>
          미배정 {unassigned}명
        </span>
        {dup > 0 && (
          <span className="px-2 py-0.5 rounded border bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300">중복 번호 {dup}개</span>
        )}
      </div>
      {open && <UniformNumberBoard career={career} onUpdateCareer={onUpdateCareer} compact />}
    </div>
  );
};

export default UniformNumberBoard;
