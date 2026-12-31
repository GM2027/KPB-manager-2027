import { KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  InjuryBodyPart,
  InjuryRecord,
  Player,
  PlayerInjuryHistoryEntry,
  RehabStageLabel,
  RehabStageNumber,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { addDaysToIsoDate } from './faCompensationEngine';
import { restoreHealedPlayerGameDayActiveInPlace } from './expansionRules';
import { markInjuryDemotedPlayerForRecallInPlace, placeReturnedPlayerInPlace } from './injuryRecallEngine';

export const REHAB_STAGES: Array<{ stage: RehabStageNumber; label: RehabStageLabel; minPct: number; shortLabel: string }> = [
  { stage: 1, label: '1. 부상 진단', minPct: 0, shortLabel: '진단' },
  { stage: 2, label: '2. 치료 및 회복', minPct: 12, shortLabel: '치료' },
  { stage: 3, label: '3. 기초 컨디션 회복', minPct: 30, shortLabel: '기초회복' },
  { stage: 4, label: '4. 개인 훈련', minPct: 50, shortLabel: '개인훈련' },
  { stage: 5, label: '5. 팀 훈련 복귀', minPct: 70, shortLabel: '팀훈련' },
  { stage: 6, label: '6. 2군 재활 경기', minPct: 85, shortLabel: '2군재활' },
  { stage: 7, label: '7. 1군 복귀 가능', minPct: 100, shortLabel: '1군가능' },
];

export function inferInjuryBodyPart(description: string): InjuryBodyPart {
  const d = description || '';
  if (/(어깨|회전근|견갑)/.test(d)) return '어깨';
  if (/(팔꿈치|전완|토미)/.test(d)) return '팔꿈치';
  if (/(허리|요추|등)/.test(d)) return '허리';
  if (/(햄스트링|허벅지|대퇴)/.test(d)) return '햄스트링';
  if (/(무릎|십자|연골)/.test(d)) return '무릎';
  if (/(발목|종아리|아킬레스|발)/.test(d)) return '발목';
  if (/(손목|손가락|손바닥|손등|물집)/.test(d)) return '손목·손가락';
  if (/(옆구리|내복사근|복근|늑골)/.test(d)) return '내복사근';
  if (/인대/.test(d)) return '팔꿈치';
  return '근육 피로';
}

export function getRehabStageFromProgress(
  pct: number,
  daysRemaining: number,
  rehabGamesPlayed = 0,
  rehabGamesTarget = 0
): { stage: RehabStageNumber; label: RehabStageLabel } {
  if (daysRemaining <= 0 && rehabGamesPlayed >= rehabGamesTarget) {
    return { stage: 7, label: '7. 1군 복귀 가능' };
  }
  if (daysRemaining <= 0 || pct >= 85) {
    return { stage: 6, label: '6. 2군 재활 경기' };
  }
  if (pct >= 70) return { stage: 5, label: '5. 팀 훈련 복귀' };
  if (pct >= 50) return { stage: 4, label: '4. 개인 훈련' };
  if (pct >= 30) return { stage: 3, label: '3. 기초 컨디션 회복' };
  if (pct >= 12) return { stage: 2, label: '2. 치료 및 회복' };
  return { stage: 1, label: '1. 부상 진단' };
}

/**
 * 부상 레코드에 7단계 재활 메타데이터(부위 · 진행도 · 예상 복귀일 · 컨디션 · 재발 위험도 · 의료/코치 소견)를 동기화합니다.
 */
export function hydrateInjuryRehabStateInPlace(career: CareerSave, player: Player): void {
  const inj = player.injury;
  if (!inj) return;

  const total = Math.max(1, inj.daysTotal);
  const rem = Math.max(0, inj.daysRemaining);
  const done = Math.max(0, total - rem);
  const basePct = rem <= 0 ? 100 : Math.min(99, Math.round((done / total) * 100));

  if (!inj.bodyPart) {
    inj.bodyPart = inferInjuryBodyPart(inj.description);
  }
  // 부상 당일: 사용자 구단에서 맡고 있던 주전 자리 기억
  if (inj.startingSlot === undefined && rem === total && player.teamId === career.playerTeamId && player.rosterTier === '1군') {
    const team = career.teams?.[player.teamId];
    if (team?.lineupOrder.includes(player.id)) {
      inj.startingSlot = { kind: 'LINEUP', position: team.lineupPositions?.[player.id] ?? player.position };
    } else if (team?.rotationOrder.includes(player.id)) {
      inj.startingSlot = { kind: 'ROTATION' };
    }
  }
  if (inj.rehabGamesTarget === undefined) {
    inj.rehabGamesTarget =
      inj.daysTotal >= 45 ? 5 : inj.daysTotal >= 21 ? 3 : inj.daysTotal >= 10 ? 1 : 0;
  }
  if (inj.rehabGamesPlayed === undefined) {
    inj.rehabGamesPlayed = 0;
  }
  if (rem <= 0 && inj.rehabGamesPlayed < inj.rehabGamesTarget) {
    // 자연 회복 완료 시 위임 중이거나 단기 부상이면 재활 경기 자동 완료, 장기 부상은 2군 재활 경기 단계 유지
    if (inj.rehabDelegated || inj.daysTotal < 14) {
      inj.rehabGamesPlayed = inj.rehabGamesTarget;
    }
  }

  const { stage, label } = getRehabStageFromProgress(
    basePct,
    rem,
    inj.rehabGamesPlayed,
    inj.rehabGamesTarget
  );
  inj.rehabStage = stage;
  inj.rehabStageLabel = label;
  inj.rehabProgress = stage === 7 ? 100 : Math.min(99, basePct);

  const curDate = getCareerCurrentIsoDate(career);
  const extraRehabDays = Math.max(0, (inj.rehabGamesTarget ?? 0) - (inj.rehabGamesPlayed ?? 0)) * 2;
  inj.estimatedReturnDate = addDaysToIsoDate(curDate, rem + extraRehabDays);

  // 컨디션(0..100) 및 재발 위험도(0..100)
  const medLevel = career.finances?.investments?.medicalLevel ?? 2;
  const histPenalty = Math.min(24, (player.injuryHistoryCount ?? 0) * 6);
  const severityBaseRisk =
    inj.severity === '장기'
      ? 26
      : inj.severity === '보통'
      ? 16
      : 8;
  const stageRiskOffset = Math.max(0, (7 - stage) * 9);
  inj.rehabCondition = Math.max(25, Math.min(100, Math.round(30 + inj.rehabProgress * 0.68)));
  inj.reinjuryRiskPct = Math.max(
    4,
    Math.min(
      88,
      Math.round(severityBaseRisk + stageRiskOffset + histPenalty - medLevel * 3)
    )
  );

  // 의료진 & 코치진 평가 소견
  if (stage === 7) {
    inj.medicalClearance = '완전회복';
    inj.medicalOpinion = `[메디컬 완치 판정] ${inj.bodyPart} 부위 조직 회복 완료 (재발 위험 ${inj.reinjuryRiskPct}%). 1군 복귀 가능.`;
    inj.coachOpinion = `[코치진 실전 평가] 2군 재활 경기(${inj.rehabGamesPlayed}/${inj.rehabGamesTarget}G) 및 팀 훈련 정상 소화. 단장 승인 시 즉시, 승인하지 않아도 며칠 안에 자동 복귀.`;
    if (player.teamId === career.playerTeamId) {
      inj.awaitingUserActivation = true;
    }
  } else if (stage >= 5) {
    inj.medicalClearance = inj.rehabProgress >= 60 ? '조기복귀가능' : '재활중';
    inj.medicalOpinion = `[메디컬 경과 양호] ${inj.bodyPart} 통증 해소. ${stage === 6 ? '2군 재활 경기 점검 중' : '팀 훈련 단계 진입'} (예상 복귀 ${inj.estimatedReturnDate}).`;
    inj.coachOpinion =
      stage === 6
        ? `[코치진 평가] 2군 실전 경기에서 타이밍·밸런스 점검 중 (${inj.rehabGamesPlayed}/${inj.rehabGamesTarget}G 완료).`
        : `[코치진 평가] 팀 훈련 합류 완료. 실전 감각 회복 전 무리한 1군 투입은 권장하지 않습니다.`;
  } else if (stage >= 3) {
    inj.medicalClearance = '재활중';
    inj.medicalOpinion = `[메디컬 재활 진행] ${inj.bodyPart} 기초 근력·가동 범위 회복 중 (컨디션 ${inj.rehabCondition}%).`;
    inj.coachOpinion = '[코치진 평가] 1군 경기 출전 불가 — 개인 훈련 및 기초 컨디셔닝에 전념해야 합니다.';
  } else {
    inj.medicalClearance = '재활중';
    inj.medicalOpinion = `[메디컬 집중 치료] ${inj.bodyPart} ${inj.description} — 안정 및 염증 치료 우선 단계.`;
    inj.coachOpinion = '[코치진 평가] 절대 안정 필요 — 모든 실전·팀 훈련 금지.';
  }
}

/**
 * 재활 중인 선수의 무리한 1군 출전 차단 판정
 * - 1~6단계(awaitingUserActivation !== true)에서는 1군 경기 출전을 금지합니다.
 */
export function isPlayerBlockedFromFirstTeamByRehab(player: Player): boolean {
  if (!player.injury) return false;
  if (player.injury.awaitingUserActivation && player.injury.rehabStage === 7) {
    return true; // 최종 1군 복귀 등록 승인 전까지 자동 투입 차단
  }
  return (player.injury.rehabStage ?? 1) < 7 || player.injury.daysRemaining > 0;
}

/**
 * 완료된 부상·재활 기록을 선수 프로필에 영구 저장하고 장기 부상 복귀 시 실전 감각 점진 회복(postInjuryRust) 설정
 */
export function archiveCompletedInjuryInPlace(
  career: CareerSave,
  player: Player,
  inj: InjuryRecord,
  options: { rushedReturn: boolean }
): void {
  const dateStr = getCareerCurrentIsoDate(career);
  if (!Array.isArray(player.injuryHistoryRecords)) {
    player.injuryHistoryRecords = [];
  }
  const bodyPart = inj.bodyPart ?? inferInjuryBodyPart(inj.description);
  const hadPriorSamePart = player.injuryHistoryRecords.some((r) => r.bodyPart === bodyPart);

  const entry: PlayerInjuryHistoryEntry = {
    id: inj.id || `inj-hist-${Date.now()}`,
    season: career.season,
    occurredDate: inj.occurredDate || dateStr,
    returnDate: dateStr,
    bodyPart,
    description: inj.description,
    severity: inj.severity,
    daysTotal: inj.daysTotal,
    actualDaysOut: Math.max(1, inj.daysTotal - Math.max(0, inj.daysRemaining)),
    rehabGamesPlayed: inj.rehabGamesPlayed ?? 0,
    rushedReturn: options.rushedReturn,
    reinjuryFlag: hadPriorSamePart,
  };
  player.injuryHistoryRecords.unshift(entry);
  player.injuryHistoryRecords = player.injuryHistoryRecords.slice(0, 25);

  // 장기 부상(21일 이상) 또는 조기 복귀 강행 시 실전 감각 점진 회복 상태 부여 (단순 경미 부상은 능력치/감각 하락 없음)
  if (inj.daysTotal >= 21 || options.rushedReturn) {
    const games = options.rushedReturn ? 10 : inj.daysTotal >= 45 ? 10 : 6;
    player.postInjuryRust = {
      gamesRemaining: games,
      initialGames: games,
      sharpnessPct: options.rushedReturn ? 74 : 82,
      recoveredFromDescription: inj.description,
    };
  }
}

/**
 * 경기 출장 후 장기 부상 복귀 선수의 실전 감각 점진 회복 처리
 */
export function tickPostInjurySharpnessInPlace(player: Player, gamesPlayedDelta = 1): void {
  if (!player.postInjuryRust) return;
  const rust = player.postInjuryRust;
  rust.gamesRemaining = Math.max(0, rust.gamesRemaining - gamesPlayedDelta);
  if (rust.gamesRemaining <= 0) {
    player.postInjuryRust = null;
    return;
  }
  const progress = 1 - rust.gamesRemaining / Math.max(1, rust.initialGames);
  rust.sharpnessPct = Math.min(99, Math.round(78 + progress * 22));
}

/**
 * 재활 6단계(2군 재활 경기) 진행 및 예상 복귀일 동적 변동 반영
 */
export function advanceRehabStageProgressInPlace(
  career: CareerSave,
  player: Player,
  daysElapsed: number,
  varianceRoll: number // 0..1 deterministic roll
): { reachedStage7Now: boolean } {
  const inj = player.injury;
  if (!inj) return { reachedStage7Now: false };

  const prevStage = inj.rehabStage ?? 1;
  const medBonus = (career.finances?.investments?.medicalLevel ?? 2) >= 4 ? 1 : 0;
  // 재활 경과에 따른 예상 복귀일 소폭 변동 (양호 시 하루 추가 단축, 지연 시 1일 지연)
  let effectiveDays = daysElapsed;
  if (inj.daysRemaining > 5 && varianceRoll < 0.14 + medBonus * 0.06) {
    effectiveDays += 1;
  } else if (inj.daysRemaining > 7 && varianceRoll > 0.93 && !inj.rehabDelegated) {
    effectiveDays = Math.max(0, effectiveDays - 1);
  }

  inj.daysRemaining = Math.max(0, inj.daysRemaining - effectiveDays);

  // 6단계(2군 재활 경기) 진입 후 경기 소화 누적
  if (inj.daysRemaining <= 4 && (inj.rehabGamesTarget ?? 0) > 0) {
    inj.rehabGamesPlayed = Math.min(
      inj.rehabGamesTarget!,
      (inj.rehabGamesPlayed ?? 0) + (daysElapsed >= 2 ? 1 : varianceRoll < 0.6 ? 1 : 0)
    );
  }

  hydrateInjuryRehabStateInPlace(career, player);
  const reachedStage7Now = prevStage < 7 && inj.rehabStage === 7;
  return { reachedStage7Now };
}

/**
 * 단장 재활 위임 토글 (위임 시 1~6단계 자동 관리, 7단계는 승인 시 즉시 · 미승인 시 며칠 뒤 자동 복귀)
 */
export function togglePlayerRehabDelegation(
  career: CareerSave,
  playerId: string,
  delegated: boolean
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId || !p.injury) {
    throw new Error('재활 위임을 설정할 우리 구단 부상 선수가 아닙니다.');
  }
  p.injury.rehabDelegated = delegated;
  hydrateInjuryRehabStateInPlace(next, p);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 7단계(1군 복귀 가능) 도달 선수의 최종 1군 등록 사용자 승인 확정
 */
export function approveRehabFirstTeamActivation(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId || !p.injury) {
    throw new Error('1군 복귀 승인 대상 부상 선수가 아닙니다.');
  }
  hydrateInjuryRehabStateInPlace(next, p);
  if ((p.injury.rehabStage ?? 1) < 7 && p.injury.daysRemaining > 0) {
    throw new Error(
      `${p.name} 선수는 현재 [${p.injury.rehabStageLabel}] 단계입니다. 7단계(1군 복귀 가능) 도달 후 1군 복귀를 승인할 수 있습니다.`
    );
  }

  const completedInj = { ...p.injury };
  archiveCompletedInjuryInPlace(next, p, completedInj, { rushedReturn: false });
  markInjuryDemotedPlayerForRecallInPlace(next, p);
  p.injury = null;
  p.rehabGamesLeft = 0;
  p.fatigue = Math.max(0, Math.min(35, p.fatigue));
  p.lastInjuryRecoveredRound = next.gamesPlayed;
  p.recallAfterInjuryPending = undefined;
  p.recallStartingSlot = undefined;
  if (p.rosterTier === '2군') {
    p.rosterTier = '1군';
    placeReturnedPlayerInPlace(next, p, completedInj.startingSlot);
  }
  restoreHealedPlayerGameDayActiveInPlace(next, p.id);

  const msg = `${p.name} 7단계 메디컬 재활 완료 — 단장 최종 승인으로 ${KBO_TEAMS[next.playerTeamId].shortName} 1군 복귀 등록 완료${p.postInjuryRust ? ` (실전 감각 ${p.postInjuryRust.sharpnessPct}% → 점진 회복)` : ''}.`;
  next.transactionLogs.unshift({
    id: `tx-rehab-activate-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: msg,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, message: msg };
}
