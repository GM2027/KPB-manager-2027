/**
 * 구장별 외부 경관 설정 (표시 전용)
 *
 * 각도: 0 = 중견수 쪽, 시계 방향 양수(90 = 1루 쪽), 거리: 그라운드 가운데(홈에서 40m)부터 m.
 * 잠실·사직·광주·인천: 공개 위성 사진(아리랑 2·3호)에서 외야 방향과 주변 시설의 방향·거리를 읽어 옮긴 배치.
 * 나머지 구장: 알려진 주변 시설과 산세로 구성한 것으로, 실제 지도의 방위와 똑같지는 않다.
 */
import { hashSeed } from './noise';

export type ZoneKind = 'apt' | 'downtown' | 'mixed' | 'low';
export interface Zone {
  kind: ZoneKind;
  from: number;
  to: number;
  r0: number;
  r1: number;
  /** 0~1 빈터 없이 들어찬 정도 */
  density: number;
  /** 건물 높이 범위 (m) */
  h: [number, number];
}
export interface Hill {
  from: number;
  to: number;
  /** 산자락이 시작되는 거리와 가장 높은 곳까지 거리 */
  r0: number;
  r1: number;
  height: number;
}
export type LandmarkKind = 'bowl' | 'hall' | 'spire' | 'park';
export interface Landmark {
  kind: LandmarkKind;
  a: number;
  r: number;
  /** 가로·세로·높이 (m) */
  size: [number, number, number];
}
export type RoadKind = 'road' | 'highway' | 'rail' | 'path' | 'river';
export interface Road {
  kind: RoadKind;
  width: number;
  /** 베지어 곡선 조절점 4개: [각도, 거리] */
  p: [[number, number], [number, number], [number, number], [number, number]];
}
export type Species = 'pine' | 'zelkova' | 'ginkgo';
export interface ExteriorPreset {
  /** 구장 둘레 땅 높이 (그라운드보다 높은 단 위에 지어진 구장) */
  base?: number;
  /** 시가지 길의 방향 (도). 아파트는 이 방향을 보고 나란히 섬 */
  grid: number;
  zones: Zone[];
  hills: Hill[];
  landmarks: Landmark[];
  roads: Road[];
  trees: { count: number; mix: Record<Species, number> };
  /** 15도 간격 24칸: 구장 모델이 차지하는 거리 (이 안에는 아무것도 놓지 않음) */
  clear: number[];
}

/** 구장 둘레를 같은 거리로 휘어 지나가는 도로 (원호에 맞춘 베지어, bend 만큼 가운데가 바깥으로) */
const sweep = (from: number, to: number, r: number, bend: number, kind: RoadKind = 'road', width = 20): Road => {
  const k = (4 / 3) * Math.tan((((to - from) / 4) * Math.PI) / 180);
  const off = (Math.atan(k) * 180) / Math.PI;
  const c = r * Math.hypot(1, k) + bend * 1.33;
  return { kind, width, p: [[from, r], [from + off, c], [to - off, c], [to, r]] };
};
/** a 방향으로 dist 만큼 떨어져 가로질러 곧게 지나가는 길 (좌우 길이 left·right) */
const line = (a: number, dist: number, left: number, right: number, kind: RoadKind = 'road', width = 22): Road => {
  const at = (s: number): [number, number] => [a + (Math.atan2(s, dist) * 180) / Math.PI, Math.hypot(s, dist)];
  const L = left + right;
  return { kind, width, p: [at(-left), at(-left + L / 3), at(-left + (L * 2) / 3), at(right)] };
};
/** 도심 바깥으로 뻗어 나가는 도로 */
const spoke = (a: number, r0: number, r1: number, curve: number, kind: RoadKind = 'road', width = 16): Road => ({
  kind,
  width,
  p: [
    [a, r0],
    [a, r0 + (r1 - r0) * 0.35],
    [a + curve * 0.6, r0 + (r1 - r0) * 0.65],
    [a + curve, r1],
  ],
});

