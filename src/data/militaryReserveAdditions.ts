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
  {
    teamId: '키움', name: '남유웅', group: '투수', position: 'RP', pitchRole: '필승조', throws: 'R', bats: 'R',
    ability: 74, potential: 81, serviceYears: 2, birthDate: '2000-01-30', school: '서울고-성균관대',
    draft: { year: 2022, round: 1, label: '2022 1차지명' },
    enlistDate: '2025-11-03', dischargeDate: '2027-05-02', returnSeason: 2027, returnRound: 27,
    note: '2025-11-03 현역 입대 · 2027-05-02 전역 예정 (2025-08 팔꿈치 인대 재건 수술)',
  },
  {
    teamId: 'LG', name: '김윤진', group: '포수', position: 'C', throws: 'R', bats: 'R',
    ability: 58, potential: 76, serviceYears: 1, birthDate: '2004-05-21', school: '경남고',
    draft: { year: 2023, round: 1, pick: 7, label: '2023 1R 전체 7번' },
    enlistDate: '2025-10-14', dischargeDate: '2027-04-13', returnSeason: 2027, returnRound: 13,
    note: '2025-10-14 현역 입대 · 2027-04 전역 예정',
  },
  {
    teamId: 'KT', name: '오형운', group: '투수', position: 'SP', pitchRole: '선발', throws: 'R', bats: 'R',
    ability: 60, potential: 78, serviceYears: 1, birthYear: 2005, school: '강릉고',
    draft: { year: 2024, round: 2, pick: 17, label: '2024 2R 전체 17번' },
    enlistDate: '2025-08-07', dischargeDate: '2027-05-06', returnSeason: 2027, returnRound: 31,
    note: '2025-08-07 사회복무요원 소집 · 2027-05-06 소집해제 예정',
  },
  {
    teamId: '키움', name: '정영웅', group: '내야수', position: 'SS', throws: 'R',
    ability: 50, potential: 70, serviceYears: 1, birthYear: 2005, school: '성남고',
    draft: { year: 2024, round: 2, pick: 16, label: '2024 2R 전체 16번' },
    enlistDate: '2026-09-28', dischargeDate: '2028-03-27', returnSeason: 2028, returnRound: 0,
    note: '2026-09-28 현역 입대 · 전역일은 18개월 기준 추정',
  },
  {
    teamId: '키움', name: '주대석', group: '투수', position: 'RP', pitchRole: '중간', throws: 'L', bats: 'L',
    ability: 52, potential: 70, serviceYears: 1, birthDate: '2005-10-22', school: '전주고',
    draft: { year: 2024, round: 2, pick: 19, label: '2024 2R 전체 19번' },
    enlistDate: '2026-09-29', dischargeDate: '2028-03-28', returnSeason: 2028, returnRound: 0,
    note: '2026-09-29 현역 입대 · 전역일은 18개월 기준 추정',
  },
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