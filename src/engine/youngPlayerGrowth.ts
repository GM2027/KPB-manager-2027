import { Player, PlayerGrowthCurveProfile } from '../types/kbo';

/** 입단 후 성장 보호가 적용되는 시즌 수 (데뷔 시즌 포함) */
export const ROOKIE_GROWTH_PROTECTION_SEASONS = 3;
/** 보호 기간 중 성적 부진으로 한 시즌에 내려갈 수 있는 OVR 상한 */
export const ROOKIE_MAX_SEASON_DECLINE = 1;
/** 이 시즌 수 이상 연속으로 성장이 멈춰야 부진에 따른 잠재력 하락이 가능 */
export const STAGNANT_SEASONS_FOR_POT_DECLINE = 2;

const GROWTH_TYPE_LABELS: Record<PlayerGrowthCurveProfile, string> = {
  조기개화: '조기 성장형',
  표준: '꾸준한 성장형',
  대기만성: '대기만성형',
  철강왕: '롱런형',
};

export function getGrowthTypeLabel(profile: PlayerGrowthCurveProfile | undefined): string {
  return GROWTH_TYPE_LABELS[profile ?? '표준'] ?? GROWTH_TYPE_LABELS['표준'];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function resolveEntrySeason(p: Player): number | null {
  const y = p.draftYear ?? p.acquisitionInfo?.draftYear;
  return typeof y === 'number' && y > 0 ? y : null;
}

/** 입단 후 3시즌 이내의 국내 젊은 선수인지 (1 = 데뷔 시즌). 보호 대상이 아니면 0 */
export function getRookieProtectionSeasonNumber(p: Player, season: number): number {
  if (p.category !== '국내' || p.age > 27) return 0;
  const entry = resolveEntrySeason(p);
  if (entry === null) return 0;
  const n = season - entry + 1;
  return n >= 1 && n <= ROOKIE_GROWTH_PROTECTION_SEASONS ? n : 0;
}

export function isRookieGrowthProtected(p: Player, season: number): boolean {
  return getRookieProtectionSeasonNumber(p, season) > 0;
}

/** 1군 적응도를 관리하는 대상: 보호 기간 신인과 만 25세 이하 국내 선수 */
export function tracksFirstTeamAdaptation(p: Player, season: number): boolean {
  return p.category === '국내' && (p.age <= 25 || isRookieGrowthProtected(p, season));
}

/** 1군 적응도(0~100). 기록이 없는 기존 세이브는 1군 서비스타임으로 추정 */
export function getFirstTeamAdaptation(p: Player): number {
  if (typeof p.firstTeamAdaptation === 'number') return p.firstTeamAdaptation;
  return clamp(Math.round(20 + (p.serviceYears ?? 0) * 20), 20, 100);
}

/** 1군 실전 평가 1회(10경기 구간)마다 적응도 상승. 출전 비중·성향·팀 내 신인 적응 지원 반영 */
export function advanceFirstTeamAdaptationInPlace(
  p: Player,
  opts: { regular: boolean; adaptability: number; clubSupport: number }
): void {
  const gain =
    (opts.regular ? 6 : 4) + clamp((opts.adaptability - 60) * 0.05, -1.5, 1.5) + clamp(opts.clubSupport * 0.4, -1, 2);
  p.firstTeamAdaptation = Math.round(clamp(getFirstTeamAdaptation(p) + Math.max(1, gain), 0, 100));
}

/** 성장 유형별 시즌 중 성장 판정 가감 */
export function getGrowthTypeAgeBias(profile: PlayerGrowthCurveProfile | undefined, age: number): number {
  if (profile === '조기개화') return age <= 22 ? 0.14 : age <= 25 ? 0 : age <= 28 ? -0.08 : 0;
  if (profile === '대기만성') return age <= 22 ? -0.06 : age >= 24 && age <= 28 ? 0.14 : 0;
  if (profile === '표준') return age <= 26 ? 0.04 : 0;
  return 0;
}

/** 1군 출전 경험 + 적응도에 따른 성장 판정 가산 (성적과 무관, 최대 +0.35) */
export function getFirstTeamExperienceBonus(p: Player, headroom: number, workload: number): number {
  if (p.category !== '국내' || p.age > 26 || headroom < 3) return 0;
  const exposure = clamp(workload, 0, 1) * 0.2;
  const adapted = clamp((getFirstTeamAdaptation(p) - 20) / 80, 0, 1) * 0.15;
  return Number((exposure + adapted).toFixed(3));
}

/**
 * 성적이 부진하거나 출장 비중이 적어도 1군에서 실전·훈련을 병행하는 유망주에게 주는 경험 성장 확률.
 * 나이·현재 OVR·훈련·코칭·적응도를 반영하며, 저출장 백업/불펜 유망주도 2군 대비 불이익 없이 점진 성장 가능.
 */
export function getExperienceGrowthChance(params: {
  player: Player;
  headroom: number;
  workload: number;
  trainingMatched: boolean;
  coachBonus: number;
}): number {
  const { player: p, headroom, workload, trainingMatched, coachBonus } = params;
  if (p.category !== '국내' || p.age > 26 || headroom < 4 || p.ability >= 72 || workload < 0.06) return 0;
  const ovrNeedBonus = p.ability <= 62 ? 0.07 : p.ability <= 67 ? 0.04 : 0;
  const chance =
    0.11 +
    ovrNeedBonus +
    (p.age <= 22 ? 0.05 : p.age <= 24 ? 0.02 : 0) +
    clamp(workload, 0, 1) * 0.08 +
    (trainingMatched ? 0.05 : 0) +
    clamp(coachBonus * 0.06, -0.03, 0.06) +
    ((getFirstTeamAdaptation(p) - 50) / 50) * 0.04;
  return clamp(chance, 0.05, 0.36);
}

/** 1군 육성 유망주 적합도 보너스: OVR이 낮아 성장 여력이 큰 유망주는 1군 훈련·간헐적 출장만으로도 꾸준히 성장 */
export function getFirstTeamProspectDevBonus(ability: number, hasTrainingFocus: boolean): number {
  if (ability <= 62) return hasTrainingFocus ? 0.30 : 0.20;
  if (ability <= 68) return hasTrainingFocus ? 0.20 : 0.13;
  if (ability <= 73) return hasTrainingFocus ? 0.10 : 0.06;
  return 0;
}

/**
 * 투수 시즌 성적의 성장 판정 점수. 20이닝(60아웃) 미만은 표본이 작아 이닝에 비례해 반영한다.
 * 몇 이닝의 대량 실점이나 무실점이 그대로 능력치 등락으로 이어지는 것을 막는다.
 */
export function getPitcherGrowthPerfScore(era: number, whip: number, outs: number): number {
  return ((4.2 - era) * 0.8 + (1.36 - whip) * 1.8) * clamp(outs / 60, 0.3, 1);
}

/** 2군 수준 적합도: 45~62는 실전 효과가 크고, 2군을 벗어난 기량은 효과가 줄며, 기초 단계는 훈련 비중이 크다 */
export function getFuturesLevelFitBonus(ability: number, hasTrainingFocus: boolean): number {
  if (ability < 45) return hasTrainingFocus ? 0.22 : 0.05;
  if (ability <= 62) return hasTrainingFocus ? 0.2 : 0.14;
  if (ability <= 66) return 0;
  return -0.2;
}

/**
 * 시즌 전환 시 연속 성장 정체 시즌 수를 계산한다.
 * 지난 전환 시점의 OVR보다 오르지 않았고 성적도 좋지 않았던 시즌만 정체로 센다.
 */
export function computeStagnantSeasons(p: Player, opts: { strongPerf: boolean; excluded: boolean }): number {
  if (opts.excluded || p.growthBaselineOvr === undefined) return 0;
  if (opts.strongPerf || p.ability > p.growthBaselineOvr) return 0;
  return (p.stagnantSeasons ?? 0) + 1;
}
