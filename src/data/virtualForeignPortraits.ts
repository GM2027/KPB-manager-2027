import { legacyFnv } from './legacyNameSeeds';
import {
  CareerSave,
  Player,
  PlayerCategory,
  VirtualForeignPoolItem,
} from '../types/kbo';

export type VirtualPortraitNationalityKey =
  | '일본'
  | '대만'
  | '호주'
  | '미국'
  | '도미니카'
  | '베네수엘라'
  | '쿠바';

/**
 * 국가별 가상 외국인·아시아쿼터 배정 키 풀 (총 73개)
 * - 국가대표 유니폼 사진 파일은 삭제되었으며, 화면에는 절대 표시하지 않습니다 (구단 합류 시 virtual-team 사진, 그 외 실루엣).
 * - 경로 문자열은 국적 배분·가상 선수 판별·기존 세이브 호환용 식별 키로만 유지합니다.
 * - 아시아쿼터(34장): 일본(12), 대만(11), 호주(11)
 * - 일반 외국인(39장): 미국(11), 도미니카(10), 베네수엘라(7), 쿠바(11)
 * - 국적에 맞춰 리그·마켓 내 중복 없이 자동 배정됩니다.
 */
export const VIRTUAL_FOREIGN_PORTRAIT_POOLS: Record<
  VirtualPortraitNationalityKey,
  readonly string[]
> = {
  일본: [
    '/portraits/virtual/japan/jp_1.png',
    '/portraits/virtual/japan/jp_2.png',
    '/portraits/virtual/japan/jp_3.png',
    '/portraits/virtual/japan/jp_4.png',
    '/portraits/virtual/japan/jp_5.png',
    '/portraits/virtual/japan/jp_6.png',
    '/portraits/virtual/japan/jp_7.png',
    '/portraits/virtual/japan/jp_8.png',
    '/portraits/virtual/japan/jp_9.png',
    '/portraits/virtual/japan/jp_10.png',
    '/portraits/virtual/japan/jp_11.png',
    '/portraits/virtual/japan/jp_12.png',
  ],
  대만: [
    '/portraits/virtual/taiwan/tw_1.png',
    '/portraits/virtual/taiwan/tw_2.png',
    '/portraits/virtual/taiwan/tw_3.png',
    '/portraits/virtual/taiwan/tw_4.png',
    '/portraits/virtual/taiwan/tw_5.png',
    '/portraits/virtual/taiwan/tw_6.png',
    '/portraits/virtual/taiwan/tw_7.png',
    '/portraits/virtual/taiwan/tw_8.png',
    '/portraits/virtual/taiwan/tw_9.png',
    '/portraits/virtual/taiwan/tw_10.png',
    '/portraits/virtual/taiwan/tw_11.png',
  ],
  호주: [
    '/portraits/virtual/australia/au_1.png',
    '/portraits/virtual/australia/au_2.png',
    '/portraits/virtual/australia/au_3.png',
    '/portraits/virtual/australia/au_4.png',
    '/portraits/virtual/australia/au_5.png',
    '/portraits/virtual/australia/au_6.png',
    '/portraits/virtual/australia/au_7.png',
    '/portraits/virtual/australia/au_8.png',
    '/portraits/virtual/australia/au_9.png',
    '/portraits/virtual/australia/au_10.png',
    '/portraits/virtual/australia/au_11.png',
  ],
  미국: [
    '/portraits/virtual/usa/us_1.png',
    '/portraits/virtual/usa/us_2.png',
    '/portraits/virtual/usa/us_3.png',
    '/portraits/virtual/usa/us_4.png',
    '/portraits/virtual/usa/us_5.png',
    '/portraits/virtual/usa/us_6.png',
    '/portraits/virtual/usa/us_7.png',
    '/portraits/virtual/usa/us_8.png',
    '/portraits/virtual/usa/us_9.png',
    '/portraits/virtual/usa/us_10.png',
    '/portraits/virtual/usa/us_11.png',
  ],
  도미니카: [
    '/portraits/virtual/dominican/do_1.png',
    '/portraits/virtual/dominican/do_2.png',
    '/portraits/virtual/dominican/do_3.png',
    '/portraits/virtual/dominican/do_4.png',
    '/portraits/virtual/dominican/do_5.png',
    '/portraits/virtual/dominican/do_6.png',
    '/portraits/virtual/dominican/do_7.png',
    '/portraits/virtual/dominican/do_8.png',
    '/portraits/virtual/dominican/do_9.png',
    '/portraits/virtual/dominican/do_10.png',
  ],
  베네수엘라: [
    '/portraits/virtual/venezuela/ve_1.png',
    '/portraits/virtual/venezuela/ve_2.png',
    '/portraits/virtual/venezuela/ve_3.png',
    '/portraits/virtual/venezuela/ve_4.png',
    '/portraits/virtual/venezuela/ve_5.png',
    '/portraits/virtual/venezuela/ve_6.png',
    '/portraits/virtual/venezuela/ve_7.png',
  ],
  쿠바: [
    '/portraits/virtual/cuba/cu_1.png',
    '/portraits/virtual/cuba/cu_2.png',
    '/portraits/virtual/cuba/cu_3.png',
    '/portraits/virtual/cuba/cu_4.png',
    '/portraits/virtual/cuba/cu_5.png',
    '/portraits/virtual/cuba/cu_6.png',
    '/portraits/virtual/cuba/cu_7.png',
    '/portraits/virtual/cuba/cu_8.png',
    '/portraits/virtual/cuba/cu_9.png',
    '/portraits/virtual/cuba/cu_10.png',
    '/portraits/virtual/cuba/cu_11.png',
  ],
};

