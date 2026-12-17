import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  editRetiredPlayerCareerPath,
  RETIRED_CAREER_PATH_OPTIONS,
  RETIRED_COACH_ROLE_OPTIONS,
} from '../engine/leagueLifeEngine';
import type { CareerSave, CoachRole, RetiredCareerPath } from '../types/kbo';

/**
 * 에디터: 은퇴 선수 진로 변경 (예: (실명 삭제) 은퇴 → 배터리코치)
 */
export const RetiredCareerEditorPanel: React.FC<{
  career: CareerSave;
  onUpdateCareer?: (next: CareerSave, backup?: CareerSave) => void;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ career, onUpdateCareer, notify }) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [path, setPath] = useState<RetiredCareerPath>('프로야구 코치');
  const [role, setRole] = useState<CoachRole>('타격코치');

  const records = useMemo(() => {
    const q = query.trim();
    return (career.retiredCareerTracker ?? [])
      .filter((r) => !q || r.playerName.includes(q))
      .sort((a, b) => b.retiredSeason - a.retiredSeason || a.playerName.localeCompare(b.playerName));
  }, [career.retiredCareerTracker, query]);

  const selected = records.find((r) => r.id === selectedId) ?? null;
  const employedLabel = (() => {
    if (!selected) return null;
    for (const [teamId, list] of Object.entries(career.coaches ?? {})) {
      const c = (list ?? []).find(
        (x) =>
          (selected.coachId && x.id === selected.coachId) ||
          (selected.permanentId && x.formerPlayerPermanentId === selected.permanentId) ||
          x.formerPlayerPermanentId === selected.playerId
      );
      if (c) return `${KBO_TEAMS[teamId as keyof typeof KBO_TEAMS]?.shortName ?? teamId} ${c.role}`;
    }
    return null;
  })();

  const pick = (id: string) => {
    const r = (career.retiredCareerTracker ?? []).find((x) => x.id === id);
    setSelectedId(id);
    if (!r) return;
    setPath(r.careerPath);
    const defRole: CoachRole =
      r.position === 'C' ? '배터리코치' : r.position === 'SP' || r.position === 'RP' || r.position === 'CL' ? '투수코치' : '타격코치';
    setRole(r.coachRole && r.coachRole !== '감독' ? r.coachRole : defRole);
  };

  const apply = () => {
    if (!selected || !onUpdateCareer) return;
    try {
      const next = editRetiredPlayerCareerPath(career, selected.id, path, role);
      onUpdateCareer(next, career);
      notify(
        `${selected.playerName}의 진로를 '${path}${path === '프로야구 코치' || path === '코치 연수' ? ` · ${role}` : ''}'(으)로 변경했습니다.${
          path === '프로야구 코치' ? ' 코치 FA 시장에서 영입할 수 있습니다.' : ''
        }`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : '진로 변경 오류', 'error');
    }
  };

  const needsRole = path === '프로야구 코치' || path === '코치 연수';

  return (
    <div className="gm-card p-5 space-y-4 text-xs" data-testid="retired-career-editor">
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
        <h3 className="text-sm font-black">은퇴 선수 진로 변경</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">
          은퇴한 선수의 제2의 진로를 바꿉니다. '프로야구 코치'로 바꾸면 고른 보직의 FA 코치로 코치 시장에 등록되어 영입할 수 있습니다.
          (예: (실명 삭제) → 배터리코치)
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="은퇴 선수 이름 검색"
              className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="max-h-[420px] overflow-y-auto space-y-1 pr-1">
            {records.length === 0 && (
              <div className="p-4 text-center text-slate-500 border border-dashed rounded-lg border-slate-300 dark:border-slate-700">
                {(career.retiredCareerTracker ?? []).length === 0
                  ? '아직 진로가 기록된 은퇴 선수가 없습니다. 시즌이 끝나고 선수가 은퇴하면 이곳에 나타납니다.'
                  : '검색 결과가 없습니다.'}
              </div>
            )}
            {records.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => pick(r.id)}
                className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors ${
                  r.id === selectedId
                    ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black">
                    {r.playerName}{' '}
                    <span className="text-[10px] text-slate-500 font-semibold">
                      {r.position} · {KBO_TEAMS[r.lastTeamId]?.shortName ?? r.lastTeamId} · {r.retiredSeason}년 은퇴
                    </span>
                  </span>
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 shrink-0">{r.careerPath}</span>
                </div>
                <div className="text-[10.5px] text-slate-500 truncate">
                  {r.currentRoleLabel} · {r.currentAffiliation}
                </div>
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          {!selected ? (
            <div className="p-6 text-center text-slate-500 border border-dashed rounded-lg border-slate-300 dark:border-slate-700">
              왼쪽 목록에서 은퇴 선수를 고르세요.
            </div>
          ) : (
            <div className="space-y-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-sm font-black">{selected.playerName}</div>
                <div className="text-[11px] text-slate-500">
                  {selected.careerSummary} · 현재 {selected.currentRoleLabel}
                </div>
              </div>
              {employedLabel ? (
                <div className="px-2.5 py-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-300/60 text-amber-800 dark:text-amber-200 font-semibold">
                  현재 {employedLabel}로 재직 중이라 진로를 바꿀 수 없습니다. 코치 관리에서 계약을 정리한 뒤 변경해 주세요.
                </div>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="font-bold">진로</span>
                    <select
                      data-testid="retired-career-path"
                      value={path}
                      onChange={(e) => setPath(e.target.value as RetiredCareerPath)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {RETIRED_CAREER_PATH_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>
                  {needsRole && (
                    <label className="block space-y-1">
                      <span className="font-bold">코치 보직</span>
                      <select
                        data-testid="retired-coach-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value as CoachRole)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {RETIRED_COACH_ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={apply}
                    className="w-full px-3 py-2 rounded-lg team-accent-bg font-black"
                  >
                    진로 변경 적용
                  </button>
                </>
              )}
              {selected.historyNotes?.length > 0 && (
                <div className="space-y-0.5 text-[10.5px] text-slate-500">
                  {selected.historyNotes.slice(-5).map((n, i) => (
                    <div key={i}>· {n}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RetiredCareerEditorPanel;
