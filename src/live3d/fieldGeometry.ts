/**
 * 3D 중계 — 야구장 좌표계 (미터 단위, 렌더링 전용 · 경기 로직과 무관)
 *
 * - 홈플레이트 꼭짓점 = 원점 (0, 0, 0), Y축 = 위
 * - 중견수 방향 = -Z, 1루(우측) 방향 = +X
 * - spray 각도: -45(좌측 파울라인) ~ 0(중앙) ~ +45(우측 파울라인) — 엔진 LiveBattedBall.sprayDeg 와 동일
 */

export type Vec3 = [number, number, number];

export const BASE_DISTANCE_M = 27.43;
export const MOUND_DISTANCE_M = 18.44;
export const MOUND_HEIGHT_M = 0.25;

export interface FieldDimensions {
  leftM: number;
  leftCenterM: number;
  centerM: number;
  rightCenterM: number;
  rightM: number;
  fenceHeightM: number;
  /** 담장을 5개 꼭짓점의 직선(비대칭 오각형)으로 잇기 — 실제 구장 모델(대전 한화생명 볼파크)용 */
  polygon?: boolean;
  /** 경고 트랙 색 덧칠 (예: KT 위즈 파크 붉은 트랙) — 표시 전용 */
  trackTint?: string;
  /**
   * 잔디 깎기 무늬 — 표시 전용. 기본 = 페어 지역 중견수 방향 줄 · 파울 지역 파울라인과 나란한 줄
   * 'straight' = 파울 지역까지 경기장 전체가 중견수 방향 한 줄무늬 (사직야구장) · 줄 폭·명암은 grassStripeM·grassContrast
   */
  grassPattern?: 'straight';
  grassStripeM?: number;
  /** 진한 줄을 더 어둡게 (0~1) */
  grassContrast?: number;
  /** 잔디 전체를 밝은 연두빛으로 살짝 밝게 (0~1) */
  grassLift?: number;
  /**
   * 3D 구장 모델에서 직접 잰 담장 안쪽 면까지 거리 (spray -44° ~ +44°, 4° 간격 23개).
   * 있으면 담장 거리 계산은 5점 보간 대신 이 값을 쓴다 → 외야수·공이 모델 담장을 뚫지 않고, 경고 트랙도 담장 앞에 놓임. 표시 전용.
   */
  wallM?: readonly number[];
  /** 우측 일부만 높은 담장: 이 각도부터 우측 폴까지 (표시 전용) */
  highWall?: { fromDeg: number; heightM: number };
  /** 파울 지역 관중석 앞까지 이어지는 흙 트랙 (대전) — 표시 전용 */
  foulTrack?: boolean;
  /** 홈플레이트 주변 흙 원 반경 (기본 3.96m) — 표시 전용 */
  homeDirtRadiusM?: number;
}

/**
 * 대전 새 야구장 공개 제원 (좌 99 · 좌중 115 · 중 122 · 우중 112 · 우 95m, 비대칭 오각형 · 담장 2.4m · 우측 유리벽 8m)
 * 3D 중계 표시 전용 — 경기 결과 계산(엔진)에는 쓰지 않는다. 구장 모델(scene/daejeonPark.ts)이 같은 값으로 지어진다.
 */
export const HANWHA_BALLPARK_DIMENSIONS: FieldDimensions = {
  leftM: 99,
  leftCenterM: 115,
  centerM: 122,
  rightCenterM: 112,
  rightM: 95,
  fenceHeightM: 2.4,
  polygon: true,
  wallM: [99.3, 100.8, 102.9, 105.6, 109, 113.2, 114.9, 115.1, 115.9, 117.3, 119.3, 122, 118.7, 116.1, 114.2, 112.9, 112.2, 110.1, 105.7, 102.2, 99.3, 97, 95.3],
  highWall: { fromDeg: 25, heightM: 8 },
  foulTrack: true,
};

/**
 * 대구 삼성 라이온즈 파크 (팔각형 구장 · 직선 담장) — 3D 구장 모델(blender/samsung_lions_park)과 같은 규격.
 * 좌우 99.5m · 중앙 122.5m · 담장 3.2m 는 공식 수치, 좌우중간 107m 는 추정치.
 */
