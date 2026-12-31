import { SeasonMagazineButton } from './SeasonMagazine';
import { getNationalOverseasMembers } from '../utils/nationalCallupNotice';
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  getCustomHistoryNamesVersion,
  subscribeCustomHistoryNames,
} from '../utils/customHistoryNameRegistry';
import {
  Award,
  BookOpen,
  Crown,
  Flag,
  Globe,
  Layers,
  Shield,
  Shirt,
  Trophy,
  Users,
} from 'lucide-react';
import {
  hasOwnClubSeasonRecord,
  FUTURES_NORTH_TEAMS,
  FUTURES_SOUTH_TEAMS,
  FUTURES_TEAMS_META,
  KBO_TEAMS,
  normalizeChampionHistory,
  getActiveTeamIds,
  isExpansionCareer,
} from '../data/kboTeams';
import {
  buildRealisticRetirementAchievement,
  computeSangmuScreening,
  enlistPlayerToActiveDuty,
  getScheduledNationalTournamentsForSeason,
  INITIAL_2026_KBO_RULES,
  isPlayerOnNationalTeamDuty,
  mergeOfficialAllTimeRecords,
  retirePlayerUniformNumber,
  runNationalTeamTournament,
  toggleSangmuApplication,
  getSangmuNextRoundInfo,
} from '../engine/franchiseSystems';
import {
  evaluateRetiredNumberReview,
  RETIRED_NUMBER_MIN_CAREER_WAR,
  RETIRED_NUMBER_MIN_CLUB_TENURE,
} from '../engine/franchiseStarEngine';
import { getClubTitleCount } from '../engine/leagueLifeEngine';
import { getNationalityDisplay } from '../data/playerMetadata';
import { formatIP } from '../engine/stats';
import {
  evaluateUlsanTransferEligibility,
  getUlsanTransferWindowStatus,
  transferPlayerFromUlsanWhales,
} from '../engine/specialFuturesEngine';
import { getUlsanWhalesDivisionRank, getUlsanWhalesLeaders } from '../engine/ulsanWhalesSeasonEngine';
import { canPlayerEnlistMilitary, isMilitaryServing, isSangmuServing } from '../engine/militaryEngine';
import { CareerSave, FuturesTeamId, Position, TeamId } from '../types/kbo';
import { ClubUniformCard } from './ClubUniformCard';
import { NationalityBadge } from './CountryFlag';
import { KoreanSeriesTrophyLogo } from './KoreanSeriesTrophyLogo';
import {
  FranchiseStarIcon,
  isFranchiseStarPlayer,
  PlayerCompactTag,
  PlayerForeignFlag,
} from './PlayerStatusCompact';
import { computeFaQualification } from '../engine/deepFranchise';
import {
  formatFoggedRatingRange,
  getFoggedRatingBounds,
  getScoutedRatingDisplay,
  getScoutedSortValues,
} from '../engine/scoutingFogEngine';
import { AllStarGamePanel } from './AllStarGamePanel';
import { ClubTrophyHallShowcase } from './ClubTrophyHallShowcase';
import { RetiredNumberIcon } from './RetiredNumberIcon';
import { RetiredNumberCinematic } from './RetiredNumberCinematic';
import {
  buildRetiredNumberCeremonyData,
  markRetiredCeremonyPlayed,
  RetiredNumberCeremonyData,
} from '../engine/retiredNumberCeremonyData';
import { FuturesTeamLogo, TeamLogo } from './TeamLogo';
import { UlsanPlayerPortrait } from './UlsanPlayerPortrait';

interface LeagueHubViewProps {
  career: CareerSave;
  section?: 'operations' | 'futures' | 'military' | 'national' | 'history';
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onSelectPlayer?: (playerId: string) => void;
}

type HubTab = 'futures' | 'sangmu' | 'ulsan' | 'national' | 'allstar' | 'history';

