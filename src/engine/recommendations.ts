import { recommendTrainingFocus } from './trainingFocus';
import { getRookieDraftScheduleInfo } from './calendarEngine';
import {
  evaluateFuturesCallupCandidate,
  getActiveKboRuleModifiers,
  isPlayerOnNationalTeamDuty,
} from './franchiseSystems';
import { isMilitaryServing } from './militaryEngine';
import { getFoggedRatingBounds } from './scoutingFogEngine';
import { getTeamSponsorChoices } from '../data/financesData';
import { KBO_TEAMS } from '../data/kboTeams';
import { BatterStats, CareerSave, PitcherStats, Player, TrainingFocus, VirtualForeignPoolItem } from '../types/kbo';
import { calcERA, calcOPS } from './stats';
import {
  generateAiDomesticContract,
  getForeignSlotCounts,
  getKboFirstTeamRosterLimits,
  usdToKrwBillion,
} from './transactions';

export interface GmRecommendationItem {
  id: string;
  priority: '긴급' | '추천' | '전략';
  category: '스폰서' | '2군·엔트리' | '계약·외국인' | '드래프트' | '경기·시즌';
  title: string;
  description: string;
  targetTab: 'home' | 'roster' | 'standings' | 'reports' | 'leaders' | 'transactions' | 'draft' | 'finances';
  ctaLabel: string;
}

export interface RosterMoveRecommendation {
  player: Player;
  action: '콜업' | '강등';
  reason: string;
  /** 함께 처리하면 좋은 맞교체 대상 (콜업 ↔ 강등) */
  swapWith?: Player;
}

/**
 * 단장 전략 브리핑: 현재 구단 상황(스폰서, 부상, 2군 콜업, 계약, 외국인 슬롯, 드래프트)을 분석해
 * 가장 효과적인 선택지 TOP 3를 추천합니다.
 */
