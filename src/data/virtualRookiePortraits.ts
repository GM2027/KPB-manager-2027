import { CareerSave, Player, TeamId } from '../types/kbo';
import {
  BUNDLED_REAL_PLAYER_PORTRAITS,
  KBO_OFFICIAL_ID_TO_PORTRAIT_PID,
} from './licensedRealPortraits';

function buildTeamRookiePortraitUrls(
  code: string,
  count: number,
  excludedIndices: readonly number[] = []
): readonly string[] {
  const excluded = new Set(excludedIndices);
  const urls: string[] = [];
  for (let n = 1; n <= count; n++) {
    if (excluded.has(n)) continue;
    urls.push(`/portraits/virtual/rookies/${code}/${code}_${n}.png`);
  }
  return urls;
}

/**
 * KBO 10개 구단별 신인 드래프트 가상 선수 전용 투명 PNG 프로필 풀 (총 354장, 구단별 29~40장)
 * - 배경이 없는 투명 누끼 PNG만 포함 (배경 포함 원본 lg_12~16, ssg_20 제거)
 * - 신인 드래프트에서 지명된 가상 신인이 시즌 종료 후 구단에 정식 합류할 때
 *   소속 구단 유니폼에 맞춰 얼굴이 겹치지 않도록 자동 배정됩니다.
 */
const LEGACY_VIRTUAL_ROOKIE_PORTRAIT_POOLS: Record<TeamId, readonly string[]> = {
  한화: buildTeamRookiePortraitUrls('hh', 40),
  LG: buildTeamRookiePortraitUrls('lg', 34, [12, 13, 14, 15, 16]),
  삼성: buildTeamRookiePortraitUrls('ss', 36),
  SSG: buildTeamRookiePortraitUrls('ssg', 34, [20]),
  롯데: buildTeamRookiePortraitUrls('lt', 40),
  KT: buildTeamRookiePortraitUrls('kt', 35),
  KIA: buildTeamRookiePortraitUrls('kia', 35),
  두산: buildTeamRookiePortraitUrls('ob', 36),
  키움: buildTeamRookiePortraitUrls('wo', 35),
  NC: buildTeamRookiePortraitUrls('nc', 35),
  신생: [],
};

function buildTeamRookiePortraitUrlsVersioned(
  version: 'v2' | 'v3' | 'v4',
  code: string,
  count: number,
  excludedIndices: readonly number[] = []
): readonly string[] {
  const excluded = new Set(excludedIndices);
  const urls: string[] = [];
  for (let n = 1; n <= count; n++) {
    if (excluded.has(n)) continue;
    urls.push(`/portraits/virtual/rookies/${code}/${code}_${version}_${n}.png`);
  }
  return urls;
}

/**
 * 2026-12 추가 신인·육성 전용 투명 PNG 프로필
 * - v2: 309장 (SSG 35번은 29번과 동일 사진이라 제외)
 * - v3: 353장 (원본 SSG 중복 5장 제외 · 배경 포함 두산 18·SSG 20 제외)
 * - v4: 576장 (한화 60 · 키움 60 · NC 60 · SSG 60 · 롯데 60 · 두산 48 · LG 48 · KIA 60 · KT 60 · 삼성 60 · 이 묶음이 없는 이전 로스터 패치에서는 같은 구단의 v2·v3 사진으로 표시)
 * - 신규 합류 신인·육성선수에게 우선 배정되고, 소진 시 기존 풀로 이어집니다.
 */
export const PRIMARY_VIRTUAL_ROOKIE_PORTRAIT_POOLS: Record<TeamId, readonly string[]> = {
  한화: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'hh', 32),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'hh', 40),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'hh', 60),
  ],
  LG: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'lg', 28),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'lg', 29),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'lg', 48),
  ],
  삼성: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'ss', 32),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'ss', 36),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'ss', 60),
  ],
  SSG: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'ssg', 36, [35]),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'ssg', 34, [20]),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'ssg', 60),
  ],
  롯데: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'lt', 30),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'lt', 40),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'lt', 60),
  ],
  KT: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'kt', 20),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'kt', 35),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'kt', 60),
  ],
  KIA: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'kia', 30),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'kia', 35),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'kia', 60),
  ],
  두산: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'ob', 27),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'ob', 36, [18]),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'ob', 48),
  ],
  키움: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'wo', 37),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'wo', 35),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'wo', 60),
  ],
  NC: [
    ...buildTeamRookiePortraitUrlsVersioned('v2', 'nc', 38),
    ...buildTeamRookiePortraitUrlsVersioned('v3', 'nc', 35),
    ...buildTeamRookiePortraitUrlsVersioned('v4', 'nc', 60),
  ],
  신생: [],
};

/**
 * 구단별 가상 신인·육성 사진 풀 (2026-12 신규 사진만 사용)
 * - 기존 가상 신인 사진(LEGACY)은 사용자 요청으로 배정 대상에서 제외하며,
 *   기존 세이브에서 이전 사진을 쓰던 가상 신인은 불러올 때 신규 사진으로 자동 교체됩니다.
 */
