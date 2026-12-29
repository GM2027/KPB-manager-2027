import { markEarlierEditorPhotosInPlace } from '../engine/editorPhoto';
import { normalizeMlbPostingLimit } from '../engine/mlbPostingLimit';
import { PreGameEditorStore } from '../types/kbo';

const PREGAME_EDITOR_STORAGE_KEY = 'kbo_gm_2027_pregame_editor_v1';

export function createEmptyPreGameEditorStore(): PreGameEditorStore {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    playerPatches: {},
    createdPlayers: [],
    overseasPatches: {},
    overseasReturnedToKbo: {},
    clubCashOverrides: {},
    clubBudgetCapOverrides: {},
    clubFacilityOverrides: {},
    clubTicketPolicyOverrides: {},
    clubKrwUnpaidOverrides: {},
    clubLogoOverrides: {},
    clubNameOverrides: {},
    coachPatches: {},
    retiredNumberActions: [],
    history: [],
  };
}

export function loadPreGameEditorStore(): PreGameEditorStore {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyPreGameEditorStore();
  }
  try {
    const raw = window.localStorage.getItem(PREGAME_EDITOR_STORAGE_KEY);
    if (!raw) return createEmptyPreGameEditorStore();
    const parsed = JSON.parse(raw) as Partial<PreGameEditorStore>;
    markEarlierEditorPhotosInPlace([...Object.values(parsed.playerPatches ?? {}), ...(Array.isArray(parsed.createdPlayers) ? parsed.createdPlayers : [])], Array.isArray(parsed.history) ? parsed.history : []);
    return {
      version: 1,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      playerPatches: parsed.playerPatches ?? {},
      createdPlayers: Array.isArray(parsed.createdPlayers) ? parsed.createdPlayers : [],
      overseasPatches: parsed.overseasPatches ?? {},
      overseasReturnedToKbo: parsed.overseasReturnedToKbo ?? {},
      clubCashOverrides: parsed.clubCashOverrides ?? {},
      clubBudgetCapOverrides: parsed.clubBudgetCapOverrides ?? {},
      clubFacilityOverrides: parsed.clubFacilityOverrides ?? {},
      clubTicketPolicyOverrides: parsed.clubTicketPolicyOverrides ?? {},
      clubKrwUnpaidOverrides: parsed.clubKrwUnpaidOverrides ?? {},
      clubLogoOverrides: parsed.clubLogoOverrides ?? {},
      clubNameOverrides: parsed.clubNameOverrides ?? {},
      coachPatches: parsed.coachPatches ?? {},
      retiredNumberActions: Array.isArray(parsed.retiredNumberActions) ? parsed.retiredNumberActions : [],
      gmDismissalDisabled: Boolean(parsed.gmDismissalDisabled),
      maxMlbPostingsPerSeason: normalizeMlbPostingLimit(parsed.maxMlbPostingsPerSeason),
      editorNoInjuries: Boolean(parsed.editorNoInjuries),
      editorForceTrades: Boolean(parsed.editorForceTrades),
      editorRevealAllRatings: Boolean(parsed.editorRevealAllRatings),
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return createEmptyPreGameEditorStore();
  }
}

/**
 * 프리게임 에디터 저장. 저장 공간이 모자라면 이력에 남은 이전 이미지 → 이력 전체 순으로 줄여 다시 시도한다.
 * @returns 실제로 저장됐는지 (false = 새 게임에 반영되지 않으므로 사용자에게 알려야 함)
 */
export function savePreGameEditorStore(store: PreGameEditorStore): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  const isImageHistory = (h: PreGameEditorStore['history'][number]) =>
    typeof h.prevSnapshot === 'string' && h.prevSnapshot.startsWith('data:');
  const attempts = [
    () => store.history,
    () => store.history.filter((h) => !isImageHistory(h)),
    () => [],
  ];
  for (const historyOf of attempts) {
    try {
      const payload: PreGameEditorStore = {
        ...store,
        version: 1,
        updatedAt: new Date().toISOString(),
        history: historyOf(),
      };
      window.localStorage.setItem(PREGAME_EDITOR_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      // 저장 공간 부족: 이력을 줄여 다시 시도
    }
  }
  return false;
}

export function resetPreGameEditorStore(): PreGameEditorStore {
  const empty = createEmptyPreGameEditorStore();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(PREGAME_EDITOR_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return empty;
}

export function countPreGameEditorChanges(store: PreGameEditorStore): number {
  return (
    Object.keys(store.playerPatches).length +
    store.createdPlayers.length +
    Object.keys(store.overseasPatches).length +
    Object.keys(store.overseasReturnedToKbo ?? {}).length +
    Object.keys(store.clubCashOverrides).length +
    Object.keys(store.clubBudgetCapOverrides).length +
    Object.keys(store.clubFacilityOverrides).length +
    Object.keys(store.clubTicketPolicyOverrides ?? {}).length +
    Object.keys(store.clubKrwUnpaidOverrides ?? {}).length +
    Object.keys(store.clubLogoOverrides ?? {}).length +
    Object.keys(store.clubNameOverrides ?? {}).length +
    Object.keys(store.coachPatches ?? {}).length +
    (store.retiredNumberActions?.length ?? 0) +
    (store.gmDismissalDisabled ? 1 : 0) +
    (normalizeMlbPostingLimit(store.maxMlbPostingsPerSeason) > 1 ? 1 : 0) +
    (store.editorNoInjuries ? 1 : 0) +
    (store.editorForceTrades ? 1 : 0) +
    (store.editorRevealAllRatings ? 1 : 0)
  );
}
