import { cloneCareerState } from './cloneCareerState';
import { isMilitaryServing } from './militaryEngine';
import { freeGameDayActiveSlotInPlace, getKboFirstTeamLimits } from './expansionRules';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  IncomingTradeOffer,
  Player,
  TeamId,
  TradeBlockMode,
  TradeBlockPreference,
} from '../types/kbo';
import {
  ensureDeepFranchiseState,
  getScheduleTradeDeadlineRound,
  getTradeWindowStatus,
  isCurrentSeasonRookieTradeProtected,
  reassignNonConflictingUniformNumber,
  validateTradeCompliance,
} from './deepFranchise';
import { SeededRng } from './rng';
import { computeStandings } from './stats';
import {
  applyFranchiseStarTransferConsequencesInPlace,
  evaluateFranchiseStar,
  evaluateLegendTradeAvailability,
  evaluatePlayerTradeValuationDetailed,
} from './franchiseStarEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import {
  appendPlayerTeamHistoryInPlace,
  doesTeamOwnUpcomingDraftPick,
  recordDraftPickTradeInPlace,
  syncActingCaptainInPlace,
} from './leagueLifeEngine';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import {
  cancelActiveMlbPostingsForPlayerInPlace,
  prunePlayerFromPendingFaCompensationPicksInPlace,
} from './departedPlayerCleanup';
import { resetPlayerDissatisfactionOnTransferInPlace } from './dissatisfactionEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { autoSettleUnpaidObligationsInPlace, getCurrentCareerDate } from './salaryCapEngine';

function getClubStance(career: CareerSave, teamId: TeamId): '우승도전' | '리빌딩' | '균형운영' {
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const row = standings.find((r) => r.teamId === teamId);
  if (!row || career.gamesPlayed < 12) {
    // Early season / offseason heuristic by 1군 average ability
    const starters = Object.values(career.players).filter(
      (p) => p.teamId === teamId && p.rosterTier === '1군'
    );
    const avg =
      starters.length > 0
        ? starters.reduce((s, p) => s + p.ability, 0) / starters.length
        : 73;
    if (avg >= 76) return '우승도전';
    if (avg <= 72.5) return '리빌딩';
    return '균형운영';
  }
  if (row.rank <= 4) return '우승도전';
  if (row.rank >= 8) return '리빌딩';
  return '균형운영';
}

/**
 * 선수가 트레이드 블록(매물 공개)에 등록 및 타 구단 오퍼를 받을 수 없는 사유를 반환합니다.
 * - 등록 가능하면 null 반환
 * - 프랜차이즈 스타/레전드 트레이드 불가, 부상, 군복무, 국대 소집, 당해 FA, 신인 보호, 외국인/육성 등을 사전 차단
 */
export function getTradeBlockIneligibilityReason(career: CareerSave, p: Player): string | null {
  if (p.userTradeBlocked) {
    return `${p.name} 선수는 단장이 트레이드 불가로 설정한 선수입니다.`;
  }
  if (p.category !== '국내') {
    return `외국인·아시아쿼터 선수(${p.name})는 KBO 규정상 트레이드 대상이 아닙니다.`;
  }
  if (
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === 'FA' ||
    p.rosterTier === '육성' ||
    p.rosterTier === '제외후보'
  ) {
    return `${p.name} 선수는 현재 ${p.rosterTier} 상태라 트레이드할 수 없습니다.`;
  }
  if (isMilitaryServing(p.militaryStatus)) {
    return `${p.name} 선수는 상무 피닉스 군 복무 중이라 트레이드 불가 대상입니다.`;
  }
  if (p.overseasTrainingLocation) {
    return `${p.name} 선수는 현재 ${p.overseasTrainingLocation} 해외연수 중이라 트레이드 블록에 등록할 수 없습니다.`;
  }
  if (p.nationalTeamDuty && career.gamesPlayed < p.nationalTeamDuty.endRound) {
    return `${p.name} 선수는 국가대표 소집 중이라 트레이드 블록에 등록할 수 없습니다.`;
  }
  if (typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason >= career.season) {
    return `${p.name} 선수는 당해·신규 FA 계약 선수로 KBO 규정상 1년간 트레이드가 제한됩니다.`;
  }
  if (isCurrentSeasonRookieTradeProtected(career, p)) {
    return `${p.name} 선수는 당해 연도 신인 등록 보호 기간 중이라 트레이드가 제한됩니다.`;
  }
  if (p.injury) {
    return `${p.name} 선수는 현재 부상 중이라 트레이드 블록에 등록할 수 없습니다.`;
  }
  const legendGate = evaluateLegendTradeAvailability(career, p);
  if (legendGate.isLegend && !legendGate.available) {
    return legendGate.reason;
  }
  return null;
}

function isBasicTradeEligible(career: CareerSave, p: Player): boolean {
  return getTradeBlockIneligibilityReason(career, p) === null;
}

function isPlayerTradeable(career: CareerSave, p: Player): boolean {
  if (!isBasicTradeEligible(career, p)) return false;
  // 모든 10개 구단 프랜차이즈 스타(지수 95+ 포함) 및 차세대 코어(만 23세 이하 & POT 85+)는 자동/AI 제안에서 제외
  const franAssess = evaluateFranchiseStar(career, p);
  if (franAssess.score >= 95 && !p.tradeRequested) return false;
  if (p.age <= 23 && p.potential >= 85 && !p.tradeRequested) return false;
  return true;
}

/**
 * AI 구단이 선제 트레이드 제안 또는 트레이드 블록 입찰 시 내놓을 수 있는 현실적 매물 판별
 * - 구단 레전드/핵심 프랜차이즈, 전성기 국내 에이스 선발(OVR 80+), 리그 정상급 스타(OVR 82+),
 *   차세대 핵심 코어(25세 이하 & POT 86+ 또는 OVR 76+/POT 83+)는 본인 이적 요청 없이 AI가 먼저 내놓지 않음
 */
export function isAiOfferablePlayer(career: CareerSave, p: Player): boolean {
  if (!isPlayerTradeable(career, p)) return false;
  if (p.tradeRequested) return true;
  const isLegendDiff = career.difficulty === '레전드';
  const isHardPlusDiff = career.difficulty === '극한' || isLegendDiff;
  const franAssess = evaluateFranchiseStar(career, p);
  if (
    franAssess.tier === '레전드' ||
    franAssess.tier === '핵심 프랜차이즈' ||
    franAssess.score >= (isLegendDiff ? 50 : isHardPlusDiff ? 56 : 62)
  ) {
    return false;
  }
  const isStarterPitcher = p.position === 'SP' || p.pitchRole === '선발';
  if (isStarterPitcher && p.ability >= (isLegendDiff ? 77 : isHardPlusDiff ? 78 : 80) && p.age <= 31) return false;
  if (p.ability >= (isLegendDiff ? 78 : isHardPlusDiff ? 80 : 82) && p.age <= 32) return false;
  if (
    p.age <= 25 &&
    (p.potential >= (isLegendDiff ? 82 : isHardPlusDiff ? 84 : 86) ||
      (p.ability >= (isLegendDiff ? 74 : 76) && p.potential >= (isLegendDiff ? 80 : 83)))
  ) {
    return false;
  }
  return true;
}

/**
 * AI 제시 패키지가 대상 선수 대비 현실적 KBO 거래 범위인지 최종 검증
 * - 2군 미검증 유망주(OVR < 70) 대가로 1군 검증 주전(OVR 75+)을 내놓는 비현실 오퍼 차단
 * - 2명 묶음 시 주전급(OVR 76+) 2명을 동시에 묶어주는 비현실 오퍼 차단
 * - 기량 격차(AI 제시 OVR >= 대상 OVR + 6) 과도한 역전 오퍼 차단
 */
function isRealisticAiOfferForTarget(
  targetPlayer: Player,
  offerPlayers: Player[],
  aiStance: '우승도전' | '리빌딩' | '균형운영'
): boolean {
  if (offerPlayers.length === 0) return false;
  const targetIsUnproven = targetPlayer.rosterTier !== '1군' || targetPlayer.ability < 70;
  const targetIsProvenYoungStar =
    targetPlayer.rosterTier === '1군' &&
    targetPlayer.ability >= 76 &&
    targetPlayer.age <= 24 &&
    targetPlayer.potential >= 86;

  // 2명 이상 제시 시 주전급(OVR 76+) 2명 동시 매각 금지
  if (offerPlayers.length >= 2 && offerPlayers.filter((p) => p.ability >= 76).length >= 2) {
    return false;
  }

  for (const op of offerPlayers) {
    // 2군 미검증 유망주 대가로 전성기 1군 주전(OVR 75+, 32세 이하) 제시 차단
    if (targetIsUnproven && op.rosterTier === '1군' && op.ability >= 75 && op.age <= 32) {
      return false;
    }
    // 2군 미검증 유망주 대가로 어떤 1군 OVR 77+ 선수도 제시 불가
    if (targetIsUnproven && op.ability >= 77) {
      return false;
    }
    // 대상 선수보다 OVR이 6 이상 높은 선수를 내놓는 역전 오퍼 차단 (리빌딩 구단이 32세+ 노장으로 젊은 1군 스타 영입하는 경우만 예외)
    if (op.ability >= targetPlayer.ability + 6) {
      const validRebuildVetSwap =
        aiStance === '리빌딩' &&
        targetIsProvenYoungStar &&
        op.age >= 32 &&
        op.ability <= targetPlayer.ability + 8;
      if (!validRebuildVetSwap) return false;
    }
  }
  return true;
}

/**
 * 다대일 패키지(우리 선수 2~4명 묶음)의 체감 가중 시장가치 산출
 * - 단순 합산으로 저가 백업 다수를 묶어 리그 최강 에이스를 강탈하는 현상을 방지하기 위해 체감 가중치 적용
 */
function computePackageWeightedMarketValue(career: CareerSave, reqPlayers: Player[]): number {
  const weights = [1.0, 0.52, 0.34, 0.22];
  const sortedVals = reqPlayers
    .map((p) => evaluatePlayerTradeValuationDetailed(career, p).marketClubValue)
    .sort((a, b) => b - a);
  return sortedVals.reduce(
    (sum, val, idx) => sum + Math.round(val * (weights[idx] ?? 0.18)),
    0
  );
}

