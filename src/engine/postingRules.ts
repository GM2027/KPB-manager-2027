/**
 * 해외(APB) 포스팅 규정 — 기간·자격·한도 판정만 담당하는 순수 함수 모음.
 *
 * - 신청 기간: 매년 11월 1일 ~ 12월 5일
 * - 협상 기간: 공시일부터 30일 (신청 기간과 별도로 관리)
 * - 실패한 선수는 다음 해 11월 1일부터 다시 신청 가능
 * - 구단별 오프시즌 1명 이적 (에디터에서 한도 변경 가능)
 */
import { CareerSave, Player, PostingRecord, TeamId } from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { getMlbPostingSeasonLimit } from './mlbPostingLimit';
import { addDaysIso } from './schedule';

export const POSTING_NEGOTIATION_DAYS = 30;
export const POSTING_RULES_VERSION = 2;

type PostingCareerView = Pick<CareerSave, 'phase' | 'season' | 'offseasonRolledOverSeason'>;

/** 현재 시점이 속한 포스팅 오프시즌 (해를 넘긴 겨울은 직전 시즌으로 계산) */
export function getMlbPostingCycleSeason(career: PostingCareerView): number {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) {
    return career.season - 1;
  }
  return career.season;
}

export function getPostingRecordCycle(rec: PostingRecord): number {
  return typeof rec.cycleSeason === 'number' ? rec.cycleSeason : Number(rec.requestedDate?.slice(0, 4) ?? NaN);
}

/**
 * 포스팅 이적료를 지금 구단 자금으로 쓸 수 있는지.
 * 이적이 성사된 시즌의 남은 자금은 시즌 전환 때 모기업에 반환되므로, 이적료는 다음 시즌 예산 배정 뒤에 편입한다.
 */
export function isPostingFeeUsableNow(career: PostingCareerView, rec: PostingRecord): boolean {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) return true;
  return !(getPostingRecordCycle(rec) >= career.season);
}

/** 새 규정으로 만든 기록인지. 이전 세이브의 기록은 종전 방식 그대로 처리한다 */
export function isNewRulePosting(rec: PostingRecord): boolean {
  return rec.rulesVersion === POSTING_RULES_VERSION;
}

export interface PostingWindow {
  start: string;
  end: string;
  today: string;
  isOpen: boolean;
  /** 다음에 신청 기간이 열리는 날 (열려 있으면 오늘이 속한 기간의 시작일) */
  nextStart: string;
}

export function getPostingWindow(career: CareerSave): PostingWindow {
  const cycle = getMlbPostingCycleSeason(career);
  const start = `${cycle}-11-01`;
  const end = `${cycle}-12-05`;
  const today = getCareerCurrentIsoDate(career);
  const isOpen = career.phase === 'OFFSEASON' && today >= start && today <= end;
  return { start, end, today, isOpen, nextStart: today > end ? `${cycle + 1}-11-01` : start };
}

/** 이번 오프시즌 구단의 이적 한도를 차지하는 기록 (협상 중 + 계약 성사). 결렬·미승인은 제외 */
export function getClubSeasonMlbPostingRecords(
  career: CareerSave,
  teamId: TeamId = career.playerTeamId
): PostingRecord[] {
  const cycle = getMlbPostingCycleSeason(career);
  return (career.postingRecords ?? []).filter(
    (r) =>
      r.teamId === teamId &&
      (r.status === '협상중' || (r.status === '계약성사' && getPostingRecordCycle(r) === cycle))
  );
}

export function isClubPostingLimitReached(career: CareerSave, teamId: TeamId): boolean {
  return getClubSeasonMlbPostingRecords(career, teamId).length >= getMlbPostingSeasonLimit(career);
}

/** 이번 오프시즌에 협상이 결렬된 선수가 다시 신청할 수 있는 날. 제한이 없으면 null */
export function getPostingReapplyDate(career: CareerSave, player: Player): string | null {
  const cycle = getMlbPostingCycleSeason(career);
  const failed = (career.postingRecords ?? []).some(
    (r) => r.playerId === player.id && r.status === '협상결렬' && getPostingRecordCycle(r) === cycle
  );
  return failed || player.postingBlockedUntilNextNov ? `${cycle + 1}-11-01` : null;
}

/**
 * 지금 포스팅을 새로 신청할 수 없는 이력이 있는지.
 * 협상 중이거나, 이번 오프시즌에 이미 결렬됐거나, 포스팅으로 해외에 진출한 적이 있으면 true.
 * 지난 오프시즌에 실패한 선수는 다음 해 11월부터 다시 신청할 수 있다.
 */
export function hasPlayerAttemptedMlbPosting(career: CareerSave, player: Player): boolean {
  if (player.postedThisYear || getPostingReapplyDate(career, player)) return true;
  if (
    (career.postingRecords ?? []).some(
      (r) => r.playerId === player.id && (r.status === '협상중' || r.status === '계약성사')
    )
  ) {
    return true;
  }
  const permId = player.permanentId ?? player.id;
  return (career.mlbExports ?? []).some((m) => m.exportRoute === '포스팅' && m.permanentId === permId);
}

