/**
 * 3D 중계 — 한국시리즈 시상식·우승 그래픽 (표시 전용)
 * 단상과 아치 배경판을 가리지 않게 화면 아래쪽에 깔리고, 바탕은 연한 구단색 그라데이션, 사선 무늬는 아치판 모양을 따른다.
 * award = 시상식 시작을 알리는 얇은 띠 · win = 로고·구단명·시리즈 전적·주장을 담은 우승 그래픽.
 */
import React from 'react';
import { motion } from 'motion/react';
import { TeamLogo } from '../components/TeamLogo';
import type { TeamId } from '../types/kbo';
import { useUiMotionReduced } from '../utils/uiMotion';
import { championColors } from './teamPalette';
import type { ChampionCaption } from './types';

const EASE = [0.22, 1, 0.36, 1] as const;
const SILVER = 'linear-gradient(180deg,#f4f7fb 0%,#b9c3d3 45%,#8893a8 55%,#dfe5ee 100%)';

/** 화면에 머무는 시간(ms) — 장면 길이에 맞춰 배속만큼 짧아짐 */
export const championTitleMs = (kind: ChampionCaption['kind'], rate: number): number =>
  Math.max(kind === 'win' ? 3200 : 1300, (kind === 'win' ? 8600 : 2500) / Math.max(1, rate));

/** 아치 배경판과 같은 모양의 사선 (구단색·은색) */
const Stripes: React.FC<{ color: string; flip?: boolean }> = ({ color, flip }) => (
  <svg viewBox="0 0 120 100" preserveAspectRatio="none" className={`h-full w-full ${flip ? '-scale-x-100' : ''}`} aria-hidden="true">
    <path d="M0 0H70L20 100H0Z" fill={color} />
    <path d="M70 0H94L44 100H20Z" fill="#c3ccd9" />
    <path d="M103 0H112L62 100H53Z" fill="#c3ccd9" />
  </svg>
);

