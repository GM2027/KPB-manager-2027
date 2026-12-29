/**
 * 구장별 잔디 설정 (표시 전용 · 경기 결과와 무관)
 *
 * 예초 무늬는 공개된 구장 사진을 보고 정했다. 실제 구장은 시즌마다 무늬를 바꾸므로 "그 구장에서 보이는 대표 무늬"에 가깝게 맞춘 값이다.
 * 사진으로 무늬가 뚜렷하지 않은 구장(잠실·광주·창원)은 구장끼리 겹치지 않게 고른 값이다.
 */
export type MowPattern = 'none' | 'stripe' | 'diagonal' | 'checker' | 'diamond' | 'radial' | 'circular';

export interface MowZone {
  pattern: MowPattern;
  /** 깎은 방향 (도, 0 = 중견수 방향, + = 1루 쪽). 방사형·원형은 쓰지 않음 */
  angleDeg?: number;
  /** 줄 폭: 미터 (방사형은 각도) */
  width: number;
  /** 밝은 줄과 어두운 줄의 명암 차 (0 ~ 0.3) */
  contrast: number;
  /** 굵은 줄·얇은 줄 번갈아 (0 = 같은 폭, 0.6 = 뚜렷한 차이) */
  uneven?: number;
}

export interface GrassPreset {
  outfield: MowZone;
  infield: MowZone;
  /** 없으면 외야와 같음 */
  foul?: MowZone;
  /** 잔디 색 (sRGB) */
  color: string;
  infieldColor: string;
  /** 인조잔디 */
  turf?: boolean;
  dirt: string;
  track: string;
  /** 밀도: 1 = 보통, 클수록 결이 촘촘함 */
  density?: number;
}

export const GRASS_PRESETS: Record<string, GrassPreset> = {
  // 잠실: 중견수 방향 가는 줄, 붉은 트랙
  jamsil_lg: {
    outfield: { pattern: 'stripe', width: 3.6, contrast: 0.15 },
    infield: { pattern: 'diagonal', angleDeg: 45, width: 3.0, contrast: 0.1 },
    color: '#5b7b3c',
    infieldColor: '#62833f',
    dirt: '#a57550',
    track: '#9a5233',
  },
  // 고척: 무늬 없는 인조잔디
  kiwoom: {
    outfield: { pattern: 'none', width: 5, contrast: 0 },
    infield: { pattern: 'none', width: 5, contrast: 0 },
    color: '#4d7a45',
    infieldColor: '#4d7a45',
    turf: true,
    dirt: '#96603f',
    track: '#7c2f49',
    density: 1.25,
  },
  // 대전: 넓은 격자
  hanwha: {
    outfield: { pattern: 'checker', angleDeg: 0, width: 6.2, contrast: 0.17 },
    infield: { pattern: 'checker', angleDeg: 0, width: 4.2, contrast: 0.12 },
    color: '#5f8142',
    infieldColor: '#678947',
    dirt: '#a87a57',
    track: '#7d4a38',
  },
  // 대구: 홈에서 외야로 퍼지는 넓은 방사형
  samsung: {
    outfield: { pattern: 'radial', width: 5.6, contrast: 0.2 },
    infield: { pattern: 'stripe', width: 4.5, contrast: 0.12 },
    color: '#54763a',
    infieldColor: '#5c7e3f',
    dirt: '#b28560',
    track: '#7f5140',
  },
  // 사직: 파울 지역까지 한 방향 세로줄
  lotte: {
    outfield: { pattern: 'stripe', width: 4.5, contrast: 0.19 },
    infield: { pattern: 'stripe', width: 4.5, contrast: 0.15 },
    color: '#5f8540',
    infieldColor: '#668b45',
    dirt: '#8f5237',
    track: '#8a5239',
  },
  // 광주: 한 방향 대각선
  kia: {
    outfield: { pattern: 'diagonal', angleDeg: -38, width: 5.2, contrast: 0.15 },
    infield: { pattern: 'diagonal', angleDeg: 45, width: 3.6, contrast: 0.12 },
    color: '#5d8040',
    infieldColor: '#648744',
    dirt: '#a27e66',
    track: '#86583f',
  },
  // 인천: 2루 앞을 중심으로 한 동심원
  ssg_landers: {
    outfield: { pattern: 'circular', width: 5.4, contrast: 0.17 },
    infield: { pattern: 'stripe', width: 3.6, contrast: 0.1 },
    color: '#5e7d3d',
    infieldColor: '#587739',
    dirt: '#8f624a',
    track: '#89563f',
  },
  // 수원: 굵은 줄과 얇은 줄 번갈아
  kt: {
    outfield: { pattern: 'stripe', angleDeg: 90, width: 4.4, contrast: 0.16, uneven: 0.55 },
    infield: { pattern: 'diagonal', angleDeg: 45, width: 3.4, contrast: 0.12 },
    color: '#587a3b',
    infieldColor: '#5f8240',
    dirt: '#97674a',
    track: '#96392b',
  },
  // 창원: 다이아몬드
  nc: {
    outfield: { pattern: 'diamond', width: 5.4, contrast: 0.17 },
    infield: { pattern: 'diamond', width: 3.8, contrast: 0.12 },
    color: '#5c7f41',
    infieldColor: '#638646',
    dirt: '#ad7a50',
    track: '#7b4937',
  },
};
// 잠실을 함께 쓰는 두 팀은 잔디 색·트랙은 같고 깎는 방향만 다름
GRASS_PRESETS.jamsil_doosan = {
  ...GRASS_PRESETS.jamsil_lg,
  outfield: { pattern: 'stripe', angleDeg: 90, width: 3.6, contrast: 0.14 },
};

/** 전용 설정이 없는 구장(대체 구장·직접 만든 구장·2군)이 고르는 무늬 */
const SPARE: GrassPreset[] = [GRASS_PRESETS.kia, GRASS_PRESETS.hanwha, GRASS_PRESETS.lotte, GRASS_PRESETS.nc, GRASS_PRESETS.samsung];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 구장 ID(없으면 구장 이름)로 잔디 설정을 고름 — 같은 구장은 항상 같은 무늬 */
export function grassPresetFor(shellKey: string | null, stadiumName: string, isDome: boolean): GrassPreset {
  // 잠실은 시즌에 따라 ID 만 jamsil_alt_* 로 바뀌고 구장은 같음
  const own = shellKey ? GRASS_PRESETS[shellKey.replace('jamsil_alt_', 'jamsil_')] : undefined;
  if (own) return own;
  if (isDome) return GRASS_PRESETS.kiwoom;
  return SPARE[hash(stadiumName) % SPARE.length];
}

const TYPE: Record<MowPattern, number> = { none: 0, stripe: 1, diagonal: 1, checker: 2, diamond: 2, radial: 3, circular: 4 };

/** 셰이더 값: [무늬 번호, 방향(rad), 폭(m 또는 rad), 명암] 과 굵기 차이 */
export function mowUniform(z: MowZone): { a: [number, number, number, number]; uneven: number } {
  const rad = Math.PI / 180;
  const angle = (z.angleDeg ?? 0) + (z.pattern === 'diamond' ? 45 : 0);
  return { a: [TYPE[z.pattern], angle * rad, z.pattern === 'radial' ? z.width * rad : z.width, z.contrast], uneven: z.uneven ?? 0 };
}
