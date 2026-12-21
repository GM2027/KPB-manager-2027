/**
 * KPB GM 2027 배경음악(BGM) 스트리밍 플레이어
 * - HTML5 Audio 기반 경량 스트리밍 (전체 트랙 사전 디코딩 없이 현재 재생 곡만 로드)
 * - audioManager의 전체 음소거 · 전체 음량 · 배경음악 음량과 실시간 동기화
 * - 브라우저 자동재생 정책 준수: 첫 사용자 클릭/키입력 직후 자동 재생 시작
 * - 전체 곡 중복 방지 스마트 셔플(세션/새로고침 간 큐 영구 유지 · 동일 분위기/시리즈 연속 배치 방지)
 * - 실시간 경기 화면 종료 복귀 시 새 랜덤 곡 자동 전환 · 한 곡 반복 · 이전/다음 곡 지원
 */
import { audioManager, AudioSettings } from './audioManager';
import { BGM_PLAYLIST, BgmTrack, resolveBgmTrackUrl } from './bgmPlaylist';

export const BGM_STORAGE_KEY = 'kpb_gm_2027_bgm_state_v1';
const BGM_HEADROOM = 0.52;
const RECENT_HISTORY_LIMIT = 24;
const FAMILY_GAP_WINDOW = 5;
const LIVE_GAME_SUSPEND_REASONS = new Set(['live_session', 'live_game_view']);

export interface BgmPlayerState {
  enabled: boolean;
  isPlaying: boolean;
  shuffle: boolean;
  repeatOne: boolean;
  currentIndex: number;
  currentTrack: BgmTrack;
  totalTracks: number;
  playedInCycle: number;
  remainingInCycle: number;
  waitingForGesture: boolean;
}

interface PersistedBgmPrefs {
  enabled: boolean;
  repeatOne: boolean;
  /** 현재 셔플 사이클에서 아직 재생되지 않은 트랙 ID 큐 (앞에서부터 소비) */
  remainingQueue?: string[];
  /** 최근 재생한 트랙 ID 목록 (가장 최근 곡이 배열 끝) */
  recentTrackIds?: string[];
  /** 마지막 저장 시점의 전체 플레이리스트 ID (신규 추가 곡 자동 삽입용) */
  knownTrackIds?: string[];
  /** 마지막으로 선택/재생 중이던 트랙 ID */
  lastTrackId?: string;
}

type BgmListener = (state: BgmPlayerState) => void;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * 암호학적 난수(crypto.getRandomValues) 우선 사용으로 편향 없는 정수 난수 생성
 */
