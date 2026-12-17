import { Player, UlsanWhalesPlayer } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';

/**
 * 울산 웨일즈 선수단 프로필 사진 (울산 유니폼 · 투명 배경 360px PNG)
 * - public/portraits/ulsan/{선수 id에서 'ulsan-'을 뺀 값}.png
 * - KBO 구단으로 이적·지명된 뒤에도 같은 사진을 계속 사용 (구단은 프로필 배지로 구분)
 */
const REAL_PLAYER_PHOTO_IDS = new Set<string>([]);

/** 가상 외국인 선수 전용 사진 (이름별 고정 · 중복 없음) */
export const ULSAN_VIRTUAL_FOREIGN_PHOTOS: Record<string, string> = {};

/** 울산 선수 프로필 사진 경로 (등록된 사진이 없으면 null) */
export function getUlsanPortraitPath(player: Pick<UlsanWhalesPlayer, 'id' | 'name'>): string | null {
  if (REAL_PLAYER_PHOTO_IDS.has(player.id)) return `/portraits/ulsan/${player.id.slice('ulsan-'.length)}.png`;
  const virtual = player.id.startsWith('ulsan-vf-') ? ULSAN_VIRTUAL_FOREIGN_PHOTOS[player.name] : undefined;
  return virtual ? `/portraits/ulsan/${virtual}.png` : null;
}

/** 드래프트 지명 시 울산 선수 id가 남지 않는 드래프트 미참가 선수의 사진 (이름 → 울산 선수 id) */
export const ULSAN_DRAFTEE_PHOTO_IDS: Record<string, string> = {};

/** 울산에서 KBO 구단으로 이적(kbo-from-ulsan-{울산 선수 id}-{시즌})하거나 드래프트로 지명된 선수의 사진 경로 */
export function getUlsanOriginPortraitPath(player: Pick<Player, 'id' | 'name' | 'rookieInfo'>): string | null {
  const ulsanId = /^kbo-from-ulsan-(.+)-\d{4}$/.exec(player.id)?.[1];
  if (ulsanId) return getUlsanPortraitPath({ id: ulsanId, name: player.name });
  const draftedId = player.rookieInfo?.school?.startsWith('울산 웨일즈') ? ULSAN_DRAFTEE_PHOTO_IDS[player.name] : undefined;
  return draftedId ? getUlsanPortraitPath({ id: draftedId, name: player.name }) : null;
}

export function resolveUlsanPortraitUrl(player: Pick<UlsanWhalesPlayer, 'id' | 'name'>): string | null {
  const path = getUlsanPortraitPath(player);
  return path ? resolvePublicAssetUrl(path) : null;
}