export function getClubGmRecommendations(career: CareerSave): GmRecommendationItem[] {
  const recs: GmRecommendationItem[] = [];
  const teamId = career.playerTeamId;
  const myPlayers = Object.values(career.players).filter((p) => p.teamId === teamId);
  const firstTeam = myPlayers.filter((p) => p.rosterTier === '1군');
  const futuresTeam = myPlayers.filter(
    (p) =>
      p.rosterTier === '2군' &&
      !p.injury &&
      !isMilitaryServing(p.militaryStatus) &&
      !p.overseasTrainingLocation &&
      !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
      !(typeof p.lastDemotedRound === 'number' && career.gamesPlayed - p.lastDemotedRound < 10)
  );

  // 1) Sponsor check
  if (!career.finances.sponsor || career.finances.sponsor.status === '만료') {
    const recSponsor = getTeamSponsorChoices(teamId).find((s) => s.recommended) ?? getTeamSponsorChoices(teamId)[0];
    recs.push({
      id: 'rec-sponsor',
      priority: '긴급',
      category: '스폰서',
      title: `추천 스폰서 체결: ${recSponsor.name} (+${recSponsor.signingBonusBillion}억)`,
      description: `${KBO_TEAMS[teamId].shortName} 구단 맞춤 3대 스폰서 중 '${recSponsor.strategyLabel}' 전략이 가장 효율적입니다. (${recSponsor.fitReason})`,
      targetTab: 'finances',
      ctaLabel: '스폰서 계약 이동',
    });
  }

  // 2) Injured 1군 -> 2군 callup suggestion
  const injuredFirst = firstTeam.filter((p) => Boolean(p.injury));
  if (injuredFirst.length > 0 && futuresTeam.length > 0) {
    const worst = injuredFirst[0];
    const bestSub = futuresTeam
      .filter((p) => p.role === worst.role)
      .sort((a, b) => b.ability - a.ability)[0];
    if (bestSub) {
      recs.push({
        id: 'rec-injury-callup',
        priority: '긴급',
        category: '2군·엔트리',
        title: `부상 공백 보강: ${worst.name} 강등 → 2군 ${bestSub.name} 콜업`,
        description: `${worst.name}(${worst.injury?.description}, ${worst.injury?.daysRemaining}일 결장) 자리를 2군 ${bestSub.name}(${bestSub.position} · ${bestSub.ability}/${bestSub.potential})으로 메우세요.`,
        targetTab: 'roster',
        ctaLabel: '엔트리 조정 이동',
      });
    }
  } else if (firstTeam.length < getKboFirstTeamRosterLimits(career).targetStandardCap && futuresTeam.length > 0) {
    const rosterLimits = getKboFirstTeamRosterLimits(career);
    const topFuture = [...futuresTeam].sort((a, b) => b.ability * 0.7 + b.potential * 0.3 - (a.ability * 0.7 + a.potential * 0.3))[0];
    if (topFuture) {
      recs.push({
        id: 'rec-depth-callup',
        priority: '추천',
        category: '2군·엔트리',
        title: `1군 여력 확보: 2군 유망주 ${topFuture.name} 콜업 검토`,
        description: `현재 1군 엔트리가 ${firstTeam.length}/${rosterLimits.maxRegistered}명입니다. 2군 핵심 자원 ${topFuture.name}(${topFuture.age}세 · ${topFuture.ability}/${topFuture.potential})을 콜업해 출전 경험을 부여하세요.`,
        targetTab: 'roster',
        ctaLabel: '2군 콜업 이동',
      });
    }
  }

  // 2.5) Hot 2군 Futures League performer callup recommendation (10-day demotion cooldown respected)
  const hot2g = myPlayers
    .filter(
      (p) =>
        p.rosterTier === '2군' &&
        !p.injury &&
        !isMilitaryServing(p.militaryStatus) &&
        !p.overseasTrainingLocation &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
        !(typeof p.lastDemotedRound === 'number' && career.gamesPlayed - p.lastDemotedRound < 10)
    )
    .map((p) => evaluateFuturesCallupCandidate(p))
    .filter((e) => e.isHot)
    .sort((a, b) => b.score - a.score)[0];
  if (hot2g) {
    recs.push({
      id: `rec-futures-hot-${hot2g.player.id}`,
      priority: '추천',
      category: '2군·엔트리',
      title: `2군 호성적 콜업 추천: ${hot2g.player.name} (${hot2g.player.position})`,
      description: `${hot2g.statLine}로 퓨처스리그에서 맹활약 중입니다. 로스터 탭에서 1군 콜업을 검토하세요.`,
      targetTab: 'roster',
      ctaLabel: '1군 콜업 이동',
    });
  }

  // 3) Foreigner slot vacancy
  const foreignSlots = getForeignSlotCounts(career, teamId);
  const asiaQuotaLimit = getActiveKboRuleModifiers(career).asiaQuotaLimit;
  if (foreignSlots.regularCount < 3 || foreignSlots.asianCount < asiaQuotaLimit) {
    const missingType = foreignSlots.regularCount < 3 ? '일반 외국인' : '아시아쿼터';
    recs.push({
      id: 'rec-foreign-slot',
      priority: '추천',
      category: '계약·외국인',
      title: `${missingType} 빈 슬롯 보강 추천 (${foreignSlots.regularCount}/3 · 아시아 ${foreignSlots.asianCount}/${asiaQuotaLimit})`,
      description: `가상 해외 스카우트 마켓에서 보유 자금 한도 내 즉시전력감 ${missingType} 선수를 영입해 전력을 끌어올리세요.`,
      targetTab: 'transactions',
      ctaLabel: '외국인 영입 이동',
    });
  }

  // 4) Pending domestic contracts
  const expiredDomestic = myPlayers.filter(
    (p) =>
      p.category === '국내' &&
      p.rosterTier === '1군' &&
      (p.contract.status === '만료' || p.contract.status === '미확인')
  );
  if (expiredDomestic.length > 0) {
    const topPending = [...expiredDomestic].sort((a, b) => b.ability - a.ability)[0];
    const quote = generateAiDomesticContract(topPending);
    recs.push({
      id: 'rec-domestic-sign',
      priority: '추천',
      category: '계약·외국인',
      title: `자동 계약 체결 추천: ${topPending.name} (${quote.years}년 ${quote.totalBillion}억)`,
      description: `1군 미확정·만료 국내 선수 ${expiredDomestic.length}명 중 핵심 전력 ${topPending.name} 선수의 원클릭 계약 체결을 권장합니다.`,
      targetTab: 'transactions',
      ctaLabel: '국내 계약 이동',
    });
  }

  // 5) Draft open (공식 드래프트 날짜 도달 시에만 진행 가능 추천 노출)
  const draftSchedule = getRookieDraftScheduleInfo(career);
  if (draftSchedule.isOpen && !career.draftState.completed && career.draftState.currentRound <= 11) {
    recs.push({
      id: 'rec-draft',
      priority: '긴급',
      category: '드래프트',
      title: `${career.draftState.season} KBO 신인 드래프트 개막 · ${career.draftState.currentRound}라운드 진행`,
      description: `공식 드래프트 개최일(${draftSchedule.formattedDate})이 도래했습니다. 구단 차례에서 스카우트 추천 유망주를 지명하세요.`,
      targetTab: 'draft',
      ctaLabel: '드래프트 보드 이동',
    });
  }

  // 6) Training / Facility fallback
  if (recs.length < 3) {
    const inv = career.finances.investments;
    if (career.finances.cashBalanceBillion !== null && career.finances.cashBalanceBillion >= 40 && (inv?.academyLevel ?? 1) < 3) {
      recs.push({
        id: 'rec-academy',
        priority: '전략',
        category: '스폰서',
        title: `육성 아카데미 투자 추천 (현재 Lv.${inv?.academyLevel ?? 1})`,
        description: `보유 자금 ${career.finances.cashBalanceBillion.toFixed(1)}억 원으로 아카데미를 증설하면 10경기 성장 평가 시 23세 이하 유망주 성장폭이 상승합니다.`,
        targetTab: 'finances',
        ctaLabel: '시설 투자 이동',
      });
    } else {
      recs.push({
        id: 'rec-series-play',
        priority: '전략',
        category: '경기·시즌',
        title:
          career.phase === 'POSTSEASON'
            ? '포스트시즌 다음 1경기 시뮬레이션 진행'
            : career.phase === 'OFFSEASON'
            ? '시상식 확정 후 차기 시즌 개막 준비'
            : `정규시즌 다음 3연전 시뮬레이션 (${career.gamesPlayed}/${career.totalRegularGames}G)`,
        description: '현재 로스터·선발 로테이션 점검을 마쳤다면 경기를 진행하고 박스스코어와 리그 순위를 확인하세요.',
        targetTab: career.phase === 'OFFSEASON' ? 'draft' : 'standings',
        ctaLabel: career.phase === 'OFFSEASON' ? '시상식 이동' : '일정·순위 이동',
      });
    }
  }

  return recs.slice(0, 3);
}

