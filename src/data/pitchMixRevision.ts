import { PitchTypeName, Player } from '../types/kbo';
import { getMeasuredPitchMix } from './measuredPitchData';
import { lookupRealKboPitcherProfile } from './kboRealMetrics';
import { buildEstimatedPitchNames } from '../engine/deepFranchise';
import { ESTIMATED_PITCH_POOLS, pickEstimatedOotpPitchNames, syncPitchSummaryFromOotpInPlace } from '../engine/ootpRatingsEngine';

/** 언론 보도에서 주요 구종이 확인된 투수 (사용 빈도가 높은 순). usage는 비율까지 확인된 경우만 */
export const VERIFIED_PITCH_TYPES: Readonly<Record<string, { name: string; pitches: PitchTypeName[]; usage?: number[] }>> = {
  'KBO-PL-580377': { name: '이용찬', pitches: ['포심', '포크볼', '커브'] },
  'KBO-PL-819888': { name: '양창섭', pitches: ['포심', '슬라이더', '체인지업'] },
  'KBO-PL-962239': { name: '임지민', pitches: ['포심', '슬라이더', '포크볼'], usage: [66, 20, 14] },
  'KBO-PL-315335': { name: '이진하', pitches: ['포심', '포크볼'] },
  'KBO-PL-251312': { name: '황동하', pitches: ['포심', '슬라이더', '포크볼'] },
  'KBO-PL-885949': { name: '주권', pitches: ['포심', '체인지업'] },
  'KBO-PL-944959': { name: '주현상', pitches: ['포심', '슬라이더', '체인지업'] },
  'KBO-PL-768718': { name: '김재열', pitches: ['포심', '포크볼', '커브'] },
  'KBO-PL-103626': { name: '박진형', pitches: ['포심', '포크볼'] },
  'KBO-PL-851974': { name: '강재민', pitches: ['슬라이더', '포심', '투심'] },
  'KBO-PL-829058': { name: '윤태호', pitches: ['포심', '슬라이더', '커브'], usage: [55, 38, 7] },
  'KBO-PL-420090': { name: '이준혁', pitches: ['투심', '스위퍼'] },
  'KBO-PL-408371': { name: '김태훈(투)', pitches: ['투심', '포심'] },
  'KBO-PL-564247': { name: '최원준', pitches: ['포심', '슬라이더', '포크볼'] },
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const OVERHAND: [PitchTypeName, number][] = [
  ['슬라이더', 40], ['커브', 20], ['포크볼', 17], ['체인지업', 14], ['커터', 4], ['투심', 3], ['스위퍼', 2],
];
const SIDEARM: [PitchTypeName, number][] = [['슬라이더', 45], ['체인지업', 25], ['커브', 20], ['투심', 10]];

/** KBO 국내 투수에게 흔한 구종 위주로 뽑는 추정 구성 (선수마다 고정) */
export function estimateRealisticPitchNames(p: Player, count: number, known: PitchTypeName[] = []): PitchTypeName[] {
  const key = `${p.id}-${p.name}-mix2`;
  const picked: PitchTypeName[] = known.slice(0, count);
  if (picked.length === 0) picked.push(hash(`${key}-0`) % 100 < 6 ? '투심' : '포심');
  const side = /언|사/.test(p.pitchRepertoire?.throws ?? '');
  while (picked.length < count) {
    const pool = (side ? SIDEARM : OVERHAND).filter(([n]) => !picked.includes(n));
    if (pool.length === 0) break;
    let roll = hash(`${key}-${picked.length}`) % pool.reduce((s, [, w]) => s + w, 0);
    picked.push((pool.find(([, w]) => (roll -= w) < 0) ?? pool[0])[0]);
  }
  return picked;
}

const USAGE_BY_COUNT: Record<number, number[]> = { 2: [62, 38], 3: [50, 30, 20], 4: [44, 24, 18, 14] };
const same = (a: { name: string }[], b: PitchTypeName[]) => a.length === b.length && a.every((x, i) => x.name === b[i]);

/**
 * 실측 구종 사용률로 교체 (선수당 1회). 완성도는 많이 던지는 구종 순으로 기존 값을 이어받음.
 * 훈련으로 구종을 추가했거나 에디터로 수정한 투수는 건드리지 않음
 */
function applyMeasuredPitchMixInPlace(p: Player): void {
  if (p.measuredPitchMixApplied) return;
  const pitching = p.ootpRatings?.pitching;
  const items = pitching?.pitches;
  const measured = getMeasuredPitchMix(p.permanentId ?? p.id, p.name);
  if (!pitching || !items?.length || !measured) return;
  p.measuredPitchMixApplied = true;
  const real = lookupRealKboPitcherProfile(p);
  const spec = VERIFIED_PITCH_TYPES[p.permanentId ?? p.id];
  const original =
    items.every((x) => x.source === 'estimated') ||
    (real !== undefined && same(items, real.pitches.map((x) => x.name))) ||
    (spec?.name === p.name && spec.pitches.every((n, i) => items[i]?.name === n) &&
      items.every((x, i) => i < spec.pitches.length || x.source === 'estimated'));
  if (!original) return;
  const last = items[items.length - 1];
  pitching.pitches = measured.map((m, i) => {
    const drop = Math.max(0, i - items.length + 1) * 3;
    const src = items[i] ?? { ...last, cur: Math.max(35, last.cur - drop), pot: Math.max(35, last.pot - drop) };
    return { ...src, name: m.name, usagePct: m.usagePct, source: 'verified' };
  });
  syncPitchSummaryFromOotpInPlace(p);
}

/**
 * 무작위로 배정됐던 추정 구종을 확인된 구종 또는 현실적인 추정 구성으로 정정.
 * 완성도·잠재력은 유지하고, 구종 이름이 예전 추정 결과 그대로인 국내 실존 투수만 대상
 * (훈련으로 구종이 바뀌었거나 에디터로 수정한 투수는 제외되며, 다시 실행해도 결과가 같음)
 */
export function revisePitchMixInPlace(p: Player, userEdited: boolean): void {
  if (userEdited || p.ootpRatings?.userEdited || p.originType === 'virtual') return;
  applyMeasuredPitchMixInPlace(p);
  if (p.category !== '국내') return;
  const pitching = p.ootpRatings?.pitching;
  const items = pitching?.pitches;
  if (!pitching || !items?.length || items.some((x) => x.source !== 'estimated')) return;
  const rep = p.pitchRepertoire;
  const key = `${p.id}-${p.name}`;
  const throws = rep?.throws ?? '우투';
  const repNames = (n: number) => buildEstimatedPitchNames(p, throws, n);
  const untouched =
    same(items, repNames(items.length)) ||
    same(items, estimateRealisticPitchNames(p, items.length)) ||
    same(items, pickEstimatedOotpPitchNames(key, ESTIMATED_PITCH_POOLS.over, items.length)) ||
    same(items, pickEstimatedOotpPitchNames(key, ESTIMATED_PITCH_POOLS.side, items.length));
  if (!untouched) return;

  const entry = VERIFIED_PITCH_TYPES[p.permanentId ?? p.id];
  const spec = entry?.name === p.name ? entry : undefined;
  const count = Math.max(items.length, spec?.pitches.length ?? 0);
  const names = estimateRealisticPitchNames(p, count, spec?.pitches);
  const usage = spec?.usage ?? (count === items.length ? items.map((x) => x.usagePct) : USAGE_BY_COUNT[count]);
  const last = items[items.length - 1];
  pitching.pitches = names.map((name, i) => {
    // 확인된 구종이 더 많은 투수는 마지막 구종보다 조금 낮은 완성도로 추가
    const src = items[i] ?? { ...last, cur: Math.max(35, last.cur - 4), pot: Math.max(35, last.pot - 4) };
    const source = spec && i < spec.pitches.length ? 'verified' : 'estimated';
    return { ...src, name, usagePct: usage[i] ?? src.usagePct, source };
  });
  syncPitchSummaryFromOotpInPlace(p);
}