export const ChampionTitle: React.FC<{ c: ChampionCaption }> = ({ c }) => {
  const still = useUiMotionReduced();
  const enter = (delay: number, from: { x?: number; y?: number }) => ({
    initial: still ? { opacity: 0 } : { opacity: 0, ...from },
    animate: { opacity: 1, x: 0, y: 0 },
    transition: { duration: 0.55, delay, ease: EASE },
  });
  const win = c.kind === 'win';
  const look = championColors(c.team);
  return (
    <motion.div
      className={`@container absolute inset-x-0 ${win ? 'bottom-[4%]' : 'bottom-[6%]'} z-20 flex justify-center pointer-events-none`}
      exit={still ? { opacity: 0 } : { opacity: 0, y: 24 }}
      transition={{ duration: 0.35, ease: 'easeIn' }}
      role="status"
      aria-label={win ? `${c.season} 한국시리즈 우승 ${c.team.shortName}, 시리즈 ${c.wins}승 ${c.losses}패` : `${c.season} 한국시리즈 시상식`}
      data-testid={`live3d-champion-${c.kind}`}
    >
      {!win ? (
        <motion.div {...enter(0, { y: 22 })} className="flex items-stretch h-10 @2xl:h-14 overflow-hidden rounded-sm shadow-[0_10px_30px_rgba(0,0,0,.5)]" style={{ background: look.gradient, color: look.ink }}>
          <span className="w-10 @2xl:w-16"><Stripes color={look.accent} /></span>
          <span className="flex items-center gap-2 @2xl:gap-3 px-3 @2xl:px-6">
            <TeamLogo teamId={c.team.teamId as TeamId} size="sm" bare />
            <span className="text-[16px] @2xl:text-[25px] font-black tracking-tight whitespace-nowrap">{c.season} 한국시리즈 시상식</span>
          </span>
          <span className="w-10 @2xl:w-16"><Stripes color={look.accent} flip /></span>
        </motion.div>
      ) : (
        <motion.div
          initial={still ? { opacity: 0 } : { clipPath: 'inset(0 50% 0 50%)' }}
          animate={still ? { opacity: 1 } : { clipPath: 'inset(0 0% 0 0%)' }}
          transition={{ duration: 0.7, ease: EASE }}
          className="relative w-[95%] max-w-[1040px] drop-shadow-[0_14px_30px_rgba(0,0,0,.55)]"
        >
          {/* 은색 테두리 → 남색 판 */}
          <div className="rounded-md p-[2px] @2xl:p-[3px]" style={{ background: SILVER }}>
            <div className="relative flex items-stretch h-[84px] @2xl:h-[128px] overflow-hidden rounded-[4px]" style={{ background: look.gradient, color: look.ink }}>
              {/* 구단 로고 */}
              <div className="relative shrink-0 w-[78px] @2xl:w-[158px] flex items-center justify-center bg-gradient-to-b from-white to-[#dbe2ec]" style={c.team.teamId === '신생' ? { background: c.team.primary } : undefined}>
                <motion.span
                  initial={still ? { opacity: 0 } : { opacity: 0, scale: 1.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, delay: 0.45, ease: EASE }}
                >
                  <span className="@2xl:hidden"><TeamLogo teamId={c.team.teamId as TeamId} size="lg" bare /></span>
                  <span className="hidden @2xl:block scale-[1.35]"><TeamLogo teamId={c.team.teamId as TeamId} size="xl" bare /></span>
                </motion.span>
                <span className="absolute inset-x-0 bottom-0 h-1 @2xl:h-1.5" style={{ background: c.team.primary }} />
              </div>
              <span className="shrink-0 w-9 @2xl:w-24"><Stripes color={look.accent} /></span>
              {/* 구단명 · 우승 */}
              <div className="flex-1 min-w-0 flex flex-col justify-center pl-1 pr-2 @2xl:pl-2 @2xl:pr-4">
                <motion.span {...enter(0.5, { x: -24 })} className="truncate text-[11px] @2xl:text-[18px] font-bold opacity-80">
                  {c.season} KPB 한국시리즈
                </motion.span>
                <motion.span {...enter(0.6, { x: -34 })} className="truncate text-[clamp(16px,calc((95cqw-215px)/8.4),30px)] @2xl:text-[clamp(26px,calc((95cqw-425px)/9),56px)] leading-[1.15] font-black tracking-tight">
                  {c.team.shortName} 우승
                </motion.span>
                {c.captain && (
                  <motion.span {...enter(0.72, { x: -24 })} className="truncate text-[11px] @2xl:text-[17px] font-semibold opacity-80">
                    주장 {c.captain}
                  </motion.span>
                )}
              </div>
              {/* 시리즈 전적 */}
              <motion.div {...enter(0.8, { x: 30 })} className="shrink-0 flex flex-col items-center justify-center px-3 @2xl:px-9 bg-white/45 border-l border-black/10">
                <span className="text-[24px] @2xl:text-[50px] leading-none font-black tabular-nums">
                  {c.wins}
                  <span className="mx-1 @2xl:mx-2 opacity-40">:</span>
                  <span className="opacity-60">{c.losses}</span>
                </span>
                <span className="mt-1.5 @2xl:mt-2.5 max-w-[84px] @2xl:max-w-[190px] truncate text-[11px] @2xl:text-[16px] font-bold opacity-80">{c.opponent} 상대</span>
              </motion.div>
              {/* 펼쳐진 뒤 한 번 지나가는 빛 */}
              {!still && (
                <motion.span
                  className="absolute inset-y-0 w-1/4 -skew-x-[27deg] bg-gradient-to-r from-transparent via-white/70 to-transparent"
                  initial={{ left: '-40%' }}
                  animate={{ left: '125%' }}
                  transition={{ duration: 1.3, delay: 1.1, ease: 'easeInOut' }}
                />
              )}
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};
