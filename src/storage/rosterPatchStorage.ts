/**
 * ZIP 로스터 패치 영구 저장소 (IndexedDB 전용 DB + localStorage 메타 요약 + 메모리 캐시)
 * - 대용량 로고·프로필 사진 포함 ZIP 패치도 localStorage 5MB 한도에 걸리지 않도록 별도 IndexedDB 저장
 * - 기존 세이브 IndexedDB / localStorage 키와 완전히 격리되어 기존 세이브 데이터에 영향 없음
 */
import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../data/kboTeams';
import {
  extractPatchHistoryNames,
  extractPatchTeamNameMap,
  RosterPatchMeta,
  RosterPatchPackage,
} from '../engine/rosterPatchEngine';
import { setActiveCustomPatchPortraits } from '../engine/playerPortraitEngine';
import { TeamId } from '../types/kbo';
import { refreshBrandingTextGuard } from '../utils/brandingTextGuard';
import { setActiveCustomTeamLogos } from '../utils/customTeamLogoRegistry';
import { setActiveCustomTeamNames } from '../utils/customTeamNameRegistry';
import { setActiveCustomInaugurationImages } from '../utils/customInaugurationRegistry';
import { setActiveCustomStadiumImages } from '../utils/customStadiumImageRegistry';
import { setActiveCustomAwardIcons } from '../utils/customAwardIconRegistry';
import { setActiveCustomClubSelectImage } from '../utils/customClubSelectImageRegistry';
import { setActiveCustomOverseasClubs } from '../utils/customOverseasClubRegistry';
import { setActiveCustomHistoryNames } from '../utils/customHistoryNameRegistry';

const PATCH_IDB_NAME = 'kbo_gm_2027_roster_patch_idb_v1';
const PATCH_IDB_VERSION = 2;
const PATCH_IDB_STORE = 'patches';
const PATCH_PORTRAIT_BLOB_STORE = 'patch_portrait_blobs';
const PATCH_IDB_KEY = 'active_roster_patch_v1';
const PATCH_META_LS_KEY = 'kbo_gm_2027_roster_patch_meta_v1';
const BLOB_TX_CHUNK_SIZE = 150;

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
      const req = indexedDB.open(PATCH_IDB_NAME, PATCH_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PATCH_IDB_STORE)) {
          db.createObjectStore(PATCH_IDB_STORE);
        }
        if (!db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)) {
          db.createObjectStore(PATCH_PORTRAIT_BLOB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbReadAllPortraitBlobs(db: IDBDatabase): Promise<Record<string, Blob>> {
  if (!db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)) return {};
  return new Promise((resolve) => {
    const out: Record<string, Blob> = {};
    try {
      const tx = db.transaction(PATCH_PORTRAIT_BLOB_STORE, 'readonly');
      const store = tx.objectStore(PATCH_PORTRAIT_BLOB_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && cursor.value instanceof Blob) {
            out[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}

async function idbGetPatch(): Promise<RosterPatchPackage | null> {
  const db = await openPatchDb();
  if (!db) return null;
  try {
    const patch = await new Promise<RosterPatchPackage | null>((resolve) => {
      try {
        const tx = db.transaction(PATCH_IDB_STORE, 'readonly');
        const store = tx.objectStore(PATCH_IDB_STORE);
        const req = store.get(PATCH_IDB_KEY);
        req.onsuccess = () => resolve((req.result as RosterPatchPackage | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (!patch) return null;
    const blobs = await idbReadAllPortraitBlobs(db);
    if (Object.keys(blobs).length > 0) {
      patch.portraitBlobs = blobs;
    }
    return patch;
  } finally {
    db.close();
  }
}

async function idbPutPatch(
  patch: RosterPatchPackage,
  onProgress?: (done: number, total: number) => void
): Promise<boolean> {
  const db = await openPatchDb();
  if (!db) return false;
  try {
    // 1) 메인 패치 레코드 저장 (대용량 portraitBlobs는 별도 오브젝트 스토어로 분리해 Chromium 단일 레코드 IPC 한도 회피)
    const { portraitBlobs, ...lightweightPatch } = patch;
    const mainOk = await new Promise<boolean>((resolve) => {
      try {
        const stores = db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)
          ? [PATCH_IDB_STORE, PATCH_PORTRAIT_BLOB_STORE]
          : [PATCH_IDB_STORE];
        const tx = db.transaction(stores, 'readwrite');
        tx.objectStore(PATCH_IDB_STORE).put(lightweightPatch, PATCH_IDB_KEY);
        if (db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)) {
          tx.objectStore(PATCH_PORTRAIT_BLOB_STORE).clear();
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (!mainOk) return false;

    // 2) 대용량 프로필 Blob 자산을 청크 단위 트랜잭션으로 저장
    const blobEntries = portraitBlobs ? Object.entries(portraitBlobs) : [];
    if (blobEntries.length > 0 && db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)) {
      const total = blobEntries.length;
      for (let offset = 0; offset < total; offset += BLOB_TX_CHUNK_SIZE) {
        const slice = blobEntries.slice(offset, offset + BLOB_TX_CHUNK_SIZE);
        const chunkOk = await new Promise<boolean>((resolve) => {
          try {
            const tx = db.transaction(PATCH_PORTRAIT_BLOB_STORE, 'readwrite');
            const store = tx.objectStore(PATCH_PORTRAIT_BLOB_STORE);
            for (const [key, blob] of slice) {
              store.put(blob, key);
            }
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch {
            resolve(false);
          }
        });
        if (!chunkOk) return false;
        onProgress?.(Math.min(total, offset + slice.length), total);
      }
    }
    return true;
  } finally {
    db.close();
  }
}

async function idbDeletePatch(): Promise<void> {
  const db = await openPatchDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      try {
        const stores = db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)
          ? [PATCH_IDB_STORE, PATCH_PORTRAIT_BLOB_STORE]
          : [PATCH_IDB_STORE];
        const tx = db.transaction(stores, 'readwrite');
        tx.objectStore(PATCH_IDB_STORE).delete(PATCH_IDB_KEY);
        if (db.objectStoreNames.contains(PATCH_PORTRAIT_BLOB_STORE)) {
          tx.objectStore(PATCH_PORTRAIT_BLOB_STORE).clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } finally {
    db.close();
  }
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
  setActiveCustomPatchPortraits(
    patch?.portraits ?? null,
    patch?.portraitAliases ?? null,
    patch?.portraitBlobs ?? null
  );
  setActiveCustomInaugurationImages(patch?.inaugurationImages ?? null);
  setActiveCustomStadiumImages(patch?.stadiumImages ?? null);
  setActiveCustomAwardIcons(patch?.awardIcons ?? null);
  setActiveCustomClubSelectImage(patch?.clubSelectImage ?? null);
  setActiveCustomHistoryNames(extractPatchHistoryNames(patch));
  // 아래 브랜딩 가드 갱신 때 해외 구단명도 함께 다시 그려지도록 먼저 설정
  setActiveCustomOverseasClubs(patch?.overseasClubs ?? null, patch?.overseasClubLogos ?? null);

  if (patch?.brandingRules && patch.brandingRules.length > 0) {
    refreshBrandingTextGuard(patch.brandingRules);
  } else if (patch?.disableVirtualBranding) {
    refreshBrandingTextGuard([]);
  } else {
    refreshBrandingTextGuard();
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

export async function saveActiveRosterPatch(
  patch: RosterPatchPackage,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  activePatchCache = patch;
  hydratedOnce = true;
  await idbPutPatch(patch, onProgress);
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
