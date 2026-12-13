/**
 * AI 구단 간 자율 트레이드 (사용자 구단은 대상이 아님 — 사용자 구단 제안은 incomingTradeEngine 담당)
 * - 즉시전력 ↔ 유망주(+지명권), 포지션 맞교환 두 유형을 양측 필요 포지션과 트레이드 가치로 매칭
 * - 선수 자격(FA 1년 제한·신인 보호·부상·군복무·프랜차이즈 스타 등)은 사용자 트레이드와 같은 기준 사용
 */
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { CareerSave, Player, TeamId } from '../types/kbo';
import { reassignNonConflictingUniformNumber, getTradeWindowStatus } from './deepFranchise';
import {
  cancelActiveMlbPostingsForPlayerInPlace,
  prunePlayerFromPendingFaCompensationPicksInPlace,
} from './departedPlayerCleanup';
import { resetPlayerDissatisfactionOnTransferInPlace } from './dissatisfactionEngine';
import { evaluatePlayerTradeValuationDetailed } from './franchiseStarEngine';
import { pushNews } from './franchiseSystems';
import { isAiOfferablePlayer } from './incomingTradeEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import {
  appendPlayerTeamHistoryInPlace,
  doesTeamOwnUpcomingDraftPick,
  recordDraftPickTradeInPlace,
  syncActingCaptainInPlace,
} from './leagueLifeEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { SeededRng } from './rng';
import { computeStandings } from './stats';
import { computeTradePositionalNeed } from './transactions';

/** 한 구단이 한 시즌(직전 겨울 포함)에 할 수 있는 AI 구단 간 트레이드 상한 */
const MAX_AI_TRADES_PER_CLUB = 2;

interface AiTradeDeal {
  kind: '즉시전력↔유망주' | '포지션 맞교환';
  teamA: TeamId;
  teamB: TeamId;
  /** A가 내주는 선수 */
  fromA: Player;
  /** B가 내주는 선수 */
  fromB: Player;
  /** A가 추가로 내주는 지명권 라운드 */
  pickFromA: 2 | 3 | null;
  score: number;
}

const roleKey = (p: Player): string =>
  p.role === '투수'
    ? p.position === 'SP' || p.pitchRole === '선발'
      ? 'SP'
      : 'RP'
    : p.position === 'LF' || p.position === 'CF' || p.position === 'RF'
      ? 'OF'
      : p.position;

function removeFromOrders(career: CareerSave, teamId: TeamId, playerId: string): void {
  const t = career.teams[teamId];
  t.lineupOrder = t.lineupOrder.filter((id) => id !== playerId);
  t.benchOrder = t.benchOrder.filter((id) => id !== playerId);
  t.rotationOrder = t.rotationOrder.filter((id) => id !== playerId);
  t.bullpenOrder = t.bullpenOrder.filter((id) => id !== playerId);
  if (t.lineupPositions) delete t.lineupPositions[playerId];
}

function addToFirstTeamOrders(career: CareerSave, teamId: TeamId, p: Player): void {
  const t = career.teams[teamId];
  if (p.role !== '투수') {
    t.benchOrder.push(p.id);
  } else if (roleKey(p) === 'SP' && t.rotationOrder.length < 5) {
    t.rotationOrder.push(p.id);
  } else {
    t.bullpenOrder.push(p.id);
  }
}

/** 1군 인원이 트레이드 전과 같도록 같은 보직(없으면 투타 구분) 선수를 올리거나 내림 */
function balanceFirstTeam(career: CareerSave, teamId: TeamId, delta: number, ref: Player, exclude: string): void {
  if (delta === 0) return;
  const demote = delta > 0;
  const pool = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.id !== ref.id &&
      p.id !== exclude &&
      p.category === '국내' &&
      p.role === ref.role &&
      p.rosterTier === (demote ? '1군' : '2군') &&
      !p.injury &&
      !p.nationalTeamDuty &&
      !p.overseasTrainingLocation &&
      (p.militaryStatus as string | undefined) !== '복무 중'
  );
  const same = pool.filter((p) => roleKey(p) === roleKey(ref));
  const pick = (same.length > (demote ? 1 : 0) ? same : pool).sort((a, b) =>
    demote ? a.ability - b.ability : b.ability - a.ability
  )[0];
  if (!pick) return;
  removeFromOrders(career, teamId, pick.id);
  pick.rosterTier = demote ? '2군' : '1군';
  pick.gameDayActive = !demote;
  if (!demote) addToFirstTeamOrders(career, teamId, pick);
}

