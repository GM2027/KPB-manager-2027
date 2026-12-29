/**
 * 외부 경관 생성 (순수 계산): 노이즈 지형 · 베지어 도로 · 건물 · 나무 · 가로등 · 차량 배치
 * 같은 구장은 항상 같은 씨앗을 쓰므로 다시 열어도 똑같다.
 */
import { fbm, hashSeed, makeRng, makeSimplex, type Rng } from './noise';
import type { ExteriorPreset, Landmark, Road, Species, Zone, ZoneKind } from './presets';

export type ExteriorTier = 'low' | 'medium' | 'high' | 'ultra';
/** 화질 단계별 물량 */
export const EXTERIOR_LIMITS: Record<ExteriorTier, { buildings: number; trees: number; nearTrees: number; lamps: number; cars: number; rings: number; sectors: number }> = {
  low: { buildings: 420, trees: 500, nearTrees: 0, lamps: 0, cars: 0, rings: 26, sectors: 120 },
  medium: { buildings: 900, trees: 1400, nearTrees: 60, lamps: 90, cars: 80, rings: 44, sectors: 192 },
  high: { buildings: 1500, trees: 2400, nearTrees: 130, lamps: 160, cars: 160, rings: 60, sectors: 264 },
  ultra: { buildings: 2000, trees: 3200, nearTrees: 180, lamps: 200, cars: 220, rings: 68, sectors: 312 },
};

/** 건물 종류: 0 아파트 · 1 유리 사무동 · 2 상가 · 3 옥상 시설(창 없음) · 4 체육관 */
export interface Building {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  kind: 0 | 1 | 2 | 3 | 4;
  seed: number;
  /** 0~1 벽 색 고르기 */
  tone: number;
}
export interface Tree {
  x: number;
  y: number;
  z: number;
  yaw: number;
  h: number;
  species: Species;
  tone: number;
  near: boolean;
}
export interface RoadPath {
  kind: Road['kind'];
  width: number;
  pts: [number, number, number][];
}
/** 시가지 이면도로 한 토막 */
export interface Street {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  w: number;
}
/** 길로 둘러싸인 땅 한 칸 (아파트 단지는 녹지, 나머지는 포장) */
export interface Pad {
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  kind: ZoneKind;
}
export interface ExteriorData {
  streets: Street[];
  pads: Pad[];
  /** 구장 둘레 광장의 안쪽 반지름 */
  plaza: number;
  buildings: Building[];
  trees: Tree[];
  roads: RoadPath[];
  lamps: { x: number; y: number; z: number; yaw: number }[];
  cars: { x: number; y: number; z: number; yaw: number; tone: number; big: boolean }[];
  piers: { x: number; y: number; z: number; h: number }[];
  landmarks: { mark: Landmark; x: number; y: number; z: number; yaw: number }[];
  height: (x: number, z: number) => number;
  hillAt: (x: number, z: number) => number;
}

const CZ = -40;
/** 지형 격자: 안쪽 70m ~ 바깥 1150m, 멀수록 성글게 */
export const terrainRadius = (u: number): number => 70 + 1080 * u ** 1.5;
const RAD = Math.PI / 180;
export const GROUND_Y = -0.2;
export const polar = (a: number, r: number): [number, number] => [Math.sin(a * RAD) * r, CZ - Math.cos(a * RAD) * r];
export function toPolar(x: number, z: number): [number, number] {
  return [Math.atan2(x, -(z - CZ)) / RAD, Math.hypot(x, z - CZ)];
}
/** a 가 [from, to] 구간 안쪽으로 들어온 정도 (경계 soft 도에서 부드럽게 0) */
function sector(a: number, from: number, to: number, soft: number): number {
  const mid = (from + to) / 2;
  const half = (to - from) / 2;
  let d = Math.abs(a - mid) % 360;
  if (d > 180) d = 360 - d;
  const u = Math.min(1, Math.max(0, (half + soft - d) / (soft * 2)));
  return u * u * (3 - 2 * u);
}

