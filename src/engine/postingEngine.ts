/**
 * 해외(APB) 포스팅 진행 엔진.
 *
 * 신청(심사중) → 단장 승인/거절 → 공시 후 30일 협상(협상중) → 계약 성사 / 결렬(원소속 잔류)
 * - 신청 기간(11/1~12/5)과 협상 기간(공시일+30일)은 따로 관리한다. 판정 규칙은 postingRules.ts.
 * - 우리 구단 선수의 승인과 최종 계약 수락은 언제나 단장이 직접 결정한다.
 * - 이전 세이브의 '협상중' 기록(rulesVersion 없음)은 종전 방식 그대로 단장이 직접 마무리한다.
 */
import { KBO_TEAMS, MLB_CLUBS } from '../data/kboTeams';
import { BatterStats, CareerSave, PitcherStats, Player, PostingOffer, PostingRecord } from '../types/kbo';
import { cloneCareerState } from './cloneCareerState';
import { isPlayerActiveFaStatus, pushNews, resolveAiMlbPostingInPlace } from './franchiseSystems';
import { isMilitaryServing } from './militaryEngine';
import { getMlbPostingSeasonLimit } from './mlbPostingLimit';
import {
  calculateMinorPostingFeeUsd,
  calculateMlbPostingFeeUsd,
  getClubSeasonMlbPostingRecords,
  getMlbPostingCycleSeason,
  getPostingNegotiationDates,
  getPostingReapplyDate,
  getPostingRecordCycle,
  getPostingWindow,
  hasPlayerAttemptedMlbPosting,
  isNewRulePosting,
  POSTING_RULES_VERSION,
} from './postingRules';
import { SeededRng } from './rng';
import { addDaysIso } from './schedule';
import { calcAVG, calcERA, calcOPS } from './stats';

export { calculateMinorPostingFeeUsd, calculateMlbPostingFeeUsd };

export interface MlbPostingReadiness {
  eligible: boolean;
  tier: '유력' | '적합' | '도전적' | '부적합';
  ageSuitability: '최적' | '양호' | '주의' | '부적합';
  recentStatNote?: string;
  acceptanceChancePct: number;
  /** 메이저 계약 제안이 없을 때 마이너리그 계약 제안이 올 확률 */
  minorLeagueChancePct?: number;
  estimatedGuaranteeRange: string;
  reason: string;
}

function computeRecentPerformanceAdjustmentForMlb(player: Player): { delta: number; label: string } {
  if (player.role === '타자') {
    const bs = player.stats as BatterStats;
    const pa = bs.PA ?? 0;
    if (pa < 120) return { delta: 0, label: '최근 표본 적음(능력치 중심 평가)' };
    const ops = calcOPS(bs) ?? 0.76;
    const avg = calcAVG(bs.H, bs.AB) ?? 0.27;
    const hr = bs.HR ?? 0;
    if (ops >= 0.94 || (ops >= 0.88 && hr >= 26)) {
      return { delta: 4, label: `최근 성적 최상위 (OPS ${ops.toFixed(3)} · ${hr}HR)` };
    }
    if (ops >= 0.85 || avg >= 0.315) {
      return { delta: 2, label: `최근 성적 우수 (OPS ${ops.toFixed(3)})` };
    }
    if (ops < 0.74) {
      return { delta: -5, label: `최근 성적 부진 (OPS ${ops.toFixed(3)})` };
    }
    return { delta: 0, label: `최근 성적 보통 (OPS ${ops.toFixed(3)})` };
  }
  const ps = player.stats as PitcherStats;
  const outs = ps.outs ?? 0;
  if (outs < 120) return { delta: 0, label: '최근 표본 적음(능력치 중심 평가)' };
  const era = calcERA(ps.ER, outs) ?? 3.8;
  const wins = ps.W ?? 0;
  const saves = ps.SV ?? 0;
  if (era <= 2.65 || (era <= 3.05 && (wins >= 14 || saves >= 32))) {
    return { delta: 4, label: `최근 성적 최상위 (ERA ${era.toFixed(2)})` };
  }
  if (era <= 3.35) {
    return { delta: 2, label: `최근 성적 우수 (ERA ${era.toFixed(2)})` };
  }
  if (era >= 4.45) {
    return { delta: -5, label: `최근 성적 부진 (ERA ${era.toFixed(2)})` };
  }
  return { delta: 0, label: `최근 성적 보통 (ERA ${era.toFixed(2)})` };
}

