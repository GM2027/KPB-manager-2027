/**
 * KPB GM 2027 — 영구결번 헌정식 전용 시네마틱 사운드 엔진
 * - 전용 헌정식 오케스트라 테마 음원(retired_ceremony_theme.mp3) 스트리밍 재생
 * - 경기장 야간 환경음 · 관중 박수 및 기립박수(무음정 핑크노이즈 필터)를 은은하게 레이어링
 * - 기존 audioManager 음량/음소거 설정과 실시간 연동
 * - 헌정식 재생 중 일반 게임 BGM 자동 일시 정지, 종료 시 즉시 복귀
 */
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { audioManager } from './audioManager';
import { bgmManager } from './bgmManager';

const BGM_SUSPEND_REASON = 'retired_number_ceremony';
const CEREMONY_THEME_URL = resolvePublicAssetUrl('/audio/retired_ceremony_theme.mp3');
const CEREMONY_BGM_HEADROOM = 0.72;

export class RetiredCeremonyAudioController {
  private audioEl: HTMLAudioElement | null = null;
  private cleanupGestureRetry: (() => void) | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crowdBus: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private nodes: AudioNode[] = [];
  private unsubSettings: (() => void) | null = null;
  private localMuted = false;
  private paused = false;
  private running = false;

  start(localMuted = false): void {
    this.stop({ resumeBgm: false });
    this.localMuted = localMuted;
    this.paused = false;
    bgmManager.suspend(BGM_SUSPEND_REASON);

    if (typeof window === 'undefined') return;
    this.running = true;

    // 1. 전용 헌정식 오케스트라 테마 음원 재생
    this.startThemeAudio();

    // 2. 은은한 경기장 야간 환경음 & 기립박수 레이어 (Web Audio)
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }

        const masterGain = ctx.createGain();
        const crowdBus = ctx.createGain();
        crowdBus.connect(masterGain);
        masterGain.connect(ctx.destination);

        this.masterGain = masterGain;
        this.crowdBus = crowdBus;
        this.nodes.push(masterGain, crowdBus);