/** 구장 모델이 차지하는 거리 (이웃 칸까지 보아 넉넉히) */
export function clearRadius(p: ExteriorPreset, a: number): number {
  const n = p.clear.length;
  const i = Math.floor((((a % 360) + 360) % 360) / (360 / n));
  return Math.max(p.clear[(i + n - 1) % n], p.clear[i], p.clear[(i + 1) % n], 108);
}

export function bezier(road: Road, t: number): [number, number] {
  const q = road.p.map(([a, r]) => polar(a, r));
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [w.reduce((s, k, i) => s + k * q[i][0], 0), w.reduce((s, k, i) => s + k * q[i][1], 0)];
}

/** 시가지 한 칸: 길 사이 간격(가로·세로)과 이면도로 폭 (m) */
const BLOCK: Record<ZoneKind, { u: number; v: number; street: number }> = {
  apt: { u: 136, v: 124, street: 14 },
  downtown: { u: 98, v: 82, street: 15 },
  mixed: { u: 78, v: 58, street: 9 },
  low: { u: 64, v: 40, street: 6 },
};
/** 네모 건물의 벽에서 점까지의 거리 (안이면 음수) */
export function boxGap(b: { x: number; z: number; yaw: number; w: number; d: number }, x: number, z: number): number {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  const px = Math.abs((x - b.x) * c - (z - b.z) * s) - b.w / 2;
  const pz = Math.abs((x - b.x) * s + (z - b.z) * c) - b.d / 2;
  return px > 0 && pz > 0 ? Math.hypot(px, pz) : Math.max(px, pz);
}