export const VIRTUAL_ROOKIE_PORTRAIT_POOLS: Record<TeamId, readonly string[]> = PRIMARY_VIRTUAL_ROOKIE_PORTRAIT_POOLS;

const ALL_VIRTUAL_ROOKIE_PORTRAIT_SET = new Set<string>(
  Object.values(VIRTUAL_ROOKIE_PORTRAIT_POOLS).flat()
);

function hashSeedString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * URL에서 가상 신인 프로필 경로(`/portraits/virtual/rookies/...`)를 정규화 추출
 */
export function normalizeVirtualRookiePortraitPath(url?: string | null): string | null {
  if (!url) return null;
  const idx = url.indexOf('/portraits/virtual/rookies/');
  if (idx < 0) return null;
  const clean = url.slice(idx).split('?')[0];
  return clean || null;
}

function hasBundledRealPortrait(player: Player): boolean {
  const keys = [player.permanentId, player.kboOfficialId, player.v18SourceId, player.id].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  );
  for (const rawKey of keys) {
    const key = rawKey.trim();
    const mapped = KBO_OFFICIAL_ID_TO_PORTRAIT_PID[key];
    if (BUNDLED_REAL_PLAYER_PORTRAITS[key] || (mapped && BUNDLED_REAL_PLAYER_PORTRAITS[mapped])) {
      return true;
    }
  }
  return false;
}

/**
 * 신인 드래프트를 통해 입단한 가상 국내 신인 선수 여부 판별
 * - 실존 KBO 선수 및 번들 실사 프로필 보유 선수는 절대 건드리지 않습니다.
 */
export function isVirtualDraftedRookie(player: Player): boolean {
  if (player.category !== '국내') return false;
  if (hasBundledRealPortrait(player)) return false;
  if (normalizeVirtualRookiePortraitPath(player.licensedPhotoUrl)) return true;
  if (player.kboOfficialId || player.v18SourceId) return false;
  // 게임 중 영입한 육성선수(육성 시장 영입 · 가상 육성 보충)도 구단 합류 시 사진 배정
  if (
    player.acquisitionInfo?.type === '육성선수' &&
    (player.id.startsWith('dev-sign-') || player.id.startsWith('dev-depth-'))
  ) {
    return true;
  }
  if (player.originType !== 'virtual') return false;
  return (
    Boolean(player.rookieInfo) ||
    player.acquisitionInfo?.type === '드래프트' ||
    player.id.includes('-신인-') ||
    player.id.startsWith('draft-')
  );
}

function isPlayerActiveForPortrait(player: Player): boolean {
  return (
    player.rosterTier !== '은퇴' &&
    player.rosterTier !== '제외후보' &&
    player.rosterTier !== '해외이적'
  );
}

function compareDraftPriority(a: Player, b: Player): number {
  const yearA = a.acquisitionInfo?.draftYear ?? a.contract?.startSeason ?? 9999;
  const yearB = b.acquisitionInfo?.draftYear ?? b.contract?.startSeason ?? 9999;
  if (yearA !== yearB) return yearA - yearB;
  const roundA = a.rookieInfo?.round ?? a.acquisitionInfo?.draftRound ?? 99;
  const roundB = b.rookieInfo?.round ?? b.acquisitionInfo?.draftRound ?? 99;
  if (roundA !== roundB) return roundA - roundB;
  const pickA = a.rookieInfo?.pickInRound ?? a.acquisitionInfo?.draftPick ?? 999;
  const pickB = b.rookieInfo?.pickInRound ?? b.acquisitionInfo?.draftPick ?? 999;
  if (pickA !== pickB) return pickA - pickB;
  return a.id.localeCompare(b.id);
}

/**
 * 소속 구단 풀에서 얼굴이 겹치지 않는 가상 신인 프로필 URL 할당
 * - 1순위: 리그 전체(은퇴 포함)에서 한 번도 사용되지 않은 구단 전용 미사용 사진
 * - 2순위: 현역 선수 중 사용되지 않은 구단 전용 사진 (다시즌 경과 후 은퇴 선수분 재활용)
 * - 3순위: 해당 구단 풀의 모든 사진이 현역 선수에게 배정 중이면 null 반환 (현역 얼굴 중복 원천 차단)
 */
export function allocateUniqueVirtualRookiePortraitUrl(
  teamId: TeamId,
  usedByActive: Set<string>,
  usedByAny: Set<string>,
  seedStr: string
): string | null {
  const pool = VIRTUAL_ROOKIE_PORTRAIT_POOLS[teamId];
  if (!pool || pool.length === 0) return null;
  const tiers = [PRIMARY_VIRTUAL_ROOKIE_PORTRAIT_POOLS[teamId] ?? []];
  const pick = (cands: readonly string[]): string | null => {
    if (cands.length === 0) return null;
    const picked = cands[hashSeedString(seedStr) % cands.length];
    usedByActive.add(picked);
    usedByAny.add(picked);
    return picked;
  };

  // 1순위: 한 번도 쓰지 않은 사진 (신규 사진 → 기존 사진 순)
  for (const tier of tiers) {
    const got = pick(tier.filter((u) => !usedByAny.has(u)));
    if (got) return got;
  }
  // 2순위: 현역 선수가 쓰고 있지 않은 사진 (은퇴·방출 선수분 재활용, 신규 사진 → 기존 사진 순)
  for (const tier of tiers) {
    const got = pick(tier.filter((u) => !usedByActive.has(u)));
    if (got) return got;
  }

  return null;
}

