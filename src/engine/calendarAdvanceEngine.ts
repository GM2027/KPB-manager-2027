/**
 * 캘린더 '지정일까지 진행' 엔진 + 월간 달력 데이터.
 *
 * - 정규시즌: 기존 simulateNextRegularGame(리그 전체 하루치 1라운드)을 그대로 반복 호출하므로
 *   경기 결과·성장·부상·재정 등 밸런스는 1경기 진행 버튼과 동일하다.
 * - 비시즌: 기존 advanceGameDateByDays(최대 14일)를 반복 호출한다.
 * - 사용자 승인(버튼 + 확인창) 없이 호출되지 않으며, 주요 이벤트가 생기면 스스로 멈춘다.
 *
 * calendarEngine ↔ transactions ↔ simulator 순환 참조를 피하기 위해 별도 파일로 분리했다.
 */
import { KBO_TEAMS } from '../data/kboTeams';
import { CareerSave, TeamId } from '../types/kbo';
import {
  AnnualCalendarEvent,
  advanceGameDateByDays,
  getAnnualKboCalendarEvents,
  getRookieDraftScheduleInfo,
} from './calendarEngine';
import { getPendingIncomingTradeOffers } from './incomingTradeEngine';
import { getCurrentCareerDate } from './salaryCapEngine';
import { getPostingStopNotice } from './postingRules';
import { addDaysIso } from './schedule';
import { simulateNextRegularGame } from './simulator';

const ONBOARDING_PHASES = new Set([
  'INTRO',
  'STAFF',
  'ROSTER_ANALYSIS',
  'REINFORCEMENT',
  'SPECIAL_DRAFT',
  'OPENING_ROSTER',
  'EXPANSION_SETUP',
]);

function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromMs = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export type CalendarAdvanceMode = 'SEASON' | 'NON_SEASON' | 'BLOCKED';

export interface CalendarAdvanceWindow {
  mode: CalendarAdvanceMode;
  /** 현재 게임 날짜 (정규시즌은 '다음 경기일') */
  currentDate: string;
  /** 진행 목표로 고를 수 있는 가장 늦은 날짜 (포함) */
  maxTargetDate: string | null;
  /** 진행이 막혔거나 상한이 걸린 이유 */
  note: string;
}

function getOpeningDate(career: CareerSave): string {
  return career.schedule?.[0]?.dates?.[0] ?? `${career.season}-03-28`;
}

function getLastRegularDate(career: CareerSave): string | null {
  for (let i = career.schedule.length - 1; i >= 0; i--) {
    const dates = career.schedule[i]?.dates ?? [];
    if (dates.length > 0) return dates[dates.length - 1];
  }
  return null;
}

/**
 * 현재 단계에서 캘린더로 날짜를 넘길 수 있는지와 그 상한을 계산한다.
 * - 정규시즌: 마지막 정규시즌 경기일 다음 날까지 (= 남은 정규시즌 전체)
 * - 연도 전환 전 오프시즌: 12월 31일까지 (새해 전환은 오프시즌 단장실 승인 필요)
 * - 연도 전환 후 오프시즌·개막 준비 단계: 개막일 전날까지 (개막은 단장 승인 필요)
 * - 포스트시즌: 기존 포스트시즌 진행 버튼으로만 진행
 */