export function generateExterior(id: string, preset: ExteriorPreset, tier: ExteriorTier): ExteriorData {
  const lim = EXTERIOR_LIMITS[tier];
  const seed = hashSeed(id);
  const noise = makeSimplex(makeRng(seed));
  const stream = (n: string): Rng => makeRng(hashSeed(`${id}/${n}`));

  // ── 지형: 구장 둘레는 평지, 산 구간만 심플렉스 노이즈로 솟음 ──
  const hillAt = (x: number, z: number): number => {
    const [a, r] = toPolar(x, z);
    let v = 0;
    for (const h of preset.hills) {
      const k = sector(a, h.from, h.to, 14);
      if (k <= 0 || r <= h.r0) continue;
      const u = Math.min(1, (r - h.r0) / (h.r1 - h.r0));
      // 길고 완만한 능선에 얕은 골짜기만 (사용자 참고 사진의 산세)
      const round = (n: number, soft: number) => Math.sqrt(n * n + soft) - Math.sqrt(soft);
      const crest = 1 - round(fbm(noise, x * 0.0015, z * 0.0015, 2), 0.05) * 1.3;
      const spur = fbm(noise, x * 0.005 + 20, z * 0.005, 2);
      const rise = u * u * (3 - 2 * u);
      v = Math.max(v, k * h.height * rise * (0.5 + 0.5 * Math.max(0, crest) + 0.13 * spur * (1.3 - 0.6 * u)));
    }
    return Math.max(0, v);
  };
  const exact = (x: number, z: number): number => {
    const r = Math.hypot(x, z - CZ);
    const swell = r < 330 ? 0 : Math.min(1, (r - 330) / 250) * (fbm(noise, x * 0.004 + 9, z * 0.004, 2) + 0.4) * 3;
    // 관중석 밑에서 단 높이까지 올라가므로 이음매는 보이지 않음
    const e = Math.min(1, Math.max(0, (r - 92) / 13));
    return GROUND_Y + (preset.base ?? 0) * e * e * (3 - 2 * e) + hillAt(x, z) + Math.max(0, swell);
  };

  // 화면에 그리는 지형과 같은 격자에서 높이를 읽음 → 건물·나무가 뜨거나 묻히지 않음
  const { rings, sectors } = lim;
  const nodes = new Float32Array((rings + 1) * (sectors + 1));
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= sectors; j++) {
      const [x, z] = polar((j / sectors) * 360, terrainRadius(i / rings));
      nodes[i * (sectors + 1) + j] = exact(x, z);
    }
  const height = (x: number, z: number): number => {
    const [a, r] = toPolar(x, z);
    const fi = Math.min(rings - 1e-6, Math.max(0, (Math.max(0, r - 70) / 1080) ** (1 / 1.5) * rings));
    const fj = ((((a % 360) + 360) % 360) / 360) * sectors;
    const i = Math.floor(fi);
    const j = Math.min(sectors - 1, Math.floor(fj));
    const at = (p: number, q: number) => nodes[p * (sectors + 1) + q];
    const r0 = terrainRadius(i / rings);
    const u = Math.min(1, Math.max(0, (r - r0) / (terrainRadius((i + 1) / rings) - r0)));
    const v = fj - j;
    // 메시와 같은 대각선으로 나눈 삼각형 안에서 보간
    return u < v ? at(i, j) + (at(i, j + 1) - at(i, j)) * v + (at(i + 1, j + 1) - at(i, j + 1)) * u : at(i, j) + (at(i + 1, j) - at(i, j)) * u + (at(i + 1, j + 1) - at(i + 1, j)) * v;
  };

  // ── 도로: 베지어 곡선 ──
  const roads: RoadPath[] = preset.roads.map((road, k) => {
    // 교차하는 길끼리 겹쳐 깜박이지 않게 조금씩 높이를 달리함
    const lift = road.kind === 'river' ? 0.03 : 0.14 + k * 0.012;
    const n = 64;
    // 산을 타고 오르지 않도록 평지에 있는 가장 긴 구간만 남김
    let run: [number, number][] = [];
    let flat: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const p = bezier(road, i / n);
      if (hillAt(...p) > 5) run = [];
      else run.push(p);
      if (run.length > flat.length) flat = [...run];
    }
    const pts = flat.map(([x, z], i): [number, number, number] => {
      const e = road.kind === 'highway' ? Math.min(1, Math.min(i, flat.length - 1 - i) / (flat.length * 0.2)) : 0;
      return [x, height(x, z) + lift + 9 * e * e * (3 - 2 * e), z];
    });
    return { kind: road.kind, width: road.width, pts };
  });
  const roadGap = (x: number, z: number): number => {
    let best = 1e9;
    for (const r of roads) for (const p of r.pts) best = Math.min(best, Math.hypot(p[0] - x, p[2] - z) - r.width / 2 - 4);
    return best;
  };

  // 튀어나온 일부(조명탑·부속 건물)를 뺀 구장 바깥 반지름
  const plaza = Math.max(108, [...preset.clear].sort((p, q) => p - q)[17] + 10);
  const landmarks = preset.landmarks.map((mark) => {
    const [x, z] = polar(mark.a, mark.r);
    return { mark, x, y: height(x, z), z, yaw: -mark.a * RAD };
  });
  const landmarkGap = (x: number, z: number): number => landmarks.reduce((m, l) => Math.min(m, Math.hypot(l.x - x, l.z - z) - Math.max(l.mark.size[0], l.mark.size[1]) / 2), 1e9);

  // ── 건물: 길을 바둑판으로 내고 칸마다 길에 나란히 배치 ──
  const all: (Building & { rank: number })[] = [];
  const roofs: Building[] = [];
  const streets: Street[] = [];
  const pads: Pad[] = [];
  const rb = stream('building');
  const GRID = 60;
  const grid = new Map<string, Building[]>();
  const nearby = (x: number, z: number): Building[] => {
    const out: Building[] = [];
    const gx = Math.floor(x / GRID);
    const gz = Math.floor(z / GRID);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(grid.get(`${gx + i},${gz + j}`) ?? []));
    return out;
  };
  const yaw = -preset.grid * RAD;
  const ux: [number, number] = [Math.cos(yaw), -Math.sin(yaw)];
  const vx: [number, number] = [Math.sin(yaw), Math.cos(yaw)];
  const spot = (u: number, v: number): [number, number] => [ux[0] * u + vx[0] * v, CZ + ux[1] * u + vx[1] * v];
  /** 구장·큰길·산·체육시설과 겹치지 않는 땅인지 */
  const free = (x: number, z: number, half: number): boolean => {
    const [a, r] = toPolar(x, z);
    return r - half > Math.max(clearRadius(preset, a), plaza) + 14 && hillAt(x, z) < 6 && roadGap(x, z) > half && landmarkGap(x, z) > half + 4;
  };
  const corners = (b: { x: number; z: number; w: number; d: number }): [number, number][] =>
    [[0, 0], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([p, q]) => [b.x + ux[0] * p * b.w + vx[0] * q * b.d, b.z + ux[1] * p * b.w + vx[1] * q * b.d]);
  const edges = new Set<string>();
  const addZone = (zn: Zone, zi: number) => {
    const B = BLOCK[zn.kind];
    const inZone = (x: number, z: number) => {
      const [a, r] = toPolar(x, z);
      const da = (((a - zn.from) % 360) + 360) % 360;
      return da <= zn.to - zn.from && r >= zn.r0 && r <= zn.r1;
    };
    const put = (u: number, v: number, w: number, d: number, h: number, kind: Building['kind'], tone: number, sd: number): boolean => {
      const [x, z] = spot(u, v);
      const b = { x, y: height(x, z) - 0.4, z, yaw, w, h: Math.max(6, h), d, kind, seed: sd, tone };
      if (!inZone(x, z) || !corners(b).every(([p, q]) => free(p, q, 1.5))) return false;
      if (nearby(x, z).some((o) => corners(b).some(([p, q]) => boxGap(o, p, q) < 3) || corners(o).some(([p, q]) => boxGap(b, p, q) < 3))) return false;
      all.push({ ...b, rank: Math.hypot(x, z - CZ) * (zn.kind === 'apt' || zn.kind === 'downtown' ? 0.62 : 1) });
      const key = `${Math.floor(x / GRID)},${Math.floor(z / GRID)}`;
      grid.set(key, [...(grid.get(key) ?? []), b]);
      return true;
    };
    const nu = Math.ceil(zn.r1 / B.u) + 1;
    const nv = Math.ceil(zn.r1 / B.v) + 1;
    for (let i = -nu; i <= nu; i++)
      for (let j = -nv; j <= nv; j++) {
        const cu = (i + 0.5) * B.u;
        const cv = (j + 0.5) * B.v;
        const [cx, cz] = spot(cu, cv);
        const cr = Math.hypot(cx, cz - CZ);
        if (cr < zn.r0 - B.u || cr > zn.r1 + B.u) continue;
        const W = B.u - B.street;
        const D = B.v - B.street;
        let n = 0;
        if (zn.kind === 'apt') {
          // 한 단지(2×2 칸)는 높이·색·모양이 같고, 판상형은 앞뒤로 충분히 떨어져 같은 쪽을 봄
          const site = makeRng(hashSeed(`${id}/${zi}/${Math.floor(i / 2)}/${Math.floor(j / 2)}`));
          const [s1, s2, s3, s4] = [site(), site(), site(), site()];
          const tall = zn.h[0] + (zn.h[1] - zn.h[0]) * s1;
          const tower = s2 < 0.3;
          for (const q of [-1, 1])
            for (const p of [-1, 1]) {
              if (rb() > zn.density) continue;
              const h = tall - Math.floor(rb() * 3) * 2.9;
              const ok = tower ? put(cu + p * W * 0.25 + q * 7, cv + q * D * 0.25, 25, 23, h * 1.18, 0, s3, s4 * 97) : put(cu + p * W * 0.255, cv + q * D * 0.27 - 4, 51, 12.5, h, 0, s3, s4 * 97);
              if (ok) n++;
            }
        } else {
          const [cols, rows, gap] = zn.kind === 'downtown' ? [2, 2, 6] : zn.kind === 'mixed' ? [3, 2, 3.5] : [4, 2, 2.6];
          for (let q = 0; q < rows; q++)
            for (let p = 0; p < cols; p++) {
              const [r1, r2, r3, r4, r5] = [rb(), rb(), rb(), rb(), rb()];
              if (r1 > zn.density) continue;
              const w = (W / cols - gap) * (0.88 + 0.12 * r2);
              const d = (D / rows - gap) * (0.82 + 0.18 * r3);
              // 길가에 앞면을 맞추고, 높이는 대부분 낮고 드물게 높음
              const v = cv + (q ? 1 : -1) * (D / 2 - d / 2 - 1);
              const u = cu + ((p + 0.5) / cols - 0.5) * W;
              const k = zn.kind === 'downtown' ? 0.12 + 0.88 * r4 ** 2.1 : zn.kind === 'mixed' ? (r4 < 0.86 ? r4 * 0.34 : 0.55 + (r4 - 0.86) * 3.2) : r4 * r4;
              const h = zn.h[0] + (zn.h[1] - zn.h[0]) * k;
              if (put(u, v, w, d, h, zn.kind === 'downtown' ? (h > 34 ? 1 : 2) : h > 30 ? 0 : 2, r5, rb() * 97)) n++;
            }
        }
        if (!n) continue;
        const pad = { x: cx, z: cz, yaw, w: W, d: D, kind: zn.kind };
        if (corners(pad).every(([p, q]) => free(p, q, 0))) pads.push(pad);
        // 칸을 두른 네 길 (이웃 칸과 함께 쓰는 길은 한 번만)
        for (const [u0, v0, u1, v1] of [[i, j, i + 1, j], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1], [i + 1, j, i + 1, j + 1]]) {
          const key = `${zn.kind}/${u0}/${v0}/${u1}/${v1}`;
          if (edges.has(key)) continue;
          edges.add(key);
          const [x0, z0] = spot(u0 * B.u, v0 * B.v);
          const [x1, z1] = spot(u1 * B.u, v1 * B.v);
          if (![0, 0.25, 0.5, 0.75, 1].every((t) => free(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, B.street / 2 - 4))) continue;
          if (nearby((x0 + x1) / 2, (z0 + z1) / 2).some((b) => [0, 0.2, 0.4, 0.6, 0.8, 1].some((t) => boxGap(b, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) < B.street / 2))) continue;
          streets.push({ x0, z0, x1, z1, w: B.street });
        }
      }
  };
  preset.zones.forEach(addZone);
  // 가까운 건물을 먼저 남기되 먼 스카이라인도 고르게 남도록 섞은 순서로 자름
  const kept = all.sort((p, q) => p.rank - q.rank).slice(0, lim.buildings);
  // 옥상: 승강기탑·물탱크·냉각탑
  if (tier !== 'low')
    for (const b of kept) {
      const n = b.kind === 0 ? 2 : b.h > 24 ? 2 : rb() < 0.45 ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const rw = Math.min(b.w * 0.24, 3 + rb() * 4);
        const rd = Math.min(b.d * 0.5, 3 + rb() * 4);
        const ox = (b.kind === 0 ? (i ? 0.27 : -0.27) : (rb() - 0.5) * 0.6) * b.w;
        const oz = b.kind === 0 ? 0 : (rb() - 0.5) * 0.4 * b.d;
        const c = Math.cos(b.yaw);
        const s = Math.sin(b.yaw);
        roofs.push({ x: b.x + ox * c + oz * s, y: b.y + b.h, z: b.z - ox * s + oz * c, yaw: b.yaw, w: rw, h: 2.2 + rb() * (b.h > 24 ? 2.6 : 0.8), d: rd, kind: 3, seed: b.seed, tone: b.tone });
      }
    }

  // ── 가로등·차량·교각 ──
  const rl = stream('street');
  const lamps: ExteriorData['lamps'] = [];
  const cars: ExteriorData['cars'] = [];
  const piers: ExteriorData['piers'] = [];
  for (const r of roads) {
    if (r.kind === 'rail' || r.kind === 'river') continue;
    let run = 0;
    let nextLamp = 0;
    let nextCar = 6;
    let nextPier = 0;
    for (let i = 1; i < r.pts.length; i++) {
      const [x0, y0, z0] = r.pts[i - 1];
      const [x1, y1, z1] = r.pts[i];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const dx = (x1 - x0) / len;
      const dz = (z1 - z0) / len;
      const yaw = Math.atan2(dx, dz);
      const at = (s: number, side: number): [number, number, number] => [x0 + dx * s - dz * side, y0 + (y1 - y0) * (s / len), z0 + dz * s + dx * side];
      while (nextLamp < run + len) {
        const side = lamps.length % 2 ? 1 : -1;
        const [x, y, z] = at(nextLamp - run, side * (r.width / 2 + 0.8));
        lamps.push({ x, y, z, yaw: yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) });
        nextLamp += r.kind === 'path' ? 24 : 34;
      }
      while (r.kind !== 'path' && nextCar < run + len) {
        const lane = rl() < 0.5 ? 1 : -1;
        const [x, y, z] = at(nextCar - run, lane * r.width * (rl() < 0.5 ? 0.14 : 0.34));
        cars.push({ x, y: y + 0.02, z, yaw: lane > 0 ? yaw + Math.PI : yaw, tone: rl(), big: rl() < 0.12 });
        nextCar += 9 + rl() * 34;
      }
      while (r.kind === 'highway' && nextPier < run + len) {
        const [x, y, z] = at(nextPier - run, 0);
        const g = height(x, z);
        if (y - g > 2.5) piers.push({ x, y: g, z, h: y - g - 0.6 });
        nextPier += 32;
      }
      run += len;
    }
  }
  const thin = <T extends { x: number; z: number }>(list: T[], max: number): T[] =>
    list
      .map((v) => ({ v, r: Math.hypot(v.x, v.z - CZ) }))
      .sort((p, q) => p.r - q.r)
      .slice(0, max)
      .map((e) => e.v);

  // ── 나무: 광장·가로수·단지 녹지에 일정한 간격으로 ──
  const rt = stream('tree');
  const mix = preset.trees.mix;
  const pick = (u: number): Species => ((u *= mix.pine + mix.zelkova + mix.ginkgo) < mix.pine ? 'pine' : u < mix.pine + mix.zelkova ? 'zelkova' : 'ginkgo');
  const trees: Tree[] = [];
  const plant = (x: number, z: number, species: Species, size: number, gap = 3.2) => {
    const [a, r] = toPolar(x, z);
    const u = [rt(), rt(), rt()];
    if (hillAt(x, z) > 3 || r < clearRadius(preset, a) + 9 || roadGap(x, z) < -1.2) return;
    if (landmarks.some((l) => l.mark.kind !== 'park' && Math.hypot(l.x - x, l.z - z) < Math.max(l.mark.size[0], l.mark.size[1]) / 2 + 4)) return;
    if (nearby(x, z).some((b) => boxGap(b, x, z) < gap)) return;
    trees.push({ x, y: height(x, z) - 0.15, z, yaw: u[0] * 6.28, h: size * (0.86 + u[1] * 0.28), species, tone: u[2], near: false });
  };
  // 광장: 구장을 두른 두 줄 (45도마다 출입 동선은 비움)
  for (const [k, R] of [plaza + 13, plaza + 23].entries()) {
    const n = Math.round((2 * Math.PI * R) / 11);
    for (let i = 0; i < n; i++) {
      const a = ((i + k * 0.5) / n) * 360;
      if (Math.abs(((a + 22.5) % 45) - 22.5) * RAD * R < 11) continue;
      const [x, z] = polar(a, R);
      if (roadGap(x, z) > 3) plant(x, z, 'zelkova', 8);
    }
  }
  // 큰길 가로수: 길마다 한 수종, 10m 간격
  for (const r of roads) {
    if (r.kind === 'rail' || r.kind === 'highway' || r.kind === 'river') continue;
    const sp: Species = rt() < mix.ginkgo / (mix.ginkgo + mix.zelkova) + 0.1 ? 'ginkgo' : 'zelkova';
    let left = 0;
    for (let i = 1; i < r.pts.length; i++) {
      const [x0, , z0] = r.pts[i - 1];
      const [x1, , z1] = r.pts[i];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const nx = -(z1 - z0) / len;
      const nz = (x1 - x0) / len;
      for (; left < len; left += 10) for (const side of [-1, 1]) plant(x0 + ((x1 - x0) * left) / len + nx * side * (r.width / 2 + 3.6), z0 + ((z1 - z0) * left) / len + nz * side * (r.width / 2 + 3.6), sp, 7.5, 1.6);
      left -= len;
    }
  }
  // 칸 가장자리: 아파트 단지는 둘레와 동 사이, 도심은 길가에 드문드문
  for (const p of pads) {
    if (p.kind === 'low') continue;
    const step = p.kind === 'apt' ? 11 : 16;
    const inset = p.kind === 'apt' ? 4 : 0.4;
    const at = (u: number, v: number): [number, number] => [p.x + ux[0] * u + vx[0] * v, p.z + ux[1] * u + vx[1] * v];
    for (let u = -p.w / 2 + 5; u <= p.w / 2 - 4; u += step) for (const v of p.kind === 'apt' ? [-p.d / 2 + inset, -4, p.d / 2 - inset] : [-p.d / 2 + inset, p.d / 2 - inset]) plant(...at(u, v), p.kind === 'apt' ? pick(rt()) : 'ginkgo', p.kind === 'apt' ? 8 : 6, p.kind === 'apt' ? 3.2 : 0.3);
    if (p.kind === 'apt') for (let v = -p.d / 2 + 15; v < p.d / 2 - 12; v += step) for (const u of [-p.w / 2 + inset, p.w / 2 - inset]) plant(...at(u, v), pick(rt()), 8);
  }
  // 공원: 서로 붙지 않게 흔든 격자
  for (const l of landmarks)
    if (l.mark.kind === 'park')
      for (let u = -l.mark.size[0] / 2; u <= l.mark.size[0] / 2; u += 11)
        for (let v = -l.mark.size[1] / 2; v <= l.mark.size[1] / 2; v += 11) {
          const [ju, jv, k, h] = [(rt() - 0.5) * 6, (rt() - 0.5) * 6, rt(), rt()];
          if (k < 0.72) plant(l.x + u + ju, l.z + v + jv, pick(rt()), 8 + h * 4);
        }
  // 가까운 나무부터 남김 → 간격은 그대로 두고 먼 곳부터 줄어듦
  trees.sort((p, q) => Math.hypot(p.x, p.z - CZ) - Math.hypot(q.x, q.z - CZ));
  trees.length = Math.min(trees.length, preset.trees.count, lim.trees);
  // 구장에서 가까운 나무만 가지·잎이 있는 모델, 나머지는 그림판
  const byDist = [...trees].sort((p, q) => Math.hypot(p.x, p.z - CZ) - Math.hypot(q.x, q.z - CZ));
  byDist.slice(0, lim.nearTrees).forEach((t) => {
    if (Math.hypot(t.x, t.z - CZ) < 380) t.near = true;
  });

  return {
    streets,
    pads,
    plaza,
    buildings: [...kept, ...roofs].map(({ x, y, z, yaw, w, h, d, kind, seed: s, tone }) => ({ x, y, z, yaw, w, h, d, kind, seed: s, tone })),
    trees,
    roads,
    lamps: thin(lamps, lim.lamps),
    cars: thin(cars, lim.cars),
    piers,
    landmarks,
    height,
    hillAt,
  };
}
