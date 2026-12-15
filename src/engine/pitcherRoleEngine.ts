import { CareerSave, Player, Position } from '../types/kbo';
import { cloneCareerState } from './cloneCareerState';
import { isMilitaryServing } from './militaryEngine';
import { assignTeamBullpenRolesInPlace, BullpenRoleType, normalizeBullpenRole, setTeamBullpenPitcherRole } from './pitchingUsageEngine';
import { togglePitcherRotationSpot } from './transactions';

export type AssignablePitcherRole = '선발' | BullpenRoleType;

export const ASSIGNABLE_PITCHER_ROLES: AssignablePitcherRole[] = [
  '선발',
  '마무리',
  '셋업맨',
  '필승조',
  '중간계투',
  '추격조',
  '롱릴리프',
];

/** 화면에 표시할 현재 보직 */
export function isCatcherCapable(p: Player): boolean {
  return p.role === '타자' && (p.position === 'C' || Boolean(p.secondaryPositions?.includes('C')));
}

/**
 * 선발투수 전담포수 지정·해제 (우리 구단)
 * - 지정한 투수가 선발 등판하는 경기에 전담포수가 1군·출전 가능 상태면 선발 포수로 출전합니다.
 */
export function setPersonalCatcher(career: CareerSave, pitcherId: string, catcherId: string | null): CareerSave {
  const pitcher = career.players[pitcherId];
  if (!pitcher || pitcher.teamId !== career.playerTeamId || pitcher.role !== '투수') {
    throw new Error('우리 구단 투수만 전담포수를 지정할 수 있습니다.');
  }
  if (catcherId) {
    const c = career.players[catcherId];
    if (!c || c.teamId !== career.playerTeamId || !isCatcherCapable(c)) {
      throw new Error('우리 구단 포수만 전담포수로 지정할 수 있습니다.');
    }
  }
  const next = cloneCareerState(career);
  const np = next.players[pitcherId];
  if (catcherId) np.personalCatcherId = catcherId;
  else delete np.personalCatcherId;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function getPitcherAssignedRole(career: CareerSave, p: Player): AssignablePitcherRole {
  if (p.rosterTier === '1군') {
    if (career.teams[p.teamId]?.rotationOrder.includes(p.id)) return '선발';
    if (p.pitchRole === '선발') return '롱릴리프';
    return normalizeBullpenRole(p.pitchRole);
  }
  if (p.pitchRole === '선발' || (!p.pitchRole && p.position === 'SP')) return '선발';
  return normalizeBullpenRole(p.pitchRole);
}

export function canChangePitcherRole(career: CareerSave, p: Player): boolean {
  return (
    p.teamId === career.playerTeamId &&
    p.role === '투수' &&
    !p.isTwoWay &&
    (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성' || p.rosterTier === '대기')
  );
}

const positionForRole = (role: AssignablePitcherRole): Position =>
  role === '선발' ? 'SP' : role === '마무리' ? 'CL' : 'RP';

/**
 * 투수 보직 변경 (1군·2군·육성 공통).
 * 1군은 선발 로테이션/불펜 명단까지 함께 옮기고, 그 외는 등록 포지션과 보직만 바꿔 콜업 때 그대로 쓴다.
 * OVR·POT·세부 능력치는 바꾸지 않는다.
 */
export function changePitcherRole(
  career: CareerSave,
  playerId: string,
  role: AssignablePitcherRole
): CareerSave {
  const cur = career.players[playerId];
  if (!cur || cur.teamId !== career.playerTeamId || cur.role !== '투수') {
    throw new Error('보직을 변경할 투수를 찾을 수 없습니다.');
  }
  if (cur.isTwoWay) {
    throw new Error('투타겸업 선수의 보직은 투타겸업 설정에서 변경해 주세요.');
  }
  if (!canChangePitcherRole(career, cur)) {
    throw new Error('현역 로스터 투수만 보직을 변경할 수 있습니다.');
  }
  if (getPitcherAssignedRole(career, cur) === role && cur.position === positionForRole(role)) return career;

  let next = career;
  const isActiveFirstTeam = cur.rosterTier === '1군' && !isMilitaryServing(cur.militaryStatus);
  if (isActiveFirstTeam) {
    const inRotation = career.teams[career.playerTeamId].rotationOrder.includes(playerId);
    if ((role === '선발') !== inRotation) next = togglePitcherRotationSpot(next, playerId);
    if (role !== '선발') next = setTeamBullpenPitcherRole(next, playerId, role);
  }
  if (next === career) next = cloneCareerState(career);
  const p = next.players[playerId];
  p.position = positionForRole(role);
  p.pitchRole = role;
  p.pitchRoleLockedByUser = role !== '선발' ? true : undefined;
  // 마무리를 새로 지정하면 1군의 기존 마무리는 등록 포지션도 구원으로 맞춤
  if (role === '마무리' && isActiveFirstTeam) {
    for (const id of next.teams[next.playerTeamId].bullpenOrder) {
      const other = next.players[id];
      if (other && other.id !== playerId && other.position === 'CL') other.position = 'RP';
    }
  }
  // 마무리가 비거나 겹치면 바로 정리해 화면에도 즉시 보이게 함
  if (isActiveFirstTeam) assignTeamBullpenRolesInPlace(next, next.playerTeamId);
  next.updatedAt = new Date().toISOString();
  return next;
}