        this.scheduleCrowdAmbience(ctx);
      } catch {
        // Web Audio 불가 환경에서도 MP3 테마 음원은 정상 재생
      }
    }

    this.applyVolumes();
    this.unsubSettings = audioManager.subscribe(() => this.applyVolumes());
  }

  private startThemeAudio(): void {
    if (typeof Audio === 'undefined') return;
    try {
      const el = new Audio(CEREMONY_THEME_URL);
      el.preload = 'auto';
      el.loop = false;
      el.crossOrigin = 'anonymous';
      el.currentTime = 0;
      el.volume = this.computeThemeVolume();
      this.audioEl = el;

      const tryPlay = () => {
        if (!this.running || this.paused || this.audioEl !== el) return;
        el.volume = this.computeThemeVolume();
        void el.play().catch(() => {
          // 자동재생 정책으로 차단된 경우 다음 사용자 입력에서 즉시 재생
          if (!this.running || this.audioEl !== el || this.cleanupGestureRetry) return;
          const onGesture = () => {
            this.clearGestureRetry();
            if (this.running && !this.paused && this.audioEl === el && el.paused) {
              el.volume = this.computeThemeVolume();
              void el.play().catch(() => undefined);
            }
          };
          window.addEventListener('pointerdown', onGesture, true);
          window.addEventListener('keydown', onGesture, true);
          window.addEventListener('touchstart', onGesture, true);
          this.cleanupGestureRetry = () => {
            window.removeEventListener('pointerdown', onGesture, true);
            window.removeEventListener('keydown', onGesture, true);
            window.removeEventListener('touchstart', onGesture, true);
          };
        });
      };

      tryPlay();
    } catch {
      // ignore audio element error
    }
  }

  private clearGestureRetry(): void {
    if (this.cleanupGestureRetry) {
      this.cleanupGestureRetry();
      this.cleanupGestureRetry = null;
    }
  }

  private computeThemeVolume(): number {
    const s = audioManager.getSettings();
    if (this.localMuted || !s.masterEnabled) return 0;
    const master = Math.max(0, Math.min(100, s.masterVolume)) / 100;
    const bgm = Math.max(0, Math.min(100, s.bgmVolume)) / 100;
    return Math.max(0, Math.min(1, master * bgm * CEREMONY_BGM_HEADROOM));
  }

  setLocalMuted(muted: boolean): void {
    this.localMuted = muted;
    this.applyVolumes();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    const el = this.audioEl;
    if (el) {
      try {
        if (paused) {
          if (!el.paused) el.pause();
        } else if (this.running && el.paused && !el.ended) {
          el.volume = this.computeThemeVolume();
          void el.play().catch(() => undefined);
        }
      } catch {
        // ignore
      }
    }

    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (paused && ctx.state === 'running') {
        void ctx.suspend().catch(() => undefined);
      } else if (!paused && ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // ignore
    }
  }

  seekToMs(ms: number): void {
    if (!Number.isFinite(ms)) return;
    if (!this.running) {
      this.start(this.localMuted);
    }
    const el = this.audioEl;
    if (!el) return;
    try {
      const targetSec = Math.max(0, ms / 1000);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = Math.min(targetSec, Math.max(0, el.duration - 0.5));
      } else {
        el.currentTime = targetSec;
      }
      if (this.running && !this.paused && el.paused) {
        el.volume = this.computeThemeVolume();
        void el.play().catch(() => undefined);
      }
    } catch {
      // ignore seek before metadata loaded
    }
  }

  private applyVolumes(): void {
    const themeVol = this.computeThemeVolume();
    if (this.audioEl) {
      this.audioEl.volume = themeVol;
      this.audioEl.muted = themeVol <= 0;
    }

    if (!this.ctx || !this.masterGain || !this.crowdBus) return;
    const s = audioManager.getSettings();
    const t = this.ctx.currentTime;
    const master =
      this.localMuted || !s.masterEnabled
        ? 0.0001
        : Math.max(0.0001, (s.masterVolume / 100) * 0.85);
    const crowd = s.crowdEnabled ? Math.max(0.0001, (s.sfxVolume / 100) * 0.42) : 0.0001;

    this.masterGain.gain.setTargetAtTime(master, t, 0.04);
    this.crowdBus.gain.setTargetAtTime(crowd, t, 0.04);
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 6): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buf = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
        b6 = white * 0.115926;
      }
    }
    return buf;
  }

  private scheduleCrowdAmbience(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.06;
    const noiseBuf = this.createPinkNoiseBuffer(ctx, 6);

    const scheduleCrowdSwell = (
      startOffset: number,
      duration: number,
      peakGain: number,
      bandHz: number,
      q: number,
      attack = 1.1
    ) => {
      if (!this.crowdBus) return;
      const t0 = now + startOffset;
      const tEnd = t0 + duration;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(bandHz, t0);
      flt.Q.setValueAtTime(q, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(attack, duration * 0.45));
      g.gain.setValueAtTime(peakGain * 0.88, Math.max(t0 + attack, tEnd - 1.4));
      g.gain.exponentialRampToValueAtTime(0.0001, tEnd);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.crowdBus);
      src.start(t0);
      src.stop(tEnd + 0.05);
      this.sources.push(src);
      this.nodes.push(flt, g);
    };

    // 피아노·오케스트라 테마를 방해하지 않는 은은한 경기장 밤 공기 & 박수 레이어
    scheduleCrowdSwell(0.0, 21.5, 0.055, 500, 0.55, 1.4);  // 야간 경기장 환경음
    scheduleCrowdSwell(0.5, 3.4, 0.11, 1320, 0.85, 1.1);   // 암전 속 관중 박수
    scheduleCrowdSwell(13.0, 4.6, 0.13, 1420, 0.78, 1.2);  // 유니폼 공개 함성
    scheduleCrowdSwell(17.6, 5.4, 0.19, 1480, 0.68, 1.0);  // 기념 벽 헌액 기립박수
    scheduleCrowdSwell(17.7, 5.2, 0.14, 800, 0.72, 1.1);   // 웅장한 경기장 함성
  }

  stop(options?: { resumeBgm?: boolean }): void {
    const resumeBgm = options?.resumeBgm ?? true;
    this.running = false;
    this.paused = false;
    this.clearGestureRetry();

    if (this.unsubSettings) {
      this.unsubSettings();
      this.unsubSettings = null;
    }

    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch {
        // ignore
      }
      this.audioEl = null;
    }

    const ctx = this.ctx;
    if (ctx && this.masterGain) {
      try {
        const t = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(t);
        this.masterGain.gain.setTargetAtTime(0.0001, t, 0.03);
      } catch {
        // ignore
      }
    }
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    this.sources = [];
    for (const n of this.nodes) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
    this.nodes = [];
    if (ctx) {
      this.ctx = null;
      void ctx.close().catch(() => undefined);
    }
    this.masterGain = null;
    this.crowdBus = null;

    if (resumeBgm) {
      bgmManager.resumeFromSuspend(BGM_SUSPEND_REASON);
    }
  }
}
