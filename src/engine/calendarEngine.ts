import { cloneCareerState } from './cloneCareerState';
import { CareerSave } from '../types/kbo';
import { syncVirtualForeignTeamPortraitsInPlace } from '../data/virtualForeignTeamPortraits';
import { markInjuryDemotedPlayerForRecallInPlace } from './injuryRecallEngine';
import { syncAllAgesToDateInPlace } from './ageEngine';
import { restoreHealedPlayerGameDayActiveInPlace } from './expansionRules';
import { getCareerAllStarScheduleInfo } from './allStarEngine';
import { addDaysIso } from './schedule';
import { processMlbPostingTimelineInPlace } from './postingEngine';
import { clampDateToPostingStop } from './postingRules';
import { SeededRng } from './rng';
import { advanceStadiumSystemOnDateInPlace } from './stadiumManagementEngine';
import { getCurrentCareerDate } from './salaryCapEngine';
import { advanceFaCompetitionRound, syncFaCompetitionMarketInPlace } from './faCompetitionEngine';
import {
  processExpiredFaCompensationDeadlinesInPlace,
  runAiClubsOverseasReturneeMarketInPlace,
  updateMedicalRehabProgress,
} from './deepFranchise';

export interface AnnualCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  month: number;
  title: string;
  description: string;
  ruleTag: '공식 KBO 규정' | '공식 KBO 2027 개정' | '공식 KBO 일정' | '게임 운영 규칙';
  category: 'contract' | 'camp' | 'season' | 'deadline' | 'draft' | 'postseason' | 'fa' | 'awards';
  isMajorDeadline?: boolean;
}

