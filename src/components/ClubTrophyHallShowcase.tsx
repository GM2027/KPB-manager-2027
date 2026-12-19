import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, Crown, Shield, Sparkles, Star, Trophy, UserCheck } from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS, normalizeChampionHistory } from '../data/kboTeams';
import { getTeamStadium } from '../engine/stadiumManagementEngine';
import {
  CareerSave,
  HallOfFameRecord,
  RetiredNumberRecord,
  TeamId,
  TrophyRecord,
} from '../types/kbo';
import { GoldenGloveIcon } from './GoldenGloveIcon';
import { GameEventAnimationPayload, GameEventAnimations } from './GameEventAnimations';
import { ClubAchievementBadgeIcon, KboAllStarBadgeIcon, KboMvpTrophyIcon, KboRoyTrophyIcon } from './KboAwardTrophyIcons';
import { KboOfficialTrophySvg } from './KoreanSeriesTrophyLogo';
import { RetiredNumberIcon } from './RetiredNumberIcon';
import { TeamLogo } from './TeamLogo';

interface ClubTrophyHallShowcaseProps {
  career: CareerSave;
  onSelectPlayer?: (playerId: string) => void;
}

/**
 * 구단별 2026시즌까지 역대 실제 KBO 한국시리즈 우승 연도 (KBO 공식 기록 기준, 2026 삼성 우승 반영)
 */
const HISTORICAL_KS_YEARS: Record<TeamId, number[]> = {
  KIA: [1983, 1986, 1987, 1988, 1989, 1991, 1993, 1996, 1997, 2009, 2017, 2024],
  삼성: [1985, 2002, 2005, 2006, 2011, 2012, 2013, 2014, 2026],
  두산: [1982, 1995, 2001, 2015, 2016, 2019],
  SSG: [2007, 2008, 2010, 2018, 2022],
  LG: [1990, 1994, 2023, 2025],
  롯데: [1984, 1992],
  한화: [1999],
  NC: [2020],
  KT: [2021],
  키움: [],
  신생: [],
};

interface ShowcaseTrophyItem {
  id: string;
  season: number;
  kind: 'KS' | 'PENNANT' | 'MVP' | 'ROY' | 'GG' | 'ALLSTAR' | 'CLUB';
  title: string;
  subtitle: string;
  detail: string;
  playerId?: string;
}

/**
 * 구단 컬러 기반 SVG 영구결번 유니폼(등번호 & 선수명 아치)
 */