export const LeagueHubView: React.FC<LeagueHubViewProps> = ({
  career,
  section = 'operations',
  fogOfWarScouting = false,
  onUpdateCareer,
  onNotify,
  onSelectPlayer,
}) => {
  const defaultTabForSection: HubTab =
    section === 'history'
      ? 'history'
      : section === 'military'
        ? 'sangmu'
        : section === 'national'
          ? 'national'
          : 'futures';
  const [hubTab, setHubTab] = useState<HubTab>(defaultTabForSection);
  const effectiveTab: HubTab =
    section === 'history'
      ? 'history'
      : section === 'military'
        ? 'sangmu'
        : section === 'national'
          ? 'national'
          : section === 'futures'
            ? hubTab === 'futures' || hubTab === 'ulsan' || hubTab === 'allstar'
              ? hubTab
              : 'futures'
            : hubTab === 'history'
              ? 'futures'
              : hubTab;
  const [selectedRetirePlayerId, setSelectedRetirePlayerId] = useState<string>('');
  const [retireName, setRetireName] = useState('');
  const [pendingRetireApproval, setPendingRetireApproval] = useState<{
    data: RetiredNumberCeremonyData;
    nextCareer: CareerSave;
    backupSnapshot: CareerSave;
    uniformNumber: number;
    playerName: string;
  } | null>(null);
  const [retireNum, setRetireNum] = useState('99');
  const [retirePos, setRetirePos] = useState<Position>('1B');
  const [retireNote, setRetireNote] = useState('');
  const [ulsanSort, setUlsanSort] = useState<'OVR' | 'POT' | 'AGE'>('OVR');
  const [ulsanPosition, setUlsanPosition] = useState<'ALL' | '투수' | '포수' | '내야' | '외야'>('ALL');
  const [ulsanFilter, setUlsanFilter] = useState<'ALL' | 'FOREIGN' | 'DRAFTED' | 'UNDRAFTED'>('ALL');
  const [sangmuScope, setSangmuScope] = useState<'ALL' | 'MINE'>('ALL');
  const [futuresLbRole, setFuturesLbRole] = useState<'타자' | '투수'>('타자');
  const [futuresLbDiv, setFuturesLbDiv] = useState<'ALL' | '북부' | '남부' | 'MINE'>('ALL');
  const [futuresBatSort, setFuturesBatSort] = useState<'AVG' | 'HR' | 'OPS' | 'RBI' | 'SB'>('OPS');
  const [futuresPitSort, setFuturesPitSort] = useState<'ERA' | 'W' | 'SO' | 'IP' | 'SVH'>('ERA');
  const [historySubTab, setHistorySubTab] = useState<'overview' | 'uniforms' | 'rookies'>('overview');
  const rookieSeasons = useMemo(() => {
    const keys = Object.keys(career.rookieBonusRankingsBySeason ?? {})
      .map(Number)
      .filter((n) => !Number.isNaN(n))
      .sort((a, b) => b - a);
    return keys.length > 0 ? keys : [career.season];
  }, [career.rookieBonusRankingsBySeason, career.season]);
  const [selectedRookieSeason, setSelectedRookieSeason] = useState<number>(rookieSeasons[0]);
  const latestRookieSeason = rookieSeasons[0];
  useEffect(() => {
    setSelectedRookieSeason(latestRookieSeason);
  }, [latestRookieSeason]);
  const activeRookieList =
    career.rookieBonusRankingsBySeason?.[selectedRookieSeason] ??
    career.rookieBonusRankingsBySeason?.[rookieSeasons[0]] ??
    [];
  const rewardsLog = career.championshipRewardsLog ?? [];

  const myTeam = career.playerTeamId;
  const myPlayers = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) =>
          p.teamId === myTeam &&
          p.rosterTier !== '제외후보' &&
          p.rosterTier !== 'FA'
      ),
    [career.players, myTeam]
  );

  const futuresTeamLabel = (ftid: string): string =>
    ftid === '신생'
      ? `${career.expansion?.profile?.name ?? KBO_TEAMS['신생']?.name ?? '신생 구단'} 2군`
      : FUTURES_TEAMS_META[ftid as FuturesTeamId]?.officialName ?? ftid;

  const buildFuturesDivisionRows = (ids: FuturesTeamId[]) => {
    const map = career.futuresStandings;
    return ids
      .map((tid) => {
        const meta = FUTURES_TEAMS_META[tid];
        const row = map?.[tid] ?? {
          teamId: tid,
          division: meta.division,
          officialName: meta.officialName,
          homeCity: meta.homeCity,
          games: 0,
          wins: 0,
          losses: 0,
          draws: 0,
        };
        const denom = row.wins + row.losses;
        return {
          ...row,
          officialName:
            tid === '신생' ? `${career.expansion?.profile?.name ?? KBO_TEAMS['신생']?.name ?? '신생 구단'} 2군` : meta.officialName,
          homeCity: meta.homeCity,
          division: meta.division,
          badgeColor: meta.badgeColor,
          pct: denom > 0 ? row.wins / denom : 0,
        };
      })
      .sort((a, b) => b.pct - a.pct || b.wins - a.wins);
  };

  const futuresNorthSorted = useMemo(
    () => buildFuturesDivisionRows(FUTURES_NORTH_TEAMS),
    [career.futuresStandings]
  );
  const futuresSouthIds: FuturesTeamId[] = isExpansionCareer(career)
    ? [...FUTURES_SOUTH_TEAMS, '신생']
    : [...FUTURES_SOUTH_TEAMS];
  const futuresSouthSorted = useMemo(
    () => buildFuturesDivisionRows(futuresSouthIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [career.futuresStandings, futuresSouthIds.length]
  );

  const upcomingNationalSchedule = useMemo(
    () => [
      ...getScheduledNationalTournamentsForSeason(career.season, career.totalRegularGames || 144),
      ...getScheduledNationalTournamentsForSeason(career.season + 1, career.totalRegularGames || 144),
      ...getScheduledNationalTournamentsForSeason(career.season + 2, career.totalRegularGames || 144),
    ],
    [career.season]
  );

  const championHistoryAll = useMemo(
    () => normalizeChampionHistory(career.championHistory),
    [career.championHistory]
  );

  const championshipTally = useMemo(() => {
    const counts = new Map<TeamId, { teamId: TeamId; titles: number; seasons: number[] }>();
    for (const c of championHistoryAll) {
      const cur = counts.get(c.championTeamId) ?? {
        teamId: c.championTeamId,
        titles: 0,
        seasons: [],
      };
      cur.titles += 1;
      cur.seasons.push(c.season);
      counts.set(c.championTeamId, cur);
    }
    return [...counts.values()].sort((a, b) => b.titles - a.titles);
  }, [championHistoryAll]);

  const myFuturesPlayers = useMemo(
    () =>
      myPlayers
        .filter((p) => p.rosterTier === '2군' || p.rosterTier === '육성')
        .sort((a, b) => b.potential - a.potential),
    [myPlayers]
  );

  // 퓨처스리그 전체 구단(상무 포함) 타격/투구 TOP 15 리더보드 집계
  const futuresLeaderboardRows = useMemo(() => {
    const northSet = new Set<string>(FUTURES_NORTH_TEAMS);
    const southSet = new Set<string>(isExpansionCareer(career) ? [...FUTURES_SOUTH_TEAMS, '신생'] : FUTURES_SOUTH_TEAMS);
    const allPool = Object.values(career.players).filter(
      (p) =>
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보' &&
        p.futuresStats &&
        p.futuresStats.G > 0
    );

    const resolveFuturesTeamId = (p: typeof allPool[number]): FuturesTeamId => {
      if (isMilitaryServing(p.militaryStatus) && p.militaryServiceBranch !== '현역') return '상무';
      return p.teamId as FuturesTeamId;
    };

    const filtered = allPool.filter((p) => {
      if (p.role !== futuresLbRole) return false;
      const ftid = resolveFuturesTeamId(p);
      if (futuresLbDiv === '북부') return northSet.has(ftid);
      if (futuresLbDiv === '남부') return southSet.has(ftid);
      if (futuresLbDiv === 'MINE') return p.teamId === myTeam;
      return true;
    });

    if (futuresLbRole === '타자') {
      const minAb = Math.min(35, Math.max(8, Math.floor(career.gamesPlayed * 0.45)));
      return filtered
        .map((p) => {
          const fs = p.futuresStats!;
          const ab = fs.AB ?? 0;
          const h = fs.H ?? 0;
          const hr = fs.HR ?? 0;
          const b2 = fs.B2 ?? 0;
          const b3 = fs.B3 ?? 0;
          const bb = fs.BB ?? Math.round(ab * 0.09);
          const pa = fs.PA ?? ab + bb;
          const avg = ab > 0 ? h / ab : 0;
          const obp = pa > 0 ? (h + bb) / pa : avg;
          const singles = Math.max(0, h - b2 - b3 - hr);
          const tb = singles + b2 * 2 + b3 * 3 + hr * 4;
          const slg = ab > 0 ? tb / ab : 0;
          const ops = obp + slg;
          return {
            player: p,
            ftid: resolveFuturesTeamId(p),
            g: fs.G,
            ab,
            pa,
            h,
            hr,
            rbi: fs.RBI ?? 0,
            sb: fs.SB ?? 0,
            avg,
            ops,
            qual: ab >= minAb,
          };
        })
        .filter((r) => (futuresBatSort === 'AVG' || futuresBatSort === 'OPS' ? r.qual : r.ab >= 4))
        .sort((a, b) => {
          if (futuresBatSort === 'AVG') return b.avg - a.avg || b.h - a.h;
          if (futuresBatSort === 'HR') return b.hr - a.hr || b.ops - a.ops;
          if (futuresBatSort === 'RBI') return b.rbi - a.rbi || b.ops - a.ops;
          if (futuresBatSort === 'SB') return b.sb - a.sb || b.avg - a.avg;
          return b.ops - a.ops || b.hr - a.hr;
        })
        .slice(0, 15);
    }

    const minOuts = Math.min(45, Math.max(9, Math.floor(career.gamesPlayed * 0.55)));
    return filtered
      .map((p) => {
        const fs = p.futuresStats!;
        const outs = fs.outs ?? 0;
        const era = outs > 0 ? (fs.ER * 27) / outs : 99;
        const sv = fs.SV ?? 0;
        const hld = fs.HLD ?? 0;
        return {
          player: p,
          ftid: resolveFuturesTeamId(p),
          g: fs.G,
          outs,
          w: fs.W ?? 0,
          l: fs.L ?? 0,
          sv,
          hld,
          so: fs.SO ?? 0,
          era,
          qual: outs >= minOuts,
        };
      })
      .filter((r) => (futuresPitSort === 'ERA' ? r.qual : r.outs >= 3))
      .sort((a, b) => {
        if (futuresPitSort === 'ERA') return a.era - b.era || b.outs - a.outs;
        if (futuresPitSort === 'W') return b.w - a.w || a.era - b.era;
        if (futuresPitSort === 'SO') return b.so - a.so || a.era - b.era;
        if (futuresPitSort === 'SVH') return b.sv + b.hld - (a.sv + a.hld) || a.era - b.era;
        return b.outs - a.outs || a.era - b.era;
      })
      .slice(0, 15);
  }, [
    career.players,
    career.gamesPlayed,
    futuresLbRole,
    futuresLbDiv,
    futuresBatSort,
    futuresPitSort,
    myTeam,
  ]);

  const sangmuNextRound = getSangmuNextRoundInfo(career);
  const sangmuEligible = useMemo(
    () =>
      myPlayers
        .filter((p) => canPlayerEnlistMilitary(p, { allowPlanned: true, maxAge: 27 }))
        .sort((a, b) => b.potential - a.potential),
    [myPlayers]
  );

  const sangmuServing = useMemo(
    () => myPlayers.filter((p) => isMilitaryServing(p.militaryStatus)),
    [myPlayers]
  );

  const allSangmuServing = useMemo(
    () =>
      Object.values(career.players)
        .filter((p) => isMilitaryServing(p.militaryStatus))
        .sort(
          (a, b) =>
            (a.teamId === myTeam ? -1 : b.teamId === myTeam ? 1 : 0) ||
            (a.militaryReturnSeason ?? 9999) - (b.militaryReturnSeason ?? 9999) ||
            (a.militaryReturnRound ?? 0) - (b.militaryReturnRound ?? 0) ||
            getScoutedSortValues(career, b, fogOfWarScouting).ovr -
              getScoutedSortValues(career, a, fogOfWarScouting).ovr
        ),
    [career, myTeam, fogOfWarScouting]
  );

  const allSangmuOnlyCount = useMemo(
    () => allSangmuServing.filter((p) => p.militaryServiceBranch !== '현역').length,
    [allSangmuServing]
  );
  const allActiveDutyCount = useMemo(
    () => allSangmuServing.filter((p) => p.militaryServiceBranch === '현역').length,
    [allSangmuServing]
  );
  const mySangmuOnlyCount = useMemo(
    () => sangmuServing.filter((p) => p.militaryServiceBranch !== '현역').length,
    [sangmuServing]
  );
  const myActiveDutyCount = useMemo(
    () => sangmuServing.filter((p) => p.militaryServiceBranch === '현역').length,
    [sangmuServing]
  );

  const ulsanWindowStatus = useMemo(() => getUlsanTransferWindowStatus(career), [career]);
  const ulsanActiveRoster = useMemo(
    () => (career.ulsanWhales?.roster ?? []).filter((p) => !p.transferredToTeamId),
    [career.ulsanWhales]
  );
  const ulsanForeignCount = useMemo(
    () => ulsanActiveRoster.filter((p) => p.isForeign).length,
    [ulsanActiveRoster]
  );
  const ulsanLeaders = useMemo(() => getUlsanWhalesLeaders(career), [career]);
  const ulsanRank = useMemo(() => getUlsanWhalesDivisionRank(career), [career.futuresStandings]);
  const ulsanFilteredRoster = useMemo(() => {
    const matchesPosition = (pos: Position) =>
      ulsanPosition === 'ALL' ||
      (ulsanPosition === '투수'
        ? ['SP', 'RP', 'CL'].includes(pos)
        : ulsanPosition === '포수'
        ? pos === 'C'
        : ulsanPosition === '내야'
        ? ['1B', '2B', '3B', 'SS', 'DH'].includes(pos)
        : ['LF', 'CF', 'RF'].includes(pos));
    return ulsanActiveRoster
      .filter((p) => matchesPosition(p.position))
      .filter((p) => {
        if (ulsanFilter === 'FOREIGN') return p.isForeign;
        if (ulsanFilter === 'DRAFTED') return !p.isForeign && p.hasKboDraftHistory;
        if (ulsanFilter === 'UNDRAFTED') return !p.isForeign && !p.hasKboDraftHistory;
        return true;
      })
      .sort((a, b) => {
        if (ulsanSort === 'AGE' && a.age !== b.age) return a.age - b.age;
        const potFirst = ulsanSort === 'POT';
        if (!fogOfWarScouting) {
          return potFirst
            ? b.potential - a.potential || b.ability - a.ability
            : b.ability - a.ability || b.potential - a.potential;
        }
        const aOvr = getFoggedRatingBounds(`${career.careerId}:ulsan:${a.id}:ovr`, a.ability, 4).midpoint;
        const aPot = getFoggedRatingBounds(`${career.careerId}:ulsan:${a.id}:pot`, a.potential, 5).midpoint;
        const bOvr = getFoggedRatingBounds(`${career.careerId}:ulsan:${b.id}:ovr`, b.ability, 4).midpoint;
        const bPot = getFoggedRatingBounds(`${career.careerId}:ulsan:${b.id}:pot`, b.potential, 5).midpoint;
        return (
          (potFirst ? bPot - aPot || bOvr - aOvr : bOvr - aOvr || bPot - aPot) ||
          a.name.localeCompare(b.name, 'ko')
        );
      });
  }, [ulsanActiveRoster, ulsanFilter, ulsanPosition, ulsanSort, fogOfWarScouting, career.careerId]);

  const scheduledSeasonTournaments = useMemo(
    () => getScheduledNationalTournamentsForSeason(career.season, career.totalRegularGames || 144),
    [career.season]
  );
  const nextPendingTournament = useMemo(
    () =>
      scheduledSeasonTournaments.find(
        (s) => !(career.nationalTeamEvents ?? []).some((e) => e.id === `nt-${s.key}`)
      ) ?? null,
    [scheduledSeasonTournaments, career.nationalTeamEvents]
  );
  const nationalTournamentRunning = (career.nationalTeamEvents ?? []).some((e) => e.pending);
  const currentSeasonTournamentDone =
    scheduledSeasonTournaments.length === 0 || !nextPendingTournament;

  const handleEnlist = (playerId: string) => {
    const target = career.players[playerId];
    if (
      target &&
      typeof window !== 'undefined' &&
      !window.confirm(
        `${target.name} 선수를 현역으로 즉시 입대시킬까요?\n상무 심사 없이 현역 복무하며, 1년 6개월 동안 경기에 출전하지 못합니다. (되돌릴 수 없습니다)`
      )
    ) {
      return;
    }
    try {
      const { nextCareer, backupSnapshot } = enlistPlayerToActiveDuty(career, playerId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify('현역 입대가 확정되었습니다.', 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '현역 입대 실패', 'error');
    }
  };

  const handleToggleSangmuApply = (playerId: string) => {
    try {
      const { nextCareer, backupSnapshot, applied } = toggleSangmuApplication(career, playerId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(
        applied
          ? '차기 오프시즌 상무 정기 선발 지원 명단에 등록했습니다.'
          : '상무 정기 선발 사전 지원을 취소했습니다.',
        'success'
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '상무 사전 지원 처리 실패', 'error');
    }
  };

  const handleUlsanTransfer = (ulsanPlayerId: string) => {
    try {
      const { nextCareer, backupSnapshot, player, transferFeeBillion } =
        transferPlayerFromUlsanWhales(career, ulsanPlayerId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(
        `울산 웨일즈 ${player.name}(${player.position}) 양도 영입 완료! (이적료 ${transferFeeBillion.toFixed(2)}억 · 2군 합류)`,
        'success'
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '울산 웨일즈 이적 영입 실패', 'error');
    }
  };

  const handleNationalTeam = () => {
    try {
      const { nextCareer, backupSnapshot } = runNationalTeamTournament(career);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify('국가대표가 소집되었습니다. 결과는 대회가 끝나면 발표됩니다.', 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '국제대회 진행 실패', 'error');
    }
  };

  const retireCandidateEntries = useMemo(
    () =>
      myPlayers
        .filter((p) => p.uniformNumber !== undefined && p.uniformNumber <= 99)
        .map((p) => ({
          player: p,
          review: evaluateRetiredNumberReview(career, p),
        }))
        .sort(
          (a, b) =>
            (b.review.eligible ? 1 : 0) - (a.review.eligible ? 1 : 0) ||
            (b.review.careerWar ?? 0) - (a.review.careerWar ?? 0) ||
            (b.review.tenureSeasons ?? 0) - (a.review.tenureSeasons ?? 0)
        ),
    [myPlayers, career]
  );

  const handleSelectRetireCandidate = (playerId: string) => {
    setSelectedRetirePlayerId(playerId);
    const p = career.players[playerId];
    if (!p) return;
    setRetireName(p.name);
    setRetireNum(String(p.uniformNumber ?? 99));
    setRetirePos(p.position);
    setRetireNote(buildRealisticRetirementAchievement(p, career));
  };

  const handleRetireNumber = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsedNum = Number(retireNum);
      const cleanName = retireName.trim();
      const { nextCareer, backupSnapshot } = retirePlayerUniformNumber(
        career,
        cleanName,
        retirePos,
        parsedNum,
        retireNote,
        selectedRetirePlayerId || undefined,
        true
      );
      const ceremonyData = buildRetiredNumberCeremonyData(career, {
        teamId: career.playerTeamId,
        uniformNumber: parsedNum,
        playerName: cleanName,
        position: retirePos,
        retiredSeason: career.season,
        careerSummary: retireNote.trim() || undefined,
        playerId: selectedRetirePlayerId || undefined,
      });
      setPendingRetireApproval({
        data: ceremonyData,
        nextCareer,
        backupSnapshot,
        uniformNumber: parsedNum,
        playerName: cleanName,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '영구결번 지정 실패', 'error');
    }
  };

  const historyNamesVer = useSyncExternalStore(
    subscribeCustomHistoryNames,
    getCustomHistoryNamesVersion,
    getCustomHistoryNamesVersion
  );
  const clubRecords = useMemo(
    () => mergeOfficialAllTimeRecords(career.leagueHistory?.clubRecords),
    [career.leagueHistory?.clubRecords, historyNamesVer]
  );
  const activeRules =
    career.activeKboRules && career.activeKboRules.length > 0
      ? career.activeKboRules
      : INITIAL_2026_KBO_RULES;
  const ruleHistory = career.ruleChangeHistory ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {section === 'history' ? (
              <BookOpen className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            ) : section === 'military' ? (
              <Shield className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            ) : section === 'national' ? (
              <Flag className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            ) : (
              <Layers className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            )}
            {section === 'history'
              ? '역사 · 트로피 · 규정 · 유니폼'
              : section === 'military'
                ? '병역 · 상무 피닉스 관리'
                : section === 'national'
                  ? '국가대표 차출 · 국제대회'
                  : section === 'futures'
                    ? '퓨처스리그 · 울산 웨일즈 · 올스타전'
                    : '퓨처스리그 · 상무 병역 · 국가대표'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {section === 'history'
              ? '역대 한국시리즈 우승 기록, 구단 트로피 진열장, KBO 레전드 통산 기록, 영구결번 지정, 구단 유니폼 및 시즌별 KBO 규정을 확인합니다.'
              : section === 'military'
                ? '상무 피닉스(1년 6개월) 입대 신청·복무 현황·전역 일정을 관리합니다.'
                : section === 'national'
                  ? 'WBC · 프리미어12 · 아시안게임 등 국제대회 국가대표 차출 및 병역 특례를 운영합니다.'
                  : section === 'futures'
                    ? '2군 퓨처스 북부·남부 순위, 퓨처스 개인 기록, 울산 웨일즈 영입 및 KBO 올스타전을 관리합니다.'
                    : '2군 퓨처스 북부·남부 순위, 상무 피닉스(1년 6개월) 병역 관리 및 국제대회 국가대표 차출(병역 특례)을 운영합니다.'}
          </p>
        </div>

        {(section === 'operations' || section === 'futures') && (
          <div className="flex flex-wrap gap-1.5">
            {(section === 'futures'
              ? [
                  { id: 'futures' as const, label: '2군 퓨처스리그' },
                  { id: 'ulsan' as const, label: `울산 웨일즈 (${ulsanActiveRoster.length})` },
                  {
                    id: 'allstar' as const,
                    label: `KBO 올스타전${(career.allStarHistory ?? []).some((a) => a.season === career.season) ? ' ★' : ''}`,
                  },
                ]
              : [
                  { id: 'futures' as const, label: '2군 퓨처스리그' },
                  {
                    id: 'sangmu' as const,
                    label: `상무 · 병역 (${allSangmuOnlyCount}${allActiveDutyCount > 0 ? `+${allActiveDutyCount}` : ''})`,
                  },
                  { id: 'ulsan' as const, label: `울산 웨일즈 (${ulsanActiveRoster.length})` },
                  { id: 'national' as const, label: '국가대표 차출' },
                  {
                    id: 'allstar' as const,
                    label: `KBO 올스타전${(career.allStarHistory ?? []).some((a) => a.season === career.season) ? ' ★' : ''}`,
                  },
                ]
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setHubTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                  effectiveTab === t.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 1. FUTURES LEAGUE (North 6 + South 6 = 12 Teams) */}
      {effectiveTab === 'futures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-4">
            {(
              [
                { title: '북부리그 (6개 구단 · 상무 피닉스 포함)', rows: futuresNorthSorted, accent: 'text-blue-600 dark:text-blue-400' },
                { title: `남부리그 (${futuresSouthSorted.length}개 구단 · 울산 웨일즈${futuresSouthSorted.length > 6 ? '·창단 구단' : ''} 포함)`, rows: futuresSouthSorted, accent: 'text-emerald-600 dark:text-emerald-400' },
              ] as const
            ).map((div) => (
              <div
                key={div.title}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className={`text-xs font-extrabold ${div.accent}`}>
                    {career.season} 퓨처스 {div.title}
                  </h3>
                  <span className="text-[11px] text-slate-500">정규 3연전 동시 진행</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 px-2.5 text-left">순위</th>
                        <th className="py-1.5 px-2 text-left">구단 (연고지)</th>
                        <th className="py-1.5 px-1.5 text-right">G</th>
                        <th className="py-1.5 px-1.5 text-right">승</th>
                        <th className="py-1.5 px-1.5 text-right">패</th>
                        <th className="py-1.5 px-1.5 text-right">무</th>
                        <th className="py-1.5 px-2.5 text-right">승률</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {div.rows.map((row, idx) => (
                        <tr
                          key={row.teamId}
                          className={row.teamId === myTeam ? 'bg-orange-50/70 dark:bg-orange-950/25 font-bold' : ''}
                        >
                          <td className="py-1.5 px-2.5 font-mono-stats font-bold">{idx + 1}</td>
                          <td className="py-1.5 px-2 font-semibold">
                            <div className="flex items-center gap-2">
                              <FuturesTeamLogo teamId={row.teamId} size="xs" />
                              <span className="truncate">
                                {row.officialName}
                                <span className="text-[10px] font-normal text-slate-400 ml-1">
                                  ({row.homeCity})
                                </span>
                              </span>
                            </div>
                          </td>
                            <td className="py-1.5 px-1.5 text-right font-mono-stats">{row.games}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-stats">{row.wins}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-stats">{row.losses}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-stats">{row.draws}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-stats font-semibold">
                              {row.pct.toFixed(3).replace(/^0/, '')}
                            </td>
                          </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {KBO_TEAMS[myTeam].shortName} 2군 육성·재활 선수 퓨처스 성적 ({myFuturesPlayers.length}명)
              </h3>
              <span className="text-[11px] text-slate-500">유망주 실전 성장 · 부진 선수 재조정</span>
            </div>
            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left">선수</th>
                    <th className="py-2 px-2 text-left">포지션</th>
                    <th className="py-2 px-2 text-right">나이</th>
                    <th className="py-2 px-2 text-right">능력/잠재</th>
                    <th className="py-2 px-2 text-right">폼</th>
                    <th className="py-2 px-3 text-left">퓨처스 누적 성적 · 상태</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {myFuturesPlayers.map((p) => {
                    const fs = p.futuresStats;
                    const statText =
                      !fs || fs.G === 0
                        ? '출전 대기'
                        : p.role === '타자'
                        ? `${fs.G}G 타율 ${(fs.AB > 0 ? fs.H / fs.AB : 0).toFixed(3).replace(/^0/, '')} (${fs.H}/${fs.AB}) ${fs.HR}HR ${fs.RBI}RBI`
                        : `${fs.G}G ${fs.W}승${fs.L}패 ${formatIP(fs.outs)}이닝 ERA ${
                            fs.outs > 0 ? ((fs.ER * 27) / fs.outs).toFixed(2) : '0.00'
                          } ${fs.SO}K`;
                    return (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            {p.uniformNumber !== undefined && (
                              <span className="font-mono-stats text-[11px] text-slate-400">
                                #{p.uniformNumber}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectPlayer?.(p.id)}
                              className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left"
                            >
                              {p.name}
                            </button>
                            <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                            <PlayerForeignFlag player={p} />
                            <PlayerCompactTag career={career} player={p} />
                          </div>
                        </td>
                        <td className="py-2 px-2 text-slate-600 dark:text-slate-400">{p.position}</td>
                        <td className="py-2 px-2 text-right font-mono-stats">{p.age}</td>
                        <td className="py-2 px-2 text-right font-mono-stats font-semibold">
                          {p.ability}/{p.potential}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-stats">
                          {p.form > 0 ? `+${p.form}` : p.form}
                        </td>
                        <td className="py-2 px-3 font-mono-stats text-slate-700 dark:text-slate-300">
                          {statText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 퓨처스리그 전체 12구단 타격 · 투구 TOP 15 리더보드 */}
          <div className="lg:col-span-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-orange-500" />
                  <span>{career.season} 퓨처스리그 타격 · 투구 TOP 15 리더보드</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  북부·남부 12개 구단(상무·울산 포함) 2군 실전 성적 순위 — 타 구단 숨은 유망주 발굴 및 콜업 지표
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {(['타자', '투수'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setFuturesLbRole(r)}
                      className={`px-2.5 py-1 font-bold cursor-pointer ${
                        futuresLbRole === r
                          ? 'bg-orange-600 text-white'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {r} TOP 15
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {(
                    [
                      ['ALL', '전체 12구단'],
                      ['북부', '북부'],
                      ['남부', '남부'],
                      ['MINE', '우리 구단'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFuturesLbDiv(id)}
                      className={`px-2 py-1 font-semibold cursor-pointer ${
                        futuresLbDiv === id
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {futuresLbRole === '타자' ? (
                  <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                    {(['OPS', 'AVG', 'HR', 'RBI', 'SB'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFuturesBatSort(k)}
                        className={`px-2 py-1 font-mono-stats font-bold cursor-pointer ${
                          futuresBatSort === k
                            ? 'bg-sky-600 text-white'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                    {(
                      [
                        ['ERA', 'ERA'],
                        ['W', '다승'],
                        ['SO', '탈삼진'],
                        ['IP', '이닝'],
                        ['SVH', 'SV+HLD'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setFuturesPitSort(k)}
                        className={`px-2 py-1 font-bold cursor-pointer ${
                          futuresPitSort === k
                            ? 'bg-sky-600 text-white'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              {futuresLeaderboardRows.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  시즌 경기가 진행되면 퓨처스리그(2군) 타격·투구 TOP 15 리더보드가 자동으로 집계됩니다.
                </div>
              ) : futuresLbRole === '타자' ? (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3 text-left w-10">순위</th>
                      <th className="py-2 px-2 text-left">선수</th>
                      <th className="py-2 px-2 text-left">소속 (2군)</th>
                      <th className="py-2 px-2 text-center">포지션</th>
                      <th className="py-2 px-2 text-right">OVR/POT</th>
                      <th className="py-2 px-2 text-right">G</th>
                      <th className="py-2 px-2 text-right">타율</th>
                      <th className="py-2 px-2 text-right">OPS</th>
                      <th className="py-2 px-2 text-right">HR</th>
                      <th className="py-2 px-2 text-right">RBI</th>
                      <th className="py-2 px-3 text-right">SB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(futuresLeaderboardRows as Array<{
                      player: typeof myFuturesPlayers[number];
                      ftid: FuturesTeamId;
                      g: number;
                      ab: number;
                      hr: number;
                      rbi: number;
                      sb: number;
                      avg: number;
                      ops: number;
                    }>).map((row, idx) => {
                      const isMine = row.player.teamId === myTeam;
                      const isHotCallup =
                        isMine &&
                        row.ops >= 0.88 &&
                        row.player.rosterTier === '2군' &&
                        !row.player.overseasTrainingLocation;
                      return (
                        <tr
                          key={row.player.id}
                          className={isMine ? 'bg-orange-500/[0.06]' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                        >
                          <td className="py-2 px-3 font-mono-stats font-bold text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(row.player.id)}
                                className="hover:text-orange-600 hover:underline cursor-pointer"
                              >
                                {row.player.name}
                              </button>
                              <span className="text-[10px] text-slate-400 font-normal">({row.player.age}세)</span>
                              {isHotCallup && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                  🔥 콜업 추천
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                              <FuturesTeamLogo teamId={row.ftid} size="xs" />
                              <span>{futuresTeamLabel(row.ftid)}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono-stats">{row.player.position}</td>
                          <td className="py-2 px-2 text-right font-mono-stats text-orange-600 dark:text-orange-400 font-bold">
                            {(() => {
                              const sv = getScoutedRatingDisplay(career, row.player, fogOfWarScouting);
                              return (
                                <span className={sv.isFogged ? 'text-amber-600 dark:text-amber-400' : ''}>
                                  {sv.ovrText}/{sv.potText}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats">{row.g}</td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresBatSort === 'AVG' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.avg.toFixed(3).replace(/^0/, '')}
                          </td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresBatSort === 'OPS' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.ops.toFixed(3)}
                          </td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresBatSort === 'HR' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.hr}
                          </td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresBatSort === 'RBI' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.rbi}
                          </td>
                          <td className={`py-2 px-3 text-right font-mono-stats ${futuresBatSort === 'SB' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.sb}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3 text-left w-10">순위</th>
                      <th className="py-2 px-2 text-left">선수</th>
                      <th className="py-2 px-2 text-left">소속 (2군)</th>
                      <th className="py-2 px-2 text-center">포지션</th>
                      <th className="py-2 px-2 text-right">OVR/POT</th>
                      <th className="py-2 px-2 text-right">G</th>
                      <th className="py-2 px-2 text-right">이닝</th>
                      <th className="py-2 px-2 text-right">ERA</th>
                      <th className="py-2 px-2 text-right">승-패</th>
                      <th className="py-2 px-2 text-right">SV/HLD</th>
                      <th className="py-2 px-3 text-right">탈삼진</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(futuresLeaderboardRows as Array<{
                      player: typeof myFuturesPlayers[number];
                      ftid: FuturesTeamId;
                      g: number;
                      outs: number;
                      w: number;
                      l: number;
                      sv: number;
                      hld: number;
                      so: number;
                      era: number;
                    }>).map((row, idx) => {
                      const isMine = row.player.teamId === myTeam;
                      const isHotCallup =
                        isMine &&
                        row.era <= 2.6 &&
                        row.outs >= 24 &&
                        row.player.rosterTier === '2군' &&
                        !row.player.overseasTrainingLocation;
                      return (
                        <tr
                          key={row.player.id}
                          className={isMine ? 'bg-orange-500/[0.06]' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                        >
                          <td className="py-2 px-3 font-mono-stats font-bold text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(row.player.id)}
                                className="hover:text-orange-600 hover:underline cursor-pointer"
                              >
                                {row.player.name}
                              </button>
                              <span className="text-[10px] text-slate-400 font-normal">({row.player.age}세)</span>
                              {isHotCallup && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                  🔥 콜업 추천
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                              <FuturesTeamLogo teamId={row.ftid} size="xs" />
                              <span>{futuresTeamLabel(row.ftid)}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono-stats">{row.player.position}</td>
                          <td className="py-2 px-2 text-right font-mono-stats text-orange-600 dark:text-orange-400 font-bold">
                            {(() => {
                              const sv = getScoutedRatingDisplay(career, row.player, fogOfWarScouting);
                              return (
                                <span className={sv.isFogged ? 'text-amber-600 dark:text-amber-400' : ''}>
                                  {sv.ovrText}/{sv.potText}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats">{row.g}</td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresPitSort === 'IP' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {formatIP(row.outs)}
                          </td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresPitSort === 'ERA' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.era.toFixed(2)}
                          </td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresPitSort === 'W' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.w}-{row.l}
                          </td>
                          <td className={`py-2 px-2 text-right font-mono-stats ${futuresPitSort === 'SVH' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.sv}/{row.hld}
                          </td>
                          <td className={`py-2 px-3 text-right font-mono-stats ${futuresPitSort === 'SO' ? 'font-extrabold text-sky-600 dark:text-sky-400' : ''}`}>
                            {row.so}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. SANGMU MILITARY SERVICE (1년 6개월 · 216G · 현실 전체 선수단 + 원소속팀 복귀) */}
      {effectiveTab === 'sangmu' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FuturesTeamLogo teamId="상무" size="md" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-amber-500" />
                    상무 피닉스 야구단 (국군체육부대 · 북부리그)
                  </div>
                  <div className="text-[11px] font-normal text-slate-500">
                    상무 피닉스 {allSangmuOnlyCount}명{allActiveDutyCount > 0 ? ` · 현역 복무 ${allActiveDutyCount}명` : ''} · 우리 구단{' '}
                    {mySangmuOnlyCount}명{myActiveDutyCount > 0 ? ` (현역 ${myActiveDutyCount}명)` : ''} · 복무 종료 시 원소속팀 자동 복귀
                  </div>
                </div>
              </h3>
              <div className="flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px]">
                <button
                  type="button"
                  onClick={() => setSangmuScope('ALL')}
                  className={`px-2.5 py-1 font-bold ${
                    sangmuScope === 'ALL'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  전체 복무 (상무 {allSangmuOnlyCount}{allActiveDutyCount > 0 ? ` · 현역 ${allActiveDutyCount}` : ''})
                </button>
                <button
                  type="button"
                  onClick={() => setSangmuScope('MINE')}
                  className={`px-2.5 py-1 font-bold ${
                    sangmuScope === 'MINE'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  우리 구단 ({sangmuServing.length})
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              매년 2회 정기 선발(1차: 시즌 종료 후 → 3월 입대 · 2차: 시즌 초 → 5월 입대)을 통해 10~11개 구단에서 연간 약 16~19명이 <strong>상무 피닉스</strong>에 입대하여 <strong>1년 6개월(216경기)</strong> 동안 퓨처스 실전을 소화한 뒤 전역 시 원소속팀으로 자동 복귀(능력치 +2~+4 성장)합니다. 국제대회 병역특례나 상무 입대 없이 <strong>만 28세</strong>에 도달한 미필 선수는 <strong>강제 현역 입대</strong>(실전 공백) 처리됩니다.
            </p>

            {career.lastSangmuSelectionReport && (
              <div className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 text-[11px] space-y-1">
                <div className="font-bold text-blue-800 dark:text-blue-300">
                  {career.lastSangmuSelectionReport.round ? `${career.lastSangmuSelectionReport.date.slice(0, 4)}년 ${career.lastSangmuSelectionReport.round}차` : `${career.lastSangmuSelectionReport.season}시즌`} 상무 선발 결과: 총{' '}
                  {career.lastSangmuSelectionReport.selected.length}명 합격
                  {career.lastSangmuSelectionReport.forcedActiveDuty.length > 0 &&
                    ` · 만 28세 강제 현역 입대 ${career.lastSangmuSelectionReport.forcedActiveDuty.length}명`}
                </div>
                {career.lastSangmuSelectionReport.selected.length > 0 && (
                  <div className="text-slate-600 dark:text-slate-300 truncate">
                    합격자:{' '}
                    {career.lastSangmuSelectionReport.selected
                      .slice(0, 8)
                      .map((s) => `${KBO_TEAMS[s.teamId].shortName} ${s.name}`)
                      .join(', ')}
                    {career.lastSangmuSelectionReport.selected.length > 8
                      ? ` 외 ${career.lastSangmuSelectionReport.selected.length - 8}명`
                      : ''}
                  </div>
                )}
                {career.lastSangmuSelectionReport.stages && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {career.lastSangmuSelectionReport.stages.map((s, i) => (
                      <span key={s.key} className="flex items-center gap-1">
                        {i > 0 && <span className="text-slate-400">→</span>}
                        <span className="px-1.5 py-px rounded bg-white/70 dark:bg-slate-900/60 border border-blue-200 dark:border-blue-900/60 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {s.label} <span className="font-mono-stats text-slate-500">{s.date.slice(5)}</span>
                        </span>
                      </span>
                    ))}
                  </div>
                )}
                {typeof career.lastSangmuSelectionReport.documentPassCount === 'number' && (
                  <div className="text-slate-600 dark:text-slate-300">
                    전 구단 지원 {career.lastSangmuSelectionReport.applicants?.length ?? 0}명 → 1차 서류 합격{' '}
                    {career.lastSangmuSelectionReport.documentPassCount}명 → 최종 합격{' '}
                    {career.lastSangmuSelectionReport.applicants?.filter((a) => a.result === '최종 합격').length ?? 0}명
                  </div>
                )}
                {(career.lastSangmuSelectionReport.applicants ?? []).filter((a) => a.teamId === myTeam).length > 0 && (
                  <div className="space-y-0.5 pt-0.5">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">우리 구단 지원자 심사 결과</div>
                    {(career.lastSangmuSelectionReport.applicants ?? [])
                      .filter((a) => a.teamId === myTeam)
                      .map((a) => (
                        <div key={a.playerId} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <span
                            className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                              a.result === '최종 합격'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {a.result}
                          </span>
                          <span className="font-semibold shrink-0">{a.name}</span>
                          <span className="truncate" title={a.summary}>
                            {a.position} · {a.age}세 · 심사 {a.score.toFixed(1)}점 ({a.summary}){a.reason ? ` · ${a.reason}` : ''}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {(sangmuScope === 'ALL' ? allSangmuServing : sangmuServing).length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded">
                해당 조건으로 상무에서 복무 중인 선수가 없습니다.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[460px] overflow-y-auto pr-1">
                {(sangmuScope === 'ALL' ? allSangmuServing : sangmuServing).map((p) => {
                  const fs = p.futuresStats;
                  const isActiveDuty = p.militaryServiceBranch === '현역';
                  const sangmuStatText = isActiveDuty
                    ? '현역 군 복무 중 (실전 경기 미출전 · 전역 시 군필 전환)'
                    : fs && fs.G > 0
                    ? p.role === '타자'
                      ? `상무 퓨처스 ${fs.G}G 타율 ${(fs.AB > 0 ? fs.H / fs.AB : 0).toFixed(3).replace(/^0/, '')} ${fs.HR}HR ${fs.RBI}RBI`
                      : `상무 퓨처스 ${fs.G}G ${fs.W}승${fs.L}패 ${formatIP(fs.outs)}IP ERA ${
                          fs.outs > 0 ? ((fs.ER * 27) / fs.outs).toFixed(2) : '0.00'
                        }`
                    : '상무 퓨처스 출전 대기';
                  const isMine = p.teamId === myTeam;
                  return (
                    <div
                      key={p.id}
                      className={`py-2.5 flex items-center justify-between gap-2 text-xs ${
                        isMine ? 'bg-orange-50/40 dark:bg-orange-950/15 -mx-2 px-2 rounded' : ''
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <TeamLogo teamId={p.teamId} size="xs" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 whitespace-nowrap min-w-0">
                            <button
                              type="button"
                              onClick={() => onSelectPlayer?.(p.id)}
                              className="font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 hover:underline truncate"
                            >
                              {p.name}
                            </button>
                            <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                            <span
                              className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                                isActiveDuty
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                              }`}
                            >
                              {isActiveDuty ? '현역' : '상무'}
                            </span>
                            <span className="text-[11px] text-slate-500 shrink-0">
                              {(() => {
                                const sc = getScoutedRatingDisplay(career, p, fogOfWarScouting);
                                return `${p.position} · ${p.age}세 · OVR ${sc.ovrText}/${sc.potText} · ${KBO_TEAMS[p.teamId].shortName}`;
                              })()}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono-stats text-blue-700 dark:text-blue-300 mt-0.5">
                            {sangmuStatText}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-stats font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 text-right">
                        {p.militaryDischargeDate
                          ? `${p.militaryDischargeDate} 전역`
                          : `${p.militaryReturnSeason}시즌 R${p.militaryReturnRound ?? 62} 복귀`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {KBO_TEAMS[myTeam].shortName} 상무 지원 가능 미필 국내 선수 (만 27세 이하 · {sangmuEligible.length}명)
            </h3>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              상무는 <strong>전체 선수단 25~35명</strong> · <strong>연간 신규 선발 15~25명 내외</strong> 규모로 <strong>연 2회</strong>(1차: 시즌 종료 후 심사 → 3월 입대 · 2차: 시즌 초 심사 → 5월 입대) 선발하며, <strong>구단별 지원·합격 인원 제한은 없습니다</strong>. <strong>심사 기준</strong>은 <strong>당해·직전 시즌 1군 성적(이닝·타석·ERA/OPS·기여도 WAR)을 최우선 반영</strong>하고 2군 퓨처스 성적·기량 평가를 합산하며, 만 27세 마지막 기회 지원자는 소폭 가점을 받습니다. 잔여 부상 21일 초과 선수는 체력검정에 불합격하며, <strong>즉시 입대</strong>는 심사 없이 현역으로 입대합니다. (다음 선발: <strong>{sangmuNextRound.label}</strong> · 원서 마감 {sangmuNextRound.applyDeadline}{sangmuNextRound.applicationsClosed ? ' · 접수 마감(심사 중)' : ''} · 지원 {(career.sangmuApplicantIds ?? []).length}명 / 제한 없음)
            </p>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
              {sangmuEligible.map((p) => {
                const isApplied = (career.sangmuApplicantIds ?? []).includes(p.id);
                const isDeadlineSoon = p.age >= 26;
                const preview = computeSangmuScreening(p, { currentSeason: career.season });
                const previewTone =
                  preview.score >= 72
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : preview.score >= 58
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-slate-500';
                return (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(p.id)}
                        className="font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 hover:underline truncate"
                      >
                        {p.name}
                      </button>
                      <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                      {isDeadlineSoon && (
                        <span className="px-1.5 py-px rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-bold shrink-0">
                          {p.age >= 27 ? '28세 현역 임박' : '입대 임박'}
                        </span>
                      )}
                      <span className="text-slate-500 shrink-0">
                        {p.position} · {p.age}세 · {p.rosterTier} · {p.ability}/{p.potential}
                      </span>
                      <PlayerCompactTag career={career} player={p} />
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5" title={preview.summary}>
                      예상 심사 <span className={`font-mono-stats font-bold ${previewTone}`}>{preview.score.toFixed(1)}점</span> · {preview.summary}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleSangmuApply(p.id)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isApplied
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-blue-500/60 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                      }`}
                    >
                      {isApplied ? '지원 완료' : '정기 지원'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEnlist(p.id)}
                      title="상무 심사 없이 현역으로 즉시 입대 (1년 6개월 실전 공백)"
                      className="px-2 py-1 rounded text-[11px] font-semibold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                    >
                      즉시 입대
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2B. ULSAN WHALES (울산 웨일즈 현실 선수단 및 특별 규정) */}
      {effectiveTab === 'ulsan' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FuturesTeamLogo teamId="울산" size="lg" />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    울산 웨일즈 (Ulsan Whales · 퓨처스 남부리그 시민프로야구단)
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {career.ulsanWhales?.coachesSummary ?? '장원재 감독 · 정재복 투수코치 · 김대익 타격코치'} · 홈구장: 울산 문수야구장
                  </div>
                </div>
              </div>
              <div className="text-right text-xs font-mono-stats">
                <div
                  className={`font-bold ${
                    ulsanWindowStatus.isOpen
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {ulsanWindowStatus.isOpen ? '이적 가능 기간 진행 중' : '이적 제한 기간'} ({ulsanWindowStatus.currentDate})
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  시즌 이적 인원: <strong>{ulsanWindowStatus.usedTransfers}/{ulsanWindowStatus.maxTransfers}명</strong> · 외국인 등록: <strong>{ulsanForeignCount}/6명</strong>
                </div>
              </div>
            </div>

            {/* 울산 웨일즈 특별 규정 요약 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">자율 선발 · 외국인 · 연봉 특별 규정</div>
                <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  • 자율 선발 구성 (해외 진출 후 KBO 미입단 선수 포함)<br />
                  • 외국인 최대 <strong>6명</strong> 등록 · 1인당 총액 <strong>$100,000</strong> 이내<br />
                  • 국내 선수 최저 연봉 <strong>3,000만 원</strong> (KBO 규약 동일)
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">이적 가능 기간 · 인원 · 이적료 규정</div>
                <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {career.season === 2026 && (
                    <>
                      • 이적 개시: <strong>2026년 5월 20일부터</strong>
                      <br />
                    </>
                  )}
                  • 이적 기간: 포스트시즌 종료 익일 ~ 다음 해 <strong>7월 31일</strong><br />
                  • 시즌 최대 <strong>5명</strong> (10개 구단 대상) · 이적료 <strong>≤ 해당 선수 연봉</strong>
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">드래프트 경력별 이적 자격</div>
                <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  • <strong>KBO 드래프트 참가 이력 국내 선수·외국인</strong>: 기간 중 즉시 이적 가능<br />
                  • <strong>드래프트 미참가 국내 선수</strong>: 차기 <strong>KBO 신인 드래프트</strong> 참가 후 지명 이적만 가능
                </div>
              </div>
            </div>

            <div
              className={`text-xs px-3 py-2 rounded border ${
                ulsanWindowStatus.isOpen
                  ? 'border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-200'
              }`}
            >
              {ulsanWindowStatus.reason}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">{career.season} 시즌 팀 현황</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
              {[
                {
                  label: '남부리그 성적',
                  value: ulsanRank ? `${ulsanRank}위` : '개막 전',
                  sub: (() => {
                    const r = career.futuresStandings?.['울산'];
                    return r && r.games > 0 ? `${r.wins}승 ${r.draws}무 ${r.losses}패` : '-';
                  })(),
                },
                {
                  label: '타율 1위',
                  value: ulsanLeaders.avg?.name ?? '-',
                  sub: ulsanLeaders.avg?.futuresStats
                    ? (ulsanLeaders.avg.futuresStats.H / ulsanLeaders.avg.futuresStats.AB).toFixed(3).replace(/^0/, '')
                    : '-',
                },
                {
                  label: '홈런 1위',
                  value: ulsanLeaders.hr?.name ?? '-',
                  sub: ulsanLeaders.hr?.futuresStats ? `${ulsanLeaders.hr.futuresStats.HR}개` : '-',
                },
                {
                  label: '평균자책점 1위',
                  value: ulsanLeaders.era?.name ?? '-',
                  sub: ulsanLeaders.era?.futuresStats
                    ? ((ulsanLeaders.era.futuresStats.ER * 27) / ulsanLeaders.era.futuresStats.outs).toFixed(2)
                    : '-',
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                >
                  <div className="text-[11px] text-slate-500">{s.label}</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">{s.value}</div>
                  <div className="font-mono-stats text-slate-600 dark:text-slate-300">{s.sub}</div>
                </div>
              ))}
            </div>

            {career.ulsanWhales?.rosterMoves && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                {[
                  { label: '합류', list: career.ulsanWhales.rosterMoves.joined },
                  { label: '이탈', list: career.ulsanWhales.rosterMoves.left },
                ].map((g) => (
                  <div key={g.label}>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {career.ulsanWhales!.rosterMoves!.season} 시즌 {g.label} ({g.list.length}명)
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                      {g.list.length > 0
                        ? g.list.map((m) => `${m.name}(${m.position}·${m.reason})`).join(', ')
                        : '없음'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(career.ulsanWhales?.seasonHistory?.length ?? 0) > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-2 text-left whitespace-nowrap">지난 시즌</th>
                      <th className="py-1.5 px-2 text-left whitespace-nowrap">남부리그 성적</th>
                      <th className="py-1.5 px-2 text-left whitespace-nowrap">타율 1위</th>
                      <th className="py-1.5 px-2 text-left whitespace-nowrap">홈런 1위</th>
                      <th className="py-1.5 px-2 text-left whitespace-nowrap">평균자책점 1위</th>
                      <th className="py-1.5 pl-2 text-right whitespace-nowrap">KBO 이적</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {career.ulsanWhales!.seasonHistory!.map((h) => (
                      <tr key={h.season} className="whitespace-nowrap text-slate-700 dark:text-slate-200">
                        <td className="py-1.5 pr-2 font-bold">{h.season}</td>
                        <td className="py-1.5 px-2 font-mono-stats">
                          {h.divisionRank}위 · {h.wins}승 {h.draws}무 {h.losses}패
                        </td>
                        <td className="py-1.5 px-2">{h.avgLeader ?? '-'}</td>
                        <td className="py-1.5 px-2">{h.hrLeader ?? '-'}</td>
                        <td className="py-1.5 px-2">{h.eraLeader ?? '-'}</td>
                        <td className="py-1.5 pl-2 text-right font-mono-stats">{h.transfersToKbo}명</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                울산 웨일즈 등록 선수단 ({ulsanFilteredRoster.length}명)
              </div>
              <div className="flex flex-wrap gap-1 text-[11px]">
                {[
                  { id: 'ALL' as const, label: `전체 (${ulsanActiveRoster.length})` },
                  { id: 'FOREIGN' as const, label: `외국인 (${ulsanForeignCount}/6)` },
                  {
                    id: 'DRAFTED' as const,
                    label: `국내·드래프트 경력 (${ulsanActiveRoster.filter((p) => !p.isForeign && p.hasKboDraftHistory).length})`,
                  },
                  {
                    id: 'UNDRAFTED' as const,
                    label: `국내·드래프트 미참가 (${ulsanActiveRoster.filter((p) => !p.isForeign && !p.hasKboDraftHistory).length})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUlsanFilter(f.id)}
                    className={`px-2.5 py-1 rounded border font-semibold ${
                      ulsanFilter === f.id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <select
                  aria-label="울산 선수 포지션"
                  value={ulsanPosition}
                  onChange={(e) => setUlsanPosition(e.target.value as typeof ulsanPosition)}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-900 dark:text-slate-100 font-semibold"
                >
                  <option value="ALL">전 포지션</option>
                  <option value="투수">투수</option>
                  <option value="포수">포수</option>
                  <option value="내야">내야수</option>
                  <option value="외야">외야수</option>
                </select>
                <select
                  aria-label="울산 선수 정렬"
                  value={ulsanSort}
                  onChange={(e) => setUlsanSort(e.target.value as typeof ulsanSort)}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-900 dark:text-slate-100 font-semibold"
                >
                  <option value="OVR">능력치순</option>
                  <option value="POT">잠재력순</option>
                  <option value="AGE">어린 순</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-3 text-left">선수 · 구분</th>
                    <th className="py-2 px-2 text-left">포지션</th>
                    <th className="py-2 px-2 text-right">나이</th>
                    <th className="py-2 px-2 text-right">능력/잠재</th>
                    <th className="py-2 px-2 text-left">경력 · 퓨처스 성적</th>
                    <th className="py-2 px-2 text-right">연봉 / 최대 이적료</th>
                    <th className="py-2 px-3 text-right">이적(양도)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {ulsanFilteredRoster.map((up) => {
                    const check = evaluateUlsanTransferEligibility(career, up.id, myTeam);
                    const fs = up.futuresStats;
                    const statStr =
                      fs && fs.G > 0
                        ? up.role === '타자'
                          ? `${fs.G}G 타율 ${(fs.AB > 0 ? fs.H / fs.AB : 0).toFixed(3).replace(/^0/, '')} ${fs.HR}HR ${fs.RBI}RBI`
                          : `${fs.G}G ${fs.W}승${fs.L}패 ${formatIP(fs.outs)}IP ERA ${
                              fs.outs > 0 ? ((fs.ER * 27) / fs.outs).toFixed(2) : '0.00'
                            } ${fs.SO}K`
                        : '퓨처스 출전 대기';
                    return (
                      <tr key={up.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                          <UlsanPlayerPortrait player={up} />
                          <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono-stats text-[11px] text-slate-400">#{up.uniformNumber}</span>
                            <span>{up.name}</span>
                            {up.isForeign ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                <span>외국인 ·</span>
                                <NationalityBadge nationality={up.nationality} size="xs" />
                              </span>
                            ) : up.hasKboDraftHistory ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                드래프트 경력
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                {up.isOverseasUnentered ? '해외 미입단 · 드래프트 필요' : '드래프트 미참가'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{up.scoutingNote}</div>
                          {up.birthDate && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {[
                                `${up.birthDate.replace(/-/g, '.')} 생`,
                                up.handedness,
                                up.heightCm ? `${up.heightCm}cm ${up.weightKg}kg` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-semibold">{up.position}</td>
                        <td className="py-2.5 px-2 text-right font-mono-stats">{up.age}</td>
                        <td className="py-2.5 px-2 text-right font-mono-stats font-bold">
                          {fogOfWarScouting
                            ? `${formatFoggedRatingRange(`${career.careerId}:ulsan:${up.id}:ovr`, up.ability, 4)}/${formatFoggedRatingRange(`${career.careerId}:ulsan:${up.id}:pot`, up.potential, 5)}`
                            : `${up.ability}/${up.potential}`}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="text-[11px] text-slate-700 dark:text-slate-300">{up.previousClub}</div>
                          <div className="text-[11px] font-mono-stats text-blue-700 dark:text-blue-300 mt-0.5">
                            {statStr}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-stats">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {up.isForeign
                              ? `$${((up.totalCapUsd ?? 90_000) / 1000).toFixed(0)}K`
                              : `${(up.salaryKrwBillion * 10000).toLocaleString()}만`}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            상한 {check.maxTransferFeeBillion.toFixed(2)}억
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {check.requiresDraft ? (
                            <span
                              title={check.reason}
                              className="inline-block text-[10px] font-bold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              신인 드래프트 대상
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!check.eligible}
                              title={check.reason}
                              onClick={() => handleUlsanTransfer(up.id)}
                              className="px-2.5 py-1 rounded text-[11px] font-bold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              양도 영입 ({check.maxTransferFeeBillion.toFixed(2)}억)
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {(career.ulsanWhales?.transferHistory?.length ?? 0) > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                울산 웨일즈 → KBO 구단 이적 기록 ({career.ulsanWhales!.transferHistory.length}건)
              </h4>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {career.ulsanWhales!.transferHistory.map((tx) => (
                  <div key={tx.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TeamLogo teamId={tx.toTeamId} size="xs" />
                      <span className="font-bold">{tx.playerName}</span>
                      <span className="text-slate-500">
                        ({tx.position} · {tx.method}) → {KBO_TEAMS[tx.toTeamId].shortName}
                      </span>
                    </div>
                    <span className="font-mono-stats text-slate-600 dark:text-slate-400">
                      {tx.date} · {tx.method === '신인드래프트' ? '드래프트 지명' : `이적료 ${tx.transferFeeBillion.toFixed(2)}억`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3B. KBO ALL-STAR GAME (DREAM vs NANUM) */}
      {effectiveTab === 'allstar' && (
        <AllStarGamePanel
          career={career}
          onUpdateCareer={onUpdateCareer}
          onNotify={onNotify}
          onSelectPlayer={onSelectPlayer}
        />
      )}

      {/* 3. NATIONAL TEAM TOURNAMENTS (Real Schedule & Auto Call-up) */}
      {effectiveTab === 'national' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-blue-600" />
                  현실 국가대표 국제대회 일정 · 자동 차출 (WBC · 아시안게임 · 프리미어12 · 올림픽 · APBC)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  실제 4년 주기 국제대회 일정에 도달하면 해당 시점에 국가대표가 자동 차출·진행됩니다. <strong>아시안게임(U-25)과 올림픽은 병역 미필 및 상무 피닉스 복무 핵심 선수 위주</strong>로 선발되며, <strong>아시안게임 금메달</strong> 및 <strong>올림픽 동메달 이상(금·은·동)</strong> 획득 시 병역 면제(예술·체육요원)가 부여되고 <strong>상무 복무 선수는 즉시 조기 전역하여 원소속팀으로 복귀</strong>합니다.
                </p>
              </div>
              <button
                disabled={currentSeasonTournamentDone || nationalTournamentRunning}
                onClick={handleNationalTeam}
                className="px-4 py-2 rounded-md text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                {nationalTournamentRunning
                  ? '대회 진행 중'
                  : currentSeasonTournamentDone
                  ? scheduledSeasonTournaments.length === 0
                    ? `${career.season}시즌 예정 국제대회 없음`
                    : `${career.season}시즌 대표팀 일정 모두 완료`
                  : `${nextPendingTournament.tournamentName} 즉시 조기 소집`}
              </button>
            </div>

            {career.activeNationalTeamDuty &&
              career.gamesPlayed < career.activeNationalTeamDuty.endRound && (
                <div className="p-3 rounded border border-blue-500/50 bg-blue-500/10 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-blue-800 dark:text-blue-200">
                      🇰🇷 국가대표 소집 진행 중 — {career.activeNationalTeamDuty.tournamentName}
                    </span>
                    <span className="font-mono-stats font-bold text-blue-700 dark:text-blue-300">
                      정규시즌 출장 제외 · 잔여 {career.activeNationalTeamDuty.endRound - career.gamesPlayed}경기 (R{career.activeNationalTeamDuty.endRound} 종료 후 자동 복귀)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {career.activeNationalTeamDuty.playerIds
                      .map((pid) => career.players[pid])
                      .filter((p) => p && isPlayerOnNationalTeamDuty(p, career.gamesPlayed))
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectPlayer?.(p.id)}
                          className={`px-2 py-0.5 rounded text-[11px] border hover:border-orange-500 ${
                            p.teamId === myTeam
                              ? 'border-orange-500 bg-orange-500/15 text-orange-800 dark:text-orange-200 font-bold'
                              : 'border-blue-300 dark:border-blue-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          🇰🇷 {p.name} ({isSangmuServing(p) ? `상무/${p.teamId}` : p.teamId}·{p.position})
                        </button>
                      ))}
                    {(career.nationalTeamEvents ?? [])
                      .filter((ev) => ev.pending && ev.tournamentName === career.activeNationalTeamDuty?.tournamentName)
                      .map((ev) => (
                        <React.Fragment key={ev.id}>
                          {getNationalOverseasMembers(ev).map((o) => (
                            <span
                              key={o.name}
                              className="px-2 py-0.5 rounded text-[11px] border border-sky-400 dark:border-sky-700 text-sky-800 dark:text-sky-200"
                            >
                              {o.name} ({[o.clubName, o.league && !o.clubName.includes(o.league) ? o.league : '', o.position].filter(Boolean).join('·')})
                            </span>
                          ))}
                        </React.Fragment>
                      ))}
                  </div>
                </div>
              )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              {upcomingNationalSchedule.map((item) => {
                const held = (career.nationalTeamEvents ?? []).find(
                  (ev) => ev.season === item.season && ev.tournamentName === item.tournamentName
                );
                const running = Boolean(held?.pending);
                const done = Boolean(held) && !running;
                const isThisSeason = item.season === career.season;
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded border space-y-1 ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : isThisSeason
                        ? 'border-blue-500/40 bg-blue-500/5'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-stats font-bold text-blue-600 dark:text-blue-400">
                        {item.monthLabel}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        }`}
                      >
                        {done ? '완료' : running ? '대회 진행 중' : `${item.triggerRound}G 자동 차출`}
                      </span>
                    </div>
                    <div className="font-extrabold text-slate-900 dark:text-white leading-snug">
                      {item.tournamentName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {item.description}
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Official KBO International Tournament FA Registration Compensation Days Table (#8) */}
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 text-xs">
              <div className="font-bold text-slate-800 dark:text-slate-200">
                KBO 규약 국가대표 포상 포인트 기준 (1pt = FA 등록일수 1일 · 누적 145pt = FA 1시즌 단축)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 font-mono-stats text-[11px]">
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="font-sans font-bold text-slate-900 dark:text-white">WBC</div>
                  <div className="text-slate-600 dark:text-slate-400">기본 10pt · 8강 20 · 4강 30 · 준우승 40 · 우승 60pt</div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="font-sans font-bold text-slate-900 dark:text-white">올림픽</div>
                  <div className="text-slate-600 dark:text-slate-400">기본 10pt · 동 30 · 은 40 · 금 60pt (+병역특례)</div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="font-sans font-bold text-slate-900 dark:text-white">프리미어12</div>
                  <div className="text-slate-600 dark:text-slate-400">기본 10pt · 4강 20 · 준우승 30 · 우승 40pt</div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="font-sans font-bold text-slate-900 dark:text-white">아시안게임</div>
                  <div className="text-slate-600 dark:text-slate-400">기본 10pt · 은 15 · 금 25pt (+병역특례)</div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="font-sans font-bold text-slate-900 dark:text-white">APBC</div>
                  <div className="text-slate-600 dark:text-slate-400">기본 5pt · 준우승 10 · 우승 15pt</div>
                </div>
              </div>
            </div>

            {/* Active Players National Team FA Reward Points Leaderboard */}
            {(() => {
              const pointHolders = Object.values(career.players)
                .filter(
                  (p) =>
                    p.category === '국내' &&
                    p.rosterTier !== '은퇴' &&
                    p.rosterTier !== '해외이적' &&
                    p.rosterTier !== '제외후보' &&
                    p.rosterTier !== 'FA' &&
                    (p.nationalTeamBonusDays ?? 0) > 0
                )
                .map((p) => ({
                  player: p,
                  pts: p.nationalTeamBonusDays ?? 0,
                  fa: computeFaQualification(career, p),
                }))
                .sort((a, b) => b.pts - a.pts || b.fa.registrationDays - a.fa.registrationDays)
                .slice(0, 20);

              if (pointHolders.length === 0) return null;
              return (
                <div className="border border-indigo-200 dark:border-indigo-900/60 rounded-lg overflow-hidden">
                  <div className="px-3.5 py-2 bg-indigo-50/70 dark:bg-indigo-950/30 border-b border-indigo-200 dark:border-indigo-900/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-indigo-900 dark:text-indigo-200">
                      국가대표 FA 포상 포인트 누적 랭킹 TOP {pointHolders.length} (145pt 달성 시 FA 1시즌 단축)
                    </span>
                    <span className="text-[11px] font-mono-stats text-indigo-700 dark:text-indigo-300">
                      우리 구단 보유자 {pointHolders.filter((x) => x.player.teamId === myTeam).length}명
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-1.5 px-3 text-left">선수</th>
                          <th className="py-1.5 px-2 text-left">구단</th>
                          <th className="py-1.5 px-2 text-right">누적 포인트</th>
                          <th className="py-1.5 px-2 text-left w-36">145pt (1시즌 단축)</th>
                          <th className="py-1.5 px-2 text-right">FA 등록 현황</th>
                          <th className="py-1.5 px-3 text-left">최근 포상 이력</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pointHolders.map(({ player: pl, pts, fa }) => {
                          const isMine = pl.teamId === myTeam;
                          const pctTo145 = Math.min(100, Math.round(((pts % 145) / 145) * 100));
                          const fullSeasonsSaved = Math.floor(pts / 145);
                          const latestLog = pl.nationalTeamBonusLog?.[0];
                          return (
                            <tr
                              key={pl.id}
                              className={isMine ? 'bg-orange-500/[0.06]' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                            >
                              <td className="py-1.5 px-3 font-bold whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onSelectPlayer?.(pl.id)}
                                  className="hover:text-indigo-600 hover:underline cursor-pointer"
                                >
                                  {pl.name}
                                </button>
                                <span className="text-[10px] text-slate-400 ml-1">({pl.position})</span>
                              </td>
                              <td className="py-1.5 px-2 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 text-[11px]">
                                  <TeamLogo teamId={pl.teamId} size="xs" />
                                  <span>{KBO_TEAMS[pl.teamId].shortName}</span>
                                </span>
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-stats font-extrabold text-indigo-600 dark:text-indigo-400">
                                +{pts}pt
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="flex items-center gap-1.5">
                                  <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-indigo-500 rounded-full"
                                      style={{ width: `${fullSeasonsSaved > 0 && pctTo145 === 0 ? 100 : pctTo145}%` }}
                                    />
                                  </div>
                                  <span className="font-mono-stats text-[10px] text-slate-500 shrink-0">
                                    {fullSeasonsSaved > 0 ? `${fullSeasonsSaved}시즌 단축` : `${pts}/145`}
                                  </span>
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-stats whitespace-nowrap">
                                <span>
                                  {fa.creditedSeasons}/{fa.requiredSeasons}시즌
                                </span>
                                {fa.shortenedSeasonsByNt > 0 && (
                                  <span className="ml-1 px-1 py-px rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold">
                                    FA 단축
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-3 text-[11px] text-slate-500 truncate max-w-[200px]">
                                {latestLog
                                  ? `${latestLog.tournamentName} ${latestLog.resultTitle} (+${latestLog.daysAwarded}pt)`
                                  : '대표팀 포상 적립'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>

          {(career.nationalTeamEvents ?? []).length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-500">
              아직 진행된 국제대회 기록이 없습니다. 정규시즌을 진행하면 예정된 시점에 국가대표가 자동 차출됩니다.
            </div>
          ) : (
            <div className="space-y-3">
              {(career.nationalTeamEvents ?? []).map((ev) => (
                <div
                  key={ev.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                      <Flag className="w-4 h-4 text-blue-600" />
                      <span>{ev.tournamentName}</span>
                      <span className="text-orange-600 dark:text-orange-400">— {ev.resultTitle}</span>
                      {ev.compensationDaysAwarded !== undefined && ev.compensationDaysAwarded > 0 && (
                        <span className="text-[10px] font-mono-stats px-1.5 py-0.5 rounded bg-indigo-600 text-white font-bold">
                          FA 등록일수 +{ev.compensationDaysAwarded}일 지급
                        </span>
                      )}
                      {ev.isAutoCalledUp && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-600 text-white font-bold">
                          자동 차출
                        </span>
                      )}
                      {ev.militaryExemptionGranted && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                          병역 특례 부여
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono-stats text-slate-500">
                      {ev.pending
                        ? `결과 발표: ${ev.resultRound ? `R${ev.resultRound} 종료 후` : '시즌 시상식 이후'}`
                        : `대회 MVP: ${ev.mvpName} · ${ev.date}`}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{ev.summary}</p>
                  {ev.rosterBreakdownSummary && (
                    <div className="text-[11px] font-mono-stats font-semibold text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded px-2.5 py-1.5">
                      포지션별 차출 구성: {ev.rosterBreakdownSummary}
                    </div>
                  )}
                  {ev.compensationRuleLabel && (
                    <div className="text-[11px] font-mono-stats text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 rounded px-2.5 py-1.5">
                      보상일수 적용 내역: {ev.compensationRuleLabel} (국내 구단 소속 대표 {ev.selectedPlayers.length}명 전원 가산)
                    </div>
                  )}
                  {(() => {
                    type GroupKey = '선발투수' | '불펜투수' | '포수' | '내야수' | '외야수';
                    const groupOrder: GroupKey[] = ['선발투수', '불펜투수', '포수', '내야수', '외야수'];
                    const inferGroup = (sp: (typeof ev.selectedPlayers)[number]): GroupKey => {
                      if (sp.rosterGroup) return sp.rosterGroup;
                      if (sp.position === 'SP') return '선발투수';
                      if (sp.position === 'RP' || sp.position === 'CL') return '불펜투수';
                      if (sp.position === 'C') return '포수';
                      if (sp.position === 'LF' || sp.position === 'CF' || sp.position === 'RF') return '외야수';
                      return '내야수';
                    };
                    const grouped = new Map<GroupKey, (typeof ev.selectedPlayers)[number][]>();
                    for (const g of groupOrder) grouped.set(g, []);
                    for (const sp of ev.selectedPlayers) {
                      grouped.get(inferGroup(sp))!.push(sp);
                    }
                    const overseasAll = getNationalOverseasMembers(ev);
                    // 정원 외로 합류하던 예전 대회의 해외파만 따로 한 줄로 표시
                    const overseasExtra = overseasAll.filter((o) => !o.rosterGroup);
                    const overseasChip = (o: (typeof overseasAll)[number]) => (
                      <span
                        key={`${o.name}-${o.clubName}`}
                        className="px-2 py-0.5 rounded text-[11px] border border-sky-400 dark:border-sky-700 text-sky-800 dark:text-sky-200"
                      >
                        {o.name} ({[o.clubName, o.league && !o.clubName.includes(o.league) ? o.league : '', o.position, o.isWildcard ? 'WC' : ''].filter(Boolean).join('·')})
                      </span>
                    );
                    return (
                      <div className="space-y-2 pt-1">
                        {groupOrder.map((g) => {
                          const list = grouped.get(g) ?? [];
                          const abroad = overseasAll.filter((o) => o.rosterGroup === g);
                          if (list.length + abroad.length === 0) return null;
                          return (
                            <div key={g} className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 rounded w-[74px] text-center shrink-0">
                                {g} ({list.length + abroad.length})
                              </span>
                              {abroad.map(overseasChip)}
                              {list.map((sp) => (
                                <button
                                  key={sp.playerId}
                                  type="button"
                                  onClick={() => onSelectPlayer?.(sp.playerId)}
                                  className={`px-2 py-0.5 rounded text-[11px] border hover:border-orange-500 ${
                                    sp.teamId === myTeam
                                      ? 'border-orange-500 text-orange-700 dark:text-orange-300 font-bold'
                                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {sp.playerName} ({sp.fromSangmu ? `상무/${sp.teamId}` : sp.teamId}·{sp.position}
                                  {sp.isWildcard ? '·WC' : ''})
                                </button>
                              ))}
                            </div>
                          );
                        })}
                        {overseasExtra.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-extrabold text-sky-800 dark:text-sky-200 bg-sky-500/15 px-2 py-0.5 rounded w-[74px] text-center shrink-0">
                              해외파 ({overseasExtra.length})
                            </span>
                            {overseasExtra.map(overseasChip)}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. TROPHIES, HOF, UNIFORMS, ROOKIE BONUS TOP 10, PERMANENT SEASON ARCHIVE, RETIRED NUMBERS & KBO RULES */}
      {effectiveTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
            {[
              { id: 'overview' as const, label: '트로피 · 역사 · 영구결번 · 규정', icon: BookOpen },
              { id: 'uniforms' as const, label: '신규 유니폼 · 우승 보상', icon: Shirt },
              { id: 'rookies' as const, label: '신인 계약금 TOP 10', icon: Crown },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = historySubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistorySubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'team-accent-bg shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {historySubTab === 'uniforms' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white mb-3">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  한국시리즈 우승 트로피 · 모기업 특별 보상 아카이브
                </div>
                <div className="flex flex-wrap items-center gap-6 mb-4">
                  {championHistoryAll.slice(0, 4).map((ch) => (
                    <KoreanSeriesTrophyLogo
                      key={`${ch.season}-${ch.championTeamId}`}
                      teamId={ch.championTeamId}
                      season={ch.season}
                      titleCount={getClubTitleCount(career, ch.championTeamId)}
                      size="sm"
                    />
                  ))}
                </div>
                {rewardsLog.length > 0 ? (
                  <div className="space-y-2">
                    {rewardsLog.map((rw) => (
                      <div
                        key={rw.season}
                        className="rounded-lg border border-amber-200/70 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 p-3 text-xs space-y-1.5"
                      >
                        <div className="font-bold text-slate-900 dark:text-white">
                          {rw.ringCeremonyHeadline}
                        </div>
                        {rw.specialAchievements.length > 0 && (
                          <div className="text-amber-700 dark:text-amber-300 font-semibold">
                            특수 업적: {rw.specialAchievements.join(' · ')}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {rw.postseasonRewards.map((pr) => (
                            <span
                              key={pr.teamId}
                              className="px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 font-mono-stats"
                            >
                              {pr.teamId} ({pr.finishLabel}): +{pr.parentCompanyBonusBillion.toFixed(1)}억
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    포스트시즌 성적 차등 보너스(우승 +25억 · 준우승 +12억 · PO +6억 · 준PO +3억 · WC +1.5억) 및 우승 구단 차기 예산 +10% 혜택은 한국시리즈 종료 시 자동 정산됩니다.
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                    <Users className="w-4 h-4 team-accent-text" />
                    {career.season} 시즌 KBO {getActiveTeamIds(career).length}개 구단 공식 신규 유니폼
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    매년 새 시즌 개막 전 전 구단 신규 유니폼 자동 공개
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {getActiveTeamIds(career).map((tid) => {
                    const ed = career.teams[tid]?.currentUniform;
                    if (!ed) return null;
                    return <ClubUniformCard key={tid} edition={ed} />;
                  })}
                </div>
              </div>
            </div>
          )}

          {historySubTab === 'rookies' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    연도별 KBO 신인 계약금 순위 TOP 10
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    매년 신인 드래프트 완료 시 최고 계약금 신인 10명이 공식 발표·보존됩니다.
                  </p>
                </div>
                <select
                  value={selectedRookieSeason}
                  onChange={(e) => setSelectedRookieSeason(Number(e.target.value))}
                  className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-800 dark:text-slate-200 font-mono-stats"
                >
                  {rookieSeasons.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr} 신인 드래프트
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-12">순위</th>
                      <th className="py-2.5 px-3 text-left">선수명</th>
                      <th className="py-2.5 px-3 text-left">지명 구단</th>
                      <th className="py-2.5 px-2 text-center">지명 순위</th>
                      <th className="py-2.5 px-3 text-left">출신교</th>
                      <th className="py-2.5 px-2 text-center">능력 / 잠재</th>
                      <th className="py-2.5 px-3 text-right">계약금</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {activeRookieList.map((entry) => (
                      <tr key={`${entry.season}-${entry.rank}-${entry.playerName}`}>
                        <td className="py-2.5 px-3 text-center font-mono-stats font-extrabold text-amber-600 dark:text-amber-400">
                          {entry.rank}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                          {entry.playerName}{' '}
                          <span className="font-normal text-slate-400">({entry.position})</span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <TeamLogo teamId={entry.teamId} size="xs" />
                            <span className="font-semibold">{KBO_TEAMS[entry.teamId].shortName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono-stats">{entry.pickNotation}</td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{entry.school}</td>
                        <td className="py-2.5 px-2 text-center font-mono-stats">
                          {fogOfWarScouting && entry.teamId !== career.playerTeamId ? (
                            <>
                              {formatFoggedRatingRange(`${career.careerId}:rb:${entry.season}:${entry.playerName}:ovr`, entry.ability, 4)} /{' '}
                              <span className="text-sky-600 dark:text-sky-400 font-bold">
                                {formatFoggedRatingRange(`${career.careerId}:rb:${entry.season}:${entry.playerName}:pot`, entry.potential, 5)}
                              </span>
                            </>
                          ) : (
                            <>
                              {entry.ability} / <span className="text-sky-600 dark:text-sky-400 font-bold">{entry.potential}</span>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-stats font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          <div>{entry.signingBonusBillion.toFixed(1)}억 원</div>
                          {entry.note && (
                            <div className="text-[10px] font-sans font-medium text-slate-400">
                              {entry.note}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {selectedRookieSeason === 2027 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  ※ 2026년 10월 각 구단 공식 발표 기준 (키움 하현성 16.0억 원은 KBO 역대 신인 최고액 신기록 · LG 1R 10순위 윤예승(인창고)은 구단 계약금 비공개로 집계 제외).
                </p>
              )}
            </div>
          )}

          {historySubTab === 'overview' && (
          <div className="space-y-4">
          {/* Club Dark-Glass Trophy Showcase & Retired Numbers Jersey Hall of Fame */}
          <ClubTrophyHallShowcase
            career={career}
            onSelectPlayer={onSelectPlayer}
          />

          {/* Permanent Multi-Season Championship Tally & Season Archive (#12) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" />
                역대 한국시리즈 우승 횟수 · 시즌별 영구 기록 아카이브
              </h3>
              <span className="text-[11px] text-slate-500">
                차기 시즌으로 넘어가도 우승·MVP·타이틀 기록이 영구 보존됩니다
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {championshipTally.map((row) => (
                <div
                  key={row.teamId}
                  className="px-3 py-1.5 rounded border border-amber-500/30 bg-amber-500/5 flex items-center gap-2"
                >
                  <TeamLogo teamId={row.teamId} size="xs" />
                  <span className="font-bold">{KBO_TEAMS[row.teamId].shortName}</span>
                  <span className="font-mono-stats font-extrabold text-amber-700 dark:text-amber-300">
                    {row.titles}회
                  </span>
                  <span className="text-[11px] font-mono-stats text-slate-500">
                    ({row.seasons.join(', ')})
                  </span>
                </div>
              ))}
            </div>

            <SeasonMagazineButton career={career} onSelectPlayer={onSelectPlayer} label="역대 시즌 결산 매거진" />

            {(career.seasonHistory ?? []).length > 0 && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                    <tr>
                      <th className="py-2 px-2.5">시즌</th>
                      <th className="py-2 px-2">정규 1위</th>
                      <th className="py-2 px-2">한국시리즈 우승</th>
                      <th className="py-2 px-2">내 구단 성적</th>
                      <th className="py-2 px-2">MVP / KS MVP</th>
                      <th className="py-2 px-2">홈런왕 · 다승왕</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[...(career.seasonHistory ?? [])]
                      .sort((a, b) => b.season - a.season)
                      .map((sh) => (
                      <tr key={sh.season}>
                        <td className="py-2 px-2.5 font-mono-stats font-extrabold text-orange-600 dark:text-orange-400">
                          {sh.season}
                        </td>
                        <td className="py-2 px-2 font-semibold">
                          {KBO_TEAMS[sh.regularChampionTeamId].shortName}
                        </td>
                        <td className="py-2 px-2 font-bold">
                          {sh.koreanSeriesChampionTeamId
                            ? KBO_TEAMS[sh.koreanSeriesChampionTeamId].shortName
                            : '미확정'}
                        </td>
                        <td className="py-2 px-2 font-mono-stats">
                          {hasOwnClubSeasonRecord(career, sh.season)
                            ? `${KBO_TEAMS[sh.playerTeamId].shortName} ${sh.playerTeamRank}위 (${sh.playerTeamRecord})`
                            : '구단 창단 전'}
                        </td>
                        <td className="py-2 px-2">
                          {sh.seasonMvpName} / {sh.ksMvpName}
                        </td>
                        <td className="py-2 px-2 text-[11px] font-mono-stats text-slate-600 dark:text-slate-300">
                          {sh.hrLeader} · {sh.winsLeader}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* KBO All-Time Records & GM Direct Retired Number Designation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-orange-500" />
                  KBO 역대 공식 기록 아카이브
                </h3>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  2026시즌 종료 공식 기록 기준 · 신기록 자동 갱신
                </span>
              </div>
              {(() => {
                const careerRecs = clubRecords.filter((r) => !r.label.startsWith('한 시즌'));
                const singleRecs = clubRecords.filter((r) => r.label.startsWith('한 시즌'));
                return (
                  <div className="space-y-3">
                    <div>
                      <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
                        통산 공식 기록 ({careerRecs.length})
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
                        {careerRecs.map((rec, i) => (
                          <div key={`c-${i}`} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-600 dark:text-slate-400">{rec.label}</span>
                            <span className="font-mono-stats font-semibold text-slate-900 dark:text-white text-right">
                              <span className={rec.season >= 2027 ? 'text-amber-600 dark:text-amber-400 font-extrabold' : ''}>
                                {rec.value}
                              </span>{' '}
                              · {rec.holder} ({rec.season})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    {singleRecs.length > 0 && (
                      <div>
                        <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
                          단일 시즌 공식 기록 ({singleRecs.length})
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80">
                          {singleRecs.map((rec, i) => (
                            <div key={`s-${i}`} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                              <span className="text-slate-600 dark:text-slate-400">{rec.label}</span>
                              <span className="font-mono-stats font-semibold text-slate-900 dark:text-white text-right">
                                <span className={rec.season >= 2027 ? 'text-amber-600 dark:text-amber-400 font-extrabold' : ''}>
                                  {rec.value}
                                </span>{' '}
                                · {rec.holder} ({rec.season})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <form
              onSubmit={handleRetireNumber}
              className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2.5"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <RetiredNumberIcon teamId={myTeam} size="sm" />
                <span>{KBO_TEAMS[myTeam].shortName} 신규 영구결번 지정 (단장 직권)</span>
              </h3>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1.5">
                공식 기준: <strong>KPB 한 구단 원클럽맨</strong>(APB 경력 무관 · KPB 타 구단 이적 선수 제외) ·{' '}
                <strong>통산 WAR {RETIRED_NUMBER_MIN_CAREER_WAR.toFixed(1)} 이상</strong> ·{' '}
                <strong>구단 {RETIRED_NUMBER_MIN_CLUB_TENURE}~10시즌 이상</strong> (WAR 70+ &amp; 10시즌+ 만장일치 추천).
                기준에 못 미쳐도 <strong>단장 직권</strong>으로 지정할 수 있고, 현역 선수는 은퇴할 때까지 그 번호를 계속 답니다.
              </p>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  구단 소속·은퇴 선수 선택 (원클럽맨·WAR·소속시즌 기준 자동 심사)
                </label>
                <select
                  value={selectedRetirePlayerId}
                  onChange={(e) => handleSelectRetireCandidate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">-- 선수를 선택하면 등번호·WAR·현실 업적이 자동 작성됩니다 --</option>
                  {retireCandidateEntries.map(({ player: p, review }) => (
                    <option key={p.id} value={p.id}>
                      #{p.uniformNumber} {p.name} ({p.position} · 소속 {review.tenureSeasons ?? p.serviceYears}시즌 · WAR {(review.careerWar ?? 0).toFixed(1)}) —{' '}
                      {review.eligible
                        ? review.verdict
                        : review.isOneClubMan === false
                        ? '타 구단 이적 · 단장 직권 지정 가능'
                        : '기준 미달 · 단장 직권 지정 가능'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={retireName}
                  onChange={(e) => setRetireName(e.target.value)}
                  placeholder="선수명"
                  className="col-span-2 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={retireNum}
                  onChange={(e) => setRetireNum(e.target.value)}
                  placeholder="등번호"
                  className="px-2.5 py-1.5 text-xs font-mono-stats rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={retirePos}
                  onChange={(e) => setRetirePos(e.target.value as Position)}
                  className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {(['SP', 'RP', 'CL', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'] as Position[]).map(
                    (pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    )
                  )}
                </select>
                <input
                  value={retireNote}
                  onChange={(e) => setRetireNote(e.target.value)}
                  placeholder="비워두면 통산 기록·수상 기반 현실 업적 자동 생성"
                  className="col-span-2 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                className="w-full py-1.5 rounded text-xs font-bold bg-orange-600 text-white hover:bg-orange-700"
              >
                영구결번 헌정 확정
              </button>
            </form>
          </div>

          {/* Dynamic Annual KBO Regulations & Rule Change History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                {career.season}시즌 적용 중인 KBO 공식 규정 ({activeRules.length}개)
              </h3>
              <span className="text-[11px] text-slate-500">
                매년 시즌 종료 후 KBO 실행위원회가 리그 규정을 자동으로 신설·수정·폐지합니다
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {activeRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 text-[10px] font-bold">
                      {rule.category}
                    </span>
                    <span className="font-mono-stats text-[10px] text-slate-400">
                      {rule.introducedSeason}년 도입
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">{rule.name}</div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{rule.description}</p>
                  {rule.effectSummary && (
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      경기 영향: {rule.effectSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                연도별 KBO 규정 개정·신설·폐지 이력 ({ruleHistory.length}건)
              </div>
              {ruleHistory.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">
                  {career.season}시즌 기본 규정이 적용 중입니다. 차기 시즌({career.season + 1}~)으로 진입하면 KBO 실행위원회 규정 개정 내역이 매년 자동 누적됩니다.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {ruleHistory.slice(0, 12).map((log) => (
                    <div key={log.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-stats font-extrabold text-slate-700 dark:text-slate-200">
                          {log.season}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            log.action === '추가'
                              ? 'bg-emerald-600 text-white'
                              : log.action === '수정'
                              ? 'bg-blue-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {log.action}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{log.ruleName}</span>
                      </div>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">{log.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
          )}
        </div>
      )}
      {pendingRetireApproval && (
        <RetiredNumberCinematic
          data={pendingRetireApproval.data}
          mode="confirm"
          onConfirm={() => {
            const pending = pendingRetireApproval;
            markRetiredCeremonyPlayed(
              pending.data.teamId,
              pending.data.uniformNumber,
              pending.data.retiredSeason
            );
            setPendingRetireApproval(null);
            onUpdateCareer(pending.nextCareer, pending.backupSnapshot);
            setSelectedRetirePlayerId('');
            setRetireName('');
            setRetireNote('');
            onNotify(
              `No.${pending.uniformNumber} ${pending.playerName} 영구결번 지정 완료! (세이브 백업 저장됨)`,
              'success'
            );
          }}
          onClose={() => setPendingRetireApproval(null)}
        />
      )}
    </div>
  );
};
