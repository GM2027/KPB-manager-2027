/**
 * L-System 나무: 규칙을 되풀이해 가지 골격을 만들고, 가까운 나무는 가지·잎 모델로, 먼 나무는 같은 골격을 그린 그림판으로 쓴다.
 *  F 앞으로 · +−&^ 회전 · / 비틀기 · [ ] 가지 나눔 · L 잎
 */
import { hashSeed, makeRng } from './noise';
import type { Species } from './presets';

interface Rule {
  axiom: string;
  rules: Record<string, string>;
  depth: number;
  angle: number;
  /** 한 단계마다 가지가 짧아지는 비율 */
  shrink: number;
  leaf: number;
}
export const TREE_RULES: Record<Species, Rule> = {
  // 느티나무: 줄기 위에서 여러 갈래로 넓게 벌어짐
  zelkova: { axiom: 'FA', rules: { A: 'F[&+A][&//+A][&////+A]L' }, depth: 4, angle: 30, shrink: 0.74, leaf: 0.26 },
  // 소나무: 곧은 줄기에 층층이 옆가지
  pine: { axiom: 'FA', rules: { A: 'F[&&BL][&&//BL][&&////BL]A', B: 'F[+FL][-FL]L' }, depth: 4, angle: 38, shrink: 0.8, leaf: 0.2 },
  // 은행나무: 위로 모이는 좁은 원뿔
  ginkgo: { axiom: 'FA', rules: { A: 'F[&+BL][&//+BL][&////-BL]A', B: 'F[+FL]L' }, depth: 4, angle: 24, shrink: 0.8, leaf: 0.19 },
};

export function expand(r: Rule): string {
  let s = r.axiom;
  for (let i = 0; i < r.depth; i++) s = [...s].map((c) => r.rules[c] ?? c).join('');
  return s;
}

type V3 = [number, number, number];
export interface TreeSkeleton {
  /** 가지: 시작·끝·시작 굵기·끝 굵기 (나무 높이 = 1) */
  branches: { a: V3; b: V3; ra: number; rb: number }[];
  leaves: { p: V3; size: number; n: V3 }[];
}

const rot = (v: V3, axis: V3, ang: number): V3 => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const d = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  return [
    v[0] * c + (axis[1] * v[2] - axis[2] * v[1]) * s + axis[0] * d * (1 - c),
    v[1] * c + (axis[2] * v[0] - axis[0] * v[2]) * s + axis[1] * d * (1 - c),
    v[2] * c + (axis[0] * v[1] - axis[1] * v[0]) * s + axis[2] * d * (1 - c),
  ];
};

const cache = new Map<Species, TreeSkeleton>();
export function growTree(species: Species): TreeSkeleton {
  const hit = cache.get(species);
  if (hit) return hit;
  const rule = TREE_RULES[species];
  const rnd = makeRng(hashSeed(species));
  const ang = (rule.angle * Math.PI) / 180;
  const jitter = () => 0.8 + rnd() * 0.4;
  let st = { p: [0, 0, 0] as V3, h: [0, 1, 0] as V3, r: [1, 0, 0] as V3, len: 1, w: 0.09, level: 0 };
  const stack: (typeof st)[] = [];
  const out: TreeSkeleton = { branches: [], leaves: [] };
  for (const c of expand(rule)) {
    if (c === 'F') {
      const L = st.len * jitter();
      const b: V3 = [st.p[0] + st.h[0] * L, st.p[1] + st.h[1] * L, st.p[2] + st.h[2] * L];
      out.branches.push({ a: st.p, b, ra: st.w, rb: st.w * 0.78 });
      st = { ...st, p: b, w: st.w * 0.78, len: st.len * (st.level ? rule.shrink : 0.9) };
    } else if (c === '+' || c === '-') {
      const up: V3 = [st.h[1] * st.r[2] - st.h[2] * st.r[1], st.h[2] * st.r[0] - st.h[0] * st.r[2], st.h[0] * st.r[1] - st.h[1] * st.r[0]];
      const k = (c === '+' ? 1 : -1) * ang * jitter();
      st = { ...st, h: rot(st.h, up, k), r: rot(st.r, up, k) };
    } else if (c === '&') st = { ...st, h: rot(st.h, st.r, ang * jitter()) };
    else if (c === '/') st = { ...st, r: rot(st.r, st.h, ((Math.PI * 2) / 3 / 2) * jitter()) };
    else if (c === '[') {
      stack.push(st);
      st = { ...st, len: st.len * rule.shrink, w: st.w * 0.62, level: st.level + 1 };
    } else if (c === ']') st = stack.pop()!;
    else if (c === 'L') out.leaves.push({ p: st.p, size: rule.leaf * jitter(), n: st.h });
  }
  // 높이 1 로 맞춤 (잎 크기는 이미 나무 높이 기준)
  const top = Math.max(...out.branches.map((b) => b.b[1]), ...out.leaves.map((l) => l.p[1]));
  const k = 1 / top;
  const s = (v: V3): V3 => [v[0] * k, v[1] * k, v[2] * k];
  const fin: TreeSkeleton = {
    branches: out.branches.map((b) => ({ a: s(b.a), b: s(b.b), ra: b.ra * k * 1.6, rb: b.rb * k * 1.6 })),
    leaves: out.leaves.map((l) => ({ ...l, p: s(l.p) })),
  };
  cache.set(species, fin);
  return fin;
}