/**
 * 다대일 패키지(우리 2~4명 -> 상대 핵심 1명)에 대한 AI 단일 선수 제시 현실성 검증
 */
function isRealisticAiOfferForPackage(
  reqPlayers: Player[],
  singleOffer: Player,
  aiStance: IncomingTradeOffer['aiStance']
): boolean {
  if (reqPlayers.length < 2) return false;
  const maxReqOvr = Math.max(...reqPlayers.map((p) => p.ability));
  const hasHighCeilingProspect = reqPlayers.some((p) => p.age <= 24 && p.potential >= 82);
  const allUnproven = reqPlayers.every(
    (p) => (p.rosterTier === '2군' || (p.serviceYears ?? 0) <= 1) && p.ability < 70
  );
  // 전원 미검증 2군(OVR < 70) 묶음으로 상대 1군 OVR 80+ 핵심 주전 강탈 차단
  if (allUnproven && singleOffer.rosterTier === '1군' && singleOffer.ability >= 80) {
    return false;
  }
  const maxOvrJump =
    aiStance === '리빌딩' && hasHighCeilingProspect
      ? 11
      : reqPlayers.length >= 3
      ? 9
      : 7;
  if (singleOffer.ability > maxReqOvr + maxOvrJump) {
    return false;
  }
  return true;
}

export function isIncomingTradeWindowOpen(career: CareerSave): boolean {
  return getTradeWindowStatus(career).isOpen;
}

function isPendingOfferStillValidAndRealistic(
  career: CareerSave,
  o: IncomingTradeOffer
): boolean {
  if (o.status !== '대기') return false;
  const tradeWin = getTradeWindowStatus(career);
  if (!tradeWin.isOpen) return false;
  const deadlineRound = getScheduleTradeDeadlineRound(career);
  const effectiveExpiresRound =
    o.expiresRound === 100 && deadlineRound > 100 && career.gamesPlayed <= deadlineRound
      ? Math.max(o.expiresRound, deadlineRound)
      : o.expiresRound;
  if (career.phase === 'REGULAR_SEASON' && career.gamesPlayed > effectiveExpiresRound) return false;
  if (o.requestPlayerIds.length === 0) return false;
  // 지명권 단독 제안(베테랑 ↔ 지명권)은 선수 없이도 유효
  if (o.offerPlayerIds.length === 0 && !o.offerDraftPickRound) return false;

  const tradeBlockSet = new Set(career.tradeBlock?.playerIds ?? []);
  const isTradeBlockOffer = o.id.startsWith('tb-offer-');

  const reqPlayers: Player[] = [];
  for (const id of o.requestPlayerIds) {
    const p = career.players[id];
    if (!p || p.teamId !== career.playerTeamId) return false;
    const allowByBlock = isTradeBlockOffer || tradeBlockSet.has(id);
    if (allowByBlock ? !isBasicTradeEligible(career, p) : !isPlayerTradeable(career, p)) {
      return false;
    }
    reqPlayers.push(p);
  }

  const offPlayers: Player[] = [];
  for (const id of o.offerPlayerIds) {
    const p = career.players[id];
    if (!p || p.teamId !== o.fromTeamId || !isAiOfferablePlayer(career, p)) return false;
    offPlayers.push(p);
  }

  if (
    o.offerDraftPickRound &&
    !doesTeamOwnUpcomingDraftPick(career, o.fromTeamId, o.offerDraftPickRound)
  ) {
    return false;
  }

  const isMultiForOnePackage = reqPlayers.length >= 2 && offPlayers.length === 1;

  // 기존 세이브에 남아 있던 패치 전 비현실 AI 오퍼(에이스·핵심 스타 과다 제시 등) 자동 만료/차단
  if (offPlayers.length === 0) {
    // 지명권 단독 제안: 30세+ 베테랑 1명 대상만 허용
    return reqPlayers.length === 1 && reqPlayers[0].age >= 30;
  }
  if (isMultiForOnePackage) {
    if (!isRealisticAiOfferForPackage(reqPlayers, offPlayers[0], o.aiStance)) return false;
  } else if (!isRealisticAiOfferForTarget(reqPlayers[0], offPlayers, o.aiStance)) {
    return false;
  }

  const reqMarketTotal = isMultiForOnePackage
    ? computePackageWeightedMarketValue(career, reqPlayers)
    : reqPlayers.reduce(
        (s, p) => s + evaluatePlayerTradeValuationDetailed(career, p).marketClubValue,
        0
      );
  const offHomeVals = offPlayers
    .map((p) => evaluatePlayerTradeValuationDetailed(career, p).homeClubValue)
    .sort((a, b) => b - a);
  const weightedOffHomeTotal = offHomeVals.reduce(
    (s, v, idx) => s + (idx === 0 ? v : Math.round(v * 0.78)),
    0
  );
  if (weightedOffHomeTotal > reqMarketTotal * 1.12 + 4) return false;

  return true;
}

export function getPendingIncomingTradeOffers(career: CareerSave): IncomingTradeOffer[] {
  const offers = career.incomingTradeOffers ?? [];
  return offers.filter((o) => isPendingOfferStillValidAndRealistic(career, o));
}

/**
 * 화면에 노출되지 않는 유령/만료/트레이드불가 대기 제안을 즉시 만료 정리하여
 * 타 구단 트레이드 문의 슬롯과 구단 중복 차단 칸을 차지하지 않도록 보장합니다.
 */
export function pruneInvalidPendingIncomingOffersInPlace(career: CareerSave): number {
  if (!Array.isArray(career.incomingTradeOffers)) return 0;
  let pruned = 0;
  for (const o of career.incomingTradeOffers) {
    if (o.status !== '대기') continue;
    if (!isPendingOfferStillValidAndRealistic(career, o)) {
      o.status = '만료';
      pruned += 1;
    }
  }
  return pruned;
}

/**
 * 단장이 특정 우리 구단 선수의 트레이드 불가(Untouchable) 상태를 설정/해제합니다.
 * - 설정 시 트레이드 블록에서 자동 제거되며, 해당 선수를 요청하던 대기 중 타 구단 AI 트레이드 제안도 즉시 만료 정리됩니다.
 */
export function togglePlayerTradeBlocked(
  career: CareerSave,
  playerId: string,
  blocked?: boolean
): { nextCareer: CareerSave; blocked: boolean; prunedOffersCount: number } {
  const next: CareerSave = cloneCareerState(career);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) {
    throw new Error('우리 구단 소속 선수만 트레이드 불가 설정을 변경할 수 있습니다.');
  }
  if (
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === 'FA' ||
    p.rosterTier === '제외후보'
  ) {
    throw new Error(`${p.name} 선수는 현재 ${p.rosterTier} 상태라 트레이드 불가 설정을 변경할 수 없습니다.`);
  }
  const nextBlocked = blocked !== undefined ? blocked : !Boolean(p.userTradeBlocked);
  p.userTradeBlocked = nextBlocked ? true : undefined;

  let prunedOffersCount = 0;
  if (nextBlocked) {
    if (next.tradeBlock?.playerIds?.includes(playerId)) {
      next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== playerId);
    }
    prunedOffersCount = pruneInvalidPendingIncomingOffersInPlace(next);
  }

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, blocked: nextBlocked, prunedOffersCount };
}

function trimIncomingTradeOffersHistoryInPlace(career: CareerSave, maxTotal = 24): void {
  if (!Array.isArray(career.incomingTradeOffers) || career.incomingTradeOffers.length <= maxTotal) return;
  const validPending = career.incomingTradeOffers.filter(
    (o) => o.status === '대기' && isPendingOfferStillValidAndRealistic(career, o)
  );
  const validIds = new Set(validPending.map((o) => o.id));
  const history = career.incomingTradeOffers.filter((o) => !validIds.has(o.id));
  career.incomingTradeOffers = [
    ...validPending,
    ...history.slice(0, Math.max(0, maxTotal - validPending.length)),
  ];
}

function shuffleWithRng<T>(items: T[], rng: SeededRng): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getIncomingTradeSeason(career: CareerSave): number {
  return career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
    ? career.season + 1
    : career.season;
}

/** 트레이드 제안 받기: 받고 싶은 포지션 (선택) */
export type WantedTradePosition = '선발투수' | '불펜투수' | 'C' | '1B' | '2B' | '3B' | 'SS' | '외야수' | 'DH';
export const WANTED_TRADE_POSITION_LABEL: Record<WantedTradePosition, string> = {
  선발투수: '선발투수',
  불펜투수: '불펜투수',
  C: '포수',
  '1B': '1루수',
  '2B': '2루수',
  '3B': '3루수',
  SS: '유격수',
  외야수: '외야수',
  DH: '지명타자',
};
export function matchesWantedTradePosition(p: Player, want: WantedTradePosition | null | undefined): boolean {
  if (!want) return true;
  const isPitcher = p.role === '투수';
  const isSp = isPitcher && (p.position === 'SP' || p.pitchRole === '선발');
  if (want === '선발투수') return isSp;
  if (want === '불펜투수') return isPitcher && !isSp;
  if (isPitcher) return false;
  if (want === '외야수') return p.position === 'LF' || p.position === 'CF' || p.position === 'RF';
  return p.position === want;
}

