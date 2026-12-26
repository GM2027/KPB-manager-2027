import { useUiMotionReduced } from '../utils/uiMotion';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, PowerOff, SkipForward } from 'lucide-react';
import {
  DRAFT_FIRST_OVERALL_DURATION_MS,
  DRAFT_OPENING_DURATION_MS,
  DRAFT_ROUND_ONE_DURATION_MS,
  DraftAmateurStat,
  DraftPickCinematicData,
} from '../engine/draftCinematicEngine';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';

/**
 * DRAFT NIGHT CINEMATIC — 신인 드래프트 생중계형 연출 (표시 전용)
 * - DraftOpeningCinematic: 드래프트 개막 (메인 무대 · 4초)
 * - DraftPickCinematic: 1라운드 지명 (전체 1순위 골드 7초 / 일반 5초)
 *   └ DraftPlayerReveal (선수 프로필·인적 정보) + DraftScoutingOverlay (OVR/POT·아마추어 기록)
 * 실제 지명은 시네마틱 실행 전에 이미 확정되어 있으며, 건너뛰기·종료는 시각 효과만 생략한다.
 */

const GOLD = '#D4AF37';
const GOLD_RGB = '212, 175, 55';

const usePrefersReducedMotion = useUiMotionReduced;

function useIsCompactScreen(): boolean {
  const [compact, setCompact] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  useEffect(() => {
    const on = () => setCompact(window.innerWidth < 640);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return compact;
}

/** 장면 경계(ms) 기반 타임라인 — 종료 시 onDone 1회 호출, 언마운트 시 타이머 정리 */
function useSceneTimeline(boundaries: number[], totalMs: number, onDone: () => void): number {
  const [scene, setScene] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const timers = boundaries.map((ms, i) => window.setTimeout(() => setScene(i + 1), ms));
    const end = window.setTimeout(() => doneRef.current(), totalMs);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(end);
    };
    // 데이터 단위로 1회만 실행 (부모 재렌더링으로 타임라인이 재시작되지 않도록)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return scene;
}

function useCountUp(target: number | undefined, decimals: number, active: boolean, reduced: boolean): number | undefined {
  const [value, setValue] = useState<number | undefined>(target === undefined ? undefined : reduced ? target : 0);
  useEffect(() => {
    if (target === undefined) return;
    if (!active) {
      setValue(reduced ? target : 0);
      return;
    }
    if (reduced) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 850;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Number((target * eased).toFixed(decimals)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, decimals, active, reduced]);
  return value;
}

function formatStatValue(stat: DraftAmateurStat, v: number | undefined): string {
  if (v === undefined || stat.numeric === undefined) return stat.display;
  const d = stat.decimals ?? 0;
  let s = v.toFixed(d);
  if (stat.leadingDotFormat && v < 1) s = s.replace(/^0/, '');
  return stat.suffix ? `${s}${stat.suffix}` : s;
}

const StatCell: React.FC<{ stat: DraftAmateurStat; active: boolean; reduced: boolean; accent: string }> = ({
  stat,
  active,
  reduced,
  accent,
}) => {
  const v = useCountUp(stat.numeric, stat.decimals ?? 0, active, reduced);
  return (
    <div className="rounded-lg bg-black/45 border border-white/12 px-2 py-1.5 sm:py-2 text-center">
      <div className="text-[9px] sm:text-[10px] font-bold tracking-wider text-white/60">{stat.label}</div>
      <div className="text-sm sm:text-lg font-black font-mono-stats leading-tight" style={{ color: accent }}>
        {formatStatValue(stat, v)}
      </div>
    </div>
  );
};

const RatingCell: React.FC<{ label: string; text: string; value?: number; active: boolean; reduced: boolean; accent: string }> = ({
  label,
  text,
  value,
  active,
  reduced,
  accent,
}) => {
  const v = useCountUp(value, 0, active, reduced);
  return (
    <div className="flex-1 rounded-xl bg-black/50 border px-3 py-2 text-center" style={{ borderColor: `color-mix(in srgb, ${accent} 40%, transparent)` }}>
      <div className="text-[10px] font-extrabold tracking-[0.2em] text-white/60">{label}</div>
      <div className="text-2xl sm:text-4xl font-black font-mono-stats leading-none mt-1" style={{ color: accent }}>
        {value === undefined ? text : v}
      </div>
    </div>
  );
};

/** 배경 무대 (이미지 로딩 실패 시 기본 그라데이션 배경) */
const StageBackground: React.FC<{ url: string; fallback: string; reduced: boolean; zoom?: boolean }> = ({
  url,
  fallback,
  reduced,
  zoom = true,
}) => {
  const [failed, setFailed] = useState(false);
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: fallback }} aria-hidden="true">
      {!failed && (
        <img
          src={url}
          alt=""
          draggable={false}
          onError={() => setFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover ${zoom && !reduced ? 'dc-camera-zoom' : ''}`}
        />
      )}
    </div>
  );
};

const GoldParticles: React.FC<{ count: number }> = ({ count }) => {
  const dots = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37 + 11) % 100}%`,
        delay: `${((i * 0.41) % 3).toFixed(2)}s`,
        dur: `${(3.2 + ((i * 0.73) % 2.4)).toFixed(2)}s`,
        size: 2 + (i % 3),
      })),
    [count]
  );
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {dots.map((d, i) => (
        <span
          key={i}
          className="dc-particle absolute bottom-[-8px] rounded-full"
          style={{
            left: d.left,
            width: d.size,
            height: d.size,
            background: GOLD,
            boxShadow: `0 0 6px rgba(${GOLD_RGB},0.9)`,
            animationDelay: d.delay,
            animationDuration: d.dur,
          }}
        />
      ))}
    </div>
  );
};

