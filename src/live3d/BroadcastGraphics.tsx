/**
 * 3D 중계 — TV 중계 스타일 그래픽
 *  · 경기 시작 매치업 화면 (양 팀 색 띠 + 엠블럼 + 구장)
 *  · 1회 공격 시작 시 타순 (BATTING ORDER)
 *  · 투수 등판 시 시즌 기록 카드
 *  · 하단 스코어 바 (이닝 · 팀 · 점수 · 주자 · 볼카운트 · 아웃 · 투구수 · 구속 · 투수 · 타자)
 * 방송사·후원사 로고는 넣지 않는다. 화면 표시 전용 (경기 상태 변경 없음).
 */
import React, { useEffect, useRef, useState } from 'react';
import type { LiveBattedBall } from '../engine/liveGameEngine';
import { TeamLogo } from '../components/TeamLogo';
import type { TeamId } from '../types/kbo';
import type { Live3DSnapshot, Live3DTeamLook } from './types';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { LIVE3D_ASSET_BASE } from './assetRegistry';

/** 타순 화면 팀별 배경 이미지 (public/live3d/lineup) — 없는 구단(신생 등)은 팀 색 단색 */
const LINEUP_BG: Partial<Record<TeamId, string>> = {
  LG: 'lg',
  한화: 'hanwha',
  SSG: 'ssg',
  삼성: 'samsung',
  NC: 'nc',
  KT: 'kt',
  롯데: 'lotte',
  KIA: 'kia',
  두산: 'doosan',
  키움: 'kiwoom',
};

function lineupBg(team: Live3DTeamLook): React.CSSProperties {
  const f = LINEUP_BG[team.teamId as TeamId];
  if (!f) return { background: team.primary };
  return {
    backgroundColor: team.primary,
    backgroundImage: `url("${resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/lineup/${f}.jpg`)}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

export interface BroadcastLineupEntry {
  order: number;
  id: string;
  name: string;
  hand: 'L' | 'R' | 'S';
  avg: string;
  photo?: string;
}

export interface BroadcastData {
  season: number;
  awayFull: string;
  homeFull: string;
  lineups: { away: BroadcastLineupEntry[]; home: BroadcastLineupEntry[] };
  batter: { id: string; name: string; order: number | null; avg: string } | null;
  pitcher: { id: string; name: string; photo?: string; era: string; stats: [string, string | number][] };
}

interface Props {
  snapshot: Live3DSnapshot;
  data: BroadcastData;
  batted: LiveBattedBall | null;
  /** 스크립트 재생 중 (타구 등) */
  playing?: boolean;
}

const CSS = `
@keyframes tvIn{0%{opacity:0;transform:scale(1.04)}100%{opacity:1;transform:none}}
@keyframes tvBandL{0%{transform:translateX(-100%)}100%{transform:none}}
@keyframes tvBandR{0%{transform:translateX(100%)}100%{transform:none}}
@keyframes tvUp{0%{opacity:0;transform:translateY(18px)}100%{opacity:1;transform:none}}
@keyframes tvLeft{0%{opacity:0;transform:translateX(-30px)}100%{opacity:1;transform:none}}
@keyframes tvCard{0%{opacity:0;transform:translateY(12px)}100%{opacity:1;transform:none}}
@keyframes tvPulse{0%,100%{opacity:1}50%{opacity:.4}}
.tv-dots{background-image:radial-gradient(rgba(255,255,255,.07) 1px,transparent 1.2px);background-size:6px 6px}
@keyframes tvSheen{0%{left:-70%}30%,100%{left:140%}}
.tv-panel{background:linear-gradient(180deg,#242838 0%,#10121a 48%,#07080d 100%)}
.tv-gloss{position:relative;overflow:hidden}
.tv-gloss::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(255,255,255,.26) 0%,rgba(255,255,255,.06) 46%,rgba(0,0,0,.10) 54%,rgba(0,0,0,.24) 100%)}
.tv-sheen{position:relative;overflow:hidden}
.tv-sheen::before{content:'';position:absolute;top:0;bottom:0;width:45%;left:-70%;z-index:2;pointer-events:none;background:linear-gradient(100deg,transparent,rgba(255,255,255,.28),transparent);animation:tvSheen 5s ease-in-out 1s infinite}
.tv-edge{box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 4px 14px rgba(0,0,0,.55)}
`;