export const ASIAN_QUOTA_NATIONALITIES: readonly VirtualPortraitNationalityKey[] = [
  '일본',
  '대만',
  '호주',
];

export const REGULAR_FOREIGN_NATIONALITIES: readonly VirtualPortraitNationalityKey[] = [
  '미국',
  '도미니카',
  '베네수엘라',
  '쿠바',
];

function hashSeedString(str: string): number {
  const h = legacyFnv(str);
  return h >>> 0;
}

/**
 * URL에서 가상 외국인 프로필 경로(`/portraits/virtual/...`)를 정규화 추출
 */
export function normalizeVirtualPortraitPath(url?: string | null): string | null {
  if (!url) return null;
  const idx = url.indexOf('/portraits/virtual/');
  if (idx < 0) return null;
  const clean = url.slice(idx).split('?')[0];
  return clean || null;
}

/**
 * 국적 문자열을 가상 선수 프로필 풀의 7개 표준 국가 키로 정규화
 */
export function normalizeVirtualPortraitNationality(
  nationality?: string | null,
  category?: PlayerCategory | '외국인' | '아시아쿼터'
): VirtualPortraitNationalityKey {
  const raw = (nationality ?? '').trim().toLowerCase();

  if (raw.includes('일본') || raw.includes('japan') || raw === 'jp' || raw === 'jpn') {
    return '일본';
  }
  if (raw.includes('대만') || raw.includes('타이완') || raw.includes('taiwan') || raw === 'tw' || raw === 'tpe') {
    return '대만';
  }
  if (raw.includes('호주') || raw.includes('오스트레일리아') || raw.includes('australia') || raw === 'au' || raw === 'aus') {
    return '호주';
  }
  if (raw.includes('도미니카') || raw.includes('dominican') || raw === 'do' || raw === 'dom') {
    return '도미니카';
  }
  if (raw.includes('베네수엘라') || raw.includes('venezuela') || raw === 've' || raw === 'ven') {
    return '베네수엘라';
  }
  if (raw.includes('쿠바') || raw.includes('cuba') || raw === 'cu' || raw === 'cub') {
    return '쿠바';
  }
  if (
    raw.includes('미국') ||
    raw.includes('usa') ||
    raw === 'us' ||
    raw.includes('캐나다') ||
    raw.includes('canada')
  ) {
    return '미국';
  }
  // 전용 사진이 없는 중남미 국적은 가장 어울리는 나라의 사진을 함께 쓴다
  if (raw.includes('멕시코') || raw.includes('푸에르토')) {
    return '베네수엘라';
  }
  if (raw.includes('파나마') || raw.includes('콜롬비아')) {
    return '도미니카';
  }

  return category === '아시아쿼터' ? '일본' : '미국';
}

/**
 * 현재 리그 현역 선수단 및 스카우트 마켓에서 사용 중인 가상 프로필 이미지 경로 수집
 */