export const KBO_POSTING_SEASON_REG_DAYS = 145;
export const KBO_POSTING_REQUIRED_SEASONS = 7;
export const KBO_POSTING_REQUIRED_REG_DAYS = KBO_POSTING_SEASON_REG_DAYS * KBO_POSTING_REQUIRED_SEASONS; // 1,015일

export function getPlayerPostingQualification(player: Player): {
  qualifiedSeasons: number;
  registrationDays: number;
  meetsSevenSeasonRule: boolean;
} {
  const byRegDays =
    typeof player.registrationDays === 'number'
      ? Math.floor(player.registrationDays / KBO_POSTING_SEASON_REG_DAYS)
      : 0;
  const qualifiedSeasons = Math.max(player.serviceYears ?? 0, byRegDays);
  const registrationDays =
    typeof player.registrationDays === 'number'
      ? Math.max(player.registrationDays, (player.serviceYears ?? 0) * KBO_POSTING_SEASON_REG_DAYS)
      : (player.serviceYears ?? 0) * KBO_POSTING_SEASON_REG_DAYS;
  return {
    qualifiedSeasons,
    registrationDays,
    meetsSevenSeasonRule: qualifiedSeasons >= KBO_POSTING_REQUIRED_SEASONS,
  };
}

/** 메이저 계약 제안이 없는 경우 마이너리그 계약 제안 확률(%) */
function getMinorLeagueOfferChancePct(player: Player, recentDelta: number): number {
  if (player.age > 31) return 0;
  const base = player.ability >= 82 ? 50 : player.ability >= 80 ? 35 : player.ability >= 78 ? 20 : 0;
  return recentDelta < 0 ? Math.round(base / 2) : base;
}

