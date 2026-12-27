import { COACH_ROLES } from '../data/coachesData';
import { useEffect, useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { COACH_ROLE_SUB_KEYS, COACH_SUB_RATING_LABELS } from '../engine/editorEngine';
import type { CareerSave, Coach, CoachEditorPatch, CoachRole, CoachSubRatings, TeamId } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

interface Props {
  career: CareerSave;
  teamIds: TeamId[];
  mode: 'PREGAME' | 'INGAME';
  onSave: (coachId: string, patch: CoachEditorPatch) => void;
}

const ROLE_ORDER: Coach['role'][] = COACH_ROLES;

function toPatch(c: Coach, scope: TeamId | 'FA'): CoachEditorPatch {
  const keys = COACH_ROLE_SUB_KEYS[c.role] ?? [];
  const sub: CoachSubRatings = {};
  for (const k of keys) sub[k] = c.subRatings?.[k] ?? c.ability;
  return {
    teamId: scope === 'FA' ? 'FA' : (c.teamId as TeamId),
    name: c.name,
    ability: c.ability,
    tacticalRating: c.tacticalRating ?? c.ability,
    developmentRating: c.developmentRating ?? c.ability,
    subRatings: sub,
  };
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="space-y-1">
      <span className="flex items-center justify-between text-[11px] font-bold">
        <span>{label}</span>
        <span className="font-mono-stats text-indigo-600 dark:text-indigo-300">{value}</span>
      </span>
      <input
        type="range"
        min={30}
        max={99}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-600"
      />
    </label>
  );
}

export function CoachEditorPanel({ career, teamIds, mode, onSave }: Props) {
  const [scope, setScope] = useState<TeamId | 'FA'>(career.playerTeamId ?? teamIds[0]);
  const [faSearch, setFaSearch] = useState('');
  const [faRoleFilter, setFaRoleFilter] = useState<CoachRole | 'ALL'>('ALL');

  const isFaScope = scope === 'FA';
  const allFaCoaches = useMemo(
    () =>
      [...(career.faCoaches ?? [])].sort(
        (a, b) =>
          ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) ||
          b.ability - a.ability ||
          a.name.localeCompare(b.name, 'ko')
      ),
    [career.faCoaches]
  );

  const coaches = useMemo(() => {
    if (isFaScope) {
      const q = faSearch.trim().toLowerCase();
      return allFaCoaches.filter((c) => {
        if (faRoleFilter !== 'ALL' && c.role !== faRoleFilter) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          (c.careerNote ?? '').toLowerCase().includes(q)
        );
      });
    }
    return [...(career.coaches?.[scope] ?? [])].sort(
      (a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
    );
  }, [allFaCoaches, career.coaches, faRoleFilter, faSearch, isFaScope, scope]);

  const [selectedId, setSelectedId] = useState<string | null>(coaches[0]?.id ?? null);
  const selected = coaches.find((c) => c.id === selectedId) ?? coaches[0] ?? null;
  const [draft, setDraft] = useState<CoachEditorPatch | null>(selected ? toPatch(selected, scope) : null);

  useEffect(() => {
    setDraft(selected ? toPatch(selected, scope) : null);
  }, [selected, scope]);

  return (
    <div className="gm-card p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          {isFaScope ? (
            <div className="w-9 h-9 rounded-full bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-300">
              <Users className="w-4 h-4" />
            </div>
          ) : (
            <TeamLogo teamId={scope} size="md" />
          )}
          <div>
            <h3 className="text-sm font-black">
              {isFaScope ? `FA 감독·코치 에디터 (${allFaCoaches.length}명)` : `${KBO_TEAMS[scope].name} 코치 능력치 에디터`}
            </h3>
            <p className="text-[11px] text-slate-500">
              {mode === 'PREGAME'
                ? '새 게임(나만의 구단 창단 포함) 시작 시 적용될 소속 구단 및 FA 감독·코치 이름과 능력치를 수정합니다.'
                : '현재 세이브의 소속 구단 및 FA 감독·코치 이름과 능력치를 즉시 수정합니다.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => {
                if (isFaScope) {
                  setScope(career.playerTeamId ?? teamIds[0]);
                  setSelectedId(null);
                }
              }}
              className={`px-2.5 py-1.5 font-bold cursor-pointer ${
                !isFaScope
                  ? 'team-accent-bg'
                  : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              구단 코치
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('FA');
                setSelectedId(null);
              }}
              className={`px-2.5 py-1.5 font-bold cursor-pointer ${
                isFaScope
                  ? 'team-accent-bg'
                  : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              FA 감독·코치 ({allFaCoaches.length})
            </button>
          </div>

          {!isFaScope && (
            <select
              value={scope}
              onChange={(e) => {
                setScope(e.target.value as TeamId);
                setSelectedId(null);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
            >
              {teamIds.map((tid) => (
                <option key={tid} value={tid}>
                  {KBO_TEAMS[tid].name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {isFaScope && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={faSearch}
              onChange={(e) => setFaSearch(e.target.value)}
              placeholder="FA 감독·코치 이름·이력 검색..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <select
            value={faRoleFilter}
            onChange={(e) => setFaRoleFilter(e.target.value as CoachRole | 'ALL')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
          >
            <option value="ALL">전체 보직 ({allFaCoaches.length})</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {r} ({allFaCoaches.filter((c) => c.role === r).length})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
          {coaches.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left cursor-pointer ${
                selected?.id === c.id
                  ? 'border-indigo-500 bg-indigo-500/10'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <span className="min-w-0">
                <span className="block text-[10px] text-slate-500 font-bold">{c.role}</span>
                <span className="font-black block truncate">{c.name}</span>
                {isFaScope && c.careerNote && (
                  <span className="block text-[10px] text-slate-400 truncate">{c.careerNote}</span>
                )}
              </span>
              <span className="font-mono-stats font-black text-indigo-600 dark:text-indigo-300 shrink-0">
                {c.ability}
              </span>
            </button>
          ))}
          {coaches.length === 0 && (
            <div className="text-slate-400 py-4 text-center">조건에 해당하는 코치가 없습니다.</div>
          )}
        </div>

        {selected && draft && (
          <div className="md:col-span-2 space-y-3">
            {selected.careerNote && (
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-bold text-slate-800 dark:text-slate-200">이력:</span> {selected.careerNote}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold">
                  이름 ({isFaScope ? `FA ${selected.role}` : selected.role})
                </span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <NumberField label="종합 능력" value={draft.ability} onChange={(v) => setDraft({ ...draft, ability: v })} />
              <NumberField
                label="전술 능력"
                value={draft.tacticalRating ?? draft.ability}
                onChange={(v) => setDraft({ ...draft, tacticalRating: v })}
              />
              <NumberField
                label="육성 능력"
                value={draft.developmentRating ?? draft.ability}
                onChange={(v) => setDraft({ ...draft, developmentRating: v })}
              />
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-[11px]">{selected.role} 세부 능력치</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(COACH_ROLE_SUB_KEYS[selected.role] ?? []).map((k) => (
                  <NumberField
                    key={k}
                    label={COACH_SUB_RATING_LABELS[k]}
                    value={draft.subRatings?.[k] ?? draft.ability}
                    onChange={(v) => setDraft({ ...draft, subRatings: { ...(draft.subRatings ?? {}), [k]: v } })}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDraft(toPatch(selected, scope))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                되돌리기
              </button>
              <button
                type="button"
                onClick={() => onSave(selected.id, draft)}
                className="px-4 py-1.5 rounded-lg team-accent-bg font-black cursor-pointer"
              >
                변경 사항 확인
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
