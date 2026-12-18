/**
 * ZIP 로스터 패치 영구 저장소 (IndexedDB 전용 DB + localStorage 메타 요약 + 메모리 캐시)
 * - 대용량 로고·프로필 사진 포함 ZIP 패치도 localStorage 5MB 한도에 걸리지 않도록 별도 IndexedDB 저장
 * - 기존 세이브 IndexedDB / localStorage 키와 완전히 격리되어 기존 세이브 데이터에 영향 없음
 */
import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../data/kboTeams';
import {
  extractPatchTeamNameMap,
  RosterPatchMeta,
  RosterPatchPackage,
} from '../engine/rosterPatchEngine';
import { setActiveCustomPatchPortraits } from '../engine/playerPortraitEngine';
import { TeamId } from '../types/kbo';
import {
  buildDefaultBrandingRules,
  refreshBrandingTextGuard,
} from '../utils/brandingTextGuard';
import { setActiveCustomTeamLogos } from '../utils/customTeamLogoRegistry';
import { setActiveCustomTeamNames } from '../utils/customTeamNameRegistry';
import { setActiveCustomInaugurationImages } from '../utils/customInaugurationRegistry';
import { setActiveCustomStadiumImages } from '../utils/customStadiumImageRegistry';

const PATCH_IDB_NAME = 'kbo_gm_2027_roster_patch_idb_v1';
const PATCH_IDB_STORE = 'patches';
const PATCH_IDB_KEY = 'active_roster_patch_v1';
const PATCH_META_LS_KEY = 'kbo_gm_2027_roster_patch_meta_v1';

const DEFAULT_TEAM_EXTRAS: Partial<
  Record<TeamId, { stadium: string; primaryColor: string; secondaryColor: string }>
> = Object.fromEntries(
  STANDARD_TEAM_IDS.map((tid) => [
    tid,
    {
      stadium: KBO_TEAMS[tid].stadium,
      primaryColor: KBO_TEAMS[tid].primaryColor,
      secondaryColor: KBO_TEAMS[tid].secondaryColor,
    },
  ])
);

let activePatchCache: RosterPatchPackage | null = null;
let hydratedOnce = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

function openPatchDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(PATCH_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PATCH_IDB_STORE)) {
          db.createObjectStore(PATCH_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetPatch(): Promise<RosterPatchPackage | null> {
  const db = await openPatchDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PATCH_IDB_STORE, 'readonly');
      const store = tx.objectStore(PATCH_IDB_STORE);
      const req = store.get(PATCH_IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as RosterPatchPackage | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbPutPatch(patch: RosterPatchPackage): Promise<boolean> {
  const db = await openPatchDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PATCH_IDB_STORE, 'readwrite');
      const store = tx.objectStore(PATCH_IDB_STORE);
      store.put(patch, PATCH_IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbDeletePatch(): Promise<void> {
  const db = await openPatchDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PATCH_IDB_STORE, 'readwrite');
      tx.objectStore(PATCH_IDB_STORE).delete(PATCH_IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function saveMetaToLocalStorage(meta: RosterPatchMeta | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!meta) window.localStorage.removeItem(PATCH_META_LS_KEY);
    else window.localStorage.setItem(PATCH_META_LS_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota errors
  }
}

export function loadRosterPatchMetaSync(): RosterPatchMeta | null {
  if (activePatchCache) return activePatchCache.meta;
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(PATCH_META_LS_KEY);
    return raw ? (JSON.parse(raw) as RosterPatchMeta) : null;
  } catch {
    return null;
  }
}

/**
 * 활성 로스터 패치의 시각 요소(구단명·구장명·컬러·로고·프로필 사진·브랜딩 가드)를 전역 동기화
 */
export function applyActiveRosterPatchVisuals(patch: RosterPatchPackage | null): void {
  // 구장명/팀 컬러 기본값 복원 후 패치 오버라이드 반영
  for (const tid of STANDARD_TEAM_IDS) {
    const def = DEFAULT_TEAM_EXTRAS[tid];
    if (!def) continue;
    const ov = patch?.teams?.[tid];
    KBO_TEAMS[tid].stadium = ov?.stadium?.trim() || def.stadium;
    KBO_TEAMS[tid].primaryColor = ov?.primaryColor?.trim() || def.primaryColor;
    KBO_TEAMS[tid].secondaryColor = ov?.secondaryColor?.trim() || def.secondaryColor;
  }

  setActiveCustomTeamNames(patch ? extractPatchTeamNameMap(patch) : null);
  setActiveCustomTeamLogos(patch?.clubLogos ?? null);
  setActiveCustomPatchPortraits(patch?.portraits ?? null);
  setActiveCustomInaugurationImages(patch?.inaugurationImages ?? null);
  setActiveCustomStadiumImages(patch?.stadiumImages ?? null);

  if (patch?.brandingRules && patch.brandingRules.length > 0) {
    refreshBrandingTextGuard(patch.brandingRules);
  } else if (patch?.disableVirtualBranding) {
    refreshBrandingTextGuard([]);
  } else {
    refreshBrandingTextGuard(buildDefaultBrandingRules());
  }
}

export function getActiveRosterPatch(): RosterPatchPackage | null {
  return activePatchCache;
}

export async function hydrateActiveRosterPatch(): Promise<RosterPatchPackage | null> {
  if (hydratedOnce) return activePatchCache;
  hydratedOnce = true;
  const loaded = await idbGetPatch();
  activePatchCache = loaded;
  saveMetaToLocalStorage(loaded?.meta ?? null);
  if (loaded) {
    applyActiveRosterPatchVisuals(loaded);
  }
  notifyListeners();
  return loaded;
}

export async function saveActiveRosterPatch(patch: RosterPatchPackage): Promise<void> {
  activePatchCache = patch;
  hydratedOnce = true;
  await idbPutPatch(patch);
  saveMetaToLocalStorage(patch.meta);
  applyActiveRosterPatchVisuals(patch);
  notifyListeners();
}

export async function clearActiveRosterPatch(): Promise<void> {
  activePatchCache = null;
  hydratedOnce = true;
  await idbDeletePatch();
  saveMetaToLocalStorage(null);
  applyActiveRosterPatchVisuals(null);
  notifyListeners();
}

export function subscribeRosterPatch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