export function evaluateMlbPostingReadiness(
  player: Player,
  career?: CareerSave
): MlbPostingReadiness {
  const qual = getPlayerPostingQualification(player);
  const alreadyDeparted =
    player.rosterTier === '해외이적' ||
    player.rosterTier === '은퇴' ||
    player.rosterTier === '제외후보';
  const isAlreadyFa = isPlayerActiveFaStatus(player);
  const isIneligibleStatus =
    player.rosterTier === '육성' || isMilitaryServing(player.militaryStatus);
  const attempted = career ? hasPlayerAttemptedMlbPosting(career, player) : false;
  const reapplyDate = career ? getPostingReapplyDate(career, player) : null;
  const isNegotiating = Boolean(
    career?.postingRecords?.some((r) => r.playerId === player.id && r.status === '협상중')
  );
  const clubSeasonRecords = career ? getClubSeasonMlbPostingRecords(career, player.teamId) : [];
  const postingLimit = career ? getMlbPostingSeasonLimit(career) : 1;
  const clubQuotaUsedByOther =
    clubSeasonRecords.length >= postingLimit && !clubSeasonRecords.some((r) => r.playerId === player.id);

  if (
    player.category !== '국내' ||
    alreadyDeparted ||
    isAlreadyFa ||
    isIneligibleStatus ||
    attempted ||
    clubQuotaUsedByOther ||
    !qual.meetsSevenSeasonRule ||
    player.postingBlockedUntilNextNov ||
    player.postedThisYear
  ) {
    return {
      eligible: false,
      tier: '부적합',
      ageSuitability: player.age >= 33 ? '부적합' : '양호',
      acceptanceChancePct: 0,
      estimatedGuaranteeRange: alreadyDeparted
        ? '해외 진출 완료'
        : isAlreadyFa
        ? 'FA(해외 FA)로 APB 진출'
        : isNegotiating
        ? '협상 진행 중'
        : reapplyDate
        ? `${reapplyDate}부터 재신청 가능`
        : attempted
        ? '포스팅 진출 이력 있음'
        : clubQuotaUsedByOther
        ? `오프시즌 한도 ${postingLimit}명 완료`
        : player.postedThisYear
        ? '금시즌 공시 완료'
        : '자격 요건 미충족',
      reason: alreadyDeparted
        ? '이미 해외 진출 또는 은퇴한 선수입니다.'
        : isAlreadyFa
        ? 'FA 신분 선수는 포스팅 대신 FA 시장(해외 FA)에서 APB 구단 제안을 받아 직접 진출할 수 있습니다.'
        : isNegotiating
        ? '이미 APB 포스팅 협상이 진행 중입니다.'
        : reapplyDate
        ? `이번 오프시즌 포스팅 협상이 결렬되어 ${reapplyDate}부터 다시 신청할 수 있습니다.`
        : attempted
        ? '이미 포스팅으로 해외에 진출한 이력이 있습니다. 이후 해외 진출은 FA(해외 FA) 자격으로 진행할 수 있습니다.'
        : clubQuotaUsedByOther
        ? `구단별 오프시즌 해외 이적 한도(${postingLimit}명)를 이미 채웠습니다(${clubSeasonRecords.map((r) => `${r.playerName} ${r.status}`).join(', ')}).`
        : !qual.meetsSevenSeasonRule
        ? `KBO 규약상 1군 등록일수 7시즌(1,015일) 충족 필요 — 현재 ${qual.qualifiedSeasons}시즌(${qual.registrationDays}일)`
        : player.postingBlockedUntilNextNov
        ? '이번 오프시즌 포스팅 협상이 결렬되어 다음 해 11월 1일부터 다시 신청할 수 있습니다.'
        : player.postedThisYear
        ? '이번 시즌 이미 APB 포스팅 공시/협상이 진행 중이거나 완료되었습니다.'
        : '국내 선수만 가능',
    };
  }

  // #7: MLB 포스팅 나이 적합성 + 최근 성적 복합 평가 (만 24~28세 최적, 29~30세 양호, 31~32세 주의, 33세+ 부적합)
  const ageSuitability: MlbPostingReadiness['ageSuitability'] =
    player.age <= 28 ? '최적' : player.age <= 30 ? '양호' : player.age <= 32 ? '주의' : '부적합';
  const recentPerf = computeRecentPerformanceAdjustmentForMlb(player);

  const minorLeagueChancePct = getMinorLeagueOfferChancePct(player, recentPerf.delta);

  if (player.age >= 33) {
    return {
      eligible: true,
      tier: '부적합',
      ageSuitability: '부적합',
      recentStatNote: recentPerf.label,
      minorLeagueChancePct,
      acceptanceChancePct: 0,
      estimatedGuaranteeRange: '입찰 불가 ($0 · 연령 초과)',
      reason: `나이(${player.age}세)가 APB 다년 포스팅 투자 상한(만 32세 이하)을 초과해 빅리그 구단 입찰 불가`,
    };
  }

  // 능력치 + 최근 성적 보정으로 MLB 최상위권 진출 장벽을 현실적으로 엄격하게 유지
  const effectiveAbility = player.ability + recentPerf.delta;
  const ageBonus = player.age <= 27 ? 8 : player.age <= 29 ? 2 : player.age <= 30 ? -8 : player.age === 31 ? -18 : -32;

  if (effectiveAbility >= 88 && player.ability >= 85) {
    return {
      eligible: true,
      tier: player.age >= 31 ? '적합' : '유력',
      ageSuitability,
      recentStatNote: recentPerf.label,
      minorLeagueChancePct,
      acceptanceChancePct: Math.max(42, Math.min(88, 76 + ageBonus)),
      estimatedGuaranteeRange: player.age <= 29 ? '$38M ~ $95M (4~6년)' : '$18M ~ $38M (2~3년)',
      reason:
        player.age <= 29
          ? `전성기 나이(${player.age}세) + 리그 최정상급 기량(${player.ability}) · ${recentPerf.label}`
          : `최정상급 기량(${player.ability})이나 나이(${player.age}세) 영향으로 단기·중형 오퍼 예상 (${recentPerf.label})`,
    };
  }
  if (effectiveAbility >= 85 && player.ability >= 83) {
    return {
      eligible: true,
      tier: player.age >= 31 ? '도전적' : '적합',
      ageSuitability,
      recentStatNote: recentPerf.label,
      minorLeagueChancePct,
      acceptanceChancePct: Math.max(15, Math.min(54, 42 + ageBonus)),
      estimatedGuaranteeRange: player.age <= 29 ? '$16M ~ $36M (3~4년)' : '$9M ~ $18M (2~3년)',
      reason: `리그 최상위권 빅리그 스카우트 평가 (${player.age}세 · ${recentPerf.label})`,
    };
  }
  if (effectiveAbility >= 83 && player.ability >= 82) {
    const chance = Math.max(0, Math.min(24, 16 + ageBonus));
    return {
      eligible: true,
      tier: chance === 0 ? '부적합' : '도전적',
      ageSuitability,
      recentStatNote: recentPerf.label,
      minorLeagueChancePct,
      acceptanceChancePct: chance,
      estimatedGuaranteeRange: chance === 0 ? '입찰 불가 ($0)' : '$6M ~ $14M (1~3년)',
      reason:
        chance === 0
          ? `경계선 평가(능력치 ${player.ability})와 연령(${player.age}세) 부담으로 APB 입찰 구단 없음`
          : `경계선 평가(능력치 ${player.ability} · ${player.age}세 · ${recentPerf.label}) — 무응찰·협상결렬 위험 높음`,
    };
  }
  return {
    eligible: true,
    tier: '부적합',
    ageSuitability,
    recentStatNote: recentPerf.label,
    minorLeagueChancePct,
    acceptanceChancePct: 0,
    estimatedGuaranteeRange: minorLeagueChancePct > 0 ? '마이너 계약 $0.3M ~ $1.5M' : '입찰 불가 ($0)',
    reason:
      minorLeagueChancePct > 0
        ? `메이저 계약 기준(능력치 82 이상 · 종합 83 이상) 미달 (능력치 ${player.ability} · ${recentPerf.label}) — 마이너리그 계약 제안 가능성 ${minorLeagueChancePct}%`
        : `APB 빅리그 스카우트 최상위 기준(능력치 82 이상 · 종합 83 이상) 미달 (능력치 ${player.ability} · ${recentPerf.label}) — 공시 시 무응찰 결렬`,
  };
}

