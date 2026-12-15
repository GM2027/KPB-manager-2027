import { cloneCareerState } from './cloneCareerState';
import { KBO_TEAMS } from '../data/kboTeams';
import { getTeamForeignQuotaLimits } from './expansionRules';
import {
  CareerSave,
  Player,
  PostseasonRosterSubmission,
  PostseasonRound,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { pushNews } from './franchiseSystems';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { isMilitaryServing } from './militaryEngine';
import { isTwoWayAutoDual } from './stats';

function isPostseasonStarterCandidate(p: Player): boolean {
  if (p.role === '투수') return true;
  return (
    isTwoWayAutoDual(p) &&
    (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발')
  );
}

export const POSTSEASON_ROSTER_LIMIT = 30;
export const POSTSEASON_RECOMMENDED_STARTERS = 4;

export interface PostseasonRosterSummary {
  total: number;
  pitchers: number;
  starters: number;
  relievers: number;
  batters: number;
  catchers: number;
  infielders: number;
  outfielders: number;
  pinchRunners: number;
  bigGameCount: number;
}

export function isEligibleForPostseasonRoster(career: CareerSave, p: Player): boolean {
  if (p.rosterTier !== '1군' && p.rosterTier !== '2군') return false;
  if (p.injury) return false;
  if (isMilitaryServing(p.militaryStatus)) return false;
  if (p.overseasTrainingLocation) return false;
  if (p.postseasonIneligibleSeason === career.season) return false;
  return true;
}

export function getTeamPostseasonEligiblePlayers(
  career: CareerSave,
  teamId: TeamId
): Player[] {
  return Object.values(career.players)
    .filter((p) => p.teamId === teamId && isEligibleForPostseasonRoster(career, p))
    .sort((a, b) => {
      if (a.rosterTier !== b.rosterTier) return a.rosterTier === '1군' ? -1 : 1;
      return b.ability - a.ability || b.potential - a.potential;
    });
}

function getBatterSpeed(p: Player): number {
  return Math.round(p.ootpRatings?.baserunning?.speed ?? p.v18Ratings?.batting?.speed ?? p.ability * 0.85);
}

function scorePostseasonPlayer(p: Player): number {
  const bigGame = p.hiddenTrait === '큰경기강세' ? 4.5 : p.hiddenTrait === '꾸준함' ? 1.5 : 0;
  const formBonus = p.form * 1.4;
  const tierBonus = p.rosterTier === '1군' ? 4.0 : 0;
  return p.ability + bigGame + formBonus + tierBonus;
}

/**
 * KBO 단기전 맞춤형 30인 포스트시즌 엔트리 + 4선발 체제 자동 추천
 * - 투수 14명 (4선발 + 마무리/필승조 불펜 10명)
 * - 야수 16명 (포수 2~3명 + 주전 라인업 + 대주자/수비 스페셜리스트 포함)
 */
function getPostseasonAsiaQuotaLimit(career: CareerSave): number {
  return Math.max(1, ...(career.activeKboRules ?? []).map((r) => r.asiaQuotaLimit ?? 1));
}

function canAddPlayerUnderPostseasonForeignCaps(
  career: CareerSave,
  selectedIds: Iterable<string>,
  candidate: Player
): boolean {
  if (candidate.category === '국내') return true;
  let foreignTotal = 0;
  let foreignPitchers = 0;
  let foreignBatters = 0;
  let asianTotal = 0;
  for (const id of selectedIds) {
    if (id === candidate.id) return true;
    const pl = career.players[id];
    if (!pl) continue;
    if (pl.category === '외국인') {
      foreignTotal += 1;
      if (pl.role === '투수') foreignPitchers += 1;
      else foreignBatters += 1;
    } else if (pl.category === '아시아쿼터') {
      asianTotal += 1;
    }
  }
  const psForeignQuota = getTeamForeignQuotaLimits(
    career,
    candidate.teamId,
    getPostseasonAsiaQuotaLimit(career)
  );
  if (candidate.category === '외국인') {
    if (foreignTotal >= psForeignQuota.maxRegular) return false;
    const maxPsP = psForeignQuota.maxSameRole;
    const maxPsB = psForeignQuota.maxSameRole;
    if (candidate.role === '투수' && foreignPitchers >= maxPsP) return false;
    if (candidate.role === '타자' && foreignBatters >= maxPsB) return false;
    return true;
  }
  if (candidate.category === '아시아쿼터') {
    return asianTotal < psForeignQuota.maxAsiaQuota;
  }
  return true;
}

export function buildRecommendedPostseason30(
  career: CareerSave,
  teamId: TeamId
): { playerIds: string[]; starterRotationIds: string[] } {
  const eligible = getTeamPostseasonEligiblePlayers(career, teamId);
  const pitchers = eligible.filter((p) => p.role === '투수');
  const starterPoolAll = eligible.filter((p) => isPostseasonStarterCandidate(p));
  const batters = eligible.filter((p) => p.role === '타자');

  const teamState = career.teams[teamId];
  const seenCurRot = new Set<string>();
  const curRotation = (teamState?.rotationOrder ?? [])
    .filter((id) => {
      if (seenCurRot.has(id)) return false;
      seenCurRot.add(id);
      return true;
    })
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p && p.teamId === teamId && isPostseasonStarterCandidate(p) && isEligibleForPostseasonRoster(career, p)));

  // 1) Pick 4 postseason starters (respecting KBO foreign/Asian-quota caps)
  const spPool = [
    ...curRotation,
    ...starterPoolAll
      .filter((p) => (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발') && !curRotation.some((r) => r.id === p.id))
      .sort((a, b) => scorePostseasonPlayer(b) - scorePostseasonPlayer(a)),
  ];
  const spPoolIds = new Set(spPool.map((p) => p.id));
  if (spPool.length < POSTSEASON_RECOMMENDED_STARTERS) {
    const emergencySps = pitchers
      .filter((p) => !spPoolIds.has(p.id))
      .sort((a, b) => {
        const clPenA = a.pitchRole === '마무리' || a.position === 'CL' ? -15 : 0;
        const clPenB = b.pitchRole === '마무리' || b.position === 'CL' ? -15 : 0;
        const longA = a.pitchRole === '롱릴리프' ? 8 : 0;
        const longB = b.pitchRole === '롱릴리프' ? 8 : 0;
        return scorePostseasonPlayer(b) + clPenB + longB - (scorePostseasonPlayer(a) + clPenA + longA);
      });
    for (const ep of emergencySps) {
      if (spPool.length >= POSTSEASON_RECOMMENDED_STARTERS) break;
      spPool.push(ep);
      spPoolIds.add(ep.id);
    }
  }
  const starterRotationIds: string[] = [];
  for (const sp of [...spPool].sort((a, b) => scorePostseasonPlayer(b) - scorePostseasonPlayer(a))) {
    if (starterRotationIds.length >= POSTSEASON_RECOMMENDED_STARTERS) break;
    if (!canAddPlayerUnderPostseasonForeignCaps(career, starterRotationIds, sp)) continue;
    starterRotationIds.push(sp.id);
  }
  const starterSet = new Set(starterRotationIds);

  // 2) Pick 10 relievers (closer + high-leverage bullpen + 5th starter long relief) respecting foreign caps
  const targetPitchers = Math.min(14, pitchers.length);
  const pureStarterCount = starterRotationIds.filter(
    (id) => career.players[id]?.role === '투수'
  ).length;
  const relieverPool = pitchers
    .filter((p) => !starterSet.has(p.id))
    .sort((a, b) => {
      const clA = a.pitchRole === '마무리' || a.position === 'CL' ? 6 : 0;
      const clB = b.pitchRole === '마무리' || b.position === 'CL' ? 6 : 0;
      return scorePostseasonPlayer(b) + clB - (scorePostseasonPlayer(a) + clA);
    });
  const chosenPitcherIds = [...starterRotationIds];
  const needRelievers = Math.max(0, targetPitchers - pureStarterCount);
  let addedRelievers = 0;
  for (const rp of relieverPool) {
    if (addedRelievers >= needRelievers) break;
    if (!canAddPlayerUnderPostseasonForeignCaps(career, chosenPitcherIds, rp)) continue;
    chosenPitcherIds.push(rp.id);
    addedRelievers += 1;
  }

  const chosenPitcherSet = new Set(chosenPitcherIds);

  // 3) Pick 16 batters: starting lineup + >=2 catchers + elite pinch-runner + best remaining bats (respecting foreign caps)
  const targetBatters = Math.min(POSTSEASON_ROSTER_LIMIT - chosenPitcherIds.length, batters.length);
  const chosenBatterSet = new Set<string>();
  const addBatter = (p: Player | undefined) => {
    if (!p || p.teamId !== teamId || p.role !== '타자') return;
    if (chosenPitcherSet.has(p.id) || chosenBatterSet.has(p.id) || chosenBatterSet.size >= targetBatters) return;
    if (!isEligibleForPostseasonRoster(career, p)) return;
    if (!canAddPlayerUnderPostseasonForeignCaps(career, [...chosenPitcherIds, ...chosenBatterSet], p)) return;
    chosenBatterSet.add(p.id);
  };

  // Current starting 9
  for (const id of teamState?.lineupOrder ?? []) {
    addBatter(career.players[id]);
  }
  // Ensure at least 2 catchers (prefer 3 if available)
  const catchers = batters
    .filter((p) => p.position === 'C')
    .sort((a, b) => scorePostseasonPlayer(b) - scorePostseasonPlayer(a));
  for (const c of catchers.slice(0, 2)) addBatter(c);

  // Ensure at least 1 elite pinch-runner specialist (speed >= 78)
  const speedster = batters
    .filter((p) => !chosenBatterSet.has(p.id) && getBatterSpeed(p) >= 78)
    .sort((a, b) => getBatterSpeed(b) - getBatterSpeed(a) || b.ability - a.ability)[0];
  addBatter(speedster);

  // Fill remaining batter slots by postseason value
  const sortedBatters = [...batters].sort((a, b) => scorePostseasonPlayer(b) - scorePostseasonPlayer(a));
  for (const b of sortedBatters) addBatter(b);

  // If still under 30 (e.g. short batters), top off with remaining eligible players under foreign caps
  const combined = Array.from(new Set([...chosenPitcherIds, ...chosenBatterSet]));
  if (combined.length < POSTSEASON_ROSTER_LIMIT) {
    const used = new Set(combined);
    for (const p of eligible) {
      if (combined.length >= POSTSEASON_ROSTER_LIMIT) break;
      if (!used.has(p.id) && canAddPlayerUnderPostseasonForeignCaps(career, combined, p)) {
        combined.push(p.id);
        used.add(p.id);
      }
    }
  }

  return {
    playerIds: combined.slice(0, POSTSEASON_ROSTER_LIMIT),
    starterRotationIds,
  };
}

export function summarizePostseasonRoster(
  career: CareerSave,
  playerIds: string[],
  starterRotationIds: string[]
): PostseasonRosterSummary {
  const starterSet = new Set(starterRotationIds);
  let pitchers = 0;
  let starters = 0;
  let relievers = 0;
  let batters = 0;
  let catchers = 0;
  let infielders = 0;
  let outfielders = 0;
  let pinchRunners = 0;
  let bigGameCount = 0;

  let validTotal = 0;
  for (const id of new Set(playerIds)) {
    const p = career.players[id];
    if (!p || !isEligibleForPostseasonRoster(career, p)) continue;
    validTotal += 1;
    if (p.hiddenTrait === '큰경기강세') bigGameCount += 1;
    if (p.role === '투수') {
      pitchers += 1;
      if (starterSet.has(id)) starters += 1;
      else relievers += 1;
    } else {
      batters += 1;
      if (starterSet.has(id) && isPostseasonStarterCandidate(p)) {
        starters += 1;
      }
      if (p.position === 'C') catchers += 1;
      else if (p.position === 'LF' || p.position === 'CF' || p.position === 'RF') outfielders += 1;
      else infielders += 1;
      if (getBatterSpeed(p) >= 78) pinchRunners += 1;
    }
  }

  return {
    total: validTotal,
    pitchers,
    starters,
    relievers,
    batters,
    catchers,
    infielders,
    outfielders,
    pinchRunners,
    bigGameCount,
  };
}

const ROUND_KOREAN_LABEL: Record<PostseasonRound, string> = {
  NONE: '포스트시즌',
  WILDCARD: '와일드카드 결정전',
  SEMI_PO: '준플레이오프',
  PO: '플레이오프',
  KOREAN_SERIES: '한국시리즈',
  FINISHED: '포스트시즌 종료',
};

/**
 * 포스트시즌 라운드별 30인 출장자 명단 공식 제출
 * - 제출된 30인을 즉시 1군 출장 엔트리로 동기화하고, 선택된 3~4선발을 가을야구 로테이션으로 설정합니다.
 * - 기존 5선발 등 비선발 투수는 자동으로 포스트시즌 롱릴리프/불펜 대기조로 편입됩니다.
 */
export function submitPostseasonRoster(
  career: CareerSave,
  round: PostseasonRound,
  playerIds: string[],
  starterRotationIds: string[]
): { nextCareer: CareerSave; backupSnapshot: CareerSave; submission: PostseasonRosterSubmission } {
  const tid = career.playerTeamId;
  const activeSeries = career.postseason?.currentSeries;
  if (activeSeries && activeSeries.round === round && (activeSeries.games?.length ?? 0) > 0) {
    throw new Error('시리즈가 이미 개시되어 포스트시즌 30인 출장자 명단을 변경할 수 없습니다. (KBO 규정: 시리즈별 엔트리 고정)');
  }
  const uniqueIds = [...new Set(playerIds)].filter((id) => {
    const p = career.players[id];
    return p && p.teamId === tid && isEligibleForPostseasonRoster(career, p);
  });

  if (uniqueIds.length === 0 || uniqueIds.length > POSTSEASON_ROSTER_LIMIT) {
    throw new Error(`포스트시즌 출장자 명단은 1~${POSTSEASON_ROSTER_LIMIT}명 이내로 구성해야 합니다.`);
  }

  const chosenSet = new Set(uniqueIds);
  const validStarters = [...new Set(starterRotationIds)].filter((id) => {
    const p = career.players[id];
    return chosenSet.has(id) && Boolean(p && isPostseasonStarterCandidate(p));
  });

  const summary = summarizePostseasonRoster(career, uniqueIds, validStarters);
  if (summary.pitchers < 9) {
    throw new Error(`포스트시즌 엔트리는 투수를 최소 9명 이상 포함해야 합니다. (현재 ${summary.pitchers}명)`);
  }
  if (summary.batters < 11) {
    throw new Error(`포스트시즌 엔트리는 야수를 최소 11명 이상 포함해야 합니다. (현재 ${summary.batters}명)`);
  }
  if (summary.catchers < 1) {
    throw new Error('포스트시즌 엔트리에 포수(C)가 최소 1명 이상 포함되어야 합니다.');
  }
  if (validStarters.length < 2) {
    throw new Error('가을야구 선발 로테이션은 최소 2명(권장 4선발) 이상 지정해야 합니다.');
  }

  // KBO 1군 외국인·아시아쿼터 상한 검증 (일반 외국인 최대 3명, 3명 모두 같은 포지션 불가 — 투2·타1 / 투1·타2 모두 허용, 아시아쿼터 규정 한도 이내)
  const selectedPlayers = uniqueIds.map((id) => career.players[id]).filter(Boolean);
  const psForeigns = selectedPlayers.filter((p) => p.category === '외국인');
  const psForeignPitchers = psForeigns.filter((p) => p.role === '투수').length;
  const psForeignBatters = psForeigns.filter((p) => p.role === '타자').length;
  const psAsians = selectedPlayers.filter((p) => p.category === '아시아쿼터').length;
  const psAsiaCap = getPostseasonAsiaQuotaLimit(career);
  const psForeignQuota = getTeamForeignQuotaLimits(career, tid, getPostseasonAsiaQuotaLimit(career));
  // 정규시즌 1군 등록 규정과 동일: 동일 포지션 최대 maxSameRole명 (일반 3명 → 투수·타자 각 최대 2명)
  const maxPsP = psForeignQuota.maxSameRole;
  const maxPsB = psForeignQuota.maxSameRole;
  if (
    psForeigns.length > psForeignQuota.maxRegular ||
    psForeignPitchers > maxPsP ||
    psForeignBatters > maxPsB
  ) {
    throw new Error(
      `[공식 KBO 규정] 포스트시즌 30인 엔트리 일반 외국인은 최대 ${psForeignQuota.maxRegular}명까지, 같은 포지션(투수 또는 타자)은 최대 ${psForeignQuota.maxSameRole}명까지 등록할 수 있습니다. (현재 ${psForeigns.length}명: 투수 ${psForeignPitchers}·타자 ${psForeignBatters})`
    );
  }
  if (psAsians > psForeignQuota.maxAsiaQuota) {
    throw new Error(
      `[공식 KBO 규정] 포스트시즌 30인 엔트리 아시아쿼터는 최대 ${psForeignQuota.maxAsiaQuota}명까지만 등록할 수 있습니다. (현재 ${psAsians}명)`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const dateStr = getCareerCurrentIsoDate(next);

  // Sync 1군/2군 status for our club so the submitted 30-man roster is strictly active
  for (const p of Object.values(next.players)) {
    if (p.teamId !== tid) continue;
    if (p.rosterTier !== '1군' && p.rosterTier !== '2군') continue;
    if (chosenSet.has(p.id)) {
      p.rosterTier = '1군';
      p.gameDayActive = true;
    } else {
      p.rosterTier = '2군';
      p.gameDayActive = false;
    }
  }

  const teamState = next.teams[tid];
  if (teamState) {
    // Set postseason 4-man (or custom) rotation & reset starter index to Game 1 ace
    const starterSet = new Set(validStarters);
    teamState.rotationOrder = [...validStarters];
    teamState.nextStarterIdx = 0;
    teamState.bullpenOrder = uniqueIds
      .filter((id) => next.players[id]?.role === '투수' && !starterSet.has(id))
      .sort((a, b) => {
        const pa = next.players[a];
        const pb = next.players[b];
        const clA = pa.pitchRole === '마무리' || pa.position === 'CL' ? 10 : 0;
        const clB = pb.pitchRole === '마무리' || pb.position === 'CL' ? 10 : 0;
        return pb.ability + clB - (pa.ability + clA);
      });

    // Clean lineupOrder & benchOrder to contain only submitted 30-man batters
    const submittedBatters = uniqueIds.filter((id) => next.players[id]?.role === '타자');
    const keptLineup = teamState.lineupOrder.filter((id) => chosenSet.has(id));
    for (const bid of submittedBatters) {
      if (keptLineup.length >= 9) break;
      if (!keptLineup.includes(bid)) keptLineup.push(bid);
    }
    teamState.lineupOrder = keptLineup.slice(0, 9);
    const lineupSet = new Set(teamState.lineupOrder);
    teamState.benchOrder = submittedBatters.filter((id) => !lineupSet.has(id));
    reconcileTeamLineupPositionsInPlace(next, tid);
  }

  const submission: PostseasonRosterSubmission = {
    round,
    teamId: tid,
    playerIds: uniqueIds,
    starterRotationIds: validStarters,
    submittedAt: dateStr,
  };

  if (!next.postseason.rostersByRound) next.postseason.rostersByRound = {};
  if (!next.postseason.rostersByRound[round]) next.postseason.rostersByRound[round] = {};
  next.postseason.rostersByRound[round]![tid] = submission;

  const roundLabel = ROUND_KOREAN_LABEL[round] ?? round;
  next.transactionLogs.unshift({
    id: `tx-ps-roster-${Date.now()}`,
    date: dateStr,
    type: '엔트리',
    teamId: tid,
    summary: `[${roundLabel} 30인 엔트리 제출] 총 ${summary.total}명 확정 (투수 ${summary.pitchers} · ${summary.starters}선발/불펜 ${summary.relievers} · 야수 ${summary.batters})`,
  });

  pushNews(next, {
    date: dateStr,
    category: '경기·시리즈',
    headline: `[가을야구 엔트리] ${KBO_TEAMS[tid].shortName}, ${roundLabel} 30인 출장자 명단 공식 제출`,
    body: `${KBO_TEAMS[tid].name}가 ${roundLabel}에 나설 ${summary.total}인 출장자 명단(투수 ${summary.pitchers}명 · ${summary.starters}선발 체제 · 야수 ${summary.batters}명)을 KBO에 공식 제출했습니다.`,
    teamId: tid,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, submission };
}

export function getSubmittedPostseasonRoster(
  career: CareerSave,
  round: PostseasonRound,
  teamId: TeamId
): PostseasonRosterSubmission | null {
  return career.postseason?.rostersByRound?.[round]?.[teamId] ?? null;
}

/**
 * AI 포스트시즌 진출 구단도 시리즈 진입 시 자동으로 30인 출장자 명단 + 단기전 4선발 체제로 전환합니다.
 * (유저 구단은 직접 제출한 엔트리를 존중하므로 건드리지 않습니다.)
 */
export function ensureAiPostseason30InPlace(
  career: CareerSave,
  round: PostseasonRound,
  teamId: TeamId
): void {
  if (teamId === career.playerTeamId) return;
  if (round === 'NONE' || round === 'FINISHED') return;
  if (career.postseason?.rostersByRound?.[round]?.[teamId]) return;

  const rec = buildRecommendedPostseason30(career, teamId);
  if (rec.playerIds.length < 20 || rec.starterRotationIds.length < 2) return;

  const uniquePlayerIds = Array.from(new Set(rec.playerIds));
  const uniqueStarterIds = Array.from(new Set(rec.starterRotationIds));
  const chosenSet = new Set(uniquePlayerIds);
  const starterSet = new Set(uniqueStarterIds);
  for (const p of Object.values(career.players)) {
    if (p.teamId !== teamId) continue;
    if (p.rosterTier !== '1군' && p.rosterTier !== '2군') continue;
    if (chosenSet.has(p.id)) {
      p.rosterTier = '1군';
      p.gameDayActive = true;
    } else {
      p.rosterTier = '2군';
      p.gameDayActive = false;
    }
  }

  const ts = career.teams[teamId];
  if (ts) {
    ts.rotationOrder = [...uniqueStarterIds];
    ts.nextStarterIdx = 0;
    ts.bullpenOrder = uniquePlayerIds
      .filter((id) => career.players[id]?.role === '투수' && !starterSet.has(id))
      .sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const clA = pa.pitchRole === '마무리' || pa.position === 'CL' ? 10 : 0;
        const clB = pb.pitchRole === '마무리' || pb.position === 'CL' ? 10 : 0;
        return pb.ability + clB - (pa.ability + clA);
      });
    const batters = uniquePlayerIds.filter((id) => career.players[id]?.role === '타자');
    const keptLineup = ts.lineupOrder.filter((id) => chosenSet.has(id));
    for (const bid of batters) {
      if (keptLineup.length >= 9) break;
      if (!keptLineup.includes(bid)) keptLineup.push(bid);
    }
    ts.lineupOrder = keptLineup.slice(0, 9);
    const lSet = new Set(ts.lineupOrder);
    ts.benchOrder = batters.filter((id) => !lSet.has(id));
    reconcileTeamLineupPositionsInPlace(career, teamId);
  }

  if (!career.postseason.rostersByRound) career.postseason.rostersByRound = {};
  if (!career.postseason.rostersByRound[round]) career.postseason.rostersByRound[round] = {};
  career.postseason.rostersByRound[round]![teamId] = {
    round,
    teamId,
    playerIds: uniquePlayerIds,
    starterRotationIds: uniqueStarterIds,
    submittedAt: getCareerCurrentIsoDate(career),
  };
}
