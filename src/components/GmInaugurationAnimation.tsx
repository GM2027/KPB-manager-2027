import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Camera,
  Check,
  Download,
  FastForward,
  MapPin,
  Mic,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioManager } from '../audio/audioManager';
import { KBO_TEAMS } from '../data/kboTeams';
import { resolveChampionshipClubTheme } from '../engine/championshipCinematicEngine';
import { getClubTitleCount } from '../engine/leagueLifeEngine';
import { ChampionshipBadge } from './ChampionshipBadge';
import { CareerSave } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { getCustomAwardIcon } from '../utils/customAwardIconRegistry';
import { getCustomTeamLogo } from '../utils/customTeamLogoRegistry';
import {
  buildDefaultExpansionLogoDataUrl,
  getActiveExpansionProfile,
} from '../utils/expansionClubRegistry';

interface GmInaugurationAnimationProps {
  career: CareerSave;
  onComplete: () => void;
}

type InaugPhase = 'arrival' | 'appointment' | 'press';

const INAUGURAL_PLEDGES = [
  {
    id: 'title',
    tag: '우승 선언',
    headline: '한국시리즈 우승 트로피 정조준',
    quote: '팬 여러분께 반드시 한국시리즈 우승 트로피를 안겨드리겠습니다.',
  },
  {
    id: 'dynasty',
    tag: '왕조·육성',
    headline: '데이터 야구·팜 육성 기반 10년 강팀 선언',
    quote: '탄탄한 팜 육성과 데이터 야구로 10년 강팀의 기틀을 다지겠습니다.',
  },
  {
    id: 'spirit',
    tag: '투혼·감동',
    headline: '끝까지 포기하지 않는 투혼 야구 약속',
    quote: '매 경기 끝까지 포기하지 않는 야구로 팬들의 성원에 보답하겠습니다.',
  },
] as const;

const STUDIO_LAMPS = [14, 32, 50, 68, 86];

const BROADCAST_MICS = [
  { angle: -18, flagColor: '#dc2626', flagText: 'KBS', height: 34 },
  { angle: -9, flagColor: '#2563eb', flagText: 'MBC', height: 42 },
  { angle: 0, flagColor: 'club', flagText: 'KPB', height: 48 },
  { angle: 9, flagColor: '#d97706', flagText: 'SBS', height: 42 },
  { angle: 18, flagColor: '#059669', flagText: 'LIVE', height: 34 },
];

const EQ_BARS = [
  { dur: '0.52s', delay: '0s' },
  { dur: '0.68s', delay: '0.12s' },
  { dur: '0.46s', delay: '0.24s' },
  { dur: '0.62s', delay: '0.08s' },
  { dur: '0.56s', delay: '0.18s' },
];

interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  tint: boolean;
}

