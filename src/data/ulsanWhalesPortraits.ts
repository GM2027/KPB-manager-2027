import { UlsanWhalesPlayer } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';

/**
 * 울산 웨일즈 선수단 프로필 사진 (울산 유니폼 · 투명 배경 360px PNG)
 * - public/portraits/ulsan/{선수 id에서 'ulsan-'을 뺀 값}.png
 * - 울산 소속일 때만 사용하며, KBO 구단으로 이적·지명되면 새 구단 유니폼 기본 실루엣으로 표시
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

export function resolveUlsanPortraitUrl(player: Pick<UlsanWhalesPlayer, 'id' | 'name'>): string | null {
  const path = getUlsanPortraitPath(player);
  return path ? resolvePublicAssetUrl(path) : null;
}
