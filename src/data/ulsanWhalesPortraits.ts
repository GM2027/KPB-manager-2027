import { Player, UlsanWhalesPlayer } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { lookupCustomPatchPortraitByPath } from '../utils/customPortraitRegistry';

/**
 * 울산 웨일즈 선수단 프로필 사진 (울산 유니폼 · 투명 배경 360px PNG)
 * - public/portraits/ulsan/{선수 id에서 'ulsan-'을 뺀 값}.png
 * - KBO 구단으로 이적·지명된 뒤에도 같은 사진을 계속 사용 (구단은 프로필 배지로 구분)
 */
const REAL_PLAYER_PHOTO_IDS = new Set([
  'ulsan-2027-jung-minjun',
  'ulsan-alex-hall',
  'ulsan-jin-hyunwoo',
  'ulsan-jo-jeyoung',
  'ulsan-kim-dogyu',
  'ulsan-kim-dongyeop',
  'ulsan-kim-siwan',
  'ulsan-kim-suin',
  'ulsan-kim-sungkyun',
  'ulsan-kobayashi',
  'ulsan-lee-seojin',
  'ulsan-lee-seunggeun',
  'ulsan-naga-yuto',
  'ulsan-nam-ho',
  'ulsan-no-kangmin',
  'ulsan-okada',
  'ulsan-park-jebeom',
  'ulsan-park-minseok',
  'ulsan-park-sungwoong',
  'ulsan-seo-boseok',
  'ulsan-shin-jihoo',
  'ulsan-shin-junwoo',
  'ulsan-shono-yuto',
  'ulsan-ye-jinwon',
]);

/** 가상 외국인 선수 전용 사진 (이름별 고정 · 중복 없음) */
export const ULSAN_VIRTUAL_FOREIGN_PHOTOS: Record<string, string> = {
  '다카기 렌': 'v_jp_1',
  '모리시타 하야토': 'v_jp_2',
  '니시무라 카이': 'v_jp_3',
  '이와타 소마': 'v_jp_4',
  '구보 다이키': 'v_jp_5',
  린즈하오: 'v_tw_1',
  천위안카이: 'v_tw_2',
  황보웨이: 'v_tw_3',
  쉬밍쩌: 'v_tw_4',
  랴오관팅: 'v_tw_5',
  '루크 하딩': 'v_au_1',
  '조시 매켄지': 'v_au_2',
  '벤 홀로웨이': 'v_au_3',
  '딜런 애슈퍼드': 'v_au_4',
};

/** 울산 선수 프로필 사진 경로 (등록된 사진이 없으면 null) */
export function getUlsanPortraitPath(player: Pick<UlsanWhalesPlayer, 'id' | 'name'>): string | null {
  if (REAL_PLAYER_PHOTO_IDS.has(player.id)) return `/portraits/ulsan/${player.id.slice('ulsan-'.length)}.png`;
  const virtual = player.id.startsWith('ulsan-vf-') ? ULSAN_VIRTUAL_FOREIGN_PHOTOS[player.name] : undefined;
  return virtual ? `/portraits/ulsan/${virtual}.png` : null;
}

/** 드래프트 지명 시 울산 선수 id가 남지 않는 드래프트 미참가 선수의 사진 (이름 → 울산 선수 id) */
export const ULSAN_DRAFTEE_PHOTO_IDS: Record<string, string> = {
  이승건: 'ulsan-lee-seunggeun',
  노강문: 'ulsan-no-kangmin',
  박제빈: 'ulsan-park-jebeom',
  진현욱: 'ulsan-jin-hyunwoo',
  서보식: 'ulsan-seo-boseok',
  이서재: 'ulsan-lee-seojin',
  신지호: 'ulsan-shin-jihoo',
  정민진: 'ulsan-2027-jung-minjun',
};

/**
 * 울산 웨일즈 소속·출신 선수 여부 (울산 전용 사진만 사용 · 동명이인 사진 매칭 제외 대상)
 * - 울산 웨일즈에서 시즌 이적·양도로 KBO 구단에 영입된 선수 (kbo-from-ulsan-*)
 * - 신인 드래프트에 참가한 울산 웨일즈 선수가 지명된 경우 (출신 학교/소속 '울산 웨일즈')
 */
export function isUlsanWhalesOriginPlayer(player: Player): boolean {
  if ((player.teamId as string) === '울산') return true;
  if (player.id.startsWith('kbo-from-ulsan-')) return true;
  if (player.rookieInfo?.ulsanPlayerId) return true;
  // 본인 사진이 등록된 실제 지명 선수((실명 삭제): '동산고-메이저리그-울산 웨일즈')는 제외
  return (player.rookieInfo?.school ?? '').startsWith('울산 웨일즈');
}

/** 울산에서 KBO 구단으로 이적(kbo-from-ulsan-{울산 선수 id}-{시즌})하거나 드래프트로 지명된 선수의 사진 경로 */
export function getUlsanOriginPortraitPath(player: Pick<Player, 'id' | 'name' | 'rookieInfo'>): string | null {
  const ulsanId = /^kbo-from-ulsan-(.+)-\d{4}$/.exec(player.id)?.[1];
  if (ulsanId) return getUlsanPortraitPath({ id: ulsanId, name: player.name });
  const draftedId =
    player.rookieInfo?.ulsanPlayerId ??
    (player.rookieInfo?.school?.startsWith('울산 웨일즈') ? ULSAN_DRAFTEE_PHOTO_IDS[player.name] : undefined);
  return draftedId ? getUlsanPortraitPath({ id: draftedId, name: player.name }) : null;
}

export function resolveUlsanPortraitUrl(player: Pick<UlsanWhalesPlayer, 'id' | 'name'>): string | null {
  const path = getUlsanPortraitPath(player);
  if (!path) return null;
  const patchHit = lookupCustomPatchPortraitByPath(path);
  if (patchHit) return patchHit;
  return resolvePublicAssetUrl(path);
}
