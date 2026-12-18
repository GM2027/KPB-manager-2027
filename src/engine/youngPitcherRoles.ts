import { legacyNameLastCharCode } from '../data/legacyNameSeeds';
import { CareerPitcherStats, CareerSave, Player } from '../types/kbo';
import { ensurePlayerOotpRatingsInPlace, reconcilePlayerOotpRatingsWithOvrPotInPlace } from './ootpRatingsEngine';

/** 구단 스카우트가 지명 직후 인터뷰에서 선발 육성 계획을 밝힌 2027 신인 (2026.9 보도) */
const STARTER_PLANS_2027 = new Set(['하현성', '박근수', '이승완', '이윤승']);
/** 구단 스카우트가 불펜 활용을 밝혔거나 투수 전향 초기 단계인 2027 신인 (2026.9 보도) */
const RELIEVER_PLANS_2027 = new Set(['곽병준', '이현문', '김영진', '김진후', '김규문', '박서준', '조영욱', '김준']);

const REVISION = 1;

/**
 * 젊은 투수(2023~2027 드래프트)의 선발/불펜 구분 판정. 근거가 없으면 null(현재 보직 유지).
 * 1) 구단이 밝힌 계획 2) 프로 통산 등판당 이닝 3) 고졸 상위 지명·구종 수 기준 추정
 */
export function resolveYoungPitcherRole(p: Player): 'SP' | 'RP' | null {
  const draftYear = p.draftYear;
  if (p.role !== '투수' || p.category !== '국내' || p.isTwoWay || !draftYear || draftYear < 2023 || draftYear > 2027) {
    return null;
  }
  if (draftYear === 2027) {
    if (STARTER_PLANS_2027.has(p.name)) return 'SP';
    if (RELIEVER_PLANS_2027.has(p.name)) return 'RP';
  }
  const cs = p.careerStats && 'outs' in p.careerStats ? (p.careerStats as CareerPitcherStats) : undefined;
  if (cs && cs.G >= 5) return cs.outs / 3 / cs.G >= 3 ? 'SP' : null;

  if (draftYear === 2027) {
    if (p.rookieInfo?.originType !== '고졸' || (p.rookieInfo.school ?? '').includes('-')) return null;
    const round = p.rookieInfo.round ?? 99;
    const pitchCount = p.ootpRatings?.pitching?.pitches.length ?? p.pitchRepertoire?.pitches.length ?? 0;
    return round <= 4 || pitchCount >= 3 ? 'SP' : null;
  }
  // 아직 프로 등판이 거의 없는 2024~2026 고졸 상위 유망주
  return draftYear >= 2024 && p.age <= 20 && p.potential >= 77 ? 'SP' : null;
}

/**
 * 고교·대학 선발 투수가 전부 불펜으로 등록되던 문제를 한 번만 바로잡는다. OVR·POT는 유지한다.
 * 에디터로 수정했거나 사용자가 보직을 직접 지정한 선수는 건드리지 않는다.
 */
export function applyYoungPitcherRolesInPlace(career: CareerSave): number {
  if ((career.youngPitcherRoleRevision ?? 0) >= REVISION) return 0;
  career.youngPitcherRoleRevision = REVISION;
  let changed = 0;
  for (const p of Object.values(career.players)) {
    if (
      p.role !== '투수' ||
      p.pitchRoleLockedByUser ||
      p.ootpRatings?.userEdited ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적'
    ) {
      continue;
    }
    if (p.name === '이현문' && p.draftYear === 2027 && p.throws === 'R') p.throws = 'L';
    const target = resolveYoungPitcherRole(p);
    if (!target || p.position === target) continue;
    const ovr = p.ability;
    const pot = p.potential;
    const ratings = ensurePlayerOotpRatingsInPlace(p);
    if (!ratings.pitching) continue;

    p.position = target;
    // 1군에서 이미 맡은 자리(로테이션·불펜)는 그대로 두고, 2군 이하만 보직까지 변경
    if (p.rosterTier !== '1군') p.pitchRole = target === 'SP' ? '선발' : '중간';
    ratings.bullpenStaminaCapApplied = true;
    ratings.pitching.stamina =
      target === 'SP'
        ? Math.max(ratings.pitching.stamina, 60 + (legacyNameLastCharCode(p.name) % 5))
        : Math.min(ratings.pitching.stamina, 54);
    p.ability = ovr;
    p.potential = pot;
    reconcilePlayerOotpRatingsWithOvrPotInPlace(p);
    p.ability = ovr;
    p.potential = pot;
    changed++;
  }
  return changed;
}