export const EXTERIOR_PRESETS: Record<string, ExteriorPreset> = {
  // 고층 아파트 단지 · 서울 도심 · 종합운동장
  jamsil: {
    // 외야 = 남서쪽. 앞은 올림픽로 건너 나란한 아파트 단지, 오른쪽은 탄천 너머 강남 도심, 뒤는 주경기장·체육관과 한강
    grid: -30,
    zones: [
      { kind: 'apt', from: -78, to: 12, r0: 185, r1: 900, density: 0.97, h: [34, 60] },
      { kind: 'mixed', from: 12, to: 42, r0: 400, r1: 900, density: 0.9, h: [12, 46] },
      { kind: 'downtown', from: 42, to: 112, r0: 360, r1: 900, density: 0.92, h: [30, 165] },
      { kind: 'low', from: -112, to: -78, r0: 400, r1: 760, density: 0.92, h: [8, 18] },
      { kind: 'apt', from: -142, to: -112, r0: 640, r1: 950, density: 0.95, h: [78, 100] },
    ],
    hills: [{ from: -62, to: 24, r0: 930, r1: 1150, height: 85 }],
    landmarks: [
      { kind: 'bowl', a: 175, r: 400, size: [290, 245, 40] },
      { kind: 'hall', a: -103, r: 300, size: [100, 100, 26] },
      { kind: 'hall', a: -157, r: 540, size: [125, 125, 32] },
      { kind: 'hall', a: -140, r: 430, size: [120, 78, 22] },
      { kind: 'park', a: -124, r: 260, size: [90, 120, 0] },
      { kind: 'spire', a: -113, r: 1050, size: [62, 62, 300] },
    ],
    roads: [line(-30, 153, 900, 560, 'road', 32), line(-120, 560, 420, 900, 'road', 28), line(60, 285, 900, 900, 'river', 62), line(60, 226, 900, 620, 'highway', 18), line(60, 345, 900, 900, 'road', 20), line(150, 790, 900, 900, 'river', 330)],
    trees: { count: 3200, mix: { pine: 0.12, zelkova: 0.6, ginkgo: 0.28 } },
    clear: [91, 97, 89, 88, 85, 91, 84, 63, 82, 85, 88, 90, 89, 87, 82, 81, 66, 96, 90, 91, 92, 98, 97, 91],
  },
  // 밀집된 도심 · 철도 · 도로 (돔이라 경기 중에는 거의 보이지 않음)
  kiwoom: {
    grid: 0,
    zones: [
      { kind: 'mixed', from: -80, to: 80, r0: 150, r1: 620, density: 0.95, h: [12, 58] },
      { kind: 'downtown', from: 80, to: 170, r0: 160, r1: 600, density: 0.9, h: [25, 110] },
      { kind: 'apt', from: 170, to: 280, r0: 160, r1: 620, density: 0.95, h: [42, 66] },
    ],
    hills: [{ from: -60, to: 0, r0: 700, r1: 950, height: 60 }],
    landmarks: [],
    roads: [line(0, 160, 800, 800, 'road', 28), line(0, 205, 900, 900, 'rail', 16), line(90, 160, 700, 800, 'road', 24), line(180, 160, 800, 800, 'highway', 18)],
    trees: { count: 1600, mix: { pine: 0.1, zelkova: 0.45, ginkgo: 0.45 } },
    clear: [107, 106, 105, 104, 88, 77, 74, 79, 79, 87, 92, 93, 93, 92, 88, 81, 80, 82, 79, 86, 102, 105, 106, 106],
  },
  // 도심 건물 · 공원 · 체육시설 · 외야 너머 산 능선
  hanwha: {
    grid: 8,
    zones: [
      // 왼쪽 너머 아파트 단지, 가운데는 낮은 동네와 보문산 쪽 산
      { kind: 'mixed', from: -88, to: -10, r0: 220, r1: 370, density: 0.92, h: [8, 22] },
      { kind: 'apt', from: -84, to: -26, r0: 390, r1: 700, density: 0.95, h: [48, 74] },
      { kind: 'low', from: -10, to: 48, r0: 230, r1: 640, density: 0.92, h: [7, 15] },
      { kind: 'mixed', from: 48, to: 140, r0: 220, r1: 640, density: 0.9, h: [9, 44] },
      { kind: 'apt', from: 160, to: 272, r0: 230, r1: 620, density: 0.92, h: [40, 66] },
    ],
    hills: [
      { from: -14, to: 26, r0: 620, r1: 1040, height: 205 },
      { from: 30, to: 74, r0: 760, r1: 1100, height: 70 },
      { from: 110, to: 190, r0: 470, r1: 850, height: 130 },
    ],
    landmarks: [
      { kind: 'bowl', a: -52, r: 330, size: [170, 130, 20] },
      { kind: 'hall', a: 52, r: 300, size: [80, 66, 20] },
      { kind: 'park', a: 14, r: 265, size: [120, 56, 0] },
    ],
    roads: [line(8, 219, 700, 700, 'road', 24), line(98, 219, 700, 700, 'road', 22), line(-82, 219, 700, 700, 'road', 20), line(188, 218, 600, 600, 'road', 20)],
    trees: { count: 2600, mix: { pine: 0.2, zelkova: 0.55, ginkgo: 0.25 } },
    clear: [118, 118, 118, 112, 117, 121, 119, 109, 98, 91, 97, 101, 101, 100, 95, 91, 98, 107, 121, 124, 122, 122, 122, 118],
  },
  // 산지 · 녹지 · 도시 외곽 아파트
  samsung: {
    grid: -6,
    zones: [
      { kind: 'apt', from: -84, to: -42, r0: 300, r1: 680, density: 0.95, h: [58, 84] },
      { kind: 'low', from: -20, to: 34, r0: 250, r1: 360, density: 0.45, h: [7, 11] },
      { kind: 'apt', from: 62, to: 108, r0: 300, r1: 620, density: 0.92, h: [52, 80] },
      { kind: 'mixed', from: 140, to: 260, r0: 270, r1: 600, density: 0.75, h: [10, 34] },
    ],
    hills: [
      { from: -45, to: 65, r0: 390, r1: 820, height: 190 },
      { from: 100, to: 150, r0: 560, r1: 930, height: 150 },
      { from: -130, to: -80, r0: 700, r1: 1020, height: 120 },
    ],
    landmarks: [{ kind: 'park', a: -30, r: 312, size: [130, 56, 0] }],
    roads: [sweep(-85, 85, 254, 6, 'road', 26), sweep(95, 262, 252, 6, 'road', 20), line(-90, 268, 500, 700, 'road', 24)],
    trees: { count: 3000, mix: { pine: 0.35, zelkova: 0.45, ginkgo: 0.2 } },
    clear: [146, 108, 130, 128, 115, 182, 172, 63, 130, 108, 47, 117, 60, 118, 44, 105, 110, 92, 102, 102, 93, 96, 97, 94],
  },
  // 밀집된 고층 아파트와 산지
  lotte: {
    // 외야 = 남쪽. 앞은 체육관·수영장과 그 너머 고층 아파트, 오른쪽 가까이 산과 주경기장, 왼쪽·뒤는 빽빽한 주택가
    grid: 0,
    base: 4.4,
    zones: [
      { kind: 'apt', from: -46, to: 30, r0: 455, r1: 900, density: 0.97, h: [58, 100] },
      { kind: 'low', from: -165, to: -46, r0: 290, r1: 640, density: 0.96, h: [7, 15] },
      { kind: 'mixed', from: -200, to: -165, r0: 285, r1: 640, density: 0.92, h: [9, 30] },
      { kind: 'apt', from: 112, to: 160, r0: 440, r1: 900, density: 0.97, h: [42, 62] },
      { kind: 'apt', from: -88, to: -52, r0: 650, r1: 900, density: 0.95, h: [66, 95] },
    ],
    hills: [
      { from: 52, to: 112, r0: 350, r1: 800, height: 150 },
      { from: -70, to: 40, r0: 900, r1: 1150, height: 230 },
    ],
    landmarks: [
      { kind: 'hall', a: 30, r: 362, size: [130, 130, 30] },
      { kind: 'hall', a: -31, r: 362, size: [140, 110, 24] },
      { kind: 'bowl', a: 42, r: 700, size: [330, 330, 48] },
    ],
    roads: [line(0, 430, 800, 330, 'road', 32), line(-90, 304, 900, 900, 'road', 26), line(180, 304, 800, 800, 'road', 26), line(90, 302, 330, 700, 'road', 20)],
    trees: { count: 2800, mix: { pine: 0.25, zelkova: 0.5, ginkgo: 0.25 } },
    clear: [114, 161, 124, 111, 236, 109, 107, 115, 193, 251, 245, 137, 136, 130, 202, 236, 189, 108, 109, 158, 168, 219, 114, 114],
  },
  // 도심 건물과 아파트 · 체육시설 · 멀리 큰 산
  kia: {
    // 외야 = 북동쪽. 앞은 큰길 건너 낮은 주택가와 드문 아파트, 뒤는 광주천과 아파트·공장, 멀리 오른쪽에 무등산
    grid: -12,
    zones: [
      { kind: 'low', from: -92, to: 74, r0: 215, r1: 480, density: 0.96, h: [7, 15] },
      { kind: 'mixed', from: -92, to: -6, r0: 480, r1: 860, density: 0.92, h: [9, 44] },
      { kind: 'apt', from: -6, to: 40, r0: 480, r1: 820, density: 0.9, h: [42, 66] },
      { kind: 'mixed', from: 40, to: 84, r0: 480, r1: 860, density: 0.9, h: [10, 40] },
      { kind: 'apt', from: 128, to: 172, r0: 235, r1: 420, density: 0.97, h: [52, 74] },
      { kind: 'low', from: 84, to: 128, r0: 260, r1: 560, density: 0.8, h: [8, 13] },
      { kind: 'low', from: 200, to: 268, r0: 400, r1: 700, density: 0.92, h: [7, 15] },
    ],
    hills: [{ from: 12, to: 112, r0: 860, r1: 1150, height: 260 }],
    landmarks: [
      { kind: 'bowl', a: -107, r: 262, size: [135, 125, 12] },
      { kind: 'park', a: -14, r: 580, size: [130, 110, 0] },
    ],
    roads: [line(-12, 260, 800, 800, 'road', 28), line(78, 258, 700, 700, 'road', 22), line(210, 330, 800, 800, 'river', 46), line(210, 288, 800, 700, 'road', 18), line(168, 256, 300, 360, 'road', 18)],
    trees: { count: 2400, mix: { pine: 0.15, zelkova: 0.55, ginkgo: 0.3 } },
    clear: [101, 100, 107, 97, 95, 94, 91, 82, 78, 78, 83, 86, 86, 83, 77, 78, 81, 90, 97, 98, 99, 111, 101, 101],
  },
  // 가까운 산(문학산) · 녹지 · 종합경기장
  ssg_landers: {
    // 외야 = 남쪽. 앞은 고속도로 너머 문학산, 오른쪽 바로 옆이 주경기장, 왼쪽은 트인 들판, 뒤쪽은 아파트와 주택가
    grid: -3,
    zones: [
      { kind: 'low', from: -78, to: -28, r0: 420, r1: 720, density: 0.4, h: [6, 9] },
      { kind: 'apt', from: -172, to: -122, r0: 330, r1: 820, density: 0.97, h: [40, 58] },
      { kind: 'low', from: -204, to: -172, r0: 330, r1: 640, density: 0.95, h: [7, 15] },
      { kind: 'mixed', from: 88, to: 124, r0: 480, r1: 800, density: 0.9, h: [9, 28] },
    ],
    hills: [
      { from: -22, to: 86, r0: 440, r1: 800, height: 185 },
      { from: 112, to: 168, r0: 470, r1: 780, height: 95 },
    ],
    landmarks: [
      { kind: 'bowl', a: 54, r: 330, size: [240, 236, 48] },
      { kind: 'park', a: -14, r: 316, size: [150, 90, 0] },
      { kind: 'park', a: -60, r: 330, size: [120, 90, 0] },
    ],
    roads: [line(-3, 385, 900, 330, 'highway', 26), line(-93, 280, 900, 900, 'road', 28), line(177, 280, 800, 800, 'road', 28)],
    trees: { count: 2800, mix: { pine: 0.3, zelkova: 0.55, ginkgo: 0.15 } },
    clear: [104, 103, 116, 115, 81, 103, 118, 118, 81, 118, 105, 107, 120, 120, 100, 117, 96, 118, 104, 82, 103, 116, 117, 104],
  },
  // 아파트 · 상업 건물 · 종합운동장
  kt: {
    grid: 12,
    zones: [
      { kind: 'apt', from: -88, to: -22, r0: 250, r1: 680, density: 0.95, h: [40, 66] },
      { kind: 'mixed', from: -22, to: 52, r0: 225, r1: 640, density: 0.95, h: [10, 46] },
      { kind: 'apt', from: 52, to: 130, r0: 280, r1: 680, density: 0.93, h: [44, 78] },
      { kind: 'low', from: 130, to: 272, r0: 230, r1: 560, density: 0.92, h: [7, 16] },
    ],
    hills: [{ from: -100, to: -20, r0: 760, r1: 1060, height: 140 }],
    landmarks: [
      { kind: 'bowl', a: 82, r: 310, size: [210, 160, 24] },
      { kind: 'hall', a: -34, r: 290, size: [90, 70, 24] },
    ],
    roads: [line(12, 232, 800, 800, 'road', 30), line(-78, 228, 700, 800, 'road', 22), line(192, 227, 700, 700, 'road', 20)],
    trees: { count: 2400, mix: { pine: 0.15, zelkova: 0.55, ginkgo: 0.3 } },
    clear: [101, 100, 112, 103, 100, 100, 85, 97, 60, 110, 118, 120, 121, 118, 114, 60, 100, 110, 101, 95, 98, 107, 100, 100],
  },
  // 산지 · 도심 스카이라인 · 아파트
  nc: {
    grid: -5,
    zones: [
      { kind: 'downtown', from: -88, to: -20, r0: 240, r1: 620, density: 0.92, h: [18, 92] },
      { kind: 'apt', from: -20, to: 46, r0: 245, r1: 600, density: 0.93, h: [44, 78] },
      { kind: 'mixed', from: 46, to: 140, r0: 240, r1: 600, density: 0.92, h: [9, 38] },
      { kind: 'apt', from: 160, to: 270, r0: 240, r1: 560, density: 0.92, h: [40, 64] },
    ],
    hills: [
      { from: -55, to: 50, r0: 620, r1: 1020, height: 225 },
      { from: 70, to: 130, r0: 600, r1: 950, height: 140 },
    ],
    landmarks: [
      { kind: 'bowl', a: 86, r: 320, size: [190, 150, 24] },
      { kind: 'hall', a: -96, r: 275, size: [84, 84, 22] },
    ],
    roads: [line(-5, 244, 800, 800, 'road', 28), line(-95, 242, 500, 800, 'road', 24), line(175, 240, 700, 700, 'road', 20)],
    trees: { count: 2600, mix: { pine: 0.25, zelkova: 0.5, ginkgo: 0.25 } },
    clear: [179, 105, 100, 135, 106, 99, 190, 136, 137, 45, 104, 183, 108, 105, 124, 97, 116, 111, 172, 87, 78, 97, 90, 108],
  },
};

