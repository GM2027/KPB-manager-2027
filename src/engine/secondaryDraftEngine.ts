import { cloneCareerState } from './cloneCareerState';
import { getKboFirstTeamLimits } from './expansionRules';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  Player,
  SecondaryDraftPickRecord,
  SecondaryDraftState,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import {
  enforceClubOfficial68CapInPlace,
  reassignNonConflictingUniformNumber,
} from './deepFranchise';
import { resetPlayerDissatisfactionOnTransferInPlace } from './dissatisfactionEngine';
import { pushNews } from './franchiseSystems';
import { autoSettleUnpaidObligationsInPlace } from './salaryCapEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import { appendPlayerTeamHistoryInPlace, syncActingCaptainInPlace } from './leagueLifeEngine';
import {
  cancelActiveMlbPostingsForPlayerInPlace,
  prunePlayerFromPendingFaCompensationPicksInPlace,
} from './departedPlayerCleanup';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { isMilitaryServing } from './militaryEngine';
import { computeStandings } from './stats';

export const SECONDARY_DRAFT_PROTECT_LIMIT = 35;
export const MAX_SECONDARY_DRAFT_LOSSES_PER_TEAM = 4;

export const SECONDARY_DRAFT_FEES_BILLION: Record<1 | 2 | 3, number> = {
  1: 4.0,
  2: 3.0,
  3: 2.0,
};

/**
 * 실제 KBO 2차 드래프트 격년제 (홀수 시즌 종료 후: 2027 종료→2028 오프시즌, 2029 종료→2030 오프시즌...)
 */
export function isSecondaryDraftSeason(season: number): boolean {
  return season % 2 === 1;
}

/**
 * 2차 드래프트 개최 여부 판정 기준 시즌:
 * - 다음 시즌으로 먼저 전환 후 오프시즌 단장실에 진입한 경우(offseasonRolledOverSeason === career.season)에는
 *   직전 종료 시즌(career.season - 1)을 기준으로 홀수 시즌 여부를 판정합니다.
 */
export function getSecondaryDraftReferenceSeason(career: CareerSave): number {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) {
    return career.season - 1;
  }
  return career.season;
}

/**
 * 이번 오프시즌 FA 계약 선수 여부 (타 구단 이적·원소속 잔류 모두 포함).
 * FA 시장은 종료 시즌 다음 해를 기준 시즌으로 기록하므로 2차 드래프트 기준 시즌 + 1과 비교합니다.
 */
export function isSecondaryDraftFaAutoProtected(career: CareerSave, p: Player): boolean {
  const faCycleSeason = getSecondaryDraftReferenceSeason(career) + 1;
  if (p.signedAsFaSeason === faCycleSeason) return true;
  if (career.faCompetition?.season !== faCycleSeason) return false;
  const status = career.faCompetition.negotiations?.[p.id]?.status;
  return status === '계약완료' || status === '입찰중' || status === '단장승인대기';
}

/**
 * 2차 드래프트 보호 명단 지정 대상 여부 (국내 정식 1·2군 선수 중 입단 당해 신인·군복무 제외)
 * 당해 신인(0년차), 당해 FA 계약 선수, 외국인/아시아쿼터, 육성선수, 상무 복무자는 자동 보호 대상입니다.
 */
export function isSecondaryDraftProtectEligible(career: CareerSave, p: Player): boolean {
  if (p.category !== '국내') return false;
  if (p.rosterTier !== '1군' && p.rosterTier !== '2군') return false;
  if (isMilitaryServing(p.militaryStatus)) return false;
  if ((p.serviceYears ?? 0) <= 0) return false;
  if (isSecondaryDraftFaAutoProtected(career, p)) return false;
  return true;
}

function scoreProtectionValue(p: Player): number {
  const ageBonus = p.age <= 25 ? 16 : p.age <= 29 ? 8 : p.age >= 35 ? -10 : 0;
  const tierBonus = p.rosterTier === '1군' ? 14 : 0;
  return p.ability * 1.18 + p.potential * 0.92 + ageBonus + tierBonus;
}