/**
 * 1군↔2군 콜업·강등 추천 목록 반환
 */
export function getRecommendedRosterMoves(career: CareerSave): RosterMoveRecommendation[] {
  const teamId = career.playerTeamId;
  const teamPlayers = Object.values(career.players).filter((p) => p.teamId === teamId);
  const moves: RosterMoveRecommendation[] = [];

  // Recommend demoting injured or badly slumping low-ability 1군 players
  const firstTeam = teamPlayers.filter((p) => p.rosterTier === '1군');
  const injuredFirst = firstTeam
    .filter((p) => Boolean(p.injury))
    .sort((a, b) => (b.injury?.daysRemaining ?? 0) - (a.injury?.daysRemaining ?? 0));

  for (const p of injuredFirst.slice(0, 2)) {
    moves.push({
      player: p,
      action: '강등',
      reason: `부상 결장(${p.injury?.description}, ${p.injury?.daysRemaining}일) → 2군 재활 및 엔트리 확보`,
    });
  }

  // 1군 실전 부진(타자 OPS .580 미만·50타석+, 투수 ERA 6.50 초과·15이닝+) 선수 강등 추천
  const firstTeamSlump = (p: Player): string | null => {
    if (p.role === '투수') {
      const s = p.stats as PitcherStats;
      const outs = s.outs ?? 0;
      const era = calcERA(s.ER, outs);
      if (outs >= 45 && era !== null && era > 6.5) return `1군 ${Math.floor(outs / 3)}이닝 ERA ${era.toFixed(2)} 부진`;
      return null;
    }
    const s = p.stats as BatterStats;
    const ops = calcOPS(s);
    if ((s.PA ?? 0) >= 50 && ops !== null && ops < 0.58) return `1군 ${s.PA}타석 OPS ${ops.toFixed(3).replace(/^0/, '')} 부진`;
    return null;
  };
  if (moves.length < 2) {
    const slumping = firstTeam
      .filter((p) => !p.injury && !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) && p.category === '국내' && p.ability < 80)
      .map((p) => ({ p, why: firstTeamSlump(p) }))
      .filter((x): x is { p: Player; why: string } => Boolean(x.why))
      .sort((a, b) => a.p.ability - b.p.ability)[0];
    if (slumping) {
      moves.push({ player: slumping.p, action: '강등', reason: `${slumping.why} → 2군 재정비 추천` });
    }
  }

  if (moves.length < 2) {
    const weakFirst = firstTeam
      .filter(
        (p) =>
          !p.injury &&
          !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
          p.category === '국내' &&
          (p.ability <= 68 || p.form <= -3)
      )
      .sort((a, b) => a.ability + a.form * 2 - (b.ability + b.form * 2))[0];
    if (weakFirst) {
      moves.push({
        player: weakFirst,
        action: '강등',
        reason:
          weakFirst.form <= -3
            ? `최근 컨디션 저하(폼 ${weakFirst.form}) → 2군 재정비 추천`
            : `1군 하위 전력(능력치 ${weakFirst.ability}) → 2군 육성 전환 검토`,
      });
    }
  }

  // Recommend calling up healthy 2군 players — prioritize hot Futures League performers first!
  const futuresEvaluated = teamPlayers
    .filter(
      (p) =>
        (p.rosterTier === '2군' || p.rosterTier === '대기') &&
        !p.injury &&
        !isMilitaryServing(p.militaryStatus) &&
        !p.overseasTrainingLocation &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
        !(typeof p.lastDemotedRound === 'number' && career.gamesPlayed - p.lastDemotedRound < 10)
    )
    .map((p) => evaluateFuturesCallupCandidate(p))
    .sort((a, b) => Number(b.isHot) - Number(a.isHot) || b.score - a.score);

  const demotedIds = new Set(moves.filter((m) => m.action === '강등').map((m) => m.player.id));
  const usedSwapIds = new Set<string>();
  for (const ev of futuresEvaluated.slice(0, 3)) {
    // 같은 역할(투수/타자)의 1군 최하위 선수(또는 이미 강등 추천된 선수)를 맞교체 후보로 제시
    const sameRole = firstTeam.filter(
      (p) =>
        p.role === ev.player.role &&
        p.category === '국내' &&
        !usedSwapIds.has(p.id) &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
    );
    const swap =
      sameRole.find((p) => demotedIds.has(p.id)) ??
      sameRole
        .filter((p) => p.ability <= ev.player.ability + 2)
        .sort((a, b) => a.ability + a.form - (b.ability + b.form))[0];
    if (swap) usedSwapIds.add(swap.id);
    moves.push({
      player: ev.player,
      action: '콜업',
      reason: swap ? `${ev.reason} · 맞교체 후보: ${swap.name}(${swap.ability})` : ev.reason,
      swapWith: swap,
    });
  }

  return moves.slice(0, 5);
}

