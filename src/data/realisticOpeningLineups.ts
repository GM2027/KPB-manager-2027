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
    { name: '신민제', assignedPos: '2B' },
    { name: '문성준', assignedPos: 'LF' },
    { name: '오스턴', assignedPos: '1B' },
    { name: '문보강', assignedPos: '3B' },
    { name: '문정범', assignedPos: 'DH' },
    { name: '송찬준', assignedPos: 'RF' },
    { name: '오지훈', assignedPos: 'SS' },
    { name: '이주현', assignedPos: 'C' },
    { name: '박해문', assignedPos: 'CF' },
  ],
  한화: [
    { name: '황영준', assignedPos: '2B' },
    { name: '스튜어트 페어차일', assignedPos: 'CF' },
    { name: '문현범', assignedPos: 'RF' },
    { name: '노시훈', assignedPos: '3B' },
    { name: '강백후', assignedPos: 'DH' },
    { name: '허인수', assignedPos: 'C' },
    { name: '최인후', assignedPos: 'LF' },
    { name: '채은승', assignedPos: '1B' },
    { name: '심우진', assignedPos: 'SS' },
  ],
  SSG: [
    { name: '최지현', assignedPos: 'CF' },
    { name: '박성하', assignedPos: 'SS' },
    { name: '구자우', assignedPos: 'LF' },
    { name: '최진', assignedPos: '3B' },
    { name: '리즈 하인스', assignedPos: 'RF' },
    { name: '고명진', assignedPos: '1B' },
    { name: '김재우', assignedPos: 'DH' },
    { name: '조형욱', assignedPos: 'C' },
    { name: '정준제', assignedPos: '2B' },
  ],
  삼성: [
    { name: '김지철', assignedPos: 'CF' },
    { name: '김성연', assignedPos: 'RF' },
    { name: '최형욱', assignedPos: 'DH' },
    { name: '디아스', assignedPos: '1B' },
    { name: '강민후', assignedPos: 'C' },
    { name: '김영용', assignedPos: '3B' },
    { name: '이재훈', assignedPos: 'SS' },
    { name: '박승균', assignedPos: 'LF' },
    { name: '류지훈', assignedPos: '2B' },
  ],
  NC: [
    { name: '김주완', assignedPos: 'SS' },
    { name: '박민욱', assignedPos: '2B' },
    { name: '박건욱', assignedPos: 'RF' },
    { name: '에드워드 줄리안', assignedPos: '1B' },
    { name: '김형진', assignedPos: 'C' },
    { name: '김휘진', assignedPos: '3B' },
    { name: '이우승', assignedPos: 'LF' },
    { name: '손아석', assignedPos: 'DH' },
    { name: '천재훈', assignedPos: 'CF' },
  ],
  KT: [
    { name: '최원진', assignedPos: 'CF' },
    { name: '허경문', assignedPos: '3B' },
    { name: '안현문', assignedPos: 'RF' },
    { name: '힐리어도', assignedPos: 'LF' },
    { name: '김현서', assignedPos: 'DH' },
    { name: '장성욱', assignedPos: 'C' },
    { name: '최지문', assignedPos: '1B' },
    { name: '김상서', assignedPos: 'SS' },
    { name: '류현일', assignedPos: '2B' },
  ],
  롯데: [
    { name: '황성범', assignedPos: 'CF' },
    { name: '고승문', assignedPos: '2B' },
    { name: '레이예즈', assignedPos: 'LF' },
    { name: '한동휘', assignedPos: '3B' },
    { name: '윤동휘', assignedPos: 'RF' },
    { name: '전준욱', assignedPos: 'DH' },
    { name: '나승열', assignedPos: '1B' },
    { name: '손성범', assignedPos: 'C' },
    { name: '전민제', assignedPos: 'SS' },
  ],
  KIA: [
    { name: '홍창규', assignedPos: 'LF' },
    { name: '김선범', assignedPos: '2B' },
    { name: '김도용', assignedPos: '3B' },
    { name: '카스트라', assignedPos: 'DH' },
    { name: '나성빈', assignedPos: 'RF' },
    { name: '한준서', assignedPos: 'C' },
    { name: '박재훈', assignedPos: 'CF' },
    { name: '오선욱', assignedPos: '1B' },
    { name: '하주식', assignedPos: 'SS' },
  ],
  두산: [
    { name: '정수범', assignedPos: 'CF' },
    { name: '박찬후', assignedPos: 'SS' },
    { name: '라파알 크루스', assignedPos: 'LF' },
    { name: '양의진', assignedPos: 'C' },
    { name: '박동완', assignedPos: 'DH' },
    { name: '양석훈', assignedPos: '1B' },
    { name: '안재식', assignedPos: '3B' },
    { name: '배정도', assignedPos: 'RF' },
    { name: '박준선', assignedPos: '2B' },
  ],
  키움: [
    { name: '이주훈', assignedPos: 'LF' },
    { name: '케스틴 히우로', assignedPos: '2B' },
    { name: '안치호', assignedPos: 'DH' },
    { name: '데이비센', assignedPos: '1B' },
    { name: '김호훈', assignedPos: 'CF' },
    { name: '김웅범', assignedPos: '3B' },
    { name: '김건현', assignedPos: 'C' },
    { name: '추재훈', assignedPos: 'RF' },
    { name: '어준수', assignedPos: 'SS' },
  ],
  신생: [],
};

function findAvailableFirstTeamHitterByName(
  career: CareerSave,
  teamId: TeamId,
  name: string,
  usedIds: Set<string>,
  baseNames?: ReadonlyMap<string, string>
): Player | undefined {
  const candidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === teamId &&
        p.role === '타자' &&
        (baseNames?.get(p.id) ?? p.name) === name &&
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
 * - baseNames: 로스터 패치로 이름이 바뀐 경우 선수 ID별 패치 전 이름 (이름만 바뀐 선수도 그대로 찾기 위함)
 * - 해당 구단의 프리게임 에디터 수정 선수나 부상/이적 등으로 9명이 모두 1군에 있지 않으면 기존 최적 라인업을 보존합니다.
 */
export function applyRealisticOpeningLineupsInPlace(
  career: CareerSave,
  targetTeams: TeamId[] = TEAM_IDS,
  baseNames?: ReadonlyMap<string, string>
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
      const p = findAvailableFirstTeamHitterByName(career, tid, slot.name, usedIds, baseNames);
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