export const SAMSUNG_LIONS_PARK_DIMENSIONS: FieldDimensions = {
  wallM: [101.9, 101.7, 101.7, 102, 102.7, 104.1, 105.7, 108.2, 111.7, 114.4, 113.6, 113.3, 113.3, 113.7, 112.5, 108.6, 105.8, 103.5, 102, 100.8, 100.2, 100.1, 100.1],
  leftM: 99.5,
  leftCenterM: 107,
  centerM: 122.5,
  rightCenterM: 107,
  rightM: 99.5,
  fenceHeightM: 3.2,
  polygon: true,
};

/**
 * 수원 소서러스 스타디움(Suwon Baseball Stadium 원본 OBJ 실측 규격 · 좌 98.5 · 좌중 114.5 · 중앙 119.5 · 우중 110.5 · 우 91.5 · 담장 2.44m) — 표시 전용
 */
export const KT_WIZ_PARK_DIMENSIONS: FieldDimensions = {
  wallM: [98.9, 101.7, 105, 107.8, 110.9, 113, 115.3, 116.7, 118.1, 118.9, 119.3, 119.1, 118.3, 117.2, 115.6, 113.7, 111.3, 108.7, 105.5, 102.2, 98.8, 95.1, 91.8],
  leftM: 98.5,
  leftCenterM: 114.5,
  centerM: 119.5,
  rightCenterM: 110.5,
  rightM: 91.5,
  fenceHeightM: 2.44,
  trackTint: 'rgba(190,38,28,0.5)',
  homeDirtRadiusM: 5.2,
};

/**
 * 광주 팬서스 스타디움(광주-기아 챔피언스 필드 원본 OBJ 실측 규격 · 좌 98.5 · 좌중 111 · 중앙 115 · 우중 109.5 · 우 96.7 · 담장 2.74m) — 표시 전용
 */
export const KIA_CHAMPIONS_FIELD_DIMENSIONS: FieldDimensions = {
  wallM: [99.3, 101.2, 103.8, 105.8, 108.2, 109.8, 111.3, 112.5, 113.5, 114.3, 114.5, 114.5, 114.3, 113.5, 112.7, 111.2, 110, 108.1, 106.4, 103.6, 101.4, 98.9, 96.4],
  leftM: 98.5,
  leftCenterM: 111,
  centerM: 115,
  rightCenterM: 109.5,
  rightM: 96.7,
  fenceHeightM: 2.74,
};

/**
 * 서울 잠실야구장(서울 듀오스·그리즐리스 원본 OBJ 실측 규격 · 좌 99.8 · 좌중 111.8 · 중앙 116.8 · 우중 107.2 · 우 93.2 · 담장 2.44m) — 표시 전용
 */
export const JAMSIL_DIMENSIONS: FieldDimensions = {
  wallM: [100.2, 101.7, 104.6, 107.4, 109.7, 111.5, 113.4, 114.7, 115.6, 116.4, 116.7, 116.3, 115.7, 114.6, 113.6, 111.5, 109.9, 107.4, 104.8, 101.8, 99.1, 95.5, 93.5],
  leftM: 99.8,
  leftCenterM: 111.8,
  centerM: 116.8,
  rightCenterM: 107.2,
  rightM: 93.2,
  fenceHeightM: 2.44,
};

/**
 * 잠실 대체 구장 (잠실 올림픽주경기장 리모델링, 2027~2031 LG·두산 홈) — blender/jamsil_stadium (jamsil_alt_2027) 과 같은 규격. 표시 전용.
 * 좌우 95m · 중앙 124m 는 보도 수치, 좌우중간 114m · 담장 4.5m 는 추정치 (jamsil_alt_2027_config.json 에 기록)
 */
export const JAMSIL_ALT_2027_DIMENSIONS: FieldDimensions = {
  leftM: 95,
  leftCenterM: 114,
  centerM: 124,
  rightCenterM: 114,
  rightM: 95,
  fenceHeightM: 4.5,
};