function movePlayer(career: CareerSave, p: Player, from: TeamId, to: TeamId, firstTeam: boolean, date: string): void {
  removeFromOrders(career, from, p.id);
  p.teamId = to;
  p.rosterTier = firstTeam ? '1군' : '2군';
  p.gameDayActive = firstTeam;
  p.clubTenureSeasons = 1;
  p.acquiredRound = career.gamesPlayed;
  p.acquiredSeason = career.season;
  p.markedForOffseasonRelease = false;
  p.userTradeBlocked = undefined;
  resetPlayerDissatisfactionOnTransferInPlace(career, p, '트레이드');
  cancelActiveMlbPostingsForPlayerInPlace(career, p.id, '트레이드 이적으로 인해 진행 중이던 MLB 포스팅 공시가 자동 취소되었습니다.');
  prunePlayerFromPendingFaCompensationPicksInPlace(career, p.id);
  appendPlayerTeamHistoryInPlace(p, to, career.season, `${from}→${to} 트레이드`, {
    transferDate: date,
    moveType: '트레이드',
    fromTeamId: from,
  });
  const capClub = career.competitiveBalance?.clubs?.[from];
  if (capClub?.exceptionPlayerId === p.id) capClub.exceptionPlayerId = null;
  reassignNonConflictingUniformNumber(career, p, to);
  if (firstTeam) addToFirstTeamOrders(career, to, p);
}

function executeDeal(career: CareerSave, deal: AiTradeDeal, date: string, tag: string): void {
  const { teamA, teamB, fromA, fromB, pickFromA } = deal;
  const aWasFirst = fromA.rosterTier === '1군';
  const bWasFirst = fromB.rosterTier === '1군';
  // 즉시전력은 새 팀 1군, 유망주는 새 팀 2군에서 시작
  movePlayer(career, fromB, teamB, teamA, bWasFirst, date);
  movePlayer(career, fromA, teamA, teamB, aWasFirst, date);
  const delta = (bWasFirst ? 1 : 0) - (aWasFirst ? 1 : 0);
  balanceFirstTeam(career, teamA, delta, fromB, fromA.id);
  balanceFirstTeam(career, teamB, -delta, delta > 0 ? fromB : fromA, fromA.id);
  for (const tid of [teamA, teamB]) {
    reconcileTeamLineupPositionsInPlace(career, tid);
    syncActingCaptainInPlace(career, tid, false);
  }
  if (pickFromA) recordDraftPickTradeInPlace(career, pickFromA, teamA, teamB, date);

  const a = KBO_TEAMS[teamA].shortName;
  const b = KBO_TEAMS[teamB].shortName;
  const pickLabel = pickFromA ? ` + 차기 ${pickFromA}R 지명권` : '';
  const rows: [Player, TeamId, TeamId][] = [
    [fromB, teamB, teamA],
    [fromA, teamA, teamB],
  ];
  for (const [p, from, to] of rows) {
    recordLeagueAcquisitionInPlace(
      career,
      {
        dedupeKey: `trade-ai-${career.season}-${date}-${p.id}-${to}`,
        season: career.season,
        date,
        category: '트레이드',
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: KBO_TEAMS[from].shortName,
        acquiringTeamId: to,
        contractAmountLabel: `기존 계약 승계 (연 ${p.contract.annualSalary}억)`,
        note: `${a}↔${b} 트레이드${pickLabel}`,
      },
      { pushNewsAlert: false }
    );
  }
  const body =
    deal.kind === '포지션 맞교환'
      ? `${a}·${b} 양 구단이 서로 필요한 포지션을 채우는 1대1 트레이드에 합의했습니다. ${a} 영입: ${fromB.name}(${fromB.position} · ${fromB.age}세 · OVR ${fromB.ability}) / ${b} 영입: ${fromA.name}(${fromA.position} · ${fromA.age}세 · OVR ${fromA.ability}).`
      : `전력 보강이 필요한 ${a} 구단이 즉시전력 ${fromB.name}(${fromB.position} · ${fromB.age}세 · OVR ${fromB.ability}) 선수를 데려오고, ${b} 구단은 유망주 ${fromA.name}(${fromA.position} · ${fromA.age}세 · 잠재 ${fromA.potential})${pickLabel} 확보를 택했습니다.`;
  pushNews(career, {
    date,
    category: '이적·계약',
    headline: `${tag} ${a} ${fromB.name} 영입 ↔ ${b} ${fromA.name}${pickLabel} 확보`,
    body,
    teamId: teamA,
    isHighlight: true,
  });
  career.transactionLogs.unshift({
    id: `tx-league-trade-${career.season}-${date}-${fromB.id}`,
    date,
    type: '트레이드',
    teamId: teamA,
    summary: `[타 구단 트레이드] ${a} ${fromB.name} ↔ ${b} ${fromA.name}${pickLabel}`,
  });
}

