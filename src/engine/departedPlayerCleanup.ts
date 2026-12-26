import { isPostedPlayerStillAbroad } from './postingRules';
import {
  BatterStats,
  CareerSave,
  FuturesPlayerStats,
  PitcherStats,
  Player,
  RosterTier,
  TeamId,
} from '../types/kbo';
import { emptyBatterStats, emptyPitcherStats } from './stats';

function createEmptyFuturesStats(): FuturesPlayerStats {
  return { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 };
}

/**
 * 선수가 트레이드·웨이버·2차 드래프트·은퇴·FA 등으로 원소속 구단을 떠날 때
 * 진행 중('협상중')이던 MLB 포스팅 건을 즉시 취소해 사후 수락·이중 이적·부당 포스팅비 수령을 차단합니다.
 */
export function cancelActiveMlbPostingsForPlayerInPlace(
  career: CareerSave,
  playerId: string,
  reason = '선수 이적/이탈로 인해 진행 중이던 APB 포스팅 공시가 자동 취소되었습니다.'
): boolean {
  let cancelled = false;
  for (const rec of career.postingRecords ?? []) {
    if (rec.playerId === playerId && (rec.status === '협상중' || rec.status === '심사중')) {
      rec.status = '협상결렬';
      rec.feePaidUsd = 0;
      rec.offers = [];
      rec.rejectionReason = reason;
      cancelled = true;
    }
  }
  return cancelled;
}

/**
 * KBO 구단 현역(1군·2군·육성·대기)에서 이탈한 비소속/이탈 상태 판별
 */
export function isDepartedOrNonClubTier(tier?: RosterTier | null): boolean {
  return tier === '은퇴' || tier === '해외이적' || tier === 'FA' || tier === '제외후보';
}

function hasNonEmptyBatterStatsObj(b?: BatterStats | null): boolean {
  if (!b) return false;
  return (
    (b.G ?? 0) > 0 ||
    (b.PA ?? 0) > 0 ||
    (b.AB ?? 0) > 0 ||
    (b.H ?? 0) > 0 ||
    (b.HR ?? 0) > 0 ||
    (b.RBI ?? 0) > 0 ||
    (b.R ?? 0) > 0 ||
    (b.SB ?? 0) > 0 ||
    (b.confirmedMinHR ?? 0) > 0 ||
    (b.confirmedMinRBI ?? 0) > 0
  );
}

function hasNonEmptyPitcherStatsObj(ps?: PitcherStats | null): boolean {
  if (!ps) return false;
  return (
    (ps.G ?? 0) > 0 ||
    (ps.outs ?? 0) > 0 ||
    (ps.W ?? 0) > 0 ||
    (ps.L ?? 0) > 0 ||
    (ps.SV ?? 0) > 0 ||
    (ps.HLD ?? 0) > 0 ||
    (ps.SO ?? 0) > 0
  );
}

/**
 * 해당 선수에게 현재 시즌 정규시즌 누적 스탯이 남아있는지 판별
 */
export function hasNonEmptySeasonStats(p: Player): boolean {
  if (p.ktSeriesBatting) return true;
  if (p.role === '타자') {
    if (hasNonEmptyBatterStatsObj(p.stats as BatterStats | undefined)) return true;
    if (p.isTwoWay && hasNonEmptyPitcherStatsObj(p.twoWayAltStats as PitcherStats | undefined)) return true;
    return false;
  }
  if (hasNonEmptyPitcherStatsObj(p.stats as PitcherStats | undefined)) return true;
  if (p.isTwoWay && hasNonEmptyBatterStatsObj(p.twoWayAltStats as BatterStats | undefined)) return true;
  return false;
}

/**
 * 해당 선수에게 포스트시즌 누적 스탯이 남아있는지 판별
 */
export function hasNonEmptyPostseasonStats(p: Player): boolean {
  if (p.role === '타자') {
    if (hasNonEmptyBatterStatsObj(p.postseasonStats as BatterStats | undefined)) return true;
    if (p.isTwoWay && hasNonEmptyPitcherStatsObj(p.twoWayAltPostseasonStats as PitcherStats | undefined)) return true;
    return false;
  }
  if (hasNonEmptyPitcherStatsObj(p.postseasonStats as PitcherStats | undefined)) return true;
  if (p.isTwoWay && hasNonEmptyBatterStatsObj(p.twoWayAltPostseasonStats as BatterStats | undefined)) return true;
  return false;
}

/**
 * 해당 선수에게 퓨처스리그 누적 스탯이 남아있는지 판별
 */
