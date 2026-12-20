/**
 * KPB GM 2027 — 영구결번 헌정식 전용 시네마틱 사운드 엔진
 * - 경기장 야간 환경음 · 관중 박수 및 기립박수 · 따뜻한 오케스트라 스트링/브라스 ·
 *   낮고 묵직한 시네마틱 베이스 · 등번호 공개 시 금속성 브론즈 공명음
 * - 과도한 전자음/기계음 배제 · 기존 audioManager 음량/음소거 설정과 실시간 연동
 * - 헌정식 재생 중 일반 게임 BGM 자동 일시 정지, 종료 시 즉시 복귀
 */
import { audioManager } from './audioManager';
import { bgmManager } from './bgmManager';

const BGM_SUSPEND_REASON = 'retired_number_ceremony';

export class RetiredCeremonyAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private crowdBus: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private nodes: AudioNode[] = [];
  private unsubSettings: (() => void) | null = null;
  private localMuted = false;
  private running = false;

  start(localMuted = false): void {
    this.stop({ resumeBgm: false });
    this.localMuted = localMuted;
    bgmManager.suspend(BGM_SUSPEND_REASON);

    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      const masterGain = ctx.createGain();
      const bgmBus = ctx.createGain();
      const sfxBus = ctx.createGain();
      const crowdBus = ctx.createGain();

      bgmBus.connect(masterGain);
      sfxBus.connect(masterGain);
      crowdBus.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.masterGain = masterGain;
      this.bgmBus = bgmBus;
      this.sfxBus = sfxBus;
      this.crowdBus = crowdBus;
      this.nodes.push(masterGain, bgmBus, sfxBus, crowdBus);
      this.running = true;

      this.applyVolumes();
      this.unsubSettings = audioManager.subscribe(() => this.applyVolumes());

      this.scheduleScore(ctx);
    } catch {
      this.running = false;
    }
  }

  setLocalMuted(muted: boolean): void {
    this.localMuted = muted;
    this.applyVolumes();
  }

  setPaused(paused: boolean): void {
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

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.bgmBus || !this.sfxBus || !this.crowdBus) return;
    const s = audioManager.getSettings();
    const t = this.ctx.currentTime;
    const master = this.localMuted || !s.masterEnabled ? 0.0001 : Math.max(0.0001, (s.masterVolume / 100) * 0.9);
    const bgm = Math.max(0.0001, (s.bgmVolume / 100) * 0.85);
    const sfx = Math.max(0.0001, (s.sfxVolume / 100) * 0.9);
    const crowd = s.crowdEnabled ? Math.max(0.0001, (s.sfxVolume / 100) * 0.8) : 0.0001;

    this.masterGain.gain.setTargetAtTime(master, t, 0.04);
    this.bgmBus.gain.setTargetAtTime(bgm, t, 0.04);
    this.sfxBus.gain.setTargetAtTime(sfx, t, 0.04);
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

  private scheduleScore(ctx: AudioContext): void {
    const now = ctx.currentTime + 0.06;
    const noiseBuf = this.createPinkNoiseBuffer(ctx, 6);

    const scheduleWarmString = (
      freq: number,
      startOffset: number,
      duration: number,
      peakGain: number,
      attack = 0.9,
      release = 1.2,
      cutoffHz = 920
    ) => {
      if (!this.bgmBus) return;
      const t0 = now + startOffset;
      const tEnd = t0 + duration;
      // 2개의 미세 디튠 트라이앵글/사인 보이스로 따뜻한 현악 합주 질감 구현
      const detunes = [-4.5, 4.5];
      for (const det of detunes) {
        const osc = ctx.createOscillator();
        osc.type = det < 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        osc.detune.setValueAtTime(det, t0);

        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(cutoffHz, t0);
        lpf.Q.setValueAtTime(0.6, t0);

        const g = ctx.createGain();
        const voicePeak = peakGain * (det < 0 ? 0.52 : 0.68);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(voicePeak, t0 + Math.min(attack, duration * 0.45));
        g.gain.setValueAtTime(voicePeak, Math.max(t0 + attack, tEnd - release));
        g.gain.exponentialRampToValueAtTime(0.0001, tEnd);

        osc.connect(lpf);
        lpf.connect(g);
        g.connect(this.bgmBus);
        osc.start(t0);
        osc.stop(tEnd + 0.05);
        this.sources.push(osc);
        this.nodes.push(lpf, g);
      }
    };

    const scheduleSubBass = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      if (!this.bgmBus) return;
      const t0 = now + startOffset;
      const tEnd = t0 + duration;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(170, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peakGain, t0 + 0.8);
      g.gain.setValueAtTime(peakGain * 0.9, Math.max(t0 + 0.8, tEnd - 1.1));
      g.gain.exponentialRampToValueAtTime(0.0001, tEnd);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(this.bgmBus);
      osc.start(t0);
      osc.stop(tEnd + 0.05);
      this.sources.push(osc);
      this.nodes.push(lpf, g);
    };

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

    const scheduleMetallicReveal = (startOffset: number) => {
      if (!this.sfxBus) return;
      const t0 = now + startOffset;
      // 묵직한 저음 공명 + 따뜻한 브론즈 벨 배음 (전자음 배제)
      const partials: [number, number, number][] = [
        [293.66, 0.14, 3.6],   // D4 fundamental
        [587.33, 0.11, 3.1],   // D5 octave
        [880.0, 0.07, 2.5],    // A5 fifth
        [1174.66, 0.045, 2.1], // D6 shimmer
        [1479.98, 0.028, 1.7], // F#6 warm gold harmonic
        [1760.0, 0.018, 1.4],  // A6 subtle bell overtone
      ];
      for (const [freq, amp, dur] of partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
        this.sources.push(osc);
        this.nodes.push(g);
      }
      // 부드러운 말렛 타격 저음
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(110, t0);
      sub.frequency.exponentialRampToValueAtTime(55, t0 + 0.9);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, t0);
      sg.gain.linearRampToValueAtTime(0.24, t0 + 0.02);
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3);
      sub.connect(sg);
      sg.connect(this.sfxBus);
      sub.start(t0);
      sub.stop(t0 + 1.35);
      this.sources.push(sub);
      this.nodes.push(sg);
    };

    // ── SCENE 01 (0~3.2s): 야간 경기장 암전 + 환경음 + 잔잔한 관중 박수 + 시네마틱 베이스 ──
    scheduleCrowdSwell(0.0, 21.5, 0.085, 520, 0.55, 1.4); // 경기장 전체 밤 공기 환경음
    scheduleCrowdSwell(0.4, 3.6, 0.16, 1350, 0.8, 1.1);   // 암전 속 박수·함성
    scheduleSubBass(73.42, 0.3, 4.2, 0.24);               // D2 deep cello pedal

    // ── SCENE 02 (3.2~7.5s): 스포트라이트 점등 + Dmaj7 따뜻한 오케스트라 진입 ──
    scheduleSubBass(73.42, 3.2, 4.5, 0.22);
    [146.83, 220.0, 277.18, 369.99].forEach((f) => scheduleWarmString(f, 3.1, 4.8, 0.095, 1.1, 1.3, 880));
    // 감동적인 상행 선율 힌트 (F#4 -> A4 -> B4)
    scheduleWarmString(369.99, 4.0, 1.8, 0.075, 0.4, 0.7, 1100);
    scheduleWarmString(440.0, 5.4, 2.2, 0.08, 0.45, 0.8, 1150);

    // ── SCENE 03 (7.5~12.8s): 위대한 커리어 — Bm7 → Gmaj7 서정적 전개 ──
    scheduleSubBass(61.74, 7.4, 3.0, 0.21); // B1
    [123.47, 185.0, 220.0, 293.66, 369.99].forEach((f) => scheduleWarmString(f, 7.3, 3.3, 0.09, 0.9, 1.0, 940));
    scheduleSubBass(98.0, 10.1, 3.0, 0.22); // G2
    [146.83, 196.0, 246.94, 369.99].forEach((f) => scheduleWarmString(f, 10.0, 3.3, 0.10, 0.85, 1.0, 1020));
    scheduleWarmString(493.88, 10.5, 2.3, 0.085, 0.45, 0.8, 1250); // B4

    // ── SCENE 04 (12.8~17.8s): 영구결번 유니폼 공개 + 브론즈 금속성 효과음 + A7sus4 → A7 ──
    scheduleMetallicReveal(12.9);
    scheduleSubBass(55.0, 12.8, 4.8, 0.25); // A1
    [110.0, 164.81, 220.0, 293.66, 329.63].forEach((f) => scheduleWarmString(f, 12.8, 5.0, 0.11, 0.8, 1.2, 1180));
    scheduleWarmString(587.33, 13.6, 3.6, 0.095, 0.5, 1.0, 1400); // D5 soaring melody
    scheduleCrowdSwell(13.1, 4.8, 0.18, 1450, 0.75, 1.2);         // 유니폼 공개 함성

    // ── SCENE 05 (17.8~22.5s): 영구결번 기념 벽 헌액 + 기립박수 + 웅장한 Dmaj9 클라이맥스 ──
    scheduleMetallicReveal(17.9);
    scheduleSubBass(73.42, 17.6, 5.2, 0.28); // D2 rich climax bass
    [146.83, 220.0, 293.66, 369.99, 440.0, 659.25].forEach((f) =>
      scheduleWarmString(f, 17.6, 5.2, 0.12, 0.9, 2.0, 1450)
    );
    scheduleCrowdSwell(17.6, 5.2, 0.28, 1500, 0.65, 1.0); // 기립박수 (중고역)
    scheduleCrowdSwell(17.7, 5.1, 0.22, 820, 0.7, 1.1);   // 웅장한 경기장 함성 (중저역)
  }

  stop(options?: { resumeBgm?: boolean }): void {
    const resumeBgm = options?.resumeBgm ?? true;
    if (this.unsubSettings) {
      this.unsubSettings();
      this.unsubSettings = null;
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
    this.bgmBus = null;
    this.sfxBus = null;
    this.crowdBus = null;
    if (this.running) {
      this.running = false;
    }
    if (resumeBgm) {
      bgmManager.resumeFromSuspend(BGM_SUSPEND_REASON);
    }
  }
}