function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.62 ? '#0b1220' : '#ffffff';
}

const Logo: React.FC<{ team: Live3DTeamLook; px: number }> = ({ team, px }) => (
  <div style={{ width: px, height: px }} className="flex items-center justify-center shrink-0">
    <div style={{ transform: `scale(${px / 80})` }}>
      <TeamLogo teamId={team.teamId as TeamId} size="xl" bare />
    </div>
  </div>
);

/** ① 매치업 */
const Matchup: React.FC<{ s: Live3DSnapshot; d: BroadcastData }> = ({ s, d }) => (
  <div className="absolute inset-0 z-30 flex flex-col justify-center pointer-events-none animate-[tvIn_.4s_ease-out]" data-testid="live3d-matchup">
    <div className="self-center px-4 py-1 bg-slate-900/95 text-white text-[11px] font-black tracking-wide">{d.season} KBO 리그</div>
    <div className="relative flex h-[34%] min-h-[120px] gap-[3px] bg-black/85">
      {[
        [s.away, 'L'],
        [s.home, 'R'],
      ].map(([t, sd]) => (
        <div
          key={sd as string}
          className={`tv-dots relative flex-1 flex items-center justify-center overflow-hidden ${sd === 'L' ? 'rounded-r-2xl animate-[tvBandL_.45s_ease-out]' : 'rounded-l-2xl animate-[tvBandR_.45s_ease-out]'}`}
          style={
            LINEUP_BG[(t as Live3DTeamLook).teamId as TeamId]
              ? lineupBg(t as Live3DTeamLook)
              : { background: `linear-gradient(180deg, ${(t as Live3DTeamLook).primary}, ${(t as Live3DTeamLook).primary}d0)` }
          }
        >
          <span className="absolute inset-0 bg-gradient-to-b from-white/20 via-transparent to-black/35" />
          <div className="relative drop-shadow-[0_6px_14px_rgba(0,0,0,.45)] animate-[tvUp_.5s_ease-out_.15s_both]">
            <Logo team={t as Live3DTeamLook} px={120} />
          </div>
        </div>
      ))}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[54px] h-[54px] rounded-full tv-panel tv-edge border-2 border-white/80 flex items-center justify-center text-[20px] font-black italic text-white animate-[tvIn_.4s_ease-out_.3s_both]">
        VS
      </div>
    </div>
    <div className="flex items-center bg-black/90 px-4 py-1.5">
      <span className="flex-1 text-[15px] sm:text-[20px] font-black text-slate-300">{d.awayFull}</span>
      <span className="text-[11px] sm:text-[13px] font-bold text-white">{s.stadium.name}</span>
      <span className="flex-1 text-right text-[15px] sm:text-[20px] font-black text-slate-300">{d.homeFull}</span>
    </div>
  </div>
);