export function hasNonEmptyFuturesStats(p: Player): boolean {
  const fs = p.futuresStats;
  if (!fs) return false;
  return (fs.G ?? 0) > 0 || (fs.AB ?? 0) > 0 || (fs.outs ?? 0) > 0;
}

/**
 * 다음 시즌 진입 또는 이탈 선수 정리 시 당해 시즌 스탯 및 시즌 한정 상태값 일괄 초기화
 */
export function resetPlayerSeasonStatsInPlace(p: Player): void {
  p.seasonRatingDelta = 0;
  p.lastEvaluatedAtTeamGames = 0;
  p.fatigue = 0;
  p.form = 0;
  p.injury = null;
  p.rehabGamesLeft = 0;
  p.postedThisYear = false;
  p.postingBlockedUntilNextNov = false;
  p.tradeRequested = false;
  p.markedForOffseasonRelease = false;
  p.nationalTeamDuty = null;
  p.ktSeriesBatting = undefined;
  p.stats = p.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false);
  p.postseasonStats = p.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false);
  p.twoWayAltStats = undefined;
  p.twoWayAltPostseasonStats = undefined;
  p.futuresStats = createEmptyFuturesStats();
  if (p.role === '투수' || p.isTwoWay) {
    p.lastPitchedRound = -5;
    p.lastPitchedDate = undefined;
    p.consecutivePitchDays = 0;
    p.recent3DayPitches = 0;
    p.recentPitchLog = [];
    p.starterUsageType = undefined;
  }
  if (p.role === '타자' || p.isTwoWay) {
    p.lastPlayedRound = undefined;
    p.lastPlayedDate = undefined;
    p.benchIdleGames = 0;
  }
}

/**
 * 해외이적·은퇴 등으로 KBO 구단에서 완전히 이탈한 선수의 구단 잔류 판정 요소 일괄 해제
 * - 라인업/벤치/로테이션/불펜/수비포지션/주장/임시주장/트레이드블록/보류명단/정리예정/출전상태 제거
 */
/**
 * 이적·방출·은퇴한 선수가 진행 중인 FA 보상 지명 후보 목록에 남지 않도록 제거
 */
export function prunePlayerFromPendingFaCompensationPicksInPlace(
  career: CareerSave,
  playerId: string
): boolean {
  let changed = false;
  if (Array.isArray(career.pendingFaCompensationPicks)) {
    for (const pickCase of career.pendingFaCompensationPicks) {
      if (pickCase.unprotectedCandidateIds?.includes(playerId)) {
        pickCase.unprotectedCandidateIds = pickCase.unprotectedCandidateIds.filter(
          (id) => id !== playerId
        );
        changed = true;
      }
      if (pickCase.protectedIds?.includes(playerId)) {
        pickCase.protectedIds = pickCase.protectedIds.filter((id) => id !== playerId);
        changed = true;
      }
    }
  }
  return changed;
}