const CinematicControls: React.FC<{
  onSkip: () => void;
  onSkipAll?: () => void;
  onDisable?: () => void;
  remaining?: number;
}> = ({ onSkip, onSkipAll, onDisable, remaining = 0 }) => (
  <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30 flex items-center gap-1.5">
    {onDisable && (
      <button
        type="button"
        onClick={onDisable}
        className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-black/55 border border-white/20 text-[11px] font-bold text-white/80 hover:text-white hover:bg-black/70"
        title="1라운드 지명 연출을 끕니다 (드래프트 보드에서 다시 켤 수 있음)"
      >
        <PowerOff className="w-3.5 h-3.5" /> 연출 끄기
      </button>
    )}
    {onSkipAll && remaining > 0 && (
      <button
        type="button"
        onClick={onSkipAll}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-black/55 border border-white/20 text-[11px] font-bold text-white/80 hover:text-white hover:bg-black/70"
      >
        <FastForward className="w-3.5 h-3.5" /> 모두 건너뛰기 ({remaining + 1})
      </button>
    )}
    <button
      type="button"
      onClick={onSkip}
      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/90 text-slate-900 text-[11px] font-black hover:bg-white"
    >
      <SkipForward className="w-3.5 h-3.5" /> 건너뛰기
    </button>
  </div>
);

