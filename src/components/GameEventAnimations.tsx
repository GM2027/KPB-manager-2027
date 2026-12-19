import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Award, CalendarClock, Crown, FastForward, Shield, Sparkles, Trophy } from 'lucide-react';
import { audioManager, SoundEventId } from '../audio/audioManager';
import { KBO_TEAMS } from '../data/kboTeams';
import { AwardEntry, TeamId } from '../types/kbo';
import { GoldenGloveIcon } from './GoldenGloveIcon';
import { KboMvpTrophyIcon, KboRoyTrophyIcon } from './KboAwardTrophyIcons';
import { KoreanSeriesTrophyLogo } from './KoreanSeriesTrophyLogo';
import { RetiredNumberIcon } from './RetiredNumberIcon';
import { TeamLogo } from './TeamLogo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';

export type GameEventAnimationPayload =
  | {
      id: string;
      type: 'ROOKIE_DRAFT_OPENING';
      draftSeason: number;
      draftDate: string;
      playerTeamId: TeamId;
      playerFirstRoundPickNo: number;
      firstRoundOrder: TeamId[];
      totalPicks?: number;
      topProspects: { name: string; position: string; school: string; grade: string }[];
    }
  | {
      id: string;
      type: 'MEGA_FA_DEAL';
      season?: number;
      playerName: string;
      position: string;
      teamId: TeamId;
      years: number;
      totalBillion: number;
    }
  | {
      id: string;
      type: 'BLOCKBUSTER_TRADE';
      teamA: TeamId;
      teamB: TeamId;
      teamAOutLabels: string[];
      teamBOutLabels: string[];
    }
  | {
      id: string;
      type: 'MANAGER_CHANGE';
      teamId: TeamId;
      dismissedManagerName: string;
    }
  | {
      id: string;
      type: 'KOREAN_SERIES_CHAMPION';
      season: number;
      teamId: TeamId;
      seriesScore: string;
      ksMvpName?: string;
    }
  | {
      id: string;
      type: 'GOLDEN_GLOVE';
      season: number;
      winners: AwardEntry[];
    }
  | {
      id: string;
      type: 'MVP_ROY';
      season: number;
      mvp: AwardEntry | null;
      rookieOfYear: AwardEntry | null;
    }
  | {
      id: string;
      type: 'RETIREMENT_CEREMONY';
      playerName: string;
      position: string;
      teamId: TeamId;
      careerSummary: string;
    }
  | {
      id: string;
      type: 'RETIRED_NUMBER_CEREMONY';
      teamId: TeamId;
      uniformNumber: number;
      playerName: string;
      position: string;
      retiredSeason: number;
      careerSummary: string;
      stadiumName?: string;
    }
  | {
      id: string;
      type: 'MILESTONE_RECORD';
      playerName: string;
      position: string;
      teamId: TeamId;
      milestoneTitle: string;
      milestoneValue: string;
      detailText: string;
    }
  | {
      id: string;
      type: 'ALL_STAR_SPOTLIGHT';
      season: number;
      winnerLeague: '드림' | '나눔' | '무승부';
      scoreLine: string;
      mrAllStarName: string;
      mrAllStarTeamId: TeamId;
      mrAllStarSummary: string;
      hrDerbyChampName: string;
      hrDerbyChampTeamId: TeamId;
      hrDerbyFinalHomers: number;
    }
  | {
      id: string;
      type: 'POSTSEASON_CLINCH_FACEOFF';
      season: number;
      mode: 'CLINCH' | 'KS_FACEOFF';
      teamA: TeamId;
      teamB?: TeamId;
      headline: string;
      subtitle: string;
    }
  | {
      id: string;
      type: 'NEW_STADIUM_OPENING';
      season: number;
      teamId: TeamId;
      stadiumName: string;
      stadiumType: string;
      maxCapacity: number;
      imagePath: string;
      ownerSpeech: string;
      legendFirstPitch: string;
      openedDate: string;
    };

interface GameEventAnimationsProps {
  event: GameEventAnimationPayload;
  season?: number;
  onComplete: (eventId: string) => void;
}

interface KsClubVisualSpec {
  background: string;
  lightKind: 'glow' | 'spin' | 'flash' | 'particles' | 'rays' | 'streaks' | 'waves' | 'burst' | 'goldParticles' | 'spread';
  lightColor: string;
  lightSecondary: string;
  confettiColors: string[];
  accentText: string;
}

/**
 * 10개 KBO 구단별 한국시리즈 우승 전용 조명·배경·종이조각 설정 (단일 재사용 컴포넌트)
 */
const KS_CLUB_VISUALS: Record<TeamId, KsClubVisualSpec> = {
  KIA: {
    background: 'radial-gradient(circle at 50% 42%, rgba(234,0,41,0.48) 0%, rgba(24,8,12,0.96) 56%, #050507 100%)',
    lightKind: 'glow',
    lightColor: 'rgba(234,0,41,0.72)',
    lightSecondary: 'rgba(251,191,36,0.45)',
    confettiColors: ['#FACC15', '#FDE047', '#EAB308', '#FEF08A'],
    accentText: '#FDE047',
  },
  삼성: {
    background: 'radial-gradient(circle at 50% 42%, rgba(7,76,161,0.62) 0%, rgba(12,32,68,0.94) 52%, rgba(241,245,249,0.22) 100%), linear-gradient(160deg, #041634 0%, #074CA1 55%, #0B254B 100%)',
    lightKind: 'spin',
    lightColor: 'rgba(56,189,248,0.72)',
    lightSecondary: 'rgba(255,255,255,0.55)',
    confettiColors: ['#E2E8F0', '#F8FAFC', '#CBD5E1', '#94A3B8'],
    accentText: '#BAE6FD',
  },
  LG: {
    background: 'radial-gradient(circle at 50% 42%, rgba(195,4,82,0.52) 0%, rgba(16,12,20,0.96) 56%, #050509 100%)',
    lightKind: 'flash',
    lightColor: 'rgba(195,4,82,0.85)',
    lightSecondary: 'rgba(255,255,255,0.4)',
    confettiColors: ['#FFFFFF', '#F8FAFC', '#F1F5F9', '#E2E8F0'],
    accentText: '#FDA4AF',
  },
  두산: {
    background: 'radial-gradient(circle at 50% 42%, rgba(237,28,36,0.34) 0%, rgba(19,18,48,0.96) 52%, #09091B 100%)',
    lightKind: 'particles',
    lightColor: 'rgba(237,28,36,0.82)',
    lightSecondary: 'rgba(255,255,255,0.45)',
    confettiColors: ['#E2E8F0', '#F8FAFC', '#CBD5E1', '#94A3B8'],
    accentText: '#FCA5A5',
  },
  KT: {
    background: 'radial-gradient(circle at 50% 42%, rgba(235,28,36,0.42) 0%, rgba(14,14,17,0.97) 56%, #040406 100%)',
    lightKind: 'rays',
    lightColor: 'rgba(235,28,36,0.82)',
    lightSecondary: 'rgba(250,204,21,0.45)',
    confettiColors: ['#FACC15', '#FDE047', '#EAB308', '#FEF08A'],
    accentText: '#FDE047',
  },
  SSG: {
    background: 'radial-gradient(circle at 50% 42%, rgba(206,14,45,0.56) 0%, rgba(65,10,20,0.94) 55%, #1A060B 100%)',
    lightKind: 'streaks',
    lightColor: 'rgba(239,68,68,0.85)',
    lightSecondary: 'rgba(255,255,255,0.65)',
    confettiColors: ['#FACC15', '#FDE047', '#EAB308', '#FEF08A'],
    accentText: '#FDE047',
  },
  롯데: {
    background: 'radial-gradient(circle at 50% 45%, rgba(208,15,49,0.38) 0%, rgba(4,30,66,0.96) 54%, #021024 100%)',
    lightKind: 'waves',
    lightColor: 'rgba(56,189,248,0.68)',
    lightSecondary: 'rgba(208,15,49,0.52)',
    confettiColors: ['#E2E8F0', '#F8FAFC', '#CBD5E1', '#94A3B8'],
    accentText: '#7DD3FC',
  },
  한화: {
    background: 'radial-gradient(circle at 50% 42%, rgba(252,78,0,0.55) 0%, rgba(28,15,8,0.96) 56%, #080504 100%)',
    lightKind: 'burst',
    lightColor: 'rgba(252,78,0,0.85)',
    lightSecondary: 'rgba(251,191,36,0.6)',
    confettiColors: ['#FACC15', '#FDE047', '#FB923C', '#FEF08A'],
    accentText: '#FDBA74',
  },
  NC: {
    background: 'radial-gradient(circle at 50% 42%, rgba(199,160,82,0.44) 0%, rgba(12,31,61,0.96) 56%, #061227 100%)',
    lightKind: 'goldParticles',
    lightColor: 'rgba(212,175,55,0.86)',
    lightSecondary: 'rgba(49,82,136,0.65)',
    confettiColors: ['#FACC15', '#D4AF37', '#FDE047', '#FEF08A'],
    accentText: '#FDE047',
  },
  키움: {
    background: 'radial-gradient(circle at 50% 42%, rgba(130,0,36,0.64) 0%, rgba(45,8,20,0.95) 56%, #14040A 100%)',
    lightKind: 'spread',
    lightColor: 'rgba(190,18,60,0.82)',
    lightSecondary: 'rgba(255,255,255,0.58)',
    confettiColors: ['#E2E8F0', '#F8FAFC', '#CBD5E1', '#94A3B8'],
    accentText: '#FECDD3',
  },
  신생: {
    background: 'radial-gradient(circle at 50% 42%, rgba(14,165,233,0.56) 0%, rgba(15,23,42,0.96) 56%, #020617 100%)',
    lightKind: 'goldParticles',
    lightColor: 'rgba(56,189,248,0.85)',
    lightSecondary: 'rgba(245,158,11,0.72)',
    confettiColors: ['#38BDF8', '#F59E0B', '#F8FAFC', '#0EA5E9'],
    accentText: '#7DD3FC',
  },
};

