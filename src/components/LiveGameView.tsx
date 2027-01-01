import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  ChevronRight,
  FastForward,
  Flag,
  Footprints,
  Pause,
  Play,
  Radio,
  Repeat2,
  Shield,
  SkipForward,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Zap,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Tv,
  SlidersHorizontal,
} from 'lucide-react';
import { audioManager, SoundEventId, type SpatialSound } from '../audio/audioManager';
import { bgmManager } from '../audio/bgmManager';
import { KBO_TEAMS } from '../data/kboTeams';
import { RealisticGameSimResult } from '../engine/gamePlayEngine';
import {
  LIVE_ALIGNMENT_LABEL,
  LIVE_POSITION_LABEL,
  LIVE_TACTIC_LABEL,
  LiveBaseballGame,
  LiveDefenseAlignment,
  LiveLogEntry,
  LiveOffenseTactic,
  LivePitch,
} from '../engine/liveGameEngine';
import { getPositionProficiency } from '../engine/positionEngine';
import { getEffectiveHitterPrimaryPosition } from '../engine/lineupValidationEngine';
import { getPlayerSeasonBatterStats } from '../engine/stats';
import { getPitcherRestDays } from '../engine/pitchingUsageEngine';
import type { PreparedLiveUserGame } from '../engine/simulator';
import { BatterStats, BoxscoreBatterLine, BoxscorePitcherLine, PitcherStats, Player, TeamId } from '../types/kbo';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { useLiveLayout } from './liveLayout';
import { LiveFinalHero, LiveGameIntro, pickGameMvp, type IntroSide } from './LiveGameShow';
import { getNextHalf, INNING_CARD_ENTER_MS, INNING_CARD_HOLD_MS, INNING_STADIUM_IMAGE, InningTransition } from './InningTransition';
import { resolvePlayerPortraitSync } from '../engine/playerPortraitEngine';
import { buildLive3DSnapshot } from '../live3d/snapshot';
import { LiveBadge } from './LiveBadge';
import { isWebGLAvailable } from '../live3d/webgl';
import type { Live3DHud, Live3DMode } from '../live3d/Live3DStage';
import type { SoundCue } from '../live3d/types';
import {
  loadLiveSpectatorPrefs,
  saveLiveSpectatorPrefs,
  type LiveRightTab,
  type LiveSpectatorPrefs,
  type LiveSpeed,
} from '../utils/liveSpectatorPrefs';

/** 3D 중계 화면 (three.js 묶음은 3D 중계를 열 때만 지연 로딩) */
const Live3DStage = React.lazy(() => import('../live3d/Live3DStage'));

type BroadcastView = 'pitch3d' | 'pa3d' | 'highlight3d' | 'text2d';
const BROADCAST_VIEW_KEY = 'kbo-live-broadcast-view-v1';
const BROADCAST_VIEW_LABEL: Record<BroadcastView, string> = {
  pitch3d: '3D · 전체 투구',
  pa3d: '3D · 타석 단위',
  highlight3d: '3D · 주요 장면',
  text2d: '2D 문자 중계',
};
const VIEW_TO_MODE: Record<Exclude<BroadcastView, 'text2d'>, Live3DMode> = { pitch3d: 'pitch', pa3d: 'pa', highlight3d: 'highlight' };

function loadBroadcastView(): BroadcastView {
  try {
    const v = localStorage.getItem(BROADCAST_VIEW_KEY) as BroadcastView | null;
    if (v && v in BROADCAST_VIEW_LABEL) return v;
  } catch {
    // ignore
  }
  return 'pitch3d';
}

const SOUND_FOR_CUE: Record<SoundCue, SoundEventId> = {
  bat: 'live_bat_crack',
  mitt: 'live_mitt_pop',
  glove: 'live_glove_pop',
  cheer: 'live_crowd_cheer',
  homerun: 'live_homerun',
  strikeout: 'live_strikeout',
  umpire: 'live_umpire_call',
  ooh: 'live_crowd_ooh',
  fireworks: 'live_fireworks',
  chant: 'live_cheer_drum',
  step: 'live_step',
  throw: 'live_throw',
  slide: 'live_slide',
  bounce: 'live_bounce',
};

/** 3D 렌더링 오류가 경기 진행·기록에 영향을 주지 않도록 격리 */
class Live3DErrorBoundary extends React.Component<{ onError: (msg: string) => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('[3D 중계] 렌더링 오류 — 2D 문자 중계로 전환', error);
    this.props.onError('3D 화면을 그리는 중 오류가 발생해 2D 문자 중계로 전환했습니다. 경기 진행과 기록에는 영향이 없습니다.');
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface LiveGameViewProps {
  prepared: PreparedLiveUserGame;
  userTeam: TeamId;
  season: number;
  /**
   * 경기 결과 확정
   * - 'report': 결과 반영 후 경기 리포트로 이동 (시리즈 중이면 남은 경기는 진행하지 않음)
   * - 'next': 결과 반영 후 시리즈 다음 경기를 실시간 중계로 이어서 진행
   * - 'quick': 결과 반영 후 시리즈 남은 경기를 빠르게 시뮬레이션
   */
  onFinish: (result: RealisticGameSimResult, next?: LiveFinishAction) => void;
  /** 시리즈 진행 중일 때 현재 경기 순번 정보 */
  series?: { gameNo: number; totalGames: number };
}

export type LiveFinishAction = 'report' | 'next' | 'quick';

type Speed = LiveSpeed;
const SPEED_MS: Record<Speed, number> = { slow: 1600, normal: 900, fast: 420 };
const SPEED_LABEL: Record<Speed, string> = { slow: '느리게', normal: '보통', fast: '빠르게' };

type SubModal =
  | { type: 'pinch_hit' }
  | { type: 'pinch_run' }
  | { type: 'pitcher' }
  | { type: 'def_sub'; slotIdx?: number }
  | { type: 'pos_swap'; slotIdx?: number }
  | { type: 'player'; playerId: string }
  | null;

// ───────────────────────────── Formatting helpers ─────────────────────────────

function fmt3(v: number): string {
  if (!Number.isFinite(v)) return '.000';
  return v.toFixed(3).replace(/^0/, '');
}

function fmtIp(outs: number): string {
  const whole = Math.floor(outs / 3);
  const rem = outs % 3;
  return rem ? `${whole}.${rem}` : `${whole}`;
}

function teamColor(tid: TeamId): string {
  return (KBO_TEAMS as Record<string, { primaryColor?: string }>)[tid]?.primaryColor ?? '#334155';
}

function teamShort(tid: TeamId): string {
  return (KBO_TEAMS as Record<string, { shortName?: string }>)[tid]?.shortName ?? tid;
}

function batterSeason(p: Player): { avg: string; hr: number; rbi: number; ops: string; sb: number } | null {
  const s = (p.isTwoWay ? getPlayerSeasonBatterStats(p) : p.stats) as Partial<BatterStats> | null | undefined;
  if (!s || !('AB' in s)) return null;
  const ab = s.AB ?? 0;
  const h = s.H ?? 0;
  const bb = s.BB ?? 0;
  const hbp = s.HBP ?? 0;
  const sf = s.SF ?? 0;
  const tb = s.TB ?? 0;
  const obpDen = ab + bb + hbp + sf;
  const obp = obpDen > 0 ? (h + bb + hbp) / obpDen : 0;
  const slg = ab > 0 ? tb / ab : 0;
  return { avg: fmt3(ab > 0 ? h / ab : 0), hr: s.HR ?? 0, rbi: s.RBI ?? 0, ops: fmt3(obp + slg), sb: s.SB ?? 0 };
}

/** 불펜 투수 휴식 표시 (선수단 화면과 같은 기준: 마지막 등판일로부터 경과 일수) */
function pitcherRestLabel(p: Player, date: string, round: number): string {
  if (!p.lastPitchedDate && (p.lastPitchedRound ?? 0) <= 0) return '등판 대기';
  const days = getPitcherRestDays(p, date, round);
  if (days === 0) return '오늘 등판';
  const last = p.lastPitchedDate ? ` (${p.lastPitchedDate.slice(5)})` : '';
  return days >= 7 ? `충분 휴식${last}` : `${days}일 휴식${last}`;
}

function pitcherSeason(p: Player): { era: string; w: number; l: number; so: number; sv: number; hld: number; ip: string } | null {
  const s = p.stats as Partial<PitcherStats> | undefined;
  if (!s || !('outs' in s)) return null;
  const outs = s.outs ?? 0;
  const er = s.ER ?? 0;
  return {
    era: outs > 0 ? ((er * 27) / outs).toFixed(2) : '-.--',
    w: s.W ?? 0,
    l: s.L ?? 0,
    so: s.SO ?? 0,
    sv: s.SV ?? 0,
    hld: s.HLD ?? 0,
    ip: fmtIp(outs),
  };
}

function batterToday(line?: BoxscoreBatterLine): string {
  if (!line || line.PA === 0) return '오늘 첫 타석';
  const parts = [`${line.AB}타수 ${line.H}안타`];
  if (line.HR) parts.push(`${line.HR}홈런`);
  if (line.RBI) parts.push(`${line.RBI}타점`);
  if (line.BB) parts.push(`${line.BB}볼넷`);
  if (line.SO) parts.push(`${line.SO}삼진`);
  return parts.join(' ');
}

function pitcherToday(line: BoxscorePitcherLine): string {
  return `${fmtIp(line.outs)}이닝 ${line.H}피안타 ${line.R}실점 ${line.SO}K ${line.BB}볼넷`;
}

function handLabel(p: Player, asPitcher: boolean): string {
  if (asPitcher) {
    const t = p.pitchRepertoire?.throws;
    if (t) return t;
    return p.throws === 'L' ? '좌투' : '우투';
  }
  if (p.bats === 'L') return '좌타';
  if (p.bats === 'S') return '양타';
  if (p.bats === 'R') return '우타';
  return p.battingProfile?.bats ?? '우타';
}

function pitchColor(p: LivePitch): string {
  switch (p.result) {
    case 'ball':
      return '#22c55e';
    case 'called_strike':
      return '#facc15';
    case 'swinging_strike':
      return '#f97316';
    case 'foul':
    case 'bunt_foul':
      return '#a78bfa';
    case 'in_play':
      return '#38bdf8';
    case 'hbp':
      return '#ef4444';
    default:
      return '#e2e8f0';
  }
}

// ───────────────────────────── Field geometry ─────────────────────────────

const FIELD_SCALE = 3.25;
const HOME_X = 300;
const HOME_Y = 505;

function polar(deg: number, meters: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: HOME_X + Math.sin(rad) * meters * FIELD_SCALE, y: HOME_Y - Math.cos(rad) * meters * FIELD_SCALE };
}

function fenceDistance(deg: number): number {
  const a = Math.abs(deg);
  if (a <= 22) return 122 - (a / 22) * 9;
  return 113 - ((a - 22) / 23) * 14;
}

