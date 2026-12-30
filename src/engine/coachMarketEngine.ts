import {
  buildCoachSubRatings,
  COACH_ROLE_METADATA,
  COACH_ROLES,
  collectOccupiedRealCoachSeedNames,
  isFieldPromotableCoachRole,
  scoutAdditionalRealCoaches,
} from '../data/coachesData';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { CareerSave, Coach, CoachMoveRecord, CoachRole, TeamId } from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { SeededRng } from './rng';

/** 코치 1명과 한 시즌에 협상할 수 있는 횟수 */
export const COACH_NEGOTIATION_MAX_ATTEMPTS = 3;

export interface CoachContractTerms {
  years: number;
  annualSalaryBillion: number;
  signingBonusBillion: number;
}

export type CoachOfferKind = 'FA' | '타구단' | '재계약';

export interface CoachOfferResult {
  accepted: boolean;
  /** 협상 결렬 — 이번 시즌에는 다시 협상할 수 없음 */
  broken: boolean;
  attemptsLeft: number;
  message: string;
  /** 거절했을 때 코치가 다시 제시한 조건 */
  counter?: CoachContractTerms;
}

/** 보직별 최저 희망 연봉 (억 원) */
function getRoleBaseSalary(role: CoachRole): number {
  if (role === '감독') return 2.5;
  if (role === '수석코치') return 1.2;
  return role === '투수코치' || role === '타격코치' ? 1.0 : 0.6;
}

const round1 = (v: number) => Number(v.toFixed(1));

/**
 * 코치의 희망 계약 조건.
 * - FA: 시장에 표시된 희망 조건 / 타 구단: 현 연봉보다 인상 / 재계약: 능력·구단 성적에 따라 소폭 인상
 */
export function getCoachContractDemand(
  coach: Coach,
  kind: CoachOfferKind,
  targetRole: CoachRole = coach.role
): CoachContractTerms {
  const abilityPremium = Math.max(0, coach.ability - 78) * (targetRole === '감독' ? 0.08 : 0.04);
  const floor = getRoleBaseSalary(targetRole) + abilityPremium;
  let annual = Math.max(coach.annualSalaryBillion || 0, floor);
  let bonus = Math.max(coach.signingBonusBillion || 0, targetRole === '감독' ? 0.5 : 0.1);
  let years = Math.max(1, Math.min(4, coach.contractYears || 2));
  if (kind === '타구단') {
    annual = annual * 1.15 + 0.1;
    if (targetRole !== coach.role) {
      annual = Math.max(annual, targetRole === '감독' ? 3.0 : 1.8);
      bonus = Math.max(bonus, targetRole === '감독' ? 1.0 : 0.4);
      years = targetRole === '감독' ? 3 : 2;
    }
  } else if (kind === '재계약') {
    annual *= coach.ability >= 84 ? 1.12 : coach.ability >= 78 ? 1.06 : 1;
    bonus = Math.max(0.1, bonus * 0.6);
    years = coach.ability >= 80 ? 3 : 2;
  }
  return {
    years,
    annualSalaryBillion: round1(Math.max(0.5, annual)),
    signingBonusBillion: round1(bonus),
  };
}

/** 이번 시즌 협상 기록 (시즌이 바뀌면 초기화) */
export function getCoachNegotiationState(
  career: CareerSave,
  coachId: string
): { attempts: number; attemptsLeft: number; broken: boolean; counter?: CoachContractTerms } {
  const rec = career.coachNegotiations?.[coachId];
  const attempts = rec && rec.season === career.season ? rec.attempts : 0;
  return {
    attempts,
    attemptsLeft: Math.max(0, COACH_NEGOTIATION_MAX_ATTEMPTS - attempts),
    broken: attempts >= COACH_NEGOTIATION_MAX_ATTEMPTS,
    counter: rec && rec.season === career.season ? rec.counter : undefined,
  };
}

