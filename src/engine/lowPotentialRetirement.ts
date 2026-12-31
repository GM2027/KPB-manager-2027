import { BatterStats, PitcherStats, Player } from '../types/kbo';
import { isRecentDrafteeProtected } from './developmentalEngine';
import { isMilitaryServing } from './militaryEngine';

/** 이 값보다 잠재력이 낮은 젊은 국내 선수는 시즌 전환 때 조기 은퇴를 판정합니다. */
export const LOW_POTENTIAL_RETIRE_LIMIT = 60;
/** 만 35세부터는 기존 베테랑 은퇴 규칙을 따릅니다. */
export const LOW_POTENTIAL_RETIRE_MAX_AGE = 34;

/** 이번 시즌 1군에서 실제 전력으로 뛰었는지 (시즌 전환의 '1군 실전' 기준과 동일) */
export function hadRegularFirstTeamSeason(p: Player): boolean {
  if (p.role === '타자') return ((p.stats as BatterStats).PA ?? 0) >= 65;
  return ((p.stats as PitcherStats).outs ?? 0) >= 51;
}

/**
 * 잠재력 60 미만인 만 34세 이하 국내 선수가 시즌 종료 후 은퇴할 확률 (0이면 대상 아님)
 * - 입단 2시즌 이내 신인, 군 복무·해외 연수 중인 선수, 1군 실전 선수, 연장 계약 선수는 제외
 */
export function getLowPotentialRetireChance(
  p: Player,
  opts: { age: number; finishedSeason: number; playedFirstTeam: boolean }
): number {
  if (p.category !== '국내' || p.potential >= LOW_POTENTIAL_RETIRE_LIMIT || p.ability >= LOW_POTENTIAL_RETIRE_LIMIT) return 0;
  if (opts.age > LOW_POTENTIAL_RETIRE_MAX_AGE || opts.playedFirstTeam) return 0;
  if (!['1군', '2군', '육성', 'FA'].includes(p.rosterTier)) return 0;
  if (isMilitaryServing(p.militaryStatus) || p.overseasTrainingLocation) return 0;
  if ((p.contract.pendingExtension?.endSeason ?? 0) > opts.finishedSeason) return 0;
  if (isRecentDrafteeProtected(p, opts.finishedSeason)) return 0;
  let chance = opts.age <= 22 ? 0.35 : opts.age <= 25 ? 0.5 : opts.age <= 28 ? 0.65 : 0.75;
  if (p.potential < 50) chance += 0.15;
  if (p.rosterTier === 'FA' || p.rosterTier === '육성') chance += 0.15;
  return Math.min(0.9, chance);
}