function useEscapeToSkip(onSkip: () => void) {
  const ref = useRef(onSkip);
  ref.current = onSkip;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ref.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

// ---------------------------------------------------------------------------
// 드래프트 개막 (약 4초)
// ---------------------------------------------------------------------------
export const DraftOpeningCinematic: React.FC<{
  season: number;
  backgroundUrl: string;
  isExpansionMode?: boolean;
  teamCount: number;
  onDone: () => void;
}> = ({ season, backgroundUrl, isExpansionMode, teamCount, onDone }) => {
  const reduced = usePrefersReducedMotion();
  const scene = useSceneTimeline([1000, 2500, 3550], DRAFT_OPENING_DURATION_MS, onDone);
  useEscapeToSkip(onDone);
  return (
    <div className="fixed inset-0 z-[95] bg-black text-white select-none" role="dialog" aria-label={`${season} KBO 신인 드래프트 개막`}>
      <div className="absolute inset-0 dc-fade-in">
        <StageBackground url={backgroundUrl} fallback="radial-gradient(ellipse at 50% 30%, #1d3a8a, #050914 70%)" reduced={reduced} />
        {/* 무대 조명에 맞춘 은은한 빛 */}
        <div className="absolute inset-0 dc-glow-pulse" style={{ background: 'radial-gradient(ellipse at 50% 18%, rgba(120,170,255,0.22), transparent 55%)' }} />
        <div className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
      </div>
      <CinematicControls onSkip={onDone} />
      {/* 배경의 KBO ROOKIE DRAFT LED·연단을 가리지 않도록 하단 1/3 영역에 타이포 배치 */}
      <div className="absolute inset-x-0 bottom-[7%] sm:bottom-[6%] px-4 flex flex-col items-center text-center">
        {scene >= 1 && (
          <div className="dc-type-reveal">
            <div className="text-[11px] sm:text-sm font-extrabold tracking-[0.45em] text-sky-200/90">
              {isExpansionMode ? `${teamCount}구단 체제 · 제11구단 창단 특별 지명 포함` : `${teamCount}개 구단 참가`}
            </div>
            <div className="mt-1 text-2xl sm:text-5xl font-black tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]">
              {season} KBO 신인 드래프트
            </div>
          </div>
        )}
        {scene >= 2 && (
          <div className="mt-3 sm:mt-4 dc-type-expand">
            <div className="inline-flex items-center gap-3">
              <span className="h-px w-10 sm:w-20" style={{ background: `linear-gradient(90deg, transparent, ${GOLD})` }} />
              <span className="text-3xl sm:text-6xl font-black italic tracking-tight" style={{ color: GOLD, textShadow: '0 6px 30px rgba(0,0,0,0.7)' }}>
                FIRST ROUND
              </span>
              <span className="h-px w-10 sm:w-20" style={{ background: `linear-gradient(90deg, ${GOLD}, transparent)` }} />
            </div>
            <div className="mt-1 text-xs sm:text-base font-bold text-white/85">1라운드 지명을 시작합니다</div>
          </div>
        )}
      </div>
      {!reduced && scene >= 3 && <div className="absolute inset-0 dc-broadcast-wipe pointer-events-none" />}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 선수 공개 (프로필 이미지 + 인적 정보)
// ---------------------------------------------------------------------------
export const DraftPlayerReveal: React.FC<{
  data: DraftPickCinematicData;
  accent: string;
  haloRgb: string;
  reduced: boolean;
}> = ({ data, accent, haloRgb, reduced }) => {
  const p = data.player;
  const posLabel = p.isTwoWay && p.twoWaySecondaryPosition ? `${p.position} / ${p.twoWaySecondaryPosition} · 투타겸업` : p.position;
  return (
    <div className="flex flex-col sm:flex-row items-center sm:items-end gap-3 sm:gap-7">
      <div className={`relative shrink-0 ${reduced ? '' : 'dc-player-slide'}`}>
        <div
          aria-hidden="true"
          className="absolute -inset-10 sm:-inset-14 rounded-full dc-glow-pulse"
          style={{ background: `radial-gradient(circle, rgba(${haloRgb},0.55), rgba(${haloRgb},0.12) 45%, transparent 70%)` }}
        />
        <div className="relative scale-[1.05] sm:scale-[1.55] origin-bottom sm:mb-6 sm:mx-6">
          {data.playerRecord ? (
            <PlayerPortrait player={data.playerRecord} season={data.season} size="lg" showSourceTag={false} />
          ) : (
            <div className="w-24 h-[120px] rounded-lg bg-black/50 border border-white/20 flex items-center justify-center text-4xl font-black" style={{ color: accent }}>
              {p.name.slice(0, 1)}
            </div>
          )}
        </div>
      </div>
      <div className="min-w-0 text-center sm:text-left dc-type-reveal">
        <div className="text-[10px] sm:text-xs font-extrabold tracking-[0.35em]" style={{ color: accent }}>
          {data.isFirstOverall ? 'FIRST OVERALL PICK' : `ROUND ${String(Math.max(1, data.round)).padStart(2, '0')} SELECTION`}
        </div>
        <h2 className="text-4xl sm:text-7xl font-black tracking-tight leading-none mt-1 drop-shadow-[0_6px_24px_rgba(0,0,0,0.75)]">{p.name}</h2>
        <div className="mt-2 sm:mt-3 flex flex-wrap justify-center sm:justify-start gap-1.5 text-[11px] sm:text-sm font-bold">
          {p.school && <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15">{p.school}</span>}
          {p.age > 0 && <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15">{p.age}세</span>}
          <span className="px-2 py-0.5 rounded border" style={{ borderColor: `color-mix(in srgb, ${accent} 55%, transparent)`, color: accent, background: 'rgba(0,0,0,0.5)' }}>
            {posLabel}
          </span>
          {p.handedness && <span className="px-2 py-0.5 rounded bg-black/50 border border-white/15">{p.handedness}</span>}
          {p.originLabel && <span className="px-2 py-0.5 rounded bg-black/40 border border-white/10 text-white/70">{p.originLabel}</span>}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 스카우팅 리포트 (공개 가능한 OVR/POT + 아마추어 주요 기록)
// ---------------------------------------------------------------------------
export const DraftScoutingOverlay: React.FC<{
  data: DraftPickCinematicData;
  accent: string;
  active: boolean;
  reduced: boolean;
  compact: boolean;
}> = ({ data, accent, active, reduced, compact }) => {
  const stats = compact ? data.stats.slice(0, 4) : data.stats;
  return (
    <div className="dc-panel-rise w-full max-w-xl">
      <div className="flex gap-2">
        <RatingCell label="OVR" text={data.ratings.ovrLabel} value={data.ratings.ovr} active={active} reduced={reduced} accent={accent} />
        <RatingCell label="POT" text={data.ratings.potLabel} value={data.ratings.pot} active={active} reduced={reduced} accent={accent} />
        {data.scoutGrade && (
          <div className="rounded-xl bg-black/50 border border-white/15 px-3 py-2 text-center">
            <div className="text-[10px] font-extrabold tracking-[0.2em] text-white/60">GRADE</div>
            <div className="text-2xl sm:text-4xl font-black leading-none mt-1 text-white">{data.scoutGrade}</div>
          </div>
        )}
      </div>
      {data.ratings.fogged && (
        <div className="mt-1 text-[10px] text-white/55">정밀 스카우팅 전 · 추정 범위로 표시</div>
      )}
      {stats.length > 0 && (
        <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(stats.length, compact ? 4 : 6)}, minmax(0, 1fr))` }}>
          {stats.map((st) => (
            <StatCell key={st.key} stat={st} active={active} reduced={reduced} accent={accent} />
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 1라운드 지명 시네마틱 (전체 1순위 골드 7초 / 일반 5초)
// ---------------------------------------------------------------------------
export const DraftPickCinematic: React.FC<{
  data: DraftPickCinematicData;
  remainingInQueue: number;
  onDone: () => void;
  onSkipAll: () => void;
  onDisable: () => void;
}> = ({ data, remainingInQueue, onDone, onSkipAll, onDisable }) => {
  const reduced = usePrefersReducedMotion();
  const compact = useIsCompactScreen();
  const gold = data.isFirstOverall;
  const total = gold ? DRAFT_FIRST_OVERALL_DURATION_MS : DRAFT_ROUND_ONE_DURATION_MS;
  // 장면: 0 타이틀 → 1 구단 공개 → 2 선수 공개 → 3 스카우팅 리포트·지명 완료
  const boundaries = gold ? [1500, 3000, 5000] : [1000, 2000, 3500];
  const scene = useSceneTimeline(boundaries, total, onDone);
  useEscapeToSkip(onDone);

  const t = data.theme;
  // 어두운 무대 배경에서도 읽히도록 구단 컬러를 밝게 혼합 (남색·진한 구단 컬러 가독성 확보)
  const accent = gold ? GOLD : `color-mix(in srgb, rgb(${t.lightARgb}) 55%, #ffffff)`;
  const haloRgb = gold ? GOLD_RGB : t.lightARgb;
  const roundLabel = data.isPriorityPick ? `PRIORITY ${String(data.pickInRound).padStart(2, '0')}` : `ROUND ${String(Math.max(1, data.round)).padStart(2, '0')}`;
  const pickLabel = `PICK ${String(data.overallPick).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-[95] bg-black text-white select-none overflow-hidden"
      role="dialog"
      aria-label={`${data.season} KBO 신인 드래프트 ${data.overallPick}순위 ${data.teamName} ${data.player.name}`}
      style={{ ['--dc-team-a' as string]: `rgb(${t.lightARgb})`, ['--dc-team-b' as string]: `rgb(${t.lightBRgb})` }}
    >
      <div className="absolute inset-0 dc-fade-in">
        <StageBackground
          url={data.backgroundUrl}
          fallback={gold ? 'radial-gradient(ellipse at 50% 30%, #6b4f10, #0a0805 70%)' : 'radial-gradient(ellipse at 50% 30%, #12306e, #04070f 70%)'}
          reduced={reduced}
        />
        {/* 구단 컬러 조명 오버레이 (배경 이미지는 공용 · 색상만 동적으로) */}
        {!gold && (
          <div
            className="absolute inset-0 mix-blend-screen"
            style={{
              background: `radial-gradient(ellipse at 18% 20%, rgba(${t.lightARgb},0.38), transparent 52%), radial-gradient(ellipse at 82% 20%, rgba(${t.lightBRgb},0.30), transparent 52%)`,
            }}
          />
        )}
        {gold && <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 35%, rgba(${GOLD_RGB},0.18), transparent 60%)` }} />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/30" />
        {!reduced && <div className="absolute inset-0 dc-light-sweep pointer-events-none" style={{ ['--dc-sweep' as string]: gold ? `rgba(${GOLD_RGB},0.35)` : 'rgba(255,255,255,0.22)' }} />}
        {gold && !reduced && <GoldParticles count={compact ? 12 : 26} />}
      </div>

      <CinematicControls onSkip={onDone} onSkipAll={onSkipAll} onDisable={onDisable} remaining={remainingInQueue} />

      {/* 상단 방송 헤더: 시즌 · KBO ROOKIE DRAFT · 라운드 · 전체 순번 · 구단 로고 */}
      {scene >= 2 && (
        <div className="absolute top-3 left-3 sm:top-4 sm:left-5 z-20 flex items-center gap-2 sm:gap-3 dc-type-reveal">
          <div className="p-1 rounded-lg bg-black/55 border" style={{ borderColor: `rgba(${haloRgb},0.55)` }}>
            <TeamLogo teamId={data.teamId} size="sm" />
          </div>
          <div className="leading-tight">
            <div className="text-[10px] sm:text-xs font-extrabold tracking-[0.3em] text-white/70">{data.season} KBO ROOKIE DRAFT</div>
            <div className="text-xs sm:text-sm font-black" style={{ color: accent }}>
              {roundLabel} · {pickLabel} <span className="text-white/70 font-bold">· 전체 {data.overallPick}순위</span>
            </div>
          </div>
        </div>
      )}

      {/* SCENE 01 — 타이틀 */}
      {scene === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <div className="dc-type-expand">
            <div className="text-[11px] sm:text-sm font-extrabold tracking-[0.5em] text-white/75">{data.season} KBO ROOKIE DRAFT</div>
            <div
              className="text-4xl sm:text-7xl font-black italic tracking-tight mt-2"
              style={{ color: gold ? GOLD : '#FFFFFF', textShadow: gold ? `0 0 40px rgba(${GOLD_RGB},0.55)` : `0 0 36px rgba(${t.lightARgb},0.6)` }}
            >
              {gold ? 'FIRST OVERALL PICK' : 'THE PICK IS IN'}
            </div>
            <div className="mt-2 text-sm sm:text-xl font-black" style={{ color: accent }}>
              {gold ? '전체 1순위' : `${data.isPriorityPick ? '창단 특별 우선 지명' : '1라운드'} · 전체 ${data.overallPick}순위`}
            </div>
          </div>
        </div>
      )}

      {/* SCENE 02 — 구단 공개 */}
      {scene === 1 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <div className={`relative ${reduced ? '' : 'dc-logo-reveal'}`}>
            <div
              aria-hidden="true"
              className="absolute -inset-12 rounded-full dc-glow-pulse"
              style={{ background: `radial-gradient(circle, rgba(${haloRgb},0.6), transparent 68%)` }}
            />
            <div
              className="relative p-4 sm:p-6 rounded-3xl bg-black/45"
              style={{ border: `2px solid ${gold ? GOLD : accent}`, boxShadow: `0 0 40px rgba(${haloRgb},0.45)` }}
            >
              <div className="scale-[1.6] sm:scale-[2.2] m-6 sm:m-10">
                <TeamLogo teamId={data.teamId} size="xl" />
              </div>
            </div>
          </div>
          <div className="mt-6 dc-type-reveal">
            <div className="text-3xl sm:text-5xl font-black tracking-tight">{data.teamName}</div>
            <div className="mt-1 text-xs sm:text-base font-extrabold tracking-[0.3em]" style={{ color: accent }}>
              {roundLabel} · {pickLabel}
            </div>
          </div>
        </div>
      )}

      {/* SCENE 03~04 — 선수 공개 + 스카우팅 리포트 */}
      {scene >= 2 && (
        <div className="absolute inset-0 flex flex-col justify-center px-4 sm:px-14 pt-16 pb-24 sm:pb-28 gap-3 sm:gap-5">
          <DraftPlayerReveal data={data} accent={accent} haloRgb={haloRgb} reduced={reduced} />
          {scene >= 3 && (
            <div className="flex justify-center sm:justify-start sm:pl-[12.5rem]">
              <DraftScoutingOverlay data={data} accent={accent} active={scene >= 3} reduced={reduced} compact={compact} />
            </div>
          )}
        </div>
      )}

      {/* Lower Third — 구단 컬러 방송 배너 */}
      {scene >= 3 && (
        <div className="absolute inset-x-0 bottom-0 z-20 dc-lower-third">
          <div
            className="flex items-center gap-3 px-4 sm:px-8 py-2.5 sm:py-3"
            style={{
              background: gold
                ? `linear-gradient(90deg, rgba(10,8,5,0.95), rgba(${GOLD_RGB},0.85) 55%, rgba(10,8,5,0.95))`
                : `linear-gradient(90deg, rgba(4,7,15,0.95), rgba(${t.lightARgb},0.75) 55%, rgba(${t.lightBRgb},0.55))`,
              borderTop: `2px solid ${accent}`,
            }}
          >
            <TeamLogo teamId={data.teamId} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-sm sm:text-lg font-black truncate">
                {data.teamName} · {data.player.name}
              </div>
              <div className="text-[10px] sm:text-xs font-bold text-white/85 truncate">
                전체 {data.overallPick}순위 ({data.pickNotation}) · 계약금 {data.signingBonusBillion.toFixed(1)}억
                {data.isMyTeam ? ' · 우리 구단 지명' : ''}
              </div>
            </div>
            <div className="shrink-0 px-2.5 py-1 rounded bg-black/55 text-[10px] sm:text-xs font-black tracking-wider" style={{ color: gold ? GOLD : '#FFFFFF' }}>
              {gold ? '전체 1순위 지명 완료' : '지명 완료'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