export interface RookieDraftScheduleInfo {
  scheduledDate: string; // YYYY-MM-DD (e.g. '2027-09-15')
  formattedDate: string; // e.g. '2027년 9월 15일'
  dotDate: string; // e.g. '2027.09.15'
  currentDate: string; // YYYY-MM-DD
  draftClassYear: number; // e.g. 2028
  daysRemaining: number; // 0 when date reached
  progressPct: number; // 0..100 from opening day to draft date
  isCompleted: boolean;
  isSpecialOnboardingDraft: boolean;
  isDateReached: boolean;
  isOpen: boolean;
  isLockedBeforeDate: boolean;
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromMs = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * KBO 신인 드래프트 공식 개최일(매년 9월 15일) 기준 개막·잠금 판정
 * - 새 시즌 전환 직후 겨울 오프시즌(1~3월) 및 정규시즌 9월 15일 이전에는 스카우팅·순번 확인만 가능하고 지명(픽 진행) 잠금
 * - 매년 9월 15일 도달(또는 당해 시즌 포스트시즌·시즌 종료 오프시즌 미완료 분) 시 자동 개방
 */
export function getRookieDraftScheduleInfo(career: CareerSave): RookieDraftScheduleInfo {
  const season = career.season;
  const scheduledDate = `${season}-09-15`;
  const currentDate = getCurrentCareerDate(career).isoDate;
  const draftClassYear = career.draftState?.season ?? career.draftClassYear ?? (season >= 2027 ? season + 1 : season);
  const isCompleted = Boolean(career.draftState?.completed);
  const isSpecialOnboardingDraft =
    career.phase === 'SPECIAL_DRAFT' && !career.draftCompletedSeasons?.includes(season);
  // 새 시즌으로 연도가 넘어온 겨울 오프시즌(1~3월)에는 차기 드래프트가 9월 15일까지 잠금 유지되어야 함
  const isRolledOverPreSeasonOffseason =
    career.phase === 'OFFSEASON' &&
    (career.offseasonRolledOverSeason === season || currentDate < `${season}-04-01`);
  const isDateReached =
    currentDate >= scheduledDate ||
    (!isRolledOverPreSeasonOffseason &&
      (career.phase === 'POSTSEASON' || career.phase === 'OFFSEASON'));
  const daysRemaining = isDateReached ? 0 : Math.max(1, diffIsoDays(currentDate, scheduledDate));

  const openingDate = career.schedule?.[0]?.dates?.[0] ?? `${season}-03-27`;
  const totalSpan = Math.max(1, diffIsoDays(openingDate, scheduledDate));
  const elapsed = Math.max(0, diffIsoDays(openingDate, currentDate));
  const progressPct = isDateReached
    ? 100
    : Math.max(0, Math.min(99, Math.round((elapsed / totalSpan) * 100)));

  const isOpen = !isCompleted && (isSpecialOnboardingDraft || isDateReached);
  const isLockedBeforeDate = !isCompleted && !isOpen;

  return {
    scheduledDate,
    formattedDate: `${season}년 9월 15일`,
    dotDate: `${season}.09.15`,
    currentDate,
    draftClassYear,
    daysRemaining,
    progressPct,
    isCompleted,
    isSpecialOnboardingDraft,
    isDateReached,
    isOpen,
    isLockedBeforeDate,
  };
}

/**
 * 2027 개정 KBO 규정 기준 선수 참가활동기간 판정 (1월 25일 ~ 11월 23일)
 */
export function isWithinKboActivePeriod(isoDate: string): boolean {
  const mmdd = isoDate.slice(5, 10);
  return mmdd >= '01-25' && mmdd <= '11-23';
}

export function getActivePeriodInfo(isoDate: string, season: number): {
  isActive: boolean;
  label: string;
  ruleNote: string;
} {
  const active = isWithinKboActivePeriod(isoDate);
  if (season >= 2027) {
    return {
      isActive: active,
      label: active ? '선수 참가활동기간 (1/25~11/23)' : '비활동기간 (11/24~1/24)',
      ruleNote: active
        ? '공식 KBO 2027 개정 규정: 구단 공식 훈련·캠프·경기 활동 가능 기간'
        : '공식 KBO 2027 개정 규정: 비활동기간 중 구단 공식 합동훈련 및 캠프 소집 제한',
    };
  }
  const active2026 = isoDate.slice(5, 10) >= '02-01' && isoDate.slice(5, 10) <= '11-30';
  return {
    isActive: active2026,
    label: active2026 ? '2026 KBO 활동기간 (2/1~11/30)' : '2026 KBO 비활동기간 (12/1~1/31)',
    ruleNote: active2026
      ? '2026 기존 KBO 참가활동기간 규정 적용'
      : '2026 기존 KBO 비활동기간 규정 적용',
  };
}

/**
 * 실제 KBO 운영 일정 및 2027 개정 규정에 맞춘 연간 캘린더 이벤트 생성
 */
export function getAnnualKboCalendarEvents(career: CareerSave): AnnualCalendarEvent[] {
  const y = career.season;
  const openingDate = career.schedule[0]?.dates?.[0] ?? `${y}-03-27`;
  const allStarInfo = getCareerAllStarScheduleInfo(career);
  const allStarDate = allStarInfo.allStarDate;
  const draftTargetYear = career.draftClassYear ?? (y >= 2027 ? y + 1 : y);

  return [
    {
      id: `${y}-new-year`,
      date: `${y}-01-01`,
      month: 1,
      title: `${y} 시즌 개시 · 연봉 협상 및 선수단 정리`,
      description: '새 시즌 내부 캘린더 전환. 최저연봉(2027~ 3,300만 원) 적용, 연봉 협상 및 보류선수 정리.',
      ruleTag: y >= 2027 ? '공식 KBO 2027 개정' : '공식 KBO 규정',
      category: 'contract',
    },
    {
      id: `${y}-active-start`,
      date: `${y}-01-25`,
      month: 1,
      title: '선수 참가활동기간 개시',
      description: '2027 개정 KBO 규정 적용: 1월 25일부터 11월 23일까지 공식 참가활동기간 시작.',
      ruleTag: '공식 KBO 2027 개정',
      category: 'camp',
      isMajorDeadline: true,
    },
    {
      id: `${y}-spring-camp`,
      date: `${y}-02-01`,
      endDate: `${y}-03-07`,
      month: 2,
      title: '구단 스프링캠프 (1~3월)',
      description: '1차 체력·전술 캠프 및 2차 실전 연습경기 진행. 선수 성장 및 외국인 적응도 초기 점검.',
      ruleTag: '공식 KBO 일정',
      category: 'camp',
    },
    {
      id: `${y}-exhibition`,
      date: `${y}-03-08`,
      endDate: `${y}-03-22`,
      month: 3,
      title: 'KBO 시범경기',
      description: '개막 엔트리 최종 점검 및 신인·외국인 실전 테스트 기간.',
      ruleTag: '공식 KBO 일정',
      category: 'camp',
    },
    {
      id: `${y}-opening-day`,
      date: openingDate,
      month: Number(openingDate.slice(5, 7)),
      title: `${y} KBO 정규시즌 개막 (${career.scheduleSource === 'OFFICIAL' ? '공식 일정' : '예상 일정'})`,
      description:
        career.leagueMode === 'EXPANSION_11'
          ? '11구단 체제 팀당 140경기 · 리그 전체 770경기 · 상대 구단별 14경기(홈7/원정7) 대장정 개막.'
          : '팀당 144경기 · 리그 전체 720경기 · 상대 구단별 16경기(홈8/원정8) 대장정 개막.',
      ruleTag: '공식 KBO 일정',
      category: 'season',
      isMajorDeadline: true,
    },
    {
      id: `${y}-dev-convert`,
      date: `${y}-05-01`,
      month: 5,
      title: '육성선수 정식선수 등록 개시',
      description: '5월 1일부터 육성선수의 1군 등록(정식선수 전환) 가능.',
      ruleTag: '공식 KBO 규정',
      category: 'deadline',
    },
    {
      id: `${y}-childrens-day`,
      date: `${y}-05-05`,
      month: 5,
      title: '어린이날 특별 시리즈',
      description: 'KBO 전통의 어린이날 빅매치 시리즈(관중 및 라이벌 열기 상승).',
      ruleTag: '공식 KBO 일정',
      category: 'season',
    },
    {
      id: `${y}-allstar`,
      date: allStarDate,
      month: 7,
      title: `KBO 올스타전 (${allStarInfo.formattedDate}) 및 휴식기`,
      description: `전반기 종료 · ${allStarInfo.breakStartDate} 홈런더비 / ${allStarInfo.allStarDate} 올스타전 본경기 개최 및 4일간 올스타 브레이크(선수단 피로 회복).`,
      ruleTag: '공식 KBO 일정',
      category: 'season',
    },
    {
      id: `${y}-trade-deadline`,
      date: `${y}-07-31`,
      month: 7,
      title: '트레이드 마감일 (7월 31일)',
      description: '기존 KBO 규정 기준 정규시즌 트레이드 마감. 8월 1일부터 한국시리즈 종료까지 트레이드 금지.',
      ruleTag: '공식 KBO 규정',
      category: 'deadline',
      isMajorDeadline: true,
    },
    {
      id: `${y}-ps-roster-cutoff`,
      date: `${y}-08-15`,
      month: 8,
      title: '외국인·추가등록 포스트시즌 출전 마감',
      description: '8월 15일 이후 교체 영입된 외국인 선수 및 8월 1일 이후 웨이버 이적 선수는 당해 포스트시즌 출전 제한.',
      ruleTag: '공식 KBO 규정',
      category: 'deadline',
      isMajorDeadline: true,
    },
    {
      id: `${y}-rookie-draft`,
      date: `${y}-09-15`,
      month: 9,
      title: `${draftTargetYear} KBO 신인 드래프트`,
      description: `${y}년 9월 실시 공식 신인 드래프트 (11라운드 전면 드래프트 · ${y} 신인 중복 지명 방지).`,
      ruleTag: '공식 KBO 일정',
      category: 'draft',
      isMajorDeadline: true,
    },
    {
      id: `${y}-postseason`,
      date: `${y}-10-05`,
      endDate: `${y}-11-02`,
      month: 10,
      title: 'KBO 포스트시즌 (10~11월)',
      description: '와일드카드 · 준플레이오프 · 플레이오프 · 한국시리즈 4단계 스텝래더.',
      ruleTag: '공식 KBO 일정',
      category: 'postseason',
    },
    {
      id: `${y}-posting-window`,
      date: `${y}-11-01`,
      endDate: `${y}-12-05`,
      month: 11,
      title: '해외 포스팅 신청 기간 (11/1 ~ 12/5)',
      description: '1군 등록 7시즌을 채운 선수의 포스팅 신청·승인 기간. 승인되면 공시 후 30일 동안 해외 구단과 협상합니다.',
      ruleTag: '공식 KBO 규정',
      category: 'contract',
    },
    {
      id: `${y}-fa-open`,
      date: `${y}-11-05`,
      month: 11,
      title: 'FA 시장 개장 (자동 진행 연동)',
      description: '게임 날짜 진행에 따라 AI 9개 구단이 자동 입찰·경쟁·재계약·보상 처리 (사용자 구단은 최종 승인 필수).',
      ruleTag: '공식 KBO 규정',
      category: 'fa',
      isMajorDeadline: true,
    },
    {
      id: `${y}-active-end`,
      date: `${y}-11-23`,
      month: 11,
      title: '선수 참가활동기간 종료',
      description: '2027 개정 KBO 규정 적용: 11월 23일 활동기간 종료 후 비활동기간 돌입.',
      ruleTag: '공식 KBO 2027 개정',
      category: 'deadline',
      isMajorDeadline: true,
    },
    {
      id: `${y}-awards`,
      date: `${y}-11-28`,
      month: 11,
      title: 'KBO 공식 시상식 및 스토브리그 (11~12월)',
      description: 'MVP · 신인왕 · 골든글러브 시상, 프랜차이즈 지수 재평가, 외국인 재계약 및 보류선수 명단 확정.',
      ruleTag: '공식 KBO 일정',
      category: 'awards',
    },
    {
      id: `${y}-year-end`,
      date: `${y}-12-31`,
      month: 12,
      title: `${y + 1}년 1월 1일 시즌 전환 준비`,
      description: '결산 완료 후 단장 승인 시 익년 1월 1일 새 시즌으로 전환 (자동 전환 금지).',
      ruleTag: '게임 운영 규칙',
      category: 'contract',
    },
  ];
}

/**
 * 사용자 명시적 승인(버튼 클릭)으로 게임 내부 날짜를 지정 일수만큼 진행한다.
 * - 사용자 승인 없이 자동 실행되지 않음
 * - 날짜 진행 중 FA 개장 기간(11월~1월 또는 FA 선수 존재 시)이면 별도 FA 버튼 없이도 AI 9개 구단 FA 경쟁 자동 진행
 * - 부상 회복 일수 차감 및 주요 KBO 일정 도달 알림 생성
 */
export function advanceGameDateByDays(
  career: CareerSave,
  days: number
): { nextCareer: CareerSave; eventsTriggered: string[] } {
  const safeDays = Math.max(1, Math.min(14, Math.round(days)));
  let next: CareerSave = cloneCareerState(career);
  const startInfo = getCurrentCareerDate(next);
  const startIso = startInfo.isoDate;
  const yearEndIso = `${next.season}-12-31`;
  const rawEndIso = addDaysIso(startIso, safeDays);
  // 단장이 결정해야 하는 포스팅 날짜(승인 마감·제안 도착·협상 마감)를 건너뛰지 않도록 그 날짜에서 멈춤
  const endIso = clampDateToPostingStop(
    next,
    startIso,
    startIso <= yearEndIso && rawEndIso > yearEndIso ? yearEndIso : rawEndIso
  );
  const effectiveDays = Math.max(0, diffIsoDays(startIso, endIso));
  const eventsTriggered: string[] = [];

  next.currentDate = endIso;
  if (effectiveDays > 0) {
    syncAllAgesToDateInPlace(next, endIso);
    const calRng = new SeededRng((next.rngState + effectiveDays * 17 + next.season * 13) >>> 0);
    advanceStadiumSystemOnDateInPlace(next, endIso, calRng);
    next.rngState = calRng.getState();
  }

  // 1) 부상 선수 재활 일수 진행
  for (const p of Object.values(next.players)) {
    if (p.injury && p.injury.daysRemaining > 0 && effectiveDays > 0) {
      p.injury.daysRemaining = Math.max(0, p.injury.daysRemaining - effectiveDays);
      if (p.injury.daysRemaining === 0) {
        markInjuryDemotedPlayerForRecallInPlace(next, p);
        p.injury = null;
        restoreHealedPlayerGameDayActiveInPlace(next, p.id);
        if (p.teamId === next.playerTeamId) {
          eventsTriggered.push(`${p.name} 선수 부상 회복 완료`);
        }
      } else {
        updateMedicalRehabProgress(p);
      }
    }
  }

  // 구단 합류·이적 가상 외국인 구단 유니폼 프로필 배정 동기화 (오프시즌 영입 포함)
  syncVirtualForeignTeamPortraitsInPlace(next);

  // 2) 주요 KBO 일정/규정 날짜 통과 알림
  const milestones = getAnnualKboCalendarEvents(next);
  const newsSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
      ? next.season + 1
      : next.season;
  for (const ev of milestones) {
    if (ev.date > startIso && ev.date <= endIso) {
      eventsTriggered.push(`[${ev.date}] ${ev.title}`);
      next.newsFeed = next.newsFeed ?? [];
      next.newsFeed.unshift({
        id: `news-cal-${ev.id}-${Date.now()}`,
        season: newsSeason,
        date: ev.date,
        category: '규정·웨이버',
        headline: `[KBO 공식 캘린더] ${ev.title}`,
        body: `${ev.description} (${ev.ruleTag})`,
        teamId: next.playerTeamId,
        isHighlight: Boolean(ev.isMajorDeadline),
      });
    }
  }

  // 3) FA 시장 자동 진행 (스토브리그·개막 준비·시즌 초반 미계약 FA 존재 시, FA 화면 미접속 상태에서도 전 구단 자동 입찰·계약 진행)
  const monthNum = Number(endIso.slice(5, 7));
  const isFaWindow =
    next.phase !== 'POSTSEASON' &&
    (next.phase === 'OFFSEASON' ||
      monthNum >= 11 ||
      monthNum <= 5);
  const hasFreeAgents = Object.values(next.players).some(
    (p) => p.rosterTier === 'FA' || p.contract.status === 'FA'
  );

  // 새 시즌 오프시즌 단장실에 들어가기 전(시상식·해외 포스팅 기간)에는 다른 구단의 FA 계약을 멈춘다.
  // 포스팅 결과를 기다리며 날짜를 넘기는 동안 단장이 협상하지 못한 우리 구단 FA를 빼앗기지 않게 하기 위함
  const isFaMarketOnHold =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season;

  if (effectiveDays > 0 && isFaWindow && next.lastAutoFaDate !== endIso) {
    if (hasFreeAgents) {
      syncFaCompetitionMarketInPlace(next, endIso);
      // 보류 기간에는 FA 자동 라운드를 돌리지 않고 시장 동기화만 수행
      if (!isFaMarketOnHold) {
        // 우리 구단 원소속 미계약 FA가 남아 있으면 1회 캘린더 진행당 최대 1라운드로 제한해 한 번에 채가는 현상 방지
        const hasMyClubUnsignedFa = Object.values(next.players).some(
          (p) => p.rosterTier === 'FA' && p.formerTeamId === next.playerTeamId
        );
        const roundsToRun = hasMyClubUnsignedFa
          ? 1
          : Math.max(1, Math.min(3, Math.ceil(effectiveDays / 3)));
        for (let r = 0; r < roundsToRun; r++) {
          const stillActive =
            next.faCompetition &&
            Object.values(next.faCompetition.negotiations).some(
              (n) => n.status === '입찰중'
            );
          if (!stillActive) break;
          const faRes = advanceFaCompetitionRound(next);
          next = faRes.nextCareer;
          next.currentDate = endIso;
          if (faRes.signedSummaries.length > 0) {
            eventsTriggered.push(`FA 자동 계약 체결: ${faRes.signedSummaries.join(', ')}`);
          }
          if (faRes.pendingUserApprovals.length > 0) {
            eventsTriggered.push(`사용자 구단 FA 최종 승인 대기: ${faRes.pendingUserApprovals.join(', ')}`);
          }
        }
      }
    }
    const hasUnsignedOverseas = (next.overseasReturnPool ?? []).some((c) => !c.signed);
    const dayOfMonth = Number(endIso.slice(8, 10)) || 1;
    if (!isFaMarketOnHold && hasUnsignedOverseas && (safeDays >= 7 || dayOfMonth % 7 === 0)) {
      const ovRes = runAiClubsOverseasReturneeMarketInPlace(next, {
        dateStr: endIso,
        maxSignings: 1,
        roundSeed: monthNum * 31 + dayOfMonth,
      });
      if (ovRes.signedSummaries.length > 0) {
        eventsTriggered.push(`타 구단 해외 복귀 영입: ${ovRes.signedSummaries.join(', ')}`);
      }
    }
    if (hasFreeAgents || hasUnsignedOverseas) {
      next.lastAutoFaDate = endIso;
    }
  }

  // 3.5) FA 보호명단 제출(3일) 및 보상선수 지명(3일) 기한 만료 건 자동 처리
  const faCompDeadlines = processExpiredFaCompensationDeadlinesInPlace(next, endIso, false);
  for (const note of faCompDeadlines) {
    eventsTriggered.push(`FA 보상 기한 자동 처리: ${note}`);
  }

  // 4) 포스팅 협상 일정 진행 (제안 도착·협상 마감·AI 구단 결과)
  eventsTriggered.push(...processMlbPostingTimelineInPlace(next, endIso));

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, eventsTriggered };
}