function bumpVersion(v: string): string {
  const m = v.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return `${v}.1`;
  return `v${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

type PostingResult = { nextCareer: CareerSave; backupSnapshot: CareerSave };

function finishUpdate(next: CareerSave, backupSnapshot: CareerSave): PostingResult {
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

function clubName(rec: PostingRecord): string {
  return KBO_TEAMS[rec.teamId]?.shortName ?? String(rec.teamId);
}

/** 신청 자격 확인. 통과하지 못하면 사유를 담은 오류를 던진다 */
function assertCanApply(career: CareerSave, playerId: string): Player {
  if (career.phase === 'REGULAR_SEASON' || career.phase === 'POSTSEASON') {
    throw new Error(
      'APB 포스팅은 정규시즌·포스트시즌이 끝난 뒤 오프시즌 신청 기간(11월 1일 ~ 12월 5일)에만 신청할 수 있습니다.'
    );
  }
  const p = career.players[playerId];
  if (!p || p.teamId !== career.playerTeamId) throw new Error('선수를 찾을 수 없습니다.');
  if (p.category !== '국내') throw new Error('국내 선수만 APB 포스팅 신청이 가능합니다.');
  if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') {
    throw new Error(`${p.name} 선수는 이미 해외 진출·은퇴 또는 웨이버/방출 상태입니다.`);
  }
  if (p.rosterTier === '육성') {
    throw new Error(`${p.name} 선수는 육성선수 신분으로 APB 포스팅 신청 대상이 아닙니다.`);
  }
  if (isMilitaryServing(p.militaryStatus)) {
    throw new Error(`${p.name} 선수는 현재 군 복무 중이므로 APB 포스팅을 신청할 수 없습니다.`);
  }
  if (isPlayerActiveFaStatus(p)) {
    throw new Error(
      `${p.name} 선수는 현재 FA 신분입니다. 포스팅(구단 승인·이적료) 대상이 아니며, [계약 · FA → FA 시장]에서 국내/해외 FA로 진행해야 합니다.`
    );
  }
  if ((career.postingRecords ?? []).some((r) => r.playerId === playerId && r.status === '협상중')) {
    throw new Error(`${p.name} 선수는 이미 APB 포스팅 협상이 진행 중입니다. (중복 공시 불가)`);
  }
  const reapplyDate = getPostingReapplyDate(career, p);
  if (reapplyDate) {
    throw new Error(
      `${p.name} 선수는 이번 오프시즌 포스팅 협상이 결렬되어 ${reapplyDate}부터 다시 신청할 수 있습니다.`
    );
  }
  if (hasPlayerAttemptedMlbPosting(career, p)) {
    throw new Error(
      `${p.name} 선수는 이미 포스팅으로 해외에 진출한 이력이 있습니다. 이후 해외 진출은 FA(해외 FA)로 진행할 수 있습니다.`
    );
  }
  const used = getClubSeasonMlbPostingRecords(career, career.playerTeamId);
  const limit = getMlbPostingSeasonLimit(career);
  if (used.length >= limit) {
    throw new Error(
      `구단별 오프시즌 해외 이적 한도(${limit}명)를 이미 채웠습니다 (${used.map((r) => `${r.playerName} ${r.status}`).join(', ')}).`
    );
  }
  const qual = getPlayerPostingQualification(p);
  if (!qual.meetsSevenSeasonRule) {
    throw new Error(
      `${p.name} 선수는 1군 등록일수 ${qual.qualifiedSeasons}시즌(${qual.registrationDays}일/1,015일)으로 KBO 포스팅 자격(7시즌) 미달입니다.`
    );
  }
  const window = getPostingWindow(career);
  if (!window.isOpen) {
    throw new Error(
      `포스팅 신청 기간은 매년 11월 1일 ~ 12월 5일입니다. 현재 날짜는 ${window.today}이며, 다음 신청은 ${window.nextStart}부터 가능합니다.`
    );
  }
  return p;
}

/** 1단계: 포스팅 신청 접수. 아직 승인 전이며 구단 한도도 차지하지 않는다 */
export function requestMlbPosting(career: CareerSave, playerId: string): PostingResult {
  const p = assertCanApply(career, playerId);
  if ((career.postingRecords ?? []).some((r) => r.playerId === playerId && r.status === '심사중')) {
    throw new Error(`${p.name} 선수의 포스팅 신청은 이미 접수되어 승인을 기다리고 있습니다.`);
  }
  const next = cloneCareerState(career);
  const today = getPostingWindow(next).today;
  next.postingRecords = next.postingRecords ?? [];
  const rec: PostingRecord = {
    id: `post-${p.id}-${Date.now()}`,
    playerId: p.id,
    playerName: p.name,
    teamId: p.teamId,
    cycleSeason: getMlbPostingCycleSeason(next),
    rulesVersion: POSTING_RULES_VERSION,
    requestedDate: today,
    announcedDate: '',
    deadlineDate: '',
    offers: [],
    status: '심사중',
    feePaidUsd: 0,
  };
  next.postingRecords.unshift(rec);
  next.transactionLogs.unshift({
    id: `tx-post-req-${rec.id}`,
    date: today,
    type: '포스팅',
    teamId: next.playerTeamId,
    summary: `${p.name} APB 포스팅 신청 접수 (단장 승인 대기)`,
  });
  pushNews(next, {
    date: today,
    category: 'MLB소식',
    headline: `[APB 포스팅 신청] ${clubName(rec)} ${p.name}, 해외 진출 도전 의사 전달`,
    body: `${p.name}(${p.position}, ${p.age}세) 선수가 구단에 APB 포스팅을 신청했습니다. 구단이 승인하면 공시 후 30일 동안 APB 구단과 협상할 수 있습니다.`,
    teamId: p.teamId,
    playerId: p.id,
    isHighlight: false,
  });
  return finishUpdate(next, career);
}

/** 2단계: 단장의 승인 또는 거절. 승인하면 다음 날 공시되고 30일 협상 기간이 시작된다 */
export function decideMlbPostingApproval(
  career: CareerSave,
  postingId: string,
  approve: boolean
): PostingResult {
  const current = (career.postingRecords ?? []).find((r) => r.id === postingId);
  if (!current || current.status !== '심사중') {
    throw new Error('승인을 기다리는 포스팅 신청을 찾을 수 없습니다.');
  }
  if (current.teamId !== career.playerTeamId) {
    throw new Error('우리 구단 선수의 포스팅만 결정할 수 있습니다.');
  }
  if (approve) assertCanApply(career, current.playerId);

  const next = cloneCareerState(career);
  const rec = next.postingRecords.find((r) => r.id === postingId)!;
  const p = next.players[rec.playerId];
  const today = getPostingWindow(next).today;
  if (p) p.postingRequested = false;
  for (const c of next.complaints ?? []) {
    if (!c.resolved && c.playerId === rec.playerId && c.reason === '포스팅희망') {
      c.resolved = true;
      c.resolutionNote = approve
        ? '구단이 포스팅을 승인했습니다.'
        : '구단이 이번 포스팅을 승인하지 않았습니다.';
    }
  }

  if (!approve) {
    rec.status = '승인거절';
    rec.resolvedDate = today;
    rec.rejectionReason = '구단이 포스팅을 승인하지 않았습니다.';
    next.transactionLogs.unshift({
      id: `tx-post-deny-${rec.id}`,
      date: today,
      type: '포스팅',
      teamId: next.playerTeamId,
      summary: `${rec.playerName} APB 포스팅 승인 거절 → 원소속 잔류`,
    });
    pushNews(next, {
      date: today,
      category: 'MLB소식',
      headline: `[APB 포스팅 불허] ${clubName(rec)}, ${rec.playerName} 포스팅 승인하지 않기로`,
      body: `구단은 ${rec.playerName} 선수의 이번 APB 포스팅을 승인하지 않기로 결정했습니다. 선수는 원소속 구단에서 다음 시즌을 준비합니다.`,
      teamId: rec.teamId,
      playerId: rec.playerId,
      isHighlight: false,
    });
    return finishUpdate(next, career);
  }

  const rng = new SeededRng(next.rngState);
  const { announced, deadline } = getPostingNegotiationDates(today);
  rec.status = '협상중';
  rec.approvedDate = today;
  rec.announcedDate = announced;
  rec.deadlineDate = deadline;
  rec.offersChecked = false;
  rec.offersExpectedDate = addDaysIso(announced, rng.int(6, 18));
  p.postedThisYear = true;
  p.mlbPostingAttempted = true;
  const used = getClubSeasonMlbPostingRecords(next, next.playerTeamId).length;
  next.transactionLogs.unshift({
    id: `tx-post-${rec.id}`,
    date: today,
    type: '포스팅',
    teamId: next.playerTeamId,
    summary: `${p.name} APB 포스팅 승인 · ${announced} 공시 (협상 마감 ${deadline} · 오프시즌 한도 ${used}/${getMlbPostingSeasonLimit(next)}명)`,
  });
  pushNews(next, {
    date: today,
    category: 'MLB소식',
    headline: `[APB 포스팅 승인] ${clubName(rec)}, ${p.name} 해외 진출 도전 허락`,
    body: `구단이 ${p.name}(${p.position}, ${p.age}세) 선수의 APB 포스팅을 승인했습니다. ${announced} 공시 이후 ${deadline}까지 30일 동안 APB 구단과 메이저·마이너 계약을 협상합니다.`,
    teamId: rec.teamId,
    playerId: p.id,
    isHighlight: true,
  });
  next.rngState = rng.getState();
  return finishUpdate(next, career);
}

/** 신청과 승인을 한 번에 처리 (선수가 먼저 포스팅을 요청해 단장이 바로 승인하는 경우) */
export function submitMlbPosting(career: CareerSave, playerId: string): PostingResult {
  const pending = (career.postingRecords ?? []).find((r) => r.playerId === playerId && r.status === '심사중');
  const requested = pending ? career : requestMlbPosting(career, playerId).nextCareer;
  const rec = pending ?? requested.postingRecords[0];
  return { nextCareer: decideMlbPostingApproval(requested, rec.id, true).nextCareer, backupSnapshot: career };
}

function buildMajorOffers(p: Player, rng: SeededRng): PostingOffer[] {
  // #8: 현실적인 KBO→MLB 포스팅 계약 규모 ($6M ~ $105M)
  const maxOffers = p.ability >= 88 && p.age <= 28 ? 3 : p.ability >= 85 ? 2 : 1;
  const numOffers = rng.int(1, maxOffers);
  const shuffledClubs = rng.shuffle(MLB_CLUBS).slice(0, numOffers);
  const ageMultiplier = p.age <= 26 ? 1.18 : p.age <= 29 ? 1.02 : p.age <= 30 ? 0.84 : 0.64;
  return shuffledClubs.map((club) => {
    let rawM = 10;
    if (p.ability >= 88) {
      rawM = 46 + (p.ability - 88) * 8.5 + rng.int(4, 18);
    } else if (p.ability >= 85) {
      rawM = 22 + (p.ability - 85) * 6 + rng.int(2, 10);
    } else if (p.ability >= 83) {
      rawM = 12 + (p.ability - 83) * 3.5 + rng.int(1, 6);
    } else {
      rawM = 7 + (p.ability - 82) * 2 + rng.int(1, 4);
    }
    const baseM = Math.max(6, Math.min(105, Math.round(rawM * ageMultiplier)));
    const years =
      p.age >= 32
        ? rng.int(2, 3)
        : baseM >= 60
        ? rng.int(5, 6)
        : baseM >= 28
        ? rng.int(3, 4)
        : rng.int(2, 3);
    return {
      mlbTeam: club,
      years,
      guaranteedUsdMillions: baseM,
      postingFeeUsd: calculateMlbPostingFeeUsd(baseM),
      contractTier: '메이저계약' as const,
    };
  });
}

function buildMinorOffers(p: Player, rng: SeededRng): PostingOffer[] {
  return rng
    .shuffle(MLB_CLUBS)
    .slice(0, rng.int(1, 2))
    .map((club) => {
      const bonusM = Number((0.3 + Math.max(0, p.ability - 78) * 0.15 + rng.int(0, 6) / 10).toFixed(1));
      return {
        mlbTeam: club,
        years: 1,
        guaranteedUsdMillions: bonusM,
        postingFeeUsd: calculateMinorPostingFeeUsd(bonusM),
        contractTier: '마이너계약' as const,
      };
    });
}

function explainNoOffer(p: Player | undefined): string {
  if (!p) return '협상 기간 안에 정식 제안이 없었습니다.';
  if (p.age >= 33) return `나이(${p.age}세) 부담으로 제안한 해외 구단이 없었습니다.`;
  if (p.ability < 82) {
    return `메이저 계약 기준(능력치 82 이상)에 못 미쳐(현재 ${p.ability}) 제안한 해외 구단이 없었습니다.`;
  }
  return '계약 규모와 시장 수요가 맞지 않아 30일 협상 기간 안에 정식 제안이 없었습니다.';
}

/** 협상 결렬 처리: 선수는 원소속 구단에 그대로 남고 다음 해 11월 1일부터 다시 신청할 수 있다 */
export function closePostingAsFailedInPlace(
  next: CareerSave,
  rec: PostingRecord,
  reason: string,
  dateIso: string
): void {
  const cycle = getPostingRecordCycle(rec);
  rec.status = '협상결렬';
  rec.feePaidUsd = 0;
  rec.rejectionReason = reason;
  rec.resolvedDate = dateIso;
  const p = next.players[rec.playerId];
  if (p) {
    // 해를 넘긴 뒤의 결렬은 기록으로만 판정 (플래그는 연도 전환 때 초기화되므로 남아 있으면 1년 더 막힘)
    if (cycle === next.season && next.offseasonRolledOverSeason !== next.season) p.postingBlockedUntilNextNov = true;
    p.mlbPostingAttempted = true;
  }
  const reapply = Number.isFinite(cycle) ? `${cycle + 1}년 11월 1일` : '다음 해 11월 1일';
  next.transactionLogs.unshift({
    id: `tx-post-fail-${rec.id}`,
    date: dateIso,
    type: '포스팅',
    teamId: rec.teamId,
    summary: `${rec.playerName} APB 포스팅 협상 결렬 → 원소속 구단 복귀 (${reapply}부터 재신청 가능)`,
    detail: reason,
  });
  pushNews(next, {
    date: dateIso,
    category: 'MLB소식',
    headline: `[APB 포스팅 결렬] ${clubName(rec)} ${rec.playerName}, 원소속 구단으로 복귀`,
    body: `${reason} ${rec.playerName} 선수는 원소속 구단에서 다음 시즌을 뛰며, ${reapply}부터 포스팅을 다시 신청할 수 있습니다.`,
    teamId: rec.teamId,
    playerId: rec.playerId,
    isHighlight: false,
  });
}

/** 공시 이후 시장 평가 (공시 여부와 무관하게 능력·나이·성적만 본다) */
function evaluatePostingMarket(p: Player): { majorPct: number; minorPct: number } {
  const r = evaluateMlbPostingReadiness({ ...p, postedThisYear: false, postingBlockedUntilNextNov: false });
  return { majorPct: r.acceptanceChancePct, minorPct: r.minorLeagueChancePct ?? 0 };
}

/**
 * 게임 날짜가 바뀔 때 포스팅 일정을 진행한다. (제안 도착 → 마감 결렬, AI 구단 협상 결과)
 * 단장이 결정할 일은 대신 처리하지 않으며, 마감일이 지난 건만 규정대로 끝낸다.
 * @returns 단장에게 알릴 우리 구단 소식
 */
export function processMlbPostingTimelineInPlace(next: CareerSave, dateIso: string): string[] {
  const events: string[] = [];
  const open = (next.postingRecords ?? []).filter(
    (r) => isNewRulePosting(r) && (r.status === '심사중' || r.status === '협상중')
  );
  if (open.length === 0) return events;
  const rng = new SeededRng((next.rngState + next.season * 409) >>> 0);

  for (const rec of open) {
    if (rec.teamId !== next.playerTeamId) {
      const dueDate = rec.offersExpectedDate ?? rec.deadlineDate;
      if (rec.status === '심사중') {
        rec.status = '승인거절';
        rec.resolvedDate = dateIso;
      } else if (dateIso >= dueDate) {
        resolveAiMlbPostingInPlace(next, rec, rng, dueDate);
      }
      continue;
    }

    if (rec.status === '심사중') {
      const windowEnd = `${getPostingRecordCycle(rec)}-12-05`;
      if (dateIso > windowEnd) {
        rec.status = '승인거절';
        rec.resolvedDate = windowEnd;
        rec.rejectionReason = '신청 기간(12월 5일) 안에 구단 승인이 없어 신청이 종료되었습니다.';
        events.push(`[포스팅] ${rec.playerName} 선수의 신청이 승인 없이 마감되었습니다.`);
      }
      continue;
    }

    const p = next.players[rec.playerId];
    const dueDate = rec.offersExpectedDate ?? rec.announcedDate;
    if (!rec.offersChecked && dateIso >= dueDate) {
      rec.offersChecked = true;
      if (p && p.teamId === rec.teamId && (p.rosterTier === '1군' || p.rosterTier === '2군')) {
        const market = evaluatePostingMarket(p);
        if (rng.next() * 100 < market.majorPct) rec.offers = buildMajorOffers(p, rng);
        else if (rng.next() * 100 < market.minorPct) rec.offers = buildMinorOffers(p, rng);
      }
      if (rec.offers.length > 0) {
        const league = rec.offers[0].contractTier === '마이너계약' ? '마이너리그' : '메이저리그';
        events.push(
          `[포스팅] ${rec.playerName} 선수에게 해외 구단의 ${league} 계약 제안 ${rec.offers.length}건이 도착했습니다. ${rec.deadlineDate}까지 결정해 주세요.`
        );
        pushNews(next, {
          date: dueDate,
          category: 'MLB소식',
          headline: `[APB 포스팅 협상] ${clubName(rec)} ${rec.playerName}, ${league} 계약 제안 ${rec.offers.length}건 접수`,
          body: `${rec.offers.map((o) => `${o.mlbTeam} ${o.years}년 $${o.guaranteedUsdMillions}M`).join(', ')}. 협상 마감일은 ${rec.deadlineDate}입니다.`,
          teamId: rec.teamId,
          playerId: rec.playerId,
          isHighlight: true,
        });
      } else {
        events.push(
          `[포스팅] 아직 ${rec.playerName} 선수에게 정식 제안을 한 해외 구단이 없습니다. (협상 마감 ${rec.deadlineDate})`
        );
      }
    }
    const expired = rec.offers.length > 0 ? dateIso > rec.deadlineDate : dateIso >= rec.deadlineDate;
    if (rec.offersChecked && expired) {
      const reason =
        rec.offers.length > 0
          ? `협상 마감일(${rec.deadlineDate})까지 계약이 확정되지 않았습니다.`
          : explainNoOffer(p);
      closePostingAsFailedInPlace(next, rec, reason, rec.deadlineDate);
      events.push(`[포스팅] ${rec.playerName} 선수의 협상이 결렬되어 우리 구단에 남습니다.`);
    }
  }
  next.rngState = rng.getState();
  return events;
}

/**
 * 시상식을 마친 뒤 바로 새해로 넘기지 않고 포스팅 신청 기간에 머물러야 하는지.
 * 진행 중인 포스팅이 있거나, 신청 기간 안에 도전할 만한 우리 구단 선수가 있을 때만 true.
 */
export function shouldStayForPostingWindow(career: CareerSave): boolean {
  if (career.phase !== 'OFFSEASON' || career.offseasonRolledOverSeason === career.season) return false;
  if (
    (career.postingRecords ?? []).some(
      (r) => r.teamId === career.playerTeamId && (r.status === '심사중' || r.status === '협상중')
    )
  ) {
    return true;
  }
  const window = getPostingWindow(career);
  if (window.today > window.end) return false;
  return Object.values(career.players).some((p) => {
    if (p.teamId !== career.playerTeamId || p.category !== '국내') return false;
    if (p.rosterTier !== '1군' && p.rosterTier !== '2군') return false;
    const r = evaluateMlbPostingReadiness(p, career);
    return (
      r.eligible &&
      (Boolean(p.postingRequested) || r.acceptanceChancePct > 0 || (r.minorLeagueChancePct ?? 0) > 0)
    );
  });
}
