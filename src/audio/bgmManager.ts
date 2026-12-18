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
  shuffle: boolean;
  repeatOne: boolean;
  trackId: string;
}

type BgmListener = (state: BgmPlayerState) => void;

class BgmManager {
  private audioEl: HTMLAudioElement | null = null;
  private enabled = true;
  private shuffle = true;
  private repeatOne = false;
  private currentIndex = 0;
  private isPlaying = false;
  private waitingForGesture = false;
  private userPaused = false;
  private history: number[] = [];
  private consecutiveErrors = 0;
  private listeners = new Set<BgmListener>();
  private audioSettings: AudioSettings = audioManager.getSettings();
  private cachedState: BgmPlayerState;

  constructor() {
    this.loadPrefs();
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
      if (typeof parsed.shuffle === 'boolean') this.shuffle = parsed.shuffle;
      if (typeof parsed.repeatOne === 'boolean') this.repeatOne = parsed.repeatOne;
      if (typeof parsed.trackId === 'string') {
        const idx = BGM_PLAYLIST.findIndex((t) => t.id === parsed.trackId);
        if (idx >= 0) this.currentIndex = idx;
      }
    } catch {
      // ignore corrupted storage
    }
  }

  private persistPrefs(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const payload: PersistedBgmPrefs = {
        enabled: this.enabled,
        shuffle: this.shuffle,
        repeatOne: this.repeatOne,
        trackId: BGM_PLAYLIST[this.currentIndex]?.id ?? BGM_PLAYLIST[0].id,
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
      if (this.consecutiveErrors < Math.min(3, BGM_PLAYLIST.length) && this.enabled && !this.userPaused) {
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
      this.isPlaying = true;
      this.waitingForGesture = false;
      this.notify();
      return true;
    } catch {
      // Browser autoplay policy blocked before user gesture
      this.isPlaying = false;
      this.waitingForGesture = true;
      this.notify();
      return false;
    }
  }

  public pause(): void {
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

  public toggleShuffle(): void {
    this.shuffle = !this.shuffle;
    this.persistPrefs();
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
    if (!this.shuffle) {
      return (this.currentIndex + 1) % total;
    }
    let candidate = Math.floor(Math.random() * total);
    if (candidate === this.currentIndex) {
      candidate = (candidate + 1) % total;
    }
    return candidate;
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
      if (this.enabled && !this.userPaused && !this.isPlaying && this.computeEffectiveVolume() > 0) {
        void this.playCurrent(false);
      }
      if (this.isPlaying || !this.enabled || this.userPaused) {
        cleanup();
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
