/**
 * 부상 말소 선수 완치 후 1군 자동 복귀 (사용자 구단)
 * - 부상 발생 이후(부상 중) 2군으로 말소된 사용자 구단 선수가 완치되면, 자동 진행 중에도 1군으로 복귀시킨다.
 *   (AI 구단은 reconcileAiFirstTeamRosterInPlace 가 이미 처리 · 사용자 구단만 누락되어 2군에 고착되던 문제)
 * - 판정: 말소 시점(lastDemotedRound) ≥ 부상 발생 시점(occurredRound), 또는 1군 경기 중 발생한 부상 → 부상으로 인한 말소
 *   (로스터 자동 정비·프리셋은 말소 시점을 남기지 않으므로 경기 부상 여부로 판정)
 *   → 완치 순간 recallAfterInjuryPending 표시 (기존 세이브의 부상 말소 선수에도 그대로 적용)
 * - KBO 규정 유지: 말소 후 10일(경기) 재등록 제한, 1군 등록 30명(9월 34명) · 출장 28명(9월 32명)
 *   등록 정원이 가득 찬 경우, 같은 역할 1군 비주전(선발 타순·선발 로테이션 제외) 중
 *   복귀 선수보다 능력치가 낮은 최저 선수 1명을 2군으로 내려 자리를 만든다 (부상 대체 선수 정리).
 * - 정규시즌에만 동작 (포스트시즌 30인 명단·오프시즌은 변경하지 않음)
 */
import { CareerSave, InjuryReturnNotice, InjuryStartingSlot, Player } from '../types/kbo';
import { getActiveLineupPins } from './lineupPinEngine';
import { canPlayerAppearInFirstTeam } from './developmentalEngine';
import { freeGameDayActiveSlotInPlace, getGameDayActiveLimitForCareer, getKboFirstTeamLimits } from './expansionRules';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { getCareerCurrentIsoDate } from './ageEngine';
import { isMilitaryServing } from './militaryEngine';

/** KBO 1군 엔트리 말소 후 재등록 제한 (10일) */
export const INJURY_RECALL_REREGISTER_GAMES = 10;

/** 장기 부상 완치 후 단장 승인을 기다리는 경기일 수 (지나면 자동으로 완치·복귀 처리) */
export const INJURY_ACTIVATION_WAIT_DAYS = 3;

/** 확인하지 않은 부상 복귀 알림 최대 보관 수 */
const MAX_INJURY_RETURN_NOTICES = 12;

/** 사용자 구단 부상 완치·복귀 알림 등록 (같은 선수는 최신 1건만 유지) + 뉴스 기록 */
function pushInjuryReturnNoticeInPlace(
  career: CareerSave,
  p: Player,
  kind: InjuryReturnNotice['kind'],
  detail: string
): void {
  const date = getCareerCurrentIsoDate(career);
  career.injuryReturnNotices = [
    { playerId: p.id, playerName: p.name, date, kind, detail },
    ...(career.injuryReturnNotices ?? []).filter((n) => n.playerId !== p.id),
  ].slice(0, MAX_INJURY_RETURN_NOTICES);
  career.newsFeed = career.newsFeed ?? [];
  career.newsFeed.unshift({
    id: `news-injury-return-${career.season}-${career.gamesPlayed}-${p.id}-${kind}`,
    season: career.season,
    date,
    category: '구단사건',
    headline: kind === 'RECALLED' ? `[1군 복귀] ${p.name}, 부상 털고 1군 합류` : `[부상 완치] ${p.name} 회복 완료`,
    body: detail,
    teamId: p.teamId,
    isHighlight: true,
  });
}

/** 매 경기일 호출: 부상 또는 복귀 대기로 뛸 수 없던 경기 수 누적 (출전율·불만 계산용) */
export function trackInjuryMissedGameInPlace(career: CareerSave, p: Player): void {
  if (career.phase !== 'REGULAR_SEASON' || (!p.injury && !p.recallAfterInjuryPending)) return;
  if (p.injuryMissedGames?.season === career.season) {
    p.injuryMissedGames.games += 1;
    return;
  }
  // 기존 세이브의 진행 중 부상은 발생 시점부터 소급
  const occurred = p.injury?.occurredRound;
  const since =
    typeof occurred === 'number' && occurred >= 0 && occurred <= career.gamesPlayed
      ? career.gamesPlayed - occurred
      : 0;
  p.injuryMissedGames = { season: career.season, games: Math.max(1, since) };
}

/** 부상 치료·복귀 대기 중이거나 복귀 직후(12경기)라 출전이 적은 것이 당연한 선수 */
export function isInjuryPlayingTimeExcused(career: CareerSave, p: Player): boolean {
  if (p.injury || p.recallAfterInjuryPending) return true;
  const healed = p.lastInjuryRecoveredRound;
  return (
    typeof healed === 'number' && career.gamesPlayed >= healed && career.gamesPlayed - healed < 12
  );
}