/** ② 타순 — 두 팀 한 화면 (원정 위 · 홈 아래) */
const LineupRow: React.FC<{ team: Live3DTeamLook; full: string; lineup: BroadcastLineupEntry[]; delay: number; label: string }> = ({ team, full, lineup, delay, label }) => (
  <div className="relative pl-6 pr-1.5 pb-1.5" style={lineupBg(team)}>
    <span className="absolute left-1 top-2 text-[9px] sm:text-[10px] font-black text-white [writing-mode:vertical-rl] [text-orientation:upright] drop-shadow-[0_1px_2px_rgba(0,0,0,.9)]">
      {label}
    </span>
    <div className="bg-black/60 px-2.5 pt-1.5 pb-1 flex items-center justify-between">
      <span className="flex items-center gap-1.5">
        <span className="w-[18px] h-[18px] bg-white rounded-sm flex items-center justify-center overflow-hidden">
          <span className="scale-[0.8]">
            <TeamLogo teamId={team.teamId as TeamId} size="xs" bare />
          </span>
        </span>
        <span className="text-[11px] sm:text-[13px] font-black text-white">{full}</span>
      </span>
      <span className="text-[9px] sm:text-[10px] font-black tracking-[0.18em] text-slate-400">BATTING ORDER</span>
    </div>
    <div className="bg-black/30 grid grid-cols-9 gap-[2px] px-1 pb-1">
      {lineup.slice(0, 9).map((e, i) => (
        <div key={e.id} className="flex flex-col min-w-0 animate-[tvCard_.35s_ease-out_both]" style={{ animationDelay: `${delay + i * 0.04}s` }}>
          <div className="relative aspect-[5/6] overflow-hidden tv-dots" style={{ background: `linear-gradient(180deg, rgba(0,0,0,.55) 40%, ${team.primary}66)` }}>
            {e.photo && <img src={e.photo} alt="" className="absolute inset-0 w-full h-full object-cover object-top" />}
            <span className="absolute left-0.5 top-0.5 min-w-[13px] h-[14px] px-0.5 text-[9.5px] leading-[14px] text-center font-black text-white" style={{ background: '#e11d74' }}>
              {e.order}
            </span>
            <span className="absolute left-0.5 top-[16px] text-[9px] font-black text-white/85 drop-shadow">{e.hand}</span>
          </div>
          <div className="py-[1px] text-center text-[9px] sm:text-[11.5px] font-black truncate" style={{ background: team.primary, color: textOn(team.primary) }}>
            {e.name}
          </div>
          <div className="py-[1px] text-center text-[9.5px] sm:text-[12.5px] font-black text-white tabular-nums bg-black/75">{e.avg}</div>
        </div>
      ))}
    </div>
  </div>
);

const Lineups: React.FC<{ s: Live3DSnapshot; d: BroadcastData }> = ({ s, d }) => (
  <div className="absolute inset-x-0 top-[5%] flex justify-center pointer-events-none animate-[tvIn_.4s_ease-out] z-20" data-testid="live3d-lineup">
    <div className="w-[96%] max-w-[860px] flex flex-col gap-1 shadow-2xl">
      <div className="self-start px-2.5 py-0.5 bg-black text-white text-[10px] sm:text-[11px] font-black tracking-wide">
        {d.season} 선발 라인업 · {s.stadium.name}
      </div>
      <LineupRow team={s.away} full={d.awayFull} lineup={d.lineups.away} delay={0} label="원정" />
      <LineupRow team={s.home} full={d.homeFull} lineup={d.lineups.home} delay={0.25} label="홈" />
    </div>
  </div>
);

/** ③ 투수 시즌 카드 */
const PitcherCard: React.FC<{ team: Live3DTeamLook; d: BroadcastData }> = ({ team, d }) => (
  <div className="absolute left-2 sm:left-[6%] top-[22%] w-[150px] sm:w-[180px] pointer-events-none animate-[tvLeft_.4s_ease-out] shadow-2xl" data-testid="live3d-pitcher-card">
    <div className="tv-gloss tv-sheen px-2 pt-1 pb-1 border-t-2" style={{ background: team.primary, borderColor: '#e11d74' }}>
      <div className="text-[10px] font-bold" style={{ color: textOn(team.primary), opacity: 0.85 }}>
        {team.shortName}
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-[16px] sm:text-[19px] font-black truncate" style={{ color: textOn(team.primary) }}>
          {d.pitcher.name}
        </span>
        <span className="text-[16px] sm:text-[19px] font-black italic tabular-nums" style={{ color: textOn(team.primary) }}>
          {d.pitcher.era}
        </span>
      </div>
    </div>
    <div className="bg-black px-2 py-0.5 text-[10.5px] font-black text-white">{d.season} 시즌</div>
    <div className="bg-white px-2 py-1 rounded-br-2xl">
      {d.pitcher.stats.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between leading-tight py-[1px]">
          <span className="text-[10.5px] font-bold text-slate-700">{k}</span>
          <span className="text-[14px] sm:text-[16px] font-black italic tabular-nums" style={{ color: team.primary === '#ffffff' ? '#0b1220' : team.primary }}>
            {v}
          </span>
        </div>
      ))}
    </div>
  </div>
);

