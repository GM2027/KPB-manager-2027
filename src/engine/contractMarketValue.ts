import { getRequiredFaSeasons, KBO_REGISTRATION_DAYS_PER_SEASON } from '../data/faServiceTime';
import type { Player } from '../types/kbo';

/**
 * 핵심 선수(젊은 코어 · 전성기 주축) 비FA 장기계약 시장가.
 * FA 시장 시세 곡선과 성장·노쇠 경로를 함께 반영해, 저연차이거나 FA 직전이라는 이유만으로
 * 리그 대표 선수를 헐값에 8년간 묶는 계약을 막습니다.
 */
export interface CoreContractValue {
  /** 0(일반) ~ 1(리그 대표 코어) */
  coreScore: number;
  /** 0 ~ 1 · 만 27세 이하 유망주 코어 (클수록 저연차 할인이 줄고 장기 총액이 커짐) */
  youngScore: number;
  /** FA 자격 취득 전 구간 연평균 (억 원) */
  preFaAavBillion: number;
  /** FA 자격 취득 이후(자유계약 매입) 구간 연평균 (억 원) */
  faYearsAavBillion: number;
}

/** [기량, FA 시장 연평균(억 원)] */
const FA_AAV_CURVE: ReadonlyArray<readonly [number, number]> = [
  [70, 3],
  [74, 7],
  [76, 10],
  [78, 14],
  [80, 17.5],
  [82, 20.5],
  [84, 23],
  [86, 25.5],
  [88, 28],
  [90, 30.5],
  [94, 36],
];

function faMarketAavForSkill(skill: number): number {
  const curve = FA_AAV_CURVE;
  if (skill <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i += 1) {
    const [x1, y1] = curve[i];
    if (skill <= x1) {
      const [x0, y0] = curve[i - 1];
      return y0 + ((skill - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return curve[curve.length - 1][1];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function evaluateCoreContractValue(
  player: Player,
  yearsUntilFa: number
): CoreContractValue | null {
  if (player.category !== '국내' || player.age > 32) return null;
  const { ability, potential, age } = player;
  const youngScore =
    age <= 27 ? clamp01((potential - 81) / 5) * clamp01((ability - 69) / 7) : 0;
  const primeScore = age >= 26 ? clamp01((ability - 77) / 5) : 0;
  const coreScore = Math.max(youngScore, primeScore);
  if (coreScore <= 0) return null;

  // 성장 여력 실현율: 어릴수록 높고 약 4년에 걸쳐 반영
  const realization = age <= 23 ? 0.6 : age <= 25 ? 0.5 : age <= 27 ? 0.35 : 0;
  const growth = Math.max(0, potential - ability) * realization;
  const isReliever =
    player.role === '투수' && player.position !== 'SP' && player.pitchRole !== '선발';
  const injuryMult = (player.injuryHistoryCount ?? 0) >= 3 ? 0.9 : 1;
  const aavAt = (year: number) => {
    // 만 33세부터 해마다 기량 1씩 하락 가정
    const decline = Math.max(0, age + year - 32);
    const skill = ability + growth * Math.min(1, (year + 1) / 4) - decline;
    return faMarketAavForSkill(skill) * (isReliever ? 0.62 + 0.2 * youngScore : 1) * injuryMult;
  };

  const average = (from: number, to: number) => {
    let sum = 0;
    for (let y = from; y < to; y += 1) sum += aavAt(y);
    return sum / Math.max(1, to - from);
  };
  const horizon = 8;
  const pre = Math.max(0, Math.min(horizon, Math.round(yearsUntilFa)));
  // FA 이전 구간 할인: 일반 유망주 35% → 전성기 코어 14% → 리그 대표 유망주는 할인 없음 (10년 300억대 실제 계약 수준)
  const preFaRate = 0.65 + 0.21 * coreScore + 0.14 * youngScore;
  const youngPremium = 1 + 0.06 * youngScore;
  return {
    coreScore,
    youngScore,
    preFaAavBillion: (pre > 0 ? average(0, pre) * preFaRate : average(0, horizon)) * youngPremium,
    faYearsAavBillion: (pre < horizon ? average(pre, horizon) : aavAt(horizon)) * youngPremium,
  };
}

/** 일반 산정가와 코어 산정가를 코어 점수로 보간 (코어 산정가가 더 낮으면 기존 값 유지) */
export function blendCoreAav(baseAav: number, coreAav: number, coreScore: number): number {
  return Math.max(baseAav, baseAav + (coreAav - baseAav) * coreScore);
}

/** 6년 이상 초장기 구속 시 1년당 +4% 장기 구속 프리미엄 */
export function getLongLockupPremium(years: number): number {
  return years >= 6 ? 1 + (years - 5) * 0.04 : 1;
}

/** 비FA 다년계약에서 선수가 받아들이는 보장액 하한 비율 */
export function getNonFaGuaranteeFloorRatio(years: number): number {
  return years >= 6 ? 0.86 : 0.82;
}

/** 핵심 선수의 비FA 다년계약 최소 수락 총액 (코어가 아니면 0) */
export function getCoreMinimumTotalBillion(player: Player, years: number): number {
  const regDays = Math.max(
    player.registrationDays ?? 0,
    (player.serviceYears ?? 0) * KBO_REGISTRATION_DAYS_PER_SEASON
  );
  const yearsUntilFa = Math.max(
    0,
    getRequiredFaSeasons(player) - Math.floor(regDays / KBO_REGISTRATION_DAYS_PER_SEASON)
  );
  const value = evaluateCoreContractValue(player, yearsUntilFa);
  if (!value || years < 2) return 0;
  const preFaYears = Math.min(years, yearsUntilFa);
  const total =
    (preFaYears * value.preFaAavBillion + (years - preFaYears) * value.faYearsAavBillion) *
    getLongLockupPremium(years);
  // 유망주 코어는 시장가를 깎아 주지 않음 (옵션 포함 총액 기준)
  const floor = getNonFaGuaranteeFloorRatio(years);
  const ratio = floor + (1 - floor) * value.youngScore;
  return Number((total * value.coreScore * ratio).toFixed(1));
}

/** 일반 국내 선수(유망주·주전·백업)의 비FA 다년계약 연평균 시장가 (억 원) */
export function getDomesticMultiYearAavBillion(player: Player): number {
  const ab = player.ability;
  const abilityBase =
    ab >= 82
      ? 14.0 + (ab - 82) * 1.9
      : ab >= 76
      ? 6.5 + (ab - 76) * 1.25
      : ab >= 70
      ? 2.4 + (ab - 70) * 0.68
      : Math.max(0.55, 0.55 + Math.max(0, ab - 60) * 0.14);
  const potUpside =
    player.age <= 26 && player.potential > ab
      ? (player.potential - ab) * 0.12 +
        // 1군 기량에 가까운 특급 잠재력(POT 85+)은 성장 기대치를 추가로 요구
        Math.max(0, player.potential - 84) * 0.4 * Math.max(0, Math.min(1, (ab - 64) / 8))
      : 0;
  return abilityBase + potUpside;
}

/** 만 27세 이하 유망주 코어 점수 (0 ~ 1) */
export function getYoungCoreScore(player: Player): number {
  return evaluateCoreContractValue(player, 0)?.youngScore ?? 0;
}
