export type LiveSpeed = 'slow' | 'normal' | 'fast';
export type LiveRightTab = 'log' | 'box' | 'lineup' | 'bullpen' | 'zone';

export interface LiveSpectatorPrefs {
  speed: LiveSpeed;
  pauseOnKey: boolean;
  soundOn: boolean;
  rightTab: LiveRightTab;
  autoManageUser: boolean;
  greenLight: boolean;
}

export const LIVE_SPECTATOR_PREFS_KEY = 'kpb-live-spectator-prefs-v1';

export const DEFAULT_LIVE_SPECTATOR_PREFS: LiveSpectatorPrefs = {
  speed: 'normal',
  pauseOnKey: true,
  soundOn: true,
  rightTab: 'log',
  autoManageUser: false,
  greenLight: true,
};

const VALID_SPEEDS = new Set<LiveSpeed>(['slow', 'normal', 'fast']);
const VALID_RIGHT_TABS = new Set<LiveRightTab>(['log', 'box', 'lineup', 'bullpen', 'zone']);

function getDefaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeLiveSpectatorPrefs(raw: unknown): LiveSpectatorPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LIVE_SPECTATOR_PREFS };
  }
  const obj = raw as Partial<Record<keyof LiveSpectatorPrefs, unknown>>;
  const speed = typeof obj.speed === 'string' && VALID_SPEEDS.has(obj.speed as LiveSpeed)
    ? (obj.speed as LiveSpeed)
    : DEFAULT_LIVE_SPECTATOR_PREFS.speed;
  const rightTab = typeof obj.rightTab === 'string' && VALID_RIGHT_TABS.has(obj.rightTab as LiveRightTab)
    ? (obj.rightTab as LiveRightTab)
    : DEFAULT_LIVE_SPECTATOR_PREFS.rightTab;

  return {
    speed,
    pauseOnKey: typeof obj.pauseOnKey === 'boolean' ? obj.pauseOnKey : DEFAULT_LIVE_SPECTATOR_PREFS.pauseOnKey,
    soundOn: typeof obj.soundOn === 'boolean' ? obj.soundOn : DEFAULT_LIVE_SPECTATOR_PREFS.soundOn,
    rightTab,
    autoManageUser: typeof obj.autoManageUser === 'boolean' ? obj.autoManageUser : DEFAULT_LIVE_SPECTATOR_PREFS.autoManageUser,
    greenLight: typeof obj.greenLight === 'boolean' ? obj.greenLight : DEFAULT_LIVE_SPECTATOR_PREFS.greenLight,
  };
}

export function loadLiveSpectatorPrefs(storage?: Pick<Storage, 'getItem'> | null): LiveSpectatorPrefs {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return { ...DEFAULT_LIVE_SPECTATOR_PREFS };
  try {
    const raw = store.getItem(LIVE_SPECTATOR_PREFS_KEY);
    if (!raw) return { ...DEFAULT_LIVE_SPECTATOR_PREFS };
    return normalizeLiveSpectatorPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LIVE_SPECTATOR_PREFS };
  }
}

export function saveLiveSpectatorPrefs(
  patch: Partial<LiveSpectatorPrefs>,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): LiveSpectatorPrefs {
  const store = storage === undefined ? getDefaultStorage() : storage;
  const current = loadLiveSpectatorPrefs(store);
  const next = normalizeLiveSpectatorPrefs({ ...current, ...patch });
  if (store) {
    try {
      store.setItem(LIVE_SPECTATOR_PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  return next;
}

export type Live3DPlaybackRate = 0 | 1 | 2 | 4 | 8;
export type Live3DNonZeroRate = 1 | 2 | 4 | 8;

const VALID_NON_ZERO_RATES = new Set<Live3DNonZeroRate>([1, 2, 4, 8]);

export function resolveRestoredLive3DRate(
  savedRate: unknown,
  savedLastRate: unknown,
  fallback: Live3DNonZeroRate = 1
): Live3DNonZeroRate {
  if (typeof savedRate === 'number' && VALID_NON_ZERO_RATES.has(savedRate as Live3DNonZeroRate)) {
    return savedRate as Live3DNonZeroRate;
  }
  if (savedRate === 0 && typeof savedLastRate === 'number' && VALID_NON_ZERO_RATES.has(savedLastRate as Live3DNonZeroRate)) {
    return savedLastRate as Live3DNonZeroRate;
  }
  if (typeof savedLastRate === 'number' && VALID_NON_ZERO_RATES.has(savedLastRate as Live3DNonZeroRate)) {
    return savedLastRate as Live3DNonZeroRate;
  }
  return fallback;
}
