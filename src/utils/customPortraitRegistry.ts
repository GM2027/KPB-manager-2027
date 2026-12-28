import {
  extractNormalizedPortraitRelNoExt,
  normalizePortraitPatchPathKey,
  resolveHashedVirtualPortraitPaths,
} from '../data/portraitPatchHashIndex';

let activeDirectMap: Record<string, string> = {};
let activeAliasMap: Record<string, string> = {};
let activeBlobUrls: string[] = [];
let activeCount = 0;
let version = 0;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  version += 1;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

function revokeActiveBlobUrls(): void {
  if (activeBlobUrls.length === 0) return;
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    for (const url of activeBlobUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore revoke errors
      }
    }
  }
  activeBlobUrls = [];
}

/**
 * ZIP 로스터 패치에서 가져온 선수 프로필 사진(Data URL / Blob / 별칭)을 전역 등록합니다.
 * - 브라우저 환경의 대용량 Blob 맵은 Object URL로 변환해 V8 힙 부담 없이 즉시 표시합니다.
 * - 패치 교체·해제 시 이전 Object URL을 자동 해제(revoke)해 메모리 누수를 방지합니다.
 */
export function setActiveCustomPatchPortraits(
  portraits?: Record<string, string> | null,
  aliases?: Record<string, string> | null,
  blobs?: Record<string, Blob> | null
): void {
  revokeActiveBlobUrls();

  const nextDirect: Record<string, string> = portraits ? { ...portraits } : {};
  const nextAliases: Record<string, string> = aliases ? { ...aliases } : {};

  if (blobs && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    for (const [key, blob] of Object.entries(blobs)) {
      if (!blob) continue;
      const objUrl = URL.createObjectURL(blob);
      activeBlobUrls.push(objUrl);
      nextDirect[key] = objUrl;
    }
  }

  // path:: 키에 대해 해시 기반 가상 경로 별칭이 누락되어 있으면 자동 보강 (구버전 패치·직접 등록 호환)
  for (const key of Object.keys(nextDirect)) {
    if (!key.startsWith('path::')) continue;
    const relNoExt = key.slice('path::'.length);
    for (const vRel of resolveHashedVirtualPortraitPaths(relNoExt)) {
      const vKey = `path::${vRel}`;
      if (!nextDirect[vKey] && !nextAliases[vKey]) {
        nextAliases[vKey] = key;
      }
    }
  }

  activeDirectMap = nextDirect;
  activeAliasMap = nextAliases;
  activeCount = Object.keys(nextDirect).length;
  notifyListeners();
}

export function hasActiveCustomPatchPortraits(): boolean {
  return activeCount > 0;
}

export function getCustomPatchPortraitsVersion(): number {
  return version;
}

export function subscribeCustomPatchPortraits(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function lookupCustomPatchPortraitByKey(key: string | null | undefined): string | null {
  if (activeCount === 0 || !key) return null;
  const direct = activeDirectMap[key];
  if (direct) return direct;
  const targetKey = activeAliasMap[key];
  if (targetKey) {
    const aliased = activeDirectMap[targetKey];
    if (aliased) return aliased;
  }
  return null;
}

/** 키가 가리키는 실제 사진의 키 (별칭이면 원본 키). 없으면 null */
export function resolveCustomPatchPortraitTargetKey(key: string): string | null {
  if (activeDirectMap[key]) return key;
  const target = activeAliasMap[key];
  return target && activeDirectMap[target] ? target : null;
}

/** 패치가 바뀔 때마다 새로 만들어지는 객체 (패치별 계산 결과 캐시용) */
export function getCustomPatchPortraitsToken(): object {
  return activeDirectMap;
}

export function lookupCustomPatchPortraitByKeys(
  keys: readonly (string | null | undefined)[]
): string | null {
  if (activeCount === 0) return null;
  for (const k of keys) {
    const hit = lookupCustomPatchPortraitByKey(k);
    if (hit) return hit;
  }
  return null;
}

/**
 * 번들 프로필 경로(`/portraits/kbo/...`, `/portraits/ulsan/...`, `/portraits/virtual/rookies/...`,
 * `/portraits/virtual-team/...`)에 대응하는 ZIP 패치 프로필 이미지를 조회합니다.
 */
export function lookupCustomPatchPortraitByPath(
  rawUrlOrPath: string | null | undefined
): string | null {
  if (activeCount === 0 || !rawUrlOrPath) return null;
  const pathKey = normalizePortraitPatchPathKey(rawUrlOrPath);
  if (!pathKey) return null;
  const direct = lookupCustomPatchPortraitByKey(pathKey);
  if (direct) return direct;

  const relNoExt = extractNormalizedPortraitRelNoExt(rawUrlOrPath);
  if (relNoExt) {
    for (const vRel of resolveHashedVirtualPortraitPaths(relNoExt)) {
      const hashedHit = lookupCustomPatchPortraitByKey(`path::${vRel}`);
      if (hashedHit) return hashedHit;
    }
  }
  return null;
}
