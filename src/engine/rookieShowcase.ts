import { Player } from '../types/kbo';
import { calcOPS, getPlayerSeasonBatterStats } from './stats';

/** 시즌 초 즉시전력 후보로 따로 뽑는 신인의 최대 입단 연차 */
export const YOUNG_ROOKIE_MAX_ENTRY_YEAR = 2;
/** 즉시전력으로 개화하는 1~2년차 신인의 시즌 초 OVR 상승 상한 */
export const YOUNG_ROOKIE_MAX_BOOST = 12;

export function isYoungAwardRookie(p: Player, season: number): boolean {
  const e = p.rookieEligibility;
  return Boolean(e && e.season === season && e.eligible && e.entryYearNumber <= YOUNG_ROOKIE_MAX_ENTRY_YEAR);
}

/** 1~2년차 신인의 개화 목표 OVR (72~74, 잠재력보다 3 낮은 선까지) */
export function getYoungRookieTargetOvr(p: Player, hash: number): number {
  return Math.max(p.ability, Math.min(p.potential - 3, p.ability + YOUNG_ROOKIE_MAX_BOOST, 72 + (hash % 3)));
}

/** 개화한 1~2년차 타자를 AI 감독이 꾸준히 선발로 쓰도록 주는 가산점. 120타석이 넘도록 부진하면 사라짐 */
export function getYoungRookieLineupBonus(p: Player, season: number): number {
  if (!isYoungAwardRookie(p, season) || p.ability < 66) return 0;
  if (p.seasonArc?.season !== season || p.seasonArc.kind !== '깜짝활약') return 0;
  const bs = getPlayerSeasonBatterStats(p);
  if (bs && (bs.PA ?? 0) >= 120 && (calcOPS(bs) ?? 0) < 0.63) return 0;
  return 4;
}

/** 신인왕 기자단 투표의 연차 성향: 성적이 비슷하면 갓 입단한 신인을 선호 */
export function getRookieSeniorityVoteFactor(entryYearNumber: number): number {
  return [1.12, 1.08, 1, 0.94, 0.9, 0.88][Math.max(1, Math.min(6, entryYearNumber)) - 1];
}