const Bases: React.FC<{ bases: Live3DSnapshot['bases']; away: string; home: string }> = ({ bases }) => (
  <svg viewBox="0 0 44 20" className="w-[38px] h-[18px]">
    {[
      [33, 10, 0],
      [22, 6, 1],
      [11, 10, 2],
    ].map(([x, y, i]) => (
      <rect key={i} x={x - 4.5} y={y - 4.5} width={9} height={9} transform={`rotate(45 ${x} ${y})`} fill={bases[i] ? '#ffffff' : 'rgba(255,255,255,.12)'} stroke="rgba(255,255,255,.75)" strokeWidth={0.9} />
    ))}
  </svg>
);

/** ④ 하단 스코어 바 */
const ScoreBar: React.FC<{ s: Live3DSnapshot; d: BroadcastData; offense: Live3DTeamLook; defense: Live3DTeamLook }> = ({ s, d, offense, defense }) => {
  const outs = s.phase === 'HALF_END' ? 0 : s.outs;
  const lp = s.lastPitch;
  return (
    <div className="absolute inset-x-0 bottom-0 pointer-events-none animate-[tvUp_.3s_ease-out]" data-testid="live3d-scorebug">
      <div className="h-[2px]" style={{ background: `linear-gradient(90deg, ${s.away.primary}, #e11d74 50%, ${s.home.primary})` }} />
      <div className="tv-panel flex flex-wrap items-stretch text-white text-[12px] sm:text-[13px] font-black shadow-[inset_0_1px_0_rgba(255,255,255,.14)]">
        <div className="tv-gloss tv-sheen hidden sm:flex items-center px-3 bg-gradient-to-r from-blue-800 to-blue-600 text-[10.5px] tracking-wide whitespace-nowrap">{d.season} KBO 리그</div>
        <div className="flex items-center gap-1.5 px-2 py-1">
          <span className="px-1.5 rounded-sm border border-white/50 text-[11px] leading-[16px] tabular-nums">
            {s.isFinal ? '종료' : `${s.inning} ${s.half === 'top' ? '▲' : '▼'}`}
          </span>
          <span className="w-[34px] text-center truncate">{s.away.shortName}</span>
          <span key={`a${s.awayRuns}`} className="tv-gloss min-w-[22px] h-[20px] px-1 rounded-[5px] text-center leading-[20px] tabular-nums shadow-[0_1px_3px_rgba(0,0,0,.6)] animate-[tvCard_.4s_ease-out]" style={{ background: s.away.primary, color: textOn(s.away.primary) }}>
            {s.awayRuns}
          </span>
          <Bases bases={s.bases} away={s.away.primary} home={s.home.primary} />
          <span key={`h${s.homeRuns}`} className="tv-gloss min-w-[22px] h-[20px] px-1 rounded-[5px] text-center leading-[20px] tabular-nums shadow-[0_1px_3px_rgba(0,0,0,.6)] animate-[tvCard_.4s_ease-out]" style={{ background: s.home.primary, color: textOn(s.home.primary) }}>
            {s.homeRuns}
          </span>
          <span className="w-[34px] text-center truncate">{s.home.shortName}</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1">
          <span className="px-1.5 rounded border border-white/30 tabular-nums text-[12px] leading-[18px]">
            {s.balls}-{s.strikes}
          </span>
          <span className="inline-flex gap-[3px]">
            {[0, 1].map((i) => (
              <span key={i} className="w-[9px] h-[9px] rounded-full" style={{ background: i < outs ? '#ef4444' : 'rgba(255,255,255,.18)', boxShadow: i < outs ? '0 0 6px #ef4444' : undefined }} />
            ))}
          </span>
          <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-300 tabular-nums">
            <svg viewBox="0 0 12 12" className="w-[11px] h-[11px]">
              <circle cx="6" cy="6" r="5.2" fill="#f8fafc" />
              <path d="M3 2.4 Q5 6 3 9.6 M9 2.4 Q7 6 9 9.6" stroke="#ef4444" strokeWidth="0.9" fill="none" />
            </svg>
            {s.pitcherPitchCount}
          </span>
          {lp && (
            <span key={lp.id} className="ml-0.5 px-1.5 rounded bg-yellow-400 text-slate-950 text-[11px] leading-[18px] tabular-nums animate-[tvCard_.3s_ease-out]">
              {lp.velocityKmh}km
            </span>
          )}
        </div>
        <div className="flex flex-1 min-w-[220px] items-stretch">
          <div className="tv-gloss flex-1 min-w-0 flex items-center gap-1 px-2" style={{ background: defense.primary, color: textOn(defense.primary) }}>
            <span className="px-1 rounded-sm text-[10px] bg-[#e11d74] text-white">P</span>
            <span className="truncate">{d.pitcher.name}</span>
          </div>
          <div className="tv-gloss flex-1 min-w-0 flex items-center gap-1 px-2 border-l border-black/30" style={{ background: offense.primary, color: textOn(offense.primary) }}>
            {d.batter?.order && <span className="text-[11px] opacity-90">{d.batter.order}</span>}
            <span className="truncate">{d.batter?.name ?? '-'}</span>
            <span className="ml-auto italic tabular-nums text-[11.5px]">{d.batter?.avg ?? ''}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

/** 왼쪽 위 스코어보드 */
const CornerBoard: React.FC<{ s: Live3DSnapshot }> = ({ s }) => {
  const awayBat = s.half === 'top';
  const outs = s.phase === 'HALF_END' ? 0 : s.outs;
  return (
    <div className="tv-panel tv-edge mt-1 flex items-stretch rounded-[5px] overflow-hidden border border-white/20 text-white animate-[tvLeft_.35s_ease-out]" data-testid="live3d-corner-board">
      <div className="flex flex-col">
        {(
          [
            [s.away, s.awayRuns, awayBat],
            [s.home, s.homeRuns, !awayBat],
          ] as const
        ).map(([t, r, bat]) => (
          <div key={t.teamId} className="tv-gloss flex items-center h-[17px] border-b border-black/30 last:border-b-0" style={{ background: `linear-gradient(90deg, ${t.primary}, ${t.primary}b3)` }}>
            <div className="w-[17px] h-[17px] flex items-center justify-center bg-white/95 shrink-0">
              <div className="scale-[0.75]">
                <TeamLogo teamId={t.teamId as TeamId} size="xs" bare />
              </div>
            </div>
            <span className="pl-1 w-[28px] truncate text-[9.5px] font-black" style={{ color: textOn(t.primary) }}>
              {t.shortName}
            </span>
            <span className="w-2 text-[6.5px] text-yellow-300">{bat && !s.isFinal ? '◀' : ''}</span>
            <span key={r} className="min-w-[16px] pr-1 text-right text-[12px] font-black tabular-nums animate-[tvCard_.4s_ease-out]">
              {r}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col items-center justify-center px-1 border-l border-white/10 min-w-[20px]">
        {s.isFinal ? (
          <span className="text-[10px] font-black text-yellow-300">종료</span>
        ) : (
          <>
            <span className={`text-[6px] leading-none ${awayBat ? 'text-yellow-300' : 'text-slate-600'}`}>▲</span>
            <span className="text-[11px] font-black leading-none tabular-nums">{s.inning}</span>
            <span className={`text-[6px] leading-none ${!awayBat ? 'text-yellow-300' : 'text-slate-600'}`}>▼</span>
          </>
        )}
      </div>
      <div className="flex items-center px-0.5 border-l border-white/10 scale-[0.8]">
        <Bases bases={s.bases} away={s.away.primary} home={s.home.primary} />
      </div>
      <div className="flex flex-col justify-center gap-[1px] px-1 border-l border-white/10">
        {(
          [
            ['B', s.balls, 3, '#22c55e'],
            ['S', s.strikes, 2, '#facc15'],
            ['O', outs, 2, '#ef4444'],
          ] as const
        ).map(([l, n, m, c]) => (
          <div key={l} className="flex items-center gap-1">
            <span className="w-1.5 text-[6.5px] font-black text-slate-400 leading-none">{l}</span>
            <span className="inline-flex gap-[2px]">
              {Array.from({ length: m }).map((_, i) => (
                <span key={i} className="w-[5px] h-[5px] rounded-full" style={{ background: i < n ? c : 'rgba(255,255,255,.16)' }} />
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * 중계 그래픽 전환 — 나타날 때·사라질 때 모두 부드럽게 (사라질 때도 잠시 유지하며 페이드 아웃)
 * 화면 표시 전용
 */
const FADE_MS = 420;
const Fade: React.FC<{ show: boolean; className?: string; children: React.ReactNode }> = ({ show, className = '', children }) => {
  const [mounted, setMounted] = useState(show);
  const [visible, setVisible] = useState(false);
  const last = useRef<React.ReactNode>(children);
  if (show) last.current = children;
  useEffect(() => {
    if (show) {
      setMounted(true);
      let r2 = 0;
      const r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(r1);
        cancelAnimationFrame(r2);
      };
    }
    setVisible(false);
    const t = setTimeout(() => setMounted(false), FADE_MS);
    return () => clearTimeout(t);
  }, [show]);
  if (!mounted) return null;
  return (
    <div
      className={`absolute inset-0 pointer-events-none ${className}`}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'none' : 'scale(0.985)',
        filter: visible ? 'none' : 'blur(2px)',
        transition: `opacity ${FADE_MS}ms ease, transform ${FADE_MS}ms ease, filter ${FADE_MS}ms ease`,
      }}
    >
      {/* 사라지는 동안에는 마지막 화면 내용을 그대로 유지 */}
      {show ? children : last.current}
    </div>
  );
};

const KIND: Record<LiveBattedBall['kind'], string> = { ground: '땅볼', line: '라인드라이브', fly: '뜬공', popup: '내야 뜬공', bunt: '번트' };

export const BroadcastGraphics: React.FC<Props> = ({ snapshot: s, data: d, batted }) => {
  const awayBat = s.half === 'top';
  const offense = awayBat ? s.away : s.home;
  const defense = awayBat ? s.home : s.away;

  // 경기 시작 매치업 (첫 투구 전 진입 시)
  const fresh = s.inning === 1 && s.half === 'top' && !s.lastPitch && s.awayRuns + s.homeRuns === 0;
  const [matchup, setMatchup] = useState(fresh);
  useEffect(() => {
    if (!matchup) return;
    const t = setTimeout(() => setMatchup(false), 4200);
    return () => clearTimeout(t);
  }, [matchup]);

  // 경기 시작(1회) 두 팀 타순 동시 표시 — 한 번만
  const halfKey = `${s.inning}-${s.half}`;
  const [order, setOrder] = useState<'both' | null>(null);
  const [orderQueued, setOrderQueued] = useState(false);
  const shownOrder = useRef(new Set<string>());
  useEffect(() => {
    if (s.inning !== 1 || s.isFinal || shownOrder.current.size > 0) return;
    const startOfHalf = s.outs === 0 && (!s.lastPitch || s.balls + s.strikes === 0);
    if (!startOfHalf || s.phase === 'HALF_END') return;
    shownOrder.current.add('away');
    shownOrder.current.add('home');
    const delay = matchup ? 4200 : 300;
    setOrderQueued(true);
    const t1 = setTimeout(() => setOrder('both'), delay);
    const t2 = setTimeout(() => {
      setOrder(null);
      setOrderQueued(false);
    }, delay + 5000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      // 반 이닝이 타순 표시 중에 끝나도 타순 화면이 남아 있지 않도록 정리
      setOrder(null);
      setOrderQueued(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [halfKey]);

  // 투수 등판 카드 — 매치업·타순 화면이 끝난 뒤 표시
  const pid = d.pitcher.id;
  // 같은 투수는 경기 중 첫 등판 때만 (공수 교대마다 반복 표시 방지)
  const seenPitchers = useRef(new Set<string>());
  const [pcardPending, setPcardPending] = useState(false);
  const [pcard, setPcard] = useState(false);
  useEffect(() => {
    if (seenPitchers.current.has(pid)) return;
    seenPitchers.current.add(pid);
    setPcard(false);
    setPcardPending(true);
  }, [pid]);
  // 1회 타순 화면 대기 — 1회 초 시작 상태로 진입했을 때만
  const orderPending =
    s.inning === 1 && shownOrder.current.size === 0 && s.half === 'top' && s.outs === 0 && !s.lastPitch;
  useEffect(() => {
    if (!pcardPending || matchup || order || orderPending) return;
    const t1 = setTimeout(() => {
      setPcard(true);
      setPcardPending(false);
    }, 700);
    return () => clearTimeout(t1);
  }, [pcardPending, matchup, order, orderPending]);
  useEffect(() => {
    if (!pcard) return;
    const t = setTimeout(() => setPcard(false), 5200);
    return () => clearTimeout(t);
  }, [pcard]);

  // 득점·이닝 교대 때 아래에서 올라오던 전체 폭 스코어 화면은 사용자 요청으로 제거 (스코어는 하단 바·왼쪽 위 보드로 표시)
  const showBar = !matchup;

  return (
    <>
      <style>{CSS}</style>
      {/* 좌상단 LIVE 표시 */}
      <div className="absolute left-2 top-2 pointer-events-none flex items-center gap-1" data-testid="live3d-live-bug">
        <span className="px-1.5 rounded-sm bg-yellow-400 text-slate-950 text-[10px] font-black italic tracking-wide flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-[tvPulse_1.2s_infinite]" />
          {s.isFinal ? 'END' : 'LIVE'}
        </span>
        <span className="text-[12px] font-black italic text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.8)] tracking-tight">KPB GM 2027</span>
      </div>
      <Fade show={!matchup && !order && !orderQueued}>
        <div className="absolute left-2 top-[26px] pointer-events-none">
          <CornerBoard s={s} />
        </div>
      </Fade>

      <Fade show={matchup} className="z-30">
        <Matchup s={s} d={d} />
      </Fade>
      <Fade show={!matchup && !!order && d.lineups.away.length + d.lineups.home.length > 0} className="z-20">
        <Lineups s={s} d={d} />
      </Fade>
      <Fade show={!matchup && !order && pcard}>
        <PitcherCard team={defense} d={d} />
      </Fade>

      {batted && !matchup && (
        <div className="absolute inset-x-0 bottom-[46px] flex justify-center pointer-events-none" data-testid="live3d-batted">
          <div className="tv-edge flex items-stretch overflow-hidden rounded-[4px] border border-white/15 animate-[tvUp_.3s_ease-out] text-white">
            <span className="tv-gloss px-2 flex items-center text-[10px] font-black bg-gradient-to-b from-[#f0378a] to-[#c3125f]">{KIND[batted.kind]}</span>
            {(
              [
                ['타구속도', `${Math.round(batted.exitVeloKmh)}km/h`],
                ['발사각', `${Math.round(batted.launchDeg)}°`],
                ['비거리', `${Math.round(batted.distanceM)}m`],
              ] as const
            ).map(([k, v]) => (
              <span key={k} className="tv-panel px-2 py-0.5 border-l border-white/10 text-center">
                <span className="block text-[8.5px] text-slate-400 font-bold">{k}</span>
                <span className="block text-[13px] font-black tabular-nums text-yellow-300">{v}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <Fade show={showBar}>
        <ScoreBar s={s} d={d} offense={offense} defense={defense} />
      </Fade>
    </>
  );
};

export default BroadcastGraphics;
