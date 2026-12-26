import { isUiMotionReduced } from '../utils/uiMotion';
import { resolvePublicAssetUrl } from '../utils/assetUrl';

/**
 * 스프링캠프 시네마틱 공용 모듈
 * - 이미지 에셋 · 위성지도 스타일 지도 투영 · 캠프지 좌표 · 재생 설정(localStorage, 세이브와 분리)
 */

export const SPRING_CAMP_CINE_ASSETS = {
  terminal: '/cinematics/springcamp/terminal-gate.webp',
  runway: '/cinematics/springcamp/runway-takeoff-day.webp',
  clouds: '/cinematics/springcamp/plane-clouds.webp',
  aerial: '/cinematics/springcamp/camp-aerial.webp',
  dugout: '/cinematics/springcamp/dugout-gear.webp',
  stadium: '/cinematics/springcamp/stadium-sunset.webp',
  departuresWalk: '/cinematics/springcamp/departures-walk.webp',
  incheonArrival: '/cinematics/springcamp/incheon-arrival.webp',
  campArizona: '/cinematics/springcamp/camp-arizona.webp',
  campOkinawa: '/cinematics/springcamp/camp-okinawa.webp',
  campMelbourne: '/cinematics/springcamp/camp-melbourne.webp',
  campJeju: '/cinematics/springcamp/camp-jeju.webp',
} as const;

export type SpringCampCineAssetKey = keyof typeof SPRING_CAMP_CINE_ASSETS;

export function cineAsset(key: SpringCampCineAssetKey): string {
  return resolvePublicAssetUrl(SPRING_CAMP_CINE_ASSETS[key]);
}

/** 1차 캠프지별 도착 장면 이미지 (매칭 없는 지역은 공용 항공샷) */
const CAMP_ARRIVAL_ASSET: Record<string, SpringCampCineAssetKey> = {
  '미국 애리조나': 'campArizona',
  '일본 오키나와': 'campOkinawa',
  '호주 멜버른': 'campMelbourne',
  '국내 제주·거제': 'campJeju',
};

export function campArrivalAssetKey(location: string): SpringCampCineAssetKey {
  return CAMP_ARRIVAL_ASSET[location] ?? 'aerial';
}

/**
 * 캠프 화면 진입 시 시네마틱 이미지 사전 로딩
 * - 실제 재생될 이미지만 (선택한 캠프지 도착 사진 1장 + 공용 장면) · 같은 이미지는 1회만 로딩
 */
export function preloadSpringCampCinematicAssets(location?: string | null): void {
  if (typeof window === 'undefined') return;
  const keys: SpringCampCineAssetKey[] = ['departuresWalk', 'runway', 'clouds', 'stadium', 'dugout', 'incheonArrival'];
  if (location) keys.push(campArrivalAssetKey(location));
  for (const k of keys) void loadCineImage(cineAsset(k));
}

const imageLoadCache = new Map<string, Promise<void>>();
/** 이미지 1장 로딩(성공·실패 모두 resolve) — 재생 시작 전 대기용 */
export function loadCineImage(src: string): Promise<void> {
  const cached = imageLoadCache.get(src);
  if (cached) return cached;
  const p = new Promise<void>((resolve) => {
    if (typeof window === 'undefined') return resolve();
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      // 디코딩까지 끝내 첫 프레임 끊김 방지
      if (typeof img.decode === 'function') img.decode().then(() => resolve(), () => resolve());
      else resolve();
    };
    img.onerror = () => {
      imageLoadCache.delete(src);
      resolve();
    };
    img.src = src;
  });
  imageLoadCache.set(src, p);
  return p;
}

// ---------------------------------------------------------------------------
// 재생 설정 (세이브 데이터와 분리된 기기별 설정)
// ---------------------------------------------------------------------------
export interface SpringCampCinematicSettings {
  enabled: boolean;
  /** 저사양(간소화) 모드: 카메라 이동·패럴랙스·블러 효과 제거 */
  lite: boolean;
}

const SETTINGS_KEY = 'kbo-gm-springcamp-cinematic-settings';
const PLAYED_KEY = 'kbo-gm-springcamp-cinematic-played';

export function loadSpringCampCinematicSettings(): SpringCampCinematicSettings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SETTINGS_KEY) : null;
    const parsed = raw ? (JSON.parse(raw) as Partial<SpringCampCinematicSettings>) : {};
    return { enabled: parsed.enabled !== false, lite: parsed.lite === true };
  } catch {
    return { enabled: true, lite: false };
  }
}

