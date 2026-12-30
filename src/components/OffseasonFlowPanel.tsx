import { SeasonMagazineButton } from './SeasonMagazine';
import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  MapPin,
  Plane,
  Play,
  Save,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  Trophy,
  UserMinus,
  Users,
} from 'lucide-react';
import { COACH_ROLES } from '../data/coachesData';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  evaluateRetiredNumberReview,
  RETIRED_NUMBER_MIN_CAREER_WAR,
  RETIRED_NUMBER_MIN_CLUB_TENURE,
} from '../engine/franchiseStarEngine';
import { isMilitaryServing } from '../engine/militaryEngine';
import {
  buildRetiredNumberCeremonyData,
  markRetiredCeremonyPlayed,
  RetiredNumberCeremonyData,
} from '../engine/retiredNumberCeremonyData';
import { RetiredNumberCinematic } from './RetiredNumberCinematic';
import {
  acceptGmJobOffer,
  acknowledgeRetirementCeremony,
  buildAnalyticsReport,
  computePlayerSalaryDemand,
  computeSalaryCapSummary,
  getOverseasReturneeContractTerms,
  negotiateDomesticSalary,
  playExhibitionGames,
  runSpringCamp,
  signOverseasReturnee,
  SPRING_CAMP_LOCATIONS,
} from '../engine/deepFranchise';
import {
  ensureGmCareerState,
  refreshUnemployedGmJobOffers,
  respondToGmExtensionOffer,
} from '../engine/gmCareerEngine';
import {
  completeAndAdvanceOffseason8Step,
  executeMarkedOffseasonReleases,
  getContractExpiryAlerts,
  getOffseason8StepReadiness,
  getRetirementCandidateAlerts,
  OFFSEASON_8_STEPS,
} from '../engine/leagueLifeEngine';
import {
  ContractCapPreviewResult,
  formatManwonKorean,
  getAnnualKboCapManwon,
  getAnnualKboFloorManwon,
  previewContractSalaryCapImpact,
} from '../engine/salaryCapEngine';
import {
  calcAVG,
  calcERA,
  computeStandings,
  formatIP,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
} from '../engine/stats';
import { formatFoggedRatingRange } from '../engine/scoutingFogEngine';
import {
  playNextSecondCampMatch,
  runSecondSpringCamp,
  SECOND_SPRING_CAMP_LOCATIONS,
  SPRING_CAMP_FOCUS_PROGRAMS,
} from '../engine/stoveLeagueSpringCampEngine';
import {
  approveAndStartNextSeasonFromOffseason,
  getMyDepartedFaPlayers,
  quoteForeignPlayerRenewal,
  releaseForeignPlayer,
  renewForeignPlayerContract,
  usdToKrwBillion,
} from '../engine/transactions';
import {
  BatterStats,
  CareerSave,
  ExhibitionGameRecord,
  OffseasonStep8,
  PitcherStats,
  Player,
  SecondSpringCampLocation,
  SpringCampFocusProgram,
  SpringCampPracticeMatch,
  SpringCampState,
} from '../types/kbo';
import { ContractApprovalModal } from './ContractApprovalModal';
import { CountryFlag, NationalityBadge } from './CountryFlag';
import { MlbTeamLogo } from './MlbTeamLogo';
import { formatOverseasClubName, sanitizeOverseasDisplayText } from '../data/overseasLeagueBranding';
import { CampReportItem, SpringCampGameReportModal } from './SpringCampGameReportModal';
import { TeamLogo } from './TeamLogo';
import { PreseasonUniformReminder } from './UniformNumberBoard';
import { SpringCampDepartureAnimation, type SpringCampDepartureAnimationProps } from './SpringCampDepartureAnimation';
import { SpringCampEventCinematic, type SpringCampEventCinematicSpec } from './SpringCampEventCinematic';
import {
  loadSpringCampCinematicSettings,
  markDepartureCinematicPlayed,
  hasPlayedDepartureCinematic,
  preloadSpringCampCinematicAssets,
  prefersReducedMotion,
  saveSpringCampCinematicSettings,
  type SpringCampCinematicSettings,
} from './springCampCinematicShared';
import { resolveChampionshipClubTheme } from '../engine/championshipCinematicEngine';
import type { TransactionsSubTab } from './TransactionsView';

