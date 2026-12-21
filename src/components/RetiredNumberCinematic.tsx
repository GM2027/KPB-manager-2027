import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { RetiredCeremonyAudioController } from '../audio/retiredCeremonyAudio';
import { RetiredNumberCeremonyData } from '../engine/retiredNumberCeremonyData';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { RetiredNumberIcon } from './RetiredNumberIcon';
import { TeamLogo } from './TeamLogo';

export interface RetiredNumberCinematicProps {
  data: RetiredNumberCeremonyData;
  /**
   * - 'confirm': 영구결번 최종 승인 전 헌정식 (최종 승인 버튼 클릭 시 확정 및 세이브 백업)
   * - 'replay': 이미 확정된 영구결번 헌정식 감상/다시보기
   */
  mode?: 'confirm' | 'replay';
  /** mode === 'confirm'일 때 최종 승인 클릭 시 호출 */
  onConfirm?: () => void;
  /** 닫기 / 취소 / 명예의 전당 복귀 */
  onClose: () => void;
}

const TOTAL_DURATION_MS = 21500;

interface SceneDef {
  id: 1 | 2 | 3 | 4 | 5;
  label: string;
  startMs: number;
  endMs: number;
}

const SCENES: readonly SceneDef[] = [
  { id: 1, label: '경기장 암전', startMs: 0, endMs: 3200 },
  { id: 2, label: '전설의 등장', startMs: 3200, endMs: 7400 },
  { id: 3, label: '위대한 커리어', startMs: 7400, endMs: 12800 },
  { id: 4, label: '유니폼 공개', startMs: 12800, endMs: 17600 },
  { id: 5, label: '영원한 전설', startMs: 17600, endMs: TOTAL_DURATION_MS },
];

const IMG_STADIUM_BLACKOUT = resolvePublicAssetUrl('/images/retired-ceremony/stadium_blackout.jpg');
const IMG_CEREMONY_STAGE = resolvePublicAssetUrl('/images/retired-ceremony/ceremony_stage.jpg');
const IMG_CEREMONY_JERSEY = resolvePublicAssetUrl('/images/retired-ceremony/ceremony_jersey.png');
const IMG_WALL_OF_HONOR = resolvePublicAssetUrl('/images/retired-ceremony/wall_of_honor.jpg');

// 은은한 샴페인 골드 파티클 시드 (절제된 18개 — 과도한 폭죽·번쩍임 배제)
const GOLD_MOTES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: 14 + ((i * 39) % 72),
  bottom: 8 + ((i * 23) % 52),
  size: 2.5 + (i % 4) * 1.1,
  delay: (i % 9) * 0.42,
  duration: 3.4 + (i % 5) * 0.55,
  drift: ((i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 4)),
}));

// Wall of Honor (16:9, 1672x941) 좌·우 8개 기존 영구결번 명판 프레임 정밀 좌표
// - wall_of_honor.jpg 실제 금테 내부 영역(수직 40.0%~62.1%)에 1:1 정렬
interface WallPlaqueSlot {
  left: string;
  width: string;
  top: string;
  height: string;
}

const LEFT_SIDE_PLAQUE_SLOTS: readonly WallPlaqueSlot[] = [
  { left: '4.37%', width: '6.70%', top: '40.0%', height: '22.1%' },
  { left: '13.58%', width: '6.52%', top: '40.0%', height: '22.1%' },
  { left: '22.61%', width: '6.28%', top: '40.0%', height: '22.1%' },
  { left: '31.46%', width: '6.34%', top: '40.0%', height: '22.1%' },
];

const RIGHT_SIDE_PLAQUE_SLOTS: readonly WallPlaqueSlot[] = [
  { left: '62.68%', width: '6.40%', top: '40.0%', height: '22.1%' },
  { left: '71.65%', width: '6.34%', top: '40.0%', height: '22.1%' },
  { left: '80.50%', width: '6.40%', top: '40.0%', height: '22.1%' },
  { left: '89.41%', width: '6.40%', top: '40.0%', height: '22.1%' },
];

const CENTER_PLAQUE_SLOT: WallPlaqueSlot = {
  left: '40.79%',
  width: '18.66%',
  top: '35.1%',
  height: '27.5%',
};

/**
 * 기존 영구결번 수(0~8명)에 따라 중앙 신규 명판을 기준으로 좌우 균형 있게
 * 안쪽 칸부터 바깥쪽 칸으로 확장하면서 좌→우 연대순으로 배치합니다.
 */
