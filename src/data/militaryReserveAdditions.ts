import { CareerSave, Player, Position, TeamId } from '../types/kbo';
import { buildBattingProfile, buildPitchRepertoire } from '../engine/deepFranchise';
import { ensurePlayerOotpRatingsInPlace } from '../engine/ootpRatingsEngine';
import { calculateKoreanFullAge } from '../engine/ageEngine';
import { buildReal2027ReserveAdditionPlayer, ReserveGroup } from './real2027ReserveAdditions';

/**
 * 군보류 중이라 2027 보류선수 명단에 없어 빠져 있던 실존 선수.
 * 생년월일·입대일은 언론·공개 프로필 기준이며 능력치는 추정, 신체 조건은 출처마다 달라 비워 둠
 */
interface MilitaryReserveSpec {
  teamId: TeamId;
  name: string;
  group: ReserveGroup;
  position: Position;
  pitchRole?: Player['pitchRole'];
  throws: 'R' | 'L';
  /** 확인되지 않으면 비워 둠 */
  bats?: 'R' | 'L';
  ability: number;
  potential: number;
  serviceYears: number;
  /** 생일까지 확인되지 않은 선수는 출생 연도만 */
  birthDate?: string;
  birthYear?: number;
  school: string;
  draft: { year: number; round: number; pick?: number; label: string };
  enlistDate: string;
  dischargeDate: string;
  returnSeason: number;
  returnRound: number;
  note: string;
}

export const MILITARY_RESERVE_ADDITIONS: readonly MilitaryReserveSpec[] = [
];

export const militaryReserveAdditionId = (s: { teamId: TeamId; name: string }) => `military2027-${s.teamId}-${s.name}`;

function buildPlayer(spec: MilitaryReserveSpec): Player {
  const birthYear = spec.birthYear ?? Number(spec.birthDate!.slice(0, 4));
  const p = buildReal2027ReserveAdditionPlayer({ teamId: spec.teamId, name: spec.name, group: spec.group });
  Object.assign(p, {
    id: militaryReserveAdditionId(spec),
    position: spec.position,
    pitchRole: spec.pitchRole,
    throws: spec.throws,
    bats: spec.bats ?? null,
    ability: spec.ability,
    potential: spec.potential,
    serviceYears: spec.serviceYears,
    registrationDays: spec.serviceYears * 145,
    birthDate: spec.birthDate ?? null,
    birthYear,
    age: calculateKoreanFullAge(spec.birthDate, '2027-01-01') ?? 2026 - birthYear,
    school: spec.school,
    draftYear: spec.draft.year,
    acquisitionInfo: {
      type: '드래프트',
      draftYear: spec.draft.year,
      draftRound: spec.draft.round,
      draftPick: spec.draft.pick,
      label: spec.draft.label,
    },
    rosterTier: '대기',
    gameDayActive: false,
    militaryStatus: '복무 중',
    militaryServiceBranch: '현역',
    militaryEnlistDate: spec.enlistDate,
    militaryDischargeDate: spec.dischargeDate,
    militaryEnlistedSeason: Number(spec.enlistDate.slice(0, 4)),
    militaryEnlistedRound: 0,
    militaryReturnSeason: spec.returnSeason,
    militaryReturnRound: spec.returnRound,
    militaryNote: spec.note,
    dataVerification: {
      militarySource: '구단 발표·언론 보도',
      bioSource: '언론·공개 프로필 · 능력치는 추정',
    },
  } satisfies Partial<Player>);
  p.contract = { ...p.contract, note: '군보류 선수 · 연봉 미확인 (최저연봉 기준)' };
  p.ootpRatings = undefined;
  if (p.role === '투수') p.pitchRepertoire = buildPitchRepertoire(p);
  else p.battingProfile = buildBattingProfile(p);
  ensurePlayerOotpRatingsInPlace(p);
  return p;
}

/** 2027 시즌에서 아직 없는 선수만 추가. 같은 이름의 선수가 그 구단에 있으면(에디터 생성 포함) 건너뜀 */
export function addMilitaryReservePlayersInPlace(career: CareerSave): Player[] {
  if (career.season !== 2027 || career.phase === 'POSTSEASON' || career.phase === 'OFFSEASON') return [];
  const added: Player[] = [];
  for (const spec of MILITARY_RESERVE_ADDITIONS) {
    const id = militaryReserveAdditionId(spec);
    if (career.players[id] || Object.values(career.players).some((p) => p.teamId === spec.teamId && p.name === spec.name)) continue;
    career.players[id] = buildPlayer(spec);
    added.push(career.players[id]);
  }
  return added;
}