/**
 * 제안 조건이 희망 조건의 몇 %인지 (연봉 중심, 계약금은 연평균으로 환산).
 * 희망보다 긴 계약을 낮은 연봉으로 묶으려 하면 감점, 짧은 계약도 소폭 감점.
 */
export function getCoachOfferRatio(offer: CoachContractTerms, demand: CoachContractTerms): number {
  const offerYears = Math.max(1, offer.years);
  const offerAav = offer.annualSalaryBillion + offer.signingBonusBillion / offerYears;
  const demandAav = demand.annualSalaryBillion + demand.signingBonusBillion / Math.max(1, demand.years);
  const moneyRatio = offerAav / Math.max(0.1, demandAav);
  const diff = offerYears - demand.years;
  const yearsAdj = diff > 0 ? (moneyRatio >= 1 ? 0.02 : -0.04) * diff : 0.03 * diff;
  return moneyRatio + yearsAdj;
}

/**
 * 코치 계약 협상 1회. 수락 여부만 판정하며, 실제 계약 체결은 호출한 쪽에서 처리한다.
 * 거절되면 협상 횟수를 1회 쓰고, 3회 실패하면 이번 시즌 협상이 결렬된다.
 */
export function negotiateCoachOffer(
  career: CareerSave,
  coach: Coach,
  kind: CoachOfferKind,
  offer: CoachContractTerms,
  targetRole: CoachRole = coach.role
): { nextCareer: CareerSave; result: CoachOfferResult } {
  const state = getCoachNegotiationState(career, coach.id);
  if (state.broken) {
    return {
      nextCareer: career,
      result: {
        accepted: false,
        broken: true,
        attemptsLeft: 0,
        message: `${coach.name} 코치와의 협상은 이번 시즌에 이미 결렬되었습니다.`,
      },
    };
  }
  const demand = getCoachContractDemand(coach, kind, targetRole);
  // 거절할 때마다 코치가 희망 조건을 조금씩 낮춤 (최대 8%)
  const threshold = 0.97 - state.attempts * 0.04;
  const ratio = getCoachOfferRatio(offer, demand);
  if (ratio >= threshold) {
    return {
      nextCareer: career,
      result: {
        accepted: true,
        broken: false,
        attemptsLeft: state.attemptsLeft,
        message: `${coach.name} 코치가 제안을 수락했습니다.`,
      },
    };
  }

  const next = cloneCareerState(career);
  // 희망 조건과 차이가 크면(60% 미만) 한 번에 협상 2회를 소모
  const attempts = Math.min(COACH_NEGOTIATION_MAX_ATTEMPTS, state.attempts + (ratio < 0.6 ? 2 : 1));
  const broken = attempts >= COACH_NEGOTIATION_MAX_ATTEMPTS;
  const discount = 0.97 - attempts * 0.04;
  const counter: CoachContractTerms = {
    years: demand.years,
    annualSalaryBillion: round1(Math.ceil(demand.annualSalaryBillion * discount * 10) / 10),
    signingBonusBillion: demand.signingBonusBillion,
  };
  next.coachNegotiations = {
    ...(next.coachNegotiations ?? {}),
    [coach.id]: { season: next.season, attempts, counter: broken ? undefined : counter },
  };
  next.updatedAt = new Date().toISOString();
  const reason = ratio < 0.6 ? '제안이 희망 조건과 너무 차이가 납니다.' : '제안한 대우가 희망 조건에 미치지 못합니다.';
  return {
    nextCareer: next,
    result: {
      accepted: false,
      broken,
      attemptsLeft: COACH_NEGOTIATION_MAX_ATTEMPTS - attempts,
      counter: broken ? undefined : counter,
      message: broken
        ? `${coach.name} 코치와의 협상이 결렬되었습니다. ${reason} 이번 시즌에는 다시 협상할 수 없습니다.`
        : `${coach.name} 코치가 제안을 거절했습니다. ${reason} 역제안: ${counter.years}년 · 연봉 ${counter.annualSalaryBillion}억 · 계약금 ${counter.signingBonusBillion}억 (남은 협상 ${COACH_NEGOTIATION_MAX_ATTEMPTS - attempts}회)`,
    },
  };
}