/**
 * AI 구단 간 트레이드를 최대 maxDeals건 성사시킵니다. 성사된 건수를 반환합니다.
 * @param rankOrder 1위부터 순서대로의 구단 목록 (미지정 시 현재 순위표)
 */
export function runAiClubTradesInPlace(
  career: CareerSave,
  rng: SeededRng,
  opts: { date: string; maxDeals: number; tag: string; rankOrder?: TeamId[]; allowPicks?: boolean }
): number {
  const active = getActiveTeamIds(career);
  const clubs = active.filter((t) => t !== career.playerTeamId);
  const order =
    opts.rankOrder && opts.rankOrder.length === active.length
      ? opts.rankOrder
      : computeStandings(career.gamesLedger, active).map((r) => r.teamId);
  const rankOf = (t: TeamId) => order.indexOf(t) + 1;
  const tradesThisSeason = new Map<TeamId, number>();
  for (const r of career.leagueAcquisitions ?? []) {
    if (r.season === career.season && r.category === '트레이드' && r.dedupeKey?.startsWith('trade-ai-')) {
      tradesThisSeason.set(r.acquiringTeamId, (tradesThisSeason.get(r.acquiringTeamId) ?? 0) + 1);
    }
  }

  const offerable = new Map<TeamId, Player[]>();
  for (const t of clubs) offerable.set(t, []);
  for (const p of Object.values(career.players)) {
    const list = offerable.get(p.teamId);
    if (!list || p.category !== '국내' || (p.rosterTier !== '1군' && p.rosterTier !== '2군')) continue;
    // 올해 합류한 선수와, 최근 두 시즌 안에 트레이드로 온 선수는 다시 보내지 않음 (같은 선수의 잦은 이적 방지)
    if (p.acquiredSeason === career.season) continue;
    const tradedRecently = (p.careerTeamHistory ?? []).some(
      (h) => h.moveType === '트레이드' && h.fromSeason >= career.season - 2
    );
    if (tradedRecently) continue;
    const isVet = p.rosterTier === '1군' && p.ability >= 70;
    const isProspect = p.age <= 25 && p.potential >= 74;
    if ((isVet || isProspect) && isAiOfferablePlayer(career, p)) list.push(p);
  }

  const values = new Map<string, number>();
  const valueOf = (p: Player): number => {
    let v = values.get(p.id);
    if (v === undefined) {
      v = evaluatePlayerTradeValuationDetailed(career, p).marketClubValue;
      values.set(p.id, v);
    }
    return v;
  };
  const needs = new Map<string, number>();
  const needOf = (t: TeamId, p: Player): number => {
    const key = `${t}|${p.id}`;
    let n = needs.get(key);
    if (n === undefined) {
      n = computeTradePositionalNeed(career, t, p).needScore;
      needs.set(key, n);
    }
    return n;
  };
  // 내보낸 뒤에도 그 자리를 맡을 1군 선수가 남는지 확인
  const canSpare = (t: TeamId, p: Player, incoming: Player): boolean => {
    if (p.rosterTier !== '1군' || roleKey(incoming) === roleKey(p)) return true;
    const slots = roleKey(p) === 'SP' ? 5 : roleKey(p) === 'RP' ? 6 : roleKey(p) === 'OF' ? 3 : 1;
    const rest = Object.values(career.players).filter(
      (q) => q.teamId === t && q.id !== p.id && q.rosterTier === '1군' && !q.injury && q.role === p.role && roleKey(q) === roleKey(p)
    );
    return rest.length >= slots;
  };

  // 거래마다 절반은 유망주 거래를, 절반은 맞교환을 우선 검토
  const findDeal = (x: TeamId, y: TeamId, preferProspect: boolean): AiTradeDeal | null => {
    let best: AiTradeDeal | null = null;
    const consider = (d: AiTradeDeal) => {
      if (!best || d.score > best.score) best = d;
    };
    const px = offerable.get(x) ?? [];
    const py = offerable.get(y) ?? [];

    // 유형 1: 순위가 높은 팀이 즉시전력을 받고 유망주를 내줌
    const [buyer, seller] = rankOf(x) < rankOf(y) ? [x, y] : [y, x];
    if (rankOf(seller) >= 6) {
      const vets = (buyer === x ? py : px).filter((p) => p.rosterTier === '1군' && p.age >= 27 && p.ability >= 72);
      const prospects = (buyer === x ? px : py).filter((p) => p.rosterTier === '2군' && p.age <= 25);
      for (const vet of vets) {
        const need = needOf(buyer, vet);
        if (need < 4) continue;
        for (const pr of prospects) {
          const options: [2 | 3 | null, number][] = [[null, 0]];
          if (opts.allowPicks) options.push([3, 15], [2, 26]);
          for (const [pick, bonus] of options) {
            if (pick && !doesTeamOwnUpcomingDraftPick(career, buyer, pick)) continue;
            const ratio = (valueOf(pr) + bonus) / Math.max(1, valueOf(vet));
            if (ratio < 0.78 || ratio > 1.22) continue;
            consider({
              kind: '즉시전력↔유망주',
              teamA: buyer,
              teamB: seller,
              fromA: pr,
              fromB: vet,
              pickFromA: pick,
              score: need - Math.abs(1 - ratio) * 20 - (pick ? 1 : 0) + (preferProspect ? 12 : 0),
            });
            break;
          }
        }
      }
    }

    // 유형 2: 서로 부족한 포지션을 채우는 1군 맞교환
    for (const a of px) {
      if (a.rosterTier !== '1군' || a.ability < 70) continue;
      const needY = needOf(y, a);
      if (needY < 4) continue;
      for (const b of py) {
        if (b.rosterTier !== '1군' || b.ability < 70 || roleKey(a) === roleKey(b)) continue;
        const needX = needOf(x, b);
        if (needX < 4) continue;
        const ratio = valueOf(a) / Math.max(1, valueOf(b));
        if (ratio < 0.84 || ratio > 1.19) continue;
        if (!canSpare(x, a, b) || !canSpare(y, b, a)) continue;
        consider({
          kind: '포지션 맞교환',
          teamA: x,
          teamB: y,
          fromA: a,
          fromB: b,
          pickFromA: null,
          score: (needX + needY) * 0.7 - Math.abs(1 - ratio) * 20,
        });
      }
    }
    return best;
  };

  const pairs: [TeamId, TeamId][] = [];
  for (let i = 0; i < clubs.length; i++) {
    for (let j = i + 1; j < clubs.length; j++) pairs.push([clubs[i], clubs[j]]);
  }
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }

  const used = new Set<TeamId>();
  let done = 0;
  for (const [x, y] of pairs) {
    if (done >= opts.maxDeals) break;
    if (used.has(x) || used.has(y)) continue;
    if ((tradesThisSeason.get(x) ?? 0) >= MAX_AI_TRADES_PER_CLUB) continue;
    if ((tradesThisSeason.get(y) ?? 0) >= MAX_AI_TRADES_PER_CLUB) continue;
    const deal = findDeal(x, y, rng.next() < 0.5);
    if (!deal) continue;
    executeDeal(career, deal, opts.date, opts.tag);
    used.add(x);
    used.add(y);
    done++;
  }
  return done;
}