const FENCE_PATH = (() => {
  const pts: string[] = [];
  for (let d = -45; d <= 45; d += 3) {
    const p = polar(d, fenceDistance(d));
    pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  return pts;
})();

const BASE_POS = {
  1: polar(45, 27.43),
  2: polar(0, 38.8),
  3: polar(-45, 27.43),
} as const;

const FIELDER_SPOT: Record<string, [number, number]> = {
  P: [0, 18.4],
  C: [0, -6.5],
  '1B': [32, 30],
  '2B': [14, 40],
  SS: [-14, 40],
  '3B': [-32, 30],
  LF: [-28, 86],
  CF: [0, 98],
  RF: [28, 86],
};

function fielderSpot(pos: string, alignment: LiveDefenseAlignment): { x: number; y: number } {
  const base = FIELDER_SPOT[pos] ?? [0, 50];
  let [deg, m] = base;
  if (alignment === 'infield_in' && (pos === '1B' || pos === '2B' || pos === 'SS' || pos === '3B')) m *= 0.8;
  if (alignment === 'dp_depth' && (pos === '2B' || pos === 'SS')) {
    deg = deg > 0 ? 9 : -9;
    m = 37;
  }
  return polar(deg, m);
}

// ───────────────────────────── Sub components ─────────────────────────────

const CountDots: React.FC<{ label: string; count: number; max: number; color: string }> = ({ label, count, max, color }) => (
  <div className="flex items-center gap-1">
    <span className="w-3 text-[11px] font-black text-slate-300">{label}</span>
    {Array.from({ length: max }).map((_, i) => (
      <span
        key={i}
        className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full border border-white/25 transition-colors duration-200"
        style={{ background: i < count ? color : 'rgba(255,255,255,0.08)' }}
      />
    ))}
  </div>
);

const MiniDiamond: React.FC<{ b1: boolean; b2: boolean; b3: boolean }> = ({ b1, b2, b3 }) => {
  const sq = (on: boolean, x: number, y: number) => (
    <rect x={x} y={y} width="11" height="11" transform={`rotate(45 ${x + 5.5} ${y + 5.5})`} fill={on ? '#facc15' : 'rgba(255,255,255,0.12)'} stroke="rgba(255,255,255,0.45)" strokeWidth="1" style={{ transition: 'fill .2s ease-out' }} />
  );
  return (
    <svg viewBox="0 0 44 34" className="w-13 h-10 sm:w-16 sm:h-12" role="img" aria-label={`주자 ${[b1 && '1루', b2 && '2루', b3 && '3루'].filter(Boolean).join(' ') || '없음'}`}>
      {sq(b2, 16.5, 2)}
      {sq(b3, 4, 14)}
      {sq(b1, 29, 14)}
    </svg>
  );
};

const StrikeZone: React.FC<{ pitches: LivePitch[]; batterIsLefty: boolean; dim: boolean; className?: string }> = ({ pitches, batterIsLefty, dim, className = 'w-full max-w-[220px] mx-auto' }) => {
  const px = (x: number) => 100 + x * 48;
  const py = (y: number) => 108 - y * 58;
  return (
    <svg viewBox="0 0 200 228" className={className}>
      <rect x="0" y="0" width="200" height="228" rx="10" fill="rgba(15,23,42,0.6)" />
      {/* batter silhouette side */}
      <g opacity="0.22">
        <rect x={batterIsLefty ? 168 : 10} y="36" width="22" height="150" rx="10" fill="#94a3b8" />
      </g>
      <text x={batterIsLefty ? 179 : 21} y="200" textAnchor="middle" fontSize="10" fill="#94a3b8" fontWeight="700">
        {batterIsLefty ? '좌타' : '우타'}
      </text>
      <rect x={px(-1)} y={py(1)} width={px(1) - px(-1)} height={py(-1) - py(1)} fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.6" />
      {[1, 2].map((i) => (
        <g key={i} stroke="rgba(255,255,255,0.18)" strokeWidth="1">
          <line x1={px(-1 + (2 / 3) * i)} y1={py(1)} x2={px(-1 + (2 / 3) * i)} y2={py(-1)} />
          <line x1={px(-1)} y1={py(1 - (2 / 3) * i)} x2={px(1)} y2={py(1 - (2 / 3) * i)} />
        </g>
      ))}
      <polygon points="78,212 122,212 122,218 100,226 78,218" fill="rgba(255,255,255,0.85)" />
      <g opacity={dim ? 0.55 : 1}>
        {pitches.map((p, i) => {
          const isLast = i === pitches.length - 1;
          return (
            <g key={p.id}>
              {isLast && !dim && (
                <motion.circle
                  cx={px(p.x)}
                  cy={py(p.y)}
                  r={10}
                  fill="none"
                  stroke={pitchColor(p)}
                  strokeWidth="2"
                  initial={{ r: 10, opacity: 0.9 }}
                  animate={{ r: 18, opacity: 0 }}
                  transition={{ duration: 1.1, repeat: Infinity }}
                />
              )}
              <motion.circle
                cx={px(p.x)}
                cy={py(p.y)}
                r={9}
                fill={pitchColor(p)}
                stroke="rgba(0,0,0,0.45)"
                strokeWidth="1"
                initial={isLast && !dim ? { scale: 0.2, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.25 }}
              />
              <text x={px(p.x)} y={py(p.y) + 3.6} textAnchor="middle" fontSize="10" fontWeight="900" fill="#0f172a">
                {p.paSeq}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
};

const FieldView: React.FC<{ g: LiveBaseballGame; tick: number }> = ({ g }) => {
  const def = g.fieldingSide;
  const bat = g.battingSide;
  const defColor = teamColor(def.teamId);
  const batColor = teamColor(bat.teamId);
  const alignment: LiveDefenseAlignment = def.teamId === g.userTeam ? g.defenseAlignment : 'normal';
  const showPlay = g.phase !== 'IN_PA' || g.currentPitches.length === 0;
  const play = showPlay ? g.lastPlay : null;
  const bb = play?.battedBall ?? null;
  const landing = bb ? polar(bb.sprayDeg, bb.distanceM) : null;
  const landingClamped = landing ? { x: Math.max(8, Math.min(592, landing.x)), y: Math.max(8, landing.y) } : null;
  const isAir = bb ? bb.kind === 'fly' || bb.kind === 'line' || bb.kind === 'popup' : false;
  const dur = bb ? Math.min(1.6, 0.45 + bb.distanceM / 110) : 0;
  const fielders: { pos: string; name: string }[] = [
    { pos: 'P', name: def.currentPitcher.player.name },
    ...def.activeLineup.filter((s) => s.pos !== 'DH').map((s) => ({ pos: s.pos as string, name: s.player.name })),
  ];
  const runners: { base: 1 | 2 | 3; id: string; name: string }[] = [];
  if (g.base1) runners.push({ base: 1, id: g.base1.batterId, name: g.lookupPlayer(g.base1.batterId)?.name ?? '' });
  if (g.base2) runners.push({ base: 2, id: g.base2.batterId, name: g.lookupPlayer(g.base2.batterId)?.name ?? '' });
  if (g.base3) runners.push({ base: 3, id: g.base3.batterId, name: g.lookupPlayer(g.base3.batterId)?.name ?? '' });
  const batterSlot = g.phase === 'PRE_PA' || g.phase === 'IN_PA' ? g.currentBatterSlot : null;
  const batterLefty = batterSlot ? handLabel(batterSlot.player, false) === '좌타' : false;
  const infield = [polar(0, 0), BASE_POS[1], BASE_POS[2], BASE_POS[3]];
  const dirtArc = (() => {
    const pts: string[] = [];
    for (let d = -45; d <= 45; d += 5) {
      const p = polar(d, 44);
      pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return pts;
  })();

  return (
    <svg viewBox="0 0 600 540" className="absolute inset-0 w-full h-full select-none">
      <defs>
        <radialGradient id="lgv-grass" cx="50%" cy="95%" r="95%">
          <stop offset="0%" stopColor="#1f7a3a" />
          <stop offset="100%" stopColor="#0f4d25" />
        </radialGradient>
        <pattern id="lgv-stripes" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="18" height="36" fill="rgba(255,255,255,0.045)" />
        </pattern>
        <filter id="lgv-glow">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect x="0" y="0" width="600" height="540" fill="#07111f" />
      {/* stands */}
      <polygon points={`${HOME_X},${HOME_Y + 30} ${polar(-52, 150).x},${polar(-52, 150).y} ${polar(52, 150).x},${polar(52, 150).y}`} fill="#0b1a2e" />
      <polygon points={`${HOME_X},${HOME_Y} ${FENCE_PATH.join(' ')}`} fill="url(#lgv-grass)" />
      <polygon points={`${HOME_X},${HOME_Y} ${FENCE_PATH.join(' ')}`} fill="url(#lgv-stripes)" />
      <polyline points={FENCE_PATH.join(' ')} fill="none" stroke="#1e3a5f" strokeWidth="7" />
      <polyline points={FENCE_PATH.join(' ')} fill="none" stroke="#fbbf24" strokeWidth="1.5" opacity="0.6" />
      {/* infield dirt */}
      <polygon points={`${HOME_X},${HOME_Y} ${dirtArc.join(' ')}`} fill="#b07a4a" opacity="0.9" />
      <polygon points={infield.map((p) => `${p.x},${p.y}`).join(' ')} fill="#1b6e35" />
      <circle cx={polar(0, 18.4).x} cy={polar(0, 18.4).y} r="12" fill="#b07a4a" />
      <circle cx={HOME_X} cy={HOME_Y - 2} r="20" fill="#b07a4a" />
      {/* foul lines */}
      <line x1={HOME_X} y1={HOME_Y} x2={polar(-45, 99).x} y2={polar(-45, 99).y} stroke="white" strokeWidth="2" opacity="0.8" />
      <line x1={HOME_X} y1={HOME_Y} x2={polar(45, 99).x} y2={polar(45, 99).y} stroke="white" strokeWidth="2" opacity="0.8" />
      {/* bases */}
      {([1, 2, 3] as const).map((b) => (
        <rect key={b} x={BASE_POS[b].x - 6} y={BASE_POS[b].y - 6} width="12" height="12" fill="white" transform={`rotate(45 ${BASE_POS[b].x} ${BASE_POS[b].y})`} />
      ))}
      <polygon points={`${HOME_X - 7},${HOME_Y - 6} ${HOME_X + 7},${HOME_Y - 6} ${HOME_X + 7},${HOME_Y} ${HOME_X},${HOME_Y + 6} ${HOME_X - 7},${HOME_Y}`} fill="white" />
      {/* distance labels */}
      <text x={polar(-45, 99).x + 6} y={polar(-45, 99).y - 8} fontSize="11" fill="#cbd5e1" opacity="0.6">99m</text>
      <text x={polar(0, 122).x} y={polar(0, 122).y + 18} fontSize="11" fill="#cbd5e1" opacity="0.6" textAnchor="middle">122m</text>
      <text x={polar(45, 99).x - 30} y={polar(45, 99).y - 8} fontSize="11" fill="#cbd5e1" opacity="0.6">99m</text>

      {/* fielders */}
      {fielders.map((f) => {
        const p = fielderSpot(f.pos, alignment);
        const isCatcher = f.pos === 'C';
        const catcherLabelRight = !batterLefty;
        return (
          <motion.g key={`${f.pos}-${f.name}`} initial={false} animate={{ x: p.x, y: p.y }} transition={{ type: 'spring', stiffness: 120, damping: 18 }}>
            <circle r="10.5" fill={defColor} stroke="white" strokeWidth="2" />
            <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="white">
              {f.pos === 'P' ? 'P' : f.pos}
            </text>
            <text
              x={isCatcher ? (catcherLabelRight ? 15 : -15) : 0}
              y={isCatcher ? 4 : 23}
              textAnchor={isCatcher ? (catcherLabelRight ? 'start' : 'end') : 'middle'}
              fontSize="11"
              fontWeight="700"
              fill="white"
              stroke="rgba(0,0,0,0.65)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {f.name}
            </text>
          </motion.g>
        );
      })}

      {/* batter */}
      {batterSlot && (
        <g>
          <circle cx={HOME_X + (batterLefty ? 26 : -26)} cy={HOME_Y - 8} r="9" fill={batColor} stroke="#facc15" strokeWidth="2.5" />
          <text x={HOME_X + (batterLefty ? 26 : -26)} y={HOME_Y - 22} textAnchor="middle" fontSize="11" fontWeight="800" fill="#facc15" stroke="rgba(0,0,0,0.7)" strokeWidth="3" paintOrder="stroke">
            {batterSlot.player.name}
          </text>
        </g>
      )}

      {/* runners */}
      <AnimatePresence>
        {runners.map((r) => {
          const bp = BASE_POS[r.base];
          return (
            <motion.g
              key={r.id}
              initial={{ x: HOME_X, y: HOME_Y, opacity: 0 }}
              animate={{ x: bp.x, y: bp.y - 2, opacity: 1 }}
              exit={{ x: HOME_X, y: HOME_Y, opacity: 0 }}
              transition={{ duration: 0.7, ease: 'easeInOut' }}
            >
              <circle r="9.5" fill={batColor} stroke="#fde047" strokeWidth="2.5" filter="url(#lgv-glow)" />
              <text y="-15" textAnchor="middle" fontSize="11" fontWeight="800" fill="#fde047" stroke="rgba(0,0,0,0.75)" strokeWidth="3" paintOrder="stroke">
                {r.name}
              </text>
            </motion.g>
          );
        })}
      </AnimatePresence>

      {/* batted ball */}
      {bb && landingClamped && (
        <g key={`play-${play?.seq}`}>
          <motion.line
            x1={HOME_X}
            y1={HOME_Y}
            x2={landingClamped.x}
            y2={landingClamped.y}
            stroke={bb.outcome === 'hr' ? '#fde047' : play?.isHit ? '#38bdf8' : 'rgba(255,255,255,0.55)'}
            strokeWidth={bb.outcome === 'hr' ? 3 : 2}
            strokeDasharray="6 5"
            initial={{ pathLength: 0, opacity: 0.9 }}
            animate={{ pathLength: 1, opacity: 0.85 }}
            transition={{ duration: dur, ease: 'easeOut' }}
          />
          {isAir && (
            <motion.circle
              r={3}
              fill="rgba(0,0,0,0.45)"
              initial={{ cx: HOME_X, cy: HOME_Y }}
              animate={{ cx: landingClamped.x, cy: landingClamped.y }}
              transition={{ duration: dur, ease: 'easeOut' }}
            />
          )}
          <motion.circle
            fill="white"
            stroke="#ef4444"
            strokeWidth="1"
            initial={{ cx: HOME_X, cy: HOME_Y, r: 4 }}
            animate={{
              cx: landingClamped.x,
              cy: isAir ? [HOME_Y, (HOME_Y + landingClamped.y) / 2 - Math.min(70, bb.distanceM * 0.5), landingClamped.y] : landingClamped.y,
              r: isAir ? [4, bb.kind === 'popup' ? 9 : 8, 4] : 4,
            }}
            transition={{ duration: dur, ease: 'easeOut' }}
          />
          <motion.g initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: dur, duration: 0.3 }} style={{ transformOrigin: `${landingClamped.x}px ${landingClamped.y}px` }}>
            {play?.isHit || bb.outcome === 'hr' ? (
              <circle cx={landingClamped.x} cy={landingClamped.y} r="11" fill="none" stroke={bb.outcome === 'hr' ? '#fde047' : '#38bdf8'} strokeWidth="3" />
            ) : (
              <g stroke="#f87171" strokeWidth="3.5" strokeLinecap="round">
                <line x1={landingClamped.x - 7} y1={landingClamped.y - 7} x2={landingClamped.x + 7} y2={landingClamped.y + 7} />
                <line x1={landingClamped.x + 7} y1={landingClamped.y - 7} x2={landingClamped.x - 7} y2={landingClamped.y + 7} />
              </g>
            )}
          </motion.g>
          {bb.outcome === 'hr' && (
            <motion.text
              x={Math.max(70, Math.min(530, landingClamped.x))}
              y={Math.max(30, landingClamped.y + 4)}
              textAnchor="middle"
              fontSize="22"
              fontWeight="900"
              fill="#fde047"
              stroke="#7c2d12"
              strokeWidth="4"
              paintOrder="stroke"
              initial={{ opacity: 0, y: landingClamped.y + 30 }}
              animate={{ opacity: 1, y: Math.max(30, landingClamped.y + 4) }}
              transition={{ delay: dur, duration: 0.5 }}
            >
              HOME RUN · {bb.distanceM}m
            </motion.text>
          )}
        </g>
      )}

      {/* batted ball info chip */}
      {bb && (
        <g>
          <rect x="10" y="10" width="190" height="44" rx="8" fill="rgba(2,6,23,0.72)" stroke="rgba(255,255,255,0.12)" />
          <text x="20" y="28" fontSize="11" fill="#94a3b8" fontWeight="700">
            타구속도 {bb.exitVeloKmh}km/h · 발사각 {bb.launchDeg}°
          </text>
          <text x="20" y="45" fontSize="11" fill="#e2e8f0" fontWeight="800">
            비거리 {bb.distanceM}m · {bb.kind === 'ground' ? '땅볼' : bb.kind === 'line' ? '라인드라이브' : bb.kind === 'popup' ? '팝플라이' : bb.kind === 'bunt' ? '번트' : '뜬공'}
          </text>
        </g>
      )}
      {alignment !== 'normal' && (
        <g>
          <rect x="410" y="10" width="180" height="26" rx="13" fill="rgba(234,88,12,0.85)" />
          <text x="500" y="27" textAnchor="middle" fontSize="12" fill="white" fontWeight="900">
            {LIVE_ALIGNMENT_LABEL[alignment]}
          </text>
        </g>
      )}
    </svg>
  );
};

/** 3D 중계에서 결과 순간까지 이전 내용으로 유지하는 표시 묶음 */
interface ResultPanels {
  scoreTable: React.ReactNode;
  recentLog: LiveLogEntry[];
  /** 투수 | 스트라이크존 | 타자 (중계 화면 아래 한 줄) */
  strip: React.ReactNode;
  matchup: React.ReactNode;
  log: React.ReactNode;
  box: React.ReactNode;
  lineup: React.ReactNode;
  bullpen: React.ReactNode;
}

const LOG_TONE_CLASS: Record<string, string> = {
  pitch: 'text-slate-400',
  normal: 'text-slate-200 font-semibold',
  good: 'text-emerald-300 font-semibold',
  bad: 'text-rose-300 font-semibold',
  score: 'text-amber-300 font-black',
  homerun: 'text-yellow-300 font-black text-[13px]',
  system: 'text-sky-300 font-bold',
  sub: 'text-violet-300 font-bold',
  inning: 'text-white font-black bg-white/5 rounded px-1.5 py-1 mt-1',
};

// ───────────────────────────── Main component ─────────────────────────────

export const LiveGameView: React.FC<LiveGameViewProps> = ({ prepared, userTeam, season, onFinish, series }) => {
  // 실시간 경기 화면에서는 배경음악(BGM) 자동 꺼짐 · 화면 이탈 시 이전 상태 복귀
  useEffect(() => {
    bgmManager.suspend('live_game_view');
    return () => {
      bgmManager.resumeFromSuspend('live_game_view');
    };
  }, []);

  const teamNames = useMemo(() => {
    const out: Record<string, string> = {};
    out[prepared.ctx.awayTeam] = teamShort(prepared.ctx.awayTeam);
    out[prepared.ctx.homeTeam] = teamShort(prepared.ctx.homeTeam);
    return out;
  }, [prepared]);
  const initialPrefsRef = useRef<LiveSpectatorPrefs | null>(null);
  if (!initialPrefsRef.current) {
    initialPrefsRef.current = loadLiveSpectatorPrefs();
  }
  const initialPrefs = initialPrefsRef.current;

  const engineRef = useRef<LiveBaseballGame | null>(null);
  const seenPlayersRef = useRef(new Map<string, Player>());
  if (!engineRef.current) {
    const game = new LiveBaseballGame(prepared.input, userTeam, prepared.seed, teamNames);
    if (initialPrefs.autoManageUser !== game.autoManageUser) {
      game.setAutoManageUser(initialPrefs.autoManageUser);
    }
    if (initialPrefs.greenLight !== game.greenLight) {
      game.setGreenLight(initialPrefs.greenLight);
    }
    engineRef.current = game;
  }
  const g = engineRef.current;

  const [tick, setTick] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  // 첫 투구 전 선발 라인업 소개 (표시 전용 · 경기 진행에는 영향 없음)
  const [introOn, setIntroOn] = useState(true);
  const [speed, setSpeed] = useState<Speed>(initialPrefs.speed);
  const [pauseOnKey, setPauseOnKey] = useState<boolean>(initialPrefs.pauseOnKey);
  const [ackKey, setAckKey] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(initialPrefs.soundOn);
  const [rightTab, setRightTab] = useState<LiveRightTab>(initialPrefs.rightTab);

  useEffect(() => {
    saveLiveSpectatorPrefs({ speed, pauseOnKey, soundOn, rightTab });
  }, [speed, pauseOnKey, soundOn, rightTab]);
  const [modal, setModal] = useState<SubModal>(null);
  const [pinchRunBase, setPinchRunBase] = useState<1 | 2 | 3 | null>(null);
  const [dismissedDefNoticeSeq, setDismissedDefNoticeSeq] = useState(0);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' | 'info' } | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [showFinal, setShowFinal] = useState(true);
  /** 한국시리즈 우승 세레머니를 다 봤거나 건너뜀 */
  const [ceremonyDone, setCeremonyDone] = useState(false);
  const [bannerVisibleSeq, setBannerVisibleSeq] = useState<number | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  // ── 3D 중계 ──
  const webglOk = useMemo(() => isWebGLAvailable(), []);
  const [broadcastView, setBroadcastViewState] = useState<BroadcastView>(loadBroadcastView);
  const [fatal3d, setFatal3d] = useState<string | null>(null);
  const [stageBusy, setStageBusy] = useState(false);
  // 경기 화면 UI 개선 (표시 전용): 3D 중계 중 상단 점수판 접기 · 조작 더보기 · 승부처 작전 카드 · 득점 알림 · 전체 화면
  const layout = useLiveLayout();
  const [scorePanelOpen, setScorePanelOpen] = useState(false);
  const [moreControls, setMoreControls] = useState(false);
  const [sideOpen, setSideOpenState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kbo-live-side-panel') !== '0';
    } catch {
      return true;
    }
  });
  const setSideOpen = (v: boolean) => {
    setSideOpenState(v);
    try {
      localStorage.setItem('kbo-live-side-panel', v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };
  // 중계 전용 모드: 중계 화면만 가득 채움 (전체 화면과 별개 · 함께 쓸 수 있음)
  const [theater, setTheater] = useState(false);
  const [rateSlot, setRateSlot] = useState<HTMLDivElement | null>(null);
  const [settingsSlot, setSettingsSlot] = useState<HTMLDivElement | null>(null);
  const [dismissedKmKey, setDismissedKmKey] = useState<string | null>(null);
  const [scoreAlert, setScoreAlert] = useState<{ id: number; teamId: string; runs: number; away: number; home: number; text: string } | null>(null);
  const announcedRunsRef = useRef<{ away: number; home: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // 3D 중계: 결과 순간까지 점수·문자중계·기록 표시를 이전 상태로 유지 (경기 진행·기록에는 영향 없음)
  const [resultHeld, setResultHeld] = useState(false);
  const resultHeldRef = useRef(false);
  const afterRevealRef = useRef<(() => void)[]>([]);
  const latestPanelsRef = useRef<ResultPanels | null>(null);
  const frozenPanelsRef = useRef<ResultPanels | null>(null);
  const releaseResult = useCallback(() => {
    resultHeldRef.current = false;
    setResultHeld(false);
    const queued = afterRevealRef.current;
    afterRevealRef.current = [];
    queued.forEach((fn) => fn());
  }, []);
  const [sfxVolume, setSfxVolume] = useState(() => audioManager.getSettings().sfxVolume);
  const view3D = broadcastView !== 'text2d' && webglOk && !fatal3d;
  const view3DRef = useRef(view3D);
  view3DRef.current = view3D;
  // 3D 중계 중에는 경기장 관중 웅성임을 낮게 깔아 둠 (효과음 끄기·화면 나가기 때 정지 · 표시 전용)
  useEffect(() => {
    if (!(view3D && soundOn)) return;
    audioManager.startStadiumAmbience(g.input.isPostseason ? 1.3 : 1);
    return () => audioManager.stopStadiumAmbience();
  }, [view3D, soundOn, g]);
  useEffect(() => {
    if (!view3D) releaseResult();
  }, [view3D, releaseResult]);
  const setBroadcastView = useCallback((v: BroadcastView) => {
    setBroadcastViewState(v);
    setStageBusy(false);
    try {
      localStorage.setItem(BROADCAST_VIEW_KEY, v);
    } catch {
      // ignore
    }
  }, []);

  const bump = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    audioManager.setSimulationMode(false);
  }, []);

  const play = useCallback(
    (id: SoundEventId, volumeScale?: number, spatial?: SpatialSound) => {
      if (!soundOn) return;
      audioManager.play(id, volumeScale || spatial ? { volumeScale, spatial } : undefined);
    },
    [soundOn]
  );

  // 3D 중계: 효과음은 화면 속 타격·포구 순간에 맞춰 재생
  const on3DSound = useCallback(
    (cue: SoundCue, volume?: number, spatial?: SpatialSound) => {
      play(SOUND_FOR_CUE[cue], volume, spatial);
    },
    [play]
  );
  const on3DFatal = useCallback((msg: string) => {
    setFatal3d(msg);
    setStageBusy(false);
  }, []);
  const onSfxVolume = useCallback((v: number) => {
    setSfxVolume(v);
    audioManager.updateSettings({ sfxVolume: v });
  }, []);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' | 'info' = 'info') => {
    const show = () => setToast({ text, tone });
    if (resultHeldRef.current) afterRevealRef.current.push(show);
    else show();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // 단일 진행 + 효과음
  const step = useCallback(
    (action: () => void, withFeedback = true, holdResult = true) => {
      const prevVersion = g.version;
      const wasHeld = resultHeldRef.current;
      if (view3DRef.current && holdResult) {
        // 이전 장면의 결과가 아직 안 나왔는데 다음으로 넘긴 경우: 이전 결과까지는 표시
        if (wasHeld) {
          releaseResult();
          frozenPanelsRef.current = latestPanelsRef.current;
        }
        resultHeldRef.current = true;
      }
      const prevPitchId = g.lastRevealedPitch?.id ?? null;
      const prevPlaySeq = g.lastPlay?.seq ?? null;
      const prevBannerSeq = g.banner?.seq ?? null;
      action();
      // 건너뛰기(타석·이닝 종료, 승부처까지 등)는 득점 알림 생략 — 한 번에 몰린 점수를 알리지 않음
      if (!withFeedback) announcedRunsRef.current = { away: g.awayRuns, home: g.homeRuns };
      if (withFeedback) {
        const banner = g.banner;
        const newBanner = banner && banner.seq !== prevBannerSeq ? banner : null;
        const newPlay = g.lastPlay && g.lastPlay.seq !== prevPlaySeq ? g.lastPlay : null;
        const newPitch = g.lastRevealedPitch && g.lastRevealedPitch.id !== prevPitchId ? g.lastRevealedPitch : null;
        if (view3DRef.current) {
          // 3D 중계에서는 장면 재생 시점에 효과음 (중복 재생 방지)
        } else if (newBanner && (newBanner.kind === 'homerun' || newBanner.kind === 'walkoff')) {
          play('live_homerun');
        } else if (newPlay) {
          const t = newPitch;
          if (!newPlay.battedBall && newPlay.isOut && t && (t.result === 'called_strike' || t.result === 'swinging_strike')) {
            play('live_strikeout');
          } else if (newPlay.battedBall) {
            play('live_bat_crack');
            if (newPlay.isHit || newPlay.scoredRunnerIds.length > 0) {
              setTimeout(() => play('live_crowd_cheer', newPlay.scoredRunnerIds.length > 0 ? 1.15 : 0.8), 180);
            }
          } else {
            play('live_mitt_pop', 0.8);
            if (newPlay.scoredRunnerIds.length > 0) setTimeout(() => play('live_crowd_cheer', 0.9), 150);
          }
        } else if (newPitch) {
          if (newPitch.result === 'foul' || newPitch.result === 'bunt_foul') play('live_bat_crack', 0.45);
          else play('live_mitt_pop', newPitch.result === 'ball' ? 0.55 : 0.85);
        }
        if (newBanner) {
          setBannerVisibleSeq(newBanner.seq);
          if (newBanner.kind === 'final') {
            if (resultHeldRef.current) afterRevealRef.current.push(() => play('postseason_clinch', 0.8));
            else play('postseason_clinch', 0.8);
          }
        } else if (newPitch || newPlay || !g.banner) {
          setBannerVisibleSeq(null);
        }
      } else if (!g.banner) {
        setBannerVisibleSeq(null);
      }
      if (resultHeldRef.current && holdResult && g.version !== prevVersion) setResultHeld(true);
      else releaseResult();
      bump();
    },
    [g, play, bump, releaseResult]
  );

  const doAdvance = useCallback(() => step(() => g.advance()), [g, step]);

  // 배너 자동 숨김
  useEffect(() => {
    if (bannerVisibleSeq === null) return;
    const t = setTimeout(() => setBannerVisibleSeq(null), 2300);
    return () => clearTimeout(t);
  }, [bannerVisibleSeq]);

  // 자동 진행 루프
  useEffect(() => {
    if (!autoPlay || g.isFinal || modal) return;
    // 3D 중계: 현재 장면 재생이 끝난 뒤 다음 진행
    if (view3D && (stageBusy || resultHeld)) return;
    const km = g.getKeyMoment();
    if (pauseOnKey && km && km.key !== ackKey) {
      setAutoPlay(false);
      setAckKey(km.key);
      showToast(`⚡ 승부처 — ${km.reason}`, 'info');
      return;
    }
    const base = view3D ? 260 : SPEED_MS[speed];
    // 공수 교대: 이닝 전환 화면이 뜨고 읽을 시간만큼 기다림
    const delay =
      g.phase === 'HALF_END'
        ? INNING_CARD_HOLD_MS[speed] + INNING_CARD_ENTER_MS[view3D ? 'stage3d' : 'field2d']
        : g.phase === 'PRE_PA'
          ? base * 0.9
          : base;
    const byPa = view3D && broadcastView !== 'pitch3d';
    const t = setTimeout(() => (byPa ? step(() => g.advanceToEndOfPa()) : doAdvance()), delay);
    return () => clearTimeout(t);
  }, [autoPlay, tick, speed, pauseOnKey, ackKey, modal, g, doAdvance, showToast, view3D, stageBusy, resultHeld, broadcastView, step]);

  useEffect(() => {
    if (g.isFinal) setAutoPlay(false);
  }, [tick, g]);

  // 이닝 전환 화면 (표시 전용): 마지막 아웃 장면이 끝난 뒤 띄우고, 다음 이닝이 시작되면 사라짐
  const halfEndReady = g.phase === 'HALF_END' && !(view3D && (stageBusy || resultHeld));
  const [inningCardOn, setInningCardOn] = useState(false);
  useEffect(() => {
    if (!halfEndReady) {
      setInningCardOn(false);
      return;
    }
    const t = setTimeout(() => setInningCardOn(true), INNING_CARD_ENTER_MS[view3D ? 'stage3d' : 'field2d']);
    return () => clearTimeout(t);
  }, [halfEndReady, view3D, g.inning, g.half]);
  useEffect(() => {
    // 첫 공수 교대 때 배경이 늦게 뜨지 않도록 미리 받아 둠
    new Image().src = INNING_STADIUM_IMAGE;
  }, []);

  // 키보드 단축키 (Space: 다음 투구, A: 자동 진행)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal || confirmExit || introOn) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        // 길게 누르고 있을 때 투구가 연달아 넘어가지 않도록 첫 입력만 받음
        if (!g.isFinal && !e.repeat) doAdvance();
      } else if (e.code === 'KeyA' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // 한글 입력 상태에서도 동작하도록 글자가 아닌 키 위치로 판단
        if (!g.isFinal) setAutoPlay((v) => !v);
      } else if (e.code === 'Escape') {
        setTheater(false);
        setMoreControls(false);
        setScorePanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, confirmExit, introOn, g, doAdvance]);

  useEffect(() => {
    // 문자중계 목록 안에서만 최신 줄(맨 위)로 스크롤 — 화면 전체를 움직이지 않음 (3D 중계 화면 가림 방지)
    if (rightTab === 'log') {
      const box = logEndRef.current?.parentElement?.parentElement;
      if (box) box.scrollTop = 0;
    }
  }, [tick, rightTab]);

  // 수비 위치 자동 변경 알림: 잠시 뒤 저절로 닫힘 (같은 내용이 문자중계에 남음)
  const defNoticeSeq = resultHeld ? 0 : (g.defenseChangeNotice?.seq ?? 0);
  useEffect(() => {
    if (defNoticeSeq <= dismissedDefNoticeSeq) return;
    const t = setTimeout(() => setDismissedDefNoticeSeq(defNoticeSeq), 6000);
    return () => clearTimeout(t);
  }, [defNoticeSeq, dismissedDefNoticeSeq]);
  // 더보기 창: 바깥을 누르면 닫힘
  useEffect(() => {
    if (!moreControls) return;
    const onDown = (e: PointerEvent) => {
      if (!dockRef.current?.contains(e.target as Node)) setMoreControls(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [moreControls]);

  const runBatch = (fn: () => void, label: string, holdResult = true) => {
    setAutoPlay(false);
    const prevBannerSeq = g.banner?.seq ?? null;
    step(fn, false, holdResult);
    if (g.banner && g.banner.seq !== prevBannerSeq) {
      setBannerVisibleSeq(g.banner.seq);
    } else {
      setBannerVisibleSeq(null);
    }
    showToast(label, 'info');
  };

  const act = (res: { ok: boolean; message: string }) => {
    showToast(res.message, res.ok ? 'ok' : 'err');
    bump();
  };

  // ─────────────────────────── Derived view data ───────────────────────────
  const awayTeam = g.awayTeam;
  const homeTeam = g.homeTeam;
  const linescore = g.getLinescore();
  const inningCols = Math.max(9, linescore.away.length, linescore.home.length);
  const batterSlot = g.currentBatterSlot;
  const pitcherRt = g.currentPitcher;
  const batSide = g.battingSide;
  const userBat = g.userIsBatting;
  const canAct = g.phase === 'PRE_PA' && !g.autoManageUser;
  const av = g.getTacticAvailability();
  const keyMoment = g.getKeyMoment();
  const displayPitches = g.phase === 'IN_PA' ? g.currentPitches : g.lastPaPitches;
  const lastPitch = displayPitches[displayPitches.length - 1] ?? null;
  const batterIsLefty = batterSlot ? handLabel(batterSlot.player, false) === '좌타' || (handLabel(batterSlot.player, false) === '양타' && handLabel(pitcherRt.player, true) !== '좌투') : false;
  const pitcherStaminaLimit = pitcherRt.line.GS === 1 ? 100 : pitcherRt.player.pitchRole === '롱릴리프' ? 45 : 26;
  const staminaPct = Math.max(0, Math.min(1, 1 - pitcherRt.line.PC / (pitcherStaminaLimit + 12)));
  const awayErrors = g.away.errors;
  const homeErrors = g.home.errors;
  const banner = g.banner && bannerVisibleSeq === g.banner.seq ? g.banner : null;
  const result = g.isFinal ? g.getResult() : null;

  const halfLabel = `${g.inning}회${g.half === 'top' ? '초' : '말'}`;
  const isPost = prepared.ctx.isPostseason;

  // 3D 중계용 읽기 전용 스냅샷 (엔진 상태를 바꾸지 않음)
  const snapshot3d = useMemo(
    () => (view3D ? buildLive3DSnapshot(g, { stadiumName: prepared.ctx.stadiumName, date: prepared.ctx.date, round: prepared.ctx.round }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick, view3D, g]
  );
  const hud3d = useMemo<Live3DHud | null>(() => {
    if (!view3D) return null;
    const p = pitcherRt.player;
    const b = batterSlot?.player ?? null;
    const photo = (pl: Player) => {
      try {
        return resolvePlayerPortraitSync(pl).src;
      } catch {
        return undefined;
      }
    };
    const ps = pitcherSeason(p);
    const bs = b ? batterSeason(b) : null;
    const bLine = b ? g.getBatterLine(batSide, b.id) : undefined;
    const lastLog = [...g.log].reverse().find((l) => l.tone !== 'inning')?.text;
    return {
      pitcherName: `${p.name}${typeof p.uniformNumber === 'number' ? ` #${p.uniformNumber}` : ''}`,
      pitcherSub: `${handLabel(p, true)} · ${pitcherToday(pitcherRt.line)}${ps ? ` · ERA ${ps.era}` : ''}`,
      pitcherPhoto: photo(p),
      batterName: b ? `${b.name}${typeof b.uniformNumber === 'number' ? ` #${b.uniformNumber}` : ''}` : '-',
      batterSub: b ? `${handLabel(b, false)} · ${batterToday(bLine)}${bs ? ` · ${bs.avg} ${bs.hr}홈런` : ''}` : '',
      batterPhoto: b ? photo(b) : undefined,
      lastLog,
      broadcast: (() => {
        const handCode = (pl: Player): 'L' | 'R' | 'S' => {
          const h = handLabel(pl, false);
          return h === '좌타' ? 'L' : h === '양타' ? 'S' : 'R';
        };
        const lineupOf = (side: typeof g.away) =>
          side.activeLineup.map((sl, i) => ({
            order: i + 1,
            id: sl.player.id,
            name: sl.player.name,
            hand: handCode(sl.player),
            avg: batterSeason(sl.player)?.avg ?? '-',
            photo: photo(sl.player),
          }));
        const pst = p.stats as Partial<PitcherStats> | undefined;
        const outs = pst?.outs ?? 0;
        const ph = pst?.H ?? 0;
        const pbb = pst?.BB ?? 0;
        const fullName = (tid: TeamId) => (KBO_TEAMS as Record<string, { name?: string }>)[tid]?.name ?? teamShort(tid);
        return {
          season: Number(String(prepared.ctx.date ?? '').slice(0, 4)) || 2027,
          awayFull: fullName(awayTeam),
          homeFull: fullName(homeTeam),
          lineups: { away: lineupOf(g.away), home: lineupOf(g.home) },
          skipOpening: true, // 경기 시작 라인업 화면에서 이미 소개함
          batter: b
            ? {
                id: b.id,
                name: b.name,
                order: batterSlot ? batterSlot.slotIndex + 1 : null,
                avg: bs?.avg ?? '-',
              }
            : null,
          pitcher: {
            id: p.id,
            name: p.name,
            photo: photo(p),
            era: ps?.era ?? '-.--',
            stats: [
              ['경기', pst?.G ?? 0],
              ['승-패', `${ps?.w ?? 0}-${ps?.l ?? 0}`],
              ['이닝', ps?.ip ?? '0'],
              ['피안타', ph],
              ['볼넷', pbb],
              ['탈삼진', ps?.so ?? 0],
              ['WHIP', outs > 0 ? (((ph + pbb) * 3) / outs).toFixed(2) : '-'],
            ] as [string, string | number][],
          },
        };
      })(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, view3D, g]);

  const logGroups = useMemo(() => {
    const entries = [...g.log].reverse().slice(0, 220);
    return entries;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, g]);

  // 득점 알림 — 3D 장면에서 득점한 순간 표시 (결과 미리 보기 방지)
  useEffect(() => {
    const now = { away: g.awayRuns, home: g.homeRuns };
    if (!announcedRunsRef.current) {
      announcedRunsRef.current = now;
      return;
    }
    if (view3D && resultHeld) return;
    const prev = announcedRunsRef.current;
    const da = now.away - prev.away;
    const dh = now.home - prev.home;
    announcedRunsRef.current = now;
    if (da <= 0 && dh <= 0) return;
    const scoring = da > 0 ? g.awayTeam : g.homeTeam;
    const runs = da > 0 ? da : dh;
    const scoreLine = [...g.log].reverse().find((l) => /득점|홈인|홈런|밀어내기/.test(l.text));
    setScoreAlert({ id: Date.now(), teamId: scoring, runs, away: now.away, home: now.home, text: scoreLine?.text ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, resultHeld, view3D]);
  useEffect(() => {
    if (!scoreAlert) return;
    const t = setTimeout(() => setScoreAlert(null), 3800);
    return () => clearTimeout(t);
  }, [scoreAlert]);

  // 전체 화면 (가로 화면 고정 시도)
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement) && document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      const el = rootRef.current;
      if (!el?.requestFullscreen) {
        showToast('이 브라우저는 전체 화면을 지원하지 않습니다', 'err');
        return;
      }
      await el.requestFullscreen();
      const orient = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
      await orient?.lock?.('landscape').catch(() => undefined);
    } catch {
      showToast('전체 화면으로 전환할 수 없습니다', 'err');
    }
  }, [showToast]);

  // 승부처 작전 카드 — 승부처에서 멈췄을 때 바로 결정
  const showKeyCard =
    Boolean(keyMoment) &&
    !g.isFinal &&
    g.phase === 'PRE_PA' &&
    !g.autoManageUser &&
    !autoPlay &&
    !modal &&
    keyMoment!.key === ackKey &&
    dismissedKmKey !== keyMoment!.key &&
    !(view3D && (stageBusy || resultHeld));

  const inningTeam = (id: TeamId, runs: number) => ({ id, name: teamShort(id), color: teamColor(id), runs });
  const inningTransition = (
    <AnimatePresence>
      {inningCardOn && g.phase === 'HALF_END' && (
        <InningTransition
          key={`${g.inning}-${g.half}`}
          next={getNextHalf(g.inning, g.half)}
          endedLabel={halfLabel}
          away={inningTeam(awayTeam, g.awayRuns)}
          home={inningTeam(homeTeam, g.homeRuns)}
          stadiumName={prepared.ctx.stadiumName}
          autoPlaying={autoPlay}
          onContinue={doAdvance}
        />
      )}
    </AnimatePresence>
  );

  // ─────────────────────────── Render helpers ───────────────────────────
  function scoringTeamId(t: string): TeamId {
    return t as TeamId;
  }

  /** 승부처 작전 카드 — 투수 교체 / 대타 / 그대로 진행 등 바로 선택 */
  function renderKeyMomentCard(inStage: boolean) {
    if (!keyMoment) return null;
    const close = () => setDismissedKmKey(keyMoment.key);
    const btn = 'px-3 py-2 rounded-lg text-[12px] font-black inline-flex items-center gap-1.5 border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed';
    return (
      <div
        className={`${inStage ? 'absolute left-1/2 top-[18%] -translate-x-1/2 z-40' : 'fixed left-1/2 -translate-x-1/2 bottom-[150px] z-[45]'} w-[min(94vw,460px)]`}
        data-testid="live-keymoment-card"
      >
        <div className="rounded-2xl border border-amber-300/60 bg-[#0b1424]/95 backdrop-blur shadow-2xl p-3.5 space-y-2.5 animate-[fadeIn_.25s_ease-out]">
          <div className="flex items-center gap-1.5 text-amber-300 text-[13px] font-black">
            <Zap className="w-4 h-4" /> 승부처 — {keyMoment.reason}
          </div>
          <div className="text-[11.5px] text-slate-300">
            {halfLabel} · {g.outs}아웃 · {teamShort(awayTeam)} {g.awayRuns} : {g.homeRuns} {teamShort(homeTeam)} —{' '}
            {userBat ? `타석 ${batterSlot?.player.name ?? '-'}` : `투수 ${pitcherRt.player.name} (${pitcherRt.line.PC}구)`}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {userBat ? (
              <>
                <button type="button" className={`${btn} bg-violet-500/25 border-violet-400/40 text-white`} onClick={() => { close(); setModal({ type: 'pinch_hit' }); }}>
                  <UserPlus className="w-4 h-4" /> 대타
                </button>
                <button type="button" disabled={!(g.base1 || g.base2 || g.base3)} className={`${btn} bg-violet-500/25 border-violet-400/40 text-white`} onClick={() => { close(); setModal({ type: 'pinch_run' }); }}>
                  <Repeat2 className="w-4 h-4" /> 대주자
                </button>
                <button type="button" disabled={!av.sacBunt} className={`${btn} bg-white/5 border-white/15 text-white`} onClick={() => { close(); act(g.setOffenseTactic('sac_bunt')); }}>
                  희생번트
                </button>
              </>
            ) : (
              <>
                <button type="button" className={`${btn} bg-violet-500/25 border-violet-400/40 text-white`} onClick={() => { close(); setModal({ type: 'pitcher' }); }}>
                  <Repeat2 className="w-4 h-4" /> 투수 교체
                </button>
                <button type="button" className={`${btn} bg-white/5 border-white/15 text-white`} onClick={() => { close(); step(() => act(g.intentionalWalk())); }}>
                  <ChevronRight className="w-4 h-4" /> 고의사구
                </button>
                <button type="button" disabled={!av.infieldIn} className={`${btn} bg-white/5 border-white/15 text-white`} onClick={() => { close(); act(g.setDefenseAlignment('infield_in')); }}>
                  전진 수비
                </button>
              </>
            )}
            <button type="button" className={`${btn} bg-amber-400 border-amber-300 text-slate-950 ml-auto`} onClick={close}>
              그대로 진행
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tacticBtn = (t: LiveOffenseTactic, enabled: boolean) => (
    <button
      key={t}
      type="button"
      disabled={!canAct || !userBat || !enabled}
      onClick={() => act(g.setOffenseTactic(t))}
      className={`px-2.5 py-1.5 rounded-lg text-[13px] font-extrabold border transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
        g.offenseTactic === t && userBat
          ? 'bg-amber-400 text-slate-950 border-amber-300'
          : 'bg-white/5 text-slate-100 border-white/10 hover:bg-white/10'
      }`}
    >
      {LIVE_TACTIC_LABEL[t]}
    </button>
  );

  const alignBtn = (a: LiveDefenseAlignment, enabled: boolean) => (
    <button
      key={a}
      type="button"
      disabled={!canAct || userBat || !enabled}
      onClick={() => act(g.setDefenseAlignment(a))}
      className={`px-2.5 py-1.5 rounded-lg text-[13px] font-extrabold border transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${
        g.defenseAlignment === a && !userBat
          ? 'bg-sky-400 text-slate-950 border-sky-300'
          : 'bg-white/5 text-slate-100 border-white/10 hover:bg-white/10'
      }`}
    >
      {LIVE_ALIGNMENT_LABEL[a]}
    </button>
  );

  const renderPlayerCard = (p: Player, mode: 'pitcher' | 'batter') => {
    if (mode === 'pitcher') {
      const ss = pitcherSeason(p);
      return (
        <div className="flex items-start gap-2.5 min-w-0">
          <PlayerPortrait player={p} season={season} size="sm" showSourceTag={false} />
          <div className="min-w-0 flex-1">
            <div className="pc-line text-[10px] font-bold text-slate-400 flex items-center gap-1">
              <span className="shrink-0 w-2 h-2 rounded-full" style={{ background: teamColor(g.fieldingSide.teamId) }} />
              {teamShort(g.fieldingSide.teamId)} · 투수 · {handLabel(p, true)}
              {typeof p.uniformNumber === 'number' ? ` · #${p.uniformNumber}` : ''}
            </div>
            <div className="text-base sm:text-lg font-black text-white truncate">{p.name}</div>
            <div className="pc-line text-[11px] text-slate-300 font-semibold">{pitcherToday(pitcherRt.line)}</div>
            <div className="pc-line text-[10px] text-slate-400">
              {ss ? `시즌 ${ss.era} · ${ss.w}승 ${ss.l}패${ss.sv ? ` ${ss.sv}세` : ''}${ss.hld ? ` ${ss.hld}홀드` : ''} · ${ss.so}K` : '시즌 기록 없음'}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.round(staminaPct * 100)}%`,
                    background: staminaPct > 0.5 ? '#22c55e' : staminaPct > 0.25 ? '#facc15' : '#ef4444',
                  }}
                />
              </div>
              <span className="text-[11px] font-black text-white tabular-nums">{pitcherRt.line.PC}구</span>
            </div>
          </div>
        </div>
      );
    }
    const ss = batterSeason(p);
    const line = g.getBatterLine(batSide, p.id);
    return (
      <div className="flex items-start gap-2.5 min-w-0 flex-row-reverse text-right">
        <PlayerPortrait player={p} season={season} size="sm" showSourceTag={false} />
        <div className="min-w-0 flex-1">
          <div className="pc-line text-[10px] font-bold text-slate-400 flex items-center justify-end gap-1">
            {teamShort(batSide.teamId)} · {batterSlot ? `${batterSlot.slotIndex + 1}번 ${LIVE_POSITION_LABEL[batterSlot.pos] ?? batterSlot.pos}` : ''} · {handLabel(p, false)}
            <span className="w-2 h-2 rounded-full" style={{ background: teamColor(batSide.teamId) }} />
          </div>
          <div className="text-base sm:text-lg font-black text-white truncate">{p.name}</div>
          <div className="pc-line text-[11px] text-slate-300 font-semibold">{batterToday(line)}</div>
          <div className="pc-line text-[10px] text-slate-400">
            {ss ? `시즌 타율 ${ss.avg} · ${ss.hr}홈런 · ${ss.rbi}타점 · OPS ${ss.ops}` : '시즌 기록 없음'}
          </div>
        </div>
      </div>
    );
  };

  // 박스스코어 좌·우타 표기용: 경기 중 한 번이라도 라인업·벤치에 있던 선수 정보 (교체돼 나간 선수 포함)
  const seenPlayers = seenPlayersRef.current;
  for (const sd of [g.away, g.home]) {
    for (const s of sd.activeLineup) seenPlayers.set(s.player.id, s.player);
    for (const p of sd.benchPool) if (!seenPlayers.has(p.id)) seenPlayers.set(p.id, p);
    for (const p of sd.manualBench ?? []) if (!seenPlayers.has(p.id)) seenPlayers.set(p.id, p);
  }
  const batSideShort = (playerId: string): string | null => {
    const p = seenPlayers.get(playerId);
    if (!p) return null;
    const h = handLabel(p, false);
    return h.startsWith('좌') ? '좌' : h.startsWith('양') ? '양' : '우';
  };
  const nameButton = (id: string, name: string) => (
    <button type="button" className="hover:underline underline-offset-2 cursor-pointer" onClick={() => setModal({ type: 'player', playerId: id })}>
      {name}
    </button>
  );
  const renderBoxScore = (side: typeof g.away) => {
    const lines = side.batterOrder.map((id) => side.batterMap.get(id)!).filter(Boolean);
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-black text-white">
          <TeamLogo teamId={side.teamId} size="xs" />
          {teamShort(side.teamId)}
        </div>
        <table className="w-full text-[11px] tabular-nums">
          <thead className="text-slate-400">
            <tr>
              <th className="text-left font-bold py-0.5">타자</th>
              <th className="font-bold">타수</th>
              <th className="font-bold">안타</th>
              <th className="font-bold">타점</th>
              <th className="font-bold">득점</th>
              <th className="font-bold">볼넷</th>
              <th className="font-bold">삼진</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.playerId} className={`border-t border-white/5 ${side.removedIds.has(l.playerId) ? 'text-slate-500' : 'text-slate-200'}`}>
                <td className="py-0.5 text-left">
                  <span className="text-slate-500 mr-1">{l.battingOrder}</span>
                  {l.isSubstitute ? <span className="text-violet-300 mr-0.5">↳</span> : null}
                  {nameButton(l.playerId, l.name)}
                  <span className="text-slate-500 ml-1">
                    {l.position}
                    {(() => {
                      const h = batSideShort(l.playerId);
                      return h ? <span className={h === '좌' ? 'text-sky-300' : h === '양' ? 'text-violet-300' : 'text-amber-200'}>/{h}</span> : null;
                    })()}
                  </span>
                </td>
                <td className="text-center">{l.AB}</td>
                <td className="text-center">{l.H}</td>
                <td className="text-center">{l.RBI}</td>
                <td className="text-center">{l.R}</td>
                <td className="text-center">{l.BB}</td>
                <td className="text-center">{l.SO}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full text-[11px] tabular-nums">
          <thead className="text-slate-400">
            <tr>
              <th className="text-left font-bold py-0.5">투수</th>
              <th className="font-bold">이닝</th>
              <th className="font-bold">피안타</th>
              <th className="font-bold">실점</th>
              <th className="font-bold">자책</th>
              <th className="font-bold">볼넷</th>
              <th className="font-bold">삼진</th>
              <th className="font-bold">투구</th>
            </tr>
          </thead>
          <tbody>
            {side.pitchers.map((pr) => (
              <tr key={pr.player.id} className="border-t border-white/5 text-slate-200">
                <td className="py-0.5 text-left">
                  {nameButton(pr.player.id, pr.player.name)}
                  {pr.line.W ? <span className="ml-1 text-emerald-300">승</span> : null}
                  {pr.line.L ? <span className="ml-1 text-rose-300">패</span> : null}
                  {pr.line.SV ? <span className="ml-1 text-sky-300">세</span> : null}
                  {pr.line.HLD ? <span className="ml-1 text-amber-300">홀</span> : null}
                </td>
                <td className="text-center">{fmtIp(pr.line.outs)}</td>
                <td className="text-center">{pr.line.H}</td>
                <td className="text-center">{pr.line.R}</td>
                <td className="text-center">{pr.line.ER}</td>
                <td className="text-center">{pr.line.BB}</td>
                <td className="text-center">{pr.line.SO}</td>
                <td className="text-center">{pr.line.PC}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderLineupPanel = () => {
    const side = g.userSide;
    const bench = g.getAvailableBench(side);
    return (
      <div className="space-y-3 text-[11px]">
        <div>
          <div className="font-black text-white mb-1">우리 팀 라인업</div>
          {side.activeLineup.map((s, i) => {
            const line = side.batterMap.get(s.player.id);
            const isUp = side === g.battingSide && batterSlot?.player.id === s.player.id;
            return (
              <div key={s.player.id} className={`flex items-center justify-between py-0.5 px-1 rounded ${isUp ? 'bg-amber-400/15 text-amber-200' : 'text-slate-200'}`}>
                <span>
                  <span className="text-slate-500 mr-1">{i + 1}</span>
                  {nameButton(s.player.id, s.player.name)}
                  <span className="text-slate-500 ml-1">{s.pos}</span>
                </span>
                <span className="text-slate-400 tabular-nums">{line ? `${line.AB}-${line.H}${line.RBI ? ` ${line.RBI}타점` : ''}` : ''}</span>
              </div>
            );
          })}
        </div>
        <div>
          <div className="font-black text-white mb-1">벤치 ({bench.length})</div>
          <div className="flex flex-wrap gap-1">
            {bench.map((b) => (
              <span key={b.id} className="px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                {nameButton(b.id, b.name)} <span className="text-slate-500">{b.position}</span>
              </span>
            ))}
            {bench.length === 0 && <span className="text-slate-500">남은 야수 없음</span>}
          </div>
        </div>
      </div>
    );
  };

  const renderBullpenPanel = () => {
    const pen = g.getBullpen(g.userSide);
    return (
      <div className="text-[11px]">
        <div>
          <div className="font-black text-white mb-1">우리 팀 불펜 ({pen.length})</div>
          {pen.map(({ player: r, used }) => (
            <div key={r.id} className={`flex items-center justify-between py-0.5 px-1 ${used ? 'text-slate-500 line-through' : 'text-slate-200'}`}>
              <span>
                {nameButton(r.id, r.name)} <span className="text-slate-500">{r.pitchRole ?? '불펜'}</span>
              </span>
              <span className="text-slate-400">
                {pitcherRestLabel(r, prepared.ctx.date, prepared.ctx.round)} · 피로 {Math.round(r.fatigue ?? 0)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // 결과가 드러나는 표시 묶음 — 3D 장면이 결과 순간에 이르기 전에는 직전 묶음을 그대로 보여 줌
  const renderScoreTable = () => (
            <table className="w-full text-[11px] tabular-nums">
              <thead>
                <tr className="text-slate-500">
                  <th className="text-left font-bold px-1">팀</th>
                  {Array.from({ length: inningCols }).map((_, i) => (
                    <th key={i} className={`font-bold w-6 ${g.inning === i + 1 && !g.isFinal ? 'text-amber-300' : ''}`}>
                      {i + 1}
                    </th>
                  ))}
                  <th className="font-black text-white w-7">R</th>
                  <th className="font-bold w-7">H</th>
                  <th className="font-bold w-7">E</th>
                </tr>
              </thead>
              <tbody>
                {([
                  [awayTeam, linescore.away, g.awayRuns, g.awayHits, awayErrors],
                  [homeTeam, linescore.home, g.homeRuns, g.homeHits, homeErrors],
                ] as const).map(([tid, inn, r, h, e]) => (
                  <tr key={tid} className="text-slate-200">
                    <td className="text-left font-black px-1 whitespace-nowrap">{teamShort(tid)}</td>
                    {Array.from({ length: inningCols }).map((_, i) => (
                      <td key={i} className={`text-center ${inn[i] ? 'font-black text-white' : ''} ${g.inning === i + 1 && !g.isFinal ? 'bg-white/8' : ''}`}>
                        {inn[i] === undefined ? '' : inn[i] === null ? 'X' : inn[i]}
                      </td>
                    ))}
                    <td className="text-center font-black text-[13px] text-white">{r}</td>
                    <td className="text-center">{h}</td>
                    <td className="text-center">{e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
  );
  const livePanels: ResultPanels = {
    scoreTable: renderScoreTable(),
    recentLog: logGroups.slice(0, 1),
    strip: (
      <div className="h-full flex items-stretch gap-1.5 [&_.pc-line]:truncate">
        <button type="button" title="투수 상세 기록" onClick={() => setModal({ type: 'player', playerId: pitcherRt.player.id })} className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0a1424] hover:bg-[#0f1c33] px-2.5 py-1.5 text-left cursor-pointer">
          {renderPlayerCard(pitcherRt.player, 'pitcher')}
        </button>
        <div className="shrink-0 rounded-lg border border-white/10 bg-[#0a1424] px-2 py-1.5 flex items-stretch gap-2.5">
          <StrikeZone pitches={[...displayPitches]} batterIsLefty={batterIsLefty} dim={g.phase !== 'IN_PA'} className="h-full w-auto" />
          <div className="w-[214px] flex flex-col">
            <div className="flex justify-between gap-2 text-[11px] font-bold text-slate-400 whitespace-nowrap">
              <span>{g.phase === 'IN_PA' ? '현재 타석' : '직전 타석'} {displayPitches.length}구</span>
              <span className="truncate">다음 {g.onDeckSlot?.player.name ?? '-'}</span>
            </div>
            <div className="mt-0.5 grid grid-rows-4 grid-flow-col auto-cols-fr gap-x-2 gap-y-0.5">
              {displayPitches.slice(-8).map((p) => (
                <div key={p.id} className="flex items-center gap-1 text-[11px] whitespace-nowrap overflow-hidden" title={`${p.label} · ${p.velocityKmh}km/h ${p.pitchType}`}>
                  <span className="w-4 h-4 shrink-0 rounded-full text-[9px] font-black text-slate-950 flex items-center justify-center" style={{ background: pitchColor(p) }}>
                    {p.paSeq}
                  </span>
                  <span className="text-slate-200 font-bold tabular-nums">{p.velocityKmh}</span>
                  <span className="text-slate-400 truncate">{p.pitchType}</span>
                </div>
              ))}
              {displayPitches.length === 0 && <div className="text-[11px] text-slate-500">투구 대기 중</div>}
            </div>
          </div>
        </div>
        {batterSlot ? (
          <button type="button" title="타자 상세 기록" onClick={() => setModal({ type: 'player', playerId: batterSlot.player.id })} className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0a1424] hover:bg-[#0f1c33] px-2.5 py-1.5 text-right cursor-pointer">
            {renderPlayerCard(batterSlot.player, 'batter')}
          </button>
        ) : (
          <div className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0a1424]" />
        )}
      </div>
    ),
    matchup: (
      <>
          <div className="rounded-xl border border-white/10 bg-[#0a1424] p-3">
            <div className="grid grid-cols-2 gap-3">
              {renderPlayerCard(pitcherRt.player, 'pitcher')}
              {batterSlot ? renderPlayerCard(batterSlot.player, 'batter') : <div />}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
              <span>{halfLabel} · {g.outs}아웃</span>
              <span>다음 타자: {g.onDeckSlot?.player.name ?? '-'}</span>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0a1424] p-3">
            <div className="flex items-start gap-3">
              <div className="w-[48%] shrink-0">
                <StrikeZone pitches={[...displayPitches]} batterIsLefty={batterIsLefty} dim={g.phase !== 'IN_PA'} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] text-slate-400 font-bold">{g.phase === 'IN_PA' ? '현재 타석' : '직전 타석'} · 마지막 투구</div>
                {lastPitch ? (
                  <>
                    <div className="text-3xl font-black tabular-nums leading-tight" style={{ color: pitchColor(lastPitch) }}>
                      {lastPitch.velocityKmh}
                      <span className="text-sm text-slate-300 ml-1">km/h</span>
                    </div>
                    <div className="text-sm font-black text-white">{lastPitch.pitchType} · {lastPitch.label}</div>
                  </>
                ) : (
                  <div className="text-sm text-slate-500 mt-1">투구 대기 중</div>
                )}
                <div className="mt-2 space-y-0.5 max-h-36 overflow-y-auto pr-1">
                  {displayPitches.map((p) => (
                    <div key={p.id} className="flex items-center gap-1.5 text-[11px]">
                      <span className="w-4 h-4 rounded-full text-[9px] font-black text-slate-950 flex items-center justify-center" style={{ background: pitchColor(p) }}>
                        {p.paSeq}
                      </span>
                      <span className="text-slate-200 font-semibold w-14">{p.label}</span>
                      <span className="text-slate-400">{p.velocityKmh}km {p.pitchType}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
      </>
    ),
    log: (
              <div className="space-y-0.5">
                <div ref={logEndRef} />
                {logGroups.map((l: LiveLogEntry) => (
                  <div key={l.id} className={LOG_TONE_CLASS[l.tone] ?? 'text-slate-200'}>
                    {l.text}
                  </div>
                ))}
              </div>
    ),
    box: (
              <div className="space-y-4">
                {renderScoreTable()}
                {renderBoxScore(g.away)}
                {renderBoxScore(g.home)}
              </div>
    ),
    lineup: renderLineupPanel(),
    bullpen: renderBullpenPanel(),
  };
  latestPanelsRef.current = livePanels;
  const holding = view3D && resultHeld;
  // 우승이 확정된 경기: 결과 창이 세레머니를 덮지 않도록 끝날 때까지 기다림
  const ceremonyOn = view3D && g.isFinal && Boolean(snapshot3d?.champion) && !ceremonyDone;
  const skipCeremony = () => {
    setCeremonyDone(true);
    setShowFinal(true);
  };
  if (!holding || !frozenPanelsRef.current) frozenPanelsRef.current = livePanels;
  const panels = frozenPanelsRef.current;
  const recentLog = panels.recentLog;

  // ─────────────────────────── Modals ───────────────────────────
  const renderModal = () => {
    if (!modal) return null;
    const side = g.userSide;
    let title = '';
    let body: React.ReactNode = null;
    const close = () => {
      setModal(null);
      setPinchRunBase(null);
    };

    if (modal.type === 'player') {
      const p = seenPlayers.get(modal.playerId) ?? g.lookupPlayer(modal.playerId);
      if (!p) return null;
      title = p.name;
      const sd = [g.away, g.home].find((x) => x.batterMap.has(p.id) || x.pitchers.some((r) => r.player.id === p.id));
      const pr = sd?.pitchers.find((r) => r.player.id === p.id);
      const ps = pitcherSeason(p);
      const bs = batterSeason(p);
      const cells: [string, string | number][] = ps
        ? [['평균자책', ps.era], ['승-패', `${ps.w}-${ps.l}`], ['이닝', ps.ip], ['탈삼진', ps.so], ['세이브', ps.sv], ['홀드', ps.hld]]
        : bs
          ? [['타율', bs.avg], ['OPS', bs.ops], ['홈런', bs.hr], ['타점', bs.rbi], ['도루', bs.sb]]
          : [];
      const today = pr ? pitcherToday(pr.line) : sd?.batterMap.has(p.id) ? batterToday(sd.batterMap.get(p.id)) : null;
      body = (
        <div className="space-y-3" data-testid="live-player-detail">
          <div className="flex items-center gap-3">
            <PlayerPortrait player={p} season={season} size="md" showSourceTag={false} />
            <div className="min-w-0 text-[13px] text-slate-300">
              <div className="font-bold text-white">
                {ps ? `투수 · ${p.pitchRole ?? '불펜'}` : getEffectiveHitterPrimaryPosition(p)} · {handLabel(p, Boolean(ps))}
                {typeof p.uniformNumber === 'number' ? ` · #${p.uniformNumber}` : ''}
              </div>
              <div>종합 능력 {Math.round(p.ability)} · 피로 {Math.round(p.fatigue ?? 0)}</div>
              {ps && <div>{pitcherRestLabel(p, prepared.ctx.date, prepared.ctx.round)}</div>}
            </div>
          </div>
          {/* 3D 장면이 끝나기 전에는 오늘 기록을 보이지 않음 (결과 미리 보기 방지) */}
          {today && !holding && <div className="rounded-lg bg-white/5 px-3 py-2 text-[13px] font-semibold text-white">오늘 {today}</div>}
          {cells.length > 0 ? (
            <div className="grid grid-cols-3 gap-1.5">
              {cells.map(([k, v]) => (
                <div key={k} className="rounded-lg bg-white/5 px-2 py-1.5 text-center">
                  <div className="text-[11px] text-slate-400">{k}</div>
                  <div className="text-base font-black tabular-nums text-white">{v}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[13px] text-slate-400">시즌 기록 없음</div>
          )}
        </div>
      );
    } else if (modal.type === 'pitcher') {
      title = '투수 교체';
      const pen = g.getBullpen(side);
      body = (
        <div className="space-y-1.5">
          {pen.map(({ player: r, used }) => {
            const ss = pitcherSeason(r);
            return (
              <button
                key={r.id}
                type="button"
                disabled={used || Boolean(r.injury)}
                onClick={() => {
                  act(g.changePitcher(r.id));
                  close();
                }}
                className="w-full flex items-center gap-3 p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed text-left cursor-pointer"
              >
                <PlayerPortrait player={r} season={season} size="xs" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-white">
                    {r.name} <span className="text-[11px] text-amber-300 font-bold">{r.pitchRole ?? '불펜'}</span>
                    <span className="text-[11px] text-slate-400 font-semibold ml-1">{handLabel(r, true)}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {ss ? `평균자책 ${ss.era} · ${ss.ip}이닝 · ${ss.so}K${ss.sv ? ` · ${ss.sv}세이브` : ''}${ss.hld ? ` · ${ss.hld}홀드` : ''}` : '시즌 기록 없음'}
                  </div>
                </div>
                <div className="text-right text-[11px]">
                  <div className="font-black text-white">OVR {Math.round(r.ability)}</div>
                  <div className="text-sky-300" data-testid="live-bullpen-rest">
                    {pitcherRestLabel(r, prepared.ctx.date, prepared.ctx.round)}
                  </div>
                  <div className={(r.fatigue ?? 0) >= 55 ? 'text-rose-300' : 'text-slate-400'}>
                    피로 {Math.round(r.fatigue ?? 0)}
                    {(r.consecutivePitchDays ?? 0) > 0 ? ` · 연투 ${r.consecutivePitchDays}일` : ''}
                  </div>
                  {used && <div className="text-slate-500">등판 완료</div>}
                </div>
              </button>
            );
          })}
        </div>
      );
    } else if (modal.type === 'pinch_hit') {
      title = `대타 기용 — ${batterSlot?.player.name ?? ''} 타석`;
      const bench = g.getAvailableBench(side);
      const vsLefty = handLabel(pitcherRt.player, true) === '좌투';
      body = (
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-400 mb-1">상대 투수 {pitcherRt.player.name} ({handLabel(pitcherRt.player, true)}) — {vsLefty ? '우타자' : '좌타자'}가 상대적으로 유리합니다.</div>
          {bench.map((b) => {
            const ss = batterSeason(b);
            const hand = handLabel(b, false);
            const favorable = vsLefty ? hand !== '좌타' : hand !== '우타';
            const catcherStatus = g.getPinchHitCatcherStatus(b.id);
            const blocked = catcherStatus === 'BLOCKED';
            return (
              <button
                key={b.id}
                type="button"
                disabled={blocked}
                onClick={() => {
                  act(g.pinchHit(b.id));
                  close();
                }}
                className="w-full flex items-center gap-3 p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 text-left cursor-pointer"
              >
                <PlayerPortrait player={b} season={season} size="xs" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-white">
                    {b.name} <span className="text-[11px] text-slate-400 font-semibold">{getEffectiveHitterPrimaryPosition(b)} · {hand}</span>
                    {favorable && <span className="ml-1 text-[10px] px-1 rounded bg-emerald-500/20 text-emerald-300 font-bold">매치업 유리</span>}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {ss ? `타율 ${ss.avg} · ${ss.hr}홈런 · OPS ${ss.ops}` : '시즌 기록 없음'}
                    {blocked
                      ? ' · 남은 백업 포수 없음'
                      : catcherStatus === 'NEEDS_BACKUP_CATCHER'
                        ? ' · 다음 수비 때 백업 포수 자동 투입'
                        : ''}
                  </div>
                </div>
                <div className="text-right text-[11px] font-black text-white">OVR {Math.round(b.ability)}</div>
              </button>
            );
          })}
          {bench.length === 0 && <div className="text-xs text-slate-400">기용 가능한 벤치 야수가 없습니다.</div>}
        </div>
      );
    } else if (modal.type === 'pinch_run') {
      title = '대주자 기용';
      const runners: { base: 1 | 2 | 3; name: string }[] = [];
      if (g.base1) runners.push({ base: 1, name: g.lookupPlayer(g.base1.batterId)?.name ?? '' });
      if (g.base2) runners.push({ base: 2, name: g.lookupPlayer(g.base2.batterId)?.name ?? '' });
      if (g.base3) runners.push({ base: 3, name: g.lookupPlayer(g.base3.batterId)?.name ?? '' });
      const selBase = pinchRunBase ?? runners[0]?.base ?? null;
      const bench = [...g.getAvailableBench(side)].sort(
        (a, b) => (b.ootpRatings?.baserunning?.speed ?? 50) - (a.ootpRatings?.baserunning?.speed ?? 50)
      );
      body = (
        <div className="space-y-2">
          <div className="flex gap-1.5">
            {runners.map((r) => (
              <button
                key={r.base}
                type="button"
                onClick={() => setPinchRunBase(r.base)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${selBase === r.base ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-white/5 text-white border-white/10'}`}
              >
                {r.base}루 {r.name}
              </button>
            ))}
          </div>
          {selBase &&
            bench.map((b) => {
              const ss = batterSeason(b);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    act(g.pinchRun(selBase, b.id));
                    close();
                  }}
                  className="w-full flex items-center gap-3 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-left cursor-pointer"
                >
                  <PlayerPortrait player={b} season={season} size="xs" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-black text-white">
                      {b.name} <span className="text-[11px] text-slate-400 font-semibold">{getEffectiveHitterPrimaryPosition(b)}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">시즌 도루 {ss?.sb ?? 0}</div>
                  </div>
                  <div className="text-right text-[11px]">
                    <div className="font-black text-white">주력 {Math.round(b.ootpRatings?.baserunning?.speed ?? 50)}</div>
                    <div className="text-slate-400">도루 {Math.round(b.ootpRatings?.baserunning?.stealAbility ?? 50)}</div>
                  </div>
                </button>
              );
            })}
        </div>
      );
    } else if (modal.type === 'pos_swap') {
      title = '수비 위치 변경';
      const mySide = g.userSide;
      const slots = mySide.activeLineup.map((s, i) => ({ ...s, idx: i })).filter((s) => s.pos !== 'SP');
      const sel = modal.slotIdx;
      body = (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-400">
            {sel === undefined
              ? '위치를 바꿀 첫 번째 야수를 고르세요. (대주자·대타로 들어온 선수를 다른 수비 위치로 옮길 때 사용)'
              : mySide.activeLineup[sel].pos === 'DH'
                ? `지명타자 ${mySide.activeLineup[sel].player.name}이(가) 들어갈 수비 위치를 고르세요. 그 자리 야수는 교체되고 투수가 그 타순에서 타격합니다(지명타자 해제).`
                : `${mySide.activeLineup[sel].player.name}(${mySide.activeLineup[sel].pos})와 위치를 맞바꿀 야수를 고르세요.`}
          </div>
          {slots.map((s) => {
            const isSel = sel === s.idx;
            const target = sel !== undefined ? mySide.activeLineup[sel] : null;
            const profHere = Math.round(getPositionProficiency(s.player, s.pos));
            const profIfSwap = target && !isSel ? Math.round(getPositionProficiency(s.player, target.pos)) : null;
            const targetIfSwap = target && !isSel ? Math.round(getPositionProficiency(target.player, s.pos)) : null;
            return (
              <button
                key={s.player.id}
                type="button"
                onClick={() => {
                  if (sel === undefined || isSel) {
                    setModal({ type: 'pos_swap', slotIdx: isSel ? undefined : s.idx });
                    return;
                  }
                  act(g.swapDefensivePositions(sel, s.idx));
                  close();
                }}
                className={`w-full flex items-center gap-3 p-2 rounded-lg text-left cursor-pointer ${isSel ? 'bg-sky-500/25 border border-sky-400/50' : 'bg-white/5 hover:bg-white/10'}`}
              >
                <PlayerPortrait player={s.player} season={season} size="xs" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-white">
                    {s.player.name} <span className="text-[11px] text-slate-400 font-semibold">현재 {s.pos} · 주 포지션 {s.player.position}</span>
                  </div>
                </div>
                <div className="text-right text-[11px] font-bold">
                  <div className={profHere >= 70 ? 'text-emerald-300' : profHere >= 50 ? 'text-amber-300' : 'text-rose-300'}>숙련도 {profHere}</div>
                  {profIfSwap !== null && target && (
                    <div className="text-slate-400">
                      교환 시 {target.pos} {profIfSwap} / {target.player.name} {s.pos} {targetIfSwap}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      );
    } else if (modal.type === 'def_sub') {
      title = '대수비 기용';
      const defSide = g.fieldingSide;
      const slots = defSide.activeLineup.map((s, i) => ({ ...s, idx: i })).filter((s) => s.pos !== 'DH');
      const sel = modal.slotIdx;
      const selSlot = sel !== undefined ? defSide.activeLineup[sel] : null;
      const bench = g.getAvailableBench(defSide);
      body = (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => (
              <button
                key={s.player.id}
                type="button"
                onClick={() => setModal({ type: 'def_sub', slotIdx: s.idx })}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${sel === s.idx ? 'bg-sky-400 text-slate-950 border-sky-300' : 'bg-white/5 text-white border-white/10'}`}
              >
                {s.pos} {s.player.name}
              </button>
            ))}
          </div>
          {selSlot &&
            [...bench]
              .sort((a, b) => getPositionProficiency(b, selSlot.pos) - getPositionProficiency(a, selSlot.pos))
              .map((b) => {
                const prof = Math.round(getPositionProficiency(b, selSlot.pos));
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={selSlot.pos === 'C' && prof < 45}
                    onClick={() => {
                      act(g.defensiveSub(sel!, b.id));
                      close();
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <PlayerPortrait player={b} season={season} size="xs" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-black text-white">
                        {b.name} <span className="text-[11px] text-slate-400 font-semibold">주 포지션 {getEffectiveHitterPrimaryPosition(b)}</span>
                      </div>
                    </div>
                    <div className={`text-right text-[11px] font-black ${prof >= 70 ? 'text-emerald-300' : prof >= 50 ? 'text-amber-300' : 'text-rose-300'}`}>
                      {selSlot.pos} 숙련도 {prof}
                    </div>
                  </button>
                );
              })}
        </div>
      );
    }

    return (
      <div className="ui-popup fixed inset-0 z-[95] bg-black/70 flex items-center justify-center p-3" onClick={close}>
        <div className="w-full max-w-lg max-h-[82vh] overflow-y-auto rounded-2xl bg-[#0b1424] border border-white/10 shadow-2xl p-4" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-black text-white">{title}</div>
            <button type="button" onClick={close} className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {body}
        </div>
      </div>
    );
  };

  const introSide = (side: typeof g.away, teamId: TeamId, label: string, starter: Player): IntroSide => {
    const ps = pitcherSeason(starter);
    return {
      teamId,
      label,
      pitcher: starter,
      pitcherNote: `${handLabel(starter, true)}${ps ? ` · ${ps.w}승 ${ps.l}패 · ${ps.era}` : ''}`,
      lineup: side.activeLineup.slice(0, 9).map((s) => {
        const bs = batterSeason(s.player);
        return { player: s.player, pos: LIVE_POSITION_LABEL[s.pos] ?? s.pos, note: bs ? `${bs.avg} · ${bs.hr}홈런` : handLabel(s.player, false) };
      }),
    };
  };
  const renderIntro = () => (
    <LiveGameIntro
      key="intro"
      title={`${teamShort(awayTeam)} 대 ${teamShort(homeTeam)}`}
      sub={[prepared.ctx.date, prepared.ctx.stadiumName, `${prepared.ctx.weather.condition} ${prepared.ctx.weather.tempC}°C`, series ? `${series.totalGames}연전 ${series.gameNo}차전` : ''].filter(Boolean).join(' · ')}
      away={introSide(g.away, awayTeam, '원정', g.away.currentPitcher.player)}
      home={introSide(g.home, homeTeam, '홈', g.home.currentPitcher.player)}
      onStart={() => setIntroOn(false)}
    />
  );

  const renderFinal = () => {
    if (!result || !showFinal) return null;
    const mvp = pickGameMvp(result, awayTeam, homeTeam);
    const allP = [...result.awayPitchers, ...result.homePitchers];
    const win = allP.find((p) => p.W);
    const loss = allP.find((p) => p.L);
    const save = allP.find((p) => p.SV);
    const topBatters = [...result.awayBatters, ...result.homeBatters]
      .sort((a, b) => b.HR * 4 + b.RBI * 2 + b.H - (a.HR * 4 + a.RBI * 2 + a.H))
      .slice(0, 3);
    return (
      <div className="ui-popup fixed inset-0 z-[96] bg-black/75 flex items-center justify-center p-3">
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-full max-w-xl max-h-[94dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#070d19] shadow-2xl"
        >
          <LiveFinalHero result={result} awayTeam={awayTeam} homeTeam={homeTeam} userTeam={userTeam} mvp={mvp} mvpPlayer={mvp ? seenPlayers.get(mvp.playerId) : undefined} />
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-lg bg-white/5 p-2">
                <div className="text-emerald-300 font-black">승리 투수</div>
                <div className="text-white font-bold">{win ? `${win.name} (${fmtIp(win.outs)}이닝 ${win.ER}자책)` : '-'}</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <div className="text-rose-300 font-black">패전 투수</div>
                <div className="text-white font-bold">{loss ? `${loss.name} (${fmtIp(loss.outs)}이닝 ${loss.ER}자책)` : '-'}</div>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <div className="text-sky-300 font-black">세이브</div>
                <div className="text-white font-bold">{save ? save.name : '-'}</div>
              </div>
            </div>
            <div className="rounded-lg bg-white/5 p-3">
              <div className="text-[11px] font-black text-amber-300 mb-1">수훈 선수</div>
              {topBatters.map((b) => (
                <div key={b.playerId} className="text-xs text-slate-200 flex justify-between">
                  <span className="font-bold">{b.name}</span>
                  <span className="text-slate-400">
                    {b.AB}타수 {b.H}안타{b.HR ? ` ${b.HR}홈런` : ''} {b.RBI}타점
                  </span>
                </div>
              ))}
            </div>
            {series && series.gameNo < series.totalGames && (
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="live-next-game-btn"
                  onClick={() => onFinish(result, 'next')}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  결과 확정 · {series.gameNo + 1}차전 실시간 중계
                </button>
                <button
                  type="button"
                  data-testid="live-quick-rest-btn"
                  onClick={() => onFinish(result, 'quick')}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-white/15 text-slate-200 text-xs font-bold hover:bg-white/5 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  남은 {series.totalGames - series.gameNo}경기 빠르게 진행
                </button>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setShowFinal(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-white/15 text-slate-200 text-xs font-bold hover:bg-white/5 cursor-pointer"
              >
                문자중계 다시 보기
              </button>
              <button
                type="button"
                data-testid="live-commit-btn"
                onClick={() => onFinish(result, 'report')}
                className="flex-1 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                결과 확정하고 경기 리포트 보기
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  };

  // ─────────────────────────── Layout ───────────────────────────
  // 페이지 스크롤 없이 한 화면: 머리줄 / 중계 화면(75%)+정보 패널(25%) / 조작 버튼. 스크롤은 정보 패널 안에서만.
  const showStrip = layout.strip && !theater;
  const tabs = ([
    ['log', layout.short ? '중계' : '문자중계'],
    ['zone', '투구'],
    ['box', layout.short ? '기록' : '박스스코어'],
    ['lineup', '라인업'],
    ['bullpen', '불펜'],
  ] as [LiveRightTab, string][]).filter(([k]) => k !== 'zone' || !showStrip);
  const tab: LiveRightTab = tabs.some(([k]) => k === rightTab) ? rightTab : 'log';
  const panelOpen = !theater && (sideOpen || !layout.split);
  const viewSelect = (
      <label className="inline-flex items-center gap-1 text-[13px] text-slate-300 font-semibold">
        중계 방식
        <select
          data-testid="live-broadcast-view"
          value={view3D ? broadcastView : 'text2d'}
          onChange={(e) => {
            setFatal3d(null);
            setBroadcastView(e.target.value as BroadcastView);
          }}
          className="bg-slate-900 border border-white/15 rounded-md px-1.5 py-1 text-[13px] text-slate-100"
        >
          {(Object.keys(BROADCAST_VIEW_LABEL) as BroadcastView[]).map((k) => (
            <option key={k} value={k} disabled={k !== 'text2d' && !webglOk}>
              {BROADCAST_VIEW_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
  );
  return (
    <div ref={rootRef} className="fixed inset-0 z-[90] h-[100dvh] bg-[#050a14] text-white overflow-hidden flex flex-col" data-testid="live-game-view">
      {/* 머리줄: 경기 정보 · 중계 설정 · 종료 */}
      {!theater && (
        <div className="relative z-30 shrink-0 border-b border-white/10 px-2 sm:px-3 py-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {!view3D && <LiveBadge ended={g.isFinal} />}
            <span className="text-[12px] text-slate-300 font-semibold truncate">
              {season} {isPost ? '포스트시즌' : '정규시즌'} · {prepared.ctx.stadiumName} · {prepared.ctx.weather.condition} {prepared.ctx.weather.tempC}°C
              {prepared.ctx.rivalryName ? ` · ${prepared.ctx.rivalryName}` : ''}
              {series ? ` · ${series.totalGames}연전 ${series.gameNo}차전` : ''}
            </span>
            {layout.split && keyMoment && !g.isFinal && !holding && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded bg-amber-400/15 px-2 py-0.5 text-[12px] font-black text-amber-300">
                <Zap className="w-3.5 h-3.5" /> 승부처: {keyMoment.reason}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {layout.split && !layout.short && viewSelect}
            {layout.split && <div ref={setSettingsSlot} className="contents" />}
            <button
              type="button"
              data-testid="live-score-panel-toggle"
              onClick={() => setScorePanelOpen((v) => !v)}
              className="px-2 py-1.5 rounded-md border border-white/15 text-[12px] font-bold text-slate-300 hover:bg-white/5 inline-flex items-center gap-1 cursor-pointer"
              title="이닝별 점수표 보기/접기"
            >
              점수표 {scorePanelOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => setSoundOn((v) => !v)} className="p-1.5 rounded-md hover:bg-white/10 text-slate-300 cursor-pointer" title="효과음">
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            {g.isFinal && !holding ? (
              <button type="button" onClick={skipCeremony} className="px-3 py-1.5 rounded-md bg-amber-400 text-slate-950 text-[12px] font-black cursor-pointer">
                {ceremonyOn ? '결과 보기' : '결과 확정'}
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmExit(true)} className="px-2.5 py-1.5 rounded-md border border-white/15 text-[12px] font-bold text-slate-200 hover:bg-white/5 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer">
                <X className="w-3.5 h-3.5" /> 중계 종료
              </button>
            )}
          </div>
          {scorePanelOpen && (
            <div className="absolute right-2 top-full mt-1 w-[min(96vw,560px)] rounded-lg border border-white/15 bg-[#0b1b36] p-2 shadow-2xl" data-testid="live-linescore">
              {panels.scoreTable}
            </div>
          )}
        </div>
      )}

      {/* 중계 화면 + 정보 패널 */}
      <div className={`flex-1 min-h-0 flex ${layout.split ? 'flex-row' : 'flex-col'} ${theater ? '' : 'gap-1.5 p-1.5'}`}>
        <div className={`min-w-0 min-h-0 flex flex-col gap-1.5 ${layout.split || theater ? 'flex-1' : 'shrink-0'}`}>
          {!view3D && !theater && (
            <div className="shrink-0 rounded-lg overflow-hidden border border-white/10 bg-[#0a1222] flex items-stretch" data-testid="live-scoreboard">
              {(
                [
                  [awayTeam, g.awayRuns, g.half === 'top'],
                  [homeTeam, g.homeRuns, g.half === 'bottom'],
                ] as const
              ).map(([tid, runs, bat], i) => {
                const batting = bat && !g.isFinal;
                return (
                  <div
                    key={tid}
                    className={`relative flex items-center gap-1.5 sm:gap-3 px-2 sm:px-4 py-2 sm:py-2.5 flex-1 min-w-0 ${i === 0 ? 'order-1' : 'order-3 flex-row-reverse'}`}
                    style={{ background: `linear-gradient(${i === 0 ? 90 : 270}deg, color-mix(in srgb, ${teamColor(tid)} 82%, #050a14), color-mix(in srgb, ${teamColor(tid)} 26%, #0a1222))` }}
                  >
                    <span className={`min-w-0 flex flex-col sm:items-center gap-0.5 sm:gap-2.5 items-center ${i === 0 ? 'sm:flex-row' : 'sm:flex-row-reverse'}`}>
                      <span className="rounded bg-white p-0.5 shrink-0">
                        <TeamLogo teamId={tid} size="sm" bare />
                      </span>
                      <span className="max-w-full whitespace-nowrap sm:truncate text-[12px] sm:text-lg font-black">{teamShort(tid)}</span>
                      {batting && <span className="hidden sm:inline shrink-0 rounded bg-white text-slate-950 px-1.5 py-0.5 text-[12px] font-black">공격</span>}
                    </span>
                    <span key={runs} className={`${runs > 0 ? 'ui-value-pop' : ''} text-3xl sm:text-5xl font-black tabular-nums leading-none ${i === 0 ? 'ml-auto' : 'mr-auto'}`}>
                      {runs}
                    </span>
                    {batting && <span className="absolute inset-x-0 bottom-0 h-1 bg-white" aria-hidden="true" />}
                  </div>
                );
              })}
              <div className="order-2 flex items-center gap-2 sm:gap-4 px-2 sm:px-5 bg-[#050a14]">
                <div className="flex flex-col items-center gap-0.5">
                  <div className="text-[13px] sm:text-base font-black whitespace-nowrap">{g.isFinal ? '종료' : halfLabel}</div>
                  <MiniDiamond b1={Boolean(g.base1)} b2={Boolean(g.base2)} b3={Boolean(g.base3)} />
                </div>
                <div className="flex flex-col gap-1">
                  <CountDots label="B" count={g.balls} max={3} color="#22c55e" />
                  <CountDots label="S" count={g.strikes} max={2} color="#facc15" />
                  <CountDots label="O" count={g.phase === 'HALF_END' ? 0 : g.outs} max={2} color="#ef4444" />
                </div>
              </div>
            </div>
          )}
          <div
            className={`relative isolate overflow-hidden ${view3D ? 'bg-black' : 'bg-[#07111f]'} ${theater ? 'flex-1 min-h-0' : `rounded-lg border border-white/10 ${layout.split ? 'flex-1 min-h-0' : 'h-[clamp(200px,40dvh,520px)]'}`}`}
            data-testid="live-stage-box"
          >
            {view3D && snapshot3d && hud3d ? (
              <Live3DErrorBoundary onError={on3DFatal}>
                <React.Suspense fallback={<div className="absolute inset-0 flex items-center justify-center text-sm text-slate-300">3D 경기장을 불러오는 중…</div>}>
                  <Live3DStage
                    snapshot={snapshot3d}
                    mode={VIEW_TO_MODE[broadcastView as Exclude<BroadcastView, 'text2d'>]}
                    hud={hud3d}
                    onPlaybackState={setStageBusy}
                    onReveal={releaseResult}
                    onSound={on3DSound}
                    onFatal={on3DFatal}
                    onCeremonyEnd={() => setCeremonyDone(true)}
                    autoPlaying={autoPlay}
                    sfxVolume={sfxVolume}
                    onSfxVolume={onSfxVolume}
                    rateSlot={rateSlot}
                    settingsSlot={settingsSlot}
                    bar={!showStrip}
                  />
                </React.Suspense>
              </Live3DErrorBoundary>
            ) : (
              <>
                <FieldView g={g} tick={tick} />
                <AnimatePresence>
                  {banner && (
                    <motion.div
                      key={banner.seq}
                      initial={{ opacity: 0, y: 20, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    >
                      <div
                        className="px-6 py-3 rounded-2xl text-center shadow-2xl border border-white/20"
                        style={{
                          background:
                            banner.kind === 'homerun' || banner.kind === 'walkoff'
                              ? 'linear-gradient(135deg,#f59e0b,#dc2626)'
                              : `linear-gradient(135deg, ${teamColor(banner.teamId ?? awayTeam)}, #0f172a)`,
                        }}
                      >
                        <div className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow">{banner.title}</div>
                        {banner.subtitle && <div className="text-xs font-bold text-white/85 mt-0.5">{banner.subtitle}</div>}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
            <AnimatePresence>
              {scoreAlert && (
                <motion.div
                  key={scoreAlert.id}
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35 }}
                  className="absolute inset-x-0 bottom-[72px] z-30 flex justify-center pointer-events-none px-3"
                  data-testid="live-score-alert"
                >
                  <div className="max-w-[92%] flex items-stretch rounded-lg overflow-hidden shadow-2xl border border-white/20">
                    <div className="px-3 flex items-center gap-1.5 text-[13px] font-black text-white" style={{ background: teamColor(scoringTeamId(scoreAlert.teamId)) }}>
                      <TeamLogo teamId={scoringTeamId(scoreAlert.teamId)} size="xs" />
                      {teamShort(scoringTeamId(scoreAlert.teamId))} {scoreAlert.runs}점
                    </div>
                    <div className="px-3 py-1.5 bg-black/85 text-white min-w-0">
                      <div className="text-[13px] font-black tabular-nums">
                        {teamShort(awayTeam)} {scoreAlert.away} : {scoreAlert.home} {teamShort(homeTeam)}
                      </div>
                      {scoreAlert.text && <div className="text-[10.5px] text-slate-300 truncate max-w-[60vw]">{scoreAlert.text}</div>}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {inningTransition}
            <div className={`absolute right-2 z-40 flex gap-1 ${view3D && !showStrip && !(inningCardOn && g.phase === 'HALF_END') ? 'bottom-[62px] max-sm:bottom-[98px]' : 'bottom-2'}`}>
              {ceremonyOn && !holding && (
                <button
                  type="button"
                  data-testid="live-skip-ceremony-btn"
                  onClick={skipCeremony}
                  className="px-3 rounded-md border border-white/20 bg-black/60 hover:bg-black/80 text-white text-[13px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <FastForward className="w-4 h-4" /> 세레머니 건너뛰기
                </button>
              )}
              <button
                type="button"
                data-testid="live-theater-btn"
                onClick={() => setTheater((v) => !v)}
                className={`p-2 rounded-md border cursor-pointer ${theater ? 'bg-amber-400 border-amber-300 text-slate-950' : 'bg-black/60 hover:bg-black/80 border-white/20 text-white'}`}
                title={theater ? '중계 전용 끝내기 (Esc)' : '중계 전용 — 중계 화면만 보기'}
                aria-label={theater ? '중계 전용 끝내기' : '중계 전용'}
              >
                <Tv className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="live-fullscreen-btn"
                onClick={toggleFullscreen}
                className="p-2 rounded-md bg-black/60 hover:bg-black/80 border border-white/20 text-white cursor-pointer"
                title={isFullscreen ? '전체 화면 끝내기' : '전체 화면'}
                aria-label={isFullscreen ? '전체 화면 끝내기' : '전체 화면'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
            {theater && (
              <div className="absolute left-2 bottom-[62px] max-sm:bottom-[98px] z-40 flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={g.isFinal}
                  onClick={doAdvance}
                  className="px-3 py-1.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> 다음
                </button>
                <button
                  type="button"
                  disabled={g.isFinal}
                  onClick={() => setAutoPlay((v) => !v)}
                  className={`px-3 py-1.5 rounded-md text-[11px] font-black inline-flex items-center gap-1 border disabled:opacity-40 cursor-pointer ${autoPlay ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-black/60 text-white border-white/20'}`}
                >
                  {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />} {autoPlay ? '일시정지' : '자동'}
                </button>
              </div>
            )}
            {theater && showKeyCard && renderKeyMomentCard(true)}
          </div>
          {showStrip && <div className="shrink-0 h-[108px]" data-testid="live-player-strip">{panels.strip}</div>}
          {layout.split && !panelOpen && !theater && recentLog[0] && (
            <div className={`shrink-0 truncate rounded-md border border-white/10 bg-[#0a1424] px-2.5 py-1 text-[13px] ${LOG_TONE_CLASS[recentLog[0].tone] ?? 'text-slate-200'}`} data-testid="live-recent-log">
              {recentLog[0].text}
            </div>
          )}
        </div>

        {panelOpen ? (
          <div className={`min-h-0 rounded-lg border border-white/10 bg-[#0a1424] flex flex-col ${layout.split ? 'w-1/4 min-w-[230px] shrink-0' : 'flex-1'}`} data-testid="live-side-panel">
            <div className="shrink-0 flex items-stretch border-b border-white/10" role="tablist">
              {tabs.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setRightTab(k)}
                  className={`flex-1 min-w-0 px-0.5 py-2 text-[12px] font-black whitespace-nowrap cursor-pointer border-b-2 ${tab === k ? 'text-white border-amber-400' : 'text-slate-400 border-transparent hover:text-slate-200'}`}
                >
                  {label}
                </button>
              ))}
              {layout.split && (
                <button type="button" onClick={() => setSideOpen(false)} className="shrink-0 px-1.5 text-slate-400 hover:text-white cursor-pointer" title="정보 패널 접기" aria-label="정보 패널 접기" data-testid="live-side-close">
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 text-[13px] leading-relaxed">
              {tab === 'log' && panels.log}
              {tab === 'zone' && <div className="space-y-2">{panels.matchup}</div>}
              {tab === 'box' && panels.box}
              {tab === 'lineup' && panels.lineup}
              {tab === 'bullpen' && panels.bullpen}
            </div>
          </div>
        ) : (
          !theater && (
            <button type="button" onClick={() => setSideOpen(true)} className="shrink-0 w-7 rounded-lg border border-white/10 bg-[#0a1424] hover:bg-[#0f1c33] text-slate-300 flex flex-col items-center justify-center gap-1 text-[12px] font-bold cursor-pointer" title="정보 패널 펼치기" data-testid="live-side-open">
              <ChevronLeft className="w-4 h-4" />
              <span className="[writing-mode:vertical-rl]">기록</span>
            </button>
          )
        )}
      </div>

      {/* 조작 버튼 (항상 맨 아래) */}
      {!theater && (
        <div ref={dockRef} className="relative z-30 shrink-0 bg-[#050a14] border-t border-white/10 px-2 sm:px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]" data-testid="live-control-dock">
          <div className="absolute left-2 right-2 bottom-full mb-1 space-y-1 pointer-events-none [&>*]:pointer-events-auto">
            {!holding && g.defenseChangeNotice && g.defenseChangeNotice.seq > dismissedDefNoticeSeq && (
              <div className="w-fit max-w-[min(100%,560px)] flex items-start gap-2 px-2.5 py-1.5 rounded-lg bg-[#0d2a44] border border-sky-400/40 shadow-xl text-[13px] text-sky-100">
                <Shield className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-300" />
                <span className="flex-1"><b className="text-sky-300">수비 위치 자동 변경</b> · {g.defenseChangeNotice.text}</span>
                <button type="button" onClick={() => setDismissedDefNoticeSeq(g.defenseChangeNotice!.seq)} className="px-1.5 rounded hover:bg-white/10 cursor-pointer">확인</button>
              </div>
            )}
            {moreControls && (
              <div className="w-fit max-w-full rounded-lg border border-white/15 bg-[#0b1b36] p-2.5 shadow-2xl flex flex-wrap items-center gap-1.5" data-testid="live-more-panel">
                <button type="button" disabled={g.isFinal} onClick={() => runBatch(() => g.advanceToEndOfPa(), '타석 종료까지 진행')} className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer">
                  <SkipForward className="w-3.5 h-3.5" /> 타석 종료
                </button>
                <button type="button" disabled={g.isFinal} onClick={() => runBatch(() => g.advanceToEndOfHalf(), '이닝 종료까지 진행')} className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer">
                  <FastForward className="w-3.5 h-3.5" /> 이닝 종료
                </button>
                <button type="button" disabled={g.isFinal} onClick={() => setConfirmExit(true)} className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer">
                  <Flag className="w-3.5 h-3.5" /> 경기 끝까지
                </button>
                <div className="w-px h-6 bg-white/10 mx-1" />
                <div className="inline-flex rounded-lg border border-white/10 overflow-hidden">
                  {(['slow', 'normal', 'fast'] as Speed[]).map((s) => (
                    <button key={s} type="button" onClick={() => setSpeed(s)} className={`px-2 py-2 text-[13px] font-bold cursor-pointer ${speed === s ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/5'}`}>
                      {SPEED_LABEL[s]}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 text-[13px] text-slate-300 font-semibold cursor-pointer">
                  <input type="checkbox" checked={pauseOnKey} onChange={(e) => setPauseOnKey(e.target.checked)} className="accent-amber-400" />
                  승부처 자동 정지
                </label>
                {!layout.split && viewSelect}
              </div>
            )}
          </div>
          {(fatal3d || !webglOk) && (
            <div className="pb-1 text-[12px] text-amber-300 font-semibold">{fatal3d ?? '이 기기는 WebGL을 지원하지 않아 2D 문자 중계로 진행합니다'}</div>
          )}
          <div className={layout.oneRowDock ? `flex items-center gap-3 ${layout.short ? 'overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0' : ''}` : 'space-y-1.5'}>
          <div className={`items-center gap-1.5 [&>button]:min-h-10 [&>button]:justify-center [&>button]:whitespace-nowrap ${layout.split ? 'flex' : 'grid grid-cols-4 max-sm:[&>button]:min-h-11 max-sm:[&>button]:px-1'}`}>
            <button
              type="button"
              data-testid="live-next-pitch-btn"
              disabled={g.isFinal}
              onClick={doAdvance}
              className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[13px] sm:text-[14px] font-black inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {holding ? '다음 진행' : g.phase === 'HALF_END' ? '다음 이닝' : g.phase === 'PRE_PA' ? '타석 시작' : '다음 투구'}
              <span className="hidden sm:inline font-semibold opacity-70">Space</span>
            </button>
            <button
              type="button"
              disabled={g.isFinal}
              onClick={() => setAutoPlay((v) => !v)}
              className={`px-3 py-2 rounded-lg text-[13px] font-black inline-flex items-center gap-1 border disabled:opacity-40 cursor-pointer ${autoPlay ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {autoPlay ? '일시정지' : '자동 중계'}
              <span className="hidden sm:inline font-semibold opacity-70">A</span>
            </button>
            <button
              type="button"
              disabled={g.isFinal}
              onClick={() => {
                setAutoPlay(false);
                let reason: string | null = null;
                step(() => {
                  reason = g.advanceToKeyMoment();
                }, false);
                const km = g.getKeyMoment();
                if (km) setAckKey(km.key);
                showToast(reason ? `⚡ 승부처 — ${reason}` : '경기가 끝났습니다', 'info');
              }}
              className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" /> 승부처까지
            </button>
            <button
              type="button"
              data-testid="live-more-controls"
              onClick={() =>
                setMoreControls((v) => !v)
              }
              className={`px-2.5 py-2 rounded-lg border text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer ${moreControls ? 'bg-white/15 border-white/25 text-white' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> 더보기 {moreControls ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            {layout.split && <div ref={setRateSlot} className="shrink-0 flex items-center" />}
          </div>
          <div className={`${layout.short ? 'shrink-0' : 'flex-1 min-w-0'} flex items-center gap-1.5`}>
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0 [&>button]:whitespace-nowrap max-sm:[&>button]:min-h-10 max-sm:[&>button:disabled]:hidden">
            {!layout.split && keyMoment && !g.isFinal && !holding && (
              <span className="inline-flex items-center gap-1 text-[13px] font-black text-amber-300 whitespace-nowrap">
                <Zap className="w-3.5 h-3.5" /> 승부처: {keyMoment.reason}
              </span>
            )}
            <span className={`text-[12px] font-black px-1.5 py-0.5 rounded ${userBat ? 'bg-amber-400/20 text-amber-300' : 'bg-sky-400/20 text-sky-300'}`}>
              {userBat ? '공격 작전' : '수비 작전'}
            </span>
            {g.autoManageUser ? (
              <span className="text-[13px] text-slate-400 font-semibold">감독이 작전과 교체를 지휘 중입니다</span>
            ) : g.phase !== 'PRE_PA' ? (
              <>
                {!userBat && g.phase === 'IN_PA' && av.pickoff && (
                  <button type="button" data-testid="live-pickoff" disabled={!av.pickoff} onClick={() => step(() => act(g.orderPickoff()))} title="주자를 묶어 도루를 어렵게 합니다 (타석당 3회)" className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer">
                    <Footprints className="w-3.5 h-3.5" /> 견제{av.pickoff ? ` (${av.pickoff}루)` : ''}
                  </button>
                )}
                <span className="text-[13px] text-slate-300 font-semibold">{g.phase === 'IN_PA' ? '타석이 끝나면 지시 가능' : g.isFinal ? '경기 종료' : '공수 교대 중'}</span>
              </>
            ) : userBat ? (
              <>
                {tacticBtn('normal', true)}
                {tacticBtn('contact', true)}
                {tacticBtn('power', true)}
                {tacticBtn('hit_and_run', av.hitAndRun)}
                {tacticBtn('sac_bunt', av.sacBunt)}
                {tacticBtn('squeeze', av.squeeze)}
                {tacticBtn('bunt_hit', av.buntHit)}
                <div className="w-px h-6 bg-white/10 mx-0.5" />
                <button type="button" disabled={!av.steal2} onClick={() => step(() => act(g.orderSteal(2)))} className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer">
                  <Footprints className="w-3.5 h-3.5" /> 2루 도루
                </button>
                <button type="button" disabled={!av.steal3} onClick={() => step(() => act(g.orderSteal(3)))} className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer">
                  <Footprints className="w-3.5 h-3.5" /> 3루 도루
                </button>
                <button type="button" data-testid="live-double-steal" disabled={!av.doubleSteal} onClick={() => step(() => act(g.orderDoubleSteal()))} className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer">
                  <Footprints className="w-3.5 h-3.5" /> 더블스틸
                </button>
                <button type="button" onClick={() => setModal({ type: 'pinch_hit' })} className="px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <UserPlus className="w-3.5 h-3.5" /> 대타
                </button>
                <button type="button" disabled={!(g.base1 || g.base2 || g.base3)} onClick={() => setModal({ type: 'pinch_run' })} className="px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer">
                  <Repeat2 className="w-3.5 h-3.5" /> 대주자
                </button>
                <label className="inline-flex items-center gap-1 text-[13px] text-slate-300 font-semibold cursor-pointer ml-1">
                  <input
                    type="checkbox"
                    checked={g.greenLight}
                    onChange={(e) => {
                      const next = e.target.checked;
                      g.setGreenLight(next);
                      saveLiveSpectatorPrefs({ greenLight: next });
                      bump();
                    }}
                    className="accent-amber-400"
                  />
                  주자 그린라이트
                </label>
              </>
            ) : (
              <>
                {alignBtn('normal', true)}
                {alignBtn('infield_in', av.infieldIn)}
                {alignBtn('dp_depth', av.dpDepth)}
                <div className="w-px h-6 bg-white/10 mx-0.5" />
                <button type="button" onClick={() => setModal({ type: 'pitcher' })} className="px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <Repeat2 className="w-3.5 h-3.5" /> 투수 교체
                </button>
                <button type="button" onClick={() => step(() => act(g.intentionalWalk()))} className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <ChevronRight className="w-3.5 h-3.5" /> 고의사구
                </button>
                <button type="button" data-testid="live-pickoff" disabled={!av.pickoff} onClick={() => step(() => act(g.orderPickoff()))} title="주자를 묶어 도루를 어렵게 합니다 (타석당 3회)" className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer">
                  <Footprints className="w-3.5 h-3.5" /> 견제{av.pickoff ? ` (${av.pickoff}루)` : ''}
                </button>
                <button type="button" onClick={() => setModal({ type: 'def_sub' })} className="px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <Shield className="w-3.5 h-3.5" /> 대수비
                </button>
                <button type="button" onClick={() => setModal({ type: 'pos_swap' })} className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <Repeat2 className="w-3.5 h-3.5" /> 수비 위치
                </button>
              </>
            )}
          </div>
            <button
              type="button"
              disabled={g.isFinal}
              onClick={() => {
                const next = !g.autoManageUser;
                g.setAutoManageUser(next);
                saveLiveSpectatorPrefs({ autoManageUser: next });
                bump();
              }}
              className={`shrink-0 max-sm:min-h-10 px-2.5 py-1.5 rounded-lg text-[13px] font-black inline-flex items-center gap-1 border disabled:opacity-40 cursor-pointer ${g.autoManageUser ? 'bg-sky-500 text-slate-950 border-sky-400' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}
            >
              <Bot className="w-3.5 h-3.5" /> {g.autoManageUser ? '감독 위임 중' : '감독 위임'}
            </button>
          </div>
          </div>
        </div>
      )}

      {/* 승부처 작전 카드 */}
      {!theater && showKeyCard && renderKeyMomentCard(false)}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.text}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`fixed left-1/2 -translate-x-1/2 ${g.isFinal ? 'top-20' : 'bottom-36'} z-[97] pointer-events-none px-4 py-2 rounded-full text-xs font-black shadow-xl ${
              toast.tone === 'err' ? 'bg-rose-600 text-white' : toast.tone === 'ok' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-100 text-slate-900'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exit confirm */}
      {confirmExit && (
        <div className="ui-popup fixed inset-0 z-[96] bg-black/70 flex items-center justify-center p-3">
          <div className="w-full max-w-sm rounded-2xl bg-[#0b1424] border border-white/10 p-5 space-y-3">
            <div className="text-sm font-black text-white">남은 경기를 감독이 진행할까요?</div>
            <div className="text-xs text-slate-300 leading-relaxed">
              중계를 종료하면 남은 이닝은 감독이 자동으로 진행하며, 최종 결과는 그대로 시즌 기록에 반영됩니다. (경기 결과를 되돌릴 수 없습니다)
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmExit(false)} className="flex-1 px-3 py-2 rounded-lg border border-white/15 text-xs font-bold text-slate-200 cursor-pointer">
                계속 중계 보기
              </button>
              <button
                type="button"
                data-testid="live-run-to-end-btn"
                onClick={() => {
                  setConfirmExit(false);
                  runBatch(() => g.runToEnd(), '감독이 남은 경기를 진행했습니다', false);
                  setShowFinal(true);
                }}
                className="flex-1 px-3 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                경기 끝내기
              </button>
            </div>
          </div>
        </div>
      )}

      {renderModal()}
      {!holding && !ceremonyOn && renderFinal()}
      <AnimatePresence>{introOn && renderIntro()}</AnimatePresence>
    </div>
  );
};

export default LiveGameView;