export function detachDepartedPlayerFromClubInPlace(
  career: CareerSave,
  p: Player,
  originTeamId?: TeamId
): boolean {
  let changed = false;

  if (p.gameDayActive) {
    p.gameDayActive = false;
    changed = true;
  }
  if (p.isReserveListed) {
    p.isReserveListed = false;
    changed = true;
  }
  if (p.markedForOffseasonRelease) {
    p.markedForOffseasonRelease = false;
    changed = true;
  }
  if (p.tradeRequested) {
    p.tradeRequested = false;
    changed = true;
  }
  if (p.injury) {
    p.injury = null;
    changed = true;
  }
  if (p.rehabGamesLeft && p.rehabGamesLeft > 0) {
    p.rehabGamesLeft = 0;
    changed = true;
  }
  if (p.nationalTeamDuty) {
    p.nationalTeamDuty = null;
    changed = true;
  }
  if (p.userTradeBlocked) {
    p.userTradeBlocked = undefined;
    changed = true;
  }
  if (p.franchiseLongTermSigned) {
    p.franchiseLongTermSigned = false;
    changed = true;
  }
  if (career.activeNationalTeamDuty?.playerIds?.includes(p.id)) {
    career.activeNationalTeamDuty.playerIds = career.activeNationalTeamDuty.playerIds.filter(
      (id) => id !== p.id
    );
    changed = true;
  }
  for (const rep of career.coachSwapReports ?? []) {
    if (!rep.applied && (rep.slumpingPlayerId === p.id || rep.recommendedPlayerId === p.id)) {
      rep.applied = true;
      changed = true;
    }
  }
  for (const rep of career.lastSeriesReport?.coachReports ?? []) {
    if (!rep.applied && (rep.slumpingPlayerId === p.id || rep.recommendedPlayerId === p.id)) {
      rep.applied = true;
      changed = true;
    }
  }
  if (p.rosterTier !== '해외이적') {
    if (cancelActiveMlbPostingsForPlayerInPlace(career, p.id)) {
      changed = true;
    }
  }

  const teamIds = new Set<TeamId>(Object.keys(career.teams) as TeamId[]);
  if (originTeamId) teamIds.add(originTeamId);
  if (p.teamId) teamIds.add(p.teamId);

  for (const tid of teamIds) {
    const t = career.teams[tid];
    if (!t) continue;
    if (t.lineupOrder.includes(p.id)) {
      t.lineupOrder = t.lineupOrder.filter((id) => id !== p.id);
      changed = true;
    }
    if (t.benchOrder.includes(p.id)) {
      t.benchOrder = t.benchOrder.filter((id) => id !== p.id);
      changed = true;
    }
    if (t.rotationOrder.includes(p.id)) {
      t.rotationOrder = t.rotationOrder.filter((id) => id !== p.id);
      changed = true;
    }
    if (t.bullpenOrder.includes(p.id)) {
      t.bullpenOrder = t.bullpenOrder.filter((id) => id !== p.id);
      changed = true;
    }
    if (t.lineupPositions && p.id in t.lineupPositions) {
      delete t.lineupPositions[p.id];
      changed = true;
    }
    if (t.leadership) {
      if (t.leadership.captainPlayerId === p.id) {
        t.leadership.captainPlayerId = null;
        changed = true;
      }
      if (t.leadership.actingCaptainPlayerId === p.id) {
        t.leadership.actingCaptainPlayerId = null;
        changed = true;
      }
    }
    const cbClub = career.competitiveBalance?.clubs?.[tid];
    if (cbClub && cbClub.exceptionPlayerId === p.id) {
      cbClub.exceptionPlayerId = null;
      changed = true;
    }
  }

  if (career.pendingFaProtection?.protectedIds?.includes(p.id)) {
    career.pendingFaProtection.protectedIds = career.pendingFaProtection.protectedIds.filter(
      (id) => id !== p.id
    );
    changed = true;
  }

  if (prunePlayerFromPendingFaCompensationPicksInPlace(career, p.id)) {
    changed = true;
  }

  if (career.legendTradeBlockPlayerIds?.includes(p.id)) {
    career.legendTradeBlockPlayerIds = career.legendTradeBlockPlayerIds.filter((id) => id !== p.id);
    changed = true;
  }

  if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보' || p.rosterTier === 'FA') {
    if (p.contract?.pendingExtension) {
      p.contract.pendingExtension = undefined;
      changed = true;
    }
  }

  if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') {
    if (p.rosterTier === '제외후보' && p.uniformNumber !== undefined) {
      p.uniformNumber = undefined;
      changed = true;
    }
    if (p.contract?.status === 'FA') {
      p.contract.status = p.rosterTier === '해외이적' ? '확정' : '만료';
      changed = true;
    }
    if (p.contract?.isFAEligible) {
      p.contract.isFAEligible = false;
      changed = true;
    }
    const faNeg = career.faCompetition?.negotiations?.[p.id];
    if (faNeg) {
      if (p.rosterTier === '해외이적') {
        if (
          faNeg.status !== '계약완료' ||
          faNeg.bids.length > 0 ||
          faNeg.pendingWinnerTeamId !== undefined ||
          faNeg.mlbStatus !== 'MLB진출확정'
        ) {
          faNeg.status = '계약완료';
          faNeg.mlbStatus = 'MLB진출확정';
          faNeg.bids = [];
          faNeg.pendingWinnerTeamId = undefined;
          faNeg.mlbOffer = undefined;
          changed = true;
        }
      } else {
        delete career.faCompetition!.negotiations[p.id];
        changed = true;
      }
    }
    if (career.pendingFaProtection?.signedPlayerId === p.id) {
      career.pendingFaProtection = null;
      changed = true;
    }
    if (career.pendingFaCompensationPicks?.some((x) => x.signedPlayerId === p.id)) {
      career.pendingFaCompensationPicks = career.pendingFaCompensationPicks.filter(
        (x) => x.signedPlayerId !== p.id
      );
      changed = true;
    }
  }

  if (career.tradeBlock?.playerIds?.includes(p.id)) {
    career.tradeBlock.playerIds = career.tradeBlock.playerIds.filter((id) => id !== p.id);
    changed = true;
  }

  if (Array.isArray(career.incomingTradeOffers)) {
    for (const offer of career.incomingTradeOffers) {
      if (
        offer.status === '대기' &&
        (offer.offerPlayerIds.includes(p.id) || offer.requestPlayerIds.includes(p.id))
      ) {
        offer.status = '만료';
        changed = true;
      }
    }
  }

  if (career.secondaryDraft?.protectedByTeam) {
    for (const teamKey of Object.keys(career.secondaryDraft.protectedByTeam) as TeamId[]) {
      const list = career.secondaryDraft.protectedByTeam[teamKey];
      if (Array.isArray(list) && list.includes(p.id)) {
        career.secondaryDraft.protectedByTeam[teamKey] = list.filter((id) => id !== p.id);
        changed = true;
      }
    }
  }

  return changed;
}

