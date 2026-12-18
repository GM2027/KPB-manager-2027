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
  // 한화 이글스
  이준운: {
    throws: '우투',
    avgVelocityKmh: 150.3,
    maxVelocityKmh: 160.1,
    command: 74,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 94, usagePct: 50 },
      { name: '커브', grade: 84, usagePct: 22 },
      { name: '슬라이더', grade: 82, usagePct: 18 },
      { name: '체인지업', grade: 76, usagePct: 10 },
    ],
  },
  김태하: {
    throws: '우투',
    avgVelocityKmh: 150.0,
    maxVelocityKmh: 159.8,
    command: 70,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 93, usagePct: 54 },
      { name: '슬라이더', grade: 85, usagePct: 34 },
      { name: '체인지업', grade: 75, usagePct: 12 },
    ],
  },
  이효엽: {
    throws: '좌투',
    avgVelocityKmh: 142.6,
    maxVelocityKmh: 149.0,
    command: 95,
    breakingSharpness: 89,
    pitches: [
      { name: '포심', grade: 82, usagePct: 38 },
      { name: '체인지업', grade: 95, usagePct: 26 },
      { name: '커터', grade: 86, usagePct: 20 },
      { name: '커브', grade: 85, usagePct: 16 },
    ],
  },
  정범수: {
    throws: '우사',
    avgVelocityKmh: 145.6,
    maxVelocityKmh: 151.0,
    command: 80,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 83, usagePct: 44 },
      { name: '체인지업', grade: 89, usagePct: 34 },
      { name: '커터', grade: 78, usagePct: 14 },
      { name: '슬라이더', grade: 76, usagePct: 8 },
    ],
  },
  랴오쯔양: {
    throws: '좌투',
    avgVelocityKmh: 147.2,
    maxVelocityKmh: 153.4,
    command: 77,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 84, usagePct: 48 },
      { name: '슬라이더', grade: 83, usagePct: 24 },
      { name: '체인지업', grade: 80, usagePct: 18 },
      { name: '커브', grade: 75, usagePct: 10 },
    ],
  },
  이은서: {
    throws: '우투',
    avgVelocityKmh: 151.1,
    maxVelocityKmh: 156.6,
    command: 58,
    breakingSharpness: 78,
    pitches: [
      { name: '포심', grade: 89, usagePct: 58 },
      { name: '슬라이더', grade: 80, usagePct: 28 },
      { name: '커브', grade: 74, usagePct: 14 },
    ],
  },
  서석식: {
    throws: '좌투',
    avgVelocityKmh: 144.8,
    maxVelocityKmh: 150.2,
    command: 73,
    breakingSharpness: 78,
    pitches: [
      { name: '포심', grade: 79, usagePct: 46 },
      { name: '슬라이더', grade: 80, usagePct: 32 },
      { name: '체인지업', grade: 75, usagePct: 22 },
    ],
  },
  와이스: {
    throws: '우투',
    avgVelocityKmh: 151.4,
    maxVelocityKmh: 157.2,
    command: 79,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 89, usagePct: 46 },
      { name: '스위퍼', grade: 89, usagePct: 30 },
      { name: '커브', grade: 81, usagePct: 14 },
      { name: '체인지업', grade: 77, usagePct: 10 },
    ],
  },
  폰세: {
    throws: '우투',
    avgVelocityKmh: 152.6,
    maxVelocityKmh: 158.0,
    command: 83,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 91, usagePct: 44 },
      { name: '커브', grade: 86, usagePct: 22 },
      { name: '체인지업', grade: 85, usagePct: 20 },
      { name: '슬라이더', grade: 84, usagePct: 14 },
    ],
  },
  '베일런 폰타르': {
    throws: '우투',
    avgVelocityKmh: 152.6,
    maxVelocityKmh: 158.0,
    command: 83,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 91, usagePct: 44 },
      { name: '커브', grade: 86, usagePct: 22 },
      { name: '체인지업', grade: 85, usagePct: 20 },
      { name: '슬라이더', grade: 84, usagePct: 14 },
    ],
  },
  // KIA 타이거즈
  홀리: {
    throws: '우투',
    avgVelocityKmh: 144.7,
    maxVelocityKmh: 149.8,
    command: 88,
    breakingSharpness: 94,
    pitches: [
      { name: '투심', grade: 90, usagePct: 42 },
      { name: '스위퍼', grade: 96, usagePct: 36 },
      { name: '커터', grade: 84, usagePct: 12 },
      { name: '체인지업', grade: 81, usagePct: 10 },
    ],
  },
  노현웅: {
    throws: '좌투',
    avgVelocityKmh: 140.0,
    maxVelocityKmh: 146.1,
    command: 88,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 82, usagePct: 45 },
      { name: '체인지업', grade: 88, usagePct: 26 },
      { name: '슬라이더', grade: 82, usagePct: 21 },
      { name: '커브', grade: 76, usagePct: 8 },
    ],
  },
  최유기: {
    throws: '우투',
    avgVelocityKmh: 146.5,
    maxVelocityKmh: 151.3,
    command: 83,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 88, usagePct: 58 },
      { name: '슬라이더', grade: 84, usagePct: 28 },
      { name: '포크볼', grade: 80, usagePct: 14 },
    ],
  },
  박은하: {
    throws: '좌투',
    avgVelocityKmh: 150.3,
    maxVelocityKmh: 156.6,
    command: 69,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 89, usagePct: 50 },
      { name: '체인지업', grade: 83, usagePct: 22 },
      { name: '슬라이더', grade: 82, usagePct: 18 },
      { name: '커브', grade: 78, usagePct: 10 },
    ],
  },
  // 삼성 라이온즈
  김훈찬: {
    throws: '우투',
    avgVelocityKmh: 145.3,
    maxVelocityKmh: 150.5,
    command: 89,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 85, usagePct: 42 },
      { name: '체인지업', grade: 92, usagePct: 28 },
      { name: '슬라이더', grade: 86, usagePct: 22 },
      { name: '커브', grade: 78, usagePct: 8 },
    ],
  },
  로스로우: {
    throws: '우투',
    avgVelocityKmh: 144.8,
    maxVelocityKmh: 150.3,
    command: 90,
    breakingSharpness: 87,
    pitches: [
      { name: '투심', grade: 88, usagePct: 36 },
      { name: '포심', grade: 84, usagePct: 24 },
      { name: '체인지업', grade: 88, usagePct: 22 },
      { name: '커브', grade: 83, usagePct: 18 },
    ],
  },
  레예스: {
    throws: '우투',
    avgVelocityKmh: 146.5,
    maxVelocityKmh: 152.0,
    command: 86,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 84, usagePct: 40 },
      { name: '커터', grade: 86, usagePct: 24 },
      { name: '체인지업', grade: 85, usagePct: 20 },
      { name: '스위퍼', grade: 83, usagePct: 16 },
    ],
  },
  // LG 트윈스
  김현재: {
    throws: '우투',
    avgVelocityKmh: 140.5,
    maxVelocityKmh: 146.0,
    command: 88,
    breakingSharpness: 87,
    pitches: [
      { name: '포심', grade: 80, usagePct: 38 },
      { name: '체인지업', grade: 89, usagePct: 28 },
      { name: '커브', grade: 87, usagePct: 22 },
      { name: '슬라이더', grade: 80, usagePct: 12 },
    ],
  },
  송나혁: {
    throws: '좌투',
    avgVelocityKmh: 146.0,
    maxVelocityKmh: 151.6,
    command: 84,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 87, usagePct: 48 },
      { name: '커브', grade: 86, usagePct: 22 },
      { name: '포크볼', grade: 83, usagePct: 18 },
      { name: '슬라이더', grade: 81, usagePct: 12 },
    ],
  },
  지효운: {
    throws: '우투',
    avgVelocityKmh: 148.5,
    maxVelocityKmh: 153.6,
    command: 80,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 88, usagePct: 54 },
      { name: '슬라이더', grade: 86, usagePct: 28 },
      { name: '포크볼', grade: 84, usagePct: 18 },
    ],
  },
  위트레알: {
    throws: '우투',
    avgVelocityKmh: 150.2,
    maxVelocityKmh: 155.8,
    command: 81,
    breakingSharpness: 87,
    pitches: [
      { name: '포심', grade: 89, usagePct: 44 },
      { name: '스위퍼', grade: 88, usagePct: 26 },
      { name: '커터', grade: 84, usagePct: 18 },
      { name: '체인지업', grade: 80, usagePct: 12 },
    ],
  },
  // 두산 베어스
  최솔: {
    throws: '우투',
    avgVelocityKmh: 152.0,
    maxVelocityKmh: 160.3,
    command: 83,
    breakingSharpness: 90,
    pitches: [
      { name: '포심', grade: 94, usagePct: 48 },
      { name: '커브', grade: 89, usagePct: 22 },
      { name: '슬라이더', grade: 86, usagePct: 18 },
      { name: '체인지업', grade: 83, usagePct: 12 },
    ],
  },
  문범건: {
    throws: '우투',
    avgVelocityKmh: 150.8,
    maxVelocityKmh: 155.6,
    command: 84,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 93, usagePct: 68 },
      { name: '슬라이더', grade: 85, usagePct: 22 },
      { name: '스플리터', grade: 80, usagePct: 10 },
    ],
  },
  // KT 위즈
  김재엽: {
    throws: '우언',
    avgVelocityKmh: 135.7,
    maxVelocityKmh: 141.0,
    command: 94,
    breakingSharpness: 92,
    pitches: [
      { name: '투심', grade: 86, usagePct: 40 },
      { name: '체인지업', grade: 96, usagePct: 38 },
      { name: '커브', grade: 82, usagePct: 14 },
      { name: '슬라이더', grade: 78, usagePct: 8 },
    ],
  },
  정예현: {
    throws: '우투',
    avgVelocityKmh: 148.7,
    maxVelocityKmh: 154.0,
    command: 85,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 92, usagePct: 62 },
      { name: '체인지업', grade: 87, usagePct: 24 },
      { name: '슬라이더', grade: 82, usagePct: 14 },
    ],
  },
  최솔태: {
    throws: '우투',
    avgVelocityKmh: 143.9,
    maxVelocityKmh: 149.3,
    command: 86,
    breakingSharpness: 85,
    pitches: [
      { name: '투심', grade: 88, usagePct: 44 },
      { name: '커터', grade: 85, usagePct: 24 },
      { name: '체인지업', grade: 84, usagePct: 20 },
      { name: '커브', grade: 80, usagePct: 12 },
    ],
  },
  헤이수스: {
    throws: '좌투',
    avgVelocityKmh: 149.0,
    maxVelocityKmh: 154.6,
    command: 82,
    breakingSharpness: 87,
    pitches: [
      { name: '포심', grade: 89, usagePct: 45 },
      { name: '슬라이더', grade: 87, usagePct: 26 },
      { name: '체인지업', grade: 84, usagePct: 19 },
      { name: '투심', grade: 81, usagePct: 10 },
    ],
  },
  // SSG 랜더스
  김호빈: {
    throws: '좌투',
    avgVelocityKmh: 145.2,
    maxVelocityKmh: 151.0,
    command: 85,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 84, usagePct: 42 },
      { name: '슬라이더', grade: 92, usagePct: 32 },
      { name: '체인지업', grade: 82, usagePct: 16 },
      { name: '커브', grade: 80, usagePct: 10 },
    ],
  },
  앤더슨: {
    throws: '우투',
    avgVelocityKmh: 152.2,
    maxVelocityKmh: 157.8,
    command: 78,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 92, usagePct: 52 },
      { name: '커브', grade: 87, usagePct: 22 },
      { name: '슬라이더', grade: 85, usagePct: 16 },
      { name: '체인지업', grade: 80, usagePct: 10 },
    ],
  },
  이휘현: {
    throws: '우투',
    avgVelocityKmh: 149.4,
    maxVelocityKmh: 154.2,
    command: 83,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 91, usagePct: 60 },
      { name: '포크볼', grade: 87, usagePct: 26 },
      { name: '커브', grade: 81, usagePct: 14 },
    ],
  },
  // 롯데 자이언츠
  이겸영: {
    throws: '우투',
    avgVelocityKmh: 146.7,
    maxVelocityKmh: 152.6,
    command: 82,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 85, usagePct: 42 },
      { name: '슬라이더', grade: 86, usagePct: 24 },
      { name: '포크볼', grade: 87, usagePct: 20 },
      { name: '커브', grade: 83, usagePct: 14 },
    ],
  },
  강성겸: {
    throws: '우투',
    avgVelocityKmh: 146.5,
    maxVelocityKmh: 152.1,
    command: 79,
    breakingSharpness: 87,
    pitches: [
      { name: '포심', grade: 86, usagePct: 50 },
      { name: '포크볼', grade: 91, usagePct: 36 },
      { name: '커브', grade: 78, usagePct: 14 },
    ],
  },
  방용근: {
    throws: '우투',
    avgVelocityKmh: 150.9,
    maxVelocityKmh: 160.0,
    command: 46,
    breakingSharpness: 79,
    pitches: [
      { name: '포심', grade: 92, usagePct: 58 },
      { name: '포크볼', grade: 81, usagePct: 28 },
      { name: '슬라이더', grade: 72, usagePct: 14 },
    ],
  },
  반즈: {
    throws: '좌투',
    avgVelocityKmh: 145.6,
    maxVelocityKmh: 151.0,
    command: 84,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 85, usagePct: 40 },
      { name: '슬라이더', grade: 90, usagePct: 34 },
      { name: '체인지업', grade: 84, usagePct: 16 },
      { name: '투심', grade: 81, usagePct: 10 },
    ],
  },
  // NC 다이노스
  하트: {
    throws: '좌투',
    avgVelocityKmh: 148.2,
    maxVelocityKmh: 153.6,
    command: 87,
    breakingSharpness: 91,
    pitches: [
      { name: '포심', grade: 88, usagePct: 40 },
      { name: '스위퍼', grade: 93, usagePct: 30 },
      { name: '체인지업', grade: 86, usagePct: 18 },
      { name: '커터', grade: 83, usagePct: 12 },
    ],
  },
  신율석: {
    throws: '좌투',
    avgVelocityKmh: 142.8,
    maxVelocityKmh: 148.5,
    command: 86,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 87, usagePct: 46 },
      { name: '슬라이더', grade: 88, usagePct: 24 },
      { name: '포크볼', grade: 86, usagePct: 20 },
      { name: '커브', grade: 80, usagePct: 10 },
    ],
  },
  // 키움 히어로즈
  김결재: {
    throws: '우투',
    avgVelocityKmh: 153.5,
    maxVelocityKmh: 160.0,
    command: 86,
    breakingSharpness: 93,
    pitches: [
      { name: '포심', grade: 96, usagePct: 48 },
      { name: '슬라이더', grade: 95, usagePct: 32 },
      { name: '커브', grade: 86, usagePct: 12 },
      { name: '체인지업', grade: 82, usagePct: 8 },
    ],
  },
  서은혁: {
    throws: '우투',
    avgVelocityKmh: 145.2,
    maxVelocityKmh: 150.5,
    command: 82,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 83, usagePct: 44 },
      { name: '슬라이더', grade: 83, usagePct: 26 },
      { name: '포크볼', grade: 82, usagePct: 20 },
      { name: '커브', grade: 76, usagePct: 10 },
    ],
  },
  남유웅: {
    throws: '우투',
    avgVelocityKmh: 148.8,
    maxVelocityKmh: 154.0,
    command: 80,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 88, usagePct: 54 },
      { name: '포크볼', grade: 86, usagePct: 30 },
      { name: '슬라이더', grade: 80, usagePct: 16 },
    ],
  },
  // === v44 9개 구단 핵심 선발·마무리·필승조·유망주 실제 트랙맨 구종/구속 보강 ===
  // LG 트윈스
  이유서: {
    throws: '우투',
    avgVelocityKmh: 150.1,
    maxVelocityKmh: 154.9,
    command: 79,
    breakingSharpness: 87,
    pitches: [
      { name: '포심', grade: 92, usagePct: 52 },
      { name: '커터', grade: 87, usagePct: 26 },
      { name: '커브', grade: 83, usagePct: 14 },
      { name: '슬라이더', grade: 80, usagePct: 8 },
    ],
  },
  에스칼턴: {
    throws: '우투',
    avgVelocityKmh: 145.6,
    maxVelocityKmh: 150.8,
    command: 82,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 86, usagePct: 44 },
      { name: '슬라이더', grade: 85, usagePct: 26 },
      { name: '체인지업', grade: 81, usagePct: 18 },
      { name: '커브', grade: 78, usagePct: 12 },
    ],
  },
  이바라: {
    throws: '좌투',
    avgVelocityKmh: 146.8,
    maxVelocityKmh: 151.5,
    command: 80,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 82, usagePct: 46 },
      { name: '슬라이더', grade: 84, usagePct: 28 },
      { name: '체인지업', grade: 79, usagePct: 16 },
      { name: '커브', grade: 76, usagePct: 10 },
    ],
  },
  이종열: {
    throws: '우투',
    avgVelocityKmh: 150.8,
    maxVelocityKmh: 156.3,
    command: 74,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 90, usagePct: 56 },
      { name: '슬라이더', grade: 83, usagePct: 28 },
      { name: '포크볼', grade: 79, usagePct: 16 },
    ],
  },
  안겸형: {
    throws: '우투',
    avgVelocityKmh: 141.5,
    maxVelocityKmh: 146.0,
    command: 83,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 77, usagePct: 42 },
      { name: '포크볼', grade: 88, usagePct: 44 },
      { name: '슬라이더', grade: 76, usagePct: 14 },
    ],
  },
  박현성: {
    throws: '우투',
    avgVelocityKmh: 146.2,
    maxVelocityKmh: 151.0,
    command: 78,
    breakingSharpness: 79,
    pitches: [
      { name: '포심', grade: 81, usagePct: 48 },
      { name: '슬라이더', grade: 80, usagePct: 30 },
      { name: '포크볼', grade: 78, usagePct: 22 },
    ],
  },
  민찬기: {
    throws: '좌투',
    avgVelocityKmh: 145.6,
    maxVelocityKmh: 150.4,
    command: 77,
    breakingSharpness: 81,
    pitches: [
      { name: '포심', grade: 83, usagePct: 48 },
      { name: '체인지업', grade: 82, usagePct: 22 },
      { name: '슬라이더', grade: 80, usagePct: 18 },
      { name: '커브', grade: 76, usagePct: 12 },
    ],
  },
  고유현: {
    throws: '우투',
    avgVelocityKmh: 149.2,
    maxVelocityKmh: 154.0,
    command: 70,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 85, usagePct: 52 },
      { name: '슬라이더', grade: 84, usagePct: 32 },
      { name: '포크볼', grade: 77, usagePct: 16 },
    ],
  },
  말로켈: {
    throws: '우투',
    avgVelocityKmh: 149.8,
    maxVelocityKmh: 155.2,
    command: 76,
    breakingSharpness: 83,
    pitches: [
      { name: '투심', grade: 86, usagePct: 42 },
      { name: '포크볼', grade: 84, usagePct: 28 },
      { name: '슬라이더', grade: 81, usagePct: 20 },
      { name: '포심', grade: 79, usagePct: 10 },
    ],
  },
  김도락: {
    throws: '우사',
    avgVelocityKmh: 147.8,
    maxVelocityKmh: 153.2,
    command: 71,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 83, usagePct: 54 },
      { name: '슬라이더', grade: 81, usagePct: 30 },
      { name: '체인지업', grade: 75, usagePct: 16 },
    ],
  },
  문철서: {
    throws: '우투',
    avgVelocityKmh: 148.5,
    maxVelocityKmh: 154.0,
    command: 68,
    breakingSharpness: 79,
    pitches: [
      { name: '포심', grade: 84, usagePct: 54 },
      { name: '슬라이더', grade: 79, usagePct: 26 },
      { name: '커브', grade: 76, usagePct: 20 },
    ],
  },
  // 키움 히어로즈
  노스라일: {
    throws: '우투',
    avgVelocityKmh: 150.9,
    maxVelocityKmh: 156.1,
    command: 85,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 89, usagePct: 48 },
      { name: '포크볼', grade: 87, usagePct: 28 },
      { name: '슬라이더', grade: 81, usagePct: 16 },
      { name: '커브', grade: 75, usagePct: 8 },
    ],
  },
  페냐웰스: {
    throws: '우투',
    avgVelocityKmh: 146.5,
    maxVelocityKmh: 151.2,
    command: 74,
    breakingSharpness: 78,
    pitches: [
      { name: '포심', grade: 80, usagePct: 44 },
      { name: '슬라이더', grade: 79, usagePct: 28 },
      { name: '체인지업', grade: 76, usagePct: 18 },
      { name: '커브', grade: 74, usagePct: 10 },
    ],
  },
  최로찬: {
    throws: '우투',
    avgVelocityKmh: 149.0,
    maxVelocityKmh: 154.2,
    command: 69,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 84, usagePct: 52 },
      { name: '슬라이더', grade: 82, usagePct: 30 },
      { name: '포크볼', grade: 77, usagePct: 18 },
    ],
  },
  히이조노: {
    throws: '우투',
    avgVelocityKmh: 148.8,
    maxVelocityKmh: 154.1,
    command: 74,
    breakingSharpness: 81,
    pitches: [
      { name: '포심', grade: 83, usagePct: 48 },
      { name: '포크볼', grade: 82, usagePct: 30 },
      { name: '슬라이더', grade: 78, usagePct: 22 },
    ],
  },
  조유섭: {
    throws: '우투',
    avgVelocityKmh: 152.3,
    maxVelocityKmh: 158.6,
    command: 62,
    breakingSharpness: 81,
    pitches: [
      { name: '포심', grade: 88, usagePct: 54 },
      { name: '슬라이더', grade: 81, usagePct: 26 },
      { name: '커브', grade: 76, usagePct: 12 },
      { name: '체인지업', grade: 74, usagePct: 8 },
    ],
  },
  정용민: {
    throws: '좌투',
    avgVelocityKmh: 143.7,
    maxVelocityKmh: 149.0,
    command: 64,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 84, usagePct: 50 },
      { name: '슬라이더', grade: 80, usagePct: 24 },
      { name: '커브', grade: 78, usagePct: 14 },
      { name: '포크볼', grade: 75, usagePct: 12 },
    ],
  },
  조태범: {
    throws: '좌투',
    avgVelocityKmh: 146.8,
    maxVelocityKmh: 152.8,
    command: 67,
    breakingSharpness: 79,
    pitches: [
      { name: '포심', grade: 83, usagePct: 52 },
      { name: '슬라이더', grade: 80, usagePct: 28 },
      { name: '체인지업', grade: 76, usagePct: 20 },
    ],
  },
  // NC 다이노스
  그레이베다: {
    throws: '우투',
    avgVelocityKmh: 151.2,
    maxVelocityKmh: 156.5,
    command: 86,
    breakingSharpness: 89,
    pitches: [
      { name: '포심', grade: 90, usagePct: 44 },
      { name: '커브', grade: 89, usagePct: 24 },
      { name: '슬라이더', grade: 86, usagePct: 20 },
      { name: '포크볼', grade: 82, usagePct: 12 },
    ],
  },
  이담후: {
    throws: '좌투',
    avgVelocityKmh: 146.5,
    maxVelocityKmh: 151.8,
    command: 74,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 85, usagePct: 50 },
      { name: '슬라이더', grade: 86, usagePct: 36 },
      { name: '체인지업', grade: 75, usagePct: 14 },
    ],
  },
  김시석: {
    throws: '우투',
    avgVelocityKmh: 142.2,
    maxVelocityKmh: 147.0,
    command: 82,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 78, usagePct: 36 },
      { name: '체인지업', grade: 86, usagePct: 32 },
      { name: '커터', grade: 82, usagePct: 22 },
      { name: '커브', grade: 74, usagePct: 10 },
    ],
  },
  이나율: {
    throws: '우투',
    avgVelocityKmh: 150.0,
    maxVelocityKmh: 155.6,
    command: 59,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 90, usagePct: 54 },
      { name: '커브', grade: 85, usagePct: 24 },
      { name: '슬라이더', grade: 82, usagePct: 22 },
    ],
  },
  엘리웨이: {
    throws: '우투',
    avgVelocityKmh: 148.5,
    maxVelocityKmh: 153.4,
    command: 76,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 82, usagePct: 44 },
      { name: '커터', grade: 81, usagePct: 24 },
      { name: '슬라이더', grade: 79, usagePct: 20 },
      { name: '체인지업', grade: 76, usagePct: 12 },
    ],
  },
  아오미야: {
    throws: '우투',
    avgVelocityKmh: 145.0,
    maxVelocityKmh: 150.2,
    command: 75,
    breakingSharpness: 79,
    pitches: [
      { name: '포심', grade: 78, usagePct: 42 },
      { name: '포크볼', grade: 81, usagePct: 26 },
      { name: '슬라이더', grade: 79, usagePct: 20 },
      { name: '커브', grade: 75, usagePct: 12 },
    ],
  },
  홍민후: {
    throws: '우투',
    avgVelocityKmh: 147.6,
    maxVelocityKmh: 152.5,
    command: 74,
    breakingSharpness: 79,
    pitches: [
      { name: '투심', grade: 81, usagePct: 44 },
      { name: '슬라이더', grade: 80, usagePct: 34 },
      { name: '포심', grade: 78, usagePct: 22 },
    ],
  },
  양건교: {
    throws: '우투',
    avgVelocityKmh: 147.0,
    maxVelocityKmh: 152.0,
    command: 75,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 81, usagePct: 50 },
      { name: '슬라이더', grade: 82, usagePct: 34 },
      { name: '포크볼', grade: 76, usagePct: 16 },
    ],
  },
  // KIA 타이거즈
  손다로브: {
    throws: '우투',
    avgVelocityKmh: 149.1,
    maxVelocityKmh: 154.3,
    command: 85,
    breakingSharpness: 88,
    pitches: [
      { name: '포심', grade: 90, usagePct: 44 },
      { name: '스위퍼', grade: 88, usagePct: 26 },
      { name: '체인지업', grade: 84, usagePct: 18 },
      { name: '커브', grade: 80, usagePct: 12 },
    ],
  },
  박경교: {
    throws: '우투',
    avgVelocityKmh: 142.4,
    maxVelocityKmh: 147.1,
    command: 86,
    breakingSharpness: 86,
    pitches: [
      { name: '포심', grade: 86, usagePct: 52 },
      { name: '슬라이더', grade: 88, usagePct: 36 },
      { name: '포크볼', grade: 79, usagePct: 12 },
    ],
  },
  이원하: {
    throws: '우투',
    avgVelocityKmh: 144.0,
    maxVelocityKmh: 149.3,
    command: 80,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 87, usagePct: 54 },
      { name: '슬라이더', grade: 85, usagePct: 28 },
      { name: '포크볼', grade: 82, usagePct: 18 },
    ],
  },
  황휘웅: {
    throws: '우투',
    avgVelocityKmh: 139.7,
    maxVelocityKmh: 144.5,
    command: 81,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 84, usagePct: 48 },
      { name: '커터', grade: 84, usagePct: 28 },
      { name: '커브', grade: 80, usagePct: 24 },
    ],
  },
  박종웅: {
    throws: '좌투',
    avgVelocityKmh: 144.9,
    maxVelocityKmh: 150.1,
    command: 74,
    breakingSharpness: 84,
    pitches: [
      { name: '투심', grade: 86, usagePct: 50 },
      { name: '슬라이더', grade: 85, usagePct: 34 },
      { name: '체인지업', grade: 77, usagePct: 16 },
    ],
  },
  손현오: {
    throws: '좌투',
    avgVelocityKmh: 140.5,
    maxVelocityKmh: 145.5,
    command: 81,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 78, usagePct: 42 },
      { name: '체인지업', grade: 84, usagePct: 26 },
      { name: '슬라이더', grade: 82, usagePct: 20 },
      { name: '커브', grade: 78, usagePct: 12 },
    ],
  },
  김겸엽: {
    throws: '좌투',
    avgVelocityKmh: 147.2,
    maxVelocityKmh: 152.7,
    command: 67,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 85, usagePct: 54 },
      { name: '슬라이더', grade: 83, usagePct: 32 },
      { name: '커브', grade: 76, usagePct: 14 },
    ],
  },
  // KT 위즈
  던라일: {
    throws: '우투',
    avgVelocityKmh: 149.0,
    maxVelocityKmh: 154.0,
    command: 81,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 85, usagePct: 44 },
      { name: '스위퍼', grade: 85, usagePct: 26 },
      { name: '체인지업', grade: 80, usagePct: 18 },
      { name: '커브', grade: 78, usagePct: 12 },
    ],
  },
  하트웰: {
    throws: '우투',
    avgVelocityKmh: 148.4,
    maxVelocityKmh: 153.6,
    command: 76,
    breakingSharpness: 81,
    pitches: [
      { name: '포심', grade: 83, usagePct: 46 },
      { name: '슬라이더', grade: 82, usagePct: 26 },
      { name: '체인지업', grade: 78, usagePct: 18 },
      { name: '커브', grade: 75, usagePct: 10 },
    ],
  },
  김수민: {
    throws: '우투',
    avgVelocityKmh: 147.8,
    maxVelocityKmh: 153.2,
    command: 76,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 84, usagePct: 46 },
      { name: '슬라이더', grade: 84, usagePct: 30 },
      { name: '체인지업', grade: 78, usagePct: 14 },
      { name: '커브', grade: 75, usagePct: 10 },
    ],
  },
  이우훈: {
    throws: '우투',
    avgVelocityKmh: 147.2,
    maxVelocityKmh: 152.4,
    command: 80,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 84, usagePct: 50 },
      { name: '포크볼', grade: 86, usagePct: 34 },
      { name: '슬라이더', grade: 78, usagePct: 16 },
    ],
  },
  이현원: {
    throws: '우사',
    avgVelocityKmh: 138.8,
    maxVelocityKmh: 143.5,
    command: 88,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 78, usagePct: 42 },
      { name: '체인지업', grade: 84, usagePct: 28 },
      { name: '슬라이더', grade: 83, usagePct: 20 },
      { name: '커브', grade: 77, usagePct: 10 },
    ],
  },
  권결오: {
    throws: '좌투',
    avgVelocityKmh: 145.6,
    maxVelocityKmh: 150.8,
    command: 74,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 82, usagePct: 46 },
      { name: '슬라이더', grade: 82, usagePct: 26 },
      { name: '체인지업', grade: 78, usagePct: 18 },
      { name: '커브', grade: 75, usagePct: 10 },
    ],
  },
  도나민: {
    throws: '우사',
    avgVelocityKmh: 146.5,
    maxVelocityKmh: 151.5,
    command: 75,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 83, usagePct: 48 },
      { name: '슬라이더', grade: 84, usagePct: 32 },
      { name: '체인지업', grade: 78, usagePct: 20 },
    ],
  },
  하야하라: {
    throws: '우투',
    avgVelocityKmh: 148.9,
    maxVelocityKmh: 153.9,
    command: 73,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 82, usagePct: 50 },
      { name: '포크볼', grade: 81, usagePct: 30 },
      { name: '슬라이더', grade: 78, usagePct: 20 },
    ],
  },
  // 두산 베어스
  몬타로사: {
    throws: '좌투',
    avgVelocityKmh: 147.8,
    maxVelocityKmh: 152.5,
    command: 85,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 85, usagePct: 42 },
      { name: '스위퍼', grade: 88, usagePct: 28 },
      { name: '체인지업', grade: 82, usagePct: 18 },
      { name: '커터', grade: 79, usagePct: 12 },
    ],
  },
  박시교: {
    throws: '우투',
    avgVelocityKmh: 143.7,
    maxVelocityKmh: 149.3,
    command: 80,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 87, usagePct: 46 },
      { name: '슬라이더', grade: 85, usagePct: 24 },
      { name: '포크볼', grade: 84, usagePct: 18 },
      { name: '커브', grade: 78, usagePct: 12 },
    ],
  },
  리드버그: {
    throws: '우투',
    avgVelocityKmh: 149.2,
    maxVelocityKmh: 154.5,
    command: 80,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 85, usagePct: 44 },
      { name: '커터', grade: 84, usagePct: 24 },
      { name: '커브', grade: 82, usagePct: 18 },
      { name: '체인지업', grade: 79, usagePct: 14 },
    ],
  },
  구예오: {
    throws: '우투',
    avgVelocityKmh: 150.8,
    maxVelocityKmh: 156.2,
    command: 76,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 88, usagePct: 50 },
      { name: '슬라이더', grade: 87, usagePct: 36 },
      { name: '포크볼', grade: 79, usagePct: 14 },
    ],
  },
  이석하: {
    throws: '우투',
    avgVelocityKmh: 147.6,
    maxVelocityKmh: 152.5,
    command: 81,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 83, usagePct: 48 },
      { name: '슬라이더', grade: 84, usagePct: 32 },
      { name: '포크볼', grade: 80, usagePct: 20 },
    ],
  },
  김상결: {
    throws: '좌투',
    avgVelocityKmh: 148.8,
    maxVelocityKmh: 154.2,
    command: 67,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 86, usagePct: 54 },
      { name: '슬라이더', grade: 85, usagePct: 34 },
      { name: '커브', grade: 74, usagePct: 12 },
    ],
  },
  성경종: {
    throws: '좌투',
    avgVelocityKmh: 142.5,
    maxVelocityKmh: 147.5,
    command: 74,
    breakingSharpness: 79,
    pitches: [
      { name: '포심', grade: 80, usagePct: 46 },
      { name: '슬라이더', grade: 80, usagePct: 24 },
      { name: '포크볼', grade: 79, usagePct: 18 },
      { name: '커브', grade: 76, usagePct: 12 },
    ],
  },
  // 롯데 자이언츠
  위트모어: {
    throws: '우투',
    avgVelocityKmh: 152.0,
    maxVelocityKmh: 157.4,
    command: 80,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 88, usagePct: 46 },
      { name: '슬라이더', grade: 86, usagePct: 28 },
      { name: '체인지업', grade: 81, usagePct: 16 },
      { name: '커브', grade: 77, usagePct: 10 },
    ],
  },
  에스칼이크: {
    throws: '우투',
    avgVelocityKmh: 148.6,
    maxVelocityKmh: 153.8,
    command: 77,
    breakingSharpness: 81,
    pitches: [
      { name: '포심', grade: 83, usagePct: 44 },
      { name: '스위퍼', grade: 83, usagePct: 28 },
      { name: '포크볼', grade: 79, usagePct: 18 },
      { name: '커브', grade: 75, usagePct: 10 },
    ],
  },
  윤준철: {
    throws: '우투',
    avgVelocityKmh: 150.3,
    maxVelocityKmh: 155.5,
    command: 79,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 88, usagePct: 54 },
      { name: '슬라이더', grade: 85, usagePct: 28 },
      { name: '체인지업', grade: 80, usagePct: 18 },
    ],
  },
  엄다태: {
    throws: '우투',
    avgVelocityKmh: 149.0,
    maxVelocityKmh: 154.2,
    command: 78,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 86, usagePct: 52 },
      { name: '슬라이더', grade: 84, usagePct: 30 },
      { name: '포크볼', grade: 80, usagePct: 18 },
    ],
  },
  이기빈: {
    throws: '좌투',
    avgVelocityKmh: 145.8,
    maxVelocityKmh: 151.0,
    command: 74,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 82, usagePct: 46 },
      { name: '슬라이더', grade: 84, usagePct: 28 },
      { name: '커브', grade: 80, usagePct: 16 },
      { name: '체인지업', grade: 76, usagePct: 10 },
    ],
  },
  박세교: {
    throws: '우투',
    avgVelocityKmh: 145.2,
    maxVelocityKmh: 150.2,
    command: 77,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 80, usagePct: 40 },
      { name: '포크볼', grade: 85, usagePct: 30 },
      { name: '커터', grade: 80, usagePct: 18 },
      { name: '커브', grade: 76, usagePct: 12 },
    ],
  },
  황나기: {
    throws: '우투',
    avgVelocityKmh: 151.4,
    maxVelocityKmh: 156.8,
    command: 63,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 88, usagePct: 56 },
      { name: '슬라이더', grade: 82, usagePct: 28 },
      { name: '체인지업', grade: 75, usagePct: 16 },
    ],
  },
  // 한화 랭번 세풀번 (SSG 던즐리 세풀번와 팀 구분)
  '한화:세풀번': {
    throws: '우투',
    avgVelocityKmh: 150.4,
    maxVelocityKmh: 155.2,
    command: 76,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 85, usagePct: 45 },
      { name: '스위퍼', grade: 84, usagePct: 24 },
      { name: '커터', grade: 81, usagePct: 18 },
      { name: '체인지업', grade: 78, usagePct: 13 },
    ],
  },
  // SSG 랜더스
  'SSG:세풀번': {
    throws: '우투',
    avgVelocityKmh: 151.2,
    maxVelocityKmh: 156.5,
    command: 80,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 88, usagePct: 44 },
      { name: '커브', grade: 86, usagePct: 22 },
      { name: '커터', grade: 84, usagePct: 20 },
      { name: '스위퍼', grade: 82, usagePct: 14 },
    ],
  },
  세풀번: {
    throws: '우투',
    avgVelocityKmh: 151.2,
    maxVelocityKmh: 156.5,
    command: 80,
    breakingSharpness: 85,
    pitches: [
      { name: '포심', grade: 88, usagePct: 44 },
      { name: '커브', grade: 86, usagePct: 22 },
      { name: '커터', grade: 84, usagePct: 20 },
      { name: '스위퍼', grade: 82, usagePct: 14 },
    ],
  },
  최한: {
    throws: '우투',
    avgVelocityKmh: 150.2,
    maxVelocityKmh: 155.4,
    command: 79,
    breakingSharpness: 85,
    pitches: [
      { name: '투심', grade: 88, usagePct: 50 },
      { name: '슬라이더', grade: 86, usagePct: 36 },
      { name: '체인지업', grade: 77, usagePct: 14 },
    ],
  },
  이결섭: {
    throws: '우투',
    avgVelocityKmh: 144.5,
    maxVelocityKmh: 149.7,
    command: 79,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 85, usagePct: 46 },
      { name: '슬라이더', grade: 84, usagePct: 26 },
      { name: '포크볼', grade: 81, usagePct: 16 },
      { name: '커브', grade: 77, usagePct: 12 },
    ],
  },
  이도성: {
    throws: '우투',
    avgVelocityKmh: 145.6,
    maxVelocityKmh: 150.5,
    command: 82,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 82, usagePct: 44 },
      { name: '슬라이더', grade: 84, usagePct: 30 },
      { name: '체인지업', grade: 79, usagePct: 16 },
      { name: '커브', grade: 77, usagePct: 10 },
    ],
  },
  정율태: {
    throws: '우투',
    avgVelocityKmh: 146.9,
    maxVelocityKmh: 151.9,
    command: 81,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 81, usagePct: 38 },
      { name: '포크볼', grade: 86, usagePct: 26 },
      { name: '슬라이더', grade: 83, usagePct: 22 },
      { name: '커브', grade: 78, usagePct: 14 },
    ],
  },
  강시오: {
    throws: '우투',
    avgVelocityKmh: 147.3,
    maxVelocityKmh: 152.7,
    command: 71,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 88, usagePct: 50 },
      { name: '슬라이더', grade: 85, usagePct: 32 },
      { name: '체인지업', grade: 79, usagePct: 18 },
    ],
  },
  // 삼성 라이온즈
  김윤영: {
    throws: '좌투',
    avgVelocityKmh: 151.6,
    maxVelocityKmh: 157.4,
    command: 74,
    breakingSharpness: 87,
    pitches: [
      { name: '포심', grade: 92, usagePct: 54 },
      { name: '슬라이더', grade: 88, usagePct: 34 },
      { name: '커브', grade: 78, usagePct: 12 },
    ],
  },
  김주한: {
    throws: '좌투',
    avgVelocityKmh: 144.6,
    maxVelocityKmh: 149.5,
    command: 82,
    breakingSharpness: 83,
    pitches: [
      { name: '포심', grade: 82, usagePct: 48 },
      { name: '슬라이더', grade: 84, usagePct: 30 },
      { name: '체인지업', grade: 82, usagePct: 22 },
    ],
  },
  박강엽: {
    throws: '우투',
    avgVelocityKmh: 144.6,
    maxVelocityKmh: 149.8,
    command: 85,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 87, usagePct: 56 },
      { name: '포크볼', grade: 85, usagePct: 28 },
      { name: '슬라이더', grade: 80, usagePct: 16 },
    ],
  },
  권예완: {
    throws: '우투',
    avgVelocityKmh: 143.7,
    maxVelocityKmh: 149.0,
    command: 78,
    breakingSharpness: 84,
    pitches: [
      { name: '포심', grade: 85, usagePct: 52 },
      { name: '슬라이더', grade: 86, usagePct: 34 },
      { name: '커브', grade: 77, usagePct: 14 },
    ],
  },
  김규원: {
    throws: '우투',
    avgVelocityKmh: 144.5,
    maxVelocityKmh: 149.7,
    command: 77,
    breakingSharpness: 82,
    pitches: [
      { name: '투심', grade: 84, usagePct: 40 },
      { name: '체인지업', grade: 82, usagePct: 24 },
      { name: '슬라이더', grade: 81, usagePct: 22 },
      { name: '커브', grade: 76, usagePct: 14 },
    ],
  },
  김호규: {
    throws: '좌투',
    avgVelocityKmh: 145.8,
    maxVelocityKmh: 151.0,
    command: 76,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 83, usagePct: 46 },
      { name: '커터', grade: 84, usagePct: 26 },
      { name: '슬라이더', grade: 80, usagePct: 16 },
      { name: '체인지업', grade: 77, usagePct: 12 },
    ],
  },
  윤찬빈: {
    throws: '우투',
    avgVelocityKmh: 143.1,
    maxVelocityKmh: 148.5,
    command: 76,
    breakingSharpness: 81,
    pitches: [
      { name: '포심', grade: 84, usagePct: 48 },
      { name: '슬라이더', grade: 81, usagePct: 26 },
      { name: '포크볼', grade: 79, usagePct: 16 },
      { name: '커브', grade: 76, usagePct: 10 },
    ],
  },
  이한찬: {
    throws: '우투',
    avgVelocityKmh: 148.6,
    maxVelocityKmh: 154.0,
    command: 71,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 85, usagePct: 50 },
      { name: '슬라이더', grade: 82, usagePct: 26 },
      { name: '커브', grade: 80, usagePct: 14 },
      { name: '체인지업', grade: 76, usagePct: 10 },
    ],
  },
  안강민: {
    throws: '우사',
    avgVelocityKmh: 138.6,
    maxVelocityKmh: 143.5,
    command: 82,
    breakingSharpness: 82,
    pitches: [
      { name: '포심', grade: 76, usagePct: 40 },
      { name: '체인지업', grade: 86, usagePct: 38 },
      { name: '슬라이더', grade: 78, usagePct: 22 },
    ],
  },
  김나수: {
    throws: '우투',
    avgVelocityKmh: 142.0,
    maxVelocityKmh: 147.7,
    command: 66,
    breakingSharpness: 80,
    pitches: [
      { name: '포심', grade: 86, usagePct: 52 },
      { name: '커브', grade: 81, usagePct: 24 },
      { name: '슬라이더', grade: 79, usagePct: 24 },
    ],
  },
};

