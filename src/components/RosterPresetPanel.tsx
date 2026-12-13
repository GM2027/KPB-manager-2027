import React, { useState } from 'react';
import { Save } from 'lucide-react';
import {
  applyRosterPreset,
  deleteRosterPreset,
  MAX_ROSTER_PRESETS,
  previewRosterPreset,
  saveRosterPreset,
} from '../engine/rosterPresetEngine';
import { CareerSave } from '../types/kbo';

interface RosterPresetPanelProps {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotify: (msg: string) => void;
}

/** 1군·2군 명단과 타순·투수 보직을 저장하고 불러오는 패널 */
export const RosterPresetPanel: React.FC<RosterPresetPanelProps> = ({ career, onUpdateCareer, onNotify }) => {
  const [name, setName] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const presets = (career.rosterPresets ?? []).filter((x) => x.teamId === career.playerTeamId);
  const open = presets.find((x) => x.id === openId);
  const preview = open ? previewRosterPreset(career, open) : null;

  const run = (fn: () => void) => {
    try {
      fn();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '로스터 저장 중 오류가 발생했습니다.');
    }
  };
  const save = (presetName: string) =>
    run(() => {
      onUpdateCareer(saveRosterPreset(career, presetName));
      onNotify(`현재 1군 명단과 타순·투수 보직을 '${presetName.trim()}'에 저장했습니다.`);
      setName('');
    });

  return (
    <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold">
          <Save className="w-4 h-4 team-accent-text" />
          <span>
            로스터 저장 ({presets.length}/{MAX_ROSTER_PRESETS})
          </span>
        </div>
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            save(name);
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            aria-label="저장할 로스터 이름"
            placeholder="예: 주전 휴식용"
            className="w-36 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="px-3 py-1.5 rounded team-accent-btn font-bold disabled:opacity-45 disabled:cursor-not-allowed"
          >
            현재 로스터 저장
          </button>
        </form>
      </div>

      {presets.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400">
          지금의 1군·2군 명단, 타순, 선발·불펜 보직을 이름을 붙여 저장해 두고 한 번에 불러올 수 있습니다.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === openId}
              onClick={() => setOpenId(x.id === openId ? null : x.id)}
              className={`px-2.5 py-1.5 rounded border font-bold ${
                x.id === openId
                  ? 'team-accent-btn border-transparent'
                  : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {x.name} <span className="font-normal opacity-75">{x.savedDate}</span>
            </button>
          ))}
        </div>
      )}

      {open && preview && (
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1.5">
          <div>
            <strong>콜업</strong> {preview.callUps.length ? preview.callUps.map((p) => p.name).join(', ') : '없음'}
          </div>
          <div>
            <strong>2군행</strong> {preview.demotions.length ? preview.demotions.map((p) => p.name).join(', ') : '없음'}
          </div>
          {preview.missing.length > 0 && (
            <div className="text-amber-700 dark:text-amber-300">
              <strong>불러올 수 없는 선수</strong>{' '}
              {preview.missing.map((m) => `${m.name}(${m.reason})`).join(', ')} — 빈자리는 현재 1군 선수로 채웁니다.
            </div>
          )}
          {preview.demotions.length > 0 && (
            <div className="text-slate-500 dark:text-slate-400">
              2군으로 내려가는 선수는 직접 강등할 때와 똑같이 불만이 오릅니다.
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                run(() => {
                  const r = applyRosterPreset(career, open.id);
                  onUpdateCareer(r.nextCareer, r.backupSnapshot);
                  onNotify(
                    `'${open.name}' 로스터를 적용했습니다. (콜업 ${r.preview.callUps.length}명 · 2군행 ${r.preview.demotions.length}명)`
                  );
                  setOpenId(null);
                })
              }
              className="px-3 py-1.5 rounded team-accent-btn font-bold"
            >
              이 로스터 불러오기
            </button>
            <button
              type="button"
              onClick={() => save(open.name)}
              className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold"
            >
              현재 로스터로 덮어쓰기
            </button>
            <button
              type="button"
              onClick={() =>
                run(() => {
                  onUpdateCareer(deleteRosterPreset(career, open.id));
                  onNotify(`'${open.name}' 로스터를 삭제했습니다.`);
                  setOpenId(null);
                })
              }
              className="px-3 py-1.5 rounded border border-red-400/60 text-red-600 dark:text-red-400 font-semibold"
            >
              삭제
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