export function collectUsedVirtualPortraitUrls(
  players?: Record<string, Player> | null,
  market?: VirtualForeignPoolItem[] | null
): Set<string> {
  const used = new Set<string>();
  if (players) {
    for (const p of Object.values(players)) {
      if (
        p.rosterTier === '은퇴' ||
        p.rosterTier === '제외후보' ||
        p.rosterTier === '해외이적'
      ) {
        continue;
      }
      const norm = normalizeVirtualPortraitPath(p.licensedPhotoUrl);
      if (norm) used.add(norm);
    }
  }
  if (market) {
    for (const c of market) {
      const norm = normalizeVirtualPortraitPath(c.portraitUrl);
      if (norm) used.add(norm);
    }
  }
  return used;
}

/**
 * 해당 카테고리(외국인/아시아쿼터)에서 아직 미사용 이미지가 남아있는 국적을 우선 선택
 * - 국가에 맞는 이미지를 배정하면서도 이미지 중복(겹침)을 원천 방지합니다.
 */
export function pickNationalityWithAvailablePortrait(
  category: '외국인' | '아시아쿼터',
  usedUrls: Set<string>,
  seedStr: string,
  preferredNationality?: string | null
): VirtualPortraitNationalityKey {
  const candidates =
    category === '아시아쿼터'
      ? ASIAN_QUOTA_NATIONALITIES
      : REGULAR_FOREIGN_NATIONALITIES;

  if (preferredNationality) {
    const pref = normalizeVirtualPortraitNationality(preferredNationality, category);
    if (candidates.includes(pref)) {
      const hasUnused = VIRTUAL_FOREIGN_PORTRAIT_POOLS[pref].some((u) => !usedUrls.has(u));
      if (hasUnused) return pref;
    }
  }

  // 남은 미사용 사진 수가 가장 많은 국가들 중에서 시드 기반으로 선택
  let maxUnused = -1;
  let bestNats: VirtualPortraitNationalityKey[] = [];
  for (const nat of candidates) {
    const unusedCnt = VIRTUAL_FOREIGN_PORTRAIT_POOLS[nat].filter((u) => !usedUrls.has(u)).length;
    if (unusedCnt > maxUnused) {
      maxUnused = unusedCnt;
      bestNats = [nat];
    } else if (unusedCnt === maxUnused) {
      bestNats.push(nat);
    }
  }

  if (bestNats.length === 0) {
    return candidates[hashSeedString(seedStr) % candidates.length];
  }
  return bestNats[hashSeedString(seedStr) % bestNats.length];
}

/**
 * 국적에 맞고 현재 사용 중인 이미지와 겹치지 않는 가상 프로필 이미지 URL 할당
 * - 1순위: 해당 국적 풀의 미사용 사진
 * - 2순위: 해당 국적 풀이 모두 사용 중이면 동일 카테고리(외국인/아시아쿼터) 타 국적 미사용 사진으로 중복 차단
 * - 할당된 URL은 usedUrls에 즉시 추가되어 동일 호출 배치에서도 중복을 차단합니다.
 */
export function allocateUniqueVirtualForeignPortraitUrl(
  nationality: string | null | undefined,
  category: PlayerCategory | '외국인' | '아시아쿼터',
  usedUrls: Set<string>,
  seedStr: string
): string {
  const natKey = normalizeVirtualPortraitNationality(nationality, category);
  const pool = VIRTUAL_FOREIGN_PORTRAIT_POOLS[natKey];
  const unusedInNat = pool.filter((u) => !usedUrls.has(u));

  let picked: string;
  if (unusedInNat.length > 0) {
    picked = unusedInNat[hashSeedString(seedStr) % unusedInNat.length];
  } else {
    const siblingNats =
      category === '아시아쿼터'
        ? ASIAN_QUOTA_NATIONALITIES
        : REGULAR_FOREIGN_NATIONALITIES;
    const unusedInCategory = siblingNats
      .flatMap((k) => VIRTUAL_FOREIGN_PORTRAIT_POOLS[k])
      .filter((u) => !usedUrls.has(u));
    if (unusedInCategory.length > 0) {
      picked = unusedInCategory[hashSeedString(seedStr) % unusedInCategory.length];
    } else {
      picked = pool[hashSeedString(seedStr) % pool.length];
    }
  }

  usedUrls.add(picked);
  return picked;
}