/**
 * 기존 세이브 로드/이관 시 해외이적·은퇴 선수의 잔류 판정 및 이전 시즌 잔존 스탯 자동 복구
 * - 오프시즌 외(정규시즌/포스트시즌/스프링캠프/개막대기)에서는 해외이적·은퇴 선수에게 당해 시즌 스탯이 존재할 수 없으므로 초기화
 * - 오프시즌이라도 이전 시즌에 해외이적한 선수(`seasonExported < career.season`)의 묵은 스탯은 초기화
 * - 포스팅 계약 성사 또는 MLB 진출이 확정된 선수가 기존 세이브에서 FA 명단에 남아 있으면 즉시 해외이적 정리
 */
export function sanitizeDepartedPlayersInPlace(career: CareerSave): boolean {
  let changed = false;

  const exportedSeasonByPlayerId = new Map<string, number>();
  for (const rec of career.mlbExports ?? []) {
    // rec.id 형식: `mlb-${season}-${player.id}` 또는 `npb-${season}-${player.id}`
    const mlbPrefix = `mlb-${rec.seasonExported}-`;
    const npbPrefix = `npb-${rec.seasonExported}-`;
    const matchedPrefix = rec.id.startsWith(mlbPrefix)
      ? mlbPrefix
      : rec.id.startsWith(npbPrefix)
      ? npbPrefix
      : null;
    if (matchedPrefix) {
      const pid = rec.id.slice(matchedPrefix.length);
      const prev = exportedSeasonByPlayerId.get(pid);
      if (prev === undefined || rec.seasonExported > prev) {
        exportedSeasonByPlayerId.set(pid, rec.seasonExported);
      }
    }
  }

  // 기존 세이브 복구: 포스팅 계약 성사되었거나 현역 해외파로 등록된 선수가 FA로 남아 있으면 해외이적으로 일괄 보정
  const activeOverseasPlayerIds = new Set<string>();
  for (const rec of career.postingRecords ?? []) {
    if (rec.playerId && isPostedPlayerStillAbroad(career, rec)) {
      activeOverseasPlayerIds.add(rec.playerId);
    }
  }
  for (const ov of career.amateurAndOverseas?.overseasPlayers ?? []) {
    if (ov.status !== 'KBO복귀완료' && ov.status !== '은퇴' && ov.sourceKboPlayerId) {
      activeOverseasPlayerIds.add(ov.sourceKboPlayerId);
    }
  }
  for (const pid of activeOverseasPlayerIds) {
    const p = career.players[pid];
    if (p && p.rosterTier === 'FA') {
      p.formerTeamId = p.formerTeamId ?? p.teamId;
      p.rosterTier = '해외이적';
      p.contract.status = '확정';
      p.contract.isFAEligible = false;
      changed = true;
    }
  }

  const isOffseason = career.phase === 'OFFSEASON';

  for (const p of Object.values(career.players)) {
    if (!isDepartedOrNonClubTier(p.rosterTier)) continue;

    if (detachDepartedPlayerFromClubInPlace(career, p)) {
      changed = true;
    }

    if (p.rosterTier === 'FA' || p.rosterTier === '제외후보') continue;

    const exportedSeason = exportedSeasonByPlayerId.get(p.id);
    const shouldWipeStaleSeasonStats =
      (!isOffseason && career.gamesPlayed === 0) ||
      (p.rosterTier === '해외이적' &&
        exportedSeason !== undefined &&
        exportedSeason < career.season);

    if (
      shouldWipeStaleSeasonStats &&
      (hasNonEmptySeasonStats(p) || hasNonEmptyPostseasonStats(p) || hasNonEmptyFuturesStats(p))
    ) {
      resetPlayerSeasonStatsInPlace(p);
      changed = true;
    }
  }

  return changed;
}