export function buildRecommendedProtectionIds(career: CareerSave, teamId: TeamId): string[] {
  return Object.values(career.players)
    .filter((p) => p.teamId === teamId && isSecondaryDraftProtectEligible(career, p))
    .sort((a, b) => scoreProtectionValue(b) - scoreProtectionValue(a))
    .slice(0, SECONDARY_DRAFT_PROTECT_LIMIT)
    .map((p) => p.id);
}

export function computeSecondaryDraftOrder(career: CareerSave): TeamId[] {
  const activeTeams = getActiveTeamIds(career);
  if ((career.gamesLedger?.length ?? 0) > 0) {
    const standings = computeStandings(career.gamesLedger, activeTeams);
    if (standings.length === activeTeams.length) {
      return [...standings].reverse().map((r) => r.teamId);
    }
  }
  if (Array.isArray(career.nextSeasonDraftOrder) && career.nextSeasonDraftOrder.length === activeTeams.length) {
    return [...career.nextSeasonDraftOrder];
  }
  return [...activeTeams].reverse();
}

/**
 * 오프시즌 2차 드래프트 상태 초기화 (이미 해당 시즌 상태가 있으면 그대로 반환)
 */
function pruneUserProtectedIds(career: CareerSave, tid: TeamId, ids: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const p = career.players[id];
    if (!p || p.teamId !== tid || !isSecondaryDraftProtectEligible(career, p)) continue;
    seen.add(id);
    cleaned.push(id);
  }
  return cleaned;
}

export function initSecondaryDraftState(career: CareerSave): CareerSave {
  const refSeason = getSecondaryDraftReferenceSeason(career);
  if (!isSecondaryDraftSeason(refSeason)) {
    throw new Error(`${refSeason} 시즌 종료 후에는 2차 드래프트가 열리지 않습니다 (격년제).`);
  }
  if (
    career.secondaryDraft &&
    (career.secondaryDraft.season === refSeason ||
      (career.offseasonRolledOverSeason === career.season &&
        career.secondaryDraft.season === career.season))
  ) {
    if (career.secondaryDraft.stage === 'PROTECT') {
      const tid = career.playerTeamId;
      const curUserProt = career.secondaryDraft.protectedByTeam[tid] ?? [];
      const prunedUserProt = pruneUserProtectedIds(career, tid, curUserProt);
      if (prunedUserProt.length !== curUserProt.length || career.secondaryDraft.season !== refSeason) {
        const next = cloneCareerState(career);
        next.secondaryDraft!.season = refSeason;
        next.secondaryDraft!.protectedByTeam[tid] = prunedUserProt;
        next.updatedAt = new Date().toISOString();
        return next;
      }
    }
    return career;
  }

  const next = cloneCareerState(career);
  const draftOrder = computeSecondaryDraftOrder(next);
  const protectedByTeam: Partial<Record<TeamId, string[]>> = {};
  for (const tid of getActiveTeamIds(career)) {
    protectedByTeam[tid] = buildRecommendedProtectionIds(next, tid);
  }

  next.secondaryDraft = {
    season: refSeason,
    stage: 'PROTECT',
    draftOrder,
    protectedByTeam,
    currentRound: 1,
    currentPickIdx: 0,
    picks: [],
    lostCountByTeam: {},
  };
  next.updatedAt = new Date().toISOString();
  return next;
}

function isMatchingSecondaryDraftCycle(career: CareerSave): boolean {
  const sd = career.secondaryDraft;
  if (!sd) return false;
  const refSeason = getSecondaryDraftReferenceSeason(career);
  return (
    sd.season === refSeason ||
    (career.offseasonRolledOverSeason === career.season && sd.season === career.season)
  );
}