function craftSingleIncomingOffer(
  career: CareerSave,
  rng: SeededRng,
  dateStr: string,
  excludeTeamIds: Set<TeamId>,
  wantedPosition?: WantedTradePosition | null
): IncomingTradeOffer | null {
  if (!isIncomingTradeWindowOpen(career)) return null;

  const myPool = Object.values(career.players).filter(
    (p) => p.teamId === career.playerTeamId && isPlayerTradeable(career, p)
  );
  if (myPool.length === 0) return null;

  const rivalTeams = shuffleWithRng(
    getActiveTeamIds(career).filter((t) => t !== career.playerTeamId && !excludeTeamIds.has(t)),
    rng
  );
  if (rivalTeams.length === 0) return null;

  const myActiveFirst = Object.values(career.players).filter(
    (p) => p.teamId === career.playerTeamId && p.rosterTier === '1군' && !p.injury
  );
  const fitsUserNeed = (cand: Player): boolean => {
    if (cand.role === '투수') {
      const isSp = cand.position === 'SP' || cand.pitchRole === '선발';
      const same = myActiveFirst
        .filter((p) => p.role === '투수' && (isSp ? p.position === 'SP' || p.pitchRole === '선발' : p.position !== 'SP' && p.pitchRole !== '선발'))
        .sort((a, b) => b.ability - a.ability);
      const benchMark = same[Math.min(same.length - 1, isSp ? 4 : 5)]?.ability ?? 67;
      return same.length < (isSp ? 4 : 5) || cand.ability >= benchMark + 1 || (cand.age <= 23 && cand.potential >= 80);
    }
    const isOf = cand.position === 'LF' || cand.position === 'CF' || cand.position === 'RF';
    const same = myActiveFirst
      .filter((p) => p.role === '타자' && (p.position === cand.position || (isOf && (p.position === 'LF' || p.position === 'CF' || p.position === 'RF'))))
      .sort((a, b) => b.ability - a.ability);
    const benchMark = same[(isOf ? 3 : 1) - 1]?.ability ?? 66;
    return same.length < (isOf ? 3 : 1) || cand.ability >= benchMark + 1 || (cand.age <= 23 && cand.potential >= 80);
  };

  const tradeRequesters = myPool.filter((p) => p.tradeRequested);
  const highDissatPlayers = myPool.filter(
    (p) => !p.tradeRequested && (p.dissatisfaction ?? 0) >= 65
  );
  const myStance = getClubStance(career, career.playerTeamId);
  const deadlineRound = getScheduleTradeDeadlineRound(career);

  for (const fromTeamId of rivalTeams) {
    const stance = getClubStance(career, fromTeamId);

    const rivalPool = Object.values(career.players).filter(
      (p) => p.teamId === fromTeamId && isAiOfferablePlayer(career, p)
    );
    if (rivalPool.length === 0) continue;

    // Prefer players who requested a trade, or players fitting rival club positional need & stance
    const rivalActiveFirst = Object.values(career.players).filter(
      (p) => p.teamId === fromTeamId && p.rosterTier === '1군' && !p.injury
    );
    const hasPosNeed = (cand: Player): boolean => {
      if (cand.role === '투수') {
        const isSp = cand.position === 'SP' || cand.pitchRole === '선발';
        const same = rivalActiveFirst
          .filter((p) => p.role === '투수' && (isSp ? p.position === 'SP' || p.pitchRole === '선발' : p.position !== 'SP' && p.pitchRole !== '선발'))
          .sort((a, b) => b.ability - a.ability);
        const benchMark = same[Math.min(same.length - 1, isSp ? 4 : 5)]?.ability ?? 66;
        return same.length < (isSp ? 4 : 5) || cand.ability >= benchMark + 2;
      }
      const isOf = cand.position === 'LF' || cand.position === 'CF' || cand.position === 'RF';
      const same = rivalActiveFirst
        .filter((p) => p.role === '타자' && (p.position === cand.position || (isOf && (p.position === 'LF' || p.position === 'CF' || p.position === 'RF'))))
        .sort((a, b) => b.ability - a.ability);
      const benchMark = same[(isOf ? 3 : 1) - 1]?.ability ?? 65;
      return same.length < (isOf ? 3 : 1) || cand.ability >= benchMark + 1;
    };

    // 트레이드 불가 다수 설정 시에도 남은 트레이드 가능 선수(백업/2군 유망주 포함)를 단계적으로 탐색
    const orderedCandidates: Player[] = [];
    const seenIds = new Set<string>();
    const pushTier = (list: Player[]) => {
      for (const pl of shuffleWithRng(list, rng)) {
        if (!seenIds.has(pl.id)) {
          seenIds.add(pl.id);
          orderedCandidates.push(pl);
        }
      }
    };

    if (tradeRequesters.length > 0 && rng.next() < 0.72) {
      pushTier(tradeRequesters);
    } else if (highDissatPlayers.length > 0 && rng.next() < 0.45) {
      pushTier(highDissatPlayers);
    }

    if (stance === '우승도전') {
      pushTier(myPool.filter((p) => p.rosterTier === '1군' && p.ability >= 73 && hasPosNeed(p)));
      pushTier(myPool.filter((p) => p.rosterTier === '1군' && p.ability >= 72));
    } else if (stance === '리빌딩') {
      pushTier(myPool.filter((p) => p.age <= 25 && p.potential >= 77 && (hasPosNeed(p) || p.potential >= 80)));
      pushTier(myPool.filter((p) => p.age <= 25 && p.potential >= 75));
    } else {
      pushTier(myPool.filter((p) => p.ability >= 69 && hasPosNeed(p)));
      pushTier(myPool.filter((p) => p.ability >= 69));
    }

    // 2차/3차 폴백: 핵심 주전 다수가 트레이드 불가일 때 남은 1군 백업·2군 유망주·뎁스 자원까지 자연스럽게 탐색
    pushTier(myPool.filter((p) => p.ability >= 64 || p.potential >= 72));
    const remainingTop = [...myPool]
      .filter((p) => !seenIds.has(p.id))
      .sort((a, b) => b.ability + b.potential * 0.35 - (a.ability + a.potential * 0.35));
    pushTier(remainingTop.slice(0, 12));

    const rivalValCache = rivalPool.map((p) => ({
      p,
      val: evaluatePlayerTradeValuationDetailed(career, p).homeClubValue,
      fitsUser: fitsUserNeed(p),
    }));

    for (const requestedPlayer of orderedCandidates.slice(0, 16)) {
      // 대칭 평가: AI 구단 입장에서 영입 대상(사용자 선수)은 시장가치(marketClubValue),
      // AI 구단이 내주는 자기 선수는 내부 보호 프리미엄 포함 가치(homeClubValue)로 계산!
      const reqVal = evaluatePlayerTradeValuationDetailed(career, requestedPlayer).marketClubValue;

      // 우승 도전 구단: 사용자 구단 30대 베테랑 즉시전력감을 상위 지명권(+현금)으로 영입 제안 (선수 미포함)
      if (
        !wantedPosition &&
        stance === '우승도전' &&
        requestedPlayer.age >= 31 &&
        requestedPlayer.ability >= 72 &&
        requestedPlayer.rosterTier === '1군' &&
        rng.next() < 0.3
      ) {
        const round: 1 | 2 = reqVal >= 78 ? 1 : 2;
        if (doesTeamOwnUpcomingDraftPick(career, fromTeamId, round)) {
          const pickCash = reqVal >= 70 ? Math.min(3, Number(((reqVal - 70) * 0.25 + 0.5).toFixed(1))) : 0;
          const pickOffer: IncomingTradeOffer = {
            id: `in-trade-${career.season}-${career.gamesPlayed}-${fromTeamId}-${rng.int(1000, 9999)}`,
            fromTeamId,
            createdDate: dateStr,
            expiresRound:
              career.phase === 'OFFSEASON'
                ? 144
                : Math.min(Math.max(deadlineRound, career.gamesPlayed), career.gamesPlayed + 9),
            offerPlayerIds: [],
            requestPlayerIds: [requestedPlayer.id],
            offerCashBillion: pickCash,
            offerDraftPickRound: round,
            reason: `[${KBO_TEAMS[fromTeamId].shortName} 단장실] 우승 도전을 위해 베테랑 ${requestedPlayer.name}(${requestedPlayer.age}세)을 영입하고 싶습니다. 대가로 차기 ${round}라운드 지명권${pickCash > 0 ? `과 현금 ${pickCash}억` : ''}을 제시합니다.`,
            aiStance: stance,
            status: '대기',
          };
          if (isPendingOfferStillValidAndRealistic(career, pickOffer)) return pickOffer;
        }
      }
      const rivalSorted = rivalValCache.filter(
        ({ p }) =>
          p.id !== requestedPlayer.id &&
          matchesWantedTradePosition(p, wantedPosition) &&
          isRealisticAiOfferForTarget(requestedPlayer, [p], stance)
      );
      if (rivalSorted.length === 0) continue;

      // Try 1:1 close match first (AI는 시장가치 105% 초과 오버페이 금지), else realistic 2:1 package
      const closeOneToOneAll = rivalSorted.filter(
        ({ val }) => val >= reqVal * 0.80 && val <= reqVal * 1.05
      );
      const closeOneToOneFit = closeOneToOneAll.filter((x) => x.fitsUser);
      const closeOneToOne = closeOneToOneFit.length > 0 ? closeOneToOneFit : closeOneToOneAll;

      let offerPlayers: Player[] = [];
      let offerCash = 0;

      if (closeOneToOne.length > 0 && rng.next() < 0.64) {
        const pick = closeOneToOne[rng.int(0, closeOneToOne.length - 1)];
        offerPlayers = [pick.p];
        if (pick.val < reqVal) {
          offerCash = Math.min(3.5, Math.max(0.5, Number(((reqVal - pick.val) * 0.16).toFixed(1))));
        }
      } else {
        // Realistic 2:1 package: 1 centerpiece (55~82% of reqVal) + 1 depth/prospect (<=74 OVR, 18~42% of reqVal)
        const primaryCands = rivalSorted.filter(
          ({ val }) => val >= reqVal * 0.55 && val <= reqVal * 0.82
        );
        const secondaryCands = rivalSorted.filter(
          ({ val, p }) =>
            p.ability <= 74 &&
            val >= reqVal * 0.18 &&
            val <= reqVal * 0.42 &&
            (p.age <= 26 || p.ability >= 69)
        );
        if (primaryCands.length > 0 && secondaryCands.length > 0) {
          const p1 = primaryCands[rng.int(0, primaryCands.length - 1)];
          const secFiltered = secondaryCands.filter(
            (x) =>
              x.p.id !== p1.p.id &&
              p1.val + Math.round(x.val * 0.78) <= reqVal * 1.06 &&
              isRealisticAiOfferForTarget(requestedPlayer, [p1.p, x.p], stance)
          );
          if (secFiltered.length > 0) {
            const p2 = secFiltered[rng.int(0, secFiltered.length - 1)];
            offerPlayers = [p1.p, p2.p];
            const sumVal = p1.val + Math.round(p2.val * 0.78);
            if (sumVal < reqVal) {
              offerCash = Math.min(4, Math.max(0.5, Number(((reqVal - sumVal) * 0.15).toFixed(1))));
            }
          }
        }
      }

      if (offerPlayers.length === 0) {
        // Nearest-value 1:1 fallback (저가치 백업/2군 매물도 현실적 허용 오차 내에서 매칭되도록 소폭 절대 오차 반영)
        const minFallbackVal = reqVal < 40 ? Math.max(1, reqVal * 0.70 - 3) : reqVal * 0.78;
        const maxFallbackVal =
          reqVal < 40 ? Math.min(reqVal * 1.12 + 3, reqVal + 5) : reqVal * 1.05;
        const nearestPool = [...rivalSorted]
          .filter(({ val }) => val >= minFallbackVal && val <= maxFallbackVal)
          .sort((a, b) => Math.abs(a.val - reqVal) - Math.abs(b.val - reqVal));
        if (nearestPool.length === 0) continue;
        offerPlayers = [nearestPool[0].p];
        if (nearestPool[0].val < reqVal) {
          offerCash = Math.min(4, Math.max(0.5, Number(((reqVal - nearestPool[0].val) * 0.16).toFixed(1))));
        }
      }

      if (!isRealisticAiOfferForTarget(requestedPlayer, offerPlayers, stance)) continue;

      // Validate KBO trade compliance
      const compliance = validateTradeCompliance(career, {
        targetTeamId: fromTeamId,
        myPlayerIds: [requestedPlayer.id],
        theirPlayerIds: offerPlayers.map((p) => p.id),
      });
      if (!compliance.valid) continue;

      // 상위권 구단(우승도전)은 즉시전력감 영입을 위해 유망주 + 차기 지명권 패키지 제안 가능 (실제 보유 지명권만 제안)
      let offerDraftPickRound: 1 | 2 | 3 | null = null;
      if (
        (stance === '우승도전' || myStance === '리빌딩') &&
        reqVal >= 58 &&
        offerCash >= 2 &&
        rng.next() < 0.42
      ) {
        const desiredRound: 2 | 3 = reqVal >= 76 ? 2 : 3;
        if (doesTeamOwnUpcomingDraftPick(career, fromTeamId, desiredRound)) {
          offerDraftPickRound = desiredRound;
          offerCash = Math.max(0, Number((offerCash - (offerDraftPickRound === 2 ? 2.5 : 1.5)).toFixed(1)));
        }
      }

      const fromName = KBO_TEAMS[fromTeamId].shortName;
      const pickNote = offerDraftPickRound ? ` (차기 ${offerDraftPickRound}R 지명권 포함)` : '';
      const stancePitch =
        requestedPlayer.tradeRequested
          ? `${requestedPlayer.name} 선수의 이적 요청 소식을 접하고 즉시 영입 패키지를 제안합니다.${pickNote}`
          : stance === '우승도전'
          ? `가을야구 우승 즉시전력감 보강을 위해 ${requestedPlayer.position} 자원 ${requestedPlayer.name} 영입을 희망합니다.${pickNote}`
          : stance === '리빌딩'
          ? requestedPlayer.age <= 26
            ? `중장기 리빌딩 핵심 유망주 확보를 위해 ${requestedPlayer.name}(${requestedPlayer.age}세) 영입을 적극 타진합니다.${pickNote}`
            : `전력 뎁스 보강 및 로스터 재편을 위해 ${requestedPlayer.position} 자원 ${requestedPlayer.name} 영입을 제안합니다.${pickNote}`
          : `양 구단의 포지션 취약점을 상호 보완할 수 있는 균형 트레이드 제안입니다.${pickNote}`;

      const expiresRound =
        career.phase === 'OFFSEASON'
          ? 144
          : Math.min(Math.max(deadlineRound, career.gamesPlayed), career.gamesPlayed + 9);

      const builtOffer: IncomingTradeOffer = {
        id: `in-trade-${career.season}-${career.gamesPlayed}-${fromTeamId}-${rng.int(1000, 9999)}`,
        fromTeamId,
        createdDate: dateStr,
        expiresRound,
        offerPlayerIds: offerPlayers.map((p) => p.id),
        requestPlayerIds: [requestedPlayer.id],
        offerCashBillion: offerCash,
        offerDraftPickRound,
        reason: `[${fromName} 단장실] ${stancePitch}`,
        aiStance: stance,
        status: '대기',
      };
      if (!isPendingOfferStillValidAndRealistic(career, builtOffer)) continue;
      return builtOffer;
    }
  }

  return null;
}