/**
 * 인천 익스플로러스 스타디움(Munhak Baseball Stadium 원본 OBJ 실측 규격 · 좌 99.0 · 좌중 111.5 · 중앙 118.0 · 우중 111.0 · 우 98.0 · 담장 2.44m) — 표시 전용
 */
export const SSG_LANDERS_FIELD_DIMENSIONS: FieldDimensions = {
  wallM: [99.4, 101.6, 104.4, 106.8, 109.2, 111.4, 113.1, 114.5, 115.8, 116.6, 117.3, 117.5, 117.1, 116.4, 115.4, 114, 112.5, 110.7, 108.3, 105.9, 103.4, 100.5, 98.3],
  leftM: 99.0,
  leftCenterM: 111.5,
  centerM: 118.0,
  rightCenterM: 111.0,
  rightM: 98.0,
  fenceHeightM: 2.44,
};

/**
 * 부산 사직야구장 — 사용자 제공 OOTP 사직 모델(blender/sajik_ootp)의 담장 위치를 측정한 규격. 표시 전용.
 * 좌 100.6 · 좌중간 114.7 · 중앙 121.0 · 우중간 113.5 · 우 98.9m · 담장 4.3m (모델 측정값 — 2022 리모델링 전 형태)
 */
export const SAJIK_STADIUM_DIMENSIONS: FieldDimensions = {
  wallM: [101, 103.2, 106.8, 109, 111.3, 114.2, 115.6, 117.2, 119.1, 119.5, 120.5, 120.3, 120.3, 119.3, 118.1, 117, 114.7, 113, 110.5, 107.5, 105.5, 102, 99.3],
  leftM: 100.6,
  leftCenterM: 114.7,
  centerM: 121,
  rightCenterM: 113.5,
  rightM: 98.9,
  fenceHeightM: 4.3,
  // 사직 잔디: 파울 지역까지 중견수 방향 한 줄무늬 · 진한/밝은 줄 대비 뚜렷 (실제 사진 기준)
  grassPattern: 'straight',
  grassStripeM: 4.5,
  grassContrast: 0.16,
  grassLift: 0.1, // 사용자 요청: 잔디 조금 밝게
};

/** 대전 호크스 스타디움(한밭야구장 원본 모델 실측 규격 · 좌 99.5 · 좌중 114 · 중앙 119.5 · 우중 113.5 · 우 101 · 담장 3.21m) */
export const HANBAT_STADIUM_DIMENSIONS: FieldDimensions = {
  wallM: [99.3, 100, 102.2, 104.9, 107.8, 110.5, 112.9, 115, 116.8, 118.1, 118.8, 119.2, 118.9, 118, 116.9, 115.4, 113.5, 113, 112, 110.3, 108.1, 105.2, 102],
  leftM: 99.5,
  leftCenterM: 114,
  centerM: 119.5,
  rightCenterM: 113.5,
  rightM: 101,
  fenceHeightM: 3.21,
};

/** 서울 가디언즈 스타디움(고척 스카이돔 원본 모델 실측 규격 · 좌우 99 · 좌우중 116 · 중앙 122.9 · 담장 3.66m) */
export const GOCHEOK_SKYDOME_DIMENSIONS: FieldDimensions = {
  wallM: [98.5, 101.5, 105.6, 108.8, 111.7, 114.2, 116.9, 118.6, 120.4, 121.5, 122.3, 122.7, 122.3, 121.4, 120.4, 118.6, 116.9, 114.1, 111.6, 108.7, 105.5, 101.4, 97.4],
  leftM: 99,
  leftCenterM: 116,
  centerM: 122.9,
  rightCenterM: 116,
  rightM: 99,
  fenceHeightM: 3.66,
};

/** 창원 랩터스 스타디움(Changwon NC Park 원본 OBJ 실측 규격 · 좌 97.8 · 좌중 103.8 · 중앙 119 · 우중 106 · 우 98.4 · 담장 2.44m) — 표시 전용 */
export const CHANGWON_PARK_DIMENSIONS: FieldDimensions = {
  wallM: [97.8, 97.9, 98.4, 99.5, 101.2, 103, 105.6, 109.3, 113.5, 118.2, 119.4, 119, 119, 119.2, 116.5, 112, 108, 105.1, 102.7, 100.7, 99.4, 98.7, 98.4],
  leftM: 97.8,
  leftCenterM: 103.8,
  centerM: 119,
  rightCenterM: 106,
  rightM: 98.4,
  fenceHeightM: 2.44,
};

