import type { CareerSave, LineupPin, Player, Position, RosterTier, TeamId } from '../types/kbo';
import { cloneCareerState } from './cloneCareerState';

export type LineupPinMode = 'none' | 'both' | 'order' | 'position';

/** 구단 ID가 남아 있어도 더는 뛰지 않는 선수 */
const LEFT_CLUB_TIERS = new Set<RosterTier>(['은퇴', '해외이적', 'FA', '제외후보']);

/** 사용 중인 타순 고정 목록 (사용자 구단, 현재 소속 선수만) */
export function getActiveLineupPins(career: CareerSave, teamId: TeamId): LineupPin[] {
  if (teamId !== career.playerTeamId) return [];
  return (career.teams[teamId]?.lineupPins ?? []).filter((pin) => {
    const p = career.players[pin.playerId];
    return p?.teamId === teamId && !LEFT_CLUB_TIERS.has(p.rosterTier) && (pin.order !== undefined || pin.position !== undefined);
  });
}

export function getLineupPinMode(career: CareerSave, playerId: string): LineupPinMode {
  const pin = getActiveLineupPins(career, career.playerTeamId).find((x) => x.playerId === playerId);
  if (!pin) return 'none';
  if (pin.order !== undefined && pin.position !== undefined) return 'both';
  return pin.order !== undefined ? 'order' : 'position';
}

const positionOf = (career: CareerSave, playerId: string): Position | undefined =>
  career.teams[career.playerTeamId].lineupPositions[playerId] ?? career.players[playerId]?.position;

/** 현재 타순에 있는 선수의 순번·수비 위치를 고정하거나 해제한다. */
export function setLineupPin(career: CareerSave, playerId: string, mode: LineupPinMode): CareerSave {
  const next = cloneCareerState(career);
  const team = next.teams[next.playerTeamId];
  let pins = getActiveLineupPins(next, next.playerTeamId).filter((x) => x.playerId !== playerId);
  if (mode !== 'none') {
    const idx = team.lineupOrder.indexOf(playerId);
    if (idx < 0) throw new Error('선발 라인업에 있는 선수만 고정할 수 있습니다.');
    const pin: LineupPin = { playerId };
    if (mode !== 'position') pin.order = idx + 1;
    if (mode !== 'order') pin.position = positionOf(next, playerId);
    pins = [...dropCollisions(pins, pin), pin];
  }
  team.lineupPins = pins;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function clearLineupPins(career: CareerSave): CareerSave {
  const next = cloneCareerState(career);
  next.teams[next.playerTeamId].lineupPins = [];
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 같은 순번·위치를 쓰던 다른 고정에서 겹치는 항목만 뺀다. */
function dropCollisions(pins: LineupPin[], taken: LineupPin): LineupPin[] {
  return pins
    .map((x) => ({
      playerId: x.playerId,
      order: x.order !== undefined && x.order === taken.order ? undefined : x.order,
      position: x.position !== undefined && x.position === taken.position ? undefined : x.position,
    }))
    .filter((x) => x.order !== undefined || x.position !== undefined);
}

/**
 * 사용자가 라인업을 직접 바꾼 뒤 고정값을 현재 라인업에 맞춘다.
 * 라인업에 남은 선수는 새 순번·위치로 갱신하고, 부상 등으로 빠져 있는 선수의 고정은 겹치지 않는 한 유지한다.
 */
export function syncLineupPinsToLineupInPlace(career: CareerSave, replacedPlayerId?: string): void {
  const team = career.teams[career.playerTeamId];
  if (!team?.lineupPins?.length) return;
  const pins = getActiveLineupPins(career, career.playerTeamId).filter((x) => x.playerId !== replacedPlayerId);
  const inLineup: LineupPin[] = [];
  let outside: LineupPin[] = [];
  for (const pin of pins) {
    const idx = team.lineupOrder.indexOf(pin.playerId);
    if (idx < 0) {
      outside.push(pin);
      continue;
    }
    inLineup.push({
      playerId: pin.playerId,
      order: pin.order !== undefined ? idx + 1 : undefined,
      position: pin.position !== undefined ? positionOf(career, pin.playerId) : undefined,
    });
  }
  for (const pin of inLineup) outside = dropCollisions(outside, pin);
  team.lineupPins = [...inLineup, ...outside];
}

/** 고정된 선수는 지정 순번에 두고 나머지는 원래 순서대로 빈자리를 채운다. */
export function applyPinnedOrder<T extends Pick<Player, 'id'>>(players: T[], pins: LineupPin[]): T[] {
  const byId = new Map(players.map((p) => [p.id, p]));
  const slots: (T | undefined)[] = new Array(players.length).fill(undefined);
  const placed = new Set<string>();
  for (const pin of pins) {
    const p = byId.get(pin.playerId);
    if (!p || pin.order === undefined) continue;
    // 대표팀 차출·부상으로 9명이 안 될 때는 마지막 순번으로 당긴다
    const slot = Math.min(pin.order, players.length) - 1;
    if (slots[slot]) continue;
    slots[slot] = p;
    placed.add(p.id);
  }
  if (placed.size === 0) return players;
  const rest = players.filter((p) => !placed.has(p.id));
  return slots.map((s) => s ?? rest.shift()!);
}