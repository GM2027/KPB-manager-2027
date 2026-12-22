import { Position } from '../types/kbo';

export type ThrowHand = 'L' | 'R';
export type BatHand = 'L' | 'R' | 'S';

export interface PlayerHandedness {
  throws: ThrowHand;
  bats: BatHand;
}

export interface ResolvedHandedness extends PlayerHandedness {
  label: string;
}

const LEFT_THROW_ELIGIBLE_BATTER_POSITIONS = new Set<Position>(['1B', 'LF', 'CF', 'RF', 'DH']);

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 포지션·역할의 야구 현실 규칙을 준수하는 결정론적 투타(throws/bats) 산출
 * - 포수(C)·유격수(SS)·2루수(2B)·3루수(3B)는 항상 우투 (좌투 불가)
 * - 투수: 약 30% 좌투, 70% 우투 (투타겸업은 우투좌타·좌투좌타·우투우타 균형 분포)
 * - 타자: 좌타 34% · 양타 2% · 우타 64%, 좌타 1B/OF/DH 중 60% 좌투좌타
 */
export function deriveRealisticHandedness(params: {
  seedKey: string;
  role: '투수' | '타자';
  position: Position;
  isTwoWay?: boolean;
  existingThrows?: ThrowHand | null;
  existingBats?: BatHand | null;
}): PlayerHandedness {
  const { seedKey, role, position, isTwoWay, existingThrows, existingBats } = params;
  if (existingThrows && existingBats) {
    return { throws: existingThrows, bats: existingBats };
  }

  const u = fnv1aHash(seedKey);

  if (isTwoWay) {
    const r = u % 100;
    const throws: ThrowHand = existingThrows ?? (r < 25 ? 'L' : 'R');
    const bats: BatHand =
      existingBats ?? (throws === 'L' ? 'L' : r < 60 ? 'L' : r < 63 ? 'S' : 'R');
    return { throws, bats };
  }

  if (role === '투수') {
    const throws: ThrowHand = existingThrows ?? (u % 10 < 3 ? 'L' : 'R');
    const bats: BatHand =
      existingBats ?? (throws === 'L' ? 'L' : ((u >>> 8) % 100) < 8 ? 'L' : 'R');
    return { throws, bats };
  }

  const r = u % 100;
  const bats: BatHand = existingBats ?? (r < 34 ? 'L' : r < 36 ? 'S' : 'R');
  const canThrowLeft = LEFT_THROW_ELIGIBLE_BATTER_POSITIONS.has(position);
  const throws: ThrowHand =
    existingThrows ?? (canThrowLeft && bats === 'L' && ((u >>> 8) % 10) < 6 ? 'L' : 'R');
  return { throws, bats };
}

export function formatHandednessKo(
  throws: ThrowHand | null | undefined,
  bats: BatHand | null | undefined,
): string {
  const t = throws === 'L' ? '좌' : throws === 'R' ? '우' : '';
  const b = bats === 'L' ? '좌' : bats === 'S' ? '양' : bats === 'R' ? '우' : '';
  if (!t || !b) return '';
  return `${t}투${b}타`;
}

export function resolveCandidateHandedness(cand: {
  id?: number;
  permanentId?: string;
  name: string;
  birthYear?: number;
  school?: string;
  schoolName?: string;
  role: '투수' | '타자';
  position: Position;
  isTwoWay?: boolean;
  throws?: ThrowHand | null;
  bats?: BatHand | null;
}): ResolvedHandedness {
  const seedKey = cand.permanentId
    ? `${cand.permanentId}::${cand.name}`
    : `${cand.id ?? 0}::${cand.name}::${cand.birthYear ?? ''}::${cand.school ?? cand.schoolName ?? ''}`;
  const hand = deriveRealisticHandedness({
    seedKey,
    role: cand.role,
    position: cand.position,
    isTwoWay: cand.isTwoWay,
    existingThrows: cand.throws,
    existingBats: cand.bats,
  });
  return {
    ...hand,
    label: formatHandednessKo(hand.throws, hand.bats),
  };
}

export function resolveForeignCandidateHandedness(cand: {
  id: string;
  name: string;
  role: '투수' | '타자';
  position: Position;
  scoutingNote?: string;
  throws?: ThrowHand | null;
  bats?: BatHand | null;
}): ResolvedHandedness {
  const note = cand.scoutingNote ?? '';
  let hintedThrows: ThrowHand | null | undefined = cand.throws;
  let hintedBats: BatHand | null | undefined = cand.bats;

  if (!hintedThrows) {
    if (note.includes('좌완') || note.includes('좌투')) hintedThrows = 'L';
    else if (note.includes('우완') || note.includes('우투')) hintedThrows = 'R';
  }
  if (!hintedBats) {
    if (note.includes('양타') || note.includes('스위치')) hintedBats = 'S';
    else if (note.includes('좌타')) hintedBats = 'L';
    else if (note.includes('우타')) hintedBats = 'R';
  }

  const hand = deriveRealisticHandedness({
    seedKey: `${cand.id}::${cand.name}`,
    role: cand.role,
    position: cand.position,
    existingThrows: hintedThrows,
    existingBats: hintedBats,
  });
  return {
    ...hand,
    label: formatHandednessKo(hand.throws, hand.bats),
  };
}

export function getHandednessBadgeClass(hand: PlayerHandedness): string {
  if (hand.throws === 'L') {
    return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300';
  }
  if (hand.bats === 'S') {
    return 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300';
  }
  if (hand.bats === 'L') {
    return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  return 'border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300';
}
