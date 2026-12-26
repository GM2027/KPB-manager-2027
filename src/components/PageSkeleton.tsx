import React from 'react';

/** 화면을 불러오는 동안 보이는 뼈대 화면 (제목 · 요약 카드 · 목록 자리) */
export const PageSkeleton: React.FC<{ label: string; full?: boolean; dark?: boolean }> = ({ label, full = false, dark = false }) => (
  <div
    role="status"
    aria-busy="true"
    aria-label={label}
    data-testid="page-skeleton"
    className={`${full ? 'min-h-screen' : ''} ${dark ? 'bg-slate-950 text-slate-300' : full ? 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}
  >
    <div className={`mx-auto max-w-7xl space-y-4 ${full ? 'px-4 sm:px-6 py-6' : 'py-1'}`}>
      <div className="flex items-center gap-3">
        <span className="ui-skeleton w-10 h-10 shrink-0" />
        <span className="ui-skeleton h-5 w-40" />
        <span className="ml-auto text-[13px] font-semibold">{label}</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ui-skeleton h-24" />
        ))}
      </div>
      <div className="space-y-2">
        {[92, 100, 84, 96, 78].map((w) => (
          <div key={w} className="ui-skeleton h-9" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  </div>
);
