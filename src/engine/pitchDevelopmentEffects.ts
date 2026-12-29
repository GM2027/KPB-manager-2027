import type { OotpPitchItem, PitchTypeName, Player } from '../types/kbo';

/** 직구 계열 (중계 볼배합·구속 계산 공용) */
export const FASTBALL_PITCHES: ReadonlySet<PitchTypeName> = new Set<PitchTypeName>(['포심', '투심', '싱커', '커터']);

/** 평균 구속(포심 기준) 대비 구종별 구속 차 (km/h) */
export const PITCH_VELO_OFFSET: Record<PitchTypeName, number> = {
  포심: 0,
  투심: -2,
  싱커: -2,
  커터: -5,
  슬라이더: -11,
  스위퍼: -14,
  커브: -22,
  너클커브: -18,
  체인지업: -14,
  서클체인지업: -15,
  포크볼: -11,
  스플리터: -9,
  슬러브: -17,
  너클볼: -32,
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface PitchProfile {
  name: PitchTypeName;
  completion: number;
  potential: number;
  usagePct: number;
  stuff: number;
  control: number;
  movement: number;
  avgKmh: number;
  maxKmh: number;
}

/** 구종별 구위·제구·변화량·구속 (선수 능력치 + 완성도 + 집중 훈련 보정) */
export function getPitchProfile(p: Player, pitch: OotpPitchItem): PitchProfile {
  const pit = p.ootpRatings?.pitching;
  const base = p.ability;
  const mix = (rating: number, bonus = 0) => Math.round(clamp(pitch.cur * 0.55 + rating * 0.45 + bonus, 20, 99));
  const d = pitch.detail ?? {};
  const offset = (PITCH_VELO_OFFSET[pitch.name] ?? -10) + (d.veloKmh ?? 0);
  return {
    name: pitch.name,
    completion: pitch.cur,
    potential: pitch.pot,
    usagePct: pitch.usagePct,
    stuff: mix(pit?.stuff.cur ?? base, d.stuff),
    control: mix(pit?.control.cur ?? base, d.control),
    movement: mix(pit?.movement.cur ?? base, d.movement),
    avgKmh: Math.round((pit?.avgVelocityKmh ?? 143) + offset),
    maxKmh: Math.round((pit?.maxVelocityKmh ?? 148) + offset),
  };
}

export function getPitcherOutsForDevelopment(p: Player): number {
  const first = 'outs' in p.stats ? (p.stats.outs ?? 0) : 0;
  return first + (p.futuresStats?.outs ?? 0);
}

export interface DevelopmentPitchingEdge {
  stuff: number;
  control: number;
  prevent: number;
  veloKmh: number;
}

const NO_EDGE: DevelopmentPitchingEdge = { stuff: 0, control: 0, prevent: 0, veloKmh: 0 };

/**
 * 구종 개발·보직 전향이 경기력에 주는 보정. 개발 이력이 없는 투수는 항상 0이라 기존 밸런스가 그대로 유지된다.
 * - 구종: 사용률로 가중한 집중 훈련 강점, 완성도 낮은 구종을 자주 던지면 소폭 감점
 * - 보직: 적응 중 감점, 불펜 전향 후 구위 변화는 개인차
 */
export function getDevelopmentPitchingEdge(p: Player, isStarter: boolean): DevelopmentPitchingEdge {
  const role = p.roleAdaptation;
  if (!p.pitchArsenalCustomized && !role) return NO_EDGE;
  let stuff = 0;
  let control = 0;
  let prevent = 0;
  let velo = 0;
  const pitches = p.ootpRatings?.pitching?.pitches ?? [];
  if (p.pitchArsenalCustomized && pitches.length > 0) {
    const total = pitches.reduce((s, x) => s + Math.max(1, x.usagePct), 0);
    const sorted = [...pitches].sort((a, b) => b.cur - a.cur);
    const top = sorted.slice(0, 2).reduce((s, x) => s + x.cur, 0) / Math.min(2, sorted.length);
    let weighted = 0;
    for (const x of pitches) {
      const w = Math.max(1, x.usagePct) / total;
      weighted += x.cur * w;
      // 구속 훈련은 구위로 경기에 반영 (+3km/h ≈ 구위 +1.8)
      stuff += ((x.detail?.stuff ?? 0) * 0.3 + (x.detail?.veloKmh ?? 0) * 0.6) * w;
      control += (x.detail?.control ?? 0) * w * 0.3;
      prevent += (x.detail?.movement ?? 0) * w * 0.3;
    }
    stuff += clamp((weighted - top + 4) * 0.08, -1.2, 0);
    // 쓸 만한 네 번째 구종은 긴 이닝을 던지는 선발에게만 소폭 이득
    if (isStarter && (sorted[3]?.cur ?? 0) >= 55) prevent += 0.4;
  }
  if (role && (role.role === '선발') === isStarter) {
    const pen = (100 - clamp(role.value, 0, 100)) * 0.03;
    stuff -= pen;
    control -= pen;
    if (!isStarter) {
      stuff += role.bullpenStuffDelta;
      velo += role.bullpenStuffDelta * 0.6;
    }
  }
  return {
    stuff: clamp(stuff, -3.5, 3),
    control: clamp(control, -3, 1.8),
    prevent: clamp(prevent, -1, 1.8),
    veloKmh: clamp(velo, -1, 1.5),
  };
}