/** 완치 직전 호출: 완치 시점 기록 + 부상 중 2군 말소된 사용자 구단 선수면 자동 복귀 대기 표시 + 완치 알림 */
export function markInjuryDemotedPlayerForRecallInPlace(career: CareerSave, p: Player): void {
  if (p.injury) p.lastInjuryRecoveredRound = career.gamesPlayed;
  flagInjuryDemotedPlayerForRecallInPlace(career, p);
  if (
    !p.injury ||
    p.teamId !== career.playerTeamId ||
    (career.phase !== 'REGULAR_SEASON' && career.phase !== 'POSTSEASON')
  ) {
    return;
  }
  if (p.rosterTier === '1군') {
    pushInjuryReturnNoticeInPlace(career, p, 'HEALED_FIRST', '부상에서 회복해 1군 경기에 바로 나설 수 있습니다.');
  } else if (p.rosterTier === '2군' && p.recallAfterInjuryPending) {
    const left = Math.max(
      0,
      INJURY_RECALL_REREGISTER_GAMES - (career.gamesPlayed - (p.lastDemotedRound ?? career.gamesPlayed))
    );
    pushInjuryReturnNoticeInPlace(
      career,
      p,
      'HEALED_WAITING',
      left > 0
        ? `회복 완료. 재등록 제한이 풀리는 ${left}경기 뒤 1군에 자동 복귀합니다.`
        : '회복 완료. 1군 등록 자리가 나면 자동 복귀합니다.'
    );
  } else if (p.rosterTier === '2군') {
    pushInjuryReturnNoticeInPlace(career, p, 'HEALED_FUTURES', '부상에서 회복했습니다. 현재 2군에 있습니다.');
  }
}

function flagInjuryDemotedPlayerForRecallInPlace(career: CareerSave, p: Player): void {
  // 정규시즌 중 완치만 대상 (오프시즌·포스트시즌 완치 선수는 다음 시즌 단장 엔트리 구성에 맡김 · 대기 표시 이월 방지)
  if (career.phase !== 'REGULAR_SEASON') return;
  if (p.teamId !== career.playerTeamId || p.rosterTier !== '2군' || !p.injury) return;
  const occurred = p.injury.occurredRound;
  const demotedAfterInjury =
    typeof p.lastDemotedRound === 'number' && typeof occurred === 'number' && p.lastDemotedRound >= occurred;
  // 경기 부상(simulator.ts의 inj-r / inj-ig-r)은 1군 출전 선수에게만 생기므로, 지금 2군이면 부상 뒤에 내려간 것
  const hurtInFirstTeamGame = /^inj-(ig-)?r\d+-/.test(p.injury.id ?? '');
  if (demotedAfterInjury || hurtInFirstTeamGame) {
    p.recallAfterInjuryPending = true;
    p.recallStartingSlot = p.injury.startingSlot;
  }
}

/**
 * 1군에 복귀한 선수를 타순·로테이션·벤치·불펜에 배치한다.
 * 다치기 전 주전이었고 지금 그 자리 선수보다 능력치가 낮지 않으면 주전으로 되돌린다 (고정한 선수는 밀어내지 않음).
 */
export function placeReturnedPlayerInPlace(career: CareerSave, p: Player, slot?: InjuryStartingSlot): void {
  const team = career.teams[p.teamId];
  if (!team) return;
  team.lineupOrder = team.lineupOrder.filter((id) => id !== p.id);
  team.benchOrder = team.benchOrder.filter((id) => id !== p.id);
  team.rotationOrder = team.rotationOrder.filter((id) => id !== p.id);
  team.bullpenOrder = team.bullpenOrder.filter((id) => id !== p.id);
  if (p.role === '투수') {
    if ((p.pitchRole === '선발' || slot?.kind === 'ROTATION') && team.rotationOrder.length < 5) {
      p.pitchRole = '선발';
      team.rotationOrder.push(p.id);
      return;
    }
    const weakest = slot?.kind === 'ROTATION'
      ? team.rotationOrder
          .map((id, idx) => ({ idx, pl: career.players[id] }))
          .filter((x) => x.pl && x.pl.ability <= p.ability)
          .sort((a, b) => a.pl.ability - b.pl.ability)[0]
      : undefined;
    if (weakest) {
      team.rotationOrder[weakest.idx] = p.id;
      p.pitchRole = '선발';
      if (weakest.pl.role === '투수') {
        weakest.pl.pitchRole = '롱릴리프';
        if (!team.bullpenOrder.includes(weakest.pl.id)) team.bullpenOrder.push(weakest.pl.id);
      }
      return;
    }
    team.bullpenOrder.push(p.id);
    return;
  }
  if (slot?.kind === 'LINEUP' && slot.position) {
    const pinned = new Set(getActiveLineupPins(career, p.teamId).map((x) => x.playerId));
    const idx = team.lineupOrder.findIndex((id) => {
      const x = career.players[id];
      return x && !pinned.has(id) && (team.lineupPositions[id] ?? x.position) === slot.position && x.ability <= p.ability;
    });
    if (idx >= 0) {
      const outId = team.lineupOrder[idx];
      team.lineupOrder[idx] = p.id;
      team.lineupPositions[p.id] = slot.position;
      delete team.lineupPositions[outId];
      if (!team.benchOrder.includes(outId)) team.benchOrder.push(outId);
      return;
    }
  }
  team.benchOrder.push(p.id);
}

