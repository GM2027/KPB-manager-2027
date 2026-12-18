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
export const REALISTIC_OPENING_LINEUPS_2027: Record<TeamId, OpeningLineupSpecSlot[]> = {
  LG: [
    { name: '손호철', assignedPos: '2B' },
    { name: '이동기', assignedPos: 'LF' },
    { name: '덴데나스', assignedPos: '1B' },
    { name: '이은혁', assignedPos: '3B' },
    { name: '김찬현', assignedPos: 'DH' },
    { name: '김훈율', assignedPos: 'RF' },
    { name: '황효현', assignedPos: 'SS' },
    { name: '도은근', assignedPos: 'C' },
    { name: '백예섭', assignedPos: 'CF' },
  ],
  한화: [
    { name: '방윤환', assignedPos: '2B' },
    { name: '양겸종', assignedPos: 'CF' },
    { name: '캐스란테', assignedPos: 'RF' },
    { name: '조유민', assignedPos: '3B' },
    { name: '남정민', assignedPos: 'DH' },
    { name: '안상수', assignedPos: 'C' },
    { name: '박시식', assignedPos: 'LF' },
    { name: '차시한', assignedPos: '1B' },
    { name: '안민태', assignedPos: 'SS' },
  ],
  SSG: [
    { name: '이도엽', assignedPos: 'CF' },
    { name: '이나빈', assignedPos: 'SS' },
    { name: '성태훈', assignedPos: 'LF' },
    { name: '이율', assignedPos: '3B' },
    { name: '몬타레알 애시필드', assignedPos: 'RF' },
    { name: '한준식', assignedPos: '1B' },
    { name: '정인규', assignedPos: 'DH' },
    { name: '최동오', assignedPos: 'C' },
    { name: '김윤규', assignedPos: '2B' },
  ],
  삼성: [
    { name: '박성석', assignedPos: 'CF' },
    { name: '정태윤', assignedPos: 'RF' },
    { name: '김현환', assignedPos: 'DH' },
    { name: '캐스턴', assignedPos: '1B' },
    { name: '김호혁', assignedPos: 'C' },
    { name: '김서호', assignedPos: '3B' },
    { name: '조겸교', assignedPos: 'SS' },
    { name: '강솔수', assignedPos: 'LF' },
    { name: '양승건', assignedPos: '2B' },
  ],
  NC: [
    { name: '박진서', assignedPos: 'SS' },
    { name: '민범영', assignedPos: '2B' },
    { name: '심규완', assignedPos: 'RF' },
    { name: '펜내시 오스웰스', assignedPos: '1B' },
    { name: '김승겸', assignedPos: 'C' },
    { name: '윤진혁', assignedPos: '3B' },
    { name: '최겸윤', assignedPos: 'LF' },
    { name: '최강철', assignedPos: 'DH' },
    { name: '한영윤', assignedPos: 'CF' },
  ],
  KT: [
    { name: '이휘진', assignedPos: 'CF' },
    { name: '서지하', assignedPos: '3B' },
    { name: '박강완', assignedPos: 'RF' },
    { name: '오캄이크', assignedPos: 'LF' },
    { name: '김유석', assignedPos: 'DH' },
    { name: '정선하', assignedPos: 'C' },
    { name: '이세현', assignedPos: '1B' },
    { name: '김범태', assignedPos: 'SS' },
    { name: '김태근', assignedPos: '2B' },
  ],
  롯데: [
    { name: '권인범', assignedPos: 'CF' },
    { name: '장강열', assignedPos: '2B' },
    { name: '덴웨이', assignedPos: 'LF' },
    { name: '김효환', assignedPos: '3B' },
    { name: '최하찬', assignedPos: 'RF' },
    { name: '이하범', assignedPos: 'DH' },
    { name: '전경엽', assignedPos: '1B' },
    { name: '이재겸', assignedPos: 'C' },
    { name: '김태우', assignedPos: 'SS' },
  ],
  KIA: [
    { name: '박하엽', assignedPos: 'LF' },
    { name: '유선건', assignedPos: '2B' },
    { name: '김결빈', assignedPos: '3B' },
    { name: '오캄리', assignedPos: 'DH' },
    { name: '우영엽', assignedPos: 'RF' },
    { name: '이수후', assignedPos: 'C' },
    { name: '조훈수', assignedPos: 'CF' },
    { name: '전휘결', assignedPos: '1B' },
    { name: '강종교', assignedPos: 'SS' },
  ],
  두산: [
    { name: '김진규', assignedPos: 'SS' },
    { name: '김태열', assignedPos: 'LF' },
    { name: '말로로사 로스베다', assignedPos: 'RF' },
    { name: '박찬윤', assignedPos: 'C' },
    { name: '장상석', assignedPos: '2B' },
    { name: '한재결', assignedPos: '1B' },
    { name: '김혁수', assignedPos: '3B' },
    { name: '이훈윤', assignedPos: 'DH' },
    { name: '정지현', assignedPos: 'CF' },
  ],
  키움: [
    { name: '김진엽', assignedPos: 'CF' },
    { name: '메리리 크레녜스', assignedPos: '2B' },
    { name: '김인서', assignedPos: 'DH' },
    { name: '펜로우', assignedPos: '1B' },
    { name: '김석겸', assignedPos: '3B' },
    { name: '조도교', assignedPos: 'C' },
    { name: '박율철', assignedPos: 'LF' },
    { name: '이로윤', assignedPos: 'RF' },
    { name: '허지범', assignedPos: 'SS' },
  ],
  신생: [],
};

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