export function saveSpringCampCinematicSettings(s: SpringCampCinematicSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* 저장 실패 시 무시 (설정은 기본값으로 동작) */
  }
}

/** 시즌·구단별 출국 시네마틱 자동 재생 여부 기록 (같은 시즌 중복 자동 재생 방지) */
export function hasPlayedDepartureCinematic(key: string): boolean {
  try {
    const list = JSON.parse(localStorage.getItem(PLAYED_KEY) ?? '[]') as string[];
    return list.includes(key);
  } catch {
    return false;
  }
}

export function markDepartureCinematicPlayed(key: string): void {
  try {
    const list = JSON.parse(localStorage.getItem(PLAYED_KEY) ?? '[]') as string[];
    if (!list.includes(key)) localStorage.setItem(PLAYED_KEY, JSON.stringify([...list, key].slice(-40)));
  } catch {
    /* 무시 */
  }
}

export function prefersReducedMotion(): boolean {
  return isUiMotionReduced();
}

// ---------------------------------------------------------------------------
// 지도 (경도 100°E ~ 268°E · 위도 66°N ~ 47°S 정거원통 투영)
// ---------------------------------------------------------------------------
export const MAP_W = 1000;
export const MAP_H = 560;
const LON0 = 100;
const LON_SPAN = 168;
const LAT0 = 66;
const LAT_SPAN = 113;

export function projectLonLat(lon: number, lat: number): { x: number; y: number } {
  const L = lon < 0 ? lon + 360 : lon;
  return { x: ((L - LON0) / LON_SPAN) * MAP_W, y: ((LAT0 - lat) / LAT_SPAN) * MAP_H };
}