export function toggleSecondaryDraftProtection(
  career: CareerSave,
  playerId: string
): CareerSave {
  const sd = career.secondaryDraft;
  if (!sd || !isMatchingSecondaryDraftCycle(career) || sd.stage !== 'PROTECT') {
    throw new Error('보호명단 지정 단계에서만 선수를 변경할 수 있습니다.');
  }
  const tid = career.playerTeamId;
  const rawCur = sd.protectedByTeam[tid] ?? [];
  const cur = pruneUserProtectedIds(career, tid, rawCur);
  const p = career.players[playerId];
  if (!p || p.teamId !== tid || !isSecondaryDraftProtectEligible(career, p)) {
    throw new Error('보호명단 지정 대상 선수가 아닙니다.');
  }

  const exists = cur.includes(playerId);
  if (!exists && cur.length >= SECONDARY_DRAFT_PROTECT_LIMIT) {
    throw new Error(`보호선수는 최대 ${SECONDARY_DRAFT_PROTECT_LIMIT}명까지만 지정할 수 있습니다.`);
  }

  const next = cloneCareerState(career);
  next.secondaryDraft!.protectedByTeam[tid] = exists
    ? cur.filter((id) => id !== playerId)
    : [...cur, playerId];
  next.updatedAt = new Date().toISOString();
  return next;
}

export function applyAutoRecommendedProtection(career: CareerSave): CareerSave {
  const sd = career.secondaryDraft;
  if (!sd || !isMatchingSecondaryDraftCycle(career) || sd.stage !== 'PROTECT') {
    throw new Error('보호명단 지정 단계가 아닙니다.');
  }
  const next = cloneCareerState(career);
  next.secondaryDraft!.protectedByTeam[next.playerTeamId] = buildRecommendedProtectionIds(
    next,
    next.playerTeamId
  );
  next.updatedAt = new Date().toISOString();
  return next;
}

export function getUnprotectedSecondaryDraftPool(
  career: CareerSave,
  excludeTeamId?: TeamId
): Player[] {
  const sd = career.secondaryDraft;
  if (!sd) return [];
  const pickedIds = new Set(sd.picks.map((pk) => pk.playerId).filter(Boolean) as string[]);
  const res: Player[] = [];

  for (const p of Object.values(career.players)) {
    if (excludeTeamId && p.teamId === excludeTeamId) continue;
    if (!isSecondaryDraftProtectEligible(career, p)) continue;
    if (pickedIds.has(p.id)) continue;
    const lost = sd.lostCountByTeam[p.teamId] ?? 0;
    if (lost >= MAX_SECONDARY_DRAFT_LOSSES_PER_TEAM) continue;
    const protSet = new Set(sd.protectedByTeam[p.teamId] ?? []);
    if (protSet.has(p.id)) continue;
    res.push(p);
  }

  return res.sort((a, b) => scoreProtectionValue(b) - scoreProtectionValue(a));
}