/** 전용 설정이 없는 구장: 어느 구장과도 겹치지 않게 넉넉히 비우고 평범한 도시를 둠 */
function generic(name: string): ExteriorPreset {
  const h = hashSeed(name);
  const hill = -60 + (h % 80);
  return {
    grid: (h % 40) - 20,
    zones: [
      { kind: 'mixed', from: -90, to: 20, r0: 330, r1: 600, density: 0.6, h: [12, 50] },
      { kind: 'apt', from: 20, to: 100, r0: 340, r1: 600, density: 0.6, h: [40, 76] },
      { kind: 'mixed', from: 100, to: 260, r0: 330, r1: 560, density: 0.5, h: [12, 40] },
    ],
    hills: [{ from: hill, to: hill + 80, r0: 600, r1: 950, height: 100 + (h % 90) }],
    landmarks: [],
    roads: [sweep(-80, 80, 312, 6), spoke((h % 50) - 25, 316, 800, 10), sweep(110, 250, 312, 6)],
    trees: { count: 1800, mix: { pine: 0.25, zelkova: 0.5, ginkgo: 0.25 } },
    clear: Array(24).fill(260),
  };
}

/** 구장 ID → 외부 경관 (잠실은 새 구장 공사 기간의 대체 구장도 같은 동네) */
export function exteriorPresetFor(shellKey: string | null, stadiumName: string): { id: string; preset: ExteriorPreset } {
  const id = shellKey ? (shellKey.startsWith('jamsil') ? 'jamsil' : shellKey) : '';
  const p = EXTERIOR_PRESETS[id];
  return p ? { id, preset: p } : { id: `etc:${stadiumName}`, preset: generic(stadiumName) };
}
