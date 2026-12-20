import assert from 'node:assert/strict';
import {
  DEFAULT_LIVE_SPECTATOR_PREFS,
  LIVE_SPECTATOR_PREFS_KEY,
  loadLiveSpectatorPrefs,
  resolveRestoredLive3DRate,
  saveLiveSpectatorPrefs,
} from '../liveSpectatorPrefs';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function run() {
  // 1. Defaults on empty or corrupted storage
  const empty = createMemoryStorage();
  assert.deepEqual(loadLiveSpectatorPrefs(empty), DEFAULT_LIVE_SPECTATOR_PREFS);

  const broken = createMemoryStorage();
  broken.setItem(LIVE_SPECTATOR_PREFS_KEY, '{bad-json');
  assert.deepEqual(loadLiveSpectatorPrefs(broken), DEFAULT_LIVE_SPECTATOR_PREFS);

  // 2. Persist & merge all spectator preferences across games
  const storage = createMemoryStorage();
  saveLiveSpectatorPrefs(
    {
      speed: 'fast',
      pauseOnKey: false,
      soundOn: false,
      rightTab: 'box',
    },
    storage
  );
  saveLiveSpectatorPrefs({ autoManageUser: true, greenLight: false }, storage);

  assert.deepEqual(loadLiveSpectatorPrefs(storage), {
    speed: 'fast',
    pauseOnKey: false,
    soundOn: false,
    rightTab: 'box',
    autoManageUser: true,
    greenLight: false,
  });

  // 3. Subsequent partial update preserves previously saved flags
  saveLiveSpectatorPrefs({ speed: 'slow', rightTab: 'lineup' }, storage);
  assert.deepEqual(loadLiveSpectatorPrefs(storage), {
    speed: 'slow',
    pauseOnKey: false,
    soundOn: false,
    rightTab: 'lineup',
    autoManageUser: true,
    greenLight: false,
  });

  // 4. Sanitizes invalid field values to safe defaults
  const invalid = createMemoryStorage();
  invalid.setItem(
    LIVE_SPECTATOR_PREFS_KEY,
    JSON.stringify({
      speed: 'turbo',
      pauseOnKey: 'no',
      soundOn: false,
      rightTab: 'unknown',
      autoManageUser: true,
      greenLight: 123,
    })
  );
  assert.deepEqual(loadLiveSpectatorPrefs(invalid), {
    speed: 'normal',
    pauseOnKey: true,
    soundOn: false,
    rightTab: 'log',
    autoManageUser: true,
    greenLight: true,
  });

  // 5. Restores last non-zero 3D playback rate when paused at exit
  assert.equal(resolveRestoredLive3DRate(4, 2), 4);
  assert.equal(resolveRestoredLive3DRate(0, 4), 4);
  assert.equal(resolveRestoredLive3DRate(0, 8), 8);
  assert.equal(resolveRestoredLive3DRate(0, undefined), 1);
  assert.equal(resolveRestoredLive3DRate(99, 2), 2);
  assert.equal(resolveRestoredLive3DRate(undefined, undefined), 1);

  console.log('liveSpectatorPrefs tests passed');
}

run();