const RetiredJerseySvg: React.FC<{
  teamId: TeamId;
  number: number;
  playerName: string;
  selected?: boolean;
}> = ({ teamId, number, playerName, selected }) => {
  const club = KBO_TEAMS[teamId];
  const primary = club.primaryColor;
  const accent = club.accentColor || '#FACC15';
  // Clean home-white jersey base with club primary/accent collar, sleeves, number & name
  return (
    <svg
      viewBox="0 0 120 132"
      className="w-24 h-28 sm:w-28 sm:h-32 drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)] select-none"
      role="img"
      aria-label={`${club.shortName} 영구결번 ${number}번 ${playerName} 유니폼`}
    >
      <defs>
        <linearGradient id={`jerseyBody-${teamId}-${number}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="65%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={`jerseySpot-${teamId}-${number}`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>

      {/* Subtle gold frame halo when selected */}
      {selected && (
        <rect
          x="4"
          y="4"
          width="112"
          height="124"
          rx="12"
          fill="none"
          stroke="#FACC15"
          strokeWidth="2"
          strokeDasharray="4 3"
          opacity="0.85"
        />
      )}

      {/* Wooden Museum Hanger */}
      <path d="M 60 8 Q 60 3 64 4 Q 67 6 63 9" fill="none" stroke="#D4AF37" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 38 22 L 60 10 L 82 22" fill="none" stroke="#B48A3E" strokeWidth="2.2" strokeLinecap="round" />

      {/* Main Baseball Jersey Silhouette */}
      <path
        d="M 42 18 L 22 28 L 10 52 L 26 60 L 31 48 L 31 118 Q 60 123 89 118 L 89 48 L 94 60 L 110 52 L 98 28 L 78 18 Q 60 27 42 18 Z"
        fill={`url(#jerseyBody-${teamId}-${number})`}
        stroke={primary}
        strokeWidth="2"
      />

      {/* Shoulder & Sleeve Stripes in Club Primary + Accent */}
      <path d="M 10 52 L 26 60 L 28 55 L 13 47 Z" fill={primary} />
      <path d="M 110 52 L 94 60 L 92 55 L 107 47 Z" fill={primary} />
      <path d="M 14 45 L 29 53" stroke={accent} strokeWidth="2" />
      <path d="M 106 45 L 91 53" stroke={accent} strokeWidth="2" />

      {/* Neck Collar Piping */}
      <path
        d="M 42 18 Q 60 28 78 18"
        fill="none"
        stroke={primary}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M 44 21 Q 60 30 76 21"
        fill="none"
        stroke={accent}
        strokeWidth="1.4"
      />

      {/* Side Club Panels */}
      <path d="M 31 54 L 35 54 L 35 117 L 31 118 Z" fill={primary} opacity="0.85" />
      <path d="M 85 54 L 89 54 L 89 118 L 85 117 Z" fill={primary} opacity="0.85" />

      {/* Subtle Overhead Light Sheen */}
      <path
        d="M 42 18 L 22 28 L 10 52 L 26 60 L 31 48 L 31 118 Q 60 123 89 118 L 89 48 L 94 60 L 110 52 L 98 28 L 78 18 Q 60 27 42 18 Z"
        fill={`url(#jerseySpot-${teamId}-${number})`}
      />

      {/* Player Name (Back Arch) */}
      <text
        x="60"
        y="46"
        textAnchor="middle"
        fill={primary}
        fontSize={playerName.length >= 4 ? '10.5' : '12'}
        fontWeight="900"
        letterSpacing="1.6"
      >
        {playerName}
      </text>

      {/* Bold Stitched Uniform Number */}
      <text
        x="60"
        y="92"
        textAnchor="middle"
        fill={primary}
        stroke={accent}
        strokeWidth="1.2"
        paintOrder="stroke"
        fontSize="37"
        fontWeight="900"
        className="font-mono-stats"
      >
        {number}
      </text>

      {/* Authentic Lower Jock Tag */}
      <rect x="47" y="106" width="26" height="7" rx="2" fill="#0F172A" opacity="0.85" />
      <text x="60" y="111.5" textAnchor="middle" fill="#FDE047" fontSize="5.2" fontWeight="800" letterSpacing="0.8">
        RETIRED
      </text>
    </svg>
  );
};

/**
 * 구단 트로피 진열장 & 영구결번 유니폼 명예의 전당 쇼케이스
 */
export const ClubTrophyHallShowcase: React.FC<ClubTrophyHallShowcaseProps> = ({
  career,
  onSelectPlayer,
}) => {
  const [selectedTeamId, setSelectedTeamId] = useState<TeamId>(career.playerTeamId);
  const [selectedTrophyId, setSelectedTrophyId] = useState<string | null>(null);
  const [selectedAwardCat, setSelectedAwardCat] = useState<'ALL' | 'MVP' | 'ROY' | 'GG' | 'ALLSTAR' | 'CLUB'>('ALL');
  const [showAllAwards, setShowAllAwards] = useState(false);
  const [selectedRetiredKey, setSelectedRetiredKey] = useState<string | null>(null);
  const [replayRetiredEvent, setReplayRetiredEvent] = useState<GameEventAnimationPayload | null>(null);

  const club = KBO_TEAMS[selectedTeamId];
  const primary = club.primaryColor;

  // 1. Combined KS Championship Years (Historical up to 2026 + Career Simulated >= 2027)
  const championHistoryAll = useMemo(
    () => normalizeChampionHistory(career.championHistory),
    [career.championHistory]
  );

  const clubKsTrophies = useMemo(() => {
    const items: ShowcaseTrophyItem[] = [];
    const seenYears = new Set<number>();

    // Simulated & baseline championHistory first (richer details)
    for (const ch of championHistoryAll) {
      if (ch.championTeamId !== selectedTeamId) continue;
      seenYears.add(ch.season);
      items.push({
        id: `ks-${selectedTeamId}-${ch.season}`,
        season: ch.season,
        kind: 'KS',
        title: `${ch.season} 한국시리즈 우승`,
        subtitle: ch.ksMvpName ? `KS MVP ${ch.ksMvpName}` : ch.seriesScore,
        detail: `${ch.season} KBO 한국시리즈 ${ch.seriesScore} 우승${
          ch.runnerUpTeamId ? ` (준우승 ${KBO_TEAMS[ch.runnerUpTeamId].shortName})` : ''
        }${ch.ksMvpSummary ? ` · ${ch.ksMvpSummary}` : ''}`,
      });
    }

    // Historical KBO KS championships (pre-2027)
    for (const yr of HISTORICAL_KS_YEARS[selectedTeamId] ?? []) {
      if (seenYears.has(yr)) continue;
      seenYears.add(yr);
      items.push({
        id: `ks-hist-${selectedTeamId}-${yr}`,
        season: yr,
        kind: 'KS',
        title: `${yr} 한국시리즈 우승`,
        subtitle: 'KBO 공식 역대 우승',
        detail: `${yr}시즌 ${club.name} 한국시리즈 정상 등극 (구단 역대 공식 우승 기록)`,
      });
    }

    return items.sort((a, b) => b.season - a.season);
  }, [championHistoryAll, selectedTeamId, club.name]);

  // 2. Individual Awards & Club Achievement Trophies (Career Awards + All-Star + LeagueHistory Trophies)
  const clubAwardTrophies = useMemo(() => {
    const list: ShowcaseTrophyItem[] = [];

    for (const sa of career.awardsHistory ?? []) {
      if (sa.mvp && sa.mvp.teamId === selectedTeamId) {
        list.push({
          id: `mvp-${sa.season}-${sa.mvp.playerId}`,
          season: sa.season,
          kind: 'MVP',
          title: `${sa.season} 정규시즌 MVP`,
          subtitle: sa.mvp.playerName,
          detail: `${sa.mvp.playerName} (${sa.mvp.statSummary})`,
          playerId: sa.mvp.playerId,
        });
      }
      if (sa.rookieOfYear && sa.rookieOfYear.teamId === selectedTeamId) {
        list.push({
          id: `roy-${sa.season}-${sa.rookieOfYear.playerId}`,
          season: sa.season,
          kind: 'ROY',
          title: `${sa.season} KBO 신인왕`,
          subtitle: sa.rookieOfYear.playerName,
          detail: `${sa.rookieOfYear.playerName} (${sa.rookieOfYear.statSummary})`,
          playerId: sa.rookieOfYear.playerId,
        });
      }
      if (sa.choiDongWon && sa.choiDongWon.teamId === selectedTeamId) {
        list.push({
          id: `cdw-${sa.season}-${sa.choiDongWon.playerId}`,
          season: sa.season,
          kind: 'CLUB',
          title: `${sa.season} 최우수 선발투수상`,
          subtitle: sa.choiDongWon.playerName,
          detail: `${sa.choiDongWon.playerName} (${sa.choiDongWon.statSummary})`,
          playerId: sa.choiDongWon.playerId,
        });
      }
      for (const gg of sa.goldenGloves ?? []) {
        if (gg.teamId !== selectedTeamId) continue;
        list.push({
          id: `gg-${sa.season}-${gg.category}-${gg.playerId}`,
          season: sa.season,
          kind: 'GG',
          title: `${sa.season} 골든글러브`,
          subtitle: `${gg.playerName} (${gg.category})`,
          detail: `${gg.playerName} · ${gg.category} 부문 수상 (${gg.statSummary})`,
          playerId: gg.playerId,
        });
      }
    }

    for (const asg of career.allStarHistory ?? []) {
      if (asg.mrAllStar.teamId === selectedTeamId) {
        list.push({
          id: `allstar-mvp-${asg.season}`,
          season: asg.season,
          kind: 'ALLSTAR',
          title: `${asg.season} 미스터 올스타`,
          subtitle: asg.mrAllStar.playerName,
          detail: `${asg.season} KBO 올스타전 MVP · ${asg.mrAllStar.gameLine}`,
          playerId: asg.mrAllStar.playerId,
        });
      }
      if (asg.hrDerbyChampion.teamId === selectedTeamId) {
        list.push({
          id: `allstar-hrd-${asg.season}`,
          season: asg.season,
          kind: 'ALLSTAR',
          title: `${asg.season} 홈런더비 우승`,
          subtitle: asg.hrDerbyChampion.playerName,
          detail: `${asg.season} 올스타 홈런더비 결승 ${asg.hrDerbyChampion.derbyHr}홈런 우승`,
          playerId: asg.hrDerbyChampion.playerId,
        });
      }
    }

    const historyTrophies: TrophyRecord[] = (career.leagueHistory?.trophies ?? []).filter(
      (t) => t.teamId === selectedTeamId
    );
    for (const tr of historyTrophies) {
      if (tr.category === '우승' && tr.title.includes('한국시리즈')) continue;
      list.push({
        id: `club-tr-${tr.id}`,
        season: tr.season,
        kind: tr.title.includes('정규시즌 1위') ? 'PENNANT' : 'CLUB',
        title: `${tr.season} ${tr.title}`,
        subtitle: tr.category,
        detail: `${tr.description} (${tr.earnedDate})`,
      });
    }

    return list.sort((a, b) => b.season - a.season);
  }, [career.awardsHistory, career.allStarHistory, career.leagueHistory?.trophies, selectedTeamId]);

  // 3. Retired Numbers & Hall of Fame for selected club
  const clubRetiredNumbers: RetiredNumberRecord[] = useMemo(() => {
    const map = new Map<number, RetiredNumberRecord>();
    for (const rn of career.leagueHistory?.retiredNumbers ?? []) {
      if (rn.teamId !== selectedTeamId) continue;
      if (!map.has(rn.number)) {
        map.set(rn.number, rn);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.number - b.number);
  }, [career.leagueHistory?.retiredNumbers, selectedTeamId]);

  const clubHof: HallOfFameRecord[] = useMemo(() => {
    return (career.leagueHistory?.hallOfFame ?? [])
      .filter((h) => h.teamId === selectedTeamId)
      .sort((a, b) => b.inductedSeason - a.inductedSeason);
  }, [career.leagueHistory?.hallOfFame, selectedTeamId]);

  const awardCategoryGroups = useMemo(() => {
    const groups = {
      MVP: [] as ShowcaseTrophyItem[],
      ROY: [] as ShowcaseTrophyItem[],
      GG: [] as ShowcaseTrophyItem[],
      ALLSTAR: [] as ShowcaseTrophyItem[],
      CLUB: [] as ShowcaseTrophyItem[],
    };
    for (const item of clubAwardTrophies) {
      if (item.kind === 'MVP') groups.MVP.push(item);
      else if (item.kind === 'ROY') groups.ROY.push(item);
      else if (item.kind === 'GG') groups.GG.push(item);
      else if (item.kind === 'ALLSTAR') groups.ALLSTAR.push(item);
      else groups.CLUB.push(item);
    }
    return groups;
  }, [clubAwardTrophies]);

  const filteredAwardTrophies = useMemo(() => {
    if (selectedAwardCat === 'ALL') return clubAwardTrophies;
    return awardCategoryGroups[selectedAwardCat];
  }, [awardCategoryGroups, clubAwardTrophies, selectedAwardCat]);

  const allTrophies = [...clubKsTrophies, ...clubAwardTrophies];
  const activeTrophy =
    allTrophies.find((t) => t.id === selectedTrophyId) ?? allTrophies[0] ?? null;

  const activeRetired =
    clubRetiredNumbers.find((r) => `${r.teamId}-${r.number}` === selectedRetiredKey) ??
    clubRetiredNumbers[0] ??
    null;

  // Match retired legend to active/retired career player if exists for modal inspection
  const activeRetiredCareerPlayer = useMemo(() => {
    if (!activeRetired) return null;
    return (
      Object.values(career.players).find(
        (p) => p.name === activeRetired.playerName && p.teamId === activeRetired.teamId
      ) ?? null
    );
  }, [activeRetired, career.players]);

  return (
    <div className="space-y-5">
      {/* Dark Museum Grand Header + 10-Club Selector */}
      <div
        className="relative rounded-2xl border border-amber-400/25 bg-slate-950 text-white overflow-hidden shadow-2xl"
        style={{
          backgroundImage: `radial-gradient(ellipse 65% 80% at 15% 0%, ${primary}40, transparent 70%), radial-gradient(ellipse 50% 70% at 88% 0%, rgba(250,204,21,0.16), transparent 68%)`,
        }}
      >
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-14 h-14 rounded-2xl bg-white p-2 flex items-center justify-center shrink-0 shadow-xl"
                style={{ boxShadow: `0 0 28px ${primary}66` }}
              >
                <TeamLogo teamId={selectedTeamId} size="md" bare className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-[0.22em] text-amber-300 uppercase">
                  <Crown className="w-3.5 h-3.5" />
                  <span>HALL OF GLORY &amp; RETIRED NUMBERS MUSEUM</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight truncate mt-0.5">
                  {club.name} 트로피 진열장 · 명예의 전당
                </h2>
                <div className="text-xs text-slate-300 font-mono-stats mt-0.5">
                  한국시리즈 통산 <strong className="text-amber-300">{clubKsTrophies.length}회</strong> 우승 · 영구결번{' '}
                  <strong className="text-amber-300">{clubRetiredNumbers.length}명</strong> · 구단 수상{' '}
                  <strong className="text-amber-300">{clubAwardTrophies.length}건</strong>
                </div>
              </div>
            </div>

            {/* 10-Club Museum Tour Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              {getActiveTeamIds(career).map((tid) => {
                const isSelected = tid === selectedTeamId;
                const isMyClub = tid === career.playerTeamId;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => {
                      setSelectedTeamId(tid);
                      setSelectedTrophyId(null);
                      setSelectedAwardCat('ALL');
                      setShowAllAwards(false);
                      setSelectedRetiredKey(null);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-white text-slate-950 border-amber-300 shadow-md scale-[1.03]'
                        : 'bg-white/5 hover:bg-white/15 text-slate-200 border-white/10'
                    }`}
                  >
                    <TeamLogo teamId={tid} size="xs" />
                    <span>{KBO_TEAMS[tid].shortName}</span>
                    {isMyClub && (
                      <span className="text-[9px] px-1 rounded bg-amber-400/25 text-amber-300 font-extrabold">
                        MY
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ceiling Championship Pennant Rafters */}
          <div className="pt-3 border-t border-white/10">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              <span>STADIUM RAFTERS · 한국시리즈 우승 페넌트 ({clubKsTrophies.length})</span>
              <span>{getTeamStadium(career, selectedTeamId).name}</span>
            </div>
            {clubKsTrophies.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-4 py-3 text-xs text-slate-400 text-center">
                아직 한국시리즈 우승 페넌트가 걸려 있지 않습니다. 창단 첫 통합 우승으로 역사를 새겨보세요!
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {clubKsTrophies.map((ks) => (
                  <motion.button
                    key={ks.id}
                    type="button"
                    whileHover={{ y: -3, scale: 1.04 }}
                    onClick={() => setSelectedTrophyId(ks.id)}
                    className="group cursor-pointer focus:outline-none"
                    title={ks.detail}
                  >
                    <svg viewBox="0 0 84 32" className="w-[82px] h-[31px] drop-shadow-md">
                      <polygon
                        points="3,3 81,16 3,29"
                        fill={primary}
                        stroke={selectedTrophyId === ks.id ? '#FACC15' : 'rgba(255,255,255,0.4)'}
                        strokeWidth={selectedTrophyId === ks.id ? '2' : '1'}
                      />
                      <rect x="0" y="1" width="4" height="30" rx="1.5" fill="#FDE047" />
                      <text
                        x="28"
                        y="14"
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="8.5"
                        fontWeight="900"
                        className="font-mono-stats"
                      >
                        {ks.season}
                      </text>
                      <text
                        x="28"
                        y="23"
                        textAnchor="middle"
                        fill="#FEF08A"
                        fontSize="6"
                        fontWeight="800"
                      >
                        CHAMP
                      </text>
                    </svg>
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 1: 3D-Style Dark Glass Spotlight Trophy Cabinet */}
      <div className="relative rounded-2xl border border-slate-700/80 bg-gradient-to-b from-slate-900 via-slate-950 to-black text-white p-5 sm:p-6 overflow-hidden shadow-2xl space-y-5">
        {/* Overhead Museum Spotlight Cones */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden opacity-45">
          <div
            className="absolute -top-8 left-[16%] w-40 h-60 rotate-6"
            style={{
              background: 'linear-gradient(180deg, rgba(254,240,138,0.34) 0%, rgba(254,240,138,0) 100%)',
              clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
            }}
          />
          <div
            className="absolute -top-8 left-[46%] w-44 h-60"
            style={{
              background: 'linear-gradient(180deg, rgba(254,240,138,0.38) 0%, rgba(254,240,138,0) 100%)',
              clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
            }}
          />
          <div
            className="absolute -top-8 right-[16%] w-40 h-60 -rotate-6"
            style={{
              background: 'linear-gradient(180deg, rgba(254,240,138,0.34) 0%, rgba(254,240,138,0) 100%)',
              clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
            }}
          />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm sm:text-base font-black tracking-tight">
              구단 트로피 진열장 (Glass Trophy Cabinet)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            트로피를 클릭하면 하단 기념 명판에 상세 기록이 표시됩니다
          </span>
        </div>

        {/* Shelf 1: Korean Series Championship Trophies */}
        <div className="relative z-10 space-y-2">
          <div className="text-[11px] font-bold text-amber-300/90 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>1층 진열대 · 한국시리즈 우승 트로피 ({clubKsTrophies.length})</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-xs px-4 pt-5 pb-3">
            <div className="flex flex-wrap items-end gap-4 sm:gap-5 min-h-[116px]">
              {clubKsTrophies.map((ks) => {
                const isSel = activeTrophy?.id === ks.id;
                return (
                  <motion.button
                    key={ks.id}
                    type="button"
                    whileHover={{ y: -4, scale: 1.05 }}
                    onClick={() => setSelectedTrophyId(ks.id)}
                    className={`flex flex-col items-center cursor-pointer transition-all rounded-lg px-2 py-1.5 ${
                      isSel
                        ? 'bg-amber-400/15 ring-1 ring-amber-400/60 shadow-[0_0_24px_rgba(250,204,21,0.28)]'
                        : 'hover:bg-white/5'
                    }`}
                  >
                    <KboOfficialTrophySvg
                      className="w-11 h-14 drop-shadow-[0_6px_14px_rgba(250,204,21,0.4)]"
                      season={ks.season}
                      accentColor={primary}
                      ariaLabel={ks.title}
                    />
                    <div className="mt-1.5 px-2 py-0.5 rounded bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 text-slate-950 font-mono-stats text-[10px] font-black shadow">
                      {ks.season}
                    </div>
                  </motion.button>
                );
              })}

              {/* Next Championship Pedestal */}
              <div className="flex flex-col items-center justify-end px-3 py-2 rounded-lg border border-dashed border-white/15 bg-white/[0.02] min-w-[78px] h-[94px]">
                <Trophy className="w-6 h-6 text-slate-600 mb-1" />
                <span className="text-[9px] font-bold text-slate-500 text-center leading-tight">
                  {career.season} 우승
                  <br />
                  도전 중
                </span>
              </div>
            </div>
            {/* Reflective Glass Shelf Bar */}
            <div className="mt-2 h-2 rounded-full bg-gradient-to-r from-transparent via-sky-200/30 to-transparent border-t border-white/25" />
          </div>
        </div>

        {/* Shelf 2: Compact Summary Cabinet for Individual Awards & Club Achievements */}
        <div className="relative z-10 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="font-bold text-sky-300/90 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>2층 진열대 · 개인 수상 · 구단 업적 ({clubAwardTrophies.length})</span>
            </div>
            {selectedAwardCat !== 'ALL' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAwardCat('ALL');
                  setShowAllAwards(false);
                }}
                className="text-[10px] font-bold text-slate-300 hover:text-white underline cursor-pointer"
              >
                전체 보기
              </button>
            )}
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-xs px-3.5 pt-3.5 pb-2.5 space-y-3">
            {/* 5-Category Compact Pedestal Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(
                [
                  { key: 'MVP', label: 'MVP', count: awardCategoryGroups.MVP.length },
                  { key: 'ROY', label: '신인왕', count: awardCategoryGroups.ROY.length },
                  { key: 'GG', label: '골든글러브', count: awardCategoryGroups.GG.length },
                  { key: 'ALLSTAR', label: '올스타', count: awardCategoryGroups.ALLSTAR.length },
                  { key: 'CLUB', label: '구단 업적', count: awardCategoryGroups.CLUB.length },
                ] as const
              ).map((cat) => {
                const isActive = selectedAwardCat === cat.key;
                const latest = awardCategoryGroups[cat.key][0];
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      const nextCat = isActive ? 'ALL' : cat.key;
                      setSelectedAwardCat(nextCat);
                      setShowAllAwards(false);
                      if (nextCat !== 'ALL' && latest) {
                        setSelectedTrophyId(latest.id);
                      }
                    }}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-sky-400/15 border-sky-400/60 shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                        : cat.count > 0
                        ? 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08]'
                        : 'bg-white/[0.01] border-white/5 opacity-55 hover:opacity-80'
                    }`}
                  >
                    <div className="w-7 h-7 flex items-center justify-center shrink-0">
                      {cat.key === 'MVP' ? (
                        <KboMvpTrophyIcon className="w-6 h-7" />
                      ) : cat.key === 'ROY' ? (
                        <KboRoyTrophyIcon className="w-6 h-7" />
                      ) : cat.key === 'GG' ? (
                        <GoldenGloveIcon className="w-6 h-6" />
                      ) : cat.key === 'ALLSTAR' ? (
                        <KboAllStarBadgeIcon className="w-7 h-7" />
                      ) : (
                        <ClubAchievementBadgeIcon className="w-7 h-7" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-extrabold text-white truncate">
                        {cat.label}
                      </div>
                      <div className="text-[10px] font-mono-stats text-amber-300/90 font-bold">
                        {cat.count}건
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Compact Recent Award Chips (Max 6 by default + Toggle) */}
            {filteredAwardTrophies.length === 0 ? (
              <div className="py-2 text-center text-[11px] text-slate-400">
                {selectedAwardCat === 'ALL'
                  ? '아직 수상 기록이 없습니다. MVP · 신인왕 · 골든글러브 · 올스타 · 구단 업적 달성 시 자동 진열됩니다.'
                  : '선택한 부문의 수상 기록이 아직 없습니다.'}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(showAllAwards
                    ? filteredAwardTrophies
                    : filteredAwardTrophies.slice(0, 6)
                  ).map((item) => {
                    const isSel = activeTrophy?.id === item.id;
                    const shortKind =
                      item.kind === 'MVP'
                        ? 'MVP'
                        : item.kind === 'ROY'
                        ? '신인왕'
                        : item.kind === 'GG'
                        ? 'GG'
                        : item.kind === 'ALLSTAR'
                        ? '올스타'
                        : '업적';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedTrophyId(item.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border transition-all cursor-pointer ${
                          isSel
                            ? 'bg-sky-400/20 border-sky-400/70 text-white font-bold'
                            : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span className="font-mono-stats text-amber-300 font-bold">
                          {item.season}
                        </span>
                        <span className="text-[10px] text-sky-300/90 font-bold">
                          {shortKind}
                        </span>
                        <span className="truncate max-w-[140px]">
                          {item.kind === 'CLUB' || item.kind === 'PENNANT'
                            ? item.title.replace(`${item.season} `, '')
                            : item.subtitle}
                        </span>
                      </button>
                    );
                  })}
                  {filteredAwardTrophies.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setShowAllAwards((prev) => !prev)}
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold border border-dashed border-white/25 text-slate-300 hover:text-white hover:border-white/45 cursor-pointer"
                    >
                      {showAllAwards
                        ? '간단히 접기'
                        : `+${filteredAwardTrophies.length - 6}건 더 보기`}
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-amber-200/25 to-transparent border-t border-white/20" />
          </div>
        </div>

        {/* Engraved Brass Plaque for Selected Trophy */}
        <AnimatePresence mode="wait">
          {activeTrophy && (
            <motion.div
              key={activeTrophy.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="relative z-10 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-950/60 via-slate-900/90 to-amber-950/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  <span>{activeTrophy.title}</span>
                  <span className="text-[11px] font-semibold text-white/80">
                    · {activeTrophy.subtitle}
                  </span>
                </div>
                <div className="text-xs text-slate-200">{activeTrophy.detail}</div>
              </div>
              {activeTrophy.playerId &&
                career.players[activeTrophy.playerId] &&
                onSelectPlayer && (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(activeTrophy.playerId!)}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer"
                  >
                    수상 선수 프로필 보기
                  </button>
                )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* SECTION 2: Retired Numbers Jersey Wall & Hall of Fame Plaques */}
      <div
        className="relative rounded-2xl border border-slate-700/80 bg-slate-950 text-white p-5 sm:p-6 overflow-hidden shadow-2xl space-y-5"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 0%, ${primary}33 0%, rgba(2,6,23,0.98) 65%)`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <RetiredNumberIcon teamId={selectedTeamId} size="md" />
            <div>
              <div className="text-[10px] font-black tracking-[0.2em] text-amber-300 uppercase">
                WALL OF LEGENDS · RETIRED JERSEYS
              </div>
              <h3 className="text-sm sm:text-base font-black tracking-tight mt-0.5">
                {club.name} 영구결번 유니폼 명예의 전당 ({clubRetiredNumbers.length}명)
              </h3>
            </div>
          </div>
          <span className="text-[11px] text-slate-400">
            유니폼을 클릭해 레전드 업적 동판을 확인하세요
          </span>
        </div>

        {clubRetiredNumbers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center space-y-2">
            <div className="text-sm font-bold text-slate-200">
              {club.name}의 공식 영구결번 선수가 아직 지정되지 않았습니다
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              하단 &lsquo;신규 영구결번 지정&rsquo; 또는 구단 레전드 은퇴 심사를 통해 구단 역사에 남을 첫 번째 영구결번 유니폼을 걸어보세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {clubRetiredNumbers.map((rn) => {
              const key = `${rn.teamId}-${rn.number}`;
              const isSelected = activeRetired && `${activeRetired.teamId}-${activeRetired.number}` === key;
              return (
                <motion.button
                  key={key}
                  type="button"
                  whileHover={{ y: -5, scale: 1.03 }}
                  onClick={() => setSelectedRetiredKey(key)}
                  className={`relative rounded-xl border p-3 flex flex-col items-center cursor-pointer transition-all overflow-hidden ${
                    isSelected
                      ? 'border-amber-400/70 bg-gradient-to-b from-amber-500/15 via-slate-900/95 to-slate-950 shadow-[0_12px_32px_rgba(250,204,21,0.2)]'
                      : 'border-white/10 bg-gradient-to-b from-white/[0.05] to-slate-950/90 hover:border-white/25'
                  }`}
                >
                  {/* Individual mini overhead gallery spotlight */}
                  <div
                    className="pointer-events-none absolute top-0 inset-x-0 h-16 opacity-50"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 0%, rgba(254,240,138,0.45), transparent 72%)',
                    }}
                  />
                  <RetiredJerseySvg
                    teamId={rn.teamId}
                    number={rn.number}
                    playerName={rn.playerName}
                    selected={Boolean(isSelected)}
                  />
                  {/* Brass Museum Nameplate */}
                  <div className="mt-2 w-full rounded-md bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 px-2 py-1 text-center text-slate-950 shadow-inner">
                    <div className="text-[11px] font-black leading-tight truncate">
                      #{rn.number} {rn.playerName}
                    </div>
                    <div className="text-[9px] font-bold opacity-85 font-mono-stats">
                      {rn.position} · {rn.retiredSeason} 결번
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* Selected Retired Legend Museum Detail Plaque */}
        <AnimatePresence mode="wait">
          {activeRetired && (
            <motion.div
              key={`${activeRetired.teamId}-${activeRetired.number}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="rounded-xl border border-amber-400/40 bg-gradient-to-r from-slate-900 via-amber-950/35 to-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <RetiredNumberIcon teamId={activeRetired.teamId} size="lg" />
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded font-mono-stats text-xs font-black text-white"
                      style={{ backgroundColor: primary }}
                    >
                      영구결번 #{activeRetired.number}
                    </span>
                    <span className="text-base font-black text-white">{activeRetired.playerName}</span>
                    <span className="text-xs font-bold text-amber-300">
                      {club.name} · {activeRetired.position} · {activeRetired.retiredSeason}년 지정
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {activeRetired.careerSummary}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setReplayRetiredEvent({
                      id: `replay-retired-${activeRetired.teamId}-${activeRetired.number}-${Date.now()}`,
                      type: 'RETIRED_NUMBER_CEREMONY',
                      teamId: activeRetired.teamId,
                      uniformNumber: activeRetired.number,
                      playerName: activeRetired.playerName,
                      position: activeRetired.position,
                      retiredSeason: activeRetired.retiredSeason,
                      careerSummary: activeRetired.careerSummary,
                      stadiumName: getTeamStadium(career, activeRetired.teamId)?.name || club.stadium,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-amber-300/60 bg-amber-500/20 hover:bg-amber-400/35 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>영구결번식 보기</span>
                </button>
                {activeRetiredCareerPlayer && onSelectPlayer && (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(activeRetiredCareerPlayer.id)}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>선수 상세 보기</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {replayRetiredEvent && (
          <GameEventAnimations
            event={replayRetiredEvent}
            season={career.season}
            onComplete={() => setReplayRetiredEvent(null)}
          />
        )}

        {/* Hall of Fame Bronze Plaques for Selected Club */}
        {clubHof.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="text-[11px] font-bold text-amber-200/90 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>{club.shortName} 명예의 전당 헌액 동판 ({clubHof.length}명)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {clubHof.map((h) => {
                const matchPlayer = career.players[h.playerId];
                return (
                  <div
                    key={`${h.playerId}-${h.inductedSeason}`}
                    onClick={() => matchPlayer && onSelectPlayer?.(matchPlayer.id)}
                    className={`rounded-lg border border-amber-500/30 bg-gradient-to-br from-amber-950/45 via-slate-900/90 to-slate-950 p-3 space-y-1 ${
                      matchPlayer && onSelectPlayer
                        ? 'cursor-pointer hover:border-amber-400/70 transition-colors'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-200">
                        {h.playerName}{' '}
                        <span className="text-[10px] font-bold text-slate-400">({h.position})</span>
                      </span>
                      <span className="text-[10px] font-mono-stats px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 font-bold">
                        {h.inductedSeason} 헌액
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 line-clamp-2 leading-snug">
                      {h.careerSummary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
