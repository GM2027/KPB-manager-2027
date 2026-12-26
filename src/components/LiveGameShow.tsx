/**
 * 실시간 경기 시작·종료 화면 (표시 전용 · 경기 엔진과 결과에는 영향 없음)
 * - LiveGameIntro: 첫 투구 전에 선발 투수와 타순을 차례로 소개
 * - LiveFinalHero: 최종 점수, 승리 구단, 경기 MVP 강조
 */
import { motion } from 'motion/react';
import React from 'react';
import { KBO_TEAMS } from '../data/kboTeams';
import { TEAM_UI_THEMES } from '../data/realKboHistories';
import type { RealisticGameSimResult } from '../engine/gamePlayEngine';
import { resolvePlayerPortraitSync } from '../engine/playerPortraitEngine';
import type { BoxscoreBatterLine, BoxscorePitcherLine, Player, TeamId } from '../types/kbo';
import { AnimatedNumber } from './AnimatedNumber';
import { TeamLogo } from './TeamLogo';

const clubName = (t: TeamId): string => KBO_TEAMS[t]?.name ?? t;
const clubShort = (t: TeamId): string => KBO_TEAMS[t]?.shortName ?? t;
const clubColor = (t: TeamId): string => TEAM_UI_THEMES[t]?.primaryLight ?? KBO_TEAMS[t]?.primaryColor ?? '#334155';
const onClub = (t: TeamId): string => TEAM_UI_THEMES[t]?.onPrimary ?? '#ffffff';

const Face: React.FC<{ player: Player; className: string }> = ({ player, className }) => {
  const r = resolvePlayerPortraitSync(player);
  return (
    <img
      src={r.src}
      alt=""
      draggable={false}
      onError={(e) => {
        if (e.currentTarget.src !== r.fallbackSilhouetteSrc) e.currentTarget.src = r.fallbackSilhouetteSrc;
      }}
      className={className}
    />
  );
};

export interface IntroSide {
  teamId: TeamId;
  label: string;
  pitcher: Player;
  pitcherNote: string;
  lineup: { player: Player; pos: string; note: string }[];
}

const SideColumn: React.FC<{ side: IntroSide; from: number }> = ({ side, from }) => (
  <section className="min-w-0 rounded-xl overflow-hidden bg-[#0b1424] border border-white/10" aria-label={`${clubName(side.teamId)} 선발 라인업`}>
    <motion.div
      initial={{ opacity: 0, x: from }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="relative overflow-hidden h-36 sm:h-40"
      style={{ background: `linear-gradient(115deg, ${clubColor(side.teamId)}, color-mix(in srgb, ${clubColor(side.teamId)} 45%, #050a14))`, color: onClub(side.teamId) }}
    >
      <Face player={side.pitcher} className="absolute -right-1 sm:right-3 bottom-0 h-[56%] sm:h-[94%] w-auto object-contain object-bottom" />
      <div className="absolute left-2.5 sm:left-4 top-2.5 sm:top-4 right-2 sm:right-32">
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <span className="shrink-0 rounded bg-white p-0.5 sm:p-1">
            <TeamLogo teamId={side.teamId} size="sm" bare />
          </span>
          <div className="min-w-0 leading-tight">
            <div className="text-[12px] font-bold">{side.label}</div>
            <div className="text-[15px] sm:text-xl font-black truncate">{clubShort(side.teamId)}</div>
          </div>
        </div>
        <div className="mt-1.5 sm:mt-3 leading-tight [text-shadow:0_1px_3px_rgba(0,0,0,.55)] text-white">
          <div className="text-[12px] font-bold">선발 투수</div>
          <div className="text-base sm:text-2xl font-black truncate">{side.pitcher.name}</div>
          <div className="text-[12px] sm:text-[13px] max-sm:w-28">{side.pitcherNote}</div>
        </div>
      </div>
    </motion.div>
    <ol>
      {side.lineup.map((b, i) => (
        <motion.li
          key={b.player.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: 0.35 + i * 0.09, ease: 'easeOut' }}
          className="flex items-center gap-1.5 sm:gap-3 px-2 sm:px-4 h-9 sm:h-11 border-t border-white/8"
        >
          <span className="w-4 text-center text-[13px] sm:text-base font-black tabular-nums text-slate-300">{i + 1}</span>
          <span className="shrink-0 w-7 h-8 sm:w-9 sm:h-10 overflow-hidden rounded-sm bg-white/5">
            <Face player={b.player} className="w-full h-full object-contain object-bottom" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] sm:text-[15px] font-extrabold text-white">{b.player.name}</span>
          <span className="shrink-0 text-[12px] sm:text-[13px] font-bold text-slate-300">{b.pos}</span>
          <span className="hidden sm:block shrink-0 w-28 text-right text-[13px] tabular-nums text-slate-300">{b.note}</span>
        </motion.li>
      ))}
    </ol>
  </section>
);

