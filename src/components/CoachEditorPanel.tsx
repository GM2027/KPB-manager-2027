import { COACH_ROLES } from '../data/coachesData';
import { useEffect, useMemo, useState } from 'react';
import { KBO_TEAMS } from '../data/kboTeams';
import { COACH_ROLE_SUB_KEYS, COACH_SUB_RATING_LABELS } from '../engine/editorEngine';
import type { CareerSave, Coach, CoachEditorPatch, CoachSubRatings, TeamId } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

interface Props {
  career: CareerSave;
  teamIds: TeamId[];
  mode: 'PREGAME' | 'INGAME';
  onSave: (coachId: string, patch: CoachEditorPatch) => void;
}

const ROLE_ORDER: Coach['role'][] = COACH_ROLES;

function toPatch(c: Coach): CoachEditorPatch {
  const keys = COACH_ROLE_SUB_KEYS[c.role] ?? [];
  const sub: CoachSubRatings = {};
  for (const k of keys) sub[k] = c.subRatings?.[k] ?? c.ability;
  return {
    teamId: c.teamId as TeamId,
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
  const [teamId, setTeamId] = useState<TeamId>(career.playerTeamId ?? teamIds[0]);
  const coaches = useMemo(
    () =>
      [...(career.coaches?.[teamId] ?? [])].sort(
        (a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
      ),
    [career.coaches, teamId]
  );
  const [selectedId, setSelectedId] = useState<string | null>(coaches[0]?.id ?? null);
  const selected = coaches.find((c) => c.id === selectedId) ?? coaches[0] ?? null;
  const [draft, setDraft] = useState<CoachEditorPatch | null>(selected ? toPatch(selected) : null);

  useEffect(() => {
    setDraft(selected ? toPatch(selected) : null);
  }, [selected]);

  return (
    <div className="gm-card p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <TeamLogo teamId={teamId} size="md" />
          <div>
            <h3 className="text-sm font-black">{KBO_TEAMS[teamId].name} 코치 능력치 에디터</h3>
            <p className="text-[11px] text-slate-500">
              {mode === 'PREGAME'
                ? '새 게임 시작 시 적용될 감독·코치 이름과 능력치를 수정합니다.'
                : '현재 세이브의 감독·코치 이름과 능력치를 즉시 수정합니다. (선수 육성·경기 운영에 반영)'}
            </p>
          </div>
        </div>
        <select
          value={teamId}
          onChange={(e) => {
            setTeamId(e.target.value as TeamId);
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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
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
              <span>
                <span className="block text-[10px] text-slate-500 font-bold">{c.role}</span>
                <span className="font-black">{c.name}</span>
              </span>
              <span className="font-mono-stats font-black text-indigo-600 dark:text-indigo-300">{c.ability}</span>
            </button>
          ))}
          {coaches.length === 0 && <div className="text-slate-400">등록된 코치가 없습니다.</div>}
        </div>

        {selected && draft && (
          <div className="md:col-span-2 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold">이름 ({selected.role})</span>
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
                onClick={() => setDraft(toPatch(selected))}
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