function applyCoachTerms(coach: Coach, terms: CoachContractTerms): void {
  coach.contractYears = terms.years;
  coach.annualSalaryBillion = terms.annualSalaryBillion;
  coach.signingBonusBillion = terms.signingBonusBillion;
  coach.totalBillion = Number((terms.years * terms.annualSalaryBillion + terms.signingBonusBillion).toFixed(2));
}

/** 우리 구단 코치 재계약 가능 여부 (잔여 1년 이하 또는 만료) */
export function canRenewCoachContract(coach: Coach): boolean {
  return (coach.contractYears ?? 0) <= 1 && !coach.isActingManager;
}

/** 협상에서 합의한 조건으로 우리 구단 코치와 재계약 */
export function renewCoachContract(
  career: CareerSave,
  coachId: string,
  terms: CoachContractTerms
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const next = cloneCareerState(career);
  const teamId = next.playerTeamId;
  const coach = (next.coaches[teamId] ?? []).find((c) => c.id === coachId);
  if (!coach) throw new Error('재계약할 우리 구단 코치를 찾을 수 없습니다.');
  if (!canRenewCoachContract(coach)) {
    throw new Error(`${coach.name} 코치는 계약이 ${coach.contractYears}년 남아 있어 아직 재계약 대상이 아닙니다.`);
  }
  const years = Math.max(1, Math.min(5, Math.round(terms.years)));
  const annual = Math.max(0.5, Number(terms.annualSalaryBillion) || 0);
  const bonus = Math.max(0, Number(terms.signingBonusBillion) || 0);
  applyCoachTerms(coach, {
    // 남은 1년에 새 계약 기간을 더함
    years: Math.min(6, years + Math.max(0, coach.contractYears ?? 0)),
    annualSalaryBillion: annual,
    signingBonusBillion: bonus,
  });
  coach.confirmed = true;
  coach.careerNote = `${KBO_TEAMS[teamId].shortName} ${coach.role} 재계약`;
  const date = getCareerCurrentIsoDate(next);
  if (bonus > 0) {
    if (next.finances.cashBalanceBillion !== null && next.finances.cashBalanceBillion >= bonus) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - bonus).toFixed(2));
      next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + bonus).toFixed(2));
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + bonus).toFixed(2));
    } else {
      next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + bonus).toFixed(2));
      next.finances.obligations.push({
        id: `ob-coach-renew-${coach.id}-${next.season}`,
        label: `${coach.role} ${coach.name} 재계약 계약금`,
        currency: 'KRW',
        amount: bonus,
        paidAmount: 0,
      });
    }
  }
  next.transactionLogs.unshift({
    id: `tx-coach-renew-${Date.now()}`,
    date,
    type: '계약',
    teamId,
    summary: `${coach.role} ${coach.name} 재계약 (${years}년 · 연봉 ${annual.toFixed(1)}억 · 계약금 ${bonus.toFixed(1)}억)`,
  });
  recordCoachMoveInPlace(next, {
    date,
    coachName: coach.name,
    role: coach.role,
    fromTeamId: teamId,
    toTeamId: teamId,
    kind: '재계약',
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot: career };
}

export function recordCoachMoveInPlace(
  career: CareerSave,
  move: Omit<CoachMoveRecord, 'id' | 'season'>
): void {
  const list = career.coachMoves ?? [];
  career.coachMoves = [
    { ...move, season: career.season, id: `cm-${career.season}-${list.length}-${move.coachName}` },
    ...list,
  ].slice(0, 240);
}

/** 빈 보직에 앉힐 수 있는 코치인지 (같은 보직 우선, 현장 코치는 수석·QC·3루·주루로 보직 변경 가능) */
function canFillRole(coach: Coach, role: CoachRole): boolean {
  if (coach.role === role) return true;
  if (coach.role === '감독' || !isFieldPromotableCoachRole(coach.role)) return false;
  return role === '수석코치' || role === 'QC코치' || role === '3루코치' || role === '주루코치';
}