export const LiveGameIntro: React.FC<{ away: IntroSide; home: IntroSide; title: string; sub: string; onStart: () => void }> = ({ away, home, title, sub, onStart }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.25 }}
    className="fixed inset-0 z-[94] bg-[#050a14] text-white flex flex-col"
    role="dialog"
    aria-modal="true"
    aria-label="오늘의 선발 라인업"
    data-testid="live-intro"
  >
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="min-h-full max-w-[1100px] mx-auto px-2.5 sm:px-5 py-3 sm:py-6 flex flex-col justify-center gap-3 sm:gap-5">
        <header className="px-1">
          <h1 className="text-xl sm:text-3xl font-black tracking-tight">{title}</h1>
          <p className="mt-0.5 text-[13px] sm:text-sm text-slate-300">{sub}</p>
        </header>
        <div className="grid grid-cols-2 gap-2 sm:gap-4">
          <SideColumn side={away} from={-24} />
          <SideColumn side={home} from={24} />
        </div>
      </div>
    </div>
    <div className="shrink-0 border-t border-white/10 px-3 py-2.5 flex justify-center">
      <button type="button" onClick={onStart} autoFocus data-testid="live-intro-start" className="w-full sm:w-72 py-3 rounded-lg bg-white text-slate-950 text-base font-black hover:bg-slate-200">
        경기 시작
      </button>
    </div>
  </motion.div>
);

// ───────────────────────── 경기 종료 ─────────────────────────

const batScore = (b: BoxscoreBatterLine): number => b.H * 1.2 + b.HR * 3.2 + b.RBI * 1.6 + b.R * 0.7;
const pitScore = (p: BoxscorePitcherLine): number => p.outs * 0.32 + p.SO * 0.28 - p.ER * 1.7 - (p.H + p.BB) * 0.18 + (p.W ? 1 : 0) + (p.SV ? 1.8 : 0);

export interface GameMvp {
  teamId: TeamId;
  playerId: string;
  name: string;
  line: string;
}

/** 경기 MVP: 이긴 팀(무승부면 양 팀)에서 박스스코어 기여가 가장 큰 선수 */
export function pickGameMvp(r: RealisticGameSimResult, awayTeam: TeamId, homeTeam: TeamId): GameMvp | null {
  const sides: [TeamId, BoxscoreBatterLine[], BoxscorePitcherLine[], number][] = [
    [awayTeam, r.awayBatters, r.awayPitchers, r.awayRuns - r.homeRuns],
    [homeTeam, r.homeBatters, r.homePitchers, r.homeRuns - r.awayRuns],
  ];
  let best: (GameMvp & { score: number }) | null = null;
  for (const [teamId, bats, pits, diff] of sides) {
    if (diff < 0) continue;
    for (const b of bats) {
      const score = batScore(b);
      if (!best || score > best.score) {
        best = {
          teamId,
          playerId: b.playerId,
          name: b.name,
          score,
          line: [`${b.AB}타수 ${b.H}안타`, b.HR ? `${b.HR}홈런` : '', b.RBI ? `${b.RBI}타점` : '', b.R ? `${b.R}득점` : ''].filter(Boolean).join(' · '),
        };
      }
    }
    for (const p of pits) {
      const score = pitScore(p);
      if (!best || score > best.score) {
        best = {
          teamId,
          playerId: p.playerId,
          name: p.name,
          score,
          line: `${Math.floor(p.outs / 3)}${p.outs % 3 ? `.${p.outs % 3}` : ''}이닝 ${p.ER}자책 · ${p.SO}탈삼진${p.W ? ' · 승리' : p.SV ? ' · 세이브' : ''}`,
        };
      }
    }
  }
  if (!best) return null;
  const { score: _score, ...mvp } = best;
  return mvp;
}