function poly(points: [number, number][]): string {
  return (
    points
      .map(([lon, lat], i) => {
        const { x, y } = projectLonLat(lon, lat);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

/** 단순화한 아시아·태평양 해안선 (위성지도 스타일 배경용) */
export const MAP_LAND_PATHS: string[] = [
  // 아시아 대륙 (러시아 극동 · 캄차카 ~ 인도차이나)
  poly([[100, 66], [180, 66], [180, 65], [177, 62.5], [173, 61.3], [170, 60], [165, 60.2], [163, 59.8], [162, 58], [163.3, 56.2], [162, 54.5], [160, 53], [156.6, 51], [156, 53.5], [155.5, 57], [156.8, 58], [155, 59.2], [151, 59.3], [147, 59.4], [143, 59.3], [140.5, 57.8], [137.5, 54.5], [139.5, 54.2], [141.4, 52.2], [140.5, 48.5], [138.5, 46.8], [137, 45.3], [135.5, 43.8], [133, 42.8], [131.8, 43.1], [130.7, 42.3], [129.7, 41], [128.4, 40], [127.5, 39.7], [125.2, 39.6], [124.4, 40], [122.2, 40.5], [121.6, 39.2], [121.3, 38.8], [122.2, 39.4], [121, 40.8], [119.4, 39.8], [118, 39.2], [117.7, 38.4], [118.9, 37.4], [120.8, 37.8], [122.5, 37.2], [120.3, 36.2], [119.2, 34.9], [120.3, 33.5], [121.8, 31.8], [121.9, 30.8], [121.5, 30.3], [122, 29.8], [121.4, 28.2], [120.4, 27], [119.6, 25.8], [118.5, 24.5], [117, 23.5], [115.4, 22.8], [113.6, 22.2], [111.8, 21.6], [110.4, 21.2], [110, 20.3], [109.7, 21.5], [108, 21.6], [106.5, 20.4], [105.7, 18.8], [106.7, 17.4], [108.3, 15.7], [109.2, 13.5], [109.2, 11.6], [107.8, 10.5], [106.6, 9.6], [105.1, 8.6], [104.8, 10.3], [103, 10.9], [102.2, 12.3], [100.9, 12.7], [100, 13.4]]),
  // 하이난
  poly([[108.6, 19.2], [109.6, 20.1], [110.9, 20], [110.4, 18.6], [109.5, 18.2]]),
  // 사할린
  poly([[142, 54], [143.3, 52], [142.5, 46], [142, 49]]),
  // 홋카이도
  poly([[140, 41.6], [141.6, 45.4], [145.6, 43.3], [143.6, 42], [141, 41.8]]),
  // 혼슈
  poly([[130.9, 34], [131.8, 34.7], [132.8, 35.5], [134.3, 35.6], [135.4, 35.6], [136, 36.2], [136.7, 37.2], [137.3, 37.5], [137.2, 36.8], [138.5, 37.4], [139.4, 38.2], [139.9, 39.2], [140, 40.3], [140.3, 41.2], [141.2, 41.3], [141.5, 40.5], [142, 39.5], [141.6, 38.4], [141, 38.2], [140.9, 37.2], [140.7, 36.4], [140.8, 35.7], [140.3, 35.1], [139.8, 35], [139.6, 35.3], [139.2, 35.2], [138.8, 34.6], [138.2, 34.6], [137.3, 34.7], [136.9, 34.3], [136.3, 34.2], [135.8, 33.5], [135.1, 33.9], [135.4, 34.6], [134.2, 34.7], [133, 34.4], [132.2, 34], [131, 33.9]]),
  // 시코쿠
  poly([[132.4, 33.4], [134.7, 34.2], [134.6, 33.5], [133, 32.7]]),
  // 규슈
  poly([[129.7, 33.3], [130.3, 33.6], [130.9, 34], [131.6, 33.6], [132, 33.2], [131.8, 32.6], [131.5, 31.8], [131.3, 31.3], [130.7, 31], [130.2, 31.3], [130.3, 32.1], [129.9, 32.7]]),
  // 제주
  poly([[126.15, 33.3], [126.55, 33.55], [126.95, 33.45], [126.6, 33.22]]),
  // 오키나와
  poly([[127.6, 26.9], [128.3, 26.9], [127.7, 26.1]]),
  // 대만
  poly([[121.5, 25.3], [122, 25], [121.6, 24], [121.4, 23.1], [120.9, 22], [120.7, 22.3], [120.2, 22.8], [120.1, 23.6], [120.7, 24.6]]),
  // 필리핀
  poly([[120.5, 18.5], [122.3, 18.4], [122, 16], [121.6, 14], [124, 12.5], [126, 9], [125.5, 6], [122, 7], [123, 10], [120, 14]]),
  // 보르네오
  poly([[109, 1.5], [117, 7], [119, 5], [118, 1], [116, -4], [110, -3]]),
  // 뉴기니
  poly([[131, -1], [141, -2.5], [150, -10], [143, -9], [138, -8]]),
  // 호주
  poly([[113.7, -22.5], [114.2, -21.8], [116.7, -20.6], [121, -19.5], [122.3, -17.5], [124.5, -15.5], [126.5, -14], [128.2, -15], [129.6, -14.9], [130.5, -12.6], [132.6, -11.4], [134.8, -12.1], [136.7, -12.3], [135.9, -13.6], [135.5, -15], [137.8, -16.4], [139.4, -17.4], [140.8, -17.4], [141.6, -15], [141.6, -12.6], [142.5, -10.7], [143.6, -14], [145.3, -15], [146.3, -18.9], [148.7, -20.4], [150.8, -22.6], [153.1, -25.5], [153.6, -28.6], [153, -31.5], [151.4, -33.6], [150.1, -36.8], [149.9, -37.5], [148, -37.8], [146.4, -39.1], [145, -38.3], [144.4, -38.1], [143.5, -38.8], [141.5, -38.4], [140, -37.5], [139.7, -36.6], [138.5, -35.6], [137.8, -35.9], [137.5, -34.6], [136.5, -35.2], [135.9, -34.8], [135.5, -34.5], [134.2, -32.6], [131.2, -31.5], [128.9, -31.7], [126.2, -32.3], [123.6, -33.9], [120, -33.9], [117.9, -35.1], [115.6, -34.3], [115, -33.5], [115.7, -32.5], [115, -29.5], [114.1, -26.5], [113.4, -24.4]]),
  // 태즈메이니아
  poly([[144.6, -40.7], [148.3, -40.9], [148, -43.2], [146.8, -43.6], [145.2, -42.2]]),
  // 뉴질랜드
  poly([[172.5, -34.5], [178, -38], [175, -41.5], [172, -41]]),
  poly([[173, -41], [174, -41.5], [171, -44], [168, -46.5], [166.5, -46]]),
  // 북미 서부 (알래스카 · 캐나다 · 미국 서해안 · 바하칼리포르니아 · 캘리포니아만)
  poly([[191.5, 66], [194, 64.5], [196.5, 62.5], [197.5, 60], [200, 58.8], [202.5, 58.4], [199, 56.2], [196, 55], [198.5, 55.4], [202, 56.2], [204.5, 57.2], [206.5, 58.6], [208.5, 59.6], [211.5, 60.3], [213.8, 60.2], [217, 59.8], [219.5, 59.6], [221.5, 58.6], [223.4, 57.6], [224.5, 56.3], [226, 55], [228.5, 53.5], [230, 52], [232, 50.3], [233.5, 49], [235.3, 48.4], [235.8, 47], [236.1, 45.5], [235.9, 43.8], [235.6, 42], [235.7, 40.4], [236.2, 39.3], [237.2, 38], [237.6, 37], [238.2, 36], [239.4, 34.6], [241.3, 34], [242.6, 33.2], [243, 32.5], [243.7, 31.4], [244.3, 30.3], [245.1, 28.8], [245.8, 27.6], [247, 26.6], [248, 25], [249.2, 23.3], [250.1, 22.9], [249.8, 24.3], [248.7, 26.3], [247.6, 28.2], [246.7, 29.8], [245.4, 31.6], [246.5, 31.4], [247.6, 30], [248.7, 28], [250.2, 26.3], [251.6, 24.8], [253, 23.2], [254.6, 21.6], [255.3, 20.3], [254.7, 19.3], [256, 18.6], [258.3, 17.9], [261, 16.6], [263.5, 15.9], [265.5, 16], [268, 16.2], [268, 66]]),
  // 하와이
  poly([[204, 22.3], [205, 21], [204.4, 19], [203.6, 20.5]]),
];

/** 지도 참고 도시 (작은 점 + 라벨) */
export const MAP_REFERENCE_CITIES: { name: string; lon: number; lat: number }[] = [
  { name: '도쿄', lon: 139.7, lat: 35.7 },
  { name: '오사카', lon: 135.5, lat: 34.7 },
  { name: '베이징', lon: 116.4, lat: 39.9 },
  { name: '상하이', lon: 121.5, lat: 31.2 },
  { name: '타이베이', lon: 121.5, lat: 25 },
  { name: '홍콩', lon: 114.2, lat: 22.3 },
  { name: '마닐라', lon: 121, lat: 14.6 },
  { name: '괌', lon: 144.8, lat: 13.4 },
  { name: '시드니', lon: 151.2, lat: -33.9 },
  { name: '호놀룰루', lon: -157.9, lat: 21.3 },
  { name: '시애틀', lon: -122.3, lat: 47.6 },
  { name: '로스앤젤레스', lon: -118.2, lat: 34 },
  { name: '앵커리지', lon: -149.9, lat: 61.2 },
];

/** 바다 이름 라벨 */
export const MAP_SEA_LABELS: { name: string; lon: number; lat: number; size: number }[] = [
  { name: 'PACIFIC OCEAN · 태평양', lon: 172, lat: 25, size: 15 },
  { name: '동해', lon: 133.5, lat: 39.5, size: 9 },
  { name: '동중국해', lon: 125, lat: 29, size: 8 },
  { name: '필리핀해', lon: 132, lat: 18, size: 10 },
  { name: '산호해', lon: 155, lat: -18, size: 10 },
  { name: '태즈먼해', lon: 160, lat: -38, size: 10 },
];

/** 대한민국 (강조 표시) */
export const MAP_KOREA_PATH = poly([[126.1, 37.75], [126.7, 37.95], [127.3, 38.3], [128.3, 38.6], [128.7, 38.1], [129.2, 37.5], [129.45, 36.8], [129.5, 36], [129.4, 35.5], [129.1, 35.1], [128.6, 34.9], [127.8, 34.75], [127.3, 34.6], [126.6, 34.3], [126.3, 34.6], [126.4, 35.2], [126.6, 35.8], [126.5, 36.4], [126.2, 36.8], [126.8, 37.1], [126.6, 37.5]]);

export interface CampPlace {
  code: string;
  country: string;
  city: string;
  lon: number;
  lat: number;
  flight: string;
  weather: string;
}

export const ICN_PLACE: CampPlace = { code: 'ICN', country: '대한민국', city: '인천국제공항', lon: 126.45, lat: 37.46, flight: '', weather: '' };

/** 1차 캠프지 */
export const FIRST_CAMP_PLACES: Record<string, CampPlace> = {
  '미국 애리조나': { code: 'TUS', country: '미국', city: '애리조나 투손', lon: -110.9, lat: 32.2, flight: '약 13시간', weather: '맑음 22°C' },
  '일본 오키나와': { code: 'OKA', country: '일본', city: '오키나와', lon: 127.68, lat: 26.21, flight: '약 2시간 20분', weather: '맑음 19°C' },
  '호주 멜버른': { code: 'MEL', country: '호주', city: '멜버른', lon: 144.96, lat: -37.81, flight: '약 10시간 30분', weather: '맑음 26°C' },
  '국내 제주·거제': { code: 'CJU', country: '대한민국', city: '제주·거제', lon: 126.53, lat: 33.5, flight: '약 1시간 10분', weather: '구름 9°C' },
};

/** 2차 실전캠프지 */
export const SECOND_CAMP_PLACES: Record<string, CampPlace> = {
  '일본 오키나와 실전캠프': { code: 'OKA', country: '일본', city: '오키나와', lon: 127.68, lat: 26.21, flight: '', weather: '' },
  '일본 미야자키 구춘리그': { code: 'KMI', country: '일본', city: '미야자키', lon: 131.42, lat: 31.91, flight: '', weather: '' },
  '대만 가오슝·타이난': { code: 'KHH', country: '대만', city: '가오슝·타이난', lon: 120.3, lat: 22.62, flight: '', weather: '' },
  '국내 남부 자체 청백전': { code: 'PUS', country: '대한민국', city: '남부 지역', lon: 128.6, lat: 35.1, flight: '', weather: '' },
};

/** 현재 화면 세로/가로 비율 (세로 모바일 화면에서 지도를 화면에 맞추기 위함) */
export function screenAspect(): number {
  if (typeof window === 'undefined' || !window.innerWidth) return MAP_H / MAP_W;
  return Math.max(0.4, Math.min(2.4, window.innerHeight / window.innerWidth));
}

/** 두 지점을 모두 담는 지도 viewBox (aspect = 세로/가로 화면비) */
export function fitMapViewBox(a: CampPlace, b: CampPlace, minWidth = 320, aspect = MAP_H / MAP_W): string {
  const pa = projectLonLat(a.lon, a.lat);
  const pb = projectLonLat(b.lon, b.lat);
  const pad = 90;
  let x0 = Math.min(pa.x, pb.x) - pad;
  let x1 = Math.max(pa.x, pb.x) + pad;
  let y0 = Math.min(pa.y, pb.y) - pad;
  let y1 = Math.max(pa.y, pb.y) + pad;
  let w = Math.max(minWidth, x1 - x0);
  let h = w * aspect;
  if (y1 - y0 > h) {
    h = y1 - y0;
    w = h / aspect;
  }
  // 지도 범위를 넘으면 세로를 지도 높이로 제한하되 경로 전체 폭은 유지
  if (h > MAP_H) {
    h = MAP_H;
    w = Math.max(x1 - x0, Math.min(MAP_W, h / aspect));
  }
  w = Math.min(w, MAP_W);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  x0 = Math.max(0, Math.min(MAP_W - w, cx - w / 2));
  y0 = Math.max(0, Math.min(MAP_H - h, cy - h / 2));
  return `${x0.toFixed(1)} ${y0.toFixed(1)} ${Math.min(w, MAP_W).toFixed(1)} ${Math.min(h, MAP_H).toFixed(1)}`;
}

/** 곡선 비행 경로 (대권 항로 느낌으로 북쪽/바깥쪽으로 휘어짐) */
export function buildFlightPath(a: CampPlace, b: CampPlace): string {
  const pa = projectLonLat(a.lon, a.lat);
  const pb = projectLonLat(b.lon, b.lat);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  const bend = Math.min(140, dist * 0.32);
  // 진행 방향의 왼쪽 수직 벡터 (동쪽 이동 시 북쪽으로 휨)
  const nx = dy / (dist || 1);
  const ny = -dx / (dist || 1);
  const sign = dx >= 0 ? 1 : -1;
  const cx = (pa.x + pb.x) / 2 + nx * bend * sign;
  const cy = (pa.y + pb.y) / 2 + ny * bend * sign;
  return `M ${pa.x.toFixed(1)} ${pa.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${pb.x.toFixed(1)} ${pb.y.toFixed(1)}`;
}

/** 공용 시네마틱 키프레임 (GPU 가속 transform/opacity 중심) */
export const CINE_KEYFRAMES = `
@keyframes cineScene { 0% { opacity: 0; } 8% { opacity: 1; } 92% { opacity: 1; } 100% { opacity: 0; } }
@keyframes cineSceneLast { 0% { opacity: 0; } 10% { opacity: 1; } 100% { opacity: 1; } }
@keyframes cineOverlayOut { from { opacity: 1; } to { opacity: 0; } }
@keyframes cineKenBurnsIn { from { transform: scale(1.04) translate3d(0,0,0); } to { transform: scale(1.18) translate3d(-1.5%, -1%, 0); } }
@keyframes cineKenBurnsOut { from { transform: scale(1.2) translate3d(1%, 1%, 0); } to { transform: scale(1.05) translate3d(0,0,0); } }
@keyframes cinePanLeft { from { transform: scale(1.12) translate3d(4%, 0, 0); } to { transform: scale(1.12) translate3d(-4%, 0, 0); } }
@keyframes cineParallaxFar { from { transform: scale(1.1) translate3d(2%, 0, 0); } to { transform: scale(1.14) translate3d(-3%, -1%, 0); } }
@keyframes cineFadeUp { from { opacity: 0; transform: translate3d(0, 22px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
@keyframes cineFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes cineTitleGrow { 0% { opacity: 0; transform: scale(0.86); letter-spacing: 0.6em; filter: blur(6px); } 60% { opacity: 1; filter: blur(0); } 100% { opacity: 1; transform: scale(1); letter-spacing: 0.22em; filter: blur(0); } }
@keyframes cineLogoIn { 0% { opacity: 0; transform: scale(0.6); } 70% { opacity: 1; transform: scale(1.06); } 100% { opacity: 1; transform: scale(1); } }
@keyframes cineLightSweep { from { transform: translate3d(-120%, 0, 0) skewX(-18deg); } to { transform: translate3d(220%, 0, 0) skewX(-18deg); } }
@keyframes cineGlowPulse { 0%, 100% { opacity: 0.55; transform: scale(1); } 50% { opacity: 0.9; transform: scale(1.08); } }
@keyframes cineBarIn { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes cineTickerIn { from { transform: translate3d(-104%, 0, 0); } to { transform: translate3d(0, 0, 0); } }
@keyframes cineRouteDraw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes cineMapZoom { from { transform: scale(1); } to { transform: scale(1.55); } }
@keyframes cinePing { 0% { transform: scale(0.4); opacity: 0.9; } 100% { transform: scale(2.6); opacity: 0; } }
@keyframes cineLoadDot { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
.cine-ping { transform-box: fill-box; transform-origin: center; }
@keyframes cineVsLeft { from { opacity: 0; transform: translate3d(-60%, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
@keyframes cineVsRight { from { opacity: 0; transform: translate3d(60%, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
@keyframes cineVsSlam { 0% { opacity: 0; transform: scale(2.4); } 60% { opacity: 1; transform: scale(0.94); } 100% { opacity: 1; transform: scale(1); } }
@keyframes cineProgress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes cineCountUp { from { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.96); } to { opacity: 1; transform: translate3d(0,0,0) scale(1); } }
.cine-lite .cine-move { animation: none !important; transform: none !important; }
.cine-lite .cine-blur { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
.cine-lite .cine-sweep { display: none !important; }
`;

/** 경과 시간 기반 애니메이션 스타일 헬퍼 */
export function anim(name: string, durMs: number, delayMs: number, easing = 'cubic-bezier(.22,.8,.26,1)'): React.CSSProperties {
  return { animation: `${name} ${durMs}ms ${easing} ${delayMs}ms both` };
}

export function sceneStyle(startMs: number, endMs: number, last = false): React.CSSProperties {
  return {
    animation: `${last ? 'cineSceneLast' : 'cineScene'} ${endMs - startMs}ms linear ${startMs}ms both`,
    willChange: 'opacity',
  };
}

/** 상대 휘도 (0~1) */
function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** 어두운 배경용 팀 컬러 (흰색 계열 서브 컬러 구단은 메인 컬러 → 기본 네이비 순으로 대체) */
export function pickDarkTeamColor(secondaryHex: string, primaryHex: string): string {
  if (luminance(secondaryHex) < 0.18) return secondaryHex;
  if (luminance(primaryHex) < 0.18) return primaryHex;
  return '#0b1220';
}