/**
 * 단일 가상 신인 선수에게 구단별 비중복 프로필 사진 즉시 배정 (오프시즌 즉시 합류 드래프트용)
 */
export function assignUniqueVirtualRookiePortraitInPlace(
  career: CareerSave,
  player: Player
): boolean {
  if (!isVirtualDraftedRookie(player)) return false;

  const usedByActive = new Set<string>();
  const usedByAny = new Set<string>();
  for (const existing of Object.values(career.players)) {
    if (existing.id === player.id) continue;
    const norm = normalizeVirtualRookiePortraitPath(existing.licensedPhotoUrl);
    if (!norm) continue;
    usedByAny.add(norm);
    if (isPlayerActiveForPortrait(existing)) {
      usedByActive.add(norm);
    }
  }

  // 사용자가 직접 등록한 외부/커스텀 사진은 보존
  if (player.licensedPhotoUrl && !normalizeVirtualRookiePortraitPath(player.licensedPhotoUrl)) {
    return false;
  }
  const currentNorm = normalizeVirtualRookiePortraitPath(player.licensedPhotoUrl);
  if (
    currentNorm &&
    ALL_VIRTUAL_ROOKIE_PORTRAIT_SET.has(currentNorm) &&
    !usedByActive.has(currentNorm)
  ) {
    return false;
  }

  const allocated = allocateUniqueVirtualRookiePortraitUrl(
    player.teamId,
    usedByActive,
    usedByAny,
    `${player.permanentId || player.id}::${player.name}::${player.teamId}`
  );
  if (allocated) {
    player.licensedPhotoUrl = allocated;
    return true;
  }
  if (currentNorm && usedByActive.has(currentNorm)) {
    player.licensedPhotoUrl = undefined;
    return true;
  }
  return false;
}

/**
 * 커리어 내 정식 합류 완료된(`career.players`) 가상 신인 선수들에게
 * 구단별 비중복 프로필 사진을 일괄 보정(시즌 종료 합류 · 기존 세이브 자동 백필 · 중복 해소)합니다.
 * - 시즌 종료 전 합류 대기 중인 `pendingDraftedRookies`는 건드리지 않습니다.
 */
export function ensureVirtualDraftedRookiePortraitsInPlace(career: CareerSave): boolean {
  let changed = false;
  const usedByActive = new Set<string>();
  const usedByAny = new Set<string>();

  const allPlayers = Object.values(career.players);
  for (const p of allPlayers) {
    const norm = normalizeVirtualRookiePortraitPath(p.licensedPhotoUrl);
    if (norm && ALL_VIRTUAL_ROOKIE_PORTRAIT_SET.has(norm)) {
      usedByAny.add(norm);
    }
  }

  const activeRookies = allPlayers
    .filter((p) => isPlayerActiveForPortrait(p) && isVirtualDraftedRookie(p))
    .sort(compareDraftPriority);

  const needsAllocation: Player[] = [];

  // 1패스: 이미 유효하고 현역 내 중복 없는 가상 신인 프로필은 그대로 유지 (이적 후에도 얼굴 보존)
  for (const p of activeRookies) {
    // 사용자가 직접 등록한 외부/커스텀 사진(가상 신인 풀 경로가 아닌 경우)은 보존
    if (p.licensedPhotoUrl && !normalizeVirtualRookiePortraitPath(p.licensedPhotoUrl)) {
      continue;
    }
    const norm = normalizeVirtualRookiePortraitPath(p.licensedPhotoUrl);
    if (norm && ALL_VIRTUAL_ROOKIE_PORTRAIT_SET.has(norm) && !usedByActive.has(norm)) {
      usedByActive.add(norm);
      continue;
    }
    needsAllocation.push(p);
  }

  // 2패스: 미배정 또는 중복 충돌 신인에게 드래프트 순위 우선으로 구단별 비중복 사진 배정
  for (const p of needsAllocation) {
    const allocated = allocateUniqueVirtualRookiePortraitUrl(
      p.teamId,
      usedByActive,
      usedByAny,
      `${p.permanentId || p.id}::${p.name}::${p.teamId}`
    );
    if (allocated) {
      if (p.licensedPhotoUrl !== allocated) {
        p.licensedPhotoUrl = allocated;
        changed = true;
      }
    } else if (p.licensedPhotoUrl) {
      // 모든 구단 사진이 현역 선수에게 배정된 극단적 상황에서는 중복 얼굴 대신 실루엣 유지
      p.licensedPhotoUrl = undefined;
      changed = true;
    }
  }

  return changed;
}