const FinalScore: React.FC<{ team: TeamId; runs: number; dim: boolean }> = ({ team, runs, dim }) => (
  <div className={`flex-1 min-w-0 flex flex-col items-center gap-1.5 ${dim ? 'opacity-55' : ''}`}>
    <span className="rounded-lg bg-white p-1.5">
      <TeamLogo teamId={team} size="lg" bare />
    </span>
    <span className="text-sm font-bold truncate max-w-full">{clubShort(team)}</span>
    <AnimatedNumber value={runs} durationMs={700} countOnMount className="text-6xl sm:text-7xl font-black tabular-nums leading-none" />
  </div>
);

export const LiveFinalHero: React.FC<{
  result: RealisticGameSimResult;
  awayTeam: TeamId;
  homeTeam: TeamId;
  userTeam: TeamId;
  mvp: GameMvp | null;
  mvpPlayer?: Player;
}> = ({ result, awayTeam, homeTeam, userTeam, mvp, mvpPlayer }) => {
  const winner = result.awayRuns === result.homeRuns ? null : result.awayRuns > result.homeRuns ? awayTeam : homeTeam;
  const tint = clubColor(winner ?? userTeam);
  return (
    <div className="relative overflow-hidden text-white" style={{ background: `linear-gradient(180deg, ${tint}, color-mix(in srgb, ${tint} 30%, #070d19))` }} data-testid="live-final-hero">
      <div className="px-5 pt-5 text-center">
        <div className="text-[13px] font-bold">
          경기 종료{result.isWalkOff ? ' · 끝내기' : ''}
          {winner ? (winner === userTeam ? ' · 우리 팀 승리' : ' · 우리 팀 패배') : ' · 무승부'}
        </div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }} className="text-3xl sm:text-4xl font-black tracking-tight">
          {winner ? `${clubShort(winner)} 승리` : '승부를 가리지 못했다'}
        </motion.div>
      </div>
      <div className="px-4 py-4 flex items-center justify-center gap-2">
        <FinalScore team={awayTeam} runs={result.awayRuns} dim={winner === homeTeam} />
        <span className="text-3xl font-black text-white/60 self-end mb-3">:</span>
        <FinalScore team={homeTeam} runs={result.homeRuns} dim={winner === awayTeam} />
      </div>
      {mvp && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.55, ease: 'easeOut' }}
          className="mx-4 mb-4 rounded-xl bg-white text-slate-950 flex items-stretch overflow-hidden"
          data-testid="live-game-mvp"
        >
          <span className="shrink-0 w-24 h-24 self-end overflow-hidden" style={{ background: `color-mix(in srgb, ${clubColor(mvp.teamId)} 18%, #fff)` }}>
            {mvpPlayer && <Face player={mvpPlayer} className="w-full h-full object-contain object-bottom" />}
          </span>
          <div className="min-w-0 px-4 self-center">
            <div className="text-[13px] font-bold text-slate-600">경기 MVP</div>
            <div className="text-2xl font-black leading-tight truncate">{mvp.name}</div>
            <div className="text-[13px] text-slate-700">{mvp.line}</div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