function registeredLimit(career: CareerSave): number {
  return getKboFirstTeamLimits(career).maxRegistered;
}

/**
 * 매일 회복 처리 후 호출. 복귀 조건을 충족한 대기 선수를 1군으로 등록하고 기록을 남긴다.
 * @returns 복귀한 선수 이름 목록
 */
export function autoRecallHealedInjuryDemotedPlayersInPlace(career: CareerSave): string[] {
  const teamId = career.playerTeamId;
  const team = career.teams[teamId];
  if (!team) return [];
  const pending = Object.values(career.players).filter((p) => p.recallAfterInjuryPending);
  if (pending.length === 0) return [];
  if (career.phase !== 'REGULAR_SEASON') return [];

  const recalled: string[] = [];
  const date = getCareerCurrentIsoDate(career);
  for (const p of pending.sort((a, b) => b.ability - a.ability)) {
    // 이미 수동 콜업·이적·방출 등으로 상황이 바뀌었으면 대기 해제
    if (p.teamId !== teamId || p.rosterTier !== '2군') {
      p.recallAfterInjuryPending = undefined;
      p.recallStartingSlot = undefined;
      continue;
    }
    if (p.injury) continue; // 재부상 → 완치 후 다시 판정
    if (
      !canPlayerAppearInFirstTeam(p) ||
      isMilitaryServing(p.militaryStatus) ||
      p.overseasTrainingLocation ||
      // 국가대표 소집 기간 중 (종료 라운드 경과 후 남아 있는 소집 기록은 복귀 차단하지 않음)
      (p.nationalTeamDuty && career.gamesPlayed < p.nationalTeamDuty.endRound)
    ) {
      continue;
    }
    if (
      typeof p.lastDemotedRound === 'number' &&
      career.gamesPlayed - p.lastDemotedRound < INJURY_RECALL_REREGISTER_GAMES
    ) {
      continue; // 말소 후 10일 재등록 제한 대기
    }

    const firstTeam = Object.values(career.players).filter((x) => x.teamId === teamId && x.rosterTier === '1군');
    let sentDown: Player | null = null;
    if (firstTeam.length >= registeredLimit(career)) {
      sentDown =
        firstTeam
          .filter(
            (x) =>
              x.role === p.role &&
              !x.injury &&
              x.ability < p.ability &&
              !team.lineupOrder.includes(x.id) &&
              !team.rotationOrder.includes(x.id) &&
              x.category === '국내'
          )
          .sort((a, b) => a.ability - b.ability)[0] ?? null;
      if (!sentDown) continue; // 내릴 수 있는 선수가 없으면 단장 판단에 맡김 (대기 유지)
      sentDown.rosterTier = '2군';
      sentDown.gameDayActive = false;
      sentDown.lastDemotedRound = career.gamesPlayed;
      team.benchOrder = team.benchOrder.filter((id) => id !== sentDown!.id);
      team.bullpenOrder = team.bullpenOrder.filter((id) => id !== sentDown!.id);
      team.rotationOrder = team.rotationOrder.filter((id) => id !== sentDown!.id);
      team.lineupOrder = team.lineupOrder.filter((id) => id !== sentDown!.id);
      if (team.lineupPositions) delete team.lineupPositions[sentDown.id];
    }

    p.rosterTier = '1군';
    p.recallAfterInjuryPending = undefined;
    freeGameDayActiveSlotInPlace(career, teamId, p.id, getGameDayActiveLimitForCareer(career));
    p.gameDayActive = true;
    placeReturnedPlayerInPlace(career, p, p.recallStartingSlot);
    p.recallStartingSlot = undefined;
    reconcileTeamLineupPositionsInPlace(career, teamId);

    recalled.push(p.name);
    p.lastInjuryRecoveredRound = career.gamesPlayed;
    pushInjuryReturnNoticeInPlace(
      career,
      p,
      'RECALLED',
      sentDown
        ? `부상에서 회복해 1군에 복귀했습니다. 등록 정원을 맞추기 위해 ${sentDown.name} 선수가 2군으로 내려갔습니다.`
        : '부상에서 회복해 1군에 복귀했습니다.'
    );
    career.transactionLogs.unshift({
      id: `tx-injury-recall-${career.gamesPlayed}-${p.id}`,
      date,
      type: '엔트리',
      teamId,
      summary: `부상 완치 1군 자동 복귀: ${p.name} (${p.position} · 능력치 ${p.ability})`,
      detail: sentDown
        ? `1군 등록 정원 유지: ${sentDown.name} 2군 말소`
        : '부상 말소 후 완치 · 재등록 제한(10일) 경과',
    });
  }
  return recalled;
}