/** 잠실 돔구장 공사 기간(2027~2031 시즌): LG·두산은 잠실 올림픽주경기장 대체 구장 사용 (보도 기준, 돔 개장 2032 목표) */
export function isJamsilAltParkSeason(season: number | undefined): boolean {
  return typeof season === 'number' && season >= 2027 && season <= 2031;
}

/** 구장 외야 담장 프로필 (stadiumCustomEngine 의 담장 리모델링 규격과 동일한 수치) */
export const FENCE_PROFILE_DIMENSIONS: Record<string, FieldDimensions> = {
  극단투수친화: { leftM: 105, leftCenterM: 118, centerM: 126, rightCenterM: 118, rightM: 105, fenceHeightM: 5.0 },
  투수친화: { leftM: 101, leftCenterM: 115, centerM: 123, rightCenterM: 115, rightM: 101, fenceHeightM: 3.4 },
  표준: { leftM: 99, leftCenterM: 114, centerM: 122, rightCenterM: 114, rightM: 99, fenceHeightM: 3.0 },
  타자친화: { leftM: 97, leftCenterM: 112, centerM: 120, rightCenterM: 112, rightM: 97, fenceHeightM: 2.6 },
  극단타자친화: { leftM: 94, leftCenterM: 108, centerM: 118, rightCenterM: 108, rightM: 94, fenceHeightM: 2.0 },
};

export const DEFAULT_FIELD_DIMENSIONS: FieldDimensions = FENCE_PROFILE_DIMENSIONS['표준'];