export function getCalendarAdvanceWindow(career: CareerSave): CalendarAdvanceWindow {
  const currentDate = getCurrentCareerDate(career).isoDate;

  if (career.phase === 'POSTSEASON') {
    return {
      mode: 'BLOCKED',
      currentDate,
      maxTargetDate: null,
      note: '포스트시즌은 포스트시즌 중계실의 경기 진행 버튼으로 1경기씩 진행합니다.',
    };
  }

  if (career.phase === 'REGULAR_SEASON') {
    if (career.pendingAwardsCeremonySeason === career.season) {
      return {
        mode: 'BLOCKED',
        currentDate,
        maxTargetDate: null,
        note: '시즌 시상식 확인을 먼저 완료해야 합니다.',
      };
    }
    const lastDate = getLastRegularDate(career);
    if (!lastDate || career.currentSeriesIndex >= career.schedule.length) {
      return {
        mode: 'BLOCKED',
        currentDate,
        maxTargetDate: null,
        note: '남은 정규시즌 경기가 없습니다.',
      };
    }
    return {
      mode: 'SEASON',
      currentDate,
      maxTargetDate: addDaysIso(lastDate, 1),
      note: '선택한 날짜의 경기 직전까지 리그 전체 경기를 진행합니다.',
    };
  }

  const opening = getOpeningDate(career);
  const isRolledOverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  if (career.phase === 'OFFSEASON' && !isRolledOverOffseason) {
    const yearEnd = `${career.season}-12-31`;
    return {
      mode: currentDate < yearEnd ? 'NON_SEASON' : 'BLOCKED',
      currentDate,
      maxTargetDate: currentDate < yearEnd ? yearEnd : null,
      note:
        currentDate < yearEnd
          ? '12월 31일까지 진행할 수 있습니다. 새해 전환은 오프시즌 단장실에서 승인해야 합니다.'
          : '12월 31일입니다. 새 시즌 전환은 오프시즌 단장실에서 승인해 주세요.',
    };
  }

  if (isRolledOverOffseason || ONBOARDING_PHASES.has(career.phase)) {
    const dayBeforeOpening = addDaysIso(opening, -1);
    const canMove = currentDate < dayBeforeOpening;
    return {
      mode: canMove ? 'NON_SEASON' : 'BLOCKED',
      currentDate,
      maxTargetDate: canMove ? dayBeforeOpening : null,
      note: canMove
        ? '개막일 전날까지 진행할 수 있습니다. 개막은 단장 승인 후 진행됩니다.'
        : '개막 직전입니다. 개막 승인 절차를 먼저 진행해 주세요.',
    };
  }

  return { mode: 'BLOCKED', currentDate, maxTargetDate: null, note: '현재 단계에서는 날짜를 진행할 수 없습니다.' };
}

export type CalendarStopReason =
  | 'TARGET_REACHED'
  | 'PHASE_CHANGED'
  | 'DRAFT_OPENED'
  | 'MY_INJURY'
  | 'TRADE_OFFER'
  | 'FA_APPROVAL'
  | 'FA_PROTECTION'
  | 'POSTING_DECISION'
  | 'NO_PROGRESS'
  | 'ERROR';

export interface CalendarAdvanceOptions {
  /** 우리 구단 선수 부상 발생 시 멈춤 (기본 true) */
  stopOnMyInjury?: boolean;
  /** 새 트레이드 제안 수신 시 멈춤 (기본 true) */
  stopOnTradeOffer?: boolean;
}

export interface CalendarAdvanceStepResult {
  nextCareer: CareerSave;
  /** 더 진행하면 안 되는지 (목표 도달 또는 중단 조건 발생) */
  finished: boolean;
  stopReason: CalendarStopReason | null;
  stopMessage: string | null;
  events: string[];
}

function pendingOfferIds(career: CareerSave): Set<string> {
  try {
    return new Set(getPendingIncomingTradeOffers(career).map((o) => o.id));
  } catch {
    return new Set();
  }
}

/**
 * 목표 날짜를 향해 한 단계(정규시즌 1경기일 / 비시즌 최대 14일)만 진행한다.
 * 원본 career는 변경하지 않는다.
 */
