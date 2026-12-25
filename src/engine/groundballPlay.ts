/**
 * 1루 주자가 있는 땅볼의 송구 판단과 주자 이동 규칙.
 * 빠른 진행 엔진(gamePlayEngine)과 라이브 엔진(liveGameEngine)이 같은 규칙을 씁니다.
 *
 * 타자가 땅볼을 치면 1루 주자는 반드시 2루로 뛰어야 합니다(포스). 따라서 병살이 아닌 땅볼 아웃은
 *  - 선행 주자 포스아웃: 타자는 야수선택으로 1루에 산다
 *  - 1루 송구 아웃: 포스 상태의 주자는 모두 한 베이스씩 진루한다
 * 둘 중 하나이며, 타자가 1루에서 아웃됐는데 1루 주자가 1루에 남는 결과는 나올 수 없습니다.
 */

/** 아웃을 잡은 베이스 (4 = 홈) */
export type OutBase = 1 | 2 | 3 | 4;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export interface ForcedGroundballSituation {
  hasRunner2: boolean;
  hasRunner3: boolean;
  /** 타구 처리 전 아웃카운트 */
  outs: number;
  /** 타구를 잡은 야수 (빠른 진행처럼 모르면 null → 내야 평균) */
  fielderPos: string | null;
  runner1Speed: number;
  turnDP: number;
  alignment?: string | null;
  /** 히트앤드런: 1루 주자가 먼저 출발해 2루 포스가 불가능 */
  runnerGoing?: boolean;
}

/** 2아웃 미만에서 2루를 선택하는 기본 확률 (병살을 노렸지만 1아웃만 잡은 경우 포함) */
const FORCE_AT_SECOND: Record<string, number> = {
  SS: 0.84,
  '2B': 0.84,
  '3B': 0.76,
  P: 0.6,
  C: 0.45,
  '1B': 0.52,
};

/** 병살이 아닌 땅볼에서 어느 베이스에서 아웃을 잡는지 결정 (1루 주자가 있을 때만 호출) */
export function chooseForcedOutBase(s: ForcedGroundballSituation, roll: number): OutBase {
  if (s.runnerGoing) return 1;
  const pos = s.fielderPos;
  if (s.outs >= 2) {
    // 아웃 하나면 이닝 종료: 가까운 베이스를 고른다
    if (pos === '3B' && s.hasRunner2) return roll < 0.5 ? 3 : 1;
    const p2 = pos === 'SS' ? 0.42 : pos === '2B' ? 0.36 : pos === null ? 0.3 : 0.08;
    return roll < p2 ? 2 : 1;
  }
  let acc = 0;
  if (s.hasRunner2 && s.hasRunner3) {
    acc += s.alignment === 'infield_in' ? 0.8 : s.alignment === 'dp_depth' ? 0.14 : 0.4;
    if (roll < acc) return 4;
  }
  if (s.hasRunner2) {
    const p3 = pos === '3B' ? 0.42 : pos === 'P' ? 0.15 : pos === 'SS' ? 0.1 : pos === null ? 0.13 : 0;
    acc += (1 - acc) * p3;
    if (roll < acc) return 3;
  }
  const p2 = clamp(
    (pos === null ? 0.78 : (FORCE_AT_SECOND[pos] ?? 0.6)) + (s.turnDP - 64) * 0.002 - (s.runner1Speed - 64) * 0.003,
    0.35,
    0.93
  );
  acc += (1 - acc) * p2;
  return roll < acc ? 2 : 1;
}

export interface ForcedGroundballBases<R> {
  base1: R | null;
  base2: R | null;
  base3: R | null;
  /** 홈을 밟은 3루 주자 */
  scored: R | null;
  /** 포스아웃된 주자 (타자가 1루에서 아웃이면 null) */
  forcedOut: R | null;
}

/**
 * 1루 주자가 있는 땅볼 아웃 뒤의 주자 배치.
 * @param r3Goes 포스가 아닌 3루 주자(1·3루)가 홈으로 들어오는지. 만루면 포스라서 무시됩니다.
 */
export function advanceOnForcedGroundOut<R>(
  bases: { base1: R; base2: R | null; base3: R | null },
  outBase: OutBase,
  batterRunner: (forcedOut: R) => R,
  r3Goes: boolean
): ForcedGroundballBases<R> {
  const { base1: r1, base2: r2, base3: r3 } = bases;
  const r3Forced = Boolean(r2 && r3);
  const scored = r3 && outBase !== 4 && (r3Forced || r3Goes) ? r3 : null;
  const r3Held = r3 && !r3Forced && !scored ? r3 : null;
  if (outBase === 4 && r2 && r3) {
    return { base1: batterRunner(r3), base2: r1, base3: r2, scored: null, forcedOut: r3 };
  }
  if (outBase === 3 && r2) {
    return { base1: batterRunner(r2), base2: r1, base3: null, scored, forcedOut: r2 };
  }
  if (outBase === 2) {
    return { base1: batterRunner(r1), base2: null, base3: r2 ?? r3Held, scored, forcedOut: r1 };
  }
  return { base1: null, base2: r1, base3: r2 ?? r3Held, scored, forcedOut: null };
}
