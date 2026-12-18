/**
 * ZIP 로스터 패치로 넣은 스타디움 이미지 레지스트리
 * - 패치에 이미지가 있는 구단·슬롯만 덮어쓰고, 나머지는 게임 기본 이미지를 그대로 사용
 * - 이미지는 사용자 브라우저(IndexedDB 패치 저장소)에만 보관되며 패치 해제 시 즉시 원복
 */
import type { TeamId } from '../types/kbo';

export type StadiumImageSlot =
  | 'existing'
  | 'new-1'
  | 'new-2'
  | 'new-3'
  | 'base-1'
  | 'base-2'
  | 'base-3';

export const STADIUM_IMAGE_SLOTS: StadiumImageSlot[] = [
  'existing',
  'new-1',
  'new-2',
  'new-3',
  'base-1',
  'base-2',
  'base-3',
];

export type CustomStadiumClubImages = Partial<Record<StadiumImageSlot, string>>;
export type CustomStadiumImageMap = Partial<Record<TeamId, CustomStadiumClubImages>>;

const STADIUM_PATH_CLUB_TO_TEAM: Record<string, TeamId> = {
  lg: 'LG',
  doosan: '두산',
  hanwha: '한화',
  samsung: '삼성',
  kia: 'KIA',
  ssg: 'SSG',
  kt: 'KT',
  lotte: '롯데',
  nc: 'NC',
  kiwoom: '키움',
  expansion: '신생',
};

/** 경로의 상위 폴더 중 스타디움 폴더(stadiums / stadium / 구장 / 스타디움 …)가 있는지 */
export function isStadiumAssetPath(path: string): boolean {
  const parts = path.split('/').slice(0, -1);
  return parts.some((p) => /stadium|구장|스타디움/i.test(p));
}

/** 파일 이름(확장자 제외)에서 스타디움 슬롯 키 추출 */
export function resolveStadiumImageSlot(fileStem: string): StadiumImageSlot | null {
  const s = fileStem.trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  if (/^(?:existing|default|home|main|current|기존|홈|기본구장|0)$/.test(s)) return 'existing';
  if (/^(?:new[-_]?1|신구장[-_.]?1|신축[-_.]?1|1)$/.test(s)) return 'new-1';
  if (/^(?:new[-_]?2|신구장[-_.]?2|신축[-_.]?2|2)$/.test(s)) return 'new-2';
  if (/^(?:new[-_]?3|신구장[-_.]?3|신축[-_.]?3|dome|돔|3)$/.test(s)) return 'new-3';
  if (/^(?:base[-_]?1|기본[-_.]?1)$/.test(s)) return 'base-1';
  if (/^(?:base[-_]?2|기본[-_.]?2)$/.test(s)) return 'base-2';
  if (/^(?:base[-_]?3|기본[-_.]?3)$/.test(s)) return 'base-3';
  return null;
}

/** /stadiums/{club}/{slot}.{ext} 경로에서 구단 ID와 슬롯 파싱 */
export function parseStadiumAssetPath(
  imagePath: string
): { teamId: TeamId; slot: StadiumImageSlot } | null {
  const m = imagePath
    .trim()
    .match(/\/stadiums\/([a-z0-9_-]+)\/([a-z0-9_-]+)\.[a-z0-9]+(?:\?.*)?$/i);
  if (!m) return null;
  const teamId = STADIUM_PATH_CLUB_TO_TEAM[m[1].toLowerCase()];
  const slot = resolveStadiumImageSlot(m[2]);
  if (!teamId || !slot) return null;
  return { teamId, slot };
}

let activeStadiumImages: CustomStadiumImageMap | null = null;
const listeners = new Set<() => void>();

export function subscribeCustomStadiumImages(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setActiveCustomStadiumImages(map: CustomStadiumImageMap | null): void {
  activeStadiumImages = map && Object.keys(map).length > 0 ? map : null;
  for (const l of listeners) {
    try {
      l();
    } catch {
      // ignore listener errors
    }
  }
}

export function getActiveCustomStadiumImages(): CustomStadiumImageMap | null {
  return activeStadiumImages;
}

/**
 * 구장 이미지 경로 및 구단 ID 기준으로 ZIP 패치 커스텀 스타디움 이미지(Data URL) 조회
 * - 잠실 등 공동 구장의 경우 teamId 우선 매칭 후 경로 구단 폴백
 */
export function getCustomStadiumImageOverride(
  imagePath?: string | null,
  teamId?: TeamId
): string | null {
  if (!activeStadiumImages) return null;
  const parsed = imagePath ? parseStadiumAssetPath(imagePath) : null;
  if (parsed) {
    if (teamId) {
      const byTeam = activeStadiumImages[teamId]?.[parsed.slot];
      if (byTeam) return byTeam;
    }
    const byPathTeam = activeStadiumImages[parsed.teamId]?.[parsed.slot];
    if (byPathTeam) return byPathTeam;
    return null;
  }
  if (teamId) {
    return activeStadiumImages[teamId]?.existing ?? null;
  }
  return null;
}

export function countCustomStadiumImages(map: CustomStadiumImageMap | null | undefined): number {
  if (!map) return 0;
  return Object.values(map).reduce((sum, club) => sum + Object.keys(club ?? {}).length, 0);
}