const CONFETTI_SEEDS = Array.from({ length: 28 }, (_, i) => ({
  left: ((i * 37 + 7) % 94) + 3,
  delay: ((i * 19) % 24) / 10,
  dur: 2.2 + ((i * 11) % 10) / 10,
  drift: ((i % 2 === 0 ? 1 : -1) * (14 + ((i * 13) % 36))),
  size: i % 3 === 0 ? 10 : i % 3 === 1 ? 8 : 6,
  round: i % 4 === 0,
}));

export const GameEventAnimations: React.FC<GameEventAnimationsProps> = ({
  event,
  season,
  onComplete,
}) => {
  // 골든글러브 / MVP·신인왕 순차 표시 인덱스
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
  }, [event.id]);

  const mvpRoyItems = useMemo(() => {
    if (event.type !== 'MVP_ROY') return [];
    const list: Array<{ title: string; badge: string; entry: AwardEntry; accent: string }> = [];
    if (event.mvp) {
      list.push({
        title: 'KBO 정규시즌 MVP',
        badge: 'MOST VALUABLE PLAYER',
        entry: event.mvp,
        accent: '#FACC15',
      });
    }
    if (event.rookieOfYear) {
      list.push({
        title: 'KBO 신인왕',
        badge: 'ROOKIE OF THE YEAR',
        entry: event.rookieOfYear,
        accent: '#38BDF8',
      });
    }
    return list;
  }, [event]);

  const durationMs = useMemo(() => {
    switch (event.type) {
      case 'ROOKIE_DRAFT_OPENING':
        return 4600;
      case 'MEGA_FA_DEAL':
        return 2700;
      case 'BLOCKBUSTER_TRADE':
        return 2700;
      case 'MANAGER_CHANGE':
        return 2500;
      case 'KOREAN_SERIES_CHAMPION':
        return 3000;
      case 'GOLDEN_GLOVE':
        return 2000;
      case 'MVP_ROY':
        return 2200;
      case 'RETIREMENT_CEREMONY':
        return 3000;
      case 'RETIRED_NUMBER_CEREMONY':
        return 6400;
      case 'MILESTONE_RECORD':
        return 3200;
      case 'ALL_STAR_SPOTLIGHT':
        return 3400;
      case 'POSTSEASON_CLINCH_FACEOFF':
        return 3200;
      case 'NEW_STADIUM_OPENING':
        return 5200;
    }
  }, [event.type]);

  const eventSoundId: SoundEventId = useMemo(() => {
    switch (event.type) {
      case 'ROOKIE_DRAFT_OPENING':
        return 'rookie_draft';
      case 'MEGA_FA_DEAL':
        return 'mega_fa_deal';
      case 'BLOCKBUSTER_TRADE':
        return 'blockbuster_trade';
      case 'MANAGER_CHANGE':
        return 'manager_change';
      case 'KOREAN_SERIES_CHAMPION':
        return 'korean_series_champion';
      case 'GOLDEN_GLOVE':
        return 'golden_glove';
      case 'MVP_ROY':
        return 'mvp_roy';
      case 'RETIREMENT_CEREMONY':
        return 'retirement_ceremony';
      case 'RETIRED_NUMBER_CEREMONY':
        return 'retirement_ceremony';
      case 'MILESTONE_RECORD':
        return 'mvp_roy';
      case 'ALL_STAR_SPOTLIGHT':
        return 'golden_glove';
      case 'POSTSEASON_CLINCH_FACEOFF':
        return 'postseason_clinch';
      case 'NEW_STADIUM_OPENING':
        return 'korean_series_champion';
    }
  }, [event.type]);

  // 이벤트 애니메이션과 효과음 재생 타이밍 동기화 + 건너뛰기/종료 시 효과음 즉시 정지
  useEffect(() => {
    audioManager.play(eventSoundId);
    return () => {
      audioManager.stopEvent(eventSoundId);
    };
  }, [event.id, eventSoundId, stepIdx]);

  useEffect(() => {
    if (event.type === 'GOLDEN_GLOVE') {
      if (event.winners.length === 0) {
        onComplete(event.id);
        return;
      }
      const timer = window.setTimeout(() => {
        if (stepIdx + 1 < event.winners.length) {
          setStepIdx((prev) => prev + 1);
        } else {
          onComplete(event.id);
        }
      }, durationMs);
      return () => window.clearTimeout(timer);
    }

    if (event.type === 'MVP_ROY') {
      if (mvpRoyItems.length === 0) {
        onComplete(event.id);
        return;
      }
      const timer = window.setTimeout(() => {
        if (stepIdx + 1 < mvpRoyItems.length) {
          setStepIdx((prev) => prev + 1);
        } else {
          onComplete(event.id);
        }
      }, durationMs);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      onComplete(event.id);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [event, stepIdx, durationMs, mvpRoyItems.length, onComplete]);

  const handleSkipAll = () => {
    audioManager.stopEvent(eventSoundId);
    onComplete(event.id);
  };

  // 0. KBO 신인 드래프트 공식 개막 애니메이션 (날짜 도달 시 자동 연출 후 드래프트장 입장)
  if (event.type === 'ROOKIE_DRAFT_OPENING') {
    const myTeam = KBO_TEAMS[event.playerTeamId];
    return (
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center overflow-hidden select-none px-4 text-white"
        style={{
          background: `radial-gradient(circle at 50% 24%, rgba(251,191,36,0.28) 0%, ${myTeam.primaryColor}38 38%, rgba(7,11,22,0.97) 72%, #03050a 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.draftSeason} KBO 신인 드래프트 공식 개막`}
      >
        {/* 무대 스포트라이트 배경 빔 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[340px] rounded-full blur-3xl opacity-35"
          style={{
            background: `linear-gradient(90deg, transparent, ${myTeam.primaryColor}, #FACC15, transparent)`,
          }}
        />

        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white backdrop-blur-sm cursor-pointer"
        >
          <span>바로 입장</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="animate-award-enter relative z-10 w-full max-w-2xl rounded-2xl border border-amber-400/45 bg-slate-950/88 backdrop-blur-md p-6 sm:p-8 shadow-[0_32px_90px_rgba(0,0,0,0.85)] space-y-5 overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-1.5"
            style={{
              backgroundImage: `linear-gradient(90deg, ${myTeam.primaryColor}, #FACC15, #F97316, ${myTeam.primaryColor})`,
            }}
          />

          {/* 상단 중계 배지 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[11px] font-extrabold tracking-[0.18em] uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>KBO OFFICIAL ROOKIE DRAFT · LIVE</span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono-stats font-bold text-slate-300">
              <CalendarClock className="w-3.5 h-3.5 text-amber-300" />
              <span>{event.draftDate}</span>
            </div>
          </div>

          {/* 메인 타이틀 */}
          <div className="text-center space-y-1.5 pt-1">
            <div className="text-xs font-extrabold tracking-[0.25em] text-amber-300/90 uppercase">
              THE FUTURE OF KBO LEAGUE BEGINS NOW
            </div>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-white via-amber-100 to-amber-300 bg-clip-text text-transparent">
              {event.draftSeason} KBO 신인 드래프트 개막
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              전면 드래프트 1~11라운드 · {event.firstRoundOrder.length}개 구단{' '}
              {event.totalPicks ?? event.firstRoundOrder.length * 11}명 지명 무대가 공식 오픈되었습니다
            </p>
          </div>

          {/* 우리 구단 1라운드 지명 순번 카드 */}
          <div
            className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              borderColor: `${myTeam.primaryColor}88`,
              background: `linear-gradient(120deg, ${myTeam.primaryColor}2e 0%, rgba(15,23,42,0.85) 100%)`,
            }}
          >
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-lg shrink-0">
                <TeamLogo teamId={event.playerTeamId} size="lg" bare className="w-full h-full" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-amber-200 uppercase tracking-wider">
                  {myTeam.name} 드래프트 지명 현황
                </div>
                <div className="text-lg sm:text-xl font-black text-white mt-0.5">
                  {event.playerFirstRoundPickNo > 0
                    ? `1라운드 전체 #${event.playerFirstRoundPickNo}순위 지명권 보유`
                    : '1라운드 지명권 트레이드 이동 · 2~11R 지명 대기'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-300/40 text-amber-200 text-xs font-extrabold shrink-0">
              <Crown className="w-4 h-4" />
              <span>전 라운드 직접·자동 지명</span>
            </div>
          </div>

          {/* 1라운드 전 구단 지명 순서 스트립 */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
              <span>1라운드 전체 지명 순번</span>
              <span className="font-mono-stats text-amber-300">
                1R #1 → #{event.firstRoundOrder.length}
              </span>
            </div>
            <div
              className={`grid grid-cols-5 ${
                event.firstRoundOrder.length >= 11 ? 'sm:grid-cols-11' : 'sm:grid-cols-10'
              } gap-1.5 text-[11px] font-mono-stats`}
            >
              {event.firstRoundOrder.map((tid, i) => {
                const isMine = tid === event.playerTeamId;
                const shortLabel = KBO_TEAMS[tid]?.shortName ?? tid;
                return (
                  <div
                    key={`${tid}-${i}`}
                    className={`rounded-lg border px-1.5 py-1.5 text-center transition-all ${
                      isMine
                        ? 'border-amber-300 bg-amber-400/25 text-amber-100 font-black scale-[1.03] shadow-sm'
                        : 'border-white/12 bg-white/5 text-slate-300'
                    }`}
                  >
                    <div className="text-[10px] opacity-75">#{i + 1}</div>
                    <div className="font-sans font-bold truncate">{shortLabel}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 주목할 최대어 유망주 TOP 3 */}
          {event.topProspects.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">현장 초청 최대어 유망주 TOP 3</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {event.topProspects.map((pr, idx) => (
                  <div
                    key={`${pr.name}-${idx}`}
                    className="rounded-lg border border-white/12 bg-white/5 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-white truncate">
                        {pr.name}{' '}
                        <span className="font-mono-stats text-amber-300 text-[11px]">{pr.position}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{pr.school}</div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 font-mono-stats text-[10px] font-black shrink-0">
                      {pr.grade}급
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 자동 전환 바 & 입장 CTA */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 space-y-1.5">
              <div className="text-[11px] text-slate-300 font-medium">
                잠시 후 신인 드래프트 보드로 자동 이동합니다...
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-orange-500 kbo-anim-progress"
                  style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
                />
              </div>
            </div>
            <button
              type="button"
              data-no-click-sound="true"
              onClick={handleSkipAll}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer shrink-0 transition"
            >
              <span>신인 드래프트장 입장하기</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 1. FA 대형 계약 애니메이션
  if (event.type === 'MEGA_FA_DEAL') {
    const team = KBO_TEAMS[event.teamId];
    return (
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden select-none px-4"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${team.primaryColor}44 0%, rgba(9,13,24,0.96) 62%, #04060c 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label="FA 대형 계약 확정"
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white backdrop-blur-sm cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        {/* 확대되는 공식 FA 계약서 카드 */}
        <div className="kbo-anim-contract-zoom relative w-full max-w-lg rounded-2xl bg-[#FAF8F2] text-slate-900 border-2 border-amber-500/60 shadow-[0_28px_70px_rgba(0,0,0,0.75)] p-6 sm:p-8 overflow-hidden">
          <div
            className="absolute top-0 inset-x-0 h-2"
            style={{ backgroundColor: team.primaryColor }}
          />
          <div className="flex items-center justify-between gap-3 border-b border-slate-300/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shadow-xs">
                <TeamLogo teamId={event.teamId} size="lg" bare className="w-full h-full" />
              </div>
              <div>
                <div className="text-[11px] font-extrabold tracking-[0.2em] text-slate-500 uppercase">
                  KBO OFFICIAL FA CONTRACT
                </div>
                <div className="text-lg font-black text-slate-900">{team.name}</div>
              </div>
            </div>
            <div className="text-right font-mono-stats text-[11px] text-slate-500">
              <div>FORM FA-{event.season ?? season ?? 2027}</div>
              <div className="font-bold text-slate-700">FINALIZED</div>
            </div>
          </div>

          <div className="py-6 text-center space-y-2.5">
            <div className="text-xs font-bold text-slate-500">{event.position} · FA 대형 계약 체결</div>
            <div className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
              {event.playerName}
            </div>
            <div className="inline-flex items-baseline gap-3 px-4 py-2 rounded-xl bg-slate-900 text-white font-mono-stats shadow-md">
              <span className="text-lg sm:text-xl font-extrabold text-amber-300">
                {event.years}년
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-2xl sm:text-3xl font-black">
                총액 {event.totalBillion.toFixed(1)}억 원
              </span>
            </div>
          </div>

          <div className="border-t border-dashed border-slate-300 pt-3 flex items-center justify-between text-[11px] text-slate-500">
            <span>KBO 총재 승인 및 구단 단장 최종 날인 완료</span>
            <span className="font-mono-stats font-bold text-slate-700">{team.shortName}</span>
          </div>

          {/* MEGA DEAL 도장 슬램 효과 */}
          <div className="kbo-anim-stamp pointer-events-none absolute top-1/2 right-4 sm:right-7 -translate-y-1/2">
            <div className="px-4 py-2 rounded-lg border-4 border-rose-600/90 text-rose-600 font-black text-lg sm:text-2xl tracking-[0.14em] uppercase bg-rose-50/85 shadow-lg">
              MEGA DEAL
            </div>
          </div>

          <div className="mt-4 h-1 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full kbo-anim-progress"
              style={{
                backgroundColor: team.primaryColor,
                ['--anim-ms' as string]: `${durationMs}ms`,
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 3. 대형 트레이드 애니메이션
  if (event.type === 'BLOCKBUSTER_TRADE') {
    const teamA = KBO_TEAMS[event.teamA];
    const teamB = KBO_TEAMS[event.teamB];
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background: `linear-gradient(115deg, ${teamA.primaryColor}52 0%, #090d18 46%, #090d18 54%, ${teamB.primaryColor}52 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label="대형 트레이드 확정"
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white backdrop-blur-sm cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="relative z-10 w-full max-w-3xl text-center space-y-6">
          <div className="space-y-1 club-intro-text-reveal">
            <div className="text-xs font-extrabold tracking-[0.3em] uppercase text-amber-300">
              BREAKING KBO TRADE CONFIRMED
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-[0.1em] text-white drop-shadow-[0_4px_20px_rgba(251,191,36,0.38)]">
              BLOCKBUSTER TRADE
            </h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-11 items-center gap-4">
            {/* 좌측 구단 */}
            <div className="sm:col-span-5 kbo-anim-slide-left rounded-2xl border border-white/15 bg-slate-950/75 p-5 flex flex-col items-center gap-3 backdrop-blur-sm">
              <div
                className="w-24 h-24 rounded-full bg-white p-3 flex items-center justify-center ring-4 shadow-xl"
                style={{ ['--tw-ring-color' as string]: teamA.primaryColor }}
              >
                <TeamLogo teamId={event.teamA} size="xl" bare className="w-full h-full" />
              </div>
              <div className="text-base font-black">{teamA.name}</div>
              <div className="w-full space-y-1 pt-1 border-t border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {teamB.shortName}로 이적
                </div>
                {event.teamAOutLabels.slice(0, 4).map((lbl, idx) => (
                  <div key={idx} className="text-xs sm:text-sm font-extrabold text-amber-200 truncate">
                    {lbl}
                  </div>
                ))}
              </div>
            </div>

            {/* 중앙 교환 화살표 SVG */}
            <div className="sm:col-span-1 flex items-center justify-center">
              <svg viewBox="0 0 48 48" className="w-10 h-10 text-amber-300 drop-shadow">
                <path
                  d="M8 17 H36 L29 10 M40 31 H12 L19 38"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* 우측 구단 */}
            <div className="sm:col-span-5 kbo-anim-slide-right rounded-2xl border border-white/15 bg-slate-950/75 p-5 flex flex-col items-center gap-3 backdrop-blur-sm">
              <div
                className="w-24 h-24 rounded-full bg-white p-3 flex items-center justify-center ring-4 shadow-xl"
                style={{ ['--tw-ring-color' as string]: teamB.primaryColor }}
              >
                <TeamLogo teamId={event.teamB} size="xl" bare className="w-full h-full" />
              </div>
              <div className="text-base font-black">{teamB.name}</div>
              <div className="w-full space-y-1 pt-1 border-t border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {teamA.shortName}로 이적
                </div>
                {event.teamBOutLabels.slice(0, 4).map((lbl, idx) => (
                  <div key={idx} className="text-xs sm:text-sm font-extrabold text-sky-200 truncate">
                    {lbl}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mx-auto h-1 w-56 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-amber-300 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 4. 감독 경질 애니메이션
  if (event.type === 'MANAGER_CHANGE') {
    const team = KBO_TEAMS[event.teamId];
    return (
      <div
        className="kbo-anim-darken fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(30,41,59,0.55) 0%, rgba(2,6,23,0.97) 58%, #000000 100%)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="감독 경질 발표"
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="relative z-10 max-w-lg w-full text-center space-y-5">
          <div className="mx-auto w-28 h-28 rounded-full bg-white/95 p-3.5 flex items-center justify-center ring-2 ring-white/25 shadow-[0_20px_60px_rgba(0,0,0,0.85)]">
            <TeamLogo teamId={event.teamId} size="xl" bare className="w-full h-full" />
          </div>

          <div className="space-y-2 club-intro-text-reveal">
            <div className="text-xs font-extrabold tracking-[0.32em] uppercase text-rose-400">
              OFFICIAL CLUB ANNOUNCEMENT
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-[0.12em] text-white">
              MANAGER CHANGE
            </h1>
            <div className="h-px w-24 mx-auto bg-white/20 my-2" />
            <p className="text-base sm:text-lg font-extrabold text-slate-200">
              {team.name} · <span className="text-rose-300">{event.dismissedManagerName}</span> 감독 경질 확정
            </p>
            <p className="text-xs text-slate-400">
              구단은 수석코치 대행 체제 또는 차기 사령탑 선임 절차에 돌입합니다.
            </p>
          </div>

          <div className="mx-auto h-1 w-48 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-rose-500 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 5. 한국시리즈 우승 애니메이션 (10개 구단별 배경·조명·종이조각 설정 적용)
  if (event.type === 'KOREAN_SERIES_CHAMPION') {
    const team = KBO_TEAMS[event.teamId];
    const visual = KS_CLUB_VISUALS[event.teamId];
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{ background: visual.background }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.season} 한국시리즈 우승`}
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white backdrop-blur-sm cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        {/* 구단별 조명/빛 효과 레이어 */}
        {visual.lightKind === 'spin' || visual.lightKind === 'rays' ? (
          <div
            aria-hidden="true"
            className="kbo-anim-ks-spin pointer-events-none absolute w-[125vmax] h-[125vmax] opacity-40"
            style={{
              background: `repeating-conic-gradient(from 0deg, ${visual.lightColor} 0deg 14deg, transparent 14deg 36deg)`,
            }}
          />
        ) : visual.lightKind === 'flash' ? (
          <div
            aria-hidden="true"
            className="kbo-anim-ks-flash pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 45%, ${visual.lightColor} 0%, transparent 62%)`,
            }}
          />
        ) : visual.lightKind === 'waves' ? (
          <div
            aria-hidden="true"
            className="kbo-anim-ks-wave pointer-events-none absolute inset-x-[-20%] bottom-0 h-[55%]"
            style={{
              background: `radial-gradient(ellipse 70% 55% at 50% 100%, ${visual.lightColor} 0%, transparent 72%)`,
            }}
          />
        ) : visual.lightKind === 'streaks' ? (
          <div
            aria-hidden="true"
            className="kbo-anim-ks-streak pointer-events-none absolute inset-y-0 left-0 w-1/2"
            style={{
              background: `linear-gradient(90deg, transparent, ${visual.lightColor}, ${visual.lightSecondary}, transparent)`,
            }}
          />
        ) : visual.lightKind === 'burst' || visual.lightKind === 'spread' ? (
          <div
            aria-hidden="true"
            className="kbo-anim-ks-burst pointer-events-none absolute w-80 h-80 rounded-full"
            style={{
              background: `radial-gradient(circle, ${visual.lightColor} 0%, ${visual.lightSecondary} 40%, transparent 72%)`,
            }}
          />
        ) : (
          <div
            aria-hidden="true"
            className="kbo-anim-ks-flash pointer-events-none absolute w-[560px] h-[560px] rounded-full blur-3xl opacity-55"
            style={{
              background: `radial-gradient(circle, ${visual.lightColor} 0%, ${visual.lightSecondary} 48%, transparent 74%)`,
            }}
          />
        )}

        {/* 구단별 종이조각 / 파티클 */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {CONFETTI_SEEDS.map((c, idx) => {
            const color = visual.confettiColors[idx % visual.confettiColors.length];
            const isParticleMode = visual.lightKind === 'particles' || visual.lightKind === 'goldParticles';
            return (
              <span
                key={idx}
                className="kbo-anim-ks-confetti absolute top-0 block"
                style={{
                  left: `${c.left}%`,
                  width: `${c.size}px`,
                  height: `${c.round || isParticleMode ? c.size : c.size * 1.5}px`,
                  borderRadius: c.round || isParticleMode ? '9999px' : '2px',
                  backgroundColor: isParticleMode && idx % 3 === 0 ? visual.lightColor : color,
                  ['--ks-delay' as string]: `${c.delay}s`,
                  ['--ks-dur' as string]: `${c.dur}s`,
                  ['--ks-drift' as string]: `${c.drift}px`,
                }}
              />
            );
          })}
        </div>

        {/* 중앙 트로피 + 우승 구단 실제 로고 + 문구 */}
        <div className="relative z-20 flex flex-col items-center text-center space-y-4 max-w-xl w-full">
          <div className="flex items-center justify-center gap-5 sm:gap-7">
            <div className="animate-award-trophy">
              <KoreanSeriesTrophyLogo size="lg" />
            </div>
            <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-white p-3.5 shadow-[0_22px_54px_rgba(0,0,0,0.65)] ring-4 ring-white/50 flex items-center justify-center">
              <TeamLogo teamId={event.teamId} size="xl" bare className="w-full h-full" />
            </div>
          </div>

          <div className="space-y-1.5 club-intro-text-reveal">
            <div
              className="text-xs sm:text-sm font-black tracking-[0.28em] uppercase"
              style={{ color: visual.accentText }}
            >
              KOREAN SERIES CHAMPIONS
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]">
              {event.season} {team.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 font-semibold">
              한국시리즈 통합 우승 확정 ({event.seriesScore})
              {event.ksMvpName ? ` · KS MVP ${event.ksMvpName}` : ''}
            </p>
          </div>

          <div className="mt-2 h-1 w-56 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full kbo-anim-progress"
              style={{
                backgroundColor: visual.accentText,
                ['--anim-ms' as string]: `${durationMs}ms`,
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 6. 골든글러브 수상 애니메이션 (확정 데이터 순차 표시 ~2초 + 전체 건너뛰기)
  if (event.type === 'GOLDEN_GLOVE') {
    const winner = event.winners[stepIdx] ?? event.winners[0];
    if (!winner) return null;
    const team = KBO_TEAMS[winner.teamId];
    const posLabel = winner.positionLabel ?? winner.category.replace('골든글러브 ', '');
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background:
            'radial-gradient(circle at 50% 30%, rgba(245,197,66,0.28) 0%, rgba(12,18,34,0.97) 58%, #050811 100%)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.season} KBO 골든글러브 시상`}
      >
        <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
          {stepIdx + 1 < event.winners.length && (
            <button
              type="button"
              onClick={() => setStepIdx((prev) => prev + 1)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-amber-300/35 bg-amber-400/15 hover:bg-amber-400/25 text-xs font-bold text-amber-200 cursor-pointer"
            >
              <span>다음 수상자</span>
            </button>
          )}
          <button
            type="button"
            data-no-click-sound="true"
            onClick={handleSkipAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
          >
            <span>전체 건너뛰기</span>
            <FastForward className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          key={`${winner.playerId}-${stepIdx}`}
          className="animate-award-enter relative z-10 w-full max-w-lg rounded-2xl border border-amber-400/45 bg-slate-950/85 p-6 sm:p-8 text-center shadow-[0_24px_65px_rgba(0,0,0,0.75)] space-y-4"
        >
          <div className="flex items-center justify-between text-[11px] font-mono-stats text-amber-300/90">
            <span>{event.season} KBO GOLDEN GLOVE</span>
            <span>
              {stepIdx + 1} / {event.winners.length}
            </span>
          </div>

          <div className="flex items-center justify-center gap-5 py-1">
            <div className="animate-award-trophy">
              <GoldenGloveIcon size="lg" />
            </div>
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white p-2.5 flex items-center justify-center ring-2 shadow-xl"
              style={{ ['--tw-ring-color' as string]: team.primaryColor }}
            >
              <TeamLogo teamId={winner.teamId} size="xl" bare className="w-full h-full" />
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-amber-200 text-xs font-extrabold">
            <Award className="w-3.5 h-3.5" />
            <span>{posLabel} 부문 수상</span>
          </div>

          <div className="space-y-1">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              {winner.playerName}
            </h2>
            <div className="text-sm font-bold text-slate-300">{team.name}</div>
            <p className="text-xs font-mono-stats text-amber-100/90 pt-1">{winner.statSummary}</p>
          </div>

          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 7. MVP · 신인왕 애니메이션 (스포트라이트 + 선수 카드 ~2.2초 + 건너뛰기)
  if (event.type === 'MVP_ROY') {
    const item = mvpRoyItems[stepIdx] ?? mvpRoyItems[0];
    if (!item) return null;
    const team = KBO_TEAMS[item.entry.teamId];
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 0%, rgba(250,204,21,0.28), transparent 62%), linear-gradient(160deg, #070b14 0%, #10192e 52%, #050811 100%)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.season} KBO ${item.title}`}
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        {/* 스포트라이트 빔 */}
        <div
          aria-hidden="true"
          className="kbo-anim-floodlight pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[70vw] max-w-2xl h-[75vh]"
          style={{
            background: `linear-gradient(180deg, ${item.accent}44 0%, transparent 80%)`,
            clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
          }}
        />

        <div
          key={`${item.entry.playerId}-${stepIdx}`}
          className="animate-award-enter relative z-10 w-full max-w-lg rounded-2xl border border-white/20 bg-slate-950/88 p-6 sm:p-8 text-center shadow-[0_26px_70px_rgba(0,0,0,0.8)] space-y-4"
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-black tracking-[0.22em] uppercase" style={{ color: item.accent }}>
            {stepIdx === 0 && event.mvp ? <KboMvpTrophyIcon size="xs" /> : <KboRoyTrophyIcon size="xs" />}
            <span>{event.season} {item.badge}</span>
          </div>

          <div className="flex items-center justify-center gap-4">
            {stepIdx === 0 && event.mvp ? (
              <KboMvpTrophyIcon size="lg" className="drop-shadow-[0_6px_18px_rgba(250,204,21,0.45)]" />
            ) : (
              <KboRoyTrophyIcon size="lg" className="drop-shadow-[0_6px_18px_rgba(56,189,248,0.45)]" />
            )}
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white p-3 flex items-center justify-center ring-4 shadow-xl" style={{ ['--tw-ring-color' as string]: team.primaryColor }}>
              <TeamLogo teamId={item.entry.teamId} size="xl" bare className="w-full h-full" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-400">{item.title}</div>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              {item.entry.playerName}
            </h2>
            <div className="text-sm font-bold text-slate-300">
              {team.name} · {item.entry.positionLabel ?? item.entry.category}
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-xs sm:text-sm font-mono-stats text-amber-100">
            {item.entry.statSummary}
          </div>

          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full kbo-anim-progress"
              style={{
                backgroundColor: item.accent,
                ['--anim-ms' as string]: `${durationMs}ms`,
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 9. 대기록 달성 축하 시네마틱 (2,000안타 · 300홈런 · 150승 · 1,500탈삼진 등)
  if (event.type === 'MILESTONE_RECORD') {
    const mTeam = KBO_TEAMS[event.teamId];
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background: `radial-gradient(circle at 50% 35%, rgba(250,204,21,0.34) 0%, ${mTeam.primaryColor}38 38%, rgba(7,10,18,0.98) 76%, #020409 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.playerName} ${event.milestoneTitle} 달성`}
      >
        {/* Golden confetti shower */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {CONFETTI_SEEDS.map((c, idx) => (
            <span
              key={idx}
              className="kbo-confetti-piece"
              style={{
                left: `${c.left}%`,
                width: `${c.size}px`,
                height: `${c.round ? c.size : c.size * 1.6}px`,
                borderRadius: c.round ? '9999px' : '2px',
                backgroundColor: idx % 3 === 0 ? '#FACC15' : idx % 3 === 1 ? '#FEF08A' : mTeam.primaryColor,
                animationDelay: `${c.delay}s`,
                animationDuration: `${c.dur}s`,
                ['--drift' as string]: `${c.drift}px`,
              }}
            />
          ))}
        </div>

        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="animate-award-enter relative z-10 w-full max-w-xl rounded-2xl border border-amber-400/50 bg-slate-950/88 p-7 sm:p-10 text-center shadow-[0_28px_80px_rgba(250,204,21,0.28)] space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-[11px] font-black tracking-[0.22em] uppercase">
            <Crown className="w-3.5 h-3.5 text-amber-300" />
            <span>KBO HISTORIC MILESTONE</span>
          </div>

          <div className="mx-auto w-24 h-24 rounded-full bg-white p-3 flex items-center justify-center ring-4 ring-amber-400/70 shadow-2xl">
            <TeamLogo teamId={event.teamId} size="xl" bare className="w-full h-full" />
          </div>

          <div className="space-y-1">
            <div className="text-4xl sm:text-5xl font-black font-mono-stats tracking-tight text-amber-300 drop-shadow">
              {event.milestoneValue}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {event.playerName}{' '}
              <span className="text-base font-bold text-slate-300">
                ({mTeam.shortName} · {event.position})
              </span>
            </h2>
            <div className="text-sm font-extrabold text-amber-200">{event.milestoneTitle}</div>
          </div>

          <div className="rounded-xl bg-white/5 border border-amber-300/20 px-4 py-3 text-xs sm:text-sm font-mono-stats text-slate-200">
            {event.detailText}
          </div>

          <div className="mx-auto h-1 w-56 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-amber-400 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 10. KBO 올스타전 미스터 올스타 & 홈런더비 네온 스태디움 연출
  if (event.type === 'ALL_STAR_SPOTLIGHT') {
    const mvpTeam = KBO_TEAMS[event.mrAllStarTeamId];
    const hrTeam = KBO_TEAMS[event.hrDerbyChampTeamId];
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background:
            'radial-gradient(circle at 22% 28%, rgba(14,165,233,0.34) 0%, transparent 45%), radial-gradient(circle at 78% 28%, rgba(244,63,94,0.34) 0%, transparent 45%), linear-gradient(160deg, #020617 0%, #0F172A 50%, #1E1B4B 100%)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.season} KBO 올스타전 하이라이트`}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {CONFETTI_SEEDS.map((c, idx) => (
            <span
              key={idx}
              className="kbo-confetti-piece"
              style={{
                left: `${c.left}%`,
                width: `${c.size}px`,
                height: `${c.round ? c.size : c.size * 1.5}px`,
                borderRadius: c.round ? '9999px' : '2px',
                backgroundColor: idx % 3 === 0 ? '#38BDF8' : idx % 3 === 1 ? '#FB7185' : '#FACC15',
                animationDelay: `${c.delay}s`,
                animationDuration: `${c.dur}s`,
                ['--drift' as string]: `${c.drift}px`,
              }}
            />
          ))}
        </div>

        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="animate-award-enter relative z-10 w-full max-w-2xl rounded-2xl border border-amber-400/40 bg-slate-950/86 p-6 sm:p-8 text-center shadow-[0_28px_80px_rgba(14,165,233,0.3)] space-y-5">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-sky-500/25 via-amber-400/25 to-rose-500/25 border border-amber-300/45 text-amber-200 text-[11px] font-black tracking-[0.2em] uppercase">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>{event.season} KBO ALL-STAR FESTIVAL</span>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-bold text-sky-300">
              {event.winnerLeague === '무승부' ? '드림 · 나눔 무승부' : `${event.winnerLeague} 올스타 승리!`}
            </div>
            <div className="text-2xl sm:text-3xl font-black font-mono-stats text-white tracking-tight">
              {event.scoreLine}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 space-y-2">
              <div className="text-[10px] font-black tracking-wider text-amber-300 uppercase flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" />
                <span>MR. ALL-STAR (MVP)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-full bg-white p-1.5 shrink-0">
                  <TeamLogo teamId={event.mrAllStarTeamId} size="sm" bare className="w-full h-full" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-black text-white truncate">{event.mrAllStarName}</div>
                  <div className="text-[11px] text-amber-200 font-bold">{mvpTeam.name}</div>
                </div>
              </div>
              <div className="text-[11px] font-mono-stats text-slate-200">{event.mrAllStarSummary}</div>
            </div>

            <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-4 space-y-2">
              <div className="text-[10px] font-black tracking-wider text-rose-300 uppercase flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                <span>HOME RUN DERBY CHAMPION</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-full bg-white p-1.5 shrink-0">
                  <TeamLogo teamId={event.hrDerbyChampTeamId} size="sm" bare className="w-full h-full" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-black text-white truncate">{event.hrDerbyChampName}</div>
                  <div className="text-[11px] text-rose-200 font-bold">{hrTeam.name}</div>
                </div>
              </div>
              <div className="text-[11px] font-mono-stats text-slate-200">
                결승 {event.hrDerbyFinalHomers}홈런 우승
              </div>
            </div>
          </div>

          <div className="mx-auto h-1 w-56 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-400 via-amber-300 to-rose-400 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 11. 포스트시즌 진출 확정 & 한국시리즈 매치업 페이스오프 스플래시
  if (event.type === 'POSTSEASON_CLINCH_FACEOFF') {
    const clubA = KBO_TEAMS[event.teamA];
    const clubB = event.teamB ? KBO_TEAMS[event.teamB] : null;
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background: clubB
            ? `linear-gradient(115deg, ${clubA.primaryColor}66 0%, #090D18 46%, #090D18 54%, ${clubB.primaryColor}66 100%)`
            : `radial-gradient(circle at 50% 35%, ${clubA.primaryColor}55 0%, rgba(9,13,24,0.97) 64%, #02050B 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={event.headline}
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="animate-award-enter relative z-10 w-full max-w-2xl rounded-2xl border border-amber-400/45 bg-slate-950/88 p-7 sm:p-10 text-center shadow-[0_28px_80px_rgba(0,0,0,0.85)] space-y-6">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/45 text-amber-200 text-[11px] font-black tracking-[0.22em] uppercase">
            <Trophy className="w-3.5 h-3.5 text-amber-300" />
            <span>
              {event.mode === 'KS_FACEOFF'
                ? `${event.season} KOREAN SERIES FACE-OFF`
                : `${event.season} KBO POSTSEASON BOUND`}
            </span>
          </div>

          {clubB ? (
            <div className="flex items-center justify-center gap-5 sm:gap-9">
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white p-3 flex items-center justify-center shadow-2xl"
                  style={{ boxShadow: `0 0 36px ${clubA.primaryColor}88` }}
                >
                  <TeamLogo teamId={event.teamA} size="xl" bare className="w-full h-full" />
                </div>
                <span className="text-base sm:text-lg font-black">{clubA.name}</span>
              </div>

              <div className="text-3xl sm:text-5xl font-black italic text-amber-300 drop-shadow-[0_0_16px_rgba(250,204,21,0.75)]">
                VS
              </div>

              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white p-3 flex items-center justify-center shadow-2xl"
                  style={{ boxShadow: `0 0 36px ${clubB.primaryColor}88` }}
                >
                  <TeamLogo teamId={event.teamB!} size="xl" bare className="w-full h-full" />
                </div>
                <span className="text-base sm:text-lg font-black">{clubB.name}</span>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-28 h-28 rounded-full bg-white p-3 flex items-center justify-center ring-4 ring-amber-400/60 shadow-2xl">
              <TeamLogo teamId={event.teamA} size="xl" bare className="w-full h-full" />
            </div>
          )}

          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {event.headline}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-amber-200/90">{event.subtitle}</p>
          </div>

          <div className="mx-auto h-1 w-56 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-amber-400 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 7-B. 신구장 개장식 전용 애니메이션 (구장 이미지 · 구단주 축사 · 레전드 시구)
  if (event.type === 'NEW_STADIUM_OPENING') {
    const club = KBO_TEAMS[event.teamId];
    return (
      <div
        className="fixed inset-0 z-[92] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
        style={{
          background: `radial-gradient(circle at 50% 30%, ${club.primaryColor}66 0%, rgba(15,23,42,0.96) 58%, #020617 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${event.stadiumName} 신구장 개장식`}
      >
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        <div className="animate-award-enter relative z-10 w-full max-w-2xl rounded-2xl border border-amber-300/45 bg-slate-950/90 p-6 sm:p-8 text-center shadow-[0_32px_90px_rgba(0,0,0,0.88)] space-y-5">
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-black tracking-[0.24em] uppercase">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>NEW STADIUM OPENING</span>
          </div>

          <div className="relative mx-auto w-full max-w-lg rounded-2xl overflow-hidden border border-white/15 bg-gradient-to-b from-slate-800/70 to-slate-950/90 p-3 shadow-2xl">
            <img
              src={resolvePublicAssetUrl(event.imagePath)}
              alt={event.stadiumName}
              className="w-full h-48 sm:h-60 object-contain drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)]"
            />
            <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-slate-950/80 border border-white/15 px-3 py-1">
              <TeamLogo teamId={event.teamId} size="xs" bare />
              <span className="text-[11px] font-bold text-white">{club.name}</span>
            </div>
            <div className="absolute bottom-3 right-3 rounded-full bg-amber-400/90 text-slate-950 px-3 py-0.5 text-[11px] font-black">
              {event.stadiumType} · {event.maxCapacity.toLocaleString()}석
            </div>
          </div>

          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {event.stadiumName}
            </h2>
            <p className="text-xs font-semibold text-amber-200/90">
              {event.openedDate} 공식 개장 · 새로운 시대의 홈구장이 문을 열었습니다
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-1">
                구단주 개장 축사
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{event.ownerSpeech}</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-sky-300 mb-1">
                개장식 레전드 시구 · 홈 개막전
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {event.legendFirstPitch}
              </p>
              <p className="text-[11px] text-emerald-300 font-semibold mt-1">
                다음 홈경기 개장전 매진 열기 및 첫 안타·첫 홈런·첫 승리 기록이 영구 보존됩니다.
              </p>
            </div>
          </div>

          <div className="mx-auto h-1 w-56 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-amber-400 kbo-anim-progress"
              style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 8b. 공식 영구결번 헌정식 시네마틱 애니메이션 (유니폼 게양 · 스포트라이트 · 영구 봉인 동판 공개)
  if (event.type === 'RETIRED_NUMBER_CEREMONY') {
    const rTeam = KBO_TEAMS[event.teamId];
    const primary = rTeam.primaryColor;
    const accent = rTeam.accentColor || '#FACC15';
    const stadiumLabel = event.stadiumName || rTeam.stadium;
    const svgGradId = `ceremony-jersey-${event.teamId}-${event.uniformNumber}`;
    return (
      <div
        className="fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4 py-6"
        style={{
          background: `radial-gradient(ellipse at 50% 22%, rgba(250,204,21,0.28) 0%, ${primary}38 34%, rgba(6,9,18,0.97) 72%, #020409 100%)`,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={`${rTeam.name} No.${event.uniformNumber} ${event.playerName} 영구결번 헌정식`}
      >
        {/* Night-stadium sweeping overhead floodlight cones */}
        <motion.div
          initial={{ opacity: 0, rotate: -14 }}
          animate={{ opacity: [0, 0.55, 0.38, 0.52], rotate: [-14, -4, -10, -5] }}
          transition={{ duration: 4.8, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-24 left-1/4 w-72 h-[120vh] origin-top blur-2xl"
          style={{
            background: `linear-gradient(180deg, rgba(253,224,71,0.34) 0%, ${primary}22 45%, transparent 82%)`,
            clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
          }}
        />
        <motion.div
          initial={{ opacity: 0, rotate: 14 }}
          animate={{ opacity: [0, 0.55, 0.38, 0.52], rotate: [14, 4, 10, 5] }}
          transition={{ duration: 4.8, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-24 right-1/4 w-72 h-[120vh] origin-top blur-2xl"
          style={{
            background: `linear-gradient(180deg, rgba(253,224,71,0.34) 0%, ${primary}22 45%, transparent 82%)`,
            clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
          }}
        />

        {/* Giant backlit uniform number silhouette */}
        <motion.div
          initial={{ opacity: 0, scale: 0.78 }}
          animate={{ opacity: [0, 0.14, 0.09], scale: [0.78, 1.04, 1] }}
          transition={{ duration: 2.2, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono-stats font-black text-[18rem] sm:text-[24rem] leading-none tracking-tighter text-amber-300/20"
        >
          {event.uniformNumber}
        </motion.div>

        {/* Golden & club-colored celebratory confetti embers */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {CONFETTI_SEEDS.map((c, idx) => (
            <span
              key={idx}
              className="kbo-confetti-piece"
              style={{
                left: `${c.left}%`,
                width: `${c.size}px`,
                height: `${c.round ? c.size : c.size * 1.5}px`,
                borderRadius: c.round ? '9999px' : '2px',
                backgroundColor:
                  idx % 3 === 0 ? '#FACC15' : idx % 3 === 1 ? '#FEF08A' : primary,
                animationDelay: `${0.6 + c.delay * 0.7}s`,
                animationDuration: `${c.dur + 0.6}s`,
                ['--drift' as string]: `${c.drift}px`,
              }}
            />
          ))}
        </div>

        {/* Skip / Confirm button */}
        <button
          type="button"
          data-no-click-sound="true"
          onClick={handleSkipAll}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300/40 bg-slate-950/60 hover:bg-amber-400/20 text-xs font-bold text-amber-100 cursor-pointer backdrop-blur-sm transition-colors"
        >
          <span>건너뛰기</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>

        {/* Main Ceremony Stage */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="relative z-10 w-full max-w-2xl rounded-2xl border border-amber-400/45 bg-slate-950/88 p-6 sm:p-8 text-center shadow-[0_32px_90px_rgba(0,0,0,0.88)] backdrop-blur-md space-y-5 overflow-hidden"
        >
          {/* Header: Stadium + Official Ceremony Pill */}
          <div className="flex flex-col items-center gap-2">
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-400/15 border border-amber-300/45 text-amber-200 text-[11px] font-black tracking-[0.22em] uppercase"
            >
              <RetiredNumberIcon teamId={event.teamId} size="sm" />
              <span>FOREVER RETIRED · 영구결번 헌정식</span>
            </motion.div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <TeamLogo teamId={event.teamId} size="xs" bare />
              <span>
                {rTeam.name} · {stadiumLabel}
              </span>
            </div>
          </div>

          {/* Stadium Rafter Beam + Hoisting Retired Jersey */}
          <div className="relative pt-3 pb-2 flex flex-col items-center">
            {/* Illuminated Rafter Beam */}
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="w-full max-w-md h-1.5 rounded-full bg-gradient-to-r from-transparent via-amber-400/85 to-transparent shadow-[0_0_24px_rgba(250,204,21,0.7)]"
            />
            {/* Expanding golden halo ring when jersey reaches the rafters */}
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.4, 1.35, 1.65], opacity: [0, 0.65, 0] }}
              transition={{ delay: 1.05, duration: 1.5, ease: 'easeOut' }}
              className="pointer-events-none absolute top-14 w-44 h-44 rounded-full border-2 border-amber-300/80"
            />
            {/* Hoisting Jersey Animation */}
            <motion.div
              initial={{ y: 110, scale: 0.66, opacity: 0 }}
              animate={{ y: 0, scale: [0.66, 1.06, 1], opacity: 1 }}
              transition={{
                y: { type: 'spring', stiffness: 58, damping: 14, delay: 0.25 },
                scale: { duration: 1.25, delay: 0.25, ease: 'easeOut' },
                opacity: { duration: 0.55, delay: 0.2 },
              }}
              className="relative -mt-1 flex flex-col items-center"
            >
              <svg
                viewBox="0 0 120 136"
                className="w-36 h-40 sm:w-44 sm:h-48 drop-shadow-[0_18px_36px_rgba(250,204,21,0.35)]"
                role="img"
                aria-label={`${rTeam.shortName} 영구결번 ${event.uniformNumber}번 ${event.playerName} 유니폼`}
              >
                <defs>
                  <linearGradient id={svgGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="65%" stopColor="#E2E8F0" />
                    <stop offset="100%" stopColor="#CBD5E1" />
                  </linearGradient>
                  <linearGradient id={`${svgGradId}-spot`} x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="rgba(254,240,138,0.45)" />
                    <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                  </linearGradient>
                </defs>
                {/* Golden Hanger Hook & Bar */}
                <path
                  d="M 60 8 Q 60 2 65 3.5 Q 68 6 63.5 9.5"
                  fill="none"
                  stroke="#FACC15"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M 36 22 L 60 10 L 84 22"
                  fill="none"
                  stroke="#EAB308"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
                {/* Main Jersey Silhouette */}
                <path
                  d="M 42 18 L 22 28 L 10 52 L 26 60 L 31 48 L 31 120 Q 60 126 89 120 L 89 48 L 94 60 L 110 52 L 98 28 L 78 18 Q 60 27 42 18 Z"
                  fill={`url(#${svgGradId})`}
                  stroke={primary}
                  strokeWidth="2.2"
                />
                {/* Sleeve Stripes */}
                <path d="M 10 52 L 26 60 L 28 55 L 13 47 Z" fill={primary} />
                <path d="M 110 52 L 94 60 L 92 55 L 107 47 Z" fill={primary} />
                <path d="M 14 45 L 29 53" stroke={accent} strokeWidth="2.2" />
                <path d="M 106 45 L 91 53" stroke={accent} strokeWidth="2.2" />
                {/* Collar Piping */}
                <path
                  d="M 42 18 Q 60 28 78 18"
                  fill="none"
                  stroke={primary}
                  strokeWidth="4.4"
                  strokeLinecap="round"
                />
                <path d="M 44 21 Q 60 30 76 21" fill="none" stroke={accent} strokeWidth="1.5" />
                {/* Side Panels */}
                <path d="M 31 54 L 35.5 54 L 35.5 119 L 31 120 Z" fill={primary} opacity="0.88" />
                <path d="M 84.5 54 L 89 54 L 89 120 L 84.5 119 Z" fill={primary} opacity="0.88" />
                {/* Overhead Golden Sheen */}
                <path
                  d="M 42 18 L 22 28 L 10 52 L 26 60 L 31 48 L 31 120 Q 60 126 89 120 L 89 48 L 94 60 L 110 52 L 98 28 L 78 18 Q 60 27 42 18 Z"
                  fill={`url(#${svgGradId}-spot)`}
                />
                {/* Back Name */}
                <text
                  x="60"
                  y="46"
                  textAnchor="middle"
                  fill={primary}
                  fontSize={event.playerName.length >= 4 ? '10.5' : '12.5'}
                  fontWeight="900"
                  letterSpacing="1.8"
                >
                  {event.playerName}
                </text>
                {/* Stitched Uniform Number */}
                <text
                  x="60"
                  y="93"
                  textAnchor="middle"
                  fill={primary}
                  stroke="#FACC15"
                  strokeWidth="1.6"
                  paintOrder="stroke"
                  fontSize="38"
                  fontWeight="900"
                  className="font-mono-stats"
                >
                  {event.uniformNumber}
                </text>
                {/* Permanent Gold Jock Tag */}
                <rect x="43" y="107" width="34" height="8" rx="2.5" fill="#0F172A" opacity="0.92" />
                <text
                  x="60"
                  y="113"
                  textAnchor="middle"
                  fill="#FDE047"
                  fontSize="5.4"
                  fontWeight="900"
                  letterSpacing="0.9"
                >
                  RETIRED
                </text>
              </svg>
            </motion.div>
          </div>

          {/* Legend Identity & Engraved Plaque */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.95, duration: 0.55 }}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <span
                className="px-3 py-1 rounded-md font-mono-stats text-sm sm:text-base font-black text-white shadow-lg ring-1 ring-amber-300/60"
                style={{ backgroundColor: primary }}
              >
                No.{event.uniformNumber}
              </span>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {event.playerName}
              </h2>
              <span className="text-sm sm:text-base font-bold text-amber-300">
                ({event.position} · {event.retiredSeason}년 헌정)
              </span>
            </div>

            <div className="rounded-xl border border-amber-400/35 bg-gradient-to-b from-amber-950/40 via-slate-900/90 to-slate-950/95 px-5 py-3.5 text-xs sm:text-sm text-amber-50/95 leading-relaxed shadow-inner">
              {event.careerSummary}
            </div>

            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-extrabold text-amber-300">
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <span>&ldquo;등번호 {event.uniformNumber}번은 {rTeam.name}의 역사 속에 영원히 봉인됩니다&rdquo;</span>
            </div>
          </motion.div>

          {/* Progress bar + Confirm button */}
          <div className="pt-1 flex flex-col items-center gap-2.5">
            <div className="h-1 w-64 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-400 kbo-anim-progress"
                style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
              />
            </div>
            <button
              type="button"
              data-no-click-sound="true"
              onClick={handleSkipAll}
              className="px-5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black tracking-wide shadow-md cursor-pointer transition-colors"
            >
              헌정식 확인
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // 8. 주요 선수 은퇴식 애니메이션 (~3초 + 건너뛰기)
  const team = KBO_TEAMS[event.teamId];
  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden select-none text-white px-4"
      style={{
        background: `radial-gradient(circle at 50% 35%, rgba(251,191,36,0.22) 0%, ${team.primaryColor}33 34%, rgba(9,11,18,0.98) 72%, #040509 100%)`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${event.playerName} 선수 은퇴식`}
    >
      <button
        type="button"
        data-no-click-sound="true"
        onClick={handleSkipAll}
        className="absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
      >
        <span>건너뛰기</span>
        <FastForward className="w-3.5 h-3.5" />
      </button>

      <div className="animate-award-enter relative z-10 w-full max-w-xl rounded-2xl border border-amber-300/35 bg-slate-950/85 p-7 sm:p-10 text-center shadow-[0_28px_72px_rgba(0,0,0,0.82)] space-y-5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-200 text-[11px] font-extrabold tracking-[0.22em] uppercase">
          <Sparkles className="w-3.5 h-3.5" />
          <span>RETIREMENT CEREMONY</span>
        </div>

        <div className="mx-auto w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white p-3 flex items-center justify-center ring-4 ring-amber-300/50 shadow-xl">
          <TeamLogo teamId={event.teamId} size="xl" bare className="w-full h-full" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            {event.playerName}{' '}
            <span className="text-lg font-bold text-amber-300">({event.position})</span>
          </h2>
          <div className="text-sm font-semibold text-slate-300">
            마지막 소속: {team.name}
          </div>
        </div>

        <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-xs sm:text-sm font-mono-stats text-slate-200 leading-relaxed">
          {event.careerSummary}
        </div>

        <p className="text-base sm:text-lg font-black text-amber-200 tracking-tight">
          &ldquo;그동안의 활약에 감사드립니다&rdquo;
        </p>

        <div className="mx-auto h-1 w-52 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-amber-300 kbo-anim-progress"
            style={{ ['--anim-ms' as string]: `${durationMs}ms` }}
          />
        </div>
      </div>
    </div>
  );
};