function executeSingleSecondaryPickInPlace(
  career: CareerSave,
  pickingTeamId: TeamId,
  playerId: string | null
): SecondaryDraftPickRecord {
  const sd = career.secondaryDraft!;
  const round = sd.currentRound;
  const overall = (round - 1) * sd.draftOrder.length + sd.currentPickIdx + 1;
  const fee = SECONDARY_DRAFT_FEES_BILLION[round];
  const dateStr = getCareerCurrentIsoDate(career);

  if (!playerId) {
    const passRec: SecondaryDraftPickRecord = {
      round,
      overall,
      pickingTeamId,
      transferFeeBillion: 0,
      passed: true,
    };
    sd.picks.push(passRec);
    return passRec;
  }

  const eligiblePool = getUnprotectedSecondaryDraftPool(career, pickingTeamId);
  const p = eligiblePool.find((cand) => cand.id === playerId);
  if (!p) throw new Error('지명 가능한 보호 제외 명단 선수가 아닙니다 (보호명단·자동보호·구단 유출 한도 확인).');
  const fromTeamId = p.teamId;

  // Transfer player to picking team
  const isRolledOver =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  const draftSeasonForHistory = isRolledOver
    ? career.season
    : career.phase === 'OFFSEASON'
    ? career.season + 1
    : career.season;
  p.formerTeamId = fromTeamId;
  p.teamId = pickingTeamId;
  p.clubTenureSeasons = 1;
  p.acquiredSeason = draftSeasonForHistory;
  cancelActiveMlbPostingsForPlayerInPlace(
    career,
    p.id,
    '2차 드래프트 이적으로 인해 진행 중이던 MLB 포스팅 공시가 자동 취소되었습니다.'
  );
  const { maxRegistered: sdMaxReg, maxGameDayActive: sdMaxAct } = getKboFirstTeamLimits(career);
  const dest1st = Object.values(career.players).filter(
    (pl) => pl.teamId === pickingTeamId && pl.rosterTier === '1군' && pl.id !== p.id
  );
  if (dest1st.length < sdMaxReg) {
    p.rosterTier = '1군';
    p.gameDayActive = !p.injury && dest1st.filter((pl) => pl.gameDayActive).length < sdMaxAct;
  } else {
    p.rosterTier = '2군';
    p.gameDayActive = false;
  }
  reassignNonConflictingUniformNumber(career, p, pickingTeamId);
  enforceClubOfficial68CapInPlace(career, pickingTeamId, [p.id]);
  resetPlayerDissatisfactionOnTransferInPlace(career, p, '트레이드');
  appendPlayerTeamHistoryInPlace(
    p,
    pickingTeamId,
    draftSeasonForHistory,
    `${draftSeasonForHistory} 2차 드래프트 지명 (${KBO_TEAMS[fromTeamId].shortName}→${KBO_TEAMS[pickingTeamId].shortName})`,
    {
      transferDate: isRolledOver ? `${career.season}-01-12` : `${career.season}-11-22`,
      moveType: '2차 드래프트',
      fromTeamId,
    }
  );

  // Remove from old club's lineup/rotation/bullpen/leadership/tradeBlock/cap/FA/trade offers & reconcile
  const oldTeam = career.teams[fromTeamId];
  if (oldTeam) {
    const wasInLineup = oldTeam.lineupOrder.includes(p.id);
    oldTeam.lineupOrder = oldTeam.lineupOrder.filter((id) => id !== p.id);
    oldTeam.benchOrder = oldTeam.benchOrder.filter((id) => id !== p.id);
    oldTeam.rotationOrder = oldTeam.rotationOrder.filter((id) => id !== p.id);
    oldTeam.bullpenOrder = oldTeam.bullpenOrder.filter((id) => id !== p.id);
    delete oldTeam.lineupPositions[p.id];
    if (oldTeam.leadership) {
      if (oldTeam.leadership.captainPlayerId === p.id) oldTeam.leadership.captainPlayerId = null;
      if (oldTeam.leadership.actingCaptainPlayerId === p.id) oldTeam.leadership.actingCaptainPlayerId = null;
    }
    syncActingCaptainInPlace(career, fromTeamId);
    if (wasInLineup) {
      reconcileTeamLineupPositionsInPlace(career, fromTeamId);
    }
  }
  if (career.competitiveBalance?.clubs?.[fromTeamId]?.exceptionPlayerId === p.id) {
    career.competitiveBalance.clubs[fromTeamId].exceptionPlayerId = null;
  }
  if (career.pendingFaProtection?.protectedIds?.includes(p.id)) {
    career.pendingFaProtection.protectedIds = career.pendingFaProtection.protectedIds.filter((id) => id !== p.id);
  }
  prunePlayerFromPendingFaCompensationPicksInPlace(career, p.id);
  if (Array.isArray(career.incomingTradeOffers)) {
    for (const offer of career.incomingTradeOffers) {
      if (
        offer.status === '대기' &&
        (offer.offerPlayerIds.includes(p.id) || offer.requestPlayerIds.includes(p.id))
      ) {
        offer.status = '만료';
      }
    }
  }
  if (career.tradeBlock?.playerIds?.includes(p.id)) {
    career.tradeBlock.playerIds = career.tradeBlock.playerIds.filter((id) => id !== p.id);
  }
  if (career.legendTradeBlockPlayerIds?.includes(p.id)) {
    career.legendTradeBlockPlayerIds = career.legendTradeBlockPlayerIds.filter((id) => id !== p.id);
  }
  p.userTradeBlocked = undefined;

  // Register drafted 1군 player into destination club's roster arrays
  const destTeam = career.teams[pickingTeamId];
  if (destTeam && p.rosterTier === '1군') {
    if (p.role === '투수') {
      if ((p.position === 'SP' || p.pitchRole === '선발') && destTeam.rotationOrder.length < 5) {
        p.pitchRole = '선발';
        if (!destTeam.rotationOrder.includes(p.id)) destTeam.rotationOrder.push(p.id);
      } else if (!destTeam.rotationOrder.includes(p.id) && !destTeam.bullpenOrder.includes(p.id)) {
        destTeam.bullpenOrder.push(p.id);
      }
    } else if (!destTeam.lineupOrder.includes(p.id) && !destTeam.benchOrder.includes(p.id)) {
      destTeam.benchOrder.push(p.id);
    }
  }

  // Settlement of KBO transfer fee (4억 / 3억 / 2억) if user team involved
  if (pickingTeamId === career.playerTeamId) {
    if (career.finances.cashBalanceBillion !== null) {
      career.finances.cashBalanceBillion = Number(
        Math.max(0, career.finances.cashBalanceBillion - fee).toFixed(2)
      );
      career.finances.operatingExpenseBillion = Number(
        ((career.finances.operatingExpenseBillion ?? 0) + fee).toFixed(2)
      );
      career.finances.seasonExpenseBillion = Number(
        (career.finances.seasonExpenseBillion + fee).toFixed(2)
      );
      career.finances.krwCashPaidBillion = Number(
        ((career.finances.krwCashPaidBillion ?? 0) + fee).toFixed(2)
      );
    } else if (fee > 0) {
      career.finances.krwUnpaidBillion = Number(((career.finances.krwUnpaidBillion ?? 0) + fee).toFixed(2));
      career.finances.obligations = career.finances.obligations ?? [];
      career.finances.obligations.push({
        id: `ob-2nd-draft-${Date.now()}-${p.id}`,
        label: `2차 드래프트 ${round}R 양도금 (${p.name})`,
        currency: 'KRW',
        amount: fee,
        paidAmount: 0,
      });
    }
  } else if (fromTeamId === career.playerTeamId) {
    if (career.finances.cashBalanceBillion !== null) {
      career.finances.cashBalanceBillion = Number(
        (career.finances.cashBalanceBillion + fee).toFixed(2)
      );
      if (career.finances.cashBalanceBillion >= 0) {
        career.finances.spendingFrozenReason = null;
        career.finances.cumulativeDeficitBillion = 0;
      }
      autoSettleUnpaidObligationsInPlace(career, { dateIso: dateStr, logSummary: false });
    }
    career.finances.seasonRevenueBillion = Number(
      (career.finances.seasonRevenueBillion + fee).toFixed(2)
    );
    career.finances.compensationReceivedBillion = Number(
      ((career.finances.compensationReceivedBillion ?? 0) + fee).toFixed(2)
    );
  }
  // Sync AI club finances snapshots for 2차 드래프트 transfer fees (seasonNetBillion 포함 일관 갱신)
  adjustAiClubFinancesInPlace(career, pickingTeamId, -fee);
  adjustAiClubFinancesInPlace(career, fromTeamId, fee);

  sd.lostCountByTeam[fromTeamId] = (sd.lostCountByTeam[fromTeamId] ?? 0) + 1;

  const refSeasonForDedupe = getSecondaryDraftReferenceSeason(career);
  recordLeagueAcquisitionInPlace(
    career,
    {
      dedupeKey: `2nd-draft-${refSeasonForDedupe}-${round}-${overall}-${p.id}`,
      season: draftSeasonForHistory,
      date: dateStr,
      category: '트레이드',
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      previousTeamLabel: KBO_TEAMS[fromTeamId].shortName,
      acquiringTeamId: pickingTeamId,
      contractAmountLabel: `양도금 ${fee}억 · 기존 계약 승계`,
      note: `KBO 2차 드래프트 ${round}R 지명 (전 ${KBO_TEAMS[fromTeamId].shortName})`,
    },
    { pushNewsAlert: false }
  );

  if (pickingTeamId === career.playerTeamId || fromTeamId === career.playerTeamId) {
    career.transactionLogs.unshift({
      id: `tx-2nd-draft-${Date.now()}-${overall}`,
      date: dateStr,
      type: '트레이드',
      teamId: career.playerTeamId,
      summary:
        pickingTeamId === career.playerTeamId
          ? `[2차 드래프트 ${round}R 영입] ${p.name} (${p.position} · 전 ${KBO_TEAMS[fromTeamId].shortName} · 양도금 ${fee}억)`
          : `[2차 드래프트 ${round}R 피지명] ${p.name} → ${KBO_TEAMS[pickingTeamId].shortName} 이적 (양도금 +${fee}억 수령)`,
    });
  }

  const rec: SecondaryDraftPickRecord = {
    round,
    overall,
    pickingTeamId,
    fromTeamId,
    playerId: p.id,
    playerName: p.name,
    position: p.position,
    ability: p.ability,
    potential: p.potential,
    transferFeeBillion: fee,
    passed: false,
  };
  sd.picks.push(rec);
  return rec;
}

