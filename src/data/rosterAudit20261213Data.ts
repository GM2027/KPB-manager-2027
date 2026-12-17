import { PlayerAcquisitionInfo, TeamId, V18SeasonStatRecord } from '../types/kbo';

/**
 * 2026-12-13 전 구단 선수 정보 점검 결과 (KBO 공식 프로필·통산 기록·선수 이동 공시·2027 보류선수 명단 대조)
 * - 적용 로직: rosterAudit20261213.ts
 */
export const ROSTER_AUDIT_ID = 'audit-2026-12-13';

/** 군보류 공시 선수. 상무는 공식 입대·전역일, 그 외는 군보류 공시일부터 18개월로 계산한 추정 전역일 */
export const AUDIT_MILITARY_SERVING: readonly {
  id: string;
  teamId: TeamId;
  name: string;
  branch: '상무' | '현역';
  enlistDate: string;
  dischargeDate: string;
  returnSeason: number;
  returnRound: number;
}[] = [];

/** 상무 전역 후 2027 보류선수 명단에 복귀한 선수 (병역 '미확인' → '군필') */
export const AUDIT_MILITARY_COMPLETED: readonly string[] = [];

/** 이미 팀을 떠난 선수 */
export const AUDIT_DEPARTURES: readonly {
  id: string;
  teamId: TeamId;
  name: string;
  tier: 'FA' | '은퇴';
  date: string;
  note: string;
}[] = [];

/** 능력치 재평가 (2026 1군·퓨처스 기록이 빠져 있던 선수) : [선수 ID, OVR 증분, POT 증분, 사유] */
export const AUDIT_RATING_CHANGES: readonly [string, number, number, string][] = [];

/** KBO 등록 포지션 정정 : [선수 ID, 기존, 정정, 보조 포지션] */
export const AUDIT_POSITION_CHANGES: readonly [string, '2B' | '3B', 'LF' | 'RF', ('2B' | '3B' | 'SS')[]][] = [
  ['v15-0432', '3B', 'LF', ['3B', '2B', 'SS']], // (실명 삭제) 롯데 (KBO 등록·보류명단 모두 외야수)
  ['v15-0183', '2B', 'RF', ['2B', '3B', 'SS']], // (실명 삭제) SSG (KBO 등록·군보류 공시 외야수)
];

/** 등번호 정정 (KBO 등록 번호) : [선수 ID, 기존, 정정] */
export const AUDIT_UNIFORM_NUMBERS: readonly [string, number, number][] = [
];

export interface AuditBioFix {
  heightCm?: number;
  weightKg?: number;
  oldBody?: [number | null, number | null];
  school?: string;
  oldSchool?: string;
  acquisitionInfo?: PlayerAcquisitionInfo;
  oldAcquisitionLabel?: string | null;
  kboOfficialId?: string;
  oldKboOfficialId?: string;
}

/** 프로필 정정 (비어 있던 값 채움 + old* 값과 같을 때만 정정) */
export const AUDIT_BIO_FIXES: Readonly<Record<string, AuditBioFix>> = {
};

/** KBO 공식 연도별 기록(2026까지)과 통산 합계. base = 정정 전 게임 기본 통산 값 */
export const AUDIT_OFFICIAL_RECORDS: Readonly<
  Record<string, { career: Record<string, number>; base: Record<string, number> | null; records: V18SeasonStatRecord[] }>
> = {} as Readonly<
  Record<string, { career: Record<string, number>; base: Record<string, number> | null; records: V18SeasonStatRecord[] }>
>;