/**
 * 보유 자금 내에서 우선 체결을 추천하는 국내 미계약 선수 ID 목록
 */
export function getRecommendedDomesticContractIds(career: CareerSave): string[] {
  const budget = career.finances.cashBalanceBillion;
  const candidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === career.playerTeamId &&
        p.category === '국내' &&
        p.rosterTier === '1군' &&
        (p.contract.status === '미확인' || p.contract.status === '만료')
    )
    .sort((a, b) => b.ability - a.ability);

  const ids: string[] = [];
  for (const p of candidates) {
    const q = generateAiDomesticContract(p);
    if (budget === null || (q.signingBonusBillion ?? 0) <= budget) {
      ids.push(p.id);
    }
    if (ids.length >= 3) break;
  }
  return ids;
}

/**
 * 현재 외국인 슬롯·전력 약점·보유 자금을 고려해 가장 적합한 외국인/아시아쿼터 후보 1명 추천
 */
export function getRecommendedForeignCandidateId(
  career: CareerSave,
  market: VirtualForeignPoolItem[],
  options?: { fogOfWarScouting?: boolean }
): { candidateId: string; reason: string } | null {
  if (market.length === 0) return null;
  const slots = getForeignSlotCounts(career, career.playerTeamId);
  const asiaQuotaLimit = getActiveKboRuleModifiers(career).asiaQuotaLimit;
  const regularOpen = slots.regularCount < 3;
  const asianOpen = slots.asianCount < asiaQuotaLimit;
  if (!regularOpen && !asianOpen) return null;

  const budget = career.finances.cashBalanceBillion;
  const affordable = market.filter((m) =>
    budget === null ? true : usdToKrwBillion(m.suggestedTotalUsd) <= budget
  );
  if (affordable.length === 0) return null;

  // Prefer/restrict by actually open foreign or Asian-quota slot
  const preferAsian = asianOpen && !regularOpen;
  const finalPool = preferAsian
    ? affordable.filter((m) => m.category === '아시아쿼터')
    : !asianOpen
    ? affordable.filter((m) => m.category !== '아시아쿼터')
    : affordable;
  if (finalPool.length === 0) return null;

  // Check whether pitching or hitting needs more help
  const myFirst = Object.values(career.players).filter(
    (p) => p.teamId === career.playerTeamId && p.rosterTier === '1군'
  );
  const pitAvg =
    myFirst.filter((p) => p.role === '투수').reduce((s, p) => s + p.ability, 0) /
    Math.max(1, myFirst.filter((p) => p.role === '투수').length);
  const batAvg =
    myFirst.filter((p) => p.role === '타자').reduce((s, p) => s + p.ability, 0) /
    Math.max(1, myFirst.filter((p) => p.role === '타자').length);
  const needRole = pitAvg <= batAvg ? '투수' : '타자';

  const fog = Boolean(options?.fogOfWarScouting);
  const scoreForeign = (m: VirtualForeignPoolItem) => {
    const abil = fog
      ? getFoggedRatingBounds(`${career.careerId}:fpool:${m.id}:ovr`, m.ability, 4).midpoint
      : m.ability;
    const pot = fog
      ? getFoggedRatingBounds(`${career.careerId}:fpool:${m.id}:pot`, m.potential, 5).midpoint
      : m.potential;
    return abil * 1.4 + pot * 0.35 + (m.role === needRole ? 4 : 0) - usdToKrwBillion(m.suggestedTotalUsd) * 0.25;
  };
  const ranked = [...finalPool].sort((a, b) => scoreForeign(b) - scoreForeign(a));

  const best = ranked[0];
  if (!best) return null;

  return {
    candidateId: best.id,
    reason: preferAsian
      ? options?.fogOfWarScouting
        ? `아시아쿼터 공석 보강 최적 자원 (${best.position} · 가성비 환산 ${usdToKrwBillion(best.suggestedTotalUsd).toFixed(1)}억)`
        : `아시아쿼터 공석 보강 최적 자원 (${best.position} · 능력치 ${best.ability}/${best.potential})`
      : `${needRole}진 전력 보강 최우선 후보 (${best.position} · 가성비 환산 ${usdToKrwBillion(best.suggestedTotalUsd).toFixed(1)}억)`,
  };
}

