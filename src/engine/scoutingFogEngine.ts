import { legacyFnv } from '../data/legacyNameSeeds';
import { cloneCareerState } from './cloneCareerState';
import { KBO_TEAMS } from '../data/kboTeams';
import { getLiveCareerStats } from '../data/playerMetadata';
import { BatterStats, CareerSave, PitcherStats, Player } from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';

export const SCOUT_DISPATCH_COST_BILLION = 0.2;

export interface ScoutedRatingView {
  isFogged: boolean;
  accuracyPct: number;
  ovrText: string;
  potText: string;
  minOvr: number;
  maxOvr: number;
  minPot: number;
  maxPot: number;
  statusLabel: string;
}

function stableHashInt(key: string): number {
  const h = legacyFnv(key);
  return Math.abs(h);
}

/**
 * KBO 등록 로스터 외부 선수(외국인 영입풀·육성 트라이아웃·아마추어·해외파·신인 드래프트 타구단 지명 등)의
 * 리얼 스카우팅(안개) 추정 범위 문자열을 결정론적으로 생성합니다.
 */
export function formatFoggedRatingRange(
  seedKey: string,
  value: number,
  halfWidth = 4,
  minBound = 25,
  maxBound = 99
): string {
  const { minVal, maxVal } = getFoggedRatingBounds(seedKey, value, halfWidth, minBound, maxBound);
  return `${minVal}~${maxVal}`;
}

export function getFoggedRatingBounds(
  seedKey: string,
  value: number,
  halfWidth = 4,
  minBound = 25,
  maxBound = 99
): { minVal: number; maxVal: number; midpoint: number } {
  const exact = Math.round(value);
  const h = stableHashInt(seedKey);
  const jitter = (h % (halfWidth + 1)) - Math.floor(halfWidth / 2);
  const center = Math.max(minBound, Math.min(maxBound, exact + jitter));
  const minVal = Math.max(minBound, Math.min(exact, center - halfWidth));
  const maxVal = Math.min(maxBound, Math.max(exact, center + halfWidth));
  return { minVal, maxVal, midpoint: (minVal + maxVal) / 2 };
}

export function getScoutedSortValues(
  career: CareerSave,
  player: Player,
  fogEnabled: boolean
): { ovr: number; pot: number; isFogged: boolean } {
  const view = getScoutedRatingDisplay(career, player, fogEnabled);
  return {
    ovr: (view.minOvr + view.maxOvr) / 2,
    pot: (view.minPot + view.maxPot) / 2,
    isFogged: view.isFogged,
  };
}

/**
 * 리얼 스카우팅(안개) 모드에서 선수의 능력치 표시 범위를 계산합니다.
 * - 모드 OFF, 우리 구단 소속, 은퇴 선수, 또는 정밀 스카우트 파견 완료 선수는 100% 정확한 수치 반환.
 * - 타 구단/FA 선수는 1군 노출도와 서비스 타임에 따라 ±2 ~ ±6 범위로 표시.
 */
export function getScoutedRatingDisplay(
  career: CareerSave,
  player: Player,
  fogEnabled: boolean
): ScoutedRatingView {
  const exactOvr = Math.round(player.ability);
  const exactPot = Math.round(player.potential);

  const isRetired = player.rosterTier === '은퇴';
  const isOverseas = player.rosterTier === '해외이적';
  const isOwnClub =
    player.teamId === career.playerTeamId &&
    !isRetired &&
    !isOverseas &&
    player.rosterTier !== 'FA' &&
    player.rosterTier !== '제외후보';
  const scoutRec = career.scoutedPlayerIds?.[player.id];
  const isScouted = Boolean(scoutRec && scoutRec.accuracy >= 100);

  if (!fogEnabled || career.editorRevealAllRatings || isOwnClub || isRetired || isOverseas || isScouted) {
    return {
      isFogged: false,
      accuracyPct: 100,
      ovrText: `${exactOvr}`,
      potText: `${exactPot}`,
      minOvr: exactOvr,
      maxOvr: exactOvr,
      minPot: exactPot,
      maxPot: exactPot,
      statusLabel: career.editorRevealAllRatings
        ? '에디터 전체 공개'
        : isOwnClub
        ? '우리 구단 (정밀 파악)'
        : isOverseas
        ? '해외이적 (해외 리그 소속)'
        : isScouted
        ? `정밀 스카우팅 완료 (${scoutRec?.scoutedSeason ?? career.season})`
        : '정확 수치',
    };
  }

  // 타 구단/FA 선수의 1군 노출도에 따라 스카우팅 정확도 산출 (getLiveCareerStats는 이미 당해 시즌 G를 포함)
  const liveCareer = getLiveCareerStats(player);
  const seasonG =
    player.role === '타자'
      ? (player.stats as BatterStats)?.G ?? 0
      : (player.stats as PitcherStats)?.G ?? 0;
  const g1 = Math.max(seasonG, liveCareer?.G ?? 0);
  const svc = player.serviceYears ?? 0;

  let margin = 6;
  let accuracyPct = 58;
  let statusLabel = '미확인 유망주/2군 (오차 큼)';

  if (player.rosterTier === '1군' && (svc >= 5 || g1 >= 250)) {
    margin = 2;
    accuracyPct = 86;
    statusLabel = '1군 베테랑 (높은 노출도)';
  } else if (player.rosterTier === '1군' || svc >= 2 || g1 >= 60) {
    margin = 4;
    accuracyPct = 72;
    statusLabel = '일반 스카우팅 (표본 보통)';
  }

  // 결정론적 해시 오프셋으로 매 렌더마다 숫자가 흔들리지 않으면서 실제 수치를 항상 포함
  const ovrSeed = stableHashInt(`${career.careerId}:${career.season}:ovr:${player.id}`);
  const potSeed = stableHashInt(`${career.careerId}:${career.season}:pot:${player.id}`);

  const ovrSkew = (ovrSeed % (margin + 1)) - Math.floor(margin / 2);
  const potSkew = (potSeed % (margin + 1)) - Math.floor(margin / 2);

  const rawMinOvr = Math.min(exactOvr, exactOvr - margin + ovrSkew);
  const rawMaxOvr = Math.max(exactOvr, rawMinOvr + margin * 2);
  const minOvr = Math.max(30, Math.min(99, rawMinOvr));
  const maxOvr = Math.max(minOvr, Math.min(99, rawMaxOvr));

  const rawMinPot = Math.min(exactPot, exactPot - margin + potSkew);
  const rawMaxPot = Math.max(exactPot, rawMinPot + margin * 2);
  const minPot = Math.max(minOvr, Math.min(99, rawMinPot));
  const maxPot = Math.max(minPot, Math.min(99, rawMaxPot));

  return {
    isFogged: true,
    accuracyPct,
    ovrText: `${minOvr}~${maxOvr}`,
    potText: `${minPot}~${maxPot}`,
    minOvr,
    maxOvr,
    minPot,
    maxPot,
    statusLabel,
  };
}

