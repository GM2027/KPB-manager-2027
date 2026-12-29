import { setActiveCustomTeamNames } from '../utils/customTeamNameRegistry';
import { syncVirtualForeignTeamPortraitsInPlace } from '../data/virtualForeignTeamPortraits';
import { createPreservedHanwhaCareer } from '../data/masterImport';
import {
  deduplicateAllTeamsUniformNumbersInPlace,
  sanitizePlayerAgeAndServiceYearsInPlace,
} from '../data/playerMetadata';
import { sanitizeCareerOvrPotInPlace } from '../data/v18Importer';
import { ensureVirtualForeignPortraitsInPlace } from '../data/virtualForeignPortraits';
import { ensureVirtualDraftedRookiePortraitsInPlace } from '../data/virtualRookiePortraits';
import { ensureBenchCoachesInPlace } from '../data/coachesData';
import { ensureAmateurAndOverseasStateInPlace } from '../engine/amateurOverseasEngine';
import { normalizeGameDayActiveInPlace } from '../engine/expansionRules';
import { ensureClubFinancesInPlace } from '../engine/clubFinancesEngine';
import { ensureDeepFranchiseState } from '../engine/deepFranchise';
import { sanitizeDepartedPlayersInPlace } from '../engine/departedPlayerCleanup';
import {
  reconcileNationalTeamMilitaryExemptionsInPlace,
  syncMlbExportsWithOverseasInPlace,
} from '../engine/franchiseSystems';
import { ensureLeagueAcquisitionsInPlace } from '../engine/leagueAcquisitionsEngine';
import { ensureGlobalPlayerRegistryInPlace } from '../engine/playerRegistry';
import { migrateAndValidateCareerSave } from '../engine/salaryCapEngine';
import { computeStandings } from '../engine/stats';
import { AppSettings, CareerSave, GamePhase, LeagueMode, TeamId } from '../types/kbo';
import { getActiveTeamIds, isExpansionCareer, KBO_TEAMS } from '../data/kboTeams';
import { syncExpansionClubIdentity } from '../utils/expansionClubSync';
import { compressSavePayload, decompressSavePayload } from './saveCompression';
import { serializeCareerInSlices, yieldToMain } from './careerSerializer';

const LEGACY_CAREERS_KEY = 'kbo_gm_2026_careers_v1';
const LEGACY_BACKUPS_KEY = 'kbo_gm_2026_backups_v1';
const INDEX_V2_KEY = 'kbo_gm_2026_index_v2';
const SLOT_V2_PREFIX = 'kbo_gm_2026_slot_v2_';
const BACKUP_V2_PREFIX = 'kbo_gm_2026_backup_v2_';
const SETTINGS_KEY = 'kbo_gm_2026_settings_v1';
const LAST_PLAYED_KEY = 'kbo_gm_2026_last_played_v1';

export const MAX_AUTO_SAVE_BACKUPS = 3;
const IDB_NAME = 'kbo_gm_2027_storage_idb_v1';
const IDB_VERSION = 2;
const IDB_STORE_CAREERS = 'careers';
const IDB_STORE_AUTO_BACKUPS = 'auto_backups';
const MANUAL_SLOT_PREFIX = 'manual_slot__';
const AUTO_SLOT_PREFIX = 'auto_slot__';

export type SaveSlotKind = 'manual' | 'auto';

export interface SaveCareerOptions {
  mode?: SaveSlotKind;
  skipAutoBackup?: boolean;
  skipUpdateLastPlayed?: boolean;
}

export interface CareerSummaryItem {
  careerId: string;
  label: string;
  gmName: string;
  playerTeamId: TeamId;
  season: number;
  phase: GamePhase;
  rank: number | null;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  totalRegularGames: number;
  cashBalanceBillion: number | null;
  version: string;
  updatedAt: string;
  isPreservedMaster: boolean;
  isArchived: boolean;
  isLastPlayed?: boolean;
  slotKind?: SaveSlotKind;
  compressedBytes?: number;
  leagueMode?: LeagueMode;
  customClubName?: string;
  customClubShortName?: string;
}

export interface AutoBackupRecord {
  backupKey: string;
  careerId: string;
  storageFormat?: 'compressed_v2' | 'gzip_v3' | 'raw_json_v3';
  payload: string | Uint8Array;
  updatedAt: string;
  version: string;
  season: number;
  gamesPlayed: number;
  totalRegularGames: number;
  compressedBytes: number;
}

interface IdbCompressedCareerRecord {
  careerId: string;
  storageFormat: 'compressed_v2' | 'gzip_v3' | 'raw_json_v3';
  slotKind: SaveSlotKind;
  payload: string | Uint8Array;
  updatedAt: string;
  rawBytes: number;
  compressedBytes: number;
}

export interface StorageUsageReport {
  storageBackend: 'IndexedDB + 압축' | 'LocalStorage + 압축';
  indexedDbAvailable: boolean;
  indexedDbBytes: number;
  localStorageBytes: number;
  localStorageEstimatedLimitBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
  totalSlotCount: number;
  manualSlotCount: number;
  autoSlotCount: number;
  autoBackupCount: number;
  maxAutoBackupsPerCareer: number;
  perSlotBytes: Record<string, number>;
}

// In-memory cache synced with IndexedDB + localStorage (guarantees fast reads & fallback)
const memoryCareersCache = new Map<string, CareerSave>();
const memoryAutoBackupsCache = new Map<string, AutoBackupRecord[]>();
const memoryAutoBackupSnapshotsCache = new Map<string, CareerSave[]>();
const memorySlotBytes = new Map<string, number>();
const memoryCompressedCache = new Map<
  string,
  {
    signature: string;
    inputSignature?: string;
    compressed: string;
    rawBytes: number;
    compressedBytes: number;
  }
>();
let legacyMigrated = false;
let lastSaveErrorMessage: string | null = null;
type StorageErrorListener = (message: string, careerId?: string) => void;
const storageErrorListeners = new Set<StorageErrorListener>();

export function subscribeStorageErrors(listener: StorageErrorListener): () => void {
  storageErrorListeners.add(listener);
  return () => {
    storageErrorListeners.delete(listener);
  };
}

function notifyStorageError(message: string, careerId?: string): void {
  lastSaveErrorMessage = message;
  for (const listener of storageErrorListeners) {
    try {
      listener(message, careerId);
    } catch {
      // ignore listener errors
    }
  }
}
let cachedCareerIdbPromise: Promise<IDBDatabase | null> | null = null;
let idbHydrationPromise: Promise<number> | null = null;
const idbConfirmedCareerIds = new Set<string>();
const slotMutationEpoch = new Map<string, number>();
/** 삭제된 슬롯 표시 — 진행 중이던 저장이 삭제된 슬롯을 되살리지 않도록 확인 */
const slotDeletionCount = new Map<string, number>();
/** 슬롯별 저장 작업은 순서대로 실행 (먼저 시작한 저장은 끝까지 기록해 연속 저장 중에도 진행 상황이 남도록 함) */
const slotPersistChain = new Map<string, Promise<void>>();

function bumpSlotEpoch(careerId: string): number {
  const next = (slotMutationEpoch.get(careerId) ?? 0) + 1;
  slotMutationEpoch.set(careerId, next);
  return next;
}

interface PendingIdbSaveTask {
  career: CareerSave;
  mode: SaveSlotKind;
  epoch: number;
  isNewSlot?: boolean;
  backupSnapshots?: CareerSave[];
  skipAutoBackup?: boolean;
}

const pendingIdbSaveTasks = new Map<string, PendingIdbSaveTask>();
const inFlightIdbSaveTasks = new Map<string, PendingIdbSaveTask>();
let pendingIdbFlushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingIdbSince: number | null = null;
const IDB_SAVE_DEBOUNCE_MS = 450;
/** 저장 요청이 쉬지 않고 이어져도 이 시간 안에는 반드시 기록 */
const IDB_SAVE_MAX_WAIT_MS = 3000;
const IDB_OPEN_TIMEOUT_MS = 8000;
let lifecycleFlushHooksInstalled = false;

function buildCareerCompressionSignature(c: CareerSave): string {
  return `${c.careerId}|${c.version}|${c.updatedAt ?? ''}|${c.season}|${c.phase}|${c.gamesPlayed}|${c.gamesLedger?.length ?? 0}`;
}

let idbOpenFailed = false;

function isBrowserAsyncIdbMode(): boolean {
  return typeof window !== 'undefined' && hasIndexedDb() && !idbOpenFailed;
}

async function gzipPartsAsync(parts: string[]): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || typeof TextEncoder === 'undefined') return null;
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    const encoder = new TextEncoder();
    let rawByteCount = 0;
    const readPromise = new Response(cs.readable).arrayBuffer();
    const writeAll = async () => {
      // 약 25만 자씩 압축하고 매번 화면에 양보
      let buffered = '';
      for (let i = 0; i < parts.length; i++) {
        buffered += parts[i];
        if (buffered.length < 250_000 && i < parts.length - 1) continue;
        const chunk = encoder.encode(buffered);
        rawByteCount += chunk.byteLength;
        await writer.write(chunk);
        buffered = '';
        await yieldToMain();
      }
      await writer.close();
    };
    const [, buf] = await Promise.all([writeAll(), readPromise]);
    const bytes = new Uint8Array(buf);
    // 기존 세이브를 덮어쓰기 전에 압축본이 끝까지 풀리는지 확인 (실패 시 비압축으로 저장)
    return (await countGunzippedBytes(bytes)) === rawByteCount ? bytes : null;
  } catch {
    return null;
  }
}

/** 압축본을 풀어 전체 바이트 수를 확인 (손상 시 -1) */
async function countGunzippedBytes(bytes: Uint8Array): Promise<number> {
  if (typeof DecompressionStream === 'undefined') return -1;
  try {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const writePromise = writer
      .write(copy)
      .then(() => writer.close())
      .catch(() => {});
    const reader = ds.readable.getReader();
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
    }
    await writePromise;
    return total;
  } catch {
    return -1;
  }
}

async function gunzipBytesAsync(bytes: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const writePromise = writer
      .write(copy)
      .then(() => writer.close())
      .catch(() => {});
    const readPromise = new Response(ds.readable).text();
    const [, text] = await Promise.all([writePromise, readPromise]);
    return text;
  } catch {
    return null;
  }
}

async function decodeStoredCareerPayloadAsync(raw: unknown): Promise<CareerSave | null> {
  try {
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      if (obj.storageFormat === 'gzip_v3' && obj.payload instanceof Uint8Array) {
        const text = await gunzipBytesAsync(obj.payload);
        if (!text) return null;
        return JSON.parse(text) as CareerSave;
      }
      if (obj.storageFormat === 'raw_json_v3' && typeof obj.payload === 'string') {
        return JSON.parse(obj.payload) as CareerSave;
      }
    }
    return decodeStoredCareerPayload(raw);
  } catch {
    return null;
  }
}

function rollbackFailedNewSlot(cid: string, epoch: number): void {
  if (slotMutationEpoch.get(cid) !== epoch) return;
  memoryCareersCache.delete(cid);
  memorySlotBytes.delete(cid);
  memoryCompressedCache.delete(cid);
  idbConfirmedCareerIds.delete(cid);
  const idxRollback = readIndexV2();
  if (idxRollback[cid]) {
    delete idxRollback[cid];
    writeIndexV2(idxRollback);
  }
  if (hasLocalStorage() && getLastPlayedCareerId() === cid) {
    try {
      localStorage.removeItem(LAST_PLAYED_KEY);
    } catch {
      // ignore
    }
  }
}

function persistTaskToIdbAsync(task: PendingIdbSaveTask): Promise<void> {
  const cid = task.career.careerId;
  inFlightIdbSaveTasks.set(cid, task);
  const run = (slotPersistChain.get(cid) ?? Promise.resolve()).then(() => runPersistTask(task));
  slotPersistChain.set(cid, run);
  void run.finally(() => {
    if (slotPersistChain.get(cid) === run) slotPersistChain.delete(cid);
  });
  return run;
}