function advancePointerInPlace(sd: SecondaryDraftState): void {
  sd.currentPickIdx += 1;
  if (sd.currentPickIdx >= sd.draftOrder.length) {
    if (sd.currentRound < 3) {
      sd.currentRound = (sd.currentRound + 1) as 1 | 2 | 3;
      sd.currentPickIdx = 0;
    } else {
      sd.stage = 'COMPLETED';
    }
  }
}

function advanceAiPicksUntilUserOrDoneInPlace(career: CareerSave, autoPickForUser = false): void {
  const sd = career.secondaryDraft!;
  while (sd.stage === 'DRAFTING') {
    const currentTeam = sd.draftOrder[sd.currentPickIdx];
    if (!autoPickForUser && currentTeam === career.playerTeamId) {
      break;
    }
    const pool = getUnprotectedSecondaryDraftPool(career, currentTeam);
    const minScore = sd.currentRound === 1 ? 128 : sd.currentRound === 2 ? 120 : 112;
    const fee = SECONDARY_DRAFT_FEES_BILLION[sd.currentRound];
    const userLacksCash =
      currentTeam === career.playerTeamId &&
      career.finances.cashBalanceBillion !== null &&
      career.finances.cashBalanceBillion < fee;
    const best = pool[0];
    if (!userLacksCash && best && scoreProtectionValue(best) >= minScore) {
      executeSingleSecondaryPickInPlace(career, currentTeam, best.id);
    } else {
      executeSingleSecondaryPickInPlace(career, currentTeam, null);
    }
    advancePointerInPlace(sd);
  }

  if (sd.stage === 'COMPLETED') {
    const totalPicked = sd.picks.filter((x) => !x.passed).length;
    const myIn = sd.picks.filter((x) => !x.passed && x.pickingTeamId === career.playerTeamId);
    const myOut = sd.picks.filter((x) => !x.passed && x.fromTeamId === career.playerTeamId);
    pushNews(career, {
      date: getCareerCurrentIsoDate(career),
      category: '이적·계약',
      headline: `[KBO 2차 드래프트 종료] 총 ${totalPicked}명 이적 확정 — ${KBO_TEAMS[career.playerTeamId].shortName} ${myIn.length}명 영입 · ${myOut.length}명 유출`,
      body: `${career.season} 오프시즌 KBO 공식 2차 드래프트(1~3R)가 마무리되었습니다. ${KBO_TEAMS[career.playerTeamId].name}는 ${
        myIn.length > 0 ? myIn.map((x) => x.playerName).join(', ') : '지명 없음'
      }을(를) 영입했고, ${
        myOut.length > 0 ? myOut.map((x) => `${x.playerName}(→${x.pickingTeamId})`).join(', ') : '유출 선수 없음'
      }이(가) 이적했습니다.`,
      teamId: career.playerTeamId,
      isHighlight: true,
    });
  }
}

