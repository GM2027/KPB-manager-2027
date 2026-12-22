import assert from 'node:assert/strict';
import {
  BGM_STORAGE_KEY,
  BgmManager,
  buildSmartShuffledQueue,
  getTrackFamily,
} from '../../audio/bgmManager';
import { BGM_PLAYLIST } from '../../audio/bgmPlaylist';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

function run() {
  // 1. 전체 71곡 중복 없는 스마트 셔플: 동일 패밀리 인접 0회 & 동일 무드 연속 최소화
  const allIndices = Array.from({ length: BGM_PLAYLIST.length }, (_, i) => i);
  for (let trial = 0; trial < 50; trial += 1) {
    const queue = buildSmartShuffledQueue(allIndices, { playlist: BGM_PLAYLIST });
    assert.equal(queue.length, BGM_PLAYLIST.length, '전체 곡 수가 유지되어야 합니다');
    assert.equal(new Set(queue).size, BGM_PLAYLIST.length, '한 사이클 내 중복 곡이 없어야 합니다');

    let adjacentSameFamily = 0;
    let adjacentSameMood = 0;
    for (let i = 1; i < queue.length; i += 1) {
      const prev = BGM_PLAYLIST[queue[i - 1]];
      const curr = BGM_PLAYLIST[queue[i]];
      if (getTrackFamily(prev) === getTrackFamily(curr)) {
        adjacentSameFamily += 1;
      }
      if (prev.mood === curr.mood) {
        adjacentSameMood += 1;
      }
    }

    assert.equal(adjacentSameFamily, 0, `같은 시리즈/변형 곡이 연달아 배치되면 안 됩니다 (trial=${trial})`);
    assert.ok(
      adjacentSameMood <= 3,
      `같은 무드 연속 배치는 3회 이하로 분산되어야 합니다 (actual=${adjacentSameMood}, trial=${trial})`,
    );
  }

  // 2. 사이클 경계 분리: 직전 사이클 마지막 16곡이 새 사이클 초반 12곡에 겹치지 않아야 함
  const cycle1 = buildSmartShuffledQueue(allIndices, { playlist: BGM_PLAYLIST });
  const recentTail = cycle1.slice(-16);
  const recentSet = new Set(recentTail);
  const cycle2 = buildSmartShuffledQueue(allIndices, {
    recentIndices: recentTail,
    avoidFirstIndex: cycle1[cycle1.length - 1],
    playlist: BGM_PLAYLIST,
  });
  assert.equal(cycle2.length, BGM_PLAYLIST.length);
  const earlyOverlap = cycle2.slice(0, 12).filter((idx) => recentSet.has(idx));
  assert.equal(earlyOverlap.length, 0, '새 사이클 초반에 직전 재생 곡이 바로 다시 나오면 안 됩니다');

  // 3. 새로고침/재접속(localStorage 영구 큐) 시뮬레이션: 3번 나눠 접속해도 71곡 중복 없이 완주
  const storage = createMemoryStorage();
  const playedIds: string[] = [];

  const session1 = new BgmManager(storage);
  playedIds.push(session1.getState().currentTrack.id);
  for (let i = 0; i < 24; i += 1) {
    session1.nextTrack(true);
    playedIds.push(session1.getState().currentTrack.id);
  }

  const session2 = new BgmManager(storage);
  playedIds.push(session2.getState().currentTrack.id);
  for (let i = 0; i < 22; i += 1) {
    session2.nextTrack(true);
    playedIds.push(session2.getState().currentTrack.id);
  }

  const session3 = new BgmManager(storage);
  playedIds.push(session3.getState().currentTrack.id);
  for (let i = 0; i < BGM_PLAYLIST.length - 48 - 1; i += 1) {
    session3.nextTrack(true);
    playedIds.push(session3.getState().currentTrack.id);
  }

  assert.equal(playedIds.length, BGM_PLAYLIST.length);
  assert.equal(new Set(playedIds).size, BGM_PLAYLIST.length, '재접속을 거쳐도 71곡 모두 중복 없이 1회씩 재생되어야 합니다');
  assert.equal(session3.getState().playedInCycle, BGM_PLAYLIST.length);
  assert.equal(session3.getState().remainingInCycle, 0);

  // 4. 패치로 신규 추가된 곡 자동 편입 검증
  const patchStorage = createMemoryStorage();
  const existingKnown = BGM_PLAYLIST.slice(0, BGM_PLAYLIST.length - 3).map((t) => t.id);
  const newTrackIds = BGM_PLAYLIST.slice(-3).map((t) => t.id);
  patchStorage.setItem(
    BGM_STORAGE_KEY,
    JSON.stringify({
      enabled: true,
      repeatOne: false,
      remainingQueue: [BGM_PLAYLIST[0].id, BGM_PLAYLIST[1].id],
      knownTrackIds: existingKnown,
      lastTrackId: BGM_PLAYLIST[2].id,
    }),
  );

  const patchManager = new BgmManager(patchStorage);
  const seen = new Set<string>([patchManager.getState().currentTrack.id]);
  for (let i = 0; i < 4; i += 1) {
    patchManager.nextTrack(true);
    seen.add(patchManager.getState().currentTrack.id);
  }
  for (const newId of newTrackIds) {
    assert.ok(seen.has(newId), `신규 추가 곡(${newId})이 현재 사이클에 즉시 편입되어야 합니다`);
  }

  // 5. 실시간 경기 화면 진입/이탈 시 새 랜덤 곡 전환 (한 곡 반복 시에는 유지)
  const liveStorage = createMemoryStorage();
  const liveManager = new BgmManager(liveStorage);

  const beforeLiveId = liveManager.getState().currentTrack.id;
  liveManager.suspend('live_session');
  liveManager.suspend('live_game_view');
  liveManager.resumeFromSuspend('live_game_view');
  assert.equal(liveManager.getState().currentTrack.id, beforeLiveId, '아직 live_session이 남았으므로 대기해야 합니다');

  liveManager.resumeFromSuspend('live_session');
  const afterLiveId = liveManager.getState().currentTrack.id;
  assert.notEqual(afterLiveId, beforeLiveId, '실시간 경기 종료 후에는 직전 곡 대신 새로운 랜덤 곡으로 전환되어야 합니다');

  liveManager.toggleRepeatOne();
  const repeatedId = liveManager.getState().currentTrack.id;
  liveManager.suspend('live_session');
  liveManager.resumeFromSuspend('live_session');
  assert.equal(liveManager.getState().currentTrack.id, repeatedId, '한 곡 반복 모드에서는 경기 종료 후에도 현재 곡을 유지해야 합니다');

  console.log(`bgmShuffleVariety.test.ts PASSED (${BGM_PLAYLIST.length}-track smart shuffle, reload persistence, patch auto-inject, live resume fresh track)`);
}

run();