/** 정규시즌: 시리즈가 끝날 때마다 검토 (7월 31일 마감 직전에 집중 · 시즌당 5건 안팎) */
export function processInSeasonAiClubTradesInPlace(career: CareerSave, date: string): number {
  const window = getTradeWindowStatus(career, date);
  if (!window.isOpen || career.phase !== 'REGULAR_SEASON' || career.gamesPlayed < 15) return 0;
  const daysLeft = window.daysUntilDeadline ?? 99;
  // 기존 경기 난수 순서를 바꾸지 않는 전용 난수
  const rng = new SeededRng((career.seed + career.season * 6151 + career.gamesPlayed * 97) >>> 0);
  const chance = daysLeft <= 3 ? 0.75 : daysLeft <= 7 ? 0.6 : daysLeft <= 14 ? 0.3 : 0.09;
  if (rng.next() >= chance) return 0;
  return runAiClubTradesInPlace(career, rng, {
    date,
    maxDeals: daysLeft <= 7 && rng.next() < 0.5 ? 2 : 1,
    tag: daysLeft <= 7 ? `[마감 D-${daysLeft === 0 ? 'Day' : daysLeft} 트레이드]` : '[리그 트레이드]',
    allowPicks: true,
  });
}

/** 스토브리그: 시즌 전환 시 1회, 2~4건 (career.season이 새 시즌으로 바뀐 뒤 호출) */
export function processOffseasonAiClubTradesInPlace(career: CareerSave, finalRankOrder: TeamId[]): number {
  const rng = new SeededRng((career.seed + career.season * 8191 + 17) >>> 0);
  const target = rng.int(2, 4);
  const days = [rng.int(18, 30), rng.int(3, 10), rng.int(11, 18), rng.int(19, 27)];
  let done = 0;
  for (let i = 0; i < target; i++) {
    const month = i === 0 ? '11' : '12';
    done += runAiClubTradesInPlace(career, rng, {
      date: `${career.season - 1}-${month}-${String(days[i]).padStart(2, '0')}`,
      maxDeals: 1,
      tag: '[스토브리그 트레이드]',
      rankOrder: finalRankOrder,
    });
  }
  return done;
}