/**
 * 35인 보호명단을 확정하고 2차 드래프트 1~3라운드를 개시합니다 (우리 구단 차례까지 AI 자동 지명).
 */
export function startSecondaryDraft(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const sd = career.secondaryDraft;
  if (!sd || !isMatchingSecondaryDraftCycle(career) || sd.stage !== 'PROTECT') {
    throw new Error('2차 드래프트 보호명단 단계가 아닙니다.');
  }
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  // 드래프트 개시 직전: 사용자 보호명단 유령 ID 정리 + AI 9개 구단 최신 로스터(FA 신규 영입 포함) 기준 35인 보호명단 갱신
  const myTid = next.playerTeamId;
  next.secondaryDraft!.protectedByTeam[myTid] = pruneUserProtectedIds(
    next,
    myTid,
    next.secondaryDraft!.protectedByTeam[myTid] ?? []
  );
  for (const tid of getActiveTeamIds(career)) {
    if (tid === myTid) continue;
    next.secondaryDraft!.protectedByTeam[tid] = buildRecommendedProtectionIds(next, tid);
  }
  next.secondaryDraft!.stage = 'DRAFTING';
  next.secondaryDraft!.currentRound = 1;
  next.secondaryDraft!.currentPickIdx = 0;

  advanceAiPicksUntilUserOrDoneInPlace(next, false);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 유저 구단 차례에 선수를 지명(playerId)하거나 패스(null)하고 다음 우리 차례까지 AI 지명을 진행합니다.
 */
export function makeUserSecondaryDraftPick(
  career: CareerSave,
  playerId: string | null
): { nextCareer: CareerSave; backupSnapshot: CareerSave; pick: SecondaryDraftPickRecord } {
  const sd = career.secondaryDraft;
  if (!sd || !isMatchingSecondaryDraftCycle(career) || sd.stage !== 'DRAFTING') {
    throw new Error('현재 2차 드래프트 지명 진행 중이 아닙니다.');
  }
  const currentTeam = sd.draftOrder[sd.currentPickIdx];
  if (currentTeam !== career.playerTeamId) {
    throw new Error('현재 우리 구단의 지명 차례가 아닙니다.');
  }
  const fee = SECONDARY_DRAFT_FEES_BILLION[sd.currentRound];
  if (
    playerId &&
    career.finances.cashBalanceBillion !== null &&
    career.finances.cashBalanceBillion < fee
  ) {
    throw new Error(
      `${sd.currentRound}라운드 양도금(${fee}억 원)이 부족합니다. 패스를 선택하거나 현금을 확보하세요.`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const pick = executeSingleSecondaryPickInPlace(next, next.playerTeamId, playerId);
  advancePointerInPlace(next.secondaryDraft!);
  advanceAiPicksUntilUserOrDoneInPlace(next, false);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, pick };
}

/**
 * 2차 드래프트 진행 중 단장이 타 구단으로 이직했을 때 이전 구단 차례에서 멈추지 않도록
 * AI 지명을 새 소속 구단 차례(또는 드래프트 완료)까지 즉시 동기화합니다.
 */
export function reconcileSecondaryDraftOnTeamChangeInPlace(career: CareerSave): void {
  const sd = career.secondaryDraft;
  if (!sd || !isMatchingSecondaryDraftCycle(career)) return;
  if (sd.stage === 'DRAFTING') {
    advanceAiPicksUntilUserOrDoneInPlace(career, false);
  }
}

/**
 * 남은 2차 드래프트 라운드를 AI 추천 기준으로 일괄 완료합니다.
 */
export function autoCompleteSecondaryDraft(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const sd = career.secondaryDraft;
  if (!sd || !isMatchingSecondaryDraftCycle(career) || sd.stage !== 'DRAFTING') {
    throw new Error('진행 중인 2차 드래프트가 없습니다.');
  }
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  advanceAiPicksUntilUserOrDoneInPlace(next, true);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}