interface OffseasonFlowPanelProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNavigateTab: (
    tab: 'roster' | 'contracts' | 'draft' | 'finances' | 'analytics',
    contractsSubTab?: TransactionsSubTab
  ) => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const OffseasonFlowPanel: React.FC<OffseasonFlowPanelProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onNavigateTab,
  onSelectPlayer,
}) => {
  const currentStep: OffseasonStep8 = career.offseasonStep8 ?? 'SETTLEMENT';
  const completedSteps = new Set<OffseasonStep8>(career.completedOffseasonSteps8 ?? []);
  const currentMeta = OFFSEASON_8_STEPS.find((s) => s.id === currentStep) ?? OFFSEASON_8_STEPS[0];
  const readiness = useMemo(() => getOffseason8StepReadiness(career), [career]);

  const [campLocation, setCampLocation] = useState<NonNullable<SpringCampState['location']>>('일본 오키나와');
  const [campIntensity, setCampIntensity] = useState<SpringCampState['intensity']>('균형');
  const [campFocusProgram, setCampFocusProgram] = useState<SpringCampFocusProgram>('밸런스');
  const [secondCampLocation, setSecondCampLocation] =
    useState<SecondSpringCampLocation>('일본 오키나와 실전캠프');
  const [campSubTab, setCampSubTab] = useState<'camp1' | 'camp2' | 'exhibition'>('camp1');
  const [reportModal, setReportModal] = useState<{
    mode: 'camp2' | 'exhibition';
    items: CampReportItem[];
    initialIndex: number;
  } | null>(null);
  const [showAllExhibitions, setShowAllExhibitions] = useState(false);
  const [selectedProspects, setSelectedProspects] = useState<string[]>([]);
  const [salaryOffers, setSalaryOffers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [autoSavedStamp, setAutoSavedStamp] = useState<string | null>(null);
  const [pendingContract, setPendingContract] = useState<{
    preview: ContractCapPreviewResult;
    confirmLabel?: string;
    execute: () => void;
  } | null>(null);
  const [pendingRetireCeremony, setPendingRetireCeremony] = useState<{
    data: RetiredNumberCeremonyData;
    nextCareer: CareerSave;
    backupSnapshot: CareerSave;
    playerName: string;
    uniformNumber: number;
  } | null>(null);

  const standings = useMemo(
    () => computeStandings(career.gamesLedger, getActiveTeamIds(career)),
    [career]
  );
  const myStanding = standings.find((s) => s.teamId === career.playerTeamId);
  const cap = useMemo(() => computeSalaryCapSummary(career, career.playerTeamId), [career]);
  const analytics = useMemo(() => buildAnalyticsReport(career, career.playerTeamId), [career]);

  const retirementAlerts = useMemo(
    () => getRetirementCandidateAlerts(career, career.playerTeamId),
    [career]
  );
  const expiryAlerts = useMemo(
    () => getContractExpiryAlerts(career, career.playerTeamId),
    [career]
  );
  const faExpiryAlerts = useMemo(() => {
    const base = expiryAlerts.filter((e) => e.kind === 'FA 자격 만료');
    const seenIds = new Set(base.map((e) => e.player.id));
    const departed = getMyDepartedFaPlayers(career)
      .filter((item) => !seenIds.has(item.player.id))
      .map((item) => ({
        player: item.player,
        kind: 'FA 자격 만료' as const,
        faGrade: item.grade,
        endSeason: career.season,
        yearsRemaining: 0,
        annualSalaryLabel: `${(item.player.contract.annualSalary ?? 0).toFixed(2)}억 원`,
        note: `원소속 FA 자격 취득 (${item.grade}등급)`,
      }));
    return [...base, ...departed];
  }, [expiryAlerts, career]);
  const foreignExpiryAlerts = useMemo(
    () => expiryAlerts.filter((e) => e.kind === '외국인 계약 만료'),
    [expiryAlerts]
  );

  const markedForRelease = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === career.playerTeamId &&
            p.markedForOffseasonRelease &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '제외후보'
        )
        .sort((a, b) => a.ability - b.ability),
    [career.players, career.playerTeamId]
  );

  const topBatters = useMemo(
    () =>
      Object.values(career.players)
        .map((p) => ({
          player: p,
          bs: p.teamId === career.playerTeamId ? getPlayerSeasonBatterStats(p) : null,
        }))
        .filter((x): x is { player: Player; bs: BatterStats } => Boolean(x.bs && (x.bs.PA ?? 0) > 0))
        .sort(
          (a, b) =>
            (b.bs.HR ?? 0) * 3 + (b.bs.H ?? 0) - ((a.bs.HR ?? 0) * 3 + (a.bs.H ?? 0))
        )
        .slice(0, 3),
    [career.players, career.playerTeamId]
  );

  const topPitchers = useMemo(
    () =>
      Object.values(career.players)
        .map((p) => ({
          player: p,
          ps: p.teamId === career.playerTeamId ? getPlayerSeasonPitcherStats(p) : null,
        }))
        .filter((x): x is { player: Player; ps: PitcherStats } => Boolean(x.ps && (x.ps.outs ?? 0) > 0))
        .sort(
          (a, b) =>
            (b.ps.W ?? 0) * 4 + (b.ps.SV ?? 0) * 3 + (b.ps.outs ?? 0) / 30 -
            ((a.ps.W ?? 0) * 4 + (a.ps.SV ?? 0) * 3 + (a.ps.outs ?? 0) / 30)
        )
        .slice(0, 3),
    [career.players, career.playerTeamId]
  );

  const myCoaches = career.coaches[career.playerTeamId] ?? [];

  const { myNegotiationTargets, multiYearExcludedCount } = useMemo(() => {
    const isRolled =
      career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
    const targetSeason = isRolled
      ? career.season
      : career.phase === 'OFFSEASON' || career.phase === 'POSTSEASON'
      ? career.season + 1
      : career.season;

    const getEffectiveEnd = (pl: Player) => {
      const yrs = Math.max(1, pl.contract.years ?? 1);
      return Math.max(
        pl.contract.endSeason ?? 0,
        pl.contract.pendingExtension?.endSeason ?? 0,
        typeof pl.contract.startSeason === 'number' && pl.contract.startSeason > 0
          ? pl.contract.startSeason + yrs - 1
          : 0,
        typeof pl.signedAsFaSeason === 'number' && pl.signedAsFaSeason > 0
          ? pl.signedAsFaSeason + yrs - 1
          : 0
      );
    };

    const isGuaranteedMultiYear = (pl: Player) => {
      if (pl.contract.pendingExtension && pl.contract.pendingExtension.endSeason >= targetSeason) {
        return true;
      }
      if (pl.contract.status !== '확정') return false;
      const yrs = Math.max(1, pl.contract.years ?? 1);
      const effEnd = getEffectiveEnd(pl);
      const coversTarget =
        effEnd >= targetSeason ||
        (isRolled ? pl.contract.yearsRemaining >= 1 : pl.contract.yearsRemaining > 1);
      return coversTarget && (yrs >= 2 || typeof pl.signedAsFaSeason === 'number');
    };

    const needsRenewal = (pl: Player) =>
      isRolled
        ? pl.contract.status === '만료' ||
          pl.contract.yearsRemaining <= 0 ||
          getEffectiveEnd(pl) < targetSeason
        : pl.contract.status === '만료' ||
          pl.contract.yearsRemaining <= 1 ||
          getEffectiveEnd(pl) < targetSeason;

    const domesticActive = Object.values(career.players).filter(
      (p) =>
        p.teamId === career.playerTeamId &&
        p.category === '국내' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !isMilitaryServing(p.militaryStatus)
    );

    let excluded = 0;
    const targets: Player[] = [];
    for (const p of domesticActive) {
      if (isGuaranteedMultiYear(p)) {
        excluded += 1;
        continue;
      }
      // 연봉 협상 대상(만료·단년 재계약 대상) 또는 이번 오프시즌 단년 연봉 협상 완료자만 표시
      if (needsRenewal(p) || p.salaryNegotiationStatus === '협상완료') {
        targets.push(p);
      }
    }

    targets.sort((a, b) => {
      const aExp = needsRenewal(a) && a.salaryNegotiationStatus !== '협상완료' ? 1 : 0;
      const bExp = needsRenewal(b) && b.salaryNegotiationStatus !== '협상완료' ? 1 : 0;
      return bExp - aExp || b.ability - a.ability;
    });

    return {
      myNegotiationTargets: targets.slice(0, 12),
      multiYearExcludedCount: excluded,
    };
  }, [career.players, career.playerTeamId, career.phase, career.offseasonRolledOverSeason, career.season]);

  const myProspects = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === career.playerTeamId &&
            (p.rosterTier === '2군' || p.rosterTier === '육성') &&
            p.age <= 24
        )
        .sort((a, b) => b.potential - a.potential)
        .slice(0, 8),
    [career.players, career.playerTeamId]
  );

  const myProspectIdSet = useMemo(() => new Set(myProspects.map((p) => p.id)), [myProspects]);
  const validSelectedProspects = useMemo(
    () => selectedProspects.filter((id) => myProspectIdSet.has(id)),
    [selectedProspects, myProspectIdSet]
  );
  const isRolledOverEarly = career.offseasonRolledOverSeason === career.season;
  const campTargetSeason = isRolledOverEarly ? career.season : career.season + 1;
  const activeCamp =
    career.springCamp?.season === campTargetSeason ? career.springCamp : undefined;
  const isCampCompleted = Boolean(activeCamp?.campCompleted);
  const isSecondCampCompleted = isCampCompleted && Boolean(activeCamp?.secondCampCompleted);
  const MAX_EXHIBITION_GAMES = 16;
  const currentExhibitionGames = activeCamp?.exhibitionGames ?? [];
  const exhibitionGamesPlayed = currentExhibitionGames.length;
  const exhibitionCompleted = exhibitionGamesPlayed >= MAX_EXHIBITION_GAMES;
  const exhibitionRecord = useMemo(() => {
    let w = 0;
    let l = 0;
    let d = 0;
    for (const g of currentExhibitionGames) {
      if (g.result === '승') w++;
      else if (g.result === '패') l++;
      else d++;
    }
    return { w, l, d };
  }, [currentExhibitionGames]);

  const ceremonies = (career.retirementCeremonies ?? []).filter((c) => c.teamId === career.playerTeamId);
  const returnPool = (career.overseasReturnPool ?? []).filter((r) => !r.signed);

  const markAutoSaved = (msg?: string) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    setAutoSavedStamp(`자동 저장 완료 (${hh}:${mm}:${ss})`);
    if (msg) setFeedback(msg);
  };

  const goStep = (step: OffseasonStep8) => {
    const { nextCareer, backupSnapshot } = completeAndAdvanceOffseason8Step(career, step);
    onUpdateCareer(nextCareer, backupSnapshot);
    const meta = OFFSEASON_8_STEPS.find((s) => s.id === step);
    markAutoSaved(`${meta?.order ?? ''}. ${meta?.title ?? ''} 단계로 이동했습니다. (자동 저장됨)`);
  };

  const goNextStep = () => {
    const idx = OFFSEASON_8_STEPS.findIndex((s) => s.id === currentStep);
    if (idx >= 0 && idx < OFFSEASON_8_STEPS.length - 1) {
      goStep(OFFSEASON_8_STEPS[idx + 1].id);
    }
  };

  const handleBulkReleaseMarked = () => {
    const res = executeMarkedOffseasonReleases(career);
    if (res.error) {
      setFeedback(res.error);
      return;
    }
    onUpdateCareer(res.nextCareer, career);
    markAutoSaved(`정리 예정 선수 ${res.releasedNames.length}명 방출 처리 완료: ${res.releasedNames.join(', ')}`);
  };

  const toPracticeReportItem = (m: SpringCampPracticeMatch): CampReportItem => ({
    id: m.id,
    titleLabel: `2차 실전 캠프 ${m.matchNo}차전`,
    kindBadge: m.kind,
    opponentLabel: m.opponentLabel,
    opponentTeamId: m.opponentTeamId,
    isNpbOpponent: m.kind === 'NPB 평가전',
    myRuns: m.myRuns,
    oppRuns: m.oppRuns,
    result: m.result,
    date: m.date,
    pitcherSummary: m.pitcherLine,
    batterSummary: m.batterLine,
    fallbackNote: m.note,
    report: m.report,
  });

  const toExhibitionReportItem = (g: ExhibitionGameRecord): CampReportItem => ({
    id: g.id,
    titleLabel: `시범경기 ${g.gameNo}차전`,
    kindBadge: 'KBO 시범경기',
    opponentLabel: KBO_TEAMS[g.opponent].name,
    opponentTeamId: g.opponent,
    isNpbOpponent: false,
    myRuns: g.myRuns,
    oppRuns: g.oppRuns,
    result: g.result,
    date: g.date,
    mvpName: g.mvpName,
    pitcherSummary: g.starterLine,
    batterSummary: g.batterLine,
    fallbackNote: g.standoutNote,
    report: g.report,
  });

  // ── 스프링캠프 시네마틱 (기기별 설정 · 재생 큐 · 경기 리포트 지연 표시) ──
  type CineQueueItem =
    | { id: string; type: 'departure'; props: Omit<SpringCampDepartureAnimationProps, 'onComplete' | 'theme' | 'lite'> }
    | { id: string; type: 'event'; spec: SpringCampEventCinematicSpec };
  const [cineSettings, setCineSettings] = useState<SpringCampCinematicSettings>(() => loadSpringCampCinematicSettings());
  const [cineQueue, setCineQueue] = useState<CineQueueItem[]>([]);
  const [pendingReport, setPendingReport] = useState<typeof reportModal>(null);
  const [afterReportCine, setAfterReportCine] = useState<SpringCampEventCinematicSpec[]>([]);
  const cineTheme = useMemo(() => resolveChampionshipClubTheme(career.playerTeamId, career), [career.playerTeamId, career.expansion]);
  const cineTeamName = career.customTeamNames?.[career.playerTeamId]?.name ?? KBO_TEAMS[career.playerTeamId].name;
  const cineLite = cineSettings.lite || prefersReducedMotion();
  const updateCineSettings = (patch: Partial<SpringCampCinematicSettings>) => {
    setCineSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSpringCampCinematicSettings(next);
      return next;
    });
  };
  const enqueueCine = (items: CineQueueItem[]) => {
    if (items.length === 0) return;
    setCineQueue((q) => [...q, ...items]);
  };
  const shiftCine = React.useCallback(() => setCineQueue((q) => q.slice(1)), []);
  // 연출이 모두 끝난 뒤 기존 경기 리포트 표시
  React.useEffect(() => {
    if (cineQueue.length === 0 && pendingReport) {
      setReportModal(pendingReport);
      setPendingReport(null);
    }
  }, [cineQueue.length, pendingReport]);
  React.useEffect(() => {
    if (cineSettings.enabled) preloadSpringCampCinematicAssets(activeCamp?.location ?? campLocation);
  }, [cineSettings.enabled, activeCamp?.location, campLocation]);
  const showReportAfterCine = (report: NonNullable<typeof reportModal>, queued: CineQueueItem[]) => {
    if (queued.length === 0) {
      setReportModal(report);
      return;
    }
    setReportModal(null);
    setPendingReport(report);
    enqueueCine(queued);
  };
  const buildDepartureItem = (
    camp: SpringCampState,
    memberCount: number
  ): CineQueueItem | null => {
    if (!camp.location) return null;
    const focusMeta = SPRING_CAMP_FOCUS_PROGRAMS.find((fp) => fp.id === (camp.focusProgram ?? '밸런스'));
    const manager = (career.coaches[career.playerTeamId] ?? []).find((co) => co.role === '감독');
    // 직전 시즌 성적 기반 출국 헤드라인 (기록 조회만 · 상태 변경 없음)
    const storyline = (() => {
      const myTeam = career.playerTeamId;
      const hist = (career.seasonHistory ?? []).filter((h) => h.playerTeamId === myTeam);
      const last = hist.find((h) => h.season === camp.season - 1);
      const settle = career.lastCompletedSeasonSettlement?.season === camp.season - 1 ? career.lastCompletedSeasonSettlement : null;
      const rank = last?.playerTeamRank ?? settle?.myRank ?? null;
      const champion = last ? last.koreanSeriesChampionTeamId : settle?.championTeamId ?? null;
      if (rank == null && champion == null) {
        return career.expansion && (myTeam as string) === '신생' ? { tag: '신생 구단', headline: '창단 첫 도전의 시작' } : null;
      }
      if (champion === myTeam) {
        let streak = 1;
        for (let s = camp.season - 2; hist.some((h) => h.season === s && h.koreanSeriesChampionTeamId === myTeam); s--) streak++;
        return { tag: '디펜딩 챔피언', headline: `${streak + 1}연패 도전` };
      }
      if (last?.runnerUpTeamId === myTeam) return { tag: '지난 시즌 준우승', headline: '정상 재도전' };
      if (rank === 1) return { tag: '정규시즌 1위', headline: '통합 우승 정조준' };
      if (rank != null && rank <= 5) return { tag: `지난 시즌 ${rank}위`, headline: '가을야구 그 이상을 향해' };
      if (rank != null && rank <= 8) return { tag: `지난 시즌 ${rank}위`, headline: '가을야구 복귀를 노린다' };
      if (rank != null) return { tag: `지난 시즌 ${rank}위`, headline: '명예 회복 · 반등을 노린다' };
      return null;
    })();
    return {
      id: `dep-${camp.season}-${Date.now()}`,
      type: 'departure',
      props: {
        teamId: career.playerTeamId,
        teamName: cineTeamName,
        season: camp.season,
        location: camp.location,
        intensity: camp.intensity,
        focusLabel: focusMeta?.label ?? camp.focusProgram ?? '밸런스',
        memberCount,
        invitedProspectCount: camp.invitedProspectIds?.length ?? 0,
        managerName: manager?.name ?? null,
        storyline,
      },
    };
  };
  const campEndSpecs = (camp: SpringCampState): SpringCampEventCinematicSpec[] => {
    const matches = camp.practiceMatches ?? [];
    return [
      {
        kind: 'campEnd',
        wins: matches.filter((m) => m.result === '승').length,
        losses: matches.filter((m) => m.result === '패').length,
        draws: matches.filter((m) => m.result === '무').length,
        pitcherMvp: camp.pitcherMvp,
        batterMvp: camp.batterMvp,
        firstLocation: camp.location ?? '',
        secondLocation: camp.secondCampLocation,
      },
      { kind: 'returnHome', fromLocation: camp.secondCampLocation ?? camp.location ?? '' },
    ];
  };

  const handleRunCamp = () => {
    try {
      const campMemberCount =
        Object.values(career.players).filter(
          (pl) => pl.teamId === career.playerTeamId && pl.rosterTier === '1군'
        ).length + validSelectedProspects.length;
      const { nextCareer, backupSnapshot } = runSpringCamp(
        career,
        campLocation,
        campIntensity,
        validSelectedProspects,
        { focusProgram: campFocusProgram }
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      // 1차 캠프 출국 시네마틱 (시즌 · 구단별 1회 자동 재생 · 설정에서 끄기 가능)
      const depKey = nextCareer.springCamp ? `${career.playerTeamId}-${nextCareer.springCamp.season}` : '';
      if (cineSettings.enabled && nextCareer.springCamp && !hasPlayedDepartureCinematic(depKey)) {
        const dep = buildDepartureItem(nextCareer.springCamp, campMemberCount);
        if (dep) {
          enqueueCine([dep]);
          markDepartureCinematicPlayed(depKey);
        }
      }
      markAutoSaved(nextCareer.springCamp?.summaryNote ?? '1차 스프링캠프를 완료했습니다.');
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : '스프링캠프 실행 오류');
    }
  };

  const handlePlayNextSecondCampMatch = () => {
    try {
      const chosenLoc = activeCamp?.secondCampLocation ?? secondCampLocation;
      const prevPlayed = activeCamp?.practiceMatches?.length ?? 0;
      const wasCompleted = Boolean(activeCamp?.secondCampCompleted);
      const { nextCareer, backupSnapshot, playedMatch } = playNextSecondCampMatch(career, chosenLoc);
      onUpdateCareer(nextCareer, backupSnapshot);
      markAutoSaved(
        `${playedMatch.matchNo}차전 (${playedMatch.kind}) ${playedMatch.myRuns}:${playedMatch.oppRuns} (${playedMatch.result}) 완료`
      );
      const queued: CineQueueItem[] = [];
      if (cineSettings.enabled) {
        if (prevPlayed === 0 && activeCamp?.location) {
          queued.push({
            id: `move-${Date.now()}`,
            type: 'event',
            spec: {
              kind: 'secondCampMove',
              fromLocation: activeCamp.location,
              toLocation: chosenLoc,
              matchTypeLabel: SECOND_SPRING_CAMP_LOCATIONS.find((l) => l.id === chosenLoc)?.matchTypeLabel,
            },
          });
        }
        queued.push({ id: `match-${playedMatch.id}`, type: 'event', spec: { kind: 'matchOpening', match: playedMatch } });
        if (!wasCompleted && nextCareer.springCamp?.secondCampCompleted) setAfterReportCine(campEndSpecs(nextCareer.springCamp));
      }
      showReportAfterCine({ mode: 'camp2', items: [toPracticeReportItem(playedMatch)], initialIndex: 0 }, queued);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : '2차 실전 캠프 경기 진행 오류');
    }
  };

  const handleRunSecondCamp = () => {
    try {
      const chosenLoc = activeCamp?.secondCampLocation ?? secondCampLocation;
      const prevCount = activeCamp?.practiceMatches?.length ?? 0;
      const wasCompleted = Boolean(activeCamp?.secondCampCompleted);
      const { nextCareer, backupSnapshot } = runSecondSpringCamp(career, chosenLoc);
      onUpdateCareer(nextCareer, backupSnapshot);
      markAutoSaved(nextCareer.springCamp?.secondCampSummaryNote ?? '2차 실전 캠프를 완료했습니다.');
      const played = (nextCareer.springCamp?.practiceMatches ?? []).slice(prevCount);
      if (played.length > 0) {
        const queued: CineQueueItem[] = [];
        if (cineSettings.enabled) {
          if (prevCount === 0 && activeCamp?.location) {
            queued.push({
              id: `move-${Date.now()}`,
              type: 'event',
              spec: {
                kind: 'secondCampMove',
                fromLocation: activeCamp.location,
                toLocation: chosenLoc,
                matchTypeLabel: SECOND_SPRING_CAMP_LOCATIONS.find((l) => l.id === chosenLoc)?.matchTypeLabel,
              },
            });
          }
          queued.push({ id: `match-${played[0].id}`, type: 'event', spec: { kind: 'matchOpening', match: played[0] } });
          if (!wasCompleted && nextCareer.springCamp?.secondCampCompleted) setAfterReportCine(campEndSpecs(nextCareer.springCamp));
        }
        showReportAfterCine({ mode: 'camp2', items: played.map(toPracticeReportItem), initialIndex: 0 }, queued);
      }
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : '2차 실전 캠프 실행 오류');
    }
  };

  const handleExhibition = (requestedCount = 1) => {
    const remaining = Math.max(0, MAX_EXHIBITION_GAMES - exhibitionGamesPlayed);
    if (remaining <= 0) return;
    const batch = Math.min(requestedCount, remaining);
    const prevLen = exhibitionGamesPlayed;
    const { nextCareer, backupSnapshot } = playExhibitionGames(career, batch);
    onUpdateCareer(nextCareer, backupSnapshot);
    markAutoSaved(`시범경기 ${batch}경기를 완료했습니다. 공식 ${career.totalRegularGames}경기 기록에는 합산되지 않습니다.`);
    const newlyPlayed = (nextCareer.springCamp?.exhibitionGames ?? []).slice(prevLen);
    if (newlyPlayed.length > 0) {
      setReportModal({
        mode: 'exhibition',
        items: newlyPlayed.map(toExhibitionReportItem),
        initialIndex: 0,
      });
    }
  };

  const handleSalaryOffer = (playerId: string, fallbackDemand: number) => {
    const raw = salaryOffers[playerId];
    const amt = raw ? Number(raw) : fallbackDemand;
    if (!Number.isFinite(amt) || amt <= 0) return;
    const target = career.players[playerId];
    if (!target) return;
    const preview = previewContractSalaryCapImpact(career, {
      title: `${target.name} 차기 시즌 연봉 협상 승인 (연봉 ${amt.toFixed(2)}억 원)`,
      beforeOverride: cap,
      items: [
        {
          existingPlayerId: target.id,
          playerName: target.name,
          category: '국내',
          years: 1,
          annualSalaryBillion: amt,
          signingBonusBillion: 0,
          cashRequiredNowBillion: 0,
        },
      ],
    });
    setPendingContract({
      preview,
      confirmLabel: '단장 승인 · 연봉 제안 확정',
      execute: () => {
        try {
          const res = negotiateDomesticSalary(career, playerId, amt);
          onUpdateCareer(res.nextCareer, res.backupSnapshot);
          markAutoSaved(res.message);
        } catch (e) {
          setFeedback(e instanceof Error ? e.message : '협상 오류');
        }
      },
    });
  };

  const handleOpenNextSeason = () => {
    if (!readiness.canApproveNextSeason) {
      setFeedback(`필수 점검 항목 미완료: ${readiness.blockingReasons.join(' / ')}`);
      return;
    }
    try {
      const { nextCareer, backupSnapshot } = approveAndStartNextSeasonFromOffseason(career);
      onUpdateCareer(nextCareer, backupSnapshot);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : '차기 시즌 개막 처리 오류');
    }
  };

  const isRolledOver = career.offseasonRolledOverSeason === career.season;
  const nextSeasonNum = isRolledOver ? career.season : career.season + 1;
  const settledSeasonNum = isRolledOver
    ? career.lastCompletedSeasonSettlement?.season ?? career.season - 1
    : career.season;
  const settlementSnap = career.lastCompletedSeasonSettlement;
  const nextCapManwon = getAnnualKboCapManwon(nextSeasonNum);
  const nextFloorManwon = getAnnualKboFloorManwon(nextSeasonNum);

  return (
    <div className="bg-white dark:bg-slate-900 border team-accent-border rounded-xl p-5 space-y-5">
      {cineQueue[0]?.type === 'departure' && (
        <SpringCampDepartureAnimation
          key={cineQueue[0].id}
          {...cineQueue[0].props}
          theme={cineTheme}
          lite={cineLite}
          onComplete={shiftCine}
        />
      )}
      {cineQueue[0]?.type === 'event' && (
        <SpringCampEventCinematic
          key={cineQueue[0].id}
          spec={cineQueue[0].spec}
          teamId={career.playerTeamId}
          teamName={cineTeamName}
          season={activeCamp?.season ?? career.season}
          theme={cineTheme}
          lite={cineLite}
          onComplete={shiftCine}
        />
      )}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold team-accent-text">
            <span>
              {nextSeasonNum} 시즌 오프시즌 단장실 8단계 ({currentMeta.order}/8)
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                currentMeta.isRequired
                  ? 'team-accent-badge'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {currentMeta.isRequired ? '필수 업무' : '선택 업무'}
            </span>
            <span className="font-mono-stats text-[11px] text-slate-500 dark:text-slate-400">
              필수 완료 {readiness.requiredCompletedCount}/{readiness.requiredTotalCount}
            </span>
            {autoSavedStamp && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                <Save className="w-3 h-3" />
                {autoSavedStamp}
              </span>
            )}
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
            {currentMeta.order}. {currentMeta.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{currentMeta.description}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {currentStep !== 'NEXT_SEASON_START' ? (
            <button
              type="button"
              onClick={goNextStep}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg team-accent-btn text-xs font-bold cursor-pointer"
            >
              <span>이 단계 완료 · 다음 단계</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenNextSeason}
              disabled={!readiness.canApproveNextSeason}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{nextSeasonNum}시즌 개막 최종 승인</span>
            </button>
          )}
        </div>
      </div>

      {/* 8-Step Horizontal Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
        {OFFSEASON_8_STEPS.map((st) => {
          const isActive = st.id === currentStep;
          const isDone = completedSteps.has(st.id);
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => goStep(st.id)}
              className={`text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                isActive
                  ? 'team-accent-bg border-transparent font-bold shadow-xs'
                  : isDone
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25 text-slate-800 dark:text-slate-200'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-stats text-[10px]">
                  {st.order}. {st.isRequired ? '' : '선택'}
                </span>
                {isDone && <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />}
              </div>
              <div className="truncate mt-0.5 font-semibold">{st.shortTitle}</div>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="text-xs px-3.5 py-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200">
          {feedback}
        </div>
      )}

      {/* Step Body */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
        {/* 1. 시즌 결산 */}
        {currentStep === 'SETTLEMENT' && (
          <div className="space-y-4 text-xs">
            <SeasonMagazineButton career={career} onSelectPlayer={onSelectPlayer} label={`${settledSeasonNum} 시즌 결산 매거진 보기`} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{settledSeasonNum} 정규시즌 최종 순위</div>
                <div className="text-lg font-black font-mono-stats text-slate-900 dark:text-white mt-1">
                  {myStanding
                    ? `${myStanding.rank}위 · ${myStanding.wins}승 ${myStanding.losses}패 ${myStanding.draws}무`
                    : settlementSnap?.myRank
                    ? `${settlementSnap.myRank}위 · ${settlementSnap.myWins}승 ${settlementSnap.myLosses}패 ${settlementSnap.myDraws}무`
                    : '집계 완료'}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  한국시리즈 우승:{' '}
                  {career.postseason?.champion
                    ? KBO_TEAMS[career.postseason.champion].name
                    : settlementSnap?.championTeamId
                    ? KBO_TEAMS[settlementSnap.championTeamId].name
                    : '미확정'}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{settledSeasonNum} 시즌 재정 결산 (수익 · 지출)</div>
                <div className="text-lg font-black font-mono-stats text-slate-900 dark:text-white mt-1">
                  +{(myStanding ? career.finances.seasonRevenueBillion : settlementSnap?.seasonRevenueBillion ?? career.finances.seasonRevenueBillion).toFixed(1)}억 / -
                  {(myStanding ? career.finances.seasonExpenseBillion : settlementSnap?.seasonExpenseBillion ?? career.finances.seasonExpenseBillion).toFixed(1)}억
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  보유 현금: {(career.finances.cashBalanceBillion ?? 0).toFixed(1)}억 원
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{nextSeasonNum} 경쟁균형세 (샐러리캡)</div>
                <div className="text-lg font-black font-mono-stats text-slate-900 dark:text-white mt-1">
                  {cap.teamTop40PayrollBillion.toFixed(2)}억 / {formatManwonKorean(cap.capManwon)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {cap.overCapBillion > 0
                    ? `초과 +${cap.overCapBillion.toFixed(2)}억 · 제재금 ${cap.luxuryTaxBillion.toFixed(2)}억 (${cap.luxuryTaxRatePct}%)`
                    : cap.floorEnabled && cap.underFloorBillion > 0
                    ? `하한 미달 -${cap.underFloorBillion.toFixed(2)}억 · 제재금 ${cap.floorPenaltyBillion.toFixed(2)}억`
                    : '상·하한 기준 이내 건전 운영'}
                </div>
              </div>
            </div>

            {/* 주요 선수 성적 요약 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                  우리 구단 {settledSeasonNum} 주요 타자 성적
                </div>
                {topBatters.length === 0 && (settlementSnap?.topBatters?.length ?? 0) === 0 ? (
                  <p className="text-slate-500">집계된 타자 시즌 기록이 없습니다.</p>
                ) : topBatters.length > 0 ? (
                  <div className="space-y-1.5">
                    {topBatters.map(({ player: b, bs }) => {
                      const avg = calcAVG(bs.H, bs.AB);
                      const posDisplay = b.role === '타자' ? b.position : (b.twoWaySecondaryPosition ?? 'DH');
                      return (
                        <div key={b.id} className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onSelectPlayer?.(b.id)}
                            className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                          >
                            <CountryFlag nationality={b.nationality ?? '한국'} size="xs" />
                            <span>{b.name}</span>
                            <span className="text-[11px] font-normal text-slate-500">({posDisplay})</span>
                          </button>
                          <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                            타율 {avg !== null ? avg.toFixed(3) : '-'} · {bs.HR ?? 0}홈런 ·{' '}
                            {bs.RBI ?? 0}타점
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(settlementSnap?.topBatters ?? []).map((b) => (
                      <div key={b.playerId} className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer?.(b.playerId)}
                          className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                        >
                          <CountryFlag nationality={b.nationality ?? '한국'} size="xs" />
                          <span>{b.name}</span>
                          <span className="text-[11px] font-normal text-slate-500">({b.position})</span>
                        </button>
                        <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                          타율 {b.avg} · {b.hr}홈런 · {b.rbi}타점
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                  우리 구단 {settledSeasonNum} 주요 투수 성적
                </div>
                {topPitchers.length === 0 && (settlementSnap?.topPitchers?.length ?? 0) === 0 ? (
                  <p className="text-slate-500">집계된 투수 시즌 기록이 없습니다.</p>
                ) : topPitchers.length > 0 ? (
                  <div className="space-y-1.5">
                    {topPitchers.map(({ player: pt, ps }) => {
                      const era = calcERA(ps.ER, ps.outs);
                      const posDisplay = pt.role === '투수' ? pt.position : (pt.twoWaySecondaryPosition ?? 'SP');
                      return (
                        <div key={pt.id} className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => onSelectPlayer?.(pt.id)}
                            className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                          >
                            <CountryFlag nationality={pt.nationality ?? '한국'} size="xs" />
                            <span>{pt.name}</span>
                            <span className="text-[11px] font-normal text-slate-500">({posDisplay})</span>
                          </button>
                          <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                            ERA {era !== null ? era.toFixed(2) : '-'} · {ps.W ?? 0}승{' '}
                            {ps.L ?? 0}패 {ps.SV ? `${ps.SV}세` : ''} ·{' '}
                            {formatIP(ps.outs ?? 0)}이닝
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(settlementSnap?.topPitchers ?? []).map((pt) => (
                      <div key={pt.playerId} className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer?.(pt.playerId)}
                          className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                        >
                          <CountryFlag nationality={pt.nationality ?? '한국'} size="xs" />
                          <span>{pt.name}</span>
                          <span className="text-[11px] font-normal text-slate-500">({pt.position})</span>
                        </button>
                        <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                          ERA {pt.era} · {pt.w}승 {pt.l}패 {pt.sv ? `${pt.sv}세` : ''} · {pt.ip}이닝
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. 구단주 평가 */}
        {currentStep === 'OWNER_EVAL' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  구단주 단장 평가: {career.ownerEval?.lastSeasonGrade ?? 'B'}등급 · 신뢰도{' '}
                  {career.ownerEval?.ownerTrust ?? 68}/100 ·{' '}
                  <span className={career.ownerEval?.isFired ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'}>
                    {career.ownerEval?.isFired ? '단장 경질 통보' : '단장 유임 확정'}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">
                  {career.ownerEval?.evaluationComment ??
                    '시즌 최종 성적과 재정·육성 성과를 바탕으로 단장 유임 및 차기 시즌 목표가 확정되었습니다.'}
                </p>
                <div className="text-[11px] text-slate-500 mt-1.5">
                  현재 목표: <strong className="text-slate-800 dark:text-slate-200">{career.ownerEval?.targetRankLabel ?? '포스트시즌 진출'}</strong>
                </div>
              </div>
              <div className="text-right font-mono-stats shrink-0">
                <div className="text-slate-500">{nextSeasonNum}시즌 구단주 예산 한도</div>
                <div className="text-base font-black text-indigo-600 dark:text-indigo-400">
                  {(career.finances.ownerBudgetCapBillion ?? 135).toFixed(0)}억 원
                </div>
              </div>
            </div>

            {/* 단장 재계약 / 계약 연장 승인 카드 (사용자 승인 필수) */}
            {career.gmCareer?.pendingExtensionOffer && (
              <div className="p-4 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-300 dark:border-indigo-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-indigo-800 dark:text-indigo-200">
                      구단주 단장 {career.gmCareer.pendingExtensionOffer.offerType === '재계약' ? '재계약' : '계약 연장'} 제안 ({career.gmCareer.pendingExtensionOffer.contractYears}년 · ~{career.gmCareer.pendingExtensionOffer.season + career.gmCareer.pendingExtensionOffer.contractYears - 1}시즌)
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      {career.gmCareer.pendingExtensionOffer.message} · 운영 예산 {career.gmCareer.pendingExtensionOffer.budgetBillion}억 원 · 목표: {career.gmCareer.pendingExtensionOffer.targetRankLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const res = respondToGmExtensionOffer(career, true);
                          onUpdateCareer(res.nextCareer, res.backupSnapshot);
                          markAutoSaved(res.message);
                        } catch (err) {
                          setFeedback(err instanceof Error ? err.message : '단장 연장 수락 오류');
                        }
                      }}
                      className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      계약 연장 승인
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const res = respondToGmExtensionOffer(career, false);
                          onUpdateCareer(res.nextCareer, res.backupSnapshot);
                          markAutoSaved(res.message);
                        } catch (err) {
                          setFeedback(err instanceof Error ? err.message : '단장 연장 거절 오류');
                        }
                      }}
                      className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                    >
                      거절
                    </button>
                  </div>
                </div>
              </div>
            )}

            {(career.ownerEval?.isFired || career.gmCareer?.employmentStatus === '무직' || (career.gmJobOffers ?? []).length > 0) && (
              <div className={`p-4 rounded-lg border space-y-3 ${
                career.ownerEval?.isFired || career.gmCareer?.employmentStatus === '무직'
                  ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`flex items-center gap-2 font-bold ${
                    career.ownerEval?.isFired || career.gmCareer?.employmentStatus === '무직'
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-slate-900 dark:text-white'
                  }`}>
                    <ShieldAlert className="w-4 h-4" />
                    <span>
                      {career.ownerEval?.isFired || career.gmCareer?.employmentStatus === '무직'
                        ? '무직/경질 상태 — 타 구단 신임 단장 이직 제안 (세계관·리그 기록 유지)'
                        : '타 구단 단장 영입 제안 (사용자 승인 후 이직 확정)'}
                    </span>
                  </div>
                  {(career.ownerEval?.isFired || career.gmCareer?.employmentStatus === '무직') && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = refreshUnemployedGmJobOffers(career);
                        onUpdateCareer(res.nextCareer, res.backupSnapshot);
                        markAutoSaved(`타 구단 영입 제안 ${res.offers.length}건을 수신했습니다.`);
                      }}
                      className="px-2.5 py-1 rounded border border-rose-400/60 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-600 hover:text-white cursor-pointer"
                    >
                      신규 구단 제안 탐색
                    </button>
                  )}
                </div>
                {(career.gmJobOffers ?? []).length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    현재 도착한 제안이 없습니다. 위 버튼으로 타 구단 영입 제안을 탐색하세요.
                  </p>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(career.gmJobOffers ?? []).map((offer) => (
                    <div
                      key={offer.id}
                      className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <TeamLogo teamId={offer.teamId} size="sm" />
                            <span className="font-bold text-slate-900 dark:text-white">
                              {KBO_TEAMS[offer.teamId].name}
                            </span>
                          </div>
                          {offer.ownerPersonality && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-[10px] font-bold">
                              {offer.ownerPersonality}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">{offer.pitchMessage}</p>
                        <div className="text-[11px] font-mono-stats text-slate-700 dark:text-slate-300 space-y-0.5">
                          <div>계약 {offer.contractYears}년 · 예산 {offer.budgetBillion}억 원 · 목표 {offer.targetRankLabel}</div>
                          {(offer.currentPowerOvr || offer.prevSeasonRank) && (
                            <div className="text-slate-500">
                              현재 전력 OVR {offer.currentPowerOvr ?? '-'}
                              {offer.prevSeasonRank ? ` · 직전 ${offer.prevSeasonRank}위` : ''}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            ensureGmCareerState(career);
                            const { nextCareer, backupSnapshot } = acceptGmJobOffer(career, offer.id);
                            onUpdateCareer(nextCareer, backupSnapshot);
                            markAutoSaved(`${KBO_TEAMS[offer.teamId].name} 신임 단장으로 취임했습니다!`);
                          } catch (err) {
                            setFeedback(err instanceof Error ? err.message : '구단 이직 처리 중 오류가 발생했습니다.');
                          }
                        }}
                        className="w-full py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                      >
                        단장직 수락 · 구단 이직
                      </button>
                    </div>
                  ))}
                </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. 감독·코치 인사 */}
        {currentStep === 'COACH_STAFF' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
              <div>
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>현재 등록 코칭스태프 {myCoaches.length}명</span>
                  {readiness.hasManager ? (
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">감독 선임 완료</span>
                  ) : (
                    <span className="text-[11px] text-rose-600 font-bold">감독 공석 (필수 선임 필요)</span>
                  )}
                </div>
                <p className="text-slate-500 mt-1">
                  감독과 투수·타격·배터리·수비 코치의 유임, 경질, FA 코치 신규 영입을 결정합니다.
                </p>
                {COACH_ROLES.some((r) => !myCoaches.some((c) => c.role === r)) && (
                  <p className="mt-1 font-bold text-amber-700 dark:text-amber-300">
                    공석: {COACH_ROLES.filter((r) => !myCoaches.some((c) => c.role === r)).join(', ')} (감독 외에는 개막까지 비워 두면 FA 코치가 합류합니다)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('contracts', 'coaches')}
                className="px-3.5 py-2 rounded-lg team-accent-btn font-bold shrink-0 cursor-pointer"
              >
                감독·코치 인사 관리 열기
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {myCoaches.map((c) => {
                const isMgr = c.role === '감독';
                return (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg border team-accent-border bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between gap-1.5"
                    style={{ borderTopWidth: '3px', borderTopColor: 'var(--team-primary)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded ${
                          isMgr ? 'team-accent-bg' : 'team-accent-badge'
                        }`}
                      >
                        {c.role}
                      </span>
                      <span className="font-mono-stats text-[11px] font-bold team-accent-text">
                        역량 {c.ability}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <CountryFlag nationality={c.nationality ?? '한국'} size="xs" />
                      <span>{c.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      잔여 {c.contractYears}년 · 연봉 {c.annualSalaryBillion.toFixed(1)}억
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. 선수단 정리 (은퇴 예정 · 은퇴식 · 정리 예정 방출 · 보류선수) */}
        {currentStep === 'ROSTER_CLEANUP' && (
          <div className="space-y-4 text-xs">
            {/* 은퇴 예정 선수 자동 알림 */}
            <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  <span>은퇴 예정 · 검토 선수 알림 ({retirementAlerts.length}명)</span>
                </div>
                <span className="text-[11px] text-slate-500">다음 시즌 전환 시 자동 은퇴 심사 대상</span>
              </div>
              {retirementAlerts.length === 0 ? (
                <p className="text-slate-500">현재 은퇴 가능성이 높은 베테랑 선수가 없습니다.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {retirementAlerts.map((item) => (
                    <div
                      key={item.player.id}
                      className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer?.(item.player.id)}
                          className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                        >
                          <CountryFlag nationality={item.player.nationality ?? '한국'} size="xs" />
                          <span>{item.player.name}</span>
                          <span className="text-[11px] font-normal text-slate-500">
                            ({item.player.position} · {item.player.age}세 · OVR {item.player.ability})
                          </span>
                        </button>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{item.reason}</div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded font-bold text-[10px] ${
                          item.level === '은퇴 유력'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.level} {item.probabilityPct}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 정리 예정 방출 대상 */}
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <UserMinus className="w-4 h-4 text-rose-500" />
                  <span>정리 예정 지정 선수 ({markedForRelease.length}명)</span>
                </div>
                <div className="flex items-center gap-2">
                  {markedForRelease.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkReleaseMarked}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                    >
                      정리 예정 {markedForRelease.length}명 일괄 방출
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('roster')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
                  >
                    보류선수·방출 관리 이동
                  </button>
                </div>
              </div>
              {markedForRelease.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {markedForRelease.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px]"
                    >
                      <CountryFlag nationality={p.nationality ?? '한국'} size="xs" />
                      {p.name} ({p.position} · {p.age}세)
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500">미리 지정된 방출 예정 선수가 없습니다. 필요 시 선수단 관리에서 지정할 수 있습니다.</p>
              )}
            </div>

            {/* 프랜차이즈 스타 은퇴식 */}
            {ceremonies.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>프랜차이즈 스타 공식 은퇴식 ({ceremonies.length}명)</span>
                </div>
                {ceremonies.map((c) => {
                  const retiredP = career.players[c.playerId];
                  const review = retiredP ? evaluateRetiredNumberReview(career, retiredP) : null;
                  const canRetireNum = review ? review.eligible : true;
                  return (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{c.ceremonyHeadline}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{c.careerSummary}</div>
                      {review && (
                        <div className="text-[10px] font-mono-stats mt-1 text-slate-500 dark:text-slate-400">
                          영구결번 심사:{' '}
                          <span className={review.isOneClubMan === false ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                            {review.isOneClubMan === false ? '타구단 이적(기준 미달)' : 'KBO 원클럽맨 ✓'}
                          </span>{' '}
                          · 통산 WAR {(review.careerWar ?? 0).toFixed(1)}/{RETIRED_NUMBER_MIN_CAREER_WAR.toFixed(1)} · 구단 {review.tenureSeasons ?? 0}/{RETIRED_NUMBER_MIN_CLUB_TENURE}~10시즌 →{' '}
                          <span className={review.eligible ? 'font-bold text-amber-700 dark:text-amber-300' : 'text-slate-500'}>
                            {review.verdict}
                          </span>
                        </div>
                      )}
                    </div>
                    {c.acknowledged ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                        은퇴식 완료 {c.numberRetired ? `(영구결번 #${c.uniformNumber})` : ''}
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          title={
                            canRetireNum
                              ? '영구결번 심사 기준 충족 (KBO 원클럽맨 · WAR 60+ · 구단 9~10시즌+)'
                              : review?.isOneClubMan === false
                              ? 'KBO 타 구단 이적 이력이 있어 심사 기준 미달 — 단장 직권으로 지정할 수 있습니다'
                              : `영구결번 공식 기준(KBO 원클럽맨 · 통산 WAR ${RETIRED_NUMBER_MIN_CAREER_WAR}+ · 구단 ${RETIRED_NUMBER_MIN_CLUB_TENURE}~10시즌+) 미달 — 단장 직권으로 지정할 수 있습니다`
                          }
                          onClick={() => {
                            try {
                              const { nextCareer, backupSnapshot } = acknowledgeRetirementCeremony(career, c.id, true, !canRetireNum);
                              const updatedCer = (nextCareer.retirementCeremonies ?? []).find((x) => x.id === c.id);
                              const resolvedUniformNum =
                                updatedCer?.uniformNumber ??
                                (c.uniformNumber !== undefined && c.uniformNumber <= 99
                                  ? c.uniformNumber
                                  : career.players[c.playerId]?.uniformNumber);
                              if (resolvedUniformNum === undefined || resolvedUniformNum > 99) {
                                throw new Error('정식 등번호(0~99)가 없어 영구결번 지정이 불가합니다.');
                              }
                              const ceremonyData = buildRetiredNumberCeremonyData(career, {
                                teamId: c.teamId,
                                uniformNumber: resolvedUniformNum,
                                playerName: c.playerName,
                                position: c.position,
                                retiredSeason: c.season,
                                careerSummary: c.careerSummary,
                                playerId: c.playerId,
                              });
                              setPendingRetireCeremony({
                                data: ceremonyData,
                                nextCareer,
                                backupSnapshot,
                                playerName: c.playerName,
                                uniformNumber: resolvedUniformNum,
                              });
                            } catch (err) {
                              setFeedback(err instanceof Error ? err.message : '영구결번 지정 불가');
                            }
                          }}
                          className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                        >
                          {canRetireNum ? '은퇴식 + 영구결번' : '은퇴식 + 영구결번 (단장 직권)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const { nextCareer, backupSnapshot } = acknowledgeRetirementCeremony(career, c.id, false);
                              onUpdateCareer(nextCareer, backupSnapshot);
                              markAutoSaved(`${c.playerName} 공식 은퇴식을 거행했습니다.`);
                            } catch (err) {
                              setFeedback(err instanceof Error ? err.message : '은퇴식 처리 불가');
                            }
                          }}
                          className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                        >
                          은퇴식만 진행
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. 선수 계약 (FA 만료 · 외국인 계약 · 연봉 협상) */}
        {currentStep === 'PLAYER_CONTRACTS' && (
          <div className="space-y-4 text-xs">
            {/* FA & 외국인 계약 만료 알림 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>FA 계약 만료 예정 ({faExpiryAlerts.length}명)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('contracts', 'fa')}
                    className="text-indigo-600 dark:text-indigo-400 font-bold cursor-pointer"
                  >
                    FA 협상 열기 →
                  </button>
                </div>
                {faExpiryAlerts.length === 0 ? (
                  <p className="text-slate-500">이번 오프시즌 FA 자격 만료 예정 선수가 없습니다.</p>
                ) : (
                  <div className="space-y-1.5">
                    {faExpiryAlerts.slice(0, 5).map((item) => (
                      <div key={item.player.id} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer?.(item.player.id)}
                          className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                        >
                          <CountryFlag nationality={item.player.nationality ?? '한국'} size="xs" />
                          <span>{item.player.name}</span>
                          <span className="text-[10px] font-semibold text-rose-600">FA {item.faGrade}등급</span>
                        </button>
                        <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                          {item.annualSalaryLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/40 dark:bg-sky-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>외국인·아시아쿼터 재계약 / 계약 해지 ({foreignExpiryAlerts.length}명)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('contracts', 'foreign')}
                    className="text-indigo-600 dark:text-indigo-400 font-bold cursor-pointer"
                  >
                    외국인 시장 열기 →
                  </button>
                </div>
                {(() => {
                  const myMlbExports = (career.mlbExports ?? []).filter(
                    (e) =>
                      (e.exportRoute === '외국인역수출' ||
                        e.exportRoute === '아시아쿼터역수출') &&
                      e.fromKboTeamId === career.playerTeamId &&
                      e.seasonExported >= career.season
                  );
                  if (myMlbExports.length === 0) return null;
                  return (
                    <div className="p-2 rounded bg-indigo-100/70 dark:bg-indigo-950/50 border border-indigo-300/70 dark:border-indigo-700 text-[11px] text-indigo-800 dark:text-indigo-200 font-semibold">
                      APB · JPB 해외 이탈:{' '}
                      {myMlbExports
                        .map((e) =>
                          e.targetLeague === 'NPB' || e.contractTier === 'NPB계약'
                            ? `${e.playerName} → ${formatOverseasClubName(e.mlbTeam)} (JPB ${e.contractYears}년 $${e.guaranteedUsdMillions}M)`
                            : e.contractTier === '마이너계약'
                            ? `${e.playerName} → ${formatOverseasClubName(e.mlbTeam)} (마이너리그 계약·초청, 승격 시 $${e.guaranteedUsdMillions}M)`
                            : `${e.playerName} → ${formatOverseasClubName(e.mlbTeam)} (APB ${e.contractYears}년 $${e.guaranteedUsdMillions}M)`
                        )
                        .join(', ')}
                    </div>
                  );
                })()}
                {foreignExpiryAlerts.length === 0 ? (
                  <p className="text-slate-500">만료 예정 외국인·아시아쿼터 선수가 없습니다.</p>
                ) : (
                  <div className="space-y-2">
                    {foreignExpiryAlerts.map((item) => {
                      const fp = item.player;
                      const quote = quoteForeignPlayerRenewal(career, fp);
                      const ev = quote.evaluation;
                      return (
                        <div
                          key={fp.id}
                          className="p-2 rounded bg-white/80 dark:bg-slate-900/70 border border-sky-200/70 dark:border-slate-800 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectPlayer?.(fp.id)}
                              className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white hover:text-indigo-600 cursor-pointer"
                            >
                              <NationalityBadge nationality={fp.nationality ?? '미국'} size="xs" showLabel={false} />
                              <span>{fp.name}</span>
                              <span className="text-[10px] text-slate-500">
                                ({fp.position} · OVR {fp.ability})
                              </span>
                            </button>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                quote.alreadyRenewedForTarget
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : ev.tier === '마이너계약유력'
                                  ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                                  : ev.tier === '부진_교체검토'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                              }`}
                            >
                              {quote.alreadyRenewedForTarget
                                ? `${quote.targetSeason} 재계약 완료`
                                : ev.tier === '마이너계약유력'
                                ? 'JPB·APB 오퍼 관심 · 잔류협상'
                                : ev.tier === '부진_교체검토'
                                ? '부진 · 해지/할인유지'
                                : '재계약 추천'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono-stats">
                            {ev.statSummary} · 제안 ${(quote.suggestedTotalUsd / 1_000_000).toFixed(2)}M ({quote.adjustmentLabel})
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={quote.alreadyRenewedForTarget}
                              onClick={() => {
                                const preview = previewContractSalaryCapImpact(career, {
                                  title: `${fp.name} ${quote.targetSeason}시즌 계약 유지(재계약) 승인`,
                                  beforeOverride: cap,
                                  items: [
                                    {
                                      playerName: fp.name,
                                      category: fp.category === '아시아쿼터' ? '아시아쿼터' : '외국인',
                                      years: 1,
                                      annualSalaryBillion: usdToKrwBillion(quote.suggestedSalaryUsd),
                                      signingBonusBillion: quote.upfrontKrwBillion,
                                      cashRequiredNowBillion: quote.upfrontKrwBillion,
                                      isNewIncomingPlayer: false,
                                    },
                                  ],
                                });
                                setPendingContract({
                                  preview,
                                  confirmLabel: '단장 승인 · 계약 유지(재계약) 확정',
                                  execute: () => {
                                    try {
                                      const { nextCareer, backupSnapshot } = renewForeignPlayerContract(career, fp.id);
                                      onUpdateCareer(nextCareer, backupSnapshot);
                                      markAutoSaved(`${fp.name} ${quote.targetSeason}시즌 계약 유지(재계약)를 확정했습니다.`);
                                    } catch (e) {
                                      setFeedback(e instanceof Error ? e.message : '외국인 재계약 오류');
                                    }
                                  },
                                });
                              }}
                              className={`flex-1 py-1 rounded text-[11px] font-bold ${
                                quote.alreadyRenewedForTarget
                                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-300 cursor-default'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                              }`}
                            >
                              {quote.alreadyRenewedForTarget
                                ? '계약 유지 완료'
                                : `계약 유지 ($${(quote.suggestedTotalUsd / 1_000_000).toFixed(2)}M)`}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const { nextCareer, backupSnapshot } = releaseForeignPlayer(career, fp.id);
                                  onUpdateCareer(nextCareer, backupSnapshot);
                                  markAutoSaved(`${fp.name} 계약을 해지했습니다 (오프시즌 데드머니 0억).`);
                                } catch (e) {
                                  setFeedback(e instanceof Error ? e.message : '외국인 계약 해지 오류');
                                }
                              }}
                              className="px-2.5 py-1 rounded border border-rose-400/60 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white text-[11px] font-bold cursor-pointer"
                            >
                              계약 해지
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 국내 선수 연봉 협상 테이블 */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white">
                  국내 선수 연봉 협상 (샐러리캡 {cap.teamTop40PayrollBillion.toFixed(2)}억 /{' '}
                  {formatManwonKorean(cap.capManwon)})
                </span>
                {multiYearExcludedCount > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    FA·다년 계약 진행 중 {multiYearExcludedCount}명 자동 제외
                  </span>
                )}
              </div>
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="text-left py-2 px-3">선수</th>
                      <th className="text-right py-2 px-2">기존 연봉</th>
                      <th className="text-right py-2 px-2">요구 연봉</th>
                      <th className="text-left py-2 px-3">에이전트</th>
                      <th className="text-right py-2 px-3">제시액(억) · 체결</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {myNegotiationTargets.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 px-3 text-center text-slate-500">
                          연봉 협상이 필요한 국내 선수가 없습니다. (FA·다년 계약 진행 중 선수는 자동 제외됩니다)
                        </td>
                      </tr>
                    ) : (
                      myNegotiationTargets.map((p) => {
                      const demand = p.demandedSalaryBillion ?? computePlayerSalaryDemand(p);
                      const done = p.salaryNegotiationStatus === '협상완료';
                      return (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">
                            <span className="inline-flex items-center gap-1.5">
                              <CountryFlag nationality={p.nationality ?? '한국'} size="xs" />
                              <span>{p.name}</span>
                              <span className="font-normal text-slate-500">
                                ({p.position} · OVR {p.ability})
                              </span>
                            </span>
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats">
                            {p.contract.annualSalary.toFixed(2)}억
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats font-bold text-amber-600 dark:text-amber-400">
                            {demand.toFixed(2)}억
                          </td>
                          <td className="py-2 px-3 text-slate-500">{p.agent?.persona ?? '표준'}</td>
                          <td className="py-2 px-3 text-right">
                            {done ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">타결 완료</span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0.3"
                                  max="30"
                                  value={salaryOffers[p.id] ?? demand.toFixed(2)}
                                  onChange={(e) =>
                                    setSalaryOffers((prev) => ({ ...prev, [p.id]: e.target.value }))
                                  }
                                  className="w-20 px-2 py-1 text-right font-mono-stats rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSalaryOffer(p.id, demand)}
                                  className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                                >
                                  제안
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* AI 타 구단 동시 오프시즌 진행 현황 */}
            {(career.aiOffseasonLogSummary ?? []).length > 0 && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">
                  타 {Math.max(1, getActiveTeamIds(career).length - 1)}개 AI 구단 스토브리그 동시 진행 내역
                </div>
                <ul className="text-[11px] text-slate-500 space-y-0.5 list-disc pl-4">
                  {(career.aiOffseasonLogSummary ?? []).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* 6. 전력 보강 (포지션 진단 · 트레이드 · 해외 복귀 · 드래프트) */}
        {currentStep === 'ROSTER_UPGRADE' && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-slate-700 dark:text-slate-300 font-semibold">{analytics.lineupInsight}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('contracts', 'fa')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>
                      외부 FA 시장
                      {(() => {
                        const openCount = Object.values(career.faCompetition?.negotiations ?? {}).filter(
                          (n) => n.status === '입찰중' || n.status === '단장승인대기'
                        ).length;
                        return openCount > 0 ? ` (${openCount}명 진행중)` : '';
                      })()}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('contracts', 'trade')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>트레이드 시장</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('draft')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isRolledOver ? '차기 드래프트 미리보기 (9월 개막)' : '신인 드래프트'}</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {analytics.positionStrength.map((ps) => (
                  <div key={ps.position} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between font-bold">
                      <span>{ps.position}</span>
                      <span
                        className={
                          ps.status === '강점'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : ps.status === '보강필요'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-sky-600 dark:text-sky-400'
                        }
                      >
                        {ps.avgOvr} ({ps.leagueRank}위)
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">{ps.starterName}</div>
                  </div>
                ))}
              </div>
            </div>

            {returnPool.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  해외 복귀 선수 영입 후보 ({returnPool.length}명)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {returnPool.map((cand) => {
                    const terms = getOverseasReturneeContractTerms(cand, career.playerTeamId);
                    const { hasOriginalClub: hasOrig, isOriginalClub: isOrig, years, finalTotal: estTotal, signingBonus: bonus, annualSalary: annual } = terms;
                    const blockedOtherClub = hasOrig && !isOrig;
                    return (
                      <div
                        key={cand.id}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                              <CountryFlag nationality="한국" size="xs" />
                              {cand.playerName} ({cand.position})
                            </span>
                            <span className="font-mono-stats font-bold text-indigo-600 dark:text-indigo-400">
                              OVR{' '}
                              {fogOfWarScouting && !isOrig
                                ? formatFoggedRatingRange(`${career.careerId}:ret:${cand.id}:ovr`, cand.ability, 4)
                                : cand.ability}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {cand.overseasClub} ·{' '}
                            {hasOrig
                              ? `원소속 ${KBO_TEAMS[cand.originalKboTeamId!].shortName} (단독 복귀권)`
                              : '자유 복귀 가능'}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5">
                            {cand.overseasSummary}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={blockedOtherClub}
                          onClick={() => {
                            if (blockedOtherClub) return;
                            const preview = previewContractSalaryCapImpact(career, {
                              title: `${cand.playerName} 해외 복귀 영입 승인 (${years}년 총액 ${estTotal}억 원)`,
                              beforeOverride: cap,
                              items: [
                                {
                                  playerName: cand.playerName,
                                  category: '국내',
                                  years,
                                  annualSalaryBillion: annual,
                                  signingBonusBillion: bonus,
                                  cashRequiredNowBillion: bonus,
                                  isNewIncomingPlayer: true,
                                },
                              ],
                            });
                            setPendingContract({
                              preview,
                              confirmLabel: '단장 승인 · 해외 복귀 영입 확정',
                              execute: () => {
                                try {
                                  const { nextCareer, backupSnapshot } = signOverseasReturnee(career, cand.id);
                                  onUpdateCareer(nextCareer, backupSnapshot);
                                  markAutoSaved(`${cand.playerName} 해외 복귀 영입을 완료했습니다.`);
                                } catch (e) {
                                  setFeedback(e instanceof Error ? e.message : '영입 오류');
                                }
                              },
                            });
                          }}
                          className={`w-full py-1.5 rounded font-bold ${
                            blockedOtherClub
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                              : 'bg-slate-900 dark:bg-indigo-600 hover:opacity-90 text-white cursor-pointer'
                          }`}
                        >
                          {blockedOtherClub
                            ? `원소속 ${KBO_TEAMS[cand.originalKboTeamId!].shortName} 단독 복귀권 (영입 불가)`
                            : `${years}년 ${estTotal}억 영입`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold cursor-pointer"
            >
              <span>구단 데이터 분석센터 상세 보기</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 7. 개막 준비 (1차 스프링캠프 · 2차 실전캠프 · 시범경기 · 엔트리 확정) */}
        {currentStep === 'OPENING_PREP' && (() => {
          const secondMatches = activeCamp?.practiceMatches ?? [];
          const secondMatchesPlayed = secondMatches.length;
          const MAX_SECOND_MATCHES = 3;
          return (
          <div className="space-y-4 text-xs">
            {/* 개막 전 등번호 정리 안내 (영구결번 · 미배정 · 중복) */}
            <PreseasonUniformReminder career={career} onUpdateCareer={onUpdateCareer} />
            {/* 컴팩트 엔트리 점검 & 스프링캠프 3단계 서브탭 바 */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCampSubTab('camp1')}
                  className={`px-3.5 py-1.5 rounded-lg font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    campSubTab === 'camp1'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Plane className="w-3.5 h-3.5" />
                  <span>1차 캠프</span>
                  {isCampCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCampSubTab('camp2')}
                  className={`px-3.5 py-1.5 rounded-lg font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    campSubTab === 'camp2'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>2차 실전 캠프</span>
                  <span className="text-[10px] font-mono-stats opacity-85">
                    {secondMatchesPlayed}/{MAX_SECOND_MATCHES}G
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCampSubTab('exhibition')}
                  className={`px-3.5 py-1.5 rounded-lg font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    campSubTab === 'exhibition'
                      ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>시범경기</span>
                  <span className="text-[10px] font-mono-stats opacity-85">
                    {exhibitionGamesPlayed}/{MAX_EXHIBITION_GAMES}G
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                  <Users className="w-3.5 h-3.5 text-indigo-500" />
                  <span>
                    엔트리 타선 <strong>{readiness.lineupCount}/9</strong> · 선발{' '}
                    <strong>{readiness.rotationCount}/5</strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('roster')}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  엔트리 조정
                </button>
              </div>
            </div>

            {/* TAB 1: 1차 스프링캠프 (2월 초~중순 · 기초 빌드업 & 중점 프로그램) */}
            {campSubTab === 'camp1' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3.5 bg-white dark:bg-slate-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-black">
                    STAGE 1
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Plane className="w-4 h-4 text-indigo-500" />
                    <span>{nextSeasonNum} 1차 해외 스프링캠프 (기초 빌드업 · 중점 육성 · 주전 경합)</span>
                  </h3>
                </div>
                {isCampCompleted && activeCamp && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {activeCamp.location} · {activeCamp.intensity} · {activeCamp.focusProgram ?? '밸런스'} 완료
                    </span>
                  </span>
                )}
              </div>
              {/* 스프링캠프 시네마틱 설정 (기기별 저장 · 세이브 데이터와 무관) */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-500 mr-0.5">캠프 연출</span>
                <button
                  type="button"
                  onClick={() => updateCineSettings({ enabled: !cineSettings.enabled })}
                  aria-pressed={cineSettings.enabled}
                  className={`px-2 py-0.5 rounded border font-bold cursor-pointer ${
                    cineSettings.enabled
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {cineSettings.enabled ? '애니메이션 켜짐' : '애니메이션 꺼짐'}
                </button>
                <button
                  type="button"
                  onClick={() => updateCineSettings({ lite: !cineSettings.lite })}
                  aria-pressed={cineSettings.lite}
                  disabled={!cineSettings.enabled}
                  title="카메라 이동·패럴랙스·블러 효과를 줄여 저사양 기기에서 부드럽게 재생합니다"
                  className={`px-2 py-0.5 rounded border font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    cineSettings.lite
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  간소화 모드 {cineSettings.lite ? 'ON' : 'OFF'}
                </button>
                {isCampCompleted && activeCamp?.location && (
                  <button
                    type="button"
                    onClick={() => {
                      const members =
                        Object.values(career.players).filter(
                          (pl) => pl.teamId === career.playerTeamId && pl.rosterTier === '1군'
                        ).length + (activeCamp.invitedProspectIds?.length ?? 0);
                      const dep = buildDepartureItem(activeCamp, members);
                      if (dep) enqueueCine([dep]);
                    }}
                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plane className="w-3 h-3" /> 출국 영상 다시 보기
                  </button>
                )}
              </div>

              {!isCampCompleted && (
                <>
                  {/* 1차 캠프지 선택 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {SPRING_CAMP_LOCATIONS.map((loc) => (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => setCampLocation(loc.id)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          campLocation === loc.id
                            ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                          <span className="flex items-center gap-1">
                            <Plane className="w-3.5 h-3.5 text-indigo-500" />
                            {loc.id}
                          </span>
                          <span className="font-mono-stats text-indigo-600 dark:text-indigo-400">
                            {loc.costBillion}억
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">{loc.desc}</p>
                      </button>
                    ))}
                  </div>

                  {/* 중점 훈련 프로그램 5종 */}
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-indigo-500" />
                      <span>캠프 중점 훈련 프로그램 선택:</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      {SPRING_CAMP_FOCUS_PROGRAMS.map((fp) => {
                        const active = campFocusProgram === fp.id;
                        return (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => setCampFocusProgram(fp.id)}
                            className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50'
                                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-slate-900 dark:text-white text-[11px]">
                                {fp.label}
                              </span>
                            </div>
                            <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                              {fp.shortTag}
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                              {fp.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 훈련 강도 & 1군 초청 유망주 */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-700 dark:text-slate-300">훈련 강도:</span>
                      {(['고강도', '균형', '컨디션중심'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setCampIntensity(mode)}
                          className={`px-3 py-1 rounded-md border font-semibold cursor-pointer ${
                            campIntensity === mode
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleRunCamp}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-black cursor-pointer flex items-center gap-1.5 shadow-xs"
                    >
                      <Plane className="w-3.5 h-3.5" />
                      <span>1차 스프링캠프 출국 실행</span>
                    </button>
                  </div>

                  {myProspects.length > 0 && (
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-[11px] font-bold text-slate-500 mb-1.5">
                        1군 캠프 초청 유망주 선택 ({validSelectedProspects.length}/4):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {myProspects.map((pr) => {
                          const active = validSelectedProspects.includes(pr.id);
                          return (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() =>
                                setSelectedProspects((prev) => {
                                  const pruned = prev.filter((id) => myProspectIdSet.has(id));
                                  return active
                                    ? pruned.filter((id) => id !== pr.id)
                                    : pruned.length < 4
                                    ? [...pruned, pr.id]
                                    : pruned;
                                })
                              }
                              className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                                active
                                  ? 'border-indigo-600 bg-indigo-600 text-white font-bold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {pr.name} ({pr.position} · 잠재 {pr.potential})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* 1차 스프링캠프 상세 결산 리포트 (MVP · 3대 주전 경합 · 현장 이벤트) */}
              {isCampCompleted && activeCamp && (
                <div className="space-y-3.5">
                  {activeCamp.summaryNote && (
                    <div className="p-3 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 text-indigo-900 dark:text-indigo-200 font-semibold">
                      {activeCamp.summaryNote}
                    </div>
                  )}

                  {/* 캠프 투수 MVP / 야수 MVP */}
                  {(activeCamp.pitcherMvp || activeCamp.batterMvp) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeCamp.pitcherMvp && (
                        <div className="p-3.5 rounded-lg border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/20 flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1 text-[10px] font-black text-amber-700 dark:text-amber-300 uppercase">
                              <Award className="w-3.5 h-3.5" />
                              <span>1차 캠프 투수 MVP</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(activeCamp.pitcherMvp!.playerId)}
                                className="text-sm font-black text-slate-900 dark:text-white hover:underline cursor-pointer"
                              >
                                {activeCamp.pitcherMvp.playerName}
                              </button>
                              <span className="text-[11px] font-mono-stats text-slate-500">
                                {activeCamp.pitcherMvp.position} · OVR {activeCamp.pitcherMvp.ability}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {activeCamp.pitcherMvp.highlight}
                            </p>
                          </div>
                        </div>
                      )}

                      {activeCamp.batterMvp && (
                        <div className="p-3.5 rounded-lg border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/20 flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 dark:text-emerald-300 uppercase">
                              <Flame className="w-3.5 h-3.5" />
                              <span>1차 캠프 야수 MVP</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(activeCamp.batterMvp!.playerId)}
                                className="text-sm font-black text-slate-900 dark:text-white hover:underline cursor-pointer"
                              >
                                {activeCamp.batterMvp.playerName}
                              </button>
                              <span className="text-[11px] font-mono-stats text-slate-500">
                                {activeCamp.batterMvp.position} · OVR {activeCamp.batterMvp.ability}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {activeCamp.batterMvp.highlight}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3대 보직·주전 경합 보드 */}
                  {(activeCamp.positionBattles?.length ?? 0) > 0 && (
                    <div className="space-y-2">
                      <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 text-indigo-500" />
                        <span>캠프 보직 · 주전 경합 리포트</span>
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
                        {activeCamp.positionBattles!.map((battle) => (
                          <div
                            key={battle.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2"
                          >
                            <div className="font-black text-slate-900 dark:text-white text-[12px]">
                              {battle.title}
                            </div>
                            <div className="space-y-1.5">
                              {battle.candidates.map((cand, idx) => (
                                <div
                                  key={cand.playerId}
                                  className={`p-2 rounded border text-[11px] ${
                                    idx === 0
                                      ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                          idx === 0
                                            ? 'bg-indigo-600 text-white'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                        }`}
                                      >
                                        {idx === 0 ? '우위' : `${idx + 1}위`}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onSelectPlayer?.(cand.playerId)}
                                        className="font-bold text-slate-900 dark:text-white hover:underline cursor-pointer"
                                      >
                                        {cand.name}
                                      </button>
                                      <span className="text-[10px] text-slate-500">
                                        {cand.position} · OVR {cand.ability}
                                      </span>
                                    </div>
                                    <span className="font-mono-stats font-black text-indigo-600 dark:text-indigo-400">
                                      {cand.campScore}점
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {cand.note}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <div className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 pt-0.5">
                              코칭스태프 평가: {battle.verdict}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 캠프 현장 리포트 & 이벤트 */}
                  {(activeCamp.campEvents?.length ?? 0) > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-emerald-500" />
                        <span>캠프 현장 리포트 & 주요 이슈</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {activeCamp.campEvents!.map((ev) => (
                          <div
                            key={ev.id}
                            className={`p-2.5 rounded-lg border text-[11px] ${
                              ev.tone === 'positive'
                                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                                : ev.tone === 'warning'
                                ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20'
                                : 'border-sky-200 dark:border-sky-800/70 bg-sky-50/50 dark:bg-sky-950/20'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                              <span>{ev.title}</span>
                              <span className="text-[10px] font-mono-stats text-slate-500 shrink-0">
                                {ev.date}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                              {ev.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setCampSubTab('camp2')}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>2차 실전 캠프로 이동</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* TAB 2: 2차 실전 캠프 (경기 진행 → 즉시 경기 리포트 출력) */}
            {campSubTab === 'camp2' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 bg-white dark:bg-slate-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                    STAGE 2
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-500" />
                    <span>2차 실전 캠프 (청백전 · JPB/KPB 평가전 {secondMatchesPlayed}/{MAX_SECOND_MATCHES}G)</span>
                  </h3>
                </div>
                {isSecondCampCompleted && activeCamp?.secondCampLocation ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{activeCamp.secondCampLocation} 완료</span>
                  </span>
                ) : !isCampCompleted ? (
                  <button
                    type="button"
                    onClick={() => setCampSubTab('camp1')}
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                  >
                    ← 1차 스프링캠프를 먼저 완료하세요
                  </button>
                ) : null}
              </div>

              {/* 행선지 선택 (아직 1경기도 진행하지 않았을 때만 선택 가능) */}
              {!isSecondCampCompleted && secondMatchesPlayed === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {SECOND_SPRING_CAMP_LOCATIONS.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      disabled={!isCampCompleted}
                      onClick={() => setSecondCampLocation(loc.id)}
                      className={`text-left p-3.5 rounded-xl border transition-colors ${
                        !isCampCompleted
                          ? 'opacity-55 cursor-not-allowed border-slate-200 dark:border-slate-800'
                          : secondCampLocation === loc.id
                          ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35 cursor-pointer'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between font-black text-slate-900 dark:text-white">
                        <span>{loc.id}</span>
                        <span className="font-mono-stats text-emerald-600 dark:text-emerald-400">
                          {loc.costBillion}억
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        {loc.matchTypeLabel}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-snug">{loc.desc}</p>
                    </button>
                  ))}
                </div>
              )}

              {/* 경기 진행 액션 바 */}
              {!isSecondCampCompleted && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-500">
                    {secondMatchesPlayed === 0
                      ? '경기 진행을 누르면 캠프 출국과 함께 1차전(자체 청백전) 경기 리포트가 즉시 열립니다.'
                      : `${activeCamp?.secondCampLocation ?? secondCampLocation} 진행 중 · 다음 평가전을 진행해 경기 리포트를 확인하세요.`}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!isCampCompleted}
                      onClick={handlePlayNextSecondCampMatch}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-black cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {secondMatchesPlayed === 0
                          ? '1차전 경기 진행 (리포트 보기)'
                          : `${secondMatchesPlayed + 1}차전 경기 진행 (리포트 보기)`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!isCampCompleted}
                      onClick={handleRunSecondCamp}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed font-bold cursor-pointer"
                    >
                      잔여 {MAX_SECOND_MATCHES - secondMatchesPlayed}경기 일괄 진행
                    </button>
                  </div>
                </div>
              )}

              {activeCamp?.secondCampSummaryNote && secondMatchesPlayed > 0 && (
                <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>{activeCamp.secondCampSummaryNote}</span>
                  {isSecondCampCompleted && (
                    <button
                      type="button"
                      onClick={() => setCampSubTab('exhibition')}
                      className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>시범경기로 이동</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {secondMatches.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {secondMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setReportModal({
                          mode: 'camp2',
                          items: secondMatches.map(toPracticeReportItem),
                          initialIndex: m.matchNo - 1,
                        })
                      }
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors space-y-2 text-[11px] cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            m.kind === 'NPB 평가전'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : m.kind === '자체 청백전'
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          }`}
                        >
                          {m.matchNo}차전 · {m.kind === 'NPB 평가전' ? 'JPB 평가전' : m.kind}
                        </span>
                        <span className="font-mono-stats text-[10px] text-slate-400">{m.date}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 font-black text-slate-900 dark:text-white">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          {m.kind === 'NPB 평가전' ? (
                            <MlbTeamLogo teamName={m.opponentLabel} size="xs" />
                          ) : m.opponentTeamId ? (
                            <TeamLogo teamId={m.opponentTeamId} size="xs" />
                          ) : null}
                          <span className="truncate">
                            {m.kind === 'NPB 평가전'
                              ? `JPB ${formatOverseasClubName(m.opponentLabel)}`
                              : sanitizeOverseasDisplayText(m.opponentLabel)}
                          </span>
                        </span>
                        <span
                          className={`font-mono-stats shrink-0 ${
                            m.result === '승'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : m.result === '패'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {m.myRuns}:{m.oppRuns} ({m.result})
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 space-y-0.5 pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                        <div className="truncate">• 투: {m.pitcherLine}</div>
                        <div className="truncate">• 타: {m.batterLine}</div>
                      </div>
                      <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        <span>경기 리포트 상세 보기</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* TAB 3: KBO 공식 시범경기 (1경기/4경기 진행 → 즉시 경기 리포트 출력) */}
            {campSubTab === 'exhibition' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3.5 bg-white dark:bg-slate-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-black">
                    STAGE 3
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    KBO 공식 시범경기 ({exhibitionGamesPlayed}/{MAX_EXHIBITION_GAMES}G)
                  </h3>
                  {exhibitionGamesPlayed > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-mono-stats font-bold text-[11px] text-slate-700 dark:text-slate-200">
                      {exhibitionRecord.w}승 {exhibitionRecord.l}패
                      {exhibitionRecord.d > 0 ? ` ${exhibitionRecord.d}무` : ''}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {currentExhibitionGames.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllExhibitions((v) => !v)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {showAllExhibitions ? '최근 4경기만' : `전체 ${currentExhibitionGames.length}경기`}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={exhibitionCompleted}
                    onClick={() => handleExhibition(1)}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{exhibitionCompleted ? '시범경기 완료' : '1경기 진행 (리포트)'}</span>
                  </button>
                  {!exhibitionCompleted && (
                    <button
                      type="button"
                      onClick={() => handleExhibition(4)}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold cursor-pointer"
                    >
                      4경기 진행
                    </button>
                  )}
                </div>
              </div>

              {currentExhibitionGames.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-[11px] text-slate-500">
                  <strong>1경기 진행</strong> 또는 <strong>4경기 진행</strong>을 누르면 이닝별 스코어보드·투타 성적표가 담긴 시범경기 리포트가 즉시 열립니다. (정규시즌 공식 기록 미반영)
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {(showAllExhibitions
                    ? currentExhibitionGames
                    : currentExhibitionGames.slice(-4)
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        setReportModal({
                          mode: 'exhibition',
                          items: currentExhibitionGames.map(toExhibitionReportItem),
                          initialIndex: g.gameNo - 1,
                        })
                      }
                      className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors text-[11px] space-y-1.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          <TeamLogo teamId={g.opponent} size="xs" />
                          <span>
                            {g.gameNo}차전 vs {KBO_TEAMS[g.opponent].shortName}
                          </span>
                        </span>
                        <span
                          className={`font-mono-stats ${
                            g.result === '승'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : g.result === '패'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {g.myRuns}:{g.oppRuns} ({g.result})
                        </span>
                      </div>
                      {g.starterLine || g.batterLine ? (
                        <div className="text-[10px] text-slate-600 dark:text-slate-300 space-y-0.5 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                          {g.starterLine && <div className="truncate">• 투: {g.starterLine}</div>}
                          {g.batterLine && <div className="truncate">• 타: {g.batterLine}</div>}
                        </div>
                      ) : (
                        <div className="text-slate-500 truncate">{g.standoutNote}</div>
                      )}
                      <div className="flex items-center justify-between text-[10px] pt-0.5">
                        <span className="text-indigo-600 dark:text-indigo-400 font-bold inline-flex items-center gap-1">
                          <FileText className="w-3 h-3" />
                          <span>리포트</span>
                        </span>
                        {g.mvpName && <span className="text-slate-500 truncate">MVP {g.mvpName}</span>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            )}
          </div>
          );
        })()}

        {/* 8. 다음 시즌 시작 (단장 최종 승인 후 개막) */}
        {currentStep === 'NEXT_SEASON_START' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">개막 대상 시즌</div>
                <div className="text-base font-black font-mono-stats text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {isRolledOver ? `${nextSeasonNum}시즌 개막` : `${career.season} → ${nextSeasonNum}시즌`}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{nextSeasonNum}.03.28 개막 예정</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{nextSeasonNum} 경쟁균형세 상한</div>
                <div className="text-sm font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                  {formatManwonKorean(nextCapManwon)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {nextFloorManwon !== null ? `하한액 ${formatManwonKorean(nextFloorManwon)}` : '하한액 미도입'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">개막 엔트리 · 코칭</div>
                <div className="text-sm font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                  타선 {readiness.lineupCount}/9 · 선발 {readiness.rotationCount}/5
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  감독 {readiness.hasManager ? '선임됨' : '미선임'} · 코치 {readiness.coachCount}명
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">AI 구단 · 기록 보존</div>
                <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                  기존 선수·계약·기록 유지
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  타 {Math.max(1, getActiveTeamIds(career).length - 1)}개 구단 오프시즌 동시 반영 완료
                </div>
              </div>
            </div>

            {!readiness.canApproveNextSeason && (
              <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" />
                  <span>필수 업무 미완료 — 아래 항목을 완료한 뒤 개막 승인하세요</span>
                </div>
                <ul className="list-disc pl-5 text-[11px]">
                  {readiness.blockingReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="p-4 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Trophy className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black text-sm text-slate-900 dark:text-white">
                    {nextSeasonNum} KBO 정규시즌 단장 최종 개막 승인
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    단장 승인 없이는 다음 시즌으로 자동 진행되지 않습니다. 승인 시 기존 선수·계약·통산 기록을 모두 유지한 채{' '}
                    <strong>{nextSeasonNum}년</strong> 일정({career.totalRegularGames}경기)과 연도별 규정이 적용되어 개막합니다.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!readiness.canApproveNextSeason}
                onClick={handleOpenNextSeason}
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-xs shrink-0 cursor-pointer"
              >
                {nextSeasonNum}시즌 개막 최종 승인
              </button>
            </div>
          </div>
        )}
      </div>

      <ContractApprovalModal
        preview={pendingContract?.preview ?? null}
        confirmLabel={pendingContract?.confirmLabel}
        onCancel={() => setPendingContract(null)}
        onConfirm={() => {
          const action = pendingContract;
          setPendingContract(null);
          action?.execute();
        }}
      />

      {reportModal && (
        <SpringCampGameReportModal
          myTeamId={career.playerTeamId}
          items={reportModal.items}
          initialIndex={reportModal.initialIndex}
          nextActionLabel={
            reportModal.mode === 'camp2' && !isSecondCampCompleted
              ? `${(activeCamp?.practiceMatches?.length ?? 0) + 1}차전 진행`
              : reportModal.mode === 'exhibition' && !exhibitionCompleted
              ? `다음 시범경기 진행 (${exhibitionGamesPlayed + 1}/${MAX_EXHIBITION_GAMES}G)`
              : undefined
          }
          onNextAction={
            reportModal.mode === 'camp2' && !isSecondCampCompleted
              ? handlePlayNextSecondCampMatch
              : reportModal.mode === 'exhibition' && !exhibitionCompleted
              ? () => handleExhibition(1)
              : undefined
          }
          onClose={() => {
            setReportModal(null);
            // 2차 캠프 완료 시 결산 → 귀국 연출
            if (afterReportCine.length > 0) {
              enqueueCine(afterReportCine.map((spec, i) => ({ id: `after-${Date.now()}-${i}`, type: 'event' as const, spec })));
              setAfterReportCine([]);
            }
          }}
          onSelectPlayer={onSelectPlayer}
        />
      )}

      {pendingRetireCeremony && (
        <RetiredNumberCinematic
          data={pendingRetireCeremony.data}
          mode="confirm"
          onConfirm={() => {
            const pending = pendingRetireCeremony;
            markRetiredCeremonyPlayed(
              pending.data.teamId,
              pending.data.uniformNumber,
              pending.data.retiredSeason
            );
            setPendingRetireCeremony(null);
            onUpdateCareer(pending.nextCareer, pending.backupSnapshot);
            markAutoSaved(`${pending.playerName} 은퇴식 및 #${pending.uniformNumber} 영구결번 지정을 최종 확정했습니다.`);
          }}
          onClose={() => setPendingRetireCeremony(null)}
        />
      )}
    </div>
  );
};
