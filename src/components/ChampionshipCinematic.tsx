import { isUiMotionReduced } from '../utils/uiMotion';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Crown,
  Download,
  FastForward,
  Home,
  Newspaper,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioManager } from '../audio/audioManager';
import {
  ChampionshipCinematicData,
  renderChampionshipPosterDataUrl,
  resolveChampionshipCeremonyTheme,
} from '../engine/championshipCinematicEngine';
import { Player } from '../types/kbo';
import { PlayerPortrait } from './PlayerPortrait';
import { ChampionshipBadge } from './ChampionshipBadge';

interface ChampionshipCinematicProps {
  data: ChampionshipCinematicData;
  /** 한국시리즈 MVP 선수 (기존 선수 프로필 사진 연동, 없으면 이니셜 표시) */
  mvpPlayer?: Player | null;
  awardsPending?: boolean;
  onViewNews: () => void;
  onReturnToOffice: () => void;
  onEnterAwards?: () => void;
}

type SceneKey = 'confirm' | 'celebrate' | 'trophy' | 'mvp' | 'history' | 'final';

const SCENES: { key: SceneKey; ms: number; bg: 'A' | 'B'; label: string }[] = [
  { key: 'confirm', ms: 3200, bg: 'A', label: '우승 확정' },
  { key: 'celebrate', ms: 3600, bg: 'A', label: '우승 축하' },
  { key: 'trophy', ms: 4000, bg: 'B', label: '트로피 공개' },
  { key: 'mvp', ms: 4600, bg: 'B', label: 'MVP 발표' },
  { key: 'history', ms: 4800, bg: 'B', label: '구단 역사' },
  { key: 'final', ms: 0, bg: 'A', label: '우승 기념' },
];

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angle: number;
  spin: number;
  sway: number;
  color: string;
  alpha: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const GOLD_SILVER = ['#F5D77A', '#E8C25A', '#FFF3C4', '#D9DEE7', '#F8FAFC'];

/**
 * KBO GM 2027 한국시리즈 우승 시상식 시네마틱 (공용)
 * - 배경 A(축하 무대): 우승 확정 · 우승 축하 · 최종 기념 / 배경 B(골드 아레나): 트로피 · MVP · 구단 역사
 * - 트로피는 기존 공식 트로피 PNG(data.trophyImageUrl)를 그대로 재사용 (변색·대체 없음)
 * - 텍스트·로고·선수 사진은 배경 위 별도 레이어, 배경 이미지에는 아무것도 합성하지 않음
 * - 순수 연출 컴포넌트: 보상·우승 기록은 시뮬레이터에서 이미 1회 정산되며, 이 화면은 세이브를 바꾸지 않음
 */
