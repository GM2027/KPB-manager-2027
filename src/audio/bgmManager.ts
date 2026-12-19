/**
 * KPB GM 2027 배경음악(BGM) 스트리밍 플레이어
 * - HTML5 Audio 기반 경량 스트리밍 (전체 트랙 사전 디코딩 없이 현재 재생 곡만 로드)
 * - audioManager의 전체 음소거 · 전체 음량 · 배경음악 음량과 실시간 동기화
 * - 브라우저 자동재생 정책 준수: 첫 사용자 클릭/키입력 직후 자동 재생 시작
 * - 셔플 / 한 곡 반복 / 이전·다음 곡 / 트랙 직접 선택 / 설정 영구 저장 지원
 */
import { audioManager, AudioSettings } from './audioManager';
import { BGM_PLAYLIST, BgmTrack, resolveBgmTrackUrl } from './bgmPlaylist';

const BGM_STORAGE_KEY = 'kpb_gm_2027_bgm_state_v1';
const BGM_HEADROOM = 0.52;

export interface BgmPlayerState {
  enabled: boolean;
  isPlaying: boolean;
  shuffle: boolean;
  repeatOne: boolean;
  currentIndex: number;
  currentTrack: BgmTrack;
  totalTracks: number;
  waitingForGesture: boolean;
}

interface PersistedBgmPrefs {
  enabled: boolean;
  repeatOne: boolean;
}

type BgmListener = (state: BgmPlayerState) => void;

function buildShuffledIndices(total: number, excludeFirst?: number): number[] {
  const arr = Array.from({ length: total }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  // pop()은 배열 끝에서 꺼내므로 마지막 요소가 직전 곡과 겹치지 않도록 교체
  if (excludeFirst !== undefined && arr.length > 1 && arr[arr.length - 1] === excludeFirst) {
    const swapIdx = Math.floor(Math.random() * (arr.length - 1));
    const tmp = arr[arr.length - 1];
    arr[arr.length - 1] = arr[swapIdx];
    arr[swapIdx] = tmp;
  }
  return arr;
}

class BgmManager {
  private audioEl: HTMLAudioElement | null = null;
  private enabled = true;
  private readonly shuffle = true;
  private repeatOne = false;
  private shuffleBag: number[] = [];
  private currentIndex = 0;
  private isPlaying = false;
  private waitingForGesture = false;
  private userPaused = false;
  private suspendedReasons = new Set<string>();
  private history: number[] = [];
  private consecutiveErrors = 0;
  private playRequestSeq = 0;
  private listeners = new Set<BgmListener>();
  private audioSettings: AudioSettings = audioManager.getSettings();
  private cachedState: BgmPlayerState;

  constructor() {
    this.loadPrefs();
    // 매 접속마다 전체 곡을 무작위 셔플해 시작 곡부터 항상 랜덤 재생
    this.shuffleBag = buildShuffledIndices(BGM_PLAYLIST.length);
    this.currentIndex = this.shuffleBag.pop() ?? 0;
    this.cachedState = this.buildState();
    audioManager.subscribe((next) => {
      this.audioSettings = next;
      this.syncVolumeAndPlayback();
    });
  }

  private loadPrefs(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(BGM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedBgmPrefs>;
      if (typeof parsed.enabled === 'boolean') this.enabled = parsed.enabled;
      if (typeof parsed.repeatOne === 'boolean') this.repeatOne = parsed.repeatOne;
    } catch {
      // ignore corrupted storage
    }
  }

  private persistPrefs(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const payload: PersistedBgmPrefs = {
        enabled: this.enabled,
        repeatOne: this.repeatOne,
      };
      window.localStorage.setItem(BGM_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }

  private buildState(): BgmPlayerState {
    const track = BGM_PLAYLIST[this.currentIndex] ?? BGM_PLAYLIST[0];
    return {
      enabled: this.enabled,
      isPlaying: this.isPlaying,
      shuffle: this.shuffle,
      repeatOne: this.repeatOne,
      currentIndex: this.currentIndex,
      currentTrack: track,
      totalTracks: BGM_PLAYLIST.length,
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
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.isPlaying = false;
    this.notify();
  }

  /**
   * 일시 중단 구간 종료 시 원래 재생 상태(활성 & 미정지)로 자동 복귀
   */
  public resumeFromSuspend(reason: string): void {
    if (!this.suspendedReasons.delete(reason)) return;
    if (this.suspendedReasons.size === 0 && this.enabled && !this.userPaused && this.computeEffectiveVolume() > 0) {
      void this.playCurrent(false);
    } else {
      this.notify();
    }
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
    // 항상 랜덤 재생 유지
    this.notify();
  }

  public toggleRepeatOne(): void {
    this.repeatOne = !this.repeatOne;
    this.persistPrefs();
    this.notify();
  }

  private pickNextIndex(): number {
    const total = BGM_PLAYLIST.length;
    if (total <= 1) return 0;
    if (this.shuffleBag.length === 0) {
      this.shuffleBag = buildShuffledIndices(total, this.currentIndex);
    }
    const next = this.shuffleBag.pop();
    if (next === undefined || next === this.currentIndex) {
      this.shuffleBag = buildShuffledIndices(total, this.currentIndex);
      return this.shuffleBag.pop() ?? ((this.currentIndex + 1) % total);
    }
    return next;
  }

  public nextTrack(autoAdvance = false): void {
    this.history.push(this.currentIndex);
    if (this.history.length > 32) this.history.shift();
    this.currentIndex = this.pickNextIndex();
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
    this.shuffleBag = this.shuffleBag.filter((i) => i !== idx);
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