/**
 * 실제 KBO 트랙맨 타구 데이터 기반 주요 타자 타구속도·발사각·배럴율·주력 프로필.
 */
export const REAL_KBO_BATTER_PROFILES: Record<string, RealBatterStatcastProfile> = {
  김결빈: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 149.8,
    maxExitVelocityKmh: 179.4,
    launchAngleDeg: 14.8,
    barrelPct: 15.6,
    hardHitPct: 49.2,
    sprintSpeedMs: 9.1,
  },
  조유민: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 150.2,
    maxExitVelocityKmh: 180.1,
    launchAngleDeg: 17.2,
    barrelPct: 14.8,
    hardHitPct: 48.6,
    sprintSpeedMs: 7.9,
  },
  남정민: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 151.0,
    maxExitVelocityKmh: 181.2,
    launchAngleDeg: 14.2,
    barrelPct: 15.2,
    hardHitPct: 51.4,
    sprintSpeedMs: 7.8,
  },
  성태훈: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 148.5,
    maxExitVelocityKmh: 176.8,
    launchAngleDeg: 14.6,
    barrelPct: 13.8,
    hardHitPct: 47.5,
    sprintSpeedMs: 8.3,
  },
  이율: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 149.2,
    maxExitVelocityKmh: 178.5,
    launchAngleDeg: 19.1,
    barrelPct: 16.4,
    hardHitPct: 47.8,
    sprintSpeedMs: 7.8,
  },
  우영엽: {
    bats: '좌타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 150.4,
    maxExitVelocityKmh: 179.6,
    launchAngleDeg: 15.4,
    barrelPct: 15.0,
    hardHitPct: 49.8,
    sprintSpeedMs: 8.0,
  },
  덴데나스: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 150.8,
    maxExitVelocityKmh: 180.5,
    launchAngleDeg: 16.2,
    barrelPct: 15.4,
    hardHitPct: 50.2,
    sprintSpeedMs: 8.1,
  },
  캐스턴: {
    bats: '좌타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 151.6,
    maxExitVelocityKmh: 182.0,
    launchAngleDeg: 17.5,
    barrelPct: 16.8,
    hardHitPct: 52.1,
    sprintSpeedMs: 7.7,
  },
  펜로우: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 152.2,
    maxExitVelocityKmh: 183.1,
    launchAngleDeg: 19.4,
    barrelPct: 17.9,
    hardHitPct: 53.0,
    sprintSpeedMs: 7.5,
  },
  덴웨이: {
    bats: '양타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 147.8,
    maxExitVelocityKmh: 175.4,
    launchAngleDeg: 11.4,
    barrelPct: 10.6,
    hardHitPct: 46.8,
    sprintSpeedMs: 8.3,
  },
  로하스: {
    bats: '양타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 149.6,
    maxExitVelocityKmh: 179.0,
    launchAngleDeg: 15.8,
    barrelPct: 14.5,
    hardHitPct: 49.0,
    sprintSpeedMs: 8.2,
  },
  카르로브: {
    bats: '우타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 147.4,
    maxExitVelocityKmh: 174.8,
    launchAngleDeg: 11.8,
    barrelPct: 10.4,
    hardHitPct: 46.2,
    sprintSpeedMs: 8.3,
  },
  이은혁: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 147.5,
    maxExitVelocityKmh: 175.0,
    launchAngleDeg: 14.5,
    barrelPct: 11.8,
    hardHitPct: 45.4,
    sprintSpeedMs: 8.0,
  },
  윤주우: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 147.2,
    maxExitVelocityKmh: 174.6,
    launchAngleDeg: 13.8,
    barrelPct: 11.4,
    hardHitPct: 45.1,
    sprintSpeedMs: 8.4,
  },
  박찬윤: {
    bats: '우타',
    sprayTendency: '밀어치기',
    avgExitVelocityKmh: 146.8,
    maxExitVelocityKmh: 174.2,
    launchAngleDeg: 14.1,
    barrelPct: 11.2,
    hardHitPct: 44.5,
    sprintSpeedMs: 7.4,
  },
  박하엽: {
    bats: '좌타',
    sprayTendency: '밀어치기',
    avgExitVelocityKmh: 143.5,
    maxExitVelocityKmh: 170.2,
    launchAngleDeg: 9.8,
    barrelPct: 6.4,
    hardHitPct: 39.2,
    sprintSpeedMs: 8.5,
  },
  박성석: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 138.6,
    maxExitVelocityKmh: 164.5,
    launchAngleDeg: 8.5,
    barrelPct: 3.4,
    hardHitPct: 31.0,
    sprintSpeedMs: 9.2,
  },
  백예섭: {
    bats: '좌타',
    sprayTendency: '밀어치기',
    avgExitVelocityKmh: 140.2,
    maxExitVelocityKmh: 167.0,
    launchAngleDeg: 9.2,
    barrelPct: 4.5,
    hardHitPct: 34.1,
    sprintSpeedMs: 9.0,
  },
  차시한: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 147.0,
    maxExitVelocityKmh: 175.6,
    launchAngleDeg: 15.2,
    barrelPct: 11.6,
    hardHitPct: 44.8,
    sprintSpeedMs: 7.6,
  },
  김현환: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 148.1,
    maxExitVelocityKmh: 176.2,
    launchAngleDeg: 14.9,
    barrelPct: 12.6,
    hardHitPct: 46.5,
    sprintSpeedMs: 7.4,
  },
  심규완: {
    bats: '우타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 146.9,
    maxExitVelocityKmh: 174.4,
    launchAngleDeg: 12.6,
    barrelPct: 10.2,
    hardHitPct: 44.6,
    sprintSpeedMs: 8.4,
  },
  민범영: {
    bats: '좌타',
    sprayTendency: '밀어치기',
    avgExitVelocityKmh: 142.8,
    maxExitVelocityKmh: 169.5,
    launchAngleDeg: 9.6,
    barrelPct: 5.8,
    hardHitPct: 38.0,
    sprintSpeedMs: 8.8,
  },
  최하찬: {
    bats: '우타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 146.4,
    maxExitVelocityKmh: 174.2,
    launchAngleDeg: 13.4,
    barrelPct: 10.4,
    hardHitPct: 44.0,
    sprintSpeedMs: 8.5,
  },
  정훈식: {
    bats: '좌타',
    sprayTendency: '밀어치기',
    avgExitVelocityKmh: 139.8,
    maxExitVelocityKmh: 166.2,
    launchAngleDeg: 9.0,
    barrelPct: 4.2,
    hardHitPct: 33.4,
    sprintSpeedMs: 9.1,
  },
  박강완: {
    bats: '우타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 150.6,
    maxExitVelocityKmh: 180.8,
    launchAngleDeg: 16.5,
    barrelPct: 15.8,
    hardHitPct: 50.4,
    sprintSpeedMs: 8.3,
  },
  김서호: {
    bats: '좌타',
    sprayTendency: '당겨치기',
    avgExitVelocityKmh: 148.9,
    maxExitVelocityKmh: 178.4,
    launchAngleDeg: 17.8,
    barrelPct: 14.4,
    hardHitPct: 47.6,
    sprintSpeedMs: 8.2,
  },
  조훈수: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 138.6,
    maxExitVelocityKmh: 165.4,
    launchAngleDeg: 10.2,
    barrelPct: 4.5,
    hardHitPct: 33.8,
    sprintSpeedMs: 9.0,
  },
  조담기: {
    bats: '우타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 141.2,
    maxExitVelocityKmh: 169.5,
    launchAngleDeg: 12.1,
    barrelPct: 6.2,
    hardHitPct: 37.5,
    sprintSpeedMs: 8.8,
  },
  김종서: {
    bats: '좌타',
    sprayTendency: '스프레이',
    avgExitVelocityKmh: 137.4,
    maxExitVelocityKmh: 163.8,
    launchAngleDeg: 10.8,
    barrelPct: 4.0,
    hardHitPct: 32.5,
    sprintSpeedMs: 8.5,
  },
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
  조훈수: {
    maxAge: 26,
    position: 'CF',
    secondaryPositions: ['LF', 'RF'],
    positionProficiency: { CF: 86, LF: 80, RF: 78, DH: 86 },
    speed: 85,
    stealAbility: 81,
    stealTendency: 80,
    baserunningIQ: 76,
    outfieldRange: 80,
    outfieldError: 76,
    outfieldArm: 74,
  },
  박찬윤: {
    minAge: 34,
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 94, '1B': 38, DH: 88 },
  },
  김호혁: {
    minAge: 35,
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 93, '1B': 38, DH: 88 },
  },
  조담기: {
    minAge: 28,
    position: 'CF',
    secondaryPositions: ['LF', 'RF'],
    positionProficiency: { CF: 96, LF: 88, RF: 86, DH: 84 },
    speed: 82,
    stealAbility: 76,
    stealTendency: 72,
    baserunningIQ: 82,
    outfieldRange: 92,
    outfieldError: 90,
    outfieldArm: 82,
  },
  김종서: {
    maxAge: 26,
    position: 'SS',
    secondaryPositions: ['2B', '3B'],
    positionProficiency: { SS: 84, '2B': 82, '3B': 78, '1B': 30, DH: 82 },
    speed: 76,
    stealAbility: 70,
    stealTendency: 66,
    baserunningIQ: 72,
    infieldRange: 77,
    infieldError: 73,
    infieldArm: 75,
    turnDP: 75,
  },
  백예섭: {
    minAge: 30,
    speed: 86,
    stealAbility: 86,
    stealTendency: 84,
    baserunningIQ: 88,
    outfieldRange: 93,
    outfieldError: 90,
    outfieldArm: 80,
  },
  손호철: {
    speed: 88,
    stealAbility: 86,
    stealTendency: 84,
    baserunningIQ: 82,
    infieldRange: 85,
    infieldError: 82,
    turnDP: 84,
  },
  정훈식: {
    minAge: 30,
    speed: 84,
    stealAbility: 82,
    stealTendency: 78,
    baserunningIQ: 86,
    outfieldRange: 92,
    outfieldError: 90,
    outfieldArm: 80,
  },
  정지현: {
    speed: 93,
    stealAbility: 92,
    stealTendency: 92,
    baserunningIQ: 84,
    outfieldRange: 86,
    outfieldError: 82,
  },
  김진규: {
    minAge: 26,
    speed: 85,
    stealAbility: 84,
    stealTendency: 80,
    baserunningIQ: 82,
    infieldRange: 88,
    infieldError: 84,
    infieldArm: 84,
    turnDP: 84,
  },
  김결빈: {
    maxAge: 28,
    speed: 92,
    stealAbility: 88,
    stealTendency: 84,
    baserunningIQ: 84,
    infieldArm: 84,
  },
  박성석: {
    speed: 91,
    stealAbility: 88,
    stealTendency: 84,
    baserunningIQ: 84,
    outfieldRange: 84,
    outfieldError: 80,
  },
  정태윤: {
    speed: 89,
    stealAbility: 86,
    stealTendency: 82,
    baserunningIQ: 82,
    outfieldRange: 86,
    outfieldError: 84,
    outfieldArm: 82,
  },
  성호오: {
    speed: 82,
    stealAbility: 76,
    outfieldRange: 89,
    outfieldError: 87,
    outfieldArm: 82,
  },
  안민태: {
    speed: 86,
    stealAbility: 84,
    stealTendency: 82,
    infieldRange: 88,
    infieldError: 84,
    infieldArm: 84,
    turnDP: 84,
  },
  김기후: {
    maxAge: 32,
    speed: 87,
    stealAbility: 84,
    stealTendency: 82,
    outfieldRange: 83,
    outfieldError: 80,
  },
  안상수: {
    maxAge: 28,
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 88, DH: 80 },
  },
  백나건: {
    maxAge: 25,
    position: 'CF',
    secondaryPositions: ['LF', 'RF'],
    positionProficiency: { CF: 84, LF: 78, RF: 76, DH: 78 },
    speed: 85,
    stealAbility: 79,
    stealTendency: 76,
    baserunningIQ: 76,
    outfieldRange: 82,
    outfieldError: 78,
    outfieldArm: 75,
  },
  이도엽: {
    speed: 88,
    stealAbility: 86,
    stealTendency: 82,
    baserunningIQ: 84,
    outfieldRange: 90,
    outfieldError: 88,
    outfieldArm: 80,
  },
  이나빈: {
    speed: 78,
    infieldRange: 85,
    infieldError: 84,
    infieldArm: 83,
    turnDP: 84,
  },
  권인범: {
    speed: 92,
    stealAbility: 90,
    stealTendency: 90,
    baserunningIQ: 82,
    outfieldRange: 84,
    outfieldError: 80,
  },
  최하찬: {
    speed: 80,
    outfieldRange: 82,
    outfieldError: 81,
    outfieldArm: 86,
  },
  박진서: {
    speed: 84,
    stealAbility: 82,
    infieldRange: 84,
    infieldArm: 86,
    turnDP: 82,
  },
  이휘진: {
    minAge: 25,
    speed: 84,
    stealAbility: 80,
    outfieldRange: 82,
    outfieldError: 80,
    outfieldArm: 82,
  },
  김진엽: {
    maxAge: 30,
    speed: 85,
    stealAbility: 80,
    outfieldRange: 82,
    outfieldError: 80,
    outfieldArm: 80,
  },
  고형석: {
    speed: 78,
    infieldRange: 88,
    infieldError: 86,
    infieldArm: 84,
    turnDP: 85,
  },
  김승겸: {
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 90, DH: 80 },
  },
  이재겸: {
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 86, DH: 76 },
  },
  최동오: {
    position: 'C',
    secondaryPositions: [],
    positionProficiency: { C: 85, DH: 76 },
  },
  김태우: {
    speed: 79,
    infieldRange: 84,
    infieldError: 83,
    infieldArm: 82,
    turnDP: 83,
  },
  김윤규: {
    speed: 84,
    stealAbility: 80,
    infieldRange: 80,
    infieldError: 79,
    turnDP: 80,
  },
  장상석: {
    speed: 80,
    infieldRange: 82,
    infieldError: 80,
    infieldArm: 80,
    turnDP: 81,
  },
  조겸교: {
    speed: 77,
    infieldRange: 84,
    infieldError: 82,
    infieldArm: 86,
    turnDP: 83,
  },
  이재근: {
    speed: 86,
    stealAbility: 82,
    stealTendency: 80,
    infieldRange: 80,
  },
  박종빈: {
    speed: 85,
    stealAbility: 81,
    outfieldRange: 82,
    outfieldError: 79,
  },
};

const EXPLICIT_2027_ROOKIE_PITCHER_PROFILES = new Set(['조태범']);

/**
 * 투수의 실존 KBO 구종/구속 프로필을 안전하게 조회합니다.
 * - 가상 선수 및 2027 신인 동명이인(예: 두산 김주한·정용민, 키움 이결섭)의 1군 스타 프로필 오매칭 차단
 * - 팀 구분 키(`${teamId}:${name}`) 우선 조회 (한화 랭번 세풀번 vs SSG 던즐리 세풀번)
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