export const ChampionshipCinematic: React.FC<ChampionshipCinematicProps> = ({
  data,
  mvpPlayer,
  awardsPending = false,
  onViewNews,
  onReturnToOffice,
  onEnterAwards,
}) => {
  const prefersReduced = isUiMotionReduced();
  const [reducedMotion, setReducedMotion] = useState<boolean>(prefersReduced);
  const [sceneIdx, setSceneIdx] = useState<number>(prefersReduced ? SCENES.length - 1 : 0);
  const [assetsReady, setAssetsReady] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => !audioManager.getSettings().masterEnabled);
  const [playNonce, setPlayNonce] = useState(0);
  const [logoIdx, setLogoIdx] = useState(0);
  const [posterState, setPosterState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const scene = SCENES[sceneIdx];
  const sceneRef = useRef<SceneKey>(scene.key);
  sceneRef.current = scene.key;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const ct = useMemo(
    () => data.ceremonyTheme ?? resolveChampionshipCeremonyTheme(data.championTeamId),
    [data.ceremonyTheme, data.championTeamId]
  );
  const bgA = data.celebrationBackgroundUrl ?? data.stadiumImageUrl;
  const bgB = data.arenaBackgroundUrl ?? data.stadiumImageUrl;
  const logoUrl = data.clubLogoUrls[logoIdx];
  const isFinal = scene.key === 'final';

  useEffect(() => audioManager.subscribe((s) => setMuted(!s.masterEnabled)), []);

  // 배경 2장 · 트로피 · 로고 선로딩 (최대 1.2초 대기 후 진행)
  useEffect(() => {
    let alive = true;
    const urls = [bgA, bgB, data.trophyImageUrl, data.clubLogoUrls[0]].filter(Boolean) as string[];
    const timer = window.setTimeout(() => alive && setAssetsReady(true), 1200);
    Promise.all(
      urls.map(
        (src) =>
          new Promise<void>((res) => {
            const img = new Image();
            img.onload = () => res();
            img.onerror = () => res();
            img.src = src;
          })
      )
    ).then(() => {
      window.clearTimeout(timer);
      if (alive) setAssetsReady(true);
    });
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [bgA, bgB, data.trophyImageUrl, data.clubLogoUrls]);

  // 우승 팡파르 (재생 1회, 종료·건너뛰기 시 정지)
  useEffect(() => {
    if (!assetsReady || reducedMotion) return;
    audioManager.play('korean_series_champion');
    return () => audioManager.stopEvent('korean_series_champion');
  }, [assetsReady, playNonce, reducedMotion]);

  // 장면 자동 진행
  useEffect(() => {
    if (!assetsReady || reducedMotion || isFinal) return;
    const t = window.setTimeout(() => setSceneIdx((i) => Math.min(SCENES.length - 1, i + 1)), scene.ms);
    return () => window.clearTimeout(t);
  }, [assetsReady, reducedMotion, sceneIdx, isFinal, scene.ms, playNonce]);

  const goNext = useCallback(() => setSceneIdx((i) => Math.min(SCENES.length - 1, i + 1)), []);
  const skipToFinal = useCallback(() => {
    audioManager.stopEvent('korean_series_champion');
    setSceneIdx(SCENES.length - 1);
  }, []);
  const replay = useCallback(() => {
    audioManager.stopEvent('korean_series_champion');
    setReducedMotion(false);
    setSceneIdx(0);
    setPlayNonce((n) => n + 1);
  }, []);
  const toggleMute = useCallback(() => {
    const s = audioManager.toggleMasterMute();
    setMuted(!s.masterEnabled);
    if (!s.masterEnabled) audioManager.stopEvent('korean_series_champion');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skipToFinal();
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        if (!isFinal) {
          e.preventDefault();
          goNext();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, skipToFinal, isFinal]);

  const downloadPoster = useCallback(async () => {
    if (posterState === 'saving') return;
    setPosterState('saving');
    try {
      const url = await renderChampionshipPosterDataUrl(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.season}_KBO_CHAMPIONS_${data.championShortName}_V${data.totalTitles}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setPosterState('saved');
      window.setTimeout(() => setPosterState('idle'), 2600);
    } catch {
      setPosterState('idle');
    }
  }, [data, posterState]);

  // 경량 Canvas 불꽃놀이(배경 A 장면) + 금·은 색종이(전 장면) — 파티클 상한, 모바일 절반
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !assetsReady || reducedMotion) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let width = 0;
    let height = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const mobile = width < 768;
    const MAX_CONFETTI = mobile ? 36 : 72;
    const MAX_SPARKS = mobile ? 80 : 160;
    const confettiPalette = [...GOLD_SILVER, `rgb(${ct.lightARgb})`];
    const sparkPalette = ['#FDE68A', '#FFFFFF', `rgb(${ct.lightARgb})`, `rgb(${ct.lightBRgb})`];
    const confetti: Confetti[] = [];
    const sparks: Spark[] = [];
    const spawnConfetti = (spread: boolean) =>
      confetti.push({
        x: Math.random() * width,
        y: spread ? Math.random() * height * 0.8 : -16 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.55 + Math.random() * 1.1,
        w: 6 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.1,
        sway: Math.random() * Math.PI * 2,
        color: confettiPalette[Math.floor(Math.random() * confettiPalette.length)],
        alpha: 0.6 + Math.random() * 0.4,
      });
    const burst = (cx: number, cy: number) => {
      const n = mobile ? 20 : 32;
      const base = sparkPalette[Math.floor(Math.random() * sparkPalette.length)];
      for (let i = 0; i < n && sparks.length < MAX_SPARKS; i++) {
        const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.2;
        const sp = 1.5 + Math.random() * 3.6;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 0.4,
          life: 0,
          maxLife: 40 + Math.random() * 28,
          color: i % 3 === 0 ? '#FFFFFF' : base,
          size: 1.4 + Math.random() * 1.9,
        });
      }
    };
    for (let i = 0; i < MAX_CONFETTI * 0.35; i++) spawnConfetti(true);
    let lastBurst = 0;
    const tick = (now: number) => {
      const sk = sceneRef.current;
      ctx.clearRect(0, 0, width, height);
      const fireworksScene = sk === 'celebrate' || sk === 'final';
      const gap = sk === 'celebrate' ? 650 : 2600;
      if (fireworksScene && now - lastBurst > gap) {
        burst(width * (0.15 + Math.random() * 0.7), height * (0.1 + Math.random() * 0.25));
        lastBurst = now;
      }
      const target = sk === 'confirm' ? 0 : sk === 'trophy' ? MAX_CONFETTI * 0.7 : MAX_CONFETTI;
      if (confetti.length < target && Math.random() < 0.4) spawnConfetti(false);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += 1;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.972;
        s.vy = s.vy * 0.972 + 0.04;
        const t = 1 - s.life / s.maxLife;
        ctx.globalAlpha = t * 0.9;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (0.55 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      const slow = sk === 'trophy' || sk === 'mvp' ? 0.55 : 0.8;
      for (const c of confetti) {
        c.sway += 0.03;
        c.x += (c.vx + Math.sin(c.sway) * 0.5) * slow;
        c.y += c.vy * slow;
        c.angle += c.spin * slow;
        if (c.y > height + 24) {
          c.y = -18;
          c.x = Math.random() * width;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.globalAlpha = sk === 'confirm' ? 0 : c.alpha;
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * (0.45 + Math.abs(Math.cos(c.sway)) * 0.55));
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [assetsReady, reducedMotion, ct.lightARgb, ct.lightBRgb, playNonce]);

  const mvpStats = data.ksMvpStats ?? { type: 'unknown' as const, chips: [] };
  const mvpTypeLabel =
    mvpStats.type === 'pitcher'
      ? '투수 MVP'
      : mvpStats.type === 'batter'
      ? '타자 MVP'
      : mvpStats.type === 'two-way'
      ? '투타 겸업 MVP'
      : mvpPlayer
      ? mvpPlayer.role === '투수'
        ? '투수 MVP'
        : '타자 MVP'
      : 'MVP';
  const hasMvp = data.ksMvpName && data.ksMvpName !== '시리즈 MVP';

  const prevGap = data.previousTitleYear ? data.season - data.previousTitleYear : null;
  const isFirstEver = data.totalTitles === 1 && !data.previousTitleYear;

  const delay = (ms: number): React.CSSProperties => ({ animationDelay: `${ms}ms` });
  const bgIsA = scene.bg === 'A';

  const renderLogo = (size: string) =>
    logoUrl ? (
      <div
        className={`${size} rounded-2xl bg-white/95 p-2 flex items-center justify-center shrink-0`}
        style={{ boxShadow: `0 0 40px rgba(${ct.lightARgb}, 0.6), 0 0 0 2px rgba(${ct.lightBRgb}, 0.5)` }}
      >
        <img
          src={logoUrl}
          alt={data.championTeamName}
          onError={() => setLogoIdx((i) => i + 1)}
          className="w-full h-full object-contain"
          draggable={false}
        />
      </div>
    ) : (
      <div
        className={`${size} rounded-2xl flex items-center justify-center font-black text-2xl shrink-0`}
        style={{ background: ct.primaryHex }}
      >
        {data.championShortName}
      </div>
    );

  const renderTrophy = (className: string, animate?: boolean) => (
    <div className={`relative ${className}`}>
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 w-[190%] aspect-square rounded-full pointer-events-none cc-rays"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(253,230,138,0.16) 0deg 6deg, transparent 6deg 18deg)',
            WebkitMaskImage: 'radial-gradient(circle, black 18%, transparent 62%)',
            maskImage: 'radial-gradient(circle, black 18%, transparent 62%)',
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 w-[150%] aspect-square rounded-full blur-2xl pointer-events-none cc-glow-pulse"
        style={{
          background: `radial-gradient(circle, rgba(253,224,138,0.55) 0%, rgba(${ct.lightARgb},0.22) 40%, transparent 70%)`,
          transform: 'translate(-50%, -50%)',
        }}
      />
      <div className={`relative w-full h-full ${animate ? 'cc-trophy-rise' : ''}`}>
        <img
          src={data.trophyImageUrl}
          alt={`${data.season} KBO 한국시리즈 우승 트로피`}
          className="relative z-10 w-full h-full object-contain drop-shadow-[0_20px_40px_rgba(0,0,0,0.85)]"
          draggable={false}
        />
        {!reducedMotion && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-20 pointer-events-none overflow-hidden"
            style={{
              WebkitMaskImage: `url("${data.trophyImageUrl}")`,
              maskImage: `url("${data.trophyImageUrl}")`,
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskSize: 'contain',
              maskSize: 'contain',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
            }}
          >
            <div
              className="ks-cine-trophy-sheen absolute -inset-y-12 left-0 w-1/3"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.15) 28%, rgba(255,255,255,0.9) 50%, rgba(255,248,220,0.2) 72%, transparent 100%)',
              }}
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`fixed inset-0 z-[95] bg-black text-white overflow-hidden select-none ${reducedMotion ? 'cc-reduced' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${data.season} KBO 한국시리즈 ${data.championTeamName} 우승 시네마틱`}
    >
      {/* 배경 A / B 크로스페이드 (이미지 원본 그대로, 위에 조명 레이어만 얹음) */}
      {(['A', 'B'] as const).map((k) => {
        const active = scene.bg === k;
        return (
          <div
            key={k}
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden transition-opacity duration-[1200ms] ease-out"
            style={{ opacity: assetsReady && active ? 1 : 0 }}
          >
            <div
              key={`${k}-${active ? sceneIdx : 'idle'}-${playNonce}`}
              className={`absolute inset-0 ${active ? 'cc-kenburns' : ''}`}
            >
              <img
                src={k === 'A' ? bgA : bgB}
                alt=""
                className={`w-full h-full object-cover object-center ${
                  k === 'A' && scene.key === 'confirm' ? 'cc-lights-on' : ''
                }`}
                style={{ filter: k === 'A' && scene.key !== 'confirm' ? 'brightness(0.72)' : 'brightness(0.78)' }}
                draggable={false}
              />
            </div>
          </div>
        );
      })}

      {/* 구단 컬러 조명 (공통 배경 위 오버레이) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-opacity duration-1000"
        style={{
          background: `radial-gradient(ellipse 70% 55% at 50% 42%, rgba(${ct.lightARgb}, ${bgIsA ? 0.3 : 0.18}) 0%, rgba(${ct.lightBRgb}, 0.12) 45%, transparent 75%)`,
          mixBlendMode: 'screen',
          opacity: scene.key === 'confirm' ? 0.4 : 1,
        }}
      />
      {(['left', 'right'] as const).map((side) => (
        <div
          key={side}
          aria-hidden="true"
          className={`absolute -top-[15%] ${side === 'left' ? 'left-[6%]' : 'right-[6%]'} w-[38vw] max-w-[560px] h-[120vh] blur-2xl pointer-events-none cc-beam`}
          style={
            {
              background: `linear-gradient(180deg, rgba(${side === 'left' ? ct.lightARgb : ct.lightBRgb}, 0.5) 0%, rgba(${
                side === 'left' ? ct.lightARgb : ct.lightBRgb
              }, 0.1) 55%, transparent 100%)`,
              clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
              mixBlendMode: 'screen',
              ['--cc-beam-from' as string]: side === 'left' ? '-20deg' : '20deg',
              ['--cc-beam-to' as string]: side === 'left' ? '-6deg' : '6deg',
              animationDuration: side === 'left' ? '7s' : '8.4s',
            } as React.CSSProperties
          }
        />
      ))}

      {/* 하단·가장자리 비네트 (텍스트 가독성) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 85% 75% at 50% 45%, transparent 45%, rgba(2,4,12,0.8) 100%), linear-gradient(180deg, rgba(2,4,12,0.55) 0%, transparent 18%, transparent 62%, rgba(2,4,12,0.85) 100%)',
        }}
      />

      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 pointer-events-none z-10" />
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-10 ks-cine-film-grain" />
      {(scene.key === 'celebrate' || scene.key === 'trophy') && !reducedMotion && (
        <div
          key={`flash-${scene.key}-${playNonce}`}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-10 bg-white cc-flash"
        />
      )}

      {/* 상단 바: 시즌 표기 · 진행 단계 · 모션/음소거/다음/건너뛰기 */}
      <div className="absolute top-0 inset-x-0 z-30 px-3 sm:px-6 pt-3 sm:pt-5 flex items-center justify-between gap-2">
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-md text-[11px] font-black tracking-[0.25em] text-white/85">
          <span className="w-2 h-2 rounded-full" style={{ background: `rgb(${ct.lightARgb})`, boxShadow: `0 0 10px rgb(${ct.lightARgb})` }} />
          <span>{data.season} KOREAN SERIES</span>
        </div>
        <div className="flex items-center gap-1.5" aria-label={`장면 ${sceneIdx + 1}/${SCENES.length}: ${scene.label}`}>
          {SCENES.map((s, i) => (
            <span
              key={s.key}
              title={s.label}
              className="h-1.5 rounded-full transition-all duration-500"
              style={{
                width: i === sceneIdx ? 22 : 8,
                background: i <= sceneIdx ? '#FDE68A' : 'rgba(255,255,255,0.25)',
              }}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-no-click-sound="true"
            onClick={() => setReducedMotion((v) => !v)}
            className={`hidden sm:inline-flex px-2.5 py-1.5 rounded-full border text-[11px] font-bold backdrop-blur-md cursor-pointer ${
              reducedMotion ? 'bg-amber-400/20 border-amber-300/60 text-amber-200' : 'bg-black/45 border-white/20 text-white/80 hover:bg-white/15'
            }`}
            title="애니메이션 모션 감소"
          >
            {reducedMotion ? '모션 감소 ON' : '모션 감소'}
          </button>
          <button
            type="button"
            data-no-click-sound="true"
            onClick={toggleMute}
            className="p-2 rounded-full bg-black/45 hover:bg-white/15 border border-white/20 backdrop-blur-md cursor-pointer"
            aria-label={muted ? '음소거 해제' : '음소거'}
            title={muted ? '음소거 해제' : '음소거'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          {!isFinal && (
            <>
              <button
                type="button"
                data-no-click-sound="true"
                onClick={goNext}
                className="px-2.5 py-1.5 rounded-full bg-black/45 hover:bg-white/15 border border-white/20 text-[11px] font-bold inline-flex items-center gap-0.5 backdrop-blur-md cursor-pointer"
              >
                <span>다음</span>
                <ChevronRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-no-click-sound="true"
                onClick={skipToFinal}
                className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-[11px] font-black inline-flex items-center gap-1 backdrop-blur-md cursor-pointer"
              >
                <span>건너뛰기</span>
                <FastForward className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 장면별 콘텐츠 레이어 */}
      <div
        key={`${scene.key}-${playNonce}`}
        className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4 pt-14 pb-6 sm:pt-16 sm:pb-8 overflow-y-auto"
      >
        {!assetsReady ? null : scene.key === 'confirm' ? (
          <div className="flex flex-col items-center text-center">
            <div className="cc-rise text-[11px] sm:text-sm font-black tracking-[0.3em] text-white/75" style={delay(300)}>
              FINAL · {data.seriesScore} vs {data.runnerUpShortName}
            </div>
            <h1
              className="cc-title-expand ks-cine-chrome-text mt-3 font-black uppercase leading-[1.05] text-[clamp(1.9rem,7.5vw,5.6rem)]"
              style={{ ...delay(900), ['--ks-chrome-tint' as string]: '#FDE68A' }}
            >
              KOREAN SERIES
              <br />
              CHAMPIONS
            </h1>
            <div
              className="cc-rise mt-4 sm:mt-6 px-5 py-2 rounded-full border backdrop-blur-md text-base sm:text-2xl font-black"
              style={{ ...delay(1900), borderColor: `rgba(${ct.lightARgb},0.7)`, background: `rgba(${ct.lightARgb},0.25)` }}
            >
              {data.championTeamName} · {data.season} 시즌
            </div>
          </div>
        ) : scene.key === 'celebrate' ? (
          <div className="flex flex-col items-center text-center">
            <div className="cc-logo-zoom relative" style={delay(200)}>
              <div
                aria-hidden="true"
                className="absolute left-1/2 top-1/2 w-[220%] aspect-square rounded-full blur-2xl cc-glow-pulse"
                style={{ background: `radial-gradient(circle, rgba(${ct.lightARgb},0.6) 0%, transparent 65%)`, transform: 'translate(-50%, -50%)' }}
              />
              {renderLogo('relative w-28 h-28 sm:w-40 sm:h-40')}
            </div>
            <div className="cc-rise mt-6 text-[11px] sm:text-sm font-black tracking-[0.35em] text-amber-200" style={delay(900)}>
              {data.championEnglishName}
            </div>
            <div className="cc-rise mt-1 text-2xl sm:text-5xl font-black drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]" style={delay(1200)}>
              {data.championTeamName} 우승!
            </div>
            <div className="cc-rise mt-2 text-xs sm:text-base font-bold text-white/85 max-w-xl" style={delay(1600)}>
              {data.kickerKo}
            </div>
            {data.specialBadges.length > 0 && (
              <div className="cc-rise mt-3 flex flex-wrap justify-center gap-1.5" style={delay(2000)}>
                {data.specialBadges.map((b) => (
                  <span
                    key={b.type}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-black border backdrop-blur-md ${
                      b.goldTier ? 'bg-amber-400/20 border-amber-300/60 text-amber-200' : 'bg-white/10 border-white/25'
                    }`}
                  >
                    {b.goldTier ? <Crown className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                    {b.koLabel}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : scene.key === 'trophy' ? (
          <div className="flex flex-col items-center text-center">
            {renderTrophy('w-[min(46vw,15rem)] sm:w-[min(30vw,17rem)] h-[min(48vh,24rem)]', true)}
            <div className="cc-rise mt-4 sm:mt-6 text-[11px] sm:text-sm font-black tracking-[0.3em] text-amber-200" style={delay(1300)}>
              THE KOREAN SERIES TROPHY
            </div>
            <div className="cc-rise mt-1 text-2xl sm:text-4xl font-black drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]" style={delay(1600)}>
              {data.championTeamName}
            </div>
            <div className="cc-rise mt-1 text-sm sm:text-lg font-bold text-white/85" style={delay(1900)}>
              <span className="inline-flex items-center gap-2">{data.season} KBO 한국시리즈 우승 <ChampionshipBadge tone="white" count={data.totalTitles} textClassName="text-sm sm:text-lg" /></span>
            </div>
          </div>
        ) : scene.key === 'mvp' ? (
          <div className="flex flex-col items-center text-center w-full max-w-2xl">
            <div className="cc-rise text-[11px] sm:text-sm font-black tracking-[0.35em] text-amber-200" style={delay(200)}>
              {data.season} KOREAN SERIES MVP
            </div>
            <div
              className="cc-rise mt-4 w-full rounded-3xl border bg-slate-950/65 backdrop-blur-xl p-4 sm:p-6 flex flex-col sm:flex-row items-center gap-4 sm:gap-6"
              style={{ ...delay(550), borderColor: 'rgba(253,230,138,0.45)', boxShadow: `0 0 60px rgba(${ct.lightARgb},0.3)` }}
            >
              <div className="relative shrink-0">
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 w-[170%] aspect-square rounded-full blur-2xl cc-glow-pulse"
                  style={{ background: 'radial-gradient(circle, rgba(253,224,138,0.45) 0%, transparent 65%)', transform: 'translate(-50%, -50%)' }}
                />
                {mvpPlayer ? (
                  <div className="relative scale-[1.15] sm:scale-[1.35] origin-center my-3 sm:my-5 mx-2 sm:mx-4">
                    <PlayerPortrait player={mvpPlayer} season={data.season} size="lg" showSourceTag={false} />
                  </div>
                ) : (
                  <div
                    className="relative w-24 h-28 rounded-xl flex items-center justify-center text-3xl font-black"
                    style={{ background: `linear-gradient(160deg, ${ct.primaryHex}, ${ct.secondaryHex})` }}
                  >
                    {(data.ksMvpName || 'MVP').slice(0, 1)}
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 text-[10px] sm:text-xs font-black text-amber-200">
                  <Trophy className="w-3 h-3" />
                  {mvpTypeLabel}
                </div>
                <div className="mt-1.5 text-3xl sm:text-5xl font-black tracking-tight truncate">
                  {hasMvp ? data.ksMvpName : '시리즈 MVP'}
                </div>
                <div className="mt-0.5 text-xs sm:text-sm font-bold text-white/70">
                  {data.championTeamName}
                  {mvpPlayer?.position ? ` · ${mvpPlayer.position}` : ''}
                  {mvpPlayer?.uniformNumber !== undefined ? ` · #${mvpPlayer.uniformNumber}` : ''}
                </div>
                {mvpStats.chips.length > 0 ? (
                  <div
                    className={`mt-3 grid gap-1.5 sm:gap-2 ${
                      mvpStats.chips.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    {mvpStats.chips.slice(0, 6).map((c, i) => (
                      <div
                        key={`${c.label}-${i}`}
                        className="cc-rise rounded-xl bg-white/8 border border-white/15 px-2 py-1.5 text-center"
                        style={{ ...delay(1000 + i * 140), background: 'rgba(255,255,255,0.06)' }}
                      >
                        <div className="text-[10px] font-bold text-white/60">{c.label}</div>
                        <div className="text-base sm:text-xl font-black font-mono-stats text-amber-100">{c.value}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 text-xs sm:text-sm text-white/80">{data.ksMvpSummary}</div>
                )}
                <div className="mt-2 text-[10px] text-white/45">한국시리즈 {data.seriesScore} 기록 기준</div>
              </div>
            </div>
          </div>
        ) : scene.key === 'history' ? (
          <div className="flex flex-col items-center text-center w-full max-w-3xl">
            <div className="cc-rise flex items-center gap-3" style={delay(150)}>
              {renderLogo('w-12 h-12 sm:w-14 sm:h-14')}
              <div className="text-left">
                <div className="text-[10px] sm:text-xs font-black tracking-[0.3em] text-amber-200">FRANCHISE HISTORY</div>
                <div className="text-xl sm:text-3xl font-black">{data.championTeamName}</div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 w-full">
              {([
                { k: '통산 우승', v: <ChampionshipBadge tone="white" count={data.totalTitles} textClassName="text-xl sm:text-2xl" />, sub: `한국시리즈 ${data.totalTitles}회` },
                isFirstEver
                  ? { k: '최근 우승', v: '창단 첫 우승', sub: `${data.season}년` }
                  : data.previousTitleYear
                  ? { k: '직전 우승', v: `${data.previousTitleYear}`, sub: prevGap && prevGap > 1 ? `${prevGap}년 만의 정상` : '전년도 우승' }
                  : null,
                {
                  k: '연속 우승',
                  v: data.consecutiveTitles >= 2 ? `${data.consecutiveTitles}연패` : '—',
                  sub: data.consecutiveTitles >= 2 ? `${data.consecutiveTitles}년 연속 우승` : '연속 우승 아님',
                },
                {
                  k: `${data.season} 우승`,
                  v: data.seriesScore,
                  sub: `vs ${data.runnerUpShortName}${data.isIntegratedChampion ? ' · 통합우승' : ''}`,
                },
              ] as ({ k: string; v: React.ReactNode; sub: string } | null)[])
                .filter((x): x is { k: string; v: React.ReactNode; sub: string } => Boolean(x))
                .map((row, i) => (
                  <div
                    key={row.k}
                    className="cc-rise rounded-2xl bg-slate-950/65 backdrop-blur-xl border px-3 py-3 sm:py-4"
                    style={{ ...delay(500 + i * 220), borderColor: i === 0 ? 'rgba(253,230,138,0.55)' : 'rgba(255,255,255,0.15)' }}
                  >
                    <div className="text-[10px] sm:text-xs font-bold text-white/60">{row.k}</div>
                    <div className={`mt-0.5 font-black ${i === 0 ? 'text-xl sm:text-2xl' : 'text-xl sm:text-2xl'}`}>{row.v}</div>
                    <div className="mt-0.5 text-[10px] sm:text-xs text-white/70">{row.sub}</div>
                  </div>
                ))}
            </div>
            {(data.inGameTitleSeasons?.length ?? 0) > 0 && (
              <div className="cc-rise mt-4 flex flex-wrap items-center justify-center gap-1.5" style={delay(1500)}>
                <span className="text-[10px] sm:text-xs font-bold text-white/60 mr-1">GM 커리어 우승</span>
                {data.inGameTitleSeasons!.map((y) => (
                  <span
                    key={y}
                    className="px-2 py-0.5 rounded-full text-[11px] font-black border"
                    style={
                      y === data.season
                        ? { background: 'rgba(253,230,138,0.25)', borderColor: 'rgba(253,230,138,0.7)', color: '#FDE68A' }
                        : { background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.2)' }
                    }
                  >
                    {y}
                    {y === data.season ? ' NEW' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* STEP 6: 최종 우승 기념 화면 */
          <div className="w-full max-w-6xl flex flex-col items-center">
            <h1
              className="cc-title-expand ks-cine-chrome-text text-center font-black uppercase leading-tight text-[clamp(1.4rem,5vw,3.6rem)]"
              style={{ ['--ks-chrome-tint' as string]: '#FDE68A' }}
            >
              {data.season} KOREAN SERIES CHAMPIONS
            </h1>
            <div className="mt-3 sm:mt-5 w-full grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
              <div className="cc-rise order-2 sm:order-1 flex flex-col items-center sm:items-end text-center sm:text-right gap-2" style={delay(500)}>
                {renderLogo('w-16 h-16 sm:w-24 sm:h-24')}
                <div className="text-lg sm:text-3xl font-black">{data.championTeamName}</div>
                <div className="text-[11px] sm:text-sm font-bold text-white/70">
                  감독 {data.managerName} · 단장 {data.gmName}
                </div>
              </div>
              <div className="order-1 sm:order-2 col-span-2 sm:col-span-1 flex justify-center">
                {renderTrophy('w-[min(40vw,12rem)] sm:w-[min(24vw,15rem)] h-[min(34vh,20rem)]', true)}
              </div>
              <div className="cc-rise order-3 flex flex-col items-center sm:items-start text-center sm:text-left gap-1.5" style={delay(800)}>
                <ChampionshipBadge tone="white" count={data.totalTitles} textClassName="text-xl sm:text-2xl" />
                <div className="text-[11px] sm:text-sm font-bold">
                  vs {data.runnerUpShortName} {data.seriesScore}
                  {data.isIntegratedChampion ? ' · 통합우승' : ''}
                </div>
                <div className="text-[11px] sm:text-sm text-white/80">
                  MVP <span className="font-black text-amber-200">{data.ksMvpName}</span>
                </div>
                {data.consecutiveTitles >= 2 && (
                  <div className="text-[11px] sm:text-sm font-bold text-amber-100">{data.consecutiveTitles}년 연속 우승</div>
                )}
              </div>
            </div>
            <div className="cc-rise mt-5 sm:mt-7 w-full flex flex-wrap items-center justify-center gap-2" style={delay(1200)}>
              <button
                type="button"
                onClick={replay}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                다시 보기
              </button>
              <button
                type="button"
                disabled={posterState === 'saving'}
                onClick={downloadPoster}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md disabled:opacity-60 cursor-pointer"
              >
                {posterState === 'saved' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Download className="w-3.5 h-3.5" />}
                {posterState === 'saving' ? '포스터 생성 중...' : posterState === 'saved' ? '포스터 저장 완료' : '우승 포스터 저장'}
              </button>
              <button
                type="button"
                onClick={onViewNews}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
              >
                <Newspaper className="w-3.5 h-3.5" />
                우승 뉴스
              </button>
              {awardsPending && onEnterAwards && (
                <button
                  type="button"
                  onClick={onEnterAwards}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  {data.season} KBO 시상식 입장
                </button>
              )}
              <button
                type="button"
                onClick={onReturnToOffice}
                className="px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border border-white/25 cursor-pointer"
                style={{ background: `linear-gradient(135deg, ${ct.primaryHex}, rgba(${ct.lightARgb},0.95))` }}
              >
                <Home className="w-3.5 h-3.5" />
                게임으로 돌아가기
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