export function resolveFieldDimensions(fenceProfile?: string | null, explicit?: Partial<FieldDimensions> | null): FieldDimensions {
  const base = (fenceProfile && FENCE_PROFILE_DIMENSIONS[fenceProfile]) || DEFAULT_FIELD_DIMENSIONS;
  if (!explicit) return base;
  const pick = (v: number | undefined, d: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  return {
    leftM: pick(explicit.leftM, base.leftM, 85, 115),
    leftCenterM: pick(explicit.leftCenterM, base.leftCenterM, 95, 130),
    centerM: pick(explicit.centerM, base.centerM, 105, 135),
    rightCenterM: pick(explicit.rightCenterM, base.rightCenterM, 95, 130),
    rightM: pick(explicit.rightM, base.rightM, 85, 115),
    fenceHeightM: pick(explicit.fenceHeightM, base.fenceHeightM, 1.5, 8),
  };
}

/** spray 각도의 담장까지 거리 (좌·좌중·중·우중·우 5점 보간) */
export function fenceDistanceAt(dims: FieldDimensions, sprayDeg: number): number {
  const d = Math.max(-45, Math.min(45, sprayDeg));
  if (dims.wallM && dims.wallM.length > 1) {
    const w = dims.wallM;
    const u = Math.max(0, Math.min(w.length - 1, (d + 44) / 4));
    const i = Math.min(w.length - 2, Math.floor(u));
    return w[i] + (w[i + 1] - w[i]) * (u - i);
  }
  const pts: [number, number][] = [
    [-45, dims.leftM],
    [-22.5, dims.leftCenterM],
    [0, dims.centerM],
    [22.5, dims.rightCenterM],
    [45, dims.rightM],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a0, v0] = pts[i];
    const [a1, v1] = pts[i + 1];
    if (d >= a0 && d <= a1 && dims.polygon) {
      // 두 꼭짓점을 잇는 직선과 방위각 반직선의 교점
      const r0 = (a0 * Math.PI) / 180;
      const r1 = (a1 * Math.PI) / 180;
      const p0x = Math.sin(r0) * v0, p0y = Math.cos(r0) * v0;
      const ex = Math.sin(r1) * v1 - p0x, ey = Math.cos(r1) * v1 - p0y;
      const rd = (d * Math.PI) / 180;
      const dx = Math.sin(rd), dy = Math.cos(rd);
      const den = dx * ey - dy * ex;
      if (Math.abs(den) > 1e-9) return (p0x * ey - p0y * ex) / den;
    }
    if (d >= a0 && d <= a1) {
      const t = (d - a0) / (a1 - a0);
      // 부드러운 곡선 (smoothstep)
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return dims.centerM;
}

/** spray 각도·거리 → 지면 좌표 */
export function polarToField(sprayDeg: number, distM: number, y = 0): Vec3 {
  const r = (sprayDeg * Math.PI) / 180;
  return [Math.sin(r) * distM, y, -Math.cos(r) * distM];
}

export const HOME_PLATE: Vec3 = [0, 0, 0];
export const FIRST_BASE: Vec3 = polarToField(45, BASE_DISTANCE_M);
export const SECOND_BASE: Vec3 = polarToField(0, BASE_DISTANCE_M * Math.SQRT2);
export const THIRD_BASE: Vec3 = polarToField(-45, BASE_DISTANCE_M);
export const PITCHER_RUBBER: Vec3 = [0, MOUND_HEIGHT_M, -MOUND_DISTANCE_M];

/** 0 = 홈, 1 = 1루, 2 = 2루, 3 = 3루, 4 = 홈(득점) */
export function basePosition(base: number): Vec3 {
  switch (base) {
    case 1:
      return FIRST_BASE;
    case 2:
      return SECOND_BASE;
    case 3:
      return THIRD_BASE;
    default:
      return HOME_PLATE;
  }
}

/** 수비 기본 위치 (spray 각도, 거리) — 2D 중계 화면(FieldView)과 같은 배치 */
const FIELDER_POLAR: Record<string, [number, number]> = {
  P: [0, MOUND_DISTANCE_M - 0.6],
  C: [0, -1.3],
  '1B': [38, 29],
  '2B': [14, 40],
  SS: [-14, 40],
  '3B': [-36, 28],
  LF: [-28, 86],
  CF: [0, 98],
  RF: [28, 86],
};

export type Alignment = 'normal' | 'infield_in' | 'dp_depth';

export function fielderHome(pos: string, alignment: Alignment = 'normal', dims?: FieldDimensions): Vec3 {
  if (pos === 'C') return [0, 0, 1.3];
  if (pos === 'P') return [0, MOUND_HEIGHT_M, -MOUND_DISTANCE_M + 0.6];
  const base = FIELDER_POLAR[pos] ?? [0, 50];
  let [deg, m] = base;
  if (alignment === 'infield_in' && (pos === '1B' || pos === '2B' || pos === 'SS' || pos === '3B')) m *= 0.8;
  if (alignment === 'dp_depth' && (pos === '2B' || pos === 'SS')) {
    deg = deg > 0 ? 9 : -9;
    m = 37;
  }
  if (dims && (pos === 'LF' || pos === 'CF' || pos === 'RF')) {
    // 담장 깊이에 맞춰 외야수 위치 보정
    m = Math.min(m, fenceDistanceAt(dims, deg) - 22);
  }
  return polarToField(deg, m);
}

export function dist2D(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

export function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** 지면 좌표의 spray 각도 (도) */
export function sprayOf(p: Vec3): number {
  return (Math.atan2(p[0], -p[2]) * 180) / Math.PI;
}

/**
 * 경기장 경계(담장·파울 지역 벽)까지 거리 — 방위각 phi(0 = 중견수, ±180 = 백스톱)
 * 페어 지역은 외야 담장, 파울 지역은 파울라인과 평행한 벽(파울 지역 폭 foulWidthM)
 */
export function boundaryRadius(dims: FieldDimensions, phiDeg: number, foulWidthM = 17): number {
  const a = Math.abs(phiDeg);
  if (a <= 45) return fenceDistanceAt(dims, phiDeg);
  const sinTerm = Math.sin(((a - 45) * Math.PI) / 180);
  const wall = sinTerm > 1e-3 ? foulWidthM / sinTerm : Infinity;
  const fenceEdge = fenceDistanceAt(dims, phiDeg > 0 ? 45 : -45);
  return Math.min(fenceEdge, wall);
}