/**
 * 정규시즌 3연전 종료 또는 오프시즌 전환 시 만료 제안을 정리하고 타 구단 트레이드 제안을 자동 수신합니다.
 */
export function refreshIncomingTradeOffers(
  career: CareerSave,
  rng: SeededRng,
  dateStr: string
): IncomingTradeOffer | null {
  ensureDeepFranchiseState(career);
  if (!career.incomingTradeOffers) career.incomingTradeOffers = [];

  // Expire outdated, invalid, or legacy unrealistic pending offers
  pruneInvalidPendingIncomingOffersInPlace(career);

  const tradeWin = getTradeWindowStatus(career, dateStr);
  if (!tradeWin.isOpen) return null;

  const activePending = getPendingIncomingTradeOffers(career);
  const maxPending = tradeWin.isDeadlineWeek ? 4 : 3;
  if (activePending.length >= maxPending) return null;

  const hasTradeRequester = Object.values(career.players).some(
    (p) => p.teamId === career.playerTeamId && p.tradeRequested && isPlayerTradeable(career, p)
  );
  // 현실 KBO 트레이드 문의 빈도 (마감 임박·오프시즌 위주로 의미 있는 제안만 수신)
  const baseProb =
    career.phase === 'OFFSEASON'
      ? 0.45
      : tradeWin.isDeadlineUrgent
      ? 0.58
      : tradeWin.isDeadlineWeek
      ? 0.44
      : tradeWin.isDeadlineApproaching
      ? 0.28
      : 0.14;
  const triggerProb = hasTradeRequester ? Math.max(baseProb, 0.46) : baseProb;
  if (rng.next() > triggerProb) return null;

  const activeTeams = new Set<TeamId>(activePending.map((o) => o.fromTeamId));
  const created = craftSingleIncomingOffer(career, rng, dateStr, activeTeams);
  if (!created) return null;

  career.incomingTradeOffers.unshift(created);
  // Keep history bounded while preserving every valid pending offer
  trimIncomingTradeOffersHistoryInPlace(career, 20);

  const reqNames = created.requestPlayerIds.map((id) => career.players[id]?.name ?? '').join('·');
  const offParts = [
    ...created.offerPlayerIds.map((id) => career.players[id]?.name ?? '').filter(Boolean),
    ...(created.offerDraftPickRound ? [`차기 ${created.offerDraftPickRound}R 지명권`] : []),
  ];
  const offNames = offParts.length > 0 ? offParts.join('·') : '현금';
  if (!career.newsFeed) career.newsFeed = [];
  career.newsFeed.unshift({
    id: `news-in-trade-${Date.now()}-${created.id}`,
    date: dateStr,
    season: getIncomingTradeSeason(career),
    category: '이적·계약',
    headline: `[트레이드 제안 수신] ${KBO_TEAMS[created.fromTeamId].shortName}, ${reqNames} 영입 공식 제안`,
    body: `${KBO_TEAMS[created.fromTeamId].name}이(가) ${offNames}${
      created.offerCashBillion > 0 && offParts.length > 0 ? ` + 현금 ${created.offerCashBillion}억` : created.offerCashBillion > 0 ? ` ${created.offerCashBillion}억` : ''
    } 카드로 ${reqNames} 트레이드를 요청했습니다. [계약·FA·트레이드] 탭에서 수락·역제안·거절할 수 있습니다.`,
    teamId: career.playerTeamId,
    isHighlight: true,
  });

  return created;
}

/**
 * 사용자가 직접 타 구단 단장실에 트레이드 문의를 띄워 즉시 1~2건의 트레이드 제안을 수신합니다.
 */
export function solicitIncomingTradeOffers(
  career: CareerSave,
  wantedPosition?: WantedTradePosition | null
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  newOffers: IncomingTradeOffer[];
} {
  if (!isIncomingTradeWindowOpen(career)) {
    throw new Error('현재 트레이드 마감 이후이거나 포스트시즌 기간이어서 타 구단 제안을 받을 수 없습니다.');
  }
  const backupSnapshot: CareerSave = career;
  const next: CareerSave = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  if (!next.incomingTradeOffers) next.incomingTradeOffers = [];

  // 보이지 않는 유령/트레이드불가 대기 제안을 먼저 만료 정리해 실제 빈 슬롯을 정확히 확보
  pruneInvalidPendingIncomingOffersInPlace(next);

  const rng = new SeededRng((next.rngState || 12345) + Date.now() % 100000);
  const dateStr = getCurrentCareerDate(next).isoDate;

  const visiblePending = getPendingIncomingTradeOffers(next);
  const existingTeams = new Set<TeamId>(visiblePending.map((o) => o.fromTeamId));

  const tradeableCount = Object.values(next.players).filter(
    (p) => p.teamId === next.playerTeamId && isPlayerTradeable(next, p)
  ).length;
  if (tradeableCount === 0) {
    throw new Error('현재 트레이드 가능한 소속 선수가 없습니다. 트레이드 불가 설정을 일부 해제한 뒤 다시 시도해 주세요.');
  }
  if (existingTeams.size >= getActiveTeamIds(career).length - 1) {
    throw new Error('전 구단(9개 구단)으로부터 이미 트레이드 제안이 도착해 있습니다. 기존 대기 제안을 먼저 처리하세요.');
  }

  const newOffers: IncomingTradeOffer[] = [];
  const targetCount = Math.max(1, 2 - existingTeams.size);
  // 여러 구단·선수 조합을 탐색해 실제로 화면에 표시되고 성사 가능한 현실적 제안만 생성
  const maxAttempts = wantedPosition ? 48 : 24;
  for (let attempt = 0; attempt < maxAttempts && newOffers.length < targetCount; attempt++) {
    const offer = craftSingleIncomingOffer(next, rng, dateStr, existingTeams, wantedPosition);
    if (offer && isPendingOfferStillValidAndRealistic(next, offer)) {
      existingTeams.add(offer.fromTeamId);
      next.incomingTradeOffers.unshift(offer);
      newOffers.push(offer);
    }
  }

  trimIncomingTradeOffersHistoryInPlace(next, 24);

  if (newOffers.length === 0) {
    if (wantedPosition) {
      throw new Error(`${WANTED_TRADE_POSITION_LABEL[wantedPosition]} 선수를 내줄 수 있는 구단을 찾지 못했습니다. 다른 포지션을 고르거나 '상관없음'으로 다시 시도해 주세요.`);
    }
    throw new Error('현재 남은 트레이드 가능 선수들과 조건이 맞는 타 구단 제안을 찾지 못했습니다. 트레이드 불가 설정이나 기존 대기 제안을 확인해 주세요.');
  }

  next.rngState = rng.getState();
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, newOffers };
}