export function advanceCalendarOneStep(
  career: CareerSave,
  targetDate: string,
  options: CalendarAdvanceOptions = {}
): CalendarAdvanceStepResult {
  const stopOnMyInjury = options.stopOnMyInjury ?? true;
  const stopOnTradeOffer = options.stopOnTradeOffer ?? true;
  const window = getCalendarAdvanceWindow(career);
  const done = (
    nextCareer: CareerSave,
    stopReason: CalendarStopReason | null,
    stopMessage: string | null,
    events: string[] = [],
    finished = true
  ): CalendarAdvanceStepResult => ({ nextCareer, finished, stopReason, stopMessage, events });

  if (window.mode === 'BLOCKED' || !window.maxTargetDate) {
    return done(career, 'PHASE_CHANGED', window.note);
  }
  const target = targetDate > window.maxTargetDate ? window.maxTargetDate : targetDate;
  if (window.currentDate >= target) {
    return done(career, 'TARGET_REACHED', null);
  }

  const prevOffers = stopOnTradeOffer ? pendingOfferIds(career) : new Set<string>();
  const findNewOffer = (next: CareerSave) => {
    if (!stopOnTradeOffer) return null;
    try {
      return getPendingIncomingTradeOffers(next).find((o) => !prevOffers.has(o.id)) ?? null;
    } catch {
      return null;
    }
  };

  if (window.mode === 'SEASON') {
    const wasDraftLocked = getRookieDraftScheduleInfo(career).isLockedBeforeDate;
    const prevInjuryIds = new Set((career.injuryLogs ?? []).map((l) => l.id));
    let next: CareerSave;
    try {
      next = simulateNextRegularGame(career).nextCareer;
    } catch (err) {
      return done(career, 'ERROR', err instanceof Error ? err.message : '경기 진행 중 오류가 발생했습니다.');
    }
    const events: string[] = [];

    if (next.phase !== 'REGULAR_SEASON' || next.currentSeriesIndex >= next.schedule.length) {
      return done(next, 'PHASE_CHANGED', '정규시즌 일정이 모두 끝났습니다.', events);
    }
    if (wasDraftLocked && getRookieDraftScheduleInfo(next).isOpen) {
      return done(next, 'DRAFT_OPENED', '신인 드래프트가 개막해 진행을 멈췄습니다.', events);
    }
    if (stopOnMyInjury) {
      const myNewInjuries = (next.injuryLogs ?? []).filter(
        (l) => !prevInjuryIds.has(l.id) && l.teamId === next.playerTeamId
      );
      if (myNewInjuries.length > 0) {
        const names = myNewInjuries.map((l) => `${l.playerName}(${l.days}일)`).join(', ');
        return done(next, 'MY_INJURY', `우리 구단 부상 발생: ${names}`, events);
      }
    }
    const newOffer = findNewOffer(next);
    if (newOffer) {
      return done(next, 'TRADE_OFFER', '새 트레이드 제안이 도착해 진행을 멈췄습니다.', events);
    }
    const nowDate = getCurrentCareerDate(next).isoDate;
    if (nowDate >= target) {
      return done(next, 'TARGET_REACHED', null, events);
    }
    return done(next, null, null, events, false);
  }

  // 비시즌: 기존 일수 진행 함수를 최대 14일 단위로 사용
  const days = Math.max(1, Math.min(14, diffIsoDays(window.currentDate, target)));
  const prevProtection = career.pendingFaProtection ?? null;
  const { nextCareer: next, eventsTriggered } = advanceGameDateByDays(career, days);
  const nowDate = getCurrentCareerDate(next).isoDate;
  if (nowDate <= window.currentDate) {
    return done(next, 'NO_PROGRESS', '더 이상 날짜를 진행할 수 없습니다.', eventsTriggered);
  }
  const approvalNote = eventsTriggered.find((e) => e.includes('최종 승인 대기'));
  if (approvalNote) {
    return done(next, 'FA_APPROVAL', approvalNote, eventsTriggered);
  }
  if (!prevProtection && next.pendingFaProtection) {
    return done(next, 'FA_PROTECTION', 'FA 보상 보호명단 제출이 필요합니다.', eventsTriggered);
  }
  const postingNote = eventsTriggered.find((e) => e.startsWith('[포스팅]'));
  if (postingNote) {
    return done(next, 'POSTING_DECISION', postingNote, eventsTriggered);
  }
  const pendingPosting = getPostingStopNotice(next, nowDate);
  if (pendingPosting) {
    return done(next, 'POSTING_DECISION', pendingPosting, eventsTriggered);
  }
  if (findNewOffer(next)) {
    return done(next, 'TRADE_OFFER', '새 트레이드 제안이 도착해 진행을 멈췄습니다.', eventsTriggered);
  }
  if (nowDate >= target) {
    return done(next, 'TARGET_REACHED', null, eventsTriggered);
  }
  return done(next, null, null, eventsTriggered, false);
}