export interface TrainingRecommendationItem {
  playerId: string;
  playerName: string;
  position: Player['position'];
  currentFocus: TrainingFocus;
  recommendedFocus: Exclude<TrainingFocus, null>;
  reason: string;
}

/**
 * 선수 역할·포지션·연령·잠재력·피로도를 종합해 최적의 집중 훈련 항목을 추천합니다.
 */
export function getRecommendedTrainingForPlayer(player: Player): {
  focus: Exclude<TrainingFocus, null>;
  reason: string;
} {
  return recommendTrainingFocus(player);
}

/**
 * 구단 전체 활동 선수(1군·2군·육성·대기)의 추천 훈련 목록을 반환합니다.
 */
export function getTeamTrainingRecommendations(career: CareerSave): TrainingRecommendationItem[] {
  return Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === career.playerTeamId &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보' &&
        !isMilitaryServing(p.militaryStatus) &&
        !p.overseasTrainingLocation
    )
    .sort((a, b) => b.ability - a.ability)
    .map((p) => {
      const rec = getRecommendedTrainingForPlayer(p);
      return {
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        currentFocus: p.trainingFocus,
        recommendedFocus: rec.focus,
        reason: rec.reason,
      };
    });
}

export interface ReleaseRecommendationItem {
  player: Player;
  priority: '방출 권장' | '정리 검토';
  score: number;
  reason: string;
  salaryReliefText: string;
}

/**
 * 시즌 시작 전 / 시즌 종료 후(오프시즌) 구단 방출(웨이버 정리) 추천 선수 목록 산출
 */