/**
 * 타 구단의 트레이드 제안을 수락해 즉시 선수 및 현금을 교환합니다.
 */
export function acceptIncomingTradeOffer(
  career: CareerSave,
  offerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; summary: string } {
  const backupSnapshot: CareerSave = career;
  const next: CareerSave = cloneCareerState(career);
  ensureDeepFranchiseState(next);

  const offer = (next.incomingTradeOffers ?? []).find((o) => o.id === offerId);
  if (!offer || offer.status !== '대기') {
    throw new Error('유효한 대기 상태의 트레이드 제안이 아닙니다.');
  }
  if (!isIncomingTradeWindowOpen(next)) {
    offer.status = '만료';
    throw new Error('트레이드 마감 이후에는 제안을 수락할 수 없습니다.');
  }
  if (!isPendingOfferStillValidAndRealistic(next, offer)) {
    offer.status = '만료';
    throw new Error('현실 KBO 기준 또는 선수 상태 변화로 인해 더 이상 유효하지 않은 트레이드 제안입니다.');
  }

  const compliance = validateTradeCompliance(next, {
    targetTeamId: offer.fromTeamId,
    myPlayerIds: offer.requestPlayerIds,
    theirPlayerIds: offer.offerPlayerIds,
  });
  if (!compliance.valid) {
    throw new Error(compliance.reason ?? 'KBO 트레이드 규정에 위배됩니다.');
  }
  for (const pid of [...offer.requestPlayerIds, ...offer.offerPlayerIds]) {
    const p = next.players[pid];
    if (!p) continue;
    const legendGate = evaluateLegendTradeAvailability(next, p);
    if (legendGate.isLegend && !legendGate.available) {
      throw new Error(legendGate.reason);
    }
  }

  const myTeamId = next.playerTeamId;
  const fromTeamId = offer.fromTeamId;

  const giveNames: string[] = [];
  const recvNames: string[] = [];
  const incomingFirstTeamQueue: Array<{ pid: string; toTeam: TeamId; ability: number }> = [];

  for (const pid of offer.requestPlayerIds) {
    const p = next.players[pid];
    if (!p || p.teamId !== myTeamId) {
      throw new Error('요청 선수가 더 이상 우리 구단 소속이 아닙니다.');
    }
    giveNames.push(p.name);
    applyFranchiseStarTransferConsequencesInPlace(next, p, myTeamId, fromTeamId, '트레이드');
    if (next.competitiveBalance?.clubs?.[myTeamId]?.exceptionPlayerId === pid) {
      next.competitiveBalance.clubs[myTeamId].exceptionPlayerId = null;
    }
    if (next.pendingFaProtection?.protectedIds?.includes(pid)) {
      next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== pid);
    }
    prunePlayerFromPendingFaCompensationPicksInPlace(next, pid);
    cancelActiveMlbPostingsForPlayerInPlace(
      next,
      pid,
      '트레이드 이적으로 인해 진행 중이던 MLB 포스팅 공시가 자동 취소되었습니다.'
    );
    p.userTradeBlocked = undefined;
    next.teams[myTeamId].lineupOrder = next.teams[myTeamId].lineupOrder.filter((id) => id !== pid);
    next.teams[myTeamId].benchOrder = next.teams[myTeamId].benchOrder.filter((id) => id !== pid);
    next.teams[myTeamId].rotationOrder = next.teams[myTeamId].rotationOrder.filter((id) => id !== pid);
    next.teams[myTeamId].bullpenOrder = next.teams[myTeamId].bullpenOrder.filter((id) => id !== pid);

    const tradeDateIso = getCurrentCareerDate(next).isoDate;
    const tradeSeason = getIncomingTradeSeason(next);
    p.teamId = fromTeamId;
    p.clubTenureSeasons = 1;
    p.acquiredRound = next.gamesPlayed;
    p.acquiredSeason = tradeSeason;
    resetPlayerDissatisfactionOnTransferInPlace(next, p, '트레이드');
    appendPlayerTeamHistoryInPlace(
      p,
      fromTeamId,
      tradeSeason,
      `${KBO_TEAMS[myTeamId].shortName}→${KBO_TEAMS[fromTeamId].shortName} 트레이드`,
      {
        transferDate: tradeDateIso,
        moveType: '트레이드',
        fromTeamId: myTeamId,
      }
    );
    if (next.teams[myTeamId].lineupPositions) delete next.teams[myTeamId].lineupPositions[pid];
    cancelActiveMlbPostingsForPlayerInPlace(
      next,
      pid,
      '트레이드 이적으로 인해 진행 중이던 MLB 포스팅 공시가 자동 취소되었습니다.'
    );
    reassignNonConflictingUniformNumber(next, p, fromTeamId);

    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `trade-inc-${offer.id}-${pid}-${fromTeamId}`,
        season: tradeSeason,
        date: tradeDateIso,
        category: '트레이드',
        playerId: pid,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: KBO_TEAMS[myTeamId].shortName,
        acquiringTeamId: fromTeamId,
        contractAmountLabel: `기존 계약 승계 (연 ${p.contract.annualSalary}억)`,
        note: `${KBO_TEAMS[myTeamId].shortName}↔${KBO_TEAMS[fromTeamId].shortName} 트레이드`,
      },
      { pushNewsAlert: false }
    );

    if (p.rosterTier === '1군') {
      // 양 구단 이탈을 먼저 반영한 뒤 1군 정원을 판정하기 위해 임시 대기 처리
      p.rosterTier = '2군';
      p.gameDayActive = false;
      incomingFirstTeamQueue.push({ pid, toTeam: fromTeamId, ability: p.ability });
    }
  }

  for (const pid of offer.offerPlayerIds) {
    const p = next.players[pid];
    if (!p || p.teamId !== fromTeamId) {
      throw new Error('상대 제시 선수가 더 이상 상대 구단 소속이 아닙니다.');
    }
    recvNames.push(p.name);
    applyFranchiseStarTransferConsequencesInPlace(next, p, fromTeamId, myTeamId, '트레이드');
    if (next.competitiveBalance?.clubs?.[fromTeamId]?.exceptionPlayerId === pid) {
      next.competitiveBalance.clubs[fromTeamId].exceptionPlayerId = null;
    }
    if (next.pendingFaProtection?.protectedIds?.includes(pid)) {
      next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== pid);
    }
    prunePlayerFromPendingFaCompensationPicksInPlace(next, pid);
    cancelActiveMlbPostingsForPlayerInPlace(
      next,
      pid,
      '트레이드 이적으로 인해 진행 중이던 MLB 포스팅 공시가 자동 취소되었습니다.'
    );
    p.userTradeBlocked = undefined;
    next.teams[fromTeamId].lineupOrder = next.teams[fromTeamId].lineupOrder.filter((id) => id !== pid);
    next.teams[fromTeamId].benchOrder = next.teams[fromTeamId].benchOrder.filter((id) => id !== pid);
    next.teams[fromTeamId].rotationOrder = next.teams[fromTeamId].rotationOrder.filter((id) => id !== pid);
    next.teams[fromTeamId].bullpenOrder = next.teams[fromTeamId].bullpenOrder.filter((id) => id !== pid);

    const recvTradeDateIso = getCurrentCareerDate(next).isoDate;
    const recvTradeSeason = getIncomingTradeSeason(next);
    p.teamId = myTeamId;
    p.clubTenureSeasons = 1;
    p.acquiredRound = next.gamesPlayed;
    p.acquiredSeason = recvTradeSeason;
    resetPlayerDissatisfactionOnTransferInPlace(next, p, '트레이드');
    appendPlayerTeamHistoryInPlace(
      p,
      myTeamId,
      recvTradeSeason,
      `${KBO_TEAMS[fromTeamId].shortName}→${KBO_TEAMS[myTeamId].shortName} 트레이드`,
      {
        transferDate: recvTradeDateIso,
        moveType: '트레이드',
        fromTeamId,
      }
    );
    if (next.teams[fromTeamId].lineupPositions) delete next.teams[fromTeamId].lineupPositions[pid];
    reassignNonConflictingUniformNumber(next, p, myTeamId);

    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `trade-inc-${offer.id}-${pid}-${myTeamId}`,
        season: recvTradeSeason,
        date: recvTradeDateIso,
        category: '트레이드',
        playerId: pid,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: KBO_TEAMS[fromTeamId].shortName,
        acquiringTeamId: myTeamId,
        contractAmountLabel: `기존 계약 승계 (연 ${p.contract.annualSalary}억)`,
        note: `${KBO_TEAMS[fromTeamId].shortName} 제안 수락 트레이드`,
      },
      { pushNewsAlert: false }
    );

    if (p.rosterTier === '1군') {
      p.rosterTier = '2군';
      p.gameDayActive = false;
      incomingFirstTeamQueue.push({ pid, toTeam: myTeamId, ability: p.ability });
    }
  }

  // 양측 선수 이동 완료 후 목적지 1군 정원(30/28 또는 9월 34/32) 판정 및 1군 배열 편성
  const curIsoAfterMove = getCurrentCareerDate(next).isoDate;
  const { maxRegistered: maxRegAfterMove, maxGameDayActive: maxActAfterMove } = getKboFirstTeamLimits(next, curIsoAfterMove);
  incomingFirstTeamQueue
    .sort((a, b) => b.ability - a.ability)
    .forEach(({ pid, toTeam }) => {
      const p = next.players[pid];
      if (!p || p.teamId !== toTeam) return;
      const dest1st = Object.values(next.players).filter(
        (pl) => pl.teamId === toTeam && pl.rosterTier === '1군' && pl.id !== pid
      );
      if (dest1st.length >= maxRegAfterMove) {
        p.rosterTier = '2군';
        p.gameDayActive = false;
      } else {
        p.rosterTier = '1군';
        // 트레이드 영입 1군 선수는 출장 정원이 가득 차도 같은 역할 비주전 1명과 교체해 바로 출장 가능하게 함
        if (!p.injury) {
          freeGameDayActiveSlotInPlace(next, toTeam, pid, maxActAfterMove);
        }
        const destActive = dest1st.filter((pl) => pl.gameDayActive).length;
        p.gameDayActive = !p.injury && destActive < maxActAfterMove;
        if (p.role === '투수') {
          if (p.pitchRole === '선발' && next.teams[toTeam].rotationOrder.length < 5) {
            next.teams[toTeam].rotationOrder.push(pid);
          } else {
            next.teams[toTeam].bullpenOrder.push(pid);
          }
        } else {
          next.teams[toTeam].benchOrder.push(pid);
        }
      }
    });

  // Credit incoming cash & draft pick to user club
  if (offer.offerCashBillion > 0) {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number(
        (next.finances.cashBalanceBillion + offer.offerCashBillion).toFixed(2)
      );
      if (next.finances.cashBalanceBillion >= 0) {
        next.finances.spendingFrozenReason = null;
        next.finances.cumulativeDeficitBillion = 0;
      }
      autoSettleUnpaidObligationsInPlace(next, {
        dateIso: getCurrentCareerDate(next).isoDate,
        logSummary: false,
      });
    }
    next.finances.seasonRevenueBillion = Number(
      (next.finances.seasonRevenueBillion + offer.offerCashBillion).toFixed(2)
    );
    adjustAiClubFinancesInPlace(next, fromTeamId, -offer.offerCashBillion);
  }
  if (offer.offerDraftPickRound) {
    recordDraftPickTradeInPlace(
      next,
      offer.offerDraftPickRound,
      fromTeamId,
      myTeamId,
      getCurrentCareerDate(next).isoDate
    );
  }

  // Ensure both clubs maintain valid 9-man healthy lineups, non-empty rotation & unique positions after uneven trades
  const incLimits = getKboFirstTeamLimits(next, getCurrentCareerDate(next).isoDate);
  const refillTeamLineupInPlace = (tid: TeamId) => {
    const team = next.teams[tid];
    if (!team) return;
    const cur1st = Object.values(next.players).filter(
      (pl) => pl.teamId === tid && pl.rosterTier === '1군'
    );
    let cur1stCount = cur1st.length;
    let curActiveCount = cur1st.filter((pl) => pl.gameDayActive).length;

    if (team.lineupOrder.length < 9) {
      const availableBench = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '타자' &&
            p.rosterTier === '1군' &&
            !p.injury &&
            !isMilitaryServing(p.militaryStatus) &&
            !team.lineupOrder.includes(p.id)
        )
        .sort((a, b) => b.ability - a.ability);
      for (const b of availableBench) {
        if (team.lineupOrder.length >= 9) break;
        team.lineupOrder.push(b.id);
        team.benchOrder = team.benchOrder.filter((id) => id !== b.id);
        team.lineupPositions[b.id] = b.position;
      }
    }
    if (team.lineupOrder.length < 9) {
      const farmBatters = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '타자' &&
            p.rosterTier === '2군' &&
            !p.injury &&
            !isMilitaryServing(p.militaryStatus) &&
            !p.overseasTrainingLocation &&
            !team.lineupOrder.includes(p.id)
        )
        .sort((a, b) => b.ability - a.ability);
      for (const fb of farmBatters) {
        if (team.lineupOrder.length >= 9) break;
        if (cur1stCount >= incLimits.maxRegistered) {
          // 1군 정원 포화 시 선발·로테이션 외 최하위 1군 자원을 2군으로 내려 타순 9인 공간 확보
          const demoteForSlot = Object.values(next.players)
            .filter(
              (pl) =>
                pl.teamId === tid &&
                pl.rosterTier === '1군' &&
                !team.lineupOrder.includes(pl.id) &&
                !team.rotationOrder.includes(pl.id)
            )
            .sort((a, b) => a.ability - b.ability)[0];
          if (!demoteForSlot) break;
          demoteForSlot.rosterTier = '2군';
          if (demoteForSlot.gameDayActive) curActiveCount = Math.max(0, curActiveCount - 1);
          demoteForSlot.gameDayActive = false;
          team.benchOrder = team.benchOrder.filter((id) => id !== demoteForSlot.id);
          team.bullpenOrder = team.bullpenOrder.filter((id) => id !== demoteForSlot.id);
          cur1stCount = Math.max(0, cur1stCount - 1);
        }
        fb.rosterTier = '1군';
        fb.gameDayActive = curActiveCount < incLimits.maxGameDayActive;
        cur1stCount++;
        if (fb.gameDayActive) curActiveCount++;
        team.lineupOrder.push(fb.id);
        team.lineupPositions[fb.id] = fb.position;
      }
    }
    if (team.rotationOrder.length === 0) {
      const firstSp = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '투수' &&
            p.rosterTier === '1군' &&
            !p.injury &&
            !isMilitaryServing(p.militaryStatus)
        )
        .sort((a, b) => (b.position === 'SP' ? 1 : 0) - (a.position === 'SP' ? 1 : 0) || b.ability - a.ability)[0];
      if (firstSp) {
        team.bullpenOrder = team.bullpenOrder.filter((id) => id !== firstSp.id);
        team.rotationOrder.push(firstSp.id);
      } else if (cur1stCount < incLimits.maxRegistered) {
        const farmSp = Object.values(next.players)
          .filter(
            (p) =>
              p.teamId === tid &&
              p.role === '투수' &&
              p.rosterTier === '2군' &&
              !p.injury &&
              !isMilitaryServing(p.militaryStatus) &&
              !p.overseasTrainingLocation
          )
          .sort((a, b) => (b.position === 'SP' ? 1 : 0) - (a.position === 'SP' ? 1 : 0) || b.ability - a.ability)[0];
        if (farmSp) {
          farmSp.rosterTier = '1군';
          farmSp.gameDayActive = curActiveCount < incLimits.maxGameDayActive;
          team.rotationOrder.push(farmSp.id);
        }
      }
    }
    reconcileTeamLineupPositionsInPlace(next, tid);
  };
  refillTeamLineupInPlace(myTeamId);
  refillTeamLineupInPlace(fromTeamId);
  // 다대일 트레이드로 AI 구단 정식선수(1군+2군)가 68명 초과 시 비영입 2군 최하위 국내 자원 육성 전환
  const tradedInAiSet = new Set(offer.requestPlayerIds);
  const aiOfficialAfterInc = Object.values(next.players).filter(
    (pl) =>
      pl.teamId === fromTeamId &&
      (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
      !isMilitaryServing(pl.militaryStatus)
  );
  if (aiOfficialAfterInc.length > 68) {
    const aiOverflow = aiOfficialAfterInc.length - 68;
    const trimCandidates = aiOfficialAfterInc
      .filter((pl) => pl.rosterTier === '2군' && pl.category === '국내' && !tradedInAiSet.has(pl.id))
      .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
    for (const dp of trimCandidates.slice(0, aiOverflow)) {
      dp.rosterTier = '육성';
      dp.gameDayActive = false;
      reassignNonConflictingUniformNumber(next, dp, fromTeamId);
    }
  }

  offer.status = '수락';
  // Expire any other pending offers involving the moved players & clean up trade block / captains immediately
  const movedSet = new Set([...offer.requestPlayerIds, ...offer.offerPlayerIds]);
  if (next.tradeBlock?.playerIds?.length) {
    next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => !movedSet.has(id));
  }
  syncActingCaptainInPlace(next, myTeamId, true);
  syncActingCaptainInPlace(next, fromTeamId, false);
  for (const other of next.incomingTradeOffers ?? []) {
    if (other.id !== offer.id && other.status === '대기') {
      if (
        other.requestPlayerIds.some((id) => movedSet.has(id)) ||
        other.offerPlayerIds.some((id) => movedSet.has(id))
      ) {
        other.status = '만료';
      }
    }
  }

  const dateStr = getCurrentCareerDate(next).isoDate;

  const summary = `${KBO_TEAMS[fromTeamId].shortName} 트레이드 제안 수락: 영입 [${recvNames.join(', ')}${
    offer.offerCashBillion > 0 ? ` + 현금 ${offer.offerCashBillion}억` : ''
  }] ↔ 이적 [${giveNames.join(', ')}]`;

  next.transactionLogs.unshift({
    id: `tx-in-trade-${Date.now()}`,
    date: dateStr,
    type: '트레이드',
    teamId: myTeamId,
    summary,
  });

  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-in-trade-done-${Date.now()}`,
    date: dateStr,
    season: getIncomingTradeSeason(next),
    category: '이적·계약',
    headline: `[트레이드 성사] ${KBO_TEAMS[myTeamId].shortName}·${KBO_TEAMS[fromTeamId].shortName}, ${recvNames.join('·')} ↔ ${giveNames.join('·')} 맞트레이드`,
    body: `${KBO_TEAMS[fromTeamId].name}의 공식 트레이드 제안을 ${KBO_TEAMS[myTeamId].name} 단장실이 수락하며 트레이드가 최종 확정되었습니다.`,
    teamId: myTeamId,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, summary };
}

/**
 * 타 구단의 트레이드 제안을 거절합니다.
 */
export function rejectIncomingTradeOffer(
  career: CareerSave,
  offerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot: CareerSave = career;
  const next: CareerSave = cloneCareerState(career);
  const offer = (next.incomingTradeOffers ?? []).find((o) => o.id === offerId);
  if (!offer) throw new Error('해당 트레이드 제안을 찾을 수 없습니다.');
  offer.status = '거절';
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export const MAX_TRADE_BLOCK_PLAYERS = 5;
export const MAX_TRADE_BLOCK_PACKAGE_PLAYERS = 4;

export const TRADE_BLOCK_PREFERENCES: TradeBlockPreference[] = [
  '유망주 패키지',
  '즉시전력 선발',
  '필승 불펜',
  '타선 보강',
  '지명권 포함',
];

export const TRADE_BLOCK_MODES: TradeBlockMode[] = ['개별 매물', '다대일 패키지'];

export function togglePlayerOnTradeBlock(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; added: boolean } {
  const p = career.players[playerId];
  if (!p || p.teamId !== career.playerTeamId) {
    throw new Error('우리 구단 소속 선수만 트레이드 블록에 등록할 수 있습니다.');
  }
  const curIds = (career.tradeBlock?.playerIds ?? []).filter((id) => {
    const pl = career.players[id];
    return (
      pl?.teamId === career.playerTeamId &&
      pl.rosterTier !== '은퇴' &&
      pl.rosterTier !== '해외이적' &&
      pl.rosterTier !== 'FA' &&
      pl.rosterTier !== '제외후보'
    );
  });
  const exists = curIds.includes(playerId);
  if (!exists) {
    if (curIds.length >= MAX_TRADE_BLOCK_PLAYERS) {
      throw new Error(`트레이드 블록에는 최대 ${MAX_TRADE_BLOCK_PLAYERS}명까지 등록할 수 있습니다.`);
    }
    const blockReason = getTradeBlockIneligibilityReason(career, p);
    if (blockReason) {
      throw new Error(`트레이드 블록 등록 불가: ${blockReason}`);
    }
  }

  const next = cloneCareerState(career);
  const dateStr = getCurrentCareerDate(next).isoDate;
  const nextIds = exists ? curIds.filter((id) => id !== playerId) : [...curIds, playerId];
  next.tradeBlock = {
    playerIds: nextIds,
    preference: next.tradeBlock?.preference ?? '유망주 패키지',
    mode: next.tradeBlock?.mode ?? '개별 매물',
    updatedDate: dateStr,
  };
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, added: !exists };
}

export function setTradeBlockPreference(
  career: CareerSave,
  preference: TradeBlockPreference
): CareerSave {
  const next = cloneCareerState(career);
  next.tradeBlock = {
    playerIds: (next.tradeBlock?.playerIds ?? []).filter((id) => {
      const pl = next.players[id];
      return (
        pl?.teamId === next.playerTeamId &&
        pl.rosterTier !== '은퇴' &&
        pl.rosterTier !== '해외이적' &&
        pl.rosterTier !== 'FA' &&
        pl.rosterTier !== '제외후보'
      );
    }),
    preference,
    mode: next.tradeBlock?.mode ?? '개별 매물',
    updatedDate: getCurrentCareerDate(next).isoDate,
  };
  next.updatedAt = new Date().toISOString();
  return next;
}

export function setTradeBlockMode(
  career: CareerSave,
  mode: TradeBlockMode
): CareerSave {
  const next = cloneCareerState(career);
  next.tradeBlock = {
    playerIds: (next.tradeBlock?.playerIds ?? []).filter((id) => {
      const pl = next.players[id];
      return (
        pl?.teamId === next.playerTeamId &&
        pl.rosterTier !== '은퇴' &&
        pl.rosterTier !== '해외이적' &&
        pl.rosterTier !== 'FA' &&
        pl.rosterTier !== '제외후보'
      );
    }),
    preference: next.tradeBlock?.preference ?? '유망주 패키지',
    mode,
    updatedDate: getCurrentCareerDate(next).isoDate,
  };
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 희망 대가 조건에 실제로 맞는 선수인지 판정합니다. 오퍼의 핵심 선수는 반드시 이 조건을 통과해야 합니다.
 * ('지명권 포함'은 선수가 아니라 지명권 동봉 여부로 거르므로 여기서는 모두 통과)
 */
export function matchesTradeBlockPreference(
  pref: TradeBlockPreference,
  p: Player
): boolean {
  const isStarter = p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발');
  switch (pref) {
    case '유망주 패키지':
      return p.age <= 25 && p.potential >= 70 && p.potential - p.ability >= 5;
    case '즉시전력 선발':
      return isStarter;
    case '필승 불펜':
      return p.role === '투수' && !isStarter;
    case '타선 보강':
      return p.role === '타자';
    default:
      return true;
  }
}

/** 새로 모집하면 이전 모집에서 받은 대기 오퍼를 정리합니다. (구단이 계속 '대기'로 묶여 다음 모집에서 빠지는 현상 방지) */
function expirePendingTradeBlockOffersInPlace(career: CareerSave): void {
  for (const o of career.incomingTradeOffers ?? []) {
    if (o.status === '대기' && o.id.startsWith('tb-offer-')) o.status = '만료';
  }
}

/**
 * 트레이드 블록에 공개한 우리 선수들을 대상으로 타 구단 2~4곳의 경쟁 오퍼를 즉시 생성합니다.
 * - '개별 매물' 모드: 등록 선수를 개별 매물로 각각 오퍼 모집
 * - '다대일 패키지' 모드: 등록 선수 2~4명을 한 묶음 패키지로 타 구단 핵심 1명 영입(N:1) 오퍼 모집
 */
export function solicitTradeBlockCompetingOffers(
  career: CareerSave,
  overrideMode?: TradeBlockMode
): { nextCareer: CareerSave; backupSnapshot: CareerSave; newOffers: IncomingTradeOffer[] } {
  const dateStr = getCurrentCareerDate(career).isoDate;
  const tradeWin = getTradeWindowStatus(career, dateStr);
  if (!tradeWin.isOpen) {
    throw new Error('현재 트레이드 마감 기간으로 트레이드 블록 오퍼를 받을 수 없습니다.');
  }

  const mode: TradeBlockMode = overrideMode ?? career.tradeBlock?.mode ?? '개별 매물';

  const rawBlockIds = (career.tradeBlock?.playerIds ?? []).filter((id) => {
    const p = career.players[id];
    return Boolean(p && p.teamId === career.playerTeamId);
  });
  if (rawBlockIds.length === 0) {
    throw new Error('트레이드 블록에 최소 1명 이상의 선수를 먼저 등록하세요.');
  }
  const blockIds = rawBlockIds.filter((id) => {
    const p = career.players[id];
    return Boolean(p && isBasicTradeEligible(career, p));
  });
  if (blockIds.length === 0) {
    const firstBlocked = career.players[rawBlockIds[0]];
    const reason = firstBlocked ? getTradeBlockIneligibilityReason(career, firstBlocked) : null;
    throw new Error(
      reason
        ? `등록된 선수가 트레이드 불가 상태입니다 (${reason}). 트레이드 가능한 선수를 등록해 주세요.`
        : '등록된 선수 중 현재 트레이드 가능한 선수가 없습니다. 트레이드 불가 선수를 제외하고 다시 시도하세요.'
    );
  }
  if (mode === '다대일 패키지' && blockIds.length < 2) {
    throw new Error(
      `다대일 패키지 오퍼를 모집하려면 트레이드 블록에 최소 2명(최대 ${MAX_TRADE_BLOCK_PACKAGE_PLAYERS}명)의 트레이드 가능 선수를 등록하세요.`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  if (!next.incomingTradeOffers) next.incomingTradeOffers = [];
  // 보이지 않는 유령/트레이드불가 대기 제안을 먼저 정리해 수신함 슬롯 점유를 원천 방지
  pruneInvalidPendingIncomingOffersInPlace(next);
  expirePendingTradeBlockOffersInPlace(next);

  const pref: TradeBlockPreference = next.tradeBlock?.preference ?? '유망주 패키지';
  const rng = new SeededRng(
    (next.seed ^ (next.gamesPlayed * 2654435761) ^ Date.now()) >>> 0
  );

  const rivals = getActiveTeamIds(next).filter((t) => t !== next.playerTeamId).sort(() => rng.next() - 0.5);
  const usedTeams = new Set<TeamId>(
    (next.incomingTradeOffers ?? [])
      .filter((o) => o.status === '대기')
      .map((o) => o.fromTeamId)
  );
  const newOffers: IncomingTradeOffer[] = [];
  const deadlineRound = getScheduleTradeDeadlineRound(next);

  if (mode === '다대일 패키지') {
    const packageIds = blockIds.slice(0, MAX_TRADE_BLOCK_PACKAGE_PLAYERS);
    const packagePlayers = packageIds
      .map((id) => next.players[id])
      .filter((p): p is Player => Boolean(p));
    const weightedPackageVal = computePackageWeightedMarketValue(next, packagePlayers);
    const reqVal = Math.round(weightedPackageVal * 0.9);
    const packageNamesText = packagePlayers.map((p) => p.name).join(' + ');

    for (const fromTeamId of rivals) {
      if (newOffers.length >= 4) break;
      if (usedTeams.has(fromTeamId)) continue;

      const stance = getClubStance(next, fromTeamId);
      const rivalPool = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === fromTeamId &&
            isAiOfferablePlayer(next, p) &&
            matchesTradeBlockPreference(pref, p) &&
            isRealisticAiOfferForPackage(packagePlayers, p, stance)
        )
        .map((p) => {
          const val = evaluatePlayerTradeValuationDetailed(next, p).homeClubValue;
          let prefBonus = 0;
          if (pref === '유망주 패키지' && p.age <= 24 && p.potential >= 78) prefBonus = 16;
          else if (pref === '지명권 포함' && p.age <= 27) prefBonus = 10;
          return {
            p,
            val,
            sortScore: prefBonus + Math.min(val, reqVal) * 0.35 - Math.abs(val - reqVal) * 0.75,
          };
        })
        .sort((a, b) => b.sortScore - a.sortScore);

      if (rivalPool.length === 0) continue;

      // 다대일 패키지 대가로 상대 구단의 확실한 단일 핵심 자원 1명 선택
      // '지명권 포함'은 지명권 가치를 뺀 범위에서 선수를 고르고, 지명권이 없는 구단은 제외
      const wantsPick = pref === '지명권 포함';
      if (wantsPick && !doesTeamOwnUpcomingDraftPick(next, fromTeamId, 3)) continue;
      const maxPrimaryVal = wantsPick ? reqVal * 1.06 - 9 : reqVal * 1.06;
      const primary = rivalPool.find((x) => x.val >= reqVal * 0.45 && x.val <= maxPrimaryVal);
      if (!primary) continue;

      const singleOffer = primary.p;
      let pkgVal = primary.val;
      let offerCash = 0;
      let offerDraftPickRound: 1 | 2 | 3 | null = null;

      if (wantsPick || (pkgVal < reqVal * 0.88 && reqVal >= 58)) {
        let desiredRound: 2 | 3 = reqVal >= 90 && pkgVal <= reqVal * 0.78 ? 2 : 3;
        if (wantsPick && !doesTeamOwnUpcomingDraftPick(next, fromTeamId, desiredRound)) desiredRound = 3;
        if (doesTeamOwnUpcomingDraftPick(next, fromTeamId, desiredRound)) {
          offerDraftPickRound = desiredRound;
          pkgVal += offerDraftPickRound === 2 ? 14 : 9;
        }
      }

      if (pkgVal < reqVal * 0.94) {
        offerCash = Math.min(5, Math.max(0.5, Number(((reqVal - pkgVal) * 0.14).toFixed(1))));
      }

      const compliance = validateTradeCompliance(next, {
        targetTeamId: fromTeamId,
        myPlayerIds: packageIds,
        theirPlayerIds: [singleOffer.id],
      });
      if (!compliance.valid) continue;

      const expiresRound =
        next.phase === 'OFFSEASON'
          ? 144
          : Math.min(Math.max(deadlineRound, next.gamesPlayed), next.gamesPlayed + 9);
      const pickNote = offerDraftPickRound ? ` + 차기 ${offerDraftPickRound}R 지명권` : '';
      const cashNote = offerCash > 0 ? ` + 현금 ${offerCash.toFixed(1)}억` : '';

      const offer: IncomingTradeOffer = {
        id: `tb-offer-pkg-${next.season}-${next.gamesPlayed}-${fromTeamId}-${rng.int(1000, 9999)}`,
        fromTeamId,
        createdDate: dateStr,
        expiresRound,
        offerPlayerIds: [singleOffer.id],
        requestPlayerIds: [...packageIds],
        offerCashBillion: offerCash,
        offerDraftPickRound,
        reason: `[다대일 패키지(${packagePlayers.length}:1) 경쟁 오퍼 · ${KBO_TEAMS[fromTeamId].shortName}] 공개된 패키지(${packageNamesText}) 영입을 위해 '${pref}' 조건에 맞춰 ${singleOffer.name}(${singleOffer.position}${pickNote}${cashNote})을 제시합니다.`,
        aiStance: stance,
        status: '대기',
      };

      if (!isPendingOfferStillValidAndRealistic(next, offer)) continue;

      usedTeams.add(fromTeamId);
      newOffers.push(offer);
      next.incomingTradeOffers.unshift(offer);
    }

    if (newOffers.length === 0) {
      throw new Error(
        `현재 다대일 패키지 매물에 '${pref}' 조건을 맞출 수 있는 구단이 없습니다. 패키지 구성이나 희망 대가를 조정해 보세요.`
      );
    }

    trimIncomingTradeOffersHistoryInPlace(next, 24);
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot, newOffers };
  }

  // 매물을 번갈아 배정하되, 그 매물로 조건이 안 맞는 구단은 다른 매물로도 한 번씩 검토
  const bidAttempts = blockIds.flatMap((_, shift) =>
    rivals.map((fromTeamId) => ({ fromTeamId, shift }))
  );
  for (const { fromTeamId, shift } of bidAttempts) {
    if (newOffers.length >= 4) break;
    if (usedTeams.has(fromTeamId)) continue;

    // Pick a block target player
    const targetId = blockIds[(newOffers.length + shift) % blockIds.length];
    const targetPlayer = next.players[targetId];
    if (!targetPlayer) continue;
    const stance = getClubStance(next, fromTeamId);
    // 트레이드 블록에 공개한 선수는 매도자 시장 할인(0.92x) + 타 구단 기준 시장가치(marketClubValue)로 평가
    // AI가 제시하는 자기 선수는 구단 내부 보호 프리미엄이 포함된 homeClubValue로 엄격히 산정!
    const reqVal = Math.round(
      evaluatePlayerTradeValuationDetailed(next, targetPlayer).marketClubValue * 0.92
    );

    const rivalPool = Object.values(next.players)
      .filter(
        (p) =>
          p.teamId === fromTeamId &&
          isAiOfferablePlayer(next, p) &&
          isRealisticAiOfferForTarget(targetPlayer, [p], stance)
      )
      .map((p) => {
        const val = evaluatePlayerTradeValuationDetailed(next, p).homeClubValue;
        let prefBonus = 0;
        if (pref === '유망주 패키지' && p.age <= 24 && p.potential >= 76) prefBonus = 14;
        else if (pref === '지명권 포함' && p.age <= 25) prefBonus = 9;
        return { p, val, sortScore: prefBonus - Math.abs(val - reqVal) * 0.85 };
      })
      .sort((a, b) => b.sortScore - a.sortScore);

    if (rivalPool.length === 0) continue;

    let offerPlayers: Player[] = [];
    let offerCash = 0;
    let offerDraftPickRound: 1 | 2 | 3 | null = null;

    // 1:1 또는 2:1 현실 패키지 구성 (AI는 시장가치 104%를 초과하는 에이스/스타 오버페이 절대 금지)
    // 핵심 선수는 희망 대가 조건을 반드시 충족. 조건에 맞는 선수가 적은 구단을 위해 하한을 한 단계 완화해 재탐색
    const wantsPick = pref === '지명권 포함';
    if (wantsPick && !doesTeamOwnUpcomingDraftPick(next, fromTeamId, 3)) continue;
    const maxPrimaryVal = wantsPick ? reqVal * 1.04 - 9 : reqVal * 1.04;
    const primaryPool = rivalPool.filter(
      (x) => matchesTradeBlockPreference(pref, x.p) && x.val <= maxPrimaryVal
    );
    const primary =
      primaryPool.find((x) => x.val >= reqVal * 0.55) ??
      primaryPool.find((x) => x.val >= reqVal * 0.4);
    if (!primary) continue;
    offerPlayers = [primary.p];
    let pkgVal = primary.val;

    if (pkgVal < reqVal * 0.85 && !wantsPick) {
      // 두 번째 선수도 가능하면 같은 조건에서 고르고, 없을 때만 다른 자원으로 채움
      const secondaryPool = [
        ...rivalPool.filter((x) => matchesTradeBlockPreference(pref, x.p)),
        ...rivalPool.filter((x) => !matchesTradeBlockPreference(pref, x.p)),
      ];
      const secondary = secondaryPool.find(
        (x) =>
          x.p.id !== primary.p.id &&
          x.p.ability <= 74 &&
          pkgVal + Math.round(x.val * 0.78) >= reqVal * 0.80 &&
          pkgVal + Math.round(x.val * 0.78) <= reqVal * 1.05 &&
          isRealisticAiOfferForTarget(targetPlayer, [primary.p, x.p], stance)
      );
      if (secondary) {
        offerPlayers.push(secondary.p);
        pkgVal += Math.round(secondary.val * 0.78);
      }
    }

    if (wantsPick || (pkgVal < reqVal * 0.88 && reqVal >= 58)) {
      let desiredRound: 2 | 3 = reqVal >= 88 && pkgVal <= reqVal * 0.78 ? 2 : 3;
      if (wantsPick && !doesTeamOwnUpcomingDraftPick(next, fromTeamId, desiredRound)) desiredRound = 3;
      if (doesTeamOwnUpcomingDraftPick(next, fromTeamId, desiredRound)) {
        offerDraftPickRound = desiredRound;
        pkgVal += offerDraftPickRound === 2 ? 14 : 9;
      }
    }

    if (pkgVal < reqVal * 0.94) {
      offerCash = Math.min(4, Math.max(0.5, Number(((reqVal - pkgVal) * 0.14).toFixed(1))));
    }

    if (!isRealisticAiOfferForTarget(targetPlayer, offerPlayers, stance)) continue;

    const compliance = validateTradeCompliance(next, {
      targetTeamId: fromTeamId,
      myPlayerIds: [targetPlayer.id],
      theirPlayerIds: offerPlayers.map((x) => x.id),
    });
    if (!compliance.valid) continue;

    const expiresRound =
      next.phase === 'OFFSEASON'
        ? 144
        : Math.min(Math.max(deadlineRound, next.gamesPlayed), next.gamesPlayed + 9);
    const pickNote = offerDraftPickRound ? ` + 차기 ${offerDraftPickRound}R 지명권` : '';

    const offer: IncomingTradeOffer = {
      id: `tb-offer-${next.season}-${next.gamesPlayed}-${fromTeamId}-${rng.int(1000, 9999)}`,
      fromTeamId,
      createdDate: dateStr,
      expiresRound,
      offerPlayerIds: offerPlayers.map((x) => x.id),
      requestPlayerIds: [targetPlayer.id],
      offerCashBillion: offerCash,
      offerDraftPickRound,
      reason: `[트레이드 블록 경쟁 오퍼 · ${KBO_TEAMS[fromTeamId].shortName}] 매물 공개된 ${targetPlayer.name} 영입을 위해 '${pref}' 조건에 맞춘 패키지(${offerPlayers.map((x) => x.name).join('+')}${pickNote})를 제시합니다.`,
      aiStance: stance,
      status: '대기',
    };

    // 생성 직후 실제 수신함 표시/유효성 기준을 통과하는 오퍼만 저장 (보이지 않는 유령 오퍼 차단)
    if (!isPendingOfferStillValidAndRealistic(next, offer)) continue;

    usedTeams.add(fromTeamId);
    newOffers.push(offer);
    next.incomingTradeOffers.unshift(offer);
  }

  if (newOffers.length === 0) {
    throw new Error(`현재 매물에 '${pref}' 조건을 맞출 수 있는 구단이 없습니다. 희망 대가나 매물을 조정해 보세요.`);
  }

  trimIncomingTradeOffersHistoryInPlace(next, 24);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, newOffers };
}