function pickBalancedSideSlots(count: number): WallPlaqueSlot[] {
  const clamped = Math.max(0, Math.min(8, count));
  const leftCount = Math.ceil(clamped / 2);
  const rightCount = clamped - leftCount;
  return [
    ...LEFT_SIDE_PLAQUE_SLOTS.slice(LEFT_SIDE_PLAQUE_SLOTS.length - leftCount),
    ...RIGHT_SIDE_PLAQUE_SLOTS.slice(0, rightCount),
  ];
}

function getSceneForMs(ms: number): SceneDef {
  for (let i = SCENES.length - 1; i >= 0; i--) {
    if (ms >= SCENES[i].startMs) return SCENES[i];
  }
  return SCENES[0];
}

export const RetiredNumberCinematic: React.FC<RetiredNumberCinematicProps> = ({
  data,
  mode = 'replay',
  onConfirm,
  onClose,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [runSeq, setRunSeq] = useState(0);
  const [confirmedDone, setConfirmedDone] = useState(false);
  const audioRef = useRef<RetiredCeremonyAudioController | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const currentScene = useMemo(() => getSceneForMs(elapsedMs), [elapsedMs]);
  const isFinished = elapsedMs >= TOTAL_DURATION_MS;
  const progressPct = Math.min(100, (elapsedMs / TOTAL_DURATION_MS) * 100);

  // 이미지 사전 프리로드 (장면 전환 시 끊김 방지)
  useEffect(() => {
    const urls = [IMG_STADIUM_BLACKOUT, IMG_CEREMONY_STAGE, IMG_CEREMONY_JERSEY, IMG_WALL_OF_HONOR];
    if (data.portraitUrl) urls.push(data.portraitUrl);
    urls.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, [data.portraitUrl]);

  // 시네마틱 전용 오케스트라·경기장 사운드 시작 및 정리
  useEffect(() => {
    const ctrl = new RetiredCeremonyAudioController();
    audioRef.current = ctrl;
    ctrl.start(muted);
    return () => {
      ctrl.stop();
      if (audioRef.current === ctrl) audioRef.current = null;
    };
    // runSeq가 바뀔 때(다시보기)만 사운드 재시작, mute 토글은 setLocalMuted로 처리
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runSeq]);

  useEffect(() => {
    audioRef.current?.setLocalMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioRef.current?.setPaused(paused);
  }, [paused]);

  // 타임라인 진행 루프 (requestAnimationFrame 기반 부드러운 60fps 진행)
  useEffect(() => {
    if (paused || isFinished) {
      lastTickRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (ts: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = ts;
      } else {
        const dt = Math.min(120, ts - lastTickRef.current);
        lastTickRef.current = ts;
        setElapsedMs((prev) => Math.min(TOTAL_DURATION_MS, prev + dt));
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [paused, isFinished, runSeq]);

  const handleReplay = useCallback(() => {
    setElapsedMs(0);
    setPaused(false);
    setRunSeq((n) => n + 1);
  }, []);

  const handleSkipToEnd = useCallback(() => {
    setElapsedMs(TOTAL_DURATION_MS);
    setPaused(false);
    // 모달이 닫히기 전까지는 일반 게임 BGM이 겹쳐 재생되지 않도록 suspend 유지
    audioRef.current?.stop({ resumeBgm: false });
  }, []);

  const handleJumpScene = useCallback((scene: SceneDef) => {
    setElapsedMs(scene.startMs);
    setPaused(false);
    audioRef.current?.seekToMs(scene.startMs);
  }, []);

  const handleApproveFinal = useCallback(() => {
    if (confirmedDone) return;
    setConfirmedDone(true);
    audioRef.current?.stop();
    onConfirm?.();
  }, [confirmedDone, onConfirm]);

  const handleCloseClean = useCallback(() => {
    audioRef.current?.stop();
    onClose();
  }, [onClose]);

  // 키보드 단축키: ESC(건너뛰기/닫기), Space(일시정지/재생)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!isFinished) {
          handleSkipToEnd();
        } else {
          handleCloseClean();
        }
      } else if (e.code === 'Space' && !isFinished) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFinished, handleSkipToEnd, handleCloseClean]);

  const { theme } = data;
  const displayName = /^[A-Za-z0-9.\-\s]+$/.test(data.playerName)
    ? data.playerName.toUpperCase()
    : data.playerName;
  const numStr = String(data.uniformNumber);

  const awardsBadges: { icon: 'trophy' | 'award'; label: string }[] = [];
  if (data.championshipCount > 0) {
    awardsBadges.push({ icon: 'trophy', label: `한국시리즈 우승 ${data.championshipCount}회` });
  }
  if (data.mvpCount > 0) {
    awardsBadges.push({ icon: 'award', label: `정규시즌 MVP ${data.mvpCount}회` });
  }
  if (data.ksMvpCount > 0) {
    awardsBadges.push({ icon: 'trophy', label: `KS MVP ${data.ksMvpCount}회` });
  }
  if (data.goldenGloveCount > 0) {
    awardsBadges.push({ icon: 'award', label: `골든글러브 ${data.goldenGloveCount}회` });
  }

  const content = (
    <div
      className="fixed inset-0 z-[110] bg-[#03050a] text-white flex flex-col items-center justify-center select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${data.clubName} No.${data.uniformNumber} ${data.playerName} 영구결번 헌정식`}
      data-testid="retired-number-cinematic"
    >
      {/* 외곽 은은한 구단 컬러 앰비언트 배경 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background: `radial-gradient(ellipse at 50% 45%, ${theme.glowRgba} 0%, rgba(5, 8, 16, 0.94) 62%, #020308 100%)`,
        }}
      />

      {/* 상단 방송 HUD 컨트롤 바 */}
      <div className="relative z-30 w-full max-w-[1440px] px-3 sm:px-6 pt-2.5 sm:pt-4 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black tracking-[0.18em] uppercase border"
            style={{
              borderColor: `${theme.gold}80`,
              backgroundColor: 'rgba(12, 16, 28, 0.78)',
              color: theme.goldLight,
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" />
            <span>0{currentScene.id} / 05</span>
            <span className="hidden sm:inline opacity-75">· {currentScene.label}</span>
          </span>
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-300 font-semibold truncate">
            <TeamLogo teamId={data.teamId} size="xs" bare />
            <span>
              {data.clubName} · {data.stadiumName}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isFinished && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-white/15 bg-black/55 hover:bg-white/10 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
              title={paused ? '재생 (Space)' : '일시정지 (Space)'}
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-white/15 bg-black/55 hover:bg-white/10 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            title={muted ? '소리 켜기' : '음소거'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-amber-300" />}
          </button>
          <button
            type="button"
            onClick={handleReplay}
            className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-black/55 hover:bg-white/10 text-slate-200 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">다시보기</span>
          </button>
          {!isFinished ? (
            <button
              type="button"
              data-no-click-sound="true"
              onClick={handleSkipToEnd}
              className="px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-amber-300/50 bg-amber-400/15 hover:bg-amber-400/25 text-amber-100 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>건너뛰기</span>
              <FastForward className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              data-no-click-sound="true"
              onClick={handleCloseClean}
              className="p-1.5 sm:px-3 sm:py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
              title="닫기"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">닫기</span>
            </button>
          )}
        </div>
      </div>

      {/* 중앙 16:9 와이드스크린 시네마틱 프레임 (PC 16:9 레터박스 · 모바일 반응형 최적화) */}
      <div className="relative z-20 w-full flex-1 flex items-center justify-center px-2 sm:px-6 min-h-0">
        <div
          key={runSeq}
          className="relative w-full max-w-[1280px] aspect-video max-h-[76vh] min-h-[360px] sm:min-h-0 rounded-xl sm:rounded-2xl overflow-hidden border border-amber-200/25 bg-[#050811] shadow-[0_32px_100px_rgba(0,0,0,0.92)]"
        >
          {/* 상·하 시네마 레터박스 얇은 골드 헤어라인 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px z-30"
            style={{ background: `linear-gradient(90deg, transparent, ${theme.gold}88, transparent)` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px z-30"
            style={{ background: `linear-gradient(90deg, transparent, ${theme.gold}88, transparent)` }}
          />

          {/* ──────────────── SCENE 01: 야간 경기장 암전 (0~3.2s) ──────────────── */}
          <div
            className={`absolute inset-0 transition-opacity duration-1000 ${
              currentScene.id === 1 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            <img
              src={IMG_STADIUM_BLACKOUT}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover rc-ken-burns-slow"
            />
            {/* 순차 암전 비네팅 */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/35 to-black/85 rc-floodlight-dim" />
            {/* 중앙 스포트라이트 점등 */}
            <div
              className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 w-[56%] h-[115%] rc-spotlight-ignite"
              style={{
                background: `linear-gradient(180deg, rgba(248, 231, 181, 0.36) 0%, ${theme.glowRgba} 46%, transparent 88%)`,
                clipPath: 'polygon(43% 0%, 57% 0%, 100% 100%, 0% 100%)',
                filter: 'blur(14px)',
              }}
            />
            <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-6 gap-3 sm:gap-4">
              <div
                className="rc-fade-up p-3 rounded-full border border-amber-200/35 bg-black/45 backdrop-blur-sm shadow-[0_0_50px_rgba(229,195,116,0.28)]"
                style={{ animationDelay: '0.55s' }}
              >
                <TeamLogo teamId={data.teamId} size="lg" bare />
              </div>
              <div
                className="rc-fade-up text-[10px] sm:text-xs font-black tracking-[0.34em] uppercase"
                style={{ animationDelay: '0.95s', color: theme.goldLight }}
              >
                OFFICIAL NUMBER RETIREMENT CEREMONY
              </div>
              <h2
                className="rc-fade-up text-xl sm:text-3xl md:text-4xl font-black tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]"
                style={{ animationDelay: '1.25s' }}
              >
                {data.clubName} 영구결번 헌정식
              </h2>
              <p
                className="rc-fade-up text-xs sm:text-sm text-slate-300 font-medium tracking-wide"
                style={{ animationDelay: '1.65s' }}
              >
                {data.stadiumName} · {data.retiredSeason} SEASON
              </p>
            </div>
          </div>

          {/* ──────────────── SCENE 02: 전설의 등장 & 헌정 무대 (3.2~7.4s) ──────────────── */}
          <div
            className={`absolute inset-0 transition-opacity duration-1000 ${
              currentScene.id === 2 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            <img
              src={IMG_CEREMONY_STAGE}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover rc-stage-zoom"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(ellipse at 50% 24%, rgba(248, 231, 181, 0.22) 0%, ${theme.glowRgba} 42%, rgba(4, 7, 15, 0.86) 82%)`,
              }}
            />
            {/* 구단 상징 초대형 등번호 워터마크 패턴 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center font-retired-legends font-black text-[14rem] sm:text-[22rem] leading-none opacity-[0.07] tracking-tight"
              style={{ color: theme.goldLight }}
            >
              {numStr}
            </div>
            {currentScene.id === 2 && (
              <div className="relative z-10 h-full flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-10 px-6 sm:px-14">
                {/* 선수 프로필 프레임 */}
                <div
                  className="rc-fade-up relative shrink-0"
                  style={{ animationDelay: '0.25s' }}
                >
                  <div
                    className="w-28 h-28 sm:w-44 sm:h-44 md:w-52 md:h-52 rounded-full p-[3px] shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
                    style={{
                      background: `linear-gradient(135deg, ${theme.goldLight}, ${theme.primary}, ${theme.gold})`,
                    }}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden bg-slate-950 flex items-center justify-center">
                      {data.portraitUrl ? (
                        <img
                          src={data.portraitUrl}
                          alt={data.playerName}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1">
                          <TeamLogo teamId={data.teamId} size="lg" bare />
                          <span className="font-retired-legends text-2xl sm:text-3xl text-amber-200">
                            #{numStr}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="absolute -bottom-2 -right-2">
                    <RetiredNumberIcon teamId={data.teamId} size="lg" />
                  </div>
                </div>

                {/* 선수 이름 · 등번호 · 활동 기간 */}
                <div className="text-center sm:text-left space-y-1.5 sm:space-y-3 max-w-lg">
                  <div
                    className="rc-fade-up inline-flex items-center gap-2 text-[10px] sm:text-xs font-black tracking-[0.26em] uppercase"
                    style={{ animationDelay: '0.45s', color: theme.goldLight }}
                  >
                    <span>A CLUB LEGEND TAKES THE STAGE</span>
                  </div>
                  <div
                    className="rc-fade-up flex items-baseline justify-center sm:justify-start gap-3"
                    style={{ animationDelay: '0.7s' }}
                  >
                    <span className="font-retired-legends text-4xl sm:text-6xl md:text-7xl font-black rc-metallic-gold-text leading-none">
                      No.{numStr}
                    </span>
                    <h2 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)]">
                      {data.playerName}
                    </h2>
                  </div>
                  <div
                    className="rc-fade-up flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm font-bold text-slate-200"
                    style={{ animationDelay: '1.05s' }}
                  >
                    <span
                      className="px-2.5 py-0.5 rounded border text-white"
                      style={{ backgroundColor: `${theme.primary}cc`, borderColor: `${theme.gold}88` }}
                    >
                      {data.clubName}
                    </span>
                    <span className="text-amber-200">{data.position}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono-stats text-slate-200">{data.activePeriodLabel}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-amber-100/90">{data.clubTenureLabel}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ──────────────── SCENE 03: 위대한 커리어 (7.4~12.8s) ──────────────── */}
          <div
            className={`absolute inset-0 transition-opacity duration-1000 ${
              currentScene.id === 3 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            <img
              src={IMG_CEREMONY_STAGE}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-105 opacity-45"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, rgba(4, 7, 15, 0.94) 0%, ${theme.primary}44 50%, rgba(4, 7, 15, 0.96) 100%)`,
              }}
            />
            {currentScene.id === 3 && (
              <div className="relative z-10 h-full flex flex-col justify-center px-5 sm:px-12 md:px-16 py-4 gap-3 sm:gap-5">
                {/* 헤더 */}
                <div className="rc-fade-up flex items-center justify-between gap-3 border-b border-amber-200/25 pb-2.5 sm:pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamLogo teamId={data.teamId} size="sm" bare />
                    <div className="min-w-0">
                      <div
                        className="text-[10px] sm:text-[11px] font-black tracking-[0.26em] uppercase"
                        style={{ color: theme.goldLight }}
                      >
                        GREATEST CAREER ARCHIVE
                      </div>
                      <div className="text-base sm:text-2xl font-black text-white truncate">
                        <span className="font-retired-legends text-amber-300 mr-2">#{numStr}</span>
                        {data.playerName}
                        <span className="text-xs sm:text-sm font-semibold text-slate-300 ml-2">
                          ({data.position} · {data.activePeriodLabel})
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="hidden sm:block text-right shrink-0">
                    <div className="text-[10px] tracking-[0.2em] text-slate-400 uppercase">CLUB TENURE</div>
                    <div className="text-sm font-black text-amber-200">{data.clubTenureLabel}</div>
                  </div>
                </div>

                {/* 누적 성적 그리드 (실제 게임 기록 연동 · 순차 등장) */}
                {data.careerStats.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3">
                    {data.careerStats.map((st, idx) => (
                      <div
                        key={st.label}
                        className="rc-fade-up rounded-xl border border-amber-200/25 bg-black/45 backdrop-blur-sm px-2.5 py-2 sm:py-3.5 text-center shadow-[0_12px_30px_rgba(0,0,0,0.45)]"
                        style={{ animationDelay: `${0.35 + idx * 0.22}s` }}
                      >
                        <div className="text-[10px] sm:text-[11px] font-bold text-slate-400 tracking-wide">
                          {st.label}
                        </div>
                        <div
                          className="mt-1 font-mono-stats text-lg sm:text-2xl md:text-3xl font-black tracking-tight"
                          style={{ color: theme.goldLight }}
                        >
                          {st.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 우승 · 수상 · 커리어 요약 */}
                <div
                  className="rc-fade-up space-y-2 sm:space-y-2.5"
                  style={{ animationDelay: `${data.careerStats.length > 0 ? 1.55 : 0.45}s` }}
                >
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold border"
                      style={{
                        borderColor: `${theme.gold}66`,
                        backgroundColor: `${theme.primary}55`,
                        color: '#fff',
                      }}
                    >
                      <Shield className="w-3 h-3 text-amber-300" />
                      <span>{data.clubTenureLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold border border-white/15 bg-white/5 text-slate-200">
                      <span>활동 기간 {data.activePeriodLabel}</span>
                    </span>
                    {awardsBadges.map((b) => (
                      <span
                        key={b.label}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold border border-amber-300/45 bg-amber-400/15 text-amber-200"
                      >
                        {b.icon === 'trophy' ? (
                          <Trophy className="w-3 h-3 text-amber-300" />
                        ) : (
                          <Award className="w-3 h-3 text-amber-300" />
                        )}
                        <span>{b.label}</span>
                      </span>
                    ))}
                  </div>
                  <p className="rounded-xl border border-amber-200/20 bg-black/50 px-3.5 py-2.5 text-[11px] sm:text-sm text-amber-50/90 leading-relaxed line-clamp-2 sm:line-clamp-3">
                    {data.careerSummary}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* ──────────────── SCENE 04: 영구결번 유니폼 공개 (12.8~17.6s) ──────────────── */}
          <div
            className={`absolute inset-0 transition-opacity duration-1000 ${
              currentScene.id === 4 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            <img
              src={IMG_CEREMONY_STAGE}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover rc-stage-zoom"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(ellipse at 50% 42%, ${theme.glowRgba} 0%, rgba(5, 8, 18, 0.72) 55%, rgba(2, 4, 10, 0.94) 100%)`,
              }}
            />
            {/* 은은한 황금빛 상승 파티클 */}
            {currentScene.id === 4 && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {GOLD_MOTES.map((m) => (
                  <span
                    key={m.id}
                    className="rc-gold-mote"
                    style={{
                      left: `${m.left}%`,
                      bottom: `${m.bottom}%`,
                      width: `${m.size}px`,
                      height: `${m.size}px`,
                      animationDelay: `${m.delay}s`,
                      animationDuration: `${m.duration}s`,
                      ['--rc-drift' as string]: `${m.drift}px`,
                    }}
                  />
                ))}
              </div>
            )}

            {currentScene.id === 4 && (
              <div className="relative z-10 h-full flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-10 px-6 sm:px-14">
                {/* 기념 유니폼 상승 + 금속 질감 등번호 */}
                <div className="rc-jersey-rise relative w-40 h-44 sm:w-64 sm:h-72 md:w-72 md:h-80 shrink-0 flex items-center justify-center">
                  {/* 유니폼 뒤 구단 컬러 + 샴페인 골드 후광 */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-4 rounded-full blur-2xl opacity-75"
                    style={{
                      background: `radial-gradient(circle, ${theme.gold}55 0%, ${theme.primary}55 48%, transparent 78%)`,
                    }}
                  />
                  <img
                    src={IMG_CEREMONY_JERSEY}
                    alt={`${data.clubName} No.${numStr} 기념 유니폼`}
                    draggable={false}
                    className="relative z-10 w-full h-full object-contain drop-shadow-[0_22px_40px_rgba(0,0,0,0.88)]"
                  />
                  {/* 선수명 (유니폼 상단 중앙) */}
                  <div
                    className="pointer-events-none absolute z-20 inset-x-0 top-[20%] flex justify-center"
                    aria-hidden="true"
                  >
                    <span
                      className="font-retired-legends font-black tracking-[0.14em] text-sm sm:text-xl md:text-2xl rc-metallic-gold-text"
                    >
                      {displayName}
                    </span>
                  </div>
                  {/* 입체 황금 금속 등번호 (유니폼 중앙) */}
                  <div
                    className="pointer-events-none absolute z-20 inset-x-0 top-[31%] flex justify-center"
                    aria-hidden="true"
                  >
                    <span
                      className={`font-retired-legends font-black leading-none rc-metallic-gold-text ${
                        numStr.length >= 3
                          ? 'text-5xl sm:text-7xl'
                          : 'text-6xl sm:text-8xl md:text-[6.2rem]'
                      }`}
                    >
                      {numStr}
                    </span>
                  </div>
                </div>

                {/* 순차 헌정 문구 */}
                <div className="text-center sm:text-left space-y-1.5 sm:space-y-3 max-w-md">
                  <div
                    className="rc-fade-up text-lg sm:text-3xl md:text-4xl font-retired-legends font-black tracking-[0.16em] rc-metallic-gold-text"
                    style={{ animationDelay: '0.45s' }}
                  >
                    NUMBER RETIRED
                  </div>
                  <div
                    className="rc-fade-up text-xs sm:text-base md:text-lg font-extrabold tracking-[0.3em] uppercase text-amber-100/90"
                    style={{ animationDelay: '1.15s' }}
                  >
                    FOREVER A LEGEND
                  </div>
                  <div
                    className="rc-fade-up h-px w-28 mx-auto sm:mx-0"
                    style={{
                      animationDelay: '1.45s',
                      background: `linear-gradient(90deg, ${theme.gold}, ${theme.primary}, transparent)`,
                    }}
                  />
                  <p
                    className="rc-fade-up text-xs sm:text-base md:text-lg font-semibold text-white/95 leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]"
                    style={{ animationDelay: '1.85s' }}
                  >
                    &ldquo;당신의 번호는 우리의 역사로 남습니다.&rdquo;
                  </p>
                  <div
                    className="rc-fade-up text-[11px] sm:text-xs font-bold text-slate-300"
                    style={{ animationDelay: '2.2s' }}
                  >
                    {data.clubName} · No.{numStr} {data.playerName}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ──────────────── SCENE 05: 영원한 전설 — 영구결번 기념 벽 (17.6~21.5s) ──────────────── */}
          <div
            className={`absolute inset-0 overflow-hidden transition-opacity duration-1000 ${
              currentScene.id === 5 ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
            }`}
          >
            {/* 배경 벽면 + 모든 명판(좌·우 8칸 & 중앙 대형 명판)을 동일 카메라 레이어에 묶어 줌아웃 중에도 프레임 이탈 방지 */}
            <div className={`absolute inset-0 ${currentScene.id === 5 ? 'rc-wall-zoom' : ''}`}>
              <img
                src={IMG_WALL_OF_HONOR}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-fill"
              />
              {/* 상·하단 드라마틱 암영 + 중앙 스포트라이트 집중 */}
              <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/75" />
              <div
                className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-[38%] h-[82%] rc-spotlight-ignite"
                style={{
                  background: `radial-gradient(ellipse at 50% 45%, rgba(248, 231, 181, 0.36) 0%, ${theme.glowRgba} 44%, transparent 76%)`,
                  filter: 'blur(12px)',
                }}
              />

              {currentScene.id === 5 && (() => {
                const visiblePlaques = data.existingRetiredPlaques.slice(-8);
                const assignedSlots = pickBalancedSideSlots(visiblePlaques.length);
                return (
                  <>
                    {/* 기존 구단 영구결번 좌·우 8개 사이드 명판 (금테 프레임 1:1 정렬) */}
                    {visiblePlaques.map((plaque, idx) => {
                      const slot = assignedSlots[idx];
                      if (!slot) return null;
                      const sideNumStr = String(plaque.number);
                      return (
                        <div
                          key={`${plaque.number}-${idx}`}
                          className="rc-fade-up absolute z-10 flex flex-col items-center justify-center text-center px-1"
                          style={{
                            left: slot.left,
                            width: slot.width,
                            top: slot.top,
                            height: slot.height,
                            animationDelay: `${0.15 + idx * 0.08}s`,
                          }}
                        >
                          <span
                            className={`font-retired-legends font-black leading-none text-amber-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.88)] ${
                              sideNumStr.length >= 3
                                ? 'text-xs sm:text-lg md:text-2xl'
                                : 'text-sm sm:text-xl md:text-[26px]'
                            }`}
                          >
                            {sideNumStr}
                          </span>
                          <span className="mt-1 sm:mt-1.5 text-[7px] sm:text-[10px] md:text-[11px] font-bold text-slate-100/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate max-w-full leading-tight">
                            {plaque.playerName}
                          </span>
                        </div>
                      );
                    })}

                    {/* 중앙 대형 명판: 신규 영구결번 등록 연출 (팔각 금테 내부 1:1 정렬) */}
                    <div
                      className="rc-plaque-seal absolute z-20 flex flex-col items-center justify-center text-center"
                      style={{
                        left: CENTER_PLAQUE_SLOT.left,
                        width: CENTER_PLAQUE_SLOT.width,
                        top: CENTER_PLAQUE_SLOT.top,
                        height: CENTER_PLAQUE_SLOT.height,
                        animationDelay: '0.45s',
                      }}
                    >
                      <div
                        className="w-full h-full flex flex-col items-center justify-center gap-0.5 sm:gap-1 px-2"
                        style={{
                          clipPath:
                            'polygon(5.5% 0%, 94.5% 0%, 100% 7.5%, 100% 92.5%, 94.5% 100%, 5.5% 100%, 0% 92.5%, 0% 7.5%)',
                          background: `radial-gradient(circle at 50% 45%, ${theme.primary}66 0%, rgba(10, 15, 28, 0.52) 72%)`,
                          boxShadow: `inset 0 0 28px ${theme.gold}44`,
                        }}
                      >
                        <span className="text-[7px] sm:text-[9px] font-black tracking-[0.22em] text-amber-200/90 uppercase">
                          RETIRED · {data.retiredSeason}
                        </span>
                        <span
                          className={`font-retired-legends font-black leading-none rc-metallic-gold-text ${
                            numStr.length >= 3
                              ? 'text-2xl sm:text-5xl'
                              : 'text-3xl sm:text-6xl md:text-7xl'
                          }`}
                        >
                          {numStr}
                        </span>
                        <span className="text-[10px] sm:text-sm md:text-base font-black text-white tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate max-w-[92%]">
                          {data.playerName}
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            {currentScene.id === 5 && (
              <>
                {/* 상단 구단 로고 + 헌액 헤더 */}
                <div className="rc-fade-up absolute top-3 sm:top-5 inset-x-0 z-20 flex flex-col items-center text-center px-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/60 border border-amber-200/35 backdrop-blur-sm">
                    <TeamLogo teamId={data.teamId} size="xs" bare />
                    <span className="text-[10px] sm:text-xs font-black tracking-[0.22em] text-amber-200 uppercase">
                      {data.clubName} WALL OF HONOR
                    </span>
                  </div>
                </div>

                {/* 하단 클로징 락업 */}
                <div
                  className="rc-fade-up absolute bottom-3 sm:bottom-5 inset-x-0 z-20 flex flex-col items-center text-center px-4 gap-1"
                  style={{ animationDelay: '1.0s' }}
                >
                  <div className="flex items-center gap-2 text-xs sm:text-base font-black text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                    <RetiredNumberIcon teamId={data.teamId} size="sm" />
                    <span>
                      {data.clubName} No.{numStr} {data.playerName} · FOREVER A LEGEND
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 하단 타임라인 진행 바 + 챕터 선택 + 최종 승인/복귀 액션 바 */}
      <div className="relative z-30 w-full max-w-[1280px] px-3 sm:px-6 pt-2.5 pb-3 sm:pb-5 space-y-2.5">
        {/* 진행 바 */}
        <div className="space-y-1.5">
          <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full transition-[width] duration-100 ease-linear"
              style={{
                width: `${progressPct}%`,
                background: `linear-gradient(90deg, ${theme.primary}, ${theme.gold}, ${theme.goldLight})`,
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
            {SCENES.map((sc) => {
              const active = currentScene.id === sc.id;
              const passed = elapsedMs >= sc.endMs;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleJumpScene(sc)}
                  className={`flex-1 py-0.5 rounded text-center truncate transition-colors cursor-pointer ${
                    active
                      ? 'text-amber-200 font-black bg-white/10'
                      : passed
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <span className="font-mono-stats mr-1">0{sc.id}</span>
                  <span className="hidden sm:inline">{sc.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 액션 버튼 영역 */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {mode === 'confirm' ? (
            <>
              <button
                type="button"
                onClick={handleReplay}
                className="px-3.5 py-2 rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>헌정식 다시보기</span>
              </button>
              <button
                type="button"
                data-testid="retired-ceremony-confirm-btn"
                disabled={confirmedDone}
                onClick={handleApproveFinal}
                className="px-5 py-2 rounded-lg text-slate-950 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 shadow-[0_10px_30px_rgba(229,195,116,0.35)] cursor-pointer transition-transform hover:scale-[1.02] disabled:opacity-60"
                style={{
                  background: `linear-gradient(135deg, ${theme.goldLight}, ${theme.gold})`,
                }}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>영구결번 최종 확정 · 세이브 백업</span>
              </button>
              <button
                type="button"
                onClick={handleCloseClean}
                className="px-3.5 py-2 rounded-lg border border-white/15 bg-black/50 hover:bg-white/10 text-slate-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                취소
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleReplay}
                className="px-4 py-2 rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>다시보기</span>
              </button>
              <button
                type="button"
                data-testid="retired-ceremony-finish-btn"
                onClick={handleCloseClean}
                className="px-5 py-2 rounded-lg text-slate-950 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 shadow-[0_10px_30px_rgba(229,195,116,0.35)] cursor-pointer transition-transform hover:scale-[1.02]"
                style={{
                  background: `linear-gradient(135deg, ${theme.goldLight}, ${theme.gold})`,
                }}
              >
                <Shield className="w-4 h-4" />
                <span>명예의 전당으로 돌아가기</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
