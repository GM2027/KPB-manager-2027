/**
 * ZIP 로스터 패치로 넣은 단장 취임식(시네마틱) 장면 이미지 레지스트리
 * - 패치에 이미지가 있는 구단·장면만 덮어쓰고, 나머지는 게임 기본 이미지를 그대로 사용
 * - 이미지는 사용자 브라우저(IndexedDB 패치 저장소)에만 있고 게임 배포 파일에는 포함되지 않음
 */
import type { TeamId } from '../types/kbo';

export type InaugurationSceneKey = 'welcome' | 'announcement' | 'press' | 'contract' | 'stadium' | 'office';

export const INAUGURATION_SCENE_KEYS: InaugurationSceneKey[] = [
  'welcome',
  'announcement',
  'press',
  'contract',
  'stadium',
  'office',
];

export interface CustomInaugurationClubImages {
  /** 장면별 이미지 Data URL */
  scenes: Partial<Record<InaugurationSceneKey, string>>;
  /** 이미지 가로/세로 비율 (ZIP을 읽을 때 이미지 헤더에서 계산) */
  aspect?: number;
  /** 장면별 초점 (가로·세로 0~1) — inauguration.json 으로 지정 가능 */
  focus?: Partial<Record<InaugurationSceneKey, [number, number]>>;
  /** 계약 장면 도장 위치 (이미지 기준 0~1) — inauguration.json 으로 지정 가능 */
  stamp?: [number, number];
}

export type CustomInaugurationImageMap = Partial<Record<TeamId, CustomInaugurationClubImages>>;

/** 파일 이름(확장자 제외)에서 장면 찾기: 01~06 번호 또는 장면 이름 */
export function resolveInaugurationSceneKey(fileStem: string): InaugurationSceneKey | null {
  const s = fileStem.trim().toLowerCase();
  const num = /^0?([1-6])(?:[_\-\s.]|$)/.exec(s);
  if (num) return INAUGURATION_SCENE_KEYS[Number(num[1]) - 1];
  if (/welcome|부임|환영/.test(s)) return 'welcome';
  if (/announce|발표/.test(s)) return 'announcement';
  if (/press|기자/.test(s)) return 'press';
  if (/contract|계약/.test(s)) return 'contract';
  if (/stadium|구장/.test(s)) return 'stadium';
  if (/office|단장실/.test(s)) return 'office';
  return null;
}

/** 경로의 상위 폴더 중 취임식 폴더(inauguration / 취임식 …)가 있는지 */
export function isInaugurationAssetPath(path: string): boolean {
  const parts = path.split('/').slice(0, -1);
  return parts.some((p) => /inaugur|취임/i.test(p));
}

let activeImages: CustomInaugurationImageMap | null = null;

export function setActiveCustomInaugurationImages(map: CustomInaugurationImageMap | null): void {
  activeImages = map && Object.keys(map).length > 0 ? map : null;
}

export function getCustomInaugurationClubImages(teamId: TeamId): CustomInaugurationClubImages | null {
  const club = activeImages?.[teamId];
  return club && Object.keys(club.scenes).length > 0 ? club : null;
}

export function countCustomInaugurationImages(map: CustomInaugurationImageMap | null | undefined): number {
  if (!map) return 0;
  return Object.values(map).reduce((sum, club) => sum + Object.keys(club?.scenes ?? {}).length, 0);
}
