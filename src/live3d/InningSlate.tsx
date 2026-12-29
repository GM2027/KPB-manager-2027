/**
 * 3D 중계 — 이닝 시작 그래픽 (표시 전용)
 * 수비가 자리로 뛰어나가는 동안 화면 아래쪽에 이닝 · 공격 팀 · 점수 · 이번 이닝 타자 3명과 상대 투수를 보여 준다.
 * 예전의 작은 이닝 자막 상자를 대신한다. 크기는 화면이 아니라 중계 칸의 폭에 맞춘다 (컨테이너 쿼리).
 */
import React from 'react';
import { motion } from 'motion/react';
import { TeamLogo } from '../components/TeamLogo';
import type { TeamId } from '../types/kbo';
import { useUiMotionReduced } from '../utils/uiMotion';
import type { BroadcastData, BroadcastLineupEntry } from './BroadcastGraphics';
import type { Live3DSnapshot } from './types';

const EASE = [0.22, 1, 0.36, 1] as const;

/** 이번 이닝에 나올 타자 3명 (지금 타석의 타자부터 타순대로) */
export function upcomingBatters(lineup: BroadcastLineupEntry[], batterId: string | null | undefined): BroadcastLineupEntry[] {
  if (!lineup.length) return [];
  const at = lineup.findIndex((e) => e.id === batterId);
  if (at < 0) return [];
  return Array.from({ length: Math.min(3, lineup.length) }, (_, i) => lineup[(at + i) % lineup.length]);
}

/** 화면에 머무는 시간(ms): 빠른 배속에서는 첫 투구를 가리지 않게 짧게 */
export const slateHoldMs = (rate: number): number => (rate >= 4 ? 1100 : rate >= 2 ? 1900 : 3000);

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

const Face: React.FC<{ photo?: string; color: string }> = ({ photo, color }) => (
  <span className="relative shrink-0 self-end w-10 h-11 @2xl:w-14 @2xl:h-[60px] overflow-hidden bg-[#1a2f52]">
    {photo && <img src={photo} alt="" className="absolute inset-0 w-full h-full object-cover object-top" />}
    <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: color }} />
  </span>
);