/** 테스트·도구용 동기 루프 (UI는 단계별로 비동기 실행해 진행률과 취소를 제공) */
export function advanceCalendarToDate(
  career: CareerSave,
  targetDate: string,
  options: CalendarAdvanceOptions & { maxSteps?: number } = {}
): CalendarAdvanceStepResult & { steps: number } {
  const maxSteps = options.maxSteps ?? 400;
  let cur = career;
  const events: string[] = [];
  for (let steps = 1; steps <= maxSteps; steps++) {
    const res = advanceCalendarOneStep(cur, targetDate, options);
    cur = res.nextCareer;
    events.push(...res.events);
    if (res.finished) return { ...res, events, steps };
  }
  return {
    nextCareer: cur,
    finished: true,
    stopReason: 'NO_PROGRESS',
    stopMessage: '진행 단계 상한에 도달했습니다.',
    events,
    steps: maxSteps,
  };
}

// =============================================================================
// 월간 달력 데이터
// =============================================================================

export interface CalendarGameResult {
  opponent: TeamId;
  isHome: boolean;
  myRuns: number;
  oppRuns: number;
  outcome: 'W' | 'L' | 'D';
  isPostseason: boolean;
}

export interface CalendarDayCell {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  /** 예정된 우리 구단 정규시즌 경기 (아직 치르지 않은 경기 포함) */
  scheduledGames: { opponent: TeamId; isHome: boolean }[];
  /** 이 날짜에 치른 우리 구단 경기 결과 */
  results: CalendarGameResult[];
  /** 이 날짜에 시작하거나 진행 중인 KBO 일정 */
  events: AnnualCalendarEvent[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * 일요일 시작 6주(42칸) 월간 달력. month는 1~12.
 */
export function buildMonthCalendarCells(career: CareerSave, year: number, month: number): CalendarDayCell[] {
  const teamId = career.playerTeamId;
  const today = getCurrentCareerDate(career).isoDate;

  const scheduledByDate = new Map<string, { opponent: TeamId; isHome: boolean }[]>();
  for (const series of career.schedule ?? []) {
    const mine = series.matchups.find((m) => m.away === teamId || m.home === teamId);
    if (!mine) continue;
    const isHome = mine.home === teamId;
    const opponent = isHome ? mine.away : mine.home;
    for (const d of series.dates ?? []) {
      const list = scheduledByDate.get(d) ?? [];
      // 더블헤더처럼 같은 날짜가 반복되면 경기 수만큼 표시
      list.push({ opponent, isHome });
      scheduledByDate.set(d, list);
    }
  }

  const resultsByDate = new Map<string, CalendarGameResult[]>();
  for (const g of career.gamesLedger ?? []) {
    if (g.awayTeam !== teamId && g.homeTeam !== teamId) continue;
    const isHome = g.homeTeam === teamId;
    const myRuns = isHome ? g.homeRuns : g.awayRuns;
    const oppRuns = isHome ? g.awayRuns : g.homeRuns;
    const outcome: 'W' | 'L' | 'D' = g.isDraw ? 'D' : g.winner === teamId ? 'W' : 'L';
    const list = resultsByDate.get(g.date) ?? [];
    list.push({
      opponent: isHome ? g.awayTeam : g.homeTeam,
      isHome,
      myRuns,
      oppRuns,
      outcome,
      isPostseason: Boolean(g.isPostseason),
    });
    resultsByDate.set(g.date, list);
  }

  const events = getAnnualKboCalendarEvents(career);

  const first = new Date(Date.UTC(year, month - 1, 1));
  const startOffset = first.getUTCDay();
  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(Date.UTC(year, month - 1, 1 - startOffset + i));
    const iso = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
    const results = resultsByDate.get(iso) ?? [];
    cells.push({
      iso,
      day: dt.getUTCDate(),
      inMonth: dt.getUTCMonth() === month - 1,
      isToday: iso === today,
      isPast: iso < today,
      scheduledGames: results.length > 0 ? [] : scheduledByDate.get(iso) ?? [],
      results,
      events: events.filter((ev) => ev.date <= iso && iso <= (ev.endDate ?? ev.date)),
    });
  }
  return cells;
}

export function getTeamShortName(teamId: TeamId): string {
  const t = KBO_TEAMS[teamId];
  return t?.shortName || t?.name || String(teamId);
}