export function getRecommendedReleaseCandidates(
  career: CareerSave,
  limit = 6
): ReleaseRecommendationItem[] {
  const myTeam = career.playerTeamId;
  const waiverIdSet = new Set((career.waiverPool ?? []).map((w) => w.player.id));
  const unattachedReleasedIdSet = new Set(
    (career.releasedPlayersTracker ?? [])
      .filter((r) => r.status === '자유계약(무적)')
      .map((r) => r.playerId)
  );
  const activePool = Object.values(career.players).filter(
    (p) =>
      p.teamId === myTeam &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== 'FA' &&
      p.contract.status !== '만료' &&
      p.contract.status !== 'FA' &&
      (p.contract.yearsRemaining ?? 0) > 0 &&
      !p.releasedAfter2026 &&
      !waiverIdSet.has(p.id) &&
      !unattachedReleasedIdSet.has(p.id) &&
      !isMilitaryServing(p.militaryStatus)
  );

  // Count positional depth so we don't recommend cutting a scarce position unless very weak
  const posCounts = new Map<string, number>();
  for (const p of activePool) {
    posCounts.set(p.position, (posCounts.get(p.position) ?? 0) + 1);
  }

  const scored: ReleaseRecommendationItem[] = [];

  for (const p of activePool) {
    // Protect young high-potential prospects & elite franchise stars
    if (p.ability >= 80 || (p.age <= 23 && p.potential >= 79)) continue;

    let score = 0;
    const reasons: string[] = [];

    if (p.age >= 35 && p.ability <= 73) {
      score += 34 + (p.age - 34) * 4;
      reasons.push(`베테랑 노쇠화(${p.age}세 · OVR ${p.ability})`);
    } else if (p.age >= 31 && p.ability <= 69) {
      score += 24;
      reasons.push(`30대 중반 전력 하락(${p.age}세 · OVR ${p.ability})`);
    }

    if (p.potential <= 70 && p.ability <= 66) {
      score += 26;
      reasons.push(`성장 한계(OVR ${p.ability}/잠재 ${p.potential})`);
    } else if (p.rosterTier === '2군' && p.age >= 27 && p.ability <= 68) {
      score += 18;
      reasons.push(`2군 체류 중고참(${p.age}세)`);
    }

    // Check season performance if games played
    if (p.role === '타자') {
      const b = p.stats as { PA?: number | null; AB?: number | null; H?: number | null; TB?: number | null; BB?: number | null; HBP?: number | null; SF?: number | null };
      const pa = b.PA ?? 0;
      if (pa >= 60 && b.AB && b.AB > 0) {
        const obp = ((b.H ?? 0) + (b.BB ?? 0) + (b.HBP ?? 0)) / pa;
        const slg = (b.TB ?? 0) / b.AB;
        const ops = obp + slg;
        if (ops < 0.64) {
          score += 22;
          reasons.push(`시즌 타격 부진(OPS ${ops.toFixed(3).replace(/^0/, '')})`);
        }
      }
    } else {
      const ps = p.stats as { outs?: number | null; ER?: number | null };
      const outs = ps.outs ?? 0;
      if (outs >= 45 && ps.ER !== null && ps.ER !== undefined) {
        const era = (ps.ER * 27) / outs;
        if (era > 5.4) {
          score += 22;
          reasons.push(`시즌 투구 부진(ERA ${era.toFixed(2)})`);
        }
      }
    }

    // High salary vs low ability (domestic) or sub-75 foreign player
    if (p.category === '국내' && p.contract.annualSalary >= 3.5 && p.ability <= 73) {
      score += 18;
      reasons.push(`고연봉 대비 저효율(연 ${p.contract.annualSalary}억)`);
    } else if ((p.category === '외국인' || p.category === '아시아쿼터') && p.ability <= 72) {
      score += 24;
      reasons.push(`외국인 기대치 미달(OVR ${p.ability})`);
    }

    if ((posCounts.get(p.position) ?? 0) >= 5 && p.rosterTier !== '1군') {
      score += 8;
      reasons.push(`${p.position} 포지션 중복`);
    }

    if (p.form <= -3) {
      score += 7;
      reasons.push(`장기 슬럼프(폼 ${p.form})`);
    }

    if (score >= 22) {
      const salaryReliefText =
        p.contract.currency === 'USD'
          ? `$${p.contract.annualSalary.toLocaleString()} 절감`
          : p.contract.annualSalary > 0
          ? `연 ${p.contract.annualSalary.toFixed(1)}억 절감`
          : '로스터 슬롯 확보';

      scored.push({
        player: p,
        priority: score >= 42 ? '방출 권장' : '정리 검토',
        score,
        reason: reasons.slice(0, 2).join(' · ') || '전력 재편 정리 대상',
        salaryReliefText,
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}


