import { PitchTypeName, Player } from '../types/kbo';

/**
 * 실제 KBO 최근 3시즌(2024~2026) 리그 평균 기준 지표 (시뮬레이션 환경 보정용)
 * - 비정상적인 타율·홈런·평균자책점·탈삼진 드리프트 방지
 * - 뛰어난 선수의 기록 경신 가능성은 별도 상한 개방으로 유지
 */
export const KBO_3YR_LEAGUE_BASELINE = {
  seasons: [2024, 2025, 2026] as const,
  leagueAvg: 0.272,
  leagueObp: 0.346,
  leagueSlg: 0.415,
  leagueOps: 0.761,
  runsPerTeamGame: 4.95,
  hrPerTeamGame: 0.95,
  leagueEra: 4.65,
  leagueWhip: 1.44,
  kPer9: 7.45,
  bbPer9: 3.55,
  babip: 0.312,
};

function safeNum(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/**
 * v18 재보정 세부 능력치(game_ratings)를 경기 시뮬레이션 엔진 보정치로 변환 (결측 필드 NaN 원천 차단)
 */
export function getV18EngineSkillBonus(p: Player): number {
  const baseAbility = safeNum(p.ability, 60);
  if (!p.v18Ratings) return 0;
  if (p.role === '타자' && p.v18Ratings.batting) {
    const b = p.v18Ratings.batting;
    const composite =
      safeNum(b.contact, baseAbility) * 0.32 +
      safeNum(b.power, baseAbility) * 0.28 +
      safeNum(b.discipline, baseAbility) * 0.18 +
      safeNum(b.avoid_k, baseAbility) * 0.12 +
      safeNum(b.speed, baseAbility) * 0.1;
    const delta = (composite - baseAbility) * 0.18;
    return Number.isFinite(delta) ? Math.max(-3.5, Math.min(3.5, delta)) : 0;
  }
  if (p.role === '투수' && p.v18Ratings.pitching) {
    const pt = p.v18Ratings.pitching;
    const composite =
      safeNum(pt.stuff, baseAbility) * 0.3 +
      safeNum(pt.control, baseAbility) * 0.28 +
      safeNum(pt.hr_prevention, baseAbility) * 0.18 +
      safeNum(pt.run_prevention, baseAbility) * 0.14 +
      safeNum(pt.traffic_control, baseAbility) * 0.1;
    const delta = (composite - baseAbility) * 0.18;
    return Number.isFinite(delta) ? Math.max(-3.5, Math.min(3.5, delta)) : 0;
  }
  return 0;
}

export interface RealPitcherTrackManProfile {
  throws: '우투' | '좌투' | '우언' | '우사';
  avgVelocityKmh: number;
  maxVelocityKmh: number;
  command: number;
  breakingSharpness: number;
  pitches: { name: PitchTypeName; grade: number; usagePct: number }[];
}

export interface RealBatterStatcastProfile {
  bats: '우타' | '좌타' | '양타';
  sprayTendency: '당겨치기' | '스프레이' | '밀어치기';
  avgExitVelocityKmh: number;
  maxExitVelocityKmh: number;
  launchAngleDeg: number;
  barrelPct: number;
  hardHitPct: number;
  sprintSpeedMs: number;
}

/**
 * 실제 KBO 트랙맨(TrackMan) / PTS 투구 자료 기반 주요 투수 구속·구종 프로필.
 * (구속 단위: km/h, 평균 포심/주구종 구속 및 최고 구속 + 실제 주무기 구종 배합)
 */
export const REAL_KBO_PITCHER_PROFILES: Record<string, RealPitcherTrackManProfile> = {
};

/**
 * 실제 KBO 트랙맨 타구 데이터 기반 주요 타자 타구속도·발사각·배럴율·주력 프로필.
 */
export const REAL_KBO_BATTER_PROFILES: Record<string, RealBatterStatcastProfile> = {
};

export interface RealKboPlayerToolOverride {
  minAge?: number;
  maxAge?: number;
  position?: 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'DH';
  secondaryPositions?: Array<'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'DH'>;
  positionProficiency?: Partial<Record<'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'DH', number>>;
  speed?: number;
  stealAbility?: number;
  stealTendency?: number;
  baserunningIQ?: number;
  outfieldRange?: number;
  outfieldError?: number;
  outfieldArm?: number;
  infieldRange?: number;
  infieldError?: number;
  infieldArm?: number;
  turnDP?: number;
}

/**
 * 실제 KBO 스카우팅 리포트 기반 대표 주력·수비·포지션 현실화 보정 테이블
 * - 기존 v18 추정치에서 과소평가된 준족 외야수·수비 요정·중앙 내야 유망주 보정 (기존 세이브 자동 반영)
 */
export const REAL_KBO_PLAYER_TOOL_OVERRIDES: Record<string, RealKboPlayerToolOverride> = {
};

const EXPLICIT_2027_ROOKIE_PITCHER_PROFILES = new Set<string>([]);

/**
 * 투수의 실존 KBO 구종/구속 프로필을 안전하게 조회합니다.
 * - 가상 선수 및 2027 신인 동명이인(예: 두산 (실명 삭제)·(실명 삭제), 키움 (실명 삭제))의 1군 스타 프로필 오매칭 차단
 * - 팀 구분 키(`${teamId}:${name}`) 우선 조회 (한화 (실명 삭제) vs SSG (실명 삭제))
 * - 투구 손(좌/우투) 명백 불일치 시 매칭 거부
 */
export function lookupRealKboPitcherProfile(player: {
  id?: string;
  name: string;
  teamId?: string;
  originType?: string;
  throws?: 'R' | 'L' | null;
  acquisitionInfo?: { draftYear?: number };
}): RealPitcherTrackManProfile | undefined {
  if (player.originType === 'virtual') return undefined;
  const is2027Rookie =
    Boolean(player.id && player.id.startsWith('D2027-')) ||
    player.acquisitionInfo?.draftYear === 2027;
  if (is2027Rookie && !EXPLICIT_2027_ROOKIE_PITCHER_PROFILES.has(player.name)) {
    return undefined;
  }
  const teamQualified = player.teamId
    ? REAL_KBO_PITCHER_PROFILES[`${player.teamId}:${player.name}`]
    : undefined;
  const prof = teamQualified ?? REAL_KBO_PITCHER_PROFILES[player.name];
  if (!prof) return undefined;
  if (player.throws === 'R' && prof.throws === '좌투') return undefined;
  if (player.throws === 'L' && prof.throws !== '좌투') return undefined;
  return prof;
}
