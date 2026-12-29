/** 고정 씨앗 난수와 2차원 심플렉스 노이즈 (구장을 다시 열어도 같은 경관) */
export type Rng = () => number;

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1];

/** 심플렉스 노이즈 (약 −1 ~ 1) */
export function makeSimplex(rng: Rng): (x: number, y: number) => number {
  const p = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  const at = (i: number) => p[i & 255];
  const corner = (gi: number, x: number, y: number) => {
    const t = 0.5 - x * x - y * y;
    if (t <= 0) return 0;
    const g = (gi & 7) * 2;
    return t * t * t * t * (GRAD[g] * x + GRAD[g + 1] * y);
  };
  return (x, y) => {
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - i + t;
    const y0 = y - j + t;
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    return (
      70 *
      (corner(at(i + at(j)), x0, y0) +
        corner(at(i + i1 + at(j + j1)), x0 - i1 + G2, y0 - j1 + G2) +
        corner(at(i + 1 + at(j + 1)), x0 - 1 + 2 * G2, y0 - 1 + 2 * G2))
    );
  };
}

export function fbm(n: (x: number, y: number) => number, x: number, y: number, octaves: number): number {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < octaves; i++) {
    v += a * n(x, y);
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.7;
    a *= 0.5;
  }
  return v;
}