export const InningSlate: React.FC<{ inning: number; half: 'top' | 'bottom'; s: Live3DSnapshot; data: BroadcastData | null }> = ({ inning, half, s, data }) => {
  const still = useUiMotionReduced();
  const top = half === 'top';
  const team = top ? s.away : s.home;
  const other = top ? s.home : s.away;
  const ink = luminance(team.primary) > 0.62 ? '#0b1b36' : '#ffffff';
  const batters = data ? upcomingBatters(top ? data.lineups.away : data.lineups.home, data.batter?.id) : [];
  const slide = (delay: number, x: number) => ({
    initial: still ? { opacity: 0 } : { opacity: 0, x },
    animate: { opacity: 1, x: 0 },
    transition: { duration: 0.5, delay, ease: EASE },
  });
  return (
    <motion.div
      className="@container absolute inset-x-0 bottom-[13%] z-20 flex justify-center pointer-events-none"
      exit={still ? { opacity: 0 } : { opacity: 0, y: 26 }}
      transition={{ duration: 0.3, ease: 'easeIn' }}
      role="status"
      aria-label={`${inning}회${top ? '초' : '말'} ${team.shortName} 공격. ${s.away.shortName} ${s.awayRuns} 대 ${s.homeRuns} ${s.home.shortName}`}
      data-testid="live3d-inning-slate"
    >
      <div className="w-[95%] max-w-[960px] overflow-hidden rounded-md text-white shadow-[0_14px_44px_rgba(0,0,0,.55)]">
        <div className="flex items-stretch h-[76px] @2xl:h-[112px]">
          {/* 이닝 */}
          <motion.div {...slide(0, -90)} className="shrink-0 flex items-center gap-2 @2xl:gap-3 pl-3 pr-4 @2xl:pl-6 @2xl:pr-7 bg-white text-[#0b1b36]">
            <span className="text-[62px] @2xl:text-[98px] leading-none font-black tabular-nums tracking-tight">{inning}</span>
            <span className="flex flex-col items-start gap-1 @2xl:gap-1.5">
              <svg viewBox="0 0 20 24" className="w-4 h-5 @2xl:w-6 @2xl:h-7" aria-hidden="true">
                <path d="M10 1 L18 10 H2 Z" fill={top ? '#d61f2c' : '#cfd6e2'} />
                <path d="M10 23 L2 14 H18 Z" fill={top ? '#cfd6e2' : '#d61f2c'} />
              </svg>
              <span className="text-[19px] @2xl:text-[30px] leading-none font-black">회{top ? '초' : '말'}</span>
            </span>
          </motion.div>
          {/* 공격 팀 */}
          <motion.div {...slide(0.08, -60)} className="relative flex-1 min-w-0 flex items-center gap-2 @2xl:gap-4 px-3 @2xl:px-6 overflow-hidden" style={{ background: team.primary, color: ink }}>
            <span className="absolute -right-6 top-1/2 -translate-y-1/2 opacity-[0.16] scale-[1.7] @2xl:scale-[2.6]">
              <TeamLogo teamId={team.teamId as TeamId} size="lg" bare />
            </span>
            <span className="relative shrink-0 rounded-md bg-white p-1 @2xl:p-1.5">
              <span className="@2xl:hidden">
                <TeamLogo teamId={team.teamId as TeamId} size="sm" bare />
              </span>
              <span className="hidden @2xl:block">
                <TeamLogo teamId={team.teamId as TeamId} size="lg" bare />
              </span>
            </span>
            <span className="relative min-w-0">
              <span className="block truncate text-[20px] @2xl:text-[36px] leading-tight font-black">{team.shortName}</span>
              <span className="block text-[12px] @2xl:text-[16px] font-bold opacity-90">공격</span>
            </span>
          </motion.div>
          {/* 점수 */}
          <motion.div {...slide(0.16, -40)} className="shrink-0 flex flex-col justify-center gap-1 @2xl:gap-2 px-3 @2xl:px-6 bg-[#0b1b36]" data-testid="live3d-inning-slate-score">
            {([[s.away, s.awayRuns], [s.home, s.homeRuns]] as const).map(([t, r]) => (
              <span key={t.teamId} className={`flex items-center gap-2 @2xl:gap-4 ${t.teamId === team.teamId ? '' : 'text-slate-300'}`}>
                <span className="w-1 h-5 @2xl:h-8 rounded-sm ring-1 ring-white/30" style={{ background: t.primary }} />
                <span className="flex-1 max-w-[74px] @2xl:max-w-[130px] truncate text-[13px] @2xl:text-[18px] font-bold">{t.shortName}</span>
                <span className="min-w-[22px] text-right text-[22px] @2xl:text-[34px] leading-none font-black tabular-nums">{r}</span>
              </span>
            ))}
          </motion.div>
        </div>
        {/* 이번 이닝 타자 · 상대 투수 */}
        {batters.length > 0 && (
          <motion.div
            initial={still ? { opacity: 0 } : { opacity: 0, y: -22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.42, ease: EASE }}
            className="flex items-stretch h-[52px] @2xl:h-[72px] bg-[#0f2447]"
          >
            {batters.map((b, i) => (
              <span key={b.id} className={`flex-1 min-w-0 items-center gap-2 @2xl:gap-3 pl-2 @2xl:pl-4 border-r border-white/10 ${i === 2 ? 'hidden @lg:flex' : 'flex'}`}>
                <span className="hidden @md:flex self-stretch items-end">
                  <Face photo={b.photo} color={team.primary} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] @2xl:text-[19px] font-black leading-tight">{b.name}</span>
                  <span className="block truncate text-[11px] @2xl:text-[14px] font-semibold tabular-nums text-slate-300">
                    {b.order}번, 타율 {b.avg}
                  </span>
                </span>
              </span>
            ))}
            {data && (
              <span className="flex-1 min-w-0 flex items-center gap-2 @2xl:gap-3 pl-2 @2xl:pl-4 bg-[#071630]">
                <span className="hidden @md:flex self-stretch items-end">
                  <Face photo={data.pitcher.photo} color={other.primary} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] @2xl:text-[19px] font-black leading-tight">{data.pitcher.name}</span>
                  <span className="block truncate text-[11px] @2xl:text-[14px] font-semibold tabular-nums text-sky-300">투수, ERA {data.pitcher.era}</span>
                </span>
              </span>
            )}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
};
