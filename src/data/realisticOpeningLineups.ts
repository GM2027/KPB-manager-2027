import { isMilitaryServing } from '../engine/militaryEngine';
import { CareerSave, Player, Position, TeamId } from '../types/kbo';
import { TEAM_IDS } from './kboTeams';

export interface OpeningLineupSpecSlot {
  name: string;
  assignedPos: Position;
}

/**
 * 2027 개막 시점(보유 로스터 기준 · FA 계약 전) KBO 10개 구단 현실 반영 1~9번 선발 라인업
 * - 각 구단 실제 주전 포지션(9포지션 중복 0건) 및 KBO 현실 타순(테이블세터-클린업-하위-9번 연결)을 반영
 * - 프리게임 에디터 수정·부상·이적 등으로 지정 선수 중 1명이라도 출전 불가 시 자동으로 최적 타순 엔진으로 폴백
 */
export const REALISTIC_OPENING_LINEUPS_2027: Record<TeamId, OpeningLineupSpecSlot[]> = {} as Record<TeamId, OpeningLineupSpecSlot[]>;

function findAvailableFirstTeamHitterByName(
  career: CareerSave,
  teamId: TeamId,
  name: string,
  usedIds: Set<string>
): Player | undefined {
  const candidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === teamId &&
        p.role === '타자' &&
        p.name === name &&
        p.rosterTier === '1군' &&
        !p.injury &&
        !isMilitaryServing(p.militaryStatus) &&
        !usedIds.has(p.id)
    )
    .sort((a, b) => b.ability - a.ability);
  return candidates[0];
}

/**
 * 10개 구단 개막 선발 라인업을 현실 KBO 타순·수비 포지션으로 적용합니다.
 * - 해당 구단의 프리게임 에디터 수정 선수나 부상/이적 등으로 9명이 모두 1군에 있지 않으면 기존 최적 라인업을 보존합니다.
 */
export function applyRealisticOpeningLineupsInPlace(
  career: CareerSave,
  targetTeams: TeamId[] = TEAM_IDS
): number {
  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  let appliedTeams = 0;

  for (const tid of targetTeams) {
    const team = career.teams[tid];
    const spec = REALISTIC_OPENING_LINEUPS_2027[tid];
    if (!team || !spec || spec.length !== 9) continue;

    const usedIds = new Set<string>();
    const usedPos = new Set<Position>();
    const resolved: { player: Player; assignedPos: Position }[] = [];
    let valid = true;

    for (const slot of spec) {
      if (usedPos.has(slot.assignedPos)) {
        valid = false;
        break;
      }
      const p = findAvailableFirstTeamHitterByName(career, tid, slot.name, usedIds);
      if (!p || editorTouchedIds.has(p.id)) {
        valid = false;
        break;
      }
      resolved.push({ player: p, assignedPos: slot.assignedPos });
      usedIds.add(p.id);
      usedPos.add(slot.assignedPos);
    }

    if (!valid || resolved.length !== 9) continue;

    const preservedStarterIdx = team.nextStarterIdx;
    const nextOrder: string[] = [];
    const nextPos: Record<string, Position> = {};
    for (const r of resolved) {
      r.player.rosterTier = '1군';
      r.player.gameDayActive = true;
      nextOrder.push(r.player.id);
      nextPos[r.player.id] = r.assignedPos;
    }

    team.lineupOrder = nextOrder;
    team.lineupPositions = nextPos;
    team.nextStarterIdx = preservedStarterIdx;

    const starterSet = new Set(nextOrder);
    team.benchOrder = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.role === '타자' &&
          p.rosterTier === '1군' &&
          !starterSet.has(p.id)
      )
      .sort((a, b) => b.ability - a.ability)
      .map((p) => p.id);

    appliedTeams++;
  }

  return appliedTeams;
}
