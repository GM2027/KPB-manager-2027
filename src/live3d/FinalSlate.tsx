/**
 * 3D 중계 — 경기 종료 그래픽 (표시 전용)
 * 선수들이 모여 기뻐하는 동안 화면 아래쪽에 최종 점수 · 이닝별 득점 · 안타와 실책을 보여 준다.
 */
import React from 'react';
import { motion } from 'motion/react';
import { TeamLogo } from '../components/TeamLogo';
import type { TeamId } from '../types/kbo';
import { useUiMotionReduced } from '../utils/uiMotion';
import type { Live3DSnapshot, Live3DTeamLook } from './types';

const EASE = [0.22, 1, 0.36, 1] as const;

/** 화면에 머무는 시간(ms) */
export const finalSlateMs = (rate: number): number => Math.max(2800, 6200 / Math.max(1, rate));

/** 경기 종료 옆에 붙는 한마디 (노히트노런 → 끝내기 → 연장 순으로 하나만) */
export function finalNote(s: Live3DSnapshot): string | null {
  if ((s.awayHits === 0 && s.awayRuns === 0) || (s.homeHits === 0 && s.homeRuns === 0)) {
    return `${(s.awayHits === 0 && s.awayRuns === 0 ? s.home : s.away).shortName} 노히트노런`;
  }
  if (s.awayRuns === s.homeRuns) return '무승부';
  if (s.homeRuns > s.awayRuns && s.half === 'bottom' && s.inning >= 9) return `${s.home.shortName} 끝내기 승리`;
  return s.inning > 9 ? `연장 ${s.inning}회` : null;
}

const Side: React.FC<{ team: Live3DTeamLook; runs: number; lost: boolean; right?: boolean; still: boolean }> = ({ team, runs, lost, right, still }) => (
  <motion.div
    initial={still ? { opacity: 0 } : { opacity: 0, x: right ? 70 : -70 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ duration: 0.55, delay: 0.12, ease: EASE }}
    className={`relative flex-1 min-w-0 flex items-center gap-2 @2xl:gap-5 px-2 @2xl:px-5 ${right ? 'flex-row-reverse text-right' : ''}`}
  >
    <span className={`absolute inset-y-0 w-1 @2xl:w-2 ${right ? 'right-0' : 'left-0'}`} style={{ background: team.primary }} />
    <span className={`shrink-0 rounded-md bg-white p-1 @2xl:p-1.5 ${right ? 'mr-1 @2xl:mr-2' : 'ml-1 @2xl:ml-2'} ${lost ? 'opacity-70' : ''}`}>
      <span className="@2xl:hidden"><TeamLogo teamId={team.teamId as TeamId} size="sm" bare /></span>
      <span className="hidden @2xl:block"><TeamLogo teamId={team.teamId as TeamId} size="lg" bare /></span>
    </span>
    <span className={`flex-1 min-w-0 truncate text-[15px] @2xl:text-[30px] font-black tracking-tight ${lost ? 'text-[#a9b4c6]' : ''}`}>{team.shortName}</span>
    <span className={`shrink-0 text-[42px] @2xl:text-[78px] leading-none font-black tabular-nums ${lost ? 'text-[#a9b4c6]' : ''}`}>{runs}</span>
  </motion.div>
);

export const FinalSlate: React.FC<{ s: Live3DSnapshot }> = ({ s }) => {
  const still = useUiMotionReduced();
  const note = finalNote(s);
  const n = Math.max(9, s.linescore.away.length, s.linescore.home.length);
  const rows = [
    { team: s.away, line: s.linescore.away, tot: [s.awayRuns, s.awayHits, s.boardInfo?.awayErrors] },
    { team: s.home, line: s.linescore.home, tot: [s.homeRuns, s.homeHits, s.boardInfo?.homeErrors] },
  ];
  return (
    <motion.div
      className="@container absolute inset-x-0 bottom-[5%] z-20 flex justify-center pointer-events-none"
      exit={still ? { opacity: 0 } : { opacity: 0, y: 24 }}
      transition={{ duration: 0.35, ease: 'easeIn' }}
      role="status"
      aria-label={`경기 종료. ${s.away.shortName} ${s.awayRuns} 대 ${s.homeRuns} ${s.home.shortName}${note ? `. ${note}` : ''}`}
      data-testid="live3d-final-slate"
    >
      <div className="w-[95%] max-w-[980px] text-white drop-shadow-[0_14px_30px_rgba(0,0,0,.55)]">
        <div className="flex items-stretch">
          <motion.span
            initial={still ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="rounded-t-md bg-[#c8102e] px-3 @2xl:px-6 py-1 @2xl:py-1.5 text-[14px] @2xl:text-[21px] font-black"
          >
            경기 종료
          </motion.span>
          {note && (
            <motion.span
              initial={still ? { opacity: 0 } : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.5, ease: EASE }}
              className="ml-1 rounded-t-md bg-white px-3 @2xl:px-5 py-1 @2xl:py-1.5 text-[13px] @2xl:text-[19px] font-black text-[#0b1b42]"
            >
              {note}
            </motion.span>
          )}
        </div>
        <div className="flex items-stretch h-[72px] @2xl:h-[112px] overflow-hidden rounded-tr-md bg-[#0b1b42]">
          <Side team={s.away} runs={s.awayRuns} lost={s.awayRuns < s.homeRuns} still={still} />
          <span className="w-px my-3 @2xl:my-5 bg-white/25" />
          <Side team={s.home} runs={s.homeRuns} lost={s.homeRuns < s.awayRuns} right still={still} />
        </div>
        {/* 이닝별 득점 · 안타 · 실책 */}
        <motion.div
          initial={still ? { opacity: 0 } : { opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.5, ease: EASE }}
          className="rounded-b-md bg-[#071230] px-2 @2xl:px-5 py-1.5 @2xl:py-2.5"
        >
          <table className="w-full table-fixed text-center text-[11px] @2xl:text-[17px] font-bold tabular-nums">
            <thead>
              <tr className="text-[#8f9cb3]">
                <th className="w-[19%]" />
                {Array.from({ length: n }, (_, i) => <th key={i} className="font-semibold">{i + 1}</th>)}
                {['R', 'H', 'E'].map((x) => <th key={x} className="font-black">{x}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ team, line, tot }) => (
                <tr key={team.teamId}>
                  <th className="truncate text-left font-black">{team.shortName}</th>
                  {Array.from({ length: n }, (_, i) => (
                    <td key={i} className={line[i] ? '' : 'text-[#8f9cb3]'}>{line[i] ?? '-'}</td>
                  ))}
                  {tot.map((v, i) => <td key={i} className={i ? '' : 'font-black text-[#ffd44d]'}>{v ?? '-'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </div>
    </motion.div>
  );
};
