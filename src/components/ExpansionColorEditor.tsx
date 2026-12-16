import React, { useEffect, useState } from 'react';
import { Palette } from 'lucide-react';
import { cloneCareerState } from '../engine/cloneCareerState';
import { getContrastTextHex } from '../utils/expansionClubRegistry';
import type { CareerSave } from '../types/kbo';

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * 에디터: 신생(창단) 구단 팀 컬러 변경 — 화면 색상만 바뀌며 경기·재정 수치에는 영향 없음
 */
export const ExpansionColorEditor: React.FC<{
  career: CareerSave;
  onUpdateCareer?: (next: CareerSave, backup?: CareerSave) => void;
  notify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ career, onUpdateCareer, notify }) => {
  const profile = career.expansion?.profile;
  const [primary, setPrimary] = useState(profile?.primaryColor || '#0EA5E9');
  const [secondary, setSecondary] = useState(profile?.secondaryColor || '#0F172A');
  const [accent, setAccent] = useState(profile?.accentColor || '#F59E0B');

  useEffect(() => {
    setPrimary(profile?.primaryColor || '#0EA5E9');
    setSecondary(profile?.secondaryColor || '#0F172A');
    setAccent(profile?.accentColor || '#F59E0B');
  }, [profile?.primaryColor, profile?.secondaryColor, profile?.accentColor]);

  if (!profile) return null;

  const valid = HEX.test(primary) && HEX.test(secondary) && HEX.test(accent);
  const changed =
    primary !== profile.primaryColor || secondary !== profile.secondaryColor || accent !== profile.accentColor;

  const apply = () => {
    if (!valid || !onUpdateCareer) return;
    const next = cloneCareerState(career);
    if (!next.expansion?.profile) return;
    next.expansion.profile = { ...next.expansion.profile, primaryColor: primary, secondaryColor: secondary, accentColor: accent };
    next.updatedAt = new Date().toISOString();
    onUpdateCareer(next, career);
    notify(`${profile.name} 팀 컬러를 변경했습니다. 버튼·배너·유니폼 색에 바로 반영됩니다.`, 'success');
  };

  const field = (label: string, value: string, set: (v: string) => void, hint: string) => (
    <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
      <input type="color" value={HEX.test(value) ? value : '#000000'} onChange={(e) => set(e.target.value)} className="w-9 h-9 rounded cursor-pointer bg-transparent" />
      <div className="min-w-0 flex-1">
        <div className="font-bold">{label}</div>
        <input
          value={value}
          onChange={(e) => set(e.target.value.trim())}
          className="w-24 mt-0.5 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats text-[11px]"
        />
        <div className="text-[10px] text-slate-500">{hint}</div>
      </div>
    </label>
  );

  return (
    <div className="gm-card p-5 space-y-3 text-xs" data-testid="expansion-color-editor">
      <div className="flex items-center gap-2">
        <Palette className="w-4 h-4 team-accent-text" />
        <h3 className="text-sm font-black">{profile.name} 팀 컬러 변경</h3>
      </div>
      <p className="text-[11px] text-slate-500">
        창단 때 정한 색을 바꿉니다. 버튼·배너·선수 실루엣 유니폼 색만 바뀌며 경기·재정 수치에는 영향이 없습니다. 버튼 글자색은 잘 보이는 쪽으로 자동 선택됩니다.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {field('메인 컬러', primary, setPrimary, '버튼·강조색')}
        {field('보조 컬러', secondary, setSecondary, '배너 끝·모자')}
        {field('포인트 컬러', accent, setAccent, '로고·포인트')}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-slate-500">미리보기</span>
        {HEX.test(primary) && (
          <span className="px-3.5 py-1.5 rounded font-bold" style={{ background: primary, color: getContrastTextHex(primary) }}>
            다음 3연전 진행
          </span>
        )}
        {HEX.test(primary) && HEX.test(secondary) && (
          <span className="px-3.5 py-1.5 rounded font-bold text-white" style={{ background: `linear-gradient(120deg, ${primary}, ${secondary})` }}>
            {profile.shortName || profile.name}
          </span>
        )}
        <button
          type="button"
          disabled={!valid || !changed}
          onClick={apply}
          className="ml-auto px-3 py-1.5 rounded-lg team-accent-bg font-black disabled:opacity-40"
        >
          팀 컬러 적용
        </button>
      </div>
      {!valid && <div className="text-rose-600 dark:text-rose-400 font-semibold">색상은 #RRGGBB 형식으로 입력해 주세요.</div>}
    </div>
  );
};

export default ExpansionColorEditor;
