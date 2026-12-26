import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, FastForward, Loader2, ShieldAlert, X } from 'lucide-react';
import {
  advanceCalendarOneStep,
  buildMonthCalendarCells,
  CalendarAdvanceOptions,
  CalendarDayCell,
  CalendarStopReason,
  getCalendarAdvanceWindow,
  getTeamShortName,
} from '../engine/calendarAdvanceEngine';
import { getCurrentCareerDate } from '../engine/salaryCapEngine';
import { CareerSave } from '../types/kbo';
import { AnnualKboCalendarView } from './AnnualKboCalendarView';
import { TeamLogo } from './TeamLogo';

interface CalendarHubViewProps {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotify?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const STOP_LABELS: Record<CalendarStopReason | 'CANCELLED', string> = {
  TARGET_REACHED: '목표 날짜 도착',
  PHASE_CHANGED: '단계 전환',
  DRAFT_OPENED: '신인 드래프트 개막',
  MY_INJURY: '우리 구단 부상 발생',
  TRADE_OFFER: '트레이드 제안 도착',
  FA_APPROVAL: 'FA 계약 승인 대기',
  FA_PROTECTION: 'FA 보호명단 제출 필요',
  POSTING_DECISION: '포스팅 확인 필요',
  NO_PROGRESS: '진행 불가',
  ERROR: '오류로 중단',
  CANCELLED: '사용자 중단',
};

function formatKoreanDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}년 ${m}월 ${d}일 (${wd})`;
}

interface RunState {
  phase: 'confirm' | 'running' | 'done';
  targetDate: string;
  startDate: string;
  currentDate: string;
  gamesDone: number;
  myW: number;
  myL: number;
  myD: number;
  stopReason: CalendarStopReason | 'CANCELLED' | null;
  stopMessage: string | null;
  events: string[];
}

export const CalendarHubView: React.FC<CalendarHubViewProps> = ({ career, onUpdateCareer, onNotify }) => {
  const todayIso = getCurrentCareerDate(career).isoDate;
  const [viewYear, setViewYear] = useState(() => Number(todayIso.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(todayIso.slice(5, 7)));
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [options, setOptions] = useState<Required<CalendarAdvanceOptions>>({
    stopOnMyInjury: true,
    stopOnTradeOffer: true,
  });
  const [run, setRun] = useState<RunState | null>(null);
  const cancelRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelRef.current = true;
    };
  }, []);

  const advanceWindow = useMemo(() => getCalendarAdvanceWindow(career), [career]);
  const cells = useMemo(() => buildMonthCalendarCells(career, viewYear, viewMonth), [career, viewYear, viewMonth]);
  const selectedCell: CalendarDayCell | undefined = useMemo(() => {
    const inGrid = cells.find((c) => c.iso === selectedIso);
    if (inGrid) return inGrid;
    const [y, m] = selectedIso.split('-').map(Number);
    return buildMonthCalendarCells(career, y, m).find((c) => c.iso === selectedIso);
  }, [cells, career, selectedIso]);

  const canAdvanceTo = (iso: string): boolean =>
    advanceWindow.mode !== 'BLOCKED' &&
    Boolean(advanceWindow.maxTargetDate) &&
    iso > advanceWindow.currentDate &&
    iso <= (advanceWindow.maxTargetDate as string);

  const countMyGamesBefore = (targetIso: string): number => {
    if (advanceWindow.mode !== 'SEASON') return 0;
    let n = 0;
    for (let i = career.currentSeriesIndex; i < career.schedule.length; i++) {
      const s = career.schedule[i];
      const mine = s.matchups.some((m) => m.away === career.playerTeamId || m.home === career.playerTeamId);
      const start = i === career.currentSeriesIndex ? s.completedRounds : 0;
      for (let k = start; k < s.dates.length; k++) {
        if (s.dates[k] >= targetIso) return n;
        if (mine) n += 1;
      }
    }
    return n;
  };

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  };

  const goToday = () => {
    setViewYear(Number(todayIso.slice(0, 4)));
    setViewMonth(Number(todayIso.slice(5, 7)));
    setSelectedIso(todayIso);
  };

  const openConfirm = (targetIso: string) => {
    if (!canAdvanceTo(targetIso)) return;
    cancelRef.current = false;
    setRun({
      phase: 'confirm',
      targetDate: targetIso,
      startDate: advanceWindow.currentDate,
      currentDate: advanceWindow.currentDate,
      gamesDone: 0,
      myW: 0,
      myL: 0,
      myD: 0,
      stopReason: null,
      stopMessage: null,
      events: [],
    });
  };

  const startAdvance = async () => {
    if (!run) return;
    const startCareer = career;
    const targetDate = run.targetDate;
    const ledgerStart = startCareer.gamesLedger.length;
    const startGames = startCareer.gamesPlayed;
    const runOptions = options;
    cancelRef.current = false;
    setRun((r) => (r ? { ...r, phase: 'running' } : r));

    let cur = startCareer;
    let stopReason: RunState['stopReason'] = null;
    let stopMessage: string | null = null;
    const events: string[] = [];

    for (let guard = 0; guard < 500; guard++) {
      // 단계 사이마다 브라우저에 그릴 시간을 주어 진행률 표시와 취소 버튼이 동작하도록 함
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (cancelRef.current) {
        stopReason = 'CANCELLED';
        stopMessage = '사용자가 진행을 멈췄습니다. 여기까지의 결과가 반영됩니다.';
        break;
      }
      const res = advanceCalendarOneStep(cur, targetDate, runOptions);
      cur = res.nextCareer;
      events.push(...res.events);

      const added = cur.gamesLedger.slice(ledgerStart).filter(
        (g) => g.awayTeam === cur.playerTeamId || g.homeTeam === cur.playerTeamId
      );
      const myW = added.filter((g) => !g.isDraw && g.winner === cur.playerTeamId).length;
      const myD = added.filter((g) => g.isDraw).length;
      if (mountedRef.current) {
        setRun((r) =>
          r
            ? {
                ...r,
                currentDate: getCurrentCareerDate(cur).isoDate,
                gamesDone: Math.max(0, cur.gamesPlayed - startGames),
                myW,
                myD,
                myL: added.length - myW - myD,
              }
            : r
        );
      }
      if (res.finished) {
        stopReason = res.stopReason;
        stopMessage = res.stopMessage;
        break;
      }
    }

    if (cur !== startCareer) {
      // 진행 결과는 한 번만 반영 (되돌리기용 백업 = 진행 전 상태)
      onUpdateCareer(cur, startCareer);
    }
    const finalDate = getCurrentCareerDate(cur).isoDate;
    if (mountedRef.current) {
      setRun((r) =>
        r
          ? { ...r, phase: 'done', currentDate: finalDate, stopReason, stopMessage, events: events.slice(-8) }
          : r
      );
      setSelectedIso(finalDate);
      setViewYear(Number(finalDate.slice(0, 4)));
      setViewMonth(Number(finalDate.slice(5, 7)));
    }
    onNotify?.(
      stopReason === 'TARGET_REACHED'
        ? `${formatKoreanDate(finalDate)}까지 진행했습니다.`
        : `${formatKoreanDate(finalDate)}에서 멈췄습니다. (${STOP_LABELS[stopReason ?? 'NO_PROGRESS']})`,
      stopReason === 'ERROR' ? 'error' : stopReason === 'TARGET_REACHED' ? 'success' : 'info'
    );
  };

  const selectedCanAdvance = selectedCell ? canAdvanceTo(selectedCell.iso) : false;
  const myTeam = career.playerTeamId;

  return (
    <div className="space-y-4">
      {/* 상단: 현재 날짜 + 진행 가능 범위 */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {advanceWindow.mode === 'SEASON' ? '다음 경기일' : '현재 게임 날짜'}
          </div>
          <div className="text-lg sm:text-xl font-black font-mono-stats text-slate-900 dark:text-white">
            {formatKoreanDate(todayIso)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{advanceWindow.note}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={options.stopOnMyInjury}
              onChange={(e) => setOptions((o) => ({ ...o, stopOnMyInjury: e.target.checked }))}
            />
            <span>우리 구단 부상 시 멈춤</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={options.stopOnTradeOffer}
              onChange={(e) => setOptions((o) => ({ ...o, stopOnTradeOffer: e.target.checked }))}
            />
            <span>트레이드 제안 시 멈춤</span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-4">
        {/* 월간 달력 */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-2 sm:p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="이전 달"
              className="w-9 h-9 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-orange-500" />
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {viewYear}년 {viewMonth}월
              </h3>
              <button
                type="button"
                onClick={goToday}
                className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                오늘
              </button>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="다음 달"
              className="w-9 h-9 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
            {WEEKDAYS.map((w, i) => (
              <div key={w} className={i === 0 ? 'text-rose-500' : i === 6 ? 'text-sky-500' : ''}>
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
            {cells.map((c, idx) => {
              const isSelected = c.iso === selectedIso;
              const weekday = idx % 7;
              const hasMajor = c.events.some((e) => e.isMajorDeadline && e.date === c.iso);
              const eventStart = c.events.find((e) => e.date === c.iso);
              return (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => setSelectedIso(c.iso)}
                  className={`relative min-h-[56px] sm:min-h-[78px] rounded-md border p-0.5 sm:p-1 text-left flex flex-col gap-0.5 cursor-pointer transition-colors ${
                    c.inMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-950 opacity-50'
                  } ${
                    isSelected
                      ? 'border-orange-500 ring-2 ring-orange-500/40'
                      : c.isToday
                        ? 'border-orange-400'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] sm:text-xs font-bold font-mono-stats ${
                        c.isToday
                          ? 'px-1 rounded bg-orange-500 text-white'
                          : weekday === 0
                            ? 'text-rose-500'
                            : weekday === 6
                              ? 'text-sky-500'
                              : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {c.day}
                    </span>
                    {hasMajor && <ShieldAlert className="w-3 h-3 text-rose-500 shrink-0" />}
                  </div>
                  {c.results.map((r, i) => (
                    <div
                      key={`r${i}`}
                      className={`text-[9px] sm:text-[10px] font-bold leading-tight rounded px-0.5 truncate ${
                        r.outcome === 'W'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : r.outcome === 'L'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="hidden sm:inline">{r.isHome ? 'vs ' : '@ '}{getTeamShortName(r.opponent)} </span>
                      {r.outcome === 'W' ? '승' : r.outcome === 'L' ? '패' : '무'} {r.myRuns}-{r.oppRuns}
                    </div>
                  ))}
                  {c.scheduledGames.map((s, i) => (
                    <div
                      key={`s${i}`}
                      className="text-[9px] sm:text-[10px] font-semibold leading-tight text-slate-600 dark:text-slate-300 truncate"
                    >
                      {s.isHome ? 'vs' : '@'} {getTeamShortName(s.opponent)}
                    </div>
                  ))}
                  {eventStart && (
                    <div className="hidden sm:block text-[9px] leading-tight text-indigo-600 dark:text-indigo-300 truncate">
                      {eventStart.title}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-500 dark:text-slate-400">
            <span>vs 홈 · @ 원정</span>
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-rose-500" /> 주요 마감일
            </span>
            <span>날짜를 누르면 상세와 진행 버튼이 나옵니다</span>
          </div>
        </div>

        {/* 선택한 날짜 상세 + 진행 버튼 */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-3 sm:p-4 space-y-3 h-fit">
          {selectedCell ? (
            <>
              <div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">선택한 날짜</div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {formatKoreanDate(selectedCell.iso)}
                </div>
              </div>

              <div className="space-y-1.5">
                {selectedCell.results.map((r, i) => (
                  <div key={`dr${i}`} className="flex items-center gap-2 text-xs">
                    <TeamLogo teamId={r.isHome ? r.opponent : myTeam} size="xs" />
                    <span className="font-bold">
                      {r.isHome ? `${getTeamShortName(r.opponent)} ${r.oppRuns} : ${r.myRuns} ${getTeamShortName(myTeam)}` : `${getTeamShortName(myTeam)} ${r.myRuns} : ${r.oppRuns} ${getTeamShortName(r.opponent)}`}
                    </span>
                    <TeamLogo teamId={r.isHome ? myTeam : r.opponent} size="xs" />
                    <span
                      className={`ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        r.outcome === 'W' ? 'bg-emerald-600 text-white' : r.outcome === 'L' ? 'bg-rose-600 text-white' : 'bg-slate-500 text-white'
                      }`}
                    >
                      {r.isPostseason ? 'PS ' : ''}
                      {r.outcome === 'W' ? '승' : r.outcome === 'L' ? '패' : '무'}
                    </span>
                  </div>
                ))}
                {selectedCell.scheduledGames.map((s, i) => (
                  <div key={`ds${i}`} className="flex items-center gap-2 text-xs">
                    <TeamLogo teamId={s.opponent} size="xs" />
                    <span className="font-bold">
                      {s.isHome ? `vs ${getTeamShortName(s.opponent)} (홈)` : `@ ${getTeamShortName(s.opponent)} (원정)`}
                    </span>
                    <span className="ml-auto text-[10px] text-slate-500">예정</span>
                  </div>
                ))}
                {selectedCell.results.length === 0 && selectedCell.scheduledGames.length === 0 && (
                  <div className="text-xs text-slate-500 dark:text-slate-400">우리 구단 경기 없음</div>
                )}
              </div>

              {selectedCell.events.length > 0 && (
                <div className="space-y-1 border-t border-slate-200 dark:border-slate-800 pt-2">
                  {selectedCell.events.map((ev) => (
                    <div key={ev.id} className="text-[11px]">
                      <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        {ev.isMajorDeadline && <ShieldAlert className="w-3 h-3 text-rose-500 shrink-0" />}
                        {ev.title}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{ev.description}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                {selectedCanAdvance ? (
                  <button
                    type="button"
                    onClick={() => openConfirm(selectedCell.iso)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-md text-sm font-bold team-accent-btn cursor-pointer"
                  >
                    <FastForward className="w-4 h-4" />
                    <span>이 날짜까지 진행</span>
                  </button>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedCell.iso <= advanceWindow.currentDate
                      ? '이미 지난 날짜이거나 오늘입니다.'
                      : advanceWindow.mode === 'BLOCKED'
                        ? advanceWindow.note
                        : `진행 가능한 마지막 날짜는 ${advanceWindow.maxTargetDate ? formatKoreanDate(advanceWindow.maxTargetDate) : '-'}입니다.`}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">날짜를 선택해 주세요.</div>
          )}
        </div>
      </div>

      {/* 기존 연간 KBO 캘린더 · 공식 일정 (순위·일정 탭에서 이전) */}
      <AnnualKboCalendarView career={career} onUpdateCareer={onUpdateCareer} onNotify={onNotify} />

      {run &&
        createPortal(
          <div className="ui-popup fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3 mobile-safe-bottom">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold flex items-center gap-1.5">
                  <FastForward className="w-4 h-4 text-orange-500" />
                  {run.phase === 'confirm' ? '날짜 진행 확인' : run.phase === 'running' ? '날짜 진행 중…' : '날짜 진행 결과'}
                </h3>
                {run.phase !== 'running' && (
                  <button
                    type="button"
                    onClick={() => setRun(null)}
                    aria-label="닫기"
                    className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {run.phase === 'confirm' && (
                <>
                  <div className="text-sm">
                    <strong>{formatKoreanDate(run.startDate)}</strong> → <strong>{formatKoreanDate(run.targetDate)}</strong>
                  </div>
                  {advanceWindow.mode === 'SEASON' ? (
                    <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
                      <li>
                        선택한 날짜의 <strong>경기 직전</strong>까지 리그 전체 경기를 진행합니다. (우리 구단 약{' '}
                        <strong>{countMyGamesBefore(run.targetDate)}경기</strong>)
                      </li>
                      <li>우리 구단 경기도 현재 라인업·선발 로테이션·불펜으로 자동 진행되며, 경기 전 분석과 실시간 중계는 생략됩니다.</li>
                      <li>드래프트 개막·시즌 종료{options.stopOnMyInjury ? '·우리 구단 부상' : ''}
                        {options.stopOnTradeOffer ? '·트레이드 제안' : ''} 시 자동으로 멈춥니다.</li>
                    </ul>
                  ) : (
                    <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
                      <li>부상 회복, FA 시장(AI 구단 입찰), KBO 일정 알림이 날짜에 맞춰 진행됩니다.</li>
                      <li>우리 구단 FA 계약은 자동 체결되지 않고 승인 대기 시 멈춥니다.</li>
                    </ul>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setRun(null)}
                      className="flex-1 px-3 py-2 rounded-md text-sm font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={() => void startAdvance()}
                      className="flex-1 px-3 py-2 rounded-md text-sm font-bold team-accent-btn cursor-pointer"
                    >
                      진행
                    </button>
                  </div>
                </>
              )}

              {run.phase !== 'confirm' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    {run.phase === 'running' && <Loader2 className="w-4 h-4 animate-spin text-orange-500" />}
                    <span>
                      현재 <strong>{formatKoreanDate(run.currentDate)}</strong>
                    </span>
                  </div>
                  {advanceWindow.mode === 'SEASON' || run.gamesDone > 0 ? (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      진행 경기일 {run.gamesDone}일 · 우리 구단 {run.myW}승 {run.myL}패{run.myD > 0 ? ` ${run.myD}무` : ''}
                    </div>
                  ) : null}
                  {run.phase === 'running' && (
                    <button
                      type="button"
                      onClick={() => {
                        cancelRef.current = true;
                      }}
                      className="w-full px-3 py-2 rounded-md text-sm font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      여기서 멈추기
                    </button>
                  )}
                  {run.phase === 'done' && (
                    <>
                      <div
                        className={`text-xs rounded-md px-2 py-1.5 ${
                          run.stopReason === 'TARGET_REACHED'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : run.stopReason === 'ERROR'
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <strong>{STOP_LABELS[run.stopReason ?? 'NO_PROGRESS']}</strong>
                        {run.stopMessage ? ` · ${run.stopMessage}` : ''}
                      </div>
                      {run.events.length > 0 && (
                        <ul className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 max-h-32 overflow-y-auto">
                          {run.events.map((e, i) => (
                            <li key={i}>· {e}</li>
                          ))}
                        </ul>
                      )}
                      <button
                        type="button"
                        onClick={() => setRun(null)}
                        className="w-full px-3 py-2 rounded-md text-sm font-bold team-accent-btn cursor-pointer"
                      >
                        확인
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
