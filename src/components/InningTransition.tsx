/**
 * 실시간 경기 이닝 전환 화면 (중계 그래픽 · 표시 전용)
 * - 공수 교대(HALF_END) 때 다음 이닝, 현재 점수, 공격팀·수비팀을 보여 준다. 경기 엔진 상태는 바꾸지 않는다.
 * - 화면 폭이 아니라 중계 칸의 폭에 맞춰 크기가 바뀐다 (컨테이너 쿼리) → 모바일·PC·전체 화면 공용.
 */
import { useUiMotionReduced } from '../utils/uiMotion';
import React from 'react';
import { motion } from 'motion/react';
import type { TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { TeamLogo } from './TeamLogo';

export const INNING_STADIUM_IMAGE = resolvePublicAssetUrl('/images/live/inning-stadium.jpg');

/** 전환 화면이 뜨기 전 여유(ms): 마지막 아웃 장면을 볼 시간 */
export const INNING_CARD_ENTER_MS = { stage3d: 450, field2d: 1000 } as const;
/** 자동 중계에서 전환 화면을 보여 주는 시간(ms) */
export const INNING_CARD_HOLD_MS = { slow: 3600, normal: 2800, fast: 1900 } as const;

export interface NextHalf {
  inning: number;
  half: 'top' | 'bottom';
  /** 예: 3회말 */
  label: string;
}

/** 끝난 이닝 다음에 시작할 이닝 */
export function getNextHalf(inning: number, half: 'top' | 'bottom'): NextHalf {
  const next = half === 'top' ? { inning, half: 'bottom' as const } : { inning: inning + 1, half: 'top' as const };
  return { ...next, label: `${next.inning}회${next.half === 'top' ? '초' : '말'}` };
}

export interface InningTeam {
  id: TeamId;
  name: string;
  color: string;
  runs: number;
}

interface InningTransitionProps {
  next: NextHalf;
  /** 방금 끝난 이닝 (예: 3회초). 경기 시작 화면이면 없음 */
  endedLabel?: string;
  away: InningTeam;
  home: InningTeam;
  stadiumName: string;
  autoPlaying: boolean;
  onContinue: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const TeamPlate: React.FC<{ team: InningTeam; batting: boolean; side: 'away' | 'home'; still: boolean }> = ({ team, batting, side, still }) => (
  <motion.div
    initial={still ? { opacity: 0 } : { opacity: 0, x: side === 'away' ? -70 : 70 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ duration: 0.55, delay: 0.28, ease: EASE }}
    data-testid={`inning-team-${side}`}
    data-batting={batting}
    className={`relative flex-1 min-w-0 flex items-center gap-2 @2xl:gap-4 px-3 @2xl:px-6 py-2 @2xl:py-4 ${side === 'home' ? 'flex-row-reverse text-right' : 'text-left'} ${
      batting ? 'bg-white text-[#0b1b36]' : 'bg-[#0d2142]/95 text-white'
    }`}
  >
    <span className={`absolute inset-y-0 w-1 @2xl:w-1.5 ${side === 'away' ? 'left-0' : 'right-0'}`} style={{ background: team.color }} />
    {/* 어두운 로고도 보이도록 수비팀 로고 뒤에는 흰 바탕을 깐다 */}
    <span className={`shrink-0 rounded-md p-1 ${batting ? '' : 'bg-white/95'}`}>
      <span className="@2xl:hidden">
        <TeamLogo teamId={team.id} size="sm" />
      </span>
      <span className="hidden @2xl:block">
        <TeamLogo teamId={team.id} size="lg" />
      </span>
    </span>
    <span className="min-w-0">
      <span className="block truncate text-sm @2xl:text-2xl font-black leading-tight">{team.name}</span>
      <span className={`block text-[11px] @2xl:text-sm font-bold ${batting ? 'text-[#1d4ed8]' : 'text-slate-300'}`}>{batting ? '공격' : '수비'}</span>
    </span>
  </motion.div>
);

export const InningTransition: React.FC<InningTransitionProps> = ({ next, endedLabel, away, home, stadiumName, autoPlaying, onContinue }) => {
  const still = useUiMotionReduced();
  const score = `${away.name} ${away.runs} 대 ${home.runs} ${home.name}`;
  return (
    <motion.button
      type="button"
      tabIndex={-1}
      // 스페이스 단축키와 겹쳐 두 번 넘어가지 않도록 포커스를 받지 않는다
      onMouseDown={(e) => e.preventDefault()}
      onClick={onContinue}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      // 사라지는 동안 한 번 더 눌러 투구가 넘어가지 않도록 막는다
      exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: 0.35 } }}
      transition={{ duration: 0.4 }}
      aria-label={`${next.label} 시작. ${score}`}
      data-testid="inning-transition"
      className="@container scale-100! absolute inset-0 z-[35] overflow-hidden bg-[#061022] text-white cursor-pointer select-none"
    >
      <motion.img
        src={INNING_STADIUM_IMAGE}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover"
        initial={still ? false : { scale: 1.08 }}
        animate={{ scale: 1 }}
        transition={{ duration: 5, ease: 'easeOut' }}
      />
      <span className="absolute inset-0 bg-gradient-to-b from-[#061022]/70 via-[#0a1c3a]/35 to-[#061022]/85" />

      <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 @2xl:gap-6 px-3 @2xl:px-10">
        <motion.span
          initial={still ? { opacity: 0 } : { opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
          className="max-w-full truncate text-[11px] @2xl:text-base font-semibold text-slate-200"
        >
          {endedLabel ? `${endedLabel} 종료` : '경기 시작'}, {stadiumName}
        </motion.span>

        <span className="block overflow-hidden leading-none">
          <motion.span
            initial={still ? { opacity: 0 } : { opacity: 0, x: next.half === 'top' ? -120 : 120 }}
            animate={{ opacity: 1, x: 0 }}
            exit={still ? { opacity: 0 } : { opacity: 0, x: next.half === 'top' ? 120 : -120, transition: { duration: 0.35, ease: 'easeIn' } }}
            transition={{ duration: 0.6, delay: 0.16, ease: EASE }}
            data-testid="inning-transition-label"
            className="block py-1 text-6xl @2xl:text-8xl @5xl:text-9xl font-black tracking-tight tabular-nums drop-shadow-[0_6px_24px_rgba(0,0,0,0.6)]"
          >
            {next.label}
          </motion.span>
        </span>

        <span className="w-full max-w-4xl flex items-stretch overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/20">
          <TeamPlate team={away} batting={next.half === 'top'} side="away" still={still} />
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.5 }}
            data-testid="inning-transition-score"
            className="shrink-0 flex items-center gap-2 @2xl:gap-4 px-3 @2xl:px-7 bg-[#050d1c] text-3xl @2xl:text-6xl font-black tabular-nums"
          >
            <span>{away.runs}</span>
            <span className="text-slate-500 text-xl @2xl:text-4xl">:</span>
            <span>{home.runs}</span>
          </motion.span>
          <TeamPlate team={home} batting={next.half === 'bottom'} side="home" still={still} />
        </span>

        {!autoPlaying && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.9 }}
            className="text-[11px] @2xl:text-sm font-semibold text-slate-200"
          >
            화면을 누르면 {next.label}{next.half === 'top' ? '를' : '을'} 시작합니다
          </motion.span>
        )}
      </span>
    </motion.button>
  );
};