function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  try {
    const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      const maxUint32 = 0x100000000;
      const limit = maxUint32 - (maxUint32 % maxExclusive);
      let v = 0;
      do {
        cryptoObj.getRandomValues(buf);
        v = buf[0];
      } while (v >= limit);
      return v % maxExclusive;
    }
  } catch {
    // fallback to Math.random
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * 유사 테마/시리즈 변형 곡(예: Apex Pace / Apex Pace 2, Full Sprint / Full Sprint 2 등)을
 * 같은 패밀리로 묶어 연달아 재생되지 않도록 간격을 확보합니다.
 */
export function getTrackFamily(track: BgmTrack): string {
  const id = track.id;
  if (id.startsWith('diamond-season')) return 'diamond-season';
  if (
    id.startsWith('our-season') ||
    id === 'running-our-season' ||
    id === 'on-my-way'
  ) {
    return 'our-season';
  }
  if (id.startsWith('apex-')) return 'apex';
  if (id.startsWith('full-sprint')) return 'full-sprint';
  if (id.startsWith('full-swing') || id === 'bottom-9th-two-outs') return 'full-swing';
  if (id.startsWith('grand-slam')) return 'grand-slam';
  if (id.startsWith('full-count')) return 'full-count';
  if (id === 'run-through-the-blue-wind' || id === 'run-with-the-blue-breeze') {
    return 'blue-wind';
  }
  if (id === 'match-point' || id === 'ping-pong-rally') return 'match-point';
  if (
    id === 'home-run-drive' ||
    id === 'summer-home-run' ||
    id === 'comeback-home-run'
  ) {
    return 'home-run';
  }
  return id.replace(/-\d+$/, '');
}

function fisherYatesCopy(items: readonly number[]): number[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export interface SmartShuffleOptions {
  recentIndices?: readonly number[];
  avoidFirstIndex?: number;
  playlist?: readonly BgmTrack[];
}

/**
 * 전체 곡 중복 없이 재생 순서를 생성하되,
 * 1) 직전 사이클 끝부분 최근 재생 곡이 새 사이클 초반에 다시 나오지 않도록 분리
 * 2) 같은 시리즈/변형 곡(패밀리)은 최소 수 곡 이상 간격 확보
 * 3) 같은 무드(특히 비중이 큰 '열정 · 스피드')가 연달아 몰리지 않도록 균형 분산
 */
export function buildSmartShuffledQueue(
  indices: readonly number[],
  options: SmartShuffleOptions = {},
): number[] {
  const playlist = options.playlist ?? BGM_PLAYLIST;
  if (indices.length <= 1) return [...indices];

  const pool = fisherYatesCopy(indices);
  const recentIndices = options.recentIndices ?? [];
  const avoidFirstIndex = options.avoidFirstIndex;
  const boundaryWindow = Math.min(16, Math.floor(indices.length / 3));
  const recentBoundarySet = new Set(recentIndices.slice(-boundaryWindow));

  const moodCounts = new Map<string, number>();
  const familyCounts = new Map<string, number>();
  for (const idx of pool) {
    const track = playlist[idx];
    const mood = track?.mood ?? 'default';
    moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
    if (track) {
      const fam = getTrackFamily(track);
      familyCounts.set(fam, (familyCounts.get(fam) ?? 0) + 1);
    }
  }

  const result: number[] = [];

  for (let pos = 0; pos < indices.length; pos += 1) {
    const prevIdx =
      pos > 0
        ? result[pos - 1]
        : avoidFirstIndex !== undefined
          ? avoidFirstIndex
          : recentIndices[recentIndices.length - 1];
    const prev2Idx =
      pos > 1
        ? result[pos - 2]
        : pos === 1
          ? avoidFirstIndex !== undefined
            ? avoidFirstIndex
            : recentIndices[recentIndices.length - 1]
          : recentIndices[recentIndices.length - 2];

    const prevMood = prevIdx !== undefined ? playlist[prevIdx]?.mood : undefined;
    const prev2Mood = prev2Idx !== undefined ? playlist[prev2Idx]?.mood : undefined;

    const recentFamilies = new Set<string>();
    const combinedTailCount = Math.min(FAMILY_GAP_WINDOW, recentIndices.length + result.length);
    for (let k = 1; k <= combinedTailCount; k += 1) {
      const idx =
        k <= result.length
          ? result[result.length - k]
          : recentIndices[recentIndices.length - (k - result.length)];
      if (idx !== undefined && playlist[idx]) {
        recentFamilies.add(getTrackFamily(playlist[idx]));
      }
    }
    if (pos === 0 && avoidFirstIndex !== undefined && playlist[avoidFirstIndex]) {
      recentFamilies.add(getTrackFamily(playlist[avoidFirstIndex]));
    }

    // 남은 풀에서 특정 무드 비중이 48% 이상이면, 직전 곡과 다른 무드일 때 우선 소진해 후반 몰림 방지
    let pacingMood: string | undefined;
    const remainingTotal = pool.length;
    for (const [mood, count] of moodCounts.entries()) {
      if (count / remainingTotal >= 0.48 && mood !== prevMood) {
        pacingMood = mood;
        break;
      }
    }

    let minPenalty = Number.POSITIVE_INFINITY;
    let bestPoolPositions: number[] = [];

    for (let p = 0; p < pool.length; p += 1) {
      const idx = pool[p];
      const track = playlist[idx];
      if (!track) continue;

      const fam = getTrackFamily(track);
      const famRemaining = familyCounts.get(fam) ?? 1;

      let penalty = 0;
      if (idx === prevIdx || (pos === 0 && idx === avoidFirstIndex)) {
        penalty += 1000;
      }
      if (pos < boundaryWindow && recentBoundarySet.has(idx)) {
        penalty += 220;
      }
      if (recentFamilies.has(fam)) {
        penalty += 90;
      } else if (famRemaining >= 2 && remainingTotal <= 20) {
        // 후반부에 같은 시리즈 변형 곡이 2곡 이상 남아 몰리지 않도록 선제 분산
        penalty -= 5;
      }
      if (prevMood && track.mood === prevMood) {
        penalty += 35;
      }
      if (prev2Mood && track.mood === prev2Mood) {
        penalty += 10;
      }
      if (pacingMood && track.mood !== pacingMood) {
        penalty += 12;
      }

      if (penalty < minPenalty) {
        minPenalty = penalty;
        bestPoolPositions = [p];
      } else if (penalty === minPenalty) {
        bestPoolPositions.push(p);
      }
    }

    const chosenPoolPos =
      bestPoolPositions.length > 0
        ? bestPoolPositions[randomInt(bestPoolPositions.length)]
        : 0;
    const [chosenIdx] = pool.splice(chosenPoolPos, 1);
    result.push(chosenIdx);

    const chosenTrack = playlist[chosenIdx];
    const chosenMood = chosenTrack?.mood ?? 'default';
    const nextMoodCount = (moodCounts.get(chosenMood) ?? 1) - 1;
    if (nextMoodCount <= 0) {
      moodCounts.delete(chosenMood);
    } else {
      moodCounts.set(chosenMood, nextMoodCount);
    }
    if (chosenTrack) {
      const chosenFam = getTrackFamily(chosenTrack);
      const nextFamCount = (familyCounts.get(chosenFam) ?? 1) - 1;
      if (nextFamCount <= 0) {
        familyCounts.delete(chosenFam);
      } else {
        familyCounts.set(chosenFam, nextFamCount);
      }
    }
  }

  // 마지막 미세 보정: 드물게 후반 끝자락에서 같은 패밀리가 인접했다면 안전한 위치와 교환
  const famOf = (pos: number): string | undefined => {
    const idx = result[pos];
    return idx !== undefined && playlist[idx] ? getTrackFamily(playlist[idx]) : undefined;
  };
  const moodOf = (pos: number): string | undefined => {
    const idx = result[pos];
    return idx !== undefined && playlist[idx] ? playlist[idx].mood : undefined;
  };
  for (let i = 1; i < result.length; i += 1) {
    if (famOf(i) !== undefined && famOf(i) === famOf(i - 1)) {
      const targetIdx = result[i];
      const targetFam = famOf(i)!;
      const targetMood = moodOf(i);
      const prevFamAtI = famOf(i - 1);
      const nextFamAtI = i + 1 < result.length ? famOf(i + 1) : undefined;
      for (let j = Math.max(1, boundaryWindow); j < result.length - 1; j += 1) {
        if (Math.abs(j - i) <= 1) continue;
        const candIdx = result[j];
        const candFam = famOf(j);
        const candMood = moodOf(j);
        if (!candFam || candFam === targetFam) continue;
        if (candFam === prevFamAtI || candFam === nextFamAtI) continue;
        if (famOf(j - 1) === targetFam || famOf(j + 1) === targetFam) continue;
        // 가능한 한 무드 균형도 유지
        if (candMood !== targetMood && (moodOf(i - 1) === candMood || moodOf(j - 1) === targetMood)) {
          continue;
        }
        result[i] = candIdx;
        result[j] = targetIdx;
        break;
      }
    }
  }

  return result;
}

export class BgmManager {
  private audioEl: HTMLAudioElement | null = null;
  private enabled = true;
  private readonly shuffle = true;
  private repeatOne = false;
  /** 현재 사이클에서 앞으로 재생할 곡 인덱스 큐 (index 0이 다음 재생 곡) */
  private shuffleQueue: number[] = [];
  /** 최근 재생한 곡 인덱스 목록 (가장 최근 곡이 배열 끝) */
  private recentIndices: number[] = [];
  private currentIndex = 0;
  private isPlaying = false;
  private waitingForGesture = false;
  private userPaused = false;
  private suspendedReasons = new Set<string>();
  private pendingLiveGameFreshTrack = false;
  private history: number[] = [];
  private consecutiveErrors = 0;
  private playRequestSeq = 0;
  private listeners = new Set<BgmListener>();
  private audioSettings: AudioSettings = audioManager.getSettings();
  private cachedState: BgmPlayerState;
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
    this.initializeFromStorage();
    this.cachedState = this.buildState();
    audioManager.subscribe((next) => {
      this.audioSettings = next;
      this.syncVolumeAndPlayback();
    });
  }

  private getTrackIndexById(id: string): number {
    return BGM_PLAYLIST.findIndex((t) => t.id === id);
  }

  private recordRecent(index: number): void {
    this.recentIndices = this.recentIndices.filter((i) => i !== index);
    this.recentIndices.push(index);
    if (this.recentIndices.length > RECENT_HISTORY_LIMIT) {
      this.recentIndices = this.recentIndices.slice(-RECENT_HISTORY_LIMIT);
    }
  }

  private buildFullCycleQueue(avoidFirstIndex?: number): number[] {
    const allIndices = Array.from({ length: BGM_PLAYLIST.length }, (_, i) => i);
    return buildSmartShuffledQueue(allIndices, {
      recentIndices: this.recentIndices,
      avoidFirstIndex,
      playlist: BGM_PLAYLIST,
    });
  }

  private initializeFromStorage(): void {
    const total = BGM_PLAYLIST.length;
    if (total === 0) return;

    let lastTrackIndex: number | undefined;
    let restoredQueue: number[] = [];
    let knownIdSet: Set<string> | null = null;

    if (this.storage) {
      try {
        const raw = this.storage.getItem(BGM_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedBgmPrefs>;
          if (typeof parsed.enabled === 'boolean') this.enabled = parsed.enabled;
          if (typeof parsed.repeatOne === 'boolean') this.repeatOne = parsed.repeatOne;

          if (Array.isArray(parsed.recentTrackIds)) {
            const seenRecent = new Set<number>();
            for (const id of parsed.recentTrackIds) {
              if (typeof id !== 'string') continue;
              const idx = this.getTrackIndexById(id);
              if (idx >= 0 && !seenRecent.has(idx)) {
                seenRecent.add(idx);
                this.recentIndices.push(idx);
              }
            }
            if (this.recentIndices.length > RECENT_HISTORY_LIMIT) {
              this.recentIndices = this.recentIndices.slice(-RECENT_HISTORY_LIMIT);
            }
          }

          if (typeof parsed.lastTrackId === 'string') {
            const idx = this.getTrackIndexById(parsed.lastTrackId);
            if (idx >= 0) lastTrackIndex = idx;
          }

          if (Array.isArray(parsed.knownTrackIds)) {
            knownIdSet = new Set(parsed.knownTrackIds.filter((id): id is string => typeof id === 'string'));
          }

          if (Array.isArray(parsed.remainingQueue)) {
            const seenQueue = new Set<number>();
            for (const id of parsed.remainingQueue) {
              if (typeof id !== 'string') continue;
              const idx = this.getTrackIndexById(id);
              if (idx >= 0 && !seenQueue.has(idx)) {
                seenQueue.add(idx);
                restoredQueue.push(idx);
              }
            }
          }
        }
      } catch {
        // ignore corrupted storage
      }
    }

    // 패치로 새로 추가된 BGM 곡이 있다면 현재 진행 중인 셔플 큐에도 즉시 편입
    if (knownIdSet && restoredQueue.length > 0) {
      const queueSet = new Set(restoredQueue);
      const newlyAddedIndices: number[] = [];
      for (let i = 0; i < total; i += 1) {
        if (!knownIdSet.has(BGM_PLAYLIST[i].id) && !queueSet.has(i)) {
          newlyAddedIndices.push(i);
        }
      }
      if (newlyAddedIndices.length > 0) {
        restoredQueue = buildSmartShuffledQueue([...restoredQueue, ...newlyAddedIndices], {
          recentIndices: this.recentIndices,
          avoidFirstIndex: lastTrackIndex,
          playlist: BGM_PLAYLIST,
        });
      }
    }

    if (restoredQueue.length === 0) {
      this.shuffleQueue = this.buildFullCycleQueue(lastTrackIndex);
    } else {
      this.shuffleQueue = restoredQueue;
      // 복원된 큐의 첫 곡이 직전 세션 마지막 곡과 같다면 뒤쪽 곡과 교환해 매번 신선하게 시작
      if (
        lastTrackIndex !== undefined &&
        this.shuffleQueue.length > 1 &&
        this.shuffleQueue[0] === lastTrackIndex
      ) {
        const swapPos = 1 + randomInt(this.shuffleQueue.length - 1);
        const tmp = this.shuffleQueue[0];
        this.shuffleQueue[0] = this.shuffleQueue[swapPos];
        this.shuffleQueue[swapPos] = tmp;
      }
    }

    const first = this.shuffleQueue.shift();
    this.currentIndex = first !== undefined ? first : 0;
    this.recordRecent(this.currentIndex);
    this.persistPrefs();
  }

  private persistPrefs(): void {
    if (!this.storage) return;
    try {
      const currentTrack = BGM_PLAYLIST[this.currentIndex];
      const payload: PersistedBgmPrefs = {
        enabled: this.enabled,
        repeatOne: this.repeatOne,
        remainingQueue: this.shuffleQueue
          .map((idx) => BGM_PLAYLIST[idx]?.id)
          .filter((id): id is string => Boolean(id)),
        recentTrackIds: this.recentIndices
          .map((idx) => BGM_PLAYLIST[idx]?.id)
          .filter((id): id is string => Boolean(id)),
        knownTrackIds: BGM_PLAYLIST.map((t) => t.id),
        lastTrackId: currentTrack?.id,
      };
      this.storage.setItem(BGM_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }

  private buildState(): BgmPlayerState {
    const total = BGM_PLAYLIST.length;
    const track = BGM_PLAYLIST[this.currentIndex] ?? BGM_PLAYLIST[0];
    const remainingInCycle = Math.max(0, Math.min(total, this.shuffleQueue.length));
    const playedInCycle = Math.max(1, Math.min(total, total - remainingInCycle));
    return {
      enabled: this.enabled,
      isPlaying: this.isPlaying,
      shuffle: this.shuffle,
      repeatOne: this.repeatOne,
      currentIndex: this.currentIndex,
      currentTrack: track,
      totalTracks: total,
      playedInCycle,
      remainingInCycle,
      waitingForGesture: this.waitingForGesture,
    };
  }

  private notify(): void {
    this.cachedState = this.buildState();
    for (const fn of this.listeners) {
      try {
        fn(this.cachedState);
      } catch {
        // ignore listener errors
      }
    }
  }

  public getState(): BgmPlayerState {
    return this.cachedState;
  }

  public subscribe(listener: BgmListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private computeEffectiveVolume(): number {
    if (this.suspendedReasons.size > 0) return 0;
    if (!this.enabled) return 0;
    if (!this.audioSettings.masterEnabled) return 0;
    const master = Math.max(0, Math.min(100, this.audioSettings.masterVolume)) / 100;
    const bgm = Math.max(0, Math.min(100, this.audioSettings.bgmVolume)) / 100;
    return Math.max(0, Math.min(1, master * bgm * BGM_HEADROOM));
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.audioEl) return this.audioEl;

    const el = new Audio();
    el.preload = 'none';
    el.crossOrigin = 'anonymous';

    el.addEventListener('play', () => {
      this.isPlaying = true;
      this.waitingForGesture = false;
      this.consecutiveErrors = 0;
      this.notify();
    });

    el.addEventListener('pause', () => {
      if (!el.ended) {
        this.isPlaying = false;
        this.notify();
      }
    });

    el.addEventListener('ended', () => {
      if (this.suspendedReasons.size > 0 || !this.enabled || this.userPaused) {
        this.isPlaying = false;
        this.notify();
        return;
      }
      if (this.repeatOne) {
        el.currentTime = 0;
        void this.playCurrent(false);
      } else {
        this.nextTrack(true);
      }
    });

    el.addEventListener('error', () => {
      this.consecutiveErrors += 1;
      this.isPlaying = false;
      if (
        this.consecutiveErrors < Math.min(3, BGM_PLAYLIST.length) &&
        this.enabled &&
        !this.userPaused &&
        this.suspendedReasons.size === 0
      ) {
        this.nextTrack(true);
      } else {
        this.notify();
      }
    });

    this.audioEl = el;
    return el;
  }

  private syncVolumeAndPlayback(): void {
    const vol = this.computeEffectiveVolume();
    if (this.audioEl) {
      this.audioEl.volume = vol;
    }
    if (vol <= 0) {
      if (this.audioEl && !this.audioEl.paused) {
        this.audioEl.pause();
      }
      this.isPlaying = false;
      this.notify();
      return;
    }
    if (this.enabled && !this.userPaused && (!this.audioEl || this.audioEl.paused)) {
      void this.playCurrent(false);
    }
  }

  private loadTrackIntoElement(el: HTMLAudioElement): void {
    const track = BGM_PLAYLIST[this.currentIndex] ?? BGM_PLAYLIST[0];
    const targetUrl = resolveBgmTrackUrl(track);
    if (el.dataset.trackId !== track.id || !el.src) {
      el.dataset.trackId = track.id;
      el.src = targetUrl;
      el.load();
    }
  }

  public async playCurrent(fromUserGesture = true): Promise<boolean> {
    if (fromUserGesture) {
      this.userPaused = false;
    }
    const seq = ++this.playRequestSeq;
    const vol = this.computeEffectiveVolume();
    if (vol <= 0) {
      this.isPlaying = false;
      this.notify();
      return false;
    }

    const el = this.ensureAudioElement();
    if (!el) return false;

    this.loadTrackIntoElement(el);
    el.volume = vol;

    try {
      await el.play();
      // 재생 대기 중 경기 화면 진입(suspend)·일시정지·트랙 전환이 발생했으면 즉시 중단
      if (
        seq !== this.playRequestSeq ||
        this.suspendedReasons.size > 0 ||
        !this.enabled ||
        this.userPaused ||
        this.computeEffectiveVolume() <= 0
      ) {
        if (seq === this.playRequestSeq) {
          if (!el.paused) el.pause();
          this.isPlaying = false;
          this.notify();
        }
        return false;
      }
      this.isPlaying = true;
      this.waitingForGesture = false;
      this.notify();
      return true;
    } catch {
      if (seq !== this.playRequestSeq) return false;
      // Browser autoplay policy blocked before user gesture
      this.isPlaying = false;
      this.waitingForGesture = this.suspendedReasons.size === 0 && this.enabled && !this.userPaused;
      this.notify();
      return false;
    }
  }

  public pause(): void {
    this.playRequestSeq += 1;
    this.userPaused = true;
    this.waitingForGesture = false;
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.isPlaying = false;
    this.notify();
  }

  public togglePlayPause(): void {
    if (!this.enabled) {
      this.enabled = true;
      this.persistPrefs();
    }
    if (!this.audioSettings.masterEnabled) {
      audioManager.updateSettings({ masterEnabled: true });
    }
    if (this.audioSettings.bgmVolume <= 0) {
      audioManager.updateSettings({ bgmVolume: 65 });
    }
    if (this.isPlaying) {
      this.pause();
    } else {
      void this.playCurrent(true);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.persistPrefs();
    if (!enabled) {
      this.pause();
    } else {
      this.userPaused = false;
      if (this.computeEffectiveVolume() > 0) {
        void this.playCurrent(true);
      } else {
        this.notify();
      }
    }
  }

  public toggleEnabled(): void {
    this.setEnabled(!this.enabled);
  }

  /**
   * 실시간 경기 화면 등 BGM을 잠시 꺼야 하는 구간 진입 시 일시 중단
   * (사용자가 직접 일시정지한 상태 `userPaused`는 유지)
   */
  public suspend(reason: string): void {
    this.playRequestSeq += 1;
    this.suspendedReasons.add(reason);
    if (LIVE_GAME_SUSPEND_REASONS.has(reason)) {
      this.pendingLiveGameFreshTrack = true;
    }
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.isPlaying = false;
    this.notify();
  }

  /**
   * 일시 중단 구간 종료 시 원래 재생 상태(활성 & 미정지)로 자동 복귀
   * - 실시간 경기 종료 복귀 시에는 같은 곡을 반복 재생하지 않고 다음 미재생 랜덤 곡으로 전환
   */
  public resumeFromSuspend(reason: string): void {
    if (!this.suspendedReasons.delete(reason)) return;
    if (this.suspendedReasons.size === 0) {
      const shouldAdvanceFresh = this.pendingLiveGameFreshTrack;
      this.pendingLiveGameFreshTrack = false;
      if (this.enabled && !this.userPaused && this.computeEffectiveVolume() > 0) {
        if (shouldAdvanceFresh && !this.repeatOne && BGM_PLAYLIST.length > 1) {
          this.nextTrack(true);
          return;
        }
        void this.playCurrent(false);
        return;
      }
    }
    this.notify();
  }

  public isSuspended(): boolean {
    return this.suspendedReasons.size > 0;
  }

  public setBgmVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    const wasSilent =
      this.audioSettings.bgmVolume <= 0 || !this.audioSettings.masterEnabled || !this.enabled;
    const patch: Partial<AudioSettings> = { bgmVolume: clamped };
    if (clamped > 0 && !this.audioSettings.masterEnabled) {
      patch.masterEnabled = true;
    }
    if (clamped > 0 && !this.enabled) {
      this.enabled = true;
      this.userPaused = false;
      this.persistPrefs();
    }
    audioManager.updateSettings(patch);
    if (clamped > 0 && wasSilent && !this.isPlaying) {
      this.userPaused = false;
      void this.playCurrent(true);
    }
    this.notify();
  }

  public toggleShuffle(): void {
    // 항상 중복 방지 스마트 랜덤 재생 유지
    this.notify();
  }

  /**
   * 현재 남은 큐를 스마트 셔플로 즉시 재정렬하고 다음 미재생 곡으로 전환
   */
  public reshuffleAndNext(): void {
    if (BGM_PLAYLIST.length <= 1) {
      this.notify();
      return;
    }
    if (this.shuffleQueue.length > 1) {
      this.shuffleQueue = buildSmartShuffledQueue(this.shuffleQueue, {
        recentIndices: this.recentIndices,
        avoidFirstIndex: this.currentIndex,
        playlist: BGM_PLAYLIST,
      });
    } else {
      this.shuffleQueue = this.buildFullCycleQueue(this.currentIndex);
    }
    this.nextTrack(false);
  }

  public toggleRepeatOne(): void {
    this.repeatOne = !this.repeatOne;
    this.persistPrefs();
    this.notify();
  }

  private pickNextIndex(): number {
    const total = BGM_PLAYLIST.length;
    if (total <= 1) return 0;

    if (this.shuffleQueue.length === 0) {
      this.shuffleQueue = this.buildFullCycleQueue(this.currentIndex);
    }

    let next = this.shuffleQueue.shift();
    if (next === undefined || next === this.currentIndex) {
      if (this.shuffleQueue.length === 0) {
        this.shuffleQueue = this.buildFullCycleQueue(this.currentIndex);
      }
      next = this.shuffleQueue.shift();
      if (next === undefined || next === this.currentIndex) {
        return (this.currentIndex + 1) % total;
      }
    }
    return next;
  }

  public nextTrack(autoAdvance = false): void {
    this.history.push(this.currentIndex);
    if (this.history.length > 32) this.history.shift();
    this.currentIndex = this.pickNextIndex();
    this.recordRecent(this.currentIndex);
    this.persistPrefs();

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }

    if (!autoAdvance) {
      if (!this.enabled) {
        this.enabled = true;
        this.persistPrefs();
      }
      this.userPaused = false;
    }

    this.notify();
    if (this.computeEffectiveVolume() > 0 && !this.userPaused) {
      void this.playCurrent(!autoAdvance);
    }
  }

  public prevTrack(): void {
    if (this.audioEl && this.audioEl.currentTime > 4) {
      this.audioEl.currentTime = 0;
      if (!this.isPlaying && this.computeEffectiveVolume() > 0) {
        void this.playCurrent(true);
      }
      return;
    }
    const prev = this.history.pop();
    if (prev !== undefined) {
      this.currentIndex = prev;
    } else {
      this.currentIndex = (this.currentIndex - 1 + BGM_PLAYLIST.length) % BGM_PLAYLIST.length;
    }
    this.persistPrefs();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    if (!this.enabled) {
      this.enabled = true;
      this.persistPrefs();
    }
    this.userPaused = false;
    this.notify();
    if (this.computeEffectiveVolume() > 0) {
      void this.playCurrent(true);
    }
  }

  public selectTrack(trackId: string): void {
    const idx = BGM_PLAYLIST.findIndex((t) => t.id === trackId);
    if (idx < 0) return;
    if (idx !== this.currentIndex) {
      this.history.push(this.currentIndex);
      if (this.history.length > 32) this.history.shift();
    }
    this.currentIndex = idx;
    this.shuffleQueue = this.shuffleQueue.filter((i) => i !== idx);
    this.recordRecent(idx);
    this.enabled = true;
    this.userPaused = false;
    this.persistPrefs();
    if (!this.audioSettings.masterEnabled) {
      audioManager.updateSettings({ masterEnabled: true });
    }
    if (this.audioSettings.bgmVolume <= 0) {
      audioManager.updateSettings({ bgmVolume: 65 });
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    this.notify();
    void this.playCurrent(true);
  }

  /**
   * 앱 최초 마운트 시 자동재생 시도 + 브라우저 정책으로 차단된 경우 첫 사용자 클릭/키입력에서 즉시 시작
   */
  public installAutoStart(): () => void {
    if (typeof window === 'undefined') return () => {};

    // 페이지 진입 직후 자동재생 시도 (허용된 환경이면 바로 재생)
    if (this.enabled && !this.userPaused && this.computeEffectiveVolume() > 0) {
      void this.playCurrent(false);
    }

    const onGesture = () => {
      if (!this.enabled || this.userPaused) {
        cleanup();
        return;
      }
      if (this.isPlaying) {
        cleanup();
        return;
      }
      if (this.computeEffectiveVolume() > 0) {
        void this.playCurrent(false).then((started) => {
          if (started || !this.enabled || this.userPaused) {
            cleanup();
          }
        });
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
    };

    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('touchstart', onGesture, true);

    return cleanup;
  }
}

export const bgmManager = new BgmManager();