async function runPersistTask(task: PendingIdbSaveTask): Promise<void> {
  const cid = task.career.careerId;
  const deletionCount = slotDeletionCount.get(cid) ?? 0;
  const wasDeleted = () => (slotDeletionCount.get(cid) ?? 0) !== deletionCount;
  try {
    // 아직 시작 전인데 더 새로운 저장이 있으면 그쪽에 맡기고, 시작한 뒤에는 끝까지 기록
    if (slotMutationEpoch.get(cid) !== task.epoch) return;
    // 화면이 멈추지 않도록 직렬화를 잘게 나눠 실행
    const jsonParts = await serializeCareerInSlices(task.career);
    if (wasDeleted()) return;
    const rawBytes = jsonParts.reduce((sum, part) => sum + part.length * 2, 0);
    const gz = await gzipPartsAsync(jsonParts);
    if (wasDeleted()) return;
    const payload: string | Uint8Array = gz ?? jsonParts.join('');
    const storageFormat: IdbCompressedCareerRecord['storageFormat'] = gz ? 'gzip_v3' : 'raw_json_v3';
    const compressedBytes = gz ? gz.byteLength : rawBytes;

    memorySlotBytes.set(cid, compressedBytes);
    const idbWritten = await writeCompressedCareerToIdb(
      {
        careerId: cid,
        storageFormat,
        slotKind: task.mode,
        payload,
        updatedAt: task.career.updatedAt,
        rawBytes,
        compressedBytes,
      },
      task.epoch
    );
    if (wasDeleted()) {
      if (!memoryCareersCache.has(cid)) deleteCareerAndBackupsFromIdb(cid);
      return;
    }

    // Rolling auto-save backups in IndexedDB (async, non-blocking; preserves all rapid snapshots up to MAX_AUTO_SAVE_BACKUPS)
    if (task.mode === 'auto' && task.backupSnapshots && task.backupSnapshots.length > 0 && !task.skipAutoBackup) {
      const newRecords: AutoBackupRecord[] = [];
      for (const snap of task.backupSnapshots.slice(0, MAX_AUTO_SAVE_BACKUPS)) {
        const snapParts = await serializeCareerInSlices(snap);
        if (wasDeleted()) return;
        const snapGz = await gzipPartsAsync(snapParts);
        if (wasDeleted()) return;
        const snapPayload: string | Uint8Array = snapGz ?? snapParts.join('');
        const snapBytes = snapGz
          ? snapGz.byteLength
          : snapParts.reduce((sum, part) => sum + part.length * 2, 0);
        newRecords.push({
          backupKey: `${cid}__auto_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
          careerId: cid,
          storageFormat: snapGz ? 'gzip_v3' : 'raw_json_v3',
          payload: snapPayload,
          updatedAt: snap.updatedAt || new Date().toISOString(),
          version: snap.version,
          season: snap.season,
          gamesPlayed: snap.gamesPlayed,
          totalRegularGames: snap.totalRegularGames,
          compressedBytes: snapBytes,
        });
      }
      const existing = memoryAutoBackupsCache.get(cid) ?? [];
      const seenSig = new Set<string>();
      const mergedList: AutoBackupRecord[] = [];
      for (const rec of [...newRecords, ...existing]) {
        const sig = `${rec.updatedAt}|${rec.version}|${rec.gamesPlayed}`;
        if (seenSig.has(sig)) continue;
        seenSig.add(sig);
        mergedList.push(rec);
        if (mergedList.length >= MAX_AUTO_SAVE_BACKUPS) break;
      }
      memoryAutoBackupsCache.set(cid, mergedList);
      syncAutoBackupsToIdb(cid, mergedList);
    }
    // 기록하는 동안 더 새로운 저장이 들어왔으면 이후 정리·비상 저장은 그 작업이 담당
    if (slotMutationEpoch.get(cid) !== task.epoch) return;

    // Fallback to localStorage if IndexedDB write failed so progress is never silently lost
    if (!idbWritten) {
      let fallbackOk = false;
      if (hasLocalStorage()) {
        try {
          const packedFallback = serializeAndCompressCareerChecked(task.career);
          fallbackOk = writeCompressedPayloadToLocalStorageSafe(
            `${SLOT_V2_PREFIX}${cid}`,
            packedFallback.compressed,
            cid,
            false
          );
        } catch {
          fallbackOk = false;
        }
      }
      if (!fallbackOk) {
        if (task.isNewSlot) {
          rollbackFailedNewSlot(cid, task.epoch);
        }
        notifyStorageError(
          'IndexedDB 및 브라우저 저장공간 쓰기에 실패했습니다. JSON 내보내기로 백업해 주세요.',
          cid
        );
      }
      return;
    }

    // Keep localStorage clean ONLY for the specific slot that just committed to IDB (never wipe other slots' fallback copies!)
    if (idbWritten && hasLocalStorage()) {
      pruneLocalStorageBackupsForCareer(cid, 0);
      try {
        localStorage.removeItem(`${SLOT_V2_PREFIX}${cid}`);
      } catch {
        // ignore cleanup error
      }
    }
  } catch {
    // Attempt synchronous localStorage fallback before giving up
    let fallbackOk = false;
    if (hasLocalStorage()) {
      try {
        if (slotMutationEpoch.get(cid) === task.epoch) {
          const packedFallback = serializeAndCompressCareerChecked(task.career);
          fallbackOk = writeCompressedPayloadToLocalStorageSafe(
            `${SLOT_V2_PREFIX}${cid}`,
            packedFallback.compressed,
            cid,
            false
          );
        }
      } catch {
        fallbackOk = false;
      }
    }
    if (!fallbackOk && slotMutationEpoch.get(cid) === task.epoch) {
      if (task.isNewSlot) {
        rollbackFailedNewSlot(cid, task.epoch);
      }
      notifyStorageError(
        '브라우저 저장 중 오류가 발생했습니다. JSON 내보내기로 백업해 주세요.',
        cid
      );
    }
  } finally {
    if (inFlightIdbSaveTasks.get(cid)?.epoch === task.epoch) {
      inFlightIdbSaveTasks.delete(cid);
    }
  }
}

function flushPendingIdbSavesNow(syncFallbackForUnload = false): void {
  if (pendingIdbFlushTimer !== null) {
    clearTimeout(pendingIdbFlushTimer);
    pendingIdbFlushTimer = null;
  }
  pendingIdbSince = null;
  const batch = Array.from(pendingIdbSaveTasks.values());
  pendingIdbSaveTasks.clear();

  if (syncFallbackForUnload && hasLocalStorage()) {
    // 이미 디스패치된 비동기 IDB 저장(수동 저장·신규 생성·임포트 등)과 대기 중 작업 모두 언로드 전 동기 localStorage 백업 기록
    const unloadTargets = new Map<string, PendingIdbSaveTask>();
    for (const [k, t] of inFlightIdbSaveTasks.entries()) {
      if (slotMutationEpoch.get(k) === t.epoch) unloadTargets.set(k, t);
    }
    for (const t of batch) {
      if (slotMutationEpoch.get(t.career.careerId) === t.epoch) {
        unloadTargets.set(t.career.careerId, t);
      }
    }
    for (const t of unloadTargets.values()) {
      try {
        const packed = serializeAndCompressCareerChecked(t.career);
        writeCompressedPayloadToLocalStorageSafe(
          `${SLOT_V2_PREFIX}${t.career.careerId}`,
          packed.compressed,
          t.career.careerId,
          false
        );
      } catch {
        // best-effort unload safeguard
      }
    }
  }

  for (const task of batch) {
    void persistTaskToIdbAsync(task);
  }
}

function installLifecycleFlushHooksOnce(): void {
  if (lifecycleFlushHooksInstalled || typeof window === 'undefined') return;
  lifecycleFlushHooksInstalled = true;
  const unloadFlushHandler = () => {
    flushPendingIdbSavesNow(true);
  };
  window.addEventListener('pagehide', unloadFlushHandler);
  window.addEventListener('beforeunload', unloadFlushHandler);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingIdbSavesNow(true);
    });
  }
}

function scheduleIdbBackgroundSave(task: PendingIdbSaveTask, immediate = false): void {
  installLifecycleFlushHooksOnce();
  const cid = task.career.careerId;
  const prevTask = pendingIdbSaveTasks.get(cid);
  const inFlightTask = inFlightIdbSaveTasks.get(cid);
  const combinedSnaps: CareerSave[] = [];
  if (task.mode === 'auto' && !task.skipAutoBackup) {
    const seenSig = new Set<string>();
    const rawSnaps = [
      ...(task.backupSnapshots ?? []),
      ...(prevTask?.backupSnapshots ?? []),
      ...(inFlightTask && inFlightTask.epoch !== task.epoch ? (inFlightTask.backupSnapshots ?? []) : []),
    ];
    for (const s of rawSnaps) {
      const sig = `${s.updatedAt ?? ''}|${s.version}|${s.gamesPlayed}`;
      if (seenSig.has(sig)) continue;
      seenSig.add(sig);
      combinedSnaps.push(s);
      if (combinedSnaps.length >= MAX_AUTO_SAVE_BACKUPS) break;
    }
  }
  const mergedTask: PendingIdbSaveTask =
    combinedSnaps.length > 0 ? { ...task, backupSnapshots: combinedSnaps } : task;
  pendingIdbSaveTasks.set(cid, mergedTask);
  if (immediate) {
    flushPendingIdbSavesNow();
    return;
  }
  if (pendingIdbFlushTimer !== null) {
    clearTimeout(pendingIdbFlushTimer);
  }
  // 연속 저장 시 대기 시간이 계속 초기화되어 아무것도 기록되지 않는 문제 방지
  const now = Date.now();
  pendingIdbSince ??= now;
  const delay = Math.min(IDB_SAVE_DEBOUNCE_MS, Math.max(0, pendingIdbSince + IDB_SAVE_MAX_WAIT_MS - now));
  pendingIdbFlushTimer = setTimeout(() => {
    pendingIdbFlushTimer = null;
    flushPendingIdbSavesNow();
  }, delay);
}

export function getLastSaveError(): string | null {
  return lastSaveErrorMessage;
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function hasIndexedDb(): boolean {
  if (idbOpenFailed) return false;
  try {
    return typeof indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

let persistentStorageRequested = false;
/** 디스크 여유가 부족할 때 브라우저가 세이브를 임의로 지우지 않도록 영구 보관을 요청 */
function requestPersistentStorageOnce(): void {
  if (persistentStorageRequested) return;
  persistentStorageRequested = true;
  try {
    if (typeof navigator === 'undefined' || typeof navigator.storage?.persist !== 'function') return;
    void navigator.storage
      .persisted()
      .then((already) => already || navigator.storage.persist())
      .catch(() => false);
  } catch {
    // ignore unsupported browsers
  }
}

function byteLengthUtf16(str: string): number {
  return str.length * 2;
}

/**
 * 수동 저장 / 자동 저장 슬롯 ID 매핑 헬퍼
 * - 동일 커리어의 수동 저장과 자동 저장 슬롯을 분리하여 서로 덮어쓰지 않도록 보호합니다.
 */
export function getBaseCareerId(careerId: string): string {
  if (careerId.startsWith(MANUAL_SLOT_PREFIX)) {
    return careerId.slice(MANUAL_SLOT_PREFIX.length);
  }
  if (careerId.startsWith(AUTO_SLOT_PREFIX)) {
    return careerId.slice(AUTO_SLOT_PREFIX.length);
  }
  return careerId;
}

export function getManualSlotId(careerId: string): string {
  const base = getBaseCareerId(careerId);
  if (base.startsWith('career_slot_')) {
    return base;
  }
  return `${MANUAL_SLOT_PREFIX}${base}`;
}

export function getAutoSlotId(careerId: string): string {
  return `${AUTO_SLOT_PREFIX}${getBaseCareerId(careerId)}`;
}

export function inferSlotKind(careerId: string, explicit?: SaveSlotKind): SaveSlotKind {
  if (explicit) return explicit;
  if (careerId.startsWith(MANUAL_SLOT_PREFIX) || careerId.startsWith('career_slot_')) {
    return 'manual';
  }
  return 'auto';
}

function deduplicateByKeyFromEnd<T>(items: T[], getKey: (item: T) => string, maxItems: number): T[] {
  const seen = new Set<string>();
  const reversedOut: T[] = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const key = getKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    reversedOut.push(item);
    if (reversedOut.length >= maxItems) break;
  }
  return reversedOut.reverse();
}

function deduplicateByKey<T>(items: T[], getKey: (item: T) => string, maxItems: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = getKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * 저장 전 중복·불필요 임시 데이터를 무손실 정리합니다.
 * - 선수 통산 기록(careerStats), 시즌 히스토리, 수상/우승 기록, 계약·재정·경기 기록은 100% 유지합니다.
 * - 반복 저장 및 다년제 커리어에서 누적되는 중복 로그·중복 로스터 ID·과도한 일시 피드만 정리합니다.
 */
export function sanitizeCareerForStorage(career: CareerSave): CareerSave {
  const next: CareerSave = { ...career };

  if (Array.isArray(career.transactionLogs)) {
    next.transactionLogs = deduplicateByKey(
      career.transactionLogs,
      (t) => t.id || `${t.date}|${t.teamId}|${t.summary}`,
      250
    );
  }

  if (Array.isArray(career.newsFeed)) {
    next.newsFeed = deduplicateByKey(
      career.newsFeed,
      (n) => n.id || `${n.season}|${n.date}|${n.headline}`,
      200
    );
  }

  if (Array.isArray(career.growthLogs)) {
    // growthLogs는 오래된 순(.push)으로 누적되므로 뒤쪽 최신 200건을 보존
    next.growthLogs = deduplicateByKeyFromEnd(
      career.growthLogs,
      (g) => g.id || `${g.date}|${g.playerId}|${g.reason}|${g.prevAbility}`,
      200
    );
  }

  if (Array.isArray(career.injuryLogs)) {
    // injuryLogs 역시 오래된 순(.push)으로 누적되므로 뒤쪽 최신 150건을 보존
    next.injuryLogs = deduplicateByKeyFromEnd(
      career.injuryLogs,
      (inj) => inj.id || `${inj.date}|${inj.playerId}|${inj.description}`,
      150
    );
  }

  if (Array.isArray(career.leagueAcquisitions)) {
    next.leagueAcquisitions = deduplicateByKey(
      career.leagueAcquisitions,
      (a) => a.dedupeKey || a.id || `${a.season}|${a.playerName}|${a.acquiringTeamId}`,
      300
    );
  }

  if (Array.isArray(career.faCoaches)) {
    // 인원 상한을 두지 않음: 잘려 나간 코치는 불러올 때 원본 시드로 다시 만들어져 사용자가 고친 이름·능력치가 사라짐
    next.faCoaches = deduplicateByKey(career.faCoaches, (c) => `${c.id}::${c.name}`, Number.POSITIVE_INFINITY);
  }

  if (Array.isArray(career.coachSwapReports) && career.coachSwapReports.length > 30) {
    next.coachSwapReports = career.coachSwapReports.slice(0, 30);
  }

  // 다년차 장기 세이브 비대화 방지 (미해결 사건/불만은 100% 보존, 처리 완료된 오래된 로그만 상한 정리)
  if (Array.isArray(career.clubEvents) && career.clubEvents.length > 80) {
    const unresolved = career.clubEvents.filter((e) => !e.resolved);
    const resolved = career.clubEvents.filter((e) => e.resolved).slice(0, Math.max(20, 80 - unresolved.length));
    next.clubEvents = [...unresolved, ...resolved];
  }

  if (Array.isArray(career.complaints) && career.complaints.length > 80) {
    const unresolved = career.complaints.filter((c) => !c.resolved);
    const resolved = career.complaints.filter((c) => c.resolved).slice(0, Math.max(20, 80 - unresolved.length));
    next.complaints = [...unresolved, ...resolved];
  }

  if (Array.isArray(career.meetingHistory) && career.meetingHistory.length > 60) {
    next.meetingHistory = career.meetingHistory.slice(0, 60);
  }

  if (Array.isArray(career.benchCoachReports) && career.benchCoachReports.length > 40) {
    next.benchCoachReports = career.benchCoachReports.slice(0, 40);
  }

  if (Array.isArray(career.incomingTradeOffers) && career.incomingTradeOffers.length > 24) {
    const pending = career.incomingTradeOffers.filter((o) => o.status === '대기');
    const done = career.incomingTradeOffers.filter((o) => o.status !== '대기').slice(0, Math.max(6, 24 - pending.length));
    next.incomingTradeOffers = [...pending, ...done];
  }

  if (Array.isArray(career.releasedPlayersTracker) && career.releasedPlayersTracker.length > 150) {
    next.releasedPlayersTracker = career.releasedPlayersTracker.slice(0, 150);
  }

  if (career.teams) {
    const cleanedTeams = { ...career.teams };
    for (const [tid, ts] of Object.entries(cleanedTeams)) {
      if (!ts) continue;
      const lineupOrder = Array.from(new Set(ts.lineupOrder ?? []));
      const lineupSet = new Set(lineupOrder);
      const benchOrder = Array.from(new Set(ts.benchOrder ?? [])).filter((id) => !lineupSet.has(id));
      const rotationOrder = Array.from(new Set(ts.rotationOrder ?? []));
      const rotSet = new Set(rotationOrder);
      const bullpenOrder = Array.from(new Set(ts.bullpenOrder ?? [])).filter((id) => !rotSet.has(id));
      cleanedTeams[tid as TeamId] = {
        ...ts,
        lineupOrder,
        benchOrder,
        rotationOrder,
        bullpenOrder,
      };
    }
    next.teams = cleanedTeams;
  }

  return next;
}

function serializeAndCompressCareerChecked(
  career: CareerSave
): { compressed: string; rawBytes: number; compressedBytes: number } {
  const sanitized = sanitizeCareerForStorage(career);
  const rawJson = JSON.stringify(sanitized);
  if (!rawJson || rawJson.length < 2 || rawJson[0] !== '{' || rawJson[rawJson.length - 1] !== '}') {
    throw new Error('세이브 직렬화에 실패했습니다.');
  }
  const compressed = compressSavePayload(rawJson);
  if (!compressed || compressed.length < 2) {
    throw new Error('세이브 압축에 실패했습니다.');
  }
  return {
    compressed,
    rawBytes: byteLengthUtf16(rawJson),
    compressedBytes: byteLengthUtf16(compressed),
  };
}

function decodeStoredCareerPayload(raw: unknown): CareerSave | null {
  try {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const text = decompressSavePayload(raw);
      if (!text) return null;
      return JSON.parse(text) as CareerSave;
    }
    if (typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      if (obj.storageFormat === 'compressed_v2' && typeof obj.payload === 'string') {
        const text = decompressSavePayload(obj.payload);
        if (!text) return null;
        return JSON.parse(text) as CareerSave;
      }
      if (typeof obj.careerId === 'string' && obj.players && obj.teams) {
        return obj as unknown as CareerSave;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function buildCareerSummary(
  c: CareerSave,
  lastPlayedId: string | null,
  slotKind?: SaveSlotKind,
  compressedBytes?: number
): CareerSummaryItem {
  const regGames = (c.gamesLedger ?? []).filter((g) => !g.isPostseason);
  const teamWins = regGames.filter((g) => g.winner === c.playerTeamId).length;
  const teamLosses = regGames.filter((g) => g.loser === c.playerTeamId).length;
  const teamDraws = regGames.filter(
    (g) => g.isDraw && (g.awayTeam === c.playerTeamId || g.homeTeam === c.playerTeamId)
  ).length;
  const standings = regGames.length > 0 ? computeStandings(c.gamesLedger, getActiveTeamIds(c)) : [];
  const rankRow = standings.find((r) => r.teamId === c.playerTeamId);
  const expMode: LeagueMode = isExpansionCareer(c) ? 'EXPANSION_11' : 'STANDARD_10';

  return {
    careerId: c.careerId,
    label: c.label,
    gmName: c.gmName || '단장',
    playerTeamId: c.playerTeamId,
    season: c.season,
    phase: c.phase,
    rank: rankRow ? rankRow.rank : null,
    wins: teamWins,
    losses: teamLosses,
    draws: teamDraws,
    gamesPlayed: c.gamesPlayed,
    totalRegularGames: c.totalRegularGames,
    cashBalanceBillion: c.finances?.cashBalanceBillion ?? null,
    version: c.version,
    updatedAt: c.updatedAt,
    isPreservedMaster: c.isPreservedMaster,
    isArchived: c.isArchived,
    isLastPlayed: c.careerId === lastPlayedId,
    slotKind: inferSlotKind(c.careerId, slotKind),
    compressedBytes: compressedBytes ?? memorySlotBytes.get(c.careerId),
    leagueMode: expMode,
    customClubName: c.expansion?.profile?.name ?? c.customTeamNames?.[c.playerTeamId]?.name,
    customClubShortName: c.expansion?.profile?.shortName ?? c.customTeamNames?.[c.playerTeamId]?.shortName,
  };
}

// -----------------------------------------------------------------------------
// IndexedDB Compressed Primary Storage (v2: careers + auto_backups)
// -----------------------------------------------------------------------------
function openCareerIdb(): Promise<IDBDatabase | null> {
  // 이전에 한 번 열기에 실패했더라도 매번 다시 시도 (일시적 오류로 세이브 전체를 못 읽는 문제 방지)
  try {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  } catch {
    return Promise.resolve(null);
  }
  if (cachedCareerIdbPromise) return cachedCareerIdbPromise;
  const opening = new Promise<IDBDatabase | null>((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) {
        db?.close();
        return;
      }
      settled = true;
      clearTimeout(timeoutId);
      idbOpenFailed = !db;
      if (!db && cachedCareerIdbPromise === opening) cachedCareerIdbPromise = null;
      resolve(db);
    };
    const timeoutId = setTimeout(() => finish(null), IDB_OPEN_TIMEOUT_MS);
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_CAREERS)) {
          db.createObjectStore(IDB_STORE_CAREERS, { keyPath: 'careerId' });
        }
        if (!db.objectStoreNames.contains(IDB_STORE_AUTO_BACKUPS)) {
          const store = db.createObjectStore(IDB_STORE_AUTO_BACKUPS, { keyPath: 'backupKey' });
          store.createIndex('by_careerId', 'careerId', { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const forget = () => {
          if (cachedCareerIdbPromise === opening) cachedCareerIdbPromise = null;
        };
        db.onclose = forget;
        db.onversionchange = () => {
          db.close();
          forget();
        };
        finish(db);
      };
      req.onerror = () => finish(null);
    } catch {
      // 동기 예외는 아래 cachedCareerIdbPromise 대입 이후에 정리되도록 다음 틱에서 처리
      queueMicrotask(() => finish(null));
    }
  });
  cachedCareerIdbPromise = opening;
  return opening;
}

/**
 * 트랜잭션 시작. 절전·백그라운드 복귀 뒤 연결이 끊겨 있으면 한 번 다시 연결합니다.
 */
async function beginIdbTx(
  stores: string | string[],
  mode: IDBTransactionMode
): Promise<IDBTransaction | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const opening = openCareerIdb();
    const db = await opening;
    if (!db) return null;
    try {
      return db.transaction(stores, mode);
    } catch {
      if (cachedCareerIdbPromise === opening) cachedCareerIdbPromise = null;
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  }
  return null;
}

/** 읽기 요청 1건 실행. 저장소 오류(ok=false)와 데이터 없음(ok=true, value=null)을 구분 */
async function readFromIdb<T>(
  store: string,
  makeRequest: (s: IDBObjectStore) => IDBRequest<T>
): Promise<{ ok: boolean; value: T | null }> {
  if (typeof indexedDB === 'undefined') return { ok: true, value: null };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 250));
    const tx = await beginIdbTx(store, 'readonly');
    if (!tx) continue;
    const result = await new Promise<{ ok: boolean; value: T | null }>((resolve) => {
      const fail = () => resolve({ ok: false, value: null });
      tx.onabort = fail;
      try {
        const req = makeRequest(tx.objectStore(store));
        req.onsuccess = () => resolve({ ok: true, value: req.result ?? null });
        req.onerror = fail;
      } catch {
        fail();
      }
    });
    if (result.ok) return result;
    cachedCareerIdbPromise = null;
  }
  return { ok: false, value: null };
}

function writeCompressedCareerToIdb(
  record: IdbCompressedCareerRecord,
  expectedEpoch?: number
): Promise<boolean> {
  return beginIdbTx(IDB_STORE_CAREERS, 'readwrite')
    .then(
      (tx) =>
        new Promise<boolean>((resolve) => {
          if (!tx) {
            resolve(false);
            return;
          }
          try {
            tx.oncomplete = () => {
              if (
                expectedEpoch === undefined ||
                slotMutationEpoch.get(record.careerId) === expectedEpoch
              ) {
                idbConfirmedCareerIds.add(record.careerId);
              }
              resolve(true);
            };
            tx.onerror = () => resolve(false);
            tx.onabort = () => resolve(false);
            tx.objectStore(IDB_STORE_CAREERS).put(record);
          } catch {
            // keep existing record intact on IDB write failure
            resolve(false);
          }
        })
    )
    .catch(() => false);
}

function syncAutoBackupsToIdb(
  careerId: string,
  latestRecords: AutoBackupRecord[],
  expectedEpoch?: number
): void {
  const guardEpoch = expectedEpoch ?? (slotMutationEpoch.get(careerId) ?? 0);
  const deletionCount = slotDeletionCount.get(careerId) ?? 0;
  const wasDeleted = () => (slotDeletionCount.get(careerId) ?? 0) !== deletionCount;
  void beginIdbTx(IDB_STORE_AUTO_BACKUPS, 'readwrite').then((tx) => {
    if (!tx || wasDeleted()) return;
    try {
      const store = tx.objectStore(IDB_STORE_AUTO_BACKUPS);
      const index = store.index('by_careerId');
      // 콜드 스타트 하이드레이션 완료 전 자동저장 시 기존 IDB 백업이 전량 삭제되지 않도록 기존 레코드와 병합 후 최신 N개만 유지
      const getAllReq = index.getAll(IDBKeyRange.only(careerId));
      getAllReq.onsuccess = () => {
        if (wasDeleted()) return;
        const existingRows = (getAllReq.result ?? []) as AutoBackupRecord[];
        const mergedByKey = new Map<string, AutoBackupRecord>();
        for (const rec of existingRows) {
          if (rec?.backupKey) mergedByKey.set(rec.backupKey, rec);
        }
        for (const rec of latestRecords) {
          if (rec?.backupKey) mergedByKey.set(rec.backupKey, rec);
        }
        // 같은 시점의 백업이 두 번 기록되어 3칸을 중복 차지하지 않도록 정리
        const mergedSorted = deduplicateByKey(
          Array.from(mergedByKey.values()).sort((a, b) =>
            (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
          ),
          (r) => `${r.updatedAt}|${r.version}|${r.gamesPlayed}`,
          MAX_AUTO_SAVE_BACKUPS
        );
        const keepKeys = new Set(mergedSorted.map((r) => r.backupKey));
        for (const rec of existingRows) {
          if (rec?.backupKey && !keepKeys.has(rec.backupKey)) {
            store.delete(rec.backupKey);
          }
        }
        for (const rec of mergedSorted) {
          store.put(rec);
        }
        if ((slotMutationEpoch.get(careerId) ?? 0) === guardEpoch) {
          memoryAutoBackupsCache.set(careerId, mergedSorted);
          // 콜드 스타트 IDB 병합 직후 스냅샷 캐시도 함께 최신 N건으로 동기화 (기존 IDB 백업 숨김 방지)
          // 이미 메모리에 같은 수의 스냅샷이 있으면 매번 다시 풀지 않음 (저장 때마다 생기는 멈칫거림 방지)
          if ((memoryAutoBackupSnapshotsCache.get(careerId)?.length ?? 0) >= mergedSorted.length) return;
          void (async () => {
            const decodedSnapshots: CareerSave[] = [];
            for (const rec of mergedSorted) {
              const decoded = await decodeStoredCareerPayloadAsync({
                storageFormat: rec.storageFormat ?? 'compressed_v2',
                payload: rec.payload,
              });
              if (decoded) decodedSnapshots.push(decoded);
            }
            if (
              decodedSnapshots.length > 0 &&
              (slotMutationEpoch.get(careerId) ?? 0) === guardEpoch
            ) {
              memoryAutoBackupSnapshotsCache.set(careerId, decodedSnapshots);
            }
          })();
        }
      };
    } catch {
      // ignore idb backup write error without harming primary save
    }
  });
}

function deleteCareerAndBackupsFromIdb(careerId: string): void {
  void beginIdbTx([IDB_STORE_CAREERS, IDB_STORE_AUTO_BACKUPS], 'readwrite').then((tx) => {
    if (!tx) return;
    try {
      tx.objectStore(IDB_STORE_CAREERS).delete(careerId);
      const bStore = tx.objectStore(IDB_STORE_AUTO_BACKUPS);
      const keysReq = bStore.index('by_careerId').getAllKeys(IDBKeyRange.only(careerId));
      keysReq.onsuccess = () => {
        for (const k of keysReq.result ?? []) {
          bStore.delete(k);
        }
      };
    } catch {
      // ignore idb delete errors
    }
  });
}

/**
 * 앱 최초 구동 시 IndexedDB의 슬롯 목록과 최근 3개 자동 백업 레코드를 인덱스·메모리에 동기화합니다.
 * - 모든 세이브를 한꺼번에 풀면 메모리 부족으로 탭이 죽거나 불러오기에 실패할 수 있어,
 *   목록에 없거나 목록보다 새로운 슬롯만 풀고 나머지는 실제로 불러올 때 풉니다.
 */
export function hydrateCareersFromIndexedDb(): Promise<number> {
  if (idbHydrationPromise) return idbHydrationPromise;
  // Snapshot all slot mutation epochs synchronously BEFORE any async IDB open/read
  const initialEpochs = new Map<string, number>(slotMutationEpoch);
  const isUntouched = (cid: string) =>
    (slotMutationEpoch.get(cid) ?? 0) === (initialEpochs.get(cid) ?? 0);
  const run = (async () => {
    const { value } = await readFromIdb<unknown[]>(IDB_STORE_CAREERS, (s) => s.getAll());
    const rows = (value ?? []) as Array<Partial<IdbCompressedCareerRecord>>;
    const lastId = getLastPlayedCareerId();

    const addSummary = (c: CareerSave, slotKind?: SaveSlotKind, bytes?: number) => {
      // Re-read index synchronously at commit time and skip any slot mutated/deleted since hydration began
      if (!isUntouched(c.careerId)) return;
      const idxMap = readIndexV2();
      const existing = idxMap[c.careerId];
      if (existing && (existing.updatedAt ?? '') >= (c.updatedAt ?? '')) return;
      idxMap[c.careerId] = buildCareerSummary(c, lastId, slotKind, bytes);
      writeIndexV2(idxMap);
    };

    for (const row of rows) {
      const cid = row?.careerId;
      if (!cid || !isUntouched(cid)) continue;
      const compBytes =
        typeof row.compressedBytes === 'number'
          ? row.compressedBytes
          : typeof row.payload === 'string'
            ? byteLengthUtf16(row.payload)
            : row.payload?.byteLength;
      if (compBytes !== undefined) memorySlotBytes.set(cid, compBytes);

      const indexed = readIndexV2()[cid];
      const needsSummary = !indexed || (row.updatedAt ?? '') > (indexed.updatedAt ?? '');
      const localFallback = readSlotCareerFromLocalStorage(cid);
      const hasNewerLocal = Boolean(
        localFallback && (localFallback.updatedAt ?? '') > (row.updatedAt ?? '')
      );
      if (needsSummary) {
        const decoded = hasNewerLocal ? localFallback : await decodeStoredCareerPayloadAsync(row);
        if (decoded?.careerId) addSummary(decoded, inferSlotKind(cid, row.slotKind), compBytes);
      }
      // localStorage에 더 최신 비상 저장본이 있는 슬롯은 정리 대상에서 제외
      if (!hasNewerLocal && isUntouched(cid)) idbConfirmedCareerIds.add(cid);
    }

    // 목록(인덱스)에서만 빠진 비상 저장본도 다시 보이도록 복원
    if (hasLocalStorage()) {
      const known = readIndexV2();
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(SLOT_V2_PREFIX)) continue;
        const cid = key.slice(SLOT_V2_PREFIX.length);
        if (known[cid]) continue;
        const local = readSlotCareerFromLocalStorage(cid);
        if (local?.careerId) addSummary(local);
      }
    }

    const backupRead = await readFromIdb<AutoBackupRecord[]>(IDB_STORE_AUTO_BACKUPS, (s) =>
      s.getAll()
    );
    const grouped = new Map<string, AutoBackupRecord[]>();
    for (const rec of backupRead.value ?? []) {
      if (!rec || !rec.careerId || !rec.payload) continue;
      const arr = grouped.get(rec.careerId) ?? [];
      arr.push(rec);
      grouped.set(rec.careerId, arr);
    }
    for (const [cid, list] of grouped.entries()) {
      if (!isUntouched(cid)) continue;
      memoryAutoBackupsCache.set(
        cid,
        list
          .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
          .slice(0, MAX_AUTO_SAVE_BACKUPS)
      );
    }

    if (rows.length > 0) requestPersistentStorageOnce();
    return rows.length;
  })().catch(() => 0);
  idbHydrationPromise = run.finally(() => {
    idbHydrationPromise = null;
  });
  return idbHydrationPromise;
}

/** IndexedDB 본 저장본과 localStorage 비상 저장본 중 더 최신인 것을 반환 (읽기 전용) */
async function readNewestStoredCareerAsync(
  careerId: string
): Promise<{ career: CareerSave | null; mainReadable: boolean; storageFailed: boolean }> {
  const { ok, value } = await readFromIdb<unknown>(IDB_STORE_CAREERS, (s) => s.get(careerId));
  const main = value ? await decodeStoredCareerPayloadAsync(value) : null;
  const mainOk = main && main.players && main.teams ? main : null;
  const local = readSlotCareerFromLocalStorage(careerId);
  if (!ok) {
    // 저장소 자체를 못 읽은 상황: 목록과 같은 시점의 비상 저장본만 사용 (구버전으로 되돌아가 덮어쓰는 것 방지)
    const indexedAt = readIndexV2()[careerId]?.updatedAt ?? '';
    const usable = local && (local.updatedAt ?? '') >= indexedAt ? local : null;
    return { career: usable, mainReadable: false, storageFailed: !usable };
  }
  const newest =
    mainOk && local
      ? (local.updatedAt ?? '') > (mainOk.updatedAt ?? '')
        ? local
        : mainOk
      : (mainOk ?? local);
  return { career: newest, mainReadable: Boolean(mainOk), storageFailed: false };
}

/** 본 저장본을 읽을 수 없을 때 사용할, 정상적으로 풀리는 가장 최신 자동 백업 */
async function readNewestUsableBackupAsync(careerId: string): Promise<CareerSave | null> {
  const { value } = await readFromIdb<AutoBackupRecord[]>(IDB_STORE_AUTO_BACKUPS, (s) =>
    s.index('by_careerId').getAll(IDBKeyRange.only(careerId))
  );
  const records = [...(value ?? []), ...readLocalStorageBackupsAsRecords(careerId)].sort((a, b) =>
    (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
  );
  for (const rec of records) {
    const decoded = await decodeStoredCareerPayloadAsync({
      storageFormat: rec.storageFormat ?? 'compressed_v2',
      payload: rec.payload,
    });
    if (decoded?.players && decoded.teams) return decoded;
  }
  return null;
}

// -----------------------------------------------------------------------------
// Low-Level Compressed LocalStorage Helpers + Atomic Failure Protection
// -----------------------------------------------------------------------------
function safeReadJson<T>(key: string, fallback: T): T {
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const text = decompressSavePayload(raw);
    if (!text) return fallback;
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function readIndexV2(): Record<string, CareerSummaryItem> {
  return safeReadJson<Record<string, CareerSummaryItem>>(INDEX_V2_KEY, {});
}

function writeIndexV2(indexMap: Record<string, CareerSummaryItem>): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(INDEX_V2_KEY, JSON.stringify(indexMap));
  } catch {
    // ignore index write failure
  }
}

function removeAllBackupKeysFromLocalStorage(): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.removeItem(LEGACY_BACKUPS_KEY);
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(BACKUP_V2_PREFIX)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

function pruneLocalStorageBackupsForCareer(careerId: string, keepCount: number): void {
  if (!hasLocalStorage()) return;
  try {
    const prefix = `${BACKUP_V2_PREFIX}${careerId}_`;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const idxNum = Number(k.slice(prefix.length));
      if (!Number.isInteger(idxNum) || idxNum < 0 || idxNum >= keepCount) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

function evictOtherLocalStorageSlotsWhenIdbSafe(excludeCareerId: string): boolean {
  if (!hasLocalStorage()) return false;
  try {
    const idxMap = readIndexV2();
    const candidates = Object.values(idxMap)
      .filter((item) => item.careerId !== excludeCareerId && idbConfirmedCareerIds.has(item.careerId))
      .sort((a, b) => {
        if (a.isArchived !== b.isArchived) return a.isArchived ? -1 : 1;
        return (a.updatedAt ?? '').localeCompare(b.updatedAt ?? '');
      });
    // IndexedDB에 이미 커밋 완료가 확인된 슬롯만 localStorage에서 안전하게 정리 (미확인 슬롯 영구 삭제 원천 차단)
    for (const cand of candidates) {
      const slotKey = `${SLOT_V2_PREFIX}${cand.careerId}`;
      if (localStorage.getItem(slotKey) !== null) {
        localStorage.removeItem(slotKey);
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * 원자적 localStorage 쓰기: 실패 시 기존 키를 삭제하거나 손상시키지 않고 원본 데이터를 그대로 보호합니다.
 */
function writeCompressedPayloadToLocalStorageSafe(
  key: string,
  compressedPayload: string,
  protectCareerId: string,
  allowIdbEviction = true
): boolean {
  if (!hasLocalStorage()) return false;
  const previousRaw = localStorage.getItem(key);

  try {
    localStorage.setItem(key, compressedPayload);
    return true;
  } catch {
    // Step 1: Drop legacy uncompressed blobs & localStorage backups (IndexedDB keeps rolling backups safely)
    removeAllBackupKeysFromLocalStorage();
    try {
      localStorage.removeItem(LEGACY_CAREERS_KEY);
    } catch {
      // ignore
    }
    try {
      localStorage.setItem(key, compressedPayload);
      return true;
    } catch {
      // Step 2: Only evict OTHER slots that are ALREADY confirmed committed in IndexedDB
      if (allowIdbEviction && hasIndexedDb() && idbConfirmedCareerIds.size > 0) {
        for (let attempt = 0; attempt < 10; attempt++) {
          const evicted = evictOtherLocalStorageSlotsWhenIdbSafe(protectCareerId);
          if (!evicted) break;
          try {
            localStorage.setItem(key, compressedPayload);
            return true;
          } catch {
            // keep evicting
          }
        }
      }
      // Restore previous value if anything somehow disturbed it
      if (previousRaw !== null) {
        try {
          if (localStorage.getItem(key) !== previousRaw) {
            localStorage.setItem(key, previousRaw);
          }
        } catch {
          // previous key was untouched because setItem threw before mutating
        }
      }
      return false;
    }
  }
}

function readSlotCareerFromLocalStorage(careerId: string): CareerSave | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = localStorage.getItem(`${SLOT_V2_PREFIX}${careerId}`);
    if (!raw) return null;
    return decodeStoredCareerPayload(raw);
  } catch {
    return null;
  }
}

/**
 * 기존 비압축 단일 키(kbo_gm_2026_careers_v1) 세이브들을 1회 자동 마이그레이션하여
 * IndexedDB 압축 저장 + 개별 압축 슬롯(kbo_gm_2026_slot_v2_*)으로 무손실 전환합니다.
 */
function ensureLegacyCareersMigrated(): void {
  if (legacyMigrated || !hasLocalStorage()) return;
  legacyMigrated = true;

  try {
    const rawLegacy = localStorage.getItem(LEGACY_CAREERS_KEY);
    if (!rawLegacy) {
      if (localStorage.getItem(LEGACY_BACKUPS_KEY) !== null) {
        localStorage.removeItem(LEGACY_BACKUPS_KEY);
      }
      return;
    }

    const legacyMap = JSON.parse(rawLegacy) as Record<string, CareerSave>;
    const entries = Object.values(legacyMap ?? {}).filter((c) => c && c.careerId);

    localStorage.removeItem(LEGACY_CAREERS_KEY);
    localStorage.removeItem(LEGACY_BACKUPS_KEY);

    const idxMap = readIndexV2();
    const lastId = getLastPlayedCareerId();
    for (const c of entries) {
      try {
        const packed = serializeAndCompressCareerChecked(c);
        const slotKind = inferSlotKind(c.careerId);
        memoryCareersCache.set(c.careerId, c);
        memorySlotBytes.set(c.careerId, packed.compressedBytes);
        writeCompressedCareerToIdb({
          careerId: c.careerId,
          storageFormat: 'compressed_v2',
          slotKind,
          payload: packed.compressed,
          updatedAt: c.updatedAt,
          rawBytes: packed.rawBytes,
          compressedBytes: packed.compressedBytes,
        });
        idxMap[c.careerId] = buildCareerSummary(c, lastId, slotKind, packed.compressedBytes);
        writeCompressedPayloadToLocalStorageSafe(
          `${SLOT_V2_PREFIX}${c.careerId}`,
          packed.compressed,
          c.careerId
        );
      } catch {
        // skip corrupted single entry without blocking other careers
      }
    }
    writeIndexV2(idxMap);
  } catch {
    try {
      localStorage.removeItem(LEGACY_CAREERS_KEY);
      localStorage.removeItem(LEGACY_BACKUPS_KEY);
    } catch {
      // ignore
    }
  }
}

function recordAutoBackupEntry(careerId: string, snapshot: CareerSave): void {
  try {
    const sig = buildCareerCompressionSignature(snapshot);
    const cached =
      memoryCompressedCache.get(snapshot.careerId) ??
      memoryCompressedCache.get(careerId);
    const cachedAltSig = buildCareerCompressionSignature({ ...snapshot, careerId });
    const packed =
      cached &&
      (cached.signature === sig ||
        cached.signature === cachedAltSig ||
        cached.inputSignature === sig ||
        cached.inputSignature === cachedAltSig)
        ? {
            compressed: cached.compressed,
            rawBytes: cached.rawBytes,
            compressedBytes: cached.compressedBytes,
          }
        : serializeAndCompressCareerChecked(snapshot);
    const updatedAt = snapshot.updatedAt || new Date().toISOString();
    const rec: AutoBackupRecord = {
      backupKey: `${careerId}__auto_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      careerId,
      payload: packed.compressed,
      updatedAt,
      version: snapshot.version,
      season: snapshot.season,
      gamesPlayed: snapshot.gamesPlayed,
      totalRegularGames: snapshot.totalRegularGames,
      compressedBytes: packed.compressedBytes,
    };

    const existing = memoryAutoBackupsCache.get(careerId) ?? readLocalStorageBackupsAsRecords(careerId);
    const nextList = [rec, ...existing].slice(0, MAX_AUTO_SAVE_BACKUPS);
    memoryAutoBackupsCache.set(careerId, nextList);
    const prevSnaps = memoryAutoBackupSnapshotsCache.get(careerId) ?? [];
    memoryAutoBackupSnapshotsCache.set(
      careerId,
      [snapshot, ...prevSnaps].slice(0, MAX_AUTO_SAVE_BACKUPS)
    );

    if (hasIndexedDb()) {
      syncAutoBackupsToIdb(careerId, nextList);
      // Free localStorage backup keys when IndexedDB is storing backups so localStorage stays lightweight
      pruneLocalStorageBackupsForCareer(careerId, 0);
    } else if (hasLocalStorage()) {
      // Fallback for non-IDB environments: keep strictly MAX_AUTO_SAVE_BACKUPS (3) compressed backups
      for (let i = 0; i < nextList.length; i++) {
        try {
          const itemPayload = nextList[i].payload;
          if (typeof itemPayload === 'string') {
            localStorage.setItem(`${BACKUP_V2_PREFIX}${careerId}_${i}`, itemPayload);
          }
        } catch {
          // If tight on localStorage quota, skip backup without harming primary save
          break;
        }
      }
      pruneLocalStorageBackupsForCareer(careerId, nextList.length);
    }
  } catch {
    // Rolling backups are strictly best-effort and never harm primary save
  }
}

function readLocalStorageBackupsAsRecords(careerId: string): AutoBackupRecord[] {
  if (!hasLocalStorage()) return [];
  const results: AutoBackupRecord[] = [];
  for (let i = 0; i < MAX_AUTO_SAVE_BACKUPS; i++) {
    try {
      const raw = localStorage.getItem(`${BACKUP_V2_PREFIX}${careerId}_${i}`);
      if (!raw) continue;
      const parsed = decodeStoredCareerPayload(raw);
      if (!parsed) continue;
      results.push({
        backupKey: `${careerId}__ls_${i}`,
        careerId,
        payload: raw,
        updatedAt: parsed.updatedAt,
        version: parsed.version,
        season: parsed.season,
        gamesPlayed: parsed.gamesPlayed,
        totalRegularGames: parsed.totalRegularGames,
        compressedBytes: byteLengthUtf16(raw),
      });
    } catch {
      // ignore corrupted backup
    }
  }
  return results;
}

// -----------------------------------------------------------------------------
// Public API (100% backward-compatible + Manual/Auto separation + Storage Usage)
// -----------------------------------------------------------------------------
export function getLastPlayedCareerId(): string | null {
  if (!hasLocalStorage()) return null;
  try {
    return localStorage.getItem(LAST_PLAYED_KEY);
  } catch {
    return null;
  }
}

export function setLastPlayedCareerId(careerId: string): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(LAST_PLAYED_KEY, careerId);
  } catch {
    // ignore storage restriction
  }
}

export function loadSettings(): AppSettings {
  return safeReadJson<AppSettings>(SETTINGS_KEY, {
    theme: 'dark',
    showDetailedColumnsByDefault: false,
  });
}

export function saveSettings(settings: AppSettings): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadAllSavedCareers(): Record<string, CareerSave> {
  ensureLegacyCareersMigrated();
  const result: Record<string, CareerSave> = {};
  for (const [id, c] of memoryCareersCache.entries()) {
    result[id] = c;
  }
  if (hasLocalStorage()) {
    const idxMap = readIndexV2();
    for (const careerId of Object.keys(idxMap)) {
      if (!result[careerId]) {
        const loaded = readSlotCareerFromLocalStorage(careerId);
        if (loaded) {
          result[careerId] = loaded;
          memoryCareersCache.set(careerId, loaded);
        }
      }
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(SLOT_V2_PREFIX)) {
          const cid = k.slice(SLOT_V2_PREFIX.length);
          if (!result[cid]) {
            const loaded = readSlotCareerFromLocalStorage(cid);
            if (loaded) {
              result[cid] = loaded;
              memoryCareersCache.set(cid, loaded);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return result;
}

export function loadCareerById(careerId: string): CareerSave | null {
  ensureLegacyCareersMigrated();
  if (careerId === 'career_hanwha_v46030_master') {
    const master = createPreservedHanwhaCareer();
    const migrated = migrateAndValidateCareerSave(master, { mutateInPlace: true }).career;
    ensureGlobalPlayerRegistryInPlace(migrated);
    ensureAmateurAndOverseasStateInPlace(migrated);
    ensureBenchCoachesInPlace(migrated);
    ensureLeagueAcquisitionsInPlace(migrated);
    sanitizePlayerAgeAndServiceYearsInPlace(migrated.players, migrated.season, {
      seasonCompleted:
        migrated.lastServiceCreditedSeason === migrated.season ||
        migrated.gamesPlayed >= migrated.totalRegularGames ||
        (migrated.phase === 'OFFSEASON' && migrated.offseasonRolledOverSeason !== migrated.season),
    });
    const prevMasterDbVersion = migrated.databaseVersion;
    sanitizeCareerOvrPotInPlace(migrated);
    if (prevMasterDbVersion !== migrated.databaseVersion) {
      ensureDeepFranchiseState(migrated);
      ensureGlobalPlayerRegistryInPlace(migrated);
      deduplicateAllTeamsUniformNumbersInPlace(migrated.players);
    }
    reconcileNationalTeamMilitaryExemptionsInPlace(migrated);
    syncMlbExportsWithOverseasInPlace(migrated);
    ensureVirtualForeignPortraitsInPlace(migrated);
    syncVirtualForeignTeamPortraitsInPlace(migrated);
    ensureVirtualDraftedRookiePortraitsInPlace(migrated);
    sanitizeDepartedPlayersInPlace(migrated);
    ensureClubFinancesInPlace(migrated);
    syncExpansionClubIdentity(migrated.expansion?.profile ?? null);
    setActiveCustomTeamNames(migrated.customTeamNames);
    return migrated;
  }

  // IndexedDB-backed memory cache takes precedence when fresher than localStorage mirror
  const memLoaded = memoryCareersCache.get(careerId) ?? null;
  const lsLoaded = readSlotCareerFromLocalStorage(careerId);
  let loaded: CareerSave | null = null;
  if (memLoaded && lsLoaded) {
    loaded = (memLoaded.updatedAt ?? '') >= (lsLoaded.updatedAt ?? '') ? memLoaded : lsLoaded;
  } else {
    loaded = memLoaded ?? lsLoaded;
  }
  if (!loaded) return null;

  const migrated = migrateAndValidateCareerSave(loaded).career;
  ensureGlobalPlayerRegistryInPlace(migrated);
  ensureAmateurAndOverseasStateInPlace(migrated);
  ensureBenchCoachesInPlace(migrated);
  ensureLeagueAcquisitionsInPlace(migrated);
  sanitizePlayerAgeAndServiceYearsInPlace(migrated.players, migrated.season, {
    seasonCompleted:
      migrated.lastServiceCreditedSeason === migrated.season ||
      migrated.gamesPlayed >= migrated.totalRegularGames ||
      (migrated.phase === 'OFFSEASON' && migrated.offseasonRolledOverSeason !== migrated.season),
  });
  const prevLoadedDbVersion = migrated.databaseVersion;
  sanitizeCareerOvrPotInPlace(migrated);
  if (prevLoadedDbVersion !== migrated.databaseVersion) {
    ensureDeepFranchiseState(migrated);
    ensureGlobalPlayerRegistryInPlace(migrated);
    deduplicateAllTeamsUniformNumbersInPlace(migrated.players);
  }
  reconcileNationalTeamMilitaryExemptionsInPlace(migrated);
  syncMlbExportsWithOverseasInPlace(migrated);
  ensureVirtualForeignPortraitsInPlace(migrated);
  syncVirtualForeignTeamPortraitsInPlace(migrated);
  ensureVirtualDraftedRookiePortraitsInPlace(migrated);
  sanitizeDepartedPlayersInPlace(migrated);
  ensureClubFinancesInPlace(migrated);
  // 휴식 선발이 출장 자리를 차지해 불펜이 제외된 저장 상태를 불러올 때 바로잡음
  if (migrated.phase === 'REGULAR_SEASON') normalizeGameDayActiveInPlace(migrated, migrated.playerTeamId);
  syncExpansionClubIdentity(migrated.expansion?.profile ?? null);
  setActiveCustomTeamNames(migrated.customTeamNames);
  return migrated;
}

export interface CareerLoadResult {
  career: CareerSave | null;
  /** 본 저장본이 손상·누락되어 자동 백업으로 대신 불러왔는지 */
  recoveredFromBackup: boolean;
  /** 데이터 문제가 아니라 브라우저 저장소를 열지 못한 경우 (새로고침 후 재시도 필요) */
  storageFailed?: boolean;
}

/**
 * 슬롯을 안전하게 불러옵니다.
 * - 본 저장본과 비상 저장본 중 최신을 사용하고, 본 저장본을 읽을 수 없으면 자동 백업까지 확인합니다.
 * - 읽기만 하며 저장소의 데이터는 변경하지 않습니다.
 */
export async function loadCareerWithRecovery(careerId: string): Promise<CareerLoadResult> {
  ensureLegacyCareersMigrated();
  let recoveredFromBackup = false;
  if (careerId !== 'career_hanwha_v46030_master' && !memoryCareersCache.has(careerId)) {
    const { career: stored, mainReadable, storageFailed } =
      await readNewestStoredCareerAsync(careerId);
    if (storageFailed) return { career: null, recoveredFromBackup: false, storageFailed: true };
    let chosen = stored;
    if (!mainReadable) {
      const backup = await readNewestUsableBackupAsync(careerId);
      if (backup && (!chosen || (backup.updatedAt ?? '') > (chosen.updatedAt ?? ''))) {
        chosen = backup;
        recoveredFromBackup = true;
      }
    }
    if (!chosen) return { career: null, recoveredFromBackup: false };
    if (!memoryCareersCache.has(careerId)) {
      memoryCareersCache.set(
        careerId,
        chosen.careerId === careerId ? chosen : { ...chosen, careerId }
      );
    }
  }
  return { career: loadCareerById(careerId), recoveredFromBackup };
}

export async function loadCareerByIdAsync(careerId: string): Promise<CareerSave | null> {
  return (await loadCareerWithRecovery(careerId)).career;
}

/**
 * 핵심 세이브 저장 함수 (기존 시그니처 100% 호환 + 압축·IndexedDB·실패 보호·수동/자동 구분)
 * - 동일 careerId 슬롯에 저장 시 기존 슬롯 데이터를 덮어씁니다 (중복 슬롯 생성 없음).
 * - 직렬화/압축 검증 또는 저장 실패 시 기존 세이브 데이터를 절대 훼손하지 않고 false를 반환합니다.
 * - 자동 저장 백업은 최근 3개(MAX_AUTO_SAVE_BACKUPS)만 유지합니다.
 */
export function saveCareer(
  career: CareerSave,
  backupSnapshot?: CareerSave,
  options?: SaveCareerOptions
): boolean {
  ensureLegacyCareersMigrated();
  lastSaveErrorMessage = null;

  const mode = inferSlotKind(career.careerId, options?.mode);
  const stamped: CareerSave = sanitizeCareerForStorage({
    ...career,
    updatedAt: new Date().toISOString(),
  });

  // Fast non-blocking browser path (IndexedDB + native off-main-thread gzip):
  // Eliminates ~950ms~1,780ms synchronous JS LZW compression stalls on every click!
  requestPersistentStorageOnce();
  // 앞서 저장소 열기에 실패한 세션이라면 다음 저장부터 복귀할 수 있도록 다시 연결 시도
  if (idbOpenFailed) void openCareerIdb();
  if (isBrowserAsyncIdbMode()) {
    const epoch = bumpSlotEpoch(stamped.careerId);
    memoryCareersCache.set(stamped.careerId, stamped);
    if (mode === 'auto' && backupSnapshot && !options?.skipAutoBackup) {
      const prevSnaps = memoryAutoBackupSnapshotsCache.get(stamped.careerId) ?? [];
      memoryAutoBackupSnapshotsCache.set(
        stamped.careerId,
        [backupSnapshot, ...prevSnaps].slice(0, MAX_AUTO_SAVE_BACKUPS)
      );
    }

    const effectiveLastPlayedId = options?.skipUpdateLastPlayed
      ? getLastPlayedCareerId()
      : stamped.careerId;
    const idxMap = readIndexV2();
    const isNewSlot = !idxMap[stamped.careerId];
    idxMap[stamped.careerId] = buildCareerSummary(
      stamped,
      effectiveLastPlayedId,
      mode,
      memorySlotBytes.get(stamped.careerId)
    );
    writeIndexV2(idxMap);
    if (!options?.skipUpdateLastPlayed) {
      setLastPlayedCareerId(stamped.careerId);
    }

    scheduleIdbBackgroundSave(
      {
        career: stamped,
        mode,
        epoch,
        isNewSlot,
        backupSnapshots: backupSnapshot ? [backupSnapshot] : undefined,
        skipAutoBackup: options?.skipAutoBackup,
      },
      mode === 'manual' || isNewSlot
    );
    return true;
  }

  // 1) Atomic prepare & integrity verification BEFORE mutating any existing stored data (non-IDB fallback & tests)
  let packed: { compressed: string; rawBytes: number; compressedBytes: number };
  try {
    packed = serializeAndCompressCareerChecked(stamped);
  } catch (err) {
    lastSaveErrorMessage =
      err instanceof Error ? err.message : '세이브 데이터 압축 검증 중 오류가 발생했습니다.';
    return false;
  }

  // 2) Persist to primary storage
  // - When IndexedDB is available (browser): IndexedDB is the primary unlimited compressed store.
  //   Keep localStorage ultra-lightweight (only active slot mirror + tiny metadata index) by removing older slot/backup blobs from localStorage!
  // - When IndexedDB is unavailable (fallback/test): persist compressed slots directly to localStorage with atomic failure protection.
  const idbAvailable = hasIndexedDb();
  const slotKey = `${SLOT_V2_PREFIX}${stamped.careerId}`;
  let wroteLocal = false;

  if (idbAvailable) {
    writeCompressedCareerToIdb({
      careerId: stamped.careerId,
      storageFormat: 'compressed_v2',
      slotKind: mode,
      payload: packed.compressed,
      updatedAt: stamped.updatedAt,
      rawBytes: packed.rawBytes,
      compressedBytes: packed.compressedBytes,
    });
    if (hasLocalStorage()) {
      // Keep localStorage clean ONLY for other slots already confirmed persisted in IndexedDB
      removeAllBackupKeysFromLocalStorage();
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith(SLOT_V2_PREFIX) && k !== slotKey) {
            const otherCid = k.slice(SLOT_V2_PREFIX.length);
            if (idbConfirmedCareerIds.has(otherCid)) {
              localStorage.removeItem(k);
            }
          }
        }
      } catch {
        // ignore cleanup error
      }
      wroteLocal = writeCompressedPayloadToLocalStorageSafe(slotKey, packed.compressed, stamped.careerId);
    }
  } else if (hasLocalStorage()) {
    wroteLocal = writeCompressedPayloadToLocalStorageSafe(slotKey, packed.compressed, stamped.careerId);
    if (!wroteLocal) {
      lastSaveErrorMessage =
        '브라우저 저장공간이 부족하여 저장하지 못했습니다. 기존 세이브 데이터는 안전하게 보호되었습니다.';
      return false;
    }
  }

  // 4) Rolling Auto-Save Backups (latest 3 only) — run BEFORE overwriting memoryCompressedCache so snapshot hits cache!
  if (mode === 'auto' && backupSnapshot && !options?.skipAutoBackup) {
    recordAutoBackupEntry(stamped.careerId, backupSnapshot);
  }

  memoryCareersCache.set(stamped.careerId, stamped);
  memorySlotBytes.set(stamped.careerId, packed.compressedBytes);
  memoryCompressedCache.set(stamped.careerId, {
    signature: buildCareerCompressionSignature(stamped),
    inputSignature: buildCareerCompressionSignature(career),
    compressed: packed.compressed,
    rawBytes: packed.rawBytes,
    compressedBytes: packed.compressedBytes,
  });

  const effectiveLastPlayedId = options?.skipUpdateLastPlayed
    ? getLastPlayedCareerId()
    : stamped.careerId;
  const idxMap = readIndexV2();
  idxMap[stamped.careerId] = buildCareerSummary(
    stamped,
    effectiveLastPlayedId,
    mode,
    packed.compressedBytes
  );
  writeIndexV2(idxMap);
  if (!options?.skipUpdateLastPlayed) {
    setLastPlayedCareerId(stamped.careerId);
  }

  return wroteLocal || idbAvailable || !hasLocalStorage();
}

/**
 * 수동 저장 전용 슬롯에 저장합니다.
 * - 자동 저장 슬롯과 분리되어 있으며, 같은 커리어에서 반복 수동 저장 시 해당 수동 슬롯을 덮어씁니다.
 */
export function saveManualCareer(career: CareerSave): { ok: boolean; savedCareer: CareerSave } {
  const manualId = getManualSlotId(career.careerId);
  const baseLabel = career.label.replace(/\s*\[(수동|자동)\]$/, '').trim();
  const manualCareer: CareerSave = {
    ...career,
    careerId: manualId,
    label: `${baseLabel} [수동]`,
    isArchived: false,
    updatedAt: new Date().toISOString(),
  };
  const ok = saveCareer(manualCareer, undefined, {
    mode: 'manual',
    skipAutoBackup: true,
    skipUpdateLastPlayed: Boolean(getLastPlayedCareerId()),
  });
  return { ok, savedCareer: manualCareer };
}

/**
 * 자동 저장 전용 슬롯에 저장합니다.
 * - 수동 저장 슬롯에서 플레이를 이어가더라도 수동 슬롯 원본을 덮어쓰지 않고 별도 자동 저장 슬롯에 저장합니다.
 * - 직전 스냅샷이 제공되면 최근 3개 자동 저장 백업 링에 보관합니다.
 */
export function saveAutoCareer(
  career: CareerSave,
  backupSnapshot?: CareerSave
): { ok: boolean; savedCareer: CareerSave } {
  const isAlreadyManualSlot =
    career.careerId.startsWith(MANUAL_SLOT_PREFIX) || career.careerId.startsWith('career_slot_');
  const autoId = isAlreadyManualSlot ? getAutoSlotId(career.careerId) : career.careerId;
  const baseLabel = career.label.replace(/\s*\[(수동|자동)\]$/, '').trim();
  const autoCareer: CareerSave = isAlreadyManualSlot
    ? {
        ...career,
        careerId: autoId,
        label: `${baseLabel} [자동]`,
        isArchived: false,
        updatedAt: new Date().toISOString(),
      }
    : career;
  // 트레이드·이적·승격 직후에도 화면에 처음 보인 외국인 프로필 사진을 바로 확정해 저장
  syncVirtualForeignTeamPortraitsInPlace(autoCareer);

  // Keep backupSnapshot aligned with the auto slot ID if present
  const ok = saveCareer(autoCareer, backupSnapshot, { mode: 'auto' });
  const persisted = ok ? (memoryCareersCache.get(autoCareer.careerId) ?? autoCareer) : autoCareer;
  return { ok, savedCareer: persisted };
}

/**
 * 현재 진행 중인 커리어를 새 수동 슬롯(다른 이름)으로 안전하게 복제 저장합니다.
 */
export function saveCareerAsNewSlot(career: CareerSave, customLabel: string): CareerSave {
  const trimmed = customLabel.trim() || `${career.playerTeamId} ${career.season}시즌 세이브`;
  const cloned: CareerSave = {
    ...structuredClone(career),
    careerId: `career_slot_${career.playerTeamId}_${Date.now()}`,
    label: trimmed,
    isArchived: false,
    updatedAt: new Date().toISOString(),
  };
  const ok = saveCareer(cloned, undefined, { mode: 'manual', skipAutoBackup: true });
  if (!ok) {
    throw new Error(getLastSaveError() || '새 슬롯 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.');
  }
  return cloned;
}

export function renameSavedCareer(careerId: string, newLabel: string): boolean {
  ensureLegacyCareersMigrated();
  const trimmed = newLabel.trim();
  if (!trimmed) return false;
  const idxMap = readIndexV2();
  const idxItem = idxMap[careerId];
  const target =
    memoryCareersCache.get(careerId) ??
    (isBrowserAsyncIdbMode() ? null : readSlotCareerFromLocalStorage(careerId));
  if (!target) {
    // 콜드스타트 IDB 하이드레이션 완료 전이라도 인덱스에 슬롯이 존재하면 즉시 인덱스 갱신 + 비동기 IDB 반영
    if (!idxItem || !isBrowserAsyncIdbMode()) return false;
    const nowIso = new Date().toISOString();
    idxMap[careerId] = { ...idxItem, label: trimmed, updatedAt: nowIso };
    writeIndexV2(idxMap);
    const renameEpoch = bumpSlotEpoch(careerId);
    const mode = inferSlotKind(careerId, idxItem.slotKind);
    void readNewestStoredCareerAsync(careerId).then(({ career: loaded }) => {
      if (!loaded || (slotMutationEpoch.get(careerId) ?? 0) !== renameEpoch) return;
      const updatedFromIdb: CareerSave = { ...loaded, label: trimmed, updatedAt: nowIso };
      memoryCareersCache.set(careerId, updatedFromIdb);
      void persistTaskToIdbAsync({
        career: updatedFromIdb,
        mode,
        epoch: renameEpoch,
        skipAutoBackup: true,
      });
    });
    return true;
  }
  const updated: CareerSave = {
    ...target,
    label: trimmed,
    updatedAt: new Date().toISOString(),
  };
  return saveCareer(updated, undefined, {
    mode: inferSlotKind(careerId, idxItem?.slotKind),
    skipAutoBackup: true,
    skipUpdateLastPlayed: true,
  });
}

export function archiveExistingCareersBeforeNewGame(): void {
  ensureLegacyCareersMigrated();
  const idxMap = readIndexV2();
  let changed = false;
  for (const id of Object.keys(idxMap)) {
    if (!idxMap[id].isArchived) {
      idxMap[id] = { ...idxMap[id], isArchived: true };
      changed = true;
      // 이번에 플레이하지 않은 슬롯은 목록 표시만 바꾸고 저장 데이터는 다시 쓰지 않음 (불필요한 덮어쓰기로 인한 손상 방지)
      const browserMode = isBrowserAsyncIdbMode();
      const existing =
        memoryCareersCache.get(id) ?? (browserMode ? null : readSlotCareerFromLocalStorage(id));
      if (!existing) continue;
      // 대기 중인 비동기 자동저장 작업이 아카이브 상태를 덮어쓰지 않도록 즉시 취소 (아래에서 최신 상태로 저장)
      pendingIdbSaveTasks.delete(id);
      const archiveEpoch = bumpSlotEpoch(id);
      if (browserMode || !existing.isArchived) {
        const archived = { ...existing, isArchived: true };
        memoryCareersCache.set(id, archived);
        if (browserMode) {
          void persistTaskToIdbAsync({
            career: archived,
            mode: inferSlotKind(id, idxMap[id].slotKind),
            epoch: archiveEpoch,
            skipAutoBackup: true,
          });
        } else {
          try {
            const packed = serializeAndCompressCareerChecked(archived);
            writeCompressedCareerToIdb({
              careerId: id,
              storageFormat: 'compressed_v2',
              slotKind: inferSlotKind(id, idxMap[id].slotKind),
              payload: packed.compressed,
              updatedAt: archived.updatedAt,
              rawBytes: packed.rawBytes,
              compressedBytes: packed.compressedBytes,
            });
            if (!hasIndexedDb()) {
              writeCompressedPayloadToLocalStorageSafe(`${SLOT_V2_PREFIX}${id}`, packed.compressed, id);
            }
          } catch {
            // ignore
          }
        }
      }
    }
  }
  if (changed) {
    writeIndexV2(idxMap);
  }
}

export function listBackupsForCareer(careerId: string): CareerSave[] {
  ensureLegacyCareersMigrated();
  const inMemSnapshots = memoryAutoBackupSnapshotsCache.get(careerId);
  if (inMemSnapshots && inMemSnapshots.length > 0) {
    return inMemSnapshots.slice(0, MAX_AUTO_SAVE_BACKUPS);
  }
  const cached = memoryAutoBackupsCache.get(careerId);
  const records =
    cached && cached.length > 0 ? cached : readLocalStorageBackupsAsRecords(careerId);
  const results: CareerSave[] = [];
  const gzipToHydrate: AutoBackupRecord[] = [];
  for (const rec of records.slice(0, MAX_AUTO_SAVE_BACKUPS)) {
    if (rec.storageFormat === 'gzip_v3' || rec.payload instanceof Uint8Array) {
      gzipToHydrate.push(rec);
      continue;
    }
    const parsed = decodeStoredCareerPayload(rec.payload);
    if (parsed) results.push(parsed);
  }
  if (gzipToHydrate.length > 0 && !memoryAutoBackupSnapshotsCache.has(careerId)) {
    const guardEpoch = slotMutationEpoch.get(careerId) ?? 0;
    void (async () => {
      const decodedList: CareerSave[] = [];
      for (const rec of records.slice(0, MAX_AUTO_SAVE_BACKUPS)) {
        const decoded = await decodeStoredCareerPayloadAsync({
          storageFormat: rec.storageFormat ?? 'compressed_v2',
          payload: rec.payload,
        });
        if (decoded) decodedList.push(decoded);
      }
      if (
        decodedList.length > 0 &&
        (slotMutationEpoch.get(careerId) ?? 0) === guardEpoch &&
        !memoryAutoBackupSnapshotsCache.has(careerId)
      ) {
        memoryAutoBackupSnapshotsCache.set(careerId, decodedList);
      }
    })();
  }
  return results;
}

function finalizeRestoredBackupCareer(careerId: string, chosen: CareerSave): CareerSave {
  const clonedRaw: CareerSave = {
    ...structuredClone(chosen),
    careerId,
    updatedAt: new Date().toISOString(),
  };
  const { career: restored } = migrateAndValidateCareerSave(clonedRaw, { mutateInPlace: true });
  ensureGlobalPlayerRegistryInPlace(restored);
  ensureAmateurAndOverseasStateInPlace(restored);
  ensureBenchCoachesInPlace(restored);
  ensureLeagueAcquisitionsInPlace(restored);
  sanitizePlayerAgeAndServiceYearsInPlace(restored.players, restored.season, {
    seasonCompleted:
      restored.lastServiceCreditedSeason === restored.season ||
      restored.gamesPlayed >= restored.totalRegularGames ||
      (restored.phase === 'OFFSEASON' && restored.offseasonRolledOverSeason !== restored.season),
  });
  sanitizeCareerOvrPotInPlace(restored);
  reconcileNationalTeamMilitaryExemptionsInPlace(restored);
  syncMlbExportsWithOverseasInPlace(restored);
  ensureVirtualForeignPortraitsInPlace(restored);
  syncVirtualForeignTeamPortraitsInPlace(restored);
  ensureVirtualDraftedRookiePortraitsInPlace(restored);
  sanitizeDepartedPlayersInPlace(restored);
  ensureClubFinancesInPlace(restored);
  syncExpansionClubIdentity(restored.expansion?.profile ?? null);
  setActiveCustomTeamNames(restored.customTeamNames);
  saveCareer(restored, undefined, { mode: 'auto', skipAutoBackup: true });
  return restored;
}

export async function listBackupsForCareerAsync(careerId: string): Promise<CareerSave[]> {
  ensureLegacyCareersMigrated();
  const guardEpoch = slotMutationEpoch.get(careerId) ?? 0;
  let cached = memoryAutoBackupsCache.get(careerId);
  let inMemSnapshots = memoryAutoBackupSnapshotsCache.get(careerId);

  // 콜드 스타트 시 IDB 하이드레이션 완료 전 빈 캐시라면 IDB에서 직접 자동 백업 레코드를 조회
  if ((!cached || cached.length === 0) && (!inMemSnapshots || inMemSnapshots.length === 0)) {
    try {
      await hydrateCareersFromIndexedDb();
    } catch {
      // ignore hydration failure
    }
    if ((slotMutationEpoch.get(careerId) ?? 0) !== guardEpoch) {
      return memoryAutoBackupSnapshotsCache.get(careerId)?.slice(0, MAX_AUTO_SAVE_BACKUPS) ?? [];
    }
    cached = memoryAutoBackupsCache.get(careerId);
    inMemSnapshots = memoryAutoBackupSnapshotsCache.get(careerId);
  }

  const inMemTopTs = inMemSnapshots?.[0]?.updatedAt ?? '';
  const cachedTopTs = cached?.[0]?.updatedAt ?? '';
  if (
    inMemSnapshots &&
    inMemSnapshots.length > 0 &&
    (!cached ||
      cached.length === 0 ||
      (inMemSnapshots.length >= Math.min(cached.length, MAX_AUTO_SAVE_BACKUPS) &&
        (!cachedTopTs || inMemTopTs >= cachedTopTs)))
  ) {
    return inMemSnapshots.slice(0, MAX_AUTO_SAVE_BACKUPS);
  }
  const records =
    cached && cached.length > 0 ? cached : readLocalStorageBackupsAsRecords(careerId);
  const decodedList: CareerSave[] = [];
  for (const rec of records.slice(0, MAX_AUTO_SAVE_BACKUPS)) {
    const decoded = await decodeStoredCareerPayloadAsync({
      storageFormat: rec.storageFormat ?? 'compressed_v2',
      payload: rec.payload,
    });
    if (decoded) decodedList.push(decoded);
  }
  if ((slotMutationEpoch.get(careerId) ?? 0) !== guardEpoch) {
    return memoryAutoBackupSnapshotsCache.get(careerId)?.slice(0, MAX_AUTO_SAVE_BACKUPS) ?? [];
  }
  // 메모리 스냅샷이 IDB 디바운스 중 더 최신 항목을 보유 중이라면 덮어쓰지 않고 최신순 병합 유지
  if (inMemSnapshots && inMemSnapshots.length > 0 && decodedList.length > 0) {
    const seen = new Set<string>();
    const merged: CareerSave[] = [];
    for (const item of [...inMemSnapshots, ...decodedList].sort((a, b) =>
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
    )) {
      const sig = `${item.updatedAt ?? ''}|${item.version}|${item.gamesPlayed}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      merged.push(item);
      if (merged.length >= MAX_AUTO_SAVE_BACKUPS) break;
    }
    memoryAutoBackupSnapshotsCache.set(careerId, merged);
    return merged;
  }
  if (decodedList.length > 0) {
    memoryAutoBackupSnapshotsCache.set(careerId, decodedList);
    return decodedList;
  }
  return inMemSnapshots ? inMemSnapshots.slice(0, MAX_AUTO_SAVE_BACKUPS) : [];
}

export async function restoreCareerFromBackupAsync(
  careerId: string,
  backupIndex: number
): Promise<CareerSave | null> {
  const list = await listBackupsForCareerAsync(careerId);
  const chosen = list[backupIndex];
  if (!chosen) return null;
  return finalizeRestoredBackupCareer(careerId, chosen);
}

export function restoreCareerFromBackup(careerId: string, backupIndex: number): CareerSave | null {
  const list = listBackupsForCareer(careerId);
  const chosen = list[backupIndex];
  if (!chosen) return null;
  return finalizeRestoredBackupCareer(careerId, chosen);
}

export function deleteSavedCareer(careerId: string): void {
  ensureLegacyCareersMigrated();
  bumpSlotEpoch(careerId);
  slotDeletionCount.set(careerId, (slotDeletionCount.get(careerId) ?? 0) + 1);
  pendingIdbSaveTasks.delete(careerId);
  inFlightIdbSaveTasks.delete(careerId);
  idbConfirmedCareerIds.delete(careerId);
  memoryCareersCache.delete(careerId);
  memoryAutoBackupsCache.delete(careerId);
  memoryAutoBackupSnapshotsCache.delete(careerId);
  memorySlotBytes.delete(careerId);
  memoryCompressedCache.delete(careerId);
  deleteCareerAndBackupsFromIdb(careerId);

  const idxMap = readIndexV2();
  delete idxMap[careerId];
  writeIndexV2(idxMap);

  if (hasLocalStorage()) {
    try {
      localStorage.removeItem(`${SLOT_V2_PREFIX}${careerId}`);
      pruneLocalStorageBackupsForCareer(careerId, 0);
    } catch {
      // ignore
    }
  }

  if (getLastPlayedCareerId() === careerId && hasLocalStorage()) {
    try {
      localStorage.removeItem(LAST_PLAYED_KEY);
    } catch {
      // ignore
    }
  }
}

export function listContinueOptions(): {
  savedCareers: CareerSummaryItem[];
  bundledHanwhaMaster: CareerSummaryItem;
  lastPlayedCareer: CareerSummaryItem | null;
} {
  ensureLegacyCareersMigrated();
  const idxMap = readIndexV2();
  const lastPlayedId = getLastPlayedCareerId();

  for (const [id, c] of memoryCareersCache.entries()) {
    if (!idxMap[id]) {
      idxMap[id] = buildCareerSummary(c, lastPlayedId);
    }
  }

  const savedCareers: CareerSummaryItem[] = Object.values(idxMap)
    .map((item) => ({
      ...item,
      slotKind: inferSlotKind(item.careerId, item.slotKind),
      compressedBytes: item.compressedBytes ?? memorySlotBytes.get(item.careerId),
      isLastPlayed: item.careerId === lastPlayedId,
    }))
    .sort((a, b) => {
      if (a.isLastPlayed && !b.isLastPlayed) return -1;
      if (!a.isLastPlayed && b.isLastPlayed) return 1;
      return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    });

  const bundledHanwhaMaster: CareerSummaryItem = {
    careerId: 'career_hanwha_v46030_master',
    label: '보존된 한화 이글스 마스터 세이브 (v4.60.30)',
    gmName: '단장',
    playerTeamId: '한화',
    season: 2026,
    phase: 'REGULAR_SEASON',
    rank: 2,
    wins: 6,
    losses: 3,
    draws: 0,
    gamesPlayed: 9,
    totalRegularGames: 144,
    cashBalanceBillion: null,
    version: 'v4.60.30',
    updatedAt: '2026-11-23T00:00:00.000Z',
    isPreservedMaster: true,
    isArchived: false,
    slotKind: 'manual',
  };

  const lastPlayedCareer =
    savedCareers.find((c) => c.careerId === lastPlayedId) ??
    savedCareers.find((c) => !c.isArchived) ??
    savedCareers[0] ??
    null;

  return { savedCareers, bundledHanwhaMaster, lastPlayedCareer };
}

/**
 * 현재 저장공간 사용량(IndexedDB + localStorage + 브라우저 저장소 할당량 + 슬롯/자동백업 현황) 조회
 */
export function getSyncStorageUsageSnapshot(): StorageUsageReport {
  let localStorageBytes = 0;
  const perSlotBytes: Record<string, number> = {};

  if (hasLocalStorage()) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        const v = localStorage.getItem(k) ?? '';
        const b = byteLengthUtf16(k) + byteLengthUtf16(v);
        localStorageBytes += b;
        if (k.startsWith(SLOT_V2_PREFIX)) {
          const cid = k.slice(SLOT_V2_PREFIX.length);
          perSlotBytes[cid] = byteLengthUtf16(v);
        }
      }
    } catch {
      // ignore
    }
  }

  const idxMap = readIndexV2();
  let indexedDbBytes = 0;
  let manualSlotCount = 0;
  let autoSlotCount = 0;

  const idbAvail = hasIndexedDb();
  for (const [cid, item] of Object.entries(idxMap)) {
    const kind = inferSlotKind(cid, item.slotKind);
    if (kind === 'manual') manualSlotCount++;
    else autoSlotCount++;
    const bytes = item.compressedBytes ?? memorySlotBytes.get(cid) ?? perSlotBytes[cid] ?? 0;
    if (bytes > 0) {
      perSlotBytes[cid] = bytes;
      if (idbAvail) indexedDbBytes += bytes;
    }
  }

  let autoBackupCount = 0;
  for (const list of memoryAutoBackupsCache.values()) {
    autoBackupCount += list.length;
    if (idbAvail) {
      for (const rec of list) {
        indexedDbBytes += rec.compressedBytes;
      }
    }
  }

  return {
    storageBackend: hasIndexedDb() ? 'IndexedDB + 압축' : 'LocalStorage + 압축',
    indexedDbAvailable: hasIndexedDb(),
    indexedDbBytes,
    localStorageBytes,
    localStorageEstimatedLimitBytes: 5 * 1024 * 1024,
    browserUsageBytes: null,
    browserQuotaBytes: null,
    totalSlotCount: manualSlotCount + autoSlotCount,
    manualSlotCount,
    autoSlotCount,
    autoBackupCount,
    maxAutoBackupsPerCareer: MAX_AUTO_SAVE_BACKUPS,
    perSlotBytes,
  };
}

export async function getStorageUsageReport(): Promise<StorageUsageReport> {
  const base = getSyncStorageUsageSnapshot();

  // Read exact byte sizes from IndexedDB if available
  const db = await openCareerIdb();
  if (db) {
    let idbTotalBytes = 0;
    const idbPerSlot: Record<string, number> = { ...base.perSlotBytes };
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_CAREERS, 'readonly');
        const req = tx.objectStore(IDB_STORE_CAREERS).getAll();
        req.onsuccess = () => {
          for (const row of (req.result ?? []) as unknown[]) {
            const obj = row as Partial<IdbCompressedCareerRecord> & { careerId?: string };
            if (!obj || !obj.careerId) continue;
            const bytes =
              typeof obj.compressedBytes === 'number'
                ? obj.compressedBytes
                : typeof obj.payload === 'string'
                  ? byteLengthUtf16(obj.payload)
                  : byteLengthUtf16(JSON.stringify(row));
            idbPerSlot[obj.careerId] = bytes;
            idbTotalBytes += bytes;
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });

    let idbBackupCount = 0;
    if (db.objectStoreNames.contains(IDB_STORE_AUTO_BACKUPS)) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_AUTO_BACKUPS, 'readonly');
          const req = tx.objectStore(IDB_STORE_AUTO_BACKUPS).getAll();
          req.onsuccess = () => {
            for (const rec of (req.result ?? []) as AutoBackupRecord[]) {
              if (!rec) continue;
              idbBackupCount++;
              const fallbackBytes =
                typeof rec.payload === 'string'
                  ? byteLengthUtf16(rec.payload)
                  : rec.payload instanceof Uint8Array
                    ? rec.payload.byteLength
                    : 0;
              idbTotalBytes += rec.compressedBytes ?? fallbackBytes;
            }
            resolve();
          };
          req.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }

    base.indexedDbBytes = idbTotalBytes;
    base.perSlotBytes = idbPerSlot;
    base.autoBackupCount = Math.max(base.autoBackupCount, idbBackupCount);
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') base.browserUsageBytes = est.usage;
      if (typeof est.quota === 'number') base.browserQuotaBytes = est.quota;
    }
  } catch {
    // ignore estimate restriction
  }

  return base;
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function exportCareerJson(career: CareerSave): string {
  // 들여쓰기 없이 저장해 파일 크기를 줄임 (불러오기는 기존 들여쓰기 파일도 그대로 지원)
  return JSON.stringify(sanitizeCareerForStorage(career));
}

export function importCareerJson(rawJson: string): CareerSave {
  // 압축 세이브는 끝 글자가 공백류 문자일 수 있어 뒤쪽을 자르지 않음 (잘리면 압축 해제 실패)
  const leadTrimmed = rawJson.trimStart();
  const trimmedInput = leadTrimmed.startsWith('LZ16') ? leadTrimmed : leadTrimmed.trimEnd();
  const decodedText = decompressSavePayload(trimmedInput) ?? trimmedInput;
  const parsed = JSON.parse(decodedText) as Partial<CareerSave>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.playerTeamId !== 'string' ||
    !(parsed.playerTeamId in KBO_TEAMS) ||
    !parsed.players ||
    typeof parsed.players !== 'object' ||
    Array.isArray(parsed.players) ||
    !parsed.teams ||
    typeof parsed.teams !== 'object' ||
    Array.isArray(parsed.teams) ||
    !(parsed.playerTeamId in parsed.teams) ||
    typeof parsed.season !== 'number' ||
    !Number.isFinite(parsed.season) ||
    !Array.isArray(parsed.gamesLedger) ||
    !Array.isArray(parsed.schedule) ||
    !parsed.finances ||
    typeof parsed.finances !== 'object' ||
    Array.isArray(parsed.finances) ||
    !parsed.coaches ||
    typeof parsed.coaches !== 'object' ||
    Array.isArray(parsed.coaches) ||
    !parsed.draftState ||
    typeof parsed.draftState !== 'object' ||
    Array.isArray(parsed.draftState) ||
    !parsed.postseason ||
    typeof parsed.postseason !== 'object' ||
    Array.isArray(parsed.postseason)
  ) {
    throw new Error('올바른 KPB GM 세이브 JSON 형식이 아닙니다.');
  }

  // Assign an isolated manual careerId on import so existing preserved saves are never overwritten
  const baseId = parsed.careerId ? getBaseCareerId(parsed.careerId) : 'career_import';
  const safeId = `${MANUAL_SLOT_PREFIX}${baseId}_imp_${Date.now()}`;
  const importedRaw: CareerSave = {
    ...(parsed as CareerSave),
    transactionLogs: Array.isArray(parsed.transactionLogs) ? parsed.transactionLogs : [],
    growthLogs: Array.isArray(parsed.growthLogs) ? parsed.growthLogs : [],
    careerId: safeId,
    label: `${parsed.label ?? `${parsed.playerTeamId} 세이브`} (불러옴)`,
    isArchived: false,
    updatedAt: new Date().toISOString(),
  };

  const { career: imported } = migrateAndValidateCareerSave(importedRaw, { mutateInPlace: true });
  ensureGlobalPlayerRegistryInPlace(imported);
  ensureAmateurAndOverseasStateInPlace(imported);
  ensureBenchCoachesInPlace(imported);
  ensureLeagueAcquisitionsInPlace(imported);
  sanitizePlayerAgeAndServiceYearsInPlace(imported.players, imported.season, {
    seasonCompleted:
      imported.lastServiceCreditedSeason === imported.season ||
      imported.gamesPlayed >= imported.totalRegularGames ||
      (imported.phase === 'OFFSEASON' && imported.offseasonRolledOverSeason !== imported.season),
  });
  const prevImportedDbVersion = imported.databaseVersion;
  sanitizeCareerOvrPotInPlace(imported);
  if (prevImportedDbVersion !== imported.databaseVersion) {
    ensureDeepFranchiseState(imported);
    ensureGlobalPlayerRegistryInPlace(imported);
    deduplicateAllTeamsUniformNumbersInPlace(imported.players);
  }
  reconcileNationalTeamMilitaryExemptionsInPlace(imported);
  syncMlbExportsWithOverseasInPlace(imported);
  ensureVirtualForeignPortraitsInPlace(imported);
  syncVirtualForeignTeamPortraitsInPlace(imported);
  ensureVirtualDraftedRookiePortraitsInPlace(imported);
  sanitizeDepartedPlayersInPlace(imported);
  ensureClubFinancesInPlace(imported);
  syncExpansionClubIdentity(imported.expansion?.profile ?? null);
  setActiveCustomTeamNames(imported.customTeamNames);
  const savedOk = saveCareer(imported, undefined, { mode: 'manual', skipAutoBackup: true });
  if (!savedOk) {
    throw new Error(
      getLastSaveError() || '불러온 세이브를 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'
    );
  }
  return imported;
}

/**
 * 테스트 전용: 내부 메모리 캐시 초기화 (브라우저 런타임에서는 호출하지 않음)
 */
export function __resetStorageMemoryCacheForTests(): void {
  if (pendingIdbFlushTimer !== null) {
    clearTimeout(pendingIdbFlushTimer);
    pendingIdbFlushTimer = null;
  }
  pendingIdbSaveTasks.clear();
  inFlightIdbSaveTasks.clear();
  slotMutationEpoch.clear();
  slotDeletionCount.clear();
  slotPersistChain.clear();
  pendingIdbSince = null;
  idbConfirmedCareerIds.clear();
  idbOpenFailed = false;
  memoryCareersCache.clear();
  memoryAutoBackupsCache.clear();
  memoryAutoBackupSnapshotsCache.clear();
  memorySlotBytes.clear();
  memoryCompressedCache.clear();
  legacyMigrated = false;
  lastSaveErrorMessage = null;
  cachedCareerIdbPromise = null;
  idbHydrationPromise = null;
}