interface FlashBurst {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  radius: number;
  streakWidth: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 새 커리어 시작 시 구단 선택 → 구단 출범 인트로 직후 재생되는
 * 방송국 생중계급 신임 단장 공식 취임식 & 기자회견 시네마틱
 * - 1막(속보 스팅어 & 입장) → 2막(공식 임명장 직인 & 포토타임) → 3막(기자회견 Q&A 생중계)
 * - 실시간 Canvas 2D 스튜디오 먼지 입자 + 아나모픽 카메라 플래시 버스트
 * - 구단 공식 로고·KBO 엠블럼 스텝앤리피트 백월, 5채널 방송 마이크, 아크릴 명패, 실시간 오디오 EQ, 흐르는 속보 티커
 * - 1920x1080 취임 기념 공식 보도자료 포토카드 PNG 저장 지원
 */
export const GmInaugurationAnimation: React.FC<GmInaugurationAnimationProps> = ({
  career,
  onComplete,
}) => {
  const teamId = career.playerTeamId;
  const info = KBO_TEAMS[teamId];
  const expProfile = teamId === '신생' ? career.expansion?.profile ?? getActiveExpansionProfile() : null;
  const theme = useMemo(() => resolveChampionshipClubTheme(teamId, career), [teamId, career]);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [muted, setMuted] = useState<boolean>(() => !audioManager.getSettings().masterEnabled);
  const [phase, setPhase] = useState<InaugPhase>(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'press'
      : 'arrival'
  );
  const [playNonce, setPlayNonce] = useState(0);
  const [logoIdx, setLogoIdx] = useState(0);
  const [selectedPledgeId, setSelectedPledgeId] =
    useState<(typeof INAUGURAL_PLEDGES)[number]['id']>('title');
  const [savingCard, setSavingCard] = useState(false);
  const [savedCardDone, setSavedCardDone] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<InaugPhase>(phase);
  phaseRef.current = phase;
  const triggerFlashRef = useRef<((count?: number) => void) | null>(null);

  const clubName = expProfile?.name || info.name;
  const clubEnglish = (expProfile?.englishName || `${info.shortName} BASEBALL CLUB`).toUpperCase();
  const rawGm = career.gmName?.trim();
  const gmDisplayName =
    rawGm && rawGm !== '단장'
      ? rawGm.endsWith('단장')
        ? rawGm
        : `${rawGm} 단장`
      : '신임 단장';

  const totalTitles = useMemo(() => getClubTitleCount(career, teamId), [career, teamId]);
  const kboEmblemUrl = useMemo(
    () => getCustomAwardIcon('league_logo') || resolvePublicAssetUrl('/logos/KPB.png'),
    []
  );

  const { managerName, captainLabel, stadiumName, clubGoalLabel, logoUrls } = useMemo(() => {
    const teamCoaches = career.coaches?.[teamId] ?? [];
    const mgr = teamCoaches.find((c) => c.role === '감독')?.name ?? '감독 선임 예정';

    const capId = career.teams?.[teamId]?.leadership?.captainPlayerId;
    const capPlayer = capId ? career.players[capId] : undefined;
    const starFallback = Object.values(career.players)
      .filter((p) => p.teamId === teamId && p.rosterTier === '1군')
      .sort((a, b) => b.ability - a.ability)[0];
    const capLabel = capPlayer
      ? `${capPlayer.name} (${capPlayer.position})`
      : starFallback
      ? `${starFallback.name} (${starFallback.position})`
      : '창단 선수단 구성 예정';

    const curStadId = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
    const curStad = curStadId ? career.stadiumSystem?.stadiums?.[curStadId] : undefined;
    const stadName =
      curStad?.name ||
      (teamId === '신생' && expProfile?.stadiumName ? expProfile.stadiumName : undefined) ||
      info.stadium;

    const goal =
      expProfile?.clubGoal ||
      career.ownerEval?.targetRankLabel ||
      `${career.season}시즌 포스트시즌 진출 및 우승 도전`;

    const customLogo = career.customTeamLogos?.[teamId]?.trim() || getCustomTeamLogo(teamId);
    const expLogo = expProfile
      ? expProfile.assets?.mainLogoUrl?.trim() || buildDefaultExpansionLogoDataUrl(expProfile, 'main')
      : undefined;
    const urls = [customLogo, expLogo, ...info.logoUrls]
      .filter((u): u is string => Boolean(u && u.trim()))
      .map((u) => resolvePublicAssetUrl(u));

    return {
      managerName: mgr,
      captainLabel: capLabel,
      stadiumName: stadName,
      clubGoalLabel: goal,
      logoUrls: urls,
    };
  }, [career, teamId, expProfile, info]);

  useEffect(() => {
    return audioManager.subscribe((s) => setMuted(!s.masterEnabled));
  }, []);

  useEffect(() => {
    setLogoIdx(0);
  }, [teamId]);

  // Lightweight GPU-friendly Canvas 2D: Studio Dust Motes + Anamorphic Camera Flash Bursts
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const parent = canvas.parentElement;
      width = parent?.clientWidth || window.innerWidth;
      height = parent?.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && canvas.parentElement
        ? new ResizeObserver(resize)
        : null;
    if (resizeObserver && canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    const isMobile = width < 768;
    const moteCount = isMobile ? 24 : 52;
    const motes: DustMote[] = Array.from({ length: moteCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.7,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -0.08 - Math.random() * 0.24,
      alpha: 0.14 + Math.random() * 0.36,
      tint: i % 3 === 0,
    }));

    const flashes: FlashBurst[] = [];

    const spawnFlash = (count = 1) => {
      for (let i = 0; i < count; i++) {
        if (flashes.length >= 10) break;
        const onLeft = Math.random() < 0.5;
        const x = onLeft
          ? width * (0.06 + Math.random() * 0.24)
          : width * (0.7 + Math.random() * 0.24);
        const y = height * (0.28 + Math.random() * 0.54);
        flashes.push({
          x,
          y,
          life: 0,
          maxLife: 16 + Math.random() * 14,
          radius: (isMobile ? 48 : 82) + Math.random() * (isMobile ? 35 : 65),
          streakWidth: (isMobile ? 110 : 210) + Math.random() * 140,
        });
      }
    };
    triggerFlashRef.current = spawnFlash;

    let frame = 0;
    const render = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      // 1) Floating Studio Dust Motes inside overhead spotlight beams
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -6) {
          m.y = height + 6;
          m.x = Math.random() * width;
        }
        if (m.x < -6) m.x = width + 6;
        if (m.x > width + 6) m.x = -6;

        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = m.tint
          ? `rgba(${theme.glowRgb}, ${m.alpha})`
          : `rgba(255, 250, 235, ${m.alpha * 0.78})`;
        ctx.fill();
      }

      // 2) Auto-scheduled Press Gallery Camera Flashes (intense during arrival/appointment, calm during press)
      const p = phaseRef.current;
      const flashInterval = p === 'arrival' ? 22 : p === 'appointment' ? 14 : 95;
      if (frame % flashInterval === 0) {
        spawnFlash(p === 'appointment' ? 2 : 1);
      }

      // 3) Render Anamorphic Camera Flash Bursts (radial bloom + horizontal streak + 4-pt star)
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.life += 1;
        if (f.life >= f.maxLife) {
          flashes.splice(i, 1);
          continue;
        }
        const progress = f.life / f.maxLife;
        const intensity = progress < 0.22 ? progress / 0.22 : Math.pow(1 - (progress - 0.22) / 0.78, 1.8);

        // Radial bloom
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, `rgba(255, 255, 255, ${0.9 * intensity})`);
        grad.addColorStop(0.24, `rgba(235, 245, 255, ${0.42 * intensity})`);
        grad.addColorStop(0.55, `rgba(${theme.glowRgb}, ${0.14 * intensity})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();

        // Horizontal anamorphic lens flare streak
        const streakGrad = ctx.createLinearGradient(
          f.x - f.streakWidth * 0.5,
          f.y,
          f.x + f.streakWidth * 0.5,
          f.y
        );
        streakGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        streakGrad.addColorStop(0.5, `rgba(240, 248, 255, ${0.72 * intensity})`);
        streakGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = streakGrad;
        ctx.fillRect(f.x - f.streakWidth * 0.5, f.y - 1.2, f.streakWidth, 2.4);

        // Vertical micro cross spike
        const spikeH = f.radius * 0.75;
        const vGrad = ctx.createLinearGradient(f.x, f.y - spikeH, f.x, f.y + spikeH);
        vGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        vGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.62 * intensity})`);
        vGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = vGrad;
        ctx.fillRect(f.x - 0.9, f.y - spikeH, 1.8, spikeH * 2);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
      triggerFlashRef.current = null;
    };
  }, [reducedMotion, theme.glowRgb, playNonce]);

  // 3-Act Broadcast Inauguration Choreography
  useEffect(() => {
    if (reducedMotion) {
      setPhase('press');
      return;
    }
    setPhase('arrival');
    audioManager.play('gm_inauguration');

    const t1 = window.setTimeout(() => {
      setPhase('appointment');
      triggerFlashRef.current?.(3);
    }, 1500);
    const t2 = window.setTimeout(() => {
      setPhase('press');
      triggerFlashRef.current?.(2);
    }, 3550);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      audioManager.stopEvent('gm_inauguration');
    };
  }, [playNonce, reducedMotion]);

  const handleToggleMute = useCallback(() => {
    const next = audioManager.toggleMasterMute();
    setMuted(!next.masterEnabled);
    if (!next.masterEnabled) {
      audioManager.stopEvent('gm_inauguration');
    }
  }, []);

  const handleSkip = useCallback(() => {
    audioManager.stopEvent('gm_inauguration');
    setPhase('press');
  }, []);

  const handleReplay = useCallback(() => {
    audioManager.stopEvent('gm_inauguration');
    setReducedMotion(false);
    setPhase('arrival');
    setPlayNonce((n) => n + 1);
  }, []);

  const handleEnterOffice = useCallback(() => {
    audioManager.stopEvent('gm_inauguration');
    onComplete();
  }, [onComplete]);

  const handleSelectPledge = useCallback((id: (typeof INAUGURAL_PLEDGES)[number]['id']) => {
    setSelectedPledgeId(id);
    triggerFlashRef.current?.(2);
  }, []);

  const currentLogo = logoUrls[logoIdx];
  const activePledge = INAUGURAL_PLEDGES.find((p) => p.id === selectedPledgeId) ?? INAUGURAL_PLEDGES[0];

  // 1920x1080 Broadcast Inauguration Commemorative Photo Card PNG Export
  const handleDownloadPhotoCard = useCallback(async () => {
    if (savingCard) return;
    setSavingCard(true);
    try {
      const W = 1920;
      const H = 1080;
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const ctx = off.getContext('2d');
      if (!ctx) return;

      // Press hall dark background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#050811');
      bg.addColorStop(0.5, '#0b1222');
      bg.addColorStop(1, '#04060b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Club spotlight glow
      const glow = ctx.createRadialGradient(W / 2, H * 0.36, 40, W / 2, H * 0.36, 780);
      glow.addColorStop(0, `rgba(${theme.glowRgb}, 0.42)`);
      glow.addColorStop(0.55, `rgba(${theme.secondaryGlowRgb}, 0.14)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Press Wall Frame
      ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.55)`;
      ctx.lineWidth = 3;
      ctx.strokeRect(110, 86, W - 220, H - 172);

      // Top club LED bar
      const topBar = ctx.createLinearGradient(110, 0, W - 110, 0);
      topBar.addColorStop(0, 'transparent');
      topBar.addColorStop(0.25, theme.primaryHex);
      topBar.addColorStop(0.5, theme.chromeTintHex);
      topBar.addColorStop(0.75, theme.primaryHex);
      topBar.addColorStop(1, 'transparent');
      ctx.fillStyle = topBar;
      ctx.fillRect(110, 86, W - 220, 6);

      // Official header text
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = '800 22px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
      ctx.fillText(
        `${career.season} KPB LEAGUE OFFICIAL PRESS CONFERENCE · ${stadiumName}`,
        W / 2,
        152
      );

      // Official club logo badge
      const logoImg = currentLogo ? await loadImageElement(currentLogo) : null;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(W / 2 - 108, 195, 216, 216, 42);
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = theme.primaryHex;
      ctx.stroke();
      ctx.restore();

      if (logoImg) {
        const pad = 28;
        const maxSide = 216 - pad * 2;
        const ratio = Math.min(maxSide / logoImg.naturalWidth, maxSide / logoImg.naturalHeight);
        const dw = logoImg.naturalWidth * ratio;
        const dh = logoImg.naturalHeight * ratio;
        ctx.drawImage(logoImg, W / 2 - dw / 2, 195 + (216 - dh) / 2, dw, dh);
      }

      // Club Name & GM Name
      ctx.fillStyle = theme.chromeTintHex;
      ctx.font = '900 26px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
      ctx.fillText(`${clubEnglish} · ${career.season} SEASON`, W / 2, 472);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 84px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
      ctx.fillText(clubName, W / 2, 566);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '800 40px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
      ctx.fillText(`${gmDisplayName} 공식 취임 기자회견`, W / 2, 632);

      // Quote box
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(240, 678, W - 480, 118, 22);
      ctx.fill();
      ctx.strokeStyle = `rgba(${theme.glowRgb}, 0.55)`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 30px "Noto Sans KR", sans-serif';
      ctx.fillText(`"${activePledge.quote}"`, W / 2, 748);

      // Bottom 4 specs
      const specs = [
        ['구단장 목표', clubGoalLabel],
        ['현장 사령탑', `감독 ${managerName}`],
        ['주장 · 간판', captainLabel],
        ['홈구장 · 통산 우승', totalTitles > 0 ? `${stadiumName} · ${totalTitles}회 우승` : stadiumName],
      ];
      const cellW = (W - 320) / 4;
      specs.forEach(([label, val], idx) => {
        const cx = 160 + cellW * idx + cellW / 2;
        ctx.fillStyle = theme.chromeTintHex;
        ctx.font = '800 18px "Noto Sans KR", sans-serif';
        ctx.fillText(label, cx, 874);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 23px "Noto Sans KR", sans-serif';
        ctx.fillText(val.length > 18 ? `${val.slice(0, 17)}…` : val, cx, 912);
      });

      const url = off.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `KPB_${career.season}_${info.shortName}_${gmDisplayName}_취임기념.png`;
      a.click();
      setSavedCardDone(true);
      window.setTimeout(() => setSavedCardDone(false), 2400);
    } finally {
      setSavingCard(false);
    }
  }, [
    savingCard,
    theme,
    career.season,
    stadiumName,
    currentLogo,
    clubEnglish,
    clubName,
    gmDisplayName,
    activePledge.quote,
    clubGoalLabel,
    managerName,
    captainLabel,
    totalTitles,
    info.shortName,
  ]);

  const showAppointment = phase === 'appointment' || phase === 'press';
  const showPressPanel = phase === 'press';

  const tickerHeadline =
    activePledge.id === 'title' ? `${career.season} ${activePledge.headline}` : activePledge.headline;
  const tickerText = `[속보] ${career.season} KPB ${clubName}, ${gmDisplayName} 공식 취임 기자회견 생중계  ·  취임 일성: "${tickerHeadline}"  ·  현장 사령탑 감독 ${managerName}  ·  핵심 전력 ${captainLabel}  ·  홈구장 ${stadiumName}${totalTitles > 0 ? ` (한국시리즈 통산 ${totalTitles}회 우승)` : ''}  ·  `;

  return (
    <div
      className="fixed inset-0 z-[85] bg-[#050810] text-white overflow-hidden select-none flex flex-col"
      style={{
        ['--ks-chrome-tint' as string]: theme.chromeTintHex,
        ['--ks-chrome-glow' as string]: `rgba(${theme.glowRgb}, 0.55)`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${clubName} ${gmDisplayName} 공식 취임 기자회견`}
    >
      {/* =====================================================================
          LAYER 0: INDOOR PRESS CONFERENCE AUDITORIUM ARCHITECTURE
          ===================================================================== */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #04070f 0%, #0a1020 30%, #080d19 72%, #03050a 100%)',
          }}
        />

        {/* Architectural Acoustic Slat Wings */}
        <div
          className="absolute inset-y-0 left-0 w-[13%] sm:w-[15%] opacity-50"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.055) 0px, rgba(255,255,255,0.055) 2px, transparent 2px, transparent 14px)',
            maskImage: 'linear-gradient(90deg, black 35%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(90deg, black 35%, transparent 100%)',
          }}
        />
        <div
          className="absolute inset-y-0 right-0 w-[13%] sm:w-[15%] opacity-50"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.055) 0px, rgba(255,255,255,0.055) 2px, transparent 2px, transparent 14px)',
            maskImage: 'linear-gradient(270deg, black 35%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(270deg, black 35%, transparent 100%)',
          }}
        />

        {/* Overhead Studio Lighting Truss & 5 Fresnel Lamps */}
        <div className="absolute top-0 inset-x-0 h-11 bg-gradient-to-b from-black/95 via-slate-950/80 to-transparent border-b border-white/[0.06]">
          <div
            className="absolute top-2.5 inset-x-[6%] h-1.5 rounded-full opacity-60"
            style={{
              backgroundImage:
                'repeating-linear-gradient(60deg, rgba(148,163,184,0.38) 0 4px, transparent 4px 10px)',
              borderTop: '1px solid rgba(148,163,184,0.32)',
              borderBottom: '1px solid rgba(148,163,184,0.22)',
            }}
          />
          {STUDIO_LAMPS.map((leftPct, i) => (
            <div
              key={leftPct}
              className="absolute top-2.5 -translate-x-1/2 flex flex-col items-center"
              style={{ left: `${leftPct}%` }}
            >
              <div className="w-4 h-2.5 rounded-b-md bg-slate-800 border border-slate-500/45 shadow-md" />
              <div
                className={`w-2.5 h-1 rounded-full -mt-0.5 ${reducedMotion ? '' : 'gm-press-lamp-glow'}`}
                style={{
                  backgroundColor: i === 2 ? '#fffbeb' : theme.chromeTintHex,
                  boxShadow:
                    i === 2
                      ? '0 0 22px 7px rgba(255, 251, 235, 0.78)'
                      : `0 0 18px 6px rgba(${theme.glowRgb}, 0.72)`,
                }}
              />
              <div
                className="w-28 sm:w-48 h-[60vh] -mt-0.5 blur-xl opacity-38"
                style={{
                  background:
                    i === 2
                      ? 'linear-gradient(180deg, rgba(255,252,240,0.48) 0%, rgba(255,255,255,0.09) 45%, transparent 100%)'
                      : `linear-gradient(180deg, rgba(${theme.glowRgb}, 0.38) 0%, rgba(${theme.glowRgb}, 0.07) 48%, transparent 100%)`,
                  clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
                }}
              />
            </div>
          ))}
        </div>

        {/* ===================================================================
            LAYER 1: OFFICIAL KBO & CLUB STEP-AND-REPEAT PRESS WALL
            =================================================================== */}
        <div
          key={`press-wall-${playNonce}`}
          className={`absolute inset-x-[3%] sm:inset-x-[7%] md:inset-x-[10%] top-[7.5%] bottom-[21%] rounded-2xl overflow-hidden border shadow-[0_32px_95px_rgba(0,0,0,0.88)] ${
            reducedMotion ? '' : 'ks-cine-camera-zoom'
          }`}
          style={{
            borderColor: `rgba(${theme.glowRgb}, 0.38)`,
            background: `linear-gradient(180deg, rgba(${theme.glowRgb}, 0.18) 0%, rgba(11, 17, 32, 0.94) 22%, rgba(8, 13, 25, 0.97) 78%, rgba(${theme.secondaryGlowRgb}, 0.2) 100%)`,
          }}
        >
          {/* Press-Wall Top & Bottom Club LED Trims */}
          <div
            className="absolute top-0 inset-x-0 h-[3px]"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${theme.primaryHex} 22%, ${theme.chromeTintHex} 50%, ${theme.primaryHex} 78%, transparent 100%)`,
            }}
          />
          <div
            className="absolute bottom-0 inset-x-0 h-[2px] opacity-75"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${theme.primaryHex} 30%, ${theme.accentHex} 70%, transparent 100%)`,
            }}
          />

          {/* Fabric panel seams */}
          <div
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent 0px, transparent 158px, rgba(255,255,255,0.06) 158px, rgba(255,255,255,0.06) 160px)',
            }}
          />

          {/* Press-Wall Official Header */}
          <div className="relative z-10 px-4 pt-2.5 pb-2 border-b border-white/[0.08] bg-black/30 flex items-center justify-between text-[9px] sm:text-[10px] font-black tracking-[0.26em] uppercase text-white/50">
            <span className="truncate">{career.season} KPB LEAGUE OFFICIAL PRESS HALL</span>
            <span className="hidden sm:inline truncate">{clubEnglish}</span>
            <span className="truncate">{stadiumName}</span>
          </div>

          {/* Step-and-Repeat Official Club Logo + KBO Emblem Matrix */}
          <div className="absolute inset-x-0 top-9 bottom-0 px-3 py-3 flex flex-col justify-around overflow-hidden opacity-[0.18] sm:opacity-[0.21]">
            {[0, 1, 2, 3].map((rowIdx) => (
              <div
                key={rowIdx}
                className={`flex items-center justify-around gap-5 sm:gap-8 ${
                  rowIdx % 2 === 1 ? 'translate-x-6 sm:translate-x-10' : '-translate-x-4 sm:-translate-x-6'
                }`}
              >
                {[0, 1, 2, 3, 4, 5].map((colIdx) => {
                  const isClubCell = (rowIdx + colIdx) % 2 === 0;
                  return (
                    <div
                      key={colIdx}
                      className="flex items-center gap-2 shrink-0 grayscale-[14%] contrast-110"
                    >
                      {isClubCell && currentLogo ? (
                        <>
                          <img
                            src={currentLogo}
                            alt=""
                            className="w-7 h-7 sm:w-9 sm:h-9 object-contain opacity-90"
                            draggable={false}
                          />
                          <div className="hidden sm:block text-left leading-none">
                            <div className="text-[10px] font-black tracking-[0.16em] text-white/90">
                              {info.shortName}
                            </div>
                            <div className="text-[7px] font-bold tracking-[0.2em] text-white/60 mt-0.5">
                              BASEBALL CLUB
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <img
                            src={kboEmblemUrl}
                            alt=""
                            className="w-6 h-6 sm:w-8 sm:h-8 object-contain opacity-85"
                            draggable={false}
                          />
                          <div className="hidden sm:block text-left leading-none">
                            <div className="text-[10px] font-black tracking-[0.18em] text-white/90">
                              KPB {career.season}
                            </div>
                            <div className="text-[7px] font-bold tracking-[0.18em] text-white/60 mt-0.5">
                              PRESS CONFERENCE
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Center Press-Wall Spotlight Falloff */}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 56% 52% at 50% 42%, rgba(${theme.glowRgb}, 0.26) 0%, rgba(255,255,255,0.04) 36%, rgba(4, 7, 15, 0.72) 86%)`,
            }}
          />
        </div>

        {/* Volumetric Studio Beams */}
        <div
          className={`absolute -top-[16%] left-[12%] w-[36vw] max-w-[480px] h-[112vh] origin-top blur-2xl ${
            reducedMotion ? 'opacity-25 -rotate-12' : 'ks-cine-beam-left opacity-80'
          }`}
          style={{
            background: `linear-gradient(180deg, rgba(${theme.glowRgb}, 0.38) 0%, rgba(${theme.glowRgb}, 0.08) 52%, transparent 100%)`,
            clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
          }}
        />
        <div
          className={`absolute -top-[16%] right-[12%] w-[36vw] max-w-[480px] h-[112vh] origin-top blur-2xl ${
            reducedMotion ? 'opacity-20 rotate-12' : 'ks-cine-beam-right opacity-80'
          }`}
          style={{
            background: `linear-gradient(180deg, rgba(${theme.secondaryGlowRgb}, 0.34) 0%, rgba(${theme.secondaryGlowRgb}, 0.06) 52%, transparent 100%)`,
            clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
          }}
        />

        {/* Foreground Blurred TV Camera & Photographer Silhouettes */}
        <div className="absolute bottom-0 inset-x-0 h-28 sm:h-36 overflow-hidden opacity-75">
          <div className="hidden sm:block absolute bottom-2 left-[2%] w-36 h-24">
            <div className="absolute bottom-7 left-6 w-20 h-11 rounded-md bg-slate-950/95 border border-white/[0.06] blur-[1px]" />
            <div className="absolute bottom-8 left-24 w-10 h-8 rounded-r-lg bg-slate-950/95 border border-white/[0.05] blur-[1px]" />
            <div className="absolute bottom-14 left-24 w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_10px_#f43f5e]" />
            <div className="absolute bottom-0 left-12 w-2 h-9 bg-slate-950/95 -rotate-12" />
            <div className="absolute bottom-0 left-18 w-2 h-9 bg-slate-950/95 rotate-12" />
          </div>
          <div className="hidden sm:block absolute bottom-2 right-[2%] w-40 h-24">
            <div className="absolute bottom-7 right-7 w-18 h-10 rounded-md bg-slate-950/95 border border-white/[0.06] blur-[1px]" />
            <div className="absolute bottom-8 right-24 w-12 h-7 rounded-l-lg bg-slate-950/95 border border-white/[0.05] blur-[1px]" />
            <div className="absolute bottom-10 right-34 w-1.5 h-3 rounded-full bg-sky-300/60 blur-[1px]" />
            <div className="absolute bottom-0 right-14 w-2 h-9 bg-slate-950/95 rotate-12" />
            <div className="absolute bottom-0 right-20 w-2 h-9 bg-slate-950/95 -rotate-12" />
          </div>
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, rgba(3, 5, 11, 0.72) 56%, rgba(2, 4, 9, 0.97) 100%)',
            }}
          />
        </div>
      </div>

      {/* LAYER 2: LIVE CANVAS 2D DUST MOTES & ANAMORPHIC CAMERA FLASH BURSTS */}
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-10"
        />
      )}

      {/* Film Grain & Cinema Vignette */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-10 ks-cine-film-grain" />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-10"
        style={{
          background:
            'radial-gradient(ellipse 84% 78% at 50% 46%, transparent 48%, rgba(2, 4, 10, 0.74) 100%)',
        }}
      />

      {/* CINEMATIC 2.35:1 LETTERBOX BARS (Retract smoothly on Act 3) */}
      {!reducedMotion && (
        <>
          <div
            aria-hidden="true"
            className={`absolute top-0 inset-x-0 z-[25] bg-black transition-all duration-1000 pointer-events-none ${
              phase === 'arrival' ? 'h-12 sm:h-16' : phase === 'appointment' ? 'h-5 sm:h-7' : 'h-0'
            }`}
          />
          <div
            aria-hidden="true"
            className={`absolute bottom-0 inset-x-0 z-[25] bg-black transition-all duration-1000 pointer-events-none ${
              phase === 'arrival' ? 'h-12 sm:h-16' : phase === 'appointment' ? 'h-5 sm:h-7' : 'h-0'
            }`}
          />
        </>
      )}

      {/* ACT 1: BREAKING NEWS BROADCAST STINGER WIPE */}
      {!reducedMotion && phase === 'arrival' && (
        <div
          key={`stinger-${playNonce}`}
          aria-hidden="true"
          className="absolute inset-0 z-30 pointer-events-none flex items-center justify-center overflow-hidden"
        >
          <div
            className="gm-stinger-wipe w-[130%] py-5 sm:py-7 border-y-2 border-white/50 shadow-[0_0_80px_rgba(0,0,0,0.9)] flex flex-col items-center justify-center text-center"
            style={{
              background: `linear-gradient(105deg, rgba(6,10,20,0.96) 0%, ${theme.primaryHex} 45%, rgba(10,16,30,0.96) 100%)`,
            }}
          >
            <div className="text-[11px] sm:text-xs font-black tracking-[0.38em] uppercase text-white/90">
              BREAKING · KPB OFFICIAL PRESS CONFERENCE
            </div>
            <div className="mt-1 text-xl sm:text-3xl font-black tracking-tight text-white drop-shadow-lg">
              {clubName} · {gmDisplayName} 공식 취임 생중계
            </div>
          </div>
        </div>
      )}

      {/* SCROLLABLE FOREGROUND STAGE (Keeps backdrop/canvas pinned on short screens & mobile frame) */}
      <div className="relative z-20 flex-1 w-full overflow-y-auto overflow-x-hidden flex flex-col justify-between">

      {/* TOP BROADCAST ON-AIR BUG & UTILITY CONTROLS */}
      <div className="relative z-30 w-full px-3.5 sm:px-8 pt-3 sm:pt-4 flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/70 border border-white/15 backdrop-blur-md text-[11px] font-black tracking-wider text-white/95 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shadow-[0_0_10px_#f43f5e]" />
            <span>
              {phase === 'appointment'
                ? 'PHOTO TIME · 공식 임명식'
                : `ON AIR · ${career.season} 단장 취임 기자회견`}
            </span>
          </div>
          <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/55 border border-white/10 backdrop-blur-md text-[10px] font-mono-stats font-bold tracking-wider text-white/75">
            <Radio className="w-3 h-3 text-emerald-400" />
            <span>CAM 01 · {stadiumName} 공식 기자회견장</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-no-click-sound="true"
            onClick={() => setReducedMotion((v) => !v)}
            className={`px-2.5 py-1.5 rounded-full border text-[11px] font-bold backdrop-blur-md transition-colors cursor-pointer ${
              reducedMotion
                ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                : 'bg-black/60 border-white/20 text-white/80 hover:bg-white/15'
            }`}
          >
            {reducedMotion ? '모션 감소 ON' : '모션 감소'}
          </button>
          <button
            type="button"
            data-no-click-sound="true"
            onClick={handleToggleMute}
            className="p-2 rounded-full bg-black/60 hover:bg-white/15 border border-white/20 text-white backdrop-blur-md cursor-pointer"
            aria-label={muted ? '음소거 해제' : '음소거'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          {phase !== 'press' && (
            <button
              type="button"
              data-no-click-sound="true"
              onClick={handleSkip}
              className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-[11px] font-black inline-flex items-center gap-1 backdrop-blur-md cursor-pointer"
            >
              <span>건너뛰기</span>
              <FastForward className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* CENTER STAGE: OFFICIAL CREST PLAQUE + STAMP SHOCKWAVE + PRESS PODIUM */}
      <div className="relative z-20 flex-1 flex flex-col items-center justify-center px-3.5 sm:px-6 text-center min-h-0 py-1.5 sm:py-2">
        {/* Top Press Conference Kicker */}
        <div
          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/60 border border-white/20 backdrop-blur-md text-[10px] sm:text-[11px] font-black tracking-[0.24em] uppercase text-white/90 transition-opacity duration-500 ${
            showAppointment ? 'opacity-100' : 'opacity-40'
          }`}
        >
          <Camera className="w-3.5 h-3.5" style={{ color: theme.chromeTintHex }} />
          <span>{teamId === '신생' ? 'EXPANSION CLUB PRESS CONFERENCE' : 'OFFICIAL GM PRESS CONFERENCE'}</span>
        </div>

        {/* Center Club Emblem Plaque + Metallic Sheen + Official Appointed Seal Shockwave */}
        <div
          className={`relative mt-3 sm:mt-4 flex items-center justify-center transition-all duration-1000 ${
            showAppointment ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-90 translate-y-4'
          }`}
        >
          <div
            aria-hidden="true"
            className="absolute w-38 h-38 sm:w-46 sm:h-46 rounded-full blur-2xl opacity-75"
            style={{
              background: `radial-gradient(circle, rgba(${theme.glowRgb}, 0.72) 0%, rgba(${theme.secondaryGlowRgb}, 0.18) 55%, transparent 78%)`,
            }}
          />

          {/* Golden/Club Shockwave Ring when Appointed Stamp hits */}
          {showAppointment && !reducedMotion && (
            <div
              key={`shock-${playNonce}`}
              aria-hidden="true"
              className="gm-seal-shockwave absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 pointer-events-none"
              style={{ borderColor: theme.chromeTintHex }}
            />
          )}

          <div
            className="relative w-22 h-22 sm:w-28 sm:h-28 rounded-2xl sm:rounded-3xl bg-white/96 p-3 sm:p-3.5 flex items-center justify-center shadow-[0_20px_55px_rgba(0,0,0,0.78)] border-2 overflow-hidden"
            style={{ borderColor: `rgba(${theme.glowRgb}, 0.85)` }}
          >
            {currentLogo ? (
              <img
                src={currentLogo}
                alt={clubName}
                onError={() => setLogoIdx((i) => i + 1)}
                className="relative z-10 w-full h-full object-contain"
                draggable={false}
              />
            ) : (
              <span className="text-lg font-black text-slate-900">{info.shortName}</span>
            )}

            {/* Diagonal Metallic Sheen Gliding Over Club Crest */}
            {!reducedMotion && (
              <div
                aria-hidden="true"
                className="gm-logo-sheen absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/75 to-transparent pointer-events-none z-20"
              />
            )}
          </div>

          {/* Official Appointed Seal Stamp */}
          {showAppointment && (
            <div
              key={`seal-${playNonce}`}
              className={`${
                reducedMotion ? '' : 'gm-inaug-seal'
              } absolute -bottom-2.5 -right-7 sm:-right-11 z-30 px-2.5 py-1 rounded-lg bg-slate-950/95 border-2 text-[9px] sm:text-[10px] font-black tracking-widest uppercase shadow-[0_10px_30px_rgba(0,0,0,0.85)] flex items-center gap-1`}
              style={{
                borderColor: theme.chromeTintHex,
                color: theme.chromeTintHex,
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>APPOINTED · {career.season}</span>
            </div>
          )}
        </div>

        {/* Sculpted Chrome Club Title + GM Inauguration Headline */}
        <div
          className={`mt-3 sm:mt-4 space-y-1 transition-all duration-1000 ${
            showAppointment ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
        >
          <div className="text-[10px] sm:text-xs font-black tracking-[0.26em] uppercase text-white/70">
            {clubEnglish} · {career.season} SEASON
          </div>
          <h1 className="ks-cine-chrome-text text-2xl sm:text-4xl md:text-5xl font-black tracking-tight leading-tight">
            {clubName}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <span className="text-base sm:text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {gmDisplayName} 공식 취임 기자회견
            </span>
          </div>
        </div>

        {/* ===================================================================
            PRESS CONFERENCE PODIUM DESK + 5-CHANNEL BROADCAST MICS + Q&A
            =================================================================== */}
        <div
          className={`mt-3.5 sm:mt-4 w-full max-w-2xl transition-all duration-700 ${
            showAppointment ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
          }`}
        >
          {/* High-Detail 5-Channel Broadcast TV Microphone Array */}
          <div aria-hidden="true" className="relative flex items-end justify-center gap-3 sm:gap-5 -mb-1.5 z-10">
            {BROADCAST_MICS.map((mic, idx) => {
              const flagBg = mic.flagColor === 'club' ? theme.primaryHex : mic.flagColor;
              return (
                <div
                  key={idx}
                  className="flex flex-col items-center origin-bottom"
                  style={{ transform: `rotate(${mic.angle}deg)` }}
                >
                  {/* Perforated dark acoustic mic windscreen */}
                  <div
                    className="w-3.5 sm:w-4 h-5 sm:h-6 rounded-t-full rounded-b-sm border border-white/20 shadow-[0_3px_10px_rgba(0,0,0,0.92)]"
                    style={{
                      background:
                        'radial-gradient(circle at 35% 30%, #475569 0%, #1e293b 45%, #020617 100%)',
                    }}
                  />
                  {/* TV Broadcast Cube Flag */}
                  <div
                    className="px-1 py-[1px] -mt-0.5 rounded-[2px] text-[6px] sm:text-[7px] font-black tracking-tighter text-white shadow-md border border-white/25"
                    style={{
                      backgroundColor: flagBg,
                      boxShadow: `0 0 10px ${flagBg}88`,
                    }}
                  >
                    {mic.flagText}
                  </div>
                  {/* Brushed metallic gooseneck */}
                  <div
                    className="w-[2.5px] bg-gradient-to-b from-slate-200 via-slate-500 to-slate-800"
                    style={{ height: `${mic.height}px` }}
                  />
                  {/* Podium mount socket */}
                  <div className="w-4.5 h-1.5 rounded-t-full bg-gradient-to-b from-slate-600 to-slate-900 border-t border-white/30" />
                </div>
              );
            })}
          </div>

          {/* Reflective Glass Podium Desk + Acrylic Nameplate + Reporter Q&A */}
          <div
            className="relative rounded-2xl bg-gradient-to-b from-slate-900/96 via-slate-950/96 to-black/96 border shadow-[0_24px_65px_rgba(0,0,0,0.88)] overflow-hidden"
            style={{ borderColor: `rgba(${theme.glowRgb}, 0.55)` }}
          >
            {/* Glass desk bevel sheen */}
            <div className="h-[3px] w-full bg-gradient-to-r from-transparent via-white/40 to-transparent" />

            {/* Acrylic Nameplate + Live Audio VU Meter */}
            <div
              className="px-3.5 py-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2"
              style={{
                background: `linear-gradient(90deg, rgba(${theme.glowRgb}, 0.32) 0%, rgba(15, 23, 42, 0.92) 52%, rgba(${theme.secondaryGlowRgb}, 0.28) 100%)`,
              }}
            >
              <div className="flex items-center gap-2 text-[11px] font-black tracking-wider text-white">
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-black/50 border"
                  style={{ borderColor: `rgba(${theme.glowRgb}, 0.75)`, color: theme.chromeTintHex }}
                >
                  GM NAMEPLATE
                </span>
                <span>{gmDisplayName}</span>
                {/* Live Broadcast Audio EQ Bars */}
                <span className="inline-flex items-end gap-[2px] h-3 ml-1" aria-hidden="true">
                  {EQ_BARS.map((b, i) => (
                    <span
                      key={i}
                      className={`w-[2.5px] h-full rounded-full ${reducedMotion ? 'opacity-50' : 'gm-eq-bar'}`}
                      style={{
                        backgroundColor: theme.chromeTintHex,
                        ['--eq-dur' as string]: b.dur,
                        ['--eq-delay' as string]: b.delay,
                      }}
                    />
                  ))}
                </span>
              </div>
              <span className="text-[10px] font-mono-stats font-bold tracking-[0.16em] uppercase text-white/75">
                {clubName} · GENERAL MANAGER
              </span>
            </div>

            {/* Reporter Question & GM Inaugural Pledge Selection */}
            <div
              className={`px-4 py-3 space-y-2.5 transition-opacity duration-500 ${
                showPressPanel ? 'opacity-100' : 'opacity-65'
              }`}
            >
              <div className="text-[10px] sm:text-[11px] text-slate-400 font-semibold">
                <span className="text-sky-300 font-extrabold mr-1.5">[취재진 질문]</span>
                &ldquo;{career.season}시즌 {clubName} 신임 단장으로서 팬들께 전할 취임 일성을 부탁드립니다.&rdquo;
              </div>

              <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-black text-white leading-relaxed">
                <Mic className="w-4 h-4 shrink-0" style={{ color: theme.chromeTintHex }} />
                <span>&ldquo;{activePledge.quote}&rdquo;</span>
              </div>

              {showPressPanel && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                  {INAUGURAL_PLEDGES.map((p) => {
                    const active = p.id === selectedPledgeId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPledge(p.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-white text-slate-950 border-white shadow-sm scale-[1.03]'
                            : 'bg-white/5 hover:bg-white/15 text-white/75 border-white/15'
                        }`}
                      >
                        취임 일성 · {p.tag}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BROADCAST PRESS LOWER-THIRD + LIVE BREAKING TICKER + CTA */}
      <div
        className={`relative z-20 w-full max-w-5xl mx-auto px-3.5 sm:px-8 pb-3 sm:pb-5 space-y-2.5 transition-all duration-700 mobile-safe-bottom ${
          showPressPanel ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5 pointer-events-none'
        }`}
      >
        <div
          className="rounded-2xl bg-slate-950/90 backdrop-blur-xl border overflow-hidden shadow-[0_20px_55px_rgba(0,0,0,0.82)]"
          style={{ borderColor: `rgba(${theme.glowRgb}, 0.48)` }}
        >
          <div
            className="h-[2.5px] w-full"
            style={{
              background: `linear-gradient(90deg, transparent, ${theme.primaryHex}, ${theme.accentHex}, transparent)`,
            }}
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/10 text-left">
            <div className="px-3.5 py-2">
              <div className="text-[10px] font-black tracking-[0.16em] uppercase text-white/55 flex items-center gap-1">
                <Sparkles className="w-3 h-3" style={{ color: theme.chromeTintHex }} />
                <span>구단장 취임 목표</span>
              </div>
              <div className="mt-0.5 text-xs font-black text-white truncate" title={clubGoalLabel}>
                {clubGoalLabel}
              </div>
            </div>
            <div className="px-3.5 py-2">
              <div className="text-[10px] font-black tracking-[0.16em] uppercase text-white/55 flex items-center gap-1">
                <Users className="w-3 h-3" style={{ color: theme.chromeTintHex }} />
                <span>현장 사령탑</span>
              </div>
              <div className="mt-0.5 text-xs font-black text-white truncate">감독 {managerName}</div>
            </div>
            <div className="px-3.5 py-2">
              <div className="text-[10px] font-black tracking-[0.16em] uppercase text-white/55 flex items-center gap-1">
                <Award className="w-3 h-3" style={{ color: theme.chromeTintHex }} />
                <span>주장 · 간판 선수</span>
              </div>
              <div className="mt-0.5 text-xs font-black text-white truncate">{captainLabel}</div>
            </div>
            <div className="px-3.5 py-2">
              <div className="text-[10px] font-black tracking-[0.16em] uppercase text-white/55 flex items-center gap-1">
                <MapPin className="w-3 h-3" style={{ color: theme.chromeTintHex }} />
                <span>기자회견장 · 구단 이력</span>
              </div>
              <div className="mt-0.5 text-xs font-black text-white truncate">
                <span className="inline-flex items-center gap-1.5 max-w-full"><span className="truncate">{stadiumName}</span><ChampionshipBadge tone="white" count={totalTitles} /></span>
              </div>
            </div>
          </div>

          {/* Live Sports Broadcast Breaking Ticker Bar */}
          <div className="border-t border-white/10 bg-black/55 flex items-center overflow-hidden h-7">
            <div
              className="px-2.5 h-full flex items-center text-[10px] font-black tracking-wider text-white shrink-0 uppercase"
              style={{ backgroundColor: theme.primaryHex }}
            >
              LIVE NEWS
            </div>
            <div className="flex-1 overflow-hidden">
              <div className={reducedMotion ? 'px-3 text-[11px] font-semibold text-white/85 truncate' : 'gm-ticker-track'}>
                <span className="text-[11px] font-semibold text-white/85 whitespace-nowrap pr-8">
                  {tickerText}
                </span>
                {!reducedMotion && (
                  <span className="text-[11px] font-semibold text-white/85 whitespace-nowrap pr-8" aria-hidden="true">
                    {tickerText}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReplay}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>다시 보기</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPhotoCard}
              disabled={savingCard}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer disabled:opacity-60"
            >
              {savedCardDone ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>포토카드 저장됨</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>{savingCard ? '생성 중...' : '취임 포토카드 저장'}</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleEnterOffice}
            className="px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-xl border border-white/25 cursor-pointer hover:brightness-110 transition-all"
            style={{
              background: `linear-gradient(135deg, ${theme.primaryHex}, rgba(${theme.glowRgb}, 0.85))`,
            }}
          >
            <span>{clubName} 단장실 공식 업무 시작</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