/**
 * 가상 외국인·아시아쿼터 선수인지 판별 (기존 세이브 호환 포함)
 */
export function isVirtualForeignOrAsianPlayer(player: Player): boolean {
  if (player.category !== '외국인' && player.category !== '아시아쿼터') return false;
  if (player.originType === 'virtual') return true;
  if (normalizeVirtualPortraitPath(player.licensedPhotoUrl)) return true;
  if (
    player.id.startsWith('ai-for-rep-') ||
    player.id.startsWith('vfor-') ||
    player.id.startsWith('vasia-') ||
    player.id.includes('-F-vfor-') ||
    player.id.includes('-F-vasia-') ||
    player.id.includes('-F-scout-') ||
    player.id.includes('-F-AUTO-')
  ) {
    return true;
  }
  return false;
}

function getCategoryVirtualPortraitPool(
  category: PlayerCategory | '외국인' | '아시아쿼터'
): string[] {
  const keys =
    category === '아시아쿼터'
      ? ASIAN_QUOTA_NATIONALITIES
      : REGULAR_FOREIGN_NATIONALITIES;
  return keys.flatMap((k) => VIRTUAL_FOREIGN_PORTRAIT_POOLS[k]);
}

/**
 * 커리어 내 가상 외국인·아시아쿼터 현역 선수 및 해외 스카우트 후보군에
 * 국가별 비중복 프로필 이미지를 일괄 보정(기존 세이브 자동 백필 + 중복 해소)합니다.
 */
export function ensureVirtualForeignPortraitsInPlace(career: CareerSave): boolean {
  let changed = false;
  const used = new Set<string>();

  // 1. 현역/FA 가상 외국인·아시아쿼터 선수 2-pass 정리 (Pass 1: 기배정 유효 사진 등록, Pass 2: 미배정/충돌만 신규 할당)
  const activePlayers = Object.values(career.players).filter(
    (p) =>
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== '해외이적' &&
      isVirtualForeignOrAsianPlayer(p)
  );
  const marketCandidates = Array.isArray(career.virtualForeignMarket)
    ? career.virtualForeignMarket.filter((cand) => Boolean(cand.isVirtual))
    : [];

  const playersNeedingAlloc: Player[] = [];
  for (const p of activePlayers) {
    // 사용자가 에디터로 직접 등록한 사진(업로드·URL 등 가상 사진 풀 경로가 아닌 경우)은 보존 — 덮어쓰지 않음
    if (p.licensedPhotoUrl && p.licensedPhotoUrl.trim() && !normalizeVirtualPortraitPath(p.licensedPhotoUrl)) {
      continue;
    }
    const norm = normalizeVirtualPortraitPath(p.licensedPhotoUrl);
    const catPool = getCategoryVirtualPortraitPool(p.category);
    if (norm && catPool.includes(norm) && !used.has(norm)) {
      used.add(norm);
    } else {
      playersNeedingAlloc.push(p);
    }
  }

  const marketNeedingAlloc: typeof marketCandidates = [];
  for (const cand of marketCandidates) {
    const norm = normalizeVirtualPortraitPath(cand.portraitUrl);
    const catPool = getCategoryVirtualPortraitPool(cand.category);
    if (norm && catPool.includes(norm) && !used.has(norm)) {
      used.add(norm);
    } else {
      marketNeedingAlloc.push(cand);
    }
  }

  for (const p of playersNeedingAlloc) {
    const allocated = allocateUniqueVirtualForeignPortraitUrl(
      p.nationality,
      p.category,
      used,
      `${p.permanentId || p.id}::${p.name}`
    );
    if (p.licensedPhotoUrl !== allocated) {
      p.licensedPhotoUrl = allocated;
      changed = true;
    }
  }

  for (const cand of marketNeedingAlloc) {
    const allocated = allocateUniqueVirtualForeignPortraitUrl(
      cand.nationality,
      cand.category,
      used,
      `${cand.id}::${cand.name}`
    );
    if (cand.portraitUrl !== allocated) {
      cand.portraitUrl = allocated;
      changed = true;
    }
  }

  return changed;
}