/**
 * 시즌 전환 때 한 번 실행되는 리그 코치 시장.
 * - 전 구단 코치 계약이 1년 줄고, AI 구단은 만료·부진에 따라 코치를 바꾼다 (감독은 기존 경질·승격 처리 유지).
 * - 나온 코치는 다른 구단으로 옮기거나 FA 시장에 남는다.
 * - 사용자 구단의 만료 코치는 여기서 건드리지 않는다 (releaseExpiredCoachesInPlace 에서 FA 전환).
 */
export function processCoachMarketOffseasonInPlace(
  career: CareerSave,
  rng: SeededRng,
  reverseRankOrder: TeamId[]
): void {
  if (career.coachMarketProcessedSeason === career.season) return;
  career.coachMarketProcessedSeason = career.season;
  const activeTeams = getActiveTeamIds(career);
  const date = `${career.season}-01-20`;
  const bottom = new Set(reverseRankOrder.slice(0, 3));
  career.faCoaches ??= [];
  career.coachNegotiations = undefined;

  // 1) 계약 1년 경과
  for (const tid of activeTeams) {
    for (const c of career.coaches[tid] ?? []) {
      c.contractYears = Math.max(0, (c.contractYears ?? 1) - 1);
    }
  }

  // 2) AI 구단 코치 이탈
  const openings: { teamId: TeamId; role: CoachRole; prev: Coach }[] = [];
  const leavers: { coach: Coach; from: TeamId }[] = [];
  for (const tid of activeTeams) {
    if (tid === career.playerTeamId) continue;
    const staff = career.coaches[tid] ?? [];
    const keep: Coach[] = [];
    let leaving = 0;
    for (const c of staff) {
      const expired = c.contractYears <= 0;
      const chance =
        c.role === '감독' ? 0 : (expired ? 0.42 : 0.1) + (bottom.has(tid) ? 0.12 : 0) + (c.ability < 74 ? 0.08 : 0);
      if (leaving < 4 && rng.next() < chance) {
        leaving++;
        leavers.push({ coach: c, from: tid });
        openings.push({ teamId: tid, role: c.role, prev: c });
        continue;
      }
      if (expired) applyCoachTerms(c, getCoachContractDemand(c, '재계약'));
      keep.push(c);
    }
    career.coaches[tid] = keep;
  }

  // 3) 새 후보 등록 (아직 리그에 없는 실존 지도자 · 에디터 이름 변경 코치의 원본 시드명도 제외)
  const names = collectOccupiedRealCoachSeedNames(career, {
    includeFa: true,
    extraCoaches: leavers.map((l) => l.coach),
  });
  const fresh = scoutAdditionalRealCoaches(career.rngState + career.season * 31, new Set(names), 4);
  career.faCoaches.push(...fresh.filter((c) => !names.has(c.name)));

  // 4) 빈 보직 충원: 다른 구단에서 나온 코치와 FA 코치 중 능력·운으로 선택
  const placed = new Set<string>();
  const moved: string[] = [];
  const shuffled = openings
    .map((o) => ({ o, k: rng.next() }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.o);
  for (const o of shuffled) {
    const score = (c: Coach) => c.ability + (c.role === o.role ? 4 : 0) + rng.next() * 9;
    const pick = [
      ...leavers.filter((l) => l.from !== o.teamId).map((l) => ({ coach: l.coach, from: l.from as TeamId | undefined })),
      ...career.faCoaches.map((coach) => ({ coach, from: undefined as TeamId | undefined })),
    ]
      .filter((x) => !placed.has(x.coach.id) && !x.coach.isVirtual && canFillRole(x.coach, o.role))
      .map((x) => ({ ...x, s: score(x.coach) }))
      .sort((a, b) => b.s - a.s)[0];
    // 마땅한 후보가 없으면 기존 코치와 재계약 (이미 다른 구단으로 갔으면 공석 → 시즌 전환의 공석 충원에서 처리)
    if (!pick && placed.has(o.prev.id)) continue;
    const coach = pick?.coach ?? o.prev;
    placed.add(coach.id);
    const prevRole = coach.role;
    const stays = coach.id === o.prev.id;
    const hired: Coach = { ...coach, teamId: o.teamId, role: o.role, confirmed: true, isIncumbent: stays, isActingManager: false };
    if (prevRole !== o.role) {
      hired.roleSummary = COACH_ROLE_METADATA[o.role].duties;
      hired.subRatings = buildCoachSubRatings(o.role, hired.ability, hired.name);
    }
    applyCoachTerms(hired, getCoachContractDemand({ ...hired, contractYears: rng.int(1, 3) }, stays ? '재계약' : 'FA', o.role));
    if (!stays) {
      const fromLabel = pick?.from ? `전 ${KBO_TEAMS[pick.from].shortName} ${prevRole}` : 'FA';
      hired.careerNote = `${career.season}시즌 ${KBO_TEAMS[o.teamId].shortName} ${o.role} 선임 (${fromLabel})`;
      recordCoachMoveInPlace(career, {
        date,
        coachName: hired.name,
        role: o.role,
        fromTeamId: pick?.from ?? 'FA',
        toTeamId: o.teamId,
        kind: pick?.from ? '이적' : 'FA 영입',
      });
      moved.push(`${hired.name}(${pick?.from ? `${KBO_TEAMS[pick.from].shortName}→` : 'FA→'}${KBO_TEAMS[o.teamId].shortName} ${o.role})`);
    }
    career.coaches[o.teamId].push(hired);
  }
  career.faCoaches = career.faCoaches.filter((c) => !placed.has(c.id));

  // 5) 새 팀을 못 찾은 코치는 FA 시장으로
  for (const l of leavers) {
    if (placed.has(l.coach.id)) continue;
    const coach: Coach = {
      ...l.coach,
      teamId: 'FA',
      confirmed: false,
      isIncumbent: false,
      isActingManager: false,
      careerNote: `FA · 전 ${KBO_TEAMS[l.from].shortName} ${l.coach.role}`,
    };
    applyCoachTerms(coach, { ...getCoachContractDemand(coach, 'FA'), years: 2 });
    career.faCoaches.push(coach);
    recordCoachMoveInPlace(career, {
      date,
      coachName: coach.name,
      role: coach.role,
      fromTeamId: l.from,
      toTeamId: 'FA',
      kind: '계약 종료',
    });
  }
  for (const tid of activeTeams) {
    (career.coaches[tid] ?? []).sort((a, b) => COACH_ROLES.indexOf(a.role) - COACH_ROLES.indexOf(b.role));
  }

  if (moved.length > 0) {
    (career.newsFeed ??= []).unshift({
      id: `news-coach-market-${career.season}`,
      season: career.season,
      date,
      category: '이적·계약',
      headline: `[코치진 개편] 오프시즌 코치 ${moved.length}명 새 구단 합류`,
      body: `코치 이동: ${moved.join(', ')}.`,
      teamId: career.playerTeamId,
      isHighlight: true,
    });
  }
}

const nameList = (coaches: Coach[]) =>
  `${coaches.slice(0, 3).map((c) => `${c.name}(${c.role})`).join(', ')}${coaches.length > 3 ? ` 외 ${coaches.length - 3}명` : ''}`;

/** 이번 시즌을 끝으로 계약이 끝나는 우리 구단 코치 */
export function getExpiringCoaches(career: CareerSave): Coach[] {
  return (career.coaches[career.playerTeamId] ?? []).filter((c) => (c.contractYears ?? 0) <= 1);
}

/** 정규시즌이 끝날 때 계약 마지막 해인 우리 구단 코치를 알림 */
export function announceExpiringCoachesInPlace(career: CareerSave, date: string): void {
  const expiring = getExpiringCoaches(career);
  const id = `news-coach-expiring-${career.season}`;
  if (expiring.length === 0 || (career.newsFeed ?? []).some((n) => n.id === id)) return;
  (career.newsFeed ??= []).unshift({
    id,
    season: career.season,
    date,
    category: '이적·계약',
    headline: `[코치 계약] ${nameList(expiring)} 올해로 계약 종료`,
    body: `${expiring.map((c) => `${c.role} ${c.name}`).join(', ')}의 계약이 올해로 끝납니다. 다음 시즌으로 넘어가기 전에 감독·코치 관리에서 재계약하지 않으면 FA 시장으로 나갑니다.`,
    teamId: career.playerTeamId,
    isHighlight: true,
  });
}

/** 계약이 끝난(잔여 0년) 우리 구단 코치를 FA 시장으로 보냄. 빈 보직은 단장이 채운다. */
export function releaseExpiredCoachesInPlace(career: CareerSave, date: string): Coach[] {
  const tid = career.playerTeamId;
  const staff = career.coaches[tid] ?? [];
  const expired = staff.filter((c) => (c.contractYears ?? 0) <= 0);
  if (expired.length === 0) return [];
  career.coaches[tid] = staff.filter((c) => !expired.includes(c));
  const names = new Set(expired.map((c) => c.name));
  career.faCoaches = (career.faCoaches ?? []).filter((c) => !names.has(c.name));
  for (const c of expired) {
    const coach: Coach = {
      ...c,
      teamId: 'FA',
      confirmed: false,
      isIncumbent: false,
      isActingManager: false,
      careerNote: `FA · 전 ${KBO_TEAMS[tid].shortName} ${c.role}`,
    };
    applyCoachTerms(coach, { ...getCoachContractDemand(coach, 'FA'), years: 2 });
    career.faCoaches.push(coach);
    recordCoachMoveInPlace(career, {
      date,
      coachName: c.name,
      role: c.role,
      fromTeamId: tid,
      toTeamId: 'FA',
      kind: '계약 종료',
    });
    career.transactionLogs.unshift({
      id: `tx-coach-expired-${career.season}-${c.id}`,
      date,
      type: '계약',
      teamId: tid,
      summary: `${c.role} ${c.name} 계약 만료 → FA 시장`,
    });
  }
  (career.newsFeed ??= []).unshift({
    id: `news-coach-expired-${career.season}-${expired[0].id}`,
    season: career.season,
    date,
    category: '이적·계약',
    headline: `[코치 계약 만료] ${nameList(expired)} FA 시장으로`,
    body: `${expired.map((c) => `${c.role} ${c.name}`).join(', ')}의 계약이 끝났습니다. 감독·코치 관리에서 다시 영입하거나 새 코치를 선임하세요. 감독 외 보직은 개막까지 비워 두면 FA 코치가 자동으로 합류합니다.`,
    teamId: tid,
    isHighlight: true,
  });
  return expired;
}

/** 만료된 우리 구단 코치를 희망 연봉으로 1년 연장 (오프시즌을 거치지 않는 시즌 전환·시즌 중 저장 보정용) */
export function extendUnresolvedCoachContractsInPlace(career: CareerSave): void {
  const tid = career.playerTeamId;
  for (const c of career.coaches[tid] ?? []) {
    if ((c.contractYears ?? 0) > 0) continue;
    const demand = getCoachContractDemand(c, '재계약');
    applyCoachTerms(c, { years: 1, annualSalaryBillion: demand.annualSalaryBillion, signingBonusBillion: 0 });
    career.transactionLogs.unshift({
      id: `tx-coach-auto-${career.season}-${c.id}`,
      date: getCareerCurrentIsoDate(career),
      type: '계약',
      teamId: tid,
      summary: `${c.role} ${c.name} 계약 1년 자동 연장 (연봉 ${demand.annualSalaryBillion.toFixed(1)}억)`,
    });
  }
}