/**
 * 타 구단/FA 선수 1인에게 정밀 스카우트를 파견하여 OVR/POT 및 세부 툴을 100% 해금합니다 (0.2억 원).
 */
export function dispatchScoutForPlayer(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const target = career.players[playerId];
  if (!target) {
    throw new Error('해당 선수를 찾을 수 없습니다.');
  }
  if (target.rosterTier === '은퇴' || target.rosterTier === '해외이적') {
    throw new Error(`${target.name} 선수는 이미 공개 기록이 확인된 은퇴/해외이적 선수로 스카우트 파견 대상이 아닙니다.`);
  }
  const isActiveOwnClub =
    target.teamId === career.playerTeamId &&
    target.rosterTier !== 'FA' &&
    target.rosterTier !== '제외후보';
  if (isActiveOwnClub) {
    throw new Error('우리 구단 소속 선수는 이미 정밀 스카우팅이 완료되어 있습니다.');
  }
  if (career.scoutedPlayerIds?.[playerId]?.accuracy === 100) {
    throw new Error(`${target.name} 선수는 이미 정밀 스카우팅 보고서가 확보되어 있습니다.`);
  }
  if (
    career.finances.cashBalanceBillion !== null &&
    career.finances.cashBalanceBillion < SCOUT_DISPATCH_COST_BILLION
  ) {
    throw new Error(
      `스카우트 파견 비용(${SCOUT_DISPATCH_COST_BILLION}억 원)이 부족합니다.`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const dateStr = getCareerCurrentIsoDate(next);

  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion - SCOUT_DISPATCH_COST_BILLION).toFixed(2)
    );
    next.finances.krwCashPaidBillion = Number(
      ((next.finances.krwCashPaidBillion ?? 0) + SCOUT_DISPATCH_COST_BILLION).toFixed(2)
    );
    next.finances.seasonExpenseBillion = Number(
      ((next.finances.seasonExpenseBillion ?? 0) + SCOUT_DISPATCH_COST_BILLION).toFixed(2)
    );
    next.finances.operatingExpenseBillion = Number(
      ((next.finances.operatingExpenseBillion ?? 0) + SCOUT_DISPATCH_COST_BILLION).toFixed(2)
    );
  } else {
    next.finances.krwUnpaidBillion = Number(
      ((next.finances.krwUnpaidBillion ?? 0) + SCOUT_DISPATCH_COST_BILLION).toFixed(2)
    );
    if (!next.finances.obligations) next.finances.obligations = [];
    next.finances.obligations.unshift({
      id: `obl-scout-${Date.now()}-${playerId}`,
      label: `정밀 스카우트 파견 (${target.name})`,
      currency: 'KRW',
      amount: SCOUT_DISPATCH_COST_BILLION,
      paidAmount: 0,
    });
  }

  if (!next.scoutedPlayerIds) next.scoutedPlayerIds = {};
  next.scoutedPlayerIds[playerId] = {
    scoutedSeason: next.season,
    accuracy: 100,
    date: dateStr,
  };

  next.transactionLogs.unshift({
    id: `tx-scout-${Date.now()}-${playerId}`,
    date: dateStr,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `[정밀 스카우트 파견] ${KBO_TEAMS[target.teamId]?.shortName ?? target.teamId} ${target.name} (${target.position}) 스카우팅 리포트 확보 (OVR ${target.ability}/POT ${target.potential} · ${SCOUT_DISPATCH_COST_BILLION}억 원)`,
  });

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    backupSnapshot,
    message: `${target.name} 정밀 스카우팅 리포트 확보 완료! (실제 OVR ${target.ability} / POT ${target.potential} · -${SCOUT_DISPATCH_COST_BILLION}억 원)`,
  };
}