/** 포스팅으로 진출한 선수가 아직 해외에 있는지 (국내로 돌아온 선수는 FA 시장 등에서 제외하지 않음) */
export function isPostedPlayerStillAbroad(career: CareerSave, rec: PostingRecord): boolean {
  if (rec.status !== '계약성사') return false;
  const ov = career.amateurAndOverseas?.overseasPlayers?.find((o) => o.sourceKboPlayerId === rec.playerId);
  return !(ov && (ov.status === 'KBO복귀완료' || ov.status === '은퇴'));
}

/** 우리 구단 포스팅 가운데 아직 결과가 정해지지 않은 새 규정 기록 */
export function getMyOpenPostings(career: CareerSave): PostingRecord[] {
  return (career.postingRecords ?? []).filter(
    (r) =>
      isNewRulePosting(r) && r.teamId === career.playerTeamId && (r.status === '심사중' || r.status === '협상중')
  );
}

/**
 * 날짜를 넘길 때 단장이 놓치면 안 되는 포스팅 날짜(승인 마감·제안 도착·협상 마감)에서 멈춘다.
 * 그 날짜에 이미 도착해 있으면 그대로 진행할 수 있다.
 */
export function clampDateToPostingStop(career: CareerSave, startIso: string, endIso: string): string {
  let limit = endIso;
  for (const r of getMyOpenPostings(career)) {
    const stop =
      r.status === '심사중'
        ? `${getPostingRecordCycle(r)}-12-05`
        : !r.offersChecked
          ? r.offersExpectedDate
          : r.offers.length > 0
            ? r.deadlineDate
            : undefined;
    if (stop && stop > startIso && stop < limit) limit = stop;
  }
  return limit;
}

/** 오늘이 승인 마감일이거나 협상 마감일인데 아직 결정하지 않은 포스팅 안내. 없으면 null */
export function getPostingStopNotice(career: CareerSave, todayIso: string): string | null {
  for (const r of getMyOpenPostings(career)) {
    if (r.status === '심사중' && todayIso === `${getPostingRecordCycle(r)}-12-05`) {
      return `오늘은 포스팅 신청 기간 마지막 날입니다. ${r.playerName} 선수의 승인 여부를 결정해 주세요.`;
    }
    if (r.status === '협상중' && r.offers.length > 0 && todayIso === r.deadlineDate) {
      return `오늘은 ${r.playerName} 선수의 포스팅 협상 마감일입니다. 제안을 수락하거나 잔류를 결정해 주세요.`;
    }
  }
  return null;
}

/** 다음 시즌으로 넘어가기 전에 단장이 먼저 확인해야 하는 포스팅. 없으면 null */
export function getPostingRolloverBlocker(career: CareerSave): string | null {
  for (const r of getMyOpenPostings(career)) {
    if (r.status === '심사중') {
      return `${r.playerName} 선수의 포스팅 신청이 승인을 기다리고 있습니다. [드래프트 · 포스팅]에서 승인 또는 거절해 주세요.`;
    }
    if (!r.offersChecked) {
      return `${r.playerName} 선수의 포스팅 협상이 진행 중입니다. 캘린더에서 ${r.offersExpectedDate}까지 날짜를 진행하면 제안 결과를 확인할 수 있습니다.`;
    }
    if (r.offers.length > 0) {
      return `${r.playerName} 선수가 받은 해외 구단 제안이 결정을 기다리고 있습니다. [드래프트 · 포스팅]에서 수락 또는 잔류를 정해 주세요.`;
    }
  }
  return null;
}

/** 공시일(승인 다음 날)과 30일 협상 마감일 */
export function getPostingNegotiationDates(approvedIso: string): { announced: string; deadline: string } {
  const announced = addDaysIso(approvedIso, 1);
  return { announced, deadline: addDaysIso(announced, POSTING_NEGOTIATION_DAYS) };
}

/**
 * Exact MLB-KBO Posting Transfer Fee Formula (v4.59):
 * 20% of first $25M + 17.5% of next $25M + 15% of amount over $50M.
 */
export function calculateMlbPostingFeeUsd(guaranteedUsdMillions: number): number {
  const first25 = Math.min(25, guaranteedUsdMillions) * 0.2;
  const next25 = Math.max(0, Math.min(25, guaranteedUsdMillions - 25)) * 0.175;
  const over50 = Math.max(0, guaranteedUsdMillions - 50) * 0.15;
  return Math.round((first25 + next25 + over50) * 1_000_000);
}

/** 마이너리그 계약 이적료: 계약금의 25% */
export function calculateMinorPostingFeeUsd(signingBonusUsdMillions: number): number {
  return Math.round(Math.max(0, signingBonusUsdMillions) * 0.25 * 1_000_000);
}
